"use strict";
// 仕様 11章 交渉、11.5 申し入れ、11.6 約束、11.7 協力関係
(() => {
  const { clamp } = Sim.util;
  const dealBias = S => Sim.state.rules(S).dealBias;
  const tiesOf = (S, id) => S.player.ties[id] || 0;
  // 26.4 国会対策委員長の補正
  const dacBonus = S => { const m = Sim.people.officer(S, "dac"); return m ? (Sim.people.ability(m, "coord") - 5) * .01 : 0; };
  const billById = (S, id) => S.bills.find(b => b.id === id);
  const F = (S, r) => (Sim.state.favorability(S, r) - 50) / 50;
  // 28.5 共闘・選挙協力の枠組み：与党側（連立与党と閣外協力）と野党側に分け、同じ側同士で結ぶことを基本とする
  const blocOf = (S, id) => (S.government?.coalition.includes(id) || S.government?.outside?.includes(id)) ? "gov" : "opp";
  const sameBloc = (S, id) => blocOf(S, id) === blocOf(S, "player");
  const blocReason = "与党側と野党側のあいだでは選挙協力・共闘を結べない（同じ側同士が基本）";
  // 28.5 合意の段階：①基本合意（選挙協力そのものへの合意）→②区の調整（最終合意）。
  // 基本合意は区の損得なしで判定するので最終合意より受けてもらいやすく、あると最終合意の判定が上がる
  const pactHouseOf = o => o?.house === "upper" ? "upper" : "lower";
  const pactBasic = (S, id, house = "lower") => (S.player.pactBasics || []).find(x => x.party === id && pactHouseOf(x) === pactHouseOf({ house }) && x.until >= S.t) || null;
  const pactUntil = (S, house) => house === "upper" ? (Sim.schedule.nextUpper(S, S.t) ?? S.t + 36) + 1 : Math.max(S.schedule.lowerElection, S.t) + 1;
  function makePactBasic(S, id, house, incumbent) {
    S.player.pactBasics = (S.player.pactBasics || []).filter(x => !(x.party === id && pactHouseOf(x) === house));
    const rec = { party: id, house, madeAt: S.t, until: pactUntil(S, house) };
    if (incumbent) rec.incumbent = true;
    S.player.pactBasics.push(rec);
    S.log.push({ type: "pactBasic", party: id, house, incumbent: !!incumbent });
    return rec;
  }
  // 12.4、28.5 共闘の機運：与党側（連立与党と閣外協力）が強いほど、野党は寄せ合わないと
  // 勝てないため、選挙協力と候補者統一が受け入れられやすくなる。強さは衆院議席率と
  // 支持率の割合（支持なしを除く全党の中で与党側が占める割合）で測る。
  // 路線の距離で決まる条件（一致度の下限など）は機運では緩めない
  function kyoto(S) {
    const T = Data.TUNING;
    const gov = [...(S.government?.coalition || []), ...(S.government?.outside || [])]
      .filter((id, i, a) => a.indexOf(id) === i && S.parties[id]?.alive !== false);
    const alive = Object.values(S.parties).filter(p => p.alive !== false);
    const seatTotal = alive.reduce((a, p) => a + (p.lower || 0), 0) || 1;
    const supTotal = alive.reduce((a, p) => a + Math.max(0, p.support || 0), 0) || 1;
    const seatShare = gov.reduce((a, id) => a + (S.parties[id].lower || 0), 0) / seatTotal;
    const support = gov.reduce((a, id) => a + Math.max(0, S.parties[id].support || 0), 0);
    const supportShare = support / supTotal;
    const strength = .6 * seatShare + .4 * supportShare;
    const momentum = clamp((strength - T.KYOTO_BASE) / T.KYOTO_SPAN, 0, 1);
    return { gov, seatShare, support, supportShare, strength, momentum,
      pactBonus: momentum * T.KYOTO_PACT_MAX,
      tiesNeed: 30 - Math.round(momentum * T.KYOTO_TIES_RELAX),
      label: momentum >= .75 ? "かなり高い" : momentum >= .4 ? "高い" : momentum > 0 ? "少し高まっている" : "高まっていない" };
  }
  // 野党どうしの選挙協力にだけ効く上乗せ（与党側どうしの協力は機運では受けやすくならない）
  const kyotoBonus = (S, id) => (blocOf(S, "player") === "opp" && blocOf(S, id) === "opp") ? kyoto(S).pactBonus : 0;
  const kyotoTiesNeed = (S, id) => (blocOf(S, "player") === "opp" && blocOf(S, id) === "opp") ? kyoto(S).tiesNeed : 30;
  const kyotoReason = S => { const k = kyoto(S); return k.pactBonus > .005
    ? `共闘の機運（与党側の衆院議席率${Math.round(k.seatShare * 100)}%・支持率の割合${Math.round(k.supportShare * 100)}%）で判定値+${k.pactBonus.toFixed(2)}` : null; };
  // 選挙協力の土台：路線・好感度に加え、協力関係（30が下限で、それより深いほど効く）・信用・国会対策委員長・共闘の機運
  const pactBase = (S, id, r) => (Sim.util.A2(r.axes, S.parties.player.axes) - .6) + F(S, r) * .3 + dealBias(S)
    + .10 * Math.max(0, tiesOf(S, id) - 30) / 70 + .10 * (r.trustInUs - .5) + dacBonus(S) + kyotoBonus(S, id);

  // 11.4 imp
  function importance(S, r, bill) {
    if (!bill) return 0;
    if (r.flagship.some(f => (bill.changes || []).some(c => c.lever === f.lever))) return 1;
    return .3 + .5 * (bill.salience ?? .4);
  }
  // 相手の受け入れ判定（状態を変えない）。offer: {type, bill?, theirBill?, ...}
  function evaluate(S, id, offer) {
    const r = S.parties[id]; if (!r) return { accept: false, score: -9, reasons: ["相手がいない"] };
    const base = .10 * (r.trustInUs - .5) * 2 + dealBias(S) + .15 * tiesOf(S, id) / 100 + dacBonus(S);
    const reasons = [];
    let sc = -9, need = .10;
    switch (offer.type) {
      case "support": { sc = Sim.votes.score(S, r, offer.bill) + base; need = .15; reasons.push(`法案への判定値 ${Sim.votes.score(S, r, offer.bill).toFixed(2)}`); break; }
      case "cosponsor": { sc = Sim.votes.score(S, r, offer.bill) + base; need = .10; reasons.push(`法案への判定値 ${Sim.votes.score(S, r, offer.bill).toFixed(2)}`); break; }
      case "trade": {
        const X = offer.theirBill, Y = offer.bill;
        const gain = importance(S, r, X) * Sim.votes.pivot(S, X);
        const cost = Y ? Math.max(0, -Sim.votes.score(S, r, Y, { ignoreLocks: true })) * (1 + (Y.salience ?? .4)) : 0;
        sc = gain - cost + .20 * F(S, r) + .30 * (r.trustInUs - .7) + dealBias(S) + .15 * tiesOf(S, id) / 100 + dacBonus(S);
        reasons.push(`得るもの ${gain.toFixed(2)}`, `払うもの ${cost.toFixed(2)}`); break;
      }
      case "amend": {
        const Y = offer.bill, alt = { ...Y, changes: offer.changes };
        sc = Sim.votes.score(S, r, alt, { ignoreLocks: true }) + base; need = .15; reasons.push("修正後の判定値"); break;
      }
      case "budgetChange": {
        const pm = S.parties[S.government.pm], bud = S.budget?.bill; if (!bud) break;
        const alt = { ...bud, draft: { ...bud.draft, [offer.cat]: clamp((bud.draft[offer.cat] || 0) + offer.pct, -5, 5) } };
        const gain = Sim.votes.pivot(S, bud) * .6;
        const cost = Math.max(0, Sim.votes.policyEval(S, pm, bud) - Sim.votes.policyEval(S, pm, alt));
        sc = gain - cost * 2 + .2 * F(S, pm) + dealBias(S) + .15 * tiesOf(S, pm.id) / 100 + dacBonus(S); break;
      }
      case "pactBasic": {
        // ①基本合意：区の損得はまだ決めない。協力そのものへの合意なので、最終合意より低い線で受ける
        if (!sameBloc(S, id)) return { accept: false, score: -1, need, reasons: [blocReason] };
        if (tiesOf(S, id) < kyotoTiesNeed(S, id)) return { accept: false, score: -1, reasons: [`協力関係が${kyotoTiesNeed(S, id)}未満`] };
        sc = pactBase(S, id, r); need = -.05;
        reasons.push("路線の近さ・好感度・協力関係（区の損得はまだ決めない）");
        if (kyotoReason(S) && kyotoBonus(S, id) > 0) reasons.push(kyotoReason(S));
        if (offer.incumbent) { sc += .05; reasons.push("現職不可侵を前提にする"); }
        break;
      }
      case "pact": {
        if (!sameBloc(S, id)) return { accept: false, score: -1, need, reasons: [blocReason] };
        if (tiesOf(S, id) < kyotoTiesNeed(S, id)) return { accept: false, score: -1, reasons: [`協力関係が${kyotoTiesNeed(S, id)}未満`] };
        sc = pactBase(S, id, r); reasons.push("路線の近さ・好感度・協力関係");
        if (kyotoReason(S) && kyotoBonus(S, id) > 0) reasons.push(kyotoReason(S));
        // ①基本合意が済んでいれば、②区の調整はその続きとして受けてもらいやすい
        if (pactBasic(S, id, offer.house)) { sc += .20; reasons.push("基本合意が済んでいる"); }
        // 28.5 選んだ区の中身：相手の損得を議席の期待値で見積もる。
        // 以前は「勝つ見込みの区かどうか」の二択だったため、勝てない区をいくつ譲っても相手の得が0で、
        // 相手より多く譲っても判定が上がらなかった。期待値なら、惜しい区を譲るほど得が増え、
        // 惜しい区で降りてもらうほど損が増える。区数の差そのもの（候補・組織を引く譲歩）も数える
        if (offer.theyDrop || offer.weDrop) {
          const info = Object.fromEntries(Sim.campaign.pactDistricts(S, id, offer.house).map(x => [x.id, x]));
          const they = [...new Set(offer.theyDrop || [])].filter(k => info[k]), we = [...new Set(offer.weDrop || [])].filter(k => info[k] && !they.includes(k));
          const lose = they.reduce((a, k) => a + (info[k].thSeatChance ?? (info[k].thWon ? 1 : 0)), 0);
          const gain = we.reduce((a, k) => a + Math.max(0, (info[k].thSeatChanceIfWeDrop ?? (info[k].thWinsIfWeDrop ? 1 : 0)) - (info[k].thSeatChance ?? (info[k].thWon ? 1 : 0))), 0);
          const seatTerm = clamp(.18 * (gain - lose), -.6, .6);
          sc += seatTerm;
          reasons.push(`相手の議席の期待値：+${gain.toFixed(2)}／−${lose.toFixed(2)}`);
          const net = we.length - they.length;
          const countTerm = clamp(.04 * Math.sign(net) * Math.sqrt(Math.abs(net)), -.16, .16);
          if (net) { sc += countTerm; reasons.push(net > 0 ? `自党が${net}区多く譲る` : `相手に${-net}区多く求めている`); }
          // 現職不可侵は選挙協力の慣行として、同じ区の組み合わせでも受けてもらいやすい
          if (offer.incumbent) { sc += .10; reasons.push("現職不可侵の要求"); }
          if (!they.length && !we.length) return { accept: false, score: -1, need, reasons: ["降ろす区を選んでいない"] };
        }
        break;
      }
      case "bloc": case "merge": return Sim.realign.evaluatePlayer(S, id, offer.type);
    }
    return { accept: sc >= need, score: sc, need, reasons };
  }
  const chanceText = (ev) => { const d = ev.score - ev.need; return d >= .25 ? "😍 かなり受けそう" : d >= .05 ? "😊 受けそう" : d >= -.05 ? "😐 五分" : d >= -.25 ? "😖 断りそう" : "😡 まず無理"; };

  function makeDeal(S, withId, weGive, theyGive, dueAt) {
    const d = { id: "d" + (++S.seq.deal), with: withId, weGive, theyGive, madeAt: S.t, dueAt, status: "open" };
    S.deals.push(d); return d;
  }

  // 自党から持ちかける交渉（行動）。offer: {type, party, billId, theirBillId, changes, cat, pct, n}
  function negotiate(S, o) {
    // 1回の会談で複数内容（協力と政策・法案など）を同時に持ちかける
    if (Array.isArray(o.items) && o.items.length) {
      const results = o.items.map(item => negotiate(S, { ...item, party: o.party }));
      return { ok: results.some(r => r.ok), results };
    }
    if (o.joint) return negotiateJoint(S, o);
    const r = S.parties[o.party]; if (!r) return { ok: false, reason: "相手がいない" };
    const pactFamily = o.type === "pact" || o.type === "pactBasic"; // ①基本合意も②区の調整も選挙協力の段階
    // 選挙ターンの公示段階（候補を確定する前）では、選挙協力だけ持ちかけられる。公示後は候補が確定しているので持ちかけられない
    if (S.electionTurn && !S.electionTurn.done) {
      if (S.electionTurn.phase === 0 && !pactFamily) return { ok: false, reason: "公示段階では選挙協力だけ持ちかけられる" };
      if (S.electionTurn.phase > 0 && pactFamily) return { ok: false, reason: "公示後は候補が確定しているので選挙協力は持ちかけられない" };
      if (pactFamily && o.house && !S.electionTurn.kinds.includes(o.house)) return { ok: false, reason: "その選挙は今回行われないので、選挙協力は持ちかけられない" };
    }
    // 議席0では賛否の表明だけ（0章）。票・会派・予算を動かす交渉はできない。
    // 連名の誘い（提出要件を満たす協力）と選挙協力は行える
    if (Sim.state.mpCount(S.parties.player) === 0 && ["support", "trade", "amend", "budgetChange", "bloc", "merge"].includes(o.type))
      return { ok: false, reason: "議席がないとその交渉はできない（賛否の表明と連名・選挙協力だけ）" };
    const bill = o.billId ? billById(S, o.billId) : null, theirBill = o.theirBillId ? billById(S, o.theirBillId) : null;
    if (["support", "cosponsor", "amend"].includes(o.type) && !bill) return { ok: false, reason: "自党の法案がない" };
    if (o.type === "amend" && !o.changes) return { ok: false, reason: "修正の内容がない" };
    if (o.type === "amend" && bill && ["second", "override"].includes(bill.stage)) return { ok: false, reason: "先議の院を通った法案は変えられない" };
    if (["support", "cosponsor", "trade", "amend"].includes(o.type) && bill) {
      if (bill.locked?.[o.party] === "yes" && o.type !== "amend") return { ok: false, reason: "すでに合意している" };
      if (o.type === "cosponsor" && (bill.cosponsors || []).includes(o.party)) return { ok: false, reason: "すでに連名している" };
      const nlog = S.player.negotiateLog = S.player.negotiateLog || {};
      const nk = `${o.party}:${bill.id}:${o.type}`;
      if (nlog[nk] === S.t) return { ok: false, reason: "同じ相手・同じ法案への交渉は月1回まで" };
      nlog[nk] = S.t;
    }
    if (o.type === "budgetChange" && !S.budget?.bill) return { ok: false, reason: "審議中の予算がない" };
    if (pactFamily && !sameBloc(S, o.party)) return { ok: false, reason: blocReason };
    // ①基本合意（共闘は参加党すべてと）。全党が受けたときだけ残し、区の調整はまだ決めない
    if (o.type === "pactBasic") {
      const house = pactHouseOf(o), ids = [...new Set(o.jointParties?.length ? o.jointParties : [o.party])];
      if (ids.some(id => !S.parties[id])) return { ok: false, reason: "相手がいない" };
      if (ids.some(id => !sameBloc(S, id))) return { ok: false, reason: blocReason };
      if (ids.every(id => pactBasic(S, id, house))) return { ok: false, reason: "基本合意は済んでいる" };
      const evs = ids.map(id => ({ id, ev: evaluate(S, id, { ...o, house }) }));
      for (const { id, ev } of evs) S.log.push({ type: "negotiation", party: id, kind: "pactBasic", accepted: ev.accept });
      const no = evs.filter(x => !x.ev.accept);
      if (no.length) { for (const x of no) Sim.state.shiftFav(S.parties[x.id], -1); return { ok: false, reason: "相手が断った", ev: no[0].ev, evs }; }
      for (const id of ids) { Sim.state.shiftFav(S.parties[id], 2); makePactBasic(S, id, house, !!o.incumbent); }
      return { ok: true, ev: evs[0].ev, evs };
    }
    const ev = evaluate(S, o.party, { ...o, bill, theirBill });
    S.log.push({ type: "negotiation", party: o.party, kind: o.type, accepted: ev.accept });
    if (!ev.accept) { Sim.state.shiftFav(r, -1); return { ok: false, reason: "相手が断った", ev }; }
    Sim.state.shiftFav(r, 3);
    switch (o.type) {
      case "support": bill.locked[o.party] = "yes"; makeDeal(S, o.party, null, { type: "voteYes", billId: bill.id }, S.t + 6); break;
      case "cosponsor": bill.cosponsors.push(o.party); bill.locked[o.party] = "yes";
        if (bill.stage !== "draft" && bill.stage !== "waiting") Sim.stance.applySubmission(S, bill, [o.party]); // 10.5 提出後に連名に加わった分
        makeDeal(S, o.party, null, { type: "cosponsor", billId: bill.id }, S.t + 6); break;
      case "trade":
        if (bill) bill.locked[o.party] = "yes";
        if (theirBill) theirBill.playerVote = "yes";
        makeDeal(S, o.party, theirBill ? { type: "voteYes", billId: theirBill.id } : null, bill ? { type: "voteYes", billId: bill.id } : null, S.t + 6); break;
      case "amend": bill.changes = o.changes; Object.assign(bill, Sim.bills.vectorOf(o.changes)); bill.budgetCost = Sim.bills.budgetCost(o.changes);
        bill.locked[o.party] = "yes"; makeDeal(S, o.party, null, { type: "voteYes", billId: bill.id }, S.t + 6);
        S.log.push({ type: "billAmended", name: bill.name }); break;
      case "budgetChange": { const bud = S.budget.bill; bud.draft[o.cat] = clamp((bud.draft[o.cat] || 0) + o.pct, -5, 5); bud.playerVote = "yes";
        makeDeal(S, S.government.pm, { type: "voteYes", billId: bud.id }, null, S.t + 4); break; }
      case "pact": {
        const house = o.house === "upper" || o.house === "lower" ? o.house : (S.electionTurn?.kinds?.includes("upper") && !S.electionTurn.kinds.includes("lower") ? "upper" : "lower");
        Sim.campaign.makePact(S, o.party, o.n || (house === "upper" ? 3 : 10), house, o.theyDrop || o.weDrop ? { weDrop: o.weDrop || [], theyDrop: o.theyDrop || [] } : null, { incumbent: !!o.incumbent }); break;
      }
      case "bloc": Sim.realign.playerBloc(S, o.party); break;
      case "merge": Sim.realign.playerMerge(S, o.party); break;
    }
    return { ok: true, ev };
  }

  // 28.5 共闘の選挙協力（3党以上）。参加党がすべて受けたときだけ合意する
  function negotiateJoint(S, o) {
    const { parties, run } = o.joint, house = o.house === "upper" ? "upper" : "lower";
    if (!parties?.length || parties.some(id => !S.parties[id])) return { ok: false, reason: "相手がいない" };
    if (S.electionTurn && !S.electionTurn.done) {
      if (S.electionTurn.phase > 0) return { ok: false, reason: "公示後は候補が確定しているので選挙協力は持ちかけられない" };
      if (!S.electionTurn.kinds.includes(house)) return { ok: false, reason: "その選挙は今回行われないので、選挙協力は持ちかけられない" };
    }
    if (!Object.keys(run || {}).length) return { ok: false, reason: "立てる党を決めた区がない" };
    if (parties.some(id => !sameBloc(S, id))) return { ok: false, reason: blocReason };
    const evs = parties.map(id => {
      const weDrop = Object.keys(run).filter(k => run[k] === id), theyDrop = Object.keys(run).filter(k => run[k] !== id);
      return { id, ev: evaluate(S, id, { type: "pact", house, weDrop, theyDrop, incumbent: !!o.joint.incumbent }) };
    });
    const no = evs.filter(x => !x.ev.accept);
    for (const { id, ev } of evs) S.log.push({ type: "negotiation", party: id, kind: "pact", accepted: ev.accept });
    if (no.length) { for (const x of no) Sim.state.shiftFav(S.parties[x.id], -1); return { ok: false, reason: "相手が断った", ev: no[0].ev }; }
    for (const id of parties) Sim.state.shiftFav(S.parties[id], 3);
    Sim.campaign.makeJoint(S, parties, house, run, { incumbent: !!o.joint.incumbent });
    return { ok: true, ev: evs[0].ev };
  }

  // 11.5 申し入れ
  function offer(S, o) {
    if (S.offers.some(x => x.type === o.type && x.from === o.from && x.billId === o.billId && x.house === o.house && x.pref === o.pref && x.appId === o.appId && x.personId === o.personId)) return null;
    const made = { id: "o" + (++S.seq.offer), dueAt: S.t + 2, ...o };
    S.offers.push(made); return made;
  }
  // 28.5 相手からの調整の要求：同じ側で協力関係30以上の党が、選挙が近づくと
  // 自党が降りる区と相手が降りる区を示して申し入れる（「要求されている」）
  function pactRequest(S) {
    if (S.electionTurn && !S.electionTurn.done) return null;
    if (S.offers.some(o => o.type === "pactRequest")) return null;
    if ((S.player.pactRequestCooldown || 0) > S.t) return null;
    const lowerAt = S.schedule.pendingElection === "lower" ? S.t + 1 : S.schedule.lowerElection;
    const houses = [["lower", lowerAt], ["upper", Sim.schedule.nextUpper(S)]].filter(([, at]) => at && at - S.t >= 1 && at - S.t <= 12).sort((a, b) => a[1] - b[1]);
    for (const [house] of houses) {
      const parties = Sim.state.rivals(S).filter(id => sameBloc(S, id) && tiesOf(S, id) >= kyotoTiesNeed(S, id) && !S.parties[id].independent && !Sim.campaign.activePacts(S, false, house).some(pc => pc.party === id))
        .sort((a, b) => tiesOf(S, b) - tiesOf(S, a));
      for (const id of parties) {
        const sg = Sim.campaign.suggestPact(S, id, house === "upper" ? 3 : 5, house);
        if (sg.weDrop.length && sg.theyDrop.length) return offer(S, { type: "pactRequest", from: id, house, weDrop: sg.weDrop, theyDrop: sg.theyDrop });
      }
    }
    return null;
  }
  function respond(S, id, accept) {
    const o = S.offers.find(x => x.id === id); if (!o) return false;
    Sim.cache.touch(S);
    S.offers = S.offers.filter(x => x !== o);
    const r = S.parties[o.from];
    if (o.type === "cosponsor") {
      const bill = billById(S, o.billId);
      if (accept && bill && Sim.state.mpCount(S.parties.player) > 0) {
        bill.cosponsors.push("player"); bill.playerVote = "yes";
        if (bill.stage === "waiting") { const h = Sim.bills.firstHouse(S, bill); if (h) Sim.bills.start(S, bill, h); }
        else { const fx = Sim.stance.applySubmission(S, bill, ["player"]); if (fx.player) S.log.push({ type: "billSupportFx", name: bill.name, delta: fx.player }); } // 10.5 提出済みの法案に連名した分
        if (r) Sim.state.shiftFav(r, 3);
        makeDeal(S, o.from, { type: "cosponsor", billId: bill.id }, null, S.t + 6);
      } else if (bill && bill.stage === "waiting") { S.bills = S.bills.filter(b => b !== bill); S.log.push({ type: "billNotSubmitted", party: o.from, name: bill.name }); }
      return true;
    }
    if (o.type === "trade" || o.type === "hold") {
      if (accept) {
        const X = billById(S, o.theirBillId), Y = billById(S, o.billId);
        if (X) X.playerVote = "yes";
        if (Y) Y.locked[o.from] = "yes";
        if (o.type === "hold" && o.flagshipLever && !X) {
          // 保留の党の看板政策を、自党の連名で出す
          const p = S.parties[o.from], c = Sim.bills.rivalChoice(S, p);
          if (c) { const nb = Sim.bills.makeLeverBill(S, o.from, [c]); nb.cosponsors.push("player"); nb.locked.player = "yes"; Sim.bills.submit(S, nb); makeDeal(S, o.from, { type: "voteYes", billId: nb.id }, Y ? { type: "voteYes", billId: Y.id } : null, S.t + 6); }
        } else makeDeal(S, o.from, X ? { type: "voteYes", billId: X.id } : null, Y ? { type: "voteYes", billId: Y.id } : null, S.t + 6);
        if (r) Sim.state.shiftFav(r, 3);
      } else if (r) Sim.state.shiftFav(r, -2);
      return true;
    }
    if (o.type === "pactRequest") {
      S.player.pactRequestCooldown = S.t + 6;
      const locked = S.electionTurn && !S.electionTurn.done && S.electionTurn.phase > 0;
      const pc = accept && !locked ? Sim.campaign.makePact(S, o.from, Math.max(o.weDrop.length, o.theyDrop.length), o.house, { weDrop: o.weDrop, theyDrop: o.theyDrop }) : null;
      if (r) Sim.state.shiftFav(r, pc ? 3 : -2);
      return true;
    }
    if (o.type === "partnerRequest") return Sim.cabinet.respondPartnerRequest(S, o, accept);
    if (o.type === "localApplication") return Sim.local.respondApplication(S, o.appId, accept);
    if (o.type === "governorNational") return Sim.local.respondGovernorNational(S, o, accept); // 22.9 知事の国政進出
    if (o.type === "scandal") return Sim.people.respondScandal(S, o, accept);
    if (o.type === "bloc" || o.type === "merge") { if (accept) (o.type === "bloc" ? Sim.realign.playerBloc : Sim.realign.playerMerge)(S, o.from); else if (r) Sim.state.shiftFav(r, -2); return true; }
    if (o.type === "debt") return Sim.partyFinance.respondShortfall(S, o, accept);
    if (o.type === "noConfidence") return Sim.cabinet.respondNoConfidence(S, o, accept);
    if (o.type === "windStance") return Sim.cabinet.respondWind(S, o, accept);
    if (o.type === "supplementary") { if (accept) Sim.budget.supplementary(S, o.amount, "public", o.reason); else S.government.approval = clamp(S.government.approval - 3, 0, 100); return true; }
    if (accept === false && r) Sim.state.shiftFav(r, -2);
    return true;
  }
  // 期限切れと、毎月の申し入れの発生
  function monthly(S) {
    for (const o of [...S.offers]) if (S.t > o.dueAt) {
      if (o.type === "localApplication") { respond(S, o.id, false); continue; } // 期限が来た申請は断ったことにする
      if (o.type === "governorNational") { respond(S, o.id, false); continue; } // 22.9 答えなければ知事が自分で決める
    if (o.type === "scandal") { respond(S, o.id, false); continue; }
      respond(S, o.id, false); const r = S.parties[o.from]; if (r) Sim.state.shiftFav(r, -2);
      S.log.push({ type: "offerExpired", from: o.from });
    }
    let made = 0;
    const me = S.parties.player;
    // (a) 他党の法案で、自党の票で可否が変わるとき
    for (const X of S.bills) {
      if (made >= 2) break;
      if (X.sponsor === "player" || X.stage === "waiting" || X.playerVote === "yes" || X.voteAt !== S.t + 1) continue;
      const Y = S.bills.find(b => b.sponsor === "player" && !b.locked[X.sponsor] && b.stage !== "waiting");
      if (!Y || Sim.votes.pivot(S, X) < 1) continue;
      const ev = evaluate(S, X.sponsor, { type: "trade", bill: Y, theirBill: X });
      if (ev.score >= 0) { offer(S, { type: "trade", from: X.sponsor, billId: Y.id, theirBillId: X.id }); made++; }
    }
    // (b) 自党の法案が保留の党で決まるとき
    for (const Y of S.bills.filter(b => b.sponsor === "player" && b.voteAt === S.t + 1)) {
      if (made >= 2) break;
      const house = Y.stage === "second" ? (Y.firstHouse === "upper" ? "lower" : "upper") : Y.firstHouse;
      const t = Sim.votes.tally(S, Y, house, { dry: true });
      if (t.passed) continue;
      const holder = Object.entries(t.parties).filter(([id, x]) => id !== "player" && x.att === "abstain" && t.yes + x.seats > t.no && S.parties[id].flagship.length && !Y.locked[id]).map(([id]) => id)[0];
      if (!holder) continue;
      const X = S.bills.find(b => b.sponsor === holder && b.playerVote !== "yes");
      offer(S, { type: "hold", from: holder, billId: Y.id, theirBillId: X ? X.id : null, flagshipLever: X ? null : S.parties[holder].flagship[0].lever }); made++;
    }
    // (d) 相手からの調整の要求（28.5）
    if (made < 2 && pactRequest(S)) made++;
    // (c) 自党が首相のとき、連立相手からの要望
    if (S.government.pm === "player") Sim.cabinet.partnerRequests(S);
    for (const id of Object.keys(S.player.ties)) S.player.ties[id] = clamp(S.player.ties[id] - 1, 0, 100); // 11.7 毎月−1
    void me;
  }
  // 11.6 約束の履行
  function onBillDone(S, b) {
    for (const d of S.deals.filter(x => x.status === "open")) {
      const touches = [d.weGive, d.theyGive].some(g => g && g.billId === b.id);
      if (!touches) continue;
      if (d.weGive && d.weGive.billId === b.id && b.playerVote !== "yes") { breakByUs(S, d); continue; }
      if (d.theyGive && d.theyGive.billId === b.id && b.brokenBy === d.with) { d.status = "brokenByThem"; Sim.state.addTies(S, d.with, -30); S.player.trust = clamp(S.player.trust + 2, 0, 100); S.log.push({ type: "dealBrokenByThem", party: d.with }); continue; }
      d.done = d.done || []; d.done.push(b.id);
      const need = [d.weGive, d.theyGive].filter(g => g && g.billId).map(g => g.billId);
      if (need.every(id => d.done.includes(id))) {
        d.status = "kept"; b.tiesGiven = b.tiesGiven || {}; if (!b.tiesGiven[d.with]) { b.tiesGiven[d.with] = 1; Sim.state.addTies(S, d.with, need.length >= 2 ? 12 : 6); }
        const r = S.parties[d.with]; if (r) r.trustInUs = clamp(r.trustInUs + .05, 0, 1);
        S.log.push({ type: "dealKept", party: d.with });
      }
    }
  }
  function breakByUs(S, d) {
    d.status = "brokenByUs"; const r = S.parties[d.with];
    if (r) { Sim.state.shiftFav(r, -20); r.trustInUs = clamp(r.trustInUs - .3, 0, 1); }
    for (const id of Sim.state.rivals(S)) if (id !== d.with) S.parties[id].trustInUs = clamp(S.parties[id].trustInUs - .05, 0, 1);
    Sim.state.addTies(S, d.with, -30);
    S.log.push({ type: "dealBrokenByUs", party: d.with });
  }
  Sim.deals = { evaluate, chanceText, negotiate, blocOf, sameBloc, pactBasic, offer, pactRequest, respond, monthly, onBillDone, breakByUs, makeDeal, importance, kyoto };
})();
