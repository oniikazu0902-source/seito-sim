"use strict";
// 仕様 10章 賛否が自党に与える影響、10.5 提出したときの評価
(() => {
  const { clamp } = Sim.util;
  // 10.5 提出したときの評価。年代ごとの評価を投票率で重み付けし、
  // 法案の内容への評価を最近の評価の蓄積に入れ、浮動層の選択に表す。連名では取り分を分け合う（提出党1、連名した党は BILL_COSPONSOR_CREDIT、
  // 全体を参加した党の数の平方根で割る）ので、単独提出がいちばん大きく動く。
  // 予算・補正予算は対象にしない。同じ党には同じ法案で1回だけ効く。
  function applySubmission(S, bill, ids) {
    if (["budget", "supplementary"].includes(bill.kind)) return {};
    bill.supportFx = bill.supportFx || {}; bill.supportWant = bill.supportWant || {};
    const parties = [bill.sponsor, ...(bill.cosponsors || [])].filter((id, i, a) => id && a.indexOf(id) === i);
    const targets = (ids || parties).filter(id => parties.includes(id) && S.parties[id] && !(id in bill.supportFx));
    if (!targets.length) return {};
    const segEval = S.segments.map(seg => Sim.votes.policyEval(S, { axes: seg.v, flagship: [] }, bill));
    let wsum = 0, vsum = 0;
    S.segments.forEach((seg, i) => { wsum += seg.w * seg.turnout; vsum += seg.w * seg.turnout * segEval[i]; });
    const appeal = wsum ? vsum / wsum : 0;
    const base = Data.TUNING.BILL_SUBMIT_SUPPORT * (bill.salience ?? .5) * appeal / Math.sqrt(parties.length);
    const deltas = {}, before = {};
    // 連名党ごとに浮動層を見直すと1か月の上限を何度も使う。全党の評価を動かしてから1回だけ見直す
    for (const id of targets) {
      const party = S.parties[id];
      const want = base * (id === bill.sponsor ? 1 : Data.TUNING.BILL_COSPONSOR_CREDIT);
      before[id] = party.support; const rec = {};
      Sim.supportModel.shock(S, id, want, { review: 0, record: rec, segDeltas: segEval.map(c => Data.TUNING.BILL_SUBMIT_SUPPORT * (bill.salience ?? .5) * c / Math.sqrt(parties.length) * (id === bill.sponsor ? 1 : Data.TUNING.BILL_COSPONSOR_CREDIT) * .32) });
      bill.supportWant[id] = rec;
    }
    Sim.supportModel.review(S, .5);
    for (const id of targets) { deltas[id] = S.parties[id].support - before[id]; bill.supportFx[id] = deltas[id]; }
    return deltas;
  }
  // 10.5 取り下げたら、提出で動いた評価を戻す（出しては取り下げる稼ぎを防ぐ）
  function revertSubmission(S, bill) {
    for (const [id, rec] of Object.entries(bill.supportWant || {})) {
      if (!S.parties[id]) continue;
      // 提出で動いた分（最近の評価・信頼・認知度・注目）をそのまま戻す
      if (typeof rec === "number") Sim.supportModel.shock(S, id, -rec, { review: .5, force: true });
      else Sim.supportModel.unshock(S, id, rec);
    }
    bill.supportFx = {}; bill.supportWant = {};
  }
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
    Sim.supportModel.addRecent(S, "player", S.segments.map(seg =>
      (vote === "yes" ? .14 : -.07) * sal * Sim.votes.policyEval(S, { axes: seg.v, flagship: [] }, bill) * k
      + ((vote === "yes" && pm < -.3) || (vote === "no" && pm > .5) ? -.05 * sal * k : 0)));
    Sim.supportModel.review(S, .18);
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
  Sim.stance = { applyVote, applySubmission, revertSubmission };
})();
