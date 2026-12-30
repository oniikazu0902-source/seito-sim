"use strict";
// 仕様 3章 月末の処理、5章 自党の支持率
(() => {
  const { clamp, sum, ym, tOf } = Sim.util;
  const P = S => S.player, me = S => S.parties.player;

  // 月を締められない理由（なければ null）
  function blocker(S) {
    if (S.talks) return "連立交渉が終わっていない";
    if (S.cabinetDraft) return "組閣が終わっていない";
    if (S.offers.some(o => o.type === "windStance" && o.decided)) return "解散への賛否が未定";
    const mine = Sim.state.mpCount(me(S));
    const pending = S.bills.filter(b => b.stage !== "waiting" && b.voteAt <= S.t + 1 && (b.playerVote === null || b.playerVote === undefined));
    if (pending.length && (mine > 0 || pending.some(b => b.stage === "committee"))) return "未定の採決がある";
    if (Sim.schedule.nextUnified(S) - S.t === 1 && !P(S).localPlan) return "統一地方選の擁立数が未定";
    return null;
  }
  const pendingVotes = S => S.bills.filter(b => b.stage !== "waiting" && b.stage !== "draft" && (b.playerVote === null || b.playerVote === undefined));

  // 4.6、10.3 年代ごとの届き方
  function segmentFit(S) {
    const st = P(S).style, axes = me(S).axes;
    const tot = sum(S.segments.map(g => g.w * g.turnout));
    return sum(S.segments.map(g => {
      const fit = Math.max(0, 1 - Sim.util.vecDist(axes, g.v) / 130) + (P(S).segBonus[g.name] || 0) / 100 + Sim.supporters.segmentBonus(S, g.name);
      return g.w * g.turnout * fit * (1 + .25 * (st - 50) / 50 * g.sns);
    })) / tot;
  }
  // 5章 支持率の均衡。組織（支部・地方組織・基盤）が結党時より育った分も均衡を押し上げる。
  // 発信で一時的に上げた支持率だけでは均衡は上がらないため、組織を育てないと元に戻る。
  function equilibrium(S) {
    const base = Sim.state.rules(S).supportBase;
    const held = Sim.supporters.held(S);
    const avgBase = held.length ? sum(held.map(b => b.value)) / held.length : 0;
    const org = Math.min(3,
      Math.max(0, P(S).branches - 3) * .03 +
      Math.max(0, (me(S).local.localPower || 0) - 10) * .02 +
      Math.max(0, avgBase - 40) * .01);
    const parts = {
      base,
      fit: (segmentFit(S) - .45) * 18,
      trust: (P(S).trust - 50) * .03,
      attention: (P(S).attention - 20) * Data.TUNING.ATTENTION_EQ_K, // 5章 注目は速く冷める話題。均衡への効きは信頼の半分で、選挙の月の比例に効く
      org,
    };
    const eq = clamp(parts.base + parts.fit + parts.trust + parts.attention + parts.org, .5, 18);
    // 毎月の自然な動き（乱数と議席0の自然減を除く）。下向きは上向きより緩やかにする
    const gap = eq - me(S).support;
    const drift = gap * (gap >= 0 ? Data.TUNING.PLAYER_SUPPORT_REVERSION : Data.TUNING.PLAYER_SUPPORT_REVERSION_DOWN);
    return { eq, parts, drift };
  }
  function playerSupport(S) {
    const { eq, drift } = equilibrium(S);
    const p = me(S), before = p.support;
    p.support += drift + Sim.rng.range(S, -.04, .04);
    if (Sim.state.mpCount(p) === 0) p.support -= Sim.state.rules(S).zeroSeatDecay;
    p.support = clamp(p.support, .2, 60);
    const d = p.support - before;
    if (d > 0) { // 他党から、路線の近さで重み付けして引く
      const ids = Sim.state.rivals(S), w = ids.map(id => Math.max(.25, 1 - Sim.util.vecDist(p.axes, S.parties[id].axes) / 2.2 / 120)), tw = sum(w);
      ids.forEach((id, i) => { S.parties[id].support = Math.max(.1, S.parties[id].support - d * w[i] / tw); });
    }
  }
  // 3章 月末の処理。順番を変えるときや手順を足すときは、この表を直す
  const STEPS = [
    { id: "start", spec: "3章", run: S => { S.log = []; S.events = []; S.logAfterElection = null; S.t++; Sim.cache.touch(S); } },
    { id: "style", spec: "4.6, 10.2, 10.3", run: S => {
      if (P(S).styleLog.length) { P(S).style = clamp(.9 * P(S).style + .1 * sum(P(S).styleLog) / P(S).styleLog.length, 0, 100); P(S).styleLog = []; }
      const pr = Sim.people.officer(S, "pr");
      // 5章 注目は高いほど速く冷める。信頼は50へ少しずつ戻る（上げ続ければ保てるが、張り付きはしない）
      const decay = Data.TUNING.ATTENTION_DECAY_BASE + P(S).attention * Data.TUNING.ATTENTION_DECAY_RATE;
      P(S).attention = clamp(P(S).attention - decay * (1 - (P(S).style - 50) / 250) * (pr ? 1 - pr.popularity / 400 : 1) * Sim.state.orgK(S, "OPEN_ATTENTION_DECAY"), 0, 100);
      P(S).trust = clamp(P(S).trust + (50 - P(S).trust) * Data.TUNING.TRUST_REVERSION, 0, 100);
      for (const k of Object.keys(P(S).segBonus)) P(S).segBonus[k] *= .9;
      Sim.supporters.monthly(S); // 4.8 基盤との関係は路線との近さへ寄る
      if (P(S).trustDrag) { P(S).trust -= P(S).trustDrag.amount; if (--P(S).trustDrag.months <= 0) P(S).trustDrag = null; }
      if (Sim.review.drift(S) > 20) P(S).trust = clamp(P(S).trust - .5, 0, 100);
    } },
    // 5章 党員は入る分と離れる分の差で動く。入る分は受け入れ上限への空きで細り、
    // 離れる分は人数に比例する（信頼が低いほど多い）。支持率が下がれば上限も下がり、人数も減っていく
    { id: "members", spec: "5章, 22.3", run: S => {
      // 22.8 知事のいる県では、県政とつながる人の集まりから入党が増える
      const inflow = (me(S).support * Sim.rng.range(S, 30, 100) * (1 + me(S).local.localPower / 200)
        + Sim.local.governorEffects(S).members) * Sim.state.orgK(S, "OPEN_GROWTH") * Sim.state.memberRoom(S);
      const churnRate = (Data.TUNING.MEMBER_CHURN + Math.max(0, 50 - P(S).trust) * Data.TUNING.MEMBER_CHURN_LOW_TRUST) * Sim.state.orgK(S, "OPEN_GROWTH");
      P(S).members = Math.max(0, Math.round(P(S).members + inflow - P(S).members * churnRate));
    } },
    { id: "partyFinance", spec: "29章", run: S => Sim.partyFinance.monthly(S) },
    { id: "stronghold", spec: "22.7", run: S => Sim.stronghold.monthly(S) },
    { id: "playerSupport", spec: "5章", run: S => playerSupport(S) },
    { id: "bills", spec: "7.6, 9章", run: S => Sim.bills.advance(S) },
    { id: "indicators", spec: "15章", run: S => Sim.indicators.monthly(S) },
    { id: "budget", spec: "8章", run: S => Sim.budget.monthly(S) },
    { id: "mood", spec: "15.3", run: S => Sim.indicators.applyMood(S) },
    { id: "coalition", spec: "14.4, 14.5", run: S => Sim.cabinet.monthlyCoalition(S) },
    { id: "events", spec: "17章", run: S => Sim.events.monthly(S) },
    { id: "realign", spec: "4.7, 27章", run: S => Sim.realign.monthly(S) },
    { id: "dissolution", spec: "13章", run: S => Sim.cabinet.monthlyDissolution(S) },
    { id: "elections", spec: "12章, 19章, 22.4", run: S => runElections(S) },
    { id: "local", spec: "22章", run: S => Sim.local.monthly(S) },
    { id: "population", spec: "21.1", run: S => Sim.constitution.populationMonthly(S) },
    { id: "courts", spec: "21章", run: S => Sim.constitution.courts(S) },
    { id: "referendum", spec: "20.2", run: S => Sim.constitution.referendum(S) },
    { id: "talks", spec: "14.1", run: S => { if (S.lastResults.some(r => r && r.kind === "lower")) { Sim.cabinet.openTalks(S, "election"); S.schedule.snap = false; } } },
    { id: "rivalBills", spec: "7.6", run: S => Sim.bills.rivalBills(S) },
    { id: "offers", spec: "11.5, 11.7", run: S => Sim.deals.monthly(S) },
    { id: "people", spec: "26.3, 26.6", run: S => Sim.people.monthly(S) },
    { id: "ap", spec: "3章, 28.6", run: S => {
      const n = ym(S.t + 1);
      const next = S.schedule.pendingElection ? "lower" : S.t + 1 >= S.schedule.lowerElection ? "lower" : (n.m === 7 && n.y >= 2028 && (n.y - 2028) % 3 === 0) ? "upper" : null;
      S.schedule.campaignFor = next;
      S.ap = S.government.pm === "player" || Sim.schedule.nextUnified(S) - S.t <= 2 ? 3 : 2; // 統一地方選の前（2か月前と前月）は行動3回
    } },
    { id: "review", spec: "16章", run: S => { if (ym(S.t).m === 12) Sim.review.yearly(S); } },
    { id: "history", spec: "23章", run: S => {
      P(S).history.push(me(S).support); if (P(S).history.length > 240) P(S).history.shift();
      S.history.push({ t: S.t, support: me(S).support, lower: me(S).lower, upper: me(S).upperA + me(S).upperB, funds: P(S).funds, approval: S.government.approval, ind: { ...S.indicators }, health: S.fiscal.health });
      if (S.history.length > 240) S.history.shift();
      Sim.actions.clampPlayer(S);
      me(S).local.localPower = Sim.local.powerOf(S, me(S));
    } },
  ];
  function runElections(S) {
    const { m, y } = ym(S.t), kinds = [];
    // 13.2 解散した翌月の月末に投票する。月末の処理の中で解散したとき（他党の首相）は、まだ投票しない。
    // ただし任期満了の月（12.1、直前の衆院選から48か月後）は、その月の月末に投票し、解散で翌月へ延ばさない
    const dissolvedNow = S.schedule.pendingElection && S.schedule.dissolvedAt >= S.t;
    if (S.t >= S.schedule.lowerElection) { kinds.push("lower"); S.schedule.pendingElection = null; }
    else if (S.schedule.pendingElection && !dissolvedNow) { kinds.push(S.schedule.pendingElection); S.schedule.pendingElection = null; }
    else if (dissolvedNow) { /* 来月の月末に投票する */ }
    if (m === 7 && y >= 2028 && (y - 2028) % 3 === 0) kinds.push("upper");
    if (Sim.local.isUnified(S)) kinds.push("local");
    Sim.elections.resignationsMonthly(S); // 辞職は月ごとに起き、次の4月・10月に補欠選挙になる
    if (S.schedule.nextBye === S.t && Sim.elections.byeVacancies(S).some(v => (v.byeAt ?? S.t) <= S.t)) kinds.push("bye"); // 期日の来た空席すべてで補欠選挙
    S.lastResults = kinds.map(k => k === "lower" ? Sim.elections.lowerElection(S) : k === "upper" ? Sim.elections.upperElection(S) : k === "bye" ? Sim.elections.byeElection(S) : (Sim.local.unifiedElection(S), S.electionLog[S.electionLog.length - 1]));
  }
  // interactive のとき、国政選挙の投票の手前で止めて選挙ターン（28.9）を開く。止めたら false を返す。
  // interactive でない（自動で進める道具）ときは止めずに最後まで進める
  function end(S, opts = {}) { return run(S, 0, opts); }
  function run(S, from, opts) {
    for (let i = from; i < STEPS.length; i++) {
      const step = STEPS[i];
      if (opts.interactive && step.id === "elections" && !S.electionTurn) {
        const kinds = Sim.electionTurn.due(S);
        if (kinds.length) { Sim.electionTurn.open(S, i, kinds); return false; }
      }
      step.run(S);
      // 選挙の実施が終わった位置。選挙ターンのあとの報告は、ここより後の出来事だけを出す（28.9）
      if (step.id === "elections") S.logAfterElection = S.log.length;
    }
    S.electionTurn = null;
    return true;
  }
  // 選挙ターンを終えたあと、止めたところから月末の処理を続ける
  function resume(S) { const et = S.electionTurn; if (!et || !et.done) return false; return run(S, et.stepIdx, {}); }
  // 解散した月も、翌月の選挙の前に選挙戦の行動ができる
  function refreshCampaign(S) { if (S.schedule.pendingElection === "lower" && S.schedule.campaignFor !== "lower") { S.schedule.campaignFor = "lower"; } }
  Sim.month = { STEPS, end, resume, blocker, pendingVotes, segmentFit, equilibrium, playerSupport, refreshCampaign };
})();
