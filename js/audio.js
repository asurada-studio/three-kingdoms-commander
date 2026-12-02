/* ============================================================
   audio.js — Web Audio 실시간 합성 (외부 음원 없음)
   ============================================================ */
window.TKC = window.TKC || {};
(function (TKC) {
  'use strict';
  let AC = null, master = null, musicGain = null, sfxGain = null, enabled = true;
  let theme = null, timer = null, beat = 0, nextTime = 0;

  function ensure() {
    if (AC) return AC;
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination);
      musicGain = AC.createGain(); musicGain.gain.value = 0.34; musicGain.connect(master);
      sfxGain = AC.createGain(); sfxGain.gain.value = 0.55; sfxGain.connect(master);
    } catch (e) { AC = null; }
    return AC;
  }

  function resume() {
    if (!AC) ensure();
    if (AC && AC.state === 'suspended') AC.resume();
  }

  function now() { return AC ? AC.currentTime : 0; }

  /* ---------------- 악기 ---------------- */
  function pluck(freq, time, dur, vol, pan, type) {
    if (!AC) return;
    const o = AC.createOscillator();
    const o2 = AC.createOscillator();
    const g = AC.createGain();
    const g2 = AC.createGain();
    const p = AC.createStereoPanner ? AC.createStereoPanner() : null;
    o.type = type || 'triangle';
    o2.type = 'sine';
    o.frequency.value = freq;
    o2.frequency.value = freq * 2.01;
    g2.gain.value = 0.18;
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur);
    g2.gain.setValueAtTime(0, time);
    g2.gain.linearRampToValueAtTime(vol * 0.2, time + 0.006);
    g2.gain.exponentialRampToValueAtTime(0.0006, time + dur * 0.6);
    o.connect(g); o2.connect(g2); g.connect(g2); g2.connect(p || musicGain);
    if (p) { p.pan.value = pan || 0; p.connect(musicGain); }
    o.start(time); o2.start(time);
    o.stop(time + dur + 0.1); o2.stop(time + dur + 0.1);
  }

  function drum(time, vol, low) {
    if (!AC) return;
    const len = AC.sampleRate * 0.35;
    const buf = AC.createBuffer(1, len, AC.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = AC.createBufferSource(); src.buffer = buf;
    const f = AC.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.value = low || 180;
    const g = AC.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.4);
    src.connect(f); f.connect(g); g.connect(musicGain);
    src.start(time);
  }

  function horn(time, vol) {
    if (!AC) return;
    [110, 165, 220].forEach((f, i) => {
      const o = AC.createOscillator(); const g = AC.createGain();
      o.type = 'sawtooth'; o.frequency.value = f;
      g.gain.setValueAtTime(0, time);
      g.gain.linearRampToValueAtTime(vol / (i + 2), time + 0.15);
      g.gain.setValueAtTime(vol / (i + 2), time + 0.9);
      g.gain.exponentialRampToValueAtTime(0.001, time + 1.6);
      const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      o.connect(lp); lp.connect(g); g.connect(sfxGain);
      o.start(time); o.stop(time + 1.7);
    });
  }

  function clickSfx() {
    if (!AC || !enabled) return;
    resume();
    const time = now();
    const o = AC.createOscillator(); const g = AC.createGain();
    o.type = 'square'; o.frequency.value = 660;
    g.gain.setValueAtTime(0.12, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.07);
    o.connect(g); g.connect(sfxGain); o.start(time); o.stop(time + 0.08);
  }

  function sword() {
    if (!AC || !enabled) return;
    const time = now();
    const len = AC.sampleRate * 0.18;
    const buf = AC.createBuffer(1, len, AC.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = AC.createBufferSource(); src.buffer = buf;
    const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 1.2;
    const g = AC.createGain(); g.gain.value = 0.5;
    src.connect(f); f.connect(g); g.connect(sfxGain); src.start(time);
  }

  function coin() {
    if (!AC || !enabled) return;
    const time = now();
    [880, 1320].forEach((f, i) => {
      const o = AC.createOscillator(); const g = AC.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.08, time + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.3 + i * 0.06);
      o.connect(g); g.connect(sfxGain); o.start(time + i * 0.06); o.stop(time + 0.4);
    });
  }

  function promote() {
    if (!AC || !enabled) return;
    const time = now();
    [392, 523.25, 659.25, 784].forEach((f, i) => {
      pluck(f, time + i * 0.12, 1.2, 0.16, (i - 1.5) / 3);
      pluck(f * 2, time + i * 0.12, 0.7, 0.05, (i - 1.5) / 3, 'sine');
    });
    drum(time, 0.4, 120);
  }

  function gong() {
    if (!AC || !enabled) return;
    const time = now();
    [98, 147, 196, 294].forEach((f, i) => {
      const o = AC.createOscillator(); const g = AC.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.11 / (i + 1), time);
      g.gain.exponentialRampToValueAtTime(0.0008, time + 2.4);
      o.connect(g); g.connect(sfxGain); o.start(time); o.stop(time + 2.5);
    });
  }

  /* ---------------- 음악 ---------------- */
  const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22];
  function noteFreq(base, step) { return base * Math.pow(2, step / 12); }

  const THEMES = {
    title:    { bpm: 58, base: 146.83, pattern: [0, 2, 4, 3, 5, 4, 2, 1], drone: true, drumEvery: 4 },
    campaign: { bpm: 66, base: 164.81, pattern: [0, 2, 3, 4, 3, 2, 0, -1], drone: true, drumEvery: 4 },
    court:    { bpm: 52, base: 174.61, pattern: [4, 3, 2, 3, 5, 4, 2, 0], drone: true, drumEvery: 8 },
    battle:   { bpm: 104, base: 146.83, pattern: [0, 3, 5, 3, 7, 5, 3, 0, 5, 7, 8, 7, 5, 3, 2, 0], drone: false, drumEvery: 2 }
  };

  function schedule() {
    if (!AC || !theme || !enabled) return;
    const th = THEMES[theme];
    const spb = 60 / th.bpm;
    while (nextTime < now() + 0.4) {
      const idx = beat % th.pattern.length;
      const step = th.pattern[idx];
      const freq = noteFreq(th.base, step);
      const vel = theme === 'battle' ? 0.075 : 0.085;
      pluck(freq, nextTime, theme === 'battle' ? 0.5 : 1.8, vel, (Math.random() - 0.5) * 0.5);
      if (idx % 4 === 0 && theme !== 'battle') pluck(freq / 2, nextTime, 2.6, 0.05, -0.2);
      if (th.drumEvery && beat % th.drumEvery === 0) drum(nextTime, theme === 'battle' ? 0.24 : 0.12, 110);
      if (theme === 'battle' && beat % 8 === 4) drum(nextTime, 0.12, 320);
      beat++;
      nextTime += spb * (theme === 'battle' ? 0.5 : 1);
    }
  }

  function music(name) {
    if (!enabled) { theme = name; return; }
    ensure(); resume();
    if (!AC) return;
    if (theme === name && timer) return;
    theme = name;
    beat = 0;
    nextTime = now() + 0.05;
    if (timer) clearInterval(timer);
    timer = setInterval(schedule, 120);
    schedule();
  }
  function stopMusic() {
    theme = null;
    if (timer) { clearInterval(timer); timer = null; }
  }
  function setEnabled(v) {
    enabled = !!v;
    if (master) master.gain.value = enabled ? 0.9 : 0;
    if (!enabled) { stopMusic(); }
  }
  function sfx(name) {
    if (!enabled) return;
    ensure(); resume();
    if (!AC) return;
    switch (name) {
      case 'click': clickSfx(); break;
      case 'sword': sword(); break;
      case 'coin': coin(); break;
      case 'promote': promote(); break;
      case 'gong': gong(); break;
      case 'horn': horn(now(), 0.12); break;
      case 'drum': drum(now(), 0.3, 120); break;
    }
  }

  TKC.Audio = { ensure, resume, music, stopMusic, setEnabled, sfx, get enabled() { return enabled; } };
})(window.TKC);
