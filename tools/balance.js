// 仕様 18.3 バランス確認。node tools/balance.js [--set KEY=value] [--games N]
const { load } = require("./load");
const args = process.argv.slice(2);
const games = Number((args.find(a => a.startsWith("--games=")) || "--games=200").split("=")[1]);
function byId(api, id) { return api.actions.findIndex(a => a.id === id); }
const strategies = {
  "何もしない": () => -1,
  "でたらめに押す": (api, i) => (i * 13 + api.S.t * 7) % api.actions.length,
  "街頭演説だけ": () => 0,
  "自由な法案で指標だけを狙う": (api) => byId(api, "customBill"),
  "取引のくり返し": (api) => byId(api, "negotiate"),
  "議席0のまま表明だけ": (api) => byId(api, "appeal"),
  "上手な戦い方": (api) => {
    const S = api.S;
    // 組織・候補者・資金・発信を混ぜ、選挙前に候補者をそろえる
    if (S.branches < 18) return byId(api, "branch");
    if (S.candidates < Math.min(180, S.branches * 10)) return byId(api, "candidates");
    if (S.funds < 800) return byId(api, "fund");
    const ids = ["sns", "tour", "policy", "negotiate", "fund", "recruit"];
    return byId(api, ids[S.t % ids.length]);
  },
};
for (const difficulty of ["easy", "hard"]) {
  console.log(`\n== ${difficulty} ==`);
  for (const [name, pick] of Object.entries(strategies)) {
    let coalition = 0, pm = 0, seats = [], scores = [];
    for (let g = 0; g < games; g++) {
      const api = load(); api.newGame("center", { seed: 1000 + g, difficulty });
      for (let m = 0; m < 60; m++) {
        for (let ap = 0; ap < 2; ap++) { const i = pick(api, m * 2 + ap); if (i >= 0) api.doAction(i); }
        api.nextMonth();
        if (api.S.lastElection && api.S.lastElection.kind === "lower") break;
      }
      seats.push(api.S.lower); scores.push(api.reviewScore());
      // 仕様 12.3, 18.3 固定の議席目標では数えず、連立交渉の結果（S.government）で数える
      if (api.S.government.coalition.includes(api.S.short)) coalition++;
      if (api.S.government.pm === api.S.short) pm++;
    }
    seats.sort((a, b) => a - b);
    const avgScore = scores.reduce((a, v) => a + v, 0) / games;
    console.log(`${name}: 連立与党以上 ${(coalition / games * 100).toFixed(1)}% 首相 ${(pm / games * 100).toFixed(1)}% 議席中央値 ${seats[Math.floor(games / 2)]} 決算平均 ${avgScore.toFixed(1)}点`);
  }
}
