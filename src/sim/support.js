"use strict";
// 仕様 4.7、5章 支持率は有権者が党を選んだ結果として求める。
// 固定層・浮動層・無関心層（年代ごと）。行動は認知度・信頼・組織・最近の評価を動かし、
// 支持率そのものは直接増減させない。全党＋支持なし＝100%。
(() => {
  const { clamp, sum } = Sim.util;
  const SEG_FIXED = [.20, .27, .36, .44, .46];   // 年代ごとの固定層の割合（全体で約35%）
  const SEG_FLOAT = [.48, .44, .40, .34, .32];   // 浮動層（全体で約40%）。残りが無関心層（約25%）
  const REVIEW = .25;                            // 浮動層が毎月見直す割合
  const TEMP = .55;                              // 選択のばらつき
  const aliveIds = S => S.order.filter(id => S.parties[id] && S.parties[id].alive);
  const seats = p => p.lower + p.upperA + p.upperB;

  function ensurePartyFields(S, p) {
    // 無所属・その他は政党ではなく寄せ集めなので、党としての認知度・信頼・組織・基盤を持たない。
    // 持たせると中道の位置と地方議員の数で浮動層を集め、基礎評価が消えたあとに膨らむ
    if (p.trustVal === undefined) p.trustVal = p.id === "player" ? S.player.trust : p.independent ? 38 : clamp(42 + (p.organized ? 10 : 0) + seats(p) / 12, 30, 68);
    if (p.awareness === undefined) p.awareness = p.independent ? 12 : clamp(18 + Math.sqrt(seats(p)) * 5 + p.support * 1.2, 8, 97);
    if (!Array.isArray(p.recentEval)) p.recentEval = S.segments.map(() => clamp(+p.recentEval || 0, -1.2, 1.2));
    if (!Array.isArray(p.manifesto)) p.manifesto = [...(p.id === "player" && S.player.manifesto ? S.player.manifesto : p.axes)];
    if (!Array.isArray(p.anchorAxes)) p.anchorAxes = [...p.manifesto];
    if (p.manifestoAt === undefined) p.manifestoAt = p.id === "player" ? S.player.manifestoAt : null;
    if (!Array.isArray(p.manifestoHistory)) p.manifestoHistory = [];
    if (!Array.isArray(p.bases)) p.bases = p.id === "player" ? (S.player.bases || []) : p.independent ? [] : Sim.supporters.basesForAxes(p.axes);
    if (p.independent) p.bases = [];
    if (p.id === "player") { if (S.player.manifesto && S.player.manifesto !== p.manifesto && p.manifestoAt === null) p.manifesto = S.player.manifesto; else S.player.manifesto = p.manifesto; p.bases = S.player.bases || p.bases; }
    if (p.calib === undefined) p.calib = 0;
    if (p.calib0 === undefined) p.calib0 = p.calib; // 基礎評価は決めた期間で直線的に消す（monthly）
    if (p.pollBias === undefined) p.pollBias = 0;
  }
  // 組織の届き方 0〜1。地方組織（地方議員・支部・知事・首長を含む localPower）を
  // 構造の分として一度だけ数え、基盤は年代への上乗せとして別に数える。
  // 地方議員・支部・基盤をそれぞれ重ねて足さない。党員は人の分として小さい上限で数える
  function orgReach(S, p, seg) {
    ensurePartyFields(S, p);
    if (p.independent) return 0; // 寄せ集めの地方議員は政党の組織ではない
    let v = clamp((p.local?.localPower || 0) / 100, 0, 1) * .75;
    const bonus = seg ? Sim.supporters.segmentBonus(S, seg, p.id)
      : sum(S.segments.map(g => g.w * Sim.supporters.segmentBonus(S, g, p.id)));
    v += clamp(bonus / .06, 0, 1) * .25; // 基盤の年代上乗せは最大.06（4.8）
    if (p.id === "player") v += Math.min(.05, S.player.members / 4000000);
    return clamp(v, 0, 1);
  }
  const AXW = [1, 1, 1, 1, .3];
  const wDist = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + AXW[i] * (x - b[i]) ** 2, 0) / .86);
  function manifestoWeight(S, p) {
    const soon = S.schedule.wind || (S.schedule.lowerElection - S.t <= 3);
    // 未修正の党も、結党時（t=0）の公約として古くなる。修正で重みが戻る分は
    // 変えた幅で決まる（manifestoBoost）ので、小さな修正をくり返しても最大にはならない
    const boost = p.manifestoBoost ?? 1;
    let a = soon ? .35 : .15 + .20 * boost * Math.exp(-Math.max(0, S.t - (p.manifestoAt ?? 0)) / 10);
    const M = S.supportModel;
    if (M?.migratedAt !== null && M?.migratedAt !== undefined && S.t - M.migratedAt < 12) a *= .3 + .7 * (S.t - M.migratedAt) / 12;
    return a;
  }
  function flagshipTerm(S, seg, p) {
    let v = 0;
    for (const f of p.flagship || []) { const d = Data.levers[f.lever]; if (!d) continue;
      const ideal = Sim.votes.idealPlain(seg.v, f.lever), range = (d.max - d.min) || 1;
      const gap = Math.abs(f.target - ideal) / range;
      v += (S.levers[f.lever]?.salience ?? .5) * (.10 * Math.max(0, 1 - gap * 2) - .16 * Math.min(1, gap));
    }
    return clamp(v, -.35, .25);
  }
  const recentOf = (p, i) => Array.isArray(p.recentEval) ? clamp(p.recentEval[i] || 0, -1.2, 1.2) : clamp(p.recentEval || 0, -1.2, 1.2);
  function addRecent(S, id, deltas, segIndex, rec) {
    const p = S.parties[id]; if (!p) return; ensurePartyFields(S, p);
    const list = segIndex === undefined ? deltas : S.segments.map((_, i) => i === segIndex ? deltas[0] : 0);
    list.forEach((d, i) => { if (!d) return; const next = clamp((p.recentEval[i] || 0) + d, -1.2, 1.2);
      if (rec) { rec.recentEval = rec.recentEval || []; rec.recentEval[i] = (rec.recentEval[i] || 0) + next - p.recentEval[i]; }
      p.recentEval[i] = next; });
  }
  // 自党の認知度は注目から求める。画面の表示もこの関数を使う
  const playerAwareness = S => clamp(24 + S.player.attention * .45, 5, 80);
  function govEval(S, id) {
    const g = S.government; if (!g || !g.coalition.includes(id)) return 0;
    // 景気は内閣支持率（cabinet.monthlyCoalition）に効く。ここでも足すと二重になる
    const k = g.pm === id ? 1 : .55;
    return k * ((g.approval ?? 45) - 45) / 90;
  }
  // ぶれ D（4.2）。画面・罰・見込みで同じ式を使う
  const driftOf = p => Sim.util.vecDist(p.axes, p.manifesto || p.axes) / Math.sqrt(5);
  // 要素ごとの評価値。画面の内訳にも使う
  function components(S, seg, p) {
    ensurePartyFields(S, p);
    const a = manifestoWeight(S, p);
    const awareBase0 = p.id === "player" ? playerAwareness(S) : p.awareness;
    const manifestoPart = -a * wDist(p.manifesto, seg.v) / 30;
    // ぶれの罰は、公約を有権者へ寄せて得る分（重み/30）より小さくならない傾きにする。
    // 公約を路線へ寄せて罰を消すだけでは、公約側の評価は路線の評価を超えない
    const driftPart = -clamp(driftOf(p) - 3, 0, 42) / 100 * clamp(awareBase0 / 60, .15, 1);
    const flagshipPart = flagshipTerm(S, seg, p);
    const policy = -(1 - a) * wDist(p.axes, seg.v) / 30; // 政策の近さは路線の分だけ。公約・看板は別項目
    const trust = ((p.id === "player" ? S.player.trust : p.trustVal) - 50) / 55;
    const awareBase = p.id === "player" ? playerAwareness(S) : p.awareness;
    const awareness = Math.log(Math.max(4, awareBase) / 45) * .85;
    const org = orgReach(S, p, seg) * .9;
    const gov = govEval(S, p.id);
    const recent = recentOf(p, S.segments.indexOf(seg));
    // 活動の傾向（4.6）：SNS型は若い年代に、地域型は高い年代に届く
    const style = p.id === "player" ? .18 * ((S.player.style ?? 50) - 50) / 50 * (seg.sns || 0) : 0;
    const parts = { policy, manifesto: manifestoPart + driftPart, flagship: flagshipPart, trust, awareness, org, gov, recent, style, calib: p.calib || 0 };
    return { ...parts, total: sum(Object.values(parts)) };
  }
  const noneUtility = S => .45 - (S.schedule.wind ? .12 : 0);

  function init(S, opts = {}) {
    const ids = aliveIds(S);
    for (const id of ids) ensurePartyFields(S, S.parties[id]);
    const rawTotal = sum(ids.map(id => Math.max(0, S.parties[id].support))) || 1;
    const partyTotal = opts.partyTotal ?? 60; // 支持なし40%
    const target = {}; for (const id of ids) target[id] = Math.max(.05, S.parties[id].support) / rawTotal * partyTotal;
    // 固定層の総量は年代の割合から決まる（約35pt）。党ごとの固定の割合は組織と議席で決める
    const segFixedPts = S.segments.map((g, i) => g.w * SEG_FIXED[i] * 100);
    const fixedTotalPts = sum(segFixedPts);
    const fixedWant = {};
    for (const id of ids) {
      const p = S.parties[id];
      const ratio = id === "player" ? .22 : clamp(.45 + (p.organized ? .22 : 0) + Math.min(.18, seats(p) / 900), .4, .82);
      fixedWant[id] = target[id] * ratio;
    }
    const fw = sum(ids.map(id => fixedWant[id])) || 1;
    for (const id of ids) fixedWant[id] *= fixedTotalPts / fw;
    for (const id of ids) fixedWant[id] = Math.min(fixedWant[id], target[id] * .92);
    // 年代×党の固定層を、行（年代の固定総量）と列（党の固定総量）に合うよう配る
    const fixed = S.segments.map((g, i) => {
      const row = {};
      for (const id of ids) row[id] = fixedWant[id] * (g.w * SEG_FIXED[i]) * (1.25 - Sim.util.vecDist(S.parties[id].axes, g.v) / 160);
      return row;
    });
    for (let it = 0; it < 60; it++) {
      S.segments.forEach((g, i) => { const t = sum(ids.map(id => fixed[i][id])) || 1; for (const id of ids) fixed[i][id] *= segFixedPts[i] / t; });
      for (const id of ids) { const t = sum(fixed.map(r => r[id])) || 1; const want = Math.min(fixedWant[id], target[id] * .92); for (let i = 0; i < fixed.length; i++) fixed[i][id] *= want / t; }
    }
    // 浮動層：残りを年代へ配り、支持なしで埋める
    const floating = S.segments.map((g, i) => {
      const floatPts = g.w * SEG_FLOAT[i] * 100, row = {};
      let used = 0;
      for (const id of ids) {
        const rest = Math.max(0, target[id] - sum(fixed.map(r => r[id])));
        row[id] = rest * (g.w * SEG_FLOAT[i]) * (1.25 - Sim.util.vecDist(S.parties[id].axes, g.v) / 160) / Math.max(.01, sum(S.segments.map((h, j) => h.w * SEG_FLOAT[j])));
        used += row[id];
      }
      row.none = Math.max(0, floatPts - used);
      const t = sum(Object.values(row)) || 1;
      for (const k of Object.keys(row)) row[k] /= t;
      return row;
    });
    S.supportModel = { fixed, floating, none: 100 - partyTotal, pollNone: 100 - partyTotal, pollNoneBias: 0,
      prev: {}, flows: null, factors: null, segSupport: {}, rivalNotes: [], migratedAt: opts.migrated ? S.t : null,
      calibAt: S.t, calibMonths: opts.migrated ? 12 : 36, reviewed: { t: S.t, frac: 0 }, defer: 0, pendingReview: 0 };
    recompute(S, { poll: true });
    // 初期の浮動層の分布に合うよう、党ごとの基礎評価を合わせる（移行時は12か月で消す）
    for (let it = 0; it < 24; it++) {
      const want = {};
      for (const id of ids) want[id] = sum(S.segments.map((g, i) => g.w * SEG_FLOAT[i] * 100 * floating[i][id]));
      const got = floatingChoice(S);
      let maxErr = 0;
      for (const id of ids) {
        const err = Math.log(Math.max(.01, want[id]) / Math.max(.01, got[id] || .01));
        maxErr = Math.max(maxErr, Math.abs(err));
        S.parties[id].calib = clamp((S.parties[id].calib || 0) + err * TEMP * .7, -1.6, 1.6);
      }
      if (maxErr < .02) break;
    }
    for (const id of ids) S.parties[id].calib0 = S.parties[id].calib;
    recompute(S, { poll: true });
    S.supportModel.prev = Object.fromEntries(ids.map(id => [id, S.parties[id].support]));
    S.supportModel.prevNone = S.supportModel.none;
    return S.supportModel;
  }
  function ensure(S) { if (!S.supportModel || !S.supportModel.fixed) init(S, { migrated: true }); return S.supportModel; }
  // 浮動層が選び直したらどうなるか（党ごとのpt）
  function floatingChoice(S) {
    const ids = aliveIds(S), out = { none: 0 };
    for (const id of ids) out[id] = 0;
    S.segments.forEach((g, i) => {
      const shareSum = sum(Object.values(S.supportModel?.floating[i] || {})) || 1;
      const floatPts = g.w * SEG_FLOAT[i] * 100 * shareSum;
      const us = ids.map(id => components(S, g, S.parties[id]).total + ((S.supportModel?.floating[i]?.[id] || 0) > .02 ? .12 : 0));
      const un = noneUtility(S);
      const exps = us.map(u => Math.exp(clamp(u / TEMP, -12, 12)));
      const en = Math.exp(clamp(un / TEMP, -12, 12));
      const den = en + sum(exps);
      ids.forEach((id, j) => { out[id] += floatPts * exps[j] / den; });
      out.none += floatPts * en / den;
    });
    return out;
  }
  function recompute(S, opts = {}) {
    const M = S.supportModel; if (!M) return;
    const ids = aliveIds(S);
    for (const id of ids) {
      const p = S.parties[id]; ensurePartyFields(S, p);
      let fixedPts = 0, floatPts = 0;
      S.segments.forEach((g, i) => {
        fixedPts += M.fixed[i][id] || 0;
        floatPts += g.w * SEG_FLOAT[i] * 100 * (M.floating[i][id] || 0);
      });
      p.fixedSupport = fixedPts; p.floatSupport = floatPts;
      p.support = fixedPts + floatPts;
      // 得票見込み：固定層は投票率が高く、浮動層は中くらい。支持なしは分母に入らない
      p.voteWeight = fixedPts * .92 + floatPts * .68;
    }
    const tw = sum(ids.map(id => S.parties[id].voteWeight)) || 1;
    for (const id of ids) { const p = S.parties[id];
      p.voteForecast = p.forecastOverride ?? (p.voteWeight / tw * 100);
      if (p.forecastOverride !== undefined && p.forecastOverride !== null) { p.support = p.forecastOverride * .6; p.fixedSupport = p.forecastOverride * .35; p.floatSupport = p.forecastOverride * .25; }
    }
    // 自党の認知度は注目から求める値にそろえる（画面の2値が食い違わない）
    if (S.parties.player) S.parties.player.awareness = playerAwareness(S);
    M.none = 100 - sum(ids.map(id => S.parties[id].support));
    M.segSupport = {};
    S.segments.forEach((g, i) => {
      const segPts = g.w * 100;
      M.segSupport[g.name] = ((M.fixed[i].player || 0) + g.w * SEG_FLOAT[i] * 100 * (M.floating[i].player || 0)) / segPts * 100;
    });
    if (opts.poll) updatePoll(S); else refreshPoll(S);
    M.factors = playerFactors(S);
  }
  function updatePoll(S) {
    const M = S.supportModel, ids = aliveIds(S);
    let total = 0;
    for (const id of ids) {
      const p = S.parties[id];
      const sd = Math.sqrt(Math.max(.1, p.support) * (100 - Math.min(99, p.support)) / 711); // 20%で±1.5ptほど
      p.pollBias = clamp((p.pollBias || 0) * .6 + Sim.rng.range(S, -sd, sd) * .8, -3, 3);
      p.pollSupport = Math.max(0, p.support + p.pollBias);
      total += p.pollSupport;
    }
    const noneSd = Math.sqrt(Math.max(1, M.none) * (100 - M.none) / 711);
    M.pollNoneBias = Sim.rng.range(S, -noneSd, noneSd) * .5;
    M.pollNone = Math.max(0, M.none + M.pollNoneBias);
    const scale = 100 / Math.max(1, total + M.pollNone);
    for (const id of ids) S.parties[id].pollSupport *= scale;
    M.pollNone *= scale;
  }
  // 調査の偏りは月ごとに引き直し、真の支持率が動いたら調査の値も同じ偏りで追随する。
  // 行動のあとに見出しの調査値が古いままにならない
  function refreshPoll(S) {
    const M = S.supportModel; if (!M) return;
    const ids = aliveIds(S); let total = 0;
    for (const id of ids) { const p = S.parties[id]; p.pollSupport = Math.max(0, p.support + (p.pollBias || 0)); total += p.pollSupport; }
    M.pollNone = Math.max(0, M.none + (M.pollNoneBias || 0));
    const scale = 100 / Math.max(1, total + M.pollNone);
    for (const id of ids) S.parties[id].pollSupport *= scale;
    M.pollNone *= scale;
  }
  function playerFactors(S) {
    const me = S.parties.player; if (!me) return null;
    const keys = ["policy", "manifesto", "flagship", "trust", "awareness", "org", "gov", "recent", "style", "calib"];
    const avg = Object.fromEntries(keys.map(k => [k, 0]));
    for (const g of S.segments) { const c = components(S, g, me); for (const k of keys) avg[k] += g.w * c[k]; }
    // 評価値1あたりの支持率の動きの目安で、ptに直す
    const k = Math.max(.15, (me.floatSupport || 0) * (1 - (me.floatSupport || 0) / 45) / TEMP);
    const pts = Object.fromEntries(keys.map(key => [key, avg[key] * k]));
    return { fixed: me.fixedSupport || 0, floating: me.floatSupport || 0, pts,
      awareness: playerAwareness(S) };
  }
  // 行動・事件の効き。支持率ではなく、最近の評価・信頼・認知度を動かす。
  // delta は「以前の形で支持率が動いていたpt」の目安。
  function shock(S, id, delta, opts = {}) {
    const M = ensure(S), p = S.parties[id]; if (!p || !p.alive || !delta) return 0;
    ensurePartyFields(S, p);
    const before = p.support;
    const rec = opts.record || null;
    const set = (obj, key, next) => { if (rec) rec[key] = (rec[key] || 0) + (next - obj[key]); obj[key] = next; };
    addRecent(S, id, opts.segDeltas || S.segments.map(() => delta * .32), undefined, rec);
    if (id !== "player") set(p, "trustVal", clamp(p.trustVal + delta * 2.2, 5, 95));
    set(p, "awareness", clamp(p.awareness + (delta > 0 ? delta * 2.5 : -delta * .5), 5, 97));
    if (id === "player") set(S.player, "attention", clamp(S.player.attention + delta * 2, 0, 100));
    review(S, opts.review ?? .22, { force: !!opts.force });
    return p.support - before;
  }
  // shock で記録した分をそのまま戻す（法案の取り下げ）。認知度や注目が残らない
  function unshock(S, id, rec) {
    const p = S.parties[id]; if (!p || !rec) return;
    ensurePartyFields(S, p);
    if (Array.isArray(rec.recentEval)) addRecent(S, id, rec.recentEval.map(x => -(x || 0)));
    else if (rec.recentEval) addRecent(S, id, S.segments.map(() => -rec.recentEval));
    if (rec.trustVal && id !== "player") p.trustVal = clamp(p.trustVal - rec.trustVal, 5, 95);
    if (rec.awareness) p.awareness = clamp(p.awareness - rec.awareness, 5, 97);
    if (rec.attention && id === "player") S.player.attention = clamp(S.player.attention - rec.attention, 0, 100);
    review(S, .5, { force: true });
  }
  // 浮動層の見直しは1か月で25%ほど（選挙が近い月は38%）まで。
  // 行動・法案・事件で何度呼ばれても、その月の累計が上限を超えない。
  // 月末の見直しは、終わった月の残り分だけを行う（opts.month）
  const reviewCap = S => (S.schedule.wind || S.schedule.lowerElection - S.t <= 2) ? .38 : REVIEW;
  function review(S, rate = REVIEW, opts = {}) {
    const M = ensure(S), ids = aliveIds(S);
    if (M.defer > 0) { M.pendingReview = Math.max(M.pendingReview || 0, rate); recompute(S); return 0; }
    const month = opts.month ?? S.t;
    if (!M.reviewed || M.reviewed.t !== month) M.reviewed = { t: month, frac: 0 };
    const cap = reviewCap(S), used = M.reviewed.frac;
    // force は取り下げの取り消し用。すでに見直した有権者が戻る分なので上限に数えない
    const eff = opts.force ? rate : Math.min(rate, Math.max(0, (cap - used) / Math.max(.01, 1 - used)));
    if (eff <= 0) { recompute(S); return 0; }
    if (!opts.force) M.reviewed.frac = used + (1 - used) * eff;
    S.segments.forEach((g, i) => {
      const shareSum = sum(Object.values(M.floating[i])) || 1; // 固定層との移し替えで浮動層の総量は変わる
      const us = ids.map(id => components(S, g, S.parties[id]).total + (M.floating[i][id] > .02 ? .12 : 0)); // 慣性
      const exps = us.map(u => Math.exp(clamp(u / TEMP, -12, 12)));
      const en = Math.exp(clamp(noneUtility(S) / TEMP, -12, 12));
      const den = en + sum(exps);
      const next = { none: en / den * shareSum };
      ids.forEach((id, j) => { next[id] = exps[j] / den * shareSum; });
      for (const k of [...ids, "none"]) M.floating[i][k] = (1 - eff) * (M.floating[i][k] || 0) + eff * (next[k] || 0);
    });
    recompute(S);
    return eff;
  }
  // 行動の逓減・くり返し倍率を掛ける前に浮動層が選び直さないよう、見直しを後へ回す
  function beginDefer(S) { const M = ensure(S); M.defer = (M.defer || 0) + 1; }
  function endDefer(S) {
    const M = ensure(S); M.defer = Math.max(0, (M.defer || 0) - 1);
    if (M.defer === 0 && M.pendingReview > 0) { const r = M.pendingReview; M.pendingReview = 0; review(S, r); }
    else recompute(S);
  }
  // 固定層の育ちと細り。浮動層で選び続ける人が少しずつ固定層へ移り、
  // 信頼が低い・路線が離れた党では固定層が浮動層へ戻る。
  function fixedDrift(S) {
    const M = ensure(S), ids = aliveIds(S);
    S.segments.forEach((g, i) => {
      const denom = g.w * SEG_FLOAT[i] * 100 || 1;
      for (const id of ids) {
        const p = S.parties[id];
        const floatPts = denom * (M.floating[i][id] || 0);
        const org = orgReach(S, p, g);
        const baseNear = Sim.supporters.segmentBonus(S, g, id);
        const gain = Math.min(floatPts, floatPts * (.0008 + org * .0035 + baseNear * .03));
        const trust = p.id === "player" ? S.player.trust : p.trustVal;
        const dist = wDist(p.anchorAxes || p.axes, g.v);
        let lossRate = .0032 + Math.max(0, 42 - trust) / 4000 + Math.max(0, dist - 62) / 8000 + Math.max(0, -recentOf(p, i)) * .01 + Math.max(0, .02 - baseNear) * .02;
        if (p.organized && Sim.util.ym(S.t).m === 1) lossRate += .0015; // 組織票の高齢化
        const loss = Math.min(M.fixed[i][id] || 0, (M.fixed[i][id] || 0) * lossRate);
        const delta = gain - loss;
        M.fixed[i][id] = (M.fixed[i][id] || 0) + delta;
        // 移った分だけ浮動層の総量が減り／増える。再正規化すると有権者が増減するのでしない
        M.floating[i][id] = Math.max(0, (M.floating[i][id] || 0) - delta / denom);
      }
    });
  }
  function monthly(S) {
    const M = ensure(S), ids = aliveIds(S);
    for (const id of ids) delete S.parties[id].forecastOverride;
    M.prev = Object.fromEntries(ids.map(id => [id, S.parties[id].support]));
    M.prevNone = M.none;
    // 他党の活動：認知度は議席の水準へ寄り、信頼と最近の評価は少しずつ動く。理由は報告に出す
    M.rivalNotes = [];
    for (const id of ids) {
      const p = S.parties[id]; ensurePartyFields(S, p);
      const baseAware = p.independent ? 12 : clamp(18 + Math.sqrt(seats(p)) * 5 + p.support * 1.2, 8, 97);
      if (id !== "player") {
        const dAware = (baseAware - p.awareness) * .06 + Sim.rng.range(S, -.6, .9);
        p.awareness = clamp(p.awareness + dAware, 5, 97);
        const dTrust = (50 - p.trustVal) * .012 + Sim.rng.range(S, -.5, .5);
        p.trustVal = clamp(p.trustVal + dTrust, 5, 95);
        if (Math.abs(dTrust) > .75 || Math.abs(dAware) > 1.6)
          M.rivalNotes.push({ party: id, trust: dTrust, awareness: dAware });
      }
      p.recentEval = p.recentEval.map(x => x * .82);
      // 基礎評価は直線的に消える。移行時は12か月、新規開始は36か月で0になる
      if (M.calibAt === undefined) { M.calibAt = M.migratedAt ?? S.t; M.calibMonths = M.migratedAt != null ? 12 : 36; }
      const left = clamp(1 - Math.max(0, S.t - M.calibAt) / (M.calibMonths || 36), 0, 1);
      p.calib = (p.calib0 ?? p.calib ?? 0) * left;
    }
    fixedDrift(S);
    // 月末の見直しは、終わった月（t-1）の上限までの残り分
    review(S, reviewCap(S), { month: S.t - 1 });
    recompute(S, { poll: true });
    // 前月からの流れ
    const deltas = ids.map(id => ({ id, d: S.parties[id].support - (M.prev[id] || 0) })).sort((a, b) => b.d - a.d);
    M.flows = { gain: deltas[0], lose: deltas[deltas.length - 1],
      player: S.parties.player.support - (M.prev.player || 0), none: M.none - (M.prevNone ?? M.none) };
    if (M.rivalNotes.length) {
      const n = M.rivalNotes.sort((a, b) => Math.abs(b.trust) + Math.abs(b.awareness) / 3 - Math.abs(a.trust) - Math.abs(a.awareness) / 3)[0];
      S.log.push({ type: "rivalSupportNote", party: n.party, trust: n.trust, awareness: n.awareness });
    }
  }
  // 政界再編：固定層と浮動層の分布を移す
  function transfer(S, from, to, frac) {
    const M = ensure(S);
    S.segments.forEach((g, i) => {
      const f = (M.fixed[i][from] || 0) * frac;
      M.fixed[i][from] -= f; M.fixed[i][to] = (M.fixed[i][to] || 0) + f;
      const fl = (M.floating[i][from] || 0) * frac;
      M.floating[i][from] -= fl; M.floating[i][to] = (M.floating[i][to] || 0) + fl;
    });
    recompute(S);
  }
  function register(S, id, fromId, frac) {
    const M = ensure(S), p = S.parties[id]; ensurePartyFields(S, p);
    S.segments.forEach((g, i) => { if (M.fixed[i][id] === undefined) M.fixed[i][id] = 0; if (M.floating[i][id] === undefined) M.floating[i][id] = 0; });
    if (fromId && frac) transfer(S, fromId, id, frac);
    else recompute(S);
  }
  function remove(S, id, toId) {
    const M = ensure(S);
    const to = toId && S.parties[toId] && toId !== id ? toId : null;
    const ids = aliveIds(S).filter(x => x !== id);
    S.segments.forEach((g, i) => {
      const denom = g.w * SEG_FLOAT[i] * 100 || 1;
      const fixedFrom = M.fixed[i][id] || 0, floatShare = M.floating[i][id] || 0;
      // 合流では固定層の82%が移る。残りの固定層と浮動層は選び直す（評価値で配る）。
      // どちらでも有権者の総量は保たれる
      if (to) M.fixed[i][to] = (M.fixed[i][to] || 0) + fixedFrom * .82;
      const leavers = (to ? fixedFrom * .18 : fixedFrom) + denom * floatShare;
      const us = ids.map(x => components(S, g, S.parties[x]).total);
      const exps = us.map(u => Math.exp(clamp(u / TEMP, -12, 12)));
      const en = Math.exp(clamp(noneUtility(S) / TEMP, -12, 12));
      const den = en + sum(exps) || 1;
      ids.forEach((x, j) => { M.floating[i][x] = (M.floating[i][x] || 0) + leavers / denom * exps[j] / den; });
      M.floating[i].none = (M.floating[i].none || 0) + leavers / denom * en / den;
      delete M.fixed[i][id]; delete M.floating[i][id];
    });
    if (S.parties[id]) { S.parties[id].support = 0; S.parties[id].fixedSupport = 0; S.parties[id].floatSupport = 0; S.parties[id].pollSupport = 0; }
    recompute(S);
  }
  // 選挙のあと：勝った党は認知度と固定層が少し育つ。支持率そのものは動かさない
  function afterElection(S, shares) {
    const M = ensure(S);
    for (const [id, share] of Object.entries(shares || {})) {
      const p = S.parties[id]; if (!p || !p.alive) continue;
      ensurePartyFields(S, p);
      p.awareness = clamp(p.awareness + Math.min(6, share / 6), 5, 97);
      addRecent(S, id, S.segments.map(() => clamp((share - (p.voteForecast || share)) / 60, -.25, .35)));
    }
    recompute(S);
  }
  // 測定・テスト用：得票見込みを直接置く（月末の計算で消える）
  function override(S, id, forecast) { ensure(S); const p = S.parties[id]; p.forecastOverride = forecast; recompute(S); }
  Sim.supportModel = { playerAwareness, addRecent, recentOf, manifestoWeight, wDist, driftOf, override, SEG_FIXED, SEG_FLOAT, REVIEW, reviewCap, init, ensure, monthly, review, beginDefer, endDefer, recompute, refreshPoll, shock, unshock, transfer, register, remove, afterElection, components, orgReach };
})();
