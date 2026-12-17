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
    S.electionLog.push({ kind: "referendum", t: S.t, item: p.item, rate, parties: {} });
    if (rate > .5) { S.constitution.amended.push(p.item); S.log.push({ type: "referendum", passed: true, name: def.name, rate }); return; }
    S.constitution.cooldown[p.item] = S.t + 36;
    for (const [id, a] of Object.entries(p.attitudes)) if (a === 1) { if (id === "player") S.player.trust = clamp(S.player.trust - 5, 0, 100); }
    if (S.government.coalition.includes(p.by)) S.government.approval = clamp(S.government.approval - 10, 0, 100);
    S.log.push({ type: "referendum", passed: false, name: def.name, rate });
  }
  function campaign(S) { const p = S.constitution.pending; if (!p) return false; const dir = (p.attitudes.player ?? .5) >= .5 ? 1 : -1; p.campaign = clamp(p.campaign + dir, -5, 5); return true; }

  // 21.2 判決
  function verdict(S, house, gap) {
    const u = Sim.rng.next(S);
    if (house === "upper" && S.constitution.amended.includes("upperRegion")) return "合憲";
    if (house === "lower") { if (gap < 2) return "合憲"; if (gap < 2.3) return u < .3 ? "違憲状態" : "合憲"; return u < .2 ? "違憲" : u < .9 ? "違憲状態" : "合憲"; }
    if (gap < 3) return "合憲"; if (gap < 3.5) return u < .3 ? "違憲状態" : "合憲"; if (gap < 5) return u < .2 ? "違憲" : u < .9 ? "違憲状態" : "合憲";
    return u < .6 ? "違憲" : "違憲状態";
  }
  function courts(S) {
    const c = S.courts, g = S.government;
    for (const p of [...c.pending]) {
      if (S.t < p.at) continue; c.pending = c.pending.filter(x => x !== p);
      const gap = p.house === "lower" ? c.gapLower : c.gapUpper, v = verdict(S, p.house, gap);
      S.log.push({ type: "verdict", house: p.house, verdict: v, gap });
      if (v === "合憲") continue;
      c.correction = { house: p.house, by: p.house === "lower" ? S.schedule.lowerElection : Sim.schedule.nextUpper(S), gapAt: gap };
      if (v === "違憲") { for (const id of g.coalition) S.parties[id].support = Math.max(.2, S.parties[id].support - 1.5); g.approval = clamp(g.approval - 10, 0, 100); }
      // 21.3 是正の法案が与党から出される
      if (g.pm !== "player") { const key = p.house === "lower" ? "adams" : "upperFix"; if (!Sim.systems.lockReason(S, key)) { const b = Sim.bills.makeSystemBill(S, g.pm, key); b.kind = "system"; Sim.bills.submit(S, b); } }
    }
    if (c.correction && S.t >= c.correction.by) {
      const gap = c.correction.house === "lower" ? c.gapLower : c.gapUpper, base = c.correction.house === "lower" ? 2 : 3;
      if (gap >= base) { for (const id of g.coalition) S.parties[id].support = Math.max(.2, S.parties[id].support - .5); g.approval = clamp(g.approval - 5, 0, 100); S.log.push({ type: "correctionLate" }); }
      c.correction = null;
    }
    c.gapLower += .03 / 12; c.gapUpper += .05 / 12;
    void sum;
  }
  Sim.constitution = { propose, referendum, campaign, verdict, courts };
})();
