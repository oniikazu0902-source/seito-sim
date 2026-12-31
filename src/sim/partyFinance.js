"use strict";
// 仕様 29章 党の財政（万円）
(() => {
  const { clamp, sum, ym } = Sim.util;
  const T = () => Data.TUNING;
  const P = S => S.player;
  const mps = S => Sim.state.mpCount(S.parties.player);
  // 4.7 政党要件
  function meetsRequirement(S, p) { const n = Sim.state.mpCount(p); return n >= 5 || (n >= 1 && (p.lastPrShare || 0) >= 2); }
  function log(S, key, amount, kind) { const b = P(S)[kind]; b[key] = (b[key] || 0) + amount; }
  function earn(S, amount, key) { P(S).funds += amount; log(S, key, amount, "income"); }
  function spend(S, amount, key) { P(S).funds -= amount; log(S, key, amount, "expense"); if (P(S).funds < 0) borrow(S); }
  // 29.6 政党交付金を初めて受け取るまでは、借入の猶予（上限を広げ、利息・自動の返済・信頼の低下をなくす）
  const grace = S => !P(S).subsidyStarted;
  const limit = S => Math.max(grace(S) ? T().LOAN_GRACE_LIMIT : T().LOAN_MIN_LIMIT, sum(P(S).financeLog.slice(-12).map(x => x.income)) / 2);
  function borrow(S) {
    const need = -P(S).funds; if (need <= 0) return;
    const room = limit(S) - P(S).loan;
    const take = Math.min(need, Math.max(0, room));
    P(S).loan += take; P(S).funds += take;
  }
  const canPay = (S, amount) => P(S).funds + Math.max(0, limit(S) - P(S).loan) >= amount;
  function repay(S, amount) { const a = Math.min(amount ?? P(S).loan, P(S).loan, Math.max(0, P(S).funds)); P(S).loan -= a; P(S).funds -= a; return a; }
  // 29.2 政党交付金（年額）。分母は議員数割・得票数割とも、政党要件を満たす党だけの合計にし、
  // 無所属・その他と要件を満たさない党の分を配り残さない（配分合計は総額と一致する）
  function subsidyYear(S, id = "player") {
    const eligible = Sim.state.alive(S).filter(x => !S.parties[x].independent && meetsRequirement(S, S.parties[x]));
    if (!eligible.includes(id)) return 0;
    const total = T().SUBSIDY_TOTAL, allMp = sum(eligible.map(x => Sim.state.mpCount(S.parties[x])));
    const shareSeats = Sim.state.mpCount(S.parties[id]) / allMp;
    const lowerRec = [...S.electionLog].reverse().find(e => e.kind === "lower"), upperRec = [...S.electionLog].reverse().find(e => e.kind === "upper");
    const share = rec => {
      const votes = x => { const r = rec?.parties[x]; return r ? (r.votesPr || 0) + (r.votesSmd || 0) : 0; };
      const tv = rec ? sum(eligible.map(votes)) : 0;
      if (tv > 0) return votes(id) / tv;
      // 選挙記録がない（または要件を満たす党の得票が記録にない）ときは、直近の比例得票率か支持率を
      // 要件を満たす党の中で割合に直して代用する。それもなければ議員数の割合で分ける
      const fallback = x => S.parties[x].lastPrShare || S.parties[x].support || 0, tf = sum(eligible.map(fallback));
      return tf > 0 ? fallback(id) / tf : shareSeats;
    };
    return total / 2 * shareSeats + total / 2 * (share(lowerRec) + share(upperRec)) / 2;
  }
  // 29.4 支部の段階：支部あたりの党員数で決まる。支部を増やすと1支部あたりの党員は減り、段階が下がることもある
  function branchTier(S, extraBranches = 0) {
    const p = P(S), per = p.members / Math.max(1, p.branches + extraBranches);
    const tier = T().BRANCH_TIERS.find(x => per <= x.upTo);
    return { ...tier, per: Math.round(per) };
  }
  // 29.4 毎月の支出の見込み
  function monthlyCost(S) {
    const p = P(S), t = T();
    return {
      hq: t.HQ_BASE + mps(S) * t.HQ_PER_MP + (S.parties.player.voteForecast ?? S.parties.player.support) * t.HQ_PER_SUPPORT * (meetsRequirement(S, S.parties.player) ? 1 : t.HQ_SUPPORT_NO_SUBSIDY),
      branches: p.branches * branchTier(S).cost * Sim.state.orgK(S, "OPEN_BRANCH_COST"),
      candidates: p.candidateList.length * t.CANDIDATE_UPKEEP,
      thinkTank: p.thinkTank ? 300 : 0,
      focus: Sim.stronghold.focusCost(S), // 22.7 重点地域の活動費
      interest: grace(S) ? 0 : p.loan * .01,
    };
  }
  function monthlyIncome(S) {
    const p = P(S), me = S.parties.player, m = ym(S.t).m;
    const out = {
      dues: Sim.state.isOpen(S) ? 0 : p.members * .4 / 12,
      donations: (T().DONATION_BASE + (me.voteForecast ?? me.support) * T().DONATION_PER_SUPPORT) * p.trust / 50 * Sim.state.orgK(S, "OPEN_DONATION"),
      governor: Sim.local.governorEffects(S).donations, // 22.8 知事のいる県の後援会・団体からの寄付
      corporate: 0,
      subsidy: [4, 7, 10, 12].includes(m) ? subsidyYear(S) / 4 : 0,
    };
    if (p.acceptCorporate && S.levers.donation.value < 2) out.corporate = mps(S) * 50 * (100 - me.axes[4]) / 100 * (S.levers.donation.value === 1 ? .5 : 1);
    return out;
  }
  function monthly(S) {
    const p = P(S); p.income = p.income || {}; p.expense = p.expense || {}; // 月中の収入・支出を消さない
    for (const [k, v] of Object.entries(monthlyIncome(S))) if (v) earn(S, Math.round(v), k);
    if (p.income.subsidy > 0) p.subsidyStarted = true;
    for (const [k, v] of Object.entries(monthlyCost(S))) if (v) spend(S, Math.round(v), k);
    if (p.acceptCorporate && S.levers.donation.value < 2) p.trust = clamp(p.trust - .3, 0, 100);
    if (!grace(S) && p.loan > 0 && p.funds > 0) repay(S, Math.min(p.loan, p.funds / 2));
    if (!grace(S) && p.loan > 0) p.trust = clamp(p.trust - .2, 0, 100);
    if (p.funds < 0) Sim.deals.offer(S, { type: "debt", from: "player", dueAt: S.t });
    const inc = sum(Object.values(p.income)), exp = sum(Object.values(p.expense));
    p.financeLog.push({ t: S.t, income: inc, expense: exp, detailIn: { ...p.income }, detailOut: { ...p.expense } });
    if (p.financeLog.length > 120) p.financeLog.shift();
    p.income = {}; p.expense = {};
  }
  // 29.6 資金が足りないとき：accept=支部を減らす、false=候補者を減らす
  function respondShortfall(S, o, accept) {
    const p = P(S);
    let offset = 0;
    if (accept && p.branches > 1) { Sim.stronghold.removeBranch(S); offset = 2000; }
    else if (p.candidateList.length) { p.candidateList.pop(); offset = 1000; }
    if (p.funds < 0) { p.funds += offset; if (p.funds < 0) { p.loan = (p.loan || 0) - p.funds; p.funds = 0; p.trust = clamp(p.trust - 3, 0, 100); } }
    return true;
  }
  // 年間の収支報告（16.1、29.7）
  function yearReport(S) {
    const y = ym(S.t).y, rows = P(S).financeLog.filter(x => ym(x.t).y === y);
    const sumKeys = key => { const o = {}; for (const r of rows) for (const [k, v] of Object.entries(r[key])) o[k] = (o[k] || 0) + v; return o; };
    const income = sumKeys("detailIn"), expense = sumKeys("detailOut");
    const tin = sum(Object.values(income));
    return { year: y, income, expense, corporateShare: tin ? (income.corporate || 0) / tin : 0, funds: P(S).funds, loan: P(S).loan };
  }
  Sim.partyFinance = { grace, branchTier, meetsRequirement, earn, spend, canPay, borrow, repay, subsidyYear, monthlyCost, monthlyIncome, monthly, respondShortfall, yearReport, limit };
})();
