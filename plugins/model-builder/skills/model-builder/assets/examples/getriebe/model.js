// Zweistufiges Stirnradgetriebe – Basis example of model-builder (rebuild on slider change, X-ray for hidden parts).
// Build:  node scripts/build.mjs assets/examples/getriebe/model.js
// Model time = angle of the input shaft in degrees. Tooth counts can be changed in the widget; the gears are rebuilt.

// CALC START
// Two-stage spur gearbox. Module m in model units; tooth counts Z = [z1, z2, z3, z4]:
// stage 1: pinion z1 (input shaft) drives wheel z2 (intermediate shaft); stage 2: pinion z3 (intermediate) drives z4 (output).
// Idealised: constant efficiency per mesh (bearings and churning losses ignored), power in kW, speeds in rpm.
const GB = { m:0.05, eta:0.98, nIn:1500, P:3.0, Z:[14, 42, 16, 48] };
const centre = (za, zb) => GB.m * (za + zb) / 2;                   // centre distance a = m (z_a + z_b) / 2
function shafts(Z = GB.Z, P = GB.P, nIn = GB.nIn, eta = GB.eta) {
  const i1 = Z[1] / Z[0], i2 = Z[3] / Z[2], i = i1 * i2;
  const n = [nIn, nIn / i1, nIn / i];
  const Pw = [P, P * eta, P * eta * eta];
  const M = Pw.map((p, k) => p * 1000 / (2 * Math.PI * n[k] / 60));   // torque in Nm
  return { i1, i2, i, n, P:Pw, M };
}
// layout: shafts in a row at height Y, centred around x = 0
function layout(Z = GB.Z) {
  const a1 = centre(Z[0], Z[1]), a2 = centre(Z[2], Z[3]), x1 = -(a1 + a2) / 2;
  return { a1, a2, x:[x1, x1 + a1, x1 + a1 + a2], Y:1.95, ra:Z.map(z => GB.m * z / 2 + GB.m) };
}
// CALC END

const STAGE_Z = [0.2, -0.2];                                       // plane of stage 1 (front) and stage 2 (back)
let T, Z = [...GB.Z], P = GB.P, built = '', hotPart = null, gears = {}, mSteelHot, mGhost;

// spur gear outline: tooth k centred at angle k·p; tooth thickness p/2 on the pitch circle
function gearShape(z) {
  const m = GB.m, rp = m * z / 2, ra = rp + m, rf = rp - 1.25 * m, p = 2 * Math.PI / z, s = new THREE.Shape();
  const pts = [];
  for (let k = 0; k < z; k++) {
    const c = k * p;
    for (const [r, f] of [[rf, -0.32], [rp, -0.25], [ra, -0.15], [ra, 0.15], [rp, 0.25], [rf, 0.32]]) pts.push([r * Math.cos(c + f * p), r * Math.sin(c + f * p)]);
  }
  pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath();
  const hole = (x, y, r) => { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); };
  hole(0, 0, 0.075);
  if (rp > 0.55) for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; hole(0.55 * rp * Math.cos(a), 0.55 * rp * Math.sin(a), 0.17 * rp); }
  return s;
}

// (re)build housing, shafts and gears for the tooth counts Z
function rebuild() {
  const L = layout(Z), M = K.M, { mesh } = K;
  const MAT = [M.steel, M.frame];                                 // stage 1 light, stage 2 darker: the planes stay apart
  for (const n of ['housing', 'g1', 'g2', 'g3', 'g4']) K.clear(n);
  // housing: lower half without front wall and cover (cut faces towards the viewer)
  const left = Math.min(L.x[0] - L.ra[0], L.x[1] - L.ra[1]) - 0.3, right = Math.max(L.x[1] + L.ra[1], L.x[2] + L.ra[3]) + 0.3;
  const W = right - left, cx = (left + right) / 2, H = K.P.housing, cut = [M.body, M.body, M.body, M.body, M.cut, M.body];
  K.edges(mesh(new THREE.BoxGeometry(W, L.Y + 0.55, 0.1), cut, 'housing', [cx, (L.Y + 0.55) / 2, -0.6], H));
  K.edges(mesh(new THREE.BoxGeometry(W, 0.12, 1.2), cut, 'housing', [cx, 0.06, -0.05], H));
  for (const x of [left + 0.05, right - 0.05]) K.edges(mesh(new THREE.BoxGeometry(0.1, L.Y, 1.2), cut, 'housing', [x, L.Y / 2, -0.05], H));
  K.label(H, 'housing', [right + 0.2, 0.5, 0]);
  // shafts with bearing bosses, input and output couplings at the front
  const shaft = (k, grp, front) => {
    const g = new THREE.Group(); g.position.set(L.x[k], L.Y, 0); K.P[grp].add(g);
    const len = front + 0.6;
    mesh(K.cylZ(0.07, len), M.dark, grp, [0, 0, (front - 0.6) / 2], g);
    mesh(K.cylZ(0.16, 0.12), M.body, 'housing', [L.x[k], L.Y, -0.5], H);              // bearing boss on the back wall
    if (front > 0.6) {                                                                 // coupling with a key so the turn is visible
      mesh(K.cylZ(0.2, 0.14), M.frame, grp, [0, 0, front - 0.07], g);
      mesh(new THREE.BoxGeometry(0.06, 0.16, 0.05), M.dark, grp, [0, 0.12, front + 0.01], g);
    }
    return g;
  };
  const sh = [shaft(0, 'g1', 1.05), shaft(1, 'g2', 0.42), shaft(2, 'g4', 1.05)];
  // gears: pivot groups that turn about z
  const gear = (grp, k, zi, plane) => {
    const g = new THREE.Group(); g.position.set(L.x[k], L.Y, STAGE_Z[plane]); K.P[grp].add(g);
    const body = mesh(K.ext(gearShape(Z[zi]), 0.2, 0.008), MAT[plane], grp, [0, 0, 0], g);
    K.edges(body, 0.18);
    const sub = ['₁', '₂', '₃', '₄'][zi];
    K.tag(K.P[grp], `z${sub} = ${Z[zi]}`, [L.x[k], L.Y + L.ra[zi] + 0.14, STAGE_Z[plane] + 0.1]);
    return { g, body };
  };
  gears = { g1:gear('g1', 0, 0, 0), g2:gear('g2', 1, 1, 0), g3:gear('g3', 1, 2, 1), g4:gear('g4', 2, 3, 1), shafts:sh };
  built = Z.join(',');
}

const MODEL = {
  look:'basis',
  stage:{ home:{ pos:[1.6, 3.6, 7.8], target:[0, 1.6, 0] }, far:{ pos:[5.5, 5.0, 10.5], target:[0, 1.8, 1.0] },
          ground:0, height:460, dist:[2, 20], maxPolar:Math.PI * 0.49, keyPos:[3, 9, 7],
          shadow:{ left:-4, right:4, top:5, bottom:-3, near:1, far:30 } },
  i18n:{
    de:{ title:'Das <span>Stirnrad</span>getriebe', sub:'Zwei Stufen, eine Übersetzung',
      speed:'Zeitlupe', rpmUnit:'U/min an', kW:'kW', ratio:'Übersetzung i', nOut:'Drehzahl Abtrieb', mOut:'Drehmoment Abtrieb',
      pOut:'Leistung Abtrieb', speedCard:'Drehzahl in U/min', torqueCard:'Drehmoment in Nm', rpm:'U/min', Nm:'Nm', power:'Motorleistung',
      shaft:['Antrieb', 'Zwischen', 'Abtrieb'], teeth:'Zähne', on:'Welle',
      lowerTpl:{ g02:'Übersetzung i₁ = z₂ / z₁ = {z2} / {z1} = {i1}', g03:'i = i₁ · i₂ = {i1} · {i2} = {i}',
                 g04:'M_ab = M_an · i · η² = {M0} Nm · {i} · {eta}² ≈ {M2} Nm' },
      say:{ g01_aufbau:'Ein zweistufiges Stirnradgetriebe: Es macht aus einer schnellen Motordrehzahl eine langsame Drehung mit viel Kraft.',
            g02_stufe1:'Erste Stufe: Das Ritzel mit vierzehn Zähnen treibt ein Rad mit zweiundvierzig Zähnen. Das Rad dreht sich dreimal langsamer, die Übersetzung ist drei.',
            g03_stufe2:'Die zweite Stufe teilt die Drehzahl noch einmal durch drei. Zusammen ergibt das neun: Aus tausendfünfhundert Umdrehungen pro Minute werden rund hundertsiebenundsechzig.',
            g04_drehmoment:'Die Leistung bleibt fast gleich. Was an Drehzahl verloren geht, gewinnt das Getriebe an Drehmoment: Aus neunzehn Newtonmetern werden rund hundertfünfundsechzig.' },
      parts:{ g1:['Ritzel 1 (Antrieb)', 'Sitzt auf der Motorwelle und treibt Rad 2.'], g2:['Rad 2', 'Wird von Ritzel 1 getrieben; sitzt mit Ritzel 3 auf der Zwischenwelle.'],
              g3:['Ritzel 3', 'Dreht mit Rad 2 und treibt Rad 4.'], g4:['Rad 4 (Abtrieb)', 'Sitzt auf der Abtriebswelle: langsam, aber mit dem größten Drehmoment.'],
              housing:['Gehäuse (Unterteil)', 'Trägt die Lager der drei Wellen; Deckel und Vorderwand sind abgenommen.'] } },
    en:{ title:'The <span>spur gear</span> box', sub:'Two stages, one ratio',
      speed:'Slow motion', rpmUnit:'rpm in', kW:'kW', ratio:'Ratio i', nOut:'Output speed', mOut:'Output torque',
      pOut:'Output power', speedCard:'Speed in rpm', torqueCard:'Torque in Nm', rpm:'rpm', Nm:'Nm', power:'Motor power',
      shaft:['Input', 'Inter.', 'Output'], teeth:'teeth', on:'Shaft',
      lowerTpl:{ g02:'Ratio i₁ = z₂ / z₁ = {z2} / {z1} = {i1}', g03:'i = i₁ · i₂ = {i1} · {i2} = {i}',
                 g04:'T_out = T_in · i · η² = {M0} Nm · {i} · {eta}² ≈ {M2} Nm' },
      say:{ g01_aufbau:'A two-stage spur gearbox turns a fast motor speed into a slow rotation with plenty of force.',
            g02_stufe1:'First stage: a pinion with fourteen teeth drives a wheel with forty-two. The wheel turns three times more slowly; the ratio is three.',
            g03_stufe2:'The second stage divides the speed by three again. Together that makes nine: fifteen hundred revolutions per minute become about one hundred and sixty-seven.',
            g04_drehmoment:'The power stays almost the same. What the gearbox loses in speed, it gains in torque: nineteen newton metres become about one hundred and sixty-five.' },
      parts:{ g1:['Pinion 1 (input)', 'Sits on the motor shaft and drives wheel 2.'], g2:['Wheel 2', 'Driven by pinion 1; shares the intermediate shaft with pinion 3.'],
              g3:['Pinion 3', 'Turns with wheel 2 and drives wheel 4.'], g4:['Wheel 4 (output)', 'Sits on the output shaft: slow, but with the largest torque.'],
              housing:['Housing (lower half)', 'Carries the bearings of the three shafts; cover and front wall removed.'] } },
  },

  // ---------- widget ----------
  speed:{ min:2, max:60, value:20, step:1, unit:'rpmUnit', rate:rpm => rpm * 6 },
  params:[
    ...[0, 1, 2, 3].map(k => ({ label:`z${['₁', '₂', '₃', '₄'][k]}`, min:k % 2 ? 20 : 10, max:k % 2 ? 60 : 24, step:1, dec:0, unit:'',
      get:() => Z[k], set:v => { Z[k] = v; } })),
    { label:'power', min:0.5, max:7.5, step:0.5, dec:1, unit:'kW', get:() => P, set:v => { P = v; } },
  ],
  reset() { Z = [...GB.Z]; P = GB.P; hotPart = null; },
  onPick(part) { hotPart = part.startsWith('g') ? part : null; },
  hud:() => { const s = shafts(Z, P);
    return `<div class="row">${T.ratio}<b>${K.nf(s.i, 2)}</b></div><div class="row">${T.nOut}<b>${K.nf(s.n[2], 1)} ${T.rpm}</b></div>` +
           `<div class="row hot">${T.mOut}<b>${K.nf(s.M[2], 1)} ${T.Nm}</b></div><div class="row">${T.pOut}<b>${K.nf(s.P[2], 2)} ${T.kW}</b></div>`; },
  info(part) {
    if (!part.startsWith('g')) return null;
    const k = +part[1] - 1, sh = [0, 1, 1, 2][k], s = shafts(Z, P), [name, desc] = T.parts[part];
    return `<h4>${name}</h4>${desc}<div>${Z[k]} ${T.teeth}</div><div>${T.on} ${T.shaft[sh]}<b>${K.nf(s.n[sh], 1)} ${T.rpm}</b></div>` +
           `<div>&nbsp;<b>${K.nf(s.M[sh], 1)} ${T.Nm}</b></div>`;
  },
  cards:[
    { title:'speedCard', draw:(cv, t, big) => { const s = shafts(Z, P);
      K.chart(cv, { bars:s.n.map((v, k) => ({ label:T.shaft[k], value:v, text:K.nf(v), hot:false })) }, big); } },
    { title:'torqueCard', draw:(cv, t, big) => { const s = shafts(Z, P);
      K.chart(cv, { bars:s.M.map((v, k) => ({ label:T.shaft[k], value:v, text:K.nf(v), hot:k === 2 })) }, big); } },
  ],
  panel:(t, shot) => { const s = shafts(Z, P);
    if (shot === 'g02_stufe1') return `${T.ratio}₁<b class="hot">${K.nf(s.i1)}</b>${T.on} 2<b>${K.nf(s.n[1])} ${T.rpm}</b>`;
    if (shot === 'g03_stufe2') return `${T.ratio}<b class="hot">${K.nf(s.i)}</b>${T.nOut}<b>${K.nf(s.n[2])} ${T.rpm}</b>`;
    return `${T.mOut}<b class="hot">${K.nf(s.M[2])} ${T.Nm}</b>${T.pOut}<b>${K.nf(s.P[2], 1)} ${T.kW}</b>`; },

  // ---------- parts ----------
  build(K) {
    T = K.T; mSteelHot = K.hot(K.M.steel);
    mGhost = K.M.steel.clone(); Object.assign(mGhost, { transparent:true, opacity:0.18, depthWrite:false });   // stage 1 seen through
    K.group('housing'); K.group('g1', [0, 0.3, 2.3]); K.group('g2', [0, 0, 1.7]); K.group('g3', [0, 0, 1.1]); K.group('g4', [0, -0.1, 0.5]);
    // captions from the CALC block, so they always match the numbers
    const s = shafts(), f = (v, d = 0) => K.nf(v, d), vals = { z1:GB.Z[0], z2:GB.Z[1], i1:f(s.i1), i2:f(s.i2), i:f(s.i), M0:f(s.M[0], 1), M2:f(s.M[2]), eta:f(GB.eta, 2) };
    T.lower = Object.fromEntries(Object.entries(T.lowerTpl).map(([k, v]) => [MODEL.shots.find(q => q.name.startsWith(k)).name, v.replace(/\{(\w+)\}/g, (_, n) => vals[n])]));
    rebuild();
  },

  // ---------- pose: every gear angle follows from the input angle ----------
  pose(th, e, ctx) {
    if (ctx.film && built !== GB.Z.join(',')) { Z = [...GB.Z]; P = GB.P; }
    if (built !== Z.join(',')) rebuild();
    for (const n of ['housing', 'g1', 'g2', 'g3', 'g4']) K.P[n].position.copy(K.off(n, e));
    // mesh condition on the line of centres (along +x): wheel b has a tooth gap where pinion a has a tooth
    const r1 = -K.rad(th), r2 = -r1 * Z[0] / Z[1] + Math.PI + Math.PI / Z[1], r3 = r2, r4 = -r3 * Z[2] / Z[3] + Math.PI + Math.PI / Z[3];
    gears.g1.g.rotation.z = r1; gears.g2.g.rotation.z = r2; gears.g3.g.rotation.z = r3; gears.g4.g.rotation.z = r4;
    gears.shafts[0].rotation.z = r1; gears.shafts[1].rotation.z = r2; gears.shafts[2].rotation.z = r4;
    const hot = ctx.film ? { g02_stufe1:'g2', g03_stufe2:'g4', g04_drehmoment:'g4' }[ctx.shot] : hotPart;
    // stage 2 sits behind wheel 2: while it is the topic, stage 1 turns translucent
    const ghost = (hot === 'g3' || hot === 'g4') && !(ctx.film && ctx.shot === 'g04_drehmoment');
    for (const [n, base] of [['g1', K.M.steel], ['g2', K.M.steel], ['g3', K.M.frame], ['g4', K.M.frame]])
      gears[n].body.material = n === hot && e < 0.05 ? mSteelHot : ghost && (n === 'g1' || n === 'g2') ? mGhost : base;
  },

  // ---------- film ----------
  film:{ clock:g => g * 90, chart:1 },                              // input turns at 15 rpm on screen
  shots:(() => { const L = layout(), xm1 = (L.x[0] + L.x[1]) / 2, xm2 = (L.x[1] + L.x[2]) / 2, Y = L.Y;
    const home = { pos:[1.6, 3.6, 7.8], target:[0, 1.6, 0] };
    const s1 = { pos:[xm1 + 0.7, Y + 1.4, 6.2], target:[xm1 + 0.15, Y - 0.15, 0.2] }, s2 = { pos:[xm2 + 0.5, Y + 1.3, 6.4], target:[xm2, Y - 0.2, -0.2] };
    const end = { pos:[2.6, 3.4, 8.2], target:[1.0, 1.5, 0] };
    const move = (a, b, k) => ({ pos:K.lv(a.pos, b.pos, k), target:K.lv(a.target, b.target, k) });
    return [
      { name:'g01_aufbau', title:true, settle:1, ex:u => 1 - K.ease(K.smooth(0.1, 0.75, u)),
        cam:u => move({ pos:[-1.4, 4.8, 13.0], target:[-2.9, 2.5, 0.6] }, home, K.ease(K.win(u, 0.7, 1))) },
      { name:'g02_stufe1', lower:true, panel:true, cam:u => move(home, s1, K.ease(K.win(u, 0, 0.6))) },
      { name:'g03_stufe2', lower:true, panel:true, cam:u => move(s1, s2, K.ease(K.win(u, 0, 0.6))) },
      { name:'g04_drehmoment', lower:true, panel:true, chart:true, settle:0.6, cam:u => move(s2, end, K.ease(K.win(u, 0, 0.6))) },
    ]; })(),
};
