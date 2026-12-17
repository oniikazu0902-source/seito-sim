"use strict";
// 画面の共通部品と状態。計算は Sim に任せる（25.6）
(() => {
  const root = () => document.getElementById("root");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = n => Math.round(n || 0).toLocaleString("ja-JP");
  const money = n => { n = Math.round(n || 0); const neg = n < 0; n = Math.abs(n); const s = n >= 10000 ? `${Math.floor(n / 10000)}億${n % 10000 ? (n % 10000).toLocaleString("ja-JP") + "万" : ""}` : n.toLocaleString("ja-JP") + "万"; return (neg ? "−" : "") + s; };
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
  function draw() {
    const r = root(); if (!r) return;
    let html;
    if (V.screen === "setup") html = UI.setup.html();
    else if (V.screen === "election") html = UI.election.html();
    else if (V.screen === "turn") html = UI.turn.html();
    else html = UI.game.html();
    r.innerHTML = html + (V.sheet && (V.screen === "game" || V.screen === "turn") ? UI.sheets.html() : "") + (V.picker && (V.screen === "game" || V.screen === "turn") ? UI.tabs.picker() : "");
    document.title = S && V.screen !== "setup" ? `${S.parties.player.short} ${Sim.util.dateText(S.t)} | 政党シミュレーション` : "政党シミュレーション";
    if (V.screen === "election") UI.election.animate();
    V.enter = false;
  }
  function bump() { V.version++; if (S) Sim.cache.touch(S); }
  UI.c = { root, esc, fmt, money, sgn, pct, ME, col, sn, AXES, leverText, V, H, draw, save, loadSave, forecast, bump, get S() { return S; }, set S(v) { S = v; }, SAVE_KEY };
  UI.money = money;
})();
