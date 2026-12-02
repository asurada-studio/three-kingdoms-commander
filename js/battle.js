/* ============================================================
   battle.js — 실시간 2D 전장 시뮬레이터
   ============================================================ */
window.TKC = window.TKC || {};
(function (TKC) {
  'use strict';
  const D = TKC.DATA;
  const t = (k, p) => TKC.I18N.t(k, p);
  const pick = (o) => TKC.I18N.pick(o);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);

  const W = 1000, H = 620;
  const TYPE_INFO = {
    inf:  { ko:'보병', en:'Infantry', glyph:'槍', speed:30, range:16, radius:15 },
    cav:  { ko:'기병', en:'Cavalry',  glyph:'騎', speed:52, range:18, radius:16 },
    arch: { ko:'궁병', en:'Archers',  glyph:'弓', speed:26, range:150, radius:15 },
    strat:{ ko:'책사대', en:'Strategists', glyph:'策', speed:28, range:18, radius:12 }
  };
  const MATCHUP = {
    cav: { arch: 1.32, inf: 0.86, cav: 1, strat: 1.2 },
    inf: { cav: 1.32, arch: 0.9,  inf: 1, strat: 1.15 },
    arch:{ inf: 1.28, cav: 0.82, arch: 1, strat: 1.1 },
    strat:{ inf: 0.7, cav: 0.7, arch: 0.75, strat: 0.8 }
  };
  const SIDE_COLOR = { player: { main:'#3f7fd6', light:'#9cc2ff', dark:'#1d3f74' }, enemy: { main:'#b23f34', light:'#ffb0a0', dark:'#5e1d16' } };

  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---------------- 지형 ---------------- */
  function buildTerrain(seedStr) {
    const rng = mulberry(hashStr(seedStr));
    const hills = [];
    for (let i = 0; i < 3; i++) hills.push({ x: 120 + rng() * 760, y: 90 + rng() * 440, rx: 55 + rng() * 55, ry: 34 + rng() * 30 });
    const forests = [];
    for (let i = 0; i < 5; i++) forests.push({ x: 80 + rng() * 840, y: 80 + rng() * 460, r: 26 + rng() * 18 });
    let river = null;
    if (rng() > 0.45) {
      const vertical = rng() > 0.5;
      river = vertical
        ? { x1: 640 + rng() * 170, y1: 0, x2: 680 + rng() * 160, y2: H, w: 24 + rng() * 10 }
        : { x1: 0, y1: 280 + rng() * 60, x2: W, y2: 300 + rng() * 60, w: 22 + rng() * 12 };
    }
    return { hills, forests, river, seed: hashStr(seedStr) };
  }

  function pointSegDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (!l2) return Math.hypot(px - x1, py - y1);
    let u = ((px - x1) * dx + (py - y1) * dy) / l2;
    u = clamp(u, 0, 1);
    return Math.hypot(px - (x1 + u * dx), py - (y1 + u * dy));
  }

  function terrainAt(terr, x, y) {
    let def = 1, speed = 1, name = null;
    for (const h of terr.hills) {
      const d = Math.pow((x - h.x) / h.rx, 2) + Math.pow((y - h.y) / h.ry, 2);
      if (d < 1) { def = 1.18; speed = 0.88; name = 'hill'; }
    }
    for (const f of terr.forests) {
      if (Math.hypot(x - f.x, y - f.y) < f.r) { speed = Math.min(speed, 0.78); def = Math.max(def, 1.06); name = 'forest'; }
    }
    if (terr.river && pointSegDist(x, y, terr.river.x1, terr.river.y1, terr.river.x2, terr.river.y2) < terr.river.w) {
      speed = Math.min(speed, 0.55); def = Math.min(def, 0.92); name = 'river';
    }
    return { def, speed, name };
  }

  /* ---------------- 전장 객체 ---------------- */
  function createBattle(canvas, setup, cb) {
    const ctx = canvas.getContext('2d');
    const terr = buildTerrain(setup.terrain || 'field');
    const B = {
      canvas, ctx, setup, cb: cb || {}, terr,
      units: [], time: 0, running: false, paused: false, speed: 1, ended: false,
      selected: null, targeting: null,
      cd: { charge: 0, rally: 0, fire: 0, inspire: 0, duel: 0, flank: 0 },
      buff: { charge: 0, rally: 0 },
      fireZones: [], projectiles: [], particles: [], floaters: [], trails: [],
      fireCharges: 1 + (setup.commander && setup.commander.stats.int >= 85 ? 1 : 0),
      duelCount: 0, log: [], campHold: { player: 0, enemy: 0 }, result: null,
      scale: 1, offX: 0, offY: 0
    };

    /* --- 배치 --- */
    const posture = setup.posture || 'balance';
    const form = D.FORMATIONS.find(f => f.id === setup.formation) || D.FORMATIONS[0];
    const lineY = posture === 'attack' ? H - 200 : posture === 'defend' ? H - 110 : H - 155;
    const wide = form.id === 'crane' ? 1.35 : form.id === 'square' ? 0.72 : form.id === 'arrow' ? 0.95 : form.id === 'snake' ? 1.1 : 1;

    let uid = 0;
    function makeUnit(side, type, n, off, prof, x, y) {
      const info = TYPE_INFO[type];
      const o = off ? D.OFFICERS[off] : null;
      return {
        id: 'u' + (uid++), side, type, n, maxN: n, prof: prof || 40,
        off, offName: o ? pick({ ko: o.ko, en: o.en }) : null,
        war: o ? o.war : 60, lead: o ? o.lead : 60, intel: o ? o.int : 55, trait: o ? o.trait : 'none',
        x, y, vx: 0, vy: 0, face: side === 'player' ? -Math.PI / 2 : Math.PI / 2,
        morale: 82, maxMorale: 100, state: 'idle', targetId: null, orderPos: null,
        kills: 0, dmgDealt: 0, dmgTaken: 0, loss: 0, engagedBy: [], engagedWith: [],
        rout: false, retreat: false, dead: false, radius: info.radius + Math.sqrt(n) / 22,
        buff: 0, lastMoraleHit: 0, heading: null, campT: 0,
        flankTarget: null, chargeT: 0
      };
    }

    function deployX(type, idx, count) {
      if (type === 'inf') return 500;
      if (type === 'strat') return 500;
      if (type === 'cav') return count > 1 ? (idx === 0 ? 500 - 200 * wide : 500 + 200 * wide) : 500 - 205 * wide;
      if (type === 'arch') return count > 1 ? (idx === 0 ? 500 - 120 * wide : 500 + 120 * wide) : 500 + 118 * wide;
      return 500;
    }
    function deployY(type) {
      if (type === 'inf') return 0;
      if (type === 'cav') return 16;
      if (type === 'arch') return -58;
      if (type === 'strat') return -96;
      return 0;
    }
    const pCounts = {};
    setup.playerSquads.forEach(sq => { pCounts[sq.type] = (pCounts[sq.type] || 0) + 1; });
    const pIndex = {};
    setup.playerSquads.filter(sq => sq.n > 60).forEach((sq, i) => {
      const idx = (pIndex[sq.type] = (pIndex[sq.type] || 0) + 1) - 1;
      const x = deployX(sq.type, idx, pCounts[sq.type]) + rnd(-9, 9);
      const y = lineY + deployY(sq.type) + rnd(-6, 6);
      B.units.push(makeUnit('player', sq.type, Math.max(40, sq.n), sq.off, sq.prof, x, y));
    });
    const eCounts = {};
    setup.enemySquads.forEach(sq => { eCounts[sq.type] = (eCounts[sq.type] || 0) + 1; });
    const eIndex = {};
    setup.enemySquads.filter(sq => sq.n > 60).forEach((sq, i) => {
      const idx = (eIndex[sq.type] = (eIndex[sq.type] || 0) + 1) - 1;
      const x = W - deployX(sq.type, idx, eCounts[sq.type]) + rnd(-9, 9);
      const y = 138 - deployY(sq.type) + rnd(-6, 6);
      B.units.push(makeUnit('enemy', sq.type, Math.max(40, sq.n), sq.off, sq.prof, x, y));
    });

    B.initial = {
      player: B.units.filter(u => u.side === 'player').reduce((a, u) => a + u.maxN, 0),
      enemy: B.units.filter(u => u.side === 'enemy').reduce((a, u) => a + u.maxN, 0)
    };
    // 수비측 보정
    if (setup.defense) {
      B.units.filter(u => u.side === 'enemy').forEach(u => { u.morale = Math.min(100, u.morale + Math.min(10, setup.defense)); });
    }
    // 특성/지휘 보정
    B.units.forEach(u => {
      const tr = D.TRAITS[u.trait] || {};
      u.mods = tr.battle || {};
      u.power = 0.72 + u.lead / 160 + u.war / 420;
      u.radius = TYPE_INFO[u.type].radius + Math.sqrt(u.n) / 22;
    });
    // 지휘관 사기 버프
    const pMorale = 3 + (setup.commander ? Math.round(setup.commander.stats.lead / 18) : 4);
    B.units.filter(u => u.side === 'player').forEach(u => { u.morale = Math.min(100, u.morale + pMorale); });

    /* --- 좌표 --- */
    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      const padT = 40 * dpr, padB = 76 * dpr, padX = 4 * dpr;
      const scale = Math.min((canvas.width - padX * 2) / W, (canvas.height - padT - padB) / H);
      B.scale = scale;
      B.offX = (canvas.width - W * scale) / 2;
      const portrait = canvas.height / canvas.width > 1.15;
      B.offY = padT + (canvas.height - padT - padB - H * scale) * (portrait ? 0.26 : 0.5);
      B.dpr = dpr;
    }
    resize();
    B.onResize = resize;

    function toField(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const px = (clientX - rect.left) * (canvas.width / rect.width);
      const py = (clientY - rect.top) * (canvas.height / rect.height);
      return { x: (px - B.offX) / B.scale, y: (py - B.offY) / B.scale };
    }
    B.toField = toField;

    /* --- 유틸 --- */
    const alive = (u) => !u.dead && !u.rout && u.n > 0;
    const enemyOf = (u) => u.side === 'player' ? 'enemy' : 'player';
    function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
    function nearestEnemy(u, maxD, combatOnly) {
      let best = null, bd = maxD || 1e9;
      for (const e of B.units) {
        if (e.side === u.side || !alive(e)) continue;
        const d = dist(u, e) - e.radius;
        if (combatOnly && e.type === 'strat' && d > 70) continue;
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }
    function unitById(id) { return B.units.find(u => u.id === id) || null; }

    function addFloater(x, y, text, color) { B.floaters.push({ x, y, text, color, life: 1.1, max: 1.1 }); }
    function addParticles(x, y, n, color, spread, life) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, sp = rnd(10, 60) * (spread || 1);
        B.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 8, life: life || rnd(0.4, 0.9), max: life || 0.8, color, r: rnd(1, 3) });
      }
    }

    /* --- 명령 --- */
    function cmdCharge() {
      if (B.cd.charge > 0 || B.ended) return false;
      const units = B.units.filter(u => u.side === 'player' && alive(u));
      units.forEach(u => {
        const e = nearestEnemy(u);
        if (e) { u.targetId = e.id; u.orderPos = null; u.chargeT = 9; u.state = 'move'; }
        u.morale = Math.min(100, u.morale + 5);
      });
      B.cd.charge = 26; B.buff.charge = 9;
      flash(t('charge'), 'cmd'); blog(t('charge') + ' — ' + t('ally'));
      return true;
    }
    function cmdRetreat() {
      if (B.ended) return false;
      B.units.filter(u => u.side === 'player' && alive(u)).forEach(u => {
        u.state = 'retreat'; u.retreat = true; u.targetId = null; u.orderPos = null;
        u.morale = Math.max(0, u.morale - 6);
      });
      flash(t('retreat'), 'warn');
      B.retreatOrdered = true;
      return true;
    }
    function cmdRally() {
      if (B.cd.rally > 0 || B.ended) return false;
      B.units.filter(u => u.side === 'player' && alive(u)).forEach(u => {
        u.state = 'rally'; u.targetId = null;
        u.orderPos = { x: clamp(u.x, 380, 620), y: H - 90 };
      });
      B.cd.rally = 34; B.buff.rally = 8;
      flash(t('rally'), 'cmd'); blog(t('rally'));
      return true;
    }
    function cmdInspire() {
      if (B.cd.inspire > 0 || B.ended) return false;
      B.units.filter(u => u.side === 'player' && alive(u)).forEach(u => {
        u.morale = Math.min(100, u.morale + 20);
        u.buff = Math.max(u.buff, 10);
      });
      B.cd.inspire = 48;
      flash(t('inspire'), 'good'); blog(t('inspire') + ' +20');
      addParticles(500, H - 150, 40, '#ffe9a8', 1.4, 1);
      return true;
    }
    function cmdFire(tx, ty) {
      if (B.cd.fire > 0 || B.fireCharges <= 0 || B.ended) return false;
      const strat = B.units.find(u => u.side === 'player' && u.type === 'strat' && alive(u));
      if (!strat) { flash(t('fireAttack') + ' — ' + t('squadStrat') + ' ' + t('none'), 'warn'); return false; }
      // 목표: 적 밀집 지점
      if (tx == null) {
        let cx = 0, cy = 0, c = 0;
        B.units.filter(u => u.side === 'enemy' && alive(u)).forEach(u => { cx += u.x; cy += u.y; c++; });
        tx = c ? cx / c : 500; ty = c ? cy / c : 150;
      }
      const intel = B.setup.commander ? B.setup.commander.stats.int : 60;
      B.fireZones.push({ x: tx, y: ty, r: 80, life: 8, max: 8, dps: 9 + intel / 14, owner: 'player' });
      B.fireCharges -= 1; B.cd.fire = 3;
      B.projectiles.push({ type: 'fire', x: strat.x, y: strat.y, tx, ty, t: 0, dur: 0.7 });
      flash(t('fireAttack'), 'fire'); blog(t('fireAttack') + '!');
      return true;
    }
    function cmdDuel() {
      if (B.cd.duel > 0 || B.ended) return false;
      let best = null, bd = 1e9;
      const owners = B.units.filter(u => u.side === 'player' && alive(u) && u.off);
      B.units.filter(u => u.side === 'enemy' && alive(u) && u.off).forEach(e => {
        owners.forEach(p => { const d = dist(p, e); if (d < bd) { bd = d; best = { p, e }; } });
      });
      if (!best || bd > 170) { flash(t('cmdDuel') + ' — ' + t('selectUnit'), 'warn'); return false; }
      runDuel(best.p, best.e);
      B.cd.duel = 55;
      return true;
    }
    function cmdFlank() {
      if (B.ended) return false;
      const sel = B.selected;
      if (!sel || sel.side !== 'player' || !alive(sel)) { flash(t('selectUnit'), 'warn'); return false; }
      const tgt = B.targeting && B.targeting.unitId ? unitById(B.targeting.unitId) : null;
      const target = tgt || nearestEnemy(sel, 260);
      if (!target) { flash(t('target') + ' ' + t('none'), 'warn'); return false; }
      sel.flankTarget = target.id; sel.targetId = target.id; sel.orderPos = null;
      // 측면 우회 경로
      const side = (sel.x < target.x) ? -1 : 1;
      sel.orderPos = { x: clamp(target.x + side * 90, 40, W - 40), y: clamp(target.y + (target.side === 'enemy' ? 60 : -60), 40, H - 40) };
      sel.state = 'flank';
      flash(t('flank'), 'cmd');
      addFloater(target.x, target.y - 30, '側面', '#ffd989');
      return true;
    }

    function runDuel(p, e) {
      const pScore = p.war * 1.05 + p.lead * 0.25 + rnd(-18, 22) + (p.trait === 'duelist' ? 12 : 0) + (p.trait === 'peerless' ? 18 : 0);
      const eScore = e.war * 1.05 + e.lead * 0.25 + rnd(-18, 22) + (e.trait === 'duelist' ? 12 : 0) + (e.trait === 'peerless' ? 18 : 0);
      const win = pScore >= eScore;
      B.duelCount++;
      const loser = win ? e : p, winner = win ? p : e;
      const lossN = Math.round(loser.n * 0.12);
      loser.n = Math.max(0, loser.n - lossN); loser.loss += lossN;
      loser.morale = Math.max(0, loser.morale - 26);
      winner.morale = Math.min(100, winner.morale + 14);
      B.units.filter(u => u.side === winner.side && alive(u)).forEach(u => { u.morale = Math.min(100, u.morale + 6); });
      B.units.filter(u => u.side === loser.side && alive(u)).forEach(u => { u.morale = Math.max(0, u.morale - 7); });
      addParticles(loser.x, loser.y, 26, '#ffd27a', 1.2, 0.9);
      if (B.cb.onDuel) B.cb.onDuel({
        win, round: B.duelCount,
        winner: winner.offName, loser: loser.offName,
        pName: p.offName, eName: e.offName, pOff: p.off, eOff: e.off,
        pSide: 'player'
      });
      blog(t('duelStart') + ' ' + (win ? '승' : '패'));
      B.paused = true;
      setTimeout(() => { if (!B.ended) B.paused = B.pauseRequested || false; }, 2300);
    }

    function flash(text, kind) { if (B.cb.onFlash) B.cb.onFlash(text, kind); }
    function blog(text) { B.log.push({ t: B.time, text }); if (B.log.length > 40) B.log.shift(); }

    /* --- 틱 --- */
    function step(dt) {
      B.time += dt;
      Object.keys(B.cd).forEach(k => { if (B.cd[k] > 0) B.cd[k] = Math.max(0, B.cd[k] - dt); });
      if (B.buff.charge > 0) B.buff.charge -= dt;
      if (B.buff.rally > 0) B.buff.rally -= dt;

      // 화계 지역
      B.fireZones.forEach(z => {
        z.life -= dt;
        B.units.forEach(u => {
          if (u.side === 'player' ? z.owner === 'player' : z.owner !== 'player') return;
          if (!alive(u)) return;
          if (Math.hypot(u.x - z.x, u.y - z.y) < z.r) {
            const dmg = z.dps * dt;
            applyDamage(u, dmg, null);
            u.morale = Math.max(0, u.morale - dt * 5.5);
            if (Math.random() < dt * 8) addParticles(u.x + rnd(-8, 8), u.y + rnd(-6, 6), 1, '#ff8a3c', 0.6, 0.5);
          }
        });
      });
      B.fireZones = B.fireZones.filter(z => z.life > 0);

      // 투사체
      B.projectiles.forEach(p => { p.t += dt; });
      B.projectiles = B.projectiles.filter(p => p.t < p.dur);

      // 유닛
      B.units.forEach(u => {
        if (u.dead) return;
        if (u.n <= 0) { u.dead = true; return; }
        if (u.rout) {
          u.morale = 0;
          u.y += (u.side === 'player' ? 1 : -1) * 42 * dt;
          u.x += (u.x < 500 ? -1 : 1) * 8 * dt;
          if (u.y < -40 || u.y > H + 40) u.dead = true;
          return;
        }
        // 사기 자연 회복
        const inCombat = u.engagedWith.length > 0;
        if (!inCombat) u.morale = Math.min(100, u.morale + dt * 1.1);
        if (u.buff > 0) u.buff -= dt;
        if (u.chargeT > 0) u.chargeT -= dt;

        u.engagedWith = u.engagedWith.filter(id => { const x = unitById(id); return x && alive(x); });
        u.engagedBy = u.engagedBy.filter(id => { const x = unitById(id); return x && alive(x); });
        // 목표 결정
        let target = u.targetId ? unitById(u.targetId) : null;
        if (target && (!alive(target))) { u.targetId = null; target = null; }
        if (u.state === 'retreat') {
          u.y += 40 * dt;
          if (u.y > H + 50) { u.dead = true; }
          return;
        }
        if (!target && u.state !== 'rally') {
          let near = nearestEnemy(u, u.type === 'arch' ? 250 : 235, true);
          if (!near) {
            const combatLeft = B.units.some(e => e.side !== u.side && alive(e) && e.type !== 'strat');
            if (!combatLeft) near = nearestEnemy(u);
          }
          if (near) { target = near; u.targetId = near.id; }
        }
        if (u.state === 'rally' && u.orderPos) {
          const d = Math.hypot(u.orderPos.x - u.x, u.orderPos.y - u.y);
          if (d > 12) moveToward(u, u.orderPos.x, u.orderPos.y, dt, 0.85);
          else { u.state = 'idle'; u.orderPos = null; }
          u.morale = Math.min(96, u.morale + dt * 4.2);
          return;
        }
        if (u.type === 'strat' && !u.orderPos) {
          const near = nearestEnemy(u, 420);
          if (near) {
            const d = dist(u, near);
            if (d < 175) {
              const backY = u.side === 'player' ? Math.max(u.y + (u.y - near.y) * 0.3, H - 70) : Math.min(u.y + (u.y - near.y) * 0.3, 70);
              moveToward(u, u.x + (u.x - near.x) * 0.3, backY, dt, 0.95);
            }
            else if (d > 250) moveToward(u, near.x, near.y, dt, 0.7);
            else u.face = Math.atan2(near.y - u.y, near.x - u.x);
          }
          // 사기 오라
          B.units.forEach(a => {
            if (a.side === u.side && a !== u && alive(a) && dist(u, a) < 150) a.morale = Math.min(100, a.morale + dt * 0.9);
          });
          u.morale = Math.min(100, u.morale + dt * 0.5);
          return;
        }
        if (u.orderPos) {
          const d = Math.hypot(u.orderPos.x - u.x, u.orderPos.y - u.y);
          if (d > 10) { moveToward(u, u.orderPos.x, u.orderPos.y, dt, 1); return; }
          u.orderPos = null;
          if (u.state === 'flank' && target) u.state = 'move';
        }
        if (target) {
          const d = dist(u, target) - target.radius - u.radius;
          const range = u.type === 'arch' ? TYPE_INFO.arch.range : 4;
          if (d > range) {
            // 궁병은 사거리 유지
            if (u.type === 'arch' && d < 190) {
              // 가까우면 후퇴 사격
              if (d < 90) moveToward(u, u.x + (u.x - target.x), u.y + (u.y - target.y), dt, 0.9);
              else { u.face = Math.atan2(target.y - u.y, target.x - u.x); }
              if (B.time - (u.lastShot || 0) > 1.05) { shoot(u, target); u.lastShot = B.time; }
            } else {
              moveToward(u, target.x, target.y, dt, u.chargeT > 0 ? 1.3 : 1);
            }
          } else {
            engage(u, target, dt);
          }
        } else if (!u.orderPos) {
          // 적진을 향해 전진 (적이 가까워지면 교전)
          const ey = u.side === 'player' ? H * 0.44 : H * 0.56;
          const d = Math.hypot(500 - u.x, ey - u.y);
          if (d > 30) moveToward(u, u.x + (500 - u.x) * 0.25, ey, dt, 0.85);
        }
      });

      // 부대 밀집 방지
      for (let i = 0; i < B.units.length; i++) {
        const a = B.units[i];
        if (a.dead) continue;
        for (let j = i + 1; j < B.units.length; j++) {
          const c = B.units[j];
          if (c.dead) continue;
          const dx = c.x - a.x, dy = c.y - a.y;
          const d = Math.hypot(dx, dy) || 0.01;
          const min = a.radius + c.radius;
          if (d < min) {
            const push = (min - d) * 0.45;
            const ux = dx / d, uy = dy / d;
            const aw = a.rout ? 0 : 1, cw = c.rout ? 0 : 1;
            a.x -= ux * push * aw; a.y -= uy * push * aw;
            c.x += ux * push * cw; c.y += uy * push * cw;
            a.x = clamp(a.x, 24, W - 24); a.y = clamp(a.y, 24, H - 24);
            c.x = clamp(c.x, 24, W - 24); c.y = clamp(c.y, 24, H - 24);
          }
        }
      }

      // 본진 점령
      checkCamp(dt);

      // 전투 종료 판정
      const pAlive = B.units.filter(u => u.side === 'player' && alive(u));
      const eAlive = B.units.filter(u => u.side === 'enemy' && alive(u));
      if (!B.ended) {
        if (!eAlive.length) end(true, 'rout');
        else if (!pAlive.length) end(false, 'rout');
        else if (B.time > 300) {
          const pt = pAlive.reduce((s, u) => s + u.n, 0);
          const et = eAlive.reduce((s, u) => s + u.n, 0);
          end(pt >= et, 'time');
        }
      }

      // 파티클
      B.particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 30 * dt; p.life -= dt; });
      B.particles = B.particles.filter(p => p.life > 0);
      B.floaters.forEach(f => { f.y -= 14 * dt; f.life -= dt; });
      B.floaters = B.floaters.filter(f => f.life > 0);
    }

    function moveToward(u, tx, ty, dt, mult) {
      const dx = tx - u.x, dy = ty - u.y;
      const d = Math.hypot(dx, dy) || 1;
      const terrF = terrainAt(B.terr, u.x, u.y).speed;
      let sp = TYPE_INFO[u.type].speed * (u.chargeT > 0 ? 1.28 : 1) * (u.mods.speed ? 1 + u.mods.speed : 1) * terrF * mult;
      if (u.type === 'cav') sp *= 1;
      const vx = dx / d * sp, vy = dy / d * sp;
      u.x = clamp(u.x + vx * dt, 20, W - 20);
      u.y = clamp(u.y + vy * dt, 20, H - 20);
      u.face = Math.atan2(dy, dx);
      u.moving = true;
      u.trailT = (u.trailT || 0) + dt;
    }

    function shoot(u, target) {
      const dmg = computeDamage(u, target) * 0.72;
      applyDamage(target, dmg, u);
      B.projectiles.push({ type: 'arrow', x: u.x, y: u.y, tx: target.x + rnd(-6, 6), ty: target.y + rnd(-6, 6), t: 0, dur: 0.26 });
      u.dmgDealt += dmg;
    }

    function computeDamage(u, target) {
      const moraleF = 0.55 + (u.morale / 100) * 0.6;
      let typeF = (MATCHUP[u.type] && MATCHUP[u.type][target.type]) || 1;
      let dmg = 0.108 * Math.pow(u.n, 0.62) * (0.62 + u.prof / 150) * moraleF * typeF;
      dmg *= u.power * (0.85 + Math.random() * 0.3);
      if (u.mods.dmg) dmg *= (1 + u.mods.dmg);
      if (u.chargeT > 0) dmg *= 1.16;
      if (u.mods.enemyMorale) target.morale = Math.max(0, target.morale - dtSafe * 0.2);
      if (target.mods.taken) dmg *= (1 + target.mods.taken);
      const terr = terrainAt(B.terr, target.x, target.y);
      dmg /= terr.def;
      return dmg;
    }
    let dtSafe = 0.016;

    function engage(u, target, dt) {
      const terr = terrainAt(B.terr, u.x, u.y);
      // 측면 보너스: 목표가 다른 적과 이미 교전 중이면
      const already = target.engagedBy.filter(x => x !== u.id);
      let flank = 1;
      if (already.length > 0) flank = 1.32;
      if (u.flankTarget === target.id) flank *= 1.12;
      if (target.mods.flankDef && target.type) flank = Math.max(1, flank - (u.mods ? 0 : 0));
      u.face = Math.atan2(target.y - u.y, target.x - u.x);
      const dmg = computeDamage(u, target) * flank * (u.type === 'arch' ? 0.55 : 1) * (1 + (B.buff.charge > 0 && u.chargeT > 0 ? 0.12 : 0)) * dt;
      applyDamage(target, dmg, u);
      u.dmgDealt += dmg;
      // 반격
      if (u.type !== 'arch' || Math.random() < 0.3) {
        const back = computeDamage(target, u) * (target.type === 'arch' ? 0.5 : 0.72) * dt;
        applyDamage(u, back, target);
        target.dmgDealt += back;
      }
      if (!u.engagedWith.includes(target.id)) u.engagedWith.push(target.id);
      if (!target.engagedBy.includes(u.id)) target.engagedBy.push(u.id);
      if (!target.engagedWith.includes(u.id)) target.engagedWith.push(u.id);
      if (!u.engagedBy.includes(target.id)) u.engagedBy.push(target.id);
      u.state = 'fight';

      // 사기
      const lossRate = dmg / Math.max(1, u.maxN);
      target.morale = Math.max(0, target.morale - dmg / Math.max(60, target.maxN) * 26 * dt * 3);
      if (already.length > 0) target.morale = Math.max(0, target.morale - dt * 2.6);
      if (Math.random() < dt * 2) addParticles((u.x + target.x) / 2, (u.y + target.y) / 2, 1, '#e8d7b0', 0.8, 0.4);
    }

    function applyDamage(target, dmg, source) {
      if (target.dead || target.rout) return;
      const applied = Math.min(target.n, dmg);
      target.n -= applied;
      target.loss += applied;
      target.dmgTaken += applied;
      if (source) source.kills += applied;
      target.morale = Math.max(0, target.morale - applied / Math.max(120, target.maxN) * 82);
      if (target.n <= 0) {
        target.n = 0; target.dead = true;
        addParticles(target.x, target.y, 18, '#c9b48a', 1, 0.8);
        if (B.cb.onRout) B.cb.onRout(target);
      } else if (target.morale <= 0 && !target.rout) {
        target.rout = true;
        target.state = 'rout';
        addFloater(target.x, target.y - 30, t('rout'), '#ff9a8a');
        blog((target.offName || t(target.side === 'enemy' ? 'enemy' : 'ally')) + ' — ' + t('rout'));
        B.units.filter(u => u.side === target.side && alive(u)).forEach(u => { u.morale = Math.max(0, u.morale - 5); });
      }
    }

    function checkCamp(dt) {
      const enemyCamp = { x: 500, y: 100, r: 52 };
      const myCamp = { x: 500, y: H - 88, r: 52 };
      const near = (side, pt, d) => B.units.some(u => u.side === side && alive(u) && Math.hypot(u.x - pt.x, u.y - pt.y) < d);
      const pIn = B.units.some(u => u.side === 'player' && alive(u) && u.morale > 45 && Math.hypot(u.x - enemyCamp.x, u.y - enemyCamp.y) < enemyCamp.r);
      const eIn = B.units.some(u => u.side === 'enemy' && alive(u) && u.morale > 45 && Math.hypot(u.x - myCamp.x, u.y - myCamp.y) < myCamp.r);
      const pGuard = near('enemy', enemyCamp, 130);
      const eGuard = near('player', myCamp, 130);
      if (pIn && !pGuard) { B.campHold.player += dt; if (B.campHold.player > 8) end(true, 'camp'); }
      else B.campHold.player = Math.max(0, B.campHold.player - dt * 2);
      if (eIn && !eGuard) { B.campHold.enemy += dt; if (B.campHold.enemy > 8) end(false, 'camp'); }
      else B.campHold.enemy = Math.max(0, B.campHold.enemy - dt * 2);
    }

    function end(win, how) {
      if (B.ended) return;
      B.ended = true;
      const pAlive = B.units.filter(u => u.side === 'player' && alive(u)).reduce((s, u) => s + u.n, 0);
      const eAlive = B.units.filter(u => u.side === 'enemy' && alive(u)).reduce((s, u) => s + u.n, 0);
      const pLoss = B.initial.player - pAlive;
      const eLoss = B.initial.enemy - eAlive;
      const squads = B.units.filter(u => u.side === 'player').map(u => {
        const totalDmg = Math.max(1, B.units.filter(x => x.side === 'player').reduce((a, x) => a + x.dmgDealt, 0));
        const share = u.dmgDealt / totalDmg;
        const rating = share > 0.42 ? 'S' : share > 0.28 ? 'A' : share > 0.16 ? 'B' : share > 0.07 ? 'C' : 'D';
        return {
          type: u.type, off: u.off, offName: u.offName, n0: u.maxN, n: Math.max(0, Math.round(u.n)),
          kills: Math.round(u.kills), dmg: Math.round(u.dmgDealt), loss: Math.round(u.loss),
          rating: u.rout ? 'D' : rating
        };
      });
      B.result = {
        win, how, time: B.time,
        playerLoss: Math.round(win ? pLoss : pLoss + pAlive * 0.85),
        enemyLoss: Math.round(eLoss),
        captured: win && (how === 'camp' || how === 'rout'),
        routEnemy: win,
        squads, duels: B.duelCount,
        fireUsed: 2 - B.fireCharges,
        campHold: B.campHold.player
      };
      B.running = false;
      if (B.cb.onEnd) setTimeout(() => B.cb.onEnd(B.result), 900);
    }

    /* --- 렌더링 --- */
    const terrainCanvas = document.createElement('canvas');
    terrainCanvas.width = W; terrainCanvas.height = H;
    drawTerrain(terrainCanvas.getContext('2d'));

    function drawTerrain(g) {
      const rng = mulberry(B.terr.seed || 7);
      // 잔디
      const grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#4a5c33');
      grad.addColorStop(0.5, '#55683a');
      grad.addColorStop(1, '#4a5a31');
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      // 흙 패치
      for (let i = 0; i < 60; i++) {
        const x = rng() * W, y = rng() * H, r = 20 + rng() * 90;
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, 'rgba(126,108,66,' + (0.05 + rng() * 0.1) + ')');
        rg.addColorStop(1, 'rgba(126,108,66,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
      // 강
      if (B.terr.river) {
        const r = B.terr.river;
        g.strokeStyle = 'rgba(58,96,116,.85)'; g.lineWidth = r.w; g.lineCap = 'round';
        g.beginPath(); g.moveTo(r.x1, r.y1); g.lineTo(r.x2, r.y2); g.stroke();
        g.strokeStyle = 'rgba(122,168,186,.45)'; g.lineWidth = r.w * 0.6;
        g.beginPath(); g.moveTo(r.x1, r.y1); g.lineTo(r.x2, r.y2); g.stroke();
        g.strokeStyle = 'rgba(210,235,240,.18)'; g.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
          g.beginPath();
          const ox = (r.x2 - r.x1) * (i / 4), oy = (r.y2 - r.y1) * (i / 4);
          g.moveTo(r.x1 + ox - (r.x2 - r.x1) * 0.03, r.y1 + oy - (r.y2 - r.y1) * 0.03);
          g.lineTo(r.x1 + ox + (r.x2 - r.x1) * 0.05, r.y1 + oy + (r.y2 - r.y1) * 0.05);
          g.stroke();
        }
      }
      // 언덕
      B.terr.hills.forEach(h => {
        const rg = g.createRadialGradient(h.x, h.y - h.ry * 0.3, 0, h.x, h.y, h.rx);
        rg.addColorStop(0, 'rgba(140,138,86,.55)');
        rg.addColorStop(0.7, 'rgba(96,104,58,.4)');
        rg.addColorStop(1, 'rgba(80,90,50,0)');
        g.fillStyle = rg;
        g.beginPath(); g.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, 7); g.fill();
        g.strokeStyle = 'rgba(60,66,38,.35)'; g.lineWidth = 2;
        g.beginPath(); g.ellipse(h.x, h.y, h.rx * 0.7, h.ry * 0.66, 0, 0, 7); g.stroke();
      });
      // 숲
      B.terr.forests.forEach(f => {
        for (let i = 0; i < 14; i++) {
          const a = rng() * 7, rr = rng() * f.r;
          const x = f.x + Math.cos(a) * rr, y = f.y + Math.sin(a) * rr * 0.7;
          g.fillStyle = 'rgba(28,52,30,.55)';
          g.beginPath(); g.arc(x, y + 3, 5 + rng() * 4, 0, 7); g.fill();
          g.fillStyle = 'rgba(56,86,48,.85)';
          g.beginPath(); g.arc(x, y, 4 + rng() * 4, 0, 7); g.fill();
        }
      });
      // 외곽 비네트
      const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.95);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,12,8,.5)');
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }

    function drawCamp(g, x, y, side, tt) {
      const col = SIDE_COLOR[side];
      // 울타리
      g.save();
      g.translate(x, y);
      g.fillStyle = 'rgba(30,26,20,.42)';
      g.beginPath(); g.ellipse(0, 0, 62, 34, 0, 0, 7); g.fill();
      g.strokeStyle = col.main; g.lineWidth = 1.6; g.globalAlpha = 0.55; g.setLineDash([6, 6]);
      g.beginPath(); g.ellipse(0, 0, 58, 31, 0, 0, 7); g.stroke();
      g.setLineDash([]); g.globalAlpha = 1;
      // 천막
      g.fillStyle = '#d9cbb0';
      g.beginPath(); g.moveTo(-24, 8); g.lineTo(0, -18); g.lineTo(24, 8); g.closePath(); g.fill();
      g.fillStyle = col.main;
      g.beginPath(); g.moveTo(-24, 8); g.lineTo(0, -18); g.lineTo(0, 8); g.closePath(); g.fill();
      // 깃발
      const wave = Math.sin(tt * 2) * 3;
      g.strokeStyle = '#e8dcc0'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(40, 8); g.lineTo(40, -40); g.stroke();
      g.fillStyle = col.main;
      g.beginPath(); g.moveTo(40, -40); g.lineTo(40 + 26, -34 + wave); g.lineTo(40, -24); g.closePath(); g.fill();
      g.restore();
    }

    function drawUnit(g, u, tt) {
      if (u.dead) return;
      const col = SIDE_COLOR[u.side];
      const r = u.radius;
      const yy = u.y;
      // 그림자
      g.fillStyle = 'rgba(0,0,0,.28)';
      g.beginPath(); g.ellipse(u.x, yy + r * 0.55, r * 0.95, r * 0.4, 0, 0, 7); g.fill();

      // 이동 잔상
      if (u.moving && u.type === 'cav' && Math.random() < 0.25) {
        B.particles.push({ x: u.x + rnd(-6, 6), y: yy + r, vx: 0, vy: 6, life: 0.5, max: 0.5, color: 'rgba(190,175,140,.5)', r: 2 });
      }

      // 부대 블록
      const grad = g.createLinearGradient(u.x - r, yy - r, u.x + r, yy + r);
      grad.addColorStop(0, u.rout ? '#6d5a4e' : col.main);
      grad.addColorStop(1, u.rout ? '#463a32' : col.dark);
      g.fillStyle = grad;
      g.strokeStyle = u === B.selected ? '#ffe9a8' : 'rgba(0,0,0,.5)';
      g.lineWidth = u === B.selected ? 3 : 1.5;
      roundRect(g, u.x - r, yy - r * 0.8, r * 2, r * 1.6, 4);
      g.fill(); g.stroke();

      // 병종 문양
      g.fillStyle = 'rgba(255,255,255,.92)';
      g.font = `700 ${Math.max(9, r * 0.9)}px "TKC Serif", serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(TYPE_INFO[u.type].glyph, u.x, yy - r * 0.18);

      // 병력 수
      g.font = `600 ${Math.max(8, r * 0.62)}px system-ui, sans-serif`;
      g.fillStyle = 'rgba(255,255,255,.92)';
      g.fillText(Math.round(u.n), u.x, yy + r * 0.42);

      // 사기 바
      const bw = r * 1.7;
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fillRect(u.x - bw / 2, yy - r * 0.8 - 6, bw, 3.2);
      const mcol = u.morale > 60 ? '#6fd18a' : u.morale > 30 ? '#e8c25c' : '#e0604f';
      g.fillStyle = mcol;
      g.fillRect(u.x - bw / 2, yy - r * 0.8 - 6, bw * (u.morale / 100), 3.2);

      // 장수 이름
      if (u.offName) {
        g.font = '600 10px system-ui, sans-serif';
        g.fillStyle = 'rgba(245,238,220,.9)';
        g.textAlign = 'center';
        g.fillText(u.offName, u.x, yy + r * 1.05 + 8);
      }

      // 지휘 표식
      if (u === B.selected) {
        g.strokeStyle = 'rgba(255,233,168,.6)'; g.lineWidth = 1.5;
        g.beginPath(); g.ellipse(u.x, yy, r * 1.7, r * 1.35, 0, 0, 7); g.stroke();
      }
      // 측면 표식
      if (u.flankTarget) {
        const tg = unitById(u.flankTarget);
        if (tg && alive(tg)) {
          g.strokeStyle = 'rgba(255,217,137,.35)';
          g.setLineDash([5, 5]);
          g.beginPath(); g.moveTo(u.x, u.y); g.quadraticCurveTo((u.x + tg.x) / 2 + 40, (u.y + tg.y) / 2, tg.x, tg.y); g.stroke();
          g.setLineDash([]);
        }
      }
      // 화계 불길
      if (u.mods && u.side === 'enemy' && B.fireZones.some(z => Math.hypot(u.x - z.x, u.y - z.y) < z.r)) {
        g.fillStyle = 'rgba(255,120,40,.25)';
        g.beginPath(); g.arc(u.x, yy, r * 1.5, 0, 7); g.fill();
      }
    }

    function roundRect(g, x, y, w, h, r) {
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
    }

    function render() {
      const g = B.ctx;
      const cw = B.canvas.width, ch = B.canvas.height;
      // letterbox background
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cw, ch);
      g.scale(B.dpr, B.dpr);
      g.translate(B.offX / B.dpr, B.offY / B.dpr);
      g.scale(B.scale / B.dpr, B.scale / B.dpr);
      g.drawImage(terrainCanvas, 0, 0);

      const tt = B.time;
      // 진영 표시
      drawCamp(g, 500, 100, 'enemy', tt);
      drawCamp(g, 500, H - 88, 'player', tt);

      // 부대 정렬: y 순 (뒤->앞)
      const sorted = [...B.units].sort((a, b) => a.y - b.y);
      // 사거리 원 (선택 궁병)
      if (B.selected && B.selected.type === 'arch') {
        g.strokeStyle = 'rgba(160,200,255,.15)'; g.setLineDash([4, 8]);
        g.beginPath(); g.arc(B.selected.x, B.selected.y, TYPE_INFO.arch.range, 0, 7); g.stroke(); g.setLineDash([]);
      }
      // 화계 지역
      B.fireZones.forEach(z => {
        const a = Math.min(1, z.life / 2);
        const rg = g.createRadialGradient(z.x, z.y, 0, z.x, z.y, z.r);
        rg.addColorStop(0, 'rgba(255,150,50,' + 0.32 * a + ')');
        rg.addColorStop(0.6, 'rgba(220,80,20,' + 0.2 * a + ')');
        rg.addColorStop(1, 'rgba(180,50,10,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(z.x, z.y, z.r, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,200,120,' + 0.7 * a + ')';
        for (let i = 0; i < 4; i++) {
          const fx = z.x + Math.sin((tt * 3 + i * 1.7)) * z.r * 0.55;
          const fy = z.y + Math.cos((tt * 2.4 + i * 2.1)) * z.r * 0.4;
          g.beginPath(); g.arc(fx, fy, 3 + (i % 2), 0, 7); g.fill();
        }
      });

      sorted.forEach(u => drawUnit(g, u, tt));

      // 투사체
      B.projectiles.forEach(p => {
        const k = Math.min(1, p.t / p.dur);
        if (p.type === 'arrow') {
          const x = p.x + (p.tx - p.x) * k, y = p.y + (p.ty - p.y) * k - Math.sin(k * Math.PI) * 14;
          g.strokeStyle = 'rgba(240,230,200,.8)'; g.lineWidth = 1.4;
          g.beginPath(); g.moveTo(x - 6, y + 3); g.lineTo(x, y); g.stroke();
        } else if (p.type === 'fire') {
          const x = p.x + (p.tx - p.x) * k, y = p.y + (p.ty - p.y) * k - Math.sin(k * Math.PI) * 40;
          g.fillStyle = 'rgba(255,140,50,.85)';
          g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
        }
      });

      // 파티클
      B.particles.forEach(p => {
        g.globalAlpha = Math.max(0, p.life / p.max) * 0.8;
        g.fillStyle = p.color;
        g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill();
      });
      g.globalAlpha = 1;

      // 플로터
      B.floaters.forEach(f => {
        g.globalAlpha = Math.min(1, f.life / 0.5);
        g.font = '700 12px system-ui, sans-serif';
        g.textAlign = 'center';
        g.fillStyle = f.color;
        g.fillText(f.text, f.x, f.y);
        g.globalAlpha = 1;
      });

      // 상단 정보: 남은 병력
      const pT = B.units.filter(u => u.side === 'player' && alive(u)).reduce((s, u) => s + u.n, 0);
      const eT = B.units.filter(u => u.side === 'enemy' && alive(u)).reduce((s, u) => s + u.n, 0);
      drawBars(g, pT, eT);
      g.restore();
    }

    function drawBars(g, pT, eT) {
      g.save();
      g.fillStyle = 'rgba(8,10,12,.55)';
      g.fillRect(0, 0, W, 34);
      g.font = '600 13px system-ui, sans-serif';
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = '#9cc2ff';
      g.fillText('我 ' + Math.round(pT), 16, 17);
      g.fillStyle = '#ffb0a0';
      g.textAlign = 'right';
      g.fillText(Math.round(eT) + ' 敵', W - 16, 17);
      // 중앙 게이지
      const tot = Math.max(1, pT + eT);
      const w = 260;
      g.fillStyle = '#b23f34'; g.fillRect(W / 2 - w / 2, 12, w, 10);
      g.fillStyle = '#3f7fd6'; g.fillRect(W / 2 - w / 2, 12, w * (pT / tot), 10);
      g.strokeStyle = 'rgba(217,180,107,.5)'; g.lineWidth = 1;
      g.strokeRect(W / 2 - w / 2, 12, w, 10);
      g.restore();
    }

    /* --- 루프 --- */
    let raf = null, last = 0;
    function loop(ts) {
      raf = requestAnimationFrame(loop);
      if (!last) last = ts;
      let dt = (ts - last) / 1000;
      last = ts;
      dt = Math.min(0.05, dt);
      if (B.running && !B.paused && !B.ended) {
        dtSafe = dt;
        const sub = Math.min(3, Math.ceil(B.speed));
        for (let i = 0; i < sub; i++) step(dt * B.speed / sub);
      }
      render();
    }

    /* --- 입력 --- */
    B.pointer = { x: 0, y: 0, active: false };
    B.hitTest = function (clientX, clientY) {
      const p = toField(clientX, clientY);
      let hit = null;
      B.units.forEach(u => {
        if (!alive(u)) return;
        if (Math.hypot(u.x - p.x, u.y - p.y) < u.radius + 12) hit = u;
      });
      return { field: p, unit: hit };
    };

    B.clickAt = function (clientX, clientY) {
      if (B.ended) return null;
      const { field, unit } = B.hitTest(clientX, clientY);
      if (unit && unit.side === 'player') {
        B.selected = unit;
        B.targeting = null;
        return { action: 'select', unit };
      }
      if (unit && unit.side === 'enemy') {
        if (B.selected && alive(B.selected)) {
          B.selected.targetId = unit.id; B.selected.orderPos = null; B.selected.state = 'move'; B.selected.flankTarget = null;
          B.targeting = { unitId: unit.id };
          return { action: 'attack', unit: B.selected, target: unit };
        }
        B.targeting = { unitId: unit.id };
        return { action: 'target', target: unit };
      }
      if (B.selected && alive(B.selected)) {
        B.selected.orderPos = { x: clamp(field.x, 20, W - 20), y: clamp(field.y, 20, H - 20) };
        B.selected.targetId = null; B.selected.state = 'move'; B.selected.flankTarget = null;
        addParticles(field.x, field.y, 5, 'rgba(255,233,168,.6)', 0.5, 0.5);
        return { action: 'move', x: field.x, y: field.y };
      }
      return { action: 'none' };
    };

    B.command = function (name) {
      if (B.ended) return false;
      switch (name) {
        case 'charge': return cmdCharge();
        case 'retreat': return cmdRetreat();
        case 'rally': return cmdRally();
        case 'fire': return cmdFire();
        case 'inspire': return cmdInspire();
        case 'duel': return cmdDuel();
        case 'flank': return cmdFlank();
      }
      return false;
    };

    B.snapshot = function () {
      const pAlive = B.units.filter(u => u.side === 'player' && alive(u));
      const eAlive = B.units.filter(u => u.side === 'enemy' && alive(u));
      return {
        time: B.time,
        playerTroops: pAlive.reduce((s, u) => s + u.n, 0),
        enemyTroops: eAlive.reduce((s, u) => s + u.n, 0),
        log: B.log.slice(-5),
        units: B.units.filter(u => !u.dead).map(u => ({
          id: u.id, side: u.side, type: u.type, n: Math.round(u.n), morale: Math.round(u.morale),
          state: u.state, offName: u.offName, selected: u === B.selected, rout: u.rout
        })),
        cds: { ...B.cd },
        fireCharges: B.fireCharges,
        selected: B.selected ? B.selected.id : null,
        ended: B.ended, result: B.result,
        campHold: B.campHold.player
      };
    };

    B.start = function () {
      B.running = true;
      B.paused = false;
      loop(performance.now());
    };
    B.togglePause = function (v) {
      B.pauseRequested = (v === undefined) ? !B.pauseRequested : v;
      B.paused = B.pauseRequested;
      return B.paused;
    };
    B.setSpeed = function (s) { B.speed = s; };
    B.stop = function () { B.running = false; if (raf) cancelAnimationFrame(raf); raf = null; };

    return B;
  }

  TKC.Battle = { createBattle, W, H, TYPE_INFO };
})(window.TKC);
