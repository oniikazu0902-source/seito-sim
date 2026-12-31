"use strict";
// ゲーム画面：ヘッダー、年表（23章の冒頭）、タブ、本部（23.2）、右の列
(() => {
  const { esc, fmt, money, sgn, pct, V, H, col, sn, enumChips, enumRow, themeToggle } = UI.c;
  const S = () => UI.c.S;
  const CATS = [{ id: "org", name: "組織", sub: "人と足場" }, { id: "voice", name: "発信", sub: "注目と支持" }, { id: "money", name: "資金・信頼", sub: "お金と評判" }, { id: "diet", name: "国会", sub: "法案と交渉" }, { id: "gov", name: "政権", sub: "与党のとき" }, { id: "campaign", name: "選挙戦", sub: "選挙の前の月" }];

  function bar() {
    const s = S(), me = s.parties.player, P = s.player, ne = Sim.schedule.nextElection(s);
    const next = V.screen === "turn" ? "選挙戦の最中" : ne ? `${ne.name}まで${ne.t - s.t}か月${s.schedule.wind ? "・解散風" : ""}` : "";
    const num = (k, l, v, u, opt) => `<div class="${opt ? "opt" : ""}"><dt>${l}</dt><dd class="${V.flash[k] ? "flash" : ""}">${v}${u ? `<small>${u}</small>` : ""}</dd></div>`;
    return `<header class="bar"><div class="bar-in">
     <div class="bar-id"><span class="seal" aria-hidden="true">${esc([...(me.short || me.name || "")][0] || "党")}</span><div><b>${esc(me.name)}</b><small>${P.leader === "党首" ? "党首" : "党首 " + esc(P.leader)}${s.government.pm === "player" ? "・首相" : s.government.coalition.includes("player") ? "・与党" : ""}</small></div></div>
     <div class="bar-date"><b>${Sim.util.dateText(s.t)}</b><small>${esc(Sim.diet.info(s).name)}${Sim.diet.info(s).extended ? "（延長中）" : ""}・残り${Sim.diet.info(s).remaining}か月${next ? `／${esc(next)}` : ""}</small></div>
     <dl class="bar-nums">${num("funds", "資金", money(P.funds), "円")}${num("support", "支持率（調査）", (me.pollSupport ?? me.support).toFixed(1), "%")}${num("lower", "衆院", me.lower, "", true)}${num("upper", "参院", me.upperA + me.upperB, "", true)}</dl>${themeToggle()}</div></header>`;
  }
  // 年表：今の月から36か月
  function timeline() {
    const s = S(), N = 36, list = Sim.schedule.upcoming(s, N - 1);
    const cells = [...Array(N)].map((_, i) => `<i class="${i === 0 ? "now" : ""} ${s.schedule.wind && s.schedule.lowerElection - s.t >= i ? "dissolve" : ""}" title="${Sim.util.dateText(s.t + i)}"></i>`).join("");
    const tag = { lower: "衆院選", upper: "参院選", local: "統一地方選", bye: "補欠選挙", governor: "知事選", referendum: "国民投票", court: "判決" };
    let lastX = -99, lane = 0;
    const big = list.filter(e => ["lower", "upper", "local", "bye", "referendum"].includes(e.kind));
    const flags = big.map(e => {
      const i = e.t - s.t, x = (i + .5) / N * 100;
      lane = x - lastX < 9 ? (lane + 1) % 2 : 0; lastX = x;
      return `<div class="tl-flag ${lane ? "l2" : ""} ${e.kind === "lower" ? "last" : ""}" style="left:${x}%"><span>${esc(tag[e.kind])}</span></div>`;
    }).join("") + list.filter(e => e.kind === "governor").map(e => `<span class="tl-gov" style="left:${(e.t - s.t + .5) / N * 100}%" title="${esc(Sim.util.dateText(e.t))} 知事選：${esc(e.prefs.join("・"))}"></span>`).join("");
    const years = []; for (let i = 0; i < N; i++) { const d = Sim.util.ym(s.t + i); if ((d.m === 1 && i > 1) || i === 0) years.push(`<span style="left:${i / N * 100}%">${d.y}</span>`); }
    return `<div class="tlwrap" aria-label="今後36か月の予定"><div class="tl"><div class="tl-cells">${cells}</div>${flags}</div><div class="tl-years">${years.join("")}</div>
     <p class="tl-note">点は知事選（${list.filter(e => e.kind === "governor").reduce((a, e) => a + e.prefs.length, 0)}件）。</p>${s.schedule.wind ? `<p class="tl-note">解散風が吹いている。朱色の区間のうちに衆院選が前倒しになることがある（13章）。</p>` : ""}</div>`;
  }
  function tabs() {
    const s = S(), T = [["desk", "本部"], ["party", "党勢"], ["diet", "国会・他党"], ["country", "国の指標"], ["campaign", "選挙"], ["system", "選挙制度"]];
    const badge = { desk: s.offers.length + Sim.month.pendingVotes(s).length, diet: s.bills.length };
    return `<nav class="tabs" role="tablist">${T.map(([k, n]) => `<button class="tab" role="tab" data-act="tab" data-k="${k}" aria-selected="${V.tab === k}">${n}${badge[k] ? `<small>${badge[k]}</small>` : ""}</button>`).join("")}<span class="sp"></span>
     <button class="tab reset" data-act="reset">${V.confirmReset ? "本当に最初から？もう一度押すと消えます" : "最初から"}</button></nav>`;
  }
  function html() {
    const body = { desk, party: UI.tabs.party, diet: UI.tabs.diet, country: UI.tabs.country, campaign: UI.tabs.campaign, system: UI.tabs.system }[V.tab]();
    return `<div class="game">${bar()}${timeline()}${tabs()}<div class="stage"><main class="main">${body}</main><aside class="rail">${dock()}${nextCard()}${vitals()}${saveCard()}</aside></div></div>`;
  }
  // 右の列
  function dock() {
    const s = S(), max = s.government.pm === "player" || Sim.schedule.nextUnified(s) - s.t <= 2 ? 3 : 2, bl = Sim.month.blocker(s);
    const pips = [...Array(max)].map((_, i) => { const used = i >= s.ap; return `<span class="pip ${used ? "used" : ""}">${used ? "済" : ""}</span>`; }).join("");
    const hint = bl ? `${bl}。本部で決めてから月を締める。` : s.ap > 0 ? `あと${s.ap}つ行動できる。` : "行動枠を使い切った。月を締めて進める。";
    const label = bl ? "月を締められない" : s.ap === 0 ? "今月を締める" : V.confirmEnd ? `枠が${s.ap}つ残っています。締める？` : "今月を締める";
    return `<div class="dock"><div class="dock-h"><span>今月の行動枠 <span class="long">${s.ap}/${max}</span></span><div class="pips">${pips}</div></div>
     <p class="dock-hint">${esc(hint)}</p><button class="btn ${s.ap === 0 && !bl ? "ready" : V.confirmEnd ? "warn" : ""}" data-act="close" ${bl ? "disabled" : ""}>${label}${s.ap === 0 && !bl ? " →" : ""}</button></div>`;
  }
  const POS = { oppAlone: "野党第一党の陣営が自党なしで過半数に届く見込み", rulingAlone: "与党は自党なしで過半数を保つ見込み", kingmaker: "どちらの陣営も、自党なしでは過半数に届かない見込み", oppWithUs: "自党が加われば野党陣営が過半数に届く見込み", hung: "どの組み合わせでも過半数は難しい見込み" };
  function nextCard() {
    const s = S(), fc = UI.c.forecast(), ne = Sim.schedule.nextElection(s);
    const lower = s.schedule.lowerElection - s.t;
    let head = "";
    if (ne && ne.kind !== "lower") {
      let row = "";
      if (ne.kind === "bye") { const plans = Sim.elections.byePlans(s); row = plans.length ? `<dt>空席の選挙区</dt><dd>${enumChips(plans.map(pl => `<b>${esc(pl.district.id)}</b> 前職 ${esc(sn(s, pl.incumbent))}・候補 ${esc(pl.candidate?.name || "未定")}`))}</dd>` : ""; }
      if (ne.kind === "upper") { const f = Sim.elections.forecastUpper(s); row = `<dt>獲得の見込み</dt><dd>約${f.seats}議席</dd>`; }
      if (ne.kind === "local") { const c = Sim.local.caps(s), r = Sim.local.rates(s), pl = s.player.localPlan; row = `<dt>擁立</dt><dd>${pl ? `県議${pl.pref}・市町村議${pl.muni}` : "未定"}</dd>${pl?.focus?.length ? `<dt>重点地域</dt><dd>${enumChips(pl.focus.map(esc))}</dd>` : ""}<dt>当選率</dt><dd>県議${Math.round(Sim.local.rates(s, pl?.focus).pref * 100)}%</dd>`; void c; }
      head = `<div class="big"><b>${ne.t - s.t}</b><span>か月後に ${esc(ne.name)}</span></div><dl>${row}</dl>`;
    }
    const g = s.government, maj = fc.majority;
    return `<section class="card next"><div class="sec-h" style="border-top:0;padding-top:0;margin-bottom:4px"><h3>次の選挙</h3></div>${head}
     <div style="margin-top:${head ? 12 : 0}px"><b style="font-size:13px">衆院選（${s.schedule.pendingElection ? "解散済み・来月" : `あと${lower}か月`}）の見込み</b>
      <div class="big"><b>${fc.lo}〜${fc.hi}</b><span>議席（選挙区${fc.smd}・比例${fc.pr}）${fc.band < .1 ? "　調査済み" : ""}</span></div>
      <dl><dt>過半数</dt><dd>${maj}</dd><dt>与党の議席</dt><dd>${fc.ruling}</dd><dt>野党第一党（${esc(sn(s, fc.oppFirst))}）の陣営</dt><dd>${fc.opp}</dd></dl>${enumRow("与党（自党を除く）", g.coalition.filter(x => x !== "player").map(x => esc(sn(s, x))))}
      <p class="verdict-sm">${POS[fc.position]}。${fc.firstParty === "player" ? "自党が第一党になる見込みで、首班を狙える。" : ""}</p></div></section>`;
  }
  function vitals() {
    const s = S(), P = s.player, me = s.parties.player;
    const row = (l, v, show, max, cls = "", note = "") => `<div class="vit"><span>${l}</span><div class="meter ${cls}"><i style="width:${pct(v, max)}%"></i></div><b>${show}</b>${note ? `<small class="vit-note">${note}</small>` : ""}</div>`;
    const cost = Object.values(Sim.partyFinance.monthlyCost(s)).reduce((a, b) => a + b, 0);
    // 5章 信頼と注目の分け方。バーの下に、いまの値で計算した効きを1行出す
    const churn = (Data.TUNING.MEMBER_CHURN + Math.max(0, 50 - P.trust) * Data.TUNING.MEMBER_CHURN_LOW_TRUST) * Sim.state.orgK(s, "OPEN_GROWTH") * 100;
    const trustNote = enumChips([`ゆっくり動く評判`, `浮動層の選択`, `個人寄付 ${money(Sim.partyFinance.monthlyIncome(s).donations)}円/月`, `他党の好感度 ${(P.trust - 50) * .25 >= 0 ? "+" : "−"}${Math.abs((P.trust - 50) * .25).toFixed(0)}`, `${Sim.state.memberWord(s)}の離れる割合 月${churn.toFixed(2)}%`]);
    const attNote = enumChips([`速く冷める話題`, `浮動層の選択`, `認知度 ${Math.round(Sim.supportModel.playerAwareness(s))}`, `放っておくと月−${(Data.TUNING.ATTENTION_DECAY_BASE + P.attention * Data.TUNING.ATTENTION_DECAY_RATE).toFixed(1)}`]);
    return `<section class="card"><div class="sec-h" style="border-top:0;padding-top:0;margin-bottom:2px"><h3>党の数字</h3><span class="meta">毎月の支出 ${money(cost)}円</span></div>
     <div class="vitals">${row("信頼", P.trust, Math.round(P.trust), 100, "me", trustNote)}${row("注目", P.attention, Math.round(P.attention), 100, "", attNote)}${row("結束", P.cohesion, Math.round(P.cohesion), 100)}${row("求心力", P.gravity ?? 55, Math.round(P.gravity ?? 55), 100)}
     ${row(Sim.state.memberWord(s), P.members, fmt(P.members) + "人", Math.max(10000, P.members * 1.2))}${row("支部", P.branches, P.branches + "/141", 141)}${row("候補者", P.candidateList.length, P.candidateList.length + "人", Sim.campaign.cap(s))}
     ${Sim.supporters.held(s).map(b => row(`${Sim.supporters.defOf(b.id).name}基盤`, b.value, Math.round(b.value), 100)).join("")}
     ${row("地方組織", me.local.localPower, Math.round(me.local.localPower), 100)}${P.loan ? row("借入", P.loan, money(P.loan) + "円", Sim.partyFinance.limit(s)) : ""}</div></section>`;
  }


  // 23.16 保存データをMPCへ送る。押したときだけ送り、自動では送らない
  const SAVE_ENDPOINT = "https://checkesmpc.tail1dda21.ts.net/seito-save";
  function saveCard() {
    const st = V.saveSend || {};
    const body = st.status === "sending" ? `<p class="note">送っている…</p>`
      : st.status === "sent" ? `<p class="note">送れたよ。コード <b>${esc(st.code)}</b>（30日で消える）。このコードをリラに伝えると、保存データを読める。</p><div class="go-row"><button class="btn" data-act="deleteSentSave">送ったデータを消す</button></div>`
      : st.status === "deleted" ? `<p class="note">送ったデータを消した。</p>`
      : st.status === "error" ? `<p class="note">送れなかった。Tailscaleがつながっているか、MPCが起きているか確かめて、もう一度押して。</p>`
      : `<p class="note">いまの保存データ全体（党名・年月・支持率・議席・資金など）をMPCへ送る。押したときだけ送り、自動では送らない。送ったデータは推測できないコードが付いて30日で消える。Tailscaleにつながっている端末からだけ送れる。</p>`;
    return `<section class="card"><div class="sec-h" style="border-top:0;padding-top:0;margin-bottom:4px"><h3>保存データをリラに見せる</h3></div>${body}<div class="go-row"><button class="btn" data-act="sendSave" ${st.status === "sending" ? "disabled" : ""}>MPCへ送る</button></div></section>`;
  }
  // 本部
  function decisions() {
    const s = S(), out = [];
    if (s.talks) out.push(`<div class="decide urgent"><b>連立交渉</b><p>${s.talks.round}回目。${s.talks.offer ? `${esc(UI.text.pn(s, s.talks.offer.pm))}から連立の誘いが来ている。` : "自党から提案するか、この回を終えて他党の動きを見る。"}</p><button class="btn primary" data-act="sheet" data-k="talks">交渉の画面を開く</button></div>`);
    if (s.cabinetDraft) out.push(`<div class="decide urgent"><b>組閣</b><p>${s.government.pm === "player" ? "首相として閣僚を選ぶ。" : `自党に割り当てられた${s.government.posts.player || 0}つのポストの閣僚を選ぶ。`}</p><button class="btn primary" data-act="sheet" data-k="cabinet">組閣の画面を開く</button></div>`);
    const nu = Sim.schedule.nextUnified(s); if (nu - s.t <= 2 && !s.player.localPlan) out.push(`<div class="decide urgent"><b>統一地方選の擁立が未定</b><p>${Sim.util.dateText(nu)}の統一地方選まであと${nu - s.t}か月。擁立数を決めないと県議・市町村議が0人になる。${nu - s.t === 1 ? "今月が最後の機会で、決めるまで月を締められない。" : ""}</p><button class="btn primary" data-act="sheet" data-k="local">擁立数を決める</button></div>`);
    // 申し入れと採決が同じ法案の判断なら、申し入れを採決カードの中に埋め込んでセットで出す（重複表示しない）
    const votes = Sim.month.pendingVotes(s), voteIds = new Set(votes.map(b => b.id)), embedded = new Map();
    for (const o of s.offers) {
      const anchor = [o.theirBillId, o.billId].find(id => id && voteIds.has(id));
      if (anchor) { if (!embedded.has(anchor)) embedded.set(anchor, []); embedded.get(anchor).push(o); }
      else out.push(offerHTML(o));
    }
    for (const b of votes) out.push(voteHTML(b, embedded.get(b.id) || []));
    return out.length ? `<div class="sec"><div class="sec-h"><h2>決めること</h2><span class="meta">${out.length}件</span></div>${out.join("")}</div>` : "";
  }
  function offerHTML(o, embedded = false) {
    const s = S(), who = esc(UI.text.pn(s, o.from)), bill = id => s.bills.find(b => b.id === id);
    const btns = (y = "受ける", n = "断る") => `<div class="go-row"><button class="btn primary" data-act="offer" data-id="${o.id}" data-k="1">${y}</button><button class="btn" data-act="offer" data-id="${o.id}" data-k="0">${n}</button><span class="mut">期限 ${Sim.util.dateText(o.dueAt)}</span></div>`;
    let t = "";
    if (o.type === "cosponsor") t = `${who}から「${esc(bill(o.billId)?.name)}」の連名の誘い。${o.needPlayer ? "自党が連名しなければ提出要件に届かない。" : ""}受けると採決まで賛成で固定される。`;
    else if (o.type === "trade") t = `${who}から条件付き賛成の申し入れ：「${esc(bill(o.theirBillId)?.name)}」に賛成すれば、自党の「${esc(bill(o.billId)?.name)}」に賛成する。`;
    else if (o.type === "hold") t = `採決で態度を決めていない${who}から：${o.theirBillId ? `「${esc(bill(o.theirBillId)?.name)}」に賛成すれば` : `看板政策（${esc(Data.levers[o.flagshipLever].name)}）の法案に連名すれば`}、自党の「${esc(bill(o.billId)?.name)}」に賛成する。`;
    else if (o.type === "pactRequest") { return `<div class="decide"><b>調整の要求</b><p>${who}から${o.house === "upper" ? "参院選" : "衆院選"}の調整を要求されている。受けると選挙協力で合意し、自党が降りる区の候補が外れる。</p>${enumRow(`自党が降りる区（${o.weDrop.length}区）`, o.weDrop.map(esc))}${enumRow(`相手が降りる区（${o.theyDrop.length}区）`, o.theyDrop.map(esc))}${btns()}</div>`; }
    else if (o.type === "governorNational") { const g = Sim.local.governorInfo(s, o.pref); const rec = g.parties.map(id => esc(UI.text.ps(s, id))).join("・") || "無所属";
      t = `${esc(o.pref)}知事の${esc(o.name)}（人気${o.popularity}、推薦：${rec}、任期満了${Sim.util.dateText(o.termEnd)}）が、国政へ進出したいと表明した。送り出すと知事を辞め、${esc(o.pref)}を地元とする自党の候補者になる（知事の経歴と人気を持つ）。その県の知事の効きは辞めた時点で消え、${Sim.util.dateText(s.t + Data.TUNING.GOV_NAT_ELECTION_IN)}に知事選が行われる。慰留が成功すれば知事にとどまるが、失敗すれば離れて他党から、または無所属で国政へ出ることもある。`;
      return `<div class="decide urgent"><b>知事の国政進出の表明</b><p>${t}</p><div class="go-row"><button class="btn primary" data-act="offer" data-id="${o.id}" data-k="lower">衆院へ送り出す</button><button class="btn primary" data-act="offer" data-id="${o.id}" data-k="upper">参院へ送り出す</button><button class="btn" data-act="offer" data-id="${o.id}" data-k="persuade">知事にとどまるよう慰留する（見込み約${Math.round(Sim.local.persuadeChance(s, o.pref) * 100)}%）</button><span class="mut">期限 ${Sim.util.dateText(o.dueAt)}（過ぎると知事が自分で決める）</span></div></div>`; }
    else if (o.type === "partnerRequest") t = o.kind === "policy" ? `連立相手の${who}から要望：「${esc(Data.levers[o.lever].name)}」を${o.steps > 0 ? "上げる" : "下げる"}閣法を出してほしい。` : `連立相手の${who}から要望：次の予算で${esc(Data.budgetCategories[o.cat].name)}を+${o.pct}%してほしい。`;
    else if (o.type === "localApplication") { const a=(s.player.localApplications||[]).find(x=>x.id===o.appId); t = a ? `${a.pref}${a.role}選挙の公認・推薦申請が来た。認めると擁立・推薦に反映される。` : "公認・推薦申請が来た。"; return `<div class="decide"><b>公認・推薦申請</b><p>${t}</p>${btns("認める","断る")}</div>`; }
    else if (o.type === "scandal") { const m = [...s.player.legislators, ...s.player.candidateList].find(x => x.id === o.personId); const role = { minister: "閣僚", officer: "党役員", member: "議員", partnerMinister: "連立相手の閣僚" }[o.role]; t = `${role}${m ? "の" + esc(m.name) : ""}に不祥事が発覚した。${o.investigated ? "党内調査で事実が確認された。" : ""}対処を選ぶ。離党は一番重い処分の1つで、説明・調査・処分の段階から選べる。`; const acts = Sim.people.scandalActions(o).map(a => `<button class="btn" data-act="offer" data-id="${o.id}" data-k="${a.id}" title="${esc(a.desc)}">${a.label}</button>`).join(""); return `<div class="decide"><b>不祥事</b><p>${t}</p><div class="go-row">${acts}<span class="mut">期限 ${Sim.util.dateText(o.dueAt)}（過ぎると静観になる）</span></div></div>`; }
    else if (o.type === "bloc" || o.type === "merge") t = `${who}から${o.type === "bloc" ? "統一会派" : "合流（自党が吸収する）"}の申し入れ。`;
    else if (o.type === "debt") t = "資金と借入の上限が尽きた。支部か候補者を減らす。";
    else if (o.type === "noConfidence") { t = o.role === "vote" ? "野党が内閣不信任案を出した。自党は連立相手として賛否を決める（賛成すると連立を離脱する）。" : "内閣不信任案が可決された。解散するか、総辞職するかを決める。"; return `<div class="decide urgent"><b>内閣不信任案</b><p>${t}</p>${o.role === "vote" ? btns("賛成する", "反対する") : btns("解散する", "総辞職する")}</div>`; }
    else if (o.type === "windStance") { t = `首相の党（${who}）が衆院を解散することを決めた。解散への賛否を伝える。反対しても解散は行われ、首相の党の好感度が下がる。`; return `<div class="decide"><b>解散</b><p>${t}</p>${btns("解散に賛成", "解散に反対")}</div>`; }
    else if (o.type === "supplementary") { t = `${esc(o.reason)}のための補正予算（${o.amount}兆円、公共事業・地方）を出すか決める。出さないと内閣支持率が下がる。`; return `<div class="decide"><b>補正予算</b><p>${t}</p>${btns("出す", "出さない")}</div>`; }
    if (o.type === "debt") return `<div class="decide urgent"><b>資金不足</b><p>${t}</p>${btns("支部を減らす", "候補者を減らす")}</div>`;
    return embedded ? `<div class="decide-embed"><b>申し入れ（この法案について）</b><p>${t}</p>${btns()}</div>` : `<div class="decide"><b>申し入れ</b><p>${t}</p>${btns()}</div>`;
  }
  // 採決：公約に背くかどうかと、年代の反応だけを出す（賛成・反対の場合分けはしない）
  function voteHTML(b, offers = []) {
    const s = S(), house = b.stage === "second" ? (b.firstHouse === "upper" ? "lower" : "upper") : b.firstHouse || "lower";
    const man = Sim.votes.policyEval(s, { axes: s.player.manifesto, flagship: [] }, b);
    const pledge = man < -.3 ? `<b class="warn">公約に反する法案。賛成すると公約違反になる</b>` : man > .5 ? `<b class="up">公約に沿う法案。反対すると公約に背く</b>` : "公約とは関係が薄い";
    // 年代の反応：自党に近い年代ほど重く数える（10.3 の年代ごとの近さ）
    const me = s.parties.player.axes;
    let w = 0, v = 0;
    for (const g of s.segments) { const k = g.w * g.turnout * Math.max(0, 1 - Sim.util.vecDist(me, g.v) / 130); w += k; v += k * Sim.votes.policyEval(s, { axes: g.v, flagship: [] }, b); }
    const c = w ? v / w : 0;
    const segSplit = enumChips(s.segments.map(g => { const x = Sim.votes.policyEval(s, { axes: g.v, flagship: [] }, b); return `${g.name} ${x > .2 ? "賛成が多い" : x < -.2 ? "反対が多い" : "割れている"}`; }));
    const base = (c > .2 ? `<b class="up">自党に近い年代は賛成が多い</b>` : c < -.2 ? `<b class="warn">自党に近い年代は反対が多い</b>` : "自党に近い年代の意見は割れている") + segSplit;
    return `<div class="decide"><b>採決（${house === "upper" ? "参院" : "衆院"}・${Sim.util.dateText(b.voteAt)}）</b><p>「${esc(b.name)}」（${esc(UI.text.ps(s, b.sponsor))}提出）</p>
     <dl class="vote-kv"><div><dt>見込み</dt><dd>${(() => { const ty = Sim.votes.tally(s, { ...b, playerVote: "yes" }, house, { dry: true }), tn = Sim.votes.tally(s, { ...b, playerVote: "no" }, house, { dry: true }); return ty.passed === tn.passed ? `自党の票に関係なく${ty.passed ? "可決" : "否決"}` : `<b>自党の票で決まる</b>（賛成なら可決、反対なら否決）`; })()}</dd></div><div><dt>公約</dt><dd>${pledge}</dd></div><div><dt>年代の反応</dt><dd>${base}</dd></div></dl>
     ${offers.map(o => offerHTML(o, true)).join("")}
     <div class="go-row">${["yes", "no", "abstain"].map(x => `<button class="btn ${x === "yes" ? "primary" : ""}" data-act="vote" data-id="${b.id}" data-k="${x}">${{ yes: "賛成", no: "反対", abstain: "棄権" }[x]}</button>`).join("")}</div></div>`;
  }
  function memo() {
    const s = S(), P = s.player, out = [], me = s.parties.player;
    const ne = Sim.schedule.nextElection(s);
    if (P.funds < 1000 && !P.loan) out.push({ t: "資金が乏しい。個人寄付は費用0で集められる。", go: "fund" });
    if (P.loan) out.push(Sim.partyFinance.grace(s) ? { t: `借入が${money(P.loan)}円ある。政党交付金を受け取るまでは返済が猶予され、利息も信頼の低下もない。`, go: "fund" } : { t: `借入が${money(P.loan)}円ある。借入のあいだは信頼が毎月下がる。`, go: "repay" });
    const unplaced = P.candidateList.filter(c => !c.district && !c.upperDistrict && !c.upperPr).length;
    if (unplaced && s.schedule.lowerElection - s.t <= 12) out.push({ t: `選挙区に配置していない候補者が${unplaced}人いる。選挙タブで配置する。`, tab: "campaign" });
    if (ne && ne.kind === "local" && ne.t - s.t <= 2 && !P.localPlan) out.unshift({ t: `統一地方選まであと${ne.t - s.t}か月。擁立数を決めないと、地方議員が0人になる。`, go: "localPlan" });
    if (s.schedule.campaignFor) out.push({ t: "この月を締めると、選挙戦（公示・序盤・中盤・終盤・投票）に入る。資金と候補者の配置を整えておく。", tab: "campaign" });
    if (P.legislators.length && !Object.keys(P.officers).length) out.push({ t: "党役員がいない。幹事長などを決めると、選挙と国会で効く。", go: "officers" });
    if (Sim.state.mpCount(me) > 0 && !s.bills.some(b => b.sponsor === "player")) out.push({ t: "自党の法案が審議されていない。看板政策を法案にして出せる。", go: "leverBill" });
    if (P.cohesion < 50) out.push({ t: `結束が${Math.round(P.cohesion)}まで下がった。実力者を役職に起用すると上がる。`, go: "officers" });
    if (!out.length) out.push({ t: "支部と候補者を増やし、次の衆院選に備える。", go: "branch" });
    return out.slice(0, 3);
  }
  function desk() {
    const s = S(), d = V.dispatch || { tag: "報告", lines: [] }, m = memo();
    const cats = CATS.filter(c => c.id !== "gov" || s.government.coalition.includes("player")).filter(c => c.id !== "campaign");
    if (!cats.some(c => c.id === V.cat)) V.cat = "org";
    return `<section class="dispatch ${V.enter ? "enter" : ""}" id="dispatch"><div class="dispatch-h"><span class="tag me">${esc(d.tag)}</span><span>${Sim.util.dateText(s.t)}</span></div>
      ${d.lines.length ? `<p class="dispatch-b">${esc(d.lines[0])}</p>${d.lines.length > 1 ? `<ul>${d.lines.slice(1).map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}` : `<p class="dispatch-b">${esc(Sim.util.dateText(s.t))}になった。</p>`}
      ${d.chips || ""}${s.review && Sim.util.ym(s.t).m === 12 ? `<p><button class="btn" data-act="sheet" data-k="review">${s.review.final ? "総決算" : "年次決算"}を見る</button></p>` : ""}
      <div class="memo"><h3>幹事長メモ</h3>${m.map(x => `<p><span>${esc(x.t)}</span>${x.go && Sim.actions.byId(x.go) ? `<button class="go" data-act="goto" data-id="${x.go}">${esc(Sim.actions.byId(x.go).name)} →</button>` : x.tab ? `<button class="go" data-act="tab" data-k="${x.tab}">選挙タブ →</button>` : ""}</p>`).join("")}</div></section>
     ${decisions()}
     <div class="sec"><div class="sec-h"><h2>行動を選ぶ</h2><span class="meta">${s.ap > 0 ? `あと${s.ap}回` : "今月は終わり"}</span></div>
      <div class="board"><div class="cats" role="tablist">${cats.map((c, i) => `<button class="cat" role="tab" data-act="cat" data-k="${c.id}" aria-selected="${V.cat === c.id}"><span class="k">${i + 1}</span>${c.name}<small>${c.sub}</small></button>`).join("")}</div>
      <div class="acts">${acts()}</div></div>
      <div class="keys"><span><kbd>1</kbd>〜<kbd>6</kbd>分類</span><span><kbd>↑</kbd><kbd>↓</kbd>選択</span><span><kbd>Enter</kbd>実行</span><span><kbd>N</kbd>月を締める</span></div></div>`;
  }
  const visible = () => { const s = S(); const list = Sim.actions.LIST.filter(a => a.cat === V.cat && (!a.show || a.show(s))); return [...list.filter(a => !Sim.actions.lock(s, a)), ...list.filter(a => Sim.actions.lock(s, a))]; };
  function acts() {
    const s = S(), list = visible();
    if (!list.length) return `<div class="empty">この分類で選べる行動はありません。</div>`;
    return list.map(a => {
      const why = Sim.actions.lock(s, a), open = V.sel === a.id, cost = a.cost(s, {});
      const monthsOf = cost ? cost / Math.max(1, Object.values(Sim.partyFinance.monthlyCost(s)).reduce((x, y) => x + y, 0)) : 0;
      const rf = Sim.actions.repeatFactor(s, a.id);
      return `<div class="act ${why ? "locked" : ""} ${open ? "open" : ""}" data-id="${a.id}"><button class="act-row" data-act="sel" data-id="${a.id}" aria-expanded="${open}"><span class="act-n">${esc(a.name)}${a.id === "corporate" ? `<span class="fx ${s.player.acceptCorporate ? "up" : "down"}">いま${s.player.acceptCorporate ? "受けている" : "受けていない"}</span>` : ""}</span><span class="act-c">${cost ? `${money(cost)}<small>円</small>` : "無料"}</span><span class="act-fx">${fxTags(a.id)}${(a.ap ?? 1) === 0 ? `<span class="fx now">枠を使わない</span>` : ""}${a.screen ? `<span class="fx law">画面で選ぶ</span>` : ""}${rf < 1 ? `<span class="fx down">くり返し×${rf}</span>` : ""}</span></button>
       ${open ? `<div class="act-d"><p>${esc(a.desc)}</p>${fxTable(a, rf, cost, monthsOf)}${UI.sheets.inline(a)}<div class="go-row"><button class="stampbtn" data-act="exec" data-id="${a.id}" ${why ? "disabled" : ""}>${a.screen ? "画面を開く" : "実行する"}<small>${cost ? money(cost) + "円" : "無料"}</small></button>${why ? `<span class="why">${esc(why)}</span>` : ""}</div></div>` : ""}</div>`;
    }).join("");
  }
  // 行動の効果のタグ（前の版と同じ見た目：「注目+」「信頼−」）
  function fxTags(id) {
    return (Sim.actions.FX[id] || []).slice(0, 4).map(([l0, v]) => [l0 === "党員" ? Sim.state.memberWord(S()) : l0, v]).map(([l, v]) => { const c = v[0] === "+" ? "up" : v[0] === "−" ? "down" : ""; const sign = c === "up" ? "+" : c === "down" ? "−" : v[0] === "±" ? "±" : ""; return `<span class="fx ${c}">${esc(l.length > 8 ? l.slice(0, 8) : l)}${sign}</span>`; }).join("");
  }
  // 開いた行動の、数値がどれだけ動くかの表
  function fxTable(a, rf, cost, monthsOf) {
    const s = S(), P = s.player, me = s.parties.player, W = Sim.state.memberWord(s), rows = (Sim.actions.FX[a.id] || []).map(([l, v]) => [l === "党員" ? W : l, v]);
    const now = { 支部: `${P.branches}/141`, 候補者: `${P.candidateList.length}人（上限${Sim.campaign.cap(s)}）`, 注目: Math.round(P.attention), 信頼: Math.round(P.trust), "支持率（調査）": (me.pollSupport ?? me.support).toFixed(2) + "%", [W]: fmt(P.members) + "人", 県議: fmt(me.local.prefAssembly) + "人", 借入: money(P.loan) + "円", 資金: money(P.funds) + "円", 結束: Math.round(P.cohesion), 動員力: Math.round(Sim.supporters.mobilization(s)) };
    for (const b of Sim.supporters.held(s)) now[`${Sim.supporters.defOf(b.id).name}基盤`] = Math.round(b.value);
    if (a.id === "dissolve") { const best = Sim.cabinet.dissolveOptions(s).filter(o => o.key !== "none").sort((x, y) => y.credibility - x.credibility)[0]; rows[1] = ["大義", `画面で選ぶ（いちばん根拠が強いのは「${best.name}」根拠${Math.round(best.credibility * 100)}）`]; }
    if (a.id === "leave") { const best = Sim.cabinet.leaveOptions(s, "player").filter(o => o.key !== "none").sort((x, y) => y.credibility - x.credibility)[0]; if (best) rows[1] = ["理由", `画面で選ぶ（いちばん根拠が強いのは「${best.name}」根拠${Math.round(best.credibility * 100)}）`]; }
    if (a.id === "branch") { const cur = Sim.partyFinance.branchTier(s), nx = Sim.partyFinance.branchTier(s, 1); rows[2] = ["毎月の支出", `−${money(nx.cost * (P.branches + 1) - cur.cost * P.branches)}円（${nx.name}：1支部${nx.cost}万円）`]; }
    if (a.id === "branch" || a.id === "tour") { const cur = Sim.partyFinance.branchTier(s); now.支部 = `${P.branches}/141・${cur.name}（党員${fmt(cur.per)}人/支部、1支部${cur.cost}万円/月）`; }
    if (a.id === "fund") { const n = (P.actionHistory.fund || []).filter(t => s.t - t < 3).length; const m = (me.voteForecast ?? me.support) * Data.TUNING.FUNDRAISE_SUPPORT + P.trust * Data.TUNING.FUNDRAISE_TRUST, k = Math.pow(.6, n), fl = Data.TUNING.FUNDRAISE_MIN; rows[0] = ["資金", `+${money(Math.max(fl, m * .7) * k)}〜${money(Math.max(fl, m * 1.3) * k)}円`]; }
    if (a.id === "reportMeeting") { const pv = Sim.actions.meetingPreview(s);
      rows[0] = [`議員の地元の県の地盤（${pv.prefs.length}県）`, `+${pv.ground.toFixed(1)}`];
      rows[1] = ["信頼", `+${pv.trust[0].toFixed(1)}〜${pv.trust[1].toFixed(1)}（議席${pv.seats}）`];
      rows[2] = [W, `+${pv.members[0]}〜${pv.members[1]}人`];
      rows[3] = ["最近の評価", `+${pv.support[0].toFixed(2)}〜${pv.support[1].toFixed(2)}`]; }
    const body = rows.map(([l, v]) => `<div class="row"><span>${esc(l)}${now[l] !== undefined ? `<small class="mut">（いま ${now[l]}）</small>` : ""}</span><span class="${v[0] === "+" ? "up" : v[0] === "−" ? "down" : ""}">${esc(v)}</span></div>`).join("");
    const notes = [];
    if (rf < 1) notes.push(`3か月以内に同じ行動をしたため、効果は×${rf}になる（18.2）。`);
    if (/認知度・最近の評価/.test(rows.map(r => r[0]).join())) notes.push("支持率は直接は動かない。認知度と最近の評価が上がり、浮動層が選び直すときに表れる。");
    if (cost && monthsOf >= .1) notes.push(`費用は毎月の支出の${monthsOf.toFixed(1)}か月分。`);
    return `<div class="info"><b class="k">動く数値</b>${body}${notes.map(t => `<div class="mut" style="font-size:12px;margin-top:3px">${esc(t)}</div>`).join("")}</div>`;
  }
  // 行動を実行する
  function exec(id, args = {}) {
    const s = S(), a = Sim.actions.byId(id);
    // 内閣改造は、実行して組閣の下書きを作ってから組閣画面を開く。
    // 下書きがないまま画面だけ開くと「組閣は終わった。」で閉じられなくなる
    if (a.screen && !args._fromSheet && id !== "reshuffle") { V.sheet = { kind: a.screen, action: id }; UI.c.draw(); return; }
    const before = snap(s);
    const logLen = s.log.length;
    const r = Sim.actions.execute(s, id, args);
    const lines = UI.text.lines(s, s.log.slice(logLen).filter(x => x.type !== "action"));
    V.dispatch = { tag: r.ok ? "行動の結果" : "できなかった", lines: r.ok ? [`${a.name}を行った。`, ...lines] : [r.reason], chips: r.ok ? chips(before, s) : "" };
    V.sel = null; V.enter = true; V.confirmEnd = false;
    if (id === "reshuffle" && r.ok && s.cabinetDraft) V.sheet = { kind: "cabinet", action: id };
    UI.c.bump(); UI.c.save(); UI.c.draw();
    if (!V.sheet) document.getElementById("dispatch")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return r;
  }
  function snap(s) { const P = s.player, me = s.parties.player; return { support: me.pollSupport ?? me.support, trust: P.trust, attention: P.attention, bases: Object.fromEntries(Sim.supporters.held(s).map(b => [b.id, b.value])), funds: P.funds, members: P.members, branches: P.branches, cands: P.candidateList.length, cohesion: P.cohesion, lower: me.lower, upper: me.upperA + me.upperB }; }
  function chips(b, s) {
    const P = s.player, me = s.parties.player;
    const rows = [["support", "支持率（調査）", (me.pollSupport ?? me.support) - b.support, 2, "pt"], ["trust", "信頼", P.trust - b.trust, 1, ""], ["attention", "注目", P.attention - b.attention, 0, ""],
      ...Sim.supporters.held(s).map(x => [`base:${x.id}`, `${Sim.supporters.defOf(x.id).name}基盤`, x.value - (b.bases?.[x.id] || 0), 0, ""]),
      ["members", Sim.state.memberWord(s), P.members - b.members, 0, "人"], ["funds", "資金", P.funds - b.funds, 0, "円"], ["branches", "支部", P.branches - b.branches, 0, ""], ["cands", "候補者", P.candidateList.length - b.cands, 0, "人"], ["cohesion", "結束", P.cohesion - b.cohesion, 0, ""], ["lower", "衆院", me.lower - b.lower, 0, "議席"], ["upper", "参院", me.upperA + me.upperB - b.upper, 0, "議席"]];
    // 資金は万円のまま出さず、1億円以上は億で出す（23章）
    const out = rows.filter(r => Math.abs(r[2]) >= Math.pow(10, -r[3]) / 2).map(([id, l, v, d, u]) => `<span class="chip ${v > 0 ? "up" : "down"}">${l} ${id === "funds" ? money(Math.abs(v)) : Math.abs(v).toLocaleString("ja-JP", { minimumFractionDigits: d, maximumFractionDigits: d })}${u}</span>`).join("");
    return out ? `<div class="chips">${out}</div>` : "";
  }
  function closeMonth() {
    const s = S(), bl = Sim.month.blocker(s);
    if (bl) { V.tab = "desk"; UI.c.draw(); return; }
    if (s.ap > 0 && !V.confirmEnd) { V.confirmEnd = true; UI.c.draw(); clearTimeout(closeMonth.t); closeMonth.t = setTimeout(() => { V.confirmEnd = false; if (V.screen === "game") UI.c.draw(); }, 3500); return; }
    const before = snap(s);
    // 28.9 国政選挙のある月末は、投票の手前で止まり、選挙ターンに入る
    if (!Sim.month.end(s, { interactive: true })) {
      Object.assign(V, { screen: "turn", turnBefore: before, turnNews: UI.text.lines(s, s.log), turnMsg: null, sheet: null, confirmEnd: false, sel: null });
      UI.c.bump(); UI.c.save(); UI.c.draw(); window.scrollTo({ top: 0 }); flip(); return;
    }
    afterMonth(before);
  }
  // 月末の処理が終わったあと（選挙ターンのあとも、ここに来る）
  function afterMonth(before, opts = {}) {
    const s = S();
    // 選挙ターンのあとは、選挙前の出来事（公示で出した月末の報告）と選挙結果を繰り返さず、
    // 選挙の実施より後の出来事だけを出す（28.9）
    const afterTurn = opts.afterElectionTurn && s.lastResults && s.lastResults.length;
    const from = afterTurn && Number.isInteger(s.logAfterElection) ? s.logAfterElection : 0;
    const lines = UI.text.lines(s, s.log.slice(from).filter(x => x.type !== "action"));
    V.dispatch = { tag: afterTurn && lines.length ? "選挙のあとの報告" : "月末の報告", lines: lines.length ? lines : [`${Sim.util.dateText(s.t)}になった。`], chips: before ? chips(before, s) : "" };
    Object.assign(V, { confirmEnd: false, sel: null, enter: true, tab: "desk" });
    UI.c.bump();
    if (s.lastResults && s.lastResults.length) { V.elec = { list: s.lastResults.filter(Boolean), idx: 0 }; V.screen = "election"; }
    if (s.review && Sim.util.ym(s.t).m === 12 && V.screen !== "election") V.sheet = { kind: "review" };
    UI.c.save(); UI.c.draw(); window.scrollTo({ top: 0, behavior: "smooth" });
    if (V.screen !== "election") flip();
  }
  function flip() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const d = Sim.util.ym(S().t), el = document.createElement("div"); el.className = "flip"; el.innerHTML = `<div><small>${d.y}年</small><b>${d.m}月</b></div>`;
    document.body.appendChild(el); setTimeout(() => el.remove(), 1000);
  }
  Object.assign(H, {
    tab(d) { V.tab = d.k; V.confirmEnd = false; UI.c.draw(); window.scrollTo({ top: 0 }); },
    cat(d) { V.cat = d.k; V.sel = null; UI.c.draw(); },
    sel(d) { V.sel = V.sel === d.id ? null : d.id; UI.c.draw(); },
    goto(d) { const a = Sim.actions.byId(d.id); V.tab = "desk"; V.cat = a.cat; V.sel = d.id; UI.c.draw(); document.querySelector(`.act[data-id="${d.id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }); },
    exec(d) { exec(d.id, UI.sheets.inlineArgs(d.id)); },
    close: closeMonth,
    reset() { if (!V.confirmReset) { V.confirmReset = true; UI.c.draw(); setTimeout(() => { V.confirmReset = false; if (V.screen === "game") UI.c.draw(); }, 4000); return; } try { localStorage.removeItem(UI.c.SAVE_KEY); } catch (e) { } UI.c.S = null; V.form = null; V.screen = "setup"; V.confirmReset = false; V.sheet = null; UI.c.draw(); window.scrollTo(0, 0); },

    async sendSave() {
      V.saveSend = { status: "sending" }; UI.c.draw();
      try {
        const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 15000);
        const res = await fetch(SAVE_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, signal: ctl.signal,
          body: JSON.stringify({ save: Sim.state.serialize(S()), appVersion: window.APP_VERSION }) });
        clearTimeout(timer);
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error("send failed");
        V.saveSend = { status: "sent", code: data.code, summary: data.summary };
      } catch (e) { V.saveSend = { status: "error" }; }
      UI.c.draw();
    },
    async deleteSentSave() {
      const code = V.saveSend?.code; if (!code) return;
      try { await fetch(`${SAVE_ENDPOINT}/${encodeURIComponent(code)}`, { method: "DELETE" }); V.saveSend = { status: "deleted" }; }
      catch (e) { V.saveSend = { status: "error" }; }
      UI.c.draw();
    },
    vote(d) { const s = S(), b = s.bills.find(x => x.id === d.id); if (b) b.playerVote = d.k; UI.c.bump(); UI.c.save(); UI.c.draw(); },
    offer(d) { const s = S(); const logLen = s.log.length; Sim.deals.respond(s, d.id, d.k === "1" ? true : d.k === "0" ? false : d.k); const lines = UI.text.lines(s, s.log.slice(logLen)); if (lines.length) V.dispatch = { tag: "決めたこと", lines }; UI.c.bump(); UI.c.save(); UI.c.draw(); },
  });
  UI.game = { html, bar, exec, closeMonth, afterMonth, CATS, visible };
})();
