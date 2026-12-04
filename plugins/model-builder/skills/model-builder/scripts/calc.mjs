#!/usr/bin/env node
// Evaluates expressions against the CALC block of a model (the code between // CALC START and // CALC END),
// without three.js or a browser. Use it to recompute every number that appears in texts, panels or narration.
//
//   node calc.mjs model.js "CR" "pressure(375)" "theoThroughput({arrival:1, cycle:[0.8,2,0.8]})"
//   node calc.mjs model.js --assert "Math.abs(CR - 8.17) < 0.01"
import fs from 'node:fs';

const [file, ...rest] = process.argv.slice(2);
if (!file || !rest.length) { console.error('usage: node calc.mjs model.js "expr" ... [--assert "cond" ...]'); process.exit(1); }
const src = fs.readFileSync(file, 'utf8');
const m = src.match(/\/\/ CALC START([\s\S]*?)\/\/ CALC END/);
if (!m) { console.error('no // CALC START ... // CALC END block in ' + file); process.exit(1); }

let failed = 0, assert = false;
for (const a of rest) {
  if (a === '--assert') { assert = true; continue; }
  let v;
  try { v = new Function(`${m[1]}\nreturn (${a});`)(); }
  catch (e) { console.log(`✗ ${a}  ->  ${e.message}`); failed++; continue; }
  if (assert) { console.log(`${v ? '✓' : '✗'} ${a}`); if (!v) failed++; }
  else console.log(`${a} = ${typeof v === 'number' ? +v.toFixed(6) : JSON.stringify(v)}`);
}
process.exit(failed ? 1 : 0);
