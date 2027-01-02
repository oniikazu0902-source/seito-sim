"use strict";
// 仕様 25.6 ログの種類から日本語の文を作る
(() => {
  const pn = (S, id) => id === "player" ? S.parties.player.name : S.parties[id]?.name || id || "";
  const ps = (S, id) => id === "player" ? (S.parties.player.short || "").trim() || S.parties.player.name : S.parties[id]?.short || S.parties[id]?.name || id || "";
  const hn = h => h === "upper" ? "参院" : "衆院";
  const T = {
    founded: (S, e) => e.mode === "founding" ? `${pn(S, e.from)}を離党した議員と、${S.parties.player.name}を結成した。衆院6人、参院3人で国会に議席を持つ。` : `${S.parties.player.name}を結成した。議席はまだない。`,
    government: (S, e) => [`${pn(S, e.pm)}の党首が首相に指名された。`, `与党：${e.coalition.map(id => ps(S, id)).join("　")}`, ...(e.outside.length ? [`閣外協力：${e.outside.map(id => ps(S, id)).join("　")}`] : [])],
    talksOpen: (S, e) => `連立交渉が始まった。第一党は${pn(S, e.first)}。`,
    minority: (S, e) => `連立がまとまらず、${pn(S, e.pm)}の少数与党になった。`,
    cabinetFormed: (S, e) => e.first ? "組閣を終えた。" : "閣僚を入れ替えた。",
    billSubmitted: (S, e) => `${ps(S, e.sponsor)}が「${e.name}」を${hn(e.house)}に出した${e.cosponsors.length ? `（連名：${e.cosponsors.map(id => ps(S, id)).join("・")}）` : ""}。${e.supportFx?.player ? `自党の支持率（真の値）が${e.supportFx.player >= 0 ? "+" : ""}${e.supportFx.player.toFixed(2)}pt動いた。` : ""}`,
    billSupportFx: (S, e) => `「${e.name}」に連名し、自党の支持率が${e.delta >= 0 ? "+" : ""}${e.delta.toFixed(2)}pt動いた。`,
    billPassedHouse: (S, e) => `「${e.name}」が${hn(e.house)}で可決された（賛成${e.yes}・反対${e.no}）。`,
    billOverride: (S, e) => `「${e.name}」は参院で否決された。衆院の3分の2で再可決を図る。`,
    billPassed: (S, e) => `「${e.name}」が成立した${e.why ? `（${e.why}）` : ""}。${e.brokenBy ? `${ps(S, e.brokenBy)}は約束を破って反対に回った。` : ""}`,
    billFailed: (S, e) => `「${e.name}」は${e.why || "否決"}され、廃案になった。${e.brokenBy ? `${ps(S, e.brokenBy)}が約束を破った。` : ""}`,
    billNotSubmitted: (S, e) => `${ps(S, e.party)}は「${e.name}」を出せなかった（連名が集まらない）。`,
    billWithdrawn: (S, e) => `「${e.name}」を取り下げた。信頼が下がった。`,
    billAmended: (S, e) => `「${e.name}」を修正して合意した。`,
    amendmentProposed: (S, e) => `憲法改正（${e.name}）が発議された（衆院賛成${e.lowerYes}・参院賛成${e.upperYes}）。4か月後に国民投票が行われる。`,
    amendmentFailed: (S, e) => `憲法改正（${e.name}）は、衆参の3分の2に届かなかった（衆院賛成${e.lowerYes}・参院賛成${e.upperYes}）。`,
    flagshipAnnounced: (S,e)=>`看板政策として「${Data.levers[e.lever].name}」を${e.dir>0?"上げる":"下げる"}向きで発表した。最近の評価は${(e.support||0) >= 0 ? "+" : ""}${(e.support||0).toFixed(2)}${(e.bases||[]).length ? "、基盤は" + e.bases.map(b=>`${b.name}${b.delta>0?"+":""}${b.delta.toFixed(1)}`).join("、") : ""}。`,
    manifestoRevised: (S,e)=>`党大会で公約を修正した。ぶれは${e.drift.toFixed(1)}になり、信頼が${e.trustLoss.toFixed(1)}下がった。`,
    pledgeBroken: (S, e) => `「${e.name}」への賛成は公約に反すると批判され、信頼が下がった。`,
    pledgeOpposed: (S, e) => `公約に近い「${e.name}」に反対し、支持者から批判された。`,
    negotiation: (S, e) => `${ps(S, e.party)}との${e.kind === "pactBasic" ? "選挙協力の基本合意" : "交渉"}は${e.accepted ? "まとまった" : "まとまらなかった"}。`,
    pactBasic: (S, e) => `${ps(S, e.party)}と${e.house === "upper" ? "参院選" : "衆院選"}の選挙協力で基本合意した${e.incumbent ? "（現職不可侵を前提）" : ""}。次は区の調整で最終合意を目指す。`,
    dealKept: (S, e) => `${ps(S, e.party)}との約束が果たされた。協力関係が深まった。`,
    dealBrokenByThem: (S, e) => `${ps(S, e.party)}が約束を破った。自党の信頼は上がった。`,
    dealBrokenByUs: (S, e) => `${ps(S, e.party)}との約束を破った。各党の信用が下がった。`,
    offerExpired: (S, e) => `${ps(S, e.from)}からの申し入れに答えず、断った扱いになった。`,
    resignation: (S, e) => `${e.district}の${ps(S, e.party)}の議員${e.name ? `（${e.name}）` : ""}が辞職し、空席になった。補欠選挙は${Sim.util.dateText(e.byeAt)}に行われる。`,
    election: (S, e) => ({
      lower: () => `衆院選で${e.seats}議席を得た（選挙区${e.smd}・比例${e.pr}、選挙前${e.before}）。`,
      upper: () => `参院選で${e.seats}議席を得た（選挙区${e.smd}・比例${e.pr}）。参院は合計${e.total}議席。`,
      bye: () => e.won ? `${e.district}の補欠選挙で${e.candidate}が勝った。衆院に1議席増えた。` : `${e.district}の補欠選挙は敗れた。`,
      local: () => `統一地方選で県議${e.pref}人、市町村議${e.muni}人が当選した（改選前 県議${e.before.pref}・市町村議${e.before.muni}）${e.focus?.length ? `。重点地域は${e.focus.join("・")}` : ""}。`,
    })[e.kind](),
    electionCost: (S, e) => `選挙の費用（供託金・公認料・広報費）として${UI.money(e.amount)}円を払った。`,
    pact: (S, e) => e.theyDrop ? [`${ps(S, e.party)}と${e.house === "upper" ? "参院選" : "衆院選"}の選挙協力で合意した${e.incumbent ? "（現職不可侵）" : ""}。`, `${ps(S, e.party)}が降りる区（${e.theyDrop.length}区）：${e.theyDrop.join("　") || "なし"}`, `自党が降りる区（${e.weDrop.length}区）：${e.weDrop.join("　") || "なし"}`] : `${ps(S, e.party)}と${e.house === "upper" ? "参院選" : "衆院選"}の選挙協力で合意した。互いに${e.n}の選挙区で候補を降ろす。`,
    defection: (S, e) => `「${e.name}」の採決で、自党の${e.n}人が造反した。結束が下がった。`,
    partySplit: (S, e) => `結束が崩れ、自党の議員${e.n}人が離党した。`,
    scandalHandled: (S, e) => { const n = e.name || "本人"; return ({ explain: `${n}に説明・謝罪させた。`, investigate: `${n}の不祥事を党内調査し、判断を保留した。`, reprimand: `${n}を厳重注意した。`, dismiss: `不祥事の${n}を更迭した。`, replace: `党役員の${n}を交代させた。`, suspend: `${n}を党員資格停止（6か月）の処分にした。`, noEndorse: `${n}を次回選挙で公認しないことにした。`, expel: `${n}に離党勧告・除名の処分をした。議席は無所属として残る。`, resign: `${n}が議員辞職した。`, defend: `不祥事の${n}をかばった。`, silent: `${n}の不祥事を静観した。` })[e.action] || (e.accept ? `不祥事の${n}に対処した。` : `不祥事の${n}を静観した。`); },
    scandalCleared: (S, e) => `党内調査の結果、${e.name || "本人"}の不祥事は問題なしとされた。信頼が戻った。`,
    scandalConfirmed: (S, e) => `党内調査で、${e.name || "本人"}の不祥事の事実が確認された。処分を改めて決める。`,
    verdict: (S, e) => `最高裁は、${hn(e.house)}選挙を「${e.verdict}」と判断した（最大格差${e.gap.toFixed(2)}倍）。${e.verdict === "合憲" ? "" : "是正が求められている。"}`,
    correctionLate: () => "格差の是正が間に合わず、与党の支持率と内閣支持率が下がった。",
    referendum: (S, e) => `国民投票で憲法改正（${e.name}）は${e.passed ? "成立した" : "否決された"}（賛成${Math.round(e.rate * 100)}%）。`,
    wind: () => "解散風が吹き始めた。各党が候補者の擁立を急いでいる。",
    windStop: () => "解散風はやんだ。",
    balloonReaction: (S, e) => `観測気球への反応：${Object.entries(e.react).map(([id, r]) => `${ps(S, id)}は${r}`).join("、") || "連立相手はいない"}。`,
    dissolved: (S, e) => `${e.by === "player" ? "衆院を解散した" : `${pn(S, e.by)}の首相が衆院を解散した`}${e.cause ? `（大義：${e.cause}）` : ""}。来月、衆院選が行われる。`,
    noCause: () => "「大義のない解散」と批判され、支持率と内閣支持率が下がった。",
    noConfidence: (S, e) => `内閣不信任案は${e.passed ? "可決された" : "否決された"}（賛成${e.yes}・反対${e.no}）。`,
    resign: (S, e) => `${pn(S, e.pm)}の内閣が総辞職した。首班指名をやり直す。`,
    leaveWarning: (S, e) => e.party === "pmToPlayer" ? "首相の党が、自党との連立に強い不満を示している。" : `${ps(S, e.party)}が連立離脱を予告した。`,
    leftCoalition: (S, e) => `${pn(S, e.party)}が連立を離脱した${e.reason ? `（理由：${e.reason}）` : ""}。`,
    expelled: () => "首相の党に連立から外された。",
    agreementDone: (S, e) => `政策合意（${Data.levers[e.lever].name}）が実現した。`,
    gaffe: (S, e) => `${e.post}の${e.name}が失言し、内閣支持率が下がった。`,
    forcedResignation: () => "続投させた閣僚への辞任要求が強まり、更迭に追い込まれた。",
    demand: (S, e) => `連立相手への要求（${({ policy: "政策", budget: "予算", post: "ポスト", committee: "委員長ポスト", fire: "更迭", dissolve: "解散の時期" })[e.kind]}）は${e.accepted ? "受け入れられた" : "断られた"}。`,
    demandThreatRejected: () => "離脱をほのめかして要求したが断られた。首相側の満足度と自党への信用が下がった。",
    officerRejected: (S, e) => `${e.post}への起用はできなかった（${e.reason}）。`,
    downgrade: () => "国債が格下げされた。長期金利が上がった。",
    rateSpike: () => "長期金利が急騰した。景気と内閣支持率に打撃。",
    budgetDraft: (S, e) => e.by === "player" ? "来年度予算案を組む時期になった。「予算を組む」で分野ごとの伸び率を決める。" : `${pn(S, e.by)}が来年度予算案をまとめた。1月に国会に出される。`,
    interimBudget: () => "予算が3月末までに成立せず、暫定予算になった。与党の支持率が下がった。",
    issue: (S, e) => ({ tfr: "出生率の低下が発表され、子育て政策が争点になった。", inflation: "物価高が続き、消費税とガソリン税が争点になった。", wage: "実質賃金のマイナスが1年続き、賃上げが争点になった。", rate: "長期金利が2.5%を超えた。歳出を増やす法案に慎重な声が強まった。", health: "財政の健全度が下がり、財政再建が争点になった。" })[e.key],
    disaster: () => "大規模な災害が起きた。補正予算が求められている。",
    scandalOther: (S, e) => `${pn(S, e.party)}で政治とカネの不祥事が報じられた。`,
    rivalSupportNote: (S, e) => `${pn(S, e.party)}は${Math.abs(e.trust) >= .75 ? `信頼が${e.trust > 0 ? "上が" : "下が"}り` : ""}${Math.abs(e.trust) >= .75 && Math.abs(e.awareness) > 1.6 ? "、" : ""}${Math.abs(e.awareness) > 1.6 ? `認知度が${e.awareness > 0 ? "上が" : "下が"}った` : ""}。`,
    crisis: () => "外交・安全保障の危機が報じられた。防衛と防諜が争点になった。",
    recession: () => "世界的な景気後退が始まった。",
    governorNational: (S, e) => ({ // 22.9 知事の国政進出
      declared: `${e.pref}知事の${e.name}が国政進出を表明し、知事を辞めた。${e.party === "ind" ? "無所属" : ps(S, e.party)}の候補者として${e.house === "upper" ? "参院選" : "衆院選"}に出る。${e.pref}では${Sim.util.dateText(e.electionAt)}に知事選が行われる。`,
      sent: `${e.pref}知事の${e.name}を国政へ送り出した。知事を辞め、${e.pref}を地元とする自党の候補者になった${e.district ? `（${e.district}に配置）` : ""}。${e.pref}では${Sim.util.dateText(e.electionAt)}に知事選が行われる。`,
      persuaded: `${e.pref}知事の${e.name}を慰留し、知事にとどまることになった。`,
      persuadeFailed: `${e.pref}知事の${e.name}への慰留は失敗した。知事を辞め、${e.party === "ind" ? "無所属" : ps(S, e.party)}の候補者として${e.house === "upper" ? "参院選" : "衆院選"}に出る。${e.pref}では${Sim.util.dateText(e.electionAt)}に知事選が行われる。`,
      expiredStayed: `${e.pref}知事の${e.name}は、国政進出を見送って知事にとどまった。`,
      expiredLeft: `${e.pref}知事の${e.name}は答えを待たずに知事を辞め、${e.party === "ind" ? "無所属" : ps(S, e.party)}の候補者として${e.house === "upper" ? "参院選" : "衆院選"}に出る。${e.pref}では${Sim.util.dateText(e.electionAt)}に知事選が行われる。`,
    })[e.outcome] || `${e.pref}知事の${e.name}が国政進出を表明した。`,
    localApplication: (S,e)=>`${e.pref}${e.role}選挙の公認・推薦申請を${e.accept?"認めた":"断った"}。`, gravity: ()=>"党内基盤を固め、求心力が高まった。", governor: (S, e) => `${e.pref}知事選${e.vacant ? "（辞職に伴う）" : ""}：${({ won: e.mode === "own" ? "自党の候補が当選した" : "推薦した候補が当選した", lost: e.mode ? "自党の候補は敗れた" : "現職が敗れた", kept: "現職が当選した", changed: "新しい知事が誕生した" })[e.result]}${e.name ? `（${e.name}）` : ""}。`,
    dissolvedParty: (S, e) => `${e.party}が解党した。議員の多くは${pn(S, e.to)}に移った。`,
    bloc: (S, e) => `${e.a}と${e.b}が統一会派を組んだ。`,
    blocEnd: (S, e) => `${e.a}と${e.b}の統一会派が解消された。`,
    merged: (S, e) => `${e.b}が${e.a}に合流した。`,
    absorbed: (S, e) => `${e.a}が${e.b}を吸収した。`,
    split: (S, e) => `${e.party}が分裂し、${e.newParty}ができた。`,
    newParty: (S, e) => `新党「${e.party}」が結成された。`,
    fundraise: (S, e) => `個人寄付で${UI.money(e.amount)}円が集まった。`,
    action: (S, e) => e.delegated ? null : `${e.name}を行った。`,
    delegation: (S, e) => `委任：${e.officer}の${e.person}が「${e.name}」を行った（効きは約${e.factor.toFixed(2)}倍）。`,
    delegationSkip: (S, e) => `委任：${e.officer}${e.person ? `の${e.person}` : ""}の「${e.name}」は見送られた（${e.reason}）。`,
    membership: (S, e) => e.open ? "党員を作らない、サポーター制に切り替えた。党費はなくなり、寄付とボランティアで戦う。" : "党員制に切り替えた。サポーターの一部が党費を払う党員になった。",
    fail: (S, e) => `できなかった：${e.reason}。`,
    review: (S, e) => e.final ? "2037年の総決算の結果が出た。" : `${e.year}年の年次決算をまとめた。`,
    balloon: () => "解散の意向を報道に流した。来月、連立相手と野党の反応がわかる。",
    committeeChair: (S, e) => `${hn(e.house)}の${e.committee}の委員長に${e.name ? `${e.name}（${ps(S, e.party)}）` : ps(S, e.party)}が就いた。`,
    committeeChairRequest: (S, e) => `${hn(e.house)}の${e.committee}の委員長ポストを${ps(S, e.party)}に求め、${e.accepted ? `受け入れられた${e.exchanged ? `（${e.exchanged}の委員長と交換）` : ""}` : "断られた"}。`,
    specialCommittee: (S, e) => e.accepted ? `${hn(e.house)}で${e.name}が設置された。委員長は${ps(S, e.chairParty)}。会期が終われば消える。` : `${hn(e.house)}で${e.name}の設置決議は否決された（賛成${e.yes}・反対${e.no}）。`,
    specialCommitteeEnded: (S, e) => `会期が終わり、特別委員会${e.n}つが消えた。`,
    committeeSystem: (S, e) => `${hn(e.house)}の常任委員会の構成が変わり、委員長と理事を配り直した。`,
    dietExtended: (S, e) => `${e.name}の会期が1か月延長され、${Sim.util.dateText(e.until)}までになった。`,
    dietExtensionFailed: (S, e) => `会期を延長できなかった：${e.reason}。`,
    billContinued: (S, e) => `「${e.name}」は継続審査になり、次の会期へ残る。閉会中も委員会で審査できる。`,
    billContinuationFailed: (S, e) => `「${e.name}」の継続審査は認められなかった${e.reason ? `（${e.reason}）` : ""}。`,
    closedReview: (S, e) => `閉会中審査：「${e.name}」を委員会で審査した。採決は次の会期に行う。`,
    specialSession: () => "特別国会が開かれた。首班指名だけを行い、法案の提出と採決は行わない。",
  };
  function line(S, e) { const f = T[e.type]; if (!f) return null; try { return f(S, e) || null; } catch (err) { return null; } }
  // 26.8 月末報告では委員長就任を院ごとに党別人数へまとめる（詳しい一覧は国会タブ）
  const KEY_CHAIRS = ["予算委員会", "議院運営委員会"];
  function chairSummary(S, evs) {
    const counts = {};
    for (const e of evs) if (e.party) counts[e.party] = (counts[e.party] || 0) + 1;
    const tally = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${ps(S, id)}${n}`).join("・");
    const out = [`${hn(evs[0].house)}の委員会委員長が決まった（${tally}）。`];
    const named = evs.filter(e => KEY_CHAIRS.includes(e.committee) || e.party === "player");
    if (named.length) out.push(named.map(e => `${e.committee}は${e.name ? `${e.name}（${ps(S, e.party)}）` : ps(S, e.party)}`).join("、") + "。詳しい一覧は国会タブで見られる。");
    return out;
  }
  function governorSummary(S, evs) {
    const label = { won: "当選", lost: "敗北", kept: "現職当選", changed: "新知事" };
    const counts = {};
    for (const e of evs) counts[e.result] = (counts[e.result] || 0) + 1;
    const tally = Object.entries(counts).map(([k, n]) => `${label[k] || k}${n}県`).join("・");
    const mine = evs.filter(e => e.mode);
    return [`知事選が${evs.length}県で行われた（${tally}）。` + (mine.length ? mine.map(e => `${e.pref}は${e.result === "won" ? "当選" : "敗れた"}`).join("、") + "。" : "")];
  }
  const lines = (S, list) => {
    const chairs = list.filter(e => e.type === "committeeChair" && e.party);
    const govs = list.filter(e => e.type === "governor");
    const groupChairs = chairs.length >= 3, groupGovs = govs.length >= 3;
    const doneHouse = new Set(); let govDone = false;
    return list.flatMap(e => {
      if (groupChairs && e.type === "committeeChair") {
        if (doneHouse.has(e.house)) return [];
        doneHouse.add(e.house);
        return chairSummary(S, chairs.filter(x => x.house === e.house));
      }
      if (groupGovs && e.type === "governor") {
        if (govDone) return [];
        govDone = true;
        return governorSummary(S, govs);
      }
      const x = line(S, e); return Array.isArray(x) ? x : x ? [x] : [];
    });
  };
  UI.text = { line, lines, pn, ps };
})();
