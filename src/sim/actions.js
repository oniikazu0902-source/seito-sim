"use strict";
// 仕様 6章 行動（費用は 29.5）
(() => {
  const { clamp, ym } = Sim.util;
  const R = (S, a, b) => Sim.rng.range(S, a, b);
  const P = S => S.player, me = S => S.parties.player;
  const hasSeats = S => Sim.state.mpCount(me(S)) > 0;
  const isPM = S => S.government.pm === "player";
  const juniorPartner = S => S.government.coalition.includes("player") && !isPM(S);
  const campaignMonth = S => S.schedule.campaignFor || null;
  const nearNational = S => { const n = Sim.schedule.nextElection(S); return n && (n.kind === "lower" || n.kind === "upper") && n.t - S.t <= 3; };

  // 4.8 看板政策を発表したときの反応の見込み。画面で選ぶ前に出す（支持率は逓減とくり返しの倍率を掛ける前）
  function policyPreview(S, lever, dir, target) {
    const d = Data.levers[lever];
    const tgt = target ?? Sim.votes.snap(lever, Sim.votes.idealPlain(me(S).manifesto || me(S).axes, lever));
    const segDelta = S.segments.map(seg => {
      const ideal = Sim.votes.idealPlain(seg.v, lever), range = (d.max - d.min) || 1;
      const gap = Math.abs(tgt - ideal) / range;
      return clamp(.58 * Sim.votes.directionEval(seg.v, lever, dir) - .20 * Math.min(1, gap) + .14 * Math.max(0, 1 - gap * 2), -.5, .45);
    });
    let wsum = 0, vsum = 0;
    S.segments.forEach((seg, i) => { wsum += seg.w * seg.turnout; vsum += seg.w * seg.turnout * segDelta[i]; });
    const segAvg = wsum ? vsum / wsum : 0;
    const manifestoIdeal = Sim.votes.idealPlain(me(S).manifesto || me(S).axes, lever);
    return { segAvg, support: segAvg, segDelta, target: tgt,
      againstManifesto: Math.sign(tgt - S.levers[lever].value) !== 0 && Math.sign(manifestoIdeal - S.levers[lever].value) !== 0 && Math.sign(tgt - S.levers[lever].value) !== Math.sign(manifestoIdeal - S.levers[lever].value),
      bases: Sim.supporters.held(S).map(b => ({ id: b.id, name: Sim.supporters.defOf(b.id).name, delta: 4 * Sim.votes.directionEval(Sim.supporters.defOf(b.id).v, lever, dir) - 6 * Math.abs(tgt - Sim.votes.idealPlain(Sim.supporters.defOf(b.id).v, lever)) / ((d.max - d.min) || 1) })) };
  }
  // 公約修正の反応の見込み（年代・基盤・固定層・信頼・ぶれ）
  function manifestoPreview(S, next) {
    const old = me(S).manifesto || P(S).manifesto, awareK = clamp(Sim.supportModel.playerAwareness(S) / 60, .15, 1);
    const soon = S.schedule.wind || (S.schedule.lowerElection - S.t <= 3) ? 1.35 : 1;
    const segs = S.segments.map((seg, i) => {
      const closer = Sim.supportModel.wDist(old, seg.v) - Sim.supportModel.wDist(next, seg.v);
      return { name: seg.name, closer, recent: clamp(.55 * closer / 50 * awareK * soon, -.4, .4),
        fixedLeave: clamp(.5 * Math.max(0, -closer) / 50 * soon, 0, .5) };
    });
    const bases = Sim.supporters.held(S).map(b => { const d = Sim.supporters.defOf(b.id);
      const closer = Sim.supportModel.wDist(old, d.v) - Sim.supportModel.wDist(next, d.v);
      return { id: b.id, name: d.name, delta: clamp(closer * .35, -12, 12) }; });
    const moved = Sim.util.vecDist(old, next) / Math.sqrt(5);
    return { segs, bases, moved, trustLoss: Math.min(8, moved * .4 * awareK * soon),
      drift: Sim.util.vecDist(me(S).axes, next) / Math.sqrt(5) };
  }

  // 国政報告会の効き。議席が多いほど開ける会場と集まる人が増えるが、平方根で細らせる
  // （議席4で0.5、16で1、64以上で1.6）。地盤は議員の地元の県に分けて入る
  const reportScale = S => clamp(Math.sqrt(Math.max(1, Sim.state.mpCount(me(S)))) / 4, .35, 1.6);
  const reportPrefs = S => [...new Set(P(S).legislators.map(m => {
    const d = Data.districts.find(x => x.id === (m.district || m.upperDistrict));
    return m.home || d?.pref || (d?.prefs || [])[0];
  }).filter(Boolean))];
  // 画面で選ぶ前に出す見込み（逓減とくり返しの倍率を掛ける前）
  // execute は実行前に履歴へ今月を入れるため、地盤と年代への上乗せは今月を除いて数える
  const repeatBefore = (S, id) => { const hist = P(S).actionHistory[id] || [];
    const n = hist.slice(0, -1).filter(t => S.t - t < 3).length; // 末尾は今の実行分
    return n === 0 ? 1 : n === 1 ? Data.TUNING.REPEAT_2ND : Data.TUNING.REPEAT_3RD; };
  function meetingPreview(S) {
    const k = reportScale(S), prefs = reportPrefs(S);
    return { seats: Sim.state.mpCount(me(S)), scale: k, prefs,
      ground: prefs.length ? clamp(6 * k / Math.sqrt(prefs.length), .8, 4) : 0,
      support: [.02 * k, .07 * k], trust: [1.5 * (.7 + .3 * k), 3 * (.7 + .3 * k)],
      members: [Math.round(120 * k), Math.round(320 * k)] };
  }

  // 28.6 選挙戦の行動の対象区：今回の選挙で自党候補がいる区だけ（補欠選挙の区を含む）。同じ区は1回だけ
  const campaignDistrictIds = (S, ids, max) => {
    const ok = new Set(Sim.electionTurn.pollDistricts(S, true).map(d => d.id));
    return [...new Set((ids || []).filter(id => ok.has(id)))].slice(0, max);
  };
  // 6章の行動。cost は万円。ap は行動枠。cat は画面の分類。run は結果の文字列を返さず、S.log に記録する
  const LIST = [
    // 組織
    { id: "branch", cat: "org", name: "地域支部を作る", desc: "都道府県を選んで支部を作る。その県の支持者の活動が増え、地盤が育つ（1県に3つまで）。毎月の維持費がかかる。", cost: () => 1000, style: 10, screen: "branchPref",
      avail: S => Sim.stronghold.totalBranches(S) >= 47 * Sim.stronghold.PREF_CAP_BRANCH ? "支部はすべての都道府県に上限まである" : null,
      run: (S, a) => { const r = Sim.stronghold.addBranch(S, a.pref); if (!r.ok) { S.log.push({ type: "fail", reason: r.reason }); return; } P(S).attention += 3; Sim.supportModel.shock(S, "player", R(S, .03, .09)); P(S).members += Math.round(R(S, 200, 500)); } },
    // 22.7 重点地域：都道府県・比例ブロック・地域の種類・衆院の選挙区を選んで、毎月の活動費で地盤を育てる
    { id: "focus", cat: "org", name: "重点地域を決める", desc: "都道府県・比例ブロック・地域の種類・選挙区から重点を選ぶ。毎月の活動費で、その地域の地盤が育つ。", cost: () => 0, ap: 0, screen: "focus",
      run: (S, a) => { const r = Sim.stronghold.setFocus(S, a.list); if (!r.ok) S.log.push({ type: "fail", reason: r.reason }); } },
    // 28.2 後援会：候補者の個人票を、費用をかけて作る
    { id: "koenkai", cat: "org", name: "後援会を作る", desc: "衆院・参院の選挙区に立てた候補者の後援会を作る。その区の得票が上がる（同じ県のほかの区には半分）。", cost: () => Data.TUNING.KOENKAI_COST, style: 20, screen: "koenkai",
      avail: S => ![...P(S).candidateList, ...P(S).legislators].some(c => c.district) ? "衆院の選挙区に立てた候補者がいない" : null,
      run: (S, a) => { const r = Sim.stronghold.buildKoenkai(S, a.id); if (!r.ok) S.log.push({ type: "fail", reason: r.reason }); } },
    // 4.8 基盤の行動。持っている基盤の行動だけが出る（show）。労組回りは労組の基盤を持つ党だけ
    ...Data.bases.map(d => ({ id: `base:${d.id}`, cat: "org", name: d.action, desc: `${d.name}との関係を深める。路線が近いほど伸びやすく、遠い相手へ近づくと他の基盤や年代の評価が下がることがある。`, cost: () => 100, style: d.style,
      show: S => Sim.supporters.has(S, d.id),
      avail: S => Sim.supporters.has(S, d.id) ? null : `${d.name}の基盤を持っていない`,
      run: S => { Sim.supporters.gain(S, d.id, 7); Sim.supportModel.shock(S, "player", R(S, .02, .06)); P(S).members += Math.round(R(S, 60, 180) * d.mob); } })),
    { id: "newBase", cat: "org", name: "新しい基盤へ近づく", desc: "まだ関係のない相手を選び、基盤を作る。基盤は2つまで。路線から遠い相手は伸びにくく、他の基盤や年代の評価が下がることがある。", cost: () => 100, needs: "base",
      show: S => Sim.supporters.held(S).length < Sim.supporters.MAX,
      avail: S => Sim.supporters.held(S).length >= Sim.supporters.MAX ? "基盤は2つまで" : null,
      run: (S, a) => { if (!Sim.supporters.approach(S, a.base)) S.log.push({ type: "fail", reason: "基盤を選んでいない" }); } },
    { id: "candidates", cat: "org", name: "候補者を増やす", desc: "新人か官僚出身の候補者を2人増やす。擁立しているあいだ、1人月30万円かかる。", cost: S => Math.round((600 + P(S).candidateList.length * Sim.state.rules(S).candidateCostPer) * (S.schedule.wind ? .5 : 1)), style: 30,
      avail: S => P(S).candidateList.length + 2 > Sim.campaign.cap(S) ? `候補者の上限は支部と知事で決まる（${Sim.campaign.cap(S)}人）` : null,
      run: S => { for (let i = 0; i < 2; i++) Sim.campaign.addCandidate(S, { origin: Sim.rng.chance(S, .6) ? "new" : "bureaucrat" }); } },
    { id: "recruit", cat: "org", name: "候補者をネット公募", desc: "2〜4人の候補者が増える。人気の幅が大きい。", cost: () => 500, style: 80,
      avail: S => P(S).candidateList.length + 2 > Sim.campaign.cap(S) ? `候補者の上限は支部と知事で決まる（${Sim.campaign.cap(S)}人）` : null,
      run: S => { const n = Sim.rng.int(S, 2, 4); for (let i = 0; i < n; i++) Sim.campaign.addCandidate(S, { origin: "new", popularity: Math.round(R(S, 0, 80)) }); P(S).attention += 6; P(S).members += Math.round(R(S, 150, 420)); P(S).trust += 3; } },
    { id: "localToNational", cat: "org", name: "地方議員を国政に送る", desc: "都道府県を選んで、その県の自党の県議1人を候補者にする。地元はその県になる。県議が1人減る。", cost: () => 100, screen: "localPref",
      avail: S => me(S).local.prefAssembly < 1 ? "自党の県議がいない" : P(S).candidateList.length >= Sim.campaign.cap(S) ? "候補者の上限" : null,
      run: (S, a) => { if (!a.pref) { S.log.push({ type: "fail", reason: "引き上げる県を選んでいない" }); return; }
        if (!Sim.local.takePrefAssembly(me(S), a.pref)) { S.log.push({ type: "fail", reason: `${a.pref}に自党の県議がいない` }); return; }
        const c = Sim.campaign.addCandidate(S, { origin: "local", avg: 6, home: a.pref }); if (c) c.popularity = Math.max(c.popularity, 35); } },
    { id: "celebrity", cat: "org", name: "著名人を擁立する", desc: "人気の高い候補者を1人立てる。政策の能力は低め。12か月に1回。", cost: () => 1000,
      avail: S => P(S).lastCelebrityAt !== null && S.t - P(S).lastCelebrityAt < 12 ? "12か月に1回まで" : P(S).candidateList.length >= Sim.campaign.cap(S) ? "候補者の上限" : null,
      run: S => { const c = Sim.campaign.addCandidate(S, { origin: "celebrity" }); if (c) { c.popularity = Math.round(R(S, 60, 90)); c.policy = Math.min(c.policy, 4); } P(S).lastCelebrityAt = S.t; } },
    { id: "training", cat: "org", name: "候補者の研修", desc: "全候補者の選挙の能力が+1。12か月に1回。", cost: () => 3000,
      avail: S => P(S).lastTrainingAt !== null && S.t - P(S).lastTrainingAt < 12 ? "12か月に1回まで" : !P(S).candidateList.length ? "候補者がいない" : null,
      run: S => { for (const c of P(S).candidateList) c.campaign = Math.min(10, c.campaign + 1); P(S).lastTrainingAt = S.t; } },
    { id: "partyInternal", cat: "org", name: "党内基盤を固める", desc: "議員と地方組織を回り、党首の求心力を高める。結束も上がる。", cost: () => 300, style: 20, avail: S => !P(S).legislators.length ? "議員がいない" : null, run: S => { P(S).gravity = clamp((P(S).gravity ?? 55) + R(S, 4, 8), 0, 100); P(S).cohesion = clamp(P(S).cohesion + 3, 0, 100); S.log.push({ type: "gravity" }); } },
    { id: "officers", cat: "org", name: "党役員人事", desc: "幹事長などの党役員を決める（人事画面）。", cost: () => 0, ap: 0, screen: "personnel",
      avail: S => !P(S).legislators.length ? "議員がいない" : null, run: (S, a) => { Sim.people.setOfficers(S, a.plan || {}); } },
    { id: "mobilize", cat: "org", name: "後援会の動員", desc: "次の国政選挙の選挙区の得票を上乗せする（地方議員が多いほど効く）。選挙ごとに1回。", cost: () => 500, style: 10,
      avail: S => !nearNational(S) ? "国政選挙の3か月前から" : P(S).mobilizedFor ? "この選挙ではもう動員した" : (me(S).local.prefAssembly + me(S).local.muniAssembly) < 1 ? "地方議員がいない" : null,
      run: S => { P(S).mobilizedFor = "next"; P(S).attention += 3; } },
    { id: "localPlan", cat: "org", name: "地方選挙に擁立する", desc: "統一地方選の県議・市町村議の擁立数と、候補者を集中させる重点地域（最大3県）を決める。1人あたり県議100万円、市町村議30万円。", cost: () => 0, screen: "local", style: 10,
      avail: S => { const n = Sim.schedule.nextUnified(S); return n - S.t > 2 ? `統一地方選（${Sim.util.dateText(n)}）の2か月前から` : null; },
      run: (S, a) => { if (!Number.isFinite(+a.pref) || !Number.isFinite(+a.muni)) { S.log.push({ type: "fail", reason: "擁立数を決めていない" }); return; } const r = Sim.local.planLocal(S, +a.pref, +a.muni, a.focus); if (!r.ok) S.log.push({ type: "fail", reason: r.reason }); } },
    { id: "governor", cat: "org", name: "知事選に擁立・推薦する", desc: "知事選の2か月前から。独自候補3,000万円、相乗り500万円。", cost: (S, a) => a?.mode === "ride" ? 500 : 3000, screen: "local", style: 10,
      avail: S => { const soon = []; for (let t = S.t; t <= S.t + 2; t++) soon.push(...Sim.local.governorsAt(S, t)); return soon.length ? null : "2か月以内に知事選がない"; },
      run: (S, a) => { const r = Sim.local.planGovernor(S, a.pref, a.mode, a.with); if (!r.ok) S.log.push({ type: "fail", reason: r.reason }); } },
    { id: "membership", cat: "org", name: "組織の形を変える", desc: "党員制（党費を集める）と、党員を作らないサポーター制を切り替える。12か月に1回。", cost: () => 0,
      avail: S => P(S).membershipAt !== null && S.t - P(S).membershipAt < 12 ? "12か月に1回まで" : null,
      run: S => { if (Sim.state.isOpen(S)) { P(S).membership = "dues"; P(S).members = Math.round(P(S).members * .4); } else P(S).membership = "open"; P(S).membershipAt = S.t; S.log.push({ type: "membership", open: Sim.state.isOpen(S) }); } },
    // 発信
    { id: "speech", cat: "voice", name: "街頭演説", desc: "注目を上げ、知られるようにする。", cost: () => 100, style: 30,
      run: S => { P(S).attention += 8; Sim.supportModel.shock(S, "player", R(S, .06, .20)); P(S).members += Math.round(R(S, 80, 260)); } },
    { id: "sns", cat: "voice", name: "SNSで直接訴える", desc: "動画とライブ配信で支持を広げる。", cost: () => 300, style: 100,
      run: S => { P(S).attention += 12; Sim.supporters.gainHeld(S, "youthNet", 5); Sim.supportModel.shock(S, "player", R(S, .10, .34)); P(S).trust += R(S, -2, 2); } },
    { id: "tour", cat: "voice", name: "全国行脚", desc: "地方を回り、集会と対話で地域の信頼を作る。支部も1つ増える。", cost: () => 2000, style: 60,
      run: S => { const pf = Sim.stronghold.suggestPref(S); if (pf) Sim.stronghold.addBranch(S, pf); Sim.supporters.gainHeld(S, "elderLocal", 4); Sim.supporters.gainHeld(S, "localOrg", 4); Sim.supportModel.shock(S, "player", R(S, .10, .24)); P(S).members += Math.round(R(S, 200, 520)); } },
    { id: "rally", cat: "voice", name: "大規模集会", desc: "支持者を動員し、勢いを見せる。", cost: () => 3000, style: 85,
      run: S => { P(S).attention += 15; Sim.supporters.gainHeld(S, "youthNet", 7); Sim.supportModel.shock(S, "player", R(S, .14, .38)); P(S).trust += R(S, -3, 1); } },
    // 議員が地元で国会の活動を報告する。注目より地盤・信頼・党員に効き、議席があるほど効く
    { id: "reportMeeting", cat: "voice", name: "国政報告会", desc: "議員が地元で国会の活動を報告する。議員の地元の県の地盤が育ち、信頼と党員が増える。議席が多いほど効く。", cost: () => 300, style: 15,
      avail: S => !P(S).legislators.length ? "議員がいない" : null,
      run: S => { const pv = meetingPreview(S), rf = repeatBefore(S, "reportMeeting");
        const p = Sim.stronghold.ensure(S);
        for (const pref of pv.prefs) p.prefBase[pref] = clamp((p.prefBase[pref] || 0) + pv.ground * rf, 0, 100);
        Sim.cache.touch(S);
        P(S).attention += 2; P(S).trust += R(S, pv.trust[0], pv.trust[1]);
        Sim.supportModel.shock(S, "player", R(S, pv.support[0], pv.support[1]));
        P(S).members += Math.round(R(S, pv.members[0], pv.members[1])); } },
    // 少人数で話を聞く。費用は安く、信頼と基盤・年代への届き方に効く。支持率の伸びは小さい
    { id: "zadankai", cat: "voice", name: "座談会", desc: "少人数で集まって話を聞く。信頼が上がり、持つ基盤との関係と年代への届き方が少し良くなる。", cost: () => 50, style: 20,
      run: S => { const rf = repeatBefore(S, "zadankai");
        P(S).attention += 1; P(S).trust += R(S, 2, 4);
        for (const b of Sim.supporters.held(S)) Sim.supporters.gain(S, b.id, 3);
        Sim.supportModel.addRecent(S, "player", S.segments.map(() => .016 * rf));
        Sim.supportModel.shock(S, "player", R(S, .01, .04)); P(S).members += Math.round(R(S, 30, 90)); } },
    { id: "reviseManifesto", cat: "voice", name: "公約を修正する", desc: "党大会で公約の5軸を自分で調整する。画面には今の党の位置と自党に近い年代の位置が出る。大きく変えるほど信頼が下がる。12か月に1回。", cost: () => 500, screen: "manifesto",
      avail: S => P(S).manifestoAt != null && S.t - P(S).manifestoAt < 12 ? "12か月に1回まで" : null,
      run: (S, a) => { if (!Array.isArray(a.axes) || a.axes.length !== 5) { S.log.push({ type: "fail", reason: "公約の位置を決めていない" }); return; }
        const next = a.axes.map(x => clamp(+x || 0, 0, 100));
        const moved = Sim.util.vecDist(P(S).manifesto, next) / Math.sqrt(5);
        if (moved < 1) { S.log.push({ type: "fail", reason: "公約をほとんど変えていない" }); return; }
        const pv = manifestoPreview(S, next), trustLoss = pv.trustLoss;
        const M = Sim.supportModel.ensure(S);
        pv.segs.forEach((x, i) => { const leave = (M.fixed[i].player || 0) * x.fixedLeave;
          M.fixed[i].player -= leave; M.floating[i].none = (M.floating[i].none || 0) + leave / (S.segments[i].w * Sim.supportModel.SEG_FLOAT[i] * 100 || 1); });
        Sim.supportModel.addRecent(S, "player", pv.segs.map(x => x.recent));
        for (const b of pv.bases) { const held = Sim.supporters.held(S).find(x => x.id === b.id); if (held) held.value = clamp(held.value + b.delta, 0, 100); }
        me(S).manifestoHistory = [...(me(S).manifestoHistory || []), { t: S.t, from: [...P(S).manifesto], to: [...next], moved }];
        me(S).anchorAxes = me(S).anchorAxes.map((x, i) => x + (next[i] - x) * .35);
        me(S).manifesto = next; P(S).manifesto = next; me(S).manifestoAt = S.t;
        me(S).manifestoBoost = clamp(moved / 15, .1, 1); // 重みが戻る分は変えた幅による
        P(S).trust = clamp(P(S).trust - trustLoss, 0, 100); P(S).manifestoAt = S.t;
        Sim.supportModel.review(S, .25);
        Sim.cabinet.markCause(S, "公約の修正");
        S.log.push({ type: "manifestoRevised", drift: Sim.review.drift(S), trustLoss }); } },
    { id: "policy", cat: "voice", name: "看板政策を発表", desc: "政策と向きを選んで打ち出す。年代と基盤の反応は、選んだ政策との距離で決まる。", cost: () => 300, needs: "leverDir",
      run: (S, a) => { const lever = a.lever || me(S).flagship[0]?.lever; if (!lever || !Data.levers[lever]) return; const dir = a.dir === -1 ? -1 : 1;
        // 年代と基盤の反応：年代と基盤の位置ベクトルが、上げる向きと下げる向きのどちらに近いかで動く（4.8）
        const pv = policyPreview(S, lever, dir, a.target);
        const flog = P(S).flagshipLog = P(S).flagshipLog || {};
        const repeat = flog[lever] != null && S.t - flog[lever] < 6; // 同じ看板政策の再発表は6か月空ける（間隔内は反応を得られない）
        flog[lever] = S.t;
        // 下ろす看板：目標に届いていない分だけ、その水準を好む年代・基盤の評価が下がる
        const dropped = me(S).flagship.filter(f => f.lever !== lever).slice(1);
        for (const f of dropped) { const dd = Data.levers[f.lever], miss = clamp(Math.abs(S.levers[f.lever].value - f.target) / ((dd.max - dd.min) || 1), 0, 1);
          Sim.supportModel.addRecent(S, "player", S.segments.map(seg => -.12 * miss * Math.max(0, Sim.votes.directionEval(seg.v, f.lever, f.dir)))); }
        if (!repeat) {
          Sim.supportModel.addRecent(S, "player", pv.segDelta);
          for (const b of pv.bases) { const held = Sim.supporters.held(S).find(x => x.id === b.id); if (held) held.value = clamp(held.value + b.delta, 0, 100); }
          Sim.supportModel.shock(S, "player", pv.support * .4, { segDeltas: S.segments.map(() => 0) });
          S.levers[lever].salience = clamp(S.levers[lever].salience + .1, 0, 1);
        }
        if (pv.againstManifesto) P(S).trust = clamp(P(S).trust - 3, 0, 100);
        const target = pv.target;
        me(S).flagship = [{ lever, dir, target }, ...me(S).flagship.filter(f => f.lever !== lever)].slice(0, 2);
        Sim.cabinet.markCause(S, "看板政策の発表"); // 13.2 信を問う大義になる
        S.log.push({ type: "flagshipAnnounced", lever, dir, support: pv.support, bases: pv.bases }); } },
    { id: "appeal", cat: "voice", name: "政策を訴える", desc: "選んだ政策の水準の注目度を+0.15する。議席がなくても行える。", cost: () => 300, needs: "lever",
      run: (S, a) => { const l = a.lever || me(S).flagship[0]?.lever; if (l) S.levers[l].salience = clamp(S.levers[l].salience + .15, 0, 1); P(S).attention += 6; Sim.supportModel.shock(S, "player", R(S, .02, .08)); } },
    { id: "ad", cat: "voice", name: "テレビCM・ネット広告", desc: "注目を上げる。6か月以内にくり返すと効果が下がる。", cost: (S, a) => a?.size || 5000, needs: "adSize",
      run: (S, a) => { const k = Math.sqrt((a.size || 5000) / 5000), n = P(S).adLog.filter(t => S.t - t < 6).length, d = Math.pow(Data.TUNING.AD_REPEAT, n); P(S).attention += 10 * k * d; Sim.supportModel.shock(S, "player", .20 * k * d); P(S).adLog.push(S.t); } },
    { id: "quickDeposit", cat: "voice", name: "供託金の引き下げを訴える", desc: "すぐ効く訴え。候補者を立てやすくする主張で、信頼が上がり、候補者が1人増える。", cost: () => 300,
      run: S => { P(S).trust += 3; Sim.campaign.addCandidate(S, { origin: "new" }); } },
    { id: "quickAge", cat: "voice", name: "被選挙権年齢の引き下げを訴える", desc: "すぐ効く訴え。若年ネットの基盤があれば、その関係が伸びる。", cost: () => 300,
      run: S => { Sim.supporters.gainHeld(S, "youthNet", 8); Sim.supportModel.shock(S, "player", R(S, .06, .18)); } },
    { id: "quickCampaign", cat: "voice", name: "選挙運動の規制緩和を訴える", desc: "すぐ効く訴え。注目が上がる。", cost: () => 300,
      run: S => { P(S).attention += 10; Sim.supportModel.shock(S, "player", R(S, .06, .18)); } },
    { id: "quickEVote", cat: "voice", name: "電子投票を訴える", desc: "すぐ効く訴え。信頼と投票率が上がる。", cost: () => 300,
      run: S => { P(S).trust += 4; for (const g of S.segments) g.turnout = clamp(g.turnout + .005, 0, .85); } },
    // 資金・信頼
    { id: "fund", cat: "money", name: "個人寄付を募る", desc: "ネットで小口寄付を集める。支持率と信頼が高いほど集まる。", cost: () => 0, style: 60,
      run: S => { const n = (P(S).actionHistory.fund || []).filter(t => S.t - t < 3 && t !== S.t).length; const g = Math.round(Math.max(Data.TUNING.FUNDRAISE_MIN, ((me(S).voteForecast ?? me(S).support) * Data.TUNING.FUNDRAISE_SUPPORT + P(S).trust * Data.TUNING.FUNDRAISE_TRUST) * R(S, .7, 1.3)) * Math.pow(.6, n) * Sim.state.orgK(S, "OPEN_FUNDRAISE")); Sim.partyFinance.earn(S, g, "fundraise"); S.log.push({ type: "fundraise", amount: g }); } },
    { id: "transparency", cat: "money", name: "政治資金を丸見えにする", desc: "寄付と支出を公開する。1回目は信頼+10、以後は12か月に1回+2。", cost: () => 200,
      avail: S => P(S).transparencyAt !== null && S.t - P(S).transparencyAt < 12 ? "12か月に1回まで" : null,
      run: S => { P(S).trust += P(S).transparency ? 2 : 10; P(S).transparency = true; P(S).transparencyAt = S.t; P(S).attention += 5; } },
    { id: "survey", cat: "money", name: "世論調査を依頼する", desc: "3か月のあいだ、選挙の見込みの幅が±20%から±8%になる。", cost: () => 500, ap: 0,
      run: S => { P(S).surveyUntil = S.t + 3; } },
    { id: "thinkTank", cat: "money", name: "政策研究所を設立する", desc: "政調会長の政策の能力+1、法案を作る費用が0.7倍。以後、毎月300万円。", cost: () => 10000,
      avail: S => P(S).thinkTank ? "設立済み" : null, run: S => { P(S).thinkTank = true; } },
    { id: "corporate", cat: "money", name: "企業・団体献金の受け取りを切り替える", desc: "受けると資金が増え、信頼が毎月−0.3される。", cost: () => 0, ap: 0,
      avail: S => S.levers.donation.value >= 2 ? "企業・団体献金は禁止されている" : null,
      run: S => { P(S).acceptCorporate = !P(S).acceptCorporate; if (P(S).acceptCorporate && me(S).flagship.some(f => f.lever === "donation" && f.dir > 0)) P(S).trust -= 5; } },
    { id: "repay", cat: "money", name: "借入を返す", desc: "資金から借入を返す。", cost: () => 0, ap: 0, avail: S => P(S).loan <= 0 ? "借入はない" : P(S).funds <= 0 ? "資金がない" : null,
      run: S => { Sim.partyFinance.repay(S); } },
    // 国会
    { id: "leverBill", cat: "diet", name: "政策法案を出す", desc: "水準・方向・段階を選んで法案を出す。連名する党を3つまで誘える。閉会中と特別国会では出せない。", cost: () => 0, screen: "billBuilder", avail: S => Sim.diet.submitReason(S),
      run: (S, a) => { const r = Sim.bills.createCustom(S, a.changes || [], a.funding || "bonds"); if (!r.ok) { S.log.push({ type: "fail", reason: r.reason }); return; }
        if (S.government.pm === "player") { r.bill.kind = "cabinet"; if (!r.bill.name.endsWith("（閣法）")) r.bill.name += "（閣法）"; }
        const di = (P(S).drafts || []).findIndex(d => JSON.stringify(d.changes) === JSON.stringify(a.changes));
        if (di >= 0) P(S).drafts.splice(di, 1); // 保存した下書きは提出で消費する
        const s = Sim.bills.submit(S, r.bill, a.invite || []); if (!s.ok && !s.pending) { S.bills = S.bills.filter(b => b !== r.bill); S.log.push({ type: "fail", reason: s.reason }); } } },
    { id: "makeBill", cat: "diet", name: "法案を作る", desc: "自由な法案（水準2つまでと財源）を作って保存する。提出は「政策法案を出す」。", cost: S => P(S).thinkTank ? 350 : Math.max(0, 500 - (Sim.people.officer(S, "prc") ? Sim.people.ability(Sim.people.officer(S, "prc"), "policy") * 10 : 0)), screen: "billBuilder",
      run: (S, a) => { (P(S).drafts = P(S).drafts || []).push({ changes: a.changes, funding: a.funding || "bonds", t: S.t }); } },
    { id: "systemBill", cat: "diet", name: "選挙制度の法案を出す", desc: "選挙制度・参院・国会法の法案を出す。閉会中と特別国会では出せない。", cost: () => 0, screen: "systemBill", avail: S => Sim.diet.submitReason(S),
      run: (S, a) => { if (!Data.systemBills[a.key]) { S.log.push({ type: "fail", reason: "法案を選んでいない" }); return; } const why = Sim.systems.lockReason(S, a.key); if (why) { S.log.push({ type: "fail", reason: why }); return; } const b = Sim.bills.makeSystemBill(S, "player", a.key); const s = Sim.bills.submit(S, b, a.invite || []); if (!s.ok && !s.pending) S.log.push({ type: "fail", reason: s.reason }); } },
    { id: "negotiate", cat: "diet", name: "他党と交渉する", desc: "賛成依頼、連名、条件付き賛成、修正、予算の修正、選挙協力、統一会派・合流を持ちかける。", cost: () => 0, screen: "negotiate",
      run: (S, a) => { const r = Sim.deals.negotiate(S, a); if (!r.ok && r.reason && r.reason !== "相手が断った") S.log.push({ type: "fail", reason: r.reason }); } },
    { id: "amendment", cat: "diet", name: "憲法改正の原案を出す", desc: "衆院100人または参院50人の賛成が要る。閉会中と特別国会では出せない。", cost: () => 0, needs: "amendment", avail: S => Sim.diet.submitReason(S),
      run: (S, a) => { const r = Sim.constitution.propose(S, Data.amendments[a.item] ? a.item : "emergency"); if (!r.ok) S.log.push({ type: "fail", reason: r.reason }); } },
    { id: "referendum", cat: "diet", name: "国民投票運動", desc: "発議から投票までのあいだだけ。", cost: () => 5000,
      avail: S => !S.constitution.pending ? "国民投票の予定がない" : null, run: S => { Sim.constitution.campaign(S); } },
    // 政権
    { id: "dissolve", cat: "gov", name: "解散する", desc: "翌月に衆院選。画面で大義を選ぶ。大義の根拠が強いほど有権者の反応と選挙戦の効きが良く、大義を示さないと批判される。観測気球なしだと抜き打ち解散になる。", cost: () => 0, screen: "dissolve",
      avail: S => !isPM(S) ? "首相のときだけ" : S.schedule.pendingElection ? "すでに解散した" : null, run: (S, a) => { Sim.cabinet.dissolve(S, "player", a.cause ?? "none"); Sim.month.refreshCampaign(S); S.ap = Math.max(S.ap, 1); } },
    { id: "trialBalloon", cat: "gov", name: "観測気球を上げる", desc: "解散の意向を報道に流す。翌月に連立相手と野党の反応が報告される。", cost: () => 0,
      avail: S => !isPM(S) ? "首相のときだけ" : null, run: S => { S.schedule.trialBalloonAt = S.t; S.schedule.wind = 1; S.log.push({ type: "balloon" }); } },
    { id: "budget", cat: "gov", name: "予算を組む", desc: "来年度予算案の分野ごとの伸び率を決める（12月）。", cost: () => 0, ap: 0, screen: "budget",
      avail: S => !isPM(S) ? "首相のときだけ" : !S.budget || S.budget.stage !== "draft" ? "予算案を組むのは12月" : null,
      run: (S, a) => { for (const k of Object.keys(S.budget.draft)) S.budget.draft[k] = clamp(Math.round(a.draft?.[k] ?? S.budget.draft[k]), -5, 5); } },
    { id: "reshuffle", cat: "gov", name: "内閣改造", desc: "閣僚を選び直す。前の改造から12か月以上なら内閣支持率+3。", cost: () => 0, screen: "cabinet",
      avail: S => !isPM(S) ? "首相のときだけ" : null, run: S => { Sim.cabinet.reshuffle(S); } },
    { id: "demand", cat: "gov", name: "連立相手に要求する", desc: "政策、予算、ポスト、更迭、解散の時期を求める。", cost: () => 0, ap: 0, screen: "demand",
      avail: S => !juniorPartner(S) ? "首班でない連立与党のときだけ" : null, run: (S, a) => { if (!["policy", "budget", "post", "dissolve"].includes(a.kind)) { S.log.push({ type: "fail", reason: "要求を選んでいない" }); return; } const r = Sim.cabinet.demand(S, a); if (!r.ok && r.threatened) S.pendingThreat = true; } },
    { id: "leave", cat: "gov", name: "連立を離脱する", desc: "画面で理由を選んで連立から抜ける。理由の根拠が強いほど信頼と協力関係が守られる。", cost: () => 0, screen: "leave",
      avail: S => !juniorPartner(S) ? "連立相手のときだけ" : null, run: (S, a) => { Sim.cabinet.leaveCoalition(S, "player", a.reason ?? "none"); } },
    // 選挙戦（28.6）
    // 28.6 補欠選挙だけのときは、区数に応じて費用と効きを小さくする（Sim.campaign.byeCampaign）
    { id: "leaderTour", cat: "campaign", name: "党首の遊説", desc: "選んだ3つの選挙区で、自党の候補の得票が+4%。補欠選挙だけのときは区数に応じて費用と効きが小さくなる。", cost: S => Sim.campaign.byeOnlyTurn(S) ? Sim.campaign.byeCampaign(S).leader.cost : 1000, needs: "districts3",
      avail: S => Sim.electionTurn.lockAction(S, "leaderTour"), run: (S, a) => { const ids = campaignDistrictIds(S, a.districts, 3); if (!ids.length) { S.log.push({ type: "fail", reason: "選挙区を選んでいない" }); return; } Sim.campaign.boost(S, ids, Sim.campaign.byeOnlyTurn(S) ? Sim.campaign.byeCampaign(S).leader.effect : 4); } },
    { id: "endorse", cat: "campaign", name: "応援演説", desc: "人気70以上の議員を2つの選挙区に送る。得票が+2%。補欠選挙だけのときは区数に応じて費用と効きが小さくなる。", cost: S => Sim.campaign.byeOnlyTurn(S) ? Sim.campaign.byeCampaign(S).endorse.cost : 300, needs: "districts2",
      avail: S => Sim.electionTurn.lockAction(S, "endorse") || (!P(S).legislators.some(m => m.popularity >= 70) ? "人気70以上の議員がいない" : null),
      run: (S, a) => { const ids = campaignDistrictIds(S, a.districts, 2); if (!ids.length) { S.log.push({ type: "fail", reason: "選挙区を選んでいない" }); return; } Sim.campaign.boost(S, ids, Sim.campaign.byeOnlyTurn(S) ? Sim.campaign.byeCampaign(S).endorse.effect : 2); } },
    { id: "fundsAlloc", cat: "campaign", name: "資金の重点配分", desc: "選んだ選挙区の得票が1,000万円につき+1%（上限+3%）。補欠選挙だけのときは250万円につき+0.5%（上限+1.5%）。", cost: (S, a) => (Sim.campaign.byeOnlyTurn(S) ? Sim.campaign.byeCampaign(S).funds.unitCost : 1000) * (a?.units || 1), needs: "district1",
      avail: S => Sim.electionTurn.lockAction(S, "fundsAlloc"), run: (S, a) => { const ids = campaignDistrictIds(S, [a.district], 1); if (!ids.length) { S.log.push({ type: "fail", reason: "選挙区を選んでいない" }); return; }
        const bye = Sim.campaign.byeOnlyTurn(S), f = Sim.campaign.byeCampaign(S).funds, cap = bye ? f.cap : 3, unit = bye ? f.unitEffect : 1;
        const used = P(S).campaignFundsBoost = P(S).campaignFundsBoost || {}, id = ids[0];
        const pct = Math.min(unit * (a.units || 1), Math.max(0, cap - (used[id] || 0)));
        if (pct > 0) { Sim.campaign.boost(S, ids, pct, 99, { officer: false }); used[id] = (used[id] || 0) + pct; } } },
    { id: "prAppeal", cat: "campaign", name: "政策を訴える（選挙戦）", desc: "比例の得票が全ブロックで+2%。選挙ごとに1回。", cost: () => 10000,
      avail: S => Sim.electionTurn.lockAction(S, "prAppeal") || ((P(S).campaignBoost?.pr || 0) > 0 ? "この選挙ではもう行った" : null), run: S => { Sim.campaign.boost(S, ["pr"], 2, 99, { officer: false }); } },
  ];
  // 行動ごとに、どの数値がどれだけ動くか（画面で見せるため。式は上の run と同じ値を書く）
  // [ラベル, 変化]。変化の先頭が「+」なら上がる、「−」なら下がる、「±」はどちらもある
  const FX = {
    branch: [["支部", "+1"], ["その県の地盤", "+（毎月）"], ["注目", "+3"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"], ["党員", "+200〜500人"], ["毎月の支出", "−（支部の段階による。29.4）"]],
    focus: [["重点地域の地盤", "+（毎月）"], ["毎月の支出", "−（活動費）"]],
    koenkai: [["その候補の得票", "+最大40%"]],
    ...Object.fromEntries(Data.bases.map(d => [`base:${d.id}`, [[`${d.name}基盤`, "+7前後（路線との近さによる）"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"], ["党員", `+${Math.round(60 * d.mob)}〜${Math.round(180 * d.mob)}人`]]])),
    newBase: [["基盤", "+1つ（初期値は路線との近さによる）"]],
    candidates: [["候補者", "+2人"], ["毎月の支出", "−60万円"]],
    recruit: [["候補者", "+2〜4人"], ["注目", "+6"], ["信頼", "+3"], ["党員", "+150〜420人"]],
    localToNational: [["候補者", "+1人（地元は選んだ県）"], ["選んだ県の県議", "−1人"]],
    celebrity: [["候補者", "+1人（人気60〜90）"]],
    training: [["全候補者の選挙の能力", "+1"]],
    officers: [["結束", "±（実力者の起用で+3）"]],
    membership: [["党費", "±（サポーター制ではなし）"], ["党員の増え方", "±（サポーター制は×1.5）"], ["個人寄付", "±（サポーター制は×1.3）"], ["支部の維持費", "±（サポーター制は×0.5）"], ["地方選挙の当選率", "±（サポーター制は×0.85）"]],
    mobilize: [["次の国政選挙の選挙区の得票", "+最大3%"], ["注目", "+3"]],
    localPlan: [["統一地方選の県議・市町村議", "+（擁立数×当選率）"], ["重点地域の地盤", "+（当選者数に応じて）"]],
    governor: [["知事", "+1（当選したとき）"]],
    speech: [["注目", "+8"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"], ["党員", "+80〜260人"]],
    sns: [["注目", "+12"], ["若年ネット基盤", "+5前後（持つ場合）"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"], ["信頼", "±2"]],
    tour: [["支部", "+1"], ["高齢・地域基盤", "+4前後（持つ場合）"], ["地域の団体基盤", "+4前後（持つ場合）"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"], ["党員", "+200〜520人"]],
    rally: [["注目", "+15"], ["若年ネット基盤", "+7前後（持つ場合）"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"], ["信頼", "−3〜+1"]],
    reportMeeting: [["議員の地元の県の地盤", "+0.8〜4（議席数による）"], ["信頼", "+1.3〜3.5（議席数による）"], ["党員", "+42〜512人（議席数による）"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"], ["注目", "+2"]],
    zadankai: [["信頼", "+2〜4"], ["持つ基盤", "+3前後（路線との近さによる）"], ["年代への届き方", "+0.7（毎月0.9倍に細る）"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"], ["党員", "+30〜90人"], ["注目", "+1"]],
    reviseManifesto: [["公約", "書き換える（重みは変えた幅による）"],["公約のぶれ", "±（新しい公約と今の路線の距離による）"],["信頼", "−（変えた幅による、最大8）"]],
    policy: [["年代の最近の評価", "±（選んだ政策との距離による）"], ["基盤", "±（選んだ政策との距離による）"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"], ["選んだ政策の注目度", "+0.10"]],
    appeal: [["選んだ政策の注目度", "+0.15"], ["注目", "+6"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"],],
    ad: [["注目", "+10（5,000万円）〜+24（3億円）"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"],],
    quickDeposit: [["信頼", "+3"], ["候補者", "+1人"]],
    quickAge: [["若年ネット基盤", "+8前後（持つ場合）"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"],],
    quickCampaign: [["注目", "+10"], ["認知度・最近の評価", "+（浮動層の選択に表れる）"],],
    quickEVote: [["信頼", "+4"], ["投票率", "+0.5pt"]],
    fund: [["資金", "+（得票見込み×780＋信頼×24）万円×0.7〜1.3"]],
    transparency: [["信頼", "+10（2回目以降+2）"], ["注目", "+5"]],
    survey: [["選挙の見込みの幅", "±20%→±8%（3か月）"]],
    thinkTank: [["政調会長の政策の能力", "+1"], ["法案を作る費用", "×0.7"], ["毎月の支出", "−300万円"]],
    corporate: [["資金", "+（受けるとき）"], ["信頼", "−0.3/月（受けるとき）"]],
    repay: [["借入", "−"], ["資金", "−"]],
    leverBill: [["政策の水準", "±（成立したとき）"], ["路線", "±（賛否による）"]],
    makeBill: [["保存した法案", "+1"]],
    systemBill: [["選挙制度", "±（成立したとき）"]],
    negotiate: [["協力関係", "+（約束が果たされたとき）"], ["好感度", "+3（合意したとき）"]],
    amendment: [["憲法改正", "+（発議と国民投票を経て）"]],
    referendum: [["国民投票の賛成率", "+1pt（自党の態度の向き）"]],
    dissolve: [["衆院選", "翌月"], ["大義", "画面で選ぶ。根拠が強いほど反応が良い"], ["最近の評価・信頼", "±（大義の根拠による）"], ["比例の得票", "±（大義の根拠による）"], ["内閣支持率", "−3（大義がないとき）"]],
    trialBalloon: [["解散風", "+"], ["連立相手の反応", "翌月にわかる"]],
    budget: [["予算の4分野", "±5%まで"]],
    reshuffle: [["内閣支持率", "+3（12か月ぶりなら）"]],
    demand: [["政策・予算・ポスト", "+（受けたとき）"]],
    leave: [["与党", "−"], ["理由", "画面で選ぶ。根拠が強いほど傷が小さい"], ["信頼・最近の評価", "±（理由の根拠による）"], ["協力関係", "−（理由の根拠が強いほど小さい）"]],
    leaderTour: [["選んだ選挙区の得票", "+4%（補欠選挙だけなら区数で割る）"]],
    endorse: [["選んだ選挙区の得票", "+2%（補欠選挙だけなら区数で割る）"]],
    fundsAlloc: [["選んだ選挙区の得票", "+1%/1,000万円（補欠選挙だけなら+0.5%/250万円）"]],
    prAppeal: [["比例の得票", "+2%"]],
  };
  // 18.2 3か月以内のくり返しで効果が下がる倍率（なければ1）。
  // 広告は6か月以内のくり返しを run の中で数えるので、ここでは重ねて下げない
  const REPEAT_EXEMPT = ["fund", "negotiate", "leverBill", "systemBill", "officers", "budget", "reshuffle", "demand", "localPlan", "governor", "repay", "survey", "corporate", "ad"];
  function repeatFactor(S, id) {
    if (REPEAT_EXEMPT.includes(id)) return 1;
    const n = (P(S).actionHistory[id] || []).filter(t => S.t - t < 3).length;
    return n === 0 ? 1 : n === 1 ? Data.TUNING.REPEAT_2ND : Data.TUNING.REPEAT_3RD;
  }
  const byId = id => LIST.find(a => a.id === id);
  // 公示段階の選挙協力は行動枠を使わない（28.5）
  const kokujiPact = (S, args) => !!(S.electionTurn && !S.electionTurn.done && S.electionTurn.phase === 0 && args &&
    ((Array.isArray(args.items) && args.items.length && args.items.every(i => i.type === "pact" || i.type === "pactBasic")) || args.type === "pact" || args.type === "pactBasic"));
  // 使えない理由（なければ null）。opts.delegated のときは党役員が代わりに行うので行動枠を見ない（6.4）
  function lock(S, a, args, opts = {}) {
    if (!a) return "不明な行動";
    const ap = opts.delegated || (a.id === "negotiate" && kokujiPact(S, args)) ? 0 : a.ap ?? 1;
    const localLast = a.id === "localPlan" && Sim.schedule.nextUnified(S) - S.t === 1 && !P(S).localPlan;
    if (a.cat !== "campaign" && S.ap < ap && !localLast) return "今月の行動枠を使い切った";
    // 議席0でも、要件を満たす他党の連名があれば法案は出せる（7.6）。提出時に要件で止まる。
    // 憲法改正の原案は、提出する議員が自党にいないと出せない（20.1）
    if (a.id === "amendment" && !hasSeats(S)) return "議席がないと憲法改正の原案は出せない";
    const r = a.avail ? a.avail(S, args) : null; if (r) return r;
    const cost = a.cost(S, args);
    if (cost > 0 && !Sim.partyFinance.canPay(S, cost)) return `資金があと${Sim.util.money(cost - P(S).funds - Math.max(0, Sim.partyFinance.limit(S) - P(S).loan))}円足りない`;
    return null;
  }
  // 実行。18.2 同じ行動を3か月以内にくり返すと効果が下がる。
  // opts.delegated は党役員への委任（6.4）：行動枠を使わず、数値の効きに役員の能力の倍率が掛かる
  function execute(S, id, args = {}, opts = {}) {
    const a = byId(id), why = lock(S, a, args, opts); if (why) return { ok: false, reason: why };
    Sim.cache.touch(S);
    const cost = a.cost(S, args);
    const apUsed = opts.delegated || (id === "negotiate" && kokujiPact(S, args)) ? 0 : a.ap ?? 1;
    if (a.cat === "campaign") Sim.electionTurn.useAction(S, id); else if (!(id === "localPlan" && Sim.schedule.nextUnified(S) - S.t === 1 && !P(S).localPlan && S.ap < (a.ap ?? 1))) S.ap -= apUsed;
    if (cost) Sim.partyFinance.spend(S, cost, "action");
    if (a.style !== undefined) P(S).styleLog.push(a.style);
    const hist = P(S).actionHistory[id] || []; const recent = hist.filter(t => S.t - t < 3).length;
    P(S).actionHistory[id] = [...hist.filter(t => S.t - t < 12), S.t];
    const keys = ["attention", "trust", "members"];
    const basesBefore = Object.fromEntries(Sim.supporters.held(S).map(b => [b.id, b.value]));
    const before = Object.fromEntries(keys.map(k => [k, P(S)[k]])); const sb = me(S).support; const recentBefore = [...(me(S).recentEval || [])];
    const logLen = S.log.length;
    const fxBefore = new Map(S.bills.map(b => [b, JSON.stringify(b.supportFx || {})]));
    const supportBefore = Object.fromEntries(Object.values(S.parties).map(p => [p.id, p.support]));
    // 逓減とくり返し倍率を掛ける前に浮動層が選び直すと、画面の数値と分布が食い違う。
    // 見直しは補正のあとに1回だけ行う
    Sim.supportModel.beginDefer(S);
    try { a.run(S, args); } catch (e) { Sim.supportModel.endDefer(S); throw e; }
    // 5章 上限へ近づくほど伸びにくい。信頼・注目は高いほど、党員は受け入れ上限に近いほど、増える分が細る
    const sat = { trust: clamp((110 - before.trust) / 70, .1, 1), attention: clamp((110 - before.attention) / 80, .1, 1), members: Sim.state.memberRoom(S) };
    for (const key of keys) { const d = P(S)[key] - before[key]; if (d > 0) P(S)[key] = before[key] + d * sat[key]; }
    const rawSupport = me(S).support; void rawSupport;
    if (recent >= 1 && !REPEAT_EXEMPT.includes(id)) {
      const k = recent === 1 ? Data.TUNING.REPEAT_2ND : Data.TUNING.REPEAT_3RD;
      for (const key of keys) P(S)[key] = before[key] + (P(S)[key] - before[key]) * k;
      for (const b of Sim.supporters.held(S)) b.value = (basesBefore[b.id] || 0) + (b.value - (basesBefore[b.id] || 0)) * k;
      me(S).recentEval = (me(S).recentEval || []).map((x, i) => (recentBefore[i] || 0) + (x - (recentBefore[i] || 0)) * k);
    }
    // 6.4 委任した役員の能力で、数値の効きが変わる（能力5で約0.83倍、10で1.2倍、1で約0.53倍）
    if (opts.delegated) {
      const k = delegationFactor(S, opts.delegated);
      for (const key of keys) P(S)[key] = before[key] + (P(S)[key] - before[key]) * k;
      for (const b of Sim.supporters.held(S)) b.value = (basesBefore[b.id] || 0) + (b.value - (basesBefore[b.id] || 0)) * k;
      me(S).recentEval = (me(S).recentEval || []).map((x, i) => (recentBefore[i] || 0) + (x - (recentBefore[i] || 0)) * k);
      Sim.supportModel.review(S, .15);
    }
    clampPlayer(S);
    Sim.supportModel.endDefer(S);
    // 10.5 法案提出の記録は、補正と見直しのあとの実際の動きにそろえる
    for (const b of S.bills) {
      if (!b.supportFx || fxBefore.get(b) === JSON.stringify(b.supportFx)) continue;
      for (const pid of Object.keys(b.supportFx)) if (S.parties[pid]) b.supportFx[pid] = S.parties[pid].support - (supportBefore[pid] ?? S.parties[pid].support);
    }
    for (const e of S.log.slice(logLen)) {
      if (e.type === "billSubmitted" && e.supportFx) for (const pid of Object.keys(e.supportFx)) if (S.parties[pid]) e.supportFx[pid] = S.parties[pid].support - (supportBefore[pid] ?? S.parties[pid].support);
      if (e.type === "billSupportFx") e.delta = me(S).support - sb;
    }
    const fail = S.log.slice(logLen).find(x => x.type === "fail");
    if (fail) { if (a.cat === "campaign") { S.electionTurn.cp++; delete S.electionTurn.used[`${id}:${S.electionTurn.phase}`]; } else S.ap += apUsed; if (cost) Sim.partyFinance.earn(S, cost, "refund"); return { ok: false, reason: fail.reason }; }
    S.log.push({ type: "action", id, name: a.name, cost, delegated: opts.delegated || null });
    return { ok: true };
  }
  function clampPlayer(S) {
    const p = P(S);
    for (const k of ["trust", "attention"]) p[k] = clamp(p[k], 0, 100);
    p.bases = Sim.supporters.held(S).slice(0, Sim.supporters.MAX).map(b => ({ id: b.id, value: clamp(b.value, 0, 100) })); me(S).bases = p.bases;
    p.members = Math.max(0, Math.round(p.members)); p.branches = clamp(Math.round(p.branches), 0, 47 * Sim.stronghold.PREF_CAP_BRANCH);
    void 0;
  }
  // 6.4 委任。党役員ごとに担当できる活動を決め、一度決めれば毎月、行動枠を使わずに進む。
  // プレイヤーの作業量と行動枠を減らすための仕組みで、判断が要る活動（法案・交渉・人事・
  // 公約・看板政策・選挙戦など）は委任できない。費用は通常どおり払う
  const DELEGATABLE = {
    sg:  ["partyInternal", "branch", "tour", "reportMeeting", "fund"],          // 幹事長：組織と資金
    gc:  ["partyInternal", "zadankai", "reportMeeting"],                        // 総務会長：党内と地域
    prc: ["appeal", "zadankai"],                                                // 政調会長：政策の訴え
    ec:  ["candidates", "recruit", "koenkai", "training", "mobilize"],          // 選挙対策委員長：候補者と後援会
    dac: ["reportMeeting", "zadankai", "partyInternal"],                        // 国会対策委員長：議員の地元と党内
    pr:  ["speech", "sns", "rally", "appeal"],                                  // 広報本部長：発信
    uc:  ["reportMeeting", "zadankai", "tour"],                                 // 参院議員会長：地域回り
  };
  // 基盤の行動は、幹事長と総務会長に委任できる（持っている基盤の分だけ）
  const delegatableFor = (S, key) => [...(DELEGATABLE[key] || []),
    ...(["sg", "gc"].includes(key) ? Sim.supporters.held(S).map(b => `base:${b.id}`) : [])];
  const ensureDelegations = S => (P(S).delegations = P(S).delegations || {});
  // 委任を決める・外す・委任先を変える。actionId が空なら外す。担当できない活動は受け付けない
  function setDelegation(S, key, actionId) {
    const d = ensureDelegations(S);
    if (!actionId) { delete d[key]; return { ok: true }; }
    if (!Sim.people.OFFICERS[key]) return { ok: false, reason: "役職がない" };
    if (!delegatableFor(S, key).includes(actionId)) return { ok: false, reason: "その役職では担当できない活動" };
    // 同じ活動を2人の役員に委任しない（くり返しの逓減で効きが落ちるため）
    for (const [k, v] of Object.entries(d)) if (k !== key && v === actionId) delete d[k];
    d[key] = actionId;
    return { ok: true };
  }
  // 委任した役員の能力の倍率。役職が使う能力の平均で決まる
  function delegationFactor(S, key) {
    const m = Sim.people.officer(S, key); if (!m) return 0;
    const uses = Sim.people.OFFICERS[key]?.uses || ["coord"];
    const avg = uses.reduce((s, k) => s + Sim.people.ability(m, k), 0) / uses.length;
    return clamp(.45 + avg / 10 * .75, .4, 1.25);
  }
  // 委任した活動の引数。選ぶ必要があるものは、役員が無難な選び方をする
  function delegationArgs(S, id) {
    if (id === "branch") return { pref: Sim.stronghold.suggestPref(S) };
    if (id === "appeal") return { lever: me(S).flagship[0]?.lever };
    if (id === "koenkai") {
      const c = [...P(S).candidateList, ...P(S).legislators]
        .filter(x => x.district).sort((a, b) => (a.koenkai || 0) - (b.koenkai || 0))[0];
      return { id: c?.id };
    }
    return {};
  }
  // 月末の処理で、委任した活動を役員ごとに1つずつ行う。空席の役職は行われず、
  // 費用が払えない・条件を満たさない月は見送って、理由を月末の報告に出す
  function delegationMonthly(S) {
    const d = ensureDelegations(S);
    for (const key of Object.keys(Sim.people.OFFICERS)) {
      const id = d[key]; if (!id) continue;
      const officerName = Sim.people.OFFICERS[key].name, m = Sim.people.officer(S, key);
      const a = byId(id);
      if (!m) { S.log.push({ type: "delegationSkip", officer: officerName, name: a?.name || id, reason: `${officerName}が空席` }); continue; }
      if (!delegatableFor(S, key).includes(id)) { S.log.push({ type: "delegationSkip", officer: officerName, person: m.name, name: a?.name || id, reason: "担当できない活動になっている" }); continue; }
      const r = execute(S, id, delegationArgs(S, id), { delegated: key });
      if (r.ok) S.log.push({ type: "delegation", officer: officerName, person: m.name, name: a.name, factor: delegationFactor(S, key) });
      else S.log.push({ type: "delegationSkip", officer: officerName, person: m.name, name: a.name, reason: r.reason });
    }
  }
  Sim.actions = { LIST, FX, repeatFactor, byId, lock, execute, clampPlayer, isPM, juniorPartner, hasSeats, campaignMonth, policyPreview, manifestoPreview, meetingPreview,
    DELEGATABLE, delegatableFor, ensureDelegations, setDelegation, delegationFactor, delegationMonthly };
  void ym;
})();
