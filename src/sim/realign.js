"use strict";
// 仕様 4.7 他党の支持率の動き、27章 政界再編
(() => {
  const { clamp, sum, A2, ym } = Sim.util;
  const T = () => Data.TUNING;
  const smdRatio = S => S.lowerSystem.smdSeats / Sim.state.lowerQuota(S);
  const ruling = (S, id) => S.government.coalition.includes(id);

  // 4.7 他党の支持率も有権者の選択で決まる（support.js）。基準値へ戻る力は廃止した。
  // ここでは政党要件を満たせない状態の記録と、解党の判定だけを行う。
  // 解党は支持率の低さではなく、固定層の小ささ・議席・政党要件で判定する。
  function rivalSupport(S) {
    for (const id of Sim.state.rivals(S)) {
      const p = S.parties[id];
      const req = Sim.partyFinance.meetsRequirement(S, p);
      if (!req && !p.independent) p.reqFail++; else p.reqFail = 0;
    }
    for (const id of Sim.state.rivals(S)) {
      const p = S.parties[id], T = Data.TUNING;
      if (p.independent || p.reqFail < T.DISSOLVE_MONTHS || (p.fixedSupport ?? p.support) >= T.DISSOLVE_SUPPORT || Sim.state.mpCount(p) > T.DISSOLVE_MAX_MPS) continue;
      dissolveParty(S, id);
    }
  }
  function dissolveParty(S, id) {
    const p = S.parties[id];
    let to = Sim.state.rivals(S).filter(x => x !== id && !S.parties[x].independent).sort((a, b) => A2(p.axes, S.parties[b].axes) - A2(p.axes, S.parties[a].axes))[0] || "ind";
    if (to !== "ind" && A2(p.axes, S.parties[to].axes) < .65) to = "ind";
    const q = S.parties[to];
    q.lower += p.lower; q.upperA += p.upperA; q.upperB += p.upperB;
    Sim.local.addLocal(q, p); // 県ごとの内訳も移す（22.2）
    kill(S, id, to);
    S.log.push({ type: "dissolvedParty", party: p.name, to });
  }
  function kill(S, id, to) {
    const p = S.parties[id];
    Sim.supportModel.remove(S, id, to && S.parties[to]?.alive ? to : null); // 固定層の大半は移り、浮動層は選び直す
    p.alive = false; p.lower = 0; p.upperA = 0; p.upperB = 0; p.support = 0;
    const g = S.government;
    if (g.coalition.includes(id) || g.outside?.includes(id) || g.pm === id) {
      const dest = to && S.parties[to]?.alive ? to : null;
      g.coalition = [...new Set(g.coalition.filter(x => x !== id).concat(dest && g.coalition.includes(id) ? [dest] : []))];
      g.outside = [...new Set((g.outside || []).filter(x => x !== id).concat(dest && (g.outside || []).includes(id) ? [dest] : []))];
      if (g.pm === id) g.pm = dest || g.coalition[0];
      if (dest) { g.posts[dest] = (g.posts[dest] || 0) + (g.posts[id] || 0);
        if (g.satisfaction[id] != null) g.satisfaction[dest] = Math.max(g.satisfaction[dest] ?? 60, g.satisfaction[id]); }
      delete g.posts[id]; delete g.satisfaction[id];
      for (const a of g.agreements || []) if (a.by === id) a.by = dest;
      g.agreements = (g.agreements || []).filter(a => a.by);
      if (g.cabinet) { for (const [post, x] of Object.entries(g.cabinet)) { if (x.party === id) { if (dest) x.party = dest; else delete g.cabinet[post]; } }
        // ポスト配分と合わない閣僚を外し、不足分を埋める
        const counts = {}; for (const [post, x] of Object.entries(g.cabinet)) if (post !== "pm") { counts[x.party] = (counts[x.party] || 0) + 1; if (counts[x.party] > (g.posts[x.party] || 0)) delete g.cabinet[post]; }
        if (Sim.cabinet.fillCabinet) Sim.cabinet.fillCabinet(S, g.cabinet); }
      for (const q of Object.values(S.parties)) q.ruling = g.coalition.includes(q.id);
    }
    for (const b of S.bills) { if (b.sponsor === id) b.sponsor = to; b.cosponsors = b.cosponsors.map(x => x === id ? to : x); }
    for (const d of Object.values(S.districtState)) if (d.incumbent === id) d.incumbent = to;
    Sim.local.normalizeGovernors(S);
    for (const g of Object.values(S.governors)) g.parties = [...new Set(g.parties.map(y => y === id ? to : y))];
    for (const c of S.governorCandidates || []) if (c.party === id) c.party = to; // 22.9 国政へ出た元知事も移る
    for (const q of Object.values(S.parties)) if (q.bloc === id) { q.bloc = null; q.blocSince = null; }
    if (S.player.ties[id]) { S.player.ties[to] = Math.max(S.player.ties[to] || 0, S.player.ties[id]); delete S.player.ties[id]; }
  }
  function pressure(S, s) {
    return .4 * clamp((5 - (s.voteForecast ?? s.support)) / 5, 0, 1) + .3 * smdRatio(S) + .3 * (S.schedule.lowerElection - S.t <= 12 ? 1 : 0);
  }
  function seatsAll(p) { return p.lower + p.upperA + p.upperB; }
  function mergeParties(S, aId, bId) {
    const a = S.parties[aId], b = S.parties[bId];
    const wa = seatsAll(a) + 1, wb = seatsAll(b) + 1, w = wa + wb;
    const big = wa >= wb ? a : b;
    const name = Math.max(wa, wb) / Math.min(wa, wb) < 1.5 ? pickName(S) : big.name;
    a.axes = a.axes.map((x, i) => (x * wa + b.axes[i] * wb) / w);
    a.base = (a.base * wa + b.base * wb) / w; a.stance = a.base;
    
    a.lower += b.lower; a.upperA += b.upperA; a.upperB += b.upperB;
    a.favDelta = (a.favDelta * wa + b.favDelta * wb) / w; a.trustInUs = (a.trustInUs * wa + b.trustInUs * wb) / w;
    Sim.local.addLocal(a, b);
    const fl = [...a.flagship, ...b.flagship].sort((x, y) => Math.abs(Sim.votes.idealPlain(a.axes, x.lever) - x.target) - Math.abs(Sim.votes.idealPlain(a.axes, y.lever) - y.target));
    a.flagship = fl.filter((f, i) => fl.findIndex(g => g.lever === f.lever) === i).slice(0, 2);
    a.spread = Math.min(30, Math.max(a.spread, b.spread) + Math.abs(a.axes[a.faultAxis] - b.axes[a.faultAxis]) / 2);
    if (name !== a.name) { a.name = name; a.short = name.slice(0, 3); }
    a.bloc = null; a.blocSince = null; a.mergedAt = S.t;
    kill(S, bId, aId);
  }
  function pickName(S) { const used = new Set(Object.values(S.parties).map(p => p.name)); return Data.partyNames.find(n => !used.has(n)) || `新党${++S.seq.party}`; }
  function newParty(S, axes, o = {}) {
    const id = "new" + (++S.seq.party);
    const def = { name: o.name || pickName(S), short: "", color: ["#00897b", "#6d4c41", "#827717", "#546e7a", "#5e35b1"][S.seq.party % 5], axes, base: .30, vol: 1.5, spread: 8, faultAxis: 0, flagship: [] };
    def.short = def.name.slice(0, 3);
    const p = { ...JSON.parse(JSON.stringify(Object.assign({}, def))), id, support: o.support ?? .5, vol: 1.5, lastPrShare: 0, lower: o.lower || 0, lowerSmd: 0, upperA: o.upperA || 0, upperB: o.upperB || 0, base: .3, stance: .3, smdShare: .3, upperSmdShare: .5, upperStance: .3, favDelta: 0, trustInUs: .7, local: Sim.local.makeLocal(0, 0, 0, 0), spread: 8, faultAxis: 0, bloc: null, blocSince: null, smdCandidates: Math.round((o.support ?? .5) * 15), reqFail: 0, organized: false, independent: false, alive: true, flagship: [] };
    const gaps = Object.keys(Data.levers).map(l => ({ lever: l, ideal: Sim.votes.idealPlain(axes, l), cur: S.levers[l].value })).sort((x, y) => Math.abs(y.ideal - y.cur) / (Data.levers[y.lever].max - Data.levers[y.lever].min) - Math.abs(x.ideal - x.cur) / (Data.levers[x.lever].max - Data.levers[x.lever].min));
    p.flagship = gaps.slice(0, 2).map(g => ({ lever: g.lever, dir: Math.sign(g.ideal - g.cur) || 1, target: Sim.votes.snap(g.lever, g.ideal) }));
    S.parties[id] = p; S.order.push(id);
    Sim.supportModel.register(S, id, o.from, o.frac);
    Sim.state.ensureOwnColor(S); // 23章 新党の色が自党と近いときは自党の色をずらす
    return id;
  }
  // 27.4 分裂
  function trySplit(S) {
    for (const id of Sim.state.rivals(S)) {
      const p = S.parties[id]; if (p.independent || seatsAll(p) < 10) continue;
      let mult = 1;
      if (p.splitBoost && p.splitBoost.until >= S.t) mult = p.splitBoost.mult;
      if ((S.t + id.length * 7) % 24 === 0) mult = Math.max(mult, 2); // 党首選
      if (!Sim.rng.chance(S, T().SPLIT_RATE * p.spread / 20 * mult)) continue;
      const k = Sim.rng.range(S, .1, .3), fa = p.faultAxis, dir = p.axes[fa] >= 50 ? 1 : -1;
      const axes = [...p.axes]; axes[fa] = clamp(axes[fa] + dir * p.spread, 0, 100);
      const lo = Math.round(p.lower * k), ua = Math.round(p.upperA * k), ub = Math.round(p.upperB * k);
      const nid = newParty(S, axes, { lower: lo, upperA: ua, upperB: ub, support: p.support * k * .8, from: id, frac: k * .8 });
      p.lower -= lo; p.upperA -= ua; p.upperB -= ub;
      p.axes[fa] = clamp(p.axes[fa] - dir * p.spread * k, 0, 100);
      S.parties[nid].base = p.base; S.parties[nid].spread = p.spread / 2; p.spread /= 2;
      S.log.push({ type: "split", party: p.name, newParty: S.parties[nid].name });
      return true;
    }
    return false;
  }
  // 27.5 新党
  function tryNewParty(S) {
    if (Sim.state.alive(S).length >= 15) return false;
    const ids = Sim.state.alive(S);
    for (const g of S.segments) {
      const empty = 1 - Math.max(...ids.map(id => A2(g.v, S.parties[id].axes)));
      if (empty <= .25 || g.w < .15 || !Sim.rng.chance(S, T().NEW_PARTY_RATE)) continue;
      const axes = g.v.map(v => clamp(v + Sim.rng.range(S, -10, 10), 0, 100));
      const nid = newParty(S, axes, { support: .3 });
      // 近い党の浮動層の一部が新党へ移る
      for (const id of Sim.state.rivals(S)) { if (id !== nid && A2(S.parties[id].axes, axes) >= .7) Sim.supportModel.transfer(S, id, nid, .04); }
      if (Sim.rng.chance(S, .3)) { const from = Sim.state.rivals(S).filter(x => x !== nid).sort((a, b) => A2(S.parties[b].axes, axes) - A2(S.parties[a].axes, axes))[0]; const n = Math.min(S.parties[from].lower, Sim.rng.int(S, 2, 5)); S.parties[from].lower -= n; S.parties[nid].lower += n; }
      S.log.push({ type: "newParty", party: S.parties[nid].name });
      return true;
    }
    return false;
  }
  // 27.3 統一会派と合流
  function tryBlocMerge(S) {
    const ids = Sim.state.rivals(S).filter(id => !S.parties[id].independent);
    const crowd = ids.length > 10 ? 1.5 : 1;
    const first = ids.sort((a, b) => S.parties[b].lower - S.parties[a].lower)[0];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = S.parties[ids[i]], b = S.parties[ids[j]];
      if (ruling(S, a.id) !== ruling(S, b.id)) continue;
      const near = A2(a.axes, b.axes), bd = Math.abs(a.base - b.base);
      const small = seatsAll(a) >= seatsAll(b) ? b : a, big = small === a ? b : a;
      const P = pressure(S, small);
      if (a.bloc === b.id && b.bloc === a.id) {
        if (near < .70) { a.bloc = b.bloc = null; S.log.push({ type: "blocEnd", a: a.name, b: b.name }); return true; }
        if (S.t - a.blocSince >= 6 && near >= .80 && bd <= .25 && Sim.rng.chance(S, T().MERGE_RATE * P * (near - .8) / .2 * crowd)) { S.log.push({ type: "merged", a: big.name, b: small.name }); mergeParties(S, big.id, small.id); return true; }
        continue;
      }
      if (a.bloc || b.bloc) continue;
      // 第一党の吸収
      if (big.id === first) { if (small.lower <= big.lower / 5 && P >= .5 && near >= .8 && Sim.rng.chance(S, T().MERGE_RATE * P * (near - .8) / .2)) { S.log.push({ type: "absorbed", a: big.name, b: small.name }); mergeParties(S, big.id, small.id); return true; } continue; }
      if (near >= .75 && bd <= .30 && Sim.rng.chance(S, T().BLOC_RATE * P * (near - .75) / .25 * crowd)) { a.bloc = b.id; b.bloc = a.id; a.blocSince = b.blocSince = S.t; S.log.push({ type: "bloc", a: a.name, b: b.name }); return true; }
    }
    return false;
  }
  function monthly(S) {
    rivalSupport(S);
    if (tryBlocMerge(S)) return;
    if (trySplit(S)) return;
    if (tryNewParty(S)) return;
    // 27.6 他党から自党への申し入れ
    for (const id of Sim.state.rivals(S)) {
      const ev = evaluatePlayer(S, id, "bloc");
      if (ev.accept && !S.parties[id].bloc && Sim.rng.chance(S, .02 * pressure(S, S.parties[id]))) { Sim.deals.offer(S, { type: seatsAll(S.parties[id]) < seatsAll(S.parties.player) && evaluatePlayer(S, id, "merge").accept ? "merge" : "bloc", from: id }); break; }
    }
  }
  // 27.6 自党と再編
  function evaluatePlayer(S, id, kind) {
    const p = S.parties[id], me = S.parties.player, near = A2(p.axes, me.axes), ties = S.player.ties[id] || 0;
    const reasons = [];
    const need = kind === "merge" ? .80 : .75;
    if (near < need) reasons.push(`路線の近さ ${near.toFixed(2)}（${need}以上が要る）`);
    if (Math.abs(p.base - me.base) > (kind === "merge" ? .25 : .30)) reasons.push("制度観が離れている");
    if (ties < 50) reasons.push(`協力関係 ${Math.round(ties)}（50以上が要る）`);
    if (ruling(S, id) !== ruling(S, "player")) reasons.push("与党と野党で分かれている");
    if (kind === "merge" && seatsAll(p) >= seatsAll(me)) reasons.push("相手の議席が自党以上（統一会派まで）");
    const score = (near - need) + (ties - 50) / 100 + (Sim.state.favorability(S, p) - 50) / 250;
    return { accept: !reasons.length && score >= 0, score, need: 0, reasons };
  }
  function playerBloc(S, id) { const p = S.parties[id], me = S.parties.player; p.bloc = "player"; me.bloc = id; p.blocSince = me.blocSince = S.t; S.log.push({ type: "bloc", a: me.name, b: p.name }); }
  function playerMerge(S, id) {
    const p = S.parties[id], me = S.parties.player;
    me.lower += p.lower; me.upperA += p.upperA; me.upperB += p.upperB;
    Sim.local.addLocal(me, p);
    const before = S.player.legislators.length;
    Sim.people.syncCount(S);
    for (const m of S.player.legislators.slice(before)) m.loyalty = 40;
    S.player.cohesion = clamp(S.player.cohesion - 5, 0, 100);
    S.log.push({ type: "merged", a: me.name, b: p.name });
    kill(S, id, "player");
  }
  // 分裂のきっかけを記録する（27.4）
  function boost(S, id, mult, months) { const p = S.parties[id]; if (p) p.splitBoost = { mult, until: S.t + months }; }
  Sim.realign = { monthly, rivalSupport, mergeParties, newParty, dissolveParty, evaluatePlayer, playerBloc, playerMerge, boost, pressure };
})();
