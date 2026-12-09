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
    s2hint: '고른 폴더와 그 하위 폴더에서 같은 이름의 파일을 찾습니다. 미디어가 프로젝트 폴더 밖에 있으면 다른 폴더를 더 고를 수 있습니다. 브라우저가 "업로드" 확인을 물어도 파일은 올라가지 않습니다.',
    addFolder: '다른 폴더 직접 고르기',
    useProjectFolder: '예, 이 폴더에서 찾기',
    suggestQ: (n) => `이 프로젝트 파일(${n})이 있는 폴더에서 찾을까요?`,
    suggestHintAuto: '누르면 브라우저의 폴더 창이 프로젝트가 있는 폴더에서 열립니다. 창에서 "폴더 선택"(Mac은 "선택")을 누르면 그 폴더와 하위 폴더에서 찾습니다. 브라우저가 폴더를 읽어도 되는지 한 번 묻는 것은 정상입니다.',
    suggestHintManual: '이 브라우저는 폴더 창을 프로젝트 위치에서 열어 주지 못합니다. 폴더 창에서 프로젝트 파일이 있는 폴더로 이동해 골라 주세요.',
    projectNotInFolder: ' 고른 폴더 안에서 프로젝트 파일을 찾지 못했습니다. 프로젝트가 들어 있는 폴더(또는 그 위 폴더)를 고르면 원래 프로젝트 옆에 바로 저장할 수 있습니다.',
    browserNote: '이 브라우저에서는 일부 기능이 제한됩니다(폴더 창이 프로젝트 위치에서 열리지 않고, 저장은 내려받기로만 됩니다). PC의 Chrome이나 Edge를 권장합니다.',
    browserTitle: '잘 동작하는 브라우저',
    browsers: [
      ['권장: PC의 Chrome, Microsoft Edge 최신 버전 (Windows 10, 11, macOS)', '모든 기능이 동작합니다. 폴더 창이 프로젝트가 있는 폴더에서 열리고, 고친 프로젝트를 원래 프로젝트 옆에 바로 저장하며 마스크 폴더도 함께 복사합니다. Windows에서는 Chrome 158과 Edge 158로, macOS에서는 Chrome 계열 브라우저로 확인했습니다.'],
      ['네이버 웨일, Opera 등 Chrome 기반 브라우저', '대부분 같은 기능을 쓸 수 있지만 따로 확인하지는 않았습니다. Brave는 폴더 접근 기능이 기본으로 꺼져 있어 내려받기로만 저장됩니다.'],
      ['Safari, Firefox', '찾기와 고치기는 되지만 폴더 창이 프로젝트 위치에서 열리지 않고, 폴더를 고를 때 "업로드" 확인이 나올 수 있습니다(파일은 올라가지 않습니다). 저장은 내려받기로만 되므로 받은 파일을 원래 프로젝트 폴더로 옮기고, 마스크 폴더가 있으면 이름을 맞춰 복사해야 합니다.'],
      ['휴대폰, 태블릿', '폴더를 고를 수 없어 쓸 수 없습니다.'],
      ['브라우저가 열어 주지 않는 폴더', '바탕 화면, 문서, 다운로드 폴더 자체와 C:\\ 같은 내장 드라이브 전체, macOS 시스템 폴더는 고를 수 없습니다. 그 안의 프로젝트 폴더를 골라 주세요. NAS와 네트워크 드라이브(Z:\\, \\\\서버\\공유, /Volumes/…)는 고를 수 있습니다.'],
    ],
    addFolder2: '다른 폴더에서 더 찾기',
    pickerHint: '바탕 화면, 문서, 다운로드 폴더 자체와 C:\\ 같은 내장 드라이브 전체는 브라우저가 열지 못합니다("이 폴더를 열 수 없음"). 그 안의 폴더를 골라 주세요.',
    scanFail: (e) => `폴더를 읽지 못했습니다. 다시 골라 주세요. (${e})`,
    scanSkipped: (n, ex) => `. 읽을 권한이 없는 폴더 ${n.toLocaleString()}개는 건너뛰었습니다(${ex}).`,
    driveName: '드라이브 전체',
    driveLabel: '이 드라이브의 경로 (예: E:\\ 또는 \\\\서버\\공유)',
    rootConfirm: onWindows ? '프로젝트에 남아 있던 예전 PC의 경로입니다. 이 PC에서도 같은 경로인지 확인해 주세요. 탐색기 주소 칸에 붙여 넣어 폴더가 열리면 맞는 경로입니다.' : '프로젝트에 남아 있던 예전 PC의 경로입니다. 이 Mac에서도 같은 경로인지 확인해 주세요. Finder에서 Shift+Command+G를 누르고 붙여 넣어 폴더가 열리면 맞는 경로입니다.',
    confirmPath: '이 경로가 맞습니다',
    removeRoot: '이 폴더 빼기',
    writeFail: '이 폴더에는 쓸 수 없어서(읽기 전용이거나 권한 없음) 파일로 내려받았습니다.',
    masksFail: (a, b) => `마스크 폴더는 복사하지 못했습니다. "${a}" 폴더를 같은 자리에 복사해 이름을 "${b}"로 바꿔 주세요.`,
    scanning: (n) => `폴더를 읽는 중입니다. 파일 ${n.toLocaleString()}개 확인`,
    scanned: (n, k) => `파일 ${n.toLocaleString()}개를 확인했습니다. 그중 관련 파일 ${k.toLocaleString()}개`,
    rootLabel: '이 폴더의 전체 경로',
    rootHint: onWindows
      ? '탐색기에서 폴더를 Shift+오른쪽 클릭한 뒤 "경로로 복사"로 복사해 붙여 넣을 수 있습니다.'
      : 'Finder에서 폴더를 고른 뒤 Option+Command+C로 경로를 복사해 붙여 넣을 수 있습니다.',
    rootGuess: '프로젝트에 남은 경로로 추정했습니다. 이 PC에서의 경로와 다르면 고쳐 주세요.',
    rootNoGuess: '경로를 추정하지 못했습니다. 이 PC에서의 전체 경로를 붙여 넣어 주세요.',
    rootUsing: (p) => `이 경로로 씁니다: ${p}`,
    rootOtherOs: (p) => onWindows ? `다른 PC(Mac)에서는 ${p} 였습니다. 이 PC에서 같은 폴더의 경로를 붙여 넣어 주세요.` : `다른 PC(Windows)에서는 ${p} 였습니다. Mac에서는 보통 /Volumes/공유 이름/… 형식입니다. Finder에서 폴더를 고르고 Option+Command+C로 복사해 붙여 넣어 주세요.`,
    goToPath: '경로 입력 칸으로 이동',
    writing: '원래 프로젝트 옆에 저장하는 중입니다.',
    copyingMasks: '마스크 폴더를 복사하는 중입니다.',
    savedBeside: (n) => `원래 프로젝트와 같은 폴더에 "${n}"로 저장했습니다.`,
    masksCopied: (n, c) => `마스크 폴더도 "${n}"로 복사했습니다(파일 ${c}개).`,
    downloaded: (n) => `"${n}"을 받았습니다. 원래 프로젝트가 있는 폴더로 옮겨 주세요.`,
    masksManual: (a, b) => `이 프로젝트에는 마스크 폴더 "${a}"가 있습니다. 같은 자리에서 이 폴더를 복사해 이름을 "${b}"로 바꿔 주세요. 그렇지 않으면 Premiere가 마스크 파일 누락을 묻습니다("찾기"로 원래 폴더를 골라도 됩니다).`,
    saveFail: '저장하지 못했습니다. 다시 눌러 주세요.',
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
    s4hint: 'Chrome과 Edge에서는 원래 프로젝트 옆에 새 이름으로 바로 저장하고, 마스크 폴더(프로젝트이름 Masks)가 있으면 함께 복사합니다(폴더 쓰기 허용을 묻습니다). 원본은 덮어쓰지 않습니다. 다른 브라우저에서는 받은 파일을 원래 프로젝트 폴더로 옮겨 주세요.',
    save: '고친 프로젝트 저장',
    needRoot: (n) => `이 폴더의 전체 경로를 먼저 적거나 확인해 주세요: ${n}`,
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
    s2hint: 'Files with the same names are searched in the chosen folder and its subfolders. If media sit outside the project folder, add more folders. If the browser asks to "upload", nothing is uploaded.',
    addFolder: 'Choose another folder',
    useProjectFolder: 'Yes, search this folder',
    suggestQ: (n) => `Search the folder that holds this project (${n})?`,
    suggestHintAuto: 'The browser\'s folder window opens at the project\'s folder. Press "Select Folder" (on a Mac, "Select") there to search it and its subfolders. The browser asking once whether the page may read the folder is normal.',
    suggestHintManual: 'This browser cannot open the folder window at the project\'s location. Go to the folder that holds the project file in the folder window and choose it.',
    projectNotInFolder: ' The project file was not found in the chosen folder. Choose the folder that holds the project (or one above it) to save beside the original.',
    browserNote: 'Some features are limited in this browser (the folder window does not open at the project, and saving is download only). Chrome or Edge on a computer is recommended.',
    browserTitle: 'Browsers it works best in',
    browsers: [
      ['Recommended: Chrome or Microsoft Edge, latest version, on a computer (Windows 10/11, macOS)', 'Everything works: the folder window opens at the project\'s folder, and the fixed project is saved beside the original with its masks folder copied. Checked with Chrome 158 and Edge 158 on Windows and a Chrome-based browser on macOS.'],
      ['Other Chrome-based browsers (Naver Whale, Opera and so on)', 'Mostly the same, but not checked separately. Brave turns folder access off by default, so it saves by download only.'],
      ['Safari, Firefox', 'Finding and fixing work, but the folder window does not open at the project, and choosing a folder shows an "upload" prompt (nothing is uploaded). Saving is download only: move the file into the original project folder, and copy and rename the masks folder if there is one.'],
      ['Phones and tablets', 'Not supported: folders cannot be chosen.'],
      ['Folders the browser will not open', 'The Desktop, Documents and Downloads folders themselves, a whole internal drive such as C:\\, and macOS system folders. Choose the project folder inside them. NAS and network drives (Z:\\, \\\\server\\share, /Volumes/…) can be chosen.'],
    ],
    addFolder2: 'Search another folder',
    pickerHint: 'The browser cannot open the Desktop, Documents or Downloads folder itself, or a whole internal drive such as C:\\ ("Can\'t open this folder"). Choose a folder inside it.',
    scanFail: (e) => `Could not read the folder. Please choose it again. (${e})`,
    scanSkipped: (n, ex) => `. Skipped ${n.toLocaleString()} folders without read permission (${ex}).`,
    driveName: 'Whole drive',
    driveLabel: 'Path of this drive (for example E:\\ or \\\\server\\share)',
    rootConfirm: onWindows ? 'This path comes from another PC and was saved in the project. Check that it is the same on this PC: paste it into the File Explorer address bar; if the folder opens, it is right.' : 'This path comes from another computer and was saved in the project. Check that it is the same on this Mac: in Finder press Shift+Command+G and paste it; if the folder opens, it is right.',
    confirmPath: 'This path is correct',
    removeRoot: 'Remove this folder',
    writeFail: 'This folder cannot be written (read-only or no permission), so the file was downloaded instead.',
    masksFail: (a, b) => `The masks folder could not be copied. Copy the folder "${a}" in the same place and rename the copy to "${b}".`,
    scanning: (n) => `Reading the folder. ${n.toLocaleString()} files checked`,
    scanned: (n, k) => `Checked ${n.toLocaleString()} files, ${k.toLocaleString()} of them relevant`,
    rootLabel: 'Full path of this folder',
    rootHint: onWindows
      ? 'In File Explorer, Shift+right-click the folder and choose "Copy as path".'
      : 'In Finder, select the folder and press Option+Command+C to copy its path.',
    rootGuess: 'Guessed from paths saved in the project. Fix it if it differs on this PC.',
    rootNoGuess: 'Could not guess the path. Paste the full path on this PC.',
    rootUsing: (p) => `This path will be used: ${p}`,
    rootOtherOs: (p) => onWindows ? `On the other PC (Mac) it was ${p}. Paste the path of the same folder on this PC.` : `On the other PC (Windows) it was ${p}. On a Mac it is usually /Volumes/<share>/…. Select the folder in Finder, press Option+Command+C and paste.`,
    goToPath: 'Go to the path box',
    writing: 'Saving beside the original project.',
    copyingMasks: 'Copying the masks folder.',
    savedBeside: (n) => `Saved as "${n}" in the folder of the original project.`,
    masksCopied: (n, c) => `The masks folder was copied to "${n}" too (${c} files).`,
    downloaded: (n) => `Downloaded "${n}". Move it into the folder of the original project.`,
    masksManual: (a, b) => `This project has a masks folder "${a}". Copy it in the same place and rename the copy to "${b}". Otherwise Premiere reports missing mask files (you can also pick the original folder with "Locate").`,
    saveFail: 'Could not save. Please try again.',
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
    s4hint: 'In Chrome and Edge the file is saved under a new name beside the original project, and a masks folder (project name + Masks) is copied too (the browser asks for write access). Nothing is overwritten. In other browsers, move the downloaded file into the original project folder.',
    save: 'Save fixed project',
    needRoot: (n) => `Fill in or confirm the full path of this folder first: ${n}`,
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
  $('#browsers').replaceChildren(...T.browsers.map(([h, t]) => {
    const li = el('li');
    li.append(el('strong', null, h), el('span', null, ` ${t}`));
    return li;
  }));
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
    + (sk.length ? T.scanSkipped(sk.length, sk.slice(0, 3).join(', ') + (sk.length > 3 ? ', …' : '')) : '')
    + (projectLocation() ? '' : T.projectNotInFolder);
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
  if (!p) return T.rootNoGuess;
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
      note.textContent = p || (eff && eff !== r.abs.trim() ? T.rootUsing(eff) : (r.guessed ? T.rootGuess : ''));
      note.className = p ? 'note warn' : 'note';
      updateSave();
    };
    input.addEventListener('input', () => { r.guessed = false; sync(); });
    label.append(input);
    li.append(label, note, ok);
    const otherOs = r.guesses.find((g) => (g.style === 'win') !== onWindows);
    if (otherOs && !r.guesses.some((g) => (g.style === 'win') === onWindows)) li.append(el('p', 'hint', T.rootOtherOs(otherOs.path)));
    li.append(el('p', 'hint', T.rootHint));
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

async function copyDir(from, to) {
  let n = 0;
  for await (const e of from.values()) {
    if (e.kind === 'directory') n += await copyDir(e, await to.getDirectoryHandle(e.name, { create: true }));
    else {
      const w = await (await to.getFileHandle(e.name, { create: true })).createWritable();
      await w.write(await e.getFile());
      await w.close();
      n++;
    }
  }
  return n;
}

// A name that does not exist yet: never overwrite anything in the folder.
async function freeName(dir, base) {
  for (let i = 1; i < 100; i++) {
    const name = i === 1 ? `${base}.relinked` : `${base}.relinked (${i})`;
    let taken = false;
    try { await dir.getFileHandle(`${name}.prproj`); taken = true; } catch { /* free */ }
    if (!taken) {
      try { await dir.getDirectoryHandle(`${name} Masks`); taken = true; } catch { /* free */ }
    }
    if (!taken) return name;
  }
  return `${base}.relinked ${Date.now()}`;
}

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
  const masks = pf && state.masks.find((m) => m.root === pf.root && m.parentSegs.map(nkey).join('/') === projDir);
  const st = $('#saveStatus');
  let msg = '';
  $('#save').disabled = true;
  // Ask for write access first: the click's permission to prompt runs out
  // after a few seconds, and compressing a large project can take longer.
  let dir = pf && pf.dirHandle;
  if (dir && dir.requestPermission) {
    const perm = await dir.requestPermission({ mode: 'readwrite' }).catch(() => 'denied');
    if (perm !== 'granted') dir = null;
  } else dir = null;
  const res = applyLinks(state.xml, links, pf, ign);
  const gz = await gzip(new TextEncoder().encode(res.xml));
  const blob = new Blob([gz], { type: 'application/octet-stream' });
  const summary = T.saved(res.changed, res.cleared, res.ignored);
  const download = () => {
    const name = `${outBase}.relinked.prproj`;
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    return `${T.downloaded(name)}${masks ? ' ' + T.masksManual(`${base} Masks`, `${outBase}.relinked Masks`) : ''}`;
  };
  try {
    // Preferred: write beside the original project and copy its Masks folder,
    // so relative paths and Premiere's new masking stay intact.
    let written = '';
    if (dir) {
      st.textContent = T.writing;
      try {
        const name = await freeName(dir, outBase);
        const w = await (await dir.getFileHandle(`${name}.prproj`, { create: true })).createWritable();
        await w.write(blob);
        await w.close();
        written = name;
      } catch (e) {
        // Read-only share, no permission, full disk: the file is still worth having.
        msg = `${summary} ${T.writeFail} ${download()}`;
      }
    }
    if (written) {
      msg = `${summary} ${T.savedBeside(`${written}.prproj`)}`;
      if (masks && masks.handle) {
        st.textContent = T.copyingMasks;
        try {
          const copied = await copyDir(masks.handle, await dir.getDirectoryHandle(`${written} Masks`, { create: true }));
          if (copied) msg += ' ' + T.masksCopied(`${written} Masks`, copied);
        } catch (e) {
          msg += ' ' + T.masksFail(`${base} Masks`, `${written} Masks`);
        }
      }
    } else if (!msg) {
      msg = `${summary} ${download()}`;
    }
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
