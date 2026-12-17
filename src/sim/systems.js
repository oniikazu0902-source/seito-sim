"use strict";
// 仕様 7.3, 19.3, 19.4 選挙制度の法案が成立したときの変化
(() => {
  const L = S => S.lowerSystem;
  const quota = S => L(S).smdSeats + L(S).prSeats;
  function setRatio(S, ratio) { const q = quota(S); L(S).prSeats = Math.round(q * ratio); L(S).smdSeats = q - L(S).prSeats; }
  function scale(S, k) { L(S).smdSeats = Math.round(L(S).smdSeats * k); L(S).prSeats = Math.round(L(S).prSeats * k); }
  const lower = {
    pr: S => { setRatio(S, .65); L(S).linkage = "parallel"; },
    mid: S => { L(S).district = "multi"; L(S).magnitude = 4; },
    renyo: S => { L(S).linkage = "renyo"; },
    runoff: S => { L(S).ballot = "runoff"; },
    heiyo: S => { L(S).linkage = "heiyo"; setRatio(S, .47); },
    sainte: S => { L(S).allocation = "sainte"; },
    unified: S => { L(S).unifiedList = !L(S).unifiedList; },
    nationwide: S => { L(S).prNationwide = true; },
    parallel: S => { Object.assign(L(S), { district: "single", ballot: "single", linkage: "parallel", magnitude: 1, prNationwide: false }); setRatio(S, 176 / 465); },
    quotaUp: S => scale(S, 1.03), quotaDown: S => scale(S, .97),
    quotaPop: S => { S.courts.gapLower = 1.7; },
    adams: S => { S.courts.gapLower = 1.7; },
    quotaDownSMD: S => { L(S).smdSeats = Math.max(0, L(S).smdSeats - 10); },
    quotaDownPR: S => { L(S).prSeats = Math.max(0, L(S).prSeats - 10); },
    quotaDown10: S => { L(S).prSeats = Math.max(0, L(S).prSeats - Math.round(quota(S) * .1)); },
    abolishSMD: S => setRatio(S, 1), abolishPR: S => setRatio(S, 0),
    restoreParallel: S => { setRatio(S, 176 / 465); L(S).linkage = "parallel"; },
    restoreRenyo: S => { setRatio(S, 176 / 465); L(S).linkage = "renyo"; },
    restoreHeiyo: S => { setRatio(S, .47); L(S).linkage = "heiyo"; },
    prRatioUp: S => setRatio(S, Math.min(1, L(S).prSeats / quota(S) + .1)),
    prRatioDown: S => setRatio(S, Math.max(0, L(S).prSeats / quota(S) - .1)),
    submitRelax: S => { S.submitReqScale = .5; }, submitStrict: S => { S.submitReqScale = 1; },
  };
  const U = S => S.upperSystem;
  const upper = {
    upperGoku: S => { U(S).goku = false; S.courts.gapUpper = 4.5; },
    upperFrame: S => { U(S).specialFrame = false; },
    upperPRUp: S => { U(S).districtSeats = Math.max(0, U(S).districtSeats - 10); U(S).prSeats += 10; },
    upperQuotaDown: S => { U(S).districtSeats = Math.max(0, U(S).districtSeats - 3); U(S).prSeats = Math.max(0, U(S).prSeats - 3); },
    upperPRonly: S => { Object.assign(U(S), { districtSeats: 0, prSeats: 124, system: "standard" }); S.courts.gapUpper = 1; },
    upperPref: S => { Object.assign(U(S), { districtSeats: 94, prSeats: 0, system: "pref", goku: false }); S.courts.gapUpper = 25; },
    upperBlock: S => { Object.assign(U(S), { system: "block", goku: false }); S.courts.gapUpper = 1.2; },
    upperSTV: S => { U(S).system = "stv"; },
    upperIndirect: S => { U(S).system = "indirect"; },
    upperStateGov: S => { Object.assign(U(S), { system: "stateGov", districtSeats: 94, prSeats: 0 }); },
    upperAppointed: S => { Object.assign(U(S), { system: "appointed", districtSeats: 0, prSeats: 124 }); },
    upperFix: S => { S.courts.gapUpper = 2.9; },
  };
  function apply(S, key) {
    const f = lower[key] || upper[key]; if (!f) return;
    f(S);
    if (upper[key]) U(S).transitionUntil = Sim.schedule.nextUpper(S) + 36; // 19.3 移行期間
  }
  // 出せない理由（すでにその制度、憲法改正が要る）
  function lockReason(S, key) {
    const d = Data.systemBills[key], l = L(S), u = U(S), q = quota(S);
    if (d.needs && !S.constitution.amended.includes(d.needs)) return "先に憲法改正（参院の構成）が要る";
    const same = {
      mid: l.district === "multi", renyo: l.linkage === "renyo", runoff: l.ballot === "runoff", heiyo: l.linkage === "heiyo", sainte: l.allocation === "sainte",
      nationwide: !!l.prNationwide, parallel: l.district === "single" && l.linkage === "parallel" && l.ballot === "single" && Math.abs(l.prSeats / q - 176 / 465) < .01 && !l.prNationwide,
      pr: l.prSeats / q >= .65, abolishSMD: l.smdSeats === 0, abolishPR: l.prSeats === 0, prRatioUp: l.smdSeats === 0, prRatioDown: l.prSeats === 0,
      restoreParallel: l.smdSeats > 0 && l.prSeats > 0, restoreRenyo: l.smdSeats > 0 && l.prSeats > 0, restoreHeiyo: l.smdSeats > 0 && l.prSeats > 0,
      submitRelax: S.submitReqScale < 1, submitStrict: S.submitReqScale >= 1,
      upperGoku: !u.goku, upperFrame: !u.specialFrame, upperPRonly: u.districtSeats === 0, upperPref: u.system === "pref", upperBlock: u.system === "block",
      upperSTV: u.system === "stv", upperIndirect: u.system === "indirect", upperStateGov: u.system === "stateGov", upperAppointed: u.system === "appointed", upperPRUp: u.districtSeats < 10,
      quotaDown: q <= 300, quotaDown10: q <= 300 || l.prSeats < q * .1, quotaUp: q >= 600, quotaDownSMD: l.smdSeats < 10, quotaDownPR: l.prSeats < 10,
    };
    if (same[key]) return "すでにその制度か、これ以上動かせない";
    if (S.bills.some(b => b.systemKey === key)) return "同じ法案が審議中";
    return null;
  }
  Sim.systems = { apply, lockReason, quota };
})();
