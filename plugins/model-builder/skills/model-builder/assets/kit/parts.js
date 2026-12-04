// ===================== model-builder kit: parts =====================
// Part groups, geometry helpers, labels, exploded view, picking, Blender asset (GLB) import.

K.P = {};            // part groups by name
K.EX = {};           // exploded-view offset per group
K.clickable = [];
K.partLabels = [];

// a part group: everything that moves together and answers to one click
K.group = function (name, ex = [0, 0, 0], parent = K.scene) {
  const g = new THREE.Group(); g.userData.part = name; parent.add(g);
  K.P[name] = g; K.EX[name] = ex; return g;
};
K.mesh = function (geo, mat, part, pos = [0, 0, 0], parent = K.scene) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos); m.castShadow = true; m.receiveShadow = true;
  m.userData.part = part ?? parent.userData.part;
  parent.add(m); if (m.userData.part) K.clickable.push(m); return m;
};
// empty a group so its parts can be rebuilt (e.g. a slider changes tooth counts): meshes, labels, click targets
K.clear = function (name) {
  const g = K.P[name], gone = new Set();
  g.traverse(o => { if (o !== g) gone.add(o); });
  [...g.children].forEach(c => { g.remove(c); c.traverse(o => { o.geometry?.dispose(); if (o.isCSS2DObject) o.element.remove(); }); });
  K.clickable = K.clickable.filter(o => !gone.has(o));
  const dead = new Set([...gone].filter(o => o.isCSS2DObject).map(o => o.element));
  K.partLabels = K.partLabels.filter(d => !dead.has(d));
};
// offset of a group in the exploded view (e = 0 assembled, 1 fully exploded)
K.off = (name, e) => new THREE.Vector3(...(K.EX[name] || [0, 0, 0])).multiplyScalar(e);
// groups without own motion: just place them at their exploded offset
K.explodeStatic = function (names, e) { for (const n of names) K.P[n].position.copy(K.off(n, e)); };

// ---------- geometry ----------
K.V2 = pts => pts.map(p => new THREE.Vector2(...p));
K.V3 = pts => pts.map(p => new THREE.Vector3(...p));
K.cylZ = (r, len, seg = 40) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);
K.cylX = (r, len, seg = 40) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2);
// extruded 2D shape, centred in depth, with a small bevel so edges catch the light
K.ext = (shape, depth, bevel = 0.012) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled:bevel > 0, bevelSize:bevel, bevelThickness:bevel, bevelSegments:3, curveSegments:24 }).translate(0, 0, -depth / 2);
// turned part from an [r, y] profile; phiStart/phiLen give a half section (Math.PI/2, Math.PI = back half)
K.lathe = (prof, seg = 72, phiStart = 0, phiLen = Math.PI * 2) => new THREE.LatheGeometry(K.V2(prof), seg, phiStart, phiLen);
K.tube = (pts, r, seg = 40, radial = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(K.V3(pts)), seg, r, radial);
K.rbox = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r ?? Math.min(w, h, d) * 0.12);
K.shape = pts => new THREE.Shape(K.V2(pts));
// helical spring of height 1 (scale.y sets its length)
K.spring = (r, turns, wire) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length:turns * 27 + 1 }, (_, i) => {
  const a = i / (turns * 27) * Math.PI * 2 * turns; return new THREE.Vector3(r * Math.cos(a), i / (turns * 27), r * Math.sin(a));
})), turns * 54, wire, 6, false);
// thin outline on Basis look (hidden on Kino)
K.edges = function (m, opacity = 0.12) {
  if (K.KINO) return;
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), new THREE.LineBasicMaterial({ color:'#000', transparent:true, opacity })));
};

// ---------- labels ----------
// name label of a part, shown in the exploded view only
K.label = function (g, part, pos) {
  const d = document.createElement('div'); d.className = 'plbl'; d.textContent = (K.T.parts[part] || [part])[0];
  const o = new CSS2DObject(d); o.position.set(...pos); g.add(o); K.partLabels.push(d); return d;
};
// label that is always visible (station names, values on the model); returns the div
K.tag = function (parent, text, pos, cls = 'plbl') {
  const d = document.createElement('div'); d.className = cls; d.innerHTML = text;
  const o = new CSS2DObject(d); o.position.set(...pos); parent.add(o); (K.tags = K.tags || []).push(o); return d;
};
K.fadeLabels = function (e) {
  const lo = K.smooth(0.45, 0.85, e);
  K.partLabels.forEach(d => { d.style.opacity = lo; d.style.display = lo < 0.01 ? 'none' : ''; });
};

// ---------- picking: click (not drag) on a part ----------
K.onPick = function (fn) {
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), el = K.renderer.domElement; let downAt = null;
  el.addEventListener('pointerdown', e => downAt = [e.clientX, e.clientY]);
  el.addEventListener('pointerup', e => {
    if (K.FILM || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;
    const r = el.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, K.camera);
    const hit = ray.intersectObjects(K.clickable.filter(o => o.visible), false)[0];
    fn(hit ? hit.object.userData.part : null, hit);
  });
};

// ---------- Blender workshop asset ----------
// window.MODEL_GLB (base64, embedded by build.mjs --glb) replaces simple housings by real sections with baked AO.
// spec = { hide:['case', ...], map:{ NodeName:'group' or ['group', 'clickPart'] } }
// Blender materials are named <role>__<Object> (body, cut, heat, ... = keys of K.M); the role picks the kit material,
// the baked AO map is kept. Calls done() when ready (also when there is no asset).
K.loadAsset = function (spec, done) {
  const use = spec && K.Q.get('asset') !== '0' && !!window.MODEL_GLB;
  window.ASSET_READY = !use;
  if (!use) { done?.(); return; }
  const bin = Uint8Array.from(atob(window.MODEL_GLB), c => c.charCodeAt(0)).buffer;
  new GLTFLoader().parse(bin, '', gltf => {
    for (const n of spec.hide || []) K.P[n].children.forEach(c => {
      if (!c.isMesh) return;
      c.visible = false; const i = K.clickable.indexOf(c); if (i >= 0) K.clickable.splice(i, 1);
    });
    const alias = { alu:'body' };
    for (const node of [...gltf.scene.children]) {
      const target = spec.map[node.name]; if (!target) continue;
      const [grp, part] = Array.isArray(target) ? target : [target, target];
      node.traverse(o => {
        if (!o.isMesh) return;
        let role = o.material.name.split('__')[0].toLowerCase(); role = alias[role] || role;
        const m = (K.M[role] || K.M.body).clone();
        m.aoMap = o.material.aoMap; m.aoMapIntensity = 1.0;
        o.material = m; o.castShadow = o.receiveShadow = true;
        o.userData.part = part; K.clickable.push(o);
      });
      K.P[grp].add(node);
    }
    window.ASSET_READY = true; done?.();
  }, err => { console.error('GLB', err); window.ASSET_READY = true; done?.(); });
};
