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
  // 29.2 政党交付金（年額）
  function subsidyYear(S) {
    const me = S.parties.player; if (!meetsRequirement(S, me)) return 0;
    const total = T().SUBSIDY_TOTAL, allMp = sum(Sim.state.alive(S).map(id => Sim.state.mpCount(S.parties[id]))) || 713;
    const shareSeats = mps(S) / allMp;
    const lowerRec = [...S.electionLog].reverse().find(e => e.kind === "lower"), upperRec = [...S.electionLog].reverse().find(e => e.kind === "upper");
    const share = rec => { if (!rec) return (me.lastPrShare || me.support) / 100; const tv = sum(Object.values(rec.parties).map(x => x.votesPr + x.votesSmd)) || 1; const r = rec.parties.player; return r ? (r.votesPr + r.votesSmd) / tv : 0; };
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
      hq: t.HQ_BASE + mps(S) * t.HQ_PER_MP + S.parties.player.support * t.HQ_PER_SUPPORT * (meetsRequirement(S, S.parties.player) ? 1 : t.HQ_SUPPORT_NO_SUBSIDY),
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
      donations: (T().DONATION_BASE + me.support * T().DONATION_PER_SUPPORT) * p.trust / 50 * Sim.state.orgK(S, "OPEN_DONATION"),
      corporate: 0,
      subsidy: [4, 7, 10, 12].includes(m) ? subsidyYear(S) / 4 : 0,
    };
    if (p.acceptCorporate && S.levers.donation.value < 2) out.corporate = mps(S) * 50 * (100 - me.axes[4]) / 100 * (S.levers.donation.value === 1 ? .5 : 1);
    return out;
  }
  function monthly(S) {
    const p = P(S); p.income = {}; p.expense = {};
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
  }
  // 29.6 資金が足りないとき：accept=支部を減らす、false=候補者を減らす
  function respondShortfall(S, o, accept) {
    const p = P(S);
    if (accept && p.branches > 1) Sim.stronghold.removeBranch(S);
    else if (p.candidateList.length) p.candidateList.pop();
    if (p.funds < 0) { p.funds = 0; }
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
