"use strict";
// 仕様 26章 議員と人事
(() => {
  const { clamp } = Sim.util;
  const P = S => S.player;
  const SPECIALTIES = ["経済財政", "外交安保", "社会保障", "教育子育て", "地方", "法務", "デジタル・産業"];
  // 26.4 党役員
  const OFFICERS = {
    sg:  { name: "幹事長", uses: ["coord", "campaign"] },
    gc:  { name: "総務会長", uses: ["coord"] },
    prc: { name: "政調会長", uses: ["policy"] },
    ec:  { name: "選挙対策委員長", uses: ["campaign"] },
    dac: { name: "国会対策委員長", uses: ["coord"] },
    pr:  { name: "広報本部長", uses: ["popularity"] },
    uc:  { name: "参院議員会長", uses: ["coord"] },
  };

  function makeName(S) {
    for (let i = 0; i < 50; i++) {
      const f = Sim.rng.chance(S, .3);
      const n = `${Sim.rng.pick(S, Data.surnames)} ${Sim.rng.pick(S, f ? Data.givenF : Data.givenM)}`;
      if (!Data.excludedNames.includes(n) && !allPeople(S).some(p => p.name === n)) return { name: n, gender: f ? "f" : "m" };
    }
    return { name: `${Sim.rng.pick(S, Data.surnames)} ${Sim.rng.pick(S, Data.givenM)}${S.seq.person}`, gender: "m" };
  }
  const allPeople = S => S.player ? [...(S.player.legislators || []), ...(S.player.candidateList || [])] : [];
  const abil = (S, avg) => clamp(Math.round(avg + Sim.rng.range(S, -3, 3)), 1, 10);
  function makePerson(S, o = {}) {
    const { name, gender } = makeName(S);
    const avg = o.avg ?? 5;
    const p = {
      id: "m" + (++S.seq.person), name, gender, age: Sim.rng.int(S, 30, 62),
      house: o.house || null, seatType: o.seatType || null, upperCohort: o.upperCohort || null, district: null, upperDistrict: null, prBlock: null,
      terms: o.terms ?? 0, axes: S.parties.player.axes.map(a => clamp(a + Sim.rng.range(S, -15, 15), 0, 100)),
      policy: abil(S, avg), debate: abil(S, avg), coord: abil(S, avg), campaign: abil(S, avg),
      specialty: Sim.rng.pick(S, SPECIALTIES), popularity: Math.round(Sim.rng.range(S, 10, 60)), risk: Math.round(Sim.rng.range(S, .02, .3) * 100) / 100,
      loyalty: 60, post: null, postSince: null, revealed: false, checked: false, home: Sim.rng.pick(S, Data.prefTable)[0],
    };
    // 26.2 見えている能力は3段階（8以上・5〜7・4以下）で、30%の確率で1段階ずれる。
    // 表示は顔で出し、段階の真ん中の値（9・6・3）を内部の目安として持つ
    p.shown = {};
    for (const k of ["policy", "debate", "coord", "campaign"]) {
      const g = p[k] >= 8 ? 0 : p[k] >= 5 ? 1 : 2;
      const off = Sim.rng.chance(S, .3) ? (Sim.rng.chance(S, .5) ? -1 : 1) : 0;
      p.shown[k] = [9, 6, 3][clamp(g + off, 0, 2)];
    }
    return p;
  }
  const ability = (m, k) => k === "popularity" ? (m.popularity || 0) / 10 : (m[k] ?? 5);
  // 確かに分かっていない人の能力は顔で出す（😊高い・😐ふつう・😖低い）。
  // 分かっている人は正確な数字（1〜10）。古い保存データの A・B・C も顔に直して出す
  const shownAbility = (m, k) => {
    if (m.revealed) return String(m[k]);
    const v = { A: 9, B: 6, C: 3 }[m.shown?.[k]] ?? m.shown?.[k] ?? 6;
    return v >= 8 ? "😊" : v >= 5 ? "😐" : "😖";
  };

  function addLegislator(S, o) {
    const m = makePerson(S, { avg: o.avg ?? 5, ...o });
    m.house = o.house; m.seatType = o.seatType || "smd"; m.upperCohort = o.upperCohort || null; m.terms = o.terms ?? 1;
    if (o.district) m.district = o.district;
    // 比例議員はブロックを持つ。持たないと次の衆院選で名簿に載らず消える
    if (o.prBlock) m.prBlock = o.prBlock;
    else if (m.house === "lower" && m.seatType === "pr") m.prBlock = (Data.prefTable.find(([name]) => name === m.home) || [])[2] || null;
    P(S).legislators.push(m); return m;
  }
  // 26.2 開始時の議員（新党結成モード）
  function initLegislators(S) {
    if (S.mode !== "founding") return;
    const from = S.foundedFrom;
    const their = Object.entries(S.districtState).filter(([, v]) => v.incumbent === from).map(([id]) => id);
    for (let i = 0; i < 6; i++) {
      const smd = i < 4;
      const m = addLegislator(S, { house: "lower", seatType: smd ? "smd" : "pr", terms: Sim.rng.int(S, 2, 8), avg: 6 });
      if (smd) { const did = their[i] || Sim.rng.pick(S, Data.districts).id; m.district = did; m.home = Data.districts.find(d => d.id === did)?.pref || m.home; S.districtState[did] = { incumbent: "player", name: m.name }; }
      else m.prBlock = Sim.rng.pick(S, Object.keys(Data.blocks));
    }
    for (let i = 0; i < 3; i++) {
      const m = addLegislator(S, { house: "upper", seatType: i === 0 ? "pr" : "smd", upperCohort: i < 2 ? "A" : "B", terms: Sim.rng.int(S, 1, 4), avg: 6 });
      if (m.seatType === "smd") m.upperDistrict = Sim.rng.pick(S, Data.upperDistricts.filter(d => d.seats >= 2)).id;
    }
    S.parties.player.lowerSmd = 4;
    autoOfficers(S, true);
  }
  // 議席と議員の人数をそろえる（再編、補欠選挙などのあと）
  function syncCount(S) {
    const me = S.parties.player;
    const fix = (house, cohort, want) => {
      const list = P(S).legislators.filter(m => m.house === house && (!cohort || m.upperCohort === cohort));
      for (let i = list.length; i < want; i++) addLegislator(S, { house, seatType: "pr", upperCohort: cohort, terms: 1 });
      if (list.length > want) {
        const drop = [...list].sort((a, b) => a.loyalty - b.loyalty).slice(0, list.length - want);
        P(S).legislators = P(S).legislators.filter(m => !drop.includes(m));
        // 議席より議員が多い分は、消さずに元職の候補者にする
        for (const m of drop) if (!P(S).candidateList.some(c => c.id === m.id)) {
          m.post = null; m.origin = "former";
          delete m.house; delete m.seatType; delete m.upperCohort;
          m.district = null; m.prBlock = null; m.upperDistrict = null; m.upperPr = false;
          P(S).candidateList.push(m);
        }
      }
    };
    fix("lower", null, me.lower); fix("upper", "A", me.upperA); fix("upper", "B", me.upperB);
    for (const [k, id] of Object.entries(P(S).officers)) if (!P(S).legislators.some(m => m.id === id)) delete P(S).officers[k];
  }

  const officer = (S, key) => { const id = P(S).officers[key]; return id ? P(S).legislators.find(m => m.id === id) : null; };
  function canHold(S, m, key) {
    if (!m) return "議員がいない";
    if (Object.entries(P(S).officers).some(([k, id]) => id === m.id && k !== key)) return "ほかの党役員を兼ねている";
    if (S.government?.cabinet && Object.values(S.government.cabinet).some(x => x.memberId === m.id)) return "閣僚と党役員は兼ねられない";
    if (key === "uc" && m.house !== "upper") return "参院議員会長は参院議員から選ぶ";
    return null;
  }
  // 26.4 起用。返り値：変えた数
  function setOfficers(S, plan) {
    let changed = 0;
    for (const [key, id] of Object.entries(plan)) {
      const cur = P(S).officers[key] || null;
      if ((id || null) === cur) continue;
      const m = id ? P(S).legislators.find(x => x.id === id) : null;
      if (id && canHold(S, m, key)) continue;
      const old = cur ? P(S).legislators.find(x => x.id === cur) : null;
      if (old) { if (old.postSince !== null && S.t - old.postSince < 6) P(S).cohesion -= 4; old.loyalty = clamp(old.loyalty - 15, 0, 100); old.post = null; old.postSince = null; }
      if (m) { m.post = key; m.postSince = S.t; m.loyalty = clamp(m.loyalty + 10, 0, 100); if (isHeavy(S, m)) P(S).cohesion += 3; P(S).officers[key] = m.id; }
      else delete P(S).officers[key];
      changed++;
    }
    P(S).cohesion = clamp(P(S).cohesion, 0, 100);
    return changed;
  }
  function autoOfficers(S, free = false) {
    const plan = {}; const used = new Set();
    for (const [key, o] of Object.entries(OFFICERS)) {
      const cands = P(S).legislators.filter(m => !used.has(m.id) && !(S.government?.cabinet && Object.values(S.government.cabinet).some(x => x.memberId === m.id)) && (key !== "uc" || m.house === "upper"));
      const best = cands.sort((a, b) => o.uses.reduce((s, k) => s + ability(b, k), 0) - o.uses.reduce((s, k) => s + ability(a, k), 0))[0];
      if (best) { plan[key] = best.id; used.add(best.id); }
    }
    return setOfficers(S, plan, free);
  }
  // 26.3 実力者
  function heavies(S) {
    const L = P(S).legislators, top = [...L].sort((a, b) => b.popularity - a.popularity).slice(0, 3);
    return L.filter(m => m.terms >= 5 || top.includes(m));
  }
  const isHeavy = (S, m) => heavies(S).includes(m);

  // 26.3 毎月の結束
  function monthly(S) {
    const pl = P(S);
    if (!pl.legislators.length) { pl.cohesion += (70 - pl.cohesion) / 24; return; }
    for (const m of heavies(S)) if (!m.post) pl.cohesion -= .5;
    if (Sim.review.drift(S) > 20) pl.cohesion -= .5;
    const sg = officer(S, "sg"); if (sg) pl.cohesion += (ability(sg, "coord") - 5) * .2;
    pl.cohesion += (70 - pl.cohesion) / 24 + ((pl.gravity ?? 55) - 50) / 100;
    pl.cohesion = clamp(pl.cohesion, 0, 100);
    pl.gravity = clamp((pl.gravity ?? 55) + (pl.cohesion - 60) / 50 + (55 - (pl.gravity ?? 55)) / 36, 0, 100);
    for (const m of pl.legislators) { m.loyalty += (50 - m.loyalty) / 24; if (m.postSince !== null && S.t - m.postSince >= 6) m.revealed = true; }
    // 離党：結束25未満が3か月
    pl.lowCohesion = pl.cohesion < 25 ? (pl.lowCohesion || 0) + 1 : 0;
    if (pl.lowCohesion >= 3) { defectParty(S); pl.lowCohesion = 0; }
    scandals(S);
  }
  // 26.3 造反の人数
  function defectors(S, bill, house, vote) {
    const pl = P(S); if (pl.cohesion >= 50 && (pl.gravity ?? 55) >= 40) return 0;
    const gc = officer(S, "gc"), uc = officer(S, "uc");
    let k = 1 - (gc ? ability(gc, "coord") / 20 : 0);
    if (house === "upper" && uc) k *= 1 - ability(uc, "coord") / 20;
    let n = 0;
    for (const m of pl.legislators.filter(x => x.house === house)) {
      const pe = Sim.votes.policyEval(S, { axes: m.axes, flagship: [] }, bill);
      if ((vote === "yes" ? -pe : pe) < .4) continue;
      if (Sim.rng.chance(S, (50 - pl.cohesion) / 100 * (1 - m.loyalty / 100) * k)) { n++; m.loyalty = clamp(m.loyalty - 10, 0, 100); pl.cohesion -= 1; }
    }
    if (n) S.log.push({ type: "defection", n, name: bill.name });
    return n;
  }
  // 26.3 離党
  function defectParty(S) {
    const pl = P(S), me = S.parties.player;
    const n = Math.max(1, Math.round(pl.legislators.length * Sim.rng.range(S, .1, .2)));
    const leaving = [...pl.legislators].sort((a, b) => a.loyalty - b.loyalty).slice(0, n);
    const axes = [0, 1, 2, 3, 4].map(i => leaving.reduce((a, m) => a + m.axes[i], 0) / leaving.length);
    const lo = leaving.filter(m => m.house === "lower").length, ua = leaving.filter(m => m.house === "upper" && m.upperCohort === "A").length, ub = leaving.filter(m => m.house === "upper" && m.upperCohort === "B").length;
    me.lower -= lo; me.upperA -= ua; me.upperB -= ub;
    pl.legislators = pl.legislators.filter(m => !leaving.includes(m));
    let dest;
    if (n >= 5) dest = Sim.realign.newParty(S, axes, { lower: lo, upperA: ua, upperB: ub, support: me.support * n / Math.max(1, n + pl.legislators.length) * .8 });
    else { dest = Sim.state.rivals(S).sort((a, b) => Sim.util.A2(S.parties[b].axes, axes) - Sim.util.A2(S.parties[a].axes, axes))[0]; const d = S.parties[dest]; d.lower += lo; d.upperA += ua; d.upperB += ub; }
    for (const [k, id] of Object.entries(pl.officers)) if (leaving.some(m => m.id === id)) delete pl.officers[k];
    S.log.push({ type: "partySplit", n, dest });
  }
  // 26.6 不祥事
  function scandals(S) {
    const pl = P(S), half = pl.transparency ? .5 : 1;
    const gov = S.government;
    for (const m of pl.legislators) {
      const isMinister = gov.cabinet && Object.values(gov.cabinet).some(x => x.memberId === m.id);
      const p = (isMinister ? m.risk * .03 : m.post ? m.risk * .02 : m.risk * .005) * half;
      if (!Sim.rng.chance(S, p)) continue;
      if (isMinister || m.post) Sim.deals.offer(S, { type: "scandal", from: "player", personId: m.id, role: isMinister ? "minister" : "officer", dueAt: S.t + 1 });
      else { S.parties.player.support = Math.max(.2, S.parties.player.support - .3); Sim.deals.offer(S, { type: "scandal", from: "player", personId: m.id, role: "member", dueAt: S.t + 1 }); }
      break;
    }
    // 連立相手の閣僚
    if (gov.pm === "player" && gov.cabinet) for (const [post, x] of Object.entries(gov.cabinet)) {
      if (x.party === "player" || x.party === "civilian" && !x.profile) continue;
      if (x.profile && Sim.rng.chance(S, (x.profile.risk || .1) * .03)) { Sim.deals.offer(S, { type: "scandal", from: x.party === "civilian" ? "player" : x.party, post, role: "partnerMinister", dueAt: S.t + 1 }); break; }
    }
  }
  // accept=true：更迭・交代・離党を求める。false：続投
  function respondScandal(S, o, accept) {
    const pl = P(S), gov = S.government, m = pl.legislators.find(x => x.id === o.personId);
    if (o.role === "minister") {
      if (accept) { gov.approval = clamp(gov.approval - 3, 0, 100); Sim.cabinet.removeMinister(S, m?.id); }
      else { gov.scandalDrag = (gov.scandalDrag || 0) + 1; }
    } else if (o.role === "partnerMinister") {
      if (accept) { gov.approval = clamp(gov.approval - 3, 0, 100); gov.satisfaction[o.from] = clamp((gov.satisfaction[o.from] ?? 60) - 5, 0, 100); delete gov.cabinet[o.post]; }
      else pl.trust = clamp(pl.trust - 3, 0, 100);
    } else if (o.role === "officer") {
      if (accept) { S.parties.player.support = Math.max(.2, S.parties.player.support - .3); for (const [k, id] of Object.entries(pl.officers)) if (id === o.personId) { delete pl.officers[k]; if (m) { m.post = null; m.postSince = null; } } }
      else pl.trustDrag = { months: 3, amount: 2 };
    } else if (o.role === "member" && accept && m) {
      pl.legislators = pl.legislators.filter(x => x !== m);
      if (m.house === "lower") S.parties.player.lower--; else S.parties.player[m.upperCohort === "A" ? "upperA" : "upperB"]--;
      S.parties.ind.lower += m.house === "lower" ? 1 : 0;
      pl.trust = clamp(pl.trust + 2, 0, 100);
    }
    S.log.push({ type: "scandalHandled", role: o.role, accept, name: m?.name || null });
    return true;
  }
  Sim.people = { OFFICERS, SPECIALTIES, makePerson, ability, shownAbility, addLegislator, initLegislators, syncCount, officer, canHold, setOfficers, autoOfficers, heavies, monthly, defectors, defectParty, respondScandal, allPeople };
})();
