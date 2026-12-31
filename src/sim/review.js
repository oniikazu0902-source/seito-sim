"use strict";
// 仕様 16章 決算と評価、4.2 ぶれ
(() => {
  const { clamp, sum, vecDist, ym } = Sim.util;
  const drift = S => vecDist(S.parties.player.axes, S.player.manifesto) / Math.sqrt(5);
  function snapshot(S) {
    return { t: S.t, lower: S.parties.player.lower, upper: S.parties.player.upperA + S.parties.player.upperB, support: S.parties.player.support, members: S.player.members, funds: S.player.funds,
      ind: { ...S.indicators }, health: S.fiscal.health, levers: Object.fromEntries(Object.entries(S.levers).map(([k, v]) => [k, v.value])), passed: S.stats.passedBills };
  }
  // 公約の達成：看板政策が目標にどれだけ近づいたか（0〜1）
  function flagshipProgress(S) {
    const fl = S.parties.player.flagship; if (!fl.length) return 0;
    return sum(fl.map(f => { const s = S.stats.flagshipStart["player:" + f.lever] ?? S.levers[f.lever].value, cur = S.levers[f.lever].value; const tot = Math.abs(f.target - s); return tot ? clamp(1 - Math.abs(f.target - cur) / tot, 0, 1) : 1; })) / fl.length;
  }
  function yearly(S) {
    const prev = S.lastReview || S.firstSnapshot, now = snapshot(S), first = S.firstSnapshot;
    const r = { year: ym(S.t).y, now, prev, first, finance: Sim.partyFinance.yearReport(S), bills: S.billHistory.filter(b => b.passed && b.t > prev.t && (b.sponsor === "player" || (b.cosponsors || []).includes("player"))).map(b => b.name), flagship: flagshipProgress(S), drift: drift(S) };
    if (r.year === 2037) r.final = finalScore(S);
    S.review = r; S.lastReview = now;
    S.log.push({ type: "review", year: r.year, final: !!r.final });
    return r;
  }
  // 16.2 総決算
  function finalScore(S) {
    const first = S.firstSnapshot, i = S.indicators, f = first.ind;
    const gov = clamp(S.stats.pmMonths / 48 * 30 + Math.max(0, S.stats.coalitionMonths - S.stats.pmMonths) / 120 * 15, 0, 30); // 首相在任月を二重に数えない
    const party = clamp(S.stats.maxLower / 60 * 12, 0, 12) + clamp((S.parties.player.voteForecast ?? S.parties.player.support) / 15 * 8, 0, 8);
    const ruleShare = S.stats.coalitionMonths / Math.max(1, S.t);
    const k = 1 + ruleShare; // 与党だった期間の変化は2倍に数える（近似）
    const d = (i.tfr - f.tfr) * 30 + (i.realWage - f.realWage) * 4 + (i.growth - f.growth) * 4 - Math.max(0, i.inflation - 2) * 3 + (i.turnout - f.turnout) * .5 + (S.fiscal.health - first.health) * .3;
    const country = clamp(15 + d * k, 0, 30);
    const manifesto = clamp(flagshipProgress(S) * 15 + clamp(5 - drift(S) / 5, 0, 5), 0, 20);
    const total = Math.round(gov + party + country + manifesto);
    const title = total >= 80 ? "戦後政治を変えた党" : S.stats.pmMonths > 0 ? "政権を担った党" : S.stats.coalitionMonths > 24 ? "連立の要" : S.stats.maxLower >= 30 ? "第三極の旗手" : S.parties.player.lower > 0 ? "一議席の良心" : "志のある挑戦者";
    return { total, gov: Math.round(gov), party: Math.round(party), country: Math.round(country), manifesto: Math.round(manifesto), title };
  }
  Sim.review = { drift, snapshot, flagshipProgress, yearly, finalScore };
})();
