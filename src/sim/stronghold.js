"use strict";
// 仕様 22.7 地盤（重点地域）と、28.2 候補者の後援会。
// 自党の得票は、都道府県・地域の種類・衆院の選挙区ごとの「地盤」の値（0〜100）で上がる。
// 地盤は、都道府県を選んで作る支部、重点地域の指定、知事で育ち、手を入れなければ支部の分まで下がる
(() => {
  const { clamp, sum } = Sim.util;
  const P = S => S.player;
  const T = () => Data.TUNING;
  const PREF_CAP_BRANCH = 3; // 1つの都道府県に置ける支部の上限
  const prefs = () => Data.prefTable.map(r => r[0]);
  const blockOf = pref => (Data.prefTable.find(r => r[0] === pref) || [])[2];
  const TYPE_NAME = { metro: "大都市", urban: "都市", rural: "地方" };
  // 重点の指定方法（4種）。cost は1か月の活動費（万円）、grow は1か月に地盤が伸びる量
  const FOCUS = {
    pref: { name: "都道府県", cost: 300, grow: 4 },
    block: { name: "比例ブロック", cost: 600, grow: 1.5 },
    type: { name: "地域の種類", cost: 800, grow: 1.2 },
    district: { name: "衆院の選挙区", cost: 150, grow: 6 },
  };

  function ensure(S) {
    const p = P(S);
    p.branchPrefs = p.branchPrefs || {}; p.prefBase = p.prefBase || {}; p.districtBase = p.districtBase || {};
    p.typeBase = p.typeBase || { metro: 0, urban: 0, rural: 0 }; p.focus = p.focus || [];
    return p;
  }
  const branchesIn = (S, pref) => ensure(S).branchPrefs[pref] || 0;
  const totalBranches = S => sum(Object.values(ensure(S).branchPrefs));
  // 支部の数に応じた地盤の下限（支部があれば、地域の支持者が活動を続ける）。
  // 知事の分は22.8：単独で推薦すれば+15、相乗りは推薦した党の数の平方根で割る
  const governorShare = (S, pref) => Sim.local.governorShare(S, pref);
  const floorOf = (S, pref) => Math.min(60, branchesIn(S, pref) * 15
    + (governorShare(S, pref) ? Data.TUNING.GOV_BASE_FLOOR * Math.sqrt(governorShare(S, pref)) : 0));
  const governorOf = (S, pref) => governorShare(S, pref) > 0;

  function addBranch(S, pref) {
    const p = ensure(S);
    if (!prefs().includes(pref)) return { ok: false, reason: "都道府県を選んでいない" };
    if (branchesIn(S, pref) >= PREF_CAP_BRANCH) return { ok: false, reason: `${pref}の支部は${PREF_CAP_BRANCH}つまで` };
    p.branchPrefs[pref] = branchesIn(S, pref) + 1; p.branches = totalBranches(S);
    p.prefBase[pref] = Math.max(p.prefBase[pref] || 0, floorOf(S, pref));
    Sim.cache.touch(S);
    return { ok: true };
  }
  // 支部を1つ減らす（地盤の弱い県から）
  function removeBranch(S) {
    const p = ensure(S);
    const list = Object.keys(p.branchPrefs).filter(k => p.branchPrefs[k] > 0).sort((a, b) => (p.prefBase[a] || 0) - (p.prefBase[b] || 0));
    if (!list.length) return;
    p.branchPrefs[list[0]]--; if (!p.branchPrefs[list[0]]) delete p.branchPrefs[list[0]];
    p.branches = totalBranches(S); Sim.cache.touch(S);
  }
  // ほかの行動が P.branches を直接変えたときに、都道府県ごとの数を合わせる
  function sync(S) {
    const p = ensure(S);
    while (p.branches > totalBranches(S)) { const pick = suggestPref(S); if (!pick || !addBranch(S, pick).ok) break; }
    while (p.branches < totalBranches(S)) { const before = totalBranches(S); removeBranch(S); if (totalBranches(S) === before) break; p.branches = Math.min(p.branches, totalBranches(S)); }
    p.branches = totalBranches(S);
  }
  // 支部を置く県の候補（候補者の地元、有権者の多い順、まだ支部のない県）
  function suggestPref(S) {
    const homes = {}; for (const c of [...P(S).candidateList, ...P(S).legislators]) if (c.home) homes[c.home] = (homes[c.home] || 0) + 1;
    return [...prefs()].filter(x => branchesIn(S, x) < PREF_CAP_BRANCH).sort((a, b) => (branchesIn(S, a) - branchesIn(S, b)) || ((homes[b] || 0) - (homes[a] || 0)) || (voters(b) - voters(a)))[0];
  }
  const voters = pref => sum(Data.districts.filter(d => d.pref === pref).map(d => d.voters));

  // 重点地域。枠は 2 ＋ 支部15ごとに1（最大6）
  const slots = S => Math.min(6, 2 + Math.floor(totalBranches(S) / 15));
  const focusCost = S => sum(ensure(S).focus.map(f => FOCUS[f.kind]?.cost || 0));
  function setFocus(S, list) {
    const p = ensure(S);
    const clean = (list || []).filter(f => FOCUS[f.kind] && f.key).filter((f, i, a) => a.findIndex(x => x.kind === f.kind && x.key === f.key) === i);
    if (clean.length > slots(S)) return { ok: false, reason: `重点地域は${slots(S)}つまで` };
    p.focus = clean; Sim.cache.touch(S);
    return { ok: true };
  }
  const focusLabel = f => f.kind === "type" ? TYPE_NAME[f.key] : f.kind === "block" ? (Data.blocks[f.key]?.[0] || f.key) : f.key;

  // 月末：地盤が育つ・下がる。後援会も少しずつ弱まる
  function monthly(S) {
    const p = ensure(S);
    sync(S);
    const grow = {}; // pref -> 伸び
    const add = (pref, v) => grow[pref] = (grow[pref] || 0) + v;
    for (const f of p.focus) {
      if (f.kind === "pref") add(f.key, FOCUS.pref.grow);
      if (f.kind === "block") for (const x of prefs()) if (blockOf(x) === f.key) add(x, FOCUS.block.grow);
      if (f.kind === "type") p.typeBase[f.key] = clamp((p.typeBase[f.key] || 0) + FOCUS.type.grow, 0, 60);
      if (f.kind === "district") { p.districtBase[f.key] = clamp((p.districtBase[f.key] || 0) + FOCUS.district.grow, 0, 100); const d = Data.districts.find(x => x.id === f.key); if (d) add(d.pref, .5); }
    }
    for (const x of prefs()) {
      const fl = floorOf(S, x), b = branchesIn(S, x), gs = governorShare(S, x);
      let v = p.prefBase[x] || 0;
      // 支部と知事で支えられる地盤（支部1つで23、3つで69。知事は下限からさらに単独で+10まで、22.8）
      const keep = fl + b * 8 + (gs ? Data.TUNING.GOV_BASE_GROW_CAP * gs : 0);
      const rate = b * .8 + (gs ? Data.TUNING.GOV_BASE_GROW_RATE * gs : 0); // 支部と知事まわりの活動
      if (grow[x]) v += grow[x] + rate;                  // 重点の活動と、支部・知事の活動
      else if (v < keep) v = Math.min(keep, v + rate);   // 支えられる分まで育つ
      else v -= 1;                                       // 手を入れない県は、支えられる分まで下がる
      v = Math.max(fl, clamp(v, 0, 100));
      if (v > 0) p.prefBase[x] = Math.round(v * 10) / 10; else delete p.prefBase[x];
    }
    for (const k of Object.keys(p.typeBase)) if (!p.focus.some(f => f.kind === "type" && f.key === k)) p.typeBase[k] = Math.max(0, p.typeBase[k] - .5);
    for (const k of Object.keys(p.districtBase)) if (!p.focus.some(f => f.kind === "district" && f.key === k)) { p.districtBase[k] = Math.max(0, p.districtBase[k] - 1); if (!p.districtBase[k]) delete p.districtBase[k]; }
    for (const c of [...p.candidateList, ...p.legislators]) if (c.koenkai) c.koenkai = Math.max(0, c.koenkai - .5);
    Sim.cache.touch(S);
  }

  // 選挙区での自党の得票の倍率（衆院の選挙区、参院の選挙区の両方）
  function mult(S, d) {
    const p = ensure(S), ps = d.prefs || [d.pref];
    const pb = sum(ps.map(x => p.prefBase[x] || 0)) / Math.max(1, ps.length);
    const db = p.districtBase[d.id] || 0, tb = p.typeBase[d.type] || 0;
    return (1 + T().BASE_PREF_K * pb / 100) * (1 + T().BASE_DISTRICT_K * db / 100) * (1 + T().BASE_TYPE_K * tb / 100);
  }
  // 比例の得票の倍率（選挙区より弱く効く）
  function prMult(S, d) {
    const p = ensure(S);
    return 1 + T().BASE_PR_K * (p.prefBase[d.pref] || 0) / 100 + T().BASE_PR_K * .4 * (p.typeBase[d.type] || 0) / 100;
  }

  // 19.2 参院の全国比例への地盤の効き。衆院の比例の地盤の倍率を有権者数で平均し、超えた分の半分だけ効かせる
  function upperPrMult(S) {
    const ds = Data.districts, tv = sum(ds.map(d => d.voters)) || 1;
    const avg = sum(ds.map(d => d.voters * prMult(S, d))) / tv;
    return 1 + (avg - 1) / 2;
  }

  // 28.2 後援会：選挙区に立てた候補者の後援会を作る。その区では強く、同じ県のほかの区では半分効く。
  // 参院の選挙区に立てた候補者も作れる（19.2）
  function buildKoenkai(S, id) {
    const c = Sim.campaign.personById(S, id);
    const at = c?.district || c?.upperDistrict;
    if (!c || !at) return { ok: false, reason: "衆院・参院の選挙区に立てた候補者を選ぶ" };
    if (c.koenkaiAt && c.koenkaiAt !== at) c.koenkai = Math.round((c.koenkai || 0) / 2); // 区を移ると半分になる
    c.koenkaiAt = at; c.koenkai = clamp((c.koenkai || 0) + T().KOENKAI_GAIN, 0, 100);
    Sim.cache.touch(S);
    return { ok: true };
  }
  function koenkaiMult(S, c, d) {
    if (!c.koenkai || !c.koenkaiAt) return 1;
    const k = T().KOENKAI_K * c.koenkai / 100;
    if (c.koenkaiAt === d.id) return 1 + k;
    const at = Data.districts.find(x => x.id === c.koenkaiAt);
    // 後援会のある区の都道府県。参院の選挙区（都道府県名や合区）で作った場合はその県
    const atPrefs = at ? [at.pref] : (Data.prefTable.some(r => r[0] === c.koenkaiAt) ? [c.koenkaiAt]
      : (Data.upperDistricts.find(x => x.id === c.koenkaiAt)?.prefs || []));
    const here = d.prefs || [d.pref];
    return atPrefs.some(p => here.includes(p)) ? 1 + k / 2 : 1;
  }

  // 初めの支部の置き場所（自党の議員の区、候補者の地元、有権者の多い県）
  function initBranches(S, n) {
    const p = ensure(S); p.branchPrefs = {};
    const order = [];
    for (const m of p.legislators) { const d = Data.districts.find(x => x.id === m.district); if (d) order.push(d.pref); }
    for (const c of p.candidateList) if (c.home) order.push(c.home);
    order.push(...[...prefs()].sort((a, b) => voters(b) - voters(a)));
    for (const x of order) { if (totalBranches(S) >= n) break; if (branchesIn(S, x) === 0) p.branchPrefs[x] = 1; }
    p.branches = totalBranches(S);
    for (const x of Object.keys(p.branchPrefs)) p.prefBase[x] = floorOf(S, x);
  }

  Sim.stronghold = { FOCUS, TYPE_NAME, PREF_CAP_BRANCH, ensure, branchesIn, totalBranches, addBranch, removeBranch, sync, suggestPref, slots, focusCost, setFocus, focusLabel, monthly, mult, prMult, upperPrMult, buildKoenkai, koenkaiMult, initBranches, floorOf, governorOf, blockOf };
})();
