"use strict";
// 仕様 3.2 国会の会期：通常・臨時・特別・閉会中、延長、継続審査と閉会中審査
(() => {
  const { clamp, ym } = Sim.util;
  const NAMES = { ordinary: "通常国会", extraordinary: "臨時国会", special: "特別国会", recess: "閉会中" };

  function ensure(S) {
    if (!S.diet) S.diet = { extension: null, specialAt: null, specialShiftedAt: null };
    S.diet.extension = S.diet.extension || null;
    if (S.diet.specialAt === undefined) S.diet.specialAt = null;
    return S.diet;
  }
  // t の会期。end は会期の最後の月、endExclusive はその翌月。
  // 通常国会は1〜6月、臨時国会は10〜12月、7〜9月は閉会中。
  // 延長は会期の直後の1か月（通常は7月、臨時は翌年1月で通常国会の開始が2月へずれる）。
  // 特別国会は衆院選の翌月の1か月で、その月の通常・臨時より優先する。
  function info(S, t = S.t) {
    ensure(S);
    const { y, m } = ym(t), ext = S.diet.extension;
    const base = (kind, start, end, extra = {}) => ({ kind, name: NAMES[kind], start, end, endExclusive: end + 1,
      remaining: Math.max(0, end - t + 1), length: end - start + 1,
      inSession: kind === "ordinary" || kind === "extraordinary",
      canSubmit: kind === "ordinary" || kind === "extraordinary",
      canVote: kind === "ordinary" || kind === "extraordinary", extended: false, ...extra });
    if (S.diet.specialAt === t) return base("special", t, t);
    if (ext && t === ext.until) return base(ext.kind, ext.start, ext.until, { extended: true });
    if (m >= 1 && m <= 6) {
      // 臨時国会が1月まで延長された年は、通常国会は2月に始まる
      const jan = t - (m - 1), start = ext && ext.kind === "extraordinary" && ext.until === jan ? jan + 1 : jan, end = t + (6 - m);
      const planned = ext && ext.kind === "ordinary" && ext.start === start;
      return base("ordinary", start, planned ? ext.until : end, { extended: !!planned });
    }
    if (m >= 10) {
      const start = t - (m - 10), end = t + (12 - m);
      const planned = ext && ext.kind === "extraordinary" && ext.start === start;
      return base("extraordinary", start, planned ? ext.until : end, { extended: !!planned });
    }
    return base("recess", t - (m - 7), t + (9 - m));
  }
  const inSession = S => info(S).inSession;
  const canSubmit = S => info(S).canSubmit;
  const canVote = S => info(S).canVote;
  function submitReason(S) {
    const i = info(S);
    if (i.canSubmit) return null;
    return i.kind === "special" ? "特別国会では首班指名だけを行うため、法案は出せない"
      : "閉会中は法案を出せない。次の会期まで待つ";
  }
  // 特別委員会の期限（会期が終わる翌月）。閉会中に設置できないので、会期中の期限だけを返す
  function sessionEndExclusive(S) { const i = info(S); return i.inSession || i.kind === "special" ? i.endExclusive : i.endExclusive; }
  function nextSessionStart(S) {
    for (let t = S.t + 1; t <= S.t + 12; t++) if (info(S, t).inSession) return t;
    return S.t + 12;
  }
  const exempt = bill => ["budget", "supplementary", "amendment"].includes(bill.kind);
  // 提出時に、その法案が属する会期の最後の月を刻む
  function stampBill(S, bill) {
    const i = info(S);
    bill.sessionEnd = i.inSession ? i.end : S.t;
    bill.continued = !!bill.continued;
    return bill;
  }
  function extendEval(S) {
    const i = info(S);
    if (!i.inSession) return { ok: false, reason: i.kind === "special" ? "特別国会は延長できない" : "閉会中は会期を延長できない" };
    if (i.extended) return { ok: false, reason: "この会期はすでに延長されている" };
    if (i.remaining > 2) return { ok: false, reason: "会期の延長は、残り2か月以内に決める" };
    return { ok: true, info: i };
  }
  // 会期を1か月延長する。与党が決める形で、野党の提案は与党に残したい法案があるときだけ通る
  function extend(S, by = "player") {
    const ev = extendEval(S);
    if (!ev.ok) { if (by === "player") S.log.push({ type: "dietExtensionFailed", reason: ev.reason }); return { ok: false, reason: ev.reason }; }
    const i = ev.info, gov = S.government || { coalition: [], outside: [] };
    const govSide = id => gov.coalition.includes(id) || gov.outside.includes(id);
    const pending = S.bills.filter(b => !exempt(b) && b.stage !== "waiting" && b.stage !== "draft" && (b.voteAt > i.end || b.sessionEnd <= i.end));
    if (by === "player" && !govSide("player") && !pending.some(b => govSide(b.sponsor) || (b.salience || 0) >= .65)) {
      S.log.push({ type: "dietExtensionFailed", reason: "与党が延長に応じなかった" });
      return { ok: false, reason: "与党が延長に応じなかった" };
    }
    ensure(S).extension = { kind: i.kind, start: i.start, until: i.end + 1, decidedAt: S.t, by };
    for (const b of S.bills) if (!exempt(b) && b.sessionEnd === i.end) b.sessionEnd = i.end + 1;
    for (const c of S.committees?.special || []) if (c.expiresAt === i.end + 1) c.expiresAt = i.end + 2;
    if (gov.approval !== undefined) gov.approval = clamp(gov.approval - 1, 0, 100); // 延長への批判
    S.log.push({ type: "dietExtended", name: i.name, until: i.end + 1, by });
    return { ok: true, info: info(S) };
  }
  // 継続審査の手続き。会期の残り2か月以内に諮り、賛成の見込みで決まる
  function continuationEval(S, bill) {
    const i = info(S);
    if (!bill || bill.stage === "waiting" || bill.stage === "draft") return { ok: false, reason: "審議中の法案ではない" };
    if (exempt(bill)) return { ok: false, reason: "予算・憲法改正原案は会期末で廃案にならない" };
    if (bill.continued) return { ok: false, reason: "すでに継続審査が決まっている" };
    if (!i.inSession || i.remaining > 2) return { ok: false, reason: "継続審査は会期の残り2か月以内に決める" };
    if (bill.continuationAskedAt === S.t) return { ok: false, reason: "今月はすでに諮った" };
    return { ok: true };
  }
  function requestContinuation(S, billId, by = "player") {
    const bill = S.bills.find(b => b.id === billId);
    const ev = continuationEval(S, bill);
    if (!ev.ok) { if (by === "player") S.log.push({ type: "billContinuationFailed", name: bill?.name || "法案", reason: ev.reason }); return { ok: false, reason: ev.reason }; }
    bill.continuationAskedAt = S.t;
    const house = bill.stage === "second" ? (bill.firstHouse === "upper" ? "lower" : "upper") : bill.stage === "override" ? "lower" : bill.firstHouse || "lower";
    const t = Sim.votes.tally(S, { ...bill, playerVote: bill.playerVote || "yes" }, house, { dry: true });
    const gov = S.government || { coalition: [], outside: [] };
    const govSide = gov.coalition.includes(bill.sponsor) || gov.outside.includes(bill.sponsor);
    const share = (t.yes + t.no) ? t.yes / (t.yes + t.no) : .5;
    const accepted = govSide || share >= .5 || Sim.rng.chance(S, share);
    if (accepted) {
      bill.continued = true;
      S.log.push({ type: "billContinued", name: bill.name, by });
    } else S.log.push({ type: "billContinuationFailed", name: bill.name, reason: "継続審査が認められなかった" });
    return { ok: accepted, accepted, reason: accepted ? null : "継続審査が認められなかった" };
  }
  // 月末の処理で、法案の審議より前に呼ぶ。
  // 特別国会の月は審議を止め、法案の期限を1か月ずらす。与党（他党）の延長判断もここで行う。
  function monthly(S) {
    ensure(S);
    const i = info(S);
    if (i.kind === "special" && S.diet.specialShiftedAt !== S.t) {
      S.diet.specialShiftedAt = S.t;
      for (const b of S.bills) {
        if (b.stage === "waiting" || b.stage === "draft") continue;
        if (b.voteAt !== undefined) b.voteAt += 1;
        if (b.sessionEnd !== undefined && b.sessionEnd >= S.t - 1) b.sessionEnd += 1;
      }
      S.log.push({ type: "specialSession" });
    }
    if (i.inSession && i.remaining === 1 && !i.extended && S.government && S.government.pm !== "player") {
      const govSide = id => S.government.coalition.includes(id) || S.government.outside.includes(id);
      const want = S.bills.some(b => !exempt(b) && b.stage !== "waiting" && b.stage !== "draft" && !b.continued
        && b.voteAt > i.end && (govSide(b.sponsor) || (b.salience || 0) >= .65));
      if (want && Sim.rng.chance(S, .7)) extend(S, S.government.pm);
    }
  }
  // 衆院選のあと：翌月を特別国会にする（首班指名だけ）
  function afterElection(S) {
    ensure(S);
    if ((S.lastResults || []).some(r => r && r.kind === "lower")) S.diet.specialAt = S.t + 1;
  }
  // 会期末を過ぎた法案の扱い。bills.advance から呼ぶ。
  // 戻り値: "expire" 廃案 / "wait" 閉会中審査で待つ / "vote" 採決してよい
  function billGate(S, bill) {
    if (exempt(bill)) return canVote(S) ? "vote" : "wait";
    if (bill.sessionEnd === undefined || bill.sessionEnd === null) stampBill(S, bill);
    const i = info(S);
    if (S.t <= bill.sessionEnd) return i.canVote ? "vote" : "wait";
    // 会期末を過ぎた
    if (!bill.continued) {
      const gov = S.government || { coalition: [], outside: [] };
      const govSide = gov.coalition.includes(bill.sponsor) || gov.outside.includes(bill.sponsor);
      // 他党の法案は、与党のもの・注目度の高いものだけ継続審査の手続きが取られる。
      // プレイヤーの法案は、手続きを取っていなければ廃案になる。
      if (bill.sponsor !== "player" && (govSide || (bill.salience || 0) >= .65)) {
        bill.continued = true;
        S.log.push({ type: "billContinued", name: bill.name, by: bill.sponsor });
      } else return "expire";
    }
    if (!i.canVote) {
      if (bill.closedReviewAt !== S.t) {
        bill.closedReviewAt = S.t;
        S.log.push({ type: "closedReview", name: bill.name });
      }
      return "wait";
    }
    // 次の会期に入った。継続審査の法案はこの会期の法案として扱い直す
    bill.sessionEnd = i.end;
    bill.continued = false;
    bill.continuationAskedAt = null;
    if (bill.voteAt > S.t) bill.voteAt = S.t;
    return "vote";
  }
  Sim.diet = { NAMES, ensure, info, inSession, canSubmit, canVote, submitReason, sessionEndExclusive,
    nextSessionStart, exempt, stampBill, extendEval, extend, continuationEval, requestContinuation,
    monthly, afterElection, billGate };
})();
