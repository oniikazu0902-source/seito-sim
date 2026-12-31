// 読み込み順（index.html と tools/load.js で共通）。仕様 25.2
const MANIFEST = [
  "core/namespace.js", "core/util.js", "core/rng.js", "core/cache.js",
  "data/tuning.js", "data/parties.js", "data/levers.js", "data/bills.js", "data/committees.js", "data/fiscal.js", "data/schedule.js", "data/districts.js", "data/names.js", "data/scenarios.js",
  "sim/supporters.js", "sim/support.js", "sim/state.js", "sim/votes.js", "sim/diet.js", "sim/bills.js", "sim/systems.js", "sim/stance.js", "sim/deals.js", "sim/elections.js", "sim/campaign.js", "sim/stronghold.js",
  "sim/people.js", "sim/cabinet.js", "sim/committees.js", "sim/budget.js", "sim/indicators.js", "sim/local.js", "sim/partyFinance.js", "sim/realign.js",
  "sim/constitution.js", "sim/schedule.js", "sim/review.js", "sim/events.js", "sim/actions.js", "sim/electionTurn.js", "sim/month.js",
];
// 画面（ブラウザだけ）
const UI_FILES = ["ui/text.js", "ui/common.js", "ui/setup.js", "ui/game.js", "ui/sheets.js", "ui/tabs.js", "ui/election.js", "ui/campaignTurn.js", "ui/stronghold.js", "ui/app.js"];
if (typeof module !== "undefined") module.exports = MANIFEST;
