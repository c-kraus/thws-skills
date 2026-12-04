// ===================== model-builder kit: film =====================
// Shots as functions of time: camera, model time, exploded view, overlays. Contract of the video-builder:
// window.SCENES = [{ name, dur, last }], window.render(s, t), URL ?s=&t=, rendered by capture.py at 1920x1080, 30 fps.
//
// shot = {
//   name:'s03_ansaugen',                      // clip name; narration in T.say[name], caption in T.lower[name]
//   dur:6,                                    // optional: otherwise from the narration (words / WPS - 0.6 s)
//   t:(u, g) => modelTime,                    // optional: otherwise M.film.clock(g), g = seconds since film start
//   ex:u => 0..1,                             // exploded view (optional, default 0)
//   cam:(u, mt) => ({ pos:[x,y,z], target:[x,y,z] }),
//   ap:1.2,                                   // depth of field (Kino only), 0 = sharp
//   settle:0.8,                               // share of dur after which the camera rests (-> 'last' for studio.py)
//   title:true, chip:k | 'auto', lower:true, panel:true, chart:true,   // overlays
//   fly:[{ id:'h1', from:[x,y,z] | Object3D | element | (mt) => one of these, at:'word' | ['word', n] | u, delay:0, dur:0.7 }],
//                                             // a number flies from the model into the formula slot K.slot(id, ...) of the panel
//   sfx:[[at, kind, delay, dur], ...],         // sound cues for what the eye follows in the model (at as in fly, delay in s):
//                                             // 'forward' / 'backward' (signal runs through), 'tick', 'pop', 'result', 'hit', 'swish'
// }
// u runs 0..1 over the shot. K.cue(name, 'word') gives the u at which the voice says that word.
// window.filmEvents() lists the sound cues of the whole film: camera moves, new formula lines (a line with an orange
// result: 'result'), values changing in a line, flights, chapters, title, and the shots' own sfx. Labels in the model
// make no sound by themselves (most are small; the eye is elsewhere). video-builder/scripts/sound.py plays them.

K.WPS = { de:2.3, en:2.8 };                                          // words per second of the cloned voice
const words = s => (s || '').replace(/<[^>]+>/g, '').split(/\s+/).filter(Boolean);
const norm = w => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

K.film = function (M) {
  const T = K.T, wps = (M.wps || {})[K.lang] || K.WPS[K.lang] || 2.5;
  const shots = M.shots;
  for (const S of shots) {
    const say = (T.say || {})[S.name];
    if (S.dur == null) {
      if (!say) throw new Error(`shot ${S.name}: no dur and no narration in T.say`);
      S.dur = Math.max(2.5, Math.round((words(say).length / wps - 0.6) * 10) / 10);
    }
  }
  let acc = 0; const start = shots.map(S => { const a = acc; acc += S.dur; return a; });
  K.filmLength = acc;
  K.shotStart = name => start[shots.findIndex(q => q.name === name)];   // film seconds at which a shot begins
  window.SCENES = shots.map(S => ({ name:S.name, dur:S.dur, last:Math.round(S.dur * (S.settle ?? 0.8) * 10) / 10 }));

  // u at which the voice says `word` (prefix match, n-th occurrence) in shot `name`
  K.cue = function (name, word, n = 1) {
    const S = shots.find(q => q.name === name), w = words((T.say || {})[name]).map(norm), key = norm(word);
    let k = -1; for (let i = 0, seen = 0; i < w.length; i++) if (w[i].startsWith(key) && ++seen === n) { k = i; break; }
    if (k < 0) { console.warn(`cue '${word}' not in ${name}`); return 0.5; }
    return K.clamp(k / wps / 1.04 / S.dur, 0.02, 0.98);
  };

  const atU = (S, a) => typeof a === 'number' ? a : Array.isArray(a) ? K.cue(S.name, a[0], a[1]) : K.cue(S.name, a);
  const flights = S => (S.fly || []).map(f => { const t0 = atU(S, f.at ?? 0) * S.dur + (f.delay || 0); return { ...f, t0, t1:t0 + (f.dur || 0.7) }; });

  const $ = id => document.getElementById(id);
  const fTitle = $('fTitle'), fChip = $('fChip'), fLower = $('fLower'), fPanel = $('fPanel'), fChart = $('fChart');
  fTitle.innerHTML = `<h1>${T.title || ''}</h1><p>${T.sub || ''}</p>`;
  const chartCard = (M.cards || [])[M.film?.chart ?? 0];
  if (chartCard) fChart.querySelector('h5').textContent = T[chartCard.title] || chartCard.title;
  const inOut = (t, dur, a = 0.35, b = 0.35, s0 = 0.3) => Math.min(K.smooth(s0, s0 + a, t), 1 - K.smooth(dur - b, dur, t));

  window.render = function (s, t) {
    K.lastRender = [s, t];
    const S = shots[s], u = K.clamp(t / S.dur), g = start[s] + t;
    const mt = S.t ? S.t(u, g) : M.film.clock(g), e = S.ex ? S.ex(u) : 0; K.lastMt = mt;
    M.pose(mt, e, { film:true, shot:S.name, u });
    K.fadeLabels(e);
    const c = S.cam(u, mt);
    K.camera.position.set(...c.pos); K.controls.target.set(...c.target); K.camera.lookAt(...c.target);
    if (S.fov && K.camera.fov !== S.fov) { K.camera.fov = S.fov; K.camera.updateProjectionMatrix(); }
    K.dof(S.ap || 0);
    fTitle.style.opacity = S.title ? Math.min(K.smooth(0.4, 1.2, t), 1 - K.smooth(S.dur - 1.8, S.dur - 1.0, t)) : 0;
    if (S.chip !== undefined) {
      const k = S.chip === 'auto' ? M.chip(mt) : S.chip;
      fChip.innerHTML = `<span class="n">${k + 1}</span>${T.chapters[k]}`; fChip.style.opacity = inOut(t, S.dur, 0.3, 0.25, 0.1);
    } else fChip.style.opacity = 0;
    const low = (T.lower || {})[S.name];
    if (S.lower && low) { fLower.innerHTML = low; fLower.style.opacity = inOut(t, S.dur, 0.4, 0.3, 0.5); } else fLower.style.opacity = 0;
    const ph = S.panel ? M.panel(mt, S.name) : '';
    if (ph) fPanel.innerHTML = ph;
    fPanel.style.opacity = ph ? inOut(t, S.dur, 0.3, 0.25, 0.2) : 0;     // no empty box while the panel has nothing to say
    fChart.style.opacity = S.chart ? K.smooth(1.0, 1.8, t) : 0;
    if (S.chart && chartCard) chartCard.draw(fChart.querySelector('canvas'), mt, true);
    if (!K.dry) K.draw();
    fly(S, t, mt);                                                  // after draw: the 3D labels have their screen positions
  };

  // flying numbers: the slot in the formula stays empty until its number has arrived from the model
  const fFly = document.createElement('div'); fFly.className = 'ffly'; document.querySelector('.film-ui').appendChild(fFly);
  const v3 = new THREE.Vector3();
  function startPoint(f, mt) {
    let p = typeof f.from === 'function' ? f.from(mt) : f.from;
    if (p && p.isObject3D) p = p.getWorldPosition(v3).toArray();     // e.g. the CSS2DObject of a label, visible or not
    if (p instanceof Element) { const r = p.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
    const r = K.renderer.domElement.getBoundingClientRect(); v3.set(...p).project(K.camera);
    return [r.left + (v3.x + 1) / 2 * r.width, r.top + (1 - v3.y) / 2 * r.height];
  }
  function fly(S, t, mt) {
    fFly.innerHTML = '';
    for (const f of flights(S)) {
      const el = fPanel.querySelector(`[data-fly="${f.id}"]`);
      if (!el) continue;
      const p = K.clamp((t - f.t0) / (f.t1 - f.t0));
      el.style.visibility = p < 1 ? 'hidden' : '';
      const glow = p >= 1 ? 1 - K.smooth(f.t1, f.t1 + 0.6, t) : 0;
      el.style.textShadow = glow > 0.01 ? `0 0 .5em rgba(255,106,0,${glow})` : '';
      if (p <= 0 || p >= 1 || +fPanel.style.opacity < 0.05) continue;
      const [x0, y0] = startPoint(f, mt), r = el.getBoundingClientRect(), x1 = r.left + r.width / 2, y1 = r.top + r.height / 2;
      const e = K.ease(p), lift = -0.18 * Math.hypot(x1 - x0, y1 - y0) * Math.sin(Math.PI * e);
      const d = document.createElement('div');
      d.innerHTML = `<span class="katex" style="font-size:1em">${el.innerHTML}</span>`;
      d.style.fontSize = getComputedStyle(el).fontSize;
      d.style.left = K.lerp(x0, x1, e) + 'px'; d.style.top = K.lerp(y0, y1, e) + lift + 'px';
      d.style.transform = `translate(-50%,-50%) scale(${1 + 0.35 * Math.sin(Math.PI * e)})`;
      d.style.opacity = K.smooth(0, 0.12, p);
      fFly.appendChild(d);
    }
  }

  // sound cues of the whole film, from a dry run (no drawing) at `fps` samples per second
  window.filmEvents = function (fps = 10) {
    K.dry = true;
    const ev = [], add = (s, t, kind, x = {}) => ev.push({ s, name:shots[s].name, t:Math.round(t * 100) / 100, kind, ...x });
    let chip = null, prev = null;                                   // prev carries over: a line kept across a cut is not new
    shots.forEach((S, s) => {
      let move = null; const last = {};
      const once = (t, kind, gap = 0.35) => { if (t - (last[kind] ?? -9) >= gap) { add(s, t, kind); } last[kind] = t; };
      const n = Math.ceil(S.dur * fps);
      for (let i = 0; i <= n; i++) {
        const t = Math.min(i / fps, S.dur);
        window.render(s, t);
        const cam = K.camera.position.clone(), tg = K.controls.target.clone();
        const ph = S.panel ? M.panel(K.lastMt, S.name) : '', lines = ph ? fPanel.children.length : 0, html = ph || '';
        if (prev) {
          if (i > 0) {
            const v = (cam.distanceTo(prev.cam) + tg.distanceTo(prev.tg)) * fps / Math.max(0.5, cam.distanceTo(tg));
            if (v > 0.04 && !move) move = { t0:prev.t, peak:v };
            if (move) move.peak = Math.max(move.peak, v);
            if (v <= 0.04 && move) { add(s, move.t0, 'move', { dur:Math.round((t - move.t0) * 100) / 100, peak:Math.round(move.peak * 100) / 100 }); move = null; }
            const fresh = lines > prev.lines ? [...fPanel.children].slice(prev.lines).map(c => c.outerHTML).join('') : '';
            const hot = h => /ff6a00|class="[^"]*\bhot\b/.test(h);
            if (lines > prev.lines) once(t, hot(fresh) ? 'result' : 'pop');   // no cues on the cut itself
            else if (html !== prev.html && prev.html && html && !prev.panelMoving) once(t, hot(html) && !hot(prev.html) ? 'result' : 'tick');
          }
        }
        prev = { t, cam, tg, lines, html, panelMoving:prev && html !== prev.html && prev.html !== '' };
      }
      if (move) add(s, move.t0, 'move', { dur:Math.round((S.dur - move.t0) * 100) / 100, peak:Math.round(move.peak * 100) / 100 });
      if (S.title) add(s, 0.4, 'title');
      const k = S.chip === undefined ? null : S.chip === 'auto' ? M.chip(S.t ? S.t(0, start[s]) : M.film.clock(start[s])) : S.chip;
      if (k !== null && k !== chip) add(s, 0.1, 'chapter');
      chip = k ?? chip;
      for (const f of flights(S)) { add(s, f.t0, 'swish', { dur:f.t1 - f.t0 }); add(s, f.t1, 'land'); }
      for (const [a, kind, d = 0, dur] of S.sfx || []) add(s, atU(S, a) * S.dur + d, kind, dur ? { dur } : {});
    });
    K.dry = false; window.render(0, 0);
    return ev.sort((a, b) => a.s - b.s || a.t - b.t);
  };

  // browser preview of the whole film (?mode=film)
  K.filmPreview = function (dt) {
    K.filmT = ((K.filmT || 0) + dt) % K.filmLength;
    let t = K.filmT, s = 0; while (t > shots[s].dur) { t -= shots[s].dur; s++; }
    window.render(s, t);
  };
};
