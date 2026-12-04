/* ===== Arcade core v3: language, input, sound, run state, HTML overlays, main loop =====
   Game logic keeps working in a logical 2D board of W x H units (as in v2); stage.js maps it into 3D.
   Each game file defines: GT (strings), startGame(), update(dt), draw(dt), optional legend(). */
const W = 640, H = 480;
const $ = id => document.getElementById(id);
const reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
let slow = reduceMotion, muted = true;
const speedF = () => slow ? 0.6 : 1;

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};

const UI = {
  en: { score:'SCORE', lives:'LIVES', paused:'PAUSED', pauseHint:'press P to continue', feedback0:'Feedback appears here after every move.',
        soundOff:'🔇 Sound off', soundOn:'🔊 Sound on', slowOn:'🐢 Slow mode: on', slowOff:'🐢 Slow mode: off', start:'START', again:'PLAY AGAIN',
        win:'YOU WIN!', over:'GAME OVER', best:'Best', accuracy:'Accuracy', highScore:'High score', newHigh:'★ NEW HIGH SCORE ★',
        review:'Review: what to remember', flawless:'Flawless run. No mistakes to review.', langBtn:'Deutsch', pauseKey:'P = pause',
        look:{ neon:'🎨 Look: Neon', studio:'🎨 Look: Studio' }, streak:'STREAK', noGl:'This game needs WebGL (a current browser with graphics acceleration).',
        pad:{ left:'Move left', right:'Move right', up:'Up', down:'Down', fire:'Fire' }, fireLabel:'FIRE' },
  de: { score:'PUNKTE', lives:'LEBEN', paused:'PAUSE', pauseHint:'P drücken zum Weiterspielen', feedback0:'Hier erscheint nach jedem Zug die Rückmeldung.',
        soundOff:'🔇 Ton aus', soundOn:'🔊 Ton an', slowOn:'🐢 Langsam-Modus: an', slowOff:'🐢 Langsam-Modus: aus', start:'START', again:'NOCH MAL',
        win:'GEWONNEN!', over:'GAME OVER', best:'Bestwert', accuracy:'Treffer', highScore:'Highscore', newHigh:'★ NEUER HIGHSCORE ★',
        review:'Zum Wiederholen', flawless:'Fehlerfreier Durchgang. Nichts zu wiederholen.', langBtn:'English', pauseKey:'P = Pause',
        look:{ neon:'🎨 Look: Neon', studio:'🎨 Look: Studio' }, streak:'SERIE', noGl:'Dieses Spiel braucht WebGL (aktueller Browser mit Grafikbeschleunigung).',
        pad:{ left:'Nach links', right:'Nach rechts', up:'Hoch', down:'Runter', fire:'Schuss' }, fireLabel:'FEUER' },
};
const QS = new URLSearchParams(location.search);
let lang = (function () {
  const q = QS.get('lang'); if (q === 'de' || q === 'en') return q;
  const s = store.get('arcade-lang', ''); if (s === 'de' || s === 'en') return s;
  return ((navigator.language || 'en').toLowerCase().indexOf('de') === 0) ? 'de' : 'en';
})();
const U = k => UI[lang][k];
/* content of the current language; DATA[lang].as[GAME_TYPE] may override title, subtitle, keys for a second game type built from the same data file */
const _D = {};
const D = () => _D[lang] || (_D[lang] = Object.assign({}, DATA[lang], (DATA[lang].as || {})[GAME_TYPE]));
const G = k => GT[lang][k];

/* ---- sound: small synth (square blips, noise bursts), off by default ---- */
let ac = null, noiseBuf = null;
function audio() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return ac;
}
function beep(freq, dur, type, vol, slide) {
  if (muted) return;
  try {
    const a = audio(), t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur);
  } catch (e) {}
}
function noise(dur, vol, f) {
  if (muted) return;
  try {
    const a = audio(), t = a.currentTime, n = a.createBufferSource(), flt = a.createBiquadFilter(), g = a.createGain();
    n.buffer = noiseBuf; flt.type = 'lowpass'; flt.frequency.setValueAtTime(f || 2400, t); flt.frequency.exponentialRampToValueAtTime(120, t + dur);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(flt).connect(g).connect(a.destination); n.start(t); n.stop(t + dur);
  } catch (e) {}
}
const sfx = {
  good() { beep(660, .09, 'square', .04); setTimeout(() => beep(990, .14, 'square', .04), 70); },
  bad() { beep(220, .35, 'sawtooth', .05, 70); noise(.3, .12, 900); },
  shoot() { beep(1400, .08, 'square', .02, 500); },
  boom() { noise(.45, .18, 3000); beep(140, .3, 'sine', .08, 40); },
  pass() { beep(520, .1, 'triangle', .05, 780); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => beep(f, .16, 'square', .04), i * 110)); },
  lose() { [330, 262, 196, 147].forEach((f, i) => setTimeout(() => beep(f, .22, 'sawtooth', .04), i * 170)); },
};

/* ---- helpers ---- */
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, u) => a + (b - a) * u;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));   // frame-rate independent smoothing

/* ---- run state ---- */
const run = { state:'title', score:0, lives:3, streak:0, right:0, wrong:0, misses:[], hsKey:'' };
function resetRun() { Object.assign(run, { score:0, lives:3, streak:0, right:0, wrong:0, misses:[] }); setMsg('', ''); hud(); }
function award(base) { run.streak++; run.right++; const pts = base + Math.min(run.streak - 1, 5) * 10; run.score += pts; sfx.good(); hud(); return pts; }
function penalize(item, explanation) { run.lives--; run.streak = 0; run.wrong++; if (item) run.misses.push({ item, explanation }); sfx.bad(); hud(); }
function setMsg(kind, t) { const el = $('msg'); el.className = kind; el.textContent = t || U('feedback0'); }

let hudMid = '';
function hud(mid) {
  if (mid !== undefined) hudMid = mid;
  $('hScoreL').textContent = U('score');
  $('hScore').textContent = String(run.score).padStart(5, '0');
  $('hMid').innerHTML = esc(hudMid) + (run.streak > 1 ? ' &nbsp;<span class="streak">×' + Math.min(run.streak, 6) + '</span>' : '');
  $('hLives').innerHTML = '♥'.repeat(Math.max(run.lives, 0)) + '<i>' + '♥'.repeat(Math.max(3 - run.lives, 0)) + '</i>';
}
/* question panel over the stage (HTML, always readable): <div class="qt">question</div><div class="qa"><span>answer</span> x3</div>; chip classes cur | ok | no */
function qPanel(below) {
  if (!$('qpStyle')) { const st = document.createElement('style'); st.id = 'qpStyle'; st.textContent =
    '.qp{left:12px;right:12px;top:52px;background:var(--panel);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid var(--line);border-radius:14px;padding:10px 12px;text-align:center}' +
    '.qp[hidden]{display:none}.qp .qt{font-weight:800;font-size:clamp(14px,2.5vw,18px);line-height:1.3;margin-bottom:8px}' +
    '.qp .qa{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.qp .qa span{border:2px solid var(--line);border-radius:10px;padding:6px 4px;font-weight:700;font-size:clamp(12px,2.1vw,15px);line-height:1.2;display:flex;align-items:center;justify-content:center;min-height:38px;transition:all .15s}' +
    '.qp .qa span.cur{border-color:var(--o);box-shadow:0 0 0 2px var(--o),0 0 18px rgba(255,106,0,.45);transform:translateY(2px) scale(1.03)}' +
    '.qp .qa span.ok{background:var(--good);border-color:var(--good);color:#04130a}.qp .qa span.no{background:var(--bad);border-color:var(--bad);color:#fff}';
    document.head.appendChild(st); }
  const q = document.createElement('div'); q.className = 'ui qp'; q.hidden = true; $('stage').appendChild(q); return dockPanel(q, below);
}
/* phones: a panel over the small stage covers the game, so below 560 px it moves under the stage (always = true: on every screen) */
const isNarrow = () => $('stage').clientWidth < 560;
function dockPanel(q, always) {
  const st = $('stage'), place = () => { const under = always || isNarrow(); if (under === (q.parentNode === st)) { if (under) { st.insertAdjacentElement('afterend', q); q.style.position = 'static'; q.style.marginTop = '10px'; } else { st.appendChild(q); q.style.position = ''; q.style.marginTop = ''; } } };
  new ResizeObserver(place).observe(st); place(); return q;
}
function banner(t) { const b = $('banner'); b.textContent = t; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

function showOverlay(html) { const o = $('overlay'); o.innerHTML = '<div class="ov">' + html + '</div>'; o.hidden = false; o.scrollTop = 0; $('hud').hidden = true; }
function hideOverlay() { $('overlay').hidden = true; $('hud').hidden = false; }
function langButtonHtml() { return '<button id="olang" class="btn alt" aria-label="Language / Sprache">🌐 ' + U('langBtn') + '</button>'; }
function bindLang(rerender) { const b = $('olang'); if (b) b.onclick = () => { setLang(lang === 'de' ? 'en' : 'de'); rerender(); }; }

function endRun(won, sub) {
  run.state = 'end';
  const best = parseInt(store.get(run.hsKey, '0'), 10) || 0;
  const isBest = run.score > best; if (isBest) store.set(run.hsKey, String(run.score));
  const total = run.right + run.wrong, acc = total ? Math.round(100 * run.right / total) : 0;
  const render = () => {
    let review = '';
    if (run.misses.length) review = '<div class="review"><h3>' + U('review') + '</h3><ul>' + run.misses.map(m => '<li><b>' + esc(m.item) + '</b>' + esc(m.explanation) + '</li>').join('') + '</ul></div>';
    else if (won) review = '<p class="sub">' + U('flawless') + '</p>';
    showOverlay('<h2 class="' + (won ? 'win' : 'lose') + '">' + (won ? U('win') : U('over')) + '</h2>' + (sub ? '<p class="sub">' + esc(sub) + '</p>' : '') +
      (isBest ? '<p class="newhs">' + U('newHigh') + '</p>' : '') +
      '<div class="stats"><div class="stat hot"><b>' + run.score + '</b><span>' + U('score') + '</span></div>' +
      '<div class="stat"><b>' + acc + '%</b><span>' + U('accuracy') + '</span></div>' +
      '<div class="stat"><b>' + Math.max(best, run.score) + '</b><span>' + U('best') + '</span></div></div>' + review +
      '<div class="btns"><button id="again" class="btn">' + U('again') + '</button>' + langButtonHtml() + '</div>');
    $('again').onclick = () => { hideOverlay(); startGame(); }; bindLang(render); $('again').focus();
  };
  won ? sfx.win() : sfx.lose();
  render();
}

/* ---- input ---- */
const keys = {}, pressed = {};
function press(k) { if (!keys[k]) pressed[k] = true; keys[k] = true; }
function release(k) { keys[k] = false; }
const KEYMAP = { ArrowLeft:'left', ArrowRight:'right', ArrowUp:'up', ArrowDown:'down', ' ':'fire', a:'left', d:'right', w:'up', s:'down', p:'pause', P:'pause' };
addEventListener('keydown', e => { const k = KEYMAP[e.key]; if (!k) return; if (!$('overlay').hidden && e.key === ' ') return; e.preventDefault(); press(k); });
addEventListener('keyup', e => { const k = KEYMAP[e.key]; if (k && k !== 'pause') release(k); });
document.querySelectorAll('[data-k]').forEach(b => {
  const k = b.dataset.k, on = e => { e.preventDefault(); press(k); }, off = e => { e.preventDefault(); release(k); };
  b.addEventListener('touchstart', on, { passive:false }); b.addEventListener('touchend', off, { passive:false });
  b.addEventListener('mousedown', on); b.addEventListener('mouseup', off); b.addEventListener('mouseleave', off);
});
function took(k) { if (pressed[k]) { pressed[k] = false; return true; } return false; }

/* ---- static texts and toggles ---- */
function applyStatic() {
  document.documentElement.lang = lang;
  $('muteBtn').textContent = muted ? U('soundOff') : U('soundOn');
  $('slowBtn').textContent = slow ? U('slowOn') : U('slowOff');
  $('langBtn').textContent = '🌐 ' + U('langBtn');
  $('lookBtn').textContent = U('look')[S.look];
  $('hint').textContent = (D().keys ? D().keys + ' · ' : '') + U('pauseKey');
  $('pauseT').textContent = U('paused'); $('pauseH').textContent = U('pauseHint');
  $('legend').innerHTML = typeof legend === 'function' ? legend() : '';
  document.title = D().title;
  document.querySelectorAll('[data-k]').forEach(b => { const k = b.dataset.k; b.setAttribute('aria-label', U('pad')[k] || k); if (k === 'fire') b.textContent = GT[lang].fire || U('fireLabel'); });
  if (!$('msg').className) $('msg').textContent = U('feedback0');
  hud();
}
function setLang(l) { lang = l; store.set('arcade-lang', l); applyStatic(); }
$('muteBtn').onclick = () => { muted = !muted; applyStatic(); if (!muted) beep(880, .08); };
$('slowBtn').onclick = () => { slow = !slow; applyStatic(); };
$('lookBtn').onclick = () => { store.set('arcade-look', S.look === 'neon' ? 'studio' : 'neon'); const q = new URLSearchParams(location.search); q.delete('look'); q.set('lang', lang); location.search = q.toString(); };
$('langBtn').onclick = () => { setLang(lang === 'de' ? 'en' : 'de'); if (run.state !== 'title') { clearBoard(); setMsg('', ''); } startTitle(); };

/* ---- main loop ---- */
let last = 0;
function step(dt) {
  if (took('pause') && (run.state === 'play' || run.state === 'paused')) { run.state = run.state === 'play' ? 'paused' : 'play'; $('pause').hidden = run.state !== 'paused'; }
  if (run.state === 'play') update(dt);
  if (run.state !== 'paused') S.tick(dt);
  draw(run.state === 'paused' ? 0 : dt);
  S.render();
  for (const k in pressed) pressed[k] = false;
}
function frame(t) { const dt = Math.min((t - last) / 1000 || 0, 0.05); last = t; step(dt); requestAnimationFrame(frame); }
function clearBoard() { if (typeof resetBoard === 'function') resetBoard(); run.state = 'title'; $('pause').hidden = true; }
function startTitle() {
  run.state = 'title';
  const best = parseInt(store.get(run.hsKey, '0'), 10) || 0;
  showOverlay('<h1>' + esc(D().title) + '</h1><p class="sub">' + esc(D().subtitle) + '</p>' + G('rules') +
    '<p class="best">' + U('highScore') + ': ' + best + '</p><div class="btns"><button id="go" class="btn">' + U('start') + '</button>' + langButtonHtml() + '</div>');
  $('go').onclick = () => { hideOverlay(); startGame(); }; bindLang(startTitle); $('go').focus();
  applyStatic();
}
function boot() {
  run.hsKey = GAME_KEY.endsWith(GAME_TYPE) ? GAME_KEY : GAME_KEY.replace(/-[a-z]+$/, '') + '-' + GAME_TYPE;
  if (!S.init()) { $('view').innerHTML = '<div class="nogl">' + U('noGl') + '</div>'; return; }
  if (typeof setupScene === 'function') setupScene();
  startTitle();
  requestAnimationFrame(frame);
  // test hook: drive the game without requestAnimationFrame (hidden tabs, headless checks)
  window.ARCADE = { run, step, start: () => { hideOverlay(); startGame(); }, keys, pressed, S, get game() { return typeof testState === 'function' ? testState() : {}; } };
}
