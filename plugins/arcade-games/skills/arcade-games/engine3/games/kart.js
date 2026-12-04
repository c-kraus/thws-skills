/* Kart v3: a three-lane race. Every gate asks one question; each lane carries one answer. Right lane = boost, wrong lane = spin-out.
   DATA[lang] = { title, subtitle, keys, prompts: [{ prompt, options: [{label, ok, why}, ...] (>= 3, exactly one ok) }] (>= 8) }
   (same contract as breakout, so a breakout data file builds as a kart race; labels <= ~24 characters, prompt <= ~110).
   The question is always readable in the HTML panel (with the three answers in lane order); the gate cards repeat the answers in 3D.
   Logic is plain state: kart.s (metres along the track), kart.lane (0..2), gate.s. draw() syncs the 3D objects. */
const STAGE = { floor: 480, fog: [45, 175], fov: 58, far: 700, shadow: 16 };
const GT = {
  en: { rules: '<ul class="rules"><li>You drive by yourself. A <b>question</b> appears at the top, the three answers hang over the three lanes.</li><li>Steer into the lane of the <b>right answer</b> before you reach the gate: boost!</li><li>A wrong lane spins you out and costs a life. 3 lives, 10 questions.</li><li>Keys: ← → change lane. On a phone use the buttons. Slow mode gives more time to read.</li></ul>',
        q:'QUESTION', go:'GO!', start:'Read the question, then steer into the lane with the right answer.', right:'Right! ', wrong:'Wrong lane. ', correct:'Correct: ',
        winSub:'Finished! Bonus: 100 per life left.', loseSub: n => 'Out at question ' + n, life:'−1 ♥', boost:'BOOST', lanes:'change lane', hint:'right answer = boost', finish:'FINISH' },
  de: { rules: '<ul class="rules"><li>Du fährst von selbst. Oben erscheint eine <b>Frage</b>, die drei Antworten hängen über den drei Spuren.</li><li>Lenke vor dem Tor in die Spur der <b>richtigen Antwort</b>: Boost!</li><li>Eine falsche Spur lässt dich schleudern und kostet ein Leben. 3 Leben, 10 Fragen.</li><li>Tasten: ← → Spur wechseln. Am Handy die Knöpfe nutzen. Der Langsam-Modus gibt mehr Zeit zum Lesen.</li></ul>',
        q:'FRAGE', go:'LOS!', start:'Lies die Frage und lenke in die Spur mit der richtigen Antwort.', right:'Richtig! ', wrong:'Falsche Spur. ', correct:'Richtig: ',
        winSub:'Im Ziel! Bonus: 100 pro übriges Leben.', loseSub: n => 'Ausgeschieden bei Frage ' + n, life:'−1 ♥', boost:'BOOST', lanes:'Spur wechseln', hint:'richtige Antwort = Boost', finish:'ZIEL' },
};
const V0 = 15, LANE = 3.4, LX = [-LANE, 0, LANE], ROAD_W = 11.4, TRACK = 2600, QN = 10;
let kart, gate, oldGates = [], order, qi, cd, nextT, finishS, finishObj, endT;
let kartObj, sky, qp, qpKey = '';

/* ---- track: centre line with gentle curves; P(s, l, h) = point at distance s, lateral offset l, height h ---- */
const amp = s => clamp((s - 30) / 60, 0, 1);
const cx = s => amp(s) * (7 * Math.sin(s / 55) + 3 * Math.sin(s / 21 + 1));
const dcx = s => cx(s + 0.5) - cx(s - 0.5);
const P = (s, l = 0, h = 0, v = new THREE.Vector3()) => { const d = dcx(s), n = Math.hypot(d, 1); return v.set(cx(s) + l / n, h, -s + l * d / n); };
const heading = s => -Math.atan(dcx(s));

function legend() { return '<span class="a">◀ ▶ ' + esc(G('lanes')) + '</span><span class="sep">◆</span><span class="b">' + esc(G('hint')) + '</span>'; }

function canvasTex(w, h, paint, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = S.renderer.capabilities.getMaxAnisotropy(); return t;
}
function strip(l0, l1, y, vLen, mat) {             // ribbon along the track between lateral offsets l0 and l1
  const n = Math.ceil((TRACK + 80) / 2.5), pos = [], uv = [], idx = [], a = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const s = -40 + i * 2.5;
    P(s, l0, y, a); pos.push(a.x, a.y, a.z); P(s, l1, y, a); pos.push(a.x, a.y, a.z);
    uv.push(0, s / vLen, 1, s / vLen);
    if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; S.scene.add(m); return m;
}

function setupScene() {
  S.scene.background = new THREE.Color(S.C.bg0);           // sky = fog colour: the road fades into the horizon without a seam
  // road with lane markings (neon: the markings glow)
  const lines = (g, w, h, base, line) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = line;
    g.fillRect(w * 0.025, 0, w * 0.014, h); g.fillRect(w * 0.961, 0, w * 0.014, h);
    for (const u of [0.5 - LANE / 2 / ROAD_W, 0.5 + LANE / 2 / ROAD_W]) g.fillRect(w * u - w * 0.006, 0, w * 0.012, h * 0.5);
  };
  const map = canvasTex(512, 256, (g, w, h) => lines(g, w, h, S.NEON ? '#0d0c26' : '#8d939c', S.NEON ? '#bfeeff' : '#ffffff'));
  const roadMat = new THREE.MeshStandardMaterial({ map, roughness: S.NEON ? 0.45 : 0.85, metalness: S.NEON ? 0.3 : 0 });
  if (S.NEON) { roadMat.emissiveMap = canvasTex(512, 256, (g, w, h) => lines(g, w, h, '#000', '#fff')); roadMat.emissive = new THREE.Color(0.25, 1.2, 2.0); }
  strip(-ROAD_W / 2, ROAD_W / 2, 0.02, 8, roadMat);
  const curb = canvasTex(8, 64, (g, w, h) => { g.fillStyle = S.NEON ? '#ff3df0' : '#ff6a00'; g.fillRect(0, 0, w, h / 2); g.fillStyle = S.NEON ? '#1a1040' : '#ffffff'; g.fillRect(0, h / 2, w, h / 2); });
  const curbMat = S.NEON ? new THREE.MeshBasicMaterial({ map: curb, color: new THREE.Color(1.7, 1.7, 1.7) }) : new THREE.MeshStandardMaterial({ map: curb, roughness: 0.6 });
  strip(-ROAD_W / 2 - 0.7, -ROAD_W / 2, 0.05, 4, curbMat); strip(ROAD_W / 2, ROAD_W / 2 + 0.7, 0.05, 4, curbMat);

  // roadside: glowing pylons (neon) or model-like trees (studio), instanced
  const n = Math.floor(TRACK / 12) * 2, dummy = new THREE.Object3D();
  let rnd = 7; const rng = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
  const mk = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = !S.NEON; S.scene.add(m); return m; };
  const A = S.NEON ? mk(new THREE.BoxGeometry(0.16, 1, 0.16), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.3, 2.2) })) : mk(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshStandardMaterial({ color: '#e3e6ea', roughness: 0.8, flatShading: true }));
  const B = S.NEON ? mk(new THREE.BoxGeometry(0.16, 1, 0.16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.6, 2.8) })) : mk(new THREE.CylinderGeometry(0.16, 0.2, 1, 6), new THREE.MeshStandardMaterial({ color: '#8a8f97', roughness: 0.8 }));
  const hide = () => { dummy.position.set(0, -50, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix(); return dummy.matrix; };
  for (let i = 0; i < n; i++) {
    const s = 20 + Math.floor(i / 2) * 12 + rng() * 5, side = i % 2 ? 1 : -1, l = side * (ROAD_W / 2 + 2.2 + rng() * (S.NEON ? 1 : 5)), h = S.NEON ? 1.5 + rng() * 3.5 : 2.2 + rng() * 2.4;
    const p = P(s, l);
    if (S.NEON) {
      dummy.position.set(p.x, h / 2, p.z); dummy.scale.set(1, h, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
      (Math.floor(i / 2) % 2 ? A : B).setMatrixAt(i, dummy.matrix); (Math.floor(i / 2) % 2 ? B : A).setMatrixAt(i, hide());
    } else {
      const r = 0.8 + rng() * 0.7;
      dummy.position.set(p.x, 0.9 + h / 2, p.z); dummy.scale.set(r, h, r); dummy.rotation.set(0, rng() * 6, 0); dummy.updateMatrix(); A.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x, 0.45, p.z); dummy.scale.set(1, 0.9, 1); dummy.updateMatrix(); B.setMatrixAt(i, dummy.matrix);
    }
  }

  // far scenery that travels with the kart: sun and ridge (neon), soft hills (studio)
  sky = new THREE.Group(); S.scene.add(sky);
  if (S.NEON) {
    const sunT = canvasTex(256, 256, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0.1, '#fff06a'); grd.addColorStop(0.55, '#ff8a3c'); grd.addColorStop(1, '#ff2d95');
      g.fillStyle = grd; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, 7); g.fill();
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 7; i++) g.fillRect(0, h * (0.52 + i * 0.07), w, h * (0.012 + i * 0.006));
    });
    const sun = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.MeshBasicMaterial({ map: sunT, transparent: true, fog: false, color: new THREE.Color(1.5, 1.5, 1.5), depthWrite: false }));
    sun.position.set(0, 30, -430); sky.add(sun);
  }
  for (let i = 0; i < 16; i++) {
    const h = 18 + rng() * 34, r = 26 + rng() * 30;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, S.NEON ? 4 : 6), new THREE.MeshBasicMaterial({ color: S.NEON ? '#0e0828' : '#e9ebef', fog: false }));
    hill.position.set((i - 7.5) * 48 + rng() * 20, h / 2 - 1, -300 - rng() * 60); hill.rotation.y = rng() * 3; sky.add(hill);
    if (S.NEON) hill.add(new THREE.LineSegments(new THREE.EdgesGeometry(hill.geometry), new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 0.25, 1.5), fog: false })));
  }

  if (S.rims) S.rims.visible = false;                     // the fixed rim lights would travel along as blobs on the asphalt
  kartObj = makeKart(); S.scene.add(kartObj);

  // question panel (HTML: always readable, answers in lane order)
  const st = document.createElement('style');
  st.textContent = '.qp{left:12px;right:12px;top:52px;background:var(--panel);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid var(--line);border-radius:14px;padding:10px 12px;text-align:center;transition:opacity .25s}' +
    '.qp[hidden]{display:none}.qp .qt{font-weight:800;font-size:clamp(14px,2.5vw,18px);line-height:1.3;margin-bottom:8px}' +
    '.qp .qa{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.qp .qa span{border:2px solid var(--line);border-radius:10px;padding:6px 4px;font-weight:700;font-size:clamp(12px,2.1vw,15px);line-height:1.2;display:flex;align-items:center;justify-content:center;min-height:38px;transition:all .15s}' +
    '.qp .qa span.cur{border-color:var(--o);box-shadow:0 0 0 2px var(--o),0 0 18px rgba(255,106,0,.45);transform:translateY(2px) scale(1.03)}' +
    '.qp .qa span.ok{background:var(--good);border-color:var(--good);color:#04130a}.qp .qa span.no{background:var(--bad);border-color:var(--bad);color:#fff}';
  document.head.appendChild(st);
  qp = document.createElement('div'); qp.className = 'ui qp'; qp.id = 'qp'; qp.hidden = true; $('stage').appendChild(qp); dockPanel(qp);
  resetBoard();                                           // kart on the grid behind the title screen
}

function makeKart() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const paint = S.mat('paint'), dark = S.mat('dark'), hull = S.mat('hull'), tyre = new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.85 });
  const add = (geo, mat, x, y, z, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const RB = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, r);
  add(RB(1.0, 0.22, 1.9, 0.09), paint, 0, 0.34, 0);
  add(RB(0.62, 0.18, 0.7, 0.08), paint, 0, 0.32, -1.1);
  add(RB(1.36, 0.1, 0.16, 0.04), dark, 0, 0.26, -1.48);
  add(RB(0.3, 0.2, 0.95), hull, -0.63, 0.32, 0.05); add(RB(0.3, 0.2, 0.95), hull, 0.63, 0.32, 0.05);
  add(RB(0.52, 0.55, 0.14), dark, 0, 0.66, 0.46).rotation.x = -0.2;
  add(RB(0.62, 0.3, 0.42), dark, 0, 0.52, 0.82);
  add(RB(1.3, 0.05, 0.32, 0.02), paint, 0, 1.0, 0.98);
  add(RB(0.05, 0.42, 0.05, 0.02), dark, -0.42, 0.78, 0.98); add(RB(0.05, 0.42, 0.05, 0.02), dark, 0.42, 0.78, 0.98);
  add(new THREE.SphereGeometry(0.24, 16, 12), dark, 0, 0.74, 0.2).scale.y = 1.2;
  add(new THREE.SphereGeometry(0.21, 20, 14), new THREE.MeshPhysicalMaterial({ color: '#f4f5f7', roughness: 0.2, clearcoat: 1 }), 0, 1.1, 0.16);
  add(RB(0.3, 0.1, 0.12, 0.04), new THREE.MeshPhysicalMaterial({ color: '#10131a', roughness: 0.05, clearcoat: 1 }), 0, 1.11, 0.0);
  add(new THREE.TorusGeometry(0.13, 0.025, 8, 20), dark, 0, 0.74, -0.22).rotation.x = 1.1;
  const flames = [-0.2, 0.2].map(x => { add(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 10), dark, x, 0.46, 1.1).rotation.x = Math.PI / 2; return add(new THREE.SphereGeometry(0.07, 10, 8), S.glow('accent'), x, 0.46, 1.3); });
  const wheels = [[-0.7, 0.27, -0.88, 0.27], [0.7, 0.27, -0.88, 0.27], [-0.74, 0.31, 0.74, 0.31], [0.74, 0.31, 0.74, 0.31]].map(([x, y, z, r], i) => {
    const piv = new THREE.Group(); piv.position.set(x, y, z); g.add(piv);
    const roll = new THREE.Group(); piv.add(roll);
    const t = add(new THREE.CylinderGeometry(r, r, 0.26, 20), tyre, 0, 0, 0, roll); t.rotation.z = Math.PI / 2;
    const hub = add(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.28, 6), hull, 0, 0, 0, roll); hub.rotation.z = Math.PI / 2;
    return { piv, roll, front: i < 2 };
  });
  if (S.NEON) { const u = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.3, 2.4), transparent: true, opacity: 0.35, depthWrite: false })); u.rotation.x = -Math.PI / 2; u.position.y = 0.04; g.add(u); }
  g.userData = { body, wheels, flames };
  return g;
}

/* ---- gate: arch, three answer cards over the lanes, lane tiles on the road ---- */
function buildGate(gt) {
  const g = new THREE.Group(); g.position.copy(P(gt.s)); g.rotation.y = heading(gt.s);
  const pillar = S.mat(S.NEON ? 'dark' : 'hull'), bar = S.mat(S.NEON ? 'dark' : 'paint');
  for (const x of [-6.6, 6.6]) { const m = new THREE.Mesh(new RoundedBoxGeometry(0.5, 6, 0.5, 2, 0.08), pillar); m.position.set(x, 3, 0); m.castShadow = true; g.add(m); }
  const top = new THREE.Mesh(new RoundedBoxGeometry(13.7, 0.5, 0.5, 2, 0.08), bar); top.position.set(0, 5.9, 0); g.add(top);
  if (S.NEON) { const gl = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.08, 0.08), S.glow('accent')); gl.position.set(0, 5.6, 0.26); g.add(gl); }
  gt.cards = gt.opts.map((o, i) => {
    const lines = S.wrap(o.label, 270, 30, 800), h = lines.length * 38 + 34;
    const c = S.card(lines, 300, h, { size: 30, lh: 38, weight: 800, align: 'center' });
    g.add(c); c.quaternion.identity(); c.position.set(LX[i], 5.5 - h * S.K / 2 - 0.35, 0.3); return c;
  });
  gt.tiles = LX.map(x => {
    const t = new THREE.Mesh(new THREE.PlaneGeometry(LANE - 0.5, 7), new THREE.MeshBasicMaterial({ color: S.col(S.C.info), transparent: true, opacity: S.NEON ? 0.16 : 0.22, depthWrite: false }));
    t.rotation.x = -Math.PI / 2; t.position.set(x, 0.05, 0); g.add(t); return t;
  });
  S.scene.add(g); gt.obj = g;
}
function buildFinish(s) {
  const g = new THREE.Group(); g.position.copy(P(s)); g.rotation.y = heading(s);
  const chk = canvasTex(256, 32, (c, w, h) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { c.fillStyle = (i + j) % 2 ? '#111' : '#fff'; c.fillRect(i * 16, j * 16, 16, 16); } });
  for (const x of [-6.6, 6.6]) { const m = new THREE.Mesh(new RoundedBoxGeometry(0.5, 6, 0.5, 2, 0.08), S.mat('paint')); m.position.set(x, 3, 0); g.add(m); }
  const ban = new THREE.Mesh(new THREE.BoxGeometry(13.7, 1.4, 0.2), new THREE.MeshBasicMaterial({ map: chk })); ban.position.set(0, 5.3, 0); g.add(ban);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 1.6), new THREE.MeshBasicMaterial({ map: chk })); line.rotation.x = -Math.PI / 2; line.position.y = 0.04; g.add(line);
  S.scene.add(g); return g;
}

function showQuestion() {
  qp.innerHTML = '<div class="qt">' + esc(gate.prompt) + '</div><div class="qa">' + gate.opts.map((o, i) => '<span data-i="' + i + '">' + esc(o.label) + '</span>').join('') + '</div>';
  qp.hidden = false; qpKey = '';
  hud(G('q') + ' ' + gate.n + '/' + QN);
}
function nextGate() {
  const p = order[qi], ok = p.options.find(o => o.ok), opts = shuffle([ok, ...shuffle(p.options.filter(o => !o.ok)).slice(0, 2)]);
  const words = (p.prompt + ' ' + opts.map(o => o.label).join(' ')).split(/\s+/).length;
  const tRead = clamp(4.5 + words * 0.28, 6.5, 11);       // seconds at normal speed; slow mode stretches this by 1/0.6
  gate = { s: kart.s + V0 * tRead, prompt: p.prompt, opts, okLane: opts.indexOf(ok), n: qi + 1 };
  qi++; showQuestion();
}
function resetBoard() {
  [gate, ...oldGates].forEach(g => g && S.dispose(g.obj)); S.dispose(finishObj);
  gate = null; oldGates = []; finishObj = null; if (qp) qp.hidden = true;
  kart = { s: 0, l: 0, lane: 1, v: 0, boost: 0, spin: 0, snap: true };
}
function startGame() {
  resetBoard(); resetRun(); run.state = 'play';
  order = shuffle(D().prompts).slice(0, QN); qi = 0; cd = 3.3; nextT = 0; finishS = 0; endT = 0;
  hud(G('q') + ' 1/' + QN); setMsg('info', G('start'));
}

function update(dt) {
  const sp = speedF();
  if (took('left')) kart.lane = Math.max(0, kart.lane - 1);
  if (took('right')) kart.lane = Math.min(2, kart.lane + 1);
  if (cd > 0) {                                           // 3 - 2 - 1 - go
    const a = Math.ceil(cd - 0.3); cd -= dt; const b = Math.ceil(cd - 0.3);
    if (a !== b || cd + dt >= 3.3) { banner(b > 0 ? String(b) : G('go')); beep(b > 0 ? 440 : 880, b > 0 ? .12 : .35, 'square', .05); }
    if (cd <= 0) nextGate();
    kart.l = damp(kart.l, LX[kart.lane], 9, dt); return;
  }
  kart.boost = Math.max(0, kart.boost - dt / 1.4); kart.spin = Math.max(0, kart.spin - dt / 0.9);
  const target = endT ? 0 : V0 * sp * (1 + 0.5 * kart.boost) * (kart.spin > 0 ? 0.45 : 1);
  kart.v = damp(kart.v, target, endT ? 2.5 : 3, dt);
  kart.s += kart.v * dt; kart.l = damp(kart.l, LX[kart.lane], 9, dt);

  if (gate && kart.s >= gate.s) {                         // through the gate: which lane?
    const lane = LX.reduce((b, x, i) => Math.abs(kart.l - x) < Math.abs(kart.l - LX[b]) ? i : b, 0), o = gate.opts[lane], ok = gate.opts[gate.okLane];
    gate.chosen = lane; gate.passT = 0;
    if (o.ok) { gate.pts = award(100); kart.boost = 1; setMsg('good', G('right') + o.why); gate.fx = 'good'; }
    else { penalize(gate.prompt, G('correct') + ok.label + '. ' + ok.why); kart.spin = 1; setMsg('bad', G('wrong') + o.label + ': ' + o.why + ' ' + G('correct') + ok.label + '.'); gate.fx = 'bad'; }
    oldGates.push(gate); const last = gate; gate = null;
    if (run.lives <= 0) { endT = 1.3; last.final = true; }
    else if (qi >= QN) finishS = last.s + 70;
    else nextT = 1.0;
  }
  if (endT) { endT -= dt; if (endT <= 0) { endT = 0; endRun(false, G('loseSub')(qi)); return; } }
  if (nextT > 0) { nextT -= dt; if (nextT <= 0) nextGate(); }
  if (finishS && kart.s >= finishS) { run.score += run.lives * 100; hud(); S.flash('good'); endRun(true, G('winSub')); }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
let eng = null;
function draw(dt) {
  if (!kart) return;
  const t = performance.now() / 1000, u = kartObj.userData, steer = clamp((LX[kart.lane] - kart.l) / LANE, -1, 1);
  // kart: on the track, turning into the lane change, leaning, spinning out
  P(kart.s, kart.l, 0, kartObj.position);
  const spin = kart.spin > 0 ? (1 - Math.pow(kart.spin, 2)) * Math.PI * 2 : 0;
  kartObj.rotation.y = heading(kart.s) - steer * 0.38 + spin;
  u.body.rotation.z = steer * 0.07; u.body.position.y = Math.sin(t * 31) * 0.006 * Math.min(1, kart.v / 5) - kart.boost * 0.03; u.body.rotation.x = kart.boost * 0.05;
  for (const w of u.wheels) { w.roll.rotation.x -= kart.v * dt / 0.29; if (w.front) w.piv.rotation.y = -steer * 0.5; }
  u.flames.forEach((f, i) => { const k = 0.6 + kart.boost * 4 + Math.sin(t * 50 + i) * 0.3; f.scale.set(1 + kart.boost, 1 + kart.boost, k); f.position.z = 1.28 + k * 0.05; });
  if (run.state === 'play' && dt && kart.v > 2) {
    kartObj.updateMatrixWorld();
    if (kart.boost > 0.05) for (const x of [-0.2, 0.2]) S.particles.emit(_a.set(x, 0.46, 1.4).applyMatrix4(kartObj.matrixWorld), S.col(S.C.accent), { speed: 1.2, life: 0.35, size: 0.3, grav: 0, drag: 2, cone: 0.3 });
    if (Math.abs(steer) > 0.25 || kart.spin > 0) for (const x of [-0.74, 0.74]) S.particles.emit(_a.set(x, 0.08, 0.9).applyMatrix4(kartObj.matrixWorld), S.col(S.NEON ? S.C.info : [0.72, 0.74, 0.78]), { speed: 0.8, life: 0.5, size: 0.35, grav: 0.6, drag: 2 });
    if (kart.boost > 0.3 && !reduceMotion) S.particles.emit(P(kart.s + 20 + Math.random() * 30, (Math.random() - .5) * 16, 0.4 + Math.random() * 4, _a), S.col(S.NEON ? S.C.info : [1, 1, 1]), { speed: 0, life: 0.7, size: 0.22, grav: 0, drag: 0 });
  }
  // chase camera: behind and above, looking ahead; wider angle while boosting
  P(kart.s - 7.6, kart.l * 0.55, 3.3, _a); P(kart.s + 10, kart.l * 0.75, 1.3, _b);
  if (kart.snap || !dt) { S.camHome.copy(_a); S.camLook.copy(_b); kart.snap = false; }
  else { S.camHome.lerp(_a, 1 - Math.exp(-7 * dt)); S.camLook.lerp(_b, 1 - Math.exp(-7 * dt)); }
  const fov = STAGE.fov + (reduceMotion ? 0 : kart.boost * 9);
  if (Math.abs(S.camera.fov - fov) > 0.05) { S.camera.fov = damp(S.camera.fov, fov, 6, dt || 0.016); S.camera.updateProjectionMatrix(); }
  S.follow(kartObj.position); sky.position.set(kartObj.position.x * 0.9, 0, kartObj.position.z);

  // gates
  if (gate && !gate.obj) buildGate(gate);
  if (finishS && !finishObj) finishObj = buildFinish(finishS);
  for (const g of oldGates) {
    if (g.fx && g.obj) {                                  // outcome effects, once
      const okC = g.cards[g.okLane], ch = g.cards[g.chosen], p = ch.getWorldPosition(new THREE.Vector3());
      S.tone(okC, 'good', 1); g.tiles[g.okLane].material.color.copy(S.col(S.C.good)); g.tiles[g.okLane].material.opacity = 0.5;
      if (g.fx === 'good') { S.burst(p, 'good', 60, { speed: 5 }); S.popup('+' + g.pts + '  ' + G('boost'), kartObj.position.clone().setY(2.4), run.streak > 2 ? 'hot' : 'good'); S.flash('good'); sfx.pass(); }
      else { S.tone(ch, 'bad', 1); g.tiles[g.chosen].material.color.copy(S.col(S.C.bad)); g.tiles[g.chosen].material.opacity = 0.5; S.burst(kartObj.position.clone().setY(0.6), 'bad', 50, { speed: 4 }); S.popup(G('life'), kartObj.position.clone().setY(2.4), 'bad'); S.shake(0.7); S.flash('bad'); }
      g.fx = null;
    }
    g.passT += dt;
  }
  while (oldGates.length && kart.s > oldGates[0].s + 25 && !oldGates[0].final) S.dispose(oldGates.shift().obj);
  if (gate && gate.cards) { const near = clamp(1 - (gate.s - kart.s) / 60, 0, 1); gate.cards.forEach((c, i) => S.tone(c, i === kart.lane ? 'accent' : null, i === kart.lane ? 0.6 + 0.4 * Math.sin(t * (4 + near * 8)) : 0)); gate.tiles.forEach((tl, i) => { tl.material.color.copy(S.col(i === kart.lane ? S.C.accent : S.C.info)); tl.material.opacity = (S.NEON ? 0.16 : 0.22) * (i === kart.lane ? 2 : 1); }); }

  // question panel: mark the lane the kart is in; after the gate show right / wrong
  const shown = gate || oldGates[oldGates.length - 1];
  const key = shown ? (gate ? 'g' + kart.lane : 'r' + shown.n) : '';
  if (shown && key !== qpKey && !qp.hidden) {
    qpKey = key;
    qp.querySelectorAll('.qa span').forEach((el, i) => { el.className = gate ? (i === kart.lane ? 'cur' : '') : (i === shown.okLane ? 'ok' : i === shown.chosen ? 'no' : ''); });
  }
  if (run.state === 'end' || run.state === 'title') qp.hidden = true;

  // engine hum (only with sound on)
  try {
    const on = !muted && run.state === 'play';
    if (on && !eng) { const a = audio(), o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0; o.connect(f).connect(g).connect(a.destination); o.start(); eng = { o, g, a }; }
    if (eng) { eng.g.gain.setTargetAtTime(on ? 0.025 : 0, eng.a.currentTime, 0.1); eng.o.frequency.setTargetAtTime(55 + kart.v * 5, eng.a.currentTime, 0.08); }
  } catch (e) {}
}
function testState() { return { kart, gate, cd, QN }; }
