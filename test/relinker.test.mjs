import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProject, buildIndex, matchAll, guessRootPaths, absolutePath, applyLinks, copyNameOriginal } from '../src/relinker.js';

const nfd = (s) => s.normalize('NFD');
const media = (uid, fields, extra = '') => `\t<Media ObjectUID="${uid}" ClassID="7a5c103e-f3ac-4391-b6b4-7cc3d2f9a7ff" Version="30">\n${Object.entries(fields).map(([k, v]) => `\t\t<${k}>${v}</${k}>`).join('\n')}${extra}\n\t</Media>`;
const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<PremiereData Version="3">
\t<VideoMediaSource ObjectID="9" ClassID="e64ddf74-8fac-4682-8aa8-0e0ca2248949" Version="2">
\t\t<MediaSource Version="4">
\t\t\t<Content Version="10">
\t\t\t\t<ProxyMedia ObjectURef="p1"/>
\t\t\t</Content>
\t\t\t<Media ObjectURef="m1"/>
\t\t</MediaSource>
\t</VideoMediaSource>
${media('m1', { FilePath: 'C:\\Users\\a\\OneDrive\\Copied_x\\추가자료\\a01.MP4.mp4', ActualMediaFilePath: 'E:\\에이프롬\\겨울\\1-1 말하는샷\\a01.MP4', Title: 'a01.MP4' }, '\n\t\t<OfflineReason>5</OfflineReason>')}
${media('p1', { FilePath: 'E:\\에이프롬\\겨울\\1-1 말하는샷\\Proxies\\a01_Proxy.mp4', IsProxy: 'true' })}
${media('m2', { FilePath: 'Z:\\겨울\\sfx\\pop.mp3', MediaFileHistory0: '/Users/old/겨울/bgm/pop.mp3', RelativePath: '.\\sfx\\pop.mp3' })}
${media('m3', { FilePath: '/Volumes/NAS/겨울/source/logo.png' })}
${media('m4', { FilePath: 'C:\\Users\\a\\Copied_x\\추가자료\\IMG 2.MOV_001.mov' })}
${media('t1', { FilePath: '1112293707' })}
</PremiereData>`;

const R = '겨울';
const files = [
  { root: 'r', segs: [R, '1-1 말하는샷', 'a01.MP4'], size: 10 },
  { root: 'r', segs: [R, '1-1 말하는샷', 'Proxies', 'a01_Proxy.mov'], size: 2 },
  { root: 'r', segs: [R, '테스트', 'a01_Proxy.mov'], size: 2 },
  { root: 'r', segs: [R, 'sfx', 'pop.mp3'], size: 5 },
  { root: 'r', segs: [R, 'bgm', 'pop.mp3'], size: 6 },
  { root: 'r', segs: [nfd(R), 'source', nfd('logo.png')], size: 1 },
  { root: 'r', segs: [R, 'x.prproj'], size: 1 },
  { root: 'r', segs: [R, '3 제품샷', 'IMG 2.MOV'], size: 9 },
];

test('parses file media, skips synthetic ones, knows proxies', () => {
  const p = parseProject(xml);
  assert.deepEqual(p.media.map((m) => m.uid), ['m1', 'p1', 'm2', 'm3', 'm4']);
  assert.equal(p.media.find((m) => m.uid === 'p1').proxyFor, 'm1');
});

test('renamed copies, proxies by folder and extension, current path over history', () => {
  const p = parseProject(xml);
  const m = matchAll(p, buildIndex(files));
  assert.equal(m.get('m1').file.segs.join('/'), '겨울/1-1 말하는샷/a01.MP4');
  assert.equal(m.get('m4').file.segs.join('/'), '겨울/3 제품샷/IMG 2.MOV');
  assert.equal(m.get('m4').renamed, 1);
  assert.equal(m.get('p1').file.segs.join('/'), '겨울/1-1 말하는샷/Proxies/a01_Proxy.mov');
  assert.equal(m.get('m2').file.segs.join('/'), '겨울/sfx/pop.mp3');
  assert.equal(m.get('m3').status, 'linked');
});

test('copy name helper', () => {
  assert.equal(copyNameOriginal('a.MP4.mp4'), 'a.MP4');
  assert.equal(copyNameOriginal('IMG 2.MOV_001.mov'), 'IMG 2.MOV');
  assert.equal(copyNameOriginal('plain.mp4'), null);
});

test('guesses the folder path and writes exact names, clears offline mark', () => {
  const p = parseProject(xml);
  const m = matchAll(p, buildIndex(files));
  const g = guessRootPaths(p, m, 'r', R).map((x) => x.path);
  assert.ok(g.includes('E:\\에이프롬\\겨울'));
  const links = new Map();
  for (const [uid, r] of m) if (r.status === 'linked') links.set(uid, { file: r.file, abs: absolutePath('/Volumes/NAS/겨울', r.file.segs) });
  const out = applyLinks(xml, links, files[6]);
  assert.equal(out.changed, 5);
  assert.equal(out.cleared, 1);
  assert.doesNotMatch(out.xml, /OfflineReason/);
  assert.match(out.xml, /<FilePath>\/Volumes\/NAS\/겨울\/1-1 말하는샷\/a01\.MP4<\/FilePath>/);
  assert.ok(out.xml.includes(`<FilePath>/Volumes/NAS/${nfd(R)}/source/${nfd('logo.png')}</FilePath>`));
  assert.match(out.xml, /<RelativePath>\.\\sfx\\pop\.mp3<\/RelativePath>/);
  assert.equal(absolutePath('Z:\\NAS\\겨울', ['겨울', 'a', 'b.mp4']), 'Z:\\NAS\\겨울\\a\\b.mp4');
});

test('ignored media get the offline mark and keep their paths', () => {
  const out = applyLinks(xml, new Map(), null, new Set(['m2', 'm1']));
  assert.equal(out.ignored, 2);
  const m2 = out.xml.slice(out.xml.indexOf('ObjectUID="m2"'));
  assert.match(m2.slice(0, m2.indexOf('</Media>')), /<FilePath>Z:\\겨울\\sfx\\pop\.mp3<\/FilePath>[\s\S]*<OfflineReason>5<\/OfflineReason>/);
  assert.equal((out.xml.match(/<OfflineReason>/g) || []).length, 2); // m1 already had one
});
