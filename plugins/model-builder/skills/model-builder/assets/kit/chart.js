// ===================== model-builder kit: chart =====================
// One small 2D chart on a canvas, used in a side card (widget) and in the film overlay (big = true).
// spec = {
//   x:[min, max], y:[min, max], yStep, xTicks:[[value, 'label'], ...], xLabel, yLabel,
//   series:[ { pts:[[x, y], ...], active:bool, color? }, ... ],   // active series is drawn orange and thicker
//   dot:[x, y],                                                      // current state (orange dot)
//   bars:[ { label, value, hot } ]                                   // alternative: bar chart (x/y ignored)
// }

K.chart = function (cv, spec, big = false) {
  const ctx = cv.getContext('2d'), dpr = K.FILM ? 1.5 : (devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (!w) return;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  const fs = big ? Math.max(11, w / 26) : 10;
  const grey = K.DARK ? '#5b616b' : '#c4c4c4', txt = K.DARK ? '#a3a8b0' : '#6d6d6d', ink = K.DARK ? '#eceef1' : '#333';
  ctx.font = `${fs}px Inter, sans-serif`; ctx.lineWidth = 1;

  if (spec.bars) {                                             // bar chart: one bar per entry, value on top
    const n = spec.bars.length, top = Math.max(...spec.bars.map(b => b.value), spec.max || 0) || 1;
    const B = fs * 2.2, Tp = fs * 1.6, gap = w / n;
    spec.bars.forEach((b, i) => {
      const bh = (h - B - Tp) * b.value / top, x = i * gap + gap * 0.2, bw = gap * 0.6;
      ctx.fillStyle = b.hot ? '#ff6a00' : grey; ctx.fillRect(x, h - B - bh, bw, bh);
      ctx.fillStyle = txt; ctx.textAlign = 'center'; ctx.fillText(b.label, x + bw / 2, h - fs * 0.6);
      ctx.fillStyle = b.hot ? '#ff6a00' : ink; ctx.fillText(b.text ?? K.nf(b.value, 1), x + bw / 2, h - B - bh - fs * 0.4);
    });
    ctx.textAlign = 'left'; return;
  }

  const L = fs * 3, R = 8, Tp = 8, B = fs * 2.2;
  const [x0, x1] = spec.x, [y0, y1] = spec.y;
  const X = v => L + (v - x0) / (x1 - x0) * (w - L - R), Y = v => h - B - (v - y0) / (y1 - y0) * (h - Tp - B);
  ctx.strokeStyle = grey; ctx.fillStyle = txt;
  ctx.beginPath(); ctx.moveTo(L, Tp); ctx.lineTo(L, h - B); ctx.lineTo(w - R, h - B); ctx.stroke();
  if (spec.yStep) for (let v = y0; v <= y1 + 1e-9; v += spec.yStep) ctx.fillText(K.nf(v, spec.yDec || 0), 2, Y(v) + fs / 3);
  for (const [v, s] of spec.xTicks || []) ctx.fillText(s, X(v) - ctx.measureText(s).width / 2, h - fs * 0.6);
  if (spec.xLabel) ctx.fillText(spec.xLabel, (L + w) / 2, h - fs * 0.6);
  if (spec.yLabel) ctx.fillText(spec.yLabel, L + 6, Tp + fs);
  const order = [...spec.series].sort((a, b) => (a.active ? 1 : 0) - (b.active ? 1 : 0));   // active on top
  for (const s of order) {
    ctx.beginPath(); ctx.strokeStyle = s.active ? '#ff6a00' : (s.color || grey); ctx.lineWidth = s.active ? (big ? 3.2 : 2.2) : 1.3;
    s.pts.forEach(([x, y], i) => i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)));
    ctx.stroke();
  }
  if (spec.dot) { ctx.fillStyle = '#ff6a00'; ctx.beginPath(); ctx.arc(X(spec.dot[0]), Y(spec.dot[1]), big ? 7 : 4.5, 0, Math.PI * 2); ctx.fill(); }
};
