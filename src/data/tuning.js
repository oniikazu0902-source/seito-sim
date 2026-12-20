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
  PLAYER_SUPPORT_REVERSION: 0.10, // 5章 均衡へ戻る力（上向き）
  PLAYER_SUPPORT_REVERSION_DOWN: 0.04, // 5章 均衡へ戻る力（下向きは緩やかにする）
  // 5章 党員・信頼・注目の伸び方。どれも上限へ近づくほど伸びにくく、放っておくと戻る
  MEMBER_CAP_BASE: 6000,      // 5章 党員の受け入れ上限の基礎（人）
  MEMBER_CAP_PER_SUPPORT: 8500, // 5章 支持率1%あたりの受け入れ上限（人）
  MEMBER_CHURN: 0.008,        // 5章 党員が毎月離れる割合（信頼50のとき）
  MEMBER_CHURN_LOW_TRUST: 0.0002, // 5章 信頼が50を1下回るごとに増える離れる割合
  TRUST_REVERSION: 0.03,      // 5章 信頼が毎月50へ戻る割合
  ATTENTION_DECAY_BASE: 2,    // 5章 注目の毎月の減り方の基礎
  ATTENTION_DECAY_RATE: 0.07, // 5章 注目が高いほど余分に減る割合
  BILL_SUBMIT_SUPPORT: 0.30,  // 7.6、10.5 法案を提出したときの支持率の動き（注目度1・評価1のときのpt）
  BILL_COSPONSOR_CREDIT: 0.6, // 10.5 連名した党の取り分（提出党を1とする）
  SUPPORT_GAIN_FREE: 10,      // 5章 支持率がこの値までは行動の伸びを逓減させない（%）
  SUPPORT_GAIN_SPAN: 25,      // 5章 上の値を超えた分がこの幅で伸びを細らせる
  SUPPORT_GAIN_MIN: 0.2,      // 5章 伸びの倍率の下限
  REPEAT_2ND: 0.8,           // 18.2 3か月以内のくり返し2回目の倍率
  REPEAT_3RD: 0.6,           // 18.2 3か月以内のくり返し3回目以降の倍率
  AD_REPEAT: 0.8,            // 5章 広告を6か月以内にくり返したときの倍率（1回ごとに掛ける）
  RIVAL_REVERSION: 0.06,      // 4.7
  ANCHOR_LONG_RUN: 20,        // 4.7 基準の支持率が長く保てる上限の目安（%）
  ANCHOR_EXCESS_KEEP_YEAR: 0.85, // 4.7 上限を超えた分が1年で残る割合
  STRATEGIC_VOTE: 0.02,       // 4.7
  INCUMBENT_BONUS: 1.15,      // 12.4
  PARTNER_TRANSFER: 0.7,      // 12.4, 28.5
  // 12.4 野党の候補者統一。他党の野党どうしが、与党候補に勝つために1人区で一本化する
  UNIFY_A2: 0.72,             // 12.4 一本化する相手との路線の一致度の下限（イデオロギーベクトルの距離で決まる）
  UNIFY_REACH: 0.75,          // 12.4 一本化した見込みが与党候補のこの割合以上なら届く見込みとして調整する
  UNIFY_SAFE: 1.15,           // 12.4 一本化する党が単独で与党候補のこの倍を超えていれば、調整しなくても勝てるのでしない
  UNIFY_MEMBER_MAX: 0.9,      // 12.4 降りる党の見込みが与党候補のこの割合以上なら、自分でも勝てる見込みがあるので降りない
  UNIFY_DROP_CAP: 0.75,       // 12.4 1つの党が降りる区は、立てる予定だった区のこの割合まで（比例の重複立候補と存在感を残す）
  VOTERS_PER_DISTRICT: 357000,// 12.4 仮（有権者約1.03億人÷289）
  SUBSIDY_TOTAL: 3150000,     // 29.2 政党交付金の総額（万円）
  HQ_BASE: 300,               // 29.4
  HQ_PER_MP: 200,             // 29.4
  HQ_PER_SUPPORT: 400,        // 29.4
  AD_BUDGETS: [0, 2000, 5000, 10000, 20000, 30000], // 28.10 広報費の選択肢（万円）
  AD_DEFAULT: 5000,           // 28.10 広報費の初期値
  AD_MAX: .05,                // 28.10 広報費の効果の上限（得票の比 +5%）
  AD_SCALE: 12000,            // 28.10 効果が上限の約63%に届く額
  LOAN_GRACE_LIMIT: 20000,    // 29.6 政党交付金を受け取るまでの借入の上限
  HQ_SUPPORT_NO_SUBSIDY: 0.25, // 29.4 政党要件を満たさない党は、支持率の項を×0.25にする（交付金がないため）
  DONATION_PER_SUPPORT: 60,   // 29.2 毎月の個人寄付（支持率1%あたり、信頼50のとき）
  DONATION_BASE: 50,          // 29.2 毎月の個人寄付の基礎（結党を支える支持者の小口寄付）
  FUNDRAISE_MIN: 1500,        // 29.2 個人寄付を募るの最低額
  LOAN_MIN_LIMIT: 5000,       // 29.6 借入の上限の下限
  // 29.4 支部の維持費（1支部あたり、万円/月）。支部あたりの党員数で段階を決める
  BRANCH_TIERS: [
    { upTo: 300, cost: 20, name: "小さな支部" },
    { upTo: 1000, cost: 35, name: "地域の支部" },
    { upTo: 3000, cost: 50, name: "県の拠点" },
    { upTo: 10000, cost: 80, name: "大きな拠点" },
    { upTo: Infinity, cost: 120, name: "巨大な拠点" },
  ],
  CANDIDATE_UPKEEP: 30,       // 29.4
  DEPOSIT_SMD: 300,           // 29.4
  DEPOSIT_PR: 600,            // 29.4
  KOUNIN: 500,                // 29.4 公認料
  BASE_PREF_K: 2.0,           // 22.7 都道府県の地盤100で、自党の選挙区の得票が×3
  BASE_DISTRICT_K: .6,        // 22.7 選挙区の地盤100で×1.6
  BASE_TYPE_K: .5,            // 22.7 地域の種類の地盤（上限60）100あたり×1.5
  BASE_PR_K: .6,              // 22.7 比例の得票への効き（選挙区より弱い）
  KOENKAI_GAIN: 25,           // 28.2 後援会を1回作ると+25
  KOENKAI_K: .4,              // 28.2 後援会100で、その区の得票が×1.4
  KOENKAI_COST: 300,          // 28.2 後援会づくりの費用（万円）
  // 22.8 知事の効き。知事の効き = 県の規模（人口÷47県の平均の平方根）÷ 推薦した党の数
  GOV_LOCALPOWER: 1.2,        // 22.8 知事の効き1あたりの地方組織
  GOV_BASE_FLOOR: 15,         // 22.8 単独で推薦する知事がいる県の地盤の下限（相乗りは推薦党数の平方根で割る）
  GOV_BASE_GROW_CAP: 10,      // 22.8 知事の活動で地盤が下限からさらに育つ上限（単独のとき。相乗りは推薦の取り分だけ）
  GOV_BASE_GROW_RATE: .4,     // 22.8 知事のいる県で地盤が毎月育つ量（単独のとき）
  GOV_DONATION: 30,           // 22.8 知事の効き1あたりの毎月の寄付（万円）
  GOV_MEMBERS: 20,            // 22.8 知事の効き1あたりの毎月の入党（人）
  GOV_CANDIDATE_CAP: 2,       // 22.8 知事の効き1あたりの候補者の上限
  GOV_LOCAL_CAP_PREF: 4,      // 22.8 知事の効き1あたりの県議の擁立上限
  GOV_LOCAL_CAP_MUNI: 10,     // 22.8 知事の効き1あたりの市町村議の擁立上限
  GOV_LOCAL_RATE_PREF: .06,   // 22.8 知事のいる県を重点にしたときの県議の当選率の上乗せ（単独のとき）
  GOV_LOCAL_RATE_MUNI: .03,   // 22.8 同じく市町村議の当選率の上乗せ
  // 22.9 知事の国政進出。表明の確率は県の規模・任期の残り・人気・推薦した党との路線の距離・本人の意欲で決まる
  GOV_NAT_BASE: .002,         // 22.9 1か月あたりの表明の確率の基準（平均的な県・人気55・任期の途中）
  GOV_NAT_MAX: .02,           // 22.9 表明の確率の上限
  GOV_NAT_PERSUADE_BASE: .45, // 22.9 慰留が成功する確率の基準
  GOV_NAT_COOLDOWN: 24,       // 22.9 慰留に成功したあと、再び表明しない期間（月）
  GOV_NAT_ELECTION_IN: 2,     // 22.9 知事が辞めたあと、その県で知事選を行うまでの月数
  PR_POP_BASE: 50,           // 28.4 比例名簿の人気が得票に効き始める人気
  PR_POP_K: .0016,           // 28.4 人気50を超えた分1点あたりの比例得票の上乗せ
  PR_POP_DECAY: .6,          // 28.4 名簿で人気の2人目以降の効きの減り方
  PR_POP_MAX: .10,           // 28.4 比例名簿の人気による上乗せの上限（得票の比 +10%）
  CAMPAIGN_POINTS: 3,         // 28.9 選挙ターンの1局面で使える選挙戦の点
  CAMPAIGN_DRIFT: 1.5,        // 28.9 局面の終わりに動く情勢（選挙区の得票の%）
  DISSOLVE_WIND: 0.25,        // 13.1
  DISSOLVE_GO: 0.35,          // 13.1
  BYE_LINE: 42,
  LOCAL_VARIANCE: 0.9,
  // 5章 組織の形「党員を作らない（サポーター制）」の倍率
  OPEN_GROWTH: 1.5,           // サポーターの増え方（入るのに費用がかからない）
  OPEN_DONATION: 1.3,         // 毎月の個人寄付（ネットの小口寄付が主な財源）
  OPEN_FUNDRAISE: 1.2,        // 個人寄付を募る
  OPEN_BRANCH_COST: 0.5,      // 支部の維持費（ボランティアが運営する）
  OPEN_LOCAL_RATE: 0.85,      // 地方選挙の当選率（組織票が弱い）
  OPEN_LOCAL_CAP: 600,        // 市町村議の擁立上限の「党員 ÷ 300」を「サポーター ÷ 600」にする
  OPEN_LOCALPOWER: 0.7,       // 地方組織の支部の項
  OPEN_ATTENTION_DECAY: 0.8,  // 注目の減り方（ネットで常に発信する）
  // 連立（14章）
  AI_COALITION_ACCEPT: -0.05, // 14.3 他党どうしの連立で、加わる党が受ける U の下限
  OFFER_MIN_A2: 0.6,          // 14.6 第一党が自党を誘う、路線の近さの下限
  COUNTER_ACCEPT: 0.30,       // 14.6 自党の条件を相手が受ける V の下限
  // 政界再編（27章）
  BLOC_RATE: 0.02,            // 27.3
  MERGE_RATE: 0.04,           // 27.3
  SPLIT_RATE: 0.003,          // 27.4
  NEW_PARTY_RATE: 0.01,       // 27.5
  DISSOLVE_MONTHS: 12,        // 4.7
  DISSOLVE_SUPPORT: 1,        // 4.7
  DISSOLVE_MAX_MPS: 2,        // 4.7
  // 行動（6章、29.5）
  FUNDRAISE_SUPPORT: 780,     // 29.2 個人寄付を募る（支持率1%あたり）
  FUNDRAISE_TRUST: 24,        // 29.2         // 12.4 選挙区ごとの地盤のばらつき（仮）               // 12章（補欠選挙）
};
