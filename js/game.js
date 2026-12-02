/* ============================================================
   game.js — 원정(캠페인) 엔진
   ============================================================ */
window.TKC = window.TKC || {};
(function (TKC) {
  'use strict';
  const D = TKC.DATA;
  const t = (k, p) => TKC.I18N.t(k, p);
  const pick = (o) => TKC.I18N.pick(o);

  const SAVE_PREFIX = 'tkc_v1_';
  const SQUAD_TYPES = ['inf', 'cav', 'arch', 'strat'];

  let G = null;

  /* ---------------- 유틸 ---------------- */
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function irnd(a, b) { return Math.floor(rnd(a, b + 1)); }
  function pickOne(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function officer(id) { return D.OFFICERS[id]; }
  function offName(id) { const o = officer(id); return pick({ ko: o.ko, en: o.en }); }
  function city(id) { return G.cities[id]; }
  function cityDef(id) { return D.CITIES.find(c => c.id === id); }
  function cityName(id) { return pick(cityDef(id)); }
  function facName(id) { return pick({ ko: D.FACTIONS[id].fullKo, en: D.FACTIONS[id].fullEn }); }
  function facShort(id) { return pick({ ko: D.FACTIONS[id].ko, en: D.FACTIONS[id].en }); }
  function rankDef(i) { return D.RANKS[clamp(i, 0, D.RANKS.length - 1)]; }
  function rankName(i) { return pick(rankDef(i)); }
  function dateStr() { return G.y === 1 ? t('dateLabel1', { m: G.m }) : t('dateLabel', { y: G.y, m: G.m }); }

  function squadTotal(sq) { return sq ? (sq.n || 0) : 0; }
  function armyTotal() { return SQUAD_TYPES.reduce((s, k) => s + G.player.squads[k].n, 0); }
  function troopCap() { return rankDef(G.player.rank).troops; }
  function officerCap() { return rankDef(G.player.rank).officers; }
  function salaryOf(id) {
    const o = officer(id);
    return Math.max(20, Math.round((o.war + o.lead + o.int + o.pol) / 40) * 5);
  }
  function salaryTotal() { return G.player.officers.reduce((s, id) => s + salaryOf(id), 0); }
  function factionOf(id) { return G.cities[id].owner; }
  function isAdj(a, b) { return cityDef(a).adj.indexOf(b) >= 0; }
  function myFac() { return G.player.fac; }
  function enemyCitiesAdjacent(cityId, fac) {
    return cityDef(cityId).adj.filter(id => G.cities[id].owner !== fac);
  }
  function citiesOf(fac) { return Object.keys(G.cities).filter(id => G.cities[id].owner === fac); }
  function ownerCitiesCount(fac) { return citiesOf(fac).length; }

  function addLog(key, params, kind) {
    G.log.unshift({ k: key, p: params || {}, kind: kind || 'info', turn: G.turn });
    if (G.log.length > 60) G.log.pop();
  }

  /* ---------------- 초기 상태 ---------------- */
  function newGame(opts) {
    // opts: {fac, heroId|null, name, nameEn, portrait, stats:{war,lead,int,pol}, trait}
    const fac = opts.fac;
    G = {
      v: 1,
      y: 1, m: 1, turn: 1,
      lang: TKC.I18N.getLang(),
      sound: true,
      player: {
        name: opts.name || '무명',
        nameEn: opts.nameEn || opts.name || 'Nameless',
        portrait: opts.portrait || 'novice-a',
        fac: fac,
        heroId: opts.heroId || null,
        rank: 0,
        merit: 0,
        fame: 6,
        influence: 2,
        trust: 55,
        gold: 260,
        food: 120,
        trait: opts.trait || 'none',
        stats: opts.stats || { war: 62, lead: 66, int: 58, pol: 50 },
        station: D.FACTIONS[fac].capital,
        squads: {
          inf:  { n: 1200, prof: 30 },
          cav:  { n: 500,  prof: 30 },
          arch: { n: 700,  prof: 30 },
          strat:{ n: 200,  prof: 30 }
        },
        assignments: { inf: null, cav: null, arch: null, strat: null },
        officers: [],
        blocFavor: { war: 40, peace: 40, loyal: 45 },
        ap: 3,
        rebel: false,
        lordMode: false
      },
      cities: {},
      facState: {},
      officerState: {},
      order: null,
      log: [],
      pool: [],
      poolTurn: 0,
      pendingEvent: null,
      flags: { pendingRank: -1, pendingPromotion: false, battleLocked: false, ending: null },
      stats: { battles: 0, wins: 0, captured: 0, duelsWon: 0, monthsPlayed: 0 },
      news: [],
      seed: Math.floor(Math.random() * 1e9)
    };

    D.CITIES.forEach(c => {
      G.cities[c.id] = { owner: c.owner, troops: c.troops, def: c.def, food: c.food, commerce: c.commerce };
    });
    Object.keys(D.FACTIONS).forEach(id => {
      G.facState[id] = { gold: 400, food: 300, aggression: id === 'lu' ? 0.8 : (id === 'wei' ? 0.6 : 0.45), alive: true };
    });

    // 부장 초기 상태
    Object.keys(D.OFFICERS).forEach(id => {
      const o = D.OFFICERS[id];
      const peak = Math.max(o.war, o.lead, o.int, o.pol);
      G.officerState[id] = {
        loyalty: o.fac === 'free' ? 40 : irnd(60, 85),
        morale: 70, fatigue: 0, injury: 0, exp: 0, lv: 0,
        potential: clamp(peak + irnd(3, 14), peak, 99),
        fac: o.fac, dead: false
      };
      if (o.fac !== 'free' && !o.lord) G.officerState[id].loyalty = irnd(62, 88);
    });

    // 선택한 장수가 기존 장수라면 그 인물의 능력치 사용
    if (opts.heroId && D.OFFICERS[opts.heroId]) {
      const h = D.OFFICERS[opts.heroId];
      G.player.stats = { war: h.war, lead: h.lead, int: h.int, pol: h.pol };
      G.player.trait = h.trait;
      G.player.portrait = h.portrait || opts.portrait;
      G.player.merit = 40;
      G.player.fame = 12;
      G.player.influence = 4;
      G.player.trust = 60;
      G.officerState[opts.heroId].fac = fac;
    }

    // 부대 시작 병력은 계급 상한에 맞춤
    normalizeSquads();

    // 첫 부장: 소속 세력의 장수 한 명이 배속
    const matePool = Object.keys(D.OFFICERS).filter(id => {
      const o = D.OFFICERS[id];
      return o.fac === fac && !o.lord && id !== opts.heroId;
    });
    if (matePool.length) {
      const mate = pickOne(matePool);
      addOfficer(mate, true);
      G.player.assignments.inf = mate;
    }

    refreshPool(true);
    makeOrder();
    addLog('logStart', { fac: facName(fac) }, 'story');
    G.news.push({ k: 'logStart', p: { fac: facName(fac) }, turn: 1 });
    saveGame('auto');
    return G;
  }

  function normalizeSquads() {
    const cap = troopCap();
    let total = armyTotal();
    if (total > cap) {
      const ratio = cap / total;
      SQUAD_TYPES.forEach(k => { G.player.squads[k].n = Math.floor(G.player.squads[k].n * ratio); });
    }
  }

  /* ---------------- 부장 관리 ---------------- */
  function hasOfficer(id) { return G.player.officers.indexOf(id) >= 0; }
  function addOfficer(id, silent) {
    if (hasOfficer(id)) return false;
    if (G.player.officers.length >= officerCap()) return false;
    G.player.officers.push(id);
    G.officerState[id].fac = myFac();
    G.officerState[id].loyalty = Math.max(G.officerState[id].loyalty, 55);
    if (!silent) addLog('logRecruit', { name: offName(id) }, 'good');
    return true;
  }
  function removeOfficer(id) {
    const i = G.player.officers.indexOf(id);
    if (i >= 0) G.player.officers.splice(i, 1);
    SQUAD_TYPES.forEach(k => { if (G.player.assignments[k] === id) G.player.assignments[k] = null; });
  }
  function assignOfficer(squad, id) {
    if (id && !hasOfficer(id)) return false;
    SQUAD_TYPES.forEach(k => { if (G.player.assignments[k] === id) G.player.assignments[k] = null; });
    G.player.assignments[squad] = id || null;
    return true;
  }
  function officerName(id) {
    if (!id) return t('unassigned');
    return offName(id);
  }

  /* ---------------- 인재 풀 ---------------- */
  function refreshPool(initial) {
    const free = Object.keys(D.OFFICERS).filter(id => {
      const o = D.OFFICERS[id];
      if (o.lord) return false;
      if (hasOfficer(id)) return false;
      if (G.officerState[id].fac !== 'free') return false;
      return true;
    });
    // 셔플 후 6명
    for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
    G.pool = free.slice(0, 6);
    G.poolTurn = G.turn;
    if (initial) return;
  }

  function scoutSearch() {
    if (G.player.gold < 40) return { ok: false, msg: t('needGold') };
    G.player.gold -= 40;
    refreshPool();
    return { ok: true, pool: G.pool };
  }

  function candidateError(id) {
    if (hasOfficer(id)) return t('alreadyInRoster');
    if (G.officerState[id].fac !== 'free') return t('factionOfficer');
    if (G.player.officers.length >= officerCap()) return t('fullRoster');
    return null;
  }

  function recruitCost(id) {
    const o = officer(id);
    return 60 + Math.round((o.war + o.lead + o.int + o.pol) / 4);
  }

  function displayStats(id) {
    const o = officer(id);
    const intel = G.player.stats.int;
    const trueS = { war: o.war, lead: o.lead, int: o.int, pol: o.pol };
    if (intel >= 85) return { known: true, s: trueS };
    const fuzz = intel >= 60 ? 5 : 12;
    const s = {};
    Object.keys(trueS).forEach(k => {
      s[k] = [clamp(trueS[k] - fuzz, 1, 99), clamp(trueS[k] + fuzz, 1, 99)];
    });
    return { known: false, s };
  }

  function recruit(id) {
    const err = candidateError(id);
    if (err) return { ok: false, msg: err };
    const cost = recruitCost(id);
    if (G.player.gold < cost) return { ok: false, msg: t('needGold') };
    const o = officer(id);
    const chance = clamp(0.32 + G.player.stats.pol / 240 + G.player.fame / 500 + (G.player.stats.int - 60) / 300, 0.2, 0.9);
    G.player.gold -= Math.round(cost * 0.5);
    if (Math.random() < chance) {
      G.player.gold -= Math.round(cost * 0.5);
      addOfficer(id);
      const i = G.pool.indexOf(id); if (i >= 0) G.pool.splice(i, 1);
      return { ok: true, msg: t('recruited') + ' — ' + offName(id), officer: id };
    }
    G.player.fame = clamp(G.player.fame - 1, 0, 100);
    return { ok: false, msg: t('recruitFail'), chance };
  }

  /* ---------------- 훈련 ---------------- */
  function trainingCost(weeks) {
    return weeks.reduce((s, w) => s + (D.TRAININGS.find(x => x.id === w) || { gold: 0 }).gold, 0);
  }

  function runTraining(weeks) {
    if (G.player.ap < 1) return { ok: false, msg: t('noAp') };
    const cost = trainingCost(weeks);
    if (G.player.gold < cost) return { ok: false, msg: t('needGold') };
    G.player.gold -= cost;
    G.player.ap -= 1;
    const logLines = { ko: [], en: [] };
    const gains = { inf: 0, cav: 0, arch: 0, strat: 0 };
    let injured = [];
    let fatigueAdd = 0, moraleAdd = 0;

    weeks.forEach((wid, idx) => {
      const tr = D.TRAININGS.find(x => x.id === wid);
      if (!tr) return;
      SQUAD_TYPES.forEach(k => {
        const bonus = tr.prof[k] || 0;
        const eff = bonus * (1 + (G.player.trait === 'logistic' ? 0.15 : 0)) * rnd(0.85, 1.15);
        if (eff) {
          const before = G.player.squads[k].prof;
          G.player.squads[k].prof = clamp(before + eff, 0, 100);
          gains[k] += G.player.squads[k].prof - before;
        }
      });
      fatigueAdd += tr.fatigue;
      moraleAdd += tr.morale;
      // 부상 위험
      const fatigueNow = avgFatigue() + fatigueAdd;
      const risk = clamp((fatigueNow - 55) / 240, 0, 0.3);
      G.player.officers.forEach(id => {
        if (G.officerState[id].injury > 0) return;
        if (Math.random() < risk) {
          G.officerState[id].injury = irnd(1, 2);
          injured.push(id);
          addLog('logInjury', { name: offName(id) }, 'bad');
        }
      });
    });

    // 부대/부장 피로도
    G.player.squads && (G.playerFatigue = clamp((G.playerFatigue || 20) + fatigueAdd, 0, 100));
    G.player.officers.forEach(id => {
      G.officerState[id].fatigue = clamp(G.officerState[id].fatigue + fatigueAdd * 0.8, 0, 100);
      G.officerState[id].morale = clamp(G.officerState[id].morale + moraleAdd, 0, 100);
    });
    G.player.morale = clamp((G.player.morale === undefined ? 70 : G.player.morale) + moraleAdd, 0, 100);
    G.player.merit += 4;

    const lines = [];
    SQUAD_TYPES.forEach(k => {
      if (gains[k] > 0.4) lines.push({ k: 'sqGain', squad: k, v: gains[k] });
    });
    saveGame('auto');
    return { ok: true, gains, injured, fatigueAdd, cost, lines };
  }

  function avgFatigue() {
    const ids = G.player.officers;
    if (!ids.length) return 20;
    return ids.reduce((s, id) => s + G.officerState[id].fatigue, 0) / ids.length;
  }

  /* ---------------- 보급/휴양 ---------------- */
  function supplyTroops() {
    if (G.player.ap < 1) return { ok: false, msg: t('noAp') };
    const cap = troopCap();
    const missing = cap - armyTotal();
    if (missing <= 0) return { ok: false, msg: t('troopCap') + ' ' + cap };
    const cityObj = G.cities[G.player.station];
    const maxByFood = Math.floor(cityObj.food * 6);
    const affordable = Math.floor(G.player.gold / 0.7);
    const add = Math.min(missing, maxByFood, affordable, 2400);
    if (add < 100) return { ok: false, msg: G.player.gold < 70 ? t('needGold') : t('needFood') };
    G.player.gold -= Math.round(add * 0.7);
    cityObj.food = Math.max(0, cityObj.food - Math.ceil(add / 6));
    const dist = { inf: 0.44, cav: 0.2, arch: 0.31, strat: 0.05 };
    SQUAD_TYPES.forEach(k => { G.player.squads[k].n += Math.floor(add * dist[k]); });
    G.player.ap -= 1;
    return { ok: true, add };
  }

  function restTroops() {
    if (G.player.ap < 1) return { ok: false, msg: t('noAp') };
    G.player.ap -= 1;
    G.playerFatigue = clamp((G.playerFatigue || 20) - 35, 0, 100);
    G.player.morale = clamp((G.player.morale || 70) + 10, 0, 100);
    G.player.officers.forEach(id => {
      G.officerState[id].fatigue = clamp(G.officerState[id].fatigue - 30, 0, 100);
      G.officerState[id].morale = clamp(G.officerState[id].morale + 8, 0, 100);
      if (G.officerState[id].injury > 0) G.officerState[id].injury--;
    });
    G.player.gold += 0;
    return { ok: true };
  }

  /* ---------------- 조정 ---------------- */
  function banquet(bloc) {
    if (G.player.ap < 1) return { ok: false, msg: t('noAp') };
    if (G.player.gold < 80) return { ok: false, msg: t('needGold') };
    G.player.gold -= 80;
    G.player.ap -= 1;
    const f = G.player.blocFavor;
    const gain = irnd(9, 15) + Math.floor(G.player.stats.pol / 30);
    f[bloc] = clamp(f[bloc] + gain, 0, 100);
    G.player.trust = clamp(G.player.trust + 2, 0, 100);
    return { ok: true, gain, bloc };
  }

  function petition(bloc) {
    if (G.player.ap < 1) return { ok: false, msg: t('noAp') };
    if (G.player.blocFavor[bloc] < 50) return { ok: false, msg: t('needInfluence') };
    G.player.ap -= 1;
    G.player.blocFavor[bloc] = clamp(G.player.blocFavor[bloc] - 6, 0, 100);
    const gain = 6 + Math.floor(G.player.stats.pol / 25);
    G.player.influence = clamp(G.player.influence + gain, 0, 100);
    if (G.player.trust < 30) G.player.trust = clamp(G.player.trust + 1, 0, 100);
    return { ok: true, gain, bloc };
  }

  function reportDeeds() {
    if (G.player.ap < 1) return { ok: false, msg: t('noAp') };
    if (G.player.merit < 40) return { ok: false, msg: t('merit') + ' 40' };
    G.player.ap -= 1;
    G.player.merit -= 40;
    const gain = 18 + Math.floor(G.player.stats.pol / 20);
    G.player.influence = clamp(G.player.influence + gain, 0, 100);
    G.player.trust = clamp(G.player.trust + 3, 0, 100);
    return { ok: true, gain };
  }

  function canRebel() {
    return G.player.influence >= 65 && armyTotal() >= 6000;
  }
  function canSeonyang() {
    return G.player.influence >= 85 && G.player.trust <= 25 && !G.player.lordMode;
  }

  function startRebellion() {
    G.player.rebel = true;
    G.flags.rebelPending = true;
    G.player.ap = 0;
    return { ok: true };
  }

  function completeRebellion(win) {
    G.flags.rebelPending = false;
    if (!win) return { ok: false };
    const fac = myFac();
    const newId = 'reb';
    D.FACTIONS[newId] = { ...D.FACTIONS[fac], id: newId, ko: '내 군', en:'My Army', fullKo: G.player.name + '군', fullEn: G.player.nameEn + "'s Army", color: '#e0523f', lord: null, capital: G.player.station };
    G.facState[newId] = { gold: G.facState[fac].gold, food: 200, aggression: 0.7, alive: true };
    G.player.fac = newId;
    // 본거지 장악
    G.cities[G.player.station].owner = newId;
    G.player.influence = 60;
    G.player.trust = 100;
    G.player.rank = Math.min(G.player.rank + 1, D.RANKS.length - 1);
    addLog('logRebel', {}, 'story');
    return { ok: true, fac: newId };
  }

  function completeSeonyang() {
    if (!canSeonyang()) return { ok: false };
    G.player.lordMode = true;
    G.player.trust = 100;
    G.player.influence = 100;
    addLog('logSeonyang', {}, 'story');
    return { ok: true };
  }

  /* ---------------- 주군 명령 ---------------- */
  function candidateTargets() {
    const fac = myFac();
    const station = G.player.station;
    const adj = cityDef(station).adj.filter(id => G.cities[id].owner !== fac);
    if (adj.length) return adj;
    // 인접 적이 없으면 세력의 국경 전체
    const border = [];
    citiesOf(fac).forEach(id => cityDef(id).adj.forEach(n => { if (G.cities[n].owner !== fac) border.push(n); }));
    return [...new Set(border)];
  }

  function makeOrder() {
    const fac = myFac();
    const targets = candidateTargets();
    const roll = Math.random();
    let order;
    if (targets.length && roll < 0.68) {
      const sortedT = [...targets].sort((a, b) => G.cities[a].troops - G.cities[b].troops);
      const target = pickOne(sortedT.slice(0, Math.min(2, sortedT.length)));
      order = {
        type: 'attack', city: target, accepted: null, deadline: 2,
        merit: 30 + Math.round(G.cities[target].troops / 700), gold: 60 + irnd(0, 40),
        titleKey: 'orderAttack', desc: t('orderAttack', { city: cityName(target) })
      };
    } else if (roll < 0.86) {
      order = {
        type: 'supply', city: G.player.station, accepted: null, deadline: 2,
        merit: 20, gold: 45, titleKey: 'orderSupply', desc: t('orderSupply', { city: cityName(G.player.station) })
      };
    } else {
      order = {
        type: 'patrol', city: G.player.station, accepted: null, deadline: 2,
        merit: 18, gold: 35, titleKey: 'orderPatrol', desc: t('orderPatrol', { city: cityName(G.player.station) })
      };
    }
    G.order = order;
    addLog('logOrderNew', { order: order.desc }, 'order');
    return order;
  }

  function actOnOrder(how) {
    if (!G.order || G.order.accepted !== null) return { ok: false };
    const o = G.order;
    if (how === 'accept') {
      o.accepted = 'accept';
      G.player.trust = clamp(G.player.trust + 3, 0, 100);
      return { ok: true, msg: t('orderAccepted') };
    }
    if (how === 'defy') {
      o.accepted = 'defy';
      const loyalTrait = G.player.trait === 'loyal';
      G.player.trust = clamp(G.player.trust - (loyalTrait ? 6 : 12), 0, 100);
      G.player.merit = Math.max(0, G.player.merit - 10);
      G.player.influence = clamp(G.player.influence + 2, 0, 100);
      return { ok: true, msg: t('orderDefied') };
    }
    if (how === 'suggest') {
      const chance = clamp(0.3 + G.player.influence / 160 + G.player.stats.pol / 300 + G.player.stats.int / 400, 0.2, 0.85);
      if (Math.random() < chance) {
        const alts = candidateTargets().filter(c => c !== o.city);
        if (alts.length) o.city = pickOne(alts);
        o.desc = t(o.titleKey, { city: cityName(o.city) });
        o.accepted = 'accept';
        G.player.influence = clamp(G.player.influence + 3, 0, 100);
        return { ok: true, msg: t('suggestResult'), order: o };
      }
      o.accepted = 'defy';
      G.player.trust = clamp(G.player.trust - 5, 0, 100);
      return { ok: true, msg: t('suggestFail'), order: o };
    }
    return { ok: false };
  }

  /* ---------------- 승진 ---------------- */
  function checkPromotion(silent) {
    const p = G.player;
    if (p.rank >= D.RANKS.length - 1) return false;
    const next = D.RANKS[p.rank + 1];
    if (p.merit >= next.merit) {
      p.rank += 1;
      p.influence = clamp(p.influence + next.influence, 0, 100);
      G.flags.pendingPromotion = true;
      G.flags.pendingRank = p.rank;
      addLog('logPromotion', { rank: rankName(p.rank) }, 'good');
      normalizeSquads();
      return true;
    }
    return false;
  }

  /* ---------------- 턴 종료 ---------------- */
  function endTurn() {
    const p = G.player;
    const report = { income: 0, salary: 0, unpaid: false, replenish: 0, events: [], world: [], order: null, rank: null };
    const fac = myFac();
    const cityObj = G.cities[p.station];

    // 1) 수입
    const favorSum = (p.blocFavor.war + p.blocFavor.peace + p.blocFavor.loyal) / 3;
    const stipend = 95 + p.rank * 60 + Math.round(p.influence * 2 + favorSum * 0.6);
    const salary = salaryTotal();
    report.income = stipend;
    report.salary = salary;
    p.gold += stipend;
    if (p.gold >= salary) {
      p.gold -= salary;
    } else {
      p.gold = 0;
      report.unpaid = true;
      p.officers.forEach(id => {
        G.officerState[id].loyalty = clamp(G.officerState[id].loyalty - 9, 0, 100);
        G.officerState[id].morale = clamp(G.officerState[id].morale - 8, 0, 100);
      });
      p.trust = clamp(p.trust - 2, 0, 100);
      addLog('logUnpaid', {}, 'bad');
    }

    // 2) 병력 보충 (아군 거점에 주둔 중일 때)
    if (G.cities[p.station].owner === fac) {
      G.cities[p.station].food = clamp(G.cities[p.station].food + 10, 0, 140);
      const cap = troopCap();
      const missing = cap - armyTotal();
      if (missing > 0) {
        const add = Math.min(missing, Math.round(cap * 0.07), Math.floor(cityObj.food * 4));
        if (add > 0) {
          const dist = { inf: 0.45, cav: 0.2, arch: 0.3, strat: 0.05 };
          SQUAD_TYPES.forEach(k => { p.squads[k].n += Math.floor(add * dist[k]); });
          cityObj.food = Math.max(0, cityObj.food - Math.ceil(add / 8));
          report.replenish = add;
        }
      }
    }

    // 3) 회복
    G.playerFatigue = clamp((G.playerFatigue || 20) - 22, 0, 100);
    p.officers.forEach(id => {
      const st = G.officerState[id];
      st.fatigue = clamp(st.fatigue - 18, 0, 100);
      st.morale = clamp(st.morale + 5, 0, 100);
      if (st.injury > 0) { st.injury -= 1; if (st.injury === 0) addLog('logInjuryHeal', { name: offName(id) }, 'good'); }
    });

    // 4) 명령 평가
    if (G.order && G.order.accepted === 'accept') {
      const done = evaluateOrder(G.order);
      if (done) {
        p.merit += G.order.merit;
        p.gold += G.order.gold;
        p.trust = clamp(p.trust + 5, 0, 100);
        p.influence = clamp(p.influence + 2, 0, 100);
        report.order = { status: 'complete', merit: G.order.merit, gold: G.order.gold };
        addLog('orderComplete', {}, 'good');
      } else {
        G.order.deadline -= 1;
        if (G.order.deadline <= 0) {
          p.trust = clamp(p.trust - 10, 0, 100);
          p.merit = Math.max(0, p.merit - 5);
          report.order = { status: 'failed' };
          addLog('orderFailed', {}, 'bad');
          G.order = null;
        }
      }
    } else if (G.order) {
      G.order.deadline -= 1;
      if (G.order.deadline <= 0) G.order = null;
    }

    // 5) AI 세력
    report.world = aiWorldTurn();

    // 6) 승진
    let promoted = false;
    while (checkPromotion()) promoted = true;
    if (promoted) report.rank = p.rank;

    // 7) 사건
    if (Math.random() < 0.62) {
      G.pendingEvent = pickOne(D.EVENTS);
      report.event = G.pendingEvent;
    } else {
      G.pendingEvent = null;
    }

    // 8) 새 명령
    if (p.lordMode) { G.order = null; }
    else {
      if (G.order && G.order.accepted === 'defy') G.order = null;
      if (!G.order) makeOrder();
    }

    // 9) 턴 진행
    p.ap = 3;
    G.turn += 1;
    G.m += 1;
    if (G.m > 12) { G.m = 1; G.y += 1; }
    G.stats.monthsPlayed = G.turn;
    G.flags.suppliedThisTurn = false;
    G.flags.battleThisTurn = false;
    if (G.order) {
      G.order.accepted = null;
      if (G.order.deadline === undefined) G.order.deadline = 2;
    }
    addLog('logTurn', { date: dateStr() });
    normalizeSquads();
    saveGame('auto');
    return report;
  }

  function evaluateOrder(o) {
    if (o.type === 'attack') return G.cities[o.city].owner === myFac();
    if (o.type === 'supply') return !!G.flags.suppliedThisTurn;
    if (o.type === 'patrol') return !!G.flags.battleThisTurn;
    return false;
  }

  /* ---------------- AI 세계 ---------------- */
  function aiWorldTurn() {
    const news = [];
    const factions = ['wei', 'shu', 'wu', 'lu', 'yuan'];
    factions.forEach(fid => {
      if (!G.facState[fid] || !G.facState[fid].alive) return;
      const owned = citiesOf(fid);
      if (!owned.length) { G.facState[fid].alive = false; return; }
      // 수입
      G.facState[fid].gold += owned.reduce((s, id) => s + Math.round(G.cities[id].commerce * 1.2), 0);
      // 보충
      owned.forEach(id => {
        const c = G.cities[id];
        if (c.troops < 22000) c.troops += Math.round(rnd(400, 1100));
        c.food = clamp(c.food + 4, 0, 120);
      });
      // 공격 판단
      const aggr = G.facState[fid].aggression;
      if (Math.random() > aggr) return;
      let best = null;
      owned.forEach(fromId => {
        cityDef(fromId).adj.forEach(toId => {
          if (G.cities[toId].owner === fid) return;
          const atk = G.cities[fromId].troops * rnd(0.92, 1.08);
          const def = G.cities[toId].troops * (1 + G.cities[toId].def * 0.055);
          const ratio = atk / Math.max(1, def);
          if (ratio > 1.25 + Math.random() * 0.2) {
            const score = ratio + (G.cities[toId].owner === 'han' ? 0.35 : 0);
            if (!best || score > best.score) best = { from: fromId, to: toId, score, ratio };
          }
        });
      });
      if (!best) return;
      const res = resolveAIBattle(fid, best.from, best.to);
      news.push(res);
    });
    // 플레이어 세력의 AI 군주도 움직임
    aiLordTurn(news);
    G.news = G.news.concat(news);
    if (G.news.length > 30) G.news = G.news.slice(-30);
    return news;
  }

  function resolveAIBattle(fid, fromId, toId) {
    const from = G.cities[fromId], to = G.cities[toId];
    const atkPower = from.troops * rnd(0.9, 1.15) * (1 + (G.officerState[D.FACTIONS[fid].lord] ? 0.1 : 0));
    const defPower = to.troops * (1 + to.def * 0.06) * rnd(0.9, 1.1);
    const attackerWins = atkPower > defPower;
    const prevOwner = to.owner;
    if (attackerWins) {
      const remain = Math.max(800, Math.round(from.troops * rnd(0.55, 0.78)));
      from.troops = Math.max(500, from.troops - Math.round(from.troops * rnd(0.3, 0.45)));
      to.owner = fid;
      to.troops = Math.round(remain * 0.85);
      to.def = clamp(to.def - 1, 3, 12);
      if (toId === G.player.station && prevOwner === myFac()) {
        // 플레이어 주둔지 함락
        G.player.station = citiesOf(myFac())[0] || toId;
        SQUAD_TYPES.forEach(k => { G.player.squads[k].n = Math.max(0, Math.floor(G.player.squads[k].n * 0.55)); });
        G.player.merit = Math.max(0, G.player.merit - 20);
        addLog('cityLost', {}, 'bad');
      }
      addLog('logAI', { fac: facShort(fid), city: cityName(toId) }, 'world');
      return { k: 'logAI', p: { fac: facShort(fid), city: cityName(toId) }, from: fromId, to: toId };
    } else {
      to.troops = Math.max(500, Math.round(to.troops * rnd(0.55, 0.75)));
      from.troops = Math.max(500, from.troops - Math.round(from.troops * rnd(0.35, 0.5)));
      return null;
    }
  }

  function aiLordTurn(news) {
    const fac = myFac();
    if (fac === 'reb' || G.player.lordMode) return; // 스스로 군주인 경우 생략
    const owned = citiesOf(fac);
    if (!owned.length) return;
    // 아군 병력 보충
    owned.forEach(id => {
      const c = G.cities[id];
      if (c.troops < 20000) c.troops += Math.round(rnd(300, 800));
    });
    // 가끔 아군 세력이 공격
    if (Math.random() < 0.45) {
      let best = null;
      owned.forEach(fromId => {
        cityDef(fromId).adj.forEach(toId => {
          if (G.cities[toId].owner === fac) return;
          const ratio = G.cities[fromId].troops / Math.max(1, G.cities[toId].troops * (1 + G.cities[toId].def * 0.05));
          if (ratio > 1.35 && (!best || ratio > best.ratio)) best = { from: fromId, to: toId, ratio };
        });
      });
      if (best) {
        const res = resolveAIBattle(fac, best.from, best.to);
        if (res) { addLog('logAlly', { city: cityName(best.to) }, 'good'); }
      }
    }
  }

  /* ---------------- 사건 적용 ---------------- */
  function applyEventChoice(ev, idx) {
    const ch = ev.choices[idx];
    if (!ch) return null;
    const fx = ch.fx || {};
    const p = G.player;
    const out = {};
    if (fx.gold) { p.gold = Math.max(0, p.gold + fx.gold); out.gold = fx.gold; }
    if (fx.merit) { p.merit = Math.max(0, p.merit + fx.merit); out.merit = fx.merit; }
    if (fx.fame) { p.fame = clamp(p.fame + fx.fame * (p.trait === 'noble' ? 1.15 : 1), 0, 100); out.fame = fx.fame; }
    if (fx.influence) p.influence = clamp(p.influence + fx.influence, 0, 100);
    if (fx.loyalty) p.trust = clamp(p.trust + fx.loyalty, 0, 100);
    if (fx.food) { p.food = Math.max(0, p.food + fx.food); G.cities[p.station].food = clamp(G.cities[p.station].food + fx.food, 0, 140); }
    if (fx.morale) p.morale = clamp((p.morale || 70) + fx.morale, 0, 100);
    if (fx.fatigue) G.playerFatigue = clamp((G.playerFatigue || 20) + fx.fatigue, 0, 100);
    if (fx.prof) SQUAD_TYPES.forEach(k => { p.squads[k].prof = clamp(p.squads[k].prof + fx.prof, 0, 100); });
    if (fx.troop) {
      const dist = { inf: 0.45, cav: 0.2, arch: 0.3, strat: 0.05 };
      SQUAD_TYPES.forEach(k => { p.squads[k].n += Math.floor(fx.troop * dist[k]); });
      normalizeSquads();
    }
    if (fx.officerLoyalty) p.officers.forEach(id => { G.officerState[id].loyalty = clamp(G.officerState[id].loyalty + fx.officerLoyalty, 0, 100); });
    if (fx.recruit) {
      const cands = Object.keys(D.OFFICERS).filter(id => D.OFFICERS[id].fac === 'free' && !hasOfficer(id) && G.officerState[id].fac === 'free');
      if (cands.length) { const id = pickOne(cands); addOfficer(id); out.recruit = id; }
    }
    if (fx.duel) {
      const chance = clamp(p.stats.war / 130 + (p.trait === 'duelist' ? 0.12 : 0), 0.3, 0.9);
      if (Math.random() < chance) {
        p.fame = clamp(p.fame + 6, 0, 100); p.merit += 20; G.stats.duelsWon++;
        out.duel = 'win';
      } else {
        p.fame = clamp(p.fame + 1, 0, 100);
        p.officers.forEach(id => { G.officerState[id].injury = Math.max(G.officerState[id].injury, 1); });
        out.duel = 'lose';
      }
    }
    G.pendingEvent = null;
    checkPromotion();
    saveGame('auto');
    return out;
  }

  /* ---------------- 전투 결과 반영 ---------------- */
  function battleSetup(targetCityId, tactics) {
    const target = G.cities[targetCityId];
    const defFac = target.owner;
    const fac = myFac();
    if (target.owner === fac) return { ok: false, msg: t('cannotAttack') };
    if (!isAdj(G.player.station, targetCityId)) return { ok: false, msg: t('notAdjacent') };

    const enemyTotal = Math.round(target.troops * 0.9);
    const defFactor = 1 + target.def * 0.05;
    // 수비 장수
    const defenders = Object.keys(D.OFFICERS).filter(id => {
      const o = D.OFFICERS[id];
      if (o.fac !== defFac || G.officerState[id].fac !== defFac || G.officerState[id].injury > 0) return false;
      if (o.lord && defFac !== 'han') return false;
      return true;
    }).slice(0, target.troops > 14000 ? 3 : 2);
    if (defFac !== 'han' && G.officerState[D.FACTIONS[defFac].lord] && target.troops > 10000) {
      defenders.unshift(D.FACTIONS[defFac].lord);
    }
    const split = { inf: 0.46, cav: 0.2, arch: 0.28, strat: 0.06 };
    const uniq = [...new Set(defenders)];
    const enemySquads = SQUAD_TYPES.map((k, i) => ({
      type: k,
      n: Math.round(enemyTotal * split[k]),
      off: i < uniq.length ? uniq[i] : (i === 0 && uniq.length ? uniq[0] : null),
      prof: clamp(32 + target.def * 2 + irnd(-6, 8), 20, 75)
    }));
    return {
      ok: true,
      target: targetCityId,
      defFac,
      terrain: targetCityId,
      playerSquads: SQUAD_TYPES.map(k => ({
        type: k, n: G.player.squads[k].n, prof: G.player.squads[k].prof,
        off: G.player.assignments[k]
      })),
      enemySquads,
      formation: tactics.formation,
      posture: tactics.posture,
      defense: target.def,
      commander: { name: G.player.name, nameEn: G.player.nameEn, portrait: G.player.portrait, stats: G.player.stats, trait: G.player.trait },
      lordMode: G.player.lordMode
    };
  }

  function resolveBattle(battleResult, setup) {
    const p = G.player;
    const target = setup.target;
    const cityObj = G.cities[target];
    const targetName = cityName(target);
    const out = { win: battleResult.win, merit: 0, fame: 0, gold: 0, captured: false, injured: [], promotion: null };

    // 병력 손실 반영
    const losses = battleResult.playerLoss || 0;
    let remain = Math.max(0, armyTotal() - losses);
    const totalBefore = Math.max(1, armyTotal());
    SQUAD_TYPES.forEach(k => {
      p.squads[k].n = Math.round(p.squads[k].n * (remain / totalBefore));
    });
    // 숙련도 소폭 상승
    SQUAD_TYPES.forEach(k => { p.squads[k].prof = clamp(p.squads[k].prof + rnd(0.4, 1.2), 0, 100); });

    // 부상
    p.officers.forEach(id => {
      const st = G.officerState[id];
      st.fatigue = clamp(st.fatigue + 18, 0, 100);
      st.morale = clamp(st.morale + (battleResult.win ? 6 : -8), 0, 100);
      st.exp += battleResult.win ? 22 : 10;
      if (Math.random() < (battleResult.win ? 0.08 : 0.18)) {
        st.injury = irnd(1, 3);
        out.injured.push(id);
        addLog('logInjury', { name: offName(id) }, 'bad');
      }
      if (st.exp >= 100) {
        st.exp -= 100; st.lv += 1;
        const o = D.OFFICERS[id];
        const keys = ['war', 'lead', 'int', 'pol'];
        const best = keys.sort((a, b) => o[b] - o[a])[0];
        if (o[best] < (st.potential || 99)) o[best] += 1;
      }
    });

    if (battleResult.win) {
      G.stats.battles++; G.stats.wins++;
      const captured = cityObj.owner !== myFac() && (battleResult.captured || battleResult.routEnemy);
      out.merit = Math.round(45 + (battleResult.enemyLoss || 0) / 260 + (captured ? 35 : 0));
      out.fame = Math.round(4 + (captured ? 5 : 2));
      out.gold = Math.round(60 + (battleResult.enemyLoss || 0) / 150);
      p.merit += out.merit;
      p.fame = clamp(p.fame + out.fame, 0, 100);
      p.gold += out.gold;
      p.trust = clamp(p.trust + 4, 0, 100);
      if (captured) {
        cityObj.owner = myFac();
        cityObj.troops = Math.max(1200, Math.round(armyTotal() * 0.55));
        cityObj.def = clamp(cityObj.def - 1, 3, 12);
        out.captured = true;
        G.stats.captured++;
        p.influence = clamp(p.influence + 4, 0, 100);
        addLog('logCityTaken', { city: targetName }, 'good');
        p.station = target;
      }
      addLog('logBattleWin', { city: targetName }, 'good');
      G.flags.battleThisTurn = true;
    } else {
      G.stats.battles++;
      out.merit = 6;
      out.fame = -2;
      p.merit += 6;
      p.fame = clamp(p.fame - 2, 0, 100);
      p.trust = clamp(p.trust - 6, 0, 100);
      addLog('logBattleLose', { city: targetName }, 'bad');
      G.flags.battleThisTurn = true;
      if (armyTotal() < 200) out.destroyed = true;
    }

    // 승진 확인
    if (checkPromotion()) out.promotion = p.rank;

    // 명령 완수 즉시 반영 (공격)
    if (G.order && G.order.accepted === 'accept' && G.order.type === 'attack' && cityObj.owner === myFac()) {
      // 턴 종료 시 평가되지만, 즉시 완료 처리하여 중복 방지
    }

    G.flags.suppliedThisTurn = G.flags.suppliedThisTurn || false;
    // 엔딩 체크
    checkEnding();
    saveGame('auto');
    return out;
  }

  function checkEnding() {
    if (G.flags.ending) return G.flags.ending;
    const mine = citiesOf(myFac()).length;
    const total = Object.keys(G.cities).length;
    if (mine === 0) { G.flags.ending = 'fall'; return 'fall'; }
    if (mine >= total) { G.flags.ending = 'unify'; return 'unify'; }
    if (armyTotal() < 150) { G.flags.ending = 'fall'; return 'fall'; }
    return null;
  }

  /* ---------------- 저장/불러오기 ---------------- */
  function saveGame(slot) {
    try {
      const data = clone(G);
      localStorage.setItem(SAVE_PREFIX + slot, JSON.stringify(data));
      return true;
    } catch (e) { return false; }
  }
  function loadGame(slot) {
    try {
      const raw = localStorage.getItem(SAVE_PREFIX + slot);
      if (!raw) return null;
      G = JSON.parse(raw);
      if (G.lang) TKC.I18N.setLang(G.lang);
      return G;
    } catch (e) { return null; }
  }
  function hasSave(slot) { return !!localStorage.getItem(SAVE_PREFIX + slot); }
  function deleteSave(slot) { localStorage.removeItem(SAVE_PREFIX + slot); }

  /* ---------------- 내보내기 ---------------- */
  TKC.Game = {
    newGame, get G() { return G; }, set G(v) { G = v; },
    // helpers
    SQUAD_TYPES, t, pick, clamp, rnd, irnd, pickOne,
    officer, offName, city, cityDef, cityName, facName, facShort, rankDef, rankName, dateStr,
    armyTotal, troopCap, officerCap, salaryOf, salaryTotal, officerName,
    factionOf, isAdj, myFac, citiesOf, ownerCitiesCount, enemyCitiesAdjacent, candidateTargets,
    addLog, hasOfficer, addOfficer, removeOfficer, assignOfficer,
    refreshPool, scoutSearch, recruit, recruitCost, candidateError, displayStats,
    trainingCost, runTraining, supplyTroops, restTroops, avgFatigue,
    banquet, petition, reportDeeds, canRebel, canSeonyang, startRebellion, completeRebellion, completeSeonyang,
    makeOrder, actOnOrder, checkPromotion, checkEnding,
    endTurn, applyEventChoice, battleSetup, resolveBattle,
    saveGame, loadGame, hasSave, deleteSave, refreshPool,
    get pool() { return G ? G.pool : []; }
  };
})(window.TKC);
