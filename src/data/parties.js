"use strict";
// 仕様 2.3, 2.4, 4.3, 4.5, 4.7, 7.2（看板の目標）, 22.2, 27.4
// axes = [経済, 社会, 安全保障, 対外姿勢, 組織]
// 23章 政党の色は、原則としてその政党のテーマカラーを使う。区別しやすさと読みやすさのため調整する。
// 自民は近年の赤（野党の青と対になる形）、共産はテーマカラーの赤が自民と近いため紫を使う。
// 黄色・ミントグリーンなど明るいテーマカラーは、札の文字と塗りが読める明るさまで濃くする。
// 青系（立憲・保守・社民）とピンク系（公明・れいわ・いのち）は、明るさと色相をずらして分ける。
// 自党は朱色を基本とし、他党の色と近いときは候補から離れた色へずらす（Sim.state.ensureOwnColor）。
Data.partyDefs = {
  ldp:      { name: "自由民主党", short: "自民", color: "#ad1f2d", axes: [65, 70, 75, 40, 45], base: 0.85, vol: 0.8, spread: 20, faultAxis: 1,
              flagship: [{ lever: "defense", dir: 1, target: 2.0 }] },
  cdp:      { name: "立憲民主党", short: "立憲", color: "#184589", axes: [35, 30, 35, 30, 40], base: 0.55, vol: 1.0, spread: 18, faultAxis: 2,
              flagship: [{ lever: "minWage", dir: 1, target: 1500 }, { lever: "surname", dir: 1, target: 1 }, { lever: "vatFood", dir: -1, target: 0 }, { lever: "donation", dir: 1, target: 2 }] },
  ishin:    { name: "日本維新の会", short: "維新", color: "#558b2f", axes: [75, 55, 70, 45, 65], base: 0.75, vol: 1.0, spread: 12, faultAxis: 3,
              flagship: [{ lever: "eduFree", dir: 1, target: 3 }, { lever: "socialIns", dir: -1, target: 25 }] },
  dpfp:     { name: "国民民主党", short: "国民", color: "#c49000", axes: [50, 45, 70, 35, 35], base: 0.35, vol: 1.2, spread: 10, faultAxis: 4,
              flagship: [{ lever: "taxWall", dir: 1, target: 200 }] },
  komeito:  { name: "公明党", short: "公明", color: "#ef5b82", axes: [45, 55, 40, 30, 20], base: 0.15, vol: 0.3, spread: 5, faultAxis: 1, organized: true,
              flagship: [{ lever: "vatFood", dir: -1, target: 0 }, { lever: "childBen", dir: 1, target: 5 }] },
  reiwa:    { name: "れいわ新選組", short: "れいわ", color: "#d6007f", axes: [15, 20, 15, 65, 70], base: 0.15, vol: 1.2, spread: 8, faultAxis: 0,
              flagship: [{ lever: "vatStd", dir: -1, target: 0 }] },
  jcp:      { name: "日本共産党", short: "共産", color: "#7b1fa2", axes: [10, 15, 10, 70, 30], base: 0.05, vol: 0.5, spread: 5, faultAxis: 1, organized: true,
              flagship: [{ lever: "minWage", dir: 1, target: 1700 }] },
  sdp:      { name: "社会民主党", short: "社民", color: "#039be5", axes: [20, 20, 10, 65, 30], base: 0.05, vol: 1.0, spread: 8, faultAxis: 0, flagship: [] },
  sanseito: { name: "参政党", short: "参政", color: "#ef6c00", axes: [45, 85, 80, 90, 70], base: 0.20, vol: 1.5, spread: 12, faultAxis: 0,
              flagship: [{ lever: "immigrant", dir: -1, target: 50 }, { lever: "landReg", dir: 1, target: 2 }, { lever: "spyLaw", dir: 1, target: 1 }] },
  hoshu:    { name: "日本保守党", short: "保守", color: "#1565c0", axes: [60, 90, 90, 85, 75], base: 0.20, vol: 1.3, spread: 8, faultAxis: 0,
              flagship: [{ lever: "spyLaw", dir: 1, target: 1 }, { lever: "landReg", dir: 1, target: 2 }, { lever: "immigrant", dir: -1, target: 50 }] },
  mirai:    { name: "チームみらい", short: "みらい", color: "#00a98f", axes: [60, 35, 50, 30, 90], base: 0.25, vol: 1.5, spread: 8, faultAxis: 0,
              flagship: [{ lever: "digital", dir: 1, target: 3 }, { lever: "donation", dir: 1, target: 2 }] },
  genzei:   { name: "減税日本・ゆうこく連合", short: "減ゆ", color: "#795548", axes: [55, 65, 60, 75, 60], base: 0.45, vol: 1.2, spread: 8, faultAxis: 0, flagship: [] },
  okinawa:  { name: "沖縄の風", short: "沖風", color: "#546e7a", axes: [30, 30, 15, 60, 40], base: 0.30, vol: 1.0, spread: 8, faultAxis: 0, flagship: [] },
  inochi:   { name: "いのちの党", short: "いのち", color: "#880e4f", axes: [50, 50, 50, 50, 50], base: 0.30, vol: 1.0, spread: 8, faultAxis: 0, flagship: [] },
  ind:      { name: "無所属・その他", short: "無他", color: "#a39e93", axes: [50, 50, 50, 50, 50], base: 0.70, vol: 0.5, spread: 30, faultAxis: 0, flagship: [], independent: true },
};
// 23章 自党の色。朱色を基本とし、生きている他党の色との距離（RGB）が minDistance 未満で
// 近いときは、candidates を順に試して他党すべてと minDistance 以上離れる最初の色へずらす。
// 朱色は自民の赤・参政の橙と近いため、鮮紅へずれる。候補はどれも、札の文字として
// ライト・ダークで読め、白文字を載せても読める明るさにそろえてある
Data.ownColor = {
  base: "#df3f26", minDistance: 80,
  candidates: ["#df3f26", "#f40009", "#007b43", "#6a1b9a", "#00838f", "#827717", "#3949ab"],
};
// 難易度ごとの初期値。support は比例の投票先の割合（%）として扱う。
// lower: 衆院、upperA: 2028年改選の組、upperB: 2031年改選の組（19.1）、smd: 衆院の選挙区の擁立数（12.4）
// 易しい版の参院は docs/research-values.md の会派別（2025年改選の組を upperB に読み替える。19.1）
// 易しい版の支持率は2024年衆院選の比例得票率。社民は無所属・その他に含める。
// 難しい版の支持率と参院の組ごとの内訳は仮。
Data.partyInit = {
  easy: {
    ldp:      { support: 26.7, lower: 196, upperA: 61, upperB: 52, smd: 266 },
    cdp:      { support: 21.2, lower: 148, upperA: 18, upperB: 24, smd: 207 },
    dpfp:     { support: 11.3, lower: 28,  upperA: 7,  upperB: 5,  smd: 41 },
    komeito:  { support: 10.9, lower: 24,  upperA: 13, upperB: 14, smd: 11 },
    ishin:    { support: 9.4,  lower: 38,  upperA: 12, upperB: 6,  smd: 164 },
    reiwa:    { support: 7.0,  lower: 9,   upperA: 3,  upperB: 2,  smd: 20 },
    jcp:      { support: 6.2,  lower: 8,   upperA: 4,  upperB: 7,  smd: 213 },
    sanseito: { support: 3.4,  lower: 3,   upperA: 0,  upperB: 0,  smd: 85 },
    hoshu:    { support: 2.1,  lower: 3,   upperA: 0,  upperB: 0,  smd: 26 },
    mirai:    { support: 0.6,  lower: 1,   upperA: 0,  upperB: 0,  smd: 0 },
    okinawa:  { support: 0.2,  lower: 0,   upperA: 1,  upperB: 1,  smd: 0 },
    ind:      { support: 1.8,  lower: 7,   upperA: 4,  upperB: 6,  smd: 30 },
  },
  hard: {
    ldp:      { support: 33,   lower: 316, upperA: 61, upperB: 39, smd: 285 },
    komeito:  { support: 12,   lower: 27,  upperA: 13, upperB: 8,  smd: 0 },
    cdp:      { support: 9,    lower: 22,  upperA: 17, upperB: 22, smd: 150 },
    ishin:    { support: 9,    lower: 36,  upperA: 12, upperB: 7,  smd: 22 },
    dpfp:     { support: 10,   lower: 28,  upperA: 8,  upperB: 17, smd: 100 },
    sanseito: { support: 8,    lower: 15,  upperA: 1,  upperB: 14, smd: 180 },
    mirai:    { support: 7,    lower: 11,  upperA: 1,  upperB: 1,  smd: 10 },
    jcp:      { support: 3.5,  lower: 4,   upperA: 4,  upperB: 3,  smd: 150 },
    reiwa:    { support: 2,    lower: 1,   upperA: 0,  upperB: 0,  smd: 10 },
    hoshu:    { support: 1.5,  lower: 0,   upperA: 0,  upperB: 2,  smd: 10 },
    genzei:   { support: 1,    lower: 1,   upperA: 0,  upperB: 0,  smd: 5 },
    sdp:      { support: 1,    lower: 0,   upperA: 1,  upperB: 1,  smd: 5 },
    okinawa:  { support: 0.2,  lower: 0,   upperA: 1,  upperB: 1,  smd: 0 },
    inochi:   { support: 0.3,  lower: 0,   upperA: 2,  upperB: 3,  smd: 0 },
    ind:      { support: 1.5,  lower: 4,   upperA: 3,  upperB: 4,  smd: 30 },
  },
};
// 22.2 地方議員（総務省 2025-12-31現在）。推薦首長は仮の目安。[県議, 市町村議, 知事, 市区町村長]
Data.localInit = {
  ldp: [1267, 2049, 20, 600], cdp: [230, 756, 5, 230], ishin: [72, 419, 2, 60], dpfp: [58, 285, 3, 180],
  komeito: [187, 2573, 2, 420], reiwa: [6, 189, 0, 3], jcp: [99, 1982, 0, 35], sanseito: [9, 179, 0, 5],
  hoshu: [0, 8, 0, 3], mirai: [0, 0, 0, 0], genzei: [0, 50, 0, 10], sdp: [10, 120, 0, 5], okinawa: [5, 20, 0, 5], inochi: [0, 0, 0, 0],
  ind: [671, 3726, 15, 300],
};
Data.LOCAL_TOTAL = { pref: 2599, muni: 28696, mayors: 1741 };
// 27.3, 27.4 新しい党の名前
Data.partyNames = ["新風の会", "地域政党連合", "生活防衛党", "未来選択党", "国民会議", "改革連合", "暮らしの党", "日本再生党", "市民の声", "新しい保守"];
// 4.5 年代
Data.segmentsInit = [
  { name: "18〜29歳", v: [35, 25, 50, 40, 85], sns: 1, w: .14, turnout: .42, trait: "SNSで動きやすく、投票率は低め" },
  { name: "30〜44歳", v: [35, 35, 50, 45, 70], sns: .6, w: .20, turnout: .55, trait: "子育てと家計に敏感" },
  { name: "45〜59歳", v: [45, 50, 55, 50, 50], sns: 0, w: .24, turnout: .65, trait: "賃金と雇用を重視" },
  { name: "60〜74歳", v: [50, 65, 55, 50, 35], sns: -.6, w: .24, turnout: .75, trait: "年金・医療と安定を重視" },
  { name: "75歳以上", v: [42, 72, 50, 50, 25], sns: -1, w: .18, turnout: .68, trait: "地域と対面の信頼が効く" },
];
// 4.8 支持層の基盤。v は位置ベクトル、mob は動員力の係数、segs は評価に上乗せする年代（名前の先頭）
// action は基盤を持つ党だけに出る行動、style は活動の傾向（4.6）の値
Data.bases = [
  { id: "union", name: "労組", v: [30, 40, 45, 35, 10], mob: 1.0, segs: [], action: "労組回り", style: 0,
    desc: "民間労組の現役世代と関係を作る。動員力が最も高い。" },
  { id: "industry", name: "業界団体", v: [70, 60, 60, 45, 20], mob: .9, segs: [], action: "業界団体回り", style: 0,
    desc: "業界団体と関係を作る。動員力が高い。" },
  { id: "localOrg", name: "地域の団体", v: [50, 60, 55, 45, 25], mob: .9, segs: ["60", "75"], action: "地域団体回り", style: 10,
    desc: "地域の団体と関係を作る。60歳以上の評価に上乗せが付く。" },
  { id: "religion", name: "宗教団体", v: [45, 75, 50, 40, 15], mob: 1.0, segs: [], action: "宗教団体回り", style: 0,
    desc: "宗教団体と関係を作る。動員力が最も高い。" },
  { id: "youthNet", name: "若年ネット", v: [40, 30, 45, 40, 90], mob: .5, segs: ["18", "30"], action: "ネットの支持者を集める", style: 90,
    desc: "ネットの若い支持者を集める。18〜44歳の評価に上乗せが付く。" },
  { id: "child", name: "子育て層", v: [35, 35, 45, 35, 60], mob: .6, segs: ["30"], action: "子育て層に訴える", style: 50,
    desc: "子育て層に訴える。30〜44歳の評価に上乗せが付く。" },
  { id: "elderLocal", name: "高齢・地域", v: [45, 70, 55, 50, 30], mob: .8, segs: ["60", "75"], action: "高齢者・地域を回る", style: 10,
    desc: "高齢者と地域を回る。60歳以上の評価に上乗せが付く。" },
  { id: "unaffiliated", name: "無党派", v: [55, 45, 50, 50, 85], mob: .4, segs: [], action: "無党派に訴える", style: 70,
    desc: "組織に属さない無党派に訴える。動員力は低い。" },
];
// 4.5 結党プリセット（bases は 4.8 の既定基盤）
Data.presets = {
  minsha:       { axes: [40, 45, 80, 35, 25], name: "民主社会党", short: "民社党", desc: "民主社会主義。左右の全体主義を排し、現場で働く人から豊かになる。", support: 0.8, trust: 55, bases: [{ id: "union", value: 35 }], style: 45 },
  center:       { axes: [50, 50, 50, 45, 45], name: "中道改革党", short: "中道党", desc: "分断を避け、政策ごとに協力する包括政党。", support: 1.0, trust: 50, bases: [{ id: "localOrg", value: 30 }], style: 55 },
  conservative: { axes: [65, 75, 75, 60, 55], name: "保守国民党", short: "保守党", desc: "伝統と安全保障を重視し、経済成長を掲げる。", support: 1.2, trust: 45, bases: [{ id: "industry", value: 30 }, { id: "elderLocal", value: 45 }], style: 45 },
  progressive:  { axes: [30, 30, 30, 35, 45], name: "市民進歩党", short: "進歩党", desc: "格差是正と子育て支援を前面に出す革新政党。", support: 1.1, trust: 48, bases: [{ id: "child", value: 40 }, { id: "youthNet", value: 45 }], style: 65 },
  tisza:        { axes: [55, 45, 50, 35, 80], name: "尊重と自由の党", short: "自由党", desc: "ティサ型。既存野党に頼らず、地方行脚とSNSで無党派を直接つかむ。", support: 1.4, trust: 52, bases: [{ id: "unaffiliated", value: 40 }, { id: "youthNet", value: 50 }], style: 85 },
  reform:       { axes: [70, 80, 70, 90, 75], name: "日本改革党", short: "改革党", desc: "Reform UK型。主権・移民・減税を掲げ、既存政党への怒りを票に変える。", support: 1.5, trust: 38, bases: [{ id: "unaffiliated", value: 35 }], style: 80 },
  afd:          { axes: [45, 85, 65, 90, 65], name: "国民同盟", short: "同盟", desc: "AfD型。地域支部とネット動員で、特定地域から全国へ広げる。反発も強い。", support: 1.3, trust: 30, bases: [{ id: "localOrg", value: 35 }], style: 85 },
  africa:       { axes: [35, 40, 40, 65, 60], name: "青年連合", short: "青年党", desc: "アフリカ諸国の青年動員型。音楽・集会・地域ネットワークで若者を組織する。", support: 1.2, trust: 46, bases: [{ id: "youthNet", value: 60 }], style: 75 },
  independent:  { axes: [50, 45, 50, 45, 90], name: "無党派連合", short: "無党派", desc: "労組にも団体にも依存しない。個人寄付とボランティアだけで戦う。", support: 1.0, trust: 58, bases: [{ id: "unaffiliated", value: 45 }], style: 80, membership: "open" },
};
