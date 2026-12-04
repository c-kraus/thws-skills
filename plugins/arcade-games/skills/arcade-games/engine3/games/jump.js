/* Jump v3: a side-scrolling jump'n'run. At every station a question stands at the top and three answer boxes hang over the path:
   jump and bump the right one from below, then the barrier opens. Between stations: gaps, floating platforms, steps and stars.
   DATA[lang] = { title, subtitle, keys, rounds: [{ name, rows: [{ prompt, options: [{label, ok, why}, ...] (>= 3, exactly one ok) }] }] }
   (same contract as hopper; rows keep their order, so a round can be a sequence of steps). `prompts: [...]` (breakout contract) works too.
   Labels <= ~24 characters. Falling into a gap costs nothing (back to the last barrier); a wrong box costs a life.
   Own game in the genre: own robot, own world. Logic is plain state (pl, plats, stations); draw() syncs the 3D objects. */
const STAGE = { floor: 300, fog: [30, 95], fov: 38, far: 500, shadow: 14 };
const GT = {
  en: { rules: '<ul class="rules"><li>Run and jump through the level. Falling into a gap costs nothing, you start again at the last barrier.</li><li>At every barrier a <b>question</b> appears at the top. <b>Jump against the box with the right answer</b> from below: the barrier opens.</li><li>A wrong box costs a life. 3 lives; every finished round gives one back.</li><li>Collect stars for extra points.</li><li>Keys: ← → run, ↑ or SPACE jump. On a phone use the buttons.</li></ul>',
        q:'QUESTION', level:'ROUND', start:'Run to the right. At the barrier: jump against the box with the right answer.', right:'Right! ', wrong:'Wrong box. ', correct:'Correct: ',
        winSub:'Level finished! Bonus: 100 per life left.', loseSub: n => 'Out at question ' + n, life:'−1 ♥', plus:'+1 ♥', oops:'Oops!', run:'run', jump:'jump', hint:'bump the right box' },
  de: { rules: '<ul class="rules"><li>Lauf und spring durch das Level. In eine Lücke zu fallen kostet nichts, du startest wieder an der letzten Schranke.</li><li>An jeder Schranke erscheint oben eine <b>Frage</b>. <b>Spring von unten gegen die Kiste mit der richtigen Antwort</b>: Die Schranke öffnet sich.</li><li>Eine falsche Kiste kostet ein Leben. 3 Leben; jede geschaffte Runde gibt eines zurück.</li><li>Sammle Sterne für Extrapunkte.</li><li>Tasten: ← → laufen, ↑ oder LEERTASTE springen. Am Handy die Knöpfe nutzen.</li></ul>',
        q:'FRAGE', level:'RUNDE', start:'Lauf nach rechts. An der Schranke: Spring gegen die Kiste mit der richtigen Antwort.', right:'Richtig! ', wrong:'Falsche Kiste. ', correct:'Richtig: ',
        winSub:'Level geschafft! Bonus: 100 pro übriges Leben.', loseSub: n => 'Ausgeschieden bei Frage ' + n, life:'−1 ♥', plus:'+1 ♥', oops:'Ups!', run:'laufen', jump:'springen', hint:'richtige Kiste anspringen' },
};
const GRAV = 32, JUMP_V = 12.5, RUN_V = 6.2, PW = 0.7, PH = 1.25, DEPTH = 8, ZC = -2.5;
let pl, plats = [], sol = [], stations = [], coins = [], cur, shown, goalX, endT, total;
let bot, sky, level, qp, qpKey = '', goalObj;

function legend() { return '<span class="a">◀ ▶ ' + esc(G('run')) + ' · ▲ ' + esc(G('jump')) + '</span><span class="sep">◆</span><span class="b">' + esc(G('hint')) + '</span>'; }
const rounds = () => D().rounds || [{ name: '', rows: shuffle(D().prompts).slice(0, 10) }];

/* ---- level: plain boxes { x0, x1, top, bot, kind } built from the questions ---- */
function buildLevel() {
  plats = []; stations = []; coins = []; let x = -8, n = 0;
  const ground = (len, top = 0, kind = 'ground') => { const p = { x0: x, x1: x + len, top, bot: kind === 'float' ? top - 0.6 : -9, kind }; plats.push(p); x += len; return p; };
  const gap = len => { x += len; };
  const star = (sx, sy) => coins.push({ x: sx, y: sy, got: false });
  const arc = (x0, len, base) => { for (let i = 0; i < 3; i++) star(x0 + len * (i + 0.5) / 3, base + 1.6 + (i === 1 ? 0.7 : 0)); };
  ground(12);
  rounds().forEach((r, ri) => r.rows.forEach((row, k) => {
    const sx = x; ground(11);
    const ok = row.options.find(o => o.ok), opts = shuffle([ok, ...shuffle(row.options.filter(o => !o.ok)).slice(0, 2)]);
    const boxes = opts.map((o, i) => ({ x0: sx + 1.4 + i * 2.75, x1: sx + 3.8 + i * 2.75, bot: 2.75, top: 3.75, kind: 'box', o, i, state: 0, bump: 0 }));
    const gate = { x0: sx + 10.1, x1: sx + 10.5, top: 7.5, bot: 0, kind: 'gate', open: false, fade: 0 };
    plats.push(...boxes, gate);
    stations.push({ x0: sx, row, boxes, gate, okI: opts.indexOf(ok), n: ++n, round: ri, last: k === r.rows.length - 1, name: r.name, done: false, missed: false });
    const pat = n % 3;                                    // the stretch behind the barrier
    if (pat === 1) { arc(x, 3, 0); gap(3); ground(5); }
    else if (pat === 2) { gap(2.4); star(x + 1.2, 2.3); ground(2.4, 0.9, 'float'); gap(2.4); star(x + 1.2, 3.0); ground(2.4, 1.6, 'float'); gap(2.2); ground(4.5); }
    else { ground(3); const a = ground(2.2, 1, 'step'); const b = ground(2.2, 2, 'step'); star((a.x0 + a.x1) / 2, 2.2); star((b.x0 + b.x1) / 2, 3.2); arc(x, 2.6, 1); gap(2.6); ground(4.5); }
  }));
  total = n; goalX = x + 5; ground(14);
  refreshSolids();
}
const refreshSolids = () => { sol = plats.filter(p => !(p.kind === 'gate' && p.open) && !(p.kind === 'box' && p.state < 0)); };

/* ---- 3D: robot, world pieces, far scenery ---- */
function setupScene() {
  S.scene.background = new THREE.Color(S.C.bg0);
  if (S.rims) S.rims.visible = false;
  if (!S.NEON) S.floor.material.color.set('#aab1bb');     // the floor lies 9 m below as the bottom of the gaps: darker, so a gap reads as depth
  sky = new THREE.Group(); S.scene.add(sky);
  let rnd = 11; const rng = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
  if (S.NEON) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0.1, '#fff06a'); grd.addColorStop(0.55, '#ff8a3c'); grd.addColorStop(1, '#ff2d95');
    g.fillStyle = grd; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 7; i++) g.fillRect(0, 256 * (0.52 + i * 0.07), 256, 256 * (0.012 + i * 0.006));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sun = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, color: new THREE.Color(1.4, 1.4, 1.4), depthWrite: false }));
    sun.position.set(14, 14, -190); sky.add(sun);
  }
  for (let i = 0; i < 18; i++) {
    const h = 14 + rng() * 26, r = 14 + rng() * 18;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, S.NEON ? 4 : 6), new THREE.MeshBasicMaterial({ color: S.NEON ? '#0e0828' : '#e7e9ed', fog: false }));
    hill.position.set((i - 8.5) * 26 + rng() * 12, h / 2 - 10, -110 - rng() * 40); hill.rotation.y = rng() * 3; sky.add(hill);
    if (S.NEON) hill.add(new THREE.LineSegments(new THREE.EdgesGeometry(hill.geometry), new THREE.LineBasicMaterial({ color: new THREE.Color(1.5, 0.25, 1.4), fog: false })));
  }
  bot = makeBot(); S.scene.add(bot);
  qp = qPanel();
  resetBoard();
}

function makeBot() {
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
  const paint = S.mat('paint'), dark = S.mat('dark'), hull = S.mat('hull');
  const add = (geo, mat, x, y, z, parent = inner) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const RB = (w, h, d, r = 0.08) => new RoundedBoxGeometry(w, h, d, 3, r);
  add(RB(0.62, 0.5, 0.46, 0.14), paint, 0, 0.55, 0);                                     // body
  add(RB(0.3, 0.16, 0.05, 0.02), dark, 0, 0.58, 0.235);                                  // chest plate
  const head = add(RB(0.56, 0.42, 0.44, 0.14), hull, 0, 1.03, 0);
  add(RB(0.44, 0.2, 0.06, 0.03), new THREE.MeshPhysicalMaterial({ color: '#0f1218', roughness: 0.1, clearcoat: 1 }), 0, 0.02, 0.215, head);
  for (const x of [-0.1, 0.1]) add(new THREE.SphereGeometry(0.045, 12, 8), S.glow(S.NEON ? 'info' : 'accent'), x, 0.02, 0.25, head);
  add(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 6), dark, 0, 0.3, 0, head); add(new THREE.SphereGeometry(0.05, 12, 8), S.glow('accent'), 0, 0.42, 0, head);
  const limb = (x, y, len, mat) => { const p = new THREE.Group(); p.position.set(x, y, 0); inner.add(p); add(RB(0.15, len, 0.17, 0.06), mat, 0, -len / 2, 0, p); return p; };
  const legs = [limb(-0.16, 0.34, 0.34, dark), limb(0.16, 0.34, 0.34, dark)], arms = [limb(-0.39, 0.72, 0.36, hull), limb(0.39, 0.72, 0.36, hull)];
  g.userData = { inner, head, legs, arms };
  return g;
}

function buildWorld() {
  S.dispose(level); level = new THREE.Group(); S.scene.add(level); goalObj = null;
  const groundM = new THREE.MeshStandardMaterial({ color: S.NEON ? '#151a40' : '#eceef1', roughness: S.NEON ? 0.4 : 0.85, metalness: S.NEON ? 0.4 : 0 });
  const stepM = new THREE.MeshStandardMaterial({ color: S.NEON ? '#232a66' : '#d3d7dd', roughness: 0.6, metalness: S.NEON ? 0.3 : 0 });
  const edgeM = S.NEON ? S.glow('info') : new THREE.MeshStandardMaterial({ color: '#b9bec6', roughness: 0.6 });
  let rnd = 5; const rng = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
  const treeM = new THREE.MeshStandardMaterial({ color: '#dfe2e7', roughness: 0.8, flatShading: true }), trunkM = new THREE.MeshStandardMaterial({ color: '#8a8f97' });
  for (const p of plats) {
    const len = p.x1 - p.x0, cx = (p.x0 + p.x1) / 2, g = new THREE.Group(); level.add(g); p.obj = g;
    if (p.kind === 'ground' || p.kind === 'step' || p.kind === 'float') {
      const h = p.top - p.bot, d = p.kind === 'ground' ? DEPTH : 3, z = p.kind === 'ground' ? ZC : 0;
      const m = new THREE.Mesh(new RoundedBoxGeometry(len, h, d, 2, 0.12), p.kind === 'ground' ? groundM : stepM); m.position.set(cx, p.top - h / 2, z); m.castShadow = p.kind !== 'ground'; m.receiveShadow = true; g.add(m);
      const e = new THREE.Mesh(new THREE.BoxGeometry(len - 0.3, 0.07, 0.07), edgeM); e.position.set(cx, p.top - 0.02, z + d / 2 + 0.01); g.add(e);
      if (p.kind === 'ground') for (let i = 0; i < len / 4; i++) {                       // decoration on the back strip
        const tx = p.x0 + 1 + rng() * (len - 2), tz = -3.2 - rng() * 2.6, th = 1.6 + rng() * 2.2;
        if (S.NEON) { const py = new THREE.Mesh(new THREE.BoxGeometry(0.12, th, 0.12), new THREE.MeshBasicMaterial({ color: i % 2 ? new THREE.Color(2.4, 0.3, 2.0) : new THREE.Color(0.2, 1.5, 2.6) })); py.position.set(tx, th / 2, tz); g.add(py); }
        else { const t = new THREE.Mesh(new THREE.ConeGeometry(0.7 + rng() * 0.4, th, 7), treeM); t.position.set(tx, 0.6 + th / 2, tz); t.castShadow = true; g.add(t); const k = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.6, 6), trunkM); k.position.set(tx, 0.3, tz); g.add(k); }
      }
    } else if (p.kind === 'box') {
      g.position.set(cx, (p.top + p.bot) / 2, 0);
      const body = new THREE.Mesh(new RoundedBoxGeometry(len, 1, 1.5, 3, 0.1), S.mat('card')); body.castShadow = true; g.add(body);
      const lines = S.wrap(p.o.label, 205, 23, 800);
      const c = S.card(lines, 228, 95, { size: 23, lh: 27, weight: 800, align: 'center' }); g.add(c); c.quaternion.identity(); c.position.set(0, 0, 0.76); p.card = c;
    } else if (p.kind === 'gate') {
      for (const z of [-1.3, 1.3]) { const post = new THREE.Mesh(new RoundedBoxGeometry(0.3, 4.6, 0.3, 2, 0.06), S.mat('dark')); post.position.set(cx, 2.3, z); post.castShadow = true; g.add(post); }
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.4, 2.4), new THREE.MeshBasicMaterial({ color: S.col(S.C.accent), transparent: true, opacity: S.NEON ? 0.4 : 0.55, depthWrite: false })); f.position.set(cx, 2.2, 0); g.add(f); p.field = f;
    }
  }
  const starM = S.glow('accent');
  for (const c of coins) { c.obj = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), starM); c.obj.position.set(c.x, c.y, 0); c.obj.castShadow = true; level.add(c.obj); }
  // goal: arch with a flag
  goalObj = new THREE.Group(); goalObj.position.set(goalX, 0, 0); level.add(goalObj);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 5, 10), S.mat('hull')); pole.position.y = 2.5; pole.castShadow = true; goalObj.add(pole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 0.05), S.mat('paint')); flag.position.set(0.85, 4.4, 0); goalObj.add(flag); goalObj.userData.flag = flag;
}

function showQuestion(st) {
  shown = st; qpKey = '';
  qp.innerHTML = '<div class="qt">' + esc(st.row.prompt) + '</div><div class="qa">' + st.boxes.map(b => '<span>' + esc(b.o.label) + '</span>').join('') + '</div>';
  qp.hidden = false; hud(G('q') + ' ' + st.n + '/' + total);
}
function resetBoard() {                                 // a fresh level also stands behind the title screen
  buildLevel(); buildWorld(); cur = 0; endT = 0; shown = null; if (qp) qp.hidden = true;
  pl = { x: -3, y: 0, vx: 0, vy: 0, on: true, face: 1, run: 0, land: 0, buf: 0, coy: 0, snap: true, rx: -3, ry: 0 };
}
function startGame() {
  resetBoard(); resetRun(); run.state = 'play';
  showQuestion(stations[0]); setMsg('info', G('start'));
  if (stations[0].name) banner(G('level') + ' 1');
}

function bump(b) {
  const st = stations[cur]; if (!st || b.state !== 0 || !st.boxes.includes(b)) return;
  b.bump = 1;
  if (b.o.ok) {
    b.state = 1; st.done = true; st.gate.open = true; st.gate.fade = 1; b.pts = award(100); b.fx = 'good'; setMsg('good', G('right') + b.o.why);
    pl.rx = st.gate.x0 - 1.2; pl.ry = 0; cur++;          // respawn point: on the station floor in front of the open barrier, never over the gap behind it
    if (st.last && cur < stations.length && run.lives < 3) { run.lives++; hud(); st.heal = true; }
  } else {
    const ok = st.boxes[st.okI].o;
    b.state = -1; b.fx = 'bad'; penalize(st.missed ? null : st.row.prompt, G('correct') + ok.label + '. ' + ok.why); st.missed = true;
    setMsg('bad', G('wrong') + b.o.label + ': ' + b.o.why);
    if (run.lives <= 0) endT = 1.1;
  }
  refreshSolids();
}

function physics(dt) {
  const hit = p => pl.x - PW / 2 < p.x1 && pl.x + PW / 2 > p.x0 && pl.y < p.top && pl.y + PH > p.bot;
  pl.x += pl.vx * dt;
  for (const p of sol) if (hit(p)) { pl.x = pl.vx > 0 ? p.x0 - PW / 2 : p.x1 + PW / 2; pl.vx = 0; }
  pl.vy -= GRAV * dt; pl.y += pl.vy * dt; const was = pl.on; pl.on = false;
  for (const p of sol) if (hit(p)) {
    if (pl.vy <= 0) { pl.y = p.top; if (!was && pl.vy < -6) pl.land = 1; pl.vy = 0; pl.on = true; }
    else { pl.y = p.bot - PH; pl.vy = 0; if (p.kind === 'box') bump(p); }
  }
}
function update(dt) {
  dt *= speedF();
  if (endT) { endT -= dt; if (endT <= 0) { endT = 0; endRun(false, G('loseSub')(stations[Math.min(cur, stations.length - 1)].n)); } return; }
  const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  pl.vx = damp(pl.vx, dir * RUN_V, pl.on ? 16 : 7, dt); if (dir) pl.face = dir;
  pl.buf = (took('up') || took('fire')) ? 0.13 : Math.max(0, pl.buf - dt);              // jump buffer and coyote time: forgiving jumps
  pl.coy = pl.on ? 0.1 : Math.max(0, pl.coy - dt);
  if (pl.buf > 0 && pl.coy > 0) { pl.vy = JUMP_V; pl.buf = pl.coy = 0; pl.on = false; pl.jumped = 1; beep(520, .12, 'square', .03, 900); }
  for (let t = dt; t > 0; t -= 1 / 120) physics(Math.min(t, 1 / 120));
  pl.x = Math.max(pl.x, -7.5);
  if (pl.y < -7) { pl.x = pl.rx; pl.y = pl.ry + 0.05; pl.vx = pl.vy = 0; pl.snap = true; pl.oops = true; }
  for (const c of coins) if (!c.got && Math.abs(c.x - pl.x) < 0.6 && Math.abs(c.y - (pl.y + 0.6)) < 0.85) { c.got = true; c.fx = true; run.score += 10; hud(); beep(1320, .08, 'square', .025); }
  const st = stations[cur];
  if (st && shown !== st && pl.x > st.x0 - 2) { showQuestion(st); if (st.round !== stations[cur - 1].round) { banner(G('level') + ' ' + (st.round + 1)); } }
  if (cur >= stations.length && pl.x >= goalX) { run.score += run.lives * 100; hud(); S.flash('good'); S.burst(new THREE.Vector3(goalX, 3, 0), 'accent', 90, { speed: 6 }); endRun(true, G('winSub')); }
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3();
function draw(dt) {
  if (!pl) return;
  const t = performance.now() / 1000, u = bot.userData;
  // robot: faces the running direction, legs and arms swing, stretches in the jump, squashes on landing
  bot.position.set(pl.x, pl.y, 0);
  bot.rotation.y = damp(bot.rotation.y, pl.face * 0.95, 12, dt || 0.016);
  const sp = Math.abs(pl.vx) / RUN_V; pl.run += dt * (6 + sp * 9) * (pl.on ? sp : 0.3);
  const sw = pl.on ? Math.sin(pl.run) * 0.9 * sp : 0.5;
  u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw; u.arms[0].rotation.x = pl.on ? -sw * 0.8 : -2.4; u.arms[1].rotation.x = pl.on ? sw * 0.8 : -2.4;
  pl.land = Math.max(0, pl.land - dt * 5);
  const stretch = pl.on ? 1 - pl.land * 0.22 : 1 + clamp(Math.abs(pl.vy) / 40, 0, 0.16);
  u.inner.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
  u.inner.position.y = pl.on ? Math.abs(Math.sin(pl.run)) * 0.05 * sp : 0; u.head.rotation.z = Math.sin(t * 2) * 0.03;
  if (run.state === 'play' && dt) {
    if (pl.land > 0.8) S.burst(_p.set(pl.x, pl.y + 0.05, 0.2), S.NEON ? 'info' : [0.75, 0.77, 0.8], 2, { speed: 1.2, life: 0.4, size: 0.3, grav: 0.5 });
    if (pl.jumped) { pl.jumped = 0; S.burst(_p.set(pl.x, pl.y + 0.05, 0.2), S.NEON ? 'info' : [0.75, 0.77, 0.8], 8, { speed: 1.5, life: 0.4, size: 0.3, grav: 0.5 }); }
    if (pl.oops) { pl.oops = false; S.popup(G('oops'), _p.set(pl.x, pl.y + 2, 0), 'bad'); }
  }
  // camera: side view from slightly above, a little ahead of the robot
  _p.set(pl.x + 1.8, 5.3 + Math.max(0, pl.y) * 0.35, 13.2); _q.set(pl.x + 1.8, 3.35 + Math.max(0, pl.y) * 0.35, 0);
  if (pl.snap || !dt) { S.camHome.copy(_p); S.camLook.copy(_q); pl.snap = false; }
  else { const k = 1 - Math.exp(-5 * dt); S.camHome.lerp(_p, k); S.camLook.lerp(_q, k); }
  S.follow(_p.set(S.camLook.x, 0, 0)); S.floor.position.y = -9; S.grid.position.y = -8.99;
  sky.position.x = S.camLook.x * 0.92;

  for (const p of plats) {
    if (p.kind === 'box') {
      p.bump = Math.max(0, p.bump - dt * 4);
      if (p.state >= 0) p.obj.position.y = (p.top + p.bot) / 2 + Math.sin(p.bump * Math.PI) * 0.3;
      else { p.fall = (p.fall || 0) + dt; p.obj.position.y -= p.fall * 14 * dt; p.obj.rotation.z += dt * 3; if (p.fall > 1.2) p.obj.visible = false; }
      if (p.fx) {
        const w = _p.set((p.x0 + p.x1) / 2, p.top, 0.4).clone();
        if (p.fx === 'good') { S.tone(p.card, 'good', 1); S.burst(w, 'good', 60, { speed: 4.5 }); S.popup('+' + p.pts, w, run.streak > 2 ? 'hot' : 'good'); S.flash('good'); sfx.pass(); const st = stations.find(s => s.boxes.includes(p)); if (st.heal) S.popup(G('plus'), w.clone().setY(5), 'good'); }
        else { S.tone(p.card, 'bad', 1); S.burst(w, 'bad', 50, { speed: 4 }); S.popup(G('life'), w, 'bad'); S.shake(0.6); S.flash('bad'); }
        p.fx = null;
      } else if (p.state === 0) { const mine = stations[cur] && stations[cur].boxes.includes(p) && Math.abs(pl.x - (p.x0 + p.x1) / 2) < 1.2; S.tone(p.card, mine ? 'accent' : null, mine ? 0.6 + 0.4 * Math.sin(t * 8) : 0); }
    } else if (p.kind === 'gate') {
      if (p.open && p.fade > 0) { if (p.fade === 1) S.burst(_p.set(p.x0, 2.2, 0), 'accent', 70, { speed: 4 }); p.fade = Math.max(0, p.fade - dt * 3); p.field.material.opacity = 0.4 * p.fade; p.field.scale.y = Math.max(0.01, p.fade); }
      else if (!p.open) p.field.material.opacity = (S.NEON ? 0.4 : 0.55) + Math.sin(t * 4) * 0.08;
    }
  }
  for (const c of coins) if (c.obj) {
    if (c.fx) { c.fx = false; S.burst(c.obj.position, 'accent', 14, { speed: 2.5, life: 0.5 }); S.popup('+10', c.obj.position, 'hot'); c.obj.visible = false; }
    c.obj.rotation.y = t * 2.5; c.obj.position.y = c.y + Math.sin(t * 3 + c.x) * 0.08;
  }
  if (goalObj) goalObj.userData.flag.rotation.y = Math.sin(t * 3) * 0.25;

  // question panel: colour the chips by the state of the boxes
  if (shown && !qp.hidden) {
    const key = shown.n + ':' + shown.boxes.map(b => b.state).join('');
    if (key !== qpKey) { qpKey = key; qp.querySelectorAll('.qa span').forEach((el, i) => { const s = shown.boxes[i].state; el.className = s > 0 ? 'ok' : s < 0 ? 'no' : ''; }); }
  }
  if (run.state === 'end' || run.state === 'title') qp.hidden = true;
}
function testState() { return { pl, plats, stations, cur, goalX, total }; }
