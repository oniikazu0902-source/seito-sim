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
    allocDhondt: S => { L(S).allocation = "dhondt"; }, allocSainteP: S => { L(S).allocation = "sainteP"; }, allocDanish: S => { L(S).allocation = "danish"; },
    allocAdams: S => { L(S).allocation = "adams"; }, allocHare: S => { L(S).allocation = "hare"; }, allocDroop: S => { L(S).allocation = "droop"; },
    allocImperiali: S => { L(S).allocation = "imperiali"; },
    threshold3: S => { L(S).threshold = 3; }, thresholdOff: S => { L(S).threshold = 0; },
    unified: S => { L(S).unifiedList = !L(S).unifiedList; },
    nationwide: S => { L(S).prNationwide = true; },
    parallel: S => { Object.assign(L(S), { district: "single", ballot: "single", linkage: "parallel", magnitude: 1, prNationwide: false }); setRatio(S, 176 / 465); },
    quotaUp: S => scale(S, 1.03), quotaDown: S => scale(S, .97),
    quotaPop: S => Sim.constitution.redrawLower(S),
    adams: S => Sim.constitution.redrawLower(S),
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
    upperGoku: S => { U(S).goku = false; },
    upperFrame: S => { U(S).specialFrame = false; },
    upperPRUp: S => { U(S).districtSeats = Math.max(0, U(S).districtSeats - 10); U(S).prSeats += 10; },
    upperQuotaDown: S => { U(S).districtSeats = Math.max(0, U(S).districtSeats - 3); U(S).prSeats = Math.max(0, U(S).prSeats - 3); },
    upperPRonly: S => { Object.assign(U(S), { districtSeats: 0, prSeats: 124, system: "standard" }); },
    upperPref: S => { Object.assign(U(S), { districtSeats: 94, prSeats: 0, system: "pref", goku: false }); },
    upperBlock: S => { Object.assign(U(S), { system: "block", goku: false }); },
    upperSTV: S => { U(S).system = "stv"; },
    upperIndirect: S => { U(S).system = "indirect"; },
    upperStateGov: S => { Object.assign(U(S), { system: "stateGov", districtSeats: 94, prSeats: 0 }); },
    upperAppointed: S => { Object.assign(U(S), { system: "appointed", districtSeats: 0, prSeats: 124 }); },
    upperFix: S => { U(S).fixed = true; },
    upperSainte: S => { U(S).allocation = "sainte"; },
    upperAllocDhondt: S => { U(S).allocation = "dhondt"; }, upperAllocSainteP: S => { U(S).allocation = "sainteP"; }, upperAllocDanish: S => { U(S).allocation = "danish"; },
    upperAllocAdams: S => { U(S).allocation = "adams"; }, upperAllocHare: S => { U(S).allocation = "hare"; }, upperAllocDroop: S => { U(S).allocation = "droop"; },
    upperAllocImperiali: S => { U(S).allocation = "imperiali"; },
  };
  // 12.2 比例の配分方式の法案。衆院と参院で別々に、後から決めた（審議を始めた）方を優先する。
  // 同じ院で配分方式の法案が同時に審議され、先に決めた方が後から成立しても、
  // 後から決めた方式に戻さない。後から決めた方が廃案になれば、先の方はそのまま効く。
  const allocKeys = {
    lower: new Set(["allocDhondt", "sainte", "allocSainteP", "allocDanish", "allocAdams", "allocHare", "allocDroop", "allocImperiali"]),
    upper: new Set(["upperAllocDhondt", "upperSainte", "upperAllocSainteP", "upperAllocDanish", "upperAllocAdams", "upperAllocHare", "upperAllocDroop", "upperAllocImperiali"]),
  };
  const allocHouse = key => allocKeys.lower.has(key) ? "lower" : allocKeys.upper.has(key) ? "upper" : null;
  // 旧版の保存で審議中の法案には allocSeq がないので、法案の番号の順を決めた順として使う
  const billSeq = bill => {
    if (!bill) return null;
    if (bill.allocSeq != null) return bill.allocSeq;
    const n = parseInt(String(bill.id).slice(1), 10);
    return Number.isFinite(n) ? n : null;
  };
  const pendingAllocSeq = (S, house) => Math.max(0, ...(S.bills || []).filter(b => allocHouse(b.systemKey) === house).map(b => billSeq(b) || 0));
  function stampAllocation(S, bill) {
    const house = bill && allocHouse(bill.systemKey);
    if (!house || bill.allocSeq != null) return;
    const sys = house === "lower" ? L(S) : U(S);
    sys.allocSeq = Math.max(sys.allocSeq || 0, sys.allocAppliedSeq || 0, pendingAllocSeq(S, house)) + 1;
    bill.allocSeq = sys.allocSeq;
  }
  function apply(S, key, bill) {
    const f = lower[key] || upper[key]; if (!f) return false;
    const house = allocHouse(key), sys = house === "lower" ? L(S) : house === "upper" ? U(S) : null;
    let seq = house ? billSeq(bill) : null;
    if (house && seq != null && seq <= (sys.allocAppliedSeq || 0)) return false; // 後から決めた方式を優先し、先の方式には戻さない
    Sim.cache.touch(S); // 制度が変わったら選挙の見込みを作り直す
    const before = lower[key] ? Sim.elections.buildDistricts(S) : null;
    f(S);
    if (before) remapDistricts(S, before);
    if (upper[key]) U(S).transitionUntil = Sim.schedule.nextUpper(S) + 36; // 19.3 移行期間
    if (house) {
      if (seq == null) seq = Math.max(sys.allocSeq || 0, sys.allocAppliedSeq || 0, pendingAllocSeq(S, house)) + 1;
      sys.allocSeq = Math.max(sys.allocSeq || 0, seq);
      sys.allocAppliedSeq = seq;
    }
    return true;
  }
  // 12.1 区割りが変わったら、自党の候補と議員の選挙区を新しい区に付け替える（元の区を含む新しい区へ）。
  // 新しい区がない（選挙区を廃止した）ときは、配置を外す
  function remapDistricts(S, before) {
    Sim.cache.touch(S);
    const after = Sim.elections.buildDistricts(S), toNew = {};
    for (const d of after) for (const m of d.members || [d.id]) if (!toNew[m]) toNew[m] = d.id;
    const origin = {}; for (const d of before) origin[d.id] = d.members || [d.id];
    const move = id => { if (!id) return id; const o = origin[id] || [id]; return toNew[o[0]] || null; };
    for (const c of S.player.candidateList) if (c.district) c.district = move(c.district);
    for (const m of S.player.legislators) if (m.house === "lower") { if (m.district) m.district = move(m.district); if (m.districtHome) m.districtHome = move(m.districtHome); }
    const ds = {}; for (const [id, v] of Object.entries(S.districtState || {})) { const n = move(id); if (n && !ds[n]) ds[n] = v; }
    S.districtState = ds;
    // 比例を全国一区にしたら、ブロックごとの名簿を全国の名簿にまとめる
    const pl = S.player.prList || {};
    if (L(S).prNationwide && Object.keys(pl).some(k => k !== "nation")) {
      const all = Object.entries(pl).filter(([k]) => k !== "nation").flatMap(([, l]) => l);
      S.player.prList = { nation: [...(pl.nation || []), ...all.filter(e => !(pl.nation || []).some(x => x.id === e.id))] };
    }
  }
  // 出せない理由（すでにその制度、憲法改正が要る）
  function lockReason(S, key) {
    const d = Data.systemBills[key], l = L(S), u = U(S), q = quota(S);
    if (d.needs && !S.constitution.amended.includes(d.needs)) return "先に憲法改正（参院の構成）が要る";
    const same = {
      mid: l.district === "multi", renyo: l.linkage === "renyo", runoff: l.ballot === "runoff", heiyo: l.linkage === "heiyo", sainte: l.allocation === "sainte",
      allocDhondt: l.allocation === "dhondt", allocSainteP: l.allocation === "sainteP", allocDanish: l.allocation === "danish", allocAdams: l.allocation === "adams",
      allocHare: l.allocation === "hare", allocDroop: l.allocation === "droop", allocImperiali: l.allocation === "imperiali",
      threshold3: (l.threshold || 0) >= 3, thresholdOff: !l.threshold,
      nationwide: !!l.prNationwide, parallel: l.district === "single" && l.linkage === "parallel" && l.ballot === "single" && Math.abs(l.prSeats / q - 176 / 465) < .01 && !l.prNationwide,
      pr: l.prSeats / q >= .65, abolishSMD: l.smdSeats === 0, abolishPR: l.prSeats === 0, prRatioUp: l.smdSeats === 0, prRatioDown: l.prSeats === 0,
      restoreParallel: l.smdSeats > 0 && l.prSeats > 0, restoreRenyo: l.smdSeats > 0 && l.prSeats > 0, restoreHeiyo: l.smdSeats > 0 && l.prSeats > 0,
      submitRelax: S.submitReqScale < 1, submitStrict: S.submitReqScale >= 1,
      upperGoku: !u.goku, upperFrame: !u.specialFrame, upperPRonly: u.districtSeats === 0, upperPref: u.system === "pref", upperBlock: u.system === "block",
      upperSTV: u.system === "stv", upperIndirect: u.system === "indirect", upperStateGov: u.system === "stateGov", upperAppointed: u.system === "appointed", upperPRUp: u.districtSeats < 10,
      upperSainte: u.allocation === "sainte" || u.prSeats === 0,
      upperAllocDhondt: u.allocation === "dhondt" || u.prSeats === 0, upperAllocSainteP: u.allocation === "sainteP" || u.prSeats === 0, upperAllocDanish: u.allocation === "danish" || u.prSeats === 0,
      upperAllocAdams: u.allocation === "adams" || u.prSeats === 0, upperAllocHare: u.allocation === "hare" || u.prSeats === 0, upperAllocDroop: u.allocation === "droop" || u.prSeats === 0,
      upperAllocImperiali: u.allocation === "imperiali" || u.prSeats === 0,
      quotaDown: q <= 300, quotaDown10: q <= 300 || l.prSeats < q * .1, quotaUp: q >= 600, quotaDownSMD: l.smdSeats < 10, quotaDownPR: l.prSeats < 10,
    };
    if (same[key]) return "すでにその制度か、これ以上動かせない";
    if (S.bills.some(b => b.systemKey === key)) return "同じ法案が審議中";
    return null;
  }
  // 成立した場合の見込み。状態を複製して制度だけを変え、衆参の見込みを比べる。
  // 元の状態は変えない（選挙方式を選ぶ画面で、予測が元のままに見えないようにする）。
  function preview(S, key) {
    const before = { lower: Sim.elections.forecastLower(S), upper: Sim.elections.forecastUpper(S) };
    const C = JSON.parse(JSON.stringify(S));
    const applied = apply(C, key, null);
    const after = { lower: Sim.elections.forecastLower(C), upper: Sim.elections.forecastUpper(C) };
    const seatsOf = f => ({ player: f.seats.player || 0, smd: f.smd, pr: f.pr, first: f.firstParty, firstSeats: f.seats[f.firstParty] || 0, ruling: f.ruling, opp: f.opp });
    return { applied,
      lower: { before: seatsOf(before.lower), after: seatsOf(after.lower) },
      upper: { before: before.upper.seats, after: after.upper.seats } };
  }
  Sim.systems = { apply, lockReason, quota, allocHouse, stampAllocation, preview };
})();
