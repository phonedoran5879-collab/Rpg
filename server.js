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
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 25e6 });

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
  door: { n: '문' }, bed: { n: '침대', solid: 1 }, table: { n: '탁자', solid: 1 },
};
const ITEM_TYPES = ['weapon', 'armor', 'helmet', 'boots', 'accessory', 'consumable', 'material', 'skillbook'];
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
const STACKABLE = { consumable: 1, material: 1 };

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
  const house = (hx, hy) => {
    for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) setT(w, hx + x, hy + y, y < 2 ? 'roof' : 'brick', '');
    setT(w, hx + 2, hy + 4, 'wood', 'door');
    setT(w, hx + 2, hy + 5, 'path', ''); setT(w, hx + 4, hy + 5, 'grass', 'flowers');
  };
  house(cx - 11, cy - 8); house(cx + 5, cy - 8); house(cx - 11, cy + 3);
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

function defaultWorld(seed = 1234) {
  const w = { ver: 1, W: 160, H: 120, ground: [], deco: [], meta: {}, tileDefs: {}, objDefs: {}, monDefs: {}, items: {}, npcs: {}, spawns: {}, zones: {}, skills: {}, skins: {},
    settings: { spawnX: 80, spawnY: 61, weather: 'clear', time: 'cycle', dayLen: 12, expMul: 1, dropMul: 1, goldMul: 1, motd: '행복한 픽셀 월드에 오신 걸 환영해요!', worldName: '픽셀 크래프트 월드' }, players: {} };
  generate(w, seed); seedContent(w); seedSkills(w); return w;
}

// ---------------- 저장 / 불러오기 ----------------
let world;
try { world = JSON.parse(fs.readFileSync(WORLD_FILE, 'utf8')); console.log('월드 불러옴:', WORLD_FILE); }
catch { world = defaultWorld(); console.log('새 월드 생성'); }
for (const k of ['meta', 'tileDefs', 'objDefs', 'monDefs', 'items', 'npcs', 'spawns', 'zones', 'players', 'skills', 'skins']) world[k] = world[k] || {};
if ((world.ver || 1) < 2) seedSkills(world);
let dirty = true, saveTimer = null;
function saveNow() {
  try { for (const s of sessions.values()) { s.p.x = s.x; s.p.y = s.y; } const tmp = WORLD_FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(world)); fs.renameSync(tmp, WORLD_FILE); dirty = false; }
  catch (e) { console.error('저장 실패', e.message); }
}
function saveSoon() { dirty = true; if (saveTimer) return; saveTimer = setTimeout(() => { saveTimer = null; saveNow(); }, 3000); }
setInterval(() => { if (dirty || sessions.size) saveNow(); }, 30000);
process.on('SIGTERM', () => { saveNow(); process.exit(0); });
process.on('SIGINT', () => { saveNow(); process.exit(0); });

// ---------------- 공용 판정 ----------------
const tileDef = id => BT[id] || world.tileDefs[id] || BT.grass;
const objDef = id => (id ? (BO[id] || world.objDefs[id]) : null);
function solidAt(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.W || ty >= world.H) return true;
  const i = ty * world.W + tx; if (tileDef(world.ground[i]).solid) return true; const o = objDef(world.deco[i]); return !!(o && o.solid);
}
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
  return { atk, def, mhp, spd: clamp(spd, 2, 12), ranged, cd };
}
function meData(s) {
  const p = s.p; const st = stats(s); s.st = st;
  return { name: p.name, x: s.x, y: s.y, lv: p.lv, exp: p.exp, need: needExp(p.lv), hp: p.hp, gold: p.gold, inv: p.inv, eq: p.eq, quests: p.quests, opened: p.opened, look: p.look, st, admin: s.admin, god: s.god, buffs: s.buffs, skills: p.skills, skin: p.skin, cds: s.cds };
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
function hurtPlayer(s, raw, srcName) {
  if (s.god || s.dead) return; const st = s.st || stats(s);
  const dmg = Math.max(1, Math.round(raw * (0.85 + Math.random() * 0.3) - st.def * 0.5));
  s.p.hp -= dmg; s.lastHurt = Date.now(); fx({ t: 'dmg', x: s.x, y: s.y - 0.6, v: dmg, c: '#ff5a5a' });
  if (s.p.hp <= 0) {
    const lost = Math.floor(s.p.gold * 0.1); s.p.gold -= lost; s.p.hp = st.mhp;
    s.x = world.settings.spawnX + 0.5; s.y = world.settings.spawnY + 0.5;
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
  if (m.sp && world.spawns[m.sp]) spawnTimers[m.sp] = Math.max(spawnTimers[m.sp] || 0, Date.now() + (+world.spawns[m.sp].respawn || 15) * 1000);
  fx({ t: 'die', x: m.x, y: m.y, size: d ? d.size : 1, d: m.d, dir: m.dir });
  if (!d || !s) return;
  const S = world.settings;
  gainExp(s, (+d.exp || 0) * (+S.expMul || 1));
  const g = Math.round((+d.gold || 0) * (0.6 + Math.random() * 0.8) * (+S.goldMul || 1));
  if (g > 0) { s.p.gold += g; fx({ t: 'gold', x: m.x, y: m.y - 0.3, v: g }); }
  for (const dr of d.drops || []) if (world.items[dr.item] && Math.random() < (+dr.chance || 0) * (+S.dropMul || 1)) dropItem(dr.item, 1, m.x, m.y);
  for (const [nid, q] of Object.entries(s.p.quests)) { const npc = world.npcs[nid]; if (npc && npc.quest && !q.done && npc.quest.mon === m.d) { q.n = Math.min((q.n || 0) + 1, npc.quest.count); if (q.n === npc.quest.count) toast(s, `퀘스트 완료 조건 달성! ${npc.name}에게 돌아가세요`, '#ffd45a'); } }
  if (d.boss) io.emit('chat', { sys: 1, text: `👑 ${s.p.name} 님이 보스 [${d.name}]을(를) 쓰러뜨렸습니다!` });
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
  if (sk.kind === 'aoe') { fx({ t: 'skill', sk: sk.id, x: s.x, y: s.y, r, by: s.sid }); hitArea(s.x, s.y, r, dmg, s, sk.id); }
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
    if (tgt) { const z = zoneAt(tgt.x, tgt.y); if (z && z.safe) { tgt = null; m.target = null; } }
    const aggressive = beh === 'melee' || beh === 'ranged' || beh === 'still' || (night && +d.night && beh !== 'coward');
    if (!tgt && aggressive) {
      let best = null, bd = (+d.aggro || 5) * (night ? 1.3 : 1);
      for (const s of plist) { const z = zoneAt(s.x, s.y); if (z && z.safe) continue; const dd = Math.hypot(s.x - m.x, s.y - m.y); if (dd < bd) { bd = dd; best = s; } }
      if (best) { tgt = best; m.target = best.sid; }
    }
    const homeD = Math.hypot(m.x - m.hx, m.y - m.hy);
    if (tgt && homeD > 22) { tgt = null; m.target = null; m.returning = true; }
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
    if (solidAt(Math.floor(p.x), Math.floor(p.y))) { const t = tileDef(world.ground[Math.floor(p.y) * world.W + Math.floor(p.x)]); if (!(t && (t === BT.water || t === BT.deep))) return false; }
    const pr = p.r || 0;
    if (p.own === 'm') { for (const s of plist) if (Math.hypot(s.x - p.x, s.y - p.y) < 0.55 + pr) { if (p.hit && p.hit.has(s.sid)) continue; hurtPlayer(s, p.dmg, p.src); if (!p.pierce) return false; (p.hit = p.hit || new Set()).add(s.sid); } }
    else { const s = sessions.get(p.own); for (const m of [...mons.values()]) { const d = world.monDefs[m.d]; if (Math.hypot(m.x - p.x, m.y - p.y) < 0.45 + pr + (d ? (+d.size || 1) * 0.3 : 0.3)) { if (p.hit && p.hit.has(m.id)) continue; if (s) hitMonster(m, s, p.dmg, p.crit, p.sk); if (!p.pierce) return false; (p.hit = p.hit || new Set()).add(m.id); } } }
    return true;
  });
  // 스폰
  for (const sp of Object.values(world.spawns)) {
    if (!world.monDefs[sp.mon]) continue; let c = 0; for (const m of mons.values()) if (m.sp === sp.id) c++;
    if (c < (+sp.max || 1) && now >= (spawnTimers[sp.id] || 0)) { const p = randFree(sp.x + 0.5, sp.y + 0.5, +sp.r || 4); if (p) spawnMonster(sp.mon, p.x, p.y, sp.id); spawnTimers[sp.id] = now + 400; }
  }
  // 줍기
  for (const [id, d] of drops) {
    if (now - d.t > 180000) { drops.delete(id); continue; }
    for (const s of plist) if (Math.hypot(s.x - d.x, s.y - d.y) < 0.8) { if (addItem(s.p, d.item, d.n)) { drops.delete(id); const it = world.items[d.item]; toast(s, `+ ${it ? it.name : '아이템'}${d.n > 1 ? ' x' + d.n : ''}`, '#9fe2ff'); pushMe(s); saveSoon(); } break; }
  }
  broadcastState();
}
let slowT = 0;
function slowTick() {
  const now = Date.now();
  for (const s of sessions.values()) {
    const st = s.st || stats(s); const tx = Math.floor(s.x), ty = Math.floor(s.y); if (tx < 0 || ty < 0 || tx >= world.W || ty >= world.H) continue;
    const td = tileDef(world.ground[ty * world.W + tx]);
    let changed = false;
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
  const P = [...sessions.values()].map(s => [s.sid, s.p.name, +s.x.toFixed(2), +s.y.toFixed(2), s.dir, s.moving ? 1 : 0, s.p.hp, (s.st || stats(s)).mhp, s.p.lv, s.p.look, s.p.eq.weapon || '', s.admin ? 1 : 0, s.atkT || 0, s.p.skin || '', s.castT || 0, s.castSk || '']);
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

// ---------------- 소켓 ----------------
const loginFails = new Map();
function publicDefs() { const { tileDefs, objDefs, monDefs, items, npcs, spawns, zones, settings, skills, skins } = world; return { tileDefs, objDefs, monDefs, items, npcs, spawns, zones, settings, skills, skins }; }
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
    if (st.ranged) { projs.push({ id: projSeq++, x: s.x + ax * 0.4, y: s.y - 0.1 + ay * 0.4, vx: ax * 10, vy: ay * 10, life: 0.9, own: s.sid, dmg: st.atk, crit, k: (() => { const w = world.items[s.p.eq.weapon] || {}; return w.anims && w.anims.proj ? 'it:' + w.id : (w.proj || 'fire'); })() }); return; }
    for (const m of [...mons.values()]) {
      const d = world.monDefs[m.d]; const size = d ? (+d.size || 1) : 1; const dx = m.x - s.x, dy = m.y - s.y, dd = Math.hypot(dx, dy);
      if (dd > 1.55 + size * 0.35) continue; if (dd > 0.6 && (dx * ax + dy * ay) / dd < 0.25) continue;
      hitMonster(m, s, st.atk, crit);
    }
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
      if (+it.heal && ef !== 'heal' && ef !== 'exp') s.p.hp = Math.min(st.mhp, s.p.hp + (+it.heal));
      e.n--; if (e.n <= 0) s.p.inv.splice(idx, 1);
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
    const price = Math.max(0, Math.round(+it.price || 0)); if (s.p.gold < price) return toast(s, '골드가 부족해요', '#ff7a7a');
    if (!addItem(s.p, id)) return toast(s, '가방이 가득 찼어요'); s.p.gold -= price; toast(s, `${it.name} 구매!`); pushMe(s); saveSoon();
  });
  so.on('sell', (o = {}) => {
    if (!s) return; const n = nearNpc(str(o.npc)); if (!n || !(n.shop || []).length) return; const idx = num(o.slot, -1); const e = s.p.inv[idx]; if (!e) return; const it = world.items[e.id];
    const price = Math.floor((it ? +it.price || 0 : 0) / 2); s.p.gold += price; e.n--; if (e.n <= 0) s.p.inv.splice(idx, 1); toast(s, `+${price} 골드`, '#ffd45a'); pushMe(s); saveSoon();
  });
  so.on('quest', (o = {}) => {
    if (!s) return; const n = nearNpc(str(o.npc)); if (!n || !n.quest) return; const q = s.p.quests[n.id]; const Q = n.quest;
    if (!q) { s.p.quests[n.id] = { n: 0, done: false }; toast(s, `📜 퀘스트 수락: ${Q.text || n.name}`); }
    else if (!q.done && (q.n || 0) >= Q.count) {
      q.done = true; if (Q.rItem && world.items[Q.rItem]) { if (!addItem(s.p, Q.rItem)) dropItem(Q.rItem, 1, s.x, s.y); }
      s.p.gold += +Q.rGold || 0; gainExp(s, +Q.rExp || 0); toast(s, '🏆 퀘스트 완료!', '#ffd45a'); fx({ t: 'lvl', x: s.x, y: s.y });
      if (Q.repeat) delete s.p.quests[n.id];
    }
    pushMe(s); saveSoon();
  });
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
    s.cds[sk.id] = now + (+sk.cd || 3) * 1000; s.castT = now; s.castSk = sk.id;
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
    try { adminOp(o); } catch (e) { console.error(e); so.emit('toast', { msg: '오류: ' + e.message, color: '#ff7a7a' }); }
  });

  function adminOp(o) {
    const W = world.W, H = world.H; const inb = i => Number.isInteger(i) && i >= 0 && i < W * H;
    switch (o.op) {
      case 'paint': { const g = []; for (const [i, t] of (o.cells || []).slice(0, 20000)) { if (!inb(i)) continue; if (!BT[t] && !world.tileDefs[t]) continue; world.ground[i] = t; g.push([i, t]); } io.emit('tiles', { g }); saveSoon(); break; }
      case 'deco': { const d = []; for (const [i, t] of (o.cells || []).slice(0, 20000)) { if (!inb(i)) continue; const v = t && (BO[t] || world.objDefs[t]) ? t : ''; world.deco[i] = v; if (world.meta[i] && !(o.keepMeta)) { delete world.meta[i]; io.emit('meta', { i, m: null }); } d.push([i, v]); } io.emit('tiles', { d }); saveSoon(); break; }
      case 'meta': { const i = o.i; if (!inb(i)) return; const m = o.m || null; let v = null;
        if (m) { v = {}; if (m.text != null) v.text = str(m.text, 600); if (m.warp) v.warp = { x: num(m.warp.x, 0, 0, W - 1), y: num(m.warp.y, 0, 0, H - 1) }; if (m.items) v.items = m.items.slice(0, 10).map(e => ({ id: str(e.id), n: num(e.n, 1, 1, 99) })); if (m.gold) v.gold = num(m.gold, 0, 0, 1e7); if (m.key) v.key = str(m.key); }
        if (v) world.meta[i] = v; else delete world.meta[i];
        if (o.obj !== undefined) { world.deco[i] = o.obj; io.emit('tiles', { d: [[i, o.obj]] }); }
        io.emit('meta', { i, m: v }); saveSoon(); break; }
      case 'tileDef': { const d = o.def || {}; const id = d.id && world.tileDefs[d.id] ? d.id : uid('tl'); const an = anims(d.anims, 'tile'); world.tileDefs[id] = { id, anims: an, n: str(d.n, 20) || '새 타일', img: img(d.img) || firstFrame(an, 'idle'), solid: d.solid ? 1 : 0, dmg: num(d.dmg, 0, 0, 999), heal: num(d.heal, 0, 0, 999), slow: d.slow ? 1 : 0, light: d.light ? 1 : 0, anim: d.anim ? 1 : 0 }; sendDefs('tileDefs'); so.emit('created', { k: 'tileDefs', id }); break; }
      case 'objDef': { const d = o.def || {}; const id = d.id && world.objDefs[d.id] ? d.id : uid('ob'); const an = anims(d.anims, 'obj'); world.objDefs[id] = { id, anims: an, n: str(d.n, 20) || '새 오브젝트', img: img(d.img) || firstFrame(an, 'idle'), solid: d.solid ? 1 : 0, light: num(d.light, 0, 0, 3), kind: ['', 'chest', 'sign', 'heal', 'portal'].includes(d.kind) ? d.kind : '', scale: num(d.scale, 1, 0.5, 4), tall: d.tall ? 1 : 0 }; sendDefs('objDefs'); so.emit('created', { k: 'objDefs', id }); break; }
      case 'bulkDefs': { const k = o.k === 'objDefs' ? 'objDefs' : 'tileDefs'; for (const d of (o.defs || []).slice(0, 256)) { const id = uid(k === 'objDefs' ? 'ob' : 'tl'); world[k][id] = k === 'objDefs' ? { id, n: str(d.n, 20), img: img(d.img), solid: d.solid ? 1 : 0, light: 0, kind: '', scale: 1, tall: 0 } : { id, n: str(d.n, 20), img: img(d.img), solid: d.solid ? 1 : 0, dmg: 0, heal: 0, slow: 0 }; } sendDefs(k); break; }
      case 'del': { const k = o.k; const id = str(o.id); if (!['tileDefs', 'objDefs', 'monDefs', 'items', 'npcs', 'spawns', 'zones', 'skills', 'skins'].includes(k)) return; delete world[k][id];
        if (k === 'monDefs') { for (const m of [...mons.values()]) if (m.d === id) mons.delete(m.id); for (const sp of Object.values(world.spawns)) if (sp.mon === id) delete world.spawns[sp.id]; sendDefs('spawns'); }
        if (k === 'spawns') for (const m of [...mons.values()]) if (m.sp === id) mons.delete(m.id);
        if (k === 'tileDefs') { const g = []; world.ground.forEach((t, i) => { if (t === id) { world.ground[i] = 'grass'; g.push([i, 'grass']); } }); if (g.length) io.emit('tiles', { g }); }
        if (k === 'objDefs') { const d = []; world.deco.forEach((t, i) => { if (t === id) { world.deco[i] = ''; d.push([i, '']); } }); if (d.length) io.emit('tiles', { d }); }
        sendDefs(k); break; }
      case 'monDef': { const d = o.def || {}; const id = d.id && world.monDefs[d.id] ? d.id : uid('mo');
        const an = anims(d.anims, 'mon'); world.monDefs[id] = { id, anims: an, faceLeft: d.faceLeft ? 1 : 0, skill: world.skills[d.skill] ? d.skill : '', skillCd: num(d.skillCd, 6, 0.5, 600), name: str(d.name, 20) || '새 몬스터', img: img(d.img) || firstFrame(an, 'idle', 'walk') || 'b:slime', hp: num(d.hp, 20, 1, 1e7), atk: num(d.atk, 4, 0, 1e6), def: num(d.def, 0, 0, 1e6), speed: num(d.speed, 1.5, 0, 12), exp: num(d.exp, 5, 0, 1e7), gold: num(d.gold, 2, 0, 1e7), aggro: num(d.aggro, 5, 0, 20), behavior: ['melee', 'passive', 'coward', 'ranged', 'still'].includes(d.behavior) ? d.behavior : 'melee', size: num(d.size, 1, 0.4, 6), boss: d.boss ? 1 : 0, fly: d.fly ? 1 : 0, night: d.night ? 1 : 0, proj: ['arrow', 'fire', 'ice', 'bubble'].includes(d.proj) ? d.proj : 'arrow', tint: /^#[0-9a-f]{6}$/i.test(d.tint) ? d.tint : '', desc: str(d.desc, 200), drops: (d.drops || []).slice(0, 10).map(x => ({ item: str(x.item), chance: num(x.chance, 0.1, 0, 1) })).filter(x => world.items[x.item]) };
        for (const m of mons.values()) if (m.d === id) m.hp = Math.min(m.hp, world.monDefs[id].hp);
        sendDefs('monDefs'); so.emit('created', { k: 'monDefs', id }); break; }
      case 'item': { const d = o.def || {}; const id = d.id && world.items[d.id] ? d.id : uid('it');
        const an = anims(d.anims, 'item'); world.items[id] = { id, anims: an, skill: world.skills[d.skill] ? d.skill : '', name: str(d.name, 24) || '새 아이템', img: img(d.img) || firstFrame(an, 'icon') || 'b:gem', type: ITEM_TYPES.includes(d.type) ? d.type : 'material', atk: num(d.atk, 0, -1e5, 1e6), def: num(d.def, 0, -1e5, 1e6), hp: num(d.hp, 0, -1e5, 1e6), spd: num(d.spd, 0, -5, 6), heal: num(d.heal, 0, 0, 1e6), effect: ['heal', 'buff_atk', 'buff_spd', 'home', 'exp', 'full'].includes(d.effect) ? d.effect : '', ranged: d.ranged ? 1 : 0, proj: ['arrow', 'fire', 'ice', 'bubble'].includes(d.proj) ? d.proj : 'fire', cd: num(d.cd, 0, 0, 3000), price: num(d.price, 10, 0, 1e7), rarity: ['common', 'uncommon', 'rare', 'epic', 'legendary'].includes(d.rarity) ? d.rarity : 'common', desc: str(d.desc, 200) };
        for (const x of sessions.values()) x.st = stats(x);
        sendDefs('items'); so.emit('created', { k: 'items', id }); break; }
      case 'npc': { const d = o.def || {}; const id = d.id && world.npcs[d.id] ? d.id : uid('np'); const q = d.quest && d.quest.mon ? { mon: str(d.quest.mon), count: num(d.quest.count, 5, 1, 9999), text: str(d.quest.text, 200), rItem: str(d.quest.rItem), rGold: num(d.quest.rGold, 0, 0, 1e7), rExp: num(d.quest.rExp, 0, 0, 1e7), repeat: d.quest.repeat ? 1 : 0 } : null;
        const an = anims(d.anims, 'npc'); world.npcs[id] = { id, anims: an, name: str(d.name, 20) || '주민', img: img(d.img) || firstFrame(an, 'idle') || 'b:villager', x: num(d.x, s.x | 0, 0, W - 1), y: num(d.y, s.y | 0, 0, H - 1), lines: (d.lines || []).slice(0, 30).map(l => str(l, 300)).filter(Boolean), shop: (d.shop || []).slice(0, 40).map(x => str(x)).filter(x => world.items[x]), quest: q };
        sendDefs('npcs'); so.emit('created', { k: 'npcs', id }); break; }
      case 'skillDef': { const d = o.def || {}; const id = d.id && world.skills[d.id] ? d.id : uid('sk'); const an = anims(d.anims, 'skill');
        world.skills[id] = { id, anims: an, name: str(d.name, 24) || '새 스킬', icon: img(d.icon) || firstFrame(an, 'icon', 'effect') || 'b:star', kind: SKILL_KINDS.includes(d.kind) ? d.kind : 'aoe', pow: num(d.pow, 1.5, 0, 1e4), r: num(d.r, 1.5, 0, 20), range: num(d.range, 6, 0, 40), cd: num(d.cd, 3, 0.1, 3600), lv: num(d.lv, 1, 1, 999), speed: num(d.speed, 10, 1, 40), pierce: d.pierce ? 1 : 0, color: /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#ffffff', desc: str(d.desc, 200) };
        sendDefs('skills'); so.emit('created', { k: 'skills', id }); break; }
      case 'skinDef': { const d = o.def || {}; const id = d.id && world.skins[d.id] ? d.id : uid('sn'); const an = anims(d.anims, 'skin');
        world.skins[id] = { id, anims: an, name: str(d.name, 24) || '새 캐릭터', public: d.public ? 1 : 0, size: num(d.size, 1, 0.3, 6), noWeapon: d.noWeapon ? 1 : 0, faceLeft: d.faceLeft ? 1 : 0, icon: firstFrame(an, 'idle', 'walk', 'idle_down') };
        sendDefs('skins'); so.emit('created', { k: 'skins', id }); break; }
      case 'npcMove': { const n = world.npcs[o.id]; if (!n) return; n.x = num(o.x, n.x, 0, W - 1); n.y = num(o.y, n.y, 0, H - 1); sendDefs('npcs'); break; }
      case 'spawn': { const d = o.def || {}; if (!world.monDefs[d.mon]) return; const id = d.id && world.spawns[d.id] ? d.id : uid('sp'); world.spawns[id] = { id, mon: d.mon, x: num(d.x, 0, 0, W - 1), y: num(d.y, 0, 0, H - 1), r: num(d.r, 4, 0, 30), max: num(d.max, 3, 1, 50), respawn: num(d.respawn, 15, 1, 86400) }; for (const m of [...mons.values()]) if (m.sp === id) mons.delete(m.id); sendDefs('spawns'); break; }
      case 'summon': { const n = num(o.n, 1, 1, 30); for (let k = 0; k < n; k++) { const p = randFree(num(o.x, s.x), num(o.y, s.y), n > 1 ? 2 : 0.2) || { x: num(o.x, s.x), y: num(o.y, s.y) }; spawnMonster(str(o.mon), p.x, p.y, null); } break; }
      case 'zone': { const d = o.def || {}; const id = d.id && world.zones[d.id] ? d.id : uid('zn'); world.zones[id] = { id, name: str(d.name, 24) || '이름 없는 땅', x: num(d.x, 0, 0, W), y: num(d.y, 0, 0, H), w: num(d.w, 5, 1, W), h: num(d.h, 5, 1, H), color: /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#ffd45a', safe: d.safe ? 1 : 0, sub: str(d.sub, 60) }; sendDefs('zones'); break; }
      case 'settings': { const S = world.settings, d = o.s || {};
        if (d.weather && ['clear', 'rain', 'snow', 'storm', 'fog', 'sakura'].includes(d.weather)) S.weather = d.weather;
        if (d.time && ['cycle', 'day', 'night', 'dusk'].includes(d.time)) S.time = d.time;
        if (d.dayLen != null) S.dayLen = num(d.dayLen, 12, 1, 240);
        for (const k of ['expMul', 'dropMul', 'goldMul']) if (d[k] != null) S[k] = num(d[k], 1, 0, 100);
        if (d.motd != null) S.motd = str(d.motd, 200); if (d.worldName != null) S.worldName = str(d.worldName, 40);
        if (d.spawnX != null) { S.spawnX = num(d.spawnX, S.spawnX, 0, W - 1); S.spawnY = num(d.spawnY, S.spawnY, 0, H - 1); }
        sendDefs('settings'); break; }
      case 'announce': io.emit('announce', { text: str(o.text, 200), color: o.color }); break;
      case 'give': { const t = o.to ? [...sessions.values()].find(x => x.p.name === o.to) : s; if (!t) return so.emit('toast', { msg: '그 플레이어가 없어요' }); if (o.gold) t.p.gold += num(o.gold, 0, -1e9, 1e9); if (o.item) addItem(t.p, str(o.item), num(o.n, 1, 1, 99)); if (o.lv) { t.p.lv = num(o.lv, t.p.lv, 1, 999); t.p.exp = 0; } if (o.skill && world.skills[o.skill] && !t.p.skills.includes(o.skill)) t.p.skills.push(o.skill); if (o.skin !== undefined && (o.skin === '' || world.skins[o.skin])) { t.p.skin = o.skin; t.p.ownSkins = [...new Set([...(t.p.ownSkins || []), o.skin].filter(Boolean))]; } t.st = stats(t); pushMe(t); saveSoon(); break; }
      case 'god': s.god = !s.god; pushMe(s); break;
      case 'tp': { s.x = num(o.x, s.x, 0, W - 0.5); s.y = num(o.y, s.y, 0, H - 0.5); so.emit('teleport', { x: s.x, y: s.y }); break; }
      case 'killAll': for (const m of [...mons.values()]) { mons.delete(m.id); fx({ t: 'die', x: m.x, y: m.y, size: 1 }); } break;
      case 'healAll': for (const x of sessions.values()) { x.p.hp = (x.st || stats(x)).mhp; pushMe(x); fx({ t: 'heal', x: x.x, y: x.y - 0.6, v: '♥' }); } break;
      case 'regen': { generate(world, num(o.seed, Date.now() & 0xffff)); mons.clear(); io.emit('map', { W: world.W, H: world.H, ground: world.ground, deco: world.deco, meta: world.meta }); saveSoon(); break; }
      case 'resize': { const nW = num(o.W, world.W, 40, 400) | 0, nH = num(o.H, world.H, 40, 400) | 0; const g = new Array(nW * nH).fill(str(o.fill) && (BT[o.fill] || world.tileDefs[o.fill]) ? o.fill : 'water'), d = new Array(nW * nH).fill(''); const meta = {};
        for (let y = 0; y < Math.min(nH, world.H); y++) for (let x = 0; x < Math.min(nW, world.W); x++) { g[y * nW + x] = world.ground[y * world.W + x]; d[y * nW + x] = world.deco[y * world.W + x]; const m = world.meta[y * world.W + x]; if (m) meta[y * nW + x] = m; }
        world.W = nW; world.H = nH; world.ground = g; world.deco = d; world.meta = meta; mons.clear(); io.emit('map', { W: nW, H: nH, ground: g, deco: d, meta }); saveSoon(); break; }
      case 'export': so.emit('exportData', JSON.stringify(Object.assign({}, world, { players: undefined }))); break;
      case 'import': { const w = JSON.parse(String(o.json || '{}')); if (!Array.isArray(w.ground) || !w.W) throw new Error('올바른 월드 파일이 아니에요'); const keepPlayers = world.players; world = Object.assign(defaultWorld(), w); world.players = Object.assign({}, w.players || {}, keepPlayers); for (const k of ['meta', 'tileDefs', 'objDefs', 'monDefs', 'items', 'npcs', 'spawns', 'zones', 'skills', 'skins']) world[k] = world[k] || {}; mons.clear(); saveNow(); io.emit('reload'); break; }
      case 'kick': { const t = [...sessions.values()].find(x => x.p.name === o.name); if (t) { const ts = io.sockets.sockets.get(t.sid); if (ts) { ts.emit('announce', { text: '운영자에 의해 연결이 끊겼습니다' }); ts.disconnect(); } } break; }
      case 'save': saveNow(); so.emit('toast', { msg: '💾 저장 완료' }); break;
    }
  }

  so.on('disconnect', () => {
    if (!s) return; s.p.x = s.x; s.p.y = s.y; sessions.delete(so.id);
    for (const m of mons.values()) if (m.target === so.id) m.target = null;
    io.emit('chat', { sys: 1, text: `${s.p.name} 님이 떠났습니다.` }); io.emit('left', so.id); saveSoon();
  });
});

server.listen(PORT, () => {
  console.log(`🌍 픽셀 크래프트 월드 서버: http://localhost:${PORT}`);
  if (!ADMIN_PASSWORD) console.log('⚠️  ADMIN_PASSWORD 환경변수가 없어 운영자 모드가 꺼져 있어요.');
});
