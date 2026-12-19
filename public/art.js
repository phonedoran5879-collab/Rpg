// =============================================================
//  기본 지급 픽셀아트 시트 v2 (고퀄 버전)
//  - 타일 8가지 변형 + 지형끼리 자연스럽게 섞이는 경계(블렌딩)
//  - 3단 음영(빛은 왼쪽 위), 색조가 바뀌는 그림자/하이라이트
//  - 큰 나무(바람에 흔들림), 3/4 시점 벽, 건축·농사·제작용 오브젝트
// =============================================================
const ART = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // K배 해상도: 논리 좌표 16칸 = 실제 16×K 픽셀. 도형·질감·외곽선은 실제 해상도로 그려서 훨씬 세밀해요.
  const K = 2, N = 16 * K, F = 1 / K;
  function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; return [c, x]; }
  function kcv(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w * K); c.height = Math.round(h * K); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.scale(K, K); return [c, x]; }
  function hashi(x, y, s = 0) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function hexrgb(h) { const n = parseInt(h.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
  function mix(a, b, t) { const A = hexrgb(a), B = hexrgb(b); return hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
  function shade(c, a) { return a < 0 ? mix(c, '#1a0f33', -a) : mix(c, '#fff6d6', a); }
  const P = (x, c, X, Y, W = 1, H = 1) => { x.fillStyle = c; x.fillRect(X, Y, W, H); };
  const Q = (x, c, X, Y, W = F, H = F) => { x.fillStyle = c; x.fillRect(X, Y, W, H); };   // 실제 1픽셀
  function fine(x0, y0, x1, y1, fn) { for (let fy = Math.floor(y0 * K); fy < Math.ceil(y1 * K); fy++) for (let fx = Math.floor(x0 * K); fx < Math.ceil(x1 * K); fx++) fn(fx / K, fy / K, (fx + 0.5) / K, (fy + 0.5) / K, fx, fy); }
  function disc(x, c, cx, cy, rx, ry = rx) { x.fillStyle = c; fine(cx - rx, cy - ry, cx + rx, cy + ry, (X, Y, mx, my) => { const dx = (mx - cx) / rx, dy = (my - cy) / ry; if (dx * dx + dy * dy <= 1) x.fillRect(X, Y, F, F); }); }
  function line(x, c, x0, y0, x1, y1, w = 1) { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * K); x.fillStyle = c; for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; x.fillRect(Math.round((x0 + (x1 - x0) * t) * K) / K, Math.round((y0 + (y1 - y0) * t) * K) / K, w, w); } }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bay = (X, Y) => BAYER[((Y | 0) & 3) * 4 + ((X | 0) & 3)] / 16;
  // 빛 받는 덩어리 (실제 해상도로 계산 → 부드러운 음영)
  function blob(x, cx, cy, rx, ry, base, o = {}) {
    const lo = shade(base, -(o.dark || 0.38)), lo2 = shade(base, -(o.dark || 0.38) * 1.7), hi = shade(base, o.light || 0.22), sp = shade(base, 0.55), mid = shade(base, (o.light || 0.22) * 0.45), mlo = shade(base, -(o.dark || 0.38) * 0.5);
    fine(cx - rx, cy - ry, cx + rx, cy + ry, (X, Y, mx, my, fx, fy) => {
      const nx = (mx - cx) / rx, ny = (my - cy) / ry, d = nx * nx + ny * ny; if (d > 1) return;
      const L = -(nx * 0.55 + ny * 0.85) + (bay(fx, fy) - 0.5) * 0.28 - d * 0.25;
      let col = L > 0.5 ? hi : L > 0.2 ? mid : L > -0.25 ? base : L > -0.5 ? mlo : L > -0.8 ? lo : lo2;
      if (o.spec && L > 0.72 && d < 0.35) col = sp;
      if (o.alpha) x.globalAlpha = o.alpha; Q(x, col, X, Y); x.globalAlpha = 1;
    });
  }
  function grain(x, cols, dens, s) { for (let fy = 0; fy < N; fy++) for (let fx = 0; fx < N; fx++) { const r = hashi(fx, fy, s); if (r < dens) Q(x, cols[Math.floor(hashi(fx * 7 + fy, s, 7) * cols.length)], fx / K, fy / K); } }
  // 외곽선: 바로 옆 색을 어둡게 한 선택적 외곽선 (검은 테두리보다 훨씬 부드럽고 고급스러움)
  function outline(c, col) {
    const x = c.getContext('2d'), w = c.width, h = c.height; const d = x.getImageData(0, 0, w, h), a = d.data, o = new Uint8ClampedArray(a); const fixed = col ? hexrgb(col) : null;
    for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const i = (y * w + X) * 4; if (a[i + 3] > 20) continue; let src = -1; for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const xx = X + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && a[(yy * w + xx) * 4 + 3] > 120) { src = (yy * w + xx) * 4; break; } }
      if (src < 0) continue; if (fixed) { o[i] = fixed[0]; o[i + 1] = fixed[1]; o[i + 2] = fixed[2]; } else { o[i] = a[src] * 0.28 + 14; o[i + 1] = a[src + 1] * 0.24 + 8; o[i + 2] = a[src + 2] * 0.3 + 26; } o[i + 3] = 255; }
    x.putImageData(new ImageData(o, w, h), 0, 0); return c;
  }
  // 입체 조명: 왼쪽 위 가장자리는 밝게, 오른쪽 아래 가장자리는 어둡게 + 미세한 재질 노이즈
  function lit(c, amt = 0.2, noise = 0.05) {
    const x = c.getContext('2d'), w = c.width, h = c.height; const d = x.getImageData(0, 0, w, h), a = d.data, o = new Uint8ClampedArray(a);
    const A = (X, Y) => X >= 0 && Y >= 0 && X < w && Y < h ? a[(Y * w + X) * 4 + 3] > 100 : false;
    for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const i = (y * w + X) * 4; if (a[i + 3] < 100) continue;
      let k = 1 + (hashi(X, y, 99) - 0.5) * noise * 2;
      if (!A(X, y - 1) || !A(X - 1, y)) k *= 1 + amt; else if (!A(X, y - 2) || !A(X - 2, y)) k *= 1 + amt * 0.4;
      if (!A(X, y + 1) || !A(X + 1, y)) k *= 1 - amt; else if (!A(X, y + 2) || !A(X + 2, y)) k *= 1 - amt * 0.35;
      for (let j = 0; j < 3; j++) o[i + j] = clamp(a[i + j] * k + (k > 1 ? (k - 1) * 40 : 0), 0, 255); }
    x.putImageData(new ImageData(o, w, h), 0, 0); return c;
  }
  function flip(c) { const [n, x] = cv(c.width, c.height); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0); return n; }
  // 셀(돌바닥·용암 지각용) 보로노이
  function cells(v, n, fn, thick = 0.75) { const pts = []; for (let k = 0; k < n; k++) pts.push([hashi(k, v, 11) * 16, hashi(k, v, 12) * 16]); const id = new Int8Array(N * N), edge = new Uint8Array(N * N);
    for (let fy = 0; fy < N; fy++) for (let fx = 0; fx < N; fx++) { const X = (fx + 0.5) / K, Y = (fy + 0.5) / K; let d1 = 1e9, d2 = 1e9, b = 0; for (let k = 0; k < n; k++) for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) { const dx = X - pts[k][0] - ox, dy = Y - pts[k][1] - oy, d = Math.sqrt(dx * dx + dy * dy); if (d < d1) { d2 = d1; d1 = d; b = k; } else if (d < d2) d2 = d; } id[fy * N + fx] = b; edge[fy * N + fx] = d2 - d1 < thick ? 1 : 0; }
    for (let fy = 0; fy < N; fy++) for (let fx = 0; fx < N; fx++) fn(fx / K, fy / K, id[fy * N + fx], edge[fy * N + fx], (dx, dy) => edge[(((fy + dy) % N + N) % N) * N + (((fx + dx) % N + N) % N)], fx, fy); }
  // 4×4 타일(64칸)짜리 큰 무늬를 만들어 타일 위치에 맞는 조각을 잘라 씀 → 반복 격자 없음, 경계도 이어짐
  const CB = 4, CW = 16 * CB;
  function cellsW(v, n, fn, thick = 0.75, seed = 1) {
    const bx = (v % CB) * 16, by = Math.floor(v / CB) % CB * 16; const tot = n * CB * CB; const pts = [];
    for (let k = 0; k < tot; k++) pts.push([hashi(k, seed, 11) * CW, hashi(k, seed, 12) * CW]);
    const PAD = 3, M2 = N + PAD * 2; const id = new Int32Array(M2 * M2), ed = new Uint8Array(M2 * M2);
    for (let py = 0; py < M2; py++) for (let px = 0; px < M2; px++) { const X = bx + (px - PAD + 0.5) / K, Y = by + (py - PAD + 0.5) / K; let d1 = 1e9, d2 = 1e9, b = 0;
      for (let k = 0; k < tot; k++) { let dx = X - pts[k][0], dy = Y - pts[k][1]; dx -= Math.round(dx / CW) * CW; dy -= Math.round(dy / CW) * CW; if (Math.abs(dx) > 9 || Math.abs(dy) > 9) continue; const d = Math.sqrt(dx * dx + dy * dy); if (d < d1) { d2 = d1; d1 = d; b = k; } else if (d < d2) d2 = d; }
      id[py * M2 + px] = b; ed[py * M2 + px] = d2 - d1 < thick ? 1 : 0; }
    for (let fy = 0; fy < N; fy++) for (let fx = 0; fx < N; fx++) { const q = (fy + PAD) * M2 + fx + PAD; fn(fx / K, fy / K, id[q], ed[q], (dx, dy) => ed[(fy + PAD + dy) * M2 + fx + PAD + dx], fx, fy); } }
  const CELLT = { path: 1, stone: 1, lava: 1, grass: 1, grass2: 1, dirt: 1, sand: 1, snow: 1, swamp: 1, cave: 1 };
  // =============== 타일 ===============
  const TILE_FRAMES = { water: 4, deep: 4, lava: 4, swamp: 2, void: 2, bridge: 4 };
  function waterBase(x, deep, v, f) {
    const b = deep ? '#1d5190' : '#2e7fc6', d2 = deep ? '#184680' : '#2a72b8', hl = deep ? '#3570b0' : '#5aaae6', sp = deep ? '#7aa8d8' : '#d6f2ff';
    P(x, b, 0, 0, 16, 16);
    fine(0, 0, 16, 16, (X, Y, mx, my, fx, fy) => { const T = Math.PI / 8; const w = Math.sin((mx + f * 1.5) * T * 2 + my * T * 2) + Math.sin(my * T * 4 - f * 0.8 + mx * T); if (w > 1.05 && bay(fx, fy) < 0.6) Q(x, d2, X, Y); else if (w < -1.5 && bay(fx, fy) < 0.3) Q(x, shade(b, 0.08), X, Y); });
    fine(0, 0, 16, 16, (X, Y, mx, my, fx, fy) => { const T = Math.PI / 8; const c = Math.sin(mx * T * 3 + f * 0.9) * Math.sin(my * T * 3 - f * 0.7); if (c > 0.82 && bay(fx, fy) < 0.5) Q(x, shade(b, 0.18), X, Y); });
    for (let k = 0; k < 3; k++) { const wx = Math.floor(hashi(k, v, 5) * 16 + f * 1.5) % 16, wy = (k * 5 + v * 3 + 2) % 15; for (let i = 0; i < 8; i++) Q(x, hl, ((wx + i * F) % 16), wy + (i >= 2 && i <= 5 ? -F : 0)); if ((f + k) % 4 === 0) { Q(x, sp, (wx + 1) % 16, wy - F); Q(x, sp, (wx + 1.5) % 16, wy - F); } }
  }
  function makeTile(id, v, f) {
    const [c, x] = kcv(16, 16); const s = v * 7 + 1 + id.length * 31;
    const tufts = (dark, mid, light, n) => { for (let k = 0; k < n * 2; k++) { const gx = 1 + hashi(k, s, 1) * 13, gy = 3 + hashi(k, s, 2) * 12; for (let j = 0; j < 3; j++) { const hh = 3 + Math.floor(hashi(k, j, s) * 4), bx = Math.round((gx + j * 0.5) * K) / K, lean = j === 0 ? -F : j === 2 ? F : 0; for (let t = 0; t < hh; t++) Q(x, t === hh - 1 ? light : t > hh / 2 ? mid : dark, bx + (t > hh / 2 ? lean : 0), Math.round(gy * K) / K - t * F); } } };
    const pebbles = (n, base) => { for (let k = 0; k < n; k++) { const px = 1 + hashi(k, s, 4) * 13, py = 2 + hashi(k, s, 6) * 12; blob(x, px, py, 1.1 + hashi(k, s, 8) * 0.6, 0.8, base, { spec: 1 }); } };
    const bricks = (base, mortar, moss) => { P(x, mortar, 0, 0, 16, 16); for (let r = 0; r < 4; r++) { const off = r % 2 ? 4 : 0; for (let bx = -off; bx < 16; bx += 8) { const col = shade(base, (hashi(bx + 9, r, s) - 0.5) * 0.3); P(x, col, bx + 1, r * 4 + 1, 7, 3); Q(x, shade(col, 0.28), bx + 1, r * 4 + 1, 7, F); Q(x, shade(col, 0.14), bx + 1, r * 4 + 1, F, 3); Q(x, shade(col, -0.28), bx + 1, r * 4 + 4 - F, 7, F); Q(x, shade(col, -0.12), bx + 8 - F, r * 4 + 1, F, 3); for (let g = 0; g < 4; g++) Q(x, shade(col, (hashi(bx, r, g + s) - 0.5) * 0.3), bx + 1.5 + hashi(g, bx, s) * 6, r * 4 + 1.5 + hashi(bx, g, s) * 2); if (hashi(bx, r, s + 3) < 0.3) P(x, shade(col, -0.35), bx + 3 + Math.floor(hashi(bx, r, s) * 4), r * 4 + 2); if (moss && hashi(bx, r, s + 9) < 0.25) P(x, '#5f8a3a', bx + 2, r * 4 + 3, 2, 1); } } };
    switch (id) {
      case 'grass': P(x, '#59a447', 0, 0, 16, 16); fine(0, 0, 16, 16, (X, Y, mx, my, fx, fy) => { const T = Math.PI / 8; const n = Math.sin(mx * T * 2) * Math.cos(my * T * 2) + Math.sin((mx + my) * T) * 0.6; if (n > 0.75 && bay(fx, fy) < 0.55) Q(x, '#63b250', X, Y); else if (n < -0.85 && bay(fx, fy) < 0.5) Q(x, '#4f9a3f', X, Y); }); grain(x, ['#67b552', '#4d973e', '#60ad4c', '#72c05a', '#7ccb63'], 0.32, s); tufts('#3e8333', '#4e9a3e', '#8ad66d', 3 + (v % 2)); if (v === 2 || v === 4) for (let k = 0; k < 3; k++) { const cx = 3 + hashi(k, s, 21) * 10, cy = 3 + hashi(k, s, 22) * 10; for (const [dx, dy] of [[-0.5, 0], [0.5, 0], [0, -0.5]]) Q(x, '#3f8f36', cx + dx, cy + dy, 1, 1); Q(x, '#6ab84f', cx, cy); }
        if (v === 5) { P(x, '#ffffff', 4, 6); P(x, '#ffffff', 3, 7); P(x, '#ffffff', 5, 7); P(x, '#ffffff', 4, 8); P(x, '#ffd84a', 4, 7); } if (v === 6) { P(x, '#ff8ab0', 11, 10); P(x, '#ffd0e0', 11, 9); } if (v === 7) pebbles(1, '#9aa0a8'); break;
      case 'grass2': P(x, '#3d8637', 0, 0, 16, 16); grain(x, ['#4a9642', '#336f2f', '#2f6a2b', '#448e3d'], 0.55, s); tufts('#285a26', '#357a33', '#5cae53', 4 + (v % 3)); if (v % 3 === 0) { P(x, '#8a6a30', 3 + v, 10); P(x, '#a8803a', 4 + v, 10); } break;
      case 'dirt': P(x, '#9a6b41', 0, 0, 16, 16); grain(x, ['#a7794c', '#875c33', '#b2875b', '#93653d'], 0.5, s); pebbles(2 + (v % 2), '#a88a6a'); if (hashi(v, 1, 61) < 0.35) { let cx = 1 + hashi(v, 2, 61) * 7, cy = 3 + hashi(v, 3, 61) * 10; for (let k = 0; k < 9; k++) { Q(x, '#6e4628', cx, cy); Q(x, '#b48a60', cx, cy - F); cx += F * (1 + (hashi(k, s) < 0.5 ? 1 : 0)); cy += hashi(k, s, 2) < 0.5 ? F : -F * (hashi(k, s, 3) < 0.4 ? 1 : 0); } } for (let k = 0; k < 6; k++) Q(x, '#c8a07a', hashi(k, s, 30) * 16, hashi(k, s, 31) * 16); break;
      case 'path': cellsW(v, 6, (X, Y, k, e, E, fx, fy) => { if (e) Q(x, (fx + fy) % 3 ? '#4f4842' : '#433d38', X, Y); else { const col = shade('#a59c8d', (hashi(k, 0, 5) - 0.5) * 0.32); let c2 = E(0, -1) || E(-1, 0) ? shade(col, 0.28) : E(0, -2) || E(-2, 0) ? shade(col, 0.12) : E(0, 1) || E(1, 0) ? shade(col, -0.3) : E(0, 2) || E(2, 0) ? shade(col, -0.12) : col; if (hashi(fx, fy, s) < 0.12) c2 = shade(c2, (hashi(fy, fx, s) - 0.5) * 0.25); Q(x, c2, X, Y); } }, 0.75, 7); if (v % 5 === 1) { Q(x, '#6f9a48', 3, 9, 1, F); Q(x, '#8ac25a', 3.5, 8.5); } break;
      case 'sand': P(x, '#e2cb8c', 0, 0, 16, 16); grain(x, ['#ecd8a0', '#d6bd7a', '#f3e4b8', '#dcc483'], 0.5, s);
        for (let k = 0; k < 2; k++) { const y0 = 4 + k * 7 + (v % 3); const x0 = Math.floor(hashi(k, s) * 8); for (let i = 0; i < 6; i++) { const yy = y0 + Math.round(Math.sin(i * 0.9) * 0.8); P(x, '#c9ad6a', x0 + i, yy); P(x, '#f6e8c0', x0 + i, yy - 1); } } if (v === 4) { disc(x, '#f8e0e8', 10.5, 12.5, 0.9, 0.6); Q(x, '#e8b8c8', 11, 12.5, 0.5, F); } for (let k = 0; k < 5; k++) if (hashi(k, s, 40) < 0.7) Q(x, '#fffbe8', hashi(k, s, 41) * 16, hashi(k, s, 42) * 16); break;
      case 'water': waterBase(x, false, v, f); break;
      case 'deep': waterBase(x, true, v, f); break;
      case 'stone': cellsW(v, 4, (X, Y, k, e, E, fx, fy) => { const col = shade('#8a9099', (hashi(k, 0, 7) - 0.5) * 0.18); let c2 = e ? shade(col, -0.22) : E(0, -1) || E(-1, 0) ? shade(col, 0.16) : E(0, 1) || E(1, 0) ? shade(col, -0.12) : col; if (!e && hashi(fx, fy, s) < 0.22) c2 = shade(c2, (hashi(fy, fx, s) - 0.5) * 0.22); Q(x, c2, X, Y); }, 0.5, 3); if (hashi(v, 1, 77) < 0.3) moss(x, 3 + hashi(v, 2, 77) * 9, 4 + hashi(v, 3, 77) * 9, 1.6, v); if (hashi(v, 4, 77) < 0.2) { blob(x, 11, 5, 1.6, 1.1, '#9aa0a8', { spec: 1 }); } break;
      case 'wall': bricks('#8d929b', '#464a52', v % 3 === 0); break;
      case 'brick': bricks('#a9553f', '#5c2b20', false); break;
      case 'roof': { P(x, '#5c1f1c', 0, 0, 16, 16); const roofMoss = v % 3 === 0; for (let r = 0; r < 4; r++) { const y = r * 4, off = r % 2 ? 2 : 0; for (let k = -1; k < 5; k++) { const sx = k * 4 + off; const col = shade('#c04f3d', (hashi(k, r, s) - 0.5) * 0.25 - r * 0.03); P(x, col, sx, y, 4, 3); P(x, col, sx + 1, y + 3, 2, 1); Q(x, shade(col, 0.32), sx, y, 3.5, F); Q(x, shade(col, 0.15), sx, y + F, 3, F); Q(x, shade(col, -0.3), sx + 3.5, y, F, 3); Q(x, shade(col, -0.18), sx + 1, y + 3.5, 2, F); for (let g = 0; g < 3; g++) Q(x, shade(col, (hashi(k, r, g + s) - 0.5) * 0.4), sx + 0.5 + hashi(g, k, s) * 3, y + 0.5 + hashi(k, g, s) * 2); if (roofMoss && hashi(k, r, s + 5) < 0.2) moss(x, sx + 2, y + 2, 1.2, k + r); } } break; }
      case 'wood': { P(x, '#4a2e18', 0, 0, 16, 16); for (let r = 0; r < 4; r++) { const y = r * 4; const col = shade('#b47c47', (hashi(r, s, 1) - 0.5) * 0.22); const sx = 1 + Math.floor(hashi(r, s, 2) * 13); wood(x, 0, y, sx, 3.5, col, false, r * 7 + s); wood(x, sx + F, y, 16 - sx - F, 3.5, shade(col, (hashi(r, s, 4) - 0.5) * 0.15), false, r * 13 + s + 1); Q(x, '#2e1c0e', sx + 0.5, y + 1.5); Q(x, '#2e1c0e', 15, y + 1.5); } break; }
      case 'carpet': { P(x, '#952a40', 0, 0, 16, 16); grain(x, ['#a33048', '#88243a'], 0.3, s); P(x, '#d4a040', 0, 1, 16, 1); P(x, '#d4a040', 0, 14, 16, 1); P(x, '#6e1a2c', 0, 0, 16, 1); P(x, '#6e1a2c', 0, 15, 16, 1); for (let i = 0; i < 4; i++) { P(x, '#d4a040', 7 - i, 4 + i); P(x, '#d4a040', 8 + i, 4 + i); P(x, '#d4a040', 7 - i, 11 - i); P(x, '#d4a040', 8 + i, 11 - i); } P(x, '#ffe08a', 7, 7, 2, 2); break; }
      case 'snow': P(x, '#edf3f9', 0, 0, 16, 16); grain(x, ['#ffffff', '#dbe5f0', '#e4ecf5'], 0.4, s); if (hashi(v, 1, 41) < 0.6) { const cx = 4 + hashi(v, 2, 41) * 8, cy = 4 + hashi(v, 3, 41) * 8, rx = 2.5 + hashi(v, 4, 41) * 2.5, ry = 1.2 + hashi(v, 5, 41) * 1.2; fine(cx - rx, cy - ry, cx + rx, cy + ry, (X, Y, mx, my, fx, fy) => { const dx = (mx - cx) / rx, dy = (my - cy) / ry, d = dx * dx + dy * dy; if (d < 1 && bay(fx, fy) < (1 - d) * 0.8) Q(x, '#d6e2ee', X, Y); }); } if (hashi(v, 6, 41) < 0.5) Q(x, '#ffffff', 2 + hashi(v, 7, 41) * 12, 2 + hashi(v, 8, 41) * 12); break;
      case 'ice': { P(x, '#a4d7ee', 0, 0, 16, 16); grain(x, ['#b6e2f4', '#93cbe6'], 0.3, s); { const H = k => hashi(v, k, 53); if (H(1) < 0.55) { const a = 1 + H(2) * 8, b = 6 + H(3) * 9; line(x, '#e2f7ff', a, b, a + 3 + H(4) * 4, b - 3 - H(5) * 3); } if (H(6) < 0.45) { const a = 2 + H(7) * 10, b = 2 + H(8) * 8; line(x, '#7cb8d8', a, b, a + 2 + H(9) * 3, b + 2 + H(10) * 3); } } break; }
      case 'lava': { const glow = ['#ff8a20', '#ffa62a', '#ffc040', '#ffa62a'][f % 4], core = ['#ffd860', '#ffe88a', '#fff0b0', '#ffe88a'][f % 4];
        cellsW(v, 5, (X, Y, k, e, E, fx, fy) => { if (e) { Q(x, E(0, -1) && E(0, 1) && bay(fx, fy) < 0.5 ? core : glow, X, Y); } else { const col = shade('#5e1d10', (hashi(k, 0, 3) - 0.5) * 0.4); Q(x, E(0, -1) || E(-1, 0) ? '#c84a1a' : E(0, -2) || E(-2, 0) ? shade(col, 0.2) : E(0, 1) || E(1, 0) ? '#9a2e14' : hashi(fx, fy, v) < 0.08 ? shade(col, -0.3) : col, X, Y); } }, 1.0, 5); if ((f + v) % 4 === 0) { disc(x, core, 3 + hashi(v, 1, 9) * 10, 3 + hashi(v, 2, 9) * 10, 0.8); } break; }
      case 'swamp': { P(x, '#4a5934', 0, 0, 16, 16); grain(x, ['#56663c', '#3f4e2c', '#5c6e40'], 0.45, s); disc(x, '#32422a', 6 + (v % 4), 9, 4, 2.4); disc(x, '#2a3824', 6 + (v % 4), 9.4, 3, 1.6); P(x, '#4e6a4a', 4 + (v % 4), 8, 2, 1); if (v % 3 === 0) { disc(x, '#5aa040', 12, 4, 2.2, 1.6); P(x, '#4a5934', 12, 3); P(x, '#8ad06a', 11, 3); } if (f) P(x, '#8aa86a', 8 + (v % 4), 9); break; }
      case 'bridge': { waterBase(x, false, v, f); for (let i = 0; i < 4; i++) { const col = shade('#a8733f', (hashi(i, s) - 0.5) * 0.25); P(x, col, 2, i * 4, 12, 3); P(x, shade(col, 0.22), 2, i * 4, 12, 1); P(x, shade(col, -0.3), 2, i * 4 + 2, 12, 1); P(x, '#3a2410', 3, i * 4 + 1); P(x, '#3a2410', 12, i * 4 + 1); } P(x, '#5a3a1c', 0, 0, 2, 16); P(x, '#7a5430', 0, 0, 1, 16); P(x, '#5a3a1c', 14, 0, 2, 16); P(x, '#7a5430', 14, 0, 1, 16); break; }
      case 'farm': { P(x, '#6e4325', 0, 0, 16, 16); for (let r = 0; r < 4; r++) { P(x, '#8c5c33', 0, r * 4, 16, 2); P(x, '#a8723f', 0, r * 4, 16, 1); P(x, '#4a2c17', 0, r * 4 + 3, 16, 1); } grain(x, ['#5e3a20', '#9a6a3a'], 0.15, s); break; }
      case 'cave': P(x, '#3a3240', 0, 0, 16, 16); grain(x, ['#463d4d', '#2f2835', '#524759'], 0.5, s); pebbles(2, '#5a5060'); break;
      case 'void': { P(x, '#07060d', 0, 0, 16, 16); for (let i = 0; i < 5; i++) { const on = hashi(i, v + f, 2) < 0.6; if (on) P(x, i % 2 ? '#8a7cff' : '#ffffff', Math.floor(hashi(i, v, 3) * 16), Math.floor(hashi(i, v, 4) * 16)); } break; }
      default: P(x, '#ff00ff', 0, 0, 16, 16); P(x, '#000', 0, 0, 8, 8); P(x, '#000', 8, 8, 8, 8);
    }
    return c;
  }
  // ===== 이어지는 바닥 (4×4칸 = 128픽셀 하나로 그린 뒤 칸마다 잘라 씀 → 이음새·반복 없음) =====
  const SUPERT = { grass: 1, grass2: 1, dirt: 1, sand: 1, snow: 1, swamp: 1, cave: 1 };
  const superCache = {};
  function superTile(id) { if (superCache[id]) return superCache[id];
    const Z = 256, A = new Uint8ClampedArray(Z * Z * 4); const md = v => ((v % Z) + Z) % Z;
    const put = (x, y, c) => { x = md(Math.round(x)); y = md(Math.round(y)); const [r, g, b] = rgbOf(c), i = (y * Z + x) * 4; A[i] = r; A[i + 1] = g; A[i + 2] = b; A[i + 3] = 255; };
    const pn = (x, y, cell, sd) => { const n = Z / cell; const gx = x / cell, gy = y / cell, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy; const h = (a, b) => hashi(((a % n) + n) % n, ((b % n) + n) % n, sd); const s1 = fx * fx * (3 - 2 * fx), s2 = fy * fy * (3 - 2 * fy); return (h(ix, iy) * (1 - s1) + h(ix + 1, iy) * s1) * (1 - s2) + (h(ix, iy + 1) * (1 - s1) + h(ix + 1, iy + 1) * s1) * s2; };
    const fbm = (x, y, sd) => pn(x, y, 64, sd) * 0.4 + pn(x, y, 32, sd + 1) * 0.3 + pn(x, y, 16, sd + 2) * 0.2 + pn(x, y, 8, sd + 3) * 0.1;
    const base = (L, amp, sd, off = 0) => { for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) put(x, y, tn(L, 0.45 + off + (fbm(x, y, sd) - 0.5) * amp, x, y)); };
    const H = (k, s2) => hashi(k, s2, 777);
    const blades = (L, n, sd, hmin = 2, hmax = 5) => { for (let k = 0; k < n; k++) { const x = H(k, sd) * Z, y = H(k, sd + 1) * Z, hh = hmin + Math.floor(H(k, sd + 2) * (hmax - hmin + 1)), lean = Math.floor(H(k, sd + 3) * 3) - 1; const shade2 = fbm(x, y, sd + 9); put(x + 1, y + 1, L[1]); for (let t = 0; t < hh; t++) { const yy = y - t, xx = x + (t >= hh - 1 ? lean : 0); put(xx, yy, t === 0 ? L[2] : t === hh - 1 ? L[shade2 > 0.55 ? 6 : 5] : L[shade2 > 0.5 ? 4 : 3]); } } };
    const pebble = (x, y, L) => { put(x, y, L[3]); put(x + 1, y, L[3]); put(x, y - 1, L[5]); put(x + 1, y + 1, L[1]); put(x + 2, y, L[2]); put(x, y + 1, L[2]); };
    switch (id) {
      case 'grass': { const L = P7('#5aa447'); base(L, 0.3, 11); blades(L, 2080, 21); blades(P7('#66b052'), 640, 31, 2, 3);
        for (let k = 0; k < 40; k++) { const x = H(k, 41) * Z, y = H(k, 42) * Z, c = ['#ffffff', '#ffe25a', '#ff9ab8'][k % 3]; put(x, y, c); put(x - 1, y, c); put(x + 1, y, c); put(x, y - 1, c); put(x, y, '#ffd23a'); put(x, y + 1, L[1]); }
        for (let k = 0; k < 24; k++) pebble(H(k, 51) * Z, H(k, 52) * Z, P7('#9aa0a8')); break; }
      case 'grass2': { const L = P7('#3d8637'); base(L, 0.32, 12, -0.04); blades(L, 2800, 22, 3, 6); blades(P7('#4a9a40'), 800, 32);
        for (let k = 0; k < 104; k++) { const x = H(k, 43) * Z, y = H(k, 44) * Z, c = ['#a8722a', '#c8902a', '#8a5a22'][k % 3]; put(x, y, c); put(x + 1, y, c); put(x, y + 1, P7(c)[1]); } break; }
      case 'dirt': { const L = P7('#9a6b41'); base(L, 0.4, 13); for (let k = 0; k < 1600; k++) put(H(k, 61) * Z, H(k, 62) * Z, L[H(k, 63) < 0.5 ? 2 : 4]);
        for (let k = 0; k < 88; k++) pebble(H(k, 64) * Z, H(k, 65) * Z, P7(k % 3 ? '#a88a6a' : '#8a9099'));
        for (let k = 0; k < 24; k++) { let x = H(k, 66) * Z, y = H(k, 67) * Z; for (let j = 0; j < 10; j++) { put(x, y, L[0]); put(x, y - 1, L[5]); x += 1; y += H(k * 10 + j, 68) < 0.5 ? 1 : -1; } }
        blades(P7('#6a9a3a'), 120, 69, 2, 3); break; }
      case 'sand': { const L = P7('#e2cb8c'); base(L, 0.35, 14, 0.04); for (let k = 0; k < 2000; k++) put(H(k, 71) * Z, H(k, 72) * Z, L[H(k, 73) < 0.5 ? 2 : 5]);
        for (let r = 0; r < 18; r++) { const y0 = r * 14 + 5; for (let x = 0; x < Z; x++) { const y = y0 + Math.sin(x / Z * Math.PI * 2 * 3 + r * 1.7) * 2.2 + Math.sin(x / Z * Math.PI * 2 * 5 + r) * 0.8; if (fbm(x, y, 74) < 0.38) continue; put(x, y, L[2]); put(x, y - 1, L[5]); } }
        for (let k = 0; k < 20; k++) { const x = H(k, 75) * Z, y = H(k, 76) * Z; put(x, y, '#f8e0e8'); put(x + 1, y, '#f0c8d8'); put(x, y - 1, '#ffffff'); put(x + 1, y + 1, '#c8a0b0'); } for (let k = 0; k < 32; k++) pebble(H(k, 77) * Z, H(k, 78) * Z, P7('#b8a888')); break; }
      case 'snow': { const L = P7('#e4ecf6'); base(L, 0.45, 15, 0.12); for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) { const n = fbm(x, y, 81); if (n > 0.6 && fbm(x, y - 2, 81) <= 0.6) put(x, y, '#ffffff'); else if (n < 0.4 && fbm(x, y + 1, 81) >= 0.4) put(x, y, tn(L, 0.3, x, y)); }
        for (let k = 0; k < 240; k++) put(H(k, 82) * Z, H(k, 83) * Z, '#ffffff'); for (let k = 0; k < 16; k++) { const x = H(k, 84) * Z, y = H(k, 85) * Z; put(x, y, '#6a4a2a'); put(x + 1, y + 1, '#6a4a2a'); put(x + 2, y + 1, '#8a6a4a'); } break; }
      case 'swamp': { const L = P7('#4a5934'); base(L, 0.55, 16); const Wt = P7('#2e4234');
        for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) { const n = fbm(x, y, 91); if (n > 0.6) put(x, y, tn(Wt, 0.35 + (n - 0.6) * 0.6 + (fbm(x, y - 1, 91) <= 0.6 ? -0.15 : 0), x, y)); if (n > 0.6 && fbm(x, y + 1, 91) <= 0.6) put(x, y, L[1]); if (n > 0.62 && (x * 7 + y * 3) % 23 === 0) put(x, y, '#6a8a7a'); }
        for (let k = 0; k < 40; k++) { const x = H(k, 92) * Z, y = H(k, 93) * Z; if (fbm(x, y, 91) > 0.62) { for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, -1], [1, -1], [0, 1]]) put(x + dx, y + dy, '#4a9a3a'); put(x, y - 1, '#7ac85a'); put(x + 1, y, '#2e6a2a'); } }
        blades(P7('#6a7a3a'), 480, 94, 3, 6); break; }
      case 'cave': { const L = P7('#3a3240'); base(L, 0.6, 17); for (let k = 0; k < 72; k++) pebble(H(k, 101) * Z, H(k, 102) * Z, P7('#5a5060')); for (let k = 0; k < 32; k++) { let x = H(k, 103) * Z, y = H(k, 104) * Z; for (let j = 0; j < 12; j++) { put(x, y, L[0]); x += H(k * 12 + j, 105) < 0.5 ? 1 : 0; y += 1; } } break; }
    }
    const [c, x] = cv(Z, Z); x.putImageData(new ImageData(A, Z, Z), 0, 0); return (superCache[id] = c); }
  const SB = 8; function superSlice(id, v) { const S0 = superTile(id); const [c, x] = cv(N, N); x.drawImage(S0, -(v % SB) * N, -Math.floor(v / SB) % SB * N); return c; }
  const VARS = 8, tileCache = {};
  function tile(id, v = 0, f = 0) {
    const fr = TILE_FRAMES[id] || 1; f = ((f % fr) + fr) % fr; const VV = SUPERT[id] ? 64 : CELLT[id] ? CB * CB : VARS; v = ((v % VV) + VV) % VV;
    let a = tileCache[id]; if (!a) a = tileCache[id] = [];
    if (!a[v]) a[v] = []; return a[v][f] || (a[v][f] = SUPERT[id] ? superSlice(id, v) : DHpass(makeTile(id, v, f), { sat: 0.08 }));
  }

  // =============== 지형 경계 블렌딩 ===============
  // 숫자가 큰 지형이 작은 지형 위로 자연스럽게 번져요
  const PRI = { deep: 0, water: 1, lava: 1, swamp: 2, sand: 3, farm: 3.8, dirt: 4, cave: 4, path: 4.5, grass: 5, grass2: 6, stone: 7, ice: 7.5, snow: 8 };
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
  const MASKS = DIRS.map((_, d) => { const m = new Uint8Array(N * N); for (let fy = 0; fy < N; fy++) for (let fx = 0; fx < N; fx++) { const X = (fx + 0.5) / K, y = (fy + 0.5) / K; let dist, w;
      if (d < 4) { dist = d === 0 ? y : d === 1 ? 16 - X : d === 2 ? 16 - y : X; const al = d === 0 || d === 2 ? X : y; w = 3.2 + Math.sin(al * 0.95 + d * 2.1) * 0.9 + Math.sin(al * 2.3 + d) * 0.5 + Math.sin(al * 5.1 + d) * 0.25; }
      else { const cx = d === 4 || d === 5 ? 16 : 0, cy = d === 4 || d === 7 ? 0 : 16; dist = Math.hypot(X - cx, y - cy); w = 4.6 + Math.sin(Math.atan2(y - cy, X - cx) * 5 + d) * 0.7; }
      m[fy * N + fx] = dist < w - 0.5 ? 2 : dist < w + 0.25 ? 1 : 0; } return m; });
  const edgeCache = {};
  function edge(X, mask, f, foam) {
    const fr = TILE_FRAMES[X] || 1; const k = X + '|' + mask + '|' + (f % fr) + '|' + (foam ? 1 : 0); if (edgeCache[k]) return edgeCache[k];
    const [c, x] = cv(N, N); x.drawImage(tile(X, 0, f), 0, 0); const id = x.getImageData(0, 0, N, N), d = id.data; const al = new Uint8Array(N * N);
    for (let p = 0; p < N * N; p++) { let a = 0; for (let b = 0; b < 8; b++) if (mask & (1 << b)) { const m = MASKS[b][p]; if (m === 2 || (m === 1 && bay(p % N, (p / N) | 0) < 0.5)) { a = 1; break; } } al[p] = a; }
    const n = (X0, Y0) => X0 < 0 || Y0 < 0 || X0 >= N || Y0 >= N || al[Y0 * N + X0]; const nf = (X0, Y0) => X0 >= 0 && Y0 >= 0 && X0 < N && Y0 < N && al[Y0 * N + X0];
    for (let p = 0; p < N * N; p++) { const X0 = p % N, Y0 = (p / N) | 0;
      if (al[p]) { const rim = !n(X0 - 1, Y0) || !n(X0 + 1, Y0) || !n(X0, Y0 - 1) || !n(X0, Y0 + 1); const rim2 = !rim && (!n(X0 - 2, Y0) || !n(X0 + 2, Y0) || !n(X0, Y0 - 2) || !n(X0, Y0 + 2)); const t = rim ? (foam ? 0.78 : 0.82) : rim2 ? 0.92 : 1; d[p * 4] *= t; d[p * 4 + 1] *= t; d[p * 4 + 2] *= t; d[p * 4 + 3] = 255; }
      else if (foam && (nf(X0 - 1, Y0) || nf(X0 + 1, Y0) || nf(X0, Y0 - 1) || nf(X0, Y0 + 1))) { d[p * 4] = 225; d[p * 4 + 1] = 245; d[p * 4 + 2] = 255; d[p * 4 + 3] = 210; }
      else if (foam && (nf(X0 - 2, Y0) || nf(X0 + 2, Y0) || nf(X0, Y0 - 2) || nf(X0, Y0 + 2)) && bay(X0, Y0) < 0.5) { d[p * 4] = 200; d[p * 4 + 1] = 235; d[p * 4 + 2] = 255; d[p * 4 + 3] = 120; }
      else d[p * 4 + 3] = 0; }
    x.putImageData(id, 0, 0); return (edgeCache[k] = c);
  }

  // =============== 재질 헬퍼 (같은 해상도에서 디테일 ↑) ===============
  // 나무판: 결·옹이·윗면 하이라이트·아랫면 그림자
  function wood(x, X, Y, W, H, base, vert, seed = 1) {
    P(x, base, X, Y, W, H); const n = vert ? Math.round(W * K) : Math.round(H * K);
    for (let i = 0; i < n * 2; i++) { const a = hashi(i, seed, 3), L0 = 2 + hashi(i, seed, 4) * (vert ? H : W) * 0.6; const col = hashi(i, seed, 5) < 0.6 ? shade(base, -0.16) : shade(base, 0.12);
      if (vert) { const gx = X + Math.floor(a * W * K) / K, gy = Y + hashi(i, seed, 6) * Math.max(0, H - L0); Q(x, col, gx, gy, F, L0); } else { const gy = Y + Math.floor(a * H * K) / K, gx = X + hashi(i, seed, 6) * Math.max(0, W - L0); Q(x, col, gx, gy, L0, F); } }
    if (hashi(seed, 9) < 0.6) { const kx = X + 1 + hashi(seed, 7) * (W - 2), ky = Y + 1 + hashi(seed, 8) * (H - 2); disc(x, shade(base, -0.35), kx, ky, 0.6, 0.45); Q(x, shade(base, 0.2), kx - 0.5, ky - 0.5); }
    if (vert) { Q(x, shade(base, 0.28), X, Y, F, H); Q(x, shade(base, -0.3), X + W - F, Y, F, H); } else { Q(x, shade(base, 0.28), X, Y, W, F); Q(x, shade(base, -0.32), X, Y + H - F, W, F); }
  }
  // 금속 띠: 반짝이는 하이라이트와 리벳
  function metal(x, X, Y, W, H, base = '#7a8290') { P(x, base, X, Y, W, H); Q(x, shade(base, 0.45), X, Y, W, F); Q(x, shade(base, -0.35), X, Y + H - F, W, F); for (let k = 0; k < W; k += 3) { Q(x, shade(base, 0.6), X + k + 0.5, Y + H / 2 - F / 2); } }
  // 이끼/지의류 얼룩
  function moss(x, cx, cy, r, seed) { for (let i = 0; i < 14; i++) { const a = hashi(i, seed) * 6.28, d = hashi(i, seed, 2) * r; Q(x, hashi(i, seed, 3) < 0.5 ? '#5e8f3a' : '#7fb04a', Math.round((cx + Math.cos(a) * d) * K) / K, Math.round((cy + Math.sin(a) * d * 0.6) * K) / K); } }

  // =============== 오브젝트 ===============
  // 크기가 제각각이고, 아래 가운데가 타일 바닥 가운데에 오도록 그려요
  const OBJ_FRAMES = { house: 4, house2: 4, house3: 4, inn: 4, pot: 4, furnace: 4, alchemy: 2, torch: 4, campfire: 4, portal: 4, crystal: 2, lamp: 2, tree: 4, pine: 4, palm: 4, flag: 4, tallgrass: 2, monument: 2 };
  const SHADOW = { tree: 0.62, pine: 0.48, palm: 0.5, dead: 0.4, rock: 0.45, bush: 0.42, statue: 0.4, well: 0.5, barrel: 0.35, crate: 0.42, chest: 0.4, storage: 0.42, stall: 0.55, monument: 0.4, anvil: 0.38, workbench: 0.45, cactus: 0.3, lamp: 0.2, sign: 0.25, grave: 0.32, crystal: 0.35, stump: 0.35, flag: 0.2, board: 0.4 };
  function canopy(x, cx, cy, R, base, seed) {
    blob(x, cx, cy + 2, R, R * 0.82, shade(base, -0.25), { dark: 0.35 });
    const cl = [[-0.45, 0.15, 0.55], [0.45, 0.15, 0.55], [0, -0.3, 0.62], [-0.25, -0.55, 0.42], [0.3, -0.5, 0.4], [-0.6, -0.15, 0.4], [0.62, -0.15, 0.38]];
    for (const [ox, oy, r] of cl) blob(x, cx + ox * R, cy + oy * R, R * r, R * r * 0.88, base, { light: 0.25 });
    for (let i = 0; i < 70; i++) { const a = hashi(i, seed) * 6.28, rr = Math.sqrt(hashi(i, seed, 2)) * R * 0.88; const px = Math.round((cx + Math.cos(a) * rr) * K) / K, py = Math.round((cy + Math.sin(a) * rr * 0.8) * K) / K; const up = Math.sin(a) < 0 && Math.cos(a) < 0.3; const col = up ? (hashi(i, seed, 3) < 0.6 ? shade(base, 0.42) : shade(base, 0.2)) : (hashi(i, seed, 3) < 0.6 ? shade(base, -0.32) : shade(base, -0.12)); Q(x, col, px, py); if (hashi(i, seed, 5) < 0.4) Q(x, col, px + F, py); }
  }
  function makeObj(id, f) {
    let c, x; const S = (w, h) => { [c, x] = kcv(w, h); };
    let doOutline = true, oc;
    const bricks2 = () => { P(x, '#5a5048', 1, 3, 14, 15); for (let r = 0; r < 5; r++) { const off = r % 2 ? 2 : 0; for (let bx = 1 - off; bx < 15; bx += 4) { const col = shade('#8a7a6a', (hashi(bx + 3, r, 17) - 0.5) * 0.3); P(x, col, Math.max(1, bx + 0.5), 3.5 + r * 3, Math.min(3, 15 - Math.max(1, bx + 0.5)), 2.5); Q(x, shade(col, 0.25), Math.max(1, bx + 0.5), 3.5 + r * 3, 3, F); } } };
    const flame = (cx, cy, sc = 1) => { const h = [0, 1, 0, -1][f % 4]; disc(x, '#ff5a1a', cx, cy - 1.6 * sc + h * 0.3, 2.3 * sc, 3.3 * sc); disc(x, '#ffa22e', cx, cy - 1.1 * sc, 1.6 * sc, 2.4 * sc); disc(x, '#fff1a0', cx, cy - 0.6 * sc, 0.8 * sc, 1.3 * sc); if (f % 2) P(x, '#ffd060', Math.round(cx + h), Math.round(cy - 5 * sc)); };
    const sway = [0, 1, 0, -1][f % 4];
    switch (id) {
      case 'tree': { S(32, 40); P(x, '#4a2e18', 13, 26, 6, 14); P(x, '#6b4426', 14, 26, 3, 14); P(x, '#8a5a33', 14, 27, 1, 11); P(x, '#4a2e18', 11, 37, 3, 3); P(x, '#4a2e18', 18, 37, 3, 3); P(x, '#3a2212', 17, 30, 1, 3);
        const [cc, cx2] = kcv(32, 32); canopy(cx2, 16, 15, 13, '#3f9a42', 3); for (let i = 0; i < 6; i++) disc(cx2, '#e84a5a', 8 + hashi(i, 4) * 16, 9 + hashi(i, 5) * 12, 0.6);
        for (let fy = 0; fy < 32 * K; fy++) { const y = fy / K; const off = y < 14 ? sway * 0.5 : y < 22 ? sway * 0.25 : 0; x.drawImage(cc, 0, fy, 32 * K, 1, off, y, 32, F); }
        for (let k = 0; k < 6; k++) Q(x, '#3a2212', 14 + hashi(k, 7) * 3, 27 + k * 2, F, 1); break; }
      case 'pine': { S(24, 40); P(x, '#4a2e18', 10, 32, 4, 8); P(x, '#6b4426', 11, 32, 2, 8);
        const [cc, c2] = kcv(24, 34); const xx = x; x = c2;
        for (let k = 0; k < 4; k++) { const w = 4 + k * 2.4, y0 = 2 + k * 7; for (let r = 0; r < 9; r++) { const ww = Math.round(w * (r / 8)); for (let X = 12 - ww; X <= 12 + ww; X++) { const L = (12 - X) / (ww + 1) - r / 12 + (bay(X, r) - 0.5) * 0.3; P(x, L > 0.35 ? '#3e9a58' : L > -0.2 ? '#2b7a45' : '#1f5c36', X, y0 + r); } } P(x, '#5ab870', 11, y0 + 2, 1, 2); }
        for (let i = 0; i < 40; i++) Q(x, hashi(i, 2) < 0.5 ? '#5ac878' : '#174a2a', 5 + hashi(i, 3) * 14, 3 + hashi(i, 4) * 30);
        x = xx; for (let fy = 0; fy < 34 * K; fy++) { const y = fy / K; x.drawImage(cc, 0, fy, 24 * K, 1, y < 16 ? sway * 0.5 : 0, y, 24, F); } break; }
      case 'palm': { S(32, 40); for (let i = 0; i < 26; i++) { const t = i / 26; const px = Math.round(16 + Math.sin(t * 2.2) * 3 - t * 2); P(x, i % 3 ? '#8a6235' : '#6d4a26', px, 39 - i, 3, 1); P(x, '#a87a45', px, 39 - i); }
        for (const [dx, dy, l] of [[-1, 0.3, 12], [1, 0.3, 12], [-0.8, -0.5, 10], [0.8, -0.5, 10], [-0.2, -1, 7], [0.3, 0.9, 8]]) { for (let i = 0; i < l; i++) { const px = Math.round(15 + dx * i + sway * (i / l)), py = Math.round(11 + dy * i + (i * i) / (l * 1.2)); P(x, '#2e8a36', px, py, 2, 2); P(x, '#5ac25a', px, py); } }
        disc(x, '#6a4a22', 14, 13, 1.6); disc(x, '#6a4a22', 17, 13, 1.6); P(x, '#a8803a', 13, 12); break; }
      case 'dead': { S(24, 36); line(x, '#4b3d33', 12, 35, 12, 12, 3); line(x, '#4b3d33', 12, 22, 5, 12, 2); line(x, '#4b3d33', 13, 18, 20, 9, 2); line(x, '#4b3d33', 6, 14, 3, 7); line(x, '#4b3d33', 19, 11, 19, 5); line(x, '#4b3d33', 12, 13, 10, 6); P(x, '#6b5a4c', 12, 14, 1, 18); P(x, '#2e241c', 14, 25, 1, 6); break; }
      case 'stump': S(16, 16); P(x, '#5a3a1e', 4, 9, 9, 6); P(x, '#6b4426', 5, 9, 4, 6); disc(x, '#c8a070', 8.5, 9, 4.5, 2); disc(x, '#a87a48', 8.5, 9, 3, 1.3); P(x, '#8a5a30', 8, 9); P(x, '#4a2e18', 3, 14, 2, 1); P(x, '#4a2e18', 12, 14, 2, 1); break;
      case 'rock': S(16, 15); blob(x, 8, 9, 7, 5.5, '#868c95', { spec: 1 }); blob(x, 11.5, 11, 3, 2.4, '#7a8089'); blob(x, 5, 7.5, 2.6, 2, '#949aa3', { spec: 1 }); for (const [a, b, c2, d] of [[6, 6.5, 7.5, 9], [7.5, 9, 7, 11], [10, 7, 11.5, 8.5]]) { line(x, '#5a5f68', a, b, c2, d, F); line(x, '#b0b5bc', a + F, b, c2 + F, d, F); } moss(x, 4.5, 12, 2.2, 3); moss(x, 9, 4.8, 1.4, 5); for (let k = 0; k < 8; k++) Q(x, hashi(k, 3) < 0.5 ? '#c8ccd2' : '#6a7078', 3 + hashi(k, 4) * 10, 6 + hashi(k, 5) * 6); break;
      case 'bush': S(16, 14); canopy(x, 8, 7.5, 6.8, '#3a8f3e', 11); for (const [a, b] of [[10, 8], [12, 10], [6, 10], [4.5, 7], [8, 5.5]]) { disc(x, '#c8283e', a, b, 0.8); Q(x, '#ffb0ba', a - 0.5, b - 0.5); } break;
      case 'flowers': S(16, 16); doOutline = false; for (const [fx, fy, col] of [[3, 9, '#ff6d8a'], [8, 6, '#ffe14a'], [12, 10, '#8fb8ff'], [6, 12, '#ffffff'], [11, 4, '#ff9a3c']]) { P(x, '#2f7a28', fx, fy + 1, 1, 3); P(x, '#4aa83a', fx + 1, fy + 2); P(x, col, fx - 1, fy, 3, 1); P(x, col, fx, fy - 1, 1, 3); P(x, shade(col, -0.3), fx + 1, fy); P(x, '#fff5b0', fx, fy); } break;
      case 'tallgrass': S(16, 16); doOutline = false; for (let k = 0; k < 8; k++) { const bx = 1 + k * 2 - (k > 3 ? 1 : 0); const hh = 5 + Math.floor(hashi(k, 3) * 7); const lean = f && k % 2 ? 1 : 0; for (let i = 0; i < hh; i++) P(x, i > hh - 3 ? '#86d66a' : k % 2 ? '#3a8f34' : '#4fae46', bx + (i > hh / 2 ? lean : 0), 15 - i); } break;
      case 'mushroom': S(16, 16); P(x, '#efe6d2', 7, 9, 3, 5); P(x, '#c8bca0', 9, 9, 1, 5); blob(x, 8.5, 8, 5, 3.4, '#d83a3a', { spec: 1 }); P(x, '#ffffff', 6, 6, 2, 1); P(x, '#ffffff', 10, 7); P(x, '#ffffff', 8, 9); P(x, '#efe6d2', 3, 12, 2, 3); blob(x, 4, 11.5, 2.4, 1.6, '#c74a2a'); break;
      case 'fence': S(16, 18); for (const ry of [7, 12]) wood(x, 0, ry, 16, 2.5, '#9a6838', false, ry); for (const px of [1, 12]) { wood(x, px, 3.5, 3, 14.5, '#7a4f2a', true, px); P(x, '#c89058', px + 0.5, 2.5, 2, 1); Q(x, '#3a2414', px + 1, 8); Q(x, '#3a2414', px + 1, 13); } break;
      case 'crate': S(16, 16); for (let k = 0; k < 3; k++) wood(x, 1, 3 + k * 4.3, 14, 4.3, shade('#a5703c', (k - 1) * 0.05), false, k + 3); P(x, '#6b4426', 1, 3, 1.5, 13); P(x, '#6b4426', 13.5, 3, 1.5, 13); P(x, '#6b4426', 1, 3, 14, 1.2); P(x, '#6b4426', 1, 14.8, 14, 1.2); line(x, '#7a4f2a', 2.5, 4.2, 13, 14.5, 1.2); for (const [a, b] of [[1.5, 3.5], [13.5, 3.5], [1.5, 14.5], [13.5, 14.5]]) { Q(x, '#c8ccd8', a, b, 1, 1); Q(x, '#ffffff', a, b); } break;
      case 'barrel': S(16, 16); for (let k = 0; k < 5; k++) { const X = 3 + k * 2; const L = k / 4; wood(x, X, 2.5, 2, 13.5, L < 0.3 ? '#b8824a' : L < 0.7 ? '#93602f' : '#6e4522', true, k + 20); } metal(x, 3, 4, 10, 1.2, '#5a606a'); metal(x, 3, 12, 10, 1.2, '#5a606a'); disc(x, '#8a5a33', 8, 2.5, 5, 1.6); disc(x, '#5a3a1c', 8, 2.5, 3.6, 0.9); line(x, '#4a2e18', 5, 2.5, 11, 2.5, F); break;
      case 'chest': case 'chest_open': { S(16, 16); wood(x, 2, 7, 12, 4, '#8a5226', false, 81); wood(x, 2, 11, 12, 4, '#7a4520', false, 82); P(x, '#a8662f', 3, 8, 10, 0.5); P(x, '#5a3016', 2, 14, 12, 1); P(x, '#e0b340', 2, 9, 12, 1); P(x, '#e0b340', 2, 7, 1, 8); P(x, '#e0b340', 13, 7, 1, 8);
        if (id === 'chest') { P(x, '#8a5226', 2, 3, 12, 4); P(x, '#b8743a', 3, 3, 10, 1); P(x, '#e0b340', 2, 6, 12, 1); P(x, '#ffe07a', 7, 5, 2, 3); P(x, '#a07010', 8, 7); } else { P(x, '#3a1e0c', 3, 5, 10, 3); P(x, '#ffe07a', 4, 6, 8, 2); P(x, '#ffffff', 6, 6); P(x, '#8a5226', 2, 0, 12, 4); P(x, '#e0b340', 2, 3, 12, 1); } break; }
      case 'storage': S(16, 16); P(x, '#4a5a7a', 1, 4, 14, 11); P(x, '#6a7a9a', 2, 5, 12, 2); P(x, '#3a4560', 1, 14, 14, 1); P(x, '#c8ccd8', 1, 8, 14, 1); P(x, '#c8ccd8', 1, 4, 1, 11); P(x, '#c8ccd8', 14, 4, 1, 11); P(x, '#ffd23a', 7, 9, 2, 3); P(x, '#a08010', 8, 11); P(x, '#8a9aba', 2, 5, 1, 2); break;
      case 'sign': S(16, 16); wood(x, 7, 9, 2, 7, '#6b4426', true, 2); wood(x, 1, 2, 14, 4, '#b8844f', false, 5); wood(x, 1, 6, 14, 4, '#a87a45', false, 6); for (const [a, b, w] of [[3, 4, 9], [3, 6.5, 6], [10, 6.5, 2], [3, 8, 7]]) Q(x, '#5a3a1c', a, b, w, 0.5); Q(x, '#c8ccd8', 2, 3); Q(x, '#c8ccd8', 13.5, 3); break;
      case 'torch': S(16, 16); P(x, '#6b4426', 7, 8, 2, 8); P(x, '#8a5a33', 7, 8, 1, 8); P(x, '#4a4f57', 6, 7, 4, 2); flame(8, 6, 0.95); break;
      case 'campfire': S(16, 16); line(x, '#5a3a22', 2, 14, 13, 10, 2); line(x, '#7a5030', 2, 10, 13, 14, 2); for (let k = 0; k < 6; k++) blob(x, 2 + k * 2.4, 14.5, 1.3, 1, '#7c8189'); flame(8, 11, 1.35); break;
      case 'well': S(16, 20); P(x, '#6b4426', 2, 3, 2, 10); P(x, '#6b4426', 12, 3, 2, 10); P(x, '#a5463a', 0, 1, 16, 3); P(x, '#c85a48', 0, 1, 16, 1); P(x, '#7a5030', 4, 5, 8, 1); P(x, '#8a909a', 7, 6, 2, 4); blob(x, 8, 15, 7.5, 4.5, '#80858d'); disc(x, '#1e4a80', 8, 14.5, 4.6, 2.3); P(x, '#5aa0e0', 6, 14, 3, 1); break;
      case 'statue': S(16, 32); P(x, '#70757e', 2, 26, 12, 6); P(x, '#a3a8af', 2, 26, 12, 1); blob(x, 8, 10, 3.2, 3, '#a3a8af', { spec: 1 }); P(x, '#9aa0a8', 5, 13, 6, 12); P(x, '#b8bcc2', 6, 13, 2, 12); P(x, '#7a8088', 10, 13, 1, 12); P(x, '#9aa0a8', 3, 14, 2, 7); P(x, '#9aa0a8', 11, 9, 2, 8); P(x, '#d6d9de', 11, 5, 2, 4); P(x, '#ffe080', 11, 4, 2, 1); break;
      case 'cactus': S(16, 20); for (let X = 6; X < 11; X++) P(x, X < 8 ? '#56b862' : X < 10 ? '#3d9a4a' : '#2a7a38', X, 3, 1, 17); P(x, '#3d9a4a', 2, 8, 2, 5); P(x, '#56b862', 2, 8, 1, 5); P(x, '#3d9a4a', 2, 12, 4, 2); P(x, '#3d9a4a', 13, 6, 2, 5); P(x, '#3d9a4a', 11, 10, 4, 2); for (let k = 0; k < 6; k++) P(x, '#e8f0c0', 6 + (k % 3) * 2, 5 + k * 2); P(x, '#ff8ab0', 7, 2, 3, 1); P(x, '#ffd0e0', 8, 1); break;
      case 'portal': { S(16, 24); doOutline = false; P(x, '#4a4458', 1, 4, 3, 20); P(x, '#4a4458', 12, 4, 3, 20); P(x, '#6a6478', 1, 4, 1, 20); disc(x, '#4a4458', 8, 6, 7, 5); const cols = ['#5a2ce0', '#9a5bff', '#ff7af0', '#5ad1ff']; for (let r = 5; r > 0; r--) disc(x, cols[(r + f) % 4], 8, 13, r, r * 1.6); P(x, '#ffffff', 7 + (f % 2), 12, 2, 2); outline(c); break; }
      case 'grave': S(16, 16); blob(x, 8, 5, 4, 3, '#868c95'); P(x, '#868c95', 4, 5, 8, 9); P(x, '#a3a8af', 5, 4, 2, 9); P(x, '#5e636b', 11, 5, 1, 9); P(x, '#4e535b', 7, 6, 2, 6); P(x, '#4e535b', 5, 8, 6, 2); P(x, '#4f7a3a', 2, 14, 12, 2); P(x, '#6aa04a', 3, 14, 3, 1); break;
      case 'crystal': { S(16, 20); const g = f ? 0.15 : 0; for (const [cx, w, hh, col] of [[5, 3, 10, '#46c6e6'], [9, 4, 15, '#5ae0ff'], [12, 3, 8, '#3aa8d0']]) { const x0 = cx - Math.floor(w / 2); P(x, shade(col, g), x0, 20 - hh, w, hh); P(x, shade(col, -0.25), x0 + w - 1, 20 - hh, 1, hh); P(x, '#e8fdff', x0, 20 - hh, 1, hh - 1); P(x, shade(col, g + 0.1), x0 + 1, 19 - hh, Math.max(1, w - 2), 1); } break; }
      case 'lamp': S(16, 32); P(x, '#2a2d34', 7, 8, 2, 22); P(x, '#4a4e58', 7, 8, 1, 22); P(x, '#2a2d34', 4, 29, 8, 3); P(x, '#2a2d34', 4, 2, 8, 2); P(x, '#2a2d34', 5, 1, 6, 1); P(x, f ? '#ffe9a0' : '#ffdc7a', 5, 4, 6, 4); P(x, '#fff8d8', 6, 5, 2, 2); P(x, '#2a2d34', 4, 8, 8, 1); P(x, '#2a2d34', 7, 4, 2, 4); break;
      case 'door': S(16, 16); P(x, '#3a2414', 3, 1, 10, 15); wood(x, 4, 2, 4, 14, '#8a5a33', true, 31); wood(x, 8, 2, 4, 14, '#7a4f2a', true, 32); metal(x, 4, 4.5, 8, 1, '#4a4f57'); metal(x, 4, 11.5, 8, 1, '#4a4f57'); disc(x, '#e0b340', 10.3, 9.3, 0.6); Q(x, '#fff0a0', 10, 9); break;
      case 'bed': S(16, 16); wood(x, 1, 2, 14, 13, '#6b4426', false, 71); blob(x, 8, 4.8, 5.5, 1.9, '#f4f4f8', { light: 0.1 }); P(x, '#c23a4a', 2, 7, 12, 7); for (let k = 0; k < 4; k++) Q(x, '#a82a3a', 2, 8.5 + k * 1.5, 12, F); Q(x, '#e86a7a', 2, 7, 12, F); P(x, '#9a2a3a', 13, 8, 1, 6); P(x, '#e8c870', 2, 13, 12, 0.5); break;
      case 'table': S(16, 16); wood(x, 1, 5, 14, 2.5, '#b07a43', false, 41); wood(x, 1, 7.5, 14, 2.5, '#a5703c', false, 42); P(x, '#6b4426', 1, 10, 14, 1); wood(x, 2, 11, 2, 5, '#6b4426', true, 43); wood(x, 12, 11, 2, 5, '#6b4426', true, 44); disc(x, '#f4f4f8', 7, 6.8, 2, 1); disc(x, '#d8d8e0', 7, 7.1, 1.3, 0.6); Q(x, '#c83a3a', 6.5, 6.5, 1, 0.5); break;
      case 'stall': { S(20, 24); P(x, '#6b4426', 1, 8, 2, 16); P(x, '#6b4426', 17, 8, 2, 16); for (let i = 0; i < 5; i++) { P(x, i % 2 ? '#f2f2f2' : '#d83a4a', i * 4, 2, 4, 6); P(x, i % 2 ? '#d8d8e0' : '#a82a3a', i * 4, 7, 4, 1); P(x, i % 2 ? '#f2f2f2' : '#d83a4a', i * 4 + 1, 8, 2, 1); } P(x, '#8a5a33', 0, 16, 20, 4); P(x, '#b07a43', 0, 16, 20, 1); P(x, '#5a3a1c', 0, 20, 20, 1); P(x, '#ffd23a', 4, 14, 3, 2); P(x, '#d83a3a', 9, 14, 2, 2); P(x, '#5ad1ff', 13, 14, 2, 2); break; }
      case 'flag': { S(16, 24); P(x, '#5a5f66', 3, 2, 2, 22); P(x, '#a8adb4', 3, 2, 1, 22); P(x, '#ffd23a', 2, 0, 4, 2); for (let X = 0; X < 10; X++) { const wv = Math.round(Math.sin(X * 0.7 + f * 1.6) * 1.2); P(x, X % 4 < 2 ? '#c23a4a' : '#d84a5a', 5 + X, 3 + wv, 1, 7); P(x, '#ffd23a', 5 + X, 6 + wv); } break; }
      case 'board': S(16, 20); P(x, '#6b4426', 2, 8, 2, 12); P(x, '#6b4426', 12, 8, 2, 12); P(x, '#8a5a33', 0, 2, 16, 11); P(x, '#a8723f', 0, 2, 16, 1); P(x, '#5a3a1c', 0, 12, 16, 1); P(x, '#f0e2b8', 2, 4, 5, 6); P(x, '#f8f0d8', 8, 3, 6, 4); P(x, '#ffd0d0', 9, 8, 4, 3); P(x, '#8a6a3a', 3, 6, 3, 1); P(x, '#8a6a3a', 9, 5, 4, 1); P(x, '#d83a3a', 4, 4); P(x, '#d83a3a', 11, 3); break;
      case 'monument': { S(16, 32); P(x, '#5e636b', 1, 27, 14, 5); P(x, '#868c95', 1, 27, 14, 1); for (let y = 4; y < 27; y++) { const w = 4 + Math.floor((y - 4) / 8); for (let X = 8 - w; X < 8 + w; X++) P(x, X < 8 - w + 2 ? '#a3a8af' : X > 8 + w - 3 ? '#5e636b' : '#868c95', X, y); } P(x, '#868c95', 6, 2, 4, 2); P(x, '#a3a8af', 7, 1, 2, 1); const gl = f ? '#7af0ff' : '#4ac8ff'; for (let k = 0; k < 4; k++) P(x, gl, 7, 8 + k * 4, 2, 2); P(x, gl, 6, 9); P(x, gl, 9, 13); break; }
      case 'anvil': S(16, 14); P(x, '#3a3e46', 2, 3, 12, 4); P(x, '#5a606a', 2, 3, 12, 1); P(x, '#3a3e46', 0, 3, 3, 2); P(x, '#3a3e46', 5, 7, 6, 3); P(x, '#2a2d34', 3, 10, 10, 4); P(x, '#4a4f57', 3, 10, 10, 1); P(x, '#ff9a3a', 9, 2); break;
      case 'pot': { S(16, 16); for (let k = 0; k < 5; k++) blob(x, 3 + k * 2.5, 14.6, 1.3, 0.9, '#7c8189'); line(x, '#5a3a22', 4, 14, 12, 12, 1.5); const fl = [0, 1, 0, -1][f % 4]; disc(x, '#ff6a1a', 8, 13.2, 3.2, 1.4 + fl * 0.15); disc(x, '#ffc040', 8, 13.4, 1.8, 0.8);
        disc(x, '#2a2d34', 8, 9, 5.6, 4.2); disc(x, '#3e434c', 8, 8.6, 5.2, 3.6); disc(x, '#585e68', 6, 7.4, 2.2, 1.4); disc(x, '#1e2026', 8, 5.6, 5, 1.5); disc(x, '#c8802a', 8, 5.6, 4.2, 1.1); disc(x, '#e0a040', 7, 5.4, 1.6, 0.5); P(x, '#2a2d34', 2, 6, 1, 2); P(x, '#2a2d34', 13, 6, 1, 2);
        for (let k = 0; k < 3; k++) { const yy = 3.5 - ((f + k) % 4) * 0.9; Q(x, 'rgba(240,240,255,0.55)', 6 + k * 2 + ((f + k) % 2) * 0.5, yy, 1, 1); } break; }
      case 'furnace': { S(16, 18); bricks2(); const fl = f % 4; P(x, '#1a1010', 4, 10, 8, 6); disc(x, '#ff5a1a', 8, 14, 3.6, 2.4 + (fl % 2) * 0.3); disc(x, '#ffb030', 8, 14.6, 2.2, 1.4); disc(x, '#fff0a0', 8, 15, 1, 0.6); P(x, '#4a4f57', 3, 9, 10, 1); P(x, '#3a3e46', 6, 0, 4, 3); P(x, '#2a2d34', 6, 0, 4, 1); if (fl % 2) Q(x, 'rgba(200,200,210,0.6)', 7.5, -0.2 + 0.5, 1, 1); break; }
      case 'alchemy': { S(16, 16); wood(x, 0, 8, 16, 2.5, '#6a4a8a', false, 61); P(x, '#4a3266', 0, 10.5, 16, 0.5); P(x, '#4a3a2a', 1, 11, 2, 5); P(x, '#4a3a2a', 13, 11, 2, 5);
        const gl = f % 2 ? 0.12 : 0; disc(x, shade('#3ae07a', gl), 4, 6.2, 2, 1.8); P(x, '#d8f0ff', 3.5, 2.5, 1, 2.5); disc(x, '#bfefff', 4, 5.8, 0.6, 0.5); P(x, shade('#e05ad8', gl), 8, 4, 2.5, 4); P(x, '#d8f0ff', 8, 3, 2.5, 1); P(x, '#ffffff', 8.5, 4.5, 0.5, 2); disc(x, shade('#ffd45a', gl), 12.5, 6.5, 1.6, 1.4); P(x, '#d8f0ff', 12, 3.8, 1, 1.8); if (f % 2) { Q(x, '#bfffcf', 4, 2); Q(x, '#ffd0f8', 9, 1.8); } break; }
      case 'loom': { S(16, 16); wood(x, 1, 2, 1.5, 14, '#8a5a33', true, 71); wood(x, 13.5, 2, 1.5, 14, '#8a5a33', true, 72); wood(x, 1, 2, 14, 1.5, '#a5703c', false, 73); wood(x, 1, 13, 14, 1.5, '#7a4f2a', false, 74);
        for (let k = 0; k < 11; k++) P(x, k % 2 ? '#e8e0c8' : '#d8ccb0', 2.5 + k, 3.5, 0.5, 6); for (let r = 0; r < 4; r++) P(x, ['#c84a4a', '#4a7ac8', '#e0b340', '#4ab86a'][r], 2.5, 9.5 + r * 0.8, 11, 0.8); P(x, '#c8ccd8', 6, 8, 4, 0.5); break; }
      case 'workbench': S(16, 16); wood(x, 0, 5, 16, 2.5, '#b07a43', false, 51); wood(x, 0, 7.5, 16, 2.5, '#a5703c', false, 52); P(x, '#7a4f2a', 0, 9.5, 16, 0.5); P(x, '#6b4426', 1, 10, 2, 6); P(x, '#6b4426', 13, 10, 2, 6); P(x, '#8a909a', 2, 3, 5, 2); P(x, '#6b4426', 6, 3, 3, 1); line(x, '#5a3a1c', 10, 4, 14, 2); P(x, '#c8ccd8', 13, 1, 2, 2); break;
      case 'wwall': S(16, 24); for (let k = 0; k < 4; k++) { const X = k * 4; wood(x, X, 3, 4, 21, shade('#8a5a33', (hashi(k, 2) - 0.5) * 0.25), true, k + 60); disc(x, '#c89058', X + 2, 2.6, 1.6, 1); disc(x, '#e0b070', X + 1.6, 2.3, 0.6, 0.4); } metal(x, 0, 8, 16, 1, '#4a4f57'); metal(x, 0, 18, 16, 1, '#4a4f57'); break;
      case 'swall': { S(16, 24); P(x, '#3e424a', 0, 0, 16, 24); for (let r = 0; r < 6; r++) { const off = r % 2 ? 4 : 0; for (let bx = -off; bx < 16; bx += 8) { const col = shade('#8d929b', (hashi(bx + 9, r, 5) - 0.5) * 0.3); P(x, col, bx + 1, r * 4 + 1, 7, 3); P(x, shade(col, 0.22), bx + 1, r * 4 + 1, 7, 1); P(x, shade(col, -0.22), bx + 1, r * 4 + 3, 7, 1); } } P(x, '#a3a8af', 0, 0, 16, 1); break; }
      case 'crop1': S(16, 16); doOutline = false; for (let k = 0; k < 4; k++) { const X = 2 + k * 4; P(x, '#3a8a2e', X, 11, 1, 3); P(x, '#5ab84a', X - 1, 11); P(x, '#5ab84a', X + 1, 12); } break;
      case 'crop2': S(16, 16); doOutline = false; for (let k = 0; k < 4; k++) { const X = 2 + k * 4; P(x, '#3a8a2e', X, 6, 1, 8); P(x, '#5ab84a', X - 1, 8, 1, 2); P(x, '#5ab84a', X + 1, 10, 1, 2); P(x, '#8ad06a', X, 5, 1, 2); } break;
      case 'crop3': S(16, 18); for (let k = 0; k < 4; k++) { const X = 2 + k * 4; P(x, '#a89030', X, 8, 1, 10); P(x, '#e8c040', X - 1, 2, 3, 6); P(x, '#ffe080', X - 1, 2, 1, 5); P(x, '#c89a20', X + 1, 4, 1, 4); P(x, '#c8a030', X + 1, 12, 1, 2); } oc = '#3a2a10'; break;
      case 'rubble': S(16, 12); doOutline = true; blob(x, 5, 8, 4, 2.5, '#7a7f87'); blob(x, 11, 9, 3.5, 2.2, '#8a5a33'); blob(x, 8, 6, 2.5, 1.8, '#868c95'); break;
      default: S(16, 16); P(x, '#ff00ff', 4, 4, 8, 8);
    }
    if (doOutline && id !== 'portal') { lit(c, 0.18, 0.06); outline(c, oc); }
    return c;
  }
  const objCache = {};
  function obj(id, f = 0) { const fr = OBJ_FRAMES[id] || 1; f = ((f % fr) + fr) % fr; const k = id + ':' + f; return objCache[k] || (objCache[k] = (['house', 'house2', 'house3', 'inn'].includes(id) ? makeHouse(id, f) : null) || makeObj3(id, f) || makeObjDH(id, f) || DHpass(makeObj(id, f), { hard: 1, keepAlpha: id === 'portal' || id === 'campfire' })); }
  const TALL = { tree: 1, pine: 1, palm: 1, dead: 1, statue: 1, lamp: 1, monument: 1, wwall: 1, swall: 1, stall: 1, flag: 1, portal: 1 };

  // =============== 사람형 캐릭터 ===============
  // 32×32 실제 해상도로 새로 그린 캐릭터 (f()는 실제 픽셀 좌표)
  function drawHumanOld(L, dir, fr, ex = {}) {
    const [c, x] = kcv(16, 16); const f = (col, X, Y, W = 1, H = 1) => { x.fillStyle = col; x.fillRect(X / K, Y / K, W / K, H / K); };
    const side = dir === 1 || dir === 2;
    const skin = L.skin || '#f2c9a0', hair = L.hair || '#5a3a22', shirt = L.shirt || '#3b7dd8', pants = L.pants || '#2c2f4a', shoe = L.shoe || '#3a2418';
    const skD = shade(skin, -0.2), skDD = shade(skin, -0.38), hD = shade(hair, -0.32), hL = shade(hair, 0.32), sD = shade(shirt, -0.28), sDD = shade(shirt, -0.45), sL = shade(shirt, 0.25), pD = shade(pants, -0.32), pL = shade(pants, 0.2), shL = shade(shoe, 0.35);
    const eye = ex.eye || '#1e1428', iris = ex.iris || '#3a5ad8';
    const by = fr === 1 || fr === 2 ? 1 : 0, sw = fr === 1 ? 1 : fr === 2 ? -1 : 0, H0 = 2 + by, B = 17 + by;
    const head = (cx) => { blob(x, cx / K, (H0 + 8) / K, 8.2 / K, 7.6 / K, skin, { light: 0.14, dark: 0.22 }); };
    if (!side) {
      const lA = fr === 1 ? -2 : 0, lB = fr === 2 ? -2 : 0;
      f(pants, 11, 25, 4, 4 + lA); f(pD, 13, 25, 2, 4 + lA); f(pL, 11, 25, 1, 3 + lA); f(pants, 17, 25, 4, 4 + lB); f(pD, 19, 25, 2, 4 + lB); f(pL, 17, 25, 1, 3 + lB);
      f(shoe, 10, 29 + lA, 5, 2); f(shL, 10, 29 + lA, 2, 1); f(shade(shoe, -0.3), 10, 30 + lA, 5, 1); f(shoe, 17, 29 + lB, 5, 2); f(shL, 17, 29 + lB, 2, 1); f(shade(shoe, -0.3), 17, 30 + lB, 5, 1);
      f(shirt, 10, B, 12, 8); f(sD, 18, B, 4, 8); f(sDD, 21, B + 1, 1, 6); f(sL, 11, B + 1, 2, 5); f(sD, 10, B + 7, 12, 1); f(sD, 14, B + 4, 1, 2); f(sD, 17, B + 3, 1, 2);
      if (dir === 0) { f(skin, 14, B, 4, 1); f(skin, 15, B + 1, 2, 1); f(skD, 15, B + 2, 2, 1); }
      if (ex.apron) { f(ex.apron, 11, B + 2, 10, 6); f(shade(ex.apron, -0.25), 18, B + 2, 3, 6); f(shade(ex.apron, 0.2), 12, B + 2, 2, 1); }
      f(ex.belt || pD, 10, B + 6, 12, 1); if (ex.belt) f('#ffd23a', 15, B + 6, 2, 1);
      const la = Math.max(0, sw) * 1, ra = Math.max(0, -sw) * 1;
      f(shirt, 7, B + 1 + la, 3, 4); f(sL, 7, B + 1 + la, 1, 3); f(skin, 7, B + 5 + la, 3, 2); f(skD, 8, B + 6 + la, 2, 1);
      f(sD, 22, B + 1 + ra, 3, 4); f(sDD, 24, B + 2 + ra, 1, 3); f(skD, 22, B + 5 + ra, 3, 2); f(skDD, 23, B + 6 + ra, 2, 1);
      head(16); f(skD, 14, H0 + 15, 4, 1);
      if (dir === 0) {
        f(eye, 11, H0 + 9, 2, 3); f(iris, 11, H0 + 11, 2, 1); f('#ffffff', 11, H0 + 9, 1, 1);
        f(eye, 19, H0 + 9, 2, 3); f(iris, 19, H0 + 11, 2, 1); f('#ffffff', 19, H0 + 9, 1, 1);
        f(skDD, 15, H0 + 13, 2, 1); if (ex.blush) { f('#f59a9a', 9, H0 + 12, 2, 1); f('#f59a9a', 21, H0 + 12, 2, 1); }
        if (ex.beard) { f(ex.beard, 9, H0 + 12, 14, 4); f(ex.beard, 11, H0 + 16, 10, 2); f(ex.beard, 13, H0 + 18, 6, 1); f(shade(ex.beard, -0.2), 18, H0 + 13, 4, 4); f(skDD, 14, H0 + 13, 4, 1); }
        blob(x, 16 / K, (H0 + 4) / K, 8.8 / K, 5 / K, hair, { light: 0.3 });
        for (const [bx, bw, bh] of [[8, 4, 3], [12, 3, 2], [15, 4, 3], [19, 3, 2], [21, 3, 3]]) { f(hair, bx, H0 + 7, bw, bh); f(hD, bx + bw - 1, H0 + 7, 1, bh); }
        f(hair, 7, H0 + 5, 2, 7); f(hD, 23, H0 + 5, 2, 7); f(hL, 11, H0 + 1, 6, 1); f(hL, 10, H0 + 2, 2, 1); f(hL, 13, H0 + 3, 2, 1);
        if (L.style === 1) { f(hair, 6, H0 + 6, 3, 13); f(hD, 23, H0 + 6, 3, 13); f(hL, 6, H0 + 7, 1, 8); }
        if (L.style === 2) { f(hair, 9, H0 - 2, 2, 3); f(hair, 14, H0 - 3, 3, 4); f(hair, 19, H0 - 2, 2, 3); f(hL, 14, H0 - 3, 1, 2); }
        if (L.style === 3) { f(hair, 5, H0 + 7, 3, 4); f(ex.ribbon || '#d83a4a', 5, H0 + 7, 3, 1); }
      } else {
        blob(x, 16 / K, (H0 + 7) / K, 8.6 / K, 7.8 / K, hair, { light: 0.3 });
        f(hD, 12, H0 + 6, 1, 7); f(hD, 19, H0 + 5, 1, 8); f(hD, 15, H0 + 8, 1, 6); f(hL, 11, H0 + 2, 6, 1); f(hL, 13, H0 + 4, 1, 3);
        if (L.style === 1) { f(hair, 8, H0 + 13, 16, 6); f(hD, 19, H0 + 13, 5, 6); }
        if (L.style === 3) { f(hair, 14, H0 + 13, 4, 7); f(hD, 16, H0 + 13, 2, 7); f(ex.ribbon || '#d83a4a', 13, H0 + 13, 6, 2); }
        if (L.style === 2) { f(hair, 10, H0 - 1, 3, 2); f(hair, 19, H0 - 1, 3, 2); }
      }
    } else {
      const fA = fr === 1 ? 4 : fr === 2 ? -3 : 0, bA = -fA;
      f(pD, 13 + bA, 25, 4, 4); f(shade(shoe, -0.2), 13 + bA, 29, 6, 2);
      f(pants, 14 + fA, 25, 4, 4); f(pL, 14 + fA, 25, 1, 3); f(shoe, 14 + fA, 29, 6, 2); f(shL, 17 + fA, 29, 2, 1);
      f(shirt, 11, B, 10, 8); f(sD, 11, B, 3, 8); f(sL, 17, B + 1, 2, 4); f(sD, 11, B + 7, 10, 1);
      if (ex.apron) { f(ex.apron, 17, B + 2, 4, 6); } f(ex.belt || pD, 11, B + 6, 10, 1);
      head(16.5);
      f(eye, 20, H0 + 9, 2, 3); f('#ffffff', 20, H0 + 9, 1, 1); f(iris, 20, H0 + 11, 2, 1); f(skin, 24, H0 + 10, 1, 3); f(skD, 24, H0 + 12, 1, 1); f(skDD, 21, H0 + 13, 2, 1); f(skD, 13, H0 + 9, 2, 3); f(skDD, 14, H0 + 10, 1, 1);
      if (ex.beard) { f(ex.beard, 16, H0 + 12, 8, 4); f(ex.beard, 18, H0 + 16, 5, 2); }
      blob(x, 15.5 / K, (H0 + 4) / K, 8.6 / K, 4.8 / K, hair, { light: 0.3 });
      f(hair, 8, H0 + 4, 7, 8); f(hD, 8, H0 + 8, 3, 4); f(hair, 18, H0 + 6, 6, 2); f(hair, 21, H0 + 8, 2, 1); f(hL, 12, H0 + 1, 6, 1); f(hL, 10, H0 + 3, 2, 2);
      if (L.style === 1) { f(hair, 6, H0 + 5, 4, 14); f(hD, 6, H0 + 10, 2, 9); }
      if (L.style === 2) { f(hair, 11, H0 - 2, 2, 3); f(hair, 16, H0 - 3, 3, 4); }
      if (L.style === 3) { f(hair, 3, H0 + 7, 5, 4); f(hD, 3, H0 + 9, 3, 2); f(ex.ribbon || '#d83a4a', 7, H0 + 7, 2, 3); }
      f(sD, 14 + sw * 2, B + 1, 3, 5); f(shirt, 14 + sw * 2, B + 1, 2, 4); f(skin, 14 + sw * 2, B + 6, 3, 2); f(skD, 15 + sw * 2, B + 7, 2, 1);
    }
    if (ex.hat) { const h = ex.hat; f(h, 5, H0 + 3, 22, 2); f(shade(h, -0.3), 5, H0 + 4, 22, 1); f(h, 9, H0 - 3, 14, 7); f(shade(h, 0.25), 10, H0 - 3, 5, 1); f(shade(h, -0.25), 19, H0 - 2, 4, 5); f(shade(h, -0.45), 9, H0 + 2, 14, 1); }
    if (ex.wizard) { const h = ex.wizard; f(h, 4, H0 + 3, 24, 2); f(shade(h, -0.35), 4, H0 + 4, 24, 1); for (let i = 0; i < 10; i++) { const w = 14 - i * 1.3; f(i % 3 === 0 ? shade(h, 0.15) : h, 16 - w / 2 + i * 0.4, H0 + 2 - i, Math.max(1, w), 1); } f(shade(h, -0.3), 18, H0 - 4, 3, 6); f('#ffe14a', 14, H0 - 1, 3, 2); f('#fff8b0', 15, H0 - 1, 1, 1); }
    if (ex.helmet) { const h = ex.helmet; blob(x, 16 / K, (H0 + 5) / K, 9 / K, 6.4 / K, h, { spec: 1, light: 0.35 }); f(h, 7, H0 + 5, 3, 7); f(shade(h, -0.3), 22, H0 + 5, 3, 7); if (!side && dir === 0) f(shade(h, -0.55), 9, H0 + 8, 14, 1); f(shade(h, 0.4), 15, H0 - 1, 2, 3); }
    if (ex.crown) { f('#ffd23a', 10, H0 - 1, 12, 3); f('#ffd23a', 10, H0 - 3, 2, 2); f('#ffd23a', 15, H0 - 4, 2, 3); f('#ffd23a', 20, H0 - 3, 2, 2); f('#fff080', 10, H0 - 1, 12, 1); f('#c89a1a', 10, H0 + 1, 12, 1); f('#ff5a7a', 15, H0, 2, 1); f('#5ad8ff', 11, H0, 1, 1); f('#5ad8ff', 20, H0, 1, 1); }
    if (ex.dress) { const d = ex.dress; f(d, 8, B + 5, 16, 6); f(shade(d, 0.22), 8, B + 5, 16, 1); f(shade(d, -0.25), 19, B + 6, 5, 5); for (let k = 0; k < 4; k++) f(shade(d, -0.15), 10 + k * 4, B + 7, 1, 4); }
    if (ex.horns) { f('#e8d8c0', 8, H0 - 2, 3, 4); f('#e8d8c0', 21, H0 - 2, 3, 4); f('#fff8e8', 8, H0 - 2, 1, 2); f('#c8b898', 10, H0, 1, 2); f('#e8d8c0', 7, H0 - 4, 2, 2); f('#e8d8c0', 23, H0 - 4, 2, 2); }
    if (ex.ears) { const sk = L.skin; f(sk, 3, H0 + 8, 5, 2); f(sk, 1, H0 + 7, 2, 1); f(shade(sk, -0.25), 4, H0 + 9, 3, 1); f(sk, 24, H0 + 8, 5, 2); f(sk, 29, H0 + 7, 2, 1); f(shade(sk, -0.25), 25, H0 + 9, 3, 1); }
    if (ex.ribs && !side) { for (let k = 0; k < 3; k++) f('#6a6658', 11, B + 1 + k * 2, 10, 1); f('#f0ece0', 15, B, 2, 6); f('#1a1a1a', 11, H0 + 9, 3, 3); f('#1a1a1a', 18, H0 + 9, 3, 3); f('#ff4a3a', 12, H0 + 10, 1, 1); f('#ff4a3a', 19, H0 + 10, 1, 1); }
    lit(c, 0.12, 0.03);
    if (dir === 1) return outline(flip(c));
    return outline(c);
  }
  function drawHuman(L, dir, fr, ex = {}) {
    const [c, x, p] = dhCanvas(N, N); const side = dir === 1 || dir === 2, back = dir === 3;
    const SK = P7(L.skin || '#f2c9a0'), HR = P7(L.hair || '#5a3a22'), SH = P7(L.shirt || '#3b7dd8'), PA = P7(L.pants || '#2c2f4a'), SO = P7(L.shoe || '#3a2418');
    const eye = ex.eye || '#1e1428', iris = ex.iris || '#3a5ad8';
    const by = fr === 1 || fr === 2 ? 1 : 0, sw = fr === 1 ? 1 : fr === 2 ? -1 : 0, hy = 10 + by, ty = 18 + by;
    const legs = () => { if (!side) { const lA = fr === 1 ? -2 : 0, lB = fr === 2 ? -2 : 0; TU(p, [[13, ty + 5], [13, 28 + lA]], [1.9, 1.7], PA, { v: -0.05 }); TU(p, [[19, ty + 5], [19, 28 + lB]], [1.9, 1.7], PA, { v: -0.12 }); E(p, 12.5, 29.6 + lA, 2.8, 1.6, SO, { gloss: 1 }); E(p, 19.5, 29.6 + lB, 2.8, 1.6, SO, { v: -0.08 }); }
      else { const fA = fr === 1 ? 3.5 : fr === 2 ? -3 : 0; TU(p, [[15, ty + 5], [15 - fA, 28.5]], [1.9, 1.6], PA, { v: -0.2 }); E(p, 16 - fA, 29.8, 2.8, 1.5, SO, { v: -0.2 }); TU(p, [[17, ty + 5], [17 + fA, 28.5]], [1.9, 1.6], PA); E(p, 18.5 + fA, 29.8, 3, 1.5, SO, { gloss: 1 }); } };
    const torso = () => { if (!side) { TU(p, [[16, ty], [16, ty + 6]], [5.2, 5.8], SH, { tex: 'cloth' }); if (dir === 0) { p(14, ty - 1, SK[3], 4, 1); p(15, ty, SK[2], 2, 1); } }
      else TU(p, [[16, ty], [16, ty + 6]], [4.2, 4.6], SH, { tex: 'cloth' });
      if (ex.apron && !back) PG(p, side ? [[17, ty + 1], [21, ty + 1], [21, ty + 7], [17, ty + 7]] : [[11, ty + 1.5], [21, ty + 1.5], [21.5, ty + 7], [10.5, ty + 7]], P7(ex.apron), { v: 0.6, grad: 0.3, tex: 'cloth' });
      if (ex.dress) PG(p, [[10.5, ty + 4], [21.5, ty + 4], [24.5, ty + 11], [7.5, ty + 11]], P7(ex.dress), { v: 0.66, grad: 0.4, tex: 'cloth' });
      const bl = ex.belt ? P7(ex.belt) : PA; p(side ? 12 : 10.5, ty + 5, bl[2], side ? 9 : 11, 1); if (ex.belt && !back && !side) p(15, ty + 5, '#ffd23a', 2, 1);
      if (ex.ribs && !side && !back) { for (let k = 0; k < 3; k++) p(12, ty + 1 + k * 1.6, '#6a6658', 8, 1); p(15, ty, '#f0ece0', 2, 5); } };
    const arm = (sx, hx, hyy, far) => { TU(p, [[sx, ty + 0.8], [hx, hyy - 1.5]], [1.6, 1.4], SH, { v: far ? -0.18 : 0, tex: 'cloth' }); E(p, hx, hyy, 1.6, 1.6, SK, { v: far ? -0.2 : 0 }); };
    const head = (cx) => { E(p, cx, hy, 8, 7.4, SK, { v: 0.04 }); if (!back) { const cheek = SK[2]; p(cx - 3, hy + 6, cheek, 6, 1); } };
    const earsX = (cx) => { if (!ex.ears) return; TU(p, [[cx - 7, hy], [cx - 12, hy - 2]], [1.6, 0.4], SK, { v: -0.05 }); TU(p, [[cx + 7, hy], [cx + 12, hy - 2]], [1.6, 0.4], SK); };
    const hairFront = (cx) => { const st = L.style | 0;
      if (st === 1) { TU(p, [[cx - 7, hy - 2], [cx - 8, hy + 8], [cx - 7, hy + 13]], [2, 2.2, 1.6], HR, { v: -0.06 }); TU(p, [[cx + 7, hy - 2], [cx + 8, hy + 8], [cx + 7, hy + 13]], [2, 2.2, 1.6], HR, { v: -0.2 }); }
      E(p, cx, hy - 5, 8.8, 4.6, HR, { gloss: 1 });
      for (const [bx, len] of [[-6, 3.6], [-3, 2.4], [0, 3], [3, 2.4], [6, 3.6]]) TU(p, [[cx + bx * 0.9, hy - 5], [cx + bx * 1.05, hy - 5 + len]], [1.9, 0.6], HR);
      TU(p, [[cx - 7.6, hy - 4], [cx - 8, hy + 3]], [1.5, 1], HR, { v: -0.05 }); TU(p, [[cx + 7.6, hy - 4], [cx + 8, hy + 3]], [1.5, 1], HR, { v: -0.2 });
      if (st === 2) for (const sx of [-4, 0, 4]) TU(p, [[cx + sx, hy - 6], [cx + sx * 1.3, hy - 11]], [1.8, 0.4], HR, { v: 0.1 });
      if (st === 3) { TU(p, [[cx - 8, hy - 1], [cx - 10.5, hy + 3], [cx - 10, hy + 8]], [1.8, 2, 1], HR, { v: -0.1 }); p(cx - 10, hy - 1, P7(ex.ribbon || '#d83a4a')[4], 3, 2); } };
    const hairBack = (cx) => { const st = L.style | 0; E(p, cx, hy - 0.5, 8.6, 8, HR, { gloss: 1 }); for (const bx of [-5, -1.5, 2, 5.5]) TU(p, [[cx + bx, hy - 3], [cx + bx * 1.08, hy + 6]], [0.5, 0.5], HR, { v: -0.25 });
      if (st === 1) TU(p, [[cx, hy + 4], [cx, hy + 12]], [7, 6], HR, { v: -0.05 }); if (st === 3) { TU(p, [[cx, hy + 5], [cx, hy + 12]], [2, 1.2], HR); p(cx - 2, hy + 5, P7(ex.ribbon || '#d83a4a')[4], 5, 2); } if (st === 2) for (const sx of [-4, 4]) TU(p, [[cx + sx, hy - 6], [cx + sx * 1.3, hy - 10]], [1.8, 0.4], HR); };
    const face = (cx) => { for (const ex2 of [-5, 3]) { p(cx + ex2, hy + 0, eye, 2, 3); p(cx + ex2, hy + 2, iris, 2, 1); p(cx + ex2, hy, '#ffffff', 1, 1); }
      p(cx - 1, hy + 4, SK[1], 2, 1); if (ex.blush) { p(cx - 7, hy + 3, '#f59a9a', 2, 1); p(cx + 5, hy + 3, '#f59a9a', 2, 1); }
      if (ex.beard) { const BD = P7(ex.beard); E(p, cx, hy + 5, 7, 4.5, BD, { tex: 'fur' }); TU(p, [[cx, hy + 7], [cx, hy + 11]], [4, 1.2], BD, { tex: 'fur' }); p(cx - 2, hy + 4, SK[1], 4, 1); } };
    const faceSide = (cx) => { p(cx + 4, hy, eye, 2, 3); p(cx + 4, hy, '#ffffff', 1, 1); p(cx + 4, hy + 2, iris, 2, 1); TU(p, [[cx + 6.5, hy + 1.5], [cx + 8.2, hy + 2.5]], [1, 0.7], SK); p(cx + 4, hy + 5, SK[1], 2, 1); E(p, cx - 2.5, hy + 1, 1.4, 2, SK, { v: -0.12 });
      if (ex.beard) { const BD = P7(ex.beard); E(p, cx + 3, hy + 5.5, 4.5, 3.6, BD, { tex: 'fur' }); TU(p, [[cx + 3, hy + 7], [cx + 4, hy + 11]], [3, 1], BD, { tex: 'fur' }); } };
    const hairSide = (cx) => { const st = L.style | 0; if (st === 1) TU(p, [[cx - 5, hy - 2], [cx - 6.5, hy + 6], [cx - 5, hy + 12]], [3, 3.4, 2], HR, { v: -0.1 });
      E(p, cx - 1.5, hy - 5, 8.2, 4.6, HR, { gloss: 1 }); TU(p, [[cx - 6.5, hy - 4], [cx - 7, hy + 4]], [3, 2.2], HR, { v: -0.08 }); for (const bx of [1, 4]) TU(p, [[cx + bx, hy - 6], [cx + bx + 1.5, hy - 2.2]], [1.6, 0.5], HR);
      if (st === 2) for (const sx of [-4, 0]) TU(p, [[cx + sx, hy - 6], [cx + sx - 1.5, hy - 11]], [1.8, 0.4], HR, { v: 0.1 });
      if (st === 3) { TU(p, [[cx - 7.5, hy - 1], [cx - 11, hy + 2], [cx - 11, hy + 7]], [1.8, 2, 1], HR, { v: -0.1 }); p(cx - 9, hy - 2, P7(ex.ribbon || '#d83a4a')[4], 2, 3); } };
    const headwear = (cx) => {
      if (ex.hat) { const Hh = P7(ex.hat); E(p, cx, hy - 3, 11, 2.4, Hh, { v: -0.05 }); PG(p, [[cx - 6, hy - 3], [cx - 5, hy - 11], [cx + 5, hy - 11], [cx + 6, hy - 3]], Hh, { v: 0.66, grad: 0.35 }); p(cx - 6, hy - 5, Hh[1], 12, 1); }
      if (ex.wizard) { const W = P7(ex.wizard); E(p, cx, hy - 3, 12, 2.6, W, { v: -0.05 }); PG(p, [[cx - 7, hy - 3], [cx + 1, hy - 15], [cx + 6, hy - 13], [cx + 7, hy - 3]], W, { v: 0.62, grad: 0.4, tex: 'cloth' }); E(p, cx - 1, hy - 7, 1.8, 1.8, P7('#ffe14a'), { gloss: 1 }); }
      if (ex.helmet) { const Hm = P7(ex.helmet); E(p, cx, hy - 4, 9.2, 5.6, Hm, { gloss: 1 }); TU(p, [[cx - 8.5, hy - 3], [cx - 8.5, hy + 4]], [1.8, 1.6], Hm, { v: -0.05 }); TU(p, [[cx + 8.5, hy - 3], [cx + 8.5, hy + 4]], [1.8, 1.6], Hm, { v: -0.2 }); if (dir === 0) p(cx - 7, hy - 1, Hm[1], 14, 1); TU(p, [[cx, hy - 8], [cx, hy - 4]], [0.7, 0.7], Hm, { v: 0.25 }); }
      if (ex.crown) { const G = P7('#ffd23a'); PG(p, [[cx - 6, hy - 3], [cx - 6, hy - 8], [cx - 3, hy - 5.5], [cx, hy - 10], [cx + 3, hy - 5.5], [cx + 6, hy - 8], [cx + 6, hy - 3]], G, { v: 0.78, grad: 0.35 }); p(cx - 1, hy - 5, '#ff5a7a', 2, 2); p(cx - 5, hy - 4, '#5ad8ff'); p(cx + 4, hy - 4, '#5ad8ff'); }
      if (ex.horns) { const Hn = P7('#e8d8c0'); TU(p, [[cx - 5, hy - 5], [cx - 8, hy - 9], [cx - 7, hy - 12]], [1.6, 1.1, 0.4], Hn); TU(p, [[cx + 5, hy - 5], [cx + 8, hy - 9], [cx + 7, hy - 12]], [1.6, 1.1, 0.4], Hn, { v: -0.1 }); } };
    if (!side) {
      legs(); const la = Math.max(0, sw), ra = Math.max(0, -sw);
      if (back) { arm(10, 8.5, ty + 6 + la, 0); arm(22, 23.5, ty + 6 + ra, 1); torso(); earsX(16); hairBack(16); }
      else { torso(); arm(10.2, 8.5, ty + 6 + la, 0); arm(21.8, 23.5, ty + 6 + ra, 1); earsX(16); head(16); face(16); hairFront(16); }
      headwear(16);
    } else {
      legs(); arm(16, 16 - sw * 3, ty + 5.5, 1); torso(); head(16.5); faceSide(16.5); hairSide(16.5); if (ex.ears) TU(p, [[13, hy], [8, hy - 2]], [1.6, 0.4], SK, { v: -0.05 }); headwear(16.5); arm(16, 16 + sw * 3, ty + 5.5, 0);
    }
    if (ex.ribs && !side) { p(11, hy, '#1a1a1a', 3, 3); p(18, hy, '#1a1a1a', 3, 3); p(12, hy + 1, '#ff4a3a'); p(19, hy + 1, '#ff4a3a'); }
    const out = dir === 1 ? flip(c) : c; return OLc(out);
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
  function makeMonOld(id, fr) {
    let c, x; const S = (w, h) => { [c, x] = kcv(w, h); }; S(16, 16); const b = fr ? 1 : 0;
    switch (id) {
      case 'slime': { const sq = fr ? 0.7 : 0; blob(x, 8, 11.2 + sq * 0.5, 7 + sq, 4.8 - sq, '#3cbf58', { spec: 1, light: 0.3 }); disc(x, 'rgba(255,255,255,0.18)', 6, 12, 2, 1); disc(x, 'rgba(255,255,255,0.35)', 9.5, 13.5, 0.7); disc(x, 'rgba(255,255,255,0.25)', 5, 13.8, 0.5); disc(x, 'rgba(20,90,40,0.5)', 11, 12, 0.9); Q(x, 'rgba(220,255,230,0.6)', 3.5, 11 + b * 0.5, F, 1.5);
        P(x, '#1a2a1e', 6, 10 + b, 1, 2); P(x, '#1a2a1e', 10, 10 + b, 1, 2); P(x, '#ffffff', 6, 10 + b); P(x, '#ffffff', 10, 10 + b); P(x, '#1a5a2a', 8, 12 + b, 1, 1); break; }
      case 'bat': { blob(x, 8, 8.5, 3, 3, '#5a3a7a'); P(x, '#5a3a7a', 6, 4, 1, 2); P(x, '#5a3a7a', 10, 4, 1, 2); P(x, '#ff4a5a', 7, 7); P(x, '#ff4a5a', 9, 7); P(x, '#ffffff', 7, 10); P(x, '#ffffff', 9, 10);
        const wy = fr ? -4 : 3; for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) { const X = 8 + s * (3 + i), Y = 8 + Math.round(wy * i / 6); P(x, '#7a5a9a', X, Y, 1, 3 - (i > 3 ? 1 : 0)); P(x, '#4a2a6a', X, Y); } } break; }
      case 'wolf': { blob(x, 7, 8.5, 5, 3, '#7a7f8a', { light: 0.25 }); P(x, '#c8ccd4', 4, 10, 6, 1); for (let k = 0; k < 16; k++) Q(x, hashi(k, 9) < 0.5 ? '#9aa0aa' : '#5f646e', 3 + hashi(k, 7) * 8, 6.5 + hashi(k, 8) * 3, F, 1); blob(x, 12, 6, 2.8, 2.6, '#7a7f8a'); P(x, '#7a7f8a', 14, 6, 2, 2); P(x, '#c8ccd4', 14, 7, 2, 1); P(x, '#1a1a24', 15, 6); P(x, '#7a7f8a', 11, 2, 1, 2); P(x, '#5f646e', 13, 3, 1, 2); P(x, '#ffd23a', 12, 5); P(x, '#8a8f9a', 1, 6 - b, 2, 2); P(x, '#a8adb8', 0, 5 - b, 1, 1);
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
        for (let k = 0; k < 6; k++) P(x, k % 2 ? '#4a8a3a' : '#6aaa4a', 9 + k * 2, 9 + (k % 3)); line(x, '#4e4a44', 10, 14, 13, 19, F); line(x, '#4e4a44', 22, 13, 20, 18, F); line(x, '#9a958b', 10.5, 14, 13.5, 19, F); moss(x, 12, 9, 3, 7); moss(x, 20, 10, 2.5, 8); moss(x, 6, 20, 2, 9); break; }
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
    if (id !== 'ghost') lit(c, 0.16, 0.05); return outline(c);
  }
  // =====================================================================
  //  다크헬름 스타일 도구 (격자 양식 픽셀아트: 모든 점이 실제 픽셀 1칸, 반투명·흐림 없음)
  //  · 7단계 팔레트 — 그늘은 보랏빛(#170c26)으로, 빛은 따뜻하게(#fff6de)
  //  · 왼쪽 위에서 드는 빛 + 둥근 덩어리(E) + 굵기가 변하는 관절(TU)
  //  · 색이 있는 외곽선(OLc) + 털·돌·비늘·천·나무껍질 질감
  // =====================================================================
  const DHP = {}; const P7 = c => DHP[c] || (DHP[c] = (() => { const sh = mix(c, '#170c26', 0.8), hi = mix(c, '#fff6de', 0.74); return [sh, mix(c, sh, 0.64), mix(c, sh, 0.34), c, mix(c, hi, 0.3), mix(c, hi, 0.62), hi]; })());
  const tn = (L, v, X = 0, Y = 0) => L[clamp(Math.floor(v * 6 + 0.5 + (bay(X, Y) - 0.5) * 0.28), 0, 6)];
  const tex = (t, x, y) => t === 'fur' ? ((hashi(x * 3 + ((y * 1.7) | 0), y * 5, 3) * 7 | 0) - 3) * 0.024 : t === 'rock' ? ((hashi(x >> 1, y >> 1, 4) * 5 | 0) - 2) * 0.055 : t === 'scale' ? ((((x + ((y >> 1) & 1) * 2) & 3) === 0 && (y & 1)) ? -0.16 : 0) : t === 'cloth' ? ((x + ((y / 3) | 0)) % 5 === 0 ? -0.1 : 0) : t === 'bark' ? (Math.sin(x * 1.3 + Math.sin(y * 0.5) * 2) > 0.7 ? -0.18 : 0) : 0;
  function dhCanvas(w, h) { const [c, x] = cv(w, h); const p = (X, Y, col, W = 1, H = 1) => { x.fillStyle = col; x.fillRect(Math.round(X), Math.round(Y), W, H); }; return [c, x, p]; }
  // 빛을 받는 타원체
  function E(p, cx, cy, rx, ry, L, o = {}) { const k = o.k == null ? 1 : o.k;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d2 = dx * dx + dy * dy; if (d2 > 1) continue;
      let v = 0.5 + (-dx * 0.42 - dy * 0.62) * 0.6 * k + Math.sqrt(1 - d2) * 0.14 - 0.1 + tex(o.tex, x, y) + (o.v || 0); if (o.gloss && (dx + 0.4) ** 2 + (dy + 0.48) ** 2 < 0.04) v = 1;
      p(x, y, tn(o.L2 && dy > (o.by == null ? 0.35 : o.by) ? o.L2 : L, v, x, y)); } }
  // 빛을 받는 관 (굵기가 변하는 팔다리·꼬리·목)
  function TU(p, pts, ws, L, o = {}) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const wm = Math.max(...ws); for (const [a, b] of pts) { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); }
    const segs = []; let tot = 0; for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); segs.push(l); tot += l; }
    for (let y = Math.floor(y0 - wm - 1); y <= Math.ceil(y1 + wm + 1); y++) for (let x = Math.floor(x0 - wm - 1); x <= Math.ceil(x1 + wm + 1); x++) { const px = x + 0.5, py = y + 0.5; let best = 1e9, bt = 0, bx = 0, by = 0, acc = 0;
      for (let i = 0; i < segs.length; i++) { const [ax, ay] = pts[i], [qx, qy] = pts[i + 1]; const vx = qx - ax, vy = qy - ay, l2 = vx * vx + vy * vy || 1e-6; const t = clamp(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1); const cx = ax + vx * t, cy = ay + vy * t, d = Math.hypot(px - cx, py - cy); if (d < best) { best = d; bt = (acc + segs[i] * t) / (tot || 1); bx = px - cx; by = py - cy; } acc += segs[i]; }
      const fi = bt * (ws.length - 1), i0 = Math.floor(fi), w = ws[Math.min(i0, ws.length - 1)] + (ws[Math.min(i0 + 1, ws.length - 1)] - ws[Math.min(i0, ws.length - 1)]) * (fi - i0); if (best > w) continue;
      const nx = bx / w, ny = by / w, s2 = nx * nx + ny * ny; const v = 0.5 + (-nx * 0.42 - ny * 0.62) * 0.62 + (1 - s2) * 0.12 - 0.08 + tex(o.tex, x, y) + (o.v || 0); p(x, y, tn(o.L2 && ny > (o.by == null ? 0.4 : o.by) ? o.L2 : L, v, x, y)); } }
  // 다각형 채우기 (날개막 등) — 위쪽이 밝게
  function PG(p, pts, L, o = {}) { let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9; for (const [a, b] of pts) { y0 = Math.min(y0, b); y1 = Math.max(y1, b); x0 = Math.min(x0, a); x1 = Math.max(x1, a); }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) { let inside = false; const px = x + 0.5, py = y + 0.5; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside; }
      if (inside) p(x, y, tn(L, (o.v == null ? 0.42 : o.v) - (py - y0) / (y1 - y0 + 1) * (o.grad == null ? 0.3 : o.grad) + tex(o.tex, x, y), x, y)); } }
  const dhEye = (p, x, y, c, s = 1) => { x = Math.round(x); y = Math.round(y); const q = Math.max(1, Math.round(2 * s)); p(x - 1, y - 1, '#0e0812', q + 2, q + 2); p(x, y, c, q, q); if (q > 1) p(x + q - 1, y + q - 1, mix(c, '#0e0812', 0.5)); p(x, y, '#ffffff', 1, 1); };
  const joint = (a, b, l1, l2, bend) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(l1 + l2 - 0.01, Math.hypot(dx, dy) || 0.01), ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), h = Math.sqrt(Math.max(0, 1 - ca * ca)) * l1 * bend, m = ca * l1 / d; return [a[0] + dx * m - dy / d * h, a[1] + dy * m + dx / d * h]; };
  // 색 있는 외곽선 + 반투명 없애기 (격자 양식)
  function OLc(c, keepAlpha) { const x = c.getContext('2d'), w = c.width, h = c.height; const d = x.getImageData(0, 0, w, h), a = d.data;
    for (let i = 3; i < a.length; i += 4) a[i] = a[i] >= 110 ? (keepAlpha ? Math.max(170, Math.round(a[i] / 40) * 40) : 255) : 0;
    const o = new Uint8ClampedArray(a); const op = (X, Y) => X >= 0 && Y >= 0 && X < w && Y < h && a[(Y * w + X) * 4 + 3] > 0;
    for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const i = (y * w + X) * 4; if (a[i + 3]) continue; let src = -1, dk = 1e9;
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const xx = X + dx, yy = y + dy; if (!op(xx, yy)) continue; const j = (yy * w + xx) * 4; const l = a[j] + a[j + 1] + a[j + 2]; if (l < dk) { dk = l; src = j; } }
      if (src < 0) continue; o[i] = a[src] * 0.22 + 14 * 0.78; o[i + 1] = a[src + 1] * 0.22 + 8 * 0.78; o[i + 2] = a[src + 2] * 0.22 + 18 * 0.78; o[i + 3] = 255; }
    x.putImageData(new ImageData(o, w, h), 0, 0); return c; }
  // 기존 그림을 다크헬름 톤으로: 색조가 바뀌는 음영(그늘 보라·빛 따뜻) + 왼쪽 위 테두리 빛 + 7단계 계단
  function DHpass(c, o = {}) { const x = c.getContext('2d'), w = c.width, h = c.height; const d = x.getImageData(0, 0, w, h), a = d.data; if (o.hard) for (let i = 3; i < a.length; i += 4) a[i] = a[i] >= 110 ? (o.keepAlpha ? Math.max(150, Math.round(a[i] / 50) * 50) : 255) : 0; const S = [23, 12, 38], H = [255, 246, 222];
    const op = (X, Y) => X >= 0 && Y >= 0 && X < w && Y < h && a[(Y * w + X) * 4 + 3] > 0; const out = new Uint8ClampedArray(a);
    for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const i = (y * w + X) * 4; if (!a[i + 3]) continue; let r = a[i], g = a[i + 1], b = a[i + 2];
      const l = (r * 0.3 + g * 0.55 + b * 0.15) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      // 채도 살짝 올리기
      const avg = (r + g + b) / 3, sat = o.sat == null ? 0.12 : o.sat; r += (r - avg) * sat; g += (g - avg) * sat; b += (b - avg) * sat;
      if (l < 0.42) { const t = (0.42 - l) * 0.75; r += (S[0] - r) * t; g += (S[1] - g) * t; b += (S[2] - b) * t; }
      else if (l > 0.66 && mx - mn > 18) { const t = (l - 0.66) * 0.45; r += (H[0] - r) * t; g += (H[1] - g) * t; b += (H[2] - b) * t; }
      if (o.rim) { if (!op(X, y - 1) || !op(X - 1, y)) { r += (H[0] - r) * 0.22; g += (H[1] - g) * 0.22; b += (H[2] - b) * 0.22; } else if (!op(X, y + 1) || !op(X + 1, y)) { r += (S[0] - r) * 0.2; g += (S[1] - g) * 0.2; b += (S[2] - b) * 0.2; } }
      const q = o.q || 6; out[i] = Math.round(r / q) * q; out[i + 1] = Math.round(g / q) * q; out[i + 2] = Math.round(b / q) * q; }
    x.putImageData(new ImageData(out, w, h), 0, 0); return c; }

  // =============== 몬스터 (다크헬름 스타일로 새로 그림) ===============
  // =====================================================================
  //  조각(SCULPT) 엔진 — 타원 덩어리 대신 '형태'를 만든다
  //  · 모양 = 원/타원(회전·울퉁불퉁)·캡슐·다각형을 합치고 빼서 만든 하나의 실루엣
  //  · 빛 = 실루엣 가장자리까지의 거리로 만든 둥근 면(베벨) + 왼쪽 위 빛 + 전체 그라데이션
  //  · 부품끼리 겹치면 경계에 어두운 선(내부 외곽선) + 뒤 부품에 그림자
  // =====================================================================
  const RGBc = {}; const rgbOf = c => RGBc[c] || (RGBc[c] = hexrgb(c));
  const shp = {
    ell(cx, cy, rx, ry, o = {}) { const rot = o.rot || 0, cs = Math.cos(rot), sn = Math.sin(rot), jag = o.jag || 0, lob = o.lobes || 7, sd = o.seed || 1, R = Math.max(rx, ry) * (1 + jag);
      return { b: [cx - R - 1, cy - R - 1, cx + R + 1, cy + R + 1], f: (x, y) => { const dx = x - cx, dy = y - cy; const u = dx * cs + dy * sn, v = -dx * sn + dy * cs; let r = Math.sqrt((u / rx) ** 2 + (v / ry) ** 2); if (jag) { const a = Math.atan2(v / ry, u / rx); r /= 1 + jag * (0.55 * Math.sin(a * lob + sd) + 0.45 * (hashi(Math.floor((a + 4) * lob * 1.3), sd, 91) * 2 - 1)); } return r <= 1; } }; },
    cap(pts, ws, o = {}) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const wm = Math.max(...ws); for (const [a, b] of pts) { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); } const segs = []; let tot = 0; for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); segs.push(l); tot += l; } const jag = o.jag || 0, sd = o.seed || 3;
      return { b: [x0 - wm - 2, y0 - wm - 2, x1 + wm + 2, y1 + wm + 2], f: (px, py) => { let best = 1e9, bt = 0, acc = 0; for (let i = 0; i < segs.length; i++) { const [ax, ay] = pts[i], [qx, qy] = pts[i + 1]; const vx = qx - ax, vy = qy - ay, l2 = vx * vx + vy * vy || 1e-6; const t = clamp(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1); const d = Math.hypot(px - ax - vx * t, py - ay - vy * t); if (d < best) { best = d; bt = (acc + segs[i] * t) / (tot || 1); } acc += segs[i]; } const fi = bt * (ws.length - 1), i0 = Math.floor(fi), w0 = ws[Math.min(i0, ws.length - 1)], w1 = ws[Math.min(i0 + 1, ws.length - 1)]; let w = w0 + (w1 - w0) * (fi - i0); if (jag) w *= 1 + jag * (hashi(Math.floor(bt * 30), Math.floor(px + py) & 3, sd) - 0.5); return best <= w; } }; },
    poly(pts) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [a, b] of pts) { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); }
      return { b: [x0 - 1, y0 - 1, x1 + 1, y1 + 1], f: (px, py) => { let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) ins = !ins; } return ins; } }; },
    U(...s) { s = s.filter(Boolean); return { b: [Math.min(...s.map(q => q.b[0])), Math.min(...s.map(q => q.b[1])), Math.max(...s.map(q => q.b[2])), Math.max(...s.map(q => q.b[3]))], f: (x, y) => s.some(q => q.f(x, y)) }; },
    sub(a, b) { return { b: a.b, f: (x, y) => a.f(x, y) && !b.f(x, y) }; },
    and(a, b) { return { b: a.b, f: (x, y) => a.f(x, y) && b.f(x, y) }; },
    half(a, nx, ny, c) { return { b: a.b, f: (x, y) => a.f(x, y) && x * nx + y * ny <= c }; },
  };
  function Sculpt(w, h) {
    const W = w, H = h, A = new Uint8ClampedArray(W * H * 4), ID = new Int16Array(W * H); let pid = 0;
    const put = (x, y, c, id) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const [r, g, b] = rgbOf(c), i = (y * W + x) * 4; A[i] = r; A[i + 1] = g; A[i + 2] = b; A[i + 3] = 255; if (id != null) ID[y * W + x] = id; };
    const get = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : A[(y * W + x) * 4 + 3];
    const darken = (x, y, t, toward = [23, 12, 38]) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; if (!A[i + 3]) return; for (let k = 0; k < 3; k++) A[i + k] += (toward[k] - A[i + k]) * t; };
    const S = {
      W, H, put, get, darken,
      // 부품 하나 그리기
      part(sh, L, o = {}) {
        const id = ++pid; const x0 = Math.max(0, Math.floor(sh.b[0])), y0 = Math.max(0, Math.floor(sh.b[1])), x1 = Math.min(W - 1, Math.ceil(sh.b[2])), y1 = Math.min(H - 1, Math.ceil(sh.b[3]));
        const bw = x1 - x0 + 3, bh = y1 - y0 + 3; if (bw <= 2 || bh <= 2) return S; const M = new Uint8Array(bw * bh), Dd = new Float32Array(bw * bh);
        let cnt = 0, sx = 0, sy = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (sh.f(x + 0.5, y + 0.5)) { M[(y - y0 + 1) * bw + x - x0 + 1] = 1; cnt++; sx += x; sy += y; } if (!cnt) return S;
        const cx = sx / cnt, cy = sy / cnt; let rx = 1, ry = 1; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (M[(y - y0 + 1) * bw + x - x0 + 1]) { rx = Math.max(rx, Math.abs(x - cx)); ry = Math.max(ry, Math.abs(y - cy)); }
        // 거리장 (가장자리까지)
        for (let i = 0; i < M.length; i++) Dd[i] = M[i] ? 1e4 : 0;
        for (let y = 1; y < bh - 1; y++) for (let x = 1; x < bw - 1; x++) { const i = y * bw + x; if (!M[i]) continue; Dd[i] = Math.min(Dd[i], Dd[i - 1] + 1, Dd[i - bw] + 1, Dd[i - bw - 1] + 1.41, Dd[i - bw + 1] + 1.41); }
        for (let y = bh - 2; y > 0; y--) for (let x = bw - 2; x > 0; x--) { const i = y * bw + x; if (!M[i]) continue; Dd[i] = Math.min(Dd[i], Dd[i + 1] + 1, Dd[i + bw] + 1, Dd[i + bw + 1] + 1.41, Dd[i + bw - 1] + 1.41); }
        const R = o.R || Math.max(2, Math.min(rx, ry) * 0.75), k = o.k == null ? 1 : o.k, gk = o.g == null ? 0.32 : o.g;
        const old = new Uint8Array(bw * bh); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) old[(y - y0 + 1) * bw + x - x0 + 1] = get(x, y) ? 1 : 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = (y - y0 + 1) * bw + x - x0 + 1; if (!M[i]) continue;
          const d = Dd[i], gx = Dd[i + 1] - Dd[i - 1], gy = Dd[i + bw] - Dd[i - bw], gl = Math.hypot(gx, gy) || 1, nx = -gx / gl, ny = -gy / gl; const e = Math.max(0, 1 - d / R);
          let v = 0.5 + (-nx * 0.45 - ny * 0.65) * 0.62 * k * Math.sqrt(e) + (1 - e) * 0.1 + (-(x - cx) / rx * 0.4 - (y - cy) / ry * 0.6) * gk - 0.06 + (o.v || 0);
          if (o.tex) v += tex(o.tex, x, y); if (o.tf) v += o.tf(x, y, d) || 0;
          if (o.gloss) { const gxp = cx - rx * 0.38, gyp = cy - ry * 0.45; if (((x - gxp) / (rx * 0.28)) ** 2 + ((y - gyp) / (ry * 0.2)) ** 2 < 1) v = Math.max(v, 0.95); }
          let LL = L; if (o.L2 && o.L2f && o.L2f(x, y)) LL = o.L2;
          put(x, y, tn(LL, v, x, y), id); }
        // 부품 경계 처리: 뒤에 이미 그림이 있으면 경계선 + 뒤에 그림자
        if (o.line !== false) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = (y - y0 + 1) * bw + x - x0 + 1; if (!M[i]) continue;
          let edge = false, behind = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = i + dy * bw + dx; if (!M[j]) { edge = true; if (old[j]) behind = true; } }
          if (edge && behind) put(x, y, (o.lineCol || L)[o.lineStep == null ? 1 : o.lineStep]); }
        if (o.shadow !== false) for (let y = y0; y <= y1 + 2; y++) for (let x = x0; x <= x1 + 2; x++) { if (x >= W || y >= H) continue; const lx = x - x0 + 1, ly = y - y0 + 1; const inM = lx < bw && ly < bh && M[ly * bw + lx]; if (inM || !get(x, y) || ID[y * W + x] === id) continue;
          let near = false; for (const [dx, dy] of [[0, 1], [1, 1], [0, 2], [1, 2]]) { const qx = lx - dx, qy = ly - dy; if (qx >= 0 && qy >= 0 && qx < bw && qy < bh && M[qy * bw + qx]) { near = true; break; } } if (near) darken(x, y, o.shade == null ? 0.32 : o.shade); }
        S.last = { M, x0, y0, bw, bh, id }; return S; },
      // 평면(각진 면) — 정해진 방향을 향한 면
      facet(pts, L, nx, ny, o = {}) { const sh = shp.poly(pts); return S.part(sh, L, Object.assign({ k: 0.25, g: 0.12, v: (-nx * 0.45 - ny * 0.65) * 0.55, R: 2 }, o)); },
      px(x, y, c, w = 1, h = 1) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(Math.round(x) + i, Math.round(y) + j, c); return S; },
      line(pts, c, step = 0.5) { for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; const n = Math.ceil(Math.hypot(bx - ax, by - ay) / step); for (let k = 0; k <= n; k++) put(ax + (bx - ax) * k / n, ay + (by - ay) * k / n, c); } return S; },
      // 털 결: 짧은 선을 방향대로 흩뿌림 (해당 부품 위에만)
      strands(sh, dir, n, cols, len = 3, seed = 1) { const [bx0, by0, bx1, by1] = sh.b; for (let k = 0; k < n; k++) { const x = bx0 + hashi(k, seed, 31) * (bx1 - bx0), y = by0 + hashi(k, seed, 32) * (by1 - by0); if (!sh.f(x, y)) continue; const c = cols[k % cols.length]; for (let t = 0; t < len; t++) { const X = x + Math.cos(dir) * t, Y = y + Math.sin(dir) * t; if (sh.f(X, Y)) put(X, Y, c); } } return S; },
      eye(x, y, iris, o = {}) { const w = o.w || 2, h = o.h || 2; S.px(x - 1, y - 1, '#120a16', w + 2, h + 2); S.px(x, y, iris, w, h); if (o.pupil) S.px(x + w - 1, y, '#120a16', 1, h); S.px(x, y, '#ffffff'); if (o.brow) S.line([[x - 1, y - 2 + (o.brow > 0 ? 0 : 1)], [x + w, y - 2 + (o.brow > 0 ? 1 : 0)]], '#120a16'); return S; },
      // 테두리 빛(왼쪽 위 따뜻하게) + 그늘(오른쪽 아래 보랏빛) + 오목한 곳 그늘
      rim(k = 1) { const B = new Uint8ClampedArray(A); const op = (x, y) => x >= 0 && y >= 0 && x < W && y < H && B[(y * W + x) * 4 + 3] > 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (!B[i + 3]) continue; const up = !op(x, y - 1), lf = !op(x - 1, y), dn = !op(x, y + 1), rt = !op(x + 1, y);
          let t = 0, to = null; if ((up || lf) && !(dn || rt)) { t = 0.28 * k; to = [255, 244, 214]; } else if (dn || rt) { t = 0.22 * k; to = [23, 12, 38]; } else if (!op(x - 1, y - 1) && !up && !lf) { t = 0.12 * k; to = [255, 244, 214]; }
          if (to) for (let c = 0; c < 3; c++) A[i + c] = B[i + c] + (to[c] - B[i + c]) * t; } return S; },
      canvas(keepAlpha) { S.rim(); const [c, x] = cv(W, H); x.putImageData(new ImageData(A, W, H), 0, 0); return OLc(c, keepAlpha); },
    };
    return S;
  }
  function makeMon2(id, fr) {
    const ph = fr ? 1 : 0; const { ell, cap, poly, U, sub } = shp; let S;
    const C = (h) => P7(h);
    switch (id) {
      case 'slime': { S = Sculpt(32, 32); const sq = ph ? 1.4 : 0; const L = C('#3fc25c'), Ld = C('#1f8a3c');
        // 바닥 웅덩이
        S.part(ell(16, 29.5, 13 + sq, 2.2), C('#2a9a48'), { k: 0.3, v: -0.15, line: false, shadow: false });
        const body = U(ell(16, 21 + sq * 0.6, 12.6 + sq, 8.6 - sq * 0.6), ell(16, 13.5 + sq, 6.5 + sq * 0.4, 6.5 - sq * 0.3), ell(17.5, 8.5 + sq * 1.2, 2.4, 3, { rot: 0.4 }), ell(6, 26.5, 2.6, 3.2), ell(25.5, 27, 2.4, 2.8), ell(12, 28, 2, 2.2));
        S.part(body, L, { R: 6, gloss: 1, L2: Ld, L2f: (x, y) => y > 26 - sq, g: 0.4 });
        S.part(ell(21, 24 + sq * 0.5, 3.6, 2.8), C('#1f7a38'), { R: 2, v: -0.05, line: false, shadow: false }); S.px(20, 23 + sq * 0.5, L[5]); S.part(ell(9, 25.5, 1.8, 1.4), C('#1f7a38'), { line: false, shadow: false }); S.part(ell(24, 17, 1.2, 1.2), C('#5ae07a'), { line: false, shadow: false, v: 0.2 });
        S.line([[8, 19], [7, 22], [7.5, 25]], L[6]); S.line([[10, 15], [9, 16.5]], L[6]); S.px(25, 25, L[5], 2, 1);
        const ey = 18 + sq * 0.8; S.px(11, ey, '#0e1a12', 3, 4).px(18, ey, '#0e1a12', 3, 4).px(11, ey, '#ffffff').px(18, ey, '#ffffff').px(13, ey + 3, '#3a7a4a').px(20, ey + 3, '#3a7a4a');
        S.line([[14, ey + 5.5], [15.5, ey + 6.5], [17, ey + 5.5]], '#0e1a12'); S.px(9.5, ey + 4, '#ff8aa0', 2, 1).px(21.5, ey + 4, '#ff8aa0', 2, 1); break; }
      case 'wolf': { S = Sculpt(40, 32); const L = C('#7a808e'), Lb = C('#c4c8d4'), Ld = C('#555a68'), Ln = C('#2a2430'); const gy = 31, st = ph ? 1 : -1;
        const leg = (hx, hy, fx, far) => { const k1 = joint([hx, hy], [fx, gy - 2], 5.5, 6.5, 0.75); const Lx = far ? Ld : L; S.part(U(cap([[hx, hy], k1], [3, 2.2]), cap([k1, [fx, gy - 2]], [1.9, 1.5]), ell(fx + 1, gy - 1.2, 2.4, 1.5)), Lx, { R: 2, tex: 'fur', v: far ? -0.12 : 0 }); S.px(fx + 1, gy - 1, Lx[1]).px(fx + 2.5, gy - 1, Lx[1]); };
        leg(11, 19, 9 - st * 2, 1); leg(25, 19, 26 + st * 2, 1);
        const tail = U(cap([[8, 16], [4, 12], [2.5, 7 + ph], [4, 4 + ph]], [2.4, 2.8, 2.4, 1], { jag: 0.5 }), ell(3, 8 + ph, 2.8, 3.4, { jag: 0.3, lobes: 5 }));
        S.part(tail, L, { R: 2.5, tex: 'fur', L2: Lb, L2f: (x, y) => y < 6.5 + ph }); S.strands(tail, -1.9, 14, [L[2], L[5]], 3, 5);
        const body = U(ell(17, 18, 9.5, 5.6, { jag: 0.06, lobes: 9 }), ell(25, 16.5, 6.2, 6.4, { jag: 0.12, lobes: 8, seed: 3 }), ell(11, 17.5, 5.8, 5.2));
        S.part(body, L, { R: 4, tex: 'fur', L2: Lb, L2f: (x, y) => y > 20.5 - (x - 17) * 0.12 }); S.strands(body, 0.25, 40, [L[2], L[4], L[1]], 3, 7);
        // 목덜미 갈기
        const ruff = ell(27.5, 15, 5, 6.4, { jag: 0.32, lobes: 6, seed: 4, rot: -0.3 }); S.part(ruff, Lb, { R: 3, tex: 'fur', v: -0.05 }); S.strands(ruff, 1.9, 16, [Lb[2], Lb[5]], 3, 9);
        leg(13, 20, 14 + st * 2, 0); leg(26.5, 20.5, 29 - st * 2, 0);
        // 머리: 두개골 + 주둥이 + 턱
        const ears = U(poly([[27, 9], [27.5, 2], [31, 7.5]]), poly([[31.5, 8], [33.5, 2.5], [34.5, 9]])); S.part(ears, L, { R: 1.5, k: 0.6 }); S.px(28.3, 5, C('#d88aa0')[2], 1, 3).px(33, 5.5, C('#d88aa0')[2], 1, 2);
        const skull = ell(31, 11, 5.4, 4.6); const muz = cap([[33, 12.5], [38.5, 14]], [2.8, 2]); const head = U(skull, muz);
        S.part(head, L, { R: 3, tex: 'fur', L2: Lb, L2f: (x, y) => y > 13.6 });
        S.part(cap([[33, 15.5], [37.5, 16.3]], [1.3, 0.9]), Lb, { R: 1, v: -0.08 }); S.px(38, 13, '#140c18', 2, 2).px(38, 13, '#5a5060');
        S.px(35, 16, '#f4f0e0').px(37, 16.3, '#f4f0e0'); S.line([[33.5, 15], [37.5, 15.5]], Ln[1]);
        S.px(32.5, 9.5, '#120a16', 3, 2).px(33, 9.5, '#ffd23a', 2, 1).px(34, 9.5, '#120a16'); S.line([[31.5, 8.5], [35, 9]], Ld[1]); break; }
      case 'goblin': { S = Sculpt(32, 32); const L = C('#74b84a'), Lc = C('#8a5a2a'), Lp = C('#5a3a1e'), st = ph ? 1 : -1;
        // 다리 (뼈마디 무릎 + 큰 발)
        for (const [hx, fx, far] of [[13, 11 - st, 1], [18, 20 + st, 0]]) { const kx = (hx + fx) / 2 + (far ? -1 : 1); S.part(U(cap([[hx, 22], [kx, 26]], [1.6, 1.4]), cap([[kx, 26], [fx, 29.5]], [1.4, 1.2]), ell(kx, 26, 1.7, 1.5)), L, { R: 1.5, v: far ? -0.12 : 0 }); S.part(U(ell(fx + 0.5, 30, 3.2, 1.6), ell(fx + 3, 30.3, 1.2, 1)), L, { R: 1.4, v: far ? -0.12 : 0 }); S.px(fx + 2, 30.5, L[1]).px(fx + 3.6, 30.5, L[1]); }
        // 뒤팔
        S.part(U(cap([[11, 16], [8, 20], [7, 23]], [1.6, 1.3, 1.2]), ell(7, 24, 2, 1.8)), L, { R: 1.5, v: -0.15 });
        // 몸통 (구부정) + 넝마 튜닉
        const torso = U(ell(15.5, 18.5, 5.4, 4.6), ell(14, 22, 5.6, 2.8)); S.part(torso, Lc, { R: 3, tex: 'cloth' });
        S.part(poly([[10, 22], [21, 22], [20, 25.5], [18, 24], [16.5, 26], [15, 24.2], [13, 26], [11.5, 24]]), Lc, { R: 1.5, tex: 'cloth', v: -0.1 });
        S.line([[10, 21.2], [21, 21.2]], C('#c8a060')[2]); S.px(15, 21, '#e0c070'); S.line([[13, 15], [14, 19]], Lc[1]);
        // 앞팔 + 몽둥이
        const club = U(cap([[24, 19 - ph * 2], [29, 6 - ph * 3]], [1.3, 2.8]), ell(29.3, 6.5 - ph * 3, 3, 3.4)); S.part(club, C('#7a5432'), { R: 2, tex: 'bark' });
        for (const [nx, ny] of [[27, 7], [31.5, 5], [29, 3.2], [31, 9]]) S.px(nx, ny - ph * 3, '#c8ccd4');
        S.part(U(cap([[20, 16], [23, 19 - ph], [24.5, 18 - ph * 2]], [1.6, 1.4, 1.3]), ell(24.5, 18.5 - ph * 2, 2.1, 2)), L, { R: 1.6 });
        // 귀 (길고 처진, 찢어진 자국)
        const earL = sub(poly([[10, 10], [1, 7], [2.5, 9], [0.5, 10.5], [9, 13]]), ell(3, 9.3, 0.8, 0.8)); const earR = poly([[21, 10], [30, 6.5], [28.5, 9], [30.5, 10], [22, 13]]);
        S.part(earL, L, { R: 2 }); S.part(earR, L, { R: 2, v: -0.05 }); S.line([[8, 11], [3, 9]], C('#d88aa0')[2]); S.line([[23, 11], [28, 8.5]], C('#d88aa0')[2]);
        // 머리 (뾰족 정수리 + 이마 + 광대) + 큰 코 + 아래턱
        const head = U(ell(15.5, 10.5, 6.8, 6.2), poly([[11, 6], [15.5, 1.5], [19, 6]]), ell(15.5, 14.5, 5, 2.6)); S.part(head, L, { R: 3.5, gloss: 0 });
        S.line([[10.5, 7.5], [13.5, 8.2]], L[1]); S.line([[17.5, 8.2], [20.5, 7.5]], L[1]);
        S.eye(11.5, 9, '#ffde3a', { w: 2, h: 2, pupil: 1 }); S.eye(17.5, 9, '#ffde3a', { w: 2, h: 2, pupil: 1 });
        S.part(U(ell(16, 12.4, 2, 2.2), ell(17.5, 13.2, 1.5, 1.2)), L, { R: 1.5, v: 0.05 }); S.px(16.5, 14, L[1], 2, 1);
        S.line([[12, 15.5], [19.5, 15.5]], '#1a1410'); S.px(13, 14.5, '#f4f0e0', 1, 1).px(18, 14.5, '#f4f0e0', 1, 1); S.px(11.5, 15.5, L[2]); break; }
      case 'bat': { S = Sculpt(32, 32); const L = C('#5e3c86'), Lm = C('#8a5aa8'), Lb = C('#3a2456'); const wy = ph ? -6 : 3;
        for (const s of [-1, 1]) { const sh = [16 + s * 4, 15], el = [16 + s * 9, 11 + wy * 0.5], tip = [16 + s * 15.5, 9 + wy]; const f1 = [16 + s * 13.5, 19 + wy * 0.6], f2 = [16 + s * 9, 20 + wy * 0.35], f3 = [16 + s * 5.5, 20];
          let mem = poly([sh, el, tip, f1, f2, f3]); for (const [a, b] of [[tip, f1], [f1, f2], [f2, f3]]) mem = sub(mem, ell((a[0] + b[0]) / 2 + s * 0.3, (a[1] + b[1]) / 2 + 1.6, Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.42, 1.8));
          S.part(mem, Lm, { R: 2.5, k: 0.5, v: -0.04, g: 0.4 });
          S.part(U(cap([sh, el], [1.4, 1.1]), cap([el, tip], [1, 0.5]), cap([el, f1], [0.7, 0.4]), cap([el, f2], [0.7, 0.4])), Lb, { R: 1, v: 0.1, shadow: false }); S.px(el[0] - 0.5 + s, el[1] - 2, '#e8e0d0'); }
        S.part(U(cap([[14, 21], [13, 25]], [0.7, 0.5]), cap([[18, 21], [19, 25]], [0.7, 0.5])), Lb, { R: 1 });
        const body = ell(16, 17, 5.4, 5.8, { jag: 0.18, lobes: 9 }); S.part(body, L, { R: 3, tex: 'fur' }); S.strands(body, 1.6, 12, [L[2], L[4]], 2, 3); S.part(ell(16, 19.2, 3.2, 3), C('#9a78b4'), { R: 2, tex: 'fur' });
        S.part(U(poly([[11.5, 14], [10, 4.5], [15, 11]]), poly([[20.5, 14], [22, 4.5], [17, 11]])), L, { R: 1.5 }); S.line([[11.6, 12], [11, 7]], C('#e07aa0')[2]); S.line([[20.4, 12], [21, 7]], C('#e07aa0')[2]);
        S.part(ell(16, 12.5, 4.8, 4.2, { jag: 0.1 }), L, { R: 2.5, tex: 'fur' }); S.part(poly([[15, 13], [17, 13], [16, 15.2]]), C('#d88aa0'), { R: 1 });
        S.eye(12.6, 11, '#ff3a4a', { w: 2, h: 2 }); S.eye(17.4, 11, '#ff3a4a', { w: 2, h: 2 }); S.px(14.5, 15.5, '#f4f0e0', 1, 2).px(17, 15.5, '#f4f0e0', 1, 2); break; }
      case 'ghost': { S = Sculpt(32, 32); const L = C('#c8d4f4'); const a = ph ? 1 : -1;
        const tail = cap([[16, 18], [16 + a * 2, 24], [16 - a * 3, 28], [16 + a * 4, 31]], [8.5, 6.5, 3.5, 0.6]); const wisp = U(cap([[9, 22], [6 - a, 27], [7 + a, 30]], [2.6, 1.6, 0.4]), cap([[23, 22], [26 + a, 26], [25 - a, 29]], [2.6, 1.6, 0.4]));
        S.part(U(tail, wisp), L, { R: 3, v: -0.08, g: 0.5 });
        S.part(U(cap([[8, 17], [3, 19 + a], [2, 16 + a]], [2.2, 1.6, 1]), cap([[24, 17], [29, 15 - a], [30, 12 - a]], [2.2, 1.6, 1])), L, { R: 1.5, v: -0.03 });
        S.part(U(ell(16, 13, 9.6, 9.4), ell(16, 18, 8.6, 4)), L, { R: 6, gloss: 1 });
        S.part(ell(11.5, 12, 2.4, 3.2, { rot: 0.3 }), C('#1a1838'), { R: 2, line: false, shadow: false }); S.part(ell(20.5, 12, 2.4, 3.2, { rot: -0.3 }), C('#1a1838'), { R: 2, line: false, shadow: false });
        S.px(11, 12, '#7ad8ff', 2, 2).px(20, 12, '#7ad8ff', 2, 2).px(11, 12, '#ffffff').px(20, 12, '#ffffff');
        S.part(ell(16, 18.5, 2.2, 2.6 + ph * 0.6), C('#2a2848'), { R: 1.5, k: 0.2, v: -0.3, line: false, shadow: false }); S.px(8.5, 16, '#e8a0c0', 2, 1).px(21.5, 16, '#e8a0c0', 2, 1); break; }
      case 'golem': { S = Sculpt(64, 64); const L = C('#7d786d'), Ld = C('#5e5a52'), Lr = C('#8c867b'), r = ph ? -3 : 0; const glow = C(ph ? '#9af6ff' : '#4be0ff');
        const slab = (pts, LL, o = {}) => S.part(poly(pts), LL, Object.assign({ R: 3.5, tex: 'rock', k: 0.9 }, o));
        // 다리 돌덩이
        slab([[15, 44], [28, 43], [29, 58], [26, 62], [14, 62], [13, 52]], Ld); slab([[36, 43], [49, 44], [51, 52], [50, 62], [38, 62], [35, 58]], Ld);
        // 뒷팔
        slab([[6, 22], [16, 20], [17, 32], [12, 40 + r], [4, 38 + r], [3, 30]], Ld, { v: -0.08 }); slab([[2, 40 + r], [14, 38 + r], [16, 48 + r], [11, 53 + r], [2, 51 + r], [0, 46 + r]], Ld, { v: -0.1 });
        // 몸통: 큰 판 세 장
        slab([[14, 20], [32, 14], [50, 20], [52, 34], [46, 46], [18, 46], [12, 34]], L);
        slab([[19, 33], [32, 29], [45, 33], [42, 45], [22, 45]], Lr, { v: 0.04 });
        slab([[16, 18], [30, 13], [33, 22], [22, 26], [14, 25]], Lr, { v: 0.08 }); slab([[34, 13], [49, 18], [50, 25], [40, 25], [34, 21]], Lr, { v: 0.02 });
        // 앞팔 + 주먹
        slab([[48, 20], [58, 22], [61, 31], [57, 40 - r], [50, 38 - r], [47, 30]], L); slab([[50, 39 - r], [62, 38 - r], [64, 47 - r], [59, 53 - r], [50, 52 - r], [48, 45 - r]], L, { v: 0.04 });
        for (const [fx, fy] of [[53, 47], [57, 47], [61, 46]]) S.line([[fx, fy - r], [fx, fy + 3 - r]], L[1]);
        // 머리
        slab([[22, 6], [32, 2], [42, 6], [44, 16], [36, 21], [28, 21], [20, 16]], Lr, { v: 0.06 }); slab([[21, 7], [43, 7], [41, 10], [23, 10]], L, { v: -0.06, k: 0.4 });
        for (const ex of [26, 35]) { S.px(ex, 11, '#0e0812', 5, 4); S.px(ex + 1, 12, glow[4], 3, 2); S.px(ex + 1, 12, '#ffffff'); }
        S.line([[29, 17], [35, 17]], Ld[0]);
        // 룬 균열(빛남)
        for (const pts of [[[24, 24], [27, 30], [25, 36]], [[40, 23], [37, 29], [39, 35]], [[30, 36], [32, 40], [34, 36]], [[18, 50], [21, 56]], [[45, 50], [42, 57]]]) S.line(pts, glow[ph ? 6 : 5]);
        S.part(ell(32, 33, 2.6, 2.6), glow, { R: 2, gloss: 1, line: false });
        // 이끼 + 풀
        for (const [mx, my, mr] of [[20, 18, 4.5], [44, 19, 3.5], [8, 24, 2.8], [33, 4, 3.4], [54, 23, 2.6]]) { const m = ell(mx, my, mr, mr * 0.55, { jag: 0.35, lobes: 6, seed: mx }); S.part(m, C('#5aa04a'), { R: 1.5, tex: 'fur', line: false }); S.px(mx - 1, my - mr * 0.55 - 1, C('#7ac85a')[4], 1, 2).px(mx + 1.5, my - mr * 0.55 - 1.5, C('#7ac85a')[3], 1, 2); }
        // 어깨 수정
        for (const [cx, h2] of [[14, 9], [18, 6]]) { S.part(poly([[cx - 2, 21], [cx - 0.5, 21 - h2], [cx + 2, 21]]), C('#5ae0ff'), { R: 1.5, k: 0.7, v: 0.1 }); } break; }
      case 'mushroom': { S = Sculpt(32, 32); const hop = ph ? -1.5 : 0; const L = C('#d0402e'), Ls = C('#efe0c2');
        S.part(U(ell(11, 29.5, 3.4, 1.8), ell(21, 29.5, 3.4, 1.8)), C('#b8a888'), { R: 1.5, v: -0.08 });
        S.part(U(cap([[16, 18 + hop], [16, 28 + hop * 0.3]], [5.4, 6.6]), ell(16, 28 + hop * 0.3, 6.8, 2)), Ls, { R: 3, tex: 'cloth' });
        S.part(U(cap([[11, 21 + hop], [7, 24 + hop]], [1.4, 1.2]), ell(6.5, 24.5 + hop, 1.6, 1.5)), Ls, { R: 1, v: -0.08 }); S.part(U(cap([[21, 21 + hop], [25, 23 + hop * 2]], [1.4, 1.2]), ell(25.5, 23.5 + hop * 2, 1.6, 1.5)), Ls, { R: 1 });
        S.part(ell(16, 21.5 + hop, 7.5, 1.8), Ls, { R: 1.5, v: -0.05 }); for (let gx = 10; gx <= 22; gx += 2) S.px(gx, 21.5 + hop, Ls[2]);
        // 갓: 볼록 + 넓게 퍼진 가장자리 + 아랫면 주름
        const capS = U(ell(16, 12 + hop, 12, 9), poly([[3, 17 + hop], [29, 17 + hop], [27, 19.5 + hop], [5, 19.5 + hop]]));
        S.part(sub(capS, ell(16, 26 + hop, 13, 7)), L, { R: 5, gloss: 1, L2: C('#8a2a24'), L2f: (x, y) => y > 17.5 + hop });
        S.part(poly([[5, 19 + hop], [27, 19 + hop], [24, 20.5 + hop], [8, 20.5 + hop]]), C('#e8d0b0'), { R: 1, v: -0.12 }); for (let gx = 7; gx <= 25; gx += 2) S.px(gx, 19.5 + hop, C('#c8a888')[1]);
        for (const [sx, sy, sr] of [[9, 9, 2.3], [17, 6, 1.9], [23.5, 11, 2.2], [13.5, 14, 1.5], [20, 15, 1.2], [6, 14, 1.2]]) S.part(ell(sx, sy + hop, sr, sr * 0.8, { jag: 0.15, seed: sx }), C('#fbf4e4'), { R: 1.5, line: false, shadow: false });
        S.eye(12, 23 + hop, '#1a1018', { w: 2, h: 2 }); S.eye(18, 23 + hop, '#1a1018', { w: 2, h: 2 }); S.line([[14.5, 27 + hop], [16, 27.6 + hop], [17.5, 27 + hop]], '#1a1018'); S.px(10, 26 + hop, '#f59a9a', 2, 1).px(20, 26 + hop, '#f59a9a', 2, 1); break; }
      case 'snake': { S = Sculpt(36, 32); const L = C('#4ea84a'), Lb = C('#e8e09a'), Ld = C('#2e6a2a'), w = ph ? 1 : -1;
        const pts = []; for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push([2 + t * 24, 25.5 + Math.sin(t * 7.2 + w * 0.6) * 3.8 * (1 - t * 0.55) - (t > 0.75 ? (t - 0.75) * 16 : 0)]); } pts.push([28.5 + w * 0.5, 16]); pts.push([27.5, 11]);
        const ws = pts.map((q, i) => i === 0 ? 0.6 : Math.min(3.2, 1 + i * 0.45));
        const bodyS = cap(pts, ws); S.part(bodyS, L, { R: 2.4, tex: 'scale', L2: Lb, L2f: (x, y) => { let best = 1e9, by = 0; for (const q of pts) { const d = Math.abs(q[0] - x); if (d < best) { best = d; by = q[1]; } } return y > by + 1.2 && x < 25; } });
        for (let k = 1; k < 9; k += 1.5) { const q = pts[Math.round(k)]; S.part(poly([[q[0] - 1.3, q[1] - 0.6], [q[0], q[1] - 2.2], [q[0] + 1.3, q[1] - 0.6], [q[0], q[1] + 0.8]]), Ld, { R: 1, line: false, shadow: false }); }
        S.part(ell(2, 26.5 + Math.sin(w * 0.6) * 2.6, 1.2, 1), Ld, { R: 1, line: false });
        // 머리 (삼각형 독사)
        const head = U(poly([[23, 8], [29, 5], [35, 8], [34.5, 11.5], [29, 13.5], [23.5, 11.5]])); S.part(head, L, { R: 2.5, tex: 'scale', L2: Lb, L2f: (x, y) => y > 11.3 });
        S.px(30.5, 7, '#120a16', 3, 2).px(31.5, 7, '#ffd23a', 1, 2); S.line([[29, 6], [33, 6.6]], Ld[1]); S.px(34, 9, '#120a16');
        S.line([[35, 10.5], [36, 11.2]], '#e03a4a'); S.px(36, 12, '#e03a4a').px(36, 10, '#e03a4a'); break; }
      case 'skeleton': { S = Sculpt(32, 32); const L = C('#e6e0cc'), Ld = C('#b4ac96'), st = ph ? 1 : -1; const bone = (pts, ws, LL = L, o = {}) => S.part(U(cap(pts, ws), ...pts.map(q => ell(q[0], q[1], ws[0] + 0.5, ws[0] + 0.5))), LL, Object.assign({ R: 1.2 }, o));
        bone([[13, 21], [12 - st, 25.5]], [0.9], Ld); bone([[12 - st, 25.5], [12 - st * 2, 29.5]], [0.8], Ld); S.part(ell(11 - st * 2, 30.3, 2.2, 1), Ld, { R: 1 });
        S.part(U(ell(15.5, 20.5, 4.4, 1.8), ell(13, 21, 1.6, 1.8), ell(18, 21, 1.6, 1.8)), Ld, { R: 1.5 }); S.px(15, 20, '#3a3028', 1, 2);
        bone([[11, 14], [8.5, 18]], [0.9], Ld, { v: -0.1 }); bone([[8.5, 18], [7.5, 22]], [0.8], Ld, { v: -0.1 });
        // 등뼈 + 갈비
        for (let k = 0; k < 5; k++) S.part(ell(15.5, 13 + k * 1.5, 1.1, 0.8), Ld, { R: 1, line: false });
        for (let k = 0; k < 4; k++) { const yy = 13.5 + k * 1.7, ww = 4.8 - k * 0.5; S.part(cap([[15.5, yy], [15.5 - ww, yy + 1], [15.5 - ww + 0.6, yy + 1.9]], [0.6, 0.6, 0.5]), L, { R: 1, shadow: false }); S.part(cap([[15.5, yy], [15.5 + ww, yy + 1], [15.5 + ww - 0.6, yy + 1.9]], [0.6, 0.6, 0.5]), L, { R: 1, shadow: false }); }
        bone([[18, 21], [19 + st, 25.5]], [0.9]); bone([[19 + st, 25.5], [20 + st * 2, 29.5]], [0.8]); S.part(ell(21 + st * 2, 30.3, 2.2, 1), L, { R: 1 });
        // 녹슨 검
        S.part(U(cap([[24.5, 16 - ph * 2], [30, 3 - ph * 2]], [1.1, 0.7])), C('#a8a090'), { R: 1, tex: 'rock' }); S.px(27, 10 - ph * 2, C('#a8602a')[3]).px(28.5, 6.5 - ph * 2, C('#a8602a')[3]); S.part(cap([[22.5, 16.5 - ph * 2], [26.5, 15.5 - ph * 2]], [0.8, 0.8]), C('#6a5a48'), { R: 1 });
        bone([[20, 14], [23, 17 - ph]], [0.9]); bone([[23, 17 - ph], [24.5, 16 - ph * 2]], [0.8]);
        // 해골: 두개골 + 광대 + 떨어진 턱
        S.part(U(ell(15.5, 7.5, 6.4, 5.8), ell(12, 10.5, 2.4, 2), ell(19, 10.5, 2.4, 2)), L, { R: 3, gloss: 1 }); S.part(U(ell(15.5, 13.2, 4, 1.6)), L, { R: 1.2 });
        S.part(ell(12.6, 8.6, 1.9, 2.2), C('#120a14'), { R: 1, line: false, shadow: false }); S.part(ell(18.4, 8.6, 1.9, 2.2), C('#120a14'), { R: 1, line: false, shadow: false }); S.px(12.5, 9, '#ff3a3a').px(18.5, 9, '#ff3a3a');
        S.part(poly([[15, 10.6], [16, 10.6], [15.5, 12]]), C('#120a14'), { R: 1, line: false, shadow: false }); for (let k = 0; k < 4; k++) S.px(13.5 + k * 1.2, 12.4, k % 2 ? L[2] : '#3a3028'); S.line([[11, 4.5], [13, 6]], L[2]); break; }
      case 'imp': { S = Sculpt(32, 32); const L = C('#cc4a66'), Lw = C('#6a2a4a'), Lb = C('#3a1428'), w = ph ? -3 : 1;
        for (const s of [-1, 1]) { let mem = poly([[15.5 + s * 3, 14], [15.5 + s * 12, 6 + w], [15.5 + s * 11, 13 + w * 0.5], [15.5 + s * 8.5, 14 + w * 0.3], [15.5 + s * 6, 18]]); mem = sub(mem, ell(15.5 + s * 10.5, 15 + w * 0.4, 1.8, 2)); mem = sub(mem, ell(15.5 + s * 7.5, 17 + w * 0.2, 1.5, 2)); S.part(mem, Lw, { R: 2, k: 0.5 }); S.part(cap([[15.5 + s * 3, 14], [15.5 + s * 12, 6 + w]], [0.9, 0.4]), Lb, { R: 1 }); }
        S.part(cap([[19, 22], [25, 25], [27.5, 21], [29, 18]], [1.4, 1.1, 0.8, 0.5]), L, { R: 1 }); S.part(poly([[27.5, 16], [31.5, 17.5], [29, 20.5]]), Lb, { R: 1 });
        S.part(U(cap([[13.5, 22], [13, 26.5]], [1.8, 1.4]), ell(12.5, 28.5, 2.4, 1.4)), L, { R: 1.5, v: -0.1 }); S.part(U(cap([[17.5, 22], [18, 26.5]], [1.8, 1.4]), ell(18.5, 28.5, 2.4, 1.4)), L, { R: 1.5 }); S.px(11, 29.3, Lb[2], 4, 1).px(17, 29.3, Lb[2], 4, 1);
        S.part(U(ell(15.5, 19.5, 5, 4.6)), L, { R: 3, L2: C('#e8a0a0'), L2f: (x, y) => (x - 15.5) ** 2 / 9 + (y - 20.5) ** 2 / 9 < 1 });
        S.part(U(cap([[11, 17], [8, 20]], [1.4, 1.2]), ell(7.5, 20.5, 1.5, 1.4)), L, { R: 1, v: -0.1 });
        S.part(cap([[25, 27 - ph], [26, 4 - ph]], [0.8, 0.8]), C('#9a7a5a'), { R: 1, tex: 'bark' }); S.part(U(cap([[23.5, 5 - ph], [28.5, 5 - ph]], [0.7, 0.7]), cap([[23.5, 5 - ph], [23.5, 1 - ph]], [0.6, 0.3]), cap([[26, 5 - ph], [26, 0 - ph]], [0.6, 0.3]), cap([[28.5, 5 - ph], [28.5, 1 - ph]], [0.6, 0.3])), C('#ffd23a'), { R: 1 });
        S.part(U(cap([[20, 17], [24, 15 - ph]], [1.4, 1.2]), ell(25, 15 - ph, 1.6, 1.5)), L, { R: 1 });
        S.part(U(poly([[9, 9], [4, 7], [6, 10], [3.5, 11.5], [9.5, 12]]), poly([[22, 9], [27, 7], [25, 10], [27.5, 11.5], [21.5, 12]])), L, { R: 1.5 });
        S.part(ell(15.5, 10.5, 6.4, 5.8), L, { R: 3.5, gloss: 1 });
        S.part(U(cap([[11.5, 6], [9, 2.5], [10, 0.5]], [1.5, 1, 0.3]), cap([[19.5, 6], [22, 2.5], [21, 0.5]], [1.5, 1, 0.3])), C('#f0e0c8'), { R: 1 });
        S.eye(11.5, 9, '#ffde3a', { w: 2, h: 2, brow: 1 }); S.eye(17.5, 9, '#ffde3a', { w: 2, h: 2, brow: -1 });
        S.line([[12, 13.5], [13.5, 14.6], [17.5, 14.6], [19, 13.5]], '#2a0c18'); S.px(13.5, 14.6, '#f4f0e0').px(17, 14.6, '#f4f0e0'); break; }
      case 'dragon': { S = Sculpt(72, 52); const L = C('#c63c36'), Lb = C('#f2c27a'), Lw = C('#8a2a3a'), Ld = C('#8a2a2a'), Lh = C('#f0e0c8'), w = ph ? -8 : 0;
        // 뒤 날개
        const wing = (ox, oy, sc, LL, dark) => { const sh = [ox, oy], el = [ox - 12 * sc, oy - 13 * sc + w], tip = [ox - 28 * sc, oy - 18 * sc + w * 1.3]; const f1 = [ox - 26 * sc, oy - 4 * sc + w * 0.6], f2 = [ox - 18 * sc, oy - 1 * sc + w * 0.4], f3 = [ox - 9 * sc, oy + 4 * sc];
          let mem = poly([sh, el, tip, f1, f2, f3, [ox + 2, oy + 4]]); for (const [a, b] of [[tip, f1], [f1, f2], [f2, f3]]) mem = sub(mem, ell((a[0] + b[0]) / 2 + 1.5, (a[1] + b[1]) / 2 + 1.5, Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.45, 2.8 * sc));
          S.part(mem, LL, { R: 4, k: 0.5, v: dark ? -0.15 : 0 }); S.part(U(cap([sh, el], [2.2 * sc, 1.6 * sc]), cap([el, tip], [1.4 * sc, 0.6]), cap([el, f1], [1, 0.5]), cap([el, f2], [1, 0.5]), cap([el, f3], [1, 0.5])), C('#6a1a2a'), { R: 1.5, v: dark ? -0.1 : 0.05 }); S.px(el[0] - 1, el[1] - 3, Lh[4], 1, 2); };
        wing(40, 22, 0.8, Lw, 1);
        // 꼬리 (가시 + 끝 스페이드)
        const tail = cap([[24, 36], [14, 40], [6, 37], [3, 31 + ph]], [5, 4, 2.6, 1.2]); S.part(tail, L, { R: 3, tex: 'scale', L2: Lb, L2f: (x, y) => y > 38.5 - (24 - x) * 0.1 && x > 8 }); S.part(poly([[3, 31 + ph], [0, 26 + ph], [5, 27 + ph], [6, 31 + ph]]), Ld, { R: 1.5 });
        for (const [sx, sy] of [[17, 36], [11, 35.5], [6, 33]]) S.part(poly([[sx - 1.5, sy], [sx - 0.5, sy - 3.5], [sx + 1, sy]]), Lh, { R: 1 });
        const leg = (hx, fx, far) => { const k1 = joint([hx, 38], [fx, 49], 6, 7, -0.6); const LL = far ? Ld : L; S.part(U(ell(hx, 37, 5, 5.5), cap([[hx, 38], k1], [3.6, 2.8]), cap([k1, [fx, 48.5]], [2.6, 2.2]), ell(fx + 1, 49.5, 3.6, 1.8)), LL, { R: 2.5, tex: 'scale' }); for (const cx2 of [-1.5, 1, 3.5]) S.px(fx + cx2, 50.5, Lh[3], 1, 1); };
        leg(28, 27 + ph, 1); leg(44, 46 - ph, 1);
        // 몸통 + 배 비늘판
        const body = U(ell(35, 33, 15, 9.5), ell(44, 30, 8, 8)); S.part(body, L, { R: 6, tex: 'scale', L2: Lb, L2f: (x, y) => y > 36 - (x - 35) * 0.25 });
        for (let k = 0; k < 6; k++) S.line([[24 + k * 4.5, 38.5 - k * 0.9 + (k > 3 ? -1 : 0)], [26.5 + k * 4.5, 40.5 - k * 0.9]], Lb[2]);
        leg(30, 29 - ph, 0); leg(45, 45 + ph, 0);
        // 등 가시
        for (let k = 0; k < 7; k++) { const sx = 23 + k * 4.2, sy = 24 - Math.sin(k * 0.5) * 2.5; S.part(poly([[sx - 1.6, sy + 1], [sx, sy - 3.5], [sx + 1.6, sy + 1]]), Lh, { R: 1, line: false }); }
        // 목 (S자)
        const neck = cap([[47, 28], [53, 21], [55, 15], [58, 11]], [5.5, 4.4, 3.8, 3.4]); S.part(neck, L, { R: 3, tex: 'scale', L2: Lb, L2f: (x, y) => x > 54 - (y - 15) * 0.6 && y > 12 });
        // 머리: 두개골 + 주둥이 + 아래턱(벌림) + 뿔 + 볏
        S.part(U(poly([[55, 4], [58, 2], [60, 4]]), poly([[60, 4], [64, 1], [63, 6]])), Lh, { R: 1 });
        S.part(U(cap([[59, 6], [54, 1], [50, 0]], [2, 1.3, 0.4]), cap([[61, 6], [60, 0.5], [57.5, -1]], [1.6, 1, 0.3])), Lh, { R: 1.5 });
        const skull = U(ell(60, 9.5, 6.4, 5), cap([[63, 10], [71, 11.5]], [3.6, 2.6])); S.part(skull, L, { R: 3, tex: 'scale', gloss: 1 });
        S.part(cap([[61, 14], [70, 15 + ph]], [2.2, 1.4]), Ld, { R: 1.5, tex: 'scale' }); S.px(64, 13.5, Lh[5]).px(67, 14, Lh[5]).px(69.5, 13, Lh[5]);
        S.part(ell(68.5, 13.5 + ph * 0.5, 2.4, 1), C('#ffb03a'), { R: 1, line: false, shadow: false, v: 0.3 });
        S.px(69.5, 9.5, '#200c10', 2, 1); S.px(60.5, 7.5, '#120a16', 3, 2).px(61, 7.5, '#ffd23a', 2, 1).px(62, 7.5, '#120a16'); S.line([[59, 6.4], [63.5, 7]], Ld[0]);
        // 앞 날개
        wing(45, 21, 1, C('#a8303c'), 0); break; }
      default: return null;
    }
    monDetail(S, id, ph); return S.canvas(id === 'ghost');
  }
  function monDetail(S, id, ph) { const { ell, cap, poly, U, sub } = shp; const C = h => P7(h);
    switch (id) {
      case 'slime': { const sq = ph ? 1.4 : 0; S.part(ell(13.5, 25 + sq * 0.5, 2, 2), C('#d8a830'), { R: 1.5, v: -0.12, line: false, shadow: false }); S.px(13, 24.5 + sq * 0.5, '#f8e080');
        for (const [bx, by, r] of [[20, 13, 1.2], [8, 21, 1], [23, 20, 0.8], [17, 9, 0.7]]) { for (let a = 0; a < 6.28; a += 0.5) S.px(bx + Math.cos(a) * r, by + sq + Math.sin(a) * r, C('#3fc25c')[5]); S.px(bx - r * 0.5, by + sq - r * 0.5, '#ffffff'); }
        S.part(ell(28, 25 + sq * 0.4, 1.2, 2.2), C('#3fc25c'), { R: 1, line: false }); break; }
      case 'wolf': { S.line([[31, 7.6], [33.6, 11.6]], '#d06a7a'); S.line([[30.4, 8.4], [31.4, 8]], '#d06a7a');
        for (let k = 0; k < 4; k++) S.px(33.6 + k * 1.1, 15.8, k % 2 ? '#f4f0e0' : '#ffffff'); S.px(34, 16.6, '#ffffff'); S.px(36.2, 16.6, '#ffffff');
        for (const fx of [8, 12.5, 24.5, 28]) { S.px(fx, 30.6, '#e8e4d8'); S.px(fx + 1.4, 30.6, '#e8e4d8'); }
        S.part(ell(29.5, 5.6, 2.2, 1.4, { jag: 0.5, lobes: 4 }), C('#7a808e'), { R: 1, tex: 'fur', line: false }); break; }
      case 'goblin': { for (let a = 0; a < 6.28; a += 0.7) S.px(3.5 + Math.cos(a) * 1.2, 11.5 + Math.sin(a) * 1.2, '#ffd23a');
        S.part(ell(20, 22.6, 1.8, 1.6), C('#6a4426'), { R: 1, tex: 'bark' }); S.px(19.5, 21.6, '#e0c070');
        for (const yy of [17.2, 18.4]) S.line([[21.5, yy], [23, yy + 0.8]], '#e8e0c8'); S.part(ell(16.8, 11.2, 0.8, 0.8), C('#4a8a3a'), { R: 1, line: false, shadow: false });
        S.line([[12, 7], [14, 6.4]], '#2a3a1a'); break; }
      case 'skeleton': { const helm = sub(ell(15.5, 6.2, 7, 5.2), poly([[0, 7.2], [32, 7.2], [32, 32], [0, 32]])); S.part(helm, C('#7a8088'), { R: 2, gloss: 1, tex: 'rock' }); S.part(poly([[15, 0.5], [16, 0.5], [16.2, 2.5], [14.8, 2.5]]), C('#c8303a'), { R: 1 });
        for (const rx of [10, 13, 18, 21]) S.px(rx, 6.4, '#c8ccd4'); S.line([[12, 3], [13.6, 4.6]], C('#4a4f57')[1]);
        S.part(poly([[11, 14.5], [20, 14.5], [19, 17], [17, 16.2], [15, 18.5], [13, 16.6], [11.6, 17.5]]), C('#7a2a3a'), { R: 1.5, tex: 'cloth', v: -0.05 }); break; }
      case 'bat': { for (const ex of [11, 21]) S.part(ell(ex, 5.5, 1.2, 1, { jag: 0.4 }), C('#5e3c86'), { R: 1, tex: 'fur', line: false }); S.px(15.5, 17.5, '#9ad8ff'); break; }
      case 'ghost': { const a = ph ? 1 : -1; for (let k = 0; k < 5; k++) { const lx = 20 + k * 1.6 + a * k * 0.3, ly = 26 + k * 1.1; S.px(lx, ly, k % 2 ? '#5a5f6c' : '#8a909c'); S.px(lx + 0.8, ly, '#3a3e46'); } S.part(ell(28.5, 31, 1.6, 1), C('#5a5f6c'), { R: 1 });
        S.part(ell(16, 7, 2.6, 1.2), C('#ffffff'), { R: 1, line: false, shadow: false, v: 0.2 }); break; }
      case 'mushroom': { const hop = ph ? -1.5 : 0; S.part(U(cap([[16, 5 + hop], [16, 2 + hop]], [0.6, 0.4]), ell(15, 2.5 + hop, 1.6, 0.8, { rot: -0.4 }), ell(17.4, 2 + hop, 1.6, 0.8, { rot: 0.4 })), C('#4ab83a'), { R: 1 });
        for (const [mx, my] of [[24, 7], [7, 11]]) { S.part(cap([[mx, my + hop], [mx, my + 2 + hop]], [0.5, 0.5]), C('#efe2c8'), { R: 1 }); S.part(ell(mx, my + hop, 1.6, 1.1), C('#8a5a33'), { R: 1, gloss: 1 }); } break; }
      case 'snake': { for (let k = 0; k < 3; k++) S.part(ell(2.5 - k * 0.6, 25.5 - k * 1.6, 1.3, 0.9), C('#d8c08a'), { R: 1 }); break; }
      case 'imp': { const g2 = ph ? '#fff2a0' : '#ffb030'; for (const dx of [23.5, 26, 28.5]) S.px(dx, 0 - ph, g2); S.part(poly([[10.5, 21], [20.5, 21], [20.5, 22.6], [10.5, 22.6]]), C('#3a1428'), { R: 1 }); S.px(15, 21.4, '#ffd23a', 2, 1); break; }
      case 'dragon': { S.px(70, 13, '#ffe08a'); S.px(71, 12.5, '#ffb03a');
        S.part(ell(35, 37, 6, 2.6), C('#ffb03a'), { R: 2, k: 0.2, line: false, shadow: false, v: -0.2 }); break; }
      case 'golem': { for (const [rx, ry] of [[30, 26], [34, 26], [32, 22]]) S.px(rx, ry, '#9af6ff'); break; }
    } }

  function makeMon(id, fr) {
    { const m2 = makeMon2(id, fr); if (m2) return m2; }
    const B = (w, h) => dhCanvas(w * K, h * K); let c, x, p;
    const ph = fr ? 1 : 0;
    switch (id) {
      case 'slime': { [c, x, p] = B(16, 16); const sq = ph ? 1.6 : 0; const L = P7('#3fc25c'), Ld = P7('#23863f');
        E(p, 16, 22.5 + sq * 0.6, 13.2 + sq, 9.4 - sq, L, { gloss: 1, L2: Ld, by: 0.55 });
        E(p, 21, 25.5 + sq * 0.5, 3.2, 2.4, P7('#1f7a38'), { v: -0.1 }); E(p, 9, 26 + sq * 0.4, 1.6, 1.3, P7('#1f7a38'));
        p(7, 18 + sq * 0.6, L[6], 1, 3); p(8, 16 + sq * 0.6, L[6], 2, 1);
        const ey = 19 + sq * 0.7; for (const ex of [11, 19]) { p(ex, ey, '#0e1a12', 3, 4); p(ex, ey, '#ffffff', 1, 1); p(ex + 2, ey + 3, '#2a5a3a', 1, 1); }
        p(15, ey + 5, '#0e1a12', 3, 1); p(16, ey + 6, '#c84a5a', 1, 1); break; }
      case 'bat': { [c, x, p] = B(16, 16); const L = P7('#6a4590'), Lm = P7('#8a5aa8'), wy = ph ? -7 : 4;
        for (const s of [-1, 1]) { const sh = [16 + s * 4, 15], el = [16 + s * 9, 12 + wy * 0.5], tip = [16 + s * 15, 11 + wy];
          PG(p, [sh, el, tip, [16 + s * 12.5, 18 + wy * 0.6], [16 + s * 9.5, 17 + wy * 0.35], [16 + s * 7, 20 + wy * 0.2], [16 + s * 4.5, 19]], Lm, { v: 0.4, grad: 0.32 });
          TU(p, [sh, el, tip], [1.3, 1, 0.5], L, { v: 0.1 }); TU(p, [el, [16 + s * 12.5, 18 + wy * 0.6]], [0.7, 0.4], L, { v: -0.05 }); TU(p, [el, [16 + s * 7, 20 + wy * 0.2]], [0.7, 0.4], L, { v: -0.05 }); }
        E(p, 16, 17, 5.2, 5.6, L, { tex: 'fur', gloss: 0 }); E(p, 16, 19.5, 3.2, 2.8, P7('#a07ab8'), { v: 0.05 });
        TU(p, [[13, 13], [12, 7]], [1.8, 0.4], L); TU(p, [[19, 13], [20, 7]], [1.8, 0.4], L); p(12, 10, P7('#e07aa0')[3], 1, 2); p(20, 10, P7('#e07aa0')[3], 1, 2);
        dhEye(p, 13, 15, '#ff3a4a', 0.5); dhEye(p, 18, 15, '#ff3a4a', 0.5); p(14, 20, '#f4f0e0', 1, 2); p(17, 20, '#f4f0e0', 1, 2); break; }
      case 'wolf': { [c, x, p] = B(16, 16); const L = P7('#7c818e'), Lb = P7('#c8ccd6'), Ld = P7('#5a5f6c'); const gy = 30, sw = ph ? 1 : -1;
        const leg = (hx, hy, fx, far) => { const k = joint([hx, hy], [fx, gy - 1], 5, 6, 0.7); TU(p, [[hx, hy], k, [fx, gy - 1]], [2.4, 1.6, 1.3], far ? Ld : L, { v: far ? -0.12 : 0, tex: 'fur' }); p(fx - 1, gy - 1, (far ? Ld : L)[1], 3, 1); };
        leg(9, 19, 8 - sw * 2, 1); leg(21, 19, 21 + sw * 2, 1);
        TU(p, [[6, 16], [3, 12], [2, 8 + ph]], [2.6, 2.2, 1.2], L, { tex: 'fur' }); p(1, 7 + ph, Lb[5], 2, 2);
        E(p, 15, 17, 10, 5.6, L, { tex: 'fur', L2: Lb, by: 0.45 });
        leg(10, 20, 11 + sw * 2, 0); leg(21, 20, 23 - sw * 2, 0);
        TU(p, [[22, 15], [25, 11]], [4.2, 3.6], L, { tex: 'fur' });
        E(p, 26, 10.5, 4.8, 4.2, L, { tex: 'fur' }); TU(p, [[28, 11.5], [31, 13]], [2.4, 1.7], L, { L2: Lb, by: 0.2 }); p(30, 12, '#140c18', 2, 2);
        TU(p, [[24, 7.5], [23, 2.5]], [1.8, 0.4], L); TU(p, [[27.5, 7], [28, 2.5]], [1.7, 0.4], Ld); p(23, 5, P7('#d88aa0')[2], 1, 2);
        dhEye(p, 27, 9, '#ffd23a', 0.5); p(29, 15, '#f4f0e0', 1, 1); p(27, 15, '#f4f0e0', 1, 1); break; }
      case 'ghost': { [c, x, p] = B(16, 16); const L = P7('#c8d4f4'); const a = ph;
        for (let k = 0; k < 4; k++) TU(p, [[9 + k * 4.6, 20], [9 + k * 4.6 + (k % 2 ? 1 : -1) * (a ? 1.5 : -1.5), 26], [9 + k * 4.6 + (a ? 2 : -2), 30]], [3, 2.2, 0.6], L, { v: -0.06 });
        E(p, 16, 14, 10, 10.5, L, { gloss: 1 }); p(9, 10, '#1a1838', 4, 6); p(19, 10, '#1a1838', 4, 6); p(10, 11, '#7ad8ff', 2, 2); p(20, 11, '#7ad8ff', 2, 2); p(10, 11, '#ffffff'); p(20, 11, '#ffffff'); E(p, 16, 20, 2.2, 2.6 + a * 0.6, P7('#2a2848'), { k: 0.3, v: -0.3 }); break; }
      case 'golem': { [c, x, p] = B(32, 32); const L = P7('#7d786d'), Ld = P7('#5e5a52'), r = ph ? -3 : 0; const glow = ph ? '#9af6ff' : '#4be0ff';
        E(p, 22, 52, 7, 9, Ld, { tex: 'rock' }); E(p, 42, 52, 7, 9, Ld, { tex: 'rock' }); p(15, 60, Ld[1], 14, 2); p(35, 60, Ld[1], 14, 2);
        TU(p, [[12, 24], [8, 34 + r], [9, 42 + r]], [6.5, 5.5, 5], Ld, { tex: 'rock' }); E(p, 9, 46 + r, 7, 6, Ld, { tex: 'rock' });
        E(p, 32, 32, 18, 15, L, { tex: 'rock', L2: Ld, by: 0.6 });
        TU(p, [[52, 24], [56, 34 - r], [55, 42 - r]], [6.5, 5.5, 5], L, { tex: 'rock' }); E(p, 55, 46 - r, 7, 6, L, { tex: 'rock' });
        E(p, 32, 14, 10, 8, P7('#8c867b'), { tex: 'rock', gloss: 1 });
        for (const [ax, ay, bx, by] of [[22, 26, 27, 38], [42, 25, 38, 36], [30, 40, 34, 46]]) { TU(p, [[ax, ay], [bx, by]], [0.6, 0.6], P7(glow), { v: ph ? 0.2 : 0 }); }
        for (const ex of [26, 36]) { p(ex - 1, 12, '#0e0812', 5, 4); p(ex, 13, glow, 3, 2); p(ex, 13, '#ffffff', 1, 1); }
        for (const [mx, my, mr] of [[22, 20, 4], [40, 21, 3.5], [14, 30, 2.5], [33, 8, 3]]) E(p, mx, my, mr, mr * 0.6, P7('#5aa04a'), { tex: 'fur', v: 0.05 });
        E(p, 32, 30, 3, 3, P7(glow), { gloss: 1, v: 0.15 }); break; }
      case 'dragon': { [c, x, p] = B(32, 24); const L = P7('#c63c36'), Lb = P7('#f2c27a'), Lw = P7('#8a2a3a'), w = ph ? -9 : 0;
        const sh = [26, 20]; const el = [16, 8 + w], tip = [4, 2 + w * 1.3];
        PG(p, [sh, el, tip, [8, 14 + w * 0.6], [13, 15 + w * 0.4], [17, 21 + w * 0.2], [22, 22]], Lw, { v: 0.38, grad: 0.3 });
        TU(p, [sh, el, tip], [1.8, 1.3, 0.6], P7('#6a1a2a')); TU(p, [el, [8, 14 + w * 0.6]], [0.9, 0.5], P7('#6a1a2a')); TU(p, [el, [17, 21 + w * 0.2]], [0.9, 0.5], P7('#6a1a2a'));
        TU(p, [[22, 32], [12, 36], [4, 34 + ph], [1, 30 + ph]], [4.2, 3.4, 2.2, 0.8], L, { tex: 'scale', L2: Lb, by: 0.5 }); for (const [sx, sy] of [[12, 32], [7, 31.5]]) TU(p, [[sx, sy], [sx - 1, sy - 3]], [1.3, 0.3], P7('#f0e0c8'));
        const lg = (hx, fx, far) => { const k = joint([hx, 36], [fx, 45], 5, 6, -0.6); TU(p, [[hx, 36], k, [fx, 45]], [3.4, 2.6, 2.2], far ? P7('#8a2a2a') : L, { tex: 'scale' }); p(fx - 2, 45, '#f0e0c8', 1, 2); p(fx, 45, '#f0e0c8', 1, 2); p(fx + 2, 45, '#f0e0c8', 1, 2); };
        lg(26, 25 + ph, 1); lg(38, 39 - ph, 1);
        E(p, 31, 30, 14, 8.5, L, { tex: 'scale', L2: Lb, by: 0.38 });
        lg(24, 23 - ph, 0); lg(36, 37 + ph, 0);
        TU(p, [[40, 26], [46, 20], [49, 15]], [5, 4, 3.4], L, { tex: 'scale', L2: Lb, by: 0.35 });
        E(p, 52, 14, 6, 5, L, { tex: 'scale' }); TU(p, [[55, 15], [62, 17]], [3.4, 2.4], L, { L2: Lb, by: 0.15 }); p(60, 15, '#200c10', 2, 1);
        TU(p, [[50, 10], [46, 4], [43, 3]], [1.7, 1.1, 0.4], P7('#f0e0c8')); TU(p, [[54, 10], [53, 4]], [1.4, 0.4], P7('#f0e0c8'));
        dhEye(p, 54, 12, '#ffd23a', 0.6); p(58, 19, '#f4f0e0', 1, 2); p(61, 19, '#f4f0e0', 1, 1);
        for (let k = 0; k < 6; k++) TU(p, [[22 + k * 4, 22.5 - Math.sin(k * 0.7) * 0.5], [21 + k * 4, 19]], [1.2, 0.3], P7('#f0e0c8')); break; }
      case 'mushroom': { [c, x, p] = B(16, 16); const hop = ph ? -1.5 : 0; const L = P7('#d0402e'), Ls = P7('#efe0c2');
        E(p, 11, 29, 3, 1.6, P7('#b8a888'), { v: -0.1 }); E(p, 21, 29, 3, 1.6, P7('#b8a888'), { v: -0.1 });
        TU(p, [[16, 18 + hop], [16, 27 + hop * 0.3]], [6, 7], Ls, { tex: 'cloth' });
        E(p, 16, 13 + hop, 14, 9, L, { gloss: 1, L2: P7('#8a2a24'), by: 0.55 }); p(4, 19 + hop, P7('#efe0c2')[2], 24, 1);
        for (const [sx, sy, sr] of [[9, 9, 2.2], [17, 7, 1.7], [23, 11, 2], [13, 14, 1.3]]) E(p, sx, sy + hop, sr, sr * 0.8, P7('#fbf4e4'), { v: 0.1 });
        for (const ex of [12, 18]) { p(ex, 21 + hop, '#1a1018', 2, 3); p(ex, 21 + hop, '#ffffff'); } p(15, 25 + hop, '#1a1018', 2, 1); break; }
      case 'snake': { [c, x, p] = B(16, 16); const L = P7('#56b04a'), Lb = P7('#e8e09a'), w = ph ? 1.6 : -1.6;
        const pts = []; for (let k = 0; k <= 8; k++) pts.push([2 + k * 2.9, 25 + Math.sin(k * 0.95) * w * 1.6 - (k > 6 ? (k - 6) * 3 : 0)]);
        TU(p, pts, [1, 2.2, 3, 3.4, 3.4, 3.2, 3, 2.8, 2.6], L, { tex: 'scale', L2: Lb, by: 0.45 });
        for (let k = 1; k < 7; k += 2) { const [bx, by] = pts[k]; p(bx, by - 2, P7('#2e6a2a')[2], 2, 1); }
        E(p, 26, 15, 5, 3.8, L, { tex: 'scale', gloss: 1, L2: Lb, by: 0.5 }); dhEye(p, 27, 13, '#ffd23a', 0.5);
        p(31, 17, '#e03a4a', 1, 1); p(32 - 1, 18, '#e03a4a', 1, 1); break; }
      case 'goblin': { [c, x, p] = B(16, 16); const L = P7('#6cba4a'), Lc = P7('#8a5a2a'), Lp = P7('#5a3a1e'), st = ph ? 1 : -1;
        TU(p, [[13, 23], [12 - st, 27], [12 - st * 2, 30]], [2.2, 1.8, 1.6], Lp); TU(p, [[18, 23], [19 + st, 27], [20 + st * 2, 30]], [2.2, 1.8, 1.6], Lp); p(10 - st * 2, 30, P7('#3a2416')[2], 4, 2); p(18 + st * 2, 30, P7('#3a2416')[2], 4, 2);
        TU(p, [[11, 17], [8, 21], [7, 24]], [1.7, 1.4, 1.3], L, { v: -0.12 });
        E(p, 15.5, 20, 5.5, 5, Lc, { tex: 'cloth', L2: Lp, by: 0.5 }); p(10, 22, P7('#3a2416')[3], 11, 1); p(15, 22, '#e0b340', 1, 1);
        TU(p, [[20, 17], [24, 19 - ph * 2], [26, 15 - ph * 3]], [1.8, 1.5, 1.4], L); TU(p, [[25, 18 - ph * 3], [30, 7 - ph * 3]], [1.4, 2.6], P7('#7a5432'), { tex: 'bark' }); for (const [sx, sy] of [[29, 9], [28, 11.5]]) p(sx - ph * 0, sy - ph * 3, '#c8ccd4', 1, 1);
        TU(p, [[10, 10], [3, 7], [1, 5]], [2.2, 1.2, 0.3], L); TU(p, [[21, 10], [28, 8], [30, 6]], [2.2, 1.2, 0.3], L); p(4, 7, P7('#d88aa0')[2], 3, 1); p(25, 8, P7('#d88aa0')[2], 3, 1);
        E(p, 15.5, 11, 7, 6.5, L, { gloss: 1 }); E(p, 18.5, 13, 2.2, 1.7, P7('#5aa03c'), { v: 0.05 });
        dhEye(p, 12, 9, '#ffde3a', 0.6); dhEye(p, 18, 9, '#ffde3a', 0.6); p(12, 15, '#1a1410', 6, 1); p(13, 16, '#f4f0e0', 1, 1); p(16, 16, '#f4f0e0', 1, 1);
        p(10, 6, P7('#3a2a1a')[2], 11, 1); p(11, 5, P7('#3a2a1a')[3], 8, 1); break; }
      case 'skeleton': { [c, x, p] = B(16, 16); const L = P7('#e6e0cc'), Ld = P7('#b8b09a'), st = ph ? 1 : -1;
        TU(p, [[13, 21], [12 - st, 26], [12 - st * 2, 30]], [1.1, 1, 1], Ld); TU(p, [[18, 21], [19 + st, 26], [20 + st * 2, 30]], [1.1, 1, 1], L); E(p, 12 - st * 2, 30.5, 2, 1, Ld); E(p, 20 + st * 2, 30.5, 2, 1, L);
        E(p, 15.5, 21, 4, 1.6, Ld); TU(p, [[15.5, 13], [15.5, 21]], [0.9, 0.9], Ld);
        for (let k = 0; k < 4; k++) { const yy = 14 + k * 1.8, ww = 4.6 - k * 0.5; TU(p, [[15.5 - ww, yy + 0.6], [15.5, yy], [15.5 + ww, yy + 0.6]], [0.6, 0.6, 0.6], L); }
        TU(p, [[10, 14], [8, 18], [7, 22]], [1, 0.9, 0.9], Ld);
        TU(p, [[21, 14], [24, 17 - ph], [26, 15 - ph * 2]], [1, 0.9, 0.9], L); TU(p, [[26, 16 - ph * 2], [30, 4 - ph * 2]], [0.9, 0.9], P7('#a8b0bc')); p(25, 15 - ph * 2, P7('#7a5432')[3], 3, 1);
        E(p, 15.5, 8, 6.5, 6, L, { gloss: 1 }); TU(p, [[12, 12.5], [19, 12.5]], [1.6, 1.6], L, { v: -0.06 });
        p(11, 6, '#120a14', 3, 4); p(17, 6, '#120a14', 3, 4); p(12, 7, '#ff3a3a', 1, 1); p(18, 7, '#ff3a3a', 1, 1); p(15, 10, '#120a14', 1, 1); p(16, 10, '#120a14', 1, 1);
        for (let k = 0; k < 4; k++) p(13 + k * 1.5, 13, '#5a5040', 1, 1); break; }
      case 'imp': { [c, x, p] = B(16, 16); const L = P7('#cc4a66'), Lw = P7('#6a2a4a'), w = ph ? -3 : 1;
        for (const s of [-1, 1]) PG(p, [[15.5 + s * 3, 15], [15.5 + s * 11, 9 + w], [15.5 + s * 10, 16 + w * 0.5], [15.5 + s * 8, 14 + w * 0.3], [15.5 + s * 6, 18]], Lw, { v: 0.42 });
        TU(p, [[19, 22], [25, 25], [27, 20], [29, 19]], [1.3, 1.1, 0.8, 0.5], L); PG(p, [[28, 17], [31, 19], [28, 21]], P7('#3a1428'), { v: 0.4 });
        TU(p, [[13.5, 22], [13, 28]], [1.8, 1.4], L, { v: -0.08 }); TU(p, [[17.5, 22], [18, 28]], [1.8, 1.4], L); p(11, 28, P7('#3a1428')[3], 4, 2); p(16, 28, P7('#3a1428')[3], 4, 2);
        E(p, 15.5, 19.5, 5, 4.5, L, { L2: P7('#e8a0a0'), by: 0.3 });
        TU(p, [[11, 17], [8, 20]], [1.4, 1.2], L, { v: -0.1 }); TU(p, [[20, 17], [24, 15 - ph], [25, 13 - ph]], [1.4, 1.2, 1.1], L); TU(p, [[25, 21 - ph], [26, 4 - ph]], [0.7, 0.7], P7('#3a2a3a')); for (const dx of [-1.5, 0, 1.5]) TU(p, [[26 + dx, 6 - ph], [26 + dx * 1.2, 2 - ph]], [0.6, 0.3], P7('#ffd23a'));
        E(p, 15.5, 11, 6.5, 6, L, { gloss: 1 }); TU(p, [[11, 7], [9, 3], [10, 1]], [1.5, 1, 0.3], P7('#f0e0c8')); TU(p, [[20, 7], [22, 3], [21, 1]], [1.5, 1, 0.3], P7('#f0e0c8'));
        dhEye(p, 12, 10, '#ffde3a', 0.6); dhEye(p, 18, 10, '#ffde3a', 0.6); p(13, 14, '#2a0c18', 5, 1); p(13, 15, '#f4f0e0', 1, 1); p(17, 15, '#f4f0e0', 1, 1); break; }
      default: return makeMonOld(id, fr);
    }
    return OLc(c, id === 'ghost');
  }
  // 자연 오브젝트 (다크헬름 스타일로 새로 그림)
  const LEAF = P7('#3f9a44'), LEAF2 = P7('#2e7a3a'), BARK = P7('#6b4426');
  function makeObjDH(id, f) {
    const B = (w, h) => dhCanvas(w * K, h * K); let c, x, p; const sw = [0, 0.8, 0, -0.8][f % 4] || 0;
    const clump = (cx, cy, r, L, o = {}) => E(p, cx, cy, r, r * 0.86, L, Object.assign({ tex: 'fur' }, o));
    switch (id) {
      case 'tree': { [c, x, p] = B(32, 40);
        TU(p, [[25, 79], [29, 74]], [2.4, 1.2], BARK, { tex: 'bark' }); TU(p, [[39, 79], [35, 74]], [2.4, 1.2], BARK, { tex: 'bark', v: -0.1 });
        TU(p, [[32, 79], [32, 62], [31 + sw * 0.3, 46]], [5.4, 4.6, 4], BARK, { tex: 'bark' }); TU(p, [[32, 60], [42, 50]], [2, 1.2], BARK, { tex: 'bark' }); TU(p, [[31, 56], [22, 48]], [2, 1.2], BARK, { tex: 'bark' });
        for (const [cx, cy, r] of [[16, 34, 10], [48, 34, 10], [24, 20, 11], [42, 18, 10], [32, 40, 11]]) clump(cx + sw, cy, r, LEAF2, { v: -0.1 });
        for (const [cx, cy, r] of [[20, 28, 10], [44, 28, 10], [32, 14, 11], [30, 30, 12], [36, 22, 9]]) clump(cx + sw * 1.4, cy, r, LEAF);
        for (const [cx, cy] of [[22, 22], [38, 34], [28, 36], [44, 22], [17, 33]]) E(p, cx + sw * 1.4, cy, 1.6, 1.6, P7('#d8302e'), { gloss: 1 }); break; }
      case 'pine': { [c, x, p] = B(24, 40); const L = P7('#2c7a46');
        TU(p, [[24, 79], [24, 56]], [3.2, 2.8], BARK, { tex: 'bark' });
        for (const [ty, w, hh] of [[58, 22, 20], [45, 19, 18], [32, 15, 16], [19, 11, 14]]) { const cx = 24 + sw * (1 - ty / 60); PG(p, [[cx, ty - hh * 0.75], [cx + w, ty + hh * 0.45], [cx + w * 0.4, ty + hh * 0.38], [cx, ty + hh * 0.48], [cx - w * 0.4, ty + hh * 0.38], [cx - w, ty + hh * 0.45]], L, { v: 0.62, grad: 0.5, tex: 'fur' }); for (let k = -2; k <= 2; k++) p(cx + k * w * 0.3, ty + hh * 0.38 - Math.abs(k), L[1], 2, 1); }
        p(23 + sw, 8, P7('#4aa860')[5], 2, 2); break; }
      case 'palm': { [c, x, p] = B(32, 40); const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([32 + Math.sin(t * 2.2) * 6 - t * 4 + sw * t, 79 - t * 56]); }
        TU(p, pts, [3.6, 3.4, 3.2, 3, 2.8, 2.6, 2.4], P7('#9a6c3c'), { tex: 'bark' }); for (let i = 1; i < 12; i++) { const t = i / 12, q = pts[Math.floor(t * 6)]; p(q[0] - 2.5, q[1] + 3, P7('#6d4a26')[2], 5, 1); }
        const top = pts[6]; for (const [dx, dy, s] of [[-22, 8, 1], [22, 10, 1], [-16, -6, 0.8], [17, -5, 0.8], [-6, 14, 0.7], [4, -12, 0.7]]) { const mid = [top[0] + dx * 0.5, top[1] + dy * 0.2 - 6 * s + sw]; const end = [top[0] + dx + sw * 1.5, top[1] + dy + sw * 0.5]; TU(p, [top, mid, end], [2.6, 2.2, 0.6], dy > 8 ? LEAF2 : LEAF, { tex: 'fur' }); for (let k = 1; k < 5; k++) { const t = k / 5, ax = top[0] + (end[0] - top[0]) * t, ay = mid[1] + (end[1] - mid[1]) * t * t + (top[1] - mid[1]) * (1 - t) * 0.6; TU(p, [[ax, ay], [ax + Math.sign(dx) * 2, ay + 4]], [1, 0.3], LEAF2); } }
        for (const [dx, dy] of [[-2, 3], [2, 4], [0, 6]]) E(p, top[0] + dx, top[1] + dy, 2.2, 2.2, P7('#6a4a2a'), { gloss: 1 }); break; }
      case 'dead': { [c, x, p] = B(24, 36); const L = P7('#5a4a3e');
        TU(p, [[24, 71], [24, 40], [23, 22]], [4, 3.2, 2], L, { tex: 'bark' }); TU(p, [[24, 46], [14, 34], [8, 22], [6, 15]], [2.2, 1.6, 1, 0.4], L, { tex: 'bark' }); TU(p, [[25, 38], [36, 28], [40, 18]], [2, 1.4, 0.4], L, { tex: 'bark' }); TU(p, [[10, 30], [4, 26]], [1, 0.4], L); TU(p, [[36, 28], [44, 26]], [1, 0.4], L); TU(p, [[23, 26], [18, 12]], [1.4, 0.4], L); TU(p, [[17, 71], [22, 66]], [2, 1], L); TU(p, [[31, 71], [26, 66]], [2, 1], L); break; }
      case 'rock': { [c, x, p] = B(16, 15); const L = P7('#878d96'); E(p, 16, 18, 14, 11, L, { tex: 'rock', gloss: 1, L2: P7('#6e747d'), by: 0.5 }); E(p, 24, 22, 6, 4.6, P7('#7a8089'), { tex: 'rock' }); E(p, 9, 14, 5, 4, P7('#969ca5'), { tex: 'rock', gloss: 1 }); TU(p, [[14, 12], [17, 19], [15, 24]], [0.5, 0.5, 0.5], L, { v: -0.45 }); E(p, 20, 10, 3.6, 2, P7('#5aa04a'), { tex: 'fur' }); break; }
      case 'bush': { [c, x, p] = B(16, 14); for (const [cx, cy, r] of [[9, 17, 7], [23, 17, 7], [16, 12, 8]]) clump(cx + sw * 0.5, cy, r, LEAF2, { v: -0.08 }); for (const [cx, cy, r] of [[11, 14, 6.5], [21, 14, 6.5], [16, 9, 6]]) clump(cx + sw * 0.5, cy, r, LEAF); for (const [bx, by] of [[10, 13], [20, 16], [16, 8], [24, 11], [13, 19]]) E(p, bx, by, 1.6, 1.6, P7('#d02a40'), { gloss: 1 }); break; }
      case 'cactus': { [c, x, p] = B(16, 20); const L = P7('#4cb05a');
        TU(p, [[16, 39], [16, 6]], [4.8, 4.4], L); TU(p, [[12, 24], [6, 23], [5, 14]], [2.4, 2.2, 2], L, { v: -0.05 }); TU(p, [[20, 20], [26, 19], [27, 11]], [2.4, 2.2, 2], L);
        for (const rx of [14, 18]) TU(p, [[rx, 37], [rx, 7]], [0.4, 0.4], L, { v: -0.35 }); for (let k = 0; k < 10; k++) p(12 + (k % 3) * 4, 9 + k * 3, '#f4f0d8'); E(p, 16, 4, 3, 2.4, P7('#f05a9a'), { gloss: 1 }); break; }
      case 'crystal': { [c, x, p] = B(16, 20); const gl = f ? 0.12 : 0; for (const [cx, w, hh, col] of [[10, 5, 20, '#3ab8e0'], [18, 6, 30, '#5ad8ff'], [25, 4.5, 16, '#2a98c8']]) { const L = P7(col); PG(p, [[cx - w, 40], [cx - w, 40 - hh], [cx, 40 - hh - 5], [cx + w, 40 - hh], [cx + w, 40]], L, { v: 0.62 + gl, grad: 0.35 }); PG(p, [[cx, 40 - hh - 5], [cx + w, 40 - hh], [cx + w, 40], [cx, 40]], L, { v: 0.4 + gl, grad: 0.3 }); p(cx - w + 1, 40 - hh + 2, '#ffffff', 1, Math.round(hh * 0.4)); }
        E(p, 17, 39, 12, 2.4, P7('#6e747d'), { tex: 'rock' }); if (f) for (const [sx, sy] of [[8, 14], [24, 18], [14, 6]]) p(sx, sy, '#e8fdff'); break; }
      case 'stump': { [c, x, p] = B(16, 16); TU(p, [[8, 29], [12, 25]], [2, 1], BARK, { tex: 'bark' }); TU(p, [[25, 29], [21, 25]], [2, 1], BARK, { tex: 'bark', v: -0.1 }); TU(p, [[16.5, 28], [16.5, 19]], [8, 7.6], BARK, { tex: 'bark' }); E(p, 16.5, 18.5, 7.6, 3.4, P7('#d0a874'), { v: 0.12 }); for (const r of [5, 2.6]) for (let a = 0; a < 6.28; a += 0.25) p(16.5 + Math.cos(a) * r, 18.5 + Math.sin(a) * r * 0.45, P7('#a8784a')[2]); break; }
      case 'mushroom': { [c, x, p] = B(16, 16); const mush = (cx, cy, s) => { TU(p, [[cx, cy], [cx, cy + 7 * s]], [2.2 * s, 2.6 * s], P7('#efe2c8')); E(p, cx, cy, 6.5 * s, 4.4 * s, P7('#d43a32'), { gloss: 1, L2: P7('#8a2a24'), by: 0.6 }); E(p, cx - 2 * s, cy - 1.5 * s, 1.3 * s, 1 * s, P7('#fbf4e4')); E(p, cx + 2.5 * s, cy - 0.5 * s, 1 * s, 0.8 * s, P7('#fbf4e4')); };
        mush(18, 16, 1.1); mush(8, 22, 0.7); break; }
      default: return null;
    }
    return OLc(c);
  }
  // ===== 오브젝트 (조각 엔진) =====
  function makeObj3(id, f) {
    const { ell, cap, poly, U, sub } = shp; const C = h => P7(h); let S;
    const sw = [0, 0.8, 0, -0.8][f % 4] || 0;
    const WD = C('#8a5a33'), WDd = C('#6b4426'), WDl = C('#a5703c'), ST = C('#878d96'), STl = C('#9aa0a8'), MT = C('#8a909c'), GD = C('#e8b838'), LF = C('#3f9a44'), LFd = C('#2e7a3a');
    const R = (x, y, w, h) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
    const plank = (x, y, w, h, L = WD, o = {}) => { S.part(R(x, y, w, h), L, Object.assign({ R: Math.min(w, h) * 0.5, tex: 'bark', k: 0.8, g: 0.2 }, o)); };
    const nail = (x, y) => S.px(x, y, '#c8ccd4').px(x + 1, y + 1, '#4a4f57');
    const fire = (cx, by, s, fr) => { const fl = [0, 1, 0.4, -0.6][fr % 4]; S.part(U(ell(cx, by - 3 * s, 3.4 * s, 3.4 * s), poly([[cx - 3.2 * s, by - 3.5 * s], [cx + fl * s, by - 11 * s], [cx + 3.2 * s, by - 3.5 * s]])), C('#ff5a1a'), { R: 2, k: 0.3, v: 0.12, line: false, shadow: false });
      S.part(U(ell(cx, by - 2.6 * s, 2.2 * s, 2.2 * s), poly([[cx - 2 * s, by - 3 * s], [cx - fl * s * 0.6, by - 8 * s], [cx + 2 * s, by - 3 * s]])), C('#ffb030'), { R: 1.5, k: 0.2, v: 0.2, line: false, shadow: false });
      S.part(ell(cx, by - 2.2 * s, 1.1 * s, 1.6 * s), C('#fff2a0'), { R: 1, k: 0, v: 0.5, line: false, shadow: false }); if (fr % 2) S.px(cx + 2 * s, by - 10 * s, '#ffd060'); else S.px(cx - 2 * s, by - 9 * s, '#ff8a30'); };
    switch (id) {
      // ---------- 자연 ----------
      case 'tree': { S = Sculpt(64, 80);
        S.part(U(cap([[22, 79], [28, 72]], [3, 1.5]), cap([[42, 79], [36, 72]], [3, 1.5]), cap([[32, 79], [32, 60], [31 + sw * 0.3, 44]], [6, 5, 4]), cap([[32, 58], [43, 48]], [2.4, 1.2]), cap([[31, 54], [21, 46]], [2.4, 1.2])), WD, { R: 3, tex: 'bark' });
        S.part(ell(34, 66, 1.6, 2), WDd, { R: 1, v: -0.4, line: false, shadow: false }); S.line([[29, 76], [30, 62]], WDd[1]); S.line([[35, 75], [34.5, 64]], WDd[2]);
        const back = U(ell(15 + sw, 34, 11, 9.5, { jag: 0.22, lobes: 7, seed: 1 }), ell(49 + sw, 34, 11, 9.5, { jag: 0.22, lobes: 7, seed: 2 }), ell(32 + sw, 40, 13, 8, { jag: 0.2, seed: 3 })); S.part(back, LFd, { R: 5, tex: 'fur', v: -0.06 });
        for (const [cx, cy, r, sd] of [[20, 26, 11, 4], [44, 26, 11, 5], [32, 13, 12, 6], [31, 29, 12, 7]]) { const cl = ell(cx + sw * 1.4, cy, r, r * 0.85, { jag: 0.2, lobes: 8, seed: sd }); S.part(cl, LF, { R: 5, tex: 'fur' }); S.strands(cl, -2.3, 18, [LF[5], LF[4]], 2, sd); }
        for (const [cx, cy] of [[22, 22], [39, 33], [27, 35], [45, 21], [16, 32], [34, 12]]) S.part(ell(cx + sw * 1.4, cy, 1.8, 1.8), C('#d8302e'), { R: 1, gloss: 1, line: false }); break; }
      case 'pine': { S = Sculpt(48, 80); const L = C('#2c7a46');
        S.part(cap([[24, 79], [24, 56]], [3.4, 2.8]), WD, { R: 2, tex: 'bark' });
        for (const [ty, w, hh] of [[58, 22, 20], [45, 19, 18], [32, 15, 16], [19, 11, 14]]) { const cx = 24 + sw * (1 - ty / 60); const pts = [[cx, ty - hh * 0.8]]; const n = 7; for (let k = 0; k <= n; k++) { const t = k / n, X = cx + w - t * w * 2; pts.push([X, ty + hh * 0.42 + (k % 2 ? -2.2 : 0.6)]); } pts.push([cx - w, ty + hh * 0.42]); const sh = poly([[cx, ty - hh * 0.8], ...pts.slice(1)]);
          S.part(sh, L, { R: 5, tex: 'fur', g: 0.45 }); S.strands(sh, 2.3, 22, [L[1], L[5]], 3, ty); S.strands(sh, 0.8, 14, [L[2], L[4]], 3, ty + 1); }
        S.px(23 + sw, 9, C('#6ac880')[5], 2, 2); break; }
      case 'palm': { S = Sculpt(64, 80); const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([32 + Math.sin(t * 2.2) * 6 - t * 4 + sw * t, 79 - t * 56]); }
        S.part(cap(pts, [3.8, 3.5, 3.3, 3.1, 2.9, 2.7, 2.5]), C('#9a6c3c'), { R: 2.5, tex: 'bark' }); for (let i = 1; i < 12; i++) { const t = i / 12, q = pts[Math.floor(t * 6)], q2 = pts[Math.min(6, Math.floor(t * 6) + 1)], fx = t * 6 - Math.floor(t * 6); const xx = q[0] + (q2[0] - q[0]) * fx, yy = q[1] + (q2[1] - q[1]) * fx; S.line([[xx - 2.6, yy], [xx + 2.6, yy - 1]], C('#6d4a26')[1]); }
        const top = pts[6]; for (const [dx, dy, s] of [[-22, 10, 1], [22, 12, 1], [-17, -5, 0.8], [18, -4, 0.8], [-7, 15, 0.7], [5, -12, 0.7], [0, 16, 0.6]]) { const mid = [top[0] + dx * 0.5, top[1] + dy * 0.2 - 6 * s + sw]; const end = [top[0] + dx + sw * 1.5, top[1] + dy + sw * 0.5]; const LL = dy > 10 ? LFd : LF; let fr = cap([top, mid, end], [2.4, 2, 0.5]); for (let k = 1; k < 6; k++) { const t = k / 6, ax = top[0] + (end[0] - top[0]) * t, ay = top[1] + (mid[1] - top[1]) * (1 - (2 * t - 1) ** 2) + (end[1] - top[1]) * t * t; fr = U(fr, cap([[ax, ay], [ax + Math.sign(dx || 1) * 1.6, ay + 4.5 - k * 0.3]], [1.1, 0.3])); } S.part(fr, LL, { R: 1.8, tex: 'fur' }); }
        for (const [dx, dy] of [[-2.5, 3], [2.5, 3.5], [0, 6]]) S.part(ell(top[0] + dx, top[1] + dy, 2.4, 2.4), C('#6a4a2a'), { R: 1.5, gloss: 1 }); break; }
      case 'dead': { S = Sculpt(48, 72); const L = C('#5a4a3e');
        S.part(U(cap([[24, 71], [24, 40], [23, 22]], [4.4, 3.4, 2]), cap([[24, 46], [14, 34], [8, 22], [6, 15]], [2.4, 1.7, 1, 0.4]), cap([[25, 38], [36, 28], [40, 18]], [2.2, 1.4, 0.4]), cap([[10, 30], [4, 26]], [1, 0.3]), cap([[36, 28], [44, 26]], [1, 0.3]), cap([[23, 26], [18, 12]], [1.4, 0.3]), cap([[16, 71], [22, 65]], [2.4, 1]), cap([[32, 71], [26, 65]], [2.4, 1])), L, { R: 2.5, tex: 'bark' });
        S.part(ell(25, 52, 1.6, 2.4), C('#2a2018'), { R: 1, line: false, shadow: false }); S.line([[22, 68], [23, 50]], L[1]); S.line([[26, 66], [25.5, 56]], L[2]); break; }
      case 'rock': { S = Sculpt(32, 30);
        S.facet([[2, 22], [6, 11], [14, 6], [24, 7], [30, 14], [31, 23], [25, 28], [8, 28]], C('#6e747d'), 0, 0.4, { tex: 'rock', R: 3, k: 0.6 });
        S.facet([[6, 11], [14, 6], [24, 7], [22, 13], [12, 15]], STl, -0.2, -1, { tex: 'rock' }); S.facet([[2, 22], [6, 11], [12, 15], [11, 24]], ST, -1, -0.1, { tex: 'rock' }); S.facet([[22, 13], [24, 7], [30, 14], [27, 19]], ST, 0.8, -0.5, { tex: 'rock' });
        S.facet([[12, 15], [22, 13], [27, 19], [24, 25], [11, 24]], ST, 0, -0.2, { tex: 'rock' }); S.facet([[27, 19], [30, 14], [31, 23], [25, 28], [24, 25]], C('#6e747d'), 1, 0.4, { tex: 'rock' });
        S.part(ell(18, 7.5, 4.4, 2, { jag: 0.4, lobes: 6 }), C('#5aa04a'), { R: 1.5, tex: 'fur', line: false }); S.line([[16, 16], [18, 20], [17, 23]], C('#4a4f57')[1]); break; }
      case 'bush': { S = Sculpt(32, 28); for (const [cx, cy, r, sd] of [[9, 17, 7, 1], [23, 17, 7, 2], [16, 12, 8, 3]]) S.part(ell(cx + sw * 0.5, cy, r, r * 0.86, { jag: 0.25, lobes: 7, seed: sd }), LFd, { R: 3.5, tex: 'fur', v: -0.06 });
        for (const [cx, cy, r, sd] of [[11, 14, 6.5, 4], [21, 14, 6.5, 5], [16, 9, 6, 6]]) { const cl = ell(cx + sw * 0.5, cy, r, r * 0.86, { jag: 0.25, lobes: 7, seed: sd }); S.part(cl, LF, { R: 3, tex: 'fur' }); S.strands(cl, -2.3, 8, [LF[5]], 2, sd); }
        for (const [bx, by] of [[10, 13], [20, 16], [16, 8], [24, 11], [13, 19], [7, 18]]) S.part(ell(bx, by, 1.6, 1.6), C('#d02a40'), { R: 1, gloss: 1, line: false }); break; }
      case 'cactus': { S = Sculpt(32, 40); const L = C('#4cb05a');
        S.part(U(cap([[12, 24], [6, 23], [5, 14]], [2.6, 2.4, 2.2])), L, { R: 2, v: -0.06 }); S.part(cap([[16, 39], [16, 6]], [5, 4.6]), L, { R: 4 }); S.part(cap([[20, 20], [26, 19], [27, 11]], [2.6, 2.4, 2.2]), L, { R: 2 });
        for (const rx of [13.5, 18.5]) S.line([[rx, 37], [rx, 7]], L[2]); for (let k = 0; k < 12; k++) S.px(11.5 + (k % 3) * 4.5, 9 + k * 2.4, '#f4f0d8'); S.part(U(ell(14.5, 4.5, 2, 1.6), ell(17.5, 4.5, 2, 1.6), ell(16, 3, 1.6, 2)), C('#f05a9a'), { R: 1.2, gloss: 1 }); S.px(16, 4, '#ffe08a');
        S.part(ell(16, 39, 8, 1.6), C('#c8a870'), { R: 1, line: false }); break; }
      case 'crystal': { S = Sculpt(32, 40); const gl = f ? 0.12 : 0; S.part(ell(17, 38.5, 13, 2.6, { jag: 0.3 }), C('#6e747d'), { R: 1.5, tex: 'rock' });
        for (const [cx, w, hh, col, lean] of [[9, 4.5, 18, '#3ab8e0', -2], [25, 4, 15, '#2a98c8', 2], [17, 6, 30, '#5ad8ff', 0]]) { const L = C(col); const tx = cx + lean, top = 38 - hh - 5; S.facet([[cx - w, 38], [cx - w + lean * 0.7, 38 - hh], [tx, top], [cx + lean * 0.3, 38 - hh + 2], [cx, 38]], L, -0.9, -0.4, { v: gl, R: 1.5 }); S.facet([[cx, 38], [cx + lean * 0.3, 38 - hh + 2], [tx, top], [cx + w + lean * 0.7, 38 - hh], [cx + w, 38]], L, 0.9, -0.2, { v: gl, R: 1.5 }); S.line([[cx - w + 1.5, 36], [cx - w + 1.5 + lean * 0.6, 38 - hh * 0.7]], '#e8fdff'); }
        if (f) for (const [sx, sy] of [[7, 14], [26, 18], [15, 4]]) S.px(sx, sy, '#ffffff'); break; }
      case 'stump': { S = Sculpt(32, 32); S.part(U(poly([[8.5, 18], [24.5, 18], [25.5, 29], [7.5, 29]]), cap([[5, 30], [10, 25]], [2.4, 1.2]), cap([[28, 30], [23, 25]], [2.4, 1.2]), cap([[19, 31], [20, 27]], [2, 1])), WD, { R: 3, tex: 'bark' });
        for (const lx of [11, 15, 19, 23]) S.line([[lx, 21], [lx + (lx - 16) * 0.08, 28]], WDd[1]);
        S.part(ell(16.5, 18, 8.4, 3.4), C('#d0a874'), { R: 2, v: 0.08, k: 0.4 }); for (const r of [5.6, 3]) for (let a = 0; a < 6.28; a += 0.2) S.px(16.5 + Math.cos(a) * r, 18 + Math.sin(a) * r * 0.42, C('#a8784a')[2]); S.px(16, 17.5, C('#8a5a33')[1]); S.line([[11, 17], [13.5, 16.5]], C('#6a4426')[1]); break; }
      case 'mushroom': { S = Sculpt(32, 32); const mush = (cx, cy, s) => { S.part(U(cap([[cx, cy + 2 * s], [cx, cy + 8 * s]], [2.2 * s, 2.8 * s]), ell(cx, cy + 8 * s, 3 * s, 1 * s)), C('#efe2c8'), { R: 1.5, tex: 'cloth' }); S.part(U(ell(cx, cy, 6.8 * s, 4.6 * s), poly([[cx - 7 * s, cy + 1.5 * s], [cx + 7 * s, cy + 1.5 * s], [cx + 6 * s, cy + 2.8 * s], [cx - 6 * s, cy + 2.8 * s]])), C('#d43a32'), { R: 3 * s, gloss: 1 }); for (const [dx, dy, r] of [[-2.5, -1.5, 1.4], [2.5, -0.8, 1.1], [0, -3.2, 0.9], [-4.6, 0.6, 0.8]]) S.part(ell(cx + dx * s, cy + dy * s, r * s + 0.3, r * s * 0.8 + 0.3), C('#fbf4e4'), { R: 1, line: false, shadow: false }); };
        mush(19, 15, 1.1); mush(8, 21, 0.7); S.part(ell(14, 29.5, 10, 1.6), LFd, { R: 1, tex: 'fur', line: false }); break; }
      case 'flowers': { S = Sculpt(32, 32); for (const [fx, fy, col, k2] of [[8, 20, '#ff6a8a', 1], [16, 14, '#ffd23a', 2], [24, 21, '#7ab8ff', 3], [12, 26, '#ffffff', 4], [22, 9, '#ff9a3a', 5], [27, 13, '#d88aff', 6]]) { S.line([[fx, fy + 2], [fx + (k2 % 2 ? -1 : 1), fy + 8]], LFd[3]); S.part(ell(fx + (k2 % 2 ? -1.5 : 1.5), fy + 5.5, 1.6, 0.8, { rot: k2 % 2 ? 0.5 : -0.5 }), LF, { R: 1, line: false });
          for (let a = 0; a < 5; a++) { const an = a / 5 * 6.28 + k2; S.part(ell(fx + Math.cos(an) * 1.9, fy + Math.sin(an) * 1.7, 1.5, 1.3), C(col), { R: 1, line: false, shadow: false }); } S.px(fx - 0.5, fy - 0.5, '#ffe060', 2, 2).px(fx - 0.5, fy - 0.5, '#fff8c0'); } break; }
      case 'tallgrass': { S = Sculpt(32, 32); const b = f ? 1 : 0; for (let k = 0; k < 9; k++) { const bx = 4 + k * 3 + (k % 2) * 0.5, hh = 14 + (k * 7 % 5) * 2.5, lean = ((k * 3) % 5 - 2) * 0.8 + b; S.part(cap([[bx, 31], [bx + lean * 0.5, 31 - hh * 0.5], [bx + lean * 1.5, 31 - hh]], [1.3, 1, 0.3]), k % 3 ? LF : C('#5ab84a'), { R: 1, line: k > 0, shadow: false }); } break; }
      // ---------- 마을 · 건축 ----------
      case 'fence': { S = Sculpt(32, 36); for (const px2 of [3, 25]) { S.part(U(R(px2, 6, 5, 30), poly([[px2, 6], [px2 + 2.5, 2.5], [px2 + 5, 6]])), WDd, { R: 2.5, tex: 'bark' }); } plank(0, 12, 32, 4.5, WD); plank(0, 23, 32, 4.5, WD, { v: -0.04 }); for (const [nx, ny] of [[5, 14], [27, 14], [5, 25], [27, 25]]) nail(nx, ny); break; }
      case 'crate': { S = Sculpt(32, 32); plank(2, 6, 28, 25, WD); S.part(R(2, 6, 28, 3.5), WDl, { R: 1.5, tex: 'bark' }); S.part(R(2, 27.5, 28, 3.5), WDd, { R: 1.5, tex: 'bark' }); S.part(R(2, 6, 3.5, 25), WDl, { R: 1.5, tex: 'bark' }); S.part(R(26.5, 6, 3.5, 25), WDd, { R: 1.5, tex: 'bark' });
        S.part(poly([[5, 26], [8, 27.5], [27, 11], [24, 9.5]]), WDl, { R: 1.5, tex: 'bark' }); for (const [nx, ny] of [[3.5, 7.5], [27.5, 7.5], [3.5, 29], [27.5, 29]]) nail(nx, ny); S.part(R(1, 3, 30, 3.5), C('#5a3a1e'), { R: 1, k: 0.5, v: 0.1 }); break; }
      case 'barrel': { S = Sculpt(32, 32); const bar = U(ell(16, 18, 11, 12), R(6, 6, 20, 24)); S.part(sub(bar, U(R(0, 0, 32, 5), R(0, 31, 32, 2))), WD, { R: 5, tex: 'bark' }); for (const sx of [10, 16, 22]) S.line([[sx, 7], [sx + (sx - 16) * 0.12, 29]], WDd[1]);
        for (const hy of [10, 24]) S.part(sub(U(ell(16, 18, 11.6, 12.4)), U(R(0, 0, 32, hy), R(0, hy + 2.6, 32, 40))), MT, { R: 1.2, k: 0.6, v: 0.05 }); S.part(ell(16, 6, 9.6, 2.6), C('#c8a070'), { R: 1.5, v: 0.05 }); S.part(ell(16, 6, 7.6, 1.8), C('#a8784a'), { R: 1, line: false, shadow: false }); break; }
      case 'chest': { S = Sculpt(32, 32); S.part(R(3, 15, 26, 15), WD, { R: 3, tex: 'bark' }); S.part(U(R(3, 9, 26, 7), ell(16, 9, 13, 4)), WDl, { R: 3, tex: 'bark' }); S.line([[3, 15.5], [29, 15.5]], WD[0]);
        for (const bx of [3, 26]) S.part(R(bx, 6, 3, 24), GD, { R: 1, k: 0.6 }); S.part(R(3, 21, 26, 2.5), GD, { R: 1, k: 0.6 }); S.part(R(13, 13, 6, 7), GD, { R: 2, gloss: 1 }); S.px(15.5, 16, '#2a1a10', 1, 2); S.px(14, 14, '#fff4b0'); break; }
      case 'sign': { S = Sculpt(32, 32); S.part(cap([[16, 31], [16, 18]], [1.8, 1.8]), WDd, { R: 1.5, tex: 'bark' }); S.part(poly([[2, 5], [28, 4], [30, 8.5], [28, 19], [3, 19]]), WD, { R: 3, tex: 'bark' }); for (const yy of [9, 12.5, 16]) S.line([[6, yy], [24 - (yy === 16 ? 6 : 0), yy - 0.3]], WDd[1]); nail(4.5, 6.5); nail(25, 6); break; }
      case 'torch': { S = Sculpt(32, 32); S.part(cap([[16, 31], [16, 14]], [1.6, 2]), WDd, { R: 1.5, tex: 'bark' }); S.part(U(ell(16, 13.5, 3, 2.4), R(13, 13, 6, 3)), MT, { R: 1.5, k: 0.6 }); fire(16, 13, 0.85, f); break; }
      case 'campfire': { S = Sculpt(32, 32); for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28; S.part(ell(16 + Math.cos(a) * 11, 27 + Math.sin(a) * 3.6, 2.8, 2), ST, { R: 1.5, tex: 'rock', v: Math.sin(a) > 0 ? 0.05 : -0.1 }); }
        S.part(cap([[7, 28], [25, 23]], [2, 2]), WD, { R: 1.5, tex: 'bark' }); S.part(cap([[25, 28], [7, 23]], [2, 2]), WDd, { R: 1.5, tex: 'bark' }); S.part(ell(16, 26, 6, 2), C('#3a2018'), { R: 1, line: false, shadow: false }); S.px(13, 26, '#ff6a2a').px(18, 26.5, '#ffb030'); fire(16, 26.5, 1.45, f); break; }
      case 'well': { S = Sculpt(32, 40); for (const px2 of [5, 25]) S.part(R(px2, 6, 3, 22), WDd, { R: 1.5, tex: 'bark' }); S.part(poly([[1, 8], [16, 1], [31, 8], [29, 10.5], [3, 10.5]]), C('#b04a3a'), { R: 2.5, tex: 'cloth' }); for (let k = 0; k < 6; k++) S.line([[4 + k * 5, 9], [8 + k * 3.5, 4]], C('#8a2a2a')[2]);
        S.line([[16, 11], [16, 21]], '#c8b088'); S.part(U(R(13.5, 20, 5, 4), ell(16, 20, 2.5, 1)), WD, { R: 1.5, tex: 'bark' }); S.part(cap([[6, 12.5], [26, 12.5]], [1, 1]), WD, { R: 1 });
        S.part(U(ell(16, 32, 14, 6.5), R(2, 26, 28, 6)), ST, { R: 3, tex: 'rock' }); for (let k = 0; k < 6; k++) S.line([[3 + k * 5, 28 + (k % 2) * 2], [3 + k * 5, 37]], C('#5a606a')[2]); S.part(ell(16, 26.5, 11, 3.4), C('#2a5a9a'), { R: 2, v: -0.1, k: 0.4 }); S.px(11, 25.5, '#9ad8ff', 3, 1); break; }
      case 'statue': { S = Sculpt(32, 64); const L = C('#a3a8af'); S.part(U(R(4, 52, 24, 12), R(2, 60, 28, 4)), C('#7a8088'), { R: 2.5, tex: 'rock' }); S.line([[4, 54], [28, 54]], C('#5a606a')[2]);
        S.part(U(cap([[13, 51], [13, 40]], [2.4, 2.6]), cap([[19, 51], [19, 40]], [2.4, 2.6])), L, { R: 2, tex: 'rock', v: -0.06 }); S.part(poly([[10, 24], [22, 24], [24, 42], [8, 42]]), L, { R: 4, tex: 'cloth' }); for (const lx of [12, 16, 20]) S.line([[lx, 30], [lx - 0.5, 41]], L[2]);
        S.part(cap([[10.5, 26], [7, 33], [9, 37]], [2, 1.8, 1.8]), L, { R: 1.5, v: -0.08 }); S.part(cap([[21.5, 26], [25, 18], [25, 12]], [2, 1.8, 1.6]), L, { R: 1.5 }); S.part(cap([[25, 13], [25, 1]], [0.8, 0.6]), C('#c8ccd4'), { R: 1 }); S.part(cap([[22, 13], [28, 13]], [0.8, 0.8]), L, { R: 1 });
        S.part(ell(16, 18, 4.6, 4.8), L, { R: 3, gloss: 1 }); S.part(sub(ell(16, 16, 5.4, 4.4), R(0, 17, 32, 30)), L, { R: 2, tex: 'rock' }); S.px(14, 18, L[1], 1, 1).px(17.5, 18, L[1], 1, 1); S.part(ell(16, 63, 13, 1.4), LFd, { R: 1, tex: 'fur', line: false }); break; }
      case 'portal': { S = Sculpt(32, 48); const fr2 = f % 4; S.part(sub(U(ell(16, 20, 14, 18), R(2, 20, 28, 26)), U(ell(16, 21, 10, 14), R(6, 21, 20, 30))), C('#5a5f6c'), { R: 3, tex: 'rock' }); for (let k = 0; k < 7; k++) { const a = Math.PI + k / 6 * Math.PI; S.px(16 + Math.cos(a) * 12, 20 + Math.sin(a) * 16, C('#d8a0ff')[5 - (k + fr2) % 3]); }
        for (let r = 0; r < 4; r++) S.part(ell(16, 28, 9.5 - r * 2.2, 13 - r * 3), C(['#5a2a9a', '#8a3ad8', '#3ad8ff', '#ffb0ff'][(r + fr2) % 4]), { R: 3, k: 0.4, line: false, shadow: false, v: r * 0.05 });
        S.part(U(R(0, 42, 32, 6)), C('#6e747d'), { R: 2, tex: 'rock' }); break; }
      case 'grave': { S = Sculpt(32, 32); S.part(ell(16, 30, 13, 2.4, { jag: 0.3 }), LFd, { R: 1, tex: 'fur' }); S.part(U(R(7, 12, 18, 18), ell(16, 12, 9, 7)), C('#8a8f98'), { R: 4, tex: 'rock' });
        S.part(U(R(14.5, 9, 3, 13), R(10, 13, 12, 3)), C('#5a606a'), { R: 1, k: 0.3, v: -0.15, line: false, shadow: false }); S.part(ell(10, 26, 3, 2.4, { jag: 0.4 }), C('#5aa04a'), { R: 1, tex: 'fur', line: false }); S.line([[20, 6], [22, 11]], C('#5a606a')[1]); break; }
      case 'lamp': { S = Sculpt(32, 64); const on = f % 2; S.part(U(R(10, 58, 12, 6), ell(16, 58, 6, 2)), C('#2a2d34'), { R: 2 }); S.part(cap([[16, 58], [16, 16]], [1.6, 1.4]), C('#3a3e46'), { R: 1.5 }); for (const yy of [30, 46]) S.part(ell(16, yy, 2.4, 1.2), C('#3a3e46'), { R: 1 });
        S.part(poly([[9, 10], [23, 10], [21, 20], [11, 20]]), C(on ? '#ffe08a' : '#ffd060'), { R: 3, k: 0.2, v: 0.35, line: false }); for (const lx of [9, 16, 23]) S.line([[lx, 10], [lx + (16 - lx) * 0.2, 20]], '#2a2d34'); S.part(poly([[7, 10], [16, 3], [25, 10]]), C('#2a2d34'), { R: 2 }); S.part(R(10, 20, 12, 2), C('#2a2d34'), { R: 1 }); S.px(15, 1, '#2a2d34', 2, 3); break; }
      case 'door': { S = Sculpt(32, 32); S.part(U(R(4, 4, 24, 28), ell(16, 5, 12, 4)), WD, { R: 4, tex: 'bark' }); for (const lx of [10, 16, 22]) S.line([[lx, 3], [lx, 31]], WDd[1]); for (const yy of [9, 24]) S.part(R(4, yy, 24, 2.4), C('#4a4f57'), { R: 1, k: 0.6 }); S.part(ell(23, 18, 1.6, 1.6), GD, { R: 1, gloss: 1 }); break; }
      case 'bed': { S = Sculpt(32, 32); S.part(R(2, 4, 28, 27), WDd, { R: 3, tex: 'bark' }); S.part(R(4, 8, 24, 21), C('#efe8dc'), { R: 3, tex: 'cloth' }); S.part(ell(16, 9.5, 8, 3), C('#ffffff'), { R: 2 });
        S.part(poly([[4, 14], [28, 14], [28, 29], [4, 29]]), C('#c8303e'), { R: 3, tex: 'cloth' }); S.part(R(4, 14, 24, 2.4), C('#efe8dc'), { R: 1 }); for (let k = 0; k < 4; k++) S.line([[6 + k * 6, 18], [6 + k * 6, 28]], C('#a02030')[2]); break; }
      case 'table': { S = Sculpt(32, 32); for (const lx of [5, 25]) S.part(R(lx, 15, 3, 16), WDd, { R: 1.2, tex: 'bark' }); S.part(U(R(1, 9, 30, 7)), WD, { R: 2.5, tex: 'bark' }); S.line([[1, 12.5], [31, 12.5]], WD[2]); S.part(ell(10, 8, 3, 1.6), C('#efe8dc'), { R: 1 }); S.part(U(R(19, 3, 5, 6), ell(21.5, 3, 2.5, 1)), C('#4a8ad8'), { R: 1.5, gloss: 1 }); break; }
      case 'storage': { S = Sculpt(32, 32); S.part(R(2, 8, 28, 22), C('#5a6070'), { R: 3, tex: 'rock' }); S.part(U(R(2, 6, 28, 6), ell(16, 6, 14, 3)), C('#7a8090'), { R: 2.5 }); for (const bx of [2, 27]) S.part(R(bx, 4, 3, 26), MT, { R: 1, k: 0.6 }); S.part(R(12, 14, 8, 8), GD, { R: 2, gloss: 1 }); S.px(15.5, 17, '#2a1a10', 1, 3); break; }
      case 'stall': { S = Sculpt(40, 48); for (const px2 of [3, 34]) S.part(R(px2, 12, 3, 36), WDd, { R: 1.2, tex: 'bark' }); S.part(R(1, 30, 38, 8), WD, { R: 3, tex: 'bark' }); S.part(R(1, 38, 38, 3), WDd, { R: 1 });
        for (let k = 0; k < 6; k++) S.part(poly([[1 + k * 6.4, 6], [7.4 + k * 6.4, 6], [7.4 + k * 6.4, 14], [4.2 + k * 6.4, 16], [1 + k * 6.4, 14]]), C(k % 2 ? '#ffffff' : '#d8303e'), { R: 2.5, tex: 'cloth', line: k > 0 });
        S.part(R(0, 3, 40, 4), WD, { R: 1.5 }); for (const [ix, col] of [[8, '#ffd23a'], [15, '#d8302e'], [22, '#3ab8e0'], [29, '#7ac85a']]) S.part(ell(ix, 28, 2.4, 2.2), C(col), { R: 1.5, gloss: 1 }); break; }
      case 'flag': { S = Sculpt(32, 48); const wv = [0, 1, 0, -1][f % 4]; S.part(cap([[6, 47], [6, 3]], [1.2, 1.2]), C('#8a909c'), { R: 1 }); S.part(ell(6, 3, 2, 2), GD, { R: 1.5, gloss: 1 });
        const pts = []; for (let k = 0; k <= 6; k++) pts.push([7 + k * 3.6, 5 + Math.sin(k * 1.1 + wv) * 1.4]); for (let k = 6; k >= 0; k--) pts.push([7 + k * 3.6, 19 + Math.sin(k * 1.1 + wv) * 1.4 - (k === 6 ? 3 : 0)]);
        S.part(poly(pts), C('#c8303e'), { R: 3, tex: 'cloth', tf: (x) => Math.sin(x * 0.85 + wv) * 0.1 }); S.part(ell(16, 12 + Math.sin(2.5 + wv), 3, 3), GD, { R: 2, gloss: 1, line: false }); S.part(ell(6, 47, 4, 1.4), C('#5a5f6c'), { R: 1 }); break; }
      case 'board': { S = Sculpt(32, 40); for (const px2 of [4, 26]) S.part(R(px2, 16, 3, 24), WDd, { R: 1.2, tex: 'bark' }); S.part(R(1, 3, 30, 22), WD, { R: 3, tex: 'bark' }); S.part(R(3, 5, 26, 18), C('#c8a070'), { R: 2, tex: 'cloth', v: -0.05 });
        for (const [nx, ny, nw, nh, col] of [[5, 7, 9, 10, '#efe8dc'], [16, 6, 10, 7, '#efe8dc'], [17, 14, 8, 7, '#ffd8e0']]) { S.part(R(nx, ny, nw, nh), C(col), { R: 1.5, k: 0.5 }); S.px(nx + nw / 2, ny, '#d8303e'); for (let k = 0; k < 2; k++) S.line([[nx + 1.5, ny + 3 + k * 2.5], [nx + nw - 2, ny + 3 + k * 2.5]], C('#8a7a6a')[3]); } break; }
      case 'monument': { S = Sculpt(32, 64); const gl = f % 2 ? 0.15 : 0; S.part(U(R(3, 56, 26, 8)), C('#6e747d'), { R: 2, tex: 'rock' }); S.facet([[7, 56], [9, 12], [16, 2], [16, 56]], STl, -0.9, -0.3, { tex: 'rock', R: 2 }); S.facet([[16, 56], [16, 2], [23, 12], [25, 56]], ST, 0.9, -0.2, { tex: 'rock', R: 2 });
        for (let k = 0; k < 6; k++) S.part(R(14.5 + (k % 2) * 1.5, 16 + k * 6.5, 3, 3), C('#4be0ff'), { R: 1, k: 0, v: 0.2 + gl, line: false, shadow: false }); S.part(ell(16, 63, 15, 1.4), LFd, { R: 1, tex: 'fur', line: false }); break; }
      case 'anvil': { S = Sculpt(32, 28); const L = C('#4a4f5a'); S.part(U(R(8, 20, 16, 8)), C('#5a3a22'), { R: 2, tex: 'bark' }); S.part(U(poly([[11, 14], [21, 14], [19, 21], [13, 21]])), L, { R: 2 }); S.part(U(R(4, 7, 22, 7), poly([[26, 7], [31, 8.5], [26, 12]]), poly([[4, 7], [1, 7], [4, 12]])), L, { R: 2.5, gloss: 1 }); S.line([[5, 7.5], [25, 7.5]], L[5]); S.px(7, 9, '#ff9a3a'); break; }
      case 'workbench': { S = Sculpt(32, 32); for (const lx of [4, 25]) S.part(R(lx, 14, 3, 17), WDd, { R: 1.2, tex: 'bark' }); S.part(R(4, 22, 24, 2), WDd, { R: 1 }); S.part(R(1, 9, 30, 6), WD, { R: 2.5, tex: 'bark' });
        S.part(U(cap([[6, 7], [14, 7]], [1, 1]), R(4, 4, 4, 4)), C('#8a909c'), { R: 1.2 }); S.part(cap([[17, 8], [25, 3]], [0.8, 0.8]), WDl, { R: 1 }); S.part(poly([[23, 2], [27, 1], [28, 5], [25, 6]]), C('#8a909c'), { R: 1.2 }); S.part(R(20, 6, 6, 3), C('#efe8dc'), { R: 1 }); break; }
      case 'pot': { S = Sculpt(32, 32); for (let k = 0; k < 5; k++) S.part(ell(5 + k * 5.5, 29, 2.6, 1.6), ST, { R: 1.2, tex: 'rock' }); S.part(cap([[4, 27], [28, 24]], [1.3, 1.3]), WDd, { R: 1, tex: 'bark' }); fire(16, 28, 0.6, f);
        S.part(U(ell(16, 18, 11, 8.6), R(5, 10, 22, 4)), C('#2e3238'), { R: 4, gloss: 1 }); S.part(ell(16, 10.5, 11, 3), C('#1e2026'), { R: 1.5, k: 0.3 }); S.part(ell(16, 10.8, 9, 2.2), C('#c8802a'), { R: 1.5, k: 0.4, line: false, shadow: false, v: 0.1 }); S.px(13, 10, '#ffd080', 2, 1).px(19, 11, '#a86020');
        for (const hx of [4, 27]) S.part(ell(hx, 13, 1.6, 2.2), C('#2e3238'), { R: 1 }); for (let k = 0; k < 3; k++) { const yy = 6 - ((f + k) % 4) * 1.5; S.px(11 + k * 4 + ((f + k) % 2), yy, 'rgba(0,0,0,0)'); S.px(11 + k * 4 + ((f + k) % 2), yy, '#e8e8f4'); } break; }
      case 'furnace': { S = Sculpt(32, 36); S.part(U(R(2, 8, 28, 28)), C('#8a7a6a'), { R: 3, tex: 'rock' }); for (let r = 0; r < 6; r++) { const off = r % 2 ? 3 : 0; for (let bx = 2 - off; bx < 30; bx += 6) S.line([[Math.max(2, bx), 9.5 + r * 4.4], [Math.min(30, bx + 5.4), 9.5 + r * 4.4]], C('#5a5048')[2]); for (let bx = 2 - off; bx < 30; bx += 6) if (bx > 2) S.line([[bx, 9.5 + r * 4.4], [bx, 13.5 + r * 4.4]], C('#5a5048')[2]); }
        S.part(U(R(8, 20, 16, 14), ell(16, 20, 8, 5)), C('#1a1010'), { R: 2, k: 0.2, line: false }); fire(16, 34, 1.25, f); S.part(R(0, 6, 32, 3.5), C('#6e747d'), { R: 1.5, tex: 'rock' }); S.part(R(12, 0, 8, 7), C('#5a5f6c'), { R: 2, tex: 'rock' }); if (f % 2) S.px(15, 0, '#c8c8d4', 2, 1); break; }
      case 'alchemy': { S = Sculpt(32, 32); const gl = f ? 0.12 : 0; for (const lx of [3, 26]) S.part(R(lx, 20, 3, 12), WDd, { R: 1.2, tex: 'bark' }); S.part(R(1, 16, 30, 5), C('#6a4a8a'), { R: 2, tex: 'cloth' });
        S.part(U(ell(8, 11.5, 4.4, 4), cap([[8, 8], [8, 3]], [1.2, 1.2])), C('#d8f0ff'), { R: 2, k: 0.4, v: 0.15 }); S.part(ell(8, 13, 3.6, 2.4), C('#3ae07a'), { R: 1.5, v: gl, line: false, shadow: false });
        S.part(U(R(14, 6, 5, 10), R(14.5, 3, 4, 3)), C('#d8f0ff'), { R: 1.5, k: 0.4, v: 0.15 }); S.part(R(14.5, 9, 4, 6.5), C('#e05ad8'), { R: 1.5, v: gl, line: false, shadow: false });
        S.part(U(ell(25, 12.5, 3.4, 3.2), cap([[25, 10], [25, 6]], [0.9, 0.9])), C('#d8f0ff'), { R: 1.5, k: 0.4, v: 0.15 }); S.part(ell(25, 13.5, 2.6, 1.8), C('#ffd45a'), { R: 1, v: gl, line: false, shadow: false }); if (f) S.px(8, 1, '#bfffcf').px(16, 1, '#ffd0f8'); break; }
      case 'loom': { S = Sculpt(32, 32); for (const lx of [1, 28]) S.part(R(lx, 3, 3, 29), WD, { R: 1.2, tex: 'bark' }); S.part(R(1, 2, 30, 3), WDl, { R: 1.2, tex: 'bark' }); S.part(R(1, 26, 30, 3), WDd, { R: 1.2, tex: 'bark' });
        for (let k = 0; k < 23; k++) S.line([[5 + k, 5], [5 + k, 18]], k % 2 ? '#e8e0c8' : '#c8bca0'); for (let r = 0; r < 4; r++) S.part(R(5, 18 + r * 2, 23, 2), C(['#c84a4a', '#4a7ac8', '#e0b340', '#4ab86a'][r]), { R: 1, tex: 'cloth', k: 0.4 }); S.part(cap([[6, 15], [26, 15]], [0.9, 0.9]), WDl, { R: 1 }); break; }
      case 'wwall': { S = Sculpt(32, 48); for (let k = 0; k < 4; k++) S.part(U(R(k * 8, 4, 8, 44), poly([[k * 8, 4], [k * 8 + 4, 0], [k * 8 + 8, 4]])), [WD, WDl, WDd, WD][k], { R: 3, tex: 'bark' }); for (const yy of [14, 36]) S.part(R(0, yy, 32, 3), WDd, { R: 1.2, tex: 'bark', v: -0.05 }); for (let k = 0; k < 4; k++) { nail(k * 8 + 3, yy0(14)); nail(k * 8 + 3, yy0(36)); } break; }
      case 'swall': { S = Sculpt(32, 48); S.part(R(0, 0, 32, 48), C('#5a606a'), { R: 2, k: 0.2, line: false, shadow: false }); for (let r = 0; r < 8; r++) { const off = r % 2 ? 5 : 0; for (let bx = -off; bx < 32; bx += 10) { const x0 = Math.max(0, bx + 0.5), x1 = Math.min(32, bx + 9.5); if (x1 - x0 < 2) continue; S.part(R(x0, r * 6 + 0.5, x1 - x0, 5), C(['#8a9099', '#9aa0a8', '#7d838c'][(r * 3 + bx + 20) % 3]), { R: 2, tex: 'rock', line: false, shadow: false }); } } break; }
      case 'rubble': { S = Sculpt(32, 24); for (const [rx, ry, r, col] of [[9, 17, 6, '#7a8089'], [21, 18, 6.5, '#868c95'], [15, 12, 5, '#9aa0a8'], [26, 13, 3.5, '#8a5a33'], [5, 12, 3, '#6e747d']]) S.part(ell(rx, ry, r, r * 0.7, { jag: 0.3, lobes: 5, seed: rx }), C(col), { R: 2.5, tex: col === '#8a5a33' ? 'bark' : 'rock' }); break; }
      case 'crop1': { S = Sculpt(32, 32); for (const cx of [8, 16, 24]) { S.part(cap([[cx, 29], [cx, 23]], [0.7, 0.6]), LFd, { R: 1 }); S.part(ell(cx - 2, 23, 2.4, 1.2, { rot: 0.4 }), LF, { R: 1 }); S.part(ell(cx + 2, 22, 2.4, 1.2, { rot: -0.4 }), C('#5ab84a'), { R: 1 }); } break; }
      case 'crop2': { S = Sculpt(32, 32); for (const cx of [7, 16, 25]) { S.part(cap([[cx, 30], [cx, 14]], [0.9, 0.6]), LFd, { R: 1 }); for (let k = 0; k < 3; k++) S.part(ell(cx + (k % 2 ? 2.6 : -2.6), 26 - k * 4.5, 3, 1.3, { rot: k % 2 ? -0.5 : 0.5 }), k % 2 ? LF : C('#5ab84a'), { R: 1 }); } break; }
      case 'crop3': { S = Sculpt(32, 36); for (const cx of [7, 16, 25]) { S.part(cap([[cx, 35], [cx, 12]], [0.9, 0.6]), C('#a88a3a'), { R: 1 }); S.part(ell(cx - 2.6, 26, 3, 1.2, { rot: 0.5 }), C('#a8b84a'), { R: 1 }); S.part(U(...[0, 1, 2, 3, 4].map(k => ell(cx + (k % 2 ? 1.2 : -1.2), 4 + k * 2.6, 1.6, 1.4))), C('#e8c050'), { R: 1.2, tex: 'rock' }); } break; }
      default: return null;
    }
    return S.canvas(id === 'portal');
  }
  function yy0(v) { return v + 1; }
  // ===== 집 (조각 엔진) — 지붕 기와 · 목조 골조 · 창문 불빛 · 굴뚝 연기 · 돌 기초 =====
  function makeHouse(kind, f) {
    const { ell, poly, U } = shp; const C = h => P7(h); const inn = kind === 'inn';
    const TW = inn ? 288 : 224, TH = inn ? 300 : 240; const S = Sculpt(TW, TH);
    const R = (x, y, w, h) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
    const st = { house: { roof: '#b8473a', wall: '#e8dcc0', beam: '#6b4426', sh: '#4a8a4a' }, house2: { roof: '#4a6aa8', wall: '#9aa0a8', beam: '#6b4426', sh: '#a84a3a' }, house3: { roof: '#d0a450', wall: '#9a6a3a', beam: '#6b4426', sh: '#4a6aa8' }, inn: { roof: '#8a4a7a', wall: '#ece0c4', beam: '#5a3a22', sh: '#3a7a5a' } }[kind];
    const wallTop = inn ? 128 : 122, wallBot = TH - 14, x0 = 14, x1 = TW - 14, mid = TW / 2;
    // 그림자 (바닥)
    S.part(ell(mid, TH - 6, TW * 0.48, 7), C('#2a3a2a'), { R: 3, k: 0.2, v: -0.35, line: false, shadow: false });
    // 돌 기초
    S.part(R(x0 - 4, wallBot - 12, x1 - x0 + 8, 16), C('#7d838c'), { R: 3, tex: 'rock' });
    for (let bx = x0 - 4, k = 0; bx < x1 + 4; bx += 12 + (k % 3) * 2, k++) S.line([[bx, wallBot - 12], [bx, wallBot + 3]], C('#5a606a')[1]); S.line([[x0 - 4, wallBot - 4], [x1 + 4, wallBot - 4]], C('#5a606a')[2]);
    // 벽
    const WL = C(st.wall), BM = C(st.beam);
    if (kind === 'house2') { S.part(R(x0, wallTop, x1 - x0, wallBot - 12 - wallTop), C('#5a606a'), { R: 2, k: 0.2, line: false });
      for (let r = 0, y = wallTop; y < wallBot - 12; r++, y += 9) { const off = r % 2 ? 9 : 0; for (let bx = x0 - off; bx < x1; bx += 18) { const a = Math.max(x0, bx + 1), b = Math.min(x1, bx + 17); if (b - a < 3) continue; S.part(R(a, y + 1, b - a, 7.5), C(['#9aa0a8', '#8a9099', '#a8aeb6'][(r * 5 + bx + 99) % 3]), { R: 2, tex: 'rock', line: false, shadow: false }); } } }
    else if (kind === 'house3') { for (let y = wallTop, k = 0; y < wallBot - 12; y += 10, k++) { S.part(U(R(x0, y, x1 - x0, 10), ell(x0, y + 5, 5, 5), ell(x1, y + 5, 5, 5)), C(k % 2 ? '#8a5a2e' : '#9a6a3a'), { R: 4, tex: 'bark' }); S.part(ell(x0, y + 5, 4, 4), C('#d8b07a'), { R: 2, line: false }); S.part(ell(x1, y + 5, 4, 4), C('#c8a06a'), { R: 2, line: false }); } }
    else { S.part(R(x0, wallTop, x1 - x0, wallBot - 12 - wallTop), WL, { R: 4, tex: 'cloth', g: 0.15 });
      const posts = inn ? [x0, x0 + 64, mid - 4, x1 - 64 - 8, x1 - 8] : [x0, x0 + 52, x1 - 52 - 8, x1 - 8]; for (const px2 of posts) S.part(R(px2, wallTop, 8, wallBot - 12 - wallTop), BM, { R: 2, tex: 'bark' });
      const beams = inn ? [wallTop, wallTop + 70, wallTop + 74] : [wallTop, wallTop + 44]; for (const by of beams) S.part(R(x0, by, x1 - x0, 6), BM, { R: 2, tex: 'bark' });
      for (const [a, b, c2, d] of inn ? [[x0 + 8, wallTop + 6, x0 + 64, wallTop + 70], [x1 - 64, wallTop + 6, x1 - 8, wallTop + 70]] : [[x0 + 8, wallTop + 6, x0 + 52, wallTop + 44], [x1 - 52, wallTop + 6, x1 - 8, wallTop + 44]]) S.part(poly([[a, d - 3], [a + 4, d], [c2, b + 3], [c2 - 4, b]]), BM, { R: 2, tex: 'bark' }); }
    // 벽 아래 때·이끼
    for (let y = wallBot - 20; y < wallBot - 12; y++) for (let x = x0; x < x1; x++) if (hashi(x, y, 7) < (y - (wallBot - 20)) / 10) S.darken(x, y, 0.18);
    // 처마 그림자
    for (let y = wallTop; y < wallTop + 10; y++) for (let x = x0; x < x1; x++) S.darken(x, y, 0.42 * (1 - (y - wallTop) / 10));
    // 창문
    const glow = f % 2 ? '#ffe08a' : '#ffd060';
    const win = (wx, wy, ww, wh) => { S.part(R(wx - 3, wy - 3, ww + 6, wh + 6), BM, { R: 2, tex: 'bark' }); S.part(R(wx, wy, ww, wh), C(glow), { R: 3, k: 0.2, v: 0.25, line: false });
      S.part(R(wx + ww / 2 - 1.5, wy, 3, wh), BM, { R: 1, line: false }); S.part(R(wx, wy + wh / 2 - 1.5, ww, 3), BM, { R: 1, line: false }); S.line([[wx + 2, wy + 2], [wx + 5, wy + 2]], '#fff8d0'); S.line([[wx + 2, wy + 2], [wx + 2, wy + 6]], '#fff8d0');
      for (const sx of [wx - 12, wx + ww + 3]) { S.part(R(sx, wy - 3, 9, wh + 6), C(st.sh), { R: 2, tex: 'bark' }); S.line([[sx + 2, wy + 2], [sx + 7, wy + 2]], C(st.sh)[1]); S.line([[sx + 2, wy + wh - 3], [sx + 7, wy + wh - 3]], C(st.sh)[1]); }
      S.part(R(wx - 4, wy + wh + 3, ww + 8, 6), C('#7a4a28'), { R: 2, tex: 'bark' }); for (let k = 0; k < 5; k++) S.part(ell(wx - 1 + k * (ww + 2) / 4, wy + wh + 2, 2.6, 2.4), C(['#ff6a8a', '#ffd23a', '#ff9a3a', '#d88aff', '#ffffff'][k]), { R: 1.5, line: false }); };
    const wy0 = wallTop + 18; const winW = 22, winH = 22;
    if (inn) { for (const wx of [x0 + 26, x0 + 82, x1 - 108, x1 - 48]) { win(wx, wallTop + 14, winW, winH); } for (const wx of [x0 + 26, x1 - 48]) win(wx, wallTop + 92, winW, winH); }
    else for (const wx of [x0 + 22, x1 - 22 - winW]) win(wx, wy0, winW, winH);
    // 창문 커튼
    const curtains = (wx, wy, ww, wh) => { const CL = C(kind === 'house2' ? '#f0e0f0' : '#f4e8d8'); S.part(poly([[wx, wy], [wx + 7, wy], [wx, wy + wh * 0.7]]), CL, { R: 1, k: 0.4, line: false }); S.part(poly([[wx + ww, wy], [wx + ww - 7, wy], [wx + ww, wy + wh * 0.7]]), CL, { R: 1, k: 0.4, line: false }); };
    if (inn) { for (const wx of [x0 + 26, x0 + 82, x1 - 108, x1 - 48]) curtains(wx, wallTop + 14, winW, winH); } else for (const wx of [x0 + 22, x1 - 22 - winW]) curtains(wx, wy0, winW, winH);
    // 담쟁이 (왼쪽 모서리)
    if (kind !== 'house3') { const vx = x0 + 3; for (let k = 0; k < 9; k++) { const yy = wallBot - 14 - k * 7, xx = vx + Math.sin(k * 1.3) * 4; S.part(ell(xx, yy, 3.6 - k * 0.15, 2.8, { jag: 0.45, lobes: 5, seed: k }), C(k % 2 ? '#3f9a44' : '#2e7a3a'), { R: 1.5, tex: 'fur', line: false }); } S.line([[vx, wallBot - 12], [vx + 2, wallBot - 70]], C('#5a3a1e')[2]); }
    // 문
    const dw = inn ? 40 : 30, dh = inn ? 56 : 52, dx0 = mid - dw / 2, dy0 = wallBot - 12 - dh;
    S.part(U(R(dx0 - 4, dy0 + 6, dw + 8, dh - 6), ell(mid, dy0 + 6, dw / 2 + 4, 9)), BM, { R: 2, tex: 'bark' });
    S.part(U(R(dx0, dy0 + 8, dw, dh - 8), ell(mid, dy0 + 8, dw / 2, 7)), C('#8a5a33'), { R: 3, tex: 'bark' }); for (let k = 1; k < (inn ? 4 : 3); k++) S.line([[dx0 + k * dw / (inn ? 4 : 3), dy0 + 3], [dx0 + k * dw / (inn ? 4 : 3), dy0 + dh]], C('#5a3a1e')[1]);
    for (const hy of [dy0 + 14, dy0 + dh - 12]) S.part(R(dx0, hy, dw * 0.45, 3), C('#3a3e46'), { R: 1, k: 0.5 }); S.part(ell(dx0 + dw - 7, dy0 + dh / 2 + 6, 2.2, 2.2), C('#e8b838'), { R: 1.5, gloss: 1 });
    if (inn) S.line([[mid, dy0 + 3], [mid, dy0 + dh]], C('#3a2416')[1]);
    // 문 옆 등불
    S.part(R(dx0 + dw + 8, dy0 + 4, 2, 6), C('#2a2d34'), { R: 1 }); S.part(U(R(dx0 + dw + 5, dy0 + 10, 8, 10)), C(glow), { R: 2, k: 0.1, v: 0.3 }); S.part(poly([[dx0 + dw + 4, dy0 + 10], [dx0 + dw + 9, dy0 + 6], [dx0 + dw + 14, dy0 + 10]]), C('#2a2d34'), { R: 1 });
    // 계단
    S.part(R(dx0 - 6, wallBot - 2, dw + 12, 8), C('#8a9099'), { R: 2, tex: 'rock' }); S.line([[dx0 - 6, wallBot + 2], [dx0 + dw + 6, wallBot + 2]], C('#5a606a')[2]);
    // 여관 간판
    if (inn) { S.part(R(mid + dw / 2 + 24, wallTop + 40, 3, 16), BM, { R: 1 }); S.part(R(mid + dw / 2 + 20, wallTop + 54, 34, 22), C('#8a5a33'), { R: 3, tex: 'bark' }); S.part(U(R(mid + dw / 2 + 29, wallTop + 59, 12, 13), ell(mid + dw / 2 + 35, wallTop + 59, 6, 2)), C('#e8b838'), { R: 2, gloss: 1 }); S.part(ell(mid + dw / 2 + 43, wallTop + 65, 3, 4), C('#e8b838'), { R: 1 }); S.part(ell(mid + dw / 2 + 35, wallTop + 59, 5.5, 2.5), C('#fff4e0'), { R: 1, line: false }); }
    // 지붕
    const RL = C(st.roof); const ry0 = inn ? 30 : 26, eave = wallTop + 6, ov = 8;
    const front = poly([[x0 - ov, eave], [x1 + ov, eave], [x1 - 30, ry0], [x0 + 30, ry0]]);
    S.part(front, RL, { R: 6, g: 0.25 });
    // 기와 / 슬레이트 / 이엉
    const roofPx = (x, y) => { const rowH = kind === 'house3' ? 6 : 9, r = Math.floor((y - ry0) / rowH), yy = (y - ry0) - r * rowH; const shW = kind === 'house2' ? 10 : 13; const off = r % 2 ? shW / 2 : 0; const sk = Math.floor((x + off) / shW), xx = (x + off) - sk * shW;
      const var1 = (hashi(sk, r, 13) - 0.5) * 0.14; const t = (y - ry0) / (eave - ry0);
      let v = 0.62 - t * 0.28 + var1; if (kind === 'house3') { v += (hashi(x, r, 9) < 0.3 ? -0.12 : 0) + (yy < 2 ? 0.1 : 0); if (yy >= rowH - 1) v -= 0.25; }
      else { if (yy >= rowH - 2) v -= 0.3; else if (yy < 2) v += 0.12; if (xx === 0) v -= 0.18; if (kind === 'house2' && (xx - shW / 2) ** 2 / (shW * shW / 4) + (yy - rowH) ** 2 / (rowH * rowH) > 1.1) v -= 0.15; }
      return tn(RL, v, x, y); };
    const M = S.last; for (let y = M.y0; y < M.y0 + M.bh - 2; y++) for (let x = M.x0; x < M.x0 + M.bw - 2; x++) if (M.M[(y - M.y0 + 1) * M.bw + x - M.x0 + 1]) S.put(x, y, roofPx(x, y));
    // 지붕 양옆 (경사면, 어둡게)
    S.part(poly([[x0 - ov - 2, eave + 1], [x0 + 30, ry0], [x0 + 28, ry0 + 3], [x0 - ov + 2, eave + 1]]), RL, { R: 2, v: -0.18, line: false }); S.part(poly([[x1 + ov + 2, eave + 1], [x1 - 30, ry0], [x1 - 28, ry0 + 3], [x1 + ov - 2, eave + 1]]), RL, { R: 2, v: -0.28, line: false });
    S.part(R(x0 - ov - 2, eave - 2, x1 - x0 + ov * 2 + 4, 5), C(st.beam), { R: 2, tex: 'bark' });
    S.part(R(x0 + 28, ry0 - 4, x1 - x0 - 56, 6), RL, { R: 2, v: -0.12 }); for (let x = x0 + 30; x < x1 - 30; x += 8) S.px(x, ry0 - 4, RL[5]);
    // 지붕창 (가운데)
    if (kind !== 'house3') { const dwx = mid - 18, dwy = ry0 + 22; S.part(R(dwx, dwy + 10, 36, 30), C(st.wall), { R: 3, tex: 'cloth' }); S.part(R(dwx + 9, dwy + 16, 18, 16), C(glow), { R: 2, k: 0.1, v: 0.25 }); S.line([[mid, dwy + 16], [mid, dwy + 32]], C(st.beam)[1]); S.line([[dwx + 9, dwy + 24], [dwx + 27, dwy + 24]], C(st.beam)[1]);
      S.part(poly([[dwx - 5, dwy + 12], [mid, dwy - 6], [dwx + 41, dwy + 12], [dwx + 36, dwy + 13], [mid, dwy - 1], [dwx, dwy + 13]]), RL, { R: 2, v: 0.05 }); S.part(poly([[dwx - 2, dwy + 12], [mid, dwy - 2], [dwx + 38, dwy + 12]]), RL, { R: 3, v: -0.05 }); }
    // 굴뚝 + 연기
    const chs = inn ? [x0 + 52, x1 - 72] : [x1 - 62]; for (const chx of chs) { const chy = ry0 - 14; S.part(R(chx, chy, 18, 42), C('#8a7a6a'), { R: 3, tex: 'rock' }); for (let y = chy + 6; y < chy + 40; y += 6) S.line([[chx, y], [chx + 18, y]], C('#5a5048')[2]); S.part(R(chx - 2, chy - 2, 22, 6), C('#6e747d'), { R: 2, tex: 'rock' });
      for (let k = 0; k < 3; k++) { const p = ((f + k) % 4) / 4; S.part(ell(chx + 9 + Math.sin(p * 6 + k) * 3, chy - 8 - p * 18 - k * 4, 3 + p * 3, 2.6 + p * 2.4), C('#d8d8e4'), { R: 2, k: 0.3, v: 0.05 - p * 0.15, line: false, shadow: false }); } }
    // 지붕 이끼
    for (const [mx, my, mr] of [[x0 + 48, eave - 14, 9], [x1 - 70, ry0 + 30, 6], [mid + 30, eave - 8, 7]]) S.part(ell(mx, my, mr, mr * 0.45, { jag: 0.45, lobes: 6, seed: mx }), C(kind === 'house3' ? '#7a8a3a' : '#5a8a3a'), { R: 2, tex: 'fur', line: false, v: -0.05 });
    // 문 옆 벤치
    if (!inn) { const bx = dx0 + dw + 20; S.part(R(bx, wallBot - 13, 3, 9), C('#5a3a22'), { R: 1 }); S.part(R(bx + 23, wallBot - 13, 3, 9), C('#5a3a22'), { R: 1 }); S.part(R(bx - 2, wallBot - 17, 30, 5), C('#8a5a33'), { R: 2, tex: 'bark' }); }
    // 화분 · 나무통 (문 옆)
    S.part(U(R(dx0 - 26, wallBot - 18, 14, 14), ell(dx0 - 19, wallBot - 18, 7, 2)), C('#8a5a33'), { R: 3, tex: 'bark' }); S.part(ell(dx0 - 19, wallBot - 24, 8, 6, { jag: 0.3, lobes: 7 }), C('#3f9a44'), { R: 3, tex: 'fur' }); for (const [px2, py2] of [[-23, -26], [-16, -27], [-19, -22]]) S.part(ell(dx0 + px2, wallBot + py2, 1.6, 1.6), C('#ff6a8a'), { R: 1, line: false });
    return S.canvas(false);
  }
  const monCache = {};
  function mon(id, fr) { const k = id + fr; return monCache[k] || (monCache[k] = makeMon(id, fr)); }

  // =============== 아이템 아이콘 ===============
  function makeItemOld(id) {
    const [c, x] = kcv(16, 16);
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
    lit(c, 0.2, 0.03); return DHpass(outline(c), { hard: 1, rim: 1 });
  }
  // =============== 아이템 아이콘 (다크헬름 스타일로 새로 그림, 16칸 = 실제 32픽셀 격자) ===============
  const MET = P7('#b8bfcc'), GOLD = P7('#e8b838'), WOOD = P7('#8a5a33'), LEA = P7('#7a4a28');
  function makeItem(id) {
    const [c, x, p] = dhCanvas(N, N);
    const blade = (a, b, w0, w1, L = MET) => { TU(p, [a, b], [w0, w1], L, { v: 0.05 }); const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let i = 1; i < n - 1; i++) { const t = i / n; p(a[0] + (b[0] - a[0]) * t - 0.6, a[1] + (b[1] - a[1]) * t - 0.6, L[6]); } };
    const handle = (a, b, w = 1.4, L = WOOD) => TU(p, [a, b], [w, w], L, { tex: 'bark' });
    const flask = (col) => { const L = P7(col), G = P7('#dfe8f2'); TU(p, [[16, 5], [16, 11]], [2.6, 2.6], G, { v: 0.05 }); p(13, 3, P7('#8a5a33')[3], 6, 3); p(13, 3, P7('#8a5a33')[5], 6, 1); E(p, 16, 20, 9.5, 9, G, { v: 0.1 }); E(p, 16, 22, 8, 6.6, L, { gloss: 0 }); p(8, 18, L[5], 16, 1); E(p, 12, 16, 1.6, 2.6, P7('#ffffff'), { v: 0.3 }); p(19, 25, L[6], 2, 1); };
    switch (id) {
      case 'sword_wood': blade([10, 22], [27, 5], 2.4, 1.6, P7('#b07a48')); TU(p, [[7.5, 18.5], [13.5, 24.5]], [1.3, 1.3], P7('#7a4f2a'), { tex: 'bark' }); handle([10, 22], [5, 27], 1.6, LEA); E(p, 4, 28, 2, 2, P7('#6a4426')); break;
      case 'sword': blade([10, 22], [28, 4], 2.6, 1.2); TU(p, [[11.5, 20.5], [26, 6]], [0.4, 0.4], P7('#5a6070'), { v: -0.2 }); TU(p, [[7, 18], [14, 25]], [1.5, 1.5], GOLD, { v: 0.05 }); handle([10, 22], [5, 27], 1.6, LEA); E(p, 4, 28, 2.4, 2.4, P7('#d83a4a'), { gloss: 1 }); break;
      case 'dagger': blade([12, 20], [25, 7], 2.4, 0.9); TU(p, [[9.5, 17.5], [14.5, 22.5]], [1.1, 1.1], P7('#5a5f6c')); handle([12, 20], [7, 25], 1.5, LEA); E(p, 6, 26, 1.8, 1.8, P7('#5a5f6c')); break;
      case 'axe': handle([6, 28], [21, 7], 1.7); PG(p, [[17, 6], [27, 3], [30, 11], [27, 18], [19, 13]], MET, { v: 0.6, grad: 0.4 }); TU(p, [[27, 3.5], [30, 11], [27, 17.5]], [0.8, 0.8, 0.8], MET, { v: 0.35 }); E(p, 19.5, 9.5, 2.4, 2.4, P7('#5a5f6c')); break;
      case 'pickaxe': handle([6, 28], [19, 10], 1.6); TU(p, [[5, 10], [12, 5], [19, 5], [25, 9], [29, 16]], [0.8, 1.8, 2.4, 1.8, 0.8], MET); E(p, 18.5, 8, 2.4, 2.4, P7('#5a5f6c')); break;
      case 'hoe': handle([6, 28], [22, 6], 1.5); PG(p, [[18, 4], [27, 6], [28, 14], [24, 14], [23, 9], [18, 8]], MET, { v: 0.6 }); break;
      case 'hammer': handle([7, 28], [19, 11], 1.7); PG(p, [[12, 6], [24, 2], [29, 12], [17, 16]], P7('#8a909c'), { v: 0.62, grad: 0.45, tex: 'rock' }); TU(p, [[12.5, 6.5], [24, 2.5]], [0.7, 0.7], P7('#c8ccd8'), { v: 0.35 }); break;
      case 'spear': handle([4, 29], [22, 11], 1.3); PG(p, [[20, 8], [26, 3], [30, 1], [28, 6], [24, 12]], MET, { v: 0.6 }); TU(p, [[21, 11], [24, 13]], [0.9, 0.9], P7('#c84a3a')); TU(p, [[20, 12], [17, 16]], [0.8, 0.4], P7('#c84a3a')); break;
      case 'staff': TU(p, [[5, 29], [14, 18], [19, 11], [21, 8]], [1.5, 1.6, 1.7, 2], WOOD, { tex: 'bark' }); TU(p, [[20, 9], [25, 3]], [1.3, 0.6], WOOD); TU(p, [[22, 8], [27, 7]], [1, 0.5], WOOD); E(p, 24.5, 8, 4.6, 4.6, P7('#ff7a2a'), { gloss: 1, v: 0.12 }); E(p, 24.5, 8, 2, 2, P7('#ffe08a'), { v: 0.2 }); p(18, 14, GOLD[4], 3, 2); break;
      case 'wand': TU(p, [[6, 27], [22, 10]], [1, 0.9], P7('#e8e4f0')); handle([6, 27], [10, 23], 1.2, P7('#5a3a7a')); PG(p, [[24, 3], [25.5, 7], [30, 8], [26, 10], [27, 15], [24, 11.5], [20, 13], [22, 9], [19, 6], [23, 6.5]], P7('#ffd23a'), { v: 0.75, grad: 0.35 }); p(24, 8, '#ffffff', 1, 1); break;
      case 'bow': TU(p, [[11, 3], [19, 7], [23, 16], [19, 25], [11, 29]], [1, 1.7, 2.1, 1.7, 1], WOOD, { tex: 'bark' }); for (let y = 3; y <= 29; y++) p(10.5, y, '#e8e0cc'); TU(p, [[21, 14], [24, 18]], [1.3, 1.3], LEA); break;
      case 'armor_leather': { const L = P7('#8a5a33'); PG(p, [[5, 6], [11, 3], [21, 3], [27, 6], [29, 14], [24, 15], [24, 28], [8, 28], [8, 15], [3, 14]], L, { v: 0.62, grad: 0.4, tex: 'cloth' }); PG(p, [[12, 3], [16, 8], [20, 3]], P7('#5a3a1e'), { v: 0.3 }); for (let y = 9; y < 27; y += 3) p(15.5, y, P7('#5a3a1e')[1], 1, 2); p(8, 20, P7('#5a3a1e')[2], 16, 2); p(15, 20, GOLD[4], 2, 2); break; }
      case 'armor': { const L = MET; PG(p, [[4, 7], [11, 3], [21, 3], [28, 7], [29, 15], [24, 16], [24, 28], [8, 28], [8, 16], [3, 15]], L, { v: 0.66, grad: 0.45 }); E(p, 7, 8, 4.4, 3.6, L, { gloss: 1 }); E(p, 25, 8, 4.4, 3.6, L, { gloss: 1 }); TU(p, [[16, 8], [16, 26]], [0.6, 0.6], P7('#6a7080')); for (const [rx, ry] of [[11, 12], [21, 12], [11, 22], [21, 22]]) p(rx, ry, MET[6]); E(p, 16, 14, 2.4, 2.4, GOLD, { gloss: 1 }); break; }
      case 'shield': { E(p, 16, 16, 13, 13.5, P7('#8a909c'), { gloss: 1 }); E(p, 16, 16, 10.8, 11.2, P7('#3a6ac8'), { v: 0.02 }); TU(p, [[16, 7], [16, 25]], [2, 2], P7('#e8e4d8')); TU(p, [[8, 15], [24, 15]], [2, 2], P7('#e8e4d8')); E(p, 16, 15.5, 2.4, 2.4, GOLD, { gloss: 1 }); break; }
      case 'helmet': E(p, 16, 17, 12, 11, MET, { gloss: 1, L2: P7('#7a808c'), by: 0.5 }); p(5, 22, MET[1], 22, 7); p(5, 22, MET[4], 22, 1); p(8, 18, '#0e0812', 16, 3); p(8, 18, P7('#3a3a4a')[2], 16, 1); TU(p, [[16, 6], [19, 2], [24, 1]], [1.8, 1.6, 1], P7('#d83a4a')); p(15, 10, MET[1], 2, 7); break;
      case 'boots': for (const [ox, far] of [[0, 1], [6, 0]]) { const L = far ? P7('#5e3a1e') : LEA; TU(p, [[9 + ox, 5], [9 + ox, 21]], [3.6, 3.8], L, { tex: 'cloth' }); E(p, 12.5 + ox, 24, 7.2, 4.4, L); p(5 + ox, 27, P7('#2a1a10')[3], 15, 2); p(6 + ox, 7, P7('#3a2416')[4], 7, 2); } break;
      case 'ring': { for (let y = 8; y < 30; y++) for (let X = 4; X < 28; X++) { const dx = (X + 0.5 - 16) / 10.5, dy = (y + 0.5 - 19) / 9.5, d = Math.sqrt(dx * dx + dy * dy); if (d > 1 || d < 0.62) continue; const v = 0.5 + (-dx * 0.42 - dy * 0.62) * 0.4 * (d > 0.81 ? 1 : -1) + (0.19 - Math.abs(d - 0.81)) * 1.5; p(X, y, tn(GOLD, v, X, y)); } E(p, 16, 7, 4.4, 4.2, P7('#e83a6a'), { gloss: 1 }); p(13, 9, GOLD[3], 7, 2); break; }
      case 'crown': PG(p, [[3, 26], [3, 8], [9, 15], [16, 4], [23, 15], [29, 8], [29, 26]], GOLD, { v: 0.72, grad: 0.4 }); p(3, 21, GOLD[2], 27, 5); p(3, 21, GOLD[5], 27, 1); for (const [gx, gc] of [[9, '#3ab8e8'], [16, '#e83a4a'], [23, '#3ae07a']]) E(p, gx, 23.5, 2, 1.8, P7(gc), { gloss: 1 }); for (const [tx, ty] of [[3, 8], [16, 4], [29, 8]]) E(p, tx, ty, 1.6, 1.6, GOLD, { v: 0.2 }); break;
      case 'potion_r': flask('#e0303e'); break; case 'potion_b': flask('#3a6ae0'); break; case 'potion_g': flask('#38c05a'); break; case 'potion_p': flask('#a040d8'); break;
      case 'apple': E(p, 16, 19, 11, 10, P7('#d8302e'), { gloss: 1 }); E(p, 16, 10, 3, 1.5, P7('#8a1a1e'), { v: -0.2 }); TU(p, [[16, 10], [17, 4]], [1, 0.8], WOOD); PG(p, [[18, 6], [24, 3], [27, 6], [21, 8]], P7('#4ab83a'), { v: 0.62 }); break;
      case 'berry': { const L = P7('#5a3ac8'); for (const [bx, by] of [[11, 13], [19, 13], [15, 19], [23, 19], [7, 19], [11, 25], [19, 25], [15, 30 - 1]]) E(p, bx, by, 4, 4, L, { gloss: 1 }); TU(p, [[15, 9], [15, 4]], [0.8, 0.8], WOOD); PG(p, [[15, 6], [10, 3], [12, 8]], P7('#4ab83a'), { v: 0.6 }); PG(p, [[15, 6], [21, 3], [19, 8]], P7('#3a9a2e'), { v: 0.55 }); break; }
      case 'meat': TU(p, [[5, 27], [11, 21]], [1.3, 1.5], P7('#f0e8d8')); E(p, 4, 26, 2.2, 2.2, P7('#f0e8d8')); E(p, 6, 29, 2.2, 2.2, P7('#f0e8d8')); E(p, 19, 13, 10.5, 9, P7('#b8452e'), { gloss: 1, tex: 'fur' }); E(p, 22, 10, 4, 3, P7('#d8724a'), { v: 0.15 }); break;
      case 'fish': { const L = P7('#5a9ad8'); PG(p, [[4, 9], [10, 16], [4, 23], [7, 16]], P7('#3a6aa8'), { v: 0.55 }); E(p, 17, 16, 11, 6.5, L, { tex: 'scale', gloss: 1, L2: P7('#d8e4f0'), by: 0.35 }); PG(p, [[13, 10], [18, 6], [21, 10]], P7('#3a6aa8'), { v: 0.5 }); dhEye(p, 23, 14, '#f4e8c0', 0.5); p(26, 18, P7('#2a3a68')[2], 2, 1); break; }
      case 'bread': E(p, 16, 18, 13, 8.5, P7('#c88a44'), { gloss: 1, L2: P7('#9a6230'), by: 0.5 }); for (const bx of [9, 15, 21]) TU(p, [[bx, 13], [bx + 3, 18]], [0.9, 0.9], P7('#f0d8a0'), { v: 0.2 }); break;
      case 'wheat': for (const [sx, a] of [[11, -0.25], [16, 0], [21, 0.25]]) { TU(p, [[16, 30], [sx + a * 10, 8]], [0.6, 0.6], P7('#a88a3a')); for (let k = 0; k < 5; k++) for (const s of [-1, 1]) E(p, sx + a * 10 + s * 1.6 - a * k * 2, 4 + k * 2.6, 1.6, 1.3, P7('#e8c050'), { v: 0.1 }); } break;
      case 'seed': for (const [sx, sy] of [[9, 12], [17, 9], [22, 17], [13, 20], [20, 25], [8, 24]]) E(p, sx, sy, 2.6, 2, P7('#c8a050'), { gloss: 1 }); break;
      case 'scroll': { const L = P7('#efe2bc'); PG(p, [[7, 6], [25, 6], [25, 26], [7, 26]], L, { v: 0.7, grad: 0.25 }); TU(p, [[5, 5], [27, 5]], [2.4, 2.4], L, { v: 0.05 }); TU(p, [[5, 27], [27, 27]], [2.4, 2.4], L, { v: -0.05 }); for (const yy of [11, 14, 17]) p(10, yy, P7('#8a5a33')[2], 12 - (yy === 17 ? 4 : 0), 1); E(p, 21, 21, 2.6, 2.6, P7('#c8303a'), { gloss: 1 }); break; }
      case 'book': { const L = P7('#5a38a8'); PG(p, [[6, 4], [25, 4], [25, 29], [6, 29]], L, { v: 0.62, grad: 0.35, tex: 'cloth' }); p(25, 5, P7('#efe2bc')[4], 2, 24); p(6, 4, L[1], 2, 25); PG(p, [[12, 10], [20, 10], [20, 18], [12, 18]], GOLD, { v: 0.72 }); E(p, 16, 14, 2, 2, P7('#3ae0ff'), { gloss: 1 }); p(8, 4, GOLD[4], 17, 1); p(8, 28, GOLD[2], 17, 1); break; }
      case 'gel': E(p, 16, 19, 11, 8.5, P7('#4ad86a'), { gloss: 1, L2: P7('#2a9a4a'), by: 0.5 }); E(p, 20, 21, 2.4, 1.8, P7('#2a9a4a')); p(9, 15, '#ffffff', 2, 1); break;
      case 'bone': TU(p, [[8, 24], [24, 8]], [2, 2], P7('#efe8d6')); for (const [bx, by] of [[5, 24], [8, 27], [24, 5], [27, 8]]) E(p, bx, by, 3, 3, P7('#efe8d6'), { gloss: 1 }); break;
      case 'fur': PG(p, [[6, 6], [12, 3], [20, 4], [27, 7], [28, 16], [25, 27], [16, 29], [7, 26], [4, 16]], P7('#a8784a'), { v: 0.66, grad: 0.4, tex: 'fur' }); for (const [sx, sy] of [[11, 11], [19, 14], [13, 21]]) E(p, sx, sy, 2.6, 1.6, P7('#6a4426'), { tex: 'fur' }); break;
      case 'gem': { const L = P7('#3ac8f0'); PG(p, [[5, 12], [10, 5], [22, 5], [27, 12], [16, 28]], L, { v: 0.5, grad: 0.35 }); PG(p, [[5, 12], [27, 12], [16, 28]], L, { v: 0.36, grad: 0.25 }); PG(p, [[10, 5], [16, 12], [22, 5]], L, { v: 0.85, grad: 0.1 }); PG(p, [[5, 12], [16, 12], [16, 28]], L, { v: 0.6, grad: 0.3 }); p(10, 7, '#ffffff', 2, 1); p(9, 8, '#ffffff', 1, 1); break; }
      case 'key': { for (let y = 2; y < 18; y++) for (let X = 2; X < 18; X++) { const dx = (X + 0.5 - 10) / 7, dy = (y + 0.5 - 10) / 7, d = Math.hypot(dx, dy); if (d > 1 || d < 0.48) continue; p(X, y, tn(GOLD, 0.5 + (-dx * 0.42 - dy * 0.62) * 0.5 * (d > 0.74 ? 1 : -1), X, y)); } TU(p, [[15, 15], [28, 28]], [1.5, 1.5], GOLD); TU(p, [[23, 23], [26, 20]], [1.2, 1.2], GOLD); TU(p, [[26.5, 26.5], [29.5, 23.5]], [1.2, 1.2], GOLD); break; }
      case 'coin': E(p, 16, 16, 12.5, 12.5, GOLD, { gloss: 1 }); E(p, 16, 16, 9, 9, GOLD, { k: -0.6 }); TU(p, [[16, 10], [16, 22]], [1.6, 1.6], GOLD, { v: 0.12 }); break;
      case 'star': { const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 6 : 14; pts.push([16 + Math.cos(a) * r, 16.5 + Math.sin(a) * r]); } PG(p, pts, P7('#ffd23a'), { v: 0.75, grad: 0.4 }); E(p, 14, 13, 2, 2, P7('#fff4b0'), { v: 0.3 }); break; }
      case 'heart': { const L = P7('#e8304e'); E(p, 10, 12, 7, 7, L, { gloss: 1 }); E(p, 22, 12, 7, 7, L); PG(p, [[3.4, 14], [28.6, 14], [16, 29]], L, { v: 0.4, grad: 0.3 }); E(p, 22, 12, 6.6, 6.6, L, { v: -0.05 }); E(p, 8, 9, 2, 2, P7('#ffb0c0'), { v: 0.3 }); break; }
      case 'ore': E(p, 16, 18, 12.5, 10, P7('#7c8189'), { tex: 'rock', gloss: 1 }); for (const [ox, oy, r] of [[11, 15, 2.6], [20, 20, 2.2], [21, 12, 1.8], [12, 23, 1.6]]) E(p, ox, oy, r, r * 0.85, P7('#ffb84a'), { gloss: 1 }); break;
      case 'iron': PG(p, [[3, 23], [8, 12], [24, 12], [29, 23]], P7('#9aa2b0'), { v: 0.6, grad: 0.4 }); PG(p, [[8, 12], [24, 12], [22, 15], [10, 15]], P7('#d8dce8'), { v: 0.6, grad: 0.1 }); p(3, 23, P7('#5a606a')[3], 27, 2); break;
      case 'stone': E(p, 11, 20, 8.5, 7, P7('#868c95'), { tex: 'rock', gloss: 1 }); E(p, 21, 17, 8, 6.6, P7('#9aa0a8'), { tex: 'rock', gloss: 1 }); break;
      case 'wood': for (const [ly, lx] of [[10, 2], [21, 4]]) { TU(p, [[lx, ly], [lx + 22, ly]], [4.6, 4.6], WOOD, { tex: 'bark' }); E(p, lx + 23, ly, 2.6, 4.4, P7('#d8b07a'), { v: 0.1 }); E(p, lx + 23, ly, 1.2, 2, P7('#a8784a')); } break;
      case 'herb': TU(p, [[16, 30], [16, 12]], [0.9, 0.7], P7('#3a8a3a')); for (const [lx, ly, a] of [[10, 18, -1], [22, 14, 1], [16, 7, 0], [11, 10, -1], [21, 22, 1]]) E(p, lx, ly, 5 - Math.abs(a) * 0.6, 2.6 + (a === 0 ? 1.4 : 0), P7(a ? '#4ab84a' : '#62d862'), { gloss: a === 0 }); break;
      case 'flagitem': TU(p, [[7, 2], [7, 30]], [1.4, 1.4], P7('#5a5f6c')); PG(p, [[8, 3], [27, 5], [24, 10], [27, 15], [8, 15]], P7('#c8303e'), { v: 0.68, grad: 0.3, tex: 'cloth' }); E(p, 15, 9, 2.6, 2.6, GOLD, { gloss: 1 }); E(p, 7, 2, 2, 2, GOLD); break;
      default: return makeItemOld(id);
    }
    return OLc(c);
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
    const [c, x] = kcv(cols * (cw + pad) + pad, rows * (ch + pad) + pad);
    ids.forEach((id, i) => { const cx = pad + (i % cols) * (cw + pad), cy = pad + Math.floor(i / cols) * (ch + pad);
      const im = kind === 'tile' ? tile(id, 0, 0) : kind === 'obj' ? obj(id, 0) : kind === 'mon' ? mon(id, 0) : kind === 'npc' ? human(NPC_LOOKS[id][0], 0, 0, NPC_LOOKS[id][1]) : item(id);
      x.drawImage(im, cx + Math.floor((cw - im.width / K) / 2), cy + (ch - im.height / K), im.width / K, im.height / K); });
    return c;
  }
  return { K, cv, kcv, lit, Q, hashi, shade, mix, outline, flip, tile, edge, PRI, DIRS, obj, human, mon, item, src, TALL, SHADOW, TILE_FRAMES, OBJ_FRAMES, NPC_LOOKS, LISTS, sheet, setBuiltins, disc, P, line, blob, VARS, CELLT, CB, SUPERT };
})();
