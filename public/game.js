// =============================================================
//  픽셀 크래프트 월드 - 게임 클라이언트
// =============================================================
const G = window.G = {};
const $ = s => document.querySelector(s);
const socket = G.socket = io({ transports: ['websocket', 'polling'] });
let BT = {}, BO = {};
const defs = G.defs = { tileDefs: {}, objDefs: {}, monDefs: {}, items: {}, npcs: {}, spawns: {}, zones: {}, settings: {}, skills: {}, skins: {} };
let MAP = null, me = null, myId = null;
const players = new Map(), mons = new Map(); let projs = [], drops = [], wt = 0;
const pos = { x: 0, y: 0, dir: 0, moving: false };
let SCALE = 3, D = 1, TS = 48;
const cam = { x: 0, y: 0 };
const cvs = $('#c'), ctx = cvs.getContext('2d');
const fxs = [], parts = [], bubbles = new Map(), flashes = new Map(), ghosts = [], rings = [];
let myHurt = 0, myCast = 0, myCastSk = '';
// ---------------- 프레임 애니메이션 ----------------
function animSrc(a, t, loop) { if (!a || !a.f || !a.f.length) return null; const n = a.f.length; let i = Math.floor(Math.max(0, t) / 1000 * (a.fps || 8)); i = (loop || (loop === undefined && a.loop !== 0)) ? i % n : Math.min(i, n - 1); return ART.src(a.f[i]); }
const animDur = (a, d = 300) => a && a.f && a.f.length ? a.f.length / (a.fps || 8) * 1000 : d;
G.animSrc = animSrc;
let lastAtk = 0, swing = null, shopNpc = null, curZone = null, miniMode = 1;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
G.cam = cam; G.pos = pos; G.players = players; G.mons = mons;
Object.defineProperty(G, 'MAP', { get: () => MAP }); Object.defineProperty(G, 'me', { get: () => me });
Object.defineProperty(G, 'TS', { get: () => TS }); Object.defineProperty(G, 'BT', { get: () => BT }); Object.defineProperty(G, 'BO', { get: () => BO });

// ---------------- 화면 크기 ----------------
function resize() { D = Math.min(4, window.devicePixelRatio || 1); cvs.width = Math.round(innerWidth * D); cvs.height = Math.round(innerHeight * D); cvs.style.width = (cvs.width / D) + 'px'; cvs.style.height = (cvs.height / D) + 'px'; TS = 16 * Math.max(1, Math.round(SCALE * D)); ctx.imageSmoothingEnabled = false; }
addEventListener('resize', resize); resize();
cvs.addEventListener('wheel', e => { e.preventDefault(); SCALE = clamp(SCALE + (e.deltaY < 0 ? 1 : -1), 1, 6); resize(); }, { passive: false });

// ---------------- 공용 판정 ----------------
const tDef = id => BT[id] ? ((defs.tileOver || {})[id] ? Object.assign({}, BT[id], defs.tileOver[id]) : BT[id]) : (defs.tileDefs[id] || BT.grass || {});
const oDef = id => (id ? (BO[id] ? ((defs.objOver || {})[id] ? Object.assign({}, BO[id], defs.objOver[id], { kind: BO[id].kind }) : BO[id]) : defs.objDefs[id]) : null);
function solidAt(tx, ty) { if (!MAP || tx < 0 || ty < 0 || tx >= MAP.W || ty >= MAP.H) return true; const i = ty * MAP.W + tx; if (tDef(MAP.ground[i]).solid) return true; const o = oDef(MAP.deco[i]); if (o && o.solid) return true; return footAt(tx, ty); }
function footAt(tx, ty) { for (let dy = 0; dy < 6; dy++) { const y = ty + dy; if (y >= MAP.H) break; for (let dx = -4; dx <= 4; dx++) { const x = tx + dx; if (x < 0 || x >= MAP.W || (dx === 0 && dy === 0)) continue; const o = MAP.deco[y * MAP.W + x]; if (!o) continue; const d = oDef(o); if (!d || !(+d.fw > 1 || +d.fh > 1)) continue; const hw = ((+d.fw || 1) - 1) >> 1; if (Math.abs(dx) <= hw && dy < (+d.fh || 1)) return true; } } return false; }
function blocked(x, y, r = 0.28) { return solidAt(Math.floor(x - r), Math.floor(y - r)) || solidAt(Math.floor(x + r), Math.floor(y - r)) || solidAt(Math.floor(x - r), Math.floor(y + r)) || solidAt(Math.floor(x + r), Math.floor(y + r)); }
function zoneAt(x, y) { for (const z of Object.values(defs.zones)) if (x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h) return z; return null; }
G.solidAt = solidAt; G.zoneAt = zoneAt;

// ---------------- 아이콘 ----------------
function iconCanvas(src, size = 32, kind) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  let tries = 0; const draw = () => { const im = ART.src(src, kind); if (!im) { if (tries++ < 40) setTimeout(draw, 120); return; } const s = Math.min(size / im.width, size / im.height); const w = im.width * s, h = im.height * s; x.clearRect(0, 0, size, size); x.drawImage(im, (size - w) / 2, (size - h) / 2, w, h); };
  draw(); return c;
}
G.iconCanvas = iconCanvas; G.animDur = animDur;
function itemIcon(id, size = 32) { const it = defs.items[id]; return iconCanvas(it ? it.img : 'b:star', size, 'item'); }
G.itemIcon = itemIcon;
const silCache = new WeakMap();
function silhouette(im, col = '#ffffff') { let m = silCache.get(im); if (m && m[col]) return m[col]; if (!m) { m = {}; silCache.set(im, m); } const [c, x] = ART.cv(im.width || im.naturalWidth, im.height || im.naturalHeight); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); m[col] = c; return c; }
const tintCache = new WeakMap();
function tinted(im, col) { let m = tintCache.get(im); if (m && m[col]) return m[col]; if (!m) { m = {}; tintCache.set(im, m); } const [c, x] = ART.cv(im.width || im.naturalWidth, im.height || im.naturalHeight); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.45; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); m[col] = c; return c; }

// ---------------- 로그인 ----------------
const look = () => ({ skin: $('#cSkin').value, hair: $('#cHair').value, shirt: $('#cShirt').value, pants: $('#cPants').value, style: +$('#cStyle').value });
try { const sv = JSON.parse(localStorage.getItem('pcw_login') || '{}'); if (sv.name) $('#lName').value = sv.name; if (sv.look) { $('#cSkin').value = sv.look.skin; $('#cHair').value = sv.look.hair; $('#cShirt').value = sv.look.shirt; $('#cPants').value = sv.look.pants; $('#cStyle').value = sv.look.style; } } catch (e) { }
$('#rnd').onclick = () => { const r = () => '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'); const skins = ['#f2c9a0', '#e8b98c', '#c8935a', '#8a5a3a', '#f6d8bc', '#6ab84a', '#a8c8ff']; $('#cSkin').value = skins[Math.floor(Math.random() * skins.length)]; $('#cHair').value = r(); $('#cShirt').value = r(); $('#cPants').value = r(); $('#cStyle').value = Math.floor(Math.random() * 4); };
let pvT = 0; setInterval(() => { if (me) return; pvT++; const pc = $('#preview').getContext('2d'); pc.imageSmoothingEnabled = false; pc.clearRect(0, 0, 32, 32); pc.drawImage(ART.human(look(), [0, 2, 3, 1][Math.floor(pvT / 8) % 4], [1, 0, 2, 0][pvT % 4]), 0, 0, 32, 32); }, 150);
function doLogin() { $('#loginErr').textContent = ''; const name = $('#lName').value.trim(), pin = $('#lPin').value.trim(); try { localStorage.setItem('pcw_login', JSON.stringify({ name, look: look() })); } catch (e) { } socket.emit('login', { name, pin, look: look() }); }
$('#startBtn').onclick = doLogin; $('#lPin').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
socket.on('hello', h => { $('#wName').textContent = h.worldName; document.title = h.worldName; $('#motd').textContent = (h.motd || '') + `  (접속자 ${h.online}명)`; });
socket.on('loginErr', m => $('#loginErr').textContent = m);
socket.on('disconnect', () => { toast('서버와 연결이 끊겼어요. 다시 연결하는 중…', '#ff7a7a'); });
socket.io.on('reconnect', () => { if (me) location.reload(); });

socket.on('welcome', w => {
  myId = w.id; BT = w.BT; BO = w.BO; ART.setBuiltins(BT, BO); Object.assign(defs, w.defs); MAP = w.map; me = w.me; pos.x = me.x; pos.y = me.y; cam.x = pos.x; cam.y = pos.y;
  $('#login').classList.add('hidden'); for (const id of ['#hud', '#topbtns', '#mini', '#hotbar', '#chat']) $(id).classList.remove('hidden');
  buildMini(); updateHUD(); addLog({ sys: 1, text: '📢 ' + (defs.settings.motd || '') });
  addLog({ sys: 1, text: '도움말은 ❓ 버튼! E로 NPC와 대화해 보세요.' });
  if (G.onWelcome) G.onWelcome(); renderWorldbar();
});
socket.on('me', m => { const lvUp = me && m.lv > me.lv; trackLoot(m); me = m; updateHUD(); if ($('#invWin').classList.contains('show')) renderInv(); if ($('#questWin').classList.contains('show')) renderQuests(); if (dlgNpc && $('#dlgWin').classList.contains('show') && !shopNpc && dlgMode === 'main') showLine(true); if ($('#skillWin').classList.contains('show')) renderSkills(); skKey = ''; if (shopNpc && shopMode === 'sell') renderShop(); if (G.onMe) G.onMe(); void lvUp; });
socket.on('state', s => {
  wt = s.wt; const seen = new Set();
  for (const a of s.P) { const [sid, name, x, y, dir, mv, hp, mhp, lv, lk, wep, adm, atkT, skin, castT, castSk, outlaw, karma, pvp, title] = a; seen.add(sid); if (sid === myId) { if (me) { if (hp < me.hp) myHurt = performance.now(); me.hp = hp; } continue; } let p = players.get(sid); if (!p) { p = { x, y }; players.set(sid, p); } if (p.hp != null && hp < p.hp) p.hurtAt = performance.now(); if (castT && castT !== p.castT) { p.castT = castT; p.castAt = performance.now(); p.castSk = castSk; } Object.assign(p, { sid, name, tx: x, ty: y, dir, mv, hp, mhp, lv, look: lk, wep, adm, skin, outlaw, karma, pvp, title }); if (atkT && atkT !== p.atkT) { p.atkT = atkT; p.swingAt = performance.now(); } }
  for (const k of players.keys()) if (!seen.has(k)) players.delete(k);
  const ms = new Set(); for (const a of s.M) { const [id, d, x, y, hp, dir, mv, agg, atkS, skS] = a; ms.add(id); let m = mons.get(id); if (!m) { m = { x, y, born: performance.now(), atkS, skS }; mons.set(id, m); } if (atkS && atkS !== m.atkS) m.atkAt = performance.now(); if (skS && skS !== m.skS) m.skAt = performance.now(); Object.assign(m, { id, d, tx: x, ty: y, hp, dir, mv, agg, atkS, skS }); }
  for (const k of mons.keys()) if (!ms.has(k)) mons.delete(k);
  projs = s.Pr; drops = s.D;
});
socket.on('left', sid => players.delete(sid));
socket.on('market', m => { defs.market = m.m; defs.looted = m.looted; if (shopNpc) renderShop(); });
socket.on('world', w => { defs.world = w; renderWorldbar(); });
socket.on('chron', e => { (defs.chron = defs.chron || []).push(e); addLog({ sys: 1, text: e.ic + ' ' + e.txt }); if ($('#chronWin').classList.contains('show')) socket.emit('getChron'); });
socket.on('storageData', d => renderStorage(d)); socket.on('stallData', d => renderStall(d)); socket.on('chronData', d => renderChron(d));
socket.on('tiles', o => { for (const [i, t] of o.g || []) { MAP.ground[i] = t; miniPix(i); } for (const [i, t] of o.d || []) { MAP.deco[i] = t; miniPix(i); } });
socket.on('meta', o => { if (o.m) MAP.meta[o.i] = o.m; else delete MAP.meta[o.i]; });
socket.on('map', m => { MAP = m; buildMini(); });
socket.on('defs', o => { defs[o.k] = o.v; if (o.k === 'objOver' || o.k === 'objDefs' || o.k === 'monDefs') palCache.clear(); if (o.k === 'projects' && boardPid && $('#boardWin').classList.contains('show')) openBoard(boardPid); if (o.k === 'recipes' && $('#craftWin').classList.contains('show')) renderCraft(); if (o.k === 'tileDefs' || o.k === 'objDefs') setTimeout(buildMini, 300); if (o.k === 'settings') { document.title = defs.settings.worldName; } if (G.onDefs) G.onDefs(o.k); });
socket.on('teleport', t => { pos.x = t.x; pos.y = t.y; if (t.fx) burst(t.x, t.y, ['#b06bff', '#ff7af0', '#5ad1ff'], 30); });
socket.on('toast', t => toast(t.msg, t.color));
socket.on('chat', addLog);
socket.on('announce', a => { const el = $('#announce'); el.textContent = '📢 ' + a.text; el.style.borderColor = a.color || 'var(--acc)'; el.style.display = 'block'; clearTimeout(el._t); el._t = setTimeout(() => el.style.display = 'none', 6000); addLog({ sys: 1, text: '📢 ' + a.text }); });
socket.on('died', d => { $('#deathText').textContent = `${d.by}에게 당했어요. 골드 ${d.lost}을(를) 잃고 마을에서 다시 시작해요.`; openWin('deathWin'); });
socket.on('reload', () => location.reload());
socket.on('fx', f => {
  const now = performance.now();
  if (f.t === 'dmg') { fxs.push({ x: f.x + (Math.random() - 0.5) * 0.4, y: f.y, text: String(f.v), col: f.c, t0: now, big: f.crit }); if (f.mid) flashes.set(f.mid, now); if (f.crit) shake = 6;
    let ha = null; if (f.sk && defs.skills[f.sk]) ha = (defs.skills[f.sk].anims || {}).hit; else if (f.by) { const wp = f.by === myId ? (me && me.eq.weapon) : (players.get(f.by) || {}).wep; const it = defs.items[wp]; ha = it && it.anims && it.anims.hit; }
    if (ha) ghosts.push({ a: ha, x: f.x, y: f.y + 0.3, t0: now, w: 1.2 * (ha.sc || 1), center: 1 }); }
  else if (f.t === 'skill') {
    const sk = defs.skills[f.sk]; if (!sk) return; const A = sk.anims || {};
    if (f.warn) { rings.push({ x: f.x, y: f.y, r: f.r, col: '#ff3a3a', t0: now, dur: 750, warn: 1 }); return; }
    if (f.cast) { if (A.cast) ghosts.push({ a: A.cast, x: f.x, y: f.y, t0: now, w: 1.6 * (A.cast.sc || 1), center: 1 }); return; }
    if (f.dash) { for (let t = 0; t <= 1; t += 0.08) burst(f.x + (f.x2 - f.x) * t, f.y + (f.y2 - f.y) * t, [sk.color, '#ffffff'], 2); if (A.effect) ghosts.push({ a: A.effect, x: f.x2, y: f.y2, t0: now, w: 2 * (A.effect.sc || 1), center: 1, flip: f.x2 < f.x }); return; }
    if (A.effect) ghosts.push({ a: A.effect, x: f.x, y: f.y, t0: now, w: (f.r * 2 + 0.5) * (A.effect.sc || 1), center: 1 });
    else { rings.push({ x: f.x, y: f.y, r: f.r, col: sk.color || '#ffffff', t0: now, dur: 450 }); burst(f.x, f.y + 0.3, [sk.color || '#fff', '#ffffff'], Math.min(60, 12 + f.r * 10)); }
    if (sk.kind === 'target' || sk.kind === 'aoe') shake = Math.max(shake, 4 + f.r * 2); }
  else if (f.t === 'heal') fxs.push({ x: f.x, y: f.y, text: '+' + f.v, col: '#6af06a', t0: now });
  else if (f.t === 'gold') fxs.push({ x: f.x, y: f.y, text: '+' + f.v + 'G', col: '#ffd45a', t0: now });
  else if (f.t === 'die') { const d = defs.monDefs[f.d]; const da = d && d.anims && d.anims.die; if (da) ghosts.push({ a: da, x: f.x, y: f.y + 0.45, t0: now, w: (+d.size || 1) * (da.sc || 1), flip: d.faceLeft ? f.dir > 0 : f.dir < 0 }); else { const pal = d && monPalette(d); if (pal) { debris(f.x, f.y, pal, Math.round(16 * (f.size || 1)), 1.3); dust(f.x, f.y + 0.3, pal); } else burst(f.x, f.y, ['#ffffff', '#d8d0ff', '#a898d8'], 14 * (f.size || 1)); } }
  else if (f.t === 'lvl') { fxs.push({ x: f.x, y: f.y - 1, text: 'LEVEL UP!', col: '#ffd45a', t0: now, big: 1 }); burst(f.x, f.y, ['#ffd45a', '#fff0a0', '#ffffff'], 40); }
  else if (f.t === 'chip' && f.o !== 'craft') { if (f.i != null) objShake.set(f.i, now); const pal = objPalette(f.o); if (pal) debris(f.x, f.y - 0.3, pal, 9, 1); }
  else if (f.t === 'break') { const pal = objPalette(f.o); if (pal) { debris(f.x, f.y - 0.5, pal, 26, 1.6); dust(f.x, f.y, pal); } shake = Math.max(shake, 3); }
  else if (f.t === 'chip') { const C = { tree: ['#8a5a33', '#3f9a42', '#c89058'], pine: ['#6b4426', '#2b7a45'], palm: ['#8a6235', '#3a9a3a'], dead: ['#6b5a4c'], stump: ['#c8a070', '#8a5a33'], rock: ['#9aa0a8', '#6a7078', '#ffffff'], crystal: ['#5ae0ff', '#e8fdff'], bush: ['#3f9a44', '#d8304a'], tallgrass: ['#5ab84a', '#86d66a'], flowers: ['#ff8ab0', '#ffe14a'], crop3: ['#e8c040', '#ffe080'], craft: ['#ffffff', '#ffd45a', '#9fe2ff'] }[f.o] || ['#a0703c', '#c89058', '#888']; burst(f.x, f.y, C, 7); }
  else if (f.t === 'claw') burst(f.x, f.y - 0.3, ['#ff5a5a', '#ff9a9a'], 6);
  else if (f.t === 'chest') burst(f.x, f.y, ['#ffd45a', '#fff0a0'], 20);
});

// ---------------- 이펙트 ----------------
let shake = 0;
// 스프라이트에서 실제 색을 뽑아 파티클 색으로 사용
const palCache = new Map();
function samplePalette(im, key) {
  if (!im) return null; if (palCache.has(key)) return palCache.get(key);
  const w = im.width || im.naturalWidth, h = im.height || im.naturalHeight; if (!w || !h) return null;
  const [c, x] = ART.cv(Math.min(48, w), Math.min(48, h)); x.drawImage(im, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data; const cols = [];
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; if (lum < 45) continue; cols.push('#' + [d[i], d[i + 1], d[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('')); }
  if (!cols.length) return null; const pal = []; for (let k = 0; k < 24; k++) pal.push(cols[Math.floor(Math.random() * cols.length)]); palCache.set(key, pal); return pal;
}
function objPalette(o) { const od = oDef(o); if (!od) return null; const im = BO[o] && !od.img && !(od.anims && od.anims.idle) ? ART.obj(o === 'crop3' ? 'crop3' : o, 0) : (od.anims && od.anims.idle ? animSrc(od.anims.idle, 0) : ART.src(od.img)); return samplePalette(im, 'o:' + o + ':' + (od.img || '').length); }
function monPalette(d) { const im = d.anims && d.anims.idle ? animSrc(d.anims.idle, 0) : ART.src(d.img, 'mon', 0, 2); return samplePalette(im, 'm:' + d.id + ':' + (d.img || '').length); }
G.clearPalettes = () => palCache.clear();
function debris(x, y, pal, n, power) { for (let i = 0; i < n; i++) { const a = -Math.PI * Math.random(), s = (1.5 + Math.random() * 3.5) * power; parts.push({ x: x + (Math.random() - 0.5) * 0.5, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5, life: 0.45 + Math.random() * 0.55, col: pal[(Math.random() * pal.length) | 0], sz: Math.random() < 0.35 ? 2 : 1.3, g: 14, floor: y + 0.4 + Math.random() * 0.3 }); } }
function dust(x, y, pal) { for (let i = 0; i < 8; i++) parts.push({ x: x + (Math.random() - 0.5), y: y + Math.random() * 0.2, vx: (Math.random() - 0.5) * 1.2, vy: -0.4 - Math.random() * 0.4, life: 0.7 + Math.random() * 0.5, col: 'rgba(230,220,200,0.45)', sz: 3, g: -0.5, puff: 1 }); }
function burst(x, y, cols, n) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 4; parts.push({ x, y: y - 0.3, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, life: 0.5 + Math.random() * 0.5, col: cols[i % cols.length], sz: Math.random() < 0.3 ? 2 : 1 }); } }
function toast(msg, color) { const d = document.createElement('div'); d.textContent = msg; if (color) d.style.color = color; $('#toasts').appendChild(d); setTimeout(() => d.remove(), 2600); while ($('#toasts').children.length > 5) $('#toasts').firstChild.remove(); }
G.toast = toast;
function addLog(m) {
  const d = document.createElement('div'); if (m.sys) { d.className = 'sys'; d.textContent = m.text; } else { if (m.admin) d.className = 'adm'; d.textContent = `${m.admin ? '👑' : ''}${m.name}: ${m.text}`; if (m.sid) bubbles.set(m.sid, { text: m.text, until: performance.now() + 4500 }); }
  const log = $('#log'); log.appendChild(d); while (log.children.length > 80) log.firstChild.remove(); log.scrollTop = 1e9;
}

// ---------------- 입력 ----------------
const keys = {}; const mouse = { x: 0, y: 0, down: false };
function typing() { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT'); }
addEventListener('keydown', e => {
  if (!me) return;
  if (e.key === 'Enter') { const ci = $('#chatIn'); if (document.activeElement === ci) { if (ci.value.trim()) socket.emit('chat', ci.value); ci.value = ''; ci.blur(); ci.style.display = 'none'; } else if (!typing()) { ci.style.display = 'block'; ci.focus(); } e.preventDefault(); return; }
  if (e.key === 'Escape') { if (G.buildMode) toggleBuild(); for (const w of document.querySelectorAll('.win.show')) w.classList.remove('show'); shopNpc = null; $('#chatIn').blur(); if (G.cancelTool) G.cancelTool(); return; }
  if (typing()) return;
  if (e.ctrlKey || e.metaKey) return;
  keys[e.code] = true;
  if (e.code === 'Space') { e.preventDefault(); attack(); }
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyI') toggleWin('invWin', renderInv);
  if (e.code === 'KeyQ') toggleWin('questWin', renderQuests);
  if (e.code === 'KeyP') socket.emit('pvpToggle');
  if (e.code === 'KeyM') { miniMode = (miniMode + 1) % 3; $('#mini').classList.toggle('hidden', miniMode === 0); }
  if (e.code === 'Backquote' && G.toggleAdmin) G.toggleAdmin();
  const SK = { KeyZ: 0, KeyX: 1, KeyC: 2, KeyV: 3 }; if (e.code in SK) castSkill(SK[e.code]);
  if (e.code === 'KeyK') toggleWin('skillWin', renderSkills);
  if (e.code === 'KeyB') toggleBuild(); if (e.code === 'KeyF') toggleWin('craftWin', renderCraft); if (e.code === 'KeyH') openChron();
  if (/^Digit[1-5]$/.test(e.code)) { const h = hotbarItems()[+e.code.slice(5) - 1]; if (h) socket.emit('useItem', { slot: h.slot }); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
function screenToWorld(sx, sy) { return { x: (sx * D - cvs.width / 2) / TS + cam.x, y: (sy * D - cvs.height / 2) / TS + cam.y }; }
G.screenToWorld = screenToWorld;
cvs.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; if (mouse.down && G.buildMode && buildSlot >= 0 && !G.tool) placeAt(screenToWorld(e.clientX, e.clientY), true); if (G.tool && G.toolMove) G.toolMove(screenToWorld(e.clientX, e.clientY), e); });
cvs.addEventListener('mousedown', e => {
  if (!me) return; mouse.down = true; const w = screenToWorld(e.clientX, e.clientY);
  if (G.tool && G.toolDown) { G.toolDown(w, e); return; }
  if (G.buildMode) { if (e.button === 2) { buildSlot = -1; renderBuild(); return; } if (buildSlot >= 0) { placeAt(w); return; } }
  if (e.button === 2) return;
  // NPC 클릭 = 대화
  for (const n of Object.values(defs.npcs)) if (Math.abs(n.x + 0.5 - w.x) < 0.6 && Math.abs(n.y + 0.3 - w.y) < 0.8 && Math.hypot(n.x + 0.5 - pos.x, n.y + 0.5 - pos.y) < 3) { openNpc(n); return; }
  attack(w);
});
addEventListener('mouseup', e => { mouse.down = false; if (G.tool && G.toolUp) G.toolUp(screenToWorld(e.clientX, e.clientY), e); });
cvs.addEventListener('contextmenu', e => e.preventDefault());

function attack(target) {
  if (!me) return; const now = performance.now(); if (now - lastAtk < (me.st.cd || 380)) return; lastAtk = now;
  let ax, ay;
  if (target) { ax = target.x - pos.x; ay = target.y - (pos.y - 0.2); }
  else { ax = [0, -1, 1, 0][pos.dir]; ay = [1, 0, 0, -1][pos.dir]; }
  const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l;
  if (Math.abs(ax) > Math.abs(ay)) pos.dir = ax < 0 ? 1 : 2; else pos.dir = ay < 0 ? 3 : 0;
  swing = { t: now, ax, ay, ranged: me.st.ranged };
  socket.emit('attack', { ax, ay });
}
let mouseSeen = 0; addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouseSeen = performance.now(); });
function castSkill(i) {
  if (!me) return; const id = (me.skills || [])[i]; const sk = defs.skills[id]; if (!sk) return toast(i === 0 && !(me.skills || []).length ? '배운 스킬이 없어요. 마법사에게 스킬북을 사 보세요!' : '빈 슬롯이에요');
  if (me.lv < (+sk.lv || 1)) return toast(`레벨 ${sk.lv} 이상 필요해요`);
  const left = (me.cds && me.cds[id] || 0) - Date.now(); if (left > 50) return toast(`${sk.name} 재사용 대기 ${(left / 1000).toFixed(1)}초`);
  let ax, ay, tx, ty; const useMouse = performance.now() - mouseSeen < 4000 && !joy.on;
  if (useMouse) { const w = screenToWorld(mouse.x, mouse.y); tx = w.x; ty = w.y; ax = w.x - pos.x; ay = w.y - (pos.y - 0.2); } else { ax = [0, -1, 1, 0][pos.dir]; ay = [1, 0, 0, -1][pos.dir]; tx = pos.x + ax * 4; ty = pos.y + ay * 4; }
  const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l; if (Math.abs(ax) > Math.abs(ay)) pos.dir = ax < 0 ? 1 : 2; else pos.dir = ay < 0 ? 3 : 0;
  myCast = performance.now(); myCastSk = id; me.cds = me.cds || {}; me.cds[id] = Date.now() + sk.cd * 1000;
  socket.emit('skill', { id, ax, ay, tx, ty });
}
G.castSkill = castSkill;
const KIND = { aoe: '주변 범위', target: '지정 범위', proj: '투사체', dash: '돌진', heal: '회복', buff: '강화' };
function skillTip(sk) { return `<b style="color:${sk.color}">${esc(sk.name)}</b> <span class="small">${KIND[sk.kind] || ''} · 쿨 ${sk.cd}초 · Lv.${sk.lv}</span><br>${esc(sk.desc || '')}`; }
function renderSkills() {
  const el = $('#skillList'); el.innerHTML = ''; const L = me.skills || [];
  if (!L.length) el.innerHTML = '<div class="small">아직 배운 스킬이 없어요. 스킬북을 사용하면 배울 수 있어요.</div>';
  L.forEach((id, i) => { const sk = defs.skills[id]; if (!sk) return; const c = document.createElement('div'); c.className = 'card'; c.appendChild(iconCanvas(sk.icon, 36, 'item')); c.insertAdjacentHTML('beforeend', `<div class="info">${i < 4 ? `<b>[${'ZXCV'[i]}]</b> ` : ''}${skillTip(sk)}</div>`);
    const up = document.createElement('button'); up.textContent = '▲'; up.onclick = () => { if (!i) return; const n = L.slice(); [n[i - 1], n[i]] = [n[i], n[i - 1]]; socket.emit('skillOrder', { list: n }); }; c.appendChild(up);
    const fg = document.createElement('button'); fg.textContent = '잊기'; fg.className = 'danger'; fg.onclick = () => { if (confirm(sk.name + ' 스킬을 잊을까요?')) socket.emit('forget', { id }); }; c.appendChild(fg); el.appendChild(c); });
  el.insertAdjacentHTML('beforeend', '<div class="small" style="margin-top:6px">앞의 4개가 Z·X·C·V 슬롯이에요. 마우스 방향으로 시전돼요.</div>');
}
let skKey = '';
function renderSkillbar() {
  const L = (me && me.skills || []).slice(0, 4); const k = L.join(','); const bar = $('#skillbar');
  if (k !== skKey) { skKey = k; bar.innerHTML = ''; for (let i = 0; i < 4; i++) { const s = document.createElement('div'); s.className = 'slot sk'; s.innerHTML = `<span class="k">${'ZXCV'[i]}</span><div class="cd"></div><span class="n"></span>`; const sk = defs.skills[L[i]]; if (sk) { s.insertBefore(iconCanvas(sk.icon, 32, 'item'), s.firstChild); s.onclick = () => castSkill(i); s.onmouseenter = () => { const t = $('#tip'); t.innerHTML = skillTip(sk); t.style.display = 'block'; const r = s.getBoundingClientRect(); t.style.left = r.left + 'px'; t.style.top = (r.top - 70) + 'px'; }; s.onmouseleave = () => $('#tip').style.display = 'none'; } bar.appendChild(s); } }
  [...bar.children].forEach((s, i) => { const id = L[i]; const sk = defs.skills[id]; if (!sk) return; const left = Math.max(0, (me.cds && me.cds[id] || 0) - Date.now()); s.querySelector('.cd').style.height = (left / (sk.cd * 1000) * 100) + '%'; s.querySelector('.n').textContent = left > 0 ? Math.ceil(left / 1000) : ''; s.classList.toggle('lock', me.lv < (+sk.lv || 1)); });
}
function interact() {
  let best = null, bd = 2.0;
  for (const n of Object.values(defs.npcs)) { const d = Math.hypot(n.x + 0.5 - pos.x, n.y + 0.5 - pos.y); if (d < bd) { bd = d; best = { t: 'npc', n }; } }
  const tx = Math.floor(pos.x), ty = Math.floor(pos.y);
  for (let y = ty - 2; y <= ty + 2; y++) for (let x = tx - 2; x <= tx + 2; x++) {
    if (x < 0 || y < 0 || x >= MAP.W || y >= MAP.H) continue; const i = y * MAP.W + x; const o = oDef(MAP.deco[i]); const mt = MAP.meta[i];
    if (!o && !mt) continue; const d = Math.hypot(x + 0.5 - pos.x, y + 0.5 - pos.y); if (d >= bd) continue;
    if (o && ['chest', 'storage', 'stall', 'bed', 'board', 'monument', 'claim', 'rubble'].includes(o.kind)) { bd = d; best = { t: o.kind, i, mt }; }
    else if (mt && mt.text) { bd = d; best = { t: 'sign', text: mt.text }; }
    else if (o && (o.kind === 'station' || MAP.deco[i] === 'campfire') && Object.values(defs.recipes || {}).some(r => r.st === MAP.deco[i])) { bd = d; best = { t: 'station', st: MAP.deco[i] }; }
  }
  if (!best) return toast('주변에 상호작용할 것이 없어요');
  if (best.t === 'npc') openNpc(best.n);
  else if (best.t === 'chest') socket.emit('openChest', { i: best.i });
  else if (best.t === 'sign') { $('#signText').textContent = best.text; openWin('signWin'); }
  else if (best.t === 'storage') socket.emit('storage', { i: best.i, act: 'open' });
  else if (best.t === 'stall') socket.emit('stall', { i: best.i, act: 'view' });
  else if (best.t === 'bed') socket.emit('bed', { i: best.i });
  else if (best.t === 'board') { if (best.mt && best.mt.project) openBoard(best.mt.project); else toast('연결된 프로젝트가 없어요'); }
  else if (best.t === 'monument') openChron();
  else if (best.t === 'station') openCraftAt(best.st);
  else if (best.t === 'claim') openClaim(best.mt && best.mt.claim);
  else if (best.t === 'rubble') { if (confirm('부서진 시설을 고칠까요? (나무 2, 돌 1)')) socket.emit('repair', { i: best.i }); }
}

// 모바일 조이스틱
const joy = { on: false, x: 0, y: 0 };
(() => { const el = $('#joy'), knob = el.querySelector('i'); const mv = t => { const r = el.getBoundingClientRect(); let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2); const l = Math.hypot(dx, dy); if (l > 40) { dx = dx / l * 40; dy = dy / l * 40; } joy.x = dx / 40; joy.y = dy / 40; knob.style.transform = `translate(${dx}px,${dy}px)`; };
  el.addEventListener('touchstart', e => { joy.on = true; mv(e.touches[0]); e.preventDefault(); }, { passive: false });
  el.addEventListener('touchmove', e => { mv(e.touches[0]); e.preventDefault(); }, { passive: false });
  el.addEventListener('touchend', () => { joy.on = false; joy.x = joy.y = 0; knob.style.transform = ''; });
  $('#mAtk').addEventListener('touchstart', e => { e.preventDefault(); attack(); }, { passive: false }); $('#mE').onclick = interact; })();

// ---------------- 창 ----------------
function openWin(id) { $('#' + id).classList.add('show'); }
function toggleWin(id, render) { const w = $('#' + id); w.classList.toggle('show'); if (w.classList.contains('show') && render) render(); if (id === 'dlgWin' && !w.classList.contains('show')) shopNpc = null; }
G.openWin = openWin;
document.addEventListener('click', e => { const c = e.target.closest('[data-close]'); if (c) { $('#' + c.dataset.close).classList.remove('show'); if (c.dataset.close === 'dlgWin') shopNpc = null; } });
$('#bInv').onclick = () => toggleWin('invWin', renderInv); $('#bQuest').onclick = () => toggleWin('questWin', renderQuests);
$('#bMap').onclick = () => { miniMode = (miniMode + 1) % 3; $('#mini').classList.toggle('hidden', miniMode === 0); };
$('#bHelp').onclick = () => toggleWin('helpWin'); $('#bSkill').onclick = () => toggleWin('skillWin', renderSkills); $('#bBuild').onclick = () => toggleBuild(); $('#bCraft').onclick = () => toggleWin('craftWin', renderCraft); $('#bChron').onclick = () => openChron();

// ---------------- HUD ----------------
function updateHUD() {
  if (!me) return; $('#hName').textContent = (me.admin ? '👑 ' : '') + me.name; $('#hLv').textContent = me.lv;
  $('#hpI').style.width = clamp(me.hp / me.st.mhp * 100, 0, 100) + '%'; $('#hpT').textContent = `${Math.max(0, me.hp)} / ${me.st.mhp}`;
  $('#expI').style.width = clamp(me.exp / me.need * 100, 0, 100) + '%'; $('#expT').textContent = `EXP ${me.exp} / ${me.need}`;
  $('#hGold').textContent = me.gold.toLocaleString();
  const b = []; const now = Date.now(); if (me.buffs.atk > now) b.push('💪공격↑'); if (me.buffs.spd > now) b.push('💨속도↑'); if (me.god) b.push('😇무적·벽통과'); $('#buffs').textContent = b.join(' ');
  renderHotbar();
}
function hotbarItems() { const out = []; const seen = {}; (me ? me.inv : []).forEach((e, slot) => { const it = defs.items[e.id]; if (it && it.type === 'consumable' && !seen[e.id] && out.length < 5) { seen[e.id] = 1; out.push({ slot, e, it, total: me.inv.filter(x => x.id === e.id).reduce((a, x) => a + x.n, 0) }); } }); return out; }
let hotKey = '';
function renderHotbar() {
  const h = hotbarItems(); const k = JSON.stringify(h.map(x => [x.e.id, x.total])); if (k === hotKey) return; hotKey = k;
  const el = $('#hotbar'); el.innerHTML = '';
  for (let i = 0; i < 5; i++) { const s = document.createElement('div'); s.className = 'slot'; s.innerHTML = `<span class="k">${i + 1}</span>`; const x = h[i]; if (x) { s.appendChild(itemIcon(x.e.id)); s.insertAdjacentHTML('beforeend', `<span class="n">${x.total}</span>`); s.onclick = () => socket.emit('useItem', { slot: x.slot }); tipOn(s, x.e.id); } el.appendChild(s); }
}
const RAR = { common: '일반', uncommon: '고급', rare: '희귀', epic: '영웅', legendary: '전설' };
const TYPE = { weapon: '무기', armor: '갑옷', helmet: '투구', boots: '신발', accessory: '장신구', consumable: '소모품', material: '재료' };
const EFF = { heal: '체력 회복', buff_atk: '공격력 버프', buff_spd: '속도 버프', buff_def: '방어력 버프', home: '마을 귀환', exp: '경험치 획득', full: '완전 회복', teleport: '순간이동', summon: '몬스터 소환', box: '랜덤 상자', gold: '골드', skin: '외형 획득', food: '음식', learn: '레시피 습득', fish: '낚시 (닳지 않음)', mastery: '숙련도', cleanse: '음식 효과 지우기', karma: '선행 점수' };
function itemTip(id) {
  const it = defs.items[id]; if (!it) return '알 수 없는 아이템';
  const L = [`<b class="c-${it.rarity}">${esc(it.name)}</b> <span class="small">${RAR[it.rarity] || ''} ${TYPE[it.type] || ''}</span>`];
  if (+it.atk) L.push(`⚔️ 공격 ${it.atk > 0 ? '+' : ''}${it.atk}`); if (+it.def) L.push(`🛡️ 방어 ${it.def > 0 ? '+' : ''}${it.def}`); if (+it.hp) L.push(`❤️ 최대체력 +${it.hp}`); if (+it.spd) L.push(`👟 속도 +${it.spd}`);
  if (+it.ranged) L.push('🏹 원거리 공격'); if (+it.cd) L.push(`⏱️ 공격 간격 ${it.cd}ms`);
  if (it.type === 'consumable') { L.push(`✨ ${EFF[it.effect || 'heal'] || ''}${+it.heal && it.effect !== 'teleport' ? ' ' + it.heal : ''}`); if (it.effect === 'food') { const f = []; if (+it.fAtk) f.push(`공격 +${it.fAtk}`); if (+it.fDef) f.push(`방어 +${it.fDef}`); if (+it.fSpd) f.push(`속도 +${it.fSpd}`); if (+it.fMhp) f.push(`최대체력 +${it.fMhp}`); if (+it.regen) f.push(`초당 체력 +${it.regen}`); L.push(`🍽️ ${f.join(' · ') || '배부름'} <span class="small">(${Math.round(+it.fDur || 60)}초)</span>`); } if (it.effect === 'learn' && it.learn) L.push('<span class="small">📗 ' + it.learn.map(r => esc(((defs.items[((defs.recipes || {})[r] || {}).out] || {}).name) || '?')).join(', ') + (it.learn.every(r => (me.known || []).includes(r)) ? ' (이미 앎)' : '') + '</span>'); if (it.effect === 'box' && it.box) L.push('<span class="small">' + it.box.map(b => `${esc((defs.items[b.id] || {}).name || '?')} ${Math.round(b.chance * 100)}%`).join(' · ') + '</span>'); }
  if (it.desc) L.push(`<i style="color:#cbb8ff">${esc(it.desc)}</i>`); L.push(`<span class="small">가격 ${it.price}G · 판매 ${Math.floor(it.price / 2)}G</span>`);
  return L.join('<br>');
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
G.esc = esc;
function tipOn(el, id, extra = '') { el.onmouseenter = e => { const t = $('#tip'); t.innerHTML = itemTip(id) + extra; t.style.display = 'block'; }; el.onmousemove = e => { const t = $('#tip'); t.style.left = Math.min(innerWidth - 250, e.clientX + 14) + 'px'; t.style.top = Math.min(innerHeight - t.offsetHeight - 8, e.clientY + 14) + 'px'; }; el.onmouseleave = () => $('#tip').style.display = 'none'; }

// ---------------- 가방 ----------------
function renderInv() {
  if (!me) return; $('#tip').style.display = 'none';
  const eq = $('#eqSlots'); eq.innerHTML = '';
  for (const [slot, nm] of [['weapon', '무기'], ['armor', '갑옷'], ['helmet', '투구'], ['boots', '신발'], ['accessory', '장신구']]) {
    const s = document.createElement('div'); s.className = 'slot'; s.innerHTML = `<span class="k">${nm}</span>`; const id = me.eq[slot];
    if (id && defs.items[id]) { s.appendChild(itemIcon(id)); s.classList.add('r-' + defs.items[id].rarity); s.onclick = () => socket.emit('unequip', { slot }); tipOn(s, id, '<br><span class="small">클릭: 해제</span>'); }
    eq.appendChild(s);
  }
  const g = $('#invGrid'); g.innerHTML = '';
  for (let i = 0; i < 30; i++) {
    const s = document.createElement('div'); s.className = 'slot'; const e = me.inv[i];
    if (e) { const it = defs.items[e.id]; s.appendChild(itemIcon(e.id)); if (e.n > 1) s.insertAdjacentHTML('beforeend', `<span class="n">${e.n}</span>`); if (it) s.classList.add('r-' + it.rarity);
      s.onclick = () => { if (shopNpc) socket.emit('sell', { npc: shopNpc.id, slot: i }); else socket.emit('useItem', { slot: i }); };
      s.oncontextmenu = ev => { ev.preventDefault(); if (confirm(`${it ? it.name : '아이템'}을(를) 버릴까요?`)) socket.emit('dropItem', { slot: i }); };
      tipOn(s, e.id, shopNpc ? '<br><span class="small" style="color:#ffd45a">클릭: 판매</span>' : ''); }
    g.appendChild(s);
  }
  const st = me.st; $('#stats').innerHTML = `레벨 <b>${me.lv}</b><br>공격력 <b>${st.atk}</b><br>방어력 <b>${st.def}</b><br>최대체력 <b>${st.mhp}</b><br>이동속도 <b>${st.spd.toFixed(1)}</b><br>공격방식 <b>${st.ranged ? '원거리' : '근접'}</b><br>골드 <b>${me.gold.toLocaleString()}</b><br><br><span class="small">👕 캐릭터(옷장)</span><br><select id="skinSel" style="width:120px"></select>`;
  const ss = $('#skinSel'); ss.innerHTML = '<option value="">기본 캐릭터</option>' + Object.values(defs.skins).filter(k => k.public || me.admin || k.id === me.skin).map(k => `<option value="${k.id}"${k.id === me.skin ? ' selected' : ''}>${esc(k.name)}</option>`).join(''); ss.onchange = () => socket.emit('setSkin', { id: ss.value });
}

// ---------------- 퀘스트 ----------------
// ---------------- 퀘스트 ----------------
const QCAT = { main: ['⭐', '메인', '#ffd45a'], side: ['📜', '서브', '#9fe2ff'], daily: ['🔁', '일일', '#7ee787'], event: ['🎉', '이벤트', '#ff9ad8'], hunt: ['⚔️', '토벌', '#ff8a6a'], craft: ['🔨', '제작', '#d8b07a'] };
function qObjText(o) { const it = defs.items[o.item], m = defs.monDefs[o.mon], n = defs.npcs[o.npc], z = (defs.zones || {})[o.zone], iz = (defs.zones || {})[o.inZone]; const nm = x => x ? x.name : '?'; const any = (x, a) => x ? x.name : a;
  let t = { kill: `${o.boss ? '보스 ' : ''}${any(m, o.boss ? '아무 보스' : '아무 몬스터')} 처치`, item: `${nm(it)} ${o.take ? '가져다주기' : '모으기'}`, talk: `${nm(n)}와(과) 대화`, visit: o.label || `(${o.x}, ${o.y}) 근처 가 보기`, zone: `[${nm(z)}] 가 보기`, level: `레벨 ${o.lv} 달성`,
    harvest: `${o.obj ? ((BO[o.obj] || (defs.objDefs || {})[o.obj] || {}).n || o.obj) : '아무거나'} 채집`, craft: `${any(it, (o.cat ? catLabel(o.cat) + ' ' : '') + '아무거나')} 만들기`, fish: `${any(it, '물고기')} 낚기`, build: `${any(it, '블록')} 설치`, use: `${any(it, '아이템')} 사용`, buy: `${any(it, '물건')} 사기`, sell: `${any(it, '물건')} 팔기`,
    gold: `${o.n}G 모으기`, spend: `${o.n}G 내기 (완료 때 차감)`, pvp: `결투 승리`, equip: `${nm(it)} 장착`, skill: `${o.skill ? '스킬 ' + nm((defs.skills || {})[o.skill]) : '스킬'} 사용`, karma: `선행 점수 ${o.n}`, deliver: `${nm(it)} ${o.n}개를 ${nm(n)}에게 전달`, quest: `[${(qById(o.quest) || {}).title || '?'}] 완료`, mastery: `${catLabel(o.cat)} 숙련도 ${o.n}`, die: `쓰러지기` }[o.type] || '?';
  if (o.label && o.type !== 'visit') t = o.label; const ex = []; if (iz) ex.push(`${iz.name}에서`); if (o.night) ex.push('밤에'); if (o.inv) ex.push('침공 중'); return (ex.length ? `(${ex.join('·')}) ` : '') + t; }
function catLabel(c) { const x = (G.craftCats ? G.craftCats() : []).find(z => z.id === c); return x ? x.name : c === 'fish' ? '낚시' : (c || '제작'); }
function qById(id) { for (const n of Object.values(defs.npcs)) for (const q of n.quests || []) if (q.id === id) return q; return null; }
function qStatus(q) { const s = me.qi && me.qi.st[q.id]; if (s) return s; return q.objs.map(o => ({ cur: 0, need: o.type === 'level' ? o.lv : ['talk', 'visit', 'zone', 'deliver', 'equip', 'quest'].includes(o.type) ? 1 : o.n, ok: false })); }
function qLockRaw(q) { return me.qi ? (me.qi.lock[q.id] || '') : ''; }
function qCanAccept(q) { return qLockRaw(q) === ''; }
function qLocked(q) { const l = qLockRaw(q); if (l === 'active' || l === 'done' || l === '') return ''; if (l === 'hidden' || q.hidden) return 'hidden'; if (l.startsWith('cd:')) { const m = +l.slice(3); return m >= 60 ? `${Math.ceil(m / 60)}시간 뒤 다시` : `${m}분 뒤 다시`; } return l; }
function qReward(q) { const R = q.rewards || {}; const r = (R.items || []).map(e => `${(defs.items[e.id] || {}).name || '?'}${e.n > 1 ? ' ×' + e.n : ''}`); if ((R.choice || []).length) r.push('택1: ' + R.choice.map(e => `${(defs.items[e.id] || {}).name || '?'}${e.n > 1 ? '×' + e.n : ''}`).join(' / '));
  if (+R.gold) r.push(R.gold + 'G'); if (+R.exp) r.push('EXP ' + R.exp); if (R.skill && defs.skills[R.skill]) r.push('스킬 ' + defs.skills[R.skill].name); if (R.skin && defs.skins[R.skin]) r.push('외형 ' + defs.skins[R.skin].name); if (+R.karma > 0) r.push('선행 +' + R.karma);
  if ((R.recipes || []).length) r.push('레시피 ' + R.recipes.length + '개'); if (R.title) r.push(`칭호 〈${R.title}〉`); if (R.mcat && +R.mexp) r.push(`${catLabel(R.mcat)} 숙련 +${R.mexp}`); if (R.buff) r.push({ atk: '공격', spd: '속도', def: '방어' }[R.buff] + ' 버프'); if (R.heal) r.push('완전 회복'); if (R.tpx >= 0 && R.tpy >= 0) r.push('특별한 곳으로 이동'); return r.join(', ') || '감사의 마음'; }
function qObjLines(q) { const ss = qStatus(q); return q.objs.map((o, i) => o.hidden && !ss[i].ok ? '▫️ ???' : `${ss[i].ok ? '✅' : '▫️'} ${qObjText(o)}${ss[i].need > 1 ? ` (${ss[i].cur}/${ss[i].need})` : ''}`).join('\n') + (q.global ? '\n🌍 서버 모두의 진행도예요' : '') + (me.qi && me.qi.left[q.id] != null ? `\n⏳ 남은 시간 ${fmtT(me.qi.left[q.id])}` : '') + (q.failDeath ? '\n💀 쓰러지면 실패' : ''); }
function fmtT(s) { s = Math.max(0, s | 0); return s >= 3600 ? `${(s / 3600) | 0}시간 ${((s % 3600) / 60) | 0}분` : `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; }
function npcMark(n) { let mark = ''; for (const nn of Object.values(defs.npcs)) for (const q of nn.quests || []) { const tn = q.turnin || nn.id; if (tn !== n.id) continue; const st = me.quests[q.id]; if (st && !st.done && qStatus(q).every(x => x.ok)) return '❓'; }
  for (const q of n.quests || []) if (!mark && qCanAccept(q)) mark = QCAT[q.cat] && q.cat === 'main' ? '⭐' : '❗'; return mark; }
G.npcMark = npcMark;
let qTab = 'all';
function renderQuests() {
  const el = $('#questList'); el.innerHTML = ''; let any = false;
  const tabs = document.createElement('div'); tabs.className = 'tabs'; for (const [k, nm] of [['all', '전체'], ...Object.entries(QCAT).map(([k, v]) => [k, v[0] + ' ' + v[1]])]) { const b = document.createElement('button'); b.textContent = nm; if (k === qTab) b.className = 'on'; b.onclick = () => { qTab = k; renderQuests(); }; tabs.appendChild(b); } el.appendChild(tabs);
  if ((me.titles || []).length) { const ts = document.createElement('div'); ts.className = 'row small'; ts.innerHTML = `🏅 칭호 <select>${['', ...me.titles].map(t => `<option value="${esc(t)}" ${t === me.title ? 'selected' : ''}>${t ? '〈' + esc(t) + '〉' : '(없음)'}</option>`).join('')}</select>`; ts.querySelector('select').onchange = e => socket.emit('quest', { act: 'title', q: '', title: e.target.value }); el.appendChild(ts); }
  for (const n of Object.values(defs.npcs)) for (const q of n.quests || []) { const st = me.quests[q.id]; if (!st || st.done) continue; if (qTab !== 'all' && (q.cat || 'side') !== qTab) continue; any = true; const ok = qStatus(q).every(x => x.ok); const C = QCAT[q.cat || 'side'] || QCAT.side; const tn = defs.npcs[q.turnin] || n;
    const c = document.createElement('div'); c.className = 'card'; c.style.borderLeft = '3px solid ' + C[2]; c.innerHTML = `<div class="info"><b>${q.icon || C[0]} ${esc(q.title)}</b> <span class="small">— ${esc(n.name)}</span><div class="s" style="white-space:pre-line">${esc(qObjLines(q))}</div><div class="small" style="color:#cbb8ff">보상: ${esc(qReward(q))}</div>${ok ? '<div style="color:#ffd45a">🏆 ' + esc(tn.name) + '에게 보고하자!</div>' : ''}</div>`;
    const ab = document.createElement('button'); ab.textContent = '포기'; ab.className = 'danger'; ab.onclick = () => { if (confirm('포기할까요? (진행도가 사라져요)')) socket.emit('quest', { q: q.id, act: 'abandon' }); }; c.appendChild(ab); el.appendChild(c); }
  if (!any) el.insertAdjacentHTML('beforeend', '<div class="small">진행 중인 퀘스트가 없어요. 머리 위에 ❗(⭐ 메인)가 뜬 NPC를 찾아보세요.</div>');
  const doneL = []; for (const n of Object.values(defs.npcs)) for (const q of n.quests || []) { const st = me.quests[q.id]; if (st && st.done) doneL.push(`✅ ${esc(q.title)}${q.repeat ? ' 🔁' : ''} <span class="small">(${esc(n.name)}${st.times > 1 ? ' · ' + st.times + '회' : ''})</span>`); }
  if (doneL.length) el.insertAdjacentHTML('beforeend', `<details style="margin-top:8px"><summary class="small" style="cursor:pointer">완료한 퀘스트 ${doneL.length}개</summary><div class="small" style="line-height:1.8">${doneL.join('<br>')}</div></details>`);
}

// ---------------- NPC 대화 / 상점 ----------------
let dlgLine = 0, dlgNpc = null, shopMode = 'buy', typeT = null, dlgMode = 'main';
function openNpc(n) {
  dlgNpc = n; dlgLine = 0; shopNpc = null; $('#shopList').innerHTML = ''; $('#dlgName').textContent = n.name; socket.emit('talk', { npc: n.id });
  const cvp = $('#dlgPic'); const im = ART.src(n.img, 'npc', 0, 0); const SZ = 144; cvp.width = SZ; cvp.height = SZ; const pc = cvp.getContext('2d'); pc.clearRect(0, 0, SZ, SZ); if (im) { const iw = im.width || im.naturalWidth || 1, ih = im.height || im.naturalHeight || 1; let s = Math.min(SZ / iw, SZ / ih); const small = Math.max(iw, ih) <= 64; if (small) s = Math.max(1, Math.floor(s)); pc.imageSmoothingEnabled = !small; pc.imageSmoothingQuality = 'high'; const dw = Math.round(iw * s), dh = Math.round(ih * s); pc.drawImage(im, Math.round((SZ - dw) / 2), Math.round((SZ - dh) / 2), dw, dh); }
  showLine(); openWin('dlgWin');
}
function typeText(t) { const el = $('#dlgText'); clearInterval(typeT); let i = 0; el.textContent = ''; typeT = setInterval(() => { i += 2; el.textContent = t.slice(0, i); if (i >= t.length) clearInterval(typeT); }, 18); }
function showLine(keepText) {
  const n = dlgNpc; const lines = n.lines && n.lines.length ? n.lines : ['…']; if (!keepText) typeText(lines[dlgLine % lines.length]); dlgMode = 'main';
  const b = $('#dlgBtns'); b.innerHTML = ''; $('#shopList').innerHTML = shopNpc ? $('#shopList').innerHTML : '';
  const btn = (t, f, cls) => { const x = document.createElement('button'); x.textContent = t; x.onclick = f; if (cls) x.className = cls; b.appendChild(x); return x; };
  if (lines.length > 1) btn('💬 다음 대화', () => { dlgLine++; showLine(); });
  if (n.shop && n.shop.length) { btn('🛒 구매', () => { shopNpc = n; shopMode = 'buy'; renderShop(); }); btn('💰 판매', () => { shopNpc = n; shopMode = 'sell'; renderShop(); }); }
  const finish = (q) => { const R = q.rewards || {}; const go = ch => { socket.emit('quest', { q: q.id, act: 'complete', choice: ch }); typeText((q.doneText || '고마워!') + `\n\n보상: ${qReward(q)}`); setTimeout(() => showLine(true), 300); };
    if ((R.choice || []).length) { b.innerHTML = ''; dlgMode = 'prompt'; typeText('보상을 하나 골라 줘.'); R.choice.forEach((e, i) => { const it = defs.items[e.id] || {}; btn(`🎁 ${it.name || '?'}${e.n > 1 ? ' ×' + e.n : ''}`, () => go(i), 'on'); }); btn('↩️ 돌아가기', () => showLine()); } else go(-1); };
  // 이 NPC에게 보고하는 다른 NPC의 퀘스트
  for (const nn of Object.values(defs.npcs)) if (nn.id !== n.id) for (const q of nn.quests || []) { if (q.turnin !== n.id) continue; const st = me.quests[q.id]; if (st && !st.done && qStatus(q).every(x => x.ok)) btn(`🏆 ${q.title} 보고하기`, () => finish(q), 'on'); }
  for (const q of n.quests || []) {
    const st = me.quests[q.id]; const lock = qLocked(q); const C = QCAT[q.cat || 'side'] || QCAT.side; const ic = q.icon || C[0];
    if (st && !st.done) { const ok = qStatus(q).every(x => x.ok); const tn = defs.npcs[q.turnin];
      if (ok && (!tn || tn.id === n.id)) btn(`🏆 ${q.title} 완료하기`, () => finish(q), 'on');
      else btn(`${ic} ${q.title} (진행 중)`, () => typeText(`${q.prog || q.text || ''}\n\n${qObjLines(q)}${tn && tn.id !== n.id ? `\n\n📍 ${tn.name}에게 보고` : ''}`)); }
    else if (qCanAccept(q)) btn(`${q.cat === 'main' ? '⭐' : '❗'} ${q.title}${st && st.done ? ' (반복)' : ''}`, () => { const R = q.req || {}; typeText(`${q.text || '부탁이 있어.'}\n\n[목표]\n${qObjLines(q)}\n\n[보상] ${qReward(q)}${q.timeLimit ? `\n⏳ 제한 시간 ${fmtT(q.timeLimit)}` : ''}${R.fee ? `\n💰 수락 비용 ${R.fee}G` : ''}${q.turnin && defs.npcs[q.turnin] ? `\n📍 ${defs.npcs[q.turnin].name}에게 보고` : ''}`); b.innerHTML = ''; dlgMode = 'prompt'; btn('✅ 수락하기', () => { socket.emit('quest', { q: q.id, act: 'accept' }); setTimeout(() => showLine(true), 250); }, 'on'); btn('↩️ 돌아가기', () => showLine()); });
    else if (lock && lock !== 'hidden') btn(`🔒 ${q.title} (${lock})`, () => typeText(`아직 이르네. (${lock})`));
  }
  btn('👋 닫기', () => { $('#dlgWin').classList.remove('show'); shopNpc = null; });
}
function showLineBtns() { if (dlgNpc) showLine(true); }
function priceBuy(it) { const s0 = (defs.market || {})[it.id] || 0; return Math.max(1, Math.round((+it.price || 0) * clamp(1 - s0 * 0.015, 0.5, 2.5) * (defs.looted ? 1.5 : 1))); }
function priceSell(it) { const s0 = (defs.market || {})[it.id] || 0; return Math.max(0, Math.floor((+it.price || 0) / 2 * clamp(1 - s0 * 0.02, 0.2, 1.5))); }
const trend = (v, base) => v > base * 1.05 ? ' <span style="color:#ff7a7a">▲</span>' : v < base * 0.95 ? ' <span style="color:#7ae0ff">▼</span>' : '';
function renderShop() {
  const el = $('#shopList'); el.innerHTML = ''; const n = shopNpc; if (!n) return;
  if (shopMode === 'buy') for (const id of n.shop) { const it = defs.items[id]; if (!it) continue; const r = document.createElement('div'); r.className = 'shopRow'; r.appendChild(itemIcon(id)); const pb = priceBuy(it); r.insertAdjacentHTML('beforeend', `<span class="nm c-${it.rarity}">${esc(it.name)}</span><span>💰${pb}${trend(pb, it.price)}</span>`); const b = document.createElement('button'); b.textContent = '구매'; b.onclick = () => socket.emit('buy', { npc: n.id, item: id }); r.appendChild(b); tipOn(r, id); el.appendChild(r); }
  else { if (!me.inv.length) el.innerHTML = '<div class="small">팔 물건이 없어요</div>'; me.inv.forEach((e, i) => { const it = defs.items[e.id]; const r = document.createElement('div'); r.className = 'shopRow'; r.appendChild(itemIcon(e.id)); r.insertAdjacentHTML('beforeend', `<span class="nm">${it ? esc(it.name) : '?'} ${e.n > 1 ? 'x' + e.n : ''}</span><span>💰${it ? priceSell(it) : 0}${it ? trend(priceSell(it), Math.floor(it.price / 2)) : ''}</span>`); const b = document.createElement('button'); b.textContent = '판매'; b.onclick = () => socket.emit('sell', { npc: n.id, slot: i }); r.appendChild(b); el.appendChild(r); }); }
}

// ---------------- 미니맵 ----------------
let miniBase = null, miniData = null; const avgCol = {};
function colorOf(id, isObj) {
  const k = (isObj ? 'o:' : 't:') + id; if (avgCol[k]) return avgCol[k];
  let im = isObj ? (BO[id] ? ART.obj(id, 0) : (defs.objDefs[id] ? ART.src(defs.objDefs[id].img) : null)) : (BT[id] ? ART.tile(id, 0, 0) : (defs.tileDefs[id] ? ART.src(defs.tileDefs[id].img) : null));
  if (!im) return [120, 120, 120];
  const [c, x] = ART.cv(4, 4); x.imageSmoothingEnabled = true; x.drawImage(im, 0, isObj ? Math.max(0, (im.height || 16) - (im.width || 16)) : 0, im.width || 16, im.width || 16, 0, 0, 4, 4); const d = x.getImageData(0, 0, 4, 4).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < 64; i += 4) if (d[i + 3] > 100) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  const v = n ? [r / n, g / n, b / n] : null; if (!v) return isObj ? null : [0, 0, 0]; avgCol[k] = v; return v;
}
let tintCv = null; const objShake = new Map(); G.objShake = objShake;
function buildTint() { const [c, x] = ART.cv(MAP.W, MAP.H); const d = x.createImageData(MAP.W, MAP.H); const n = (X, Y, sc, s) => { const xi = Math.floor(X / sc), yi = Math.floor(Y / sc), fx = X / sc - xi, fy = Y / sc - yi; const h = (a, b) => ART.hashi(a, b, s); const sm = t => t * t * (3 - 2 * t); const a = h(xi, yi), b = h(xi + 1, yi), cc = h(xi, yi + 1), dd = h(xi + 1, yi + 1); return a + (b - a) * sm(fx) + (cc - a) * sm(fy) + (a - b - cc + dd) * sm(fx) * sm(fy); };
  for (let y = 0; y < MAP.H; y++) for (let X = 0; X < MAP.W; X++) { const v = n(X, y, 7, 1) * 0.65 + n(X, y, 3, 2) * 0.35; const g = 128 + (v - 0.5) * 110; const i = (y * MAP.W + X) * 4; d.data[i] = g; d.data[i + 1] = g + (v - 0.5) * 20; d.data[i + 2] = g - (v - 0.5) * 20; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); tintCv = c; }
function buildMini() { if (!MAP) return; buildTint(); for (const k in avgCol) if (!k.startsWith('t:') || !BT[k.slice(2)]) delete avgCol[k]; const [c, x] = ART.cv(MAP.W, MAP.H); miniBase = c; miniData = x.createImageData(MAP.W, MAP.H); for (let i = 0; i < MAP.W * MAP.H; i++) miniPix(i, true); x.putImageData(miniData, 0, 0); }
function miniPix(i, bulk) {
  if (!miniData) return; let c = colorOf(MAP.ground[i]); const o = MAP.deco[i]; if (o) { const oc = colorOf(o, true); if (oc) c = [c[0] * 0.4 + oc[0] * 0.6, c[1] * 0.4 + oc[1] * 0.6, c[2] * 0.4 + oc[2] * 0.6]; }
  const d = miniData.data; d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
  if (!bulk) { miniBase.getContext('2d').putImageData(miniData, 0, 0); }
}
G.buildMini = buildMini;
function drawMini() {
  if (!MAP || !miniBase || miniMode === 0) return; const mc = $('#mini'); const big = miniMode === 2; const cw = big ? Math.min(innerWidth - 40, MAP.W * 4) : 180; const ch = Math.round(cw * MAP.H / MAP.W);
  if (mc.width !== cw * D) { mc.width = cw * D; mc.height = ch * D; mc.style.width = cw + 'px'; mc.style.height = ch + 'px'; }
  mc.style.left = big ? '50%' : ''; mc.style.right = big ? 'auto' : '10px'; mc.style.transform = big ? 'translateX(-50%)' : ''; mc.style.top = big ? '60px' : '50px';
  const x = mc.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(miniBase, 0, 0, mc.width, mc.height); const s = mc.width / MAP.W;
  for (const z of Object.values(defs.zones)) { x.strokeStyle = z.color + '99'; x.lineWidth = D; x.strokeRect(z.x * s, z.y * s, z.w * s, z.h * s); }
  for (const n of Object.values(defs.npcs)) { x.fillStyle = '#5ad1ff'; x.fillRect(n.x * s - D, n.y * s - D, 3 * D, 3 * D); }
  for (const m of mons.values()) { const d = defs.monDefs[m.d]; if (d && +d.boss) { x.fillStyle = '#ff3a5a'; x.fillRect(m.x * s - 2 * D, m.y * s - 2 * D, 4 * D, 4 * D); } }
  for (const p of players.values()) { x.fillStyle = '#ffffff'; x.fillRect(p.x * s - D, p.y * s - D, 3 * D, 3 * D); }
  x.fillStyle = '#ffd45a'; x.fillRect(pos.x * s - 2 * D, pos.y * s - 2 * D, 4 * D, 4 * D);
  const vw = cvs.width / TS, vh = cvs.height / TS; x.strokeStyle = '#ffffff88'; x.strokeRect((cam.x - vw / 2) * s, (cam.y - vh / 2) * s, vw * s, vh * s);
}
$('#mini').addEventListener('mousedown', e => { if (!me || !me.admin) return; const r = e.currentTarget.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * MAP.W, y = (e.clientY - r.top) / r.height * MAP.H; socket.emit('adm', { op: 'tp', x, y }); });

// ---------------- 업데이트 ----------------
let lastSend = 0, lastSent = '';
function update(dt, now) {
  if (!me) return;
  let vx = 0, vy = 0;
  if (!typing()) { if (keys.KeyA || keys.ArrowLeft) vx--; if (keys.KeyD || keys.ArrowRight) vx++; if (keys.KeyW || keys.ArrowUp) vy--; if (keys.KeyS || keys.ArrowDown) vy++; }
  if (joy.on) { vx = joy.x; vy = joy.y; }
  const l = Math.hypot(vx, vy); pos.moving = l > 0.1;
  if (pos.moving) {
    vx /= Math.max(1, l); vy /= Math.max(1, l);
    const td = tDef(MAP.ground[Math.floor(pos.y) * MAP.W + Math.floor(pos.x)]); let sp = me.st.spd * (+td.slow ? 0.55 : 1) * (MAP.ground[Math.floor(pos.y) * MAP.W + Math.floor(pos.x)] === 'ice' ? 1.25 : 1);
    const nx = pos.x + vx * sp * dt, ny = pos.y + vy * sp * dt;
    if (me.god) { pos.x = clamp(nx, 0.3, MAP.W - 0.3); pos.y = clamp(ny, 0.3, MAP.H - 0.3); }
    else { if (!blocked(nx, pos.y)) pos.x = nx; if (!blocked(pos.x, ny)) pos.y = ny; }
    if (!mouseSeen && now - (swing ? swing.t : 0) > 250) { if (Math.abs(vx) > Math.abs(vy)) pos.dir = vx < 0 ? 1 : 2; else pos.dir = vy < 0 ? 3 : 0; }
  }
  // 시선: 마우스 커서 쪽 4방향 (마우스를 쓰는 동안)
  if (mouseSeen && now - (swing ? swing.t : 0) > 120) { const w = screenToWorld(mouse.x, mouse.y); const ax = w.x - pos.x, ay = w.y - (pos.y - 0.45); if (Math.hypot(ax, ay) > 0.2) pos.dir = Math.abs(ax) > Math.abs(ay) ? (ax < 0 ? 1 : 2) : (ay < 0 ? 3 : 0); }
  if (now - lastSend > 66) { const k = pos.x.toFixed(2) + pos.y.toFixed(2) + pos.dir + pos.moving; if (k !== lastSent) { socket.emit('move', { x: pos.x, y: pos.y, dir: pos.dir, mv: pos.moving ? 1 : 0 }); lastSent = k; } lastSend = now; }
  const k = Math.min(1, dt * 12);
  for (const p of players.values()) { p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; }
  for (const m of mons.values()) { if (Math.hypot(m.tx - m.x, m.ty - m.y) > 4) { m.x = m.tx; m.y = m.ty; } m.x += (m.tx - m.x) * k; m.y += (m.ty - m.y) * k; }
  cam.x += (pos.x - cam.x) * Math.min(1, dt * 10); cam.y += (pos.y - 0.3 - cam.y) * Math.min(1, dt * 10);
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g != null ? p.g : 9) * dt; if (p.floor && p.y > p.floor) { p.y = p.floor; p.vy *= -0.35; p.vx *= 0.6; } if (p.puff) p.sz += dt * 3; if (p.life <= 0) parts.splice(i, 1); }
  for (let i = fxs.length - 1; i >= 0; i--) if (now - fxs[i].t0 > 1100) fxs.splice(i, 1);
  shake = Math.max(0, shake - dt * 30);
}

// ---------------- 그리기 ----------------
const WATERY = { water: 1, deep: 1, bridge: 1 };
function darkness() { const s = defs.settings.time; if (s === 'day') return 0; if (s === 'night') return 0.74; if (s === 'dusk') return 0.38; const t = wt; if (t < 0.5) return 0; if (t < 0.62) return (t - 0.5) / 0.12 * 0.74; if (t < 0.95) return 0.74; return (1 - t) / 0.05 * 0.74; }
G.darkness = darkness;
const lightCv = document.createElement('canvas'), lctx = lightCv.getContext('2d');
const weather = [];
function drawSprite(im, wx, wy, wPx, opts = {}) {
  // wx,wy: 발 위치(월드). wPx: 그릴 너비(px)
  if (!im) return; const iw = im.width || im.naturalWidth, ih = im.height || im.naturalHeight; const h = wPx * ih / iw;
  const sx = Math.round((wx - cam.x) * TS + cvs.width / 2 - wPx / 2), sy = Math.round((wy - cam.y) * TS + cvs.height / 2 - h);
  const sq = opts.sq || 0;
  ctx.save(); if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
  if (opts.flip || sq) { ctx.translate(sx + wPx / 2, sy + h); ctx.scale(opts.flip ? -1 : 1, 1); ctx.scale(1 + sq, 1 - sq); ctx.drawImage(opts.white ? silhouette(im) : im, -wPx / 2, -h, wPx, h); }
  else ctx.drawImage(opts.white ? silhouette(im) : im, sx, sy, wPx, h);
  ctx.restore(); return { sx, sy, h };
}
function shadow(wx, wy, r) { const sx = (wx - cam.x) * TS + cvs.width / 2, sy = (wy - cam.y) * TS + cvs.height / 2; ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(sx, sy, r * TS, r * TS * 0.4, 0, 0, Math.PI * 2); ctx.fill(); }
function label(text, sx, sy, col = '#fff', size = 9) { ctx.font = `${size * D}px Galmuri11, sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 3 * D; ctx.strokeStyle = '#000'; ctx.strokeText(text, sx, sy); ctx.fillStyle = col; ctx.fillText(text, sx, sy); }
function hpBar(sx, sy, w, r, col = '#ff4a5a') { ctx.fillStyle = '#000a'; ctx.fillRect(sx - w / 2 - D, sy - D, w + 2 * D, 5 * D); ctx.fillStyle = col; ctx.fillRect(sx - w / 2, sy, w * clamp(r, 0, 1), 3 * D); }
const W2S = (x, y) => [(x - cam.x) * TS + cvs.width / 2, (y - cam.y) * TS + cvs.height / 2];
G.W2S = W2S;

function render(now) {
  const W = cvs.width, H = cvs.height; ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0a0812'; ctx.fillRect(0, 0, W, H);
  if (!MAP) return;
  ctx.save(); if (shake > 0) ctx.translate(Math.round((Math.random() - 0.5) * shake * D), Math.round((Math.random() - 0.5) * shake * D));
  const f4 = Math.floor(now / 250), f2 = Math.floor(now / 500);
  const x0 = Math.floor(cam.x - W / 2 / TS) - 1, x1 = Math.ceil(cam.x + W / 2 / TS) + 1, y0 = Math.floor(cam.y - H / 2 / TS) - 1, y1 = Math.ceil(cam.y + H / 2 / TS) + 3;
  const ox = Math.round(cvs.width / 2 - cam.x * TS), oy = Math.round(cvs.height / 2 - cam.y * TS);
  const lights = [];
  // 지형
  for (let ty = Math.max(0, y0); ty <= Math.min(MAP.H - 1, y1); ty++) for (let tx = Math.max(0, x0); tx <= Math.min(MAP.W - 1, x1); tx++) {
    const i = ty * MAP.W + tx, id = MAP.ground[i]; let im; const tov = (defs.tileOver || {})[id]; const tCustom = tov && (tov.img || (tov.anims && tov.anims.idle));
    if (BT[id] && !tCustom) im = ART.tile(id, ART.SUPERT[id] ? (tx & 7) + (ty & 7) * 8 : ART.CELLT[id] ? (tx & 3) + (ty & 3) * 4 : (ART.hashi(tx, ty, 7) * 8) | 0, id === 'swamp' || id === 'void' ? f2 : f4);
    else { const d = BT[id] ? tov : defs.tileDefs[id]; im = d ? (d.anims && d.anims.idle ? animSrc(d.anims.idle, now + (tx * 37 + ty * 91) % 400) : ART.src(d.img)) : null; if (d && +d.light) lights.push([tx + 0.5, ty + 0.5, 2, '#ffd27a']); }
    const sx = ox + tx * TS, sy = oy + ty * TS;
    if (im) ctx.drawImage(im, sx, sy, TS, TS); else { ctx.fillStyle = '#555'; ctx.fillRect(sx, sy, TS, TS); }
    // 지형 경계 블렌딩: 더 높은 지형이 자연스럽게 번져 들어옴
    const p0 = tCustom ? undefined : ART.PRI[id];
    if (p0 !== undefined) { const nb = []; let any = false; for (let d = 0; d < 8; d++) { const [dx, dy] = ART.DIRS[d]; const xx = tx + dx, yy = ty + dy; const t = (xx < 0 || yy < 0 || xx >= MAP.W || yy >= MAP.H) ? id : MAP.ground[yy * MAP.W + xx]; nb.push(t); if (ART.PRI[t] > p0) any = true; }
      if (any) { const seen = []; for (const t of nb) if (ART.PRI[t] > p0 && !seen.includes(t) && !((defs.tileOver || {})[t] || {}).img) seen.push(t); seen.sort((a, b) => ART.PRI[a] - ART.PRI[b]);
        for (const X of seen) { let m = 0; for (let d = 0; d < 4; d++) if (nb[d] === X) m |= 1 << d; const cn = [[4, 0, 1], [5, 1, 2], [6, 2, 3], [7, 3, 0]]; for (const [c, a, b] of cn) if (nb[c] === X && nb[a] !== X && nb[b] !== X) m |= 1 << c;
          if (m) ctx.drawImage(ART.edge(X, m, f4, id === 'water' || id === 'deep'), sx, sy, TS, TS); } } }
    if (id === 'lava' && (tx + ty) % 2 === 0) lights.push([tx + 0.5, ty + 0.5, 1.6, '#ff7a2a']);
  }
  // 건물 입체감: 지붕 용마루·처마, 벽 위 그림자, 건물이 땅에 드리우는 그림자
  { const BLD = { roof: 1, brick: 2, wall: 2 }; const gid = (x, y) => (x < 0 || y < 0 || x >= MAP.W || y >= MAP.H) ? '' : MAP.ground[y * MAP.W + x]; const e = Math.max(1, Math.round(TS / 32));
    for (let ty = Math.max(0, y0); ty <= Math.min(MAP.H - 1, y1); ty++) for (let tx = Math.max(0, x0); tx <= Math.min(MAP.W - 1, x1); tx++) {
      const id = MAP.ground[ty * MAP.W + tx], t = BLD[id], sx = ox + tx * TS, sy = oy + ty * TS;
      if (id === 'roof') { if (gid(tx, ty - 1) !== 'roof') { ctx.fillStyle = 'rgba(255,235,205,0.38)'; ctx.fillRect(sx, sy, TS, e * 2); ctx.fillStyle = 'rgba(255,235,205,0.15)'; ctx.fillRect(sx, sy + e * 2, TS, e * 2); }
        if (gid(tx, ty + 1) !== 'roof') { ctx.fillStyle = 'rgba(45,10,12,0.55)'; ctx.fillRect(sx, sy + TS - e * 3, TS, e * 3); ctx.fillStyle = 'rgba(255,200,170,0.25)'; ctx.fillRect(sx, sy + TS - e * 4, TS, e); }
        if (gid(tx - 1, ty) !== 'roof') { ctx.fillStyle = 'rgba(255,225,195,0.25)'; ctx.fillRect(sx, sy, e * 2, TS); }
        if (gid(tx + 1, ty) !== 'roof') { ctx.fillStyle = 'rgba(30,8,30,0.38)'; ctx.fillRect(sx + TS - e * 3, sy, e * 3, TS); } }
      if (t === 2) { if (gid(tx, ty - 1) === 'roof') { const g = ctx.createLinearGradient(0, sy, 0, sy + TS * 0.45); g.addColorStop(0, 'rgba(20,8,30,0.6)'); g.addColorStop(1, 'rgba(20,8,30,0)'); ctx.fillStyle = g; ctx.fillRect(sx, sy, TS, TS * 0.45); }
        if (!BLD[gid(tx + 1, ty)]) { ctx.fillStyle = 'rgba(25,8,30,0.28)'; ctx.fillRect(sx + TS - e * 3, sy, e * 3, TS); } }
      if (!t) { if (BLD[gid(tx - 1, ty)]) { const g = ctx.createLinearGradient(sx, 0, sx + TS * 0.55, 0); g.addColorStop(0, 'rgba(20,10,40,0.38)'); g.addColorStop(1, 'rgba(20,10,40,0)'); ctx.fillStyle = g; ctx.fillRect(sx, sy, TS * 0.55, TS); }
        if (BLD[gid(tx, ty - 1)] === 2 || (BLD[gid(tx, ty - 1)] === 1)) { const g = ctx.createLinearGradient(0, sy, 0, sy + TS * 0.4); g.addColorStop(0, 'rgba(20,10,40,0.42)'); g.addColorStop(1, 'rgba(20,10,40,0)'); ctx.fillStyle = g; ctx.fillRect(sx, sy, TS, TS * 0.4); }
        if (BLD[gid(tx - 1, ty - 1)] && !BLD[gid(tx - 1, ty)] && !BLD[gid(tx, ty - 1)]) { const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, TS * 0.5); g.addColorStop(0, 'rgba(20,10,40,0.35)'); g.addColorStop(1, 'rgba(20,10,40,0)'); ctx.fillStyle = g; ctx.fillRect(sx, sy, TS * 0.5, TS * 0.5); } }
    } }
  // 넓은 범위 색 얼룩 (반복 느낌 제거)
  if (tintCv) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.55; ctx.imageSmoothingEnabled = true; ctx.drawImage(tintCv, ox, oy, MAP.W * TS, MAP.H * TS); ctx.restore(); ctx.imageSmoothingEnabled = false; }
  // 오브젝트 그림자
  ctx.fillStyle = 'rgba(20,10,40,0.28)';
  for (let ty = Math.max(0, y0); ty <= Math.min(MAP.H - 1, y1); ty++) for (let tx = Math.max(0, x0); tx <= Math.min(MAP.W - 1, x1); tx++) { const o = MAP.deco[ty * MAP.W + tx]; const r = o && ART.SHADOW[o]; if (!r) continue; ctx.beginPath(); ctx.ellipse(ox + (tx + 0.5) * TS + TS * 0.08, oy + (ty + 0.88) * TS, r * TS, r * TS * 0.38, 0, 0, 7); ctx.fill(); }
  // 정렬 그리기 목록
  const list = [];
  for (let ty = Math.max(0, y0); ty <= Math.min(MAP.H - 1, y1 + 8); ty++) for (let tx = Math.max(0, x0 - 5); tx <= Math.min(MAP.W - 1, x1 + 5); tx++) {
    const i = ty * MAP.W + tx, o = MAP.deco[i]; if (!o) continue; const od = oDef(o); if (!od) continue; if ((ty > y1 || tx < x0 || tx > x1) && !(+od.fw > 1 || +od.fh > 1 || o === 'tree' || o === 'pine' || o === 'palm' || o === 'statue' || o === 'lamp' || o === 'monument')) continue;
    if (+od.light) lights.push([tx + 0.5, ty + 0.3, [0, 2.2, 3.4, 5][+od.light] || 2.2, o === 'portal' ? '#b06bff' : o === 'crystal' ? '#5ae0ff' : '#ffc46a']);
    list.push({ y: ty + 0.99, f: () => {
      if (BO[o] && !od.img && !(od.anims && od.anims.idle)) { let k = o; if (o === 'chest' && me.opened && me.opened[i]) k = 'chest_open'; const fr = (o === 'tree' || o === 'pine' || o === 'palm' || o === 'tallgrass') ? Math.floor(now / 420 + ART.hashi(tx, ty, 3) * 4) : f4; const im = ART.obj(k, fr); const px = TS / 16 / ART.K; const w = im.width * px, h = im.height * px; const sk = objShake.get(i); const jig = sk && now - sk < 200 ? Math.sin((now - sk) / 18) * px * 1.5 : 0; ctx.drawImage(im, Math.round(ox + (tx + 0.5) * TS - w / 2 + jig), oy + (ty + 1) * TS - h, w, h); }
      else { const im = od.anims && od.anims.idle ? animSrc(od.anims.idle, now + (tx * 53 + ty * 17) % 500) : ART.src(od.img); if (im) { const sc = +od.scale || 1; drawSprite(im, tx + 0.5, ty + 1, TS * sc); } }
    } });
  }
  for (const n of Object.values(defs.npcs)) { if (n.x < x0 - 1 || n.x > x1 + 1 || n.y < y0 - 1 || n.y > y1 + 1) continue; list.push({ y: n.y + 0.9, f: () => drawNpc(n, now) }); }
  for (const d of drops) list.push({ y: d[3] + 0.1, f: () => drawDrop(d, now) });
  for (const m of mons.values()) list.push({ y: m.y + 0.3, f: () => drawMon(m, now) });
  for (const p of players.values()) { list.push({ y: p.y + 0.3, f: () => drawPlayer(p, now, false) }); lights.push([p.x, p.y, 2.4, '#fff4d8']); }
  list.push({ y: pos.y + 0.3, f: () => drawPlayer({ x: pos.x, y: pos.y, dir: pos.dir, mv: pos.moving, look: me.look, name: me.name, lv: me.lv, hp: me.hp, mhp: me.st.mhp, wep: me.eq.weapon, adm: me.admin, sid: myId, god: me.god, skin: me.skin, castAt: myCast, castSk: myCastSk, hurtAt: myHurt }, now, true) });
  lights.push([pos.x, pos.y, 2.8, '#fff4d8']);
  list.sort((a, b) => a.y - b.y); for (const e of list) e.f();
  // 투사체
  for (const p of projs) { const [id, x, y, vx, vy, k] = p; void id; const [sx, sy] = W2S(x, y); const col = { fire: '#ff8a2a', ice: '#7ae0ff', bubble: '#a8d8ff', arrow: '#e8e0d0' }[k] || '#fff';
    if (typeof k === 'string' && (k.startsWith('sk:') || k.startsWith('it:'))) { const def = k[0] === 's' ? defs.skills[k.slice(3)] : defs.items[k.slice(3)]; const a = def && def.anims && def.anims.proj; const pr = p[6] || 0.3;
      if (a) { const im = animSrc(a, now); if (im) { const w = TS * Math.max(0.7, pr * 2 + 0.3) * (a.sc || 1); const h = w * (im.height || im.naturalHeight) / (im.width || im.naturalWidth); ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan2(vy, vx)); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore(); } }
      else { const c = (def && def.color) || '#ffffff'; const r = TS * Math.max(0.15, pr * 0.8); ctx.fillStyle = c + '55'; ctx.beginPath(); ctx.arc(sx, sy, r * 1.9, 0, 7); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx, sy, r * 0.45, 0, 7); ctx.fill(); if (Math.random() < 0.6) parts.push({ x, y, vx: (Math.random() - 0.5), vy: -0.5, life: 0.3, col: c, sz: 1 }); }
      lights.push([x, y, 1.6, (def && def.color) || '#ffffff']); continue; }
    if (k === 'arrow') { const a = Math.atan2(vy, vx); ctx.save(); ctx.translate(sx, sy); ctx.rotate(a); ctx.fillStyle = '#c8b898'; ctx.fillRect(-6 * D * SCALE / 3, -1 * D, 12 * D * SCALE / 3, 2 * D); ctx.fillStyle = '#e8e8f0'; ctx.fillRect(5 * D * SCALE / 3, -2 * D, 3 * D, 4 * D); ctx.restore(); }
    else { const r = TS * 0.16; ctx.fillStyle = col + '66'; ctx.beginPath(); ctx.arc(sx, sy, r * 1.8, 0, 7); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx, sy, r * 0.45, 0, 7); ctx.fill(); if (k === 'fire') { lights.push([x, y, 2, '#ff8a2a']); if (Math.random() < 0.5) parts.push({ x, y, vx: (Math.random() - 0.5), vy: -1, life: 0.3, col: '#ffb23a', sz: 1 }); } }
  }
  // 스킬 범위 & 애니 이펙트
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; const k = Math.max(0, (now - r.t0) / r.dur); if (k >= 1) { rings.splice(i, 1); continue; } const [sx, sy] = W2S(r.x, r.y);
    if (r.warn) { ctx.fillStyle = `rgba(255,40,40,${0.15 + 0.2 * Math.abs(Math.sin(now / 80))})`; ctx.beginPath(); ctx.ellipse(sx, sy, r.r * TS, r.r * TS * 0.75, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 2 * D; ctx.stroke(); ctx.fillStyle = 'rgba(255,60,60,0.35)'; ctx.beginPath(); ctx.ellipse(sx, sy, r.r * TS * k, r.r * TS * 0.75 * k, 0, 0, 7); ctx.fill(); }
    else { ctx.strokeStyle = r.col; ctx.globalAlpha = 1 - k; ctx.lineWidth = 4 * D * (1 - k) + D; ctx.beginPath(); ctx.ellipse(sx, sy, r.r * TS * (0.3 + k * 0.7), r.r * TS * 0.75 * (0.3 + k * 0.7), 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; } }
  for (let i = ghosts.length - 1; i >= 0; i--) { const g = ghosts[i]; const t = now - g.t0; if (t > animDur(g.a) || t > 6000) { ghosts.splice(i, 1); continue; } const im = animSrc(g.a, t, false); if (!im) continue;
    if (g.center) { const iw = im.width || im.naturalWidth, ih = im.height || im.naturalHeight; const w = g.w * TS, h = w * ih / iw; const [sx, sy] = W2S(g.x, g.y); ctx.save(); ctx.translate(sx, sy); if (g.rot) ctx.rotate(g.rot); if (g.flip) ctx.scale(-1, 1); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore(); }
    else drawSprite(im, g.x, g.y, g.w * TS, { flip: g.flip }); }
  // 파티클
  for (const p of parts) { const [sx, sy] = W2S(p.x, p.y); ctx.fillStyle = p.col; const s = p.sz * TS / 16 * 1.2; if (p.life < 0.25) ctx.globalAlpha = p.life / 0.25; ctx.fillRect(Math.round(sx - s / 2), Math.round(sy - s / 2), Math.ceil(s), Math.ceil(s)); ctx.globalAlpha = 1; }
  // 이름표 & 말풍선
  for (const t of tags) t(); tags.length = 0;
  // 숫자 이펙트
  for (const f of fxs) { const a = (now - f.t0) / 1100; const [sx, sy] = W2S(f.x, f.y - a * 1.2); ctx.globalAlpha = 1 - a * a; label(f.text, sx, sy, f.col, f.big ? 15 : 11); ctx.globalAlpha = 1; }
  ctx.restore();
  // 조명
  const dk = darkness();
  if (dk > 0.01) {
    const lw = Math.ceil(W / 4), lh = Math.ceil(H / 4); if (lightCv.width !== lw || lightCv.height !== lh) { lightCv.width = lw; lightCv.height = lh; }
    lctx.globalCompositeOperation = 'source-over'; lctx.clearRect(0, 0, lw, lh); lctx.fillStyle = `rgba(8,6,32,${dk})`; lctx.fillRect(0, 0, lw, lh);
    lctx.globalCompositeOperation = 'destination-out';
    for (const [x, y, r] of lights.slice(0, 160)) { const [sx, sy] = W2S(x, y); const R = r * TS / 4 * (1 + Math.sin(now / 160 + x) * 0.03); const g = lctx.createRadialGradient(sx / 4, sy / 4, 0, sx / 4, sy / 4, R); g.addColorStop(0, 'rgba(0,0,0,0.92)'); g.addColorStop(0.45, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); lctx.fillStyle = g; lctx.beginPath(); lctx.arc(sx / 4, sy / 4, R, 0, 7); lctx.fill(); }
    ctx.imageSmoothingEnabled = true; ctx.drawImage(lightCv, 0, 0, W, H); ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, r, col] of lights) { if (col === '#fff4d8') continue; const [sx, sy] = W2S(x, y); const R = r * TS * 0.6; const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, R); g.addColorStop(0, col + '40'); g.addColorStop(1, col + '00'); ctx.fillStyle = g; ctx.fillRect(sx - R, sy - R, R * 2, R * 2); }
    ctx.globalCompositeOperation = 'source-over';
    if (dk > 0.08 && dk < 0.65 && defs.settings.time !== 'night') { ctx.fillStyle = `rgba(255,120,50,${0.12 * Math.sin(dk / 0.74 * Math.PI)})`; ctx.fillRect(0, 0, W, H); }
  }
  if (dk < 0.2) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(255,214,160,${0.16 * (1 - dk * 5)})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  drawAmbient(now, dt_, dk);
  drawWeather(now, dt_);
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, 'rgba(10,5,25,0)'); vg.addColorStop(1, `rgba(10,5,25,${0.35 + dk * 0.3})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  drawBuildGhost(now);
  if (G.drawOverlay) G.drawOverlay(ctx, now);
}
const tags = [];
function skinFrame(sk, p, now, swingT) {
  const A = sk.anims || {}; const ds = p.dir === 3 ? '_up' : p.dir === 0 ? '_down' : ''; const pick = st => A[st + ds] || A[st];
  let st = 'idle', t0 = 0;
  if (p.castAt && pick('cast') && now - p.castAt < animDur(pick('cast'))) { st = 'cast'; t0 = p.castAt; }
  else if (swingT && pick('attack') && now - swingT < animDur(pick('attack'))) { st = 'attack'; t0 = swingT; }
  else if (p.hurtAt && pick('hurt') && now - p.hurtAt < animDur(pick('hurt'))) { st = 'hurt'; t0 = p.hurtAt; }
  else if (p.mv && pick('walk')) st = 'walk';
  let a = pick(st) || A['idle' + ds] || A.idle || A.walk || A.idle_down; if (!a) return null;
  const dirSpecific = ds && (a === A[st + ds] || a === A['idle' + ds]);
  const flip = dirSpecific ? false : (+sk.faceLeft ? p.dir === 2 : p.dir === 1);
  return { im: animSrc(a, now - t0, st === 'idle' || st === 'walk'), flip };
}
function drawPlayer(p, now, mine) {
  const fr = p.mv ? [1, 0, 2, 0][Math.floor(now / 110) % 4] : 0; let im = ART.human(p.look || {}, p.dir || 0, fr); let flip = false;
  const skin = p.skin && defs.skins[p.skin]; const swingT = mine ? (swing && swing.t) : p.swingAt;
  if (skin) { const sf = skinFrame(skin, p, now, swingT); if (sf && sf.im) { im = sf.im; flip = sf.flip; } }
  shadow(p.x, p.y + 0.42, 0.32);
  const sw = mine ? swing : (p.swingAt && now - p.swingAt < 250 ? { t: p.swingAt, ax: [0, -1, 1, 0][p.dir], ay: [1, 0, 0, -1][p.dir] } : null);
  const swinging = sw && now - sw.t < 220;
  const witem = defs.items[p.wep]; const wsw = witem && witem.anims && witem.anims.swing;
  const drawW = () => { if (!p.wep || !witem || (skin && +skin.noWeapon)) return; if (swinging && wsw) return; const wim = ART.src(defs.items[p.wep].img, 'item'); if (!wim) return; const [sx, sy] = W2S(p.x, p.y + 0.05); ctx.save(); ctx.translate(sx, sy);
    if (swinging && !(mine && sw.ranged)) { const k = (now - sw.t) / 220; const base = Math.atan2(sw.ay, sw.ax); ctx.rotate(base - 1.3 + k * 2.6 + Math.PI / 4); const G0 = gripOf(witem), hs = +witem.hold || 1, ar = (wim.height || wim.naturalHeight || 1) / (wim.width || wim.naturalWidth || 1); const ww = TS * 0.75 * hs / Math.max(1, ar), wh = ww * ar; ctx.rotate(G0.rot); ctx.drawImage(wim, -G0.gx * ww, -G0.gy * wh, ww, wh); }
    else { const fl = p.dir === 1; ctx.scale(fl ? -1 : 1, 1); const G0 = gripOf(witem), hs = +witem.hold || 1, ar = (wim.height || wim.naturalHeight || 1) / (wim.width || wim.naturalWidth || 1); const ww = TS * 0.5 * hs / Math.max(1, ar), wh = ww * ar; ctx.translate(TS * G0.hx, TS * G0.hy); ctx.rotate(G0.rot); ctx.drawImage(wim, -G0.gx * ww, -G0.gy * wh, ww, wh); }
    ctx.restore(); };
  if (p.dir === 3) drawW();
  const iw = im.width || im.naturalWidth || 16, ih = im.height || im.naturalHeight || 16; const breath = p.mv ? 0 : Math.sin(now / 520 + (p.x || 0)) * 0.025; const r = drawSprite(im, p.x, p.y + 0.45, TS * (skin ? (+skin.size || 1) * Math.min(1, iw / ih) * 1.15 : 1), { alpha: p.god ? 0.75 : 1, flip, sq: breath });
  if (p.dir !== 3) drawW();
  if (wsw && sw && now - sw.t < animDur(wsw) && !(mine && sw.ranged)) { const swi = animSrc(wsw, now - sw.t, false); if (swi) { const [sx, sy] = W2S(p.x + sw.ax * 0.7, p.y - 0.1 + sw.ay * 0.7); const w = TS * 1.6 * (wsw.sc || 1), h = w * (swi.height || swi.naturalHeight) / (swi.width || swi.naturalWidth); ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan2(sw.ay, sw.ax)); ctx.drawImage(swi, -w / 2, -h / 2, w, h); ctx.restore(); } }
  else if (swinging && !(mine && sw.ranged)) { const k = (now - sw.t) / 220; const [sx, sy] = W2S(p.x, p.y - 0.1); const base = Math.atan2(sw.ay, sw.ax); ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`; ctx.lineWidth = TS * 0.12; ctx.beginPath(); ctx.arc(sx, sy, TS * 0.9, base - 0.9, base - 0.9 + 1.8 * Math.min(1, k * 1.6)); ctx.stroke(); }
  if (r) tags.push(() => { const [sx] = W2S(p.x, 0); const ol = mine ? (me.outlaw || 0) > Date.now() : p.outlaw; const ka = mine ? me.karma : p.karma; const pv = mine ? me.pvp : p.pvp; const tt0 = mine ? me.title : p.title; const ttl = (tt0 ? '〈' + tt0 + '〉' : '') + (pv ? '⚔️' : '') + (ol ? '☠' : ka >= 30 ? '[영웅] ' : ka >= 10 ? '[수호자] ' : ka <= -30 ? '[악당] ' : ''); label(`${p.adm ? '👑' : ''}${ttl}${p.name} Lv.${p.lv}`, sx, r.sy - 4 * D, ol ? '#ff4a4a' : mine ? '#ffd45a' : p.adm ? '#ffb23a' : '#ffffff', 9); if (!mine && p.hp < p.mhp) hpBar(sx, r.sy - 2 * D + 2 * D, TS * 0.8, p.hp / p.mhp, '#4ad86a');
    const b = bubbles.get(p.sid); if (b && b.until > now) { ctx.font = `${11 * D}px Galmuri11, sans-serif`; const tw = Math.min(ctx.measureText(b.text).width, 220 * D); const bx = sx - tw / 2 - 6 * D, by = r.sy - 34 * D; ctx.fillStyle = '#fffffff0'; ctx.fillRect(bx, by, tw + 12 * D, 18 * D); ctx.fillStyle = '#1a1424'; ctx.textAlign = 'center'; ctx.fillText(b.text.length > 30 ? b.text.slice(0, 30) + '…' : b.text, sx, by + 13 * D); } });
}
function drawNpc(n, now) {
  const bob = Math.floor(now / 600 + n.x) % 2; const NA = n.anims || {}; const talking = dlgNpc === n && $('#dlgWin').classList.contains('show'); const im = (talking && NA.talk) ? animSrc(NA.talk, now) : NA.idle ? animSrc(NA.idle, now + n.x * 97) : ART.src(n.img, 'npc', 0, 0); shadow(n.x + 0.5, n.y + 0.92, 0.32);
  const r = drawSprite(im, n.x + 0.5, n.y + 0.95, TS, { sq: Math.sin(now / 560 + n.x * 1.7) * 0.03 });
  if (!r) return;
  tags.push(() => { const [sx] = W2S(n.x + 0.5, 0); label(n.name, sx, r.sy - 4 * D, '#7ee7ff', 9);
    let mark = npcMark(n); if (!mark && n.shop && n.shop.length) mark = '💰';
    if (mark) { ctx.font = `${14 * D}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(mark, sx, r.sy - 16 * D - Math.abs(Math.sin(now / 300)) * 4 * D); } });
}
function drawMon(m, now) {
  const d = defs.monDefs[m.d]; if (!d) return; const size = +d.size || 1; const fr = Math.floor(now / (m.mv ? 180 : 400) + m.id) % 2;
  const A = d.anims || {}; const fl = flashes.get(m.id); let st = null, t0 = 0;
  if (A.skill && m.skAt && now - m.skAt < animDur(A.skill)) { st = 'skill'; t0 = m.skAt; }
  else if (A.attack && m.atkAt && now - m.atkAt < animDur(A.attack)) { st = 'attack'; t0 = m.atkAt; }
  else if (A.hurt && fl && now - fl < animDur(A.hurt)) { st = 'hurt'; t0 = fl; }
  else if (m.mv && A.walk) st = 'walk'; else if (A.idle) st = 'idle'; else if (A.walk) st = 'walk';
  let im = st ? animSrc(A[st], now - t0 + (st === 'idle' || st === 'walk' ? m.id * 131 : 0), st === 'idle' || st === 'walk') : ART.src(d.img, 'mon', fr, 2); if (!im) return; if (d.tint) im = tinted(im, d.tint);
  const builtin = st || (d.img && d.img.startsWith('b:')); const fly = +d.fly; const hover = fly ? Math.sin(now / 200 + m.id) * 0.12 - 0.25 : 0;
  shadow(m.x, m.y + 0.4, 0.3 * size);
  const white = fl && now - fl < 110 && st !== 'hurt';
  const spawnA = Math.min(1, (now - m.born) / 300);
  const wPx = TS * size; const sq = builtin ? 0 : (m.mv ? Math.sin(now / 90 + m.id) * 0.06 : Math.sin(now / 400 + m.id) * 0.03);
  const r = drawSprite(im, m.x, m.y + 0.45 + hover, wPx, { flip: +d.faceLeft ? m.dir > 0 : m.dir < 0, sq, white, alpha: (d.img === 'b:ghost' ? 0.85 : 1) * spawnA });
  if (!r) return;
  tags.push(() => { const [sx] = W2S(m.x, 0); const mhp = +d.hp || 1;
    if (+d.boss) label('👑 ' + d.name, sx, r.sy - 8 * D, '#ff9aff', 10); else if (m.hp < mhp || m.agg) label(d.name, sx, r.sy - 8 * D, m.agg ? '#ffb0b0' : '#dddddd', 8);
    if (m.hp < mhp) hpBar(sx, r.sy - 5 * D, Math.max(TS * 0.8, wPx * 0.6), m.hp / mhp); });
}
function drawDrop(d, now) {
  const [id, item, x, y] = d; const it = defs.items[item]; const im = it && it.anims && it.anims.icon ? animSrc(it.anims.icon, now) : ART.src(it ? it.img : 'b:star', 'item'); if (!im) return; const b = Math.sin(now / 250 + id) * 0.08;
  const col = { uncommon: '#5ad85a', rare: '#4aa8ff', epic: '#c86aff', legendary: '#ffb23a' }[it && it.rarity]; if (col) { const [sx, sy] = W2S(x, y + 0.1); ctx.fillStyle = col + '55'; ctx.beginPath(); ctx.ellipse(sx, sy, TS * 0.35, TS * 0.15, 0, 0, 7); ctx.fill(); }
  drawSprite(im, x, y + 0.15 + b, TS * 0.6);
}
function drawWeather(now, dt) {
  const w = defs.settings.weather || 'clear'; const W = cvs.width, H = cvs.height;
  const want = { rain: 180, storm: 300, snow: 140, sakura: 60, fog: 0, clear: 0 }[w] || 0;
  while (weather.length < want) weather.push({ x: Math.random() * W, y: Math.random() * H, s: 0.5 + Math.random(), r: Math.random() * 6 });
  if (weather.length > want) weather.length = want;
  if (w === 'rain' || w === 'storm') { ctx.strokeStyle = 'rgba(170,200,255,0.55)'; ctx.lineWidth = D; ctx.beginPath(); for (const p of weather) { p.y += 900 * D * p.s * dt; p.x -= 200 * D * dt; if (p.y > H) { p.y = -10; p.x = Math.random() * W * 1.2; } ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 4 * D, p.y - 14 * D * p.s); } ctx.stroke(); ctx.fillStyle = 'rgba(20,30,60,0.18)'; ctx.fillRect(0, 0, W, H); if (w === 'storm' && Math.random() < 0.004) flashT = now; if (now - flashT < 120) { ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(0, 0, W, H); } }
  else if (w === 'snow') { ctx.fillStyle = 'rgba(255,255,255,0.9)'; for (const p of weather) { p.y += 50 * D * p.s * dt; p.x += Math.sin(now / 800 + p.r) * 20 * D * dt; if (p.y > H) { p.y = -5; p.x = Math.random() * W; } const s = (p.s > 1 ? 3 : 2) * D; ctx.fillRect(p.x, p.y, s, s); } }
  else if (w === 'sakura') { for (const p of weather) { p.y += 40 * D * p.s * dt; p.x += (Math.sin(now / 700 + p.r) * 40 + 30) * D * dt; if (p.y > H || p.x > W) { p.y = -5; p.x = Math.random() * W - 100; } ctx.fillStyle = p.s > 1 ? '#ffb8d0' : '#ff8ab8'; ctx.fillRect(p.x, p.y, 3 * D, 2 * D); } }
  else if (w === 'fog') { const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.15, W / 2, H / 2, H * 0.8); g.addColorStop(0, 'rgba(200,210,220,0.05)'); g.addColorStop(1, 'rgba(200,210,220,0.75)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
}
let flashT = 0, dt_ = 0; const amb = [];
function drawAmbient(now, dt, dk) {
  if (!MAP) return; const W = cvs.width, H = cvs.height;
  // 반딧불(밤, 풀숲 근처) / 낙엽(낮, 숲 근처)
  if (amb.length < 40 && Math.random() < 0.5) { const wx = cam.x + (Math.random() - 0.5) * W / TS, wy = cam.y + (Math.random() - 0.5) * H / TS; const t = MAP.ground[Math.floor(wy) * MAP.W + Math.floor(wx)];
    if (dk > 0.3 && (t === 'grass' || t === 'grass2' || t === 'swamp')) amb.push({ k: 'fly', x: wx, y: wy, t0: now, life: 4000 + Math.random() * 4000, ph: Math.random() * 6 });
    else if (dk < 0.3) { const o = MAP.deco[Math.floor(wy) * MAP.W + Math.floor(wx)]; if (o === 'tree' || o === 'pine') amb.push({ k: 'leaf', x: wx, y: wy - 1.2, t0: now, life: 3000, ph: Math.random() * 6, c: o === 'pine' ? '#2b7a45' : Math.random() < 0.3 ? '#d8a040' : '#4aa84c' }); } }
  for (let i = amb.length - 1; i >= 0; i--) { const a = amb[i]; const t = now - a.t0; if (t > a.life) { amb.splice(i, 1); continue; } const k = t / a.life;
    if (a.k === 'fly') { a.x += Math.sin(now / 700 + a.ph) * dt * 0.4; a.y += Math.cos(now / 900 + a.ph) * dt * 0.3; const [sx, sy] = W2S(a.x, a.y); const al = Math.sin(k * Math.PI) * (0.5 + 0.5 * Math.sin(now / 200 + a.ph)); ctx.fillStyle = `rgba(200,255,120,${al * 0.35})`; ctx.beginPath(); ctx.arc(sx, sy, 5 * D, 0, 7); ctx.fill(); ctx.fillStyle = `rgba(240,255,180,${al})`; ctx.fillRect(sx - D, sy - D, 2 * D, 2 * D); }
    else { a.x += (Math.sin(now / 300 + a.ph) * 0.8 + 0.3) * dt; a.y += 0.7 * dt; const [sx, sy] = W2S(a.x, a.y); ctx.globalAlpha = Math.min(1, (1 - k) * 2); ctx.fillStyle = a.c; const s = TS / 16; ctx.fillRect(sx, sy, 2 * s, s); ctx.globalAlpha = 1; } }
}

// 존 배너 & 보스바
let zoneT = 0;
setInterval(() => {
  if (!me) return; const z = zoneAt(pos.x, pos.y); const id = z ? z.id : null;
  if (id !== curZone) { curZone = id; if (z) { const b = $('#zoneBanner'); b.querySelector('.t').textContent = z.name; b.querySelector('.t').style.color = z.color; b.querySelector('.s').textContent = (z.sub || '') + (z.safe ? ' 🛡️ 안전 구역' : ''); b.style.opacity = 1; clearTimeout(zoneT); zoneT = setTimeout(() => b.style.opacity = 0, 2600); } $('#hZone').textContent = z ? '· ' + z.name : ''; }
  let boss = null, bd = 16; for (const m of mons.values()) { const d = defs.monDefs[m.d]; if (d && +d.boss) { const dd = Math.hypot(m.x - pos.x, m.y - pos.y); if (dd < bd) { bd = dd; boss = m; } } }
  const bb = $('#bossbar'); if (boss) { const d = defs.monDefs[boss.d]; bb.style.display = 'block'; $('#bossName').textContent = '👑 ' + d.name + `  ${boss.hp} / ${d.hp}`; $('#bossI').style.width = clamp(boss.hp / d.hp * 100, 0, 100) + '%'; } else bb.style.display = 'none';
  updateHUDBuffs(); pickBgm(boss);
}, 300);
function updateHUDBuffs() { if (!me) return; const b = []; const now = Date.now(); if (me.buffs.atk > now) b.push(`💪공격↑ ${Math.ceil((me.buffs.atk - now) / 1000)}s`); if (me.buffs.spd > now) b.push(`💨속도↑ ${Math.ceil((me.buffs.spd - now) / 1000)}s`); if (me.god) b.push('😇무적·벽통과'); if (me.pvp && (defs.settings.pvp || 'flag') === 'flag') b.push('⚔️PvP 켜짐'); if (me.food && me.food.until > now) b.push(`🍽️${me.food.name} ${Math.ceil((me.food.until - now) / 1000)}s`); if ((me.outlaw || 0) > now) b.push(`☠현상수배 ${Math.ceil((me.outlaw - now) / 60000)}분 · 현상금 ${me.bounty}G`); $('#buffs').textContent = b.join(' '); }

// 메인 루프
let lastT = performance.now(), miniT = 0;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; dt_ = dt;
  update(dt, now); render(now);
  if (now - miniT > 250) { miniT = now; drawMini(); }
  if (me && now - (G._skT || 0) > 100) { G._skT = now; renderSkillbar(); }
}
requestAnimationFrame(loop);

// =============== MMO UI ===============
let buildSlot = -1, lastPlace = -1, boardPid = null; G.buildMode = false;
function toggleBuild() { G.buildMode = !G.buildMode; $('#buildbar').classList.toggle('hidden', !G.buildMode); if (G.buildMode) { renderBuild(); if (!me.admin && !defs.settings.freeBuild) toast(Object.values(defs.claims || {}).some(c => c.owner === me.key || (c.friends || []).includes(me.key)) ? '🚩 건축은 내 영토 안에서만 할 수 있어요' : '🚩 건축은 내 영토 안에서만 돼요 — 먼저 영토 깃발을 세우세요 (깃발은 영토 밖에 설치)'); } else buildSlot = -1; }
function renderBuild() {
  if (!G.buildMode || !me) return; const el = $('#buildList'); el.innerHTML = ''; let any = false;
  if (buildSlot >= 0) { const e = me.inv[buildSlot]; const it = e && defs.items[e.id]; if (!it || (it.type !== 'block' && it.type !== 'seed')) buildSlot = -1; }
  me.inv.forEach((e, i) => { const it = defs.items[e.id]; if (!it || (it.type !== 'block' && it.type !== 'seed')) return; any = true; const s0 = document.createElement('div'); s0.className = 'slot' + (i === buildSlot ? ' sel' : ''); s0.appendChild(itemIcon(e.id)); s0.insertAdjacentHTML('beforeend', `<span class="n">${e.n}</span>`); s0.title = it.name; s0.onclick = () => { buildSlot = i; renderBuild(); }; el.appendChild(s0); });
  if (!any) el.innerHTML = '<div class="small">놓을 수 있는 블록이 없어요. 🔨 제작(F)에서 나무 벽·바닥·깃발 등을 만들어 보세요. 씨앗은 밭 위에 심어요.</div>';
}
function canBuildC(x, y) { if (me.admin) return true; const z = zoneAt(x, y); if (z && z.safe) return false; for (const c of Object.values(defs.claims || {})) if (Math.abs(x - c.x) <= c.r && Math.abs(y - c.y) <= c.r) return c.owner === me.key || (c.friends || []).includes(me.key); return true; }
function placeAt(w, drag) {
  const tx = Math.floor(w.x), ty = Math.floor(w.y); if (tx < 0 || ty < 0 || tx >= MAP.W || ty >= MAP.H) return; const i = ty * MAP.W + tx; if (drag && i === lastPlace) return; lastPlace = i;
  const e = me.inv[buildSlot]; const it = e && defs.items[e.id]; if (!it) return; if (Math.hypot(tx + 0.5 - pos.x, ty + 0.5 - pos.y) > 5.5) { if (!drag) toast('너무 멀어요'); return; }
  let text; if ((it.place === 'sign' || (oDef(it.place) || {}).kind === 'sign') && !drag) { text = prompt('표지판에 쓸 말', ''); if (text == null) return; }
  socket.emit('place', { slot: buildSlot, i, text });
}
function drawBuildGhost(now) {
  if (!G.buildMode || !me || !MAP) return;
  for (const c of Object.values(defs.claims || {})) { const [sx, sy] = W2S(c.x - c.r, c.y - c.r); const mine = c.owner === me.key || (c.friends || []).includes(me.key); ctx.strokeStyle = mine ? '#ffd45a' : '#ff5a5a'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2 * D; ctx.strokeRect(sx, sy, (c.r * 2 + 1) * TS, (c.r * 2 + 1) * TS); ctx.setLineDash([]); ctx.fillStyle = mine ? 'rgba(255,212,90,0.06)' : 'rgba(255,90,90,0.08)'; ctx.fillRect(sx, sy, (c.r * 2 + 1) * TS, (c.r * 2 + 1) * TS); label('🚩 ' + c.name, sx + (c.r + 0.5) * TS, sy + 12 * D, mine ? '#ffd45a' : '#ff9a9a', 9); }
  const e = me.inv[buildSlot]; const it = e && defs.items[e.id]; if (!it) return; const w = screenToWorld(mouse.x, mouse.y); const tx = Math.floor(w.x), ty = Math.floor(w.y); if (tx < 0 || ty < 0 || tx >= MAP.W || ty >= MAP.H) return;
  const i = ty * MAP.W + tx; const isTile = String(it.place).startsWith('tile:'); const isSeed = it.type === 'seed';
  let ok = Math.hypot(tx + 0.5 - pos.x, ty + 0.5 - pos.y) <= 5.5 && canBuildC(tx, ty);
  if (!me.admin && !defs.settings.freeBuild && it.type === 'block' && (BO[it.place] || defs.objDefs[it.place] || {}).kind !== 'claim' && !Object.values(defs.claims || {}).some(c => Math.abs(tx - c.x) <= c.r && Math.abs(ty - c.y) <= c.r && (c.owner === me.key || (c.friends || []).includes(me.key)))) ok = false;
  if (isSeed) ok = ok && MAP.ground[i] === 'farm' && !MAP.deco[i]; else if (!isTile) ok = ok && !MAP.deco[i] && !tDef(MAP.ground[i]).solid;
  if ((BO[it.place] || defs.objDefs[it.place] || {}).kind === 'claim' && !me.admin) { const R0 = 5;
    for (const sp of Object.values(defs.spawns || {})) { const cx = sp.x + 0.5, cy = sp.y + 0.5, r = (+sp.r || 4) + 1; const [px, py] = W2S(cx, cy); ctx.strokeStyle = '#ff6a8a'; ctx.setLineDash([5, 4]); ctx.lineWidth = 2 * D; ctx.beginPath(); ctx.ellipse(px, py, r * TS, r * TS, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = 'rgba(255,90,120,0.07)'; ctx.fill();
      const dx = Math.max(tx - R0 - cx, 0, cx - (tx + R0 + 1)), dy = Math.max(ty - R0 - cy, 0, cy - (ty + R0 + 1)); if (Math.hypot(dx, dy) <= r) ok = false; }
    for (const z of Object.values(defs.zones || {})) if (z.spawnTable && +z.spawnTable.max > 0 && (z.spawnTable.list || []).length) { const [zx, zy] = W2S(z.x, z.y); ctx.fillStyle = 'rgba(255,90,120,0.07)'; ctx.fillRect(zx, zy, z.w * TS, z.h * TS); if (tx + R0 >= z.x && tx - R0 < z.x + z.w && ty + R0 >= z.y && ty - R0 < z.y + z.h) ok = false; }
    const [ax, ay] = W2S(tx - R0, ty - R0); ctx.strokeStyle = ok ? '#ffd45a' : '#ff5a6a'; ctx.setLineDash([6, 4]); ctx.strokeRect(ax, ay, (R0 * 2 + 1) * TS, (R0 * 2 + 1) * TS); ctx.setLineDash([]); }
  const im = isSeed ? ART.obj('crop1') : isTile ? ART.tile(it.place.slice(5), 0, 0) : (BO[it.place] ? ART.obj(it.place, 0) : ART.src((defs.objDefs[it.place] || {}).img));
  const sx = (tx - cam.x) * TS + cvs.width / 2, sy = (ty - cam.y) * TS + cvs.height / 2;
  ctx.globalAlpha = 0.6; if (im) { const px = TS / 16 / ((im.width || 16) > 16 && !im.naturalWidth ? ART.K : 1); const ww = isTile ? TS : im.width * px, hh = isTile ? TS : im.height * px; ctx.drawImage(im, sx + TS / 2 - ww / 2, sy + TS - hh, ww, hh); } ctx.globalAlpha = 1;
  ctx.strokeStyle = ok ? '#7ee787' : '#ff5a6a'; ctx.lineWidth = 2 * D; ctx.strokeRect(sx, sy, TS, TS); ctx.fillStyle = ok ? 'rgba(126,231,135,0.15)' : 'rgba(255,90,106,0.2)'; ctx.fillRect(sx, sy, TS, TS);
}
const _onMe = () => { if (G.buildMode) renderBuild(); if ($('#craftWin').classList.contains('show')) renderCraft(); };
socket.on('me', () => setTimeout(_onMe, 0));
// 제작
let craftTab = 'all';
const CATS0 = [{ id: 'craft', name: '제작', icon: '🔨' }, { id: 'cook', name: '요리', icon: '🍳' }, { id: 'smith', name: '대장', icon: '⚒️' }, { id: 'alchemy', name: '연금술', icon: '⚗️' }, { id: 'tailor', name: '재봉', icon: '🧵' }, { id: 'build', name: '건축', icon: '🏗️' }];
function craftCats() { const c = (defs.settings.cats && defs.settings.cats.length) ? defs.settings.cats : CATS0; const used = new Set(Object.values(defs.recipes || {}).map(r => r.cat || 'craft')); return c.filter(x => used.has(x.id)).concat([...used].filter(u => !c.some(x => x.id === u)).map(u => ({ id: u, name: u, icon: '📦' }))); }
G.craftCats = () => (defs.settings.cats && defs.settings.cats.length) ? defs.settings.cats : CATS0;
const mLvC = c => Math.floor(Math.sqrt((((me.mastery || {})[c || 'craft']) || 0) / 10));
function stName(st) { return (BO[st] || {}).n || ((defs.objDefs || {})[st] || {}).n || st; }
function nearStation(st) { if (!st) return true; const tx = Math.floor(pos.x), ty = Math.floor(pos.y); for (let y = ty - 3; y <= ty + 3; y++) for (let x = tx - 3; x <= tx + 3; x++) if (x >= 0 && y >= 0 && x < MAP.W && y < MAP.H && MAP.deco[y * MAP.W + x] === st) return true; return false; }
function openCraftAt(st) { const r = Object.values(defs.recipes || {}).find(r => r.st === st); craftTab = r ? '@' + st : craftTab; const w = $('#craftWin'); w.classList.add('show'); renderCraft(); }
G.openCraftAt = openCraftAt;
function renderCraft() {
  const tabs = $('#craftTabs'); tabs.innerHTML = ''; const cs = craftCats();
  const T = [['all', '전체'], ['can', '⭐ 지금 가능'], ...cs.map(c => [c.id, `${c.icon || ''} ${c.name} <span class="small">Lv.${mLvC(c.id)}</span>`])];
  if (craftTab.startsWith('@')) T.splice(2, 0, [craftTab, '📍 ' + esc(stName(craftTab.slice(1)))]);
  for (const [k, n] of T) { const b = document.createElement('button'); b.innerHTML = n; if (k === craftTab) b.className = 'on'; b.onclick = () => { craftTab = k; renderCraft(); }; tabs.appendChild(b); }
  const el = $('#craftList'); el.innerHTML = ''; const cnt = id => me.inv.filter(e => e.id === id).reduce((a, e) => a + e.n, 0);
  const known = new Set(me.known || []);
  if (me.crafting) { el.insertAdjacentHTML('beforeend', `<div class="rc" style="background:#2a3a2a">⏳ <b>${esc(me.crafting.name)}</b> 만드는 중… <button id="ccStop">그만</button></div>`); $('#ccStop').onclick = () => socket.emit('craftCancel'); }
  const list = Object.values(defs.recipes || {}).filter(r => { if (!defs.items[r.out]) return false; if (r.hidden && r.learn && !known.has(r.id) && !me.admin) return false;
    const can = r.ins.every(x => cnt(x.id) >= x.n) && nearStation(r.st);
    if (craftTab === 'all') return true; if (craftTab === 'can') return can; if (craftTab.startsWith('@')) return r.st === craftTab.slice(1); return (r.cat || 'craft') === craftTab; });
  list.sort((a, b) => ((b.ins.every(x => cnt(x.id) >= x.n) && nearStation(b.st)) ? 1 : 0) - ((a.ins.every(x => cnt(x.id) >= x.n) && nearStation(a.st)) ? 1 : 0));
  if (!craftTab.startsWith('@') && craftTab !== 'all' && craftTab !== 'can') { const c = craftCats().find(c => c.id === craftTab); const ex = ((me.mastery || {})[craftTab]) || 0, lv = mLvC(craftTab), nx = (lv + 1) * (lv + 1) * 10, pv = lv * lv * 10; el.insertAdjacentHTML('beforeend', `<div class="small" style="margin:4px 0 8px">🎓 ${esc(c ? c.name : craftTab)} 숙련도 Lv.${lv} — 성공률 +${lv}%, 대성공 +${(lv * 0.5).toFixed(1)}% <div class="bar" style="height:5px;background:#222;border-radius:3px;margin-top:3px"><div style="height:100%;width:${Math.min(100, (ex - pv) / (nx - pv) * 100)}%;background:#9fe2ff;border-radius:3px"></div></div></div>`); }
  for (const r of list) { const it = defs.items[r.out]; const lock = r.learn && !known.has(r.id) && !me.admin; const lvl = (+r.lv || 0) > me.lv || (+r.mlv && mLvC(r.cat) < +r.mlv); const st = nearStation(r.st); const can = r.ins.every(x => cnt(x.id) >= x.n);
    const ml = mLvC(r.cat); const ch = Math.min(100, (+r.chance || 100) + ml); const info = [];
    if (+r.time) info.push(`⏱️${r.time}초`); if (ch < 100) info.push(`🎲성공 ${ch}%`); if (+r.great || ml) info.push(`🌟대성공 ${((+r.great || 0) + ml * 0.5).toFixed(0)}%`); if (+r.lv) info.push(`Lv.${r.lv}`); if (+r.mlv) info.push(`숙련 ${r.mlv}`); if (+r.exp) info.push(`✨${r.exp}exp`);
    if ((r.extra || []).length) info.push('➕' + r.extra.map(x => `${esc((defs.items[x.id] || {}).name || '?')}${x.chance < 100 ? ' ' + x.chance + '%' : ''}`).join(', '));
    const row = document.createElement('div'); row.className = 'rc'; if (lock) row.style.opacity = 0.55; row.appendChild(itemIcon(r.out)); tipOn(row.firstChild, r.out);
    row.insertAdjacentHTML('beforeend', `<div class="ins"><span class="c-${it.rarity}" style="font-size:13px">${lock ? '🔒 ' : ''}${esc(it.name)}${r.n > 1 ? ' ×' + r.n : ''}</span>${r.st ? ` <span style="color:${st ? '#7ee787' : '#ffb23a'}">[${esc(stName(r.st))}${st ? ' ✓' : ' 필요'}]</span>` : ''}${lock ? ' <span style="color:#ffb23a">레시피 책 필요</span>' : ''}<br>${r.ins.map(x => `<b class="${cnt(x.id) >= x.n ? '' : 'no'}">${esc((defs.items[x.id] || {}).name || '?')} ${cnt(x.id)}/${x.n}</b>`).join(' · ')}${info.length ? `<br><span class="small" style="color:${lvl ? '#ff9a9a' : '#aab'}">${info.join(' · ')}</span>` : ''}${r.desc ? `<br><i class="small" style="color:#cbb8ff">${esc(r.desc)}</i>` : ''}</div>`);
    const dis = !can || !st || lock || lvl || !!me.crafting;
    for (const t of [1, 5]) { const b = document.createElement('button'); b.textContent = t === 1 ? (r.cat === 'cook' ? '요리' : '제작') : '×5'; b.disabled = dis; b.onclick = () => socket.emit('craft', { id: r.id, times: t }); row.appendChild(b); }
    el.appendChild(row); }
  if (!list.length) el.insertAdjacentHTML('beforeend', '<div class="small">제작법이 없어요</div>');
}
// 진행 막대 (제작·낚시)
function drawCastBar(now) {
  const c = me && (me.crafting || me.fishing); const el = $('#castBar'); if (!el) return; if (!c) { el.style.display = 'none'; return; }
  const k = Math.max(0, Math.min(1, (Date.now() - c.t0) / (c.t1 - c.t0))); el.style.display = 'block'; el.querySelector('.t').textContent = me.crafting ? '🔨 ' + me.crafting.name : '🎣 입질을 기다리는 중…'; el.querySelector('.i').style.width = (k * 100) + '%';
}
setInterval(drawCastBar, 80);
// 보관함
let stoI = -1;
function renderStorage(d) {
  stoI = d.i; $('#stoTitle').textContent = `📦 ${d.oname || ''}의 보관함`; const box = $('#stoBox'), inv = $('#stoInv'); box.innerHTML = ''; inv.innerHTML = '';
  for (let k = 0; k < 20; k++) { const s0 = document.createElement('div'); s0.className = 'slot'; const e = d.items[k]; if (e) { s0.appendChild(itemIcon(e.id)); if (e.n > 1) s0.insertAdjacentHTML('beforeend', `<span class="n">${e.n}</span>`); s0.onclick = () => socket.emit('storage', { i: stoI, act: 'take', k }); tipOn(s0, e.id); } box.appendChild(s0); }
  me.inv.forEach((e, k) => { const s0 = document.createElement('div'); s0.className = 'slot'; s0.appendChild(itemIcon(e.id)); if (e.n > 1) s0.insertAdjacentHTML('beforeend', `<span class="n">${e.n}</span>`); s0.onclick = () => socket.emit('storage', { i: stoI, act: 'put', slot: k }); tipOn(s0, e.id); inv.appendChild(s0); });
  openWin('storageWin');
}
// 노점
let stallI = -1;
function renderStall(d) {
  stallI = d.i; const st = d.st; const mine = st.owner === me.key; $('#stallTitle').textContent = `🏪 ${st.oname}의 노점`; const el = $('#stallList'); el.innerHTML = '';
  if (!st.list.length) el.innerHTML = '<div class="small">진열된 물건이 없어요</div>';
  st.list.forEach((e, k) => { const it = defs.items[e.id]; const r = document.createElement('div'); r.className = 'shopRow'; r.appendChild(itemIcon(e.id)); r.insertAdjacentHTML('beforeend', `<span class="nm ${it ? 'c-' + it.rarity : ''}">${it ? esc(it.name) : '?'} <span class="small">재고 ${e.n}</span></span><span>💰${e.price}</span>`); const b = document.createElement('button'); b.textContent = mine ? '회수' : '구매'; b.onclick = () => socket.emit('stall', { i: stallI, act: mine ? 'unlist' : 'buy', k }); r.appendChild(b); tipOn(r, e.id); el.appendChild(r); });
  const ow = $('#stallOwner'); ow.innerHTML = '';
  if (mine) { ow.innerHTML = `<h4 style="color:var(--acc);margin:10px 0 4px">내 물건 올리기 (판매 대금은 내가 접속 안 해도 들어와요)</h4><div class="row"><select id="stSel" style="flex:1">${me.inv.map((e, k) => `<option value="${k}">${esc((defs.items[e.id] || {}).name || '?')} ×${e.n}</option>`).join('')}</select><input type="number" id="stPrice" value="10" style="width:80px">G<button id="stAdd">올리기</button></div>`;
    $('#stAdd').onclick = () => socket.emit('stall', { i: stallI, act: 'list', slot: +$('#stSel').value, price: +$('#stPrice').value });
    $('#stSel').onchange = () => { const e = me.inv[+$('#stSel').value]; const it = e && defs.items[e.id]; if (it) $('#stPrice').value = Math.max(1, priceBuy(it)); }; }
  openWin('stallWin');
}
// 공동 프로젝트
function openBoard(pid) {
  boardPid = pid; const pj = (defs.projects || {})[pid]; if (!pj) return toast('프로젝트가 사라졌어요'); $('#boardTitle').textContent = `📋 ${pj.name}${pj.done ? ' ✅ 완성' : ''}`;
  const cnt = id => me.inv.filter(e => e.id === id).reduce((a, e) => a + e.n, 0); const el = $('#boardBody'); const e = pj.eff || {};
  const eff = e.type === 'buff' ? `완성 시: ${e.min}분 동안 모두의 경험치 ×${e.exp}, 드랍 ×${e.drop}` : e.type === 'build' ? '완성 시: 세상에 새로운 것이 지어져요' : '';
  el.innerHTML = `<div style="margin-bottom:8px;line-height:1.6">${esc(pj.desc || '')}</div><div class="small" style="color:var(--acc2)">${eff}${pj.repeat ? ' · 완성 1시간 뒤 다시 열려요' : ''}</div>`;
  for (const n of pj.need) { const it = defs.items[n.id]; const h = Math.min(n.n, pj.have[n.id] || 0); const r = document.createElement('div'); r.className = 'rc'; r.appendChild(itemIcon(n.id)); r.insertAdjacentHTML('beforeend', `<div class="ins"><span style="font-size:13px">${it ? esc(it.name) : '?'} ${h} / ${n.n}</span> <span class="small">(내 가방 ${cnt(n.id)})</span><div class="pbar"><i style="width:${h / n.n * 100}%"></i></div></div>`);
    if (!pj.done && h < n.n) for (const [t, v] of [['1', 1], ['10', 10], ['전부', 9999]]) { const b = document.createElement('button'); b.textContent = t; b.onclick = () => socket.emit('contribute', { project: pid, item: n.id, n: v }); r.appendChild(b); } el.appendChild(r); }
  const top = Object.entries(pj.contrib || {}).sort((a, b) => b[1] - a[1]).slice(0, 5); if (top.length) el.insertAdjacentHTML('beforeend', `<div class="small" style="margin-top:8px">🙏 공헌자: ${top.map(([k, n]) => `${esc(k)}(${n})`).join(', ')}</div>`);
  openWin('boardWin');
}
// 영토
function openClaim(cid) {
  const c = (defs.claims || {})[cid]; if (!c) return; const mine = c.owner === me.key || me.admin; const el = $('#claimBody');
  el.innerHTML = `<div>주인: <b style="color:var(--acc)">${esc(c.name)}</b></div><div class="small">중심 (${c.x}, ${c.y}) · ${c.r * 2 + 1}×${c.r * 2 + 1}칸 · 세운 날 ${new Date(c.t).toLocaleDateString()}</div><div class="small" style="margin-top:6px">건축 허용 친구: ${(c.friends || []).map(f => esc(f)).join(', ') || '(없음)'}</div>`;
  if (mine) { el.insertAdjacentHTML('beforeend', `<div class="row" style="margin-top:8px"><input id="cfName" placeholder="친구 이름" style="flex:1"><button id="cfAdd">추가</button><button id="cfDel" class="danger">제외</button></div><div class="small">깃발을 직접 부수면 영토가 사라져요.</div>`); $('#cfAdd').onclick = () => { socket.emit('claimFriend', { id: cid, name: $('#cfName').value }); setTimeout(() => openClaim(cid), 300); }; $('#cfDel').onclick = () => { socket.emit('claimFriend', { id: cid, name: $('#cfName').value, remove: 1 }); setTimeout(() => openClaim(cid), 300); }; }
  openWin('claimWin');
}
// 세계 연대기
let chronTab = 'chron', chronData = null;
function openChron() { openWin('chronWin'); socket.emit('getChron'); }
function renderChron(d) {
  if (d) chronData = d; d = chronData; if (!d) return; const tabs = $('#chronTabs'); tabs.innerHTML = '';
  for (const [k, n] of [['chron', '📜 연대기'], ['fame', '🏆 명예의 전당'], ['eco', '📖 몬스터 도감'], ['world', '🌍 세계 상태']]) { const b = document.createElement('button'); b.textContent = n; if (k === chronTab) b.className = 'on'; b.onclick = () => { chronTab = k; renderChron(); }; tabs.appendChild(b); }
  const el = $('#chronBody'); const fmt = t => { const x = new Date(t); return `${x.getMonth() + 1}/${x.getDate()} ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; };
  if (chronTab === 'chron') el.innerHTML = d.list.length ? d.list.slice().reverse().map(e => `<div class="ch"><span class="t">${fmt(e.t)}</span>${e.ic} ${esc(e.txt)}</div>`).join('') : '<div class="small">아직 아무 일도 일어나지 않았어요. 역사를 만들어 보세요!</div>';
  else if (chronTab === 'fame') { const sec = (t, a, f = v => v) => `<div style="margin:6px 0"><b style="color:var(--acc)">${t}</b><br>${a.length ? a.map((x, i) => `${['🥇', '🥈', '🥉'][i] || (i + 1) + '.'} ${esc(x.name)} <span class="small">${f(x.v)}</span>`).join(' · ') : '<span class="small">-</span>'}</div>`;
    const R = d.ranks; el.innerHTML = sec('⭐ 레벨', R.lv, v => 'Lv.' + Math.floor(v / 1e6)) + sec('⚔️ 사냥', R.kills, v => v + '마리') + sec('🙏 공헌', R.contrib) + sec('😇 선행', R.karma) + sec('😈 악명', R.villain, v => '-' + v) + sec('💰 부자', R.rich, v => v + 'G') + sec('🏗️ 건축', R.built, v => v + '블록') + sec('🏪 장사', R.sales, v => v + 'G'); }
  else if (chronTab === 'eco') { el.innerHTML = '<div class="small">지금까지 이 세계에서 쓰러진 몬스터 기록이에요.</div>';
    for (const m of Object.values(defs.monDefs)) { const r = document.createElement('div'); r.className = 'rc'; r.appendChild(iconCanvas(m.img, 32, 'mon'));
      r.insertAdjacentHTML('beforeend', `<div class="ins"><span style="font-size:13px">${+m.boss ? '👑 ' : ''}${esc(m.name)}</span> <span class="small">HP ${m.hp} · 공격 ${m.atk}</span><br>누적 처치 <b>${(d.kills || {})[m.id] || 0}</b>마리 · ${d.firsts[m.id] ? '최초 처치: ' + esc(d.firsts[m.id]) : '아직 아무도 못 잡음'}</div>`); el.appendChild(r); } }
  else { const w = d.info; el.innerHTML = `<div style="line-height:2">☠️ 세계 위협도: <b>${w.threat.toFixed(0)}%</b> (100%가 되면 침공)<br>${w.inv ? `🔥 침공 진행 중: ${w.inv.sp} — ${w.inv.killed}/${w.inv.need}<br>` : ''}${w.buff ? `✨ 축복: 경험치 ×${w.buff.exp}, 드랍 ×${w.buff.drop} (${esc(w.buff.why || '')})<br>` : ''}${w.looted ? '💔 마을이 약탈당해 물가가 올랐어요<br>' : ''}👥 접속자 ${w.online}명<br>🚩 영토 ${Object.keys(defs.claims || {}).length}개<br><br>내 선행 점수: <b>${me.karma}</b> · 사냥 ${me.kills} · 공헌 ${me.contrib}${(me.outlaw || 0) > Date.now() ? `<br><span style="color:#ff5a5a">☠ 현상수배 중 (현상금 ${me.bounty}G)</span>` : ''}</div>`; }
}
// 세계 상태 바
function renderWorldbar() {
  const w = defs.world; if (!w || !me) return; $('#worldbar').classList.remove('hidden'); const now = Date.now();
  if (w.inv) { $('#wbThreat').textContent = '🔥 침공!'; $('#wbI').style.width = clamp(w.inv.killed / w.inv.need * 100, 0, 100) + '%'; $('#wbI').style.background = 'linear-gradient(90deg,#7ee787,#3ab86a)'; $('#wbInfo').textContent = `${w.inv.sp} ${w.inv.killed}/${w.inv.need} · ${Math.max(0, Math.ceil((w.inv.until - now) / 1000))}초`; }
  else { $('#wbThreat').textContent = '☠️ 위협도'; $('#wbI').style.width = w.threat + '%'; $('#wbI').style.background = ''; const parts = [`${Math.floor(w.threat)}%`]; if (w.buff && w.buff.until > now) parts.push(`✨×${w.buff.exp} ${Math.ceil((w.buff.until - now) / 60000)}분`); if (w.looted > now) parts.push('💔 약탈 후유증'); $('#wbInfo').textContent = parts.join(' · '); }
}
setInterval(renderWorldbar, 1000);

// =============== 아이템 획득 로그 ===============
let lootPrev = null, lootGold = null, lootBatch = new Map(), lootT = null;
function invCounts(m) { const c = {}; for (const e of m.inv || []) c[e.id] = (c[e.id] || 0) + e.n; for (const id of Object.values(m.eq || {})) if (id) c[id] = (c[id] || 0) + 1; return c; }
function trackLoot(m) {
  const cur = invCounts(m);
  if (lootPrev) { for (const [id, n] of Object.entries(cur)) { const d = n - (lootPrev[id] || 0); if (d > 0) lootGain(id, d); } if (m.gold > lootGold) lootGain('$gold', m.gold - lootGold); }
  lootPrev = cur; lootGold = m.gold;
}
function lootGain(id, n) {
  const feed = $('#loot'); const it = defs.items[id]; const key = id; let el = feed.querySelector(`[data-k="${CSS.escape(key)}"]`);
  if (el && performance.now() - (+el.dataset.t) < 2500) { el._n += n; el.querySelector('.c').textContent = '×' + el._n; el.dataset.t = performance.now(); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); clearTimeout(el._to); el._to = setTimeout(() => fadeLoot(el), 3500); }
  else { el = document.createElement('div'); el.className = 'li pop'; el.dataset.k = key; el.dataset.t = performance.now(); el._n = n;
    if (id === '$gold') el.innerHTML = `<span class="ic">💰</span><span class="nm" style="color:#ffd45a">골드</span><span class="c">+${n}</span>`;
    else { el.appendChild(itemIcon(id, 24)); el.insertAdjacentHTML('beforeend', `<span class="nm c-${it ? it.rarity : 'common'}">${it ? esc(it.name) : '?'}</span><span class="c">×${n}</span>`); }
    feed.appendChild(el); while (feed.children.length > 7) feed.firstChild.remove(); el._to = setTimeout(() => fadeLoot(el), 3500); }
  if (id === '$gold') { el.querySelector('.c').textContent = '+' + el._n; }
  // 채팅 로그에도 묶어서 기록
  lootBatch.set(id, (lootBatch.get(id) || 0) + n); clearTimeout(lootT);
  lootT = setTimeout(() => { const parts = []; for (const [k, v] of lootBatch) parts.push(k === '$gold' ? `💰 ${v}G` : `${(defs.items[k] || {}).name || '?'} ×${v}`); lootBatch.clear(); const d = document.createElement('div'); d.className = 'loot'; d.textContent = '🎁 획득: ' + parts.join(', '); const log = $('#log'); log.appendChild(d); while (log.children.length > 80) log.firstChild.remove(); log.scrollTop = 1e9; }, 700);
}
function fadeLoot(el) { el.classList.add('out'); setTimeout(() => el.remove(), 500); }

// ===== 배경음악 =====
function pickBgm(boss) {
  if (!me || typeof BGM === 'undefined') return; const S = defs.settings || {}; const z = zoneAt(pos.x, pos.y); let k;
  if (boss) k = S.bgmBoss || 'gen:boss';
  else if (defs.world && defs.world.inv) k = S.bgmInvasion || 'gen:battle';
  else if (z && z.bgm) k = z.bgm;
  else if (z && z.safe) k = S.bgmVillage || 'gen:village';
  else if (darkness() > 0.4) k = S.bgmNight || 'gen:night';
  else k = S.bgmDay || 'gen:field';
  if (k !== 'none' && !k.startsWith('gen:') && !(defs.music || {})[k]) k = 'gen:field';
  BGM.play(k);
}
function bgmBtn() { const b = $('#bMusic'); if (b) b.textContent = BGM.muted ? '🔇' : '🔊'; }
if ($('#bMusic')) { bgmBtn(); $('#bMusic').onclick = () => { BGM.unlock(); BGM.toggleMute(); bgmBtn(); }; }
if ($('#bgmVol')) { $('#bgmVol').value = Math.round(BGM.vol * 100); $('#bgmVol').oninput = e => { BGM.unlock(); BGM.setVolume(e.target.value / 100); if (BGM.muted) { BGM.toggleMute(); bgmBtn(); } }; }
if ($('#bPvp')) $('#bPvp').onclick = () => socket.emit('pvpToggle');
document.addEventListener('pointerdown', () => { if (typeof BGM !== 'undefined') BGM.unlock(); }, { once: true });

function gripOf(it) { return { gx: it.gx == null ? 0 : +it.gx, gy: it.gy == null ? 1 : +it.gy, rot: (+it.grot || 0) * Math.PI / 180, hx: it.hx == null ? 0.12 : +it.hx, hy: it.hy == null ? -0.05 : +it.hy }; }
G.gripOf = gripOf;
