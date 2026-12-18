"use strict";
// 仕様 7.3, 19.4, 20.3, 21.1 水準を持たない法案。
// v は [経済, 社会, 安全保障, 対外姿勢, 組織]。重みは 7.3 のとおり（経済・社会0.2、組織0.6）。e は制度効果。
// house: "lower"（衆院の制度）/"upper"（参院の制度）/"rules"（国会法）。needs: 先に成立している必要がある憲法改正の項目。
const W = [.2, .2, 0, 0, .6];
const b = (name, econ, soc, org, e, house, desc, extra = {}) => ({ name, v: [econ, soc, 50, 50, org], w: W, e, house, desc, ...extra });
Data.systemBills = {
  pr:              b("比例代表中心", 35, 40, 70, -.8, "lower", "比例の割合を65%にする"),
  mid:             b("中選挙区制", 45, 50, 45, -.5, "lower", "選挙区を3〜5人区の中選挙区にする"),
  renyo:           b("連用制", 40, 45, 60, -.6, "lower", "選挙区の当選数を比例の配分に反映する"),
  runoff:          b("決選投票制", 55, 55, 45, .3, "lower", "選挙区で過半数がなければ上位2人で決選投票"),
  heiyo:           b("比例代表並用制", 40, 45, 65, -.5, "lower", "比例を47%にし、選挙区と切り離す"),
  sainte:          b("修正サンラグ方式", 35, 40, 70, -.6, "lower", "比例の配分を修正サンラグ式（÷1.4, 3, 5…）にする"),
  allocDhondt:     b("ドント式に戻す", 55, 55, 45, .4, "lower", "比例の配分をドント式（÷1, 2, 3…）に戻す"),
  allocSainteP:    b("サンラグ方式", 35, 40, 70, -.7, "lower", "比例の配分をサンラグ式（÷1, 3, 5…）にする。小党に1議席目が届きやすい"),
  allocDanish:     b("デンマーク方式", 35, 40, 72, -.8, "lower", "比例の配分をデンマーク式（÷1, 4, 7…）にする。小党にさらに有利"),
  allocAdams:      b("アダムズ方式（比例）", 30, 40, 75, -.9, "lower", "比例の配分をアダムズ式（÷0, 1, 2…）にする。得票のある党にまず1議席ずつ配る"),
  allocHare:       b("ヘア式最大剰余法", 38, 42, 68, -.7, "lower", "得票÷（総得票÷定数）の整数部を配り、残りを剰余の大きい順に配る"),
  allocDroop:      b("ドループ式最大剰余法", 45, 48, 58, -.3, "lower", "ヘア式の基数を（総得票÷（定数＋1））＋1にする。ドント式に近い"),
  allocImperiali:  b("インペリアリ方式", 60, 58, 40, .6, "lower", "比例の配分をインペリアリ式（÷2, 3, 4…）にする。大党に有利"),
  threshold3:      b("阻止条項（全国得票3%）", 58, 55, 40, .5, "lower", "全国の比例の得票が3%に届かない党には比例の議席を配らない"),
  thresholdOff:    b("阻止条項の撤廃", 38, 42, 68, -.4, "lower", "比例の阻止条項をなくす"),
  unified:         b("比例統一名簿", 40, 45, 65, -.4, "lower", "近い党が比例名簿をひとつにまとめられる"),
  nationwide:      b("衆院比例の全国一区化", 45, 40, 80, -.5, "lower", "比例ブロックをやめ、全国で配分する"),
  parallel:        b("小選挙区比例代表並立制", 55, 55, 40, .6, "lower", "現行の並立制（比例38%）に戻す"),
  quotaUp:         b("議員定数増", 40, 45, 55, -.3, "lower", "衆院の定数を約3%増やす"),
  quotaDown:       b("議員定数減", 65, 55, 60, .3, "lower", "衆院の定数を約3%減らす"),
  quotaPop:        b("人口比の定数見直し", 55, 50, 55, 0, "lower", "人口比で選挙区を配り直す"),
  quotaDownSMD:    b("選挙区定数減", 40, 45, 65, -.4, "lower", "選挙区を10減らす"),
  quotaDownPR:     b("比例定数減", 65, 60, 40, .7, "lower", "比例を10減らす"),
  quotaDown10:     b("議員定数1割減", 75, 55, 70, .5, "lower", "衆院の定数を1割減らす（比例から）"),
  abolishSMD:      b("選挙区廃止", 35, 40, 75, -1, "lower", "全議席を比例にする"),
  abolishPR:       b("比例代表廃止", 65, 65, 35, 1, "lower", "全議席を選挙区にする"),
  restoreParallel: b("並立制で復活", 55, 55, 40, .3, "lower", "選挙区と比例を戻し、並立制にする"),
  restoreRenyo:    b("連用制で復活", 40, 45, 60, -.3, "lower", "選挙区と比例を戻し、連用制にする"),
  restoreHeiyo:    b("並用制で復活", 40, 45, 65, -.3, "lower", "選挙区と比例を戻し、並用制にする"),
  prRatioUp:       b("比例割合増", 35, 40, 70, -.5, "lower", "比例の割合を10ポイント上げる"),
  prRatioDown:     b("比例割合減", 65, 60, 40, .5, "lower", "比例の割合を10ポイント下げる"),
  adams:           b("区割りの見直し（アダムズ方式）", 50, 50, 50, 0, "lower", "人口比で区割りを見直す", { baseBias: -.2 }), // 21.1 base 0.7以上の党に−0.2
  submitRelax:     b("提出要件の緩和", 50, 50, 50, -.6, "rules", "提出要件を半分にする（衆院10人、参院5人）"),
  submitStrict:    b("提出要件の厳格化", 50, 50, 50, .6, "rules", "提出要件を元に戻す（衆院20人、参院10人）"),
  // 19.4 参院
  upperGoku:       b("参院の合区解消", 50, 50, 50, .3, "upper", "鳥取・島根、徳島・高知の合区をやめる"),
  upperFrame:      b("特定枠の廃止", 50, 50, 50, 0, "upper", "比例の特定枠をなくす", { special: { ldp: -.2, reiwa: -.1 } }),
  upperPRUp:       b("参院の比例を増やす", 50, 50, 50, -.5, "upper", "改選ごとに比例+10、選挙区−10"),
  upperQuotaDown:  b("参院の定数を減らす", 50, 50, 50, .3, "upper", "改選ごとに選挙区−3、比例−3"),
  upperPRonly:     b("参院の全国比例のみ", 50, 50, 50, -.9, "upper", "改選124をすべて比例にする"),
  upperPref:       b("参院の都道府県代表制", 50, 50, 50, .6, "upper", "各都道府県から改選ごとに2人。比例は廃止"),
  upperBlock:      b("参院のブロック制", 50, 50, 50, -.3, "upper", "選挙区を11ブロックの大選挙区にする"),
  upperSTV:        b("参院の単記移譲式", 50, 50, 50, -.4, "upper", "選挙区の投票で、順位を付けて票を移す"),
  upperIndirect:   b("参院の間接選挙", 50, 50, 50, .4, "upper", "選挙区の議員を地方議員が選ぶ", { needs: "upperSystem" }),
  upperStateGov:   b("参院の自治体政府代表制", 50, 50, 50, .5, "upper", "知事が改選ごとに2人を送る。比例は廃止", { needs: "upperSystem" }),
  upperAppointed:  b("参院の任命制", 50, 50, 50, .8, "upper", "改選ごとの124人を内閣が任命する", { needs: "upperSystem" }),
  upperFix:        b("参院の定数の是正", 50, 50, 50, .1, "upper", "合区を広げ、人口比で定数を配り直す"),
  // 19.2 参院比例の配分方式（衆院とは別に切り替える。方式と制度効果は12.2の表と同じ）
  upperSainte:          b("参院比例の修正サンラグ方式", 35, 40, 70, -.6, "upper", "参院比例の配分を修正サンラグ式（÷1.4, 3, 5…）にする"),
  upperAllocDhondt:     b("参院比例をドント式に戻す", 55, 55, 45, .4, "upper", "参院比例の配分をドント式（÷1, 2, 3…）に戻す"),
  upperAllocSainteP:    b("参院比例のサンラグ方式", 35, 40, 70, -.7, "upper", "参院比例の配分をサンラグ式（÷1, 3, 5…）にする。小党に1議席目が届きやすい"),
  upperAllocDanish:     b("参院比例のデンマーク方式", 35, 40, 72, -.8, "upper", "参院比例の配分をデンマーク式（÷1, 4, 7…）にする。小党にさらに有利"),
  upperAllocAdams:      b("参院比例のアダムズ方式", 30, 40, 75, -.9, "upper", "参院比例の配分をアダムズ式（÷0, 1, 2…）にする。得票のある党にまず1議席ずつ配る"),
  upperAllocHare:       b("参院比例のヘア式最大剰余法", 38, 42, 68, -.7, "upper", "参院比例で、得票÷（総得票÷定数）の整数部を配り、残りを剰余の大きい順に配る"),
  upperAllocDroop:      b("参院比例のドループ式最大剰余法", 45, 48, 58, -.3, "upper", "参院比例で、ヘア式の基数を（総得票÷（定数＋1））＋1にする。ドント式に近い"),
  upperAllocImperiali:  b("参院比例のインペリアリ方式", 60, 58, 40, .6, "upper", "参院比例の配分をインペリアリ式（÷2, 3, 4…）にする。大党に有利"),
};
// 20.3 憲法改正
Data.amendments = {
  emergency:   { name: "緊急事態条項", v: [55, 75, 70, 50, 50], w: [.1, .8, .6, 0, 0] },
  upperRegion: { name: "参院の地域代表", v: [45, 70, 50, 55, 40], w: [.3, .7, 0, .2, .3] },
  upperSystem: { name: "参院の構成", v: [55, 65, 50, 50, 30], w: [.2, .6, 0, 0, .4] },
};

// 23.7 選挙制度の法案の分類（画面で分けて見せる）
Data.systemBillGenres = [
  { id: "lowerSystem", name: "衆院の選挙制度", note: "選挙区と比例の組み合わせ方", keys: ["parallel", "pr", "mid", "renyo", "heiyo", "prRatioUp", "prRatioDown", "abolishSMD", "abolishPR", "restoreParallel", "restoreRenyo", "restoreHeiyo"] },
  { id: "lowerQuota", name: "衆院の定数・区割り", note: "議席の数と、選挙区の配り方", keys: ["quotaUp", "quotaDown", "quotaDown10", "quotaDownSMD", "quotaDownPR", "quotaPop", "adams"] },
  { id: "voting", name: "投票の方法", note: "票の数え方と、比例の名簿・ブロック", keys: ["runoff", "unified", "nationwide"] },
  { id: "alloc", name: "衆院比例の配分方式", note: "比例の議席を党に分ける計算。小党に有利な順：アダムズ＞デンマーク＞サンラグ＞修正サンラグ≒ヘア＞ドループ＞ドント＞インペリアリ", keys: ["allocDhondt", "sainte", "allocSainteP", "allocDanish", "allocAdams", "allocHare", "allocDroop", "allocImperiali", "threshold3", "thresholdOff"] },
  { id: "upperSystem", name: "参院の選挙制度", note: "選挙区と比例の形", keys: ["upperPRUp", "upperPRonly", "upperBlock", "upperSTV", "upperPref", "upperGoku", "upperFrame"] },
  { id: "upperAlloc", name: "参院比例の配分方式", note: "参院の全国比例の議席を党に分ける計算。衆院とは別に切り替える。小党に有利な順：アダムズ＞デンマーク＞サンラグ＞修正サンラグ≒ヘア＞ドループ＞ドント＞インペリアリ", keys: ["upperAllocDhondt", "upperSainte", "upperAllocSainteP", "upperAllocDanish", "upperAllocAdams", "upperAllocHare", "upperAllocDroop", "upperAllocImperiali"] },
  { id: "upperQuota", name: "参院の定数", note: "議席の数と、一票の格差", keys: ["upperQuotaDown", "upperFix"] },
  { id: "upperSelect", name: "参院の選び方（改憲が要る）", note: "選挙によらずに議員を選ぶ。憲法43条の改正が要る", keys: ["upperIndirect", "upperStateGov", "upperAppointed"] },
  { id: "rules", name: "国会のルール", note: "法案の提出要件", keys: ["submitRelax", "submitStrict"] },
];

// 12.2 比例の配分方式。kind "div" は除数方式（d(n) は n 議席目を持つ党の次の除数）、"lr" は最大剰余法
Data.allocMethods = {
  dhondt:    { name: "ドント式", kind: "div", d: n => n + 1, label: "÷1, 2, 3…" },
  sainte:    { name: "修正サンラグ式", kind: "div", d: n => n === 0 ? 1.4 : 2 * n + 1, label: "÷1.4, 3, 5…" },
  sainteP:   { name: "サンラグ式", kind: "div", d: n => 2 * n + 1, label: "÷1, 3, 5…" },
  danish:    { name: "デンマーク式", kind: "div", d: n => 3 * n + 1, label: "÷1, 4, 7…" },
  adams:     { name: "アダムズ式", kind: "div", d: n => n, label: "÷0, 1, 2…" },
  imperiali: { name: "インペリアリ式", kind: "div", d: n => n + 2, label: "÷2, 3, 4…" },
  hare:      { name: "ヘア式最大剰余法", kind: "lr", quota: (v, s) => v / s, label: "基数 総得票÷定数" },
  droop:     { name: "ドループ式最大剰余法", kind: "lr", quota: (v, s) => Math.floor(v / (s + 1)) + 1, label: "基数 総得票÷（定数＋1）＋1" },
};

