// =============================================================
//  운영자 제작 모드 (실시간 월드 제작 도구)
// =============================================================
(() => {
  const S = G.socket, defs = G.defs, esc = G.esc, $ = s => document.querySelector(s);
  let open = false, tab = 'tile', brush = 1, mode = 'brush', selTile = 'grass', selObj = 'tree';
  let hover = null, drag = null, pending = { g: new Map(), d: new Map() };
  const chestCfg = { items: [], gold: 0, key: '' }; const spawnCfg = { r: 4, max: 3, respawn: 15, n: 1 };
  const zoneCfg = { name: '새로운 땅', sub: '', color: '#ffd45a', safe: 0 };
  let portalTwoWay = true; zoneCfg.pvp = 0;

  // ---------- 로그인 / 토글 ----------
  G.toggleAdmin = () => {
    if (!G.me) return;
    if (!G.me.admin) { $('#adminLoginWin').classList.add('show'); $('#admPw').focus(); return; }
    open = !open; $('#admin').classList.toggle('show', open); if (!open) setTool(null); else renderTab();
  };
  $('#bAdmin').onclick = G.toggleAdmin;
  const tryLogin = () => S.emit('adminLogin', $('#admPw').value);
  $('#admPwBtn').onclick = tryLogin; $('#admPw').addEventListener('keydown', e => { if (e.key === 'Enter') tryLogin(); });
  S.on('adminRes', r => { if (r.ok) { $('#adminLoginWin').classList.remove('show'); $('#admPw').value = ''; G.toast('👑 운영자 모드 활성화! 이제 월드를 만들 수 있어요', '#ffd45a'); setTimeout(() => { open = true; $('#admin').classList.add('show'); renderTab(); }, 100); } else $('#admPwErr').textContent = r.msg; });
  S.on('created', c => { G.toast('✅ 저장됨'); });
  G.onDefs = k => { if (!open) return; const rel = { tile: ['tileDefs', 'tileOver'], obj: ['objDefs', 'items', 'objOver'], mon: ['monDefs', 'items', 'spawns'], item: ['items'], skill: ['skills'], skin: ['skins'], craft: ['recipes', 'projects', 'claims', 'items'], npc: ['npcs', 'items', 'monDefs'], zone: ['spawns', 'zones', 'monDefs'], world: ['settings'], sheet: [] }[tab] || []; if (rel.includes(k) && G.renderList) G.renderList(); };
  G.onMe = () => { };

  // ---------- 탭 ----------
  const TABS = [['tile', '🖌️ 타일'], ['obj', '🌲 오브젝트'], ['mon', '👾 몬스터'], ['item', '⚔️ 아이템'], ['skill', '✨ 스킬'], ['skin', '🧍 캐릭터'], ['craft', '🔨 제작·프로젝트'], ['npc', '🧙 NPC'], ['zone', '📍 스폰·구역'], ['world', '🌦️ 월드'], ['sheet', '💾 시트·백업']];
  function renderTabs() { const t = $('#admTabs'); t.innerHTML = ''; for (const [k, n] of TABS) { const b = document.createElement('button'); b.textContent = n; if (k === tab) b.className = 'on'; b.onclick = () => { tab = k; setTool(null); renderTab(); }; t.appendChild(b); } const u = btn('↶', () => S.emit('adm', { op: 'undo' })); u.title = '되돌리기 (Ctrl+Z)'; const r2 = btn('↷', () => S.emit('adm', { op: 'redo' })); r2.title = '다시 실행 (Ctrl+Y)'; t.appendChild(u); t.appendChild(r2); t.appendChild(h(`<span id="admHist" class="small" style="align-self:center">↶${hist.u} ↷${hist.r}</span>`)); const c = document.createElement('button'); c.textContent = '✕'; c.className = 'danger'; c.onclick = () => G.toggleAdmin(); t.appendChild(c); }
  function renderTab() { renderTabs(); G.renderList = null; const b = $('#admBody'); b.innerHTML = ''; ({ tile: tabTile, obj: tabObj, mon: tabMon, item: tabItem, skill: tabSkill, skin: tabSkin, craft: tabCraft, npc: tabNpc, zone: tabZone, world: tabWorld, sheet: tabSheet })[tab](b); }
  function setTool(t, desc) { G.tool = t; drag = null; $('#admTool').textContent = t ? '🔧 ' + (desc || t.type) + '  (Esc: 취소)' : '도구 없음 — 맵 클릭은 공격'; $('#c').style.cursor = t ? 'cell' : 'crosshair'; }
  G.cancelTool = () => setTool(null);
  let hist = { u: 0, r: 0 };
  S.on('history', x => { hist = x; const el = $('#admHist'); if (el) el.textContent = `↶${x.u} ↷${x.r}`; });
  addEventListener('keydown', e => {
    if (!G.me || !G.me.admin) return; const a = document.activeElement; if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return;
    if (!(e.ctrlKey || e.metaKey)) return; const pnl = document.querySelector('#admin'); if (!pnl || !pnl.classList.contains('show')) return; const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); S.emit('adm', { op: 'undo' }); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); S.emit('adm', { op: 'redo' }); }
  });
  const h = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };
  const btn = (txt, fn, cls) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = fn; if (cls) b.className = cls; return b; };
  const opt = (v, t, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(t)}</option>`;
  const itemOpts = (sel, none = '(없음)') => opt('', none) + Object.values(defs.items).map(i => opt(i.id, i.name, i.id === sel)).join('');
  // 목록 편집기: 행마다 [선택상자 + 숫자 칸들]
  function rowsEditor(list, mkOpts, fields, addLabel) {
    const box = h('<div></div>'), rows = h('<div></div>'); box.appendChild(rows);
    const add = (e = {}) => { const r = h(`<div class="dropRow"><select class="rid" style="flex:1">${mkOpts(e.id)}</select>${fields.map(f => f.chk ? `<label class="small"><input type="checkbox" class="f_${f.k}" ${e[f.k] ? 'checked' : ''}>${f.l}</label>` : `<input type="number" class="f_${f.k}" value="${e[f.k] != null ? e[f.k] : f.d}" step="${f.step || 1}" style="width:${f.w || 50}px" title="${f.l}">${f.l}`).join('')}<button>✕</button></div>`); r.querySelector('button').onclick = () => r.remove(); rows.appendChild(r); };
    for (const e of list || []) add(e); box.appendChild(btn(addLabel || '+ 추가', () => add()));
    box.value = () => [...rows.children].map(r => { const o = { id: r.querySelector('.rid').value }; for (const f of fields) { const el = r.querySelector('.f_' + f.k); o[f.k] = f.chk ? (el.checked ? 1 : 0) : +el.value; } return o; }).filter(o => o.id);
    return box;
  }
  function stationOpts(sel) { const L = [['', '어디서나']]; for (const [k, d] of Object.entries(G.BO)) if (d.kind === 'station' || k === 'campfire') L.push([k, d.n + ' 근처']); for (const d of Object.values(defs.objDefs)) if (d.kind === 'station' || d.kind === 'heal') L.push([d.id, '⭐ ' + d.n + ' 근처']); return L.map(([v, t]) => opt(v, t, v === (sel || ''))).join(''); }
  function musicOpts(sel, none) { return (none ? opt('', none, !sel) : '') + opt('none', '🔇 음악 없음', sel === 'none') + [['field', '필드'], ['village', '마을'], ['night', '밤'], ['battle', '전투·침공'], ['boss', '보스']].map(([k, n]) => opt('gen:' + k, '🎼 기본 곡: ' + n, sel === 'gen:' + k)).join('') + Object.values(defs.music || {}).map(m => opt(m.id, '🎵 ' + m.name, sel === m.id)).join(''); }
  const monOpts = (sel, none) => (none ? opt('', none) : '') + Object.values(defs.monDefs).map(m => opt(m.id, m.name, m.id === sel)).join('');

  // ---------- 이미지 처리 (사진 → 도트) ----------
  function processImage(orig, o) {
    const max = o.size; let w = orig.naturalWidth || orig.width, hh = orig.naturalHeight || orig.height; const sc = Math.min(1, max / Math.max(w, hh));
    let src = orig, cw = w, ch = hh; while (cw * 0.5 > w * sc) { const [c, x] = ART.cv(Math.round(cw * 0.5), Math.round(ch * 0.5)); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); src = c; cw = c.width; ch = c.height; }
    const tw = Math.max(1, Math.round(w * sc)), th = Math.max(1, Math.round(hh * sc)); const pad = o.ol ? 1 : 0;
    const [c, x] = ART.cv(tw + pad * 2, th + pad * 2); x.imageSmoothingEnabled = sc < 1; x.imageSmoothingQuality = 'high'; x.drawImage(src, pad, pad, tw, th);
    const id = x.getImageData(0, 0, c.width, c.height), d = id.data, W = c.width, H = c.height;
    if (o.bg) {
      const at = (X, Y) => (Y * W + X) * 4; const corners = [[pad, pad], [W - 1 - pad, pad], [pad, H - 1 - pad], [W - 1 - pad, H - 1 - pad]]; const ref = [0, 0, 0]; for (const [X, Y] of corners) { const i = at(X, Y); ref[0] += d[i] / 4; ref[1] += d[i + 1] / 4; ref[2] += d[i + 2] / 4; }
      const near = i => Math.abs(d[i] - ref[0]) + Math.abs(d[i + 1] - ref[1]) + Math.abs(d[i + 2] - ref[2]) < 90 || d[i + 3] < 30;
      const seen = new Uint8Array(W * H), q = []; for (let X = 0; X < W; X++) q.push([X, 0], [X, H - 1]); for (let Y = 0; Y < H; Y++) q.push([0, Y], [W - 1, Y]);
      while (q.length) { const [X, Y] = q.pop(); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const k = Y * W + X; if (seen[k]) continue; seen[k] = 1; const i = k * 4; if (!near(i)) continue; d[i + 3] = 0; q.push([X + 1, Y], [X - 1, Y], [X, Y + 1], [X, Y - 1]); }
    }
    if (o.raw) { x.putImageData(id, 0, 0); return c; }
    for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i + 3] < 110 ? 0 : 255; if (o.post) for (let k = 0; k < 3; k++) d[i + k] = Math.round(d[i + k] / 51) * 51; }
    x.putImageData(id, 0, 0); if (pad) ART.outline(c);
    return c.toDataURL('image/png');
  }
  // 여러 프레임을 같은 기준으로 여백 자르기 (애니메이션이 흔들리지 않게)
  function scaleCanvas(orig, max) { let w = orig.naturalWidth || orig.width, hh = orig.naturalHeight || orig.height; const sc = Math.min(1, max / Math.max(w, hh)); let src = orig, cw = w, ch = hh; while (cw * 0.5 > w * sc) { const [c, x] = ART.cv(Math.round(cw * 0.5), Math.round(ch * 0.5)); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); src = c; cw = c.width; ch = c.height; } const [c, x] = ART.cv(Math.max(1, Math.round(w * sc)), Math.max(1, Math.round(hh * sc))); x.imageSmoothingEnabled = sc < 1; x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return c; }
  function processBatch(imgs, o) {
    if (!o.trim || !imgs.length) return imgs.map(im => processImage(im, o));
    const big = Math.min(512, o.size * 6); const cs = imgs.map(im => { const c = scaleCanvas(im, big); if (o.bg) { const t = processImage(c, { size: big, bg: true, raw: true }); return t; } return c; });
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (const c of cs) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 110) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 < 0) return imgs.map(im => processImage(im, o));
    return cs.map(c => { const [k, kx] = ART.cv(x1 - x0 + 1, y1 - y0 + 1); kx.drawImage(c, -x0, -y0); return processImage(k, Object.assign({}, o, { bg: false })); });
  }
  const loadImg = f => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = typeof f === 'string' ? f : URL.createObjectURL(f); });
  function sliceSheet(im, cols, rows) { const cw = Math.floor(im.naturalWidth / cols), ch = Math.floor(im.naturalHeight / rows); const out = []; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const [c, cx] = ART.cv(cw, ch); cx.drawImage(im, x * cw, y * ch, cw, ch, 0, 0, cw, ch); const d = cx.getImageData(0, 0, cw, ch).data; let op = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 30) op++; if (op > 2) out.push(c); } return out; }

  // ---------- 애니메이션 프레임 편집기 ----------
  const SLOT_NM = { idle: '가만히', walk: '걷기', attack: '공격 모션', hurt: '맞을 때', die: '쓰러질 때', skill: '스킬 쓸 때', cast: '스킬 시전', idle_up: '가만히 (뒷모습)', walk_up: '걷기 (뒷모습)', attack_up: '공격 (뒷모습)', idle_down: '가만히 (앞모습)', walk_down: '걷기 (앞모습)', attack_down: '공격 (앞모습)', swing: '휘두르기 이펙트', proj: '날아가는 투사체', hit: '타격 이펙트', icon: '반짝이는 아이콘', effect: '터지는 이펙트', talk: '대화 중' };
  const LOOPS = { idle: 1, walk: 1, talk: 1, proj: 1, icon: 1, idle_up: 1, walk_up: 1, idle_down: 1, walk_down: 1 };
  const previews = new Set();
  setInterval(() => { const now = performance.now(); for (const pv of previews) { if (!pv.cv.isConnected) { previews.delete(pv); continue; } const a = pv.get(); const x = pv.cv.getContext('2d'); x.clearRect(0, 0, 32, 32); if (!a.f.length) continue; const im = G.animSrc(a, now % Math.max(1, G.animDur(a) + (a.loop ? 0 : 500)), a.loop ? true : false); if (!im) continue; const iw = im.width || im.naturalWidth, ih = im.height || im.naturalHeight; const k = Math.min(32 / iw, 32 / ih); x.imageSmoothingEnabled = false; x.drawImage(im, (32 - iw * k) / 2, (32 - ih * k) / 2, iw * k, ih * k); } }, 50);
  function animEditor(slots, initial, defSize, scSlots = []) {
    const data = {}; for (const k of slots) { const v = initial && initial[k]; data[k] = v ? { f: v.f.slice(), fps: v.fps, loop: v.loop, sc: v.sc || 1 } : { f: [], fps: 8, loop: LOOPS[k] ? 1 : 0, sc: 1 }; }
    const el = h(`<div><div class="row small" style="margin:2px 0">업로드 옵션: <select class="psz">${[16, 24, 32, 48, 64, 96, 128].map(n => opt(n, n + 'px', n === defSize)).join('')}</select><label><input type="checkbox" class="bg"> 배경 지우기</label><label><input type="checkbox" class="post"> 색 단순화</label><label><input type="checkbox" class="ol"> 외곽선</label><label title="모든 프레임을 같은 기준으로 투명 여백 자르기"><input type="checkbox" class="trim" checked> 여백 자르기</label></div><div class="slots"></div><div class="small">사진 여러 장을 한 번에 고르면 파일 이름 순서대로 프레임이 돼요 · 프레임은 끌어서 순서 변경 · 가로로 이어 붙인 스트립/시트 이미지는 ✂️로 잘라 넣기</div></div>`);
    const opts = () => ({ size: +el.querySelector('.psz').value, bg: el.querySelector('.bg').checked, post: el.querySelector('.post').checked, ol: el.querySelector('.ol').checked, trim: el.querySelector('.trim').checked });
    for (const k of slots) {
      const a = data[k]; const box = h(`<div class="anim"><div class="hd"><canvas class="pv" width="32" height="32"></canvas><b>${SLOT_NM[k] || k}</b><span class="small">FPS</span><input type="number" class="fps" value="${a.fps}" min="1" max="30"><label class="small"><input type="checkbox" class="lp" ${a.loop ? 'checked' : ''}>반복</label>${scSlots.includes(k) ? `<span class="small">크기</span><input type="number" class="sc" value="${a.sc}" step="0.1" min="0.2" max="10">` : ''}</div>
        <div class="hd" style="margin-top:3px"><label><button type="button" class="addb">＋ 사진</button><input type="file" accept="image/*" multiple style="display:none"></label><label><button type="button" class="cutb">✂️ 시트</button><input type="file" accept="image/*" style="display:none"></label><button type="button" class="clr">비우기</button><span class="cnt small"></span></div><div class="strip"></div></div>`);
      previews.add({ cv: box.querySelector('.pv'), get: () => data[k] });
      const strip = box.querySelector('.strip'); let dragI = -1;
      const draw = () => { strip.innerHTML = ''; box.querySelector('.cnt').textContent = a.f.length ? `${a.f.length}프레임 · ${(a.f.length / a.fps).toFixed(2)}초` : '(비어 있음 → 기본 그림 사용)';
        a.f.forEach((src, i) => { const fr = h(`<div class="fr" draggable="true"><img src="${src}"><i title="삭제">✕</i><s>${i + 1}</s></div>`); fr.querySelector('i').onclick = () => { a.f.splice(i, 1); draw(); };
          fr.ondragstart = () => dragI = i; fr.ondragover = e => e.preventDefault(); fr.ondrop = e => { e.preventDefault(); if (dragI < 0 || dragI === i) return; const [m] = a.f.splice(dragI, 1); a.f.splice(i, 0, m); dragI = -1; draw(); };
          fr.ondblclick = () => { a.f.splice(i + 1, 0, src); draw(); }; fr.title = '끌어서 순서 변경 · 더블클릭: 복제'; strip.appendChild(fr); }); };
      const [addIn, cutIn] = box.querySelectorAll('input[type=file]');
      box.querySelector('.addb').onclick = () => addIn.click(); box.querySelector('.cutb').onclick = () => cutIn.click();
      addIn.onchange = async e => { const files = [...e.target.files].sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true })); const o = opts(); const ims = []; for (const f of files.slice(0, 40)) { const im = await loadImg(f); if (im) ims.push(im); } G.toast('🎞️ 프레임 처리 중…'); await new Promise(r => setTimeout(r, 30)); a.f.push(...processBatch(ims, o)); addIn.value = ''; draw(); };
      cutIn.onchange = async e => { const f = e.target.files[0]; if (!f) return; const im = await loadImg(f); cutIn.value = ''; if (!im) return; const guess = im.naturalWidth >= im.naturalHeight ? `${Math.max(1, Math.round(im.naturalWidth / im.naturalHeight))},1` : `1,${Math.max(1, Math.round(im.naturalHeight / im.naturalWidth))}`;
        const ans = prompt(`이미지 ${im.naturalWidth}×${im.naturalHeight}px\n가로 칸 수, 세로 칸 수를 적어 주세요 (예: 6,1)`, guess); if (!ans) return; const [c, r] = ans.split(/[,x× ]+/).map(n => Math.max(1, parseInt(n) || 1)); const o = opts(); a.f.push(...processBatch(sliceSheet(im, c, r).slice(0, 40), o)); draw(); };
      box.querySelector('.clr').onclick = () => { if (a.f.length && confirm('이 동작의 프레임을 모두 지울까요?')) { a.f = []; draw(); } };
      box.querySelector('.fps').onchange = e => { a.fps = Math.max(1, Math.min(30, +e.target.value || 8)); draw(); };
      box.querySelector('.lp').onchange = e => a.loop = e.target.checked ? 1 : 0; const sci = box.querySelector('.sc'); if (sci) sci.onchange = e => a.sc = +e.target.value || 1;
      draw(); el.querySelector('.slots').appendChild(box);
    }
    return { el, get value() { const o = {}; for (const k of slots) if (data[k].f.length) o[k] = data[k]; return o; } };
  }
  const animBox = (title, ed, open) => { const d = h(`<details ${open ? 'open' : ''} style="margin:6px 0"><summary style="cursor:pointer;color:var(--acc)">🎞️ ${title}</summary></details>`); d.appendChild(ed.el); return d; };

  // ---------- 이미지 선택기 ----------
  function imgPicker(kind, initial, defSize) {
    const builtins = kind === 'mon' ? ART.LISTS.mon : kind === 'item' ? ART.LISTS.item : kind === 'npc' ? ART.LISTS.npc : [];
    const el = h(`<div class="imgp"><div class="pv"></div><div class="opts">
      ${builtins.length ? `<select class="bsel">${opt('', '— 기본 그림 고르기 —')}${builtins.map(b => opt('b:' + b, b)).join('')}</select>` : ''}
      <input type="file" accept="image/*">
      <div class="row" style="margin:0">픽셀 크기 <select class="psz">${[16, 24, 32, 48, 64, 96, 128].map(n => opt(n, n + 'px', n === defSize)).join('')}</select></div>
      <label><input type="checkbox" class="bg"> 배경 지우기 (사진용)</label>
      <label><input type="checkbox" class="post"> 색 단순화 (도트 느낌)</label>
      <label><input type="checkbox" class="ol"> 검은 외곽선</label></div></div>`);
    let value = initial || '', orig = null;
    const pv = el.querySelector('.pv');
    const show = () => { pv.innerHTML = ''; if (value) pv.appendChild(G.iconCanvas(value, 60, kind)); };
    const process = () => { if (!orig) return; value = processImage(orig, { size: +el.querySelector('.psz').value, bg: el.querySelector('.bg').checked, post: el.querySelector('.post').checked, ol: el.querySelector('.ol').checked }); show(); };
    el.querySelector('input[type=file]').onchange = e => { const f = e.target.files[0]; if (!f) return; const im = new Image(); im.onload = () => { orig = im; process(); }; im.src = URL.createObjectURL(f); };
    for (const s of el.querySelectorAll('.psz,.bg,.post,.ol')) s.onchange = process;
    const bs = el.querySelector('.bsel'); if (bs) bs.onchange = () => { if (bs.value) { value = bs.value; orig = null; show(); } };
    show();
    return { el, get value() { return value; }, set value(v) { value = v || ''; orig = null; show(); } };
  }

  // ---------- 팔레트 ----------
  function palette(items, sel, onSel, onDel) {
    const p = h('<div class="pal"></div>');
    for (const it of items) { const d = h(`<div class="pi${it.id === sel ? ' sel' : ''}${it.tall ? ' tall' : ''}" title="${esc(it.n)}${it.custom ? ' (우클릭: 삭제)' : ''}"></div>`); d.appendChild(it.canvas()); d.onclick = () => { p.querySelectorAll('.pi').forEach(x => x.classList.remove('sel')); d.classList.add('sel'); onSel(it.id); }; if (onDel) d.oncontextmenu = e => { e.preventDefault(); onDel(it.id, it.custom); }; p.appendChild(d); }
    return p;
  }
  const tileCanvas = id => { const ov = (defs.tileOver || {})[id]; if (ov && ov.img) return G.iconCanvas(ov.img, 32); if (G.BT[id]) { const c = ART.tile(id, 0, 0); const [n, x] = ART.cv(c.width, c.height); x.drawImage(c, 0, 0); return n; } return G.iconCanvas(defs.tileDefs[id] ? defs.tileDefs[id].img : '', 32); };
  const objCanvas = id => { const ov = (defs.objOver || {})[id]; if (ov && ov.img) return G.iconCanvas(ov.img, 32); if (G.BO[id]) { const c = ART.obj(id, 0); const [n, x] = ART.cv(c.width, c.height); x.drawImage(c, 0, 0); return n; } return G.iconCanvas(defs.objDefs[id] ? defs.objDefs[id].img : '', 32); };

  function brushRow(b) {
    const r = h('<div class="row"></div>'); r.appendChild(h('<label>붓 크기</label>'));
    for (const n of [1, 2, 3, 5, 9]) r.appendChild(btn(n, () => { brush = n; renderTab(); }, brush === n ? 'on' : ''));
    b.appendChild(r);
  }

  // ---------- 타일 탭 ----------
  function tabTile(b) {
    b.appendChild(h('<h4>🖌️ 바닥 칠하기</h4>'));
    const r = h('<div class="row"></div>');
    for (const [m, n] of [['brush', '붓'], ['rect', '사각형'], ['fill', '채우기'], ['pick', '스포이드']]) r.appendChild(btn(n, () => { mode = m; pickTileTool(); renderTab(); }, mode === m ? 'on' : ''));
    b.appendChild(r); brushRow(b);
    const pw = h('<div></div>'); b.appendChild(pw);
    b.appendChild(h('<div class="small">왼쪽 클릭: 고르기 · 우클릭: 수정하기 (기본 타일 포함) · 스포이드: 맵에서 복사</div>'));
    b.appendChild(h('<h4>✨ 타일 만들기 / 수정 (기본 타일도 수정 가능)</h4>'));
    const f = h(`<div class="form"><div class="row"><b class="who small" style="color:var(--acc2)">새 타일</b></div><div class="row"><label>이름</label><input type="text" class="n" placeholder="예: 무지개 길"></div><div class="pk"></div>
      <div class="row"><label><input type="checkbox" class="solid"> 못 지나감</label><label><input type="checkbox" class="slow"> 느려짐</label><label><input type="checkbox" class="light"> 빛남</label></div>
      <div class="row"><label>밟으면 피해</label><input type="number" class="dmg" value="0"><label>회복</label><input type="number" class="heal" value="0"></div><div class="an"></div><div class="btns row"></div></div>`);
    const pk = imgPicker('tile', '', 16); f.querySelector('.pk').appendChild(pk.el); let tae = null, editT = null;
    const q = c => f.querySelector('.' + c);
    const loadT = id => { editT = id; const base = G.BT[id], cu = defs.tileDefs[id], ov = (defs.tileOver || {})[id]; const d = base ? Object.assign({}, base, ov || {}) : cu || {};
      q('who').textContent = !id ? '새 타일' : base ? `기본 타일 [${base.n}] 수정 중 — 그림을 안 올리면 기본 그림 유지` : `내 타일 [${cu.n}] 수정 중`;
      q('n').value = id ? d.n || '' : ''; pk.value = id ? (base ? (ov && ov.img) || '' : cu.img) : ''; for (const k of ['solid', 'slow', 'light']) q(k).checked = !!+d[k]; q('dmg').value = d.dmg || 0; q('heal').value = d.heal || 0;
      q('an').innerHTML = ''; tae = animEditor(['idle'], d.anims, 16); q('an').appendChild(animBox('움직이는 타일 (프레임 반복, 선택)', tae, d.anims && d.anims.idle));
      const bt = q('btns'); bt.innerHTML = ''; bt.appendChild(btn(id ? '💾 저장' : '✨ 타일 만들기', saveT)); bt.appendChild(btn('새로 쓰기', () => loadT(null)));
      if (base && ov) bt.appendChild(btn('↩️ 기본으로', () => S.emit('adm', { op: 'tileOver', id, reset: 1 }))); if (cu) bt.appendChild(btn('🗑️ 삭제', () => { if (confirm('삭제할까요? (맵의 해당 타일은 풀밭이 돼요)')) { S.emit('adm', { op: 'del', k: 'tileDefs', id }); loadT(null); } }, 'danger')); };
    const saveT = () => { const def = { anims: tae ? tae.value : {}, n: q('n').value, img: pk.value, solid: q('solid').checked, slow: q('slow').checked, light: q('light').checked, dmg: q('dmg').value, heal: q('heal').value };
      if (editT && G.BT[editT]) return S.emit('adm', { op: 'tileOver', id: editT, def }); if (!def.img && !(def.anims && def.anims.idle)) return G.toast('이미지나 프레임을 올려 주세요'); if (editT) def.id = editT; S.emit('adm', { op: 'tileDef', def }); };
    b.appendChild(f); loadT(null);
    const eb = h('<div class="row"></div>'); eb.appendChild(btn('✏️ 선택한 타일 수정하기', () => loadT(selTile))); b.insertBefore(eb, f);
    G.renderList = () => { pw.innerHTML = ''; const items = Object.keys(G.BT).map(id => ({ id, n: G.BT[id].n, canvas: () => tileCanvas(id) })).concat(Object.values(defs.tileDefs).map(d => ({ id: d.id, n: d.n, custom: 1, canvas: () => tileCanvas(d.id) }))); pw.appendChild(palette(items, selTile, id => { selTile = id; if (mode === 'pick') mode = 'brush'; pickTileTool(); }, id => { selTile = id; loadT(id); f.scrollIntoView({ behavior: 'smooth' }); })); };
    G.renderList(); pickTileTool();
  }
  function pickTileTool() { const nm = (G.BT[selTile] || defs.tileDefs[selTile] || {}).n; setTool({ type: 'tile' }, mode === 'pick' ? '스포이드: 맵을 클릭해 타일/오브젝트 복사' : `바닥 칠하기 [${nm}] · ${{ brush: '붓', rect: '사각형(드래그)', fill: '채우기' }[mode]}`); }

  // ---------- 오브젝트 탭 ----------
  function tabObj(b) {
    b.appendChild(h('<h4>🌲 오브젝트 놓기</h4>'));
    const r = h('<div class="row"></div>');
    r.appendChild(btn('놓기', () => { setObjTool(); }, G.tool && G.tool.type === 'obj' ? 'on' : ''));
    r.appendChild(btn('🧽 지우기', () => setTool({ type: 'erase' }, '오브젝트 지우기 (드래그)')));
    r.appendChild(btn('🪧 표지판 글쓰기', () => setTool({ type: 'sign' }, '표지판: 클릭해서 글 쓰기 (이미 있는 표지판은 수정)')));
    b.appendChild(r); brushRow(b);
    const pw = h('<div></div>'); b.appendChild(pw);
    b.appendChild(h('<div class="small">맵: 클릭/드래그 배치 · 우클릭 지우기 · 팔레트 우클릭: 수정하기 (기본 오브젝트 드롭템도!)</div>'));
    b.appendChild(h('<h4>📦 보물상자 설치</h4>'));
    const cf = h(`<div class="form"><div class="row"><label>아이템</label><select class="ci">${itemOpts('', '(선택)')}</select><input type="number" class="cn" value="1" min="1" style="width:50px"><button class="ca">추가</button></div><div class="cl small"></div>
      <div class="row"><label>골드</label><input type="number" class="cg" value="${chestCfg.gold}"><label>필요 열쇠</label><select class="ck">${itemOpts(chestCfg.key, '(필요 없음)')}</select></div></div>`);
    const drawCl = () => { cf.querySelector('.cl').innerHTML = chestCfg.items.map((e, k) => `${esc((defs.items[e.id] || {}).name || '?')} x${e.n} <a href="#" data-k="${k}">✕</a>`).join(' · ') || '(비어 있음)'; cf.querySelectorAll('.cl a').forEach(a => a.onclick = ev => { ev.preventDefault(); chestCfg.items.splice(+a.dataset.k, 1); drawCl(); }); };
    cf.querySelector('.ca').onclick = () => { const id = cf.querySelector('.ci').value; if (id) chestCfg.items.push({ id, n: +cf.querySelector('.cn').value || 1 }); drawCl(); };
    cf.querySelector('.cg').onchange = e => chestCfg.gold = +e.target.value; cf.querySelector('.ck').onchange = e => chestCfg.key = e.target.value;
    drawCl(); cf.appendChild(btn('📦 클릭해서 상자 놓기', () => setTool({ type: 'chest' }, '보물상자: 놓을 곳 클릭 (이미 있는 상자는 내용 교체)'))); b.appendChild(cf);
    b.appendChild(h('<h4>🌀 포탈 연결</h4>'));
    const pf = h(`<div class="form"><label><input type="checkbox" class="tw" ${portalTwoWay ? 'checked' : ''}> 양방향 (도착지에도 돌아오는 포탈)</label><div class="small">① 포탈 놓을 곳 클릭 → ② 도착할 곳 클릭 (미니맵 보고 멀리 가서 찍어도 돼요)</div></div>`);
    pf.querySelector('.tw').onchange = e => portalTwoWay = e.target.checked; pf.appendChild(btn('🌀 포탈 만들기', () => setTool({ type: 'portal', step: 0 }, '포탈 ①: 입구를 클릭'))); b.appendChild(pf);
    b.appendChild(h('<h4>✨ 오브젝트 만들기 / 수정 (기본 오브젝트도 수정 가능)</h4>'));
    const f = h(`<div class="form"><div class="row"><b class="who small" style="color:var(--acc2)">새 오브젝트</b></div><div class="row"><label>이름</label><input type="text" class="n" placeholder="예: 거대 버섯집"></div><div class="pk"></div>
      <div class="row"><label><input type="checkbox" class="solid" checked> 못 지나감</label><label>빛</label><select class="light">${opt(0, '없음')}${opt(1, '약하게')}${opt(2, '보통')}${opt(3, '강하게')}</select></div>
      <div class="row kindrow"><label>기능</label><select class="kind">${opt('', '장식')}${opt('chest', '보물상자')}${opt('heal', '근처 회복')}${opt('portal', '포탈')}${opt('storage', '보관함')}${opt('bed', '침대(부활)')}${opt('stall', '노점')}${opt('board', '프로젝트 게시판')}${opt('monument', '연대기 비석')}${opt('station', '제작대')}</select><label>크기</label><input type="number" class="sc" value="1" step="0.5" min="0.5" max="4"></div>
      <div class="row"><label>🏠 막히는 칸 (건물)</label>가로<input type="number" class="fw" value="1" min="1" max="9" step="2" style="width:45px">세로<input type="number" class="fh" value="1" min="1" max="6" style="width:45px"><span class="small">(놓은 칸이 아래 가운데)</span></div>
      <div class="small" style="margin-top:6px">⛏️ 채집 드롭템 (때리면 주는 아이템 · 개수 · 확률%)</div><div class="drops"></div>
      <div class="row"><label>타격 수</label><input type="number" class="hh" value="3" style="width:45px"><label>재생(초)</label><input type="number" class="hr" value="300" style="width:60px"></div>
      <div class="row"><label>채집 후 남는 것</label><select class="to" style="flex:1"></select></div><div class="an"></div><div class="btns row"></div></div>`);
    const pk = imgPicker('obj', '', 32); f.querySelector('.pk').appendChild(pk.el); let oae = null, editO = null;
    const q = c => f.querySelector('.' + c); const dropsEl = q('drops');
    const addDrop = (it = '', a = 1, b2 = 1, ch = 100) => { const r = h(`<div class="dropRow"><select class="di" style="flex:1">${itemOpts(it, '(아이템)')}</select><input type="number" class="d1" value="${a}" style="width:38px">~<input type="number" class="d2" value="${b2}" style="width:38px"><input type="number" class="dc" value="${ch}" style="width:46px">%<button>✕</button></div>`); r.querySelector('button').onclick = () => r.remove(); dropsEl.appendChild(r); };
    const loadO = id => { editO = id; const base = G.BO[id], cu = defs.objDefs[id], ov = (defs.objOver || {})[id]; const d = base ? Object.assign({}, base, ov || {}) : cu || { solid: 1 };
      q('who').textContent = !id ? '새 오브젝트' : base ? `기본 오브젝트 [${base.n}] 수정 중 — 그림을 안 올리면 기본 그림 유지` : `내 오브젝트 [${cu.n}] 수정 중`;
      q('n').value = id ? d.n || '' : ''; pk.value = id ? (base ? (ov && ov.img) || '' : cu.img) : ''; q('solid').checked = !!+d.solid; q('light').value = +d.light || 0; q('fw').value = d.fw || 1; q('fh').value = d.fh || 1; q('sc').value = d.scale || 1; q('kind').value = d.kind || ''; q('kindrow').querySelector('select').disabled = !!base;
      const hv = base ? (ov && ov.drops ? ov : (defs.harvest || {})[id]) : (cu && cu.drops && cu.drops.length ? cu : cu && cu.hItem ? { drops: [[cu.hItem, cu.hMin, cu.hMax, 1]], hits: cu.hHits, regrow: cu.hRegrow } : null);
      dropsEl.innerHTML = ''; for (const dr of (hv && hv.drops) || []) addDrop(dr[0], dr[1], dr[2], Math.round((dr[3] == null ? 1 : dr[3]) * 100)); q('hh').value = (hv && hv.hits) || (cu && cu.hHits) || 3; q('hr').value = hv && hv.regrow != null ? hv.regrow : (cu ? cu.hRegrow || 0 : 300);
      q('to').innerHTML = opt('', '(없어짐)') + Object.keys(G.BO).map(k => opt(k, G.BO[k].n, hv && hv.to === k)).join('') + Object.values(defs.objDefs).map(k => opt(k.id, k.n, (hv && hv.to === k.id) || (cu && cu.to === k.id))).join('');
      q('an').innerHTML = ''; oae = animEditor(['idle'], d.anims, 32); q('an').appendChild(animBox('움직이는 오브젝트 (프레임 반복, 선택)', oae, d.anims && d.anims.idle));
      const bt = q('btns'); bt.innerHTML = ''; bt.appendChild(btn(id ? '💾 저장' : '✨ 오브젝트 만들기', saveO)); bt.appendChild(btn('+ 드롭템', () => addDrop())); bt.appendChild(btn('새로 쓰기', () => loadO(null)));
      if (base && ov) bt.appendChild(btn('↩️ 기본으로', () => S.emit('adm', { op: 'objOver', id, reset: 1 }))); if (cu) bt.appendChild(btn('🗑️ 삭제', () => { if (confirm('삭제할까요? (맵에 놓인 것도 사라져요)')) { S.emit('adm', { op: 'del', k: 'objDefs', id }); loadO(null); } }, 'danger')); };
    const saveO = () => { const drops = [...dropsEl.children].map(r => [r.querySelector('.di').value, +r.querySelector('.d1').value, +r.querySelector('.d2').value, (+r.querySelector('.dc').value || 0) / 100]).filter(x => x[0]);
      const def = { anims: oae ? oae.value : {}, n: q('n').value, img: pk.value, solid: q('solid').checked, light: q('light').value, kind: q('kind').value, scale: q('sc').value, fw: q('fw').value, fh: q('fh').value, drops, hits: q('hh').value, hHits: q('hh').value, regrow: q('hr').value, hRegrow: q('hr').value, to: q('to').value };
      if (editO && G.BO[editO]) return S.emit('adm', { op: 'objOver', id: editO, def }); if (!def.img && !(def.anims && def.anims.idle)) return G.toast('이미지나 프레임을 올려 주세요'); if (editO) def.id = editO; S.emit('adm', { op: 'objDef', def }); };
    b.appendChild(f); loadO(null);
    const eb = h('<div class="row"></div>'); eb.appendChild(btn('✏️ 선택한 오브젝트 수정하기 (드롭템·그림·이름)', () => loadO(selObj))); b.insertBefore(eb, b.querySelector('h4:last-of-type'));
    G.renderList = () => { pw.innerHTML = ''; const items = Object.keys(G.BO).map(id => ({ id, n: G.BO[id].n, tall: ART.TALL[id], canvas: () => objCanvas(id) })).concat(Object.values(defs.objDefs).map(d => ({ id: d.id, n: d.n, custom: 1, canvas: () => objCanvas(d.id) }))); pw.appendChild(palette(items, selObj, id => { selObj = id; setObjTool(); }, id => { selObj = id; loadO(id); f.scrollIntoView({ behavior: 'smooth' }); })); };
    G.renderList(); setObjTool();
  }
  function setObjTool() { setTool({ type: 'obj' }, `오브젝트 놓기 [${(G.BO[selObj] || defs.objDefs[selObj] || {}).n}]`); }

  // ---------- 몬스터 탭 ----------
  function tabMon(b) {
    b.appendChild(h('<h4>👾 몬스터 만들기 / 수정</h4>'));
    const f = h(`<div class="form"><input type="hidden" class="id"><div class="row"><label>이름</label><input type="text" class="name" placeholder="예: 우리 집 고양이"></div><div class="pk"></div>
      <div class="row"><label>체력</label><input type="number" class="hp" value="30"><label>공격</label><input type="number" class="atk" value="5"></div>
      <div class="row"><label>방어</label><input type="number" class="def" value="0"><label>속도</label><input type="number" class="speed" value="1.5" step="0.1"></div>
      <div class="row"><label>경험치</label><input type="number" class="exp" value="10"><label>골드</label><input type="number" class="gold" value="5"></div>
      <div class="row"><label>인식범위</label><input type="number" class="aggro" value="5"><label>크기</label><input type="number" class="size" value="1" step="0.1"></div>
      <div class="row"><label>행동</label><select class="behavior">${opt('melee', '공격적 (먼저 덤빔)')}${opt('passive', '평화적 (맞으면 반격)')}${opt('coward', '겁쟁이 (도망감)')}${opt('ranged', '원거리 (투사체 발사)')}${opt('still', '고정 (제자리 공격)')}</select></div>
      <div class="row"><label>투사체</label><select class="proj">${opt('arrow', '화살')}${opt('fire', '불꽃')}${opt('ice', '얼음')}${opt('bubble', '물방울')}</select></div>
      <div class="row"><label><input type="checkbox" class="boss"> 👑 보스</label><label><input type="checkbox" class="fly"> 비행(벽 통과)</label><label><input type="checkbox" class="night"> 🌙 밤에 강해짐</label></div>
      <div class="row"><label><input type="checkbox" class="tintOn"> 색 입히기</label><input type="color" class="tint" value="#ff4a4a"></div>
      <div class="row"><label><input type="checkbox" class="faceLeft"> 그림이 왼쪽을 봄</label></div>
      <div class="row"><label>스킬</label><select class="skill"></select><label>쿨(초)</label><input type="number" class="skillCd" value="6" style="width:55px"></div>
      <div class="row"><label>설명</label><input type="text" class="desc"></div>
      <div class="small">드랍 아이템 (확률 %)</div><div class="drops"></div><div class="anims"></div></div>`);
    const pk = imgPicker('mon', 'b:slime', 48); f.querySelector('.pk').appendChild(pk.el);
    let mae = null; const setAnims = an => { const box = f.querySelector('.anims'); box.innerHTML = ''; mae = animEditor(['idle', 'walk', 'attack', 'hurt', 'die', 'skill'], an, 48); box.appendChild(animBox('애니메이션 프레임 (가만히·걷기·공격·피격·사망·스킬) — 비워 두면 위 그림 사용', mae, an && Object.keys(an).length)); };
    const dropsEl = f.querySelector('.drops');
    const addDrop = (item = '', ch = 20) => { const r = h(`<div class="dropRow"><select class="di" style="flex:1">${itemOpts(item, '(아이템)')}</select><input type="number" class="dc" value="${ch}" style="width:60px">%<button>✕</button></div>`); r.querySelector('button').onclick = () => r.remove(); dropsEl.appendChild(r); };
    f.appendChild(btn('+ 드랍 추가', () => addDrop()));
    const q = c => f.querySelector('.' + c);
    const fill = d => { q('id').value = d ? d.id : ''; q('name').value = d ? d.name : ''; pk.value = d ? d.img : 'b:slime'; for (const k of ['hp', 'atk', 'def', 'speed', 'exp', 'gold', 'aggro', 'size']) q(k).value = d ? d[k] : { hp: 30, atk: 5, def: 0, speed: 1.5, exp: 10, gold: 5, aggro: 5, size: 1 }[k]; q('behavior').value = d ? d.behavior : 'melee'; q('proj').value = d ? d.proj || 'arrow' : 'arrow'; for (const k of ['boss', 'fly', 'night']) q(k).checked = d ? !!+d[k] : false; q('tintOn').checked = !!(d && d.tint); if (d && d.tint) q('tint').value = d.tint; q('desc').value = d ? d.desc || '' : ''; dropsEl.innerHTML = ''; for (const x of (d ? d.drops : [])) addDrop(x.item, Math.round(x.chance * 1000) / 10); saveB.textContent = d ? '💾 수정 저장' : '✨ 몬스터 만들기';
      q('faceLeft').checked = !!(d && +d.faceLeft); q('skill').innerHTML = opt('', '(없음)') + Object.values(defs.skills).map(k => opt(k.id, k.name, d && d.skill === k.id)).join(''); q('skillCd').value = d ? d.skillCd || 6 : 6; setAnims(d ? d.anims : null); };
    const saveB = btn('✨ 몬스터 만들기', () => { const def = { id: q('id').value, name: q('name').value, img: pk.value, behavior: q('behavior').value, proj: q('proj').value, boss: q('boss').checked, fly: q('fly').checked, night: q('night').checked, tint: q('tintOn').checked ? q('tint').value : '', desc: q('desc').value, faceLeft: q('faceLeft').checked, skill: q('skill').value, skillCd: q('skillCd').value, anims: mae ? mae.value : {}, drops: [...dropsEl.children].map(r => ({ item: r.querySelector('.di').value, chance: (+r.querySelector('.dc').value || 0) / 100 })).filter(x => x.item) }; for (const k of ['hp', 'atk', 'def', 'speed', 'exp', 'gold', 'aggro', 'size']) def[k] = q(k).value; S.emit('adm', { op: 'monDef', def }); });
    f.appendChild(h('<br>')); f.appendChild(saveB); f.appendChild(btn('새로 쓰기', () => fill(null)));
    b.appendChild(f);
    b.appendChild(h('<h4>📍 배치 설정</h4>'));
    const sc = h(`<div class="row"><label>스폰 반경</label><input type="number" class="r" value="${spawnCfg.r}" style="width:50px"><label>최대 수</label><input type="number" class="m" value="${spawnCfg.max}" style="width:50px"></div>`);
    const sc2 = h(`<div class="row"><label>리스폰(초)</label><input type="number" class="rs" value="${spawnCfg.respawn}" style="width:60px"><label>소환 수</label><input type="number" class="sn" value="${spawnCfg.n}" style="width:50px"></div>`);
    sc.querySelector('.r').onchange = e => spawnCfg.r = +e.target.value; sc.querySelector('.m').onchange = e => spawnCfg.max = +e.target.value; sc2.querySelector('.rs').onchange = e => spawnCfg.respawn = +e.target.value; sc2.querySelector('.sn').onchange = e => spawnCfg.n = +e.target.value;
    b.appendChild(sc); b.appendChild(sc2);
    b.appendChild(h('<h4>📚 몬스터 목록</h4>')); const list = h('<div></div>'); b.appendChild(list);
    const bh = { melee: '공격적', passive: '평화', coward: '겁쟁이', ranged: '원거리', still: '고정' };
    G.renderList = () => { list.innerHTML = ''; for (const d of Object.values(defs.monDefs)) { const c = h(`<div class="card"><div class="info"><b>${+d.boss ? '👑 ' : ''}${esc(d.name)}</b><div class="s">HP ${d.hp} · 공 ${d.atk} · 방 ${d.def} · ${bh[d.behavior] || ''} · EXP ${d.exp}</div><div class="s">스폰존 ${Object.values(defs.spawns).filter(s => s.mon === d.id).length}개</div></div></div>`); c.prepend(G.iconCanvas(d.img, 36, 'mon'));
      const bb = h('<div style="display:flex;flex-direction:column;gap:2px"></div>'); bb.appendChild(btn('편집', () => { fill(d); $('#admBody').scrollTop = 0; })); bb.appendChild(btn('스폰존', () => setTool({ type: 'spawn', mon: d.id }, `[${d.name}] 스폰존: 맵 클릭 (반경 ${spawnCfg.r}, 최대 ${spawnCfg.max})`))); bb.appendChild(btn('소환', () => setTool({ type: 'summon', mon: d.id }, `[${d.name}] 즉시 소환: 맵 클릭`))); bb.appendChild(btn('삭제', () => { if (confirm(`${d.name}을(를) 삭제할까요? 스폰존도 같이 사라져요.`)) S.emit('adm', { op: 'del', k: 'monDefs', id: d.id }); }, 'danger')); c.appendChild(bb); list.appendChild(c); } };
    G.renderList(); fill(null);
  }

  // ---------- 아이템 탭 ----------
  function tabItem(b) {
    b.appendChild(h('<h4>⚔️ 아이템 만들기 / 수정</h4>'));
    const f = h(`<div class="form"><input type="hidden" class="id"><div class="row"><label>이름</label><input type="text" class="name" placeholder="예: 전설의 국자"></div><div class="pk"></div>
      <div class="row"><label>종류</label><select class="type">${opt('weapon', '무기')}${opt('armor', '갑옷')}${opt('helmet', '투구')}${opt('boots', '신발')}${opt('accessory', '장신구')}${opt('consumable', '소모품')}${opt('material', '재료/기타')}${opt('skillbook', '스킬북')}${opt('block', '건축 블록')}${opt('seed', '씨앗')}</select></div>
      <div class="row"><label>등급</label><select class="rarity">${opt('common', '일반')}${opt('uncommon', '고급')}${opt('rare', '희귀')}${opt('epic', '영웅')}${opt('legendary', '전설')}</select><label>가격</label><input type="number" class="price" value="10"></div>
      <div class="row"><label>공격</label><input type="number" class="atk" value="0"><label>방어</label><input type="number" class="def" value="0"></div>
      <div class="row"><label>최대체력</label><input type="number" class="hp" value="0"><label>이동속도</label><input type="number" class="spd" value="0" step="0.1"></div>
      <div class="row"><label><input type="checkbox" class="ranged"> 원거리 무기</label><select class="proj">${opt('fire', '불꽃')}${opt('arrow', '화살')}${opt('ice', '얼음')}${opt('bubble', '물방울')}</select><label>공격간격ms</label><input type="number" class="cd" value="0"></div>
      <div style="background:#0003;border-radius:6px;padding:6px;margin:4px 0"><b class="small">🗡️ 손에 든 모습</b>
        <div style="display:flex;gap:8px;align-items:flex-start;margin-top:4px"><div style="text-align:center"><canvas class="gripc" width="96" height="96" style="background:#2a2638;border-radius:4px;image-rendering:pixelated;cursor:crosshair"></canvas><div class="small">손잡이를 클릭</div></div>
        <div style="text-align:center"><canvas class="holdpv" width="120" height="96" style="background:#3a5a3a;border-radius:4px;image-rendering:pixelated"></canvas><div class="small">미리보기 (좌우·공격)</div></div></div>
        <div class="row"><label>크기 ×</label><input type="number" class="hold" value="1" step="0.1" min="0.2" max="6" style="width:55px"><label>각도</label><input type="range" class="grot" min="-180" max="180" value="0" style="width:90px"><span class="small grv">0°</span></div>
        <div class="row"><label>손 위치</label>좌우<input type="range" class="hx" min="-60" max="60" value="12" style="width:70px">위아래<input type="range" class="hy" min="-60" max="60" value="-5" style="width:70px"><button class="grst">기본값</button></div>
        <input type="hidden" class="gx" value="0"><input type="hidden" class="gy" value="1"></div>
      <div class="row"><label>사용 효과</label><select class="effect">${opt('heal', '체력 회복')}${opt('full', '완전 회복')}${opt('buff_atk', '공격력 버프 30초')}${opt('buff_spd', '속도 버프 30초')}${opt('home', '마을 귀환')}${opt('exp', '경험치 획득')}${opt('buff_def', '방어력 버프 30초')}${opt('teleport', '지정 장소로 순간이동')}${opt('summon', '몬스터 소환')}${opt('box', '🎁 랜덤 상자 (뽑기)')}${opt('gold', '골드 주머니')}${opt('skin', '외형(캐릭터) 얻기')}${opt('food', '🍽️ 음식 (배부름 효과)')}${opt('learn', '📗 레시피 책 (레시피 배우기)')}${opt('fish', '🎣 낚싯대 (물가에서 낚시)')}${opt('mastery', '🎓 숙련도 올리기')}${opt('cleanse', '해독 (음식 효과 지우기)')}${opt('karma', '😇 선행 점수')}</select><label>수치</label><input type="number" class="heal" value="0"></div>
      <div class="effx small"></div>
      <div class="row"><label>스킬북 스킬</label><select class="skill"></select></div>
      <div class="row"><label>블록이 놓는 것</label><select class="place"></select><label>부수기 타격</label><input type="number" class="hits" value="3" style="width:45px"></div>
      <div class="row"><label>씨앗 수확물</label><select class="yield"></select></div>
      <div class="row"><label>설명</label><input type="text" class="desc"></div><div class="anims"></div></div>`);
    const pk = imgPicker('item', 'b:sword', 32); f.querySelector('.pk').appendChild(pk.el);
    let curD = null; const effEl = f.querySelector('.effx');
    const drawEff = () => { const ef = f.querySelector('.effect').value, d = curD || {}; effEl.innerHTML = '';
      if (ef === 'teleport') { effEl.innerHTML = `<div class="row">도착 x<input type="number" class="etx" value="${d.tx || 0}" style="width:55px">y<input type="number" class="ety" value="${d.ty || 0}" style="width:55px"><button class="pick">📍 지도에서 찍기</button></div>`; effEl.querySelector('.pick').onclick = () => { setTool({ type: 'qpick' }, '순간이동 도착지: 맵 클릭'); G._qpick = (x, y) => { effEl.querySelector('.etx').value = x; effEl.querySelector('.ety').value = y; }; }; }
      if (ef === 'summon') effEl.innerHTML = `<div class="row">몬스터 <select class="emon" style="flex:1">${monOpts(d.mon, '(선택)')}</select> (수치 = 마리 수)</div>`;
      if (ef === 'skin') effEl.innerHTML = `<div class="row">외형 <select class="eskin" style="flex:1">${opt('', '(선택)')}${Object.values(defs.skins).map(k => opt(k.id, k.name, k.id === d.skinId)).join('')}</select></div>`;
      if (ef === 'gold') effEl.innerHTML = '수치 = 받는 골드';
      if (ef === 'food') effEl.innerHTML = `<div>수치 = 먹자마자 회복. 아래는 일정 시간 동안 유지돼요 (음식은 하나만 적용)</div><div class="row">공격+<input type="number" class="fa" value="${d.fAtk || 0}" style="width:45px">방어+<input type="number" class="fd" value="${d.fDef || 0}" style="width:45px">속도+<input type="number" class="fs" value="${d.fSpd || 0}" step="0.1" style="width:45px"></div><div class="row">최대체력+<input type="number" class="fm" value="${d.fMhp || 0}" style="width:50px">초당 회복<input type="number" class="fr" value="${d.regen || 0}" style="width:45px">지속(초)<input type="number" class="fu" value="${d.fDur || 120}" style="width:55px"></div>`;
      if (ef === 'learn') { effEl.innerHTML = '<div>읽으면 배우는 레시피 (제작법에서 "배워야 함" 체크한 것)</div>'; const ed = rowsEditor((d.learn || []).map(id => ({ id })), sel => opt('', '(레시피)') + Object.values(defs.recipes || {}).map(r => opt(r.id, ((defs.items[r.out] || {}).name || '?') + (r.learn ? ' 🔒' : ''), r.id === sel)).join(''), [], '+ 레시피'); ed.classList.add('lrn'); effEl.appendChild(ed); effEl._lrn = ed; }
      if (ef === 'fish') effEl.innerHTML = `<div class="row">낚시 속도 ×<input type="number" class="rp" value="${d.rodPow || 1}" step="0.1" style="width:50px"> (낚싯대는 닳지 않아요. 잡히는 건 🔨제작 탭의 낚시 표·구역 낚시 표)</div>`;
      if (ef === 'mastery') effEl.innerHTML = `<div class="row">분야 <select class="mc">${G.craftCats().concat([{ id: 'fish', name: '낚시' }]).map(c => opt(c.id, c.name, c.id === d.mcat)).join('')}</select> 수치 = 올라가는 숙련도 경험치</div>`;
      if (ef === 'karma') effEl.innerHTML = '수치 = 오르는 선행 점수';
      if (ef === 'box') { effEl.innerHTML = `<div>🎁 상자 내용물 (각각 확률로 나와요)</div><div class="bx"></div><div class="row">골드 <input type="number" class="bg" value="${d.boxGold || 0}" style="width:70px">(±50% 랜덤)</div>`; const bx = effEl.querySelector('.bx'); const add = (e = { id: '', n: 1, chance: 0.5 }) => { const r = h(`<div class="dropRow"><select class="bi" style="flex:1">${itemOpts(e.id, '(아이템)')}</select><input type="number" class="bn" value="${e.n}" style="width:40px">개<input type="number" class="bc" value="${Math.round(e.chance * 100)}" style="width:45px">%<button>✕</button></div>`); r.querySelector('button').onclick = () => r.remove(); bx.appendChild(r); }; for (const e of d.box || []) add(e); effEl.appendChild(btn('+ 내용물', () => add())); } };
    f.querySelector('.effect').onchange = () => { curD = Object.assign({}, curD || {}, effVal()); drawEff(); };
    const effVal = () => { const g = c => effEl.querySelector(c); return { tx: g('.etx') ? +g('.etx').value : undefined, ty: g('.ety') ? +g('.ety').value : undefined, mon: g('.emon') ? g('.emon').value : undefined, skinId: g('.eskin') ? g('.eskin').value : undefined, box: g('.bx') ? [...g('.bx').children].map(r => ({ id: r.querySelector('.bi').value, n: +r.querySelector('.bn').value || 1, chance: (+r.querySelector('.bc').value || 0) / 100 })).filter(e => e.id) : undefined, boxGold: g('.bg') ? +g('.bg').value : undefined, fAtk: g('.fa') ? +g('.fa').value : undefined, fDef: g('.fd') ? +g('.fd').value : undefined, fSpd: g('.fs') ? +g('.fs').value : undefined, fMhp: g('.fm') ? +g('.fm').value : undefined, regen: g('.fr') ? +g('.fr').value : undefined, fDur: g('.fu') ? +g('.fu').value : undefined, learn: effEl._lrn && effEl.contains(effEl._lrn) ? effEl._lrn.value().map(x => x.id) : undefined, rodPow: g('.rp') ? +g('.rp').value : undefined, mcat: g('.mc') ? g('.mc').value : undefined }; };
    let iae = null; const setAnims = an => { const box = f.querySelector('.anims'); box.innerHTML = ''; iae = animEditor(['swing', 'proj', 'hit', 'icon'], an, 48, ['swing', 'proj', 'hit']); box.appendChild(animBox('무기 애니메이션 (휘두르기·투사체·타격·아이콘)', iae, an && Object.keys(an).length)); };
    const q = c => f.querySelector('.' + c);
    const holdPv = () => { const cvh = q('holdpv'), gc = q('gripc'); if (!cvh || !gc) return; const wim = ART.src(pk.value, 'item'); const it = { hold: +q('hold').value || 1, gx: +q('gx').value, gy: +q('gy').value, grot: +q('grot').value, hx: q('hx').value / 100, hy: q('hy').value / 100 }; q('grv').textContent = it.grot + '°';
      const gx2 = gc.getContext('2d'); gx2.imageSmoothingEnabled = false; gx2.clearRect(0, 0, 96, 96); if (wim) { const iw = wim.width || wim.naturalWidth || 1, ih = wim.height || wim.naturalHeight || 1, sc = Math.min(88 / iw, 88 / ih), dw = iw * sc, dh = ih * sc, ox = (96 - dw) / 2, oy = (96 - dh) / 2; gx2.drawImage(wim, ox, oy, dw, dh); gc._box = [ox, oy, dw, dh]; const px = ox + it.gx * dw, py = oy + it.gy * dh; gx2.strokeStyle = '#ff4a6a'; gx2.lineWidth = 2; gx2.beginPath(); gx2.arc(px, py, 5, 0, 7); gx2.moveTo(px - 9, py); gx2.lineTo(px + 9, py); gx2.moveTo(px, py - 9); gx2.lineTo(px, py + 9); gx2.stroke(); }
      const x = cvh.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, 120, 96); const T = 40; const G0 = G.gripOf(it); const ar = wim ? (wim.height || wim.naturalHeight || 1) / (wim.width || wim.naturalWidth || 1) : 1;
      [[2, 28, 0], [62, 28, 1]].forEach(([bx, by, att]) => { const hm = ART.human({ skin: '#f2c9a0', hair: '#5a3a22', shirt: '#3b7dd8', pants: '#2c2f4a', shoe: '#3a2418' }, 2, 0, {}); x.drawImage(hm, bx + 8, by + 8, T, T); if (!wim) return; x.save(); x.translate(bx + 8 + T / 2, by + 8 + T * 0.55 + T * 0.05);
        if (!att) { const ww = T * 0.5 * it.hold / Math.max(1, ar), wh = ww * ar; x.translate(T * G0.hx, T * G0.hy); x.rotate(G0.rot); x.drawImage(wim, -G0.gx * ww, -G0.gy * wh, ww, wh); } else { x.rotate(-0.4 + Math.PI / 4); const ww = T * 0.75 * it.hold / Math.max(1, ar), wh = ww * ar; x.rotate(G0.rot); x.drawImage(wim, -G0.gx * ww, -G0.gy * wh, ww, wh); } x.restore(); }); };
    setTimeout(() => { for (const c of ['hold', 'grot', 'hx', 'hy']) { const el2 = q(c); if (el2) el2.oninput = holdPv; } const gc = q('gripc'); if (gc) gc.onclick = e => { const r = gc.getBoundingClientRect(), [ox, oy, dw, dh] = gc._box || [4, 4, 88, 88]; const mx = (e.clientX - r.left) * 96 / r.width, my = (e.clientY - r.top) * 96 / r.height; q('gx').value = Math.max(0, Math.min(1, (mx - ox) / dw)).toFixed(3); q('gy').value = Math.max(0, Math.min(1, (my - oy) / dh)).toFixed(3); holdPv(); }; const rs = q('grst'); if (rs) rs.onclick = () => { q('gx').value = 0; q('gy').value = 1; q('grot').value = 0; q('hx').value = 12; q('hy').value = -5; q('hold').value = 1; holdPv(); }; }, 0); setInterval(() => { if (q('holdpv') && document.body.contains(q('holdpv'))) holdPv(); }, 1500);
    const fill = d => { q('id').value = d ? d.id : ''; q('name').value = d ? d.name : ''; pk.value = d ? d.img : 'b:sword'; q('type').value = d ? d.type : 'weapon'; q('rarity').value = d ? d.rarity : 'common'; for (const k of ['price', 'atk', 'def', 'hp', 'spd', 'cd', 'heal']) q(k).value = d ? d[k] || 0 : (k === 'price' ? 10 : 0); q('ranged').checked = d ? !!+d.ranged : false; q('hold').value = d && d.hold ? d.hold : 1; q('gx').value = d && d.gx != null ? d.gx : 0; q('gy').value = d && d.gy != null ? d.gy : 1; q('grot').value = d && d.grot ? d.grot : 0; q('hx').value = Math.round((d && d.hx != null ? d.hx : 0.12) * 100); q('hy').value = Math.round((d && d.hy != null ? d.hy : -0.05) * 100); setTimeout(holdPv, 30); q('proj').value = d ? d.proj || 'fire' : 'fire'; q('effect').value = d ? d.effect || 'heal' : 'heal'; q('desc').value = d ? d.desc || '' : ''; saveB.textContent = d ? '💾 수정 저장' : '✨ 아이템 만들기'; q('skill').innerHTML = opt('', '(종류가 스킬북일 때만)') + Object.values(defs.skills).map(k => opt(k.id, k.name, d && d.skill === k.id)).join(''); setAnims(d ? d.anims : null);
      q('place').innerHTML = opt('', '(블록일 때만)') + Object.keys(G.BO).map(k => opt(k, '오브젝트: ' + G.BO[k].n, d && d.place === k)).join('') + Object.values(defs.objDefs).map(k => opt(k.id, '오브젝트: ' + k.n, d && d.place === k.id)).join('') + Object.keys(G.BT).map(k => opt('tile:' + k, '바닥: ' + G.BT[k].n, d && d.place === 'tile:' + k)).join('') + Object.values(defs.tileDefs).map(k => opt('tile:' + k.id, '바닥: ' + k.n, d && d.place === 'tile:' + k.id)).join('');
      q('yield').innerHTML = itemOpts(d ? d.yield : '', '(씨앗일 때만)'); q('hits').value = d ? d.hits || 3 : 3; curD = d; drawEff(); };
    const saveB = btn('✨ 아이템 만들기', () => { const def = { id: q('id').value, name: q('name').value, img: pk.value, type: q('type').value, rarity: q('rarity').value, ranged: q('ranged').checked, hold: q('hold').value, gx: q('gx').value, gy: q('gy').value, grot: q('grot').value, hx: q('hx').value / 100, hy: q('hy').value / 100, proj: q('proj').value, effect: q('effect').value, desc: q('desc').value, ...(() => { const v = effVal(); Object.keys(v).forEach(k => v[k] === undefined && delete v[k]); const c0 = curD || {}; return Object.assign({ tx: c0.tx, ty: c0.ty, mon: c0.mon, skinId: c0.skinId, box: c0.box, boxGold: c0.boxGold, fAtk: c0.fAtk, fDef: c0.fDef, fSpd: c0.fSpd, fMhp: c0.fMhp, regen: c0.regen, fDur: c0.fDur, learn: c0.learn, rodPow: c0.rodPow, mcat: c0.mcat }, v); })(), skill: q('skill').value, place: q('place').value, yield: q('yield').value, hits: q('hits').value, anims: iae ? iae.value : {} };
      if (def.type === 'block' && !def.place) return G.toast('블록이 놓을 것을 골라 주세요'); if (def.type === 'block' && pk.value === 'b:sword') def.img = def.place.startsWith('tile:') ? 't:' + def.place.slice(5) : 'o:' + def.place; for (const k of ['price', 'atk', 'def', 'hp', 'spd', 'cd', 'heal']) def[k] = q(k).value; S.emit('adm', { op: 'item', def }); });
    f.appendChild(saveB); f.appendChild(btn('새로 쓰기', () => fill(null))); b.appendChild(f);
    // ===== 아이템 도감 (검색 · 종류/등급 필터 · 정렬 · 격자/목록 보기) =====
    const TY = { weapon: '무기', armor: '갑옷', helmet: '투구', boots: '신발', accessory: '장신구', consumable: '소모품', material: '재료', skillbook: '스킬북', block: '블록', seed: '씨앗' };
    const RAR = { common: ['일반', '#cfd3dc'], uncommon: ['고급', '#7ee787'], rare: ['희귀', '#5aa8ff'], epic: ['영웅', '#c77dff'], legendary: ['전설', '#ffb02e'] }; const RORD = Object.keys(RAR);
    const IB = G.itemBrowse = G.itemBrowse || { q: '', ty: '', ra: '', sort: 'name', view: 'grid', ef: '' };
    const bro = h(`<div class="form" style="border-color:#5aa8ff"><div style="display:flex;gap:6px;align-items:center"><b>📚 아이템 도감</b><span class="small cnt"></span><span style="flex:1"></span><button class="vg">▦</button><button class="vl">☰</button></div>
      <input type="text" class="iq" placeholder="🔍 이름·설명·ID 검색 (예: 검, 포션, rare)" value="${esc(IB.q)}" style="width:100%;margin:4px 0">
      <div class="chips ty" style="display:flex;flex-wrap:wrap;gap:3px"></div><div class="chips ra" style="display:flex;flex-wrap:wrap;gap:3px;margin-top:3px"></div>
      <div class="row" style="margin-top:4px"><label>정렬</label><select class="so">${[['name', '이름'], ['type', '종류'], ['rarity', '등급'], ['price', '가격 높은 순'], ['atk', '공격력'], ['def', '방어력'], ['new', '최근 만든 것']].map(([v, t]) => opt(v, t, v === IB.sort)).join('')}</select><label>효과</label><select class="ef">${opt('', '(전체)')}${['heal', 'food', 'buff_atk', 'buff_spd', 'buff_def', 'teleport', 'summon', 'box', 'gold', 'skin', 'learn', 'fish', 'mastery', 'exp', 'full', 'home'].map(e => opt(e, e, e === IB.ef)).join('')}</select></div>
      <div class="ilist" style="max-height:340px;overflow-y:auto;margin-top:4px"></div></div>`);
    b.insertBefore(bro, f);
    const list = bro.querySelector('.ilist');
    const chip = (box, val, label, cur, set, color) => { const c = h(`<button style="padding:1px 7px;font-size:11px;border-radius:10px;${val === cur ? 'background:var(--acc);color:#111' : ''}${color ? ';border-color:' + color : ''}">${label}</button>`); c.onclick = () => { set(val === cur && val ? '' : val); G.renderList(); }; box.appendChild(c); };
    const statLine = d => [+d.atk ? '⚔️' + d.atk : '', +d.def ? '🛡️' + d.def : '', +d.hp ? '❤️' + d.hp : '', +d.spd ? '👟' + d.spd : '', +d.heal ? '✨' + d.heal : '', d.effect ? '[' + d.effect + ']' : ''].filter(Boolean).join(' ');
    let selId = null;
    let tip = document.getElementById('admItemTip'); if (!tip) { tip = h('<div id="admItemTip" style="position:fixed;z-index:9999;pointer-events:none;background:#141024ee;border:1px solid #4a4060;border-radius:6px;padding:6px 8px;font-size:12px;display:none;max-width:240px"></div>'); document.body.appendChild(tip); } tip.style.display = 'none';
    G.renderList = () => {
      const cnt = {}; for (const d of Object.values(defs.items)) cnt[d.type] = (cnt[d.type] || 0) + 1;
      const tb = bro.querySelector('.ty'); tb.innerHTML = ''; chip(tb, '', `전체 ${Object.keys(defs.items).length}`, IB.ty, v => IB.ty = v); for (const [k, n] of Object.entries(TY)) if (cnt[k]) chip(tb, k, `${n} ${cnt[k]}`, IB.ty, v => IB.ty = v);
      const rb = bro.querySelector('.ra'); rb.innerHTML = ''; chip(rb, '', '모든 등급', IB.ra, v => IB.ra = v); for (const [k, [n, c]] of Object.entries(RAR)) chip(rb, k, n, IB.ra, v => IB.ra = v, c);
      const qq = IB.q.trim().toLowerCase(); let L = Object.values(defs.items).filter(d => (!IB.ty || d.type === IB.ty) && (!IB.ra || d.rarity === IB.ra) && (!IB.ef || d.effect === IB.ef) && (!qq || (d.name + ' ' + (d.desc || '') + ' ' + d.id + ' ' + d.rarity + ' ' + (TY[d.type] || '')).toLowerCase().includes(qq)));
      const S2 = { name: (a, c) => a.name.localeCompare(c.name, 'ko'), type: (a, c) => (a.type || '').localeCompare(c.type || '') || a.name.localeCompare(c.name, 'ko'), rarity: (a, c) => RORD.indexOf(c.rarity) - RORD.indexOf(a.rarity), price: (a, c) => (+c.price || 0) - (+a.price || 0), atk: (a, c) => (+c.atk || 0) - (+a.atk || 0), def: (a, c) => (+c.def || 0) - (+a.def || 0), new: (a, c) => String(c.id).localeCompare(String(a.id)) }[IB.sort];
      L.sort(S2); bro.querySelector('.cnt').textContent = `${L.length}개 보기`; list.innerHTML = '';
      if (!L.length) { list.innerHTML = '<div class="small">찾는 아이템이 없어요</div>'; return; }
      if (IB.view === 'grid') { const grid = h('<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(66px,1fr));gap:4px"></div>');
        for (const d of L) { const rc = (RAR[d.rarity] || RAR.common)[1]; const c = h(`<div style="background:#0005;border:2px solid ${d.id === selId ? '#fff' : rc + '88'};border-radius:6px;padding:3px;text-align:center;cursor:pointer;position:relative"><div class="ic"></div><div style="font-size:10px;line-height:1.15;height:23px;overflow:hidden;color:${rc}">${esc(d.name)}</div></div>`);
          c.querySelector('.ic').appendChild(G.iconCanvas(d.img, 40, 'item'));
          c.onclick = () => { selId = d.id; fill(d); f.scrollIntoView({ behavior: 'smooth' }); G.renderList(); };
          c.oncontextmenu = e => { e.preventDefault(); S.emit('adm', { op: 'give', item: d.id, n: 1 }); G.toast(`${d.name} 지급`); };
          c.onmouseenter = e => { tip.style.display = 'block'; tip.innerHTML = `<b style="color:${rc}">${esc(d.name)}</b> <span class="small">${TY[d.type] || d.type} · ${(RAR[d.rarity] || RAR.common)[0]}</span><br>${statLine(d)}<br>💰 ${d.price}G${d.desc ? `<br><i>${esc(d.desc)}</i>` : ''}<br><span class="small">클릭: 편집 · 우클릭: 내게 지급</span>`; };
          c.onmousemove = e => { tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 10) + 'px'; }; c.onmouseleave = () => tip.style.display = 'none';
          grid.appendChild(c); } list.appendChild(grid); }
      else for (const d of L) { const c = h(`<div class="card"><div class="info"><b class="c-${d.rarity}">${esc(d.name)}</b><div class="s">${TY[d.type] || d.type} · ${statLine(d)} · ${d.price}G</div></div></div>`); c.prepend(G.iconCanvas(d.img, 36, 'item'));
        const bb = h('<div style="display:flex;flex-direction:column;gap:2px"></div>'); bb.appendChild(btn('편집', () => { selId = d.id; fill(d); f.scrollIntoView({ behavior: 'smooth' }); })); bb.appendChild(btn('내게 지급', () => S.emit('adm', { op: 'give', item: d.id, n: 1 }))); bb.appendChild(btn('삭제', () => { if (confirm(`${d.name}을(를) 삭제할까요?`)) S.emit('adm', { op: 'del', k: 'items', id: d.id }); }, 'danger')); c.appendChild(bb); list.appendChild(c); }
    };
    bro.querySelector('.iq').oninput = e => { IB.q = e.target.value; G.renderList(); }; bro.querySelector('.so').onchange = e => { IB.sort = e.target.value; G.renderList(); }; bro.querySelector('.ef').onchange = e => { IB.ef = e.target.value; G.renderList(); };
    bro.querySelector('.vg').onclick = () => { IB.view = 'grid'; G.renderList(); }; bro.querySelector('.vl').onclick = () => { IB.view = 'list'; G.renderList(); };
    // 편집 중인 아이템 삭제 버튼
    f.appendChild(btn('🗑️ 이 아이템 삭제', () => { const id = q('id').value; const d = defs.items[id]; if (d && confirm(`${d.name}을(를) 삭제할까요?`)) { S.emit('adm', { op: 'del', k: 'items', id }); fill(null); } }, 'danger'));
    G.renderList(); fill(null);
  }

  // ---------- 스킬 탭 ----------
  function tabSkill(b) {
    b.appendChild(h('<h4>✨ 스킬 만들기 / 수정</h4>'));
    const f = h(`<div class="form"><input type="hidden" class="id"><div class="row"><label>이름</label><input type="text" class="name" placeholder="예: 천둥 번개"></div>
      <div class="small">스킬 아이콘</div><div class="pk"></div>
      <div class="row"><label>종류</label><select class="kind">${opt('aoe', '주변 범위 공격')}${opt('target', '지정 위치 범위 공격 (마우스)')}${opt('proj', '투사체 발사')}${opt('dash', '돌진 공격')}${opt('heal', '회복 (최대체력 %)')}${opt('buff', '공격력 강화 (초)')}</select></div>
      <div class="row"><label>위력</label><input type="number" class="pow" value="1.5" step="0.1"><span class="small">공격력 배수 / 회복% / 강화 초</span></div>
      <div class="row"><label>반경</label><input type="number" class="r" value="1.5" step="0.1"><label>사거리</label><input type="number" class="range" value="6" step="0.5"></div>
      <div class="row"><label>쿨타임(초)</label><input type="number" class="cd" value="3" step="0.5"><label>필요 레벨</label><input type="number" class="lv" value="1"></div>
      <div class="row"><label>탄속</label><input type="number" class="speed" value="10"><label><input type="checkbox" class="pierce"> 관통</label><label>색</label><input type="color" class="color" value="#7ae0ff"></div>
      <div class="row"><label>설명</label><input type="text" class="desc"></div><div class="anims"></div></div>`);
    const pk = imgPicker('item', 'b:star', 32); f.querySelector('.pk').appendChild(pk.el);
    const q = c => f.querySelector('.' + c); let sae = null;
    const setAnims = an => { const box = f.querySelector('.anims'); box.innerHTML = ''; sae = animEditor(['effect', 'proj', 'cast', 'hit'], an, 64, ['effect', 'proj', 'cast', 'hit']); box.appendChild(animBox('스킬 이펙트 프레임 (터지는 이펙트·투사체·시전·타격) — 비우면 기본 이펙트', sae, true)); };
    const fill = d => { q('id').value = d ? d.id : ''; q('name').value = d ? d.name : ''; pk.value = d ? d.icon : 'b:star'; q('kind').value = d ? d.kind : 'aoe'; for (const k of ['pow', 'r', 'range', 'cd', 'lv', 'speed']) q(k).value = d ? d[k] : { pow: 1.5, r: 1.5, range: 6, cd: 3, lv: 1, speed: 10 }[k]; q('pierce').checked = !!(d && +d.pierce); q('color').value = d ? d.color : '#7ae0ff'; q('desc').value = d ? d.desc || '' : ''; setAnims(d ? d.anims : null); saveB.textContent = d ? '💾 수정 저장' : '✨ 스킬 만들기'; };
    const saveB = btn('✨ 스킬 만들기', () => { const def = { id: q('id').value, name: q('name').value, icon: pk.value, kind: q('kind').value, pierce: q('pierce').checked, color: q('color').value, desc: q('desc').value, anims: sae ? sae.value : {} }; for (const k of ['pow', 'r', 'range', 'cd', 'lv', 'speed']) def[k] = q(k).value; S.emit('adm', { op: 'skillDef', def }); });
    f.appendChild(saveB); f.appendChild(btn('새로 쓰기', () => fill(null))); b.appendChild(f);
    b.appendChild(h('<div class="small">플레이어는 "스킬북" 아이템을 쓰면 배워요. 몬스터 편집에서 스킬을 넣으면 몬스터도 써요 (범위 공격은 빨간 경고 표시 후 발동).</div>'));
    b.appendChild(h('<h4>📚 스킬 목록</h4>')); const list = h('<div></div>'); b.appendChild(list);
    const KN = { aoe: '주변', target: '지정', proj: '투사체', dash: '돌진', heal: '회복', buff: '강화' };
    G.renderList = () => { list.innerHTML = ''; for (const d of Object.values(defs.skills)) { const nA = Object.keys(d.anims || {}).length; const c = h(`<div class="card"><div class="info"><b style="color:${d.color}">${esc(d.name)}</b><div class="s">${KN[d.kind]} · 위력 ${d.pow} · 쿨 ${d.cd}s · Lv.${d.lv}${nA ? ' · 🎞️' + nA : ''}</div><div class="s">${esc(d.desc || '')}</div></div></div>`); c.prepend(G.iconCanvas(d.icon, 36, 'item'));
      const bb = h('<div style="display:flex;flex-direction:column;gap:2px"></div>'); bb.appendChild(btn('편집', () => { fill(d); $('#admBody').scrollTop = 0; })); bb.appendChild(btn('내가 배우기', () => S.emit('adm', { op: 'give', skill: d.id })));
      bb.appendChild(btn('스킬북 생성', () => { S.emit('adm', { op: 'item', def: { name: '스킬북: ' + d.name, img: 'b:book', type: 'skillbook', skill: d.id, price: 100 + d.lv * 50, rarity: 'rare', desc: d.desc } }); G.toast('📖 스킬북 아이템을 만들었어요 (NPC 상점이나 상자, 드랍에 넣어 보세요)'); }));
      bb.appendChild(btn('삭제', () => { if (confirm(`${d.name}을(를) 삭제할까요?`)) S.emit('adm', { op: 'del', k: 'skills', id: d.id }); }, 'danger')); c.appendChild(bb); list.appendChild(c); } };
    G.renderList(); fill(null);
  }

  // ---------- 캐릭터(스킨) 탭 ----------
  function tabSkin(b) {
    b.appendChild(h('<h4>🧍 플레이어 캐릭터 만들기 / 수정</h4>'));
    b.appendChild(h('<div class="small">동작마다 프레임 사진을 올려요. 옆모습 프레임은 오른쪽을 보는 그림 기준으로 왼쪽 이동 땐 자동 반전돼요. 앞/뒷모습 칸을 채우면 위·아래로 움직일 때 그걸 써요. (비운 칸은 기본 동작으로 대체)</div>'));
    const f = h(`<div class="form"><input type="hidden" class="id"><div class="row"><label>이름</label><input type="text" class="name" placeholder="예: 고양이 기사"></div>
      <div class="row"><label>크기</label><input type="number" class="size" value="1" step="0.1"><label><input type="checkbox" class="public" checked> 모두 선택 가능 (옷장)</label></div>
      <div class="row"><label><input type="checkbox" class="noWeapon"> 무기 그림 숨기기 (공격 모션에 무기 포함)</label><label><input type="checkbox" class="faceLeft"> 그림이 왼쪽을 봄</label></div><div class="anims"></div></div>`);
    const q = c => f.querySelector('.' + c); let kae = null;
    const setAnims = an => { const box = f.querySelector('.anims'); box.innerHTML = ''; kae = animEditor(['idle', 'walk', 'attack', 'hurt', 'cast', 'idle_down', 'walk_down', 'attack_down', 'idle_up', 'walk_up', 'attack_up'], an, 32); box.appendChild(animBox('동작 프레임', kae, true)); };
    const fill = d => { q('id').value = d ? d.id : ''; q('name').value = d ? d.name : ''; q('size').value = d ? d.size : 1; q('public').checked = d ? !!+d.public : true; q('noWeapon').checked = !!(d && +d.noWeapon); q('faceLeft').checked = !!(d && +d.faceLeft); setAnims(d ? d.anims : null); saveB.textContent = d ? '💾 수정 저장' : '✨ 캐릭터 만들기'; };
    const saveB = btn('✨ 캐릭터 만들기', () => { const an = kae ? kae.value : {}; if (!Object.keys(an).length) return G.toast('최소 한 동작의 프레임을 올려 주세요'); S.emit('adm', { op: 'skinDef', def: { id: q('id').value, name: q('name').value, size: q('size').value, public: q('public').checked, noWeapon: q('noWeapon').checked, faceLeft: q('faceLeft').checked, anims: an } }); });
    f.appendChild(saveB); f.appendChild(btn('새로 쓰기', () => fill(null))); b.appendChild(f);
    b.appendChild(h('<h4>📚 캐릭터 목록</h4>')); const list = h('<div></div>'); b.appendChild(list);
    G.renderList = () => { list.innerHTML = ''; for (const d of Object.values(defs.skins)) { const c = h(`<div class="card"><div class="info"><b>${esc(d.name)}</b><div class="s">${+d.public ? '👕 공개' : '🔒 지급 전용'} · 동작 ${Object.keys(d.anims || {}).length}개</div></div></div>`); c.prepend(G.iconCanvas(d.icon, 36));
      const bb = h('<div style="display:flex;flex-direction:column;gap:2px"></div>'); bb.appendChild(btn('편집', () => { fill(d); $('#admBody').scrollTop = 0; })); bb.appendChild(btn('내가 입기', () => S.emit('adm', { op: 'give', skin: d.id }))); bb.appendChild(btn('삭제', () => { if (confirm(`${d.name}을(를) 삭제할까요?`)) S.emit('adm', { op: 'del', k: 'skins', id: d.id }); }, 'danger')); c.appendChild(bb); list.appendChild(c); } };
    G.renderList(); fill(null);
  }

  // ---------- 제작·프로젝트 탭 ----------
  let pjRect = null;
  function tabCraft(b) {
    b.appendChild(h('<h4>🔨 제작법 만들기 / 수정</h4>'));
    const f = h(`<div class="form"><input type="hidden" class="id"><div class="row"><label>결과물</label><select class="out" style="flex:1"></select><input type="number" class="n" value="1" style="width:45px">개</div>
      <div class="row"><label>분야</label><select class="cat"></select><label>제작대</label><select class="st"></select></div>
      <div class="row"><label>걸리는 시간(초)</label><input type="number" class="tm" value="0" style="width:50px"><label>성공률%</label><input type="number" class="ch" value="100" style="width:50px"><label>대성공%</label><input type="number" class="gr" value="0" style="width:45px" title="대성공이면 결과물 2배"></div>
      <div class="row"><label>필요 레벨</label><input type="number" class="lv" value="0" style="width:45px"><label>필요 숙련도</label><input type="number" class="ml" value="0" style="width:45px"><label>경험치</label><input type="number" class="ex" value="0" style="width:50px"><label>숙련 경험</label><input type="number" class="me" value="5" style="width:45px"></div>
      <div class="row"><label><input type="checkbox" class="lr"> 🔒 배워야 함 (레시피 책)</label><label><input type="checkbox" class="hd"> 배우기 전엔 숨김</label><label><input type="checkbox" class="kf"> 실패 시 재료 일부 회수</label></div>
      <div class="row"><label>설명</label><input type="text" class="ds" placeholder="예: 할머니의 비법"></div>
      <div class="small">재료</div><div class="ins"></div><div class="small">덤으로 나오는 것 (확률)</div><div class="exs"></div></div>`);
    const q = c => f.querySelector('.' + c); const insEl = q('ins');
    const addIn = (id = '', n = 1) => { const r = h(`<div class="dropRow"><select class="ii" style="flex:1">${itemOpts(id, '(재료)')}</select><input type="number" class="in" value="${n}" style="width:55px">개<button>✕</button></div>`); r.querySelector('button').onclick = () => r.remove(); insEl.appendChild(r); };
    let exEd = null; const fill = d => { q('id').value = d ? d.id : ''; q('out').innerHTML = itemOpts(d ? d.out : '', '(아이템)'); q('n').value = d ? d.n : 1; q('st').innerHTML = stationOpts(d ? d.st : ''); q('cat').innerHTML = G.craftCats().map(c => opt(c.id, (c.icon || '') + ' ' + c.name, c.id === ((d && d.cat) || 'craft'))).join(''); q('tm').value = d ? d.time || 0 : 0; q('ch').value = d ? d.chance || 100 : 100; q('gr').value = d ? d.great || 0 : 0; q('lv').value = d ? d.lv || 0 : 0; q('ml').value = d ? d.mlv || 0 : 0; q('ex').value = d ? d.exp || 0 : 0; q('me').value = d && d.mexp != null ? d.mexp : 5; q('lr').checked = !!(d && d.learn); q('hd').checked = !!(d && d.hidden); q('kf').checked = !!(d && d.keepFail); q('ds').value = d ? d.desc || '' : ''; q('exs').innerHTML = ''; exEd = rowsEditor(d ? d.extra : [], sel => itemOpts(sel, '(아이템)'), [{ k: 'n', l: '개', d: 1, w: 40 }, { k: 'chance', l: '%', d: 50, w: 45 }], '+ 덤'); q('exs').appendChild(exEd); insEl.innerHTML = ''; for (const x of d ? d.ins : [{ id: '', n: 1 }]) addIn(x.id, x.n); saveB.textContent = d ? '💾 수정 저장' : '✨ 제작법 만들기'; };
    f.appendChild(btn('+ 재료', () => addIn()));
    const saveB = btn('✨ 제작법 만들기', () => S.emit('adm', { op: 'recipe', def: { id: q('id').value, out: q('out').value, n: q('n').value, st: q('st').value, cat: q('cat').value, time: q('tm').value, chance: q('ch').value, great: q('gr').value, lv: q('lv').value, mlv: q('ml').value, exp: q('ex').value, mexp: q('me').value, learn: q('lr').checked, hidden: q('hd').checked, keepFail: q('kf').checked, desc: q('ds').value, extra: exEd ? exEd.value() : [], ins: [...insEl.children].map(r => ({ id: r.querySelector('.ii').value, n: r.querySelector('.in').value })).filter(x => x.id) } }));
    f.appendChild(h('<br>')); f.appendChild(saveB); f.appendChild(btn('새로 쓰기', () => fill(null))); b.appendChild(f);
    const rf = h('<div class="row"></div>'); const rfil = h(`<select><option value="">전체 분야</option>${G.craftCats().map(c => opt(c.id, c.name)).join('')}</select>`); rf.appendChild(rfil); b.appendChild(rf); rfil.onchange = () => G.renderList();
    const rl = h('<div style="max-height:260px;overflow-y:auto"></div>'); b.appendChild(rl);
    // 분야(카테고리) 관리
    b.appendChild(h('<h4>🗂️ 제작 분야 (탭) — 새 분야를 만들어 보세요</h4>'));
    const cf = h('<div class="form"><div class="cl"></div></div>'); const cl0 = cf.querySelector('.cl');
    const addC = (c = { id: '', name: '', icon: '📦' }) => { const r = h(`<div class="dropRow"><input type="text" class="ci" value="${esc(c.icon || '')}" style="width:34px"><input type="text" class="cn" value="${esc(c.name)}" placeholder="이름 (예: 양조)" style="flex:1"><input type="text" class="cd" value="${esc(c.id)}" placeholder="영문 ID (예: brew)" style="width:110px"><button>✕</button></div>`); r.querySelector('button').onclick = () => r.remove(); cl0.appendChild(r); };
    for (const c of G.craftCats()) addC(c); cf.appendChild(btn('+ 분야', () => addC()));
    cf.appendChild(btn('💾 분야 저장', () => S.emit('adm', { op: 'settings', s: { cats: [...cl0.children].map(r => ({ id: r.querySelector('.cd').value.trim(), name: r.querySelector('.cn').value.trim(), icon: r.querySelector('.ci').value.trim() })) } })));
    b.appendChild(cf); b.appendChild(h('<div class="small">분야마다 숙련도가 따로 쌓여요 (숙련도 1레벨당 성공률 +1%, 대성공 +0.5%). 나만의 제작대는 🧱오브젝트 탭에서 종류를 "제작대"로 만들면 여기서 고를 수 있어요.</div>'));
    // 낚시 표
    b.appendChild(h('<h4>🎣 낚시 표 (기본) — 구역마다 따로 정하려면 🗺️구역 탭</h4>'));
    const fishEd = rowsEditor(defs.settings.fishTable || [], sel => itemOpts(sel, '(아이템)'), [{ k: 'n', l: '개', d: 1, w: 38 }, { k: 'chance', l: '확률', d: 10, w: 45, step: 0.1 }, { k: 'lv', l: 'Lv↑', d: 0, w: 38 }, { k: 'night', l: '밤에만', chk: 1 }], '+ 물고기');
    b.appendChild(fishEd); b.appendChild(btn('💾 낚시 표 저장', () => S.emit('adm', { op: 'settings', s: { fishTable: fishEd.value() } })));
    b.appendChild(h('<div class="small">확률은 서로의 비율이에요 (60:30:10 → 60%·30%·10%). 낚시는 효과가 "낚싯대"인 아이템을 물가에서 쓰면 돼요.</div>'));
    b.appendChild(h('<h4>📋 공동 프로젝트 (모두가 재료를 모으면 세상이 바뀜)</h4>'));
    const pf = h(`<div class="form"><input type="hidden" class="id"><div class="row"><label>이름</label><input type="text" class="nm" placeholder="예: 북쪽 강 다리 놓기"></div><div class="row"><label>설명</label><input type="text" class="ds"></div><div class="small">필요 재료</div><div class="need"></div>
      <div class="row"><label>완성 효과</label><select class="et">${opt('buff', '✨ 축복 (경험치/드랍 배율)')}${opt('build', '🏗️ 영역에 건설')}${opt('none', '기록만')}</select><label><input type="checkbox" class="rp"> 반복</label></div>
      <div class="row eb"><label>경험치×</label><input type="number" class="ex" value="1.5" step="0.1" style="width:50px"><label>드랍×</label><input type="number" class="dr" value="1.2" step="0.1" style="width:50px"><input type="number" class="mn" value="60" style="width:50px">분</div>
      <div class="row eu"><label>바닥</label><select class="tl">${opt('', '(그대로)')}${Object.keys(G.BT).map(k => opt(k, G.BT[k].n)).join('')}</select><label>오브젝트</label><select class="ob">${opt('-', '(그대로)')}${opt('', '(비우기)')}${Object.keys(G.BO).map(k => opt(k, G.BO[k].n)).join('')}</select></div><div class="row eu"><span class="rc small">영역 없음</span></div></div>`);
    const pq = c => pf.querySelector('.' + c); const needEl = pq('need');
    const addNeed = (id = '', n = 50) => { const r = h(`<div class="dropRow"><select class="ni" style="flex:1">${itemOpts(id, '(재료)')}</select><input type="number" class="nn" value="${n}" style="width:60px">개<button>✕</button></div>`); r.querySelector('button').onclick = () => r.remove(); needEl.appendChild(r); };
    const showEt = () => { const t = pq('et').value; pf.querySelectorAll('.eb').forEach(x => x.style.display = t === 'buff' ? '' : 'none'); pf.querySelectorAll('.eu').forEach(x => x.style.display = t === 'build' ? '' : 'none'); pq('rc').textContent = pjRect ? `영역 (${pjRect.x},${pjRect.y}) ${pjRect.w}×${pjRect.h}` : '영역 없음'; };
    pq('et').onchange = showEt;
    const pfill = d => { pq('id').value = d ? d.id : ''; pq('nm').value = d ? d.name : ''; pq('ds').value = d ? d.desc : ''; needEl.innerHTML = ''; for (const x of d ? d.need : [{ id: 'it_wood', n: 100 }]) addNeed(x.id, x.n); const e = (d && d.eff) || {}; pq('et').value = e.type || 'buff'; pq('ex').value = e.exp || 1.5; pq('dr').value = e.drop || 1.2; pq('mn').value = e.min || 60; pq('tl').value = e.tile || ''; pq('ob').value = e.obj === undefined ? '-' : e.obj; pq('rp').checked = !!(d && d.repeat); pjRect = e.rect || null; showEt(); psave.textContent = d ? '💾 수정 저장' : '✨ 프로젝트 만들기'; };
    pf.appendChild(btn('+ 재료', () => addNeed())); pf.appendChild(btn('📐 건설 영역 드래그', () => { setTool({ type: 'pjRect' }, '건설 영역: 맵에서 드래그'); G._pjCb = r => { pjRect = r; showEt(); }; }));
    const psave = btn('✨ 프로젝트 만들기', () => { const ob = pq('ob').value; S.emit('adm', { op: 'project', def: { id: pq('id').value, name: pq('nm').value, desc: pq('ds').value, repeat: pq('rp').checked, need: [...needEl.children].map(r => ({ id: r.querySelector('.ni').value, n: r.querySelector('.nn').value })).filter(x => x.id), eff: { type: pq('et').value, exp: pq('ex').value, drop: pq('dr').value, min: pq('mn').value, rect: pjRect, tile: pq('tl').value, obj: ob === '-' ? undefined : ob } } }); });
    pf.appendChild(h('<br>')); pf.appendChild(psave); pf.appendChild(btn('새로 쓰기', () => pfill(null))); b.appendChild(pf);
    const pl = h('<div></div>'); b.appendChild(pl);
    b.appendChild(h('<h4>🚩 플레이어 영토</h4>')); const cl = h('<div></div>'); b.appendChild(cl);
    G.renderList = () => {
      rl.innerHTML = ''; const SN = k => (G.BO[k] || defs.objDefs[k] || {}).n || ''; const CN = {}; for (const c of G.craftCats()) CN[c.id] = (c.icon || '') + c.name;
      for (const r of Object.values(defs.recipes || {})) { const it = defs.items[r.out]; if (!it) continue; if (rfil.value && (r.cat || 'craft') !== rfil.value) continue; const c = h(`<div class="card"><div class="info"><b>${esc(it.name)} ×${r.n}</b> <span class="s">${CN[r.cat || 'craft'] || r.cat || ''} · ${SN(r.st)}${+r.time ? ' · ' + r.time + '초' : ''}${(r.chance || 100) < 100 ? ' · ' + r.chance + '%' : ''}${r.learn ? ' · 🔒' : ''}</span><div class="s">${r.ins.map(x => esc((defs.items[x.id] || {}).name || '?') + ' ' + x.n).join(' + ')}</div></div></div>`); c.prepend(G.itemIcon(r.out, 28)); c.appendChild(btn('편집', () => fill(r))); c.appendChild(btn('✕', () => S.emit('adm', { op: 'del', k: 'recipes', id: r.id }), 'danger')); rl.appendChild(c); }
      pl.innerHTML = ''; for (const pj of Object.values(defs.projects || {})) { const tot = pj.need.reduce((a, x) => a + x.n, 0), have = pj.need.reduce((a, x) => a + Math.min(x.n, pj.have[x.id] || 0), 0); const c = h(`<div class="card"><div class="info"><b>${esc(pj.name)}</b> ${pj.done ? '✅' : ''}<div class="s">진행 ${Math.round(have / Math.max(1, tot) * 100)}% · 게시판 ${Object.values(G.MAP.meta).filter(m => m.project === pj.id).length}개</div></div></div>`);
        const bb = h('<div style="display:flex;flex-direction:column;gap:2px"></div>'); bb.appendChild(btn('편집', () => pfill(pj))); bb.appendChild(btn('게시판 놓기', () => setTool({ type: 'board', pid: pj.id }, `[${pj.name}] 게시판 놓을 곳 클릭`))); bb.appendChild(btn('즉시 완성', () => S.emit('adm', { op: 'projectFinish', id: pj.id }))); bb.appendChild(btn('초기화', () => S.emit('adm', { op: 'projectReset', id: pj.id }))); bb.appendChild(btn('삭제', () => { if (confirm('삭제할까요?')) S.emit('adm', { op: 'del', k: 'projects', id: pj.id }); }, 'danger')); c.appendChild(bb); pl.appendChild(c); }
      cl.innerHTML = ''; const cs = Object.values(defs.claims || {}); if (!cs.length) cl.innerHTML = '<div class="small">아직 없음</div>'; for (const c0 of cs) { const c = h(`<div class="card"><div class="info"><b>🚩 ${esc(c0.name)}</b><div class="s">(${c0.x}, ${c0.y}) · 친구 ${(c0.friends || []).length}명</div></div></div>`); c.appendChild(btn('가기', () => S.emit('adm', { op: 'tp', x: c0.x + 0.5, y: c0.y + 1.5 }))); c.appendChild(btn('몰수', () => { if (confirm('이 영토를 없앨까요?')) S.emit('adm', { op: 'unclaim', id: c0.id }); }, 'danger')); cl.appendChild(c); }
    };
    G.renderList(); fill(null); pfill(null);
  }

  // ---------- NPC 탭 (여러 퀘스트 편집) ----------
  const QT = [['kill', '⚔️ 몬스터 처치'], ['item', '📦 아이템 모으기/가져오기'], ['deliver', '🚚 다른 NPC에게 배달'], ['talk', '💬 NPC와 대화'], ['visit', '📍 장소 방문'], ['zone', '🗺️ 구역 들어가기'], ['level', '⭐ 레벨 달성'],
    ['harvest', '🪓 채집 (나무·바위 등)'], ['craft', '🔨 제작·요리'], ['fish', '🎣 낚시'], ['build', '🏗️ 블록 설치'], ['use', '🧪 아이템 사용'], ['buy', '🛒 상점에서 사기'], ['sell', '💰 상점에 팔기'],
    ['gold', '🪙 골드 모으기'], ['spend', '💸 골드 내기 (완료 때 차감)'], ['equip', '🛡️ 장비 착용'], ['skill', '✨ 스킬 사용'], ['pvp', '⚔️ 결투 승리'], ['karma', '😇 선행 점수'], ['mastery', '🎓 숙련도 달성'], ['quest', '📜 다른 퀘스트 완료'], ['die', '💀 쓰러지기']];
  const QCATS = [['main', '⭐ 메인'], ['side', '📜 서브'], ['daily', '🔁 일일'], ['event', '🎉 이벤트'], ['hunt', '⚔️ 토벌'], ['craft', '🔨 제작']];
  function questEditor(q, onChange) {
    q = q || { id: '', title: '새 퀘스트', text: '', prog: '', doneText: '고마워!', req: { lv: 1, after: '' }, objs: [{ type: 'kill', mon: '', n: 5 }], rewards: { items: [], gold: 50, exp: 50, karma: 0, skill: '', skin: '' }, repeat: 0 };
    const R = q.rewards || {}, Rq = q.req || {};
    const allQ = []; for (const n of Object.values(defs.npcs)) for (const x of n.quests || []) if (x.id !== q.id) allQ.push([x.id, `${n.name}: ${x.title}`]);
    const qOpts = (sel, none = '(없음)') => opt('', none) + allQ.map(([v, t]) => opt(v, t, v === sel)).join('');
    const npcOpts = (sel, none = '(NPC)') => opt('', none) + Object.values(defs.npcs).map(n => opt(n.id, n.name, n.id === sel)).join('');
    const zoneOpts = (sel, none = '(구역)') => opt('', none) + Object.values(defs.zones || {}).map(z => opt(z.id, z.name, z.id === sel)).join('');
    const skillOpts = (sel, none = '(없음)') => opt('', none) + Object.values(defs.skills).map(k => opt(k.id, k.name, k.id === sel)).join('');
    const catOpts = (sel, none) => (none ? opt('', none) : '') + G.craftCats().concat([{ id: 'fish', name: '낚시' }]).map(c => opt(c.id, c.name, c.id === sel)).join('');
    const objOpts = (sel) => opt('', '(아무거나)') + Object.entries(G.BO).filter(([k, d]) => d.harvest !== false).map(([k, d]) => opt(k, d.n, k === sel)).join('') + Object.values(defs.objDefs).map(d => opt(d.id, '⭐ ' + d.n, d.id === sel)).join('');
    const el = h(`<div class="form" style="border-color:#7a5aa8">
      <div class="row"><label>제목</label><input type="text" class="qt" value="${esc(q.title)}" style="flex:1"><input type="text" class="qic" value="${esc(q.icon || '')}" placeholder="아이콘" style="width:46px"><select class="qcat">${QCATS.map(([v, t]) => opt(v, t, v === (q.cat || 'side'))).join('')}</select></div>
      <div class="small">처음 말 걸 때 (부탁 내용)</div><textarea class="qx" rows="2">${esc(q.text || '')}</textarea>
      <div class="row"><label>진행 중</label><input type="text" class="qp" value="${esc(q.prog || '')}" style="flex:1"></div>
      <div class="row"><label>완료</label><input type="text" class="qd" value="${esc(q.doneText || '')}" style="flex:1"></div>
      <div class="row"><label>실패</label><input type="text" class="qf" value="${esc(q.failText || '')}" style="flex:1" placeholder="시간 초과·쓰러졌을 때"></div>
      <details><summary class="small" style="color:var(--acc);cursor:pointer">🔐 받을 수 있는 조건</summary>
        <div class="row"><label>레벨</label><input type="number" class="rl" value="${Rq.lv || 1}" style="width:50px">~<input type="number" class="rlx" value="${Rq.maxLv || 0}" style="width:50px" title="0 = 제한 없음"><label>선행</label><input type="number" class="rkmin" value="${Rq.karmaMin == null ? -9999 : Rq.karmaMin}" style="width:60px">~<input type="number" class="rkmax" value="${Rq.karmaMax == null ? 9999 : Rq.karmaMax}" style="width:60px"></div>
        <div class="row"><label>먼저 끝낼 퀘스트</label><select class="ra" style="flex:1">${qOpts(Rq.after)}</select></div>
        <div class="row"><label>이걸 끝냈으면 못 받음</label><select class="rna" style="flex:1">${qOpts(Rq.notAfter)}</select></div>
        <div class="row"><label>가지고 있어야 할 아이템</label><select class="rit" style="flex:1">${itemOpts(Rq.item, '(없음)')}</select></div>
        <div class="row"><label>알아야 할 스킬</label><select class="rsk" style="flex:1">${skillOpts(Rq.skill)}</select><label>수락 비용</label><input type="number" class="rfee" value="${Rq.fee || 0}" style="width:60px">G</div>
        <div class="row"><label><input type="checkbox" class="rpvp" ${Rq.pvp ? 'checked' : ''}> PvP 켠 사람만</label><label><input type="checkbox" class="rnight" ${Rq.night ? 'checked' : ''}> 밤에만 받을 수 있음</label></div></details>
      <div class="small" style="margin-top:6px;color:var(--acc)">🎯 목표 (모두 채우면 완료 · 최대 10개)</div><div class="objs"></div>
      <details><summary class="small" style="color:var(--acc);cursor:pointer">⚙️ 진행 방식</summary>
        <div class="row"><label>시간 제한</label><input type="number" class="tl" value="${q.timeLimit ? +(q.timeLimit / 60).toFixed(1) : 0}" step="0.5" style="width:60px">분 <span class="small">(0 = 없음)</span><label><input type="checkbox" class="fd" ${q.failDeath ? 'checked' : ''}> 💀 쓰러지면 실패</label></div>
        <div class="row"><label>보고할 NPC</label><select class="tn" style="flex:1">${npcOpts(q.turnin, '(퀘스트 준 NPC)')}</select></div>
        <div class="row"><label>끝나면 바로 시작할 퀘스트</label><select class="nx" style="flex:1">${qOpts(q.next)}</select></div>
        <div class="row"><label><input type="checkbox" class="au" ${q.auto ? 'checked' : ''}> ⚡ 목표 달성 즉시 자동 완료</label><label><input type="checkbox" class="hd" ${q.hidden ? 'checked' : ''}> 🙈 조건 안 되면 아예 숨김</label></div>
        <div class="row"><label><input type="checkbox" class="gl" ${q.global ? 'checked' : ''}> 🌍 서버 공동 퀘스트 (모두의 진행도가 합쳐짐)</label></div>
        <div class="row"><label><input type="checkbox" class="rp" ${q.repeat ? 'checked' : ''}> 🔁 반복</label><label>다시 받기까지</label><input type="number" class="cd" value="${q.cd || 0}" style="width:50px">시간<label>최대</label><input type="number" class="mdn" value="${q.maxDone || 0}" style="width:50px">회 <span class="small">(0 = 무제한)</span></div></details>
      <div class="small" style="margin-top:6px;color:var(--acc)">🎁 보상</div><div class="ritems"></div><div class="small">🎁 하나 골라 받는 보상 (택1)</div><div class="rchoice"></div>
      <div class="row"><label>골드</label><input type="number" class="rg" value="${R.gold || 0}" style="width:70px"><label>경험치</label><input type="number" class="re" value="${R.exp || 0}" style="width:70px"><label>선행</label><input type="number" class="rk" value="${R.karma || 0}" style="width:45px"></div>
      <div class="row"><label>스킬</label><select class="rs">${skillOpts(R.skill)}</select><label>외형</label><select class="rn">${opt('', '(없음)')}${Object.values(defs.skins).map(k => opt(k.id, k.name, k.id === R.skin)).join('')}</select></div>
      <div class="row"><label>🏅 칭호</label><input type="text" class="rtt" value="${esc(R.title || '')}" placeholder="예: 슬라임 사냥꾼" style="flex:1"></div>
      <div class="row"><label>🎓 숙련도</label><select class="rmc">${catOpts(R.mcat, '(없음)')}</select>+<input type="number" class="rme" value="${R.mexp || 0}" style="width:60px"></div>
      <div class="row"><label>💪 버프</label><select class="rbf">${opt('', '(없음)')}${opt('atk', '공격', R.buff === 'atk')}${opt('spd', '속도', R.buff === 'spd')}${opt('def', '방어', R.buff === 'def')}</select><input type="number" class="rbs" value="${R.buffSec || 60}" style="width:55px">초<label><input type="checkbox" class="rhl" ${R.heal ? 'checked' : ''}> 완전 회복</label><label><input type="checkbox" class="ran" ${R.announce ? 'checked' : ''}> 📢 서버 전체 알림</label></div>
      <div class="row"><label>🌀 완료 후 이동</label>x<input type="number" class="rtx" value="${R.tpx >= 0 ? R.tpx : -1}" style="width:55px">y<input type="number" class="rty" value="${R.tpy >= 0 ? R.tpy : -1}" style="width:55px"><button class="rtpick">📍 찍기</button><span class="small">(-1 = 안 함)</span></div>
      <div class="small">📗 배우는 레시피</div><div class="rrec"></div>
      <div class="row qb"></div></div>`);
    const objs = el.querySelector('.objs'), g0 = c => el.querySelector(c);
    const addObj = (o = { type: 'kill', n: 5 }) => {
      const r = h(`<div style="background:#0003;border-radius:4px;padding:4px;margin:3px 0"><div class="row" style="margin:0"><select class="ot" style="flex:1">${QT.map(([v, t]) => opt(v, t, v === o.type)).join('')}</select><button class="danger">✕</button></div><div class="row op" style="margin:2px 0;flex-wrap:wrap"></div>
        <details><summary class="small" style="cursor:pointer">추가 조건</summary><div class="row"><label>표시 이름</label><input type="text" class="ol2" value="${esc(o.type !== 'visit' ? o.label || '' : '')}" placeholder="(자동)" style="flex:1"></div><div class="row"><label>이 구역에서만</label><select class="oiz">${zoneOpts(o.inZone, '(어디서나)')}</select></div><div class="row"><label><input type="checkbox" class="onight" ${o.night ? 'checked' : ''}> 밤에만</label><label><input type="checkbox" class="oinv" ${o.inv ? 'checked' : ''}> 침공 중에만</label><label><input type="checkbox" class="ohid" ${o.hidden ? 'checked' : ''}> 달성 전엔 ??? 로 숨김</label></div></details></div>`);
      const N = (v, u = '') => `<input type="number" class="on" value="${v}" style="width:60px">${u}`;
      const draw = () => { const t = r.querySelector('.ot').value; const p = r.querySelector('.op'); const n0 = o.n || 1;
        const H = { kill: `<select class="om" style="flex:1">${monOpts(o.mon, '(아무 몬스터)')}</select>${N(o.n || 5, '마리')}<label><input type="checkbox" class="obo" ${o.boss ? 'checked' : ''}> 보스만</label>`,
          item: `<select class="oi" style="flex:1">${itemOpts(o.item, '(아이템)')}</select>${N(o.n || 5, '개')}<label><input type="checkbox" class="ok" ${o.take !== 0 ? 'checked' : ''}> 제출 시 가져감</label>`,
          deliver: `<select class="oi" style="flex:1">${itemOpts(o.item, '(아이템)')}</select>${N(n0, '개를')}<select class="onp">${npcOpts(o.npc)}</select>에게`,
          talk: `<select class="onp" style="flex:1">${npcOpts(o.npc)}</select>`,
          visit: `x<input type="number" class="ox" value="${o.x || 0}" style="width:50px">y<input type="number" class="oy" value="${o.y || 0}" style="width:50px">반경<input type="number" class="or" value="${o.r || 3}" style="width:40px"><input type="text" class="ol" placeholder="표시 이름 (예: 버려진 탑)" value="${esc(o.label || '')}" style="flex:1"><button class="pick">📍 찍기</button>`,
          zone: `<select class="oz" style="flex:1">${zoneOpts(o.zone)}</select>`, level: `레벨 <input type="number" class="olv" value="${o.lv || 5}" style="width:55px"> 이상`,
          harvest: `<select class="oo" style="flex:1">${objOpts(o.obj)}</select>${N(o.n || 10, '번')}`, craft: `<select class="oi" style="flex:1">${itemOpts(o.item, '(아무거나)')}</select><select class="oc">${catOpts(o.cat, '(모든 분야)')}</select>${N(o.n || 3, '개')}`,
          fish: `<select class="oi" style="flex:1">${itemOpts(o.item, '(아무거나)')}</select>${N(o.n || 3, '마리')}`, build: `<select class="oi" style="flex:1">${itemOpts(o.item, '(아무 블록)')}</select>${N(o.n || 10, '개')}`,
          use: `<select class="oi" style="flex:1">${itemOpts(o.item, '(아무거나)')}</select>${N(o.n || 3, '번')}`, buy: `<select class="oi" style="flex:1">${itemOpts(o.item, '(아무거나)')}</select>${N(o.n || 1, '번')}`, sell: `<select class="oi" style="flex:1">${itemOpts(o.item, '(아무거나)')}</select>${N(o.n || 5, '번')}`,
          gold: N(o.n || 500, 'G 가지고 있기'), spend: N(o.n || 200, 'G (완료할 때 가져감)'), equip: `<select class="oi" style="flex:1">${itemOpts(o.item, '(장비)')}</select> 착용`, skill: `<select class="osk" style="flex:1">${skillOpts(o.skill, '(아무 스킬)')}</select>${N(o.n || 5, '번')}`,
          pvp: N(o.n || 1, '번 승리'), karma: N(o.n || 20, '점 이상'), mastery: `<select class="oc">${catOpts(o.cat)}</select> 숙련도 <input type="number" class="on" value="${o.n || 2}" style="width:50px"> 레벨`, quest: `<select class="oq" style="flex:1">${qOpts(o.quest, '(퀘스트)')}</select>`, die: N(o.n || 1, '번') };
        p.innerHTML = H[t] || '';
        const pb = p.querySelector('.pick'); if (pb) pb.onclick = () => { setTool({ type: 'qpick' }, '퀘스트 장소: 맵 클릭'); G._qpick = (x, y) => { p.querySelector('.ox').value = x; p.querySelector('.oy').value = y; }; }; };
      r.querySelector('.ot').onchange = draw; r.querySelector('button.danger').onclick = () => r.remove(); draw(); objs.appendChild(r); };
    for (const o of q.objs || []) addObj(o);
    const itEd = rowsEditor(R.items || [], sel => itemOpts(sel, '(아이템)'), [{ k: 'n', l: '개', d: 1, w: 50 }], '+ 보상 아이템'); g0('.ritems').appendChild(itEd);
    const chEd = rowsEditor(R.choice || [], sel => itemOpts(sel, '(아이템)'), [{ k: 'n', l: '개', d: 1, w: 50 }], '+ 선택지'); g0('.rchoice').appendChild(chEd);
    const rcEd = rowsEditor((R.recipes || []).map(id => ({ id })), sel => opt('', '(레시피)') + Object.values(defs.recipes || {}).map(rc => opt(rc.id, ((defs.items[rc.out] || {}).name || '?') + (rc.learn ? ' 🔒' : ''), rc.id === sel)).join(''), [], '+ 레시피'); g0('.rrec').appendChild(rcEd);
    g0('.rtpick').onclick = () => { setTool({ type: 'qpick' }, '완료 후 이동할 곳: 맵 클릭'); G._qpick = (x, y) => { g0('.rtx').value = x; g0('.rty').value = y; }; };
    const qb = g0('.qb'); qb.appendChild(btn('+ 목표', () => addObj()));
    const v = c => g0(c).value, ck = c => g0(c).checked ? 1 : 0;
    const val = () => ({ id: q.id, title: v('.qt'), icon: v('.qic'), cat: v('.qcat'), text: v('.qx'), prog: v('.qp'), doneText: v('.qd'), failText: v('.qf'),
      req: { lv: +v('.rl') || 1, maxLv: +v('.rlx') || 0, after: v('.ra'), notAfter: v('.rna'), karmaMin: +v('.rkmin'), karmaMax: +v('.rkmax'), item: v('.rit'), skill: v('.rsk'), fee: +v('.rfee') || 0, pvp: ck('.rpvp'), night: ck('.rnight') },
      objs: [...objs.children].map(r => { const t = r.querySelector('.ot').value, g = c => r.querySelector(c), gv = (c, d = '') => g(c) ? g(c).value : d; return { type: t, mon: gv('.om'), item: gv('.oi'), npc: gv('.onp'), obj: gv('.oo'), zone: gv('.oz'), cat: gv('.oc'), skill: gv('.osk'), quest: gv('.oq'), n: g('.on') ? +g('.on').value : 1, take: g('.ok') ? (g('.ok').checked ? 1 : 0) : 0, boss: g('.obo') && g('.obo').checked ? 1 : 0,
        x: g('.ox') ? +g('.ox').value : 0, y: g('.oy') ? +g('.oy').value : 0, r: g('.or') ? +g('.or').value : 3, label: t === 'visit' ? gv('.ol') : gv('.ol2'), lv: g('.olv') ? +g('.olv').value : 1, inZone: gv('.oiz'), night: g('.onight').checked ? 1 : 0, inv: g('.oinv').checked ? 1 : 0, hidden: g('.ohid').checked ? 1 : 0 }; }),
      rewards: { items: itEd.value(), choice: chEd.value(), gold: +v('.rg') || 0, exp: +v('.re') || 0, karma: +v('.rk') || 0, skill: v('.rs'), skin: v('.rn'), title: v('.rtt'), mcat: v('.rmc'), mexp: +v('.rme') || 0, buff: v('.rbf'), buffSec: +v('.rbs') || 60, heal: ck('.rhl'), announce: ck('.ran'), tpx: +v('.rtx'), tpy: +v('.rty'), recipes: rcEd.value().map(x => x.id) },
      timeLimit: Math.round((+v('.tl') || 0) * 60), failDeath: ck('.fd'), turnin: v('.tn'), next: v('.nx'), auto: ck('.au'), hidden: ck('.hd'), global: ck('.gl'), repeat: ck('.rp'), cd: +v('.cd') || 0, maxDone: +v('.mdn') || 0 });
    return { el, get value() { return val(); } };
  }
  function tabNpc(b) {
    b.appendChild(h('<h4>🧙 NPC 만들기 / 수정</h4>'));
    const f = h(`<div class="form"><input type="hidden" class="id"><div class="row"><label>이름</label><input type="text" class="name" placeholder="예: 수상한 고양이 상인"></div><div class="pk"></div>
      <div class="small">평소 대사 (한 줄에 하나씩)</div><textarea class="lines" rows="3" placeholder="안녕! 오늘 날씨 좋다냥"></textarea>
      <div class="small">상점 품목 (체크한 아이템을 팔아요)</div><input type="text" class="shf" placeholder="🔍 아이템 검색" style="width:100%;margin-bottom:3px"><div class="shop" style="max-height:110px;overflow-y:auto;background:#0004;padding:4px;border-radius:4px"></div>
      <div class="small" style="margin-top:8px;color:var(--acc)">📜 퀘스트 목록 (여러 개 가능 · 선행 퀘스트로 연결하면 퀘스트 라인)</div><div class="qlist"></div><div class="qedit"></div><div class="anims"></div></div>`);
    const pk = imgPicker('npc', 'b:villager', 32); f.querySelector('.pk').appendChild(pk.el);
    let nae = null, quests = [], qed = null, qedIdx = -1; const setAnims = an => { const box = f.querySelector('.anims'); box.innerHTML = ''; nae = animEditor(['idle', 'talk'], an, 32); box.appendChild(animBox('NPC 애니메이션 (가만히·대화 중)', nae, an && Object.keys(an).length)); };
    const q = c => f.querySelector('.' + c);
    const commitQ = () => { if (qed && qedIdx >= 0) quests[qedIdx] = qed.value; };
    const drawQ = () => { const L = q('qlist'); L.innerHTML = ''; quests.forEach((x, i) => { const c = h(`<div class="card" style="margin:2px 0;${i === qedIdx ? 'border-color:var(--acc)' : ''}"><div class="info"><b>${i + 1}. ${esc(x.title)}</b>${x.repeat ? ' 🔁' : ''}<div class="s">목표 ${x.objs.length}개 · ${x.req.after ? '선행 있음 · ' : ''}Lv.${x.req.lv}+</div></div></div>`);
        c.appendChild(btn(i === qedIdx ? '편집 중' : '편집', () => { commitQ(); qedIdx = i; qed = questEditor(quests[i]); q('qedit').innerHTML = ''; q('qedit').appendChild(qed.el); drawQ(); })); c.appendChild(btn('▲', () => { if (!i) return; commitQ(); [quests[i - 1], quests[i]] = [quests[i], quests[i - 1]]; if (qedIdx === i) qedIdx--; else if (qedIdx === i - 1) qedIdx++; drawQ(); })); c.appendChild(btn('✕', () => { if (!confirm('이 퀘스트를 지울까요?')) return; commitQ(); quests.splice(i, 1); if (qedIdx === i) { qedIdx = -1; qed = null; q('qedit').innerHTML = ''; } else if (qedIdx > i) qedIdx--; drawQ(); }, 'danger')); L.appendChild(c); });
      L.appendChild(btn('+ 퀘스트 추가', () => { commitQ(); quests.push(questEditor(null).value); qedIdx = quests.length - 1; qed = questEditor(quests[qedIdx]); q('qedit').innerHTML = ''; q('qedit').appendChild(qed.el); drawQ(); })); };
    const drawShop = (sel) => { const t = q('shf').value.trim(); q('shop').innerHTML = Object.values(defs.items).filter(i => !t || i.name.includes(t)).map(i => `<label style="display:block"><input type="checkbox" value="${i.id}" ${sel.includes(i.id) ? 'checked' : ''}> ${esc(i.name)} <span class="small">${i.price}G</span></label>`).join(''); };
    let shopSel = [];
    q('shf').oninput = () => { shopSel = [...new Set([...shopSel.filter(id => !q('shop').querySelector(`input[value="${id}"]`)), ...[...q('shop').querySelectorAll('input:checked')].map(x => x.value)])]; drawShop(shopSel); };
    const curShop = () => [...new Set([...shopSel.filter(id => !q('shop').querySelector(`input[value="${id}"]`)), ...[...q('shop').querySelectorAll('input:checked')].map(x => x.value)])];
    const fill = d => { q('id').value = d ? d.id : ''; q('name').value = d ? d.name : ''; pk.value = d ? d.img : 'b:villager'; q('lines').value = d ? d.lines.join('\n') : ''; shopSel = d ? d.shop.slice() : []; q('shf').value = ''; drawShop(shopSel);
      quests = d ? JSON.parse(JSON.stringify(d.quests || [])) : []; qed = null; qedIdx = -1; q('qedit').innerHTML = ''; drawQ(); saveB.textContent = d ? '💾 수정 저장' : '✨ 내 위치에 NPC 만들기'; setAnims(d ? d.anims : null); };
    const saveB = btn('✨ 내 위치에 NPC 만들기', () => { commitQ(); const id = q('id').value; const ex = defs.npcs[id]; const def = { id, anims: nae ? nae.value : {}, name: q('name').value, img: pk.value, lines: q('lines').value.split('\n'), shop: curShop(), x: ex ? ex.x : Math.floor(G.pos.x), y: ex ? ex.y : Math.floor(G.pos.y) + 1, quests }; S.emit('adm', { op: 'npc', def }); });
    f.appendChild(saveB); f.appendChild(btn('새로 쓰기', () => fill(null))); b.appendChild(f);
    b.appendChild(h('<h4>📚 NPC 목록</h4>')); const list = h('<div></div>'); b.appendChild(list);
    G.renderList = () => { list.innerHTML = ''; for (const d of Object.values(defs.npcs)) { const c = h(`<div class="card"><div class="info"><b>${esc(d.name)}</b><div class="s">(${d.x}, ${d.y}) ${d.shop.length ? '· 🛒' + d.shop.length : ''} ${(d.quests || []).length ? '· 📜' + d.quests.length : ''}</div><div class="s">${esc(d.lines[0] || '')}</div></div></div>`); c.prepend(G.iconCanvas(d.img, 36, 'npc'));
      const bb = h('<div style="display:flex;flex-direction:column;gap:2px"></div>'); bb.appendChild(btn('편집', () => { fill(d); $('#admBody').scrollTop = 0; })); bb.appendChild(btn('옮기기', () => setTool({ type: 'npc', id: d.id }, `[${d.name}] 옮길 곳 클릭`))); bb.appendChild(btn('가기', () => S.emit('adm', { op: 'tp', x: d.x + 0.5, y: d.y + 1.5 }))); bb.appendChild(btn('삭제', () => { if (confirm(`${d.name}을(를) 삭제할까요?`)) S.emit('adm', { op: 'del', k: 'npcs', id: d.id }); }, 'danger')); c.appendChild(bb); list.appendChild(c); } };
    G.renderList(); fill(null);
  }

  // ---------- 스폰 / 구역 탭 ----------
  function tabZone(b) {
    b.appendChild(h('<h4>🗺️ 구역 만들기</h4>'));
    const f = h(`<div class="form"><div class="row"><label>이름</label><input type="text" class="n" value="${esc(zoneCfg.name)}"></div><div class="row"><label>부제</label><input type="text" class="s" value="${esc(zoneCfg.sub)}" placeholder="예: 위험! 고레벨 지역"></div>
      <div class="row"><label>색</label><input type="color" class="c" value="${zoneCfg.color}"><label><input type="checkbox" class="sf" ${zoneCfg.safe ? 'checked' : ''}> 🛡️ 안전 구역 (몬스터·PK·건축 불가)</label><label><input type="checkbox" class="pv" ${zoneCfg.pvp ? 'checked' : ''}> ⚔️ PvP 구역</label></div></div>`);
    const sync = () => { zoneCfg.name = f.querySelector('.n').value; zoneCfg.sub = f.querySelector('.s').value; zoneCfg.color = f.querySelector('.c').value; zoneCfg.safe = f.querySelector('.sf').checked ? 1 : 0; zoneCfg.pvp = f.querySelector('.pv').checked ? 1 : 0; };
    f.querySelectorAll('input').forEach(i => i.onchange = sync);
    f.appendChild(btn('📐 맵에서 드래그해서 만들기', () => { sync(); setTool({ type: 'zone' }, '구역: 맵에서 드래그'); })); b.appendChild(f);
    b.appendChild(h('<h4>📚 구역</h4>')); const zl = h('<div></div>'); b.appendChild(zl);
    b.appendChild(h('<h4>👾 스폰존 — 각 스폰존의 ⚙️로 몬스터별 확률 설정</h4>'));
    const ns = h(`<div class="row"><select class="m0" style="flex:1">${monOpts('', '')}</select></div>`); ns.appendChild(btn('➕ 스폰존 놓기', () => { const mon = ns.querySelector('.m0').value; if (!mon) return; setTool({ type: 'spawn', mon }, '스폰존: 맵 클릭 (놓은 뒤 ⚙️에서 몬스터 추가)'); })); b.appendChild(ns);
    b.appendChild(h('<div class="small">놓은 다음 목록에서 ⚙️ 몬스터·확률 → 몬스터를 여러 개 넣고 각각 % 를 정하세요. 반경·최대 수·리젠 시간도 스폰존마다 따로예요.</div>'));
    const sl = h('<div></div>'); b.appendChild(sl);
    G.renderList = () => {
      zl.innerHTML = ''; for (const z of Object.values(defs.zones)) { const c = h(`<div class="card"><div class="info"><b style="color:${z.color}">${esc(z.name)}</b> ${z.safe ? '🛡️' : ''}<div class="s">(${z.x},${z.y}) ${z.w}×${z.h} ${esc(z.sub || '')}${z.spawnTable && z.spawnTable.list && z.spawnTable.list.length ? ` · 👾 ${z.spawnTable.list.map(e => esc((defs.monDefs[e.mon] || {}).name || '?') + ' ' + e.chance + '%').join(', ')} (최대 ${z.spawnTable.max})` : ''}${z.fishTable && z.fishTable.length ? ' · 🎣' : ''}${z.bgm ? ' · 🎵' : ''}</div></div></div>`); c.appendChild(btn('가기', () => S.emit('adm', { op: 'tp', x: z.x + z.w / 2, y: z.y + z.h / 2 }))); c.appendChild(btn('안전 전환', () => S.emit('adm', { op: 'zone', def: Object.assign({}, z, { safe: !z.safe }) }))); c.appendChild(btn('⚙️ 리젠·낚시·음악', () => zoneEditor(z, c))); c.appendChild(btn('✕', () => S.emit('adm', { op: 'del', k: 'zones', id: z.id }), 'danger')); zl.appendChild(c); }
      sl.innerHTML = ''; for (const s of Object.values(defs.spawns)) { const m = defs.monDefs[s.mon]; const L = s.list && s.list.length ? s.list : [{ mon: s.mon, chance: 100 }]; const tot = L.reduce((a, e) => a + +e.chance, 0) || 1;
        const c = h(`<div class="card"><div class="info"><b>${esc(s.name || (L.length > 1 ? '혼합 스폰존' : (m ? m.name : '?')))}</b><div class="s">${L.map(e => esc((defs.monDefs[e.mon] || {}).name || '?') + ' ' + (e.chance / tot * 100).toFixed(0) + '%').join(' · ')}</div><div class="s">(${s.x},${s.y}) 반경 ${s.r} · 최대 ${s.max} · ${s.respawn}초</div></div></div>`); if (m) c.prepend(G.iconCanvas(m.img, 36, 'mon')); c.appendChild(btn('⚙️ 몬스터·확률', () => spawnEditor(s, c))); c.appendChild(btn('가기', () => S.emit('adm', { op: 'tp', x: s.x + 0.5, y: s.y + 0.5 }))); c.appendChild(btn('✕', () => S.emit('adm', { op: 'del', k: 'spawns', id: s.id }), 'danger')); sl.appendChild(c); }
    };
    G.renderList();
  }

  function spawnEditor(sp, card) {
    const old = card.nextSibling; if (old && old.classList && old.classList.contains('zed')) { old.remove(); return; }
    const L = sp.list && sp.list.length ? sp.list : [{ mon: sp.mon, chance: 100 }];
    const box = h(`<div class="form zed" style="border:1px solid #ff6a8a;margin:-4px 0 8px"><div class="row"><label>이름</label><input type="text" class="nm" value="${esc(sp.name || '')}" placeholder="예: 늪지 둥지"></div><b>👾 이 스폰존에서 나올 몬스터와 확률</b><div class="sp"></div><div class="small sum"></div>
      <div class="row"><label>반경</label><input type="number" class="r" value="${sp.r}" style="width:50px"><label>동시 최대</label><input type="number" class="mx" value="${sp.max}" style="width:50px"><label>리젠(초)</label><input type="number" class="rs" value="${sp.respawn}" style="width:55px"></div></div>`);
    const ed = rowsEditor(L.map(e => ({ id: e.mon, chance: e.chance })), sel => monOpts(sel, '(몬스터)'), [{ k: 'chance', l: '%', d: 50, w: 55, step: 0.1 }], '+ 몬스터'); box.querySelector('.sp').appendChild(ed);
    const sum = () => { const v = ed.value(); const t = v.reduce((a, e) => a + e.chance, 0); box.querySelector('.sum').textContent = v.length ? '실제 확률: ' + v.map(e => `${(defs.monDefs[e.id] || {}).name} ${t ? (e.chance / t * 100).toFixed(1) : 0}%`).join(' · ') + (Math.abs(t - 100) > 0.01 ? ` (합계 ${+t.toFixed(2)}% → 비율로 계산)` : '') : '몬스터를 하나 이상 넣어 주세요'; };
    for (const ev of ['input', 'change']) ed.addEventListener(ev, sum); ed.addEventListener('click', () => setTimeout(sum, 0)); sum();
    box.appendChild(btn('💾 저장', () => { const list = ed.value().map(e => ({ mon: e.id, chance: e.chance })).filter(e => e.chance > 0); if (!list.length) return G.toast('몬스터를 하나 이상 넣어 주세요'); S.emit('adm', { op: 'spawn', def: { id: sp.id, name: box.querySelector('.nm').value, mon: list[0].mon, list, x: sp.x, y: sp.y, r: box.querySelector('.r').value, max: box.querySelector('.mx').value, respawn: box.querySelector('.rs').value } }); }));
    box.appendChild(btn('📍 위치 옮기기', () => setTool({ type: 'spawnMove', sp }, '스폰존 새 위치: 맵 클릭')));
    card.after(box);
  }
  function zoneEditor(z, card) {
    const old = card.nextSibling; if (old && old.classList && old.classList.contains('zed')) { old.remove(); return; }
    const T = z.spawnTable || { list: [], max: 6, respawn: 12 };
    const box = h(`<div class="form zed" style="border:1px solid ${z.color};margin:-4px 0 8px"><b>👾 이 구역에서 리젠할 몬스터와 확률</b><div class="sp"></div>
      <div class="row"><label>동시에 최대</label><input type="number" class="mx" value="${T.max || 0}" style="width:50px">마리<label>리젠 간격</label><input type="number" class="rs" value="${T.respawn || 12}" style="width:50px">초</div>
      <div class="small sum"></div><b>🎣 이 구역 낚시 표 (비우면 기본 표)</b><div class="fs"></div><div class="row"><label>🎵 배경음악</label><select class="bg" style="flex:1">${musicOpts(z.bgm, '(상황에 맞게 자동)')}</select></div></div>`);
    const spEd = rowsEditor(T.list.map(e => ({ id: e.mon, chance: e.chance })), sel => monOpts(sel, '(몬스터)'), [{ k: 'chance', l: '%', d: 50, w: 50, step: 0.1 }], '+ 몬스터');
    box.querySelector('.sp').appendChild(spEd);
    const sum = () => { const v = spEd.value(); const t = v.reduce((a, e) => a + e.chance, 0); box.querySelector('.sum').textContent = v.length ? `실제 확률: ${v.map(e => `${(defs.monDefs[e.id] || {}).name} ${t ? (e.chance / t * 100).toFixed(1) : 0}%`).join(' · ')}` + (Math.abs(t - 100) > 0.01 ? ` (합계 ${t}% → 비율로 계산돼요)` : '') : '몬스터를 추가하면 이 구역 안 아무 곳에서나 확률대로 생겨나요. 최대 0이면 꺼짐.'; };
    spEd.addEventListener('input', sum); spEd.addEventListener('change', sum); spEd.addEventListener('click', () => setTimeout(sum, 0)); sum();
    const fsEd = rowsEditor(z.fishTable || [], sel => itemOpts(sel, '(아이템)'), [{ k: 'n', l: '개', d: 1, w: 38 }, { k: 'chance', l: '확률', d: 10, w: 45, step: 0.1 }, { k: 'lv', l: 'Lv↑', d: 0, w: 38 }, { k: 'night', l: '밤에만', chk: 1 }], '+ 물고기');
    box.querySelector('.fs').appendChild(fsEd);
    box.appendChild(btn('💾 이 구역 저장', () => S.emit('adm', { op: 'zone', def: Object.assign({}, z, { spawnTable: { max: box.querySelector('.mx').value, respawn: box.querySelector('.rs').value, list: spEd.value().map(e => ({ mon: e.id, chance: e.chance })) }, fishTable: fsEd.value(), bgm: box.querySelector('.bg').value }) })));
    box.appendChild(btn('리젠 끄기', () => S.emit('adm', { op: 'zone', def: Object.assign({}, z, { spawnTable: { max: 0, respawn: 12, list: [] } }) }), 'danger'));
    card.after(box);
  }
  // ---------- 월드 탭 ----------
  function tabWorld(b) {
    const st = defs.settings; G.renderList = () => { const y = $('#admBody').scrollTop; renderTab(); $('#admBody').scrollTop = y; };
    b.appendChild(h('<h4>🌦️ 날씨</h4>')); const wr = h('<div class="row"></div>');
    for (const [k, n] of [['clear', '☀️ 맑음'], ['rain', '🌧️ 비'], ['storm', '⛈️ 폭풍'], ['snow', '❄️ 눈'], ['fog', '🌫️ 안개'], ['sakura', '🌸 벚꽃']]) wr.appendChild(btn(n, () => S.emit('adm', { op: 'settings', s: { weather: k } }), st.weather === k ? 'on' : ''));
    b.appendChild(wr);
    b.appendChild(h('<h4>🕐 시간</h4>')); const tr = h('<div class="row"></div>');
    for (const [k, n] of [['cycle', '🔄 자동 낮밤'], ['day', '☀️ 항상 낮'], ['dusk', '🌇 노을'], ['night', '🌙 항상 밤']]) tr.appendChild(btn(n, () => S.emit('adm', { op: 'settings', s: { time: k } }), st.time === k ? 'on' : ''));
    b.appendChild(tr);
    const dl = h(`<div class="row"><label>하루 길이(분)</label><input type="number" value="${st.dayLen}" style="width:60px"></div>`); dl.appendChild(btn('적용', () => S.emit('adm', { op: 'settings', s: { dayLen: dl.querySelector('input').value } }))); b.appendChild(dl);
    b.appendChild(h('<h4>🌍 살아있는 세계</h4>')); const wi = defs.world || {};
    const pv = h(`<div class="row"><label>PvP</label><select>${opt('flag', '⚔️ 각자 켜고 끄기 (P키)', st.pvp === 'flag' || !st.pvp)}${opt('off', '끔', st.pvp === 'off')}${opt('zone', 'PvP 구역에서만', st.pvp === 'zone')}${opt('on', '안전 구역 밖 전부 (강제)', st.pvp === 'on')}</select><label>작물 단계(초)</label><input type="number" class="ct" value="${st.cropTime || 60}" style="width:55px"></div>`); pv.appendChild(btn('적용', () => S.emit('adm', { op: 'settings', s: { pvp: pv.querySelector('select').value, cropTime: pv.querySelector('.ct').value } }))); b.appendChild(pv);
    const rg2 = h(`<div class="row"><label>자원 재생 시간 ×</label><input type="number" class="rm" value="${st.regrowMul || 1}" step="0.1" style="width:55px"></div>`); rg2.appendChild(btn('적용', () => S.emit('adm', { op: 'settings', s: { regrowMul: rg2.querySelector('.rm').value } }))); b.appendChild(rg2); b.appendChild(h('<div class="small">재생 시간 0.5 = 두 배 빨리 다시 자람</div>'));
    const rm = h(`<div class="row"><label>몬스터 리젠 시간 ×</label><input type="number" class="rm" value="${st.respawnMul != null ? st.respawnMul : 0.7}" step="0.05" style="width:55px"></div>`); rm.appendChild(btn('적용', () => S.emit('adm', { op: 'settings', s: { respawnMul: rm.querySelector('.rm').value } }))); const fb = h(`<div class="row"><label><input type="checkbox" ${st.freeBuild ? '' : 'checked'}> 🚩 건축은 자기 영토 안에서만 (끄면 어디서나 건축)</label></div>`); fb.querySelector('input').onchange = e => S.emit('adm', { op: 'settings', s: { freeBuild: !e.target.checked } }); b.appendChild(fb); const mc = h(`<div class="row"><label>🚩 1인당 영토 수</label><input type="number" class="mc" value="${st.maxClaims != null ? st.maxClaims : 1}" min="0" style="width:50px"></div>`); mc.appendChild(btn('적용', () => S.emit('adm', { op: 'settings', s: { maxClaims: mc.querySelector('.mc').value } }))); b.appendChild(mc); b.appendChild(rm); b.appendChild(h('<div class="small">기본 0.7 (스폰존·구역에 적은 리젠 시간의 70%). 낮을수록 빨리 다시 나와요.</div>'));
    b.appendChild(h('<h4>🎵 배경음악</h4>'));
    const bm = h(`<div class="form">${[['bgmDay', '☀️ 낮 필드'], ['bgmNight', '🌙 밤'], ['bgmVillage', '🏠 안전 구역(마을)'], ['bgmInvasion', '🔥 침공'], ['bgmBoss', '👑 보스 근처']].map(([k, n]) => `<div class="row"><label style="width:120px">${n}</label><select class="${k}" style="flex:1">${musicOpts(st[k], '(기본 곡)')}</select></div>`).join('')}</div>`);
    bm.appendChild(btn('💾 음악 설정 저장', () => { const o = {}; for (const k of ['bgmDay', 'bgmNight', 'bgmVillage', 'bgmInvasion', 'bgmBoss']) o[k] = bm.querySelector('.' + k).value; S.emit('adm', { op: 'settings', s: o }); })); b.appendChild(bm);
    const up = h('<div class="row"><label>🎵 음악 업로드</label><input type="file" accept="audio/*"></div>'); up.querySelector('input').onchange = e => { const fl = e.target.files[0]; if (!fl) return; if (fl.size > 12e6) return G.toast('12MB 이하 파일만 올릴 수 있어요'); const rd = new FileReader(); rd.onload = () => S.emit('adm', { op: 'music', name: fl.name.replace(/\.[^.]+$/, ''), data: rd.result }); rd.readAsDataURL(fl); G.toast('업로드 중…'); }; b.appendChild(up);
    const ml = h('<div></div>'); for (const m of Object.values(defs.music || {})) { const c = h(`<div class="card"><div class="info"><b>🎵 ${esc(m.name)}</b><div class="s">${(m.size / 1.37 / 1e6).toFixed(1)}MB</div></div></div>`); c.appendChild(btn('▶ 듣기', () => { const a = new Audio('/music/' + m.id); a.play(); setTimeout(() => a.pause(), 8000); })); c.appendChild(btn('✕', () => { if (confirm('삭제할까요?')) S.emit('adm', { op: 'del', k: 'music', id: m.id }); }, 'danger')); ml.appendChild(c); } b.appendChild(ml);
    b.appendChild(h('<div class="small">mp3·ogg·wav 업로드 가능. 구역마다 다른 음악은 🗺️구역 탭 → ⚙️. 업로드한 음악은 월드 저장 용량을 차지해요.</div>'));
    const th = h(`<div class="row"><label>위협도</label><input type="range" min="0" max="100" value="${wi.threat || 0}" style="flex:1"><span class="v">${Math.round(wi.threat || 0)}</span></div>`); th.querySelector('input').oninput = e => th.querySelector('.v').textContent = e.target.value; th.querySelector('input').onchange = e => S.emit('adm', { op: 'threat', v: e.target.value }); b.appendChild(th);
    const iv = h('<div class="row"></div>'); iv.appendChild(btn('🔥 지금 침공 시작', () => S.emit('adm', { op: 'invasion', start: 1 }))); iv.appendChild(btn('🛡️ 침공 성공 처리', () => S.emit('adm', { op: 'invasion', stop: 1, win: 1 }))); iv.appendChild(btn('💔 실패 처리', () => S.emit('adm', { op: 'invasion', stop: 1 }), 'danger')); b.appendChild(iv);
    const bf = h(`<div class="row"><label>축복</label>경험치×<input type="number" class="e" value="1.5" step="0.5" style="width:45px">드랍×<input type="number" class="d" value="1.5" step="0.5" style="width:45px"><input type="number" class="m" value="60" style="width:45px">분</div>`); bf.appendChild(btn('✨ 내리기', () => S.emit('adm', { op: 'buff', exp: bf.querySelector('.e').value, drop: bf.querySelector('.d').value, min: bf.querySelector('.m').value }))); bf.appendChild(btn('끄기', () => S.emit('adm', { op: 'buff', off: 1 }))); b.appendChild(bf);
    const cr = h(`<div class="row"><label>역사 기록</label><input type="text" class="ic" value="📜" style="width:36px"><input type="text" class="tx" placeholder="연대기에 남길 사건" style="flex:1"></div>`); cr.appendChild(btn('✍️ 기록', () => { S.emit('adm', { op: 'chron', ic: cr.querySelector('.ic').value, text: cr.querySelector('.tx').value }); cr.querySelector('.tx').value = ''; })); b.appendChild(cr);
    b.appendChild(h('<h4>⚖️ 배율 (이벤트용)</h4>'));
    const mr = h(`<div class="row"><label>경험치</label><input type="number" class="e" value="${st.expMul}" step="0.5" style="width:55px"><label>드랍</label><input type="number" class="d" value="${st.dropMul}" step="0.5" style="width:55px"><label>골드</label><input type="number" class="g" value="${st.goldMul}" step="0.5" style="width:55px"></div>`);
    mr.appendChild(btn('적용', () => S.emit('adm', { op: 'settings', s: { expMul: mr.querySelector('.e').value, dropMul: mr.querySelector('.d').value, goldMul: mr.querySelector('.g').value } }))); b.appendChild(mr);
    b.appendChild(h('<h4>📢 서버</h4>'));
    const nm = h(`<div class="row"><label>월드 이름</label><input type="text" value="${esc(st.worldName || '')}"></div>`); nm.appendChild(btn('저장', () => S.emit('adm', { op: 'settings', s: { worldName: nm.querySelector('input').value } }))); b.appendChild(nm);
    const mo = h(`<div class="row"><label>접속 문구</label><input type="text" value="${esc(st.motd || '')}"></div>`); mo.appendChild(btn('저장', () => S.emit('adm', { op: 'settings', s: { motd: mo.querySelector('input').value } }))); b.appendChild(mo);
    const an = h(`<div class="row"><label>공지</label><input type="text" placeholder="모두에게 크게 보여요"><input type="color" value="#ffd45a"></div>`); an.appendChild(btn('📢 보내기', () => { S.emit('adm', { op: 'announce', text: an.querySelector('input[type=text]').value, color: an.querySelector('input[type=color]').value }); an.querySelector('input[type=text]').value = ''; })); b.appendChild(an);
    b.appendChild(h('<h4>🧭 도구</h4>')); const tl = h('<div class="row"></div>');
    tl.appendChild(btn('🏠 시작 지점 설정', () => setTool({ type: 'spawnPoint' }, '시작/부활 지점: 맵 클릭')));
    tl.appendChild(btn('✨ 순간이동', () => setTool({ type: 'tp' }, '순간이동: 맵 클릭 (미니맵 클릭도 가능)')));
    tl.appendChild(btn(G.me.god ? '😇 무적 끄기' : '😇 무적·벽통과', () => { S.emit('adm', { op: 'god' }); setTimeout(renderTab, 200); }));
    tl.appendChild(btn('☠️ 몬스터 전부 제거', () => S.emit('adm', { op: 'killAll' })));
    tl.appendChild(btn('💖 모두 회복', () => S.emit('adm', { op: 'healAll' })));
    tl.appendChild(btn('💾 지금 저장', () => S.emit('adm', { op: 'save' })));
    b.appendChild(tl);
    b.appendChild(h('<h4>👥 접속자</h4>')); const pl = h('<div></div>'); b.appendChild(pl);
    const names = [G.me.name, ...[...G.players.values()].map(p => p.name)];
    const gv = h(`<div class="form"><div class="row"><label>대상</label><select class="to">${names.map(n => opt(n, n)).join('')}</select></div><div class="row"><label>아이템</label><select class="it">${itemOpts('', '(없음)')}</select><input type="number" class="n" value="1" style="width:50px"></div><div class="row"><label>골드</label><input type="number" class="g" value="0"><label>레벨</label><input type="number" class="lv" placeholder="그대로" style="width:60px"></div><div class="row"><label>스킬</label><select class="sk">${opt('', '(없음)')}${Object.values(defs.skills).map(k => opt(k.id, k.name)).join('')}</select></div><div class="row"><label>캐릭터</label><select class="sn">${opt('-', '(그대로)')}${opt('', '기본 캐릭터')}${Object.values(defs.skins).map(k => opt(k.id, k.name)).join('')}</select></div></div>`);
    gv.appendChild(btn('🎁 지급', () => S.emit('adm', { op: 'give', to: gv.querySelector('.to').value, item: gv.querySelector('.it').value, n: gv.querySelector('.n').value, gold: gv.querySelector('.g').value, lv: gv.querySelector('.lv').value || undefined, skill: gv.querySelector('.sk').value || undefined, skin: gv.querySelector('.sn').value === '-' ? undefined : gv.querySelector('.sn').value })));
    gv.appendChild(btn('🚪 추방', () => { const n = gv.querySelector('.to').value; if (n !== G.me.name && confirm(n + '님을 추방할까요?')) S.emit('adm', { op: 'kick', name: n }); }, 'danger'));
    pl.appendChild(gv);
    b.appendChild(h('<h4>🌍 맵</h4>'));
    const rg = h(`<div class="row"><label>시드</label><input type="number" value="${Math.floor(Math.random() * 99999)}" style="width:80px"></div>`); rg.appendChild(btn('🎲 지형 새로 만들기', () => { if (confirm('지형과 오브젝트가 전부 새로 만들어져요. 몬스터/아이템/NPC 정의는 남아요. 진행할까요? (먼저 백업 추천)')) S.emit('adm', { op: 'regen', seed: rg.querySelector('input').value }); }, 'danger')); b.appendChild(rg);
    const rs = h(`<div class="row"><label>크기</label><input type="number" class="w" value="${G.MAP.W}" style="width:60px">×<input type="number" class="hh" value="${G.MAP.H}" style="width:60px"><select class="fl">${Object.keys(G.BT).map(k => opt(k, G.BT[k].n, k === 'water')).join('')}</select></div>`); rs.appendChild(btn('📏 맵 크기 변경', () => { if (confirm('맵 크기를 바꿀까요? 줄이면 바깥 부분이 사라져요.')) S.emit('adm', { op: 'resize', W: rs.querySelector('.w').value, H: rs.querySelector('.hh').value, fill: rs.querySelector('.fl').value }); })); b.appendChild(rs);
  }

  // ---------- 시트 / 백업 탭 ----------
  function dl(name, url) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  function tabSheet(b) {
    b.appendChild(h('<h4>🎨 기본 지급 시트 다운로드</h4>'));
    b.appendChild(h('<div class="small">게임에 들어 있는 기본 픽셀아트(16×16)를 PNG 시트로 받아요. 수정해서 아래 "시트 자르기"로 다시 올리면 새 타일/오브젝트가 돼요.</div>'));
    const r = h('<div class="row"></div>');
    const sheets = [['tile', '타일', Object.keys(G.BT)], ['obj', '오브젝트', Object.keys(G.BO)], ['mon', '몬스터', ART.LISTS.mon], ['npc', 'NPC', ART.LISTS.npc], ['item', '아이템', ART.LISTS.item]];
    for (const [k, n, ids] of sheets) r.appendChild(btn(n + ' 시트', () => { const c = ART.sheet(k, ids); dl(`${k}_sheet.png`, c.toDataURL()); }));
    b.appendChild(r);
    const pv = h('<div style="background:#0006;border-radius:6px;padding:6px;margin-top:6px"></div>'); const c = ART.sheet('tile', Object.keys(G.BT)); c.style.width = (c.width * 2) + 'px'; c.style.maxWidth = '100%'; pv.appendChild(c); b.appendChild(pv);
    b.appendChild(h('<h4>✂️ 시트 자르기 → 타일/오브젝트 한꺼번에 만들기</h4>'));
    const f = h(`<div class="form"><input type="file" accept="image/*"><div class="row"><label>칸 크기</label><select class="cs">${[8, 16, 24, 32, 48, 64].map(n => opt(n, n + 'px', n === 16)).join('')}</select><label>종류</label><select class="k">${opt('tileDefs', '타일')}${opt('objDefs', '오브젝트')}</select></div>
      <div class="row"><label>이름 앞글자</label><input type="text" class="pre" value="시트"><label><input type="checkbox" class="solid"> 못 지나감</label></div><div class="cnt small"></div><div class="prev pal"></div></div>`);
    let cells = [];
    const slice = () => { const im = f._im; if (!im) return; const cs = +f.querySelector('.cs').value; cells = []; const cols = Math.floor(im.naturalWidth / cs), rows = Math.floor(im.naturalHeight / cs);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const [c, cx] = ART.cv(cs, cs); cx.drawImage(im, x * cs, y * cs, cs, cs, 0, 0, cs, cs); const d = cx.getImageData(0, 0, cs, cs).data; let op = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 30) op++; if (op > cs * cs * 0.05) cells.push(c); if (cells.length >= 256) break; }
      f.querySelector('.cnt').textContent = `${cells.length}칸 발견 (빈 칸 제외, 최대 256)`; const p = f.querySelector('.prev'); p.innerHTML = ''; for (const c of cells.slice(0, 64)) { const d = h('<div class="pi"></div>'); const cc = ART.cv(c.width, c.height)[0]; cc.getContext('2d').drawImage(c, 0, 0); d.appendChild(cc); p.appendChild(d); } };
    f.querySelector('input[type=file]').onchange = e => { const fl = e.target.files[0]; if (!fl) return; const im = new Image(); im.onload = () => { f._im = im; slice(); }; im.src = URL.createObjectURL(fl); };
    f.querySelector('.cs').onchange = slice;
    f.appendChild(btn('✨ 전부 만들기', () => { if (!cells.length) return G.toast('시트 이미지를 먼저 올려 주세요'); const pre = f.querySelector('.pre').value || '시트'; S.emit('adm', { op: 'bulkDefs', k: f.querySelector('.k').value, defs: cells.map((c, i) => ({ n: `${pre} ${i + 1}`, img: c.toDataURL('image/png'), solid: f.querySelector('.solid').checked })) }); G.toast(`${cells.length}개 만드는 중…`); }));
    b.appendChild(f);
    b.appendChild(h('<h4>🗄️ 저장소 상태</h4>')); const sti = h('<div class="small" id="stoInfo">확인 중…</div>'); b.appendChild(sti); S.emit('adm', { op: 'storage' });
    b.appendChild(h('<h4>💾 월드 백업</h4>'));
    b.appendChild(h('<div class="small">Render 무료 플랜은 서버가 재시작되면 저장 파일이 지워질 수 있어요. 큰 작업 후엔 꼭 백업 파일을 받아 두세요! (영구 디스크를 붙였다면 걱정 없음)</div>'));
    const br = h('<div class="row"></div>');
    br.appendChild(btn('⬇️ 월드 백업 받기', () => S.emit('adm', { op: 'export' })));
    const imp = h('<input type="file" accept=".json,application/json" style="display:none">'); imp.onchange = e => { const fl = e.target.files[0]; if (!fl) return; const rd = new FileReader(); rd.onload = () => { if (confirm('이 백업으로 월드를 통째로 바꿀까요? 모든 접속자가 새로고침돼요.')) S.emit('adm', { op: 'import', json: rd.result }); }; rd.readAsText(fl); };
    br.appendChild(imp); br.appendChild(btn('⬆️ 백업 불러오기', () => imp.click(), 'danger'));
    b.appendChild(br);
  }
  S.on('storageInfo', i => { const el = document.querySelector('#stoInfo'); if (!el) return; const nm = { mongo: 'MongoDB', postgres: 'PostgreSQL', file: '로컬 파일' }[i.mode];
    el.innerHTML = i.mode === 'file' ? `⚠️ <b>${nm}</b>에만 저장 중 — Render 무료 플랜에선 재시작·잠들기 때 사라져요. <br>Render 환경변수에 MONGODB_URI 또는 DATABASE_URL을 넣으면 DB에 영구 저장돼요.` : i.ok ? `✅ <b>${nm}</b>에 영구 저장 중 · 마지막 저장 ${i.last ? new Date(i.last).toLocaleTimeString() : '-'}` : `❌ <b>${nm}</b> 오류: ${G.esc(i.err || '연결 안 됨')} (지금은 파일에만 저장 중)`; });
  S.on('exportData', json => { const url = URL.createObjectURL(new Blob([json], { type: 'application/json' })); const d = new Date(); dl(`world_backup_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${d.getHours()}${d.getMinutes()}.json`, url); G.toast('💾 백업 파일을 받았어요'); });

  // ---------- 맵 위 도구 동작 ----------
  const T = w => ({ x: Math.floor(w.x), y: Math.floor(w.y) });
  const inb = (x, y) => G.MAP && x >= 0 && y >= 0 && x < G.MAP.W && y < G.MAP.H;
  const idx = (x, y) => y * G.MAP.W + x;
  function brushCells(x, y) { const out = []; const r0 = Math.floor((brush - 1) / 2), r1 = brush - 1 - r0; for (let yy = y - r0; yy <= y + r1; yy++) for (let xx = x - r0; xx <= x + r1; xx++) if (inb(xx, yy)) out.push(idx(xx, yy)); return out; }
  function queue(kind, cells, v) { for (const i of cells) { pending[kind].set(i, v); if (kind === 'g') G.MAP.ground[i] = v; else G.MAP.deco[i] = v; } }
  setInterval(() => { if (pending.g.size) { S.emit('adm', { op: 'paint', cells: [...pending.g] }); pending.g.clear(); } if (pending.d.size) { S.emit('adm', { op: 'deco', cells: [...pending.d] }); pending.d.clear(); } }, 80);
  function flood(x, y, to) { const from = G.MAP.ground[idx(x, y)]; if (from === to) return; const out = [], q = [[x, y]], seen = new Set(); while (q.length && out.length < 6000) { const [a, b] = q.pop(); if (!inb(a, b)) continue; const i = idx(a, b); if (seen.has(i) || G.MAP.ground[i] !== from) continue; seen.add(i); out.push(i); q.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); } queue('g', out, to); }
  function rectCells(a, b) { const out = []; for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) if (inb(x, y)) out.push(idx(x, y)); return out; }

  G.toolDown = (w, e) => {
    const t = G.tool; if (!t) return; const p = T(w); if (!inb(p.x, p.y)) return; const i = idx(p.x, p.y); const right = e.button === 2;
    switch (t.type) {
      case 'tile':
        if (mode === 'pick') { selTile = G.MAP.ground[i]; if (G.MAP.deco[i]) selObj = G.MAP.deco[i]; mode = 'brush'; G.toast('복사: ' + ((G.BT[selTile] || defs.tileDefs[selTile] || {}).n || selTile)); renderTab(); return; }
        if (mode === 'fill') { flood(p.x, p.y, selTile); return; }
        if (mode === 'rect') { drag = { a: p, b: p, kind: 'rect' }; return; }
        drag = { kind: 'paint' }; queue('g', brushCells(p.x, p.y), selTile); return;
      case 'obj': drag = { kind: right ? 'erase' : 'obj' }; queue('d', brushCells(p.x, p.y), right ? '' : selObj); return;
      case 'erase': drag = { kind: 'erase' }; queue('d', brushCells(p.x, p.y), ''); return;
      case 'sign': { const mt = G.MAP.meta[i] || {}; const txt = prompt('표지판 내용 (줄바꿈은 \\n)', mt.text || ''); if (txt == null) return; const has = G.MAP.deco[i] && (G.BO[G.MAP.deco[i]] || defs.objDefs[G.MAP.deco[i]]); S.emit('adm', { op: 'meta', i, m: txt ? Object.assign({}, mt, { text: txt.replace(/\\n/g, '\n') }) : null, obj: has ? undefined : 'sign' }); return; }
      case 'chest': { const cur = G.MAP.deco[i]; const isChest = cur && ((G.BO[cur] || defs.objDefs[cur] || {}).kind === 'chest'); S.emit('adm', { op: 'meta', i, m: { items: chestCfg.items, gold: chestCfg.gold, key: chestCfg.key }, obj: isChest ? undefined : 'chest' }); G.toast('📦 상자 설치! (플레이어마다 한 번씩 열 수 있어요)'); return; }
      case 'portal':
        if (t.step === 0) { setTool({ type: 'portal', step: 1, from: p }, `포탈 ②: 도착할 곳을 클릭 (입구 ${p.x},${p.y})`); return; }
        { const a = t.from, bb = p; const offA = { x: bb.x, y: Math.min(G.MAP.H - 1, bb.y + 1) }, offB = { x: a.x, y: Math.min(G.MAP.H - 1, a.y + 1) };
          S.emit('adm', { op: 'meta', i: idx(a.x, a.y), m: { warp: portalTwoWay ? offA : bb }, obj: 'portal' });
          if (portalTwoWay) S.emit('adm', { op: 'meta', i: idx(bb.x, bb.y), m: { warp: offB }, obj: 'portal' });
          G.toast('🌀 포탈 연결 완료!'); setTool(null); return; }
      case 'npc': S.emit('adm', { op: 'npcMove', id: t.id, x: p.x, y: p.y }); setTool(null); return;
      case 'spawn': S.emit('adm', { op: 'spawn', def: { mon: t.mon, x: p.x, y: p.y, r: spawnCfg.r, max: spawnCfg.max, respawn: spawnCfg.respawn } }); G.toast('📍 스폰존 생성'); return;
      case 'spawnMove': { const sp = t.sp; S.emit('adm', { op: 'spawn', def: Object.assign({}, sp, { x: p.x, y: p.y }) }); G.toast('📍 스폰존 이동'); setTool(null); return; }
      case 'summon': S.emit('adm', { op: 'summon', mon: t.mon, x: w.x, y: w.y, n: spawnCfg.n }); return;
      case 'zone': drag = { a: p, b: p, kind: 'zone' }; return;
      case 'pjRect': drag = { a: p, b: p, kind: 'zone', pj: 1 }; return;
      case 'board': S.emit('adm', { op: 'meta', i, m: { project: t.pid }, obj: 'board' }); G.toast('📋 게시판 설치'); setTool(null); return;
      case 'spawnPoint': S.emit('adm', { op: 'settings', s: { spawnX: p.x, spawnY: p.y } }); G.toast('🏠 시작 지점 설정'); setTool(null); return;
      case 'tp': S.emit('adm', { op: 'tp', x: w.x, y: w.y }); return;
      case 'qpick': if (G._qpick) G._qpick(p.x, p.y); G.toast(`📍 (${p.x}, ${p.y})`); setTool(null); return;
    }
  };
  G.toolMove = (w) => { const p = T(w); hover = p; if (!drag || !G.mouseDown()) { if (drag && drag.kind !== 'rect' && drag.kind !== 'zone') drag = null; return; } if (!inb(p.x, p.y)) return;
    if (drag.kind === 'paint') queue('g', brushCells(p.x, p.y), selTile); else if (drag.kind === 'obj') queue('d', brushCells(p.x, p.y), selObj); else if (drag.kind === 'erase') queue('d', brushCells(p.x, p.y), ''); else drag.b = p; };
  G.toolUp = () => { if (!drag) return; if (drag.kind === 'rect') queue('g', rectCells(drag.a, drag.b), selTile);
    if (drag.kind === 'zone' && drag.pj) { const x = Math.min(drag.a.x, drag.b.x), y = Math.min(drag.a.y, drag.b.y); if (G._pjCb) G._pjCb({ x, y, w: Math.abs(drag.a.x - drag.b.x) + 1, h: Math.abs(drag.a.y - drag.b.y) + 1 }); setTool(null); drag = null; return; }
    if (drag.kind === 'zone') { const x = Math.min(drag.a.x, drag.b.x), y = Math.min(drag.a.y, drag.b.y), w = Math.abs(drag.a.x - drag.b.x) + 1, hh = Math.abs(drag.a.y - drag.b.y) + 1; if (w * hh >= 2) S.emit('adm', { op: 'zone', def: { name: zoneCfg.name, sub: zoneCfg.sub, color: zoneCfg.color, safe: zoneCfg.safe, pvp: zoneCfg.pvp, x, y, w, h: hh } }); setTool(null); }
    drag = null; };
  let md = false; addEventListener('mousedown', () => md = true); addEventListener('mouseup', () => md = false); G.mouseDown = () => md;

  // ---------- 오버레이 ----------
  G.drawOverlay = (ctx, now) => {
    if (!open || !G.me || !G.me.admin) return; const TS = G.TS;
    const box = (x, y, w, hh, col, fill) => { const [sx, sy] = G.W2S(x, y); if (fill) { ctx.fillStyle = fill; ctx.fillRect(sx, sy, w * TS, hh * TS); } ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(sx, sy, w * TS, hh * TS); };
    // 구역
    if (tab === 'zone' || (G.tool && G.tool.type === 'zone')) for (const z of Object.values(defs.zones)) { box(z.x, z.y, z.w, z.h, z.color, z.color + '22'); const [sx, sy] = G.W2S(z.x, z.y); ctx.fillStyle = z.color; ctx.font = `${12 * devicePixelRatio}px Galmuri11`; ctx.textAlign = 'left'; ctx.fillText(z.name + (z.safe ? ' 🛡️' : ''), sx + 4, sy + 14 * devicePixelRatio); }
    // 스폰존
    if (tab === 'zone' || tab === 'mon') for (const s of Object.values(defs.spawns)) { const [sx, sy] = G.W2S(s.x + 0.5, s.y + 0.5); ctx.strokeStyle = '#ff6a8a'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, s.r * TS, 0, 7); ctx.stroke(); ctx.setLineDash([]); const m = defs.monDefs[s.mon]; ctx.fillStyle = '#ff6a8a'; ctx.font = `${11 * devicePixelRatio}px Galmuri11`; ctx.textAlign = 'center'; ctx.fillText(`${m ? m.name : '?'} ×${s.max}`, sx, sy); }
    // 포탈 연결선 & 표지판/상자 표시
    if (tab === 'obj') { const M = G.MAP; for (const [k, m] of Object.entries(M.meta)) { const i = +k, x = i % M.W, y = Math.floor(i / M.W); if (Math.abs(x - G.cam.x) > 40 || Math.abs(y - G.cam.y) > 30) continue; const [sx, sy] = G.W2S(x + 0.5, y + 0.5);
      if (m.warp) { const [tx, ty] = G.W2S(m.warp.x + 0.5, m.warp.y + 0.5); ctx.strokeStyle = '#d08aff'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#d08aff'; ctx.fillRect(tx - 4, ty - 4, 8, 8); }
      if (m.items || m.gold) { ctx.font = `${12 * devicePixelRatio}px sans-serif`; ctx.fillText('💎', sx, sy - TS * 0.6); } } }
    // 커서
    const t = G.tool; if (!t || !hover) return;
    if (drag && (drag.kind === 'rect' || drag.kind === 'zone')) { const x = Math.min(drag.a.x, drag.b.x), y = Math.min(drag.a.y, drag.b.y); box(x, y, Math.abs(drag.a.x - drag.b.x) + 1, Math.abs(drag.a.y - drag.b.y) + 1, drag.kind === 'zone' ? zoneCfg.color : '#ffd45a', '#ffffff22'); return; }
    const big = (t.type === 'tile' && mode === 'brush') || t.type === 'obj' || t.type === 'erase'; const r0 = big ? Math.floor((brush - 1) / 2) : 0, n = big ? brush : 1;
    box(hover.x - r0, hover.y - r0, n, n, t.type === 'erase' ? '#ff5a6a' : '#ffd45a', 'rgba(255,255,255,0.12)');
    if (t.type === 'spawn') { const [sx, sy] = G.W2S(hover.x + 0.5, hover.y + 0.5); ctx.strokeStyle = '#ff6a8a'; ctx.beginPath(); ctx.arc(sx, sy, spawnCfg.r * TS, 0, 7); ctx.stroke(); }
    if (t.type === 'portal' && t.step === 1) { const [ax, ay] = G.W2S(t.from.x + 0.5, t.from.y + 0.5), [bx, by] = G.W2S(hover.x + 0.5, hover.y + 0.5); ctx.strokeStyle = '#d08aff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
  };
})();
