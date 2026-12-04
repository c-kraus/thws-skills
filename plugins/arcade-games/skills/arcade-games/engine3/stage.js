/* ===== Arcade stage v3: three.js scene with two looks and game-feel effects =====
   Ideas taken over from the model-builder kit: material ROLES that exist in both looks (so a game never names colours),
   bloom only on HDR colours (> 1), soft key-light shadows on a shadow-catcher floor, RoomEnvironment reflections,
   studio backdrop gradient, one orange accent.
   Coordinates: games think in the 2D board (x 0..W, y 0..H, y grows towards the player). S.at(x, y, h) maps a board
   point onto the floor plane (x -> X, y -> Z) at height h. The camera looks down at the board at about 50 degrees. */
const S = {};
S.look = (() => {
  const q = QS.get('look'); if (q === 'neon' || q === 'studio') return q;
  const s = store.get('arcade-look', ''); if (s === 'neon' || s === 'studio') return s;
  return window.ARCADE_LOOK === 'studio' ? 'studio' : 'neon';
})();
S.NEON = S.look === 'neon';
S.K = 0.0105;                                   // world units per board unit
S.TS = 3;                                       // texture pixels per board unit (card text sharpness)
S.FONT = 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

/* colours per role. HDR values (> 1) bloom; everything else never does. */
S.C = S.NEON ? {
  bg0:'#1a0f3d', bg1:'#04030c', floor:'#070618', grid:0x2a3cff, grid2:0x151a55,
  card:'#121638', cardEdge:[0.12, 0.85, 1.7], text:'#f4f6ff', textDim:'#aab0e0',
  hull:'#cfd6ff', accent:[3.2, 1.0, 0.06], good:[0.3, 3.0, 0.9], bad:[3.4, 0.25, 0.5], info:[0.2, 1.9, 3.2],
  bullet:[5.0, 3.4, 0.6], spark:[4.0, 2.0, 0.4], star:'#8fa0ff',
} : {
  bg0:'#fbfbfc', bg1:'#d9dce1', floor:'#e9ebee', grid:0xc9cdd3, grid2:0xdfe2e6,
  card:'#fbfbfb', cardEdge:[0.62, 0.65, 0.7], text:'#1d2027', textDim:'#6b7280',
  hull:'#c4c9d0', accent:[1.0, 0.416, 0.0], good:[0.12, 0.62, 0.33], bad:[0.84, 0.16, 0.22], info:[0.08, 0.47, 0.78],
  bullet:[6.0, 2.2, 0.3], spark:[1.0, 0.5, 0.05], star:'#ffffff',
};
S.col = c => Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c);

/* A game may define  const STAGE = { floor, fog:[near, far], fov, shadow, far }  for a large, moving world (kart). */
S.init = function () {
  const O = S.opt = typeof STAGE !== 'undefined' ? STAGE : {};
  const host = $('view');
  let r;
  try { r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch (e) { return false; }
  if (!r.getContext()) return false;
  S.renderer = r;
  document.body.classList.remove('neon', 'studio'); document.body.classList.add(S.look);
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = S.NEON ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
  r.toneMappingExposure = S.NEON ? 1.05 : 0.95;
  host.appendChild(r.domElement);

  const scene = S.scene = new THREE.Scene();
  scene.background = S.backdrop();
  if (O.fog) scene.fog = new THREE.Fog(S.C.bg0, O.fog[0], O.fog[1]);         // horizon colour of the backdrop
  else if (S.NEON) scene.fog = new THREE.Fog('#06051a', 11, 24);
  const pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = S.NEON ? 0.35 : 0.55;

  const cam = S.camera = new THREE.PerspectiveCamera(O.fov || 33, 4 / 3, 0.1, O.far || 80);
  S.camHome = new THREE.Vector3(0, 7.4, 6.0); S.camLook = new THREE.Vector3(0, 0, 0.18);
  cam.position.copy(S.camHome); cam.lookAt(S.camLook);

  scene.add(new THREE.HemisphereLight(S.NEON ? 0x6f6cff : 0xffffff, S.NEON ? 0x10081f : 0xbfc3c9, S.NEON ? 0.55 : 0.95));
  const key = S.key = new THREE.DirectionalLight(0xffffff, S.NEON ? 1.6 : 1.5);
  key.position.set(3.5, 9, 4.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  const sh = O.shadow || 5; Object.assign(key.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh, near: 1, far: 40 });
  S.keyOff = key.position.clone(); scene.add(key.target);
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
  scene.add(key);
  if (S.NEON) {                                   // coloured rim lights: magenta left, cyan right
    const a = new THREE.PointLight(0xff3df0, 11, 14, 1.6); a.position.set(-4.5, 2.2, -1.5);
    const b = new THREE.PointLight(0x2ad8ff, 11, 14, 1.6); b.position.set(4.5, 2.2, -1.5);
    S.rims = new THREE.Group(); S.rims.add(a, b); scene.add(S.rims);
  }

  // floor: reflective dark plane (neon) or soft light plane (studio), grid, shadow catcher
  const FS = O.floor || 40;
  const floor = S.floor = new THREE.Mesh(new THREE.PlaneGeometry(FS, FS),
    new THREE.MeshStandardMaterial({ color: S.C.floor, roughness: S.NEON ? 0.32 : 0.9, metalness: S.NEON ? 0.55 : 0 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const grid = new THREE.GridHelper(FS, O.floor ? FS / 4 : 80, S.C.grid, S.C.grid2); S.cell = O.floor ? 4 : 0.5;
  grid.position.y = 0.002; grid.material.transparent = true; grid.material.opacity = S.NEON ? 0.55 : 0.6; scene.add(grid);
  S.grid = grid;

  if (S.NEON) {                                   // far starfield above the horizon
    const n = 500, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * 60; p[i * 3 + 1] = 2 + Math.random() * 22; p[i * 3 + 2] = -14 - Math.random() * 20; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    S.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: S.C.star, size: O.floor ? 0.5 : 0.07, transparent: true, opacity: 0.8, fog: false }));
    if (O.floor) S.stars.scale.set(8, 6, 8);
    scene.add(S.stars);
  }

  // post-processing: bloom only above 1.0 (neon) or 3.5 (studio: lit white surfaces reach ~2 and must not glow)
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const comp = S.composer = new EffectComposer(r, rt);
  comp.addPass(new RenderPass(scene, cam));
  S.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), S.NEON ? 0.6 : 0.5, S.NEON ? 0.45 : 0.3, S.NEON ? 1.0 : 3.5);
  comp.addPass(S.bloom);
  comp.addPass(new OutputPass());

  S.particles = S.makeParticles(900);
  S.tweens = [];
  S.trauma = 0; S.shakeOff = new THREE.Vector3();

  const stage = $('stage');
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    r.setSize(w, h, false); comp.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix();
    S.particles.mat.uniforms.scale.value = h * r.getPixelRatio() / 2;
  };
  new ResizeObserver(resize).observe(stage); resize();
  return true;
};

S.backdrop = function () {
  const c = document.createElement('canvas'); c.width = 64; c.height = 512;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, S.C.bg1); grd.addColorStop(0.55, S.C.bg0); grd.addColorStop(1, S.C.bg1);
  g.fillStyle = grd; g.fillRect(0, 0, 64, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};

/* board -> world */
S.at = (x, y, h = 0, v = new THREE.Vector3()) => v.set((x - W / 2) * S.K, h, (y - H / 2) * S.K);
/* world -> stage pixels (for HTML popups) */
S.toScreen = function (v) {
  const p = v.clone().project(S.camera), st = $('stage');
  return { x: (p.x + 1) / 2 * st.clientWidth, y: (1 - p.y) / 2 * st.clientHeight };
};

/* ---- materials by role ---- */
S.mat = function (role, o = {}) {
  const C = S.C;
  switch (role) {
    case 'hull':   return new THREE.MeshPhysicalMaterial({ color: C.hull, metalness: S.NEON ? 0.85 : 0.6, roughness: 0.28, clearcoat: 0.6, ...o });
    case 'dark':   return new THREE.MeshStandardMaterial({ color: S.NEON ? '#1b1f3f' : '#5b6270', metalness: 0.7, roughness: 0.4, ...o });
    case 'card':   return new THREE.MeshPhysicalMaterial({ color: C.card, metalness: S.NEON ? 0.1 : 0, roughness: S.NEON ? 0.55 : 0.3, clearcoat: S.NEON ? 0.25 : 1, clearcoatRoughness: S.NEON ? 0.5 : 0.15, ...o });
    case 'paint':  return new THREE.MeshStandardMaterial({ color: '#ff6a00', metalness: 0.3, roughness: 0.45, ...o });
    default:       return new THREE.MeshBasicMaterial({ color: S.col(C[role] || role), ...o });   // glow roles: accent, good, bad, info, bullet, cardEdge
  }
};
S.glow = role => S.mat(role);

/* ---- text cards: rounded slab + glowing rim + crisp text texture, always facing the camera ---- */
S._m = document.createElement('canvas').getContext('2d');
S.wrap = function (t, maxW, size, weight = 650) {
  const c = S._m; c.font = `${weight} ${size * S.TS}px ${S.FONT}`;
  const words = String(t).split(/\s+/), lines = []; let cur = '';
  for (const w of words) { const x = cur ? cur + ' ' + w : w; if (c.measureText(x).width > maxW * S.TS && cur) { lines.push(cur); cur = w; } else cur = x; }
  if (cur) lines.push(cur); return lines;
};
S.textTexture = function (lines, w, h, o = {}) {
  const size = o.size || 13, lh = o.lh || size * 1.32, pad = o.pad ?? 10;
  const cv = document.createElement('canvas'); cv.width = Math.ceil(w * S.TS); cv.height = Math.ceil(h * S.TS);
  const g = cv.getContext('2d'); g.scale(S.TS, S.TS);
  g.font = `${o.weight || 650} ${size}px ${S.FONT}`; g.fillStyle = o.color || S.C.text; g.textBaseline = 'middle';
  g.textAlign = o.align || 'left';
  const x = g.textAlign === 'center' ? w / 2 : pad, y0 = h / 2 - (lines.length - 1) * lh / 2;
  lines.forEach((l, i) => g.fillText(l, x, y0 + i * lh));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = S.renderer.capabilities.getMaxAnisotropy(); return t;
};
S.card = function (lines, w, h, o = {}) {
  const k = S.K, g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(w * k, h * k, 0.08, 3, 0.05), S.mat('card'));
  body.castShadow = true; g.add(body);
  const rimMat = S.mat('cardEdge', { transparent: true });
  const rim = new THREE.Mesh(new RoundedBoxGeometry(w * k + 0.05, h * k + 0.05, 0.04, 3, 0.06), rimMat);
  rim.position.z = -0.03; g.add(rim);
  const tex = S.textTexture(lines, w, h, o);
  const txt = new THREE.Mesh(new THREE.PlaneGeometry(w * k, h * k), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  txt.position.z = 0.0405; g.add(txt);
  g.quaternion.copy(S.camera.quaternion);       // billboard: text is never distorted
  g.userData = { body, rim, txt, w, h, base: S.col(S.C.cardEdge) };
  S.scene.add(g); return g;
};
/* tint the rim of a card: role name or null (back to normal); pulse 0..1 brightens it */
S.tone = function (card, role, pulse = 0) {
  const u = card.userData, c = role ? S.col(S.C[role]) : u.base.clone();
  u.rim.material.color.copy(c).multiplyScalar(1 + pulse * (S.NEON ? 0.9 : 0.15));
};
S.dispose = function (obj) {
  if (!obj) return;
  obj.traverse(o => { o.geometry?.dispose(); const m = o.material; if (m) { m.map?.dispose(); m.dispose(); } });
  obj.removeFromParent();
};

/* ---- the robot: shared figure of jump and hopper. userData: inner (squash/stretch), head, legs[2], arms[2] ---- */
S.makeBot = function () {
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
};

/* dress a robot: body colour and one of three hats (0 top hat, 1 mortarboard, 2 party cone; null = none) */
S.dress = function (bot, color, hat) {
  const body = bot.userData.inner.children[0]; body.material = body.material.clone(); body.material.color.set(color);
  if (hat == null) return bot;
  const g = new THREE.Group(), dark = S.mat('dark'); g.position.y = 0.21; bot.userData.head.add(g);
  const add = (geo, y, m = dark) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = true; g.add(o); };
  if (hat % 3 === 0) { add(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 24), 0.015); add(new THREE.CylinderGeometry(0.2, 0.22, 0.26, 24), 0.16); add(new THREE.CylinderGeometry(0.225, 0.225, 0.05, 24), 0.06, S.glow('accent')); }
  else if (hat % 3 === 1) { add(new THREE.BoxGeometry(0.62, 0.035, 0.62), 0.09); add(new THREE.CylinderGeometry(0.2, 0.22, 0.09, 20), 0.04); }
  else { add(new THREE.ConeGeometry(0.2, 0.42, 20), 0.21, S.mat('paint')); add(new THREE.SphereGeometry(0.05, 10, 8), 0.44, S.glow('info')); }
  return bot;
};

/* ---- particles: one shader-driven point cloud, per-point colour (HDR ok), size and fade ---- */
S.makeParticles = function (n) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 4), size = new Float32Array(n);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('rgba', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 300 } }, transparent: true, depthWrite: false,
    blending: S.NEON ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'attribute vec4 rgba; attribute float size; uniform float scale; varying vec4 vC;' +
      'void main(){ vC = rgba; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); if (a * vC.a < 0.01) discard; gl_FragColor = vec4(vC.rgb, vC.a * a); }',
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 5; S.scene.add(pts);
  const P = Array.from({ length: n }, () => ({ life: 0, max: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1, s: .1, grav: 0, drag: 0 }));
  let next = 0;
  return {
    mat,
    emit(p, c, o = {}) {                          // p: Vector3, c: THREE.Color (HDR ok)
      const q = P[next]; next = (next + 1) % n;
      const sp = o.speed ?? 2, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1) * (o.cone ?? 1);
      const dir = o.dir || [0, 1, 0];
      Object.assign(q, { life: o.life ?? (0.5 + Math.random() * 0.6), x: p.x, y: p.y, z: p.z, r: c.r, g: c.g, b: c.b, s: (o.size ?? 0.12) * (0.6 + Math.random() * 0.8),
        grav: o.grav ?? -5, drag: o.drag ?? 1.5,
        vx: (Math.sin(ph) * Math.cos(th) + dir[0]) * sp * (0.4 + Math.random()), vy: (Math.cos(ph) + dir[1]) * sp * (0.4 + Math.random()), vz: (Math.sin(ph) * Math.sin(th) + dir[2]) * sp * (0.4 + Math.random()) });
      q.max = q.life;
    },
    tick(dt) {
      for (let i = 0; i < n; i++) {
        const q = P[i];
        if (q.life > 0) {
          q.life -= dt; const f = Math.exp(-q.drag * dt);
          q.vx *= f; q.vz *= f; q.vy = q.vy * f + q.grav * dt;
          q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.02) { q.y = 0.02; q.vy *= -0.35; }
        }
        const a = q.life > 0 ? Math.min(1, q.life / q.max * 1.6) : 0;
        pos[i * 3] = q.x; pos[i * 3 + 1] = a ? q.y : -99; pos[i * 3 + 2] = q.z;
        col[i * 4] = q.r; col[i * 4 + 1] = q.g; col[i * 4 + 2] = q.b; col[i * 4 + 3] = a; size[i] = q.s * (0.5 + a * 0.5);
      }
      geo.attributes.position.needsUpdate = geo.attributes.rgba.needsUpdate = geo.attributes.size.needsUpdate = true;
    },
  };
};
S.burst = function (p, role, n = 40, o = {}) {
  const c = S.col(Array.isArray(role) ? role : S.C[role] || S.C.spark);
  n = reduceMotion ? Math.ceil(n / 3) : n;
  for (let i = 0; i < n; i++) S.particles.emit(p, c, o);
};

/* ---- shards: a card breaks into small tiles that fly, spin and fade ---- */
S.shatter = function (card, role, power = 1) {
  const u = card.userData, k = S.K, cols = 6, rows = Math.max(2, Math.round(u.h / 22));
  const w = u.w * k / cols, h = u.h * k / rows, base = S.col(S.C[role] || S.C.cardEdge);
  card.updateMatrixWorld();
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    if (reduceMotion && (i + j) % 3) continue;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.92, 0.06), (i + j) % 2 ? S.mat('card') : new THREE.MeshBasicMaterial({ color: base }));
    m.material.transparent = true; m.castShadow = true;
    m.position.set(-u.w * k / 2 + (i + .5) * w, -u.h * k / 2 + (j + .5) * h, 0).applyMatrix4(card.matrixWorld);
    m.quaternion.copy(card.quaternion);
    const out = m.position.clone().sub(card.position).normalize();
    const v = new THREE.Vector3(out.x * 2.5 + (Math.random() - .5) * 2, 2 + Math.random() * 3, out.z * 2 - 1.5 - Math.random() * 2).multiplyScalar(power);
    const spin = new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(14);
    S.scene.add(m);
    S.tween(0.9 + Math.random() * 0.4, (u2, dt) => {
      v.y -= 9 * dt; m.position.addScaledVector(v, dt);
      if (m.position.y < 0.03) { m.position.y = 0.03; v.y *= -0.3; v.x *= 0.6; v.z *= 0.6; spin.multiplyScalar(0.6); }
      m.rotation.x += spin.x * dt; m.rotation.y += spin.y * dt; m.rotation.z += spin.z * dt;
      m.material.opacity = 1 - Math.max(0, (u2 - 0.6) / 0.4);
    }, () => S.dispose(m));
  }
  S.dispose(card);
};

/* ---- expanding ring on the floor (pass line, impact) ---- */
S.ring = function (p, role, r = 1.2) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: S.col(S.C[role]), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.copy(p).setY(0.02); S.scene.add(m);
  S.tween(0.55, u => { const s = 0.1 + u * r; m.scale.set(s, s, s); m.material.opacity = 1 - u; }, () => S.dispose(m));
};

/* ---- tweens: fn(u 0..1, dt), done() ---- */
S.tween = function (dur, fn, done) { S.tweens.push({ t: 0, dur, fn, done }); };

/* ---- camera shake (trauma model), screen flash, floating text ---- */
S.shake = a => { if (!reduceMotion) S.trauma = Math.min(1, S.trauma + a); };
S.flash = kind => { if (reduceMotion) return; const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = kind; };
S.popup = function (text, worldPos, kind = 'good') {
  const p = S.toScreen(worldPos), d = document.createElement('div');
  d.className = 'pop ' + kind; d.textContent = text; d.style.left = p.x + 'px'; d.style.top = p.y + 'px';
  $('fx').appendChild(d); setTimeout(() => d.remove(), 1000);
};

S.tick = function (dt) {
  S.particles.tick(dt);
  for (let i = S.tweens.length - 1; i >= 0; i--) {
    const tw = S.tweens[i]; tw.t += dt; const u = Math.min(1, tw.t / tw.dur);
    tw.fn(u, dt); if (u >= 1) { S.tweens.splice(i, 1); tw.done && tw.done(); }
  }
  if (S.stars) S.stars.rotation.y += dt * 0.004;
  if (S.NEON && S.grid && !S.opt.floor) S.grid.position.z = (S.grid.position.z + dt * 0.25) % 0.5;   // slow forward drift: motion even in calm moments
  S.trauma = Math.max(0, S.trauma - dt * 1.8);
  const s = S.trauma * S.trauma * 0.22, t = performance.now() / 1000;
  S.shakeOff.set(s * Math.sin(t * 61), s * Math.sin(t * 47 + 1), s * Math.sin(t * 53 + 2));
};
/* camera = camHome + shake, looking at camLook. A game with a moving camera sets S.camHome / S.camLook in draw(). */
S.render = function () {
  S.camera.position.copy(S.camHome).add(S.shakeOff); S.camera.lookAt(S.camLook);
  S.composer.render();
};
/* moving worlds: floor, grid, key light (shadow), rim lights and stars travel with the focus point p */
S.follow = function (p) {
  const c = S.cell;
  S.floor.position.set(p.x, 0, p.z); S.grid.position.set(Math.round(p.x / c) * c, 0.002, Math.round(p.z / c) * c);
  S.key.target.position.copy(p); S.key.target.updateMatrixWorld(); S.key.position.copy(p).add(S.keyOff);
  if (S.rims) S.rims.position.copy(p); if (S.stars) S.stars.position.set(p.x, 0, p.z);
};
