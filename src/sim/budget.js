"use strict";
// 仕様 8章 財政と予算
(() => {
  const { clamp, sum, ym } = Sim.util;
  const taxes = f => f.revenue.income + f.revenue.corp + f.revenue.vat + f.revenue.otherTax;
  const spendTotal = f => sum(Object.values(f.spend));
  // 8.4
  function health(f) {
    const pb = (taxes(f) + f.revenue.nonTax - (spendTotal(f) - f.spend.debtService)) / f.gdp * 100;
    const debtRatio = f.debt / f.gdp * 100, serviceRatio = f.spend.debtService / taxes(f) * 100;
    return clamp(60 + 8 * pb - .15 * (debtRatio - 180) - .8 * Math.max(0, serviceRatio - 30), 0, 100);
  }
  const ratios = f => ({ pb: (taxes(f) + f.revenue.nonTax - (spendTotal(f) - f.spend.debtService)) / f.gdp * 100, debt: f.debt / f.gdp * 100, service: f.spend.debtService / taxes(f) * 100, taxes: taxes(f), spend: spendTotal(f) });
  // 8.1 水準の変更で、分野の額と税収が自動で変わる
  function applyLeverChange(S, lever, steps) {
    const d = Data.levers[lever], f = S.fiscal; if (!d.budget || !steps) return;
    if (d.kind === "revenue") f.revenue[d.cat] = Math.max(0, f.revenue[d.cat] + d.budget * steps);
    else if (d.kind === "spend" && d.cat !== "defense") f.spend[d.cat] = Math.max(0, f.spend[d.cat] - d.budget * steps);
  }
  // 毎月（8.1、8.3、8.4）
  function monthly(S) {
    const f = S.fiscal, ind = S.indicators, m = ym(S.t).m;
    const nominal = (ind.growth + ind.inflation) / 100 / 12;
    f.gdp *= 1 + nominal;
    f.revenue.income *= 1 + nominal * 1.1; f.revenue.corp *= 1 + nominal * 1.3; f.revenue.vat *= 1 + nominal; f.revenue.otherTax *= 1 + nominal;
    f.spend.social = f.spend.social * (1 + ind.inflation / 100 / 12) + .5 / 12; // 高齢化の自然増と物価
    for (const k of ["other", "public", "child", "industry"]) f.spend[k] *= 1 + ind.inflation / 100 / 12;
    f.spend.defense = S.levers.defense.value / 100 * f.gdp;
    f.spend.localTax = taxes(f) * .24;
    f.spend.debtService = f.debt / 60 + f.debt * f.avgRate / 100;
    f.revenue.bonds = Math.max(0, spendTotal(f) - taxes(f) - f.revenue.nonTax);
    f.debt += (f.revenue.bonds - f.debt / 60) / 12;  // 8.3 debt += 発行 − 償還（年額を月割り）
    if (m === 4) f.avgRate += (ind.longRate - f.avgRate) / 9;
    f.health = health(f);
    f.confidence += (f.health - f.confidence) / 12;
    // 8.4 格下げと金利の急騰
    f.lowMonths = f.confidence < 25 ? (f.lowMonths || 0) + 1 : 0;
    if (f.lowMonths === 6) { ind.longRate += .5; rulingSupport(S, -1); S.log.push({ type: "downgrade" }); }
    if (f.confidence < 15 && !f.spiked) { f.spiked = true; ind.longRate += 1.5; Sim.indicators.addFx(S, "growth", -1.0, 0, 12); S.government.approval = clamp(S.government.approval - 15, 0, 100); S.log.push({ type: "rateSpike" }); }
    if (f.confidence >= 25) f.spiked = false;
    budgetCycle(S, m);
  }
  function rulingSupport(S, d) { for (const id of S.government.coalition) Sim.supportModel.shock(S, id, d, { review: 0 }); Sim.supportModel.review(S, .22); }

  // 8.2 予算の流れ
  function aiDraft(S, pmId) {
    const p = S.parties[pmId], draft = {};
    for (const [k, c] of Object.entries(Data.budgetCategories)) draft[k] = clamp(Math.round((Sim.util.agreement(p.axes, c.v, c.w) - .5) * 10), -5, 5);
    if (S.fiscal.health < 30) for (const k of Object.keys(draft)) draft[k] = clamp(draft[k] - 1, -5, 5);
    for (const pr of S.player.budgetPromises || []) draft[pr.cat] = clamp(draft[pr.cat] + pr.pct, -5, 5);
    S.player.budgetPromises = [];
    return draft;
  }
  function budgetCycle(S, m) {
    const g = S.government, y = ym(S.t).y;
    if (m === 12 && !S.budget) {
      S.budget = { fy: y + 1, stage: "draft", draft: g.pm === "player" ? { social: 0, child: 0, public: 0, industry: 0 } : aiDraft(S, g.pm), by: g.pm };
      if (g.pm === "player") for (const pr of S.player.budgetPromises || []) S.budget.draft[pr.cat] = clamp((S.budget.draft[pr.cat] || 0) + pr.pct, -5, 5);
      S.log.push({ type: "budgetDraft", by: g.pm });
    }
    if (m === 1 && S.budget && S.budget.stage === "draft") submitBudget(S);
    if (m === 4 && S.budget && S.budget.stage !== "enacted") {
      // 暫定予算
      rulingSupport(S, -1); g.approval = clamp(g.approval - 5, 0, 100);
      S.log.push({ type: "interimBudget" });
      S.budget.stage = "interim";
    }
    if (m === 6 && S.budget && S.budget.stage !== "enacted") S.budget = null;
  }
  function submitBudget(S) {
    const g = S.government, B = S.budget;
    const bill = { id: "b" + (++S.seq.bill), kind: "budget", name: `${B.fy}年度予算`, sponsor: g.pm, cosponsors: [], changes: [], draft: { ...B.draft }, vector: [50, 50, 50, 50, 50], weights: [0, 0, 0, 0, 0], salience: .7, locked: {}, playerVote: null };
    // ベクトル：分野のベクトルを増減の大きさで重み付け
    const ent = Object.entries(B.draft).filter(([, v]) => v);
    if (ent.length) { const tw = sum(ent.map(([, v]) => Math.abs(v))); const vec = [0, 0, 0, 0, 0], w = [0, 0, 0, 0, 0];
      for (const [k, v] of ent) { const c = Data.budgetCategories[k], vv = v > 0 ? c.v : Sim.util.mirror(c.v); for (let i = 0; i < 5; i++) { vec[i] += vv[i] * Math.abs(v) / tw; w[i] = Math.max(w[i], c.w[i]); } }
      bill.vector = vec; bill.weights = w; }
    B.stage = "deliberation"; B.bill = bill;
    Sim.bills.start(S, bill, "lower");
    bill.voteAt = S.t + 1;
  }
  function enactBudget(S, bill) {
    for (const [k, pct] of Object.entries(bill.draft)) S.fiscal.spend[k] *= 1 + pct / 100;
    if (bill.draft.industry) Sim.indicators.addFx(S, "growth", bill.draft.industry * .02, 3, 12, 24);
    if (bill.draft.public) Sim.indicators.addFx(S, "growth", bill.draft.public * .015, 3, 12, 24);
    if (bill.draft.child) Sim.indicators.addFx(S, "tfr", bill.draft.child * .002, 6, 24, 24);
    if (S.budget) S.budget.stage = "enacted";
    S.fiscal.health = health(S.fiscal);
  }
  // 8.6 補正予算
  function supplementary(S, amount, cat, reason) {
    const g = S.government;
    const bill = { id: "b" + (++S.seq.bill), kind: "supplementary", name: `補正予算（${reason}）`, sponsor: g.pm, cosponsors: [], changes: [], amount, cat, draft: { [cat]: 0 }, vector: Data.budgetCategories[cat].v, weights: Data.budgetCategories[cat].w, salience: .6, locked: {}, playerVote: null };
    Sim.bills.start(S, bill, "lower"); bill.voteAt = S.t + 1;
  }
  function enactSupplementary(S, bill) {
    S.fiscal.debt += bill.amount;
    if (bill.cat === "public") Sim.indicators.addFx(S, "growth", .15 * bill.amount / 5, 1, 12, 24);
  }
  function healthForecast(S, annual) { const f = JSON.parse(JSON.stringify(S.fiscal)); f.debt -= annual * 5; f.spend.debtService = f.debt / 60 + f.debt * f.avgRate / 100; f.gdp *= 1.05; return health(f); }
  Sim.budget = { health, healthForecast, ratios, taxes, spendTotal, applyLeverChange, monthly, aiDraft, submitBudget, enactBudget, supplementary, enactSupplementary };
})();
