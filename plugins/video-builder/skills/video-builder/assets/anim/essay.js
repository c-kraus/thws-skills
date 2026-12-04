/* Format Essay: building blocks for paper-collage scenes. Load after engine.js.
 *
 *   const { person, tag, cutout, tilt, drop, wobble, swing } = P;
 *   const a = person(null, { x: 700, y: 760, acc: 'halo' });       // figure standing on y (feet), centred on x
 *   E.scene('e02_people', 8, [T(.4, .9, drop(a)), T(2.0, .8, tilt(a.head, 0, -12))]);
 *
 * Everything is drawn in code (SVG and CSS). No photos or artwork from other videos;
 * public-domain images may be placed with cutout(..., '<img src="…">') from the working folder, never from the repo.
 * Static tilt uses the CSS `rotate` property, so it survives tweens that set `transform`.
 */
(function (g) {
  const { el, lerp, ease, clamp, centreAt } = E;
  const parts = [];                         // sub-parts moved by tilt(); reset before every frame
  E.onReset(() => parts.forEach(p => { p.style.transform = ''; }));

  // ---------- figures ----------
  const FILL = { ink: 'var(--ink)', stone: 'var(--stone)', orange: 'var(--o)', cream: 'var(--cream)' };
  const ACC = {
    halo: '<ellipse cx="100" cy="26" rx="46" ry="11" fill="none" stroke="var(--o)" stroke-width="9"/>',
    horns: '<path d="M64 64 L50 14 L86 50 Z M136 64 L150 14 L114 50 Z" fill="var(--o)"/>',
    hat: '<rect x="58" y="2" width="84" height="54" rx="4" fill="var(--ink)"/><rect x="36" y="50" width="128" height="12" rx="4" fill="var(--ink)"/>',
    cap: '<path d="M50 70 Q52 30 100 30 Q148 30 150 70 Z" fill="var(--stone)"/><rect x="44" y="64" width="124" height="10" rx="5" fill="var(--stone)"/>',
  };
  // person(parent, {x, y, h, fill, acc, label}) -> div with .head (tiltable) and .body; y = feet, h = height in px
  function person(parent, o = {}) {
    const h = o.h || 300, w = h * 200 / 320, fill = FILL[o.fill || 'ink'] || o.fill;
    const acc = o.acc ? ACC[o.acc] : '';
    const sw = 9;                            // white cut edge
    const e = el(parent, 'cut person', `<svg viewBox="-10 -10 220 340" width="${w * 1.1}" height="${h * 1.0625}" style="overflow:visible">
      <g class="body"><path d="M28 320 L28 224 Q28 162 100 162 Q172 162 172 224 L172 320 Z" fill="${fill}" stroke="var(--cream)" stroke-width="${sw}" paint-order="stroke"/></g>
      <g class="head" style="transform-box:fill-box;transform-origin:50% 100%">
        <circle cx="100" cy="102" r="54" fill="${fill}" stroke="var(--cream)" stroke-width="${sw}" paint-order="stroke"/>${acc}</g>
    </svg>`, { width: (w * 1.1) + 'px' });
    if (o.label) el(e, 'small', o.label, { left: '50%', top: (h * 1.07 + 10) + 'px', transform: 'translateX(-50%)' }, { visible: true });
    if (o.rot) e.style.rotate = o.rot + 'deg';
    e.head = e.querySelector('.head'); e.body = e.querySelector('.body');
    if (o.x !== undefined) { e.style.left = (o.x - w * 1.1 / 2) + 'px'; e.style.top = (o.y - h * 1.0625) + 'px'; }
    return e;
  }

  // tag(parent, html, {x, y, cls, rot}) -> paper slip centred on (x, y); cls 'o' = orange, 'k' = dark
  function tag(parent, html, o = {}) {
    const e = el(parent, 'tag cut ' + (o.cls || ''), html, o.css);
    if (o.rot) e.style.rotate = o.rot + 'deg';
    if (o.x !== undefined) centreAt(e, o.x, o.y);
    return e;
  }
  // cutout(parent, html, {x, y, rot, cls}) -> any drawn object (SVG, image) with the shared shadow
  function cutout(parent, html, o = {}) {
    const e = el(parent, 'cut ' + (o.cls || ''), html, o.css);
    if (o.rot) e.style.rotate = o.rot + 'deg';
    if (o.x !== undefined) centreAt(e, o.x, o.y);
    return e;
  }

  // ---------- tweens ----------
  const back = p => { const c = 1.6; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };   // slight overshoot
  // drop(e, dy, r): falls in from above (dy < 0) or rises from below, lands with a small bounce and settles its turn r
  const drop = (e, dy = -420, r = 6) => p => { e.style.opacity = p > 0 ? 1 : 0; const q = back(p);
    e.style.transform = `translateY(${lerp(dy, 0, q)}px) rotate(${lerp(r, 0, ease(p))}deg)`; };
  // swing(e, dx, r): slides in sideways like a paper cut-out pushed across the table
  const swing = (e, dx = -600, r = -8) => p => { e.style.opacity = p > 0 ? 1 : 0; const q = back(p);
    e.style.transform = `translateX(${lerp(dx, 0, q)}px) rotate(${lerp(r, 0, ease(p))}deg)`; };
  // away(e, dx, dy): pushed out of the frame
  const away = (e, dx = 900, dy = 0) => p => { const q = ease(p); e.style.transform = `translate(${dx * q}px,${dy * q}px) rotate(${8 * q}deg)`; e.style.opacity = p < 1 ? 1 : 0; };
  // tilt(part, a, b): turn a sub-part (e.g. figure.head) from a to b degrees; reset every frame
  const tilt = (part, a, b) => { if (!parts.includes(part)) parts.push(part); return p => { part.style.transform = `rotate(${lerp(a, b, ease(p))}deg)`; }; };
  // nod(part, amp, n): puppet nod or shake, back to rest at p = 1
  const nod = (part, amp = 8, n = 2) => { if (!parts.includes(part)) parts.push(part); return p => { part.style.transform = `rotate(${amp * Math.sin(2 * Math.PI * n * p) * (1 - p)}deg)`; }; };
  // wobble(e, amp): small jiggle of a whole cut-out (attention without a highlight box)
  const wobble = (e, amp = 4) => p => { e.style.transform = `rotate(${amp * Math.sin(2 * Math.PI * 2 * p) * (1 - p)}deg)`; };
  // rise(e): a bar or stack grows upwards from its bottom edge
  const rise = e => p => { e.style.opacity = p > 0 ? 1 : 0; e.style.transformOrigin = '50% 100%'; e.style.transform = `scaleY(${ease(p)})`; };
  // zoom(e, [x, y, s], [x, y, s]): camera-like move of a whole tableau group (same as E.place)
  const zoom = E.place;

  g.P = { person, tag, cutout, drop, swing, away, tilt, nod, wobble, rise, zoom, back };
})(window);
