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
// }
// u runs 0..1 over the shot. K.cue(name, 'word') gives the u at which the voice says that word.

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

  const $ = id => document.getElementById(id);
  const fTitle = $('fTitle'), fChip = $('fChip'), fLower = $('fLower'), fPanel = $('fPanel'), fChart = $('fChart');
  fTitle.innerHTML = `<h1>${T.title || ''}</h1><p>${T.sub || ''}</p>`;
  const chartCard = (M.cards || [])[M.film?.chart ?? 0];
  if (chartCard) fChart.querySelector('h5').textContent = T[chartCard.title] || chartCard.title;
  const inOut = (t, dur, a = 0.35, b = 0.35, s0 = 0.3) => Math.min(K.smooth(s0, s0 + a, t), 1 - K.smooth(dur - b, dur, t));

  window.render = function (s, t) {
    K.lastRender = [s, t];
    const S = shots[s], u = K.clamp(t / S.dur), g = start[s] + t;
    const mt = S.t ? S.t(u, g) : M.film.clock(g), e = S.ex ? S.ex(u) : 0;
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
    K.draw();
  };

  // browser preview of the whole film (?mode=film)
  K.filmPreview = function (dt) {
    K.filmT = ((K.filmT || 0) + dt) % K.filmLength;
    let t = K.filmT, s = 0; while (t > shots[s].dur) { t -= shots[s].dur; s++; }
    window.render(s, t);
  };
};
