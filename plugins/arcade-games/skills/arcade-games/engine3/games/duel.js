/* Duel v3: debate duel. An opponent at the other lectern throws a claim; pick the right reply before it lands.
   DATA[lang] = { title, subtitle, keys, rounds: [{ name (the opponent), rows: [{ prompt (the claim), options: [{label, ok, why}, ...] (>= 3, exactly one ok) }] }] }
   Same contract as hopper and jump, so one data file builds all three. Labels <= ~40 characters, prompt <= ~130.
   The game works in world coordinates (side view), not on the 2D board. The figures are the shared robot (S.makeBot). */
const GT = {
  en: { rules: '<ul class="rules"><li>Your opponent throws a <b>claim</b> at you. Reply with the right answer before it lands.</li><li>Choose with ← →, reply with ↑ (or tap an answer).</li><li>A good reply flies back and shakes the opponent. A wrong reply or no reply costs a life and shows the rule.</li><li>3 lives for all opponents. An opponent gives up when all claims are answered.</li></ul>',
        opp:'OPPONENT', start: n => n + ' steps up. Choose your reply before the claim lands.', right:'Right! ', wrong:'Wrong reply. ', late:'Too slow. Right would have been: ',
        ko: n => n + ' gives up!', winSub:'Nobody left to argue with. Bonus: 100 per life left.', loseSub: n => 'Talked down by: ' + n, life:'−1 ♥', choose:'choose', reply:'reply', hint:'before the claim lands',
        ouch:['“Er …”', '“Touché.”', '“I need to look that up.”', '“Fair point.”', '“Hm.”'], taunt:['“Ha!”', '“Weak.”', '“Next!”'], says:'says' },
  de: { rules: '<ul class="rules"><li>Dein Gegenüber wirft dir eine <b>Behauptung</b> zu. Antworte richtig, bevor sie bei dir einschlägt.</li><li>Mit ← → wählen, mit ↑ kontern (oder die Antwort antippen).</li><li>Ein guter Konter fliegt zurück und bringt das Gegenüber ins Wanken. Ein falscher oder gar keiner kostet ein Leben und zeigt die Regel.</li><li>3 Leben für alle Gegner. Ein Gegner gibt auf, wenn alle Behauptungen gekontert sind.</li></ul>',
        opp:'GEGNER', start: n => n + ' tritt ans Pult. Wähle deinen Konter, bevor die Behauptung einschlägt.', right:'Richtig! ', wrong:'Falscher Konter. ', late:'Zu langsam. Richtig wäre gewesen: ',
        ko: n => n + ' gibt auf!', winSub:'Niemand will mehr widersprechen. Bonus: 100 pro übriges Leben.', loseSub: n => 'Niedergeredet von: ' + n, life:'−1 ♥', choose:'wählen', reply:'kontern', hint:'bevor die Behauptung einschlägt',
        ouch:['„Äh …“', '„Touché.“', '„Das muss ich nachlesen.“', '„Punkt für dich.“', '„Hm.“'], taunt:['„Ha!“', '„Schwach.“', '„Weiter!“'], says:'sagt' },
};
const X_ME = -2.25, X_FOE = 2.25, POD = 0.34, SC = 1.15;
const FOE_COL = ['#7a4dff', '#12b5a6', '#e0468a', '#3d7bff', '#c9a227'];
let opps, oi, qi, row, order, sel, orb, phase, wait, wait0, pending;
let me, foe, foeBody, hats, orbM, orbGood, orbBad, qp;
const anim = { throwT: 0, stag: 0, ko: 0, enter: 0, hurt: 0 };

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
  orbBad = S.glow('bad'); orbGood = S.glow('good');
  orbM = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), orbBad); orbM.visible = false; S.scene.add(orbM);
  qp = qPanel(); qp.style.pointerEvents = 'auto';
  qp.addEventListener('click', e => { const s = e.target.closest('[data-i]'); if (s && phase === 'fly' && run.state === 'play') answer(+s.dataset.i); });
  resetBoard();
}

function loadOpp() {
  const o = opps[oi]; qi = 0;
  foeBody.material.color.set(FOE_COL[oi % FOE_COL.length]); hats.forEach((h, i) => h.visible = i === oi % hats.length);
  Object.assign(anim, { stag: 0, ko: 0, enter: 1, hurt: 0, throwT: 0 });
  if (run.state === 'play') { setMsg('info', G('start')(o.name)); banner(o.name.length <= 18 ? o.name : G('opp') + ' ' + (oi + 1)); }
  phase = 'pause'; wait = { t: 1.0, fn: nextClaim }; orbM.visible = false; qp.hidden = true; hudLine();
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
  orb = { u: 0, T: 9 + len * 0.055 }; orbM.material = orbBad; orbM.visible = true; phase = 'fly'; anim.throwT = 1; beep(300, .12, 'triangle', .04, 520);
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
  if (c.o.ok) { phase = 'back'; orbM.material = orbGood; me.userData.swing = 1; sfx.shoot(); showQ(true); }
  else { phase = 'slam'; pending = c; showQ(); }
}
const orbPos = (u, v = new THREE.Vector3()) => v.set(lerp(X_FOE - 0.6, X_ME + 0.5, u), POD + 1.05 + Math.sin(Math.PI * u) * 0.75, 0.15);

function hitFoe() {
  const pts = award(100), p = orbPos(0); orbM.visible = false; anim.stag = 1;
  S.burst(p, 'good', 60, { speed: 3.5 }); S.shake(0.35); S.flash('good'); noise(.25, .12, 2600);
  S.popup('+' + pts, p.clone().setY(p.y + 0.5), run.streak > 2 ? 'hot' : 'good');
  setTimeout(() => S.popup(G('ouch')[Math.floor(Math.random() * G('ouch').length)], new THREE.Vector3(X_FOE, POD + 2.0, 0), 'bad'), 250);
  setMsg('good', G('right') + row.options.find(o => o.ok).why);
  qi++; hudLine();
  if (qi >= opps[oi].rows.length) { phase = 'ko'; anim.ko = 0.001; banner('K.O.!'); const nm = opps[oi].name; wait0 = { t: 0.5, fn: () => setMsg('good', G('ko')(nm)) }; sfx.boom(); wait = { t: 1.6, fn: () => { oi++; if (oi >= opps.length) { run.score += run.lives * 100; hud(); endRun(true, G('winSub')); } else loadOpp(); } }; }
  else { phase = 'pause'; wait = { t: 0.9, fn: nextClaim }; }
}
function hitMe(c) {
  const right = row.options.find(o => o.ok), p = orbPos(1); orbM.visible = false; anim.hurt = 1;
  if (c) { c.tried = true; penalize(row.prompt + ' → ' + c.o.label, c.o.why); setMsg('bad', G('wrong') + c.o.label + ': ' + c.o.why); }
  else { penalize(row.prompt, G('late') + right.label + '. ' + right.why); setMsg('bad', G('late') + right.label + '. ' + right.why); }
  S.burst(p, 'bad', 60, { speed: 3.5 }); S.shake(0.55); S.flash('bad'); S.popup(G('life'), p.clone().setY(p.y + 0.6), 'bad');
  S.popup(G('taunt')[Math.floor(Math.random() * G('taunt').length)], new THREE.Vector3(X_FOE, POD + 2.0, 0), 'hot');
  showQ(); phase = 'pause';
  if (run.lives <= 0) wait = { t: 1.0, fn: () => endRun(false, G('loseSub')(opps[oi].name)) };
  else wait = { t: 1.1, fn: throwOrb };
}

function resetBoard() { opps = (D().rounds || []).filter(r => r.rows && r.rows.length).map((r, i) => ({ name: r.name || G('opp') + ' ' + (i + 1), rows: r.rows })); oi = 0; wait = wait0 = null; loadOpp(); wait = null; anim.enter = 0; if (qp) qp.hidden = true; }
function startGame() { resetRun(); run.state = 'play'; oi = 0; loadOpp(); }

function update(dt) {
  if (wait0) { wait0.t -= dt; if (wait0.t <= 0) { const f = wait0.fn; wait0 = null; f(); } }
  if (wait) { wait.t -= dt; if (wait.t <= 0) { const f = wait.fn; wait = null; f(); } }
  if (phase === 'fly') {
    if (took('left')) move(-1); if (took('right')) move(1);
    if (took('up') || took('fire')) answer(sel);
    if (phase === 'fly') { orb.u += dt * speedF() / orb.T; if (orb.u >= 1) hitMe(null); }
  } else if (phase === 'back') { orb.u -= dt * 3.4; if (orb.u <= 0) hitFoe(); }
  else if (phase === 'slam') { orb.u += dt * 3.4; if (orb.u >= 1) hitMe(pending); }
}

const _c = new THREE.Color();
function draw(dt) {
  if (!me) return;
  const t = performance.now() / 1000, a = anim, mu = me.userData, fu = foe.userData;
  a.throwT = Math.max(0, a.throwT - dt * 2.2); a.stag = Math.max(0, a.stag - dt * 1.6); a.hurt = Math.max(0, a.hurt - dt * 1.8); a.enter = Math.max(0, a.enter - dt * 1.5);
  mu.swing = Math.max(0, (mu.swing || 0) - dt * 3);
  if (a.ko) a.ko = Math.min(1, a.ko + dt * 0.9);
  // me: idle bob, swing arm on a reply, lean back when hit
  me.position.y = POD + Math.abs(Math.sin(t * 2.2)) * 0.02; me.rotation.z = a.hurt * 0.3 * Math.sin(a.hurt * 9);
  mu.arms[1].rotation.x = -2.6 * Math.sin(Math.PI * Math.min(1, mu.swing)); mu.arms[0].rotation.x = Math.sin(t * 2.2) * 0.1; mu.head.rotation.y = Math.sin(t * 0.7) * 0.15;
  mu.inner.scale.set(1, 1 - a.hurt * 0.12, 1);
  // opponent: slides in, throws, staggers, tumbles off the podium when beaten
  const e = a.enter * a.enter, k = a.ko;
  foe.position.set(X_FOE + e * 4 + k * 1.6, POD + Math.abs(Math.sin(t * 2.2 + 1)) * 0.02 + Math.sin(Math.PI * Math.min(1, k * 1.6)) * 0.7 - k * k * (POD + 0.2), 0);
  foe.rotation.y = -0.95; foe.rotation.z = -a.stag * 0.35 * Math.abs(Math.sin(a.stag * 7)) - k * 4.2; foe.visible = k < 1;
  fu.arms[0].rotation.x = -2.4 * Math.sin(Math.PI * a.throwT); fu.arms[1].rotation.x = k ? -2.8 : Math.sin(t * 2.2) * 0.1; fu.arms[0].rotation.z = k ? 0.6 : 0;
  fu.head.rotation.y = a.stag ? a.stag * 6 : Math.sin(t * 0.9 + 2) * 0.2;
  // the claim in flight
  if (orbM.visible && orb) {
    orbPos(clamp(orb.u, 0, 1), orbM.position); const urgent = phase === 'fly' && orb.u > 0.7;
    orbM.scale.setScalar(1 + (urgent ? 0.25 * Math.sin(t * 16) : 0.08 * Math.sin(t * 6)));
    if (dt && Math.random() < 0.6) S.particles.emit(orbM.position, _c.copy(S.col(S.C[phase === 'back' ? 'good' : 'bad'])), { speed: 0.5, life: 0.5, size: 0.09, grav: -0.5 });
  }
  if (run.state === 'end' || run.state === 'title') qp.hidden = true;
}
function testState() { return { get phase() { return phase; }, get order() { return order.map(c => ({ ok: c.o.ok, tried: c.tried })); }, get orb() { return orb; }, answer }; }
