"use strict";
// 仕様 15章 国の指標
(() => {
  const { clamp, sum } = Sim.util;
  const RANGE = { tfr: [.5, 2.5], growth: [-6, 6], realWage: [-5, 5], inflation: [-2, 10], unemployment: [1, 10], longRate: [-.5, 10], turnout: [30, 85] };
  function turnoutRate(S) { const s = S.segments; return sum(s.map(x => x.w * x.turnout)) / sum(s.map(x => x.w)); }
  // 効果を予約する。amount は指標の変化の合計。lag 月後から12か月かけて現れ、fade 月後に消える
  function addFx(S, ind, amount, lag, spread = 12, fade = null) {
    S.indicatorFx.push({ ind, amount, start: S.t + lag, spread, fade: fade !== null ? S.t + lag + fade : null });
  }
  // 15.2 水準の変更の効果（時間差、逓減、閣僚の能力）
  function scheduleFx(S, lever, steps) {
    if (!steps) return;
    const d = Data.levers[lever]; S.fxCount = S.fxCount || {};
    const key = lever + (steps > 0 ? "+" : "-"), n = (S.fxCount[key] || 0);
    S.fxCount[key] = n + Math.abs(steps);
    const k = Math.pow(.7, n) * Math.min(Math.abs(steps), 1 + (Math.abs(steps) - 1) * .7) * Math.sign(steps);
    let mult = 1;
    const m = S.government?.pm === "player" ? Sim.cabinet.ministerFor(S, lever) : null;
    if (m) { const post = Object.keys(Sim.cabinet.POSTS).find(p => Sim.cabinet.POSTS[p].levers.includes(lever)); const pol = m.policy + (m.specialty === Sim.cabinet.POSTS[post].spec ? 2 : 0); mult = .9 + Math.min(10, pol) * .02; }
    for (const fx of d.fx) addFx(S, fx.ind, fx.amount * k * mult, fx.lag, 12, fx.fade ?? null);
  }
  function monthly(S) {
    const ind = S.indicators;
    for (const [k, v] of Object.entries(Data.indicatorTrend)) if (v) ind[k] += v / 12;
    ind.inflation += (2 - ind.inflation) / 60;
    for (const k of ["growth", "realWage", "inflation", "unemployment"]) ind[k] += Sim.rng.range(S, -.1, .1) / 12 * 3;
    ind.growth += (1.0 - ind.growth) / 48; // 潜在成長率へ戻る
    ind.realWage += (ind.growth * .5 - (ind.inflation - 2) * .3 - ind.realWage) / 24;
    for (const fx of S.indicatorFx) {
      if (S.t >= fx.start && S.t < fx.start + fx.spread) ind[fx.ind] += fx.amount / fx.spread;
      if (fx.fade !== null && S.t >= fx.fade && S.t < fx.fade + fx.spread) ind[fx.ind] -= fx.amount / fx.spread;
    }
    S.indicatorFx = S.indicatorFx.filter(fx => S.t < (fx.fade !== null ? fx.fade + fx.spread : fx.start + fx.spread));
    const f = S.fiscal;
    ind.longRate = .5 + ind.inflation * .4 + Math.max(0, f.debt / f.gdp * 100 - 180) * .005 + (50 - f.confidence) * .02;
    for (const [k, [a, b]] of Object.entries(RANGE)) ind[k] = clamp(ind[k], a, b);
    ind.turnout = turnoutRate(S) * 100 * .9;
  }
  // 15.3
  function mood(S) {
    const i = S.indicators;
    return .04 * (i.growth - 1.0) + .06 * i.realWage - .05 * Math.max(0, i.inflation - 2.0) - .03 * (i.unemployment - 2.5) - .03 * Math.max(0, i.longRate - 2.5);
  }
  function applyMood(S) {
    const m = mood(S), g = S.government;
    for (const id of g.coalition) S.parties[id].support = Math.max(.2, S.parties[id].support + m);
    const opp = Sim.cabinet.oppositionFirst(S); if (opp) S.parties[opp].support = Math.max(.2, S.parties[opp].support - m / 2);
  }
  Sim.indicators = { turnoutRate, addFx, scheduleFx, monthly, mood, applyMood };
})();
