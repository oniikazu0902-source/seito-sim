"use strict";
// 仕様 3章 月末の処理、5章 自党の支持率
(() => {
  const { clamp, sum, ym, tOf } = Sim.util;
  const P = S => S.player, me = S => S.parties.player;

  // 月を締められない理由（なければ null）
  function blocker(S) {
    if (S.talks) return "連立交渉が終わっていない";
    if (S.cabinetDraft) return "組閣が終わっていない";
    const mine = Sim.state.mpCount(me(S));
    const pending = S.bills.filter(b => b.stage !== "waiting" && b.voteAt <= S.t + 1 && (b.playerVote === null || b.playerVote === undefined));
    if (pending.length && (mine > 0 || pending.some(b => b.stage === "committee"))) return "未定の採決がある";
    return null;
  }
  const pendingVotes = S => S.bills.filter(b => b.stage !== "waiting" && b.stage !== "draft" && (b.playerVote === null || b.playerVote === undefined));

  // 4.6、10.3 年代ごとの届き方
  function segmentFit(S) {
    const st = P(S).style, axes = me(S).axes;
    const tot = sum(S.segments.map(g => g.w * g.turnout));
    return sum(S.segments.map(g => {
      let fit = Math.max(0, 1 - Sim.util.vecDist(axes, g.v) / 130) + (P(S).segBonus[g.name] || 0) / 100;
      if (g.name.startsWith("18") || g.name.startsWith("30")) fit = Math.max(fit, (P(S).youth - 50) / 1000 + fit);
      return g.w * g.turnout * fit * (1 + .25 * (st - 50) / 50 * g.sns);
    })) / tot;
  }
  function playerSupport(S) {
    const T = Data.TUNING, base = S.difficulty === "hard" ? T.PLAYER_SUPPORT_BASE_HARD : T.PLAYER_SUPPORT_BASE_EASY;
    const eq = clamp(base + (segmentFit(S) - .45) * 18 + (P(S).trust - 50) * .03 + (P(S).attention - 20) * .02, .5, 18);
    const p = me(S), before = p.support;
    p.support += (eq - p.support) * T.PLAYER_SUPPORT_REVERSION + Sim.rng.range(S, -.04, .04);
    if (S.difficulty === "hard" && Sim.state.mpCount(p) === 0) p.support -= .02;
    p.support = clamp(p.support, .2, 60);
    const d = p.support - before;
    if (d > 0) { // 他党から、路線の近さで重み付けして引く
      const ids = Sim.state.rivals(S), w = ids.map(id => Math.max(.25, 1 - Sim.util.vecDist(p.axes, S.parties[id].axes) / 2.2 / 120)), tw = sum(w);
      ids.forEach((id, i) => { S.parties[id].support = Math.max(.1, S.parties[id].support - d * w[i] / tw); });
    }
  }
  function end(S) {
    S.log = []; S.events = [];
    S.t++;
    const m = ym(S.t).m, y = ym(S.t).y;
    // 活動の傾向（4.6）
    if (P(S).styleLog.length) { P(S).style = clamp(.9 * P(S).style + .1 * sum(P(S).styleLog) / P(S).styleLog.length, 0, 100); P(S).styleLog = []; }
    P(S).attention = clamp(P(S).attention - 3 * (1 - (P(S).style - 50) / 250) * (Sim.people.officer(S, "pr") ? 1 - Sim.people.officer(S, "pr").popularity / 400 : 1), 0, 100);
    for (const k of Object.keys(P(S).segBonus)) P(S).segBonus[k] *= .9;
    if (P(S).trustDrag) { P(S).trust -= P(S).trustDrag.amount; if (--P(S).trustDrag.months <= 0) P(S).trustDrag = null; }
    if (Sim.review.drift(S) > 20) P(S).trust = clamp(P(S).trust - .5, 0, 100); // 10.2
    // 党員と財政
    P(S).members += Math.round(me(S).support * Sim.rng.range(S, 20, 70) * (1 + me(S).local.localPower / 200));
    Sim.partyFinance.monthly(S);
    playerSupport(S);
    // 1. 審議中の法案の採決
    Sim.bills.advance(S);
    // 2. 予算、財政、指標
    Sim.indicators.monthly(S);
    Sim.budget.monthly(S);
    Sim.indicators.applyMood(S);
    // 3〜5. 連立、事件、再編
    Sim.cabinet.monthlyCoalition(S);
    Sim.events.monthly(S);
    Sim.realign.monthly(S);
    // 8. 解散風と不信任案
    Sim.cabinet.monthlyDissolution(S);
    // 9. 選挙
    const kinds = [];
    if (S.schedule.pendingElection) { kinds.push(S.schedule.pendingElection); S.schedule.pendingElection = null; }
    else if (S.t >= S.schedule.lowerElection) kinds.push("lower");
    if (m === 7 && y >= 2028 && (y - 2028) % 3 === 0) kinds.push("upper");
    if (Sim.local.isUnified(S)) kinds.push("local");
    if (S.t === tOf(2027, 3) || ([4, 10].includes(m) && S.t > tOf(2027, 3) && Sim.rng.chance(S, .3))) kinds.push("bye");
    const results = [];
    for (const k of kinds) {
      if (k === "lower") results.push(Sim.elections.lowerElection(S));
      else if (k === "upper") results.push(Sim.elections.upperElection(S));
      else if (k === "local") { Sim.local.unifiedElection(S); results.push(S.electionLog[S.electionLog.length - 1]); }
      else if (k === "bye") results.push(Sim.elections.byeElection(S));
    }
    S.lastResults = results;
    Sim.local.monthly(S);
    Sim.constitution.courts(S);
    Sim.constitution.referendum(S);
    if (kinds.includes("lower")) { Sim.cabinet.openTalks(S, "election"); S.schedule.snap = false; }
    // 10. 他党の法案と申し入れ
    Sim.bills.rivalBills(S);
    Sim.deals.monthly(S);
    // 11. 人事
    Sim.people.monthly(S);
    // 行動枠：首相は3、国政選挙の前の月は3（28.6）
    const next = S.schedule.pendingElection ? "lower" : S.t + 1 >= S.schedule.lowerElection ? "lower" : (ym(S.t + 1).m === 7 && (ym(S.t + 1).y - 2028) % 3 === 0 && ym(S.t + 1).y >= 2028) ? "upper" : null;
    S.schedule.campaignFor = next;
    S.ap = S.government.pm === "player" || next ? 3 : 2;
    // 12. 年次決算
    if (m === 12) Sim.review.yearly(S);
    P(S).history.push(me(S).support); if (P(S).history.length > 240) P(S).history.shift();
    S.history.push({ t: S.t, support: me(S).support, lower: me(S).lower, upper: me(S).upperA + me(S).upperB, funds: P(S).funds, approval: S.government.approval, ind: { ...S.indicators }, health: S.fiscal.health });
    if (S.history.length > 240) S.history.shift();
    Sim.actions.clampPlayer(S);
    S.parties.player.local.localPower = Sim.local.powerOf(S, S.parties.player);
  }
  // 解散した月も、翌月の選挙の前に選挙戦の行動ができる
  function refreshCampaign(S) { if (S.schedule.pendingElection === "lower" && S.schedule.campaignFor !== "lower") { S.schedule.campaignFor = "lower"; } }
  Sim.month = { end, blocker, pendingVotes, segmentFit, playerSupport, refreshCampaign };
})();
