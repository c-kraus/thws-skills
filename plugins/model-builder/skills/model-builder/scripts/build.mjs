#!/usr/bin/env node
// Bundles kit + model (+ Blender GLB) into one standalone HTML page: widget and film at once.
//
//   node build.mjs MODEL.js [--out page.html] [--glb asset.glb] [--look basis|kino|dark] [--lang de|en] [--offline]
//
//   --out      output file (default: next to the model, <model-folder-name>.html)
//   --glb      Blender workshop asset (.glb or .glb.js), embedded as base64 -> window.MODEL_GLB
//   --look     overrides the model's default look (the page still accepts ?look=)
//   --lang     default language of the page (the page still accepts ?lang=)
//   --offline  inlines three.js and the addons (about +2 MB), so the page runs without a network
//
// The model file defines `const MODEL = { ... }` and uses the kit through `K` (see references/kit-api.md).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KIT = path.join(HERE, '..', 'assets', 'kit');
const THREE_VER = '0.170.0';
const CDN = `https://cdn.jsdelivr.net/npm/three@${THREE_VER}/`;
const KIT_FILES = ['core.js', 'parts.js', 'fx.js', 'chart.js', 'film.js', 'widget.js'];
const ADDONS = {
  'controls/OrbitControls.js':['OrbitControls'],
  'renderers/CSS2DRenderer.js':['CSS2DRenderer', 'CSS2DObject'],
  'environments/RoomEnvironment.js':['RoomEnvironment'],
  'postprocessing/EffectComposer.js':['EffectComposer'],
  'postprocessing/RenderPass.js':['RenderPass'],
  'postprocessing/UnrealBloomPass.js':['UnrealBloomPass'],
  'postprocessing/BokehPass.js':['BokehPass'],
  'postprocessing/OutputPass.js':['OutputPass'],
  'loaders/GLTFLoader.js':['GLTFLoader'],
  'geometries/RoundedBoxGeometry.js':['RoundedBoxGeometry'],
};

// ---------- arguments ----------
const argv = process.argv.slice(2);
const opt = { offline:false };
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--offline') opt.offline = true;
  else if (a.startsWith('--')) opt[a.slice(2)] = argv[++i];
  else pos.push(a);
}
if (!pos[0]) { console.error(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 12).join('\n')); process.exit(1); }
const modelPath = path.resolve(pos[0]);
const modelSrc = fs.readFileSync(modelPath, 'utf8');
if (!/const\s+MODEL\s*=/.test(modelSrc)) { console.error('model file must define const MODEL = { ... }'); process.exit(1); }
const out = path.resolve(opt.out || path.join(path.dirname(modelPath), path.basename(path.dirname(modelPath)) + '.html'));

// ---------- script ----------
const imports = [
  `import * as THREE from 'three';`,
  ...Object.entries(ADDONS).map(([f, names]) => `import { ${names.join(', ')} } from 'three/addons/${f}';`),
].join('\n');
const kit = KIT_FILES.map(f => `// ----- kit/${f} -----\n` + fs.readFileSync(path.join(KIT, f), 'utf8')).join('\n');
const script = [imports, kit, `// ----- model: ${path.basename(modelPath)} -----`, modelSrc, 'K.start(MODEL);'].join('\n');

// ---------- head: look/lang defaults, asset, import map ----------
const head = [];
if (opt.look) head.push(`<script>window.MODEL_LOOK = ${JSON.stringify(opt.look)};</script>`);
if (opt.glb) {
  const g = path.resolve(opt.glb);
  const b64 = g.endsWith('.js') ? (fs.readFileSync(g, 'utf8').match(/"([A-Za-z0-9+/=]+)"/) || [])[1] : fs.readFileSync(g).toString('base64');
  if (!b64) { console.error('no base64 data in ' + g); process.exit(1); }
  head.push(`<script>window.MODEL_GLB = "${b64}";</script>`);
}
if (/K\.tex\(/.test(modelSrc)) {                                   // formulas in overlays: KaTeX from the CDN (also with --offline)
  const KX = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/';
  head.push(`<link rel="stylesheet" href="${KX}katex.min.css">`, `<script src="${KX}katex.min.js"></script>`);
}
let importMap;
if (!opt.offline) importMap = { imports:{ three:CDN + 'build/three.module.js', 'three/addons/':CDN + 'examples/jsm/' } };
else importMap = { imports:await inlineThree() };
head.push(`<script type="importmap">\n${JSON.stringify(importMap, null, opt.offline ? 0 : 2)}\n</script>`);

const title = ((modelSrc.match(/title\s*:\s*'([^']+)'/) || [])[1] || path.basename(path.dirname(modelPath))).replace(/<[^>]+>/g, '');
const shell = fs.readFileSync(path.join(KIT, 'shell.html'), 'utf8');
const html = shell
  .replace('{{LANG}}', opt.lang || 'de')
  .replace('{{TITLE}}', title)
  .replace('{{BUILT}}', `three.js ${THREE_VER}${opt.offline ? ', offline' : ''}`)
  .replace('{{HEAD}}', () => head.join('\n'))
  .replace('{{SCRIPT}}', () => script);
fs.mkdirSync(path.dirname(out), { recursive:true });
fs.writeFileSync(out, html);
console.log(`${path.relative(process.cwd(), out)}  ${(html.length / 1024 / 1024).toFixed(2)} MB` + (opt.glb ? '  + GLB' : '') + (opt.offline ? '  offline' : ''));

// ---------- offline: fetch three + addons once, rewrite relative imports, embed as data: URLs ----------
async function inlineThree() {
  const cache = path.join(os.homedir(), '.cache', 'model-builder', `three@${THREE_VER}`);
  fs.mkdirSync(cache, { recursive:true });
  const get = async rel => {
    const f = path.join(cache, rel.replace(/\//g, '__'));
    if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
    const r = await fetch(CDN + rel);
    if (!r.ok) throw new Error(`${r.status} ${CDN + rel}`);
    const s = await r.text(); fs.writeFileSync(f, s); return s;
  };
  const key = rel => rel === 'build/three.module.js' ? 'three' : rel.startsWith('examples/jsm/') ? 'three/addons/' + rel.slice(13) : 'three/' + rel;
  const map = {}, todo = ['build/three.module.js', ...Object.keys(ADDONS).map(f => 'examples/jsm/' + f)];
  while (todo.length) {
    const rel = todo.pop(); if (map[key(rel)]) continue;
    let src = await get(rel);
    src = src.replace(/(from\s*|import\s*\(?\s*)(['"])(\.{1,2}\/[^'"]+)\2/g, (m, pre, q, spec) => {
      const dep = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
      todo.push(dep); return `${pre}${q}${key(dep)}${q}`;
    });
    map[key(rel)] = 'data:text/javascript;base64,' + Buffer.from(src).toString('base64');
  }
  return map;
}
