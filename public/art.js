// =============================================================
//  기본 지급 픽셀아트 시트 v2 (고퀄 버전)
//  - 타일 8가지 변형 + 지형끼리 자연스럽게 섞이는 경계(블렌딩)
//  - 3단 음영(빛은 왼쪽 위), 색조가 바뀌는 그림자/하이라이트
//  - 큰 나무(바람에 흔들림), 3/4 시점 벽, 건축·농사·제작용 오브젝트
// =============================================================
const ART = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; return [c, x]; }
  function hashi(x, y, s = 0) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function hexrgb(h) { const n = parseInt(h.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  function mix(a, b, t) { const A = hexrgb(a), B = hexrgb(b); return hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
  // 그림자는 보랏빛, 빛은 따뜻한 색으로 (도트 그래픽의 색조 이동)
  function shade(c, a) { return a < 0 ? mix(c, '#1a0f33', -a) : mix(c, '#fff6d6', a); }
  const P = (x, c, X, Y, W = 1, H = 1) => { x.fillStyle = c; x.fillRect(X, Y, W, H); };
  function disc(x, c, cx, cy, rx, ry = rx) { x.fillStyle = c; for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let X = Math.floor(cx - rx); X <= cx + rx; X++) { const dx = (X + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) x.fillRect(X, y, 1, 1); } }
  function line(x, c, x0, y0, x1, y1, w = 1) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); x.fillStyle = c; for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; x.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), w, w); } }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bay = (X, Y) => BAYER[(Y & 3) * 4 + (X & 3)] / 16;
  // 빛 받는 덩어리(바위, 슬라임, 나뭇잎 뭉치 등)
  function blob(x, cx, cy, rx, ry, base, o = {}) {
    const lo = shade(base, -(o.dark || 0.38)), lo2 = shade(base, -(o.dark || 0.38) * 1.7), hi = shade(base, o.light || 0.22), sp = shade(base, 0.55);
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let X = Math.floor(cx - rx); X <= cx + rx; X++) {
      const nx = (X + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d = nx * nx + ny * ny; if (d > 1) continue;
      const L = -(nx * 0.55 + ny * 0.85) + (bay(X, y) - 0.5) * 0.35 - d * 0.25;
      let col = L > 0.42 ? hi : L > -0.3 ? base : L > -0.75 ? lo : lo2;
      if (o.spec && L > 0.7 && d < 0.4) col = sp;
      if (o.alpha) x.globalAlpha = o.alpha; P(x, col, X, y); x.globalAlpha = 1;
    }
  }
  function grain(x, cols, dens, s) { for (let i = 0; i < 256; i++) { const r = hashi(i & 15, i >> 4, s); if (r < dens) P(x, cols[Math.floor(hashi(i, s, 7) * cols.length)], i & 15, i >> 4); } }
  function outline(c, col = '#1e1428') {
    const x = c.getContext('2d'), w = c.width, h = c.height; const d = x.getImageData(0, 0, w, h), a = d.data, o = new Uint8ClampedArray(a); const [r, g, b] = hexrgb(col);
    for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const i = (y * w + X) * 4; if (a[i + 3] > 20) continue; const n = (xx, yy) => xx >= 0 && yy >= 0 && xx < w && yy < h && a[(yy * w + xx) * 4 + 3] > 120; if (n(X - 1, y) || n(X + 1, y) || n(X, y - 1) || n(X, y + 1)) { o[i] = r; o[i + 1] = g; o[i + 2] = b; o[i + 3] = 255; } }
    x.putImageData(new ImageData(o, w, h), 0, 0); return c;
  }
  function flip(c) { const [n, x] = cv(c.width, c.height); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0); return n; }
  // 셀(돌바닥·용암 지각용) 보로노이
  function cells(v, n, fn) { const pts = []; for (let k = 0; k < n; k++) pts.push([hashi(k, v, 11) * 16, hashi(k, v, 12) * 16]); const id = new Int8Array(256), edge = new Uint8Array(256);
    for (let y = 0; y < 16; y++) for (let X = 0; X < 16; X++) { let d1 = 1e9, d2 = 1e9, b = 0; for (let k = 0; k < n; k++) for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) { const dx = X + 0.5 - pts[k][0] - ox, dy = y + 0.5 - pts[k][1] - oy, d = Math.sqrt(dx * dx + dy * dy); if (d < d1) { d2 = d1; d1 = d; b = k; } else if (d < d2) d2 = d; } id[y * 16 + X] = b; edge[y * 16 + X] = d2 - d1 < 1.15 ? 1 : 0; }
    for (let y = 0; y < 16; y++) for (let X = 0; X < 16; X++) fn(X, y, id[y * 16 + X], edge[y * 16 + X], (xx, yy) => edge[(((yy % 16) + 16) % 16) * 16 + (((xx % 16) + 16) % 16)]); }

  // =============== 타일 ===============
  const TILE_FRAMES = { water: 4, deep: 4, lava: 4, swamp: 2, void: 2, bridge: 4 };
  function waterBase(x, deep, v, f) {
    const b = deep ? '#1d5190' : '#2e7fc6', d2 = deep ? '#184680' : '#2a72b8', hl = deep ? '#3570b0' : '#5aaae6', sp = deep ? '#7aa8d8' : '#d6f2ff';
    P(x, b, 0, 0, 16, 16);
    for (let y = 0; y < 16; y++) for (let X = 0; X < 16; X++) { const w = Math.sin((X + f * 1.5) * 0.7 + y * 0.9 + v) + Math.sin(y * 1.7 - f + X * 0.3); if (w > 1.1 && bay(X, y) < 0.6) P(x, d2, X, y); }
    for (let k = 0; k < 3; k++) { const wx = Math.floor(hashi(k, v, 5) * 16 + f * 1.5) % 16, wy = (k * 5 + v * 3 + 2) % 15; for (let i = 0; i < 4; i++) P(x, hl, (wx + i) % 16, wy + (i === 1 || i === 2 ? -1 : 0)); if ((f + k) % 4 === 0) P(x, sp, (wx + 1) % 16, wy - 1); }
  }
  function makeTile(id, v, f) {
    const [c, x] = cv(16, 16); const s = v * 7 + 1 + id.length * 31;
    const tufts = (dark, mid, light, n) => { for (let k = 0; k < n; k++) { const gx = 1 + Math.floor(hashi(k, s, 1) * 13), gy = 2 + Math.floor(hashi(k, s, 2) * 12); P(x, dark, gx, gy + 1); P(x, dark, gx + 2, gy + 1); P(x, mid, gx + 1, gy); P(x, mid, gx, gy); P(x, light, gx + 1, gy - 1); } };
    const pebbles = (n, base) => { for (let k = 0; k < n; k++) { const px = Math.floor(hashi(k, s, 4) * 14), py = 1 + Math.floor(hashi(k, s, 6) * 13); P(x, shade(base, -0.3), px, py + 1, 2, 1); P(x, base, px, py, 2, 1); P(x, shade(base, 0.35), px, py); } };
    const bricks = (base, mortar, moss) => { P(x, mortar, 0, 0, 16, 16); for (let r = 0; r < 4; r++) { const off = r % 2 ? 4 : 0; for (let bx = -off; bx < 16; bx += 8) { const col = shade(base, (hashi(bx + 9, r, s) - 0.5) * 0.3); P(x, col, bx + 1, r * 4 + 1, 7, 3); P(x, shade(col, 0.22), bx + 1, r * 4 + 1, 7, 1); P(x, shade(col, 0.1), bx + 1, r * 4 + 1, 1, 3); P(x, shade(col, -0.22), bx + 1, r * 4 + 3, 7, 1); if (hashi(bx, r, s + 3) < 0.3) P(x, shade(col, -0.35), bx + 3 + Math.floor(hashi(bx, r, s) * 4), r * 4 + 2); if (moss && hashi(bx, r, s + 9) < 0.25) P(x, '#5f8a3a', bx + 2, r * 4 + 3, 2, 1); } } };
    switch (id) {
      case 'grass': P(x, '#59a447', 0, 0, 16, 16); grain(x, ['#67b552', '#4d973e', '#60ad4c', '#72c05a'], 0.5, s); tufts('#3e8333', '#4e9a3e', '#8ad66d', 3 + (v % 2));
        if (v === 5) { P(x, '#ffffff', 4, 6); P(x, '#ffffff', 3, 7); P(x, '#ffffff', 5, 7); P(x, '#ffffff', 4, 8); P(x, '#ffd84a', 4, 7); } if (v === 6) { P(x, '#ff8ab0', 11, 10); P(x, '#ffd0e0', 11, 9); } if (v === 7) pebbles(1, '#9aa0a8'); break;
      case 'grass2': P(x, '#3d8637', 0, 0, 16, 16); grain(x, ['#4a9642', '#336f2f', '#2f6a2b', '#448e3d'], 0.55, s); tufts('#285a26', '#357a33', '#5cae53', 4 + (v % 3)); if (v % 3 === 0) { P(x, '#8a6a30', 3 + v, 10); P(x, '#a8803a', 4 + v, 10); } break;
      case 'dirt': P(x, '#9a6b41', 0, 0, 16, 16); grain(x, ['#a7794c', '#8a5e36', '#b08458', '#93653d'], 0.55, s); pebbles(2 + (v % 2), '#a88a6a'); if (v % 4 === 0) line(x, '#7e5432', 2, 9, 6, 11); break;
      case 'path': cells(v, 6, (X, y, k, e, E) => { if (e) P(x, (X + y) % 3 ? '#57504a' : '#4a443e', X, y); else { const col = shade('#a59c8d', (hashi(k, v, 5) - 0.5) * 0.32); P(x, E(X, y - 1) || E(X - 1, y) ? shade(col, 0.24) : E(X, y + 1) || E(X + 1, y) ? shade(col, -0.26) : col, X, y); } }); if (v % 4 === 1) P(x, '#6f9a48', 3, 9); break;
      case 'sand': P(x, '#e2cb8c', 0, 0, 16, 16); grain(x, ['#ecd8a0', '#d6bd7a', '#f3e4b8', '#dcc483'], 0.5, s);
        for (let k = 0; k < 2; k++) { const y0 = 4 + k * 7 + (v % 3); const x0 = Math.floor(hashi(k, s) * 8); for (let i = 0; i < 6; i++) { const yy = y0 + Math.round(Math.sin(i * 0.9) * 0.8); P(x, '#c9ad6a', x0 + i, yy); P(x, '#f6e8c0', x0 + i, yy - 1); } } if (v === 4) { P(x, '#f8e0e8', 10, 12); P(x, '#e8b8c8', 11, 12); } break;
      case 'water': waterBase(x, false, v, f); break;
      case 'deep': waterBase(x, true, v, f); break;
      case 'stone': P(x, '#868c95', 0, 0, 16, 16); grain(x, ['#959ba4', '#787e87', '#a3a9b1', '#7f858e'], 0.55, s); for (let k = 0; k < 2; k++) { const px = 2 + Math.floor(hashi(k, s, 4) * 11), py = 2 + Math.floor(hashi(k, s, 5) * 11); blob(x, px + 1.5, py + 1, 2.2, 1.6, '#9aa0a8'); } if (v % 2 === 0) { line(x, '#636871', 3, 4, 6, 7); line(x, '#636871', 6, 7, 5, 11); } if (v % 3 === 0) { P(x, '#6f9a48', 12, 3); P(x, '#5c8a3c', 13, 4); } break;
      case 'wall': bricks('#8d929b', '#464a52', v % 3 === 0); break;
      case 'brick': bricks('#a9553f', '#5c2b20', false); break;
      case 'roof': { P(x, '#5c1f1c', 0, 0, 16, 16); for (let r = 0; r < 4; r++) { const y = r * 4, off = r % 2 ? 2 : 0; for (let k = -1; k < 5; k++) { const sx = k * 4 + off; const col = shade('#c04f3d', (hashi(k, r, s) - 0.5) * 0.25 - r * 0.03); P(x, col, sx, y, 4, 3); P(x, col, sx + 1, y + 3, 2, 1); P(x, shade(col, 0.25), sx, y, 3, 1); P(x, shade(col, -0.3), sx + 3, y, 1, 3); } } break; }
      case 'wood': { P(x, '#5a3a20', 0, 0, 16, 16); for (let r = 0; r < 4; r++) { const y = r * 4; const col = shade('#b47c47', (hashi(r, s, 1) - 0.5) * 0.2); P(x, col, 0, y, 16, 3); P(x, shade(col, 0.18), 0, y, 16, 1); for (let g = 0; g < 2; g++) { const gx = Math.floor(hashi(r, g, s) * 12); P(x, shade(col, -0.18), gx, y + 1 + g % 2, 3 + Math.floor(hashi(g, r, s) * 4), 1); } const sx = 1 + Math.floor(hashi(r, s, 2) * 14); P(x, '#5a3a20', sx, y, 1, 3); P(x, '#3a2414', sx - 2 < 0 ? 0 : sx - 2, y + 1); } break; }
      case 'carpet': { P(x, '#952a40', 0, 0, 16, 16); grain(x, ['#a33048', '#88243a'], 0.3, s); P(x, '#d4a040', 0, 1, 16, 1); P(x, '#d4a040', 0, 14, 16, 1); P(x, '#6e1a2c', 0, 0, 16, 1); P(x, '#6e1a2c', 0, 15, 16, 1); for (let i = 0; i < 4; i++) { P(x, '#d4a040', 7 - i, 4 + i); P(x, '#d4a040', 8 + i, 4 + i); P(x, '#d4a040', 7 - i, 11 - i); P(x, '#d4a040', 8 + i, 11 - i); } P(x, '#ffe08a', 7, 7, 2, 2); break; }
      case 'snow': P(x, '#edf3f9', 0, 0, 16, 16); grain(x, ['#ffffff', '#dbe5f0', '#e4ecf5'], 0.4, s); for (let y = 0; y < 16; y++) for (let X = 0; X < 16; X++) { const dx = (X - 5 - v) / 6, dy = (y - 10) / 3; if (dx * dx + dy * dy < 1 && bay(X, y) < 0.5) P(x, '#cbd9e8', X, y); } if (v % 2) P(x, '#ffffff', 3 + v, 4); break;
      case 'ice': { P(x, '#a4d7ee', 0, 0, 16, 16); grain(x, ['#b6e2f4', '#93cbe6'], 0.3, s); line(x, '#e2f7ff', 1, 14, 8, 7); line(x, '#e2f7ff', 9, 15, 14, 10); line(x, '#7cb8d8', 3 + v, 2, 7, 6); line(x, '#7cb8d8', 7, 6, 6, 9); break; }
      case 'lava': { const glow = ['#ff8a20', '#ffa62a', '#ffc040', '#ffa62a'][f % 4], core = ['#ffd860', '#ffe88a', '#fff0b0', '#ffe88a'][f % 4];
        cells(v, 5, (X, y, k, e, E) => { if (e) { P(x, glow, X, y); if (!E(X - 1, y) || !E(X + 1, y)) { } if (E(X, y - 1) && E(X, y + 1) && bay(X, y) < 0.4) P(x, core, X, y); } else { const col = shade('#5e1d10', (hashi(k, v, 3) - 0.5) * 0.4); P(x, E(X, y - 1) || E(X - 1, y) ? shade(col, 0.2) : E(X, y + 1) || E(X + 1, y) ? '#9a2e14' : col, X, y); } }); if ((f + v) % 4 === 0) { P(x, core, 4 + v, 6); P(x, glow, 3 + v, 6); } break; }
      case 'swamp': { P(x, '#4a5934', 0, 0, 16, 16); grain(x, ['#56663c', '#3f4e2c', '#5c6e40'], 0.45, s); disc(x, '#32422a', 6 + (v % 4), 9, 4, 2.4); disc(x, '#2a3824', 6 + (v % 4), 9.4, 3, 1.6); P(x, '#4e6a4a', 4 + (v % 4), 8, 2, 1); if (v % 3 === 0) { disc(x, '#5aa040', 12, 4, 2.2, 1.6); P(x, '#4a5934', 12, 3); P(x, '#8ad06a', 11, 3); } if (f) P(x, '#8aa86a', 8 + (v % 4), 9); break; }
      case 'bridge': { waterBase(x, false, v, f); for (let i = 0; i < 4; i++) { const col = shade('#a8733f', (hashi(i, s) - 0.5) * 0.25); P(x, col, 2, i * 4, 12, 3); P(x, shade(col, 0.22), 2, i * 4, 12, 1); P(x, shade(col, -0.3), 2, i * 4 + 2, 12, 1); P(x, '#3a2410', 3, i * 4 + 1); P(x, '#3a2410', 12, i * 4 + 1); } P(x, '#5a3a1c', 0, 0, 2, 16); P(x, '#7a5430', 0, 0, 1, 16); P(x, '#5a3a1c', 14, 0, 2, 16); P(x, '#7a5430', 14, 0, 1, 16); break; }
      case 'farm': { P(x, '#6e4325', 0, 0, 16, 16); for (let r = 0; r < 4; r++) { P(x, '#8c5c33', 0, r * 4, 16, 2); P(x, '#a8723f', 0, r * 4, 16, 1); P(x, '#4a2c17', 0, r * 4 + 3, 16, 1); } grain(x, ['#5e3a20', '#9a6a3a'], 0.15, s); break; }
      case 'cave': P(x, '#3a3240', 0, 0, 16, 16); grain(x, ['#463d4d', '#2f2835', '#524759'], 0.5, s); pebbles(2, '#5a5060'); break;
      case 'void': { P(x, '#07060d', 0, 0, 16, 16); for (let i = 0; i < 5; i++) { const on = hashi(i, v + f, 2) < 0.6; if (on) P(x, i % 2 ? '#8a7cff' : '#ffffff', Math.floor(hashi(i, v, 3) * 16), Math.floor(hashi(i, v, 4) * 16)); } break; }
      default: P(x, '#ff00ff', 0, 0, 16, 16); P(x, '#000', 0, 0, 8, 8); P(x, '#000', 8, 8, 8, 8);
    }
    return c;
  }
  const VARS = 8, tileCache = {};
  function tile(id, v = 0, f = 0) {
    const fr = TILE_FRAMES[id] || 1; f = ((f % fr) + fr) % fr; v = ((v % VARS) + VARS) % VARS;
    let a = tileCache[id]; if (!a) a = tileCache[id] = [];
    if (!a[v]) a[v] = []; return a[v][f] || (a[v][f] = makeTile(id, v, f));
  }

  // =============== 지형 경계 블렌딩 ===============
  // 숫자가 큰 지형이 작은 지형 위로 자연스럽게 번져요
  const PRI = { deep: 0, water: 1, lava: 1, swamp: 2, sand: 3, dirt: 4, cave: 4, grass: 5, grass2: 6, stone: 7, ice: 7.5, snow: 8 };
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
  const MASKS = DIRS.map((_, d) => { const m = new Uint8Array(256); for (let y = 0; y < 16; y++) for (let X = 0; X < 16; X++) { let dist, w;
      if (d < 4) { dist = d === 0 ? y : d === 1 ? 15 - X : d === 2 ? 15 - y : X; const al = d === 0 || d === 2 ? X : y; w = 3.2 + Math.sin(al * 0.95 + d * 2.1) * 0.9 + Math.sin(al * 2.3 + d) * 0.5; }
      else { const cx = d === 4 || d === 5 ? 15.5 : -0.5, cy = d === 4 || d === 7 ? -0.5 : 15.5; dist = Math.hypot(X + 0.5 - cx, y + 0.5 - cy) - 0.5; w = 4.3 + Math.sin(Math.atan2(y - cy, X - cx) * 5 + d) * 0.7; }
      m[y * 16 + X] = dist < w - 0.6 ? 2 : dist < w + 0.5 ? 1 : 0; } return m; });
  const edgeCache = {};
  function edge(X, mask, f, foam) {
    const fr = TILE_FRAMES[X] || 1; const k = X + '|' + mask + '|' + (f % fr) + '|' + (foam ? 1 : 0); if (edgeCache[k]) return edgeCache[k];
    const [c, x] = cv(16, 16); x.drawImage(tile(X, 0, f), 0, 0); const id = x.getImageData(0, 0, 16, 16), d = id.data; const al = new Uint8Array(256);
    for (let p = 0; p < 256; p++) { let a = 0; for (let b = 0; b < 8; b++) if (mask & (1 << b)) { const m = MASKS[b][p]; if (m === 2 || (m === 1 && bay(p & 15, p >> 4) < 0.5)) { a = 1; break; } } al[p] = a; }
    const n = (X0, Y0) => X0 >= 0 && Y0 >= 0 && X0 < 16 && Y0 < 16 && al[Y0 * 16 + X0];
    for (let p = 0; p < 256; p++) { const X0 = p & 15, Y0 = p >> 4;
      if (al[p]) { const rim = !n(X0 - 1, Y0) || !n(X0 + 1, Y0) || !n(X0, Y0 - 1) || !n(X0, Y0 + 1); if (rim) { const t = foam ? 0.8 : 0.84; d[p * 4] *= t; d[p * 4 + 1] *= t; d[p * 4 + 2] *= t; } d[p * 4 + 3] = 255; }
      else if (foam && (n(X0 - 1, Y0) || n(X0 + 1, Y0) || n(X0, Y0 - 1) || n(X0, Y0 + 1))) { d[p * 4] = 220; d[p * 4 + 1] = 242; d[p * 4 + 2] = 255; d[p * 4 + 3] = 190; }
      else d[p * 4 + 3] = 0; }
    x.putImageData(id, 0, 0); return (edgeCache[k] = c);
  }

  // =============== 오브젝트 ===============
  // 크기가 제각각이고, 아래 가운데가 타일 바닥 가운데에 오도록 그려요
  const OBJ_FRAMES = { torch: 4, campfire: 4, portal: 4, crystal: 2, lamp: 2, tree: 4, pine: 4, palm: 4, flag: 4, tallgrass: 2, monument: 2 };
  const SHADOW = { tree: 0.62, pine: 0.48, palm: 0.5, dead: 0.4, rock: 0.45, bush: 0.42, statue: 0.4, well: 0.5, barrel: 0.35, crate: 0.42, chest: 0.4, storage: 0.42, stall: 0.55, monument: 0.4, anvil: 0.38, workbench: 0.45, cactus: 0.3, lamp: 0.2, sign: 0.25, grave: 0.32, crystal: 0.35, stump: 0.35, flag: 0.2, board: 0.4 };
  function canopy(x, cx, cy, R, base, seed) {
    blob(x, cx, cy + 2, R, R * 0.82, shade(base, -0.25), { dark: 0.35 });
    const cl = [[-0.45, 0.15, 0.55], [0.45, 0.15, 0.55], [0, -0.3, 0.62], [-0.25, -0.55, 0.42], [0.3, -0.5, 0.4], [-0.6, -0.15, 0.4], [0.62, -0.15, 0.38]];
    for (const [ox, oy, r] of cl) blob(x, cx + ox * R, cy + oy * R, R * r, R * r * 0.88, base, { light: 0.25 });
    for (let i = 0; i < 18; i++) { const a = hashi(i, seed) * 6.28, rr = Math.sqrt(hashi(i, seed, 2)) * R * 0.85; const px = Math.round(cx + Math.cos(a) * rr), py = Math.round(cy + Math.sin(a) * rr * 0.8); P(x, hashi(i, seed, 3) < 0.5 ? shade(base, 0.38) : shade(base, -0.3), px, py); }
  }
  function makeObj(id, f) {
    let c, x; const S = (w, h) => { [c, x] = cv(w, h); };
    let doOutline = true, oc = '#1e1428';
    const flame = (cx, cy, sc = 1) => { const h = [0, 1, 0, -1][f % 4]; disc(x, '#ff5a1a', cx, cy - 1.6 * sc + h * 0.3, 2.3 * sc, 3.3 * sc); disc(x, '#ffa22e', cx, cy - 1.1 * sc, 1.6 * sc, 2.4 * sc); disc(x, '#fff1a0', cx, cy - 0.6 * sc, 0.8 * sc, 1.3 * sc); if (f % 2) P(x, '#ffd060', Math.round(cx + h), Math.round(cy - 5 * sc)); };
    const sway = [0, 1, 0, -1][f % 4];
    switch (id) {
      case 'tree': { S(32, 40); P(x, '#4a2e18', 13, 26, 6, 14); P(x, '#6b4426', 14, 26, 3, 14); P(x, '#8a5a33', 14, 27, 1, 11); P(x, '#4a2e18', 11, 37, 3, 3); P(x, '#4a2e18', 18, 37, 3, 3); P(x, '#3a2212', 17, 30, 1, 3);
        const [cc, cx2] = cv(32, 32); const xx = x; x = cx2; canopy(x, 16, 15, 13, '#3f9a42', 3); x = xx;
        for (let y = 0; y < 32; y++) { const off = y < 14 ? sway : y < 22 ? (sway > 0 ? 1 : 0) * (y % 2) : 0; x.drawImage(cc, 0, y, 32, 1, off, y, 32, 1); } break; }
      case 'pine': { S(24, 40); P(x, '#4a2e18', 10, 32, 4, 8); P(x, '#6b4426', 11, 32, 2, 8);
        const [cc, c2] = cv(24, 34); const xx = x; x = c2;
        for (let k = 0; k < 4; k++) { const w = 4 + k * 2.4, y0 = 2 + k * 7; for (let r = 0; r < 9; r++) { const ww = Math.round(w * (r / 8)); for (let X = 12 - ww; X <= 12 + ww; X++) { const L = (12 - X) / (ww + 1) - r / 12 + (bay(X, r) - 0.5) * 0.3; P(x, L > 0.35 ? '#3e9a58' : L > -0.2 ? '#2b7a45' : '#1f5c36', X, y0 + r); } } P(x, '#5ab870', 11, y0 + 2, 1, 2); }
        x = xx; for (let y = 0; y < 34; y++) x.drawImage(cc, 0, y, 24, 1, y < 16 ? sway : 0, y, 24, 1); break; }
      case 'palm': { S(32, 40); for (let i = 0; i < 26; i++) { const t = i / 26; const px = Math.round(16 + Math.sin(t * 2.2) * 3 - t * 2); P(x, i % 3 ? '#8a6235' : '#6d4a26', px, 39 - i, 3, 1); P(x, '#a87a45', px, 39 - i); }
        for (const [dx, dy, l] of [[-1, 0.3, 12], [1, 0.3, 12], [-0.8, -0.5, 10], [0.8, -0.5, 10], [-0.2, -1, 7], [0.3, 0.9, 8]]) { for (let i = 0; i < l; i++) { const px = Math.round(15 + dx * i + sway * (i / l)), py = Math.round(11 + dy * i + (i * i) / (l * 1.2)); P(x, '#2e8a36', px, py, 2, 2); P(x, '#5ac25a', px, py); } }
        disc(x, '#6a4a22', 14, 13, 1.6); disc(x, '#6a4a22', 17, 13, 1.6); P(x, '#a8803a', 13, 12); break; }
      case 'dead': { S(24, 36); line(x, '#4b3d33', 12, 35, 12, 12, 3); line(x, '#4b3d33', 12, 22, 5, 12, 2); line(x, '#4b3d33', 13, 18, 20, 9, 2); line(x, '#4b3d33', 6, 14, 3, 7); line(x, '#4b3d33', 19, 11, 19, 5); line(x, '#4b3d33', 12, 13, 10, 6); P(x, '#6b5a4c', 12, 14, 1, 18); P(x, '#2e241c', 14, 25, 1, 6); break; }
      case 'stump': S(16, 16); P(x, '#5a3a1e', 4, 9, 9, 6); P(x, '#6b4426', 5, 9, 4, 6); disc(x, '#c8a070', 8.5, 9, 4.5, 2); disc(x, '#a87a48', 8.5, 9, 3, 1.3); P(x, '#8a5a30', 8, 9); P(x, '#4a2e18', 3, 14, 2, 1); P(x, '#4a2e18', 12, 14, 2, 1); break;
      case 'rock': S(16, 15); blob(x, 8, 9, 7, 5.5, '#868c95', { spec: 1 }); blob(x, 11.5, 11, 3, 2.4, '#7a8089'); P(x, '#6f9a48', 3, 12); P(x, '#5c8a3c', 4, 13, 2, 1); line(x, '#5d626b', 6, 7, 8, 10); break;
      case 'bush': S(16, 14); blob(x, 8, 8, 7.5, 5.5, '#2f7f36'); blob(x, 5.5, 6.5, 3.6, 3, '#3f9a44'); blob(x, 10.5, 6, 3.4, 2.8, '#3f9a44'); for (const [a, b] of [[10, 8], [12, 10], [6, 10], [4, 7]]) { P(x, '#d8304a', a, b); P(x, '#ff8a9a', a, b - 1 < 0 ? 0 : b); } break;
      case 'flowers': S(16, 16); doOutline = false; for (const [fx, fy, col] of [[3, 9, '#ff6d8a'], [8, 6, '#ffe14a'], [12, 10, '#8fb8ff'], [6, 12, '#ffffff'], [11, 4, '#ff9a3c']]) { P(x, '#2f7a28', fx, fy + 1, 1, 3); P(x, '#4aa83a', fx + 1, fy + 2); P(x, col, fx - 1, fy, 3, 1); P(x, col, fx, fy - 1, 1, 3); P(x, shade(col, -0.3), fx + 1, fy); P(x, '#fff5b0', fx, fy); } break;
      case 'tallgrass': S(16, 16); doOutline = false; for (let k = 0; k < 8; k++) { const bx = 1 + k * 2 - (k > 3 ? 1 : 0); const hh = 5 + Math.floor(hashi(k, 3) * 7); const lean = f && k % 2 ? 1 : 0; for (let i = 0; i < hh; i++) P(x, i > hh - 3 ? '#86d66a' : k % 2 ? '#3a8f34' : '#4fae46', bx + (i > hh / 2 ? lean : 0), 15 - i); } break;
      case 'mushroom': S(16, 16); P(x, '#efe6d2', 7, 9, 3, 5); P(x, '#c8bca0', 9, 9, 1, 5); blob(x, 8.5, 8, 5, 3.4, '#d83a3a', { spec: 1 }); P(x, '#ffffff', 6, 6, 2, 1); P(x, '#ffffff', 10, 7); P(x, '#ffffff', 8, 9); P(x, '#efe6d2', 3, 12, 2, 3); blob(x, 4, 11.5, 2.4, 1.6, '#c74a2a'); break;
      case 'fence': S(16, 18); for (const px of [1, 12]) { P(x, '#6b4426', px, 4, 3, 14); P(x, '#a8723f', px, 4, 1, 14); P(x, '#c89058', px, 3, 3, 1); } for (const ry of [7, 12]) { P(x, '#9a6838', 0, ry, 16, 2); P(x, '#c08a52', 0, ry, 16, 1); P(x, '#6b4426', 0, ry + 2, 16, 1); } break;
      case 'crate': S(16, 16); P(x, '#a5703c', 1, 3, 14, 13); P(x, '#7a4f2a', 1, 3, 14, 1); P(x, '#7a4f2a', 1, 15, 14, 1); P(x, '#7a4f2a', 1, 3, 1, 13); P(x, '#7a4f2a', 14, 3, 1, 13); line(x, '#7a4f2a', 2, 4, 13, 14); line(x, '#7a4f2a', 13, 4, 2, 14); P(x, '#c89058', 2, 4, 12, 1); P(x, '#d8a068', 2, 4, 1, 4); break;
      case 'barrel': S(16, 16); for (let X = 3; X < 13; X++) { const L = (X - 3) / 10; P(x, L < 0.3 ? '#b07a43' : L < 0.7 ? '#93602f' : '#6e4522', X, 2, 1, 14); } P(x, '#4a4f57', 3, 4, 10, 1); P(x, '#4a4f57', 3, 12, 10, 1); P(x, '#8a909a', 4, 4, 2, 1); disc(x, '#7a4f2a', 8, 2.5, 5, 1.5); disc(x, '#5a3a1c', 8, 2.5, 3.5, 0.8); break;
      case 'chest': case 'chest_open': { S(16, 16); P(x, '#7a4520', 2, 7, 12, 8); P(x, '#a8662f', 3, 8, 10, 2); P(x, '#5a3016', 2, 14, 12, 1); P(x, '#e0b340', 2, 9, 12, 1); P(x, '#e0b340', 2, 7, 1, 8); P(x, '#e0b340', 13, 7, 1, 8);
        if (id === 'chest') { P(x, '#8a5226', 2, 3, 12, 4); P(x, '#b8743a', 3, 3, 10, 1); P(x, '#e0b340', 2, 6, 12, 1); P(x, '#ffe07a', 7, 5, 2, 3); P(x, '#a07010', 8, 7); } else { P(x, '#3a1e0c', 3, 5, 10, 3); P(x, '#ffe07a', 4, 6, 8, 2); P(x, '#ffffff', 6, 6); P(x, '#8a5226', 2, 0, 12, 4); P(x, '#e0b340', 2, 3, 12, 1); } break; }
      case 'storage': S(16, 16); P(x, '#4a5a7a', 1, 4, 14, 11); P(x, '#6a7a9a', 2, 5, 12, 2); P(x, '#3a4560', 1, 14, 14, 1); P(x, '#c8ccd8', 1, 8, 14, 1); P(x, '#c8ccd8', 1, 4, 1, 11); P(x, '#c8ccd8', 14, 4, 1, 11); P(x, '#ffd23a', 7, 9, 2, 3); P(x, '#a08010', 8, 11); P(x, '#8a9aba', 2, 5, 1, 2); break;
      case 'sign': S(16, 16); P(x, '#6b4426', 7, 9, 2, 7); P(x, '#b8844f', 1, 2, 14, 8); P(x, '#d6a46a', 1, 2, 14, 1); P(x, '#8a5a33', 1, 9, 14, 1); P(x, '#6b4426', 3, 4, 9, 1); P(x, '#6b4426', 3, 6, 6, 1); P(x, '#6b4426', 10, 6, 2, 1); break;
      case 'torch': S(16, 16); P(x, '#6b4426', 7, 8, 2, 8); P(x, '#8a5a33', 7, 8, 1, 8); P(x, '#4a4f57', 6, 7, 4, 2); flame(8, 6, 0.95); break;
      case 'campfire': S(16, 16); line(x, '#5a3a22', 2, 14, 13, 10, 2); line(x, '#7a5030', 2, 10, 13, 14, 2); for (let k = 0; k < 6; k++) blob(x, 2 + k * 2.4, 14.5, 1.3, 1, '#7c8189'); flame(8, 11, 1.35); break;
      case 'well': S(16, 20); P(x, '#6b4426', 2, 3, 2, 10); P(x, '#6b4426', 12, 3, 2, 10); P(x, '#a5463a', 0, 1, 16, 3); P(x, '#c85a48', 0, 1, 16, 1); P(x, '#7a5030', 4, 5, 8, 1); P(x, '#8a909a', 7, 6, 2, 4); blob(x, 8, 15, 7.5, 4.5, '#80858d'); disc(x, '#1e4a80', 8, 14.5, 4.6, 2.3); P(x, '#5aa0e0', 6, 14, 3, 1); break;
      case 'statue': S(16, 32); P(x, '#70757e', 2, 26, 12, 6); P(x, '#a3a8af', 2, 26, 12, 1); blob(x, 8, 10, 3.2, 3, '#a3a8af', { spec: 1 }); P(x, '#9aa0a8', 5, 13, 6, 12); P(x, '#b8bcc2', 6, 13, 2, 12); P(x, '#7a8088', 10, 13, 1, 12); P(x, '#9aa0a8', 3, 14, 2, 7); P(x, '#9aa0a8', 11, 9, 2, 8); P(x, '#d6d9de', 11, 5, 2, 4); P(x, '#ffe080', 11, 4, 2, 1); break;
      case 'cactus': S(16, 20); for (let X = 6; X < 11; X++) P(x, X < 8 ? '#56b862' : X < 10 ? '#3d9a4a' : '#2a7a38', X, 3, 1, 17); P(x, '#3d9a4a', 2, 8, 2, 5); P(x, '#56b862', 2, 8, 1, 5); P(x, '#3d9a4a', 2, 12, 4, 2); P(x, '#3d9a4a', 13, 6, 2, 5); P(x, '#3d9a4a', 11, 10, 4, 2); for (let k = 0; k < 6; k++) P(x, '#e8f0c0', 6 + (k % 3) * 2, 5 + k * 2); P(x, '#ff8ab0', 7, 2, 3, 1); P(x, '#ffd0e0', 8, 1); break;
      case 'portal': { S(16, 24); doOutline = false; P(x, '#4a4458', 1, 4, 3, 20); P(x, '#4a4458', 12, 4, 3, 20); P(x, '#6a6478', 1, 4, 1, 20); disc(x, '#4a4458', 8, 6, 7, 5); const cols = ['#5a2ce0', '#9a5bff', '#ff7af0', '#5ad1ff']; for (let r = 5; r > 0; r--) disc(x, cols[(r + f) % 4], 8, 13, r, r * 1.6); P(x, '#ffffff', 7 + (f % 2), 12, 2, 2); outline(c); break; }
      case 'grave': S(16, 16); blob(x, 8, 5, 4, 3, '#868c95'); P(x, '#868c95', 4, 5, 8, 9); P(x, '#a3a8af', 5, 4, 2, 9); P(x, '#5e636b', 11, 5, 1, 9); P(x, '#4e535b', 7, 6, 2, 6); P(x, '#4e535b', 5, 8, 6, 2); P(x, '#4f7a3a', 2, 14, 12, 2); P(x, '#6aa04a', 3, 14, 3, 1); break;
      case 'crystal': { S(16, 20); const g = f ? 0.15 : 0; for (const [cx, w, hh, col] of [[5, 3, 10, '#46c6e6'], [9, 4, 15, '#5ae0ff'], [12, 3, 8, '#3aa8d0']]) { const x0 = cx - Math.floor(w / 2); P(x, shade(col, g), x0, 20 - hh, w, hh); P(x, shade(col, -0.25), x0 + w - 1, 20 - hh, 1, hh); P(x, '#e8fdff', x0, 20 - hh, 1, hh - 1); P(x, shade(col, g + 0.1), x0 + 1, 19 - hh, Math.max(1, w - 2), 1); } break; }
      case 'lamp': S(16, 32); P(x, '#2a2d34', 7, 8, 2, 22); P(x, '#4a4e58', 7, 8, 1, 22); P(x, '#2a2d34', 4, 29, 8, 3); P(x, '#2a2d34', 4, 2, 8, 2); P(x, '#2a2d34', 5, 1, 6, 1); P(x, f ? '#ffe9a0' : '#ffdc7a', 5, 4, 6, 4); P(x, '#fff8d8', 6, 5, 2, 2); P(x, '#2a2d34', 4, 8, 8, 1); P(x, '#2a2d34', 7, 4, 2, 4); break;
      case 'door': S(16, 16); P(x, '#4a2e18', 3, 1, 10, 15); P(x, '#8a5a33', 4, 2, 8, 14); P(x, '#a5703c', 4, 2, 1, 14); P(x, '#6b4426', 8, 2, 1, 14); P(x, '#4a4f57', 4, 5, 8, 1); P(x, '#4a4f57', 4, 12, 8, 1); P(x, '#e0b340', 10, 9, 1, 2); break;
      case 'bed': S(16, 16); P(x, '#6b4426', 1, 2, 14, 13); P(x, '#f2f2f2', 2, 3, 12, 4); P(x, '#d8d8e0', 2, 6, 12, 1); P(x, '#c23a4a', 2, 7, 12, 7); P(x, '#e05a6a', 2, 7, 12, 1); P(x, '#9a2a3a', 13, 8, 1, 6); break;
      case 'table': S(16, 16); P(x, '#a5703c', 1, 5, 14, 6); P(x, '#c89058', 1, 5, 14, 1); P(x, '#7a4f2a', 1, 10, 14, 1); P(x, '#6b4426', 2, 11, 2, 5); P(x, '#6b4426', 12, 11, 2, 5); P(x, '#ffffff', 6, 6, 3, 2); P(x, '#d8d8e0', 6, 7, 3, 1); break;
      case 'stall': { S(20, 24); P(x, '#6b4426', 1, 8, 2, 16); P(x, '#6b4426', 17, 8, 2, 16); for (let i = 0; i < 5; i++) { P(x, i % 2 ? '#f2f2f2' : '#d83a4a', i * 4, 2, 4, 6); P(x, i % 2 ? '#d8d8e0' : '#a82a3a', i * 4, 7, 4, 1); P(x, i % 2 ? '#f2f2f2' : '#d83a4a', i * 4 + 1, 8, 2, 1); } P(x, '#8a5a33', 0, 16, 20, 4); P(x, '#b07a43', 0, 16, 20, 1); P(x, '#5a3a1c', 0, 20, 20, 1); P(x, '#ffd23a', 4, 14, 3, 2); P(x, '#d83a3a', 9, 14, 2, 2); P(x, '#5ad1ff', 13, 14, 2, 2); break; }
      case 'flag': { S(16, 24); P(x, '#5a5f66', 3, 2, 2, 22); P(x, '#a8adb4', 3, 2, 1, 22); P(x, '#ffd23a', 2, 0, 4, 2); for (let X = 0; X < 10; X++) { const wv = Math.round(Math.sin(X * 0.7 + f * 1.6) * 1.2); P(x, X % 4 < 2 ? '#c23a4a' : '#d84a5a', 5 + X, 3 + wv, 1, 7); P(x, '#ffd23a', 5 + X, 6 + wv); } break; }
      case 'board': S(16, 20); P(x, '#6b4426', 2, 8, 2, 12); P(x, '#6b4426', 12, 8, 2, 12); P(x, '#8a5a33', 0, 2, 16, 11); P(x, '#a8723f', 0, 2, 16, 1); P(x, '#5a3a1c', 0, 12, 16, 1); P(x, '#f0e2b8', 2, 4, 5, 6); P(x, '#f8f0d8', 8, 3, 6, 4); P(x, '#ffd0d0', 9, 8, 4, 3); P(x, '#8a6a3a', 3, 6, 3, 1); P(x, '#8a6a3a', 9, 5, 4, 1); P(x, '#d83a3a', 4, 4); P(x, '#d83a3a', 11, 3); break;
      case 'monument': { S(16, 32); P(x, '#5e636b', 1, 27, 14, 5); P(x, '#868c95', 1, 27, 14, 1); for (let y = 4; y < 27; y++) { const w = 4 + Math.floor((y - 4) / 8); for (let X = 8 - w; X < 8 + w; X++) P(x, X < 8 - w + 2 ? '#a3a8af' : X > 8 + w - 3 ? '#5e636b' : '#868c95', X, y); } P(x, '#868c95', 6, 2, 4, 2); P(x, '#a3a8af', 7, 1, 2, 1); const gl = f ? '#7af0ff' : '#4ac8ff'; for (let k = 0; k < 4; k++) P(x, gl, 7, 8 + k * 4, 2, 2); P(x, gl, 6, 9); P(x, gl, 9, 13); break; }
      case 'anvil': S(16, 14); P(x, '#3a3e46', 2, 3, 12, 4); P(x, '#5a606a', 2, 3, 12, 1); P(x, '#3a3e46', 0, 3, 3, 2); P(x, '#3a3e46', 5, 7, 6, 3); P(x, '#2a2d34', 3, 10, 10, 4); P(x, '#4a4f57', 3, 10, 10, 1); P(x, '#ff9a3a', 9, 2); break;
      case 'workbench': S(16, 16); P(x, '#a5703c', 0, 5, 16, 5); P(x, '#c89058', 0, 5, 16, 1); P(x, '#7a4f2a', 0, 9, 16, 1); P(x, '#6b4426', 1, 10, 2, 6); P(x, '#6b4426', 13, 10, 2, 6); P(x, '#8a909a', 2, 3, 5, 2); P(x, '#6b4426', 6, 3, 3, 1); line(x, '#5a3a1c', 10, 4, 14, 2); P(x, '#c8ccd8', 13, 1, 2, 2); break;
      case 'wwall': S(16, 24); for (let k = 0; k < 4; k++) { const X = k * 4; P(x, shade('#8a5a33', (hashi(k, 2) - 0.5) * 0.2), X, 3, 4, 21); P(x, '#b07a43', X, 3, 1, 21); P(x, '#5a3a1c', X + 3, 3, 1, 21); P(x, '#c89058', X + 1, 1, 2, 2); P(x, '#8a5a33', X, 2, 4, 1); } P(x, '#4a4f57', 0, 8, 16, 1); P(x, '#4a4f57', 0, 18, 16, 1); break;
      case 'swall': { S(16, 24); P(x, '#3e424a', 0, 0, 16, 24); for (let r = 0; r < 6; r++) { const off = r % 2 ? 4 : 0; for (let bx = -off; bx < 16; bx += 8) { const col = shade('#8d929b', (hashi(bx + 9, r, 5) - 0.5) * 0.3); P(x, col, bx + 1, r * 4 + 1, 7, 3); P(x, shade(col, 0.22), bx + 1, r * 4 + 1, 7, 1); P(x, shade(col, -0.22), bx + 1, r * 4 + 3, 7, 1); } } P(x, '#a3a8af', 0, 0, 16, 1); break; }
      case 'crop1': S(16, 16); doOutline = false; for (let k = 0; k < 4; k++) { const X = 2 + k * 4; P(x, '#3a8a2e', X, 11, 1, 3); P(x, '#5ab84a', X - 1, 11); P(x, '#5ab84a', X + 1, 12); } break;
      case 'crop2': S(16, 16); doOutline = false; for (let k = 0; k < 4; k++) { const X = 2 + k * 4; P(x, '#3a8a2e', X, 6, 1, 8); P(x, '#5ab84a', X - 1, 8, 1, 2); P(x, '#5ab84a', X + 1, 10, 1, 2); P(x, '#8ad06a', X, 5, 1, 2); } break;
      case 'crop3': S(16, 18); for (let k = 0; k < 4; k++) { const X = 2 + k * 4; P(x, '#a89030', X, 8, 1, 10); P(x, '#e8c040', X - 1, 2, 3, 6); P(x, '#ffe080', X - 1, 2, 1, 5); P(x, '#c89a20', X + 1, 4, 1, 4); P(x, '#c8a030', X + 1, 12, 1, 2); } oc = '#3a2a10'; break;
      case 'rubble': S(16, 12); doOutline = true; blob(x, 5, 8, 4, 2.5, '#7a7f87'); blob(x, 11, 9, 3.5, 2.2, '#8a5a33'); blob(x, 8, 6, 2.5, 1.8, '#868c95'); break;
      default: S(16, 16); P(x, '#ff00ff', 4, 4, 8, 8);
    }
    if (doOutline && id !== 'portal') outline(c, oc);
    return c;
  }
  const objCache = {};
  function obj(id, f = 0) { const fr = OBJ_FRAMES[id] || 1; f = ((f % fr) + fr) % fr; const k = id + ':' + f; return objCache[k] || (objCache[k] = makeObj(id, f)); }
  const TALL = { tree: 1, pine: 1, palm: 1, dead: 1, statue: 1, lamp: 1, monument: 1, wwall: 1, swall: 1, stall: 1, flag: 1, portal: 1 };

  // =============== 사람형 캐릭터 ===============
  function drawHuman(L, dir, fr, ex = {}) {
    const [c, x] = cv(16, 16); const side = dir === 1 || dir === 2;
    const skin = L.skin || '#f2c9a0', hair = L.hair || '#5a3a22', shirt = L.shirt || '#3b7dd8', pants = L.pants || '#2c2f4a', shoe = L.shoe || '#3a2418';
    const skD = shade(skin, -0.22), hD = shade(hair, -0.3), hL = shade(hair, 0.3), sD = shade(shirt, -0.28), sL = shade(shirt, 0.22), pD = shade(pants, -0.3), eye = ex.eye || '#1e1428';
    const by = fr === 1 || fr === 2 ? 1 : 0;   // 걸을 때 몸이 살짝 내려감
    const swing = fr === 1 ? 1 : fr === 2 ? -1 : 0;
    if (!side) {
      // 다리
      const lA = fr === 1 ? 0 : fr === 2 ? -1 : 0, lB = fr === 2 ? 0 : fr === 1 ? -1 : 0;
      P(x, pants, 5, 12 + lA, 2, 3 + (lA ? 0 : 0)); P(x, pD, 6, 12 + lA, 1, 2); P(x, pants, 9, 12 + lB, 2, 3); P(x, pD, 10, 12 + lB, 1, 2);
      P(x, shoe, 5, 14 + lA, 2, 1); P(x, shoe, 9, 14 + lB, 2, 1); P(x, shade(shoe, 0.3), 5, 14 + lA); P(x, shade(shoe, 0.3), 9, 14 + lB);
      // 몸통
      P(x, shirt, 4, 8 + by, 8, 4); P(x, sD, 10, 8 + by, 2, 4); P(x, sD, 4, 11 + by, 8, 1); P(x, sL, 5, 8 + by, 3, 1); if (dir === 0) P(x, skD, 7, 8 + by, 2, 1);
      if (ex.apron) { P(x, ex.apron, 5, 9 + by, 6, 4); P(x, shade(ex.apron, -0.25), 9, 9 + by, 2, 4); }
      P(x, ex.belt || pD, 4, 11 + by, 8, 1); if (ex.belt) P(x, '#ffd23a', 7, 11 + by);
      // 팔
      P(x, shirt, 3, 8 + by, 1, 2); P(x, sD, 12, 8 + by, 1, 2); P(x, skin, 3, 10 + by + Math.max(0, swing), 1, 2 - Math.max(0, swing)); P(x, skD, 12, 10 + by + Math.max(0, -swing), 1, 2 - Math.max(0, -swing));
      // 머리
      P(x, skin, 4, 2 + by, 8, 6); P(x, skD, 11, 3 + by, 1, 4); P(x, skD, 5, 7 + by, 6, 1); x.clearRect(4, 7 + by, 1, 1); x.clearRect(11, 7 + by, 1, 1);
      if (dir === 0) {
        P(x, eye, 6, 4 + by, 1, 2); P(x, eye, 9, 4 + by, 1, 2); P(x, '#ffffff', 6, 4 + by); P(x, '#ffffff', 9, 4 + by);
        if (ex.blush) { P(x, '#f59a9a', 5, 6 + by); P(x, '#f59a9a', 10, 6 + by); }
        if (ex.beard) { P(x, ex.beard, 5, 6 + by, 6, 3); P(x, shade(ex.beard, -0.2), 5, 8 + by, 6, 1); P(x, ex.beard, 6, 9 + by, 4, 1); P(x, skin, 7, 6 + by, 2, 1); }
        P(x, hair, 4, 1 + by, 8, 2); P(x, hair, 3, 2 + by, 1, 3); P(x, hair, 12, 2 + by, 1, 3); P(x, hair, 4, 3 + by, 2, 1); P(x, hair, 9, 3 + by, 3, 1); P(x, hL, 5, 1 + by, 3, 1); P(x, hD, 11, 2 + by, 1, 2);
        if (L.style === 1) { P(x, hair, 3, 2 + by, 1, 7); P(x, hair, 12, 2 + by, 1, 7); P(x, hD, 12, 5 + by, 1, 4); }
        if (L.style === 2) { P(x, hair, 4, 0 + by, 1, 1); P(x, hair, 7, 0 + by, 1, 1); P(x, hair, 10, 0 + by, 1, 1); }
      } else {
        P(x, hair, 4, 1 + by, 8, 6); P(x, hair, 3, 2 + by, 1, 4); P(x, hair, 12, 2 + by, 1, 4); P(x, hL, 5, 1 + by, 4, 1); P(x, hL, 6, 3 + by, 1, 2); P(x, hD, 10, 2 + by, 2, 5);
        if (L.style === 1) P(x, hair, 4, 7 + by, 8, 2); if (L.style === 3) { P(x, hair, 7, 7 + by, 2, 3); P(x, ex.ribbon || '#d83a4a', 7, 7 + by, 2, 1); }
      }
    } else {
      const fA = fr === 1 ? 2 : fr === 2 ? -1 : 0, fB = -fA;
      P(x, pD, 7 + fB, 12, 2, 3); P(x, shade(shoe, -0.2), 7 + fB, 14, 3, 1);
      P(x, pants, 7 + fA, 12, 2, 3); P(x, shoe, 7 + fA, 14, 3, 1); P(x, shade(shoe, 0.3), 9 + fA, 14);
      P(x, shirt, 5, 8 + by, 6, 4); P(x, sD, 5, 8 + by, 2, 4); P(x, sL, 8, 8 + by, 2, 1); P(x, sD, 5, 11 + by, 6, 1);
      if (ex.apron) P(x, ex.apron, 9, 9 + by, 2, 4); P(x, ex.belt || pD, 5, 11 + by, 6, 1);
      P(x, skin, 5, 2 + by, 7, 6); P(x, skin, 12, 4 + by, 1, 2); P(x, skD, 5, 6 + by, 3, 2); x.clearRect(11, 7 + by, 1, 1);
      P(x, eye, 10, 4 + by, 1, 2); P(x, '#ffffff', 10, 4 + by);
      if (ex.beard) { P(x, ex.beard, 8, 6 + by, 4, 3); P(x, ex.beard, 9, 9 + by, 2, 1); }
      P(x, hair, 5, 1 + by, 7, 2); P(x, hair, 4, 2 + by, 4, 4); P(x, hair, 11, 2 + by, 1, 1); P(x, hL, 6, 1 + by, 3, 1); P(x, hD, 4, 4 + by, 2, 2);
      if (L.style === 1) { P(x, hair, 3, 2 + by, 2, 7); P(x, hD, 3, 6 + by, 1, 3); } if (L.style === 2) { P(x, hair, 6, 0 + by); P(x, hair, 9, 0 + by); } if (L.style === 3) { P(x, hair, 2, 4 + by, 2, 3); P(x, ex.ribbon || '#d83a4a', 3, 4 + by); }
      P(x, sD, 7 + swing, 9 + by, 2, 2); P(x, skin, 7 + swing, 11 + by, 2, 1);
    }
    if (ex.hat) { const h = ex.hat; if (!side) { P(x, h, 3, 1 + by, 10, 2); P(x, h, 5, 0 + by, 6, 1); P(x, shade(h, 0.25), 4, 1 + by, 8, 1); P(x, shade(h, -0.3), 3, 2 + by, 10, 1); } else { P(x, h, 3, 1 + by, 10, 2); P(x, h, 5, 0 + by, 6, 1); P(x, shade(h, 0.25), 5, 0 + by, 3, 1); } }
    if (ex.wizard) { const h = ex.wizard; P(x, h, 3, 1 + by, 10, 2); P(x, h, 5, 0 + by, 6, 1); P(x, shade(h, 0.25), 6, 0 + by, 2, 1); P(x, '#ffe14a', 7, 1 + by, 2, 1); }
    if (ex.helmet) { const h = ex.helmet; if (!side) { P(x, h, 4, 0 + by, 8, 3); P(x, shade(h, 0.35), 5, 0 + by, 3, 1); P(x, h, 3, 2 + by, 1, 3); P(x, h, 12, 2 + by, 1, 3); P(x, shade(h, -0.3), 4, 3 + by, 8, 1); } else { P(x, h, 4, 0 + by, 8, 3); P(x, h, 4, 3 + by, 3, 3); P(x, shade(h, 0.35), 6, 0 + by, 3, 1); } }
    if (ex.crown) { P(x, '#ffd23a', 5, 0 + by, 6, 2); P(x, '#fff080', 5, 0 + by); P(x, '#fff080', 8, 0 + by); P(x, '#ff5a7a', 7, 1 + by, 2, 1); }
    if (ex.dress) { P(x, ex.dress, 3, 11, 10, 3); P(x, shade(ex.dress, 0.22), 3, 11, 10, 1); P(x, shade(ex.dress, -0.25), 10, 11, 3, 3); }
    if (ex.horns) { P(x, '#f0e0c8', 4, 0 + by); P(x, '#f0e0c8', 11, 0 + by); P(x, '#f0e0c8', 3, 1 + by); P(x, '#f0e0c8', 12, 1 + by); }
    if (ex.ears) { P(x, L.skin, 2, 4 + by, 2, 1); P(x, L.skin, 12, 4 + by, 2, 1); P(x, L.skin, 1, 3 + by); P(x, L.skin, 14, 3 + by); }
    if (ex.ribs && !side) { for (let k = 0; k < 3; k++) P(x, '#6a6658', 5, 8 + by + k, 6, 1); P(x, '#d8d4c8', 7, 8 + by, 2, 3); }
    if (dir === 1) return outline(flip(c));
    return outline(c);
  }
  const humanCache = {};
  function human(L, dir, fr, ex) { const k = JSON.stringify([L, dir, fr, ex]); return humanCache[k] || (humanCache[k] = drawHuman(L, dir, fr, ex || {})); }
  const NPC_LOOKS = {
    villager: [{ skin: '#f2c9a0', hair: '#7a4a22', shirt: '#4fa86a', pants: '#5a4030', style: 0 }, {}],
    merchant: [{ skin: '#e8b98c', hair: '#3a2a1a', shirt: '#2f8a6a', pants: '#4a3a2a', style: 0 }, { hat: '#8a5a2a', belt: '#e0b340' }],
    elder: [{ skin: '#f0cfae', hair: '#e8e8e8', shirt: '#7a5aa8', pants: '#4a3a6a', style: 0 }, { beard: '#f2f2f2' }],
    smith: [{ skin: '#b8835a', hair: '#2a1a10', shirt: '#9a3a2a', pants: '#3a3a3a', style: 2 }, { apron: '#5a3a22' }],
    guard: [{ skin: '#f2c9a0', hair: '#3a2a1a', shirt: '#8a96a8', pants: '#3a4a6a', style: 0 }, { helmet: '#a8b4c4', belt: '#5a3a22' }],
    wizard: [{ skin: '#f2d2b0', hair: '#c8c8d8', shirt: '#3a3aa8', pants: '#2a2a6a', style: 1 }, { wizard: '#3a3aa8', beard: '#dcdce8' }],
    princess: [{ skin: '#f6d8bc', hair: '#ffd25a', shirt: '#ff8ab8', pants: '#ff8ab8', style: 1 }, { crown: 1, dress: '#ff6aa8', blush: 1 }],
    kid: [{ skin: '#f6d0a8', hair: '#d8742a', shirt: '#ffc23a', pants: '#3a6ad8', style: 2 }, { blush: 1 }],
    knight: [{ skin: '#f2c9a0', hair: '#3a2a1a', shirt: '#c0c8d4', pants: '#8a96a8', style: 0 }, { helmet: '#d4dce8', belt: '#c23a4a' }],
    ninja: [{ skin: '#f2c9a0', hair: '#1a1a24', shirt: '#2a2a3a', pants: '#2a2a3a', style: 3 }, { belt: '#c23a4a', hat: '#1a1a24' }],
    farmer: [{ skin: '#e8b98c', hair: '#6a4a2a', shirt: '#d8c070', pants: '#4a6a9a', style: 0 }, { hat: '#e8c870' }],
  };

  // =============== 몬스터 ===============
  function makeMon(id, fr) {
    let c, x; const S = (w, h) => { [c, x] = cv(w, h); }; S(16, 16); const b = fr ? 1 : 0;
    switch (id) {
      case 'slime': { const sq = fr ? 0.7 : 0; blob(x, 8, 11.2 + sq * 0.5, 7 + sq, 4.8 - sq, '#3cbf58', { spec: 1, light: 0.3 }); disc(x, 'rgba(255,255,255,0.18)', 6, 12, 2, 1); P(x, '#2a9a48', 5, 13 + b, 1, 1); P(x, '#2a9a48', 10, 14, 1, 1);
        P(x, '#1a2a1e', 6, 10 + b, 1, 2); P(x, '#1a2a1e', 10, 10 + b, 1, 2); P(x, '#ffffff', 6, 10 + b); P(x, '#ffffff', 10, 10 + b); P(x, '#1a5a2a', 8, 12 + b, 1, 1); break; }
      case 'bat': { blob(x, 8, 8.5, 3, 3, '#5a3a7a'); P(x, '#5a3a7a', 6, 4, 1, 2); P(x, '#5a3a7a', 10, 4, 1, 2); P(x, '#ff4a5a', 7, 7); P(x, '#ff4a5a', 9, 7); P(x, '#ffffff', 7, 10); P(x, '#ffffff', 9, 10);
        const wy = fr ? -4 : 3; for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) { const X = 8 + s * (3 + i), Y = 8 + Math.round(wy * i / 6); P(x, '#7a5a9a', X, Y, 1, 3 - (i > 3 ? 1 : 0)); P(x, '#4a2a6a', X, Y); } } break; }
      case 'wolf': { blob(x, 7, 8.5, 5, 3, '#7a7f8a', { light: 0.25 }); P(x, '#c8ccd4', 4, 10, 6, 1); blob(x, 12, 6, 2.8, 2.6, '#7a7f8a'); P(x, '#7a7f8a', 14, 6, 2, 2); P(x, '#c8ccd4', 14, 7, 2, 1); P(x, '#1a1a24', 15, 6); P(x, '#7a7f8a', 11, 2, 1, 2); P(x, '#5f646e', 13, 3, 1, 2); P(x, '#ffd23a', 12, 5); P(x, '#8a8f9a', 1, 6 - b, 2, 2); P(x, '#a8adb8', 0, 5 - b, 1, 1);
        const l = fr ? 1 : 0; P(x, '#5f646e', 3 - l, 11, 2, 4); P(x, '#5f646e', 9 + l, 11, 2, 4); P(x, '#4a4f58', 5 + l, 11, 1, 4); P(x, '#4a4f58', 11 - l, 11, 1, 4); break; }
      case 'goblin': return human({ skin: '#6ab84a', hair: '#3a2a1a', shirt: '#8a5a2a', pants: '#5a3a1a', style: 0 }, 2, fr ? 1 : 0, { eye: '#ffde3a', belt: '#3a2a1a', ears: 1 });
      case 'skeleton': return human({ skin: '#e8e4d8', hair: '#e8e4d8', shirt: '#d8d4c8', pants: '#c8c4b8', shoe: '#a8a498', style: 0 }, 0, fr ? 1 : 2, { eye: '#1a1a1a', ribs: 1 });
      case 'imp': return human({ skin: '#c84a6a', hair: '#3a1a2a', shirt: '#6a2a4a', pants: '#3a1a2a', style: 2 }, 0, fr ? 1 : 2, { eye: '#ffde3a', horns: 1 });
      case 'ghost': { const a = fr ? 1 : 0; for (let y = 1; y < 15; y++) for (let X = 2; X < 14; X++) { const dx = (X - 7.5) / 6, dy = (y - 7) / 6; const inHead = dx * dx + dy * dy <= 1 || (y >= 7 && y < 13); const tail = y >= 13 && ((X + a) % 3 !== 0); if (!(inHead || tail)) continue; const L = -(dx * 0.5 + dy * 0.6); P(x, L > 0.3 ? 'rgba(250,252,255,0.95)' : L > -0.3 ? 'rgba(220,230,250,0.88)' : 'rgba(170,180,220,0.82)', X, y); }
        P(x, '#2a2a4a', 5, 6, 2, 3); P(x, '#2a2a4a', 9, 6, 2, 3); P(x, '#8ad8ff', 5, 6); P(x, '#8ad8ff', 9, 6); P(x, '#2a2a4a', 7, 10, 2, 1 + a); break; }
      case 'golem': { S(32, 32); const r = fr ? -2 : 0;
        blob(x, 16, 15, 9, 8, '#7a756b', { spec: 1 }); blob(x, 5, 16 + r, 4, 6, '#6e6a62'); blob(x, 27, 16 - r, 4, 6, '#6e6a62'); blob(x, 5, 23 + r, 3.5, 3, '#5f5b54'); blob(x, 27, 23 - r, 3.5, 3, '#5f5b54');
        blob(x, 11, 27, 4, 4, '#5f5b54'); blob(x, 21, 27, 4, 4, '#5f5b54'); blob(x, 16, 7, 5, 4, '#8a857b', { spec: 1 });
        P(x, '#4be0ff', 13, 7, 2, 1); P(x, '#4be0ff', 17, 7, 2, 1); P(x, '#c8faff', 13, 7); P(x, '#c8faff', 17, 7); for (const [a, bb] of [[14, 13], [16, 16], [18, 13], [12, 18], [20, 18]]) P(x, fr ? '#7af0ff' : '#3ab8d8', a, bb);
        for (let k = 0; k < 6; k++) P(x, k % 2 ? '#4a8a3a' : '#6aaa4a', 9 + k * 2, 9 + (k % 3)); line(x, '#4e4a44', 10, 14, 13, 19); line(x, '#4e4a44', 22, 13, 20, 18); break; }
      case 'dragon': { S(32, 24); const w = fr ? -5 : 0;
        for (let i = 0; i < 10; i++) { P(x, '#a02a2a', 6 + i, 6 + w * (1 - i / 10) + i * 0.3, 1, 8 - i * 0.4); } for (let i = 0; i < 9; i++) P(x, '#c84a3a', 7 + i, 7 + w * (1 - i / 9) + i * 0.3, 1, 1);
        blob(x, 15, 14, 8, 5, '#c23a3a', { spec: 1 }); P(x, '#ffcf8a', 10, 16, 10, 2); P(x, '#f0b070', 11, 17, 8, 1);
        blob(x, 25, 9, 4, 3.4, '#c23a3a', { spec: 1 }); P(x, '#c23a3a', 28, 9, 3, 2); P(x, '#ffcf8a', 28, 10, 3, 1); P(x, '#ffde3a', 26, 8); P(x, '#1a1a24', 26, 8, 1, 1); P(x, '#ffde3a', 27, 8); P(x, '#f0e0c8', 23, 5, 1, 2); P(x, '#f0e0c8', 25, 4, 1, 2); P(x, '#c23a3a', 21, 11, 3, 3);
        for (let i = 0; i < 7; i++) P(x, '#a02a2a', 7 - i, 15 + Math.round(Math.sin(i * 0.8 + fr) * 1.2), 2, 2); P(x, '#ffde3a', 0, 15, 2, 1);
        P(x, '#8a2020', 11, 18, 3, 5); P(x, '#8a2020', 18, 18, 3, 5); P(x, '#f0e0c8', 11, 23, 3, 1); P(x, '#f0e0c8', 18, 23, 3, 1); break; }
      case 'mushroom': { blob(x, 8, 6, 7, 4.5, '#c8402a', { spec: 1 }); P(x, '#ffffff', 4, 4, 2, 2); P(x, '#ffffff', 10, 3, 2, 1); P(x, '#ffffff', 8, 6); P(x, '#ffffff', 12, 6); P(x, '#f0e2c8', 5, 9, 6, 5); P(x, '#c8b898', 9, 9, 2, 5); P(x, '#1a1a24', 6, 10, 1, 2); P(x, '#1a1a24', 9, 10, 1, 2); P(x, '#b8a888', 5 + (fr ? 1 : 0), 14, 2, 2); P(x, '#b8a888', 9 - (fr ? 1 : 0), 14, 2, 2); break; }
      case 'snake': { const w = fr ? 1 : -1; for (let k = 0; k < 6; k++) blob(x, 3 + k * 2, 12 + (k % 2 ? w : -w) * 0.8, 1.9, 1.7, k % 2 ? '#4a9a3a' : '#5ab84a'); blob(x, 13, 8, 2.7, 2.3, '#5ab84a', { spec: 1 }); P(x, '#ffde3a', 14, 7); P(x, '#1a1a24', 14, 7); P(x, '#ff4a5a', 15, 9, 1, 1); P(x, '#ffe8a0', 12, 10, 2, 1); break; }
      default: P(x, '#ff00ff', 4, 4, 8, 8);
    }
    return outline(c);
  }
  const monCache = {};
  function mon(id, fr) { const k = id + fr; return monCache[k] || (monCache[k] = makeMon(id, fr)); }

  // =============== 아이템 아이콘 ===============
  function makeItem(id) {
    const [c, x] = cv(16, 16);
    const blade = (col, hi, len = 9) => { for (let i = 0; i < len; i++) { P(x, col, 4 + i, 11 - i, 2, 2); P(x, hi, 5 + i, 11 - i, 1, 1); P(x, shade(col, -0.3), 5 + i, 12 - i); } };
    switch (id) {
      case 'sword_wood': blade('#b8844f', '#d6a46a'); P(x, '#7a4f2a', 2, 10, 5, 2); P(x, '#7a4f2a', 3, 9, 2, 5); P(x, '#5a3a1c', 1, 13, 2, 2); break;
      case 'sword': blade('#c8d2de', '#ffffff', 10); P(x, '#e0b340', 2, 10, 5, 2); P(x, '#e0b340', 3, 9, 2, 5); P(x, '#6a3a1c', 1, 13, 2, 2); P(x, '#ffe080', 2, 10); break;
      case 'dagger': blade('#c8d2de', '#ffffff', 6); P(x, '#4a4a5a', 3, 10, 4, 2); P(x, '#6a3a1c', 2, 12, 2, 2); break;
      case 'axe': line(x, '#7a4f2a', 3, 14, 11, 3, 2); blob(x, 12, 5, 4, 3.4, '#a8b0bc', { spec: 1 }); P(x, '#e8eef6', 14, 2, 1, 6); P(x, '#7a4f2a', 10, 4, 2, 2); break;
      case 'pickaxe': line(x, '#7a4f2a', 3, 14, 10, 4, 2); for (let i = 0; i < 6; i++) { P(x, '#8a909a', 6 + i, 2 + Math.round(Math.abs(i - 2.5) * 0.6), 2, 2); } P(x, '#c8ccd8', 7, 2); P(x, '#c8ccd8', 13, 4); break;
      case 'hoe': line(x, '#7a4f2a', 3, 14, 11, 3, 2); P(x, '#8a909a', 9, 1, 5, 2); P(x, '#8a909a', 12, 3, 2, 3); P(x, '#c8ccd8', 9, 1, 3, 1); break;
      case 'hammer': line(x, '#7a4f2a', 3, 14, 9, 6, 2); P(x, '#8a909a', 7, 1, 8, 6); P(x, '#b8bec8', 7, 1, 8, 1); P(x, '#5a606a', 7, 6, 8, 1); break;
      case 'spear': line(x, '#7a4f2a', 2, 15, 11, 6, 1); line(x, '#7a4f2a', 3, 15, 12, 6, 1); P(x, '#c8d2de', 11, 3, 3, 3); P(x, '#c8d2de', 13, 1, 2, 2); P(x, '#ffffff', 12, 3); break;
      case 'staff': line(x, '#7a4f2a', 3, 15, 11, 5, 2); blob(x, 12, 4, 3, 3, '#ff5a2a', { spec: 1 }); P(x, '#e0b340', 9, 6, 3, 1); break;
      case 'wand': line(x, '#e8e0f0', 3, 14, 10, 7, 1); P(x, '#ffd23a', 10, 3, 3, 3); P(x, '#ffd23a', 11, 2); P(x, '#ffd23a', 11, 6); P(x, '#ffd23a', 9, 4); P(x, '#ffd23a', 13, 4); P(x, '#fff8c0', 11, 4); break;
      case 'bow': for (let i = 0; i < 12; i++) { const a = -1.1 + i * 0.2; P(x, i % 3 ? '#8a5a2a' : '#a87a48', Math.round(5 + Math.cos(a) * 8) - 2, Math.round(8 + Math.sin(a) * 7), 2, 1); } line(x, '#e8e8e8', 4, 1, 4, 15); break;
      case 'armor_leather': case 'armor': { const col = id === 'armor' ? '#a8b4c4' : '#8a5a33'; P(x, col, 3, 3, 10, 11); P(x, col, 1, 3, 3, 5); P(x, col, 12, 3, 3, 5); P(x, shade(col, 0.3), 4, 4, 3, 6); P(x, shade(col, -0.3), 10, 4, 3, 9); P(x, '#00000033', 6, 3, 4, 2); P(x, shade(col, -0.35), 3, 13, 10, 1); if (id === 'armor') P(x, '#e0b340', 7, 7, 2, 2); break; }
      case 'shield': blob(x, 8, 7, 6, 6, '#a8b4c4', { spec: 1 }); P(x, '#a8b4c4', 3, 7, 10, 4); disc(x, '#a8b4c4', 8, 11, 4, 4); P(x, '#3a6ad8', 7, 3, 2, 10); P(x, '#3a6ad8', 4, 6, 8, 2); break;
      case 'helmet': blob(x, 8, 8, 6, 5, '#a8b4c4', { spec: 1 }); P(x, '#a8b4c4', 2, 8, 12, 5); P(x, '#1a1a24', 4, 9, 8, 2); P(x, '#c23a4a', 7, 1, 2, 3); break;
      case 'boots': P(x, '#7a5a3a', 3, 3, 5, 9); P(x, '#7a5a3a', 3, 10, 10, 4); P(x, '#a07a50', 4, 3, 2, 8); P(x, '#ffffff', 10, 4, 3, 1); P(x, '#d8f0ff', 11, 6, 3, 1); P(x, '#4a3a2a', 3, 13, 10, 1); break;
      case 'ring': disc(x, '#e0b340', 8, 9, 5, 5); x.clearRect(6, 7, 4, 5); P(x, '#fff080', 5, 7); P(x, '#ff4a7a', 6, 2, 4, 3); P(x, '#ffb0c8', 7, 2, 1, 1); break;
      case 'crown': P(x, '#ffd23a', 2, 6, 12, 7); P(x, '#ffd23a', 2, 3, 2, 3); P(x, '#ffd23a', 7, 2, 2, 4); P(x, '#ffd23a', 12, 3, 2, 3); P(x, '#fff080', 2, 6, 12, 1); P(x, '#ff4a5a', 7, 8, 2, 2); P(x, '#4ad8ff', 4, 9); P(x, '#4ad8ff', 11, 9); P(x, '#c8981a', 2, 12, 12, 1); break;
      case 'potion_r': case 'potion_b': case 'potion_g': case 'potion_p': { const col = { potion_r: '#e23a4a', potion_b: '#3a6ae2', potion_g: '#3ac25a', potion_p: '#b04ae2' }[id]; P(x, '#d8e8f0', 6, 1, 4, 4); P(x, '#8a5a2a', 6, 1, 4, 1); disc(x, '#d8e8f0', 8, 10, 5, 5); blob(x, 8, 11, 4, 3.4, col, { spec: 1 }); P(x, '#ffffff', 5, 8, 1, 2); break; }
      case 'apple': blob(x, 8, 10, 5.5, 5, '#d83a3a', { spec: 1 }); P(x, '#6a4426', 8, 2, 1, 4); P(x, '#4aa84c', 9, 3, 3, 2); break;
      case 'berry': for (const [a, bb] of [[6, 9], [10, 9], [8, 12], [8, 7]]) blob(x, a, bb, 2.2, 2.2, '#5a3ad8', { spec: 1 }); P(x, '#3a8a3a', 7, 3, 3, 2); break;
      case 'meat': blob(x, 9, 8, 5, 4, '#b84a3a', { spec: 1 }); P(x, '#f0e8d8', 2, 11, 4, 2); P(x, '#f0e8d8', 1, 10, 2, 1); P(x, '#f0e8d8', 1, 13, 2, 1); break;
      case 'fish': blob(x, 8, 8, 5, 3, '#6ab0e0', { spec: 1 }); P(x, '#6ab0e0', 1, 5, 3, 7); P(x, '#1a1a24', 11, 7); break;
      case 'bread': blob(x, 8, 9, 6.5, 4, '#c88a3a', { spec: 1 }); for (let k = 0; k < 3; k++) line(x, '#8a5a1a', 5 + k * 3, 7, 6 + k * 3, 10); break;
      case 'wheat': for (let k = 0; k < 3; k++) { line(x, '#a89030', 5 + k * 3, 15, 6 + k * 2, 5); P(x, '#e8c040', 5 + k * 2, 2, 2, 5); P(x, '#ffe080', 5 + k * 2, 2, 1, 4); } break;
      case 'seed': for (const [a, bb] of [[5, 7], [9, 6], [7, 10], [11, 10], [4, 11]]) { P(x, '#c8a060', a, bb, 2, 2); P(x, '#f0d090', a, bb); } break;
      case 'scroll': P(x, '#f0e2b8', 3, 3, 10, 10); P(x, '#c8b488', 2, 2, 12, 2); P(x, '#c8b488', 2, 12, 12, 2); P(x, '#8a6a3a', 5, 6, 6, 1); P(x, '#8a6a3a', 5, 8, 5, 1); P(x, '#c23a4a', 9, 10, 2, 2); break;
      case 'book': P(x, '#5a3aa8', 3, 2, 10, 12); P(x, '#7a5ac8', 3, 2, 2, 12); P(x, '#f0e8d8', 12, 3, 1, 10); P(x, '#ffd23a', 7, 6, 3, 3); P(x, '#fff080', 7, 6); break;
      case 'gel': blob(x, 8, 10, 5, 4, '#5fd877', { spec: 1 }); break;
      case 'bone': line(x, '#efe8d8', 4, 12, 12, 4, 2); disc(x, '#efe8d8', 3.5, 12.5, 1.6); disc(x, '#efe8d8', 5, 14, 1.6); disc(x, '#efe8d8', 12, 3, 1.6); disc(x, '#efe8d8', 13.5, 4.5, 1.6); break;
      case 'fur': blob(x, 8, 8, 6, 5, '#8a8f9a'); P(x, '#6a6f7a', 3, 11, 2, 2); P(x, '#6a6f7a', 11, 11, 2, 2); break;
      case 'gem': P(x, '#4ad8ff', 4, 4, 8, 3); P(x, '#2ab0e0', 3, 6, 10, 2); for (let i = 0; i < 5; i++) P(x, i % 2 ? '#2ab0e0' : '#1a90c0', 4 + i, 8 + i, Math.max(1, 8 - i * 2), 1); P(x, '#e8fdff', 5, 4, 2, 2); break;
      case 'key': disc(x, '#e0b340', 5, 6, 3.2); x.clearRect(4, 5, 2, 2); P(x, '#e0b340', 7, 6, 7, 2); P(x, '#e0b340', 11, 8, 1, 2); P(x, '#e0b340', 13, 8, 1, 3); P(x, '#fff080', 7, 6, 6, 1); break;
      case 'coin': blob(x, 8, 8, 6, 6, '#ffd23a', { spec: 1 }); disc(x, '#e0b020', 8, 8, 3.5); P(x, '#fff0a0', 7, 5, 2, 6); break;
      case 'star': for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; line(x, '#ffd23a', 8, 8, Math.round(8 + Math.cos(a) * 7), Math.round(8 + Math.sin(a) * 7), 2); } disc(x, '#ffd23a', 8, 8.5, 3); P(x, '#fff0a0', 7, 6, 2, 2); break;
      case 'heart': disc(x, '#e23a5a', 5, 6, 3.4); disc(x, '#e23a5a', 11, 6, 3.4); for (let i = 0; i < 7; i++) P(x, '#e23a5a', 2 + i, 7 + i, 12 - i * 2, 1); P(x, '#ff9ab0', 4, 4, 2, 2); break;
      case 'ore': blob(x, 8, 9, 6, 5, '#7c8189', { spec: 1 }); P(x, '#ffb84a', 5, 7, 2, 2); P(x, '#ffb84a', 9, 10, 2, 2); P(x, '#ffb84a', 10, 6); break;
      case 'iron': P(x, '#8a909a', 2, 7, 12, 5); P(x, '#c8ccd8', 3, 7, 10, 1); P(x, '#5a606a', 2, 11, 12, 1); P(x, '#a8b0bc', 4, 5, 8, 2); P(x, '#d8dce8', 5, 5, 6, 1); break;
      case 'stone': blob(x, 6, 10, 4, 3.4, '#868c95', { spec: 1 }); blob(x, 11, 9, 3.4, 3, '#9aa0a8', { spec: 1 }); break;
      case 'wood': P(x, '#8a5a33', 1, 4, 13, 4); P(x, '#8a5a33', 2, 9, 13, 4); P(x, '#a8723f', 1, 4, 13, 1); P(x, '#a8723f', 2, 9, 13, 1); disc(x, '#c8a070', 14, 6, 1.6, 2); disc(x, '#c8a070', 15, 11, 1.6, 2); P(x, '#6b4426', 3, 6, 6, 1); P(x, '#6b4426', 5, 11, 6, 1); break;
      case 'herb': line(x, '#3a8a3a', 8, 15, 8, 6); blob(x, 5, 7, 3, 2, '#4ab84a'); blob(x, 11, 5, 3, 2, '#4ab84a'); blob(x, 8, 3, 2, 2.6, '#5ad85a'); break;
      case 'flagitem': P(x, '#5a5f66', 3, 1, 2, 14); P(x, '#c23a4a', 5, 2, 8, 6); P(x, '#ffd23a', 7, 4, 3, 2); break;
      default: P(x, '#ff00ff', 4, 4, 8, 8);
    }
    return outline(c);
  }
  const itemCache = {};
  function item(id) { return itemCache[id] || (itemCache[id] = makeItem(id)); }

  const LISTS = {
    mon: ['slime', 'bat', 'wolf', 'goblin', 'skeleton', 'ghost', 'golem', 'mushroom', 'snake', 'dragon', 'imp'],
    npc: Object.keys(NPC_LOOKS),
    item: ['sword_wood', 'sword', 'dagger', 'axe', 'pickaxe', 'hoe', 'hammer', 'spear', 'staff', 'wand', 'bow', 'armor_leather', 'armor', 'shield', 'helmet', 'boots', 'ring', 'crown', 'potion_r', 'potion_b', 'potion_g', 'potion_p', 'apple', 'berry', 'meat', 'fish', 'bread', 'wheat', 'seed', 'scroll', 'book', 'gel', 'bone', 'fur', 'gem', 'key', 'coin', 'star', 'heart', 'ore', 'iron', 'stone', 'wood', 'herb', 'flagitem'],
  };
  // 'b:xxx' 기본 그림, 'o:xxx' 오브젝트 그림, 't:xxx' 타일 그림, 그 외 dataURL
  const imgCache = {};
  let BO_IDS = [];
  function src(s, kind, fr = 0, dir = 0) {
    if (!s) return null;
    if (s.startsWith('o:')) return obj(s.slice(2), fr);
    if (s.startsWith('t:')) return tile(s.slice(2), 0, fr);
    if (s.startsWith('b:')) {
      const id = s.slice(2);
      if (NPC_LOOKS[id]) { const [L, ex] = NPC_LOOKS[id]; return human(L, dir, fr, ex); }
      if (kind !== 'item' && LISTS.mon.includes(id)) return mon(id, fr);
      if (LISTS.item.includes(id)) return item(id);
      if (LISTS.mon.includes(id)) return mon(id, fr);
      if (BO_IDS.includes(id)) return obj(id, fr);
      return tile(id, 0, fr);
    }
    let im = imgCache[s]; if (!im) { im = new Image(); im.src = s; imgCache[s] = im; }
    return im.complete && im.naturalWidth ? im : null;
  }
  function setBuiltins(bt, bo) { BO_IDS = Object.keys(bo); }

  function sheet(kind, ids) {
    const cols = 8, cw = kind === 'obj' ? 32 : kind === 'mon' ? 32 : 16, ch = kind === 'obj' ? 40 : kind === 'mon' ? 32 : 16, pad = 2; const rows = Math.ceil(ids.length / cols);
    const [c, x] = cv(cols * (cw + pad) + pad, rows * (ch + pad) + pad);
    ids.forEach((id, i) => { const cx = pad + (i % cols) * (cw + pad), cy = pad + Math.floor(i / cols) * (ch + pad);
      const im = kind === 'tile' ? tile(id, 0, 0) : kind === 'obj' ? obj(id, 0) : kind === 'mon' ? mon(id, 0) : kind === 'npc' ? human(NPC_LOOKS[id][0], 0, 0, NPC_LOOKS[id][1]) : item(id);
      x.drawImage(im, cx + Math.floor((cw - im.width) / 2), cy + (ch - im.height)); });
    return c;
  }
  return { cv, hashi, shade, mix, outline, flip, tile, edge, PRI, DIRS, obj, human, mon, item, src, TALL, SHADOW, TILE_FRAMES, OBJ_FRAMES, NPC_LOOKS, LISTS, sheet, setBuiltins, disc, P, line, blob, VARS };
})();
