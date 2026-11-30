// For media whose old FilePath exists on this machine, check the relinker picked that same file.
import { readFileSync, existsSync, readdirSync, realpathSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { parseProject, buildIndex, matchAll, absolutePath, shouldSkipDir } from '../src/relinker.js';
const [proj, dir] = process.argv.slice(2);
const xml = gunzipSync(readFileSync(proj)).toString('utf8');
const project = parseProject(xml);
const files = []; const name = path.basename(dir);
const walk = (d, segs) => { let e; try { e = readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const x of e) { if (x.isDirectory()) { if (!shouldSkipDir(x.name)) walk(path.join(d, x.name), [...segs, x.name]); } else if (x.isFile() && !x.name.startsWith('.')) files.push({ root: 'r0', segs: [...segs, x.name] }); } };
walk(dir, [name]);
const matches = matchAll(project, buildIndex(files));
let truth = 0, agree = 0, bad = [];
for (const m of project.media) {
  const fp = m.paths.find((p) => p.kind === 'FilePath').value;
  if (!existsSync(fp)) continue;
  truth++;
  const r = matches.get(m.uid);
  if (r.status !== 'linked') { bad.push([r.status, fp]); continue; }
  const abs = absolutePath(dir, r.file.segs);
  if (existsSync(abs) && realpathSync(abs).normalize("NFC").toLowerCase() === realpathSync(fp).normalize("NFC").toLowerCase()) agree++; else bad.push(['other', fp, abs]);
}
console.log(JSON.stringify({ media: project.media.length, truth, agree, bad: bad.slice(0, 5) }));
