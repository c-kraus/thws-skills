/* Invaders v3: statement cards approach the ship; shoot the FALSE ones, let the TRUE ones pass the shield line.
   DATA[lang] = { title, subtitle, keys, statements: [[text, isTrue, why], ...] }  (>= 9 true and >= 9 false; text <= ~110 chars)
   Board logic is the v2 logic (units of the 640 x 480 board); draw() syncs the 3D objects. */
const GT = {
  en: { rules: '<ul class="rules"><li>Statement cards fly towards your ship.</li><li><b>Shoot the FALSE ones</b> before they reach the shield line.</li><li><b>Let the TRUE ones pass.</b> Shooting a true statement costs a life.</li><li>3 waves, 6 statements each (3 true, 3 false), 3 lives.</li><li>Keys: ← → move, SPACE fires. On a phone use the buttons.</li></ul>',
        noTarget:'No statement in front of the ship.', wave:'WAVE', shoot:'Shoot false', pass:'let true pass', start:'Shoot the false statements. Let the true ones pass.',
        shotTrue:'That statement was TRUE. ', hit:'Hit! ', passed:'Let through correctly. ', leaked:'A FALSE statement got through. ',
        winSub:'All 3 waves cleared. Bonus: 100 per life left.', loseSub: n => 'Wave ' + n + ' of 3', life:'−1 ♥' },
  de: { rules: '<ul class="rules"><li>Aussagekarten fliegen auf dein Schiff zu.</li><li><b>Schieß die FALSCHEN ab</b>, bevor sie die Schutzlinie erreichen.</li><li><b>Lass die RICHTIGEN durch.</b> Eine richtige Aussage abzuschießen kostet ein Leben.</li><li>3 Wellen mit je 6 Aussagen (3 richtig, 3 falsch), 3 Leben.</li><li>Tasten: ← → bewegen, LEERTASTE schießt. Am Handy die Knöpfe nutzen.</li></ul>',
        noTarget:'Keine Aussage vor dem Schiff.', wave:'WELLE', shoot:'Falsch abschießen', pass:'richtig durchlassen', start:'Schieß die falschen Aussagen ab. Lass die richtigen durch.',
        shotTrue:'Diese Aussage war RICHTIG. ', hit:'Treffer! ', passed:'Richtig durchgelassen. ', leaked:'Eine FALSCHE Aussage ist durchgekommen. ',
        winSub:'Alle 3 Wellen geschafft. Bonus: 100 pro übriges Leben.', loseSub: n => 'Welle ' + n + ' von 3', life:'−1 ♥' },
};
const LANES = 3, CARD_W = 190, SHIP_Y = 430, LINE_Y = SHIP_Y - 26, TOP_Y = 52, TS = 12.5;
let ship, bullets, cards, queue, wave, spawnT, cooldown, waves;
let shipObj, shieldObj, bulletObjs = [], laneObjs = [], tp, tpKey = null;

function legend() { return '<span class="a">' + esc(G('shoot')) + '</span><span class="sep">◆</span><span class="b">' + esc(G('pass')) + '</span>'; }

/* ---- 3D set: ship, shield line, lane strips ---- */
function setupScene() {
  const g = new THREE.Group();
  const hullM = S.mat('hull'), paint = S.mat('paint'), dark = S.mat('dark');
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.75, 6), hullM); body.rotation.x = -Math.PI / 2; body.scale.set(1, 1, 0.55);
  const wing = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.05, 0.28, 2, 0.02), hullM); wing.position.set(0, 0, 0.16);
  const stripe = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.055, 0.07, 2, 0.02), paint); stripe.position.set(0, 0.005, 0.27);
  const fin = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.2, 0.22, 2, 0.015), paint); fin.position.set(0, 0.12, 0.2);
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 12), new THREE.MeshPhysicalMaterial({ color: S.NEON ? '#3ac8ff' : '#2b3a4a', metalness: 0.1, roughness: 0.05, clearcoat: 1, emissive: S.NEON ? '#0a5a88' : '#000' }));
  cockpit.scale.set(1, 0.7, 1.5); cockpit.position.set(0, 0.07, 0.0);
  const pods = [-0.42, 0.42].map(x => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.32, 12), dark); p.rotation.x = Math.PI / 2; p.position.set(x, 0, 0.18); return p; });
  const flames = [-0.42, 0.42, 0].map((x, i) => { const f = new THREE.Mesh(new THREE.SphereGeometry(i === 2 ? 0.07 : 0.045, 12, 8), S.glow('accent')); f.position.set(x, 0, i === 2 ? 0.33 : 0.36); f.scale.z = 1.8; return f; });
  [body, wing, stripe, fin, cockpit, ...pods, ...flames].forEach(m => { m.castShadow = true; g.add(m); });
  g.userData.flames = flames;
  g.scale.setScalar(1.3); g.position.copy(S.at(W / 2, SHIP_Y, 0.28)); S.scene.add(g); shipObj = g;

  const lineW = W * S.K * 0.98;
  shieldObj = new THREE.Mesh(new THREE.BoxGeometry(lineW, 0.03, 0.03), S.glow(S.NEON ? 'info' : 'accent'));
  shieldObj.userData.base = S.col(S.NEON ? S.C.info : S.C.accent).multiplyScalar(S.NEON ? 0.6 : 1);
  shieldObj.position.copy(S.at(W / 2, LINE_Y, 0.03)); S.scene.add(shieldObj);
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(lineW, 0.5), new THREE.MeshBasicMaterial({ color: S.col(S.NEON ? S.C.info : S.C.accent), transparent: true, opacity: S.NEON ? 0.04 : 0.08, side: THREE.DoubleSide, depthWrite: false }));
  veil.position.copy(S.at(W / 2, LINE_Y, 0.25)); S.scene.add(veil); shieldObj.userData.veil = veil;

  for (let i = 0; i < LANES; i++) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W * S.K, (LINE_Y - TOP_Y) * S.K),
      new THREE.MeshBasicMaterial({ color: S.NEON ? '#5a64ff' : '#9aa3b0', transparent: true, opacity: S.NEON ? 0.035 : 0.09, depthWrite: false }));
    strip.rotation.x = -Math.PI / 2; strip.position.copy(S.at(laneX(i) + CARD_W / 2, (LINE_Y + TOP_Y) / 2, 0.004)); S.scene.add(strip); laneObjs.push(strip);
  }
}
const laneX = i => 18 + i * (CARD_W + 12);
/* phones: the statement on a card is too small to read, so the card in front of the ship is repeated in a panel under the stage */
function targetPanel() {
  if (!tp) { tp = qPanel(true); tp.style.textAlign = 'left'; }
  const show = run.state === 'play' && isNarrow(); tp.hidden = !show; if (!show) return;
  const lane = clamp(Math.floor((ship.x - 18) / (CARD_W + 12)), 0, LANES - 1), c = cards.filter(c => !c.dead && c.lane === lane).sort((a, b) => b.y - a.y)[0], key = c ? c.txt : '';
  if (key !== tpKey) { tpKey = key; tp.innerHTML = '<div class="qt" style="margin:0;min-height:3.9em;font-weight:700">' + (c ? esc(c.txt) : '<span style="opacity:.5">' + esc(G('noTarget')) + '</span>') + '</div>'; }
}

function pickWaves() {
  const all = D().statements, t = shuffle(all.filter(s => s[1])).slice(0, 9), f = shuffle(all.filter(s => !s[1])).slice(0, 9), out = [];
  for (let w = 0; w < 3; w++) out.push(shuffle([...t.slice(w * 3, w * 3 + 3), ...f.slice(w * 3, w * 3 + 3)]));
  return out;
}
function resetBoard() {
  (cards || []).forEach(c => S.dispose(c.obj));
  bulletObjs.forEach(b => b.visible = false);
  cards = []; bullets = [];
}
function startGame() {
  resetBoard(); resetRun(); run.state = 'play';
  ship = { x: W / 2, vx: 0 }; wave = 0; waves = pickWaves(); queue = waves[0].slice(); spawnT = 1.2; cooldown = 0;
  hud(G('wave') + ' 1/3'); banner(G('wave') + ' 1'); setMsg('info', G('start'));
}
function spawn() {
  const s = queue.shift(); if (!s) return;
  const lines = S.wrap(s[0], CARD_W - 22, TS), h = Math.max(46, lines.length * TS * 1.32 + 20);
  let best = 0, bestY = -1e9;
  for (let i = 0; i < LANES; i++) {
    const inLane = cards.filter(c => c.lane === i), lowest = inLane.length ? Math.min(...inLane.map(c => c.y)) : 1e9, free = Math.min(lowest, 1e6) + Math.random();
    if (free > bestY) { bestY = free; best = i; }
  }
  cards.push({ txt: s[0], isTrue: s[1], why: s[2], lines, h, x: laneX(best), lane: best, y: TOP_Y - h, born: 0 });
}

/* ---- effects for the four outcomes ---- */
const cardPos = c => S.at(c.x + CARD_W / 2, c.y + c.h, 0.12 + c.h * S.K * 0.42);
function fxHit(c) { const p = cardPos(c); S.shatter(c.obj, 'accent', 1); S.burst(p, 'spark', 46, { speed: 3 }); S.ring(p, 'accent', 1.6); S.popup('+' + c.pts, p, run.streak > 2 ? 'hot' : 'good'); S.shake(0.25); sfx.boom(); }
function fxShotTrue(c) { const p = cardPos(c); S.shatter(c.obj, 'bad', 1.1); S.burst(p, 'bad', 50, { speed: 3 }); S.popup(G('life'), p, 'bad'); S.shake(0.6); S.flash('bad'); }
function fxPassed(c) {
  const o = c.obj, p0 = o.position.clone(), p1 = S.at(c.x + CARD_W / 2, SHIP_Y + 60, 0.1);
  S.tone(o, 'good', 1); S.popup('+' + c.pts, p0, 'good'); S.ring(S.at(c.x + CARD_W / 2, LINE_Y), 'good', 2); sfx.pass();
  S.tween(0.55, u => { o.position.lerpVectors(p0, p1, u * u); const s = 1 - u * 0.85; o.scale.set(s, s, s); S.burst(o.position, 'good', 1, { speed: .6, life: .5 }); }, () => S.dispose(o));
}
function fxLeaked(c) {
  const o = c.obj, p = cardPos(c); S.tone(o, 'bad', 1); S.popup(G('life'), p, 'bad'); S.shake(0.7); S.flash('bad');
  S.burst(S.at(c.x + CARD_W / 2, LINE_Y, 0.1), 'bad', 60, { speed: 4, dir: [0, 0.3, 0.6] });
  shieldObj.userData.hitT = 1;
  S.shatter(o, 'bad', 0.7);
}

function update(dt) {
  const sp = speedF();
  const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  ship.vx = damp(ship.vx, dir * 320 * Math.max(sp, .8), 14, dt);           // a little inertia feels better than instant stops
  ship.x = clamp(ship.x + ship.vx * dt, 24, W - 24); cooldown -= dt;
  if ((keys.fire || took('fire')) && cooldown <= 0) { bullets.push({ x: ship.x, y: SHIP_Y - 14 }); cooldown = .32; sfx.shoot(); shipObj.userData.kick = 1; }
  bullets.forEach(b => b.y -= 460 * dt); bullets = bullets.filter(b => b.y > TOP_Y - 30);
  spawnT -= dt; if (queue.length && spawnT <= 0) { spawn(); spawnT = (6.5 - wave * .6) / sp; }
  const fall = (15 + wave * 4) * sp; for (const c of cards) { c.y += fall * dt; c.born += dt; }
  for (const b of bullets) for (const c of cards) {
    if (!c.dead && b.x > c.x && b.x < c.x + CARD_W && b.y > c.y && b.y < c.y + c.h) {
      b.y = -999; c.dead = true;
      if (c.isTrue) { penalize(c.txt, c.why); setMsg('bad', G('shotTrue') + c.why); c.fx = fxShotTrue; }
      else { c.pts = award(100); setMsg('good', G('hit') + c.why); c.fx = fxHit; }
    }
  }
  for (const c of cards) if (!c.dead && c.y + c.h >= LINE_Y) {
    c.dead = true;
    if (c.isTrue) { c.pts = award(50); setMsg('good', G('passed') + c.why); c.fx = fxPassed; }
    else { penalize(c.txt, c.why); setMsg('bad', G('leaked') + c.why); c.fx = fxLeaked; }
  }
  for (const c of cards) if (c.dead && c.obj) c.fx(c);
  cards = cards.filter(c => !c.dead);
  if (run.lives <= 0) { endRun(false, G('loseSub')(wave + 1)); return; }
  if (!queue.length && !cards.length) {
    wave++;
    if (wave >= 3) { run.score += run.lives * 100; hud(); endRun(true, G('winSub')); return; }
    queue = waves[wave].slice(); spawnT = 1.6; hud(G('wave') + ' ' + (wave + 1) + '/3'); banner(G('wave') + ' ' + (wave + 1));
  }
}

const _v = new THREE.Vector3();
function draw(dt) {
  if (ship) targetPanel();
  const t = performance.now() / 1000;
  // ship: position, roll into the turn, bob, engine flicker and trail
  if (ship) {
    shipObj.position.copy(S.at(ship.x, SHIP_Y, 0.28 + Math.sin(t * 2.4) * 0.03));
    shipObj.rotation.z = -clamp(ship.vx / 320, -1, 1) * 0.45;
    shipObj.rotation.y = -clamp(ship.vx / 320, -1, 1) * 0.12;
    const kick = shipObj.userData.kick = Math.max(0, (shipObj.userData.kick || 0) - dt * 8);
    shipObj.position.z += kick * 0.06;
    shipObj.userData.flames.forEach((f, i) => { f.scale.z = 1.6 + Math.sin(t * 40 + i) * 0.4 + Math.abs(ship.vx) / 320 * 0.6; });
    if (run.state === 'play' && dt) for (const x of [-0.42, 0.42]) {
      _v.set(x, 0, 0.45).applyMatrix4(shipObj.matrixWorld);
      S.particles.emit(_v, S.col(S.C.accent), { speed: 0.6, life: 0.28, size: 0.09, grav: 0, drag: 3, dir: [0, 0, 2.5], cone: 0.25 });
    }
  }
  // bullets: pooled glowing bolts
  while (bulletObjs.length < (bullets || []).length) {
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.22, 4, 8), S.glow('bullet')); b.rotation.x = Math.PI / 2; S.scene.add(b); bulletObjs.push(b);
  }
  bulletObjs.forEach((o, i) => { const b = bullets && bullets[i]; o.visible = !!b && b.y > -900; if (o.visible) o.position.copy(S.at(b.x, b.y, 0.3)); });
  // cards: create on spawn, glide in, rim pulses faster as the card nears the line
  for (const c of (cards || [])) {
    if (!c.obj) c.obj = S.card(c.lines, CARD_W, c.h, { size: TS });
    const appear = clamp(c.born / 0.5, 0, 1), near = clamp((c.y + c.h - (LINE_Y - 140)) / 140, 0, 1);
    c.obj.position.copy(cardPos(c));
    c.obj.scale.setScalar(appear < 1 ? 1 - Math.pow(1 - appear, 3) * (1 - 0.15 * Math.sin(appear * 9)) : 1);   // pop in with a small overshoot
    S.tone(c.obj, near > 0.6 ? 'accent' : null, near * (0.5 + 0.5 * Math.sin(t * (4 + near * 10))));
  }
  // shield line flashes red after a leak
  if (shieldObj) {
    const h = shieldObj.userData.hitT = Math.max(0, (shieldObj.userData.hitT || 0) - dt * 1.5);
    const base = shieldObj.userData.base, bad = S.col(S.C.bad);
    shieldObj.material.color.copy(base).lerp(bad, h).multiplyScalar(1 + Math.sin(t * 3) * 0.15);
    shieldObj.userData.veil.material.color.copy(base).lerp(bad, h);
    shieldObj.userData.veil.material.opacity = (S.NEON ? 0.04 : 0.08) + h * 0.25;
  }
}
function testState() { return { ship, cards, bullets, wave, SHIP_Y, LINE_Y, CARD_W }; }
