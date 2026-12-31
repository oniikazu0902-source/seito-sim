"use strict";
// 仕様 13章 解散と不信任案、14章 連立、26.5 組閣
(() => {
  const { clamp, sum, A2 } = Sim.util;
  // 26.5 閣僚の役職。levers：所管の水準。spec：合う得意分野
  const POSTS = {
    pm:     { name: "内閣総理大臣", levers: [], spec: "" },
    cs:     { name: "内閣官房長官", levers: [], spec: "" },
    mic:    { name: "総務大臣", levers: ["donation"], spec: "地方", system: true },
    moj:    { name: "法務大臣", levers: ["surname", "samesex", "immigrant"], spec: "法務" },
    mofa:   { name: "外務大臣", levers: ["oda"], spec: "外交安保" },
    mof:    { name: "財務大臣", levers: ["vatStd", "vatFood", "taxWall", "gasTax"], spec: "経済財政" },
    mext:   { name: "文部科学大臣", levers: ["eduFree"], spec: "教育子育て" },
    mhlw:   { name: "厚生労働大臣", levers: ["minWage", "socialIns"], spec: "社会保障" },
    maff:   { name: "農林水産大臣", levers: ["decentral"], spec: "地方" },
    meti:   { name: "経済産業大臣", levers: ["nuclear"], spec: "デジタル・産業" },
    mlit:   { name: "国土交通大臣", levers: ["landReg"], spec: "地方" },
    env:    { name: "環境大臣", levers: ["nuclear"], spec: "" },
    mod:    { name: "防衛大臣", levers: ["defense"], spec: "外交安保" },
    dig:    { name: "デジタル大臣", levers: ["digital"], spec: "デジタル・産業" },
    rec:    { name: "復興大臣", levers: ["decentral"], spec: "地方" },
    npsc:   { name: "国家公安委員長", levers: ["spyLaw"], spec: "法務" },
    child:  { name: "こども政策担当大臣", levers: ["childBen"], spec: "教育子育て" },
    econ:   { name: "経済財政担当大臣", levers: ["vatStd", "gasTax"], spec: "経済財政" },
    region: { name: "地方創生担当大臣", levers: [], spec: "地方" },
  };
  const NONPM = Object.keys(POSTS).filter(k => k !== "pm");
  const seats = (S, id) => S.parties[id]?.lower || 0;
  const coalitionSeats = (S, ids) => sum(ids.map(id => seats(S, id)));
  const majority = S => Sim.state.half(Sim.state.lowerQuota(S));

  function newGovernment(S, pm, coalition, outside, posts, agreements) {
    const p = S.parties[pm];
    const g = {
      pm, coalition: [...new Set([pm, ...coalition])], outside: [...(outside || [])], satisfaction: {}, pmSat: 60, posts: posts || {},
      agreements: (agreements || []).map(a => ({ ...a, due: S.t + 12, start: S.levers[a.lever].value })), cabinet: null, approval: 0, lastReshuffle: null, formedAt: S.t, scandalDrag: 0, warn: {},
    };
    for (const id of g.coalition) if (id !== pm) g.satisfaction[id] = 60;
    if (!posts) { const tot = coalitionSeats(S, g.coalition) || 1; for (const id of g.coalition) g.posts[id] = id === pm ? 18 - sum(g.coalition.filter(x => x !== pm).map(x => Math.round(18 * seats(S, x) / tot))) : Math.round(18 * seats(S, id) / tot); }
    g.approval = clamp(35 + p.support * .5 + (pm === "player" ? S.player.trust : 50) * .2, 0, 100);
    S.government = g;
    for (const id of Sim.state.alive(S)) S.parties[id].ruling = g.coalition.includes(id);
    if (g.coalition.includes("player")) S.cabinetDraft = draftCabinet(S);
    else { g.cabinet = { pm: { party: pm, leader: true } }; fillCabinet(S, g.cabinet); }
    S.log.push({ type: "government", pm, coalition: [...g.coalition], outside: [...g.outside] });
    return g;
  }
  const oppositionFirst = S => Sim.state.rivals(S).filter(id => !S.government?.coalition.includes(id) && !S.parties[id].independent).sort((a, b) => seats(S, b) - seats(S, a))[0] || null;

  // 14.2 受け入れ判定 U(r)
  function utility(S, id, plan) {
    const r = S.parties[id], ids = plan.members, tot = coalitionSeats(S, ids) || 1;
    const isOutside = (plan.outside || []).includes(id);
    const agree = (plan.agreements || []).map(a => Sim.votes.policyEval(S, r, agreementBill(S, a)));
    const pol = agree.length ? sum(agree) / agree.length : 0;
    const postShare = isOutside ? 0 : (plan.posts?.[id] || 0) / 18, seatShare = isOutside ? 0 : seats(S, id) / tot;
    const others = ids.filter(x => x !== id);
    const near = others.length ? sum(others.map(x => A2(r.axes, S.parties[x].axes))) / others.length : .5;
    let u = .35 * pol + .25 * (postShare - seatShare) * 4 + .20 * (near - .5) * 2;
    if (ids.includes("player")) u += .20 * (Sim.state.favorability(S, r) - 50) / 50 + .30 * (r.trustInUs - .7) + .10 * (S.player.ties[id] || 0) / 100 + Sim.state.rules(S).coalitionBias;
    if (plan.pm === "player" && seats(S, id) > seats(S, "player")) u -= Math.min(.6, .3 * (seats(S, id) / Math.max(1, seats(S, "player")) - 1));
    if (plan.pm !== id && plan.pm !== "player" && seats(S, id) > seats(S, plan.pm)) u -= .3;
    return u;
  }
  function agreementBill(S, a) {
    const d = Data.levers[a.lever], cur = S.levers[a.lever].value;
    const steps = Math.round((a.target - cur) / d.step);
    return { kind: "lever", changes: [{ lever: a.lever, steps: steps || 0 }], vector: d.v, weights: d.w, cosponsors: [] };
  }
  function proposePosts(S, members, pm, outside = []) {
    const ins = members.filter(x => !outside.includes(x)), tot = coalitionSeats(S, ins) || 1, posts = {};
    for (const id of ins) if (id !== pm) posts[id] = Math.round(18 * seats(S, id) / tot);
    posts[pm] = Math.max(1, 18 - sum(Object.values(posts)));
    return posts;
  }

  // 14.1 交渉の開始（衆院選のあと、総辞職のあと）
  function openTalks(S, reason) {
    const order = Sim.state.alive(S).sort((a, b) => seats(S, b) - seats(S, a));
    S.talks = { round: 1, left: 3, reason, first: order[0], offer: null, history: [] };
    aiOffer(S);
    S.log.push({ type: "talksOpen", first: order[0] });
  }
  // 14.3 プレイヤーを含まない連立案（start から路線の近い党を加える）
  function aiPlan(S, start, withPlayer = false) {
    const p = S.parties[start];
    const cands = Sim.state.alive(S).filter(id => id !== start && (withPlayer || id !== "player") && !S.parties[id].independent)
      .sort((a, b) => A2(p.axes, S.parties[b].axes) - A2(p.axes, S.parties[a].axes));
    const members = [start];
    const agreements = p.flagship.slice(0, 2).map(f => ({ lever: f.lever, target: f.target }));
    for (const id of cands) {
      if (coalitionSeats(S, members) >= majority(S)) break;
      if (id === "player") { members.push(id); continue; }
      const plan = { pm: start, members: [...members, id], agreements };
      plan.posts = proposePosts(S, plan.members, start);
      if (utility(S, id, plan) >= Data.TUNING.AI_COALITION_ACCEPT) members.push(id);
    }
    const plan = { pm: start, members, agreements, outside: [] };
    plan.posts = proposePosts(S, members, start);
    plan.majority = coalitionSeats(S, members) >= majority(S);
    return plan;
  }
  // 14.6 相手が示す条件
  function aiOffer(S) {
    const t = S.talks; t.offer = null;
    if (t.first === "player") return;
    const plan = aiPlan(S, t.first, true);
    if (!plan.members.includes("player")) {
      const alt = aiPlan(S, t.first, false);
      // 自党抜きでは3党以上が要り、自党を入れると党の数が減らせるなら、自党を誘う
      const withMe = [t.first, "player"]; let k = 0;
      const rest = alt.members.filter(x => x !== t.first).sort((a, b) => S.parties[b].lower - S.parties[a].lower);
      while (coalitionSeats(S, withMe) < majority(S) && k < rest.length) withMe.push(rest[k++]);
      if (alt.majority && !(alt.members.length >= 3 && coalitionSeats(S, withMe) >= majority(S) && withMe.length < alt.members.length)) return;
      if (coalitionSeats(S, withMe) >= majority(S)) { plan.members = withMe; plan.posts = proposePosts(S, withMe, t.first); }
    }
    if (!plan.members.includes("player")) {
      if (Sim.util.A2(S.parties[t.first].axes, S.parties.player.axes) < Data.TUNING.OFFER_MIN_A2 || !S.parties.player.lower) return;
      plan.members.push("player"); plan.posts = proposePosts(S, plan.members, t.first);
    }
    if (coalitionSeats(S, plan.members) < majority(S)) return; // 自党を入れても過半数に届かない案は示さない
    t.offer = { pm: t.first, members: plan.members, posts: plan.posts, agreements: plan.agreements, outside: [], need: needPlayer(S, plan.members) };
  }
  const needPlayer = (S, members) => coalitionSeats(S, members.filter(x => x !== "player")) < majority(S) || upperShort(S, members);
  const upperShort = (S, members) => { const u = sum(members.filter(x => x !== "player").map(id => S.parties[id].upperA + S.parties[id].upperB)); return u < Sim.state.half(Sim.state.upperQuota(S)) && u + S.parties.player.upperA + S.parties.player.upperB >= Sim.state.half(Sim.state.upperQuota(S)); };

  // 14.6 自党の条件への相手の判定
  function evalCounter(S, c) {
    const pm = S.parties[c.pm];
    const need = needPlayer(S, c.members) ? 1 : .3;
    const F = (Sim.state.favorability(S, pm) - 50) / 50;
    const fair = seats(S, "player") / Math.max(1, coalitionSeats(S, c.members)) * 18;
    let cost = sum((c.agreements || []).filter(a => a.by === "player").map(a => Math.max(0, -Sim.votes.policyEval(S, pm, agreementBill(S, a))) * .5));
    cost += Math.max(0, (c.posts?.player || 0) - fair) * .08;
    cost += (c.wantPosts || []).filter(k => ["cs", "mof", "mofa"].includes(k)).length * .10;
    cost += Math.max(0, c.wantCommitteeChairs || 0) * .06;
    const V = .6 * need + .2 * F + .2 * (S.player.ties[c.pm] || 0) / 100 - cost + (c.threat ? .2 * need : 0) + Sim.state.rules(S).coalitionBias;
    return { accept: V >= Data.TUNING.COUNTER_ACCEPT, V, need };
  }
  function counter(S, c) {
    const t = S.talks; if (!t || !t.offer || t.left <= 0) return { ok: false };
    t.left--;
    const full = { ...t.offer, ...c, members: t.offer.members, pm: t.offer.pm };
    full.agreements = [...(c.dropAgreement ? t.offer.agreements.filter((_, i) => i !== c.dropAgreement - 1) : t.offer.agreements), ...(c.addAgreements || []).map(a => ({ ...a, by: "player" }))];
    if (c.outside) { full.outside = ["player"]; full.posts = { ...t.offer.posts, player: 0 }; }
    else full.posts = { ...t.offer.posts, player: c.posts ?? t.offer.posts.player };
    const ev = evalCounter(S, full);
    t.history.push({ kind: "counter", accept: ev.accept });
    if (ev.accept) { form(S, full); return { ok: true, ev }; }
    // 中間の案
    const mid = Math.round(((t.offer.posts.player || 0) + (full.posts.player || 0)) / 2);
    t.offer = { ...t.offer, posts: { ...t.offer.posts, player: mid }, agreements: [...t.offer.agreements, ...(c.addAgreements || []).slice(0, 1).map(a => ({ ...a, by: "player" }))], wantPosts: (c.wantPosts || []).slice(0, Math.max(0, mid - 1)), wantCommitteeChairs: Math.max(0, (c.wantCommitteeChairs || 0) - 1) };
    return { ok: false, ev };
  }
  function acceptOffer(S) { const t = S.talks; if (!t?.offer) return false; form(S, t.offer); return true; }
  // 14.2 自党の提案
  function propose(S, plan) {
    const t = S.talks; if (!t || t.left <= 0) return { ok: false, reason: "この回の提案は使い切った" };
    t.left--;
    plan.posts = plan.posts || proposePosts(S, plan.members, plan.pm, plan.outside || []);
    if (coalitionSeats(S, plan.members) < majority(S)) { t.history.push({ kind: "propose", accept: false }); return { ok: false, reason: "過半数に届かない" }; }
    const res = {};
    for (const id of plan.members) if (id !== "player") res[id] = utility(S, id, plan);
    const ok = Object.values(res).every(u => u >= 0);
    t.history.push({ kind: "propose", accept: ok, res });
    if (ok) form(S, plan);
    return { ok, res };
  }
  function evaluatePlan(S, plan) {
    plan.posts = plan.posts || proposePosts(S, plan.members, plan.pm, plan.outside || []);
    const res = {}; for (const id of plan.members) if (id !== "player") res[id] = utility(S, id, plan);
    return { res, seats: coalitionSeats(S, plan.members), majority: majority(S) };
  }
  // 回を終える：他党が自党抜きの連立を組もうとする（14.3）
  function endRound(S) {
    const t = S.talks; if (!t) return;
    const starts = Sim.state.alive(S).filter(id => id !== "player").sort((a, b) => seats(S, b) - seats(S, a)).slice(0, 2);
    for (const st of starts) {
      const plan = aiPlan(S, st, false);
      if (plan.majority && Sim.rng.chance(S, .5 + .2 * t.round)) { form(S, plan); return; }
    }
    t.round++; t.left = 3;
    if (t.round > 3) {
      const first = starts[0];
      form(S, { pm: first, members: [first], agreements: [], outside: [] });
      S.log.push({ type: "minority", pm: first });
      return;
    }
    aiOffer(S);
  }
  function form(S, plan) {
    if (plan.posts) { const tot = Object.values(plan.posts).reduce((a, b) => a + b, 0);
      if (tot !== 18) { const seatsTot = plan.members.reduce((a, id) => a + seats(S, id), 0) || 1;
        for (const id of plan.members) if (id !== plan.pm) plan.posts[id] = Math.max(plan.posts[id] || 0, Math.round(18 * seats(S, id) / seatsTot));
        plan.posts[plan.pm] = Math.max(1, 18 - plan.members.filter(id => id !== plan.pm).reduce((a, id) => a + (plan.posts[id] || 0), 0)); } }
    newGovernment(S, plan.pm, plan.members.filter(x => !(plan.outside || []).includes(x)), plan.outside || [], plan.posts, plan.agreements);
    if (plan.wantPosts) S.government.wantPosts = plan.wantPosts;
    S.government.committeeChairDemand = plan.wantCommitteeChairs || 0;
    if (S.committees) Sim.committees.ensure(S, { force: true, forceChairs: true });
    S.talks = null;
    S.schedule.lastLowerSupport = S.parties[plan.pm].support;
    if (S.government.coalition.includes("player")) S.player.cohesion = clamp(S.player.cohesion + 10, 0, 100);
    markCause(S, "連立の組み替え");
  }

  // 26.5 組閣
  function draftCabinet(S) {
    const g = S.government, draft = { posts: {}, nominees: {} };
    const myPosts = g.pm === "player" ? NONPM.length - sum(g.coalition.filter(x => x !== "player").map(x => g.posts[x] || 0)) : (g.posts.player || 0);
    // 連立相手の候補：自党が首相で、相手のポストも割り当てるときだけ作る（1ポストにつき2人）。
    // 他党が首相のときは自党のポストを自党議員から選ぶだけなので、他党の候補は作らない（26.5）
    for (const id of g.coalition) if (g.pm === "player" && id !== "player") {
      draft.nominees[id] = [];
      for (let i = 0; i < (g.posts[id] || 0) * 2; i++) draft.nominees[id].push(partnerProfile(S, id));
    }
    draft.civilians = g.pm === "player" ? [0, 1, 2, 3, 4].map(() => civilianProfile(S)) : [];
    draft.myPosts = Math.max(0, myPosts);
    return draft;
  }
  function partnerProfile(S, party) {
    const p = Sim.people.makePerson(S, { avg: 5.5 }); p.party = party; p.revealed = true; return p;
  }
  function civilianProfile(S) {
    const p = Sim.people.makePerson(S, { avg: 5 });
    p.policy = Sim.rng.int(S, 7, 10); p.coord = Sim.rng.int(S, 2, 5); p.debate = Sim.rng.int(S, 3, 6); p.risk = Math.round(Sim.rng.range(S, .01, .08) * 100) / 100; p.party = "civilian"; p.revealed = true;
    return p;
  }
  // plan: {postId: {party, memberId?, profileId?}}
  function checkCabinet(S, plan) {
    const g = S.government, d = S.cabinetDraft || { nominees: {}, civilians: [] };
    const used = new Set(); let civ = 0, mine = 0; const byParty = {};
    for (const [post, x] of Object.entries(plan)) {
      if (post === "pm") continue;
      if (!NONPM.includes(post)) return "役職が正しくない";
      // 候補のプール（26.5）：自党議員、首相が自党のときの連立相手の候補と民間人だけ
      if (x.memberId) {
        if (x.party && x.party !== "player") return "自党のポストには自党の議員を選ぶ";
        if (!S.player.legislators.some(m => m.id === x.memberId)) return "自党の議員ではない";
        if (used.has(x.memberId)) return "同じ議員を2つの役職に起用している"; used.add(x.memberId); mine++;
        if (Object.values(S.player.officers).includes(x.memberId)) return "党役員は閣僚を兼ねられない";
      } else if (x.profileId) {
        if (g.pm !== "player") return "自党のポストには自党の議員を選ぶ";
        const pool = x.party === "civilian" ? (d.civilians || []) : (d.nominees?.[x.party] || []);
        if (!pool.some(p => p.id === x.profileId)) return "候補にいない人を起用している";
        if (used.has(x.profileId)) return "同じ人を2つの役職に起用している"; used.add(x.profileId);
        if (x.party === "civilian") civ++; else byParty[x.party] = (byParty[x.party] || 0) + 1;
      } else return "起用する人を選ぶ";
    }
    if (g.pm === "player") {
      const total = Object.keys(plan).length; // 首相を含む
      if (civ > Math.floor(total / 2) - (total % 2 ? 0 : 1)) return "閣僚の過半数は国会議員でなければならない（憲法68条）";
      for (const id of g.coalition) if (id !== "player" && (byParty[id] || 0) !== (g.posts[id] || 0)) return `${S.parties[id].short}に${g.posts[id] || 0}ポストを割り当てる`;
    } else if (mine > (g.posts.player || 0)) return `自党のポストは${g.posts.player || 0}つ`;
    return null;
  }
  function setCabinet(S, plan) {
    const why = checkCabinet(S, plan); if (why) return { ok: false, reason: why };
    { const g0 = S.government;
      if (g0.pm === "player") { const free = S.player.legislators.filter(m => !Object.values(S.player.officers).includes(m.id)).length;
        const noms = Object.values(S.cabinetDraft?.nominees || {}).reduce((a, l) => a + l.length, 0);
        const maxFill = Math.min(NONPM.length, free + noms + Math.min((S.cabinetDraft?.civilians || []).length, Math.max(0, free + noms - 1)));
        if (Object.keys(plan).filter(k => k !== "pm").length < maxFill) return { ok: false, reason: "閣僚ポストを空席にしたまま組閣できない" }; }
      if (g0.pm !== "player") { const avail = S.player.legislators.filter(m => !Object.values(S.player.officers).includes(m.id)).length;
        const mine = Object.values(plan).filter(x => x.memberId).length;
        if (mine < Math.min(g0.posts.player || 0, avail)) return { ok: false, reason: "自党のポストを空席にしたまま組閣できない" }; } }
    const g = S.government, d = S.cabinetDraft, prev = g.cabinet || {};
    const cab = g.pm === "player" ? { pm: { party: "player", leader: true } }
      : { pm: { party: g.pm, leader: true }, ...Object.fromEntries(Object.entries(g.cabinet || {}).filter(([, x]) => x.party !== "player")) };
    let changedEarly = 0; const newly = [];
    for (const [post, x] of Object.entries(plan)) {
      if (post === "pm") continue;
      const entry = { party: x.party };
      if (x.memberId) entry.memberId = x.memberId;
      if (x.profileId) { const pool = [...Object.values(d.nominees).flat(), ...(d.civilians || [])]; entry.profile = pool.find(p => p.id === x.profileId); }
      if (prev[post] && prev[post].memberId && prev[post].memberId !== entry.memberId && prev[post].since !== undefined && S.t - prev[post].since < 6) changedEarly++;
      entry.since = prev[post] && (prev[post].memberId === entry.memberId && prev[post].profile?.id === entry.profile?.id) ? prev[post].since : S.t;
      cab[post] = entry;
      const m = entry.memberId && S.player.legislators.find(z => z.id === entry.memberId);
      if (m) { m.post = "cab:" + post; m.postSince = entry.since; if (entry.since === S.t) { m.loyalty = clamp(m.loyalty + 10, 0, 100); if (Sim.people.heavies(S).includes(m)) S.player.cohesion += 3; newly.push(m); } }
    }
    // 首班でない連立でも、他党の大臣を全員記録する。所管・官房長官・地方創生・閣法の効果は
    // 担当大臣の党が首班かどうかによらず効く（26.5）
    fillCabinet(S, cab);
    appointmentEffect(S, "player", newly);
    // 連立相手が強く望む役職を外した（26.5）
    for (const id of g.coalition) if (id !== "player") {
      const want = Object.entries(POSTS).filter(([, v]) => v.levers.some(l => S.parties[id].flagship.some(f => f.lever === l))).map(([k]) => k);
      if (want.length && !want.some(k => cab[k]?.party === id)) g.satisfaction[id] = clamp((g.satisfaction[id] ?? 60) - 5, 0, 100);
    }
    S.player.cohesion = clamp(S.player.cohesion - changedEarly * 4, 0, 100);
    const first = !g.cabinet;
    g.cabinet = cab;
    if (first && g.pm === "player") {
      const people = Object.values(cab).map(x => x.memberId ? S.player.legislators.find(m => m.id === x.memberId) : x.profile).filter(Boolean);
      const avgPop = people.length ? sum(people.map(p => p.popularity)) / people.length : 50;
      const women = people.length ? people.filter(p => p.gender === "f").length / people.length : 0;
      const avgAb = people.length ? sum(people.map(p => (p.policy + p.debate) / 2)) / people.length : 5;
      g.approval = clamp(g.approval + (avgPop - 50) * .2 + (women * 100 - 15) * .1 + (avgAb - 5) * 1.0, 0, 100);
    }
    S.cabinetDraft = null;
    S.log.push({ type: "cabinetFormed", first });
    return { ok: true };
  }
  function autoCabinet(S) {
    const g = S.government, d = S.cabinetDraft, plan = {};
    const free = S.player.legislators.filter(m => !Object.values(S.player.officers).includes(m.id));
    const score = (p, post) => p.policy + p.debate * .5 + (POSTS[post].spec && p.specialty === POSTS[post].spec ? 2 : 0) - p.risk * 5;
    const posts = [...NONPM];
    let mine;
    if (g.pm === "player") {
      // 連立相手のポストを、相手の候補から割り当てる
      for (const id of g.coalition) if (id !== "player") {
        let n = g.posts[id] || 0;
        const want = posts.filter(k => POSTS[k].levers.some(l => S.parties[id].flagship.some(f => f.lever === l)));
        const pool = [...(d.nominees[id] || [])];
        for (const k of [...want, ...posts]) {
          if (n <= 0) break; if (plan[k]) continue;
          const best = pool.sort((a, b) => score(b, k) - score(a, k)).shift(); if (!best) break;
          plan[k] = { party: id, profileId: best.id }; n--;
        }
      }
      mine = posts.filter(k => !plan[k]);
    } else {
      // 他党が首相のときは自党のポストだけを選ぶ。求めた役職を先に取り、
      // 残りは他党が取る役職（看板政策の所管を先に、次に役職の並び順）を除いた中から取る
      const wanted = [...new Set(g.wantPosts || [])].filter(k => NONPM.includes(k)).slice(0, g.posts.player || 0);
      const taken = new Set(wanted);
      for (const id of g.coalition) if (id !== "player") {
        let n = g.posts[id] || 0;
        const want = posts.filter(k => POSTS[k].levers.some(l => S.parties[id].flagship.some(f => f.lever === l)));
        for (const k of [...want, ...posts]) {
          if (n <= 0) break; if (taken.has(k)) continue;
          taken.add(k); n--;
        }
      }
      mine = [...wanted, ...posts.filter(k => !taken.has(k))].slice(0, g.posts.player || 0);
    }
    const pool = [...free], rest = [];
    for (const k of mine) {
      const best = pool.sort((a, b) => score(b, k) - score(a, k)).shift();
      if (best) plan[k] = { party: "player", memberId: best.id }; else rest.push(k);
    }
    if (g.pm === "player" && rest.length) {
      // 民間人は同じ人を繰り返し起用しない。閣僚の過半数は国会議員（憲法68条）なので、
      // 国会議員の閣僚の数−1人までにとどめ、足りない役職は空席のままにする
      const civPool = [...(d.civilians || [])];
      const cap = Math.max(0, Object.keys(plan).length - 1);
      for (const k of rest.slice(0, cap)) {
        const c = civPool.sort((a, b) => score(b, k) - score(a, k)).shift();
        if (c) plan[k] = { party: "civilian", profileId: c.id };
      }
    }
    return plan;
  }
  // 26.5 大臣ポストを取る効果。支持率そのものは直接増やさず、認知度・信頼・最近の評価を動かす。
  // 人数が多いほど効きは薄まる（平方根）。信頼と最近の評価は起用した人の政策の能力で符号が変わる
  function appointmentEffect(S, partyId, people) {
    if (!people.length || !S.parties[partyId]) return;
    const n = people.length, avg = sum(people.map(p => p.policy ?? 5)) / n, root = Math.sqrt(n);
    const aware = Math.min(6, 1.5 * root), trust = (avg - 5) * .4, recent = .03 * root + (avg - 5) * .02;
    const p = S.parties[partyId];
    if (partyId === "player") {
      S.player.attention = clamp(S.player.attention + aware, 0, 100);
      S.player.trust = clamp(S.player.trust + trust, 0, 100);
    } else {
      if (p.awareness !== undefined) p.awareness = clamp(p.awareness + aware, 5, 97);
      if (p.trustVal !== undefined) p.trustVal = clamp(p.trustVal + trust, 5, 95);
    }
    Sim.supportModel.addRecent(S, partyId, S.segments.map(() => recent));
  }
  // 26.5 他党の大臣を、割り当てられたポストの数だけ記録する。自党のポストはプレイヤーが選ぶので埋めない。
  // 看板政策を所管する役職を先に取り、首相の党は官房長官・財務・外務を先に取る
  function fillCabinet(S, cab) {
    const g = S.government; if (!g) return cab;
    const counts = {};
    for (const [post, x] of Object.entries(cab)) if (post !== "pm") counts[x.party] = (counts[x.party] || 0) + 1;
    const order = [g.pm, ...g.coalition.filter(id => id !== g.pm)];
    for (const id of order) {
      if (id === "player" || !S.parties[id]) continue;
      let want = (g.posts[id] || 0) - (counts[id] || 0);
      if (want <= 0) continue;
      const flagship = NONPM.filter(k => POSTS[k].levers.some(l => S.parties[id].flagship.some(f => f.lever === l)));
      const key = id === g.pm ? ["cs", "mof", "mofa"] : [];
      const newly = [];
      for (const post of [...new Set([...key, ...flagship, ...NONPM])]) {
        if (want <= 0) break;
        if (cab[post]) continue;
        const profile = partnerProfile(S, id);
        cab[post] = { party: id, profile, since: S.t };
        newly.push(profile); want--;
      }
      appointmentEffect(S, id, newly);
    }
    return cab;
  }
  // 既存の保存データで他党の大臣が記録されていない内閣を、読み込んだときに埋める
  function ensureCabinet(S) {
    const g = S.government; if (!g || S.cabinetDraft) return;
    if (!g.cabinet) { if (g.coalition.includes("player")) return; g.cabinet = { pm: { party: g.pm, leader: true } }; }
    fillCabinet(S, g.cabinet);
  }
  const effectivePolicy = (person, post) => Math.min(10, (person?.policy ?? 5) + (POSTS[post]?.spec && person?.specialty === POSTS[post].spec ? 2 : 0));
  // 所管の閣法の担当大臣。法案が動かす水準を所管する役職の中で、政策の能力が一番高い人
  function billMinister(S, bill) {
    if (!bill || bill.kind !== "cabinet") return null;
    let best = null;
    for (const c of bill.changes || []) {
      const post = Object.keys(POSTS).find(p => POSTS[p].levers.includes(c.lever));
      const person = post && minister(S, post);
      if (!person) continue;
      const policy = effectivePolicy(person, post);
      if (!best || policy > best.policy) best = { post, person, party: S.government.cabinet[post].party, policy };
    }
    return best;
  }
  // 画面に出す大臣ポストの効果（26.5）。自党の大臣と、誰が持っても効く役職を出す
  function effectLines(S) {
    const g = S.government, cab = g?.cabinet; if (!cab) return [];
    const lines = [];
    for (const post of NONPM) {
      const x = cab[post]; if (!x) continue;
      const m = minister(S, post); if (!m) continue;
      const mine = x.party === "player";
      if (post === "cs") lines.push(`内閣官房長官（${m.name}）：内閣支持率に毎月 ${(m.debate - 5) * .2 >= 0 ? "+" : ""}${((m.debate - 5) * .2).toFixed(1)}`);
      else if (post === "region") lines.push(`地方創生担当大臣（${m.name}）：${mine ? "自党" : S.parties[x.party]?.short || ""}の市町村長が増えやすくなる`);
      else if (mine && POSTS[post].levers.length) {
        const pol = effectivePolicy(m, post);
        lines.push(`${POSTS[post].name}（${m.name}）：所管の政策の効果 ×${(.9 + pol * .02).toFixed(2)}、所管の閣法の判定値 ${(pol - 5) * .01 >= 0 ? "+" : ""}${((pol - 5) * .01).toFixed(2)}${pol >= 8 ? "、委員会審議が1か月短い" : ""}`);
      } else if (mine) lines.push(`${POSTS[post].name}（${m.name}）：就任で認知度・信頼・最近の評価が動く`);
    }
    return lines;
  }
  function removeMinister(S, memberId) {
    const g = S.government; if (!g.cabinet) return;
    for (const [k, x] of Object.entries(g.cabinet)) if (x.memberId === memberId) { delete g.cabinet[k]; const m = S.player.legislators.find(z => z.id === memberId); if (m) { m.post = null; m.postSince = null; } }
  }
  const minister = (S, post) => { const x = S.government.cabinet?.[post]; if (!x) return null; return x.memberId ? S.player.legislators.find(m => m.id === x.memberId) : x.profile || null; };
  function ministerFor(S, lever) { const k = Object.keys(POSTS).find(p => POSTS[p].levers.includes(lever)); return k ? minister(S, k) : null; }
  function reshuffle(S) {
    const g = S.government;
    if (g.lastReshuffle !== null && S.t - g.lastReshuffle >= 12 || g.lastReshuffle === null) g.approval = clamp(g.approval + 3, 0, 100);
    g.lastReshuffle = S.t;
    S.cabinetDraft = draftCabinet(S);
  }

  // 13.1, 13.3 解散の意欲（他党が首相のとき）
  function desire(S) {
    const g = S.government, pm = S.parties[g.pm];
    if (!pm || g.pm === "player") return 0;
    const since = S.t - S.schedule.lastLowerAt; if (since < 12 || S.t < 6) return 0;
    let d = (pm.support - S.schedule.lastLowerSupport) * .05 + (g.approval - 40) * .01 + since / 12 * .08;
    // 13.3 連立相手の反対：議席が減る見込みの党
    const fc = Sim.elections.forecastLower(S);
    const ct = coalitionSeats(S, g.coalition) || 1;
    for (const id of g.coalition) if (id !== g.pm && id !== "player" && (fc.seats[id] || 0) < seats(S, id)) d -= .15 * seats(S, id) / ct;
    if (g.coalition.includes("player") && g.playerWind === "no") d -= .15 * seats(S, "player") / ct;
    return d;
  }
  function monthlyDissolution(S) {
    const g = S.government, T = Data.TUNING;
    if (S.schedule.pendingElection) return;
    // 解散が決まって賛否を聞いているあいだは、聞き直したり判定をやり直したりしない（13.1）
    if (S.offers.some(o => o.type === "windStance" && o.decided)) return;
    if (g.pm !== "player") {
      const d = desire(S); S.schedule.mood = d;
      if (d > T.DISSOLVE_WIND) {
        S.schedule.wind = 1; S.schedule.windMonths++;
        if (S.schedule.windMonths === 1) S.log.push({ type: "wind" });
        // 賛否を聞くのは解散風のときではなく、解散が決まったときだけ（13.1）
        if (d > T.DISSOLVE_GO && Sim.rng.chance(S, .5)) {
          if (g.coalition.includes("player")) { Sim.deals.offer(S, { type: "windStance", from: g.pm, decided: true, dueAt: S.t }); return; }
          dissolve(S, g.pm); return;
        }
        if (S.schedule.windMonths >= 2 && d <= T.DISSOLVE_GO) { S.schedule.wind = 0; S.schedule.windMonths = 0; S.log.push({ type: "windStop" }); }
      } else if (S.schedule.wind) { S.schedule.wind = 0; S.schedule.windMonths = 0; S.log.push({ type: "windStop" }); }
    } else if (S.schedule.trialBalloonAt === S.t - 1) {
      // 13.2 観測気球への反応
      const fc = Sim.elections.forecastLower(S), react = {};
      for (const id of g.coalition) if (id !== "player") react[id] = (fc.seats[id] || 0) > seats(S, id) ? "賛成" : (fc.seats[id] || 0) === seats(S, id) ? "様子見" : "反対";
      S.log.push({ type: "balloonReaction", react });
    }
    // 13.4 不信任案
    if (Sim.bills.inSession(S) && g.approval < 30 && Sim.rng.chance(S, .2) && S.t - S.schedule.lastLowerAt >= 1) noConfidence(S);
  }
  function respondWind(S, o, accept) {
    const g = S.government; g.playerWind = accept ? "yes" : "no";
    if (!accept && S.parties[o.from]) Sim.state.shiftFav(S.parties[o.from], -3);
    // 解散が決まったうえで聞いているので、反対でも解散は行われる（13.1）
    if (o.decided && !S.schedule.pendingElection) dissolve(S, o.from);
    return true;
  }

  // 14.4 連立離脱の理由。理由の根拠（credibility）は路線・公約の距離と直近の出来事で決まる。
  // 根拠が強い理由ほど有権者と他党に受け入れられ、弱い理由は言い訳と見られる
  const LEAVE_REASONS = [
    { key: "policy", name: "政策の不一致" },
    { key: "manifesto", name: "公約との食い違い" },
    { key: "cabinet", name: "閣僚人事への不満" },
    { key: "scandal", name: "不祥事への対応" },
    { key: "budget", name: "予算の扱い" },
    { key: "none", name: "理由を示さない" },
  ];
  const recentLog = (S, types, months = 6) => (S.log || []).filter(e => types.includes(e.type) && (e.t === undefined || S.t - e.t <= months)).length;
  function leaveOptions(S, id = "player") {
    const g = S.government, me = S.parties[id], pm = S.parties[g?.pm];
    if (!g || !me || !pm) return LEAVE_REASONS.map(r => ({ ...r, credibility: 0, note: "" }));
    const agreePm = A2(me.axes, pm.axes);
    const failed = (g.agreements || []).filter(a => a.failed).length;
    const unmet = (g.agreements || []).filter(a => !a.done).length;
    const manifestoDist = 1 - A2(me.manifesto || me.axes, pm.axes);
    const tot = coalitionSeats(S, g.coalition) || 1;
    const fairPosts = seats(S, id) / tot * 18, postGap = fairPosts - (g.posts[id] || 0);
    const scandals = recentLog(S, ["gaffe", "scandalOther", "forcedResignation"]) + (g.scandalDrag ? 1 : 0);
    const budgetBad = recentLog(S, ["interimBudget"]) + failed;
    const cred = {
      policy: clamp(.15 + (1 - agreePm) * 1.1, .05, .95),
      manifesto: clamp(.1 + manifestoDist * .9 + failed * .18 + unmet * .05, .05, .95),
      cabinet: clamp(.15 + Math.max(0, postGap) * .22 + ((g.wantPosts || []).length ? .15 : 0), .05, .9),
      scandal: clamp(.1 + scandals * .3 + Math.max(0, 35 - g.approval) * .01, .05, .95),
      budget: clamp(.15 + budgetBad * .25 + ((S.player?.budgetPromises || []).length ? .1 : 0), .05, .9),
      none: 0,
    };
    const notes = {
      policy: `首相の党との路線の一致度${Math.round(agreePm * 100)}`,
      manifesto: `公約と首相の党の路線の距離${Math.round(manifestoDist * 100)}、未達成の政策合意${unmet}件`,
      cabinet: `議席の割合では${fairPosts.toFixed(1)}ポスト、いま${g.posts[id] || 0}ポスト`,
      scandal: `直近の失言・不祥事${scandals}件、内閣支持率${Math.round(g.approval)}%`,
      budget: `期限を過ぎた政策合意${failed}件`,
      none: "説明がない分、批判を受ける",
    };
    return LEAVE_REASONS.map(r => ({ ...r, credibility: cred[r.key], note: notes[r.key] }));
  }
  // 13.2 解散の大義の選択肢。根拠は直近の出来事・公約・内閣支持率で決まる
  const DISSOLVE_CAUSES = [
    { key: "flagship", name: "看板政策の信を問う" },
    { key: "manifesto", name: "公約の修正の信を問う" },
    { key: "bill", name: "主要法案・予算の成立" },
    { key: "coalition", name: "連立の組み替え" },
    { key: "continuity", name: "政権の継続の是非" },
    { key: "none", name: "大義を示さない" },
  ];
  function dissolveOptions(S) {
    const g = S.government, since = S.t - 6;
    const causeAt = label => (S.causeLog || []).some(x => typeof x === "object" && x.label === label && x.t >= since);
    const bill = [...(S.billHistory || [])].reverse().find(b => b.t !== null && b.t >= since && b.passed && ((b.kind === "budget" || b.kind === "supplementary") || (b.salience ?? .5) >= .5));
    const termNear = S.schedule.lowerElection - S.t <= 12;
    const cred = {
      flagship: causeAt("看板政策の発表") ? .9 : .25,
      manifesto: causeAt("公約の修正") ? .9 : .2,
      bill: bill ? .9 : .2,
      coalition: causeAt("連立の組み替え") ? .85 : .2,
      continuity: clamp(.3 + Math.max(0, (g?.approval ?? 40) - 40) * .015 + (termNear ? .3 : 0), .1, .9),
      none: 0,
    };
    const notes = {
      flagship: causeAt("看板政策の発表") ? "直近6か月に看板政策を発表した" : "直近6か月に看板政策の発表がない",
      manifesto: causeAt("公約の修正") ? "直近6か月に公約を修正した" : "直近6か月に公約の修正がない",
      bill: bill ? "直近6か月に主要法案か予算が成立した" : "直近6か月に主要法案・予算の成立がない",
      coalition: causeAt("連立の組み替え") ? "直近6か月に連立の組み替えがあった" : "直近6か月に連立の組み替えがない",
      continuity: `内閣支持率${Math.round(g?.approval ?? 0)}%${termNear ? "、任期満了が近い" : ""}`,
      none: "「大義のない解散」と批判される",
    };
    return DISSOLVE_CAUSES.map(c => ({ ...c, credibility: cred[c.key], note: notes[c.key] }));
  }
  // 13.2 自党が首相のときの解散
  function dissolve(S, by, causeKey) {
    const g = S.government;
    let cause = null;
    if (by === "player") {
      const snap = S.schedule.trialBalloonAt === null || S.t - S.schedule.trialBalloonAt > 3;
      if (snap) { S.schedule.snap = true; for (const id of g.coalition) if (id !== "player") { Sim.state.shiftFav(S.parties[id], -10); g.satisfaction[id] = clamp((g.satisfaction[id] ?? 60) - 15, 0, 100); } }
      if (causeKey !== undefined) {
        cause = dissolveOptions(S).find(c => c.key === causeKey) || dissolveOptions(S).at(-1);
        const k = cause.credibility;
        if (cause.key === "none" || k < .35) { Sim.supportModel.shock(S, "player", -.3 - (cause.key === "none" ? .1 : 0)); g.approval = clamp(g.approval - 3, 0, 100); S.log.push({ type: "noCause", cause: cause.name }); }
        else {
          Sim.supportModel.shock(S, "player", (k - .35) * .8);
          g.approval = clamp(g.approval + (k - .5) * 4, 0, 100);
          S.player.trust = clamp(S.player.trust + (k - .5) * 3, 0, 100);
        }
        const boost = Math.round((k - .4) * 4);
        if (boost) { const b = S.player.campaignBoost = S.player.campaignBoost || {}; b.pr = clamp((b.pr || 0) + boost, -2, 6); }
        for (const id of g.coalition) if (id !== "player") { Sim.state.shiftFav(S.parties[id], Math.round((k - .55) * 12)); g.satisfaction[id] = clamp((g.satisfaction[id] ?? 60) + (k - .55) * 16, 0, 100); }
        cause = { key: cause.key, name: cause.name, credibility: Math.round(k * 100) / 100, t: S.t };
      } else if (!hasCause(S)) { Sim.supportModel.shock(S, "player", -.3); g.approval = clamp(g.approval - 3, 0, 100); S.log.push({ type: "noCause" }); }
      else cause = { key: "auto", name: causeReason(S), credibility: .8, t: S.t };
    } else cause = { key: "auto", name: causeReason(S) || "首相の判断", credibility: .5, t: S.t };
    S.schedule.dissolveCause = cause;
    S.schedule.pendingElection = "lower"; S.schedule.dissolvedAt = S.t; S.schedule.wind = 0; S.schedule.windMonths = 0; g.playerWind = null;
    S.log.push({ type: "dissolved", by, cause: cause?.name || null, credibility: cause?.credibility ?? null });
  }
  // 13.2 解散の大義。首相が国民に信を問う理由は、自分で作れる
  // （看板政策の発表・公約の修正・主要法案や予算の成立など）。大義がなくても解散自体は止まらない
  function causeReason(S) {
    if (S.schedule.lowerElection - S.t <= 12) return "任期満了が近い";
    const since = S.t - 6;
    const ev = (S.causeLog || []).filter(x => (typeof x === "number" ? x : x.t) >= since).pop();
    if (ev !== undefined) return typeof ev === "number" ? "直近の政治的な出来事" : ev.label;
    for (const b of [...S.billHistory].reverse()) {
      if (b.t === null || b.t < since) continue;
      if (!b.passed && (b.salience ?? .5) >= .5) return "主要法案の否決";
      if (!b.passed) continue;
      if (b.kind === "amendment") return "憲法改正の発議";
      if ((b.changes || []).some(c => c.lever === "vatStd" || c.lever === "vatFood")) return "消費税率の変更";
      if (b.kind === "budget" || b.kind === "supplementary") return "予算の成立";
      if ((b.sponsor === "player" || b.kind === "cabinet" || (b.cosponsors || []).includes("player")) && (b.salience ?? .5) >= .5) return "主要法案の成立";
    }
    return null;
  }
  const hasCause = S => causeReason(S) !== null;
  const markCause = (S, label) => { (S.causeLog = S.causeLog || []).push({ t: S.t, label: label || "直近の政治的な出来事" }); if (S.causeLog.length > 50) S.causeLog.shift(); };
  // 13.4 不信任案
  function noConfidence(S) {
    const g = S.government;
    markCause(S, "内閣不信任案の提出");
    if (g.coalition.includes("player") && g.pm !== "player") { Sim.deals.offer(S, { type: "noConfidence", from: oppositionFirst(S), role: "vote", dueAt: S.t }); return; }
    resolveNoConfidence(S, g.pm === "player" ? "no" : "yes");
  }
  function resolveNoConfidence(S, playerVote) {
    const g = S.government; let yes = 0, no = 0;
    for (const id of Sim.state.rivals(S)) { const s = seats(S, id); if (g.coalition.includes(id) && (g.satisfaction[id] ?? 60) >= 30 || id === g.pm) no += s; else yes += s; }
    if (playerVote === "yes") yes += seats(S, "player"); else no += seats(S, "player");
    S.log.push({ type: "noConfidence", passed: yes > no, yes, no });
    if (playerVote === "yes" && g.coalition.includes("player") && g.pm !== "player") leaveCoalition(S, "player");
    if (yes <= no) return;
    if (g.pm === "player") { Sim.deals.offer(S, { type: "noConfidence", from: "player", role: "pm", dueAt: S.t }); return; }
    if (desire(S) >= .3) dissolve(S, g.pm); else { S.log.push({ type: "resign", pm: g.pm }); openTalks(S, "resign"); }
  }
  function respondNoConfidence(S, o, accept) {
    if (o.role === "vote") { resolveNoConfidence(S, accept ? "yes" : "no"); return true; }
    if (accept) dissolve(S, "player"); else { S.log.push({ type: "resign", pm: "player" }); openTalks(S, "resign"); }
    return true;
  }
  // 14.4 連立の維持（毎月）
  function monthlyCoalition(S) {
    const g = S.government;
    if (g.pm === "player") S.stats.pmMonths++;
    if (g.coalition.includes("player")) S.stats.coalitionMonths++;
    const tot = coalitionSeats(S, g.coalition) || 1;
    for (const id of [...g.coalition]) {
      if (id === g.pm) continue;
      if (id === "player") continue;
      let s = g.satisfaction[id] ?? 60;
      if ((g.posts[id] || 0) / 18 < seats(S, id) / tot) s -= 1;
      if (g.approval < 30) s -= 2;
      g.satisfaction[id] = clamp(s, 0, 100);
      if (s < 20) { if (g.warn[id]) leaveCoalition(S, id); else { g.warn[id] = true; S.log.push({ type: "leaveWarning", party: id }); } }
      else g.warn[id] = false;
    }
    // 自党が連立相手のとき：首相の党の満足度
    if (g.coalition.includes("player") && g.pm !== "player") {
      if (g.pmSat < 20) { if (g.warn.player) { leaveCoalition(S, "player"); S.log.push({ type: "expelled" }); } else { g.warn.player = true; S.log.push({ type: "leaveWarning", party: "pmToPlayer" }); } }
      else g.warn.player = false;
    }
    // 政策合意の期限
    for (const a of g.agreements) {
      if (a.done || a.failed) continue;
      if (Math.abs(S.levers[a.lever].value - a.target) < Data.levers[a.lever].step / 2 || (a.start !== undefined && Math.sign(a.target - a.start) === Math.sign(S.levers[a.lever].value - a.start) && S.levers[a.lever].value !== a.start)) {
        a.done = true; for (const id of g.coalition) if (id !== g.pm && id !== "player") g.satisfaction[id] = clamp((g.satisfaction[id] ?? 60) + 10, 0, 100);
        if (a.by === "player" && g.pm !== "player") S.log.push({ type: "agreementDone", lever: a.lever });
      } else if (S.t > a.due) { a.failed = true; for (const id of g.coalition) if (id !== g.pm) { if (id === "player") continue; g.satisfaction[id] = clamp((g.satisfaction[id] ?? 60) - 15, 0, 100); } }
    }
    // 14.5 内閣支持率
    const ind = S.indicators;
    const mood = Sim.indicators.mood(S);
    let dA = mood * 10 + Sim.rng.range(S, -1, 1) - (g.scandalDrag || 0) * 1.5;
    const cs = minister(S, "cs"); if (cs) dA += (cs.debate - 5) * .2; // 官房長官の党によらず効く（26.5）
    g.approval = clamp(g.approval + dA + (40 - g.approval) * .02, 0, 100);
    if (g.scandalDrag) { if (Sim.rng.chance(S, .3)) { g.approval = clamp(g.approval - 5, 0, 100); g.scandalDrag = 0; S.log.push({ type: "forcedResignation" }); } }
    // 26.5 失言
    if (g.cabinet) for (const [post, x] of Object.entries(g.cabinet)) {
      const m = minister(S, post); if (!m || post === "pm") continue;
      if (Sim.rng.chance(S, (10 - m.debate) * .004)) { g.approval = clamp(g.approval - 3, 0, 100); m.popularity = clamp(m.popularity - 10, 0, 100); S.log.push({ type: "gaffe", name: m.name, post: POSTS[post].name }); break; }
    }
    void ind;
  }
  function leaveCoalition(S, id, reasonKey) {
    const g = S.government;
    const partners = g.coalition.filter(x => x !== id);
    let reason = null;
    if (id === "player" && reasonKey !== undefined) {
      reason = leaveOptions(S, id).find(r => r.key === reasonKey) || leaveOptions(S, id).at(-1);
      const k = reason.credibility;
      S.player.trust = clamp(S.player.trust + (k - .45) * 7, 0, 100);
      Sim.supportModel.shock(S, "player", (k - .45) * .9);
      for (const pid of partners) {
        if (!S.parties[pid]) continue;
        Sim.state.shiftFav(S.parties[pid], Math.round(-14 + k * 10));
        Sim.state.addTies(S, pid, Math.round(-18 + k * 12));
        S.parties[pid].trustInUs = clamp((S.parties[pid].trustInUs ?? .7) + (k - .5) * .16, 0, 1);
      }
      for (const pid of Sim.state.rivals(S)) if (!partners.includes(pid)) { Sim.state.shiftFav(S.parties[pid], Math.round(k * 5)); Sim.state.addTies(S, pid, Math.round(k * 4)); }
      reason = { key: reason.key, name: reason.name, credibility: Math.round(k * 100) / 100, t: S.t, from: [...partners] };
      S.player.lastCoalitionExit = reason;
    } else if (id !== "player") {
      const opts = leaveOptions(S, id).filter(r => r.key !== "none");
      const best = opts.sort((a, b) => b.credibility - a.credibility)[0];
      reason = { key: best.key, name: best.name, credibility: Math.round(best.credibility * 100) / 100, t: S.t };
    }
    g.coalition = g.coalition.filter(x => x !== id); delete g.posts[id]; delete g.satisfaction[id];
    if (g.cabinet) for (const [k, x] of Object.entries(g.cabinet)) if (x.party === id) delete g.cabinet[k];
    if (S.parties[id]) S.parties[id].ruling = false;
    markCause(S, "連立の組み替え");
    S.log.push({ type: "leftCoalition", party: id, reason: reason?.name || null, credibility: reason?.credibility ?? null });
    return reason;
  }
  // 11.5(c) 連立相手からの要望（自党が首相）
  function partnerRequests(S) {
    const g = S.government;
    for (const id of g.coalition) {
      if (id === "player" || (g.satisfaction[id] ?? 60) >= 55 || !Sim.rng.chance(S, .10)) continue;
      const p = S.parties[id], c = Sim.bills.rivalChoice(S, p);
      if (c && Sim.rng.chance(S, .6)) Sim.deals.offer(S, { type: "partnerRequest", from: id, kind: "policy", lever: c.lever, steps: c.steps });
      else { const cat = Object.keys(Data.budgetCategories).sort((a, b) => Sim.util.agreement(p.axes, Data.budgetCategories[b].v, Data.budgetCategories[b].w) - Sim.util.agreement(p.axes, Data.budgetCategories[a].v, Data.budgetCategories[a].w))[0]; Sim.deals.offer(S, { type: "partnerRequest", from: id, kind: "budget", cat, pct: 2 }); }
      break;
    }
  }
  function respondPartnerRequest(S, o, accept) {
    const g = S.government;
    if (!accept) { g.satisfaction[o.from] = clamp((g.satisfaction[o.from] ?? 60) - 5, 0, 100); return true; }
    g.satisfaction[o.from] = clamp((g.satisfaction[o.from] ?? 60) + 8, 0, 100);
    if (o.kind === "policy") { const b = Sim.bills.makeLeverBill(S, "player", [{ lever: o.lever, steps: o.steps }], "cabinet"); Sim.bills.submit(S, b); }
    else (S.player.budgetPromises = S.player.budgetPromises || []).push({ cat: o.cat, pct: o.pct });
    return true;
  }
  // 14.6 連立相手に要求する（自党が首班でない連立与党）
  function demand(S, d) {
    const g = S.government;
    const log = S.player.demandLog = S.player.demandLog || {};
    if (log.last === S.t) return { ok: false, reason: "連立相手への要求は月1回まで" };
    if (log[d.kind] != null && S.t - log[d.kind] < 3) return { ok: false, reason: "同じ種類の要求は3か月に1回まで" };
    if (d.kind === "post" && (g.posts.player || 0) >= NONPM.length) return { ok: false, reason: "自党のポストはこれ以上増やせない" };
    if (d.kind === "policy" && S.bills.some(b => (b.changes || []).some(c => c.lever === d.lever))) return { ok: false, reason: "同じ政策の法案が審議中" };
    log.last = S.t; log[d.kind] = S.t;
    const c = { pm: g.pm, members: g.coalition, posts: { ...g.posts }, agreements: [], wantPosts: [], threat: !!d.threat };
    if (d.kind === "policy") c.agreements = [{ lever: d.lever, target: d.target, by: "player" }];
    if (d.kind === "post") c.posts.player = (g.posts.player || 0) + 1;
    if (d.kind === "committee") c.wantCommitteeChairs = 1;
    if (d.kind === "budget") c.agreements = [];
    const ev = evalCounter(S, c);
    S.log.push({ type: "demand", kind: d.kind, accepted: ev.accept });
    if (ev.accept) {
      if (d.kind === "policy") { const cur = S.levers[d.lever].value, step = Data.levers[d.lever].step; const steps = Math.max(-3, Math.min(3, Math.round((d.target - cur) / step))); if (steps) { const b = Sim.bills.makeLeverBill(S, g.pm, [{ lever: d.lever, steps }], "cabinet"); Sim.bills.submit(S, b); } g.agreements.push({ lever: d.lever, target: d.target, due: S.t + 12, by: "player", start: cur }); }
      if (d.kind === "post") { g.posts.player = (g.posts.player || 0) + 1; g.posts[g.pm] = Math.max(1, (g.posts[g.pm] || 1) - 1); S.cabinetDraft = draftCabinet(S); }
      if (d.kind === "committee") { g.committeeChairDemand = (g.committeeChairDemand || 0) + 1; Sim.committees.ensure(S, { force: true, forceChairs: true }); }
      if (d.kind === "budget") (S.player.budgetPromises = S.player.budgetPromises || []).push({ cat: d.cat, pct: d.pct || 2, from: g.pm });
      if (d.kind === "fire") removeMinister(S, null);
      if (d.kind === "dissolve") g.playerWind = d.value;
      g.pmSat = clamp(g.pmSat - 3, 0, 100);
      return { ok: true, ev };
    }
    if (d.threat) { g.pmSat = clamp((g.pmSat ?? 60) - 10, 0, 100); const pm = S.parties[g.pm]; if (pm) { Sim.state.shiftFav(pm, -5); pm.trustInUs = clamp((pm.trustInUs ?? .5) - .1, 0, 1); }
      S.player.threatPressure = (S.player.threatPressure || 0) + 1; S.log.push({ type: "demandThreatRejected" });
      return { ok: false, ev, threatened: true }; }
    return { ok: false, ev };
  }
  function onBillDone(S, b, passed) {
    const g = S.government; if (!g) return;
    if (passed) for (const id of g.coalition) if (id !== g.pm && id !== "player") {
      let d = 0;
      for (const f of S.parties[id].flagship) { const c = (b.changes || []).find(x => x.lever === f.lever); if (!c) continue;
        const before = S.levers[c.lever].value - c.steps * Data.levers[c.lever].step;
        d += Math.abs(S.levers[c.lever].value - f.target) < Math.abs(before - f.target) ? 8 : Math.abs(S.levers[c.lever].value - f.target) > Math.abs(before - f.target) ? -8 : 0; }
      if ((g.agreements || []).some(a => a.by === id && (b.changes || []).some(c => c.lever === a.lever))) d += 4;
      if (d) g.satisfaction[id] = clamp((g.satisfaction[id] ?? 60) + clamp(d, -8, 12), 0, 100);
    }
    if (b.kind === "cabinet") for (const id of g.coalition) if (id !== g.pm && id !== "player" && b.firstTally?.parties[id]?.att === "no") g.satisfaction[id] = clamp((g.satisfaction[id] ?? 60) - 5 * (b.salience ?? .5) * 10 / 5, 0, 100);
    if (!passed && (b.salience ?? .5) >= .5) markCause(S, "主要法案の否決");
  }
  Sim.cabinet = { POSTS, NONPM, newGovernment, oppositionFirst, utility, proposePosts, openTalks, aiPlan, aiOffer, evalCounter, counter, acceptOffer, propose, evaluatePlan, endRound, form, draftCabinet, checkCabinet, setCabinet, autoCabinet, removeMinister, minister, ministerFor, reshuffle, desire, monthlyDissolution, respondWind, dissolve, hasCause, causeReason, markCause, noConfidence, resolveNoConfidence, respondNoConfidence, monthlyCoalition, leaveCoalition, leaveOptions, dissolveOptions, LEAVE_REASONS, DISSOLVE_CAUSES, partnerRequests, respondPartnerRequest, demand, onBillDone, majority, coalitionSeats, fillCabinet, ensureCabinet, effectivePolicy, billMinister, effectLines, appointmentEffect };
})();
