"use strict";
// 開始の状況（シナリオ）。難易度ごとの初期値をここにまとめる（仕様 2.2〜2.4）。
// 新しい開始年や架空の状況を足すときは、このファイルに1つ加える。
Data.scenarios = {
  easy: {
    label: "易しい（2024年衆院選の議席）",
    parties: () => Data.partyInit.easy,
    pm: "ldp", coalition: ["ldp", "komeito"],
    lowerTerm: [2028, 10], lastLower: [2024, 10],
    gaps: { lower: 2.06, upper: 3.13 },
    funds: { founding: 20000, zero: 10000 },
    // 2.2 の難易度の差
    rules: { supportBase: 6, dealBias: .10, breakChance: .10, zeroSeatDecay: 0, candidateCostPer: 0, coalitionBias: 0 },
  },
  hard: {
    label: "難しい（2026年衆院選の議席）",
    parties: () => Data.partyInit.hard,
    pm: "ldp", coalition: ["ldp", "ishin"],
    lowerTerm: [2030, 2], lastLower: [2026, 2],
    gaps: { lower: 2.06, upper: 3.13 },
    funds: { founding: 10000, zero: 5000 },
    rules: { supportBase: 3.5, dealBias: -.05, breakChance: .20, zeroSeatDecay: .02, candidateCostPer: 4, coalitionBias: -.15 },
  },
};
