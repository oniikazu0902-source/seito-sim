// 仕様 18.3 バランス確認。node tools/balance.js [--games=40] [--set KEY=value ...]
const { load } = require("./load");
const { makeAuto } = require("./autopilot");
const args = process.argv.slice(2);
const games = Number((args.find(a => a.startsWith("--games=")) || "--games=40").split("=")[1]);
const sets = []; args.forEach((a, i) => { if (a === "--set") sets.push(args[i + 1]); });
const strategies = { "何もしない": "none", "でたらめに押す": "random", "一つの行動だけ（街頭演説）": "speech", "自由な法案で指標だけ": "custom", "取引のくり返し": "trade", "議席0のまま表明だけ": "appeal", "上手な戦い方": "mixed" };
const pctf = (n, d) => (n / d * 100).toFixed(0) + "%";
for (const difficulty of ["easy", "hard"]) {
  console.log(`\n== ${difficulty} ==`);
  for (const [name, st] of Object.entries(strategies)) {
    let coal = 0, pm = 0, score = 0, parties = 0, partyOk = 0, richYears = 0, years = 0, okYears = 0; const seats = [];
    for (let g = 0; g < games; g++) {
      const { Sim, Data } = load();
      for (const s of sets) { const [k, v] = s.split("="); Data.TUNING[k] = +v; }
      const S = Sim.state.newGame("center", { seed: 5000 + g, difficulty, mode: st === "appeal" ? "zero" : "founding" });
      const auto = makeAuto(Sim, st); let first = false; const p0 = Sim.state.alive(S).length;
      for (let i = 0; i < 132; i++) {
        auto(S, i); Sim.month.end(S);
        if (!first && S.log.some(e => e.type === "election" && e.kind === "lower")) { auto(S, i); first = true; if (S.government.coalition.includes("player")) coal++; if (S.government.pm === "player") pm++; seats.push(S.parties.player.lower); }
        if (Sim.util.ym(S.t).m === 12) { years++; const exp = S.player.financeLog.slice(-12).reduce((a, x) => a + x.expense, 0) || 1; const r = S.player.funds / exp; if (r > 3) richYears++; if (r >= .3 && r <= 1.5) okYears++; }
      }
      if (!first) seats.push(S.parties.player.lower);
      score += S.review?.final?.total || 0;
      const n = Sim.state.alive(S).length; parties += n; if (Math.abs(n - p0) <= 3) partyOk++;
    }
    seats.sort((a, b) => a - b);
    console.log(`${name}: 連立与党以上 ${pctf(coal, games)} 首相 ${pctf(pm, games)} 最初の衆院選の議席の中央値 ${seats[Math.floor(seats.length / 2)]} 総決算 ${(score / games).toFixed(0)}点 政党数 ${(parties / games).toFixed(1)}（初期±3 ${pctf(partyOk, games)}） 年末資金が支出の0.3〜1.5倍 ${pctf(okYears, years)}・3倍超 ${pctf(richYears, years)}`);
  }
}
