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
    // 26.2 見えている能力は5段階（9〜10・7〜8・5〜6・3〜4・1〜2）で、30%の確率で1段階ずれる。
    // 表示は顔で出し、段階の真ん中の値を内部の目安として持つ
    p.shown = {};
    for (const k of ["policy", "debate", "coord", "campaign"]) {
      const g = p[k] >= 9 ? 0 : p[k] >= 7 ? 1 : p[k] >= 5 ? 2 : p[k] >= 3 ? 3 : 4;
      const off = Sim.rng.chance(S, .3) ? (Sim.rng.chance(S, .5) ? -1 : 1) : 0;
      p.shown[k] = [9.5, 7.5, 5.5, 3.5, 1.5][clamp(g + off, 0, 4)];
    }
    return p;
  }
  const ability = (m, k) => k === "popularity" ? (m.popularity || 0) / 10 : (m[k] ?? 5);
  // 能力は全員、五段階の色付きの顔で出す（0とても高い・1高い・2ふつう・3低い・4とても低い）。
  // 数字では出さない。分かっている人は実際の値、分かっていない人は見えている目安を5段階にする。
  // 古い保存データの A・B・C と3段階時代の目安（9・6・3）も、同じ色の段階に直す
  const abilityLevel = v => v >= 9 ? 0 : v >= 7 ? 1 : v >= 5 ? 2 : v >= 3 ? 3 : 4;
  const shownAbilityLevel = (m, k) => abilityLevel(m.revealed ? (m[k] ?? 5) : ({ A: 9, B: 6, C: 3 }[m.shown?.[k]] ?? m.shown?.[k] ?? 6));

  function addLegislator(S, o) {
    const m = makePerson(S, { avg: o.avg ?? 5, ...o });
    m.house = o.house; m.seatType = o.seatType || "smd"; m.upperCohort = o.upperCohort || null; m.terms = o.terms ?? 1;
    if (o.district) { m.district = o.district; if (m.house === "lower" && m.seatType !== "pr") m.districtHome = o.district; }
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
      if (smd) { const did = their[i] || Sim.rng.pick(S, Data.districts).id; m.district = did; m.districtHome = did; m.home = Data.districts.find(d => d.id === did)?.pref || m.home; S.districtState[did] = { incumbent: "player", name: m.name }; }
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
          m.district = null; m.prBlock = null; m.upperDistrict = null; m.upperPr = false; m.locks = {};
          P(S).candidateList.push(m);
        }
      }
    };
    fix("lower", null, me.lower); fix("upper", "A", me.upperA); fix("upper", "B", me.upperB);
    for (const [k, id] of Object.entries(P(S).officers)) if (!P(S).legislators.some(m => m.id === id)) delete P(S).officers[k];
    if (S.government?.cabinet) for (const [k, x] of Object.entries(S.government.cabinet)) if (x.memberId && !P(S).legislators.some(m => m.id === x.memberId)) delete S.government.cabinet[k];
    for (const [did, v] of Object.entries(S.districtState || {})) if (v.incumbent === "player" && !P(S).legislators.some(m => m.districtHome === did)) delete S.districtState[did];
  }

  const officer = (S, key) => { const id = P(S).officers[key]; return id ? P(S).legislators.find(m => m.id === id) : null; };
  function canHold(S, m, key) {
    if (!m) return "議員がいない";
    if ((m.suspendedUntil || 0) > S.t) return "党員資格停止の処分中"; // 26.6 不祥事の処分
    if (Object.entries(P(S).officers).some(([k, id]) => id === m.id && k !== key)) return "ほかの党役員を兼ねている";
    if (S.government?.cabinet && Object.values(S.government.cabinet).some(x => x.memberId === m.id)) return "閣僚と党役員は兼ねられない";
    if (key === "uc" && m.house !== "upper") return "参院議員会長は参院議員から選ぶ";
    return null;
  }
  // 26.4 起用。返り値：変えた数
  function setOfficers(S, plan) {
    let changed = 0;
    const planIds = new Set(Object.values(plan).filter(Boolean));
    for (const [key, id] of Object.entries(P(S).officers)) if (planIds.has(id) && plan[key] !== id) { const old = P(S).legislators.find(x => x.id === id); if (old) { old.post = null; old.postSince = null; } delete P(S).officers[key]; }
    for (const [key, id] of Object.entries(plan)) {
      const cur = P(S).officers[key] || null;
      if ((id || null) === cur) continue;
      const m = id ? P(S).legislators.find(x => x.id === id) : null;
      if (id && canHold(S, m, key)) { S.log.push({ type: "officerRejected", post: OFFICERS[key].name, reason: canHold(S, m, key) }); continue; }
      const old = cur ? P(S).legislators.find(x => x.id === cur) : null;
      if (old) { if (old.postSince !== null && S.t - old.postSince < 6) P(S).cohesion -= 4; else if (isHeavy(S, old)) P(S).cohesion -= 2; old.loyalty = clamp(old.loyalty - 15, 0, 100); old.post = null; old.postSince = null; }
      if (m) { m.post = key; m.postSince = S.t; m.loyalty = clamp(m.loyalty + 10, 0, 100);
        if (isHeavy(S, m) && (m.heavyBonusAt === undefined || S.t - m.heavyBonusAt >= 12)) { P(S).cohesion += 3; m.heavyBonusAt = S.t; }
        P(S).officers[key] = m.id; }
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
    for (const m of heavies(S)) if (!m.post && !m.committeeRole) pl.cohesion -= .5;
    if (Sim.review.drift(S) > 20) pl.cohesion -= .5;
    const sg = officer(S, "sg"); if (sg) pl.cohesion += (ability(sg, "coord") - 5) * .2;
    pl.cohesion += (70 - pl.cohesion) / 24 + ((pl.gravity ?? 55) - 50) / 100;
    pl.cohesion = clamp(pl.cohesion, 0, 100);
    pl.gravity = clamp((pl.gravity ?? 55) + (pl.cohesion - 60) / 50 + (55 - (pl.gravity ?? 55)) / 36, 0, 100);
    for (const m of pl.legislators) { m.loyalty += (50 - m.loyalty) / 24; if ((m.postSince !== null && S.t - m.postSince >= 6) || (m.committeeSince && S.t - m.committeeSince >= 6)) m.revealed = true; }
    // 離党：結束25未満が3か月
    pl.lowCohesion = pl.cohesion < 25 ? (pl.lowCohesion || 0) + 1 : 0;
    if (pl.lowCohesion >= 3) { defectParty(S); pl.lowCohesion = 0; }
    scandalInvestigationsMonthly(S);
    scandals(S);
  }
  // 26.3 造反の人数
  function defectors(S, bill, house, vote) {
    const pl = P(S); if (pl.cohesion >= 50 && (pl.gravity ?? 55) >= 55) return 0;
    const gc = officer(S, "gc"), uc = officer(S, "uc");
    let k = 1 - (gc ? ability(gc, "coord") / 20 : 0);
    if (house === "upper" && uc) k *= 1 - ability(uc, "coord") / 20;
    let n = 0;
    for (const m of pl.legislators.filter(x => x.house === house)) {
      const pe = Sim.votes.policyEval(S, { axes: m.axes, flagship: [] }, bill);
      if ((vote === "yes" ? -pe : pe) < .4) continue;
      if (Sim.rng.chance(S, Math.max(0, (50 - pl.cohesion) + Math.max(0, 55 - (pl.gravity ?? 55))) / 100 * (1 - m.loyalty / 100) * k)) { n++; m.loyalty = clamp(m.loyalty - 10, 0, 100); pl.cohesion -= 1; }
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
    if (n >= 5) dest = Sim.realign.newParty(S, axes, { lower: lo, upperA: ua, upperB: ub, support: me.support * n / Math.max(1, n + pl.legislators.length) * .8, from: "player", frac: n / Math.max(1, n + pl.legislators.length) * .8 });
    else { dest = Sim.state.rivals(S).sort((a, b) => Sim.util.A2(S.parties[b].axes, axes) - Sim.util.A2(S.parties[a].axes, axes))[0]; const d = S.parties[dest]; d.lower += lo; d.upperA += ua; d.upperB += ub; }
    for (const [k, id] of Object.entries(pl.officers)) if (leaving.some(m => m.id === id)) delete pl.officers[k];
    S.log.push({ type: "partySplit", n, dest });
  }
  // 26.6 不祥事
  function scandals(S) {
    const pl = P(S), half = pl.transparency ? .5 : 1;
    const gov = S.government;
    for (const m of [...pl.legislators].sort(() => Sim.rng.next(S) - .5)) {
      const isMinister = gov.cabinet && Object.values(gov.cabinet).some(x => x.memberId === m.id);
      const p = (isMinister ? m.risk * .03 : m.post ? m.risk * .02 : m.risk * .005) * half;
      if (!Sim.rng.chance(S, p)) continue;
      if (isMinister || m.post) Sim.deals.offer(S, { type: "scandal", from: "player", personId: m.id, role: isMinister ? "minister" : "officer", dueAt: S.t + 1 });
      else { Sim.supportModel.shock(S, "player", -.3); Sim.deals.offer(S, { type: "scandal", from: "player", personId: m.id, role: "member", dueAt: S.t + 1 }); }
      break;
    }
    // 連立相手の閣僚
    if (gov.pm === "player" && gov.cabinet) for (const [post, x] of Object.entries(gov.cabinet)) {
      if (x.party === "player" || x.party === "civilian" && !x.profile) continue;
      if (x.profile && Sim.rng.chance(S, (x.profile.risk || .1) * .03)) { Sim.deals.offer(S, { type: "scandal", from: x.party === "civilian" ? "player" : x.party, post, role: "partnerMinister", dueAt: S.t + 1 }); break; }
    }
  }
  // 26.6 不祥事の対処。現実の政党と同じく、説明・調査・処分の段階から選ぶ。
  // 離党は一番重い処分の1つでしかない。action は文字列。旧い真偽値も受ける
  // （true＝更迭・交代・離党勧告、false＝静観。期限切れも静観になる）
  function scandalActions(o) {
    const base = [
      { id: "explain", label: "本人に説明・謝罪させる", desc: "記者会見と国会での説明で幕引きを図る。信頼が少し戻るが、本人は不満を持つ" },
      ...(o.investigated ? [] : [{ id: "investigate", label: "党内調査して判断を保留する", desc: "翌月に結果が出る。問題なしなら信頼が戻り、事実なら改めて処分を決める" }]),
      { id: "reprimand", label: "厳重注意する", desc: "戒告の処分。議席も役職もそのままで、信頼が少し戻る" },
    ];
    if (o.role === "partnerMinister") return [
      { id: "explain", label: "説明・謝罪を求める", desc: "連立相手に説明責任を果たさせる。満足度が少し下がる" },
      ...(o.investigated ? [] : [{ id: "investigate", label: "調査を求めて判断を保留する", desc: "翌月に結果が出る。事実なら改めて更迭を決める" }]),
      { id: "dismiss", label: "更迭する", desc: "内閣支持率が下がり、連立相手の満足度も下がる" },
      { id: "defend", label: "続投させる", desc: "連立相手をかばう。満足度は下がらないが、自党の信頼が下がる" },
      { id: "silent", label: "静観する", desc: "何もしない。信頼が下がり、批判が長引く" },
    ];
    const out = [...base];
    if (o.role === "minister") out.push({ id: "dismiss", label: "更迭する", desc: "閣僚を辞めさせる。議員の議席は残る" });
    if (o.role === "officer") out.push({ id: "replace", label: "党役員を交代させる", desc: "役職だけ外す。議員の議席は残る" });
    out.push(
      { id: "suspend", label: "党員資格停止にする（6か月）", desc: "役職も外れる。処分のあいだ党役員には就けない。結束が下がる" },
      { id: "noEndorse", label: "次回選挙で公認しない", desc: "議席は任期まで残るが、次の選挙では自党の候補にならない" },
      { id: "expel", label: "離党勧告・除名する", desc: "党を離れる。議席は無所属として残り、自党の議席が1減る" },
      { id: "resign", label: "議員辞職を求める", desc: "議席そのものを空ける。選挙区なら補欠選挙、比例なら繰り上げになる" },
      { id: "defend", label: o.role === "member" ? "かばう" : "続投させる", desc: "本人を擁護する。本人の忠誠は上がるが、信頼が下がる" },
      { id: "silent", label: "静観する", desc: "何もしない。信頼が下がり、批判が長引く" },
    );
    return out;
  }
  const scandalActionOf = (o, accept) => typeof accept === "string" ? accept
    : accept ? ({ minister: "dismiss", partnerMinister: "dismiss", officer: "replace", member: "expel" })[o.role] : "silent";
  function stripPosts(S, m) {
    const pl = P(S);
    for (const [k, id] of Object.entries(pl.officers)) if (id === m.id) delete pl.officers[k];
    if (S.government?.cabinet && Object.values(S.government.cabinet).some(x => x.memberId === m.id)) Sim.cabinet.removeMinister(S, m.id);
    m.post = null; m.postSince = null;
  }
  // 離党勧告・除名：議席は無所属として残る
  function expelMember(S, m) {
    const pl = P(S), me = S.parties.player;
    stripPosts(S, m);
    pl.legislators = pl.legislators.filter(x => x !== m);
    if (m.house === "lower") { me.lower = Math.max(0, me.lower - 1); if (m.seatType === "smd") me.lowerSmd = Math.max(0, (me.lowerSmd || 0) - 1); S.parties.ind.lower++; if (m.seatType === "smd") S.parties.ind.lowerSmd = (S.parties.ind.lowerSmd || 0) + 1; const homeDistrict = m.districtHome || m.district; if (homeDistrict && S.districtState[homeDistrict]) S.districtState[homeDistrict].incumbent = "ind"; }
    else { const k = m.upperCohort === "A" ? "upperA" : "upperB"; me[k] = Math.max(0, me[k] - 1); S.parties.ind[k]++; }
  }
  // 議員辞職：議席を空ける。衆院選挙区は空席になって補欠選挙、比例は繰り上げで議席が残る
  function resignMember(S, m) {
    const pl = P(S), me = S.parties.player;
    stripPosts(S, m);
    pl.legislators = pl.legislators.filter(x => x !== m);
    const homeDistrict = m.districtHome || m.district; // 国替えしていても、空席になるのは自分の選挙区
    if (m.house === "lower" && m.seatType === "smd" && homeDistrict) {
      me.lower = Math.max(0, me.lower - 1); me.lowerSmd = Math.max(0, (me.lowerSmd || 0) - 1);
      delete S.districtState[homeDistrict];
      const byeAt = (() => { for (let t = S.t + 1; t <= S.t + 12; t++) { const mo = Sim.util.ym(t).m; if (mo === 4 || mo === 10) return t; } return S.t + 6; })();
      const d = Data.districts.find(x => x.id === homeDistrict);
      (S.schedule.byeVacancies = S.schedule.byeVacancies || []).push({ district: homeDistrict, pref: d?.pref || m.home, block: d?.block || m.prBlock, incumbent: "player", name: m.name, at: S.t, byeAt });
      S.schedule.nextBye = Math.min(...S.schedule.byeVacancies.map(x => x.byeAt ?? byeAt));
      S.log.push({ type: "resignation", district: homeDistrict, party: "player", name: m.name, byeAt });
    } else if (m.house === "upper" && m.seatType === "smd") {
      const k = m.upperCohort === "A" ? "upperA" : "upperB"; me[k] = Math.max(0, me[k] - 1);
    }
    // 比例は繰り上げ当選で議席が残るので、人数をそろえる
    syncCount(S);
  }
  function respondScandal(S, o, accept) {
    const pl = P(S), gov = S.government, me = S.parties.player, m = pl.legislators.find(x => x.id === o.personId);
    const action = scandalActionOf(o, accept);
    const trust = d => { pl.trust = clamp(pl.trust + d, 0, 100); };
    const support = d => { Sim.supportModel.shock(S, "player", d); };
    if (action === "investigate") {
      // 調査のあいだ批判は続く。結果は翌月の monthly で出す
      trust(-1);
      (pl.scandalInvestigations = pl.scandalInvestigations || []).push({ personId: o.personId || null, post: o.post || null, from: o.from, role: o.role, name: m?.name || null, dueAt: S.t + 1 });
    } else if (o.role === "partnerMinister") {
      if (action === "dismiss") { gov.approval = clamp(gov.approval - 3, 0, 100); gov.satisfaction[o.from] = clamp((gov.satisfaction[o.from] ?? 60) - 5, 0, 100); delete gov.cabinet[o.post]; }
      else if (action === "explain") { trust(1); gov.satisfaction[o.from] = clamp((gov.satisfaction[o.from] ?? 60) - 2, 0, 100); }
      else if (action === "defend") trust(-3);
      else { trust(-2); gov.scandalDrag = (gov.scandalDrag || 0) + 1; } // 静観
    } else if (m) {
      if (action === "explain") { trust(1); support(.1); m.loyalty = clamp(m.loyalty - 5, 0, 100); m.risk = Math.max(.01, m.risk * .8); if (o.role === "minister") gov.approval = clamp(gov.approval - 1, 0, 100); }
      else if (action === "reprimand") { trust(1); pl.cohesion = clamp(pl.cohesion - 1, 0, 100); m.loyalty = clamp(m.loyalty - 10, 0, 100); m.discipline = "reprimand"; m.disciplineAt = S.t; }
      else if (action === "dismiss") { gov.approval = clamp(gov.approval - 3, 0, 100); trust(1); m.loyalty = clamp(m.loyalty - 15, 0, 100); Sim.cabinet.removeMinister(S, m.id); }
      else if (action === "replace") { support(-.3); trust(1); m.loyalty = clamp(m.loyalty - 15, 0, 100); stripPosts(S, m); }
      else if (action === "suspend") { trust(2); support(.1); pl.cohesion = clamp(pl.cohesion - 3, 0, 100); m.loyalty = clamp(m.loyalty - 20, 0, 100); m.discipline = "suspend"; m.disciplineAt = S.t; m.suspendedUntil = S.t + 6; stripPosts(S, m); if (o.role === "minister") gov.approval = clamp(gov.approval - 3, 0, 100); }
      else if (action === "noEndorse") { trust(1); pl.cohesion = clamp(pl.cohesion - 2, 0, 100); m.loyalty = clamp(m.loyalty - 25, 0, 100); m.noEndorse = true; m.discipline = "noEndorse"; m.disciplineAt = S.t; }
      else if (action === "expel") { trust(2); pl.cohesion = clamp(pl.cohesion - 2, 0, 100); expelMember(S, m); if (o.role === "minister") gov.approval = clamp(gov.approval - 3, 0, 100); }
      else if (action === "resign") { trust(3); support(.2); pl.cohesion = clamp(pl.cohesion - 2, 0, 100); resignMember(S, m); if (o.role === "minister") gov.approval = clamp(gov.approval - 3, 0, 100); }
      else if (action === "defend") { trust(-2); m.loyalty = clamp(m.loyalty + 10, 0, 100); pl.cohesion = clamp(pl.cohesion + 1, 0, 100); if (o.role === "minister") gov.scandalDrag = (gov.scandalDrag || 0) + 1; if (o.role === "officer") pl.trustDrag = { months: 3, amount: 2 }; }
      else { // 静観
        trust(-2); support(-.2);
        if (o.role === "minister") gov.scandalDrag = (gov.scandalDrag || 0) + 1;
        if (o.role === "officer") pl.trustDrag = { months: 3, amount: 2 };
      }
    }
    S.log.push({ type: "scandalHandled", role: o.role, action, accept: action !== "silent" && action !== "defend", name: m?.name || o.name || null });
    return true;
  }
  // 党内調査の結果。問題なしなら幕引き、事実なら処分を改めて決める（調査は重ねられない）
  function scandalInvestigationsMonthly(S) {
    const pl = P(S), list = pl.scandalInvestigations || [];
    if (!list.length) return;
    pl.scandalInvestigations = list.filter(x => x.dueAt > S.t);
    for (const x of list.filter(x => x.dueAt <= S.t)) {
      const m = pl.legislators.find(z => z.id === x.personId);
      // 本人が離党していても調査結果は出す（消えない）
      const risk = m ? m.risk : (S.government.cabinet?.[x.post]?.profile?.risk || .1);
      if (Sim.rng.chance(S, clamp(.75 - risk, .35, .7))) {
        pl.trust = clamp(pl.trust + 2, 0, 100);
        S.log.push({ type: "scandalCleared", role: x.role, name: m?.name || x.name || null });
      } else {
        pl.trust = clamp(pl.trust - 3, 0, 100); Sim.supportModel.shock(S, "player", -.3);
        S.log.push({ type: "scandalConfirmed", role: x.role, name: m?.name || x.name || null });
        if (m || x.role === "partnerMinister") Sim.deals.offer(S, { type: "scandal", from: x.from, personId: x.personId, post: x.post, role: x.role, investigated: true, dueAt: S.t + 1 });
      }
    }
  }
  Sim.people = { OFFICERS, SPECIALTIES, makePerson, ability, abilityLevel, shownAbilityLevel, addLegislator, initLegislators, syncCount, officer, canHold, setOfficers, autoOfficers, heavies, monthly, defectors, defectParty, respondScandal, scandalActions, allPeople };
})();
