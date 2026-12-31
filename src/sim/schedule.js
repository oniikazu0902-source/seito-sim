"use strict";
// 仕様 12.1 日程、23章（ヘッダーと年表）
(() => {
  const { ym, tOf } = Sim.util;
  function nextUpper(S, from = S.t + 1) { for (let t = from; t < from + 40; t++) { const d = ym(t); if (d.m === 7 && d.y >= 2028 && (d.y - 2028) % 3 === 0) return t; } return null; }
  function nextUnified(S, from = S.t + 1) { for (let t = from; t < from + 50; t++) { const d = ym(t); if (d.m === 4 && d.y >= 2027 && (d.y - 2027) % 4 === 0) return t; } return null; }
  // 今の月より後の選挙（months か月先まで）
  function upcoming(S, months = 36) {
    const out = [], end = S.t + months;
    const lower = S.schedule.pendingElection === "lower" ? S.t + 1 : S.schedule.lowerElection;
    if (lower <= end) out.push({ kind: "lower", t: lower, name: S.schedule.pendingElection ? "衆院選（解散）" : "衆院選（任期満了）" });
    for (let t = nextUpper(S, S.t); t !== null && t <= end; t = nextUpper(S, t + 1)) out.push({ kind: "upper", t, name: "参院選" });
    for (let t = nextUnified(S, S.t); t !== null && t <= end; t = nextUnified(S, t + 1)) out.push({ kind: "local", t, name: "統一地方選" });
    if (S.schedule.nextBye && S.schedule.nextBye >= S.t && S.schedule.nextBye <= end) out.push({ kind: "bye", t: S.schedule.nextBye, name: `補欠選挙${(S.schedule.byeVacancies || []).length ? ` ${(S.schedule.byeVacancies || []).length}区` : ""}` });
    { const seen = new Set(); for (let t = S.t; t <= end; t++) { const g = Sim.local.governorsAt(S, t).filter(p => !seen.has(p)); g.forEach(p => seen.add(p)); if (g.length) out.push({ kind: "governor", t, name: `知事選 ${g.length}`, prefs: g }); } }
    if (S.constitution.pending) out.push({ kind: "referendum", t: S.constitution.pending.voteAt, name: "国民投票" });
    for (const c of S.courts.pending) if (c.at <= end) out.push({ kind: "court", t: c.at, name: `最高裁判決（${c.house === "lower" ? "衆院" : "参院"}）` });
    return out.sort((a, b) => a.t - b.t);
  }
  const nextElection = S => upcoming(S, 60).find(e => ["lower", "upper", "local", "bye"].includes(e.kind)) || null;
  Sim.schedule = { nextUpper, nextUnified, upcoming, nextElection };
})();
