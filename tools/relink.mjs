#!/usr/bin/env node
// Command-line run of the same logic the web app uses (for tests).
// node tools/relink.mjs <project.prproj> <folder>[=<absolute path>] ... [--out file] [--json]
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import path from 'node:path';
import { parseProject, buildIndex, matchAll, guessRootPaths, absolutePath, applyLinks, shouldSkipDir, isGzip } from '../src/relinker.js';

const args = process.argv.slice(2);
const oi = args.indexOf('--out'); const out = oi >= 0 ? args.splice(oi, 2)[1] : null;
const json = args.includes('--json'); if (json) args.splice(args.indexOf('--json'), 1);
const [proj, ...folders] = args;
const raw = readFileSync(proj);
const xml = (isGzip(raw) ? gunzipSync(raw) : raw).toString('utf8');
const project = parseProject(xml);

const roots = []; const files = [];
for (const spec of folders) {
  const [dir, abs] = spec.split('=');
  const id = `r${roots.length}`; const name = path.basename(dir);
  roots.push({ id, name, dir, abs: abs || dir });
  const walk = (d, segs) => {
    let ents; try { ents = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.isDirectory()) { if (!shouldSkipDir(e.name)) walk(path.join(d, e.name), [...segs, e.name]); }
      else if (e.isFile() && !e.name.startsWith('.')) files.push({ root: id, segs: [...segs, e.name], size: statSync(path.join(d, e.name)).size });
    }
  };
  walk(dir, [name]);
}
const index = buildIndex(files);
const t0 = Date.now();
const nk = (x) => x.normalize('NFC').toLowerCase();
const pf0 = files.find((f) => nk(f.segs[f.segs.length - 1]) === nk(path.basename(proj)));
const matches = matchAll(project, index, new Map(), { projectSegs: pf0 && pf0.segs });
const ms = Date.now() - t0;
const count = { linked: 0, choose: 0, missing: 0 };
for (const r of matches.values()) count[r.status]++;
const guesses = roots.map((r) => ({ root: r.name, guesses: guessRootPaths(project, matches, r.id, r.name).slice(0, 3) }));
const report = { media: project.media.length, proxies: project.media.filter((m) => m.isProxy).length, files: files.length, ms, count, guesses,
  choose: [...matches].filter(([, r]) => r.status === 'choose').slice(0, 5).map(([uid, r]) => ({ name: project.media.find((m) => m.uid === uid).name, options: r.options.map((o) => o.segs.join('/')) })),
  missing: [...matches].filter(([, r]) => r.status === 'missing').slice(0, 10).map(([uid]) => project.media.find((m) => m.uid === uid).paths[0].value) };
if (out) {
  const links = new Map();
  for (const [uid, r] of matches) if (r.status === 'linked') links.set(uid, { file: r.file, abs: absolutePath(roots.find((x) => x.id === r.file.root).abs, r.file.segs) });
  const pf = pf0;
  const res = applyLinks(xml, links, pf || null);
  writeFileSync(out, gzipSync(Buffer.from(res.xml, 'utf8')));
  report.written = res.changed; report.cleared = res.cleared;
}
console.log(JSON.stringify(report, null, 1));
