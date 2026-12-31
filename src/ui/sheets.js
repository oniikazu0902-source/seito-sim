"use strict";

// 重ねて開く画面：法案作成（23.6）、交渉（23.5）、予算（23.7）、連立交渉（23.8, 23.14）、組閣（23.12）、人事（23.11）、地方（23.10）、決算（23.9）
(() => {
  const { esc, fmt, money, V, H, sn, leverText, enumChips, enumRow, AXES, faceSVG, abilityFace, abilityFaceValue, lockIcon } = UI.c;
  const S = () => UI.c.S;
  const sel = (name, opts, cur, extra = "") => extra.includes("multiple") ? UI.c.cselMulti(name, opts, cur) : UI.c.csel(`data-f="${name}"`, opts, cur);
  const F = () => V.sheet.f = V.sheet.f || {};
  const rivalsAlive = () => Sim.state.rivals(S()).filter(id => !S().parties[id].independent);
  // 28.5 選挙協力の設定は、持ちかけたあと・閉じたあとでも残す。再度申請するときに設定し直さなくてよい形。
  // 相手と選挙ごと（共闘は参加党の組み合わせと選挙ごと）に、保存データへ残す
  const pactDrafts = () => { const s = S(); return s.player.pactDrafts = s.player.pactDrafts || {}; };
  const pairDraftKey = (party, house) => `pair:${party}:${house}`;
  const jointDraftKey = (parties, house) => `joint:${[...parties].sort().join(",")}:${house}`;
  function savePactDraft(f) {
    if (!f.party || !f.pactHouse || !(f.negTypes || []).includes("pact")) return;
    const store = pactDrafts();
    const base = { party: f.party, house: f.pactHouse, joint: !!f.joint, jointParties: [...(f.jointParties || [f.party])],
      n: +f.n || undefined, filter: f.pactFilter, incumbent: !!f.pactIncumbent, negTypes: [...(f.negTypes || [])], t: S().t };
    // 相手・選挙を変えた直後は、前の相手の区が残っている。いまの組み合わせで初期化済みのときだけ区を保存する
    if (f.joint) { if (f.jointKey === jointDraftKey(base.jointParties, f.pactHouse) && f.jointRun) store[jointDraftKey(base.jointParties, f.pactHouse)] = { ...base, run: { ...f.jointRun } }; }
    else if (f.pactKey === `${f.party}:${f.pactHouse}` && f.pactThey && f.pactWe) store[pairDraftKey(f.party, f.pactHouse)] = { ...base, theyDrop: [...f.pactThey], weDrop: [...f.pactWe] };
    store.last = base;
    UI.c.save();
  }
  const att = sc => sc >= .15 ? `<span class="fx up">賛成</span>` : sc <= -.15 ? `<span class="fx down">反対</span>` : `<span class="fx">保留</span>`;
  const leverOpts = () => Object.entries(Data.levers).map(([k, d]) => [k, `${d.name}（いま ${leverText(k, S().levers[k].value)}）`]);

  // 行動の行の中に出す小さな入力
  function inline(a) {
    const s = S();
    if (a.needs === "lever") return `<div class="info">${sel("in-lever", leverOpts(), s.parties.player.flagship[0]?.lever)}</div>`;
    if (a.needs === "leverDir") { // 4.8 選ぶ前に、上げる向きと下げる向きの反応（支持率と基盤）を見せる
      const sg = x => (x > 0 ? "+" : "") + x.toFixed(1);
      const opts = Object.entries(Data.levers).map(([k, d]) => { const up = Sim.actions.policyPreview(s, k, 1), dn = Sim.actions.policyPreview(s, k, -1);
        const bs = pv => pv.bases.length ? "・基盤" + pv.bases.map(b => `${b.name}${sg(b.delta)}`).join("、") : "";
        return [k, `${d.name}（いま ${leverText(k, s.levers[k].value)}）上げる：最近の評価${sg(up.support)}${bs(up)}／下げる：最近の評価${sg(dn.support)}${bs(dn)}`]; });
      return `<div class="info">${sel("in-lever", opts, s.parties.player.flagship[0]?.lever)} ${sel("in-dir", [[1, "上げる向き"], [-1, "下げる向き"]], s.parties.player.flagship[0]?.dir || 1)}</div>`; }
    if (a.needs === "adSize") return `<div class="info">${sel("in-size", [[5000, "5,000万円"], [10000, "1億円"], [30000, "3億円"]], 5000)}</div>`;
    if (a.needs === "amendment") return `<div class="info">${sel("in-item", Object.entries(Data.amendments).map(([k, d]) => [k, d.name]), "emergency")}</div>`;
    if (a.needs === "base") { const opts = Data.bases.filter(d => !Sim.supporters.has(s, d.id)).map(d => [d.id, `${d.name}（路線との近さ${Math.round(Sim.supporters.closeness(s.parties.player.axes, d.id) * 100)}・動員力×${d.mob}）`]); return `<div class="info">${sel("in-base", opts, opts[0]?.[0])}</div>`; }
    if (/^district/.test(a.needs || "")) {
      const n = a.needs === "districts3" ? 3 : a.needs === "districts2" ? 2 : 1;
      const list = campaignDistricts();
      const opts = list.map(d => [d.id, `${d.id}（${d.label}）`]);
      return `<div class="info">${[...Array(n)].map((_, i) => sel(`in-d${i}`, opts, opts[i]?.[0])).join(" ")}${a.id === "fundsAlloc" ? sel("in-units", [1, 2, 3].map(u => [u, `${(Sim.campaign.byeOnlyTurn(s) ? Sim.campaign.byeCampaign(s).funds.unitCost : 1000) * u}万円`]), 1) : ""}</div>`;
    }
    return "";
  }
  function campaignDistricts() {
    const s = S(), kind = Sim.electionTurn.mainKind(s);
    // 補欠選挙の区は情勢調査と同じ並びで出す（参院選と同月なら参院の区に足す）
    const byeOpts = () => Sim.electionTurn.pollDistricts(s, true).filter(p => Sim.elections.forecastBye(s).districts.some(d => d.id === p.id))
      .map(p => ({ id: p.id, label: `補欠選挙・${p.name}・${p.status}`, r: p.ratio }));
    if (kind === "bye") return byeOpts();
    if (kind === "upper") {
      const out = Object.entries(Sim.campaign.upperPlacement(s)).map(([id, l]) => ({ id, label: l.map(c => c.name).join("・") }));
      if (s.electionTurn?.kinds?.includes("bye")) for (const o of byeOpts()) if (!out.some(x => x.id === o.id)) out.push(o);
      return out;
    }
    const fc = UI.c.forecast();
    return fc.res.districts.filter(d => d.candidates.some(c => c.party === "player")).map(d => { const me = d.candidates.find(c => c.party === "player"); return { id: d.id, label: me.won ? "優勢" : me.ratio > .85 ? "接戦" : "劣勢", r: me.ratio }; }).sort((a, b) => Math.abs(1 - a.r) - Math.abs(1 - b.r));
  }
  function inlineArgs(id) {
    const g = n => document.querySelector(`[data-f="${n}"]`)?.value;
    const a = Sim.actions.byId(id); if (!a) return {};
    if (a.needs === "lever") return { lever: g("in-lever") };
    if (a.needs === "leverDir") return { lever: g("in-lever"), dir: +g("in-dir") };
    if (a.needs === "adSize") return { size: +g("in-size") };
    if (a.needs === "amendment") return { item: g("in-item") };
    if (a.needs === "base") return { base: g("in-base") };
    if (/^district/.test(a.needs || "")) return { districts: [g("in-d0"), g("in-d1"), g("in-d2")].filter(Boolean), district: g("in-d0"), units: +(g("in-units") || 1) };
    return {};
  }

  function shell(title, body, foot = "", wide = false, closable = true) {
    return `<div class="overlay" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sheet2 ${wide ? "wide" : ""}"><div class="sheet2-h"><h2>${esc(title)}</h2>${closable ? `<button class="btn ghost" data-act="sheetClose">閉じる</button>` : ""}</div><div class="sheet2-b">${body}</div>${foot ? `<div class="sheet2-f">${foot}</div>` : ""}</div></div>`;
  }
  function html() {
    const k = V.sheet.kind;
    return ({ billBuilder, systemBill, negotiate, budget, talks, cabinet, personnel, local, demand, leave, dissolve, review, manifesto, branchPref: () => UI.ground.branchPref(), localPref: () => UI.ground.localPref(), focus: () => UI.ground.focus(), koenkai: () => UI.ground.koenkai(), result: () => UI.election.detailSheet() })[k]?.() || "";
  }

  // 23.6 法案作成
  function billBuilder() {
    const s = S(), f = F();
    f.c1 = f.c1 || s.parties.player.flagship[0]?.lever || "minWage"; f.s1 = f.s1 ?? (s.parties.player.flagship[0]?.dir || 1);
    f.c2 = f.c2 ?? ""; f.s2 = f.s2 ?? 1; f.fund = f.fund || "bonds"; f.fs = f.fs ?? 1; f.inv = f.inv || [];
    const changes = [{ lever: f.c1, steps: +f.s1 }, ...(f.c2 ? [{ lever: f.c2, steps: +f.s2 }] : [])];
    const funding = f.fund === "bonds" ? "bonds" : { lever: f.fund, steps: +f.fs };
    const steps = [[-3, "3段階下げる"], [-2, "2段階下げる"], [-1, "1段階下げる"], [1, "1段階上げる"], [2, "2段階上げる"], [3, "3段階上げる"]];
    const seq0 = s.seq.bill;
    const made = Sim.bills.createCustom(s, changes, funding);
    s.seq.bill = seq0; // 見込みのために作った番号を戻す
    let preview = "";
    if (made.ok) {
      const b = made.bill;
      const rows = rivalsAlive().map(id => { const sc = Sim.votes.score(s, s.parties[id], b); const ev = Sim.deals.evaluate(s, id, { type: "cosponsor", bill: b }); return `<tr><td><span class="dot" style="background:${UI.c.col(s, id)}"></span>${esc(sn(s, id))}</td><td>${s.parties[id].lower}</td><td>${s.parties[id].upperA + s.parties[id].upperB}</td><td>${sc.toFixed(2)} ${att(sc)}</td><td><label><input type="checkbox" data-f="inv" value="${id}" ${f.inv.includes(id) ? "checked" : ""}> 連名に誘う（${Sim.deals.chanceText(ev)}）</label></td></tr>`; }).join("");
      const lo = Sim.votes.tally(s, { ...b, playerVote: "yes" }, "lower", { dry: true }), up = Sim.votes.tally(s, { ...b, playerVote: "yes" }, "upper", { dry: true });
      const req = Sim.bills.requirement(s, Sim.bills.needsBudget(b)), hs = Sim.bills.firstHouse(s, { ...b, cosponsors: f.inv });
      preview = `<div class="info"><b class="k">見込み</b><div class="row"><span>名前</span><span>${esc(b.name)}</span></div>
       <div class="row"><span>財政への影響（年）</span><span>${b.budgetCost >= 0 ? "＋" : "−"}${Math.abs(b.budgetCost).toFixed(1)}兆円${b.funding === "bonds" ? "（国債）" : ""}</span></div>
       <div class="row"><span>5年後の財政の健全度の見込み</span><span>${s.fiscal.health.toFixed(0)} → ${Sim.budget.healthForecast(s, b.budgetCost).toFixed(0)}</span></div>
       <div class="row"><span>提出要件（衆院${req.lower}人・参院${req.upper}人）</span><span>${hs ? `${hs === "lower" ? "衆院" : "参院"}から出せる` : "<b class='warn'>連名が要る</b>"}</span></div>
       <div class="row"><span>票読み（衆院）</span><span>賛成${lo.yes}・反対${lo.no}・保留${lo.abstain}</span></div><div class="row"><span>票読み（参院）</span><span>賛成${up.yes}・反対${up.no}・保留${up.abstain}</span></div>
       <div class="row"><span>公約との一致</span><span>${Sim.votes.policyEval(s, { axes: s.player.manifesto, flagship: [] }, b).toFixed(2)}</span></div></div>
       <table class="ptable"><thead><tr><th>党</th><th>衆</th><th>参</th><th>判定値</th><th>連名</th></tr></thead><tbody>${rows}</tbody></table>`;
    } else preview = `<p class="warn">${esc(made.reason)}</p>`;
    const drafts = (s.player.drafts || []).map((d, i) => `<button class="btn" data-act="loadDraft" data-k="${i}">保存した法案${i + 1}：${esc(d.changes.map(c => Data.levers[c.lever].name).join("・"))}</button>`).join(" ");
    const body = `<p class="note">選べるのは、動かす水準・方向・段階だけ。ベクトルと予算は表から決まる（7.5）。同じ水準は12か月に1回まで。</p>
     <div class="fields"><div class="field"><label>水準1</label>${sel("c1", leverOpts(), f.c1)}${sel("s1", steps, f.s1)}</div>
     <div class="field"><label>水準2（任意）</label>${sel("c2", [["", "なし"], ...leverOpts()], f.c2)}${sel("s2", steps, f.s2)}</div>
     <div class="field"><label>財源（財政が悪くなるとき）</label>${sel("fund", [["bonds", "国債"], ...leverOpts().filter(([k]) => Data.levers[k].budget)], f.fund)}${sel("fs", steps, f.fs)}</div></div>
     ${drafts ? `<div class="info">${drafts}</div>` : ""}${preview}`;
    const a = V.sheet.action || "leverBill", act = Sim.actions.byId(a), why = Sim.actions.lock(s, act);
    const foot = `<button class="btn primary" data-act="billGo" ${!made.ok || why ? "disabled" : ""}>${a === "makeBill" ? "保存する" : "提出する"}</button>${why ? `<span class="why">${esc(why)}</span>` : ""}`;
    return shell(a === "makeBill" ? "法案を作る" : "政策法案を出す", body, foot, true);
  }
  // 選挙制度の法案
  function systemBill() {
    const s = S(), f = F(); f.key = f.key || "pr"; f.inv = f.inv || [];
    const groups = { lower: "衆院", upper: "参院", rules: "国会法" };
    // 分類ごとに切り替えて見せる。使えない法案は分類の中で後ろに回す
    const G = Data.systemBillGenres, inG = g => g.keys.filter(k => Data.systemBills[k]);
    const missing = Object.keys(Data.systemBills).filter(k => !G.some(g => g.keys.includes(k)));
    const genres = missing.length ? [...G, { id: "other", name: "その他", note: "", keys: missing }] : G;
    f.genre = f.genre || (genres.find(g => g.keys.includes(f.key)) || genres[0]).id;
    const cur = genres.find(g => g.id === f.genre) || genres[0];
    const open = k => !Sim.systems.lockReason(s, k);
    const gtabs = `<div class="subs sys-genres" role="tablist">${genres.map(g => { const n = inG(g).filter(open).length; return `<button class="sub" data-act="sysGenre" data-k="${g.id}" aria-pressed="${g.id === cur.id}">${esc(g.name)}<small>${n}</small></button>`; }).join("")}</div><p class="note">${esc(cur.note)}</p>`;
    const keys = inG(cur).sort((a, b) => open(b) - open(a));
    if (!keys.includes(f.key)) f.key = keys.find(open) || keys[0];
    const list = keys.map(k => [k, Data.systemBills[k]]).map(([k, d]) => { const why = Sim.systems.lockReason(s, k); return `<label class="opt ${why ? "locked" : ""}"><input type="radio" name="sys" data-f="key" value="${k}" ${f.key === k ? "checked" : ""} ${why ? "disabled" : ""}> <b>${esc(d.name)}</b>（${groups[d.house]}、制度効果 ${d.e > 0 ? "+" : ""}${d.e}）<small>${esc(d.desc)}${why ? `：${esc(why)}` : ""}</small></label>`; }).join("");
    const seq0 = s.seq.bill; const b = Sim.bills.makeSystemBill(s, "player", f.key); s.seq.bill = seq0;
    const rows = rivalsAlive().map(id => { const sc = Sim.votes.score(s, s.parties[id], b); const ev = Sim.deals.evaluate(s, id, { type: "cosponsor", bill: b }); return `<tr><td>${esc(sn(s, id))}</td><td>${s.parties[id].lower}</td><td>${(Data.systemBills[f.key].house === "upper" ? s.parties[id].upperStance : s.parties[id].stance).toFixed(2)}</td><td>${sc.toFixed(2)} ${att(sc)}</td><td><label><input type="checkbox" data-f="inv" value="${id}" ${f.inv.includes(id) ? "checked" : ""}> 誘う（${Sim.deals.chanceText(ev)}）</label></td></tr>`; }).join("");
    const lo = Sim.votes.tally(s, { ...b, playerVote: "yes" }, "lower", { dry: true });
    // 成立した場合の選挙の見込みを、いまの制度の見込みと並べて出す（選ぶたびに計算し直す）
    const pv = Sim.systems.preview(s, f.key), house = Data.systemBills[f.key].house;
    const sg = n => (n > 0 ? "+" : "") + n;
    const commText = Sim.committees.isSystemKey(f.key) ? `自党の委員長・理事ポストの増減の見込み ${Sim.committees.postDelta(s, f.key, "player") >= 0 ? "+" : ""}${Sim.committees.postDelta(s, f.key, "player").toFixed(2)}。委員会が増えると委員長と理事のポストが増え、減ると所管がまとまる。` : "";
    const fcText = commText || (!pv.applied ? "後から決めた配分方式を優先するため、この法案が成立しても方式は変わらない。"
      : house === "upper" ? `参院選の自党の見込み ${pv.upper.before}議席 → ${pv.upper.after}議席（${sg(pv.upper.after - pv.upper.before)}）。`
      : house === "lower" ? `衆院選の自党の見込み ${pv.lower.before.player}議席（選挙区${pv.lower.before.smd}・比例${pv.lower.before.pr}）→ ${pv.lower.after.player}議席（選挙区${pv.lower.after.smd}・比例${pv.lower.after.pr}、${sg(pv.lower.after.player - pv.lower.before.player)}）。与党（自党を除く）${pv.lower.before.ruling}→${pv.lower.after.ruling}、野党第一党の陣営 ${pv.lower.before.opp}→${pv.lower.after.opp}。`
      : "選挙の議席の見込みは変わらない（国会のルールの変更）。");
    const shapeText = pv.lower.shapeAfter && house === "lower" ? `区割りは${pv.lower.shapeBefore.districts}区・${pv.lower.shapeBefore.min}〜${pv.lower.shapeBefore.max}人区 → ${pv.lower.shapeAfter.districts}区・${pv.lower.shapeAfter.min}〜${pv.lower.shapeAfter.max}人区、比例の層は${pv.lower.shapeAfter.prSeats ? pv.lower.shapeAfter.prSeats + "議席" : "なし"}。` : "";
    const body = `${gtabs}<div class="optlist">${list}</div><div class="info"><b class="k">成立した場合の見込み</b>${esc(fcText + shapeText)}</div><div class="info"><b class="k">票読み（衆院）</b>賛成${lo.yes}・反対${lo.no}・保留${lo.abstain}。制度観（0に近いほど比例重視）と議席の取り方で賛否が決まる（4.3）。</div>
     <table class="ptable"><thead><tr><th>党</th><th>衆</th><th>制度観</th><th>判定値</th><th>連名</th></tr></thead><tbody>${rows}</tbody></table>`;
    const why = Sim.actions.lock(s, Sim.actions.byId("systemBill"));
    return shell("選挙制度の法案を出す", body, `<button class="btn primary" data-act="sysGo" ${why ? "disabled" : ""}>提出する</button>${why ? `<span class="why">${esc(why)}</span>` : ""}`, true);
  }
  // 23.5 交渉
  function negotiate() {
    const s = S(), f = F();
    // 持ちかけたあとの結果は、この画面の中で出す（閉じた先の画面では報告が見えないことがあるため）
    if (f.negResult) {
      const r = f.negResult;
      const body = `<div class="decide ${r.ok ? "" : "urgent"}"><b>${esc(r.title)}</b>${r.lines.map(l => `<p>${esc(l)}</p>`).join("")}</div>`;
      return shell("持ちかけの結果", body, `<button class="btn primary" data-act="sheetClose">閉じる</button><button class="btn" data-act="negBack">条件に戻る</button>`, true);
    }
    // 28.5 前回の選挙協力の設定（相手・対象の選挙・共闘かどうか・おすすめの数・絞り込み）をそのまま出す。
    // 画面を開くときに指定された対象の選挙と内容は、そちらを優先する
    if (!f._pactRestored) { f._pactRestored = true; const last = (s.player.pactDrafts || {}).last;
      if (last && rivalsAlive().includes(last.party)) {
        f.party = f.party || last.party; f.pactHouse = f.pactHouse || last.house;
        if (!f.negTypes && (last.negTypes || []).includes("pact")) f.negTypes = [...last.negTypes];
        f.joint = f.joint ?? !!last.joint; f.jointParties = f.jointParties || [...(last.jointParties || [last.party])];
        f.n = f.n || last.n; f.pactFilter = f.pactFilter || last.filter;
      } }
    f.party = f.party || rivalsAlive()[0]; f.negTypes = f.negTypes || [f.type || "trade"]; const has = t => f.negTypes.includes(t);
    const ours = s.bills.filter(b => b.sponsor === "player"), theirs = s.bills.filter(b => b.sponsor === f.party);
    f.bill = f.bill || ours[0]?.id || ""; f.their = f.their || theirs[0]?.id || "";
    const noSeats = Sim.state.mpCount(s.parties.player) === 0;
    const kokuji = !!(s.electionTurn && !s.electionTurn.done && s.electionTurn.phase === 0);
    if (kokuji) f.negTypes = ["pact"];
    const ALL = [["support", "賛成依頼", "自党の法案に賛成してもらう"], ["cosponsor", "連名の誘い", "自党の法案に連名で加わってもらう（提出要件を満たせる）"], ["trade", "取引（条件付き賛成）", "相手の法案に賛成する代わりに、自党の法案に賛成してもらう"], ["amend", "修正協議", "自党の法案を1段階弱めて、賛成を取りつける"], ["budgetChange", "予算の修正要求", "予算案の分野の配分を変えさせる"], ["pact", "選挙協力", "次の衆院選・参院選で、互いに候補を降ろす"], ["bloc", "統一会派", "国会で同じ会派として動く"], ["merge", "合流（相手を吸収）", "相手の党を吸収する"]];
    const types = ALL.filter(([k]) => kokuji ? k === "pact" : !noSeats || ["cosponsor", "pact"].includes(k));
    let fields = "";
    const fld = (label, control) => `<div class="neg-f"><span>${label}</span>${control}</div>`;
    if (["support", "cosponsor", "trade", "amend"].some(has)) fields += fld("自党の法案", sel("bill", [["", "選ぶ"], ...ours.map(b => [b.id, b.name])], f.bill));
    if (has("trade")) fields += fld("相手の法案（自党が賛成する）", sel("their", [["", "選ぶ"], ...theirs.map(b => [b.id, b.name])], f.their));
    if (has("budgetChange")) { f.cat = f.cat || "social"; f.pct = f.pct ?? 1; fields += fld("予算の分野", sel("cat", Object.entries(Data.budgetCategories).map(([k, c]) => [k, c.name]), f.cat) + " " + sel("pct", [[1, "+1%"], [2, "+2%"], [-1, "−1%"], [-2, "−2%"]], f.pct)); }
    if (has("pact")) {
      const houses = kokuji ? s.electionTurn.kinds.filter(k => k === "lower" || k === "upper") : ["lower", "upper"];
      if (!houses.includes(f.pactHouse)) f.pactHouse = houses.includes(V.campHouse) ? V.campHouse : houses[0];
      const ns = f.pactHouse === "upper" ? [1, 2, 3, 5, 10] : [5, 10, 20, 30];
      if (!ns.includes(+f.n)) f.n = f.pactHouse === "upper" ? 3 : 10;
      fields += fld("対象の選挙", sel("pactHouse", houses.map(h => [h, h === "upper" ? "参院選" : "衆院選"]), f.pactHouse));
      // 28.5 降ろす区を選ぶ。初めはおすすめの組み合わせを入れておく
      const key = `${f.party}:${f.pactHouse}`;
      f.jointParties = (f.jointParties || [f.party]).filter(id => rivalsAlive().includes(id)); if (!f.jointParties.includes(f.party)) f.jointParties.unshift(f.party);
      fields += `<div class="field"><label><input type="checkbox" data-f="joint" ${f.joint ? "checked" : ""}> 3党以上で協議する（共闘）</label><small class="note">左の「相手」で、参加する党を複数選ぶ。区ごとに立てる党を1つ決め、ほかの党は降りる。参加党がすべて受けないと合意しない</small></div>`;
      // 28.5 共闘・選挙協力は、与党間・野党間の枠組みでやることが基本（閣外協力は与党側）
      const mySide = Sim.deals.blocOf(s, "player") === "gov" ? "与党側" : "野党側";
      fields += `<p class="note">選挙協力・共闘は、与党間・野党間の枠組みでやることが基本。自党は${mySide}なので、${mySide}の党とだけ結べる（閣外協力は与党側）。</p>`;
      // 12.4、28.5 共闘の機運の大きさと理由。与党側が強いほど野党の選挙協力・候補者統一がまとまりやすい
      const ky = Sim.deals.kyoto(s);
      fields += `<div class="field"><b>共闘の機運：${ky.label}（${Math.round(ky.momentum * 100)}%）</b>${enumChips([`与党側の衆院議席率 ${Math.round(ky.seatShare * 100)}%`, `与党側の支持率の割合 ${Math.round(ky.supportShare * 100)}%（支持率の合計 ${ky.support.toFixed(1)}%）`, ky.momentum > 0 ? `野党間の選挙協力の判定値 +${ky.pactBonus.toFixed(2)}・協力関係の下限 ${ky.tiesNeed}・候補者統一の確率 +${Math.round(ky.momentum * Data.TUNING.KYOTO_UNIFY_MAX * 100)}%` : "与党側が強くないので、野党間の選挙協力と候補者統一への上乗せはない"].map(esc))}</div>`;
      const crossParties = (f.joint ? f.jointParties : [f.party]).filter(id => !Sim.deals.sameBloc(s, id));
      // 28.5 合意の段階：①基本合意（協力そのもの）→②区の調整（最終合意）。
      // 基本合意は区の損得なしで持ちかけられ、済んでいると区の調整が受けてもらいやすくなる
      const stageParties = f.joint ? f.jointParties : [f.party];
      const basicDone = stageParties.filter(id => Sim.deals.pactBasic(s, id, f.pactHouse));
      const basicChance = stageParties.map(id => `${esc(sn(s, id))} ${Sim.deals.chanceText(Sim.deals.evaluate(s, id, { type: "pactBasic", house: f.pactHouse, incumbent: !!f.pactIncumbent }))}`).join("／");
      const finalDone = stageParties.every(id => Sim.campaign.activePacts(s, false, f.pactHouse).some(pc => pc.party === id));
      fields += `<div class="field"><b>合意の段階</b><p class="note">①基本合意：${basicDone.length === stageParties.length ? "済んでいる。②区の調整はその続きとして受けてもらいやすい。" : `${basicDone.length ? `${basicDone.map(id => esc(sn(s, id))).join("・")}とは済んでいる。` : "まだ。"}区の損得を決める前に、選挙協力そのものへ合意する（見込み：${basicChance}）。`}②区の調整：${finalDone ? "最終合意済み。下で区を選び直して持ちかけ直すこともできる。" : "下で区を選んで最終合意を持ちかける。"}</p>${basicDone.length === stageParties.length ? "" : `<button class="btn sm" data-act="pactBasicGo" ${crossParties.length ? "disabled" : ""}>①基本合意を持ちかける</button>`}</div>`;
      if (crossParties.length) {
        fields += `<p class="note warn-note">反対側なので選挙協力・共闘は結べない。同じ側の党を選ぶ。</p>${enumRow("反対側の党", crossParties.map(id => esc(sn(s, id))))}`;
      } else if (f.joint) {
        const jk = f.jointParties.slice().sort().join(",") + ":" + f.pactHouse;
        const jl = Sim.campaign.jointDistricts(s, f.jointParties, f.pactHouse);
        if (f.jointKey !== jk) {
          const draft = (s.player.pactDrafts || {})[jointDraftKey(f.jointParties, f.pactHouse)];
          if (draft?.run) { // 前回の設定を出す。いま対象でない区・降りられない区・参加していない党は外す
            const byId = Object.fromEntries(jl.map(e => [e.id, e]));
            f.jointRun = Object.fromEntries(Object.entries(draft.run).filter(([id, v]) => byId[id] && (v === "player" || f.jointParties.includes(v)) && !(v !== "player" && byId[id].cannotDrop)));
            f.pactIncumbent = !!draft.incumbent; if (ns.includes(+draft.n)) f.n = +draft.n; f._draftKey = jk;
          } else { f.jointRun = f.jointKey ? Object.fromEntries(Object.entries(f.jointRun || {}).filter(([, v]) => v === "player" || f.jointParties.includes(v))) : {}; f.pactIncumbent = false; f._draftKey = null; }
          f.jointKey = jk; savePactDraft(f);
        }
        // 効く区（全党当選圏でない区）を先に、参加党の差が大きい順。選択で並びは変えない（押した行が飛ばない）
        const jgap = e => { const v = [e.me.votes, ...e.rows.map(r => r.votes)].sort((a, b) => b - a); return v[0] - (v[1] || 0); };
        jl.sort((a, b) => (a.safe - b.safe) || jgap(b) - jgap(a));
        f.pactFilter = ["all", "picked", "effective", "incumbent"].includes(f.pactFilter) ? f.pactFilter : "all";
        const jInc = e => e.meIncumbent || e.rows.some(r => r.incumbent);
        const jShown = jl.filter(e => f.pactFilter === "all" || (f.pactFilter === "picked" ? f.jointRun?.[e.id] : f.pactFilter === "incumbent" ? jInc(e) : !e.safe));
        const tile = e => `<div class="pact-row ${e.safe ? "safe" : ""} ${f.jointRun?.[e.id] ? "picked" : ""}"><div class="pact-main"><b>${esc(e.id)}</b><span class="pact-meta">定数${e.seats}${e.safe ? "・降りなくても全党当選圏" : ""}${e.meIncumbent ? "・自党の現職区" : ""}${e.rows.some(r => r.incumbent) ? "・参加党の現職区" : ""}${e.lockedPersons?.length ? `・<span class="lock-mark">${lockIcon(true)}ロック中</span>` : ""}</span>${e.lockedPersons?.length ? `<button class="btn sm ghost" data-act="pactUnlock" data-id="${esc(e.id)}" title="${esc(e.lockedPersons.map(x => x.name).join("・"))}の選挙区の固定を外す">${lockIcon(false)}ロックを解除</button>` : ""}</div><div class="pact-j-b">${[["player", "自党", e.me], ...e.rows.map(r => [r.party, sn(s, r.party), r])].map(([id, nm, c]) => { const dis = id !== "player" && e.cannotDrop; return `<button class="pact-choice ${f.jointRun?.[e.id] === id ? "on" : ""}" data-act="jointPick" data-k="${esc(id)}" data-id="${esc(e.id)}" ${dis ? `disabled title="${e.meIncumbent ? "現職の区は降りられない" : "ロック中（解除すると選べる）"}"` : ""} aria-pressed="${f.jointRun?.[e.id] === id}"><b>${esc(nm)}が立つ</b><small>${esc(c.name)} ${(c.share * 100).toFixed(1)}%・${c.rank}位${c.won ? "・当選見込み" : ""}</small></button>`; }).join("")}</div></div>`;
        const jFilters = [["all", `すべて（${jl.length}）`], ["effective", `一本化が効く区（${jl.filter(e => !e.safe).length}）`], ["incumbent", `現職区（${jl.filter(jInc).length}）`], ["picked", `選択中（${Object.keys(f.jointRun || {}).length}）`]].map(([k, label]) => `<button class="pact-filter ${f.pactFilter === k ? "on" : ""}" data-act="pactFilter" data-k="${k}" aria-pressed="${f.pactFilter === k}">${label}</button>`).join("");
        // 28.5 区を選んでいるあいだ、受けてもらえる見込みは固定バーで常に見える形にする。
        // 「おすすめで選び直す」「現職不可侵を要求する」「空にする」は固定しない行に置く
        const jChance = f.jointParties.map(id => { const run = f.jointRun || {}; const ev = Sim.deals.evaluate(s, id, { type: "pact", house: f.pactHouse, incumbent: !!f.pactIncumbent, weDrop: Object.keys(run).filter(k => run[k] === id), theyDrop: Object.keys(run).filter(k => run[k] !== id) }); return `${esc(sn(s, id))} ${Sim.deals.chanceText(ev)}`; }).join("／");
        fields += `<div class="pact-pick"><div class="pact-suggest"><span class="note">おすすめの数</span>${sel("n", ns.map(n => [n, n + "区"]), f.n)}<button class="btn sm" data-act="jointSuggest">おすすめで選び直す</button><button class="btn sm" data-act="jointIncumbent" title="自党の現職区は自党、参加党の現職区はその党が立つ組み合わせを、今の選択に加える（今まで選んだ区は残る）">現職不可侵を要求する</button><button class="btn sm ghost" data-act="jointClear">空にする</button></div><div class="pact-bar"><b>立てる党を選ぶ：${Object.keys(f.jointRun || {}).length}区</b><span class="pact-chance">見込み：<b>${jChance}</b></span>${f.pactIncumbent ? `<span class="note">現職不可侵で要求中</span>` : ""}</div>
          ${f._draftKey === jk ? `<p class="note">前回の設定をそのまま出している。直して持ちかけ直せる。</p>` : ""}
          <p class="note">1区につき立てる党を1つ押す。ほかの参加党は降りる。もう一度押すと外れる。選ばない区は今のまま。「現職不可侵を要求する」を押すと、自党の現職区は自党、参加党の現職区はその党が立つ組み合わせが、今の選択に加わる（今まで選んだ区は残る）。ロック中の区はその場で解除できる。</p>
          <div class="pact-filters">${jFilters}</div><div class="pact-rows">${jShown.length ? jShown.map(tile).join("") : `<p class="note">${jl.length ? "この絞り込みに合う区がない。" : "自党と参加党の両方が候補を立てている区がない。"}</p>`}</div></div>`;
      } else {
      const incoming = s.offers.find(o => o.type === "pactRequest" && o.from === f.party && o.house === f.pactHouse);
      const list = Sim.campaign.pactDistricts(s, f.party, f.pactHouse);
      if (f.pactKey !== key) {
        const draft = (s.player.pactDrafts || {})[pairDraftKey(f.party, f.pactHouse)];
        if (draft) { // 前回の設定を出す。いま対象でない区と、自党が降りられない区は外す
          const ids = new Set(list.map(x => x.id)), noDrop = new Set(list.filter(x => x.cannotDrop).map(x => x.id));
          f.pactWe = [...new Set(draft.weDrop || [])].filter(id => ids.has(id) && !noDrop.has(id));
          f.pactThey = [...new Set(draft.theyDrop || [])].filter(id => ids.has(id) && !f.pactWe.includes(id));
          f.pactIncumbent = !!draft.incumbent; if (ns.includes(+draft.n)) f.n = +draft.n; f._draftKey = key;
        } else { const sg = incoming || Sim.campaign.suggestPact(s, f.party, +f.n, f.pactHouse); f.pactThey = [...sg.theyDrop]; f.pactWe = [...sg.weDrop]; f.pactIncumbent = false; f._draftKey = null; }
        f.pactKey = key; savePactDraft(f);
      }
      // 同じ区を2つの一覧に重ねず、1区1行で両方向を選ぶ。効く区を先に並べ、選択で並びは変えない
      const score = x => (x.safe ? 0 : 2) + (x.meWinsIfTheyDrop || x.thWinsIfWeDrop ? 1 : 0);
      list.sort((a, b) => score(b) - score(a) || Math.abs(b.meVotes - b.thVotes) - Math.abs(a.meVotes - a.thVotes));
      f.pactFilter = ["all", "picked", "effective", "incumbent"].includes(f.pactFilter) ? f.pactFilter : "all";
      const picked = x => f.pactThey.includes(x.id) || f.pactWe.includes(x.id);
      const shown = list.filter(x => f.pactFilter === "all" || (f.pactFilter === "picked" ? picked(x) : f.pactFilter === "incumbent" ? (x.meIncumbent || x.thIncumbent) : !x.safe && (x.meWinsIfTheyDrop || x.thWinsIfWeDrop)));
      const filters = [["all", `すべて（${list.length}）`], ["effective", `一本化で勝てる区（${list.filter(x => !x.safe && (x.meWinsIfTheyDrop || x.thWinsIfWeDrop)).length}）`], ["incumbent", `現職区（${list.filter(x => x.meIncumbent || x.thIncumbent).length}）`], ["picked", `選択中（${f.pactThey.length + f.pactWe.length}）`]].map(([k, label]) => `<button class="pact-filter ${f.pactFilter === k ? "on" : ""}" data-act="pactFilter" data-k="${k}" aria-pressed="${f.pactFilter === k}">${label}</button>`).join("");
      const row = x => { const they = f.pactThey.includes(x.id), we = f.pactWe.includes(x.id);
        const tags = [x.safe ? "降りなくても両党当選圏" : "", x.meIncumbent ? "自党の現職区" : "", x.thIncumbent ? "相手の現職区" : "", x.meWinsIfTheyDrop ? "一本化で自党が勝てる" : "", x.thWinsIfWeDrop ? "一本化で相手が勝てる" : "", x.lockedPersons?.length ? `<span class="lock-mark">${lockIcon(true)}ロック中</span>` : "", incoming?.weDrop.includes(x.id) ? "要求されている" : ""].filter(Boolean).join("・");
        return `<div class="pact-row ${x.safe ? "safe" : ""} ${they || we ? "picked" : ""}"><div class="pact-main"><b>${esc(x.id)}</b><span class="pact-meta">定数${x.seats}　自党 ${esc(x.me)} ${(x.meShare * 100).toFixed(1)}%・${x.meRank}位　${esc(sn(s, f.party))} ${esc(x.th)} ${(x.thShare * 100).toFixed(1)}%・${x.thRank}位</span><span class="pact-tags">${tags}</span>${x.lockedPersons?.length ? `<button class="btn sm ghost" data-act="pactUnlock" data-id="${esc(x.id)}" title="${esc(x.lockedPersons.map(y => y.name).join("・"))}の選挙区の固定を外す">${lockIcon(false)}ロックを解除</button>` : ""}</div>
          <div class="pact-choices"><button class="pact-choice they ${they ? "on" : ""}" data-act="pactToggle" data-k="they" data-id="${esc(x.id)}" aria-pressed="${they}">調整を要求する</button><button class="pact-choice we ${we ? "on" : ""}" data-act="pactToggle" data-k="we" data-id="${esc(x.id)}" ${x.cannotDrop ? `disabled title="${x.meIncumbent ? "現職の区は降りられない" : "ロック中（解除すると選べる）"}"` : ""} aria-pressed="${we}">自党が降りる</button></div></div>`; };
      const diff = f.pactThey.length - f.pactWe.length;
      // 28.5 区を選んでいるあいだ、受けてもらえる見込み（理由つき）は固定バーで常に見える形にする。
      // 「おすすめで選び直す」「現職不可侵を要求する」「空にする」は固定しない行に置く
      const pactEv = Sim.deals.evaluate(s, f.party, { type: "pact", house: f.pactHouse, theyDrop: f.pactThey, weDrop: f.pactWe, incumbent: !!f.pactIncumbent });
      fields += `<div class="pact-pick"><div class="pact-suggest"><span class="note">おすすめの数</span>${sel("n", ns.map(n => [n, n + "区ずつ"]), f.n)}<button class="btn sm" data-act="pactSuggest">おすすめで選び直す</button><button class="btn sm" data-act="pactIncumbent" title="自党の現職区では相手に降りてもらい、相手の現職区では自党が降りる組み合わせを、今の選択に加える（今まで選んだ区は残る）">現職不可侵を要求する</button><button class="btn sm ghost" data-act="pactClear">空にする</button></div><div class="pact-bar"><b>調整を要求する ${f.pactThey.length}区</b><b>自党が降りる ${f.pactWe.length}区</b>${diff ? `<span class="warn-note">${diff > 0 ? `相手に${diff}区多く求めている` : `自党が${-diff}区多く譲っている`}</span>` : `<span class="note">同じ数</span>`}<span class="pact-chance">見込み：<b>${Sim.deals.chanceText(pactEv)}</b>${pactEv.reasons?.length ? enumChips(pactEv.reasons.map(esc)) : ""}</span>${f.pactIncumbent ? `<span class="note">現職不可侵で要求中</span>` : ""}</div>
        ${f._draftKey === key ? `<p class="note">前回の設定をそのまま出している。直して持ちかけ直せる。</p>` : ""}
        ${incoming ? `<p class="note warn-note">${esc(sn(s, f.party))}から調整を要求されている区には「要求されている」と出す。本部の申し入れでそのまま受けられる。ここでは区を直して持ちかけ直せる。</p>${enumRow(`要求されている：自党が降りる区（${incoming.weDrop.length}区）`, incoming.weDrop.map(esc))}${enumRow(`相手が降りる区（${incoming.theyDrop.length}区）`, incoming.theyDrop.map(esc))}` : ""}
        ${enumRow("区の選び方", ["区ごとに「調整を要求する」か「自党が降りる」を1つ押す", "もう一度押すと外れる", "相手が勝つ見込みの区で調整を要求すると、相手は議席を失うので受けにくい", "「現職不可侵を要求する」を押すと、自党の現職区では相手に降りてもらい、相手の現職区では自党が降りる組み合わせが今の選択に加わる（今まで選んだ区は残る）", "ロック中の区は自党が降りる側に入らないので、その場で「ロックを解除」してから押し直す"])}
        <div class="pact-filters">${filters}</div><div class="pact-rows">${shown.length ? shown.map(row).join("") : `<p class="note">${list.length ? "この絞り込みに合う区がない。" : `自党と${esc(sn(s, f.party))}の両方が候補を立てている区がない。`}</p>`}</div></div>`;
      }
    }
    const bill = s.bills.find(b => b.id === f.bill);
    const mk = type => { const o = { type, party: f.party, billId: f.bill || null, theirBillId: f.their || null, cat: f.cat, pct: +f.pct, n: +f.n, house: f.pactHouse, ...(type === "pact" ? { theyDrop: f.pactThey || [], weDrop: f.pactWe || [], incumbent: !!f.pactIncumbent } : {}) };
      if (type === "amend" && bill) { o.changes = bill.changes.map(c => ({ ...c, steps: Math.abs(c.steps) > 1 ? c.steps - Math.sign(c.steps) : c.steps }));
        if (bill.funding === "bonds" && Sim.bills.budgetCost(o.changes) < 0) { const fk = Object.keys(Data.levers).find(k => Data.levers[k].budget > 0 && !o.changes.some(c => c.lever === k));
          if (fk) o.changes = [...o.changes, { lever: fk, steps: 1, funding: true }]; } } return o; };
    const ok = f.negTypes.length && (!["support", "cosponsor", "amend"].some(has) || bill) && (!has("budgetChange") || s.budget?.bill);
    const jointOn = () => f.joint && has("pact");
    const pairOffer = (t, party) => ({ ...mk(t), party, bill, theirBill: s.bills.find(b => b.id === f.their) });
    const evs = ok ? f.negTypes.flatMap(t => jointOn() && t === "pact"
      ? (f.jointParties || [f.party]).map(id => { const run = f.jointRun || {}; return { t, label: sn(s, id), ev: Sim.deals.evaluate(s, id, { ...pairOffer(t, id), weDrop: Object.keys(run).filter(k => run[k] === id), theyDrop: Object.keys(run).filter(k => run[k] !== id) }) }; })
      : [{ t, ev: Sim.deals.evaluate(s, f.party, pairOffer(t, f.party)) }]) : [];
    const p = s.parties[f.party];
    const fav = Sim.state.favorability(s, p);
    const partyList = rivalsAlive().sort((a, b) => Sim.state.mpCount(s.parties[b]) - Sim.state.mpCount(s.parties[a])).map(id => { const q = s.parties[id], fv = Sim.state.favorability(s, q);
      const side = s.government.coalition.includes(id) ? "与党" : s.government.outside?.includes(id) ? "閣外協力" : "野党";
      // 公示段階（選挙協力だけ）と共闘の参加党選びでは、反対側の党を選べない。共闘に既に入っている反対側の党は、外すために押せる
      const dis = has("pact") && !Sim.deals.sameBloc(s, id) && (kokuji || (jointOn() && !(f.jointParties || []).includes(id)));
      return `<button class="neg-party ${id === f.party || (jointOn() && (f.jointParties || []).includes(id)) ? "on" : ""}" data-act="negParty" data-k="${id}" aria-pressed="${id === f.party || (jointOn() && (f.jointParties || []).includes(id))}" ${dis ? `disabled title="反対側なので選挙協力・共闘は結べない"` : ""} style="--pc:${UI.c.col(s, id)}"><b>${esc(sn(s, id))}</b><small>衆${q.lower}・参${q.upperA + q.upperB}・${side}</small><i title="好感度 ${fv}"><em style="width:${Math.max(0, Math.min(100, fv))}%"></em></i></button>`; }).join("");
    const typeList = types.map(([k, t, d]) => `<button class="neg-type ${has(k) ? "on" : ""}" data-act="negType" data-k="${k}" aria-pressed="${has(k)}"><span class="box">${has(k) ? "✓" : ""}</span><b>${t}</b><small>${d}</small></button>`).join("");
    const chances = evs.map(({ t, ev, label }) => `<div class="row"><span>${esc(label || ALL.find(x => x[0] === t)[1])}${t === "pact" && ev.reasons?.length ? `<br><small class="note">${ev.reasons.map(esc).join("／")}</small>` : ""}</span><span><b>${Sim.deals.chanceText(ev)}</b></span></div>`).join("");
    const body = `<div class="neg">
      <section class="neg-col"><h3><span class="n">1</span>相手</h3><div class="neg-parties">${partyList}</div></section>
      <section class="neg-col"><h3><span class="n">2</span>持ちかける内容<small>（複数選べる）</small></h3><div class="neg-types">${typeList}</div>
        ${fields ? `<h3><span class="n">3</span>条件</h3><div class="neg-fields">${fields}</div>` : ""}</section>
      <section class="neg-col neg-side"><h3>${esc(p.name)}</h3>
        <div class="info"><div class="row"><span>好感度</span><span>${fav}</span></div><div class="row"><span>自党への信用</span><span>${p.trustInUs.toFixed(2)}</span></div><div class="row"><span>協力関係</span><span>${Math.round(s.player.ties[f.party] || 0)}</span></div></div>
        <h3>受けてもらえる見込み</h3>
        <div class="info">${chances || `<p class="note">${!f.negTypes.length ? "内容を選ぶと、見込みが出る。" : "条件の法案を選ぶと、見込みが出る。"}</p>`}</div>
        ${has("trade") ? `<p class="note warn-note">取引に応じると、相手の法案に賛成する約束になる。破ると、その党の好感度−20、各党の自党への信用が下がる。</p>` : ""}</section></div>`;
    const why = Sim.actions.lock(s, Sim.actions.byId("negotiate"), kokuji ? { items: [{ type: "pact" }] } : undefined);
    const pactCross = has("pact") && (jointOn() ? (f.jointParties || [f.party]) : [f.party]).some(id => !Sim.deals.sameBloc(s, id));
    const need = why || (!f.negTypes.length ? "内容を1つ以上選ぶ" : pactCross ? "選挙協力・共闘は同じ側（与党間・野党間）の党とだけ結べる" : f.joint && has("pact") && !Object.keys(f.jointRun || {}).length ? "立てる党を決めた区がない" : !ok ? (has("budgetChange") && !s.budget?.bill ? "予算案がまだ出ていない" : "自党の法案を選ぶ") : "");
    return shell(kokuji ? "選挙協力を持ちかける（公示段階）" : "他党と交渉する", (kokuji ? `<p class="note">公示段階では、候補を確定する前に選挙協力だけ持ちかけられる。行動枠は使わない。合意すると、互いに降りる選挙区の候補が外れる（現職の区は降ろせない）。</p>` : "") + body, `<button class="btn primary" data-act="negGo" ${why || !ok || pactCross ? "disabled" : ""}>${esc(sn(s, f.party))}に持ちかける</button>${need ? `<span class="why">${esc(need)}</span>` : ""}`, true);
  }

  // 公約の修正：5軸のつまみで調整し、今の党と自党に近い年代の位置を目印に出す
  function manifesto() {
    const s = S(), f = F(); f.mf = f.mf || [...s.player.manifesto];
    const me = s.parties.player.axes; let w = 0; const seg = [0,0,0,0,0];
    for (const g of s.segments) { const k = g.w * g.turnout * Math.max(0, 1 - Sim.util.vecDist(me, g.v) / 130); w += k; for (let i=0;i<5;i++) seg[i] += k * g.v[i]; }
    const sup = seg.map((x,i) => w ? x / w : me[i]);
    const moved = Sim.util.vecDist(s.player.manifesto, f.mf) / Math.sqrt(5);
    const pv = Sim.actions.manifestoPreview(s, f.mf); const trustLoss = pv.trustLoss;
    const mark = (v, label, color) => `<span title="${label} ${Math.round(v)}" style="position:absolute;left:${v}%;top:-3px;width:3px;height:14px;background:${color};transform:translateX(-50%)"></span>`;
    const rows = AXES.map((a,i) => `<div class="axis"><b>${a.name}</b><div class="poles"><span>${a.lo}</span><span>${a.hi}</span></div>
      <div style="position:relative;height:8px;margin:2px 0"><span style="position:absolute;left:0;right:0;top:3px;height:2px;background:var(--paper-3)"></span>${mark(me[i],"今の党","var(--me-text)")}${mark(sup[i],"自党に近い年代","var(--up)")}</div>
      <input type="range" min="0" max="100" step="1" value="${f.mf[i]}" data-f="mf-${i}" aria-label="${a.name}">
      <div class="mut">公約 ${Math.round(s.player.manifesto[i])} → ${Math.round(f.mf[i])}　<span style="color:var(--me-text)">■今の党 ${Math.round(me[i])}</span>　<span style="color:var(--up)">■自党に近い年代 ${Math.round(sup[i])}</span></div></div>`).join("");
    const body = `<p class="note">つまみで公約の位置を決める。赤い目印が今の党、緑の目印が自党に近い年代の位置（近い年代ほど重く数えた位置）。</p><div class="axes">${rows}</div>
      <div class="info"><div class="row"><span>変える幅</span><span>${moved.toFixed(1)}</span></div><div class="row"><span>信頼の低下</span><span>−${trustLoss.toFixed(1)}</span></div><div class="row"><span>ぶれ（新しい公約と今の路線）</span><span>${pv.drift.toFixed(1)}</span></div></div>
      ${pv.segs.map(x => enumRow(x.name, [`最近の評価 ${x.recent >= 0 ? "+" : ""}${x.recent.toFixed(2)}`, `固定層が浮動層へ戻る割合 ${Math.round(x.fixedLeave * 100)}%`])).join("")}
      ${pv.bases.length ? pv.bases.map(b => enumRow(`基盤：${b.name}`, [`関係 ${b.delta >= 0 ? "+" : ""}${b.delta.toFixed(1)}`])).join("") : ""}`;
    const why = Sim.actions.lock(s, Sim.actions.byId("reviseManifesto"));
    return shell("公約を修正する", body, `<button class="btn primary" data-act="manifestoGo" ${why || moved < 1 ? "disabled" : ""}>この公約にする</button>${why ? `<span class="why">${esc(why)}</span>` : moved < 1 ? `<span class="why">公約をほとんど変えていない</span>` : ""}`, true);
  }
  // 23.7 予算
  function budget() {
    const s = S(), B = s.budget, f = F(); f.d = f.d || { ...B.draft };
    const fake = { kind: "budget", draft: f.d, changes: [], vector: [50, 50, 50, 50, 50], weights: [0, 0, 0, 0, 0], cosponsors: [], sponsor: "player" };
    const rows = Object.entries(Data.budgetCategories).map(([k, c]) => `<div class="axis"><b>${c.name}</b><div class="poles"><span>−5%</span><span>${s.fiscal.spend[k].toFixed(1)}兆円 → ${(s.fiscal.spend[k] * (1 + f.d[k] / 100)).toFixed(1)}兆円（${f.d[k] > 0 ? "+" : ""}${f.d[k]}%）</span><span>+5%</span></div><input type="range" min="-5" max="5" step="1" value="${f.d[k]}" data-f="b-${k}"></div>`).join("");
    const delta = Object.entries(f.d).reduce((a, [k, v]) => a + s.fiscal.spend[k] * v / 100, 0);
    const pr = rivalsAlive().map(id => { const sc = Sim.votes.score(s, s.parties[id], fake); return `<tr><td>${esc(sn(s, id))}${s.government.coalition.includes(id) ? "（与党）" : ""}</td><td>${s.parties[id].lower}</td><td>${sc.toFixed(2)} ${att(sc)}</td></tr>`; }).join("");
    const fx = { ...s.fiscal, spend: { ...s.fiscal.spend } }; for (const [k, v] of Object.entries(f.d)) fx.spend[k] *= 1 + v / 100;
    const body = `<p class="note">決められるのは4分野の前年比（±5%）。防衛、地方交付税、国債費、その他は自動で決まる（8.2）。</p><div class="axes">${rows}</div>
     <div class="info"><div class="row"><span>歳出の増減</span><span>${delta >= 0 ? "+" : "−"}${Math.abs(delta).toFixed(1)}兆円</span></div><div class="row"><span>財政の健全度</span><span>${s.fiscal.health.toFixed(0)} → ${Sim.budget.health(fx).toFixed(0)}</span></div></div>
     <table class="ptable"><thead><tr><th>党</th><th>衆</th><th>判定値</th></tr></thead><tbody>${pr}</tbody></table>`;
    return shell(`${B.fy}年度予算案`, body, `<button class="btn primary" data-act="budgetGo">この案にする</button><span class="mut">1月に国会に出される</span>`, true);
  }
  // 23.8 / 23.14 連立交渉
  function talks() {
    const s = S(), t = s.talks; if (!t) return shell("連立交渉", "<p>交渉は終わった。</p>");
    const f = F(); const maj = Sim.cabinet.majority(s);
    const seatsRow = Sim.state.alive(s).filter(id => s.parties[id].lower > 0).sort((a, b) => s.parties[b].lower - s.parties[a].lower).map(id => `<span class="${id === "player" ? "me" : ""}"><i style="background:${UI.c.col(s, id)}"></i>${esc(sn(s, id))} ${s.parties[id].lower}</span>`).join("");
    let offer = "";
    if (t.offer) {
      const o = t.offer;
      f.posts = f.posts ?? (o.posts.player || 0); f.want = f.want || []; f.addLever = f.addLever || ""; f.addTarget = f.addTarget ?? ""; f.drop = f.drop || ""; f.wantCommitteeChairs = f.wantCommitteeChairs ?? (o.wantCommitteeChairs || 0);
      const fair = s.parties.player.lower / Math.max(1, Sim.cabinet.coalitionSeats(s, o.members)) * 18;
      const counter = { posts: +f.posts, wantPosts: f.want, wantCommitteeChairs: +f.wantCommitteeChairs || 0, addAgreements: f.addLever ? [{ lever: f.addLever, target: +f.addTarget || Sim.votes.snap(f.addLever, Sim.votes.ideal(s.parties.player.axes, f.addLever, s.parties.player.flagship)) }] : [], dropAgreement: f.drop ? +f.drop : 0, outside: !!f.outside };
      const full = { ...o, posts: { ...o.posts, player: counter.outside ? 0 : counter.posts }, agreements: [...o.agreements, ...counter.addAgreements.map(a => ({ ...a, by: "player" }))], wantPosts: counter.wantPosts, wantCommitteeChairs: counter.wantCommitteeChairs, outside: counter.outside ? ["player"] : [] };
      const ev = Sim.cabinet.evalCounter(s, full);
      offer = `<div class="decide urgent"><b>${esc(UI.text.pn(s, o.pm))}からの条件</b>
        <p>首相は${esc(sn(s, o.pm))}。自党のポスト ${o.posts.player || 0}。</p>${enumRow(`連立（衆院${Sim.cabinet.coalitionSeats(s, o.members)}議席）`, o.members.map(id => esc(sn(s, id))))}${enumRow("政策合意", o.agreements.map(a => `${esc(Data.levers[a.lever].name)}を${leverText(a.lever, a.target)}に`))}
        <p class="mut">${o.need ? "自党が抜けると、連立は過半数を割る（交渉は強く出られる）。" : "自党がいなくても連立は成り立つ。"}議席に見合うポストの数は約${fair.toFixed(1)}。</p>
        <div class="go-row"><button class="btn primary" data-act="talksAccept">この条件で受ける</button></div>
        <div class="fields"><div class="field"><label>求めるポストの数</label>${sel("posts", [...Array(Math.max(2, Math.ceil(fair * 2)) + 1)].map((_, i) => [i, i]), f.posts)}</div>
         <div class="field"><label>求める役職</label>${sel("want", Sim.cabinet.NONPM.map(k => [k, Sim.cabinet.POSTS[k].name]), f.want, "multiple")}</div>
         <div class="field"><label>求める委員長ポストの数（衆参それぞれ）</label>${sel("wantCommitteeChairs", [0,1,2,3,4,5].map(i => [i, i]), f.wantCommitteeChairs)}</div>
         <div class="field"><label>加える政策合意</label>${sel("addLever", [["", "なし"], ...leverOpts()], f.addLever)}</div>
         <div class="field"><label>相手の合意を外す</label>${sel("drop", [["", "外さない"], ...o.agreements.map((a, i) => [i + 1, Data.levers[a.lever].name])], f.drop)}</div>
         <div class="field"><label><input type="checkbox" data-f="outside" ${f.outside ? "checked" : ""}> 閣外協力にする</label></div></div>
        <div class="go-row"><button class="btn" data-act="talksCounter" ${t.left <= 0 ? "disabled" : ""}>この条件を返す（残り${t.left}回）</button><span>相手が受ける見込み：<b>${ev.V >= .5 ? faceSVG(0)+" かなり受けそう" : ev.accept ? faceSVG(1)+" 受けそう" : ev.V > .2 ? faceSVG(2)+" 五分" : ev.V > 0 ? faceSVG(3)+" 断りそう" : faceSVG(4)+" まず無理"}</b></span></div></div>`;
    }
    // 自党の提案
    f.members = f.members || ["player"]; f.pm = f.pm || "player"; f.ag = f.ag || s.parties.player.flagship.map(x => x.lever).slice(0, 2);
    const plan = { pm: f.pm, members: [...new Set(["player", ...f.members])], agreements: f.ag.map(l => ({ lever: l, target: s.parties.player.flagship.find(x => x.lever === l)?.target ?? Sim.votes.snap(l, Sim.votes.idealPlain(s.parties.player.axes, l)) })), outside: [] };
    const ev = Sim.cabinet.evaluatePlan(s, plan);
    const cands = Sim.state.alive(s).filter(id => id !== "player" && s.parties[id].lower > 0 && !s.parties[id].independent);
    const own = `<div class="sec"><div class="sec-h"><h3>自党から提案する</h3><span class="meta">合計${ev.seats}／過半数${ev.majority}</span></div>
      <div class="optlist">${cands.map(id => `<label class="opt"><input type="checkbox" data-f="members" value="${id}" ${plan.members.includes(id) ? "checked" : ""}> ${esc(s.parties[id].name)}（${s.parties[id].lower}） <small class="talk-ev">${plan.members.includes(id) ? `受け入れ ${ev.res[id] >= .25 ? "<b>"+faceSVG(0)+" かなり受けそう</b>" : ev.res[id] >= 0 ? "<b>"+faceSVG(1)+" 受けそう</b>" : ev.res[id] >= -.25 ? faceSVG(3)+" 断りそう" : faceSVG(4)+" まず無理"}（${ev.res[id].toFixed(2)}）` : "　"}</small></label>`).join("")}</div>
      <div class="fields"><div class="field"><label>首班</label>${sel("pm", plan.members.map(id => [id, UI.text.pn(s, id)]), f.pm)}</div>
       <div class="field"><label>政策合意（自党の看板政策など、3つまで）</label>${sel("ag", leverOpts(), f.ag, "multiple")}${enumChips(plan.agreements.map(a => `${esc(Data.levers[a.lever].name)}→${leverText(a.lever, a.target)}`))}</div></div>
      <button class="btn" data-act="talksPropose" ${t.left <= 0 ? "disabled" : ""}>提案する（残り${t.left}回）</button></div>`;
    const body = `<p>${t.round}回目（全3回）。各回の最後に、他党が自党抜きの連立を組もうとする。</p><div class="legend">${seatsRow}</div>${offer}${own}
      ${t.history.length ? enumRow("これまで", t.history.map(h => `${h.kind === "propose" ? "提案" : "条件"}${h.accept ? "成立" : "不成立"}`)) : ""}`;
    return shell("連立交渉", body, `<button class="btn" data-act="talksEnd">この回を終える</button>`, true, false);
  }
  // 23.12 組閣
  function cabinet() {
    const s = S(), g = s.government, d = s.cabinetDraft; if (!d) return shell("組閣", "<p>組閣は終わった。</p>");
    const f = F(); if (!f.plan) f.plan = Sim.cabinet.autoCabinet(s);
    const mine = s.player.legislators.filter(m => !Object.values(s.player.officers).includes(m.id));
    const optsFor = post => {
      const o = [["", "空席"]];
      for (const m of mine) o.push([`m:${m.id}`, `自党 ${m.name}（${m.specialty}）`, `自党 ${esc(m.name)}（政策${abilityFace(m, "policy")}・答弁${abilityFace(m, "debate")}・${esc(m.specialty)}${m.checked ? `・リスク${m.risk >= .2 ? "高" : m.risk >= .1 ? "中" : "低"}` : ""}）`]);
      // 連立相手の候補は、自党が首相で相手のポストも割り当てるときだけ出す（26.5）。
      // 他党が首相のときは自党のポストなので、自党議員だけを出す（古い保存の候補も出さない）
      if (g.pm === "player") for (const [pid, list] of Object.entries(d.nominees)) for (const p of list) o.push([`p:${pid}:${p.id}`, `${sn(s, pid)} ${p.name}（${p.specialty}）`, `${esc(sn(s, pid))} ${esc(p.name)}（政策${abilityFaceValue(p.policy)}・答弁${abilityFaceValue(p.debate)}・${esc(p.specialty)}）`]);
      if (g.pm === "player") for (const p of d.civilians) o.push([`c:${p.id}`, `民間 ${p.name}（${p.specialty}）`, `民間 ${esc(p.name)}（政策${abilityFaceValue(p.policy)}・答弁${abilityFaceValue(p.debate)}・${esc(p.specialty)}${p.checked ? `・リスク${p.risk >= .2 ? "高" : p.risk >= .1 ? "中" : "低"}` : ""}）`]);
      void post; return o;
    };
    const val = x => !x ? "" : x.memberId ? `m:${x.memberId}` : x.party === "civilian" ? `c:${x.profileId}` : `p:${x.party}:${x.profileId}`;
    const posts = g.pm === "player" ? Sim.cabinet.NONPM : Sim.cabinet.NONPM.filter(k => f.plan[k] || Object.keys(f.plan).length < (g.posts.player || 0));
    const allOpts = optsFor(); // 候補の一覧は役職ごとに作り直さない
    const rows = posts.map(k => `<tr><td>${esc(Sim.cabinet.POSTS[k].name)}<br><small class="mut">${esc(Sim.cabinet.POSTS[k].levers.map(l => Data.levers[l].name).join("・") || "—")}</small></td><td>${sel("cab-" + k, allOpts, val(f.plan[k]))}</td></tr>`).join("");
    const why = Sim.cabinet.checkCabinet(s, f.plan);
    const body = `${g.pm === "player" ? enumRow("連立相手のポスト", g.coalition.filter(x => x !== "player").map(x => `${esc(sn(s, x))} ${g.posts[x] || 0}`)) : `<p class="note">自党のポストは${g.posts.player || 0}つ。</p>`}<p class="note">閣僚の過半数は国会議員（憲法68条）。党役員は閣僚を兼ねられない。得意分野が役職に合うと政策の能力+2。首班でなくても、所管の政策の効果・所管の閣法の審議と判定値・官房長官と地方創生担当大臣の効果は効く。大臣に就くと、その党の認知度・信頼・最近の評価が動く。</p>
     <table class="ptable"><tbody>${rows}</tbody></table>
     <div class="go-row"><button class="btn" data-act="cabAuto">おまかせ</button><button class="btn" data-act="cabCheck">起用する人を身体検査（1人50万円）</button></div>`;
    return shell("組閣", body, `<button class="btn primary" data-act="cabGo" ${why ? "disabled" : ""}>この顔ぶれで決める</button>${why ? `<span class="why">${esc(why)}</span>` : ""}`, true, false);
  }
  // 23.11 人事（党役員）
  function personnel() {
    const s = S(), f = F(); f.plan = f.plan || { ...s.player.officers };
    const L = s.player.legislators;
    const rows = Object.entries(Sim.people.OFFICERS).map(([k, o]) => { const cur = f.plan[k]; const m = L.find(x => x.id === cur); return `<tr><td>${o.name}<br><small class="mut">${o.uses.map(u => ({ coord: "調整", campaign: "選挙", policy: "政策", popularity: "人気" })[u]).join("・")}</small></td><td>${sel("off-" + k, [["", "空席"], ...(k === "uc" ? L.filter(x => x.house === "upper") : L).map(x => [x.id, `${x.name}（${x.house === "upper" ? "参" : "衆"}${x.terms}回・人気${x.popularity}）`, `${esc(x.name)}（${x.house === "upper" ? "参" : "衆"}${x.terms}回・政${abilityFace(x, "policy")}・調${abilityFace(x, "coord")}・選${abilityFace(x, "campaign")}・人気${x.popularity}${Sim.people.heavies(s).includes(x) ? "・実力者" : ""}）`])], cur || "")}</td><td>${m ? effectText(k, m) : "—"}</td></tr>`; }).join("");
    const changed = Object.keys(Sim.people.OFFICERS).some(k => (f.plan[k] || null) !== (s.player.officers[k] || null));
    const why = Sim.actions.lock(s, Sim.actions.byId("officers"));
    const heavyOut = Sim.people.heavies(s).filter(m => !m.post && !m.committeeRole && !Object.values(f.plan).includes(m.id));
    // 6.4 委任：役職ごとに活動を1つ決めると、毎月、行動枠を使わずに役員が行う
    f.delPlan = f.delPlan || { ...Sim.actions.ensureDelegations(s) };
    const delRows = Object.entries(Sim.people.OFFICERS).map(([k, o]) => {
      const m = Sim.people.officer(s, k);
      const opts = [["", "委任しない"], ...Sim.actions.delegatableFor(s, k).map(id => [id, Sim.actions.byId(id).name])];
      return `<tr><td>${o.name}${m ? `<br><small class="mut">${esc(m.name)}・効き約${Sim.actions.delegationFactor(s, k).toFixed(2)}倍</small>` : `<br><small class="mut">空席（委任しても行われない）</small>`}</td><td>${sel("del-" + k, opts, f.delPlan[k] || "")}</td></tr>`;
    }).join("");
    const delChanged = Object.keys(Sim.people.OFFICERS).some(k => (f.delPlan[k] || null) !== (s.player.delegations?.[k] || null));
    const body = `<p>結束 ${Math.round(s.player.cohesion)}。</p>${heavyOut.length ? enumRow("役職のない実力者（1人につき毎月−0.5）", heavyOut.map(m => esc(m.name))) : ""}<table class="ptable"><tbody>${rows}</tbody></table>
     ${enumRow("能力の顔", [`${abilityFaceValue(10)}とても高い`, `${abilityFaceValue(8)}高い`, `${abilityFaceValue(6)}ふつう`, `${abilityFaceValue(4)}低い`, `${abilityFaceValue(2)}とても低い`, "確かに分かっていない人は1段階ずれていることがある"])}
     <div class="sec"><div class="sec-h"><h3>活動の委任</h3></div>
     <p class="note">役職ごとに活動を1つ決めると、毎月、行動枠を使わずにその役員が行う。設定は変えるまで続き、毎月の確認は要らない。費用は通常どおりかかり、数値の効きは役員の能力で変わる。費用が払えない月や条件を満たさない月は見送られ、月末の報告に出る。同じ活動は1人の役員にだけ委任できる。</p>
     <table class="ptable"><tbody>${delRows}</tbody></table>
     <button class="btn" data-act="delGo" ${!delChanged ? "disabled" : ""}>委任を決める（枠を使わない）</button></div>`;
    return shell("党役員人事", body, `<button class="btn primary" data-act="offGo" ${!changed || why ? "disabled" : ""}>決める（枠を使わない）</button>${why ? `<span class="why">${esc(why)}</span>` : ""}`, true);
  }
  function effectText(k, m) {
    const a = x => Sim.people.ability(m, x);
    return ({ sg: `結束 ${(a("coord") - 5) * .2 >= 0 ? "+" : ""}${((a("coord") - 5) * .2).toFixed(1)}/月`, gc: `造反 −${Math.round(a("coord") / 20 * 100)}%`, prc: `法案費用 −${a("policy") * 10}万円`, ec: `候補者費用 −${Math.round(a("campaign") * 3)}%`, dac: `交渉 ${a("coord") - 5 >= 0 ? "+" : ""}${((a("coord") - 5) * .01).toFixed(2)}`, pr: `注目の減り −${Math.round(m.popularity / 4)}%`, uc: `参院の造反 −${Math.round(a("coord") / 20 * 100)}%` })[k];
  }
  // 23.10 地方
  function local() {
    const s = S(), f = F(), c = Sim.local.caps(s), me = s.parties.player;
    f.pref = f.pref ?? Math.min(c.pref, me.local.prefAssembly || Math.round(c.pref / 2)); f.muni = f.muni ?? Math.min(c.muni, me.local.muniAssembly || Math.round(c.muni / 2));
    f.localFocus = f.localFocus ?? [...(s.player.localPlan?.focus || [])];
    const ex = Sim.local.expected(s, +f.pref || 0, +f.muni || 0, f.localFocus), r = ex.rates;
    // 重点地域の候補：地盤と支部のある県を先に並べる
    const focusOpts = [...Data.prefTable].map(([x]) => x).sort((a, b) => ((s.player.prefBase?.[b] || 0) - (s.player.prefBase?.[a] || 0)) || ((s.player.branchPrefs?.[b] || 0) - (s.player.branchPrefs?.[a] || 0)) || (Data.prefPop[b] - Data.prefPop[a]));
    const nextU = Sim.schedule.nextUnified(s);
    const gov = []; for (let t = s.t; t <= s.t + 2; t++) for (const p of Sim.local.governorsAt(s, t)) gov.push({ p, t });
    const govBenefitText = (p, mode) => { const b = Sim.local.governorBenefit(s, p, mode);
      if (b.keeps) return "勝てば、いまの知事の効きを保てる。";
      return `勝てば${mode === "own" ? "独自" : "相乗り"}：${esc(p)}の地盤の下限${Math.round(b.baseFloor)}（育てば${Math.round(b.baseCap)}、衆参の選挙区${b.districts}区の得票が地盤の分で×${b.voteMult.toFixed(2)}→×${b.voteMultCap.toFixed(2)}）、地方組織+${b.localPowerGain.toFixed(1)}、寄付+${Math.round(b.donationsGain)}万円/月、入党+約${Math.round(b.membersGain)}人/月${b.candidateCapGain ? `、候補者の上限+${b.candidateCapGain}人` : ""}。`; };
    const govRows = gov.map(({ p, t }) => `<tr><td>${esc(p)}（${Sim.util.dateText(t)}）</td><td>${(() => { const g = Sim.local.governorInfo(s, p); return g.vacant ? `空席（${esc(g.formerName || "")}が辞職）` : `${esc(g.name)}（${g.parties.map(id => esc(sn(s, id))).join("・") || "無所属"}、人気${g.popularity}）`; })()}</td><td>${s.player.governorPlans[p] ? `${s.player.governorPlans[p].mode === "own" ? "独自候補" : "相乗り"}<p class="note">${govBenefitText(p, s.player.governorPlans[p].mode)}</p>` : `<button class="btn" data-act="govPlan" data-k="own" data-id="${esc(p)}">独自候補（${Math.round(Sim.local.ownChance(s, p) * 100)}%・3,000万円）</button> <button class="btn" data-act="govPlan" data-k="ride" data-id="${esc(p)}">相乗り（${Math.round(Sim.local.rideChance(s, p) * 100)}%・500万円）</button><p class="note">${govBenefitText(p, "own")}<br>${govBenefitText(p, "ride")}</p>`}</td></tr>`).join("");
    const body = `<div class="sec"><div class="sec-h"><h3>統一地方選（${Sim.util.dateText(nextU)}）</h3></div>
      ${nextU - s.t <= 2 ? `<div class="fields"><div class="field"><label>県議の擁立（上限${c.pref}、当選率${Math.round(r.pref * 100)}%）</label><input type="number" min="0" max="${c.pref}" value="${f.pref}" data-f="pref"></div>
      <div class="field"><label>市町村議の擁立（上限${c.muni}、当選率${Math.round(r.muni * 100)}%）</label><input type="number" min="0" max="${c.muni}" value="${f.muni}" data-f="muni"></div></div>
      <div class="field"><label>重点地域（最大${Sim.local.LOCAL_FOCUS_MAX}県、選ばなければ全国に薄く立てる）</label>
      <p class="note">候補者を重点県へ集中させると、地盤の高い県ほど当選率が上がり、当選した地方議員がその県の地盤を押し上げる。重点県の定数の目安（県議約${ex.list.length ? ex.capPref : "—"}人・市町村議約${ex.list.length ? ex.capMuni : "—"}人）を超えて立てた分は薄まる。</p>
      <div class="optlist">${focusOpts.map(x => `<label class="opt"><input type="checkbox" data-f="localFocus" value="${esc(x)}" ${f.localFocus.includes(x) ? "checked" : ""}> ${esc(x)}<small>地盤${Math.round(s.player.prefBase?.[x] || 0)}・支部${s.player.branchPrefs?.[x] || 0}</small></label>`).join("")}</div></div>
      <p>費用 ${money(Math.max(0, f.pref - (s.player.localPlan?.pref || 0)) * 100 + Math.max(0, f.muni - (s.player.localPlan?.muni || 0)) * 30)}円。</p>${enumRow("見込み", [`県議 約${Math.round(ex.prefWin)}人`, `市町村議 約${Math.round(ex.muniWin)}人`, ...(ex.list.length ? [`当選率 県議${Math.round(r.pref * 100)}%`, `市町村議${Math.round(r.muni * 100)}%`] : [])])}${ex.list.length ? enumRow("重点地域", ex.list.map(esc)) : ""}
      <button class="btn primary" data-act="localGo">擁立数と重点地域を決める（行動枠1）</button>` : `<p class="note">2か月前から擁立数を決められる。</p>`}</div>
     <div class="sec"><div class="sec-h"><h3>2か月以内の知事選</h3></div>${govRows ? `<table class="ptable"><thead><tr><th>都道府県</th><th>現職の推薦</th><th>自党</th></tr></thead><tbody>${govRows}</tbody></table>` : `<p class="note">ない。</p>`}</div>`;
    return shell("地方選挙", body, "", true);
  }
  // 14.6 連立相手に要求する
  function demand() {
    const s = S(), f = F(), g = s.government; f.kind = f.kind || "policy"; f.lever = f.lever || s.parties.player.flagship[0]?.lever || "minWage";
    f.target = f.target ?? s.parties.player.flagship.find(x => x.lever === f.lever)?.target ?? Sim.votes.snap(f.lever, Sim.votes.idealPlain(s.parties.player.axes, f.lever));
    f.cat = f.cat || "child";
    const c = { pm: g.pm, members: g.coalition, posts: { ...g.posts }, agreements: f.kind === "policy" ? [{ lever: f.lever, target: +f.target, by: "player" }] : [], wantPosts: [], threat: !!f.threat };
    if (f.kind === "post") c.posts.player = (g.posts.player || 0) + 1;
    if (f.kind === "committee") c.wantCommitteeChairs = 1;
    const ev = Sim.cabinet.evalCounter(s, c);
    const body = `<div class="fields"><div class="field"><label>要求</label>${sel("kind", [["policy", "政策（閣法を出させる）"], ["budget", "予算（次の予算で分野を+2%）"], ["post", "ポストを1つ増やす（次の改造で）"], ["committee", "委員長ポストを増やす"], ["dissolve", "解散に反対を伝える"]], f.kind)}</div>
      ${f.kind === "policy" ? `<div class="field"><label>水準と目標</label>${sel("lever", leverOpts(), f.lever)}<input type="number" step="${Data.levers[f.lever].step}" value="${f.target}" data-f="target"></div>`
        : f.kind === "budget" ? `<div class="field"><label>分野</label>${sel("cat", Object.entries(Data.budgetCategories).map(([k, x]) => [k, x.name]), f.cat)}</div>`
        : `<div class="field field-slot" aria-hidden="true"><label>水準と目標</label><span class="csel"><span class="csel-btn">　</span></span></div>`}
      <div class="field"><label><input type="checkbox" data-f="threat" ${f.threat ? "checked" : ""}> 受けなければ連立を離脱すると伝える</label></div></div>
     <div class="info"><div class="row"><span>自党が抜けると過半数を割るか</span><span>${ev.need >= 1 ? "割る" : "割らない"}</span></div><div class="row"><span>受ける見込み</span><span><b>${ev.V >= .5 ? faceSVG(0)+" かなり受けそう" : ev.accept ? faceSVG(1)+" 受けそう" : ev.V > .2 ? faceSVG(2)+" 五分" : ev.V > 0 ? faceSVG(3)+" 断りそう" : faceSVG(4)+" まず無理"}</b></span></div></div>`;
    const why = Sim.actions.lock(s, Sim.actions.byId("demand"));
    return shell("連立相手に要求する", body, `<button class="btn primary" data-act="demandGo" ${why ? "disabled" : ""}>要求する（枠を使わない）</button>${why ? `<span class="why">${esc(why)}</span>` : ""}`, true);
  }

  // 14.4 連立離脱の理由を選ぶ
  function leave() {
    const s = S(), f = F(), opts = Sim.cabinet.leaveOptions(s, "player");
    f.reason = f.reason || opts.filter(o => o.key !== "none").sort((a, b) => b.credibility - a.credibility)[0]?.key || "none";
    const cur = opts.find(o => o.key === f.reason) || opts.at(-1);
    const body = `<p class="note">理由の根拠は、首相の党との路線・公約の距離、ポストの配分、直近の不祥事、政策合意の達成で決まる。根拠が強いほど信頼と最近の評価が守られ、協力関係の傷も小さい。</p>
     <div class="fields"><div class="field"><label>離脱の理由</label>${sel("reason", opts.map(o => [o.key, `${o.name}（根拠 ${Math.round(o.credibility * 100)}）`]), f.reason)}</div></div>
     <div class="info"><div class="row"><span>根拠</span><span>${esc(cur.note)}</span></div>
     <div class="row"><span>見込み</span><span>${cur.key === "none" ? "説明がない分、信頼と最近の評価が下がり、協力関係も大きく傷つく" : cur.credibility >= .6 ? "受け入れられやすい。信頼は守られ、協力関係の傷は小さい" : cur.credibility >= .35 ? "半分ほど受け入れられる" : "言い訳と見られやすい。信頼と協力関係が下がる"}</span></div></div>`;
    const why = Sim.actions.lock(s, Sim.actions.byId("leave"));
    return shell("連立を離脱する", body, `<button class="btn primary" data-act="leaveGo" ${why ? "disabled" : ""}>この理由で離脱する</button>${why ? `<span class="why">${esc(why)}</span>` : ""}`, true);
  }
  // 13.2 解散の大義を選ぶ
  function dissolve() {
    const s = S(), f = F(), opts = Sim.cabinet.dissolveOptions(s);
    f.cause = f.cause || opts.filter(o => o.key !== "none").sort((a, b) => b.credibility - a.credibility)[0]?.key || "none";
    const cur = opts.find(o => o.key === f.cause) || opts.at(-1);
    const body = `<p class="note">大義の根拠は、直近6か月の看板政策の発表・公約の修正・主要法案や予算の成立・連立の組み替え、内閣支持率と任期で決まる。根拠が強いほど有権者の反応と選挙戦の効きが良くなる。</p>
     <div class="fields"><div class="field"><label>解散の大義</label>${sel("cause", opts.map(o => [o.key, `${o.name}（根拠 ${Math.round(o.credibility * 100)}）`]), f.cause)}</div></div>
     <div class="info"><div class="row"><span>根拠</span><span>${esc(cur.note)}</span></div>
     <div class="row"><span>見込み</span><span>${cur.key === "none" ? "「大義のない解散」と批判され、最近の評価と内閣支持率が下がる" : cur.credibility >= .6 ? "信を問う解散として受け入れられ、選挙戦の訴えも届きやすい" : cur.credibility >= .35 ? "大義は半分ほど通る" : "根拠が弱く、大義のない解散に近い批判を受ける"}</span></div></div>`;
    const why = Sim.actions.lock(s, Sim.actions.byId("dissolve"));
    return shell("解散する", body, `<button class="btn primary" data-act="dissolveGo" ${why ? "disabled" : ""}>この大義で解散する</button>${why ? `<span class="why">${esc(why)}</span>` : ""}`, true);
  }
  // 23.9 決算
  function review() {
    const s = S(), r = s.review; if (!r) return shell("決算", "<p>まだ決算はない。</p>");
    const d = (a, b, digits = 0) => { const x = a - b; return `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(digits)}`; };
    const ind = [["tfr", "出生率", 2], ["growth", "実質成長率", 1], ["realWage", "実質賃金", 1], ["inflation", "物価上昇率", 1], ["unemployment", "失業率", 1], ["turnout", "投票率", 0]];
    const fin = r.finance;
    const body = `${r.final ? `<div class="decide urgent"><b>総決算 ${r.final.total}点「${esc(r.final.title)}」</b>${enumRow("内訳", [`政権 ${r.final.gov}/30`, `党勢 ${r.final.party}/20`, `国の成績 ${r.final.country}/30`, `公約の達成 ${r.final.manifesto}/20`])}<p>総決算のあとも続けられる。</p></div>` : ""}
     <div class="grid2"><div><h3>党の成績</h3><dl class="kv"><div><dt>衆院</dt><dd>${r.now.lower}（前年${d(r.now.lower, r.prev.lower)}）</dd></div><div><dt>参院</dt><dd>${r.now.upper}（${d(r.now.upper, r.prev.upper)}）</dd></div><div><dt>支持率（真の値）</dt><dd>${r.now.support.toFixed(1)}%（${d(r.now.support, r.prev.support, 1)}）</dd></div><div><dt>${Sim.state.memberWord(s)}</dt><dd>${fmt(r.now.members)}人</dd></div><div><dt>成立させた法案</dt><dd>${r.bills.length ? `${r.bills.length}本` : "なし"}</dd></div><div><dt>看板政策の達成</dt><dd>${Math.round(r.flagship * 100)}%</dd></div><div><dt>公約とのぶれ</dt><dd>${r.drift.toFixed(1)}</dd></div></dl>${r.bills.length ? enumRow("成立させた法案", r.bills.map(esc)) : ""}</div>
     <div><h3>国の指標（結党時から）</h3><dl class="kv">${ind.map(([k, l, dg]) => `<div><dt>${l}</dt><dd>${(+r.now.ind[k]).toFixed(dg)}（${d(r.now.ind[k], r.first.ind[k], dg)}）</dd></div>`).join("")}<div><dt>財政の健全度</dt><dd>${r.now.health.toFixed(0)}（${d(r.now.health, r.first.health)}）</dd></div></dl></div></div>
     <h3>政治資金収支報告（${fin.year}年）</h3><div class="grid2"><dl class="kv">${Object.entries(fin.income).map(([k, v]) => `<div><dt>${({ dues: "党費", donations: "個人寄付", corporate: "企業・団体献金", subsidy: "政党交付金", fundraise: "寄付の募集", refund: "供託金の返還" })[k] || k}</dt><dd>${money(v)}円</dd></div>`).join("")}</dl>
      <dl class="kv">${Object.entries(fin.expense).map(([k, v]) => `<div><dt>${({ hq: "本部の運営", branches: "支部", candidates: "候補者の活動", thinkTank: "政策研究所", interest: "利息", action: "行動", election: "選挙", local: "地方選挙" })[k] || k}</dt><dd>${money(v)}円</dd></div>`).join("")}</dl></div>
     <p>年末の資金 ${money(fin.funds)}円、借入 ${money(fin.loan)}円。企業・団体献金の割合 ${Math.round(fin.corporateShare * 100)}%。</p>`;
    return shell(r.final ? "総決算（2037年）" : `${r.year}年の年次決算`, body, "", true);
  }

  // 入力の反映（sheet の f に保存して再描画）
  function onInput(t) {
    const k = t.dataset.f; if (!k || !V.sheet) return false;
    const f = F();
    if (k === "inv" || k === "members" || k === "negTypes" || k === "localFocus") { const set = new Set(f[k] || []); if (t.checked) set.add(t.value); else set.delete(t.value); f[k] = [...set].slice(0, k === "localFocus" ? Sim.local.LOCAL_FOCUS_MAX : undefined); }
    else if (k === "want" || k === "ag") { const set = new Set(f[k] || []); if (t.checked) set.add(t.value); else set.delete(t.value); f[k] = [...set].slice(0, k === "ag" ? 3 : 18); }
    else if (k === "outside" || k === "threat" || k === "joint") f[k] = t.checked;
    else if (k.startsWith("b-")) { f.d[k.slice(2)] = +t.value; }
    else if (k.startsWith("mf-")) { f.mf = f.mf || [...S().player.manifesto]; f.mf[+k.slice(3)] = +t.value; }
    else if (k.startsWith("cab-")) { const post = k.slice(4), v = t.value; if (!v) delete f.plan[post]; else if (v.startsWith("m:")) f.plan[post] = { party: "player", memberId: v.slice(2) }; else if (v.startsWith("c:")) f.plan[post] = { party: "civilian", profileId: v.slice(2) }; else { const [, pid, id] = v.split(":"); f.plan[post] = { party: pid, profileId: id }; } }
    else if (k.startsWith("off-")) f.plan[k.slice(4)] = t.value || null;
    else if (k.startsWith("del-")) { f.delPlan = f.delPlan || {}; if (t.value) { for (const kk of Object.keys(f.delPlan)) if (kk !== k.slice(4) && f.delPlan[kk] === t.value) delete f.delPlan[kk]; f.delPlan[k.slice(4)] = t.value; } else delete f.delPlan[k.slice(4)]; }
    else if (k.startsWith("in-")) return true;
    else { f[k] = t.value; if (k === "party") { f.bill = ""; f.their = ""; } if (k === "lever") f.target = undefined; }
    if (t.tagName === "INPUT" && t.type === "number") return true; // 入力中は描き直さない
    if (["n", "pactHouse", "joint"].includes(k)) savePactDraft(f);
    UI.c.draw(); return true;
  }
  const done = (lines, tag = "行動の結果") => { V.sheet = null; if (lines) V.dispatch = { tag, lines }; UI.c.bump(); UI.c.save(); UI.c.draw(); };
  Object.assign(H, {
    sheet(d) { V.sheet = { kind: d.k, f: d.h ? { pactHouse: d.h, negTypes: ["pact"] } : d.p ? { party: d.p, negTypes: ["support"] } : {} }; UI.c.draw(); },
    pactFilter(d) { const f = F(); f.pactFilter = d.k; savePactDraft(f); UI.c.draw(); },
    pactToggle(d) { const f = F(), k = d.k === "we" ? "pactWe" : "pactThey", other = d.k === "we" ? "pactThey" : "pactWe"; const set = new Set(f[k] || []); set.has(d.id) ? set.delete(d.id) : set.add(d.id); f[k] = [...set]; f[other] = (f[other] || []).filter(x => x !== d.id); f.pactIncumbent = false; savePactDraft(f); UI.c.draw(); },
    pactSuggest() { const f = F(), sg = Sim.campaign.suggestPact(S(), f.party, +f.n, f.pactHouse); f.pactThey = sg.theyDrop; f.pactWe = sg.weDrop; f.pactIncumbent = false; savePactDraft(f); UI.c.draw(); },
    pactIncumbent() { const f = F(), sg = Sim.campaign.incumbentPact(S(), f.party, f.pactHouse); f.pactThey = [...new Set([...(f.pactThey || []), ...sg.theyDrop])].filter(id => !sg.weDrop.includes(id)); f.pactWe = [...new Set([...(f.pactWe || []), ...sg.weDrop])].filter(id => !sg.theyDrop.includes(id)); f.pactIncumbent = true; savePactDraft(f); UI.c.draw(); },
    pactClear() { const f = F(); f.pactThey = []; f.pactWe = []; f.pactIncumbent = false; savePactDraft(f); UI.c.draw(); },
    // ロック中の区は、その場で選挙区の固定を解除できる（現職の区は降りられないまま）
    pactUnlock(d) { const s = S(), f = F(); const list = f.joint ? Sim.campaign.jointDistricts(s, f.jointParties, f.pactHouse) : Sim.campaign.pactDistricts(s, f.party, f.pactHouse); const x = list.find(y => y.id === d.id); for (const y of x?.lockedPersons || []) Sim.campaign.setLock(s, y.id, f.pactHouse === "upper" ? "upperDistrict" : "district", null); UI.c.bump(); UI.c.save(); UI.c.draw(); },
    negParty(d) { const f = F(); f.their = "";
      if (f.joint && (f.negTypes || []).includes("pact")) { const set = new Set(f.jointParties || [f.party]); if (set.has(d.k)) { if (set.size > 1) set.delete(d.k); } else if (Sim.deals.sameBloc(S(), d.k)) set.add(d.k); f.jointParties = [...set]; if (!set.has(f.party)) f.party = f.jointParties[0]; }
      else { f.party = d.k; f.jointParties = [d.k]; }
      UI.c.draw(); },
    jointPick(d) { const f = F(); f.jointRun = { ...(f.jointRun || {}) }; if (f.jointRun[d.id] === d.k) delete f.jointRun[d.id]; else f.jointRun[d.id] = d.k; f.pactIncumbent = false; savePactDraft(f); UI.c.draw(); },
    jointSuggest() { const f = F(); f.jointRun = Sim.campaign.suggestJoint(S(), f.jointParties, +f.n, f.pactHouse); f.pactIncumbent = false; savePactDraft(f); UI.c.draw(); },
    jointIncumbent() { const f = F(); f.jointRun = { ...(f.jointRun || {}), ...Sim.campaign.incumbentJoint(S(), f.jointParties, f.pactHouse) }; f.pactIncumbent = true; savePactDraft(f); UI.c.draw(); },
    jointClear() { const f = F(); f.jointRun = {}; f.pactIncumbent = false; savePactDraft(f); UI.c.draw(); },
    negType(d) { const f = F(), set = new Set(f.negTypes || []); set.has(d.k) ? set.delete(d.k) : set.add(d.k); f.negTypes = [...set]; UI.c.draw(); },
    sysGenre(d) { const f = F(); f.genre = d.k; f.key = null; UI.c.draw(); },
    // 連立交渉・組閣の最中は閉じられない。終わっている（下書きがない）画面は閉じられる
    sheetClose() { const s = S(); if (V.sheet?.kind === "talks" && s.talks) return; if (V.sheet?.kind === "cabinet" && s.cabinetDraft) return; V.sheet = null; UI.c.draw(); },
    loadDraft(d) { const dr = S().player.drafts[+d.k], f = F(); f.c1 = dr.changes[0].lever; f.s1 = dr.changes[0].steps; f.c2 = dr.changes[1]?.lever || ""; f.s2 = dr.changes[1]?.steps || 1; UI.c.draw(); },
    billGo() {
      const f = F(), a = V.sheet.action || "leverBill";
      const changes = [{ lever: f.c1, steps: +f.s1 }, ...(f.c2 ? [{ lever: f.c2, steps: +f.s2 }] : [])];
      const funding = f.fund === "bonds" ? "bonds" : { lever: f.fund, steps: +f.fs };
      UI.game.exec(a, { _fromSheet: true, changes, funding, invite: f.inv }); if (V.dispatch?.tag !== "できなかった") V.sheet = null; UI.c.draw();
    },
    sysGo() { const f = F(); UI.game.exec("systemBill", { _fromSheet: true, key: f.key, invite: f.inv }); V.sheet = null; UI.c.draw(); },
    negBack() { delete F().negResult; UI.c.draw(); },
    // ①基本合意：区の選択（pactThey/pactWe/jointRun）は消さず、結果から条件に戻って②区の調整を続けられる
    pactBasicGo() { const s = S(), f = F(), logLen = s.log.length;
      UI.game.exec("negotiate", { _fromSheet: true, party: f.party, items: [{ type: "pactBasic", house: f.pactHouse, incumbent: !!f.pactIncumbent, ...(f.joint ? { jointParties: f.jointParties || [f.party] } : {}) }] });
      const failed = V.dispatch?.tag === "できなかった";
      const lines = failed ? [...V.dispatch.lines] : UI.text.lines(s, s.log.slice(logLen).filter(x => x.type !== "action"));
      const agreed = s.log.slice(logLen).some(x => x.type === "pactBasic");
      f.negResult = { ok: !failed && agreed, title: failed ? "持ちかけられなかった" : agreed ? "基本合意がまとまった" : "基本合意は断られた", lines: lines.length ? lines : ["結果は報告に出ている。"] };
      if (s.electionTurn && !s.electionTurn.done) V.turnMsg = { tag: "持ちかけの結果", lines: f.negResult.lines };
      UI.c.draw(); },
    negGo() { const s = S(), f = F(); const b = s.bills.find(x => x.id === f.bill);
      const items = (f.negTypes || [f.type || "trade"]).map(type => { const o = { type, billId: f.bill || null, theirBillId: f.their || null, cat: f.cat, pct: +f.pct, n: +f.n, house: f.pactHouse, ...(type === "pact" ? (f.joint ? { joint: { parties: f.jointParties || [f.party], run: f.jointRun || {}, incumbent: !!f.pactIncumbent } } : { theyDrop: f.pactThey || [], weDrop: f.pactWe || [], incumbent: !!f.pactIncumbent }) : {}) };
        if (type === "amend" && b) o.changes = b.changes.map(c => ({ ...c, steps: Math.abs(c.steps) > 1 ? c.steps - Math.sign(c.steps) : c.steps })); return o; });
      savePactDraft(f); // 断られても、再度申請するときに同じ設定を出す
      const logLen = s.log.length;
      UI.game.exec("negotiate", { _fromSheet: true, party: f.party, items });
      // 結果（合意した区・断られたこと）をこの画面で出し、閉じたあとも選挙ターンの画面に残す
      const failed = V.dispatch?.tag === "できなかった";
      const lines = failed ? [...V.dispatch.lines] : UI.text.lines(s, s.log.slice(logLen).filter(x => x.type !== "action"));
      const agreed = s.log.slice(logLen).some(x => x.type === "negotiation" && x.accepted);
      const refused = s.log.slice(logLen).some(x => x.type === "negotiation" && !x.accepted);
      f.negResult = { ok: !failed && agreed && !refused, title: failed ? "持ちかけられなかった" : refused && agreed ? "一部だけまとまった" : refused ? "断られた" : "まとまった", lines: lines.length ? lines : ["結果は報告に出ている。"] };
      if (s.electionTurn && !s.electionTurn.done) V.turnMsg = { tag: "持ちかけの結果", lines: f.negResult.lines };
      UI.c.draw(); },
    manifestoGo() { UI.game.exec("reviseManifesto", { _fromSheet: true, axes: [...F().mf] }); V.sheet = null; UI.c.draw(); },
    budgetGo() { UI.game.exec("budget", { _fromSheet: true, draft: F().d }); V.sheet = null; UI.c.draw(); },
    offGo() { UI.game.exec("officers", { _fromSheet: true, plan: F().plan }); V.sheet = null; UI.c.draw(); },
    delGo() { const s = S(), f = F(); for (const k of Object.keys(Sim.people.OFFICERS)) Sim.actions.setDelegation(s, k, f.delPlan?.[k] || null); f.delPlan = { ...s.player.delegations }; UI.c.bump(); UI.c.save(); UI.c.draw(); },
    localGo() { const f = F(); UI.game.exec("localPlan", { _fromSheet: true, pref: +(document.querySelector('[data-f="pref"]')?.value ?? f.pref), muni: +(document.querySelector('[data-f="muni"]')?.value ?? f.muni), focus: f.localFocus || [] }); V.sheet = null; UI.c.draw(); },
    govPlan(d) { UI.game.exec("governor", { _fromSheet: true, pref: d.id, mode: d.k }); V.sheet = { kind: "local" }; UI.c.draw(); },
    leaveGo() { const f = F(); UI.game.exec("leave", { _fromSheet: true, reason: f.reason }); V.sheet = null; UI.c.draw(); },
    dissolveGo() { const f = F(); UI.game.exec("dissolve", { _fromSheet: true, cause: f.cause }); V.sheet = null; UI.c.draw(); },
    demandGo() { const f = F(); UI.game.exec("demand", { _fromSheet: true, kind: f.kind, lever: f.lever, target: +f.target, cat: f.cat, pct: 2, threat: !!f.threat, value: "no" }); V.sheet = null; UI.c.draw(); },
    talksAccept() { const s = S(); const n = s.log.length; Sim.cabinet.acceptOffer(s); done(UI.text.lines(s, s.log.slice(n)), "連立交渉"); if (s.cabinetDraft) { V.sheet = { kind: "cabinet" }; UI.c.draw(); } },
    talksCounter() {
      const s = S(), f = F(), o = s.talks.offer, n = s.log.length;
      const r = Sim.cabinet.counter(s, { posts: +f.posts, wantPosts: f.want || [], wantCommitteeChairs: +f.wantCommitteeChairs || 0, addAgreements: f.addLever ? [{ lever: f.addLever, target: +f.addTarget || Sim.votes.snap(f.addLever, Sim.votes.ideal(s.parties.player.axes, f.addLever, s.parties.player.flagship)) }] : [], dropAgreement: f.drop ? +f.drop : 0, outside: !!f.outside });
      if (r.ok) { done(UI.text.lines(s, s.log.slice(n)), "連立交渉"); if (s.cabinetDraft) { V.sheet = { kind: "cabinet" }; UI.c.draw(); } return; }
      V.sheet.f = {}; V.dispatch = { tag: "連立交渉", lines: [`${UI.text.pn(s, o.pm)}は条件を受けず、中間の案を示した。`] }; UI.c.bump(); UI.c.draw();
    },
    talksPropose() {
      const s = S(), f = F(), n = s.log.length;
      const plan = { pm: f.pm || "player", members: [...new Set(["player", ...(f.members || [])])], agreements: (f.ag || []).map(l => ({ lever: l, target: s.parties.player.flagship.find(x => x.lever === l)?.target ?? Sim.votes.snap(l, Sim.votes.idealPlain(s.parties.player.axes, l)) })), outside: [] };
      const r = Sim.cabinet.propose(s, plan);
      if (r.ok) { done(UI.text.lines(s, s.log.slice(n)), "連立交渉"); if (s.cabinetDraft) { V.sheet = { kind: "cabinet" }; UI.c.draw(); } return; }
      V.dispatch = { tag: "連立交渉", lines: [r.reason || "提案はまとまらなかった。"] }; UI.c.bump(); UI.c.draw();
    },
    talksEnd() { const s = S(), n = s.log.length; Sim.cabinet.endRound(s); const lines = UI.text.lines(s, s.log.slice(n)); if (!s.talks) { done(lines, "連立交渉"); if (s.cabinetDraft) { V.sheet = { kind: "cabinet" }; UI.c.draw(); } return; } V.sheet.f = {}; V.dispatch = { tag: "連立交渉", lines: lines.length ? lines : [`${s.talks.round}回目に入った。`] }; UI.c.bump(); UI.c.draw(); },
    cabAuto() { const f = F(); f.plan = Sim.cabinet.autoCabinet(S()); UI.c.draw(); },
    cabCheck() { const s = S(), f = F(); let n = 0; for (const x of Object.values(f.plan)) { const p = x.memberId ? s.player.legislators.find(m => m.id === x.memberId) : x.party === "civilian" ? s.cabinetDraft.civilians.find(c => c.id === x.profileId) : null; if (p && !p.checked) { p.checked = true; n++; } } if (n) Sim.partyFinance.spend(s, n * 50, "action"); UI.c.bump(); UI.c.draw(); },
    cabGo() { const s = S(), n = s.log.length; const r = Sim.cabinet.setCabinet(s, F().plan); if (r.ok) done(UI.text.lines(s, s.log.slice(n)), "組閣"); else { V.dispatch = { tag: "組閣", lines: [r.reason] }; UI.c.draw(); } },
  });
  UI.sheets = { html, inline, inlineArgs, onInput, campaignDistricts };
})();
