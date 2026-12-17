"use strict";
// 仕様 12.4 選挙区のデータ。都道府県ごとの小選挙区の数（2022年の区割り）、比例ブロック、
// 大都市・都市の選挙区の数（仮）から289選挙区を作る。有権者数は1選挙区あたりの平均に種類の係数を掛けた仮の値。
// [都道府県, 選挙区の数, 比例ブロック, 大都市の数, 都市の数]
Data.prefTable = [
  ["北海道",12,"hokkaido",4,2],["青森県",3,"tohoku",0,1],["岩手県",3,"tohoku",0,1],["宮城県",5,"tohoku",2,1],["秋田県",3,"tohoku",0,1],["山形県",3,"tohoku",0,1],["福島県",4,"tohoku",0,2],
  ["茨城県",7,"kitakanto",0,3],["栃木県",5,"kitakanto",0,2],["群馬県",5,"kitakanto",0,2],["埼玉県",16,"kitakanto",5,8],
  ["千葉県",14,"minamikanto",5,6],["神奈川県",20,"minamikanto",12,7],["山梨県",2,"minamikanto",0,1],["東京都",30,"tokyo",25,5],
  ["新潟県",5,"hokuriku",0,2],["富山県",3,"hokuriku",0,1],["石川県",3,"hokuriku",0,1],["福井県",2,"hokuriku",0,1],["長野県",5,"hokuriku",0,2],
  ["岐阜県",5,"tokai",0,2],["静岡県",8,"tokai",0,4],["愛知県",16,"tokai",5,8],["三重県",4,"tokai",0,2],
  ["滋賀県",3,"kinki",0,2],["京都府",6,"kinki",3,1],["大阪府",19,"kinki",12,7],["兵庫県",12,"kinki",3,5],["奈良県",3,"kinki",0,2],["和歌山県",2,"kinki",0,1],
  ["鳥取県",2,"chugoku",0,1],["島根県",2,"chugoku",0,1],["岡山県",4,"chugoku",0,2],["広島県",6,"chugoku",2,2],["山口県",3,"chugoku",0,1],
  ["徳島県",2,"shikoku",0,1],["香川県",3,"shikoku",0,1],["愛媛県",3,"shikoku",0,1],["高知県",2,"shikoku",0,1],
  ["福岡県",11,"kyushu",3,4],["佐賀県",2,"kyushu",0,1],["長崎県",3,"kyushu",0,1],["熊本県",4,"kyushu",0,2],["大分県",3,"kyushu",0,1],["宮崎県",3,"kyushu",0,1],["鹿児島県",4,"kyushu",0,1],["沖縄県",4,"kyushu",0,2],
];
Data.blocks = { hokkaido: ["北海道", 8], tohoku: ["東北", 12], kitakanto: ["北関東", 19], minamikanto: ["南関東", 23], tokyo: ["東京", 19], hokuriku: ["北陸信越", 10], tokai: ["東海", 21], kinki: ["近畿", 28], chugoku: ["中国", 10], shikoku: ["四国", 6], kyushu: ["九州", 20] };
Data.districts = (() => {
  const out = [], typeVoters = { metro: 1.08, urban: 1.0, rural: .9 };
  for (const [pref, n, block, metro, urban] of Data.prefTable) {
    for (let i = 1; i <= n; i++) {
      const type = i <= metro ? "metro" : i <= metro + urban ? "urban" : "rural";
      out.push({ id: `${pref.replace(/[都道府県]$/, "")}${i}`, pref, block, type, voters: Math.round(357000 * typeVoters[type]) });
    }
  }
  return out;
})();
// 参院の選挙区（改選数）。合区2つを含めて45。
Data.upperDistricts = (() => {
  const seats = { "東京都": 6, "神奈川県": 4, "大阪府": 4, "埼玉県": 4, "愛知県": 4, "北海道": 3, "千葉県": 3, "兵庫県": 3, "福岡県": 3, "茨城県": 2, "静岡県": 2, "京都府": 2, "広島県": 2 };
  const out = [];
  for (const [pref, n, block] of Data.prefTable) {
    if (pref === "鳥取県" || pref === "徳島県") continue;
    const name = pref === "島根県" ? "鳥取・島根" : pref === "高知県" ? "徳島・高知" : pref;
    const prefs = pref === "島根県" ? ["鳥取県", "島根県"] : pref === "高知県" ? ["徳島県", "高知県"] : [pref];
    const smd = Data.prefTable.filter(p => prefs.includes(p[0])).reduce((a, p) => a + p[1], 0);
    out.push({ id: name, prefs, block, seats: seats[pref] || 1, voters: smd * 357000, type: smd >= 12 ? "metro" : smd >= 5 ? "urban" : "rural" });
  }
  return out;
})();
// 12.4 党の地域ごとの強さ（仮。初期の議席に近づくよう tools/calibrate で確かめる）
Data.regional = {
  // type：選挙区の種類の倍率、pref：都道府県の倍率、smd：選挙区の候補者の強さ（比例の支持率との比）
  ldp:      { type: { metro: .9, urban: 1.0, rural: 1.1 }, pref: {} },
  cdp:      { type: { metro: 1.15, urban: 1.0, rural: .85 }, pref: { "北海道": 1.4, "新潟県": 1.3 }, smd: 1.3 },
  ishin:    { type: { metro: 1.0, urban: .85, rural: .4 }, pref: { "大阪府": 8.0, "兵庫県": 2.2 } },
  dpfp:     { type: { urban: 1.1 }, pref: { "愛知県": 1.8, "静岡県": 1.4 }, smd: 1.4 },
  komeito:  { type: {}, pref: { "大阪府": 1.5, "兵庫県": 1.3 }, smd: 1.3 },
  jcp:      { type: { metro: 1.1 }, pref: { "沖縄県": 2.0, "京都府": 1.4 } },
  reiwa:    { type: { metro: 1.2 }, pref: {} },
  sanseito: { type: { urban: 1.1 }, pref: {} },
  hoshu:    { type: {}, pref: { "愛知県": 1.8 } },
  mirai:    { type: { metro: 1.5, rural: .5 }, pref: {} },
  genzei:   { type: {}, pref: { "愛知県": 2.0, "佐賀県": 2.0 } },
  okinawa:  { type: {}, pref: { "沖縄県": 6.0 } },
  ind:      { type: { rural: 1.2 }, pref: {}, smd: 3.0 },
};
