"use strict";
// 仕様 26.8 委員会。常任委員会は衆参17ずつ、憲法審査会は別枠。
(() => {
  const c = (id, name, size, weight, levers, spec, note) => ({ id, name, size, weight, levers, spec, note });
  Data.committees = {
    lower: [
      c("cabinet", "内閣委員会", 30, 3, ["digital", "donation"], "デジタル・産業", "内閣府・デジタル庁・政治資金"),
      c("soumu", "総務委員会", 30, 3, ["decentral", "donation"], "地方", "地方自治・行政管理・選挙"),
      c("homu", "法務委員会", 30, 3, ["surname", "samesex", "immigrant", "spyLaw"], "法務", "民事・刑事・出入国管理"),
      c("gaimu", "外務委員会", 30, 4, ["oda", "landReg"], "外交安保", "外交・国際協力"),
      c("zaimu", "財務金融委員会", 40, 5, ["vatStd", "vatFood", "taxWall", "gasTax", "socialIns"], "経済財政", "税制・財政・金融"),
      c("monka", "文部科学委員会", 35, 3, ["eduFree", "childBen"], "教育子育て", "教育・科学・文化"),
      c("korou", "厚生労働委員会", 40, 5, ["minWage", "socialIns", "childBen"], "社会保障", "医療・年金・雇用・子育て"),
      c("norin", "農林水産委員会", 30, 2, [], "地方", "農林水産業・食料"),
      c("keisan", "経済産業委員会", 35, 4, ["nuclear", "digital", "immigrant"], "デジタル・産業", "産業・エネルギー・中小企業"),
      c("kokko", "国土交通委員会", 35, 3, ["landReg", "decentral"], "地方", "国土・交通・住宅"),
      c("kankyo", "環境委員会", 25, 2, ["nuclear"], "", "環境・原子力規制"),
      c("anzen", "安全保障委員会", 30, 4, ["defense", "spyLaw", "landReg"], "外交安保", "防衛・安全保障"),
      c("kokka", "国家基本政策委員会", 25, 4, [], "", "党首討論・国の基本政策"),
      c("yosan", "予算委員会", 50, 6, [], "経済財政", "予算・財政全般"),
      c("kessan", "決算行政監視委員会", 35, 4, [], "経済財政", "決算・行政監視"),
      c("giin", "議院運営委員会", 25, 6, [], "", "議事日程・国会のルール・選挙制度"),
      c("choubatsu", "懲罰委員会", 10, 1, [], "法務", "議員の懲罰"),
    ],
    upper: [
      c("cabinet", "内閣委員会", 25, 3, ["digital", "donation"], "デジタル・産業", "内閣府・デジタル庁・政治資金"),
      c("soumu", "総務委員会", 25, 3, ["decentral", "donation"], "地方", "地方自治・行政管理・選挙"),
      c("homu", "法務委員会", 25, 3, ["surname", "samesex", "immigrant", "spyLaw"], "法務", "民事・刑事・出入国管理"),
      c("gaikou", "外交防衛委員会", 30, 4, ["oda", "defense", "spyLaw", "landReg"], "外交安保", "外交・防衛"),
      c("zaisei", "財政金融委員会", 30, 5, ["vatStd", "vatFood", "taxWall", "gasTax", "socialIns"], "経済財政", "税制・財政・金融"),
      c("bunkyou", "文教科学委員会", 25, 3, ["eduFree", "childBen"], "教育子育て", "教育・科学・文化"),
      c("korou", "厚生労働委員会", 35, 5, ["minWage", "socialIns", "childBen"], "社会保障", "医療・年金・雇用・子育て"),
      c("norin", "農林水産委員会", 25, 2, [], "地方", "農林水産業・食料"),
      c("keisan", "経済産業委員会", 30, 4, ["nuclear", "digital", "immigrant"], "デジタル・産業", "産業・エネルギー・中小企業"),
      c("kokko", "国土交通委員会", 30, 3, ["landReg", "decentral"], "地方", "国土・交通・住宅"),
      c("kankyo", "環境委員会", 20, 2, ["nuclear"], "", "環境・原子力規制"),
      c("kokka", "国家基本政策委員会", 20, 4, [], "", "党首討論・国の基本政策"),
      c("yosan", "予算委員会", 45, 6, [], "経済財政", "予算・財政全般"),
      c("kessan", "決算委員会", 30, 3, [], "経済財政", "決算"),
      c("gyousei", "行政監視委員会", 25, 4, [], "", "行政監視"),
      c("giin", "議院運営委員会", 25, 6, [], "", "議事日程・国会のルール・選挙制度"),
      c("choubatsu", "懲罰委員会", 10, 1, [], "法務", "議員の懲罰"),
    ],
  };
  Data.constitutionReview = c("kenpou", "憲法審査会", 30, 5, [], "法務", "憲法改正原案");
  Data.specialCommittees = {
    disaster: { name: "災害対策特別委員会", size: 35, weight: 4, levers: ["decentral"], spec: "地方", note: "災害対応・復旧復興", v: [35, 45, 50, 50, 35], w: [.6, .3, 0, 0, .4] },
    security: { name: "安全保障特別委員会", size: 35, weight: 5, levers: ["defense", "spyLaw", "landReg"], spec: "外交安保", note: "外交・安全保障の危機", v: [55, 65, 80, 65, 50], w: [.2, .4, .9, .5, 0] },
    reform: { name: "政治改革特別委員会", size: 30, weight: 4, levers: ["donation"], spec: "法務", note: "政治資金・選挙制度・国会改革", v: [45, 45, 50, 50, 85], w: [.2, .2, 0, 0, .9] },
    consumer: { name: "消費者問題特別委員会", size: 25, weight: 2, levers: ["vatFood", "gasTax"], spec: "社会保障", note: "消費者保護・物価", v: [30, 45, 50, 50, 50], w: [.8, .3, 0, 0, 0] },
    okinawa: { name: "沖縄及び北方問題特別委員会", size: 25, weight: 2, levers: ["defense", "oda"], spec: "外交安保", note: "沖縄・北方領土", v: [45, 50, 65, 70, 50], w: [.2, .3, .6, .7, 0] },
    abduction: { name: "北朝鮮による拉致問題等特別委員会", size: 20, weight: 2, levers: ["spyLaw", "oda"], spec: "外交安保", note: "拉致問題・北朝鮮", v: [50, 65, 75, 75, 50], w: [0, .4, .7, .8, 0] },
    majorBill: { name: "重要法案特別委員会", size: 40, weight: 5, levers: [], spec: "", note: "大型法案を集中的に審議する", v: [50, 50, 50, 50, 60], w: [.3, .3, .3, .3, .5] },
  };
})();
