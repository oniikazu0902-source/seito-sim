"use strict";
// 起動とイベントの受け口
(() => {
  const { V, H } = UI.c;
  const oldClose = H.sheetClose;
  H.sheetClose = d => { if (V.sheet?.kind === "result" && V.sheet.then) { V.sheet = { kind: V.sheet.then }; UI.c.draw(); return; } oldClose(d); };
  const closeCsel = except => document.querySelectorAll(".csel-list:not([hidden])").forEach(l => { if (l !== except) { l.hidden = true; l.closest(".csel")?.querySelector(".csel-btn")?.setAttribute("aria-expanded", "false"); } });
  document.addEventListener("click", e => {
    const opt = e.target.closest(".csel-opt"), btn = e.target.closest(".csel-btn");
    if (opt) { const box = opt.closest(".csel"), input = box.querySelector("input[type=hidden]"); UI.c.notePress(box.querySelector(".csel-btn")); input.value = opt.dataset.v; box.querySelector(".csel-val").textContent = opt.textContent; box.querySelectorAll(".csel-opt").forEach(o => o.setAttribute("aria-selected", String(o === opt))); closeCsel(); input.dispatchEvent(new Event("change", { bubbles: true })); return; }
    if (btn) { const list = btn.closest(".csel").querySelector(".csel-list"), open = list.hidden; closeCsel(list); if (open) UI.c.fillCsel(list); list.hidden = !open; btn.setAttribute("aria-expanded", String(open)); if (open) { const cur = list.querySelector('[aria-selected="true"]'); if (cur) list.scrollTop = Math.max(0, cur.offsetTop - list.clientHeight / 2); } return; }
    closeCsel();
    const t = e.target.closest("[data-act]"); if (!t || !document.getElementById("root").contains(t)) return; const f = H[t.dataset.act]; if (f) { UI.c.notePress(t); f(t.dataset, e); }
  });
  document.addEventListener("change", e => { const t = e.target; if (t.type !== "hidden" && (t.dataset.f || t.dataset.in)) UI.c.notePress(t); if (t.dataset.f) UI.sheets.onInput(t); else if (t.dataset.in) handleIn(t); });
  document.addEventListener("input", e => { const t = e.target; if (t.type !== "hidden" && (t.dataset.f || t.dataset.in)) UI.c.notePress(t); if (t.dataset.in && V.screen === "setup") UI.setup.onInput(t); else if (t.dataset.f && t.type === "range") UI.sheets.onInput(t); });
  function handleIn(t) {
    if (V.screen === "setup") { UI.setup.onInput(t); return; }
    if (UI.election.onInput(t)) return;
    const k = t.dataset.in;
    if (k === "prRank") { Sim.campaign.addPr(UI.c.S, t.dataset.b, t.dataset.id, +t.value); UI.c.bump(); UI.c.save(); }
    else if ((k === "prAdd" || k === "prRestore") && t.value) { const view = Sim.campaign.prListView(UI.c.S, t.dataset.b, UI.c.forecast().res.districts); Sim.campaign.addPr(UI.c.S, t.dataset.b, t.value, k === "prRestore" ? 1 : (view.length ? Math.min(10, Math.max(...view.map(e => e.rank)) + 1) : 1)); UI.c.bump(); UI.c.save(); }
    else if (k === "upPlace") { Sim.campaign.placeUpper(UI.c.S, t.dataset.id, t.value || null); UI.c.bump(); UI.c.save(); }
    else if (k === "upPrAdd" && t.value) { Sim.campaign.setUpperPr(UI.c.S, t.value, true); UI.c.bump(); UI.c.save(); }
    else if (k === "slatePlace" && t.value) { const s = UI.c.S; if (Sim.campaign.place(s, t.value, t.dataset.d)) Sim.campaign.setPr(s, Sim.elections.buildDistricts(s).find(x => x.id === t.dataset.d)?.block, t.value, 1); UI.c.bump(); UI.c.save(); }
    else if (k === "slatePlaceUp" && t.value) { Sim.campaign.placeUpper(UI.c.S, t.value, t.dataset.d); UI.c.bump(); UI.c.save(); }
    else if (k === "adBudget") { Sim.campaign.setAdBudget(UI.c.S, +t.value); UI.c.bump(); UI.c.save(); }
    else if (k === "slateParty") UI.c.V.slateParty = t.value; else if (k === "slateMine") UI.c.V.slateMine = t.checked;
    else if (k === "byeCand") { const pl = UI.c.S.player; pl.byeCandidates = pl.byeCandidates || {}; if (t.value) pl.byeCandidates[t.dataset.d] = t.value; else delete pl.byeCandidates[t.dataset.d]; } else if (k === "cx") V.compass.x = +t.value; else if (k === "cy") V.compass.y = +t.value; else return;
    UI.c.draw();
  }
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && document.querySelector(".csel-list:not([hidden])")) { closeCsel(); return; }
    const co = e.target.closest?.(".csel-opt");
    if (co && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); const opts = [...co.closest(".csel-list").querySelectorAll(".csel-opt")], i = opts.indexOf(co); opts[(i + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length].focus(); return; }
    if (V.screen !== "game" || V.sheet || e.metaKey || e.ctrlKey || e.altKey) { if (e.key === "Escape" && V.sheet) H.sheetClose(); return; }
    const tag = (e.target.tagName || "").toLowerCase(); if (["input", "select", "textarea"].includes(tag)) return;
    const s = UI.c.S;
    const cats = UI.game.CATS.filter(c => c.id !== "gov" || s.government.coalition.includes("player")).filter(c => c.id !== "campaign");
    if (V.tab === "desk" && /^[1-6]$/.test(e.key) && cats[+e.key - 1]) { V.cat = cats[+e.key - 1].id; V.sel = null; UI.c.draw(); return; }
    if (V.tab === "desk" && (e.key === "ArrowDown" || e.key === "ArrowUp")) { const ids = UI.game.visible().map(a => a.id); if (!ids.length) return; e.preventDefault(); let i = ids.indexOf(V.sel); i = e.key === "ArrowDown" ? (i + 1) % ids.length : (i <= 0 ? ids.length - 1 : i - 1); V.sel = ids[i]; UI.c.draw(); document.querySelector(`.act[data-id="${V.sel}"]`)?.scrollIntoView({ block: "nearest" }); return; }
    if (V.tab === "desk" && e.key === "Enter" && V.sel && tag !== "button") { H.exec({ id: V.sel }); return; }
    if ((e.key === "n" || e.key === "N") && !e.repeat) UI.game.closeMonth();
  });
  UI.setup.init("minsha");
  UI.c.draw();
})();
