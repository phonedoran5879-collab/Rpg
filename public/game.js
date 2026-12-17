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
function resize() { D = Math.min(2, window.devicePixelRatio || 1); cvs.width = Math.floor(innerWidth * D); cvs.height = Math.floor(innerHeight * D); TS = 16 * Math.max(1, Math.round(SCALE * D)); ctx.imageSmoothingEnabled = false; }
addEventListener('resize', resize); resize();
cvs.addEventListener('wheel', e => { e.preventDefault(); SCALE = clamp(SCALE + (e.deltaY < 0 ? 1 : -1), 1, 6); resize(); }, { passive: false });

// ---------------- 공용 판정 ----------------
const tDef = id => BT[id] || defs.tileDefs[id] || BT.grass || {};
const oDef = id => (id ? (BO[id] || defs.objDefs[id]) : null);
function solidAt(tx, ty) { if (!MAP || tx < 0 || ty < 0 || tx >= MAP.W || ty >= MAP.H) return true; const i = ty * MAP.W + tx; if (tDef(MAP.ground[i]).solid) return true; const o = oDef(MAP.deco[i]); return !!(o && o.solid); }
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
let pvT = 0; setInterval(() => { if (me) return; pvT++; const pc = $('#preview').getContext('2d'); pc.imageSmoothingEnabled = false; pc.clearRect(0, 0, 16, 16); pc.drawImage(ART.human(look(), [0, 2, 3, 1][Math.floor(pvT / 8) % 4], [1, 0, 2, 0][pvT % 4]), 0, 0); }, 150);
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
  if (G.onWelcome) G.onWelcome();
});
socket.on('me', m => { const lvUp = me && m.lv > me.lv; me = m; updateHUD(); if ($('#invWin').classList.contains('show')) renderInv(); if ($('#questWin').classList.contains('show')) renderQuests(); if ($('#skillWin').classList.contains('show')) renderSkills(); skKey = ''; if (shopNpc && shopMode === 'sell') renderShop(); if (G.onMe) G.onMe(); void lvUp; });
socket.on('state', s => {
  wt = s.wt; const seen = new Set();
  for (const a of s.P) { const [sid, name, x, y, dir, mv, hp, mhp, lv, lk, wep, adm, atkT, skin, castT, castSk] = a; seen.add(sid); if (sid === myId) { if (me) { if (hp < me.hp) myHurt = performance.now(); me.hp = hp; } continue; } let p = players.get(sid); if (!p) { p = { x, y }; players.set(sid, p); } if (p.hp != null && hp < p.hp) p.hurtAt = performance.now(); if (castT && castT !== p.castT) { p.castT = castT; p.castAt = performance.now(); p.castSk = castSk; } Object.assign(p, { sid, name, tx: x, ty: y, dir, mv, hp, mhp, lv, look: lk, wep, adm, skin }); if (atkT && atkT !== p.atkT) { p.atkT = atkT; p.swingAt = performance.now(); } }
  for (const k of players.keys()) if (!seen.has(k)) players.delete(k);
  const ms = new Set(); for (const a of s.M) { const [id, d, x, y, hp, dir, mv, agg, atkS, skS] = a; ms.add(id); let m = mons.get(id); if (!m) { m = { x, y, born: performance.now(), atkS, skS }; mons.set(id, m); } if (atkS && atkS !== m.atkS) m.atkAt = performance.now(); if (skS && skS !== m.skS) m.skAt = performance.now(); Object.assign(m, { id, d, tx: x, ty: y, hp, dir, mv, agg, atkS, skS }); }
  for (const k of mons.keys()) if (!ms.has(k)) mons.delete(k);
  projs = s.Pr; drops = s.D;
});
socket.on('left', sid => players.delete(sid));
socket.on('tiles', o => { for (const [i, t] of o.g || []) { MAP.ground[i] = t; miniPix(i); } for (const [i, t] of o.d || []) { MAP.deco[i] = t; miniPix(i); } });
socket.on('meta', o => { if (o.m) MAP.meta[o.i] = o.m; else delete MAP.meta[o.i]; });
socket.on('map', m => { MAP = m; buildMini(); });
socket.on('defs', o => { defs[o.k] = o.v; if (o.k === 'tileDefs' || o.k === 'objDefs') setTimeout(buildMini, 300); if (o.k === 'settings') { document.title = defs.settings.worldName; } if (G.onDefs) G.onDefs(o.k); });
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
  else if (f.t === 'die') { const d = defs.monDefs[f.d]; const da = d && d.anims && d.anims.die; if (da) ghosts.push({ a: da, x: f.x, y: f.y + 0.45, t0: now, w: (+d.size || 1) * (da.sc || 1), flip: d.faceLeft ? f.dir > 0 : f.dir < 0 }); else burst(f.x, f.y, ['#ffffff', '#d8d0ff', '#a898d8'], 14 * (f.size || 1)); }
  else if (f.t === 'lvl') { fxs.push({ x: f.x, y: f.y - 1, text: 'LEVEL UP!', col: '#ffd45a', t0: now, big: 1 }); burst(f.x, f.y, ['#ffd45a', '#fff0a0', '#ffffff'], 40); }
  else if (f.t === 'claw') burst(f.x, f.y - 0.3, ['#ff5a5a', '#ff9a9a'], 6);
  else if (f.t === 'chest') burst(f.x, f.y, ['#ffd45a', '#fff0a0'], 20);
});

// ---------------- 이펙트 ----------------
let shake = 0;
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
  if (e.key === 'Escape') { for (const w of document.querySelectorAll('.win.show')) w.classList.remove('show'); shopNpc = null; $('#chatIn').blur(); if (G.cancelTool) G.cancelTool(); return; }
  if (typing()) return;
  keys[e.code] = true;
  if (e.code === 'Space') { e.preventDefault(); attack(); }
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyI') toggleWin('invWin', renderInv);
  if (e.code === 'KeyQ') toggleWin('questWin', renderQuests);
  if (e.code === 'KeyM') { miniMode = (miniMode + 1) % 3; $('#mini').classList.toggle('hidden', miniMode === 0); }
  if (e.code === 'Backquote' && G.toggleAdmin) G.toggleAdmin();
  const SK = { KeyZ: 0, KeyX: 1, KeyC: 2, KeyV: 3 }; if (e.code in SK) castSkill(SK[e.code]);
  if (e.code === 'KeyK') toggleWin('skillWin', renderSkills);
  if (/^Digit[1-5]$/.test(e.code)) { const h = hotbarItems()[+e.code.slice(5) - 1]; if (h) socket.emit('useItem', { slot: h.slot }); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
function screenToWorld(sx, sy) { return { x: (sx * D - cvs.width / 2) / TS + cam.x, y: (sy * D - cvs.height / 2) / TS + cam.y }; }
G.screenToWorld = screenToWorld;
cvs.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; if (G.tool && G.toolMove) G.toolMove(screenToWorld(e.clientX, e.clientY), e); });
cvs.addEventListener('mousedown', e => {
  if (!me) return; mouse.down = true; const w = screenToWorld(e.clientX, e.clientY);
  if (G.tool && G.toolDown) { G.toolDown(w, e); return; }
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
let mouseSeen = 0; cvs.addEventListener('mousemove', () => mouseSeen = performance.now());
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
    if (o && o.kind === 'chest') { bd = d; best = { t: 'chest', i }; }
    else if (mt && mt.text) { bd = d; best = { t: 'sign', text: mt.text }; }
  }
  if (!best) return toast('주변에 상호작용할 것이 없어요');
  if (best.t === 'npc') openNpc(best.n);
  else if (best.t === 'chest') socket.emit('openChest', { i: best.i });
  else if (best.t === 'sign') { $('#signText').textContent = best.text; openWin('signWin'); }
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
$('#bHelp').onclick = () => toggleWin('helpWin'); $('#bSkill').onclick = () => toggleWin('skillWin', renderSkills);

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
const EFF = { heal: '체력 회복', buff_atk: '공격력 버프', buff_spd: '속도 버프', home: '마을 귀환', exp: '경험치 획득', full: '완전 회복' };
function itemTip(id) {
  const it = defs.items[id]; if (!it) return '알 수 없는 아이템';
  const L = [`<b class="c-${it.rarity}">${esc(it.name)}</b> <span class="small">${RAR[it.rarity] || ''} ${TYPE[it.type] || ''}</span>`];
  if (+it.atk) L.push(`⚔️ 공격 ${it.atk > 0 ? '+' : ''}${it.atk}`); if (+it.def) L.push(`🛡️ 방어 ${it.def > 0 ? '+' : ''}${it.def}`); if (+it.hp) L.push(`❤️ 최대체력 +${it.hp}`); if (+it.spd) L.push(`👟 속도 +${it.spd}`);
  if (+it.ranged) L.push('🏹 원거리 공격'); if (+it.cd) L.push(`⏱️ 공격 간격 ${it.cd}ms`);
  if (it.type === 'consumable') L.push(`✨ ${EFF[it.effect || 'heal'] || ''}${+it.heal ? ' ' + it.heal : ''}`);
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
function renderQuests() {
  const el = $('#questList'); el.innerHTML = ''; let any = false;
  for (const [nid, q] of Object.entries(me.quests || {})) { const n = defs.npcs[nid]; if (!n || !n.quest) continue; any = true; const Q = n.quest; const m = defs.monDefs[Q.mon];
    el.insertAdjacentHTML('beforeend', `<div class="card"><div class="info"><b>${esc(n.name)}</b><div class="s">${esc(Q.text || '')}</div><div>${q.done ? '✅ 완료' : `${m ? esc(m.name) : '?'} ${q.n || 0} / ${Q.count}${(q.n || 0) >= Q.count ? ' — 보고하러 가자!' : ''}`}</div></div></div>`); }
  if (!any) el.innerHTML = '<div class="small">진행 중인 퀘스트가 없어요. 머리 위에 ❗가 뜬 NPC를 찾아보세요.</div>';
}

// ---------------- NPC 대화 / 상점 ----------------
let dlgLine = 0, dlgNpc = null, shopMode = 'buy', typeT = null;
function openNpc(n) {
  dlgNpc = n; dlgLine = 0; shopNpc = null; $('#shopList').innerHTML = ''; $('#dlgName').textContent = n.name;
  const pc = $('#dlgPic').getContext('2d'); pc.imageSmoothingEnabled = false; pc.clearRect(0, 0, 16, 16); const im = ART.src(n.img, 'npc', 0, 0); if (im) { const s = Math.min(16 / im.width, 16 / im.height); pc.drawImage(im, (16 - im.width * s) / 2, (16 - im.height * s) / 2, im.width * s, im.height * s); }
  showLine(); openWin('dlgWin');
}
function typeText(t) { const el = $('#dlgText'); clearInterval(typeT); let i = 0; el.textContent = ''; typeT = setInterval(() => { i += 2; el.textContent = t.slice(0, i); if (i >= t.length) clearInterval(typeT); }, 25); }
function showLine() {
  const n = dlgNpc; const lines = n.lines && n.lines.length ? n.lines : ['…']; typeText(lines[dlgLine % lines.length]);
  const b = $('#dlgBtns'); b.innerHTML = '';
  const btn = (t, f) => { const x = document.createElement('button'); x.textContent = t; x.onclick = f; b.appendChild(x); };
  if (lines.length > 1) btn('💬 다음 대화', () => { dlgLine++; showLine(); });
  if (n.shop && n.shop.length) { btn('🛒 구매', () => { shopNpc = n; shopMode = 'buy'; renderShop(); }); btn('💰 판매', () => { shopNpc = n; shopMode = 'sell'; renderShop(); }); }
  if (n.quest) { const q = me.quests[n.id]; const Q = n.quest; const m = defs.monDefs[Q.mon];
    if (!q) btn('📜 퀘스트 받기', () => { typeText(`${Q.text || '부탁이 있네.'}\n\n목표: ${m ? m.name : '?'} ${Q.count}마리\n보상: ${rewardText(Q)}`); b.querySelectorAll('button').forEach(x => { if (x.textContent.includes('퀘스트')) { x.textContent = '✅ 수락하기'; x.onclick = () => { socket.emit('quest', { npc: n.id }); setTimeout(() => openNpc(n), 200); }; } }); });
    else if (q.done) btn('📜 (완료한 퀘스트)', () => typeText('정말 고마웠네!'));
    else if ((q.n || 0) >= Q.count) btn('🏆 보상 받기', () => { socket.emit('quest', { npc: n.id }); typeText('훌륭하군! 약속한 보상일세.'); setTimeout(() => showLineBtns(), 300); });
    else btn(`📜 진행 중 (${q.n || 0}/${Q.count})`, () => typeText(`${m ? m.name : '?'}을(를) ${Q.count - (q.n || 0)}마리 더 부탁하네.`));
  }
  btn('👋 닫기', () => { $('#dlgWin').classList.remove('show'); shopNpc = null; });
}
function showLineBtns() { if (dlgNpc) { const l = dlgLine; showLine(); dlgLine = l; } }
function rewardText(Q) { const r = []; if (Q.rItem && defs.items[Q.rItem]) r.push(defs.items[Q.rItem].name); if (+Q.rGold) r.push(Q.rGold + 'G'); if (+Q.rExp) r.push('EXP ' + Q.rExp); return r.join(', ') || '감사의 마음'; }
function renderShop() {
  const el = $('#shopList'); el.innerHTML = ''; const n = shopNpc; if (!n) return;
  if (shopMode === 'buy') for (const id of n.shop) { const it = defs.items[id]; if (!it) continue; const r = document.createElement('div'); r.className = 'shopRow'; r.appendChild(itemIcon(id)); r.insertAdjacentHTML('beforeend', `<span class="nm c-${it.rarity}">${esc(it.name)}</span><span>💰${it.price}</span>`); const b = document.createElement('button'); b.textContent = '구매'; b.onclick = () => socket.emit('buy', { npc: n.id, item: id }); r.appendChild(b); tipOn(r, id); el.appendChild(r); }
  else { if (!me.inv.length) el.innerHTML = '<div class="small">팔 물건이 없어요</div>'; me.inv.forEach((e, i) => { const it = defs.items[e.id]; const r = document.createElement('div'); r.className = 'shopRow'; r.appendChild(itemIcon(e.id)); r.insertAdjacentHTML('beforeend', `<span class="nm">${it ? esc(it.name) : '?'} ${e.n > 1 ? 'x' + e.n : ''}</span><span>💰${Math.floor((it ? it.price : 0) / 2)}</span>`); const b = document.createElement('button'); b.textContent = '판매'; b.onclick = () => socket.emit('sell', { npc: n.id, slot: i }); r.appendChild(b); el.appendChild(r); }); }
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
function buildMini() { if (!MAP) return; for (const k in avgCol) if (!k.startsWith('t:') || !BT[k.slice(2)]) delete avgCol[k]; const [c, x] = ART.cv(MAP.W, MAP.H); miniBase = c; miniData = x.createImageData(MAP.W, MAP.H); for (let i = 0; i < MAP.W * MAP.H; i++) miniPix(i, true); x.putImageData(miniData, 0, 0); }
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
    if (now - (swing ? swing.t : 0) > 250) { if (Math.abs(vx) > Math.abs(vy)) pos.dir = vx < 0 ? 1 : 2; else pos.dir = vy < 0 ? 3 : 0; }
  }
  if (now - lastSend > 66) { const k = pos.x.toFixed(2) + pos.y.toFixed(2) + pos.dir + pos.moving; if (k !== lastSent) { socket.emit('move', { x: pos.x, y: pos.y, dir: pos.dir, mv: pos.moving ? 1 : 0 }); lastSent = k; } lastSend = now; }
  const k = Math.min(1, dt * 12);
  for (const p of players.values()) { p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; }
  for (const m of mons.values()) { if (Math.hypot(m.tx - m.x, m.ty - m.y) > 4) { m.x = m.tx; m.y = m.ty; } m.x += (m.tx - m.x) * k; m.y += (m.ty - m.y) * k; }
  cam.x += (pos.x - cam.x) * Math.min(1, dt * 10); cam.y += (pos.y - 0.3 - cam.y) * Math.min(1, dt * 10);
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 9 * dt; if (p.life <= 0) parts.splice(i, 1); }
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
  ctx.save(); if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * D, (Math.random() - 0.5) * shake * D);
  const f4 = Math.floor(now / 250), f2 = Math.floor(now / 500);
  const x0 = Math.floor(cam.x - W / 2 / TS) - 1, x1 = Math.ceil(cam.x + W / 2 / TS) + 1, y0 = Math.floor(cam.y - H / 2 / TS) - 1, y1 = Math.ceil(cam.y + H / 2 / TS) + 3;
  const ox = Math.round(cvs.width / 2 - cam.x * TS), oy = Math.round(cvs.height / 2 - cam.y * TS);
  const lights = [];
  // 지형
  for (let ty = Math.max(0, y0); ty <= Math.min(MAP.H - 1, y1); ty++) for (let tx = Math.max(0, x0); tx <= Math.min(MAP.W - 1, x1); tx++) {
    const i = ty * MAP.W + tx, id = MAP.ground[i]; let im;
    if (BT[id]) im = ART.tile(id, (ART.hashi(tx, ty, 7) * 4) | 0, id === 'swamp' || id === 'void' ? f2 : f4);
    else { const d = defs.tileDefs[id]; im = d ? (d.anims && d.anims.idle ? animSrc(d.anims.idle, now + (tx * 37 + ty * 91) % 400) : ART.src(d.img)) : null; if (d && +d.light) lights.push([tx + 0.5, ty + 0.5, 2, '#ffd27a']); }
    const sx = ox + tx * TS, sy = oy + ty * TS;
    if (im) ctx.drawImage(im, sx, sy, TS, TS); else { ctx.fillStyle = '#555'; ctx.fillRect(sx, sy, TS, TS); }
    if (id === 'water' || id === 'deep') { const e = 2 * Math.max(1, Math.round(TS / 24)); ctx.fillStyle = 'rgba(220,245,255,0.55)';
      const g = (x, y) => (x < 0 || y < 0 || x >= MAP.W || y >= MAP.H) ? 1 : WATERY[MAP.ground[y * MAP.W + x]];
      if (!g(tx, ty - 1)) ctx.fillRect(sx, sy, TS, e); if (!g(tx, ty + 1)) ctx.fillRect(sx, sy + TS - e, TS, e); if (!g(tx - 1, ty)) ctx.fillRect(sx, sy, e, TS); if (!g(tx + 1, ty)) ctx.fillRect(sx + TS - e, sy, e, TS); }
    if (id === 'deep' && WATERY[MAP.ground[i - MAP.W]] && MAP.ground[i - MAP.W] === 'water') { ctx.fillStyle = 'rgba(30,70,140,0.5)'; ctx.fillRect(sx, sy, TS, 2 * D); }
    if (id === 'lava' && (tx + ty) % 2 === 0) lights.push([tx + 0.5, ty + 0.5, 1.6, '#ff7a2a']);
  }
  // 정렬 그리기 목록
  const list = [];
  for (let ty = Math.max(0, y0); ty <= Math.min(MAP.H - 1, y1); ty++) for (let tx = Math.max(0, x0); tx <= Math.min(MAP.W - 1, x1); tx++) {
    const i = ty * MAP.W + tx, o = MAP.deco[i]; if (!o) continue; const od = oDef(o); if (!od) continue;
    if (+od.light) lights.push([tx + 0.5, ty + 0.3, [0, 2.2, 3.4, 5][+od.light] || 2.2, o === 'portal' ? '#b06bff' : o === 'crystal' ? '#5ae0ff' : '#ffc46a']);
    list.push({ y: ty + 0.99, f: () => {
      if (BO[o]) { let k = o; if (o === 'chest' && me.opened && me.opened[i]) k = 'chest_open'; const im = ART.obj(k, f4); const tall = ART.TALL[o]; ctx.drawImage(im, ox + tx * TS, oy + (ty - (tall ? 1 : 0)) * TS, TS, tall ? TS * 2 : TS); if (o === 'tallgrass' || o === 'flowers') { } }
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
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; const k = (now - r.t0) / r.dur; if (k >= 1) { rings.splice(i, 1); continue; } const [sx, sy] = W2S(r.x, r.y);
    if (r.warn) { ctx.fillStyle = `rgba(255,40,40,${0.15 + 0.2 * Math.abs(Math.sin(now / 80))})`; ctx.beginPath(); ctx.ellipse(sx, sy, r.r * TS, r.r * TS * 0.75, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 2 * D; ctx.stroke(); ctx.fillStyle = 'rgba(255,60,60,0.35)'; ctx.beginPath(); ctx.ellipse(sx, sy, r.r * TS * k, r.r * TS * 0.75 * k, 0, 0, 7); ctx.fill(); }
    else { ctx.strokeStyle = r.col; ctx.globalAlpha = 1 - k; ctx.lineWidth = 4 * D * (1 - k) + D; ctx.beginPath(); ctx.ellipse(sx, sy, r.r * TS * (0.3 + k * 0.7), r.r * TS * 0.75 * (0.3 + k * 0.7), 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; } }
  for (let i = ghosts.length - 1; i >= 0; i--) { const g = ghosts[i]; const t = now - g.t0; if (t > animDur(g.a) || t > 6000) { ghosts.splice(i, 1); continue; } const im = animSrc(g.a, t, false); if (!im) continue;
    if (g.center) { const iw = im.width || im.naturalWidth, ih = im.height || im.naturalHeight; const w = g.w * TS, h = w * ih / iw; const [sx, sy] = W2S(g.x, g.y); ctx.save(); ctx.translate(sx, sy); if (g.rot) ctx.rotate(g.rot); if (g.flip) ctx.scale(-1, 1); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore(); }
    else drawSprite(im, g.x, g.y, g.w * TS, { flip: g.flip }); }
  // 파티클
  for (const p of parts) { const [sx, sy] = W2S(p.x, p.y); ctx.fillStyle = p.col; const s = p.sz * TS / 16 * 1.5; ctx.fillRect(sx - s / 2, sy - s / 2, s, s); }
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
  drawWeather(now, dt_);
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
    if (swinging && !(mine && sw.ranged)) { const k = (now - sw.t) / 220; const base = Math.atan2(sw.ay, sw.ax); ctx.rotate(base - 1.3 + k * 2.6 + Math.PI / 4); ctx.drawImage(wim, 0, -TS * 0.75, TS * 0.75, TS * 0.75); }
    else { const fl = p.dir === 1; ctx.scale(fl ? -1 : 1, 1); ctx.drawImage(wim, TS * 0.12, -TS * 0.55, TS * 0.5, TS * 0.5); }
    ctx.restore(); };
  if (p.dir === 3) drawW();
  const iw = im.width || im.naturalWidth || 16, ih = im.height || im.naturalHeight || 16; const r = drawSprite(im, p.x, p.y + 0.45, TS * (skin ? (+skin.size || 1) * Math.min(1, iw / ih) * 1.15 : 1), { alpha: p.god ? 0.75 : 1, flip });
  if (p.dir !== 3) drawW();
  if (wsw && sw && now - sw.t < animDur(wsw) && !(mine && sw.ranged)) { const swi = animSrc(wsw, now - sw.t, false); if (swi) { const [sx, sy] = W2S(p.x + sw.ax * 0.7, p.y - 0.1 + sw.ay * 0.7); const w = TS * 1.6 * (wsw.sc || 1), h = w * (swi.height || swi.naturalHeight) / (swi.width || swi.naturalWidth); ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan2(sw.ay, sw.ax)); ctx.drawImage(swi, -w / 2, -h / 2, w, h); ctx.restore(); } }
  else if (swinging && !(mine && sw.ranged)) { const k = (now - sw.t) / 220; const [sx, sy] = W2S(p.x, p.y - 0.1); const base = Math.atan2(sw.ay, sw.ax); ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`; ctx.lineWidth = TS * 0.12; ctx.beginPath(); ctx.arc(sx, sy, TS * 0.9, base - 0.9, base - 0.9 + 1.8 * Math.min(1, k * 1.6)); ctx.stroke(); }
  if (r) tags.push(() => { const [sx] = W2S(p.x, 0); label(`${p.adm ? '👑' : ''}${p.name} Lv.${p.lv}`, sx, r.sy - 4 * D, mine ? '#ffd45a' : p.adm ? '#ffb23a' : '#ffffff', 9); if (!mine && p.hp < p.mhp) hpBar(sx, r.sy - 2 * D + 2 * D, TS * 0.8, p.hp / p.mhp, '#4ad86a');
    const b = bubbles.get(p.sid); if (b && b.until > now) { ctx.font = `${11 * D}px Galmuri11, sans-serif`; const tw = Math.min(ctx.measureText(b.text).width, 220 * D); const bx = sx - tw / 2 - 6 * D, by = r.sy - 34 * D; ctx.fillStyle = '#fffffff0'; ctx.fillRect(bx, by, tw + 12 * D, 18 * D); ctx.fillStyle = '#1a1424'; ctx.textAlign = 'center'; ctx.fillText(b.text.length > 30 ? b.text.slice(0, 30) + '…' : b.text, sx, by + 13 * D); } });
}
function drawNpc(n, now) {
  const bob = Math.floor(now / 600 + n.x) % 2; const NA = n.anims || {}; const talking = dlgNpc === n && $('#dlgWin').classList.contains('show'); const im = (talking && NA.talk) ? animSrc(NA.talk, now) : NA.idle ? animSrc(NA.idle, now + n.x * 97) : ART.src(n.img, 'npc', 0, 0); shadow(n.x + 0.5, n.y + 0.92, 0.32);
  const r = drawSprite(im, n.x + 0.5, n.y + 0.95 - bob * 0.03, TS, { sq: n.img && n.img.startsWith('b:') ? 0 : bob * 0.03 });
  if (!r) return;
  tags.push(() => { const [sx] = W2S(n.x + 0.5, 0); label(n.name, sx, r.sy - 4 * D, '#7ee7ff', 9);
    let mark = ''; if (n.quest) { const q = me.quests[n.id]; if (!q) mark = '❗'; else if (!q.done && (q.n || 0) >= n.quest.count) mark = '❓'; } if (!mark && n.shop && n.shop.length) mark = '💰';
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
let flashT = 0, dt_ = 0;

// 존 배너 & 보스바
let zoneT = 0;
setInterval(() => {
  if (!me) return; const z = zoneAt(pos.x, pos.y); const id = z ? z.id : null;
  if (id !== curZone) { curZone = id; if (z) { const b = $('#zoneBanner'); b.querySelector('.t').textContent = z.name; b.querySelector('.t').style.color = z.color; b.querySelector('.s').textContent = (z.sub || '') + (z.safe ? ' 🛡️ 안전 구역' : ''); b.style.opacity = 1; clearTimeout(zoneT); zoneT = setTimeout(() => b.style.opacity = 0, 2600); } $('#hZone').textContent = z ? '· ' + z.name : ''; }
  let boss = null, bd = 16; for (const m of mons.values()) { const d = defs.monDefs[m.d]; if (d && +d.boss) { const dd = Math.hypot(m.x - pos.x, m.y - pos.y); if (dd < bd) { bd = dd; boss = m; } } }
  const bb = $('#bossbar'); if (boss) { const d = defs.monDefs[boss.d]; bb.style.display = 'block'; $('#bossName').textContent = '👑 ' + d.name + `  ${boss.hp} / ${d.hp}`; $('#bossI').style.width = clamp(boss.hp / d.hp * 100, 0, 100) + '%'; } else bb.style.display = 'none';
  updateHUDBuffs();
}, 300);
function updateHUDBuffs() { if (!me) return; const b = []; const now = Date.now(); if (me.buffs.atk > now) b.push(`💪공격↑ ${Math.ceil((me.buffs.atk - now) / 1000)}s`); if (me.buffs.spd > now) b.push(`💨속도↑ ${Math.ceil((me.buffs.spd - now) / 1000)}s`); if (me.god) b.push('😇무적·벽통과'); $('#buffs').textContent = b.join(' '); }

// 메인 루프
let lastT = performance.now(), miniT = 0;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; dt_ = dt;
  update(dt, now); render(now);
  if (now - miniT > 250) { miniT = now; drawMini(); }
  if (me && now - (G._skT || 0) > 100) { G._skT = now; renderSkillbar(); }
}
requestAnimationFrame(loop);
