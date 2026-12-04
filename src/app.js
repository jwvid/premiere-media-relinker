import {
  parseProject, buildIndex, matchAll, guessRootPaths, absolutePath, applyLinks,
  shouldSkipDir, isGzip, copyNameOriginal, splitPath, pathStyle,
} from './relinker.js';

const $ = (s) => document.querySelector(s);
const lang = (navigator.language || 'ko').toLowerCase().startsWith('ko') ? 'ko' : 'en';
document.documentElement.lang = lang;
const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
const onWindows = /win/i.test(platform);

const T = {
  ko: {
    title: 'Premiere 미디어 다시 연결',
    lead: '다른 PC(Mac, Windows)에서 만든 프로젝트를 열 때 미디어가 오프라인으로 나오면, 폴더에서 파일을 찾아 경로를 고친 사본을 만듭니다.',
    privacy: '파일은 이 브라우저 안에서만 처리합니다. 프로젝트와 폴더 내용은 서버로 올라가지 않습니다.',
    s1: '프로젝트 파일 고르기',
    s1hint: '오프라인으로 나오는 .prproj 파일을 골라 주세요. 원본은 바꾸지 않습니다.',
    pickProject: '프로젝트 파일 고르기',
    projectInfo: (n, p) => `미디어 파일 ${n}개를 찾아야 합니다${p ? ` (프록시 ${p}개 포함)` : ''}.`,
    notPremiere: 'Premiere 프로젝트 파일이 아닙니다.',
    readFail: '파일을 읽지 못했습니다.',
    s2: '찾을 폴더 고르기',
    s2hint: '프로젝트 파일이 들어 있는 폴더, 또는 그 위 폴더를 골라 주세요. 폴더 안의 하위 폴더까지 같은 이름의 파일을 찾습니다. 브라우저가 "업로드" 확인을 물어도 파일은 올라가지 않습니다.',
    addFolder: '폴더 고르기',
    addFolder2: '다른 폴더에서 더 찾기',
    scanning: (n) => `폴더를 읽는 중입니다. 파일 ${n.toLocaleString()}개 확인`,
    scanned: (n, k) => `파일 ${n.toLocaleString()}개를 확인했습니다. 그중 관련 파일 ${k.toLocaleString()}개`,
    rootLabel: '이 폴더의 전체 경로',
    rootHint: onWindows
      ? '탐색기에서 폴더를 Shift+오른쪽 클릭한 뒤 "경로로 복사"로 복사해 붙여 넣을 수 있습니다.'
      : 'Finder에서 폴더를 고른 뒤 Option+Command+C로 경로를 복사해 붙여 넣을 수 있습니다.',
    rootGuess: '프로젝트에 남은 경로로 추정했습니다. 이 PC에서의 경로와 다르면 고쳐 주세요.',
    rootNoGuess: '경로를 추정하지 못했습니다. 이 PC에서의 전체 경로를 붙여 넣어 주세요.',
    rootBad: (n) => `경로의 마지막 폴더 이름이 "${n}"이어야 합니다.`,
    rootStyle: onWindows ? '이 PC는 Windows입니다. C:\\… 나 \\\\서버\\… 형식인지 확인해 주세요.' : '이 PC는 Mac입니다. /Volumes/… 처럼 /로 시작하는 경로인지 확인해 주세요.',
    other: '다른 추정',
    s3: '찾은 결과 확인',
    linked: '연결됨', choose: '골라야 함', missing: '못 찾음',
    chooseTitle: '같은 이름의 파일이 여러 개 있습니다',
    chooseHint: '어느 파일을 쓸지 골라 주세요. 고르지 않으면 그 미디어는 그대로 둡니다.',
    chooseNone: '고르지 않음',
    ignoreOpt: '무시 (Premiere가 묻지 않게 오프라인으로 두기)',
    ignore: '무시',
    ignoreAll: '모두 무시',
    ignoreNone: '모두 해제',
    ignored: '무시',
    ignoreHint: '이제 쓰지 않거나 지운 파일은 "무시"를 고르면 Premiere가 열 때 다시 묻지 않습니다. 오프라인 표시만 넣고 경로와 편집은 그대로 둡니다. 나중에 Premiere에서 직접 다시 연결할 수 있습니다.',
    missingTitle: '찾지 못한 파일',
    missingHint: '다른 폴더에 있다면 그 폴더를 더 골라 주세요. 못 찾은 파일만 다시 찾습니다.',
    linkedTitle: '연결된 파일 보기',
    renamed: '이름이 바뀐 사본에서 원래 파일을 찾음',
    copies: (n) => `같은 파일 ${n}개 중 가장 가까운 것`,
    proxy: '프록시',
    s4: '고친 프로젝트 저장',
    s4hint: '받은 파일을 원래 프로젝트 파일이 있는 폴더에 넣고 Premiere에서 열어 주세요. 다시 연결한 미디어의 오프라인 표시는 지우고, 무시한 미디어에는 넣습니다.',
    save: '고친 프로젝트 저장',
    needRoot: (n) => `이 폴더의 전체 경로를 먼저 적어 주세요: ${n}`,
    rootUnused: '이 폴더에서는 연결할 파일을 찾지 못했습니다. 경로를 적지 않아도 됩니다.',
    saved: (n, c, g) => `${n}개 미디어의 경로를 고쳤습니다${c ? `. 오프라인 표시 ${c}개를 지웠습니다` : ''}${g ? `. ${g}개는 무시해 오프라인으로 두었습니다` : ''}.`,
    howTitle: '어떻게 찾나요',
    how: [
      '프로젝트에는 미디어마다 지금 경로, 실제로 쓰던 경로, 상대 경로, 예전 PC들의 경로가 함께 저장됩니다. Mac과 Windows는 드라이브 이름, 경로 구분자(/와 \\), 한글 글자 저장 방식(NFC와 NFD)이 달라서, 파일이 같은 폴더에 있어도 Premiere가 못 찾는 경우가 많습니다.',
      '이 도구는 고른 폴더에서 같은 이름의 파일을 찾고, 상위 폴더 이름이 몇 단계나 맞는지로 고릅니다. 지금 경로가 예전 PC의 경로보다 우선합니다. 크기가 같은 사본이 여러 곳에 있으면 프로젝트에서 가장 가까운 것을 씁니다.',
      '프록시는 이름이 겹치는 경우가 많아서, 원본을 찾은 폴더 옆의 Proxies 폴더를 먼저 봅니다. 확장자만 다른 프록시(.mp4와 .mov)도 찾습니다.',
      'Windows에서 프로젝트를 모을 때 생기는 "a.MP4.mp4", "a.MOV_001.mov" 같은 이름은 원래 이름("a.MP4")으로도 찾습니다.',
      '경로는 이 PC가 알려 준 글자 그대로 적고, 다시 연결한 미디어의 오프라인 표시를 지웁니다. 원본 프로젝트는 바꾸지 않습니다.',
    ],
    footer: 'Adobe와 관계없는 비공식 도구입니다.',
  },
  en: {
    title: 'Premiere Media Relinker',
    lead: 'When a project made on another PC (Mac or Windows) opens with offline media, find the files in your folders and save a copy with fixed paths.',
    privacy: 'Everything happens in this browser. The project and folder contents are not uploaded.',
    s1: 'Choose the project',
    s1hint: 'Choose the .prproj that opens with offline media. The original is not changed.',
    pickProject: 'Choose project file',
    projectInfo: (n, p) => `${n} media files to find${p ? ` (${p} proxies)` : ''}.`,
    notPremiere: 'This is not a Premiere project file.',
    readFail: 'Could not read the file.',
    s2: 'Choose folders to search',
    s2hint: 'Choose the folder that holds the project file, or a folder above it. Subfolders are searched too. If the browser asks to "upload", nothing is uploaded.',
    addFolder: 'Choose folder',
    addFolder2: 'Search another folder',
    scanning: (n) => `Reading the folder. ${n.toLocaleString()} files checked`,
    scanned: (n, k) => `Checked ${n.toLocaleString()} files, ${k.toLocaleString()} of them relevant`,
    rootLabel: 'Full path of this folder',
    rootHint: onWindows
      ? 'In File Explorer, Shift+right-click the folder and choose "Copy as path".'
      : 'In Finder, select the folder and press Option+Command+C to copy its path.',
    rootGuess: 'Guessed from paths saved in the project. Fix it if it differs on this PC.',
    rootNoGuess: 'Could not guess the path. Paste the full path on this PC.',
    rootBad: (n) => `The last folder in the path must be "${n}".`,
    rootStyle: onWindows ? 'This PC runs Windows. Check the path looks like C:\\… or \\\\server\\….' : 'This PC is a Mac. Check the path starts with / such as /Volumes/….',
    other: 'Other guesses',
    s3: 'Check the results',
    linked: 'Linked', choose: 'Choose', missing: 'Not found',
    chooseTitle: 'Several files share these names',
    chooseHint: 'Choose the file to use. Items left unchosen stay as they are.',
    chooseNone: 'Leave as is',
    ignoreOpt: 'Ignore (keep offline so Premiere does not ask)',
    ignore: 'Ignore',
    ignoreAll: 'Ignore all',
    ignoreNone: 'Clear all',
    ignored: 'Ignored',
    ignoreHint: 'For files you no longer use or have deleted, choose "Ignore" and Premiere will not ask for them when the project opens. Only the offline mark is added; paths and edits stay. You can still relink them in Premiere later.',
    missingTitle: 'Files not found',
    missingHint: 'If they are in another folder, add that folder. Only the missing files are searched again.',
    linkedTitle: 'Show linked files',
    renamed: 'Found the original of a renamed copy',
    copies: (n) => `Nearest of ${n} identical copies`,
    proxy: 'Proxy',
    s4: 'Save the fixed project',
    s4hint: 'Put the saved file in the folder of the original project and open it in Premiere. Relinked media lose their offline mark; ignored media get one.',
    save: 'Save fixed project',
    needRoot: (n) => `Fill in the full path of this folder first: ${n}`,
    rootUnused: 'No files to link were found in this folder. Its path is not needed.',
    saved: (n, c, g) => `Fixed the paths of ${n} media files${c ? `, cleared ${c} offline marks` : ''}${g ? `, left ${g} ignored files offline` : ''}.`,
    howTitle: 'How it works',
    how: [
      'A project stores several paths for each media file: the current one, the one actually used, a relative one and the paths on earlier PCs. Mac and Windows differ in drive names, separators (/ and \\) and how Korean and other accented names are stored (NFC and NFD), so Premiere often misses files that sit in the same folders.',
      'This tool finds files with the same name in the folders you choose and ranks them by how many parent folder names match. The current path outranks old PCs. When identical copies sit in several places, the one nearest the project is used.',
      'Proxies often share names, so the Proxies folder beside the found original is checked first. Proxies with another extension (.mp4 and .mov) are found too.',
      'Names like "a.MP4.mp4" or "a.MOV_001.mov" that Windows project collecting produces are also matched to the original name ("a.MP4").',
      'Paths are written exactly as this PC reports them, and offline marks of relinked media are cleared. The original project is not changed.',
    ],
    footer: 'Unofficial tool, not affiliated with Adobe.',
  },
}[lang];

let rootSeq = 0;
const ignored = new Set();
const state = {
  projectFile: null, xml: '', project: null, relevant: null,
  roots: [], files: [], index: null, matches: null, manual: new Map(),
};

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function fillText() {
  document.title = T.title;
  for (const e of document.querySelectorAll('[data-t]')) {
    const v = T[e.dataset.t];
    if (typeof v === 'string') e.textContent = v;
  }
  $('#how').replaceChildren(...T.how.map((p) => el('p', null, p)));
}

async function gunzip(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function gzip(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

const nkey = (s) => s.normalize('NFC').toLowerCase();
const stem = (s) => nkey(s).replace(/\.[a-z0-9]{1,5}$/, '');

// Only file names that could belong to the project are kept, so huge NAS
// folders stay light.
function relevanceFilter(project, projectName) {
  const names = new Set([nkey(projectName)]);
  const stems = new Set();
  for (const m of project.media) {
    const all = [m.name, ...m.paths.map((p) => splitPath(p.value).pop() || '')];
    for (const n of all) {
      names.add(nkey(n));
      const o = copyNameOriginal(n);
      if (o) names.add(nkey(o));
      if (m.isProxy) stems.add(stem(n));
    }
  }
  return (name) => names.has(nkey(name)) || stems.has(stem(name));
}

/* ---------- step 1 ---------- */
async function loadProject(file) {
  const st = $('#projectStatus');
  st.className = 'status';
  try {
    const raw = new Uint8Array(await file.arrayBuffer());
    const bytes = isGzip(raw) ? await gunzip(raw) : raw;
    const xml = new TextDecoder('utf-8').decode(bytes);
    const project = parseProject(xml);
    Object.assign(state, { projectFile: file, xml, project, roots: [], files: [], manual: new Map(), matches: null });
    ignored.clear();
    state.relevant = relevanceFilter(project, file.name);
    st.textContent = `${file.name}: ${T.projectInfo(project.media.length, project.media.filter((m) => m.isProxy).length)}`;
    $('#step2').classList.remove('is-off');
    $('#addFolder').disabled = false;
    $('#roots').replaceChildren();
    $('#step3').classList.add('is-off');
    $('#step4').classList.add('is-off');
  } catch (e) {
    st.className = 'status err';
    st.textContent = e.message === 'NOT_PREMIERE' ? T.notPremiere : T.readFail;
  }
}

/* ---------- step 2 ---------- */
async function scanWithPicker() {
  const dir = await window.showDirectoryPicker({ id: 'relink-root', mode: 'read' });
  const id = `r${++rootSeq}`;
  const found = [];
  let seen = 0;
  const st = $('#scanStatus');
  const walk = async (handle, segs) => {
    for await (const entry of handle.values()) {
      if (entry.kind === 'directory') {
        if (!shouldSkipDir(entry.name)) await walk(entry, [...segs, entry.name]);
      } else if (!entry.name.startsWith('.')) {
        seen++;
        if (seen % 500 === 0) st.textContent = T.scanning(seen);
        if (state.relevant(entry.name)) {
          let size;
          try { size = (await entry.getFile()).size; } catch { size = undefined; }
          found.push({ root: id, segs: [...segs, entry.name], size, dirHandle: handle });
        }
      }
    }
  };
  st.textContent = T.scanning(0);
  await walk(dir, [dir.name]);
  return { id, name: dir.name, handle: dir, found, seen };
}

function scanFromInput(fileList) {
  const id = `r${++rootSeq}`;
  const found = [];
  let name = '';
  let seen = 0;
  for (const f of fileList) {
    const segs = (f.webkitRelativePath || f.name).split('/');
    name = segs[0];
    if (segs.slice(1, -1).some(shouldSkipDir) || f.name.startsWith('.')) continue;
    seen++;
    if (state.relevant(f.name)) found.push({ root: id, segs, size: f.size });
  }
  return { id, name, handle: null, found, seen };
}

async function addFolder() {
  try {
    let scan;
    if (window.showDirectoryPicker) {
      scan = await scanWithPicker();
    } else {
      $('#folderInput').click();
      return; // continues in the input's change handler
    }
    afterScan(scan);
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    $('#scanStatus').textContent = T.readFail;
  }
}

function afterScan(scan) {
  // The same folder picked again replaces the earlier scan instead of
  // doubling every file (which made every proxy a tie on Windows).
  const same = state.roots.find((r) => nkey(r.name) === nkey(scan.name) && r.seen === scan.seen);
  if (same) {
    state.roots = state.roots.filter((r) => r !== same);
    state.files = state.files.filter((f) => f.root !== same.id);
  }
  state.roots.push({ id: scan.id, name: scan.name, handle: scan.handle, abs: '', guesses: [], seen: scan.seen });
  state.files.push(...scan.found);
  $('#scanStatus').textContent = T.scanned(scan.seen, scan.found.length);
  rematch();
  for (const r of state.roots) {
    r.guesses = guessRootPaths(state.project, state.matches, r.id, r.name);
    if (!r.abs) {
      const pref = r.guesses.find((g) => (g.style === 'win') === onWindows);
      r.abs = pref ? pref.path : '';
      r.guessed = !!pref;
    }
  }
  renderResults();
}

function rootProblem(r) {
  if (!r.abs.trim()) return T.rootNoGuess;
  const last = splitPath(r.abs.trim()).pop() || '';
  if (nkey(last) !== nkey(r.name)) return T.rootBad(r.name);
  if ((pathStyle(r.abs.trim()) === 'win') !== onWindows) return T.rootStyle;
  return '';
}

function renderRoots() {
  const ul = $('#roots');
  ul.replaceChildren(...state.roots.map((r) => {
    const li = el('li', 'root');
    li.append(el('strong', 'root-name', r.name));
    const label = el('label', 'field');
    label.append(el('span', null, T.rootLabel));
    const input = Object.assign(document.createElement('input'), {
      type: 'text', value: r.abs, spellcheck: false, autocomplete: 'off',
      placeholder: onWindows ? `Z:\\…\\${r.name}` : `/Volumes/…/${r.name}`,
    });
    input.className = 'mono';
    const note = el('p', 'note');
    const sync = () => {
      r.abs = input.value;
      if (!usedRootIds().has(r.id)) {
        note.textContent = T.rootUnused;
        note.className = 'note';
        updateSave();
        return;
      }
      const p = rootProblem(r);
      note.textContent = p || (r.guessed ? T.rootGuess : '');
      note.className = p ? 'note warn' : 'note';
      updateSave();
    };
    input.addEventListener('input', () => { r.guessed = false; sync(); });
    label.append(input);
    li.append(label, note, el('p', 'hint', T.rootHint));
    // Only paths this OS can use: a Mac path is no help on Windows.
    const others = r.guesses.filter((g) => g.path !== r.abs && (g.style === 'win') === onWindows).slice(0, 3);
    if (others.length) {
      const box = el('div', 'chips');
      box.append(el('span', 'hint', T.other));
      for (const g of others) {
        const b = el('button', 'chip mono', g.path);
        b.type = 'button';
        b.addEventListener('click', () => { input.value = g.path; r.guessed = true; sync(); });
        box.append(b);
      }
      li.append(box);
    }
    sync();
    return li;
  }));
}

/* ---------- step 3 ---------- */
function rematch() {
  state.index = buildIndex(state.files);
  const pf = projectLocation();
  state.matches = matchAll(state.project, state.index, state.manual, { projectSegs: pf && pf.segs });
}

function projectLocation() {
  const n = nkey(state.projectFile.name);
  return state.files.find((f) => nkey(f.segs[f.segs.length - 1]) === n) || null;
}

const shown = (f) => f.segs.join('/');

function renderResults() {
  renderRoots(); // which folders need a path can change with each choice
  $('#step3').classList.remove('is-off');
  $('#step4').classList.remove('is-off');
  const byStatus = { linked: [], choose: [], missing: [], ignored: [] };
  for (const m of state.project.media) {
    const st = state.matches.get(m.uid).status;
    byStatus[st !== 'linked' && ignored.has(m.uid) ? 'ignored' : st].push(m);
  }
  const chooseAll = [...byStatus.choose, ...byStatus.ignored.filter((m) => state.matches.get(m.uid).status === 'choose')];
  const missingAll = [...byStatus.missing, ...byStatus.ignored.filter((m) => state.matches.get(m.uid).status === 'missing')];

  const sum = $('#summary');
  sum.replaceChildren(...['linked', 'choose', 'missing', 'ignored'].map((k) => {
    const d = el('div', `stat stat-${k}`);
    d.append(el('strong', null, byStatus[k].length.toLocaleString()), el('span', null, T[k]));
    return d;
  }));

  $('#chooseBox').hidden = !chooseAll.length;
  $('#chooseList').replaceChildren(...chooseAll.map((m) => {
    const r = state.matches.get(m.uid);
    const li = el('li', 'item');
    const head = el('div', 'item-head');
    head.append(el('strong', null, m.name));
    if (m.isProxy) head.append(el('span', 'badge', T.proxy));
    li.append(head, el('p', 'old mono', m.paths[0].value));
    const sel = document.createElement('select');
    sel.append(Object.assign(document.createElement('option'), { value: '', textContent: T.chooseNone }));
    sel.append(Object.assign(document.createElement('option'), { value: 'ignore', textContent: T.ignoreOpt, selected: ignored.has(m.uid) }));
    r.options.forEach((o, i) => sel.append(Object.assign(document.createElement('option'), { value: String(i), textContent: shown(o) })));
    sel.addEventListener('change', () => {
      const o = r.options[Number(sel.value)];
      ignored.delete(m.uid);
      if (sel.value === '') state.manual.delete(m.uid);
      else if (sel.value === 'ignore') { state.manual.delete(m.uid); ignored.add(m.uid); }
      else state.manual.set(m.uid, `${o.root}\u0000${o.segs.join('\u0000')}`);
      rematch();
      renderResults();
    });
    li.append(sel);
    return li;
  }));

  $('#missingBox').hidden = !missingAll.length;
  $('#missingList').replaceChildren(...missingAll.slice(0, 500).map((m) => {
    const li = el('li', 'check-row');
    const label = el('label');
    const cb = Object.assign(document.createElement('input'), { type: 'checkbox', checked: ignored.has(m.uid) });
    cb.addEventListener('change', () => { if (cb.checked) ignored.add(m.uid); else ignored.delete(m.uid); renderResults(); });
    const txt = el('span');
    txt.append(el('span', 'ign-label', T.ignore), el('span', 'mono', m.paths.find((p) => p.kind === 'FilePath').value));
    label.append(cb, txt);
    li.append(label);
    return li;
  }));
  $('#ignoreAll').onclick = () => { for (const m of missingAll) ignored.add(m.uid); renderResults(); };
  $('#ignoreNone').onclick = () => { for (const m of missingAll) ignored.delete(m.uid); renderResults(); };

  $('#linkedList').replaceChildren(...byStatus.linked.slice(0, 1000).map((m) => {
    const r = state.matches.get(m.uid);
    const li = el('li');
    li.append(el('span', null, shown(r.file)));
    const tags = [];
    if (m.isProxy) tags.push(T.proxy);
    if (r.renamed) tags.push(T.renamed);
    if (r.copies) tags.push(T.copies(r.copies));
    if (tags.length) li.append(el('span', 'tag', ` (${tags.join(', ')})`));
    return li;
  }));
  updateSave();
}

/* ---------- step 4 ---------- */
// Only folders that supply at least one linked file need their full path; a
// folder that matched nothing must not block saving.
function usedRootIds() {
  const used = new Set();
  if (state.matches) for (const r of state.matches.values()) if (r.status === 'linked') used.add(r.file.root);
  return used;
}

function updateSave() {
  const used = usedRootIds();
  const bad = state.roots.filter((r) => used.has(r.id) && rootProblem(r));
  const any = state.matches && (used.size > 0 || ignored.size > 0);
  $('#save').disabled = !(any && !bad.length);
  $('#saveStatus').textContent = bad.length ? T.needRoot(bad.map((r) => r.name).join(', ')) : '';
}

async function save() {
  const links = new Map();
  for (const [uid, r] of state.matches) {
    if (r.status !== 'linked') continue;
    const root = state.roots.find((x) => x.id === r.file.root);
    links.set(uid, { file: r.file, abs: absolutePath(root.abs.trim(), r.file.segs) });
  }
  const pf = projectLocation();
  const ign = new Set([...ignored].filter((uid) => state.matches.get(uid)?.status !== 'linked'));
  const res = applyLinks(state.xml, links, pf, ign);
  const gz = await gzip(new TextEncoder().encode(res.xml));
  const name = state.projectFile.name.replace(/\.prproj$/i, '') + '.relinked.prproj';
  const blob = new Blob([gz], { type: 'application/octet-stream' });
  let done = false;
  if (window.showSaveFilePicker) {
    try {
      const opts = { suggestedName: name, types: [{ description: 'Premiere Pro project', accept: { 'application/x-premiere-project': ['.prproj'] } }] };
      if (pf && pf.dirHandle) opts.startIn = pf.dirHandle;
      const h = await window.showSaveFilePicker(opts);
      const w = await h.createWritable();
      await w.write(blob);
      await w.close();
      done = true;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  if (!done) {
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
  }
  $('#saveStatus').textContent = T.saved(res.changed, res.cleared, res.ignored);
}

/* ---------- wiring ---------- */
fillText();
$('#pickProject').addEventListener('click', () => $('#projectInput').click());
$('#projectInput').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) loadProject(f); });
$('#addFolder').addEventListener('click', addFolder);
$('#addFolder2').addEventListener('click', addFolder);
$('#folderInput').addEventListener('change', (e) => {
  const files = e.target.files;
  if (files && files.length) afterScan(scanFromInput(files));
  e.target.value = '';
});
$('#save').addEventListener('click', save);
