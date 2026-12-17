"use strict";
// 仕様 8.1 国の財政（兆円、2025年度当初予算に近い仮の値）、15.1 指標
Data.fiscalInit = () => ({
  spend: { social: 38.3, child: 5.6, defense: 8.7, public: 6.1, industry: 3.0, localTax: 19.0, other: 6.6, debtService: 28.2 },
  revenue: { income: 22.7, corp: 19.2, vat: 24.9, otherTax: 11.6, nonTax: 8.7, bonds: 28.6 },
  gdp: 620, debt: 1130, avgRate: .8, confidence: 55, health: 55, lastFiscalYear: 2026,
});
// 15.1 docs/research-values.md（2026-12-17調査、仮を含む）
Data.indicatorsInit = () => ({ tfr: 1.15, growth: 1.1, realWage: .9, inflation: 2.3, unemployment: 2.4, longRate: 1.5, turnout: 55 });
Data.indicatorTrend = { tfr: -.01, growth: 0, realWage: 0, inflation: 0, unemployment: 0, turnout: 0 }; // 年率
Data.budgetCategories = {
  social:   { name: "社会保障", v: [30, 55, 50, 50, 50], w: [.8, .2, 0, 0, 0] },
  child:    { name: "子育て・教育", v: [35, 45, 50, 50, 50], w: [.7, .3, 0, 0, 0] },
  public:   { name: "公共事業・地方", v: [45, 65, 50, 50, 50], w: [.6, .4, 0, 0, 0] },
  industry: { name: "産業・研究", v: [70, 45, 50, 50, 50], w: [.8, .2, 0, 0, 0] },
};
