// ===================== model-builder kit: effects =====================
// Seeded randomness, particle clouds (gas, fluid, sparks), paths, synthesised sound.
// Everything here is a function of model time: the same t gives the same picture (needed for film capture).

// mulberry32: deterministic random numbers, same sequence on every load
K.rng = function (seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
};

// point on a piecewise linear path, s in 0..1 (writes into and returns a shared vector)
const _pv = new THREE.Vector3();
K.lerpPath = function (pts, s) {
  const n = pts.length - 1, x = Math.min(n - 1e-6, Math.max(0, s * n)), i = Math.floor(x), f = x - i;
  return _pv.set(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f, pts[i][2] + (pts[i + 1][2] - pts[i][2]) * f);
};

// soft round sprite
K.dotTexture = (() => { let t = null; return () => {
  if (t) return t;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.45, 'rgba(255,255,255,.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64); return (t = new THREE.CanvasTexture(c));
}; })();

// particle cloud with per-point colour. Colours above 1 (e.g. new THREE.Color(6, 1.9, 0.35)) bloom in the Kino look.
// const gas = K.particles(900, 0.055); in pose(): gas.set(k, x, y, z, color) or gas.hide(k); then gas.commit()
K.particles = function (n, size = 0.05, parent = K.scene) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size, map:K.dotTexture(), vertexColors:true, transparent:true, depthWrite:false, alphaTest:0.02 });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; parent.add(points);
  return {
    points, n,
    set(k, x, y, z, c) { pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; },
    hide(k) { pos[k * 3] = 0; pos[k * 3 + 1] = -500; pos[k * 3 + 2] = 0; },
    commit() { geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; },
  };
};

// small bright sphere (spark, LED); colour above 1 blooms in the Kino look
K.glowBall = (r, color, pos, parent = K.scene) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color }));
  m.position.set(...pos); parent.add(m); return m;
};

// ---------- sound (widget only; films get no sound from here) ----------
// const A = K.audio(); const ch = A.channel('bandpass', 1400, 0.8); ch.gain.setTargetAtTime(v, A.ac.currentTime, 0.03); A.thump();
K.audio = function () {
  const ac = new AudioContext(), len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
  const noise = ac.createBufferSource(); noise.buffer = buf; noise.loop = true; noise.start();
  const filter = (type, f, q) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const A = {
    ac, master, on:false,
    // continuous filtered noise with its own gain (starts silent)
    channel(type, f, q) { const g = ac.createGain(); g.gain.value = 0; noise.connect(filter(type, f, q)).connect(g).connect(master); return g; },
    set(g, v, tau = 0.03) { g.gain.setTargetAtTime(v, ac.currentTime, tau); },
    // short knock: noise burst plus falling low tone (ignition, punch, impact)
    thump(level = 1, f0 = 70, f1 = 32) {
      const t0 = ac.currentTime, n = ac.createBufferSource(); n.buffer = buf;
      const g = ac.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(level, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      n.connect(filter('lowpass', 900, 0.7)).connect(g).connect(master); n.start(t0); n.stop(t0 + 0.25);
      const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + 0.2);
      og.gain.setValueAtTime(0.9 * level, t0); og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28); o.connect(og).connect(master); o.start(t0); o.stop(t0 + 0.3);
    },
    // short click (counter, sensor, relay)
    tick(level = 0.4, f = 2400) {
      const t0 = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = f;
      g.gain.setValueAtTime(level, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.04); o.connect(g).connect(master); o.start(t0); o.stop(t0 + 0.05);
    },
  };
  return A;
};
