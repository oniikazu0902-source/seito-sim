"use strict";
// 22.7 地盤：支部の都道府県選び、重点地域の指定、後援会づくりの画面と、党勢タブの「地盤」
(() => {
  const { esc, money, seatBadge, V, H } = UI.c;
  const S = () => UI.c.S;
  const G = () => Sim.stronghold;
  const F = () => V.sheet.f = V.sheet.f || {};
  const bar = (v, max = 100) => `<i class="gbar"><em style="width:${Math.max(0, Math.min(100, v / max * 100))}%"></em></i>`;
  const prefVoters = pref => Data.districts.filter(d => d.pref === pref).reduce((a, d) => a + d.voters, 0);
  const shell = (title, lead, body, foot) => `<div class="overlay" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sheet2 wide"><div class="sheet2-h"><h2>${esc(title)}</h2><button class="btn ghost" data-act="sheetClose">閉じる</button></div><div class="sheet2-b">${lead ? `<p class="lead">${lead}</p>` : ""}${body}</div>${foot ? `<div class="sheet2-f">${foot}</div>` : ""}</div></div>`;

  // 支部を作る：都道府県を選ぶ
  function branchPref() {
    const s = S(), P = s.player, g = G(); g.ensure(s);
    const homes = {}; for (const c of [...P.candidateList, ...P.legislators]) if (c.home) homes[c.home] = (homes[c.home] || 0) + 1;
    const rows = Data.prefTable.map(r => r[0]).map(pref => ({ pref, b: g.branchesIn(s, pref), base: P.prefBase[pref] || 0, h: homes[pref] || 0, v: prefVoters(pref), n: Data.districts.filter(d => d.pref === pref).length }))
      .sort((a, c) => (c.b > 0) - (a.b > 0) || c.h - a.h || c.v - a.v)
      .map(x => { const full = x.b >= g.PREF_CAP_BRANCH;
        return `<button class="pick-card ${full ? "off" : ""}" data-act="branchGo" data-k="${esc(x.pref)}" ${full ? "disabled" : ""}>
          <span class="pc-main"><b>${esc(x.pref)}</b>${x.h ? `<em class="home">候補者の地元 ${x.h}人</em>` : ""}${full ? `<em class="warn">上限</em>` : ""}</span>
          <span class="pc-stats"><span>支部 <b>${x.b}/${g.PREF_CAP_BRANCH}</b></span><span>地盤 ${bar(x.base)}<b>${Math.round(x.base)}</b></span><span>衆院の区 <b>${x.n}</b></span><span>有権者 <b>${Math.round(x.v / 10000)}万人</b></span></span></button>`; }).join("");
    const why = Sim.actions.lock(s, Sim.actions.byId("branch"));
    return shell("支部を作る都道府県", `支部のある県は、地域の支持者が活動を続け、地盤が毎月育つ（支部1つで下限15、さらに毎月+0.8）。費用 ${money(1000)}円・行動枠1。${why ? `<b class="warn">${esc(why)}</b>` : ""}`, `<div class="pick-list flat">${rows}</div>`);
  }


  // 地方議員を国政に送る：引き上げる県を選ぶ（22.2、28.2）
  function localPref() {
    const s = S(), P = s.player, g = G(); g.ensure(s);
    const rows = Sim.local.byPrefList(s.parties.player).filter(x => x.prefAssembly > 0)
      .map(x => `<button class="pick-card" data-act="localPrefGo" data-k="${esc(x.pref)}">
        <span class="pc-main"><b>${esc(x.pref)}</b><em class="home">地元は${esc(x.pref)}</em></span>
        <span class="pc-stats"><span>県議 <b>${x.prefAssembly}人</b></span><span>市町村議 <b>${x.muniAssembly}人</b></span><span>地盤 ${bar(P.prefBase[x.pref] || 0)}<b>${Math.round(P.prefBase[x.pref] || 0)}</b></span><span>支部 <b>${g.branchesIn(s, x.pref)}</b></span></span></button>`).join("");
    const why = Sim.actions.lock(s, Sim.actions.byId("localToNational"));
    return shell("引き上げる県", `選んだ県の県議1人が候補者になり、地元はその県になる（地元の選挙区で得票が上がる）。その県の県議が1人減る。費用 ${money(100)}円・行動枠1。県議の多い順。${why ? `<b class="warn">${esc(why)}</b>` : ""}`, `<div class="pick-list flat">${rows || `<p class="note">自党の県議がいない。</p>`}</div>`);
  }

  // 重点地域を決める
  const KINDS = [["pref", "都道府県"], ["block", "比例ブロック"], ["type", "地域の種類"], ["district", "衆院の選挙区"]];
  function focus() {
    const s = S(), P = s.player, g = G(); g.ensure(s);
    const f = F(); f.list = f.list || P.focus.map(x => ({ ...x })); f.kind = f.kind || "pref";
    const has = (k, key) => f.list.some(x => x.kind === k && x.key === key);
    const slots = g.slots(s), cost = f.list.reduce((a, x) => a + g.FOCUS[x.kind].cost, 0);
    const tabs = `<div class="subs">${KINDS.map(([k, n]) => `<button class="sub" data-act="focusKind" data-k="${k}" aria-pressed="${f.kind === k}">${n}<small>${money(g.FOCUS[k].cost)}円/月</small></button>`).join("")}</div>`;
    const desc = { pref: "1つの都道府県の地盤を毎月+4。狭く深く育てる。", block: "ブロック内のすべての都道府県の地盤を毎月+1.5。広く浅く育てる。", type: "全国の「大都市・都市・地方」のどれかの区で、自党の得票を上げる（上限60、毎月+1.2）。", district: "1つの衆院の選挙区を毎月+6（その県にも+0.5）。安く、ピンポイントで勝ちに行く。" }[f.kind];
    let items = [];
    if (f.kind === "pref") items = Data.prefTable.map(r => r[0]).sort((a, b) => (P.prefBase[b] || 0) - (P.prefBase[a] || 0) || prefVoters(b) - prefVoters(a)).map(k => ({ k, label: k, sub: `地盤 ${Math.round(P.prefBase[k] || 0)}・支部 ${g.branchesIn(s, k)}`, v: P.prefBase[k] || 0 }));
    if (f.kind === "block") items = Object.entries(Data.blocks).map(([k, [n]]) => { const ps = Data.prefTable.filter(r => r[2] === k).map(r => r[0]); const avg = ps.reduce((a, x) => a + (P.prefBase[x] || 0), 0) / ps.length; return { k, label: n, sub: `${ps.length}都道府県・地盤の平均 ${Math.round(avg)}`, v: avg }; });
    if (f.kind === "type") items = Object.entries(g.TYPE_NAME).map(([k, n]) => ({ k, label: n, sub: `${Data.districts.filter(d => d.type === k).length}区・地盤 ${Math.round(P.typeBase[k] || 0)}`, v: (P.typeBase[k] || 0) / .6 }));
    if (f.kind === "district") {
      const mine = new Set([...P.candidateList, ...P.legislators].map(c => c.district).filter(Boolean));
      const prefSet = new Set(Object.keys(P.branchPrefs));
      items = Data.districts.filter(d => mine.has(d.id) || prefSet.has(d.pref) || P.districtBase[d.id]).map(d => ({ k: d.id, label: d.id, sub: `${mine.has(d.id) ? "自党の候補あり・" : ""}区の地盤 ${Math.round(P.districtBase[d.id] || 0)}`, v: P.districtBase[d.id] || 0, mine: mine.has(d.id) })).sort((a, b) => b.mine - a.mine || b.v - a.v);
    }
    const list = items.map(x => `<button class="pick-card ${has(f.kind, x.k) ? "on" : ""}" data-act="focusToggle" data-k="${esc(x.k)}" aria-pressed="${has(f.kind, x.k)}">
      <span class="pc-main"><b>${esc(x.label)}</b>${has(f.kind, x.k) ? `<em class="best">重点</em>` : ""}</span><span class="pc-stats"><span>${bar(x.v)}</span><span>${esc(x.sub)}</span></span></button>`).join("");
    const chosen = f.list.map((x, i) => `<span class="chip-sel">${esc(g.FOCUS[x.kind].name)}：${esc(g.focusLabel(x))}<button class="x" data-act="focusRemove" data-k="${i}" aria-label="外す">×</button></span>`).join("") || `<span class="note">まだ選んでいない</span>`;
    const over = f.list.length > slots;
    const body = `<div class="focus-top"><div><b>選んだ重点（${f.list.length}/${slots}）</b><div class="chips">${chosen}</div></div><div class="focus-cost"><span>毎月の活動費</span><b>${money(cost)}円</b></div></div>
      ${tabs}<p class="note">${desc}</p>${f.kind === "district" ? `<p class="note">自党の候補がいる区と、支部のある県の区を出している。</p>` : ""}<div class="pick-list flat">${list}</div>`;
    const foot = `<button class="btn primary" data-act="focusGo" ${over ? "disabled" : ""}>この重点で決める</button>${over ? `<span class="why">重点は${slots}つまで（支部15ごとに1つ増える）</span>` : `<span class="why">行動枠は使わない。活動費は毎月の支出に入る</span>`}`;
    return shell("重点地域を決める", `指定のしかたは4つ。組み合わせて選べる。重点を外した地域の地盤は、支部が支えられる分まで少しずつ下がる。`, body, foot);
  }

  // 後援会を作る：候補者を選ぶ
  function koenkai() {
    const s = S(), P = s.player;
    const res = UI.c.forecast().res;
    const people = [...P.legislators, ...P.candidateList].filter(c => c.district || c.upperDistrict);
    const rows = people.map(c => { const at = c.district || c.upperDistrict, d = res.districts.find(x => x.id === c.district), me = d?.candidates.find(x => x.personId === c.id);
      return { c, at, r: me ? (me.won ? 1.1 : me.ratio) : 0 }; }).sort((a, b) => Math.abs(1 - a.r) - Math.abs(1 - b.r))
      .map(({ c, at, r }) => `<button class="pick-card" data-act="koenkaiGo" data-k="${c.id}">
        <span class="pc-main"><b>${esc(c.name)}</b>${c.district ? `<em class="${r >= 1 ? "home" : r > .85 ? "best" : "warn"}">${r >= 1 ? "当選圏" : r > .85 ? "接戦" : "劣勢"}</em>` : `<em class="home">参院</em>`}${seatBadge(c)}</span>
        <span class="pc-sub">${esc(at)}${c.koenkaiAt && c.koenkaiAt !== at ? `（後援会は ${esc(c.koenkaiAt)} にある。作ると、こちらに移して半分から）` : ""}</span>
        <span class="pc-stats"><span>後援会 ${bar(c.koenkai || 0)}<b>${Math.round(c.koenkai || 0)}</b></span><span>当選ラインとの比 <b>${r >= 1 ? "当選圏" : r.toFixed(2)}</b></span></span></button>`).join("");
    return shell("後援会を作る候補者", `後援会を作ると、その候補の、その区での得票が上がる（後援会100で×1.4。1回で+${Data.TUNING.KOENKAI_GAIN}、毎月−0.5）。同じ県のほかの区に移っても半分は効く。費用 ${money(Data.TUNING.KOENKAI_COST)}円・行動枠1。接戦の順に並べている。`, `<div class="pick-list flat">${rows || `<p class="note">衆院・参院の選挙区に立てた候補者がいない。</p>`}</div>`);
  }

  // 党勢タブの「地盤」
  function section() {
    const s = S(), P = s.player, g = G(); g.ensure(s);
    const top = Data.prefTable.map(r => r[0]).map(p => ({ p, v: P.prefBase[p] || 0, b: g.branchesIn(s, p) })).filter(x => x.v > 0 || x.b > 0).sort((a, b) => b.v - a.v).slice(0, 12);
    const fk = (kind, key) => P.focus.some(x => x.kind === kind && x.key === key);
    const rows = top.map(x => `<tr><td>${esc(x.p)}${fk("pref", x.p) ? ` <span class="tag">重点</span>` : ""}</td><td>${"●".repeat(x.b)}<span class="mute">${"○".repeat(g.PREF_CAP_BRANCH - x.b)}</span></td><td>${bar(x.v)} ${Math.round(x.v)}</td><td>×${(1 + Data.TUNING.BASE_PREF_K * x.v / 100).toFixed(2)}</td></tr>`).join("");
    const types = Object.entries(g.TYPE_NAME).map(([k, n]) => `<span>${n} ${bar(P.typeBase[k] || 0, 60)} ${Math.round(P.typeBase[k] || 0)}</span>`).join("");
    const dist = Object.entries(P.districtBase).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${esc(k)} ${Math.round(v)}`).join("、");
    const foc = P.focus.map(x => `${g.FOCUS[x.kind].name}：${g.focusLabel(x)}`).join("、") || "なし";
    return `<div class="sec"><div class="sec-h"><h2>地盤</h2><span class="meta">支部 ${g.totalBranches(s)}・重点 ${P.focus.length}/${g.slots(s)}・活動費 ${money(g.focusCost(s))}円/月</span></div>
      <p class="note">地盤が高い県ほど、自党の選挙区の得票が上がる（地盤100で×3）。比例の得票にも少し効く。</p>
      <table class="ptable"><thead><tr><th>都道府県</th><th>支部</th><th>地盤</th><th>得票の倍率</th></tr></thead><tbody>${rows || `<tr><td colspan="4">まだ地盤がない</td></tr>`}</tbody></table>
      <div class="gtypes">${types}</div>
      <p class="note">重点：${esc(foc)}${dist ? `。選挙区の地盤：${dist}` : ""}</p>
      <div class="go-row"><button class="btn" data-act="goto" data-id="branch">支部を作る →</button><button class="btn" data-act="goto" data-id="focus">重点地域を決める →</button><button class="btn" data-act="goto" data-id="koenkai">後援会を作る →</button></div></div>`;
  }

  Object.assign(H, {
    branchGo(d) { UI.game.exec("branch", { _fromSheet: true, pref: d.k }); V.sheet = null; UI.c.draw(); },
    localPrefGo(d) { UI.game.exec("localToNational", { _fromSheet: true, pref: d.k }); V.sheet = null; UI.c.draw(); },
    koenkaiGo(d) { UI.game.exec("koenkai", { _fromSheet: true, id: d.k }); V.sheet = null; UI.c.draw(); },
    focusKind(d) { F().kind = d.k; UI.c.draw(); },
    focusToggle(d) { const f = F(), i = f.list.findIndex(x => x.kind === f.kind && x.key === d.k); if (i >= 0) f.list.splice(i, 1); else f.list.push({ kind: f.kind, key: d.k }); UI.c.draw(); },
    focusRemove(d) { F().list.splice(+d.k, 1); UI.c.draw(); },
    focusGo() { const f = F(); UI.game.exec("focus", { _fromSheet: true, list: f.list }); V.sheet = null; UI.c.draw(); },
  });
  UI.ground = { branchPref, localPref, focus, koenkai, section };
})();
