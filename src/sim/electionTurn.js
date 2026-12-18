"use strict";
// 仕様 28.9 選挙ターン。国政選挙のある月末は、投票の前に「公示・序盤・中盤・終盤・投票」の5段階を挟む。
// ゲームの時間は進まない。月末の処理は投票（elections）の手前で止まり、finish で続きから再開する
(() => {
  const P = S => S.player;
  const PHASES = ["公示", "序盤", "中盤", "終盤", "投票"];
  const T = () => Data.TUNING;

  // この月末に投票する国政選挙（衆院・参院）。runElections と同じ判定。状態は変えない
  function due(S) {
    const { m, y } = Sim.util.ym(S.t), kinds = [];
    const pend = S.schedule.pendingElection, dissolvedNow = pend && S.schedule.dissolvedAt >= S.t;
    // 任期満了の月は、その月の月末に投票する（12.1）。解散で翌月へ延ばさない
    if (S.t >= S.schedule.lowerElection) kinds.push("lower");
    else if (pend === "lower" && !dissolvedNow) kinds.push("lower");
    if (m === 7 && y >= 2028 && (y - 2028) % 3 === 0) kinds.push("upper");
    return kinds;
  }
  const active = S => !!(S.electionTurn && !S.electionTurn.done);
  const inRound = S => active(S) && S.electionTurn.phase >= 1 && S.electionTurn.phase <= 3;
  // 主に扱う選挙（衆参同日なら衆院の選挙区で行動する）
  const mainKind = S => S.electionTurn ? (S.electionTurn.kinds.includes("lower") ? "lower" : "upper") : S.schedule.campaignFor;

  function open(S, stepIdx, kinds) {
    S.electionTurn = { kinds, stepIdx, phase: 0, cp: 0, used: {}, noise: {}, paid: {}, done: false, shifts: [] };
  }
  // 公示：候補を確定し、供託金・公認料・広報費を払う
  function kokuji(S) {
    const et = S.electionTurn; if (!et || et.phase !== 0) return;
    for (const k of et.kinds) { Sim.campaign.payDeposits(S, k); et.paid[k] = true; }
    et.phase = 1; startRound(S);
  }
  function points(S) {
    const ec = Sim.people.officer(S, "ec");
    return T().CAMPAIGN_POINTS + (ec && Sim.people.ability(ec, "campaign") >= 7 ? 1 : 0);
  }
  // 局面の初め：選挙戦の行動の点を配り、情勢調査の誤差を決める（終盤ほど小さい）
  function startRound(S) {
    const et = S.electionTurn;
    et.cp = points(S);
    const width = [0, .08, .05, .03][et.phase];
    et.noise = {};
    for (const d of pollDistricts(S, true)) et.noise[d.id] = Sim.rng.range(S, -width, width);
  }
  // 局面の終わり：情勢が動く（各選挙区で ±1.5%）
  function endRound(S) {
    const et = S.electionTurn; if (!inRound(S)) return;
    const b = P(S).campaignBoost = P(S).campaignBoost || {};
    const moved = [];
    for (const d of pollDistricts(S, true)) {
      const v = Sim.rng.range(S, -T().CAMPAIGN_DRIFT, T().CAMPAIGN_DRIFT);
      b[d.id] = (b[d.id] || 0) + v;
      if (Math.abs(v) > T().CAMPAIGN_DRIFT * .7) moved.push({ id: d.id, v });
    }
    et.shifts = moved.sort((a, c) => Math.abs(c.v) - Math.abs(a.v)).slice(0, 4);
    Sim.cache.touch(S);
    et.phase++;
    if (et.phase <= 3) startRound(S); else et.cp = 0;
  }
  function finish(S) { const et = S.electionTurn; if (!et || et.phase !== 4) return false; et.done = true; return Sim.month.resume(S); }

  // 情勢調査：自党の候補がいる選挙区。raw なら誤差を入れない
  function pollDistricts(S, raw = false) {
    const kind = mainKind(S), et = S.electionTurn;
    const res = kind === "upper" ? Sim.elections.forecastUpper(S).res : Sim.elections.forecastLower(S).res;
    const out = [];
    for (const d of res.districts) {
      const me = d.candidates.find(c => c.party === "player"); if (!me) continue;
      // 当選ラインとの比：当選圏なら次点との比、圏外なら最下位当選者との比（1を超えれば当選圏）
      const list = [...d.candidates].sort((x, y) => y.votes - x.votes), n = d.seats || 1;
      const raw0 = me.won ? me.votes / Math.max(1, list[n]?.votes || me.votes / 2) : me.votes / Math.max(1, list[n - 1]?.votes || 1);
      const shown = raw ? raw0 : raw0 * (1 + (et?.noise?.[d.id] || 0));
      out.push({ id: d.id, name: me.name, ratio: shown, status: label(shown) });
    }
    return out.sort((a, b) => Math.abs(1 - a.ratio) - Math.abs(1 - b.ratio));
  }
  const label = r => r >= 1.12 ? "優勢" : r >= 1.03 ? "やや優勢" : r >= .97 ? "接戦" : r >= .88 ? "やや劣勢" : "劣勢";
  // 予想議席の幅（終盤ほど狭い）
  function seatRange(S) {
    const kind = mainKind(S), et = S.electionTurn;
    const seats = kind === "upper" ? Sim.elections.forecastUpper(S).seats : (() => { const f = Sim.elections.forecastLower(S); return f.smd + f.pr; })();
    const w = [.3, .25, .17, .1, .1][et ? et.phase : 0];
    return { lo: Math.max(0, Math.floor(seats * (1 - w))), hi: Math.ceil(seats * (1 + w)), mid: seats };
  }
  // 1つの局面で1回だけの行動
  const ONCE_PER_ROUND = ["leaderTour", "endorse"];
  function lockAction(S, id) {
    if (!inRound(S)) return "選挙戦（序盤・中盤・終盤）のあいだだけ";
    const et = S.electionTurn;
    if (et.cp < 1) return "この局面の選挙戦の点を使い切った";
    if (ONCE_PER_ROUND.includes(id) && et.used[`${id}:${et.phase}`]) return "この局面ではもう行った";
    if (["leaderTour", "endorse", "fundsAlloc"].includes(id) && !pollDistricts(S, true).length) return "自党の候補がいる選挙区がない";
    return null;
  }
  function useAction(S, id) { const et = S.electionTurn; et.cp--; et.used[`${id}:${et.phase}`] = true; }

  Sim.electionTurn = { PHASES, due, open, kokuji, endRound, finish, active, inRound, mainKind, pollDistricts, seatRange, lockAction, useAction, points };
})();
