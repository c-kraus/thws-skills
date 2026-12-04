// ===================== model-builder kit: widget + start =====================
// Builds the controls from the model description and runs the loop. Model time K.t advances with the speed slider.
//
// Model fields used here (all optional except build and pose):
//   speed:{ min, max, value, step, unit:'i18n key', rate:v => model units per second }   or rate: number
//   chapters:{ period, at:[t0, t1, ...] }  + T.chapters labels  + chip(t) -> current index   (jump buttons, step)
//   params:[{ key, label, min, max, step, get, set, unit, dec, hot:() => bool }]           (slider grid)
//   cards:[{ title, draw(canvas, t, big) } | { title, html(t) }]                           (side column)
//   hud(t) -> html, info(part, t) -> html | null, onPick(part), views:[{ label, view:() => ({ pos, target }) }]
//   sound:{ init(A), update(A, t, prevT, e) }, reset(), tick(dt, t) (per-frame hook, widget only)

K.flyTo = function (v, dur = 1.2) {
  K.tween = { t:0, dur, p0:K.camera.position.clone(), t0:K.controls.target.clone(),
              p1:new THREE.Vector3(...(v.pos.toArray ? v.pos.toArray() : v.pos)), t1:new THREE.Vector3(...(v.target.toArray ? v.target.toArray() : v.target)) };
};

K.widget = function (M) {
  const T = K.T, $ = id => document.getElementById(id);
  const btn = (parent, text, fn, cls = '') => { const b = document.createElement('button'); b.textContent = text; b.className = cls; b.onclick = fn; parent.appendChild(b); return b; };
  K.t = M.t0 || 0; let running = true, stepTarget = null, selected = null, explode = 0, explodeTarget = 0, audio = null;
  let rate = M.speed ? M.speed.rate(M.speed.value) : (M.rate ?? 1);
  $('hint').textContent = T.hint;

  // tools (top right): sound, exploded view, extra views, home view
  const tools = $('tools');
  const bSound = M.sound ? btn(tools, '', () => {
    if (!audio) { audio = K.audio(); M.sound.init(audio); }
    if (audio.on) { audio.ac.suspend(); audio.on = false; } else { audio.ac.resume(); audio.on = true; }
    ui();
  }) : null;
  const canExplode = Object.values(K.EX).some(v => v.some(x => x));
  const bExplode = canExplode ? btn(tools, '', () => {
    explodeTarget = explodeTarget ? 0 : 1; ui();
    const far = M.stage?.far || { pos:K.HOME.pos.clone().multiplyScalar(1.6), target:K.HOME.target };
    K.flyTo(explodeTarget ? far : K.HOME);
  }) : null;
  for (const v of M.views || []) btn(tools, T[v.label] || v.label, () => K.flyTo(v.view()));
  btn(tools, T.view, () => K.flyTo(K.HOME));

  // side column: chapter buttons, cards
  const side = $('side'), cards = [];
  let chapterBtns = [];
  if (M.chapters) {
    const c = document.createElement('div'); c.className = 'card'; c.innerHTML = `<h5>${T.jump}</h5><div class="chips"></div>`; side.appendChild(c);
    chapterBtns = T.chapters.map((name, k) => btn(c.querySelector('.chips'), `${k + 1} · ${name}`, () => {
      const P = M.chapters.period; K.t = Math.floor(K.t / P) * P + M.chapters.at[k] + 1e-3 * P; stepTarget = null; running = false; ui();
    }));
  }
  for (const cd of M.cards || []) {
    const c = document.createElement('div'); c.className = 'card';
    c.innerHTML = `<h5>${T[cd.title] || cd.title}</h5>` + (cd.draw ? '<canvas></canvas>' : '<div></div>');
    side.appendChild(c); cards.push({ ...cd, el:c.querySelector(cd.draw ? 'canvas' : 'div') });
  }
  if (!side.children.length) $('main').classList.add('solo');

  // bar: play, step, speed, reset
  const bar = $('bar');
  const bPlay = btn(bar, '', () => { running = !running; stepTarget = null; ui(); }, 'primary');
  if (M.chapters) btn(bar, T.step, () => {
    const P = M.chapters.period, base = Math.floor(K.t / P) * P;
    const next = [...M.chapters.at.map(a => base + a), ...M.chapters.at.map(a => base + P + a)].find(x => x > K.t + 1e-6);
    stepTarget = next + 1e-3 * P; running = true; ui();
  });
  let speedVal = null;
  if (M.speed) {
    const l = document.createElement('label'); l.textContent = T.speed; bar.appendChild(l);
    const r = document.createElement('input'); Object.assign(r, { type:'range', min:M.speed.min, max:M.speed.max, step:M.speed.step || 1, value:M.speed.value });
    speedVal = document.createElement('b'); bar.append(r, speedVal);
    r.oninput = () => { rate = M.speed.rate(+r.value); speedVal.textContent = `${K.nf(+r.value, M.speed.dec || 0)} ${T[M.speed.unit] || M.speed.unit || ''}`; };
    r.oninput();
  }
  if (M.reset) btn(bar, T.reset, () => { M.reset(); K.t = M.t0 || 0; selected = null; sliders.forEach(s => s.inp.value = s.p.get()); K.flyTo(K.HOME); ui(); });

  // parameter sliders
  const sliders = (M.params || []).map(p => {
    const w = document.createElement('div');
    w.innerHTML = `<label>${T[p.label] || p.label} <span></span></label><input type="range" min="${p.min}" max="${p.max}" step="${p.step}">`;
    const inp = w.querySelector('input'); inp.value = p.get();
    inp.oninput = () => { p.set(+inp.value); ui(); };
    $('sliders').appendChild(w); return { p, w, inp };
  });

  K.onPick(part => { selected = part; if (part) M.onPick?.(part); ui(); });

  const hud = $('hud'), info = $('info');
  function ui() {
    hud.innerHTML = M.hud ? M.hud(K.t) : '';
    if (M.chip) chapterBtns.forEach((b, k) => b.classList.toggle('on', k === M.chip(K.t)));
    bPlay.textContent = running && stepTarget === null ? T.pause : T.play;
    if (bExplode) bExplode.textContent = explodeTarget ? T.assemble : T.explode;
    if (bSound) { bSound.textContent = audio?.on ? T.soundOff : T.soundOn; bSound.classList.toggle('on', !!audio?.on); }
    sliders.forEach(({ p, w }) => { w.querySelector('span').textContent = `${K.nf(p.get(), p.dec ?? 1)} ${T[p.unit] || p.unit || ''}`; w.className = p.hot?.() ? 'hot' : ''; });
    cards.forEach(c => { if (c.html) c.el.innerHTML = c.html(K.t); });
    const own = selected && M.info ? M.info(selected, K.t) : null;
    if (own) { info.style.display = 'block'; info.innerHTML = own; }
    else if (selected && T.parts[selected]) { const [n, d] = T.parts[selected]; info.style.display = 'block'; info.innerHTML = `<h4>${n}</h4>${d}`; }
    else info.style.display = 'none';
  }
  K.ui = ui;

  let last = performance.now(), uiClock = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const before = K.t;
    if (running && explode < 0.01) {
      K.t += rate * dt;
      if (stepTarget !== null && K.t >= stepTarget) { K.t = stepTarget; stepTarget = null; running = false; ui(); }
    }
    explode += Math.sign(explodeTarget - explode) * Math.min(Math.abs(explodeTarget - explode), dt / 1.3);
    if (K.tween) {
      const tw = K.tween; tw.t += dt; const k = Math.min(1, tw.t / tw.dur), e2 = K.ease(k);
      K.camera.position.lerpVectors(tw.p0, tw.p1, e2); K.controls.target.lerpVectors(tw.t0, tw.t1, e2);
      if (k >= 1) K.tween = null;
    }
    const e = K.ease(explode);
    M.tick?.(dt, K.t);
    M.pose(K.t, e, { film:false });
    K.fadeLabels(e);
    if (audio?.on) M.sound.update(audio, K.t, before, e);
    cards.forEach(c => c.draw && c.draw(c.el, K.t, false));
    K.controls.update(); K.draw();
    uiClock += dt; if (uiClock > 0.1) { uiClock = 0; ui(); }
    requestAnimationFrame(frame);
  }
  ui(); requestAnimationFrame(frame);
};

// ---------- start: one call at the end of the bundle ----------
K.start = function (M) {
  K.setup(M);
  M.build(K);
  if (M.shots) K.film(M);
  K.loadAsset(M.asset, () => { if (K.CAPTURE && K.lastRender) window.render(...K.lastRender); });
  if (K.CAPTURE) {
    if (!M.shots) throw new Error('capture needs shots');
    window.render(+K.Q.get('s') || 0, +K.Q.get('t') || 0);
  } else if (K.FILM && M.shots) {
    let last = performance.now();
    const loop = now => { K.filmPreview(Math.min(0.1, (now - last) / 1000)); last = now; requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  } else K.widget(M);
  window.__model = { K, M };
};
