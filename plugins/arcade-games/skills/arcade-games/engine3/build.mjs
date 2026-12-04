#!/usr/bin/env node
// Arcade engine v3: bundles shell + core + stage + one game + a data file into ONE offline HTML page (three.js inlined).
//
//   node build.mjs --type invaders --data Spiele/_src/NN_x.data.js --out Spiele/NN_x_invaders.html [--look neon|studio]
//
//   --look   default look of the page (players can still switch with the 🎨 button or ?look=neon|studio)
//
// three.js 0.170 (minified) and the needed addons are fetched once into ~/.cache/arcade-games/ and embedded as
// <script type="text/plain"> blocks; a tiny loader turns them into blob: modules at runtime (no CDN, no import map).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VER = '0.170.0';
const CDN = `https://cdn.jsdelivr.net/npm/three@${VER}/`;
const TYPES = ['invaders', 'kart', 'jump', 'hopper', 'duel', 'adventure'];                      // games ported to v3; the others still use ../engine (v2)
const ADDONS = {                                 // spec -> names imported by the game script
  'geometries/RoundedBoxGeometry.js': ['RoundedBoxGeometry'],
  'environments/RoomEnvironment.js': ['RoomEnvironment'],
  'postprocessing/EffectComposer.js': ['EffectComposer'],
  'postprocessing/RenderPass.js': ['RenderPass'],
  'postprocessing/UnrealBloomPass.js': ['UnrealBloomPass'],
  'postprocessing/OutputPass.js': ['OutputPass'],
};

const opt = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[++i];
if (!opt.type || !opt.data || !opt.out || !TYPES.includes(opt.type)) {
  console.error(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 9).join('\n'));
  console.error('types available in v3: ' + TYPES.join(', '));
  process.exit(1);
}
const rd = f => fs.readFileSync(f, 'utf8');

// ---------- three.js sources (cached) ----------
const cache = path.join(os.homedir(), '.cache', 'arcade-games', `three@${VER}`);
fs.mkdirSync(cache, { recursive: true });
async function get(rel) {
  const f = path.join(cache, rel.replace(/\//g, '__'));
  if (fs.existsSync(f)) return rd(f);
  const r = await fetch(CDN + rel);
  if (!r.ok) throw new Error(`${r.status} ${CDN + rel}`);
  const s = await r.text(); fs.writeFileSync(f, s); return s;
}
const spec = rel => rel === 'build/three.module.min.js' ? 'three' : 'three/addons/' + rel.slice('examples/jsm/'.length);
const mods = {};                                 // spec -> source with bare specifiers only
const todo = ['build/three.module.min.js', ...Object.keys(ADDONS).map(f => 'examples/jsm/' + f)];
while (todo.length) {
  const rel = todo.pop();
  if (mods[spec(rel)]) continue;
  let src = await get(rel);
  src = src.replace(/(from\s*)(['"])(\.{1,2}\/[^'"]+)\2/g, (m, pre, q, s) => {
    const dep = path.posix.normalize(path.posix.join(path.posix.dirname(rel), s));
    todo.push(dep); return `${pre}${q}${spec(dep)}${q}`;
  });
  mods[spec(rel)] = src;
}

// ---------- game script ----------
const E = p => rd(path.join(HERE, p));
const imports = ["import * as THREE from 'three';",
  ...Object.entries(ADDONS).map(([f, n]) => `import { ${n.join(', ')} } from 'three/addons/${f}';`)].join('\n');
const game = [imports, `const GAME_TYPE = '${opt.type}';`, '// ----- data -----', rd(opt.data), '// ----- core.js -----', E('core.js'),
  '// ----- stage.js -----', E('stage.js'), `// ----- games/${opt.type}.js -----`, E(`games/${opt.type}.js`), 'boot();'].join('\n');

const safe = s => s.replace(/<\/script/gi, '<\\/script');
const blocks = Object.entries(mods).map(([k, s]) => `<script type="text/plain" data-mod="${k}">${safe(s)}</script>`).join('\n');
const pads = {
  lr: '<button data-k="left" aria-label="left">◀</button><button data-k="fire" class="fire">FIRE</button><button data-k="right" aria-label="right">▶</button>',
  steer: '<button data-k="left" aria-label="left" style="width:130px">◀</button><button data-k="right" aria-label="right" style="width:130px">▶</button>',
  jump: '<button data-k="left" aria-label="left">◀</button><button data-k="right" aria-label="right">▶</button><button data-k="up" class="fire" aria-label="jump" style="margin-left:28px;font-size:22px">▲</button>',
  adv: '<button data-k="left">◀</button><button data-k="up">▲</button><button data-k="down">▼</button><button data-k="right">▶</button><button data-k="fire" class="fire" style="margin-left:16px">OK</button>',
  all: '<button data-k="left">◀</button><button data-k="up">▲</button><button data-k="down">▼</button><button data-k="right">▶</button>',
};
const pad = { invaders: 'lr', kart: 'steer', jump: 'jump', hopper: 'jump', duel: 'jump', adventure: 'adv' }[opt.type] || 'all';
const html = E('shell.html')
  .replace('{{LOOK}}', JSON.stringify(opt.look || 'neon'))
  .replace('{{PAD}}', pads[pad])
  .replace('{{MODULES}}', () => blocks)
  .replace('{{GAME}}', () => safe(game));
fs.mkdirSync(path.dirname(path.resolve(opt.out)), { recursive: true });
fs.writeFileSync(opt.out, html);
console.log(`wrote ${opt.out}  ${(html.length / 1024).toFixed(0)} KB`);
