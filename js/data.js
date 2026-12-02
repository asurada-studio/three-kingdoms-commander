/* ============================================================
   삼국지 장수제 · THREE KINGDOMS: COMMANDER
   data.js — 세력 · 거점 · 장수 · 계급 · 진형 · 훈련 · 특성 · 사건
   ============================================================ */
window.TKC = window.TKC || {};
(function (TKC) {
  'use strict';

  /* ----------------------------- 세력 ----------------------------- */
  const FACTIONS = {
    wei:  { id:'wei',  ko:'위', en:'Wei',  fullKo:'위나라', fullEn:'Wei', color:'#4f7fd0', accent:'#a9c6ff', lord:'cao_cao',  capital:'xuchang',  creedKo:'천하의 패권', creedEn:'Hegemony of the realm',
      descKo:'천자를 끼고 중원을 호령하는 최강 세력. 허창에는 영웅과 책사가 모여든다.', descEn:'The mightiest power, commanding the plains with the emperor in hand. Heroes and strategists gather at Xuchang.' },
    shu:  { id:'shu',  ko:'촉', en:'Shu',  fullKo:'촉한',   fullEn:'Shu-Han', color:'#35a06a', accent:'#9fe3c0', lord:'liu_bei', capital:'chengdu', creedKo:'한실의 부흥', creedEn:'Restore the Han',
      descKo:'한실 부흥의 뜻을 품은 유비군. 성도의 험준한 지형이 든든한 방패가 된다.', descEn:'Liu Bei\'s host, sworn to restore the Han. The rugged terrain of Chengdu is their shield.' },
    wu:   { id:'wu',   ko:'오', en:'Wu',   fullKo:'오나라', fullEn:'Wu', color:'#c1493c', accent:'#ffb0a4', lord:'sun_quan',capital:'jianye',  creedKo:'강동의 패업', creedEn:'Dominion of the East',
      descKo:'장강을 지배하는 강동의 호족 연합. 풍부한 물자와 수군의 힘이 강하다.', descEn:'A league of Jiangdong clans ruling the great river. Rich in goods and strong at sea.' },
    lu:   { id:'lu',   ko:'여포군', en:'Lu Bu', fullKo:'여포군', fullEn:'Lu Bu Forces', color:'#8a5cd0', accent:'#d5bdff', lord:'lv_bu', capital:'xiapi', creedKo:'무력이 곧 천하', creedEn:'The strongest rule',
      descKo:'천하무적 여포가 이끄는 무장 집단. 싸움은 강하지만 내정과 신뢰가 약하다.', descEn:'Lu Bu\'s band of warriors. Unmatched in battle, weak in governance and trust.' },
    yuan: { id:'yuan', ko:'하북', en:'Hebei', fullKo:'원소군', fullEn:'Yuan Shao Forces', color:'#c8a227', accent:'#ffe49a', lord:'yuan_shao', capital:'ye', creedKo:'명문의 위엄', creedEn:'Prestige of the noble',
      descKo:'사세삼공의 명문 원소군. 하북의 막강한 병력과 물자를 갖추었다.', descEn:'Yuan Shao\'s prestigious host, holding the immense manpower and wealth of Hebei.' },
    han:  { id:'han',  ko:'군벌', en:'Warlords', fullKo:'지방 군벌', fullEn:'Local Warlords', color:'#8a8f99', accent:'#cfd4dd', lord:null, capital:null, creedKo:'난세의 군웅', creedEn:'Warlords of chaos' }
  };

  /* ----------------------------- 거점 ----------------------------- */
  // x,y = 1000 x 620 기준 전략 지도 좌표
  const CITIES = [
    { id:'beiping',  ko:'북평', en:'Beiping',  x:840, y:118, region:'hebei',   adj:['nanpi'],                          owner:'yuan', troops:7000,  def:5, food:60, commerce:38 },
    { id:'nanpi',    ko:'남피', en:'Nanpi',    x:722, y:182, region:'hebei',   adj:['beiping','ye','xiapi'],           owner:'yuan', troops:10000, def:6, food:66, commerce:44 },
    { id:'ye',       ko:'업',   en:'Ye',       x:640, y:258, region:'hebei',   adj:['nanpi','luoyang','xuchang'],      owner:'yuan', troops:19000, def:8, food:88, commerce:70 },
    { id:'luoyang',  ko:'낙양', en:'Luoyang',  x:452, y:316, region:'zhongyuan',adj:['ye','xuchang','changan','xiangyang'], owner:'wei', troops:11000, def:7, food:74, commerce:80 },
    { id:'xuchang',  ko:'허창', en:'Xuchang',  x:540, y:384, region:'zhongyuan',adj:['ye','luoyang','xiaopei','xiangyang'], owner:'wei', troops:16000, def:8, food:82, commerce:76 },
    { id:'changan',  ko:'장안', en:"Chang'an", x:300, y:288, region:'guanzhong',adj:['luoyang','wuwei','hanzhong'],      owner:'wei', troops:9000,  def:7, food:70, commerce:64 },
    { id:'wuwei',    ko:'무위', en:'Wuwei',    x:176, y:220, region:'guanzhong',adj:['changan','hanzhong'],              owner:'han', troops:6000,  def:5, food:48, commerce:30, governor:'ma_teng' },
    { id:'hanzhong', ko:'한중', en:'Hanzhong', x:250, y:416, region:'xishu',   adj:['changan','wuwei','chengdu','xiangyang'], owner:'shu', troops:8000, def:8, food:62, commerce:42 },
    { id:'chengdu',  ko:'성도', en:'Chengdu',  x:162, y:520, region:'xishu',   adj:['hanzhong','xiangyang'],            owner:'shu', troops:15000, def:9, food:90, commerce:72 },
    { id:'xiangyang',ko:'양양', en:'Xiangyang',x:430, y:462, region:'jingzhou',adj:['luoyang','xuchang','hanzhong','chengdu','jiangxia','xiaopei'], owner:'han', troops:7000, def:7, food:78, commerce:66, governor:'liu_biao' },
    { id:'jiangxia', ko:'강하', en:'Jiangxia', x:560, y:512, region:'jingzhou',adj:['xiangyang','jianye','xiaopei'],     owner:'wu', troops:9000,  def:6, food:64, commerce:50 },
    { id:'xiaopei',  ko:'소패', en:'Xiaopei',  x:648, y:438, region:'xuzhou',  adj:['xuchang','xiangyang','jiangxia','xiapi'], owner:'lu', troops:2600, def:4, food:54, commerce:40 },
    { id:'xiapi',    ko:'하비', en:'Xiapi',    x:714, y:380, region:'xuzhou',  adj:['nanpi','xiaopei','jianye'],         owner:'lu', troops:12000, def:7, food:70, commerce:58 },
    { id:'jianye',   ko:'건업', en:'Jianye',   x:800, y:528, region:'jiangdong',adj:['jiangxia','xiapi','kuaiji'],      owner:'wu', troops:15000, def:8, food:80, commerce:72 },
    { id:'kuaiji',   ko:'회계', en:'Kuaiji',   x:886, y:594, region:'jiangdong',adj:['jianye'],                         owner:'wu', troops:6000,  def:5, food:58, commerce:46 }
  ];

  const REGIONS = {
    hebei:{ko:'하북',en:'Hebei'}, zhongyuan:{ko:'중원',en:'Central Plains'}, guanzhong:{ko:'관중',en:'Guanzhong'},
    xishu:{ko:'서촉',en:'Xishu'}, jingzhou:{ko:'형주',en:'Jingzhou'}, xuzhou:{ko:'서주',en:'Xuzhou'}, jiangdong:{ko:'강동',en:'Jiangdong'}
  };

  /* ----------------------------- 장수 ----------------------------- */
  // war 무력 · lead 통솔 · int 지력 · pol 정치
  const OFFICERS = {
    /* 군주 */
    cao_cao:    { ko:'조조', en:'Cao Cao', fac:'wei', lord:true, war:72, lead:96, int:91, pol:95, trait:'tyrant',   portrait:'cao-cao',   titleKo:'난세의 간웅', titleEn:'Hero of the Chaotic Age' },
    liu_bei:    { ko:'유비', en:'Liu Bei', fac:'shu', lord:true, war:73, lead:85, int:78, pol:86, trait:'virtue',   portrait:'liu-bei',   titleKo:'인덕의 군주', titleEn:'Lord of Virtue' },
    sun_quan:   { ko:'손권', en:'Sun Quan', fac:'wu', lord:true, war:65, lead:80, int:82, pol:88, trait:'decisive', portrait:'sun-quan',  titleKo:'강동의 호걸', titleEn:'Tiger of Jiangdong' },
    lv_bu:      { ko:'여포', en:'Lu Bu', fac:'lu', lord:true, war:100, lead:76, int:38, pol:22, trait:'peerless',  portrait:'lv-bu',     titleKo:'인중여포', titleEn:'Peerless Warrior' },
    yuan_shao:  { ko:'원소', en:'Yuan Shao', fac:'yuan', lord:true, war:70, lead:82, int:76, pol:84, trait:'noble',   portrait:'yuan-shao', titleKo:'사세삼공의 후예', titleEn:'Heir of Four Generals' },
    liu_biao:   { ko:'유표', en:'Liu Biao', fac:'han', lord:true, war:62, lead:74, int:70, pol:80, trait:'guardian', portrait:'liu-biao',  titleKo:'형주의 목사', titleEn:'Governor of Jing' },
    ma_teng:    { ko:'마등', en:'Ma Teng', fac:'han', lord:true, war:86, lead:78, int:62, pol:58, trait:'valor',    portrait:'ma-teng',   titleKo:'서량의 사자', titleEn:'Lion of Xiliang' },

    /* 위 */
    xiahou_dun: { ko:'하후돈', en:'Xiahou Dun', fac:'wei', war:90, lead:82, int:62, pol:58, trait:'ironwall', portrait:'xiahou-dun', titleKo:'독안룡', titleEn:'One-Eyed Dragon' },
    zhang_liao: { ko:'장료', en:'Zhang Liao', fac:'wei', war:92, lead:90, int:78, pol:62, trait:'swift',    portrait:'zhang-liao', titleKo:'소요진의 위명', titleEn:'Terror of Xiaoyao Ford' },
    xu_huang:   { ko:'서황', en:'Xu Huang', fac:'wei', war:88, lead:86, int:70, pol:64, trait:'ironwall', portrait:'xu-huang',   titleKo:'도강의 결단', titleEn:'Breaker of the Siege' },
    xu_chu:     { ko:'허저', en:'Xu Chu', fac:'wei', war:96, lead:70, int:32, pol:30, trait:'valor',    portrait:'xu-chu',     titleKo:'호치', titleEn:'Tiger Guard' },
    xun_yu:     { ko:'순욱', en:'Xun Yu', fac:'wei', war:42, lead:66, int:94, pol:96, trait:'logistic', portrait:'xun-yu',     titleKo:'왕좌의 설계자', titleEn:'Architect of the Throne' },
    guo_jia:    { ko:'곽가', en:'Guo Jia', fac:'wei', war:30, lead:58, int:97, pol:80, trait:'strategist', portrait:'guo-jia',  titleKo:'귀재', titleEn:'Wicked Genius' },

    /* 촉 */
    guan_yu:    { ko:'관우', en:'Guan Yu', fac:'shu', war:97, lead:92, int:75, pol:70, trait:'duelist',  portrait:'guan-yu',   titleKo:'미염공', titleEn:'Beauty Beard' },
    zhang_fei:  { ko:'장비', en:'Zhang Fei', fac:'shu', war:96, lead:80, int:45, pol:35, trait:'valor',  portrait:'zhang-fei', titleKo:'만인지적', titleEn:'Rival of Ten Thousand' },
    zhao_yun:   { ko:'조운', en:'Zhao Yun', fac:'shu', war:92, lead:86, int:76, pol:65, trait:'swift',   portrait:'zhao-yun',  titleKo:'상산의 백룡', titleEn:'White Dragon of Changshan' },
    zhuge_liang:{ ko:'제갈량', en:'Zhuge Liang', fac:'shu', war:38, lead:88, int:100, pol:96, trait:'strategist', portrait:'zhuge-liang', titleKo:'와룡', titleEn:'Crouching Dragon' },
    ma_chao:    { ko:'마초', en:'Ma Chao', fac:'shu', war:94, lead:82, int:50, pol:40, trait:'valor',   portrait:'ma-chao',   titleKo:'서량의 금마초', titleEn:'Splendid Steed of Xiliang' },
    huang_zhong:{ ko:'황충', en:'Huang Zhong', fac:'shu', war:90, lead:84, int:60, pol:55, trait:'duelist', portrait:'huang-zhong', titleKo:'노당익장', titleEn:"Veteran's Might" },
    pang_tong:  { ko:'방통', en:'Pang Tong', fac:'shu', war:35, lead:70, int:96, pol:72, trait:'strategist', portrait:'pang-tong', titleKo:'봉추', titleEn:'Fledgling Phoenix' },

    /* 오 */
    zhou_yu:    { ko:'주유', en:'Zhou Yu', fac:'wu', war:55, lead:92, int:97, pol:86, trait:'strategist', portrait:'zhou-yu',  titleKo:'미주랑', titleEn:'Handsome Commander' },
    lu_meng:    { ko:'여몽', en:'Lu Meng', fac:'wu', war:78, lead:90, int:88, pol:72, trait:'logistic',  portrait:'lu-meng',  titleKo:'오하의 아몽', titleEn:'Scholar of Wu' },
    gan_ning:   { ko:'감녕', en:'Gan Ning', fac:'wu', war:92, lead:84, int:60, pol:48, trait:'valor',    portrait:'gan-ning', titleKo:'금범적', titleEn:'Pirate of the Bells' },
    taishi_ci:  { ko:'태사자', en:'Taishi Ci', fac:'wu', war:91, lead:82, int:58, pol:52, trait:'duelist', portrait:'taishi-ci', titleKo:'신정의 의사', titleEn:'Righteous Archer' },
    huang_gai:  { ko:'황개', en:'Huang Gai', fac:'wu', war:82, lead:80, int:62, pol:60, trait:'loyal',  portrait:'huang-gai', titleKo:'고장의 노장', titleEn:'Veteran of Three Reigns' },
    lu_su:      { ko:'노숙', en:'Lu Su', fac:'wu', war:40, lead:72, int:90, pol:88, trait:'logistic', portrait:'lu-su',    titleKo:'강동의 대부', titleEn:'Great Minister of Wu' },

    /* 여포군 */
    chen_gong:  { ko:'진궁', en:'Chen Gong', fac:'lu', war:40, lead:74, int:94, pol:80, trait:'strategist', portrait:'chen-gong', titleKo:'의를 좇는 책사', titleEn:'Strategist of Principle' },
    gao_shun:   { ko:'고순', en:'Gao Shun', fac:'lu', war:88, lead:90, int:62, pol:50, trait:'ironwall',  portrait:'gao-shun',  titleKo:'함진영', titleEn:'Siege Breakers' },
    hou_cheng:  { ko:'후성', en:'Hou Cheng', fac:'lu', war:80, lead:72, int:40, pol:35, trait:'none', portrait:null, titleKo:'여포의 부장', titleEn:'Officer of Lu Bu' },
    wei_xu:     { ko:'위속', en:'Wei Xu', fac:'lu', war:78, lead:70, int:38, pol:30, trait:'none', portrait:null, titleKo:'여포의 부장', titleEn:'Officer of Lu Bu' },

    /* 하북 */
    yan_liang:  { ko:'안량', en:'Yan Liang', fac:'yuan', war:92, lead:78, int:40, pol:32, trait:'valor', portrait:'yan-liang', titleKo:'하북의 쌍벽', titleEn:'Twin Pillar of Hebei' },
    wen_chou:   { ko:'문추', en:'Wen Chou', fac:'yuan', war:91, lead:76, int:38, pol:30, trait:'valor', portrait:'wen-chou',  titleKo:'하북의 쌍벽', titleEn:'Twin Pillar of Hebei' },
    zhang_he:   { ko:'장합', en:'Zhang He', fac:'yuan', war:86, lead:88, int:74, pol:66, trait:'swift', portrait:'zhang-he',  titleKo:'교묘한 용장', titleEn:'Master of Maneuver' },
    ju_shou:    { ko:'저수', en:'Ju Shou', fac:'yuan', war:32, lead:66, int:92, pol:84, trait:'strategist', portrait:null, titleKo:'충언의 모사', titleEn:'Loyal Advisor' },
    tian_feng:  { ko:'전풍', en:'Tian Feng', fac:'yuan', war:38, lead:64, int:90, pol:78, trait:'strategist', portrait:null, titleKo:'강직한 모사', titleEn:'Unbending Advisor' },
    guo_tu:     { ko:'곽도', en:'Guo Tu', fac:'yuan', war:35, lead:60, int:82, pol:78, trait:'ambition', portrait:null, titleKo:'권모의 모사', titleEn:'Schemer' },

    /* 재야 · 무명 장수 (스카우트 대상) */
    zhang_xiu:  { ko:'장수', en:'Zhang Xiu', fac:'free', war:86, lead:80, int:66, pol:58, trait:'swift', portrait:null, titleKo:'북지의 호걸', titleEn:'Hero of Beidi' },
    jia_xu:     { ko:'가후', en:'Jia Xu', fac:'free', war:28, lead:70, int:96, pol:82, trait:'strategist', portrait:null, titleKo:'독사의 모사', titleEn:'Poisonous Advisor' },
    li_dian:    { ko:'이전', en:'Li Dian', fac:'free', war:82, lead:80, int:70, pol:62, trait:'ironwall', portrait:null, titleKo:'온중의 장수', titleEn:'Steady Captain' },
    yue_jin:    { ko:'악진', en:'Yue Jin', fac:'free', war:84, lead:78, int:62, pol:55, trait:'valor', portrait:null, titleKo:'선등의 공', titleEn:'First Over the Wall' },
    yu_jin:     { ko:'우금', en:'Yu Jin', fac:'free', war:80, lead:86, int:68, pol:60, trait:'ironwall', portrait:null, titleKo:'엄정한 장수', titleEn:'Disciplined General' },
    zhang_nan:  { ko:'장남', en:'Zhang Nan', fac:'free', war:78, lead:72, int:50, pol:42, trait:'none', portrait:null, titleKo:'충직한 부장', titleEn:'Loyal Captain' },
    ma_dai:     { ko:'마대', en:'Ma Dai', fac:'free', war:82, lead:76, int:58, pol:48, trait:'swift', portrait:null, titleKo:'서량의 후예', titleEn:'Heir of Xiliang' },
    yan_yan:    { ko:'엄안', en:'Yan Yan', fac:'free', war:84, lead:78, int:64, pol:58, trait:'ironwall', portrait:null, titleKo:'파군의 노장', titleEn:'Veteran of Ba' },
    wang_ping:  { ko:'왕평', en:'Wang Ping', fac:'free', war:80, lead:82, int:66, pol:54, trait:'ironwall', portrait:null, titleKo:'무당의 수비수', titleEn:'Guardian of Mt. Wu' },
    liao_hua:   { ko:'요화', en:'Liao Hua', fac:'free', war:76, lead:74, int:60, pol:50, trait:'loyal', portrait:null, titleKo:'백전의 노병', titleEn:'Veteran of a Hundred Battles' },
    zhu_huan:   { ko:'주환', en:'Zhu Huan', fac:'free', war:78, lead:80, int:66, pol:56, trait:'none', portrait:null, titleKo:'오의 유능한 장수', titleEn:'Capable Officer of Wu' },
    xu_sheng:   { ko:'서성', en:'Xu Sheng', fac:'free', war:82, lead:78, int:62, pol:52, trait:'valor', portrait:null, titleKo:'강동의 방패', titleEn:'Shield of Jiangdong' },
    ding_feng:  { ko:'정봉', en:'Ding Feng', fac:'free', war:80, lead:78, int:64, pol:50, trait:'swift', portrait:null, titleKo:'결단의 장수', titleEn:'Decisive Captain' },
    hao_zhao:   { ko:'학소', en:'Hao Zhao', fac:'free', war:76, lead:84, int:72, pol:60, trait:'ironwall', portrait:null, titleKo:'진수의 수호자', titleEn:'Keeper of Chencang' },
    chen_dao:   { ko:'진도', en:'Chen Dao', fac:'free', war:78, lead:76, int:56, pol:46, trait:'loyal', portrait:null, titleKo:'백毦병의 장', titleEn:'Captain of the White Plumes' },
    zhang_yi:   { ko:'장익', en:'Zhang Yi', fac:'free', war:74, lead:80, int:70, pol:62, trait:'logistic', portrait:null, titleKo:'근면한 장수', titleEn:'Diligent Officer' },
    gao_lan:    { ko:'고람', en:'Gao Lan', fac:'free', war:80, lead:74, int:48, pol:38, trait:'none', portrait:null, titleKo:'하북의 무장', titleEn:'Warrior of Hebei' },
    jiang_qi:   { ko:'강기', en:'Jiang Qi', fac:'free', war:72, lead:70, int:56, pol:50, trait:'none', portrait:null, titleKo:'유주 출신', titleEn:'Native of Youzhou' },
    liu_pi:     { ko:'유피', en:'Liu Pi', fac:'free', war:70, lead:66, int:52, pol:46, trait:'none', portrait:null, titleKo:'황건의 항장', titleEn:'Former Rebel' },
    gong_du:    { ko:'공도', en:'Gong Du', fac:'free', war:74, lead:68, int:50, pol:44, trait:'none', portrait:null, titleKo:'산적의 우두머리', titleEn:'Bandit Chief' },
    su_ze:      { ko:'소칙', en:'Su Ze', fac:'free', war:34, lead:64, int:88, pol:86, trait:'logistic', portrait:null, titleKo:'강동의 명사', titleEn:'Eminent Scholar' },
    kan_ze:     { ko:'감택', en:'Kan Ze', fac:'free', war:30, lead:62, int:90, pol:84, trait:'strategist', portrait:null, titleKo:'설득의 달인', titleEn:'Master of Persuasion' },
    man_chong:  { ko:'만총', en:'Man Chong', fac:'free', war:70, lead:82, int:80, pol:78, trait:'ironwall', portrait:null, titleKo:'합비의 수호자', titleEn:'Warden of Hefei' },
    cheng_yu:   { ko:'정욱', en:'Cheng Yu', fac:'free', war:36, lead:72, int:92, pol:88, trait:'strategist', portrait:null, titleKo:'선견의 모사', titleEn:'Far-Seeing Advisor' }
  };

  /* ----------------------------- 계급 ----------------------------- */
  const RANKS = [
    { ko:'교위',     en:'Lieutenant',            cn:'校尉', merit:0,    troops:3000,  officers:2,  influence:0 },
    { ko:'편장군',   en:'General of the Wing',   cn:'偏將軍', merit:150,  troops:5000,  officers:3,  influence:4 },
    { ko:'중랑장',   en:'General of the Household', cn:'中郎將', merit:400, troops:8000, officers:4,  influence:9 },
    { ko:'진동장군', en:'General Who Quells the East', cn:'鎮東將軍', merit:850, troops:12000, officers:6, influence:16 },
    { ko:'진서장군', en:'General Who Quells the West', cn:'鎮西將軍', merit:1500, troops:17000, officers:8, influence:24 },
    { ko:'대장군',   en:'Grand General',         cn:'大將軍', merit:2500, troops:24000, officers:10, influence:34 }
  ];

  /* ----------------------------- 진형 ----------------------------- */
  const FORMATIONS = [
    { id:'crane', ko:'학익진', en:'Crane Wing', cn:'鶴翼陣',
      descKo:'아군을 양 날개로 펼쳐 측면 포위에 강하다. 궁병 사거리 증가.', descEn:'Wings spread wide; resists flanking, archers gain range.',
      mods:{ flankDef:0.35, archerRange:0.14, speed:-0.03, morale:2 } },
    { id:'fish', ko:'어린진', en:'Fish Scale', cn:'魚鱗陣',
      descKo:'보병을 전면에 밀집시켜 정면 돌파에 강하다.', descEn:'Dense infantry front; strong head-on.',
      mods:{ frontDef:0.2, charge:0.08, flankDef:-0.1 } },
    { id:'square', ko:'방원진', en:'Square', cn:'方圓陣',
      descKo:'사방을 둘러싼 방진. 포위에 강하지만 느리다.', descEn:'All-round defense; slow but hard to break.',
      mods:{ allDef:0.16, flankDef:0.5, speed:-0.12 } },
    { id:'arrow', ko:'봉시진', en:'Arrow Head', cn:'鋒矢陣',
      descKo:'한 점에 힘을 모으는 돌격 진형. 측면이 약하다.', descEn:'Concentrated charge; weak flanks.',
      mods:{ charge:0.28, frontDef:0.05, flankDef:-0.18 } },
    { id:'snake', ko:'장사진', en:'Long Snake', cn:'長蛇陣',
      descKo:'길게 늘어선 기동 진형. 빠르고 사기가 높다.', descEn:'Extended maneuver formation; fast and spirited.',
      mods:{ speed:0.14, morale:6, frontDef:-0.05 } }
  ];

  const POSTURES = [
    { id:'attack', ko:'공격적', en:'Aggressive', descKo:'전선을 적진 깊숙이 밀어붙인다.', descEn:'Push the line deep into enemy ground.' },
    { id:'balance', ko:'균형', en:'Balanced', descKo:'중앙에서 균형 있게 맞선다.', descEn:'Hold a balanced center.' },
    { id:'defend', ko:'수비적', en:'Defensive', descKo:'후방에 진을 치고 반격을 노린다.', descEn:'Set deep and counterattack.' }
  ];

  /* ----------------------------- 훈련 ----------------------------- */
  const TRAININGS = [
    { id:'martial', ko:'무예 훈련', en:'Weapon Drill', cn:'武', icon:'⚔',
      descKo:'보병·기병 숙련도 상승, 피로 증가', descEn:'Infantry & cavalry proficiency up, fatigue up.',
      prof:{ inf:3.2, cav:2.4, arch:0.6, strat:0 }, fatigue:9, morale:-1, gold:18 },
    { id:'formation', ko:'진형 훈련', en:'Formation Drill', cn:'陣', icon:'▦',
      descKo:'전 병종 숙련도 소폭 상승, 피로 소폭', descEn:'All squads improve slightly.',
      prof:{ inf:2, cav:2, arch:2, strat:2 }, fatigue:6, morale:1, gold:15 },
    { id:'mobility', ko:'기동 훈련', en:'Maneuver Drill', cn:'走', icon:'🐎',
      descKo:'기병 숙련도 대폭 상승, 피로 큼', descEn:'Cavalry proficiency up sharply, heavy fatigue.',
      prof:{ inf:0.8, cav:4.2, arch:0.8, strat:0 }, fatigue:13, morale:-2, gold:22 },
    { id:'archery', ko:'사격 훈련', en:'Archery Drill', cn:'弓', icon:'🏹',
      descKo:'궁병 숙련도 상승', descEn:'Archer proficiency up.',
      prof:{ inf:0.4, cav:0.4, arch:4, strat:0 }, fatigue:8, morale:0, gold:20 },
    { id:'scheme', ko:'화계 연구', en:'Stratagem Study', cn:'計', icon:'🔥',
      descKo:'책사대 숙련도·지력 소폭 상승', descEn:'Strategist squad proficiency and wits up.',
      prof:{ inf:0, cav:0, arch:0, strat:4 }, fatigue:4, morale:2, gold:26 },
    { id:'rest', ko:'휴식', en:'Rest', cn:'休', icon:'☾',
      descKo:'피로 회복, 사기 상승', descEn:'Recover fatigue, raise morale.',
      prof:{}, fatigue:-28, morale:6, gold:8 }
  ];

  /* ----------------------------- 특성 ----------------------------- */
  const TRAITS = {
    none:       { ko:'없음', en:'None', descKo:'특별한 특성 없음', descEn:'No notable trait' },
    valor:      { ko:'용맹', en:'Valor', descKo:'돌격 피해 +12%', descEn:'Charge damage +12%', battle:{ dmg:0.12 } },
    ironwall:   { ko:'철벽', en:'Iron Wall', descKo:'받는 피해 -10%', descEn:'Damage taken -10%', battle:{ taken:-0.10 } },
    swift:      { ko:'신속', en:'Swift', descKo:'이동 속도 +14%', descEn:'Movement +14%', battle:{ speed:0.14 } },
    strategist: { ko:'지략', en:'Tactician', descKo:'화계 위력 +25%', descEn:'Fire attack +25%', battle:{ fire:0.25 } },
    virtue:     { ko:'인덕', en:'Virtue', descKo:'아군 사기 +6', descEn:'Allied morale +6', battle:{ morale:6 } },
    tyrant:     { ko:'패도', en:'Tyrant', descKo:'적 사기 -4', descEn:'Enemy morale -4', battle:{ enemyMorale:-4 } },
    decisive:   { ko:'결단', en:'Decisive', descKo:'지휘 명령 재사용 -15%', descEn:'Command cooldown -15%' },
    peerless:   { ko:'무쌍', en:'Peerless', descKo:'일기토 승률 +20%', descEn:'Duel win +20%' },
    noble:      { ko:'명문', en:'Noble', descKo:'명성 획득 +15%', descEn:'Fame gain +15%' },
    guardian:   { ko:'수성', en:'Guardian', descKo:'수비 시 방어 +10%', descEn:'Defense bonus +10%' },
    duelist:    { ko:'일기토의 달인', en:'Duelist', descKo:'일기토 승률 +15%', descEn:'Duel win +15%' },
    loyal:      { ko:'충의', en:'Loyal', descKo:'충성도가 쉽게 떨어지지 않음', descEn:'Loyalty rarely falls' },
    ambition:   { ko:'야심', en:'Ambitious', descKo:'충성도가 낮고 이탈 위험이 있음', descEn:'Low loyalty, may defect' },
    logistic:   { ko:'병참', en:'Logistician', descKo:'훈련·보급 효율 +15%', descEn:'Training efficiency +15%' }
  };

  /* ----------------------------- 사건 ----------------------------- */
  const EVENTS = [
    { id:'feast', titleKo:'군중 연회', titleEn:'Camp Banquet',
      bodyKo:'승전의 기운이 감돕니다. 부장들이 술잔을 기울이며 당신의 승진을 축하합니다.',
      bodyEn:'The camp is in high spirits. Your officers raise their cups to your coming promotion.',
      choices:[
        { ko:'연회를 베푼다 (-60금)', en:'Hold the feast (-60 gold)', fx:{ gold:-60, morale:8, officerLoyalty:5, fame:3 } },
        { ko:'아끼고 훈련에 전념한다', en:'Save the gold and drill', fx:{ prof:2, morale:-3 } }
      ] },
    { id:'rumor', titleKo:'참언', titleEn:'Slander',
      bodyKo:'정적이 주군의 귀에 당신의 야심을 속삭였습니다. 해명할 기회가 있습니다.',
      bodyEn:'A rival whispers of your ambition into your lord\'s ear. You may answer.',
      choices:[
        { ko:'주군을 찾아가 해명한다', en:'Seek an audience to explain', fx:{ loyalty:6, influence:-2, gold:-30 } },
        { ko:'무시하고 공적으로 답한다', en:'Ignore it and answer with deeds', fx:{ loyalty:-4, merit:0, fame:2 } }
      ] },
    { id:'famine', titleKo:'흉년', titleEn:'Famine',
      bodyKo:'군량 창고가 비어갑니다. 백성의 원성이 높아집니다.',
      bodyEn:'The granaries run low and the people grow restless.',
      choices:[
        { ko:'사재를 풀어 백성을 구한다 (-80금)', en:'Open your purse for the people (-80 gold)', fx:{ gold:-80, fame:8, loyalty:3 } },
        { ko:'군량을 징발한다', en:'Requisition grain', fx:{ food:20, fame:-4, loyalty:-2 } }
      ] },
    { id:'talent', titleKo:'천거', titleEn:'Recommendation',
      bodyKo:'한 은사가 뛰어난 인재를 천거했습니다. 직접 만나보시겠습니까?',
      bodyEn:'A recluse recommends a talented officer. Will you meet them?',
      choices:[
        { ko:'만나본다 (-40금)', en:'Meet the candidate (-40 gold)', fx:{ gold:-40, recruit:1 } },
        { ko:'지금은 때가 아니다', en:'Not now', fx:{ influence:1 } }
      ] },
    { id:'storm', titleKo:'폭우', titleEn:'Storm',
      bodyKo:'폭우로 군영이 물에 잠겼습니다. 병사들이 지쳐 있습니다.',
      bodyEn:'A storm floods the camp; the soldiers are exhausted.',
      choices:[
        { ko:'휴식을 명한다', en:'Order rest', fx:{ morale:4, prof:-1, fatigue:-15 } },
        { ko:'강행군을 계속한다', en:'Force the march', fx:{ fatigue:12, merit:6, morale:-4 } }
      ] },
    { id:'spy', titleKo:'밀서', titleEn:'Secret Letter',
      bodyKo:'적장이 밀서를 보내왔습니다. 함께 주군을 배신하자는 제안입니다.',
      bodyEn:'An enemy general sends a letter proposing you betray your lord together.',
      choices:[
        { ko:'밀서를 주군에게 바친다', en:'Hand the letter to your lord', fx:{ loyalty:8, influence:4 } },
        { ko:'답장 없이 불태운다', en:'Burn it unanswered', fx:{ gold:50, loyalty:-2 } }
      ] },
    { id:'duelchallenge', titleKo:'일기토 제안', titleEn:'Challenge to Duel',
      bodyKo:'적 진영에서 장수가 일기토를 청합니다. 군의 사기가 걸려 있습니다.',
      bodyEn:'An enemy champion calls you out. The army\'s spirit hangs on it.',
      choices:[
        { ko:'받아들인다', en:'Accept', fx:{ duel:1, fame:6, morale:5 } },
        { ko:'화살로 응답한다', en:'Answer with arrows', fx:{ fame:-3, morale:2 } }
      ] },
    { id:'merchant', titleKo:'상인의 제안', titleEn:'Merchant\'s Offer',
      bodyKo:'서량 상인이 값싼 말과 활을 팔겠다고 합니다.',
      bodyEn:'A Xiliang merchant offers horses and bows at a low price.',
      choices:[
        { ko:'군마를 산다 (-100금)', en:'Buy the horses (-100 gold)', fx:{ gold:-100, troop:400, prof:2 } },
        { ko:'거절한다', en:'Decline', fx:{} }
      ] },
    { id:'winter', titleKo:'혹한', titleEn:'Bitter Cold',
      bodyKo:'매서운 추위가 병사들을 얼립니다. 겨울옷이 필요합니다.',
      bodyEn:'A bitter cold freezes the troops. They need winter clothes.',
      choices:[
        { ko:'겨울옷을 지급한다 (-70금)', en:'Issue winter clothes (-70 gold)', fx:{ gold:-70, morale:9 } },
        { ko:'버틴다', en:'Endure', fx:{ morale:-8, troop:-150 } }
      ] },
    { id:'letter', titleKo:'주군의 편지', titleEn:'Letter from Your Lord',
      bodyKo:'주군이 직접 편지를 보냈습니다. 당신의 공을 치하하며 다음 출진을 재촉합니다.',
      bodyEn:'Your lord sends a personal letter praising your service and urging the next campaign.',
      choices:[
        { ko:'충성을 맹세한다', en:'Pledge your loyalty', fx:{ loyalty:5, influence:2 } },
        { ko:'군자금을 요청한다', en:'Ask for funds', fx:{ gold:120, loyalty:-3 } }
      ] }
  ];

  /* ----------------------------- 계급장/문양 ----------------------------- */
  const ICONS = {
    infantry:'槍', cavalry:'騎', archer:'弓', strategist:'策'
  };

  TKC.DATA = { FACTIONS, CITIES, REGIONS, OFFICERS, RANKS, FORMATIONS, POSTURES, TRAININGS, TRAITS, EVENTS, ICONS };
})(window.TKC);
