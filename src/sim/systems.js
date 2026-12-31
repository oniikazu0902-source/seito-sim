"use strict";
// 仕様 7.3, 19.3, 19.4 選挙制度の法案が成立したときの変化
(() => {
  const L = S => S.lowerSystem;
  const quota = S => L(S).smdSeats + L(S).prSeats;
  function setRatio(S, ratio) { const q = quota(S); L(S).prSeats = Math.round(q * ratio); L(S).smdSeats = q - L(S).prSeats; }
  function scale(S, k) { L(S).smdSeats = Math.round(L(S).smdSeats * k); L(S).prSeats = Math.round(L(S).prSeats * k); }
  // 12.5 区の単位・定数の幅・比例の層は別の軸。district は旧い表示用の写し
  const setUnit = (S, unit) => { L(S).districtUnit = unit; L(S).district = unit === "single" ? "single" : unit === "prefecture" ? "large" : "multi";
    if (unit === "single") L(S).magnitude = 1; else if ((L(S).magnitude || 1) < 3) L(S).magnitude = 4; };
  const unitOf = S => L(S).districtUnit || (L(S).district === "large" ? "prefecture" : L(S).district === "multi" ? "grouped" : "single");
  const ensureMulti = (S, unit = "grouped") => { if (unitOf(S) === "single") setUnit(S, unit); L(S).districtRule = "sntv"; };
  const lower = {
    pr: S => { setRatio(S, .65); L(S).linkage = "parallel"; },
    // 12.5 選挙区の大きさ（district・magnitude）と、区の中で議席を分ける方法
    // （districtRule：sntv＝得票上位、pr＝政党の得票で比例配分）は別の部品
    mid: S => { setUnit(S, "grouped"); L(S).districtRule = "sntv"; if (!["limited","complete","cumulative","decreasing","partyBlock","stv"].includes(L(S).ballot)) L(S).ballot = "single"; },
    // 中選挙区比例代表制は「区の中で比例配分する」部品だけを変える。区割りの形と比例の層は別の法案で選ぶ
    midPR: S => { if (unitOf(S) === "single") setUnit(S, "balanced"); L(S).districtRule = "pr"; L(S).ballot = "partyCandidate"; L(S).listType = "open"; },
    large: S => { setUnit(S, "prefecture"); L(S).districtRule = "sntv"; if (!["limited","complete","cumulative","decreasing","partyBlock"].includes(L(S).ballot)) L(S).ballot = "single"; },
    unitBalanced: S => { setUnit(S, "balanced"); L(S).magnitudeMin = 3; L(S).magnitudeMax = 5; if ((L(S).magnitude || 4) < 3 || L(S).magnitude > 5) L(S).magnitude = 4; },
    unitPrefecture: S => setUnit(S, "prefecture"),
    unitGrouped: S => setUnit(S, "grouped"),
    unitSingle: S => { setUnit(S, "single"); L(S).districtRule = "sntv"; if (["limited","complete","cumulative","decreasing","partyBlock","stv","partyCandidate"].includes(L(S).ballot)) L(S).ballot = "single"; },
    magNarrow: S => { L(S).magnitudeMin = 3; L(S).magnitudeMax = 5; },
    magWide: S => { L(S).magnitudeMin = 1; L(S).magnitudeMax = 99; },
    magSmall: S => { L(S).magnitude = 3; },
    magLarge: S => { L(S).magnitude = 5; },
    prLayerOff: S => setRatio(S, 0),
    prLayerOn: S => setRatio(S, 176 / 465),
    limited: S => { ensureMulti(S); L(S).ballot = "limited"; },
    complete: S => { ensureMulti(S); L(S).ballot = "complete"; },
    cumulative: S => { ensureMulti(S); L(S).ballot = "cumulative"; },
    partyBlock: S => { ensureMulti(S); L(S).ballot = "partyBlock"; },
    stv: S => { ensureMulti(S, "balanced"); L(S).ballot = "stv"; },
    decreasing: S => { ensureMulti(S, "balanced"); L(S).ballot = "decreasing"; },
    av: S => { setUnit(S, "single"); L(S).districtRule = "sntv"; L(S).ballot = "av"; },
    twoRound: S => { setUnit(S, "single"); L(S).districtRule = "sntv"; L(S).ballot = "twoRound"; },
    singleBallot: S => { L(S).ballot = "single"; if (L(S).districtRule === "pr") L(S).districtRule = "sntv"; },
    openList: S => { L(S).listType = "open"; },
    closedList: S => { L(S).listType = "closed"; },
    freeList: S => { L(S).listType = "free"; },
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
    parallel: S => { Object.assign(L(S), { district: "single", districtUnit: "single", ballot: "single", districtRule: "sntv", listType: "closed", linkage: "parallel", magnitude: 1, magnitudeMin: 3, magnitudeMax: 5, prNationwide: false }); setRatio(S, 176 / 465); },
    quotaUp: S => scale(S, 1.03), quotaDown: S => scale(S, .97),
    quotaPop: S => Sim.constitution.redrawLower(S),
    adams: S => Sim.constitution.redrawLower(S),
    quotaDownSMD: S => { L(S).smdSeats = Math.max(0, L(S).smdSeats - 10); },
    quotaDownPR: S => { L(S).prSeats = Math.max(0, L(S).prSeats - 10); },
    quotaDown10: S => { L(S).prSeats = Math.max(0, L(S).prSeats - Math.round(quota(S) * .1)); },
    abolishSMD: S => setRatio(S, 1), abolishPR: S => setRatio(S, 0),
    restoreParallel: S => { Object.assign(L(S), { district: "single", districtUnit: "single", ballot: "single", districtRule: "sntv", listType: "closed", linkage: "parallel", magnitude: 1, magnitudeMin: 3, magnitudeMax: 5, prNationwide: false, threshold: 0, unifiedList: false }); setRatio(S, 176 / 465); },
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
    upperSTV: S => { U(S).ballot = "stv"; if (U(S).system === "stv") U(S).system = "standard"; },
    upperLimited: S => { U(S).ballot = "limited"; },
    upperComplete: S => { U(S).ballot = "complete"; },
    upperCumulative: S => { U(S).ballot = "cumulative"; }, upperDecreasing: S => { U(S).ballot = "decreasing"; },
    upperSingleBallot: S => { U(S).ballot = "single"; if (U(S).system === "stv") U(S).system = "standard"; },
    upperLarge: S => { Object.assign(U(S), { system: "block", goku: false, districtSeats: 124, prSeats: 0 }); if (!U(S).ballot || U(S).ballot === "stv") U(S).ballot = "single"; },
    upperClosedList: S => { U(S).listType = "closed"; },
    upperOpenList: S => { U(S).listType = "open"; },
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
    if (Sim.committees.isSystemKey(key)) return Sim.committees.applySystem(S, key);
    const f = lower[key] || upper[key]; if (!f) return false;
    const house = allocHouse(key), sys = house === "lower" ? L(S) : house === "upper" ? U(S) : null;
    let seq = house ? billSeq(bill) : null;
    if (house && seq != null && seq <= (sys.allocAppliedSeq || 0)) return false; // 後から決めた方式を優先し、先の方式には戻さない
    Sim.cache.touch(S); // 制度が変わったら選挙の見込みを作り直す
    (S.systemBillLog = S.systemBillLog || {})[key] = S.t;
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
    // 補欠選挙の空席も新しい区へ付け替える。対応する区がなければ空席は消す（残り続けないように）
    if (S.schedule.byeVacancies?.length) {
      const seen = new Set();
      S.schedule.byeVacancies = S.schedule.byeVacancies.flatMap(v => {
        const n = move(v.district);
        if (!n || seen.has(n)) return [];
        seen.add(n);
        const nd = after.find(d => d.id === n);
        return [{ ...v, district: n, pref: nd?.pref || v.pref, block: nd?.block || v.block }];
      });
      S.schedule.nextBye = S.schedule.byeVacancies.length ? Math.min(...S.schedule.byeVacancies.map(v => v.byeAt ?? Infinity)) : null;
      if (!S.schedule.byeVacancies.length) S.player.byeCandidateId = null;
    }
    // 比例を全国一区にしたら、ブロックごとの名簿を全国の名簿にまとめる
    const pl = S.player.prList || {};
    if (L(S).prNationwide && Object.keys(pl).some(k => k !== "nation")) {
      const all = Object.entries(pl).filter(([k]) => k !== "nation").flatMap(([, l]) => l);
      S.player.prList = { nation: [...(pl.nation || []), ...all.filter(e => !(pl.nation || []).some(x => x.id === e.id))] };
    }
  }
  // 出せない理由（すでにその制度、憲法改正が要る）
  function lockReason(S, key) {
    if (Sim.committees.isSystemKey(key)) return Sim.committees.lockReason(S, key);
    const d = Data.systemBills[key], l = L(S), u = U(S), q = quota(S);
    if (d.needs && !S.constitution.amended.includes(d.needs)) return "先に憲法改正（参院の構成）が要る";
    const same = {
      mid: unitOf(S) === "grouped" && (l.districtRule || "sntv") === "sntv", midPR: l.districtRule === "pr",
      large: unitOf(S) === "prefecture" && (l.districtRule || "sntv") === "sntv",
      unitBalanced: unitOf(S) === "balanced", unitPrefecture: unitOf(S) === "prefecture", unitGrouped: unitOf(S) === "grouped", unitSingle: unitOf(S) === "single",
      magNarrow: (l.magnitudeMin || 3) === 3 && (l.magnitudeMax || 5) === 5, magWide: (l.magnitudeMax || 5) >= 99,
      magSmall: l.magnitude === 3, magLarge: l.magnitude === 5, prLayerOff: l.prSeats === 0, prLayerOn: Math.abs(l.prSeats / q - 176 / 465) < .01,
      limited: l.ballot === "limited", complete: l.ballot === "complete", cumulative: l.ballot === "cumulative", decreasing: l.ballot === "decreasing",
      partyBlock: l.ballot === "partyBlock", stv: l.ballot === "stv", av: l.ballot === "av", twoRound: l.ballot === "twoRound",
      singleBallot: (l.ballot || "single") === "single" && (l.districtRule || "sntv") === "sntv",
      openList: l.listType === "open", closedList: (l.listType || "closed") === "closed", freeList: l.listType === "free",
      renyo: l.linkage === "renyo", runoff: l.ballot === "runoff", heiyo: l.linkage === "heiyo", sainte: l.allocation === "sainte",
      allocDhondt: l.allocation === "dhondt", allocSainteP: l.allocation === "sainteP", allocDanish: l.allocation === "danish", allocAdams: l.allocation === "adams",
      allocHare: l.allocation === "hare", allocDroop: l.allocation === "droop", allocImperiali: l.allocation === "imperiali",
      threshold3: (l.threshold || 0) >= 3, thresholdOff: !l.threshold,
      nationwide: !!l.prNationwide, parallel: unitOf(S) === "single" && l.linkage === "parallel" && l.ballot === "single" && Math.abs(l.prSeats / q - 176 / 465) < .01 && !l.prNationwide,
      pr: l.prSeats / q >= .65, abolishSMD: l.smdSeats === 0, abolishPR: l.prSeats === 0, prRatioUp: l.smdSeats === 0, prRatioDown: l.prSeats === 0,
      restoreParallel: l.smdSeats > 0 && l.prSeats > 0, restoreRenyo: l.smdSeats > 0 && l.prSeats > 0, restoreHeiyo: l.smdSeats > 0 && l.prSeats > 0,
      submitRelax: S.submitReqScale < 1, submitStrict: S.submitReqScale >= 1,
      upperGoku: !u.goku, upperFrame: !u.specialFrame, upperPRonly: u.districtSeats === 0, upperPref: u.system === "pref", upperBlock: u.system === "block",
      upperSTV: (u.ballot || (u.system === "stv" ? "stv" : "single")) === "stv" || u.districtSeats === 0,
      upperLimited: u.ballot === "limited" || u.districtSeats === 0, upperComplete: u.ballot === "complete" || u.districtSeats === 0,
      upperCumulative: u.ballot === "cumulative" || u.districtSeats === 0, upperDecreasing: u.ballot === "decreasing" || u.districtSeats === 0,
      upperSingleBallot: (u.ballot || (u.system === "stv" ? "stv" : "single")) === "single",
      upperLarge: u.system === "block" && u.prSeats === 0 && u.districtSeats >= 124,
      upperClosedList: u.listType === "closed" || u.prSeats === 0, upperOpenList: (u.listType || "open") === "open" || u.prSeats === 0, upperIndirect: u.system === "indirect", upperStateGov: u.system === "stateGov", upperAppointed: u.system === "appointed", upperPRUp: u.districtSeats < 10,
      upperSainte: u.allocation === "sainte" || u.prSeats === 0,
      upperAllocDhondt: u.allocation === "dhondt" || u.prSeats === 0, upperAllocSainteP: u.allocation === "sainteP" || u.prSeats === 0, upperAllocDanish: u.allocation === "danish" || u.prSeats === 0,
      upperAllocAdams: u.allocation === "adams" || u.prSeats === 0, upperAllocHare: u.allocation === "hare" || u.prSeats === 0, upperAllocDroop: u.allocation === "droop" || u.prSeats === 0,
      upperAllocImperiali: u.allocation === "imperiali" || u.prSeats === 0,
      quotaDown: q <= 300, quotaDown10: q <= 300 || l.prSeats < q * .1, quotaUp: q >= 600, quotaDownSMD: l.smdSeats < 10, quotaDownPR: l.prSeats < 10,
    };
    if (key === "upperQuotaDown" && (u.districtSeats + u.prSeats) <= 200) return "すでにその制度か、これ以上動かせない";
    if (key === "upperFix" && u.fixed) return "すでにその制度か、これ以上動かせない";
    if (["unified", "quotaPop", "adams"].includes(key) && S.systemBillLog?.[key] != null && S.t - S.systemBillLog[key] < 12) return "同じ制度の見直しは12か月に1回まで";
    if (same[key]) return "すでにその制度か、これ以上動かせない";
    if (S.bills.some(b => b.systemKey === key)) return "同じ法案が審議中";
    return null;
  }
  // 成立した場合の見込み。状態を複製して制度だけを変え、衆参の見込みを比べる。
  // 元の状態は変えない（選挙方式を選ぶ画面で、予測が元のままに見えないようにする）。
  function preview(S, key, houseOnly = null) {
    const before = { lower: houseOnly === "upper" ? null : Sim.elections.forecastLower(S), upper: houseOnly === "lower" ? null : Sim.elections.forecastUpper(S) };
    const C = JSON.parse(JSON.stringify(S));
    const applied = apply(C, key, null);
    const after = { lower: houseOnly === "upper" ? null : Sim.elections.forecastLower(C), upper: houseOnly === "lower" ? null : Sim.elections.forecastUpper(C) };
    const seatsOf = f => ({ player: f.seats.player || 0, smd: f.smd, pr: f.pr, first: f.firstParty, firstSeats: f.seats[f.firstParty] || 0, ruling: f.ruling, opp: f.opp });
    const partiesOf = f => f ? Object.fromEntries(Object.entries(f.res.parties).map(([id, r]) => [id, r.smd + r.pr])) : {};
    const shapeOf = X => { const ds = Sim.elections.buildDistricts(X); return ds.length ? { districts: ds.length, min: Math.min(...ds.map(d => d.seats)), max: Math.max(...ds.map(d => d.seats)), unit: unitOf(X), prSeats: X.lowerSystem.prSeats } : { districts: 0, min: 0, max: 0, unit: unitOf(X), prSeats: X.lowerSystem.prSeats }; };
    return { applied,
      lower: { before: before.lower ? seatsOf(before.lower) : null, after: after.lower ? seatsOf(after.lower) : null, partiesBefore: partiesOf(before.lower), partiesAfter: partiesOf(after.lower), shapeBefore: shapeOf(S), shapeAfter: shapeOf(C) },
      upper: { before: before.upper?.seats ?? null, after: after.upper?.seats ?? null, partiesBefore: partiesOf(before.upper), partiesAfter: partiesOf(after.upper) } };
  }
  Sim.systems = { apply, lockReason, quota, allocHouse, stampAllocation, preview };
})();
