"use strict";
// 仕様 2章、4章、25.3、25.7 ゲームの状態
(() => {
  const { clamp, vecDist, agreement, tOf } = Sim.util;

  function makeParty(id, def, init) {
    const loc = Data.localInit[id] || [0, 0, 0, 0];
    return {
      id, name: def.name, short: def.short, color: def.color, axes: [...def.axes],
      support: init.support, vol: def.vol, lastPrShare: init.support,
      lower: init.lower, lowerSmd: 0, upperA: init.upperA, upperB: init.upperB,
      base: def.base, stance: def.base, smdShare: def.base, upperSmdShare: .6, upperStance: def.base,
      favDelta: 0, trustInUs: .7, flagship: def.flagship.map(f => ({ ...f })),
      local: Sim.local.makeLocal(loc[0], loc[1], loc[2], loc[3]), // 22.2 県ごとの内訳つき
      spread: def.spread, faultAxis: def.faultAxis, bloc: null, blocSince: null,
      smdCandidates: init.smd || 0, reqFail: 0, organized: !!def.organized, independent: !!def.independent,
      alive: true,
    };
  }

  // 23章 自党の色が他党と近いときはずらす。距離はRGBのユークリッド距離で測る。
  // いまの色が他党すべてと minDistance 以上離れていればそのままにし（途中で色が
  // 行き来しない）、近いときだけ候補から離れた色を選ぶ。候補すべてが近いときは
  // 最も離れた候補にする
  const rgbOf = h => [1, 3, 5].map(i => parseInt(String(h).slice(i, i + 2), 16));
  const colorDistance = (a, b) => { const x = rgbOf(a), y = rgbOf(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  function ownColorFor(otherColors, current = Data.ownColor.base) {
    const min = Data.ownColor.minDistance;
    const others = (otherColors || []).filter(o => /^#[0-9a-f]{6}$/i.test(o || ""));
    if (!/^#[0-9a-f]{6}$/i.test(current || "")) current = Data.ownColor.base;
    const nearest = c => others.length ? Math.min(...others.map(o => colorDistance(c, o))) : Infinity;
    if (nearest(current) >= min) return current;
    const scored = Data.ownColor.candidates.map(c => [c, nearest(c)]);
    const hit = scored.find(([, d]) => d >= min);
    return hit ? hit[0] : scored.sort((a, b) => b[1] - a[1])[0][0];
  }
  function ensureOwnColor(S) {
    const me = S.parties.player; if (!me) return null;
    const others = (S.order || Object.keys(S.parties)).filter(id => id !== "player" && S.parties[id]?.alive).map(id => S.parties[id].color);
    me.color = ownColorFor(others, me.color || Data.ownColor.base);
    return me.color;
  }

  // 2.1 新党結成、2.2 難易度。opts: {name, short, leader, axes, style, bases, mode, difficulty, seed}。bases は 4.8 の基盤の選択（最大2つ、空も可）
  function newGame(key, opts = {}) {
    const difficulty = opts.difficulty || "easy", mode = opts.mode || "founding";
    const sc = Data.scenarios[opts.scenario || difficulty];
    const preset = key === "custom" ? customPreset(opts.axes, opts.style) : Data.presets[key];
    const axes = [...(key === "custom" ? preset.axes : (opts.axes && key === "custom" ? opts.axes : preset.axes))];
    const S = {
      version: SCHEMA, scenario: opts.scenario || difficulty, rev: 0, difficulty, mode, seed: opts.seed ?? 1, rng: (opts.seed ?? 1) >>> 0, t: 0, ap: 2, over: false,
      parties: {}, order: [], seq: { bill: 0, deal: 0, offer: 0, person: 0, party: 0 },
      segments: Data.segmentsInit.map(s => ({ ...s, v: [...s.v] })),
      levers: {}, bills: [], billHistory: [], deals: [], offers: [], log: [], events: [], history: [],
      fiscal: Data.fiscalInit(), indicators: Data.indicatorsInit(), indicatorFx: [],
      lowerSystem: { district: "single", districtUnit: "single", ballot: "single", districtRule: "sntv", listType: "closed", allocation: "dhondt", linkage: "parallel", unifiedList: false, smdSeats: 289, prSeats: 176, magnitude: 1, magnitudeMin: 3, magnitudeMax: 5 },
      upperSystem: { districtSeats: 74, prSeats: 50, goku: true, specialFrame: true, system: "standard", ballot: "single", listType: "open", allocation: "dhondt", pending: null },
      submitReqScale: 1,
      courts: { pending: [], correction: null },
      population: { voters: Object.fromEntries(Data.districts.map(d => [d.id, d.voters])) },
      constitution: { amended: [], pending: null, cooldown: {}, proposeLog: {} },
      schedule: {
        lowerElection: tOf(...sc.lowerTerm),
        lastLowerAt: tOf(...sc.lastLower), lastLowerSupport: 0,
        nextBye: null, byeVacancies: [], wind: 0, windMonths: 0, trialBalloonAt: null, pendingElection: null, campaignFor: null,
      },
      government: null, talks: null, budget: null, diet: { extension: null, specialAt: null, specialShiftedAt: null }, electionLog: [], districtState: {}, governors: {}, governorCandidates: [],
      review: null, firstSnapshot: null, stats: { passedBills: 0, pmMonths: 0, coalitionMonths: 0, maxLower: 0, flagshipStart: {} },
    };
    for (const [k, d] of Object.entries(Data.levers)) S.levers[k] = { value: d.value, salience: d.salience, lastChanged: null };
    const init = sc.parties();
    for (const id of Object.keys(init)) { S.parties[id] = makeParty(id, Data.partyDefs[id], init[id]); S.order.push(id); }
    // 自党
    const name = (opts.name || "").trim() || preset.name, short = (opts.short || "").trim() || preset.short;
    const me = makeParty("player", { name, short, color: Data.ownColor.base, axes, base: clamp(.5 - (axes[4] - 50) / 200, 0, 1), vol: 0, spread: 0, faultAxis: 0, flagship: [] },
      { support: preset.support, lower: 0, upperA: 0, upperB: 0, smd: 0 });
    me.local = Sim.local.makeLocal(0, 0, 0, 0); me.local.localPower = 10;
    S.parties.player = me; S.order.unshift("player");
    ensureOwnColor(S); // 23章 他党の色と近いときは自党の色をずらす
    S.player = {
      leader: (opts.leader || "").trim() || "党首", membership: opts.membership || preset.membership || "dues", membershipAt: null, manifesto: [...axes], style: clamp(opts.style ?? preset.style ?? 50, 0, 100), styleLog: [],
      trust: preset.trust, attention: 20, bases: Sim.supporters.initialBases(axes, preset, opts.bases),
      members: 2400, funds: sc.funds[mode],
      loan: 0, branches: 3, acceptCorporate: false, thinkTank: false, surveyUntil: null,
      cohesion: 70, gravity: 55, localApplications: [], legislators: [], officers: {}, delegations: {}, candidateList: [], placement: {}, prList: {}, pacts: [], pactDrafts: {}, pactBasics: [],
      ties: {}, transparency: false, transparencyAt: null, actionHistory: {}, mobilizedFor: null, lastTrainingAt: null, manifestoAt: null, lastCelebrityAt: null,
      adLog: [], demandLog: {}, negotiateLog: {}, flagshipLog: {}, localPlan: null, governorPlans: {}, income: {}, expense: {}, financeLog: [], history: [preset.support],
    };
    // 2.1 新党結成：路線の最も近い党から、衆院6・参院3（2028年改選2、2031年改選1）
    if (mode === "founding") {
      const from = S.order.filter(id => id !== "player" && id !== "ind" && S.parties[id].lower >= 6 && S.parties[id].upperA >= 2 && S.parties[id].upperB >= 1)
        .sort((a, b) => vecDist(axes, S.parties[a].axes) - vecDist(axes, S.parties[b].axes))[0];
      const f = S.parties[from];
      f.lower -= 6; f.upperA -= 2; f.upperB -= 1;
      me.lower = 6; me.upperA = 2; me.upperB = 1;
      S.player.ties[from] = 20; S.foundedFrom = from;
    }
    for (const id of S.order) {
      const p = S.parties[id];
      p.local.localPower = Sim.local.powerOf(S, p);
    }
    // 4.4 他党の看板政策：表にない党は空
    // 自党の看板政策（7.2）：公約の理想の値と現在の値の差が最も大きい2つ
    const gaps = Object.keys(Data.levers).map(lever => {
      const ideal = Sim.votes.idealPlain(axes, lever), cur = S.levers[lever].value, d = Data.levers[lever];
      return { lever, dir: Math.sign(ideal - cur) || 1, target: Sim.votes.snap(lever, ideal), gap: Math.abs(ideal - cur) / (d.max - d.min) };
    }).sort((a, b) => b.gap - a.gap).slice(0, 2);
    me.flagship = gaps.map(({ lever, dir, target }) => ({ lever, dir, target }));
    for (const id of S.order) { const p = S.parties[id];
      p.manifesto = id === "player" ? S.player.manifesto : [...p.axes];
      p.anchorAxes = [...p.manifesto]; p.manifestoHistory = []; p.manifestoAt = null;
      p.bases = id === "player" ? S.player.bases : p.independent ? [] : Sim.supporters.basesForAxes(p.axes);
      p.recentEval = S.segments.map(() => 0); }
    for (const id of S.order) for (const f of S.parties[id].flagship) S.stats.flagshipStart[id + ":" + f.lever] = S.levers[f.lever].value;
    // 選挙区の現職を、初期の支持率で計算した結果で置く（12.4）
    Sim.elections.initDistricts(S);
    Sim.local.initGovernors(S);
    for (const id of S.order) S.parties[id].local.localPower = Sim.local.powerOf(S, S.parties[id]); // 開始直後から知事分を含む
    Sim.people.initLegislators(S);
    Sim.campaign.initCandidates(S, mode === "zero" ? 3 : 10); // ゼロからは候補者3人で始め、毎月の活動費を抑える
    Sim.stronghold.initBranches(S, S.player.branches); // 22.7 初めの支部の都道府県
    // 政権
    S.government = Sim.cabinet.newGovernment(S, sc.pm, sc.coalition.filter(id => S.parties[id]), []);
    Sim.supportModel.init(S); // 4.7、5章 支持なし40%を含め、固定層・浮動層の分布から支持率を求める
    S.player.history = [me.support];
    S.schedule.lastLowerSupport = S.parties[sc.pm].support;
    S.committees = Sim.committees.initial(); Sim.committees.ensure(S, { force: true, forceChairs: true, quiet: true }); // 26.8 常任委員会と委員長・理事
    S.fiscal.health = Sim.budget.health(S.fiscal);
    S.firstSnapshot = Sim.review.snapshot(S);
    S.log.unshift({ type: "founded", mode, from: S.foundedFrom || null });
    return S;
  }

  function customPreset(axes = [50, 50, 50, 50, 50], style = 50) {
    const [econ] = axes; const st = clamp(style ?? 50, 0, 100);
    return { name: "新党", short: "新党", axes: [...axes], style: st, support: .7 + st / 90, trust: 42 + Math.abs(50 - econ) / 4, bases: [] };
  }

  // 補助
  const party = (S, id) => S.parties[id];
  const alive = S => S.order.filter(id => S.parties[id].alive);
  const rivals = S => alive(S).filter(id => id !== "player");
  const upper = p => p.upperA + p.upperB;
  const mpCount = p => p.lower + upper(p);
  const upperQuota = S => 2 * (S.upperSystem.districtSeats + S.upperSystem.prSeats);
  const lowerQuota = S => S.lowerSystem.smdSeats + S.lowerSystem.prSeats;
  const half = n => Math.floor(n / 2) + 1;
  // 4.4 好感度（保存しない）
  function favorability(S, r) {
    const me = S.parties.player, d = vecDist(me.axes, r.axes) / 2.2;
    const aff = clamp(18 - d * .45, -14, 14);
    return clamp(Math.round(72 - d * 1.15 + (S.player.trust - 50) * .25 + aff + (r.favDelta || 0)), 0, 95);
  }
  const shiftFav = (r, d) => { r.favDelta = clamp((r.favDelta || 0) + d, -35, 35); };
  function addTies(S, id, d) { S.player.ties[id] = clamp((S.player.ties[id] || 0) + d, 0, 100); }

  // 25.7 保存。版を上げたら MIGRATIONS に「その版から次の版へ」の変換を足す
  const SCHEMA = 15;
  const MIGRATIONS = {
    // 3.2 会期（通常・臨時・特別・閉会中、延長、継続審査）
    14: st => { st.diet = st.diet || { extension: null, specialAt: null, specialShiftedAt: null };
      for (const b of st.bills || []) { if (b.sessionEnd === undefined) Sim.diet.stampBill(st, b); b.continued = !!b.continued; }
      st.version = 15; return st; },
    13: st => { st.committees = Sim.committees.initial(); Sim.committees.ensure(st, { force: true, forceChairs: true, quiet: true });
      for (const b of st.bills || []) if (b.stage === "committee" || b.stage === "second") Sim.committees.refer(st, b, b.stage === "second" ? (b.firstHouse === "upper" ? "lower" : "upper") : (b.firstHouse || "lower"));
      st.version = 14; return st; },
    // 公約と年代・基盤の反応：全党に公約・拠り所・基盤、年代×党の最近の評価へ移す
    12: st => {
      for (const p of Object.values(st.parties)) {
        // すでに持っている公約・拠り所・基盤・年代×党の最近の評価は作り直さない。
        // 作り直すと他党の公約のぶれと最近の評価が消える
        if (!Array.isArray(p.manifesto)) p.manifesto = p.id === "player" ? [...(st.player.manifesto || p.axes)] : [...p.axes];
        if (!Array.isArray(p.anchorAxes)) p.anchorAxes = [...p.manifesto];
        if (!Array.isArray(p.manifestoHistory)) p.manifestoHistory = [];
        if (p.manifestoAt === undefined) p.manifestoAt = p.id === "player" ? st.player.manifestoAt : null;
        if (!Array.isArray(p.bases)) p.bases = p.id === "player" ? (st.player.bases || []) : p.independent ? [] : Sim.supporters.basesForAxes(p.axes);
        if (Array.isArray(p.recentEval)) p.recentEval = st.segments.map((g, i) => clamp(+p.recentEval[i] || 0, -1.2, 1.2));
        else { const scalar = +p.recentEval || 0;
          p.recentEval = st.segments.map(g => clamp(scalar + (p.id === "player" ? ((st.player.segBonus?.[g.name] || 0) / 15) * .35 : 0), -1.2, 1.2)); }
      }
      st.player.manifesto = st.parties.player.manifesto; st.player.bases = st.parties.player.bases;
      delete st.player.segBonus;
      if (st.supportModel) st.supportModel.migratedAt = st.t;
      st.version = 13; return st; },
    // 22.7 支部を都道府県ごとに持つ。地盤と重点地域を加える
    6: st => { Sim.stronghold.initBranches(st, st.player.branches || 3); st.version = 7; return st; },
    // 28.2 落選した議員が、議員の印を持ったまま候補者になっていたのを直す
    7: st => { for (const c of st.player.candidateList) { delete c.house; delete c.seatType; delete c.upperCohort; } st.version = 8; return st; },
    // 22.2 県議・市町村議を都道府県ごとに持つ。合計を人口比で県に配る
    8: st => { Sim.local.ensureAll(st); st.version = 9; return st; },
    // 22.9 知事を人として持つ（名前・推薦した党・任期・人気）。前の版は推薦した党のIDの配列
    9: st => { Sim.local.normalizeGovernors(st); Sim.local.syncGovernorCounts(st); st.version = 10; return st; },
    // 4.7、5章 支持率の作り直し。いまの支持率の比を保ち、支持なし40%を置いて
    // 固定層・浮動層の分布に直す。基礎評価の補正は12か月で消す
    11: st => { for (const p of Object.values(st.parties)) delete p.anchor;
      Sim.supportModel.init(st, { migrated: true }); st.version = 12; return st; },
    // 12.5 選挙制度の部品（区の中で議席を分ける方法・名簿の形・参院の投票方法）を足す
    10: st => { st.lowerSystem.districtRule = st.lowerSystem.districtRule || "sntv"; st.lowerSystem.listType = st.lowerSystem.listType || "closed";
      st.upperSystem.ballot = st.upperSystem.ballot || (st.upperSystem.system === "stv" ? "stv" : "single");
      if (st.upperSystem.system === "stv") st.upperSystem.system = "standard";
      st.upperSystem.listType = st.upperSystem.listType || "open";
      st.lowerSystem.districtUnit = st.lowerSystem.districtUnit || (st.lowerSystem.district === "large" ? "prefecture" : st.lowerSystem.district === "multi" ? "grouped" : "single");
      st.lowerSystem.magnitudeMin = st.lowerSystem.magnitudeMin || 3; st.lowerSystem.magnitudeMax = st.lowerSystem.magnitudeMax || 5;
      st.version = 11; return st; },
    2: st => { delete st._fcCache; st.rev = 0; st.scenario = st.scenario || st.difficulty; st.version = 3; return st; },
    3: st => { st.player.membership = st.player.membership || "dues"; st.player.membershipAt = null; st.version = 4; return st; },
    4: st => { st.population = { voters: Object.fromEntries(Data.districts.map(d => [d.id, d.voters])) }; delete st.courts.gapLower; delete st.courts.gapUpper; st.levers.decentral = st.levers.decentral || { value: 0, salience: .5, lastChanged: null }; st.version = 5; return st; },
    // 4.8 労組・若年層・高齢層の3項目を基盤の配列に置き換える。労組が20以上なら労組の基盤に変換する
    5: st => { const u = st.player.union || 0; if (!Array.isArray(st.player.bases)) st.player.bases = u >= 20 ? [{ id: "union", value: clamp(u, 0, 100) }] : []; delete st.player.union; delete st.player.youth; delete st.player.elder; st.version = 6; return st; },
  };
  const rules = S => Data.scenarios[S.scenario || S.difficulty].rules;
  // 5章 組織の形。"dues"：党員制（党費を集める）、"open"：党員を作らない（サポーター制）
  const isOpen = S => S.player.membership === "open";
  const memberWord = S => isOpen(S) ? "サポーター" : "党員";
  const orgK = (S, key) => isOpen(S) ? Data.TUNING[key] : 1;
  // 5章 党員（サポーター）の受け入れ上限。支持率と地方組織で決まり、近づくほど増えにくい。
  // 得票見込み35%・地方組織80でも約42万人で、現実の最大政党の党員数を超える形にはならない
  function memberCapacity(S) {
    const T = Data.TUNING, me = S.parties.player;
    return Math.round((T.MEMBER_CAP_BASE + (me.voteForecast ?? me.support) * T.MEMBER_CAP_PER_SUPPORT)
      * (1 + (me.local.localPower || 0) / 200) * orgK(S, "OPEN_GROWTH"));
  }
  // 上限に対する空きの割合（0〜1）。行動・選挙・毎月の入党に掛ける
  const memberRoom = S => clamp(1 - S.player.members / Math.max(1, memberCapacity(S)), 0, 1);
  const serialize = S => JSON.stringify({ version: SCHEMA, state: S });
  function migrate(data) {
    if (!data || !data.state || !data.state.parties || !(data.version >= 2)) throw new Error("以前の版の保存データは読み込めません");
    if (data.version > SCHEMA) throw new Error("新しい版の保存データは読み込めません");
    let st = data.state, v = data.version;
    while (v < SCHEMA) { if (!MIGRATIONS[v]) throw new Error("以前の版の保存データは読み込めません"); st = MIGRATIONS[v](st); v++; }
    // 旧版で解散風のたびに出ていた賛否のカードは、解散が決まっていないので残さない（13.1）
    if (Array.isArray(st.offers)) st.offers = st.offers.filter(o => !(o.type === "windStance" && !o.decided));
    // 23章 政党の色は定義の色に合わせ直す。古い保存データの色のままにならないようにする
    for (const [id, def] of Object.entries(Data.partyDefs)) if (st.parties[id]) st.parties[id].color = def.color;
    ensureOwnColor(st); // 自党の色が他党と近い保存データもずらす
    Sim.local.normalizeGovernors(st); // 22.9 知事の持ち方をそろえる（配列のままの保存データも読める）
    Sim.local.syncGovernorCounts(st);
    Sim.cabinet.ensureCabinet(st); // 26.5 他党の大臣が記録されていない内閣を埋める
    Sim.diet.ensure(st); // 3.2 会期の状態をそろえる
    st.player.demandLog = st.player.demandLog || {}; st.player.negotiateLog = st.player.negotiateLog || {};
    st.player.flagshipLog = st.player.flagshipLog || {}; st.player.income = st.player.income || {}; st.player.expense = st.player.expense || {};
    st.constitution.proposeLog = st.constitution.proposeLog || {}; st.systemBillLog = st.systemBillLog || {};
    for (const p of Object.values(st.parties)) { p.manifesto = p.manifesto || [...p.axes]; p.anchorAxes = p.anchorAxes || [...p.manifesto];
      p.bases = p.bases || []; p.recentEval = Array.isArray(p.recentEval) ? p.recentEval : st.segments.map(() => 0); }
    Sim.committees.ensure(st, { noReallocate: true }); // 26.8 読み込みでは配分し直さない（再現性を保つ）
    st.player.delegations = st.player.delegations || {}; // 6.4 委任のない保存データでも読める
    return { version: SCHEMA, state: st };
  }
  const deserialize = json => migrate(typeof json === "string" ? JSON.parse(json) : json).state;

  Sim.state = { SCHEMA, MIGRATIONS, rules, isOpen, memberWord, orgK, newGame, customPreset, party, alive, rivals, upper, mpCount, upperQuota, lowerQuota, half, favorability, shiftFav, addTies, memberCapacity, memberRoom, colorDistance, ownColorFor, ensureOwnColor, serialize, deserialize, migrate };
})();
