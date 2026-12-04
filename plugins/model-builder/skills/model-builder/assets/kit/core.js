// ===================== model-builder kit: core =====================
// Namespace K, maths helpers, mode/look/language, stage (renderer, studio, post-processing), materials.
// build.mjs concatenates core, parts, fx, chart, film, widget and the model into one module script;
// THREE and the addons are imported once above this file.

const K = {};

// ---------- maths ----------
K.rad = d => d * Math.PI / 180;
K.clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
K.smooth = (a, b, x) => { const t = K.clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
K.ease = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
K.easeIn = (u, k = 2.2) => Math.pow(K.clamp(u), k);
K.easeOut = (u, k = 2.2) => 1 - Math.pow(1 - K.clamp(u), k);
K.lerp = (a, b, u) => a + (b - a) * u;
K.lv = (a, b, u) => a.map((x, i) => K.lerp(x, b[i], u));            // lerp of arrays ([x,y,z])
K.win = (u, a, b) => K.clamp((u - a) / (b - a));                     // 0..1 inside the window [a, b] of u
K.wrap = (a, p) => ((a % p) + p) % p;

// ---------- kit texts (the model's i18n is merged over these) ----------
K.I18N = {
  de: { view:'Ansicht', explode:'Explosionsansicht', assemble:'Zusammenbauen', soundOn:'🔈 Ton', soundOff:'🔊 Ton',
        play:'▶ Start', pause:'❚❚ Pause', step:'Weiter ▸', speed:'Tempo', reset:'Neustart', jump:'Springen zu',
        hint:'Ziehen: drehen · Scrollen: zoomen · Teil anklicken', parts:{} },
  en: { view:'View', explode:'Exploded view', assemble:'Assemble', soundOn:'🔈 Sound', soundOff:'🔊 Sound',
        play:'▶ Play', pause:'❚❚ Pause', step:'Next ▸', speed:'Speed', reset:'Restart', jump:'Jump to',
        hint:'Drag: rotate · Scroll: zoom · Click a part', parts:{} },
};
const deepMerge = (a, b) => {
  const o = { ...a };
  for (const [k, v] of Object.entries(b || {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] ? deepMerge(a[k], v) : v;
  return o;
};

// ---------- setup: mode, look, language, stage, materials ----------
K.setup = function (M) {
  const Q = new URLSearchParams(location.search);
  K.Q = Q;
  K.FILM = Q.has('s') || Q.get('mode') === 'film';
  K.CAPTURE = Q.has('s');
  const look = Q.get('look') || window.MODEL_LOOK || M.look || 'basis';
  K.DARK = look === 'dark';
  K.KINO = K.DARK || look === 'kino';
  document.body.classList.toggle('film', K.FILM);
  document.body.classList.toggle('dark', K.DARK);

  K.lang = Q.get('lang') || document.documentElement.lang || 'de';
  if (!K.I18N[K.lang]) K.lang = 'de';
  document.documentElement.lang = K.lang;
  K.T = deepMerge(K.I18N[K.lang], (M.i18n || {})[K.lang] || (M.i18n || {}).de);
  const loc = K.lang === 'en' ? 'en-GB' : 'de-DE';
  K.nf = (v, d = 0) => new Intl.NumberFormat(loc, { minimumFractionDigits:d, maximumFractionDigits:d }).format(v);
  if (K.T.title) document.title = K.T.title.replace(/<[^>]+>/g, '');

  K.makeStage(M.stage || {});
  K.M = K.materials();
  if (window.katex) {                                                 // warm up the KaTeX fonts so capture.py waits for them
    const w = document.createElement('div'); w.style.cssText = 'position:absolute;left:-9999px;top:0';
    w.innerHTML = K.tex('\\frac{\\partial L}{\\partial w}\\,\\sigma(z)=\\tfrac{1}{2}(\\hat y-y)^2\\;\\eta\\,\\delta\\leftarrow\\mathbf{x}\\,\\text{Ab}', true);
    document.body.appendChild(w);
  }
};

// formula as HTML (KaTeX). build.mjs loads KaTeX when the model uses K.tex; without it the source text is shown.
K.tex = (src, display = false) => window.katex ? katex.renderToString(src, { throwOnError:false, displayMode:display, output:'html',
  trust:c => c.command === '\\htmlData', strict:false }) : src;
// target of a flying number in a formula (film.js, shot.fly): K.tex(String.raw`h_1 = ` + K.slot('h1', '0{,}54'))
K.slot = (id, src) => `\\htmlData{fly=${id}}{${src}}`;

K.makeStage = function (S) {
  const stage = K.stageEl = document.getElementById('stage');
  if (S.height && !K.FILM) stage.style.height = S.height + 'px';
  const renderer = K.renderer = new THREE.WebGLRenderer({ antialias:!K.KINO, preserveDrawingBuffer:K.CAPTURE });
  renderer.setPixelRatio(K.FILM ? 1 : Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (K.KINO) { renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = K.DARK ? 1.15 : 1.0; }
  document.getElementById('view').appendChild(renderer.domElement);
  K.labelRenderer = new CSS2DRenderer({ element:document.getElementById('labels') });

  const scene = K.scene = new THREE.Scene();
  const camera = K.camera = new THREE.PerspectiveCamera(K.FILM ? (S.filmFov || 30) : (S.fov || 35), 1.3, (S.clip || [0.05, 200])[0], (S.clip || [0.05, 200])[1]);
  const controls = K.controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = (S.dist || [1.2, 16])[0]; controls.maxDistance = (S.dist || [1.2, 16])[1];
  if (S.maxPolar) controls.maxPolarAngle = S.maxPolar;
  controls.enabled = !K.FILM;
  K.HOME = { pos:new THREE.Vector3(...(S.home?.pos || [3, 3, 7])), target:new THREE.Vector3(...(S.home?.target || [0, 1, 0])) };
  camera.position.copy(K.HOME.pos); controls.target.copy(K.HOME.target);

  const sh = { left:-6, right:6, top:6, bottom:-6, near:1, far:40, ...(S.shadow || {}) };
  const key = K.key = new THREE.DirectionalLight(0xffffff, K.KINO ? (K.DARK ? 2.6 : 2.2) : 1.8);
  key.position.set(...(S.keyPos || [4, 9, 6]));
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, sh);
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = K.KINO ? 5 : 4;
  scene.add(key);
  const ground = K.ground = new THREE.Mesh(new THREE.CircleGeometry(S.groundSize || 60, 64), new THREE.ShadowMaterial({ opacity:K.DARK ? 0.55 : K.KINO ? 0.16 : 0.12 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = S.ground ?? 0; ground.receiveShadow = true; scene.add(ground);

  if (K.KINO) {
    scene.background = studioBackdrop();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = K.DARK ? 0.55 : 0.8;
    const rim = new THREE.DirectionalLight(K.DARK ? 0xbcd4ff : 0xffffff, K.DARK ? 2.2 : 0.9); rim.position.set(-5, 4, -6); scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffffff, K.DARK ? 0.35 : 0.5); fill.position.set(-6, 2, 5); scene.add(fill);
    const rt = new THREE.WebGLRenderTarget(1, 1, { type:THREE.HalfFloatType, samples:4 });
    const composer = K.composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    K.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.4, 3.0);   // threshold above any lit surface: only HDR colours (>1) glow
    composer.addPass(K.bloom);
    K.bokeh = new BokehPass(scene, camera, { focus:6, aperture:0.0, maxblur:0.009 });
    K.bokeh.enabled = false;
    composer.addPass(K.bokeh);
    composer.addPass(new OutputPass());
  } else {
    scene.background = new THREE.Color('#ffffff');
    scene.add(new THREE.HemisphereLight(0xffffff, 0xbdbdbd, 1.6));
  }

  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h); K.labelRenderer.setSize(w, h); K.composer?.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage); resize();
};

function studioBackdrop() {                                         // soft radial studio gradient
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), grd = g.createRadialGradient(256, 210, 30, 256, 256, 380);
  if (K.DARK) { grd.addColorStop(0, '#30343b'); grd.addColorStop(1, '#0d0f12'); }
  else { grd.addColorStop(0, '#fbfbfb'); grd.addColorStop(1, '#dfe1e4'); }
  g.fillStyle = grd; g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// depth of field: aperture 0 = off; focus on the camera target
K.dof = function (ap) {
  if (!K.bokeh) return;
  K.bokeh.enabled = ap > 0;
  K.bokeh.uniforms.focus.value = K.camera.position.distanceTo(K.controls.target);
  K.bokeh.uniforms.aperture.value = ap * 0.0025;
};

K.draw = function () {
  if (K.composer) K.composer.render(); else K.renderer.render(K.scene, K.camera);
  K.labelRenderer.render(K.scene, K.camera);
};

// ---------- materials: same roles in both looks, so a model can switch look ----------
// Basis: matte THWS greys, one orange. Kino: physically based metals, ceramics, section faces.
K.ORANGE = new THREE.Color('#ff6a00');
K.materials = function () {
  if (!K.KINO) {
    const S = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness:0.6, metalness:0, ...o });
    return {
      body:S('#c9c9c9'), cut:S('#efefef', { side:THREE.DoubleSide }), steel:S('#b4b4b4', { roughness:0.45 }),
      dark:S('#8a8a8a'), bright:S('#dedede', { side:THREE.DoubleSide, roughness:0.45 }), heat:S('#a39484'),
      ceramic:S('#f6f6f6', { roughness:0.35 }), accent:S('#ff6a00'), belt:S('#2b2b2b', { roughness:0.8 }),
      part:S('#f2f2f2'), frame:S('#8a8a8a'), glass:S('#dfe7ee', { transparent:true, opacity:0.35, depthWrite:false }),
    };
  }
  const P = o => new THREE.MeshPhysicalMaterial(o);
  return {
    body:P({ color:'#c7cbd1', metalness:0.55, roughness:0.48 }),
    cut:P({ color:K.DARK ? '#9aa1aa' : '#eef0f2', metalness:0.1, roughness:0.7, side:THREE.DoubleSide }),
    steel:P({ color:'#b9bec5', metalness:1.0, roughness:0.26 }),
    dark:P({ color:'#7c828b', metalness:1.0, roughness:0.38 }),
    bright:P({ color:'#dadde1', metalness:0.9, roughness:0.22, side:THREE.DoubleSide }),
    heat:P({ color:'#8e7a6a', metalness:1.0, roughness:0.45 }),
    ceramic:P({ color:'#f6f5f1', metalness:0, roughness:0.25, clearcoat:1, clearcoatRoughness:0.1 }),
    accent:P({ color:'#ff6a00', metalness:0.3, roughness:0.5 }),
    belt:P({ color:'#26282b', metalness:0, roughness:0.85 }),
    part:P({ color:'#eceef0', metalness:0.2, roughness:0.4 }),
    frame:P({ color:'#8f959d', metalness:0.8, roughness:0.4 }),
    glass:P({ color:'#ffffff', metalness:0, roughness:0.05, transmission:0.9, thickness:0.05, transparent:true, opacity:0.5 }),
  };
};
// highlighted variant of a material: the part the text is about right now
K.hot = function (base) {
  const m = base.clone();
  if (!K.KINO) { m.color.copy(K.ORANGE); return m; }
  m.color.lerp(K.ORANGE, 0.75); m.emissive = K.ORANGE.clone(); m.emissiveIntensity = 0.45; return m;
};
