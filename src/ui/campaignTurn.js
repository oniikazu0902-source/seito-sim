"use strict";
// 28.9 選挙ターンの画面：公示・序盤・中盤・終盤・投票
(() => {
  const { esc, money, V, H, csel } = UI.c;
  const S = () => UI.c.S;
  const NAME = { lower: "衆院選", upper: "参院選", bye: "補欠選挙" };
  const ACTS = ["leaderTour", "endorse", "fundsAlloc", "prAppeal"];
  const MARK = { ok: ["up", "済"], warn: ["", "注意"], bad: ["down", "要対応"] };
  const TONE = { "優勢": "up", "やや優勢": "up", "接戦": "", "やや劣勢": "down", "劣勢": "down" };

  function html() {
    const s = S(), et = s.electionTurn;
    if (!et) return "";
    const title = et.kinds.map(k => NAME[k]).join("・");
    const steps = Sim.electionTurn.PHASES.map((p, i) => `<li class="${i < et.phase ? "done" : i === et.phase ? "now" : ""}">${p}</li>`).join("");
    const body = et.phase === 0 ? kokuji(s, et) : et.phase <= 3 ? round(s, et) : vote(s, et);
    return `<div class="game">${UI.game.bar()}<div class="turn"><div class="turn-h"><h1>${esc(title)}</h1><ol class="steps" aria-label="選挙の段階">${steps}</ol></div>
      ${V.turnMsg ? `<div class="dispatch"><div class="dispatch-h"><span class="tag">${esc(V.turnMsg.tag)}</span></div><ul>${V.turnMsg.lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul></div>` : ""}
      ${body}</div></div>`;
  }

  // 公示：月末の報告、点検、配置
  function kokuji(s, et) {
    const news = (V.turnNews || []).map(l => `<li>${esc(l)}</li>`).join("");
    const fix = f => f === "autoPlace" ? `<button class="btn" data-act="turnFix" data-k="autoPlace">選挙対策委員長に任せる</button>`
      : f === "upAuto" ? `<button class="btn" data-act="turnFix" data-k="upAuto">人気の上位を比例に載せる</button>`
      : f === "campaign" ? `<a class="btn" href="#turn-campaign">下の配置で直す ↓</a>` : "";
    let cost = 0;
    const checks = et.kinds.map(k => {
      const r = Sim.campaign.readiness(s, k); cost += Sim.campaign.electionCost(s, k).cost;
      const rows = r.items.filter(x => !/行動枠/.test(x.text)).map(x => `<tr><td><span class="fx ${MARK[x.level][0]}">${MARK[x.level][1]}</span></td><td>${esc(x.text)}</td><td>${fix(x.fix)}</td></tr>`).join("");
      return `<div class="sec"><div class="sec-h"><h2>${NAME[k]}の点検</h2><span class="meta">いまの予想 ${r.seats}議席</span></div><table class="ptable prep"><tbody>${rows}</tbody></table></div>`;
    }).join("");
    return `${news ? `<details class="sec turn-news" open><summary>月末の報告（${(V.turnNews || []).length}件）</summary><ul>${news}</ul></details>` : ""}
      <p class="turn-lead">${et.kinds.length === 1 && et.kinds[0] === "bye" ? "公示の前に、補欠選挙の区ごとの自党候補を確定する。" : "公示の前に、候補者の配置と比例名簿を確定する。下の選挙対策から選挙協力も持ちかけられる。"}公示すると、供託金・公認料・広報費の<b>${money(cost)}円</b>を払い、配置は変えられなくなる。</p>
      ${checks}
      <div class="ad-row">${UI.tabs.adPicker(s)}</div>
      <div class="turn-foot"><span>資金 ${money(s.player.funds)}円</span><button class="btn primary" data-act="turnKokuji">公示する（候補を確定する） →</button></div>
      <div id="turn-campaign">${UI.tabs.campaign()}</div>
      <div class="turn-foot"><span>資金 ${money(s.player.funds)}円</span><button class="btn primary" data-act="turnKokuji">公示する（候補を確定する） →</button></div>`;
  }

  // 序盤・中盤・終盤：情勢調査と選挙戦の行動
  function round(s, et) {
    const polls = Sim.electionTurn.pollDistricts(s), range = Sim.electionTurn.seatRange(s);
    const count = l => polls.filter(p => p.status === l).length;
    const nOf = f => polls.filter(f).length;
    const arrow = { "追い上げ": "↑", "失速": "↓", "横ばい": "→" };
    const rows = polls.slice(0, 30).map(p => `<tr><td><b>${esc(p.id)}</b><span class="sub">${esc(p.name)}</span></td>
      <td class="rank">${p.rank}位／${p.seats}人区<span class="sub">${p.rank <= p.seats ? "当選圏" : "当選圏外"}</span></td>
      <td><span class="fx ${p.certain ? "up" : TONE[p.status]}">${p.certain ? "確実視" : p.status}</span></td>
      <td>${p.support}</td>
      <td class="trend"><span class="fx ${p.trend === "追い上げ" ? "up" : p.trend === "失速" ? "down" : ""}">${p.trend} ${arrow[p.trend]}</span>${Math.abs(p.delta) >= .01 ? `<span class="sub">前局面比 ${p.delta > 0 ? "+" : ""}${Math.round(p.delta * 100)}%</span>` : ""}</td></tr>`).join("");
    const dOpts = UI.sheets.campaignDistricts().map(d => [d.id, `${d.id}（${d.label}）`]);
    const acts = ACTS.filter(id => id !== "prAppeal" || et.kinds.includes("lower") || et.kinds.includes("upper")).map(id => {
      const a = Sim.actions.byId(id), why = Sim.actions.lock(s, a, {});
      return `<div class="tact ${why ? "off" : ""}"><div class="tact-h"><b>${esc(a.name)}</b><span>${money(a.cost(s, {}))}円</span></div><p>${esc(a.desc)}</p>
        ${why ? `<p class="note">${esc(why)}</p>` : `${pickers(a, dOpts)}<button class="btn" data-act="turnAct" data-id="${id}">行う</button>`}</div>`;
    }).join("");
    const next = et.phase < 3 ? `${Sim.electionTurn.PHASES[et.phase]}を終える →` : "投票日へ →";
    return `<div class="grid2 turn-grid">
      <div class="sec"><div class="sec-h"><h2>情勢調査（${Sim.electionTurn.PHASES[et.phase]}）</h2><span class="meta">予想 ${range.lo}〜${range.hi}議席</span></div>
        <p class="note"><b>確実視 ${nOf(p => p.certain)}人</b>・支持を固められていない ${nOf(p => p.support === "支持を固められていない")}人・追い上げ ${nOf(p => p.trend === "追い上げ")}人・失速 ${nOf(p => p.trend === "失速")}人（全${polls.length}人）。</p>
        <p class="note">優勢${count("優勢") + count("やや優勢")}・接戦${count("接戦")}・劣勢${count("やや劣勢") + count("劣勢")}。確実視は当選ラインを2割以上上回る候補。調査には誤差があり、終盤ほど小さくなる。</p>
        <div class="tscroll"><table class="ptable poll"><thead><tr><th>選挙区・候補</th><th>何位／何人区</th><th>情勢</th><th>支持の広がり</th><th>動き</th></tr></thead><tbody>${rows || `<tr><td colspan="5">自党の候補がいない</td></tr>`}</tbody></table></div>
        ${polls.length > 30 ? `<p class="note">接戦に近い順に30区まで表示している。</p>` : ""}</div>
      <div class="sec"><div class="sec-h"><h2>選挙戦の行動</h2><span class="meta">選挙戦の点<span class="cp-pips">${[...Array(Sim.electionTurn.points(s))].map((_, i) => `<i class="${i < et.cp ? "on" : ""}"></i>`).join("")}</span></span></div>
        <p class="note">1つの行動に1点を使う。党首の遊説と応援演説は、1つの局面に1回まで。</p>${acts}</div></div>
      <div class="turn-foot"><span>資金 ${money(s.player.funds)}円・選挙戦の点 ${et.cp}</span><button class="btn primary" data-act="turnNext">${next}</button></div>`;
  }

  // 行動ごとの選挙区の選択。名前に行動の id を入れて、カードどうしで混ざらないようにする
  function pickers(a, dOpts) {
    if (!/^district/.test(a.needs || "")) return "";
    const n = Math.min(dOpts.length, a.needs === "districts3" ? 3 : a.needs === "districts2" ? 2 : 1);
    // 2つ目以降は、接戦に近い順の次の区を初めから選んでおく
    const withSel = [...Array(n)].map((_, i) => csel(`data-f="in-${a.id}-d${i}" aria-label="${esc(a.name)}の選挙区${i + 1}"`, dOpts, dOpts[i]?.[0]));
    const unit = Sim.campaign.byeOnlyTurn(S()) ? Sim.campaign.byeCampaign(S()).funds.unitCost : 1000;
    const units = a.id === "fundsAlloc" ? csel(`data-f="in-${a.id}-u" aria-label="金額"`, [1, 2, 3].map(u => [u, money(unit * u) + "円"]), 1) : "";
    return `<div class="info">${withSel.join(" ")} ${units}</div>`;
  }
  function args(id) {
    const g = n => document.querySelector(`[data-f="in-${id}-${n}"]`)?.value;
    const ds = ["d0", "d1", "d2"].map(g).filter(Boolean);
    return { districts: ds, district: ds[0], units: +(g("u") || 1) };
  }

  // 投票日
  function vote(s, et) {
    const range = Sim.electionTurn.seatRange(s);
    return `<div class="sec"><div class="sec-h"><h2>投票日</h2></div><p>選挙戦が終わった。最終の情勢調査では、予想 <b>${range.lo}〜${range.hi}議席</b>。</p></div>
      <div class="turn-foot"><span></span><button class="btn primary" data-act="turnVote">開票する →</button></div>`;
  }

  const redraw = () => { UI.c.bump(); UI.c.save(); UI.c.draw(); };
  Object.assign(H, {
    turnFix(d) { H[d.k](); V.screen = "turn"; UI.c.draw(); },
    turnKokuji() { const s = S(); V.turnMsg = null; Sim.electionTurn.kokuji(s); V.turnMsg = { tag: "公示", lines: ["候補を確定し、選挙費用を払った。選挙戦が始まった。"] }; redraw(); window.scrollTo({ top: 0 }); },
    turnAct(d) {
      const s = S(), a = Sim.actions.byId(d.id), a2 = args(d.id), logLen = s.log.length;
      const r = Sim.actions.execute(s, d.id, a2);
      const lines = UI.text.lines(s, s.log.slice(logLen).filter(x => x.type !== "action"));
      V.turnMsg = { tag: r.ok ? "選挙戦" : "できなかった", lines: r.ok ? [`${a.name}を行った。`, ...lines] : [r.reason] };
      redraw();
    },
    turnNext() { V.turnMsg = null; Sim.electionTurn.endRound(S()); redraw(); window.scrollTo({ top: 0 }); },
    turnVote() { const s = S(); V.turnMsg = null; Sim.electionTurn.finish(s); V.screen = "game"; UI.game.afterMonth(V.turnBefore, { afterElectionTurn: true }); },
  });
  UI.turn = { html };
})();
