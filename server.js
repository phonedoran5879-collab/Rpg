// =============================================================
//  픽셀 크래프트 월드 - 실시간 제작형 2D 오픈월드 RPG 서버
//  Render 환경변수: ADMIN_PASSWORD (운영자 비밀번호), DATA_DIR (선택, 영구 디스크 경로)
// =============================================================
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const WORLD_FILE = path.join(DATA_DIR, 'world.json');

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (q, r) => r.send('ok'));
app.get('/music/:id', (q, r) => { const d = world && world.musicData && world.musicData[q.params.id]; if (!d) return r.status(404).end(); const m = /^data:(audio\/[a-z0-9.+-]+);base64,(.*)$/is.exec(d); if (!m) return r.status(404).end(); r.set('Content-Type', m[1]); r.set('Cache-Control', 'public, max-age=86400'); r.send(Buffer.from(m[2], 'base64')); });
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 25e6, perMessageDeflate: { threshold: 2048 } });

// ---------------- 기본 지급 타일 / 오브젝트 (그림은 클라이언트가 그림) ----------------
const BT = {
  grass: { n: '풀밭' }, grass2: { n: '짙은 풀' }, dirt: { n: '흙' }, path: { n: '돌길' },
  sand: { n: '모래' }, water: { n: '물', solid: 1 }, deep: { n: '깊은 물', solid: 1 },
  stone: { n: '바위땅' }, wall: { n: '돌벽', solid: 1 }, brick: { n: '벽돌벽', solid: 1 },
  roof: { n: '지붕', solid: 1 }, wood: { n: '나무 바닥' }, carpet: { n: '카펫' },
  snow: { n: '눈' }, ice: { n: '얼음' }, lava: { n: '용암', dmg: 8 }, swamp: { n: '늪', slow: 1 },
  bridge: { n: '다리' }, farm: { n: '밭' }, cave: { n: '동굴 바닥' }, void: { n: '공허', solid: 1 },
};
const BO = {
  tree: { n: '나무', solid: 1, tall: 1 }, pine: { n: '소나무', solid: 1, tall: 1 },
  palm: { n: '야자수', solid: 1, tall: 1 }, dead: { n: '고목', solid: 1, tall: 1 },
  rock: { n: '바위', solid: 1 }, bush: { n: '덤불', solid: 1 }, flowers: { n: '꽃' },
  tallgrass: { n: '풀숲' }, mushroom: { n: '버섯' }, fence: { n: '울타리', solid: 1 },
  crate: { n: '나무상자', solid: 1 }, barrel: { n: '통', solid: 1 },
  chest: { n: '보물상자', solid: 1, kind: 'chest' }, sign: { n: '표지판', solid: 1, kind: 'sign' },
  torch: { n: '횃불', light: 1 }, campfire: { n: '모닥불', solid: 1, light: 2, kind: 'heal' },
  well: { n: '우물', solid: 1 }, statue: { n: '석상', solid: 1, tall: 1 }, cactus: { n: '선인장', solid: 1 },
  portal: { n: '포탈', light: 1, kind: 'portal' }, grave: { n: '묘비', solid: 1 },
  crystal: { n: '수정', solid: 1, light: 1 }, lamp: { n: '가로등', solid: 1, light: 2, tall: 1 },
  door: { n: '문' }, bed: { n: '침대', solid: 1, kind: 'bed' }, table: { n: '탁자', solid: 1 },
  stump: { n: '그루터기', solid: 1 }, storage: { n: '보관함', solid: 1, kind: 'storage' }, stall: { n: '노점', solid: 1, kind: 'stall' },
  flag: { n: '영토 깃발', solid: 1, kind: 'claim' }, board: { n: '공동 프로젝트 게시판', solid: 1, kind: 'board' }, monument: { n: '세계의 비석', solid: 1, light: 1, kind: 'monument' },
  house: { n: '목조 주택', solid: 1, fw: 7, fh: 4 }, house2: { n: '돌집', solid: 1, fw: 7, fh: 4 }, house3: { n: '통나무집', solid: 1, fw: 7, fh: 4 }, inn: { n: '여관', solid: 1, fw: 9, fh: 5 },
  anvil: { n: '모루', solid: 1, kind: 'station' }, workbench: { n: '작업대', solid: 1, kind: 'station' },
  pot: { n: '요리솥', solid: 1, light: 1, kind: 'station' }, furnace: { n: '용광로', solid: 1, light: 2, kind: 'station' }, alchemy: { n: '연금술대', solid: 1, light: 1, kind: 'station' }, loom: { n: '베틀', solid: 1, kind: 'station' },
  wwall: { n: '나무 벽', solid: 1 }, swall: { n: '돌 벽', solid: 1 }, rubble: { n: '잔해', solid: 1, kind: 'rubble' },
  crop1: { n: '새싹', kind: 'crop' }, crop2: { n: '자라는 작물', kind: 'crop' }, crop3: { n: '다 익은 작물', kind: 'crop' },
};
// 채집: [아이템, 최소, 최대, 확률]
const HARVEST = {
  tree: { hits: 4, drops: [['it_wood', 2, 3], ['it_apple', 1, 1, 0.25]], to: 'stump', regrow: 120 }, pine: { hits: 4, drops: [['it_wood', 2, 4]], to: 'stump', regrow: 120 },
  palm: { hits: 3, drops: [['it_wood', 1, 2], ['it_apple', 1, 1, 0.3]], to: 'stump', regrow: 120 }, dead: { hits: 2, drops: [['it_wood', 1, 2]], to: '', regrow: 240 },
  stump: { hits: 2, drops: [['it_wood', 1, 1]], to: '', regrow: 0 }, rock: { hits: 5, drops: [['it_stone', 2, 3], ['it_iron', 1, 1, 0.3]], to: '', regrow: 180 },
  crystal: { hits: 6, drops: [['it_gem', 1, 1], ['it_stone', 1, 2]], to: '', regrow: 600 }, bush: { hits: 2, drops: [['it_berry', 1, 3]], to: '', regrow: 60 },
  tallgrass: { hits: 1, drops: [['it_herb', 1, 1, 0.5], ['it_seed', 1, 1, 0.35]], to: '', regrow: 45 }, flowers: { hits: 1, drops: [['it_herb', 1, 1, 0.4]], to: '', regrow: 60 },
  mushroom: { hits: 1, drops: [['it_shroom', 1, 2], ['it_herb', 1, 1, 0.4]], to: '', regrow: 90 }, cactus: { hits: 2, drops: [['it_herb', 1, 1, 0.6]], to: '', regrow: 120 },
};
const ITEM_TYPES = ['weapon', 'armor', 'helmet', 'boots', 'accessory', 'consumable', 'material', 'skillbook', 'block', 'seed'];
// 애니메이션 슬롯 (각 슬롯 = 업로드한 프레임 이미지 배열)
const ANIM_SLOTS = {
  mon: ['idle', 'walk', 'attack', 'hurt', 'die', 'skill'],
  skin: ['idle', 'walk', 'attack', 'hurt', 'cast', 'idle_up', 'walk_up', 'attack_up', 'idle_down', 'walk_down', 'attack_down'],
  item: ['swing', 'proj', 'hit', 'icon'],
  skill: ['effect', 'proj', 'cast', 'hit', 'icon'],
  npc: ['idle', 'talk'], tile: ['idle'], obj: ['idle'],
};
const SKILL_KINDS = ['aoe', 'target', 'proj', 'dash', 'heal', 'buff'];
const EQUIP_SLOTS = ['weapon', 'armor', 'helmet', 'boots', 'accessory'];
const STACKABLE = { consumable: 1, material: 1, block: 1, seed: 1, skillbook: 1 };

// ---------------- 유틸 ----------------
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function makeNoise(r) {
  const N = 64, g = new Float32Array(N * N); for (let i = 0; i < N * N; i++) g[i] = r();
  const v = (x, y) => g[(((y % N) + N) % N) * N + (((x % N) + N) % N)];
  const s = t => t * t * (3 - 2 * t);
  const n = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = s(x - xi), yf = s(y - yi); const a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1); return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf; };
  return (x, y) => { let t = 0, amp = 1, f = 1, sum = 0; for (let o = 0; o < 4; o++) { t += n(x * f, y * f) * amp; sum += amp; amp *= 0.5; f *= 2; } return t / sum; };
}
const uid = (p) => p + '_' + crypto.randomBytes(4).toString('hex');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const str = (v, n = 40) => String(v == null ? '' : v).slice(0, n);
const num = (v, d = 0, lo = -1e9, hi = 1e9) => { const x = Number(v); return Number.isFinite(x) ? clamp(x, lo, hi) : d; };
const img = (v) => { v = String(v || ''); if (v.startsWith('b:')) return v.slice(0, 40); if (v.startsWith('data:image/') && v.length < 600000) return v; return ''; };
function anims(a, kind) {
  const out = {}; if (!a || typeof a !== 'object') return out; let total = 0;
  for (const k of ANIM_SLOTS[kind]) {
    const v = a[k]; if (!v || !Array.isArray(v.f)) continue;
    const f = v.f.slice(0, 40).map(img).filter(x => x && !x.startsWith('b:')); if (!f.length) continue;
    total += f.reduce((n, x) => n + x.length, 0); if (total > 9e6) break;
    out[k] = { f, fps: num(v.fps, 8, 1, 30), loop: v.loop === 0 || v.loop === false ? 0 : 1, sc: num(v.sc, 1, 0.2, 10) };
  }
  return out;
}
const firstFrame = (an, ...keys) => { for (const k of keys) if (an[k] && an[k].f[0]) return an[k].f[0]; return ''; };
const hashPin = (pin) => crypto.createHash('sha256').update('pcw:' + String(pin)).digest('hex');

// ---------------- 월드 생성 ----------------
function generate(w, seed) {
  const { W, H } = w; const r = rng(seed); const h = makeNoise(r), m = makeNoise(r);
  w.ground = new Array(W * H); w.deco = new Array(W * H).fill(''); w.meta = {};
  const cx = W / 2, cy = H / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot((x - cx) / (W / 2), (y - cy) / (H / 2));
    const e = Math.min(h(x / 22, y / 22) * 1.15 - d * d * 0.55 + 0.18, 0.48 + d * 0.5);
    const mo = m(x / 16 + 40, y / 16 + 40);
    let t = 'grass';
    if (e < 0.28) t = 'deep'; else if (e < 0.34) t = 'water'; else if (e < 0.38) t = 'sand';
    else if (e > 0.78) t = mo < 0.38 ? 'lava' : 'snow'; else if (e > 0.7) t = 'snow'; else if (e > 0.62) t = 'stone';
    else if (mo > 0.66 && e < 0.47) t = 'swamp'; else if (mo > 0.58) t = 'grass2'; else if (mo < 0.3) t = 'sand';
    w.ground[y * W + x] = t;
    const rr = r(); let o = '';
    if (t === 'grass') o = rr < 0.035 ? 'tree' : rr < 0.06 ? 'flowers' : rr < 0.085 ? 'tallgrass' : rr < 0.092 ? 'rock' : rr < 0.1 ? 'bush' : '';
    else if (t === 'grass2') o = rr < 0.22 ? (r() < 0.5 ? 'tree' : 'pine') : rr < 0.26 ? 'bush' : rr < 0.28 ? 'mushroom' : rr < 0.32 ? 'tallgrass' : '';
    else if (t === 'stone') o = rr < 0.08 ? 'rock' : rr < 0.086 ? 'crystal' : '';
    else if (t === 'snow') o = rr < 0.07 ? 'pine' : rr < 0.08 ? 'rock' : '';
    else if (t === 'sand') o = rr < 0.015 ? 'cactus' : rr < 0.025 ? 'palm' : '';
    else if (t === 'swamp') o = rr < 0.06 ? 'dead' : rr < 0.09 ? 'mushroom' : '';
    w.deco[y * W + x] = o;
  }
  buildVillage(w);
}
// 집 놓기: (ax, ay) = 문이 있는 아래 가운데 칸
function placeHouse(w, ax, ay, kind) { const d = BO[kind]; const hw = (d.fw - 1) >> 1; for (let y = ay - d.fh + 1; y <= ay; y++) for (let x = ax - hw; x <= ax + hw; x++) { setT(w, x, y, null, ''); if (['water', 'deep', 'lava', 'swamp'].includes(w.ground[y * w.W + x])) w.ground[y * w.W + x] = 'grass'; } for (let y = ay - d.fh - 3; y < ay - d.fh + 1; y++) for (let x = ax - hw; x <= ax + hw; x++) { if (x < 0 || y < 0 || x >= w.W || y >= w.H) continue; const o = w.deco[y * w.W + x]; if (o && o !== 'flowers' && o !== 'tallgrass') w.deco[y * w.W + x] = ''; }
  setT(w, ax, ay, null, kind); setT(w, ax, ay + 1, 'path', ''); setT(w, ax - 2, ay + 1, null, 'flowers'); setT(w, ax + 2, ay + 1, null, 'barrel'); }
function setT(w, x, y, t, o) { if (x < 0 || y < 0 || x >= w.W || y >= w.H) return; const i = y * w.W + x; if (t) w.ground[i] = t; if (o !== undefined) w.deco[i] = o; }
function buildVillage(w) {
  const cx = Math.floor(w.W / 2), cy = Math.floor(w.H / 2);
  for (let y = cy - 9; y <= cy + 9; y++) for (let x = cx - 13; x <= cx + 13; x++) setT(w, x, y, 'grass', '');
  // 길
  for (let d = -60; d <= 60; d++) {
    const x = cx + d, y = cy;
    for (const [xx, yy] of [[x, cy], [x, cy + 1], [cx, cy + d], [cx + 1, cy + d]]) {
      if (xx < 1 || yy < 1 || xx >= w.W - 1 || yy >= w.H - 1) continue;
      const g = w.ground[yy * w.W + xx];
      if (g === 'water' || g === 'deep') setT(w, xx, yy, 'bridge', ''); else if (g !== 'lava') setT(w, xx, yy, 'path', '');
    }
    void y;
  }
  placeHouse(w, cx - 8, cy - 4, 'house'); placeHouse(w, cx + 8, cy - 4, 'house2'); placeHouse(w, cx - 8, cy + 7, 'house3');
  // 광장
  for (let y = cy - 3; y <= cy + 4; y++) for (let x = cx - 3; x <= cx + 4; x++) setT(w, x, y, 'path', '');
  setT(w, cx + 3, cy - 3, null, 'well');
  setT(w, cx - 2, cy + 3, null, 'campfire');
  setT(w, cx - 3, cy - 3, null, 'lamp'); setT(w, cx + 4, cy + 4, null, 'lamp');
  setT(w, cx + 3, cy + 3, null, 'sign'); w.meta[(cy + 3) * w.W + cx + 3] = { text: '🏡 행복 마을\n← 서쪽: 숲   동쪽: 평원 →\n밤에는 몬스터가 사나워진대요!' };
  setT(w, cx + 6, cy + 3, 'farm', ''); for (let y = cy + 3; y < cy + 7; y++) for (let x = cx + 6; x < cx + 12; x++) setT(w, x, y, 'farm', (x + y) % 3 === 0 ? 'tallgrass' : '');
  for (let x = cx + 5; x <= cx + 12; x++) { setT(w, x, cy + 2, null, x === cx + 8 ? '' : 'fence'); setT(w, x, cy + 7, null, 'fence'); }
  setT(w, cx + 12, cy - 2, null, 'chest'); w.meta[(cy - 2) * w.W + cx + 12] = { items: [{ id: 'it_potion', n: 3 }], gold: 30 };
}

const BIG_W = 360, BIG_H = 280;
function expandWorld(w, nW, nH) {
  const oW = w.W, oH = w.H, ox = Math.floor((nW - oW) / 2), oy = Math.floor((nH - oH) / 2); const r = rng(w.seed2 || 7777); const h = makeNoise(r), m = makeNoise(r), t2 = makeNoise(r);
  const g = new Array(nW * nH), d = new Array(nW * nH).fill('');
  const moveI = i => { const x = i % oW, y = Math.floor(i / oW); return (y + oy) * nW + x + ox; };
  for (let y = 0; y < nH; y++) for (let x = 0; x < nW; x++) { const I = y * nW + x; const lx = x - ox, ly = y - oy;
    if (lx >= 0 && ly >= 0 && lx < oW && ly < oH) { g[I] = w.ground[ly * oW + lx]; d[I] = w.deco[ly * oW + lx]; continue; }
    // 옛 섬 둘레는 바다, 지도 가장자리도 바다
    const dxr = Math.max(0, ox - x, x - (ox + oW - 1)), dyr = Math.max(0, oy - y, y - (oy + oH - 1)); const dr = Math.hypot(dxr, dyr); const edge = Math.min(x, y, nW - 1 - x, nH - 1 - y);
    let e = h(x / 30, y / 30) * 0.75 + h(x / 11 + 50, y / 11 + 50) * 0.3 + 0.08 - Math.max(0, 1 - dr / 10) * 0.6 - Math.max(0, 1 - edge / 14) * 0.7;
    const mo = m(x / 18 + 40, y / 18 + 40), temp = (y / nH) + (t2(x / 40, y / 40) - 0.5) * 0.25;
    let tt = 'grass';
    if (e < 0.3) tt = 'deep'; else if (e < 0.36) tt = 'water'; else if (e < 0.4) tt = 'sand';
    else if (temp < 0.22) tt = e > 0.72 ? 'ice' : e > 0.62 ? 'stone' : 'snow';
    else if (temp > 0.8) tt = e > 0.74 ? (mo < 0.45 ? 'lava' : 'stone') : e > 0.62 ? 'stone' : (mo < 0.55 ? 'sand' : 'dirt');
    else if (e > 0.75) tt = mo < 0.3 ? 'lava' : 'snow'; else if (e > 0.64) tt = 'stone';
    else if (mo > 0.68 && e < 0.5) tt = 'swamp'; else if (mo > 0.55) tt = 'grass2'; else if (mo < 0.28) tt = 'dirt';
    g[I] = tt; const rr = r(); let o = '';
    if (tt === 'grass') o = rr < 0.04 ? 'tree' : rr < 0.065 ? 'flowers' : rr < 0.09 ? 'tallgrass' : rr < 0.097 ? 'rock' : rr < 0.105 ? 'bush' : '';
    else if (tt === 'grass2') o = rr < 0.24 ? (r() < 0.5 ? 'tree' : 'pine') : rr < 0.28 ? 'bush' : rr < 0.3 ? 'mushroom' : rr < 0.34 ? 'tallgrass' : '';
    else if (tt === 'stone') o = rr < 0.08 ? 'rock' : rr < 0.09 ? 'crystal' : '';
    else if (tt === 'snow') o = rr < 0.08 ? 'pine' : rr < 0.09 ? 'rock' : '';
    else if (tt === 'sand') o = rr < 0.02 ? 'cactus' : rr < 0.03 ? 'palm' : rr < 0.035 ? 'rock' : '';
    else if (tt === 'dirt') o = rr < 0.02 ? 'dead' : rr < 0.04 ? 'rock' : rr < 0.05 ? 'bush' : '';
    else if (tt === 'swamp') o = rr < 0.07 ? 'dead' : rr < 0.1 ? 'mushroom' : '';
    d[I] = o; }
  // 좌표 옮기기
  const meta = {}; for (const [k, v] of Object.entries(w.meta || {})) { if (v && v.warp) v.warp = { x: v.warp.x + ox, y: v.warp.y + oy }; meta[moveI(+k)] = v; } w.meta = meta;
  for (const key of ['built', 'crops']) { const o2 = {}; for (const [k, v] of Object.entries(w[key] || {})) o2[moveI(+k)] = v; w[key] = o2; }
  for (const e of w.regrow || []) e.i = moveI(e.i); for (const e of w.ruins || []) e.i = moveI(e.i);
  for (const c of [w.npcs, w.spawns, w.zones, w.claims]) for (const v of Object.values(c || {})) { v.x += ox; v.y += oy; }
  for (const p of Object.values(w.players || {})) { if (typeof p.x === 'number') { p.x += ox; p.y += oy; } if (p.home) p.home = { x: p.home.x + ox, y: p.home.y + oy }; }
  for (const it of Object.values(w.items || {})) if (it.effect === 'teleport') { it.tx = (+it.tx || 0) + ox; it.ty = (+it.ty || 0) + oy; }
  w.settings.spawnX += ox; w.settings.spawnY += oy; if (w.state) w.state.inv = null;
  w.W = nW; w.H = nH; w.ground = g; w.deco = d;
  decorateNewLands(w, r, { x: ox, y: oy, w: oW, h: oH });
  return { ox, oy };
}
// 새 대륙: 마을 3곳 · 유적 · 다리 길 · 몬스ter 스폰존
function decorateNewLands(w, r, old) {
  const W = w.W, H = w.H; const inOld = (x, y) => x >= old.x - 6 && y >= old.y - 6 && x < old.x + old.w + 6 && y < old.y + old.h + 6;
  const land = (x, y) => { const t = w.ground[y * W + x]; return t && !['deep', 'water', 'lava'].includes(t); };
  const okArea = (cx, cy, rx, ry) => { for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) { if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2 || inOld(x, y) || !land(x, y)) return false; } return true; };
  const find = (pred, rx, ry, tries = 4000) => { for (let k = 0; k < tries; k++) { const x = 10 + Math.floor(r() * (W - 20)), y = 10 + Math.floor(r() * (H - 20)); if (pred(x, y) && okArea(x, y, rx, ry)) return { x, y }; } return null; };
  const road = (ax, ay, bx, by) => { let x = ax, y = ay; let n = 0; while ((x !== bx || y !== by) && n++ < 900) { if (Math.abs(bx - x) > Math.abs(by - y)) x += Math.sign(bx - x); else y += Math.sign(by - y); for (const [xx, yy] of [[x, y], [x + 1, y]]) { if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) continue; const i = yy * W + xx; const t = w.ground[i]; if (BO[w.deco[i]] && (+BO[w.deco[i]].fw > 1)) continue; if (t === 'water' || t === 'deep') { w.ground[i] = 'bridge'; w.deco[i] = ''; } else if (t !== 'lava' && !['path', 'bridge', 'farm'].includes(t)) { w.ground[i] = 'path'; if (!w.built[i]) w.deco[i] = ''; } } } };
  const names = [['❄️ 서리 마을', (x, y) => y < H * 0.3], ['🌵 모래바람 마을', (x, y) => y > H * 0.7], ['🌲 숲속 마을', (x, y) => x < W * 0.3 || x > W * 0.7]];
  const villages = [];
  for (const [nm, pred] of names) { const p = find(pred, 13, 15); if (!p) continue; const { x: cx, y: cy } = p; villages.push(p);
    for (let y = cy - 10; y <= cy + 15; y++) for (let x = cx - 13; x <= cx + 13; x++) { const i = y * W + x; if (['snow', 'ice', 'sand', 'dirt', 'stone', 'swamp', 'grass2'].includes(w.ground[i]) && Math.abs(x - cx) < 12 && y - cy < 15 && cy - y < 9) w.ground[i] = nm.includes('모래') ? 'sand' : nm.includes('서리') ? 'snow' : 'grass'; w.deco[i] = ''; }
    for (let y = cy - 2; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 4; x++) w.ground[y * W + x] = 'path';
    placeHouse(w, cx - 8, cy - 3, nm.includes('서리') ? 'house3' : 'house'); placeHouse(w, cx + 9, cy - 3, 'house2'); placeHouse(w, cx, cy + 14, 'inn'); for (let y = cy + 4; y <= cy + 4; y++) for (let x = cx - 1; x <= cx + 1; x++) w.ground[y * W + x] = 'path';
    setT(w, cx + 3, cy - 2, null, 'well'); setT(w, cx - 2, cy + 2, null, 'campfire'); setT(w, cx - 3, cy - 2, null, 'lamp'); setT(w, cx + 4, cy + 3, null, 'lamp'); setT(w, cx + 2, cy + 3, null, 'sign'); w.meta[(cy + 3) * W + cx + 2] = { text: nm + '\n여행자를 환영합니다!' };
    const zid = uid('zn'); w.zones[zid] = { id: zid, name: nm.replace(/^\S+ /, ''), x: cx - 13, y: cy - 10, w: 27, h: 27, color: '#7ee787', safe: 1, sub: '새 대륙의 마을' }; }
  // 길: 마을 ↔ 옛 섬 중심
  const hc = { x: old.x + Math.floor(old.w / 2), y: old.y + Math.floor(old.h / 2) };
  for (const v of villages) road(v.x, v.y + 1, hc.x, hc.y);
  // 유적 (부서진 석상 · 묘비 · 잔해 · 보물상자)
  for (let k = 0; k < 6; k++) { const p = find(() => true, 4, 4); if (!p) continue; for (let j = 0; j < 14; j++) { const x = p.x + Math.floor(r() * 9) - 4, y = p.y + Math.floor(r() * 9) - 4; const i = y * W + x; w.ground[i] = r() < 0.6 ? 'path' : w.ground[i]; w.deco[i] = ['rubble', 'grave', 'rubble', 'statue', 'crate', ''][Math.floor(r() * 6)]; } const ci = p.y * W + p.x; w.deco[ci] = 'chest'; w.meta[ci] = { items: [{ id: 'it_gem', n: 1 }, { id: 'it_potion', n: 2 }], gold: 120 }; }
  // 스폰존
  const sp = (mon, pred, max, rad = 6, respawn = 18) => { if (!w.monDefs[mon]) return; for (let k = 0; k < 3000; k++) { const x = 5 + Math.floor(r() * (W - 10)), y = 5 + Math.floor(r() * (H - 10)); if (inOld(x, y)) continue; const i = y * W + x; if (!pred(w.ground[i], w.deco[i], x, y)) continue; if (Object.values(w.zones).some(z => x >= z.x - 8 && y >= z.y - 8 && x < z.x + z.w + 8 && y < z.y + z.h + 8)) continue; const id = uid('sp'); w.spawns[id] = { id, mon, x, y, r: rad, max, respawn }; return; } };
  for (let k = 0; k < 4; k++) sp('mo_wolf', g => g === 'grass2', 4); for (let k = 0; k < 3; k++) sp('mo_goblin', g => g === 'grass2' || g === 'dirt', 4);
  for (let k = 0; k < 4; k++) sp('mo_slime', g => g === 'grass', 5); for (let k = 0; k < 3; k++) sp('mo_mush', g => g === 'grass2', 4);
  for (let k = 0; k < 4; k++) sp('mo_snake', g => g === 'sand', 4); for (let k = 0; k < 3; k++) sp('mo_skel', g => g === 'sand' || g === 'dirt', 4);
  for (let k = 0; k < 3; k++) sp('mo_ghost', g => g === 'swamp', 4); for (let k = 0; k < 3; k++) sp('mo_bat', g => g === 'stone' || g === 'snow', 5);
  for (let k = 0; k < 3; k++) sp('mo_imp', g => g === 'stone', 4); sp('mo_dragon', (g, o, x, y) => g === 'stone' && y > H * 0.7, 1, 4, 600); sp('mo_golem', (g, o, x, y) => g === 'snow' && y < H * 0.3, 1, 4, 600);
}
function findSpot(w, pred, r, near, tries = 3000) {
  for (let k = 0; k < tries; k++) {
    let x, y;
    if (near) { const a = r() * Math.PI * 2, d = near.min + r() * (near.max - near.min); x = Math.round(w.W / 2 + Math.cos(a) * d); y = Math.round(w.H / 2 + Math.sin(a) * d); }
    else { x = Math.floor(r() * w.W); y = Math.floor(r() * w.H); }
    if (x < 2 || y < 2 || x >= w.W - 2 || y >= w.H - 2) continue;
    const i = y * w.W + x; if (pred(w.ground[i], w.deco[i])) return { x, y };
  }
  return { x: w.W / 2 + 5, y: w.H / 2 + 5 };
}

function seedContent(w) {
  const I = (id, o) => { w.items[id] = Object.assign({ id, atk: 0, def: 0, hp: 0, spd: 0, heal: 0, price: 10, rarity: 'common', desc: '', effect: '', ranged: 0, cd: 0 }, o); };
  I('it_wsword', { name: '나무 검', img: 'b:sword_wood', type: 'weapon', atk: 3, price: 20, desc: '모험의 시작.' });
  I('it_sword', { name: '철 검', img: 'b:sword', type: 'weapon', atk: 9, price: 120, rarity: 'uncommon' });
  I('it_axe', { name: '거인의 도끼', img: 'b:axe', type: 'weapon', atk: 22, cd: 650, price: 600, rarity: 'epic', desc: '느리지만 묵직하다.' });
  I('it_staff', { name: '불꽃 지팡이', img: 'b:staff', type: 'weapon', atk: 11, ranged: 1, price: 300, rarity: 'rare', desc: '화염구를 날린다.' });
  I('it_bow', { name: '사냥꾼의 활', img: 'b:bow', type: 'weapon', atk: 8, ranged: 1, price: 200, rarity: 'uncommon' });
  I('it_larmor', { name: '가죽 갑옷', img: 'b:armor_leather', type: 'armor', def: 3, price: 40 });
  I('it_armor', { name: '철 갑옷', img: 'b:armor', type: 'armor', def: 9, hp: 20, price: 250, rarity: 'uncommon' });
  I('it_helmet', { name: '철 투구', img: 'b:helmet', type: 'helmet', def: 3, price: 90 });
  I('it_boots', { name: '바람의 장화', img: 'b:boots', type: 'boots', spd: 1.2, def: 1, price: 150, rarity: 'rare', desc: '발걸음이 가볍다.' });
  I('it_ring', { name: '생명의 반지', img: 'b:ring', type: 'accessory', hp: 40, price: 300, rarity: 'rare' });
  I('it_potion', { name: '빨간 포션', img: 'b:potion_r', type: 'consumable', effect: 'heal', heal: 50, price: 15 });
  I('it_bpotion', { name: '힘의 물약', img: 'b:potion_b', type: 'consumable', effect: 'buff_atk', heal: 8, price: 60, desc: '30초간 공격력 증가' });
  I('it_gpotion', { name: '신속의 물약', img: 'b:potion_g', type: 'consumable', effect: 'buff_spd', heal: 2, price: 50, desc: '30초간 이동속도 증가' });
  I('it_apple', { name: '사과', img: 'b:apple', type: 'consumable', effect: 'heal', heal: 18, price: 5 });
  I('it_scroll', { name: '귀환 주문서', img: 'b:scroll', type: 'consumable', effect: 'home', price: 30, desc: '마을로 순간이동' });
  I('it_book', { name: '지혜의 책', img: 'b:book', type: 'consumable', effect: 'exp', heal: 150, price: 200, rarity: 'rare' });
  I('it_gel', { name: '슬라임 젤', img: 'b:gel', type: 'material', price: 3 });
  I('it_bone', { name: '뼈', img: 'b:bone', type: 'material', price: 6 });
  I('it_fur', { name: '늑대 가죽', img: 'b:fur', type: 'material', price: 10 });
  I('it_gem', { name: '빛나는 보석', img: 'b:gem', type: 'material', price: 150, rarity: 'epic' });
  I('it_key', { name: '낡은 열쇠', img: 'b:key', type: 'material', price: 1, desc: '어딘가의 문을 열 것 같다…' });

  const M = (id, o) => { w.monDefs[id] = Object.assign({ id, hp: 20, atk: 4, def: 0, speed: 1.5, exp: 5, gold: 3, aggro: 5, behavior: 'melee', size: 1, boss: 0, fly: 0, night: 0, drops: [] }, o); };
  M('mo_slime', { name: '슬라임', img: 'b:slime', hp: 22, atk: 4, speed: 1.1, exp: 6, gold: 3, behavior: 'passive', drops: [{ item: 'it_gel', chance: 0.6 }, { item: 'it_potion', chance: 0.08 }] });
  M('mo_bat', { name: '박쥐', img: 'b:bat', hp: 14, atk: 5, speed: 3, exp: 7, gold: 2, fly: 1, aggro: 6, drops: [{ item: 'it_apple', chance: 0.2 }] });
  M('mo_wolf', { name: '늑대', img: 'b:wolf', hp: 48, atk: 9, def: 2, speed: 2.6, exp: 16, gold: 6, aggro: 6, drops: [{ item: 'it_fur', chance: 0.5 }, { item: 'it_gpotion', chance: 0.05 }] });
  M('mo_goblin', { name: '고블린', img: 'b:goblin', hp: 70, atk: 12, def: 4, speed: 2, exp: 28, gold: 15, drops: [{ item: 'it_sword', chance: 0.05 }, { item: 'it_potion', chance: 0.2 }, { item: 'it_key', chance: 0.03 }] });
  M('mo_skel', { name: '해골 궁수', img: 'b:skeleton', hp: 80, atk: 13, def: 5, speed: 1.6, exp: 35, gold: 18, behavior: 'ranged', aggro: 8, drops: [{ item: 'it_bone', chance: 0.6 }, { item: 'it_bow', chance: 0.04 }] });
  M('mo_ghost', { name: '유령', img: 'b:ghost', hp: 60, atk: 14, def: 0, speed: 1.8, exp: 40, gold: 20, fly: 1, night: 1, aggro: 7, drops: [{ item: 'it_bpotion', chance: 0.15 }, { item: 'it_book', chance: 0.03 }] });
  M('mo_golem', { name: '고대 골렘', img: 'b:golem', hp: 900, atk: 28, def: 12, speed: 1.1, exp: 600, gold: 400, size: 2.6, boss: 1, aggro: 7, drops: [{ item: 'it_gem', chance: 1 }, { item: 'it_axe', chance: 0.35 }, { item: 'it_ring', chance: 0.3 }, { item: 'it_staff', chance: 0.3 }] });

  const r = rng(Date.now() & 0xffff);
  const S = (mon, pred, near, max, rad = 5, respawn = 15) => { const p = findSpot(w, pred, r, near); const id = uid('sp'); w.spawns[id] = { id, mon, x: p.x, y: p.y, r: rad, max, respawn }; };
  const land = g => g === 'grass' || g === 'dirt' || g === 'path';
  for (let k = 0; k < 4; k++) S('mo_slime', (g, o) => g === 'grass' && !o, { min: 14, max: 26 }, 4);
  for (let k = 0; k < 3; k++) S('mo_bat', (g, o) => (g === 'grass2' || g === 'swamp') && !o, null, 3);
  for (let k = 0; k < 3; k++) S('mo_wolf', (g, o) => g === 'grass2' && !o, { min: 22, max: 50 }, 3);
  for (let k = 0; k < 3; k++) S('mo_goblin', (g, o) => (land(g) || g === 'sand') && !o, { min: 30, max: 60 }, 3);
  for (let k = 0; k < 3; k++) S('mo_skel', (g, o) => (g === 'stone' || g === 'snow') && !o, null, 3);
  for (let k = 0; k < 2; k++) S('mo_ghost', (g, o) => (g === 'swamp' || g === 'grass2') && !o, null, 3);
  S('mo_golem', (g, o) => (g === 'stone' || g === 'snow') && !o, { min: 35, max: 70 }, 1, 3, 300);

  const cx = Math.floor(w.W / 2), cy = Math.floor(w.H / 2);
  const N = (id, o) => { w.npcs[id] = Object.assign({ id, lines: [], shop: [], quest: null }, o); };
  N('np_elder', { name: '촌장 할아버지', img: 'b:elder', x: cx - 1, y: cy - 1, lines: ['어서 오게, 젊은 모험가여.', '요즘 마을 밖 슬라임들이 밭을 망치고 있다네…'], quest: { mon: 'mo_slime', count: 8, text: '슬라임 8마리를 처치해 주게!', rItem: 'it_sword', rGold: 60, rExp: 60 } });
  N('np_merchant', { name: '떠돌이 상인', img: 'b:merchant', x: cx + 2, y: cy + 1, lines: ['싸다 싸! 골라 골라~'], shop: ['it_potion', 'it_apple', 'it_scroll', 'it_bpotion', 'it_gpotion', 'it_wsword', 'it_larmor'] });
  N('np_smith', { name: '대장장이', img: 'b:smith', x: cx + 7, y: cy - 2, lines: ['좋은 쇠는 좋은 모험을 만들지.'], shop: ['it_sword', 'it_armor', 'it_helmet', 'it_boots', 'it_bow'] });
  N('np_guard', { name: '경비병', img: 'b:guard', x: cx - 4, y: cy + 1, lines: ['숲의 늑대들이 점점 늘고 있어.', '동쪽 산 어딘가에 거대한 골렘이 잠들어 있다는 소문이…'], quest: { mon: 'mo_wolf', count: 5, text: '늑대 5마리를 잡아주면 반지를 주지.', rItem: 'it_ring', rGold: 100, rExp: 120 } });

  const zid = uid('zn'); w.zones[zid] = { id: zid, name: '행복 마을', x: cx - 13, y: cy - 9, w: 27, h: 19, color: '#7ee787', safe: 1 };
}

function seedSkills(w) {
  const K = (id, o) => { w.skills[id] = Object.assign({ id, lv: 1, r: 1.5, range: 6, cd: 5, pow: 1.5, speed: 10, pierce: 0, color: '#ffffff', desc: '', anims: {} }, o); };
  K('sk_spin', { name: '회전 베기', icon: 'b:sword', kind: 'aoe', pow: 1.6, r: 2, cd: 4, color: '#ffffff', desc: '주변 적을 한 바퀴 베어요' });
  K('sk_fire', { name: '화염구', icon: 'b:staff', kind: 'proj', pow: 2.2, r: 0.5, range: 9, speed: 10, cd: 2, color: '#ff7a2a', desc: '불덩이를 날려요' });
  K('sk_quake', { name: '대지 강타', icon: 'b:hammer', kind: 'target', pow: 2.8, r: 2.2, range: 6, cd: 8, color: '#d8a85a', lv: 3, desc: '조준한 곳의 땅을 내려쳐요' });
  K('sk_dash', { name: '질풍 돌진', icon: 'b:boots', kind: 'dash', pow: 1.3, range: 5, cd: 5, color: '#7ae0ff', desc: '앞으로 돌진하며 베어요' });
  K('sk_heal', { name: '치유의 빛', icon: 'b:heart', kind: 'heal', pow: 40, cd: 12, color: '#7aff9a', desc: '최대 체력의 40% 회복' });
  K('sk_rage', { name: '광폭화', icon: 'b:potion_r', kind: 'buff', pow: 20, cd: 40, color: '#ff4a4a', desc: '20초간 공격력 대폭 증가' });
  K('sk_ice', { name: '얼음 창', icon: 'b:spear', kind: 'proj', pow: 1.8, r: 0.4, range: 11, speed: 13, pierce: 1, cd: 3, color: '#7ae0ff', lv: 5, desc: '적을 꿰뚫는 얼음 창' });
  const books = [];
  for (const sk of Object.values(w.skills)) { const id = 'it_sb_' + sk.id.slice(3); books.push(id); w.items[id] = { id, name: `스킬북: ${sk.name}`, img: 'b:book', type: 'skillbook', skill: sk.id, atk: 0, def: 0, hp: 0, spd: 0, heal: 0, price: 80 + sk.lv * 60, rarity: sk.lv >= 5 ? 'epic' : sk.lv >= 3 ? 'rare' : 'uncommon', desc: sk.desc, effect: '', ranged: 0, cd: 0, anims: {} }; }
  const sx = w.settings ? w.settings.spawnX : Math.floor(w.W / 2), sy = w.settings ? w.settings.spawnY : Math.floor(w.H / 2);
  w.npcs.np_wizard = { id: 'np_wizard', name: '마법사 멀린', img: 'b:wizard', x: sx + 2, y: sy - 6, lines: ['스킬북을 읽으면 기술을 배울 수 있지.', 'Z·X·C·V 키로 배운 기술을 쓸 수 있다네.'], shop: books, quest: null, anims: {} };
  if (w.monDefs.mo_golem) { w.monDefs.mo_golem.skill = 'sk_quake'; w.monDefs.mo_golem.skillCd = 6; }
  w.ver = 2;
}

function seedMMO(w) {
  const I = (id, o) => { if (!w.items[id]) w.items[id] = Object.assign({ id, atk: 0, def: 0, hp: 0, spd: 0, heal: 0, price: 5, rarity: 'common', desc: '', effect: '', ranged: 0, cd: 0, anims: {} }, o); };
  I('it_wood', { name: '나무', img: 'b:wood', type: 'material', price: 4 }); I('it_stone', { name: '돌', img: 'b:stone', type: 'material', price: 4 });
  I('it_iron', { name: '철광석', img: 'b:iron', type: 'material', price: 25, rarity: 'uncommon' }); I('it_herb', { name: '약초', img: 'b:herb', type: 'material', price: 6 });
  I('it_berry', { name: '산딸기', img: 'b:berry', type: 'consumable', effect: 'heal', heal: 10, price: 3 }); I('it_seed', { name: '밀 씨앗', img: 'b:seed', type: 'seed', yield: 'it_wheat', price: 5, desc: '밭에 심으면 자라요 (비 오면 두 배 빨리)' });
  I('it_wheat', { name: '밀', img: 'b:wheat', type: 'material', price: 8 }); I('it_bread', { name: '빵', img: 'b:bread', type: 'consumable', effect: 'heal', heal: 70, price: 30 });
  const B = (id, name, place, price, desc = '', hits = 3) => I(id, { name, img: place.startsWith('tile:') ? 't:' + place.slice(5) : 'o:' + place, type: 'block', place, price, desc, hits });
  B('it_b_wwall', '나무 벽', 'wwall', 8); B('it_b_swall', '돌 벽', 'swall', 12, '', 6); B('it_b_floor', '나무 바닥', 'tile:wood', 4); B('it_b_sfloor', '돌 바닥', 'tile:path', 4);
  B('it_b_bridge', '다리 판자', 'tile:bridge', 10, '물 위에 놓으면 길이 생겨요'); B('it_b_farm', '밭', 'tile:farm', 3, '씨앗을 심을 수 있어요'); B('it_b_fence', '울타리', 'fence', 4); B('it_b_door', '문', 'door', 10);
  B('it_b_torch', '횃불', 'torch', 5); B('it_b_campfire', '모닥불', 'campfire', 15, '요리 제작대 + 회복'); B('it_b_storage', '보관함', 'storage', 60, '물건 20칸 보관 (내 땅 밖이면 털릴 수 있어요!)');
  B('it_b_bed', '침대', 'bed', 50, '조사하면 부활 지점이 돼요'); B('it_b_sign', '표지판', 'sign', 8); B('it_b_stall', '노점', 'stall', 120, '내가 없어도 물건을 팔아줘요'); B('it_b_flag', '영토 깃발', 'flag', 300, '주변 11×11칸이 내 땅이 돼요 (1인 1개)', 8);
  B('it_b_workbench', '작업대', 'workbench', 30); B('it_b_anvil', '모루', 'anvil', 120, '', 6); B('it_b_lamp', '가로등', 'lamp', 40); B('it_b_table', '탁자', 'table', 15);
  const RC = (id, out, ins, st = '', n = 1) => { w.recipes[id] = { id, out, n, ins: ins.map(([i, k]) => ({ id: i, n: k })), st }; };
  RC('rc_wwall', 'it_b_wwall', [['it_wood', 2]]); RC('rc_swall', 'it_b_swall', [['it_stone', 2]]); RC('rc_floor', 'it_b_floor', [['it_wood', 1]], '', 2); RC('rc_sfloor', 'it_b_sfloor', [['it_stone', 1]], '', 2);
  RC('rc_bridge', 'it_b_bridge', [['it_wood', 2]]); RC('rc_farm', 'it_b_farm', [['it_wood', 1], ['it_stone', 1]], '', 2); RC('rc_fence', 'it_b_fence', [['it_wood', 1]], '', 2); RC('rc_door', 'it_b_door', [['it_wood', 3]]);
  RC('rc_torch', 'it_b_torch', [['it_wood', 1], ['it_herb', 1]], '', 2); RC('rc_campfire', 'it_b_campfire', [['it_wood', 3], ['it_stone', 2]]); RC('rc_sign', 'it_b_sign', [['it_wood', 2]]);
  RC('rc_workbench', 'it_b_workbench', [['it_wood', 5]]); RC('rc_storage', 'it_b_storage', [['it_wood', 6], ['it_iron', 1]], 'workbench'); RC('rc_bed', 'it_b_bed', [['it_wood', 4], ['it_fur', 2]], 'workbench');
  RC('rc_stall', 'it_b_stall', [['it_wood', 8], ['it_iron', 2]], 'workbench'); RC('rc_table', 'it_b_table', [['it_wood', 3]], 'workbench'); RC('rc_anvil', 'it_b_anvil', [['it_iron', 5], ['it_stone', 5]], 'workbench');
  RC('rc_lamp', 'it_b_lamp', [['it_iron', 2], ['it_gem', 1]], 'anvil'); RC('rc_flag', 'it_b_flag', [['it_wood', 6], ['it_gem', 1], ['it_fur', 1]], 'workbench');
  RC('rc_sword', 'it_sword', [['it_iron', 4], ['it_wood', 1]], 'anvil'); RC('rc_armor', 'it_armor', [['it_iron', 8], ['it_fur', 2]], 'anvil'); RC('rc_helmet', 'it_helmet', [['it_iron', 3]], 'anvil'); RC('rc_axe', 'it_axe', [['it_iron', 10], ['it_gem', 2], ['it_wood', 3]], 'anvil');
  RC('rc_bow', 'it_bow', [['it_wood', 4], ['it_fur', 1]], 'workbench'); RC('rc_wsword', 'it_wsword', [['it_wood', 3]]); RC('rc_larmor', 'it_larmor', [['it_fur', 3]], 'workbench');
  RC('rc_potion', 'it_potion', [['it_herb', 2], ['it_berry', 1]], 'campfire'); RC('rc_bread', 'it_bread', [['it_wheat', 3]], 'campfire'); RC('rc_scroll', 'it_scroll', [['it_herb', 2], ['it_berry', 2]], 'workbench'); RC('rc_seed', 'it_seed', [['it_wheat', 1]], '', 2);
  const sx = w.settings.spawnX, sy = w.settings.spawnY - 1;
  const put = (x, y, o, meta) => { const i = y * w.W + x; if (x < 0 || y < 0 || x >= w.W || y >= w.H) return; w.deco[i] = o; if (meta) w.meta[i] = meta; };
  w.projects.pj_torch = { id: 'pj_torch', name: '축복의 횃불', desc: '마을 사람들이 힘을 모아 축복의 횃불을 밝히면, 한 시간 동안 모두가 더 많은 경험과 전리품을 얻어요.', need: [{ id: 'it_wood', n: 120 }, { id: 'it_stone', n: 60 }, { id: 'it_herb', n: 30 }], have: {}, contrib: {}, done: false, repeat: 1, eff: { type: 'buff', exp: 1.5, drop: 1.5, min: 60 } };
  put(sx, sy - 2, 'board', { project: 'pj_torch' }); put(sx - 3, sy + 4, 'monument'); put(sx + 9, sy - 1, 'anvil'); put(sx + 10, sy - 1, 'workbench'); put(sx - 2, sy - 2, 'workbench');
  w.npcs.np_builder = { id: 'np_builder', name: '건축가 바브', img: 'b:farmer', x: sx - 5, y: sy + 2, lines: ['나무와 돌을 모으면 무엇이든 지을 수 있지!', 'B 키로 건축, F 키로 제작이야. 작업대 근처에서만 만들 수 있는 것도 있어.', '영토 깃발을 꽂으면 그 땅은 네 거야. 깃발 없는 집은… 누가 부숴도 할 말 없지.'], shop: ['it_seed', 'it_b_farm', 'it_b_torch', 'it_b_workbench', 'it_b_floor', 'it_b_wwall'], quest: null, anims: {} };
  w.ver = 3;
}

function defaultWorld(seed = 1234) {
  const w = { ver: 1, W: 160, H: 120, ground: [], deco: [], meta: {}, tileDefs: {}, objDefs: {}, monDefs: {}, items: {}, npcs: {}, spawns: {}, zones: {}, skills: {}, skins: {}, recipes: {}, projects: {}, objOver: {}, tileOver: {}, claims: {}, built: {}, crops: {}, regrow: [], market: {}, eco: {}, chron: [], firsts: {}, ruins: [], state: { threat: 20, inv: null, buff: null, looted: 0 },
    settings: { pvp: 'flag', respawnMul: 0.7, spawnX: 80, spawnY: 61, weather: 'clear', time: 'cycle', dayLen: 12, expMul: 1, dropMul: 1, goldMul: 1, motd: '행복한 픽셀 월드에 오신 걸 환영해요!', worldName: '픽셀 크래프트 월드' }, players: {} };
  generate(w, seed); seedContent(w); seedSkills(w); seedMMO(w); w.seed2 = seed + 1; return w;
}

// ---------------- 저장 / 불러오기 ----------------
// 저장소 우선순위: MONGODB_URI(MongoDB Atlas 등) → DATABASE_URL(Render Postgres 등) → 로컬 파일
// Render 무료 플랜은 파일이 재시작/잠들기 때 사라지므로 DB 사용을 권장해요.
const MONGODB_URI = process.env.MONGODB_URI || '';
const DATABASE_URL = process.env.DATABASE_URL || '';
const STORE = MONGODB_URI ? 'mongo' : DATABASE_URL ? 'postgres' : 'file';
const CHUNK = 4 * 1024 * 1024; // MongoDB 문서 크기 제한(16MB) 때문에 4MB씩 나눠 저장
let db = null;
async function dbConnect() {
  if (STORE === 'mongo') { const { MongoClient } = require('mongodb'); const cl = new MongoClient(MONGODB_URI); await cl.connect(); db = cl.db(process.env.MONGODB_DB || 'pixelcraft').collection('world'); }
  else if (STORE === 'postgres') { const { Pool } = require('pg'); const ssl = /localhost|127\.0\.0\.1/.test(DATABASE_URL) ? false : { rejectUnauthorized: false }; db = new Pool({ connectionString: DATABASE_URL, ssl, max: 3 }); await db.query('CREATE TABLE IF NOT EXISTS pcw_world (id TEXT PRIMARY KEY, data TEXT NOT NULL, saved_at TIMESTAMPTZ DEFAULT now())'); }
}
async function dbLoad() {
  if (STORE === 'mongo') { const meta = await db.findOne({ _id: 'meta' }); if (!meta) return null; const parts = await db.find({ _id: { $regex: '^chunk_' + meta.gen + '_' } }).toArray(); parts.sort((a, b) => a.i - b.i); if (parts.length !== meta.n) throw new Error('DB 조각 수가 맞지 않아요'); return parts.map(p => p.data).join(''); }
  if (STORE === 'postgres') { const r = await db.query("SELECT data FROM pcw_world WHERE id = 'world'"); return r.rows[0] ? r.rows[0].data : null; }
  return null;
}
async function dbSave(json) {
  if (STORE === 'mongo') { const gen = Date.now().toString(36); const n = Math.max(1, Math.ceil(json.length / CHUNK)); const docs = []; for (let i = 0; i < n; i++) docs.push({ _id: `chunk_${gen}_${i}`, i, data: json.slice(i * CHUNK, (i + 1) * CHUNK) });
    await db.insertMany(docs); const old = await db.findOne({ _id: 'meta' }); await db.updateOne({ _id: 'meta' }, { $set: { gen, n, t: new Date() } }, { upsert: true }); // 새 조각을 다 쓴 뒤 교체 → 저장 중 꺼져도 이전 저장본이 안전
    if (old) await db.deleteMany({ _id: { $regex: '^chunk_' + old.gen + '_' } }); }
  else if (STORE === 'postgres') await db.query("INSERT INTO pcw_world (id, data, saved_at) VALUES ('world', $1, now()) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, saved_at = now()", [json]);
}
function seedQuests(w) {
  const add = (nid, q) => { const n = w.npcs[nid]; if (!n) return; migrateNpcQuest(n); if (!n.quests.some(x => x.id === q.id)) n.quests.push(Object.assign({ prog: '', doneText: '고마워!', req: { lv: 1, after: '' }, rewards: { items: [], gold: 0, exp: 0, karma: 0, skill: '', skin: '' }, repeat: 0 }, q)); };
  add('np_builder', { id: 'q_wood', title: '첫 번째 집', text: '집을 지으려면 나무가 필요해. 나무 20개만 구해다 줄래? 나무를 공격하면 얻을 수 있어.', prog: '나무는 숲에서 나무를 때리면 나와!', objs: [{ type: 'item', item: 'it_wood', n: 20, take: 1 }], rewards: { items: [{ id: 'it_b_workbench', n: 1 }, { id: 'it_b_wwall', n: 10 }], gold: 80, exp: 60, karma: 2, skill: '', skin: '' } });
  add('np_builder', { id: 'q_stone', title: '튼튼한 벽', text: '이번엔 돌 15개랑 철광석 2개를 부탁해. 바위를 부수면 나와.', req: { lv: 1, after: 'q_wood' }, objs: [{ type: 'item', item: 'it_stone', n: 15, take: 1 }, { type: 'item', item: 'it_iron', n: 2, take: 1 }], rewards: { items: [{ id: 'it_b_swall', n: 12 }, { id: 'it_b_storage', n: 1 }], gold: 150, exp: 120, karma: 2, skill: '', skin: '' } });
  add('np_merchant', { id: 'q_fur', title: '가죽 장사', text: '늑대 가죽 5장을 구해 오면 좋은 장화를 주지!', objs: [{ type: 'item', item: 'it_fur', n: 5, take: 1 }], rewards: { items: [{ id: 'it_boots', n: 1 }], gold: 50, exp: 80, karma: 0, skill: '', skin: '' }, repeat: 0 });
  add('np_elder', { id: 'q_tour', title: '마을 한 바퀴', text: '마을 사람들과 인사는 했나? 대장장이와 마법사에게 인사하고 오게.', req: { lv: 1, after: '' }, objs: [{ type: 'talk', npc: 'np_smith', n: 1 }, { type: 'talk', npc: 'np_wizard', n: 1 }], rewards: { items: [{ id: 'it_potion', n: 3 }], gold: 30, exp: 30, karma: 1, skill: '', skin: '' } });
  add('np_guard', { id: 'q_golem', title: '골렘의 전설', text: '레벨 5가 되면 동쪽 산의 고대 골렘을 쓰러뜨려 다오.', req: { lv: 5, after: '' }, objs: [{ type: 'level', lv: 5, n: 1 }, { type: 'kill', mon: 'mo_golem', n: 1 }], rewards: { items: [{ id: 'it_gem', n: 3 }], gold: 500, exp: 400, karma: 5, skill: 'sk_quake', skin: '' } });
  w.ver = 4;
}
function seedV5(w) {
  const I = (id, o) => { if (!w.items[id]) w.items[id] = Object.assign({ id, atk: 0, def: 0, hp: 0, spd: 0, heal: 0, price: 5, rarity: 'common', desc: '', effect: '', ranged: 0, cd: 0, anims: {} }, o); };
  const B = (id, name, place, price, desc = '', hits = 3) => I(id, { name, img: 'o:' + place, type: 'block', place, price, desc, hits });
  I('it_rawmeat', { name: '날고기', img: 'b:meat', type: 'material', price: 6, desc: '굽거나 끓이면 훨씬 맛있어요' });
  I('it_shroom', { name: '버섯', img: 'b:mushroom', type: 'material', price: 4 });
  I('it_fish', { name: '생선', img: 'b:fish', type: 'material', price: 8 });
  I('it_salmon', { name: '연어', img: 'b:fish', type: 'material', price: 20, rarity: 'uncommon' });
  I('it_goldfish', { name: '황금 잉어', img: 'b:fish', type: 'material', price: 250, rarity: 'epic', desc: '밤에만 아주 드물게 잡혀요' });
  I('it_boot', { name: '낡은 장화', img: 'b:boots', type: 'material', price: 1, desc: '꽝…' });
  I('it_bottle', { name: '빈 병', img: 'b:potion_b', type: 'material', price: 3 });
  I('it_cloth', { name: '천', img: 'b:scroll', type: 'material', price: 15 });
  I('it_ingot', { name: '철 주괴', img: 'b:ore', type: 'material', price: 40, rarity: 'uncommon' });
  I('it_rod', { name: '낚싯대', img: 'b:staff', type: 'consumable', effect: 'fish', rodPow: 1, price: 40, desc: '물가에서 사용하면 낚시를 해요 (닳지 않아요)' });
  I('it_rod2', { name: '고급 낚싯대', img: 'b:spear', type: 'consumable', effect: 'fish', rodPow: 2, price: 300, rarity: 'rare', desc: '두 배 빨리 낚여요' });
  const F = (id, name, img, heal, o) => I(id, Object.assign({ name, img, type: 'consumable', effect: 'food', heal, fDur: 120 }, o));
  F('it_steak', '스테이크', 'b:meat', 40, { fAtk: 4, fDur: 180, price: 25, desc: '공격력 +4 (3분)' });
  F('it_grillfish', '생선 구이', 'b:fish', 35, { regen: 1, fDur: 120, price: 20, desc: '초당 체력 +1 (2분)' });
  F('it_stew', '생선 스튜', 'b:potion_r', 60, { regen: 2, fDef: 3, fDur: 240, price: 60, rarity: 'uncommon', desc: '초당 체력 +2, 방어 +3 (4분)' });
  F('it_soup', '버섯 수프', 'b:potion_g', 30, { fMhp: 30, fDur: 300, price: 30, desc: '최대 체력 +30 (5분)' });
  F('it_pie', '베리 파이', 'b:bread', 50, { fSpd: 0.8, fDur: 180, price: 40, desc: '이동속도 ↑ (3분)' });
  F('it_feast', '용사의 만찬', 'b:crown', 200, { fAtk: 10, fDef: 8, fMhp: 80, regen: 3, fDur: 600, price: 400, rarity: 'epic', desc: '모든 능력치 크게 ↑ (10분)' });
  I('it_elixir', { name: '엘릭서', img: 'b:potion_p', type: 'consumable', effect: 'full', price: 200, rarity: 'rare', desc: '체력을 모두 회복' });
  I('it_cleanse', { name: '해독제', img: 'b:potion_b', type: 'consumable', effect: 'cleanse', heal: 10, price: 25, desc: '음식 효과를 지워요' });
  I('it_silkarmor', { name: '천 갑옷', img: 'b:armor_leather', type: 'armor', def: 6, spd: 0.4, price: 120, rarity: 'uncommon' });
  B('it_b_pot', '요리솥', 'pot', 40, '요리 제작대'); B('it_b_furnace', '용광로', 'furnace', 90, '제련 제작대', 6); B('it_b_alchemy', '연금술대', 'alchemy', 90, '연금술 제작대'); B('it_b_loom', '베틀', 'loom', 50, '재봉 제작대');
  const RC = (id, out, ins, st, cat, o = {}) => { if (!w.recipes[id]) w.recipes[id] = Object.assign({ id, out, n: 1, ins: ins.map(([i, k]) => ({ id: i, n: k })), st, cat, time: 0, chance: 100, great: 0, lv: 0, mlv: 0, exp: 0, mexp: 5, learn: 0, keepFail: 0, extra: [] }, o); };
  RC('rc_pot', 'it_b_pot', [['it_iron', 2], ['it_stone', 3]], 'workbench', 'build'); RC('rc_furnace', 'it_b_furnace', [['it_stone', 20], ['it_iron', 2]], 'workbench', 'build');
  RC('rc_alchemy', 'it_b_alchemy', [['it_wood', 8], ['it_gem', 1], ['it_herb', 5]], 'workbench', 'build'); RC('rc_loom', 'it_b_loom', [['it_wood', 10]], 'workbench', 'build');
  RC('rc_rod', 'it_rod', [['it_wood', 3], ['it_fur', 1]], 'workbench', 'craft');
  RC('rc_steak', 'it_steak', [['it_rawmeat', 1]], 'campfire', 'cook', { time: 2, great: 10, exp: 2 });
  RC('rc_grillfish', 'it_grillfish', [['it_fish', 1]], 'campfire', 'cook', { time: 2, great: 10, exp: 2 });
  RC('rc_stew', 'it_stew', [['it_fish', 2], ['it_shroom', 1], ['it_herb', 1]], 'pot', 'cook', { time: 4, great: 8, exp: 6, mexp: 8 });
  RC('rc_soup', 'it_soup', [['it_shroom', 3], ['it_herb', 1]], 'pot', 'cook', { time: 3, great: 8, exp: 4 });
  RC('rc_pie', 'it_pie', [['it_wheat', 2], ['it_berry', 4]], 'pot', 'cook', { time: 4, great: 8, exp: 5 });
  RC('rc_feast', 'it_feast', [['it_steak', 2], ['it_stew', 1], ['it_pie', 1], ['it_goldfish', 1]], 'pot', 'cook', { time: 10, chance: 70, mlv: 3, exp: 120, mexp: 40, learn: 1 });
  RC('rc_ingot', 'it_ingot', [['it_iron', 2]], 'furnace', 'smith', { time: 3, exp: 3, extra: [{ id: 'it_stone', n: 1, chance: 30 }] });
  RC('rc_bottle', 'it_bottle', [['it_stone', 2]], 'furnace', 'smith', { n: 2, time: 2 });
  RC('rc_elixir', 'it_elixir', [['it_bottle', 1], ['it_gem', 1], ['it_herb', 4]], 'alchemy', 'alchemy', { time: 6, chance: 60, keepFail: 1, exp: 30, mexp: 15 });
  RC('rc_cleanse', 'it_cleanse', [['it_bottle', 1], ['it_herb', 2]], 'alchemy', 'alchemy', { time: 2, chance: 90 });
  RC('rc_cloth', 'it_cloth', [['it_fur', 2]], 'loom', 'tailor', { time: 3 });
  RC('rc_silkarmor', 'it_silkarmor', [['it_cloth', 5], ['it_ingot', 1]], 'loom', 'tailor', { time: 6, chance: 85, mlv: 1, exp: 25 });
  I('it_book_feast', { name: '요리책: 용사의 만찬', img: 'b:book', type: 'consumable', effect: 'learn', learn: ['rc_feast'], price: 500, rarity: 'rare', desc: '읽으면 [용사의 만찬] 레시피를 배워요' });
  if (w.monDefs.mo_wolf) { const d = w.monDefs.mo_wolf; d.drops = d.drops || []; if (!d.drops.some(x => x.item === 'it_rawmeat')) d.drops.push({ item: 'it_rawmeat', chance: 0.6 }); }
  if (w.npcs.np_merchant) { const sh = w.npcs.np_merchant.shop = w.npcs.np_merchant.shop || []; for (const x of ['it_rod', 'it_book_feast', 'it_bottle']) if (!sh.includes(x)) sh.push(x); }
  w.settings.fishTable = w.settings.fishTable || [{ id: 'it_fish', n: 1, chance: 60, lv: 0, night: 0 }, { id: 'it_salmon', n: 1, chance: 18, lv: 3, night: 0 }, { id: 'it_boot', n: 1, chance: 15, lv: 0, night: 0 }, { id: 'it_goldfish', n: 1, chance: 2, lv: 0, night: 1 }, { id: 'it_gem', n: 1, chance: 1, lv: 5, night: 0 }];
  for (const r of Object.values(w.recipes)) { if (!r.cat) r.cat = /^it_b_/.test(r.out) ? 'build' : r.st === 'campfire' ? 'cook' : r.st === 'anvil' ? 'smith' : 'craft'; }
  const sx = w.settings.spawnX, sy = w.settings.spawnY - 1; const put = (x, y, o) => { const i = y * w.W + x; if (x < 0 || y < 0 || x >= w.W || y >= w.H || w.deco[i]) return; w.deco[i] = o; };
  put(sx + 11, sy - 1, 'furnace'); put(sx - 4, sy - 2, 'pot'); put(sx + 8, sy + 3, 'alchemy'); put(sx - 6, sy - 2, 'loom');
  if (w.settings.pvp === 'off') w.settings.pvp = 'flag';
  w.ver = 5;
}
function seedV6(w) {
  const M = (id, o) => { if (!w.monDefs[id]) w.monDefs[id] = Object.assign({ id, hp: 20, atk: 4, def: 0, speed: 1.5, exp: 5, gold: 3, aggro: 5, behavior: 'melee', size: 1, boss: 0, fly: 0, night: 0, drops: [] }, o); };
  M('mo_mush', { name: '버섯돌이', img: 'b:mushroom', hp: 55, atk: 9, def: 3, speed: 1.4, exp: 20, gold: 8, aggro: 5, drops: [{ item: 'it_shroom', chance: 0.7 }, { item: 'it_herb', chance: 0.3 }] });
  M('mo_snake', { name: '모래 독사', img: 'b:snake', hp: 65, atk: 14, def: 2, speed: 2.4, exp: 26, gold: 10, aggro: 6, drops: [{ item: 'it_rawmeat', chance: 0.3 }, { item: 'it_gem', chance: 0.02 }] });
  M('mo_imp', { name: '임프', img: 'b:imp', hp: 95, atk: 18, def: 5, speed: 2.2, exp: 48, gold: 25, behavior: 'ranged', aggro: 8, drops: [{ item: 'it_bpotion', chance: 0.2 }, { item: 'it_ingot', chance: 0.1 }] });
  M('mo_dragon', { name: '화산 드래곤', img: 'b:dragon', hp: 2600, atk: 45, def: 18, speed: 1.6, exp: 2000, gold: 1500, size: 2.2, boss: 1, aggro: 9, behavior: 'ranged', drops: [{ item: 'it_gem', chance: 1 }, { item: 'it_ring', chance: 0.5 }, { item: 'it_feast', chance: 0.5 }] });
  // 옛 벽돌 집 → 진짜 집으로
  const cx = Math.floor(w.W / 2), cy = Math.floor(w.H / 2); let k = 0;
  for (const [hx, hy] of [[cx - 11, cy - 8], [cx + 5, cy - 8], [cx - 11, cy + 3]]) { const i0 = hy * w.W + hx; if (w.ground[i0] !== 'roof' && w.ground[i0 + w.W * 2] !== 'brick') continue;
    for (let y = hy; y < hy + 5; y++) for (let x = hx; x < hx + 6; x++) { const i = y * w.W + x; if (['roof', 'brick', 'wood'].includes(w.ground[i])) w.ground[i] = 'grass'; if (w.deco[i] === 'door') w.deco[i] = ''; }
    placeHouse(w, hx + 3, hy + 4, ['house', 'house2', 'house3'][k++ % 3]); }
  w.ver = 6;
}
function normalizeWorld(w) {
  for (const k of ['meta', 'tileDefs', 'objDefs', 'monDefs', 'items', 'npcs', 'spawns', 'zones', 'players', 'skills', 'skins', 'recipes', 'projects', 'claims', 'built', 'crops', 'market', 'eco', 'firsts', 'objOver', 'tileOver', 'music', 'musicData']) w[k] = w[k] || {};
  for (const k of ['regrow', 'chron', 'ruins']) w[k] = w[k] || [];
  w.state = w.state || { threat: 20, inv: null, buff: null, looted: 0 }; w.state.inv = null;
  if ((w.ver || 1) < 2) seedSkills(w);
  if ((w.ver || 1) < 3) seedMMO(w);
  for (const n of Object.values(w.npcs)) migrateNpcQuest(n);
  for (const p of Object.values(w.players)) { p.quests = p.quests || {}; for (const [k, v] of Object.entries(p.quests)) if (w.npcs[k] && v && v.n !== undefined) { p.quests[k + '_q'] = { k: [v.n], done: !!v.done }; delete p.quests[k]; } }
  if ((w.ver || 1) < 4) seedQuests(w);
  if ((w.ver || 1) < 5) seedV5(w);
  if ((w.ver || 1) < 6) seedV6(w);
  w.qglobal = w.qglobal || {};
  if (w.W < BIG_W && !w.noExpand) { expandWorld(w, BIG_W, BIG_H); w.expanded = Date.now(); }
  if (!w.settings.pvp) w.settings.pvp = 'flag'; if (w.settings.maxClaims == null) w.settings.maxClaims = 1; if (w.items.it_b_flag) w.items.it_b_flag.desc = String(w.items.it_b_flag.desc || '').replace(/\(최대 \d+개?\)/, '(1인 1개)'); if (w.settings.respawnMul == null) w.settings.respawnMul = 0.7;
  return w;
}
let world;
try { world = JSON.parse(fs.readFileSync(WORLD_FILE, 'utf8')); console.log('월드 불러옴(파일):', WORLD_FILE); }
catch { world = defaultWorld(); console.log('새 월드 생성'); }
normalizeWorld(world);
let dirty = true, saveTimer = null, dbBusy = false, dbPending = false, lastDbSave = 0, dbReady = STORE === 'file', dbError = '';
function serialize() { for (const s of sessions.values()) { s.p.x = s.x; s.p.y = s.y; } return JSON.stringify(world); }
async function dbFlush(json) {
  if (STORE === 'file' || !db || !dbReady) return; if (dbBusy) { dbPending = true; return; }
  dbBusy = true; try { await dbSave(json || serialize()); lastDbSave = Date.now(); dbError = ''; } catch (e) { dbError = e.message; console.error('DB 저장 실패:', e.message); } finally { dbBusy = false; }
  if (dbPending) { dbPending = false; dbFlush(); }
}
function saveNow() {
  let json; try { json = serialize(); const tmp = WORLD_FILE + '.tmp'; fs.writeFileSync(tmp, json); fs.renameSync(tmp, WORLD_FILE); dirty = false; } catch (e) { console.error('파일 저장 실패', e.message); }
  if (json) dbFlush(json);
}
function saveSoon() { dirty = true; if (saveTimer) return; saveTimer = setTimeout(() => { saveTimer = null; saveNow(); }, 3000); }
setInterval(() => { if (dirty || sessions.size) saveNow(); }, 20000);
let quitting = false;
async function shutdown() { if (quitting) return; quitting = true; console.log('종료 전 저장 중…'); try { const json = serialize(); fs.writeFileSync(WORLD_FILE, json); if (STORE !== 'file' && db && dbReady) { while (dbBusy) await new Promise(r => setTimeout(r, 100)); await Promise.race([dbSave(json), new Promise(r => setTimeout(r, 20000))]); } } catch (e) { console.error(e.message); } process.exit(0); }
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
function storageInfo() { return { mode: STORE, ok: dbReady && !dbError, err: dbError, last: lastDbSave }; }

// ---------------- 공용 판정 ----------------
const tileDef = id => BT[id] ? (world.tileOver[id] ? Object.assign({}, BT[id], world.tileOver[id]) : BT[id]) : (world.tileDefs[id] || BT.grass);
const objDef = id => (id ? (BO[id] ? (world.objOver[id] ? Object.assign({}, BO[id], world.objOver[id], { kind: BO[id].kind }) : BO[id]) : world.objDefs[id]) : null);
function harvestOf(o) {
  const ov = world.objOver[o], base = HARVEST[o], cu = world.objDefs[o];
  if (ov && ov.drops) { if (!ov.drops.length) return null; return { hits: +ov.hits || (base ? base.hits : 3), drops: ov.drops, to: ov.to != null ? ov.to : (base ? base.to : ''), regrow: ov.regrow != null ? +ov.regrow : (base ? base.regrow : 0) }; }
  if (base) return base;
  if (cu && Array.isArray(cu.drops) && cu.drops.length) return { hits: +cu.hHits || 3, drops: cu.drops, to: cu.to || '', regrow: +cu.hRegrow || 0 };
  if (cu && cu.hItem) return { hits: +cu.hHits || 3, drops: [[cu.hItem, +cu.hMin || 1, +cu.hMax || 1]], to: '', regrow: +cu.hRegrow || 0 };
  return null;
}
const cleanDrops = a => (Array.isArray(a) ? a : []).slice(0, 10).map(d => [str(d[0]), num(d[1], 1, 0, 99) | 0, num(d[2], 1, 0, 99) | 0, num(d[3], 1, 0, 1)]).filter(d => world.items[d[0]]).map(d => [d[0], Math.min(d[1], d[2]), Math.max(d[1], d[2]), d[3]]);
function solidAt(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.W || ty >= world.H) return true;
  const i = ty * world.W + tx; if (tileDef(world.ground[i]).solid) return true; const o = objDef(world.deco[i]); if (o && o.solid) return true; return footAt(tx, ty);
}
// 큰 건물: 기준 칸(아래 가운데) 기준 가로 fw · 세로 fh 칸이 막힘
function footAt(tx, ty) { const W = world.W, H = world.H; for (let dy = 0; dy < 6; dy++) { const y = ty + dy; if (y >= H) break; for (let dx = -4; dx <= 4; dx++) { const x = tx + dx; if (x < 0 || x >= W || (dx === 0 && dy === 0)) continue; const o = world.deco[y * W + x]; if (!o) continue; const d = objDef(o); if (!d || !(+d.fw > 1 || +d.fh > 1)) continue; const hw = ((+d.fw || 1) - 1) >> 1; if (Math.abs(dx) <= hw && dy < (+d.fh || 1)) return true; } } return false; }
function blocked(x, y, rad = 0.3) {
  return solidAt(Math.floor(x - rad), Math.floor(y - rad)) || solidAt(Math.floor(x + rad), Math.floor(y - rad)) || solidAt(Math.floor(x - rad), Math.floor(y + rad)) || solidAt(Math.floor(x + rad), Math.floor(y + rad));
}
function zoneAt(x, y) { for (const z of Object.values(world.zones)) if (x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h) return z; return null; }
function worldTime() { const L = (world.settings.dayLen || 12) * 60; return ((Date.now() / 1000) % L) / L; } // 0~1
function isNight() { const s = world.settings.time; if (s === 'night') return true; if (s === 'day') return false; const t = worldTime(); return t > 0.62 && t < 0.95; }
const needExp = lv => Math.floor(20 * Math.pow(lv, 1.6));

// ---------------- 플레이어 ----------------
const sessions = new Map(); // sid -> session
function stats(s) {
  const p = s.p; let atk = 4 + p.lv * 2, def = 1 + Math.floor(p.lv * 0.8), mhp = 50 + p.lv * 12, spd = 4.6, ranged = 0, cd = 380;
  for (const slot of EQUIP_SLOTS) { const it = world.items[p.eq[slot]]; if (!it) continue; atk += +it.atk || 0; def += +it.def || 0; mhp += +it.hp || 0; spd += +it.spd || 0; if (slot === 'weapon') { ranged = +it.ranged || 0; if (+it.cd) cd = +it.cd; } }
  const now = Date.now();
  if (s.buffs.atk > now) atk = Math.round(atk * 1.4) + 4;
  if (s.buffs.spd > now) spd += 2;
  if (s.buffs.def > now) def = Math.round(def * 1.5) + 5;
  const fd = s.food; if (fd && fd.until > now) { atk += fd.atk || 0; def += fd.def || 0; spd += fd.spd || 0; mhp += fd.mhp || 0; }
  return { atk, def, mhp, spd: clamp(spd, 2, 12), ranged, cd };
}
function meData(s) {
  const p = s.p; const st = stats(s); s.st = st;
  return { qi: questInfo(p), title: p.title || '', titles: p.titles || [], name: p.name, x: s.x, y: s.y, lv: p.lv, exp: p.exp, need: needExp(p.lv), hp: p.hp, gold: p.gold, inv: p.inv, eq: p.eq, quests: p.quests, opened: p.opened, look: p.look, st, admin: s.admin, god: s.god, buffs: s.buffs, skills: p.skills, skin: p.skin, cds: s.cds, karma: p.karma || 0, pvp: p.pvp ? 1 : 0, mastery: p.mastery || {}, known: p.known || [], food: s.food && s.food.until > Date.now() ? s.food : null, crafting: s.crafting ? { name: s.crafting.name, t0: s.crafting.t0, t1: s.crafting.t1 } : null, fishing: s.fishing ? { t0: s.fishing.t0, t1: s.fishing.t1 } : null, outlaw: p.outlaw || 0, bounty: p.bounty || 0, home: p.home || null, kills: p.kills || 0, contrib: p.contrib || 0, key: s.key };
}
function pushMe(s) { const so = io.sockets.sockets.get(s.sid); if (so) so.emit('me', meData(s)); }
function toast(s, msg, color) { const so = io.sockets.sockets.get(s.sid); if (so) so.emit('toast', { msg, color }); }
function addItem(p, id, n = 1) {
  const it = world.items[id]; if (!it) return false;
  if (STACKABLE[it.type]) { const e = p.inv.find(x => x.id === id && x.n < 99); if (e) { e.n += n; return true; } }
  if (p.inv.length >= 30) return false;
  if (STACKABLE[it.type]) p.inv.push({ id, n }); else for (let k = 0; k < n; k++) { if (p.inv.length >= 30) return false; p.inv.push({ id, n: 1 }); }
  return true;
}
function fx(o) { io.emit('fx', o); }
function gainExp(s, v) {
  const p = s.p; p.exp += Math.round(v);
  let up = false; while (p.exp >= needExp(p.lv)) { p.exp -= needExp(p.lv); p.lv++; up = true; }
  if (up) { s.st = stats(s); p.hp = s.st.mhp; fx({ t: 'lvl', x: s.x, y: s.y }); io.emit('chat', { sys: 1, text: `🎉 ${p.name} 님이 레벨 ${p.lv}이(가) 되었습니다!` }); }
}
function hurtPlayer(s, raw, srcName, by) {
  if (s.god || s.dead) return; const st = s.st || stats(s);
  const dmg = Math.max(1, Math.round(raw * (0.85 + Math.random() * 0.3) - st.def * 0.5));
  s.p.hp -= dmg; s.lastHurt = Date.now(); fx({ t: 'dmg', x: s.x, y: s.y - 0.6, v: dmg, c: '#ff5a5a' });
  if (s.p.hp <= 0) {
    const lost = Math.floor(s.p.gold * 0.1); s.p.gold -= lost; s.p.hp = st.mhp; s.p.deaths = (s.p.deaths || 0) + 1; for (const [n0, q0] of allQuests()) if (q0.failDeath && s.p.quests[q0.id] && !s.p.quests[q0.id].done) failQuest(s, q0, '쓰러짐'); questEvent(s, 'die', () => true);
    if (by) onPlayerKill(by, s);
    for (const m of mons.values()) if (m.target === s.sid) { const md = world.monDefs[m.d]; if (md) { m.hp = +md.hp; fx({ t: 'heal', x: m.x, y: m.y - 0.6 * (+md.size || 1), v: 'MAX' }); } m.target = null; if (!m.inv) m.returning = true; }
    const h = s.p.home; const hb = h && world.deco[h.y * world.W + h.x] === 'bed';
    s.x = (hb ? h.x : world.settings.spawnX) + 0.5; s.y = (hb ? h.y + 1 : world.settings.spawnY) + 0.5; if (blocked(s.x, s.y)) { s.x = world.settings.spawnX + 0.5; s.y = world.settings.spawnY + 0.5; }
    const so = io.sockets.sockets.get(s.sid); if (so) { so.emit('teleport', { x: s.x, y: s.y }); so.emit('died', { by: srcName, lost }); }
    io.emit('chat', { sys: 1, text: `💀 ${s.p.name} 님이 ${srcName}에게 쓰러졌습니다.` });
  }
  pushMe(s);
}

// ---------------- 몬스터 ----------------
const mons = new Map(); let monSeq = 1; let projs = []; let projSeq = 1; const drops = new Map(); let dropSeq = 1; const spawnTimers = {};
function spawnMonster(defId, x, y, sp) {
  const d = world.monDefs[defId]; if (!d) return null;
  const m = { id: monSeq++, d: defId, x, y, hp: +d.hp || 10, hx: x, hy: y, sp: sp || null, tx: x, ty: y, target: null, atkT: 0, dir: 1, wt: 0, mv: 0 };
  mons.set(m.id, m); return m;
}
function randFree(cx, cy, r) {
  for (let k = 0; k < 30; k++) { const x = cx + (Math.random() * 2 - 1) * r, y = cy + (Math.random() * 2 - 1) * r; if (!blocked(x, y)) return { x, y }; }
  return null;
}
function dropItem(id, n, x, y) { const p = randFree(x, y, 0.7) || { x, y }; const d = { id: dropSeq++, item: id, n, x: p.x, y: p.y, t: Date.now() }; drops.set(d.id, d); }
function killMonster(m, s) {
  const d = world.monDefs[m.d]; mons.delete(m.id);
  if (m.sp && world.spawns[m.sp]) spawnTimers[m.sp] = Math.max(spawnTimers[m.sp] || 0, Date.now() + (+world.spawns[m.sp].respawn || 15) * 1000 * respawnMul());
  if (m.zs && world.zones[m.zs]) { const k = 'z:' + m.zs; spawnTimers[k] = Math.max(spawnTimers[k] || 0, Date.now() + (+((world.zones[m.zs].spawnTable || {}).respawn) || 12) * 1000 * respawnMul()); }
  fx({ t: 'die', x: m.x, y: m.y, size: d ? d.size : 1, d: m.d, dir: m.dir });
  if (m.inv && world.state.inv) { world.state.inv.killed++; if (s) world.state.inv.parts[s.key] = (world.state.inv.parts[s.key] || 0) + 1; }
  if (!d || !s) return;
  const S = world.settings; const bf = buffMul();
  ecoKill(d, s); s.p.kills = (s.p.kills || 0) + 1;
  gainExp(s, (+d.exp || 0) * (+S.expMul || 1) * bf.exp);
  const g = Math.round((+d.gold || 0) * (0.6 + Math.random() * 0.8) * (+S.goldMul || 1));
  if (g > 0) { s.p.gold += g; fx({ t: 'gold', x: m.x, y: m.y - 0.3, v: g }); }
  for (const dr of d.drops || []) if (world.items[dr.item] && Math.random() < (+dr.chance || 0) * (+S.dropMul || 1) * bf.drop) dropItem(dr.item, 1, m.x, m.y);
  { const md0 = world.monDefs[m.d] || {}; questEvent(s, 'kill', o => (!o.mon || o.mon === m.d) && (!o.boss || +md0.boss)); }
  if (d.boss) { io.emit('chat', { sys: 1, text: `👑 ${s.p.name} 님이 보스 [${d.name}]을(를) 쓰러뜨렸습니다!` }); chron('👑', `${s.p.name} 님이 보스 [${d.name}]을(를) 쓰러뜨렸다.`); }
  pushMe(s);
}
function hitMonster(m, s, raw, crit, sk) {
  const d = world.monDefs[m.d]; if (!d) return;
  const dmg = Math.max(1, Math.round((raw * (0.85 + Math.random() * 0.3) - (+d.def || 0) * 0.5) * (crit ? 1.8 : 1)));
  m.hp -= dmg; m.target = s.sid; m.hitT = Date.now();
  fx({ t: 'dmg', x: m.x, y: m.y - 0.5 * (+d.size || 1), v: dmg, c: crit ? '#ffd45a' : '#ffffff', crit: crit ? 1 : 0, mid: m.id, by: s.sid, sk: sk || '' });
  if (m.hp <= 0) killMonster(m, s);
}
function moveEnt(e, vx, vy, fly) {
  const nx = e.x + vx, ny = e.y + vy;
  if (fly) { if (nx > 0.5 && nx < world.W - 0.5) e.x = nx; if (ny > 0.5 && ny < world.H - 0.5) e.y = ny; return; }
  if (!blocked(nx, e.y)) e.x = nx; if (!blocked(e.x, ny)) e.y = ny;
}
function hitArea(x, y, r, dmg, s, skId) { let n = 0; for (const m of [...mons.values()]) { const d = world.monDefs[m.d]; if (Math.hypot(m.x - x, m.y - y) <= r + (d ? (+d.size || 1) * 0.3 : 0.3)) { hitMonster(m, s, dmg, Math.random() < 0.12, skId); n++; } } return n; }
function monsterSkill(m, d, sk, tgt, ux, uy) {
  const atk = +d.atk || 5, pow = +sk.pow || 1.5, r = +sk.r || 1.5;
  const hurtArea = (x, y) => { for (const s of sessions.values()) if (!s.dead && Math.hypot(s.x - x, s.y - y) <= r + 0.3) hurtPlayer(s, atk * pow, `${d.name}의 ${sk.name}`); };
  if (sk.kind === 'proj') { projs.push({ id: projSeq++, x: m.x, y: m.y - 0.2, vx: ux * (+sk.speed || 9) * 0.8, vy: uy * (+sk.speed || 9) * 0.8, life: (+sk.range || 8) / ((+sk.speed || 9) * 0.8), own: 'm', dmg: atk * pow, src: d.name, k: 'sk:' + sk.id, r: +sk.r || 0, pierce: +sk.pierce || 0 }); fx({ t: 'skill', sk: sk.id, x: m.x, y: m.y, r: 0.6, cast: 1 }); }
  else if (sk.kind === 'heal') { m.hp = Math.min(+d.hp, m.hp + (+d.hp) * pow / 100); fx({ t: 'skill', sk: sk.id, x: m.x, y: m.y, r: 1 }); }
  else if (sk.kind === 'buff') { fx({ t: 'skill', sk: sk.id, x: m.x, y: m.y, r: 1 }); }
  else {
    const tx = sk.kind === 'target' ? tgt.x : m.x, ty = sk.kind === 'target' ? tgt.y : m.y;
    fx({ t: 'skill', sk: sk.id, x: tx, y: ty, r, warn: 1 });
    setTimeout(() => { if (!mons.has(m.id)) return; fx({ t: 'skill', sk: sk.id, x: tx, y: ty, r }); hurtArea(tx, ty); }, 750);
  }
}
function playerSkill(s, sk, ax, ay, tx, ty) {
  const st = stats(s); const pow = +sk.pow || 1.5, r = +sk.r || 1.5, range = +sk.range || 6; const dmg = st.atk * pow;
  if (sk.kind === 'aoe') { fx({ t: 'skill', sk: sk.id, x: s.x, y: s.y, r, by: s.sid }); hitArea(s.x, s.y, r, dmg, s, sk.id); hitPlayers(s, s.x, s.y, r, dmg); }
  else if (sk.kind === 'target') { let dx = tx - s.x, dy = ty - s.y; const l = Math.hypot(dx, dy); if (l > range) { dx = dx / l * range; dy = dy / l * range; } const px = s.x + dx, py = s.y + dy; fx({ t: 'skill', sk: sk.id, x: px, y: py, r, by: s.sid }); setTimeout(() => { if (sessions.has(s.sid)) hitArea(px, py, r, dmg, s, sk.id); }, 250); }
  else if (sk.kind === 'proj') { const sp = +sk.speed || 10; projs.push({ id: projSeq++, x: s.x + ax * 0.4, y: s.y - 0.1 + ay * 0.4, vx: ax * sp, vy: ay * sp, life: range / sp, own: s.sid, dmg, crit: Math.random() < 0.12, k: 'sk:' + sk.id, r: +sk.r || 0, pierce: +sk.pierce || 0, sk: sk.id }); fx({ t: 'skill', sk: sk.id, x: s.x, y: s.y, r: 0.6, cast: 1, by: s.sid }); }
  else if (sk.kind === 'dash') {
    const sx = s.x, sy = s.y; let x = s.x, y = s.y; for (let k = 0; k < range * 4; k++) { const nx = x + ax * 0.25, ny = y + ay * 0.25; if (blocked(nx, ny)) break; x = nx; y = ny; }
    const hit = new Set(); for (let t = 0; t <= 1; t += 0.1) { const px = sx + (x - sx) * t, py = sy + (y - sy) * t; for (const m of [...mons.values()]) if (!hit.has(m.id) && Math.hypot(m.x - px, m.y - py) < 1.1) { hit.add(m.id); hitMonster(m, s, dmg, Math.random() < 0.12, sk.id); } }
    s.x = x; s.y = y; const so = io.sockets.sockets.get(s.sid); if (so) so.emit('teleport', { x, y }); fx({ t: 'skill', sk: sk.id, x: sx, y: sy, x2: x, y2: y, r: 1, by: s.sid, dash: 1 });
  }
  else if (sk.kind === 'heal') { const v = Math.round(st.mhp * pow / 100); s.p.hp = Math.min(st.mhp, s.p.hp + v); fx({ t: 'skill', sk: sk.id, x: s.x, y: s.y, r: 1, by: s.sid }); fx({ t: 'heal', x: s.x, y: s.y - 0.6, v }); }
  else if (sk.kind === 'buff') { s.buffs.atk = Date.now() + pow * 1000; fx({ t: 'skill', sk: sk.id, x: s.x, y: s.y, r: 1, by: s.sid }); toast(s, `💪 ${sk.name}!`, sk.color); }
}
let lastTick = Date.now();
function tick() {
  const now = Date.now(); const dt = Math.min(0.25, (now - lastTick) / 1000); lastTick = now;
  const night = isNight();
  const plist = [...sessions.values()].filter(s => !s.dead);
  for (const m of mons.values()) {
    const d = world.monDefs[m.d]; if (!d) { mons.delete(m.id); continue; }
    const size = +d.size || 1; const fly = !!+d.fly; const beh = d.behavior || 'melee';
    let spd = (+d.speed || 1.5) * (night && +d.night ? 1.4 : 1);
    let tgt = m.target ? sessions.get(m.target) : null;
    if (tgt && (tgt.dead || Math.hypot(tgt.x - m.x, tgt.y - m.y) > 16)) { tgt = null; m.target = null; }
    if (tgt && !m.inv) { const z = zoneAt(tgt.x, tgt.y); if (z && z.safe) { tgt = null; m.target = null; } }
    const aggressive = beh === 'melee' || beh === 'ranged' || beh === 'still' || (night && +d.night && beh !== 'coward');
    if (!tgt && aggressive) {
      let best = null, bd = (+d.aggro || 5) * (night ? 1.3 : 1);
      for (const s of plist) { const z = zoneAt(s.x, s.y); if (z && z.safe && !m.inv) continue; const dd = Math.hypot(s.x - m.x, s.y - m.y); if (dd < bd) { bd = dd; best = s; } }
      if (best) { tgt = best; m.target = best.sid; }
    }
    const homeD = Math.hypot(m.x - m.hx, m.y - m.hy);
    if (tgt && homeD > 22 && !m.inv) { tgt = null; m.target = null; m.returning = true; }
    if (m.inv && !tgt) { m.hx = world.settings.spawnX + 0.5; m.hy = world.settings.spawnY + 0.5; }
    let vx = 0, vy = 0;
    if (m.returning) { const dx = m.hx - m.x, dy = m.hy - m.y, dd = Math.hypot(dx, dy); if (dd < 0.5) { m.returning = false; m.hp = +d.hp; } else { vx = dx / dd; vy = dy / dd; spd *= 1.5; } }
    else if (tgt) {
      const dx = tgt.x - m.x, dy = tgt.y - m.y, dd = Math.hypot(dx, dy) || 0.01; const ux = dx / dd, uy = dy / dd;
      const msk = d.skill && world.skills[d.skill];
      if (msk && now - (m.skT || 0) > (+d.skillCd || 6) * 1000 && dd <= (+msk.range || 5) + 0.5) { m.skT = now; m.skShow = now; monsterSkill(m, d, msk, tgt, ux, uy); }
      if (beh === 'coward') { vx = -ux; vy = -uy; spd *= 1.2; if (dd > 9) m.target = null; }
      else if (beh === 'ranged') {
        if (dd > 5) { vx = ux; vy = uy; } else if (dd < 3) { vx = -ux; vy = -uy; }
        if (dd < 8 && now - m.atkT > 1700) { m.atkT = now; m.atkShow = now; projs.push({ id: projSeq++, x: m.x, y: m.y - 0.2, vx: ux * 7, vy: uy * 7, life: 1.6, own: 'm', dmg: +d.atk || 5, src: d.name, k: d.proj || 'arrow' }); }
      } else {
        const reach = 0.75 + size * 0.35;
        if (dd > reach * 0.85 && beh !== 'still') { vx = ux; vy = uy; }
        if (dd < reach && now - m.atkT > 1000) { m.atkT = now; m.atkShow = now; hurtPlayer(tgt, +d.atk || 3, d.name); fx({ t: 'claw', x: tgt.x, y: tgt.y }); }
      }
    } else if (beh !== 'still') {
      m.wt -= dt;
      const dx = m.tx - m.x, dy = m.ty - m.y, dd = Math.hypot(dx, dy);
      if (m.wt <= 0 || dd < 0.2) { m.wt = 2 + Math.random() * 4; if (Math.random() < 0.5) { m.tx = m.x; m.ty = m.y; } else { const p = randFree(m.hx, m.hy, 3.5); if (p) { m.tx = p.x; m.ty = p.y; } } }
      else if (dd > 0.2) { vx = dx / dd; vy = dy / dd; spd *= 0.45; }
    }
    if (vx || vy) { moveEnt(m, vx * spd * dt, vy * spd * dt, fly); if (Math.abs(vx) > 0.15) m.dir = vx > 0 ? 1 : -1; m.mv = 1; } else m.mv = 0;
  }
  // 투사체
  projs = projs.filter(p => {
    p.life -= dt; if (p.life <= 0) return false;
    p.x += p.vx * dt; p.y += p.vy * dt;
    // 지팡이·활 같은 원거리 무기로도 나무·돌·풀 등을 채집 (지은 건물은 제외)
    if (p.gather && p.own !== 'm') { const tx = Math.floor(p.x), ty = Math.floor(p.y); if (tx >= 0 && ty >= 0 && tx < world.W && ty < world.H) { const i = ty * world.W + tx; if (i !== p.lastI) { p.lastI = i; if (world.deco[i] && !world.built[i]) { const sh = sessions.get(p.own); if (sh && hitObject(sh, i)) return false; } } } }
    if (solidAt(Math.floor(p.x), Math.floor(p.y))) { const t = tileDef(world.ground[Math.floor(p.y) * world.W + Math.floor(p.x)]); if (!(t && (t === BT.water || t === BT.deep))) return false; }
    const pr = p.r || 0;
    if (p.own === 'm') { for (const s of plist) if (Math.hypot(s.x - p.x, s.y - p.y) < 0.55 + pr) { if (p.hit && p.hit.has(s.sid)) continue; hurtPlayer(s, p.dmg, p.src); if (!p.pierce) return false; (p.hit = p.hit || new Set()).add(s.sid); } }
    else { const s = sessions.get(p.own); if (s) for (const v of plist) { if (v !== s && Math.hypot(v.x - p.x, v.y - p.y) < 0.5 + pr && canPvp(s, v)) { hurtPlayer(v, p.dmg, s.p.name, s); if (!p.pierce) return false; } } for (const m of [...mons.values()]) { const d = world.monDefs[m.d]; if (Math.hypot(m.x - p.x, m.y - p.y) < 0.45 + pr + (d ? (+d.size || 1) * 0.3 : 0.3)) { if (p.hit && p.hit.has(m.id)) continue; if (s) hitMonster(m, s, p.dmg, p.crit, p.sk); if (!p.pierce) return false; (p.hit = p.hit || new Set()).add(m.id); } } }
    return true;
  });
  // 구역 리젠 표 (구역마다 몬스터별 확률)
  for (const z of Object.values(world.zones)) {
    const T = z.spawnTable; if (!T || !T.list || !T.list.length || !(+T.max > 0)) continue; const key = 'z:' + z.id; let c = 0; for (const m of mons.values()) if (m.zs === z.id) c++;
    if (c >= +T.max || now < (spawnTimers[key] || 0)) continue;
    const L = T.list.filter(e => world.monDefs[e.mon] && +e.chance > 0); const tot = L.reduce((a, e) => a + +e.chance, 0); if (!tot) continue;
    let r = Math.random() * tot, pick = L[0]; for (const e of L) { r -= +e.chance; if (r <= 0) { pick = e; break; } }
    for (let k = 0; k < 12; k++) { const x = z.x + Math.random() * z.w, y = z.y + Math.random() * z.h; if (!blocked(x, y)) { const m = spawnMonster(pick.mon, x, y, null); if (m) { m.zs = z.id; m.hx = x; m.hy = y; } break; } }
    spawnTimers[key] = now + 500;
  }
  // 스폰
  for (const sp of Object.values(world.spawns)) {
    const L = (sp.list && sp.list.length ? sp.list : [{ mon: sp.mon, chance: 100 }]).filter(e => world.monDefs[e.mon] && +e.chance > 0); if (!L.length) continue; let c = 0; for (const m of mons.values()) if (m.sp === sp.id) c++;
    const mx = Math.max(1, +sp.max || 1);
    if (c < mx && now >= (spawnTimers[sp.id] || 0)) { const tot = L.reduce((a, e) => a + +e.chance, 0); let r = Math.random() * tot, pick = L[0]; for (const e of L) { r -= +e.chance; if (r <= 0) { pick = e; break; } } const p = randFree(sp.x + 0.5, sp.y + 0.5, +sp.r || 4); if (p) spawnMonster(pick.mon, p.x, p.y, sp.id); spawnTimers[sp.id] = now + 400; }
  }
  // 줍기
  for (const [id, d] of drops) {
    if (now - d.t > 180000) { drops.delete(id); continue; }
    for (const s of plist) if (Math.hypot(s.x - d.x, s.y - d.y) < 0.8) { if (addItem(s.p, d.item, d.n)) { drops.delete(id); pushMe(s); saveSoon(); } break; }
  }
  broadcastState();
}
let slowT = 0;
function slowTick() {
  const now = Date.now(); worldTick(now);
  for (const s of sessions.values()) {
    const st = s.st || stats(s); const tx = Math.floor(s.x), ty = Math.floor(s.y); if (tx < 0 || ty < 0 || tx >= world.W || ty >= world.H) continue;
    const td = tileDef(world.ground[ty * world.W + tx]);
    let changed = false;
    if (s.food && s.food.until > now && s.food.regen && s.p.hp > 0 && s.p.hp < st.mhp) { s.p.hp = Math.min(st.mhp, s.p.hp + s.food.regen); changed = true; }
    if (s.food && s.food.until <= now) { s.food = null; s.st = stats(s); changed = true; toast(s, '🍽️ 배부름 효과가 끝났어요'); }
    if (+td.dmg > 0) { hurtPlayer(s, +td.dmg + st.def * 0.5, td.n || '지형'); changed = true; }
    if (+td.heal > 0 && s.p.hp < st.mhp) { s.p.hp = Math.min(st.mhp, s.p.hp + (+td.heal)); changed = true; }
    let nearFire = false;
    for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) { if (x < 0 || y < 0 || x >= world.W || y >= world.H) continue; const o = objDef(world.deco[y * world.W + x]); if (o && o.kind === 'heal') nearFire = true; }
    if (s.p.hp < st.mhp && (nearFire || now - (s.lastHurt || 0) > 6000)) { s.p.hp = Math.min(st.mhp, s.p.hp + Math.max(1, Math.round(st.mhp * (nearFire ? 0.08 : 0.02)))); changed = true; }
    if (s.p.hp > st.mhp) { s.p.hp = st.mhp; changed = true; }
    if (changed) pushMe(s);
  }
}
function broadcastState() {
  const wt = worldTime(); const nowB = Date.now();
  const P = [...sessions.values()].map(s => [s.sid, s.p.name, +s.x.toFixed(2), +s.y.toFixed(2), s.dir, s.moving ? 1 : 0, s.p.hp, (s.st || stats(s)).mhp, s.p.lv, s.p.look, s.p.eq.weapon || '', s.admin ? 1 : 0, s.atkT || 0, s.p.skin || '', s.castT || 0, s.castSk || '', (s.p.outlaw || 0) > nowB ? 1 : 0, s.p.karma || 0, s.p.pvp ? 1 : 0, s.p.title || '']);
  for (const s of sessions.values()) {
    const so = io.sockets.sockets.get(s.sid); if (!so) continue; const R = 30;
    const M = []; for (const m of mons.values()) if (Math.abs(m.x - s.x) < R && Math.abs(m.y - s.y) < R) M.push([m.id, m.d, +m.x.toFixed(2), +m.y.toFixed(2), m.hp, m.dir, m.mv, m.target ? 1 : 0, m.atkShow || 0, m.skShow || 0]);
    const Pr = projs.filter(p => Math.abs(p.x - s.x) < R && Math.abs(p.y - s.y) < R).map(p => [p.id, +p.x.toFixed(2), +p.y.toFixed(2), +p.vx.toFixed(1), +p.vy.toFixed(1), p.k, p.r || 0]);
    void nowB;
    const D = []; for (const d of drops.values()) if (Math.abs(d.x - s.x) < R && Math.abs(d.y - s.y) < R) D.push([d.id, d.item, +d.x.toFixed(2), +d.y.toFixed(2)]);
    so.volatile.emit('state', { P, M, Pr, D, wt, n: isNight() ? 1 : 0 });
  }
}
setInterval(tick, 100);
setInterval(slowTick, 1000);

// ================= 퀘스트 시스템 =================
// 목표 종류: kill(몬스터 처치) · item(아이템 모으기/제출) · talk(NPC와 대화) · visit(장소 방문) · level(레벨 달성)
// ===== 퀘스트 v2 — 목표 23종 · 조건 · 시간제한 · 선택 보상 · 연계 · 서버 공동 퀘스트 =====
const Q_TYPES = ['kill', 'item', 'talk', 'visit', 'zone', 'level', 'harvest', 'craft', 'fish', 'build', 'use', 'buy', 'sell', 'gold', 'pvp', 'equip', 'skill', 'karma', 'deliver', 'quest', 'mastery', 'die', 'spend'];
const Q_STATUS = { item: 1, level: 1, gold: 1, equip: 1, karma: 1, quest: 1, mastery: 1, spend: 1 };
const Q_ONCE = { talk: 1, visit: 1, zone: 1, deliver: 1 };
function cleanQuest(q, i, npcId) {
  q = q || {}; const R = q.rewards || {}; const Rq = q.req || {};
  const items = a => (a || []).slice(0, 8).map(e => ({ id: str(e.id), n: num(e.n, 1, 1, 999) })).filter(e => world.items[e.id]);
  return { id: str(q.id, 40) || `${npcId}_q${i}_${crypto.randomBytes(2).toString('hex')}`, title: str(q.title, 40) || '부탁', text: str(q.text, 600), prog: str(q.prog, 300), doneText: str(q.doneText, 300), failText: str(q.failText, 200),
    cat: ['main', 'side', 'daily', 'event', 'hunt', 'craft'].includes(q.cat) ? q.cat : 'side', icon: str(q.icon, 4),
    req: { lv: num(Rq.lv, 1, 1, 999), maxLv: num(Rq.maxLv, 0, 0, 999) | 0, after: str(Rq.after, 40), notAfter: str(Rq.notAfter, 40), karmaMin: num(Rq.karmaMin, -9999, -9999, 9999), karmaMax: num(Rq.karmaMax, 9999, -9999, 9999), item: str(Rq.item), skill: str(Rq.skill), fee: num(Rq.fee, 0, 0, 1e8), pvp: Rq.pvp ? 1 : 0, night: Rq.night ? 1 : 0 },
    objs: (q.objs || []).slice(0, 10).map(o => ({ type: Q_TYPES.includes(o.type) ? o.type : 'kill', mon: str(o.mon), item: str(o.item), npc: str(o.npc), obj: str(o.obj), zone: str(o.zone), cat: str(o.cat, 20), skill: str(o.skill), quest: str(o.quest, 40),
      n: num(o.n, 1, 1, 999999), take: o.take ? 1 : 0, x: num(o.x, 0, 0, 999) | 0, y: num(o.y, 0, 0, 999) | 0, r: num(o.r, 3, 1, 50), lv: num(o.lv, 1, 1, 999), label: str(o.label, 40), boss: o.boss ? 1 : 0, night: o.night ? 1 : 0, inv: o.inv ? 1 : 0, inZone: str(o.inZone), hidden: o.hidden ? 1 : 0 })),
    rewards: { items: items(R.items), choice: items(R.choice), gold: num(R.gold, 0, 0, 1e8), exp: num(R.exp, 0, 0, 1e8), karma: num(R.karma, -100, -100, 100) === -100 && R.karma == null ? 0 : num(R.karma, 0, -100, 100), skill: world.skills[R.skill] ? R.skill : '', skin: world.skins[R.skin] ? R.skin : '',
      recipes: (R.recipes || []).filter(x => world.recipes[x]).slice(0, 10), mcat: str(R.mcat, 20), mexp: num(R.mexp, 0, 0, 1e6), title: str(R.title, 16), tpx: num(R.tpx, -1, -1, 999) | 0, tpy: num(R.tpy, -1, -1, 999) | 0, buff: ['', 'atk', 'spd', 'def'].includes(R.buff) ? R.buff : '', buffSec: num(R.buffSec, 60, 5, 3600), heal: R.heal ? 1 : 0, announce: R.announce ? 1 : 0 },
    repeat: q.repeat ? 1 : 0, cd: num(q.cd, 0, 0, 720), timeLimit: num(q.timeLimit, 0, 0, 86400) | 0, failDeath: q.failDeath ? 1 : 0, turnin: str(q.turnin), auto: q.auto ? 1 : 0, hidden: q.hidden ? 1 : 0, global: q.global ? 1 : 0, next: str(q.next, 40), maxDone: num(q.maxDone, 0, 0, 9999) | 0 };
}
function migrateNpcQuest(n) { if (n.quest && !n.quests) { const Q = n.quest; n.quests = [{ id: n.id + '_q', title: `${n.name}의 부탁`, text: Q.text || '', prog: '', doneText: '정말 고마워!', req: { lv: 1, after: '' }, objs: [{ type: 'kill', mon: Q.mon, n: Q.count || 1, take: 0 }], rewards: { items: Q.rItem ? [{ id: Q.rItem, n: 1 }] : [], gold: +Q.rGold || 0, exp: +Q.rExp || 0, karma: 0, skill: '', skin: '' }, repeat: Q.repeat ? 1 : 0 }]; } delete n.quest; n.quests = n.quests || []; }
function allQuests() { const L = []; for (const n of Object.values(world.npcs)) for (const q of n.quests || []) L.push([n, q]); return L; }
function findQuest(id) { for (const n of Object.values(world.npcs)) for (const q of n.quests || []) if (q.id === id) return [n, q]; return [null, null]; }
const invCount = (p, id) => p.inv.filter(e => e.id === id).reduce((a, e) => a + e.n, 0);
function qNeed(o) { return o.type === 'level' ? o.lv : Q_ONCE[o.type] ? 1 : o.n; }
function objStatus(p, q, st) { const G = q.global ? ((world.qglobal || {})[q.id] || {}) : null;
  return q.objs.map((o, i) => { let cur = 0;
    if (o.type === 'item') cur = invCount(p, o.item); else if (o.type === 'level') cur = p.lv; else if (o.type === 'gold' || o.type === 'spend') cur = p.gold; else if (o.type === 'karma') cur = Math.max(0, p.karma || 0);
    else if (o.type === 'equip') cur = Object.values(p.eq || {}).includes(o.item) ? 1 : 0; else if (o.type === 'quest') cur = p.quests[o.quest] && p.quests[o.quest].done ? 1 : 0; else if (o.type === 'mastery') cur = mLv(p, o.cat);
    else cur = G ? ((G.k || [])[i] || 0) : ((st && st.k && st.k[i]) || 0);
    const need = ['equip', 'quest'].includes(o.type) ? 1 : qNeed(o); return { cur: Math.min(cur, need), need, ok: cur >= need }; }); }
function lockReason(p, q) { const R = q.req || {}; const st = p.quests[q.id];
  if (st && !st.done) return 'active'; if (st && st.done) { if (!q.repeat) return 'done'; if (q.maxDone && (st.times || 0) >= q.maxDone) return 'done'; if (q.cd && Date.now() < (st.at || 0) + q.cd * 3600e3) return `cd:${Math.ceil(((st.at || 0) + q.cd * 3600e3 - Date.now()) / 60000)}`; }
  if (R.after && !(p.quests[R.after] && p.quests[R.after].done)) return 'hidden'; if (R.notAfter && p.quests[R.notAfter] && p.quests[R.notAfter].done) return 'hidden';
  if (p.lv < (R.lv || 1)) return `Lv.${R.lv} 필요`; if (R.maxLv && p.lv > R.maxLv) return `Lv.${R.maxLv} 이하만`;
  if ((p.karma || 0) < (R.karmaMin == null ? -9999 : R.karmaMin)) return `선행 ${R.karmaMin} 이상`; if ((p.karma || 0) > (R.karmaMax == null ? 9999 : R.karmaMax)) return `선행 ${R.karmaMax} 이하만`;
  if (R.item && world.items[R.item] && invCount(p, R.item) < 1) return `${world.items[R.item].name} 필요`; if (R.skill && world.skills[R.skill] && !(p.skills || []).includes(R.skill)) return `스킬 ${world.skills[R.skill].name} 필요`;
  if (R.pvp && !p.pvp) return 'PvP를 켜야 해요'; if (R.night && !isNightNow()) return '밤에만'; if (R.fee && p.gold < R.fee) return `${R.fee}G 필요`;
  if (q.global && ((world.qglobal || {})[q.id] || {}).done && !q.repeat) return 'done'; return ''; }
function canAccept(p, q) { return !lockReason(p, q); }
function questInfo(p) { const info = { st: {}, lock: {}, left: {} }; const now = Date.now();
  for (const [n, q] of allQuests()) { const st = p.quests[q.id]; if (st && !st.done) { info.st[q.id] = objStatus(p, q, st); if (q.timeLimit) info.left[q.id] = Math.max(0, Math.round(((st.t0 || now) + q.timeLimit * 1000 - now) / 1000)); } info.lock[q.id] = lockReason(p, q); }
  info.glob = {}; for (const [k, v] of Object.entries(world.qglobal || {})) info.glob[k] = v; return info; }
function questEvent(s, type, test, amt = 1) { let ch = false; const now = Date.now();
  for (const [n, q] of allQuests()) { const st = s.p.quests[q.id]; if (!st || st.done) continue; let G = null; if (q.global) { world.qglobal = world.qglobal || {}; G = world.qglobal[q.id] = world.qglobal[q.id] || { k: [], done: 0 }; if (G.done) continue; }
    q.objs.forEach((o, i) => { if (o.type !== type || !test(o)) return; if (o.night && !isNightNow()) return; if (o.inv && !(world.state && world.state.inv)) return; if (o.inZone) { const z = zoneAt(s.x, s.y); if (!z || z.id !== o.inZone) return; }
      const need = qNeed(o); const box = G ? G.k : (st.k = st.k || []); if ((box[i] || 0) >= need) return; box[i] = Math.min(need, (box[i] || 0) + amt); st.c = (st.c || 0) + amt; ch = true;
      const ok = objStatus(s.p, q, st).every(x => x.ok);
      if (ok) { if (G) { G.done = 1; G.by = s.p.name; io.emit('chat', { sys: 1, text: `🌍 서버 공동 퀘스트 [${q.title}] 달성! 참여한 모험가는 ${n.name}에게 보상을 받으세요.` }); chron('🌍', `모두의 힘으로 [${q.title}]을(를) 해냈다.`); }
        if (q.auto) setTimeout(() => completeQuest(s, n, q, -1), 50); else toast(s, `📜 [${q.title}] 목표 달성! ${(world.npcs[q.turnin] || n).name}에게 가세요`, '#ffd45a'); } }); }
  if (ch) pushMe(s); }
function failQuest(s, q, why) { const st = s.p.quests[q.id]; if (!st || st.done) return; if (st.times) s.p.quests[q.id] = { k: [], done: true, times: st.times, at: st.at }; else delete s.p.quests[q.id]; toast(s, `❌ 퀘스트 실패: ${q.title}${why ? ' — ' + why : ''}`, '#ff7a7a'); if (q.failText) toast(s, q.failText, '#ffb0b0'); pushMe(s); }
function questTick() { const now = Date.now(); for (const s of sessions.values()) for (const [n, q] of allQuests()) { if (!q.timeLimit) continue; const st = s.p.quests[q.id]; if (st && !st.done && now > (st.t0 || now) + q.timeLimit * 1000) failQuest(s, q, '시간 초과'); } }
function startQuest(s, n, q, free) { const p = s.p; const st = p.quests[q.id]; if (!free && !canAccept(p, q)) return toast(s, '지금은 받을 수 없는 퀘스트예요'); if (q.req.fee) { if (p.gold < q.req.fee) return toast(s, '골드가 부족해요'); p.gold -= q.req.fee; }
  p.quests[q.id] = { k: [], done: false, times: st ? st.times || 0 : 0, t0: Date.now(), at: st ? st.at : 0 }; toast(s, `📜 퀘스트 수락: ${q.title}${q.timeLimit ? ` (제한 ${Math.ceil(q.timeLimit / 60)}분)` : ''}`, '#9fe2ff');
  questEvent(s, 'talk', ob => ob.npc === n.id); questEvent(s, 'zone', ob => { const z = zoneAt(s.x, s.y); return z && z.id === ob.zone; });
  if (q.auto && objStatus(p, q, p.quests[q.id]).every(x => x.ok)) completeQuest(s, n, q, -1); }
function completeQuest(s, n, q, choice) { const p = s.p, st = p.quests[q.id]; if (!st || st.done) return; if (!objStatus(p, q, st).every(x => x.ok)) return toast(s, '아직 목표를 다 못 채웠어요');
  const R0 = q.rewards || {}; if ((R0.choice || []).length && !(choice >= 0 && R0.choice[choice])) return toast(s, '보상을 하나 골라 주세요');
  for (const ob of q.objs) if (ob.type === 'item' && ob.take) { let left = ob.n; for (let k = p.inv.length - 1; k >= 0 && left > 0; k--) { const e = p.inv[k]; if (e.id !== ob.item) continue; const t = Math.min(left, e.n); e.n -= t; left -= t; if (e.n <= 0) p.inv.splice(k, 1); } }
  if (ob_spend(q)) p.gold = Math.max(0, p.gold - ob_spend(q));
  for (const e of R0.items || []) giveOrDrop(s, e.id, e.n, s.x, s.y); if ((R0.choice || []).length) { const c = R0.choice[choice]; giveOrDrop(s, c.id, c.n, s.x, s.y); }
  p.gold += +R0.gold || 0; if (+R0.exp) gainExp(s, +R0.exp); if (+R0.karma) p.karma = (p.karma || 0) + (+R0.karma);
  if (R0.skill && world.skills[R0.skill] && !p.skills.includes(R0.skill)) { p.skills.push(R0.skill); toast(s, `📖 스킬 [${world.skills[R0.skill].name}] 습득!`, '#ffd45a'); }
  if (R0.skin && world.skins[R0.skin]) { p.ownSkins = [...new Set([...(p.ownSkins || []), R0.skin])]; p.skin = R0.skin; toast(s, `👕 [${world.skins[R0.skin].name}] 획득!`, '#ffd45a'); }
  if ((R0.recipes || []).length) { const kn = new Set(p.known || []); for (const r of R0.recipes) kn.add(r); p.known = [...kn]; toast(s, `📗 레시피 ${R0.recipes.length}개 습득!`, '#7ee787'); }
  if (R0.mcat && +R0.mexp) { p.mastery = p.mastery || {}; p.mastery[R0.mcat] = (p.mastery[R0.mcat] || 0) + +R0.mexp; }
  if (R0.title) { p.titles = [...new Set([...(p.titles || []), R0.title])]; p.title = R0.title; toast(s, `🏅 칭호 〈${R0.title}〉 획득!`, '#ffd45a'); }
  if (R0.buff) { s.buffs[R0.buff] = Date.now() + (+R0.buffSec || 60) * 1000; s.st = stats(s); } if (R0.heal) p.hp = stats(s).mhp;
  p.quests[q.id] = { k: [], done: true, times: (st.times || 0) + 1, at: Date.now() }; p.qdone = (p.qdone || 0) + 1;
  toast(s, `🏆 퀘스트 완료: ${q.title}`, '#ffd45a'); fx({ t: 'lvl', x: s.x, y: s.y }); if (R0.announce) io.emit('chat', { sys: 1, text: `🏆 ${p.name} 님이 [${q.title}]을(를) 완료했습니다!` });
  if (!world.firsts['q:' + q.id]) { world.firsts['q:' + q.id] = p.name; if (!q.repeat) chron('📜', `${p.name} 님이 처음으로 퀘스트 [${q.title}]을(를) 완료했다.`); }
  if (R0.tpx >= 0 && R0.tpy >= 0) { s.x = R0.tpx + 0.5; s.y = R0.tpy + 0.5; const so = io.sockets.sockets.get(s.sid); if (so) so.emit('teleport', { x: s.x, y: s.y, fx: 1 }); }
  if (q.next) { const [n2, q2] = findQuest(q.next); if (q2 && canAccept(p, q2)) setTimeout(() => { startQuest(s, n2, q2); pushMe(s); }, 300); }
  pushMe(s); saveSoon(); }
function ob_spend(q) { return q.objs.filter(o => o.type === 'spend').reduce((a, o) => a + o.n, 0); }

// ================= MMO 월드 시스템 =================
const now_ = () => Date.now();
function chron(ic, txt) { const e = { t: Date.now(), ic, txt }; world.chron.push(e); if (world.chron.length > 400) world.chron.splice(0, world.chron.length - 400); io.emit('chron', e); saveSoon(); }
function buffMul() { const b = world.state.buff; return b && b.until > Date.now() ? { exp: +b.exp || 1, drop: +b.drop || 1 } : { exp: 1, drop: 1 }; }
function sessByKey(k) { for (const x of sessions.values()) if (x.key === k) return x; return null; }
// --- 생태계 ---
function ecoKill(d, s) {
  if (!world.firsts[d.id]) { world.firsts[d.id] = s.p.name; chron('⭐', `${s.p.name} 님이 세계 최초로 [${d.name}]을(를) 처치했다.`); }
  world.killCount = world.killCount || {}; world.killCount[d.id] = (world.killCount[d.id] || 0) + 1;
  world.state.threat = Math.max(0, world.state.threat - (+d.boss ? 8 : 0.25));
}
let ecoT = 0, marketT = 0, worldBT = 0;
function worldTick(now) {
  const W = world, st = W.state;
  // 다시 자라기
  if (W.regrow.length) { const keep = []; for (const r of W.regrow) { if (now < r.at) { keep.push(r); continue; } const cur = W.deco[r.i]; if (cur === '' || cur === 'stump' || cur === r.o) { const rx = r.i % W.W, ry = Math.floor(r.i / W.W); let occ = false; for (const x of sessions.values()) if (Math.floor(x.x) === rx && Math.floor(x.y) === ry) occ = true; if (occ && (r.tries = (r.tries || 0) + 1) < 60) { r.at = now + 5000; keep.push(r); continue; } if (cur !== r.o) { W.deco[r.i] = r.o; io.emit('tiles', { d: [[r.i, r.o]] }); } } } W.regrow = keep; }
  // 작물
  const rain = W.settings.weather === 'rain' || W.settings.weather === 'storm';
  for (const [k, c] of Object.entries(W.crops)) { const i = +k; if (!W.deco[i] || !W.deco[i].startsWith('crop')) { delete W.crops[k]; continue; } if (c.stage < 3 && now >= c.next) { c.stage++; c.next = now + (+W.settings.cropTime || 60) * 1000 * (rain ? 0.5 : 1); W.deco[i] = 'crop' + c.stage; io.emit('tiles', { d: [[i, W.deco[i]]] }); } }
  // 생태계 & 위협도 (1분마다)
  if (now - ecoT > 60000) { ecoT = now; let over = 0;
    W.eco = {};
    if (sessions.size) st.threat = Math.min(100, st.threat + 0.9 + over * 2);
    for (const k in W.market) { W.market[k] *= 0.93; if (Math.abs(W.market[k]) < 0.3) delete W.market[k]; }
    if (st.threat >= 100 && !st.inv && sessions.size) startInvasion();
  }
  if (st.inv) { const v = st.inv; if (v.killed >= v.need) endInvasion(true); else if (now > v.until) endInvasion(false); }
  if (now - marketT > 15000) { marketT = now; io.emit('market', { m: W.market, looted: st.looted > now ? 1 : 0 }); }
  if (now - worldBT > 3000) { worldBT = now; io.emit('world', worldInfo()); }
  for (const x of sessions.values()) { questEvent(x, 'visit', o => Math.hypot(x.x - o.x - 0.5, x.y - o.y - 0.5) <= o.r); const zz = zoneAt(x.x, x.y); if (zz) questEvent(x, 'zone', o => o.zone === zz.id); }
  questTick();
  for (const x of sessions.values()) { const z = claimAt(x.x, x.y); const cid = z ? z.id : ''; if (cid !== x.claimIn) { x.claimIn = cid; if (z) toast(x, `🚩 ${z.name}의 영토${z.owner === x.key ? ' (내 땅)' : ''}`, '#ffd45a'); } }
}
function worldInfo() { const st = world.state, now = Date.now(); return { threat: +st.threat.toFixed(1), inv: st.inv ? { until: st.inv.until, killed: st.inv.killed, need: st.inv.need, sp: st.inv.sp } : null, buff: st.buff && st.buff.until > now ? st.buff : null, looted: st.looted > now ? st.looted : 0, eco: world.eco, online: sessions.size }; }
// --- 침공 ---
function startInvasion() {
  const st = world.state; const defsL = Object.values(world.monDefs).filter(d => !+d.boss && !+d.fly); if (!defsL.length) return;
  defsL.sort((a, b) => (world.eco[b.id] == null ? 1 : world.eco[b.id]) - (world.eco[a.id] == null ? 1 : world.eco[a.id]));
  defsL.sort(() => Math.random() - 0.5); const pick = defsL.slice(0, 2); const N = 8 + sessions.size * 4; const cx = world.settings.spawnX + 0.5, cy = world.settings.spawnY + 0.5; let made = 0;
  for (let k = 0; k < N * 3 && made < N; k++) { const a = Math.random() * Math.PI * 2, r = 15 + Math.random() * 5; const p = randFree(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.5); if (!p) continue; const m = spawnMonster(pick[made % pick.length].id, p.x, p.y, null); if (m) { m.inv = true; m.hx = cx; m.hy = cy; made++; } }
  const boss = Object.values(world.monDefs).find(d => +d.boss); if (boss && sessions.size >= 3) { const p = randFree(cx + 18, cy, 2); if (p) { const m = spawnMonster(boss.id, p.x, p.y, null); if (m) { m.inv = true; m.hx = cx; m.hy = cy; made++; } } }
  st.inv = { until: Date.now() + 5 * 60000, need: Math.ceil(made * 0.8), killed: 0, parts: {}, sp: pick.map(d => d.name).join('·') };
  io.emit('announce', { text: `🔥 침공! ${st.inv.sp} 무리가 마을로 몰려온다! (5분 안에 ${st.inv.need}마리를 막아라)`, color: '#ff5a5a' });
  chron('🔥', `${st.inv.sp} 무리가 마을을 침공했다.`);
}
function endInvasion(win) {
  const st = world.state, v = st.inv; st.inv = null; for (const m of [...mons.values()]) if (m.inv) { mons.delete(m.id); fx({ t: 'die', x: m.x, y: m.y, size: 1 }); }
  const top = Object.entries(v.parts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${(world.players[k] || {}).name || k}(${n})`);
  if (win) {
    for (const [k, n] of Object.entries(v.parts)) { const p = world.players[k]; if (!p) continue; p.gold += 100 + n * 30; p.karma = (p.karma || 0) + 3; p.defended = (p.defended || 0) + 1; const x = sessByKey(k); if (x) { toast(x, `🛡️ 방어 성공! 보상 ${100 + n * 30}G`, '#ffd45a'); pushMe(x); } }
    st.buff = { exp: 1.5, drop: 1.3, until: Date.now() + 30 * 60000, why: '침공 방어 성공' }; st.threat = 10;
    io.emit('announce', { text: '🛡️ 침공을 막아냈다! 30분간 경험치 ×1.5', color: '#7ee787' }); chron('🛡️', `마을이 침공을 막아냈다. 영웅들: ${top.join(', ') || '없음'}`);
  } else {
    st.looted = Date.now() + 30 * 60000; st.threat = 40; const z = zoneAt(world.settings.spawnX, world.settings.spawnY); const broke = [];
    if (z) { const cand = []; for (let y = z.y; y < z.y + z.h; y++) for (let x = z.x; x < z.x + z.w; x++) { const i = y * world.W + x; if (['lamp', 'fence', 'well', 'torch', 'crate', 'barrel', 'sign', 'table'].includes(world.deco[i])) cand.push(i); } for (let k = 0; k < 6 && cand.length; k++) { const i = cand.splice(Math.floor(Math.random() * cand.length), 1)[0]; world.ruins.push({ i, o: world.deco[i] }); world.deco[i] = 'rubble'; broke.push([i, 'rubble']); } if (broke.length) io.emit('tiles', { d: broke }); }
    io.emit('announce', { text: '💔 마을이 약탈당했다… 30분간 물가 폭등. 잔해를 고쳐 마을을 되살리자!', color: '#ff7a7a' }); chron('💔', `마을이 약탈당했다. 시설 ${broke.length}곳이 부서졌다.`);
  }
  saveSoon();
}
// --- 경제 ---
function priceBuy(it) { const s0 = world.market[it.id] || 0; return Math.max(1, Math.round((+it.price || 0) * clamp(1 - s0 * 0.015, 0.5, 2.5) * (world.state.looted > Date.now() ? 1.5 : 1))); }
function priceSell(it) { const s0 = world.market[it.id] || 0; return Math.max(0, Math.floor((+it.price || 0) / 2 * clamp(1 - s0 * 0.02, 0.2, 1.5))); }
// --- 영토 ---
function claimAt(x, y) { for (const c of Object.values(world.claims)) if (Math.abs(Math.floor(x) - c.x) <= c.r && Math.abs(Math.floor(y) - c.y) <= c.r) return c; return null; }
function canBuild(s, x, y) { if (s.admin) return true; const z = zoneAt(x, y); if (z && z.safe) return false; const c = claimAt(x, y); if (!c) return true; return c.owner === s.key || (c.friends || []).includes(s.key); }
// --- PK ---
// ===== 제작·요리·낚시 =====
const CATS0 = [{ id: 'craft', name: '제작', icon: '🔨' }, { id: 'cook', name: '요리', icon: '🍳' }, { id: 'smith', name: '대장', icon: '⚒️' }, { id: 'alchemy', name: '연금술', icon: '⚗️' }, { id: 'tailor', name: '재봉', icon: '🧵' }, { id: 'build', name: '건축', icon: '🏗️' }];
function cats() { return (world.settings.cats && world.settings.cats.length) ? world.settings.cats : CATS0; }
function catName(c) { const x = cats().find(z => z.id === c) || CATS0.find(z => z.id === c); return x ? x.name : (c || '제작'); }
function mLv(p, c) { const e = ((p.mastery || {})[c || 'craft']) || 0; return Math.floor(Math.sqrt(e / 10)); }
function validStation(st) { if (!st) return false; const d = objDef(st); return !!d && (d.kind === 'station' || d.kind === 'heal' || st === 'campfire'); }
function stationName(st) { const d = objDef(st); return d ? d.n : st; }
function nearStation(s, st) { const tx = Math.floor(s.x), ty = Math.floor(s.y); for (let y = ty - 3; y <= ty + 3; y++) for (let x = tx - 3; x <= tx + 3; x++) { if (x < 0 || y < 0 || x >= world.W || y >= world.H) continue; if (world.deco[y * world.W + x] === st) return true; } return false; }
function cleanTable(t) { return (t || []).slice(0, 30).map(e => ({ id: str(e.id), n: num(e.n, 1, 1, 99), chance: num(e.chance, 0, 0, 100), lv: num(e.lv, 0, 0, 999) | 0, night: e.night ? 1 : 0 })).filter(e => world.items[e.id] && e.chance > 0); }
function takeIns(p, ins) { const cnt = id => p.inv.filter(e => e.id === id).reduce((a, e) => a + e.n, 0); if (!ins.every(x => cnt(x.id) >= x.n)) return false; for (const x of ins) { let left = x.n; for (let k = p.inv.length - 1; k >= 0 && left > 0; k--) { const e = p.inv[k]; if (e.id !== x.id) continue; const t = Math.min(left, e.n); e.n -= t; left -= t; if (e.n <= 0) p.inv.splice(k, 1); } } return true; }
function craftOnce(s, rc) {
  const p = s.p; if (!takeIns(p, rc.ins)) return 'mat'; const cat = rc.cat || 'craft'; const ml = mLv(p, cat);
  const ch = Math.min(100, (+rc.chance || 100) + ml); const it = world.items[rc.out];
  p.mastery = p.mastery || {}; p.mastery[cat] = (p.mastery[cat] || 0) + (rc.mexp == null ? 5 : +rc.mexp);
  if (Math.random() * 100 >= ch) { if (rc.keepFail) for (const x of rc.ins) if (Math.random() < 0.5) giveOrDrop(s, x.id, Math.ceil(x.n / 2), s.x, s.y); toast(s, `💥 ${it.name} 만들기 실패…${rc.keepFail ? ' (재료 일부 회수)' : ''}`, '#ff9a5a'); fx({ t: 'chip', x: s.x, y: s.y - 0.3, o: 'rubble' }); return 'fail'; }
  let n = rc.n || 1; const great = Math.random() * 100 < (+rc.great || 0) + ml * 0.5; if (great) n *= 2;
  giveOrDrop(s, rc.out, n, s.x, s.y); for (const x of rc.extra || []) if (Math.random() * 100 < x.chance) giveOrDrop(s, x.id, x.n, s.x, s.y);
  questEvent(s, 'craft', ob => (!ob.item || ob.item === rc.out) && (!ob.cat || ob.cat === (rc.cat || 'craft')), n);
  if (+rc.exp) gainExp(s, +rc.exp); const before = ml, after = mLv(p, cat); if (after > before) toast(s, `🎓 ${catName(cat)} 숙련도 레벨 ${after}! (성공률 +${after}%)`, '#9fe2ff');
  toast(s, `${great ? '🌟 대성공! ' : '🔨 '}${it.name} x${n} ${cat === 'cook' ? '요리' : '제작'} 완료!`, great ? '#ffd45a' : '#9fe2ff'); fx({ t: 'chip', x: s.x, y: s.y - 0.3, o: 'craft' }); return 'ok';
}
function craftLoop(s, rc, times) {
  const dur = (+rc.time || 0) * 1000; if (!dur) { let r, k = 0; for (; k < times; k++) { r = craftOnce(s, rc); if (r === 'mat') break; } if (!k) toast(s, '재료가 부족해요', '#ff7a7a'); pushMe(s); saveSoon(); return; }
  const it = world.items[rc.out]; const cnt = id => s.p.inv.filter(e => e.id === id).reduce((a, e) => a + e.n, 0); if (!rc.ins.every(x => cnt(x.id) >= x.n)) { toast(s, '재료가 부족해요', '#ff7a7a'); return; }
  const sx = s.x, sy = s.y; const step = left => { const t0 = Date.now(); s.crafting = { name: it.name + (times > 1 ? ` (${times - left + 1}/${times})` : ''), t0, t1: t0 + dur, timer: setTimeout(() => { if (!sessions.has(s.sid) || !s.crafting) return; if (Math.hypot(s.x - sx, s.y - sy) > 1.2) { s.crafting = null; toast(s, '움직여서 제작이 취소됐어요', '#ff9a5a'); pushMe(s); return; } const r = craftOnce(s, rc); saveSoon(); if (r === 'mat' || left <= 1) { s.crafting = null; if (r === 'mat') toast(s, '재료가 다 떨어졌어요'); pushMe(s); return; } step(left - 1); pushMe(s); }, dur) }; };
  step(times); pushMe(s);
}
const WATERS = new Set(['water', 'deep', 'swamp']);
function startFishing(s, rod) {
  if (s.fishing) return; const tx = Math.floor(s.x), ty = Math.floor(s.y); let ok = false; for (let y = ty - 2; y <= ty + 2 && !ok; y++) for (let x = tx - 2; x <= tx + 2; x++) { if (x < 0 || y < 0 || x >= world.W || y >= world.H) continue; const g = world.ground[y * world.W + x]; if (WATERS.has(g) || (world.tileDefs[g] && world.tileDefs[g].water)) { ok = true; break; } }
  if (!ok) return toast(s, '🎣 물가에서 사용해야 해요', '#ff9a5a');
  const z = zoneAt(s.x, s.y); const T = (z && z.fishTable && z.fishTable.length ? z.fishTable : world.settings.fishTable) || []; if (!T.length) return toast(s, '이곳엔 물고기가 없는 것 같아요…');
  const pow = +rod.rodPow || 1; const dur = Math.max(1500, (2500 + Math.random() * 4500) / pow); const t0 = Date.now(); const sx = s.x, sy = s.y;
  toast(s, '🎣 낚싯대를 던졌어요… (움직이면 취소)', '#9fe2ff');
  s.fishing = { t0, t1: t0 + dur, timer: setTimeout(() => { if (!sessions.has(s.sid) || !s.fishing) return; s.fishing = null; if (Math.hypot(s.x - sx, s.y - sy) > 0.8) { toast(s, '물고기가 도망갔어요', '#aaaaaa'); pushMe(s); return; }
    const night = isNightNow(); const L = T.filter(e => (!e.lv || s.p.lv >= e.lv) && (!e.night || night)); const tot = L.reduce((a, e) => a + e.chance, 0); if (!tot) { toast(s, '아무것도 안 걸렸어요…'); pushMe(s); return; }
    let r = Math.random() * tot, pick = L[0]; for (const e of L) { r -= e.chance; if (r <= 0) { pick = e; break; } }
    giveOrDrop(s, pick.id, pick.n || 1, s.x, s.y); questEvent(s, 'fish', ob => !ob.item || ob.item === pick.id); s.p.mastery = s.p.mastery || {}; s.p.mastery.fish = (s.p.mastery.fish || 0) + 4; gainExp(s, 3); fx({ t: 'chip', x: s.x, y: s.y - 0.3, o: 'water' });
    const it = world.items[pick.id]; toast(s, `🐟 ${it.name} 낚았다!`, ['epic', 'legendary'].includes(it.rarity) ? '#ffd45a' : '#9fe2ff'); if (['epic', 'legendary'].includes(it.rarity)) io.emit('chat', { sys: 1, text: `🎣 ${s.p.name} 님이 ${it.name}을(를) 낚았습니다!` }); pushMe(s); saveSoon(); }, dur) };
}
function isNightNow() { const S = world.settings; if (S.time === 'night') return true; if (S.time === 'day' || S.time === 'dusk') return false; const t = worldTime(); return t >= 0.56 && t < 0.97; }
function respawnMul() { const v = world.settings.respawnMul; return v == null ? 0.7 : +v; }
// PvP: 'flag' = 각자 켜고 끄기(둘 다 켜야 싸움) · 'zone' = PvP 구역에서만 · 'on' = 안전 구역 밖 전부 · 'off' = 금지
function canPvp(a, b) { const m = world.settings.pvp || 'flag'; if (m === 'off' || a === b) return false; const za = zoneAt(a.x, a.y), zb = zoneAt(b.x, b.y); if ((za && za.safe) || (zb && zb.safe)) return false; if (m === 'flag') return !!(a.p.pvp && b.p.pvp); if (m === 'zone') return !!(za && za.pvp && zb && zb.pvp); return true; }
function onPlayerKill(k, v) {
  const now = Date.now(); const kp = k.p, vp = v.p;
  if ((world.settings.pvp || 'flag') === 'flag' && vp.pvp) { kp.pvpWins = (kp.pvpWins || 0) + 1; questEvent(k, 'pvp', () => true); io.emit('chat', { sys: 1, text: `⚔️ ${kp.name} 님이 결투에서 ${vp.name} 님을 이겼습니다!` }); pushMe(k); return; }
  if ((vp.outlaw || 0) > now) { const b = vp.bounty || 0; kp.gold += b; vp.bounty = 0; vp.outlaw = 0; kp.karma = (kp.karma || 0) + 5; chron('⚖️', `${kp.name} 님이 현상수배범 ${vp.name}을(를) 처단했다. (현상금 ${b}G)`); toast(k, `⚖️ 현상금 ${b}G 획득!`, '#ffd45a');
    for (let n = 0; n < 2 && vp.inv.length; n++) { const e = vp.inv.splice(Math.floor(Math.random() * vp.inv.length), 1)[0]; dropItem(e.id, e.n, v.x, v.y); } }
  else { kp.karma = (kp.karma || 0) - 15; kp.outlaw = now + 10 * 60000; kp.bounty = (kp.bounty || 0) + 50 + vp.lv * 10; kp.pk = (kp.pk || 0) + 1; chron('🩸', `${kp.name} 님이 ${vp.name} 님을 살해했다. 현상금 ${kp.bounty}G가 걸렸다!`); io.emit('announce', { text: `🩸 ${kp.name} 현상수배! 현상금 ${kp.bounty}G`, color: '#ff4a4a' }); }
  pushMe(k);
}
function hitPlayers(s, x, y, r, dmg, cone) { s.lastPvp = s.lastPvp || 0; for (const v of sessions.values()) { if (v === s || v.dead) continue; const dx = v.x - x, dy = v.y - y, dd = Math.hypot(dx, dy); if (dd > r) continue; if (cone && dd > 0.6 && (dx * cone[0] + dy * cone[1]) / dd < 0.25) continue; if (!canPvp(s, v)) continue; s.lastPvp = v.lastPvp = Date.now(); hurtPlayer(v, dmg, s.p.name, s); } }
// --- 채집 / 부수기 ---
const objHits = new Map();
function giveOrDrop(s, id, n, x, y) { if (!world.items[id] || n <= 0) return; if (!addItem(s.p, id, n)) dropItem(id, n, x, y); }
function hitObject(s, i) {
  const o = world.deco[i]; if (!o) return false; const x = i % world.W, y = Math.floor(i / world.W); const od = objDef(o); if (!od) return false;
  const built = world.built[i]; const crop = o === 'crop3' || (world.crops[i] && o.startsWith('crop'));
  const hv = harvestOf(o);
  if (!built && !hv && !crop && o !== 'rubble') return false;
  if (!canBuild(s, x, y) && (built || crop)) { toast(s, '🚩 남의 영토라 건드릴 수 없어요', '#ff7a7a'); return true; }
  if (!built && !crop && !s.admin) { const z = zoneAt(x, y); if (z && z.safe) return false; }
  if (o === 'rubble') { toast(s, '잔해는 E로 조사해서 고칠 수 있어요'); return true; }
  const need = built ? (+(world.items[built.item] || {}).hits || 3) : crop ? 1 : hv.hits;
  const h = objHits.get(i); const n = (h && Date.now() - h.t < 8000 ? h.n : 0) + 1; objHits.set(i, { n, t: Date.now() });
  fx({ t: 'chip', i, x: x + 0.5, y: y + 0.6, o });
  if (n < need) return true;
  objHits.delete(i); let to = ''; fx({ t: 'break', i, x: x + 0.5, y: y + 0.6, o });
  if (crop) { const c = world.crops[i]; if (o === 'crop3') { giveOrDrop(s, (c && c.item) || 'it_wheat', 2 + Math.floor(Math.random() * 2), x, y); if (Math.random() < 0.6) giveOrDrop(s, 'it_seed', 1 + Math.floor(Math.random() * 2), x, y); s.p.harvested = (s.p.harvested || 0) + 1; } else giveOrDrop(s, 'it_seed', 1, x, y); delete world.crops[i]; }
  else if (built) { const it = world.items[built.item]; if (it) giveOrDrop(s, it.id, 1, x, y);
    const mt = world.meta[i]; if (mt) { for (const e of mt.items || []) if (mt.owner) dropItem(e.id, e.n, x + 0.5, y + 0.5); if (mt.stall) for (const e of mt.stall.list || []) dropItem(e.id, e.n, x + 0.5, y + 0.5); if (mt.claim) { delete world.claims[mt.claim]; sendDefs('claims'); chron('🏳️', `${s.p.name} 님에 의해 ${(world.players[built.by] || {}).name || '누군가'}의 영토 깃발이 뽑혔다.`); } delete world.meta[i]; io.emit('meta', { i, m: null }); if (mt.owner && built.by !== s.key) chron('🗡️', `${s.p.name} 님이 ${(world.players[built.by] || {}).name || '누군가'}의 보관함을 털었다!`); }
    delete world.built[i]; }
  else { for (const [it, a, b, ch] of hv.drops) if (Math.random() < (ch == null ? 1 : ch)) giveOrDrop(s, it, a + Math.floor(Math.random() * (b - a + 1)), x, y); to = hv.to || ''; questEvent(s, 'harvest', ob => !ob.obj || ob.obj === o); if (hv.regrow) world.regrow.push({ i, o, at: Date.now() + hv.regrow * 1000 * (+world.settings.regrowMul || 1) }); s.p.harvested = (s.p.harvested || 0) + 1; }
  world.deco[i] = to; io.emit('tiles', { d: [[i, to]] }); pushMe(s); saveSoon(); return true;
}

// ---------------- 실행취소 기록 ----------------
const HIST = new Map();
const OP_COLLS = { tileDef: ['tileDefs'], objDef: ['objDefs'], monDef: ['monDefs'], item: ['items'], npc: ['npcs'], npcMove: ['npcs'], spawn: ['spawns'], zone: ['zones'], skillDef: ['skills'], skinDef: ['skins'], recipe: ['recipes'], project: ['projects'], settings: ['settings'], tileOver: ['tileOver'], objOver: ['objOver'] };
const MAP_OPS = { paint: 1, deco: 1, meta: 1 };
const OP_NAME = { paint: '바닥 칠하기', deco: '오브젝트 배치/지우기', meta: '표지판·상자·포탈·게시판', del: '삭제', tileDef: '타일 만들기/수정', objDef: '오브젝트 만들기/수정', monDef: '몬스터 만들기/수정', item: '아이템 만들기/수정', npc: 'NPC 만들기/수정', npcMove: 'NPC 옮기기', spawn: '스폰존', zone: '구역', skillDef: '스킬', skinDef: '캐릭터', recipe: '제작법', project: '공동 프로젝트', settings: '월드 설정', bulkDefs: '시트 한꺼번에 만들기', tileOver: '기본 타일 수정', objOver: '기본 오브젝트 수정' };
function cloneColl(k) { if (k === 'settings') return Object.assign({}, world.settings); const c = {}; for (const [id, v] of Object.entries(world[k] || {})) c[id] = (k === 'npcs' && v && typeof v === 'object') ? Object.assign({}, v) : v; return c; }
function sameColl(a, b) { const ka = Object.keys(a), kb = Object.keys(b); if (ka.length !== kb.length) return false; for (const k of ka) { const x = a[k], y = b[k]; if (x === y) continue; if (x && y && typeof x === 'object' && typeof y === 'object' && JSON.stringify(x) === JSON.stringify(y)) continue; return false; } return true; }

// ---------------- 소켓 ----------------
const loginFails = new Map();
function publicDefs() { const { tileDefs, objDefs, monDefs, items, npcs, spawns, zones, settings, skills, skins, recipes, projects, claims, objOver, tileOver, music } = world; return { tileDefs, objDefs, monDefs, items, npcs, spawns, zones, settings, skills, skins, recipes, projects, claims, objOver, tileOver, music, harvest: HARVEST, market: world.market, world: worldInfo(), chron: world.chron.slice(-30) }; }
function completeProject(pj) {
  pj.done = true; const top = Object.entries(pj.contrib).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${(world.players[k] || {}).name || k}(${n})`); const e = pj.eff || {};
  if (e.type === 'buff') world.state.buff = { exp: +e.exp || 1.5, drop: +e.drop || 1, until: Date.now() + (+e.min || 60) * 60000, why: pj.name };
  if (e.type === 'build' && e.rect) { const g = [], d = []; for (let y = e.rect.y; y < e.rect.y + e.rect.h; y++) for (let x = e.rect.x; x < e.rect.x + e.rect.w; x++) { if (x < 0 || y < 0 || x >= world.W || y >= world.H) continue; const i = y * world.W + x; if (e.tile) { world.ground[i] = e.tile; g.push([i, e.tile]); } if (e.obj !== undefined) { world.deco[i] = e.obj; d.push([i, e.obj]); } } io.emit('tiles', { g, d }); }
  io.emit('announce', { text: `🎉 공동 프로젝트 [${pj.name}] 완성!`, color: '#7ee787' }); chron('🎉', `모두의 힘으로 [${pj.name}]이(가) 완성되었다. 공헌자: ${top.join(', ')}`);
  if (pj.repeat) setTimeout(() => { pj.done = false; pj.have = {}; pj.contrib = {}; sendDefs('projects'); }, 60 * 60000);
  saveSoon();
}
function sendDefs(k) { io.emit('defs', { k, v: world[k] }); saveSoon(); }

io.on('connection', (so) => {
  let s = null;
  so.emit('hello', { worldName: world.settings.worldName, motd: world.settings.motd, online: sessions.size });

  so.on('login', (o = {}) => {
    if (s) return;
    const name = str(o.name, 12).trim(); const pin = str(o.pin, 12);
    if (name.length < 1) return so.emit('loginErr', '이름을 입력해 주세요');
    if (!/^\d{4,8}$/.test(pin)) return so.emit('loginErr', 'PIN은 숫자 4~8자리예요');
    const key = name.toLowerCase();
    for (const x of sessions.values()) if (x.key === key) return so.emit('loginErr', '이미 접속 중인 이름이에요');
    let p = world.players[key];
    if (p && p.pin !== hashPin(pin)) return so.emit('loginErr', 'PIN이 틀렸어요 (다른 사람이 쓰는 이름일 수도 있어요)');
    if (!p) {
      p = world.players[key] = { name, pin: hashPin(pin), x: world.settings.spawnX + 0.5, y: world.settings.spawnY + 0.5, lv: 1, exp: 0, hp: 62, gold: 30, inv: [], eq: {}, quests: {}, opened: {}, look: {} };
      addItem(p, 'it_wsword'); addItem(p, 'it_potion', 3); addItem(p, 'it_apple', 2);
      if (world.items.it_wsword) p.eq.weapon = undefined;
    }
    p.skills = p.skills || []; if (p.skin === undefined) p.skin = '';
    const lk = o.look || {}; const hex = v => (/^#[0-9a-f]{6}$/i.test(v) ? v : null);
    p.look = { skin: hex(lk.skin) || p.look.skin || '#f2c9a0', hair: hex(lk.hair) || p.look.hair || '#5a3a22', shirt: hex(lk.shirt) || p.look.shirt || '#3b7dd8', pants: hex(lk.pants) || p.look.pants || '#2c2f4a', style: num(lk.style, p.look.style || 0, 0, 3) };
    s = { sid: so.id, key, p, x: p.x, y: p.y, dir: 0, moving: false, admin: false, god: false, buffs: {}, lastAtk: 0 };
    if (blocked(s.x, s.y)) { s.x = world.settings.spawnX + 0.5; s.y = world.settings.spawnY + 0.5; }
    sessions.set(so.id, s); s.st = stats(s); if (p.hp <= 0) p.hp = s.st.mhp;
    so.emit('welcome', { id: so.id, me: meData(s), map: { W: world.W, H: world.H, ground: world.ground, deco: world.deco, meta: world.meta }, defs: publicDefs(), BT, BO });
    io.emit('chat', { sys: 1, text: `👋 ${p.name} 님이 접속했습니다. (접속자 ${sessions.size}명)` });
  });

  so.on('move', (o = {}) => {
    if (!s) return; const x = num(o.x, s.x), y = num(o.y, s.y);
    const st = s.st || stats(s); const lim = st.spd * 0.35 + 1.2;
    if (Math.hypot(x - s.x, y - s.y) > lim && !s.admin) { so.emit('teleport', { x: s.x, y: s.y }); return; }
    if (blocked(x, y, 0.25) && !s.admin) { return; }
    s.x = x; s.y = y; s.dir = num(o.dir, 0, 0, 3); s.moving = !!o.mv;
    const i = Math.floor(y) * world.W + Math.floor(x); const mt = world.meta[i];
    if (mt && mt.warp && objDef(world.deco[i]) && objDef(world.deco[i]).kind === 'portal' && Date.now() > (s.warpCool || 0)) {
      const tx = mt.warp.x + 0.5, ty = mt.warp.y + 0.5; if (!blocked(tx, ty)) { s.x = tx; s.y = ty; s.warpCool = Date.now() + 1500; so.emit('teleport', { x: tx, y: ty, fx: 1 }); }
    }
  });

  so.on('attack', (o = {}) => {
    if (!s) return; const now = Date.now(); const st = s.st || stats(s); if (now - s.lastAtk < st.cd - 30) return; s.lastAtk = now; s.atkT = now;
    let ax = num(o.ax, 0, -1, 1), ay = num(o.ay, 1, -1, 1); const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l;
    const crit = Math.random() < 0.12;
    if (st.ranged) { projs.push({ id: projSeq++, x: s.x + ax * 0.4, y: s.y - 0.1 + ay * 0.4, vx: ax * 10, vy: ay * 10, life: 0.9, own: s.sid, dmg: st.atk, crit, gather: 1, k: (() => { const w = world.items[s.p.eq.weapon] || {}; return w.anims && w.anims.proj ? 'it:' + w.id : (w.proj || 'fire'); })() }); return; }
    for (const m of [...mons.values()]) {
      const d = world.monDefs[m.d]; const size = d ? (+d.size || 1) : 1; const dx = m.x - s.x, dy = m.y - s.y, dd = Math.hypot(dx, dy);
      if (dd > 1.55 + size * 0.35) continue; if (dd > 0.6 && (dx * ax + dy * ay) / dd < 0.25) continue;
      hitMonster(m, s, st.atk, crit);
    }
    hitPlayers(s, s.x, s.y, 1.6, st.atk, [ax, ay]);
    // 앞 칸의 오브젝트 채집/부수기
    const tx = Math.floor(s.x + ax * 0.95), ty = Math.floor(s.y - 0.1 + ay * 0.95); if (tx >= 0 && ty >= 0 && tx < world.W && ty < world.H) { if (!hitObject(s, ty * world.W + tx)) { const t2x = Math.floor(s.x + ax * 0.5), t2y = Math.floor(s.y + ay * 0.5); if (t2x !== tx || t2y !== ty) hitObject(s, t2y * world.W + t2x); } }
  });

  so.on('useItem', (o = {}) => {
    if (!s) return; const idx = num(o.slot, -1); const e = s.p.inv[idx]; if (!e) return; const it = world.items[e.id]; if (!it) return;
    if (EQUIP_SLOTS.includes(it.type)) { const prev = s.p.eq[it.type]; s.p.eq[it.type] = e.id; s.p.inv.splice(idx, 1); if (prev) addItem(s.p, prev); s.st = stats(s); toast(s, `${it.name} 장착!`); }
    else if (it.type === 'consumable') {
      const st = s.st || stats(s); const ef = it.effect || 'heal';
      if (ef === 'heal') { s.p.hp = Math.min(st.mhp, s.p.hp + (+it.heal || 20)); fx({ t: 'heal', x: s.x, y: s.y - 0.6, v: +it.heal || 20 }); }
      else if (ef === 'buff_atk') { s.buffs.atk = Date.now() + 30000; toast(s, '💪 공격력 증가!', '#ff9a5a'); }
      else if (ef === 'buff_spd') { s.buffs.spd = Date.now() + 30000; toast(s, '💨 이동속도 증가!', '#7ee787'); }
      else if (ef === 'home') { s.x = world.settings.spawnX + 0.5; s.y = world.settings.spawnY + 0.5; so.emit('teleport', { x: s.x, y: s.y, fx: 1 }); }
      else if (ef === 'exp') { gainExp(s, +it.heal || 50); toast(s, `✨ 경험치 +${+it.heal || 50}`); }
      else if (ef === 'full') { s.p.hp = st.mhp; fx({ t: 'heal', x: s.x, y: s.y - 0.6, v: st.mhp }); }
      else if (ef === 'buff_def') { s.buffs.def = Date.now() + 30000; toast(s, '🛡️ 방어력 증가!', '#9fe2ff'); }
      else if (ef === 'teleport') { const tx = (it.tx || 0) + 0.5, ty = (it.ty || 0) + 0.5; if (blocked(tx, ty)) return toast(s, '그곳은 막혀 있어요'); s.x = tx; s.y = ty; so.emit('teleport', { x: tx, y: ty, fx: 1 }); }
      else if (ef === 'summon') { if (!world.monDefs[it.mon]) return; const k = Math.max(1, +it.heal || 1); for (let j = 0; j < Math.min(20, k); j++) { const q = randFree(s.x, s.y, 2.5); if (q) spawnMonster(it.mon, q.x, q.y, null); } toast(s, `👾 ${world.monDefs[it.mon].name} 소환!`, '#ff9a9a'); }
      else if (ef === 'box') { const got = []; for (const b0 of it.box || []) if (Math.random() < b0.chance) { giveOrDrop(s, b0.id, b0.n, s.x, s.y); got.push(1); } if (+it.boxGold) { const g = Math.round(+it.boxGold * (0.5 + Math.random())); s.p.gold += g; } fx({ t: 'chest', x: s.x, y: s.y }); if (!got.length && !+it.boxGold) toast(s, '꽝! 텅 비었어요…', '#aaaaaa'); }
      else if (ef === 'gold') { s.p.gold += +it.heal || 0; }
      else if (ef === 'food') { s.food = { name: it.name, until: Date.now() + (+it.fDur || 60) * 1000, atk: +it.fAtk || 0, def: +it.fDef || 0, spd: +it.fSpd || 0, mhp: +it.fMhp || 0, regen: +it.regen || 0, img: it.img }; s.st = stats(s); fx({ t: 'heal', x: s.x, y: s.y - 0.6, v: +it.heal || 0 }); toast(s, `🍽️ ${it.name} — 배부름 효과 ${Math.round(+it.fDur || 60)}초`, '#ffd45a'); }
      else if (ef === 'learn') { const ls = (it.learn || []).filter(x => world.recipes[x]); if (!ls.length) return toast(s, '이 책엔 아무것도 적혀 있지 않아요'); const kn = new Set(s.p.known || []); const nw = ls.filter(x => !kn.has(x)); if (!nw.length) return toast(s, '이미 다 아는 레시피예요'); for (const x of nw) kn.add(x); s.p.known = [...kn]; toast(s, `📗 레시피 습득: ${nw.map(x => (world.items[world.recipes[x].out] || {}).name).join(', ')}`, '#7ee787'); }
      else if (ef === 'mastery') { const c = it.mcat || 'craft'; s.p.mastery = s.p.mastery || {}; s.p.mastery[c] = (s.p.mastery[c] || 0) + (+it.heal || 50); toast(s, `🎓 ${catName(c)} 숙련도 +${+it.heal || 50}`, '#9fe2ff'); }
      else if (ef === 'cleanse') { s.food = null; s.st = stats(s); toast(s, '✨ 몸이 개운해졌어요 (음식 효과 초기화)'); }
      else if (ef === 'karma') { s.p.karma = (s.p.karma || 0) + (+it.heal || 5); toast(s, `😇 선행 점수 +${+it.heal || 5}`, '#7ee787'); }
      else if (ef === 'fish') { startFishing(s, it); pushMe(s); return; }
      else if (ef === 'skin') { if (!world.skins[it.skinId]) return; s.p.ownSkins = [...new Set([...(s.p.ownSkins || []), it.skinId])]; s.p.skin = it.skinId; toast(s, `👕 [${world.skins[it.skinId].name}] 획득!`, '#ffd45a'); }
      if (+it.heal && !['heal', 'exp', 'summon', 'gold'].includes(ef)) s.p.hp = Math.min(st.mhp, s.p.hp + (+it.heal));
      e.n--; if (e.n <= 0) s.p.inv.splice(idx, 1); questEvent(s, 'use', ob => !ob.item || ob.item === it.id);
    } else if (it.type === 'skillbook') {
      const sk = world.skills[it.skill]; if (!sk) return toast(s, '알 수 없는 스킬이에요');
      if (s.p.skills.includes(sk.id)) return toast(s, '이미 배운 스킬이에요');
      if (s.p.lv < (+sk.lv || 1)) return toast(s, `레벨 ${sk.lv} 이상 필요해요`, '#ff7a7a');
      s.p.skills.push(sk.id); e.n--; if (e.n <= 0) s.p.inv.splice(idx, 1); toast(s, `📖 [${sk.name}] 습득! (Z·X·C·V)`, '#ffd45a'); fx({ t: 'lvl', x: s.x, y: s.y });
    } else return toast(s, '사용할 수 없는 아이템이에요');
    s.st = stats(s); pushMe(s); saveSoon();
  });
  so.on('unequip', (o = {}) => { if (!s) return; const slot = str(o.slot); const id = s.p.eq[slot]; if (!id) return; if (!addItem(s.p, id)) return toast(s, '가방이 가득 찼어요'); delete s.p.eq[slot]; s.st = stats(s); if (s.p.hp > s.st.mhp) s.p.hp = s.st.mhp; pushMe(s); saveSoon(); });
  so.on('dropItem', (o = {}) => { if (!s) return; const idx = num(o.slot, -1); const e = s.p.inv[idx]; if (!e) return; s.p.inv.splice(idx, 1); const d = { id: dropSeq++, item: e.id, n: e.n, x: s.x + (Math.random() - 0.5) * 2.5, y: s.y + 1.6, t: Date.now() }; if (blocked(d.x, d.y)) { d.x = s.x; d.y = s.y - 1.5; } drops.set(d.id, d); pushMe(s); });
  so.on('swapInv', (o = {}) => { if (!s) return; const a = num(o.a, -1), b = num(o.b, -1); const inv = s.p.inv; if (!inv[a] || b < 0 || b >= 30) return; if (b >= inv.length) { inv.push(inv.splice(a, 1)[0]); } else { [inv[a], inv[b]] = [inv[b], inv[a]]; } pushMe(s); });

  const nearNpc = id => { const n = world.npcs[id]; return n && Math.hypot(n.x + 0.5 - s.x, n.y + 0.5 - s.y) < 3 ? n : null; };
  so.on('buy', (o = {}) => {
    if (!s) return; const n = nearNpc(str(o.npc)); if (!n) return; const id = str(o.item); if (!(n.shop || []).includes(id)) return; const it = world.items[id]; if (!it) return;
    if ((s.p.outlaw || 0) > Date.now()) return toast(s, '현상수배범과는 거래 안 해!', '#ff7a7a');
    const price = priceBuy(it); world.market[id] = (world.market[id] || 0) - 1; if (s.p.gold < price) return toast(s, '골드가 부족해요', '#ff7a7a');
    if (!addItem(s.p, id)) return toast(s, '가방이 가득 찼어요'); s.p.gold -= price; toast(s, `${it.name} 구매!`); questEvent(s, 'buy', ob => !ob.item || ob.item === id); pushMe(s); saveSoon();
  });
  so.on('sell', (o = {}) => {
    if (!s) return; const n = nearNpc(str(o.npc)); if (!n || !(n.shop || []).length) return; const idx = num(o.slot, -1); const e = s.p.inv[idx]; if (!e) return; const it = world.items[e.id];
    if ((s.p.outlaw || 0) > Date.now()) return toast(s, '현상수배범과는 거래 안 해!', '#ff7a7a'); const price = it ? priceSell(it) : 0; if (it) world.market[it.id] = (world.market[it.id] || 0) + 1; s.p.gold += price; questEvent(s, 'sell', ob => !ob.item || ob.item === e.id); e.n--; if (e.n <= 0) s.p.inv.splice(idx, 1); toast(s, `+${price} 골드`, '#ffd45a'); pushMe(s); saveSoon();
  });
  so.on('quest', (o = {}) => {
    if (!s) return; const [n, q] = findQuest(str(o.q, 40)); if (!n) return; const p = s.p; const st = p.quests[q.id];
    if (o.act === 'accept') { if (!nearNpc(n.id)) return; startQuest(s, n, q); }
    else if (o.act === 'complete') { const tn = world.npcs[q.turnin] || n; if (!nearNpc(tn.id) && !q.auto) return toast(s, `${tn.name}에게 가야 해요`); completeQuest(s, n, q, num(o.choice, -1, -1, 99) | 0); }
    else if (o.act === 'abandon') { if (st && !st.done) { if (st.times) p.quests[q.id] = { k: [], done: true, times: st.times, at: st.at }; else delete p.quests[q.id]; toast(s, '퀘스트를 포기했어요'); } }
    else if (o.act === 'title') { const t = str(o.title, 16); if (!t || (p.titles || []).includes(t)) p.title = t; }
    pushMe(s); saveSoon();
  });
  so.on('pvpToggle', () => { if (!s) return; const m = world.settings.pvp || 'flag'; if (m !== 'flag') return toast(s, m === 'off' ? '이 서버는 PvP가 꺼져 있어요' : '이 서버는 운영자가 정한 PvP 규칙을 따라요');
    if (s.p.pvp && Date.now() - (s.lastPvp || 0) < 20000) return toast(s, '전투 중에는 20초 동안 끌 수 없어요', '#ff7a7a'); s.p.pvp = !s.p.pvp; toast(s, s.p.pvp ? '⚔️ PvP 켜짐 — PvP를 켠 다른 모험가와 싸울 수 있어요' : '🕊️ PvP 꺼짐', s.p.pvp ? '#ff7a7a' : '#7ee787'); pushMe(s); saveSoon(); });
  so.on('talk', (o = {}) => { if (!s) return; const n = nearNpc(str(o.npc)); if (!n) return; questEvent(s, 'talk', ob => ob.npc === n.id);
    questEvent(s, 'deliver', ob => { if (ob.npc !== n.id || invCount(s.p, ob.item) < ob.n) return false; let left = ob.n; for (let k = s.p.inv.length - 1; k >= 0 && left > 0; k--) { const e = s.p.inv[k]; if (e.id !== ob.item) continue; const t = Math.min(left, e.n); e.n -= t; left -= t; if (e.n <= 0) s.p.inv.splice(k, 1); } toast(s, `📦 ${(world.items[ob.item] || {}).name} ${ob.n}개를 ${n.name}에게 전달했어요`, '#9fe2ff'); return true; }); });
  const near = (i, d = 2.5) => { const x = i % world.W, y = Math.floor(i / world.W); return Number.isInteger(i) && i >= 0 && i < world.W * world.H && Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y) <= d; };
  so.on('place', (o = {}) => {
    if (!s) return; const e = s.p.inv[num(o.slot, -1)]; const i = num(o.i, -1) | 0; if (!e || !near(i, 5.5)) return; const it = world.items[e.id]; if (!it || (it.type !== 'block' && it.type !== 'seed')) return;
    const x = i % world.W, y = Math.floor(i / world.W);
    if (!canBuild(s, x, y)) return toast(s, '🚩 여기는 지을 수 없어요 (안전 구역이거나 남의 영토)', '#ff7a7a');
    if (footAt(x, y)) return toast(s, '건물이 있는 자리예요', '#ff7a7a');
    if (it.type === 'block' && !s.admin && !world.settings.freeBuild && (objDef(it.place) || {}).kind !== 'claim') { const c = claimAt(x, y); if (!c || !(c.owner === s.key || (c.friends || []).includes(s.key))) return toast(s, '🚩 건축은 내 영토(또는 친구로 등록된 영토) 안에서만 할 수 있어요. 먼저 영토 깃발을 세우세요!', '#ff7a7a'); }
    for (const v of sessions.values()) if (Math.floor(v.x) === x && Math.floor(v.y) === y && it.type === 'block' && !String(it.place).startsWith('tile:')) return toast(s, '누군가 서 있어요');
    if (it.type === 'seed') { if (world.ground[i] !== 'farm' || world.deco[i]) return toast(s, '빈 밭에만 심을 수 있어요'); world.deco[i] = 'crop1'; world.crops[i] = { stage: 1, next: Date.now() + (+world.settings.cropTime || 60) * 1000, item: it.yield || 'it_wheat', by: s.key }; io.emit('tiles', { d: [[i, 'crop1']] }); }
    else if (String(it.place).startsWith('tile:')) { const t = it.place.slice(5); if (!BT[t] && !world.tileDefs[t]) return; if (world.deco[i] && objDef(world.deco[i]) && objDef(world.deco[i]).solid) return toast(s, '위에 물건이 있어요'); if (world.ground[i] === t) return; if (tileDef(world.ground[i]).solid && t !== 'bridge' && !(world.ground[i] === 'water' || world.ground[i] === 'deep')) return toast(s, '여기엔 깔 수 없어요'); world.ground[i] = t; io.emit('tiles', { g: [[i, t]] }); }
    else { const ob = it.place; if (!objDef(ob)) return; if (world.deco[i]) return toast(s, '이미 무언가 있어요'); if (tileDef(world.ground[i]).solid) return toast(s, '여기엔 놓을 수 없어요');
      let mt = null; const kind = objDef(ob).kind;
      if (kind === 'claim') { { const mxc = world.settings.maxClaims == null ? 1 : +world.settings.maxClaims; if (Object.values(world.claims).filter(c => c.owner === s.key).length >= mxc && !s.admin) return toast(s, mxc <= 1 ? '영토는 한 사람당 1개만 만들 수 있어요 (기존 깃발을 부수면 새로 세울 수 있어요)' : `영토는 최대 ${mxc}개까지예요`, '#ff7a7a'); } const R0 = 5; for (const c of Object.values(world.claims)) if (Math.abs(c.x - x) <= c.r + R0 && Math.abs(c.y - y) <= c.r + R0) return toast(s, '다른 영토와 너무 가까워요'); for (const z of Object.values(world.zones)) if (z.safe && x + R0 >= z.x && x - R0 < z.x + z.w && y + R0 >= z.y && y - R0 < z.y + z.h) return toast(s, '안전 구역 근처엔 영토를 만들 수 없어요'); if (!s.admin) { for (const sp of Object.values(world.spawns)) { const cx = sp.x + 0.5, cy = sp.y + 0.5; const dx = Math.max(x - R0 - cx, 0, cx - (x + R0 + 1)), dy = Math.max(y - R0 - cy, 0, cy - (y + R0 + 1)); if (Math.hypot(dx, dy) <= (+sp.r || 4) + 1) return toast(s, `👾 몬스터 리젠존${sp.name ? ' [' + sp.name + ']' : ''}과 겹쳐서 영토를 만들 수 없어요`, '#ff7a7a'); }
          for (const z of Object.values(world.zones)) if (z.spawnTable && +z.spawnTable.max > 0 && (z.spawnTable.list || []).length && x + R0 >= z.x && x - R0 < z.x + z.w && y + R0 >= z.y && y - R0 < z.y + z.h) return toast(s, `👾 몬스터가 리젠되는 구역 [${z.name}]이라 영토를 만들 수 없어요`, '#ff7a7a'); }
        const cid = uid('cl'); world.claims[cid] = { id: cid, owner: s.key, name: s.p.name, x, y, r: R0, friends: [], t: Date.now() }; mt = { claim: cid }; sendDefs('claims'); chron('🚩', `${s.p.name} 님이 (${x}, ${y})에 깃발을 꽂고 영토를 세웠다.`); }
      if (kind === 'storage' || kind === 'bed') mt = { owner: s.key, oname: s.p.name, items: kind === 'storage' ? [] : undefined };
      if (kind === 'stall') mt = { stall: { owner: s.key, oname: s.p.name, list: [] } };
      if (kind === 'sign' || ob === 'sign') mt = { text: str(o.text, 300) || `${s.p.name}의 표지판` };
      world.deco[i] = ob; world.built[i] = { by: s.key, item: it.id }; io.emit('tiles', { d: [[i, ob]] }); if (mt) { world.meta[i] = mt; io.emit('meta', { i, m: mt }); } }
    questEvent(s, 'build', ob => !ob.item || ob.item === it.id); e.n--; if (e.n <= 0) s.p.inv.splice(s.p.inv.indexOf(e), 1); s.p.built = (s.p.built || 0) + 1;
    if (s.p.built === 100 || s.p.built === 500) chron('🏗️', `${s.p.name} 님이 블록 ${s.p.built}개를 쌓아 올린 건축가가 되었다.`);
    pushMe(s); saveSoon();
  });
  so.on('craftCancel', () => { if (s && s.crafting) { clearTimeout(s.crafting.timer); s.crafting = null; toast(s, '제작을 멈췄어요'); pushMe(s); } });
  so.on('fishCancel', () => { if (s && s.fishing) { clearTimeout(s.fishing.timer); s.fishing = null; pushMe(s); } });
  so.on('craft', (o = {}) => {
    if (!s) return; const rc = world.recipes[str(o.id)]; if (!rc || !world.items[rc.out]) return; const times = num(o.times, 1, 1, 50) | 0;
    if (s.crafting) return toast(s, '이미 무언가를 만들고 있어요');
    if (rc.learn && !s.admin && !(s.p.known || []).includes(rc.id)) return toast(s, '아직 배우지 않은 레시피예요 (레시피 책이 필요해요)', '#ff7a7a');
    if (+rc.lv > s.p.lv && !s.admin) return toast(s, `레벨 ${rc.lv} 이상만 만들 수 있어요`, '#ff7a7a');
    if (+rc.mlv && mLv(s.p, rc.cat) < +rc.mlv && !s.admin) return toast(s, `${catName(rc.cat)} 숙련도 ${rc.mlv} 이상이 필요해요`, '#ff7a7a');
    if (rc.st && !nearStation(s, rc.st)) return toast(s, `${stationName(rc.st)} 근처에서 만들 수 있어요`, '#ff7a7a');
    craftLoop(s, rc, times); });
  so.on('craftOld', (o = {}) => {
    if (!s) return; const rc = world.recipes[str(o.id)]; if (!rc || !world.items[rc.out]) return; const times = num(o.times, 1, 1, 50) | 0;
    if (rc.st) { let ok = false; const tx = Math.floor(s.x), ty = Math.floor(s.y); for (let y = ty - 3; y <= ty + 3 && !ok; y++) for (let x = tx - 3; x <= tx + 3; x++) { if (x < 0 || y < 0 || x >= world.W || y >= world.H) continue; if (world.deco[y * world.W + x] === rc.st) { ok = true; break; } } if (!ok) return toast(s, `${(BO[rc.st] || {}).n || rc.st} 근처에서 만들 수 있어요`, '#ff7a7a'); }
    const cnt = id => s.p.inv.filter(e => e.id === id).reduce((a, e) => a + e.n, 0);
    let made = 0; for (let t = 0; t < times; t++) { if (!rc.ins.every(x => cnt(x.id) >= x.n)) break; for (const x of rc.ins) { let left = x.n; for (let k = s.p.inv.length - 1; k >= 0 && left > 0; k--) { const e = s.p.inv[k]; if (e.id !== x.id) continue; const take = Math.min(left, e.n); e.n -= take; left -= take; if (e.n <= 0) s.p.inv.splice(k, 1); } } giveOrDrop(s, rc.out, rc.n || 1, s.x, s.y); made++; }
    if (!made) return toast(s, '재료가 부족해요', '#ff7a7a'); toast(s, `🔨 ${world.items[rc.out].name} x${made * (rc.n || 1)} 제작!`, '#9fe2ff'); fx({ t: 'chip', x: s.x, y: s.y - 0.3, o: 'craft' }); pushMe(s); saveSoon();
  });
  const canOpen = (i, mt) => s.admin || mt.owner === s.key || (() => { const c = claimAt(i % world.W, Math.floor(i / world.W)); return c && (c.owner === s.key || (c.friends || []).includes(s.key)); })();
  so.on('storage', (o = {}) => {
    if (!s) return; const i = num(o.i, -1) | 0; if (!near(i)) return; const mt = world.meta[i]; if (!mt || !Array.isArray(mt.items) || world.deco[i] !== 'storage' && !(objDef(world.deco[i]) || {}).kind === 'storage') return; if (!canOpen(i, mt)) return toast(s, `🔒 ${mt.oname || '누군가'}의 보관함이에요`, '#ff7a7a');
    if (o.act === 'put') { const k = num(o.slot, -1); const e = s.p.inv[k]; if (!e) return; if (mt.items.length >= 20) return toast(s, '보관함이 가득 찼어요'); s.p.inv.splice(k, 1); const ex = mt.items.find(x => x.id === e.id && STACKABLE[(world.items[e.id] || {}).type]); if (ex) ex.n += e.n; else mt.items.push(e); }
    else if (o.act === 'take') { const k = num(o.k, -1); const e = mt.items[k]; if (!e) return; if (!addItem(s.p, e.id, e.n)) return toast(s, '가방이 가득 찼어요'); mt.items.splice(k, 1); }
    so.emit('storageData', { i, items: mt.items, oname: mt.oname }); pushMe(s); saveSoon();
  });
  so.on('stall', (o = {}) => {
    if (!s) return; const i = num(o.i, -1) | 0; if (!near(i, 3)) return; const mt = world.meta[i]; if (!mt || !mt.stall) return; const st = mt.stall; const mine = st.owner === s.key || s.admin;
    if (o.act === 'list' && mine) { const e = s.p.inv[num(o.slot, -1)]; if (!e) return; if (st.list.length >= 12) return toast(s, '노점은 12칸까지예요'); s.p.inv.splice(s.p.inv.indexOf(e), 1); st.list.push({ id: e.id, n: e.n, price: num(o.price, 10, 1, 1e8) | 0 }); }
    else if (o.act === 'unlist' && mine) { const e = st.list[num(o.k, -1)]; if (!e) return; if (!addItem(s.p, e.id, e.n)) return toast(s, '가방이 가득 찼어요'); st.list.splice(st.list.indexOf(e), 1); }
    else if (o.act === 'buy' && !mine) { const e = st.list[num(o.k, -1)]; if (!e) return; if (s.p.gold < e.price) return toast(s, '골드가 부족해요', '#ff7a7a'); if (!addItem(s.p, e.id, 1)) return toast(s, '가방이 가득 찼어요'); s.p.gold -= e.price; e.n--; if (e.n <= 0) st.list.splice(st.list.indexOf(e), 1);
      const op = world.players[st.owner]; if (op) { op.gold += e.price; op.sales = (op.sales || 0) + e.price; const x = sessByKey(st.owner); if (x) { toast(x, `💰 노점에서 ${(world.items[e.id] || {}).name} 판매! +${e.price}G (구매자: ${s.p.name})`, '#ffd45a'); pushMe(x); } } toast(s, `${(world.items[e.id] || {}).name} 구매!`); }
    else if (o.act === 'name' && mine) st.title = str(o.title, 30);
    io.emit('meta', { i, m: mt }); so.emit('stallData', { i, st }); pushMe(s); saveSoon();
  });
  so.on('bed', (o = {}) => { if (!s) return; const i = num(o.i, -1) | 0; if (!near(i)) return; if (world.deco[i] !== 'bed') return; const mt = world.meta[i]; if (mt && mt.owner && mt.owner !== s.key && !canOpen(i, mt)) return toast(s, '남의 침대예요'); s.p.home = { x: i % world.W, y: Math.floor(i / world.W) }; toast(s, '🛏️ 이제 여기서 부활해요', '#9fe2ff'); saveSoon(); });
  so.on('repair', (o = {}) => {
    if (!s) return; const i = num(o.i, -1) | 0; if (!near(i)) return; if (world.deco[i] !== 'rubble') return; const r = world.ruins.find(x => x.i === i);
    const cnt = id => s.p.inv.filter(e => e.id === id).reduce((a, e) => a + e.n, 0); if (cnt('it_wood') < 2 || cnt('it_stone') < 1) return toast(s, '수리에 나무 2, 돌 1이 필요해요', '#ff7a7a');
    for (const [id, n0] of [['it_wood', 2], ['it_stone', 1]]) { let left = n0; for (let k = s.p.inv.length - 1; k >= 0 && left > 0; k--) { const e = s.p.inv[k]; if (e.id !== id) continue; const t = Math.min(left, e.n); e.n -= t; left -= t; if (e.n <= 0) s.p.inv.splice(k, 1); } }
    const to = r ? r.o : ''; world.ruins = world.ruins.filter(x => x.i !== i); world.deco[i] = to; io.emit('tiles', { d: [[i, to]] }); s.p.karma = (s.p.karma || 0) + 1; s.p.contrib = (s.p.contrib || 0) + 3; toast(s, '🔧 수리 완료! (선행 +1)', '#7ee787');
    if (!world.ruins.length) chron('🔧', `${s.p.name} 님의 손으로 마을 복구가 끝났다.`); pushMe(s); saveSoon();
  });
  so.on('contribute', (o = {}) => {
    if (!s) return; const pj = world.projects[str(o.project)]; if (!pj || pj.done) return; let ok = false; for (const [k, m] of Object.entries(world.meta)) if (m.project === pj.id && near(+k, 3.5)) ok = true; if (!ok && !s.admin) return toast(s, '게시판 근처에서 기부할 수 있어요');
    const nd = pj.need.find(x => x.id === o.item); if (!nd) return; const left = nd.n - (pj.have[nd.id] || 0); const have = s.p.inv.filter(e => e.id === nd.id).reduce((a, e) => a + e.n, 0); let n = Math.min(left, have, num(o.n, 1, 1, 9999) | 0); if (n <= 0) return toast(s, '줄 수 있는 재료가 없어요');
    const give = n; for (let k = s.p.inv.length - 1; k >= 0 && n > 0; k--) { const e = s.p.inv[k]; if (e.id !== nd.id) continue; const t = Math.min(n, e.n); e.n -= t; n -= t; if (e.n <= 0) s.p.inv.splice(k, 1); }
    pj.have[nd.id] = (pj.have[nd.id] || 0) + give; pj.contrib[s.key] = (pj.contrib[s.key] || 0) + give; s.p.contrib = (s.p.contrib || 0) + give; if (give >= 10) s.p.karma = (s.p.karma || 0) + Math.floor(give / 10);
    toast(s, `🙏 ${(world.items[nd.id] || {}).name} ${give}개 기부!`, '#9fe2ff');
    if (pj.need.every(x => (pj.have[x.id] || 0) >= x.n)) completeProject(pj);
    sendDefs('projects'); pushMe(s);
  });
  so.on('claimFriend', (o = {}) => { if (!s) return; const c = world.claims[str(o.id)]; if (!c || (c.owner !== s.key && !s.admin)) return; const k = str(o.name, 12).toLowerCase(); if (!world.players[k]) return toast(s, '그런 모험가는 없어요'); c.friends = c.friends || []; if (o.remove) c.friends = c.friends.filter(x => x !== k); else if (!c.friends.includes(k)) c.friends.push(k); sendDefs('claims'); toast(s, o.remove ? '친구 제외' : `${world.players[k].name}님이 이제 여기서 건축할 수 있어요`); });
  so.on('getChron', () => { if (!s) return; const P = Object.values(world.players); const top = (f, n = 10) => P.map(p => ({ name: p.name, v: f(p) || 0 })).filter(x => x.v).sort((a, b) => b.v - a.v).slice(0, n);
    so.emit('chronData', { kills: world.killCount || {}, list: world.chron.slice(-200), ranks: { lv: top(p => p.lv * 1e6 + p.exp), kills: top(p => p.kills), contrib: top(p => p.contrib), karma: top(p => p.karma), villain: top(p => -(p.karma || 0)), rich: top(p => p.gold), built: top(p => p.built), sales: top(p => p.sales) }, firsts: world.firsts, info: worldInfo() }); });
  so.on('openChest', (o = {}) => {
    if (!s) return; const i = num(o.i, -1); const x = i % world.W, y = Math.floor(i / world.W);
    if (Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y) > 2.2) return; const od = objDef(world.deco[i]); if (!od || od.kind !== 'chest') return;
    const mt = world.meta[i] || {}; if (s.p.opened[i]) return toast(s, '이미 열어본 상자예요');
    if (mt.key && !s.p.inv.some(e => e.id === mt.key)) { const k = world.items[mt.key]; return toast(s, `🔒 ${k ? k.name : '열쇠'}이(가) 필요해요`, '#ff7a7a'); }
    s.p.opened[i] = 1; let got = [];
    for (const e of mt.items || []) if (world.items[e.id]) { if (!addItem(s.p, e.id, e.n || 1)) dropItem(e.id, e.n || 1, s.x, s.y); got.push(world.items[e.id].name + (e.n > 1 ? ' x' + e.n : '')); }
    if (+mt.gold) { s.p.gold += +mt.gold; got.push(mt.gold + ' 골드'); }
    fx({ t: 'chest', x: x + 0.5, y: y + 0.5 }); toast(s, got.length ? '📦 ' + got.join(', ') : '텅 비어 있어요…', '#ffd45a'); pushMe(s); saveSoon();
  });
  so.on('skill', (o = {}) => {
    if (!s) return; const sk = world.skills[str(o.id)]; if (!sk || !s.p.skills.includes(sk.id)) return;
    if (s.p.lv < (+sk.lv || 1)) return toast(s, `레벨 ${sk.lv} 이상 필요해요`);
    const now = Date.now(); s.cds = s.cds || {}; if (now < (s.cds[sk.id] || 0) - 50) return;
    s.cds[sk.id] = now + (+sk.cd || 3) * 1000; s.castT = now; s.castSk = sk.id; questEvent(s, 'skill', ob => !ob.skill || ob.skill === sk.id);
    let ax = num(o.ax, 0, -1, 1), ay = num(o.ay, 1, -1, 1); const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l;
    playerSkill(s, sk, ax, ay, num(o.tx, s.x), num(o.ty, s.y)); pushMe(s);
  });
  so.on('forget', (o = {}) => { if (!s) return; s.p.skills = s.p.skills.filter(x => x !== str(o.id)); pushMe(s); saveSoon(); });
  so.on('skillOrder', (o = {}) => { if (!s || !Array.isArray(o.list)) return; const L = o.list.map(x => str(x)).filter(x => s.p.skills.includes(x)); if (L.length === s.p.skills.length) { s.p.skills = L; pushMe(s); saveSoon(); } });
  so.on('setSkin', (o = {}) => { if (!s) return; const id = str(o.id); if (id && !(world.skins[id] && (world.skins[id].public || s.admin || (s.p.ownSkins || []).includes(id)))) return; s.p.skin = id; pushMe(s); saveSoon(); });
  so.on('chat', (t) => {
    if (!s) return; const text = str(t, 160).trim(); if (!text) return;
    io.emit('chat', { name: s.p.name, text, admin: s.admin ? 1 : 0, sid: s.sid });
  });
  so.on('look', (lk = {}) => { if (!s) return; const hex = v => (/^#[0-9a-f]{6}$/i.test(v) ? v : null); Object.assign(s.p.look, { skin: hex(lk.skin) || s.p.look.skin, hair: hex(lk.hair) || s.p.look.hair, shirt: hex(lk.shirt) || s.p.look.shirt, pants: hex(lk.pants) || s.p.look.pants, style: num(lk.style, s.p.look.style, 0, 3) }); saveSoon(); });

  // ---------- 운영자 ----------
  so.on('adminLogin', (pw) => {
    if (!s) return;
    const f = loginFails.get(so.handshake.address) || { n: 0, until: 0 };
    if (Date.now() < f.until) return so.emit('adminRes', { ok: false, msg: '잠시 후 다시 시도하세요' });
    if (!ADMIN_PASSWORD) return so.emit('adminRes', { ok: false, msg: '서버에 ADMIN_PASSWORD 환경변수가 설정되지 않았어요' });
    const a = Buffer.from(String(pw || '')), b = Buffer.from(ADMIN_PASSWORD);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) { s.admin = true; loginFails.delete(so.handshake.address); so.emit('adminRes', { ok: true }); pushMe(s); }
    else { f.n++; if (f.n >= 5) { f.until = Date.now() + 60000; f.n = 0; } loginFails.set(so.handshake.address, f); so.emit('adminRes', { ok: false, msg: '비밀번호가 틀렸어요' }); }
  });

  so.on('adm', (o = {}) => {
    if (!s || !s.admin) return;
    try {
      if (o.op === 'undo' || o.op === 'redo') return doUndo(o.op === 'redo');
      const snap = takeSnap(o); adminOp(o); if (snap) recordSnap(snap, o);
    } catch (e) { console.error(e); so.emit('toast', { msg: '오류: ' + e.message, color: '#ff7a7a' }); }
  });
  // ---------- 실행취소 / 다시실행 ----------
  function takeSnap(o) {
    let colls = OP_COLLS[o.op]; if (o.op === 'bulkDefs') colls = [o.k === 'objDefs' ? 'objDefs' : 'tileDefs']; if (o.op === 'del') colls = [o.k, 'spawns'];
    const mapOp = MAP_OPS[o.op] || (o.op === 'del' && (o.k === 'tileDefs' || o.k === 'objDefs'));
    if (!colls && !mapOp) return null;
    const snap = { op: o.op, colls: {}, map: null }; for (const k of colls || []) if (world[k]) snap.colls[k] = cloneColl(k);
    if (mapOp) snap.map = { g: world.ground.slice(), d: world.deco.slice(), m: Object.assign({}, world.meta) };
    return snap;
  }
  function recordSnap(snap, o) {
    const e = { name: OP_NAME[o.op] || o.op, op: o.op, t: Date.now(), colls: {}, g: new Map(), d: new Map(), m: new Map() }; let any = false;
    for (const [k, before] of Object.entries(snap.colls)) { const after = cloneColl(k); if (!sameColl(before, after)) { e.colls[k] = { before, after }; any = true; } }
    if (snap.map) { const M = snap.map; if (world.ground.length === M.g.length) { for (let i = 0; i < M.g.length; i++) { if (M.g[i] !== world.ground[i]) e.g.set(i, [M.g[i], world.ground[i]]); if (M.d[i] !== world.deco[i]) e.d.set(i, [M.d[i], world.deco[i]]); } }
      for (const k of new Set([...Object.keys(M.m), ...Object.keys(world.meta)])) if (M.m[k] !== world.meta[k]) e.m.set(k, [M.m[k], world.meta[k]]); if (e.g.size || e.d.size || e.m.size) any = true; }
    if (!any) return;
    const h = HIST.get(s.key) || { u: [], r: [] }; HIST.set(s.key, h); h.r = [];
    const last = h.u[h.u.length - 1];
    if (last && last.op === e.op && (e.op === 'paint' || e.op === 'deco') && e.t - last.t < 800 && !Object.keys(e.colls).length) { for (const key of ['g', 'd', 'm']) for (const [i, v] of e[key]) { const old = last[key].get(i); last[key].set(i, old ? [old[0], v[1]] : v); } last.t = e.t; }
    else { h.u.push(e); if (h.u.length > 100) h.u.shift(); }
    so.emit('history', { u: h.u.length, r: h.r.length, name: e.name });
  }
  function doUndo(redo) {
    const h = HIST.get(s.key); if (!h) return so.emit('toast', { msg: '되돌릴 작업이 없어요' }); const from = redo ? h.r : h.u, to = redo ? h.u : h.r; const e = from.pop();
    if (!e) return so.emit('toast', { msg: redo ? '다시 할 작업이 없어요' : '되돌릴 작업이 없어요' });
    const pick = v => redo ? v[1] : v[0];
    for (const [k, v] of Object.entries(e.colls)) { world[k] = redo ? v.after : v.before; if (k === 'settings') world.settings = Object.assign({}, world[k]); sendDefs(k); if (k === 'monDefs') for (const m of [...mons.values()]) if (!world.monDefs[m.d]) mons.delete(m.id); if (k === 'spawns') for (const m of [...mons.values()]) if (m.sp && !world.spawns[m.sp]) mons.delete(m.id); }
    const g = [], d = []; for (const [i, v] of e.g) { world.ground[i] = pick(v); g.push([i, world.ground[i]]); } for (const [i, v] of e.d) { world.deco[i] = pick(v); d.push([i, world.deco[i]]); }
    if (g.length || d.length) io.emit('tiles', { g, d }); for (const [k, v] of e.m) { const val = pick(v); if (val === undefined) delete world.meta[k]; else world.meta[k] = val; io.emit('meta', { i: +k, m: val || null }); }
    to.push(e); saveSoon(); so.emit('toast', { msg: `${redo ? '↷ 다시 실행' : '↶ 되돌림'}: ${e.name}`, color: '#9fe2ff' }); so.emit('history', { u: h.u.length, r: h.r.length });
  }

  function adminOp(o) {
    const W = world.W, H = world.H; const inb = i => Number.isInteger(i) && i >= 0 && i < W * H;
    switch (o.op) {
      case 'paint': { const g = []; for (const [i, t] of (o.cells || []).slice(0, 20000)) { if (!inb(i)) continue; if (!BT[t] && !world.tileDefs[t]) continue; world.ground[i] = t; g.push([i, t]); } io.emit('tiles', { g }); saveSoon(); break; }
      case 'deco': { const d = []; for (const [i, t] of (o.cells || []).slice(0, 20000)) { if (!inb(i)) continue; const v = t && (BO[t] || world.objDefs[t]) ? t : ''; world.deco[i] = v; if (world.meta[i] && !(o.keepMeta)) { delete world.meta[i]; io.emit('meta', { i, m: null }); } d.push([i, v]); } io.emit('tiles', { d }); saveSoon(); break; }
      case 'meta': { const i = o.i; if (!inb(i)) return; const m = o.m || null; let v = null;
        if (m) { v = {}; if (m.text != null) v.text = str(m.text, 600); if (m.warp) v.warp = { x: num(m.warp.x, 0, 0, W - 1), y: num(m.warp.y, 0, 0, H - 1) }; if (m.items) v.items = m.items.slice(0, 10).map(e => ({ id: str(e.id), n: num(e.n, 1, 1, 99) })); if (m.gold) v.gold = num(m.gold, 0, 0, 1e7); if (m.key) v.key = str(m.key); if (m.project) v.project = str(m.project); }
        if (v) world.meta[i] = v; else delete world.meta[i];
        if (o.obj !== undefined) { world.deco[i] = o.obj; io.emit('tiles', { d: [[i, o.obj]] }); }
        io.emit('meta', { i, m: v }); saveSoon(); break; }
      case 'tileDef': { const d = o.def || {}; const id = d.id && world.tileDefs[d.id] ? d.id : uid('tl'); const an = anims(d.anims, 'tile'); world.tileDefs[id] = { id, anims: an, n: str(d.n, 20) || '새 타일', img: img(d.img) || firstFrame(an, 'idle'), solid: d.solid ? 1 : 0, dmg: num(d.dmg, 0, 0, 999), heal: num(d.heal, 0, 0, 999), slow: d.slow ? 1 : 0, light: d.light ? 1 : 0, anim: d.anim ? 1 : 0 }; sendDefs('tileDefs'); so.emit('created', { k: 'tileDefs', id }); break; }
      case 'objDef': { const d = o.def || {}; const id = d.id && world.objDefs[d.id] ? d.id : uid('ob'); const an = anims(d.anims, 'obj'); world.objDefs[id] = { id, anims: an, n: str(d.n, 20) || '새 오브젝트', img: img(d.img) || firstFrame(an, 'idle'), solid: d.solid ? 1 : 0, light: num(d.light, 0, 0, 3), kind: ['', 'chest', 'sign', 'heal', 'portal', 'storage', 'bed', 'stall', 'board', 'monument', 'station'].includes(d.kind) ? d.kind : '', scale: num(d.scale, 1, 0.5, 4), tall: d.tall ? 1 : 0, fw: num(d.fw, 1, 1, 9) | 0, fh: num(d.fh, 1, 1, 6) | 0, hItem: world.items[d.hItem] ? d.hItem : '', hMin: num(d.hMin, 1, 0, 99), hMax: num(d.hMax, 1, 0, 99), hHits: num(d.hHits, 3, 1, 99), hRegrow: num(d.hRegrow, 0, 0, 86400), drops: cleanDrops(d.drops), to: d.to && objDef(d.to) ? d.to : '' }; sendDefs('objDefs'); so.emit('created', { k: 'objDefs', id }); break; }
      case 'bulkDefs': { const k = o.k === 'objDefs' ? 'objDefs' : 'tileDefs'; for (const d of (o.defs || []).slice(0, 256)) { const id = uid(k === 'objDefs' ? 'ob' : 'tl'); world[k][id] = k === 'objDefs' ? { id, n: str(d.n, 20), img: img(d.img), solid: d.solid ? 1 : 0, light: 0, kind: '', scale: 1, tall: 0 } : { id, n: str(d.n, 20), img: img(d.img), solid: d.solid ? 1 : 0, dmg: 0, heal: 0, slow: 0 }; } sendDefs(k); break; }
      case 'del': { const k = o.k; const id = str(o.id); if (!['tileDefs', 'objDefs', 'monDefs', 'items', 'npcs', 'spawns', 'zones', 'skills', 'skins', 'recipes', 'projects', 'music'].includes(k)) return; delete world[k][id];
        if (k === 'monDefs') { for (const m of [...mons.values()]) if (m.d === id) mons.delete(m.id); for (const sp of Object.values(world.spawns)) { if (sp.list) sp.list = sp.list.filter(e => e.mon !== id); if (sp.mon === id) { if (sp.list && sp.list.length) sp.mon = sp.list[0].mon; else delete world.spawns[sp.id]; } } for (const z of Object.values(world.zones)) if (z.spawnTable && z.spawnTable.list) z.spawnTable.list = z.spawnTable.list.filter(e => e.mon !== id); sendDefs('spawns'); sendDefs('zones'); }
        if (k === 'spawns') for (const m of [...mons.values()]) if (m.sp === id) mons.delete(m.id);
        if (k === 'zones') for (const m of [...mons.values()]) if (m.zs === id) mons.delete(m.id);
        if (k === 'music') { delete world.musicData[id]; }
        if (k === 'tileDefs') { const g = []; world.ground.forEach((t, i) => { if (t === id) { world.ground[i] = 'grass'; g.push([i, 'grass']); } }); if (g.length) io.emit('tiles', { g }); }
        if (k === 'objDefs') { const d = []; world.deco.forEach((t, i) => { if (t === id) { world.deco[i] = ''; d.push([i, '']); } }); if (d.length) io.emit('tiles', { d }); }
        sendDefs(k); break; }
      case 'monDef': { const d = o.def || {}; const id = d.id && world.monDefs[d.id] ? d.id : uid('mo');
        const an = anims(d.anims, 'mon'); world.monDefs[id] = { id, anims: an, faceLeft: d.faceLeft ? 1 : 0, skill: world.skills[d.skill] ? d.skill : '', skillCd: num(d.skillCd, 6, 0.5, 600), name: str(d.name, 20) || '새 몬스터', img: img(d.img) || firstFrame(an, 'idle', 'walk') || 'b:slime', hp: num(d.hp, 20, 1, 1e7), atk: num(d.atk, 4, 0, 1e6), def: num(d.def, 0, 0, 1e6), speed: num(d.speed, 1.5, 0, 12), exp: num(d.exp, 5, 0, 1e7), gold: num(d.gold, 2, 0, 1e7), aggro: num(d.aggro, 5, 0, 20), behavior: ['melee', 'passive', 'coward', 'ranged', 'still'].includes(d.behavior) ? d.behavior : 'melee', size: num(d.size, 1, 0.4, 6), boss: d.boss ? 1 : 0, fly: d.fly ? 1 : 0, night: d.night ? 1 : 0, proj: ['arrow', 'fire', 'ice', 'bubble'].includes(d.proj) ? d.proj : 'arrow', tint: /^#[0-9a-f]{6}$/i.test(d.tint) ? d.tint : '', desc: str(d.desc, 200), drops: (d.drops || []).slice(0, 10).map(x => ({ item: str(x.item), chance: num(x.chance, 0.1, 0, 1) })).filter(x => world.items[x.item]) };
        for (const m of mons.values()) if (m.d === id) m.hp = Math.min(m.hp, world.monDefs[id].hp);
        sendDefs('monDefs'); so.emit('created', { k: 'monDefs', id }); break; }
      case 'item': { const d = o.def || {}; const id = d.id && world.items[d.id] ? d.id : uid('it');
        const an = anims(d.anims, 'item'); world.items[id] = { id, anims: an, hold: num(d.hold, 1, 0.2, 6), gx: num(d.gx, 0, 0, 1), gy: num(d.gy, 1, 0, 1), grot: num(d.grot, 0, -180, 180), hx: num(d.hx, 0.12, -1, 1), hy: num(d.hy, -0.05, -1, 1), skill: world.skills[d.skill] ? d.skill : '', place: d.place && (objDef(d.place) || (String(d.place).startsWith('tile:') && (BT[d.place.slice(5)] || world.tileDefs[d.place.slice(5)]))) ? d.place : '', yield: world.items[d.yield] ? d.yield : '', hits: num(d.hits, 3, 1, 99), name: str(d.name, 24) || '새 아이템', img: img(d.img) || firstFrame(an, 'icon') || 'b:gem', type: ITEM_TYPES.includes(d.type) ? d.type : 'material', atk: num(d.atk, 0, -1e5, 1e6), def: num(d.def, 0, -1e5, 1e6), hp: num(d.hp, 0, -1e5, 1e6), spd: num(d.spd, 0, -5, 6), heal: num(d.heal, 0, 0, 1e6), effect: ['heal', 'buff_atk', 'buff_spd', 'buff_def', 'home', 'exp', 'full', 'teleport', 'summon', 'box', 'gold', 'skin', 'food', 'learn', 'fish', 'mastery', 'cleanse', 'karma'].includes(d.effect) ? d.effect : '', fAtk: num(d.fAtk, 0, -1e4, 1e5), fDef: num(d.fDef, 0, -1e4, 1e5), fSpd: num(d.fSpd, 0, -3, 4), fMhp: num(d.fMhp, 0, -1e5, 1e6), regen: num(d.regen, 0, 0, 1e5), fDur: num(d.fDur, 60, 1, 7200), learn: (Array.isArray(d.learn) ? d.learn : [d.learn]).map(x => str(x)).filter(x => world.recipes[x]).slice(0, 20), mcat: str(d.mcat, 20), rodPow: num(d.rodPow, 1, 0.2, 10), tx: num(d.tx, 0, 0, 999) | 0, ty: num(d.ty, 0, 0, 999) | 0, mon: world.monDefs[d.mon] ? d.mon : '', skinId: world.skins[d.skinId] ? d.skinId : '', box: (d.box || []).slice(0, 12).map(e => ({ id: str(e.id), n: num(e.n, 1, 1, 999), chance: num(e.chance, 1, 0, 1) })).filter(e => world.items[e.id]), boxGold: num(d.boxGold, 0, 0, 1e7), ranged: d.ranged ? 1 : 0, proj: ['arrow', 'fire', 'ice', 'bubble'].includes(d.proj) ? d.proj : 'fire', cd: num(d.cd, 0, 0, 3000), price: num(d.price, 10, 0, 1e7), rarity: ['common', 'uncommon', 'rare', 'epic', 'legendary'].includes(d.rarity) ? d.rarity : 'common', desc: str(d.desc, 200) };
        for (const x of sessions.values()) x.st = stats(x);
        sendDefs('items'); so.emit('created', { k: 'items', id }); break; }
      case 'npc': { const d = o.def || {}; const id = d.id && world.npcs[d.id] ? d.id : uid('np'); const qs = (d.quests || []).slice(0, 40).map((q, i) => cleanQuest(q, i, id));
        const an = anims(d.anims, 'npc'); world.npcs[id] = { id, anims: an, name: str(d.name, 20) || '주민', img: img(d.img) || firstFrame(an, 'idle') || 'b:villager', x: num(d.x, s.x | 0, 0, W - 1), y: num(d.y, s.y | 0, 0, H - 1), lines: (d.lines || []).slice(0, 30).map(l => str(l, 300)).filter(Boolean), shop: (d.shop || []).slice(0, 40).map(x => str(x)).filter(x => world.items[x]), quests: qs };
        sendDefs('npcs'); so.emit('created', { k: 'npcs', id }); break; }
      case 'skillDef': { const d = o.def || {}; const id = d.id && world.skills[d.id] ? d.id : uid('sk'); const an = anims(d.anims, 'skill');
        world.skills[id] = { id, anims: an, name: str(d.name, 24) || '새 스킬', icon: img(d.icon) || firstFrame(an, 'icon', 'effect') || 'b:star', kind: SKILL_KINDS.includes(d.kind) ? d.kind : 'aoe', pow: num(d.pow, 1.5, 0, 1e4), r: num(d.r, 1.5, 0, 20), range: num(d.range, 6, 0, 40), cd: num(d.cd, 3, 0.1, 3600), lv: num(d.lv, 1, 1, 999), speed: num(d.speed, 10, 1, 40), pierce: d.pierce ? 1 : 0, color: /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#ffffff', desc: str(d.desc, 200) };
        sendDefs('skills'); so.emit('created', { k: 'skills', id }); break; }
      case 'skinDef': { const d = o.def || {}; const id = d.id && world.skins[d.id] ? d.id : uid('sn'); const an = anims(d.anims, 'skin');
        world.skins[id] = { id, anims: an, name: str(d.name, 24) || '새 캐릭터', public: d.public ? 1 : 0, size: num(d.size, 1, 0.3, 6), noWeapon: d.noWeapon ? 1 : 0, faceLeft: d.faceLeft ? 1 : 0, icon: firstFrame(an, 'idle', 'walk', 'idle_down') };
        sendDefs('skins'); so.emit('created', { k: 'skins', id }); break; }
      case 'recipe': { const d = o.def || {}; if (!world.items[d.out]) return; const id = d.id && world.recipes[d.id] ? d.id : uid('rc'); world.recipes[id] = { id, out: d.out, n: num(d.n, 1, 1, 99), st: validStation(d.st) ? d.st : '', cat: str(d.cat, 20) || 'craft', time: num(d.time, 0, 0, 120), chance: num(d.chance, 100, 1, 100), great: num(d.great, 0, 0, 100), lv: num(d.lv, 0, 0, 999) | 0, mlv: num(d.mlv, 0, 0, 99) | 0, exp: num(d.exp, 0, 0, 1e6), mexp: num(d.mexp, 5, 0, 1e5), learn: d.learn ? 1 : 0, keepFail: d.keepFail ? 1 : 0, hidden: d.hidden ? 1 : 0, desc: str(d.desc, 120), extra: (d.extra || []).slice(0, 6).map(x => ({ id: str(x.id), n: num(x.n, 1, 1, 999), chance: num(x.chance, 100, 0, 100) })).filter(x => world.items[x.id]), ins: (d.ins || []).slice(0, 8).map(x => ({ id: str(x.id), n: num(x.n, 1, 1, 999) })).filter(x => world.items[x.id]) }; sendDefs('recipes'); so.emit('created', { k: 'recipes', id }); break; }
      case 'project': { const d = o.def || {}; const id = d.id && world.projects[d.id] ? d.id : uid('pj'); const old = world.projects[id]; const e = d.eff || {};
        world.projects[id] = { id, name: str(d.name, 30) || '공동 프로젝트', desc: str(d.desc, 300), need: (d.need || []).slice(0, 8).map(x => ({ id: str(x.id), n: num(x.n, 10, 1, 1e6) })).filter(x => world.items[x.id]), have: old ? old.have : {}, contrib: old ? old.contrib : {}, done: old ? old.done : false, repeat: d.repeat ? 1 : 0,
          eff: { type: ['buff', 'build', 'none'].includes(e.type) ? e.type : 'none', exp: num(e.exp, 1.5, 1, 10), drop: num(e.drop, 1, 1, 10), min: num(e.min, 60, 1, 10080), rect: e.rect ? { x: num(e.rect.x, 0) | 0, y: num(e.rect.y, 0) | 0, w: num(e.rect.w, 1, 1, 200) | 0, h: num(e.rect.h, 1, 1, 200) | 0 } : null, tile: e.tile && (BT[e.tile] || world.tileDefs[e.tile]) ? e.tile : '', obj: e.obj === '' ? '' : (e.obj && objDef(e.obj) ? e.obj : undefined) } };
        sendDefs('projects'); so.emit('created', { k: 'projects', id }); break; }
      case 'projectReset': { const pj = world.projects[o.id]; if (pj) { pj.done = false; pj.have = {}; pj.contrib = {}; sendDefs('projects'); } break; }
      case 'projectFinish': { const pj = world.projects[o.id]; if (pj && !pj.done) { completeProject(pj); sendDefs('projects'); } break; }
      case 'threat': world.state.threat = num(o.v, 20, 0, 100); io.emit('world', worldInfo()); break;
      case 'invasion': if (o.start && !world.state.inv) startInvasion(); else if (o.stop && world.state.inv) endInvasion(!!o.win); break;
      case 'eco': if (o.reset) world.eco = {}; else if (world.monDefs[o.mon]) world.eco[o.mon] = num(o.v, 1, 0, 1.5); io.emit('world', worldInfo()); break;
      case 'chron': if (o.text) chron(str(o.ic, 4) || '📜', str(o.text, 200)); break;
      case 'buff': world.state.buff = o.off ? null : { exp: num(o.exp, 1.5, 1, 10), drop: num(o.drop, 1, 1, 10), until: Date.now() + num(o.min, 60, 1, 10080) * 60000, why: str(o.why, 30) || '운영자의 축복' }; io.emit('world', worldInfo()); break;
      case 'unclaim': { const c = world.claims[o.id]; if (c) { delete world.claims[o.id]; for (const [k, m] of Object.entries(world.meta)) if (m.claim === o.id) { world.deco[+k] = ''; delete world.meta[k]; io.emit('tiles', { d: [[+k, '']] }); io.emit('meta', { i: +k, m: null }); } sendDefs('claims'); } break; }
      case 'tileOver': { const id = str(o.id); if (!BT[id]) return; if (o.reset) delete world.tileOver[id]; else { const d = o.def || {}; const an = anims(d.anims, 'tile'); world.tileOver[id] = { n: str(d.n, 20) || BT[id].n, img: img(d.img) || firstFrame(an, 'idle'), anims: an, solid: d.solid ? 1 : 0, dmg: num(d.dmg, 0, 0, 999), heal: num(d.heal, 0, 0, 999), slow: d.slow ? 1 : 0, light: d.light ? 1 : 0 }; } sendDefs('tileOver'); so.emit('toast', { msg: o.reset ? '↩️ 기본 타일로 되돌림' : '✅ 기본 타일 수정됨' }); break; }
      case 'objOver': { const id = str(o.id); if (!BO[id]) return; if (o.reset) delete world.objOver[id]; else { const d = o.def || {}; const an = anims(d.anims, 'obj');
          world.objOver[id] = { n: str(d.n, 20) || BO[id].n, img: img(d.img) || firstFrame(an, 'idle'), anims: an, solid: d.solid ? 1 : 0, light: num(d.light, 0, 0, 3), scale: num(d.scale, 1, 0.5, 4), drops: cleanDrops(d.drops), hits: num(d.hits, 3, 1, 99), regrow: num(d.regrow, 0, 0, 86400), to: d.to && objDef(d.to) ? d.to : '' }; }
        sendDefs('objOver'); so.emit('toast', { msg: o.reset ? '↩️ 기본 오브젝트로 되돌림' : '✅ 기본 오브젝트 수정됨' }); break; }
      case 'music': { const data = String(o.data || ''); if (!/^data:audio\/[a-z0-9.+-]+;base64,/i.test(data) || data.length > 16e6) return so.emit('toast', { msg: '오디오 파일(mp3/ogg/wav, 12MB 이하)만 올릴 수 있어요', color: '#ff7a7a' }); const id = uid('mu'); world.music[id] = { id, name: str(o.name, 40) || '음악', size: data.length }; world.musicData[id] = data; sendDefs('music'); so.emit('toast', { msg: '🎵 음악 업로드 완료' }); break; }
      case 'npcMove': { const n = world.npcs[o.id]; if (!n) return; n.x = num(o.x, n.x, 0, W - 1); n.y = num(o.y, n.y, 0, H - 1); sendDefs('npcs'); break; }
      case 'spawn': { const d = o.def || {}; const list = Array.isArray(d.list) ? d.list.slice(0, 20).map(e => ({ mon: str(e.mon), chance: num(e.chance, 0, 0, 100) })).filter(e => world.monDefs[e.mon] && e.chance > 0) : null; const mon = world.monDefs[d.mon] ? d.mon : list && list.length ? list[0].mon : ''; if (!mon) return;
        const id = d.id && world.spawns[d.id] ? d.id : uid('sp'); const old = world.spawns[id]; world.spawns[id] = { id, mon, list: list || (old && old.list) || [], name: str(d.name, 24), x: num(d.x, 0, 0, W - 1), y: num(d.y, 0, 0, H - 1), r: num(d.r, 4, 0, 30), max: num(d.max, 3, 1, 50), respawn: num(d.respawn, 15, 1, 86400) };
        const ok = new Set((world.spawns[id].list.length ? world.spawns[id].list : [{ mon }]).map(e => e.mon)); for (const m of [...mons.values()]) if (m.sp === id && (!old || !ok.has(m.d) || old.x !== world.spawns[id].x || old.y !== world.spawns[id].y)) mons.delete(m.id); sendDefs('spawns'); break; }
      case 'summon': { const n = num(o.n, 1, 1, 30); for (let k = 0; k < n; k++) { const p = randFree(num(o.x, s.x), num(o.y, s.y), n > 1 ? 2 : 0.2) || { x: num(o.x, s.x), y: num(o.y, s.y) }; spawnMonster(str(o.mon), p.x, p.y, null); } break; }
      case 'zone': { const d = o.def || {}; const id = d.id && world.zones[d.id] ? d.id : uid('zn'); world.zones[id] = { id, name: str(d.name, 24) || '이름 없는 땅', x: num(d.x, 0, 0, W), y: num(d.y, 0, 0, H), w: num(d.w, 5, 1, W), h: num(d.h, 5, 1, H), color: /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#ffd45a', safe: d.safe ? 1 : 0, pvp: d.pvp ? 1 : 0, sub: str(d.sub, 60), bgm: str(d.bgm, 40), fishTable: d.fishTable ? cleanTable(d.fishTable) : ((world.zones[id] || {}).fishTable || null), spawnTable: d.spawnTable ? { max: num(d.spawnTable.max, 0, 0, 60) | 0, respawn: num(d.spawnTable.respawn, 12, 1, 3600), list: (d.spawnTable.list || []).slice(0, 20).map(e => ({ mon: str(e.mon), chance: num(e.chance, 0, 0, 100) })).filter(e => world.monDefs[e.mon]) } : (world.zones[id] && world.zones[id].spawnTable) || null }; for (const m of [...mons.values()]) if (m.zs === id && !(world.zones[id].spawnTable && world.zones[id].spawnTable.list.some(e => e.mon === m.d))) mons.delete(m.id); sendDefs('zones'); break; }
      case 'settings': { const S = world.settings, d = o.s || {};
        if (d.weather && ['clear', 'rain', 'snow', 'storm', 'fog', 'sakura'].includes(d.weather)) S.weather = d.weather;
        if (d.time && ['cycle', 'day', 'night', 'dusk'].includes(d.time)) S.time = d.time;
        if (d.dayLen != null) S.dayLen = num(d.dayLen, 12, 1, 240);
        for (const k of ['expMul', 'dropMul', 'goldMul']) if (d[k] != null) S[k] = num(d[k], 1, 0, 100);
        if (d.pvp && ['off', 'flag', 'zone', 'on'].includes(d.pvp)) S.pvp = d.pvp; if (d.regrowMul != null) S.regrowMul = num(d.regrowMul, 1, 0.05, 20); if (d.respawnMul != null) S.respawnMul = num(d.respawnMul, 0.7, 0.05, 20); if (d.freeBuild != null) S.freeBuild = d.freeBuild ? 1 : 0; if (d.maxClaims != null) S.maxClaims = num(d.maxClaims, 1, 0, 20) | 0; for (const k of ['bgmDay', 'bgmNight', 'bgmVillage', 'bgmInvasion', 'bgmBoss']) if (d[k] != null) S[k] = str(d[k], 40); if (d.fishTable) S.fishTable = cleanTable(d.fishTable); if (d.cats) S.cats = (d.cats || []).slice(0, 20).map(c => ({ id: str(c.id, 20).replace(/[^a-z0-9_]/gi, ''), name: str(c.name, 16), icon: str(c.icon, 4) })).filter(c => c.id && c.name); if (d.ecoMul != null) S.ecoMul = num(d.ecoMul, 1, 0, 10); if (d.cropTime != null) S.cropTime = num(d.cropTime, 60, 5, 3600); if (d.motd != null) S.motd = str(d.motd, 200); if (d.worldName != null) S.worldName = str(d.worldName, 40);
        if (d.spawnX != null) { S.spawnX = num(d.spawnX, S.spawnX, 0, W - 1); S.spawnY = num(d.spawnY, S.spawnY, 0, H - 1); }
        sendDefs('settings'); break; }
      case 'announce': io.emit('announce', { text: str(o.text, 200), color: o.color }); break;
      case 'give': { const t = o.to ? [...sessions.values()].find(x => x.p.name === o.to) : s; if (!t) return so.emit('toast', { msg: '그 플레이어가 없어요' }); if (o.gold) t.p.gold += num(o.gold, 0, -1e9, 1e9); if (o.item) addItem(t.p, str(o.item), num(o.n, 1, 1, 99)); if (o.lv) { t.p.lv = num(o.lv, t.p.lv, 1, 999); t.p.exp = 0; } if (o.skill && world.skills[o.skill] && !t.p.skills.includes(o.skill)) t.p.skills.push(o.skill); if (o.skin !== undefined && (o.skin === '' || world.skins[o.skin])) { t.p.skin = o.skin; t.p.ownSkins = [...new Set([...(t.p.ownSkins || []), o.skin].filter(Boolean))]; } t.st = stats(t); pushMe(t); saveSoon(); break; }
      case 'god': s.god = !s.god; pushMe(s); break;
      case 'tp': { if (o.name) { const v = [...sessions.values()].find(x => x.p.name === str(o.name, 12)); if (!v) return; v.x = num(o.x, s.x, 0, W - 0.5); v.y = num(o.y, s.y, 0, H - 0.5); { const vs = io.sockets.sockets.get(v.sid); if (vs) vs.emit('teleport', { x: v.x, y: v.y, fx: 1 }); } break; } s.x = num(o.x, s.x, 0, W - 0.5); s.y = num(o.y, s.y, 0, H - 0.5); so.emit('teleport', { x: s.x, y: s.y }); break; }
      case 'killAll': for (const m of [...mons.values()]) { mons.delete(m.id); fx({ t: 'die', x: m.x, y: m.y, size: 1 }); } break;
      case 'healAll': for (const x of sessions.values()) { x.p.hp = (x.st || stats(x)).mhp; pushMe(x); fx({ t: 'heal', x: x.x, y: x.y - 0.6, v: '♥' }); } break;
      case 'regen': { generate(world, num(o.seed, Date.now() & 0xffff)); mons.clear(); world.built = {}; world.crops = {}; world.regrow = []; world.claims = {}; world.ruins = []; sendDefs('claims'); io.emit('map', { W: world.W, H: world.H, ground: world.ground, deco: world.deco, meta: world.meta }); saveSoon(); break; }
      case 'resize': { const nW = num(o.W, world.W, 40, 400) | 0, nH = num(o.H, world.H, 40, 400) | 0; const g = new Array(nW * nH).fill(str(o.fill) && (BT[o.fill] || world.tileDefs[o.fill]) ? o.fill : 'water'), d = new Array(nW * nH).fill(''); const meta = {};
        for (let y = 0; y < Math.min(nH, world.H); y++) for (let x = 0; x < Math.min(nW, world.W); x++) { g[y * nW + x] = world.ground[y * world.W + x]; d[y * nW + x] = world.deco[y * world.W + x]; const m = world.meta[y * world.W + x]; if (m) meta[y * nW + x] = m; }
        world.W = nW; world.H = nH; world.ground = g; world.deco = d; world.meta = meta; world.noExpand = 1; mons.clear(); io.emit('map', { W: nW, H: nH, ground: g, deco: d, meta }); saveSoon(); break; }
      case 'export': so.emit('exportData', JSON.stringify(Object.assign({}, world, { players: undefined }))); break;
      case 'import': { const w = JSON.parse(String(o.json || '{}')); if (!Array.isArray(w.ground) || !w.W) throw new Error('올바른 월드 파일이 아니에요'); const keepPlayers = world.players; world = Object.assign(defaultWorld(), w); world.players = Object.assign({}, w.players || {}, keepPlayers); for (const k of ['meta', 'tileDefs', 'objDefs', 'monDefs', 'items', 'npcs', 'spawns', 'zones', 'skills', 'skins', 'recipes', 'projects', 'claims', 'built', 'crops', 'market', 'eco', 'firsts', 'objOver', 'tileOver']) world[k] = world[k] || {}; for (const k of ['regrow', 'chron', 'ruins']) world[k] = world[k] || []; world.state = world.state || { threat: 20 }; world.state.inv = null; mons.clear(); normalizeWorld(world); saveNow(); io.emit('reload'); break; }
      case 'kick': { const t = [...sessions.values()].find(x => x.p.name === o.name); if (t) { const ts = io.sockets.sockets.get(t.sid); if (ts) { ts.emit('announce', { text: '운영자에 의해 연결이 끊겼습니다' }); ts.disconnect(); } } break; }
      case 'save': saveNow(); so.emit('toast', { msg: STORE === 'file' ? '💾 파일에 저장 (DB 미설정)' : '💾 저장 요청 완료 (' + STORE + ')' }); break;
      case 'storage': so.emit('storageInfo', storageInfo()); break;
    }
  }

  so.on('disconnect', () => {
    if (!s) return; s.p.x = s.x; s.p.y = s.y; sessions.delete(so.id);
    for (const m of mons.values()) if (m.target === so.id) m.target = null;
    io.emit('chat', { sys: 1, text: `${s.p.name} 님이 떠났습니다.` }); io.emit('left', so.id); saveSoon();
  });
});

(async function boot() {
  if (STORE !== 'file') {
    try {
      await dbConnect(); const json = await dbLoad();
      if (json) { world = normalizeWorld(JSON.parse(json)); mons.clear(); console.log(`월드 불러옴(${STORE})`); }
      else { console.log(`${STORE}에 저장된 월드가 없어 지금 월드를 처음 저장해요`); }
      dbReady = true; await dbSave(serialize()); lastDbSave = Date.now();
    } catch (e) { dbError = e.message; console.error(`⚠️ ${STORE} 연결 실패 — 파일 저장으로만 동작해요:`, e.message); }
  }
  server.listen(PORT, () => {
    console.log(`🌍 픽셀 크래프트 월드 서버: http://localhost:${PORT}  (저장소: ${STORE}${dbError ? ' — 오류' : ''})`);
    if (!ADMIN_PASSWORD) console.log('⚠️  ADMIN_PASSWORD 환경변수가 없어 운영자 모드가 꺼져 있어요.');
    if (STORE === 'file') console.log('⚠️  DB가 설정되지 않아 파일에만 저장해요. Render 무료 플랜에선 재시작 시 사라질 수 있어요 (MONGODB_URI 또는 DATABASE_URL 설정 권장).');
  });
})();
