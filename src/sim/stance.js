"use strict";
// 仕様 10章 賛否が自党に与える影響
(() => {
  const { clamp } = Sim.util;
  function applyVote(S, bill) {
    if (bill.effectsDone) return; bill.effectsDone = true;
    const vote = bill.playerVote || "abstain"; if (vote === "abstain") return;
    const me = S.parties.player, P = S.player;
    const k = me.lower + me.upperA + me.upperB === 0 ? .5 : 1; // 9.5 議席0の表明は半分
    const sal = bill.salience ?? .5, sign = vote === "yes" ? 1 : -1;
    // 10.1 路線
    const kk = (vote === "yes" ? (bill.sponsor === "player" || bill.cosponsors.includes("player") ? .10 : .06) : .03) * k;
    const moves = bill.changes && bill.changes.length ? bill.changes.map(c => ({ v: c.steps > 0 ? Data.levers[c.lever].v : Sim.util.mirror(Data.levers[c.lever].v), w: Data.levers[c.lever].w, m: Math.abs(c.steps) / 3 })) : [{ v: bill.vector, w: bill.weights, m: 1 }];
    for (const mv of moves) for (let i = 0; i < 5; i++) me.axes[i] = clamp(me.axes[i] + sign * kk * mv.m * (mv.w[i] || 0) * (mv.v[i] - me.axes[i]), 0, 100);
    // 10.2 公約違反
    const pm = Sim.votes.policyEval(S, { axes: P.manifesto, flagship: [] }, bill);
    if (vote === "yes" && pm < -.3) { P.trust = clamp(P.trust - 10 * sal * Math.abs(pm) * k, 0, 100); S.log.push({ type: "pledgeBroken", name: bill.name }); }
    if (vote === "no" && pm > .5) { P.trust = clamp(P.trust - 6 * sal * pm * k, 0, 100); S.log.push({ type: "pledgeOpposed", name: bill.name }); }
    // 10.3 年代
    for (const seg of S.segments) {
      const c = Sim.votes.policyEval(S, { axes: seg.v, flagship: [] }, bill);
      P.segBonus[seg.name] = clamp((P.segBonus[seg.name] || 0) + (vote === "yes" ? 6 : -3) * sal * c * k, -15, 15);
    }
    // 10.4 他党の好感度
    for (const id of Sim.state.rivals(S)) {
      const r = S.parties[id];
      let d = 4 * sal * Sim.votes.policyEval(S, r, bill) * sign * k;
      if (r.flagship.some(f => (bill.changes || []).some(c => c.lever === f.lever))) d *= 2.5;
      Sim.state.shiftFav(r, d);
    }
    // 9.5 与党なのに閣法・予算に反対
    const gov = S.government;
    if (gov.coalition.includes("player") && gov.pm !== "player" && vote === "no" && ["cabinet", "budget"].includes(bill.kind))
      gov.pmSat = clamp((gov.pmSat ?? 60) - 8, 0, 100);
  }
  Sim.stance = { applyVote };
})();
