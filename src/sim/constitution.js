"use strict";
// 仕様 20章 憲法改正、21章 一票の格差
(() => {
  const { clamp, sum } = Sim.util;
  // 20.1 原案の提出（衆院100人または参院50人）
  function propose(S, item) {
    if (Sim.state.mpCount(S.parties.player) === 0) return { ok: false, reason: "議席がないと憲法改正の原案は出せない" };
    if (S.constitution.amended.includes(item)) return { ok: false, reason: "すでに改正済み" };
    if ((S.constitution.cooldown[item] || -1) > S.t) return { ok: false, reason: "同じ項目は3年間発議できない" };
    if (S.constitution.pending || S.bills.some(b => b.kind === "amendment")) return { ok: false, reason: "審議中または国民投票の前" };
    const plog = S.constitution.proposeLog = S.constitution.proposeLog || {};
    if (plog[item] != null && S.t - plog[item] < 6) return { ok: false, reason: "同じ項目の原案は6か月に1回まで" };
    plog[item] = S.t;
    const bill = Sim.bills.makeAmendment(S, "player", item);
    const sup = Sim.state.rivals(S).filter(id => Sim.votes.score(S, S.parties[id], bill) >= .15);
    bill.cosponsors = sup; for (const id of sup) bill.locked[id] = "yes";
    const h = Sim.bills.firstHouse(S, bill);
    if (!h) return { ok: false, reason: "原案の提出には、賛成する議員が衆院100人または参院50人要る" };
    Sim.bills.start(S, bill, h);
    return { ok: true, bill };
  }
  // 20.2 国民投票
  function referendum(S) {
    const p = S.constitution.pending; if (!p || S.t < p.voteAt) return;
    const def = Data.amendments[p.item], bill = { kind: "amendment", vector: def.v, weights: def.w, changes: [] };
    let pw = 0, ps = 0;
    for (const id of Sim.state.alive(S)) { const s = S.parties[id].support; pw += s; ps += s * (p.attitudes[id] ?? .5); }
    const partyRate = pw ? ps / pw : .5;
    let sw = 0, ss = 0; for (const g of S.segments) { const w = g.w * g.turnout; sw += w; ss += w * (Sim.votes.policyEval(S, { axes: g.v, flagship: [] }, bill) + 1) / 2; }
    const rate = clamp(.5 * partyRate + .5 * (sw ? ss / sw : .5) + p.campaign / 100, 0, 1);
    S.constitution.pending = null;
    S.electionLog.push({ kind: "referendum", t: S.t, item: p.item, rate, parties: {} }); Sim.elections.trimElectionLog(S);
    if (rate > .5) { S.constitution.amended.push(p.item); S.log.push({ type: "referendum", passed: true, name: def.name, rate }); return; }
    S.constitution.cooldown[p.item] = S.t + 36;
    for (const [id, a] of Object.entries(p.attitudes)) if (a === 1) { if (id === "player") S.player.trust = clamp(S.player.trust - 5, 0, 100); }
    if (S.government.coalition.includes(p.by)) S.government.approval = clamp(S.government.approval - 10, 0, 100);
    S.log.push({ type: "referendum", passed: false, name: def.name, rate });
  }
  function campaign(S) { const p = S.constitution.pending; if (!p) return false; const dir = (p.attitudes.player ?? .5) >= .5 ? 1 : -1; p.campaign = clamp(p.campaign + dir, -5, 5); return true; }

  // 21.1 人口動態と格差。選挙区ごとの有権者数から最大格差を計算する
  function gap(S, house) {
    const ds = house === "lower" ? Sim.elections.buildDistricts(S) : Sim.elections.upperDistricts(S);
    const per = ds.filter(d => d.seats > 0).map(d => d.voters / d.seats);
    return per.length ? Math.max(...per) / Math.min(...per) : 1;
  }
  // 一極集中と過疎化。地方分権・分散投資（decentral）が進むと逆向きに動く
  function populationMonthly(S) {
    if (!S.population) S.population = { voters: Object.fromEntries(Data.districts.map(d => [d.id, d.voters])) };
    const lv = S.levers.decentral?.value || 0;
    const growth = Math.max(0, S.indicators.growth || 0);
    const annual = { metro: .006 + growth * .001 - .004 * lv, urban: .001 - .0005 * lv, rural: -.009 + .005 * lv };
    for (const d of Data.districts) {
      const rate = (annual[d.type] - .003) / 12; // 全国の人口減
      S.population.voters[d.id] = Math.max(20000, (S.population.voters[d.id] ?? d.voters) * (1 + rate));
    }
  }
  // 区割りの見直し：選挙区の有権者数を平均へ寄せる（人口そのものは動かない）
  function redrawLower(S) {
    const ds = Data.districts, mean = sum(ds.map(d => S.population.voters[d.id])) / ds.length;
    for (const d of ds) S.population.voters[d.id] += (mean - S.population.voters[d.id]) * .75;
  }
  // 21.2 判決。衆院は格差2倍超で違憲状態
  function verdict(S, house, g) {
    const u = Sim.rng.next(S);
    if (house === "upper" && S.constitution.amended.includes("upperRegion")) return "合憲";
    if (house === "lower") { if (g <= 2) return "合憲"; if (g < 2.5) return "違憲状態"; return u < .2 ? "違憲" : "違憲状態"; }
    if (g <= 3) return "合憲"; if (g < 5) return "違憲状態"; return u < .6 ? "違憲" : "違憲状態";
  }
  function courts(S) {
    const c = S.courts, g = S.government;
    for (const p of [...c.pending]) {
      if (S.t < p.at) continue; c.pending = c.pending.filter(x => x !== p);
      const gp = gap(S, p.house), v = verdict(S, p.house, gp);
      S.log.push({ type: "verdict", house: p.house, verdict: v, gap: gp });
      if (v === "合憲") continue;
      c.correction = { house: p.house, by: p.house === "lower" ? S.schedule.lowerElection : Sim.schedule.nextUpper(S), gapAt: gp };
      if (v === "違憲") { for (const id of g.coalition) Sim.supportModel.shock(S, id, -1.5, { review: 0 }); Sim.supportModel.review(S, .22); g.approval = clamp(g.approval - 10, 0, 100); }
      if (g.pm !== "player") { const key = p.house === "lower" ? "adams" : "upperFix"; if (!Sim.systems.lockReason(S, key)) { const b = Sim.bills.makeSystemBill(S, g.pm, key); b.kind = "system"; Sim.bills.submit(S, b); } }
    }
    if (c.correction && S.t >= c.correction.by) {
      const gp = gap(S, c.correction.house), base = c.correction.house === "lower" ? 2 : 3;
      if (gp > base) { for (const id of g.coalition) Sim.supportModel.shock(S, id, -.5, { review: 0 }); Sim.supportModel.review(S, .22); g.approval = clamp(g.approval - 5, 0, 100); S.log.push({ type: "correctionLate" }); }
      c.correction = null;
    }
  }
  Sim.constitution = { propose, referendum, campaign, verdict, courts, gap, populationMonthly, redrawLower };
})();
