// =============================================================
//  기본 지급 픽셀아트 시트 (타일 / 오브젝트 / 몬스터 / NPC / 아이템)
//  전부 코드로 그려서 16x16 픽셀 시트로 만들어요.
// =============================================================
const ART = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; }
  function hashi(x, y, s = 0) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function hexrgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function shade(hex, a) { let [r, g, b] = hexrgb(hex); if (a > 0) { r += (255 - r) * a; g += (255 - g) * a; b += (255 - b) * a; } else { r *= 1 + a; g *= 1 + a; b *= 1 + a; } return '#' + [r, g, b].map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join(''); }
  const P = (x, c, X, Y, W = 1, H = 1) => { x.fillStyle = c; x.fillRect(X, Y, W, H); };
  function disc(x, c, cx, cy, rx, ry = rx) { x.fillStyle = c; for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let X = Math.floor(cx - rx); X <= cx + rx; X++) { const dx = (X + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) x.fillRect(X, y, 1, 1); } }
  function line(x, c, x0, y0, x1, y1, w = 1) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); x.fillStyle = c; for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; x.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), w, w); } }
  function outline(c, col = '#1b1424') {
    const x = c.getContext('2d'), w = c.width, h = c.height; const d = x.getImageData(0, 0, w, h), a = d.data, o = new Uint8ClampedArray(a); const [r, g, b] = hexrgb(col);
    for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const i = (y * w + X) * 4; if (a[i + 3] > 20) continue; const n = (xx, yy) => xx >= 0 && yy >= 0 && xx < w && yy < h && a[(yy * w + xx) * 4 + 3] > 120; if (n(X - 1, y) || n(X + 1, y) || n(X, y - 1) || n(X, y + 1)) { o[i] = r; o[i + 1] = g; o[i + 2] = b; o[i + 3] = 255; } }
    x.putImageData(new ImageData(o, w, h), 0, 0); return c;
  }
  function flip(c) { const [n, x] = cv(c.width, c.height); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0); return n; }

  // ---------------- 타일 ----------------
  const TILE_FRAMES = { water: 4, deep: 4, lava: 4, swamp: 2, void: 2, bridge: 4 };
  function waterBase(x, deep, v, f) {
    const b = deep ? '#25569a' : '#3a86cc'; P(x, b, 0, 0, 16, 16);
    for (let i = 0; i < 18; i++) { const r = hashi(i, v, 9); if (r < 0.5) P(x, shade(b, deep ? -0.12 : -0.08), (i * 7) % 16, (i * 5 + v) % 16, 2, 1); }
    for (let k = 0; k < 3; k++) { const wx = Math.floor(hashi(k, v, 5) * 16 + f * 2) % 16, wy = (k * 5 + v * 3 + 2) % 15; P(x, shade(b, 0.35), wx, wy, 3, 1); P(x, shade(b, 0.6), (wx + 1) % 16, wy, 1, 1); }
  }
  function makeTile(id, v, f) {
    const [c, x] = cv(16, 16); const s = v * 7 + 1 + id.length * 31;
    const sp = (base, cols, d) => { P(x, base, 0, 0, 16, 16); for (let i = 0; i < 256; i++) { const r = hashi(i & 15, i >> 4, s); if (r < d) P(x, cols[Math.floor(hashi(i, s, 3) * cols.length)], i & 15, i >> 4); } };
    const blades = (dark, light, n) => { for (let k = 0; k < n; k++) { const gx = Math.floor(hashi(k, s, 1) * 15), gy = Math.floor(hashi(k, s, 2) * 13) + 1; P(x, dark, gx, gy, 1, 2); P(x, light, gx, gy - 1, 1, 1); } };
    const bricks = (base, mortar) => { P(x, mortar, 0, 0, 16, 16); for (let r = 0; r < 4; r++) { const off = r % 2 ? 4 : 0; for (let bx = -off; bx < 16; bx += 8) { const col = shade(base, (hashi(bx + 9, r, s) - 0.5) * 0.25); P(x, col, bx + 1, r * 4 + 1, 7, 3); P(x, shade(col, 0.18), bx + 1, r * 4 + 1, 7, 1); P(x, shade(col, -0.2), bx + 1, r * 4 + 3, 7, 1); } } };
    switch (id) {
      case 'grass': sp('#5aa646', ['#69ba53', '#4f973d', '#72c55b'], 0.26); blades('#478a37', '#7fd066', 4); if (v === 3) { P(x, '#ffffff', 4, 6); P(x, '#ffe14a', 11, 11); P(x, '#ff8ab0', 8, 3); } break;
      case 'grass2': sp('#3b8238', ['#479442', '#327030', '#2c652a'], 0.34); blades('#2b5f29', '#56a84f', 5); break;
      case 'dirt': sp('#9a6a3f', ['#a97a4b', '#875c33', '#b2875b'], 0.3); for (let k = 0; k < 3; k++) { const px = Math.floor(hashi(k, s, 4) * 14), py = Math.floor(hashi(k, s, 6) * 14); P(x, '#7a5230', px, py + 1, 2, 1); P(x, '#c0976a', px, py, 2, 1); } break;
      case 'path': { P(x, '#615a52', 0, 0, 16, 16); const st = [[0, 0, 7, 5], [7, 0, 9, 5], [0, 5, 5, 6], [5, 5, 6, 6], [11, 5, 5, 6], [0, 11, 8, 5], [8, 11, 8, 5]]; for (const [a, b, w, h] of st) { const col = shade('#a59c8e', (hashi(a, b, s) - 0.5) * 0.22); P(x, col, a + 1, b + 1, w - 1, h - 1); P(x, shade(col, 0.22), a + 1, b + 1, w - 1, 1); P(x, shade(col, -0.22), a + 1, b + h - 1, w - 1, 1); } break; }
      case 'sand': sp('#e3cd8e', ['#efdba3', '#d4ba78', '#f6e7bb'], 0.3); if (v % 2) { P(x, '#d2b674', 2, 9, 5, 1); P(x, '#d2b674', 9, 4, 4, 1); } break;
      case 'water': waterBase(x, false, v, f); break;
      case 'deep': waterBase(x, true, v, f); break;
      case 'stone': sp('#8a8f97', ['#9aa0a8', '#7a7f87', '#a9aeb5'], 0.3); if (v % 2 === 0) { line(x, '#686d75', 3, 4, 7, 8); line(x, '#686d75', 7, 8, 6, 12); } break;
      case 'wall': bricks('#8b9099', '#474b52'); break;
      case 'brick': bricks('#a7533e', '#5f2d22'); break;
      case 'roof': { P(x, '#b5463a', 0, 0, 16, 16); for (let r = 0; r < 6; r++) { const y = r * 3; const col = shade('#c0503f', -r * 0.03); P(x, col, 0, y, 16, 2); P(x, shade(col, -0.35), 0, y + 2, 16, 1); for (let k = (r % 2) * 2; k < 16; k += 4) P(x, shade(col, -0.2), k, y, 1, 2); P(x, shade(col, 0.25), 0, y, 16, 1); } break; }
      case 'wood': { P(x, '#b47c47', 0, 0, 16, 16); for (let r = 0; r < 4; r++) { const y = r * 4; const col = shade('#b47c47', (hashi(r, s, 1) - 0.5) * 0.18); P(x, col, 0, y, 16, 3); P(x, shade(col, 0.15), 0, y, 16, 1); P(x, '#7a4f2a', 0, y + 3, 16, 1); const sx = Math.floor(hashi(r, s, 2) * 14) + 1; P(x, '#7a4f2a', sx, y, 1, 3); } break; }
      case 'carpet': { P(x, '#9b2d44', 0, 0, 16, 16); P(x, '#c9973a', 0, 0, 16, 1); P(x, '#c9973a', 0, 15, 16, 1); for (let i = 0; i < 4; i++) { P(x, '#c9973a', 7 - i, 4 + i, 1, 1); P(x, '#c9973a', 8 + i, 4 + i, 1, 1); P(x, '#c9973a', 7 - i, 11 - i, 1, 1); P(x, '#c9973a', 8 + i, 11 - i, 1, 1); } P(x, '#e8c56a', 7, 7, 2, 2); break; }
      case 'snow': sp('#edf3f9', ['#ffffff', '#d6e2ee', '#e2ebf4'], 0.3); if (v === 2) { P(x, '#c8d6e4', 5, 9, 3, 1); } break;
      case 'ice': { P(x, '#a8dbf1', 0, 0, 16, 16); for (let i = 0; i < 30; i++) P(x, hashi(i, s) < 0.5 ? '#bde6f7' : '#93cfe9', Math.floor(hashi(i, s, 1) * 16), Math.floor(hashi(i, s, 2) * 16)); line(x, '#e8f8ff', 2, 13, 8, 7); line(x, '#e8f8ff', 9, 14, 13, 10); break; }
      case 'lava': { P(x, '#c93a17', 0, 0, 16, 16); for (let k = 0; k < 4; k++) { const cx = (hashi(k, v, 3) * 16 + f * (k % 2 ? 1 : -1)) % 16, cy = (hashi(k, v, 4) * 16 + f * 0.5) % 16; disc(x, '#ff7d26', (cx + 16) % 16, cy, 2.6); disc(x, '#ffcf4a', (cx + 16) % 16, cy, 1.2); } for (let i = 0; i < 6; i++) P(x, '#7d200d', Math.floor(hashi(i, v, 8) * 16), Math.floor(hashi(i, v, 9) * 16), 2, 1); break; }
      case 'swamp': { sp('#4d5e36', ['#5a6c40', '#42522e'], 0.3); disc(x, '#36472b', 5 + v, 9, 3.5, 2.2); disc(x, '#2f3f25', 5 + v, 9, 2.5, 1.4); if (f) P(x, '#7d9a5a', 5 + v, 8); break; }
      case 'bridge': { waterBase(x, false, v, f); for (let i = 0; i < 4; i++) { const col = shade('#a8733f', (hashi(i, s) - 0.5) * 0.2); P(x, col, 0, i * 4, 16, 3); P(x, shade(col, 0.2), 0, i * 4, 16, 1); P(x, '#6a4322', 0, i * 4 + 3, 16, 1); } P(x, '#5a3a1c', 1, 0, 1, 16); P(x, '#5a3a1c', 14, 0, 1, 16); break; }
      case 'farm': { P(x, '#744a2a', 0, 0, 16, 16); for (let r = 0; r < 4; r++) { P(x, '#8d5d35', 0, r * 4, 16, 2); P(x, '#a06c40', 0, r * 4, 16, 1); P(x, '#573620', 0, r * 4 + 3, 16, 1); } break; }
      case 'cave': sp('#3d3543', ['#4a4150', '#332b38', '#564b5d'], 0.3); break;
      case 'void': { P(x, '#07060d', 0, 0, 16, 16); for (let i = 0; i < 4; i++) if (hashi(i, v + f, 2) < 0.6) P(x, '#8a7cff', Math.floor(hashi(i, v, 3) * 16), Math.floor(hashi(i, v, 4) * 16)); break; }
      default: P(x, '#ff00ff', 0, 0, 16, 16); P(x, '#000', 0, 0, 8, 8); P(x, '#000', 8, 8, 8, 8);
    }
    return c;
  }
  const tileCache = {};
  function tile(id, v = 0, f = 0) {
    const fr = TILE_FRAMES[id] || 1; f = f % fr;
    let a = tileCache[id]; if (!a) { a = tileCache[id] = []; for (let vv = 0; vv < 4; vv++) { a[vv] = []; for (let ff = 0; ff < fr; ff++) a[vv][ff] = makeTile(id, vv, ff); } }
    return a[v][f];
  }

  // ---------------- 오브젝트 ----------------
  const OBJ_FRAMES = { torch: 4, campfire: 4, portal: 4, crystal: 2, lamp: 2 };
  function makeObj(id, f) {
    const tall = ['tree', 'pine', 'palm', 'dead', 'statue', 'lamp'].includes(id);
    const [c, x] = cv(16, tall ? 32 : 16); const o = tall ? 16 : 0; let doOutline = true;
    const flame = (cx, cy, sc = 1) => { const h = [0, 1, 0, -1][f % 4]; disc(x, '#ff6a1a', cx, cy - 1.5 * sc + h * 0.3, 2.2 * sc, 3.2 * sc); disc(x, '#ffb52e', cx, cy - 1 * sc, 1.5 * sc, 2.2 * sc); disc(x, '#fff1a0', cx, cy - 0.5 * sc, 0.8 * sc, 1.2 * sc); };
    switch (id) {
      case 'tree': P(x, '#6b4426', 6, o + 6, 4, 10); P(x, '#8a5a33', 6, o + 6, 1, 10); disc(x, '#2f7a32', 8, o - 2, 7.5, 7); disc(x, '#3c9440', 6, o - 4, 5, 4.6); disc(x, '#4aa84c', 5, o - 6, 3, 2.6); disc(x, '#2f7a32', 4, o + 3, 3.4, 2.6); disc(x, '#2f7a32', 12, o + 3, 3.4, 2.6); P(x, '#62c262', 4, o - 8, 2, 1); P(x, '#3c9440', 10, o + 1, 2, 1); break;
      case 'pine': P(x, '#5a3a22', 7, o + 10, 3, 6); for (let k = 0; k < 4; k++) { const w = 3 + k * 1.6, y = o - 12 + k * 5; for (let r = 0; r < 6; r++) { const ww = Math.round(w * (r / 5)); P(x, k % 2 ? '#24673a' : '#2c7a45', 8 - ww, y + r, ww * 2 + 1, 1); } P(x, '#3d9a5a', 8 - 1, y + 1, 1, 3); } break;
      case 'palm': line(x, '#8a6235', 8, o + 15, 9, o - 4, 2); for (let k = 0; k < 6; k++) P(x, '#6d4a26', 8 + (k % 2), o + 13 - k * 3, 2, 1); for (const [dx, dy] of [[-7, 2], [7, 2], [-6, -3], [6, -3], [0, -6]]) line(x, '#3a9a3a', 9, o - 5, 9 + dx, o - 5 + dy, 2); P(x, '#7a4a22', 8, o - 4, 2, 2); break;
      case 'dead': line(x, '#5b4a3e', 8, o + 15, 8, o - 2, 3); line(x, '#5b4a3e', 8, o + 2, 3, o - 5, 2); line(x, '#5b4a3e', 9, o - 1, 14, o - 7, 2); line(x, '#5b4a3e', 4, o - 4, 2, o - 9); line(x, '#5b4a3e', 13, o - 6, 13, o - 11); P(x, '#73604f', 8, o + 4, 1, 8); break;
      case 'rock': disc(x, '#7c8189', 8, 10, 6.5, 5); disc(x, '#959aa2', 7, 9, 4.5, 3.4); P(x, '#b8bcc2', 5, 7, 3, 1); P(x, '#5e636b', 6, 14, 6, 1); break;
      case 'bush': disc(x, '#2e7b33', 8, 10, 7, 5.5); disc(x, '#3f9944', 6, 8, 4, 3); P(x, '#5bbd5b', 5, 6, 2, 1); P(x, '#d8304a', 10, 9); P(x, '#d8304a', 12, 11); P(x, '#d8304a', 7, 12); break;
      case 'flowers': doOutline = false; for (const [fx, fy, col] of [[3, 9, '#ff6d8a'], [8, 6, '#ffe14a'], [12, 10, '#8fb8ff'], [6, 12, '#ffffff'], [11, 4, '#ff9a3c']]) { P(x, '#3d8a33', fx, fy + 1, 1, 3); P(x, col, fx - 1, fy, 3, 1); P(x, col, fx, fy - 1, 1, 3); P(x, '#fff5b0', fx, fy); } break;
      case 'tallgrass': doOutline = false; for (let k = 0; k < 7; k++) { const bx = 1 + k * 2; const h = 5 + Math.floor(hashi(k, 3) * 6); P(x, k % 2 ? '#3f9a3a' : '#57b84d', bx, 16 - h, 1, h); P(x, '#7fd56a', bx, 16 - h, 1, 1); } break;
      case 'mushroom': P(x, '#efe6d2', 7, 9, 3, 5); disc(x, '#d83a3a', 8.5, 8, 5, 3.4); P(x, '#ffffff', 6, 6, 2, 1); P(x, '#ffffff', 10, 7, 1, 1); P(x, '#ffffff', 8, 9, 1, 1); P(x, '#efe6d2', 3, 12, 2, 3); disc(x, '#c74a2a', 4, 11.5, 2.4, 1.6); break;
      case 'fence': P(x, '#8a5a33', 2, 4, 3, 12); P(x, '#8a5a33', 11, 4, 3, 12); P(x, '#a8723f', 0, 6, 16, 2); P(x, '#a8723f', 0, 11, 16, 2); P(x, '#b8844f', 2, 4, 3, 1); P(x, '#b8844f', 11, 4, 3, 1); break;
      case 'crate': P(x, '#a5703c', 1, 3, 14, 13); P(x, '#7a4f2a', 1, 3, 14, 1); P(x, '#7a4f2a', 1, 15, 14, 1); P(x, '#7a4f2a', 1, 3, 1, 13); P(x, '#7a4f2a', 14, 3, 1, 13); line(x, '#7a4f2a', 2, 4, 13, 14); line(x, '#7a4f2a', 13, 4, 2, 14); P(x, '#c08a52', 2, 4, 12, 1); break;
      case 'barrel': P(x, '#93602f', 3, 2, 10, 14); P(x, '#b07a43', 5, 2, 3, 14); P(x, '#5a5f66', 3, 4, 10, 1); P(x, '#5a5f66', 3, 12, 10, 1); disc(x, '#6e4522', 8, 2.5, 5, 1.5); break;
      case 'chest': case 'chest_open': { P(x, '#8a5226', 2, 7, 12, 8); P(x, '#a8662f', 2, 7, 12, 2); P(x, '#e0b340', 2, 9, 12, 1); P(x, '#e0b340', 7, 8, 2, 4); if (id === 'chest') { P(x, '#9a5c2b', 2, 3, 12, 4); P(x, '#b8743a', 2, 3, 12, 1); P(x, '#e0b340', 2, 6, 12, 1); P(x, '#ffe07a', 7, 5, 2, 3); } else { P(x, '#5a3216', 3, 4, 10, 3); P(x, '#ffe07a', 4, 5, 8, 2); P(x, '#9a5c2b', 2, 1, 12, 3); } break; }
      case 'sign': P(x, '#7a4f2a', 7, 9, 2, 7); P(x, '#b8844f', 2, 3, 12, 7); P(x, '#d6a46a', 2, 3, 12, 1); P(x, '#7a4f2a', 4, 5, 8, 1); P(x, '#7a4f2a', 4, 7, 6, 1); break;
      case 'torch': P(x, '#6b4426', 7, 8, 2, 8); P(x, '#4a4f57', 6, 7, 4, 2); flame(8, 6, 0.9); break;
      case 'campfire': P(x, '#6b4426', 2, 12, 12, 2); line(x, '#5a3a22', 3, 14, 13, 10, 2); line(x, '#7a5030', 3, 10, 13, 14, 2); for (let k = 0; k < 5; k++) P(x, '#7c8189', 1 + k * 3, 14, 2, 2); flame(8, 10, 1.3); break;
      case 'well': disc(x, '#80858d', 8, 11, 7, 4.5); disc(x, '#24508a', 8, 11, 4.6, 2.6); P(x, '#a3a8af', 2, 9, 12, 1); P(x, '#6b4426', 2, 1, 2, 9); P(x, '#6b4426', 12, 1, 2, 9); P(x, '#a5463a', 0, 0, 16, 3); P(x, '#7a5030', 4, 3, 8, 1); break;
      case 'statue': P(x, '#80858d', 3, o + 10, 10, 6); P(x, '#a3a8af', 3, o + 10, 10, 1); disc(x, '#a3a8af', 8, o - 4, 3, 3); P(x, '#9aa0a8', 5, o - 1, 6, 9); P(x, '#b8bcc2', 6, o - 1, 2, 9); P(x, '#9aa0a8', 3, o, 2, 6); P(x, '#9aa0a8', 11, o - 6, 2, 8); P(x, '#d6d9de', 11, o - 9, 2, 3); break;
      case 'cactus': P(x, '#3d9a4a', 6, 2, 5, 14); P(x, '#56b862', 7, 2, 1, 14); P(x, '#3d9a4a', 2, 6, 2, 5); P(x, '#3d9a4a', 2, 10, 4, 2); P(x, '#3d9a4a', 13, 4, 2, 5); P(x, '#3d9a4a', 11, 8, 4, 2); P(x, '#ff8ab0', 8, 1, 2, 1); break;
      case 'portal': { doOutline = false; const cols = ['#7a3cff', '#b06bff', '#ff7af0', '#5ad1ff']; for (let r = 7; r > 0; r--) disc(x, cols[(r + f) % 4], 8, 9, r, r * 0.85); P(x, '#ffffff', 7 + (f % 2), 8, 2, 2); break; }
      case 'grave': P(x, '#7c8189', 4, 3, 8, 12); disc(x, '#7c8189', 8, 4, 4, 3); P(x, '#959aa2', 5, 3, 2, 10); P(x, '#4e535b', 7, 5, 2, 6); P(x, '#4e535b', 5, 7, 6, 2); P(x, '#4f7a3a', 2, 14, 12, 2); break;
      case 'crystal': { const g = f ? 0.15 : 0; for (const [cx, w, h, col] of [[5, 3, 9, '#46c6e6'], [9, 4, 13, '#5ae0ff'], [12, 3, 7, '#3aa8d0']]) { P(x, shade(col, g), cx - Math.floor(w / 2), 16 - h, w, h); P(x, '#d8fbff', cx - Math.floor(w / 2), 16 - h, 1, h - 1); P(x, shade(col, g), cx - Math.floor(w / 2) + 1, 15 - h, w - 2 || 1, 1); } break; }
      case 'lamp': P(x, '#2e3138', 7, o - 6, 2, 22); P(x, '#2e3138', 5, o + 14, 6, 2); P(x, '#2e3138', 4, o - 12, 8, 2); P(x, f ? '#ffe9a0' : '#ffdc7a', 5, o - 10, 6, 4); P(x, '#2e3138', 4, o - 6, 8, 1); break;
      case 'door': P(x, '#5a3a1c', 3, 1, 10, 15); P(x, '#8a5a33', 4, 2, 8, 14); P(x, '#a5703c', 4, 2, 1, 14); P(x, '#7a4f2a', 8, 2, 1, 14); P(x, '#e0b340', 10, 9, 1, 2); break;
      case 'bed': P(x, '#7a4f2a', 1, 2, 14, 13); P(x, '#f2f2f2', 2, 3, 12, 4); P(x, '#c23a4a', 2, 7, 12, 7); P(x, '#e05a6a', 2, 7, 12, 1); break;
      case 'table': P(x, '#a5703c', 1, 5, 14, 6); P(x, '#c08a52', 1, 5, 14, 1); P(x, '#7a4f2a', 2, 11, 2, 5); P(x, '#7a4f2a', 12, 11, 2, 5); P(x, '#ffffff', 6, 6, 3, 2); break;
      default: P(x, '#ff00ff', 4, 4, 8, 8);
    }
    if (doOutline) outline(c);
    return c;
  }
  const objCache = {};
  function obj(id, f = 0) { const fr = OBJ_FRAMES[id] || 1; f = f % fr; const k = id + ':' + f; return objCache[k] || (objCache[k] = makeObj(id, f)); }
  const TALL = { tree: 1, pine: 1, palm: 1, dead: 1, statue: 1, lamp: 1 };

  // ---------------- 사람형 캐릭터 ----------------
  function drawHuman(L, dir, fr, ex = {}) {
    const [c, x] = cv(16, 16); const side = dir === 1 || dir === 2;
    const skin = L.skin || '#f2c9a0', hair = L.hair || '#5a3a22', shirt = L.shirt || '#3b7dd8', pants = L.pants || '#2c2f4a', shoe = L.shoe || '#3a2418';
    const legA = fr === 1 ? -1 : 0, legB = fr === 2 ? -1 : 0, arm = fr === 1 ? 1 : fr === 2 ? -1 : 0;
    if (!side) {
      P(x, pants, 5, 12 + legA, 2, 3); P(x, pants, 9, 12 + legB, 2, 3); P(x, shoe, 5, 14 + legA, 2, 1); P(x, shoe, 9, 14 + legB, 2, 1);
      P(x, shirt, 4, 8, 8, 5); P(x, shade(shirt, -0.22), 4, 12, 8, 1); P(x, shade(shirt, 0.15), 5, 8, 6, 1);
      if (ex.apron) P(x, ex.apron, 5, 9, 6, 4); if (ex.belt) P(x, ex.belt, 4, 11, 8, 1);
      P(x, shirt, 3, 8 + arm, 1, 2); P(x, shirt, 12, 8 - arm, 1, 2); P(x, skin, 3, 10 + arm, 1, 2); P(x, skin, 12, 10 - arm, 1, 2);
      P(x, skin, 4, 2, 8, 6);
      if (dir === 0) { P(x, ex.eye || '#20182a', 6, 4, 1, 2); P(x, ex.eye || '#20182a', 9, 4, 1, 2); P(x, shade(skin, -0.12), 5, 7, 6, 1); if (ex.blush) { P(x, '#f59a9a', 5, 6); P(x, '#f59a9a', 10, 6); } if (ex.beard) { P(x, ex.beard, 5, 6, 6, 3); P(x, ex.beard, 6, 9, 4, 1); } }
      if (dir === 0) { P(x, hair, 4, 1, 8, 2); P(x, hair, 4, 3, 1, 2); P(x, hair, 11, 3, 1, 2); if (L.style === 1) { P(x, hair, 3, 2, 1, 7); P(x, hair, 12, 2, 1, 7); } if (L.style === 2) { P(x, hair, 5, 0, 1, 1); P(x, hair, 8, 0, 1, 1); P(x, hair, 10, 0, 1, 1); } }
      else { P(x, hair, 4, 1, 8, 6); P(x, shade(hair, 0.15), 5, 1, 4, 1); if (L.style === 1) P(x, hair, 4, 7, 8, 2); if (L.style === 3) P(x, hair, 7, 7, 2, 3); }
    } else {
      P(x, pants, 6 + (fr === 1 ? -1 : 0), 12, 2, 3); P(x, pants, 8 + (fr === 2 ? 1 : 0), 12, 2, 3); P(x, shoe, 6 + (fr === 1 ? -1 : 0), 14, 3, 1); P(x, shoe, 8 + (fr === 2 ? 1 : 0), 14, 3, 1);
      P(x, shirt, 5, 8, 6, 5); P(x, shade(shirt, -0.22), 5, 12, 6, 1); if (ex.apron) P(x, ex.apron, 8, 9, 3, 4); if (ex.belt) P(x, ex.belt, 5, 11, 6, 1);
      P(x, skin, 5, 2, 7, 6); P(x, ex.eye || '#20182a', 10, 4, 1, 2); P(x, shade(skin, -0.12), 6, 7, 5, 1);
      if (ex.beard) { P(x, ex.beard, 8, 6, 4, 3); }
      P(x, hair, 5, 1, 7, 2); P(x, hair, 5, 3, 3, 3); if (L.style === 1) P(x, hair, 4, 2, 2, 7); if (L.style === 3) P(x, hair, 3, 4, 2, 3);
      P(x, shade(shirt, -0.1), 7 + arm, 9, 2, 2); P(x, skin, 7 + arm, 11, 2, 1);
    }
    if (ex.hat) { const h = ex.hat; if (!side) { P(x, h, 3, 1, 10, 2); P(x, h, 5, -1 + 1, 6, 1); P(x, shade(h, 0.2), 4, 1, 8, 1); } else { P(x, h, 4, 1, 9, 2); P(x, h, 5, 0, 6, 1); } }
    if (ex.wizard) { P(x, ex.wizard, 3, 1, 10, 2); P(x, ex.wizard, 5, 0, 6, 1); P(x, ex.wizard, 6, -1 + 1, 4, 1); P(x, '#ffe14a', 7, 0, 2, 1); }
    if (ex.helmet) { if (!side) { P(x, ex.helmet, 4, 0, 8, 3); P(x, shade(ex.helmet, 0.3), 5, 0, 4, 1); P(x, ex.helmet, 3, 2, 1, 3); P(x, ex.helmet, 12, 2, 1, 3); } else { P(x, ex.helmet, 5, 0, 7, 3); P(x, ex.helmet, 5, 3, 2, 3); } }
    if (ex.crown) { P(x, '#ffd23a', 5, 0, 6, 2); P(x, '#ffd23a', 5, -1 + 1, 1, 1); P(x, '#ff5a7a', 7, 1, 2, 1); }
    if (ex.dress) { P(x, ex.dress, 3, 11, 10, 3); P(x, shade(ex.dress, 0.2), 3, 11, 10, 1); }
    if (dir === 1) return outline(flip(c));
    return outline(c);
  }
  const humanCache = {};
  function human(L, dir, fr, ex) { const k = JSON.stringify([L, dir, fr, ex]); return humanCache[k] || (humanCache[k] = drawHuman(L, dir, fr, ex)); }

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
  };

  // ---------------- 몬스터 ----------------
  function makeMon(id, fr) {
    const [c, x] = cv(16, 16); const b = fr ? 1 : 0;
    switch (id) {
      case 'slime': { const sq = fr ? 0.6 : 0; disc(x, '#3fbf5a', 8, 11 + sq * 0.6, 7 + sq, 5 - sq); disc(x, '#5fd877', 7, 10 + sq * 0.6, 5 + sq, 3.4 - sq); P(x, '#c8ffd4', 4, 8 + b, 2, 1); P(x, '#c8ffd4', 4, 9 + b, 1, 1); P(x, '#1a2a1e', 6, 10 + b, 1, 2); P(x, '#1a2a1e', 10, 10 + b, 1, 2); P(x, '#2a9a48', 3, 15, 10, 1); break; }
      case 'bat': { disc(x, '#5a3a7a', 8, 8, 3, 3); P(x, '#5a3a7a', 6, 4, 1, 2); P(x, '#5a3a7a', 10, 4, 1, 2); P(x, '#ff4a5a', 7, 7); P(x, '#ff4a5a', 9, 7); P(x, '#ffffff', 7, 10); P(x, '#ffffff', 9, 10); if (fr) { line(x, '#7a5a9a', 5, 8, 1, 4, 2); line(x, '#7a5a9a', 11, 8, 14, 4, 2); P(x, '#7a5a9a', 1, 4, 2, 4); P(x, '#7a5a9a', 13, 4, 2, 4); } else { line(x, '#7a5a9a', 5, 8, 1, 12, 2); line(x, '#7a5a9a', 11, 8, 14, 12, 2); P(x, '#7a5a9a', 2, 9, 3, 3); P(x, '#7a5a9a', 11, 9, 3, 3); } break; }
      case 'wolf': { P(x, '#7a7f8a', 3, 7, 9, 5); P(x, '#959aa5', 4, 7, 7, 1); P(x, '#7a7f8a', 10, 4, 5, 5); P(x, '#7a7f8a', 11, 2, 1, 2); P(x, '#7a7f8a', 13, 2, 1, 2); P(x, '#c8ccd4', 14, 7, 2, 2); P(x, '#1a1a24', 15, 6); P(x, '#ffd23a', 12, 5); P(x, '#7a7f8a', 1, 6 - b, 2, 2); P(x, '#7a7f8a', 0, 5 - b, 1, 1); const l = fr ? 1 : 0; P(x, '#5f646e', 4 - l, 12, 2, 3); P(x, '#5f646e', 9 + l, 12, 2, 3); P(x, '#5f646e', 6 + l, 12, 1, 3); P(x, '#5f646e', 11 - l, 12, 1, 3); break; }
      case 'goblin': return human({ skin: '#6ab84a', hair: '#3a2a1a', shirt: '#8a5a2a', pants: '#5a3a1a', style: 0 }, 2, fr ? 1 : 0, { eye: '#ffde3a', belt: '#3a2a1a' });
      case 'skeleton': return human({ skin: '#e8e4d8', hair: '#e8e4d8', shirt: '#d8d4c8', pants: '#c8c4b8', shoe: '#a8a498', style: 0 }, 0, fr ? 1 : 2, { eye: '#1a1a1a' });
      case 'ghost': { const a = fr ? 1 : 0; disc(x, 'rgba(230,240,255,0.85)', 8, 7, 6, 6); P(x, 'rgba(230,240,255,0.85)', 2, 7, 12, 6); for (let k = 0; k < 4; k++) P(x, 'rgba(230,240,255,0.85)', 2 + k * 3 + a, 13, 2, 2); P(x, '#2a2a4a', 5, 6, 2, 3); P(x, '#2a2a4a', 9, 6, 2, 3); P(x, '#2a2a4a', 7, 10, 2, 1 + a); break; }
      case 'golem': { P(x, '#6e6a62', 3, 4, 10, 9); P(x, '#8a857b', 4, 4, 8, 2); P(x, '#6e6a62', 0, 5 + b, 3, 7); P(x, '#6e6a62', 13, 5 - b, 3, 7); P(x, '#57534c', 4, 13, 3, 3); P(x, '#57534c', 9, 13, 3, 3); P(x, '#4be0ff', 5, 7, 2, 1); P(x, '#4be0ff', 9, 7, 2, 1); P(x, '#4a8a3a', 4, 4, 2, 1); P(x, '#4a8a3a', 10, 5, 2, 1); P(x, '#57534c', 6, 10, 4, 1); break; }
      case 'mushroom': { disc(x, '#c8402a', 8, 6, 7, 4.5); P(x, '#ffffff', 4, 4, 2, 2); P(x, '#ffffff', 10, 3, 2, 1); P(x, '#ffffff', 8, 6, 1, 1); P(x, '#f0e2c8', 5, 9, 6, 5); P(x, '#1a1a24', 6, 10, 1, 2); P(x, '#1a1a24', 9, 10, 1, 2); P(x, '#b8a888', 5 + (fr ? 1 : 0), 14, 2, 2); P(x, '#b8a888', 9 - (fr ? 1 : 0), 14, 2, 2); break; }
      case 'snake': { const w = fr ? 1 : -1; for (let k = 0; k < 6; k++) disc(x, k % 2 ? '#4a9a3a' : '#5ab84a', 3 + k * 2, 12 + (k % 2 ? w : -w) * 0.8, 1.8); disc(x, '#5ab84a', 13, 8, 2.6, 2.2); P(x, '#ffde3a', 14, 7); P(x, '#ff4a5a', 15, 9, 1, 1); P(x, '#5ab84a', 13, 10, 2, 2); break; }
      case 'dragon': { P(x, '#c23a3a', 4, 7, 8, 5); P(x, '#e05a4a', 5, 7, 6, 1); P(x, '#c23a3a', 11, 4, 4, 4); P(x, '#ffde3a', 13, 5); P(x, '#c23a3a', 12, 2, 1, 2); P(x, '#ffcf8a', 5, 10, 6, 2); line(x, '#a02a2a', 7, 7, 2 + b, 1 + b * 2, 2); line(x, '#a02a2a', 9, 7, 6, 1 + b * 2, 2); P(x, '#c23a3a', 1, 10, 3, 2); P(x, '#c23a3a', 0, 12, 2, 1); P(x, '#a02a2a', 5, 12, 2, 3); P(x, '#a02a2a', 9, 12, 2, 3); break; }
      case 'imp': return human({ skin: '#c84a6a', hair: '#3a1a2a', shirt: '#6a2a4a', pants: '#3a1a2a', style: 2 }, 0, fr ? 1 : 2, { eye: '#ffde3a' });
      default: P(x, '#ff00ff', 4, 4, 8, 8);
    }
    return outline(c);
  }
  const monCache = {};
  function mon(id, fr) { const k = id + fr; return monCache[k] || (monCache[k] = makeMon(id, fr)); }

  // ---------------- 아이템 아이콘 ----------------
  function makeItem(id) {
    const [c, x] = cv(16, 16);
    const blade = (col, hi, len = 9) => { for (let i = 0; i < len; i++) { P(x, col, 4 + i, 11 - i, 2, 2); P(x, hi, 5 + i, 11 - i, 1, 1); } };
    switch (id) {
      case 'sword_wood': blade('#b8844f', '#d6a46a'); P(x, '#7a4f2a', 2, 10, 5, 2); P(x, '#7a4f2a', 3, 9, 2, 5); P(x, '#5a3a1c', 1, 13, 2, 2); break;
      case 'sword': blade('#c8d2de', '#ffffff', 10); P(x, '#e0b340', 2, 10, 5, 2); P(x, '#e0b340', 3, 9, 2, 5); P(x, '#6a3a1c', 1, 13, 2, 2); P(x, '#e0b340', 0, 15, 1, 1); break;
      case 'dagger': blade('#c8d2de', '#ffffff', 6); P(x, '#4a4a5a', 3, 10, 4, 2); P(x, '#6a3a1c', 2, 12, 2, 2); break;
      case 'axe': line(x, '#7a4f2a', 3, 14, 11, 3, 2); disc(x, '#a8b0bc', 12, 5, 4, 3.4); P(x, '#d8dee6', 13, 2, 2, 6); P(x, '#7a4f2a', 10, 4, 2, 2); break;
      case 'hammer': line(x, '#7a4f2a', 3, 14, 9, 6, 2); P(x, '#8a909a', 7, 1, 8, 6); P(x, '#b8bec8', 7, 1, 8, 1); P(x, '#5a606a', 7, 6, 8, 1); break;
      case 'spear': line(x, '#7a4f2a', 2, 15, 11, 6, 1); line(x, '#7a4f2a', 3, 15, 12, 6, 1); P(x, '#c8d2de', 11, 3, 3, 3); P(x, '#c8d2de', 13, 1, 2, 2); P(x, '#ffffff', 12, 3); break;
      case 'staff': line(x, '#7a4f2a', 3, 15, 11, 5, 2); disc(x, '#ff5a2a', 12, 4, 3); P(x, '#ffd23a', 11, 3, 2, 2); P(x, '#e0b340', 9, 6, 3, 1); break;
      case 'wand': line(x, '#e8e0f0', 3, 14, 10, 7, 1); P(x, '#ffd23a', 10, 3, 3, 3); P(x, '#ffd23a', 11, 2); P(x, '#ffd23a', 11, 6); P(x, '#ffd23a', 9, 4); P(x, '#ffd23a', 13, 4); break;
      case 'bow': for (let i = 0; i < 12; i++) { const a = -1.1 + i * 0.2; P(x, '#8a5a2a', Math.round(5 + Math.cos(a) * 8) - 2, Math.round(8 + Math.sin(a) * 7), 2, 1); } line(x, '#e8e8e8', 4, 1, 4, 15); break;
      case 'armor_leather': case 'armor': { const col = id === 'armor' ? '#a8b4c4' : '#8a5a33', hi = id === 'armor' ? '#d8e0ea' : '#b07a48'; P(x, col, 3, 3, 10, 11); P(x, col, 1, 3, 3, 5); P(x, col, 12, 3, 3, 5); P(x, hi, 4, 4, 3, 6); P(x, '#00000033', 6, 3, 4, 2); P(x, shade(col, -0.3), 3, 13, 10, 1); if (id === 'armor') P(x, '#e0b340', 7, 7, 2, 2); break; }
      case 'shield': disc(x, '#a8b4c4', 8, 7, 6, 6); P(x, '#a8b4c4', 3, 7, 10, 4); disc(x, '#a8b4c4', 8, 11, 4, 4); P(x, '#3a6ad8', 7, 3, 2, 10); P(x, '#3a6ad8', 4, 6, 8, 2); break;
      case 'helmet': disc(x, '#a8b4c4', 8, 8, 6, 5); P(x, '#a8b4c4', 2, 8, 12, 5); P(x, '#1a1a24', 4, 9, 8, 2); P(x, '#d8e0ea', 5, 4, 3, 2); P(x, '#c23a4a', 7, 1, 2, 3); break;
      case 'boots': P(x, '#7a5a3a', 3, 3, 5, 9); P(x, '#7a5a3a', 3, 10, 10, 4); P(x, '#a07a50', 4, 3, 2, 8); P(x, '#ffffff', 10, 4, 3, 1); P(x, '#d8f0ff', 11, 6, 3, 1); P(x, '#4a3a2a', 3, 13, 10, 1); break;
      case 'ring': disc(x, '#e0b340', 8, 9, 5, 5); disc(x, 'rgba(0,0,0,0)', 8, 9, 3, 3); x.clearRect(6, 7, 4, 5); P(x, '#ff4a7a', 6, 2, 4, 3); P(x, '#ffb0c8', 7, 2, 1, 1); break;
      case 'crown': P(x, '#ffd23a', 2, 6, 12, 7); P(x, '#ffd23a', 2, 3, 2, 3); P(x, '#ffd23a', 7, 2, 2, 4); P(x, '#ffd23a', 12, 3, 2, 3); P(x, '#ff4a5a', 7, 8, 2, 2); P(x, '#4ad8ff', 4, 9); P(x, '#4ad8ff', 11, 9); P(x, '#c8981a', 2, 12, 12, 1); break;
      case 'potion_r': case 'potion_b': case 'potion_g': case 'potion_p': { const col = { potion_r: '#e23a4a', potion_b: '#3a6ae2', potion_g: '#3ac25a', potion_p: '#b04ae2' }[id]; P(x, '#d8e8f0', 6, 1, 4, 4); P(x, '#8a5a2a', 6, 1, 4, 1); disc(x, '#d8e8f0', 8, 10, 5, 5); disc(x, col, 8, 11, 4, 3.4); P(x, '#ffffff', 5, 8, 1, 2); break; }
      case 'apple': disc(x, '#d83a3a', 8, 10, 5.5, 5); P(x, '#ff7a7a', 5, 7, 2, 2); P(x, '#6a4426', 8, 2, 1, 4); P(x, '#4aa84c', 9, 3, 3, 2); break;
      case 'meat': disc(x, '#b84a3a', 9, 8, 5, 4); disc(x, '#d86a5a', 8, 7, 3, 2); P(x, '#f0e8d8', 2, 11, 4, 2); P(x, '#f0e8d8', 1, 10, 2, 1); P(x, '#f0e8d8', 1, 13, 2, 1); break;
      case 'fish': disc(x, '#6ab0e0', 8, 8, 5, 3); P(x, '#6ab0e0', 1, 5, 3, 7); P(x, '#1a1a24', 11, 7); P(x, '#a8d8f8', 6, 6, 4, 1); break;
      case 'scroll': P(x, '#f0e2b8', 3, 3, 10, 10); P(x, '#c8b488', 2, 2, 12, 2); P(x, '#c8b488', 2, 12, 12, 2); P(x, '#8a6a3a', 5, 6, 6, 1); P(x, '#8a6a3a', 5, 8, 5, 1); P(x, '#c23a4a', 9, 10, 2, 2); break;
      case 'book': P(x, '#5a3aa8', 3, 2, 10, 12); P(x, '#7a5ac8', 3, 2, 2, 12); P(x, '#f0e8d8', 12, 3, 1, 10); P(x, '#ffd23a', 7, 6, 3, 3); break;
      case 'gel': disc(x, '#5fd877', 8, 10, 5, 4); P(x, '#c8ffd4', 6, 8, 2, 1); break;
      case 'bone': line(x, '#efe8d8', 4, 12, 12, 4, 2); disc(x, '#efe8d8', 3.5, 12.5, 1.6); disc(x, '#efe8d8', 5, 14, 1.6); disc(x, '#efe8d8', 12, 3, 1.6); disc(x, '#efe8d8', 13.5, 4.5, 1.6); break;
      case 'fur': disc(x, '#8a8f9a', 8, 8, 6, 5); P(x, '#a8adb8', 5, 6, 5, 2); P(x, '#6a6f7a', 3, 11, 2, 2); P(x, '#6a6f7a', 11, 11, 2, 2); break;
      case 'gem': P(x, '#4ad8ff', 4, 4, 8, 3); P(x, '#2ab0e0', 3, 6, 10, 2); for (let i = 0; i < 5; i++) P(x, '#2ab0e0', 4 + i, 8 + i, 8 - i * 2 > 0 ? 8 - i * 2 : 1, 1); P(x, '#d8fbff', 5, 4, 2, 2); break;
      case 'key': disc(x, '#e0b340', 5, 6, 3.2); x.clearRect(4, 5, 2, 2); P(x, '#e0b340', 7, 6, 7, 2); P(x, '#e0b340', 11, 8, 1, 2); P(x, '#e0b340', 13, 8, 1, 3); break;
      case 'coin': disc(x, '#ffd23a', 8, 8, 6); disc(x, '#e0b020', 8, 8, 4); P(x, '#fff0a0', 7, 5, 2, 6); break;
      case 'star': for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; line(x, '#ffd23a', 8, 8, Math.round(8 + Math.cos(a) * 7), Math.round(8 + Math.sin(a) * 7), 2); } disc(x, '#ffd23a', 8, 8.5, 3); P(x, '#fff0a0', 7, 6, 2, 2); break;
      case 'heart': disc(x, '#e23a5a', 5, 6, 3.4); disc(x, '#e23a5a', 11, 6, 3.4); for (let i = 0; i < 7; i++) P(x, '#e23a5a', 2 + i, 7 + i, 12 - i * 2, 1); P(x, '#ff9ab0', 4, 4, 2, 2); break;
      case 'ore': disc(x, '#7c8189', 8, 9, 6, 5); P(x, '#ffb84a', 5, 7, 2, 2); P(x, '#ffb84a', 9, 10, 2, 2); P(x, '#ffb84a', 10, 6); break;
      case 'wood': P(x, '#8a5a33', 2, 5, 12, 6); disc(x, '#c08a52', 13, 8, 2, 3); P(x, '#6b4426', 3, 7, 8, 1); break;
      case 'herb': line(x, '#3a8a3a', 8, 15, 8, 6); disc(x, '#4ab84a', 5, 7, 3, 2); disc(x, '#4ab84a', 11, 5, 3, 2); disc(x, '#5ad85a', 8, 3, 2, 2.6); break;
      default: P(x, '#ff00ff', 4, 4, 8, 8);
    }
    return outline(c);
  }
  const itemCache = {};
  function item(id) { return itemCache[id] || (itemCache[id] = makeItem(id)); }

  const LISTS = {
    mon: ['slime', 'bat', 'wolf', 'goblin', 'skeleton', 'ghost', 'golem', 'mushroom', 'snake', 'dragon', 'imp'],
    npc: Object.keys(NPC_LOOKS),
    item: ['sword_wood', 'sword', 'dagger', 'axe', 'hammer', 'spear', 'staff', 'wand', 'bow', 'armor_leather', 'armor', 'shield', 'helmet', 'boots', 'ring', 'crown', 'potion_r', 'potion_b', 'potion_g', 'potion_p', 'apple', 'meat', 'fish', 'scroll', 'book', 'gel', 'bone', 'fur', 'gem', 'key', 'coin', 'star', 'heart', 'ore', 'wood', 'herb'],
  };

  // 'b:xxx' 또는 dataURL → 그릴 수 있는 캔버스/이미지
  const imgCache = {};
  function src(s, kind, fr = 0, dir = 0) {
    if (!s) return null;
    if (s.startsWith('b:')) {
      const id = s.slice(2);
      if (NPC_LOOKS[id]) { const [L, ex] = NPC_LOOKS[id]; return human(L, dir, fr, ex); }
      if (LISTS.mon.includes(id)) return mon(id, fr);
      if (LISTS.item.includes(id)) return item(id);
      if (BO_IDS.includes(id)) return obj(id, fr);
      return tile(id, 0, fr);
    }
    let im = imgCache[s]; if (!im) { im = new Image(); im.src = s; imgCache[s] = im; }
    return im.complete && im.naturalWidth ? im : null;
  }
  let BO_IDS = [];
  function setBuiltins(bt, bo) { BO_IDS = Object.keys(bo); }

  // 시트 만들기 (다운로드용)
  function sheet(kind, ids) {
    const cols = 8, cell = 16, pad = 2; const n = ids.length; const rows = Math.ceil(n / cols);
    const tallRows = kind === 'obj' ? 2 : 1;
    const [c, x] = cv(cols * (cell + pad) + pad, rows * (cell * tallRows + pad) + pad);
    ids.forEach((id, i) => {
      const cx = pad + (i % cols) * (cell + pad), cy = pad + Math.floor(i / cols) * (cell * tallRows + pad);
      let im = kind === 'tile' ? tile(id, 0, 0) : kind === 'obj' ? obj(id, 0) : kind === 'mon' ? mon(id, 0) : kind === 'npc' ? human(NPC_LOOKS[id][0], 0, 0, NPC_LOOKS[id][1]) : item(id);
      x.drawImage(im, cx, cy + (cell * tallRows - im.height));
    });
    return c;
  }

  return { cv, hashi, shade, outline, flip, tile, obj, human, mon, item, src, TALL, TILE_FRAMES, OBJ_FRAMES, NPC_LOOKS, LISTS, sheet, setBuiltins, disc, P, line };
})();
