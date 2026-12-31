"use strict";
// 仕様 22章 地方選挙と地方組織
(() => {
  const { clamp, sum, ym, tOf } = Sim.util;
  // 22.2 県議・市町村議は都道府県ごとに何人いるかを持つ（byPref）。
  // prefAssembly / muniAssembly はその合計で、常に内訳と一致させる
  const PREFS = Data.prefTable.map(r => r[0]);
  const emptyByPref = () => Object.fromEntries(PREFS.map(x => [x, { prefAssembly: 0, muniAssembly: 0 }]));
  // 合計 total を重みで配る（最大剰余法。同点は都道府県の順）
  function allocate(total, weights) {
    total = Math.max(0, Math.round(total || 0));
    const out = Object.fromEntries(PREFS.map(x => [x, 0]));
    if (!total) return out;
    const w = PREFS.map(x => Math.max(0, weights?.[x] || 0));
    const tw = sum(w);
    if (!tw) return allocate(total, Object.fromEntries(PREFS.map(x => [x, Data.prefPop[x] || 0])));
    const raw = PREFS.map((x, i) => total * w[i] / tw);
    let left = total;
    PREFS.forEach((x, i) => { out[x] = Math.floor(raw[i]); left -= out[x]; });
    const order = PREFS.map((x, i) => i).sort((a, b) => (raw[b] - Math.floor(raw[b])) - (raw[a] - Math.floor(raw[a])) || a - b);
    for (let i = 0; left > 0; i++, left--) out[PREFS[order[i % order.length]]]++;
    return out;
  }
  const popWeights = () => Object.fromEntries(PREFS.map(x => [x, Data.prefPop[x] || 0]));
  // 重点県があるときは当選者の7割が重点県に寄り、残りは全国に人口比で散る
  function focusWeights(focus) {
    const list = cleanFocus(focus), w = popWeights();
    if (!list.length) return w;
    const totalPop = sum(Object.values(w)), focusPop = sum(list.map(x => w[x]));
    return Object.fromEntries(PREFS.map(x => [x, w[x] / totalPop * .3 + (list.includes(x) ? w[x] / focusPop * .7 : 0)]));
  }
  function syncTotals(p) {
    p.local.prefAssembly = sum(PREFS.map(x => p.local.byPref[x].prefAssembly));
    p.local.muniAssembly = sum(PREFS.map(x => p.local.byPref[x].muniAssembly));
  }
  // 内訳がない（古い保存データ）ときは、合計を人口比で県に配る
  function ensure(p) {
    if (!p.local) p.local = { prefAssembly: 0, muniAssembly: 0, governors: 0, mayors: 0, localPower: 0 };
    const l = p.local;
    if (!l.byPref || typeof l.byPref !== "object") {
      const a = allocate(l.prefAssembly, popWeights()), b = allocate(l.muniAssembly, popWeights());
      l.byPref = Object.fromEntries(PREFS.map(x => [x, { prefAssembly: a[x], muniAssembly: b[x] }]));
    } else {
      for (const x of PREFS) { const e = l.byPref[x] || (l.byPref[x] = { prefAssembly: 0, muniAssembly: 0 });
        e.prefAssembly = Math.max(0, Math.round(e.prefAssembly || 0)); e.muniAssembly = Math.max(0, Math.round(e.muniAssembly || 0)); }
      for (const x of Object.keys(l.byPref)) if (!PREFS.includes(x)) delete l.byPref[x];
      syncTotals(p);
    }
    return l;
  }
  const ensureAll = S => { for (const p of Object.values(S.parties)) ensure(p); };
  function makeLocal(prefAssembly = 0, muniAssembly = 0, governors = 0, mayors = 0) {
    const p = { local: { prefAssembly, muniAssembly, governors, mayors, localPower: 0 } };
    ensure(p); return p.local;
  }
  // 合計を決め直して県に配り直す。focus があれば重点県に寄せ、なければ今の内訳の比を保つ
  function setCounts(p, prefTotal, muniTotal, focus) {
    ensure(p);
    const cur = key => Object.fromEntries(PREFS.map(x => [x, p.local.byPref[x][key] + (Data.prefPop[x] || 0) / 1000]));
    const w = focus && cleanFocus(focus).length ? focusWeights(focus) : null;
    const a = allocate(prefTotal, w || cur("prefAssembly")), b = allocate(muniTotal, w || cur("muniAssembly"));
    for (const x of PREFS) p.local.byPref[x] = { prefAssembly: a[x], muniAssembly: b[x] };
    syncTotals(p);
  }
  // 合併・解党・合流で地方議員を移す（県ごとの内訳もそのまま足す）
  function addLocal(dst, src) {
    ensure(dst); ensure(src);
    for (const x of PREFS) { dst.local.byPref[x].prefAssembly += src.local.byPref[x].prefAssembly; dst.local.byPref[x].muniAssembly += src.local.byPref[x].muniAssembly; }
    dst.local.governors += src.local.governors; dst.local.mayors += src.local.mayors;
    syncTotals(dst);
  }
  // 県ごとの内訳（多い順。0人の県は出さない）
  const byPrefList = p => { ensure(p); return PREFS.map(x => ({ pref: x, prefAssembly: p.local.byPref[x].prefAssembly, muniAssembly: p.local.byPref[x].muniAssembly }))
    .filter(x => x.prefAssembly || x.muniAssembly).sort((a, b) => b.prefAssembly - a.prefAssembly || b.muniAssembly - a.muniAssembly); };
  // 国政に引き上げる県議を1人減らす。その県に県議がいなければ false
  function takePrefAssembly(p, pref) {
    ensure(p);
    if (!PREFS.includes(pref) || p.local.byPref[pref].prefAssembly < 1) return false;
    p.local.byPref[pref].prefAssembly--; syncTotals(p); return true;
  }
  // 22.8 知事の効き。県の規模（人口が47県の平均と比べてどれだけ大きいかの平方根）を、
  // その知事を推薦した党の数で割る。単独で推薦する平均的な県の知事で1、東京都を単独で約2.3、
  // 平均的な県を3党で相乗りすると約0.33になる。党名や路線では決まらない
  const AVG_POP = sum(Object.values(Data.prefPop)) / 47;
  const governorWeight = pref => Math.sqrt((Data.prefPop[pref] || AVG_POP) / AVG_POP);
  // 22.9 知事は人として持つ：名前・推薦した党・任期・人気・路線・国政への意欲。
  // 古い保存データ（推薦した党のIDの配列）もそのまま読めるよう、取り出しは partiesOf を通す
  const partiesOf = g => Array.isArray(g) ? g : (g?.parties || []);
  const governorParties = (S, pref) => partiesOf(S.governors?.[pref]);
  const hash = str => { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
  function nextTermEnd(S, pref) {
    const e = (Data.governorTerms.find(([x]) => x === pref) || [])[1];
    if (!e) return S.t + 48;
    const [y, m] = e.split("-").map(Number); let t = tOf(y, m);
    while (t <= S.t) t += 48;
    return t;
  }
  // 知事1人を作る。deterministic のときは乱数の状態を進めない（初期値と古い保存データの変換用）
  function makeGovernor(S, pref, parties, opts = {}) {
    const det = !!opts.deterministic, rnd = k => det ? hash(`${pref}:${parties.join(",")}:${k}`) : Sim.rng.next(S);
    const f = rnd("f") < .3;
    let name = opts.name || null;
    if (!name) {
      const taken = new Set(Object.values(S.governors || {}).map(g => g?.name).filter(Boolean));
      for (let i = 0; i < 50 && !name; i++) {
        const cand = `${Data.surnames[Math.floor(rnd("s" + i) * Data.surnames.length)]} ${(f ? Data.givenF : Data.givenM)[Math.floor(rnd("g" + i) * (f ? Data.givenF : Data.givenM).length)]}`;
        if (!Data.excludedNames.includes(cand) && !taken.has(cand)) name = cand;
      }
      name = name || `${Data.surnames[0]} ${(f ? Data.givenF : Data.givenM)[0]}`;
    }
    const termEnd = opts.termEnd ?? nextTermEnd(S, pref);
    const axes = [0, 1, 2, 3, 4].map(i => {
      const base = parties.length ? sum(parties.map(id => S.parties[id]?.axes[i] ?? 50)) / parties.length : 50;
      return clamp(base + (rnd("a" + i) - .5) * 24, 0, 100);
    });
    return { name, gender: f ? "f" : "m", parties: [...new Set(parties)], termStart: termEnd - 48, termEnd,
      popularity: Math.round(35 + rnd("pop") * 40), axes, ambition: .4 + rnd("amb") * 1.2, cooldownUntil: 0, vacant: false };
  }
  // 知事の持ち方をそろえる（古い保存データの配列・欠けた項目を補う）
  function normalizeGovernors(S) {
    S.governors = S.governors || {};
    if (!Array.isArray(S.governorCandidates)) S.governorCandidates = [];
    for (const pref of PREFS) {
      const g = S.governors[pref];
      if (Array.isArray(g) || !g) { S.governors[pref] = makeGovernor(S, pref, (g || Data.governorInit(pref)).filter(id => S.parties[id]), { deterministic: true }); continue; }
      if (g.vacant) { g.parties = []; g.electionAt = g.electionAt ?? S.t + Data.TUNING.GOV_NAT_ELECTION_IN; continue; }
      g.parties = [...new Set((g.parties || []).filter(id => S.parties[id]))];
      if (!g.name || !g.axes || g.termEnd === undefined || g.popularity === undefined) {
        const made = makeGovernor(S, pref, g.parties, { deterministic: true, name: g.name || undefined, termEnd: g.termEnd });
        Object.assign(g, { ...made, ...g, parties: g.parties });
      }
      g.termStart = g.termStart ?? g.termEnd - 48;
      g.ambition = g.ambition ?? 1; g.cooldownUntil = g.cooldownUntil || 0;
    }
    return S.governors;
  }
  const governorInfo = (S, pref) => { normalizeGovernors(S); return S.governors[pref]; };
  const governorShare = (S, pref, id = "player") => { const list = governorParties(S, pref); return list.includes(id) ? 1 / list.length : 0; };
  const governorScore = (S, id = "player") => sum(PREFS.map(pref => governorWeight(pref) * governorShare(S, pref, id)));
  // 知事のいる県ごとの効きの内訳（画面と計算で同じ数字を使う）
  function governorPrefs(S, id = "player") {
    const T = Data.TUNING;
    return PREFS.filter(pref => governorShare(S, pref, id) > 0).map(pref => {
      const share = governorShare(S, pref, id), weight = governorWeight(pref), score = weight * share;
      const baseFloor = T.GOV_BASE_FLOOR * Math.sqrt(share), baseCap = baseFloor + T.GOV_BASE_GROW_CAP * share;
      const info = governorInfo(S, pref);
      return { pref, share, parties: info.parties.length, partyIds: [...info.parties], name: info.name, termStart: info.termStart, termEnd: info.termEnd, popularity: info.popularity, weight, score,
        districts: Data.districts.filter(d => d.pref === pref).length,
        baseFloor, baseCap,
        voteMult: 1 + T.BASE_PREF_K * baseFloor / 100, voteMultCap: 1 + T.BASE_PREF_K * baseCap / 100,
        prMult: 1 + T.BASE_PR_K * baseFloor / 100,
        localPower: score * T.GOV_LOCALPOWER, donations: score * T.GOV_DONATION, members: score * T.GOV_MEMBERS };
    }).sort((a, b) => b.score - a.score);
  }
  // 知事全体の効きの合計
  function governorEffects(S, id = "player") {
    const T = Data.TUNING, prefs = governorPrefs(S, id), score = sum(prefs.map(x => x.score));
    return { prefs, count: prefs.length, score,
      localPower: score * T.GOV_LOCALPOWER, donations: score * T.GOV_DONATION, members: score * T.GOV_MEMBERS,
      candidateCap: Math.floor(score * T.GOV_CANDIDATE_CAP),
      localCapPref: Math.round(score * T.GOV_LOCAL_CAP_PREF), localCapMuni: Math.round(score * T.GOV_LOCAL_CAP_MUNI) };
  }
  // 知事選で勝ったときに増える効き（独自候補と相乗りの判断材料）
  function governorBenefit(S, pref, mode) {
    const T = Data.TUNING, list = governorParties(S, pref), weight = governorWeight(pref);
    const nowShare = governorShare(S, pref), nowScore = weight * nowShare;
    const share = mode === "own" ? 1 : (list.includes("player") ? nowShare : 1 / (list.length + 1));
    const scoreGain = Math.max(0, weight * share - nowScore);
    const baseFloor = T.GOV_BASE_FLOOR * Math.sqrt(share), baseCap = baseFloor + T.GOV_BASE_GROW_CAP * share;
    const chance = mode === "own" ? ownChance(S, pref) : rideChance(S, pref);
    const score = governorScore(S);
    return { pref, mode, chance, share, weight, scoreGain, expectedScore: chance * scoreGain,
      localPowerGain: scoreGain * T.GOV_LOCALPOWER, donationsGain: scoreGain * T.GOV_DONATION, membersGain: scoreGain * T.GOV_MEMBERS,
      candidateCapGain: Math.floor((score + scoreGain) * T.GOV_CANDIDATE_CAP) - Math.floor(score * T.GOV_CANDIDATE_CAP),
      baseFloor, baseCap, voteMult: 1 + T.BASE_PREF_K * baseFloor / 100, voteMultCap: 1 + T.BASE_PREF_K * baseCap / 100,
      districts: Data.districts.filter(d => d.pref === pref).length, keeps: scoreGain === 0 && nowShare > 0 };
  }
  // 22.2 地方組織（自党は支部の項に活動の傾向の係数、4.6）。知事の分は22.8の効きで数える
  function powerOf(S, p) {
    const L = Data.LOCAL_TOTAL, l = p.local;
    // 支部は1県3つまでで最大141。47で頭打ちにせず、増えるほど伸びが細る形にする。
    // 他党の支部数は議席と県議から見積もる（47県を埋める水準を上限の目安にする）
    const branches = p.id === "player" ? S.player.branches : Math.min(47, p.lower / 4 + l.prefAssembly / 30) * 3;
    const st = p.id === "player" ? (1 + (50 - S.player.style) / 200) * Sim.state.orgK(S, "OPEN_LOCALPOWER") : 1;
    const gov = S.governors ? governorScore(S, p.id) * Data.TUNING.GOV_LOCALPOWER : l.governors * .8;
    let v = l.prefAssembly / L.pref * 200 + l.muniAssembly / L.muni * 150 + gov + l.mayors * .01
      + 20 * (1 - Math.exp(-branches / 47)) / (1 - Math.exp(-3)) * st;
    return clamp(v, 0, 100);
  }
  function initGovernors(S) {
    S.governors = {}; S.governorCandidates = [];
    for (const [pref] of Data.governorTerms) S.governors[pref] = makeGovernor(S, pref, Data.governorInit(pref).filter(id => S.parties[id]), { deterministic: true });
    syncGovernorCounts(S);
  }
  function syncGovernorCounts(S) {
    for (const id of Sim.state.alive(S)) S.parties[id].local.governors = 0;
    for (const g of Object.values(S.governors || {})) for (const id of partiesOf(g)) if (S.parties[id]) S.parties[id].local.governors++;
  }
  // 22.5・22.9 この月の知事選（任期満了と、辞職で空席になった県の知事選）
  function governorsAt(S, t) {
    normalizeGovernors(S);
    return PREFS.filter(pref => { const g = S.governors[pref]; return g.vacant ? g.electionAt <= t : g.termEnd <= t; }); // 任期満了を過ぎた知事も対象にする
  }
  // 22.5 当選率。その県の地盤と県議の数も効く（地盤の高い県では独自候補も通りやすい）
  function ownChance(S, pref) {
    const me = S.parties.player, list = governorParties(S, pref);
    ensure(me);
    const penalty = !list.length ? 0 : list.includes("player") ? .10 : .25;
    return clamp(.05 + me.local.localPower / 200 + (me.voteForecast ?? me.support) / 40 + (S.player.prefBase?.[pref] || 0) / 500
      + Math.min(.08, (me.local.byPref[pref]?.prefAssembly || 0) / 150) - penalty, .02, .8);
  }
  function rideChance(S, pref) {
    const me = S.parties.player; ensure(me);
    if (S.governors[pref]?.vacant) return clamp(ownChance(S, pref) + .15, .02, .95); // 空席では相乗り先がいない
    const lp = sum(governorParties(S, pref).map(id => S.parties[id]?.local.localPower || 0));
    return clamp(.5 + lp / 200 + (S.player.prefBase?.[pref] || 0) / 1000
      + Math.min(.05, (me.local.byPref[pref]?.prefAssembly || 0) / 300), .5, .95);
  }
  function governorElections(S) {
    normalizeGovernors(S);
    for (const pref of governorsAt(S, S.t)) {
      const plan = S.player.governorPlans[pref]; delete S.player.governorPlans[pref];
      const cur = S.governors[pref], wasVacant = !!cur.vacant;
      let res = "kept", parties = [...cur.parties], samePerson = !wasVacant;
      const top = () => Sim.state.rivals(S).filter(id => !S.parties[id].independent)
        .sort((a, b) => S.parties[b].local.localPower - S.parties[a].local.localPower).slice(0, 2);
      if (plan?.mode === "own") {
        if (Sim.rng.chance(S, ownChance(S, pref))) { parties = ["player"]; samePerson = false; res = "won"; }
        else if (wasVacant) { parties = top(); samePerson = false; res = "lost"; } else res = "lost";
      } else if (plan?.mode === "ride") {
        if (Sim.rng.chance(S, rideChance(S, pref))) { parties = wasVacant ? [...new Set([...top().slice(0, 1), "player"])] : [...new Set([...parties, "player"])]; samePerson = !wasVacant; res = "won"; }
        else { parties = wasVacant ? top() : []; samePerson = false; res = "lost"; }
      } else if (wasVacant || Sim.rng.chance(S, .1)) {
        parties = top(); samePerson = false; res = "changed";
      }
      if (samePerson) { // 現職が再選された。任期はこの月から4年
        cur.parties = parties; cur.termStart = S.t; cur.termEnd = S.t + 48;
        cur.popularity = clamp(Math.round(cur.popularity + Sim.rng.range(S, -6, 8)), 5, 98);
      } else {
        S.governors[pref] = makeGovernor(S, pref, parties, { termEnd: S.t + 48 });
      }
      S.log.push({ type: "governor", pref, result: res, mode: plan?.mode || null, name: S.governors[pref].name, vacant: wasVacant });
    }
    syncGovernorCounts(S);
  }
  // 22.5 擁立・推薦の予約（2か月前から）
  function planGovernor(S, pref, mode, withParty) {
    const t0 = upcomingGovernorT(S, pref); if (t0 === null || t0 - S.t > 2 || t0 - S.t < 0) return { ok: false, reason: "知事選の2か月前から" };
    S.player.governorPlans[pref] = { mode, with: withParty || null };
    if (mode === "ride") { for (const id of governorParties(S, pref)) { if (S.parties[id]) Sim.state.shiftFav(S.parties[id], 5); Sim.state.addTies(S, id, 5); } }
    return { ok: true };
  }
  function upcomingGovernorT(S, pref) { for (let t = S.t; t <= S.t + 48; t++) if (governorsAt(S, t).includes(pref)) return t; return null; }

  // 22.9 知事の国政進出。知事が自主的に国政へ出ることを表明することがある。
  // 確率は県の規模、任期の残り、知事の人気、推薦した党との路線の距離、推薦した党の支持率、
  // 本人の意欲で決まる。党名の固定表では決めない
  function governorNationalChance(S, pref) {
    const g = governorInfo(S, pref), T = Data.TUNING;
    if (!g || g.vacant || !g.name) return { p: 0, reasons: ["空席"] };
    const served = S.t - g.termStart, left = g.termEnd - S.t;
    if (served < 6 || left < 1 || (g.cooldownUntil || 0) > S.t) return { p: 0, reasons: ["就任直後・慰留の直後・任期満了の月は表明しない"] };
    const weight = governorWeight(pref);
    const sizeF = .6 + .4 * weight;
    const termF = left <= 6 ? 2.2 : left <= 12 ? 1.6 : served >= 36 ? 1.25 : served < 12 ? .35 : 1;
    const popF = .5 + g.popularity / 60;
    let routeF = 1.05, routeText = "推薦した党がない";
    if (g.parties.length) {
      const a2 = sum(g.parties.map(id => Sim.util.A2(g.axes, S.parties[id].axes))) / g.parties.length;
      const support = Math.max(...g.parties.map(id => S.parties[id].support || 0));
      routeF = (.75 + (1 - a2) * 1.1) * (.85 + Math.min(30, support) / 60);
      routeText = `推薦した党との路線の一致度${a2.toFixed(2)}`;
    }
    const p = clamp(T.GOV_NAT_BASE * sizeF * termF * popF * routeF * (g.ambition || 1), 0, T.GOV_NAT_MAX);
    return { p, reasons: [`県の規模${weight.toFixed(2)}`, `任期の残り${left}か月`, `人気${g.popularity}`, routeText] };
  }
  // 慰留が成功する確率。自党との路線の近さ、信頼、求心力で上がり、本人の意欲と人気で下がる
  function persuadeChance(S, pref) {
    const g = governorInfo(S, pref);
    if (!g || g.vacant) return 0;
    const a2 = Sim.util.A2(g.axes, S.parties.player.axes);
    return clamp(Data.TUNING.GOV_NAT_PERSUADE_BASE + (a2 - .6) * .9 + (S.player.trust - 50) / 200
      + ((S.player.gravity ?? 55) - 55) / 300 - ((g.ambition || 1) - 1) * .18 - (g.popularity - 55) / 300, .12, .88);
  }
  const governorCandidateQuality = (pref, popularity) =>
    clamp(1 + (popularity - 30) / 400 + (governorWeight(pref) - 1) * .02, .95, 1.25);
  // 知事が辞める。知事の効きはその時点で消え、その県では2か月後に知事選が行われる
  function resignGovernor(S, pref) {
    const g = governorInfo(S, pref);
    S.governors[pref] = { name: null, parties: [], vacant: true, formerName: g.name,
      electionAt: S.t + Data.TUNING.GOV_NAT_ELECTION_IN, termStart: null, termEnd: S.t + Data.TUNING.GOV_NAT_ELECTION_IN,
      popularity: 0, axes: null, ambition: 0, cooldownUntil: 0 };
    syncGovernorCounts(S);
    for (const id of Sim.state.alive(S)) S.parties[id].local.localPower = powerOf(S, S.parties[id]);
    Sim.cache.touch(S);
    return g;
  }
  function addGovernorCandidate(S, g, pref, party, house) {
    S.governorCandidates = (S.governorCandidates || []).filter(c => c.name !== g.name);
    const cand = { name: g.name, pref, party, house, popularity: g.popularity, axes: [...g.axes],
      quality: governorCandidateQuality(pref, g.popularity), declaredAt: S.t };
    S.governorCandidates.push(cand);
    return cand;
  }
  // 国政へ出る院の選び方：近い選挙を優先し、どちらも遠ければ衆院が多い
  function chooseHouse(S) {
    const lowerAt = S.schedule.pendingElection === "lower" ? S.t + 1 : S.schedule.lowerElection;
    const upperAt = Sim.schedule.nextUpper(S);
    if (upperAt && upperAt - S.t <= 18 && upperAt < lowerAt) return "upper";
    if (lowerAt - S.t <= 18) return "lower";
    return Sim.rng.chance(S, .7) ? "lower" : "upper";
  }
  // 慰留に失敗した・答えなかった知事が移る先：路線の近い党。遠ければ無所属
  function leaveDestination(S, g) {
    const rivals = Sim.state.rivals(S).filter(id => !S.parties[id].independent && S.parties[id].alive);
    const best = rivals.map(id => ({ id, a2: Sim.util.A2(g.axes, S.parties[id].axes), score: Sim.util.A2(g.axes, S.parties[id].axes) + (S.parties[id].support || 0) / 100 }))
      .sort((a, b) => b.score - a.score)[0];
    if (!best || best.a2 < .62 || Sim.rng.chance(S, .25)) return "ind";
    return best.id;
  }
  function leaveForNational(S, pref, outcome) {
    const g = governorInfo(S, pref), party = leaveDestination(S, g), house = chooseHouse(S);
    const cand = addGovernorCandidate(S, g, pref, party, house);
    resignGovernor(S, pref);
    S.log.push({ type: "governorNational", outcome, pref, name: cand.name, party, house, electionAt: S.t + Data.TUNING.GOV_NAT_ELECTION_IN });
    return cand;
  }
  // 自党へ送り出す：知事を辞め、地元の県を地元とする候補者になる（知事の経歴と人気を持つ）。
  // 候補者の上限を超えていても受け入れる。衆院はその県の選挙区、参院はその県の選挙区へ置く
  function sendGovernorToNational(S, pref, house) {
    const g = governorInfo(S, pref);
    const c = Sim.people.makePerson(S, { avg: 6 });
    Object.assign(c, { name: g.name, gender: g.gender || c.gender, popularity: g.popularity, axes: [...g.axes],
      home: pref, origin: "governor", specialty: "地方", loyalty: 70, district: null, upperDistrict: null, upperPr: false, prBlock: null, prRank: null });
    c.campaign = Math.max(c.campaign, 7);
    S.player.candidateList.push(c);
    resignGovernor(S, pref);
    let placed = null;
    if (house === "upper") {
      const d = Sim.elections.upperDistricts(S).find(x => (x.prefs || [x.pref]).includes(pref));
      if (d && Sim.campaign.placeUpper(S, c.id, d.id)) placed = d.id;
    } else {
      const districts = Sim.elections.buildDistricts(S).filter(d => d.pref === pref);
      const raws = Sim.elections.lowerOpponentRaws(S, districts);
      const ranked = [...districts].sort((a, b) =>
        (Sim.elections.strength(S, S.parties.player, b) / Math.max(.01, raws[b.id]?.[0] || .01))
        - (Sim.elections.strength(S, S.parties.player, a) / Math.max(.01, raws[a.id]?.[0] || .01)));
      for (const d of ranked) if (Sim.campaign.place(S, c.id, d.id)) { placed = d.id; break; }
    }
    S.player.attention = clamp(S.player.attention + 3, 0, 100);
    S.player.trust = clamp(S.player.trust + 1, 0, 100);
    S.log.push({ type: "governorNational", outcome: "sent", pref, name: c.name, party: "player", house, district: placed,
      electionAt: S.t + Data.TUNING.GOV_NAT_ELECTION_IN });
    return c;
  }
  // 本部のカードへの判断。action: "lower"（衆院へ送り出す）・"upper"（参院へ）・"persuade"（慰留）・false（期限切れ）
  function respondGovernorNational(S, o, action) {
    const g = governorInfo(S, o.pref);
    if (!g || g.vacant || (o.name && g.name !== o.name)) return true;
    if (action === "lower" || action === "upper") { sendGovernorToNational(S, o.pref, action); return true; }
    if (action === "persuade") {
      if (Sim.rng.chance(S, persuadeChance(S, o.pref))) {
        g.cooldownUntil = S.t + Data.TUNING.GOV_NAT_COOLDOWN;
        g.axes = g.axes.map((a, i) => clamp(a + (S.parties.player.axes[i] - a) * .2, 0, 100));
        S.log.push({ type: "governorNational", outcome: "persuaded", pref: o.pref, name: g.name });
      } else {
        S.player.cohesion = clamp(S.player.cohesion - 3, 0, 100);
        S.player.trust = clamp(S.player.trust - 2, 0, 100);
        leaveForNational(S, o.pref, "persuadeFailed");
      }
      return true;
    }
    // 期限までに答えなければ、知事が自分で決める
    if (Sim.rng.chance(S, .5)) {
      g.cooldownUntil = S.t + 12;
      S.log.push({ type: "governorNational", outcome: "expiredStayed", pref: o.pref, name: g.name });
    } else leaveForNational(S, o.pref, "expiredLeft");
    return true;
  }
  // 毎月の表明。自党が推薦する知事は本部のカードで判断し、他党の知事はその党の候補者として国政へ出る。
  // 表明は月に1人まで（同時に何人も出て画面が埋まらないようにする）
  function governorNationalMonthly(S) {
    if (S.t < 3 || (S.electionTurn && !S.electionTurn.done)) return null;
    normalizeGovernors(S);
    const prefs = [...PREFS].sort(() => Sim.rng.next(S) - .5);
    for (const pref of prefs) {
      const g = S.governors[pref];
      if (!g || g.vacant) continue;
      if (S.offers.some(o => o.type === "governorNational" && o.pref === pref)) continue;
      const { p, reasons } = governorNationalChance(S, pref);
      if (!p || !Sim.rng.chance(S, p)) continue;
      if (g.parties.includes("player")) {
        return Sim.deals.offer(S, { type: "governorNational", from: "player", pref, name: g.name,
          popularity: g.popularity, termEnd: g.termEnd, reasons, dueAt: S.t + 2 });
      }
      const party = g.parties.length
        ? [...g.parties].sort((a, b) => (S.parties[b]?.support || 0) - (S.parties[a]?.support || 0))[0] : "ind";
      const house = chooseHouse(S);
      const cand = addGovernorCandidate(S, g, pref, party, house);
      resignGovernor(S, pref);
      S.log.push({ type: "governorNational", outcome: "declared", pref, name: cand.name, party, house,
        electionAt: S.t + Data.TUNING.GOV_NAT_ELECTION_IN });
      return cand;
    }
    return null;
  }
  // 国政へ出た元知事が立つ選挙区（地元の県の中で、その党が最も戦える区。自分の党の現職の区は避ける）
  function governorCandidateDistricts(S, house, districts) {
    const out = {};
    for (const cand of S.governorCandidates || []) {
      if (cand.house !== house || cand.party === "player" || !S.parties[cand.party]?.alive) continue;
      const inPref = districts.filter(d => (d.prefs || [d.pref]).includes(cand.pref));
      if (!inPref.length) continue;
      const score = d => Sim.elections.strength(S, S.parties[cand.party], d)
        * (S.districtState[d.id]?.incumbent === cand.party ? .7 : 1);
      const best = [...inPref].sort((a, b) => score(b) - score(a))[0];
      if (!out[best.id]) out[best.id] = cand;
    }
    return out;
  }
  // その選挙が終わったら、国政へ出た元知事の候補は消える（当選すれば現職として残る）
  function clearGovernorCandidates(S, house, winnerName = null) {
    S.governorCandidates = (S.governorCandidates || []).filter(c =>
      winnerName ? c.name !== winnerName : c.house !== house);
  }
  // 22.5 市長選（全体の1/48が毎月改選）
  function mayorsMonthly(S) {
    const ids = Sim.state.alive(S), lp = sum(ids.map(id => S.parties[id].local.localPower)) || 1;
    // 地方創生担当大臣の党によらず、その党の市町村長が増えやすくなる（26.5）
    const region = Sim.cabinet.minister(S, "region");
    const regionParty = S.government.cabinet?.region?.party;
    for (const id of ids) {
      const p = S.parties[id], target = Data.LOCAL_TOTAL.mayors * .6 * p.local.localPower / lp;
      p.local.mayors = Math.max(0, p.local.mayors + (target - p.local.mayors) / 48);
      if (id === regionParty && region) p.local.mayors += (region.coord / 50) * .1;
    }
  }
  // 22.4 統一地方選
  const isUnified = S => { const d = ym(S.t); return d.m === 4 && (d.y - 2027) % 4 === 0 && d.y >= 2027; };
  // 22.4 擁立の上限。知事のいる県の組織で候補者を集めやすくなる分（22.8）を足す
  function caps(S) { const g = governorEffects(S); return { pref: S.player.branches * 8 + g.localCapPref, muni: Math.floor(S.player.branches * 30 + S.player.members / (Sim.state.isOpen(S) ? Data.TUNING.OPEN_LOCAL_CAP : 300)) + g.localCapMuni }; }
  // 22.4 擁立の重点地域：統一地方選で候補者を集中させる都道府県（最大3県）。
  // 全国に薄く立てる代わりに重点県へ寄せるので、当選率は重点県の地盤（22.7）に応じて上がり、
  // 当選した地方議員はその県の地盤を押し上げる。重点県の定数を超えて立てた分は薄まる。
  const LOCAL_FOCUS_MAX = 3;
  const cleanFocus = list => [...new Set((list || []).filter(x => Data.prefTable.some(r => r[0] === x)))].slice(0, LOCAL_FOCUS_MAX);
  function focusInfo(S, focus) {
    const list = cleanFocus(focus);
    const avgBase = list.length ? sum(list.map(x => S.player.prefBase?.[x] || 0)) / list.length : 0;
    const pop = sum(list.map(x => Data.prefPop[x] || 0)), totalPop = sum(Object.values(Data.prefPop));
    // 重点県で受け止められる擁立数の目安（県議・市町村議の定数の人口比の6割）
    const capPref = list.length ? sum(list.map(x => Math.max(8, Math.round(Data.LOCAL_TOTAL.pref * (Data.prefPop[x] || 0) / totalPop * .6)))) : Infinity;
    const capMuni = list.length ? sum(list.map(x => Math.max(30, Math.round(Data.LOCAL_TOTAL.muni * (Data.prefPop[x] || 0) / totalPop * .6)))) : Infinity;
    return { list, avgBase, pop, capPref, capMuni, mult: list.length ? 1 + .18 / Math.sqrt(list.length) * (.6 + avgBase / 125) : 1 };
  }
  function rates(S, focus) {
    const me = S.parties.player, P = S.player, lp = me.local.localPower;
    const perBranch = P.members / Math.max(1, P.branches);
    const weak = (perBranch < 500 ? .8 : 1) * Sim.state.orgK(S, "OPEN_LOCAL_RATE"); // 22.6、5章 組織の形
    const add = Sim.supporters.mobilization(S) * .0005; // 4.8 基盤の動員力
    const info = focusInfo(S, focus === undefined ? P.localPlan?.focus : focus), mult = info.mult;
    // 22.8 知事のいる県では、県政とつながる候補が通りやすい。重点県に知事がいればその取り分だけ、
    // 重点がなければ全国に薄く効く
    const govShare = info.list.length ? sum(info.list.map(x => governorShare(S, x))) / info.list.length
      : Math.min(1, governorScore(S) / 47);
    return {
      pref: clamp(clamp(.15 + (me.voteForecast ?? me.support) * .04 + lp / 250 + perBranch / 20000 + add + Data.TUNING.GOV_LOCAL_RATE_PREF * govShare, .05, .85) * mult, .05, .90) * weak,
      muni: clamp(clamp(.30 + (me.voteForecast ?? me.support) * .03 + lp / 300 + add + Data.TUNING.GOV_LOCAL_RATE_MUNI * govShare, .10, .90) * mult, .10, .95) * weak,
    };
  }
  // 擁立数と重点地域から、当選の見込みを求める。重点県の定数の目安を超えた分は当選率が3割に薄まる
  function expected(S, pref, muni, focus) {
    const info = focusInfo(S, focus), r = rates(S, info.list);
    const win = (n, cap, rate) => Math.min(n, cap) * rate + Math.max(0, n - cap) * rate * .3;
    return { ...info, rates: r, prefWin: win(pref, info.capPref, r.pref), muniWin: win(muni, info.capMuni, r.muni) };
  }
  function planLocal(S, pref, muni, focus) {
    const c = caps(S); pref = clamp(Math.round(pref), 0, c.pref); muni = clamp(Math.round(muni), 0, c.muni);
    const prev = S.player.localPlan || { pref: 0, muni: 0 };
    const paidPref = Math.max(prev.paidPref || 0, prev.pref || 0), paidMuni = Math.max(prev.paidMuni || 0, prev.muni || 0);
    const cost = Math.max(0, pref - paidPref) * 100 + Math.max(0, muni - paidMuni) * 30; // 減らして戻しても二重に払わない
    if (!Sim.partyFinance.canPay(S, cost)) return { ok: false, reason: "資金が足りない" };
    Sim.partyFinance.spend(S, cost, "local");
    S.player.localPlan = { pref, muni, paidPref: Math.max(paidPref, pref), paidMuni: Math.max(paidMuni, muni), focus: cleanFocus(focus === undefined ? prev.focus : focus) };
    return { ok: true, cost };
  }
  function unifiedElection(S) {
    const me = S.parties.player, plan = S.player.localPlan || { pref: 0, muni: 0, focus: [] }, ex = expected(S, plan.pref, plan.muni, plan.focus);
    const pref = Math.round(ex.prefWin * Sim.rng.range(S, .85, 1.1)), muni = Math.round(ex.muniWin * Sim.rng.range(S, .85, 1.1));
    ensure(me);
    const before = { pref: me.local.prefAssembly, muni: me.local.muniAssembly };
    setCounts(me, pref, muni, ex.list); // 当選者を県ごとに配る（重点県に寄る）
    // 他党：改選分（約3割）を支持率と地方組織で配り直す
    const ids = Sim.state.rivals(S), nextTotals = {};
    for (const key of ["prefAssembly", "muniAssembly"]) {
      const total = key === "prefAssembly" ? Data.LOCAL_TOTAL.pref : Data.LOCAL_TOTAL.muni;
      const rest = Math.max(0, total - me.local[key]);
      const cur = sum(ids.map(id => S.parties[id].local[key])) || 1;
      const w = ids.map(id => Math.max(.01, S.parties[id].support) * (1 + S.parties[id].local.localPower / 100));
      const tw = sum(w);
      let assigned = 0;
      ids.forEach((id, i) => { const p = S.parties[id]; ensure(p);
        const v = i === ids.length - 1 ? Math.max(0, rest - assigned) : Math.max(0, Math.round((p.local[key] / cur * rest) * .7 + rest * .3 * w[i] / tw));
        assigned += v; (nextTotals[id] = nextTotals[id] || {})[key] = v; }); // 合計が定数を超えて水増しされない
    }
    for (const id of ids) setCounts(S.parties[id], nextTotals[id].prefAssembly, nextTotals[id].muniAssembly);
    S.player.localPlan = null;
    // 重点県で当選した地方議員は、その県の地盤（22.7）を押し上げる
    if (ex.list.length && (pref || muni)) {
      const gain = clamp((pref + muni / 8) / ex.list.length * .25, 0, 12);
      S.player.prefBase = S.player.prefBase || {};
      for (const x of ex.list) S.player.prefBase[x] = clamp((S.player.prefBase[x] || 0) + gain, 0, 100);
      Sim.cache.touch(S);
    }
    Sim.supportModel.shock(S, "player", .3);
    S.electionLog.push({ kind: "local", t: S.t, pref, muni, before, plan, parties: Object.fromEntries(Sim.state.alive(S).map(id => [id, { pref: S.parties[id].local.prefAssembly, muni: S.parties[id].local.muniAssembly }])) }); Sim.elections.trimElectionLog(S);
    S.log.push({ type: "election", kind: "local", pref, muni, before, focus: ex.list });
  }
  function applications(S) {
    const P = S.player; P.localApplications = P.localApplications || [];
    const unifiedIn = (() => { for (let t=S.t; t<=S.t+12; t++) { const d=ym(t); if (d.m===4 && d.y>=2027 && (d.y-2027)%4===0) return t-S.t; } return 99; })();
    if (unifiedIn <= 2 && !P.localApplications.some(a=>a.kind==="unified" && a.t===S.t+unifiedIn)) {
      P.localApplications.push({ id:"la"+S.t+"u", kind:"unified", t:S.t+unifiedIn, pref:Data.prefTable[Sim.rng.int(S,0,46)][0], role:"県議", name:"地方議員候補", status:"pending" });
      Sim.deals.offer(S,{type:"localApplication",from:"player",appId:"la"+S.t+"u",dueAt:S.t+1});
    }
    for (let t=S.t; t<=S.t+2; t++) for (const pref of governorsAt(S,t)) {
      const id="la"+t+pref; if (P.localApplications.some(a=>a.id===id)) continue;
      P.localApplications.push({id,kind:"governor",t,pref,role:"知事",name:"知事候補",status:"pending"});
      Sim.deals.offer(S,{type:"localApplication",from:"player",appId:id,dueAt:S.t+1});
    }
  }
  function respondApplication(S, appId, accept) {
    const P=S.player, a=(P.localApplications||[]).find(x=>x.id===appId); if(!a||a.status!=="pending") return true;
    a.status=accept?"accepted":"rejected";
    if (accept) {
      if (a.kind === "governor") { const r = planGovernor(S, a.pref, "ride"); if (!r.ok) { a.status = "pending"; return true; } }
      else { const plan = P.localPlan || { pref: 0, muni: 0, focus: [] };
        if ((plan.pref || 0) + 1 > caps(S).pref || !Sim.partyFinance.canPay(S, 100)) { a.status = "pending"; return true; }
        Sim.partyFinance.spend(S, 100, "local"); plan.pref = (plan.pref || 0) + 1; plan.paidPref = Math.max(plan.paidPref || 0, plan.pref); P.localPlan = plan; }
      P.gravity = clamp((P.gravity ?? 55) + 2, 0, 100);
    }
    else { P.cohesion=clamp(P.cohesion-2,0,100); P.gravity=clamp((P.gravity??55)-2,0,100); }
    S.log.push({type:"localApplication",pref:a.pref,role:a.role,accept});
    return true;
  }
  function monthly(S) { applications(S);
    for (const id of Sim.state.alive(S)) S.parties[id].local.localPower = powerOf(S, S.parties[id]);
    mayorsMonthly(S);
    governorElections(S);
    governorNationalMonthly(S); // 22.9 知事の国政進出の表明
  }
  Sim.local = { PREFS, ensure, ensureAll, makeLocal, setCounts, addLocal, byPrefList, takePrefAssembly, applications, respondApplication, powerOf, governorWeight, governorShare, governorScore, governorPrefs, governorEffects, governorBenefit, initGovernors, syncGovernorCounts, governorsAt, ownChance, rideChance, planGovernor, upcomingGovernorT, partiesOf, governorParties, governorInfo, normalizeGovernors, makeGovernor, governorNationalChance, persuadeChance, respondGovernorNational, governorNationalMonthly, governorCandidateDistricts, clearGovernorCandidates, resignGovernor, sendGovernorToNational, governorElections, isUnified, caps, rates, expected, focusInfo, cleanFocus, LOCAL_FOCUS_MAX, planLocal, unifiedElection, monthly };
  void tOf;
})();
