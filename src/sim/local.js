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
  const governorShare = (S, pref, id = "player") => { const list = S.governors?.[pref] || []; return list.includes(id) ? 1 / list.length : 0; };
  const governorScore = (S, id = "player") => sum(PREFS.map(pref => governorWeight(pref) * governorShare(S, pref, id)));
  // 知事のいる県ごとの効きの内訳（画面と計算で同じ数字を使う）
  function governorPrefs(S, id = "player") {
    const T = Data.TUNING;
    return PREFS.filter(pref => governorShare(S, pref, id) > 0).map(pref => {
      const share = governorShare(S, pref, id), weight = governorWeight(pref), score = weight * share;
      const baseFloor = T.GOV_BASE_FLOOR * Math.sqrt(share), baseCap = baseFloor + T.GOV_BASE_GROW_CAP * share;
      return { pref, share, parties: (S.governors[pref] || []).length, weight, score,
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
    const T = Data.TUNING, list = S.governors?.[pref] || [], weight = governorWeight(pref);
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
    const branches = p.id === "player" ? S.player.branches : Math.min(47, p.lower / 4 + l.prefAssembly / 30);
    const st = p.id === "player" ? (1 + (50 - S.player.style) / 200) * Sim.state.orgK(S, "OPEN_LOCALPOWER") : 1;
    const gov = S.governors ? governorScore(S, p.id) * Data.TUNING.GOV_LOCALPOWER : l.governors * .8;
    let v = l.prefAssembly / L.pref * 200 + l.muniAssembly / L.muni * 150 + gov + l.mayors * .01 + branches / 47 * 20 * st;
    return clamp(v, 0, 100);
  }
  function initGovernors(S) {
    S.governors = {};
    for (const [pref] of Data.governorTerms) S.governors[pref] = Data.governorInit(pref).filter(id => S.parties[id]);
    syncGovernorCounts(S);
  }
  function syncGovernorCounts(S) {
    for (const id of Sim.state.alive(S)) S.parties[id].local.governors = 0;
    for (const list of Object.values(S.governors)) for (const id of list) if (S.parties[id]) S.parties[id].local.governors++;
  }
  // 22.5 この月の知事選
  function governorsAt(S, t) {
    const d = ym(t);
    return Data.governorTerms.filter(([, e]) => { const [y, m] = e.split("-").map(Number); return m === d.m && d.y >= y && (d.y - y) % 4 === 0; }).map(([p]) => p);
  }
  // 22.5 当選率。その県の地盤と県議の数も効く（地盤の高い県では独自候補も通りやすい）
  function ownChance(S, pref) {
    const me = S.parties.player, list = S.governors[pref] || [];
    ensure(me);
    const penalty = !list.length ? 0 : list.includes("player") ? .10 : .25;
    return clamp(.05 + me.local.localPower / 200 + me.support / 40 + (S.player.prefBase?.[pref] || 0) / 500
      + Math.min(.08, (me.local.byPref[pref]?.prefAssembly || 0) / 150) - penalty, .02, .8);
  }
  function rideChance(S, pref) {
    const me = S.parties.player; ensure(me);
    const lp = sum((S.governors[pref] || []).map(id => S.parties[id]?.local.localPower || 0));
    return clamp(.5 + lp / 200 + (S.player.prefBase?.[pref] || 0) / 1000
      + Math.min(.05, (me.local.byPref[pref]?.prefAssembly || 0) / 300), .5, .95);
  }
  function governorElections(S) {
    for (const pref of governorsAt(S, S.t)) {
      const plan = S.player.governorPlans[pref]; delete S.player.governorPlans[pref];
      let res = "kept", list = S.governors[pref] || [];
      if (plan?.mode === "own") {
        if (Sim.rng.chance(S, ownChance(S, pref))) { S.governors[pref] = ["player"]; res = "won"; } else res = "lost";
      } else if (plan?.mode === "ride") {
        if (Sim.rng.chance(S, rideChance(S, pref))) { S.governors[pref] = [...new Set([...list, "player"])]; res = "won"; } else { S.governors[pref] = []; res = "lost"; }
      } else if (Sim.rng.chance(S, .1)) {
        const top = Sim.state.rivals(S).sort((a, b) => S.parties[b].local.localPower - S.parties[a].local.localPower).slice(0, 2);
        S.governors[pref] = top; res = "changed";
      }
      S.log.push({ type: "governor", pref, result: res, mode: plan?.mode || null });
    }
    syncGovernorCounts(S);
  }
  // 22.5 擁立・推薦の予約（2か月前から）
  function planGovernor(S, pref, mode, withParty) {
    const t0 = upcomingGovernorT(S, pref); if (t0 === null || t0 - S.t > 2 || t0 - S.t < 0) return { ok: false, reason: "知事選の2か月前から" };
    S.player.governorPlans[pref] = { mode, with: withParty || null };
    if (mode === "ride") { for (const id of S.governors[pref] || []) { if (S.parties[id]) Sim.state.shiftFav(S.parties[id], 5); Sim.state.addTies(S, id, 5); } }
    return { ok: true };
  }
  function upcomingGovernorT(S, pref) { for (let t = S.t; t <= S.t + 48; t++) if (governorsAt(S, t).includes(pref)) return t; return null; }
  // 22.5 市長選（全体の1/48が毎月改選）
  function mayorsMonthly(S) {
    const ids = Sim.state.alive(S), lp = sum(ids.map(id => S.parties[id].local.localPower)) || 1;
    const region = S.government.pm === "player" ? Sim.cabinet.minister(S, "region") : null;
    for (const id of ids) {
      const p = S.parties[id], target = Data.LOCAL_TOTAL.mayors * .6 * p.local.localPower / lp;
      p.local.mayors = Math.max(0, p.local.mayors + (target - p.local.mayors) / 48);
      if (id === "player" && region) p.local.mayors += (region.coord / 50) * .1;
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
      pref: clamp(clamp(.15 + me.support * .04 + lp / 250 + perBranch / 20000 + add + Data.TUNING.GOV_LOCAL_RATE_PREF * govShare, .05, .85) * mult, .05, .90) * weak,
      muni: clamp(clamp(.30 + me.support * .03 + lp / 300 + add + Data.TUNING.GOV_LOCAL_RATE_MUNI * govShare, .10, .90) * mult, .10, .95) * weak,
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
    const cost = Math.max(0, pref - prev.pref) * 100 + Math.max(0, muni - prev.muni) * 30;
    if (!Sim.partyFinance.canPay(S, cost)) return { ok: false, reason: "資金が足りない" };
    Sim.partyFinance.spend(S, cost, "local");
    S.player.localPlan = { pref, muni, focus: cleanFocus(focus === undefined ? prev.focus : focus) };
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
      ids.forEach((id, i) => { const p = S.parties[id]; ensure(p);
        (nextTotals[id] = nextTotals[id] || {})[key] = Math.max(0, Math.round((p.local[key] / cur * rest) * .7 + rest * .3 * w[i] / tw)); });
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
    me.support += .3;
    S.electionLog.push({ kind: "local", t: S.t, pref, muni, before, plan, parties: Object.fromEntries(Sim.state.alive(S).map(id => [id, { pref: S.parties[id].local.prefAssembly, muni: S.parties[id].local.muniAssembly }])) });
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
    if (accept) { if(a.kind==="governor") planGovernor(S,a.pref,"ride"); else { const plan=P.localPlan||{pref:0,muni:0,focus:[]}; plan.pref=(plan.pref||0)+1; P.localPlan=plan; } P.gravity=clamp((P.gravity??55)+2,0,100); }
    else { P.cohesion=clamp(P.cohesion-2,0,100); P.gravity=clamp((P.gravity??55)-2,0,100); }
    S.log.push({type:"localApplication",pref:a.pref,role:a.role,accept});
    return true;
  }
  function monthly(S) { applications(S);
    for (const id of Sim.state.alive(S)) S.parties[id].local.localPower = powerOf(S, S.parties[id]);
    mayorsMonthly(S);
    governorElections(S);
  }
  Sim.local = { PREFS, ensure, ensureAll, makeLocal, setCounts, addLocal, byPrefList, takePrefAssembly, applications, respondApplication, powerOf, governorWeight, governorShare, governorScore, governorPrefs, governorEffects, governorBenefit, initGovernors, syncGovernorCounts, governorsAt, ownChance, rideChance, planGovernor, upcomingGovernorT, isUnified, caps, rates, expected, focusInfo, cleanFocus, LOCAL_FOCUS_MAX, planLocal, unifiedElection, monthly };
  void tOf;
})();
