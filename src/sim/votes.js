"use strict";
// 仕様 9章 採決と各党の賛否
(() => {
  const { clamp, agreement, mirror } = Sim.util;
  const T = () => Data.TUNING;

  // 9.2 理想の値（看板の目標を考えない）
  function idealPlain(axes, lever) {
    const d = Data.levers[lever], half = (d.max - d.min) / 2;
    const diff = agreement(axes, d.v, d.w) - agreement(axes, mirror(d.v), d.w);
    return clamp(d.value + T().IDEAL_SPREAD * diff * half, d.min, d.max);
  }
  // 段階の刻みにそろえる
  function snap(lever, v) { const d = Data.levers[lever]; return clamp(d.min + Math.round((v - d.min) / d.step) * d.step, d.min, d.max); }
  // 看板の目標があればそれを理想の値にする
  function ideal(axes, lever, flagship) {
    const f = flagship && flagship.find(x => x.lever === lever);
    return f ? f.target : idealPlain(axes, lever);
  }
  // 法案が成立したときの水準の値
  function newValue(S, c) { const d = Data.levers[c.lever]; return clamp(S.levers[c.lever].value + c.steps * d.step, d.min, d.max); }

  // 9.2 法案の評価 policy(p, b)：-1〜1。p は {axes, flagship}
  function policyEval(S, p, bill) {
    if (bill.kind === "budget") return budgetEval(S, p, bill);
    if (!bill.changes || !bill.changes.length) return (agreement(p.axes, bill.vector, bill.weights) - .5) * 2;
    const gains = bill.changes.map(c => {
      const d = Data.levers[c.lever], cur = S.levers[c.lever].value, nv = newValue(S, c), id = ideal(p.axes, c.lever, p.flagship);
      const half = (d.max - d.min) / 2 || 1;
      return { g: (Math.abs(cur - id) - Math.abs(nv - id)) / (.25 * half), sal: S.levers[c.lever].salience };
    });
    const avg = gains.reduce((a, x) => a + (1 + x.sal) * x.g, 0) / gains.reduce((a, x) => a + 1 + x.sal, 0);
    const worst = Math.min(...gains.map(x => x.g));
    return clamp(gains.length > 1 ? avg - .3 * Math.max(0, -worst) : avg, -1, 1);
  }
  // 9.2 予算の評価
  function budgetEval(S, p, bill) {
    let num = 0, den = 0;
    for (const [k, pct] of Object.entries(bill.draft)) {
      const cat = Data.budgetCategories[k], size = S.fiscal.spend[k];
      const idealPct = clamp((agreement(p.axes, cat.v, cat.w) - .5) * 10, -5, 5);
      num += size * (1 - Math.abs(pct - idealPct) / 5); den += size;
    }
    return clamp((den ? num / den : .5) * 2 - 1, -1, 1);
  }

  // 4.8 看板政策の発表への反応：上げる向きと下げる向きのどちらに近いかで決める。
  // 法案の評価（9.2）は現在の値と理想の距離で決まるため、発表に使うと反応が±1に張り付き、
  // 自党の看板でも基盤が下がり支持率が動かない組み合わせが多かった
  function directionEval(axes, lever, dir) {
    const d = Data.levers[lever]; if (!d) return 0;
    return clamp(3 * (dir < 0 ? -1 : 1) * (agreement(axes, d.v, d.w) - agreement(axes, mirror(d.v), d.w)), -1, 1);
  }

  // 9.3 判定値
  function score(S, r, bill, { ignoreLocks = false } = {}) {
    const t = T(), gov = S.government;
    let s = t.VOTE_POLICY_WEIGHT * policyEval(S, r, bill);
    const sys = bill.systemKey && Data.systemBills[bill.systemKey];
    if (sys) {
      const stance = sys.house === "upper" ? r.upperStance : r.stance;
      // 多党制志向・二大政党制志向（stance）は選挙制度の法案にだけ効く
      s += t.VOTE_SYSTEM_WEIGHT * sys.e * (2 * stance - 1);
      // 議席への影響：成立した場合の見込みで、その党の議席が増えるか減るか
      if (sys.house === "lower" || sys.house === "upper") {
        const pv = Sim.cache.get(S, `sysImpact:${bill.systemKey}`, () => Sim.systems.preview(S, bill.systemKey, sys.house));
        const part = sys.house === "upper" ? pv.upper : pv.lower;
        const before = part.partiesBefore?.[r.id] || 0, after = part.partiesAfter?.[r.id] || 0;
        s += clamp((after - before) / Math.max(12, before), -.5, .5) * .4;
      }
      if (Sim.committees.isSystemKey(bill.systemKey)) s += clamp(Sim.committees.postDelta(S, bill.systemKey, r.id), -1, 1) * .45;
      if (sys.baseBias && r.base >= .7) s += sys.baseBias;
      if (sys.special && sys.special[r.id]) s += sys.special[r.id];
      // 7.3 R：定数を減らす法案で、議席が提出要件の2倍未満の党
      if (/quotaDown|upperQuotaDown/.test(bill.systemKey) && r.lower < 2 * Sim.bills.requirement(S, false).lower) s -= .15;
    }
    if (r.id !== "player" && (bill.sponsor === "player" || (bill.cosponsors || []).includes("player")))
      s += t.VOTE_FAV_WEIGHT * (Sim.state.favorability(S, r) - 50) / 50;
    if (bill.kind === "cabinet" || bill.kind === "budget" || bill.kind === "supplementary") {
      const inGov = gov.coalition.includes(r.id);
      const oppFirst = Sim.cabinet.oppositionFirst(S);
      s += inGov ? t.VOTE_RULING : r.id === oppFirst ? t.VOTE_OPP_FIRST : t.VOTE_OPP_OTHER;
      if (gov.outside.includes(r.id)) s += t.VOTE_RULING / 2;
    }
    // S：看板政策の目標に近づけるか
    { const matched = (r.flagship || []).filter(f => (bill.changes || []).some(x => x.lever === f.lever));
      for (const f of matched) { const c = bill.changes.find(x => x.lever === f.lever);
        const cur = S.levers[c.lever].value, nv = newValue(S, c);
        s += (.3 / matched.length) * (Math.abs(nv - f.target) < Math.abs(cur - f.target) ? 1 : Math.abs(nv - f.target) > Math.abs(cur - f.target) ? -1 : 0); } } // 理想値経由で既に入るため二重に数えない（看板2つでも合計0.3まで）
    // 所管の閣法への他党の判定値に、担当大臣の政策の能力で (policy − 5) × 0.01（26.5）
    const bm = Sim.cabinet.billMinister(S, bill);
    if (bm && r.id !== bm.party) s += (bm.policy - 5) * .01;
    if (!ignoreLocks) { if (bill.locked?.[r.id] === "yes") s += 1; if (bill.locked?.[r.id] === "no") s -= 1; }
    s += Math.min(.09, .03 * (bill.cosponsors || []).length);
    return s;
  }
  const attitude = s => s >= T().ATTITUDE ? "yes" : s <= -T().ATTITUDE ? "no" : "abstain";

  // 9.3 採決。house: "lower"/"upper"。統一会派（27.3）は議席で重み付けした判定値で同じ態度をとる。
  function tally(S, bill, house, { dry = false } = {}) {
    const seatsOf = p => house === "upper" ? p.upperA + p.upperB : p.lower;
    const res = { yes: 0, no: 0, abstain: 0, parties: {}, defectors: 0 };
    const scores = {};
    for (const id of Sim.state.rivals(S)) scores[id] = score(S, S.parties[id], bill);
    // 統一会派
    for (const id of Object.keys(scores)) {
      const p = S.parties[id];
      if (p.bloc && scores[p.bloc] !== undefined && p.bloc !== "player") {
        const q = S.parties[p.bloc], a = seatsOf(p) + 1, b = seatsOf(q) + 1;
        scores[id] = (scores[id] * a + score(S, q, bill) * b) / (a + b);
      }
    }
    for (const id of Object.keys(scores)) {
      const p = S.parties[id], seats = seatsOf(p);
      let att = (bill.sponsor === id || (bill.cosponsors || []).includes(id)) ? "yes" : attitude(scores[id]);
      // 11.6 他党が約束を破る
      if (!dry && bill.locked?.[id] === "yes" && att === "yes" && bill.sponsor !== id) {
        const bare = score(S, p, bill, { ignoreLocks: true });
        if (bare < -.5 && Sim.rng.chance(S, Sim.state.rules(S).breakChance)) { att = attitude(bare); bill.brokenBy = id; }
      }
      res.parties[id] = { att, seats, score: scores[id] };
      res[att] += seats;
    }
    // 自党
    const me = S.parties.player, mine = seatsOf(me);
    if (mine > 0) {
      const pv = bill.playerVote || "abstain";
      let def = 0;
      if (!dry && pv !== "abstain") def = Sim.people.defectors(S, bill, house, pv);
      res[pv] += mine - def; if (def) { res[pv === "yes" ? "no" : "yes"] += def; res.defectors = def; }
      res.parties.player = { att: pv, seats: mine };
    }
    res.passed = res.yes > res.no;
    return res;
  }

  // 11.4 pivot：自党の票で可否が変わるか（衆院か参院のどちらか）
  function pivot(S, bill) {
    const me = S.parties.player;
    if (!bill) return .3;
    if (me.lower + me.upperA + me.upperB === 0) return .2;
    for (const house of ["lower", "upper"]) {
      const mine = house === "upper" ? me.upperA + me.upperB : me.lower;
      if (!mine) continue;
      const t = tally(S, { ...bill, playerVote: "abstain" }, house, { dry: true });
      if ((t.yes <= t.no && t.yes + mine > t.no) || (t.yes > t.no && t.yes <= t.no + mine)) return 1;
    }
    return .3;
  }

  Sim.votes = { idealPlain, ideal, snap, newValue, policyEval, directionEval, budgetEval, score, attitude, tally, pivot };
})();
