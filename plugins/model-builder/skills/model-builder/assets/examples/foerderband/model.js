// Förderband mit Engpass (Theory of Constraints) – Basis example of model-builder.
// Build:  node scripts/build.mjs assets/examples/foerderband/model.js
// Model time = seconds of simulated line time. The simulation is stepped at a fixed dt and replayed from 0
// when time goes backwards, so the picture at time t is always the same (film capture needs that).

// CALC START
// Pure flow model: discrete parts on a belt, three stations in series, a supply at the start.
const LINE = { x0:-7.2, xEnd:7.2, speed:2.0, gap:0.62, stations:[-3.5, 0, 3.5] };
const DT = 1 / 60;

function createSim() { return { t:0, items:[], nextSpawn:0, nid:0, busy:[0, 0, 0], doneTimes:[] }; }

// p = { arrival, cycle:[c1, c2, c3] } in seconds; mutates S
function stepSim(S, p, dt) {
  const L = LINE;
  if (S.t >= S.nextSpawn) {
    const minX = S.items.length ? Math.min(...S.items.map(i => i.x)) : Infinity;
    if (minX > L.x0 + L.gap) {
      S.items.push({ id:S.nid++, x:L.x0, st:0, proc:null, total:0, waiting:false });
      S.nextSpawn += p.arrival;
      if (S.nextSpawn < S.t) S.nextSpawn = S.t;                  // supply was blocked: arrivals are lost
    }
  }
  S.items.sort((a, b) => b.x - a.x);
  let ahead = null;
  for (const it of S.items) {
    if (it.proc !== null) {
      S.busy[it.st] += dt; it.proc -= dt;
      if (it.proc <= 0) { it.proc = null; it.st += 1; }
      it.waiting = false;
    } else {
      let nx = it.x + L.speed * dt;
      if (ahead) nx = Math.min(nx, ahead.x - L.gap);
      if (it.st < L.stations.length) {
        const sx = L.stations[it.st];
        if (nx >= sx) { nx = sx; it.proc = p.cycle[it.st]; it.total = it.proc; }
      }
      it.waiting = nx <= it.x + 1e-9 && it.proc === null;
      it.x = Math.max(it.x, nx);
    }
    ahead = it;
  }
  const before = S.items.length;
  S.items = S.items.filter(it => it.x < L.xEnd);
  for (let k = 0; k < before - S.items.length; k++) S.doneTimes.push(S.t);
  S.t += dt;
}

// a station needs its cycle time plus the transfer of the next part into the station
const TRANSFER = LINE.gap / LINE.speed;
const effTimes = p => [p.arrival, ...p.cycle.map(c => c + TRANSFER)];
// index of the slowest resource: -1 = supply, 0..2 = station
function bottleneck(p) { const all = effTimes(p); return all.indexOf(Math.max(...all)) - 1; }
const theoThroughput = p => 60 / Math.max(...effTimes(p));                // parts per minute
function measuredThroughput(S, win = 30) {
  if (S.t < 5 || !S.doneTimes.length) return null;
  return S.doneTimes.filter(t => t > S.t - win).length * 60 / Math.min(win, S.t);
}
const queueAt = (S, i) => S.items.filter(it => it.st === i && it.proc === null && it.waiting).length;
// CALC END

const DEFAULTS = { arrival:1.0, cycle:[0.8, 2.0, 0.8] };
const BELT_Y = 0.8, WARM = 20;                                     // film starts after 20 s, so the queue already stands
let P = structuredClone(DEFAULTS), S = createSim(), T, stations, supply, pool, partGeo, hotMat;
const VIEW = { overview:{ pos:[-3, 13, 17], target:[0, 0.6, 0] }, station:x => ({ pos:[x - 3, 5.5, 7.5], target:[x - 0.8, 1.2, 0] }) };

// parameters in the film: station 2 is sped up during shot k03 (a function of model time, so replays agree)
function filmParams(t) {
  const t0 = WARM + K.shotStart('k03_eingriff') + 1.0;
  return { arrival:1.0, cycle:[0.8, K.lerp(2.0, 1.0, K.smooth(t0, t0 + 2.5, t)), 0.8] };
}
let simFilm = false;
function simTo(t, film) {
  if (film !== simFilm || t < S.t - 1e-9) { S = createSim(); simFilm = film; }
  while (S.t < t - 1e-9) stepSim(S, film ? filmParams(S.t) : P, DT);
}

const MODEL = {
  look:'basis',
  stage:{ home:VIEW.overview, height:380, ground:0, fov:38, dist:[4, 40], maxPolar:Math.PI * 0.48, keyPos:[-6, 14, 8],
          shadow:{ left:-10, right:10, top:6, bottom:-6, near:1, far:40 } },
  i18n:{
    de:{ title:'Der <span>Engpass</span> bestimmt das Tempo', sub:'Fließlinie mit drei Stationen',
      overview:'Übersicht', toBottleneck:'Zum Engpass', speed:'Tempo', times:'×',
      hint:'Ziehen: drehen · Scrollen: zoomen · Station anklicken',
      arrival:'Ankunft alle', st:'Taktzeit S', thTheo:'Durchsatz möglich', thMeas:'Durchsatz gemessen',
      wip:'Bestand im System', bottleneck:'Engpass', source:'Zuführung', perMin:'/min', parts_:'Teile',
      station:'Station', cycle:'Taktzeit', util:'Auslastung', queue:'Warteschlange', s:'s',
      lower:{ k02_engpass:'Die Linie schafft nur so viel wie ihr langsamstes Glied.',
              k03_eingriff:'Taktzeit an Station 2 halbiert: Der Durchsatz steigt, der Stau löst sich.' },
      say:{ k01_totale:'Eine Fließlinie mit drei Stationen. Die Teile kommen im Sekundentakt, aber Station zwei braucht zwei Sekunden pro Teil.',
            k02_engpass:'Vor Station zwei staut sich die Ware. Die ganze Linie schafft nur so viel wie ihr langsamstes Glied: rund sechsundzwanzig Teile pro Minute.',
            k03_eingriff:'Halbieren wir die Taktzeit an Station zwei, steigt der Durchsatz auf rund sechsundvierzig Teile pro Minute. Der Stau löst sich auf.' } },
    en:{ title:'The <span>bottleneck</span> sets the pace', sub:'A flow line with three stations',
      overview:'Overview', toBottleneck:'To bottleneck', speed:'Speed', times:'×',
      hint:'Drag: rotate · Scroll: zoom · Click a station',
      arrival:'Arrival every', st:'Cycle time S', thTheo:'Max. throughput', thMeas:'Measured throughput',
      wip:'Work in process', bottleneck:'Bottleneck', source:'Supply', perMin:'/min', parts_:'parts',
      station:'Station', cycle:'Cycle time', util:'Utilisation', queue:'Queue', s:'s',
      lower:{ k02_engpass:'The line only manages as much as its slowest link.',
              k03_eingriff:'Cycle time at station 2 halved: throughput rises, the queue clears.' },
      say:{ k01_totale:'A flow line with three stations. Parts arrive every second, but station two needs two seconds per part.',
            k02_engpass:'Parts pile up in front of station two. The whole line only manages as much as its slowest link: about twenty-six parts per minute.',
            k03_eingriff:'Halve the cycle time at station two, and throughput rises to about forty-six parts per minute. The queue clears.' } },
  },

  // ---------- widget ----------
  speed:{ min:0.5, max:4, value:1, step:0.5, dec:1, unit:'times', rate:v => v },
  params:[
    { key:'arrival', label:'arrival', min:0.3, max:3, step:0.1, unit:'s', get:() => P.arrival, set:v => P.arrival = v, hot:() => bottleneck(P) === -1 },
    ...[0, 1, 2].map(i => ({ key:'c' + i, label:() => '', min:0.3, max:3, step:0.1, unit:'s',
      get:() => P.cycle[i], set:v => P.cycle[i] = v, hot:() => bottleneck(P) === i })),
  ],
  reset() { P = structuredClone(DEFAULTS); S = createSim(); },
  views:[{ label:'overview', view:() => VIEW.overview },
         { label:'toBottleneck', view:() => { const b = bottleneck(P); return VIEW.station(b < 0 ? LINE.x0 - 0.9 : LINE.stations[b]); } }],
  onPick(part) { if (part.startsWith('s')) K.flyTo(VIEW.station(LINE.stations[+part.slice(1)])); },
  hud:() => {
    const b = bottleneck(P), m = measuredThroughput(S);
    return `<div class="row">${T.thTheo}<b>${K.nf(theoThroughput(P), 1)} ${T.perMin}</b></div>` +
      `<div class="row">${T.thMeas}<b>${m === null ? '–' : K.nf(m, 1) + ' ' + T.perMin}</b></div>` +
      `<div class="row">${T.wip}<b>${S.items.length} ${T.parts_}</b></div>` +
      `<div class="row hot">${T.bottleneck}<b>${b < 0 ? T.source : 'S' + (b + 1)}</b></div>`;
  },
  info(part) {
    if (!part.startsWith('s')) return null;
    const i = +part.slice(1), b = bottleneck(P), util = S.t > 0 ? S.busy[i] / S.t * 100 : 0;
    return `<h4>${T.station} S${i + 1}${i === b ? ' · ' + T.bottleneck : ''}</h4>` +
      `<div>${T.cycle}<b>${K.nf(P.cycle[i], 1)} ${T.s}</b></div><div>${T.util}<b>${K.nf(util)} %</b></div>` +
      `<div>${T.queue}<b>${queueAt(S, i)} ${T.parts_}</b></div>`;
  },
  panel:() => {                                                   // film: the number of the narration and the queue it explains
    const p = filmParams(S.t);
    return `${T.thTheo}<b class="hot">${K.nf(theoThroughput(p))} ${T.perMin}</b>${T.queue} S2<b>${queueAt(S, 1)} ${T.parts_}</b>`;
  },

  // ---------- parts ----------
  build(K) {
    T = K.T; const M = K.M; hotMat = K.hot(M.body);
    // slider labels need the language, so they are set here
    MODEL.params[0].label = T.arrival; [1, 2, 3].forEach(i => MODEL.params[i].label = T.st + i);
    const block = (w, h, d, mat, pos, part, parent = K.scene) => { const m = K.mesh(K.rbox(w, h, d), mat, part, pos, parent); K.edges(m); return m; };
    const line = K.group('line');
    K.mesh(K.rbox(15, 0.12, 1.2, 0.02), M.belt, 'line', [0, BELT_Y - 0.06, 0], line);
    for (const z of [0.66, -0.66]) block(15.2, 0.25, 0.1, M.frame, [0, BELT_Y - 0.1, z], 'line', line);
    for (const x of [-7, -3.5, 0, 3.5, 7]) for (const z of [0.6, -0.6]) K.mesh(K.rbox(0.12, BELT_Y - 0.2, 0.12), M.frame, 'line', [x, (BELT_Y - 0.2) / 2, z], line);
    K.clickable.splice(0, K.clickable.length);                    // the belt itself is not clickable
    const g = K.group('supply'); supply = [block(1.0, 0.9, 1.4, M.body, [LINE.x0 - 0.9, BELT_Y + 0.2, 0], 'supply', g)];
    stations = LINE.stations.map((x, i) => {
      const grp = K.group('s' + i);
      const parts = [block(0.3, 2.5, 0.3, M.body, [x, 1.25, 0.85], null, grp), block(0.3, 2.5, 0.3, M.body, [x, 1.25, -0.85], null, grp),
                     block(0.6, 0.4, 2.1, M.body, [x, 2.6, 0], null, grp)];
      const head = block(0.4, 0.7, 0.4, M.frame, [x, 2.05, 0], null, grp);
      return { x, parts, head, div:K.tag(grp, '', [x, 3.25, 0]) };
    });
    pool = new Map(); partGeo = K.rbox(0.45, 0.45, 0.45, 0.05);
  },

  // ---------- pose: simulate up to t, then draw ----------
  pose(t, e, ctx) {
    simTo(t, ctx.film);
    const p = ctx.film ? filmParams(t) : P, b = bottleneck(p);
    stations.forEach((s, i) => {
      const hot = i === b;
      s.parts.forEach(m => m.material = hot ? hotMat : K.M.body);
      s.head.material = hot ? hotMat : K.M.frame;
      s.div.className = 'plbl' + (hot ? ' hot' : '');
      s.div.textContent = `S${i + 1} · ${K.nf(p.cycle[i], 1)} ${T.s}` + (hot ? ` · ${T.bottleneck}` : '');
      const it = S.items.find(q => q.proc !== null && q.st === i);
      s.head.position.y = 2.05 - 0.35 * (it ? Math.sin(Math.PI * (1 - it.proc / it.total)) : 0);
    });
    supply.forEach(m => m.material = b < 0 ? hotMat : K.M.body);
    const alive = new Set();
    for (const it of S.items) {
      let m = pool.get(it.id);
      if (!m) { m = new THREE.Mesh(partGeo, K.M.part); m.castShadow = true; K.scene.add(m); pool.set(it.id, m); }
      alive.add(it.id);
      const sc = Math.max(0.01, Math.min(1, (it.x - LINE.x0) / 0.4 + 0.3, (LINE.xEnd - it.x) / 0.4));
      m.scale.setScalar(sc); m.position.set(it.x, BELT_Y + 0.225 * sc, 0);
    }
    for (const [id, m] of pool) if (!alive.has(id)) { K.scene.remove(m); pool.delete(id); }
  },

  // ---------- film ----------
  film:{ clock:g => WARM + g },
  shots:[
    { name:'k01_totale', title:true, settle:1, cam:u => { const k = K.ease(K.win(u, 0.7, 1));   // line on the right while the title stands
      return { pos:K.lv([-2, 14, 21], VIEW.overview.pos, k), target:K.lv([1.5, 4.6, 0], VIEW.overview.target, k) }; } },
    { name:'k02_engpass', lower:true, panel:true, cam:u => { const v = VIEW.station(0), k = K.ease(K.win(u, 0, 0.6));
      return { pos:K.lv(VIEW.overview.pos, v.pos, k), target:K.lv(VIEW.overview.target, v.target, k) }; } },
    { name:'k03_eingriff', lower:true, panel:true, settle:0.6, cam:u => { const v = VIEW.station(0), k = K.ease(K.win(u, 0.1, 0.6));
      return { pos:K.lv(v.pos, [-2, 8, 12], k), target:K.lv(v.target, [-1, 0.8, 0], k) }; } },
  ],
};
