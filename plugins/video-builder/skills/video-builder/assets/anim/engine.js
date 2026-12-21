/* THWS video engine: deterministic animation, render(scene, t).
 *
 * Every frame is a pure function of (scene, t): render() resets the stage,
 * applies all tweens of earlier scenes at their end state and the tweens of
 * the current scene at time t. That makes frame-by-frame capture exact and
 * lets you jump to any moment (?s=3&t=4.5) while building.
 *
 * Usage in a template:
 *   const { el, fmt, T, fade, slideIn, count, ... } = E;
 *   const title = el(null, 'h1', 'Depreciation');
 *   E.scene('r01_given', 5, [T(.3, .8, fade(title))]);
 *   E.start();
 */
(function (g) {
  const stage = document.getElementById('stage');
  const LOC = document.documentElement.lang || 'en-GB';
  const items = [];          // every element created via el()
  const resetHooks = [];
  const afterHooks = [];      // run after every render(), e.g. to redraw an SVG chart from state
  const SC = [];

  // ---------- numbers ----------
  const fmt = (n, d = 0) => {
    const s = Math.abs(n).toLocaleString(LOC, { minimumFractionDigits: d, maximumFractionDigits: d });
    return (n < 0 ? '−' : '') + s;   // typographic minus
  };

  // ---------- elements ----------
  // el(parent, cls, html, css, opt)  parent null = stage; opt.visible = shown from the start
  function el(parent, cls, html, css, opt = {}) {
    const e = document.createElement(opt.tag || 'div');
    if (cls) e.className = cls;
    if (html !== undefined && html !== null) e.innerHTML = html;
    if (!opt.flow) e.style.position = 'absolute';
    if (css) Object.assign(e.style, css);
    (parent || stage).appendChild(e);
    e._base = { opacity: opt.visible ? '1' : '0', transform: e.style.transform || '' };
    items.push(e);
    return e;
  }
  // SVG layer for connector lines; line(x1,y1,x2,y2) returns a <line> drawn by draw()
  let svg = null;
  function line(x1, y1, x2, y2, css = {}) {
    if (!svg) {
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'lines'); stage.insertBefore(svg, stage.firstChild);
    }
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    Object.entries({ x1, y1, x2, y2 }).forEach(([k, v]) => l.setAttribute(k, v));
    l.setAttribute('stroke', css.stroke || '#bbb'); l.setAttribute('stroke-width', css.width || 4);
    l.setAttribute('stroke-linecap', 'round');
    const len = Math.hypot(x2 - x1, y2 - y1);
    l._len = len; l.style.strokeDasharray = len; svg.appendChild(l);
    l._base = { opacity: '0', transform: '' }; items.push(l);
    return l;
  }
  // centre of an element in stage coordinates (works while it is still invisible)
  function centre(e) { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, l: r.left, t: r.top, r: r.right, b: r.bottom }; }
  // position an element by its centre
  function centreAt(e, x, y) { e.style.left = (x - e.offsetWidth / 2) + 'px'; e.style.top = (y - e.offsetHeight / 2) + 'px'; }

  // ---------- tweens ----------
  const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
  const ease = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const lerp = (a, b, p) => a + (b - a) * p;
  const T = (start, dur, fn) => ({ start, dur, fn });
  const remember = e => { if (e._html0 === undefined) e._html0 = e.innerHTML; };

  const fade = (e, a = 0, b = 1) => p => { e.style.opacity = lerp(a, b, p); };
  const fadeOut = e => fade(e, 1, 0);
  const dim = (e, to = .3) => p => { e.style.opacity = lerp(1, to, p); };
  const slideIn = (e, dx = 0, dy = 0) => p => { const q = ease(p); e.style.opacity = p; e.style.transform = `translate(${lerp(dx, 0, q)}px,${lerp(dy, 0, q)}px)`; };
  const growX = e => p => { e.style.transformOrigin = '0 50%'; e.style.transform = `scaleX(${ease(p)})`; e.style.opacity = p > 0 ? 1 : 0; };
  const growY = e => p => { e.style.transformOrigin = '50% 0'; e.style.transform = `scaleY(${ease(p)})`; e.style.opacity = p > 0 ? 1 : 0; };
  // count(e, from, to, {dec, step, sel}) counts the text of e (or of e.querySelector(sel))
  const count = (e, a, b, o = {}) => { const tgt = o.sel ? e.querySelector(o.sel) : e; remember(tgt); const step = o.step || 1;
    return p => { e.style.opacity = 1; const v = p >= 1 ? b : Math.round(lerp(a, b, ease(p)) / step) * step; tgt.textContent = fmt(v, o.dec || 0); }; };
  // type(e) typewriter for plain text content
  const type = e => { remember(e); const full = e.textContent; return p => { e.style.opacity = 1; e.textContent = full.slice(0, Math.round(full.length * p)); }; };
  const setHTML = (e, html) => { remember(e); return p => { if (p > 0) e.innerHTML = html; }; };
  const flash = (e, a = .18) => p => { e.style.background = `rgba(255,106,0,${a * Math.sin(Math.PI * p)})`; };
  const mark = (e, a = .12) => p => { e.style.background = `rgba(255,106,0,${a * p})`; };
  const move = (e, from, to) => p => { const q = ease(p); e.style.opacity = p > 0 && p < 1 ? 1 : 0; e.style.left = lerp(from.x, to.x, q) + 'px'; e.style.top = lerp(from.y, to.y, q) + 'px'; };
  // place(e, [x,y,scale], [x,y,scale]) moves a whole group (transform-origin 0 0)
  const place = (e, a, b) => p => { const q = ease(p); e.style.transformOrigin = '0 0'; e.style.transform = `translate(${lerp(a[0], b[0], q)}px,${lerp(a[1], b[1], q)}px) scale(${lerp(a[2], b[2], q)})`; };
  const pulse = (e, amp = .08) => p => { e.style.transformOrigin = '50% 50%'; e.style.transform = `scale(${1 + amp * Math.sin(Math.PI * p)})`; };
  const pop = e => p => { const s = p < .7 ? lerp(.4, 1.08, p / .7) : lerp(1.08, 1, (p - .7) / .3); e.style.opacity = Math.min(1, p * 2); e.style.transformOrigin = '50% 50%'; e.style.transform = `scale(${s})`; };
  const flip = e => p => { e.style.opacity = p > 0 ? 1 : 0; e.style.transform = `perspective(800px) rotateY(${lerp(90, 0, ease(p))}deg)`; };
  const rotate = (e, a, b) => p => { e.style.transform = `rotate(${lerp(a, b, ease(p))}deg)`; };
  const draw = l => p => { l.style.opacity = p > 0 ? 1 : 0; l.style.strokeDashoffset = l._len * (1 - ease(p)); };
  const addClass = (e, c) => p => { e.classList.toggle(c, p > 0); (e._cls = e._cls || new Set()).add(c); };
  const call = fn => fn;   // custom tween: p => { ... }

  // ---------- scenes ----------
  // scene(name, dur, tweens): dur is the clip length in seconds; narration may run longer, the last frame holds
  function scene(name, dur, tw) { SC.push({ name, dur, tw }); return SC.length - 1; }
  function onReset(fn) { resetHooks.push(fn); }
  // afterRender(fn): fn() runs at the end of every render(); use it to draw SVG charts from state set by tweens
  function afterRender(fn) { afterHooks.push(fn); }
  function reset() {
    for (const e of items) {
      e.style.opacity = e._base.opacity; e.style.transform = e._base.transform; e.style.background = '';
      if (e._html0 !== undefined) e.innerHTML = e._html0;
      if (e._cls) e._cls.forEach(c => e.classList.remove(c));
      if (e._len !== undefined) e.style.strokeDashoffset = e._len;
    }
    resetHooks.forEach(f => f());
  }
  function render(s, t) {
    reset();
    for (let i = 0; i <= s && i < SC.length; i++)
      for (const tw of SC[i].tw) {
        if (i < s) tw.fn(1);
        else if (t >= tw.start) tw.fn(clamp((t - tw.start) / tw.dur));
      }
    afterHooks.forEach(f => f());
  }
  // check(): layout warnings for the current frame (visible elements only)
  function check() {
    const out = [];
    const vis = e => { let o = 1; for (let n = e; n && n !== document.body; n = n.parentElement) o *= +(getComputedStyle(n).opacity); return o > .02; };
    for (const e of items) {
      if (!(e instanceof HTMLElement) || !vis(e)) continue;
      const r = e.getBoundingClientRect(), id = (e.className || e.tagName) + ': ' + (e.textContent || '').trim().slice(0, 40);
      if (r.width && (r.left < -1 || r.top < -1 || r.right > 1921 || r.bottom > 1081)) out.push('outside frame  ' + id);
      if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible') out.push('text overflow  ' + id);
      if (e.classList.contains('one') && e.scrollWidth > e.clientWidth + 2) out.push('too long       ' + id);
    }
    return out;
  }
  function start() {
    // last = end of the last tween in the scene; studio.py warns when it sits too close to the end of the narration
    g.render = render; g.SCENES = SC.map(s => ({ name: s.name, dur: s.dur, last: Math.max(0, ...s.tw.map(w => w.start + w.dur)) }));
    const q = new URLSearchParams(location.search);
    render(+(q.get('s') ?? SC.length - 1), +(q.get('t') ?? 999));
  }

  // say(name): timing of a scene from the spoken audio (local path). Needs timing.js (written by tts.py) before engine use.
  //   const s = E.say('s02_schritt');  E.scene('s02_schritt', s.dur, [ s.tw('Abschreibung', .6, pop(box)) ]);
  // at(key): second at which the voice starts the word; key is a word or phrase of the script, 'word#2' = second occurrence.
  // tw(key, dur, fn, off): tween that starts at that word (off shifts it, negative = earlier).
  function say(name) {
    const nrm = w => w.toLowerCase().replace(/[^\p{L}\p{N}_]/gu, '');
    const sc = g.TIMING && g.TIMING.scenes[name];
    if (!sc) { console.error('say: no timing for scene ' + name + ' (run tts.py, load timing.js before the animation script)'); return { dur: 5, audio: 4.5, at: () => .3, tw: (k, d, fn) => T(.3, d, fn) }; }
    const words = sc.words.map(w => [nrm(w[0]), w[1]]);
    function at(key) {
      let [phrase, nth] = key.split('#'); nth = +(nth || 1);
      const want = phrase.trim().split(/\s+/).map(nrm).filter(Boolean);
      for (let i = 0; i + want.length <= words.length; i++)
        if (want.every((w, k) => words[i + k][0] === w) && --nth === 0) return words[i][1];
      console.error('say: "' + key + '" is not in the script of ' + name); return .3;
    }
    const tw = (key, d, fn, off = 0) => T(clamp(at(key) + off, .2, Math.max(.2, sc.dur - d - .1)), d, fn);
    return { dur: sc.dur, audio: sc.audio, at, tw };
  }

  // tex(parent, cls, src, css): element with a KaTeX formula (needs katex.min.js/.css in the page)
  function tex(parent, cls, src, css, opt) {
    const e = el(parent, cls, '', css, opt);
    if (g.katex) g.katex.render(src, e, { throwOnError: false }); else e.textContent = src;
    return e;
  }

  g.E = { stage, el, tex, afterRender, line, centre, centreAt, fmt, clamp, ease, lerp, T, fade, fadeOut, dim, slideIn, growX, growY, count, type, setHTML,
    flash, mark, move, place, pulse, pop, flip, rotate, draw, addClass, call, scene, say, onReset, render, check, start };
})(window);
