// 仕様 25.2, 25.9 Node で src を index.html と同じ順に読み込む
const fs = require("fs"), path = require("path"), vm = require("vm");
const MANIFEST = require("../src/manifest.js");
function load() {
  const ctx = { console, Math, JSON, Object, Array, Number, String, Boolean, Date, Set, Map, Error };
  vm.createContext(ctx);
  const code = MANIFEST.map(f => fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8")).join("\n;\n") + "\n;globalThis.__api={Sim,Data};";
  vm.runInContext(code, ctx, { filename: "src.js" });
  return ctx.__api;
}
module.exports = { load };
