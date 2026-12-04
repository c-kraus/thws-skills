/* Adventure v3: small point-and-click story. The robot walks through a few rooms, looks at things, collects clues and talks to people.
   Learning sits in the talks: a person makes a claim and the player picks the reply, or asks for proof and the player picks the clue.
   DATA[lang] = { title, subtitle, keys, story: {
     intro, outro, start: roomId,
     goals: [{ until: flag, text }],                       // the first goal whose flag is not set is shown as "what to do next"
     items: { id: { name, icon, look } },                   // clues; owning an item also sets the flag of the same id
     rooms: [{ id, name, tint: 0-3,
       props:  [{ id, kind: desk|printer|plant|coffee|table|board|server|box|shelf|door, x, y, name, look, gives: itemId, sets: flag,
                  to: roomId, needs: flag, locked: text }],  // doors: to (+ needs/locked)
       people: [{ id, name, x, y, color, hat: 0-2, done: text, steps: [
                  { say: text } |
                  { wait: flag, text } |                                    // blocked with this line until the flag is set
                  { claim: text, options: [{label, ok, why} x3], reply, gives, sets, win } |
                  { needs: itemId, ask: text, prompt: text, why, reply, gives, sets, win } ] }] }] } }
   Board coordinates: x 40..600, y 60 (back wall) .. 440 (front). Props stand at the back wall (y ~ 70), people in the room (y 180..380).
   Wrong replies cost trust (the three hearts); a person who is through gives one heart back. */
const GT = {
  en: { rules: '<ul class="rules"><li>Tap on things and people: the robot walks there, looks, takes or talks.</li><li>In a talk, pick your reply. A weak reply costs <b>trust</b> (♥) and shows the rule.</li><li>Clues you find appear below the scene. Some people only move when you show the right clue.</li><li>Keys: arrows walk, space or Enter acts on the thing with the orange label. In talks: arrows choose, space or Enter confirms, or press 1 to 3.</li></ul>',
        fire:'OK', next:'Continue ▸', inv:'Clues', noInv:'none yet', goal:'Goal', found:'Found: ', right:'Right! ', wrong:'Weak reply. ', wrongItem:'That does not prove it. ', trust:'+1 ♥ trust',
        loseSub:'Nobody wants to talk to you any more.', life:'−1 ♥', tap:'tap a label or the floor', talk:'OK acts on the orange label', you:'You', idle:'Look around and talk to people.', begin:'LET\'S GO', brief:'📖 Story', how:'Look around, talk to people and collect clues. Tap 📖 below the scene to read this again.', tip:'💡 Hint', far:'Nothing in reach. Walk up to something first.' },
  de: { rules: '<ul class="rules"><li>Tippe auf Dinge und Figuren: Der Roboter geht hin, sieht nach, nimmt mit oder redet.</li><li>Im Gespräch wählst du deine Antwort. Eine schwache Antwort kostet <b>Vertrauen</b> (♥) und zeigt die Regel.</li><li>Gefundene Hinweise stehen unter der Szene. Manche Figuren bewegen sich erst, wenn du den richtigen Hinweis vorlegst.</li><li>Tasten: Pfeile gehen, Leertaste oder Enter handelt mit dem orange markierten Ding. Im Gespräch: Pfeile wählen, Leertaste oder Enter bestätigt, oder 1 bis 3 drücken.</li></ul>',
        fire:'OK', next:'Weiter ▸', inv:'Hinweise', noInv:'noch keine', goal:'Ziel', found:'Gefunden: ', right:'Richtig! ', wrong:'Schwache Antwort. ', wrongItem:'Das belegt es nicht. ', trust:'+1 ♥ Vertrauen',
        loseSub:'Mit dir will niemand mehr reden.', life:'−1 ♥', tap:'Schild oder Boden antippen', talk:'OK handelt mit dem orangen Schild', you:'Du', idle:'Sieh dich um und rede mit den Leuten.', begin:'LOS GEHT\'S', brief:'📖 Geschichte', how:'Sieh dich um, rede mit den Leuten und sammle Hinweise. Mit 📖 unter der Szene liest du das hier noch einmal.', tip:'💡 Tipp', far:'Nichts in Reichweite. Geh erst zu etwas hin.' },
};
const SPEED = 300, X0 = 40, X1 = 600, Y0 = 132, Y1 = 440, PR = 16, REACH = 26;
const RAD = { desk: 60, printer: 42, plant: 28, coffee: 46, table: 56, server: 46, box: 42, shelf: 54 };      // furniture is solid: circle radius in board units
const TINT = S => S.NEON ? ['#141a4a', '#2a1642', '#0d2b33', '#33200f'] : ['#dfe6f1', '#efe6de', '#dfece6', '#f1e9d6'];
let story, room, roomG, hs, me, pl, flags, inv, prog, dlg, qp, tagBox, seen, wait, goHs, speaker, focus, introOpen;
const _ray = new THREE.Raycaster(), _v = new THREE.Vector3(), _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function legend() { return '<span class="a">' + esc(G('tap')) + '</span><span class="sep">◆</span><span class="b">' + esc(G('talk')) + '</span>'; }
const item = id => story.items[id] || { name: id, look: '' };
const has = id => inv.includes(id);

function setupScene() {
  S.camHome.set(0, 6.6, 6.9); S.camLook.set(0, 0.55, -0.55);      // aimed at the back half: doors and props stay clear of the HUD, the empty front floor is cropped
  if (S.rims) S.rims.visible = false;
  const st = document.createElement('style'); st.textContent =
    '.tag{position:absolute;transform:translate(-50%,-100%);font-weight:800;font-size:11px;line-height:1;padding:4px 8px;border-radius:999px;background:var(--panel);border:1px solid var(--line);color:var(--ink);white-space:nowrap}' +
    '.tag{pointer-events:auto;cursor:pointer;transition:background .12s,color .12s}.tag.p{border-color:var(--o)}.tag.cur{background:var(--o);border-color:var(--o);color:#1a0d00}.tag.new::after{content:" 💬"}.tag.lock::after{content:" 🔒"}' +
    '#adv .qt small{display:block;font-size:.72em;opacity:.75;letter-spacing:.08em;text-transform:uppercase;margin-bottom:2px}#adv .qa span{cursor:pointer}#adv .qa span.no{opacity:.5}' +
    '#adv .inv{display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:center;margin-top:10px;padding-top:8px;border-top:1px solid var(--line);font-size:12.5px}' +
    '#adv .inv b{letter-spacing:.08em;text-transform:uppercase;font-size:11px;opacity:.75}#adv .inv span{border:1px solid var(--line);border-radius:999px;padding:4px 9px;cursor:pointer;font-weight:700}#adv .inv i{opacity:.6}';
  document.head.appendChild(st);
  me = S.makeBot(); me.scale.setScalar(0.6); S.scene.add(me);
  tagBox = document.createElement('div'); $('fx').appendChild(tagBox);
  qp = qPanel(); qp.id = 'adv'; $('stage').insertAdjacentElement('afterend', qp); qp.style.cssText = 'position:static;margin-top:10px';      // talk panel below the scene, as in classic adventures
  qp.addEventListener('click', e => {
    const o = e.target.closest('[data-i]'), it = e.target.closest('[data-item]');
    if (o && dlg && run.state === 'play') choose(+o.dataset.i);
    else if (it) setMsg('info', item(it.dataset.item).name + ': ' + item(it.dataset.item).look);
    else if (e.target.closest('[data-brief]')) showIntro();
    else if (e.target.closest('[data-tip]')) { const g = (story.goals || []).find(g => !flags[g.until]); if (g) setMsg('info', G('goal') + ': ' + g.text); }
  });
  addEventListener('keydown', e => {
    if (run.state !== 'play' || !$('overlay').hidden) return;
    if (e.key === 'Enter') { e.preventDefault(); press('fire'); }
    else if (dlg && e.key >= '1' && e.key <= '4') choose(+e.key - 1);
  });
  addEventListener('keyup', e => { if (e.key === 'Enter') release('fire'); });
  $('stage').addEventListener('pointerdown', e => {
    if (run.state !== 'play' || dlg || wait || introOpen || e.target.closest('.hud, #overlay, button')) return;
    const tg = e.target.closest('.tag'); if (tg) { const h = hs.find(x => x.tag === tg); if (h) return go(h); }
    const st = $('stage').getBoundingClientRect(), px = e.clientX - st.left, py = e.clientY - st.top;
    // generous picking: the nearest thing within 46 px of the tap (figure or its middle), so small objects are easy to hit
    let best = null, bd = 46;
    for (const h of hs) { const p = S.toScreen(S.at(h.x, h.y, h.top * 0.5, _v)), d = Math.hypot(p.x - px, p.y - py); if (d < bd) { bd = d; best = h; } }
    if (best) return go(best);
    const r = S.renderer.domElement.getBoundingClientRect();
    _ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), S.camera);
    if (_ray.ray.intersectPlane(_plane, _v)) {
      goHs = null; let tx = clamp(_v.x / S.K + W / 2, X0, X1), ty = clamp(_v.z / S.K + H / 2, Y0, Y1);
      for (const h of hs) if (h.r) { const dx = tx - h.x, dy = ty - h.y, d = Math.hypot(dx, dy) || 1, m = h.r + PR + 2; if (d < m) { tx = h.x + dx / d * m; ty = h.y + (dy / d) * m; } }      // a tap on furniture goes to its edge
      pl.tx = clamp(tx, X0, X1); pl.ty = clamp(ty, Y0, Y1); pl.stuck = 0; S.ring(S.at(pl.tx, pl.ty, 0.05), 'accent', 0.35);
    }
  });
  resetBoard();
}

/* ---- room building ---- */
function prop(kind) {
  const g = new THREE.Group(), dark = S.mat('dark'), hull = S.mat('hull'), card = S.mat('card');
  const std = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
  const b = (w, h, d, m, x, y, z, r = 0.03) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const glow = (w, h, role, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), S.glow(role)); o.position.set(x, y, z); g.add(o); return o; };
  switch (kind) {
    case 'desk': b(1.1, 0.06, 0.55, hull, 0, 0.5, 0); b(0.06, 0.5, 0.5, dark, -0.5, 0.25, 0); b(0.06, 0.5, 0.5, dark, 0.5, 0.25, 0); b(0.46, 0.3, 0.04, dark, 0, 0.74, -0.12); glow(0.4, 0.24, 'info', 0, 0.74, -0.095); b(0.1, 0.08, 0.1, dark, 0, 0.56, -0.12); break;
    case 'printer': b(0.6, 0.45, 0.5, dark, 0, 0.225, 0); b(0.56, 0.24, 0.46, hull, 0, 0.57, 0); b(0.34, 0.02, 0.3, card, 0, 0.7, 0.12); glow(0.08, 0.03, 'good', 0.2, 0.6, 0.235); break;
    case 'plant': { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.28, 16), S.mat('paint')); p.position.y = 0.14; p.castShadow = true; g.add(p);
      for (const [x, y, z, r] of [[0, 0.5, 0, 0.2], [-0.13, 0.7, 0.04, 0.15], [0.12, 0.76, -0.03, 0.14], [0, 0.93, 0, 0.11]]) { const l = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), std(S.NEON ? '#1fbf6a' : '#3f9d5f')); l.position.set(x, y, z); l.castShadow = true; g.add(l); } break; }
    case 'coffee': b(0.7, 0.55, 0.5, hull, 0, 0.275, 0); b(0.36, 0.42, 0.34, dark, -0.1, 0.76, 0); glow(0.26, 0.05, 'accent', -0.1, 0.9, 0.175); b(0.1, 0.12, 0.1, card, 0.22, 0.61, 0.08); break;
    case 'table': { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 28), hull); t.position.y = 0.46; t.castShadow = t.receiveShadow = true; g.add(t); b(0.1, 0.44, 0.1, dark, 0, 0.22, 0); b(0.1, 0.12, 0.1, card, 0.15, 0.55, 0.1); b(0.1, 0.12, 0.1, S.mat('paint'), -0.2, 0.55, -0.05); break; }
    case 'board': b(1.2, 0.75, 0.05, dark, 0, 0.95, -0.22); b(1.1, 0.65, 0.03, card, 0, 0.95, -0.2); [['accent', -0.32, 1.08], ['info', 0.05, 1.02], ['good', 0.33, 0.86], ['accent', -0.18, 0.82]].forEach(([r, x, y]) => glow(0.18, 0.16, r, x, y, -0.175)); break;
    case 'server': b(0.7, 1.35, 0.55, dark, 0, 0.675, 0); for (let i = 0; i < 6; i++) glow(0.5, 0.035, i % 3 === 1 ? 'good' : 'info', 0, 0.25 + i * 0.19, 0.28); break;
    case 'box': b(0.55, 0.42, 0.45, std('#b98a55'), 0, 0.21, 0); b(0.4, 0.3, 0.34, std('#c79a66'), 0.08, 0.57, 0.02).rotation.y = 0.4; break;
    case 'shelf': b(0.95, 1.2, 0.32, dark, 0, 0.6, 0); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) b(0.1, 0.24, 0.2, std(['#ff6a00', '#3d7bff', '#12b5a6', '#e0468a', '#c9a227', '#d8dce3'][(i + r * 2) % 6]), -0.33 + i * 0.13, 0.28 + r * 0.36, 0.08, 0.01); break;
    case 'door': b(0.86, 1.3, 0.08, dark, 0, 0.65, -0.2); b(0.7, 1.18, 0.06, hull, 0, 0.6, -0.17); b(0.05, 0.05, 0.08, dark, 0.24, 0.6, -0.12); g.userData.lamp = glow(0.5, 0.06, 'good', 0, 1.36, -0.15); g.userData.lampM = [S.glow('good'), S.glow('bad')]; break;
    default: b(0.5, 0.5, 0.5, hull, 0, 0.25, 0);
  }
  return g;
}
function buildRoom() {
  S.dispose(roomG); roomG = new THREE.Group(); S.scene.add(roomG); tagBox.innerHTML = ''; hs = [];
  const k = S.K, w = W * k + 0.5, d = H * k + 0.3, tint = TINT(S)[(room.tint || 0) % 4];
  const fl = new THREE.Mesh(new RoundedBoxGeometry(w, 0.06, d, 2, 0.03), new THREE.MeshStandardMaterial({ color: tint, roughness: 0.8, metalness: S.NEON ? 0.2 : 0 })); fl.position.y = 0.005; fl.receiveShadow = true; roomG.add(fl);
  const wallM = new THREE.MeshStandardMaterial({ color: S.NEON ? '#1d2358' : '#f6f7f9', roughness: 0.9 }), zb = -d / 2 + 0.06;
  const bw = new THREE.Mesh(new THREE.BoxGeometry(w, 1.6, 0.12), wallM); bw.position.set(0, 0.8, zb); bw.receiveShadow = true; roomG.add(bw);
  for (const sx of [-1, 1]) { const sw = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, d), wallM); sw.position.set(sx * (w / 2 - 0.06), 0.25, 0); sw.receiveShadow = true; roomG.add(sw); }
  const strip = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.03, 0.02), S.glow('accent')); strip.position.set(0, 1.52, zb + 0.07); roomG.add(strip);
  const tag = (h, cls) => { h.tag = document.createElement('div'); h.tag.className = 'tag ' + cls; h.tag.textContent = h.d.name; tagBox.appendChild(h.tag); };
  for (const p of room.props || []) { const o = prop(p.kind); o.position.copy(S.at(p.x, p.y)); roomG.add(o); const h = { d: p, obj: o, x: p.x, y: p.y, top: p.kind === 'door' ? 1.2 : p.kind === 'server' ? 1.5 : p.kind === 'shelf' || p.kind === 'board' ? 1.45 : 1.05, r: RAD[p.kind] || 0 }; o.userData.hs = h; hs.push(h); tag(h, ''); }
  for (const p of room.people || []) { const o = S.dress(S.makeBot(), p.color || '#7a4dff', p.hat); o.scale.setScalar(0.6); o.position.copy(S.at(p.x, p.y)); roomG.add(o); const h = { d: p, obj: o, x: p.x, y: p.y, top: 1.0, person: true, r: 30 }; o.userData.hs = h; hs.push(h); tag(h, 'p'); }
}
function enterRoom(id, from) {
  room = story.rooms.find(r => r.id === id) || story.rooms[0]; buildRoom();
  const door = from && hs.find(h => h.d.to === from);
  pl = { x: door ? door.x : W / 2, y: door ? Math.max(door.y + 80, Y0) : 350, tx: null, ty: null, face: door ? 0 : Math.PI, walk: 0, stuck: 0 }; collide(); focus = null;
  goHs = null; hud(room.name); if (run.state === 'play' && !seen[id]) { seen[id] = 1; banner(room.name); } panel();
}

/* ---- panel: talk or goal, plus the clues ---- */
function panel() {
  const goal = (story.goals || []).find(g => !flags[g.until]);
  let h;
  if (dlg) h = '<div class="qt"><small>' + esc(dlg.who) + '</small>' + esc(dlg.text) + '</div><div class="qa"' + (dlg.opts.length !== 3 || $('stage').clientWidth < 560 ? ' style="grid-template-columns:repeat(' + ($('stage').clientWidth < 560 ? 1 : Math.min(dlg.opts.length, 2)) + ',1fr)"' : '') + '>' +
    dlg.opts.map((o, i) => '<span data-i="' + i + '" class="' + (o.tried ? 'no' : i === dlg.sel ? 'cur' : '') + '">' + esc(o.label) + '</span>').join('') + '</div>';
  else h = '<div class="qt" style="margin:0"><small>' + esc(room.name) + '</small>' + esc(G('idle')) + '</div>';
  qp.innerHTML = h + '<div class="inv">' + (story.intro && !dlg ? '<span data-brief="1">' + esc(G('brief')) + '</span>' : '') + (goal && !dlg ? '<span data-tip="1">' + esc(G('tip')) + '</span>' : '') + '<b>' + esc(G('inv')) + '</b>' + (inv.length ? inv.map(id => '<span data-item="' + esc(id) + '">' + esc((item(id).icon || '📄') + ' ' + item(id).name) + '</span>').join('') : '<i>' + esc(G('noInv')) + '</i>') + '</div>';
  qp.hidden = run.state !== 'play';
}
function say(who, text, next) { dlg = { who, text, sel: 0, opts: [{ label: G('next'), ok: true, fn: next }] }; panel(); }
function close() { dlg = null; speaker = null; panel(); }
function moveSel(d) { const n = dlg.opts.length; for (let i = 0; i < n; i++) { dlg.sel = (dlg.sel + d + n) % n; if (!dlg.opts[dlg.sel].tried) break; } panel(); }
function choose(i) { const o = dlg && dlg.opts[i]; if (!o || o.tried || wait) return; dlg.sel = i; o.fn(o); }

function give(id) { if (!id || has(id)) return; inv.push(id); flags[id] = 1; run.score += 50; hud(); sfx.pass(); S.popup('+50', S.at(pl.x, pl.y, 1.0), 'good'); S.burst(S.at(pl.x, pl.y, 0.7), 'accent', 30, { speed: 2.5 }); }
function apply(s) { if (s.gives) { give(s.gives); setMsg('good', G('found') + item(s.gives).name + '. ' + item(s.gives).look); } if (s.sets) flags[s.sets] = 1; }
function fail(h, itemText, why, o) {
  o.tried = true; penalize(itemText, why); setMsg('bad', (o.item ? G('wrongItem') : G('wrong')) + why);
  const p = S.at(pl.x, pl.y, 0.9); S.popup(G('life'), p, 'bad'); S.burst(p, 'bad', 40, { speed: 3 }); S.shake(0.4); S.flash('bad'); h.shake = 1;
  if (run.lives <= 0) { dlg = null; panel(); wait = { t: 1.0, fn: () => endRun(false, G('loseSub')) }; } else { if (dlg.opts[dlg.sel].tried) moveSel(1); else panel(); }
}
function solved(h, s, why) {
  const pts = award(100), p = S.at(h.x, h.y, 1.0); S.popup('+' + pts, p, run.streak > 2 ? 'hot' : 'good'); S.burst(p, 'good', 46, { speed: 3 }); S.flash('good'); setMsg('good', G('right') + why); h.nod = 1;
  const after = () => { apply(s); advance(h); if (s.win) { flags.win = 1; dlg = null; panel(); wait = { t: 0.8, fn: () => { run.score += run.lives * 100; hud(); endRun(true, story.outro || ''); } }; } };
  s.reply ? say(h.d.name, s.reply, after) : after();
}
function advance(h) {
  const p = h.d; prog[p.id] = (prog[p.id] || 0) + 1;
  if (prog[p.id] >= p.steps.length && run.lives < 3) { run.lives++; hud(); S.popup(G('trust'), S.at(h.x, h.y, 1.3), 'hot'); }
  const n = p.steps[prog[p.id]];
  if (n && !(n.wait && !flags[n.wait]) && !(n.needs && !has(n.needs))) talk(h); else close();
}
function talk(h) {
  const p = h.d, i = prog[p.id] || 0, s = p.steps[i]; speaker = h;
  if (!s) return say(p.name, p.done || '…', close);
  if (s.wait) { if (!flags[s.wait]) return say(p.name, s.text, close); prog[p.id] = i + 1; return talk(h); }
  if (s.say) return say(p.name, s.say, () => { apply(s); advance(h); });
  if (s.claim) {
    const right = s.options.find(o => o.ok), others = shuffle(s.options.filter(o => !o.ok)).slice(0, 2);
    dlg = { who: p.name, text: s.claim, sel: 1, opts: shuffle([right, ...others]).map(o => ({ label: o.label, ok: !!o.ok, fn: me2 => o.ok ? solved(h, s, o.why) : fail(h, s.claim + ' → ' + o.label, o.why, me2) })) };
    return panel();
  }
  if (s.needs) {
    if (!has(s.needs)) return say(p.name, s.ask, close);
    const ids = shuffle([s.needs, ...shuffle(inv.filter(x => x !== s.needs)).slice(0, 3)]);      // up to four clues: with only three the choice is too easy
    dlg = { who: p.name, text: s.prompt, sel: 0, opts: ids.map(id => ({ label: (item(id).icon || '📄') + ' ' + item(id).name, ok: id === s.needs, item: true, fn: me2 => id === s.needs ? solved(h, s, s.why) : fail(h, s.prompt + ' → ' + item(id).name, s.why, me2) })) };
    return panel();
  }
  advance(h);
}
function use(h) {
  const p = h.d; goHs = null; pl.tx = null;
  if (h.person) return talk(h);
  if (p.to) { if (p.needs && !flags[p.needs]) { setMsg('info', p.name + ': ' + (p.locked || '🔒')); h.shake = 1; beep(180, .15, 'square', .04); return; } sfx.pass(); return enterRoom(p.to, room.id); }
  if (p.sets) flags[p.sets] = 1;
  if (p.gives && !has(p.gives)) { give(p.gives); setMsg('good', G('found') + item(p.gives).name + '. ' + item(p.gives).look); } else setMsg('info', p.name + ': ' + (p.look || ''));
  panel();
}
function go(h) { goHs = h; pl.stuck = 0; pl.tx = h.x; pl.ty = h.r ? h.y : Math.max(h.y + 62, Y0); if (inReach(h)) { pl.tx = null; use(h); } }
const reachD = h => h.r ? Math.hypot(h.x - pl.x, h.y - pl.y) - h.r - PR : Math.hypot(h.x - pl.x, Math.max(h.y + 62, Y0) - pl.y) - 4;
const inReach = h => reachD(h) < REACH;
function collide() {
  let hit = null;
  for (const h of hs) if (h.r) { let dx = pl.x - h.x, dy = pl.y - h.y, d = Math.hypot(dx, dy); const m = h.r + PR; if (d < m) { if (d < 0.01) { dx = 0; dy = 1; d = 1; } pl.x = h.x + dx / d * m; pl.y = h.y + dy / d * m; hit = h; } }
  pl.x = clamp(pl.x, X0, X1); pl.y = clamp(pl.y, Y0, Y1); return hit;
}

function resetBoard() { introOpen = false; story = D().story; flags = {}; inv = []; prog = {}; seen = {}; dlg = null; wait = null; speaker = null; enterRoom(story.start); if (qp) qp.hidden = true; }
/* the frame story before the first step (and again via the 📖 chip): who you are, what is going on, what you are after */
function showIntro() {
  if (!story.intro) return; introOpen = true;
  const paras = [].concat(story.intro);
  showOverlay('<h2 style="margin-bottom:10px">' + esc(D().title) + '</h2>' + paras.map(p => '<p style="text-align:left;line-height:1.5;margin:0 0 10px">' + esc(p) + '</p>').join('') +
    '<p class="sub" style="margin-top:4px">' + esc(G('how')) + '</p><div class="btns"><button id="introGo" class="btn">' + esc(G('begin')) + '</button></div>');
  $('introGo').onclick = closeIntro; $('introGo').focus(); qp.hidden = true;
}
function closeIntro() { if (!introOpen) return; introOpen = false; hideOverlay(); if (!seen[room.id]) { seen[room.id] = 1; banner(room.name); } panel(); }
function startGame() { resetRun(); resetBoard(); run.state = 'play'; hud(room.name); setMsg('', ''); if (story.intro) showIntro(); else { seen[room.id] = 1; banner(room.name); panel(); } }

function update(dt) {
  if (introOpen) return;
  if (wait) { wait.t -= dt; if (wait.t <= 0) { const f = wait.fn; wait = null; f(); } return; }
  if (dlg) { if (took('left') || took('up')) moveSel(-1); if (took('right') || took('down')) moveSel(1); if (took('fire')) choose(dlg.sel); pl.moving = false; return; }
  const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0), v = SPEED * speedF() * dt;
  pl.moving = false;
  if (kx || ky) {                                   // keys move directly and stop at once: no target, no drift
    const n = Math.hypot(kx, ky); goHs = null; pl.tx = null; pl.x += kx / n * v; pl.y += ky / n * v; pl.face = Math.atan2(kx, ky); pl.moving = true; collide();
  } else if (pl.tx != null) {
    if (goHs && inReach(goHs)) { const h = goHs; pl.tx = null; pl.face = Math.atan2(h.x - pl.x, h.y - pl.y); use(h); }
    else {
      const dx = pl.tx - pl.x, dy = pl.ty - pl.y, dist = Math.hypot(dx, dy);
      if (dist <= v + 1) { pl.x = pl.tx; pl.y = pl.ty; pl.tx = null; collide(); if (goHs) { const h = goHs; if (inReach(h)) { pl.face = Math.atan2(h.x - pl.x, h.y - pl.y); use(h); } else goHs = null; } }
      else {
        const ox = pl.x, oy = pl.y; pl.x += dx / dist * v; pl.y += dy / dist * v;
        const hit = collide();
        if (hit && hit !== goHs) { const nx = pl.x - hit.x, ny = pl.y - hit.y, nn = Math.hypot(nx, ny) || 1, side = (nx * dy - ny * dx) > 0 ? 1 : -1; pl.x += -ny / nn * side * v * 0.9; pl.y += nx / nn * side * v * 0.9; collide(); }      // walk around furniture instead of pressing into it
        const moved = Math.hypot(pl.x - ox, pl.y - oy); pl.face = Math.atan2(pl.x - ox, pl.y - oy); pl.moving = moved > v * 0.2;
        pl.stuck = moved < v * 0.3 ? pl.stuck + dt : 0; if (pl.stuck > 0.5) { pl.tx = null; goHs = null; }
      }
    }
  }
  // the thing in reach gets the orange label; OK / space / Enter acts on it
  focus = null; let fd = REACH + 10; for (const h of hs) { const d = reachD(h); if (d < fd) { fd = d; focus = h; } }
  if (took('fire')) { if (focus) { pl.face = Math.atan2(focus.x - pl.x, focus.y - pl.y); use(focus); } else setMsg('info', G('far')); }
}

function draw(dt) {
  if (!room || !pl) return;
  const t = performance.now() / 1000, u = me.userData, play = run.state === 'play';
  me.position.copy(S.at(pl.x, pl.y, 0.035 + (pl.moving ? Math.abs(Math.sin(t * 12)) * 0.03 : 0)));
  let d = pl.face - me.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); me.rotation.y += d * Math.min(1, (dt || 0.016) * 20);
  pl.walk += dt * (pl.moving ? 14 : 0); const sw = pl.moving ? Math.sin(pl.walk) * 0.8 : 0;
  u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw; u.arms[0].rotation.x = -sw * 0.7; u.arms[1].rotation.x = sw * 0.7;
  for (const h of hs) {
    h.shake = Math.max(0, (h.shake || 0) - dt * 2.5); h.nod = Math.max(0, (h.nod || 0) - dt * 1.5);
    if (h.person) {
      const hu = h.obj.userData, talking = speaker === h;
      h.obj.position.y = Math.abs(Math.sin(t * 2 + h.x)) * 0.012; h.obj.rotation.z = h.shake * 0.25 * Math.sin(h.shake * 20);
      const want = talking ? Math.atan2(pl.x - h.x, pl.y - h.y) : 0; let dd = want - h.obj.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); h.obj.rotation.y += dd * Math.min(1, (dt || 0.016) * 6);
      hu.head.rotation.x = talking ? Math.sin(t * 9) * 0.06 + h.nod * 0.35 * Math.sin(h.nod * 12) : 0; hu.arms[1].rotation.x = talking ? -0.6 + Math.sin(t * 5) * 0.4 : 0;
      const st = h.d.steps[prog[h.d.id] || 0]; h.tag.classList.toggle('new', !!st && !(st.wait && !flags[st.wait]) && !(st.needs && !has(st.needs)));
    } else {
      h.obj.position.x = S.at(h.x, h.y).x + h.shake * 0.04 * Math.sin(h.shake * 40);
      if (h.d.to) { const locked = h.d.needs && !flags[h.d.needs]; h.obj.userData.lamp.material = h.obj.userData.lampM[locked ? 1 : 0]; h.tag.classList.toggle('lock', !!locked); }
      if (h.d.gives && !has(h.d.gives)) h.obj.position.y = Math.abs(Math.sin(t * 3 + h.x)) * 0.015;
    }
    const p = S.toScreen(S.at(h.x, h.y, h.top, _v)); h.tag.style.left = p.x + 'px'; h.tag.style.top = p.y + 'px'; h.tag.style.display = play && !introOpen ? '' : 'none'; h.tag.classList.toggle('cur', focus === h && !dlg);
  }
  if (!play) qp.hidden = true;
}
function testState() {
  return { get busy() { if (introOpen) closeIntro(); return !!wait; }, get intro() { return introOpen; }, closeIntro, get dlg() { return dlg && dlg.opts.map(o => ({ ok: o.ok, tried: !!o.tried })); }, choose,
    hotspots: () => hs.map(h => h.d.id), act: id => { const h = hs.find(x => x.d.id === id); if (h) { pl.x = h.x; pl.y = h.y + 90; collide(); use(h); } }, get pl() { return pl; }, get focus() { return focus && focus.d.id; }, screen: id => { const h = hs.find(x => x.d.id === id); return S.toScreen(S.at(h.x, h.y, h.top * 0.5)); }, get room() { return room.id; }, get flags() { return flags; }, go: id => go(hs.find(x => x.d.id === id)) };
}
