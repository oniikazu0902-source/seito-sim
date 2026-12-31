"use strict";
// 仕様 7.2 政策の水準。v/w は [経済, 社会, 安全保障, 対外姿勢, 組織]。
// budget は1段階あたりの年間の財政の変化（兆円）。cat は歳出の分野（8.1）または税目。kind: "spend"（歳出）/"revenue"（歳入）
// fx は1段階あたりの指標への効果（15.2）。lag は月数、fade は効果が消えるまでの月数（なければ続く）。
// 初期値は docs/research-values.md（2026-12-17調査）。仮のものは // 仮
Data.levers = {
  minWage:  { name: "最低賃金", unit: "円", value: 1121, min: 900, max: 2000, step: 50, v: [20, 45, 50, 50, 50], w: [1, .1, 0, 0, 0], budget: 0, salience: .6, fx: [{ ind: "realWage", amount: .3, lag: 6 }, { ind: "unemployment", amount: .05, lag: 6 }, { ind: "inflation", amount: .05, lag: 3 }] }, // 仮（2025年度の全国平均）
  vatStd:   { name: "消費税率（標準）", unit: "%", value: 10, min: 0, max: 20, step: 1, v: [65, 55, 50, 50, 50], w: [.9, .1, 0, 0, 0], budget: 2.5, kind: "revenue", cat: "vat", salience: .7, fx: [{ ind: "growth", amount: -.2, lag: 6 }, { ind: "inflation", amount: .3, lag: 3, fade: 12 }] },
  vatFood:  { name: "消費税率（食料品）", unit: "%", value: 8, min: 0, max: 10, step: 2, v: [65, 55, 50, 50, 50], w: [.9, .1, 0, 0, 0], budget: 1.2, kind: "revenue", cat: "vat", salience: .6, fx: [{ ind: "inflation", amount: .2, lag: 3, fade: 12 }, { ind: "realWage", amount: -.1, lag: 3 }] },
  taxWall:  { name: "年収の壁", unit: "万円", value: 178, min: 103, max: 250, step: 10, v: [60, 50, 50, 50, 50], w: [.9, .1, 0, 0, 0], budget: -.7, kind: "revenue", cat: "income", salience: .6, fx: [{ ind: "realWage", amount: .1, lag: 6 }, { ind: "growth", amount: .05, lag: 6 }] },
  gasTax:   { name: "ガソリン税の上乗せ", unit: "円", value: 0, min: 0, max: 25.1, step: 25.1, v: [55, 55, 50, 50, 50], w: [.7, .1, 0, 0, 0], budget: 1.0, kind: "revenue", cat: "otherTax", salience: .5, fx: [{ ind: "inflation", amount: .15, lag: 1, fade: 12 }] },
  socialIns:{ name: "社会保険料率", unit: "%", value: 30, min: 20, max: 35, step: 1, v: [30, 55, 50, 50, 50], w: [.9, .1, 0, 0, 0], budget: 2.0, kind: "revenue", cat: "otherTax", salience: .5, fx: [{ ind: "realWage", amount: -.15, lag: 6 }, { ind: "growth", amount: -.05, lag: 6 }] },
  childBen: { name: "子育て給付", unit: "兆円", value: 3, min: 0, max: 10, step: .5, v: [30, 55, 50, 50, 50], w: [.8, .3, 0, 0, 0], budget: -.5, kind: "spend", cat: "child", salience: .6, fx: [{ ind: "tfr", amount: .01, lag: 24 }] },
  eduFree:  { name: "教育無償化の範囲", unit: "", value: 1, min: 0, max: 3, step: 1, v: [35, 40, 50, 50, 50], w: [.8, .3, 0, 0, 0], budget: -1.5, kind: "spend", cat: "child", salience: .5, fx: [{ ind: "tfr", amount: .015, lag: 24 }, { ind: "growth", amount: .05, lag: 60 }] },
  defense:  { name: "防衛費（GDP比）", unit: "%", value: 1.4, min: 1.0, max: 3.5, step: .1, v: [60, 60, 85, 50, 50], w: [.3, .2, .9, 0, 0], budget: -.6, kind: "spend", cat: "defense", salience: .5, fx: [] }, // 防衛関係費 8.7兆円÷名目GDP
  immigrant:{ name: "外国人労働者の受け入れ枠", unit: "", value: 100, min: 50, max: 200, step: 10, v: [70, 30, 50, 25, 50], w: [.6, .5, 0, .8, 0], budget: 0, salience: .6, fx: [{ ind: "growth", amount: .1, lag: 12 }, { ind: "unemployment", amount: .02, lag: 12 }] },
  nuclear:  { name: "原発の稼働基数", unit: "基", value: 15, min: 0, max: 33, step: 2, v: [65, 60, 50, 50, 50], w: [.8, .3, 0, 0, 0], budget: 0, salience: .5, fx: [{ ind: "inflation", amount: -.05, lag: 12 }, { ind: "growth", amount: .05, lag: 12 }] },
  donation: { name: "企業・団体献金の規制", unit: "", value: 0, min: 0, max: 2, step: 1, v: [45, 45, 50, 50, 90], w: [.2, .1, 0, 0, .9], budget: 0, salience: .5, fx: [] },
  surname:  { name: "選択的夫婦別姓", unit: "", value: 0, min: 0, max: 1, step: 1, v: [50, 15, 50, 50, 50], w: [0, 1, 0, 0, 0], budget: 0, salience: .4, fx: [] },
  samesex:  { name: "同性婚", unit: "", value: 0, min: 0, max: 1, step: 1, v: [50, 10, 50, 50, 50], w: [0, 1, 0, 0, 0], budget: 0, salience: .4, fx: [] },
  spyLaw:   { name: "防諜法制", unit: "", value: 0, min: 0, max: 1, step: 1, v: [50, 80, 85, 65, 50], w: [0, .5, .9, .4, 0], budget: 0, salience: .4, fx: [] },
  oda:      { name: "政府開発援助（GNI比）", unit: "%", value: .4, min: .1, max: .7, step: .05, v: [45, 45, 40, 15, 50], w: [.1, 0, .2, .9, 0], budget: -.3, kind: "spend", cat: "other", salience: .4, fx: [{ ind: "growth", amount: .02, lag: 12 }] },
  landReg:  { name: "外国人の土地取得規制", unit: "", value: 0, min: 0, max: 2, step: 1, v: [50, 70, 75, 85, 50], w: [0, .3, .5, .8, 0], budget: 0, salience: .5, fx: [{ ind: "growth", amount: -.02, lag: 12 }] },
  decentral:{ name: "地方分権・分散投資", unit: "", value: 0, min: 0, max: 3, step: 1, v: [35, 45, 50, 50, 30], w: [.6, .2, 0, 0, .5], budget: -.8, kind: "spend", cat: "public", salience: .5, fx: [{ ind: "growth", amount: .03, lag: 24 }] },
  digital:  { name: "行政のデジタル化", unit: "", value: 1, min: 0, max: 3, step: 1, v: [60, 35, 50, 50, 85], w: [.3, .3, 0, 0, .6], budget: -.2, kind: "spend", cat: "industry", salience: .4, fx: [{ ind: "growth", amount: .05, lag: 24 }] },
};
Data.leverLabel = {
  eduFree: ["なし", "高校まで", "大学の一部", "大学まで"],
  donation: ["規制なし", "政党本部だけ", "禁止"],
  surname: ["なし", "導入"], samesex: ["なし", "導入"], spyLaw: ["なし", "制定"], landReg: ["なし", "重要施設の周辺", "全国"],
  digital: ["遅れ", "一部", "標準", "全面"],
  decentral: ["なし", "地方交付の拡充", "分散投資", "多極化の推進"],
};
