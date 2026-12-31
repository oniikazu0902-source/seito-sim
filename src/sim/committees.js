"use strict";
// 仕様 26.8 委員会のポスト。委員数は議席率、委員長は各派協議（交渉）で決める。
(() => {
  const { clamp, sum, A2, ym } = Sim.util;
  const HOUSES = ["lower", "upper"];
  const houseName = h => h === "upper" ? "参院" : "衆院";
  const seatsOf = (S, id, house) => house === "upper" ? (S.parties[id]?.upperA || 0) + (S.parties[id]?.upperB || 0) : (S.parties[id]?.lower || 0);
  const houseTotal = (S, house) => sum(Sim.state.alive(S).map(id => seatsOf(S, id, house)));
  const govIds = S => S.government ? [...S.government.coalition, ...(S.government.outside || [])] : [];
  const isGov = (S, id) => govIds(S).includes(id);
  const govSeats = (S, house) => sum(govIds(S).map(id => seatsOf(S, id, house)));
  const govMajority = (S, house) => govSeats(S, house) > houseTotal(S, house) / 2;
  function initial() {
    const out = { lower: [], upper: [], special: [], seq: 0, allocatedAt: null, seatSig: null, govSig: null, cooldown: {} };
    for (const house of HOUSES) {
      out[house] = Data.committees[house].map(d => make(d, house, "standing"));
      out[house].push(make(Data.constitutionReview, house, "review"));
    }
    return out;
  }
  function make(d, house, kind, extra = {}) {
    return { id: d.id, name: d.name, house, kind, size: d.size, weight: d.weight, levers: [...(d.levers || [])],
      spec: d.spec || "", note: d.note || "", members: {}, chair: null, directors: {}, leadDirector: null, ...extra };
  }
  const all = (S, house) => [...(S.committees?.[house] || []), ...(S.committees?.special || []).filter(x => x.house === house)];
  const find = (S, house, id) => all(S, house).find(x => x.id === id) || null;
  function allocateBySeats(S, house, n) {
    const ids = Sim.state.alive(S).filter(id => seatsOf(S, id, house) > 0);
    const total = sum(ids.map(id => seatsOf(S, id, house)));
    const out = {};
    if (!ids.length || n <= 0) return out;
    const rows = ids.map(id => { const exact = n * seatsOf(S, id, house) / total; return { id, base: Math.floor(exact), frac: exact - Math.floor(exact), seats: seatsOf(S, id, house) }; });
    for (const r of rows) if (r.base) out[r.id] = r.base;
    let left = n - sum(rows.map(r => r.base));
    for (const r of rows.sort((a, b) => b.frac - a.frac || b.seats - a.seats)) {
      if (left <= 0) break;
      out[r.id] = (out[r.id] || 0) + 1; left--;
    }
    return out;
  }
  const directorCount = c => clamp(Math.round(c.size / 6), 3, 9);
  function personFor(S, c, party, role, prev) {
    if (!party || seatsOf(S, party, c.house) <= 0) return null;
    if (party === "player") {
      const used = new Set(all(S, c.house).flatMap(x => [x.chair?.memberId, x.leadDirector?.memberId]).filter(Boolean));
      if (prev?.memberId) used.delete(prev.memberId);
      const ministers = new Set(Object.values(S.government?.cabinet || {}).map(x => x.memberId).filter(Boolean));
      const pool = S.player.legislators.filter(m => m.house === c.house && !used.has(m.id) && !ministers.has(m.id) && !(m.suspendedUntil > S.t));
      const score = m => (m.coord || 5) + (m.policy || 5) * .7 + Math.min(5, m.terms || 0) * .4 + (c.spec && m.specialty === c.spec ? 2 : 0) + m.popularity / 50;
      const m = pool.sort((a, b) => score(b) - score(a))[0];
      if (!m) return { party, name: S.player.leader, memberId: null };
      return { party, memberId: m.id, name: m.name, since: prev?.memberId === m.id ? prev.since : S.t };
    }
    if (prev?.party === party && prev.profile) return prev;
    const profile = Sim.people.makePerson(S, { avg: 5.5, house: c.house });
    profile.party = party; profile.axes = S.parties[party].axes.map(a => clamp(a + Sim.rng.range(S, -10, 10), 0, 100));
    if (c.spec) profile.specialty = c.spec;
    profile.revealed = true;
    return { party, profile, name: profile.name, since: S.t };
  }
  function syncPlayerRoles(S) {
    const roles = {};
    for (const house of HOUSES) for (const c of all(S, house)) {
      if (c.chair?.memberId) roles[c.chair.memberId] = { role: "chair", house, id: c.id, name: c.name, since: c.chair.since };
      if (c.leadDirector?.memberId && !roles[c.leadDirector.memberId]) roles[c.leadDirector.memberId] = { role: "leadDirector", house, id: c.id, name: c.name, since: c.leadDirector.since };
    }
    for (const m of S.player?.legislators || []) {
      const r = roles[m.id] || null;
      m.committeeRole = r ? `${r.role}:${r.house}:${r.id}` : null;
      m.committeeName = r ? r.name : null;
      m.committeeSince = r ? r.since : null;
      if (r && S.t - (r.since ?? S.t) >= 6) m.revealed = true;
    }
  }
  function appointmentEffect(S, party, c, role) {
    if (!party || !S.parties[party]) return;
    const k = role === "chair" ? 1 : .45, w = .7 + c.weight / 10;
    const aware = .55 * k * w, recent = .008 * k * w;
    if (party === "player") {
      S.player.attention = clamp(S.player.attention + aware, 0, 100);
      const m = c.chair?.memberId ? S.player.legislators.find(x => x.id === c.chair.memberId) : null;
      if (m && Sim.people.heavies(S).includes(m)) S.player.cohesion = clamp(S.player.cohesion + (role === "chair" ? 1 : .5), 0, 100);
      if (m) m.loyalty = clamp(m.loyalty + (role === "chair" ? 5 : 2), 0, 100);
    } else if (S.parties[party].awareness !== undefined) {
      S.parties[party].awareness = clamp(S.parties[party].awareness + aware, 5, 97);
    }
    if (Sim.supportModel?.addRecent && S.segments) Sim.supportModel.addRecent(S, party, S.segments.map(() => recent));
  }
  function setChair(S, c, party, opts = {}) {
    const prev = c.chair;
    if (prev?.party === party && prev.name) { c.chair = personFor(S, c, party, "chair", prev) || prev; return false; }
    c.chair = party ? personFor(S, c, party, "chair", null) : null;
    if (!opts.quiet && party) appointmentEffect(S, party, c, "chair");
    if (!opts.quiet) S.log?.push({ type: "committeeChair", house: c.house, committee: c.name, party, name: c.chair?.name || null });
    return true;
  }
  function refreshMembers(S, c) {
    c.members = allocateBySeats(S, c.house, Math.min(c.size, houseTotal(S, c.house)));
    c.directors = allocateBySeats(S, c.house, directorCount(c));
    const lead = Object.entries(c.directors).filter(([id]) => id !== c.chair?.party)
      .sort((a, b) => b[1] - a[1] || seatsOf(S, b[0], c.house) - seatsOf(S, a[0], c.house))[0]?.[0]
      || Object.keys(c.directors)[0] || null;
    const prev = c.leadDirector;
    c.leadDirector = lead ? personFor(S, c, lead, "leadDirector", prev?.party === lead ? prev : null) : null;
  }
  function chairTargets(S, house, list) {
    const ids = Sim.state.alive(S).filter(id => seatsOf(S, id, house) > 0);
    const maj = govMajority(S, house);
    const power = Object.fromEntries(ids.map(id => [id, seatsOf(S, id, house) * (isGov(S, id) ? (maj ? 1.18 : .88) : (maj ? .92 : 1.12))]));
    const total = sum(Object.values(power)) || 1, n = list.length, out = {};
    const rows = ids.map(id => { const exact = n * power[id] / total; return { id, base: Math.floor(exact), frac: exact - Math.floor(exact), seats: seatsOf(S, id, house) }; });
    for (const r of rows) out[r.id] = r.base;
    let left = n - sum(rows.map(r => r.base));
    for (const r of rows.sort((a, b) => b.frac - a.frac || b.seats - a.seats)) { if (left <= 0) break; out[r.id]++; left--; }
    const demand = S.government?.committeeChairDemand || 0;
    if (demand && seatsOf(S, "player", house) > 0) {
      const want = Math.min(n, Math.max(out.player || 0, demand));
      let need = want - (out.player || 0);
      out.player = want;
      for (const id of ids.filter(x => x !== "player").sort((a, b) => (out[b] || 0) - (out[a] || 0))) {
        if (need <= 0) break;
        const take = Math.min(need, out[id] || 0); out[id] -= take; need -= take;
      }
    }
    return out;
  }
  function allocateChairs(S, house, opts = {}) {
    const list = all(S, house).filter(c => c.kind !== "special" || opts.includeSpecial);
    const targets = chairTargets(S, house, list), counts = {};
    const fit = (id, c) => {
      const p = S.parties[id]; if (!p) return -9;
      let v = (targets[id] || 0) - (counts[id] || 0);
      if (c.levers.some(l => p.flagship?.some(f => f.lever === l))) v += .45;
      if (isGov(S, id) && ["yosan", "giin", "kokka"].includes(c.id)) v += govMajority(S, house) ? .8 : -.2;
      if (!isGov(S, id) && c.id === "yosan" && !govMajority(S, house)) v += .8;
      return v;
    };
    for (const c of [...list].sort((a, b) => b.weight - a.weight || b.size - a.size)) {
      if (!opts.force && c.chair?.party && seatsOf(S, c.chair.party, house) > 0) { counts[c.chair.party] = (counts[c.chair.party] || 0) + 1; continue; }
      let ids = Sim.state.alive(S).filter(id => seatsOf(S, id, house) > 0);
      if (["yosan", "giin"].includes(c.id)) {
        const side = ids.filter(id => govMajority(S, house) ? isGov(S, id) : !isGov(S, id));
        if (side.length) ids = side;
      }
      ids.sort((a, b) => fit(b, c) - fit(a, c) || seatsOf(S, b, house) - seatsOf(S, a, house));
      const party = ids[0] || null;
      setChair(S, c, party, opts);
      if (party) counts[party] = (counts[party] || 0) + 1;
    }
  }
  const seatSig = S => HOUSES.map(h => Sim.state.alive(S).map(id => `${id}:${seatsOf(S, id, h)}`).join(",")).join("|");
  const govSig = S => S.government ? `${S.government.pm}:${govIds(S).join(",")}` : "";
  function sessionEnd(S) { return Sim.diet.sessionEndExclusive(S); } // 3.2 特別委員会は会期が終われば消える
  function ensure(S, opts = {}) {
    if (!S.parties || !S.player) return null;
    if (!S.committees) S.committees = initial();
    S.committees.special = S.committees.special || [];
    S.committees.cooldown = S.committees.cooldown || {};
    const before = S.committees.special.length;
    S.committees.special = S.committees.special.filter(c => !c.expiresAt || c.expiresAt > S.t);
    if (before !== S.committees.special.length) S.log?.push({ type: "specialCommitteeEnded", n: before - S.committees.special.length });
    const ss = seatSig(S), gs = govSig(S);
    const changed = !opts.noReallocate && (opts.force || S.committees.seatSig !== ss || S.committees.govSig !== gs);
    if (changed || opts.chairs) {
      for (const house of HOUSES) {
        allocateChairs(S, house, { force: !!opts.forceChairs, quiet: opts.quiet });
        for (const c of all(S, house)) refreshMembers(S, c);
      }
      S.committees.seatSig = ss; S.committees.govSig = gs; S.committees.allocatedAt = S.t;
    } else {
      for (const house of HOUSES) for (const c of all(S, house)) if (!c.chair || !c.members || !Object.keys(c.members).length) { allocateChairs(S, house, { quiet: true }); refreshMembers(S, c); }
    }
    syncPlayerRoles(S);
    return S.committees;
  }
  function monthly(S) { ensure(S); }
  function forBill(S, bill, house) {
    ensure(S);
    const list = all(S, house);
    if (bill.kind === "amendment") return list.find(c => c.id === "kenpou") || list[0];
    const special = list.find(c => c.kind === "special" && (c.billId === bill.id || (bill.changes || []).some(x => c.levers.includes(x.lever))));
    if (special) return special;
    if (bill.kind === "budget" || bill.kind === "supplementary") return list.find(c => c.id === "yosan") || list[0];
    if (bill.kind === "system") return list.find(c => c.id === "giin") || list[0];
    const changes = [...(bill.changes || [])].sort((a, b) => Math.abs(b.steps) - Math.abs(a.steps));
    for (const ch of changes) {
      const hit = list.filter(c => c.kind === "standing" && c.levers.includes(ch.lever))
        .sort((a, b) => a.levers.length - b.levers.length || b.weight - a.weight)[0];
      if (hit) return hit;
    }
    return list.find(c => c.id === "cabinet") || list[0];
  }
  function deliberation(S, bill, house) {
    const c = forBill(S, bill, house);
    const chairParty = c?.chair?.party || null;
    const sponsor = S.parties[bill.sponsor];
    const agreement = chairParty && sponsor && S.parties[chairParty] ? A2(S.parties[chairParty].axes, sponsor.axes) : .65;
    const leadParty = c?.leadDirector?.party || null;
    const leadAgreement = leadParty && sponsor && S.parties[leadParty] ? A2(S.parties[leadParty].axes, sponsor.axes) : .65;
    let delta = agreement >= .82 ? -1 : agreement <= .58 ? 1 : 0;
    if (delta < 0 && leadAgreement <= .55) delta = 0;
    if (delta === 0 && agreement <= .62 && leadAgreement <= .55) delta = 1;
    const text = delta < 0 ? "委員長が提出した党に近く、審議が1か月短い"
      : delta > 0 ? "委員長が提出した党から遠く、審議が1か月延びる" : "審議期間は通常どおり";
    return { committee: c, chairParty, leadParty, agreement, leadAgreement, delta, text };
  }
  function refer(S, bill, house) {
    const d = deliberation(S, bill, house);
    bill.committee = bill.committee || {};
    bill.committee[house] = d.committee ? { id: d.committee.id, name: d.committee.name, chairParty: d.chairParty, chairName: d.committee.chair?.name || null, leadParty: d.leadParty, delta: d.delta, text: d.text } : null;
    return d;
  }
  function chairCounts(S, house) {
    const out = {};
    for (const c of all(S, house)) if (c.chair?.party) out[c.chair.party] = (out[c.chair.party] || 0) + 1;
    return out;
  }
  function requestEval(S, house, id) {
    ensure(S);
    const c = find(S, house, id);
    if (!c) return { ok: false, reason: "委員会がない", score: -9 };
    if (seatsOf(S, "player", house) <= 0) return { ok: false, reason: `${houseName(house)}に議席がない`, score: -9 };
    if (c.chair?.party === "player") return { ok: false, reason: "自党が委員長を持っている", score: -9 };
    if ((S.committees.cooldown[`${house}:${id}`] || -99) > S.t - 6) return { ok: false, reason: "この委員会の協議は6か月に1回まで", score: -9 };
    const other = c.chair?.party, counts = chairCounts(S, house), list = all(S, house);
    const myShare = (counts.player || 0) / Math.max(1, list.length), seatShare = seatsOf(S, "player", house) / Math.max(1, houseTotal(S, house));
    const otherShare = (counts[other] || 0) / Math.max(1, list.length), otherSeat = seatsOf(S, other, house) / Math.max(1, houseTotal(S, house));
    const r = S.parties[other];
    const dac = Sim.people.officer(S, "dac");
    const score = (seatShare - myShare) * 2.2 + (otherShare - otherSeat) * 1.6
      + (r ? (Sim.state.favorability(S, r) - 50) / 50 * .18 + (S.player.ties[other] || 0) / 100 * .15 : 0)
      + (r ? (A2(S.parties.player.axes, r.axes) - .65) * .5 : 0)
      - c.weight * .055 + (dac ? (Sim.people.ability(dac, "coord") - 5) * .01 : 0);
    return { ok: true, committee: c, other, score, accept: score >= .05, myShare, seatShare };
  }
  function requestChair(S, house, id) {
    const ev = requestEval(S, house, id);
    if (!ev.ok) return ev;
    S.committees.cooldown[`${house}:${id}`] = S.t;
    const c = ev.committee, other = ev.other;
    if (!ev.accept) {
      if (S.parties[other]) Sim.state.shiftFav(S.parties[other], -2);
      S.log.push({ type: "committeeChairRequest", house, committee: c.name, party: other, accepted: false });
      return { ...ev, accepted: false };
    }
    const mine = all(S, house).filter(x => x.chair?.party === "player" && x.id !== id).sort((a, b) => a.weight - b.weight)[0];
    setChair(S, c, "player");
    let exchanged = null;
    if (mine && other) { exchanged = mine.name; setChair(S, mine, other); }
    else if (other) { Sim.state.addTies(S, other, -6); if (S.parties[other]) Sim.state.shiftFav(S.parties[other], 2); }
    for (const x of all(S, house)) refreshMembers(S, x);
    syncPlayerRoles(S);
    S.log.push({ type: "committeeChairRequest", house, committee: c.name, party: other, accepted: true, exchanged });
    return { ...ev, accepted: true, exchanged };
  }
  function specialForecast(S, house, key, sponsor = "player") {
    const d = Data.specialCommittees[key];
    if (!d) return null;
    const bill = { kind: "resolution", sponsor, cosponsors: [], changes: [], vector: d.v, weights: d.w, salience: .5, locked: {}, playerVote: sponsor === "player" ? "yes" : "abstain" };
    return Sim.votes.tally(S, bill, house, { dry: true });
  }
  function proposeSpecial(S, house, key, opts = {}) {
    ensure(S);
    const d = Data.specialCommittees[key];
    if (!d) return { ok: false, reason: "特別委員会の種類がない" };
    if (!Sim.diet.inSession(S)) return { ok: false, reason: Sim.diet.info(S).kind === "special" ? "特別国会では首班指名だけを行う" : "閉会中は特別委員会を設置できない" }; // 3.2
    if (S.committees.special.some(c => c.house === house && c.template === key && (!opts.billId || c.billId === opts.billId)))
      return { ok: false, reason: "同じ特別委員会が設置されている" };
    const sponsor = opts.sponsor || "player";
    if (sponsor === "player" && seatsOf(S, "player", house) <= 0) return { ok: false, reason: `${houseName(house)}に議席がない` };
    const bill = { kind: "resolution", sponsor, cosponsors: [], changes: [], vector: d.v, weights: d.w, salience: .5, locked: {}, playerVote: sponsor === "player" ? "yes" : "abstain" };
    const t = Sim.votes.tally(S, bill, house);
    if (!t.passed) {
      S.log.push({ type: "specialCommittee", house, name: d.name, accepted: false, yes: t.yes, no: t.no });
      return { ok: false, accepted: false, tally: t, reason: `${houseName(house)}の決議で否決された` };
    }
    const c = make({ ...d, id: `special-${key}-${++S.committees.seq}` }, house, "special",
      { template: key, billId: opts.billId || null, createdAt: S.t, expiresAt: sessionEnd(S), levers: opts.levers || d.levers });
    if (opts.name) c.name = opts.name;
    S.committees.special.push(c);
    const targets = chairTargets(S, house, all(S, house)), counts = chairCounts(S, house);
    const party = Sim.state.alive(S).filter(id => seatsOf(S, id, house) > 0)
      .sort((a, b) => ((targets[b] || 0) - (counts[b] || 0) + (b === sponsor ? .6 : 0)) - ((targets[a] || 0) - (counts[a] || 0) + (a === sponsor ? .6 : 0)))[0];
    setChair(S, c, party);
    refreshMembers(S, c); syncPlayerRoles(S);
    S.log.push({ type: "specialCommittee", house, name: c.name, accepted: true, yes: t.yes, no: t.no, chairParty: party, expiresAt: c.expiresAt });
    return { ok: true, accepted: true, committee: c, tally: t };
  }
  function crisisSpecial(S, key) {
    for (const house of HOUSES) if (!S.committees?.special?.some(c => c.house === house && c.template === key))
      proposeSpecial(S, house, key, { sponsor: S.government?.pm || "player" });
  }
  const SYSTEM = {
    commLowerAddDigital: { house: "lower", op: "add", def: { id: "digitalAdmin", name: "デジタル・行政改革委員会", size: 30, weight: 3, levers: ["digital", "donation"], spec: "デジタル・産業", note: "デジタル行政・行政改革" } },
    commUpperAddDigital: { house: "upper", op: "add", def: { id: "digitalAdmin", name: "デジタル・行政改革委員会", size: 25, weight: 3, levers: ["digital", "donation"], spec: "デジタル・産業", note: "デジタル行政・行政改革" } },
    commLowerSplitChild: { house: "lower", op: "add", def: { id: "kodomo", name: "子ども政策委員会", size: 30, weight: 3, levers: ["childBen", "eduFree"], spec: "教育子育て", note: "子育て・子ども政策" }, from: "korou" },
    commUpperSplitSecurity: { house: "upper", op: "add", def: { id: "anzen", name: "安全保障委員会", size: 25, weight: 4, levers: ["defense", "spyLaw", "landReg"], spec: "外交安保", note: "防衛・安全保障" }, from: "gaikou" },
    commLowerMergeEnv: { house: "lower", op: "merge", from: "kankyo", into: "keisan", name: "経済産業・環境委員会" },
    commUpperMergeAudit: { house: "upper", op: "merge", from: "gyousei", into: "kessan", name: "決算・行政監視委員会" },
    commLowerAbolishDiscipline: { house: "lower", op: "abolish", from: "choubatsu", into: "giin" },
    commUpperAbolishDiscipline: { house: "upper", op: "abolish", from: "choubatsu", into: "giin" },
    commLowerRestore: { house: "lower", op: "restore" },
    commUpperRestore: { house: "upper", op: "restore" },
  };
  const isSystemKey = key => !!SYSTEM[key];
  function lockReason(S, key) {
    const d = SYSTEM[key]; if (!d) return null;
    ensure(S);
    const list = S.committees[d.house];
    if (d.op === "add" && list.some(c => c.id === d.def.id)) return "すでに設置されている";
    if ((d.op === "merge" || d.op === "abolish") && !list.some(c => c.id === d.from)) return "対象の委員会がない";
    if (d.op === "restore") {
      const want = [...Data.committees[d.house].map(x => x.id), "kenpou"];
      if (want.every(id => list.some(c => c.id === id)) && list.length === want.length) return "すでに初期の形である";
    }
    if (S.bills?.some(b => b.systemKey === key)) return "同じ法案が審議中";
    return null;
  }
  function applySystem(S, key) {
    const d = SYSTEM[key]; if (!d) return false;
    ensure(S);
    const list = S.committees[d.house];
    if (d.op === "add") {
      if (list.some(c => c.id === d.def.id)) return false;
      const c = make(d.def, d.house, "standing");
      if (d.from) { const src = list.find(x => x.id === d.from); if (src) src.levers = src.levers.filter(l => !c.levers.includes(l)); }
      list.push(c);
    } else if (d.op === "merge" || d.op === "abolish") {
      const from = list.find(c => c.id === d.from), into = list.find(c => c.id === d.into);
      if (!from || !into) return false;
      into.levers = [...new Set([...into.levers, ...from.levers])];
      into.size += Math.round(from.size / 2); into.weight += d.op === "merge" ? 1 : 0;
      if (d.name) into.name = d.name;
      into.note = `${into.note}・${from.name}の所管`;
      S.committees[d.house] = list.filter(c => c.id !== d.from);
    } else if (d.op === "restore") {
      const keep = Object.fromEntries(list.map(c => [c.id, c]));
      S.committees[d.house] = [...Data.committees[d.house].map(x => keep[x.id] ? { ...make(x, d.house, "standing"), chair: keep[x.id].chair } : make(x, d.house, "standing")),
        keep.kenpou || make(Data.constitutionReview, d.house, "review")];
    }
    S.committees.seatSig = null;
    ensure(S, { chairs: true });
    S.log?.push({ type: "committeeSystem", house: d.house, key });
    return true;
  }
  function postDelta(S, key, party) {
    const d = SYSTEM[key]; if (!d) return 0;
    ensure(S);
    const list = all(S, d.house), total = Math.max(1, houseTotal(S, d.house));
    const share = seatsOf(S, party, d.house) / total;
    if (d.op === "add") return share * (isGov(S, party) === govMajority(S, d.house) ? 1.15 : .9) + share * 5 / 12;
    if (d.op === "merge" || d.op === "abolish") {
      const from = list.find(c => c.id === d.from);
      if (!from) return 0;
      return -((from.chair?.party === party ? .8 : share * .2) + (from.directors?.[party] || 0) / 12);
    }
    if (d.op === "restore") return (list.length - 18) * -share;
    return 0;
  }
  function summary(S, house) {
    ensure(S);
    return all(S, house).map(c => ({ ...c, chairParty: c.chair?.party || null, chairName: c.chair?.name || null,
      leadParty: c.leadDirector?.party || null, leadName: c.leadDirector?.name || null,
      bills: (S.bills || []).filter(b => b.committee?.[house]?.id === c.id).map(b => b.name) }));
  }
  Sim.committees = { initial, ensure, monthly, all, find, allocateBySeats, chairCounts, chairTargets, forBill, deliberation, refer,
    requestEval, requestChair, proposeSpecial, specialForecast, crisisSpecial, isSystemKey, lockReason, applySystem, postDelta, summary, houseName, seatsOf, sessionEnd };
})();
