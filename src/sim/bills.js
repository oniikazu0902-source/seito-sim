"use strict";
// 仕様 7章 政策の水準と法案、7.6 提出と審議、19.5 衆院の優越、20.1 発議
(() => {
  const { clamp, mirror } = Sim.util;
  const leverName = id => Data.levers[id].name;

  // 7.6 提出要件（国会法56条。人数で固定、改正法案で変わる）
  function requirement(S, budget) {
    const k = S.submitReqScale || 1;
    return { lower: Math.round((budget ? 50 : 20) * k), upper: Math.round((budget ? 20 : 10) * k) };
  }
  const needsBudget = bill => (bill.changes || []).some(c => Data.levers[c.lever].budget !== 0);
  function seatsFor(S, ids, house) { return ids.reduce((a, id) => { const p = S.parties[id]; return a + (p ? (house === "upper" ? p.upperA + p.upperB : p.lower) : 0); }, 0); }
  // どちらの院で要件を満たすか。満たさなければ null
  function firstHouse(S, bill, extra = []) {
    if (["cabinet", "budget", "supplementary"].includes(bill.kind)) return "lower";
    const req = bill.kind === "amendment" ? { lower: 100, upper: 50 } : requirement(S, needsBudget(bill));
    const ids = [bill.sponsor, ...(bill.cosponsors || []), ...extra];
    if (seatsFor(S, ids, "lower") >= req.lower) return "lower";
    if (seatsFor(S, ids, "upper") >= req.upper) return "upper";
    return null;
  }

  // 法案のベクトル：水準の up/down を段階数で重み付けして平均（7.5 ベクトルは選べない）
  function vectorOf(changes) {
    const vec = [0, 0, 0, 0, 0], w = [0, 0, 0, 0, 0]; let tot = 0;
    for (const c of changes) {
      const d = Data.levers[c.lever], v = c.steps > 0 ? d.v : mirror(d.v), k = Math.abs(c.steps);
      for (let i = 0; i < 5; i++) { vec[i] += v[i] * k; w[i] = Math.max(w[i], d.w[i]); }
      tot += k;
    }
    return { vector: vec.map(x => x / (tot || 1)), weights: w };
  }
  function budgetCost(changes) { return changes.reduce((a, c) => a + Data.levers[c.lever].budget * c.steps, 0); } // 正：財政が良くなる
  function nameOf(changes, kind, S) {
    const part = c => {
      const d = Data.levers[c.lever], lab = Data.leverLabel[c.lever];
      if (lab && S) { const v = Sim.votes.newValue(S, c); return d.max === 1 ? `${d.name}${v ? "導入" : "廃止"}` : `${d.name}を「${lab[Math.round(v)]}」にする`; }
      return `${d.name}${c.steps > 0 ? "引き上げ" : "引き下げ"}`;
    };
    const n = changes.filter(c => !c.funding).map(part).join("・");
    const f = changes.find(c => c.funding);
    return `${n}${f ? `（財源：${leverName(f.lever)}）` : ""}法案${kind === "cabinet" ? "（閣法）" : ""}`;
  }
  function makeLeverBill(S, sponsor, changes0, kind = "lever", funding = "bonds") {
    const merged = {};
    for (const c of changes0) { const k = c.lever + (c.funding ? ":f" : ""); merged[k] = merged[k] || { ...c, steps: 0 }; merged[k].steps = clamp(merged[k].steps + c.steps, -3, 3); }
    const changes = Object.values(merged).filter(c => c.steps);
    const { vector, weights } = vectorOf(changes);
    const cost = budgetCost(changes);
    return {
      id: "b" + (++S.seq.bill), kind, sponsor, cosponsors: [], changes, vector, weights,
      name: nameOf(changes, kind, S), funding: cost < 0 ? funding : null, budgetCost: cost,
      salience: Math.max(...changes.map(c => S.levers[c.lever].salience)), locked: {}, playerVote: null, stage: "draft", madeAt: S.t,
    };
  }
  function makeSystemBill(S, sponsor, key) {
    const d = Data.systemBills[key];
    return { id: "b" + (++S.seq.bill), kind: "system", systemKey: key, sponsor, cosponsors: [], changes: [], vector: d.v, weights: d.w, name: d.name + "法案", salience: .5, locked: {}, playerVote: null, stage: "draft", madeAt: S.t };
  }
  function makeAmendment(S, sponsor, item) {
    const d = Data.amendments[item];
    return { id: "b" + (++S.seq.bill), kind: "amendment", amendmentItem: item, sponsor, cosponsors: [], changes: [], vector: d.v, weights: d.w, name: `憲法改正原案（${d.name}）`, salience: .8, locked: {}, playerVote: null, stage: "draft", madeAt: S.t };
  }

  // 7.5 の制限を確かめる。問題があれば理由の文字列
  function checkLevers(S, changes, sponsor) {
    for (const c of changes) {
      const l = S.levers[c.lever], d = Data.levers[c.lever];
      if (l.lastChanged !== null && S.t - l.lastChanged < 12) return `${d.name}は最後に変わってから12か月たっていない`;
      if (Sim.votes.newValue(S, c) === l.value) return `${d.name}は範囲の${c.steps > 0 ? "上限" : "下限"}`;
      if (Math.abs(c.steps) > 3) return "1本の法案で動かせるのは3段階まで";
      if (S.bills.some(b => (b.changes || []).some(x => x.lever === c.lever))) return `${d.name}を動かす法案がすでに審議中`;
    }
    if (sponsor === "player" && S.bills.filter(b => b.sponsor === "player").length >= 2) return "自党が審議中にできる法案は2本まで";
    return null;
  }

  // 7.5 自由な法案。changes は1〜2つ、funding は "bonds" か {lever, steps}
  function createCustom(S, changes, funding = "bonds") {
    if (!changes.length || changes.length > 2) return { ok: false, reason: "動かす水準は1つか2つ" };
    const list = changes.map(c => ({ lever: c.lever, steps: clamp(Math.round(c.steps), -3, 3) })).filter(c => c.steps);
    if (!list.length) return { ok: false, reason: "段階は1〜3" };
    let cost = budgetCost(list);
    if (cost < 0 && funding && funding !== "bonds") {
      const f = { lever: funding.lever, steps: funding.steps, funding: true };
      if (list.some(c => c.lever === f.lever)) return { ok: false, reason: "財源に同じ水準は使えない" };
      list.push(f); cost = budgetCost(list);
    }
    const why = checkLevers(S, list, "player");
    if (why) return { ok: false, reason: why };
    const bill = makeLeverBill(S, "player", list, "lever", cost < 0 ? "bonds" : null);
    bill.custom = true;
    return { ok: true, bill };
  }

  // 7.6 提出。連名を集め、要件を満たす院から審議する。invite: 自党が誘う党（最大3）
  function submit(S, bill, invite = []) {
    const dietWhy = Sim.diet.submitReason(S); // 3.2 閉会中は法案を提出できない。特別国会でも出せない
    if (dietWhy) return { ok: false, reason: dietWhy };
    bill.cosponsors = bill.cosponsors || []; bill.locked = bill.locked || {};
    // 自党の誘い
    for (const id of invite.slice(0, 3)) {
      const ev = Sim.deals.evaluate(S, id, { type: "cosponsor", bill });
      if (ev.accept) { bill.cosponsors.push(id); bill.locked[id] = "yes"; }
    }
    // 要件に届くまで、判定値+0.10以上の党を高い順に誘う（他党の法案だけ。
    // 自党の法案は、プレイヤーが明示的に誘った党・事前に合意した連名だけを数える）
    if (bill.sponsor !== "player" && !firstHouse(S, bill)) {
      const cands = Sim.state.rivals(S).filter(id => id !== bill.sponsor && !bill.cosponsors.includes(id))
        .map(id => ({ id, sc: Sim.votes.score(S, S.parties[id], bill) })).filter(x => x.sc >= .10).sort((a, b) => b.sc - a.sc);
      for (const { id } of cands) { if (firstHouse(S, bill)) break; bill.cosponsors.push(id); bill.locked[id] = "yes"; }
    }
    // 11.5 自党への連名の誘い（他党の法案）
    if (bill.sponsor !== "player" && !bill.cosponsors.includes("player")) {
      const pe = Sim.votes.policyEval(S, { axes: S.parties.player.axes, flagship: S.parties.player.flagship }, bill);
      const needPlayer = !firstHouse(S, bill) && !!firstHouse(S, bill, ["player"]);
      const me = S.parties.player;
      if ((pe * .6 >= .10 || needPlayer) && me.lower + me.upperA + me.upperB > 0) {
        if (needPlayer) {
          bill.stage = "waiting";
          S.bills.push(bill);
          Sim.deals.offer(S, { type: "cosponsor", from: bill.sponsor, billId: bill.id, needPlayer: true });
          return { ok: false, pending: true, reason: "連名の返事待ち" };
        }
        Sim.deals.offer(S, { type: "cosponsor", from: bill.sponsor, billId: bill.id, needPlayer: false });
      }
    }
    const house = firstHouse(S, bill);
    if (!house) { const req = bill.kind === "amendment" ? { lower: 100, upper: 50 } : requirement(S, needsBudget(bill)); return { ok: false, reason: `提出要件に届かない（衆院${req.lower}人・参院${req.upper}人の連名が要る）` }; }
    start(S, bill, house);
    return { ok: true, bill };
  }
  function start(S, bill, house) {
    Sim.systems.stampAllocation(S, bill); // 12.2 配分方式は、後から審議を始めた方を優先する
    bill.firstHouse = house; bill.stage = "committee"; Sim.diet.stampBill(S, bill); // 3.2 属する会期の最後の月
    // 所管の閣法は、担当大臣の政策の能力が8以上なら委員会審議が1か月短い（26.5。首班かどうかによらない）
    const bm = Sim.cabinet.billMinister(S, bill);
    Sim.committees.refer(S, bill, house); // 26.8 付託先の委員長との距離で審議期間が変わる
    if (bill.kind !== "amendment" && bill.kind !== "budget" && bill.kind !== "supplementary" && (bill.salience || 0) >= .65 && (bill.changes || []).reduce((a, c) => a + Math.abs(c.steps), 0) >= 3) {
      const sp = Sim.committees.proposeSpecial(S, house, "majorBill", { sponsor: bill.sponsor, billId: bill.id, levers: (bill.changes || []).map(c => c.lever), name: `${bill.name.replace(/法案.*$/, "")}特別委員会` });
      if (sp.ok) Sim.committees.refer(S, bill, house);
    }
    bill.voteAt = S.t + Math.max(1, (bill.kind === "amendment" ? 3 : bill.kind === "supplementary" || (bm && bm.policy >= 8) ? 1 : 2) + (bill.committee?.[house]?.delta || 0));
    if (bill.sponsor === "player" || bill.cosponsors.includes("player")) bill.playerVote = "yes";
    if (!S.bills.includes(bill)) S.bills.push(bill);
    const supportFx = Sim.stance.applySubmission(S, bill); // 10.5 提出した時点で支持率が動く
    S.log.push({ type: "billSubmitted", billId: bill.id, name: bill.name, sponsor: bill.sponsor, cosponsors: [...bill.cosponsors], house, supportFx });
  }
  function withdraw(S, id) {
    const b = S.bills.find(x => x.id === id); if (!b || b.sponsor !== "player") return false;
    S.bills = S.bills.filter(x => x !== b);
    Sim.stance.revertSubmission(S, b); // 10.5 提出で動いた支持率を戻す
    S.player.trust = clamp(S.player.trust - 2, 0, 100);
    for (const c of b.cosponsors) if (S.parties[c]) Sim.state.shiftFav(S.parties[c], -5);
    S.log.push({ type: "billWithdrawn", name: b.name });
    return true;
  }

  // 審議を進める（毎月）
  function advance(S) {
    for (const b of [...S.bills]) {
      if (b.stage === "waiting" || b.stage === "draft") continue;
      const gate = Sim.diet.billGate(S, b); // 3.2 会期末の廃案・継続審査・閉会中は採決しない
      if (gate === "expire") { finish(S, b, false, "審議未了で廃案（会期末）"); continue; }
      if (gate === "wait" || S.t < b.voteAt) continue;
      const second = b.firstHouse === "upper" ? "lower" : "upper";
      if (b.stage === "committee") {
        Sim.stance.applyVote(S, b);
        if (b.kind === "amendment") { amendmentVote(S, b); continue; }
        const t = Sim.votes.tally(S, b, b.firstHouse); b.firstTally = t;
        if (!t.passed) { finish(S, b, false, `${houseName(b.firstHouse)}で否決`); continue; }
        b.stage = "second";
        const ref2 = Sim.committees.refer(S, b, second);
        b.voteAt = S.t + Math.max(1, 1 + ref2.delta);
        S.log.push({ type: "billPassedHouse", name: b.name, house: b.firstHouse, yes: t.yes, no: t.no });
        continue;
      }
      if (b.stage === "second") {
        const t = Sim.votes.tally(S, b, second); b.secondTally = t;
        if (t.passed) { finish(S, b, true); continue; }
        // 19.5 衆院の優越
        if (b.kind === "budget" || b.kind === "supplementary") { finish(S, b, true, "衆院の議決が優先（予算）"); continue; }
        if (second === "upper") {
          const ft = b.firstTally, present = ft.yes + ft.no;
          if (ft.yes >= present * 2 / 3) { b.stage = "override"; b.voteAt = S.t + 1; S.log.push({ type: "billOverride", name: b.name }); continue; }
        }
        finish(S, b, false, `${houseName(second)}で否決`);
        continue;
      }
      if (b.stage === "override") {
        const t = Sim.votes.tally(S, b, "lower");
        if (t.yes >= (t.yes + t.no) * 2 / 3) finish(S, b, true, "衆院の3分の2で再可決"); else finish(S, b, false, "再可決に届かず");
      }
    }
  }
  const houseName = h => h === "upper" ? "参院" : "衆院";
  // 20.1 発議：衆参それぞれ総議員の3分の2
  function amendmentVote(S, b) {
    const lo = Sim.votes.tally(S, b, "lower"), up = Sim.votes.tally(S, b, "upper");
    const ok = lo.yes >= Sim.state.lowerQuota(S) * 2 / 3 && up.yes >= Sim.state.upperQuota(S) * 2 / 3;
    S.bills = S.bills.filter(x => x !== b);
    const h = slim(b, ok); h.t = S.t; S.billHistory.push(h);
    if (ok) {
      const att = {};
      for (const id of Sim.state.alive(S)) att[id] = id === "player" ? (b.playerVote === "yes" ? 1 : b.playerVote === "no" ? 0 : .5) : (lo.parties[id]?.att === "yes" ? 1 : lo.parties[id]?.att === "no" ? 0 : .5);
      S.constitution.pending = { item: b.amendmentItem, voteAt: S.t + 4, campaign: 0, attitudes: att, by: b.sponsor };
      S.log.push({ type: "amendmentProposed", name: Data.amendments[b.amendmentItem].name, lowerYes: lo.yes, upperYes: up.yes });
    } else S.log.push({ type: "amendmentFailed", name: Data.amendments[b.amendmentItem].name, lowerYes: lo.yes, upperYes: up.yes });
  }
  function slim(b, passed, why) { return { id: b.id, name: b.name, kind: b.kind, sponsor: b.sponsor, cosponsors: b.cosponsors, passed, why: why || null, t: null, salience: b.salience ?? .5, playerVote: b.playerVote, changes: b.changes, systemKey: b.systemKey }; }
  function finish(S, b, passed, why) {
    S.bills = S.bills.filter(x => x !== b);
    const h = slim(b, passed, why); h.t = S.t;
    if (passed && enact(S, b) === false) { why = "後から決めた配分方式を優先"; h.why = why; } // 12.2 先に決めた配分方式が後から成立しても戻さない
    S.billHistory.push(h);
    if (S.billHistory.length > 200) S.billHistory.shift();
    S.log.push({ type: passed ? "billPassed" : "billFailed", name: b.name, why: why || null, sponsor: b.sponsor, brokenBy: b.brokenBy || null });
    Sim.deals.onBillDone(S, b, passed);
    Sim.cabinet.onBillDone(S, b, passed);
  }
  function enact(S, b) {
    if (b.sponsor === "player" || b.cosponsors.includes("player")) S.stats.passedBills++;
    for (const c of b.changes || []) {
      const l = S.levers[c.lever];
      const before = l.value; l.value = Sim.votes.newValue(S, c); l.lastChanged = S.t;
      Sim.indicators.scheduleFx(S, c.lever, (l.value - before) / Data.levers[c.lever].step);
      Sim.budget.applyLeverChange(S, c.lever, (l.value - before) / Data.levers[c.lever].step, S.t);
    }
    let applied = true;
    if (b.kind === "system") applied = Sim.systems.apply(S, b.systemKey, b);
    if (b.kind === "budget") Sim.budget.enactBudget(S, b);
    if (b.kind === "supplementary") Sim.budget.enactSupplementary(S, b);
    for (const id of b.cosponsors) if (b.sponsor === "player" || id === "player") Sim.state.addTies(S, id === "player" ? b.sponsor : id, 6);
    return applied;
  }

  // 7.6 他党の法案と閣法
  function rivalChoice(S, p) {
    let best = null, bd = 0;
    for (const lever of Object.keys(Data.levers)) {
      const l = S.levers[lever], d = Data.levers[lever];
      if (l.lastChanged !== null && S.t - l.lastChanged < 12) continue;
      if (S.bills.some(b => (b.changes || []).some(x => x.lever === lever))) continue;
      const id = Sim.votes.ideal(p.axes, lever, p.flagship), gap = Math.abs(id - l.value) / d.step;
      if (gap < 1) continue;
      const flag = p.flagship.some(f => f.lever === lever) ? 3 : 1;
      const v = gap / ((d.max - d.min) / d.step) * flag * (1 + l.salience);
      if (v > bd) { bd = v; best = { lever, steps: Math.sign(id - l.value) * clamp(Math.round(gap), 1, 3) }; }
    }
    return best;
  }
  const inSession = S => Sim.diet.inSession(S); // 3.2 会期の判定は diet.js に一本化
  function rivalBills(S) {
    if (!inSession(S)) return;
    const m = Sim.util.ym(S.t).m, gov = S.government;
    // 閣法：会期の最初の月（1月、10月）に1〜2本
    if ((m === 1 || m === 10) && gov.pm !== "player") {
      const pm = S.parties[gov.pm], n = 1 + (Sim.rng.chance(S, .5) ? 1 : 0);
      for (let i = 0; i < n; i++) {
        let c = rivalChoice(S, pm);
        if (i === 0 && S.fiscal.health < 30) { const cand = Object.keys(Data.levers).filter(k => Data.levers[k].budget > 0 && !S.bills.some(b => (b.changes || []).some(x => x.lever === k)) && Sim.votes.newValue(S, { lever: k, steps: 1 }) !== S.levers[k].value).sort((a, b) => Data.levers[b].budget - Data.levers[a].budget)[0];
          if (cand) c = { lever: cand, steps: 1 }; }
        if (!c) break;
        const bill = makeLeverBill(S, gov.pm, [c], "cabinet");
        submit(S, bill);
      }
    }
    for (const id of Sim.state.rivals(S)) {
      if (gov.coalition.includes(id) || S.parties[id].independent) continue;
      if (!Sim.rng.chance(S, .10)) continue;
      const p = S.parties[id], c = rivalChoice(S, p); if (!c) continue;
      const bill = makeLeverBill(S, id, [c], "lever");
      const r = submit(S, bill);
      if (!r.ok && !r.pending) S.log.push({ type: "billNotSubmitted", party: id, name: bill.name });
    }
  }

  Sim.bills = { requirement, needsBudget, seatsFor, firstHouse, vectorOf, budgetCost, makeLeverBill, makeSystemBill, makeAmendment, createCustom, checkLevers, submit, start, withdraw, advance, enact, rivalBills, rivalChoice, inSession };
})();
