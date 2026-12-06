/* ============================================================
   ui.js — 화면·지도·모달·전투 연출
   ============================================================ */
window.TKC = window.TKC || {};
(function (TKC) {
  'use strict';
  const D = TKC.DATA, I = TKC.I18N, A = TKC.Audio, Game = TKC.Game;
  const t = (k, p) => I.t(k, p), pick = (o) => I.pick(o);
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const fmt = (n) => Math.round(n).toLocaleString();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const state = {
    screen: 'title',
    setup: { fac: 'wei', hero: null, custom: false, portrait: 'novice-a', name: '', stats: { war: 58, lead: 62, int: 52, pol: 48 }, points: 20, trait: 'none' },
    selectedCity: null,
    tab: 'news',
    weeks: ['martial', 'formation', 'rest', 'rest'],
    tactics: { formation: 'crane', posture: 'balance' },
    battle: null,
    lang: 'ko',
    sound: true
  };

  /* ---------------- helpers ---------------- */
  function portraitOf(id) {
    const o = D.OFFICERS[id];
    return o && o.portrait ? 'assets/' + o.portrait + '.webp' : null;
  }
  function genPortrait(name) {
    return `<div class="cand-por gen">${(name || '無').slice(0, 1)}</div>`;
  }
  function toast(msg, kind) {
    const box = $('#toast');
    const d = document.createElement('div');
    d.className = 'toast-item ' + (kind || '');
    d.textContent = msg;
    box.appendChild(d);
    setTimeout(() => d.remove(), 2800);
  }
  function sfx(n) { if (state.sound) A.sfx(n); }
  function showScreen(id) {
    state.screen = id;
    $$('.screen').forEach(s => s.classList.toggle('active', s.id === 'scr-' + id));
    document.body.classList.toggle('ad-on', id === 'title');
    if (id !== 'game') stopMapLoop();
  }
  function applyStatic() {
    $$('[data-i18n]').forEach(n => { n.textContent = t(n.getAttribute('data-i18n')); });
    document.title = t('appTitle') + ' · Three Kingdoms: Commander';
    $('#btn-sound').textContent = state.sound ? '♪ ON' : '♪ OFF';
    $('#btn-sound2').textContent = state.sound ? '♪' : '♪̸';
  }

  /* ---------------- 모달 ---------------- */
  function closeModal() {
    const layer = $('#layer');
    layer.classList.remove('on');
    layer.innerHTML = '';
  }
  function showModal(opts) {
    const layer = $('#layer');
    layer.innerHTML = '';
    const m = document.createElement('div');
    m.className = 'modal ' + (opts.size || '');
    const actions = (opts.actions || []).map(a =>
      `<button class="btn ${a.cls || ''}" data-act="${a.id || ''}" ${a.disabled ? 'disabled' : ''}><span class="btn-txt"><b>${a.label}</b></span></button>`
    ).join('');
    m.innerHTML = `
      <div class="modal-head">
        <div class="mh-seal">${opts.seal || '令'}</div>
        <h3>${opts.title || ''}${opts.sub ? `<small>${opts.sub}</small>` : ''}</h3>
        ${opts.noClose ? '' : '<button class="x" data-close aria-label="close">✕</button>'}
      </div>
      <div class="modal-body">${opts.body || ''}</div>
      ${actions ? `<div class="modal-foot">${actions}</div>` : ''}
    `;
    const back = document.createElement('div');
    back.className = 'modal-back';
    layer.appendChild(back);
    layer.appendChild(m);
    layer.classList.add('on');
    const xb = $('[data-close]', m);
    if (xb) xb.onclick = () => { closeModal(); opts.onClose && opts.onClose(); };
    back.onclick = () => { if (!opts.sticky) { closeModal(); opts.onClose && opts.onClose(); } };
    (opts.actions || []).forEach(a => {
      const btn = $(`[data-act="${a.id}"]`, m);
      if (btn) btn.onclick = () => { sfx('click'); a.onClick && a.onClick(m); };
    });
    if (opts.after) opts.after(m);
    return m;
  }

  /* ---------------- 타이틀 ---------------- */
  function renderTitle() {
    applyStatic();
    const auto = Game.hasSave('auto');
    $('#btn-continue').style.display = auto ? '' : 'none';
    if (auto) {
      const raw = localStorage.getItem('tkc_v1_auto');
      try {
        const g = JSON.parse(raw);
        $('#continue-meta').textContent = t('titleContinueMeta', {
          rank: pick(D.RANKS[g.player.rank]),
          fac: pick(D.FACTIONS[g.player.fac]),
          date: g.y === 1 ? t('dateLabel1', { m: g.m }) : t('dateLabel', { y: g.y, m: g.m })
        });
      } catch (e) { $('#continue-meta').textContent = ''; }
    }
    showScreen('title');
    if (state.sound) A.music('title');
  }

  /* ---------------- 캐릭터 생성 ---------------- */
  function setupFacCards() {
    const box = $('#fac-list');
    const facs = ['wei', 'shu', 'wu', 'lu', 'yuan'];
    box.innerHTML = facs.map(id => {
      const f = D.FACTIONS[id];
      return `<button class="fac-card ${state.setup.fac === id ? 'on' : ''}" data-fac="${id}" style="--fc:${f.color}">
        <b>${pick({ ko: f.ko, en: f.en })}</b>
        <small>${pick({ ko: f.creedKo, en: f.creedEn })}</small>
        <span class="fac-cn">${f.ko === '여포군' ? '呂' : id === 'yuan' ? '袁' : f.ko}</span>
      </button>`;
    }).join('');
    $$('.fac-card', box).forEach(b => b.onclick = () => {
      state.setup.fac = b.dataset.fac;
      state.setup.hero = null;
      state.setup.custom = false;
      sfx('click');
      renderSetup();
    });
  }

  function setupHeroCards() {
    const box = $('#hero-list');
    const fac = state.setup.fac;
    const heroes = Object.keys(D.OFFICERS).filter(id => {
      const o = D.OFFICERS[id];
      return o.fac === fac && !o.lord;
    });
    let html = heroes.map(id => {
      const o = D.OFFICERS[id];
      const por = portraitOf(id);
      return `<button class="hero-card ${state.setup.hero === id ? 'on' : ''}" data-hero="${id}">
        ${por ? `<img src="${por}" alt="${o.ko}" loading="lazy">` : `<div style="width:100%;height:100%;display:grid;place-items:center;font-family:var(--serif);font-size:44px;color:rgba(217,180,107,.4)">${o.ko[0]}</div>`}
        <div class="hc-grad"></div>
        <span class="hc-rank">${pick(D.RANKS[0])}</span>
        <span class="hc-name">${pick({ ko: o.ko, en: o.en })}</span>
        <span class="hc-title">${pick({ ko: o.titleKo, en: o.titleEn })}</span>
      </button>`;
    }).join('');
    html += `<button class="hero-card ${state.setup.custom ? 'on' : ''}" data-custom="1">
      <img src="assets/${state.setup.portrait}.webp" alt="">
      <div class="hc-grad"></div>
      <span class="hc-rank">NEW</span>
      <span class="hc-name">${t('customHero')}</span>
      <span class="hc-title">${pick(D.RANKS[0])}</span>
    </button>`;
    box.innerHTML = html;
    $$('.hero-card', box).forEach(b => b.onclick = () => {
      if (b.dataset.custom) {
        state.setup.custom = true; state.setup.hero = null;
        if (!state.setup.name) state.setup.name = I.getLang() === 'ko' ? '무명' : 'Nameless';
      } else {
        state.setup.custom = false;
        state.setup.hero = b.dataset.hero;
      }
      sfx('click');
      renderSetup();
    });
  }

  function setupSide() {
    const side = $('#setup-side');
    const s = state.setup;
    const fac = D.FACTIONS[s.fac];
    if (s.hero) {
      const o = D.OFFICERS[s.hero];
      const por = portraitOf(s.hero);
      side.innerHTML = `
        <div class="ss-portrait" style="background-image:url('${por || ''}')">
          <div class="ss-name">${pick({ ko: o.ko, en: o.en })}<small>${pick({ ko: o.titleKo, en: o.titleEn })}</small></div>
        </div>
        <div class="ss-body">
          <p class="ss-desc">${fac ? `${pick({ ko: fac.fullKo, en: fac.fullEn })} · ${pick({ ko: fac.creedKo, en: fac.creedEn })}` : ''}</p>
          <div class="stat-grid">
            ${['war', 'lead', 'int', 'pol'].map(k => `<div class="stat-row"><span>${t(k)}</span><div class="bar"><i style="width:${o[k]}%"></i></div><b>${o[k]}</b></div>`).join('')}
          </div>
          <div class="stat-row" style="margin-bottom:10px"><span>${t('trait')}</span><div style="flex:1;font-size:11px;color:var(--gold)">${pick(D.TRAITS[o.trait] ? { ko: D.TRAITS[o.trait].ko, en: D.TRAITS[o.trait].en } : { ko: '', en: '' })}</div></div>
          <p class="ss-desc">${t('presetDesc')}</p>
        </div>
        <div class="ss-foot"><button class="btn primary" id="btn-begin"><span class="btn-txt"><b>${t('begin')}</b></span></button></div>`;
      $('#btn-begin').onclick = beginGame;
    } else if (s.custom) {
      const statKeys = ['war', 'lead', 'int', 'pol'];
      side.innerHTML = `
        <div class="ss-portrait" style="background-image:url('assets/${s.portrait}.webp')">
          <div class="ss-name"><span id="live-name">${s.name || t('customHero')}</span><small>${pick(D.RANKS[0])}</small></div>
        </div>
        <div class="ss-body">
          <input class="name-inp" id="inp-name" maxlength="8" placeholder="${t('namePlaceholder')}" value="${s.name || ''}">
          <div class="portrait-pick">
            ${['novice-a', 'novice-b', 'novice-c', 'novice-d'].map(p => `<button class="pp ${s.portrait === p ? 'on' : ''}" data-pp="${p}"><img src="assets/${p}.webp" alt=""></button>`).join('')}
          </div>
          <div class="pts-left">${t('statPoints')}: <b id="pts-left">${s.points}</b></div>
          ${statKeys.map(k => `<div class="stat-edit" data-k="${k}"><span>${t(k)}</span><button data-d="-1">−</button><b>${s.stats[k]}</b><button data-d="1">+</button><div class="bar" style="flex:1;height:4px;background:rgba(255,255,255,.07);border-radius:2px;overflow:hidden"><i style="display:block;height:100%;width:${s.stats[k]}%;background:linear-gradient(90deg,#7b5c25,var(--gold))"></i></div></div>`).join('')}
          <p class="ss-desc" style="margin-top:10px">${t('customHint')}</p>
        </div>
        <div class="ss-foot"><button class="btn primary" id="btn-begin" ${s.points < 0 ? 'disabled' : ''}><span class="btn-txt"><b>${t('begin')}</b></span></button></div>`;
      $('#inp-name').oninput = (e) => {
        s.name = e.target.value;
        $('#live-name').textContent = s.name || t('customHero');
      };
      $$('.pp', side).forEach(b => b.onclick = () => { s.portrait = b.dataset.pp; renderSetup(); });
      $$('.stat-edit', side).forEach(row => {
        const k = row.dataset.k;
        $$('button', row).forEach(btn => btn.onclick = () => {
          const d = Number(btn.dataset.d);
          const v = s.stats[k] + d;
          if (v < 20 || v > 95) return;
          if (d > 0 && s.points <= 0) return;
          s.stats[k] = v;
          s.points -= d;
          sfx('click');
          renderSetup();
        });
      });
      $('#btn-begin').onclick = beginGame;
    } else {
      side.innerHTML = `<div class="ss-body" style="display:flex;align-items:center;justify-content:center;text-align:center;color:var(--muted);font-size:12px;line-height:1.7;padding:30px">${t('facSelectHint')}</div>`;
    }
  }
  function renderSetup() {
    showScreen('setup');
    applyStatic();
    setupFacCards();
    setupHeroCards();
    setupSide();
    renderSetupNote();
    if (state.sound) A.music('court');
  }

  function renderSetupNote() {
    const box = $('#setup-note');
    if (!box) return;
    const f = D.FACTIONS[state.setup.fac];
    const lord = D.OFFICERS[f.lord];
    const cap = D.CITIES.find(c => c.id === f.capital);
    const facCities = D.CITIES.filter(c => c.owner === f.id).length;
    box.innerHTML = `
      <div class="sn-head"><span style="color:${f.color}">${pick({ ko: f.fullKo, en: f.fullEn })}</span><em>${pick({ ko: f.creedKo, en: f.creedEn })}</em></div>
      <p>${pick({ ko: f.descKo, en: f.descEn })}</p>
      <div class="sn-meta">
        <span>${t('lord')} <b>${pick({ ko: lord.ko, en: lord.en })}</b></span>
        <span>${t('capital')} <b>${pick({ ko: cap.ko, en: cap.en })}</b></span>
        <span>${t('garrison')} <b>${fmt(cap.troops)}</b></span>
        <span>${t('region')} <b>${facCities}</b></span>
      </div>`;
  }

  function beginGame() {
    const s = state.setup;
    if (!s.hero && !s.custom) { toast(t('facSelectHint')); return; }
    if (s.custom && s.points < 0) { toast(t('heroStatsWarn')); return; }
    const opts = {
      fac: s.fac,
      heroId: s.custom ? null : s.hero,
      name: s.custom ? (s.name || t('customHero')) : pick({ ko: D.OFFICERS[s.hero].ko, en: D.OFFICERS[s.hero].en }),
      nameEn: s.custom ? (s.name || 'Nameless') : D.OFFICERS[s.hero].en,
      portrait: s.custom ? s.portrait : (portraitOf(s.hero) ? D.OFFICERS[s.hero].portrait : s.portrait),
      stats: s.custom ? { ...s.stats } : null,
      trait: s.custom ? 'none' : null
    };
    Game.newGame(opts);
    sfx('gong');
    enterGame();
  }

  /* ---------------- 게임 화면 ---------------- */
  function enterGame() {
    state.selectedCity = Game.G.player.station;
    showScreen('game');
    if (state.sound) A.music('campaign');
    renderGame();
    setTimeout(() => toast(t('logStart', { fac: Game.facName(Game.myFac()) })), 400);
  }

  function renderGame() {
    if (!Game.G) return;
    applyStatic();
    renderHUD();
    renderChar();
    renderOrder();
    renderRank();
    renderTab();
    renderMapLegend();
    renderCityPanel();
    startMapLoop();
  }

  function renderHUD() {
    const G = Game.G, p = G.player;
    $('#hud-date').textContent = Game.dateStr();
    $('#hud-turn').textContent = t('turn') + ' ' + G.turn;
    $('#hud-fac').textContent = Game.facName(p.fac) + (p.lordMode ? ' · ' + t('lord') : '');
    $('#res-gold').textContent = fmt(p.gold);
    $('#res-food').textContent = fmt(G.cities[p.station].food);
    $('#res-troops').textContent = fmt(Game.armyTotal());
    $('#res-cap').textContent = '/' + fmt(Game.troopCap());
    $('#res-merit').textContent = fmt(p.merit);
    $('#res-inf').textContent = fmt(p.influence);
    $('#ap-left').textContent = p.ap;
    const w = Game.troopCap() ? Math.round(Game.armyTotal() / Game.troopCap() * 100) : 0;
    $('#res-troops').style.color = w > 92 ? '#e8a06a' : '';
  }

  function renderChar() {
    const G = Game.G, p = G.player;
    const rank = D.RANKS[p.rank], next = D.RANKS[p.rank + 1];
    const mer = next ? clamp((p.merit - rank.merit) / (next.merit - rank.merit) * 100, 0, 100) : 100;
    const por = p.portrait ? 'assets/' + p.portrait + '.webp' : '';
    $('#char-card').innerHTML = `
      <div class="cc-portrait" style="background-image:url('${por}')">
        <div class="cc-rank">${pick(rank)}</div>
        <div class="cc-name">${p.name}<small>${Game.facShort(p.fac)} · ${pick(rank)}</small></div>
      </div>
      <div class="cc-body">
        <div class="merit-line"><span>${t('merit')} ${fmt(p.merit)}</span><b>${next ? t('nextRank', { n: next.merit - p.merit }) : 'MAX'}</b></div>
        <div class="merit-bar"><i style="width:${mer}%"></i></div>
        <div class="cc-stats">
          ${['war', 'lead', 'int', 'pol'].map(k => `<div class="cc-stat"><span>${t(k)}</span><b>${p.stats[k]}</b></div>`).join('')}
        </div>
        <div class="cc-meta"><span>${t('gold')} <b>${fmt(p.gold)}</b></span><span>${t('fame')} <b>${Math.round(p.fame)}</b></span><span>${t('officers')} <b>${p.officers.length}/${Game.officerCap()}</b></span></div>
      </div>`;
  }

  function renderOrder() {
    const G = Game.G, o = G.order;
    const box = $('#order-card');
    if (G.player.lordMode) {
      box.innerHTML = `<div class="order-head">${t('lord')} · ${Game.facShort(G.player.fac)}</div>
        <div class="order-text" style="font-size:13px">${t('lordModeCard')}</div>
        <div class="order-meta">${t('lordModeHint')}</div>`;
      return;
    }
    if (!o) {
      box.innerHTML = `<div class="order-head">${t('ordersTitle')}</div><div class="order-text" style="font-size:12px;color:var(--muted)">${t('noOrder')}</div>`;
      return;
    }
    let btns = '';
    if (o.accepted === null) {
      btns = `<div class="order-btns">
        <button data-o="accept">${t('accept')}</button>
        <button data-o="suggest">${t('suggest')}</button>
        <button data-o="defy" class="defy">${t('defy')}</button>
      </div>`;
    } else if (o.accepted === 'accept') {
      btns = `<div class="order-done">▸ ${t('orderAccepted')} · ${t('orderDeadline', { n: o.deadline })}</div>`;
    } else {
      btns = `<div class="order-done" style="color:#c98a7e">▸ ${t('orderDefied')}</div>`;
    }
    const desc = o.titleKey ? t(o.titleKey, { city: Game.cityName(o.city) }) : o.desc;
    box.innerHTML = `
      <div class="order-head">${t('ordersTitle')} · ${o.accepted === 'accept' ? t('accepted') : ''}</div>
      <div class="order-text">${desc}</div>
      <div class="order-meta">${t('orderReward', { merit: o.merit, gold: o.gold })} · ${t('orderDeadline', { n: o.deadline })}</div>
      ${btns}`;
    $$('.order-btns button', box).forEach(b => b.onclick = () => {
      const r = Game.actOnOrder(b.dataset.o);
      if (r && r.ok) {
        toast(r.msg, b.dataset.o === 'defy' ? 'bad' : 'good');
        sfx(b.dataset.o === 'defy' ? 'drum' : 'click');
        renderGame();
      }
    });
  }

  function renderRank() {
    const p = Game.G.player;
    $('#rank-card').innerHTML = `<div class="rank-title">${t('rank')} · ${t('troopCap')}</div>
      <div class="rank-ladder">
        ${D.RANKS.map((r, i) => `<div class="rung ${i < p.rank ? 'done' : i === p.rank ? 'now' : ''}">
          <i>${i < p.rank ? '✓' : i + 1}</i>
          <span>${pick(r)}</span>
          <em>${fmt(r.troops)}</em>
        </div>`).join('')}
      </div>`;
  }

  function renderTab() {
    const G = Game.G;
    const box = $('#tab-body');
    $$('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === state.tab));
    if (state.tab === 'news') {
      const news = (G.log || []).filter(l => l.kind !== 'turn').slice(0, 10);
      box.innerHTML = `<div class="feed">
        ${news.length ? news.map(n => `<div class="feed-item ${n.kind === 'good' ? 'good' : n.kind === 'bad' ? 'bad' : ''}">${renderLogText(n)}</div>`).join('') : `<div class="feed-item">${t('noOrder')}</div>`}
      </div>
      <div class="rank-title" style="margin-top:14px">${t('standings')}</div>
      <div class="standings">${renderStandings()}</div>`;
    } else if (state.tab === 'log') {
      box.innerHTML = `<div class="feed">${(G.log || []).slice(0, 30).map(l => `<div class="feed-item ${l.kind}">${renderLogText(l)}</div>`).join('')}</div>`;
    } else {
      box.innerHTML = `<div class="sq-list">
        ${Game.SQUAD_TYPES.map(k => {
          const sq = G.player.squads[k];
          const info = { inf: t('squadInf'), cav: t('squadCav'), arch: t('squadArch'), strat: t('squadStrat') }[k];
          return `<div class="sq-item">
            <div class="sq-top"><i>${{ inf: '槍', cav: '騎', arch: '弓', strat: '策' }[k]}</i><b>${info}</b><em>${fmt(sq.n)}</em></div>
            <div class="sq-prof"><i style="width:${sq.prof}%"></i></div>
            <div class="sq-off">${t('proficiency')} ${Math.round(sq.prof)} · ${t('assignOfficer')}: ${Game.officerName(G.player.assignments[k])}</div>
          </div>`;
        }).join('')}
      </div>`;
    }
  }

  function renderStandings() {
    const G = Game.G;
    const facs = ['wei', 'shu', 'wu', 'lu', 'yuan'];
    const rows = facs.filter(f => D.FACTIONS[f]).map(f => {
      const n = Game.citiesOf(f).length;
      return { f, n };
    }).sort((a, b) => b.n - a.n);
    return rows.map(r => `<div class="stand">
      <span class="nm" style="color:${D.FACTIONS[r.f].color}">${Game.facShort(r.f)}</span>
      <div class="bar"><i style="width:${r.n / 15 * 100}%;background:${D.FACTIONS[r.f].color}"></i></div>
      <b>${r.n}</b>
    </div>`).join('') + `<div class="stand"><span class="nm" style="color:#8a8f99">중립</span><div class="bar"><i style="width:${Game.citiesOf('han').length / 15 * 100}%;background:#8a8f99"></i></div><b>${Game.citiesOf('han').length}</b></div>`;
  }

  function renderLogText(l) {
    if (!l) return '';
    return t(l.k, l.p || {});
  }

  /* ---------------- 지도 ---------------- */
  let mapRAF = null;
  function startMapLoop() {
    stopMapLoop();
    const tick = () => {
      if (state.screen !== 'game') { mapRAF = null; return; }
      drawMap();
      mapRAF = requestAnimationFrame(tick);
    };
    mapRAF = requestAnimationFrame(tick);
  }
  function stopMapLoop() { if (mapRAF) cancelAnimationFrame(mapRAF); mapRAF = null; }

  const MAP_W = 1000, MAP_H = 620;
  const MAPC = D.CITIES.map(c => ({ ...c, x: 486 + (c.x - 500) * 0.68, y: 300 + (c.y - 300) * 0.92 }));
  const MP = (id) => MAPC.find(c => c.id === id) || { x: 500, y: 300 };
  let mapStatic = null;

  function buildMapStatic() {
    const c = document.createElement('canvas');
    c.width = MAP_W; c.height = MAP_H;
    const g = c.getContext('2d');
    // parchment
    const grad = g.createLinearGradient(0, 0, MAP_W, MAP_H);
    grad.addColorStop(0, '#d8c7a2');
    grad.addColorStop(0.45, '#cfbd96');
    grad.addColorStop(1, '#bda87f');
    g.fillStyle = grad; g.fillRect(0, 0, MAP_W, MAP_H);
    // speckle
    let seed = 1234567;
    const rr = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let i = 0; i < 900; i++) {
      const x = rr() * MAP_W, y = rr() * MAP_H, r = rr() * 1.6 + 0.3;
      g.fillStyle = 'rgba(90,70,40,' + (0.02 + rr() * 0.05) + ')';
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    // stains
    for (let i = 0; i < 14; i++) {
      const x = rr() * MAP_W, y = rr() * MAP_H, r = 40 + rr() * 120;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(120,88,48,' + (0.03 + rr() * 0.04) + ')');
      rg.addColorStop(1, 'rgba(120,88,48,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    // sea (east/south-east edge)
    g.fillStyle = 'rgba(112,140,146,.35)';
    g.beginPath();
    g.moveTo(MAP_W, 0); g.lineTo(MAP_W, MAP_H); g.lineTo(880, MAP_H);
    g.bezierCurveTo(930, 500, 960, 400, 950, 300);
    g.bezierCurveTo(945, 230, 980, 120, MAP_W, 80);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(70,100,105,.35)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(950, 300); g.bezierCurveTo(930, 380, 910, 470, 900, 545); g.stroke();
    // waves
    g.strokeStyle = 'rgba(240,235,215,.25)'; g.lineWidth = 1;
    for (let i = 0; i < 22; i++) {
      const x = 900 + rr() * 90, y = 80 + rr() * 500;
      g.beginPath(); g.arc(x, y, 3 + rr() * 3, 0.2, 2.4); g.stroke();
    }
    // mountains (ink, north & west)
    function mountain(x, y, s, dark) {
      g.fillStyle = dark ? 'rgba(74,66,52,.5)' : 'rgba(92,84,66,.38)';
      g.beginPath();
      g.moveTo(x - 26 * s, y);
      g.lineTo(x - 8 * s, y - 30 * s);
      g.lineTo(x + 2 * s, y - 18 * s);
      g.lineTo(x + 12 * s, y - 34 * s);
      g.lineTo(x + 28 * s, y);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(56,48,36,.35)'; g.lineWidth = 1.4 * s;
      g.beginPath(); g.moveTo(x - 8 * s, y - 30 * s); g.lineTo(x - 4 * s, y - 14 * s); g.stroke();
    }
    for (let i = 0; i < 26; i++) {
      const x = 40 + rr() * 860, y = 40 + rr() * 120;
      mountain(x, y, 0.5 + rr() * 0.7, rr() > 0.5);
    }
    for (let i = 0; i < 10; i++) mountain(80 + rr() * 160, 250 + rr() * 220, 0.6 + rr() * 0.5, true);
    // 황하 (Yellow River)
    g.strokeStyle = 'rgba(146,120,70,.55)'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(120, 250);
    g.bezierCurveTo(260, 250, 330, 300, 430, 296);
    g.bezierCurveTo(520, 292, 600, 268, 700, 240);
    g.bezierCurveTo(800, 214, 870, 210, 930, 200);
    g.stroke();
    g.strokeStyle = 'rgba(180,152,96,.5)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(120, 250);
    g.bezierCurveTo(260, 250, 330, 300, 430, 296);
    g.bezierCurveTo(520, 292, 600, 268, 700, 240);
    g.bezierCurveTo(800, 214, 870, 210, 930, 200);
    g.stroke();
    // 장강 (Yangtze)
    g.strokeStyle = 'rgba(96,128,132,.55)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(150, 520);
    g.bezierCurveTo(300, 500, 360, 480, 440, 470);
    g.bezierCurveTo(540, 458, 620, 520, 700, 535);
    g.bezierCurveTo(800, 550, 860, 545, 940, 560);
    g.stroke();
    g.strokeStyle = 'rgba(150,180,180,.4)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(150, 520);
    g.bezierCurveTo(300, 500, 360, 480, 440, 470);
    g.bezierCurveTo(540, 458, 620, 520, 700, 535);
    g.bezierCurveTo(800, 550, 860, 545, 940, 560);
    g.stroke();
    // 지역 표기
    const labels = [
      ['하북', 'HEBEI', 660, 128, -0.06], ['중원', 'CENTRAL PLAINS', 512, 352, 0.02],
      ['관중', 'GUANZHONG', 222, 246, -0.04], ['서촉', 'XISHU', 186, 448, 0.05],
      ['형주', 'JINGZHOU', 486, 520, 0.03], ['서주', 'XUZHOU', 706, 462, -0.03],
      ['강동', 'JIANGDONG', 836, 566, 0.02]
    ];
    labels.forEach(([ko, en, x, y, rot]) => {
      g.save(); g.translate(x, y); g.rotate(rot);
      g.font = '700 15px "TKC Serif", serif'; g.textAlign = 'center';
      g.fillStyle = 'rgba(92,70,38,.28)'; g.fillText(ko, 0, 0);
      g.font = '600 6px system-ui, sans-serif'; g.fillStyle = 'rgba(92,70,38,.22)';
      g.fillText(en, 0, 11);
      g.restore();
    });
    // 나침반
    g.save(); g.translate(66, 540);
    g.strokeStyle = 'rgba(74,56,28,.4)'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(0, 0, 20, 0, 7); g.stroke();
    g.beginPath(); g.arc(0, 0, 14, 0, 7); g.stroke();
    g.fillStyle = 'rgba(74,56,28,.55)';
    g.beginPath(); g.moveTo(0, -17); g.lineTo(4, 0); g.lineTo(0, 5); g.lineTo(-4, 0); g.closePath(); g.fill();
    g.font = '700 8px "TKC Serif", serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(74,56,28,.6)';
    g.fillText('北', 0, -24);
    g.restore();
    // 음영 비네트
    const vg = g.createRadialGradient(500, 300, 220, 500, 300, 640);
    vg.addColorStop(0, 'rgba(60,40,15,0)'); vg.addColorStop(1, 'rgba(60,40,15,.35)');
    g.fillStyle = vg; g.fillRect(0, 0, MAP_W, MAP_H);
    // 테두리
    g.strokeStyle = 'rgba(80,60,30,.5)'; g.lineWidth = 6; g.strokeRect(3, 3, MAP_W - 6, MAP_H - 6);
    g.strokeStyle = 'rgba(217,180,107,.25)'; g.lineWidth = 1; g.strokeRect(10, 10, MAP_W - 20, MAP_H - 20);
    return c;
  }

  function mapTransform(cv) {
    const rect = cv.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(rect.width * dpr) || cv.height !== Math.round(rect.height * dpr)) {
      cv.width = Math.round(rect.width * dpr);
      cv.height = Math.round(rect.height * dpr);
    }
    const scale = Math.max(cv.width / MAP_W, cv.height / MAP_H);
    return { dpr, scale, ox: (cv.width - MAP_W * scale) / 2, oy: (cv.height - MAP_H * scale) / 2, w: cv.width, h: cv.height };
  }

  function drawMap() {
    const cv = $('#map');
    if (!cv || !cv.width && !cv.getBoundingClientRect().width) return;
    if (!mapStatic) mapStatic = buildMapStatic();
    const T = mapTransform(cv);
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    // 탁자 매트
    const bg = g.createRadialGradient(T.w / 2, T.h / 2, 40, T.w / 2, T.h / 2, Math.max(T.w, T.h) * 0.75);
    bg.addColorStop(0, '#1a1710'); bg.addColorStop(1, '#0a0906');
    g.fillStyle = bg; g.fillRect(0, 0, T.w, T.h);
    g.save();
    g.translate(T.ox, T.oy); g.scale(T.scale, T.scale);
    g.drawImage(mapStatic, 0, 0);
    // 액자 테두리
    g.strokeStyle = 'rgba(217,180,107,.45)'; g.lineWidth = 2 / (T.scale / T.dpr);
    g.strokeRect(0, 0, MAP_W, MAP_H);
    g.strokeStyle = 'rgba(217,180,107,.16)'; g.lineWidth = 8 / (T.scale / T.dpr);
    g.strokeRect(-5, -5, MAP_W + 10, MAP_H + 10);
    g.restore();
    g.save();
    g.translate(T.ox, T.oy); g.scale(T.scale, T.scale);
    const G = Game.G;
    if (!G) { g.restore(); return; }
    const tt = performance.now() / 1000;
    const k = Math.max(0.28, T.scale / T.dpr);
    const S = (px) => px / k;

    // 세력 영역
    const facs = ['wei', 'shu', 'wu', 'lu', 'yuan', 'han', 'reb'];
    facs.forEach(f => {
      if (!D.FACTIONS[f]) return;
      G.cities && Object.keys(G.cities).forEach(id => {
        if (G.cities[id].owner !== f) return;
        const c = MP(id);
        const col = D.FACTIONS[f].color;
        const rg = g.createRadialGradient(c.x, c.y, 10, c.x, c.y, 86);
        rg.addColorStop(0, hexA(col, 0.22));
        rg.addColorStop(0.6, hexA(col, 0.12));
        rg.addColorStop(1, hexA(col, 0));
        g.fillStyle = rg;
        g.beginPath(); g.arc(c.x, c.y, 86, 0, 7); g.fill();
      });
    });

    // 도로
    g.strokeStyle = 'rgba(88,66,36,.45)'; g.lineWidth = 1.; g.setLineDash([3, 5]);
    const drawn = new Set();
    MAPC.forEach(c => {
      c.adj.forEach(a => {
        const key = [c.id, a].sort().join('-');
        if (drawn.has(key)) return;
        drawn.add(key);
        const d = MP(a);
        g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(d.x, d.y); g.stroke();
      });
    });
    g.setLineDash([]);

    // 거점
    MAPC.forEach(c => {
      const st = G.cities[c.id];
      const fac = D.FACTIONS[st.owner];
      const col = fac.color;
      const isSel = state.selectedCity === c.id;
      const isStation = G.player.station === c.id;
      const pulse = 1 + Math.sin(tt * 2.2 + c.x * 0.01) * 0.06;

      // 선택 링
      if (isSel) {
        g.strokeStyle = 'rgba(255,226,160,.9)'; g.lineWidth = 2 / k;
        g.beginPath(); g.arc(c.x, c.y, S(24) * pulse, 0, 7); g.stroke();
        g.strokeStyle = 'rgba(255,226,160,.3)'; g.lineWidth = 4 / k;
        g.beginPath(); g.arc(c.x, c.y, S(29) * pulse, 0, 7); g.stroke();
      }
      // 본진 표식
      const size = S(10 + Math.min(6, Math.sqrt(st.troops) / 40));
      g.fillStyle = 'rgba(30,20,10,.35)';
      g.beginPath(); g.ellipse(c.x, c.y + size * 0.9, size * 0.9, size * 0.4, 0, 0, 7); g.fill();
      g.fillStyle = col;
      g.strokeStyle = 'rgba(30,22,12,.8)'; g.lineWidth = 1.5 / k;
      g.beginPath(); g.arc(c.x, c.y, size, 0, 7); g.fill(); g.stroke();
      // 성곽 표식
      g.fillStyle = 'rgba(255,244,220,.9)';
      g.fillRect(c.x - size * 0.5, c.y - size * 0.28, size, size * 0.16);
      g.fillRect(c.x - size * 0.36, c.y - size * 0.5, size * 0.16, size * 0.4);
      g.fillRect(c.x + size * 0.2, c.y - size * 0.5, size * 0.16, size * 0.4);
      // 깃발
      g.strokeStyle = 'rgba(40,30,18,.85)'; g.lineWidth = 1.4 / k;
      g.beginPath(); g.moveTo(c.x, c.y - size - S(1)); g.lineTo(c.x, c.y - size - S(15)); g.stroke();
      g.fillStyle = col;
      g.beginPath(); g.moveTo(c.x + S(1), c.y - size - S(15)); g.lineTo(c.x + S(14), c.y - size - S(11)); g.lineTo(c.x + S(1), c.y - size - S(6)); g.closePath(); g.fill();

      // 이름
      g.font = `700 ${S(14)}px "TKC Serif", serif`;
      g.textAlign = 'center'; g.textBaseline = 'top';
      g.fillStyle = 'rgba(38,28,14,.94)';
      g.fillText(pick({ ko: c.ko, en: c.en }), c.x, c.y + size + S(4));
      // 병력
      g.font = `600 ${S(9)}px system-ui, sans-serif`;
      g.fillStyle = 'rgba(60,44,22,.8)';
      g.fillText(fmt(st.troops), c.x, c.y + size + S(20));

      // 주둔 표식
      if (isStation) {
        g.fillStyle = '#9e2b23';
        g.beginPath(); g.arc(c.x + size + S(8), c.y - size - S(5), S(8), 0, 7); g.fill();
        g.fillStyle = '#f8ecd6'; g.font = `700 ${S(9)}px "TKC Serif", serif`; g.textBaseline = 'middle';
        g.fillText('我', c.x + size + S(8), c.y - size - S(4));
      }
    });
    g.restore();
  }

  function hexA(hex, a) {
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16), gg = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
    return `rgba(${r},${gg},${b},${a})`;
  }

  function mapClick(e) {
    const cv = $('#map');
    const rect = cv.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const x = (e.clientX - rect.left) * (cv.width / rect.width);
    const y = (e.clientY - rect.top) * (cv.height / rect.height);
    const scale = Math.max(cv.width / MAP_W, cv.height / MAP_H);
    const ox = (cv.width - MAP_W * scale) / 2, oy = (cv.height - MAP_H * scale) / 2;
    const fx = (x - ox) / scale, fy = (y - oy) / scale;
    let best = null, bd = 34;
    MAPC.forEach(c => {
      const d = Math.hypot(c.x - fx, c.y - fy);
      if (d < bd) { bd = d; best = c; }
    });
    if (best) {
      sfx('click');
      if (window.innerWidth <= 900) { openCityModal(best); return; }
      state.selectedCity = best.id;
      renderCityPanel();
    } else {
      state.selectedCity = null;
      renderCityPanel();
    }
  }

  function cityInfoHTML(c, inModal) {
    const G = Game.G;
    const st = G.cities[c.id];
    const fac = D.FACTIONS[st.owner];
    const isEnemy = st.owner !== G.player.fac;
    const adj = Game.isAdj(G.player.station, c.id);
    const canAttack = isEnemy && adj;
    const isStation = G.player.station === c.id;
    const reason = !isEnemy ? t('cannotAttack') : !adj ? t('notAdjacent') : '';
    return `
      <div class="cp-head"><span class="cp-name">${pick({ ko: c.ko, en: c.en })}</span>
        <span class="cp-owner" style="background:${fac.color}">${Game.facShort(st.owner)}</span>
        ${inModal ? '' : '<button class="cp-x" id="cp-close">✕</button>'}</div>
      <div class="cp-sub">${pick(D.REGIONS[c.region])}${isStation ? ' · ' + t('attackFrom') : ''}</div>
      <div class="cp-stats">
        <span>${t('troops')} <b>${fmt(st.troops)}</b></span>
        <span>${t('defense')} <b>${st.def}</b></span>
        <span>${t('food')} <b>${fmt(st.food)}</b></span>
        <span>${t('adjacent')} <b>${c.adj.length}</b></span>
      </div>
      <div class="cp-adj">${c.adj.map(a => { const d = D.CITIES.find(x => x.id === a); const of = G.cities[a].owner; return `<b style="color:${D.FACTIONS[of].color}">${pick({ ko: d.ko, en: d.en })}</b>`; }).join(' · ')}</div>
      <div class="cp-act">
        <button class="btn-sm" id="cp-march" ${canAttack ? '' : 'disabled'}>${t('march')}</button>
      </div>
      ${!canAttack && reason ? `<div style="font-size:9px;color:var(--muted);margin-top:5px">${reason}</div>` : ''}`;
  }

  function openCityModal(c) {
    const m = showModal({
      title: t('cityPanel'), sub: pick(D.REGIONS[c.region]), seal: '地',
      body: `<div class="city-card" style="border:0;background:none;padding:0">${cityInfoHTML(c, true)}</div>`,
      actions: [{ id: 'close', label: t('close'), cls: 'ghost', onClick: closeModal }]
    });
    const march = $('#cp-march', m);
    if (march && !march.disabled) march.onclick = () => { closeModal(); openTactics(c.id); };
  }

  function renderCityPanel() {
    const box = $('#city-card');
    if (window.innerWidth <= 900) { box.classList.add('hidden'); $('#rank-card').classList.remove('hidden'); return; }
    const rankBox = $('#rank-card');
    const G = Game.G;
    if (!G || !state.selectedCity) { box.classList.add('hidden'); rankBox.classList.remove('hidden'); return; }
    const c = D.CITIES.find(x => x.id === state.selectedCity);
    box.classList.remove('hidden');
    rankBox.classList.add('hidden');
    box.innerHTML = cityInfoHTML(c, false);
    $('#cp-close').onclick = () => { box.classList.add('hidden'); rankBox.classList.remove('hidden'); state.selectedCity = null; drawMap(); };
    const march = $('#cp-march');
    if (march && !march.disabled) march.onclick = () => openTactics(c.id);
  }

  function renderMapLegend() {
    const G = Game.G;
    const box = $('#map-legend');
    box.innerHTML = `<div class="lg"><span class="dot" style="background:${D.FACTIONS[G.player.fac].color}"></span>${t('myFaction')}</div>
      <div class="lg"><span class="dot" style="background:#8a8f99"></span>${t('neutral')}</div>
      <div class="lg"><span class="dot" style="background:#b43227"></span>${t('enemy')}</div>`;
    $('#map-date').textContent = Game.dateStr();
  }

  /* ---------------- 훈련 ---------------- */
  function openTraining() {
    const G = Game.G;
    if (G.player.ap < 1) { toast(t('noAp'), 'bad'); return; }
    const weeks = state.weeks;
    const body = `
      <p class="ss-desc" style="margin-bottom:12px">${t('trainingDesc')}</p>
      <div class="train-grid">
        ${weeks.map((w, i) => `<div class="week-col" data-week="${i}">
          <h4>${t('week', { n: i + 1 })}</h4>
          ${D.TRAININGS.map(tr => `<button class="tr-opt ${w === tr.id ? 'on' : ''}" data-tr="${tr.id}">${tr.icon} ${pick({ ko: tr.ko, en: tr.en })}</button>`).join('')}
        </div>`).join('')}
      </div>
      <div class="tr-summary">
        <span>${t('trainingCost')}: <b>${Game.trainingCost(weeks)} ${t('gold')}</b></span>
        <span>${t('fatigue')}: <b>${Math.round(Game.avgFatigue())}</b></span>
        <span>${t('troops')}: <b>${fmt(Game.armyTotal())}/${fmt(Game.troopCap())}</b></span>
        <span>${t('gold')}: <b>${fmt(G.player.gold)}</b></span>
      </div>`;
    const m = showModal({
      title: t('trainingTitle'), sub: t('trainingSub'), seal: '訓', body,
      actions: [
        { id: 'cancel', label: t('close'), cls: 'ghost', onClick: closeModal },
        { id: 'go', label: t('runTraining'), cls: 'primary', onClick: () => runTraining(weeks) }
      ]
    });
    $$('.week-col', m).forEach(col => {
      $$('.tr-opt', col).forEach(b => b.onclick = () => {
        weeks[Number(col.dataset.week)] = b.dataset.tr;
        sfx('click');
        openTraining();
      });
    });
    const go = $('[data-act="go"]', m);
    if (Game.G.player.gold < Game.trainingCost(weeks)) go.disabled = true;
  }

  function runTraining(weeks) {
    const res = Game.runTraining(weeks);
    if (!res.ok) { toast(res.msg, 'bad'); return; }
    const G = Game.G;
    const names = { inf: t('squadInf'), cav: t('squadCav'), arch: t('squadArch'), strat: t('squadStrat') };
    const body = `
      <div class="report-head"><div class="report-verdict win" style="font-size:22px">${t('trainingReport')}</div></div>
      <div class="report-nums">
        <div class="rn"><span>${t('goldCost')}</span><b>${res.cost}</b></div>
        <div class="rn"><span>${t('fatigue')}</span><b>+${Math.round(res.fatigueAdd)}</b></div>
        <div class="rn"><span>${t('injury')}</span><b>${res.injured.length}</b></div>
        <div class="rn"><span>${t('proficiency')}</span><b>+${Object.values(res.gains).reduce((a, b) => a + b, 0).toFixed(1)}</b></div>
      </div>
      <div class="prof-bars">
        ${Game.SQUAD_TYPES.map(k => `<div class="pb"><span>${names[k]}</span><div class="bar"><i style="width:${G.player.squads[k].prof}%"></i></div><b>${Math.round(G.player.squads[k].prof)}</b></div>`).join('')}
      </div>
      ${res.injured.length ? `<p class="ss-desc" style="margin-top:12px;color:#d99e93">${res.injured.map(id => Game.offName(id)).join(', ')} — ${t('injury')}</p>` : `<p class="ss-desc" style="margin-top:12px">${t('noInjury')}</p>`}
      <p class="ss-desc" style="margin-top:6px">${t('trainingDone')}</p>`;
    sfx('drum');
    showModal({
      title: t('trainingReport'), seal: '訓', body,
      actions: [{ id: 'ok', label: t('ok'), cls: 'primary', onClick: () => { closeModal(); renderGame(); } }]
    });
  }

  /* ---------------- 스카우트 ---------------- */
  function openScout() {
    const G = Game.G;
    if (G.player.ap < 1) { toast(t('noAp'), 'bad'); return; }
    const body = `
      <p class="ss-desc">${t('scoutHint')}</p>
      <div class="scout-list" id="cand-list">${candidateCards()}</div>
      <div style="display:flex;justify-content:flex-end;margin-top:10px">
        <button class="btn ghost" id="btn-search" style="padding:7px 12px"><span class="btn-txt"><b>${t('scoutRefresh')} · 40${t('gold')}</b></span></button>
      </div>`;
    const m = showModal({
      title: t('scoutTitle'), sub: t('scoutSub'), seal: '訪', body, size: 'wide',
      actions: [{ id: 'close', label: t('close'), cls: 'ghost', onClick: () => { closeModal(); renderGame(); } }]
    });
    bindCand(m);
    $('#btn-search', m).onclick = () => {
      const r = Game.scoutSearch();
      if (!r.ok) { toast(r.msg, 'bad'); return; }
      sfx('coin');
      $('#cand-list', m).innerHTML = candidateCards();
      bindCand(m);
      renderGame();
    };
  }

  function candidateCards() {
    const G = Game.G;
    if (!G.pool.length) return `<div class="ss-desc">${t('scoutEmpty')}</div>`;
    return G.pool.map(id => {
      const o = D.OFFICERS[id];
      const ds = Game.displayStats(id);
      const por = portraitOf(id);
      const err = Game.candidateError(id);
      const cost = Game.recruitCost(id);
      return `<div class="cand">
        <div class="cand-top">
          ${por ? `<img class="cand-por" src="${por}" alt="">` : `<div class="cand-por gen">${o.ko[0]}</div>`}
          <div class="cand-name">${pick({ ko: o.ko, en: o.en })}<small>${pick({ ko: o.titleKo, en: o.titleEn })}</small></div>
        </div>
        <div class="cand-stats">
          ${['war', 'lead', 'int', 'pol'].map(k => `<span>${t(k)}<b>${ds.known ? o[k] : (ds.s[k][0] + '~' + ds.s[k][1])}</b></span>`).join('')}
        </div>
        <div class="cand-foot" style="margin-bottom:4px">
          <span class="cost">${t('trait')} · ${G.player.stats.int >= 75 ? pick(D.TRAITS[o.trait] || { ko: '-', en: '-' }) : '???'}</span>
          <span class="cost">${t('potential')} · ${G.player.stats.int >= 75 ? (G.officerState[id].potential || Math.max(o.war, o.lead, o.int, o.pol)) : '??'}</span>
        </div>
        <div class="cand-foot">
          <span class="cost">${t('cost')} ${cost} ${t('gold')}</span>
          <button data-recruit="${id}" ${err || G.player.gold < cost ? 'disabled' : ''} title="${err || ''}">${t('recruit')}</button>
        </div>
      </div>`;
    }).join('');
  }
  function bindCand(m) {
    $$('[data-recruit]', m).forEach(b => b.onclick = () => {
      const r = Game.recruit(b.dataset.recruit);
      if (r.ok) { sfx('coin'); toast(r.msg, 'good'); } else { toast(r.msg, 'bad'); }
      $('#cand-list', m).innerHTML = candidateCards();
      bindCand(m);
      renderGame();
    });
  }

  /* ---------------- 전술 보드 ---------------- */
  function openTactics(targetId) {
    const G = Game.G;
    const tc = state.tactics;
    const target = targetId || null;
    let setup = null;
    if (target) setup = Game.battleSetup(target, tc);
    if (setup && !setup.ok) { toast(setup.msg, 'bad'); return; }
    const enemyTotal = target ? Game.G.cities[target].troops : 0;
    const body = `
      <div class="tactics-grid">
        <div>
          <h4 class="sec-label"><i>陣</i><span>${t('formation')}</span></h4>
          <div class="form-list">
            ${D.FORMATIONS.map(f => `<button class="form-opt ${tc.formation === f.id ? 'on' : ''}" data-form="${f.id}">
              <span class="fo-cn">${f.cn[0]}</span>
              <span><b>${pick({ ko: f.ko, en: f.en })}</b><small>${pick({ ko: f.descKo, en: f.descEn })}</small></span>
            </button>`).join('')}
          </div>
          <h4 class="sec-label" style="margin-top:14px"><i>勢</i><span>${t('posture')}</span></h4>
          <div class="form-list">
            ${D.POSTURES.map(p => `<button class="form-opt ${tc.posture === p.id ? 'on' : ''}" data-post="${p.id}">
              <span class="fo-cn">${{ attack: '攻', balance: '均', defend: '守' }[p.id]}</span>
              <span><b>${pick({ ko: p.ko, en: p.en })}</b><small>${pick({ ko: p.descKo, en: p.descEn })}</small></span>
            </button>`).join('')}
          </div>
        </div>
        <div>
          <div class="tac-preview"><canvas id="tac-canvas"></canvas></div>
          <div class="sq-list" style="margin-top:10px">
            ${Game.SQUAD_TYPES.map(k => {
              const sq = G.player.squads[k];
              const nm = { inf: t('squadInf'), cav: t('squadCav'), arch: t('squadArch'), strat: t('squadStrat') }[k];
              return `<div class="sq-item">
                <div class="sq-top"><i>${{ inf: '槍', cav: '騎', arch: '弓', strat: '策' }[k]}</i><b>${nm}</b><em>${fmt(sq.n)}</em></div>
                <div class="sq-prof"><i style="width:${sq.prof}%"></i></div>
                <div class="sq-off" style="display:flex;align-items:center;gap:6px;margin-top:5px">
                  <span>${t('assignOfficer')}</span>
                  <select data-assign="${k}" style="flex:1;background:#15161b;color:var(--paper);border:1px solid rgba(217,180,107,.3);border-radius:2px;padding:3px;font-size:10px">
                    <option value="">${t('unassigned')}</option>
                    ${G.player.officers.map(id => `<option value="${id}" ${G.player.assignments[k] === id ? 'selected' : ''}>${Game.offName(id)}</option>`).join('')}
                  </select>
                </div>
              </div>`;
            }).join('')}
          </div>
          ${target ? `<div class="tr-summary" style="margin-top:10px">
            <span>${t('enemy')}: <b>${fmt(enemyTotal)}</b></span>
            <span>${t('defense')}: <b>${Game.G.cities[target].def}</b></span>
            <span>${t('totalTroops')}: <b>${fmt(Game.armyTotal())}</b></span>
          </div>` : ''}
        </div>
      </div>`;
    const actions = [{ id: 'close', label: t('close'), cls: 'ghost', onClick: () => { closeModal(); renderGame(); } }];
    if (target) actions.push({ id: 'battle', label: t('toBattle'), cls: 'primary', onClick: () => startBattle(target) });
    const m = showModal({
      title: t('tacticsTitle'), sub: target ? Game.cityName(target) + ' · ' + t('march') : t('tacticsSub'), seal: '陣', body, size: 'wide', actions
    });
    $$('[data-form]', m).forEach(b => b.onclick = () => { state.tactics.formation = b.dataset.form; sfx('click'); closeModal(); openTactics(target); });
    $$('[data-post]', m).forEach(b => b.onclick = () => { state.tactics.posture = b.dataset.post; sfx('click'); closeModal(); openTactics(target); });
    $$('[data-assign]', m).forEach(sel => sel.onchange = () => {
      Game.assignOfficer(sel.dataset.assign, sel.value || null);
      sfx('click');
      closeModal(); openTactics(target);
    });
    drawTacticsPreview(target);
  }

  function drawTacticsPreview(targetId) {
    const cv = $('#tac-canvas');
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(200, rect.width * dpr); cv.height = cv.width * 9 / 16;
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    g.scale(dpr, dpr);
    const w = W / dpr, h = H / dpr;
    // field
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#3d4d2c'); grad.addColorStop(1, '#4b5c35');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.15)'; g.lineWidth = 1;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.beginPath(); g.moveTo(w / 2, 8); g.lineTo(w / 2, h - 8); g.strokeStyle = 'rgba(255,255,255,.12)'; g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) * 0.14, 0, 7); g.stroke();
    // own formation
    const form = state.tactics.formation;
    const posture = state.tactics.posture;
    const lineY = posture === 'attack' ? h * 0.64 : posture === 'defend' ? h * 0.84 : h * 0.74;
    const slots = {
      crane: { inf: [0.5, 0], cav: [0.16, -0.1], arch: [0.3, -0.16], strat: [0.5, -0.22] },
      fish: { inf: [0.5, 0], cav: [0.2, -0.12], arch: [0.42, -0.18], strat: [0.5, -0.28] },
      square: { inf: [0.5, -0.06], cav: [0.22, 0.1], arch: [0.5, -0.18], strat: [0.5, -0.27] },
      arrow: { inf: [0.5, 0], cav: [0.5, -0.14], arch: [0.34, -0.22], strat: [0.5, -0.3] },
      snake: { inf: [0.42, 0], cav: [0.62, -0.15], arch: [0.3, -0.15], strat: [0.52, -0.28] }
    }[form] || {};
    const G = Game.G;
    Game.SQUAD_TYPES.forEach((k, i) => {
      const s = slots[k] || [0.5, 0];
      const x = (s[0] + (i - 1.5) * 0.012) * w;
      const y = lineY + s[1] * h;
      g.save(); g.translate(x, y);
      g.fillStyle = 'rgba(63,127,214,.9)'; g.strokeStyle = '#cddfff'; g.lineWidth = 1;
      g.beginPath(); g.roundRect ? g.roundRect(-11, -7, 22, 14, 2) : g.rect(-11, -7, 22, 14); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.font = '600 8px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText({ inf: '槍', cav: '騎', arch: '弓', strat: '策' }[k], 0, 0);
      g.restore();
    });
    // enemy
    const eY = h * 0.2;
    ['inf', 'cav', 'arch'].forEach((k, i) => {
      const x = (0.36 + i * 0.14) * w, y = eY + (i % 2) * 10;
      g.fillStyle = 'rgba(178,63,52,.9)'; g.strokeStyle = '#ffb0a0';
      g.beginPath(); g.roundRect ? g.roundRect(x - 10, y - 6, 20, 12, 2) : g.rect(x - 10, y - 6, 20, 12); g.fill(); g.stroke();
    });
    g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '9px sans-serif'; g.textAlign = 'center';
    g.fillText('我軍', w * 0.5, lineY + h * 0.1);
    g.fillText('敵軍', w * 0.5, eY - 14);
  }

  /* ---------------- 조정 ---------------- */
  function openCourt() {
    const G = Game.G, p = G.player;
    const blocDef = [
      { id: 'war', name: t('blocWar'), desc: t('blocWarDesc') },
      { id: 'peace', name: t('blocPeace'), desc: t('blocPeaceDesc') },
      { id: 'loyal', name: t('blocLoyal'), desc: t('blocLoyalDesc') }
    ];
    const body = `
      <div class="trust-line"><span>${t('lordFavor')} <b>${Math.round(p.trust)}</b></span><span>${t('influence')} <b>${Math.round(p.influence)}</b></span><span>${t('merit')} <b>${fmt(p.merit)}</b></span></div>
      <div class="court-grid">
        <div>
          <h4 class="sec-label"><i>派</i><span>${t('blocs')}</span></h4>
          <div class="bloc-list">
            ${blocDef.map(b => `<div class="bloc">
              <div class="bloc-top"><b>${b.name}</b><em>${Math.round(p.blocFavor[b.id])} / 100</em></div>
              <div class="bar"><i style="width:${p.blocFavor[b.id]}%"></i></div>
              <small>${b.desc}</small>
              <div style="display:flex;gap:5px;margin-top:6px">
                <button class="tab" data-banquet="${b.id}" style="border:1px solid rgba(217,180,107,.25);border-radius:2px;padding:4px 8px">${t('banquet')} <b style="color:var(--gold)">80</b></button>
                <button class="tab" data-petition="${b.id}" style="border:1px solid rgba(217,180,107,.25);border-radius:2px;padding:4px 8px">${t('petition')}</button>
              </div>
            </div>`).join('')}
          </div>
        </div>
        <div>
          <h4 class="sec-label"><i>策</i><span>${t('courtTitle')}</span></h4>
          <div class="court-actions">
            <button data-court="deeds"><span>${t('reportDeeds')}<small>${t('reportDeedsDesc')}</small></span></button>
            <button data-court="rebel" class="danger" ${Game.canRebel() ? '' : 'disabled'}><span>${t('rebel')}<small>${t('rebelDesc')}</small></span></button>
            <button data-court="seonyang" class="danger" ${Game.canSeonyang() ? '' : 'disabled'}><span>${t('seonyang')}<small>${t('seonyangDesc')}</small></span></button>
          </div>
        </div>
      </div>`;
    const m = showModal({
      title: t('courtTitle'), sub: t('courtSub'), seal: '朝', body, size: 'wide',
      actions: [{ id: 'close', label: t('close'), cls: 'ghost', onClick: () => { closeModal(); renderGame(); } }]
    });
    $$('[data-banquet]', m).forEach(b => b.onclick = () => {
      const r = Game.banquet(b.dataset.banquet);
      if (!r.ok) { toast(r.msg, 'bad'); return; }
      sfx('coin'); toast(t('favor') + ' +' + r.gain, 'good');
      closeModal(); openCourt(); renderGame();
    });
    $$('[data-petition]', m).forEach(b => b.onclick = () => {
      const r = Game.petition(b.dataset.petition);
      if (!r.ok) { toast(r.msg, 'bad'); return; }
      sfx('click'); toast(t('influence') + ' +' + r.gain, 'good');
      closeModal(); openCourt(); renderGame();
    });
    $('[data-court="deeds"]', m).onclick = () => {
      const r = Game.reportDeeds();
      if (!r.ok) { toast(r.msg, 'bad'); return; }
      sfx('click'); toast(t('influence') + ' +' + r.gain, 'good');
      closeModal(); openCourt(); renderGame();
    };
    $('[data-court="rebel"]', m).onclick = () => confirmRebel();
    $('[data-court="seonyang"]', m).onclick = () => confirmSeonyang();
  }

  function confirmRebel() {
    showModal({
      title: t('rebel'), seal: '反', body: `<div class="event-box"><div class="event-cn">反</div><p class="event-body">${t('rebelConfirm')}</p></div>`,
      actions: [
        { id: 'no', label: t('cancel'), cls: 'ghost', onClick: closeModal },
        { id: 'yes', label: t('rebel'), cls: 'primary', onClick: () => {
          const setup = Game.battleSetupAnywhere ? null : null;
          closeModal();
          startRebellionBattle();
        } }
      ]
    });
  }

  function startRebellionBattle() {
    const G = Game.G;
    Game.startRebellion();
    const target = G.player.station;
    const enemyTroops = Math.round(Game.armyTotal() * 1.15 + 1500);
    const setup = {
      ok: true, target, defFac: G.player.fac, terrain: target, rebellion: true,
      playerSquads: Game.SQUAD_TYPES.map(k => ({ type: k, n: G.player.squads[k].n, prof: G.player.squads[k].prof, off: G.player.assignments[k] })),
      enemySquads: Game.SQUAD_TYPES.map((k, i) => {
        const loyal = Object.keys(D.OFFICERS).filter(id => D.OFFICERS[id].fac === G.player.fac && !G.player.officers.includes(id));
        const offId = i === 0 ? D.FACTIONS[G.player.fac].lord : (loyal[i] || loyal[0] || null);
        return { type: k, n: Math.round(enemyTroops * { inf: 0.45, cav: 0.22, arch: 0.28, strat: 0.05 }[k]), off: offId, prof: 55 };
      }),
      formation: state.tactics.formation, posture: state.tactics.posture, defense: 6,
      commander: { name: G.player.name, nameEn: G.player.nameEn, portrait: G.player.portrait, stats: G.player.stats, trait: G.player.trait },
      vsName: Game.facName(G.player.fac), vsNameEn: Game.facName(G.player.fac), rebel: true
    };
    launchBattle(setup);
  }

  function confirmSeonyang() {
    showModal({
      title: t('seonyang'), seal: '禪', body: `<div class="event-box"><div class="event-cn">禪</div><p class="event-body">${t('seonyangConfirm')}</p></div>`,
      actions: [
        { id: 'no', label: t('cancel'), cls: 'ghost', onClick: closeModal },
        { id: 'yes', label: t('seonyang'), cls: 'primary', onClick: () => {
          const r = Game.completeSeonyang();
          if (r.ok) { sfx('gong'); closeModal(); showEnding('lord'); }
        } }
      ]
    });
  }

  /* ---------------- 부대 ---------------- */
  function openRoster() {
    const G = Game.G, p = G.player;
    const body = `
      <p class="ss-desc">${t('rosterSub')}</p>
      <div class="roster-list">
        <div class="ro-row" style="border-color:rgba(217,180,107,.45)">
          ${p.portrait ? `<img class="ro-por" src="assets/${p.portrait}.webp" alt="">` : `<div class="ro-por gen">${p.name[0]}</div>`}
          <div class="ro-main">
            <div class="ro-name">${p.name}<small>${t('playerCard')} · ${pick(D.RANKS[p.rank])}</small></div>
            <div class="ro-sub"><span>${t('war')} ${p.stats.war}</span><span>${t('lead')} ${p.stats.lead}</span><span>${t('int')} ${p.stats.int}</span><span>${t('pol')} ${p.stats.pol}</span></div>
          </div>
          <div class="ro-squad">
            <select data-assign="inf"><option value="">${t('unassigned')}</option>${p.officers.map(id => `<option value="${id}" ${p.assignments.inf === id ? 'selected' : ''}>${Game.offName(id)}</option>`).join('')}</select>
          </div>
        </div>
        ${p.officers.map(id => {
          const o = D.OFFICERS[id], st = G.officerState[id];
          const por = portraitOf(id);
          const cur = Game.SQUAD_TYPES.find(k => p.assignments[k] === id) || '';
          return `<div class="ro-row">
            ${por ? `<img class="ro-por" src="${por}" alt="">` : `<div class="ro-por gen">${o.ko[0]}</div>`}
            <div class="ro-main">
              <div class="ro-name">${Game.offName(id)}<small>${pick({ ko: o.titleKo, en: o.titleEn })}</small></div>
              <div class="ro-sub"><span>${t('war')} ${o.war}</span><span>${t('lead')} ${o.lead}</span><span>${t('int')} ${o.int}</span><span>${t('loyaltyShort')} ${Math.round(st.loyalty)}</span><span>${t('morale')} ${Math.round(st.morale)}</span>${st.injury ? `<span style="color:#d99e93">${t('injured')}</span>` : ''}</div>
              <div class="ro-sub"><span>${t('trait')} <b style="color:var(--gold)">${pick(D.TRAITS[o.trait] || { ko: '-', en: '-' })}</b></span><span>${t('potential')} <b style="color:var(--paper-dim)">${st.potential || Math.max(o.war, o.lead, o.int, o.pol)}</b></span><span>${t('exp')} ${Math.round(st.exp)}/100</span></div>
            </div>
            <div class="ro-squad">
              <select data-assign="${cur || 'none'}" data-off="${id}">
                <option value="">${t('unassigned')}</option>
                ${Game.SQUAD_TYPES.map(k => `<option value="${k}" ${cur === k ? 'selected' : ''}>${{ inf: t('squadInf'), cav: t('squadCav'), arch: t('squadArch'), strat: t('squadStrat') }[k]}</option>`).join('')}
              </select>
            </div>
            <button class="ro-x" data-dismiss="${id}">✕</button>
          </div>`;
        }).join('')}
      </div>
      <div class="tr-summary" style="margin-top:10px">
        <span>${t('officerCount', { n: p.officers.length, max: Game.officerCap() })}</span>
        <span>${t('salaryTotal')}: <b>${fmt(Game.salaryTotal())} ${t('gold')}</b></span>
        <span>${t('troopCap')}: <b>${fmt(Game.troopCap())}</b></span>
      </div>`;
    const m = showModal({
      title: t('rosterTitle'), sub: t('rosterSub'), seal: '將', body, size: 'wide',
      actions: [{ id: 'close', label: t('close'), cls: 'ghost', onClick: () => { closeModal(); renderGame(); } }]
    });
    $$('[data-assign]', m).forEach(sel => sel.onchange = () => {
      const off = sel.dataset.off;
      const k = sel.value;
      if (off) {
        Game.SQUAD_TYPES.forEach(s => { if (Game.G.player.assignments[s] === off) Game.G.player.assignments[s] = null; });
        if (k) Game.assignOfficer(k, off);
      } else {
        Game.assignOfficer('inf', sel.value || null);
      }
      sfx('click');
      closeModal(); openRoster(); renderGame();
    });
    $$('[data-dismiss]', m).forEach(b => b.onclick = () => {
      const id = b.dataset.dismiss;
      if (confirm(t('dismissConfirm', { name: Game.offName(id) }))) {
        Game.removeOfficer(id);
        closeModal(); openRoster(); renderGame();
      }
    });
  }

  /* ---------------- 출진 / 군정 ---------------- */
  function openMarchTargets() {
    const G = Game.G;
    const targets = D.CITIES.filter(c => G.cities[c.id].owner !== G.player.fac && Game.isAdj(G.player.station, c.id));
    const body = targets.length ? `
      <p class="ss-desc">${t('marchTargetsHint')}</p>
      <div class="roster-list">
        ${targets.map(c => {
          const st = G.cities[c.id], fac = D.FACTIONS[st.owner];
          return `<div class="ro-row">
            <div class="ro-main">
              <div class="ro-name">${pick({ ko: c.ko, en: c.en })}<small style="color:${fac.color}">${Game.facShort(st.owner)}</small></div>
              <div class="ro-sub"><span>${t('troops')} ${fmt(st.troops)}</span><span>${t('defense')} ${st.def}</span><span>${pick(D.REGIONS[c.region])}</span></div>
            </div>
            <button class="btn-sm" data-march="${c.id}" style="padding:7px 14px;border:1px solid rgba(217,180,107,.45);border-radius:2px;font-size:10.5px">${t('march')}</button>
          </div>`;
        }).join('')}
      </div>` : `<p class="ss-desc">${t('noMarchTargets')}</p>`;
    const m = showModal({
      title: t('marchTargets'), sub: Game.cityName(G.player.station), seal: '軍', body,
      actions: [{ id: 'close', label: t('close'), cls: 'ghost', onClick: closeModal }]
    });
    $$('[data-march]', m).forEach(btn => btn.onclick = () => { const id = btn.dataset.march; closeModal(); openTactics(id); });
  }

  function openLogistics() {
    const G = Game.G, p = G.player;
    const body = `
      <p class="ss-desc">${t('logisticsSub')}</p>
      <div class="report-nums">
        <div class="rn"><span>${t('troops')}</span><b>${fmt(Game.armyTotal())}/${fmt(Game.troopCap())}</b></div>
        <div class="rn"><span>${t('gold')}</span><b>${fmt(p.gold)}</b></div>
        <div class="rn"><span>${t('food')}</span><b>${fmt(G.cities[p.station].food)}</b></div>
        <div class="rn"><span>${t('ap')}</span><b>${p.ap}</b></div>
      </div>
      <div class="court-actions" style="margin-top:10px">
        <button data-logi="supply"><span>${t('actSupply')}<small>${t('supplyHint')}</small></span></button>
        <button data-logi="rest"><span>${t('actRest')}<small>${t('restHint')}</small></span></button>
      </div>
      <div class="prof-bars" style="margin-top:14px">
        ${Game.SQUAD_TYPES.map(k => `<div class="pb"><span>${{ inf: t('squadInf'), cav: t('squadCav'), arch: t('squadArch'), strat: t('squadStrat') }[k]}</span><div class="bar"><i style="width:${G.player.squads[k].prof}%"></i></div><b>${Math.round(G.player.squads[k].prof)}</b></div>`).join('')}
      </div>`;
    const m = showModal({
      title: t('actLogistics'), seal: '補', body,
      actions: [{ id: 'close', label: t('close'), cls: 'ghost', onClick: closeModal }]
    });
    $('[data-logi="supply"]', m).onclick = () => {
      const r = Game.supplyTroops();
      if (!r.ok) { toast(r.msg, 'bad'); return; }
      Game.G.flags.suppliedThisTurn = true;
      sfx('coin'); toast(`+${fmt(r.add)} · ${t('actSupply')}`, 'good');
      closeModal(); renderGame(); openLogistics();
    };
    $('[data-logi="rest"]', m).onclick = () => {
      const r = Game.restTroops();
      if (!r.ok) { toast(r.msg, 'bad'); return; }
      sfx('click'); toast(t('actRest'), 'good');
      closeModal(); renderGame(); openLogistics();
    };
  }

  /* ---------------- 턴 종료 ---------------- */
  function openEndTurn() {
    const G = Game.G;
    if (G.flags.rebelPending) return;
    const rep = Game.endTurn();
    const body = `
      <div class="report-nums">
        <div class="rn"><span>${t('stipend')}</span><b>+${fmt(rep.income)}</b></div>
        <div class="rn"><span>${t('salaryPaid')}</span><b>−${fmt(rep.salary)}</b></div>
        <div class="rn"><span>${t('replenish')}</span><b>+${fmt(rep.replenish)}</b></div>
        <div class="rn"><span>${t('ap')}</span><b>3</b></div>
      </div>
      ${rep.unpaid ? `<p class="ss-desc" style="color:#d99e93">${t('unpaid')}</p>` : ''}
      ${rep.order ? `<div class="feed-item ${rep.order.status === 'complete' ? 'good' : 'bad'}" style="margin-bottom:10px">${rep.order.status === 'complete' ? t('orderComplete') + ` · ${t('meritGain')} +${rep.order.merit} · +${rep.order.gold}${t('gold')}` : t('orderFailed')}</div>` : ''}
      <div class="rank-title">${t('worldNews')}</div>
      <div class="feed">${(rep.world || []).filter(Boolean).map(n => `<div class="feed-item">${renderLogText(n)}</div>`).join('') || `<div class="feed-item">${t('noOrder')}</div>`}</div>`;
    sfx('drum');
    const actions = [{ id: 'next', label: t('turnEndBtn'), cls: 'primary', onClick: () => { closeModal(); afterTurnEnd(); } }];
    showModal({ title: t('monthlyReport'), sub: Game.dateStr(), seal: '報', body, actions });
  }

  function afterTurnEnd() {
    const G = Game.G;
    if (G.pendingEvent) {
      showEvent(G.pendingEvent);
    } else {
      renderGame();
      toast(t('newOrder'), 'good');
      if (G.flags.pendingPromotion) showPromotion();
    }
  }

  function showEvent(ev) {
    const body = `<div class="event-box">
      <div class="event-cn">變</div>
      <div class="event-title">${pick({ ko: ev.titleKo, en: ev.titleEn })}</div>
      <p class="event-body">${pick({ ko: ev.bodyKo, en: ev.bodyEn })}</p>
      <div class="event-choices">
        ${ev.choices.map((c, i) => `<button data-evi="${i}">${pick({ ko: c.ko, en: c.en })}</button>`).join('')}
      </div>
    </div>`;
    const m = showModal({ title: t('eventTitle'), seal: '變', body, sticky: true, noClose: true });
    $$('[data-evi]', m).forEach(b => b.onclick = () => {
      const out = Game.applyEventChoice(ev, Number(b.dataset.evi));
      sfx('click');
      closeModal();
      const msgs = [];
      if (out.gold) msgs.push(`${t('gold')} ${out.gold > 0 ? '+' : ''}${out.gold}`);
      if (out.merit) msgs.push(`${t('merit')} +${out.merit}`);
      if (out.fame) msgs.push(`${t('fame')} ${out.fame > 0 ? '+' : ''}${out.fame}`);
      if (out.duel) msgs.push(out.duel === 'win' ? t('duelWin') : t('duelLose'));
      if (out.recruit) msgs.push(t('recruited') + ' — ' + Game.offName(out.recruit));
      if (msgs.length) toast(msgs.join(' · '), 'good');
      renderGame();
      if (Game.G.flags.pendingPromotion) showPromotion();
    });
  }

  function showPromotion() {
    const G = Game.G;
    const rank = G.player.rank;
    G.flags.pendingPromotion = false;
    const r = D.RANKS[rank];
    sfx('promote');
    showModal({
      title: t('promotion'), seal: '昇', sticky: true, noClose: true,
      body: `<div class="promo">
        <div class="promo-seal"><span>${r.cn}</span></div>
        <h4>${pick(r)}</h4>
        <p>${t('promotionBody', { rank: pick(r) })}</p>
        <div class="perks">${t('promotionPerk', { cap: fmt(r.troops), slots: r.officers, inf: r.influence })}</div>
      </div>`,
      actions: [{ id: 'ok', label: t('continueBtn'), cls: 'primary', onClick: () => { closeModal(); renderGame(); } }]
    });
  }

  /* ---------------- 저장 ---------------- */
  function openSave() {
    const slots = ['auto', '1', '2', '3'];
    const body = `<div class="roster-list">
      ${slots.map(s => {
        const has = Game.hasSave(s);
        let meta = t('emptySlot');
        if (has) {
          try {
            const g = JSON.parse(localStorage.getItem('tkc_v1_' + s));
            meta = `${Game.rankName(g.player.rank)} · ${pick(D.FACTIONS[g.player.fac])} · ${t('dateLabel', { y: g.y, m: g.m })}`;
          } catch (e) { }
        }
        return `<div class="ro-row">
          <div class="ro-main"><div class="ro-name">${s === 'auto' ? t('autoSlot') : t('slot', { n: s })}</div><div class="ro-sub"><span>${meta}</span></div></div>
          ${has ? `<button class="btn-sm" data-load="${s}" style="padding:6px 10px;border:1px solid rgba(217,180,107,.35);border-radius:2px;font-size:10px">${t('load')}</button>` : ''}
          ${s !== 'auto' ? `<button class="btn-sm" data-save="${s}" style="padding:6px 10px;border:1px solid rgba(217,180,107,.35);border-radius:2px;font-size:10px">${t('save')}</button>` : ''}
          ${has && s !== 'auto' ? `<button class="ro-x" data-del="${s}">✕</button>` : ''}
        </div>`;
      }).join('')}
    </div>`;
    const m = showModal({
      title: t('saveTitle'), seal: '史', body, size: 'narrow',
      actions: [{ id: 'close', label: t('close'), cls: 'ghost', onClick: closeModal }]
    });
    $$('[data-save]', m).forEach(b => b.onclick = () => {
      Game.saveGame(b.dataset.save); sfx('click'); toast(t('saved'), 'good'); closeModal(); openSave();
    });
    $$('[data-load]', m).forEach(b => b.onclick = () => {
      if (!confirm(t('loadConfirm'))) return;
      const g = Game.loadGame(b.dataset.load);
      if (g) { closeModal(); enterGame(); toast(t('loaded'), 'good'); }
    });
    $$('[data-del]', m).forEach(b => b.onclick = () => { Game.deleteSave(b.dataset.del); closeModal(); openSave(); });
  }

  /* ---------------- 도움말 ---------------- */
  function openHelp() {
    showModal({
      title: t('helpTitle'), seal: '?' , size: 'wide',
      body: `<div style="font-size:12px;line-height:1.85;color:#c8bfae">${t('helpBody')}</div>
        <h4 class="sec-label" style="margin-top:16px"><i>戰</i><span>${t('tipsTitle')}</span></h4>
        <div style="font-size:11.5px;line-height:1.9;color:#b8af9f">${t('tipsBody')}</div>`,
      actions: [{ id: 'ok', label: t('ok'), cls: 'primary', onClick: closeModal }]
    });
  }

  /* ============================================================
     전투
     ============================================================ */
  function startBattle(targetId) {
    const setup = Game.battleSetup(targetId, state.tactics);
    if (!setup.ok) { toast(setup.msg, 'bad'); return; }
    closeModal();
    launchBattle(setup);
  }

  function launchBattle(setup) {
    if (state.battle) { try { state.battle.stop(); } catch (e) { } state.battle = null; }
    showScreen('battle');
    if (state.sound) A.music('battle');
    const cv = $('#battle-canvas');
    cv.width = cv.clientWidth; cv.height = cv.clientHeight;
    $('#bt-city').textContent = Game.cityName(setup.target);
    $('#bt-time').textContent = '00:00';
    $('#bt-pause').textContent = 'Ⅱ';
    $('#bt-speed').textContent = '1×';
    $('#battle-log').innerHTML = '';
    $('#battle-status').innerHTML = '';
    $('#bt-objective').textContent = setup.rebellion ? t('rebelTitle') : (t('march') + ' · ' + Game.facShort(setup.defFac));
    const enemyName = setup.enemySquads.find(s => s.off) ? Game.offName(setup.enemySquads.find(s => s.off).off) : Game.facShort(setup.defFac);
    const intro = $('#battle-intro');
    intro.classList.remove('gone');
    intro.innerHTML = `
      <div class="bi-title">${pick({ ko: '合戰', en: 'BATTLE' })}</div>
      <div class="bi-sub">${Game.cityName(setup.target)} · ${Game.dateStr()}</div>
      <div class="bi-vs">
        <div class="bi-side"><small>${t('ally').toUpperCase()}</small><b>${Game.G.player.name}</b></div>
        <div class="x">VS</div>
        <div class="bi-side"><small>${t('enemy').toUpperCase()}</small><b>${enemyName}</b></div>
      </div>
      <div class="bi-hint">${t('battleReady')} · ${t('selectUnit')}</div>`;
    const battle = TKC.Battle.createBattle(cv, setup, {
      onEnd: (result) => onBattleEnd(result, setup),
      onDuel: (d) => showDuel(d, setup),
      onFlash: (text, kind) => flashBattle(text, kind),
      onRout: () => { }
    });
    state.battle = battle;
    battle.onResize();
    battle.start();
    battle.togglePause(true);
    setTimeout(() => {
      intro.classList.add('gone');
      battle.togglePause(false);
      sfx('horn');
    }, 1600);
    bindBattleUI();
    startBattleHud();
  }

  let battleHudTimer = null;
  function startBattleHud() {
    stopBattleHud();
    battleHudTimer = setInterval(() => {
      const b = state.battle;
      if (!b || state.screen !== 'battle') return;
      const s = b.snapshot();
      const mm = Math.floor(s.time / 60).toString().padStart(2, '0');
      const ss = Math.floor(s.time % 60).toString().padStart(2, '0');
      $('#bt-time').textContent = mm + ':' + ss;
      $$('.battle-bottom .cmd').forEach(btn => {
        const cmd = btn.dataset.cmd;
        let cd = s.cds[cmd] || 0;
        const em = $('em', btn);
        if (em) {
          if (cmd === 'fire') em.textContent = s.fireCharges;
          else if (cd > 0) em.textContent = Math.ceil(cd);
          else em.textContent = '';
        }
        btn.classList.toggle('cool', cd > 0 || (cmd === 'fire' && s.fireCharges <= 0) || (cmd === 'duel' && false));
      });
      if (s.selected) {
        const u = s.units.find(x => x.id === s.selected);
        if (u) $('#battle-hint').textContent = `${u.offName || ''} · ${Math.round(u.n)} · ${t('morale')} ${u.morale}`;
      } else {
        $('#battle-hint').textContent = t('selectUnit');
      }
      const lg = $('#battle-log');
      if (lg) lg.innerHTML = (s.log || []).slice(-4).map(l => `<div class="bl-item">${Math.floor(l.t / 60)}:${String(Math.floor(l.t % 60)).padStart(2, '0')} ${l.text}</div>`).join('');
      const st = $('#battle-status');
      if (st) {
        const nm = { inf: t('squadInf'), cav: t('squadCav'), arch: t('squadArch'), strat: t('squadStrat') };
        st.innerHTML = s.units.filter(u => u.side === 'player').map(u =>
          `<div class="bs-item">${nm[u.type]} <b>${Math.round(u.n)}</b><div class="bs-bar"><i style="width:${u.morale}%;background:${u.morale > 55 ? '#6fd18a' : u.morale > 25 ? '#e8c25c' : '#e0604f'}"></i></div></div>`
        ).join('');
      }
    }, 220);
  }
  function stopBattleHud() { if (battleHudTimer) { clearInterval(battleHudTimer); battleHudTimer = null; } }

  function bindBattleUI() {
    const cv = $('#battle-canvas');
    cv.onpointerdown = (e) => {
      const b = state.battle;
      if (!b || b.ended) return;
      const r = b.clickAt(e.clientX, e.clientY);
      if (r && r.action === 'select') sfx('click');
      if (r && r.action === 'attack') { sfx('sword'); flashBattle(t('charge'), 'cmd'); }
    };
    $$('.battle-bottom .cmd').forEach(btn => {
      btn.onclick = () => {
        const b = state.battle;
        if (!b) return;
        const ok = b.command(btn.dataset.cmd);
        if (ok) {
          if (btn.dataset.cmd === 'fire') sfx('drum');
          else if (btn.dataset.cmd === 'retreat') sfx('drum');
          else sfx('horn');
        }
      };
    });
    $('#bt-pause').onclick = () => {
      const b = state.battle;
      if (!b) return;
      const p = b.togglePause();
      $('#bt-pause').textContent = p ? '▶' : 'Ⅱ';
    };
    const speeds = [1, 2, 3];
    let si = 0;
    $('#bt-speed').onclick = () => {
      const b = state.battle;
      if (!b) return;
      si = (si + 1) % speeds.length;
      b.setSpeed(speeds[si]);
      $('#bt-speed').textContent = speeds[si] + '×';
    };
    window.addEventListener('resize', () => { if (state.battle) state.battle.onResize(); });
  }

  function flashBattle(text, kind) {
    const el = $('#battle-flash');
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  function showDuel(d, setup) {
    const ov = $('#duel-overlay');
    const porOf = (id) => {
      const o = id ? D.OFFICERS[id] : null;
      return o && o.portrait ? 'assets/' + o.portrait + '.webp' : (Game.G.player.portrait ? 'assets/' + Game.G.player.portrait + '.webp' : '');
    };
    const pPor = porOf(d.pOff);
    const ePor = porOf(d.eOff);
    ov.classList.remove('hidden');
    ov.innerHTML = `
      <div class="duel-side l" style="background-image:url('${pPor}')"></div>
      <div class="duel-mid">
        <div class="dvs">一騎討</div>
        <div class="dname">${d.pName || ''} <span style="color:var(--gold)">·</span> ${d.eName || ''}</div>
        <div class="dres" style="color:${d.win ? 'var(--gold-2)' : '#e09a8d'}">${d.win ? t('duelWin') : t('duelLose')}</div>
      </div>
      <div class="duel-side r" style="background-image:url('${ePor}')"></div>`;
    sfx('sword');
    setTimeout(() => { ov.classList.add('hidden'); }, 2100);
  }

  function onBattleEnd(result, setup) {
    stopBattleHud();
    const b = state.battle;
    if (b) b.running = false;
    const applied = Game.resolveBattle(result, setup);
    if (setup.rebellion) {
      Game.completeRebellion(result.win);
      if (!result.win) { showEnding('fall'); return; }
    }
    if (result.win) sfx('gong'); else sfx('drum');
    const sqName = { inf: t('squadInf'), cav: t('squadCav'), arch: t('squadArch'), strat: t('squadStrat') };
    const body = `
      <div class="report-head">
        <div class="report-verdict ${result.win ? 'win' : 'lose'}">${result.win ? t('victory') : t('defeat')}</div>
      </div>
      <div class="report-nums">
        <div class="rn"><span>${t('casualty')}</span><b>${fmt(result.playerLoss)}</b></div>
        <div class="rn"><span>${t('enemyLoss')}</span><b>${fmt(result.enemyLoss)}</b></div>
        <div class="rn"><span>${t('meritGain')}</span><b>+${applied.merit}</b></div>
        <div class="rn"><span>${t('spoils')}</span><b>+${applied.gold}</b></div>
      </div>
      ${applied.captured ? `<div class="feed-item good" style="margin-bottom:10px">${t('cityCaptured')} — ${Game.cityName(setup.target)}</div>` : ''}
      <div class="rank-title">${t('reportSub')}</div>
      <div class="sq-report">
        ${result.squads.map(s => `<div class="sqr"><span class="rt ${s.rating}">${s.rating}</span><b>${sqName[s.type]}</b><span style="color:var(--muted)">${s.offName || ''}</span><em>${t('contribution')} ${fmt(s.dmg)} · ${t('casualty')} ${fmt(s.loss)}</em></div>`).join('')}
      </div>
      ${result.duels ? `<p class="ss-desc" style="margin-top:10px">${t('duelStart')} × ${result.duels}</p>` : ''}`;
    showModal({
      title: t('reportTitle'), sub: Game.cityName(setup.target), seal: result.win ? '勝' : '敗', body, size: 'wide', sticky: true,
      actions: [{ id: 'ok', label: t('toCampaign'), cls: 'primary', onClick: () => {
        closeModal();
        if (state.battle) { try { state.battle.stop(); } catch (e) { } }
        const g = Game.G;
        const ending = Game.checkEnding();
        if (ending) { showEnding(ending); return; }
        if (g.flags.pendingPromotion) {
          showScreen('game');
          if (state.sound) A.music('campaign');
          renderGame();
          showPromotion();
        } else {
          showScreen('game');
          if (state.sound) A.music('campaign');
          renderGame();
        }
      } }]
    });
    setTimeout(() => {
      if (applied.promotion != null) { Game.G.flags.pendingPromotion = true; }
    }, 10);
  }

  /* ---------------- 엔딩 ---------------- */
  function showEnding(kind) {
    const G = Game.G;
    const map = {
      unify: { title: t('endingUnify'), body: t('endingUnifyBody'), cn: '統' },
      lord: { title: t('endingLord'), body: t('endingLordBody'), cn: '霸' },
      fall: { title: t('endingFall'), body: t('endingFallBody'), cn: '終' }
    }[kind] || { title: t('endingFall'), body: t('endingFallBody'), cn: '終' };
    sfx('gong');
    showModal({
      title: t('epilogue'), seal: '史', sticky: true, noClose: true, size: 'narrow',
      body: `<div class="ending">
        <div class="ed-cn">${map.cn}</div>
        <h3>${map.title}</h3>
        <p>${map.body}</p>
        <div class="ed-stats">${t('endingStats', { turns: G.turn, battles: G.stats.battles, wins: G.stats.wins })}</div>
      </div>`,
      actions: [
        { id: 'again', label: t('playAgain'), onClick: () => { closeModal(); renderSetup(); } },
        ...(kind === 'lord' ? [{ id: 'keep', label: t('keepPlaying'), cls: 'primary', onClick: () => { closeModal(); renderGame(); } }] : [])
      ]
    });
  }

  /* ---------------- 이벤트 바인딩 ---------------- */
  function bindGlobal() {
    $('#btn-lang').onclick = () => toggleLang();
    $('#btn-lang2').onclick = () => toggleLang();
    const toggleSound = () => {
      state.sound = !state.sound;
      A.setEnabled(state.sound);
      if (state.sound && state.screen === 'title') A.music('title');
      try { localStorage.setItem('tkc_pref_sound', state.sound ? '1' : '0'); } catch (e) { }
      applyStatic();
      toast(state.sound ? '♪ ON' : '♪ OFF');
    };
    $('#btn-sound').onclick = toggleSound;
    $('#btn-sound2').onclick = toggleSound;
    $('#btn-new').onclick = () => { state.setup = { fac: 'wei', hero: null, custom: false, portrait: 'novice-a', name: '', stats: { war: 58, lead: 62, int: 52, pol: 48 }, points: 20, trait: 'none' }; renderSetup(); };
    $('#btn-continue').onclick = () => {
      const g = Game.loadGame('auto');
      if (g) { enterGame(); toast(t('loaded'), 'good'); }
      else toast(t('noSave'), 'bad');
    };
    $('#btn-help').onclick = openHelp;
    $('#btn-setup-back').onclick = () => { showScreen('title'); renderTitle(); };

    $('#btn-training').onclick = openTraining;
    $('#btn-scout').onclick = openScout;
    $('#btn-tactics').onclick = () => openTactics(null);
    $('#btn-roster').onclick = openRoster;
    $('#btn-court').onclick = openCourt;
    $('#btn-march').onclick = openMarchTargets;
    $('#btn-logistics').onclick = openLogistics;
    $('#btn-endturn').onclick = openEndTurn;
    $('#btn-save').onclick = openSave;
    $('#btn-help2').onclick = openHelp;

    $$('.tab').forEach(b => b.onclick = () => { state.tab = b.dataset.tab; renderTab(); });

    const cv = $('#map');
    cv.addEventListener('click', mapClick);
    window.addEventListener('resize', () => { if (state.screen === 'game') drawMap(); });
    document.addEventListener('pointerdown', () => { try { A.resume(); } catch (e) { } }, { once: true });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { if ($('#layer').classList.contains('on')) closeModal(); }
    });
  }

  function toggleLang() {
    const next = I.getLang() === 'ko' ? 'en' : 'ko';
    state.lang = next;
    I.setLang(next);
    try { localStorage.setItem('tkc_pref_lang', next); } catch (e) { }
    applyStatic();
    if (state.screen === 'title') renderTitle();
    else if (state.screen === 'setup') renderSetup();
    else if (state.screen === 'game') { renderGame(); }
    else if (state.screen === 'battle') { /* battle HUD text stays until end */ }
    toast(next === 'ko' ? '한국어' : 'English');
  }

  /* ---------------- 부트 ---------------- */
  function boot() {
    try {
      const l = localStorage.getItem('tkc_pref_lang');
      if (l) { I.setLang(l); state.lang = l; }
      const s = localStorage.getItem('tkc_pref_sound');
      if (s === '0') { state.sound = false; A.setEnabled(false); }
    } catch (e) { }
    bindGlobal();
    renderTitle();
  }

  TKC.UI = { boot, state, renderGame, startBattle, showEnding, toast };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.TKC);
