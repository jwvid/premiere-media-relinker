// Premiere Pro project (.prproj) media relinker core. Pure functions, no DOM.
//
// A .prproj stores every media file in a <Media> object with several paths:
// FilePath, ActualMediaFilePath, RelativePath (relative to the project; Mac
// "/" or Windows "\" style) and MediaFileHistoryN (paths on earlier PCs).
// Premiere often fails to relink on another PC even when the files sit in the
// same folder structure: different mount roots (/Volumes/NAS vs Z:\), Korean
// names stored NFC on one OS and NFD on the other, "\" relative paths, double
// slashes, and proxies that share file names across folders.
//
// This module matches each media file against a file list the user picked,
// by name and by how many parent folders agree, and rewrites the paths with
// the exact names the current OS reported.

export const SKIP_DIRS = new Set([
  '@eadir', '#recycle', '#snapshot', '.trash', '.trashes', '.spotlight-v100', '.fseventsd',
  '.temporaryitems', '$recycle.bin', 'system volume information', 'node_modules', '.git',
  'adobe premiere pro auto-save', 'adobe premiere pro (beta) auto-save', 'media cache files',
  'media cache', 'peak files', 'adobe premiere pro audio previews', 'adobe premiere pro video previews',
]);

export function shouldSkipDir(name) {
  const n = name.normalize('NFC').toLowerCase();
  return SKIP_DIRS.has(n) || n.startsWith('.');
}

const key = (s) => s.normalize('NFC').toLowerCase();

export function splitPath(p) {
  const s = String(p || '').replace(/\\/g, '/');
  return s.split('/').filter((x) => x && x !== '.');
}

function decodeXml(s) {
  return s
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}
export function encodeXml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const MEDIA_RE = /<Media ObjectUID="([^"]+)"[^>]*>([\s\S]*?)<\/Media>/g;
const FIELD_RE = /<(FilePath|ActualMediaFilePath|RelativePath|MediaFileHistory\d+|Title|IsProxy)>([^<]*)<\/\1>/g;
const PROXY_LINK_RE = /<Content Version="\d+">\s*<ProxyMedia ObjectURef="([^"]+)"\/>[\s\S]*?<\/Content>\s*<Media ObjectURef="([^"]+)"\/>/g;

function looksLikeFile(p) {
  return /[\\/]/.test(p) && /\.[A-Za-z0-9]{1,6}$/.test(p.trim());
}

/** Media files referenced by the project. */
export function parseProject(xml) {
  if (!/<PremiereData[\s>]/.test(xml.slice(0, 4096))) throw new Error('NOT_PREMIERE');
  const proxyOf = new Map();
  for (const m of xml.matchAll(PROXY_LINK_RE)) proxyOf.set(m[1], m[2]);
  const media = [];
  const seen = new Set();
  for (const m of xml.matchAll(MEDIA_RE)) {
    const uid = m[1];
    if (seen.has(uid)) continue;
    seen.add(uid);
    const f = { paths: [], relPaths: [], title: '', isProxy: false };
    for (const x of m[2].matchAll(FIELD_RE)) {
      const v = decodeXml(x[2]).trim();
      if (x[1] === 'Title') f.title = v;
      else if (x[1] === 'IsProxy') f.isProxy = v === 'true';
      else if (x[1] === 'RelativePath') f.relPaths.push(v);
      else if (v) f.paths.push({ kind: x[1], value: v });
    }
    const main = f.paths.find((p) => p.kind === 'FilePath');
    if (!main || !looksLikeFile(main.value)) continue;
    const name = splitPath(main.value).pop();
    media.push({
      uid,
      name,
      title: f.title,
      isProxy: f.isProxy || proxyOf.has(uid),
      proxyFor: proxyOf.get(uid) || null,
      paths: f.paths,
      relPaths: f.relPaths,
    });
  }
  const lk = xml.match(/<project\.settings\.lastknowngoodprojectpath>([^<]*)</);
  return { media, lastProjectPath: lk ? decodeXml(lk[1]) : null };
}

/**
 * File index over the folders the user picked.
 * roots: [{ id, name }]; files: [{ root, segs }] where segs starts with the root
 * folder name and ends with the file name, exactly as the OS reported them.
 */
export function buildIndex(files) {
  const byName = new Map();
  const byStem = new Map();
  const add = (map, k, f) => {
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(f);
  };
  for (const f of files) {
    const n = f.segs[f.segs.length - 1];
    add(byName, key(n), f);
    add(byStem, stemKey(n), f);
  }
  return { byName, byStem, count: files.length };
}

const MEDIA_EXT = 'mp4|mov|mxf|m4v|avi|mkv|mts|m2ts|wav|mp3|m4a|aac|aif|aiff|png|jpe?g|tiff?|psd|gif|heic|webm|braw|r3d|crm|insv|lrv';
// "a.MP4.mp4", "a.MP4_001.mp4": names Project Manager or a copy tool gave to
// collected files. The real file is "a.MP4".
const COPY_NAME = new RegExp(`^(.+\\.(?:${MEDIA_EXT}))(?:_\\d{1,4})?\\.[A-Za-z0-9]{2,5}$`, 'i');
export function copyNameOriginal(name) {
  const m = name.match(COPY_NAME);
  return m ? m[1] : null;
}
function stemKey(name) {
  return key(name).replace(/\.[a-z0-9]{1,5}$/, '');
}

function tailMatch(a, b) {
  // number of equal trailing segments (NFC, case-insensitive)
  let n = 0;
  for (let i = a.length - 1, j = b.length - 1; i >= 0 && j >= 0; i--, j--) {
    if (key(a[i]) !== key(b[j])) break;
    n++;
  }
  return n;
}

const dirOf = (segs) => segs.slice(0, -1);
const sameDir = (a, b) => a.length === b.length && a.every((s, i) => key(s) === key(b[i]));
const fileId = (f) => `${f.root}\u0000${f.segs.join('\u0000')}`;
const PROXY_DIR = /^(proxies|proxy|프록시)$/i;

// Current paths (FilePath, ActualMediaFilePath) outrank history and relative
// paths: a copy that matches an old PC's folder must not beat the real one.
function scoreCandidate(m, c) {
  const cdir = dirOf(c.segs);
  let primary = 0;
  let secondary = 0;
  for (const p of m.paths) {
    const t = tailMatch(dirOf(splitPath(p.value)), cdir);
    if (p.kind === 'FilePath' || p.kind === 'ActualMediaFilePath') primary = Math.max(primary, t);
    else secondary = Math.max(secondary, t);
  }
  for (const r of m.relPaths) secondary = Math.max(secondary, tailMatch(dirOf(splitPath(r).filter((s) => s !== '..')), cdir));
  return primary * 100 + Math.min(secondary, 99);
}

/**
 * Decide a file for every media item.
 * manual: Map(uid -> fileId | null) of choices the user made.
 * Returns Map(uid -> { status: 'linked'|'choose'|'missing', file?, options?, score? }).
 */
export function matchAll(project, index, manual = new Map(), opts = {}) {
  const near = opts.projectSegs ? dirOf(opts.projectSegs) : null;
  const closeness = (c) => {
    if (!near) return 0;
    let i = 0;
    while (i < near.length && i < c.segs.length && key(near[i]) === key(c.segs[i])) i++;
    return i;
  };
  const result = new Map();
  const files = new Map();
  for (const list of index.byName.values()) for (const f of list) files.set(fileId(f), f);

  // Tiers: the exact name; else the name before a copy tool renamed it; else,
  // for proxies only, the same name with another extension (.mp4 vs .mov proxy).
  const candidatesFor = (m) => {
    const names = new Set([m.name]);
    for (const p of m.paths) names.add(splitPath(p.value).pop() || '');
    const collect = (keys, map) => {
      const out = new Map();
      // Keyed by folder path only: the same folder picked twice must not
      // turn every file into a tie.
      for (const k of keys) for (const f of map.get(k) || []) {
        const id = f.segs.map(key).join('/');
        if (!out.has(id)) out.set(id, f);
      }
      return [...out.values()];
    };
    let c = collect([...names].map(key), index.byName);
    if (c.length) return { tier: 0, list: c };
    const orig = [...names].map(copyNameOriginal).filter(Boolean);
    c = collect(orig.map(key), index.byName);
    if (c.length) return { tier: 1, list: c };
    if (m.isProxy) {
      c = collect([...names].map(stemKey), index.byStem);
      if (c.length) return { tier: 2, list: c };
    }
    return { tier: -1, list: [] };
  };

  const decide = (m, extra) => {
    if (manual.has(m.uid)) {
      const id = manual.get(m.uid);
      const f = id && files.get(id);
      if (f) return { status: 'linked', file: f, score: 999, manual: true };
    }
    const { tier, list: cands } = candidatesFor(m);
    if (!cands.length) return { status: 'missing' };
    const tag = (r) => (tier > 0 ? { ...r, renamed: tier } : r);
    const scored = cands
      .map((c) => ({ c, s: scoreCandidate(m, c) + (extra ? extra(c) : 0) }))
      .sort((a, b) => b.s - a.s);
    if (scored.length === 1) {
      // A proxy name can repeat in other folders that were not scanned; only
      // trust a lone proxy candidate when its folder agrees with the project.
      if (m.isProxy && scored[0].s < 100) return { status: 'choose', options: [scored[0].c] };
      return tag({ status: 'linked', file: scored[0].c, score: scored[0].s });
    }
    if (scored[0].s > scored[1].s && scored[0].s >= 1) return tag({ status: 'linked', file: scored[0].c, score: scored[0].s });
    const top = scored.filter((x) => x.s === scored[0].s).map((x) => x.c);
    // Copies of one file (same size) in several folders: any copy plays the
    // same, so take the one nearest the project file.
    if (top.length > 1 && top.every((c) => c.size != null && c.size === top[0].size) && !m.isProxy) {
      const pick = [...top].sort((a, b) => closeness(b) - closeness(a))[0];
      return tag({ status: 'linked', file: pick, score: scored[0].s, copies: top.length });
    }
    return { status: 'choose', options: top.length > 1 ? top : scored.slice(0, 8).map((x) => x.c) };
  };

  // 1) originals
  for (const m of project.media) if (!m.isProxy) result.set(m.uid, decide(m));

  // 2) learn folder moves from what is already linked: old dir -> new dir
  const moves = new Map();
  for (const m of project.media) {
    const r = result.get(m.uid);
    if (!r || r.status !== 'linked') continue;
    for (const p of m.paths) {
      const k = dirOf(splitPath(p.value)).map(key).join('/');
      if (!moves.has(k)) moves.set(k, new Set());
      moves.get(k).add(dirOf(r.file.segs).map(key).join('/'));
    }
  }
  const moveBonus = (m) => (c) => {
    const cd = dirOf(c.segs).map(key).join('/');
    for (const p of m.paths) {
      const set = moves.get(dirOf(splitPath(p.value)).map(key).join('/'));
      if (set && set.has(cd)) return 5000;
    }
    return 0;
  };
  for (const m of project.media) {
    if (m.isProxy) continue;
    const r = result.get(m.uid);
    if (r.status === 'choose') result.set(m.uid, decide(m, moveBonus(m)));
  }

  // 3) proxies: prefer the Proxies folder next to where the original was found
  for (const m of project.media) {
    if (!m.isProxy) continue;
    const orig = m.proxyFor && result.get(m.proxyFor);
    const odir = orig && orig.status === 'linked' ? dirOf(orig.file.segs) : null;
    const bonus = (c) => {
      let b = moveBonus(m)(c);
      if (odir) {
        const cd = dirOf(c.segs);
        if (cd.length === odir.length + 1 && sameDir(cd.slice(0, -1), odir)) b += PROXY_DIR.test(cd[cd.length - 1].normalize('NFC')) ? 20000 : 10000;
        else if (sameDir(cd, odir)) b += 8000;
      }
      return b;
    };
    result.set(m.uid, decide(m, bonus));
  }
  return result;
}

/** Path style of an absolute path the user gave. */
export function pathStyle(abs) {
  return /^[A-Za-z]:[\\/]|^\\\\/.test(abs) ? 'win' : 'posix';
}

/** Absolute path of a found file, given the absolute path of its root folder. */
export function absolutePath(rootAbs, segs) {
  const style = pathStyle(rootAbs);
  const sep = style === 'win' ? '\\' : '/';
  let base = rootAbs.replace(/[\\/]+$/, '');
  // The folder's own name is written as the OS reported it (NFC or NFD), not
  // as typed or guessed from the project, so every part below the typed
  // prefix keeps the file system's exact form.
  const cut = Math.max(base.lastIndexOf('/'), base.lastIndexOf('\\'));
  if (cut >= 0 && key(base.slice(cut + 1)) === key(segs[0])) base = base.slice(0, cut + 1) + segs[0];
  return [base, ...segs.slice(1)].join(sep);
}

/**
 * Guesses where a picked folder lives, from the old paths of the media found
 * in it. Returns [{ path, style, votes }], most votes first.
 */
export function guessRootPaths(project, matches, rootId, rootName) {
  const votes = new Map();
  for (const m of project.media) {
    const r = matches.get(m.uid);
    if (!r || r.status !== 'linked' || r.file.root !== rootId) continue;
    const rel = r.file.segs; // includes root name first
    for (const p of m.paths) {
      const raw = p.value;
      const segs = splitPath(raw);
      if (tailMatch(segs, rel) < rel.length) continue;
      const keep = segs.length - rel.length + 1; // up to and including root name
      let guess;
      if (/^(\\\\|\/\/)[^\\/]/.test(raw) && !/^[A-Za-z]:/.test(segs[0])) guess = '\\\\' + segs.slice(0, keep).join('\\');
      else if (/^[A-Za-z]:$/.test(segs[0])) guess = segs.slice(0, keep).join('\\');
      else guess = '/' + segs.slice(0, keep).join('/');
      if (key(splitPath(guess).pop() || '') !== key(rootName)) continue;
      votes.set(guess, (votes.get(guess) || 0) + 1);
    }
  }
  return [...votes.entries()]
    .map(([path, n]) => ({ path, style: pathStyle(path), votes: n }))
    .sort((a, b) => b.votes - a.votes);
}

function relativeSegs(fromDir, toSegs) {
  let i = 0;
  while (i < fromDir.length && i < toSegs.length - 1 && fromDir[i] === toSegs[i]) i++;
  return [...Array(fromDir.length - i).fill('..'), ...toSegs.slice(i)];
}

/**
 * Rewrites the project. links: Map(uid -> { file, abs }).
 * projectFile: { root, segs } where the relinked project will sit (for RelativePath), or null.
 */
/**
 * ignore: Set(uid) of media the user no longer needs. They get Premiere's own
 * offline mark (what Link Media's "Offline" button writes), so Premiere opens
 * the project without asking for them. Paths stay as they were.
 */
export function applyLinks(xml, links, projectFile, ignore = new Set()) {
  let changed = 0;
  let cleared = 0;
  let ignored = 0;
  const out = xml.replace(MEDIA_RE, (whole, uid, body) => {
    const l = links.get(uid);
    if (!l && ignore.has(uid)) {
      ignored++;
      if (/<OfflineReason>/.test(body)) return whole;
      const indent = (body.match(/\n(\s*)</) || [, '\t\t'])[1];
      return whole.replace(body, body.replace(/\s*$/, '') + `\n${indent}<OfflineReason>5</OfflineReason>\n\t`);
    }
    if (!l) return whole;
    changed++;
    const abs = encodeXml(l.abs);
    // OfflineReason: Premiere marked the file offline (Link Media "Offline",
    // or not found on another PC). Left in place, Premiere keeps it offline
    // even though the path is right now.
    let b = body
      .replace(/\s*<OfflineReason>[^<]*<\/OfflineReason>/, () => { cleared++; return ''; })
      .replace(/<FilePath>[^<]*<\/FilePath>/, `<FilePath>${abs}</FilePath>`)
      .replace(/<ActualMediaFilePath>[^<]*<\/ActualMediaFilePath>/, `<ActualMediaFilePath>${abs}</ActualMediaFilePath>`);
    if (projectFile && projectFile.root === l.file.root) {
      const rel = relativeSegs(dirOf(projectFile.segs), l.file.segs);
      const relStr = (sep) => (rel[0] === '..' ? '' : '.' + sep) + rel.join(sep);
      b = b.replace(/<RelativePath>([^<]*)<\/RelativePath>/g, (_, old) => {
        const sep = old.includes('\\') && !old.includes('/') ? '\\' : '/';
        return `<RelativePath>${encodeXml(relStr(sep))}</RelativePath>`;
      });
    }
    return whole.replace(body, b);
  });
  return { xml: out, changed, cleared, ignored };
}

export function isGzip(bytes) {
  return bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}
