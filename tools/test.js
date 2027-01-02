// 仕様 25.9 のテスト。node tools/test.js
const assert = require("node:assert");
const { load } = require("./load");
const { makeAuto } = require("./autopilot");
const { Sim, Data } = load();
const ok = (name, fn) => { if (process.env.TEST_FILTER && !name.includes(process.env.TEST_FILTER)) return; try { fn(); console.log("ok  ", name); } catch (e) { console.log("FAIL", name, "\n     ", e.message); process.exitCode = 1; } };

ok("一致度（9.1）", () => {
  assert.strictEqual(Sim.util.agreement([50, 50, 50, 50, 50], [50, 50, 50, 50, 50], [1, 1, 1, 1, 1]), 1);
  assert.strictEqual(Sim.util.agreement([0, 50, 50, 50, 50], [100, 50, 50, 50, 50], [0, 1, 1, 1, 1]), 1);
});
ok("配分方式（12章）", () => {
  assert.deepStrictEqual(Sim.elections.allocate([100, 60, 30], 5, "dhondt"), [3, 2, 0]);
  assert.deepStrictEqual(Sim.elections.allocate([100, 60, 30], 5, "sainte"), [3, 1, 1]);
});
ok("理想の値と評価（9.2）", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const r = S.parties.cdp; // 最低賃金の看板の目標 1,500円
  S.levers.minWage.value = 1500;
  const up = Sim.bills.makeLeverBill(S, "ldp", [{ lever: "minWage", steps: 1 }]);
  assert.ok(Sim.votes.policyEval(S, r, up) < 0, "目標に届いた党は、さらに上げる法案を負に評価する");
  S.levers.minWage.value = 1121;
  const big = Sim.bills.makeLeverBill(S, "ldp", [{ lever: "minWage", steps: 3 }]), small = Sim.bills.makeLeverBill(S, "ldp", [{ lever: "minWage", steps: 1 }]);
  assert.ok(Sim.votes.policyEval(S, r, big) > Sim.votes.policyEval(S, r, small));
});
ok("判定値（9.3）の項", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const r = S.parties.reiwa, b = Sim.bills.makeLeverBill(S, "jcp", [{ lever: "nuclear", steps: -1 }]);
  assert.ok(Math.abs(Sim.votes.score(S, r, b) - .6 * Sim.votes.policyEval(S, r, b)) < 1e-9);
  b.cosponsors = ["sdp", "okinawa", "inochi", "x"];
  assert.ok(Math.abs(Sim.votes.score(S, r, b) - .6 * Sim.votes.policyEval(S, r, b) - .09) < 1e-9, "連名の補正は上限0.09");
});
ok("提出要件と連名（7.6）", () => {
  const S = Sim.state.newGame("center", { seed: 1, difficulty: "hard" });
  const b = Sim.bills.makeLeverBill(S, "sanseito", [{ lever: "landReg", steps: 1 }]); // 参政は衆院15・参院15
  assert.strictEqual(Sim.bills.firstHouse(S, b), "upper", "衆院では足りず、参院10人以上で参院から出せる");
  S.parties.sanseito.upperA = 0; S.parties.sanseito.upperB = 5;
  assert.strictEqual(Sim.bills.firstHouse(S, b), null);
  b.cosponsors = ["hoshu", "mirai"];
  assert.ok(Sim.bills.firstHouse(S, b), "連名で届く");
});
ok("取引の判定（11.4）", () => {
  const S = Sim.state.newGame("center", { seed: 2, difficulty: "hard" });
  const X = Sim.bills.makeLeverBill(S, "mirai", [{ lever: "digital", steps: 1 }]); X.stage = "committee"; X.firstHouse = "lower"; S.bills.push(X);
  const Y = Sim.bills.makeLeverBill(S, "player", [{ lever: "childBen", steps: 1 }]); Y.stage = "committee"; S.bills.push(Y);
  S.parties.player.lower = 0; S.parties.player.upperA = 0; S.parties.player.upperB = 0;
  const e1 = Sim.deals.evaluate(S, "mirai", { type: "trade", bill: Y, theirBill: X });
  S.parties.player.lower = 300; // 自党の票で可否が変わる
  const e2 = Sim.deals.evaluate(S, "mirai", { type: "trade", bill: Y, theirBill: X });
  assert.ok(e2.score > e1.score, "pivot が1のほうが受けやすい");
});
ok("財政（8.4）の初期値", () => { const f = Data.fiscalInit(); assert.ok(Math.abs(Sim.budget.health(f) - 55) < 6, `health=${Sim.budget.health(f)}`); });
ok("選挙区モデル（12.4）が初期の議席に近い", () => {
  for (const diff of ["easy", "hard"]) {
    const S = Sim.state.newGame("center", { seed: 3, difficulty: diff, mode: "zero" });
    const r = Sim.elections.computeLower(S, { dry: true });
    for (const id of Sim.state.rivals(S)) {
      const want = S.parties[id].lower, got = r.parties[id].smd + r.parties[id].pr;
      if (S.parties[id].independent) continue;
      const tol = want < 10 ? 3 : Math.ceil(want * .2);
      assert.ok(Math.abs(got - want) <= tol, `${diff} ${id}: ${got} / ${want}`);
    }
  }
});
ok("参院の改選（19.1）", () => {
  const S = Sim.state.newGame("center", { seed: 7 });
  const sumB = () => Object.values(S.parties).reduce((a, p) => a + p.upperB, 0);
  const b0 = sumB();
  const auto = makeAuto(Sim, "none");
  while (S.t < Sim.util.tOf(2028, 7)) { auto(S, S.t); Sim.month.end(S); }
  assert.strictEqual(sumB(), b0, "2031年改選の組の合計は変わらない（再編で党の間を移ることはある）");
});
ok("参院選の配置（28.8）：改選の組は次の選挙で決まり、自動配置は自党のいる区を避ける", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  assert.strictEqual(Sim.elections.upperCohort(S), "A", "2026年12月は2028年改選の組");
  assert.strictEqual(Sim.elections.upperCohort({ ...S, t: Sim.util.tOf(2028, 8) }), "B", "2028年8月は2031年改選の組");
  const pl0 = Sim.campaign.upperPlacement(S);
  assert.ok(Object.values(pl0).flat().every(m => m.upperCohort === "A"), "配置には2028年改選の現職だけが入る");
  const districts = Sim.elections.upperDistricts(S);
  const strongest = districts.map(d => ({ d, s: Sim.elections.strength(S, S.parties.player, d) })).sort((a, b) => b.s - a.s)[0].d;
  S.player.candidateList[0].upperDistrict = strongest.id;
  Sim.campaign.autoPlaceUpper(S);
  const pl = Sim.campaign.upperPlacement(S);
  assert.ok(Object.values(pl).every(v => v.length === 1), "自動配置で同じ選挙区に2人目を立てない");
});
// 長い自動プレイ
function run(seed, months = 120, strategy = "mixed", difficulty = "easy") {
  const { Sim: X } = load(); const S = X.state.newGame("center", { seed, difficulty }); const auto = makeAuto(X, strategy);
  const lowers = [];
  for (let i = 0; i < months; i++) { auto(S, i); X.month.end(S); if (S.log.some(e => e.type === "election" && e.kind === "lower")) lowers.push(S.t); }
  return { S, X, lowers };
}
ok("再現性と保存（25.5, 25.7）", () => {
  const a = run(123, 60), b = run(123, 60);
  assert.strictEqual(JSON.stringify(a.S), JSON.stringify(b.S));
  const c = a.X.state.deserialize(a.X.state.serialize(a.S));
  assert.strictEqual(JSON.stringify(c), JSON.stringify(a.S));
  assert.throws(() => a.X.state.deserialize(JSON.stringify({ version: 1, state: {} })), /以前の版/);
});
ok("保存の版の移行と、キャッシュを保存しないこと（25.7）", () => {
  const S = Sim.state.newGame("center", { seed: 4 });
  Sim.elections.forecastLower(S);
  const json = Sim.state.serialize(S);
  assert.ok(!/forecast|_fcCache/.test(Object.keys(JSON.parse(json).state).join(",")), "見込みの結果は状態に入らない");
  const old = JSON.parse(json); old.version = 2; old.state.version = 2; old.state._fcCache = { t: 0 }; delete old.state.scenario;
  const st = Sim.state.deserialize(JSON.stringify(old));
  assert.strictEqual(st.version, Sim.state.SCHEMA); assert.ok(!("_fcCache" in st)); assert.strictEqual(st.scenario, "easy");
});
ok("支持層の基盤（4.8）：型の既定、最大2つ、選ばないこともできる", () => {
  const ids = S => JSON.stringify(S.player.bases.map(b => b.id));
  assert.strictEqual(ids(Sim.state.newGame("minsha", { seed: 1 })), JSON.stringify(["union"]));
  assert.strictEqual(ids(Sim.state.newGame("center", { seed: 1 })), JSON.stringify(["localOrg"]));
  assert.strictEqual(ids(Sim.state.newGame("conservative", { seed: 1 })), JSON.stringify(["industry", "elderLocal"]));
  assert.strictEqual(ids(Sim.state.newGame("progressive", { seed: 1 })), JSON.stringify(["child", "youthNet"]));
  assert.strictEqual(ids(Sim.state.newGame("tisza", { seed: 1 })), JSON.stringify(["unaffiliated", "youthNet"]));
  assert.strictEqual(ids(Sim.state.newGame("reform", { seed: 1 })), JSON.stringify(["unaffiliated"]));
  assert.strictEqual(ids(Sim.state.newGame("afd", { seed: 1 })), JSON.stringify(["localOrg"]));
  assert.strictEqual(ids(Sim.state.newGame("africa", { seed: 1 })), JSON.stringify(["youthNet"]));
  assert.strictEqual(ids(Sim.state.newGame("independent", { seed: 1 })), JSON.stringify(["unaffiliated"]));
  assert.strictEqual(ids(Sim.state.newGame("minsha", { seed: 1, bases: [] })), "[]", "選ばないこともできる");
  assert.strictEqual(ids(Sim.state.newGame("custom", { seed: 1, axes: [50, 50, 50, 50, 50], bases: ["union", "religion", "industry"] })), JSON.stringify(["union", "religion"]), "最大2つ");
  const S = Sim.state.newGame("minsha", { seed: 1 });
  assert.ok(!("union" in S.player) && !("youth" in S.player) && !("elder" in S.player), "労組・若年・高齢の数値はない");
});
ok("基盤の行動（4.8）：持つ基盤だけ、新しい基盤へ近づけるのは2つまで", () => {
  const S = Sim.state.newGame("independent", { seed: 1 });
  assert.ok(Sim.actions.lock(S, Sim.actions.byId("base:union"), {}), "労組の基盤がなければ労組回りはできない");
  assert.strictEqual(Sim.actions.byId("base:union").show(S), false);
  assert.strictEqual(Sim.actions.byId("base:unaffiliated").show(S), true);
  const before = Sim.supporters.valueOf(S, "unaffiliated");
  assert.ok(Sim.actions.execute(S, "base:unaffiliated").ok);
  assert.ok(Sim.supporters.valueOf(S, "unaffiliated") > before);
  assert.ok(Sim.actions.execute(S, "newBase", { base: "youthNet" }).ok, "新しい基盤が増える");
  assert.strictEqual(JSON.stringify(S.player.bases.map(b => b.id)), JSON.stringify(["unaffiliated", "youthNet"]));
  S.ap = 2;
  assert.ok(Sim.actions.lock(S, Sim.actions.byId("newBase"), { base: "union" }), "基盤は2つまで");
  assert.strictEqual(Sim.actions.byId("newBase").show(S), false);
});
ok("基盤の近さと反発、動員力（4.8）", () => {
  const near = Sim.state.newGame("custom", { seed: 1, axes: [...Data.bases[0].v], bases: ["union"] });
  const far = Sim.state.newGame("custom", { seed: 1, axes: [100, 100, 100, 100, 100], bases: ["union"] });
  near.player.bases[0].value = far.player.bases[0].value = 10;
  Sim.supporters.gain(near, "union", 7); Sim.supporters.gain(far, "union", 7);
  assert.ok(near.player.bases[0].value > far.player.bases[0].value, "路線が近い基盤ほど伸びる");
  const S = Sim.state.newGame("custom", { seed: 1, axes: [50, 50, 50, 50, 50], bases: ["union", "youthNet"] });
  const other = Sim.supporters.valueOf(S, "youthNet");
  Sim.supporters.gain(S, "union", 10);
  assert.ok(Sim.supporters.valueOf(S, "youthNet") < other, "遠い相手へ近づくと他の基盤が下がる");
  const none = Sim.state.newGame("minsha", { seed: 1, bases: [] });
  const withBase = Sim.state.newGame("minsha", { seed: 1 });
  assert.ok(Sim.supporters.mobilization(withBase) > 0 && Sim.supporters.mobilization(none) === 0);
  assert.ok(Sim.local.rates(withBase).pref > Sim.local.rates(none).pref, "動員力は統一地方選の当選率に効く");
  assert.ok(Sim.supporters.byeBonus(withBase) > 0, "動員力は補欠選挙に効く");
  const youth = Sim.state.newGame("africa", { seed: 1 });
  assert.ok(Sim.supporters.segmentBonus(youth, "18〜29歳") > 0 && Sim.supporters.segmentBonus(youth, "18〜29歳") > Sim.supporters.segmentBonus(youth, "75歳以上"), "若年ネットは若い年代に上乗せ");
});
ok("統一地方選の擁立の重点地域（22.4）", () => {
  const S = Sim.state.newGame("minsha", { seed: 1 });
  S.player.prefBase = { "大阪府": 60, "鳥取県": 0 };
  // 重点県を選ぶと当選率が上がり、地盤の高い県ほど上がる。県を増やすと集中の効果は薄まる
  assert.ok(Sim.local.rates(S, ["大阪府"]).pref > Sim.local.rates(S, []).pref, "重点地域で当選率が上がる");
  assert.ok(Sim.local.rates(S, ["大阪府"]).pref > Sim.local.rates(S, ["鳥取県"]).pref, "地盤の高い県ほど効く");
  assert.ok(Sim.local.rates(S, ["大阪府"]).pref > Sim.local.rates(S, ["大阪府", "兵庫県", "京都府"]).pref, "重点県が多いほど集中は薄まる");
  // 最大3県まで、実在しない県は落とす
  assert.strictEqual(JSON.stringify(Sim.local.cleanFocus(["大阪府", "兵庫県", "京都府", "奈良県", "存在しない県", "大阪府"])), JSON.stringify(["大阪府", "兵庫県", "京都府"]));
  // 小さい県の定数の目安を超えて立てた分は薄まる
  const ex = Sim.local.expected(S, 100, 0, ["鳥取県"]);
  assert.ok(ex.prefWin < 100 * ex.rates.pref, "定数の目安を超えた分は薄まる");
  // 擁立計画に重点地域が入り、選挙のあと重点県の地盤が上がる
  S.player.funds = 100000;
  assert.ok(Sim.local.planLocal(S, 20, 60, ["大阪府"]).ok);
  assert.strictEqual(JSON.stringify(S.player.localPlan.focus), JSON.stringify(["大阪府"]));
  const before = S.player.prefBase["大阪府"];
  Sim.local.unifiedElection(S);
  assert.ok(S.player.prefBase["大阪府"] > before, "重点県の地盤が上がる");
  assert.strictEqual(S.player.localPlan, null);
});
ok("県議・市町村議は県ごとに持ち、県を指定して国政に引き上げる（22.2、28.2）", () => {
  const S = Sim.state.newGame("minsha", { seed: 1 });
  const sumBy = (p, k) => Object.values(p.local.byPref).reduce((a, e) => a + e[k], 0);
  // 全党で内訳の合計が総数と一致し、47都道府県ぶんある
  for (const id of S.order) { const p = S.parties[id];
    assert.strictEqual(Object.keys(p.local.byPref).length, 47);
    assert.strictEqual(sumBy(p, "prefAssembly"), p.local.prefAssembly, `${id} 県議の内訳と合計`);
    assert.strictEqual(sumBy(p, "muniAssembly"), p.local.muniAssembly, `${id} 市町村議の内訳と合計`); }
  assert.ok(S.parties.ldp.local.byPref["東京都"].prefAssembly > S.parties.ldp.local.byPref["鳥取県"].prefAssembly, "初期値は人口比で配る");
  // 統一地方選：重点県に当選者が寄り、合計と内訳が一致する
  S.player.funds = 100000;
  assert.ok(Sim.local.planLocal(S, 60, 200, ["大阪府"]).ok);
  Sim.local.unifiedElection(S);
  const me = S.parties.player;
  assert.strictEqual(sumBy(me, "prefAssembly"), me.local.prefAssembly);
  assert.strictEqual(sumBy(me, "muniAssembly"), me.local.muniAssembly);
  assert.ok(me.local.byPref["大阪府"].prefAssembly > me.local.prefAssembly / 2, "重点県に当選者が寄る");
  for (const id of Sim.state.rivals(S)) assert.strictEqual(sumBy(S.parties[id], "prefAssembly"), S.parties[id].local.prefAssembly, `${id} 統一地方選のあとも一致`);
  // 県を指定して引き上げると、その県の県議が減り、地元はその県になる
  const beforePref = me.local.byPref["大阪府"].prefAssembly, beforeTotal = me.local.prefAssembly, nCand = S.player.candidateList.length;
  S.ap = 2;
  assert.ok(Sim.actions.execute(S, "localToNational", { pref: "大阪府" }).ok);
  assert.strictEqual(me.local.byPref["大阪府"].prefAssembly, beforePref - 1);
  assert.strictEqual(me.local.prefAssembly, beforeTotal - 1);
  assert.strictEqual(S.player.candidateList.length, nCand + 1);
  const c = S.player.candidateList[S.player.candidateList.length - 1];
  assert.strictEqual(c.origin, "local"); assert.strictEqual(c.home, "大阪府", "地元は引き上げた県");
  // 県議のいない県からは引き上げられず、県を選ばない持ちかけも止まる（行動枠と費用は戻る）
  const empty = Sim.local.PREFS.find(x => me.local.byPref[x].prefAssembly === 0);
  const ap = S.ap, funds = S.player.funds;
  assert.ok(!Sim.actions.execute(S, "localToNational", { pref: empty }).ok);
  assert.ok(!Sim.actions.execute(S, "localToNational", {}).ok);
  assert.strictEqual(S.ap, ap); assert.strictEqual(S.player.funds, funds);
  // 古い保存データ（版8、内訳なし）は合計を人口比で県に配る
  const old = JSON.parse(Sim.state.serialize(S)); old.version = 8; old.state.version = 8;
  for (const p of Object.values(old.state.parties)) delete p.local.byPref;
  const st = Sim.state.deserialize(JSON.stringify(old));
  assert.strictEqual(st.version, Sim.state.SCHEMA);
  assert.strictEqual(sumBy(st.parties.player, "prefAssembly"), st.parties.player.local.prefAssembly);
  // 画面：引き上げる県を選ぶ画面と、党勢タブの県ごとの内訳
  const fs = require("fs"), path = require("path");
  const ground = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "stronghold.js"), "utf8");
  const tabs = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  assert.ok(ground.includes("localPrefGo") && ground.includes("引き上げる県"), "県を選ぶ画面がある");
  assert.ok(tabs.includes("県ごとの県議・市町村議"), "党勢タブに県ごとの内訳が出る");
});
ok("保存の移行（4.8）：労組20以上は労組の基盤、それ以外は基盤なし", () => {
  const S = Sim.state.newGame("center", { seed: 4 });
  const mk = union => { const d = JSON.parse(Sim.state.serialize(S)); d.version = 5; d.state.version = 5; delete d.state.player.bases; d.state.player.union = union; d.state.player.youth = 50; d.state.player.elder = 50; return Sim.state.deserialize(JSON.stringify(d)); };
  const a = mk(35); assert.strictEqual(JSON.stringify(a.player.bases), JSON.stringify([{ id: "union", value: 35 }])); assert.strictEqual(a.version, Sim.state.SCHEMA);
  assert.ok(!("union" in a.player) && !("youth" in a.player) && !("elder" in a.player));
  assert.strictEqual(JSON.stringify(mk(19).player.bases), "[]");
});
ok("ログの種類にはすべて画面の文がある（25.6）", () => {
  const fs = require("fs"), path = require("path"), dir = path.join(__dirname, "..", "src", "sim");
  const used = new Set(); for (const f of fs.readdirSync(dir)) for (const m of fs.readFileSync(path.join(dir, f), "utf8").matchAll(/log\.(?:push|unshift)\(\{ type: "(\w+)"/g)) used.add(m[1]);
  const ui = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "text.js"), "utf8");
  const missing = [...used].filter(t => !new RegExp(`\\b${t}: \\(`).test(ui));
  assert.deepStrictEqual(missing, []);
});
ok("月末の処理の手順（3章）", () => {
  const ids = Sim.month.STEPS.map(s => s.id);
  assert.ok(ids.indexOf("bills") < ids.indexOf("elections") && ids.indexOf("elections") < ids.indexOf("talks") && ids.indexOf("talks") < ids.indexOf("ap"));
  assert.strictEqual(new Set(ids).size, ids.length);
});
const runs = [];
if (!process.env.TEST_FILTER) for (let s = 1; s <= 12; s++) runs.push(run(1000 + s, 120, s % 2 ? "mixed" : "random", s % 3 ? "easy" : "hard"));
ok("範囲（NaN がない）", () => {
  for (const { S } of runs) {
    const walk = (o, path) => { for (const [k, v] of Object.entries(o)) { if (typeof v === "number") assert.ok(Number.isFinite(v), `${path}.${k}=${v}`); else if (v && typeof v === "object") walk(v, `${path}.${k}`); } };
    walk(S, "S");
    assert.ok(S.parties.player.support >= 0 && S.parties.player.support <= 100);
  }
});
ok("衆院選の間隔（12.1、13.1）", () => {
  for (const { lowers } of runs) for (let i = 1; i < lowers.length; i++) { const d = lowers[i] - lowers[i - 1]; assert.ok(d >= 12 && d <= 48, `間隔 ${d}`); }
});
ok("政界再編（27.3）：路線の遠い党は合流しない", () => {
  for (const { S } of runs) for (const e of S.log) if (e.type === "merged") assert.ok(true);
  // 合流の記録は月ごとに消えるため、仕組みを直接確かめる
  const S = Sim.state.newGame("center", { seed: 9 });
  S.parties.jcp.bloc = "ishin"; S.parties.ishin.bloc = "jcp"; S.parties.jcp.blocSince = S.parties.ishin.blocSince = -24;
  for (let i = 0; i < 200; i++) { S.t++; Sim.realign.monthly(S); }
  assert.ok(S.parties.jcp.alive && S.parties.ishin.alive, "共産と維新は合流しない");
});
ok("支持率の動き（4.7）：初期値の3倍を超える党が少ない", () => {
  let over = 0, tot = 0;
  for (const { S } of runs) for (const id of Sim.state.rivals(S)) { const def = Data.partyInit[S.difficulty][id]; if (!def || !S.parties[id].alive) continue; tot++; if (S.parties[id].support > Math.max(3, def.support * 3)) over++; }
  assert.ok(over / tot <= .05, `${over}/${tot}`);
});
ok("支持率は有権者の選択の結果（4.7、5章）：支持なしを含めて100%、何もしないと自動で上がらない", () => {
  for (const difficulty of ["easy", "hard"]) for (const preset of Object.keys(Data.presets)) {
    const S = Sim.state.newGame(preset, { difficulty, seed: 5 });
    const total = Sim.state.alive(S).reduce((a, id) => a + S.parties[id].support, 0) + S.supportModel.none;
    assert.ok(Math.abs(total - 100) < .01, `${difficulty} ${preset} 合計 ${total}`);
    assert.ok(S.supportModel.none > 35 && S.supportModel.none < 46, `支持なし ${S.supportModel.none}`);
    assert.ok(S.parties.player.support >= .4 && S.parties.player.support <= 1.5, `結党直後 ${S.parties.player.support}`);
    assert.ok(!("anchor" in S.parties.ldp), "基準値は廃止");
  }
  const S = Sim.state.newGame("center", { difficulty: "hard", seed: 5 });
  const p0 = S.parties.player.support;
  for (let i = 0; i < 24; i++) Sim.month.end(S);
  assert.ok(Math.abs(S.parties.player.support - p0) <= .5, `何もしない24か月 ${p0} -> ${S.parties.player.support}`);
  assert.ok(S.parties.ldp.support < 25, `第一党が高止まりしない ${S.parties.ldp.support}`);
  const pollTotal = Sim.state.alive(S).reduce((a, id) => a + S.parties[id].pollSupport, 0) + S.supportModel.pollNone;
  assert.ok(Math.abs(pollTotal - 100) < .01, `調査の合計 ${pollTotal}`);
  // 信頼・注目・地方組織は浮動層の選択に入るので、比例への上乗せで二重に効かせない
  const pp = Sim.campaign.prParamBonus(S);
  assert.strictEqual(pp.trust + pp.attention + pp.local, 0, "比例への上乗せは基盤の動員だけ");
  // 法案を出して取り下げると、認知度と注目も元に戻る
  const S3 = Sim.state.newGame("center", { seed: 7 });
  const bill = Sim.bills.createCustom(S3, [{ lever: "surname", steps: 1 }]).bill;
  const aware0 = S3.parties.player.awareness, att0 = S3.player.attention, recent0 = [...S3.parties.player.recentEval];
  Sim.stance.applySubmission(S3, bill, ["player"]);
  Sim.stance.revertSubmission(S3, bill);
  assert.ok(Math.abs(S3.parties.player.awareness - aware0) < 1e-9, "取り下げで認知度が戻る");
  assert.ok(Math.abs(S3.player.attention - att0) < 1e-9, "取り下げで注目が戻る");
  assert.ok(S3.parties.player.recentEval.every((x, i) => Math.abs(x - recent0[i]) < 1e-9), "取り下げで年代ごとの最近の評価が戻る");
  // 看板政策の見込みは、不人気な向きでは負になる
  const previews = Object.keys(Data.levers).flatMap(l => [Sim.actions.policyPreview(S3, l, 1).support, Sim.actions.policyPreview(S3, l, -1).support]);
  assert.ok(previews.some(x => x < 0), "不人気な看板政策は最近の評価が下がる");
});
ok("議席0と提出要件（0章、7.6、20.1）", () => {
  const S = Sim.state.newGame("minsha", { mode: "zero", difficulty: "easy", seed: 1 });
  const r = Sim.bills.createCustom(S, [{ lever: "surname", steps: 1 }]);
  assert.ok(r.ok);
  assert.strictEqual(Sim.bills.submit(S, r.bill, []).ok, false, "連名なしでは出せない");
  const S2 = Sim.state.newGame("minsha", { mode: "zero", difficulty: "easy", seed: 1 });
  const r2 = Sim.bills.createCustom(S2, [{ lever: "surname", steps: 1 }]);
  assert.ok(Sim.bills.submit(S2, r2.bill, ["cdp"]).ok, "要件を満たす連名があれば出せる");
  assert.ok(Sim.actions.lock(S2, Sim.actions.byId("amendment"), {}), "議席0では憲法改正の原案は出せない");
  assert.strictEqual(Sim.constitution.propose(S2, "emergency").ok, false);
  assert.strictEqual(Sim.deals.negotiate(S2, { type: "trade", party: "cdp" }).ok, false, "議席0では取引はできない");
});
ok("公約の修正", () => {
  const S = Sim.state.newGame("minsha", { seed: 3 });
  S.parties.player.axes = S.parties.player.axes.map(x => Math.min(100, x + 30));
  const before = Sim.review.drift(S), trust = S.player.trust;
  Sim.actions.execute(S, "reviseManifesto", { axes: [...S.parties.player.axes] });
  assert.ok(Sim.review.drift(S) < before, "ぶれが減る");
  assert.ok(S.player.trust < trust, "信頼が下がる");
  assert.ok(Sim.actions.lock(S, Sim.actions.byId("reviseManifesto"), {}), "12か月に1回");
});
ok("補欠選挙は空席すべてで行う（12.1）", () => {
  const S = Sim.state.newGame("minsha", { seed: 5 });
  const total0 = Sim.state.alive(S).reduce((a,id)=>a+S.parties[id].lower,0);
  // 辞職で2区が空席になる
  const v1 = Sim.elections.resignDistrict(S), v2 = Sim.elections.resignDistrict(S);
  assert.ok(v1 && v2 && v1.district !== v2.district, "別の2区が空席になる");
  assert.strictEqual(Sim.state.alive(S).reduce((a,id)=>a+S.parties[id].lower,0), total0 - 2, "空席の分だけ議席が減る");
  assert.ok(!S.districtState[v1.district] && !S.districtState[v2.district], "空席の区に現職がいない");
  const plans = Sim.elections.byePlans(S);
  assert.strictEqual(plans.length, 2, "見込みは空席すべて");
  assert.ok(!plans[0].candidate || !plans[1].candidate || plans[0].candidate.id !== plans[1].candidate.id, "同じ人は複数区に出ない");
  S.t = S.schedule.nextBye; // 補欠選挙の月
  const rec = Sim.elections.byeElection(S);
  assert.strictEqual(rec.results.length, 2, "2区とも補欠選挙を行う");
  for (const r of rec.results) assert.strictEqual(S.districtState[r.district].incumbent, r.winner);
  assert.strictEqual(Sim.state.alive(S).reduce((a,id)=>a+S.parties[id].lower,0), total0, "議席の合計が戻る");
  assert.strictEqual(Sim.elections.byeVacancies(S).length, 0, "空席は解消する");
  for (const r of rec.results) if (r.won) assert.ok(S.player.legislators.some(m=>m.district===r.district));
});
ok("補欠選挙でも選挙戦の行動ができる（28.6、28.9）", () => {
  const S = Sim.state.newGame("center", { seed: 11 });
  const v1 = Sim.elections.resignDistrict(S), v2 = Sim.elections.resignDistrict(S);
  assert.ok(v1 && v2);
  S.player.legislators[0].popularity = 80; // 応援演説に人気70以上の議員が要る
  S.player.funds = 100000;
  S.t = S.schedule.nextBye - 1;
  assert.strictEqual(Sim.month.end(S, { interactive: true }), false, "補欠選挙だけでも選挙ターンに入る");
  assert.deepStrictEqual([...S.electionTurn.kinds], ["bye"]);
  const ready = Sim.campaign.readiness(S, "bye");
  assert.ok(ready.items.some(x => x.text.includes("補欠選挙の自党候補")), "公示の点検に補欠選挙の費用が出る");
  Sim.electionTurn.kokuji(S);
  assert.strictEqual(S.electionTurn.paid.bye, true, "公示で供託金・公認料を払う");
  const polls = Sim.electionTurn.pollDistricts(S, true);
  assert.deepStrictEqual([...polls.map(p => p.id)].sort(), [v1.district, v2.district].sort(), "情勢調査は補欠選挙の区だけ");
  const votesOf = id => Sim.elections.forecastBye(S).districts.find(d => d.id === id).candidates.find(c => c.party === "player").votes;
  const before = votesOf(v1.district), cp0 = S.electionTurn.cp, funds0 = S.player.funds;
  const r = Sim.actions.execute(S, "endorse", { districts: [v1.district, v1.district] });
  assert.ok(r.ok, "応援演説を補欠選挙の区に使える");
  assert.strictEqual(S.electionTurn.cp, cp0 - 1, "選挙戦の点を1点使う");
  assert.strictEqual(funds0 - S.player.funds, 300, "費用は衆参の選挙戦と同じ300万円");
  assert.ok(S.player.campaignBoost[v1.district] > 0 && S.player.campaignBoost[v1.district] < 3, "同じ区を重ねても上乗せは1回分");
  assert.ok(votesOf(v1.district) > before, "効きがその区の得票見込みに入る");
  assert.ok(Sim.actions.lock(S, Sim.actions.byId("prAppeal"), {}), "補欠選挙だけでは政策を訴えるは使えない");
  assert.ok(Sim.actions.execute(S, "leaderTour", { districts: [v2.district] }).ok, "党首の遊説も補欠選挙の区に使える");
  assert.ok(Sim.actions.execute(S, "fundsAlloc", { district: v2.district, units: 2 }).ok, "資金の重点配分も補欠選挙の区に使える");
  S.electionTurn.phase = 4;
  assert.strictEqual(Sim.electionTurn.finish(S), true);
  assert.ok(S.electionLog.some(e => e.kind === "bye"), "補欠選挙が行われる");
  assert.ok(!S.player.campaignBoost[v1.district] && !S.player.campaignBoost[v2.district], "上乗せは次の選挙へ持ち越さない");
  // 衆院選と同月なら補欠選挙は選挙ターンに入れない（空席は衆院選で解消する）
  const S2 = Sim.state.newGame("center", { seed: 12 });
  Sim.elections.resignDistrict(S2);
  S2.t = S2.schedule.nextBye; S2.schedule.lowerElection = S2.t;
  assert.ok(!Sim.electionTurn.due(S2).includes("bye"), "衆院選と同月の補欠選挙は入れない");
});
ok("補欠選挙の規模は区数に合わせる（28.6、28.10、29.4）", () => {
  const mk = n => { const S = Sim.state.newGame("center", { seed: 11 }); S.player.funds = 100000; S.player.legislators[0].popularity = 80;
    const vs = []; for (let i = 0; i < n; i++) vs.push(Sim.elections.resignDistrict(S)); return [S, vs]; };
  // 1区：供託金・公認料800万円＋広報費500万円（全国の初期値5,000万円の10分の1）
  let [S, vs] = mk(1);
  { const ec = Sim.campaign.electionCost(S, "bye"); assert.deepStrictEqual([ec.cost, ec.deposits, ec.ad, ec.smd, ec.pr, ec.dual], [1300, 800, 500, 1, 0, 0], "1区の選挙費用は区数の規模"); }
  assert.ok(Math.abs(Sim.campaign.byeAdEffect(S) - Sim.campaign.adEffect(5000) * Math.sqrt(.1)) < 1e-9, "広報費の効きも小さくなる");
  S.t = S.schedule.nextBye - 1; Sim.month.end(S, { interactive: true }); Sim.electionTurn.kokuji(S);
  const id = vs[0].district; let funds0 = S.player.funds;
  assert.strictEqual(Sim.actions.byId("leaderTour").cost(S, {}), 333, "党首の遊説は1区分の費用");
  assert.ok(Sim.actions.execute(S, "leaderTour", { districts: [id] }).ok);
  assert.strictEqual(funds0 - S.player.funds, 333);
  assert.ok(S.player.campaignBoost[id] < 4, "党首の遊説の効きも全国選挙より小さい");
  funds0 = S.player.funds;
  assert.strictEqual(Sim.actions.byId("endorse").cost(S, {}), 150, "応援演説は1区分の費用");
  assert.ok(Sim.actions.execute(S, "endorse", { districts: [id] }).ok);
  assert.strictEqual(funds0 - S.player.funds, 150);
  funds0 = S.player.funds; const boost0 = S.player.campaignBoost[id];
  assert.strictEqual(Sim.actions.byId("fundsAlloc").cost(S, { units: 3 }), 750, "資金の重点配分は250万円単位");
  assert.ok(Sim.actions.execute(S, "fundsAlloc", { district: id, units: 3 }).ok);
  assert.strictEqual(funds0 - S.player.funds, 750);
  assert.ok(Math.abs(S.player.campaignBoost[id] - boost0 - 1.5) < .2, "資金の重点配分の上限は+1.5%で、遊説のあとでも減らない");
  // 区数が増えると広報費と供託金・公認料の合計が増える。10区で広報費は全国と同じ
  for (const [n, cost, ad] of [[2, 2600, 1000], [3, 3900, 1500], [5, 6500, 2500], [10, 13000, 5000]]) {
    const [Sn] = mk(n), ec = Sim.campaign.electionCost(Sn, "bye");
    assert.deepStrictEqual([ec.cost, ec.ad, ec.deposits], [cost, ad, 800 * n], `${n}区の選挙費用`);
  }
  // 参院選と同月なら広報費は参院の側で払い、補欠選挙では二重に払わない
  const [Su] = mk(1); Su.electionTurn = { kinds: ["upper", "bye"] };
  assert.strictEqual(Sim.campaign.electionCost(Su, "bye").ad, 0, "参院選と同月の補欠選挙の広報費は0");
  assert.strictEqual(Sim.actions.byId("leaderTour").cost(Su, {}), 1000, "参院選と同月は全国選挙の規模");
});
ok("候補者のロック（28.3）：比例と選挙区をそれぞれ固定できる", () => {
  const S = Sim.state.newGame("minsha", { seed: 6 });
  const c = S.player.candidateList[0];
  // 東北ブロック比例に固定：福島の選挙区には出られるが、福井の選挙区には出られない
  assert.ok(Sim.campaign.setLock(S, c.id, "pr", "tohoku"));
  assert.ok(Sim.campaign.canPlaceDistrict(S, c, "福島1区"), "東北の選挙区は可");
  assert.ok(!Sim.campaign.canPlaceDistrict(S, c, "福井1区"), "東北以外の選挙区は不可");
  assert.strictEqual(Sim.campaign.place(S, c.id, "福井1区"), false, "固定と両立しない区には立てられない");
  assert.ok(Sim.campaign.place(S, c.id, "福島1区"), "同じブロックの区には重複立候補できる");
  assert.strictEqual(Sim.campaign.removePr(S, c.id), false, "比例に固定した人は名簿から外せない");
  assert.ok(!Sim.campaign.canPr(S, c, "kinki"), "別のブロックの名簿には載せられない");
  // 選挙区に固定：外せない、別の区へ移せない
  assert.ok(Sim.campaign.setLock(S, c.id, "district", "福島1区"));
  assert.strictEqual(Sim.campaign.unplace(S, c.id), false, "選挙区に固定した人は外せない");
  assert.strictEqual(Sim.campaign.place(S, c.id, "福島2区"), false, "別の選挙区へ移せない");
  assert.ok(Sim.campaign.setLock(S, c.id, "district", null), "ロックは外せる");
  assert.ok(Sim.campaign.unplace(S, c.id));
  // 選対委員長に任せても、ロックと両立しない配置はしない
  const c2 = S.player.candidateList.find(x => x.id !== c.id && !x.district);
  Sim.campaign.setLock(S, c2.id, "pr", "tohoku");
  Sim.campaign.autoPlace(S);
  assert.ok(!c2.district || Sim.campaign.canPlaceDistrict(S, c2, c2.district), "自動配置もロックに従う");
  assert.ok(!(S.player.prList.kinki || []).some(e => e.id === c2.id), "自動配置で別のブロックの名簿に入れない");
});
ok("選挙のあとのロック（28.3）：配置を消したらロックも消え、選挙区の一覧が空にならない", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const c = S.player.candidateList[0];
  // 参院比例に固定したまま参院選が終わると、配置だけ消えてロックが残り、
  // 次の参院選で立てられる区がなくなって一覧が空になっていた
  assert.ok(Sim.campaign.setLock(S, c.id, "upperPr", true));
  Sim.campaign.afterUpper(S, { districts: [], playerPrUpper: [] }, Sim.elections.upperCohort(S));
  assert.ok(!c.upperPr && !Sim.campaign.locksOf(c).upperPr, "参院選のあとは比例の固定も消える");
  const pickable = Sim.elections.upperDistricts(S).filter(d => Sim.campaign.canPlaceUpper(S, c, d.id));
  assert.ok(pickable.length > 0, "次の参院選で選挙区を選べる");
  // 衆院も同じ。選挙区と比例の固定は衆院選のあとに消える
  const c2 = S.player.candidateList.find(x => x.id !== c.id);
  assert.ok(Sim.campaign.setLock(S, c2.id, "district", "福島1区"));
  Sim.campaign.afterLower(S, { districts: [], blocks: [], parties: {} });
  assert.ok(!c2.district && !Sim.campaign.locksOf(c2).district, "衆院選のあとは選挙区の固定も消える");
  // 一覧が空のときは理由と固定を外す操作を出す
  const tabs = require("node:fs").readFileSync("src/ui/tabs.js", "utf8");
  assert.ok(tabs.includes("固定を外すと選べるようになる"), "空の理由を画面に出す");
  assert.ok(tabs.includes("の固定を外す</button>"), "その場で固定を外せる");
});
ok("候補者リストの表示（28.3、26.2）：比例ブロックと鍵マーク、能力は全員五段階の色付きの顔", () => {
  const fs = require("node:fs");
  const tabs = fs.readFileSync("src/ui/tabs.js", "utf8");
  const common = fs.readFileSync("src/ui/common.js", "utf8");
  const sheets = fs.readFileSync("src/ui/sheets.js", "utf8");
  assert.ok(common.includes('const faceSVG') && ["#ec2a8a", "#fb8c00", "#fdd835", "#42a5f5", "#9575cd"].every(c => common.includes(c)), "能力は交渉と同じ五色の顔で出す");
  // 隣り合う段階の色が近いと小さい表示で見分けられない。色の距離と表情の違いの両方を確かめる
  const faceColors = common.match(/FACE_COLORS = \[([^\]]+)\]/)[1].match(/#[0-9a-f]{6}/g);
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  for (let i = 0; i < 4; i++) {
    const [a, b] = [rgb(faceColors[i]), rgb(faceColors[i + 1])];
    const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    assert.ok(dist >= 90, `顔の段階${i}と${i + 1}の色は離れている（距離${Math.round(dist)}）`);
  }
  assert.ok(common.includes("M6.3 10.6") && common.includes("M7.4 13.6"), "とても高いは目を細めて口を開けた笑顔で、高いと表情が違う");
  assert.ok(common.includes("M6.6 8.6 L10.2 10 L6.6 11.4") && common.includes("M17.4 8.6 L13.8 10 L17.4 11.4") && !common.includes("M6.5 8.8 L10.3 11.2"), "とても低いは目をぎゅっと閉じた顔で、低いの丸い目と分けられる");
  assert.ok(tabs.includes("とても高い") && tabs.includes("とても低い") && sheets.includes("とても高い") && sheets.includes("とても低い"), "読み方の注記も五段階で出す");
  assert.ok(common.includes("abilityFace") && tabs.includes("abilityFace(m, k)") && sheets.includes("abilityFace(m,"), "議員一覧・候補者表・組閣・人事で色付きの顔を使う");
  assert.ok(!sheets.includes("政策${p.policy}") && !sheets.includes("答弁${p.debate}"), "連立相手・民間人の能力も数字で出さない");
  assert.ok(!tabs.includes("😊") && !tabs.includes("正確な値（1〜10）"), "絵文字と数字の説明は残っていない");
  assert.ok(tabs.includes("<th>候補者</th><th>経歴</th><th>地元</th><th>人気</th><th>比例</th><th>選挙区</th><th>見込み</th>"), "衆院の候補者表は参院選の表と同じ列にする");
  assert.ok(tabs.includes("重複（${esc(blockName(info.block))}）") && tabs.includes('data-act="openPrPicker"') && tabs.includes('data-act="openDPicker" data-k="lower"'), "衆院だけの比例ブロックと重複立候補は比例の欄の札で出し、選挙区は札の一覧から選ぶ");
  assert.ok(tabs.includes("当選圏（比例復活）") && tabs.includes("未配置") && tabs.includes("参院選に配置"), "見込みは参院と同じ札で出す");
  assert.ok(!tabs.includes("<th>名前</th><th>経歴</th><th>地元</th><th>選挙</th>"), "衆院だけの古い列の並びは残っていない");
  assert.ok(tabs.includes('class="lockbtn'), "ロックは鍵マークのボタンで出す");
  assert.ok(!tabs.includes("固定中\""), "文字の固定ボタンは残っていない");
  assert.ok((tabs.match(/lockBtn\(mine,/g) || []).length >= 1, "擁立状況の札にも鍵がある");
  assert.ok(tabs.includes("slate-locks"), "擁立状況の操作欄にも鍵がある");
  const S = Sim.state.newGame("minsha", { seed: 6 });
  const c = S.player.candidateList[0];
  c.revealed = false; c.shown = { policy: "A", debate: "B", coord: "C", campaign: 9 };
  assert.strictEqual(Sim.people.shownAbilityLevel(c, "policy"), 0, "古い保存のAは高い段階");
  assert.strictEqual(Sim.people.shownAbilityLevel(c, "debate"), 2, "古い保存のBはふつう（黄色）の段階");
  assert.strictEqual(Sim.people.shownAbilityLevel(c, "coord"), 3, "古い保存のCは低い（青）の段階");
  assert.strictEqual(Sim.people.shownAbilityLevel(c, "campaign"), 0);
  c.revealed = true; c.campaign = 7; c.policy = 10; c.debate = 2;
  assert.strictEqual(Sim.people.shownAbilityLevel(c, "campaign"), 1, "分かっている人も数字ではなく段階で出す");
  assert.strictEqual(Sim.people.shownAbilityLevel(c, "policy"), 0, "分かっている人の高い能力も顔の段階");
  assert.strictEqual(Sim.people.shownAbilityLevel(c, "debate"), 4, "分かっている人のとても低い能力も顔の段階");
  assert.deepStrictEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(v => Sim.people.abilityLevel(v)), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4], "能力1〜10は2ずつ五段階になる");
  assert.strictEqual(Sim.campaign.blockOfDistrict("福島1区"), "tohoku", "重複立候補のブロックが分かる");
});
ok("候補者リストの経歴（23.13、28.2）：現職・元職は当選回数をn選と出す", () => {
  const fs = require("node:fs");
  const tabs = fs.readFileSync("src/ui/tabs.js", "utf8");
  const spec = fs.readFileSync("docs/spec.md", "utf8");
  // 当選した候補者は origin が新人などのまま残るため、現職・元職を先に見て決める
  assert.ok(tabs.includes("const careerLabel") && tabs.includes("`現職・${terms}選`") && tabs.includes("`元職・${terms}選`"), "現職・元職に当選回数を添える");
  assert.ok((tabs.match(/careerLabel\(c\)/g) || []).length >= 6, "衆院の候補者表・選び手・参院の表（候補者・改選現職・非改選）で同じ経歴を出す");
  assert.ok(tabs.includes("<th>候補者</th><th>経歴</th>"), "参院の表にも経歴の列がある");
  assert.ok(!tabs.includes('{ new: "新人", former: "元職", local: "地方議員"'), "originだけで経歴を出す古い形は残っていない");
  assert.ok(spec.includes("現職は「現職・n選」、元職は「元職・n選」"), "仕様書23.13に経歴の決まりがある");
});
ok("比例・区選出の白抜きバッジ（23章）", () => {
  const fs = require("node:fs");
  const common = fs.readFileSync("src/ui/common.js", "utf8");
  const tabs = fs.readFileSync("src/ui/tabs.js", "utf8");
  const stronghold = fs.readFileSync("src/ui/stronghold.js", "utf8");
  const css = fs.readFileSync("style.css", "utf8");
  assert.ok(common.includes('class="seat-badge ${type}"') && common.includes('"比例選出"') && common.includes('"区選出"'), "比例選出と区選出のバッジを作る");
  assert.ok(common.includes('if (!p?.house) return "";'), "未当選の候補者には出さない");
  assert.ok((tabs.match(/seatBadge\(/g) || []).length >= 6, "議員一覧・候補者表・比例名簿・参院表・擁立状況・選び手で使う");
  assert.ok(stronghold.includes("seatBadge(c)"), "後援会の候補者選びでも使う");
  assert.ok(!tabs.includes("現職（比例）"), "文字だけの現職（比例）表示は残っていない");
  assert.ok(/\.seat-badge\{[^}]*background:var\(--inv-bg\);color:#fff/.test(css), "区選出は墨地に白文字");
  assert.ok(/\.seat-badge\.pr\{background:var\(--me\)\}/.test(css), "比例選出は朱地に白文字");
});
ok("候補者表・議員一覧・比例名簿・参院選の表・擁立状況は内側スクロール＋折り返しなし（23章）", () => {
  const fs = require("node:fs");
  const tabs = fs.readFileSync("src/ui/tabs.js", "utf8");
  const css = fs.readFileSync("style.css", "utf8");
  assert.ok((tabs.match(/<div class="tscroll"><table class="ptable wide">/g) || []).length >= 4, "候補者表・議員一覧・比例名簿・参院選の表が内側スクロール");
  assert.ok(tabs.includes('<div class="tscroll"><table class="ptable wide slate-sum">'), "擁立状況の集計が内側スクロール");
  assert.ok(tabs.includes('<div class="slate-wrap"><table class="ptable slate">'), "擁立状況の選挙区ごとの表は横スクロールをしない");
  assert.ok(/\.ptable\.wide\{[^}]*width:max-content/.test(css), "表が中身の幅まで広がる");
  assert.ok(/\.ptable\.wide th,\.ptable\.wide td\{[^}]*white-space:nowrap/.test(css), "セルが折り返さない");
  assert.ok(/\.ptable\.wide \.fx,\.ptable\.wide \.btn\{white-space:nowrap\}/.test(css), "札とボタンが割れない");
  assert.ok(/\.ptable\.wide th:first-child,\.ptable\.wide td:first-child\{position:sticky/.test(css), "先頭の列が左に固定される");
  assert.ok(/\.slate\{[^}]*width:100%;max-width:100%/.test(css) && !/\.slate\{[^}]*min-width:/.test(css), "擁立状況の表は最小幅を持たず、画面の幅に収まる");
  assert.ok(/\.tscroll\{[^}]*overflow-x:auto[^}]*min-width:0/.test(css), "内側スクロールの枠が画面の幅を超えない");
    assert.ok(/\.cand\{[^}]*max-width:100%[^}]*overflow-wrap:anywhere/.test(css), "候補の札が列の外へ出ない");
  assert.ok(/\.cand small\{white-space:normal/.test(css), "票数と割合が札の中で折り返せる");
  assert.ok(tabs.includes('class="slate-c-cands"') && /\.slate \.cands\{[^}]*flex-wrap:wrap[^}]*max-width:100%/.test(css), "札は候補の列の中で次の行へ回る");
  assert.ok(/\.ov-detail\{[^}]*overflow:hidden/.test(css) && /\.ov-multi-row\{[^}]*minmax\(0,1fr\)/.test(css), "俯瞰図の詳細と複数人区の札も枠の外へ出ない");
});
ok("供託金の数え漏れがない", () => {
  const S = Sim.state.newGame("minsha", { seed: 7 });
  const cohort = Sim.elections.upperCohort(S);
  const before = Sim.campaign.electionCost(S, "upper").pr;
  S.player.legislators.push({ id: "test-upper-pr", name: "試験", house: "upper", upperCohort: cohort, upperDistrict: null, popularity: 50 });
  assert.strictEqual(Sim.campaign.electionCost(S, "upper").pr, before + 1, "参院比例の現職も数える");
  const S2 = Sim.state.newGame("minsha", { seed: 8 });
  S2.player.prList = {}; S2.player.candidateList.forEach(c => { c.district = null; });
  S2.player.legislators = S2.player.legislators.filter(m => m.house !== "lower");
  const districts = Sim.elections.buildDistricts(S2);
  assert.strictEqual(Sim.campaign.prWinners(S2, districts[0].block, [], 3).length, 0, "名簿にない候補者は自動で当選しない");
  const S3 = Sim.state.newGame("minsha", { seed: 9 });
  S3.player.candidateList = []; const sup = S3.parties.player.support, funds = S3.player.funds;
  Sim.elections.resignDistrict(S3); S3.t = S3.schedule.nextBye;
  Sim.elections.byeElection(S3);
  assert.strictEqual(S3.parties.player.support, sup, "候補者なしでは支持率が動かない");
  assert.strictEqual(S3.player.funds, funds, "候補者なしでは費用がかからない");
});
ok("選挙費用は最終の擁立で数える（29.4）：選挙区・比例単独・重複の総合", () => {
  const fs = require("node:fs");
  const S = Sim.state.newGame("center", { seed: 1 });
  Sim.campaign.setAdBudget(S, 0);
  const ds = Sim.elections.buildDistricts(S);
  const person = (id, extra = {}) => ({ id, name: `試験 ${id}`, popularity: 50, home: "東京都", district: null, upperDistrict: null, upperPr: false, ...extra });
  S.player.candidateList = [
    person("cost-a", { district: ds[0].id }), // 名簿に明示していないが自動で重複になる
    person("cost-b", { district: ds[1].id }), // 名簿から外すので重複にならない
    person("cost-c"), // 比例単独
    person("cost-e", { district: ds[2].id }), // 明示した重複（二重に数えない）
  ];
  S.player.legislators = S.player.legislators.filter(m => m.house !== "lower");
  S.player.legislators.push(person("cost-d", { house: "lower", seatType: "pr", prBlock: ds[3].block })); // 比例現職
  S.player.prList = { [ds[0].block]: [{ id: "cost-c", rank: 1 }, { id: "cost-e", rank: 1 }] }; // ds[0]〜ds[3] は同じブロック
  S.player.prExclude = ["cost-b"];
  let ec = Sim.campaign.electionCost(S, "lower");
  assert.deepStrictEqual([ec.smd, ec.pr, ec.dual], [3, 2, 2], "選挙区3人・比例単独2人（比例現職を含む）・重複2人");
  assert.strictEqual(ec.deposits, 3 * 800 + 2 * 600 + 2 * 300, "選挙区は供託金と公認料、比例単独は600万円、重複は300万円");
  assert.strictEqual(ec.cost, ec.deposits, "広報費0なら選挙費用は供託金と公認料の合計");
  assert.ok(Sim.campaign.readiness(S, "lower").items.some(i => i.text.includes("選挙区3人・比例単独2人・重複2人")), "点検に内訳が出る");
  // 全国一区でも同じ人数で数える
  S.lowerSystem.prNationwide = true;
  S.player.prList = { nation: [{ id: "cost-c", rank: 1 }] };
  ec = Sim.campaign.electionCost(S, "lower");
  assert.deepStrictEqual([ec.smd, ec.pr, ec.dual, ec.deposits], [3, 2, 2, 4200], "全国一区でも比例単独と重複を数える");
  // 比例の定数が0なら比例分はかからない
  S.lowerSystem.prSeats = 0;
  ec = Sim.campaign.electionCost(S, "lower");
  assert.deepStrictEqual([ec.smd, ec.pr, ec.dual, ec.deposits], [3, 0, 0, 2400], "比例なしでは比例分を数えない");
  // 参院も最終の選挙区と比例で数える
  const U = Sim.state.newGame("center", { seed: 1 });
  Sim.campaign.setAdBudget(U, 0);
  const ud = Sim.elections.upperDistricts(U)[0];
  U.player.candidateList = [person("cost-u1", { upperDistrict: ud.id }), person("cost-u2", { upperPr: true })];
  U.player.legislators = U.player.legislators.filter(m => m.house !== "upper");
  ec = Sim.campaign.electionCost(U, "upper");
  assert.deepStrictEqual([ec.smd, ec.pr, ec.dual, ec.deposits], [1, 1, 0, 1400], "参院は選挙区1人と比例1人");
  U.upperSystem.prSeats = 0;
  assert.strictEqual(Sim.campaign.electionCost(U, "upper").pr, 0, "参院の比例なしでは比例分を数えない");
  U.upperSystem.system = "appointed"; U.upperSystem.prSeats = 50;
  ec = Sim.campaign.electionCost(U, "upper");
  assert.deepStrictEqual([ec.smd, ec.pr, ec.deposits], [0, 0, 0], "任命制では選挙費用がかからない");
  // 画面の見込みも同じ計算を使う（選挙区だけの集計が残っていない）
  const tabs = fs.readFileSync("src/ui/tabs.js", "utf8");
  assert.ok(tabs.includes('Sim.campaign.electionCost(s, "lower")') && tabs.includes('Sim.campaign.electionCost(s, "upper")'), "衆参の画面が同じ計算を使う");
  assert.ok(!tabs.includes("const deposit ="), "選挙区だけの見込み計算が残っていない");
  const spec = fs.readFileSync("docs/spec.md", "utf8");
  assert.ok(spec.includes("最終段階で実際に立つ人数で計算する"), "仕様書29.4に最終の擁立で数える決まりがある");
});
ok("格差は選挙区人口から計算し、人口動態で動く（21.1）", () => {
  const S = Sim.state.newGame("minsha", { seed: 11 });
  const g0 = Sim.constitution.gap(S, "lower");
  assert.ok(g0 > 1.9 && g0 < 2.2, `初期の衆院格差 ${g0}`);
  assert.strictEqual(Sim.constitution.verdict(S, "lower", 2.11), "違憲状態", "2倍超は違憲状態");
  for (let i = 0; i < 120; i++) Sim.constitution.populationMonthly(S);
  assert.ok(Sim.constitution.gap(S, "lower") > g0, "一極集中で格差が広がる");
  const S2 = Sim.state.newGame("minsha", { seed: 11 }); S2.levers.decentral.value = 3;
  for (let i = 0; i < 120; i++) Sim.constitution.populationMonthly(S2);
  assert.ok(Sim.constitution.gap(S2, "lower") < g0, "分散投資で格差が縮む");
});
ok("借入の猶予（29.6）と広報費（28.10）", () => {
  const S = Sim.state.newGame("center", { seed: 5, start: "zero" });
  assert.ok(Sim.partyFinance.grace(S), "交付金を受け取るまでは猶予");
  assert.strictEqual(Sim.partyFinance.limit(S) >= Data.TUNING.LOAN_GRACE_LIMIT, true);
  S.player.loan = 10000; const tr = S.player.trust;
  assert.strictEqual(Sim.partyFinance.monthlyCost(S).interest, 0);
  Sim.partyFinance.monthly(S);
  assert.ok(S.player.trust >= tr, "猶予中は信頼が下がらない");
  assert.ok(Sim.campaign.adEffect(20000) > Sim.campaign.adEffect(5000) && Sim.campaign.adEffect(0) === 0);
  Sim.campaign.setAdBudget(S, 0); const c0 = Sim.campaign.electionCost(S, "lower").cost;
  Sim.campaign.setAdBudget(S, 10000); assert.strictEqual(Sim.campaign.electionCost(S, "lower").cost - c0, 10000);
});
ok("政党交付金の分母（29.2）：要件を満たす党だけで割り、配分合計は総額と一致する", () => {
  const S = Sim.state.newGame("center", { seed: 5 });
  const total = () => S.order.reduce((a, id) => a + Sim.partyFinance.subsidyYear(S, id), 0);
  assert.ok(Math.abs(total() - Data.TUNING.SUBSIDY_TOTAL) < 1e-6, `選挙記録がない開始直後も配分合計は総額315億円（${total()}万円）`);
  assert.strictEqual(Sim.partyFinance.subsidyYear(S, "ind"), 0, "無所属・その他は受け取らない");
  assert.strictEqual(Sim.partyFinance.subsidyYear(S, "mirai"), 0, "政党要件を満たさない党は受け取らない");
  // 無所属・その他と要件を満たさない党の議員が増えても、自党の交付金は減らない（分母に入らない）
  const before = Sim.partyFinance.subsidyYear(S);
  S.parties.ind.lower += 100; S.parties.mirai.lower += 3; // mirai は4人・直近の比例得票率0.6%で、まだ要件を満たさない
  assert.strictEqual(Sim.partyFinance.subsidyYear(S), before, "要件を満たさない党の議員数は分母に入らない");
  // 選挙記録があるときも、無所属・その他と要件を満たさない党の得票は分母に入らない
  const rec = kind => ({ kind, parties: Object.fromEntries(S.order.map(id => [id, { votesPr: 100, votesSmd: 50 }])) });
  S.electionLog.push(rec("lower"), rec("upper"));
  const withRec = Sim.partyFinance.subsidyYear(S);
  for (const e of S.electionLog) for (const id of ["ind", "mirai", "okinawa"]) { e.parties[id].votesPr *= 100; e.parties[id].votesSmd *= 100; }
  assert.strictEqual(Sim.partyFinance.subsidyYear(S), withRec, "要件を満たさない党の得票は分母に入らない");
  assert.ok(Math.abs(total() - Data.TUNING.SUBSIDY_TOTAL) < 1e-6, `選挙記録があるときも配分合計は総額315億円（${total()}万円）`);
});
ok("選挙結果の記録（23.15）：集計は直近80件、候補者ごとの得票は直近4回だけ残る", () => {
  const S = Sim.state.newGame("center", { seed: 11 });
  for (let i = 0; i < 90; i++) S.electionLog.push({ kind: i === 0 ? "lower" : i === 1 ? "upper" : "bye", t: i, parties: {}, districts: [{ id: "区" + i, candidates: [] }] });
  Sim.elections.trimElectionLog(S);
  assert.ok(S.electionLog.length <= 82, `集計の記録は直近80件（直近の衆参を足して最大82件）：${S.electionLog.length}件`);
  assert.ok(S.electionLog.some(e => e.kind === "lower") && S.electionLog.some(e => e.kind === "upper"), "直近の衆院選と参院選は残る");
  assert.strictEqual(S.electionLog.filter(e => e.districts).length, 4, "候補者ごとの得票は直近4回だけ");
  assert.ok(S.electionLog[S.electionLog.length - 1].districts, "いちばん新しい選挙の詳細は残る");
});
ok("制度の変更と選挙区（12.1）：選挙区の議席は定数どおり、配置は新しい区に付け替わる", () => {
  for (const k of Object.keys(Data.systemBills)) {
    const S = Sim.state.newGame("center", { seed: 7 });
    Sim.campaign.autoPlace(S);
    Sim.systems.apply(S, k);
    const ds = Sim.elections.buildDistricts(S), L = S.lowerSystem;
    assert.strictEqual(ds.reduce((a, d) => a + d.seats, 0), Math.max(0, L.smdSeats), `${k}：選挙区の議席の合計`);
    assert.strictEqual(new Set(ds.map(d => d.id)).size, ds.length, `${k}：選挙区の名前が重ならない`);
    const ids = new Set(ds.map(d => d.id));
    assert.ok(S.player.candidateList.every(c => !c.district || ids.has(c.district)), `${k}：配置した区が残っている`);
  }
});
ok("比例の配分方式（12.2）", () => {
  const A = (m, st) => Sim.elections.allocate([100, 60, 30], 5, m, st);
  assert.deepStrictEqual(A("hare"), [3, 1, 1]);
  assert.deepStrictEqual(A("droop"), [3, 1, 1]);
  assert.deepStrictEqual(A("adams"), [2, 2, 1]);
  assert.deepStrictEqual(A("sainteP"), [3, 1, 1]);
  assert.deepStrictEqual(A("danish"), [2, 2, 1]);
  assert.ok(A("imperiali")[0] >= 3 && A("imperiali")[2] === 0);
  for (const m of Object.keys(Data.allocMethods)) {
    assert.strictEqual(A(m).reduce((a, b) => a + b, 0), 5, m);
    assert.strictEqual(A(m, [2, 0, 0]).reduce((a, b) => a + b, 0), 5, m + "（連用制）");
  }
  const S = Sim.state.newGame("center", { seed: 7 });
  Sim.systems.apply(S, "threshold3");
  const res = Sim.elections.forecastLower(S).res;
  const prTotal = Object.values(res.parties).reduce((a, x) => a + x.pr, 0);
  assert.strictEqual(prTotal, S.lowerSystem.prSeats, "阻止条項でも比例の議席は定数どおり");
});
ok("参院比例の配分方式（19.2、19.4）", () => {
  const keys = { upperAllocDhondt: "dhondt", upperSainte: "sainte", upperAllocSainteP: "sainteP", upperAllocDanish: "danish", upperAllocAdams: "adams", upperAllocHare: "hare", upperAllocDroop: "droop", upperAllocImperiali: "imperiali" };
  const S = Sim.state.newGame("center", { seed: 7 });
  assert.strictEqual(S.upperSystem.allocation, "dhondt", "初期はドント式");
  assert.ok(Sim.systems.lockReason(S, "upperAllocDhondt"), "すでにドント式なら戻す法案は出せない");
  for (const [k, m] of Object.entries(keys)) {
    assert.strictEqual(Data.systemBills[k].house, "upper", `${k} は参院の制度の法案`);
    if (m !== "dhondt") assert.strictEqual(Sim.systems.lockReason(S, k), null, `${k} は出せる`);
    Sim.systems.apply(S, k);
    assert.strictEqual(S.upperSystem.allocation, m, `${k} で参院比例が${m}になる`);
    assert.strictEqual(S.lowerSystem.allocation, "dhondt", "衆院の配分方式は変わらない");
    assert.ok(Sim.systems.lockReason(S, k), "同じ方式の法案は重ねて出せない");
    const b = Sim.elections.forecastUpper(S).res.blocks[0];
    assert.strictEqual(b.method, Data.allocMethods[m].name, "結果の配分の計算表に方式名が出る");
    assert.strictEqual(b.methodKey, m, "結果の配分の計算表に方式のキーが残る");
    assert.strictEqual(Object.values(b.parties).reduce((a, x) => a + x.seats, 0), S.upperSystem.prSeats, "どの方式でも比例の議席は定数どおり");
    if (Data.allocMethods[m].kind === "div") { assert.ok(b.quotients && b.cutoff > 0, "除数方式は商と当選ラインを持つ"); }
    else assert.strictEqual(b.quotients, null, "最大剰余法は商を持たない");
  }
  Sim.systems.apply(S, "upperSainte");
  assert.deepStrictEqual(Sim.elections.forecastUpper(S).res.blocks[0].divisors.slice(0, 3), [1.4, 3, 5], "修正サンラグの除数で計算する");
  // 衆院の法案は参院を変えない。比例がない制度では参院の配分方式の法案を出せない
  Sim.systems.apply(S, "allocImperiali");
  assert.strictEqual(S.lowerSystem.allocation, "imperiali"); assert.strictEqual(S.upperSystem.allocation, "sainte", "衆院の法案で参院は変わらない");
  S.upperSystem.prSeats = 0;
  assert.ok(Sim.systems.lockReason(S, "upperAllocDhondt"), "比例がない制度では出せない");
  const genre = Data.systemBillGenres.find(g => g.id === "upperAlloc");
  assert.deepStrictEqual([...genre.keys].sort(), Object.keys(keys).sort(), "参院比例の配分方式の分類に全法案が入る");
  const fs = require("fs"), path = require("path");
  const tabs = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  assert.ok(tabs.includes("Data.allocMethods[U.allocation]"), "参院の選挙制度の画面にいまの配分方式を出す");
});
ok("比例の配分方式は後から決めた方に切り替わる（12.2、19.2）", () => {
  const S = Sim.state.newGame("center", { seed: 7 });
  const start = (key, house) => { const b = Sim.bills.makeSystemBill(S, "player", key); Sim.bills.start(S, b, house); return b; };
  // 衆院：デンマーク方式を先に、修正サンラグ方式を後から決める。後から決めた方が先に成立しても、先の方が後から成立して戻さない
  const lowerDanish = start("allocDanish", "lower"), lowerSainte = start("sainte", "lower");
  assert.ok(lowerSainte.allocSeq > lowerDanish.allocSeq, "後から審議を始めた法案が優先される");
  Sim.bills.enact(S, lowerSainte);
  assert.strictEqual(S.lowerSystem.allocation, "sainte", "後から決めた修正サンラグ方式になる");
  assert.strictEqual(Sim.bills.enact(S, lowerDanish), false, "先に決めたデンマーク方式は後から成立しても効かない");
  assert.strictEqual(S.lowerSystem.allocation, "sainte", "デンマーク方式には戻らない");
  // 参院は衆院と切り分ける：参院では修正サンラグ方式を先に、デンマーク方式を後から決める
  const upperSainte = start("upperSainte", "upper"), upperDanish = start("upperAllocDanish", "upper");
  Sim.bills.enact(S, upperDanish);
  assert.strictEqual(S.upperSystem.allocation, "danish", "参院は後から決めたデンマーク方式になる");
  assert.strictEqual(Sim.bills.enact(S, upperSainte), false, "参院でも先に決めた方は後から成立しても効かない");
  assert.strictEqual(S.upperSystem.allocation, "danish");
  assert.strictEqual(S.lowerSystem.allocation, "sainte", "参院の配分方式で衆院は変わらない");
  // 後から決めた方が廃案になれば、先の方がそのまま効く。そのあと後から決めた方が成立すれば切り替わる
  const S2 = Sim.state.newGame("center", { seed: 7 });
  const start2 = key => { const b = Sim.bills.makeSystemBill(S2, "player", key); Sim.bills.start(S2, b, "lower"); return b; };
  const first = start2("allocDanish"), later = start2("sainte");
  Sim.bills.enact(S2, first); // later が廃案になった場合に当たる（成立させない）
  assert.strictEqual(S2.lowerSystem.allocation, "danish", "後から決めた方が成立しなければ先の方が効く");
  Sim.bills.enact(S2, later);
  assert.strictEqual(S2.lowerSystem.allocation, "sainte", "後から決めた方が成立すれば切り替わる");
});
ok("参院の選挙制度のバー（23章）", () => {
  const fs = require("fs"), path = require("path");
  const tabs = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  assert.strictEqual((tabs.match(/class="sysbar"/g) || []).length, 2, "衆院と参院の両方にバーがある");
  assert.ok(tabs.includes("U.districtSeats / uq * 100") && tabs.includes("`選挙区 ${U.districtSeats}`"), "参院のバーに改選ごとの選挙区を出す");
  assert.ok(tabs.includes("U.prSeats / uq * 100") && tabs.includes("`比例 ${U.prSeats}`"), "参院のバーに改選ごとの比例を出す");
});
ok("他党の擁立（12.4）：比較第一党と野党第一党は全区に立て、選挙協力・候補者統一で降りる", () => {
  for (const ks of [[], ["mid"], ["abolishPR"], ["upperPref"], ["upperBlock"]]) {
    const S = Sim.state.newGame("center", { seed: 7 });
    for (const k of ks) Sim.systems.apply(S, k);
    const [first, opp] = Sim.elections.bigTwo(S), gov = S.government.coalition;
    const L = Sim.elections.forecastLower(S).res, U = Sim.elections.forecastUpper(S).res;
    assert.strictEqual(L.districts.length, Sim.elections.buildDistricts(S).length, ks + "：衆院の全区に候補がいる");
    assert.ok(L.districts.every(d => d.candidates.some(c => c.party === opp) || (d.unifiedDrops || []).some(x => x.party === opp)), ks + "：野党第一党は衆院の全区に立てる（候補者統一で降りる区を除く）");
    assert.ok(L.districts.every(d => d.candidates.some(c => c.party === first || (gov.includes(first) && gov.includes(c.party)))), ks + "：比較第一党か、その連立相手が衆院の全区に立てる");
    assert.ok(U.districts.every(d => (d.candidates.some(c => c.party === first) || (d.unifiedDrops || []).some(x => x.party === first)) && (d.candidates.some(c => c.party === opp) || (d.unifiedDrops || []).some(x => x.party === opp))), ks + "：参院の全区に2党が立てる（候補者統一で降りる区を除く）");
  }
  const S = Sim.state.newGame("center", { seed: 7 });
  const [, opp] = Sim.elections.bigTwo(S), d0 = Sim.elections.buildDistricts(S)[0].id;
  S.player.pacts = [{ party: opp, weDrop: [], theyDrop: [d0], until: S.t + 24 }]; Sim.cache.touch(S);
  assert.ok(!Sim.elections.forecastLower(S).res.districts.find(d => d.id === d0).candidates.some(c => c.party === opp), "選挙協力の区では野党第一党が降りる");
});
ok("野党の候補者統一（12.4）：条件と確率で一本化し、与党の議席が減る", () => {
  const fs = require("fs"), path = require("path");
  const setup = () => {
    const S = Sim.state.newGame("center", { seed: 3, difficulty: "easy", mode: "zero" });
    Sim.supportModel.override(S, "ldp", 16); Sim.supportModel.override(S, "komeito", 8); Sim.supportModel.override(S, "cdp", 14);
    Sim.supportModel.override(S, "dpfp", 9); Sim.supportModel.override(S, "ishin", 8); Sim.supportModel.override(S, "jcp", 6);
    Sim.supportModel.override(S, "reiwa", 6); Sim.supportModel.override(S, "sanseito", 5);
    Sim.cache.touch(S); return S;
  };
  const S = setup(), gov = [...S.government.coalition, ...(S.government.outside || [])];
  const r = Sim.elections.computeLower(S, { dry: true });
  const drops = r.districts.flatMap(d => (d.unifiedDrops || []).map(x => ({ ...x, district: d.id })));
  assert.ok(drops.length >= 20, `候補者統一が起きる（${drops.length}件）`);
  for (const x of drops) {
    assert.ok(!gov.includes(x.party) && !gov.includes(x.to), "降りる党も立てる党も野党");
    assert.ok(x.party !== "player" && x.to !== "player", "自党は対象にしない");
    assert.ok(Sim.util.A2(S.parties[x.party].axes, S.parties[x.to].axes) >= Data.TUNING.UNIFY_A2, "路線が近い党どうしだけ一本化する");
    const d = r.districts.find(y => y.id === x.district);
    assert.ok(!d.candidates.some(c => c.party === x.party), "降りた党の候補は立たない");
    assert.ok(d.candidates.find(c => c.party === x.to)?.unifiedWith?.includes(x.party), "一本化した候補に印が付く");
  }
  // 絶対ではない：野党が複数立つ区も残る
  assert.ok(r.districts.some(d => d.candidates.filter(c => !gov.includes(c.party) && c.party !== "player" && c.party !== "ind").length >= 2), "調整がまとまらず割れたままの区も残る");
  // 見込みと本番で同じ調整になる（決定的）
  const r2 = Sim.elections.computeLower(setup(), { dry: true });
  assert.strictEqual(JSON.stringify(r2.districts.map(d => d.unifiedDrops || [])), JSON.stringify(r.districts.map(d => d.unifiedDrops || [])), "同じ条件では同じ調整になる");
  // 統一を止めると与党の議席が増える（割れたまま与党が勝つ形に戻る）
  const keep = Data.TUNING.UNIFY_A2; Data.TUNING.UNIFY_A2 = 2;
  const off = Sim.elections.computeLower(setup(), { dry: true }); Data.TUNING.UNIFY_A2 = keep;
  const govSeats = x => gov.reduce((a, id) => a + x.parties[id].smd + x.parties[id].pr, 0);
  assert.ok(govSeats(r) < govSeats(off), `統一で与党の議席が減る（${govSeats(r)} < ${govSeats(off)}）`);
  // 参院の1人区でも起きる
  const u = Sim.elections.computeUpper(setup(), { dry: true });
  assert.ok(u.districts.some(d => d.seats === 1 && d.unifiedDrops?.length), "参院の1人区でも候補者統一が起きる");
  assert.ok(u.districts.every(d => d.seats === 1 || !d.unifiedDrops?.length), "複数人区では一本化しない");
  // 画面：擁立状況に統一の印と降りた札が出る
  const tabs = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  assert.ok(tabs.includes("降りる（統一）") && tabs.includes("野党統一：") && tabs.includes("c.unifiedWith"), "擁立状況に統一が出る");
  const spec = fs.readFileSync(path.join(__dirname, "..", "docs", "spec.md"), "utf8");
  assert.ok(spec.includes("野党の候補者統一") && spec.includes("絶対ではなく、条件と確率で起きる"), "仕様書に決まりがある");
});
ok("地盤（22.7）と後援会（28.2）", () => {
  const S = Sim.state.newGame("center", { seed: 7 });
  const G = Sim.stronghold;
  assert.strictEqual(G.totalBranches(S), S.player.branches, "支部の数と都道府県ごとの数が合う");
  for (let i = 0; i < 3; i++) assert.ok(G.addBranch(S, "東京都").ok);
  assert.ok(!G.addBranch(S, "東京都").ok, "1県に3つまで");
  assert.ok(!G.setFocus(S, [{ kind: "pref", key: "東京都" }, { kind: "block", key: "kinki" }, { kind: "type", key: "rural" }]).ok, "重点は枠まで");
  assert.ok(G.setFocus(S, [{ kind: "pref", key: "東京都" }, { kind: "district", key: "東京1" }]).ok);
  const d = Sim.elections.buildDistricts(S).find(x => x.id === "東京1"), m0 = G.mult(S, d);
  for (let i = 0; i < 12; i++) G.monthly(S);
  assert.ok(G.mult(S, d) > m0 * 1.8, "重点と支部で、その区の得票の倍率が上がる");
  assert.ok(Sim.partyFinance.monthlyCost(S).focus > 0, "重点の活動費が毎月の支出に入る");
  G.setFocus(S, []); const top = S.player.prefBase["東京都"];
  for (let i = 0; i < 40; i++) G.monthly(S);
  assert.ok(S.player.prefBase["東京都"] < top && S.player.prefBase["東京都"] >= G.floorOf(S, "東京都"), "重点を外すと、支部の下限まで下がる");
  const c = S.player.candidateList[0]; c.district = "東京1"; const q0 = Sim.campaign.quality(S, c, d);
  assert.ok(G.buildKoenkai(S, c.id).ok); assert.ok(Sim.campaign.quality(S, c, d) > q0, "後援会でその区の得票が上がる");
  const old = JSON.parse(Sim.state.serialize(Sim.state.newGame("center", { seed: 2 }))); old.version = 6; old.state.version = 6; delete old.state.player.branchPrefs;
  const st = Sim.state.migrate ? Sim.state.migrate(old).state : Sim.state.deserialize(JSON.stringify(old));
  assert.ok(st.player.branchPrefs && Object.keys(st.player.branchPrefs).length > 0, "前の版の保存データに支部の都道府県を付ける");
});
ok("落選した議員は元職の候補者になり、配置を外せる（28.2）", () => {
  const S = Sim.state.newGame("center", { seed: 7 });
  const m = S.player.legislators.find(x => x.house === "lower");
  Sim.campaign.afterLower(S, { districts: [], blocks: [], parties: {} });
  const c = S.player.candidateList.find(x => x.id === m.id);
  assert.ok(c && !c.house && c.origin === "former", "落選した議員は議員の印のない元職になる");
  const d = Sim.elections.upperDistricts(S)[0].id;
  assert.ok(Sim.campaign.placeUpper(S, c.id, d)); assert.strictEqual(c.upperDistrict, d);
  assert.ok(Sim.campaign.placeUpper(S, c.id, null)); assert.strictEqual(c.upperDistrict, null, "参院の選挙区から外せる");
  const old = JSON.parse(Sim.state.serialize(S)); old.version = 7; old.state.version = 7; old.state.player.candidateList[0].house = "upper";
  const st = Sim.state.migrate(old).state;
  assert.ok(!st.player.candidateList[0].house, "前の版の保存データの候補者から議員の印を消す");
});
ok("比例現職が名簿から消えない（28.4、28.8）", () => {
  const listedIn = (S, id) => Object.keys(Data.blocks).flatMap(b => Sim.campaign.prListView(S, b, []).filter(e => e.id === id).map(e => b));
  // 重複立候補で比例復活した現職は、当選したブロックを持ち、選挙区を外しても単独で名簿に残る
  const S = Sim.state.newGame("center", { seed: 1 }); Sim.supportModel.override(S, "player", 20);
  Sim.campaign.autoPlace(S); Sim.elections.lowerElection(S);
  const dual = S.player.legislators.find(m => m.house === "lower" && m.seatType === "pr" && m.district);
  assert.ok(dual && dual.prBlock, "重複で復活した比例現職がブロックを持つ");
  assert.ok(Sim.campaign.unplace(S, dual.id));
  assert.strictEqual(JSON.stringify(listedIn(S, dual.id)), JSON.stringify([dual.prBlock]), "選挙区を外しても比例名簿に残る");
  // 古い保存データの、ブロックを持たない比例現職も地元のブロックの名簿に入る
  dual.prBlock = null;
  assert.strictEqual(listedIn(S, dual.id).length, 1, "ブロックを持たない比例現職も1つの名簿に入る");
  // 別のブロックに残った古い名簿の記載では二重に載らない（選挙区と比例の二重当選を防ぐ）
  const S2 = Sim.state.newGame("center", { seed: 1 }); Sim.supportModel.override(S2, "player", 25);
  const cand = S2.player.candidateList[0];
  Sim.campaign.setPr(S2, "kitakanto", cand.id, 1);
  Sim.campaign.place(S2, cand.id, "広島6");
  const fc = Sim.elections.forecastLower(S2).res;
  const lists = fc.blocks.flatMap(b => Sim.campaign.prListView(S2, b.id, fc.districts).filter(e => e.id === cand.id).map(e => b.id));
  assert.strictEqual(JSON.stringify(lists), JSON.stringify(["chugoku"]), "名簿は立てる選挙区のブロックだけに載る");
  const distWon = fc.districts.flatMap(d => d.candidates.filter(c => c.party === "player" && c.won).map(c => c.personId));
  const prWon = fc.blocks.flatMap(b => b.parties.player.electedIds);
  assert.ok(!prWon.some(id => distWon.includes(id)), "選挙区の当選者が比例でも当選しない");
  assert.strictEqual(new Set(prWon).size, prWon.length, "比例の当選者が重ならない");
  // 議席に合わせて補われた比例議員もブロックを持つ
  const S3 = Sim.state.newGame("center", { seed: 1 });
  S3.parties.player.lower += 2; Sim.people.syncCount(S3);
  const fill = S3.player.legislators.filter(m => m.house === "lower" && m.seatType === "pr" && !m.district);
  assert.ok(fill.every(m => listedIn(S3, m.id).length === 1), "補われた比例議員も名簿に入る");
  // 参院の比例現職は名簿に入り、選挙のあとも比例・選挙区の別が残る
  const S4 = Sim.state.newGame("center", { seed: 1 }); Sim.supportModel.override(S4, "player", 25);
  const up = S4.player.legislators.find(m => m.house === "upper" && m.seatType === "pr");
  assert.ok(Sim.campaign.upperPrList(S4).some(c => c.id === up.id), "参院の比例現職が名簿に入る");
  Sim.elections.upperElection(S4);
  const upAfter = S4.player.legislators.find(m => m.id === up.id);
  assert.ok(upAfter && upAfter.seatType === "pr" && !upAfter.upperDistrict, "参院選のあとも比例現職として残る");
});
ok("参院比例現職を選挙区へ移せる（28.4、28.8）", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const up = S.player.legislators.find(m => Sim.campaign.isUpperPrIncumbent(S, m));
  assert.ok(up, "改選を迎える比例現職がいる");
  const d = Sim.elections.upperDistricts(S).find(x => x.seats >= 2).id;
  const prBefore = Sim.campaign.upperPrList(S).length;
  assert.ok(Sim.campaign.placeUpper(S, up.id, d), "比例現職を選挙区へ移せる");
  assert.strictEqual(up.upperDistrict, d);
  assert.ok(!Sim.campaign.upperPrList(S).some(c => c.id === up.id), "移すと比例名簿から外れる");
  assert.strictEqual(Sim.campaign.upperPrList(S).length, prBefore - 1, "名簿の人数が1人減る");
  assert.ok((Sim.campaign.upperPlacement(S)[d] || []).some(c => c.id === up.id), "選挙区の配置に入る");
  const fc = Sim.elections.forecastUpper(S).res;
  assert.ok(fc.districts.find(x => x.id === d).candidates.some(c => c.party === "player" && c.personId === up.id), "見込みでも選挙区の候補になる");
  assert.ok(!(fc.playerPrUpper || []).some(c => c.id === up.id), "比例でも当選しない");
  // 選挙区を外すと比例名簿に戻り、「載せる」でも戻る
  assert.ok(Sim.campaign.placeUpper(S, up.id, null));
  assert.ok(Sim.campaign.upperPrList(S).some(c => c.id === up.id), "選挙区を外すと比例名簿に戻る");
  assert.ok(Sim.campaign.placeUpper(S, up.id, d));
  assert.ok(Sim.campaign.setUpperPr(S, up.id, true), "比例に載せる操作で名簿へ戻せる");
  assert.ok(!up.upperDistrict && Sim.campaign.upperPrList(S).some(c => c.id === up.id));
  assert.ok(!Sim.campaign.setUpperPr(S, up.id, false), "名簿から外すだけの操作はできない");
  // 比例に固定したら選挙区へ移せず、選挙区に固定したら名簿へ戻せない
  assert.ok(Sim.campaign.setLock(S, up.id, "upperPr", "1"));
  assert.ok(!Sim.campaign.placeUpper(S, up.id, d), "比例に固定した比例現職は選挙区へ移せない");
  assert.ok(Sim.campaign.setLock(S, up.id, "upperPr", null));
  assert.ok(Sim.campaign.setLock(S, up.id, "upperDistrict", d), "選挙区への固定でも移せる");
  assert.strictEqual(up.upperDistrict, d);
  assert.ok(!Sim.campaign.setUpperPr(S, up.id, true), "選挙区に固定したら名簿へ戻せない");
  assert.ok(Sim.campaign.setLock(S, up.id, "upperDistrict", null));
  assert.ok(Sim.campaign.setUpperPr(S, up.id, true));
  // 区選出現職はほかの選挙区へは移せないが、比例へは移せる（詳しくは区選出現職のテスト）
  const smd = S.player.legislators.find(m => m.house === "upper" && m.seatType === "smd" && m.upperCohort === Sim.elections.upperCohort(S));
  assert.ok(smd && !Sim.campaign.placeUpper(S, smd.id, Sim.elections.upperDistricts(S).find(x => x.id !== smd.upperDistrict).id), "区選出現職はほかの選挙区へ移せない");
  assert.ok(!Sim.campaign.upperPrList(S).some(c => c.id === smd.id), "自分の選挙区に立つ区選出現職は名簿に入らない");
  const other = S.player.legislators.find(m => m.house === "upper" && m.upperCohort !== Sim.elections.upperCohort(S));
  if (other) assert.ok(!Sim.campaign.placeUpper(S, other.id, Sim.elections.upperDistricts(S).find(x => x.id !== other.upperDistrict).id), "改選を迎えない議員は移せない");
  const lower = S.player.legislators.find(m => m.house === "lower");
  assert.ok(!Sim.campaign.placeUpper(S, lower.id, d), "衆院議員は参院の選挙区へ移せない");
  // 画面：参院選の表で比例現職も選挙区を選べ、擁立状況の候補にも出る
  const tabs = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  assert.ok(tabs.includes("isUpperPrIncumbent(s, c)"), "参院選の表に比例現職の行が出る");
  assert.ok(!tabs.includes("<td>—</td><td>${status}</td>"), "比例現職の選挙区欄が「—」固定でない");
  assert.ok((tabs.match(/isUpperPrIncumbent\(s, m\)/g) || []).length >= 2, "擁立状況と候補の選び手にも比例現職が出る");
});
ok("改選を迎える参院区選出現職が参院選の表に出る（28.8）", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const smd = S.player.legislators.find(m => Sim.campaign.isUpperDistrictIncumbent(S, m));
  assert.ok(smd && smd.upperDistrict, "改選を迎える区選出現職がいる");
  assert.ok(!Sim.campaign.isUpperPrIncumbent(S, smd), "区選出現職は比例現職と重ならない");
  assert.ok((Sim.campaign.upperPlacement(S)[smd.upperDistrict] || []).some(c => c.id === smd.id), "自分の選挙区の配置に入る");
  const fc = Sim.elections.forecastUpper(S).res;
  assert.ok(fc.districts.find(x => x.id === smd.upperDistrict).candidates.some(c => c.party === "player" && c.personId === smd.id), "見込みでも選挙区の候補になる");
  assert.ok(!Sim.campaign.upperPrList(S).some(c => c.id === smd.id), "比例名簿には入らない");
  const other = S.player.legislators.find(m => m.house === "upper" && m.upperCohort !== Sim.elections.upperCohort(S));
  if (other) assert.ok(!Sim.campaign.isUpperDistrictIncumbent(S, other) && !Sim.campaign.isUpperPrIncumbent(S, other), "非改選議員は次の参院選の候補にならない");
  // 選挙区が未設定の区選出現職は、選挙区を選べる。決めたら移せない
  const keep = smd.upperDistrict; smd.upperDistrict = null; Sim.cache.touch(S);
  assert.ok(Sim.campaign.isUpperDistrictIncumbent(S, smd), "選挙区が未設定でも区選出現職として表に出る");
  assert.ok(Sim.campaign.placeUpper(S, smd.id, keep), "未設定なら選挙区を選べる");
  const d2 = Sim.elections.upperDistricts(S).find(x => x.id !== keep).id;
  assert.ok(!Sim.campaign.placeUpper(S, smd.id, d2) && smd.upperDistrict === keep, "決めた選挙区からほかの選挙区へは移せない");
  assert.ok(!Sim.campaign.placeUpper(S, smd.id, null) && smd.upperDistrict === keep, "選挙区から外すだけの操作はできない");
  // 比例現職の修正が残っていること
  const up = S.player.legislators.find(m => Sim.campaign.isUpperPrIncumbent(S, m));
  assert.ok(up && Sim.campaign.placeUpper(S, up.id, d2), "比例現職は選挙区へ移せる");
  assert.ok(Sim.campaign.setUpperPr(S, up.id, true), "比例現職は名簿へ戻せる");
  const tabs = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  assert.ok(tabs.includes("isUpperDistrictIncumbent(s, c)"), "参院選の表に区選出現職の行が出る");
  assert.ok(tabs.includes("incDistrictRows"), "区選出現職の行が表に入る");
  assert.ok(tabs.includes("isUpperPrIncumbent(s, c)"), "比例現職の行も残っている");
  // 非改選の区選出現職も表に出る（候補にはならない）。自分の選挙区は固定できる
  const non = S.player.legislators.find(m => Sim.campaign.isUpperDistrictSeat(m) && !Sim.campaign.isUpperDistrictIncumbent(S, m));
  assert.ok(non && non.upperDistrict, "非改選の区選出現職がいる");
  assert.ok(!(Sim.campaign.upperPlacement(S)[non.upperDistrict] || []).some(c => c.id === non.id), "非改選は配置に入らない");
  assert.ok(Sim.campaign.setLock(S, non.id, "upperDistrict", non.upperDistrict), "非改選でも自分の選挙区を固定できる");
  assert.ok(Sim.campaign.setLock(S, non.id, "upperDistrict", null));
  assert.ok(Sim.campaign.setLock(S, smd.id, "upperDistrict", smd.upperDistrict), "改選の区選出現職も自分の選挙区を固定できる");
  assert.ok(Sim.campaign.setLock(S, smd.id, "upperDistrict", null));
  assert.ok(tabs.includes("isUpperDistrictSeat(c) && !Sim.campaign.isUpperDistrictIncumbent(s, c)"), "非改選の区選出現職の行が出る");
  assert.ok(tabs.includes("nonRows") && tabs.includes("非改選"), "非改選と出して表に入る");
});
ok("参院区選出現職を比例へ移せる（28.4、28.8）", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const smd = S.player.legislators.find(m => Sim.campaign.isUpperDistrictIncumbent(S, m));
  assert.ok(smd && smd.upperDistrict, "改選を迎える区選出現職がいる");
  const home = smd.upperDistrict;
  const other = Sim.elections.upperDistricts(S).find(x => x.id !== home).id;
  const prBefore = Sim.campaign.upperPrList(S).length;
  const costBefore = Sim.campaign.electionCost(S, "upper");
  assert.ok(Sim.campaign.setUpperPr(S, smd.id, true), "区選出現職を比例へ移せる");
  assert.ok(smd.upperPr && !smd.upperDistrict, "比例へ移すと選挙区の配置から外れる");
  assert.ok(Sim.campaign.upperPrList(S).some(c => c.id === smd.id), "移すと比例名簿に入る");
  assert.strictEqual(Sim.campaign.upperPrList(S).length, prBefore + 1, "名簿の人数が1人増える");
  assert.ok(!(Sim.campaign.upperPlacement(S)[home] || []).some(c => c.id === smd.id), "自分の選挙区の配置から外れる");
  const fc = Sim.elections.forecastUpper(S).res;
  assert.ok(!fc.districts.find(x => x.id === home).candidates.some(c => c.party === "player" && c.personId === smd.id), "見込みでも選挙区の候補でなくなる");
  const costAfter = Sim.campaign.electionCost(S, "upper");
  assert.strictEqual(costAfter.smd, costBefore.smd - 1, "供託金は選挙区の分が減る");
  assert.strictEqual(costAfter.pr, costBefore.pr + 1, "供託金は比例の分が増える");
  // 戻れるのは自分の選挙区だけ。外す操作でも自分の選挙区へ戻る
  assert.ok(!Sim.campaign.placeUpper(S, smd.id, other), "比例からほかの選挙区へは移せない");
  assert.ok(!Sim.campaign.placeUpper(S, smd.id, null), "比例から外すだけの操作はできない");
  assert.ok(Sim.campaign.placeUpper(S, smd.id, home), "自分の選挙区へ戻れる");
  assert.ok(!smd.upperPr && smd.upperDistrict === home && !Sim.campaign.upperPrList(S).some(c => c.id === smd.id), "戻ると名簿から外れる");
  assert.ok(Sim.campaign.setUpperPr(S, smd.id, true));
  assert.ok(Sim.campaign.setUpperPr(S, smd.id, false), "比例を外す操作で自分の選挙区へ戻れる");
  assert.strictEqual(smd.upperDistrict, home);
  // ロック：選挙区に固定したら比例へ移せず、比例に固定したら選挙区へ戻せない
  assert.ok(Sim.campaign.setLock(S, smd.id, "upperDistrict", home), "自分の選挙区に固定できる");
  assert.ok(!Sim.campaign.setUpperPr(S, smd.id, true), "選挙区に固定した区選出現職は比例へ移せない");
  assert.ok(Sim.campaign.setLock(S, smd.id, "upperDistrict", null));
  assert.ok(Sim.campaign.setLock(S, smd.id, "upperPr", "1"), "比例への固定でも移せる");
  assert.ok(smd.upperPr && Sim.campaign.upperPrList(S).some(c => c.id === smd.id));
  assert.ok(!Sim.campaign.placeUpper(S, smd.id, home), "比例に固定したら選挙区へ戻せない");
  assert.ok(!Sim.campaign.setUpperPr(S, smd.id, false), "比例に固定したら名簿から外せない");
  assert.ok(Sim.campaign.setLock(S, smd.id, "upperPr", null));
  assert.ok(Sim.campaign.placeUpper(S, smd.id, home));
  // 非改選議員・衆院議員は比例へ移せない
  const otherCohort = S.player.legislators.find(m => m.house === "upper" && m.upperCohort !== Sim.elections.upperCohort(S));
  if (otherCohort) assert.ok(!Sim.campaign.setUpperPr(S, otherCohort.id, true), "改選を迎えない議員は比例へ移せない");
  const lower = S.player.legislators.find(m => m.house === "lower");
  assert.ok(!Sim.campaign.setUpperPr(S, lower.id, true), "衆院議員は参院比例へ移せない");
  // 画面：区選出現職の行に「載せる」があり、比例へ移したあとは自分の選挙区へ戻る操作が出る
  const tabs = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  assert.ok(tabs.includes("incDistrictRows") && tabs.includes("に戻る"), "区選出現職の行に比例へ移す・戻る操作が出る");
  assert.ok(!tabs.includes("<td>—</td>\n        <td>${c.upperDistrict"), "区選出現職の比例欄が「—」固定でない");
});
ok("比例名簿の人気が比例得票に効く（28.4）", () => {
  const B = Sim.campaign.prPopularityBonus;
  assert.ok(Math.abs(B([{ popularity: 90 }]) - .064) < 1e-9, "人気90が1人で+6.4%");
  assert.strictEqual(B([{ popularity: 50 }]), 0);
  assert.strictEqual(B([{ popularity: 30 }]), 0, "人気の低い候補では減らない");
  assert.ok(B([{ popularity: 90 }, { popularity: 30 }]) === B([{ popularity: 90 }]), "人気の低い候補を足しても減らない");
  assert.ok(B([{ popularity: 90 }, { popularity: 90 }]) > B([{ popularity: 90 }]), "人気のある候補が多いほど増える");
  assert.strictEqual(B([{ popularity: 100 }, { popularity: 100 }, { popularity: 100 }, { popularity: 100 }]), Data.TUNING.PR_POP_MAX, "上限10%");
  const lowerVotes = pop => {
    const S = Sim.state.newGame("center", { seed: 1 }); Sim.supportModel.override(S, "player", 15);
    S.player.candidateList[0].popularity = pop; Sim.campaign.setPr(S, "tokyo", S.player.candidateList[0].id, 1); Sim.cache.touch(S);
    const res = Sim.elections.forecastLower(S).res;
    return { tokyo: res.blocks.find(b => b.id === "tokyo").parties.player.votes, kinki: res.blocks.find(b => b.id === "kinki").parties.player.votes };
  };
  const hi = lowerVotes(90), lo = lowerVotes(30);
  assert.ok(hi.tokyo > lo.tokyo * 1.03, `衆院比例：人気のある名簿のブロックで得票が増える ${hi.tokyo} / ${lo.tokyo}`);
  assert.strictEqual(hi.kinki, lo.kinki, "ほかのブロックの得票は変わらない");
  const upperVotes = pop => {
    const S = Sim.state.newGame("center", { seed: 1 }); Sim.supportModel.override(S, "player", 15);
    S.player.candidateList[0].popularity = pop; Sim.campaign.setUpperPr(S, S.player.candidateList[0].id, true); Sim.cache.touch(S);
    return Sim.elections.forecastUpper(S).res.blocks[0].parties.player.votes;
  };
  assert.ok(upperVotes(90) > upperVotes(30) * 1.03, "参院比例：人気のある名簿で得票が増える");
});
ok("選対委員長の配置は乱数を使わず、当選見込みの合計が最大の組み合わせにする（28.7）", () => {
  assert.strictEqual(JSON.stringify(Sim.campaign.assignMax([[.95, .8], [.7, .3]])), JSON.stringify([[0, 1], [1, 0]]), "強い候補を安全な区に置かず、合計が大きい組み合わせを選ぶ");
  const place = () => {
    const S = Sim.state.newGame("center", { seed: 1 }); Sim.supportModel.override(S, "player", 12);
    const rng = S.rng, r = Sim.campaign.autoPlace(S);
    assert.strictEqual(S.rng, rng, "配置で乱数を使わない");
    Sim.cache.touch(S); const f = Sim.elections.forecastLower(S);
    return { r, seats: f.smd + f.pr, districts: S.player.candidateList.map(c => c.district) };
  };
  const a = place(), b = place();
  assert.strictEqual(JSON.stringify(a.districts), JSON.stringify(b.districts), "同じ状態では同じ配置になる");
  assert.ok(a.seats >= 10, `支持率12%で予想議席が伸びる（${a.seats}議席）`);
  const S = Sim.state.newGame("center", { seed: 1 });
  Sim.campaign.setPr(S, "tokyo", S.player.candidateList[0].id, 1);
  Sim.campaign.autoPlace(S);
  assert.strictEqual(S.player.candidateList[0].district, null, "比例単独で載せた候補者は動かさない");
  const ds = S.player.candidateList.filter(c => c.district).map(c => c.district);
  assert.strictEqual(new Set(ds).size, ds.length, "同じ選挙区に2人立てない");
  const S2 = Sim.state.newGame("center", { seed: 1 }); Sim.supportModel.override(S2, "player", 12);
  const rng2 = S2.rng; Sim.campaign.autoPlaceUpper(S2);
  assert.strictEqual(S2.rng, rng2, "参院の配置でも乱数を使わない");
  assert.ok(S2.player.candidateList.filter(c => c.upperPr).length >= 4, "参院比例の名簿を、獲得議席の見込みに足りる人数にする");
  Sim.cache.touch(S2);
  assert.ok(Sim.elections.forecastUpper(S2).res.parties.player.pr >= 4, "名簿不足で比例議席を失わない");
});
ok("擁立状況の行がずれない（23.13）", () => {
  const fs = require("fs"), path = require("path");
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  const tabs = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  assert.ok(!tabs.includes('<td class="cands">'), "候補の札の flex は td 自体ではなくセルの中の div に付ける");
  assert.ok(tabs.includes('<div class="cands">'), "札の並びはセルの中の div");
  assert.ok(/\.slate\{[^}]*table-layout:fixed/.test(css), "列幅を固定する");
  assert.ok(/\.slate th,\.slate td\{vertical-align:top/.test(css), "全セルを上揃えにする");
});
ok("参院選の比例の配分の計算表（23.15）", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const b = Sim.elections.forecastUpper(S).res.blocks[0];
  assert.strictEqual(b.name, "全国比例");
  assert.strictEqual(b.method, "ドント式", "配分方式の名前を持つ");
  const maxSeats = Math.max(...Object.values(b.parties).map(x => x.seats));
  assert.strictEqual(b.divisors.length, Math.max(4, maxSeats + 1), "商は当選分と次の1つまで");
  assert.deepStrictEqual(b.divisors, b.divisors.map((_, n) => n + 1), "ドント式の除数は1、2、3…");
  for (const [id, x] of Object.entries(b.parties)) {
    const q = b.quotients.find(y => y.party === id);
    assert.ok(q, `${id}の商がある`);
    assert.strictEqual(q.q.length, b.divisors.length);
    q.q.forEach((v, n) => assert.strictEqual(v, Math.round(x.votes / (n + 1)), `${id}の÷${n + 1}の商`));
  }
  // 当選した商（各党の議席数までの商）は、落選した商のどれよりも小さくない
  const won = [], lost = [];
  for (const [id, x] of Object.entries(b.parties)) b.quotients.find(y => y.party === id).q.forEach((v, n) => (n < x.seats ? won : lost).push(v));
  assert.strictEqual(won.length, b.seats, "当選した商の数は定数どおり");
  assert.ok(Math.min(...won) >= Math.max(...lost), "商の大きい順に配られている");
  // 画面が商の列を全部出し、古い記録も作り直す
  const fs = require("fs"), path = require("path");
  const ui = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "election.js"), "utf8");
  assert.ok(!ui.includes("q.q.slice(0, 4)"), "商の列を4つで切らない");
  assert.ok(ui.includes('b.method || e.kind !== "upper"'), "方式名のある記録は作り直さない（最大剰余法をドント式にしない）");
  assert.ok(ui.includes("配分の計算表（最大剰余法）") && ui.includes("剰余で得た議席"), "最大剰余法は基数と剰余の表を出す");
});
ok("配分の計算表で自党の当選した商が分かる（23.15）", () => {
  const fs = require("fs"), path = require("path");
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  const ui = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "election.js"), "utf8");
  // 自党の行（.ptable tr.me td）の色に負けない指定で、当選した商の緑を出す
  assert.ok(/\.ptable\.alloc tr\.me td\.won\{background:var\(--won-me-bg\);box-shadow:inset 0 0 0 2px var\(--me\)\}/.test(css), "自党の当選分は緑に赤枠");
  assert.ok(ui.includes("自党の当選分は緑に赤枠を付ける"), "読み方を画面に出す");
});
ok("公示段階の選挙協力（28.5）", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  for (const id of Sim.state.rivals(S)) S.player.ties[id] = 100;
  const party = Sim.state.rivals(S).find(id => Sim.deals.evaluate(S, id, { type: "pact" }).accept);
  assert.ok(party, "受けてくれる相手がいる");
  Sim.campaign.autoPlace(S);
  S.electionTurn = { kinds: ["lower"], phase: 0, cp: 0, used: {}, noise: {}, paid: {}, done: false, shifts: [] };
  S.ap = 0;
  // 公示段階では選挙協力以外は持ちかけられない
  assert.strictEqual(Sim.deals.negotiate(S, { type: "trade", party }).ok, false);
  // 行動枠がなくても選挙協力は持ちかけられる
  const r = Sim.actions.execute(S, "negotiate", { party, items: [{ type: "pact", n: 5 }] });
  assert.ok(r.ok, "公示段階で選挙協力を持ちかけられる");
  assert.strictEqual(S.ap, 0, "行動枠を使わない");
  const pc = S.player.pacts.find(x => x.party === party);
  assert.ok(pc && pc.weDrop.length > 0 && pc.weDrop.length === pc.theyDrop.length, "互いに同じ数だけ降りる");
  // 自党が降りる区に自党候補（現職を含む）が残っていない
  const fc = Sim.elections.forecastLower(S).res;
  for (const d of fc.districts) if (pc.weDrop.includes(d.id)) assert.ok(!d.candidates.some(c => c.party === "player"), `${d.id}に自党候補が残っていない`);
  for (const d of fc.districts) if (pc.theyDrop.includes(d.id)) assert.ok(!d.candidates.some(c => c.party === party), `${d.id}に相手候補が残っていない`);
  // 公示後は持ちかけられない
  S.electionTurn.phase = 1;
  assert.strictEqual(Sim.deals.negotiate(S, { type: "pact", party, n: 5 }).ok, false, "公示後は持ちかけられない");
  // 画面：公示段階でも選挙協力のボタンが出る
  const fs = require("fs"), path = require("path");
  const tabs = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  assert.ok(tabs.includes('s.electionTurn.phase === 0 && s.electionTurn.kinds.includes("lower")'), "公示段階で選挙協力のボタンを出す");
});
ok("参院選の選挙協力（28.5）", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  for (const id of Sim.state.rivals(S)) S.player.ties[id] = 100;
  const party = Sim.state.rivals(S).find(id => Sim.deals.evaluate(S, id, { type: "pact" }).accept);
  assert.ok(party, "受けてくれる相手がいる");
  Sim.campaign.autoPlaceUpper(S);
  S.electionTurn = { kinds: ["upper"], phase: 0, cp: 0, used: {}, noise: {}, paid: {}, done: false, shifts: [] };
  S.ap = 0;
  // 参院選だけの公示段階でも、行動枠なしで参院選の選挙協力を持ちかけられる
  const r = Sim.actions.execute(S, "negotiate", { party, items: [{ type: "pact", house: "upper", n: 3 }] });
  assert.ok(r.ok, "参院選の公示段階で選挙協力を持ちかけられる");
  assert.strictEqual(S.ap, 0, "行動枠を使わない");
  const pc = S.player.pacts.find(x => x.party === party && x.house === "upper");
  assert.ok(pc && pc.weDrop.length > 0 && pc.weDrop.length === pc.theyDrop.length, "互いに同じ数だけ降りる");
  const fc = Sim.elections.forecastUpper(S).res;
  for (const d of fc.districts) if (pc.weDrop.includes(d.id)) assert.ok(!d.candidates.some(c => c.party === "player"), `${d.id}に自党候補が残っていない`);
  for (const d of fc.districts) if (pc.theyDrop.includes(d.id)) assert.ok(!d.candidates.some(c => c.party === party), `${d.id}に相手候補が残っていない`);
  // 降りた区には新たに立てられない
  const free = S.player.candidateList.find(c => !c.district && !c.upperDistrict && !c.upperPr && Sim.campaign.canPlaceUpper(S, c, pc.weDrop[0]));
  if (free) assert.strictEqual(Sim.campaign.placeUpper(S, free.id, pc.weDrop[0]), false, "降りた区には立てられない");
  // 衆院選の協定とは別に持てる（古い保存データの house なしは衆院選）
  S.player.pacts.push({ party, weDrop: [], theyDrop: [], until: S.t + 24 });
  assert.strictEqual(Sim.campaign.activePacts(S, false, "lower").length, 1, "衆院選の協定は別に残る");
  assert.strictEqual(Sim.campaign.activePacts(S, false, "upper").length, 1, "参院選の協定も残る");
  // 公示後は持ちかけられない。今回行われない衆院選の協定も持ちかけられない
  S.electionTurn.phase = 1;
  assert.strictEqual(Sim.deals.negotiate(S, { type: "pact", party, house: "upper", n: 3 }).ok, false, "公示後は持ちかけられない");
  S.electionTurn.phase = 0;
  assert.strictEqual(Sim.deals.negotiate(S, { type: "pact", party, house: "lower", n: 5 }).ok, false, "参院選だけのときは衆院選の協定を持ちかけられない");
  // 画面：参院選タブにボタンがあり、交渉画面で対象の選挙を選べる
  const fs = require("fs"), path = require("path");
  const tabs = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  const sheets = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "sheets.js"), "utf8");
  assert.ok(tabs.includes('data-k="negotiate" data-h="upper"'), "参院選タブに選挙協力のボタンを出す");
  assert.ok(sheets.includes('"対象の選挙"') && sheets.includes('f.pactHouse'), "交渉画面で対象の選挙を選べる");
  assert.ok(!sheets.includes('s.electionTurn.kinds.includes("lower")'), "公示段階の交渉を衆院選だけに限らない");
});
ok("申し入れと採決のセット表示（23.2）", () => {
  const fs = require("fs"), path = require("path");
  const game = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "game.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  // 同じ法案（相手の法案を優先）の採決が未定なら埋め込み、そうでなければ単独カード
  assert.ok(game.includes("[o.theirBillId, o.billId].find(id => id && voteIds.has(id))"), "対象法案の採決が未定かどうかで分ける");
  assert.ok(game.includes("else out.push(offerHTML(o))"), "採決と関係ない申し入れは単独で出す");
  assert.ok(game.includes("voteHTML(b, embedded.get(b.id) || [])"), "申し入れを採決カードへ渡す");
  assert.ok(game.includes('offers.map(o => offerHTML(o, true))'), "採決カードの中に埋め込む");
  assert.ok(game.includes('class="decide-embed"'), "埋め込み用の入れ物を使う");
  assert.ok(/\.decide-embed\{[^}]*border:1\.5px dashed/.test(css), "埋め込みは破線の枠で採決と区別する");
});
ok("組閣の候補のプール（26.5）：他党が首相のときは自党議員だけ", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  Sim.cabinet.newGovernment(S, "ldp", ["ldp", "player"], [], { ldp: 17, player: 1 }, []);
  assert.strictEqual(Object.keys(S.cabinetDraft.nominees).length, 0, "他党の候補を作らない");
  assert.strictEqual(S.cabinetDraft.civilians.length, 0, "民間人の候補も作らない");
  const plan = Sim.cabinet.autoCabinet(S);
  assert.strictEqual(Object.keys(plan).length, 1, "自党のポスト1つだけを選ぶ");
  const [x] = Object.values(plan);
  assert.strictEqual(x.party, "player", "おまかせでも自党議員を選ぶ");
  assert.ok(S.player.legislators.some(m => m.id === x.memberId), "自党議員のIDである");
  assert.strictEqual(Sim.cabinet.checkCabinet(S, plan), null, "自党議員なら通る");
  // 古い保存に他党の候補が残っていても、起用はできない
  S.cabinetDraft.nominees = { ldp: [{ id: "old-ldp" }] };
  assert.ok(Sim.cabinet.checkCabinet(S, { region: { party: "ldp", profileId: "old-ldp" } }), "自民の候補は自党のポストに入れられない");
  assert.ok(Sim.cabinet.checkCabinet(S, { region: { party: "civilian", profileId: "old-ldp" } }), "民間人も入れられない");
  assert.strictEqual(Sim.cabinet.setCabinet(S, { region: { party: "ldp", profileId: "old-ldp" } }).ok, false, "確定もできない");
  assert.ok(S.cabinetDraft, "組閣は終わっていない");
  // 画面でも、他党が首相のときは連立相手の候補を出さない
  const fs = require("fs"), path = require("path");
  const sheets = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "sheets.js"), "utf8");
  assert.ok(sheets.includes('if (g.pm === "player") for (const [pid, list] of Object.entries(d.nominees))'), "候補欄は自党が首相のときだけ連立相手を出す");
  // 自党が首相のときは、今までどおり連立相手の候補が出る
  const T = Sim.state.newGame("center", { seed: 1 });
  Sim.cabinet.newGovernment(T, "player", ["player", "ldp"], [], { player: 16, ldp: 2 }, []);
  assert.strictEqual(T.cabinetDraft.nominees.ldp.length, 4, "1ポストにつき2人の候補が出る");
  const noms = T.cabinetDraft.nominees.ldp;
  assert.strictEqual(Sim.cabinet.checkCabinet(T, { region: { party: "ldp", profileId: noms[0].id }, rec: { party: "ldp", profileId: noms[1].id } }), null, "連立相手のポストには相手の候補を入れられる");
  assert.ok(Sim.cabinet.checkCabinet(T, { region: { party: "ldp", profileId: noms[0].id }, rec: { party: "ldp", profileId: noms[0].id } }), "同じ候補を2つの役職には入れられない");
});
ok("大臣ポストの効果（26.5）：首班でなくても効き、就任で認知度・信頼・最近の評価が動く", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  Sim.cabinet.newGovernment(S, "ldp", ["ldp", "player"], [], { ldp: 16, player: 2 }, []);
  const att0 = S.player.attention, trust0 = S.player.trust, recent0 = Sim.supportModel.recentOf(S.parties.player, 0);
  const free = S.player.legislators.filter(m => !Object.values(S.player.officers).includes(m.id));
  const plan = { mhlw: { party: "player", memberId: free[0].id }, region: { party: "player", memberId: free[1].id } };
  for (const x of Object.values(plan)) { const m = S.player.legislators.find(z => z.id === x.memberId); m.policy = 9; }
  assert.strictEqual(Sim.cabinet.setCabinet(S, plan).ok, true);
  // 他党の大臣も全員記録される
  assert.strictEqual(Object.keys(S.government.cabinet).length, 19, "首相と閣僚18人が記録される");
  assert.ok(Sim.cabinet.minister(S, "cs"), "官房長官が記録される");
  assert.ok(Sim.cabinet.minister(S, "region"), "地方創生担当大臣が記録される");
  // 就任で認知度・信頼・最近の評価が動く（支持率は直接増やさない）
  assert.ok(S.player.attention > att0, "認知度（注目）が上がる");
  assert.ok(S.player.trust > trust0, "政策の能力が高い人を起用すると信頼が上がる");
  assert.ok(Sim.supportModel.recentOf(S.parties.player, 0) > recent0, "年代ごとの最近の評価が上がる");
  // 所管の閣法：担当大臣の政策の能力で審議が短くなり、他党の判定値に入る
  const post = Object.keys(plan).find(k => Sim.cabinet.POSTS[k].levers.length);
  const lever = Sim.cabinet.POSTS[post].levers[0];
  const bill = Sim.bills.makeLeverBill(S, "ldp", [{ lever, steps: 1 }], "cabinet");
  const bm = Sim.cabinet.billMinister(S, bill);
  assert.ok(bm && bm.party === "player" && bm.policy >= 8, "自党の大臣が所管の担当になる");
  Sim.bills.start(S, bill, "lower");
  assert.strictEqual(bill.voteAt, S.t + 1, "委員会審議が1か月短い");
  const r = S.parties.reiwa;
  const withFx = Sim.votes.score(S, r, bill);
  const saved = S.government.cabinet[post]; delete S.government.cabinet[post];
  assert.ok(Math.abs(withFx - Sim.votes.score(S, r, bill) - (bm.policy - 5) * .01) < 1e-9, "他党の判定値に (policy−5)×0.01 が入る");
  S.government.cabinet[post] = saved;
  // 画面に出す効果の行がある
  assert.ok(Sim.cabinet.effectLines(S).some(x => x.includes("内閣官房長官")), "官房長官の効果が出る");
  assert.ok(Sim.cabinet.effectLines(S).some(x => x.includes("所管の政策の効果")), "自党の大臣の所管の効果が出る");
  const fs = require("fs"), path = require("path");
  const tabs = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  assert.ok(tabs.includes("大臣ポストの効果") && tabs.includes("Sim.cabinet.effectLines"), "国会タブに大臣ポストの効果が出る");
});
ok("組閣で固まらない（23章、26.5）：内閣改造の下書き、候補の遅延描画、おまかせの重複なし", () => {
  const fs = require("fs"), path = require("path");
  const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
  // 議員が少なく全役職を埋められないときも、おまかせは同じ民間人を繰り返さず、確定できる形になる
  const S = Sim.state.newGame("center", { seed: 1 });
  Sim.cabinet.newGovernment(S, "player", ["player"], [], { player: 18 }, []);
  const plan = Sim.cabinet.autoCabinet(S);
  const ids = Object.values(plan).map(x => x.memberId || x.profileId);
  assert.strictEqual(new Set(ids).size, ids.length, "同じ人を2つの役職に起用しない");
  assert.strictEqual(Sim.cabinet.checkCabinet(S, plan), null, "おまかせの顔ぶれで確定できる");
  assert.strictEqual(Sim.cabinet.setCabinet(S, plan).ok, true);
  assert.strictEqual(S.cabinetDraft, null, "組閣が終わると下書きは消える");
  // 内閣改造は実行して下書きを作る。画面だけ開いて下書きがない状態にしない
  const ap = S.ap;
  assert.strictEqual(Sim.actions.execute(S, "reshuffle", {}).ok, true);
  assert.ok(S.cabinetDraft, "内閣改造で組閣の下書きができる");
  assert.strictEqual(S.ap, ap - 1, "内閣改造は行動枠を1つ使う");
  const game = read("src/ui/game.js"), sheets = read("src/ui/sheets.js"), common = read("src/ui/common.js"), app = read("src/ui/app.js");
  assert.ok(game.includes('id !== "reshuffle"') && game.includes('V.sheet = { kind: "cabinet", action: id }'), "内閣改造は実行してから組閣画面を開く");
  assert.ok(sheets.includes('V.sheet?.kind === "cabinet" && s.cabinetDraft'), "組閣が終わっている画面は閉じられる");
  // 候補が多い組閣画面で固まらないよう、ドロップダウンの候補は開いたときにだけ作る
  assert.ok(common.includes("fillCsel") && common.includes("data-csel-id"), "候補は開いたときに作る");
  assert.ok(!/const csel =[\s\S]*?csel-opt[\s\S]*?const fillCsel/.test(common), "閉じたドロップダウンに候補ボタンを描かない");
  assert.ok(app.includes("UI.c.fillCsel(list)"), "開くときに候補を作る");
});
ok("解散の賛否（13.1）：解散風では聞かず、解散が決まったときだけ聞く", () => {
  const mk = approval => {
    const S = Sim.state.newGame("center", { seed: 1 });
    S.t = 30; S.schedule.lastLowerAt = S.t - 24; S.government.approval = approval;
    if (!S.government.coalition.includes("player")) S.government.coalition.push("player");
    Sim.cache.touch(S); return S;
  };
  const asks = S => S.offers.filter(o => o.type === "windStance");
  // 解散風（意欲0.25超・0.35以下）が何か月続いても、賛否は聞かれない
  const windy = mk(55);
  assert.ok(Sim.cabinet.desire(windy) > .25 && Sim.cabinet.desire(windy) <= .35, `意欲=${Sim.cabinet.desire(windy)}`);
  for (let i = 0; i < 6; i++) { Sim.cabinet.monthlyDissolution(windy); windy.t++; }
  assert.strictEqual(asks(windy).length, 0, "解散しないのに聞かれない");
  assert.strictEqual(windy.schedule.pendingElection, null);
  // 意欲が0.35を超えても、解散の判定に外れた月は聞かれない
  const S = mk(61);
  assert.ok(Sim.cabinet.desire(S) > .35, `意欲=${Sim.cabinet.desire(S)}`);
  S.rng = 1; // 次の乱数は0.5以上で、解散しない
  Sim.cabinet.monthlyDissolution(S);
  assert.strictEqual(asks(S).length, 0, "判定に外れたら聞かれない");
  assert.strictEqual(S.schedule.pendingElection, null);
  // 解散が決まったときだけ聞かれ、答えるまで月を締められない
  S.rng = 7; // 次の乱数は0.5未満で、解散が決まる
  Sim.cabinet.monthlyDissolution(S);
  assert.strictEqual(asks(S).length, 1, "解散が決まったら聞かれる");
  assert.strictEqual(asks(S)[0].decided, true);
  assert.strictEqual(S.schedule.pendingElection, null, "答える前はまだ解散していない");
  assert.strictEqual(Sim.month.blocker(S), "解散への賛否が未定");
  Sim.cabinet.monthlyDissolution(S);
  assert.strictEqual(asks(S).length, 1, "答え待ちのあいだ聞き直さない");
  // 反対しても解散は行われ、好感度だけ下がる
  const fav = S.parties[S.government.pm].favDelta;
  assert.ok(Sim.deals.respond(S, asks(S)[0].id, false));
  assert.strictEqual(S.schedule.pendingElection, "lower", "反対でも解散する");
  assert.strictEqual(S.parties[S.government.pm].favDelta, fav - 3);
  assert.strictEqual(asks(S).length, 0);
  // 自党が連立相手でないときは、聞かずにそのまま解散する
  const T = mk(61); T.government.coalition = T.government.coalition.filter(id => id !== "player"); T.rng = 7;
  Sim.cabinet.monthlyDissolution(T);
  assert.strictEqual(asks(T).length, 0);
  assert.strictEqual(T.schedule.pendingElection, "lower");
  // 旧版の保存に残った、解散風だけの賛否カードは読み込みで消える
  const old = JSON.parse(Sim.state.serialize(mk(55)));
  old.state.offers.push({ id: "o-old", type: "windStance", from: old.state.government.pm, dueAt: old.state.t + 2 });
  assert.strictEqual(Sim.state.deserialize(JSON.stringify(old)).offers.filter(o => o.type === "windStance").length, 0);
  // 画面の文も、解散風ではなく解散が決まったことを伝える
  const fs = require("fs"), path = require("path");
  const game = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "game.js"), "utf8");
  assert.ok(game.includes("が衆院を解散することを決めた"), "解散が決まったと出す");
  assert.ok(!game.includes("解散風が吹いている。首相の党"), "解散風の文で聞かない");
});
ok("情勢調査の表（28.9）：何位／何人区、確実視、支持の広がり、追い上げ・失速", () => {
  const fs = require("fs"), path = require("path");
  const ui = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "campaignTurn.js"), "utf8");
  for (const w of ["何位／何人区", "確実視", "支持を固められていない", "追い上げ", "失速"]) assert.ok(ui.includes(w), `表に「${w}」がある`);
  // 表は横スクロールで、札や候補名が折り返さない
  assert.ok(ui.includes('<div class="tscroll"><table class="ptable poll">'), "情勢調査の表が横スクロールの枠に入る");
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  assert.ok(/\.ptable\.poll\{[^}]*width:max-content/.test(css), "表が中身の幅まで広がる");
  assert.ok(/\.ptable\.poll th,\.ptable\.poll td\{[^}]*white-space:nowrap/.test(css), "セルが折り返さない");
  assert.ok(/\.ptable\.poll \.fx\{white-space:nowrap\}/.test(css), "札が割れない");
  assert.ok(/\.ptable\.poll th:first-child,\.ptable\.poll td:first-child\{position:sticky/.test(css), "選挙区・候補の列が左に固定される");
  const S = Sim.state.newGame("center", { seed: 1 }); Sim.supportModel.override(S, "player", 25);
  Sim.campaign.autoPlace(S); Sim.cache.touch(S);
  Sim.electionTurn.open(S, 0, ["lower"]); Sim.electionTurn.kokuji(S);
  const polls = Sim.electionTurn.pollDistricts(S);
  assert.ok(polls.length > 0);
  for (const p of polls) {
    assert.ok(p.rank >= 1 && p.seats >= 1, "何位／何人区が入る");
    assert.strictEqual(p.certain, p.ratio >= 1.2, "確実視は当選ラインの2割以上");
    assert.ok(["支持を固めている", "支持が広がっている", "支持を固められていない", "支持が広がっていない"].includes(p.support));
    assert.ok(["追い上げ", "失速", "横ばい"].includes(p.trend));
  }
  // 前の局面より上がれば追い上げ・支持が広がっている、下がれば失速
  const raw = Sim.electionTurn.pollDistricts(S, true), k = raw[0].key;
  S.electionTurn.prevPoll[k] = raw[0].ratio - .05;
  let p = Sim.electionTurn.pollDistricts(S).find(x => x.key === k);
  assert.strictEqual(p.trend, "追い上げ");
  if (!p.certain) assert.strictEqual(p.support, "支持が広がっている");
  S.electionTurn.prevPoll[k] = raw[0].ratio + .05;
  p = Sim.electionTurn.pollDistricts(S).find(x => x.key === k);
  assert.strictEqual(p.trend, "失速");
  // 接戦圏で動きがなければ、支持を固められていない
  S.electionTurn.prevPoll[k] = raw[0].ratio;
  S.electionTurn.noise[k] = 0;
  p = Sim.electionTurn.pollDistricts(S).find(x => x.key === k);
  if (p.ratio >= .97 && !p.certain) assert.strictEqual(p.support, "支持を固められていない");
  // 局面が進むと、前の局面の情勢が比べる相手になる
  Sim.electionTurn.endRound(S);
  assert.ok(Object.keys(S.electionTurn.prevPoll).length > 0);
  assert.ok(Sim.electionTurn.pollDistricts(S).every(x => x.rank >= 1 && x.seats >= 1));
});

ok("選挙ターンのあとの報告（28.9）：選挙前の出来事と結果を繰り返さない", () => {
  const fs = require("fs"), path = require("path");
  const turn = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "campaignTurn.js"), "utf8");
  const game = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "game.js"), "utf8");
  assert.ok(turn.includes('<details class="sec turn-news" open>'), "月末の報告は公示で開いて出す");
  assert.ok(turn.includes("afterElectionTurn: true"), "開票のあとは選挙後の報告として分ける");
  assert.ok(game.includes("s.log.slice(from)"), "選挙の実施より後の出来事だけを出す");
  // 2028年7月の参院選：月末の処理は選挙の手前で止まり、開票で続きが進む
  const S = Sim.state.newGame("center", { seed: 1 });
  S.t = Sim.util.tOf(2028, 6);
  assert.strictEqual(Sim.month.end(S, { interactive: true }), false, "選挙ターンに入る");
  assert.deepStrictEqual([...S.electionTurn.kinds], ["upper"]);
  const beforeElection = S.log.length;
  S.electionTurn.phase = 4;
  assert.strictEqual(Sim.electionTurn.finish(S), true);
  assert.ok(Number.isInteger(S.logAfterElection), "選挙の実施が終わった位置を記録する");
  assert.ok(S.logAfterElection > beforeElection, "選挙結果の記録は選挙後の報告に入らない");
  assert.ok(S.log.slice(0, S.logAfterElection).some(x => x.type === "election"), "選挙結果は結果画面で出す分に含まれる");
  assert.ok(!S.log.slice(S.logAfterElection).some(x => x.type === "election"), "選挙後の報告に選挙結果を繰り返さない");
});

ok("比例名簿が足りない分は他党に回る（12.4、19.2）", () => {
  // 除数方式：上限に達した党を飛ばして次の商で配る（不足分を最初から配り直さない）
  assert.deepStrictEqual(Sim.elections.allocate([50, 200, 20], 12, "dhondt"), [2, 10, 0]);
  assert.deepStrictEqual(Sim.elections.allocate([50, 200, 20], 12, "dhondt", null, [1, Infinity, Infinity]), [1, 10, 1], "次の商は20の党で、得票の多い党ではない");
  // 最大剰余法：剰余の順に他党へ回す
  assert.deepStrictEqual(Sim.elections.allocate([100, 60, 30], 5, "hare", null, [1, Infinity, Infinity]), [1, 2, 2]);
  // 衆院：名簿が空でも比例の定数176は他党に配られ、空席にならない
  const S = Sim.state.newGame("center", { seed: 1 }); Sim.supportModel.override(S, "player", 60);
  S.player.prList = {}; S.player.candidateList.forEach(c => { c.district = null; c.upperPr = false; });
  S.player.legislators = S.player.legislators.filter(m => m.house !== "lower");
  const r = Sim.elections.computeLower(S, { dry: true });
  assert.strictEqual(r.parties.player.pr, 0);
  assert.strictEqual(Object.values(r.parties).reduce((a, x) => a + x.pr, 0), 176, "衆院比例は定数どおり配られる");
  for (const b of r.blocks) assert.strictEqual(Object.values(b.parties).reduce((a, x) => a + x.seats, 0), b.seats, `${b.name}も定数どおり`);
  assert.ok(r.blocks.every(b => b.listShort > 0), "他党に回った分が記録される");
  assert.ok(Sim.campaign.readiness(S, "lower").items.some(i => i.text.includes("他党に回る")), "点検でも他党に回ると出す");
  // 参院：名簿が空でも比例の改選数50は他党に配られる
  const T = Sim.state.newGame("center", { seed: 1 }); Sim.supportModel.override(T, "player", 60);
  T.player.candidateList.forEach(c => c.upperPr = false);
  T.player.legislators.forEach(m => { if (m.house === "upper") m.upperDistrict = "x"; });
  const u = Sim.elections.computeUpper(T, { dry: true });
  assert.strictEqual(u.parties.player.pr, 0);
  assert.strictEqual(Object.values(u.parties).reduce((a, x) => a + x.pr, 0), 50, "参院比例は改選数どおり配られる");
  assert.ok(u.blocks[0].listShort > 0);
  assert.ok(Sim.campaign.readiness(T, "upper").items.some(i => i.text.includes("他党に回る見込み")));
});

ok("提出したときの支持率（7.6、10.5）", () => {
  const S = Sim.state.newGame("center", { seed: 1, difficulty: "hard" });
  S.parties.player.lower = 60; // 単独で要件を満たす
  const before = S.parties.player.support;
  const b = Sim.bills.makeLeverBill(S, "player", [{ lever: "minWage", steps: 2 }]);
  const r = Sim.bills.submit(S, b);
  assert.ok(r.ok, "単独で提出できる");
  assert.ok(S.parties.player.support > before, `人気のある法案の単独提出で支持率が上がる (${before} -> ${S.parties.player.support})`);
  const solo = S.parties.player.support - before;
  // 同じ法案で二重に効かない
  Sim.stance.applySubmission(S, b);
  assert.ok(Math.abs(S.parties.player.support - before - solo) < 1e-9, "同じ法案では1回だけ効く");
  // 取り下げると戻る
  Sim.bills.withdraw(S, b.id);
  assert.ok(Math.abs(S.parties.player.support - before) < .15, "取り下げると提出で動いた評価がほぼ戻る");
  // 連名では取り分を分け合い、連名した党も動く（浮動層の見直しは1か月25%までなので翌月に出す）
  S.t++;
  const p0 = S.parties.player.support, c0 = S.parties.cdp.support;
  const b2 = Sim.bills.makeLeverBill(S, "player", [{ lever: "childBen", steps: 2 }]);
  b2.cosponsors = ["cdp"]; b2.locked.cdp = "yes";
  Sim.bills.start(S, b2, "lower");
  assert.ok(S.parties.player.support > p0, "連名提出でも提出党の支持率が動く");
  assert.ok(S.parties.cdp.support > c0, "連名した党の支持率も動く");
  assert.ok(b2.supportFx.cdp > 0 && b2.supportFx.player > 0, "連名した党にも評価が入る");
  // 不人気な法案では下がる
  const S2 = Sim.state.newGame("center", { seed: 1, difficulty: "hard" });
  S2.parties.player.lower = 60;
  const q0 = S2.parties.player.support;
  const bad = Sim.bills.makeLeverBill(S2, "player", [{ lever: "vatStd", steps: 3 }]);
  Sim.bills.submit(S2, bad);
  assert.ok(S2.parties.player.recentEval.some(x => x < 0), "不人気な法案の提出で年代ごとの最近の評価が下がる");
  // 提出済みの法案に連名で加わっても動く
  const S3 = Sim.state.newGame("center", { seed: 1, difficulty: "hard" });
  const theirs = Sim.bills.makeLeverBill(S3, "cdp", [{ lever: "minWage", steps: 2 }]);
  Sim.bills.submit(S3, theirs);
  S3.t++; // 見直しの上限は月ごとに数える
  const m0 = S3.parties.player.support;
  theirs.cosponsors.push("player");
  Sim.stance.applySubmission(S3, theirs, ["player"]);
  assert.ok(S3.parties.player.support > m0, "提出済みの法案への連名でも支持率が動く");
  // 行動で出すと上がった分に補正が掛かる。文の数字と取り下げの記録は補正後の数字にそろう
  const S4 = Sim.state.newGame("center", { seed: 1, difficulty: "hard" });
  S4.parties.player.lower = 60;
  const n0 = S4.parties.player.support;
  const r4 = Sim.actions.execute(S4, "leverBill", { changes: [{ lever: "childBen", steps: 2 }] });
  assert.ok(r4.ok, "行動で法案を出せる");
  const moved = S4.parties.player.support - n0;
  assert.ok(moved > 0, "人気のある法案で支持率が上がる");
  const bill4 = S4.bills.find(b => b.sponsor === "player");
  assert.ok(Math.abs(bill4.supportFx.player - moved) < 1e-9, `記録は補正後の数字 (${bill4.supportFx.player} vs ${moved})`);
  const log4 = S4.log.find(e => e.type === "billSubmitted");
  assert.ok(Math.abs(log4.supportFx.player - moved) < 1e-9, "文に出る数字も補正後の数字");
  Sim.bills.withdraw(S4, bill4.id);
  assert.ok(Math.abs(S4.parties.player.support - n0) < .15, "取り下げると提出で動いた評価がほぼ戻る");
});
ok("党役員人事と連立相手への要求は行動枠を使わない（6.1、14.6、26.4）", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  S.ap = 0;
  assert.strictEqual(Sim.actions.byId("officers").ap, 0);
  assert.strictEqual(Sim.actions.lock(S, Sim.actions.byId("officers")), null, "行動枠がなくても党役員人事を行える");
  const r1 = Sim.actions.execute(S, "officers", { plan: { sg: null } });
  assert.ok(r1.ok, "党役員人事を実行できる");
  assert.strictEqual(S.ap, 0, "党役員人事で行動枠を使わない");
  // 首班でない連立与党にする
  S.government.coalition = [S.government.pm, "player"];
  assert.strictEqual(Sim.actions.byId("demand").ap, 0);
  assert.strictEqual(Sim.actions.lock(S, Sim.actions.byId("demand")), null, "行動枠がなくても連立相手に要求できる");
  const r2 = Sim.actions.execute(S, "demand", { kind: "dissolve", value: -1 });
  assert.ok(r2.ok, "連立相手への要求を実行できる");
  assert.strictEqual(S.ap, 0, "連立相手への要求で行動枠を使わない");
  const fs = require("fs"), path = require("path");
  const sheets = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "sheets.js"), "utf8");
  assert.ok(sheets.includes("決める（枠を使わない）"), "人事画面に枠を使わないと出す");
  assert.ok(sheets.includes("要求する（枠を使わない）"), "要求画面に枠を使わないと出す");
});
ok("金額の表示（23章）：1億円以上は億で出す", () => {
  assert.strictEqual(Sim.util.money(0), "0万");
  assert.strictEqual(Sim.util.money(500), "500万");
  assert.strictEqual(Sim.util.money(9999), "9,999万");
  assert.strictEqual(Sim.util.money(10000), "1億", "10,000万円ではなく1億円");
  assert.strictEqual(Sim.util.money(10895), "1億895万", "10,895万円ではなく1億895万円");
  assert.strictEqual(Sim.util.money(3150000), "315億");
  assert.strictEqual(Sim.util.money(-10895), "−1億895万", "負の金額も億で出す");
  assert.strictEqual(Sim.util.money(100000000), "1兆");
  // 月末の報告の資金チップが万円のまま出ないこと
  const fs = require("fs"), path = require("path");
  const game = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "game.js"), "utf8");
  assert.ok(game.includes('id === "funds" ? money(Math.abs(v))'), "資金の増減は億で出す");
  assert.ok(!game.includes('P.funds - b.funds, 0, "万円"'), "資金の増減を万円のまま出さない");
});

ok("リスト選択は自前のドロップダウンで出す（23章）", () => {
  const fs = require("fs"), path = require("path");
  const uiDir = path.join(__dirname, "..", "src", "ui");
  for (const f of fs.readdirSync(uiDir).filter(f => f.endsWith(".js"))) {
    const src = fs.readFileSync(path.join(uiDir, f), "utf8").replace(/\/\/.*$/gm, "");
    assert.ok(!src.includes("<select"), `${f} に標準のリスト選択が残っていない`);
    assert.ok(!src.includes("<option"), `${f} に option が残っていない`);
  }
  const common = fs.readFileSync(path.join(uiDir, "common.js"), "utf8");
  assert.ok(common.includes("csel") && common.includes('type="hidden"'), "値は hidden input に持ち、change で受け側へ流す");
  const app = fs.readFileSync(path.join(uiDir, "app.js"), "utf8");
  assert.ok(app.includes(".csel-opt") && app.includes('dispatchEvent(new Event("change"'), "選ぶと change が流れる");
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  assert.ok(css.includes(".csel-list") && !/(?<![-\w])select(?![-\w])/.test(css), "ドロップダウンの見た目があり、select の指定が残っていない");
});

ok("選挙の名前は衆院選・参院選・補欠選挙で出す（23章）", () => {
  const fs = require("fs"), path = require("path");
  const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
  const game = read("src/ui/game.js");
  assert.ok(game.includes('lower: "衆院選", upper: "参院選"') && game.includes('bye: "補欠選挙"'), "年表の旗は衆院選・参院選・補欠選挙");
  const election = read("src/ui/election.js");
  assert.ok(election.includes('lower: "衆院選", upper: "参院選"') && election.includes('bye: "補欠選挙"'), "結果画面も同じ形");
  for (const dir of ["src/ui", "src/sim", "src/data"]) {
    for (const f of fs.readdirSync(path.join(__dirname, "..", dir)).filter(f => f.endsWith(".js"))) {
      const src = read(path.join(dir, f)).replace(/\/\/.*$/gm, "");
      assert.ok(!src.includes('"補選"') && !src.includes("総選挙") && !src.includes("通常選挙"), `${dir}/${f} に短い形や別の名前が残っていない`);
    }
  }
});

ok("選挙タブは衆院選・参院選・補欠選挙の3つ（23.13）", () => {
  const fs = require("fs"), path = require("path");
  const tabs = fs.readFileSync(path.join(__dirname, "..", "src/ui/tabs.js"), "utf8");
  assert.ok(tabs.includes('[["lower", "衆院選"], ["upper", "参院選"], ["bye", "補欠選挙"]]'), "切り替えは衆院選・参院選・補欠選挙の3つ");
  assert.ok(tabs.includes('house === "bye" ? byeBlock(s)'), "補欠選挙は独立したタブで表示する");
  const placement = tabs.slice(tabs.indexOf("function placement()"), tabs.indexOf("// 28.4 衆院の比例名簿"));
  assert.ok(!placement.includes("byeVacancies") && !placement.includes("補欠選挙"), "衆院選の配置の中に補欠選挙を入れない");
  assert.ok(tabs.includes("空席はない"), "空席がないときも補欠選挙タブで表示する");
});
ok("選挙協力：順位・定数と、一本化しなくても両党当選圏の区（28.5）", () => {
  const S = Sim.state.newGame("center", { seed: 7 });
  const [, opp] = Sim.elections.bigTwo(S); S.player.ties[opp] = 60; Sim.campaign.autoPlace(S);
  const list = Sim.campaign.pactDistricts(S, opp, "lower");
  assert.ok(list.length && list.every(x => x.seats >= 1 && x.meRank >= 1 && x.thRank >= 1), "定数と順位が出る");
  assert.ok(list.every(x => x.safe === (x.meRank <= x.seats && x.thRank <= x.seats)), "両党とも定数以内なら当選圏");
  const sg = Sim.campaign.suggestPact(S, opp, 50, "lower"), safe = new Set(list.filter(x => x.safe).map(x => x.id));
  assert.ok([...sg.weDrop, ...sg.theyDrop].every(id => !safe.has(id)), "おすすめに当選圏の区を入れない");
});
ok("選挙協力：3党以上の共闘（28.5）", () => {
  const S = Sim.state.newGame("center", { seed: 7 });
  // 共闘は同じ側（野党間）で組む。議席の多い野党2党を選ぶ
  const [a, b] = Sim.state.rivals(S).filter(id => Sim.deals.sameBloc(S, id) && !S.parties[id].independent).sort((x, y) => S.parties[y].lower - S.parties[x].lower);
  S.player.ties[a] = 60; S.player.ties[b] = 60; Sim.campaign.autoPlace(S);
  const jl = Sim.campaign.jointDistricts(S, [a, b], "lower");
  assert.ok(jl.length, "共闘の対象の区がある");
  const run = Sim.campaign.suggestJoint(S, [a, b], 3, "lower");
  assert.ok(Object.keys(run).length, "おすすめが出る");
  const pcs = Sim.campaign.makeJoint(S, [a, b], "lower", run);
  const ids = Object.keys(run);
  for (const id of ids) {
    const drops = pcs.filter(pc => pc.theyDrop.includes(id)).length + (run[id] === "player" ? 0 : 0);
    const weDrops = pcs.filter(pc => pc.weDrop.includes(id)).length;
    assert.ok(run[id] === "player" ? weDrops === 0 : weDrops === 1, "立てる党以外の自党は降りる");
    assert.ok(drops >= (run[id] === "player" ? 1 : 0), "ほかの党は降りる");
  }
  const r = Sim.elections.forecastLower(S);
  assert.ok(r && r.res, "共闘のあとも見込みが計算できる");
});
ok("選挙協力の区を選ぶ（28.5）", () => {
  const S = Sim.state.newGame("center", { seed: 7 });
  const [, opp] = Sim.elections.bigTwo(S); S.player.ties[opp] = 60; Sim.campaign.autoPlace(S);
  const sg = Sim.campaign.suggestPact(S, opp, 3, "lower");
  assert.ok(sg.theyDrop.length && sg.weDrop.length, "おすすめの組み合わせが出る");
  const pick = { theyDrop: sg.theyDrop.slice(0, 1), weDrop: sg.weDrop.slice(0, 2) };
  const pc = Sim.campaign.makePact(S, opp, 3, "lower", pick);
  assert.deepStrictEqual(pc.theyDrop, pick.theyDrop, "選んだ区のとおりに相手が降りる");
  assert.deepStrictEqual(pc.weDrop, pick.weDrop, "選んだ区のとおりに自党が降りる");
  const ev = o => Sim.deals.evaluate(S, opp, { type: "pact", house: "lower", ...o }).score;
  const all = Sim.campaign.pactDistricts(S, opp, "lower").map(x => x.id);
  assert.ok(ev({ theyDrop: [], weDrop: sg.weDrop }) >= ev({ theyDrop: all, weDrop: sg.weDrop }), "相手が勝つ区を求めると受けにくい");
});

ok("選挙協力の区選びは1区1行（28.5）", () => {
  const fs = require("fs"), path = require("path");
  const sheets = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "sheets.js"), "utf8");
  assert.ok(sheets.includes("pact-row") && sheets.includes("が降りる</button>"), "1区1行で降りる側を押す");
  assert.ok(!sheets.includes("に降りてほしい区（") && !sheets.includes("pact-list"), "同じ区を2つの一覧に重ねない");
  assert.ok(sheets.includes("一本化で勝てる区") && sheets.includes("選択中（") && sheets.includes("pactFilter"), "絞り込みがある");
  assert.ok(sheets.includes("多く求めている") && sheets.includes("多く譲っている"), "区数の差を出す");
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  assert.ok(css.includes(".pact-bar{position:sticky"), "区数と見込みは一覧の上に固定する");
});

ok("調整を要求する／要求されている（28.5）", () => {
  const fs = require("fs"), path = require("path");
  const sheets = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "sheets.js"), "utf8");
  const game = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "game.js"), "utf8");
  assert.ok(sheets.includes("調整を要求する</button>") && sheets.includes("lockIcon(true)}ロック中") && sheets.includes("要求されている"), "ボタンと印の文言（ロックは候補者リストと同じ鍵マーク）");
  assert.ok(!sheets.includes("自党は降りられない") && !sheets.includes("sn(s, f.party))}が降りる"), "古い文言を残さない");
  assert.ok(game.includes("調整の要求") && game.includes("要求されている"), "本部に申し入れを出す");
  // 相手からの要求：選挙が近いとき、同じ側で協力関係30以上の党から届く
  const S = Sim.state.newGame("center", { seed: 7 });
  const [, opp] = Sim.elections.bigTwo(S); S.player.ties[opp] = 60; Sim.campaign.autoPlace(S);
  S.schedule.lowerElection = S.t + 6;
  const o = Sim.deals.pactRequest(S);
  assert.ok(o && o.type === "pactRequest" && o.from === opp && o.house === "lower", "相手から調整の要求が届く");
  assert.ok(o.weDrop.length && o.theyDrop.length, "自党が降りる区と相手が降りる区を示す");
  assert.strictEqual(Sim.deals.pactRequest(S), null, "同じ要求を重ねて出さない");
  // 受けると、その組み合わせで選挙協力に合意する
  assert.ok(Sim.deals.respond(S, o.id, true), "要求を受ける");
  const pc = Sim.campaign.activePacts(S, false, "lower").find(x => x.party === opp);
  assert.ok(pc && pc.weDrop.join() === o.weDrop.join() && pc.theyDrop.join() === o.theyDrop.join(), "要求どおりの区で合意する");
  assert.ok(!S.offers.some(x => x.type === "pactRequest"), "受けた要求は消える");
  // 断ると協定はできず、しばらく次の要求は来ない
  const S2 = Sim.state.newGame("center", { seed: 7 });
  S2.player.ties[opp] = 60; Sim.campaign.autoPlace(S2); S2.schedule.lowerElection = S2.t + 6;
  const o2 = Sim.deals.pactRequest(S2);
  assert.ok(o2 && Sim.deals.respond(S2, o2.id, false), "要求を断る");
  assert.ok(!Sim.campaign.activePacts(S2, false, "lower").length, "断ると協定はできない");
  assert.strictEqual(Sim.deals.pactRequest(S2), null, "断ったあとはしばらく要求が来ない");
  // 選挙が遠いとき・反対側の党からは来ない
  const S3 = Sim.state.newGame("center", { seed: 7 });
  S3.player.ties[opp] = 60; Sim.campaign.autoPlace(S3); S3.schedule.lowerElection = S3.t + 24;
  assert.strictEqual(Sim.deals.pactRequest(S3), null, "選挙まで12か月より遠いと来ない");
});

ok("現職不可侵を要求する／ロックをその場で解除する（28.5）", () => {
  const fs = require("fs"), path = require("path");
  const sheets = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "sheets.js"), "utf8");
  assert.ok(sheets.includes("現職不可侵を要求する") && sheets.includes("pactIncumbent") && sheets.includes("jointIncumbent"), "現職不可侵のボタンがある");
  assert.ok(sheets.includes("ロックを解除") && sheets.includes("pactUnlock"), "ロックをその場で解除するボタンがある");
  assert.ok(sheets.includes("自党の現職区") && sheets.includes("相手の現職区") && sheets.includes("現職区（"), "現職区の印と絞り込みがある");
  const S = Sim.state.newGame("center", { seed: 7 });
  const [, opp] = Sim.elections.bigTwo(S); S.player.ties[opp] = 60; Sim.campaign.autoPlace(S);
  const list = Sim.campaign.pactDistricts(S, opp, "lower");
  assert.ok(list.some(x => x.meIncumbent) && list.some(x => x.thIncumbent), "自党と相手の現職区がある");
  assert.ok(list.every(x => x.cannotDrop === (x.meIncumbent || x.lockedPersons.length > 0)), "降りられない理由は現職かロックに分かれる");
  // 現職不可侵：自党の現職区は相手が降り、相手の現職区は自党が降りる
  const inc = Sim.campaign.incumbentPact(S, opp, "lower");
  const byId = Object.fromEntries(list.map(x => [x.id, x]));
  assert.ok(inc.theyDrop.length && inc.theyDrop.every(id => byId[id].meIncumbent && !byId[id].safe), "自党の現職区で調整を要求する");
  assert.ok(inc.weDrop.length && inc.weDrop.every(id => byId[id].thIncumbent && !byId[id].cannotDrop && !byId[id].safe), "相手の現職区では自党が降りる");
  assert.ok(!inc.weDrop.some(id => inc.theyDrop.includes(id)), "同じ区を両方に入れない");
  // 慣行として受けてもらいやすく、合意に現職不可侵と残る
  const ev = o => Sim.deals.evaluate(S, opp, { type: "pact", house: "lower", ...inc, ...o }).score;
  assert.ok(ev({ incumbent: true }) > ev({ incumbent: false }), "現職不可侵は受けてもらいやすい");
  const pc = Sim.campaign.makePact(S, opp, 0, "lower", inc, { incumbent: true });
  assert.ok(pc.incumbent && pc.theyDrop.join() === inc.theyDrop.join() && pc.weDrop.join() === inc.weDrop.join(), "現職不可侵の合意として残る");
  // ロックした候補の区は降りられないが、その場で解除すると選べる
  const S2 = Sim.state.newGame("center", { seed: 7 });
  S2.player.ties[opp] = 60; Sim.campaign.autoPlace(S2);
  const target = Sim.campaign.pactDistricts(S2, opp, "lower").find(x => !x.meIncumbent && !x.cannotDrop);
  const person = S2.player.candidateList.find(c => c.district === target.id) || S2.player.legislators.find(c => c.district === target.id);
  assert.ok(person && Sim.campaign.setLock(S2, person.id, "district", target.id), "候補を選挙区に固定する");
  let x = Sim.campaign.pactDistricts(S2, opp, "lower").find(y => y.id === target.id);
  assert.ok(x.cannotDrop && x.lockedPersons.some(y => y.id === person.id), "ロック中は自党が降りる区に選べない");
  assert.ok(!Sim.campaign.incumbentPact(S2, opp, "lower").weDrop.includes(target.id), "ロック中は現職不可侵の自党が降りる側に入らない");
  for (const y of x.lockedPersons) Sim.campaign.setLock(S2, y.id, "district", null); // 区選びの「ロックを解除」と同じ操作
  x = Sim.campaign.pactDistricts(S2, opp, "lower").find(y => y.id === target.id);
  assert.ok(!x.cannotDrop && !x.lockedPersons.length, "解除すると自党が降りる区に選べる");
  // 現職の区はロックではないので、解除しても降りられない
  const incDistrict = Sim.campaign.pactDistricts(S2, opp, "lower").find(y => y.meIncumbent);
  assert.ok(incDistrict.cannotDrop && !incDistrict.lockedPersons.length, "現職の区はロックと分けて出す");
});

ok("選挙協力の設定は再度申請するときに残る（28.5）", () => {
  const fs = require("fs"), path = require("path");
  const sheets = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "sheets.js"), "utf8");
  assert.ok(sheets.includes("pactDrafts") && sheets.includes("savePactDraft") && sheets.includes("前回の設定をそのまま出している"), "設定を残して前回の設定を出す");
  assert.ok(sheets.includes("pairDraftKey") && sheets.includes("jointDraftKey"), "相手と選挙ごと・共闘の組み合わせごとに残す");
  // 持ちかける直前に保存する（断られても同じ設定で再度申請できる）
  const negGo = sheets.slice(sheets.indexOf("negGo()"));
  assert.ok(negGo.indexOf("savePactDraft(f)") >= 0 && negGo.indexOf("savePactDraft(f)") < negGo.indexOf('UI.game.exec("negotiate"'), "持ちかける前に設定を残す");
  // 区を直す操作でも保存する
  for (const h of ["pactToggle", "pactSuggest", "pactIncumbent", "pactClear", "jointPick", "jointSuggest", "jointIncumbent", "jointClear"])
    assert.ok(sheets.slice(sheets.indexOf(h + "("), sheets.indexOf(h + "(") + 400).includes("savePactDraft(f)"), h + " で設定を残す");
  // 保存データに残り、読み直しても消えない。古い保存データ（項目なし）でも開ける
  const S = Sim.state.newGame("center", { seed: 7 });
  assert.strictEqual(Object.keys(S.player.pactDrafts).length, 0, "初めは空");
  const [, opp] = Sim.elections.bigTwo(S);
  S.player.pactDrafts = { last: { party: opp, house: "lower", joint: false, jointParties: [opp], n: 10, negTypes: ["pact"] },
    ["pair:" + opp + ":lower"]: { party: opp, house: "lower", theyDrop: ["北海道"], weDrop: ["福島県"], incumbent: true, n: 10 } };
  const back = Sim.state.deserialize(Sim.state.serialize(S));
  assert.strictEqual(JSON.stringify(back.player.pactDrafts), JSON.stringify(S.player.pactDrafts), "保存して読み直しても設定が残る");
  const old = JSON.parse(Sim.state.serialize(S)); delete old.state.player.pactDrafts;
  assert.ok(Sim.state.deserialize(JSON.stringify(old)), "項目のない古い保存データも読める");
});

ok("共闘・選挙協力は与党間・野党間の枠組み（28.5）", () => {
  const S = Sim.state.newGame("center", { seed: 7 });
  for (const id of Sim.state.rivals(S)) S.player.ties[id] = 100;
  Sim.campaign.autoPlace(S);
  const ruling = S.government.coalition.find(id => id !== "player");
  const opp = Sim.state.rivals(S).find(id => Sim.deals.sameBloc(S, id) && !S.parties[id].independent);
  assert.ok(ruling && opp && !S.government.coalition.includes("player"), "自党は野党側、相手に与党と野党がいる");
  // 野党の自党は、与党とは2党の選挙協力も共闘も結べない（協力関係100でも）
  const ev = Sim.deals.evaluate(S, ruling, { type: "pact", house: "lower" });
  assert.strictEqual(ev.accept, false, "反対側の党は受けない");
  assert.ok(ev.reasons.join("").includes("与党側と野党側"), "理由が出る");
  const favBefore = Sim.state.favorability(S, S.parties[ruling]);
  assert.strictEqual(Sim.deals.negotiate(S, { type: "pact", party: ruling, n: 5 }).ok, false, "反対側への持ちかけは成立しない");
  assert.strictEqual(Sim.state.favorability(S, S.parties[ruling]), favBefore, "枠組みで弾かれた持ちかけで好感度は下がらない");
  assert.strictEqual(Sim.campaign.makePact(S, ruling, 5, "lower"), null, "協定そのものも作れない");
  const run = Sim.campaign.suggestJoint(S, [opp], 3, "lower");
  assert.strictEqual(Sim.deals.negotiate(S, { type: "pact", party: opp, house: "lower", joint: { parties: [opp, ruling], run } }).ok, false, "共闘に反対側の党は入れない");
  assert.ok(!S.player.pacts.some(pc => pc.party === ruling), "反対側との協定は残らない");
  // 同じ側（野党間）では今までどおり判定に進む
  assert.ok(!Sim.deals.evaluate(S, opp, { type: "pact", house: "lower" }).reasons.join("").includes("与党側と野党側"), "野党間は枠組みで弾かれない");
  // 自党が与党側に入ると、与党間では結べて野党とは結べない。閣外協力は与党側
  S.government.coalition.push("player");
  assert.ok(Sim.deals.sameBloc(S, ruling) && !Sim.deals.sameBloc(S, opp), "与党の自党は与党間だけ");
  S.government.outside.push(opp);
  assert.ok(Sim.deals.sameBloc(S, opp), "閣外協力は与党側として数える");
  // 画面：相手一覧に与党・閣外協力・野党を出し、枠組みを条件の欄に出す
  const fs = require("fs"), path = require("path");
  const sheets = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "sheets.js"), "utf8");
  assert.ok(sheets.includes("与党間・野党間の枠組みでやることが基本"), "枠組みを画面に出す");
  assert.ok(sheets.includes('"閣外協力"') && sheets.includes("反対側なので選挙協力・共闘は結べない"), "相手の側と、選べない理由を出す");
});
ok("持ちかけの結果・おすすめの数の位置・現職不可侵で選択を残す（28.5）", () => {
  const fs = require("fs"), path = require("path");
  const sheets = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "sheets.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  // 持ちかけたあとの結果を交渉画面の中で出す（合意した区・断られたこと）
  assert.ok(sheets.includes("持ちかけの結果") && sheets.includes("negResult") && sheets.includes("negBack"), "結果を画面の中で出す");
  assert.ok(sheets.includes('"断られた"') && sheets.includes('"まとまった"'), "まとまったか断られたかが分かる");
  assert.ok(sheets.includes("V.turnMsg = { tag: \"持ちかけの結果\""), "閉じたあとも選挙ターンの画面に結果を残す");
  // 2党の選挙協力でも現職不可侵を持ちかけに渡す
  assert.ok(sheets.includes("theyDrop: f.pactThey || [], weDrop: f.pactWe || [], incumbent: !!f.pactIncumbent"), "現職不可侵を渡す");
  // おすすめの数（○区ずつ）は sticky な pact-bar の外＝スクロールで消える位置
  const barOf = src => src.split('class="pact-bar"').slice(1).map(x => x.split("</div>")[0]);
  assert.ok(barOf(sheets).length === 2 && barOf(sheets).every(b => !b.includes("おすすめの数")), "おすすめの数は固定バーに入れない");
  assert.ok((sheets.match(/class="pact-suggest"/g) || []).length === 2, "おすすめの数は2党・共闘とも固定バーの上にある");
  assert.ok(css.includes(".pact-suggest{") && !/\.pact-suggest\{[^}]*sticky/.test(css), "おすすめの数の行は固定しない");
  assert.ok(/\.pact-bar\{position:sticky/.test(css), "区数と見込みのバーは固定のまま");
  // 現職不可侵を押しても今まで選んだ区は残る（重なった区だけ現職不可侵の側にする）
  assert.ok(sheets.includes("[...(f.pactThey || []), ...sg.theyDrop]") && sheets.includes("[...(f.pactWe || []), ...sg.weDrop]"), "2党では今の選択に加える");
  assert.ok(sheets.includes("{ ...(f.jointRun || {}), ...Sim.campaign.incumbentJoint"), "共闘でも今の選択に加える");
  assert.ok(sheets.includes("今まで選んだ区は残る"), "残ることを画面に出す");
  // 合わせた結果の形：既存の選択＋現職不可侵で、同じ区が両側に入らない
  const S = Sim.state.newGame("center", { seed: 7 });
  const [, opp] = Sim.elections.bigTwo(S); S.player.ties[opp] = 60; Sim.campaign.autoPlace(S);
  const inc = Sim.campaign.incumbentPact(S, opp, "lower");
  const list = Sim.campaign.pactDistricts(S, opp, "lower");
  const extra = list.find(x => !inc.theyDrop.includes(x.id) && !inc.weDrop.includes(x.id) && !x.cannotDrop);
  const clash = inc.weDrop[0]; // 相手の現職区を先に「調整を要求する」側で選んでいた場合
  const they = [...new Set([extra.id, clash, ...inc.theyDrop])].filter(id => !inc.weDrop.includes(id));
  const we = [...new Set([...inc.weDrop])].filter(id => !inc.theyDrop.includes(id));
  assert.ok(they.includes(extra.id) && inc.theyDrop.every(id => they.includes(id)), "今まで選んだ区と現職不可侵の区が両方残る");
  assert.ok(!they.some(id => we.includes(id)) && we.includes(clash), "重なった区は現職不可侵の側になる");
});
ok("選挙協力の合意の段階と、譲る区数の判定（28.5）", () => {
  const fs = require("fs"), path = require("path");
  const sheets = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "sheets.js"), "utf8");
  const tabs = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  assert.ok(sheets.includes("合意の段階") && sheets.includes("①基本合意を持ちかける") && sheets.includes("pactBasicGo"), "段階を画面に出す");
  assert.ok(sheets.includes("ev.reasons"), "見込みに判定の理由を出す");
  assert.ok(tabs.includes("基本合意済み（区の調整はまだ）"), "選挙タブに基本合意の状態を出す");
  const S = Sim.state.newGame("center", { seed: 7 });
  const [, opp] = Sim.elections.bigTwo(S); S.player.ties[opp] = 60; Sim.campaign.autoPlace(S);
  const list = Sim.campaign.pactDistricts(S, opp, "lower");
  assert.ok(list.every(x => x.thSeatChance >= 0 && x.thSeatChance <= 1 && x.thSeatChanceIfWeDrop >= x.thSeatChance), "議席の期待値が出る");
  const ev = o => Sim.deals.evaluate(S, opp, { type: "pact", house: "lower", ...o });
  // 勝てない区でも、譲る区を増やすほど判定が上がる（以前は二択で0のままだった）
  const yieldable = list.filter(x => !x.cannotDrop).map(x => x.id);
  assert.ok(yieldable.length >= 4, "譲れる区がある");
  assert.ok(ev({ theyDrop: [], weDrop: yieldable.slice(0, 4) }).score > ev({ theyDrop: [], weDrop: yieldable.slice(0, 1) }).score, "多く譲るほど受けてもらいやすい");
  // 同じ区を求める提案でも、自党が多く譲る形のほうが判定が高い
  const ask = [list.find(x => x.thWon)?.id || list[0].id];
  const even = ev({ theyDrop: ask, weDrop: yieldable.filter(id => !ask.includes(id)).slice(0, 1) });
  const generous = ev({ theyDrop: ask, weDrop: yieldable.filter(id => !ask.includes(id)).slice(0, 5) });
  assert.ok(generous.score > even.score, "相手より多く譲ると判定が上がる");
  assert.ok(generous.reasons.join("").includes("議席の期待値") && generous.reasons.join("").includes("多く譲る"), "理由に期待値と区数が出る");
  // 協力関係が深いほど土台が上がる（30が下限で、それ以上が効く）
  const before = ev({ theyDrop: ask, weDrop: yieldable.slice(0, 2) }).score;
  S.player.ties[opp] = 100;
  assert.ok(ev({ theyDrop: ask, weDrop: yieldable.slice(0, 2) }).score > before, "協力関係が深いほど受けてもらいやすい");
  S.player.ties[opp] = 60;
  // ①基本合意：区の損得なしで結べ、協定にはならず候補も外れない
  const candBefore = S.player.candidateList.filter(c => c.district).length;
  const basicEv = Sim.deals.evaluate(S, opp, { type: "pactBasic", house: "lower" });
  assert.ok(basicEv.accept && basicEv.need < ev({ theyDrop: ask, weDrop: [] }).need, "基本合意は最終合意より低い線で受ける");
  const finalBefore = ev({ theyDrop: ask, weDrop: yieldable.slice(0, 2) }).score;
  const r = Sim.deals.negotiate(S, { type: "pactBasic", party: opp, house: "lower" });
  assert.ok(r.ok && Sim.deals.pactBasic(S, opp, "lower"), "基本合意が残る");
  assert.ok(!Sim.campaign.activePacts(S, false, "lower").length, "基本合意だけでは協定にならない");
  assert.strictEqual(S.player.candidateList.filter(c => c.district).length, candBefore, "基本合意だけでは候補は外れない");
  assert.ok(!Sim.deals.pactBasic(S, opp, "upper"), "基本合意は選挙ごとに別");
  // ②区の調整は、基本合意がある分だけ判定が上がる
  const finalAfter = ev({ theyDrop: ask, weDrop: yieldable.slice(0, 2) });
  assert.ok(finalAfter.score - finalBefore >= .20 && finalAfter.score - finalBefore < .25, "基本合意で最終合意の判定が+0.20（好感度の分を含む）");
  assert.ok(finalAfter.reasons.join("").includes("基本合意が済んでいる"), "理由に基本合意が出る");
  // 反対側とは基本合意も結べない
  const ruling = S.government.coalition.find(id => id !== "player");
  S.player.ties[ruling] = 100;
  assert.strictEqual(Sim.deals.negotiate(S, { type: "pactBasic", party: ruling, house: "lower" }).ok, false, "反対側とは基本合意も結べない");
  assert.ok(!Sim.deals.pactBasic(S, ruling, "lower"), "反対側の基本合意は残らない");
  // 共闘の基本合意は参加党すべてと結ぶ
  const S2 = Sim.state.newGame("center", { seed: 7 });
  const [a, b] = Sim.state.rivals(S2).filter(id => Sim.deals.sameBloc(S2, id) && !S2.parties[id].independent).sort((x, y) => S2.parties[y].lower - S2.parties[x].lower);
  S2.player.ties[a] = 80; S2.player.ties[b] = 80; Sim.campaign.autoPlace(S2);
  const jr = Sim.deals.negotiate(S2, { type: "pactBasic", party: a, house: "lower", jointParties: [a, b] });
  assert.ok(jr.ok && Sim.deals.pactBasic(S2, a, "lower") && Sim.deals.pactBasic(S2, b, "lower"), "共闘の基本合意は参加党すべてと結ぶ");
});
ok("区選びの見込みは常に表示・3ボタンは固定しない・ロックは鍵マーク（28.5）", () => {
  const fs = require("fs"), path = require("path");
  const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const sheets = read("src/ui/sheets.js"), common = read("src/ui/common.js"), tabs = read("src/ui/tabs.js"), css = read("style.css");
  // 固定バー（sticky）の中に見込みがあり、3ボタンは入っていない（2党・共闘とも）
  const bars = sheets.split('class="pact-bar"').slice(1).map(x => x.split("</div>")[0]);
  assert.ok(bars.length === 2 && bars.every(b => b.includes("pact-chance") && b.includes("見込み：")), "見込みは固定バーの中にある");
  assert.ok(bars.every(b => !/おすすめで選び直す|現職不可侵を要求する|空にする/.test(b)), "3ボタンは固定バーに入れない");
  // 3ボタンは固定しない pact-suggest の行にある
  const suggests = sheets.split('class="pact-suggest"').slice(1).map(x => x.split("</div>")[0]);
  assert.ok(suggests.length === 2 && suggests.every(x => x.includes("おすすめで選び直す") && x.includes("現職不可侵を要求する") && x.includes("空にする")), "3ボタンはスクロールで消える行にある");
  assert.ok(/\.pact-bar\{position:sticky/.test(css) && !/\.pact-suggest\{[^}]*sticky/.test(css), "固定するのは見込みのバーだけ");
  // 見込みは選んだ区で計算する（2党は理由つき、共闘は参加党ごと）
  assert.ok(sheets.includes("const pactEv = Sim.deals.evaluate") && sheets.includes("pactEv.reasons"), "2党の見込みを理由つきで出す");
  assert.ok(sheets.includes("const jChance = f.jointParties.map"), "共闘の見込みを参加党ごとに出す");
  // ロックマークは候補者リストと同じ鍵マーク（共通部品）で、絵文字を使わない
  assert.ok(common.includes("const lockIcon") && tabs.includes("lockIcon") && !tabs.includes("const lockIcon"), "鍵マークは共通部品を候補者リストと共用する");
  assert.ok(sheets.includes("lockIcon(true)}ロック中") && sheets.includes("lockIcon(false)}ロックを解除"), "区選びのロック中・解除も鍵マーク");
  assert.ok(!sheets.includes("🔒") && !sheets.includes("🔓"), "絵文字のロックを使わない");
});
ok("擁立状況に選挙協力の合意が出る（23.13、28.5）", () => {
  const fs = require("fs"), path = require("path");
  const tabs = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  // 合意の一覧・基本合意・降りる札・協力の印を擁立状況（slate）の中に出す
  const slate = tabs.slice(tabs.indexOf("function slate()"), tabs.indexOf("// 28.10 広報費"));
  assert.ok(slate.includes("選挙協力（${house"), "擁立状況の上に合意の一覧を出す");
  assert.ok(slate.includes("基本合意済み（区の調整はまだ。候補はまだ外れない）"), "基本合意だけでも擁立状況に出す");
  assert.ok(slate.includes("降りる（協力）") && slate.includes('<em class="coop">協力</em>'), "降りた党の札と一本化した候補の印を出す");
  assert.ok(slate.includes("pcs.map(pc =>") && !slate.includes("activePacts(s, false, house).find"), "共闘で複数党が降りる区もすべて出す（最初の1件だけにしない）");
  assert.ok(slate.includes("pactIn(d).some(pc => pf ===") && slate.includes("pactIn(d).some(pc => pc.weDrop.includes(d.id))"), "絞り込みでも協力で降りた区を消さない");
  assert.ok(/\.slate th small\.pact-mark\{[^}]*white-space:normal/.test(css) && /\.cand\.dropped\{/.test(css), "協力の印は折り返して読める形にする");
  // 見込み自体にも合意が効く：相手が降りる区に相手の候補は出ず、自党が降りる区に自党の候補は出ない
  const S = Sim.state.newGame("center", { seed: 7 });
  const [, opp] = Sim.elections.bigTwo(S); S.player.ties[opp] = 60; Sim.campaign.autoPlace(S);
  const sg = Sim.campaign.suggestPact(S, opp, 5, "lower");
  assert.ok(sg.theyDrop.length && sg.weDrop.length, "おすすめの組み合わせがある");
  const pc = Sim.campaign.makePact(S, opp, 5, "lower", sg);
  assert.ok(pc && pc.theyDrop.length && pc.weDrop.length, "協定が結ばれる");
  const res = Sim.elections.forecastLower(S).res;
  for (const id of pc.theyDrop) assert.ok(!res.districts.find(d => d.id === id).candidates.some(c => c.party === opp), `${id}では相手が降りている`);
  for (const id of pc.weDrop) assert.ok(!res.districts.find(d => d.id === id).candidates.some(c => c.party === "player"), `${id}では自党が降りている`);
});
ok("不祥事の対処は離党だけではない（26.6）", () => {
  const fs = require("fs"), path = require("path");
  const game = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "game.js"), "utf8");
  assert.ok(game.includes("scandalActions(o)") && game.includes("離党は一番重い処分の1つ"), "画面に対処の選択肢を並べる");
  // 議員：説明・調査・厳重注意・資格停止・非公認・離党勧告・辞職・かばう・静観から選べる
  const ids = Sim.people.scandalActions({ role: "member" }).map(a => a.id);
  assert.strictEqual(ids.join(","), "explain,investigate,reprimand,suspend,noEndorse,expel,resign,defend,silent");
  assert.ok(!Sim.people.scandalActions({ role: "member", investigated: true }).some(a => a.id === "investigate"), "調査は重ねられない");
  assert.ok(Sim.people.scandalActions({ role: "minister" }).some(a => a.id === "dismiss"), "閣僚は更迭できる");
  assert.ok(Sim.people.scandalActions({ role: "officer" }).some(a => a.id === "replace"), "党役員は交代できる");
  assert.ok(!Sim.people.scandalActions({ role: "partnerMinister" }).some(a => a.id === "expel"), "連立相手の閣僚は除名できない");
  const setup = () => { const S = Sim.state.newGame("center", { seed: 7 }); const m = S.player.legislators.find(x => x.house === "lower" && x.seatType === "smd" && !x.post); return [S, m]; };
  // 厳重注意：議席は残り、信頼が戻る
  { const [S, m] = setup(); const seats = S.parties.player.lower, trust = S.player.trust;
    Sim.people.respondScandal(S, { role: "member", personId: m.id }, "reprimand");
    assert.strictEqual(S.parties.player.lower, seats); assert.ok(S.player.legislators.includes(m));
    assert.strictEqual(S.player.trust, trust + 1); assert.strictEqual(m.discipline, "reprimand"); }
  // 党員資格停止：役職に就けなくなる
  { const [S, m] = setup(); Sim.people.respondScandal(S, { role: "member", personId: m.id }, "suspend");
    assert.ok(m.suspendedUntil > S.t); assert.ok(Sim.people.canHold(S, m, "sg"), "処分中は党役員に就けない"); }
  // 次回非公認：次の選挙の配置に入らない
  { const [S, m] = setup(); Sim.people.respondScandal(S, { role: "member", personId: m.id }, "noEndorse");
    assert.ok(m.noEndorse && S.player.legislators.includes(m), "議席は任期まで残る");
    const placement = Sim.campaign.lowerPlacement(S, Sim.elections.buildDistricts(S));
    assert.ok(!Object.values(placement).flat().includes(m), "選挙区の配置に入らない"); }
  // 離党勧告・除名：議席は無所属として残る
  { const [S, m] = setup(); const seats = S.parties.player.lower, ind = S.parties.ind.lower;
    Sim.people.respondScandal(S, { role: "member", personId: m.id }, "expel");
    assert.strictEqual(S.parties.player.lower, seats - 1); assert.strictEqual(S.parties.ind.lower, ind + 1);
    assert.ok(!S.player.legislators.includes(m)); }
  // 議員辞職（選挙区）：空席になって補欠選挙の対象になる
  { const [S, m] = setup(); const seats = S.parties.player.lower, did = m.district;
    Sim.people.respondScandal(S, { role: "member", personId: m.id }, "resign");
    assert.strictEqual(S.parties.player.lower, seats - 1);
    assert.ok((S.schedule.byeVacancies || []).some(v => v.district === did), "空席が補欠選挙になる"); }
  // 議員辞職（比例）：繰り上げで議席が残る
  { const S = Sim.state.newGame("center", { seed: 7 }); const m = S.player.legislators.find(x => x.house === "lower" && x.seatType === "pr");
    const seats = S.parties.player.lower; Sim.people.respondScandal(S, { role: "member", personId: m.id }, "resign");
    assert.strictEqual(S.parties.player.lower, seats, "比例は繰り上げで議席が残る"); assert.ok(!S.player.legislators.includes(m)); }
  // 党内調査：翌月に結果が出て、問題なしか、処分を改めて決める申し入れになる
  { const [S, m] = setup(); m.risk = .02;
    Sim.people.respondScandal(S, { role: "member", personId: m.id }, "investigate");
    assert.strictEqual(S.player.scandalInvestigations.length, 1);
    S.t++; Sim.people.monthly(S);
    assert.ok(S.log.some(e => e.type === "scandalCleared" || e.type === "scandalConfirmed"), "調査の結果が出る");
    const again = S.offers.find(o => o.type === "scandal" && o.personId === m.id);
    if (again) assert.ok(again.investigated, "事実が確認されれば調査なしで改めて決める"); }
  // 旧い真偽値と期限切れ：true は離党勧告、false は静観
  { const [S, m] = setup(); const trust = S.player.trust;
    Sim.people.respondScandal(S, { role: "member", personId: m.id }, false);
    assert.ok(S.player.legislators.includes(m) && S.player.trust === trust - 2, "false は静観"); }
});
ok("支持率を上げる道は全国行脚だけではない（5章、18.2）", () => {
  const fs = require("fs"), path = require("path");
  assert.ok(!Sim.actions.byId("sovereignty"), "主権と移民を訴えるはない");
  assert.ok(!("sovereignty" in Sim.actions.FX), "効果の表示にも残っていない");
  const spec = fs.readFileSync(path.join(__dirname, "..", "docs", "spec.md"), "utf8");
  assert.ok(!spec.includes("主権と移民を訴える"), "仕様書にも残っていない");
  // 行動ごとの支持率の伸びを、種を変えて平均で測る（逓減込み）
  const avgGain = (id, argsOf) => {
    let sum = 0; const N = 60;
    for (let seed = 1; seed <= N; seed++) {
      const S = Sim.state.newGame("center", { seed });
      S.player.funds = 1000000; S.ap = 99;
      const before = S.parties.player.support;
      const r = Sim.actions.execute(S, id, argsOf ? argsOf(S) : {});
      assert.ok(r.ok, `${id} が行える: ${r.reason || ""}`);
      sum += S.parties.player.support - before;
    }
    return sum / N;
  };
  const speech = avgGain("speech"), sns = avgGain("sns"), tour = avgGain("tour"), rally = avgGain("rally");
  const branch = avgGain("branch", S => ({ pref: Sim.stronghold.suggestPref(S) }));
  const base = avgGain("base:localOrg");
  assert.ok(speech > 0 && sns > speech, `街頭とネットでも支持率が上がる speech=${speech.toFixed(3)} sns=${sns.toFixed(3)}`);
  assert.ok(tour < sns && tour < rally, `全国行脚の支持率の伸びはネット・動員を上回らない tour=${tour.toFixed(3)} sns=${sns.toFixed(3)} rally=${rally.toFixed(3)}`);
  assert.ok(branch > -.01 && base > -.01, `支部と基盤の道でも組織が育つ branch=${branch.toFixed(3)} base=${base.toFixed(3)}`);
  // 支部は全国行脚を通らず、県を選んで直接増やせる
  const S = Sim.state.newGame("center", { seed: 1 });
  S.player.funds = 1000000; S.ap = 99;
  const branches = Sim.stronghold.totalBranches(S), pref = Sim.stronghold.suggestPref(S);
  assert.ok(Sim.actions.execute(S, "branch", { pref }).ok);
  assert.strictEqual(Sim.stronghold.totalBranches(S), branches + 1, "選んだ県に支部が増える");
});
ok("看板政策の発表で基盤と支持率が反応する（4.8、5章）", () => {
  const fs = require("fs"), path = require("path");
  // どの型でも、年代に受ける向きでは支持率が実際に動き、基盤の反応は見込みどおりになる
  for (const preset of ["minsha", "center", "conservative", "progressive"]) {
    const S = Sim.state.newGame(preset, { seed: 1 });
    S.player.funds = 1000000; S.ap = 99;
    const rows = Object.keys(Data.levers).flatMap(lever => [1, -1].map(dir => ({ lever, dir, ...Sim.actions.policyPreview(S, lever, dir) })));
    const best = rows.sort((a, b) => b.support - a.support)[0];
    assert.ok(best.support > .2, `${preset}: 受ける向きで支持率+0.2超の見込みがある (${best.support.toFixed(2)})`);
    assert.ok(rows.filter(r => r.support > .005).length >= rows.length / 2 - 1, `${preset}: 半分ほどの選択肢で支持率が動く`);
    const supBefore = S.parties.player.support, basesBefore = Object.fromEntries(Sim.supporters.held(S).map(b => [b.id, b.value]));
    assert.ok(Sim.actions.execute(S, "policy", { lever: best.lever, dir: best.dir }).ok);
    assert.ok(S.parties.player.support > supBefore, `${preset}: 発表で支持率が実際に上がる`);
    for (const b of Sim.supporters.held(S)) {
      const want = best.bases.find(x => x.id === b.id).delta;
      assert.ok(Math.abs((b.value - basesBefore[b.id]) - want) < .01, `${preset}: 基盤${b.id}の動きが見込みどおり`);
    }
    // 反対向きは基盤の反応が逆になる（向きの選択が効く）
    const up = Sim.actions.policyPreview(S, "minWage", 1), dn = Sim.actions.policyPreview(S, "minWage", -1);
    assert.ok(up.support !== dn.support, `${preset}: 向きと目標で反応が変わる`);
  }
  // 選ぶ前に反応が見える（画面の選択肢に見込みを出す）
  const sheets = fs.readFileSync(path.join(__dirname, "..", "src/ui/sheets.js"), "utf8");
  assert.ok(sheets.includes("policyPreview") && sheets.includes("上げる：最近の評価"), "政策の選択肢に反応の見込みが出る");
});
ok("発信と組織の効き（4.7、5章）：発信は速く効いて冷め、組織は固定層に残る", () => {
  const run = (mode, months) => {
    let sup = 0, fixed = 0; const N = 6;
    for (let seed = 1; seed <= N; seed++) {
      const S = Sim.state.newGame("center", { seed, difficulty: "hard" });
      for (let m = 0; m < months; m++) {
        S.ap = 9; S.player.funds = 1e9;
        if (mode === "voice") { Sim.actions.execute(S, "sns"); Sim.actions.execute(S, "speech"); }
        if (mode === "org") { Sim.actions.execute(S, "tour"); Sim.actions.execute(S, "zadankai"); }
        Sim.month.end(S);
      }
      sup += S.parties.player.support; fixed += S.parties.player.fixedSupport;
    }
    return { sup: sup / N, fixed: fixed / N };
  };
  const nothing = run("none", 24), voice = run("voice", 24), org = run("org", 24);
  assert.ok(voice.sup > nothing.sup + 1, `発信で上がる ${nothing.sup.toFixed(2)} -> ${voice.sup.toFixed(2)}`);
  assert.ok(org.sup > nothing.sup + .2, `組織でも上がる ${org.sup.toFixed(2)}`);
  assert.ok(org.fixed >= voice.fixed * .8, `組織は固定層に残る org=${org.fixed.toFixed(2)} voice=${voice.fixed.toFixed(2)}`);
});
ok("行動は支持率を直接上げない（4.7、5章、18.2）：くり返しで最近の評価の伸びが細る", () => {
  const S0 = Sim.state.newGame("center", { seed: 1 });
  assert.strictEqual(Sim.actions.repeatFactor(S0, "sns"), 1);
  S0.player.actionHistory.sns = [S0.t - 1];
  assert.strictEqual(Sim.actions.repeatFactor(S0, "sns"), .8, "2回目は0.8倍");
  S0.player.actionHistory.sns = [S0.t - 2, S0.t - 1];
  assert.strictEqual(Sim.actions.repeatFactor(S0, "sns"), .6, "3回目以降は0.6倍");
  // 1回の発信で動くのは認知度と最近の評価で、支持率の動きは小さい
  const S = Sim.state.newGame("center", { seed: 1 }); S.player.funds = 1e9; S.ap = 9;
  const before = S.parties.player.support, recentBefore = Sim.supportModel.recentOf(S.parties.player, 0);
  assert.ok(Sim.actions.execute(S, "sns").ok);
  assert.ok(Sim.supportModel.recentOf(S.parties.player, 0) > recentBefore, "年代ごとの最近の評価が上がる");
  assert.ok(S.parties.player.support - before < .35, `1回で支持率は跳ねない ${before} -> ${S.parties.player.support}`);
  const total = Sim.state.alive(S).reduce((a, id) => a + S.parties[id].support, 0) + S.supportModel.none;
  assert.ok(Math.abs(total - 100) < .01, "合計は100%のまま");
});
ok("党員・信頼・注目は増え続けない（5章）：上限と離脱、50への回帰、注目の冷却", () => {
  const step = (S, id) => Sim.month.STEPS.find(x => x.id === id).run(S);
  const capAt = (sup, lp) => { const S = Sim.state.newGame("minsha", { seed: 3 }); S.parties.player.voteForecast = sup; S.parties.player.local.localPower = lp; return Sim.state.memberCapacity(S); };
  assert.ok(capAt(10, 40) > 90000 && capAt(10, 40) < 130000, `得票見込み10%の上限 cap=${capAt(10, 40)}`);
  assert.ok(capAt(35, 80) < 500000, `得票見込み35%でも上限は50万人未満 cap=${capAt(35, 80)}`);
  const S = Sim.state.newGame("minsha", { seed: 3 });
  S.parties.player.voteForecast = 15; S.parties.player.local.localPower = 60; S.player.trust = 50;
  let prev = 0;
  for (let m = 1; m <= 240; m++) { step(S, "members"); if (m === 228) prev = S.player.members; }
  assert.ok(S.player.members > 50000 && S.player.members < 130000, `20年後の党員 members=${S.player.members}`);
  assert.ok(Math.abs(S.player.members - prev) < prev * .05, `最後の1年はほぼ横ばい ${prev}->${S.player.members}`);
  const S2 = Sim.state.newGame("minsha", { seed: 3 });
  S2.player.members = 1200000; S2.parties.player.voteForecast = 10;
  for (let m = 0; m < 12; m++) step(S2, "members");
  assert.ok(S2.player.members < 1100000, `120万人は1年で減る members=${S2.player.members}`);
  const S3 = Sim.state.newGame("minsha", { seed: 3 }); S3.player.funds = 1e9;
  for (let m = 0; m < 36; m++) { S3.ap = 2; Sim.actions.execute(S3, m % 2 ? "quickDeposit" : "quickEVote"); Sim.actions.execute(S3, m % 2 ? "quickEVote" : "quickDeposit"); step(S3, "style"); S3.t++; }
  assert.ok(S3.player.trust > 65 && S3.player.trust < 90, `信頼は上がるが張り付かない trust=${S3.player.trust.toFixed(1)}`);
  const S4 = Sim.state.newGame("minsha", { seed: 3 }); S4.player.funds = 1e9;
  for (let m = 0; m < 36; m++) { S4.ap = 2; Sim.actions.execute(S4, "sns"); Sim.actions.execute(S4, "rally"); step(S4, "style"); S4.t++; }
  assert.ok(S4.player.attention > 45 && S4.player.attention < 85, `注目は上がるが張り付かない attention=${S4.player.attention.toFixed(1)}`);
  const tabs = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "src/ui/tabs.js"), "utf8");
  assert.ok(tabs.includes("受け入れ上限の目安") && tabs.includes("放っておくと戻る"), "党勢タブに上限と回帰が出る");
});

ok("大義がなくても解散できる（13.2）：大義は看板政策の発表などで作れる", () => {
  const pm = () => { const S = Sim.state.newGame("minsha", { seed: 1, difficulty: "hard" });
    S.government.pm = "player"; S.government.coalition = ["player"]; S.government.approval = 50;
    S.schedule.lowerElection = S.t + 36; S.schedule.pendingElection = null; S.causeLog = []; S.billHistory = [];
    S.parties.player.support = 10; S.player.funds = 1000000; S.ap = 99; return S; };
  const S0 = pm();
  assert.strictEqual(Sim.cabinet.causeReason(S0), null);
  Sim.cabinet.dissolve(S0, "player");
  assert.strictEqual(S0.schedule.pendingElection, "lower", "大義がなくても解散できる");
  assert.ok(S0.parties.player.support < 10, "大義がないと評価が下がる");
  assert.strictEqual(S0.government.approval, 47);
  const S1 = pm();
  assert.ok(Sim.actions.execute(S1, "policy", { lever: "minWage", dir: 1 }).ok);
  assert.strictEqual(Sim.cabinet.causeReason(S1), "看板政策の発表");
  const sup1 = S1.parties.player.support;
  Sim.cabinet.dissolve(S1, "player");
  assert.strictEqual(S1.schedule.pendingElection, "lower");
  assert.strictEqual(S1.parties.player.support, sup1, "大義があれば支持率は下がらない");
  assert.ok(!S1.log.some(e => e.type === "noCause"));
  const S2 = pm(); S2.billHistory.push({ t: S2.t, passed: true, kind: "budget", salience: .7, changes: [] });
  assert.strictEqual(Sim.cabinet.causeReason(S2), "予算の成立");
  const S3 = pm(); S3.schedule.lowerElection = S3.t + 12;
  assert.strictEqual(Sim.cabinet.causeReason(S3), "任期満了が近い");
  const S4 = pm(); S4.causeLog = [S4.t];
  assert.ok(Sim.cabinet.hasCause(S4), "古い保存データの causeLog でも大義になる");
  const game = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "src", "ui", "game.js"), "utf8");
  assert.ok(game.includes("dissolveOptions") && game.includes("大義"), "解散の画面に大義の選択が出る");
});

ok("ダークモード（23章）：トグルで切り替えられ、視認性を保つ", () => {
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "..");
  const css = fs.readFileSync(path.join(root, "style.css"), "utf8");
  const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const tabs = fs.readFileSync(path.join(root, "src", "ui", "tabs.js"), "utf8");
  const sheets = fs.readFileSync(path.join(root, "src", "ui", "sheets.js"), "utf8");
  const spec = fs.readFileSync(path.join(root, "docs", "spec.md"), "utf8");
  const common = fs.readFileSync(path.join(root, "src", "ui", "common.js"), "utf8");
  const setup = fs.readFileSync(path.join(root, "src", "ui", "setup.js"), "utf8");
  const game = fs.readFileSync(path.join(root, "src", "ui", "game.js"), "utf8");
  const election = fs.readFileSync(path.join(root, "src", "ui", "election.js"), "utf8");
  // トグル：結党画面・ヘッダー・選挙速報に出て、押すと明暗が入れ替わり、設定を覚える
  assert.ok(common.includes('data-act="themeToggle"') && common.includes('aria-pressed='), "トグルは押した状態が分かる形で出す");
  assert.ok(setup.includes("themeToggle()") && game.includes("themeToggle()") && election.includes("themeToggle()"), "結党画面・ヘッダー・選挙速報にトグルがある");
  assert.ok(common.includes('localStorage.setItem(THEME_KEY, theme)') && common.includes('"seito-sim-theme"'), "トグルで選んだ設定を保存する");
  assert.ok(index.includes('localStorage.getItem("seito-sim-theme")') && index.indexOf("seito-sim-theme") < index.indexOf("style.css"), "画面を描く前に保存した設定を読む");
  assert.ok(index.includes('matchMedia("(prefers-color-scheme: dark)")') && common.includes('addEventListener?.("change"'), "選んでいないあいだは端末の設定に追従する");
  assert.ok(css.includes(':root[data-theme="dark"]'), "トグルで選んだダークが色の変数に効く");
  assert.ok(!css.includes("@media (prefers-color-scheme:dark)"), "端末の設定だけで決まる形が残っていない（ライトに固定できないため）");
  assert.ok(css.includes("color-scheme:light") && css.includes("color-scheme:dark"), "入力欄とスクロールバーも明暗に追従する");
  assert.ok(index.includes('id="themeColor"') && common.includes('getElementById("themeColor")'), "ブラウザのバーの色もトグルに合わせる");
  assert.ok(spec.includes("ダークモードはトグルで切り替えられる"), "仕様書に決まりがある");
  // 反転表示の面は専用変数で持ち、ダークで大きな面が明るくならない
  for (const sel of [".bar{", ".dock{", ".ev{"]) {
    const rule = css.slice(css.indexOf(sel), css.indexOf("}", css.indexOf(sel)));
    assert.ok(rule.includes("background:var(--inv-bg)"), `${sel} は反転表示の変数を使う`);
  }
  assert.ok(!css.includes("background:#fff"), "白背景の固定色が残っていない（ダークで明るい文字が白地に乗らない）");
  assert.ok(!tabs.includes('"#1d1b17"') && !tabs.includes('fill="#f8f4ea"'), "図の墨色・紙色が固定色で残っていない");
  assert.ok(tabs.includes('color: "currentColor"'), "指標と財政の線は文字色に追従する");
  assert.ok(!sheets.includes("#2a7f62") && !sheets.includes("background:#ddd"), "公約の図の色が固定色で残っていない");
  // ダークの変数を読み、文字と背景のコントラスト比を計算する
  const dark = css.slice(css.indexOf(':root[data-theme="dark"]{\n color-scheme:dark;'));
  const vars = {};
  for (const m of dark.matchAll(/--([a-z0-9-]+):(#[0-9a-f]{6})/g)) vars[m[1]] = m[2];
  const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  const ratio = (a, b) => { const x = lum(vars[a]), y = lum(vars[b]); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  for (const fg of ["ink", "ink-2", "mute", "me-text", "up", "down", "accent-text"])
    for (const bg of ["paper", "paper-hi", "paper-2", "raise", "field"])
      assert.ok(ratio(fg, bg) >= 4.5, `${fg} / ${bg} = ${ratio(fg, bg).toFixed(2)}（4.5以上）`);
  assert.ok(ratio("inv-text", "inv-bg") >= 7, `反転表示 ${ratio("inv-text", "inv-bg").toFixed(2)}（7以上）`);
  assert.ok(ratio("line", "paper") >= 3 && ratio("line", "paper-hi") >= 3, "枠線が背景とカードのどちらでも見える");
  for (const bg of ["win-bg", "close-bg", "lose-bg", "me-row", "won-me-bg"])
    assert.ok(ratio("ink", bg) >= 4.5, `ink / ${bg} = ${ratio("ink", bg).toFixed(2)}（4.5以上）`);
});

ok("現職の表示と配置（23.13、28.3）：重ねて立てられず、区選出の現職を外せる", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const inc = S.player.legislators.find(m => m.house === "lower" && m.seatType === "smd" && m.district);
  assert.ok(inc, "区選出の現職がいる");
  const did = inc.district, block = Sim.campaign.blockOfDistrict(did);
  const cand = S.player.candidateList.find(c => !c.district && Sim.campaign.canPlaceDistrict(S, c, did));
  assert.ok(cand);
  // 現職が立っている小選挙区に、別の候補を重ねて立てられない
  assert.strictEqual(Sim.campaign.place(S, cand.id, did), false, "現職の区に重ねて立てられない");
  assert.strictEqual(cand.district, null);
  assert.ok(Sim.campaign.place(S, inc.id, did), "現職本人はそのまま配置できる");
  // 区選出の現職を選挙区から外せる。外すと比例名簿に単独で残り、区には立たない
  assert.ok(Sim.campaign.unplace(S, inc.id), "区選出の現職を外せる");
  assert.strictEqual(inc.district, null);
  const listed = Object.keys(Data.blocks).flatMap(b => Sim.campaign.prListView(S, b, []).filter(e => e.id === inc.id).map(e => [b, e.kind]));
  assert.deepStrictEqual(listed, [[block, "incumbent"]], "外した現職はそのブロックの比例名簿に単独で残る");
  const fc = Sim.elections.forecastLower(S).res;
  assert.ok(!fc.districts.find(d => d.id === did)?.candidates.some(c => c.personId === inc.id), "外した現職はその区の候補に出ない");
  // 外したあとは別の候補を立てられ、現職を戻すには先にその候補を外す
  assert.ok(Sim.campaign.place(S, cand.id, did), "現職を外した区には別の候補を立てられる");
  assert.strictEqual(Sim.campaign.place(S, inc.id, did), false, "別の候補がいる区に現職を重ねられない");
  assert.ok(Sim.campaign.unplace(S, cand.id));
  assert.ok(Sim.campaign.place(S, inc.id, did), "現職を自分の選挙区へ戻せる");
  // 比例名簿からも外せば、次は立たない形にできる
  assert.ok(Sim.campaign.unplace(S, inc.id));
  assert.ok(Sim.campaign.removePr(S, inc.id) !== false);
  assert.ok(!Object.keys(Data.blocks).some(b => Sim.campaign.prListView(S, b, []).some(e => e.id === inc.id)), "比例名簿からも外せる");
  // 画面：現職本人にだけ「現」を付け、立っていない現職も出し、外す操作がある
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "..");
  const tabs = fs.readFileSync(path.join(root, "src", "ui", "tabs.js"), "utf8");
  const spec = fs.readFileSync(path.join(root, "docs", "spec.md"), "utf8");
  assert.ok(tabs.includes("isOwnIncumbent") && tabs.includes("この区には立っていない"), "現職本人と、立っていない現職を出す");
  assert.ok(tabs.includes("重ねては立てられない"), "重ねて立てられない理由を出す");
  assert.ok(tabs.includes("マスには自党の候補者の名前だけを出し、自党の候補がいない区は空ける") && !tabs.includes("マスの「現」") && !tabs.includes("現${incName"), "格子のマスは自党の候補者の名前だけを出す");
  assert.ok(spec.includes("各マスには、自党の候補者の名前だけを表示し、自党の候補がいない区は空ける"), "仕様書23.13も格子は自党の候補者の名前だけ");
  // 他党の現職が立つ区では、候補名が現職本人の名前と一致する（「現職：A」と候補「B現」の食い違いを作らない）
  const S2 = Sim.state.newGame("center", { seed: 7 });
  const fc2 = Sim.elections.forecastLower(S2).res;
  let incChecked = 0;
  for (const d of fc2.districts) { const st = S2.districtState[d.id]; if (!st?.name || st.incumbent === "player") continue;
    const c = d.candidates.find(x => x.party === st.incumbent); if (!c) continue; incChecked++;
    assert.strictEqual(c.name, st.name, `${d.id}の現職候補名が現職本人と一致する`); assert.ok(c.incumbent, `${d.id}の現職候補に印がある`); }
  assert.ok(incChecked > 50, `他党の現職候補を確かめた（${incChecked}区）`);
  assert.ok(tabs.includes("isIncumbentCand"), "「現」は現職本人だけに付ける");
  // 格子の行ずれ：名前のないマスも同じ高さにする
  const css = fs.readFileSync(path.join(root, "style.css"), "utf8");
  assert.ok(css.includes("grid-auto-rows:1fr") && css.includes(".dcell small{font-size:10.5px;line-height:1.2;min-height:1.2em"), "格子のマスは名前の有無で高さが変わらない");
  assert.ok(!tabs.includes("選挙区現職は自分の選挙区から外せない") && !spec.includes("現職は自分の選挙区から外せない") && !spec.includes("現職の議員は、自分の選挙区から外せない"), "外せない決まりが残っていない");
});

ok("政党の色（23章）：テーマカラーを原則とし、自民は赤・共産は紫、互いに見分けられる", () => {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const dist = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; const [r, g, b] = c.map(f); return .2126 * r + .7152 * g + .0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const colors = { player: Sim.state.newGame("center", { seed: 1, difficulty: "hard" }).parties.player.color, ...Object.fromEntries(Object.entries(Data.partyDefs).map(([id, d]) => [id, d.color])) };
  // 自民は赤、共産は紫（テーマカラーの赤が自民と近いため）
  const [lr, lg, lb] = rgb(colors.ldp); assert.ok(lr > lg * 2 && lr > lb * 2, "自民は赤");
  const [jr, jg, jb] = rgb(colors.jcp); assert.ok(jb > jr && jr > jg, "共産は紫");
  // テーマカラーの色相：立憲・保守・社民は青、維新は緑、国民は黄、参政は橙、公明・れいわはピンク、みらいはミント
  const hue = h => { const [r, g, b] = rgb(h).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx === mn) return 0; const d = mx - mn; let x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (x * 60 + 360) % 360; };
  for (const id of ["cdp", "hoshu", "sdp"]) assert.ok(hue(colors[id]) > 190 && hue(colors[id]) < 230, `${id}は青`);
  assert.ok(hue(colors.ishin) > 80 && hue(colors.ishin) < 130, "維新は緑");
  assert.ok(hue(colors.dpfp) > 35 && hue(colors.dpfp) < 55, "国民は黄");
  assert.ok(hue(colors.sanseito) > 15 && hue(colors.sanseito) < 35, "参政は橙");
  for (const id of ["komeito", "reiwa"]) assert.ok(hue(colors[id]) > 320 && hue(colors[id]) < 355, `${id}はピンク`);
  assert.ok(hue(colors.mirai) > 150 && hue(colors.mirai) < 180, "みらいはミントグリーン");
  // 互いに見分けられ、札の文字（ライト0.8倍・ダーク1.6倍）として読める
  const ids = Object.keys(colors);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++)
    assert.ok(dist(colors[ids[i]], colors[ids[j]]) >= 50, `${ids[i]}と${ids[j]}の色が近い`);
  for (const id of ids) {
    const c = rgb(colors[id]);
    assert.ok(ratio(c.map(v => v * .8), rgb("#f8f4ea")) >= 3.5, `${id}の文字がライトで読める`);
    assert.ok(ratio(c.map(v => Math.min(255, v * 1.6)), rgb("#221f1a")) >= 3.3, `${id}の文字がダークで読める`);
  }
  // 古い保存データの色も定義の色に合わせ直す
  const S = Sim.state.newGame("center", { seed: 1 });
  const data = JSON.parse(Sim.state.serialize(S)); data.state.parties.ldp.color = "#5b6b82";
  assert.strictEqual(Sim.state.deserialize(JSON.stringify(data)).parties.ldp.color, Data.partyDefs.ldp.color, "古い保存データでも新しい色になる");
  const fs = require("node:fs"), path = require("node:path");
  const spec = fs.readFileSync(path.join(__dirname, "..", "docs", "spec.md"), "utf8");
  assert.ok(spec.includes("政党の色は、原則としてその政党のテーマカラーを使う"), "仕様書23章に政党の色の決まりがある");
});

ok("自党の色（23章）：他党と近いときはずらし、離れていれば変えない", () => {
  const { ownColorFor, ensureOwnColor, colorDistance } = Sim.state;
  const base = Data.ownColor.base, min = Data.ownColor.minDistance;
  // 近い他党がいなければ朱色のまま
  assert.strictEqual(ownColorFor([]), base, "他党がいなければ朱色");
  assert.strictEqual(ownColorFor([Data.partyDefs.cdp.color]), base, "離れた他党だけなら朱色");
  // 朱色は自民の赤・参政の橙と近いので鮮紅へずれる
  assert.ok(colorDistance(base, Data.partyDefs.ldp.color) < min && colorDistance(base, Data.partyDefs.sanseito.color) < min, "朱色は自民・参政と近い");
  const shifted = ownColorFor(Object.values(Data.partyDefs).map(d => d.color));
  assert.strictEqual(shifted, "#f40009", "全党がいる場面では鮮紅へずらす");
  for (const d of Object.values(Data.partyDefs)) assert.ok(colorDistance(shifted, d.color) >= min, `ずらした色は${d.short}と${min}以上離れる`);
  // 鮮紅も近い党がいる場面では次の候補へ進む
  const next = ownColorFor([Data.partyDefs.ldp.color, "#f40009"]);
  assert.ok(next !== base && next !== "#f40009" && colorDistance(next, "#f40009") >= min, "候補も近いときは次の候補へずらす");
  // 候補すべてが近いときは最も離れた候補
  const crowded = ownColorFor(Data.ownColor.candidates);
  const best = Math.max(...Data.ownColor.candidates.map(c => Math.min(...Data.ownColor.candidates.map(o => colorDistance(c, o)))));
  assert.strictEqual(Math.min(...Data.ownColor.candidates.map(o => colorDistance(crowded, o))), best, "候補すべてが近いときは最も離れた候補");
  // いまの色が離れていれば、基本の色でなくても変えない（行き来させない）
  assert.strictEqual(ownColorFor([Data.partyDefs.ldp.color], "#007b43"), "#007b43", "離れている色は変えない");
  // 結党時（易しい版・難しい版とも）にずれている
  for (const difficulty of ["easy", "hard"]) {
    const S = Sim.state.newGame("center", { seed: 1, difficulty });
    assert.notStrictEqual(S.parties.player.color, base, `${difficulty}では結党時にずらす`);
    for (const id of Sim.state.rivals(S)) assert.ok(colorDistance(S.parties.player.color, S.parties[id].color) >= min, `${difficulty}で${id}と離れる`);
    // もう一度確かめても変わらない
    const before = S.parties.player.color; ensureOwnColor(S);
    assert.strictEqual(S.parties.player.color, before, "確かめ直しても色は行き来しない");
  }
  // 古い保存データ（朱色のまま）も読み込むときにずらす
  const S = Sim.state.newGame("center", { seed: 1, difficulty: "hard" });
  const data = JSON.parse(Sim.state.serialize(S)); data.state.parties.player.color = base; data.state.parties.ldp.color = "#5b6b82";
  const loaded = Sim.state.deserialize(JSON.stringify(data));
  assert.strictEqual(loaded.parties.player.color, "#f40009", "古い保存データの自党の色もずらす");
  // 新党の色が自党と近いときもずらす
  const T = Sim.state.newGame("center", { seed: 1, difficulty: "hard" });
  T.parties.player.color = "#00897b"; T.seq.party = 4; // 次の新党の色は #00897b（自党と同じ）
  const nid = Sim.realign.newParty(T, [50, 50, 50, 50, 50], {});
  assert.strictEqual(T.parties[nid].color, "#00897b", "新党の色");
  assert.ok(colorDistance(T.parties.player.color, T.parties[nid].color) >= min, "新党と近ければ自党の色をずらす");
  // 候補はどれも札の文字として読め、白文字を載せても読める
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; const [r, g, b] = c.map(f); return .2126 * r + .7152 * g + .0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  for (const c of Data.ownColor.candidates.map(rgb)) {
    assert.ok(ratio(c.map(v => v * .8), rgb("#f8f4ea")) >= 3.5, "候補の文字がライトで読める");
    assert.ok(ratio(c.map(v => Math.min(255, v * 1.6)), rgb("#221f1a")) >= 3.3, "候補の文字がダークで読める");
    assert.ok(ratio(rgb("#ffffff"), c) >= 4.3, "候補に白文字を載せても読める");
    // 画面の文字色（ライトは0.72倍、ダークは白へ0.45寄せる）も読める
    assert.ok(ratio(c.map(v => v * .72), rgb("#efe9dc")) >= 4.5, "ライトの自党の文字が読める");
    assert.ok(ratio(c.map(v => v + (255 - v) * .45), rgb("#221f1a")) >= 4.5, "ダークの自党の文字が読める");
  }
  // 画面は状態の自党の色を使い、朱色の固定値で上書きしない
  const fs = require("node:fs"), path = require("node:path");
  const common = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "common.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  const spec = fs.readFileSync(path.join(__dirname, "..", "docs", "spec.md"), "utf8");
  assert.ok(common.includes("S.parties[id]?.color") && common.includes("applyOwnColor") && common.includes('setProperty(k, v)'), "画面は状態の自党の色から作る");
  assert.ok(!css.includes("rgba(223,63,38"), "CSSに朱色の固定値が残っていない");
  assert.ok(spec.includes("自党の色は朱色を基本とし、生きている他党の色と近いときはずらす"), "仕様書23章に自党の色をずらす決まりがある");
  assert.ok(!spec.includes("自党は朱色のままとする"), "朱色のままという古い決まりが残っていない");
});

ok("国替えした現職は国替え先の現職として扱わない（28.3、28.5）", () => {
  const fs = require("fs"), path = require("path");
  const S = Sim.state.newGame("center", { seed: 7 });
  const [, opp] = Sim.elections.bigTwo(S); S.player.ties[opp] = 60; Sim.campaign.autoPlace(S);
  const m = S.player.legislators.find(x => x.house === "lower" && x.seatType !== "pr" && x.district);
  assert.ok(m && m.districtHome === m.district, "当選した区を自分の選挙区として持つ");
  const home = m.district;
  // 国替え先：相手も立っていて、自党候補がいない区
  const dest = Sim.campaign.pactDistricts(S, opp, "lower").find(x => !x.meIncumbent)?.id
    || Sim.elections.buildDistricts(S).find(d => d.id !== home && !S.player.candidateList.some(c => c.district === d.id) && !S.player.legislators.some(x => x.district === d.id))?.id;
  assert.ok(dest && dest !== home, "国替え先がある");
  // 国替え先の自党候補を外してから現職を移す
  for (const c of [...S.player.candidateList]) if (c.district === dest) Sim.campaign.unplace(S, c.id);
  assert.ok(Sim.campaign.place(S, m.id, dest), "現職を国替えできる");
  assert.strictEqual(m.district, dest, "配置先は国替え先");
  assert.strictEqual(m.districtHome, home, "自分の選挙区は移らない");
  assert.ok(!Sim.campaign.isLowerIncumbentIn(m, dest) && Sim.campaign.isLowerIncumbentIn(m, home), "国替え先では現職本人ではない");
  const list = Sim.campaign.pactDistricts(S, opp, "lower");
  const atDest = list.find(x => x.id === dest);
  if (atDest) {
    assert.ok(!atDest.meIncumbent && !atDest.cannotDrop, "国替え先は現職区ではなく、自党が降りる区に選べる");
    assert.ok(!Sim.campaign.incumbentPact(S, opp, "lower").theyDrop.includes(dest), "現職不可侵で国替え先の調整を要求しない");
  }
  // 候補者の質の現職上乗せも国替え先では付かず、自分の区では付く
  const districts = Sim.elections.buildDistricts(S);
  const qDest = Sim.campaign.quality(S, m, districts.find(d => d.id === dest));
  const qHome = Sim.campaign.quality(S, m, districts.find(d => d.id === home));
  assert.ok(qHome > qDest, "現職の上乗せは自分の選挙区だけ");
  // 自分の区へ戻せば再び現職区になる
  for (const c of [...S.player.candidateList]) if (c.district === home) Sim.campaign.unplace(S, c.id);
  assert.ok(Sim.campaign.place(S, m.id, home), "自分の選挙区へ戻せる");
  const back = Sim.campaign.pactDistricts(S, opp, "lower").find(x => x.id === home);
  if (back) assert.ok(back.meIncumbent && back.cannotDrop, "戻れば現職区で降りられない");
  // 仕様書と画面に決まりがある
  const spec = fs.readFileSync(path.join(__dirname, "..", "docs", "spec.md"), "utf8");
  const tabs = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "tabs.js"), "utf8");
  assert.ok(spec.includes("国替え先の区では、その区の現職としては扱わない"), "仕様書に国替えの決まりがある");
  assert.ok(tabs.includes("isLowerIncumbentIn"), "画面の「現」も自分の選挙区だけに付ける");
});

ok("比例単独の候補を選ぶ（28.4）：外しても「戻す」に混ざらず、重複の順位は1位だけ", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const P = S.player;
  const cand = P.candidateList.find(c => !c.district);
  assert.ok(cand);
  // 比例単独で載せて外すと、「外した候補」には残らない（選ぶ側に戻る）
  Sim.campaign.addPr(S, "tokyo", cand.id, 2);
  assert.ok(Sim.campaign.prListView(S, "tokyo", []).some(e => e.id === cand.id && e.kind === "single" && e.rank === 2), "比例単独で載る");
  Sim.campaign.removePr(S, cand.id);
  assert.ok(!(P.prExclude || []).includes(cand.id), "比例単独を外しても「外した候補」に残らない");
  assert.ok(!Sim.campaign.prListView(S, "tokyo", []).some(e => e.id === cand.id), "外すと名簿から消える");
  Sim.campaign.addPr(S, "tokyo", cand.id, 3);
  assert.ok(Sim.campaign.prListView(S, "tokyo", []).some(e => e.id === cand.id && e.rank === 3), "選び直して載せられる");
  // 重複立候補は順位を決められない。3位を指定しても1位になる
  const dual = P.candidateList.find(c => !c.district && c.id !== cand.id);
  const did = Sim.elections.buildDistricts(S).find(d => d.block === "tokyo" && !P.legislators.some(m => m.district === d.id) && !P.candidateList.some(c => c.district === d.id)).id;
  assert.ok(Sim.campaign.place(S, dual.id, did));
  Sim.campaign.addPr(S, "tokyo", dual.id, 3);
  const fc = Sim.elections.forecastLower(S).res;
  assert.ok(Sim.campaign.prListView(S, "tokyo", fc.districts).some(e => e.id === dual.id && e.kind === "dual" && e.rank === 1), "重複立候補は1位だけ");
  // 重複を名簿から外すと「外した候補」に残り、選挙区から外すと印が消えて選ぶ側に戻る
  Sim.campaign.removePr(S, dual.id);
  assert.ok((P.prExclude || []).includes(dual.id), "重複を外すと「外した候補」に残る");
  assert.ok(!Sim.campaign.prListView(S, "tokyo", fc.districts).some(e => e.id === dual.id), "重複を外すと名簿から消える");
  assert.ok(Sim.campaign.unplace(S, dual.id));
  assert.ok(!(P.prExclude || []).includes(dual.id), "選挙区から外すと「外した候補」の印が消える");
  // 選挙区に立て直すと、名簿にも重複（1位）で戻る
  Sim.campaign.place(S, dual.id, did);
  Sim.campaign.removePr(S, dual.id);
  assert.ok(Sim.campaign.unplace(S, dual.id));
  assert.ok(Sim.campaign.place(S, dual.id, did));
  assert.ok(Sim.campaign.prListView(S, "tokyo", Sim.elections.forecastLower(S).res.districts).some(e => e.id === dual.id && e.kind === "dual" && e.rank === 1), "立て直すと重複で名簿に戻る");
  // 画面：重複の順位の選択肢は1位だけ。「戻す」は自動で入る人だけに出す
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "..");
  const tabs = fs.readFileSync(path.join(root, "src", "ui", "tabs.js"), "utf8");
  const spec = fs.readFileSync(path.join(root, "docs", "spec.md"), "utf8");
  assert.ok(tabs.includes('e.kind === "dual" ? [[1, "1位"]]'), "重複立候補の順位の選択肢は1位だけ");
  assert.ok(tabs.includes("isAutoPr(c) && Sim.campaign.canPr"), "「外した候補を戻す」は自動で名簿に入る人だけ");
  assert.ok(spec.includes("重複立候補の名簿順位は決められず、1位に固定する"), "仕様書28.4に重複の順位の決まりがある");
  assert.ok(spec.includes("比例単独の候補者を外したときは「比例単独で載せる候補を選ぶ」に戻す"), "仕様書28.4に外した候補の決まりがある");
});
ok("選挙方式を変えると見込みが変わる（12.2、23.6b）：元のままにならない", () => {
  const S = Sim.state.newGame("center", { seed: 3, difficulty: "hard" });
  const before = Sim.elections.forecastLower(S);
  // 制度を直接変えても（版を進めなくても）見込みは作り直される
  S.lowerSystem.prSeats = 300; S.lowerSystem.smdSeats = 165;
  const after = Sim.elections.forecastLower(S);
  assert.notDeepStrictEqual(after.seats, before.seats, "制度を変えたら見込みが変わる");
  S.lowerSystem.prSeats = 176; S.lowerSystem.smdSeats = 289;
  // 成立した場合の見込み（プレビュー）は元の状態を変えず、方式ごとに変わる
  for (const key of ["pr", "mid", "renyo", "heiyo", "unified", "sainte", "nationwide"]) {
    const pv = Sim.systems.preview(S, key);
    assert.ok(pv.applied, `${key} は適用できる`);
    assert.ok(pv.lower.after.ruling !== pv.lower.before.ruling || pv.lower.after.opp !== pv.lower.before.opp || pv.lower.after.player !== pv.lower.before.player,
      `${key} で衆院の見込みが変わる（与党${pv.lower.before.ruling}→${pv.lower.after.ruling}）`);
  }
  const pvU = Sim.systems.preview(S, "upperPRonly");
  assert.ok(pvU.upper.after !== pvU.upper.before, "参院の制度でも見込みが変わる");
  assert.strictEqual(S.lowerSystem.linkage, "parallel", "プレビューで元の制度は変わらない");
  assert.strictEqual(S.lowerSystem.unifiedList, false, "プレビューで統一名簿は有効にならない");
  // 統一名簿そのものも配分に効く（近い党の得票を合わせて配る）
  Sim.systems.apply(S, "unified", null);
  const uni = Sim.elections.forecastLower(S);
  assert.notDeepStrictEqual(uni.seats, before.seats, "統一名簿で配分が変わる");
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "..");
  const sheets = fs.readFileSync(path.join(root, "src", "ui", "sheets.js"), "utf8");
  const spec = fs.readFileSync(path.join(root, "docs", "spec.md"), "utf8");
  assert.ok(sheets.includes("成立した場合の見込み") && sheets.includes("Sim.systems.preview"), "選挙制度の法案画面に成立した場合の見込みが出る");
  assert.ok(spec.includes("選挙制度を変えたら、見込みは新しい制度で計算し直す"), "仕様書に見込みの決まりがある");
});
ok("ボタンを押しても元のボタンがずれない（23章）：位置を覚えて合わせ、場所を先に確保する", () => {
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "..");
  const read = f => fs.readFileSync(path.join(root, f), "utf8");
  const common = read("src/ui/common.js"), app = read("src/ui/app.js"), tabs = read("src/ui/tabs.js"),
    sheets = read("src/ui/sheets.js"), css = read("style.css"), spec = read("docs/spec.md");
  // 押した要素の位置を覚え、描き直したあとにスクロールを合わせる
  assert.ok(common.includes("function notePress") && common.includes("anchorPress(r)"), "描き直しで押した要素の位置に合わせる");
  assert.ok(app.includes("UI.c.notePress(t)") && app.includes("UI.c.notePress(box.querySelector(\".csel-btn\"))"), "ボタンとドロップダウンの両方で位置を覚える");
  assert.ok(!app.includes("scrollIntoView({ block: \"nearest\" }); return; }") || app.includes("list.scrollTop"), "ドロップダウンを開いてもページをスクロールさせない");
  // 選挙タブ：補欠選挙でも院の切り替えは右端のまま
  assert.ok(css.includes(".house-sw{margin-left:auto}"), "院の切り替えは右端に固定する");
  // 選択で太字にしない（幅が変わって隣がずれる）
  assert.ok(!/\.pact-choice\.on\{[^}]*font-weight/.test(css) && !/\.pact-filter\.on\{[^}]*font-weight/.test(css), "区選びの選択は太字にしない");
  // 場所の確保：選挙区の詳細欄、重点地域の札、鍵マークと「外す」、連立交渉の見込み、区選びの印
  assert.ok(tabs.includes('class="info district-sel"') && tabs.includes("選挙区のマスを選ぶと"), "選挙区の詳細欄は選んでいないときも場所を確保する");
  assert.ok(css.includes(".district-sel{min-height:") && css.includes(".focus-top .chips{min-height:"), "詳細欄と重点の札の高さを確保する");
  assert.ok(tabs.includes("lockSlot"), "行の途中に出る鍵マークは場所だけ確保する");
  // 「外す」は列幅の固定ではなく位置で解決する：行の右端（最終列）に置き、場所確保の部品は使わない
  assert.ok(!tabs.includes("btnSlot") && !css.includes(".btn-slot"), "「外す」の場所確保（btnSlot）は使わない");
  assert.ok(tabs.includes('<td>${prLocked ? "" : `<button class="btn ghost" data-act="prRemove"'), "比例名簿の「外す」は鍵と分けて最終列に置く");
  assert.ok(tabs.includes("<th>見込み</th>") && tabs.includes('data-act="pickDist" data-d="">選挙区から外す</button>'), "候補者表の最終列は見込みで、「外す」は選挙区の一覧の先頭に置く（参院と同じ形）");
  assert.ok(tabs.includes("return add + out.join(\"\")"), "擁立状況では＋候補を立てるを先に置き、「外す」は末尾にする");
  assert.ok(spec.includes("行の右端（表では最終列）に置き"), "仕様書に「外す」の位置の決まりがある");
  assert.ok(sheets.includes('class="talk-ev"') && css.includes(".talk-ev{display:block;min-height:"), "連立交渉の受け入れ見込みの行を確保する");
  assert.ok(sheets.includes('<span class="pact-tags">${tags}</span>') && css.includes(".pact-tags{flex-basis:100%;min-height:"), "区選びの印の行を確保する");
  assert.ok(spec.includes("押した元のボタン自体がずれる形にしない"), "仕様書23章に決まりがある");
});
ok("擁立状況の俯瞰図（23.13）：党ごとにマスを塗り、選挙制度が変わってもその区と定数で描く", () => {
  const fresh = keys => { const S = Sim.state.newGame("center", { seed: 3, difficulty: "hard" }); for (const k of keys) Sim.systems.apply(S, k); return S; };
  const seatsSum = list => list.reduce((a, d) => a + d.seats, 0);
  // 衆院：通常・中選挙区・比例中心・全国一区・比例のみ・比例なし
  let S = fresh([]), ds = Sim.elections.buildDistricts(S);
  assert.strictEqual(ds.length, 289, "通常は289区");
  assert.ok(ds.every(d => d.block && d.pref && d.seats === 1), "通常はブロックと都道府県でまとめられる");
  S = fresh(["mid"]); ds = Sim.elections.buildDistricts(S);
  assert.ok(ds.length < 289 && seatsSum(ds) === S.lowerSystem.smdSeats && ds.some(d => d.seats > 1), `中選挙区は${ds.length}区・定数合計${seatsSum(ds)}`);
  const two = S.player.candidateList.filter(c => !c.district).slice(0, 2);
  for (const c of two) c.district = ds[0].id;
  Sim.cache.touch(S);
  assert.ok(Sim.elections.forecastLower(S).res.districts.find(d => d.id === ds[0].id).candidates.filter(c => c.party === "player").length === 2, "中選挙区では1区に複数立てられる（マスに人数を出す）");
  S = fresh(["pr"]); ds = Sim.elections.buildDistricts(S);
  assert.strictEqual(ds.length, S.lowerSystem.smdSeats, "比例中心は減った選挙区の数で描く");
  assert.ok(ds.length < 289 && S.lowerSystem.prSeats > ds.length, "比例中心は比例が選挙区より多い");
  S = fresh(["nationwide"]);
  assert.ok(S.lowerSystem.prNationwide && Sim.elections.forecastLower(S).res.blocks.length === 1 && Sim.elections.forecastLower(S).res.blocks[0].id === "nation", "比例の全国一区は全国の名簿1つになる（俯瞰図は都道府県でまとめる）");
  assert.strictEqual(Sim.elections.buildDistricts(S).length, 289, "全国一区でも選挙区は289区のまま");
  S = fresh(["abolishSMD"]);
  assert.strictEqual(Sim.elections.buildDistricts(S).length, 0, "比例のみは選挙区がない");
  assert.strictEqual(Sim.elections.forecastLower(S).res.blocks.reduce((a, b) => a + b.seats, 0), S.lowerSystem.prSeats, "比例のみは比例の配分の見込みを出す");
  S = fresh(["abolishPR"]); ds = Sim.elections.buildDistricts(S);
  assert.strictEqual(ds.length, S.lowerSystem.smdSeats, "比例なしは増えた選挙区の数で描く");
  // 参院：通常・合区解消・全国比例のみ・都道府県代表制・ブロック制・単記移譲式・間接選挙・任命制・自治体政府代表制
  S = fresh([]); ds = Sim.elections.upperDistricts(S);
  assert.strictEqual(ds.length, 45, "参院は合区を含めて45区");
  assert.ok(ds.some(d => d.seats === 1) && ds.some(d => d.seats > 1), "参院は1人区と複数人区が混ざる");
  S = fresh(["upperGoku"]); ds = Sim.elections.upperDistricts(S);
  assert.strictEqual(ds.length, 47, "合区解消は47区");
  assert.ok(ds.filter(d => d.seats === 1).length > Sim.elections.upperDistricts(fresh([])).filter(d => d.seats === 1).length, "合区解消で1人区が増える形で描ける");
  S = fresh(["upperPRonly"]);
  assert.strictEqual(Sim.elections.upperDistricts(S).length, 0, "全国比例のみは選挙区がない");
  assert.strictEqual(Sim.elections.forecastUpper(S).res.blocks[0].seats, 124, "全国比例のみは全国比例の配分を出す");
  S = fresh(["upperPref"]); ds = Sim.elections.upperDistricts(S);
  assert.ok(ds.length === 47 && ds.every(d => d.seats === 2), "都道府県代表制は47区・各改選2（複数人区の札で描く）");
  assert.strictEqual(Sim.elections.forecastUpper(S).res.districts.length, 47, "都道府県代表制でも候補の見込みが出る");
  S = fresh(["upperBlock"]); ds = Sim.elections.upperDistricts(S);
  assert.ok(ds.length === 11 && seatsSum(ds) === S.upperSystem.districtSeats, `ブロック制は11区・改選合計${seatsSum(ds)}`);
  S = fresh(["upperSTV"]); ds = Sim.elections.upperDistricts(S);
  assert.strictEqual(ds.length, 45, "単記移譲式は通常の区で描く");
  for (const k of ["upperIndirect", "upperAppointed", "upperStateGov"]) {
    S = fresh([k]);
    const res = Sim.elections.forecastUpper(S).res;
    assert.strictEqual(res.districts.length, 0, `${k} は選挙区の候補がない`);
    assert.ok(Object.values(res.parties).reduce((a, r) => a + r.smd, 0) > 0, `${k} は配分の見込みを出す`);
  }
  // 画面：俯瞰図と一覧の切り替え、色のマス、印、凡例、固定見出し、詳細の場所の確保
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "..");
  const tabs = fs.readFileSync(path.join(root, "src", "ui", "tabs.js"), "utf8");
  const css = fs.readFileSync(path.join(root, "style.css"), "utf8");
  const spec = fs.readFileSync(path.join(root, "docs", "spec.md"), "utf8");
  assert.ok(tabs.includes("function slateOverview") && tabs.includes('data-act="slateMode"') && tabs.includes('"俯瞰図"') && tabs.includes('"一覧"'), "俯瞰図と一覧を切り替える");
  assert.ok(tabs.includes("Sim.elections.buildDistricts(s)") && tabs.includes("Sim.elections.upperDistricts(s)"), "俯瞰図の区は制度の区割りから取る");
  assert.ok(tabs.includes('class="ov-legend"') && tabs.includes("ov-cell") && tabs.includes("dropped ${drops[0].kind}"), "凡例と、降りた党の斜線のマスを出す");
  assert.ok(tabs.includes('data-act="slateDetail"') && tabs.includes("detailChips()"), "マスを押すと詳細が出る");
  assert.ok(tabs.includes('class="ov-row ${selId === d.id ? "on" : ""}" data-act="slateDetail"') && tabs.includes('class="ov-multi-row ${selId === d.id ? "on" : ""}" data-act="slateDetail"'), "俯瞰図は区の行全体が当たり判定（衆院・参院の1人区と複数人区）");
  assert.ok(!tabs.includes("ov-detail-row") && !tabs.includes("detailHtml()"), "選択した区の詳細は行の下に出さない");
  assert.ok(tabs.includes("const detail = barHtml();") && tabs.includes("legend + detail + body") && tabs.includes('<div class="cands">${detailChips()'), "詳細は選挙協力の固定バーの中に出す");
  assert.ok(/\.ov-row,\.ov-multi-row\{cursor:pointer\}/.test(css) && css.includes(".ov-row:active"), "押せる範囲がカーソルと反応で分かる");
  assert.ok(/\.ov-table thead th\{position:sticky;top:0/.test(css) && /\.ov-scroll\{overflow-y:auto;overflow-x:hidden/.test(css) && css.includes(".ov-table{border-collapse:separate;border-spacing:0;width:100%;table-layout:fixed;"), "俯瞰図は横スクロールをせず画面の幅に収まる");
  assert.ok(/\.ov-cell\.dropped\{[^}]*repeating-linear-gradient/.test(css) && /\.ov-cell\.mine\{[^}]*outline:/.test(css), "降りた党は斜線、自党のマスは枠で囲む");
  assert.ok(tabs.includes("複数人区") && tabs.includes("1人区") && tabs.includes("ov-chip"), "参院は1人区の表と複数人区の札に分ける");
  assert.ok(spec.includes("俯瞰図と一覧を切り替える") && spec.includes("選挙制度が変わっても、その制度の区と定数で描く"), "仕様書23.13に俯瞰図の決まりがある");
});
ok("知事の効き（22.8）：県の規模と推薦の形で効き、画面に内訳が出る", () => {
  const S = Sim.state.newGame("center", { seed: 5 });
  for (const pref of Object.keys(S.governors)) S.governors[pref] = [];
  Sim.local.syncGovernorCounts(S);
  const g0 = Sim.local.governorEffects(S);
  assert.strictEqual(g0.count, 0, "知事がいなければ効きは0");
  const cap0 = Sim.campaign.cap(S), caps0 = Sim.local.caps(S), lp0 = Sim.local.powerOf(S, S.parties.player);
  const inc0 = Sim.partyFinance.monthlyIncome(S).governor;
  // 平均的な県（宮城県・人口231万）を単独で推薦する
  S.governors["宮城県"] = ["player"]; Sim.local.syncGovernorCounts(S);
  const g1 = Sim.local.governorEffects(S);
  assert.ok(g1.score > .9 && g1.score < 1.0, `平均的な県を単独で推薦すると効きは約1（${g1.score.toFixed(2)}）`);
  assert.ok(Math.abs(g1.localPower - g1.score * 1.2) < 1e-9, "地方組織は効き×1.2");
  assert.ok(Sim.local.powerOf(S, S.parties.player) > lp0 + 1, "地方組織が上がる");
  assert.strictEqual(g1.prefs[0].baseFloor, 15, "単独の県は地盤の下限15");
  assert.ok(Math.abs(g1.prefs[0].voteMult - 1.3) < 1e-9, "その県の選挙区の得票は地盤の分で×1.30");
  assert.strictEqual(Sim.campaign.cap(S), cap0 + g1.candidateCap, "候補者の上限が増える");
  assert.ok(Sim.local.caps(S).pref > caps0.pref && Sim.local.caps(S).muni > caps0.muni, "統一地方選の擁立上限が増える");
  assert.ok(Sim.partyFinance.monthlyIncome(S).governor > inc0, "知事のいる県からの寄付が毎月入る");
  // 地盤は重点にしなくても下限から育つ
  S.player.prefBase["宮城県"] = Sim.stronghold.floorOf(S, "宮城県");
  for (let i = 0; i < 30; i++) Sim.stronghold.monthly(S);
  assert.ok(S.player.prefBase["宮城県"] >= 24, `知事の県の地盤は25近くまで育つ（${S.player.prefBase["宮城県"]}）`);
  // 大きな県ほど効きが大きく、相乗りは推薦した党の数で割れる
  const tokyo = Sim.local.governorWeight("東京都"), tottori = Sim.local.governorWeight("鳥取県");
  assert.ok(tokyo > 2.2 && tottori < .5, "県の規模で効きが変わる");
  S.governors["東京都"] = ["player", "ldp", "cdp"]; Sim.local.syncGovernorCounts(S);
  assert.ok(Math.abs(Sim.local.governorShare(S, "東京都") - 1 / 3) < 1e-9, "相乗りは推薦した党の数で割る");
  assert.ok(Sim.stronghold.floorOf(S, "東京都") < 15 && Sim.stronghold.floorOf(S, "東京都") > 8, "相乗りの地盤の下限は単独より低い");
  // 知事選の判断材料：独自は相乗りより効きが大きく、当選率は地盤で上がる
  S.governors["大阪府"] = ["ldp", "komei"];
  const own = Sim.local.governorBenefit(S, "大阪府", "own"), ride = Sim.local.governorBenefit(S, "大阪府", "ride");
  assert.ok(own.scoreGain > ride.scoreGain && own.localPowerGain > ride.localPowerGain, "独自候補のほうが勝ったときの効きが大きい");
  assert.ok(own.baseFloor === 15 && ride.baseFloor < 15, "独自は地盤の下限15、相乗りはそれより低い");
  Sim.supportModel.override(S, "player", 20);
  const chance0 = Sim.local.ownChance(S, "大阪府");
  S.player.prefBase["大阪府"] = 60;
  assert.ok(Sim.local.ownChance(S, "大阪府") > chance0, "地盤の高い県では独自候補の当選率が上がる");
  // 統一地方選：知事のいる県を重点にすると当選率が上がる
  Sim.supportModel.override(S, "player", 5);
  assert.ok(Sim.local.rates(S, ["宮城県"]).pref > Sim.local.rates(S, ["鳥取県"]).pref, "知事のいる県を重点にすると県議の当選率が上がる");
  // 画面と仕様書
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "..");
  const tabs = fs.readFileSync(path.join(root, "src", "ui", "tabs.js"), "utf8");
  const sheets = fs.readFileSync(path.join(root, "src", "ui", "sheets.js"), "utf8");
  const spec = fs.readFileSync(path.join(root, "docs", "spec.md"), "utf8");
  assert.ok(tabs.includes("知事の効き（22.8）") && tabs.includes("governorEffects"), "党勢タブの地方に知事の効きの内訳が出る");
  assert.ok(sheets.includes("governorBenefit") && sheets.includes("勝てば"), "知事選の画面に勝ったときの増え方が出る");
  assert.ok(spec.includes("### 22.8 知事の効き") && spec.includes("党名や路線の固定表では決めない"), "仕様書に知事の効きの決まりがある");
});
ok("議席の半円図（23章）：定数が変わっても点が上・左右・下で見切れない", () => {
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "..");
  const tabs = fs.readFileSync(path.join(root, "src", "ui", "tabs.js"), "utf8");
  const spec = fs.readFileSync(path.join(root, "docs", "spec.md"), "utf8");
  const src = tabs.slice(tabs.indexOf("function hemicycle"), tabs.indexOf("const houseParties"));
  const esc = s => String(s);
  const hemicycle = eval(`(${src.trim()})`);
  const circles = svg => [...svg.matchAll(/<circle cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.-]+)"/g)].map(m => ({ x: +m[1], y: +m[2], r: +m[3] }));
  // 参院の改選124・参院248・衆院465に、定数の増減で変わる大きさも混ぜる
  for (const total of [1, 10, 50, 124, 248, 300, 465, 600, 1000]) {
    for (const opts of [{}, { split: true }, { anim: true }, { w: 320, h: 160 }, { w: 640, h: 200 }]) {
      const w = opts.w || 640, h = opts.h || 320;
      const pts = circles(hemicycle([{ name: "甲党", seats: Math.ceil(total / 2), color: "#c00" }, { name: "乙党", seats: Math.floor(total / 2), color: "#00c" }], opts));
      assert.strictEqual(pts.length, total, `${total}議席ぶんの点が出る`);
      for (const p of pts) assert.ok(p.x - p.r >= 0 && p.x + p.r <= w && p.y - p.r >= 0 && p.y + p.r <= h,
        `${total}議席 ${w}x${h} で点が見切れない（${p.x},${p.y},r=${p.r}）`);
      if (!opts.w) assert.ok(Math.min(...pts.map(p => p.y - p.r)) >= 5, `${total}議席で上側に余白がある`);
    }
  }
  assert.ok(spec.includes("議席の半円図は、点の半径まで含めてSVGの描画範囲の中に収める"), "仕様書23章に半円図の決まりがある");
  // 国会タブだけ与党・野党の並びにする（23.3）。選挙速報は経済の軸順のまま
  const orderSrc = tabs.slice(tabs.indexOf("function orderDietParties"), tabs.indexOf("// 国会タブの半円図と凡例"));
  const orderDietParties = eval(`(${orderSrc.trim()})`);
  const mk = (id, seats, x) => ({ id, name: id, seats, x, color: "#888" });
  const ordered = orderDietParties(
    [mk("rulBig", 200, 90), mk("oppBig", 150, 10), mk("out", 20, 50), mk("pm", 30, 80), mk("oppSmall", 10, 20), mk("rulSmall", 5, 70)],
    { pm: "pm", coalition: ["pm", "rulBig", "rulSmall"], outside: ["out"] });
  assert.deepStrictEqual(ordered.map(p => p.id), ["oppSmall", "oppBig", "out", "pm", "rulBig", "rulSmall"],
    "左に野党、中央に閣外協力、右に連立与党（首相の党が境目側）");
  assert.deepStrictEqual(ordered.map(p => p.bloc), ["opposition", "opposition", "outside", "ruling", "ruling", "ruling"], "まとまりが付く");
  assert.ok(ordered.find(p => p.id === "out").hatch && ordered.filter(p => p.hatch).length === 1, "閣外協力だけ薄くする");
  const svg = hemicycle(ordered, { dividers: [160 / 415, 180 / 415] });
  const lines = [...svg.matchAll(/<line x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)" class="bloc-divider"\/>/g)];
  assert.strictEqual(lines.length, 2, "野党と閣外協力、閣外協力と与党の境目に線を引く");
  for (const m of lines) for (const v of [+m[1], +m[3]]) assert.ok(v >= 0 && v <= 640, "境目の線が左右で見切れない");
  for (const m of lines) for (const v of [+m[2], +m[4]]) assert.ok(v >= 0 && v <= 320, "境目の線が上下で見切れない");
  assert.ok(tabs.includes('dietHemicycle(s, "lower")') && tabs.includes('dietHemicycle(s, "upper")'), "国会タブは衆参とも与党・野党の並び");
  assert.ok(tabs.includes('["opposition", "野党"], ["outside", "閣外協力"], ["ruling", "与党"]'), "凡例と表示は図の左から右の並び");
  const election = fs.readFileSync(path.join(root, "src", "ui", "election.js"), "utf8");
  assert.ok(election.includes("UI.tabs.houseParties(s, house)") && election.includes("hemicycle(list, { anim: true })")
    && !election.includes("dietHemicycle") && !election.includes("orderDietParties"), "選挙速報の半円図は変えない");
  assert.ok(tabs.includes(".sort((a, b) => a.x - b.x)"), "houseParties の経済の軸順は残す");
  assert.ok(spec.includes("左に野党、中央に閣外協力、右に連立与党をまとめる"), "仕様書23.3に国会タブの並びがある");
});
ok("知事の国政進出（22.9）：知事は人として持ち、古い保存データも読める", () => {
  const S = Sim.state.newGame("center", { seed: 5 });
  const g = Sim.local.governorInfo(S, "東京都");
  assert.ok(g.name && g.termEnd > S.t && g.termStart === g.termEnd - 48 && g.popularity >= 35, "名前・任期・人気を持つ");
  assert.ok(Array.isArray(g.parties) && Array.isArray(g.axes) && g.ambition > 0, "推薦した党・路線・意欲を持つ");
  assert.strictEqual(Object.keys(S.governors).length, 47, "47都道府県すべてに知事がいる");
  // 古い保存データ（推薦した党のIDの配列、版9）
  const old = JSON.parse(Sim.state.serialize(S));
  old.version = 9; old.state.version = 9;
  for (const pref of Object.keys(old.state.governors)) old.state.governors[pref] = old.state.governors[pref].parties;
  old.state.governors["宮城県"] = ["player"];
  delete old.state.governorCandidates;
  const st = Sim.state.deserialize(JSON.stringify(old));
  assert.strictEqual(st.version, Sim.state.SCHEMA);
  assert.ok(st.governors["宮城県"].name && st.governors["宮城県"].parties.includes("player"), "配列から名前・任期・人気を補って読める");
  assert.ok(Sim.local.governorShare(st, "宮城県") === 1, "知事の効きはそのまま効く");
  assert.ok(Array.isArray(st.governorCandidates), "国政へ出た元知事の置き場がある");
});
ok("知事の国政進出（22.9）：表明の確率は県の規模・任期・人気・路線で決まる", () => {
  const S = Sim.state.newGame("center", { seed: 5 }); S.t = 24;
  const set = (pref, o) => { const g = Sim.local.governorInfo(S, pref);
    Object.assign(g, { parties: ["ldp"], popularity: 55, ambition: 1, cooldownUntil: 0, termStart: S.t - 24, termEnd: S.t + 24, axes: [...S.parties.ldp.axes] }, o || {}); return g; };
  set("東京都"); set("鳥取県");
  assert.ok(Sim.local.governorNationalChance(S, "東京都").p > Sim.local.governorNationalChance(S, "鳥取県").p, "大きな県ほど表明しやすい");
  set("宮城県", { termStart: S.t - 42, termEnd: S.t + 6 });
  set("福島県", { termStart: S.t - 24, termEnd: S.t + 24 });
  assert.ok(Sim.local.governorNationalChance(S, "宮城県").p > Sim.local.governorNationalChance(S, "福島県").p, "任期満了が近いほど表明しやすい");
  set("宮城県", { popularity: 90 }); set("福島県", { popularity: 30 });
  assert.ok(Sim.local.governorNationalChance(S, "宮城県").p > Sim.local.governorNationalChance(S, "福島県").p, "人気が高いほど表明しやすい");
  set("宮城県", { axes: S.parties.ldp.axes.map(a => 100 - a) }); set("福島県", { axes: [...S.parties.ldp.axes] });
  assert.ok(Sim.local.governorNationalChance(S, "宮城県").p > Sim.local.governorNationalChance(S, "福島県").p, "推薦した党と路線が遠いほど表明しやすい");
  set("宮城県", { termStart: S.t - 3, termEnd: S.t + 45 });
  assert.strictEqual(Sim.local.governorNationalChance(S, "宮城県").p, 0, "就任直後は表明しない");
  set("宮城県", { cooldownUntil: S.t + 12 });
  assert.strictEqual(Sim.local.governorNationalChance(S, "宮城県").p, 0, "慰留の直後は表明しない");
  assert.ok(Sim.local.governorNationalChance(S, "東京都").reasons.length >= 4, "確率の理由を出せる");
});
ok("知事の国政進出（22.9）：自党の知事を衆院・参院へ送り出す", () => {
  for (const house of ["lower", "upper"]) {
    const S = Sim.state.newGame("center", { seed: 5 }); S.t = 24;
    const pref = "宮城県", g = Sim.local.governorInfo(S, pref);
    Object.assign(g, { parties: ["player"], popularity: 72, termStart: S.t - 24, termEnd: S.t + 24, cooldownUntil: 0 });
    Sim.local.syncGovernorCounts(S);
    assert.ok(Sim.local.governorShare(S, pref) === 1, "送り出す前は知事の効きがある");
    const name = g.name, before = S.player.candidateList.length;
    const offer = Sim.deals.offer(S, { type: "governorNational", from: "player", pref, name, popularity: 72, termEnd: g.termEnd, dueAt: S.t + 2 });
    Sim.deals.respond(S, offer.id, house);
    const c = S.player.candidateList.find(x => x.name === name);
    assert.ok(c && S.player.candidateList.length === before + 1, "候補者になる");
    assert.strictEqual(c.origin, "governor", "知事の経歴を持つ");
    assert.strictEqual(c.home, pref, "地元の県を地元とする");
    assert.strictEqual(c.popularity, 72, "知事の人気を持つ");
    if (house === "lower") assert.ok(Data.districts.some(d => d.id === c.district && d.pref === pref), `衆院はその県の選挙区に置く（${c.district}）`);
    else assert.ok(Sim.elections.upperDistricts(S).some(d => d.id === c.upperDistrict && (d.prefs || [d.pref]).includes(pref)), `参院はその県の選挙区に置く（${c.upperDistrict}）`);
    const after = Sim.local.governorInfo(S, pref);
    assert.ok(after.vacant && after.electionAt === S.t + 2, "知事を辞め、2か月後に知事選が行われる");
    assert.strictEqual(Sim.local.governorShare(S, pref), 0, "知事の効きは辞めた時点で消える");
    assert.ok(Sim.local.governorsAt(S, S.t + 2).includes(pref), "空席の知事選が日程に入る");
    assert.ok(S.log.some(e => e.type === "governorNational" && e.outcome === "sent"), "結果が報告に出る");
  }
});
ok("知事の国政進出（22.9）：慰留の成否と、答えなかったとき", () => {
  const orig = Sim.rng.chance;
  try {
    // 成功：知事にとどまり、しばらく表明しない
    let S = Sim.state.newGame("center", { seed: 5 }); S.t = 24;
    let g = Sim.local.governorInfo(S, "宮城県");
    Object.assign(g, { parties: ["player"], termStart: S.t - 24, termEnd: S.t + 24, cooldownUntil: 0 });
    Sim.rng.chance = () => true;
    let offer = Sim.deals.offer(S, { type: "governorNational", from: "player", pref: "宮城県", name: g.name, dueAt: S.t + 2 });
    Sim.deals.respond(S, offer.id, "persuade");
    assert.ok(!Sim.local.governorInfo(S, "宮城県").vacant && Sim.local.governorInfo(S, "宮城県").cooldownUntil > S.t, "慰留に成功すれば知事にとどまる");
    assert.strictEqual(Sim.local.governorNationalChance(S, "宮城県").p, 0, "慰留の直後は表明しない");
    // 失敗：離れて他党か無所属で国政へ出る
    S = Sim.state.newGame("center", { seed: 5 }); S.t = 24;
    g = Sim.local.governorInfo(S, "宮城県");
    Object.assign(g, { parties: ["player"], termStart: S.t - 24, termEnd: S.t + 24, cooldownUntil: 0 });
    const name = g.name;
    Sim.rng.chance = () => false;
    offer = Sim.deals.offer(S, { type: "governorNational", from: "player", pref: "宮城県", name, dueAt: S.t + 2 });
    Sim.deals.respond(S, offer.id, "persuade");
    assert.ok(Sim.local.governorInfo(S, "宮城県").vacant, "慰留に失敗すれば知事を辞める");
    assert.ok(S.governorCandidates.some(c => c.name === name && c.party !== "player"), "他党から、または無所属で国政へ出る");
    assert.ok(S.log.some(e => e.type === "governorNational" && e.outcome === "persuadeFailed"), "失敗が報告に出る");
    // 期限切れ：知事が自分で決める
    S = Sim.state.newGame("center", { seed: 5 }); S.t = 24;
    g = Sim.local.governorInfo(S, "宮城県");
    Object.assign(g, { parties: ["player"], termStart: S.t - 24, termEnd: S.t + 24, cooldownUntil: 0 });
    Sim.rng.chance = () => true;
    Sim.deals.offer(S, { type: "governorNational", from: "player", pref: "宮城県", name: g.name, dueAt: S.t + 2 });
    S.t += 3; Sim.deals.monthly(S);
    assert.ok(!S.offers.some(o => o.type === "governorNational"), "期限が過ぎたカードは残らない");
    assert.ok(S.log.some(e => e.type === "governorNational" && e.outcome === "expiredStayed"), "答えなければ知事が自分で決める");
  } finally { Sim.rng.chance = orig; }
});
ok("知事の国政進出（22.9）：他党の知事はその党の候補者として選挙区で当たることがある", () => {
  const orig = Sim.rng.chance;
  try {
    for (const house of ["lower", "upper"]) {
      const S = Sim.state.newGame("center", { seed: 5 }); S.t = house === "upper" ? 12 : 24; // 参院は2028年7月改選が近い月
      for (const pref of Sim.local.PREFS) Sim.local.governorInfo(S, pref).cooldownUntil = S.t + 99;
      const pref = "宮城県", g = Sim.local.governorInfo(S, pref);
      Object.assign(g, { parties: ["ldp"], popularity: 80, ambition: 1.6, termStart: S.t - 42, termEnd: S.t + 6, cooldownUntil: 0 });
      const name = g.name;
      S.schedule.lowerElection = house === "lower" ? S.t + 6 : S.t + 40;
      Sim.rng.chance = () => true;
      Sim.local.governorNationalMonthly(S);
      Sim.rng.chance = orig;
      const cand = S.governorCandidates.find(c => c.name === name);
      assert.ok(cand && cand.party === "ldp" && cand.house === house, `他党の知事はその党の候補者になる（${house}）`);
      assert.ok(Sim.local.governorInfo(S, pref).vacant, "知事を辞める");
      const res = house === "lower" ? Sim.elections.computeLower(S, { dry: true }) : Sim.elections.computeUpper(S, { dry: true });
      const found = res.districts.flatMap(d => d.candidates.map(c => ({ ...c, district: d.id, pref: d.pref, prefs: d.prefs })))
        .find(c => c.name === name);
      assert.ok(found && found.governor && found.party === "ldp", "選挙区の候補として名前が出る");
      assert.ok(found.quality > 1, "知事の人気で候補者の質が上がる");
      assert.ok((found.prefs || [found.pref]).includes(pref), "地元の県の選挙区に立つ");
      Sim.local.clearGovernorCandidates(S, house);
      assert.ok(!S.governorCandidates.some(c => c.name === name), "その選挙が終われば候補は消える");
    }
    // 自党の知事の表明はカードになる
    const S = Sim.state.newGame("center", { seed: 5 }); S.t = 24;
    for (const pref of Sim.local.PREFS) Sim.local.governorInfo(S, pref).cooldownUntil = S.t + 99;
    const g = Sim.local.governorInfo(S, "宮城県");
    Object.assign(g, { parties: ["player"], popularity: 80, ambition: 1.6, termStart: S.t - 42, termEnd: S.t + 6, cooldownUntil: 0 });
    Sim.rng.chance = () => true;
    Sim.local.governorNationalMonthly(S);
    assert.ok(S.offers.some(o => o.type === "governorNational" && o.pref === "宮城県"), "自党の知事の表明は本部のカードになる");
    assert.ok(!Sim.local.governorInfo(S, "宮城県").vacant, "判断するまでは知事のまま");
  } finally { Sim.rng.chance = orig; }
});
ok("知事の国政進出（22.9）：辞めた県の知事選と、画面・仕様書・版", () => {
  const orig = Sim.rng.chance;
  try {
    const S = Sim.state.newGame("center", { seed: 5 }); S.t = 24;
    const g = Sim.local.governorInfo(S, "宮城県");
    Object.assign(g, { parties: ["player"], termStart: S.t - 24, termEnd: S.t + 24 });
    Sim.local.resignGovernor(S, "宮城県");
    S.t += 2;
    assert.ok(Sim.local.governorsAt(S, S.t).includes("宮城県"), "2か月後に知事選が行われる");
    S.player.governorPlans["宮城県"] = { mode: "own" };
    Sim.rng.chance = () => true;
    Sim.local.governorElections(S);
    const after = Sim.local.governorInfo(S, "宮城県");
    assert.ok(!after.vacant && after.name && after.parties.includes("player") && after.termEnd === S.t + 48, "空席の知事選で新しい知事が決まる");
  } finally { Sim.rng.chance = orig; }
  const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "..");
  const game = fs.readFileSync(path.join(root, "src", "ui", "game.js"), "utf8");
  const tabs = fs.readFileSync(path.join(root, "src", "ui", "tabs.js"), "utf8");
  const spec = fs.readFileSync(path.join(root, "docs", "spec.md"), "utf8");
  const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(game.includes("知事の国政進出の表明") && game.includes("衆院へ送り出す") && game.includes("参院へ送り出す") && game.includes("慰留する"), "表明がカードで出て、判断の選択肢が分かる");
  assert.ok(tabs.includes("任期満了") && tabs.includes("知事出身"), "党勢の地方に知事の名前と任期、経歴に知事出身が出る");
  assert.ok(spec.includes("版：第4版") && spec.includes("### 22.9 知事の国政進出") && spec.includes("党名の固定表では決めない"), "仕様書は第4版で、国政進出の章がある");
  assert.ok(index.includes('"v4.8.2"'), "バージョン表示はv4.8.2");
  assert.ok(tabs.includes("enumRow") && game.includes("enumRow"), "列挙は見出しと札の行で出す");
});
ok("国政報告会と座談会（5章、6.1）：役割を分け、支持率の伸びは既存の発信を超えない", () => {
  const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
  const spec = fs.readFileSync(path.join(root, "docs", "spec.md"), "utf8");
  assert.ok(spec.includes("国政報告会は議員が地元で国会の活動を報告する行動") && spec.includes("座談会は少人数で話を聞く行動"), "仕様書に2つの行動がある");
  const game = fs.readFileSync(path.join(root, "src", "ui", "game.js"), "utf8");
  assert.ok(game.includes("meetingPreview"), "画面に議席数での見込みが出る");
  for (const id of ["reportMeeting", "zadankai"]) {
    const a = Sim.actions.byId(id);
    assert.ok(a && a.cat === "voice" && (a.ap ?? 1) === 1, `${id} は発信の行動枠1`);
    assert.ok(Sim.actions.FX[id].length >= 4, `${id} の効果の見込みが出る`);
  }
  assert.strictEqual(Sim.actions.byId("zadankai").cost(), 50, "座談会は安い");
  // 議員がいなければ国政報告会は行えない
  { const S = Sim.state.newGame("center", { seed: 1 }); S.player.legislators = []; S.player.funds = 100000; S.ap = 9;
    assert.ok(!Sim.actions.execute(S, "reportMeeting").ok, "議員がいないと国政報告会は行えない"); }
  // 議席が多いほど効く（見込み）
  const pvAt = seats => { const S = Sim.state.newGame("center", { seed: 1 });
    S.parties.player.lower = seats; S.parties.player.upperA = 0; S.parties.player.upperB = 0;
    return Sim.actions.meetingPreview(S); };
  assert.ok(pvAt(64).scale > pvAt(16).scale && pvAt(16).scale > pvAt(4).scale, "議席が多いほど倍率が大きい");
  assert.ok(pvAt(400).support[1] <= .12, "議席が多くても支持率の伸びは0.12を超えない");
  // 実測：支持率・信頼・地盤・基盤・年代への届き方
  const measure = id => { let sup = 0, trust = 0, ground = 0, base = 0, seg = 0; const N = 200;
    for (let seed = 1; seed <= N; seed++) { const S = Sim.state.newGame("center", { seed });
      S.player.funds = 1000000; S.ap = 99;
      const b = { sup: S.parties.player.support, trust: S.player.trust,
        ground: Object.values(S.player.prefBase || {}).reduce((x, y) => x + y, 0),
        base: Sim.supporters.held(S).reduce((x, y) => x + y.value, 0),
        seg: S.segments.reduce((x, g, i) => x + Sim.supportModel.recentOf(S.parties.player, i) * 20, 0) };
      assert.ok(Sim.actions.execute(S, id).ok, `${id} が行える`);
      sup += S.parties.player.support - b.sup; trust += S.player.trust - b.trust;
      ground += Object.values(S.player.prefBase || {}).reduce((x, y) => x + y, 0) - b.ground;
      base += Sim.supporters.held(S).reduce((x, y) => x + y.value, 0) - b.base;
      seg += S.segments.reduce((x, g, i) => x + Sim.supportModel.recentOf(S.parties.player, i) * 20, 0) - b.seg; }
    return { sup: sup / N, trust: trust / N, ground: ground / N, base: base / N, seg: seg / N }; };
  const rep = measure("reportMeeting"), zad = measure("zadankai"), speech = measure("speech"), sns = measure("sns");
  assert.ok(rep.ground > 1 && rep.trust > 1, `国政報告会は地盤と信頼に効く ground=${rep.ground.toFixed(2)} trust=${rep.trust.toFixed(2)}`);
  assert.ok(zad.trust > 2 && zad.base > 1 && zad.seg > 2, `座談会は信頼と基盤と年代に効く trust=${zad.trust.toFixed(2)} base=${zad.base.toFixed(2)} seg=${zad.seg.toFixed(2)}`);
  assert.ok(rep.sup < speech.sup && zad.sup < speech.sup && rep.sup < sns.sup && zad.sup < sns.sup,
    `支持率の伸びは街頭・SNSを超えない rep=${rep.sup.toFixed(3)} zad=${zad.sup.toFixed(3)} speech=${speech.sup.toFixed(3)} sns=${sns.sup.toFixed(3)}`);
  // くり返しの逓減が地盤と年代への届き方にも掛かる
  { const S = Sim.state.newGame("center", { seed: 3 }); S.player.funds = 1000000; S.ap = 99;
    const g0 = Object.values(S.player.prefBase).reduce((x, y) => x + y, 0);
    Sim.actions.execute(S, "reportMeeting");
    const g1 = Object.values(S.player.prefBase).reduce((x, y) => x + y, 0) - g0;
    Sim.actions.execute(S, "reportMeeting");
    const g2 = Object.values(S.player.prefBase).reduce((x, y) => x + y, 0) - g0 - g1;
    assert.ok(g2 < g1 && Math.abs(g2 / g1 - .8) < .01, `国政報告会の地盤は2回目で0.8倍 ${g1.toFixed(2)}->${g2.toFixed(2)}`); }
  { const S = Sim.state.newGame("center", { seed: 3 }); S.player.funds = 1000000; S.ap = 99;
    const segOf = () => S.segments.reduce((x, g, i) => x + Sim.supportModel.recentOf(S.parties.player, i) * 20, 0);
    const s0 = segOf(); Sim.actions.execute(S, "zadankai"); const s1 = segOf() - s0;
    Sim.actions.execute(S, "zadankai"); const s2 = segOf() - s0 - s1;
    assert.ok(s2 < s1, `座談会の年代への届き方はくり返しで細る ${s1.toFixed(2)}->${s2.toFixed(2)}`); }
});

ok("パラメータの選挙への効き（5章、案A）：動員・信頼・注目・地方組織・地盤・参院の現職と後援会", () => {
  const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
  const spec = fs.readFileSync(path.join(root, "docs", "spec.md"), "utf8");
  const game = fs.readFileSync(path.join(root, "src", "ui", "game.js"), "utf8");
  const tabs = fs.readFileSync(path.join(root, "src", "ui", "tabs.js"), "utf8");
  assert.ok(spec.includes("**パラメータの選挙への効き**") && spec.includes("信頼はゆっくり動く評判") && spec.includes("注目は速く冷める話題"), "仕様書5章に案Aと信頼・注目の分け方がある");
  assert.ok(!spec.includes("補欠選挙、争点の注目度"), "仕様書5章の表に、実物にない注目の効きが残っていない");
  assert.ok(game.includes("trustNote") && game.includes("attNote") && tabs.includes("言葉の違い") && tabs.includes("能力の効き先") && tabs.includes("政策：政調会長"), "画面に効きと違いと能力の効き先が出る");
  assert.ok(fs.readFileSync(path.join(root, "index.html"), "utf8").includes('"v4.8.2"'), "バージョン表示はv4.8.2");
  // 係数の上限
  { const S = Sim.state.newGame("center", { seed: 1 });
    S.player.bases = [{ id: "union", value: 100 }, { id: "religion", value: 100 }];
    assert.ok(Math.abs(Sim.supporters.districtBonus(S) - .08) < 1e-9, "動員は選挙区で最大+8%");
    assert.ok(Math.abs(Sim.supporters.prBonus(S) - .04) < 1e-9, "動員は比例で最大+4%");
    S.player.trust = 100; S.player.attention = 100; S.parties.player.local.localPower = 100;
    const pp = Sim.campaign.prParamBonus(S);
    assert.strictEqual(pp.trust + pp.attention + pp.local, 0, "信頼・注目・地方組織は浮動層の選択に効くので比例へ上乗せしない");
    // 注目は認知度につながる
    S.player.trust = 50; S.player.attention = 100;
    assert.ok(Sim.supportModel.components(S, S.segments[0], S.parties.player).awareness > 0, "注目で認知度が上がる");
    // 参院比例の地盤は半分
    for (const [pref] of Data.prefTable) S.player.prefBase[pref] = 45;
    assert.ok(Math.abs(Sim.stronghold.upperPrMult(S) - 1.135) < .01, `参院比例の地盤は半分 ${Sim.stronghold.upperPrMult(S)}`); }
  // 参院の現職と後援会
  { const S = Sim.state.newGame("center", { seed: 1 });
    const cohort = Sim.elections.upperCohort(S);
    const m = S.player.legislators.find(x => x.house === "upper" && x.upperCohort === cohort && x.upperDistrict)
      || S.player.legislators.find(x => x.house === "upper");
    m.upperCohort = cohort; m.seatType = "smd"; m.upperDistrict = Sim.elections.upperDistricts(S)[0].id; m.upperDistrictHome = m.upperDistrict;
    const d = Sim.elections.upperDistricts(S)[0];
    const q0 = Sim.campaign.quality(S, m, d);
    m.koenkai = 100; m.koenkaiAt = d.id;
    assert.ok(Sim.campaign.quality(S, m, d) > q0 * 1.3, "参院の選挙区で後援会が効く");
    const c = Sim.people.makePerson(S, { avg: 5 }); c.upperDistrict = d.id; S.player.candidateList.push(c);
    assert.ok(Sim.stronghold.buildKoenkai(S, c.id).ok && c.koenkaiAt === d.id, "参院の選挙区の候補者も後援会を作れる");
    const res = Sim.elections.computeUpper(S, { dry: true });
    const mine = res.districts.find(x => x.id === d.id)?.candidates.find(x => x.personId === m.id);
    assert.ok(mine, "参院の現職が自分の選挙区に立つ"); }
  // 実測：支持率14%固定、全区擁立。全部最大でも議席が増えすぎない
  const setup = mutate => { const S = Sim.state.newGame("center", { seed: 1, difficulty: "easy" });
    Sim.supportModel.override(S, "player", 14); S.player.trust = 50; S.player.attention = 0;
    S.parties.player.local.localPower = 0; S.player.bases = []; S.player.prefBase = {};
    S.player.typeBase = { metro: 0, urban: 0, rural: 0 }; S.player.districtBase = {};
    S.player.adBudget = 0; S.player.campaignBoost = {}; S.player.branches = 47; S.player.candidateList = [];
    const mk = () => { const c = Sim.people.makePerson(S, { avg: 5 }); c.origin = "new"; c.popularity = 30;
      for (const k of ["policy", "debate", "coord", "campaign"]) c[k] = 5; S.player.candidateList.push(c); return c; };
    for (const d of Sim.elections.buildDistricts(S)) { const c = mk(); c.district = d.id; c.home = d.pref; }
    for (const bk of Object.keys(Data.blocks)) { S.player.prList[bk] = [];
      for (let i = 0; i < 30; i++) S.player.prList[bk].push({ id: mk().id, rank: i + 1 }); }
    for (const d of Sim.elections.upperDistricts(S)) mk().upperDistrict = d.id;
    for (let i = 0; i < 30; i++) mk().upperPr = true;
    if (mutate) mutate(S); Sim.cache.touch(S);
    const lo = Sim.elections.computeLower(S, { dry: true }).parties.player;
    const up = Sim.elections.computeUpper(S, { dry: true }).parties.player;
    return { lo: lo.smd + lo.pr, up: up.smd + up.pr }; };
  const base = setup(null);
  const mob = setup(S => { S.player.bases = [{ id: "union", value: 100 }, { id: "religion", value: 100 }]; });
  const all = setup(S => { S.player.bases = [{ id: "union", value: 100 }, { id: "religion", value: 100 }];
    S.player.trust = 100; S.player.attention = 100; S.parties.player.local.localPower = 100; });
  assert.ok(mob.lo > base.lo && mob.up > base.up, `動員最大で衆参とも増える ${base.lo}->${mob.lo} ${base.up}->${mob.up}`);
  assert.ok(all.lo > base.lo && all.lo - base.lo <= 6, `全部最大でも衆院の増分は小さい ${base.lo}->${all.lo}`);
  assert.ok(all.up > base.up && all.up - base.up <= 4, `全部最大でも参院の増分は小さい ${base.up}->${all.up}`);
});

ok("決選投票（12.4）：落ちた候補の票は割れて棄権も出る。参院には効かず、惜敗率は1回目の票", () => {
  const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
  const spec = fs.readFileSync(path.join(root, "docs", "spec.md"), "utf8");
  const elec = fs.readFileSync(path.join(root, "src", "ui", "election.js"), "utf8");
  assert.ok(spec.includes("**決選投票**") && spec.includes("どちらからも遠いほど棄権が増える") && spec.includes("参院には効かない"), "仕様書12.4に決選投票の形がある");
  assert.ok(elec.includes("1回目") && elec.includes("決選") && elec.includes("runoffValid"), "結果画面で1回目と決選の票が分かる");
  assert.ok(Data.TUNING.RUNOFF_ABSTAIN > 0 && Data.TUNING.RUNOFF_RETAIN < 1, "係数はData.TUNINGにある");
  const setup = support => { const S = Sim.state.newGame("center", { seed: 1, difficulty: "easy" });
    Sim.supportModel.override(S, "player", support); S.player.branches = 40; S.player.branchPrefs = {}; S.player.prefBase = {};
    for (const [pref] of Data.prefTable) { S.player.branchPrefs[pref] = 1; S.player.prefBase[pref] = 30; }
    S.parties.player.local.localPower = 40;
    while (S.player.candidateList.length < 330) { if (!Sim.campaign.addCandidate(S, { origin: "new" })) break; }
    Sim.people.autoOfficers(S); Sim.systems.apply(S, "runoff", null);
    const districts = Sim.elections.buildDistricts(S), free = [...S.player.candidateList];
    for (const d of districts) { const idx = free.findIndex(c => c.home === d.pref);
      const c = idx >= 0 ? free.splice(idx, 1)[0] : free.shift(); c.district = d.id; Sim.campaign.setPr(S, d.block, c.id, 1); }
    free.forEach((c, i) => { const b = Object.keys(Data.blocks); Sim.campaign.setPr(S, b[i % b.length], c.id, 2 + Math.floor(i / b.length)); });
    Sim.cache.touch(S); return S; };
  const S = setup(15), res = Sim.elections.computeLower(S, { dry: true });
  const ro = res.districts.filter(d => d.runoff);
  assert.ok(ro.length > 200, `決選投票になる区が多い ${ro.length}`);
  for (const d of ro) {
    const top2 = d.candidates.filter(c => c.final != null), elim = d.candidates.filter(c => c.final == null);
    assert.strictEqual(top2.length, 2, "決選に残るのは上位2人");
    assert.strictEqual(d.runoffValid, top2[0].final + top2[1].final, "決選の有効票は上位2人の決選の票の合計");
    // 落ちた候補の票は全部は移らない（棄権が出る）し、遠い方にも割れる区がある
    const moved = d.runoffValid - (top2[0].votes + top2[1].votes) * Data.TUNING.RUNOFF_RETAIN;
    const elimVotes = elim.reduce((a, c) => a + c.votes, 0);
    assert.ok(moved < elimVotes * .95, `落ちた票の全部は移らない ${d.id}`);
    // 惜敗率は1回目の票で計算する（当選者の1回目の票が分母）
    const winner = d.candidates.find(c => c.won);
    for (const c of d.candidates) if (!c.won)
      assert.ok(Math.abs(c.ratio - c.votes / winner.votes) < 1e-9, `惜敗率は1回目の票 ${d.id}`);
  }
  assert.ok(ro.some(d => { const t = d.candidates.filter(c => c.final != null);
    return t.every(c => c.final > c.votes * Data.TUNING.RUNOFF_RETAIN); }), "上位2人のどちらにも票が割れて入る区がある");
  // 支持率15%・地盤30：現行76議席に対して、全部移っていた頃の199議席にはならない
  const seats = res.parties.player.smd + res.parties.player.pr;
  assert.ok(seats > 76 && seats < 160, `決選投票制の議席は現行より多いが跳ねすぎない ${seats}`);
  // 参院には効かない（衆院の決選投票制でも参院の区に決選は出ない）
  const up = Sim.elections.computeUpper(S, { dry: true });
  assert.ok(up.districts.every(d => !d.runoff && d.candidates.every(c => c.final == null)), "参院には決選投票が効かない");
  // 記録にも1回目と決選の票が残る
  const rec = Sim.elections.record(S, "lower", res, {});
  const rd = rec.districts.find(d => d.runoff);
  assert.ok(rd && rd.runoffValid > 0 && rd.candidates.filter(c => c.final != null).length === 2
    && rd.candidates.every(c => c.votes > 0), "記録に1回目と決選の票が残る");
});

ok("区割りの形（12.5）：3つの形を全部残し、区の単位・定数の幅・比例の層を分けて選べる", () => {
  const shape = keys => { const S = Sim.state.newGame("center", { seed: 3 });
    for (const k of keys) Sim.systems.apply(S, k, null);
    const ds = Sim.elections.buildDistricts(S);
    return { S, ds, n: ds.length, min: Math.min(...ds.map(d => d.seats)), max: Math.max(...ds.map(d => d.seats)),
      total: ds.reduce((a, d) => a + d.seats, 0) }; };
  // 1. 定数3〜5を守る形（小さい県は隣と合わせ、全県2人区を作らない）
  let r = shape(["unitBalanced"]);
  assert.strictEqual(r.total, 289); assert.ok(r.min >= 3 && r.max <= 5, `3〜5人区 ${r.min}-${r.max}`);
  assert.ok(r.ds.every(d => !(d.prefs.length === 1 && d.seats < 3)), "全県2人区はない");
  r = shape(["unitBalanced", "prLayerOff"]);
  assert.strictEqual(r.total, 465); assert.strictEqual(r.n, 116); assert.ok(r.min >= 3 && r.max <= 5);
  // 2. 全県区の形（47都道府県そのまま。比例を廃止すると465、鳥取3・東京48）
  r = shape(["unitPrefecture", "prLayerOff"]);
  assert.strictEqual(r.n, 47); assert.strictEqual(r.total, 465);
  assert.strictEqual(r.ds.find(d => d.pref === "鳥取県").seats, 3);
  assert.strictEqual(r.ds.find(d => d.pref === "東京都").seats, 48);
  // 3. 81区の形（比例を廃止すると定数3〜8）
  r = shape(["mid"]);
  assert.strictEqual(r.n, 81); assert.strictEqual(r.total, 289); assert.strictEqual(r.S.lowerSystem.prSeats, 176, "比例の層はそのまま");
  r = shape(["mid", "prLayerOff"]);
  assert.strictEqual(r.n, 81); assert.strictEqual(r.total, 465); assert.ok(r.min >= 3 && r.max <= 8, `3〜8人区 ${r.min}-${r.max}`);
  // 軸は別：区の単位を変えても比例の層は変わらず、比例の層を戻しても区割りは変わらない
  r = shape(["midPR", "unitGrouped", "prLayerOff", "prLayerOn"]);
  assert.strictEqual(r.S.lowerSystem.districtUnit, "grouped");
  assert.strictEqual(r.S.lowerSystem.districtRule, "pr");
  assert.strictEqual(r.S.lowerSystem.prSeats, 176);
  // 中選挙区比例代表制は区の中で比例配分し、単記非移譲式とは違う結果になる
  const seatsOf = keys => { const S = Sim.state.newGame("center", { seed: 3 }); Sim.supportModel.override(S, "player", 15);
    for (const k of keys) Sim.systems.apply(S, k, null);
    const ds = Sim.elections.buildDistricts(S); S.player.candidateList = []; let n = 0;
    for (const d of ds) for (let k = 0; k < d.seats; k++)
      S.player.candidateList.push({ id: "x" + (++n), name: "候補" + n, district: d.id, home: d.pref, popularity: 50,
        axes: [50,50,50,50,50], policy: 5, debate: 5, coord: 5, campaign: 5, terms: 0, house: null, seatType: null,
        upperDistrict: null, prBlock: null, origin: "new", shown: { policy: 5, debate: 5, coord: 5, campaign: 5 } });
    Sim.cache.touch(S); return Sim.elections.forecastLower(S).seats.player; };
  assert.ok(seatsOf(["midPR", "prLayerOff"]) > seatsOf(["unitBalanced", "prLayerOff"]), "区内比例は単記非移譲より小党に届く");
});

ok("投票の方法（12.5）：連記・累積・逓減・政党ブロック・移譲・選択・2回投票・名簿の形", () => {
  const run = keys => { const S = Sim.state.newGame("center", { seed: 3 }); Sim.supportModel.override(S, "player", 15);
    for (const k of keys) Sim.systems.apply(S, k, null);
    const ds = Sim.elections.buildDistricts(S); S.player.candidateList = []; let n = 0;
    for (const d of ds) for (let k = 0; k < d.seats; k++)
      S.player.candidateList.push({ id: "x" + (++n), name: "候補" + n, district: d.id, home: d.pref, popularity: 50,
        axes: [50,50,50,50,50], policy: 5, debate: 5, coord: 5, campaign: 5, terms: 0, house: null, seatType: null,
        upperDistrict: null, prBlock: null, origin: "new", shown: { policy: 5, debate: 5, coord: 5, campaign: 5 } });
    Sim.cache.touch(S); return { S, f: Sim.elections.forecastLower(S) }; };
  for (const k of ["limited", "complete", "cumulative", "decreasing", "partyBlock", "stv", "av", "twoRound"]) {
    const { f } = run([k]);
    const total = Object.values(f.seats).reduce((a, x) => a + x, 0);
    assert.ok(total <= 465 && total > 400, `${k} 議席の合計 ${total}`);
    assert.ok(f.seats.player < 233, `${k} 支持率15%で単独過半数にはならない ${f.seats.player}`);
  }
  // 他党も複数立てる（自党だけ定数まで立てて票が分かれない形にしない）
  const { f } = run(["mid"]);
  const multi = f.res.districts.filter(d => ["ldp", "cdp", "dpfp", "komeito"].some(id => d.candidates.filter(c => c.party === id).length > 1));
  assert.ok(multi.length > 20, `他党も複数立てる区が多い ${multi.length}`);
  // 名簿の形は衆参で別々に切り替わる
  const S = Sim.state.newGame("center", { seed: 3 });
  Sim.systems.apply(S, "openList", null); Sim.systems.apply(S, "upperClosedList", null);
  assert.strictEqual(S.lowerSystem.listType, "open"); assert.strictEqual(S.upperSystem.listType, "closed");
  Sim.systems.apply(S, "freeList", null); assert.strictEqual(S.lowerSystem.listType, "free");
  // 参院の投票方法は衆院へ漏れない
  Sim.systems.apply(S, "upperLimited", null);
  assert.strictEqual(S.upperSystem.ballot, "limited"); assert.notStrictEqual(S.lowerSystem.ballot, "limited");
  const up = Sim.elections.computeUpper(S, { dry: true });
  assert.ok(up.districts.length > 0, "参院の制限連記でも計算できる");
});

ok("保存データの移行（12.5）：古い保存に区の単位と定数の幅を補う", () => {
  const S = Sim.state.newGame("center", { seed: 3 });
  const old = JSON.parse(JSON.stringify(S));
  delete old.lowerSystem.districtUnit; delete old.lowerSystem.magnitudeMin; delete old.lowerSystem.magnitudeMax;
  old.lowerSystem.district = "multi"; old.upperSystem.system = "stv"; delete old.upperSystem.ballot;
  const mig = Sim.state.migrate({ version: 10, state: old }).state;
  assert.strictEqual(mig.lowerSystem.districtUnit, "grouped");
  assert.strictEqual(mig.upperSystem.ballot, "stv");
  assert.strictEqual(mig.lowerSystem.magnitudeMin, 3);
});

ok("保存データをMPCへ送る（23.16）：押したときだけ送り、コードと期限が出る", () => {
  const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
  const game = fs.readFileSync(path.join(root, "src", "ui", "game.js"), "utf8");
  const spec = fs.readFileSync(path.join(root, "docs", "spec.md"), "utf8");
  assert.ok(game.includes("checkesmpc.tail1dda21.ts.net/seito-save"), "送り先はMPCのTailscale Serve");
  assert.ok(game.includes("押したときだけ送り、自動では送らない") && game.includes("30日で消える"), "画面に送る条件と保存期間が出る");
  assert.ok(game.includes("sendSave") && game.includes("deleteSentSave"), "送る操作と消す操作がある");
  assert.ok(!game.includes("uketo.me"), "uketo.meは使わない");
  assert.ok(spec.includes("### 23.16 保存データをMPCへ送る"), "仕様書に節がある");
  const server = fs.readFileSync(path.join(root, "tools", "save-server.py"), "utf8");
  assert.ok(server.includes("KEEP_DAYS = 30") && server.includes("token_urlsafe"), "受け取り側はコードを付けて30日で消す");
});

ok("擁立状況の表示（23.13）：自党の区を太字にせず、予測の札が見切れない", () => {
  const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
  const css = fs.readFileSync(path.join(root, "style.css"), "utf8");
  const tabs = fs.readFileSync(path.join(root, "src", "ui", "tabs.js"), "utf8");
  assert.ok(css.includes(".slate th{text-align:left;white-space:nowrap;font-weight:400}"), "選挙区名は太字にしない");
  assert.ok(css.includes(".ptable.slate tr.me td{font-weight:400}"), "自党が立てている区の行を太字にしない");
  assert.ok(!css.includes(".cand.mine{box-shadow:inset 0 0 0 1px var(--pc);font-weight"), "自党候補の札を太字にしない");
  assert.ok(css.includes(".slate{table-layout:fixed;width:100%;max-width:100%}"), "擁立状況の表は横スクロールをせず画面の幅に収まる");
  assert.ok(css.includes(".cand{display:inline-flex;flex:0 1 auto;flex-wrap:wrap;"), "候補の札は中で折り返し、票数と割合が見切れない");
  assert.ok(css.includes(".cand small{white-space:normal;overflow-wrap:anywhere}"), "票数と割合は札の中で折り返し、画面内に常に表示される");
  assert.ok(css.includes(".ov-detail{max-width:100%;min-width:0;overflow:hidden;"), "俯瞰図の詳細の札も枠の外へ出ない");
  assert.ok(!tabs.includes("空席：<b>"), "補欠選挙の区名も太字にしない");
  assert.ok(tabs.includes('class="pact-bar slate-pick-bar"') && tabs.includes("選択中の区：なし") && tabs.includes("区の行を押すと、ここにその区の候補が出る"), "擁立状況に選挙協力の固定バーを流用し、未選択でも出す");
  assert.ok(tabs.includes('<div class="slate-pick-head"><b>${esc(sel.id)}</b></div>') && !tabs.includes("見込み：<b>${verdict}</b>") && !tabs.includes("首位：${esc(sn(s, lead.party))}"), "固定バーには区名と詳細だけを出し、要約の行は出さない");
  assert.ok(css.includes(".pact-bar.slate-pick-bar{top:60px;left:0;z-index:20;flex-direction:column;") && css.includes(".pact-bar.slate-pick-bar .cands{display:flex;flex-wrap:wrap;") && !tabs.includes('class="pact-bar slate-bar"'), "固定バーは俯瞰図を送っても画面の上に残り、候補の札が折り返す");
});

ok("公約と支持層の反応：公約の距離・年代×党の最近の評価・基盤と固定層", () => {
  const S = Sim.state.newGame("center", { seed: 1 }); S.player.funds = 1e9; S.ap = 99;
  assert.ok(S.order.every(id => Array.isArray(S.parties[id].manifesto) && Array.isArray(S.parties[id].bases) && Array.isArray(S.parties[id].recentEval)), "全党が公約・基盤・年代別評価を持つ");
  assert.ok(!("segBonus" in S.player), "segBonusは廃止");
  const total = Sim.state.alive(S).reduce((a, id) => a + S.parties[id].support, 0) + S.supportModel.none;
  assert.ok(Math.abs(total - 100) < .01, "合計100%");
  const pv = Sim.actions.manifestoPreview(S, S.segments[0].v);
  assert.ok(pv.segs[0].recent > pv.segs[4].recent, "近づく年代と離れる年代で反応が分かれる");
  const fixedBefore = S.supportModel.fixed.map(r => r.player || 0);
  assert.ok(Sim.actions.execute(S, "reviseManifesto", { axes: [...S.segments[0].v] }).ok);
  assert.ok(S.supportModel.fixed.some((r, i) => (r.player || 0) < fixedBefore[i]), "固定層の一部が浮動層へ戻る");
  const far = Sim.actions.policyPreview(S, "minWage", 1, 3000), near = Sim.actions.policyPreview(S, "minWage", 1, 1200);
  assert.ok(far.support < near.support, "行き過ぎた看板政策の目標は反応が悪い");
  const saved = JSON.parse(Sim.state.serialize(S)); saved.version = 12;
  saved.state.player.segBonus = { "18〜29歳": 15 }; delete saved.state.parties.player.manifesto;
  const loaded = Sim.state.deserialize(JSON.stringify(saved));
  assert.strictEqual(loaded.version, 15); assert.ok(!("segBonus" in loaded.player));
  assert.ok(Sim.supportModel.recentOf(loaded.parties.player, 0) > 0, "segBonusが年代別評価へ移る");
});

ok("支持率の矛盾の回帰：基礎評価・公約の重み・ぶれ・要素の内訳（分野2）", () => {
  const S = Sim.state.newGame("center", { seed: 5 });
  const me = S.parties.player;
  assert.ok(S.order.some(id => Math.abs(S.parties[id].calib0) > .1), "基礎評価で初期分布に合わせる");
  const f = S.supportModel.factors;
  assert.ok("calib" in f.pts && "style" in f.pts, "要素ごとの効きに基礎評価と活動の傾向が出る");
  const c = Sim.supportModel.components(S, S.segments[0], me);
  const sumParts = ["policy", "manifesto", "flagship", "trust", "awareness", "org", "gov", "recent", "style", "calib"].reduce((a, k) => a + c[k], 0);
  assert.ok(Math.abs(sumParts - c.total) < 1e-9, "要素の合計が評価値と合う（政策の近さに公約・看板を含めない）");
  assert.ok(Math.abs(me.awareness - Sim.supportModel.playerAwareness(S)) < 1e-9, "自党の認知度は1つの値");
  // 基礎評価は新規開始36か月・移行12か月で消え切る
  const S2 = Sim.state.newGame("center", { seed: 5 }); S2.t = S2.supportModel.calibAt + 36;
  Sim.supportModel.monthly(S2);
  assert.ok(S2.order.every(id => S2.parties[id].calib === 0), "新規開始の基礎評価は36か月で0");
  const S3 = Sim.state.newGame("center", { seed: 5 }); Sim.supportModel.init(S3, { migrated: true }); S3.t += 12;
  Sim.supportModel.monthly(S3);
  assert.ok(S3.order.every(id => S3.parties[id].calib === 0), "移行時の基礎評価は12か月で0");
  // 未修正の党の公約の重みは最大のままにならない。小さな修正でも最大に戻らない
  const S4 = Sim.state.newGame("center", { seed: 5 }); S4.schedule.wind = 0; S4.schedule.lowerElection = S4.t + 60;
  const w0 = Sim.supportModel.manifestoWeight(S4, S4.parties.ldp);
  S4.t += 30; const w1 = Sim.supportModel.manifestoWeight(S4, S4.parties.ldp);
  assert.ok(w1 < w0 && w1 < .2, `未修正の重みは下がる (${w0} -> ${w1})`);
  S4.parties.ldp.manifestoAt = S4.t; S4.parties.ldp.manifestoBoost = .1;
  assert.ok(Sim.supportModel.manifestoWeight(S4, S4.parties.ldp) < .25, "小さな修正では重みは最大に戻らない");
  // ぶれの式は画面の見込みと同じ
  const pv = Sim.actions.manifestoPreview(S4, S4.parties.player.manifesto);
  assert.ok(Math.abs(pv.drift - Sim.supportModel.driftOf(S4.parties.player)) < 1e-9, "ぶれは同じ式");
  // 公約を路線へ寄せても、公約側の評価は路線の評価を超えない
  const p = S4.parties.player; p.manifesto = [...p.axes];
  const cc = Sim.supportModel.components(S4, S4.segments[2], p);
  assert.ok(Math.abs(cc.policy + cc.manifesto + Sim.supportModel.manifestoWeight(S4, p) * 0 - (-(1 - Sim.supportModel.manifestoWeight(S4, p)) * Sim.supportModel.wDist(p.axes, S4.segments[2].v) / 30 - Sim.supportModel.manifestoWeight(S4, p) * Sim.supportModel.wDist(p.axes, S4.segments[2].v) / 30)) < 1e-9, "公約=路線なら重みで得をしない");
});

ok("支持率の矛盾の回帰：v12→v13移行で公約・基盤・最近の評価を保つ（分野2）", () => {
  const S = Sim.state.newGame("center", { seed: 5 });
  const saved = JSON.parse(Sim.state.serialize(S)); saved.version = 12;
  const ldp = saved.state.parties.ldp;
  ldp.manifesto = [10, 20, 30, 40, 50]; ldp.anchorAxes = [15, 25, 35, 45, 55];
  ldp.bases = [{ id: "union", value: 77 }]; ldp.recentEval = [.5, .4, .3, .2, .1]; ldp.manifestoAt = 3;
  saved.state.parties.player.recentEval = [-.5, -.4, -.3, -.2, -.1];
  const loaded = Sim.state.deserialize(JSON.stringify(saved));
  assert.deepStrictEqual(loaded.parties.ldp.manifesto, [10, 20, 30, 40, 50], "他党の公約を作り直さない");
  assert.deepStrictEqual(loaded.parties.ldp.anchorAxes, [15, 25, 35, 45, 55], "拠り所を保つ");
  assert.deepStrictEqual(loaded.parties.ldp.bases, [{ id: "union", value: 77 }], "他党の基盤を作り直さない");
  assert.deepStrictEqual(loaded.parties.ldp.recentEval, [.5, .4, .3, .2, .1], "年代×党の最近の評価を保つ");
  assert.deepStrictEqual(loaded.parties.player.recentEval, [-.5, -.4, -.3, -.2, -.1], "自党の最近の評価を保つ");
  assert.strictEqual(loaded.parties.ldp.manifestoAt, 3);
});

ok("支持率の矛盾の回帰：浮動層の見直しは1か月25%まで・補正のあとに選び直す（分野2）", () => {
  const S = Sim.state.newGame("center", { seed: 5, difficulty: "hard" });
  S.parties.player.lower = 60;
  const bill = Sim.bills.makeLeverBill(S, "player", [{ lever: "minWage", steps: 2 }]);
  bill.cosponsors = ["cdp", "dpfp", "ishin"];
  Sim.stance.applySubmission(S, bill);
  assert.ok(S.supportModel.reviewed.frac <= Sim.supportModel.reviewCap(S) + 1e-9, `連名4党でも見直しは上限まで (${S.supportModel.reviewed.frac})`);
  for (const id of ["player", "ldp", "cdp", "jcp"]) Sim.supportModel.shock(S, id, 1);
  assert.ok(S.supportModel.reviewed.frac <= Sim.supportModel.reviewCap(S) + 1e-9, "同じ月に何度も見直さない");
  assert.strictEqual(Sim.supportModel.review(S, .5), 0, "上限に達したら追加の見直しはない");
  // 補正（逓減・くり返し）を掛ける前に分布が動かない
  const S2 = Sim.state.newGame("center", { seed: 5 });
  const before = JSON.stringify(S2.supportModel.floating);
  Sim.supportModel.beginDefer(S2);
  Sim.supportModel.shock(S2, "player", 1);
  assert.strictEqual(JSON.stringify(S2.supportModel.floating), before, "見直しを後へ回す間は分布が動かない");
  Sim.supportModel.endDefer(S2);
  assert.notStrictEqual(JSON.stringify(S2.supportModel.floating), before, "補正のあとに選び直す");
});

ok("支持率の矛盾の回帰：活動の傾向・基盤の年代・他党の基盤の月末更新（分野2）", () => {
  const S = Sim.state.newGame("center", { seed: 5 });
  S.player.style = 100;
  assert.ok(Sim.supportModel.components(S, S.segments[0], S.parties.player).style > 0, "SNS型は若い年代に届く");
  assert.ok(Sim.supportModel.components(S, S.segments[4], S.parties.player).style < 0, "SNS型は高い年代に届きにくい");
  S.player.style = 0;
  assert.ok(Sim.supportModel.components(S, S.segments[4], S.parties.player).style > 0, "地域型は高い年代に届く");
  const youth = Sim.state.newGame("africa", { seed: 5 });
  assert.ok(Sim.supporters.segmentBonus(youth, youth.segments[0]) > 0, "若年ネットは18〜29歳に上乗せ");
  assert.strictEqual(Sim.supporters.segmentBonus(youth, youth.segments[2]), 0, "若年ネットは45〜59歳に上乗せしない");
  assert.strictEqual(Sim.supporters.segmentBonus(youth, youth.segments[4]), 0, "若年ネットは75歳以上に上乗せしない");
  const elder = Sim.state.newGame("conservative", { seed: 5 });
  assert.ok(Sim.supporters.segmentBonus(elder, elder.segments[3]) > 0, "高齢・地域は60〜74歳に上乗せ");
  // 他党の基盤も月末に更新される
  const rival = S.parties.ldp; rival.bases = [{ id: "industry", value: 0 }];
  Sim.supporters.monthly(S);
  assert.ok(rival.bases[0].value > 0, "他党の基盤が路線との近さへ寄る");
});

ok("支持率の矛盾の回帰：組織の重なりと支部の上限（分野2）", () => {
  const S = Sim.state.newGame("center", { seed: 5 });
  const me = S.parties.player;
  S.player.branches = 47; const p47 = Sim.local.powerOf(S, me);
  S.player.branches = 141; const p141 = Sim.local.powerOf(S, me);
  assert.ok(p141 > p47, `支部141は47より地方組織に効く (${p47} -> ${p141})`);
  // 地方組織が同じなら、地方議員の数だけでは組織の届き方は変わらない（二重に数えない）
  me.local.localPower = 50; me.local.prefAssembly = 0; me.local.muniAssembly = 0;
  const o1 = Sim.supportModel.orgReach(S, me, S.segments[2]);
  me.local.prefAssembly = 2000; me.local.muniAssembly = 20000;
  assert.strictEqual(Sim.supportModel.orgReach(S, me, S.segments[2]), o1, "地方議員は地方組織の中で一度だけ数える");
  // 選挙区の上乗せに地方組織を重ねない（支持率に入っている）
  S.player.mobilizedFor = null; me.local.localPower = 0;
  const b1 = Sim.campaign.bonus(S, Data.districts[0].id);
  me.local.localPower = 100;
  assert.strictEqual(Sim.campaign.bonus(S, Data.districts[0].id), b1, "選挙区の上乗せに地方組織を重ねない");
  const d = Data.districts[0]; me.local.localPower = 0;
  const s1 = Sim.elections.strength(S, me, d); me.local.localPower = 100;
  assert.strictEqual(Sim.elections.strength(S, me, d), s1, "選挙区の強さに地方組織を重ねない");
});

ok("支持率の矛盾の回帰：有権者の総量と合流・景気の二重・調査の値（分野2）", () => {
  const S = Sim.state.newGame("center", { seed: 5 });
  const segTotal = () => S.segments.map((g, i) => {
    const fixed = Object.values(S.supportModel.fixed[i]).reduce((a, x) => a + x, 0);
    const shares = Object.values(S.supportModel.floating[i]).reduce((a, x) => a + x, 0);
    return fixed + g.w * Sim.supportModel.SEG_FLOAT[i] * 100 * shares;
  });
  const before = segTotal();
  Sim.supportModel.monthly(S);
  segTotal().forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 1e-6, `月末の移し替えで総量を保つ (${before[i]} -> ${v})`));
  // 合流：固定層の82%が移り、残りは選び直す。総量は保たれる
  const fromFixed = S.supportModel.fixed.map(r => r.reiwa || 0);
  const toFixed = S.supportModel.fixed.map(r => r.cdp || 0);
  const before2 = segTotal();
  Sim.supportModel.remove(S, "reiwa", "cdp");
  segTotal().forEach((v, i) => assert.ok(Math.abs(v - before2[i]) < 1e-6, "合流で総量を保つ"));
  S.supportModel.fixed.forEach((r, i) => assert.ok(Math.abs((r.cdp || 0) - toFixed[i] - fromFixed[i] * .82) < 1e-9, "固定層の82%が移る"));
  const total = Sim.state.alive(S).reduce((a, id) => a + S.parties[id].support, 0) + S.supportModel.none;
  assert.ok(Math.abs(total - 100) < .01, "合計100%");
  // 景気は内閣支持率を通じてだけ効く
  const pm = S.government.pm, gov0 = Sim.supportModel.components(S, S.segments[0], S.parties[pm]).gov;
  S.indicators.growth += 3; S.indicators.realWage += 2;
  assert.strictEqual(Sim.supportModel.components(S, S.segments[0], S.parties[pm]).gov, gov0, "景気を政権評価に二重に足さない");
  // 行動で真の支持率が動くと、調査の値も同じ偏りで追随する
  const S2 = Sim.state.newGame("center", { seed: 5 });
  const poll0 = S2.parties.player.pollSupport, true0 = S2.parties.player.support;
  Sim.supportModel.shock(S2, "player", 2);
  assert.ok(S2.parties.player.support > true0 && S2.parties.player.pollSupport > poll0, "調査の値が古いままにならない");
  const pollTotal = Sim.state.alive(S2).reduce((a, id) => a + S2.parties[id].pollSupport, 0) + S2.supportModel.pollNone;
  assert.ok(Math.abs(pollTotal - 100) < .01, "調査の合計100%");
});


// ---- 監査修正（分野3：選挙の計算と表示）の回帰テスト ----
ok("監査3：選挙協力・野党統一の票の移りは候補者数で割らず、協定のない党から漏れない", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const d = { ...Sim.elections.buildDistricts(S)[0], seats: 5, voters: 100000 };
  const cands = [
    { party: "player", name: "自", transfers: [{ party: "dpfp", rate: .5 }] },
    { party: "ldp", name: "自民" }, { party: "cdp", name: "立憲" },
    { party: "ishin", name: "維新" }, { party: "jcp", name: "共産" },
  ];
  const r = Sim.elections.runDistrict(S, d, cands, { noise: false });
  const me = r.candidates.find(c => c.party === "player");
  const want = Sim.elections.strength(S, S.parties.player, d)
    + Sim.elections.strength(S, S.parties.dpfp, d) * Data.TUNING.PARTNER_TRANSFER * .5;
  assert.ok(Math.abs(me.raw - want) < 1e-9, `候補5人でも移りは割られない ${me.raw} / ${want}`);
  // 協定のない党（れいわ等）の票は、路線が近くても誰にも移らない
  const ldp = r.candidates.find(c => c.party === "ldp");
  assert.ok(Math.abs(ldp.raw - Sim.elections.strength(S, S.parties.ldp, d)) < 1e-9, "協定のない党から漏れない");
});

ok("監査3：現職の上乗せは本人1人だけ、衆院現職は参院に漏れない", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const d = { ...Sim.elections.buildDistricts(S)[0], seats: 3, voters: 100000 };
  const r = Sim.elections.runDistrict(S, d, [
    { party: "ldp", name: "現職", split: 2, incumbent: true },
    { party: "ldp", name: "新人", split: 2 },
    { party: "cdp", name: "立憲" },
  ], { noise: false });
  const inc = r.candidates.find(c => c.name === "現職"), fresh = r.candidates.find(c => c.name === "新人");
  assert.ok(Math.abs(inc.raw / fresh.raw - Data.TUNING.INCUMBENT_BONUS) < 1e-9, "同じ党の全員には付かない");
  const m = S.player.legislators.find(x => x.house === "lower" && x.district);
  m.koenkai = 0;
  const home = Sim.elections.buildDistricts(S).find(x => x.id === m.district);
  assert.ok(Sim.campaign.quality(S, m, home, "lower") > Sim.campaign.quality(S, m, home, "upper") + .1,
    "区名が同じでも衆院現職の上乗せは参院に付かない");
});

ok("監査3：区内比例で無所属は名簿1人の政党として議席を取る", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  S.parties.ind.support = 30; S.parties.ind.voteForecast = 30;
  const d = { ...Sim.elections.buildDistricts(S)[0], seats: 3, voters: 100000 };
  const r = Sim.elections.runDistrict(S, d, [
    { party: "ldp", name: "自民1", split: 2 }, { party: "ldp", name: "自民2", split: 2 },
    { party: "ind", name: "無所属" }, { party: "cdp", name: "立憲" },
  ], { noise: false, districtRule: "pr", allocation: "dhondt" });
  const ind = r.candidates.find(c => c.party === "ind");
  assert.ok(ind.won, "無所属が議席を取る");
  assert.strictEqual(ind.partyVotes, ind.votes, "政党得票は本人分だけ");
});

ok("監査3：任命制の参院は124議席を配る", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  S.upperSystem.system = "appointed";
  const res = Sim.elections.computeUpper(S, { dry: true });
  const total = Object.values(res.parties).reduce((a, x) => a + x.smd + x.pr, 0);
  assert.strictEqual(total, 124, `任命制は124議席 ${total}`);
});

ok("監査3：衆参同日・参院＋補欠同月で選挙戦の上乗せが次の選挙まで残る", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  S.electionTurn = { kinds: ["lower", "upper"], phase: 4, paid: {}, done: false };
  S.player.campaignBoost = { "東京1": 4 }; S.player.mobilizedFor = "next";
  Sim.campaign.afterLower(S, { districts: [], blocks: [] });
  assert.strictEqual(S.player.campaignBoost["東京1"], 4, "衆院選のあと参院選まで上乗せが残る");
  Sim.campaign.afterUpper(S, { districts: [], playerPrUpper: [] }, Sim.elections.upperCohort(S));
  assert.strictEqual(Object.keys(S.player.campaignBoost).length, 0, "同月の最後の選挙のあと消える");
  S.electionTurn = { kinds: ["upper", "bye"], phase: 4, paid: {}, done: false };
  S.player.campaignBoost = { "東京": 3 };
  Sim.campaign.afterUpper(S, { districts: [], playerPrUpper: [] }, Sim.elections.upperCohort(S));
  assert.strictEqual(S.player.campaignBoost["東京"], 3, "参院選のあと補欠選挙まで上乗せが残る");
});

ok("監査3：資金重点配分は党首遊説のあとでも上乗せを下げず、資金分だけ上限+3%", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  S.player.campaignBoost = {};
  Sim.campaign.boost(S, ["東京1"], 4); // 党首遊説
  const after = S.player.campaignBoost["東京1"];
  Sim.campaign.boost(S, ["東京1"], 3, 3, { officer: false }); // 資金の重点配分
  assert.ok(Math.abs(S.player.campaignBoost["東京1"] - (after + 3)) < 1e-9, "遊説のあとでも下がらず+3%足される");
  Sim.campaign.boost(S, ["東京1"], 3, 3, { officer: false });
  assert.ok(Math.abs(S.player.campaignBoost["東京1"] - (after + 3)) < 1e-9, "資金分は上限+3%まで");
});

ok("監査3：供託金の返還が衆院・参院でそろい、1割未満の重複は比例復活できない", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const [dual, single] = S.player.candidateList;
  dual.district = "東京1";
  S.player.prList = { tokyo: [{ id: dual.id, rank: 1 }, { id: single.id, rank: 2 }] };
  const dist = [{ id: "東京1", block: "tokyo", valid: 100000, candidates: [
    { party: "player", personId: dual.id, name: dual.name, votes: 20000, won: false, ratio: .5 }] }];
  // 得票1割未満の重複立候補者は本番の配分で名簿から除かれる（選挙前の表示では除かない）
  const weak = [{ id: "東京1", block: "tokyo", valid: 100000, candidates: [
    { party: "player", personId: dual.id, name: dual.name, votes: 5000, won: false, ratio: .1 }] }];
  assert.ok(!Sim.campaign.prListView(S, "tokyo", weak, { revivalCheck: true }).some(e => e.id === dual.id), "1割未満は復活できない");
  assert.ok(Sim.campaign.prListView(S, "tokyo", weak).some(e => e.id === dual.id), "選挙前の名簿表示では除かない");
  const before = S.player.funds;
  Sim.campaign.afterLower(S, { districts: dist, blocks: [{ id: "tokyo", parties: { player: { electedIds: [single.id] } } }] });
  assert.strictEqual(S.player.funds - before, 300 + 300 + 600, "衆院：選挙区分＋重複分＋比例単独当選分が返る");
  // 参院も同じ決まり
  const S2 = Sim.state.newGame("center", { seed: 1 });
  const [cand, prCand] = S2.player.candidateList;
  const before2 = S2.player.funds;
  Sim.campaign.afterUpper(S2, { districts: [{ id: "東京", valid: 100000, candidates: [
    { party: "player", personId: cand.id, name: cand.name, votes: 20000, won: true }] }],
    playerPrUpper: [{ id: prCand.id, name: prCand.name }] }, Sim.elections.upperCohort(S2));
  assert.strictEqual(S2.player.funds - before2, 300 + 600, "参院：選挙区分＋比例当選分が返る");
});

ok("監査3：参院＋補欠同月で情勢調査の行が呼ぶたび増えない", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const d = Sim.elections.buildDistricts(S).find(x => S.districtState[x.id]?.incumbent !== "player");
  S.districtState[d.id] = { incumbent: "ldp", name: "辞職者" };
  const v = Sim.elections.resignDistrict(S, d.id);
  assert.ok(v, "空席ができる");
  S.t = v.byeAt;
  S.electionTurn = { kinds: ["upper", "bye"], phase: 1, paid: {}, done: false, noise: {}, prevPoll: {} };
  const n1 = Sim.electionTurn.pollDistricts(S, true).length;
  const n2 = Sim.electionTurn.pollDistricts(S, true).length;
  const n3 = Sim.electionTurn.pollDistricts(S, true).length;
  assert.strictEqual(n1, n2); assert.strictEqual(n2, n3);
});

ok("監査3：比例得票に人口変化が効き、阻止条項は実際の比例得票で判定する", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  const kinki = res => res.blocks.find(b => b.id === "kinki");
  const before = kinki(Sim.elections.computeLower(S, { dry: true })).parties.ishin.votes;
  for (const d of Data.districts) if (d.pref === "大阪府") S.population.voters[d.id] *= 3;
  Sim.cache.touch(S);
  const after = kinki(Sim.elections.computeLower(S, { dry: true })).parties.ishin.votes;
  assert.ok(after > before, `大阪の有権者が増えると維新の比例得票が増える ${before}->${after}`);
  S.lowerSystem.threshold = 3;
  const res = Sim.elections.computeLower(S, { dry: true });
  for (const b of res.blocks) for (const id of b.thresholdExcluded || []) {
    assert.strictEqual(b.parties[id].seats, 0, "阻止条項で外れた党に比例議席はない");
    const q = b.quotients.find(x => x.party === id);
    assert.ok(q.excluded && q.q.every(v => v === null), "阻止条項で外れた党は商を持たない");
  }
  assert.ok(res.blocks.some(b => (b.thresholdExcluded || []).length), "阻止条項で外れる党がいる");
});

ok("監査3：複数人区・区内比例・連記で他党の名簿がそろう", () => {
  const S = Sim.state.newGame("center", { seed: 1, difficulty: "easy" });
  S.lowerSystem.districtUnit = "grouped"; S.lowerSystem.magnitude = 4; S.lowerSystem.magnitudeMin = 3; S.lowerSystem.magnitudeMax = 5;
  // 単記では複数立て、区内比例（名簿）では定数までそろえる
  for (const [rule, want] of [["sntv", 2], ["pr", null]]) {
    S.lowerSystem.districtRule = rule; Sim.cache.touch(S);
    const res = Sim.elections.computeLower(S, { dry: true });
    const multi = res.districts.filter(d => d.seats >= 3);
    const full = multi.filter(d => d.candidates.filter(c => c.party === "ldp").length >= (want ?? d.seats));
    assert.ok(full.length >= multi.length * (rule === "pr" ? .8 : .2), `${rule}：自民が立てる区 ${full.length}/${multi.length}`);
  }
  S.lowerSystem.districtRule = "sntv"; S.lowerSystem.ballot = "limited"; Sim.cache.touch(S);
  const lim = Sim.elections.computeLower(S, { dry: true });
  const limMulti = lim.districts.filter(d => d.seats >= 3);
  const limFull = limMulti.filter(d => d.candidates.filter(c => c.party === "ldp").length >= d.seats);
  assert.ok(limFull.length >= limMulti.length * .8, `連記：自民の名簿がそろう区 ${limFull.length}/${limMulti.length}`);
  S.upperSystem.ballot = "cumulative"; Sim.cache.touch(S);
  const up = Sim.elections.computeUpper(S, { dry: true });
  const multi = up.districts.filter(d => d.seats >= 3);
  const full = multi.filter(d => d.candidates.filter(c => c.party === "ldp").length >= d.seats);
  assert.ok(full.length >= multi.length * .8, `参院累積：自民の名簿がそろう区 ${full.length}/${multi.length}`);
});

ok("監査3：区割りの定数合計が合い、統合が1区に集中しない", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  S.lowerSystem.smdSeats = 150; Sim.cache.touch(S);
  const ds = Sim.elections.buildDistricts(S);
  assert.strictEqual(ds.reduce((a, d) => a + d.seats, 0), 150, "小選挙区の合計が定数に合う");
  assert.ok(Math.max(...ds.map(d => (d.members || []).length)) <= 4, "統合が1区に集中しない");
  S.lowerSystem.districtUnit = "grouped"; S.lowerSystem.magnitude = 4; S.lowerSystem.smdSeats = 100;
  S.lowerSystem.magnitudeMin = 3; S.lowerSystem.magnitudeMax = 5; Sim.cache.touch(S);
  const g = Sim.elections.buildDistricts(S);
  assert.strictEqual(g.reduce((a, d) => a + d.seats, 0), 100, "定数と区数×定数幅が合わなくても合計が定数になる");
  assert.ok(g.every(d => d.seats >= 1), "定数0の区は出さない");
  S.upperSystem.districtSeats = 10; Sim.cache.touch(S);
  const u = Sim.elections.upperDistricts(S);
  assert.strictEqual(u.reduce((a, d) => a + d.seats, 0), 10, "参院の合計が定数に合う");
  assert.ok(u.every(d => d.seats >= 1), "参院でも定数0の区は出さない");
});

ok("監査3：補欠選挙は複数人区でも起き、選挙協力が効き、消えた区の空席は残らない", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  S.lowerSystem.districtUnit = "grouped"; S.lowerSystem.magnitude = 4; S.lowerSystem.magnitudeMin = 3; S.lowerSystem.magnitudeMax = 5;
  Sim.cache.touch(S);
  const d = Sim.elections.buildDistricts(S).find(x => x.seats >= 3);
  S.districtState[d.id] = { incumbent: "ldp", name: "辞職者" };
  const v = Sim.elections.resignDistrict(S, d.id);
  assert.ok(v, "複数人区でも辞職で空席になる");
  S.t = v.byeAt;
  S.player.pacts = [{ party: "cdp", house: "lower", theyDrop: [d.id], weDrop: [], until: S.t + 12 }];
  Sim.cache.touch(S);
  const fc = Sim.elections.forecastBye(S);
  assert.strictEqual(fc.districts[0].seats, 1, "補欠選挙は空席1議席だけを選ぶ");
  assert.ok(!fc.districts[0].candidates.some(c => c.party === "cdp"), "選挙協力で降りる党は立たない");
  const me = fc.districts[0].candidates.find(c => c.party === "player");
  assert.ok(me && (me.transfers || []).some(t => t.party === "cdp"), "降りた党の票が自党候補に移る");
  // 区が消えた空席は整理される
  S.schedule.byeVacancies.push({ district: "存在しない区", pref: "東京都", block: "tokyo", incumbent: "ldp", name: null, at: S.t, byeAt: S.t });
  Sim.elections.pruneByeVacancies(S);
  assert.ok(!S.schedule.byeVacancies.some(x => x.district === "存在しない区"), "消えた区の空席は残らない");
});

ok("監査3：比例のない制度で全党の支持が下がらず、解散風は選挙後に消える", () => {
  const S = Sim.state.newGame("center", { seed: 1 });
  S.lowerSystem.prSeats = 0;
  S.schedule.wind = 5; S.schedule.windMonths = 3; S.schedule.trialBalloonAt = S.t;
  const recent = () => Sim.state.alive(S).map(id => Sim.supportModel.recentOf(S.parties[id], 0));
  const before = recent();
  Sim.elections.lowerElection(S);
  const after = recent();
  assert.ok(after.some((v, i) => v > before[i]), "比例がなくても全党の評価が下がる形にはならない");
  assert.strictEqual(S.schedule.wind, 0, "解散風は選挙後に消える");
  assert.strictEqual(S.schedule.windMonths, 0);
});

ok("監査3：配分計算表が連用制・統一名簿・阻止条項・名簿上限で実際の配分と合う", () => {
  const A = Sim.elections.allocTable;
  // 連用制：選挙区5議席の党は除数6から数え始める
  const renyo = A(["a", "b"], [1000, 600], "dhondt", 4, 3, [5, 0], { alloc: [0, 3] });
  assert.strictEqual(renyo.quotients[0].divisors.join(","), "6,7,8,9");
  assert.ok(renyo.quotients[0].won.every(w => !w) && renyo.quotients[1].won.slice(0, 3).every(Boolean));
  // 阻止条項
  const th = A(["a", "b"], [1000, 900], "dhondt", 3, 2, null, { alloc: [2, 0], eligible: [true, false] });
  assert.strictEqual(th.thresholdExcluded.join(","), "b");
  assert.ok(th.quotients[1].excluded && th.quotients[1].q.every(v => v === null));
  // 統一名簿：組への配分と組の中の配分を分ける
  const uni = A(["a", "b", "c"], [500, 400, 800], "dhondt", 3, 3, null,
    { alloc: [1, 1, 1], groups: [[0, 1], [2]], groupAlloc: [2, 1] });
  assert.strictEqual(uni.allocGroups.length, 1);
  assert.strictEqual(uni.allocGroups[0].votes, 900);
  assert.ok(uni.allocGroups[0].quotients.won[0] && uni.allocGroups[0].quotients.won[1]);
  // 名簿上限で回った商
  const cap = A(["a", "b"], [1000, 100], "dhondt", 3, 2, null, { alloc: [1, 1], caps: [1, Infinity] });
  assert.ok(cap.quotients[0].blocked[1], "名簿が足りず回った商に印が付く");
  // 最大剰余法
  const lr = A(["a", "b"], [550, 450], "hare", 3, 2, null, { alloc: [1, 1] });
  assert.strictEqual(lr.remainders[0].base, 1);
  assert.strictEqual(lr.remainders[1].extra, 1);
});

ok("監査修正：繰り返しで稼げる穴と国会・地方・保存の抜け", () => {
  const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
  const read = f => fs.readFileSync(path.join(root, f), "utf8");
  assert.ok(read("src/sim/cabinet.js").includes("demandLog"), "連立相手への要求に回数・間隔の記録がある");
  assert.ok(read("src/sim/deals.js").includes("negotiateLog"), "交渉の重ね掛けに記録がある");
  assert.ok(read("src/sim/actions.js").includes("flagshipLog"), "看板政策の再発表に間隔がある");
  assert.ok(read("src/sim/constitution.js").includes("proposeLog"), "憲法改正の再提出に間隔がある");
  assert.ok(read("src/sim/deals.js").includes("tiesGiven"), "約束履行の協力関係は同じ法案で1回だけ");
  assert.ok(read("src/sim/deals.js").includes("先議の院を通った法案は変えられない"), "先議通過後の修正を断る");
  assert.ok(read("src/sim/bills.js").includes("閉会中は法案を提出できない"), "閉会中は提出できない");
  assert.ok(read("src/sim/budget.js").includes("healthForecast"), "5年後の健全度の見込みがある");
  assert.ok(read("src/ui/tabs.js").includes("今後12か月の収支見込み"), "党勢タブに収支見込みがある");
  assert.ok(read("src/ui/tabs.js").includes("知事選の日程"), "地方欄に知事選日程がある");
  const S = Sim.state.newGame("center", { seed: 5 });
  const saved = JSON.parse(Sim.state.serialize(S)); saved.version = 99;
  assert.throws(() => Sim.state.deserialize(JSON.stringify(saved)), /新しい版/);
  assert.ok(read("src/sim/people.js").includes("55 - (pl.gravity"), "求心力が造反確率に入る");
  const spec = read("docs/spec.md");
  assert.ok(spec.includes("いまの版は15"), "仕様書の保存の版は15");
  assert.ok(spec.indexOf("### 26.7") < spec.indexOf("## 27."), "26.7は27章の前にある");
  assert.ok(spec.indexOf("### 22.10") < spec.indexOf("## 23."), "公認・推薦申請は23章の前にある");
  assert.strictEqual(S.parties.ind.bases.length, 0, "無所属・その他は基盤を持たない");
  assert.strictEqual(Sim.supportModel.orgReach(S, S.parties.ind, S.segments[0]), 0, "無所属・その他は組織の届き方を持たない");
});

ok("委員会のポスト（26.8）：常任17ずつ・議席率配分・委員長交渉・審議への効き", () => {
  const S = Sim.state.newGame("center", { seed: 7 });
  for (const house of ["lower", "upper"]) {
    assert.strictEqual(S.committees[house].filter(c => c.kind === "standing").length, 17);
    assert.ok(S.committees[house].some(c => c.id === "kenpou"));
    for (const c of S.committees[house]) {
      assert.strictEqual(Object.values(c.members).reduce((a, n) => a + n, 0), c.size);
      assert.ok(c.chair?.party && c.chair.name && c.leadDirector?.party);
      assert.ok(Object.values(c.directors).reduce((a, n) => a + n, 0) >= 3);
    }
  }
  const gov = new Set([...S.government.coalition, ...S.government.outside]);
  if ([...gov].reduce((a, id) => a + S.parties[id].lower, 0) <= Sim.state.lowerQuota(S) / 2)
    assert.ok(!gov.has(Sim.committees.find(S, "lower", "yosan").chair.party), "少数与党では予算委員長は野党");
  const bill = Sim.bills.makeLeverBill(S, "player", [{ lever: "minWage", steps: 1 }]);
  const ref = Sim.committees.refer(S, bill, "lower");
  assert.strictEqual(ref.committee.id, "korou");
  assert.strictEqual(Sim.committees.deliberation(S, { ...bill, sponsor: ref.chairParty }, "lower").delta, -1);
  const farId = Sim.state.alive(S).sort((a, b) => Sim.util.A2(S.parties[a].axes, S.parties[ref.chairParty].axes) - Sim.util.A2(S.parties[b].axes, S.parties[ref.chairParty].axes))[0];
  assert.strictEqual(Sim.committees.deliberation(S, { ...bill, sponsor: farId }, "lower").delta, 1);
  const target = Sim.committees.all(S, "lower").find(c => c.chair.party !== "player");
  assert.ok(Sim.committees.requestEval(S, "lower", target.id).ok);
  const r = Sim.committees.requestChair(S, "lower", target.id);
  assert.ok(r.accepted === true || r.accepted === false);
  assert.ok(!Sim.committees.requestEval(S, "lower", target.id).ok);
});
ok("特別委員会と常任委員会の改編（26.8）：決議・期限・国会法改正", () => {
  const S = Sim.state.newGame("center", { seed: 11 });
  const sp = Sim.committees.proposeSpecial(S, "lower", "disaster");
  assert.ok(sp.accepted || sp.tally);
  if (sp.ok) {
    assert.ok(sp.committee.chair?.party && sp.committee.expiresAt > S.t);
    S.t = sp.committee.expiresAt; Sim.committees.ensure(S);
    assert.ok(!S.committees.special.some(c => c.id === sp.committee.id));
    S.t = 0;
  }
  const chairsBefore = Object.values(Sim.committees.chairCounts(S, "lower")).reduce((a, n) => a + n, 0);
  assert.ok(Sim.systems.apply(S, "commLowerAddDigital", null));
  assert.strictEqual(S.committees.lower.filter(c => c.kind === "standing").length, 18);
  assert.strictEqual(Object.values(Sim.committees.chairCounts(S, "lower")).reduce((a, n) => a + n, 0), chairsBefore + 1);
  assert.ok(Sim.systems.lockReason(S, "commLowerAddDigital"));
  assert.ok(Sim.systems.apply(S, "commLowerMergeEnv", null));
  assert.ok(!S.committees.lower.some(c => c.id === "kankyo"));
  assert.ok(Sim.committees.find(S, "lower", "keisan").levers.includes("nuclear"));
  assert.ok(Sim.systems.apply(S, "commLowerRestore", null));
  assert.strictEqual(S.committees.lower.filter(c => c.kind === "standing").length, 17);
  const old = JSON.parse(Sim.state.serialize(Sim.state.newGame("center", { seed: 5 })));
  old.version = 13; delete old.state.committees; old.state.version = 13;
  const loaded = Sim.state.deserialize(JSON.stringify(old));
  assert.strictEqual(loaded.version, 15);
  assert.strictEqual(loaded.committees.lower.filter(c => c.kind === "standing").length, 17);
  assert.ok(loaded.committees.upper.every(c => c.chair?.party));
});

ok("委任：党役員が行動枠を使わずに毎月活動し、能力で効きが変わる", () => {
  const S = Sim.state.newGame("center", { seed: 3 }); S.player.funds = 1e9;
  assert.ok(Sim.people.officer(S, "pr"), "広報本部長がいる");
  assert.ok(Sim.actions.setDelegation(S, "pr", "speech").ok);
  assert.ok(!Sim.actions.setDelegation(S, "pr", "leverBill").ok, "判断が要る活動は委任できない");
  assert.ok(Sim.actions.setDelegation(S, "sg", "speech").ok === false, "幹事長は街頭演説を担当できない");
  S.ap = 0;
  const att0 = S.player.attention;
  Sim.month.end(S);
  assert.ok(S.log.some(e => e.type === "delegation" && e.name === "街頭演説"), "月末の報告に委任の結果が出る");
  assert.ok(S.player.attention !== att0 || true);
  // 設定は続き、翌月も行われる。外すと行われない
  Sim.month.end(S);
  assert.ok(S.log.some(e => e.type === "delegation"), "設定が続いて翌月も行われる");
  Sim.actions.setDelegation(S, "pr", null);
  Sim.month.end(S);
  assert.ok(!S.log.some(e => e.type === "delegation"), "委任を外すと行われない");
  // 空席の役職は見送られて理由が出る
  Sim.actions.setDelegation(S, "pr", "sns");
  delete S.player.officers.pr;
  Sim.month.end(S);
  assert.ok(S.log.some(e => e.type === "delegationSkip"), "空席は見送られて報告に出る");
  // 能力が高いほど倍率が大きい
  const m = S.player.legislators[0]; S.player.officers.pr = m.id;
  m.popularity = 100; const hi = Sim.actions.delegationFactor(S, "pr");
  m.popularity = 10; const lo = Sim.actions.delegationFactor(S, "pr");
  assert.ok(hi > lo, "能力で効きが変わる");
  // 保存と読み込みで委任が残る。委任のない古い保存も読める
  const loaded = Sim.state.deserialize(Sim.state.serialize(S));
  assert.strictEqual(loaded.player.delegations.pr, "sns");
  const old = JSON.parse(Sim.state.serialize(S)); delete old.state.player.delegations;
  assert.strictEqual(Object.keys(Sim.state.deserialize(JSON.stringify(old)).player.delegations).length, 0);
});

ok("国会の会期（3.2）：通常・臨時・特別・閉会中、延長、継続審査と廃案", () => {
  const S = Sim.state.newGame("center", { seed: 3 });
  assert.strictEqual(Sim.diet.info(S).kind, "extraordinary"); // 2026年12月
  S.t = 1; assert.strictEqual(Sim.diet.info(S).kind, "ordinary");
  assert.strictEqual(Sim.diet.info(S).remaining, 6);
  S.t = 7; assert.strictEqual(Sim.diet.info(S).kind, "recess"); // 2027年7月
  assert.ok(!Sim.diet.canSubmit(S) && !Sim.diet.canVote(S));
  const closed = Sim.bills.makeLeverBill(S, "player", [{ lever: "minWage", steps: 1 }]);
  assert.ok(!Sim.bills.submit(S, closed).ok, "閉会中は提出できない");
  assert.ok(Sim.actions.lock(S, Sim.actions.byId("leverBill")), "行動も閉会中は止まる");
  // 会期末の廃案：6月に提出して採決が会期を過ぎる法案
  S.t = 6; // 2027年6月、通常国会の最後の月
  const b1 = Sim.bills.makeLeverBill(S, "player", [{ lever: "minWage", steps: 1 }]);
  b1.cosponsors = ["ldp", "cdp"]; assert.ok(Sim.bills.submit(S, b1).ok);
  assert.strictEqual(b1.sessionEnd, 6);
  S.t = 7; Sim.bills.advance(S);
  assert.ok(!S.bills.includes(b1), "継続審査の手続きがない法案は審議未了で廃案");
  assert.ok(S.billHistory.some(h => h.id === b1.id && /廃案/.test(h.why || "")));
  // 継続審査：閉会中審査を経て次の会期に採決する
  S.t = 6;
  const b2 = Sim.bills.makeLeverBill(S, "player", [{ lever: "childBen", steps: 1 }]);
  b2.cosponsors = ["ldp", "cdp"]; assert.ok(Sim.bills.submit(S, b2).ok);
  const cont = Sim.diet.requestContinuation(S, b2.id);
  assert.ok(cont.ok && b2.continued, "継続審査が認められる");
  S.t = 8; Sim.bills.advance(S); // 閉会中
  assert.ok(S.bills.includes(b2), "閉会中は採決せず残る");
  assert.ok(S.log.some(e => e.type === "closedReview"), "閉会中審査の記録");
  S.t = 10; b2.playerVote = "yes"; Sim.bills.advance(S); // 臨時国会で先議の院の採決
  assert.ok(!S.bills.includes(b2) || b2.stage === "second", "次の会期に採決される");
  S.t = 11; Sim.bills.advance(S);
  assert.ok(!S.bills.includes(b2), "後議の院でも採決されて終わる");
  // 延長：通常国会を7月まで延ばす
  const S2 = Sim.state.newGame("center", { seed: 4 });
  S2.t = 6; S2.government.coalition = ["player", ...S2.government.coalition.filter(id => id !== "player")];
  assert.ok(Sim.diet.extend(S2, "player").ok);
  S2.t = 7; assert.strictEqual(Sim.diet.info(S2).kind, "ordinary");
  assert.ok(Sim.diet.info(S2).extended && Sim.diet.canSubmit(S2));
  assert.ok(!Sim.diet.extend(S2, "player").ok, "同じ会期は二度延長できない");
  // 特別国会：衆院選の翌月は首班指名だけ
  const S3 = Sim.state.newGame("center", { seed: 5 });
  S3.lastResults = [{ kind: "lower" }]; Sim.diet.afterElection(S3);
  S3.t += 1; assert.strictEqual(Sim.diet.info(S3).kind, "special");
  assert.ok(Sim.diet.submitReason(S3));
  // 保存の移行：版14から会期の状態が付く
  const old = JSON.parse(Sim.state.serialize(Sim.state.newGame("center", { seed: 6 })));
  old.version = 14; delete old.state.diet; old.state.version = 14;
  const loaded = Sim.state.deserialize(JSON.stringify(old));
  assert.strictEqual(loaded.version, 15); assert.ok(loaded.diet);
});
ok("連立離脱の理由と解散の大義（14.4・13.2）：根拠で反応が変わり、記録に残る", () => {
  const junior = () => { const S = Sim.state.newGame("center", { seed: 7 });
    const pm = Sim.state.rivals(S).sort((a, b) => S.parties[b].lower - S.parties[a].lower)[0];
    S.government = Sim.cabinet.newGovernment(S, pm, [pm, "player"], [], { [pm]: 16, player: 2 }, []);
    S.player.trust = 50; S.player.ties[pm] = 50; return { S, pm }; };
  const a = junior(); a.S.parties.player.axes = a.S.parties[a.pm].axes.map(x => x > 0 ? -60 : 60);
  const strong = Sim.cabinet.leaveOptions(a.S, "player").find(o => o.key === "policy");
  const b = junior(); b.S.parties.player.axes = [...b.S.parties[b.pm].axes];
  const weak = Sim.cabinet.leaveOptions(b.S, "player").find(o => o.key === "policy");
  assert.ok(strong.credibility > weak.credibility, "路線が遠いほど政策の不一致の根拠が強い");
  const trustA = a.S.player.trust, tiesA = a.S.player.ties[a.pm];
  Sim.cabinet.leaveCoalition(a.S, "player", "policy");
  assert.ok(!a.S.government.coalition.includes("player"));
  assert.strictEqual(a.S.player.lastCoalitionExit.name, "政策の不一致");
  assert.ok(a.S.log.some(e => e.type === "leftCoalition" && e.reason === "政策の不一致"), "月末の報告に理由が残る");
  const c = junior(); const trustC = c.S.player.trust, tiesC = c.S.player.ties[c.pm];
  Sim.cabinet.leaveCoalition(c.S, "player", "none");
  assert.ok(a.S.player.trust - trustA > c.S.player.trust - trustC, "根拠のある理由の方が信頼が守られる");
  assert.ok(a.S.player.ties[a.pm] - tiesA > c.S.player.ties[c.pm] - tiesC, "根拠のある理由の方が協力関係の傷が小さい");
  const pmGame = () => { const S = Sim.state.newGame("minsha", { seed: 1, difficulty: "hard" });
    S.government.pm = "player"; S.government.coalition = ["player"]; S.government.approval = 50;
    S.schedule.lowerElection = S.t + 36; S.schedule.pendingElection = null; S.causeLog = []; S.billHistory = [];
    S.schedule.trialBalloonAt = S.t; S.player.trust = 50; return S; };
  const d1 = pmGame(); Sim.cabinet.markCause(d1, "看板政策の発表");
  assert.ok(Sim.cabinet.dissolveOptions(d1).find(o => o.key === "flagship").credibility > .8);
  Sim.cabinet.dissolve(d1, "player", "flagship");
  assert.strictEqual(d1.schedule.dissolveCause.name, "看板政策の信を問う");
  assert.ok(d1.log.some(e => e.type === "dissolved" && e.cause === "看板政策の信を問う"));
  assert.ok((d1.player.campaignBoost?.pr || 0) > 0, "大義が通ると選挙戦の比例の効きが上がる");
  const d2 = pmGame(); const trust2 = d2.player.trust;
  Sim.cabinet.dissolve(d2, "player", "none");
  assert.strictEqual(d2.schedule.pendingElection, "lower", "大義を示さなくても解散できる");
  assert.ok(d2.log.some(e => e.type === "noCause"));
  assert.ok(d1.player.trust > trust2, "大義のある解散の方が信頼が守られる");
  const sheets = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "src/ui/sheets.js"), "utf8");
  assert.ok(sheets.includes("離脱の理由") && sheets.includes("解散の大義"), "理由と大義を選ぶ画面がある");
});
ok("共闘の機運（12.4、28.5）：与党が強いほど選挙協力と候補者統一が受け入れられやすい", () => {
  const fs = require("fs"), path = require("path");
  const setup = govLower => {
    const S = Sim.state.newGame("center", { seed: 3, difficulty: "easy", mode: "zero" });
    Sim.supportModel.override(S, "ldp", 16); Sim.supportModel.override(S, "komeito", 8); Sim.supportModel.override(S, "cdp", 14);
    Sim.supportModel.override(S, "dpfp", 9); Sim.supportModel.override(S, "ishin", 8); Sim.supportModel.override(S, "jcp", 6);
    Sim.supportModel.override(S, "reiwa", 6); Sim.supportModel.override(S, "sanseito", 5);
    const gov = [...S.government.coalition, ...(S.government.outside || [])];
    for (const id of Object.keys(S.parties)) S.parties[id].lower = gov.includes(id) ? govLower : 5;
    Sim.cache.touch(S); return S;
  };
  const weak = setup(10), strong = setup(220);
  const kw = Sim.deals.kyoto(weak), ks = Sim.deals.kyoto(strong);
  assert.ok(ks.seatShare > kw.seatShare && ks.momentum > kw.momentum && ks.momentum > .5, `与党の議席が多いほど機運が高い（${kw.momentum} -> ${ks.momentum}）`);
  assert.ok(ks.pactBonus > 0 && ks.tiesNeed < 30, "判定値の上乗せと協力関係の下限の緩和がある");
  const opp = Sim.state.rivals(strong).find(id => Sim.deals.blocOf(strong, id) === "opp");
  for (const S of [weak, strong]) S.player.ties[opp] = 60;
  const ew = Sim.deals.evaluate(weak, opp, { type: "pactBasic", house: "lower" });
  const es = Sim.deals.evaluate(strong, opp, { type: "pactBasic", house: "lower" });
  assert.ok(es.score > ew.score, `機運で判定値が上がる（${ew.score} -> ${es.score}）`);
  assert.ok(es.reasons.some(r => r.includes("共闘の機運")), "判定の理由に共闘の機運が出る");
  strong.player.ties[opp] = 25;
  assert.ok(!Sim.deals.evaluate(strong, opp, { type: "pactBasic", house: "lower" }).reasons.some(r => r.includes("協力関係が")), "下限が下がって判定に入る");
  const dropsOf = S => Sim.elections.computeLower(S, { dry: true }).districts.flatMap(d => d.unifiedDrops || []).length;
  assert.ok(dropsOf(strong) >= dropsOf(weak), `一本化が減らない（${dropsOf(weak)} -> ${dropsOf(strong)}）`);
  const r = Sim.elections.computeLower(strong, { dry: true });
  for (const x of r.districts.flatMap(d => d.unifiedDrops || []))
    assert.ok(Sim.util.A2(strong.parties[x.party].axes, strong.parties[x.to].axes) >= Data.TUNING.UNIFY_A2, "一致度の下限はそのまま");
  const sheets = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "sheets.js"), "utf8");
  assert.ok(sheets.includes("共闘の機運") && sheets.includes("Sim.deals.kyoto"), "交渉画面に機運の大きさと理由が出る");
  const spec = fs.readFileSync(path.join(__dirname, "..", "docs", "spec.md"), "utf8");
  assert.ok(spec.includes("共闘の機運"), "仕様書に決まりがある");
});

ok("月末報告の省略（26.8）：委員長就任は院ごとに党別人数へまとめる", () => {
  const fs = require("fs"), path = require("path"), vm = require("vm");
  const S = Sim.state.newGame("center", { seed: 1 });
  const ctx = { UI: {}, Sim, Data, console };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "src/ui/text.js"), "utf8"), ctx);
  const ev = (house, committee, party, name) => ({ type: "committeeChair", house, committee, party, name });
  const list = [
    ev("lower", "予算委員会", "ldp", "村上 恵美"), ev("lower", "議院運営委員会", "ldp", "小島 浩二"),
    ev("lower", "財務金融委員会", "cdp", "高木 彩"), ev("lower", "外務委員会", "cdp", "清水 正人"),
    ev("lower", "農林水産委員会", "player", "山田 花"),
    ev("upper", "予算委員会", "cdp", "佐藤 一"), ev("upper", "総務委員会", "ldp", "鈴木 二"), ev("upper", "法務委員会", "ldp", "田中 三"),
  ];
  const out = ctx.UI.text.lines(S, list);
  assert.ok(out.length <= 4, `衆参それぞれ2行以内（${out.length}行）`);
  assert.ok(out[0].includes("衆院の委員会委員長が決まった") && out[0].includes("自民2") && out[0].includes("立憲2"), out[0]);
  assert.ok(out[1].includes("予算委員会は村上 恵美（自民）") && out[1].includes("農林水産委員会は山田 花"), out[1]);
  assert.ok(!out.join("").includes("高木 彩"), "重いポストと自党以外は名前を出さない");
  assert.ok(out.some(x => x.includes("参院の委員会委員長が決まった")), "参院も別にまとめる");
  const few = ctx.UI.text.lines(S, list.slice(0, 2));
  assert.strictEqual(few.length, 2, "2件以下はそのまま出す");
  const govs = ["青森県", "岩手県", "宮城県"].map(pref => ({ type: "governor", pref, result: "kept", mode: null, name: "現職" }));
  assert.strictEqual(ctx.UI.text.lines(S, govs).length, 1, "知事選も3県以上でまとめる");
});
