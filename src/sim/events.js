"use strict";
// 仕様 17章 事件と争点
(() => {
  const { clamp, ym } = Sim.util;
  const bump = (S, lever, d) => { S.levers[lever].salience = clamp(S.levers[lever].salience + d, 0, 1); };
  function monthly(S) {
    const ind = S.indicators, f = S.fiscal, m = ym(S.t).m, flags = S.eventFlags = S.eventFlags || {};
    // 17.1 条件を満たした最初の月だけ
    const once = (key, cond, fn) => { if (cond && !flags[key]) { flags[key] = true; fn(); } else if (!cond) flags[key] = false; };
    if (m === 6) { if (S.lastTfr !== undefined && ind.tfr < S.lastTfr) { bump(S, "childBen", .2); bump(S, "eduFree", .2); S.log.push({ type: "issue", key: "tfr" }); } S.lastTfr = ind.tfr; }
    once("inflation", ind.inflation > 3, () => { bump(S, "vatStd", .2); bump(S, "gasTax", .2); S.log.push({ type: "issue", key: "inflation" }); });
    S.negWage = ind.realWage < 0 ? (S.negWage || 0) + 1 : 0;
    once("wage", S.negWage >= 12, () => { bump(S, "minWage", .2); bump(S, "taxWall", .2); S.log.push({ type: "issue", key: "wage" }); });
    once("rate", ind.longRate > 2.5, () => S.log.push({ type: "issue", key: "rate" }));
    once("health", f.health < 30, () => { bump(S, "vatStd", .2); bump(S, "socialIns", .2); S.log.push({ type: "issue", key: "health" }); });
    // 17.2 偶発的な事件
    const roll = Sim.rng.next(S);
    if (roll < .01) { S.log.push({ type: "disaster" }); Sim.committees.crisisSpecial(S, "disaster"); for (const id of S.government.coalition) Sim.supportModel.shock(S, id, .5, { review: 0 }); Sim.supportModel.review(S, .22); supp(S, 5, "災害"); }
    else if (roll < .03) { const ids = Sim.state.rivals(S); const id = Sim.rng.pick(S, ids); Sim.supportModel.shock(S, id, -1.5); bump(S, "donation", .3); S.log.push({ type: "scandalOther", party: id }); }
    else if (roll < .04) { bump(S, "defense", .3); bump(S, "spyLaw", .3); bump(S, "landReg", .3); S.log.push({ type: "crisis" }); Sim.committees.crisisSpecial(S, "security"); }
    else if (roll < .045) { Sim.indicators.addFx(S, "growth", -1.5, 0, 3, 12); S.log.push({ type: "recession" }); supp(S, 8, "景気対策"); }
    for (const l of Object.values(S.levers)) l.salience = clamp(l.salience - .02, .1, 1);
  }
  function supp(S, amount, reason) {
    if (S.government.pm === "player") Sim.deals.offer(S, { type: "supplementary", from: "player", amount, reason, dueAt: S.t + 1 });
    else Sim.budget.supplementary(S, amount, "public", reason);
  }
  Sim.events = { monthly };
})();
