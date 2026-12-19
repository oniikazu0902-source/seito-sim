// テストとバランス確認のための自動操作（仕様 18.3, 25.9）
function makeAuto(Sim, strategy = "mixed") {
  const STRATS = {
    none: [],
    random: null,
    speech: ["speech"],
    mixed: ["branch", "candidates", "sns", "fund", "tour", "policy", "speech", "base:localOrg"],
    custom: ["leverBill"],
    trade: ["negotiate"],
    appeal: ["appeal"],
  };
  return function step(S, i) {
    // 決めることを片付ける
    let guard = 0;
    while (S.talks && guard++ < 10) {
      if (S.talks.offer && strategy !== "none") { Sim.cabinet.acceptOffer(S); break; }
      // 上手な戦い方：第一党を首班にして、自党を含む連立を提案する
      if (strategy === "mixed" && S.talks.left > 0 && S.parties.player.lower > 0) {
        const plan = Sim.cabinet.aiPlan(S, S.talks.first === "player" ? Sim.state.rivals(S).sort((a, b) => S.parties[b].lower - S.parties[a].lower)[0] : S.talks.first, true);
        if (!plan.members.includes("player")) plan.members.push("player");
        plan.posts = Sim.cabinet.proposePosts(S, plan.members, plan.pm);
        if (Sim.cabinet.propose(S, plan).ok) break;
      }
      Sim.cabinet.endRound(S);
    }
    if (S.cabinetDraft) { const r = Sim.cabinet.setCabinet(S, Sim.cabinet.autoCabinet(S)); if (!r.ok) S.cabinetDraft = null; }
    for (const o of [...S.offers]) Sim.deals.respond(S, o.id, strategy !== "none" && Sim.rng.next(S) < .5);
    for (const b of S.bills) if (b.playerVote == null) b.playerVote = Sim.votes.policyEval(S, { axes: S.parties.player.axes, flagship: S.parties.player.flagship }, b) >= 0 ? "yes" : "no";
    if (strategy === "none") return;
    const list = strategy === "random" ? Sim.actions.LIST.map(a => a.id) : STRATS[strategy];
    for (let k = 0; k < 3 && S.ap > 0; k++) {
      const id = strategy === "random" ? list[Math.floor(Sim.rng.next(S) * list.length)] : list[(i * 3 + k) % list.length];
      const a = Sim.actions.byId(id); if (!a) continue;
      const args = {};
      if (id === "leverBill") { const f = S.parties.player.flagship[0]; if (f) args.changes = [{ lever: f.lever, steps: f.dir }]; }
      if (id === "negotiate") { const b = S.bills.find(x => x.sponsor !== "player"), y = S.bills.find(x => x.sponsor === "player"); args.type = "trade"; args.party = b?.sponsor || Sim.state.rivals(S)[0]; args.theirBillId = b?.id; args.billId = y?.id; }
      if (id === "appeal") args.lever = S.parties.player.flagship[0]?.lever;
      if (id === "branch") args.pref = Sim.stronghold.suggestPref(S); // 22.7 支部は都道府県を選ぶ
      if (id === "koenkai") args.id = [...S.player.candidateList, ...S.player.legislators].find(c => c.district)?.id;
      if (id === "localPlan") { const c = Sim.local.caps(S); args.pref = c.pref; args.muni = c.muni; }
      if (id === "localToNational") args.pref = Sim.local.byPrefList(S.parties.player).find(x => x.prefAssembly > 0)?.pref;
      Sim.actions.execute(S, id, args);
    }
    if (i % 6 === 0 && S.player.legislators.length && !Object.keys(S.player.officers).length) Sim.people.autoOfficers(S);
    if (i % 3 === 0) Sim.campaign.autoPlace(S);
  };
}
module.exports = { makeAuto };
