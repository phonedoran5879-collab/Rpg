// =============================================================
//  배경음악: 브라우저에서 직접 연주하는 칩튠 BGM + 운영자가 올린 mp3
//  상황(필드/마을/밤/침공/보스)과 구역 설정에 따라 자동으로 바뀌어요.
// =============================================================
const BGM = (() => {
  let ac = null, master = null, vol = 0.5, muted = false, curKey = '', cur = null, timer = null;
  try { const v = JSON.parse(localStorage.getItem('pcw_bgm') || '{}'); if (v.vol != null) vol = v.vol; if (v.muted) muted = v.muted; } catch (e) { }
  const save = () => { try { localStorage.setItem('pcw_bgm', JSON.stringify({ vol, muted })); } catch (e) { } };
  const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], HMIN = [0, 2, 3, 5, 7, 8, 11];
  const SONGS = {
    field: { bpm: 112, key: 60, sc: MAJ, prog: [0, 4, 5, 3], lead: 'square', lv: 0.07, arp: 1, drums: 1, seed: 11 },
    village: { bpm: 86, key: 65, sc: MAJ, prog: [0, 3, 4, 0, 5, 3, 4, 4], lead: 'triangle', lv: 0.16, arp: 1, drums: 0, seed: 23 },
    night: { bpm: 68, key: 57, sc: MIN, prog: [0, 5, 3, 4], lead: 'triangle', lv: 0.13, arp: 1, drums: 0, seed: 37, pad: 1 },
    battle: { bpm: 156, key: 52, sc: MIN, prog: [0, 5, 6, 4], lead: 'sawtooth', lv: 0.05, arp: 1, drums: 2, seed: 41 },
    boss: { bpm: 140, key: 50, sc: HMIN, prog: [0, 5, 4, 4, 0, 3, 6, 4], lead: 'square', lv: 0.06, arp: 1, drums: 2, seed: 53 },
  };
  const LABEL = { field: '필드', village: '마을', night: '밤', battle: '침공', boss: '보스' };
  function rng(s) { return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }
  function compose(S) {
    const r = rng(S.seed); const bars = S.prog.length; const steps = bars * 16; const mel = new Array(steps).fill(null);
    let deg = 4; for (let i = 0; i < steps; i += 2) {
      const chord = S.prog[Math.floor(i / 16)]; const beat = i % 16;
      if (beat === 0) deg = chord + [0, 2, 4][Math.floor(r() * 3)];
      else if (r() < 0.3) { mel[i] = 'rest'; continue; } else deg += [-1, 1, -2, 2, 0][Math.floor(r() * 5)];
      deg = Math.max(chord - 2, Math.min(chord + 9, deg)); mel[i] = { deg, len: r() < 0.3 ? 4 : 2 };
      if (mel[i].len === 4) i += 2;
    }
    return { steps, mel };
  }
  const midi = (S, deg, oct = 0) => { const n = S.sc.length; const o = Math.floor(deg / n), d = ((deg % n) + n) % n; return S.key + S.sc[d] + 12 * (o + oct); };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function tone(t, type, f, dur, g, out, attack = 0.01) { const o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.value = f; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + attack); e.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(e); e.connect(out); o.start(t); o.stop(t + dur + 0.05); }
  let noiseBuf = null;
  function noise(t, dur, g, out, hp = 6000) { if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = ac.createBufferSource(), f = ac.createBiquadFilter(), e = ac.createGain(); s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = hp; e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f); f.connect(e); e.connect(out); s.start(t); s.stop(t + dur + 0.02); }
  function kick(t, out) { const o = ac.createOscillator(), e = ac.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); e.gain.setValueAtTime(0.5, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.15); o.connect(e); e.connect(out); o.start(t); o.stop(t + 0.2); }
  // 생성형 곡 재생기
  function genPlayer(name) {
    const S = SONGS[name]; const C = compose(S); const out = ac.createGain(); out.gain.value = 0; out.connect(master);
    const spb = 60 / S.bpm / 4; let step = 0, next = ac.currentTime + 0.1, alive = true;
    const iv = setInterval(() => { if (!alive) return; while (next < ac.currentTime + 0.2) { play(step, next); step = (step + 1) % C.steps; next += spb; } }, 40);
    function play(i, t) {
      const bar = Math.floor(i / 16), beat = i % 16, ch = S.prog[bar];
      const m = C.mel[i]; if (m && m !== 'rest') tone(t, S.lead, hz(midi(S, m.deg, 1)), spb * m.len * 0.95, S.lv, out, 0.015);
      if (beat % 8 === 0) tone(t, 'triangle', hz(midi(S, ch, -1)), spb * 7, 0.22, out, 0.01);
      if (S.drums === 2 && beat % 4 === 2) tone(t, 'triangle', hz(midi(S, ch, -1)), spb * 1.5, 0.16, out);
      if (S.arp && beat % 2 === 1) tone(t, 'square', hz(midi(S, ch + [0, 2, 4, 7][(beat >> 1) % 4], 0)), spb * 0.9, 0.025, out);
      if (S.pad && beat === 0) for (const d of [0, 2, 4]) tone(t, 'sine', hz(midi(S, ch + d, 0)), spb * 15, 0.05, out, 0.6);
      if (S.drums) { if (beat === 0 || beat === 8 || (S.drums === 2 && beat % 4 === 0)) kick(t, out); if (beat === 4 || beat === 12) noise(t, 0.12, 0.12, out, 1500); if (beat % 2 === 0) noise(t, 0.04, 0.05, out, 7000); }
    }
    return { out, stop() { alive = false; clearInterval(iv); out.gain.cancelScheduledValues(ac.currentTime); out.gain.setValueAtTime(out.gain.value, ac.currentTime); out.gain.linearRampToValueAtTime(0, ac.currentTime + 1.2); setTimeout(() => out.disconnect(), 1500); }, fadeIn() { out.gain.setValueAtTime(0, ac.currentTime); out.gain.linearRampToValueAtTime(1, ac.currentTime + 1.5); } };
  }
  // 업로드한 음악 재생기
  function filePlayer(id) {
    const a = new Audio('/music/' + id); a.loop = true; a.volume = 0; a.crossOrigin = 'anonymous'; let alive = true, fade = null;
    a.play().catch(() => { });
    const set = target => { clearInterval(fade); fade = setInterval(() => { const v = a.volume + (target - a.volume) * 0.15; a.volume = Math.max(0, Math.min(1, v)); if (Math.abs(target - a.volume) < 0.01) { a.volume = target; clearInterval(fade); if (!target) { a.pause(); } } }, 60); };
    return { audio: a, stop() { alive = false; set(0); }, fadeIn() { set(muted ? 0 : vol); }, setVol() { if (alive) a.volume = muted ? 0 : vol; } };
  }
  function ensure() { if (ac) return true; try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = muted ? 0 : vol * 0.6; master.connect(ac.destination); return true; } catch (e) { return false; } }
  function play(key) {
    if (key === curKey) return; curKey = key; if (cur) { cur.stop(); cur = null; }
    if (!key || key === 'none' || !ensure()) return; if (ac.state === 'suspended') ac.resume();
    if (key.startsWith('gen:')) { const n = key.slice(4); if (!SONGS[n]) return; cur = genPlayer(n); cur.fadeIn(); }
    else { cur = filePlayer(key); cur.fadeIn(); }
  }
  function setVolume(v) { vol = v; save(); if (master) master.gain.value = muted ? 0 : vol * 0.6; if (cur && cur.setVol) cur.setVol(); }
  function toggleMute() { muted = !muted; save(); setVolume(vol); return muted; }
  return { play, setVolume, toggleMute, get vol() { return vol; }, get muted() { return muted; }, get key() { return curKey; }, SONGS, LABEL, unlock() { if (ensure() && ac.state === 'suspended') ac.resume(); } };
})();
