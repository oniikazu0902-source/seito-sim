"use strict";
// 仕様 28章 選挙対策
(() => {
  const { clamp, sum } = Sim.util;
  const P = S => S.player;
  const personById = (S, id) => P(S).candidateList.find(c => c.id === id) || P(S).legislators.find(c => c.id === id);
  // 28.2 候補者の上限。支部に、知事のいる県の組織で集められる分（22.8）を足す
  // 候補者の上限。支部は47を超えると1つあたりの増え方が細る（最大141）
  const cap = S => Math.max(10, Math.round(10 * Math.min(P(S).branches, 47) + 3 * Math.max(0, P(S).branches - 47)) + Sim.local.governorEffects(S).candidateCap);
  // 選挙区IDから比例ブロックを求める（統合・分割した区でも、都道府県の名前で分かる）
  function blockOfDistrict(districtId, districts = []) {
    if (!districtId) return null;
    const hit = districts.find(d => d.id === districtId) || Data.districts.find(d => d.id === districtId);
    if (hit) return hit.block;
    const pref = Data.prefTable.find(([name]) => districtId.startsWith(name.replace(/[都道府県]$/, "")));
    return pref ? pref[2] : null;
  }
  const homeBlock = p => (Data.prefTable.find(([name]) => name === p?.home) || [])[2] || null;
  const validBlock = b => b === "nation" || !!Data.blocks[b];
  // 衆院比例に載れる人か。古い名簿の記載が残っていても、参院議員や、
  // 別のブロックの選挙区に立っている人を、そのブロックの名簿には数えない
  // （選挙区と比例で二重に当選し、人数の合わない議席が生まれるため）
  function eligibleLowerPr(p, block, districts = []) {
    if (!p || p.noEndorse || (p.house && p.house !== "lower") || p.upperDistrict || p.upperPr) return false;
    if (p.district && block !== "nation" && blockOfDistrict(p.district, districts) !== block) return false;
    return true;
  }

  // 28.3 候補者のロック。比例と選挙区をそれぞれ固定できる。
  // locks = { district: 衆院の選挙区ID, pr: 衆院比例のブロック, upperDistrict: 参院の選挙区ID, upperPr: true }
  // ロックした先と両立しない場所には立てられない。例：東北ブロック比例に固定した人は、
  // 福島（東北）の選挙区の候補には出るが、福井（北陸信越）の選挙区の候補には出ない
  const locksOf = c => c?.locks || {};
  // 配置を消すときは、その配置のロックも消す。ロックだけ残ると、画面に鍵が出ていないのに
  // 立てられる区がなくなって、選挙区の一覧が空になる（選挙のあとの配置の消去で起きていた）
  const clearLocks = (c, kinds) => { if (c?.locks) for (const k of kinds) delete c.locks[k]; };
  function canPlaceDistrict(S, c, districtId) {
    const L = locksOf(c);
    if (L.upperDistrict || L.upperPr) return false;
    if (L.district && L.district !== districtId) return false;
    if (L.pr && blockOfDistrict(districtId) !== L.pr) return false;
    return true;
  }
  function canPlaceUpperDistrict(S, c, districtId) {
    const L = locksOf(c);
    if (L.district || L.pr || L.upperPr) return false;
    if (L.upperDistrict && districtId && L.upperDistrict !== districtId) return false;
    if (L.upperDistrict && !districtId) return false; // 固定した選挙区からは外せない
    return true;
  }
  function canPr(S, c, block) {
    const L = locksOf(c);
    if (L.upperDistrict || L.upperPr) return false;
    if (L.pr && L.pr !== block) return false;
    if (L.district && blockOfDistrict(L.district) !== block) return false;
    return true;
  }
  function canUpperPr(S, c, on = true) {
    const L = locksOf(c);
    if (L.district || L.pr || L.upperDistrict) return false;
    if (L.upperPr && !on) return false; // 比例に固定したら名簿から外せない
    return true;
  }
  // ロックを付ける／外す。付ける場合は、その場所へ配置もする（配置できない場所には固定できない）
  function setLock(S, personId, kind, value) {
    Sim.cache.touch(S);
    const c = personById(S, personId); if (!c) return false;
    c.locks = c.locks || {};
    if (!value) { delete c.locks[kind]; return true; }
    if (kind === "district") { if (!canPlaceDistrict(S, c, value) || !place(S, personId, value)) return false; }
    else if (kind === "pr") { if (!canPr(S, c, value)) return false; addPr(S, value, personId, (P(S).prList[value] || []).find(e => e.id === personId)?.rank || 1); }
    else if (kind === "upperDistrict") { if (!canPlaceUpperDistrict(S, c, value) || !placeUpper(S, personId, value)) return false; }
    else if (kind === "upperPr") { if (!canUpperPr(S, c, true) || !setUpperPr(S, personId, true)) return false; value = true; }
    else return false;
    c.locks[kind] = value;
    return true;
  }

  function initCandidates(S, n) { for (let i = 0; i < n; i++) addCandidate(S, { origin: Sim.rng.chance(S, .5) ? "new" : "bureaucrat" }); }
  function addCandidate(S, opts = {}) {
    if (P(S).candidateList.length >= cap(S)) return null;
    const c = Sim.people.makePerson(S, { avg: 5, ...opts });
    Object.assign(c, { origin: opts.origin || "new", home: opts.home || Sim.rng.pick(S, Data.prefTable)[0], district: null, prBlock: null, prRank: null });
    if (opts.popularity !== undefined) c.popularity = opts.popularity;
    P(S).candidateList.push(c); return c;
  }

  // 28.3 当選した選挙区（自分の選挙区）。配置先 c.district とは別に持つ。
  // 国替えしても移らず、国替え先ではその区の現職として扱わない。
  // districtHome のない古い保存データは、いま配置されている区を自分の選挙区とみなす
  const lowerDistrictHome = c => c?.districtHome || (c?.house === "lower" && c.seatType !== "pr" ? c.district : null) || null;
  const isLowerIncumbentIn = (c, did) => !!c && c.house === "lower" && c.seatType !== "pr" && !!did && lowerDistrictHome(c) === did;
  // 28.2 候補者の質
  function quality(S, c, d, house) {
    let q = 1 + (Sim.people.ability(c, "campaign") - 5) * .03 + (c.popularity || 0) / 500;
    if (c.home && (d.prefs ? d.prefs.includes(c.home) : d.pref === c.home)) q += .08;
    // 現職の上乗せは同じ院の自分の区だけ。区名が同じでも衆院現職が参院へ漏れない
    if (house !== "upper" && isLowerIncumbentIn(c, d.id)) q += .15; // その区の現職本人だけ。国替えした現職には付かない
    if (house !== "lower" && isUpperDistrictIncumbent(S, c) && upperDistrictHome(c) === d.id) q += .15; // 19.2 参院の区選出現職も自分の選挙区では同じ
    if (c.placedAt !== undefined && S.schedule.dissolvedAt !== undefined && c.placedAt >= S.schedule.dissolvedAt) q -= .03; // 28.3 準備不足
    return q * Sim.stronghold.koenkaiMult(S, c, d); // 28.2 後援会
  }
  // 28.6、28.10 補欠選挙の規模。区数が少ないときは、全国選挙と同じ費用と効きにしない。
  // 広報費は10区で全国と同じ額、1区では10分の1。効きは費用ほどは細らせず、倍率の平方根を掛ける。
  // 党首の遊説・応援演説は、実際に回れる区数（最大3区・2区）で費用を割り、効きも平方根で細らせる。
  function byeDistrictCount(S) {
    const all = S.schedule.byeVacancies || [], due = all.filter(v => (v.byeAt ?? S.t) <= S.t);
    return Math.max(1, (due.length ? due : all).length);
  }
  const byeOnlyTurn = S => !!(S.electionTurn?.kinds?.length === 1 && S.electionTurn.kinds[0] === "bye");
  function byeCampaign(S) {
    const T = Data.TUNING, n = byeDistrictCount(S), adScale = Math.min(1, n / T.BYE_AD_FULL_DISTRICTS);
    const leaderDistricts = Math.min(3, n), endorseDistricts = Math.min(2, n);
    return { districts: n, adScale, adEffectFactor: Math.sqrt(adScale),
      leader: { districts: leaderDistricts, cost: Math.round(1000 * leaderDistricts / 3), effect: 4 * Math.sqrt(leaderDistricts / 3) },
      endorse: { districts: endorseDistricts, cost: Math.round(300 * endorseDistricts / 2), effect: 2 * Math.sqrt(endorseDistricts / 2) },
      funds: { unitCost: T.BYE_FUNDS_UNIT, unitEffect: T.BYE_FUNDS_EFFECT, cap: T.BYE_FUNDS_CAP } };
  }
  const byeAdCost = (S, amount = adBudget(S)) => Math.round(amount * byeCampaign(S).adScale);
  const byeAdEffect = (S, amount = adBudget(S)) => adEffect(amount) * byeCampaign(S).adEffectFactor;
  // 選挙区ごとの上乗せ（28.6、22.6、11.7、26.4）。補欠選挙の区では、全国選挙と同月でない限り
  // 区数で割った広報費の効きを使う
  function bonus(S, did, opts = {}) {
    const b = P(S).campaignBoost || {};
    let x = (b[did] || 0) / 100;
    const ties = Object.values(P(S).ties); if (ties.length) x += .03 * Math.max(...ties) / 100;
    if (P(S).mobilizedFor === "next") x += Math.min(.03, (S.parties.player.local.prefAssembly + S.parties.player.local.muniAssembly) / 20000);
    const sg = Sim.people.officer(S, "sg"); if (sg) x += (Sim.people.ability(sg, "campaign") - 5) * .004;
    // 地方組織は組織の届き方として支持率に入っている。選挙区でも重ねて足さない。
    // ここに残すのは、投票へ行く人を増やす基盤の動員だけ（5章）
    x += Sim.supporters.districtBonus(S); // 4.8 基盤の動員（選挙区で最大+8%）
    const nationalTurn = S.electionTurn?.kinds?.some(k => k === "lower" || k === "upper");
    return x + (opts.bye && !nationalTurn ? byeAdEffect(S) : adBonus(S));
  }
  // 28.10 広報費：選んだ額で、選挙区と比例の得票の比が上がる（額が大きいほど伸びは小さい）
  const adBudget = S => P(S).adBudget ?? Data.TUNING.AD_DEFAULT;
  const adEffect = amount => Data.TUNING.AD_MAX * (1 - Math.exp(-amount / Data.TUNING.AD_SCALE));
  const adBonus = S => adEffect(adBudget(S));
  function setAdBudget(S, amount) { Sim.cache.touch(S); P(S).adBudget = Math.max(0, Math.round(amount)); }
  // 5章 比例への上乗せは基盤の動員だけ。信頼・注目（認知度）・地方組織（組織の届き方）は
  // 浮動層の選択に入って得票見込みに表れるので、ここでも足すと二重に効く
  function prParamBonus(S) {
    const mob = Sim.supporters.prBonus(S);
    return { mob, trust: 0, attention: 0, local: 0, total: mob };
  }
  const prBonus = S => (P(S).campaignBoost?.pr || 0) / 100 + adBonus(S) + prParamBonus(S).total;
  // 28.4 比例名簿の人気：人気50を超えた候補が名簿にいると、そのブロック（参院は全国）の比例得票が増える。
  // 人気の高い順に、2人目以降は効きが0.6倍ずつ減る。人気の低い候補を載せても得票は減らない
  function prPopularityBonus(persons) {
    const T = Data.TUNING;
    const pops = persons.map(p => p.popularity || 0).filter(x => x > T.PR_POP_BASE).sort((a, b) => b - a);
    let x = 0, w = 1;
    for (const pop of pops) { x += w * (pop - T.PR_POP_BASE); w *= T.PR_POP_DECAY; }
    return Math.min(T.PR_POP_MAX, T.PR_POP_K * x);
  }
  // 衆院の比例得票の上乗せ（選挙戦・広報費＋そのブロックの名簿の人気）
  const lowerPrBonus = (S, block, districts = []) => prBonus(S) + prPopularityBonus(prListView(S, block, districts));
  // 改選を迎える参院の比例現職か。選挙区へ移したあとも seatType は "pr" のままなので、
  // 選挙区から外せば比例名簿に戻る。seatType のない古い保存データは、選挙区を持たなければ比例現職とみなす
  const isUpperPrSeat = c => !!c && c.house === "upper" && (c.seatType === "pr" || (!c.seatType && !c.upperDistrict));
  const isUpperPrIncumbent = (S, c) => isUpperPrSeat(c) && c.upperCohort === Sim.elections.upperCohort(S);
  // 改選を迎える参院の区選出現職か。seatType のない古い保存データは、選挙区を持てば区選出とみなす
  const isUpperDistrictSeat = c => !!c && c.house === "upper" && (c.seatType === "smd" || (!c.seatType && !!c.upperDistrict));
  const isUpperDistrictIncumbent = (S, c) => isUpperDistrictSeat(c) && c.upperCohort === Sim.elections.upperCohort(S);
  // 参院の比例名簿に載っている人（候補者＋改選を迎える現職）。
  // 比例現職は選挙区へ移すと名簿から外れる。区選出現職は比例へ移したときだけ
  // （upperPr が立っているときだけ）名簿に入り、自分の選挙区に立つあいだは入らない
  function upperPrList(S) {
    return [...P(S).candidateList.filter(c => c.upperPr && !c.district && !c.upperDistrict && !c.noEndorse), ...P(S).legislators.filter(m => !m.noEndorse && !m.upperDistrict && !m.district && (isUpperPrIncumbent(S, m) || (isUpperDistrictIncumbent(S, m) && m.upperPr)))];
  }
  // 区選出現職が戻れる選挙区（比例へ移す前の自分の選挙区）
  const upperDistrictHome = c => c?.upperDistrictHome || c?.upperDistrict || null;
  // 参院の選挙区へ立てられるか（ロックに加え、区選出現職は自分の選挙区だけ）
  function canPlaceUpper(S, c, districtId) {
    if (!c || !districtId || !canPlaceUpperDistrict(S, c, districtId)) return false;
    if (c.house && !isUpperPrIncumbent(S, c) && !isUpperDistrictIncumbent(S, c)) return false;
    if (isUpperDistrictIncumbent(S, c)) { const home = upperDistrictHome(c); if (home && home !== districtId) return false; }
    return true;
  }
  const upperPrBonus = S => prBonus(S) + prPopularityBonus(upperPrList(S));

  // 衆院の配置：選挙区ID → 候補者の配列。現職の衆院議員は自分の選挙区に自動で立つ
  function lowerPlacement(S, districts) {
    const ids = new Set(districts.map(d => d.id)), out = {};
    const add = (did, c) => { if (ids.has(did) && !(out[did] || []).some(x => x.id === c.id)) (out[did] = out[did] || []).push(c); };
    for (const c of P(S).candidateList) if (c.district && !c.noEndorse) add(c.district, c);
    for (const m of P(S).legislators) if (m.house === "lower" && m.district && !m.noEndorse) add(m.district, m);
    return out;
  }
  function upperPlacement(S) {
    const out = {}, cohort = Sim.elections.upperCohort(S);
    for (const c of P(S).candidateList) if (c.upperDistrict) (out[c.upperDistrict] = out[c.upperDistrict] || []).push(c);
    for (const m of P(S).legislators) if (m.house === "upper" && m.upperCohort === cohort && m.upperDistrict && !m.noEndorse) (out[m.upperDistrict] = out[m.upperDistrict] || []).push(m);
    return out;
  }
  // 明示して載せなくても名簿に自動で入る人（選挙区の重複立候補と、比例単独の現職）。
  // 「外した候補」（prExclude）は、この自動で入る人を名簿から外すための印である。
  // 比例単独で載せた候補者を外したときは印を付けず、「比例単独で載せる候補を選ぶ」に戻す
  const isAutoPr = p => !!p && (!!p.district || (p.house === "lower" && p.seatType === "pr"));
  // 28.4 比例名簿。重複立候補は同じ順位で、惜敗率の高い順
  // 28.4 衆院の比例名簿（ブロックごと）。選挙の計算と画面の両方で使う。状態は変えない
  // 返り値：順位の順に並べた名簿。kind は "dual"（重複立候補）、"single"（比例単独）、"incumbent"（比例単独の現職）、"fill"（名簿が足りないときに自動で載る候補）
  function prListView(S, block, districts, opts = {}) {
    const ex = P(S).prExclude || [], inBlock = d => d.block === block || block === "nation";
    const where = {}; for (const d of districts) if (inBlock(d)) for (const c of d.candidates) if (c.party === "player" && c.personId) where[c.personId] = { district: d.id, won: c.won, ratio: c.ratio, votes: c.votes, partyVotes: c.partyVotes || 0, valid: d.valid };
    const list = [];
    for (const e of P(S).prList[block] || []) { const p = personById(S, e.id); if (p && !ex.includes(e.id) && eligibleLowerPr(p, block, districts) && !list.some(x => x.id === e.id)) list.push({ id: e.id, rank: e.rank, p, explicit: true }); }
    // 名簿に載せていない、そのブロックの選挙区の候補者は、重複立候補（1位）として扱う
    for (const id of Object.keys(where)) if (!list.some(e => e.id === id) && !ex.includes(id)) { const p = personById(S, id); if (p && eligibleLowerPr(p, block, districts)) list.push({ id, rank: 1, p, auto: true }); }
    // 比例単独の現職も名簿に入る。ブロックを持たない比例現職（重複で復活した人、
    // 議席に合わせて補われた人、古い保存データ）は、地元のブロックの名簿に入れる
    for (const m of P(S).legislators) if (m.house === "lower" && m.seatType === "pr" && !m.district && !list.some(e => e.id === m.id) && !ex.includes(m.id) && eligibleLowerPr(m, block, districts)
      && (block === "nation" || m.prBlock === block || (!validBlock(m.prBlock) && homeBlock(m) === block))) list.push({ id: m.id, rank: 1, p: m, auto: true });
    // 名簿に載せていない候補者は自動で載せない（供託金を払っていない候補者が当選しないように）
    // 重複立候補の順位は決められない。同じ1位に並べ、惜敗率の高い順にする（古い保存データで別の順位が残っていても1位として扱う）
    // 重複立候補者は選挙区で有効票の1/10未満なら比例復活できない（他党と同じ）。
    // 本番の配分（revivalCheck）だけに効かせ、選挙前の名簿表示では見込みで除かない
    const eligible = opts.revivalCheck ? list.filter(e => { const w = where[e.id]; return !w || w.won || w.valid == null || w.votes == null || w.votes >= w.valid / 10 || w.partyVotes >= w.valid / 10; }) : list;
    const out = eligible.map(e => { const w = where[e.id]; return { id: e.id, name: e.p.name, popularity: e.p.popularity || 0, rank: w ? 1 : e.rank, kind: e.fill ? "fill" : w ? "dual" : e.p.house === "lower" ? "incumbent" : "single", district: w?.district || null, ratio: w ? (w.won ? null : w.ratio) : null, wonDistrict: !!(w && w.won), auto: !!e.auto }; });
    // 同じ順位の重複立候補者は、惜敗率の高い順
    out.sort((a, b) => a.rank - b.rank || (b.ratio ?? (b.kind === "dual" ? 0 : 101)) - (a.ratio ?? (a.kind === "dual" ? 0 : 101)));
    return out;
  }
  function prWinners(S, block, districts, n, used = new Set()) {
    const list = prListView(S, block, districts, { revivalCheck: true, fillTo: n + (prListView(S, block, districts, { revivalCheck: true }).filter(e => e.wonDistrict).length), used }).filter(e => !e.wonDistrict);
    // 12.5 名簿の形：拘束は政党の順位、非拘束・自由は候補者名票（人気と惜敗率）の多い順
    if (S.lowerSystem.listType === "open" || S.lowerSystem.listType === "free")
      list.sort((a, b) => ((b.popularity || 0) + (b.ratio || 0)) - ((a.popularity || 0) + (a.ratio || 0)));
    return list.slice(0, n).map(e => ({ id: e.id, name: e.name, dual: e.kind === "dual" }));
  }
  // 画面の操作
  function removePr(S, id) {
    const p0 = personById(S, id); if (locksOf(p0).pr) return false; // 比例に固定した人は名簿から外せない
    Sim.cache.touch(S);
    for (const k of Object.keys(P(S).prList)) P(S).prList[k] = P(S).prList[k].filter(e => e.id !== id);
    // 自動で名簿に入る人だけ「外した候補」として残す。比例単独の候補者は
    // 「比例単独で載せる候補を選ぶ」に戻る（「外した候補を戻す」に混ぜない）
    if (isAutoPr(p0)) (P(S).prExclude = P(S).prExclude || []).includes(id) || P(S).prExclude.push(id);
    else P(S).prExclude = (P(S).prExclude || []).filter(x => x !== id);
  }
  function addPr(S, block, id, rank) {
    const p0 = personById(S, id); if (!p0 || !canPr(S, p0, block)) return false;
    Sim.cache.touch(S);
    P(S).prExclude = (P(S).prExclude || []).filter(x => x !== id);
    for (const k of Object.keys(P(S).prList)) P(S).prList[k] = P(S).prList[k].filter(e => e.id !== id);
    (P(S).prList[block] = P(S).prList[block] || []).push({ id, rank: p0.district ? 1 : Math.max(1, Math.round(rank || 1)) }); // 重複立候補は1位だけ
    const p = personById(S, id); if (p) p.prBlock = block;
  }
  function upperPrWinners(S, n) {
    const list = upperPrList(S);
    // 参院は非拘束が現行。拘束名簿式では名簿に載せた順のまま当選する
    if ((S.upperSystem.listType || "open") === "open") list.sort((a, b) => b.popularity - a.popularity);
    return list.slice(0, n).map(c => ({ id: c.id, name: c.name }));
  }

  // 29.4 供託金と公認料。最終段階で実際に立つ人数で数える。
  // 衆院は選挙区の候補全員に供託金と公認料、比例単独（比例現職を含む）に
  // 比例の供託金、重複立候補に比例分の供託金を足す。選挙区に立てた候補は
  // 名簿から外していない限り自動で重複になるため、明示した名簿の記載だけで
  // 数えると現職などの重複分が漏れる。名簿は選挙の計算と同じ prListView で、
  // 最終の選挙区候補を渡して作る（全国一区のときは全国の名簿で数える）
  function electionCost(S, kind) {
    const T = Data.TUNING;
    let smd = 0, pr = 0, dual = 0;
    if (kind === "bye") {
      smd = Sim.elections.forecastBye(S).plans.filter(pl => pl.candidate).length;
    } else if (kind === "lower") {
      const districts = Sim.elections.buildDistricts(S);
      const placement = lowerPlacement(S, districts);
      smd = sum(Object.values(placement).map(x => x.length));
      if (S.lowerSystem.prSeats > 0) {
        const finalDistricts = districts.map(d => ({ ...d, candidates: (placement[d.id] || []).map(c => ({ party: "player", personId: c.id })) }));
        const blocks = S.lowerSystem.prNationwide ? ["nation"] : Object.keys(Data.blocks);
        const seen = new Map();
        for (const b of blocks) for (const e of prListView(S, b, finalDistricts)) if (!seen.has(e.id)) seen.set(e.id, e.kind);
        dual = [...seen.values()].filter(k => k === "dual").length;
        pr = seen.size - dual;
      }
    } else {
      const U = S.upperSystem;
      // 選挙で決めない制度（間接選挙・任命制・自治体政府代表制）では選挙区の候補は立たない
      if (!["indirect", "appointed", "stateGov"].includes(U.system)) {
        const valid = new Set(Sim.elections.upperDistricts(S).map(d => d.id));
        const placement = upperPlacement(S);
        smd = sum(Object.entries(placement).filter(([id]) => valid.has(id)).map(([, x]) => x.length));
      }
      if (U.prSeats > 0 && U.system !== "appointed") pr = new Set(upperPrList(S).map(c => c.id)).size;
    }
    // 衆参同日の選挙では、広報費は衆院の側で1回だけ払う
    const ad = (kind === "upper" && S.electionTurn?.kinds?.includes("lower")) || (kind === "bye" && (S.electionTurn?.kinds?.includes("lower") || S.electionTurn?.kinds?.includes("upper"))) ? 0
      : kind === "bye" ? byeAdCost(S) : adBudget(S); // 28.10 補欠選挙の広報費は区数で割る
    const deposits = smd * (T.DEPOSIT_SMD + T.KOUNIN) + pr * T.DEPOSIT_PR + dual * (T.DEPOSIT_PR / 2);
    return { cost: deposits + ad, deposits, ad, smd, pr, dual };
  }
  function payDeposits(S, kind) {
    const { cost, smd, pr, dual } = electionCost(S, kind);
    Sim.partyFinance.spend(S, cost, "election");
    S.log.push({ type: "electionCost", amount: cost, smd, pr, dual });
  }
  // 同月に次の国政選挙が残っている間は、選挙戦の上乗せを消さない（衆参同日・参院＋補欠）
  function moreElectionsThisMonth(S, house) {
    const kinds = S.electionTurn?.kinds;
    if (kinds?.length) { const i = kinds.indexOf(house); return i >= 0 && i < kinds.length - 1; }
    const { m, y } = Sim.util.ym(S.t);
    if (house === "lower") return m === 7 && y >= 2028 && (y - 2028) % 3 === 0;
    if (house === "upper") return (S.schedule.byeVacancies || []).some(v => (v.byeAt ?? S.schedule.nextBye ?? Infinity) <= S.t);
    return false;
  }
  function clearBoostAfter(S, house) {
    if (moreElectionsThisMonth(S, house)) return;
    P(S).campaignBoost = {}; P(S).campaignFundsBoost = {}; P(S).mobilizedFor = null;
  }
  // 当落を議員と候補者に反映する
  function afterLower(S, res) {
    const won = new Set(), wonPr = new Set(), wonDistrict = {}, wonPrBlock = {};
    for (const d of res.districts) for (const c of d.candidates) if (c.party === "player" && c.won) { won.add(c.personId); wonDistrict[c.personId] = d; }
    for (const b of res.blocks) for (const id of b.parties.player?.electedIds || []) { wonPr.add(id); wonPrBlock[id] = b.id; }
    // 没収されなかった供託金を返す。選挙区分は得票が有効票の1/10以上（中選挙区比例代表制では政党得票でもよい）、
    // 重複立候補の比例分も同じ条件、比例単独は当選した場合に返す（落選は没収）
    let refund = 0;
    const districtOk = new Set();
    for (const d of res.districts) for (const c of d.candidates) if (c.party === "player" && (c.votes >= d.valid / 10 || (c.partyVotes || 0) >= d.valid / 10)) { refund += Data.TUNING.DEPOSIT_SMD; districtOk.add(c.personId); }
    if (S.lowerSystem.prSeats > 0) {
      const blocks = S.lowerSystem.prNationwide ? ["nation"] : Object.keys(Data.blocks);
      const seen = new Map();
      for (const b of blocks) for (const e of prListView(S, b, res.districts, { revivalCheck: true })) if (!seen.has(e.id)) seen.set(e.id, e.kind);
      // 1/10未満の重複立候補者は名簿表示から除かれるので、払った分は候補者配置から数え直す
      for (const d of res.districts) for (const c of d.candidates) if (c.party === "player" && c.personId && !seen.has(c.personId) && !districtOk.has(c.personId)) {
        const p = personById(S, c.personId);
        if (p && (P(S).prList[blockOfDistrict(d.id, res.districts)] || P(S).prList.nation || []).some(e => e.id === c.personId)) seen.set(c.personId, "dual");
      }
      for (const [id, kind] of seen) {
        if (kind === "dual") { if (districtOk.has(id)) refund += Data.TUNING.DEPOSIT_PR / 2; }
        else if (wonPr.has(id)) refund += Data.TUNING.DEPOSIT_PR;
      }
    }
    if (refund) Sim.partyFinance.earn(S, refund, "refund");
    const keep = [];
    for (const m of P(S).legislators) {
      if (m.house !== "lower") { keep.push(m); continue; }
      if (won.has(m.id) || wonPr.has(m.id)) { m.terms++; m.seatType = won.has(m.id) ? "smd" : "pr"; keep.push(m); }
      else P(S).candidateList.push(toFormer(m));
    }
    const newOnes = P(S).candidateList.filter(c => (won.has(c.id) || wonPr.has(c.id)) && !keep.includes(c));
    for (const c of newOnes) { c.house = "lower"; c.seatType = won.has(c.id) ? "smd" : "pr"; c.terms = (c.terms || 0) + 1; c.loyalty = 60; keep.push(c); }
    P(S).candidateList = P(S).candidateList.filter(c => !newOnes.includes(c));
    for (const c of P(S).candidateList) { c.district = null; clearLocks(c, ["district", "pr"]); }
    // 当選したブロックを比例現職に持たせる。古い prBlock や名簿の記載に頼ると、
    // 重複で復活した現職がブロックを持たず、選挙区を外したときに名簿から消える
    for (const m of keep) if (m.house === "lower") {
      m.upperDistrict = null; m.upperPr = false;
      if (wonDistrict[m.id]) { m.district = wonDistrict[m.id].id; m.districtHome = m.district; }
      else if (m.seatType === "pr") m.districtHome = null;
      m.prBlock = wonPrBlock[m.id] || blockOfDistrict(m.district, res.districts) || (validBlock(m.prBlock) ? m.prBlock : homeBlock(m));
    }
    P(S).legislators = keep;
    P(S).prList = {}; P(S).prExclude = []; clearBoostAfter(S, "lower"); P(S).pacts = P(S).pacts.filter(pc => pc.until > S.t);
    // 協定の履行（28.5）
    for (const pc of Sim.campaign.activePacts(S, true, "lower")) { Sim.state.addTies(S, pc.party, 20); pc.done = true; }
    Sim.people.syncCount(S);
  }
  // 落選した議員を元職の候補者にする。議員の印（house など）を消さないと、配置を外せない候補者になる
  function toFormer(m) {
    m.post = null; m.origin = "former"; m.popularity = clamp(m.popularity - 10, 0, 100);
    delete m.house; delete m.seatType; delete m.upperCohort; m.prBlock = null; m.districtHome = null; m.upperDistrict = null; m.upperDistrictHome = null; m.upperPr = false; m.locks = {};
    return m;
  }
  function afterUpper(S, res, cohort) {
    const won = new Set(), wonDistrict = {}, wonPr = new Set();
    for (const d of res.districts) for (const c of d.candidates) if (c.party === "player" && c.won) { won.add(c.personId); wonDistrict[c.personId] = d.id; }
    for (const c of res.playerPrUpper || []) { won.add(c.id); wonPr.add(c.id); }
    // 供託金の返還は衆院と同じ決まり：選挙区分は得票が有効票の1/10以上、比例単独は当選した場合
    if (!["indirect", "appointed", "stateGov"].includes(S.upperSystem.system)) {
      let refund = 0;
      for (const d of res.districts) for (const c of d.candidates) if (c.party === "player" && (c.votes >= d.valid / 10 || (c.partyVotes || 0) >= d.valid / 10)) refund += Data.TUNING.DEPOSIT_SMD;
      if (S.upperSystem.prSeats > 0) for (const id of wonPr) if (!wonDistrict[id]) refund += Data.TUNING.DEPOSIT_PR;
      if (refund) Sim.partyFinance.earn(S, refund, "refund");
    }
    const keep = [];
    for (const m of P(S).legislators) {
      if (m.house !== "upper" || m.upperCohort !== cohort) { keep.push(m); continue; }
      if (won.has(m.id)) { m.terms++; keep.push(m); }
      else P(S).candidateList.push(toFormer(m));
    }
    const newOnes = P(S).candidateList.filter(c => won.has(c.id) && !keep.includes(c));
    for (const c of newOnes) { c.house = "upper"; c.upperCohort = cohort; c.terms = (c.terms || 0) + 1; c.loyalty = 60; keep.push(c); }
    P(S).candidateList = P(S).candidateList.filter(c => !newOnes.includes(c));
    for (const c of P(S).candidateList) { c.upperDistrict = null; c.upperPr = false; clearLocks(c, ["upperDistrict", "upperPr"]); }
    // 比例で当選したか選挙区で当選したかを、現職にも候補者にも同じ形で残す。
    // 衆院の名簿に残った古い記載は消す（参院議員が衆院比例にも載るのを防ぐ）
    for (const m of keep) if (m.house === "upper" && m.upperCohort === cohort && won.has(m.id)) {
      m.seatType = wonPr.has(m.id) && !wonDistrict[m.id] ? "pr" : "smd";
      m.upperDistrict = wonDistrict[m.id] || null;
      m.upperDistrictHome = m.upperDistrict;
      m.district = null; m.prBlock = null; m.upperPr = false;
    }
    for (const k of Object.keys(P(S).prList)) P(S).prList[k] = P(S).prList[k].filter(e => !won.has(e.id));
    P(S).legislators = keep; clearBoostAfter(S, "upper");
    P(S).pacts = (P(S).pacts || []).filter(pc => pc.until > S.t);
    // 協定の履行（28.5）。参院選の協定だけを果たしたことにする
    for (const pc of Sim.campaign.activePacts(S, true, "upper")) { Sim.state.addTies(S, pc.party, 20); pc.done = true; }
    Sim.people.syncCount(S);
  }

  // 28.5 選挙協力。衆院選と参院選で別々に結ぶ（house で分ける。古い保存データは衆院選）
  const pactHouse = pc => pc.house === "upper" ? "upper" : "lower";
  // 28.5 選挙協力の対象になる区：自党と相手の両方が候補を立てている区。見込みの得票と、どちらが勝つ見込みかを返す
  function pactDistricts(S, party, house = "lower") {
    house = house === "upper" ? "upper" : "lower";
    const fc = house === "upper" ? Sim.elections.forecastUpper(S).res : Sim.elections.forecastLower(S).res;
    const incumbents = new Set(P(S).legislators.filter(m => house === "upper" ? isUpperDistrictIncumbent(S, m) : m.house === "lower" && m.seatType !== "pr").map(m => m.id));
    const out = [];
    for (const d of fc.districts) {
      const mes = d.candidates.filter(c => c.party === "player"), ths = d.candidates.filter(c => c.party === party);
      if (!mes.length || !ths.length) continue;
      const me = mes.reduce((a, b) => b.votes > a.votes ? b : a), th = ths.reduce((a, b) => b.votes > a.votes ? b : a);
      // 現職の選挙区と、選挙区に固定した候補の区は、自党が降りる区に選べない。
      // 現職とロックは分けて持つ（ロックは区選びのその場で解除できる。現職は解除できない）
      // 衆院の現職区は、自分の選挙区（当選した区）に立っているときだけ。国替え先は現職区ではない
      const meIncumbent = mes.some(c => house === "upper" ? incumbents.has(c.personId) : isLowerIncumbentIn(personById(S, c.personId), d.id));
      const thIncumbent = house === "lower" && S.districtState[d.id]?.incumbent === party;
      const lockedPersons = mes.filter(c => house === "upper" ? locksOf(personById(S, c.personId)).upperDistrict : locksOf(personById(S, c.personId)).district)
        .map(c => ({ id: c.personId, name: c.name })).filter((x, i, a) => x.id && a.findIndex(y => y.id === x.id) === i);
      const cannotDrop = meIncumbent || lockedPersons.length > 0;
      // 当選ライン（定数番目の得票）と、自党・相手を除いた最も強い候補。協力の損得の見積もりに使う
      const sorted = [...d.candidates].sort((a, b) => b.votes - a.votes), n = d.seats || 1, valid = d.valid || sum(d.candidates.map(c => c.votes)) || 1;
      const rest = sorted.filter(c => c.party !== "player" && c.party !== party), line = rest[n - 1]?.votes || 0;
      const rk = c => sorted.indexOf(c) + 1, meRank = rk(me), thRank = rk(th);
      // 議席の期待値（28.5 相手の判断）：当選ラインとの比から、当選しそうな度合いを0〜1で出す。
      // 勝ち負けの二択にすると、勝てない区をいくつ譲っても相手の得が0になり、区数の譲歩が判定に効かない
      const chance = v => line > 0 ? Math.pow(v / line, 3) / (1 + Math.pow(v / line, 3)) : (v > 0 ? .95 : 0);
      out.push({ id: d.id, me: me.name, th: th.name, meVotes: me.votes, thVotes: th.votes, meShare: me.votes / valid, thShare: th.votes / valid, meWon: !!me.won, thWon: !!th.won, cannotDrop, meIncumbent, thIncumbent, lockedPersons,
        lineVotes: line, meSeatChance: chance(me.votes), thSeatChance: chance(th.votes), thSeatChanceIfWeDrop: chance(th.votes + me.votes * .7), meSeatChanceIfTheyDrop: chance(me.votes + th.votes * .7),
        // 定数と見込みの順位。両党とも定数以内なら、一本化しなくても両方当選しそう
        seats: n, meRank, thRank, safe: meRank <= n && thRank <= n,
        // 一本化したときに勝てるか（降りた側の票の7割が移るとして、ほかの党の当選ラインを超えるか）
        thWinsIfWeDrop: th.votes + me.votes * .7 > line, meWinsIfTheyDrop: me.votes + th.votes * .7 > line });
    }
    return out;
  }
  // おすすめの組み合わせ：自党が相手より弱い区で自党が降り、自党が相手より強い区で相手が降りる（差の大きい順）
  function suggestPact(S, party, n, house = "lower") {
    const list = pactDistricts(S, party, house).filter(x => !x.safe);
    const mine = list.filter(x => x.meVotes < x.thVotes && !x.cannotDrop).sort((a, b) => (b.thVotes - b.meVotes) - (a.thVotes - a.meVotes));
    const theirs = list.filter(x => !(x.meVotes < x.thVotes && !x.cannotDrop)).sort((a, b) => Math.abs(b.meVotes - b.thVotes) - Math.abs(a.meVotes - a.thVotes));
    const k = Math.min(n, mine.length, theirs.length);
    return { weDrop: mine.slice(0, k).map(x => x.id), theyDrop: theirs.slice(0, k).map(x => x.id) };
  }
  // 28.5 現職不可侵を要求する：自党の区選出現職が自分の選挙区に立つ区では相手に降りてもらい（国替え先は含めない）、
  // 相手の区選出現職が立つ区では自党が降りる組み合わせ。両党とも当選圏の区は入れない。
  // 自党の現職区・ロック中の区は、自党が降りる側に入れない（ロックを解除してから押し直す）
  function incumbentPact(S, party, house = "lower") {
    const list = pactDistricts(S, party, house).filter(x => !x.safe);
    return {
      theyDrop: list.filter(x => x.meIncumbent).map(x => x.id),
      weDrop: list.filter(x => x.thIncumbent && !x.cannotDrop).map(x => x.id),
    };
  }
  // lists：プレイヤーが選んだ区（{weDrop, theyDrop}）。なければおすすめで決める
  function makePact(S, party, n, house = "lower", lists = null, opts = {}) {
    if (!Sim.deals.sameBloc(S, party)) return null; // 28.5 与党側と野党側のあいだでは結べない
    Sim.cache.touch(S);
    house = house === "upper" ? "upper" : "lower";
    const valid = pactDistricts(S, party, house), ids = new Set(valid.map(x => x.id)), noDrop = new Set(valid.filter(x => x.cannotDrop).map(x => x.id));
    const pick = lists && (lists.weDrop?.length || lists.theyDrop?.length) ? { weDrop: (lists.weDrop || []).filter(id => ids.has(id) && !noDrop.has(id)), theyDrop: (lists.theyDrop || []).filter(id => ids.has(id)) } : suggestPact(S, party, n, house);
    pick.theyDrop = pick.theyDrop.filter(id => !pick.weDrop.includes(id));
    const k = Math.max(pick.weDrop.length, pick.theyDrop.length);
    const until = house === "upper" ? (Sim.schedule.nextUpper(S, S.t) ?? S.t + 36) + 1 : Math.max(S.schedule.lowerElection, S.t) + 1;
    const pc = { party, house, weDrop: pick.weDrop, theyDrop: pick.theyDrop, until, madeAt: S.t };
    if (opts.incumbent) pc.incumbent = true; // 現職不可侵の合意として残す
    // 共闘：相手が降りた区で、票が移る先の党（自党以外のとき）
    if (opts.runner) pc.runner = Object.fromEntries(pick.theyDrop.filter(id => opts.runner[id] && opts.runner[id] !== "player").map(id => [id, opts.runner[id]]));
    P(S).pacts = (P(S).pacts || []).filter(x => !(x.party === party && pactHouse(x) === house)); P(S).pacts.push(pc);
    if (!opts.skipRemove) removeDropped(S, house, pc.weDrop);
    S.log.push({ type: "pact", party, house, n: k, weDrop: pc.weDrop, theyDrop: pc.theyDrop, incumbent: !!pc.incumbent });
    Sim.cache.touch(S); // 降りた区の候補を外したあとの見込みに変える
    return pc;
  }
  // 自党が降りる選挙区の候補を外す。参院の比例現職は比例名簿に戻る。衆院の比例現職は選挙区だけ外れる
  function removeDropped(S, house, weDrop) {
    if (house === "upper") {
      for (const c of P(S).candidateList) if (weDrop.includes(c.upperDistrict)) { c.upperDistrict = null; clearLocks(c, ["upperDistrict"]); }
      for (const m of P(S).legislators) if (isUpperPrIncumbent(S, m) && weDrop.includes(m.upperDistrict)) { m.upperDistrict = null; clearLocks(m, ["upperDistrict"]); }
    } else {
      for (const c of P(S).candidateList) if (weDrop.includes(c.district)) { c.district = null; clearLocks(c, ["district"]); }
      // 自分の選挙区に立つ現職は降りられない区なのでここには来ない。国替え先・比例現職は降りる
      for (const m of P(S).legislators) if (m.house === "lower" && weDrop.includes(m.district) && !isLowerIncumbentIn(m, m.district)) m.district = null;
    }
    Sim.cache.touch(S);
  }

  // 28.5 共闘（3党以上）。区ごとに、自党を含む参加党の中から立てる党を1つ決め、ほかは降りる
  // 返り値：区ごとの、自党と参加党の候補の見込み
  function jointDistricts(S, parties, house = "lower") {
    const by = {};
    for (const p of parties) for (const x of pactDistricts(S, p, house)) {
      const e = by[x.id] = by[x.id] || { id: x.id, seats: x.seats, cannotDrop: x.cannotDrop, meIncumbent: x.meIncumbent, lockedPersons: x.lockedPersons, me: { name: x.me, votes: x.meVotes, share: x.meShare, rank: x.meRank, won: x.meWon }, rows: [] };
      e.rows.push({ party: p, name: x.th, votes: x.thVotes, share: x.thShare, rank: x.thRank, won: x.thWon, incumbent: x.thIncumbent });
    }
    return Object.values(by).map(e => ({ ...e, safe: e.me.rank <= e.seats && e.rows.every(r => r.rank <= e.seats) }));
  }
  // おすすめ：得票の見込みが最も多い党を立て、ほかは降りる（自党が降りられない区は自党）。参加党の差が大きい区から n 区
  function suggestJoint(S, parties, n, house = "lower") {
    const out = {};
    const list = jointDistricts(S, parties, house).filter(e => !e.safe).map(e => {
      const all = [{ party: "player", votes: e.me.votes }, ...e.rows.map(r => ({ party: r.party, votes: r.votes }))].sort((a, b) => b.votes - a.votes);
      return { e, top: e.cannotDrop ? "player" : all[0].party, gap: all[0].votes - (all[1]?.votes || 0) };
    }).sort((a, b) => b.gap - a.gap);
    for (const x of list.slice(0, n)) out[x.e.id] = x.top;
    return out;
  }
  // 28.5 共闘での現職不可侵：自党の現職区は自党、参加党の現職区はその党が立つ組み合わせ
  function incumbentJoint(S, parties, house = "lower") {
    const out = {};
    for (const e of jointDistricts(S, parties, house).filter(x => !x.safe)) {
      if (e.meIncumbent) out[e.id] = "player";
      else if (!e.cannotDrop) { const r = e.rows.find(r => r.incumbent); if (r) out[e.id] = r.party; }
    }
    return out;
  }
  // run：区ID → 立てる党（"player" か参加党のID）。区ごとに、立てない党は降りる
  function makeJoint(S, parties, house, run, opts = {}) {
    house = house === "upper" ? "upper" : "lower";
    const pcs = [];
    for (const p of parties) {
      const weDrop = Object.keys(run).filter(id => run[id] === p), theyDrop = Object.keys(run).filter(id => run[id] !== p);
      if (!weDrop.length && !theyDrop.length) continue;
      const pc = makePact(S, p, 0, house, { weDrop, theyDrop }, { skipRemove: true, runner: run, incumbent: opts.incumbent }); if (pc) pcs.push(pc);
    }
    removeDropped(S, house, [...new Set(pcs.flatMap(pc => pc.weDrop))]);
    return pcs;
  }
  function activePacts(S, all = false, house = null) { return (P(S).pacts || []).filter(pc => (!house || pactHouse(pc) === house) && (all || (pc.until >= S.t && !pc.done))); }

  // 28.3 配置。自党の候補は定数までしか立てられない（小選挙区は1人）。
  // 現職が立っている区に別の候補を重ねて立てることはできない。先に現職を外す
  function place(S, personId, districtId) { Sim.cache.touch(S);
    const c = personById(S, personId); if (!c) return false;
    if (!canPlaceDistrict(S, c, districtId)) return false; // ロックと両立しない選挙区には立てられない
    if (activePacts(S, false, "lower").some(pc => pc.weDrop.includes(districtId))) return false;
    if (c.house === "upper") return false;
    const seats = Sim.elections.buildDistricts(S).find(d => d.id === districtId)?.seats || 1;
    const here = [...P(S).candidateList, ...P(S).legislators.filter(m => m.house === "lower")]
      .filter(x => x.id !== personId && x.district === districtId && !x.noEndorse);
    if (new Set(here.map(x => x.id)).size >= seats) return false;
    c.district = districtId; c.upperDistrict = null; c.upperPr = false; c.placedAt = S.t;
    // 重複立候補の名簿は、立てる選挙区のブロックへ移す。古いブロックに記載が残ると
    // 選挙区と比例で二重に当選したことになる
    const block = blockOfDistrict(districtId);
    if (block) { c.prBlock = block; setPr(S, block, personId, 1); }
    return true;
  }
  // 衆院の選挙区から外す。区選出の現職も外せる（外すと、そのブロックの比例名簿に
  // 単独で残る。比例名簿からも外せば、次は立たない）。比例現職も名簿に単独で残る。
  // 候補者は、配置したときに足した比例名簿の載せ方も外れる
  function unplace(S, personId) {
    Sim.cache.touch(S);
    const c = personById(S, personId); if (!c || c.house === "upper") return false;
    if (locksOf(c).district) return false; // 選挙区に固定した人は外せない
    const was = c.district;
    if (c.house === "lower") {
      const block = locksOf(c).pr || (c.seatType === "pr" && validBlock(c.prBlock) ? c.prBlock : blockOfDistrict(was) || (validBlock(c.prBlock) ? c.prBlock : homeBlock(c)));
      c.district = null;
      for (const k of Object.keys(P(S).prList)) P(S).prList[k] = P(S).prList[k].filter(e => e.id !== personId);
      // 区選出の現職は自動では名簿に入らないので、明示して単独で残す
      if (block && c.seatType !== "pr") { c.prBlock = block; P(S).prExclude = (P(S).prExclude || []).filter(x => x !== personId); (P(S).prList[block] = P(S).prList[block] || []).push({ id: personId, rank: 1 }); }
      else if (block) { c.prBlock = block; P(S).prExclude = (P(S).prExclude || []).filter(x => x !== personId); } // 比例現職は単独で名簿に残る
      return true;
    }
    c.district = null;
    for (const k of Object.keys(P(S).prList)) P(S).prList[k] = P(S).prList[k].filter(e => e.id !== personId);
    // 重複立候補を外していた印は、選挙区から外れたら消す。比例単独で載せる候補に戻す
    P(S).prExclude = (P(S).prExclude || []).filter(x => x !== personId);
    return true;
  }
  // 参院の選挙区へ立てる。候補者のほか、改選を迎える比例現職も選挙区へ移せる
  // （移すと比例名簿から外れ、選挙区を外すと比例名簿に戻る）。区選出現職は
  // 比例から自分の選挙区へ戻れる（ほかの選挙区へは移せない。選挙区が未設定なら選べる）。
  // 改選を迎えない議員と衆院議員は移せない
  function placeUpper(S, personId, districtId) {
    Sim.cache.touch(S); const c = personById(S, personId);
    if (!c) return false;
    if (isUpperDistrictSeat(c) && districtId && districtId === c.upperDistrict) return true; // 自分の選挙区への固定は、配置を変えずにできる（非改選も同じ）
    if (districtId && activePacts(S, false, "upper").some(pc => pc.weDrop.includes(districtId))) return false; // 選挙協力で降りた区には立てられない
    if (c.house && !isUpperPrIncumbent(S, c) && !isUpperDistrictIncumbent(S, c)) return false;
    if (isUpperDistrictIncumbent(S, c) && !districtId) return false; // 区選出現職は、比例へ移すか自分の選挙区に立つかのどちらか
    if (districtId ? !canPlaceUpper(S, c, districtId) : !canPlaceUpperDistrict(S, c, districtId)) return false;
    if (c.house && !c.seatType) c.seatType = isUpperDistrictIncumbent(S, c) ? "smd" : "pr";
    c.upperDistrict = districtId || null;
    if (districtId) { c.upperPr = false; if (isUpperDistrictIncumbent(S, c) && !c.upperDistrictHome) c.upperDistrictHome = districtId; }
    c.district = null; c.prBlock = null;
    for (const k of Object.keys(P(S).prList)) P(S).prList[k] = P(S).prList[k].filter(e => e.id !== personId);
    return true;
  }
  // 参院比例の名簿へ載せる・外す。比例現職はもともと名簿に載っているので、
  // 載せる操作は選挙区から名簿へ戻すことになる。名簿から外すだけの操作はできない
  // （選挙区へ移すか、名簿に残るかのどちらか）。区選出現職は比例へ移せ、
  // 外す操作で自分の選挙区へ戻る
  function setUpperPr(S, personId, on) {
    Sim.cache.touch(S); const c = personById(S, personId);
    if (!c || (c.house && !isUpperPrIncumbent(S, c) && !isUpperDistrictIncumbent(S, c))) return false;
    if (!canUpperPr(S, c, on)) return false;
    if (isUpperPrIncumbent(S, c)) {
      if (!on) return false;
      if (!c.seatType) c.seatType = "pr";
      c.upperDistrict = null; c.upperPr = false;
    } else if (isUpperDistrictIncumbent(S, c)) {
      if (!c.seatType) c.seatType = "smd";
      if (on) { if (!c.upperDistrictHome) c.upperDistrictHome = c.upperDistrict || null; c.upperDistrict = null; c.upperPr = true; }
      else { if (!c.upperPr) return false; c.upperPr = false; c.upperDistrict = c.upperDistrictHome || null; }
    } else c.upperPr = on;
    if (on) { if (!isUpperDistrictIncumbent(S, c)) c.upperDistrict = null; c.district = null; c.prBlock = null; for (const k of Object.keys(P(S).prList)) P(S).prList[k] = P(S).prList[k].filter(e => e.id !== personId); }
    return true;
  }
  function setPr(S, block, personId, rank) { const p0 = personById(S, personId); if (block && (!p0 || !canPr(S, p0, block))) return false; if (!block && locksOf(p0).pr) return false; Sim.cache.touch(S);
    const l = P(S).prList; for (const k of Object.keys(l)) l[k] = l[k].filter(e => e.id !== personId);
    if (block) { P(S).prExclude = (P(S).prExclude || []).filter(x => x !== personId); (l[block] = l[block] || []).push({ id: personId, rank: p0.district ? 1 : rank || 1 }); const p = personById(S, personId); if (p) p.prBlock = block; }
  }
  // 28.7 選挙対策委員長に任せる。乱数は使わず、当選見込みの合計が最も大きくなる組み合わせで配置する
  // 当選ライン（定数番目の相手候補の得票）との比から、当選の見込みを求める
  const winProb = ratio => 1 / (1 + Math.exp(-7 * Math.log(Math.max(.01, ratio))));
  // 候補者×配置先の点数の表から、合計が最大になる組み合わせを求める（ハンガリー法）。同点では表の前の候補者・配置先を優先する
  function assignMax(scores) {
    if (!scores.length || !scores[0].length) return [];
    if (scores.length > scores[0].length) return assignMax(scores[0].map((_, j) => scores.map(r => r[j]))).map(([j, i]) => [i, j]);
    const n = scores.length, m = scores[0].length; let max = -Infinity; for (const row of scores) for (const x of row) if (x > max) max = x; // 候補者が465人でも溢れない
    const a = [null, ...scores.map(r => [0, ...r.map(x => max - x)])];
    const u = Array(n + 1).fill(0), v = Array(m + 1).fill(0), p = Array(m + 1).fill(0), way = Array(m + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      p[0] = i; let j0 = 0;
      const minv = Array(m + 1).fill(Infinity), used = Array(m + 1).fill(false);
      do {
        used[j0] = true; const i0 = p[j0]; let delta = Infinity, j1 = -1;
        for (let j = 1; j <= m; j++) if (!used[j]) {
          const cur = a[i0][j] - u[i0] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < delta) { delta = minv[j]; j1 = j; }
        }
        for (let j = 0; j <= m; j++) { if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta; }
        j0 = j1;
      } while (p[j0] !== 0);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const out = []; for (let j = 1; j <= m; j++) if (p[j]) out.push([p[j] - 1, j - 1]);
    return out.sort((x, y) => x[0] - y[0]);
  }
  // 候補者を選挙区に立てたときの点数（当選見込み＋比例復活の見込み）と、当選見込みそのもの
  // 選対委員長の campaign が7以上なら地元・後援会・名簿の人気まで見て、4〜6なら地元と後援会を見ず、
  // 3以下なら候補者ごとの相性を見ず、強い候補者から勝ち目のある選挙区へ順に当てる
  function districtScores(S, free, districts, opp, skill, revival) {
    const me = S.parties.player, pacts = activePacts(S, false, revival ? "lower" : "upper");
    const base = districts.map(d => {
      let add = 0;
      for (const pc of pacts) if (pc.theyDrop.includes(d.id) && !pc.runner?.[d.id]) add += Sim.elections.strength(S, S.parties[pc.party], d) * Data.TUNING.PARTNER_TRANSFER * (.3 + (P(S).ties[pc.party] || 0) / 100);
      const raws = opp[d.id] || [];
      return { d, factor: Sim.elections.strength(S, me, d) * (1 + bonus(S, d.id)), add, threshold: raws.length ? raws[Math.min(d.seats, raws.length) - 1] : null };
    });
    // ブロックの名簿に既に人気のある候補がいるほど、重複立候補の人気の上乗せは小さくなる（28.4）
    const blockFamous = {};
    if (revival && skill >= 7) for (const d of districts) if (!(d.block in blockFamous)) blockFamous[d.block] = prListView(S, d.block, []).filter(e => e.popularity > Data.TUNING.PR_POP_BASE).length;
    const scores = [], expected = [];
    for (const c of free) {
      const sRow = [], eRow = [];
      for (const { d, factor, add, threshold } of base) {
        let ratio;
        if (skill <= 3) ratio = (factor + add) / (threshold ?? factor / 2);
        else {
          const q = skill >= 7 ? quality(S, c, d, revival ? "lower" : "upper") : 1 + (Sim.people.ability(c, "campaign") - 5) * .03 + (c.popularity || 0) / 500;
          ratio = (factor * q + add) / (threshold ?? factor * q / 2);
        }
        const p = winProb(ratio / (1 + (d.slot || 0) * .55)); // 同じ区の2人目以降は票が割れる
        let score = p, exp = p;
        if (revival && skill >= 4) { const rev = (1 - p) * (skill >= 7 ? .15 : .07) * Math.min(1, ratio) ** 2; score += rev; exp += rev; }
        if (revival && skill >= 7) score += Math.min(.02, Math.max(0, (c.popularity || 0) - Data.TUNING.PR_POP_BASE) * .0005) * (Data.TUNING.PR_POP_DECAY ** (blockFamous[d.block] || 0));
        if (skill <= 3) score += (Sim.people.ability(c, "campaign") + (c.popularity || 0) / 20) * .001;
        const lockedOut = revival ? !canPlaceDistrict(S, c, d.id) : !canPlaceUpperDistrict(S, c, d.id);
        sRow.push(lockedOut ? -1e6 : score); eRow.push(exp);
      }
      scores.push(sRow); expected.push(eRow);
    }
    return { scores, expected };
  }
  const byStrength = (a, b) => Sim.people.ability(b, "campaign") - Sim.people.ability(a, "campaign") || (b.popularity || 0) - (a.popularity || 0) || (a.id < b.id ? -1 : 1);
  function autoPlace(S) { Sim.cache.touch(S);
    const ec = Sim.people.officer(S, "ec"); if (!ec) return { ok: false, reason: "選挙対策委員長がいない" };
    const skill = Sim.people.ability(ec, "campaign");
    const districts = Sim.elections.buildDistricts(S), takenCount = {};
    for (const m of P(S).legislators) if (m.house === "lower" && m.district) takenCount[m.district] = (takenCount[m.district] || 0) + 1;
    for (const c of P(S).candidateList) if (c.district) takenCount[c.district] = (takenCount[c.district] || 0) + 1;
    const drop = new Set(activePacts(S, false, "lower").flatMap(pc => pc.weDrop));
    const inList = new Set(Object.values(P(S).prList).flat().map(e => e.id));
    const free = P(S).candidateList.filter(c => !c.district && !c.upperDistrict && !c.upperPr && !inList.has(c.id)).sort(byStrength);
    // 複数人区では定数まで枠がある。2人目以降は票が割れる分、点数を割り引く
    const avail = [];
    for (const d of districts) { if (drop.has(d.id)) continue; const room = d.seats - (takenCount[d.id] || 0); for (let k = 0; k < room; k++) avail.push({ ...d, slot: (takenCount[d.id] || 0) + k }); }
    let placed = 0, expected = 0;
    const assigned = new Set();
    if (free.length && avail.length) {
      const opp = Sim.elections.lowerOpponentRaws(S, districts);
      // 勝ち目のある選挙区を前に置く（同点のときに優先する）
      const generic = d => { const raws = opp[d.id] || []; return Sim.elections.strength(S, S.parties.player, d) / (raws.length ? raws[Math.min(d.seats, raws.length) - 1] : 1); };
      avail.sort((a, b) => generic(b) - generic(a) || (a.id < b.id ? -1 : 1));
      const { scores, expected: exp } = districtScores(S, free, avail, opp, skill, true);
      for (const [i, j] of assignMax(scores)) {
        const c = free[i], d = avail[j];
        if (!canPlaceDistrict(S, c, d.id)) continue; // ロックと両立しない配置はしない
        c.district = d.id; c.placedAt = S.t; placed++; expected += exp[i][j]; assigned.add(c.id);
        setPr(S, d.block, c.id, 1); // 重複立候補（比例名簿の1位）
      }
    }
    // 選挙区に立てられなかった候補者は、名簿の足りないブロックに比例単独で載せる
    const leftover = free.filter(c => !assigned.has(c.id)).sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    if (leftover.length) {
      const fc = Sim.elections.forecastLower(S).res;
      // 名簿が足りないと予想議席は名簿の人数で頭打ちになるため、得票の割合から議席を見積もる
      const needs = fc.blocks.map(b => { const tv = sum(Object.values(b.parties).map(x => x.votes)) || 1, est = Math.round(b.seats * (b.parties.player?.votes || 0) / tv); return { block: b.id, need: Math.max(0, est + 2 - prListView(S, b.id, fc.districts).length), seats: b.seats }; }).filter(x => x.need > 0).sort((a, b) => b.need - a.need || b.seats - a.seats);
      for (const { block, need } of needs) for (let k = 0; k < need && leftover.length; k++) {
        const ci = leftover.findIndex(c => canPr(S, c, block)); if (ci < 0) break;
        const c = leftover.splice(ci, 1)[0];
        setPr(S, block, c.id, prListView(S, block, fc.districts).length + 1);
        placed++; expected += .5;
      }
    }
    return { ok: true, placed, expected: Math.round(expected * 10) / 10 };
  }
  function autoPlaceUpper(S) { Sim.cache.touch(S);
    const ec = Sim.people.officer(S, "ec"); if (!ec) return { ok: false, reason: "選挙対策委員長がいない" };
    const skill = Sim.people.ability(ec, "campaign");
    const free = P(S).candidateList.filter(c => !c.district && !c.upperDistrict && !c.upperPr).sort(byStrength);
    const districts = Sim.elections.upperDistricts(S);
    const placedNow = upperPlacement(S);
    const drop = new Set(activePacts(S, false, "upper").flatMap(pc => pc.weDrop));
    // 参院の自動配置は同じ区に2人目を立てない（28.8。複数を立てるのは手で選ぶ）
    const avail = districts.filter(d => !drop.has(d.id) && !(placedNow[d.id] || []).length);
    if (!free.length) return { ok: true, placed: 0, expected: 0 };
    // 比例の枠と選挙区を合わせて、合計の当選見込みが最大になる組み合わせで決める。
    // 人気のある候補者は比例で得票を稼ぐ（28.4）ため、比例の枠の点数は人気で上がる
    // 名簿が足りないと予想議席は名簿の人数で頭打ちになるため、支持率の割合から比例議席を見積もる
    const pids = Sim.state.alive(S).filter(id => !S.parties[id].independent);
    const voteOf = id => Math.max(.01, S.parties[id].voteForecast ?? S.parties[id].support) * (id === "player" ? 1 + upperPrBonus(S) : 1);
    const expectedPr = Sim.elections.allocate(pids.map(voteOf), S.upperSystem.prSeats || 0, S.upperSystem.allocation)[Math.max(0, pids.indexOf("player"))] || 0; // 19.2 いまの配分方式で見積もる
    const existingPr = upperPrList(S).length;
    const prSlots = Math.max(0, Math.min(free.length, Math.max(2, expectedPr + 2 - existingPr)));
    const opp = Sim.elections.upperOpponentRaws(S, districts);
    const generic = d => { const raws = opp[d.id] || []; return Sim.elections.strength(S, S.parties.player, d) / (raws.length ? raws[Math.min(d.seats, raws.length) - 1] : 1); };
    avail.sort((a, b) => generic(b) - generic(a) || (a.id < b.id ? -1 : 1));
    const { scores, expected: exp } = districtScores(S, free, avail, opp, skill, false);
    const prBase = j => existingPr + j < expectedPr ? .88 : existingPr + j < expectedPr + 2 ? .35 : .15;
    free.forEach((c, i) => {
      for (let j = 0; j < prSlots; j++) {
        scores[i].push((canUpperPr(S, c, true) ? 0 : -1e6) + prBase(j) + (c.popularity || 0) / 1000 + Math.min(.02, Math.max(0, (c.popularity || 0) - Data.TUNING.PR_POP_BASE) * .0005));
        exp[i].push(prBase(j));
      }
    });
    let placed = 0, expected = 0;
    for (const [i, j] of assignMax(scores)) {
      const c = free[i];
      if (j < avail.length) { if (!canPlaceUpperDistrict(S, c, avail[j].id)) continue; c.upperDistrict = avail[j].id; }
      else { if (!canUpperPr(S, c, true)) continue; c.upperPr = true; }
      c.prBlock = null;
      for (const k of Object.keys(P(S).prList)) P(S).prList[k] = P(S).prList[k].filter(e => e.id !== c.id);
      placed++; expected += exp[i][j];
    }
    return { ok: true, placed, expected: Math.round(expected * 10) / 10 };
  }
  // 28.9 選挙前の点検。月を締める前に画面で見せる。状態は変えない
  // 返り値：{ kind, seats, cost, items: [{ level: "ok"|"warn"|"bad", text, fix }] }
  function readiness(S, kind) {
    const items = [], add = (level, text, fix = null) => items.push({ level, text, fix });
    const free = P(S).candidateList.filter(c => !c.district && !c.upperDistrict && !c.upperPr);
    let seats = 0;
    if (kind === "bye") {
      const fc = Sim.elections.forecastBye(S);
      seats = fc.seats;
      const withCand = fc.plans.filter(pl => pl.candidate).length;
      add(withCand ? "ok" : "bad", withCand ? `${fc.plans.length}区のうち${withCand}区に自党候補を立てている（予想 ${seats}議席）` : "補欠選挙の区に自党候補を立てていない", withCand ? null : "campaign");
      if (withCand < fc.plans.length) add("warn", `自党候補のいない補欠選挙の区が${fc.plans.length - withCand}区ある`, "campaign");
    } else if (kind === "lower") {
      const fc = Sim.elections.forecastLower(S), res = fc.res;
      seats = res.parties.player.smd + res.parties.player.pr;
      const placed = sum(Object.values(lowerPlacement(S, res.districts)).map(x => x.length));
      const inList = new Set(Object.values(P(S).prList).flat().map(e => e.id));
      const idle = free.filter(c => !inList.has(c.id));
      add(placed ? "ok" : "bad", placed ? `選挙区に${placed}人を立てている（予想 選挙区${res.parties.player.smd}議席）` : "選挙区に1人も立てていない", placed ? null : "autoPlace");
      if (idle.length) add("warn", `選挙区にも比例名簿にも載せていない候補者が${idle.length}人いる`, "autoPlace");
      let spare = idle.length;
      for (const b of res.blocks) {
        const n = (b.parties.player?.seats || 0) + (b.listShort || 0); if (!n) continue; // 名簿が足りれば取れた分も含める
        const have = prListView(S, b.id, res.districts).filter(e => !e.wonDistrict).length;
        if (have >= n) continue;
        const lack = n - have, take = Math.min(lack, spare); spare -= take;
        if (take === lack) add("warn", `比例${b.name}：予想${n}議席に名簿が${have}人。配置していない候補者を載せれば埋まる。載せない分は他党に回る`, "campaign");
        else add("bad", `比例${b.name}：予想${n}議席に名簿が${have}人。足りない${lack - take}議席は他党に回る見込み`, "campaign");
      }
    } else {
      const fc = Sim.elections.forecastUpper(S), prSeats = (fc.res.blocks[0]?.parties.player?.seats || 0) + (fc.res.blocks[0]?.listShort || 0); // 名簿が足りれば取れた分も含める
      seats = fc.seats;
      const ds = Object.keys(upperPlacement(S)).length;
      const prN = upperPrWinners(S, 99).length;
      add(ds ? "ok" : "warn", ds ? `選挙区に${ds}か所で候補を立てている` : "参院の選挙区に1人も立てていない", ds ? null : "campaign");
      if (prN >= prSeats) add("ok", `比例名簿は${prN}人（予想${prSeats}議席）`);
      else add("bad", `比例名簿が${prN}人で、予想${prSeats}議席に足りない。足りない${prSeats - prN}議席は他党に回る見込み`, "upAuto");
    }
    const ec = electionCost(S, kind), cost = ec.cost, funds = P(S).funds;
    const yen = n => Sim.util.money(n) + "円"; // 23章 1億円以上は億で出す
    const breakdown = kind === "bye" ? `補欠選挙の自党候補${ec.smd}人の供託金と公認料に、区数で割った広報費${yen(ec.ad)}を足した額` : kind === "lower" ? `選挙区${ec.smd}人・比例単独${ec.pr}人・重複${ec.dual}人の供託金と公認料に広報費を足した額` : `選挙区${ec.smd}人・比例${ec.pr}人の供託金と公認料に広報費を足した額`;
    add(funds >= cost ? "ok" : "bad", funds >= cost ? `選挙費用の見込みは${yen(cost)}（${breakdown}）。資金${yen(funds)}で足りる` : `選挙費用の見込みは${yen(cost)}（${breakdown}）。資金${yen(Math.max(0, funds))}では足りず、足りない分は借入になる`);
    if (S.ap > 0) add("warn", `行動枠が${S.ap}つ残っている。選挙戦の行動（党首の全国遊説など）に使える`, "desk");
    return { kind, seats, cost, items };
  }
  // 28.6 選挙戦の行動の効果。選挙対策委員長の能力は党首遊説・応援演説だけに掛かる。
  // 資金の重点配分（capPct 指定）は、その分だけの累計が上限を超えない範囲で足す。
  // 党首遊説で先に上がっていても、資金配分で上乗せが下がることはない
  function boost(S, ids, pct, capPct = 99, opts = {}) {
    const b = P(S).campaignBoost = P(S).campaignBoost || {};
    const ec = Sim.people.officer(S, "ec");
    const k = opts.officer === false ? 1 : ec ? 1 + (Sim.people.ability(ec, "campaign") - 5) * .05 : 1;
    for (const id of [...new Set(ids)]) {
      if (capPct < 99) {
        const used = (b._funds = b._funds || {});
        const add = Math.max(0, Math.min(pct, capPct - (used[id] || 0)));
        used[id] = (used[id] || 0) + add;
        b[id] = (b[id] || 0) + add;
      } else b[id] = (b[id] || 0) + pct * k; // 同じ区を重ねて選んでも上乗せは1回分
    }
  }
  Sim.campaign = { pactDistricts, suggestPact, incumbentPact, jointDistricts, suggestJoint, incumbentJoint, makeJoint, blockOfDistrict, isUpperPrIncumbent, isUpperDistrictIncumbent, locksOf, canPlaceDistrict, canPlaceUpperDistrict, canPlaceUpper, upperDistrictHome, lowerDistrictHome, isLowerIncumbentIn, canPr, canUpperPr, setLock, readiness, electionCost, adBudget, adEffect, setAdBudget, byeDistrictCount, byeOnlyTurn, byeCampaign, byeAdCost, byeAdEffect, prListView, isAutoPr, removePr, addPr, unplace, initCandidates, addCandidate, quality, bonus, prBonus, prParamBonus, prPopularityBonus, lowerPrBonus, upperPrBonus, upperPrList, lowerPlacement, upperPlacement, prWinners, upperPrWinners, payDeposits, afterLower, afterUpper, makePact, activePacts, place, placeUpper, setUpperPr, setPr, autoPlace, autoPlaceUpper, assignMax, boost, personById, cap, isUpperPrSeat, isUpperDistrictSeat };
})();
