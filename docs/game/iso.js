/* IT Estate Simulator: isometric device sprites, drawn in code and cached per type, state and size. */
(function () {
  'use strict';
  const STATE = { std: '#3fcf7f', old: '#6c9cff', eol: '#ff6b5e', shadow: '#b77cff' };
  const cache = new Map();

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f))));
    return 'rgb(' + c.join(',') + ')';
  }
  // grid point (gx, gy, height z in px) to sprite-local pixels; tile width tw, tile height tw/2
  const P = (tw, gx, gy, z) => [(gx - gy) * tw / 2, (gx + gy) * tw / 4 - z];
  function poly(g, pts, fill, stroke) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 0.6; g.stroke(); } }
  // box centred on (cx, cy) in grid units, footprint w x d, from height z0 to z0 + h (px)
  function box(g, tw, cx, cy, w, d, h, color, z0) {
    z0 = z0 || 0;
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - d / 2, y1 = cy + d / 2, edge = 'rgba(0,0,0,.35)';
    poly(g, [P(tw, x0, y1, z0), P(tw, x1, y1, z0), P(tw, x1, y1, z0 + h), P(tw, x0, y1, z0 + h)], shade(color, 0.78), edge); // left face
    poly(g, [P(tw, x1, y0, z0), P(tw, x1, y1, z0), P(tw, x1, y1, z0 + h), P(tw, x1, y0, z0 + h)], shade(color, 0.58), edge); // right face
    poly(g, [P(tw, x0, y0, z0 + h), P(tw, x1, y0, z0 + h), P(tw, x1, y1, z0 + h), P(tw, x0, y1, z0 + h)], shade(color, 1.18), edge); // top
  }
  // a flat panel standing on the back edge (screen), facing the viewer
  function panel(g, tw, cx, cy, w, z0, h, color, frame) {
    const x0 = cx - w / 2, x1 = cx + w / 2;
    poly(g, [P(tw, x0, cy, z0), P(tw, x1, cy, z0), P(tw, x1, cy, z0 + h), P(tw, x0, cy, z0 + h)], frame || '#1b2233');
    const m = 0.12;
    poly(g, [P(tw, x0 + w * m, cy, z0 + h * m), P(tw, x1 - w * m, cy, z0 + h * m), P(tw, x1 - w * m, cy, z0 + h * (1 - m)), P(tw, x0 + w * m, cy, z0 + h * (1 - m))], color);
  }
  function leds(g, tw, cx, cy, d, z, n, color, x) { for (let i = 0; i < n; i++) { const [px, py] = P(tw, x, cy - d / 2 + (i + 0.5) * d / n, z); g.fillStyle = color; g.fillRect(px - 0.8, py - 0.8, 1.6, 1.6); } }

  const DRAW = {
    rack(g, tw, s) {
      box(g, tw, 0, 0, 0.62, 0.62, tw * 1.25, '#3a4458');
      for (let i = 1; i < 7; i++) { const z = tw * 1.25 * i / 7; const a = P(tw, -0.31, 0.31, z), b = P(tw, 0.31, 0.31, z); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); const l = P(tw, 0.22, 0.31, z - tw * 0.08); g.fillStyle = STATE[s]; g.fillRect(l[0] - 1, l[1] - 1, 2, 2); }
    },
    vm(g, tw, s) { g.globalAlpha = 0.9; box(g, tw, 0, 0, 0.42, 0.42, tw * 0.34, STATE[s], tw * 0.12); g.globalAlpha = 1; },
    laptop(g, tw, s) {
      box(g, tw, 0, 0, 0.82, 0.52, tw * 0.26, '#6b5a4a'); // desk
      box(g, tw, 0.02, 0.05, 0.44, 0.3, tw * 0.02, '#c9d0dc', tw * 0.26); // keyboard base
      panel(g, tw, 0.02, -0.1, 0.44, tw * 0.28, tw * 0.24, STATE[s], '#c9d0dc');
    },
    workstation(g, tw, s) {
      box(g, tw, 0, 0, 0.9, 0.6, tw * 0.26, '#5d5246');
      box(g, tw, 0.32, 0.05, 0.14, 0.34, tw * 0.3, '#2b3245', tw * 0.26); // tower
      panel(g, tw, -0.08, -0.12, 0.56, tw * 0.3, tw * 0.34, STATE[s]);
    },
    ipc(g, tw, s) {
      box(g, tw, 0, 0, 0.5, 0.42, tw * 0.62, '#8792a8');
      const z0 = tw * 0.25, h = tw * 0.28, y = 0.21;
      poly(g, [P(tw, -0.17, y, z0), P(tw, 0.17, y, z0), P(tw, 0.17, y, z0 + h), P(tw, -0.17, y, z0 + h)], STATE[s]);
    },
    switch(g, tw, s) { box(g, tw, 0, 0, 0.78, 0.46, tw * 0.14, '#2f3a52'); leds(g, tw, 0, 0, 0.46, tw * 0.07, 5, STATE[s], 0.39); },
    router(g, tw, s) {
      box(g, tw, 0, 0, 0.6, 0.45, tw * 0.18, '#2f3a52'); leds(g, tw, 0, 0, 0.45, tw * 0.09, 3, STATE[s], 0.3);
      [-0.18, 0.18].forEach((x) => { const a = P(tw, x, -0.15, tw * 0.18), b = P(tw, x - 0.05, -0.2, tw * 0.48); g.strokeStyle = '#cfd8ea'; g.lineWidth = 1; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); });
    },
    firewall(g, tw, s) {
      box(g, tw, 0, 0, 0.66, 0.46, tw * 0.3, '#8a3b33');
      g.strokeStyle = 'rgba(255,220,200,.45)'; g.lineWidth = 0.6;
      for (let r = 1; r < 3; r++) { const a = P(tw, -0.33, 0.23, tw * 0.1 * r), b = P(tw, 0.33, 0.23, tw * 0.1 * r); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      leds(g, tw, 0, 0, 0.46, tw * 0.15, 3, STATE[s], 0.33);
    },
    ap(g, tw, s) { box(g, tw, 0, 0, 0.08, 0.08, tw * 0.5, '#8792a8'); box(g, tw, 0, 0, 0.36, 0.36, tw * 0.06, '#e6eaf2', tw * 0.5); const p = P(tw, 0, 0, tw * 0.6); g.fillStyle = STATE[s]; g.beginPath(); g.arc(p[0], p[1] + 1, 1.6, 0, 7); g.fill(); },
    shadow(g, tw) {
      box(g, tw, 0, 0, 0.42, 0.3, tw * 0.03, '#c9b4ef');
      panel(g, tw, 0, -0.14, 0.42, tw * 0.03, tw * 0.24, STATE.shadow, '#7d58b8');
    },
    rackClosed(g, tw) { box(g, tw, 0, 0, 0.62, 0.62, tw * 1.25, '#3a4458'); },
  };

  // returns { canvas, ax, ay }: draw at (screenX - ax, screenY - ay) so the footprint centre sits on the point
  function sprite(type, state, aged, tw) {
    tw = Math.max(6, Math.round(tw));
    const key = type + '|' + state + '|' + (aged ? 1 : 0) + '|' + tw;
    let c = cache.get(key);
    if (c) return c;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = tw * 1.4, h = tw * 2.1, ax = w / 2, ay = tw * 1.75;
    const cv = document.createElement('canvas'); cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
    const g = cv.getContext('2d'); g.scale(dpr, dpr); g.translate(ax, ay);
    (DRAW[type] || DRAW.switch)(g, tw, state);
    if (aged) { g.fillStyle = '#ffb547'; g.beginPath(); g.arc(tw * 0.3, -tw * (type === 'rack' ? 1.35 : 0.75), Math.max(1.8, tw * 0.07), 0, 7); g.fill(); }
    c = { canvas: cv, ax, ay, w, h };
    cache.set(key, c);
    if (cache.size > 900) cache.delete(cache.keys().next().value);
    return c;
  }
  function draw(g, type, state, aged, tw, x, y) { const s = sprite(type, state, aged, tw); g.drawImage(s.canvas, x - s.ax, y - s.ay, s.w, s.h); }
  // floor tile (diamond) at screen point
  function tile(g, tw, x, y, fill, stroke) { poly(g, [[x, y - tw / 4], [x + tw / 2, y], [x, y + tw / 4], [x - tw / 2, y]], fill, stroke); }
  function slab(g, tw, x0, y0, gw, gh, color, height) { // platform under a grid area, top at screen origin (x0,y0) for grid (0,0)
    g.save(); g.translate(x0, y0); box(g, tw, gw / 2, gh / 2, gw, gh, height, color, -height); g.restore();
  }
  const NICE = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500];
  const niceCeil = (v) => NICE.find((n) => n >= v) || NICE[NICE.length - 1];
  window.Iso = { sprite, draw, tile, slab, box, P, STATE, NICE, niceCeil };
})();
