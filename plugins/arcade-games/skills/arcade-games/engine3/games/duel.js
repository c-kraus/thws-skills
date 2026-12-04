/* Duel v3: debate duel. An opponent at the other lectern throws a claim; pick the right reply before it lands.
   DATA[lang] = { title, subtitle, keys, rounds: [{ name (the opponent), rows: [{ prompt (the claim), options: [{label, ok, why}, ...] (>= 3, exactly one ok) }] }] }
   Same contract as hopper and jump, so one data file builds all three. Labels <= ~40 characters, prompt <= ~130.
   The game works in world coordinates (side view), not on the 2D board. The figures are the shared robot (S.makeBot). */
const GT = {
  en: { rules: '<ul class="rules"><li>Your opponent fires a <b>claim</b> at you. Push back with the right reply before the beam reaches you.</li><li>Choose with ← →, reply with ↑ (or tap an answer).</li><li>A good reply blasts the beam back at the opponent. A wrong reply or no reply costs a life and shows the rule.</li><li>3 lives for all opponents. An opponent gives up when all claims are answered.</li></ul>',
        opp:'OPPONENT', start: n => n + ' steps up. Choose your reply before the beam reaches you.', right:'Right! ', wrong:'Wrong reply. ', late:'Too slow. Right would have been: ',
        ko: n => n + ' gives up!', winSub:'Nobody left to argue with. Bonus: 100 per life left.', loseSub: n => 'Talked down by: ' + n, life:'−1 ♥', choose:'choose', reply:'reply', hint:'before the beam reaches you', combo:'COMBO',
        ouch:['“Er …”', '“Touché.”', '“I need to look that up.”', '“Fair point.”', '“Hm.”'], taunt:['“Ha!”', '“Weak.”', '“Next!”'], says:'says' },
  de: { rules: '<ul class="rules"><li>Dein Gegenüber feuert eine <b>Behauptung</b> auf dich ab. Halte mit der richtigen Antwort dagegen, bevor der Strahl dich erreicht.</li><li>Mit ← → wählen, mit ↑ kontern (oder die Antwort antippen).</li><li>Ein guter Konter drückt den Strahl zurück und fegt das Gegenüber fast vom Podest. Ein falscher oder gar keiner kostet ein Leben und zeigt die Regel.</li><li>3 Leben für alle Gegner. Ein Gegner gibt auf, wenn alle Behauptungen gekontert sind.</li></ul>',
        opp:'GEGNER', start: n => n + ' tritt ans Pult. Wähle deinen Konter, bevor der Strahl dich erreicht.', right:'Richtig! ', wrong:'Falscher Konter. ', late:'Zu langsam. Richtig wäre gewesen: ',
        ko: n => n + ' gibt auf!', winSub:'Niemand will mehr widersprechen. Bonus: 100 pro übriges Leben.', loseSub: n => 'Niedergeredet von: ' + n, life:'−1 ♥', choose:'wählen', reply:'kontern', hint:'bevor der Strahl dich erreicht', combo:'COMBO',
        ouch:['„Äh …“', '„Touché.“', '„Das muss ich nachlesen.“', '„Punkt für dich.“', '„Hm.“'], taunt:['„Ha!“', '„Schwach.“', '„Weiter!“'], says:'sagt' },
};
const X_ME = -2.25, X_FOE = 2.25, POD = 0.34, SC = 1.15;
const FOE_COL = ['#7a4dff', '#12b5a6', '#e0468a', '#3d7bff', '#c9a227'];
let opps, oi, qi, row, order, sel, orb, phase, wait, wait0, pending;
let me, foe, foeBody, hats, beamMe, beamFoe, core, mats, qp, freeze = 0, tick = 0;
const anim = { throwT: 0, stag: 0, ko: 0, enter: 0, hurt: 0, cam: 0, camT: 0, camSide: 0, surge: 0, landed: true, fight: 0, grow: 0 };
const HB = POD + 0.92, EM = 0.5, CX0 = 0.9, CXK = 2.4;      // beam height, emitter offset, clash point x = CX0 - u * CXK
const clashX = u => clamp(CX0 - u * CXK, X_ME + EM + 0.15, X_FOE - EM - 0.15);

function legend() { return '<span class="a">◀ ▶ ' + esc(G('choose')) + ' · ▲ ' + esc(G('reply')) + '</span><span class="sep">◆</span><span class="b">' + esc(G('hint')) + '</span>'; }

function setupScene() {
  S.camHome.set(0, 2.0, 8.6); S.camLook.set(0, 1.75, 0);          // side view; the figures stand in the lower half, the claim panel covers the top
  if (S.rims) S.rims.position.set(0, 0, 2.5);
  const podM = S.mat('dark'), topM = S.mat('hull');
  for (const x of [X_ME, X_FOE]) {
    const p = new THREE.Mesh(new RoundedBoxGeometry(1.25, POD, 1.25, 3, 0.06), podM); p.position.set(x, POD / 2, 0); p.castShadow = p.receiveShadow = true; S.scene.add(p);
    const s = Math.sign(x), l = new THREE.Group(); l.position.set(x - s * 0.95, 0, 0.25); S.scene.add(l);      // lectern between figure and centre
    const col = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.95, 0.16, 2, 0.04), podM); col.position.y = 0.475; col.castShadow = true; l.add(col);
    const top = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.07, 0.5, 2, 0.03), topM); top.position.y = 0.98; top.rotation.z = s * 0.25; top.castShadow = true; l.add(top);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.03), S.glow(x < 0 ? 'accent' : 'info')); lamp.position.set(-s * 0.02, 0.9, 0.26); l.add(lamp);
  }
  me = S.makeBot(); me.scale.setScalar(SC); me.position.set(X_ME, POD, 0); me.rotation.y = 0.95; S.scene.add(me);
  foe = S.makeBot(); foe.scale.setScalar(SC); S.scene.add(foe);
  foeBody = foe.userData.inner.children[0]; foeBody.material = foeBody.material.clone();
  // three hats, one visible per opponent
  const hm = S.mat('dark'), H = foe.userData.head, mk = () => { const g = new THREE.Group(); g.position.y = 0.21; H.add(g); return g; };
  const add = (g, geo, y, m = hm) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = true; g.add(o); return o; };
  const h0 = mk(); add(h0, new THREE.CylinderGeometry(0.34, 0.34, 0.03, 24), 0.015); add(h0, new THREE.CylinderGeometry(0.2, 0.22, 0.26, 24), 0.16); add(h0, new THREE.CylinderGeometry(0.225, 0.225, 0.05, 24), 0.06, S.glow('accent'));
  const h1 = mk(); add(h1, new THREE.BoxGeometry(0.62, 0.035, 0.62), 0.09); add(h1, new THREE.CylinderGeometry(0.2, 0.22, 0.09, 20), 0.04);
  const h2 = mk(); add(h2, new THREE.ConeGeometry(0.2, 0.42, 20), 0.21, S.mat('paint')); add(h2, new THREE.SphereGeometry(0.05, 10, 8), 0.44, S.glow('info'));
  hats = [h0, h1, h2];
  // beam struggle: two beams meet in a glowing core that creeps towards the player
  mats = { bad: S.glow('bad'), me: S.glow('info'), good: S.glow('good'), hot: S.glow('bullet') };
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true); cyl.rotateZ(Math.PI / 2);
  beamMe = new THREE.Mesh(cyl, mats.me); beamFoe = new THREE.Mesh(cyl, mats.bad); core = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mats.hot);
  for (const m of [beamMe, beamFoe, core]) { m.visible = false; S.scene.add(m); }
  qp = qPanel(); qp.style.pointerEvents = 'auto';
  qp.addEventListener('click', e => { const s = e.target.closest('[data-i]'); if (s && phase === 'fly' && run.state === 'play') answer(+s.dataset.i); });
  resetBoard();
}

function loadOpp() {
  const o = opps[oi]; qi = 0;
  foeBody.material.color.set(FOE_COL[oi % FOE_COL.length]); hats.forEach((h, i) => h.visible = i === oi % hats.length);
  Object.assign(anim, { stag: 0, ko: 0, enter: 1, hurt: 0, throwT: 0 });
  if (run.state === 'play') { setMsg('info', G('start')(o.name)); banner(o.name.length <= 18 ? o.name : G('opp') + ' ' + (oi + 1)); }
  phase = 'pause'; wait = { t: 1.15, fn: nextClaim }; anim.landed = false; qp.hidden = true; hudLine();
}
function hudLine() { const o = opps[oi], n = o.rows.length; hud(G('opp') + ' ' + (oi + 1) + '/' + opps.length + ' ' + '■'.repeat(n - qi) + '□'.repeat(qi)); }
function nextClaim() {
  row = opps[oi].rows[qi];
  const right = row.options.find(o => o.ok), others = shuffle(row.options.filter(o => !o.ok)).slice(0, 2);
  order = shuffle([right, ...others]).map(o => ({ o, tried: false })); sel = 1;
  throwOrb();
}
function throwOrb() {
  const len = row.prompt.length + order.reduce((a, c) => a + c.o.label.length, 0);
  orb = { u: 0, T: 9 + len * 0.055 }; phase = 'fly'; anim.throwT = 1; anim.surge = 0; anim.grow = 0; tick = 0; beep(140, .5, 'sawtooth', .05, 420); noise(.3, .08, 1800);
  if (order[sel].tried) move(1);
  showQ();
}
function showQ(mark) {
  qp.innerHTML = '<div class="qt"><small style="display:block;font-size:.72em;opacity:.75;letter-spacing:.08em;text-transform:uppercase">' + esc(opps[oi].name) + ' ' + esc(G('says')) + '</small>' + esc(row.prompt) + '</div><div class="qa">' +
    order.map((c, i) => '<span data-i="' + i + '" style="cursor:pointer' + (c.tried ? ';opacity:.45' : '') + '" class="' + (mark && c.o.ok ? 'ok' : c.tried ? 'no' : i === sel && phase === 'fly' ? 'cur' : '') + '">' + esc(c.o.label) + '</span>').join('') + '</div>';
  qp.hidden = run.state !== 'play';
  // narrow screens: the panel would cover the figures, so it moves below the stage
  const st = $('stage'), narrow = st.clientWidth < 560;
  if (narrow !== (qp.parentNode !== st)) { if (narrow) { st.insertAdjacentElement('afterend', qp); qp.style.cssText = 'pointer-events:auto;position:static;margin-top:10px'; } else { st.appendChild(qp); qp.style.cssText = 'pointer-events:auto'; } }
}
function move(d) { for (let n = 0; n < 3; n++) { sel = (sel + d + 3) % 3; if (!order[sel].tried) break; } showQ(); }
function answer(i) {
  const c = order[i]; if (!c || c.tried || phase !== 'fly') return;
  sel = i; anim.throwT = 0;
  anim.surge = 1; noise(.25, .14, 3200);
  if (c.o.ok) { phase = 'back'; sfx.shoot(); beep(300, .25, 'sawtooth', .06, 1200); showQ(true); }
  else { phase = 'slam'; pending = c; beep(500, .3, 'sawtooth', .06, 90); showQ(); }
}
const boom = (p, role, big) => { S.burst(p, role, big ? 140 : 80, { speed: big ? 6 : 4.5 }); S.burst(p, 'bullet', big ? 60 : 30, { speed: big ? 8 : 6, size: 0.07 }); S.ring(p, role, big ? 3.2 : 2); if (big) S.ring(p, 'bullet', 4.5); };

function hitFoe() {
  const pts = award(100), p = new THREE.Vector3(X_FOE - 0.2, HB, 0), last = qi + 1 >= opps[oi].rows.length; anim.stag = 1; anim.camT = 1; anim.camSide = 1; freeze = last ? 0.14 : 0.06;
  boom(p, 'good', last); S.shake(last ? 0.6 : 0.3); S.flash('good'); sfx.boom();
  if (run.streak >= 3) S.popup(G('combo') + ' ×' + run.streak, new THREE.Vector3(0, HB + 1.1, 0), 'hot');
  S.popup('+' + pts, p.clone().setY(p.y + 0.5), run.streak > 2 ? 'hot' : 'good');
  setTimeout(() => S.popup(G('ouch')[Math.floor(Math.random() * G('ouch').length)], new THREE.Vector3(X_FOE, POD + 2.0, 0), 'bad'), 250);
  setMsg('good', G('right') + row.options.find(o => o.ok).why);
  qi++; hudLine();
  if (qi >= opps[oi].rows.length) { phase = 'ko'; anim.ko = 0.001; banner('K.O.!'); const nm = opps[oi].name; wait0 = { t: 0.5, fn: () => setMsg('good', G('ko')(nm)) }; sfx.boom(); wait = { t: 1.6, fn: () => { oi++; if (oi >= opps.length) { run.score += run.lives * 100; hud(); endRun(true, G('winSub')); } else loadOpp(); } }; }
  else { phase = 'pause'; wait = { t: 0.9, fn: nextClaim }; }
}
function hitMe(c) {
  const right = row.options.find(o => o.ok), p = new THREE.Vector3(X_ME + 0.2, HB, 0); anim.hurt = 1; anim.camT = 1; anim.camSide = -1; freeze = 0.06;
  if (c) { c.tried = true; penalize(row.prompt + ' → ' + c.o.label, c.o.why); setMsg('bad', G('wrong') + c.o.label + ': ' + c.o.why); }
  else { penalize(row.prompt, G('late') + right.label + '. ' + right.why); setMsg('bad', G('late') + right.label + '. ' + right.why); }
  boom(p, 'bad'); S.shake(0.4); S.flash('bad'); sfx.boom(); S.popup(G('life'), p.clone().setY(p.y + 0.6), 'bad');
  S.popup(G('taunt')[Math.floor(Math.random() * G('taunt').length)], new THREE.Vector3(X_FOE, POD + 2.0, 0), 'hot');
  showQ(); phase = 'pause';
  if (run.lives <= 0) wait = { t: 1.0, fn: () => endRun(false, G('loseSub')(opps[oi].name)) };
  else wait = { t: 1.4, fn: throwOrb };
}

function resetBoard() { opps = (D().rounds || []).filter(r => r.rows && r.rows.length).map((r, i) => ({ name: r.name || G('opp') + ' ' + (i + 1), rows: r.rows })); oi = 0; wait = wait0 = null; loadOpp(); wait = null; anim.enter = 0; if (qp) qp.hidden = true; }
function startGame() { resetRun(); run.state = 'play'; oi = 0; loadOpp(); }

function update(dt) {
  if (freeze > 0) { freeze -= dt; return; }                      // hit-stop: the world holds for a moment on every impact
  if (wait0) { wait0.t -= dt; if (wait0.t <= 0) { const f = wait0.fn; wait0 = null; f(); } }
  if (wait) { wait.t -= dt; if (wait.t <= 0) { const f = wait.fn; wait = null; f(); } }
  if (phase === 'fly') {
    if (took('left')) move(-1); if (took('right')) move(1);
    if (took('up') || took('fire')) answer(sel);
    if (phase === 'fly') { orb.u += dt * speedF() / orb.T; if (orb.u >= 1) { anim.surge = 1; hitMe(null); }
      tick -= dt; if (tick <= 0) { tick = lerp(0.45, 0.1, orb.u); beep(180 + orb.u * 500, .04, 'square', .025); } }
  } else if (phase === 'back') { orb.u -= dt * 4.5; if (orb.u <= -0.36) hitFoe(); }
  else if (phase === 'slam') { orb.u += dt * 4.5; if (orb.u >= 1) hitMe(pending); }
}

const _c = new THREE.Color(), _p = new THREE.Vector3();
function setBeam(m, x0, x1, r) { m.position.set((x0 + x1) / 2, HB, 0); m.scale.set(Math.max(0.01, Math.abs(x1 - x0)), r, r); }
function draw(dt) {
  if (!me) return;
  const t = performance.now() / 1000, a = anim, mu = me.userData, fu = foe.userData, live = freeze > 0 ? 0 : dt;
  a.throwT = Math.max(0, a.throwT - live * 2.2); a.stag = Math.max(0, a.stag - live * 1.5); a.hurt = Math.max(0, a.hurt - live * 1.15); a.enter = Math.max(0, a.enter - live * 1.6);
  a.camT = Math.max(0, a.camT - dt * 2.4); a.cam = damp(a.cam, a.camT, 14, dt || 0.016); a.surge = Math.max(0, a.surge - live * 2.5);      // the camera eases into the punch instead of jumping
  if (a.ko) a.ko = Math.min(1, a.ko + live * (a.ko < 0.12 ? 0.35 : 1.3));                 // short slow motion, then the opponent is gone
  const fight = phase === 'fly' || phase === 'back' || phase === 'slam', u = orb ? orb.u : 0, strain = fight ? clamp(u, 0, 1) : 0;
  a.fight = damp(a.fight, fight ? 1 : 0, 9, dt || 0.016); a.grow = fight ? Math.min(1, a.grow + live * 3.5) : 0;      // poses blend in and out, the beams grow out of the hands
  const F = a.fight, idle = Math.sin(t * 2.2) * 0.1;
  // camera: leans towards the side under pressure, punches in on every impact
  const cs = a.cam * a.cam; const side = a.camSide > 0 ? 0.5 : -0.2; S.camHome.set(side * cs - strain * 0.25 * F, 2.0 - cs * 0.12, 8.6 - cs * (a.camSide > 0 ? 0.9 : 0.4)); S.camLook.set(side * cs - strain * 0.18 * F, 1.75 - cs * 0.1, 0);
  // me: braces against the beam, is thrown on the back by a hit, gets up again
  const fall = Math.sin(Math.PI * Math.min(1, a.hurt * 1.15)), jit = Math.sin(t * 19) * 0.004 * F * strain;      // only a slight tremble close to the end
  me.position.set(X_ME - fall * 0.3 + jit, POD + Math.abs(Math.sin(t * 2.2)) * 0.02 + fall * 0.12, 0);
  me.rotation.y = 0.95 + 0.4 * F; me.rotation.z = fall * 1.25 + F * strain * 0.16;
  mu.arms[0].rotation.x = mu.arms[1].rotation.x = lerp(fall ? -2.6 * fall : idle, -1.5, F);
  mu.head.rotation.y = Math.sin(t * 0.7) * 0.15 * (1 - F); mu.inner.scale.set(1, 1 - F * strain * 0.06, 1);
  mu.legs[0].rotation.x = 0.5 * F; mu.legs[1].rotation.x = -0.4 * F;
  // opponent: drops in from above, braces, is blown back by a good reply, flies off when beaten
  const e = a.enter * a.enter, k = a.ko, back = Math.sin(Math.PI * Math.min(1, a.stag));
  if (!a.landed && a.enter <= 0) { a.landed = true; if (run.state === 'play') { _p.set(X_FOE, POD + 0.05, 0); S.ring(_p, 'info', 2.2); S.burst(_p, 'info', 50, { speed: 3 }); S.shake(0.25); noise(.2, .14, 900); } }
  foe.position.set(X_FOE + back * 0.45 + k * 5.5 - jit, POD + e * 7 + Math.abs(Math.sin(t * 2.2 + 1)) * 0.02 + back * 0.15 + Math.sin(Math.PI * Math.min(1, k * 1.2)) * 3.2 + k * 2.5, 0);
  foe.rotation.y = -0.95 - 0.4 * F; foe.rotation.z = -back * 0.7 - k * 16 - F * (1 - strain) * 0.08; foe.visible = k < 1;
  fu.arms[0].rotation.x = fu.arms[1].rotation.x = k ? -2.8 : lerp(back ? -2.4 * back : idle, -1.5, F);
  fu.head.rotation.y = a.stag ? a.stag * 7 : Math.sin(t * 0.9 + 2) * 0.2 * (1 - F);
  fu.legs[0].rotation.x = 0.5 * F; fu.legs[1].rotation.x = -0.4 * F;
  for (const h of hats) h.position.y = 0.21 + back * 0.3;                                    // the hat hops on every hit
  if (k > 0 && k < 1 && dt) for (let i = 0; i < 3; i++) S.particles.emit(_p.copy(foe.position).setY(foe.position.y + 0.6), _c.copy(S.col(S.C[i ? 'bullet' : 'good'])), { speed: 1.5, life: 0.7, size: 0.12, grav: -2 });
  // the two beams and the clash core
  beamMe.visible = beamFoe.visible = core.visible = fight;
  if (fight) {
    const cx = clashX(u), win = phase === 'back', lose = phase === 'slam', hot = run.streak >= 3, g = a.grow * a.grow * (3 - 2 * a.grow), pulse = 1 + 0.08 * Math.sin(t * 11), sg = a.surge * a.surge;
    const xm = X_ME + EM, xf = X_FOE - EM;
    beamMe.material = win ? mats.good : hot ? mats.hot : mats.me;
    setBeam(beamMe, xm, lerp(xm, cx, g), (0.06 + (hot ? 0.02 : 0) + (win ? 0.09 * (1 - sg * 0.4) : 0)) * pulse);
    setBeam(beamFoe, lerp(xf, cx, g), xf, (0.07 + strain * 0.04 + (lose ? 0.09 * (1 - sg * 0.4) : 0)) * (2 - pulse));
    core.visible = g > 0.85; core.position.set(cx, HB, 0); core.scale.setScalar((0.16 + strain * 0.08 + (win || lose ? 0.08 : 0)) * (1 + 0.1 * Math.sin(t * 13)) * Math.min(1, (g - 0.85) / 0.15));
    if (dt && core.visible) for (let i = 0; i < (win || lose ? 5 : 1 + Math.round(strain * 3)); i++) S.particles.emit(core.position, _c.copy(S.col(S.C[i % 2 ? (win ? 'good' : 'bad') : 'bullet'])), { speed: 2 + strain * 2.5, life: 0.35 + Math.random() * 0.3, size: 0.08, grav: -4 });
  }
  if (run.state === 'end' || run.state === 'title') qp.hidden = true;
}
function testState() { return { get phase() { return phase; }, get order() { return order.map(c => ({ ok: c.o.ok, tried: c.tried })); }, get orb() { return orb; }, answer }; }
