// 仕様 25.2, 25.9 Node で logic.js を読み込む
const fs = require("fs"), path = require("path"), vm = require("vm");
function load() {
  const code = fs.readFileSync(path.join(__dirname, "..", "logic.js"), "utf8");
  const ctx = { console, Math, JSON, Object, Array, Number, String, Boolean, Date };
  vm.createContext(ctx);
  vm.runInContext(code + "\n;globalThis.__api={newGame,doAction,nextMonth,actions,agreement,weightedDistance,allocate,fiscalHealth,defaultFiscal,billScore,canSubmit,submitLeverBill,createCustomBill,submitCustomBill,evaluateDeal,negotiate,formGovernment,proposeAmendment,runLocalElection,makeBudget,serialize,deserialize,reviewScore,billScore,policyEval,idealValue,setPlayerVote,pendingVotes,respondOffer,startBill,advanceOtherBills,courtVerdict,migrate,tallyBill,get S(){return S},set S(v){S=v}};", ctx);
  return ctx.__api;
}
module.exports = { load };
