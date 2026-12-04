/* Hopper v3: river crossing. In every row three logs drift sideways, each with one answer: hop onto the right one.
   DATA[lang] = { title, subtitle, keys, rounds: [{ name, rows: [{ prompt, options: [{label, ok, why}, ...] (>= 3, exactly one ok) }] }] }
   (labels <= ~36 characters). Rounds with more than 4 rows are split into two crossings, so the signs stay readable.
   Board logic is the v2 logic (640 x 480 units); draw() syncs the 3D objects. The figure is the shared robot (S.makeBot). */
const GT = {
  en: { rules: '<ul class="rules"><li>Cross the river: in every row hop onto the log with the <b>right answer</b>.</li><li>The question stands at the top. The logs sway sideways: move in front of the right one and press ↑.</li><li>A wrong log costs a life and shows the rule. A hop into the water only costs time.</li><li>3 lives for all rivers. Keys: ← → move, ↑ hop. On a phone use the buttons.</li></ul>',
        river:'RIVER', start: n => (n ? n + ': ' : '') + 'hop onto the right log in each row.', splash:'Splash! No log there. Stand in front of a log, then hop.', wrong:'Wrong log. ', right:'Right! ',
        water:'You fell in the water. Wait until a log is right in front of you, then hop.', winSub:'You crossed every river. Bonus: 100 per life left.', loseSub: n => n, life:'−1 ♥', move:'move', hop:'hop', hint:'right log' },
  de: { rules: '<ul class="rules"><li>Überquere den Fluss: Spring in jeder Reihe auf den Stamm mit der <b>richtigen Antwort</b>.</li><li>Die Frage steht oben. Die Stämme schaukeln seitwärts: Stell dich vor den richtigen und drück ↑.</li><li>Ein falscher Stamm kostet ein Leben und zeigt die Regel. Ein Sprung ins Wasser kostet nur Zeit.</li><li>3 Leben für alle Flüsse. Tasten: ← → bewegen, ↑ springen. Am Handy die Knöpfe nutzen.</li></ul>',
        river:'FLUSS', start: n => (n ? n + ': ' : '') + 'Spring in jeder Reihe auf den richtigen Stamm.', splash:'Platsch! Da ist kein Stamm. Stell dich vor einen Stamm und spring dann.', wrong:'Falscher Stamm. ', right:'Richtig! ',
        water:'Du bist ins Wasser gefallen. Warte, bis ein Stamm direkt vor dir ist, dann spring.', winSub:'Alle Flüsse überquert. Bonus: 100 pro übriges Leben.', loseSub: n => n, life:'−1 ♥', move:'bewegen', hop:'springen', hint:'richtiger Stamm' },
};
const TOP = 100, RIVER = 342, BANK_Y = TOP + RIVER, LOG_W = 150, GAP = 36, MAXROWS = 4;
const SWAY = (W - 16 - 3 * LOG_W - 2 * GAP) / 2;      // the three logs of a row sway as a group, so every answer stays fully on the board
let crossings, ci, rows, cur, frog, ROW_H, SLAB, endT;
let bot, water, riverObj, qp;

function legend() { return '<span class="a">◀ ▶ ' + esc(G('move')) + ' · ▲ ' + esc(G('hop')) + '</span><span class="sep">◆</span><span class="b">' + esc(G('hint')) + '</span>'; }

function setupScene() {
  const k = S.K;
  // water: one plane with drifting wave lines
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = S.NEON ? '#0a1242' : '#cfdbe8'; g.fillRect(0, 0, 256, 256); g.strokeStyle = S.NEON ? '#2f6bff' : '#ffffff'; g.lineWidth = 3; g.globalAlpha = S.NEON ? 0.55 : 0.9;
  for (let j = 0; j < 8; j++) { g.beginPath(); const y = 16 + j * 32; for (let x = -32; x <= 288; x += 8) g.lineTo(x + (j % 2) * 40, y + Math.sin((x + j * 50) / 20) * 5); g.setLineDash([60, 68]); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 3);
  water = new THREE.Mesh(new THREE.PlaneGeometry(W * k * 2.2, RIVER * k), new THREE.MeshStandardMaterial({ map: t, roughness: S.NEON ? 0.25 : 0.5, metalness: S.NEON ? 0.5 : 0 }));
  water.rotation.x = -Math.PI / 2; water.position.copy(S.at(W / 2, TOP + RIVER / 2, 0.01)); water.receiveShadow = true; S.scene.add(water);
  // banks: start (near) and goal (far), a little higher than the water
  const bankM = new THREE.MeshStandardMaterial({ color: S.NEON ? '#161b44' : '#eef0f3', roughness: 0.7, metalness: S.NEON ? 0.3 : 0 });
  for (const [y0, y1] of [[BANK_Y, H + 160], [-260, TOP]]) {
    const b = new THREE.Mesh(new RoundedBoxGeometry(W * k * 2.2, 0.3, (y1 - y0) * k, 2, 0.05), bankM); b.position.copy(S.at(W / 2, (y0 + y1) / 2, 0)); b.receiveShadow = true; S.scene.add(b);
    const e = new THREE.Mesh(new THREE.BoxGeometry(W * k * 2.2, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: S.NEON ? '#3f5fd0' : '#b9bec6' })); e.position.copy(S.at(W / 2, y0 === BANK_Y ? BANK_Y : TOP, 0.15)); S.scene.add(e);
  }
  if (S.rims) S.rims.visible = false;      // the coloured rim lights show as blobs on the water
  bot = S.makeBot(); bot.scale.setScalar(0.56); S.scene.add(bot);
  qp = qPanel();
  resetBoard();
}

const rowTop = i => TOP + (rows.length - 1 - i) * ROW_H, rowMid = i => rowTop(i) + ROW_H / 2;
function logX(row, kk) { const ph = row.solved ? row.frozen : row.offset; return 8 + SWAY + SWAY * Math.sin(ph) + kk * (LOG_W + GAP); }
const standY = () => cur === 0 ? BANK_Y + 20 : cur >= rows.length ? TOP - 22 : rowMid(cur - 1);

function buildCrossings() {
  crossings = [];
  (D().rounds || []).forEach(r => {
    const parts = Math.ceil(r.rows.length / MAXROWS), size = Math.ceil(r.rows.length / parts);
    for (let p = 0; p < parts; p++) crossings.push({ name: r.name, first: p === 0, rows: r.rows.slice(p * size, (p + 1) * size) });
  });
}
function loadCrossing() {
  const R = crossings[ci];
  ROW_H = RIVER / Math.max(R.rows.length, 3); SLAB = Math.min(ROW_H * 0.62, 58);
  rows = R.rows.map((q, i) => {
    const right = q.options.find(o => o.ok), others = shuffle(q.options.filter(o => !o.ok)).slice(0, 2);
    return { prompt: q.prompt, right, logs: shuffle([right, ...others]).map((o, kk) => ({ o, k: kk })), dir: i % 2 ? -1 : 1, speed: 0.7 + (i * 0.17) % 0.4, offset: Math.random() * 6.28, solved: false };
  });
  cur = 0; frog = { x: W / 2, vy: standY(), hop: 0, fail: 0 };
  buildRiver(); showQ(); hud(G('river') + ' ' + (ci + 1) + '/' + crossings.length);
  if (run.state === 'play') { setMsg('info', G('start')(R.first ? R.name : '')); banner(G('river') + ' ' + (ci + 1)); }
}
function buildRiver() {
  S.dispose(riverObj); riverObj = new THREE.Group(); S.scene.add(riverObj);
  const k = S.K, logM = new THREE.MeshStandardMaterial({ color: S.NEON ? '#2a2f6e' : '#c8ccd3', roughness: 0.7, metalness: S.NEON ? 0.3 : 0 });
  const ch = Math.min(58, ROW_H - 16);
  rows.forEach(r => {
    for (const l of r.logs) {
      const g = new THREE.Group(); riverObj.add(g); l.obj = g;
      const slab = new THREE.Mesh(new RoundedBoxGeometry(LOG_W * k, 0.14, SLAB * k, 3, 0.06), logM); slab.position.y = 0.07; slab.castShadow = true; slab.receiveShadow = true; g.add(slab);
      let size = 13, lines = S.wrap(l.o.label, LOG_W - 22, size, 750);
      if (Math.max(...l.o.label.split(/\s+/).map(w => w.length)) > 14) size = 11.5;      // one long word must not run over the sign
      if (lines.length > 2) { size = 11; lines = S.wrap(l.o.label, LOG_W - 20, size, 750).slice(0, 4); }
      const c = S.card(lines, LOG_W - 8, ch, { size, lh: size * 1.2, weight: 750, align: 'center' }); g.add(c); c.position.set(0, 0.2 + ch * k * 0.36, -0.02); l.card = c;
    }
    r.bridge = new THREE.Mesh(new RoundedBoxGeometry(W * k * 1.25, 0.08, (SLAB - 8) * k, 2, 0.03), new THREE.MeshBasicMaterial({ color: S.NEON ? '#19c46b' : S.col(S.C.good), transparent: true, opacity: 0, depthWrite: false }));   // no HDR: a glowing bridge across the whole board washes out every sign
    r.bridge.visible = false; riverObj.add(r.bridge);
  });
}
function showQ() { const q = rows[Math.min(cur, rows.length - 1)]; const small = isNarrow();      // on a phone the signs on the logs are too small to read: the three answers stand under the question, in the order of the logs
  qp.innerHTML = '<div class="qt"' + (small ? '' : ' style="margin:0"') + '>' + esc(q.prompt) + '</div>' + (small ? '<div class="qa">' + q.logs.slice().sort((a, b) => a.k - b.k).map(l => '<span>' + esc(l.o.label) + '</span>').join('') + '</div>' : ''); qp.hidden = run.state !== 'play'; }

function resetBoard() { buildCrossings(); ci = 0; endT = 0; loadCrossing(); if (qp) qp.hidden = true; }
function startGame() { resetRun(); run.state = 'play'; buildCrossings(); ci = 0; endT = 0; loadCrossing(); }

function update(dt) {
  const sp = speedF();
  for (const r of rows) if (!r.solved) r.offset += r.dir * r.speed * sp * dt;
  if (endT) { endT -= dt; if (endT <= 0) { endT = 0; if (run.lives <= 0) endRun(false, G('loseSub')(crossings[ci].name || G('river') + ' ' + (ci + 1))); else if (ci + 1 >= crossings.length) { run.score += run.lives * 100; hud(); endRun(true, G('winSub')); } else { ci++; loadCrossing(); } } return; }
  const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  frog.x = clamp(frog.x + dir * 210 * dt, 18, W - 18); if (dir) frog.face = dir;
  if ((took('up') || took('fire')) && !(frog.fail > 0.15)) {      // no second hop while the robot still bounces back: a double press must not cost two lives
    const r = rows[cur], hit = r.logs.find(l => { const x = logX(r, l.k); return frog.x >= x && frog.x <= x + LOG_W; });
    if (!hit) { setMsg('info', G('splash')); frog.fail = 1; frog.failFx = 'water'; }      // a gap costs only time: the game tests the answer, not the timing
    else if (!hit.o.ok) { penalize(r.prompt + ' → ' + hit.o.label, hit.o.why); setMsg('bad', G('wrong') + hit.o.label + ': ' + hit.o.why); frog.fail = 1; frog.failFx = hit; }
    else {
      r.pts = award(100); r.solved = true; r.frozen = r.offset; r.fx = true; setMsg('good', G('right') + r.right.why); cur++; frog.hop = 1; sfx.pass();
      if (cur >= rows.length) endT = 0.9; else showQ();
    }
    if (run.lives <= 0) endT = 1.0;
  }
}

const _p = new THREE.Vector3();
function draw(dt) {
  if (!rows) return;
  const t = performance.now() / 1000, k = S.K, u = bot.userData;
  water.material.map.offset.x = t * 0.02; water.material.map.offset.y = Math.sin(t * 0.5) * 0.02;
  rows.forEach((r, i) => {
    const y = rowMid(i), active = i === cur;
    for (const l of r.logs) {
      const x = logX(r, l.k), cxm = x + LOG_W / 2, vis = clamp((x + LOG_W) / 70, 0, 1) * clamp((W - x) / 70, 0, 1);
      const good = l.o === r.right;
      l.sink = r.solved && !good ? Math.min(1, (l.sink || 0) + dt * 2.5) : 0;
      l.obj.position.copy(S.at(cxm, y, Math.sin(t * 1.6 + i + l.k * 2) * 0.012 - l.sink * 0.35));
      l.obj.scale.setScalar(Math.max(0.001, vis * (1 - l.sink * 0.4))); l.obj.visible = vis > 0.01 && l.sink < 1;
      const under = active && frog.x >= x && frog.x <= x + LOG_W;
      S.tone(l.card, r.solved && good ? 'good' : under ? 'accent' : null, r.solved && good ? 0 : under ? 0.6 + 0.4 * Math.sin(t * 8) : 0);
      l.card.visible = r.solved || active;      // only the row of the current question shows its answers: signs of later rows without their question were read as answers to this one
    }
    if (r.fx) { r.fx = false; r.bridge.visible = true; r.bridgeT = 0; const p = S.at(frog.x, y, 0.5); S.burst(p, 'good', 46, { speed: 3 }); S.ring(S.at(frog.x, y, 0.1), 'good', 1.6); S.popup('+' + r.pts, p, run.streak > 2 ? 'hot' : 'good'); }
    if (r.bridge.visible) { r.bridgeT = Math.min(1, r.bridgeT + dt * 3); r.bridge.position.copy(S.at(W / 2, y, 0.17)); r.bridge.scale.x = Math.max(0.01, r.bridgeT); r.bridge.material.opacity = (S.NEON ? 0.38 : 0.75) * r.bridgeT; }
  });
  // robot: stands on the bank or on the last solved row, hops forward, bounces back from water or a wrong log
  frog.hop = Math.max(0, frog.hop - dt * 3.2); const failing = frog.fail > 0; frog.fail = Math.max(0, frog.fail - dt * 2.4);
  frog.vy = damp(frog.vy, standY(), 12, dt || 0.016);
  let by = frog.vy, hgt = Math.sin(Math.PI * (1 - frog.hop)) * 0.45;
  if (failing) { const a = Math.sin(Math.PI * (1 - frog.fail)); by += (rowMid(Math.min(cur, rows.length - 1)) - standY()) * a * 0.95; hgt = a * 0.35;
    if (frog.failFx && frog.fail < 0.5) { const p = S.at(frog.x, rowMid(Math.min(cur, rows.length - 1)), 0.2); S.burst(p, frog.failFx === 'water' ? 'info' : 'bad', 55, { speed: 3.5 }); S.ring(p.clone().setY(0.03), frog.failFx === 'water' ? 'info' : 'bad', 1.4); if (frog.failFx !== 'water') { S.popup(G('life'), p, 'bad'); S.shake(0.5); S.flash('bad'); noise(.2, .1, 1200); } else noise(.35, .14, 2600); frog.failFx = null; } }
  bot.position.copy(S.at(frog.x, by, 0.16 + hgt));
  const moving = (keys.left || keys.right) && run.state === 'play';
  bot.rotation.y = damp(bot.rotation.y, moving ? (keys.right ? 1.1 : -1.1) : Math.PI, 12, dt || 0.016);      // looks across the river when standing
  frog.run = (frog.run || 0) + dt * (moving ? 14 : 0); const sw = moving ? Math.sin(frog.run) * 0.8 : 0;
  u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw; u.arms[0].rotation.x = hgt > 0.05 ? -2.4 : -sw * 0.7; u.arms[1].rotation.x = hgt > 0.05 ? -2.4 : sw * 0.7;
  const st = 1 + (hgt > 0.05 ? 0.12 : 0); u.inner.scale.set(1 / Math.sqrt(st), st, 1 / Math.sqrt(st));
  if (run.state === 'end' || run.state === 'title') qp.hidden = true;
}
function testState() { return { frog, rows, cur, LOG_W, W, logX: (i, kk) => logX(rows[i], kk), busy: !!endT }; }
