import {
  parseProject, buildIndex, matchAll, guessRootPaths, absolutePath, applyLinks,
  shouldSkipDir, isGzip, copyNameOriginal, splitPath, pathStyle,
} from './relinker.js';

const $ = (s) => document.querySelector(s);
const lang = (navigator.language || 'ko').toLowerCase().startsWith('ko') ? 'ko' : 'en';
document.documentElement.lang = lang;
const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
const onWindows = /win/i.test(platform);

// Kept short (owner 2026-12-09: "텍스트가 너무 많아. 꼭 필요한 말만", "안심시키는 멘트는 적지 말자");
// same wording as the lucamotive.com version (src/tools/premiere-media-relinker/copy.js).
const T = {
  ko: {
    title: 'Premiere 미디어 다시 연결',
    lead: '다른 PC에서 만든 프로젝트의 오프라인 미디어를 찾아 다시 연결합니다.',
    privacy: '브라우저 안에서만 처리',
    s1: '프로젝트 파일 고르기',
    pickProject: '프로젝트 파일 고르기',
    projectInfo: (n, p) => `미디어 ${n}개${p ? `(프록시 ${p}개 포함)` : ''}`,
    notPremiere: 'Premiere 프로젝트 파일이 아닙니다.',
    readFail: '파일을 읽지 못했습니다.',
    s2: '찾을 폴더 고르기',
    s2hint: '고른 폴더와 하위 폴더에서 같은 이름의 파일을 찾습니다.',
    addFolder: '다른 폴더 고르기',
    useProjectFolder: '예, 이 폴더에서 찾기',
    suggestQ: (n) => `프로젝트(${n})가 있는 폴더에서 찾을까요?`,
    suggestHintAuto: onWindows ? '폴더 창이 프로젝트 위치에서 열립니다. "폴더 선택"을 눌러 주세요.' : '폴더 창이 프로젝트 위치에서 열립니다. "선택"을 눌러 주세요.',
    suggestHintManual: '폴더 창에서 프로젝트가 있는 폴더를 골라 주세요.',
    browserNote: '이 브라우저에서는 일부 기능이 제한됩니다. PC의 Chrome이나 Edge를 권장합니다.',
    browsers: '권장 브라우저: PC의 Chrome, Edge 최신 버전',
    addFolder2: '다른 폴더에서 더 찾기',
    pickerHint: '바탕 화면, 문서, 다운로드 폴더 자체와 C:\\ 전체는 고를 수 없습니다. 그 안의 폴더를 골라 주세요.',
    scanFail: (e) => `폴더를 읽지 못했습니다. 다시 골라 주세요. (${e})`,
    scanSkipped: (n, ex) => ` 권한이 없는 폴더 ${n.toLocaleString()}개는 건너뛰었습니다(${ex}).`,
    driveName: '드라이브 전체',
    driveLabel: '이 드라이브의 경로 (예: E:\\)',
    rootConfirm: onWindows ? '예전 PC에 저장된 경로입니다. 이 PC에서도 맞는지 확인해 주세요.' : '예전 PC에 저장된 경로입니다. 이 Mac에서도 맞는지 확인해 주세요.',
    confirmPath: '이 경로가 맞습니다',
    removeRoot: '이 폴더 빼기',
    scanning: (n) => `폴더를 읽는 중입니다. 파일 ${n.toLocaleString()}개 확인`,
    scanned: (n, k) => `파일 ${n.toLocaleString()}개 중 관련 파일 ${k.toLocaleString()}개를 찾았습니다.`,
    rootLabel: onWindows ? '이 PC에서 이 폴더의 경로' : '이 Mac에서 이 폴더의 경로',
    rootHint: onWindows
      ? '탐색기에서 폴더를 Shift+오른쪽 클릭하고 "경로로 복사"를 눌러 붙여 넣어 주세요.'
      : 'Finder에서 폴더를 고르고 Option+Command+C로 복사해 붙여 넣어 주세요.',
    rootUsing: (p) => `이 경로로 씁니다: ${p}`,
    goToPath: '경로 칸으로 이동',
    downloaded: (n) => `"${n}"을 받았습니다. 원래 프로젝트 폴더로 옮겨 주세요.`,
    masksManual: (a, b) => `마스크 폴더 "${a}"도 복사해 이름을 "${b}"로 바꿔 주세요.`,
    saveFail: '저장하지 못했습니다. 다시 눌러 주세요.',
    rootBad: (n) => `경로 끝의 폴더 이름이 "${n}"이어야 합니다.`,
    rootStyle: onWindows ? 'Windows 경로(C:\\… 또는 \\\\서버\\…)를 넣어 주세요.' : 'Mac 경로(/로 시작)를 넣어 주세요.',
    other: '다른 후보',
    s3: '찾은 결과 확인',
    linked: '연결됨', choose: '골라야 함', missing: '못 찾음',
    chooseTitle: '같은 이름의 파일이 여러 개 있습니다',
    chooseHint: '쓸 파일을 골라 주세요.',
    chooseNone: '고르지 않음',
    ignoreOpt: '무시 (오프라인으로 두기)',
    ignore: '무시',
    ignoreAll: '모두 무시',
    ignoreNone: '모두 해제',
    ignored: '무시',
    missingTitle: '찾지 못한 파일',
    missingHint: '다른 폴더에 있다면 그 폴더를 더 골라 주세요. 쓰지 않는 파일은 무시하면 Premiere가 다시 묻지 않습니다.',
    linkedTitle: '연결된 파일 보기',
    renamed: '이름이 바뀐 사본에서 찾음',
    copies: (n) => `같은 파일 ${n}개 중 가장 가까운 것`,
    proxy: '프록시',
    s4: '고친 프로젝트 저장',
    s4hint: '고친 프로젝트를 새 이름으로 바로 내려받습니다.',
    save: '고친 프로젝트 저장',
    needRoot: (n) => `폴더 경로를 먼저 넣어 주세요: ${n}`,
    rootUnused: '연결할 파일이 없어 경로가 필요 없습니다.',
    saved: (n, c, g) => `미디어 ${n}개를 다시 연결했습니다.${c ? ` 오프라인 표시 ${c}개를 지웠습니다.` : ''}${g ? ` ${g}개는 무시했습니다.` : ''}`,
    howTitle: '어떻게 찾나요?',
    how: [
      'Mac과 Windows는 드라이브 이름, 경로 구분자, 한글 저장 방식이 달라서 같은 폴더에 있어도 Premiere가 못 찾는 경우가 많습니다.',
      '같은 이름의 파일 중 상위 폴더 이름이 가장 많이 맞는 것을 고릅니다. 프록시는 원본 옆의 Proxies 폴더를 먼저 봅니다.',
      '다시 연결한 미디어의 오프라인 표시를 지웁니다. 원본 프로젝트 파일은 그대로 두고 고친 사본을 내려받습니다.',
    ],
    footer: 'Adobe 비공식 도구입니다.',
  },
  en: {
    title: 'Premiere Media Relinker',
    lead: 'Finds and relinks offline media in projects made on another computer.',
    privacy: 'Processed in your browser only',
    s1: 'Choose project file',
    pickProject: 'Choose project file',
    projectInfo: (n, p) => `${n} media files${p ? ` (${p} proxies)` : ''}`,
    notPremiere: 'This is not a Premiere project file.',
    readFail: 'Could not read the file.',
    s2: 'Choose folders to search',
    s2hint: 'Files with the same names are searched in the folder and its subfolders.',
    addFolder: 'Choose another folder',
    useProjectFolder: 'Yes, search this folder',
    suggestQ: (n) => `Search the folder that holds this project (${n})?`,
    suggestHintAuto: onWindows ? 'The folder window opens at the project. Press "Select Folder".' : 'The folder window opens at the project. Press "Select".',
    suggestHintManual: 'In the folder window, choose the folder that holds the project.',
    browserNote: 'Some features are limited in this browser. Chrome or Edge on a computer is recommended.',
    browsers: 'Recommended: Chrome or Edge, latest version, on a computer',
    addFolder2: 'Search another folder',
    pickerHint: 'The Desktop, Documents and Downloads folders themselves and all of C:\\ can\'t be chosen. Choose a folder inside them.',
    scanFail: (e) => `Could not read the folder. Please choose it again. (${e})`,
    scanSkipped: (n, ex) => ` Skipped ${n.toLocaleString()} folders without permission (${ex}).`,
    driveName: 'Whole drive',
    driveLabel: 'Path of this drive (for example E:\\)',
    rootConfirm: onWindows ? 'This path was saved on the old computer. Check that it is right on this PC.' : 'This path was saved on the old computer. Check that it is right on this Mac.',
    confirmPath: 'This path is correct',
    removeRoot: 'Remove this folder',
    scanning: (n) => `Reading the folder. ${n.toLocaleString()} files checked`,
    scanned: (n, k) => `Found ${k.toLocaleString()} relevant files among ${n.toLocaleString()}.`,
    rootLabel: onWindows ? 'Path of this folder on this PC' : 'Path of this folder on this Mac',
    rootHint: onWindows
      ? 'In File Explorer, Shift+right-click the folder, choose "Copy as path" and paste it here.'
      : 'In Finder, select the folder, press Option+Command+C and paste it here.',
    rootUsing: (p) => `This path will be used: ${p}`,
    goToPath: 'Go to the path box',
    downloaded: (n) => `Downloaded "${n}". Move it into the original project folder.`,
    masksManual: (a, b) => `Also copy the masks folder "${a}" and rename the copy to "${b}".`,
    saveFail: 'Could not save. Please try again.',
    rootBad: (n) => `The last folder in the path must be "${n}".`,
    rootStyle: onWindows ? 'Enter a Windows path (C:\\… or \\\\server\\…).' : 'Enter a Mac path (starting with /).',
    other: 'Other options',
    s3: 'Check the results',
    linked: 'Linked', choose: 'Choose', missing: 'Not found',
    chooseTitle: 'Several files share these names',
    chooseHint: 'Choose the file to use.',
    chooseNone: 'Leave as is',
    ignoreOpt: 'Ignore (keep offline)',
    ignore: 'Ignore',
    ignoreAll: 'Ignore all',
    ignoreNone: 'Clear all',
    ignored: 'Ignored',
    missingTitle: 'Files not found',
    missingHint: 'If they are in another folder, add it. Ignore files you no longer use and Premiere won\'t ask for them again.',
    linkedTitle: 'Show linked files',
    renamed: 'Found via a renamed copy',
    copies: (n) => `Nearest of ${n} identical copies`,
    proxy: 'Proxy',
    s4: 'Save fixed project',
    s4hint: 'The fixed project downloads right away under a new name.',
    save: 'Save fixed project',
    needRoot: (n) => `Enter the folder path first: ${n}`,
    rootUnused: 'No files to link here, so no path is needed.',
    saved: (n, c, g) => `Relinked ${n} media files.${c ? ` Cleared ${c} offline marks.` : ''}${g ? ` Ignored ${g}.` : ''}`,
    howTitle: 'How does it find files?',
    how: [
      'Mac and Windows differ in drive names, path separators and how accented names are stored, so Premiere often misses files even in the same folders.',
      'Among files with the same name, the one whose parent folder names match best is chosen. For proxies, the Proxies folder beside the original is checked first.',
      'Offline marks of relinked media are cleared. The original project file stays as it is; you download a fixed copy.',
    ],
    footer: 'Unofficial tool, not affiliated with Adobe.',
  },
}[lang];

let rootSeq = 0;
// Premiere 2026 keeps new-masking data in "<project name> Masks" beside the
// project file; a project saved under a new name needs a matching folder.
const projectBase = () => state.projectFile.name.replace(/\.prproj$/i, '');
const masksKey = () => nkey(projectBase() + ' Masks');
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
  $('#browsers').textContent = T.browsers;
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
    Object.assign(state, { projectFile: file, xml, project, roots: [], files: [], manual: new Map(), matches: null, masks: [] });
    ignored.clear();
    state.relevant = relevanceFilter(project, file.name);
    st.textContent = `${file.name}: ${T.projectInfo(project.media.length, project.media.filter((m) => m.isProxy).length)}`;
    $('#step2').classList.remove('is-off');
    $('#addFolder').disabled = false;
    $('#suggestBox').hidden = false;
    $('#suggestQ').textContent = T.suggestQ(file.name);
    $('#suggestHint').textContent = state.projectHandle && window.showDirectoryPicker ? T.suggestHintAuto : T.suggestHintManual;
    $('#scanStatus').textContent = '';
    $('#roots').replaceChildren();
    $('#step3').classList.add('is-off');
    $('#step4').classList.add('is-off');
  } catch (e) {
    st.className = 'status err';
    st.textContent = e.message === 'NOT_PREMIERE' ? T.notPremiere : T.readFail;
  }
}

/* ---------- step 2 ---------- */
async function scanWithPicker(opts = {}) {
  // startIn (the project's file handle) opens the window at the project's
  // folder; an id would make Chrome reopen the last folder instead.
  const dir = await window.showDirectoryPicker(opts.startIn ? { mode: 'read', startIn: opts.startIn } : { id: 'relink-root', mode: 'read' });
  const id = `r${++rootSeq}`;
  const found = [];
  const skipped = [];
  let seen = 0;
  const st = $('#scanStatus');
  const walk = async (handle, segs) => {
    // One folder without read permission (common on a NAS) must not fail the
    // whole scan; only the picked folder itself has to be readable.
    try {
      await walkDir(handle, segs);
    } catch (e) {
      if (segs.length === 1) throw e;
      skipped.push(segs.slice(1).join('/'));
    }
  };
  const walkDir = async (handle, segs) => {
    for await (const entry of handle.values()) {
      if (entry.kind === 'directory') {
        if (nkey(entry.name) === masksKey()) state.masks.push({ root: id, parentSegs: segs, handle: entry });
        else if (!shouldSkipDir(entry.name)) await walk(entry, [...segs, entry.name]);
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
  return { id, name: dir.name, handle: dir, found, seen, skipped };
}

// A whole drive picked on Windows reports its name as "\\" (mapped or
// external drive) instead of a folder name.
const isDriveName = (n) => /^[\\/]$/.test(n) || /^[A-Za-z]:[\\/]?$/.test(n);

function scanFromInput(fileList) {
  const id = `r${++rootSeq}`;
  const found = [];
  let name = '';
  let seen = 0;
  for (const f of fileList) {
    const segs = (f.webkitRelativePath || f.name).split('/');
    name = segs[0];
    const mi = segs.slice(0, -1).findIndex((x) => nkey(x) === masksKey());
    if (mi > 0) {
      if (!state.masks.some((m) => m.root === id && m.parentSegs.join('/') === segs.slice(0, mi).join('/'))) state.masks.push({ root: id, parentSegs: segs.slice(0, mi), handle: null });
      continue;
    }
    if (segs.slice(1, -1).some(shouldSkipDir) || f.name.startsWith('.')) continue;
    seen++;
    if (state.relevant(f.name)) found.push({ root: id, segs, size: f.size });
  }
  return { id, name, handle: null, found, seen };
}

async function addFolder(opts = {}) {
  try {
    let scan;
    if (window.showDirectoryPicker) {
      scan = await scanWithPicker(opts);
    } else {
      $('#folderInput').click();
      return; // continues in the input's change handler
    }
    afterScan(scan);
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    $('#scanStatus').textContent = T.scanFail(e && e.name ? e.name : String(e));
  }
}

function afterScan(scan) {
  // The same folder picked again replaces the earlier scan instead of
  // doubling every file (which made every proxy a tie on Windows).
  const same = state.roots.find((r) => nkey(r.name) === nkey(scan.name) && r.seen === scan.seen);
  if (same) {
    state.roots = state.roots.filter((r) => r !== same);
    state.files = state.files.filter((f) => f.root !== same.id);
    state.masks = state.masks.filter((m) => m.root !== same.id);
  }
  state.roots.push({ id: scan.id, name: scan.name, drive: isDriveName(scan.name), handle: scan.handle, abs: '', guesses: [], seen: scan.seen });
  state.files.push(...scan.found);
  const sk = scan.skipped || [];
  $('#suggestBox').hidden = true;
  $('#scanStatus').textContent = T.scanned(scan.seen, scan.found.length)
    + (sk.length ? T.scanSkipped(sk.length, sk.slice(0, 3).join(', ') + (sk.length > 3 ? ', …' : '')) : '');
  rematch();
  for (const r of state.roots) {
    r.guesses = guessRootPaths(state.project, state.matches, r.id, r.name);
    if (!r.abs) {
      const pref = r.guesses.find((g) => (g.style === 'win') === onWindows);
      r.abs = pref ? pref.path : '';
      r.guessed = !!pref;
      r.confirmed = false;
    }
  }
  renderResults();
}

// What the user pasted, tidied: quotes from "Copy as path", trailing
// slashes, the parent folder (folder name is added) or a path inside the
// folder (cut back to it).
function effectiveRoot(r) {
  const p = (r.abs || '').trim().replace(/^["']+|["']+$/g, '').trim();
  if (!p) return '';
  const segs = splitPath(p);
  if (!segs.length) return '';
  const unc = /^(\\\\|\/\/)[^\\/]/.test(p) && !/^[A-Za-z]:$/.test(segs[0]);
  const drive = /^[A-Za-z]:$/.test(segs[0]);
  const build = (parts) => (unc ? '\\\\' + parts.join('\\') : drive ? parts.join('\\') : '/' + parts.join('/'));
  // A whole drive: the path is the drive itself ("E:\\") or the share it maps.
  if (r.drive) return drive && segs.length === 1 ? segs[0].toUpperCase() + '\\' : build(segs);
  const i = segs.map(nkey).lastIndexOf(nkey(r.name));
  if (i >= 0) return build(segs.slice(0, i + 1)); // the folder itself, or a path inside it
  return build([...segs, r.name]); // the parent folder was pasted
}

function rootProblem(r) {
  const p = effectiveRoot(r);
  if (!p) return T.rootHint; // nothing guessed: the one line says how to copy the path
  if (!r.drive && nkey(splitPath(p).pop() || '') !== nkey(r.name)) return T.rootBad(r.name);
  if ((pathStyle(p) === 'win') !== onWindows) return T.rootStyle;
  // A path guessed from the project belongs to another PC (drive letters
  // differ); the browser cannot check it, so the user has to.
  if (r.guessed && !r.confirmed) return T.rootConfirm;
  return '';
}

function renderRoots() {
  const ul = $('#roots');
  ul.replaceChildren(...state.roots.map((r) => {
    const li = el('li', 'root');
    const head = el('div', 'root-head');
    head.append(el('strong', 'root-name', r.drive ? T.driveName : r.name));
    const rm = el('button', 'chip', T.removeRoot);
    rm.type = 'button';
    rm.addEventListener('click', () => removeRoot(r.id));
    head.append(rm);
    li.append(head);
    const label = el('label', 'field');
    label.append(el('span', null, r.drive ? T.driveLabel : T.rootLabel));
    const input = Object.assign(document.createElement('input'), {
      type: 'text', value: r.abs, spellcheck: false, autocomplete: 'off',
      placeholder: r.drive ? 'E:\\' : onWindows ? `Z:\\…\\${r.name}` : `/Volumes/…/${r.name}`,
    });
    input.className = 'mono';
    const note = el('p', 'note');
    const ok = el('button', 'chip', T.confirmPath);
    ok.type = 'button';
    ok.addEventListener('click', () => { r.confirmed = true; sync(); });
    const sync = () => {
      ok.hidden = !(r.guessed && !r.confirmed && usedRootIds().has(r.id));
      r.abs = input.value;
      if (!usedRootIds().has(r.id)) {
        note.textContent = T.rootUnused;
        note.className = 'note';
        updateSave();
        return;
      }
      const p = rootProblem(r);
      const eff = effectiveRoot(r);
      note.textContent = p || (eff && eff !== r.abs.trim() ? T.rootUsing(eff) : '');
      note.className = p ? 'note warn' : 'note';
      updateSave();
    };
    input.addEventListener('input', () => { r.guessed = false; sync(); });
    label.append(input);
    li.append(label, note, ok);
    li.dataset.root = r.id;
    input.dataset.root = r.id;
    // Only paths this OS can use: a Mac path is no help on Windows.
    const others = r.guesses.filter((g) => g.path !== r.abs && (g.style === 'win') === onWindows).slice(0, 3);
    if (others.length) {
      const box = el('div', 'chips');
      box.append(el('span', 'hint', T.other));
      for (const g of others) {
        const b = el('button', 'chip mono', g.path);
        b.type = 'button';
        b.addEventListener('click', () => { input.value = g.path; r.guessed = true; r.confirmed = false; sync(); });
        box.append(b);
      }
      li.append(box);
    }
    sync();
    return li;
  }));
}

function removeRoot(id) {
  state.roots = state.roots.filter((r) => r.id !== id);
  state.files = state.files.filter((f) => f.root !== id);
  state.masks = state.masks.filter((m) => m.root !== id);
  for (const [uid, v] of state.manual) if (v.startsWith(`${id}\u0000`)) state.manual.delete(uid);
  $('#scanStatus').textContent = '';
  rematch();
  renderResults();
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

const shown = (f) => (isDriveName(f.segs[0]) ? f.segs.slice(1) : f.segs).join('/');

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
  const st = $('#saveStatus');
  st.replaceChildren();
  if (bad.length) {
    st.append(el('span', null, T.needRoot(bad.map((r) => (r.drive ? T.driveName : r.name)).join(', ')) + ' '));
    const go = el('button', 'chip', T.goToPath);
    go.type = 'button';
    go.addEventListener('click', () => {
      const input = document.querySelector(`.root input[data-root="${bad[0].id}"]`);
      if (!input) return;
      input.scrollIntoView({ block: 'center' });
      input.focus();
      input.classList.add('attn');
      setTimeout(() => input.classList.remove('attn'), 1600);
    });
    st.append(go);
  }
}

// Owner 2026-12-09: saving downloads the fixed project at once, in every
// browser; no write access to the project folder is asked for.
async function save() {
  const links = new Map();
  for (const [uid, r] of state.matches) {
    if (r.status !== 'linked') continue;
    const root = state.roots.find((x) => x.id === r.file.root);
    links.set(uid, { file: r.file, abs: absolutePath(effectiveRoot(root), r.file.segs) });
  }
  const pf = projectLocation();
  const ign = new Set([...ignored].filter((uid) => state.matches.get(uid)?.status !== 'linked'));
  const base = projectBase();
  // A project this tool already made keeps one ".relinked", not two.
  const outBase = base.replace(/\.relinked(?: \(\d+\))?$/i, '') || base;
  const projDir = pf ? pf.segs.slice(0, -1).map(nkey).join('/') : null;
  const masks = pf
    ? state.masks.find((m) => m.root === pf.root && m.parentSegs.map(nkey).join('/') === projDir)
    : state.masks[0];
  const st = $('#saveStatus');
  let msg = '';
  $('#save').disabled = true;
  try {
    const res = applyLinks(state.xml, links, pf, ign);
    const gz = await gzip(new TextEncoder().encode(res.xml));
    const blob = new Blob([gz], { type: 'application/octet-stream' });
    const name = `${outBase}.relinked.prproj`;
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    msg = `${T.saved(res.changed, res.cleared, res.ignored)} ${T.downloaded(name)}${masks ? ' ' + T.masksManual(`${base} Masks`, `${outBase}.relinked Masks`) : ''}`;
  } catch (e) {
    msg = T.saveFail;
  }
  updateSave();
  st.textContent = msg;
}

/* ---------- wiring ---------- */
fillText();
$('#pickerHint').hidden = !(onWindows && window.showDirectoryPicker);
$('#browserNote').textContent = T.browserNote;
$('#browserNote').hidden = !!window.showDirectoryPicker;
// Chrome/Edge: a file handle lets the folder window open where the project is.
$('#pickProject').addEventListener('click', async () => {
  if (window.showOpenFilePicker) {
    try {
      const [h] = await window.showOpenFilePicker({ id: 'relink-project', types: [{ description: 'Premiere Pro project', accept: { 'application/x-premiere-project': ['.prproj'] } }] });
      state.projectHandle = h;
      loadProject(await h.getFile());
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  $('#projectInput').click();
});
$('#projectInput').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; state.projectHandle = null; if (f) loadProject(f); });
$('#useProjectFolder').addEventListener('click', () => addFolder(state.projectHandle ? { startIn: state.projectHandle } : {}));
$('#addFolder').addEventListener('click', () => addFolder());
$('#addFolder2').addEventListener('click', () => addFolder());
$('#folderInput').addEventListener('change', (e) => {
  const files = e.target.files;
  if (files && files.length) afterScan(scanFromInput(files));
  e.target.value = '';
});
$('#save').addEventListener('click', save);
