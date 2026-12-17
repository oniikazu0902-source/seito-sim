// 仕様 25.9
const assert = require("node:assert");
const { load } = require("./load");
const api = load();

// 9.1 一致度
assert.strictEqual(api.agreement([50,50,50,50,50],[50,50,50,50,50],[1,1,1,1,1]), 1);
assert.strictEqual(api.agreement([0,50,50,50,50],[100,50,50,50,50],[0,1,1,1,1]), 1);

// 12章 配分方式
assert.deepStrictEqual(api.allocate([100,60,30],5,"dhondt"), [3,2,0]);
assert.deepStrictEqual(api.allocate([100,60,30],5,"sainte"), [3,1,1]);

// 8.4 健全度の初期値
const health = api.fiscalHealth(api.defaultFiscal());
assert.ok(Math.abs(health - 55) < 8, `health=${health}`);

// 開始モード・難易度（2章）
api.newGame("minsha", { seed: 42 });
assert.strictEqual(api.S.lower, 6); assert.strictEqual(api.S.upper, 3);
assert.strictEqual(api.S.difficulty, "easy");
api.newGame("minsha", { seed: 42, mode: "zero", difficulty: "hard" });
assert.strictEqual(api.S.lower, 0);
assert.strictEqual(api.S.rivals.find(r => r.name === "自由民主党").seats, 316);

// 7.6 提出要件
api.newGame("minsha", { seed: 1 });
assert.strictEqual(api.canSubmit(false, []).ok, false);
assert.ok(api.canSubmit(false, api.S.rivals.slice(0,3)).ok);

// 19.1 参院の改選で、改選されない組が変わらない
api.newGame("minsha", { seed: 7 });
const upperB0 = api.S.upperB;
for (let i = 0; i < 19; i++) api.nextMonth(); // 2028年7月
assert.strictEqual(api.S.upperB, upperB0);

// 25.5 再現性 + 範囲 + 25.7 保存
function run120() {
  const a = load(); a.newGame("center", { seed: 123 });
  for (let i = 0; i < 120; i++) { a.doAction(i % 6); a.nextMonth(); }
  return a;
}
const a1 = run120(), a2 = run120();
assert.strictEqual(JSON.stringify(a1.S), JSON.stringify(a2.S));
assert.ok(Number.isFinite(a1.S.support) && a1.S.support >= .2 && a1.S.support <= 60);
assert.ok(a1.S.trust >= 0 && a1.S.trust <= 100);
const saved = a1.serialize(); const b = load(); b.deserialize(saved);
assert.strictEqual(JSON.stringify(b.S), JSON.stringify(a1.S));

// 7.5 自由な法案 / 11.4 取引 / 14.3 連立 / 20章 憲法 / 22.4 地方
api.newGame("center", { seed: 5 });
assert.ok(api.createCustomBill([{lever:"minWage",steps:1}], "bonds").ok);
assert.strictEqual(api.createCustomBill([{lever:"minWage",steps:1},{lever:"vatStd",steps:1},{lever:"childBen",steps:1}], "bonds").ok, false);
const r0 = api.S.rivals[0];
assert.ok(Number.isFinite(api.evaluateDeal(r0, null, null).score));
api.formGovernment(); assert.ok(api.S.government.coalition.length >= 1);
assert.ok(api.proposeAmendment("upperSystem").includes("発議") || api.proposeAmendment("upperSystem").includes("要る"));
assert.ok(api.runLocalElection().includes("統一地方選"));
api.makeBudget({social:99}); assert.strictEqual(api.S.fiscal.draftBudget.social, 5);
// 残りの相違：他党法案・連名・自党投票・参院採決・憲法・格差・地方初期値・保存
api.newGame("center",{seed:11});
assert.strictEqual(api.S.rivals[0].local.prefAssembly,1267); // 22.2 総務省2025-12-31
const sysBill=api.startBill("pr"); assert.ok(sysBill&&sysBill.kind==="system"); // 7.3 判定値で採決
assert.ok(Number.isFinite(api.billScore(api.S.rivals[0],sysBill)));
api.setPlayerVote(sysBill.id,"no"); assert.strictEqual(sysBill.playerVote,"no"); // 9.5
for(let i=0;i<4;i++)api.nextMonth();
assert.ok(api.S.billHistory.some(b=>b.id===sysBill.id)); // 衆院→参院を経て決着
api.newGame("center",{seed:12});
for(let i=0;i<24;i++)api.nextMonth();
assert.ok(api.S.bills.length+api.S.billHistory.length>0); // 7.6 他党・閣法
assert.ok(api.courtVerdict("lower",1.5)==="合憲");
assert.throws(()=>api.deserialize(JSON.stringify({version:1,state:{}})),/以前の版/); // 25.7
console.log("all tests passed");
