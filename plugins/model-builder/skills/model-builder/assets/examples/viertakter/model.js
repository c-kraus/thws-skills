// Viertaktmotor (Einzylinder, Ottoprinzip) – Kino example of model-builder.
// Build:  node scripts/build.mjs assets/examples/viertakter/model.js --glb <workshop>/motor_static.glb
// Model time = crank angle θ in degrees; θ = 0 is gas-exchange TDC at the start of intake, one cycle = 720°.

// CALC START
const ENG = {
  r:0.43, l:1.45, bore:0.43, pinOff:0.30, clear:0.12, lift:0.11,
  intake:{ open:-15, close:215 }, exhaust:{ open:505, close:735 },
  ignite:345, burn:40, n:1.3, pIn:0.9, pEx:1.1, rise:3.4,
};
const rad = d => d * Math.PI / 180;
const wrap720 = a => ((a % 720) + 720) % 720;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function crankPin(theta) { const t = rad(theta); return { x:ENG.r * Math.sin(t), y:ENG.r * Math.cos(t) }; }
function pistonPinY(theta) { const t = rad(theta), s = ENG.r * Math.sin(t); return ENG.r * Math.cos(t) + Math.sqrt(ENG.l * ENG.l - s * s); }
const CROWN = theta => pistonPinY(theta) + ENG.pinOff;
const HEAD_Y = ENG.r + ENG.l + ENG.pinOff + ENG.clear;
const gasHeight = theta => HEAD_Y - CROWN(theta);
const volRel = theta => gasHeight(theta) / ENG.clear;
const CR = (2 * ENG.r + ENG.clear) / ENG.clear;
function valveLift(theta, v) {
  const a = wrap720(theta - v.open), dur = wrap720(v.close - v.open);
  if (a > dur) return 0;
  const s = Math.sin(Math.PI * a / dur); return ENG.lift * s * s;
}
const strokeOf = theta => Math.floor(wrap720(theta) / 180);
const burnFrac = theta => smooth(ENG.ignite, ENG.ignite + ENG.burn, wrap720(theta));
function pressure(theta) {
  const phi = wrap720(theta), V = volRel(theta);
  if (phi < 180) return ENG.pIn + (ENG.pEx - ENG.pIn) * (1 - smooth(0, 20, phi));
  const pc = ENG.pIn * Math.pow(CR / V, ENG.n);
  const p = pc * (1 + (ENG.rise - 1) * burnFrac(phi));
  if (phi < ENG.exhaust.open) return p;
  return p + (ENG.pEx - p) * smooth(ENG.exhaust.open, ENG.exhaust.open + 55, phi);
}
// CALC END

const HEAD_H = 0.55, STEM = 0.85, RB = 0.08, CAM_Y = HEAD_Y + STEM + RB, VX = { intake:-0.24, exhaust:0.24 };
const PV = Array.from({ length:721 }, (_, i) => [volRel(i), pressure(i)]);
const PMAX = Math.ceil(Math.max(...PV.map(q => q[1])) / 10) * 10;
let T, P, pistonBody, mPistHot, mSteelHot, markGroup, gas, gasCloud, gasMat, spark, fireLight, C;
const valves = {}, cams = {};
const PARTS = (() => { const R = K.rng(7); return Array.from({ length:900 }, () => ({ a:R() * Math.PI * 2, rr:Math.sqrt(R()) * 0.38, ry:R(), q:R(), j:R() })); })();

const MODEL = {
  look:'kino',
  stage:{ home:{ pos:[3.2, 2.9, 6.6], target:[0, 1.4, 0] }, far:{ pos:[7.0, 5.2, 10.4], target:[0, 2.7, 0.3] },
          ground:-0.78, shadow:{ left:-4, right:4, top:7, bottom:-3, near:1, far:25 }, dist:[1.2, 16] },
  i18n:{
    de:{ title:'Der <span>Viertakt</span>motor', sub:'Ein Arbeitsspiel in vier Takten',
      step:'Nächster Takt ▸', speed:'Zeitlupe', rpmUnit:'U/min', jump:'Takt wählen', pvTitle:'p-V-Diagramm (idealisiert)',
      stroke:'Takt', of:'von', crank:'Kurbelwinkel', pressure:'Druck im Zylinder', bar:'bar', ca:'° KW', tdc:'OT', bdc:'UT',
      chapters:['Ansaugen', 'Verdichten', 'Arbeiten', 'Ausstoßen'],
      lower:{ s02_ueberblick:'Ein Arbeitsspiel dauert zwei Umdrehungen der Kurbelwelle.',
              s03_ansaugen:'Der Kolben bewegt sich nach unten und saugt Frischgemisch an.',
              s04_verdichten:'Beide Ventile sind zu: Das Gemisch wird verdichtet.',
              s05_zuendung:'Zündung kurz vor OT: Die Flammenfront treibt den Kolben nach unten.',
              s06_ausstossen:'Der Kolben schiebt das Abgas durch das Auslassventil hinaus.',
              s07_kreisprozess:'Im p-V-Diagramm schließt sich der Kreisprozess.' },
      say:{ s01_aufbau:'Ein Einzylinder-Viertaktmotor, in Einzelteile zerlegt: Gehäuse, Zylinder, Kopf, Kolben, Pleuel und Kurbelwelle finden zusammen.',
            s02_ueberblick:'Ein Arbeitsspiel dauert zwei volle Umdrehungen der Kurbelwelle. Die Nockenwellen drehen dabei nur halb so schnell.',
            s03_ansaugen:'Erster Takt, Ansaugen: Der Kolben fährt nach unten, das Einlassventil ist offen, und Frischgemisch strömt in den Zylinder.',
            s04_verdichten:'Zweiter Takt: Beide Ventile sind geschlossen. Der Kolben verdichtet das Gemisch auf etwa ein Achtel seines Volumens.',
            s05_zuendung:'Kurz vor dem oberen Totpunkt zündet die Kerze. Der Druck steigt auf über dreißig bar und treibt den Kolben nach unten.',
            s06_ausstossen:'Vierter Takt: Das Auslassventil öffnet, und der Kolben schiebt das verbrannte Gas hinaus.',
            s07_kreisprozess:'Im p-V-Diagramm schließt sich der Kreisprozess. Die Fläche in der Schleife ist die Arbeit eines Spiels.' },
      parts:{
        piston:['Kolben', 'Nimmt den Gasdruck auf und gibt die Kraft über den Kolbenbolzen an das Pleuel weiter.'],
        rod:['Pleuel', 'Verbindet Kolben und Kurbelwelle und wandelt die Hubbewegung in eine Drehbewegung.'],
        crank:['Kurbelwelle', 'Dreht sich zweimal pro Arbeitsspiel (720° KW) und gibt das Drehmoment ab.'],
        fly:['Schwungrad', 'Speichert Energie aus dem Arbeitstakt und trägt die Kurbelwelle durch die drei anderen Takte.'],
        cams:['Nockenwellen', 'Drehen mit halber Kurbelwellendrehzahl; ihre Nocken drücken die Ventile auf.'],
        intake:['Einlassventil', 'Öffnet beim Ansaugen und lässt Frischgemisch in den Zylinder.'],
        exhaust:['Auslassventil', 'Öffnet kurz vor UT im Arbeitstakt und lässt das Abgas hinaus.'],
        plug:['Zündkerze', 'Zündet das verdichtete Gemisch kurz vor dem oberen Totpunkt.'],
        cylinder:['Zylinder', 'Führt den Kolben; die Kühlrippen geben Wärme an die Luft ab.'],
        head:['Zylinderkopf', 'Schließt den Brennraum ab und trägt Ventile, Nockenwellen und Zündkerze.'],
        case:['Kurbelgehäuse', 'Lagert die Kurbelwelle.'],
        port:['Ansaug- und Abgaskanal', 'Führen Frischgemisch zu und Abgas ab.'] } },
    en:{ title:'The <span>four-stroke</span> engine', sub:'One working cycle in four strokes',
      step:'Next stroke ▸', speed:'Slow motion', rpmUnit:'rpm', jump:'Choose stroke', pvTitle:'p-V diagram (idealised)',
      stroke:'Stroke', of:'of', crank:'Crank angle', pressure:'Cylinder pressure', bar:'bar', ca:'° CA', tdc:'TDC', bdc:'BDC',
      chapters:['Intake', 'Compression', 'Power', 'Exhaust'],
      lower:{ s02_ueberblick:'One working cycle takes two turns of the crankshaft.',
              s03_ansaugen:'The piston moves down and draws in fresh mixture.',
              s04_verdichten:'Both valves are closed: the mixture is compressed.',
              s05_zuendung:'Ignition just before TDC: the flame front drives the piston down.',
              s06_ausstossen:'The piston pushes the exhaust gas out through the exhaust valve.',
              s07_kreisprozess:'In the p-V diagram the cycle closes.' },
      say:{ s01_aufbau:'A single-cylinder four-stroke engine, taken apart: crankcase, cylinder, head, piston, connecting rod and crankshaft come together.',
            s02_ueberblick:'One working cycle takes two full turns of the crankshaft. The camshafts turn at half that speed.',
            s03_ansaugen:'First stroke, intake: the piston moves down, the intake valve is open, and fresh mixture flows into the cylinder.',
            s04_verdichten:'Second stroke: both valves are closed. The piston squeezes the mixture to about one eighth of its volume.',
            s05_zuendung:'Just before top dead centre the plug fires. Pressure rises above thirty bar and drives the piston down.',
            s06_ausstossen:'Fourth stroke: the exhaust valve opens and the piston pushes the burnt gas out.',
            s07_kreisprozess:'In the p-V diagram the cycle closes. The area inside the loop is the work of one cycle.' },
      parts:{
        piston:['Piston', 'Takes the gas pressure and passes the force via the gudgeon pin to the connecting rod.'],
        rod:['Connecting rod', 'Links piston and crankshaft and turns the up-and-down motion into rotation.'],
        crank:['Crankshaft', 'Turns twice per working cycle (720° CA) and delivers the torque.'],
        fly:['Flywheel', 'Stores energy from the power stroke and carries the crankshaft through the other three strokes.'],
        cams:['Camshafts', 'Turn at half crankshaft speed; their lobes push the valves open.'],
        intake:['Intake valve', 'Opens during intake and lets the fresh mixture into the cylinder.'],
        exhaust:['Exhaust valve', 'Opens shortly before BDC on the power stroke and lets the exhaust gas out.'],
        plug:['Spark plug', 'Ignites the compressed mixture shortly before top dead centre.'],
        cylinder:['Cylinder', 'Guides the piston; the fins pass heat to the air.'],
        head:['Cylinder head', 'Closes the combustion chamber and carries valves, camshafts and spark plug.'],
        case:['Crankcase', 'Holds the crankshaft bearings.'],
        port:['Intake and exhaust ports', 'Bring in the fresh mixture and carry off the exhaust gas.'] } },
  },

  // ---------- widget ----------
  speed:{ min:4, max:90, value:15, step:1, unit:'rpmUnit', rate:rpm => rpm * 6 },      // rpm -> degrees per second
  chapters:{ period:720, at:[0, 180, 360, 540] },
  chip:th => strokeOf(th),
  hud:th => `<div class="big">${T.stroke} ${strokeOf(th) + 1} ${T.of} 4 · <span>${T.chapters[strokeOf(th)]}</span></div>` +
            `<div>${T.crank} <b>${K.nf(wrap720(th))}${T.ca}</b></div><div>${T.pressure} <b>${K.nf(pressure(th), 1)} ${T.bar}</b></div>`,
  panel:th => `${T.pressure}<b>${K.nf(pressure(th), 1)} ${T.bar}</b>`,
  cards:[{ title:'pvTitle', draw:(cv, th, big) => K.chart(cv, {
    x:[1, CR], y:[0, PMAX], yStep:10, xTicks:[[1, T.tdc], [CR, T.bdc]], yLabel:'p / ' + T.bar,
    series:[0, 1, 2, 3].map(s => ({ pts:PV.slice(s * 180, s * 180 + 181), active:s === strokeOf(th) })),
    dot:[volRel(th), pressure(th)] }, big) }],
  sound:(() => { let gIn, gEx; return {
    init(A) { gIn = A.channel('bandpass', 1400, 0.8); gEx = A.channel('lowpass', 420, 1.2); },
    update(A, th, prev, e) {
      const on = 1 - e;
      A.set(gIn, 0.35 * on * valveLift(th, ENG.intake) / ENG.lift);
      A.set(gEx, 0.6 * on * valveLift(th, ENG.exhaust) / ENG.lift);
      if (Math.floor((th - ENG.ignite) / 720) > Math.floor((prev - ENG.ignite) / 720) && e < 0.01) A.thump();
    } }; })(),
  asset:{ hide:['case', 'cylinder', 'head'], map:{ Case:'case', Cylinder:'cylinder', Head:'head', PortIn:['head', 'port'], PortEx:['head', 'port'] } },

  // ---------- parts ----------
  build(K) {
    T = K.T; P = K.P; const M = K.M, { mesh, label, ext, cylZ } = K;
    mPistHot = K.hot(M.bright); mSteelHot = K.hot(M.steel);
    const EX = { case:[0, 0, 0], cylinder:[0, 0.35, 0], head:[0, 1.2, 0], plug:[0, 2.55, 0.45], cams:[0, 2.15, 0], intake:[0, 1.75, 0],
                 exhaust:[0, 1.75, 0], piston:[0, 0.95, 0.95], rod:[0, 0.35, 1.1], crank:[0, 0, 1.45], fly:[0, 0, -1.2] };
    for (const [n, ex] of Object.entries(EX)) K.group(n, ex);

    // crankcase: back half, cut face towards the viewer
    const caseMat = [M.body, M.body, M.body, M.body, M.cut, M.body];
    mesh(new THREE.BoxGeometry(1.7, 1.5, 0.75), caseMat, 'case', [0, 0, -0.375], P.case);
    mesh(new THREE.BoxGeometry(1.5, 0.12, 0.85), M.body, 'case', [0, -0.75, -0.3], P.case);
    label(P.case, 'case', [1.1, -0.3, 0]);

    // cylinder with cooling fins: back half by lathe, the profile itself as the cut faces
    const prof = [[0.44, 0.75], [0.57, 0.75]];
    for (let y = 0.91; y < HEAD_Y - 0.1; y += 0.12) prof.push([0.57, y], [0.84, y + 0.01], [0.84, y + 0.045], [0.57, y + 0.055]);
    prof.push([0.57, HEAD_Y], [0.44, HEAD_Y]);
    mesh(K.lathe([...prof, prof[0]], 72, Math.PI / 2, Math.PI), M.body, 'cylinder', [0, 0, 0], P.cylinder);
    for (const s of [1, -1]) mesh(new THREE.ShapeGeometry(K.shape(prof)), M.cut, 'cylinder', [0, 0, 0.001], P.cylinder).scale.x = s;
    label(P.cylinder, 'cylinder', [1.15, 1.5, 0]);

    // cylinder head with cam towers, bolts, ports
    mesh(new THREE.BoxGeometry(1.5, HEAD_H, 0.62), caseMat, 'head', [0, HEAD_Y + HEAD_H / 2, -0.31], P.head);
    for (const x of [-0.62, 0.62]) for (const z of [-0.12, -0.5]) mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 6), M.steel, 'head', [x, HEAD_Y + HEAD_H + 0.03, z], P.head);
    for (const x of [VX.intake, VX.exhaust]) mesh(new THREE.BoxGeometry(0.2, CAM_Y - HEAD_Y - HEAD_H, 0.12), M.body, 'head', [x, (CAM_Y + HEAD_Y + HEAD_H) / 2, -0.42], P.head);
    mesh(K.tube([[-0.72, HEAD_Y + 0.2, 0], [-0.95, HEAD_Y + 0.3, 0], [-1.2, HEAD_Y + 0.5, 0], [-1.45, HEAD_Y + 0.62, 0]], 0.095), M.body, 'port', [0, 0, 0], P.head);
    mesh(K.tube([[0.72, HEAD_Y + 0.2, 0], [0.98, HEAD_Y + 0.17, 0], [1.25, HEAD_Y, 0], [1.6, HEAD_Y - 0.18, 0]], 0.095), M.heat, 'port', [0, 0, 0], P.head);
    mesh(new THREE.TorusGeometry(0.11, 0.02, 10, 32).rotateY(Math.PI / 2).rotateZ(-0.45), M.steel, 'port', [-1.45, HEAD_Y + 0.62, 0], P.head);
    label(P.head, 'head', [-1.05, HEAD_Y + 0.15, 0]);

    // spark plug
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 16), M.steel, 'plug', [0, HEAD_Y + 0.13, 0], P.plug);
    mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 6), M.steel, 'plug', [0, HEAD_Y + 0.33, 0], P.plug);
    mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.32, 24), M.ceramic, 'plug', [0, HEAD_Y + 0.53, 0], P.plug);
    mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.06, 12), M.steel, 'plug', [0, HEAD_Y + 0.72, 0], P.plug);
    label(P.plug, 'plug', [0.85, HEAD_Y + 0.62, 0]);

    // piston: crown, ring lands, skirt (local y = 0 at the gudgeon pin)
    pistonBody = mesh(K.lathe([[0, 0.12], [0.39, 0.12], [0.39, -0.25], [0.425, -0.25], [0.425, 0.15], [0.41, 0.15], [0.41, 0.17], [0.425, 0.17],
      [0.425, 0.21], [0.41, 0.21], [0.41, 0.23], [0.425, 0.23], [0.425, 0.28], [0.40, 0.30], [0, 0.31]]), M.bright, 'piston', [0, 0, 0], P.piston);
    for (const y of [0.16, 0.22]) mesh(new THREE.TorusGeometry(0.418, 0.008, 6, 72).rotateX(Math.PI / 2), M.dark, 'piston', [0, y, 0], P.piston);
    mesh(cylZ(0.065, 0.76), M.steel, 'piston', [0, 0, 0], P.piston);
    label(P.piston, 'piston', [0.75, 0.15, 0.2]);

    // connecting rod: tapered, two eyes (local y = 0 midway)
    const L2 = ENG.l / 2, rod = new THREE.Shape();
    rod.moveTo(-0.1, -L2 + 0.1); rod.lineTo(-0.055, L2 - 0.06);
    rod.absarc(0, L2, 0.1, Math.PI + 0.6, -0.6, true);
    rod.lineTo(0.1, -L2 + 0.1); rod.absarc(0, -L2, 0.17, 0.55, Math.PI - 0.55, true);
    for (const [y, r] of [[L2, 0.066], [-L2, 0.095]]) { const h = new THREE.Path(); h.absarc(0, y, r, 0, Math.PI * 2, false); rod.holes.push(h); }
    mesh(ext(rod, 0.07, 0.01), M.steel, 'rod', [0, 0, 0], P.rod);
    label(P.rod, 'rod', [0.4, 0.1, 0.1]);

    // crankshaft: webs with counterweights, pin, journals
    const web = new THREE.Shape();
    web.moveTo(0.42 * Math.cos(rad(200)), 0.42 * Math.sin(rad(200)));
    web.absarc(0, 0, 0.42, rad(200), rad(340), false);
    web.lineTo(0.15, 0.05); web.lineTo(0.13, ENG.r - 0.02);
    web.absarc(0, ENG.r, 0.13, 0, Math.PI, false);
    web.lineTo(-0.15, 0.05); web.closePath();
    for (const z of [-0.15, 0.15]) mesh(ext(web, 0.06, 0.012), M.steel, 'crank', [0, 0, z], P.crank);
    mesh(cylZ(0.085, 0.36), M.steel, 'crank', [0, ENG.r, 0], P.crank);
    mesh(cylZ(0.1, 0.55), M.steel, 'crank', [0, 0, -0.46], P.crank);
    mesh(cylZ(0.1, 0.45), M.steel, 'crank', [0, 0, 0.4], P.crank);
    label(P.crank, 'crank', [0.7, -0.35, 0.5]);

    // flywheel with TDC mark
    const fly = new THREE.Shape(); fly.absarc(0, 0, 0.72, 0, Math.PI * 2, false);
    for (let k = 0; k < 6; k++) { const h = new THREE.Path(), a = k * Math.PI / 3; h.absarc(0.42 * Math.cos(a), 0.42 * Math.sin(a), 0.12, 0, Math.PI * 2, true); fly.holes.push(h); }
    mesh(ext(fly, 0.1, 0.015), M.dark, 'fly', [0, 0, -0.82], P.fly);
    mesh(new THREE.BoxGeometry(0.05, 0.12, 0.02), M.accent, 'fly', [0, 0.66, -0.76], P.fly);
    label(P.fly, 'fly', [0.9, 0.3, -0.85]);

    // valves, springs, camshafts; the cam contour is computed from the lift curve, so the valve follows it exactly
    const vGeo = K.lathe([[0, 0], [0.13, 0], [0.13, 0.014], [0.06, 0.05], [0.028, 0.11], [0.022, 0.2], [0.022, STEM], [0, STEM]], 40);
    const springGeo = K.spring(0.07, 6, 0.009);
    for (const kind of ['intake', 'exhaust']) {
      const v = ENG[kind], g = P[kind];
      const body = mesh(vGeo, M.steel, kind, [0, 0, 0], g);
      mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.025, 24), M.dark, kind, [0, STEM - 0.06, 0], g);
      valves[kind] = { body, spring:mesh(springGeo, M.dark, kind, [0, 0, 0], g), v };
      const mid = v.open + wrap720(v.close - v.open) / 2, shape = new THREE.Shape();
      for (let i = 0; i <= 360; i += 2) {
        const alpha = i - 180, rr = RB + valveLift(mid + 2 * alpha, v), ang = rad(-90 + alpha);
        i === 0 ? shape.moveTo(rr * Math.cos(ang), rr * Math.sin(ang)) : shape.lineTo(rr * Math.cos(ang), rr * Math.sin(ang));
      }
      const shaft = new THREE.Group(); P.cams.add(shaft);
      mesh(ext(shape, 0.07, 0.006), M.steel, 'cams', [0, 0, 0], shaft);
      mesh(cylZ(0.035, 0.95), M.steel, 'cams', [0, 0, -0.32], shaft);
      mesh(cylZ(0.11, 0.04), M.dark, 'cams', [0, 0, -0.78], shaft);
      cams[kind] = { shaft, mid };
    }
    label(P.intake, 'intake', [-0.8, 0.5, 0]);
    label(P.exhaust, 'exhaust', [0.75, 0.5, 0]);
    label(P.cams, 'cams', [-1.15, CAM_Y, 0]);

    // TDC / BDC marks next to the cylinder
    markGroup = new THREE.Group(); K.scene.add(markGroup);
    for (const [y, t] of [[CROWN(0), T.tdc], [CROWN(180), T.bdc]]) {
      markGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(K.V3([[0.88, y, 0.01], [1.02, y, 0.01]])), new THREE.LineBasicMaterial({ color:K.DARK ? '#888' : '#999' })));
      K.tag(markGroup, t, [1.12, y, 0.01], 'mark');
    }

    // gas: particles, glow of the burning charge, spark, fire light
    gasCloud = K.particles(PARTS.length, 0.055);
    gasMat = new THREE.MeshBasicMaterial({ color:K.ORANGE, transparent:true, opacity:0, side:THREE.DoubleSide, depthWrite:false });
    gas = new THREE.Mesh(new THREE.CylinderGeometry(ENG.bore, ENG.bore, 1, 48, 1, false, Math.PI / 2, Math.PI).translate(0, 0.5, 0), gasMat); K.scene.add(gas);
    spark = K.glowBall(0.035, new THREE.Color(10, 4, 1.2), [0, HEAD_Y - 0.03, 0]);
    fireLight = new THREE.PointLight(0xff7a20, 0, 3.5, 1.6); fireLight.position.set(0, HEAD_Y - 0.08, 0.3); K.scene.add(fireLight);
    C = { fresh:new THREE.Color(K.DARK ? '#9fb6cc' : '#7d8fa3'), smoke:new THREE.Color(K.DARK ? '#6d7078' : '#8b8d91'),
          fire:new THREE.Color(6.0, 1.9, 0.35), front:new THREE.Color(12, 5, 1.2), bg:new THREE.Color(K.DARK ? '#16181c' : K.KINO ? '#eeeff1' : '#ffffff'), tmp:new THREE.Color() };
  },

  // ---------- pose: everything as a function of θ and the exploded view e ----------
  pose(th, e) {
    const pin = crankPin(th), py = pistonPinY(th), st = strokeOf(th);
    K.explodeStatic(['case', 'cylinder', 'head', 'plug', 'cams'], e);
    P.crank.position.copy(K.off('crank', e)); P.crank.rotation.z = -rad(th);
    P.fly.position.copy(K.off('fly', e)); P.fly.rotation.z = -rad(th);
    P.piston.position.set(0, py, 0).add(K.off('piston', e));
    P.rod.position.set(pin.x / 2, (pin.y + py) / 2, 0).add(K.off('rod', e));
    P.rod.rotation.z = Math.atan2(pin.x, py - pin.y);
    markGroup.position.copy(K.off('cylinder', e)); markGroup.visible = e < 0.05;
    for (const kind of ['intake', 'exhaust']) {
      const V = valves[kind], L = valveLift(th, V.v);
      P[kind].position.set(VX[kind], HEAD_Y - L, 0).add(K.off(kind, e));
      const top = HEAD_Y + HEAD_H, ret = HEAD_Y - L + STEM - 0.07;
      V.spring.position.set(0, top - (HEAD_Y - L), 0); V.spring.scale.set(1, Math.max(0.05, ret - top), 1);
      const isHot = e < 0.05 && L > 0.012 && ((kind === 'intake' && st === 0) || (kind === 'exhaust' && st === 3));
      V.body.material = isHot ? mSteelHot : K.M.steel;
      cams[kind].shaft.position.set(VX[kind], CAM_Y, 0);
      cams[kind].shaft.rotation.z = -rad(th - cams[kind].mid) / 2;
    }
    pistonBody.material = e < 0.05 && st === 1 ? mPistHot : K.M.bright;
    updateGas(th, e > 0.02);
  },

  // ---------- film: shot lengths come from the narration in T.say ----------
  film:{ chart:0 },
  shots:[
    { name:'s01_aufbau', t:() => 0, ex:u => 1 - K.ease(K.smooth(0.1, 0.8, u)), settle:0.85,
      cam:u => ({ pos:K.lv([7.4, 5.4, 10.8], [3.6, 2.7, 6.6], K.ease(K.win(u, 0, 0.85))), target:K.lv([0, 2.8, 0.3], [0, 1.45, 0], K.ease(K.win(u, 0, 0.85))) }), title:true },
    { name:'s02_ueberblick', t:u => 720 * K.easeIn(u, 1.6),
      cam:u => ({ pos:K.lv([3.6, 2.7, 6.6], [0.9, 2.0, 7.6], K.ease(K.win(u, 0, 0.8))), target:K.lv([0, 1.45, 0], [0, 1.3, 0], K.ease(K.win(u, 0, 0.8))) }), lower:true },
    { name:'s03_ansaugen', t:u => 720 + 178 * K.ease(u),
      cam:u => ({ pos:K.lv([-1.9, 3.3, 2.9], [-1.25, 2.55, 2.35], K.ease(K.win(u, 0, 0.8))), target:K.lv([-0.35, 2.25, 0], [-0.15, 1.95, 0], K.ease(K.win(u, 0, 0.8))) }), ap:1.2, chip:0, lower:true },
    { name:'s04_verdichten', t:u => 900 + 160 * K.ease(u),
      cam:(u, th) => { const y = CROWN(th) + 0.05; return { pos:[K.lerp(1.9, 1.5, u), y + 0.45, K.lerp(3.0, 2.6, u)], target:[0, y, 0] }; }, ap:1.0, chip:1, lower:true, panel:true },
    { name:'s05_zuendung', t:u => 1060 + 140 * K.easeIn(u, 2.4),
      cam:u => ({ pos:K.lv([1.3, 2.6, 2.25], [1.05, 2.48, 1.85], K.ease(K.win(u, 0, 0.8))), target:[0, 2.22, 0] }), ap:1.6, chip:'auto', lower:true, panel:true },
    { name:'s06_ausstossen', t:u => 1200 + 238 * K.ease(u),
      cam:u => ({ pos:K.lv([1.8, 3.1, 2.9], [2.6, 2.75, 2.7], K.ease(K.win(u, 0, 0.8))), target:K.lv([0.45, 2.2, 0], [0.95, 2.25, 0], K.ease(K.win(u, 0, 0.8))) }), ap:1.0, chip:3, lower:true },
    { name:'s07_kreisprozess', t:u => 1440 + 2880 * K.easeIn(u, 1.8),
      cam:u => ({ pos:K.lv([2.6, 2.75, 2.7], [3.9, 2.6, 7.2], K.ease(K.win(u, 0, 0.7))), target:K.lv([0.95, 2.25, 0], [-0.6, 1.4, 0], K.ease(K.win(u, 0, 0.7))) }), lower:true, chart:true, settle:0.7 },
  ],
};

// gas cycle: drawn in through the intake valve, compressed, burnt from the plug outwards, pushed out
function updateGas(th, hidden) {
  const phi = wrap720(th), crown = CROWN(th), h = HEAD_Y - crown, b = burnFrac(th);
  const lIn = valveLift(th, ENG.intake), lEx = valveLift(th, ENG.exhaust);
  const fade = 1 - smooth(395, 520, phi);                       // flame dies down during expansion
  const R = 0.06 + 0.62 * b, swirl = rad(phi) * 0.5;
  for (let k = 0; k < PARTS.length; k++) {
    const q = PARTS[k]; let x, y, z, col = C.fresh, vis = !hidden;
    const a = q.a + swirl * (0.6 + 0.8 * q.j);
    const sx = q.rr * Math.cos(a), sz = q.rr * Math.sin(a), sy = crown + 0.012 + q.ry * Math.max(0, h - 0.024);
    const arrive = 8 + q.q * 195, leave = 512 + q.q * 190;
    if (phi < arrive - 28) vis = false;                          // not yet drawn in
    else if (phi < arrive) {                                    // streaming in through the intake valve
      const gap = [VX.intake + (q.j - 0.5) * 0.2, HEAD_Y - Math.max(lIn, 0.02) * 0.6, (q.ry - 0.5) * 0.2];
      ({ x, y, z } = K.lerpPath([[-1.45, HEAD_Y + 0.62, 0], [-0.8, HEAD_Y + 0.27, 0], gap, [sx, sy, sz]], (phi - (arrive - 28)) / 28));
    } else if (phi < leave) { x = sx; y = sy; z = sz; }
    else if (phi < leave + 34) {                                // pushed out through the exhaust valve
      const s = (phi - leave) / 34;
      const gap = [VX.exhaust + (q.j - 0.5) * 0.2, HEAD_Y - Math.max(lEx, 0.02) * 0.6, (q.ry - 0.5) * 0.2];
      ({ x, y, z } = K.lerpPath([[sx, sy, sz], gap, [0.95, HEAD_Y + 0.17, 0], [1.6, HEAD_Y - 0.18, 0], [2.3, HEAD_Y - 0.1 + q.j * 0.4, (q.ry - 0.5) * 0.5]], s));
      col = C.tmp.copy(C.smoke).lerp(C.bg, smooth(0.55, 1, s));
    } else vis = false;
    if (vis && phi >= ENG.ignite && phi < leave) {                // flame front from the spark plug
      const d = Math.hypot(x, y - (HEAD_Y - 0.03), z);
      if (d < R) {
        col = C.tmp.copy(b < 1 && R - d < 0.07 ? C.front : C.fire).multiplyScalar(0.15 + 0.85 * fade);
        if (fade < 1) col.lerp(C.smoke, 1 - fade);
      } else if (phi > 400) col = C.smoke;
    }
    if (vis) gasCloud.set(k, x, y, z, col); else gasCloud.hide(k);
  }
  gasCloud.commit();
  const glow = hidden ? 0 : b * fade;
  gas.position.y = crown; gas.scale.y = Math.max(0.001, h); gasMat.opacity = 0.14 * glow;
  const on = !hidden && phi >= ENG.ignite - 2 && phi < ENG.ignite + 8;
  spark.visible = on;
  fireLight.intensity = hidden ? 0 : (on ? 2.5 : 0) + 3.5 * glow;
}
