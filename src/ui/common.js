"use strict";
// 画面の共通部品と状態。計算は Sim に任せる（25.6）
(() => {
  const root = () => document.getElementById("root");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = n => Math.round(n || 0).toLocaleString("ja-JP");
  const money = Sim.util.money; // 23章 1億円以上は億で出す
  const sgn = (n, d = 0) => (n > 0 ? "+" : n < 0 ? "−" : "±") + Math.abs(n).toFixed(d);
  const pct = (v, max) => Math.round(Sim.util.clamp((v || 0) / (max || 1), 0, 1) * 100);
  const ME = "#df3f26";
  const col = (S, id) => id === "player" ? ME : S.parties[id]?.color || "#b7b2a5";
  const sn = (S, id) => id === "player" ? S.parties.player.short : S.parties[id]?.short || id;
  const AXES = [
    { name: "経済", lo: "暮らしを守る再分配", hi: "成長と市場" }, { name: "社会", lo: "多様性と変化", hi: "伝統と秩序" },
    { name: "安全保障", lo: "抑制", hi: "強化" }, { name: "対外姿勢", lo: "国際協調", hi: "自国優先" }, { name: "組織", lo: "労組・団体", hi: "個人・ネット" },
  ];
  const leverText = (id, v) => { const d = Data.levers[id], lab = Data.leverLabel[id]; if (lab) return lab[Math.round(v)] ?? String(v); return `${Number.isInteger(d.step) ? fmt(v) : (+v).toFixed(d.step < .1 ? 2 : 1)}${d.unit}`; };
  // 23章 現職が比例選出か区選出かを、白抜きバッジで名前の横に出す（未当選の候補者には出さない）
  const seatBadge = p => {
    if (!p?.house) return "";
    const type = p.seatType || (p.house === "upper" ? (p.upperDistrict ? "smd" : "pr") : p.district ? "smd" : p.prBlock ? "pr" : null);
    if (!type) return "";
    const label = type === "pr" ? "比例選出" : "区選出";
    return `<span class="seat-badge ${type}" title="${label}">${label}</span>`;
  };
  // 28.3 ロックは鍵マークで出す。候補者リストと選挙協力の区選びで同じ印を使う（閉じた鍵＝固定中、開いた鍵＝未固定）
  // 色付きの顔（交渉の見込みと能力で同じ印を使う）。0ピンク・1オレンジ・2黄色・3青・4紫
  const faceSVG = (level, label = "") => { const c = ["#ff69a0", "#ff963c", "#f5c83c", "#5a96eb", "#9678c8"][level]; const mouth = ["M7 14 Q12 19 17 14", "M7 14 Q12 19 17 14", "M8 16 L16 16", "M7 18 Q12 13 17 18", "M8 17 Q10 15 12 17 Q14 19 16 17"][level]; return `<svg width="22" height="22" viewBox="0 0 24 24" style="vertical-align:-5px" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title><circle cx="12" cy="12" r="11" fill="${c}"/><circle cx="8.5" cy="10" r="1.6" fill="#462d28"/><circle cx="15.5" cy="10" r="1.6" fill="#462d28"/><path d="${mouth}" stroke="#462d28" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>`; };
  // 26.2 能力は全員、五段階の色付きの顔で出す（ピンクとても高い・オレンジ高い・黄色ふつう・青低い・紫とても低い）。数字は出さない
  const ABILITY_LABELS = ["とても高い", "高い", "ふつう", "低い", "とても低い"];
  const abilityFace = (m, k) => { const lv = Sim.people.shownAbilityLevel(m, k); return faceSVG(lv, ABILITY_LABELS[lv]); };
  const abilityFaceValue = v => { const lv = Sim.people.abilityLevel(v ?? 5); return faceSVG(lv, ABILITY_LABELS[lv]); };
  const lockIcon = on => `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M7 11V8a5 5 0 0 1 ${on ? "10 0v3" : "9.9-1.6"}"/><rect x="5" y="11" width="14" height="9" rx="1.5" fill="${on ? "currentColor" : "none"}"/></svg>`;
  // 23章 標準のリスト選択（<select>）は使わず、自前のドロップダウンで選ぶ。
  // 値は hidden input に持ち、選ぶと change を流すので、受け側は今までどおり data-f / data-in で読める。
  // 候補は開いたときにだけ作る。組閣のように候補が多い画面で、全役職分の候補ボタンを
  // 最初から描くと画面が固まるため、閉じているあいだは一覧を空にしておく
  const cselOpts = new Map(); let cselSeq = 0;
  const csel = (attrs, opts, cur) => {
    // 候補は [値, 文字, HTML] で渡せる。HTMLは色付きの顔のような印だけに使い、名前などは渡す側で esc する
    const o = opts.map(([v, t, h]) => [String(v), String(t), h || null]);
    const sel = o.find(([v]) => v === String(cur ?? "")) || o[0] || ["", "", null];
    const id = ++cselSeq; cselOpts.set(id, o);
    return `<span class="csel"><button type="button" class="csel-btn" data-csel aria-haspopup="listbox" aria-expanded="false"><span class="csel-val">${sel[2] ?? esc(sel[1])}</span><span class="csel-arrow" aria-hidden="true">▾</span></button><input type="hidden" ${attrs} value="${esc(sel[0])}"><span class="csel-list" role="listbox" data-csel-id="${id}" hidden></span></span>`;
  };
  const fillCsel = list => {
    if (!list || list.childElementCount) return;
    const cur = list.closest(".csel")?.querySelector("input[type=hidden]")?.value ?? "";
    list.innerHTML = (cselOpts.get(+list.dataset.cselId) || []).map(([v, t, h]) => `<button type="button" class="csel-opt" role="option" data-v="${esc(v)}" aria-selected="${v === cur}">${h ?? esc(t)}</button>`).join("");
  };
  // 複数選択はドロップダウンにせず、チェックボックスのリストで出す
  const cselMulti = (name, opts, cur) => `<div class="optlist csel-multi">${opts.map(([v, t]) => `<label class="opt"><input type="checkbox" data-f="${name}" value="${esc(v)}" ${(cur || []).map(String).includes(String(v)) ? "checked" : ""}> ${esc(t)}</label>`).join("")}</div>`;
  const V = { screen: "setup", tab: "desk", cat: "org", sel: null, form: null, dispatch: null, sheet: null, elec: null, flash: {}, compass: { x: 0, y: 2 }, version: 0, confirmEnd: false, confirmReset: false, resultTab: "all", resultFilter: {}, campaignBlock: "tokyo" };
  let S = null;
  const SAVE_KEY = "seito-sim-save-v2";
  function save() { try { if (S) localStorage.setItem(SAVE_KEY, Sim.state.serialize(S)); } catch (e) { /* 容量不足などは無視 */ } }
  function loadSave() {
    try { const raw = localStorage.getItem(SAVE_KEY); if (!raw) return localStorage.getItem("seito-sim-save-v1") ? { legacy: true } : null; return { S: Sim.state.deserialize(raw) }; }
    catch (e) { return { legacy: true }; }
  }
  // 12.3 見込みは重いので、月と操作の回数ごとに1回だけ計算する
  const forecast = () => Sim.elections.forecastLower(S);
  const H = {};
  // 描き直しても、押したボタンの位置がずれないようにする。内側のスクロール位置、ページのスクロール位置、押したボタンへの焦点を覚えて戻す。
  // 別の画面や別のシートに変わったときは戻さない
  const scrollKey = () => `${V.screen}:${V.sheet?.kind || ""}:${V.picker ? "p" : ""}`;
  const elKey = (e, i) => `${e.className}#${i}`;
  function saveScroll(r) {
    const nodes = [...r.querySelectorAll("*")].filter(e => e.scrollTop > 0 || e.scrollLeft > 0);
    const a = document.activeElement, d = a && r.contains(a) && a.dataset?.act ? a.dataset : null;
    return { key: scrollKey(), y: window.scrollY, nodes: nodes.map(e => [elKey(e, [...r.getElementsByClassName(e.className)].indexOf(e)), e.scrollTop, e.scrollLeft]),
      focus: d ? `[data-act="${CSS.escape(d.act)}"]${d.k !== undefined ? `[data-k="${CSS.escape(d.k)}"]` : ""}${d.id !== undefined ? `[data-id="${CSS.escape(d.id)}"]` : ""}` : null };
  }
  function restoreScroll(r, keep) {
    if (!keep || keep.key !== scrollKey()) return;
    for (const [k, top, left] of keep.nodes) {
      const [cls, i] = [k.slice(0, k.lastIndexOf("#")), +k.slice(k.lastIndexOf("#") + 1)];
      const e = [...r.getElementsByClassName(cls)][i]; if (e) { e.scrollTop = top; e.scrollLeft = left; }
    }
    if (window.scrollY !== keep.y) window.scrollTo(0, keep.y);
    if (keep.focus) r.querySelector(keep.focus)?.focus({ preventScroll: true });
  }
  function draw() {
    const r = root(); if (!r) return;
    cselOpts.clear(); cselSeq = 0;
    let html;
    if (V.screen === "setup") html = UI.setup.html();
    else if (V.screen === "election") html = UI.election.html();
    else if (V.screen === "turn") html = UI.turn.html();
    else html = UI.game.html();
    const keep = saveScroll(r);
    r.innerHTML = html + (V.sheet && (V.screen === "game" || V.screen === "turn") ? UI.sheets.html() : "") + (V.picker && (V.screen === "game" || V.screen === "turn") ? UI.tabs.picker() : "");
    restoreScroll(r, keep);
    document.title = S && V.screen !== "setup" ? `${S.parties.player.short} ${Sim.util.dateText(S.t)} | 政党シミュレーション` : "政党シミュレーション";
    if (V.screen === "election") UI.election.animate();
    V.enter = false;
  }
  function bump() { V.version++; if (S) Sim.cache.touch(S); }
  UI.c = { root, esc, fmt, money, sgn, pct, ME, col, sn, AXES, leverText, seatBadge, faceSVG, abilityFace, abilityFaceValue, lockIcon, csel, fillCsel, cselMulti, V, H, draw, save, loadSave, forecast, bump, get S() { return S; }, set S(v) { S = v; }, SAVE_KEY };
  UI.money = money;
})();
