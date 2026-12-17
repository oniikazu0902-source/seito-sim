"use strict";
// 仕様 25.8 調整用の係数。各行に仕様の節番号を書く。tools/balance.js から上書きできる。
Data.TUNING = {
  VOTE_POLICY_WEIGHT: 0.60,   // 9.3
  VOTE_SYSTEM_WEIGHT: 0.25,   // 9.3
  VOTE_FAV_WEIGHT: 0.15,      // 9.3
  VOTE_RULING: 0.30,          // 9.3 P
  VOTE_OPP_FIRST: -0.15,      // 9.3 P
  VOTE_OPP_OTHER: -0.05,      // 9.3 P
  ATTITUDE: 0.15,             // 9.3 態度の境目
  IDEAL_SPREAD: 2.5,          // 9.2
  PLAYER_SUPPORT_REVERSION: 0.10, // 5章
  PLAYER_SUPPORT_BASE_EASY: 6,    // 5章
  PLAYER_SUPPORT_BASE_HARD: 3.5,  // 5章
  SUPPORT_GAIN_SCALE: 0.85,   // 5章
  RIVAL_REVERSION: 0.06,      // 4.7
  STRATEGIC_VOTE: 0.02,       // 4.7
  INCUMBENT_BONUS: 1.15,      // 12.4
  PARTNER_TRANSFER: 0.7,      // 12.4, 28.5
  VOTERS_PER_DISTRICT: 357000,// 12.4 仮（有権者約1.03億人÷289）
  SUBSIDY_TOTAL: 3150000,     // 29.2 政党交付金の総額（万円）
  HQ_BASE: 300,               // 29.4
  HQ_PER_MP: 200,             // 29.4
  HQ_PER_SUPPORT: 400,        // 29.4
  CAMPAIGN_PER_SUPPORT: 2000, // 29.4 国政選挙の広報費（支持率1%あたり）
  BRANCH_UPKEEP: 50,          // 29.4
  CANDIDATE_UPKEEP: 30,       // 29.4
  DEPOSIT_SMD: 300,           // 29.4
  DEPOSIT_PR: 600,            // 29.4
  KOUNIN: 500,                // 29.4 公認料
  DISSOLVE_WIND: 0.25,        // 13.1
  DISSOLVE_GO: 0.35,          // 13.1
  BYE_LINE: 42,
  LOCAL_VARIANCE: 0.9,         // 12.4 選挙区ごとの地盤のばらつき（仮）               // 12章（補欠選挙）
};
