"use strict";
// 23.1 結党画面
(() => {
  const { esc, V, H, themeToggle } = UI.c;
  const GROUPS = [{ title: "既成政党の流れ", keys: ["minsha", "center", "conservative", "progressive"] }, { title: "新興政党の型", keys: ["tisza", "reform", "afd", "africa", "independent"] }];
  const LINE = { minsha: "労組と組織票を軸に、堅実に積む", center: "どの層にも少しずつ届く", conservative: "業界団体と高齢・地域を基盤にする", progressive: "若年・子育て層に強い", tisza: "SNSと地方行脚で無党派をつかむ", reform: "支持は伸びやすいが、信頼が低い", afd: "支部とネットで伸ばす。反発も強い", africa: "集会で若者を動員する", independent: "組織に頼らない。信頼が高い" };
  function init(type = "minsha") {
    const f = V.form || {}; const p = type === "custom" ? Sim.state.customPreset(f.axes || [50, 50, 50, 50, 50], f.style ?? 50) : Data.presets[type];
    V.form = { type, name: f.touchedName ? f.name : p.name, short: f.touchedShort ? f.short : p.short, leader: f.leader || "", axes: [...(type === "custom" ? (f.axes || [50, 50, 50, 50, 50]) : p.axes)], style: type === "custom" ? (f.style ?? 50) : p.style, bases: type === "custom" ? [...(f.bases || [])] : p.bases.map(b => b.id), membership: type === "custom" ? (f.membership || "dues") : (p.membership || "dues"), touchedName: f.touchedName, touchedShort: f.touchedShort, mode: f.mode || "founding", difficulty: f.difficulty || "easy" };
  }
  function preview() {
    const f = V.form, p = f.type === "custom" ? Sim.state.customPreset(f.axes, f.style) : Data.presets[f.type];
    const init0 = Data.partyInit[f.difficulty];
    const near = Object.keys(init0).filter(id => id !== "ind").map(id => ({ id, d: Math.round(Sim.util.vecDist(f.axes, Data.partyDefs[id].axes) / 2.2) })).sort((a, b) => a.d - b.d).slice(0, 2);
    // 看板政策の見込み（7.2）
    const gaps = Object.keys(Data.levers).map(l => { const ideal = Sim.votes.idealPlain(f.axes, l), d = Data.levers[l]; return { l, ideal, gap: Math.abs(ideal - d.value) / (d.max - d.min) }; }).sort((a, b) => b.gap - a.gap).slice(0, 2);
    return `<div><span>初期の支持率</span><b>${p.support.toFixed(1)}%</b></div><div><span>信頼</span><b>${Math.round(p.trust)}</b></div>
     <div class="near"><span>基盤（最大2つ）</span><b>${f.bases.length ? Sim.supporters.initialBases(f.axes, p, f.bases).map(b => `${esc(Sim.supporters.defOf(b.id).name)} ${Math.round(b.value)}`).join("<br>") : "なし"}</b></div>
     <div class="near"><span>路線が近い党</span><b>${near.map(n => `${esc(Data.partyDefs[n.id].short)}（距離${n.d}）`).join("<br>")}</b></div>
     <div class="near"><span>看板政策（見込み）</span><b>${gaps.map(g => `${esc(Data.levers[g.l].name)}を${UI.c.leverText(g.l, Sim.votes.snap(g.l, g.ideal))}に`).join("<br>")}</b></div>`;
  }
  function html() {
    if (!V.form) init();
    const f = V.form, custom = f.type === "custom", sv = UI.c.loadSave();
    const btn = k => `<button class="type" data-act="pickType" data-k="${k}" aria-pressed="${f.type === k}"><b>${esc(Data.presets[k].name)}</b><span>${esc(LINE[k])}</span></button>`;
    return `<main class="setup">
    <header class="setup-head"><div class="vert" aria-hidden="true">結党</div><div><h1>党を立ち上げる</h1><p>2026年12月。既存の政党を離れた議員と新党を結成するか、議席0から始めるかを選ぶ。</p></div>${themeToggle()}</header>
    ${sv?.legacy ? `<div class="resume"><div>以前の版の保存データは読み込めません。新しく始めてください。</div></div>` : sv ? `<div class="resume"><div><small class="mut">前回の続き</small><br><b>${esc(sv.S.parties.player.name)}</b>　${Sim.util.dateText(sv.S.t)}　支持率${sv.S.parties.player.support.toFixed(1)}%</div><button class="btn" data-act="resume">続きから遊ぶ</button></div>` : ""}
    <div class="rules"><div><b>2<small>回</small></b><span>月に動ける回数（首相と選挙の前の月は3回）</span></div><div><b>毎年</b><span>12月に年次決算。2037年12月に総決算。その後も続けられる</span></div><div><b>連立</b><span>政権に入れるかは、選挙のあとの連立交渉で決まる</span></div></div>
    <div class="setup-body">
     <section class="types" aria-label="党の型">${GROUPS.map(g => `<h2>${g.title}</h2>${g.keys.map(btn).join("")}`).join("")}<h2>自分で決める</h2>
      <button class="type" data-act="pickType" data-k="custom" aria-pressed="${custom}"><b>ゼロから作る</b><span>5つの路線と活動の傾向を決める</span></button></section>
     <section class="sheet" aria-label="結党届"><div class="sheet-t"><h2>結党届</h2></div>
      <p class="sheet-sub">${custom ? "つまみを動かして、党の立ち位置を決める。" : esc(Data.presets[f.type].desc)}</p>
      <div class="fields"><div class="field f1"><label for="fName">政党名</label><input id="fName" data-in="name" value="${esc(f.name)}" maxlength="16" autocomplete="off"></div>
       <div class="field"><label for="fShort">略称</label><input id="fShort" data-in="short" value="${esc(f.short)}" maxlength="6" autocomplete="off"></div>
       <div class="field"><label for="fLeader">党首名</label><input id="fLeader" data-in="leader" value="${esc(f.leader)}" placeholder="党首" maxlength="10" autocomplete="off"></div></div>
      <div class="axes"><h3>路線${custom ? "" : "（型で決まっている）"}</h3>
       ${UI.c.AXES.map((a, i) => `<div class="axis"><b>${a.name}</b><div class="poles"><span>${a.lo}</span><span>${a.hi}</span></div><input type="range" min="0" max="100" step="5" value="${f.axes[i]}" data-in="axis" data-i="${i}" ${custom ? "" : "disabled"} aria-label="${a.name}"></div>`).join("")}
       <div class="axis"><b>活動の傾向</b><div class="poles"><span>地域を回る</span><span>SNSと集会</span></div><input type="range" min="0" max="100" step="5" value="${f.style}" data-in="style" ${custom ? "" : "disabled"} aria-label="活動の傾向"></div></div>
      <div class="axes"><h3>基盤（最大2つまで。選ばなくてもよい）</h3>
       <p class="sheet-sub">党が関係を作る相手を選ぶ。選んだ基盤だけバーが出て、補欠選挙と地方選挙の動員力になる。型ごとに既定の基盤が入っている。</p>
       <div class="base-grid">${Data.bases.map(d => { const on = f.bases.includes(d.id); return `<button class="type" data-act="pickBase" data-k="${d.id}" aria-pressed="${on}" ${!on && f.bases.length >= 2 ? "disabled" : ""}><b>${esc(d.name)}</b><span>${esc(d.desc)}動員力×${d.mob}</span></button>`; }).join("")}</div></div>
      <div class="start-stats" id="setupStats">${preview()}</div>
      <div class="fields"><div class="field"><label>開始の形</label><button class="type" data-act="pickMode" data-k="founding" aria-pressed="${f.mode === "founding"}"><b>新党結成</b><span>衆院6・参院3、資金${UI.money(Data.scenarios[f.difficulty].funds.founding)}円で始める</span></button><button class="type" data-act="pickMode" data-k="zero" aria-pressed="${f.mode === "zero"}"><b>ゼロから</b><span>議席0で始める</span></button></div>
       <div class="field"><label>組織の形</label><button class="type" data-act="pickOrg" data-k="dues" aria-pressed="${f.membership !== "open"}"><b>党員制</b><span>党費を集める。地方組織が強い</span></button><button class="type" data-act="pickOrg" data-k="open" aria-pressed="${f.membership === "open"}"><b>党員を作らない</b><span>サポーター制。党費なし、寄付とネットで戦う</span></button></div>
       <div class="field"><label>難易度</label><button class="type" data-act="pickDiff" data-k="easy" aria-pressed="${f.difficulty === "easy"}"><b>易しい</b><span>2024年衆院選の議席。与党は自民・公明</span></button><button class="type" data-act="pickDiff" data-k="hard" aria-pressed="${f.difficulty === "hard"}"><b>難しい</b><span>2026年衆院選の議席。与党は自民・維新</span></button></div></div>
      <div class="sheet-foot"><button class="btn primary" data-act="start">結党する</button><p>毎月、報告を読み、行動を選び、月を締める。</p></div></section></div></main>`;
  }
  Object.assign(H, {
    pickType(d) { init(d.k); UI.c.draw(); if (matchMedia("(max-width:700px)").matches) document.querySelector(".sheet")?.scrollIntoView({ behavior: "smooth" }); },
    pickMode(d) { V.form.mode = d.k; UI.c.draw(); },
    pickDiff(d) { V.form.difficulty = d.k; UI.c.draw(); },
    pickOrg(d) { V.form.membership = d.k; UI.c.draw(); },
    pickBase(d) { const b = V.form.bases; V.form.bases = b.includes(d.k) ? b.filter(x => x !== d.k) : b.length < 2 ? [...b, d.k] : b; UI.c.draw(); },
    start() {
      const f = V.form;
      UI.c.S = Sim.state.newGame(f.type, { name: f.name, short: f.short, leader: f.leader, axes: f.axes, style: f.style, bases: f.bases, mode: f.mode, difficulty: f.difficulty, membership: f.membership, seed: Math.floor(Math.random() * 1e9) });
      Object.assign(V, { screen: "game", tab: "desk", cat: "org", sel: null, sheet: null, dispatch: { tag: "結党", lines: UI.text.lines(UI.c.S, UI.c.S.log) }, confirmEnd: false, confirmReset: false });
      UI.c.bump(); UI.c.save(); UI.c.draw(); window.scrollTo(0, 0);
    },
    resume() { const d = UI.c.loadSave(); if (!d || d.legacy) return; UI.c.S = d.S; Object.assign(V, { screen: UI.c.S.electionTurn ? "turn" : "game", tab: "desk", sheet: null, turnBefore: null, turnMsg: null, turnNews: [], dispatch: { tag: "再開", lines: ["前回の続きから再開した。"] } }); UI.c.bump(); UI.c.draw(); window.scrollTo(0, 0); },
  });
  function onInput(t) {
    const k = t.dataset.in, f = V.form;
    if (k === "name") { f.name = t.value; f.touchedName = true; }
    else if (k === "short") { f.short = t.value; f.touchedShort = true; }
    else if (k === "leader") f.leader = t.value;
    else if (k === "axis") { f.axes[+t.dataset.i] = +t.value; const s = document.getElementById("setupStats"); if (s) s.innerHTML = preview(); }
    else if (k === "style") { f.style = +t.value; const s = document.getElementById("setupStats"); if (s) s.innerHTML = preview(); }
    else return false;
    return true;
  }
  UI.setup = { html, init, onInput };
})();
