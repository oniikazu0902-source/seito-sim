"use strict";
// 画面の共通部品と状態。計算は Sim に任せる（25.6）
(() => {
  const root = () => document.getElementById("root");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = n => Math.round(n || 0).toLocaleString("ja-JP");
  const money = Sim.util.money; // 23章 1億円以上は億で出す
  const sgn = (n, d = 0) => (n > 0 ? "+" : n < 0 ? "−" : "±") + Math.abs(n).toFixed(d);
  const pct = (v, max) => Math.round(Sim.util.clamp((v || 0) / (max || 1), 0, 1) * 100);
  const ME = Data.ownColor.base;
  // 23章 自党の色は状態に持つ（他党と近いときはずらしてある）。画面の朱色（--me など）も同じ色から作る
  const col = (S, id) => S.parties[id]?.color || (id === "player" ? ME : "#b7b2a5");
  const rgbOf = h => [1, 3, 5].map(i => parseInt(String(h).slice(i, i + 2), 16));
  const hexOf = c => "#" + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  const shade = (h, f) => hexOf(rgbOf(h).map(v => v * f));
  const tint = (h, f) => hexOf(rgbOf(h).map(v => v + (255 - v) * f));
  const mix = (a, b, f) => { const x = rgbOf(a), y = rgbOf(b); return hexOf(x.map((v, i) => v + (y[i] - v) * f)); };
  const OWN_VARS = ["--me", "--me-d", "--me-text", "--accent", "--accent-text", "--me-row"];
  function applyOwnColor() {
    const rootEl = document.documentElement, dark = rootEl.dataset.theme === "dark";
    const c = S?.parties?.player?.color;
    if (!c || V.screen === "setup") { for (const k of OWN_VARS) rootEl.style.removeProperty(k); return; }
    const vars = dark
      ? { "--me": shade(c, .9), "--me-d": shade(c, .75), "--me-text": tint(c, .45), "--me-row": mix("#221f1a", c, .28) }
      : { "--me": c, "--me-d": shade(c, .78), "--me-text": shade(c, .72), "--me-row": mix("#f8f4ea", c, .12) };
    vars["--accent"] = vars["--me"]; vars["--accent-text"] = vars["--me-text"];
    for (const [k, v] of Object.entries(vars)) rootEl.style.setProperty(k, v);
  }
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
  // 隣り合う段階は色の間隔を広く取り、表情でも分ける。色だけに頼ると、とても高い（ピンク）と
  // 高い（オレンジ）が小さい表示でほとんど同じに見えるためである。0は目を細めた笑顔で口を開け、
  // 1は丸い目で笑い、4は目をぎゅっと閉じて（＞＜）口を波打たせる
  const FACE_COLORS = ["#ec2a8a", "#fb8c00", "#fdd835", "#42a5f5", "#9575cd"];
  const faceSVG = (level, label = "") => {
    const ink = "#462d28";
    const eyes = [
      `<path d="M6.3 10.6 Q8.5 8.2 10.7 10.6 M13.3 10.6 Q15.5 8.2 17.7 10.6" stroke="${ink}" stroke-width="1.9" fill="none" stroke-linecap="round"/>`,
      `<circle cx="8.5" cy="10" r="1.6" fill="${ink}"/><circle cx="15.5" cy="10" r="1.6" fill="${ink}"/>`,
      `<circle cx="8.5" cy="10" r="1.6" fill="${ink}"/><circle cx="15.5" cy="10" r="1.6" fill="${ink}"/>`,
      `<circle cx="8.5" cy="10" r="1.6" fill="${ink}"/><circle cx="15.5" cy="10" r="1.6" fill="${ink}"/>`,
      `<path d="M6.6 8.6 L10.2 10 L6.6 11.4 M17.4 8.6 L13.8 10 L17.4 11.4" stroke="${ink}" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    ][level];
    const mouth = [
      `<path d="M7.4 13.6 Q12 19.4 16.6 13.6 Q12 15.8 7.4 13.6 Z" fill="${ink}"/>`,
      `<path d="M7 14 Q12 19 17 14" stroke="${ink}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
      `<path d="M8 16 L16 16" stroke="${ink}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
      `<path d="M7 18 Q12 13 17 18" stroke="${ink}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
      `<path d="M8 17 Q10 15 12 17 Q14 19 16 17" stroke="${ink}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
    ][level];
    return `<svg width="22" height="22" viewBox="0 0 24 24" style="vertical-align:-5px" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title><circle cx="12" cy="12" r="10.6" fill="${FACE_COLORS[level]}" stroke="rgba(70,45,40,.35)"/>${eyes}${mouth}</svg>`;
  };
  // 26.2 能力は全員、五段階の色付きの顔で出す（ピンクとても高い・オレンジ高い・黄色ふつう・青低い・紫とても低い）。数字は出さない
  const ABILITY_LABELS = ["とても高い", "高い", "ふつう", "低い", "とても低い"];
  const abilityFace = (m, k) => { const lv = Sim.people.shownAbilityLevel(m, k); return faceSVG(lv, ABILITY_LABELS[lv]); };
  const abilityFaceValue = v => { const lv = Sim.people.abilityLevel(v ?? 5); return faceSVG(lv, ABILITY_LABELS[lv]); };
  // 選挙協力の区選びと擁立状況で同じ区の行・候補の札・固定バーを使う（部品を二重に持たない）。
  // 行は区名と情勢（pact-meta）と印（pact-tags）を左に、操作や候補の札を右に置く形。
  // 選挙協力では右に「調整を要求する／自党が降りる」のボタンを、擁立状況では候補の札を置く
  const districtRow = ({ title, titleHtml = null, meta = "", tags = "", mainExtra = "", side = "", cls = "", attrs = "" }) =>
    `<div class="pact-row district-row ${cls}" ${attrs}><div class="pact-main"><b>${titleHtml ?? esc(title)}</b>${meta ? `<span class="pact-meta">${meta}</span>` : ""}<span class="pact-tags">${tags}</span>${mainExtra}</div>${side}</div>`;
  const districtBar = inner => `<div class="pact-bar district-bar">${inner}</div>`;
  // 候補の札：党名・候補者名・印・票数と割合。marks と extra は呼び出し側で組み立てたHTML
  const candidateChip = (S, c, { valid = 0, marks = "", extra = "", cls = "", showVotes = false } = {}) =>
    `<span class="cand ${c.party === "player" ? "mine" : ""} ${cls}" style="--pc:${col(S, c.party)}"><b>${esc(sn(S, c.party))}</b>${esc(c.name)}${marks}${c.won ? "<i>優勢</i>" : ""}${showVotes ? `<small>${fmt(c.votes)}票${valid ? `（${(c.votes / valid * 100).toFixed(1)}%）` : ""}</small>` : ""}${extra}</span>`;
  const droppedChip = (S, party, label) =>
    `<span class="cand dropped ${party === "player" ? "mine" : ""}" style="--pc:${col(S, party)}"><b>${esc(sn(S, party))}</b>${esc(label)}</span>`;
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
  // 23章 ダークモードのトグル。初めは端末の設定に追従し、トグルで選んだら
  // その設定を覚えて次回も優先する。切り替えでは画面を描き直さず、色だけを替える
  const THEME_KEY = "seito-sim-theme";
  const savedTheme = () => { try { const t = localStorage.getItem(THEME_KEY); return t === "dark" || t === "light" ? t : null; } catch (e) { return null; } };
  const currentTheme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  function applyTheme(theme, save = false) {
    document.documentElement.dataset.theme = theme;
    const meta = document.getElementById("themeColor"); if (meta) meta.content = theme === "dark" ? "#2c2822" : "#1d1b17";
    if (save) { try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* 保存できない環境では今回だけ効く */ } }
    document.querySelectorAll('[data-act="themeToggle"]').forEach(b => {
      b.setAttribute("aria-pressed", String(theme === "dark"));
      b.title = theme === "dark" ? "ライトモードに切り替える" : "ダークモードに切り替える";
    });
  }
  if (!document.documentElement.dataset.theme) applyTheme(savedTheme() || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  // まだトグルで選んでいないあいだは、端末の設定の変更にも追従する
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", e => { if (!savedTheme()) applyTheme(e.matches ? "dark" : "light"); });
  const themeToggle = () => `<button type="button" class="theme-toggle" data-act="themeToggle" aria-pressed="${currentTheme() === "dark"}" aria-label="ダークモード" title="${currentTheme() === "dark" ? "ライトモードに切り替える" : "ダークモードに切り替える"}"><span class="theme-toggle-label">ダーク</span><span class="theme-switch" aria-hidden="true"><span class="theme-knob"></span></span></button>`;
  // 12.3 見込みは重いので、月と操作の回数ごとに1回だけ計算する
  const forecast = () => Sim.elections.forecastLower(S);
  const H = { themeToggle() { applyTheme(currentTheme() === "dark" ? "light" : "dark", true); applyOwnColor(); } };
  // 描き直しても、押したボタンの位置がずれないようにする。内側のスクロール位置、ページのスクロール位置、押したボタンへの焦点を覚えて戻す。
  // 別の画面や別のシートに変わったときは戻さない
  const scrollKey = () => `${V.screen}:${V.sheet?.kind || ""}:${V.picker ? "p" : ""}`;
  // 23章 ボタンを押すと追加のボタンや欄が出て、押したボタン自体がずれる形をなくす。
  // 押した要素の画面上の位置を覚え、描き直したあとに同じ要素が同じ位置に来るよう
  // スクロールを合わせる（上に追加表示されても、閉じた欄の分だけ上に詰まっても）。
  // 展開する内容は元のボタンの下に出すこと、場所を先に確保することは各画面でも守る
  let press = null;
  const pressSel = el => {
    const d = el.dataset || {};
    if (d.act) return `[data-act="${CSS.escape(d.act)}"]` + ["k", "id", "d", "v", "h"].filter(k => d[k] !== undefined).map(k => `[data-${k}="${CSS.escape(d[k])}"]`).join("");
    if (d.f) return `[data-f="${CSS.escape(d.f)}"]${el.value !== undefined && (el.type === "checkbox" || el.type === "radio") ? `[value="${CSS.escape(el.value)}"]` : ""}`;
    if (d.in) return `[data-in="${CSS.escape(d.in)}"]${d.id !== undefined ? `[data-id="${CSS.escape(d.id)}"]` : ""}${d.d !== undefined ? `[data-d="${CSS.escape(d.d)}"]` : ""}${d.b !== undefined ? `[data-b="${CSS.escape(d.b)}"]` : ""}`;
    return null;
  };
  function notePress(el) {
    const r = root(); if (!el || !r || !r.contains(el)) return;
    // 自前のドロップダウンは、開くボタン自体の位置を覚える（候補を選ぶと欄が描き直される）
    const box = el.closest?.(".csel");
    if (box && (el.classList.contains("csel-btn") || el.classList.contains("csel-opt"))) {
      const input = box.querySelector("input[type=hidden]"), btn = box.querySelector(".csel-btn");
      if (!input || !btn) return;
      const rect = btn.getBoundingClientRect();
      const extra = ["id", "d", "b"].filter(k => input.dataset[k] !== undefined).map(k => `[data-${k}="${CSS.escape(input.dataset[k])}"]`).join("");
      press = { at: Date.now(), key: scrollKey(), csel: (input.dataset.f ? `input[data-f="${CSS.escape(input.dataset.f)}"]` : `input[data-in="${CSS.escape(input.dataset.in || "")}"]`) + extra, top: rect.top, left: rect.left };
      return;
    }
    const sel = pressSel(el); if (!sel) return;
    const rect = el.getBoundingClientRect();
    press = { at: Date.now(), key: scrollKey(), sel, idx: [...r.querySelectorAll(sel)].indexOf(el), top: rect.top, left: rect.left };
  }
  function anchorPress(r) {
    const p = press; press = null;
    if (!p || Date.now() - p.at > 2000 || p.key !== scrollKey()) return;
    let el = null;
    if (p.csel) el = r.querySelector(p.csel)?.closest(".csel")?.querySelector(".csel-btn");
    else { const list = [...r.querySelectorAll(p.sel)]; el = list[p.idx] || list[0]; }
    if (!el) return;
    const rect = el.getBoundingClientRect(), dy = rect.top - p.top, dx = rect.left - p.left;
    // 縦は、押した要素を含む一番内側の縦スクロールの枠（シートなど）、なければページを合わせる
    if (Math.abs(dy) > 1) {
      let sc = el.parentElement;
      while (sc && sc !== document.body) { const o = getComputedStyle(sc); if ((o.overflowY === "auto" || o.overflowY === "scroll") && sc.scrollHeight > sc.clientHeight) break; sc = sc.parentElement; }
      if (sc && sc !== document.body) sc.scrollTop += dy; else window.scrollBy(0, dy);
    }
    // 横は、表やタブの内側スクロールだけ合わせる（ページ自体は横に動かさない）
    if (Math.abs(dx) > 1) {
      let sc = el.parentElement;
      while (sc && sc !== document.body) { const o = getComputedStyle(sc); if ((o.overflowX === "auto" || o.overflowX === "scroll") && sc.scrollWidth > sc.clientWidth) break; sc = sc.parentElement; }
      if (sc && sc !== document.body) sc.scrollLeft += dx;
    }
  }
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
    applyOwnColor();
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
    anchorPress(r);
    document.title = S && V.screen !== "setup" ? `${S.parties.player.short} ${Sim.util.dateText(S.t)} | 政党シミュレーション` : "政党シミュレーション";
    if (V.screen === "election") UI.election.animate();
    V.enter = false;
  }
  function bump() { V.version++; if (S) Sim.cache.touch(S); }
  UI.c = { root, notePress, esc, fmt, money, sgn, pct, ME, col, applyOwnColor, sn, AXES, leverText, seatBadge, faceSVG, abilityFace, abilityFaceValue, lockIcon, districtRow, districtBar, candidateChip, droppedChip, themeToggle, csel, fillCsel, cselMulti, V, H, draw, save, loadSave, forecast, bump, get S() { return S; }, set S(v) { S = v; }, SAVE_KEY };
  UI.money = money;
})();
