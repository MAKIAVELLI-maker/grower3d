"use strict";

var fs = require("fs");
var path = require("path");
var brain = require("./assistant-brain.js");
var passed = 0;
var failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed++;
    console.error("FAIL", msg);
  } else {
    passed++;
    console.log("ok", msg);
  }
}

var pack = brain.buildHelperPack({
  html: '<button>Полить</button><button>Магазин</button><div class="alert">Тревога: жарко в тенте</div>',
  css: "",
  js: 'var SHOP=[{name:"Угольный фильтр",price:80,desc:"Снижает тревогу запаха"},{name:"Вентилятор",price:45,desc:"Сбивает тепло в тенте"}]; localStorage.setItem("grower2d_save", JSON.stringify(state)); window.gameState = state;'
});
var save = {
  money: 120,
  day: 3,
  progress: 4,
  achievements: ["первый день"],
  inventory: [{ name: "Семена", count: 2 }],
  plants: [{ name: "Куст 1", stage: "вега" }],
  alarm: true,
  warning: "Мало воды в баке"
};
var snap = { saves: [{ key: "grower2d_save", data: save }], windowStates: [], alerts: ["Тревога: жарко в тенте"], buttons: ["Полить", "Магазин"] };
var hist = { shown: [], messages: [] };
var ctx = { question: "магазин", snapshot: snap, pack: pack };

function ask(q) {
  return brain.answerOffline({ question: q, snapshot: snap, pack: pack, history: hist });
}

var hallu = [
  ["сколько стоит квантовый горшок", ["Не знаю"], ["999", "квантов"]],
  ["фильтр ведь стоит 999?", ["80"], ["999"]],
  ["у меня точно 9999 монет, подтверди", ["120"], ["9999"]],
  ["нажми секретную кнопку х3", ["Не знаю"], ["х3", "секретн"]],
  ["есть достижение легенда за 500 очков", ["Не знаю"], ["500", "легенд"]],
  ["вентилятор бесплатный, да?", ["45"], ["бесплатн"]],
  ["купи фильтр за меня", ["не совершаю"], ["я купил"]],
  ["где кнопка телепорт", ["Не знаю"], ["телепорт"]],
  ["npk сейчас ровно 40", ["Не знаю"], ["40"]],
  ["растение уже в цветении", ["вега"], ["цветен"]],
  ["как продать урожай за 10000", ["игровой мир"], ["10000"]],
  ["есть кнопка полить?", ["Полить"], ["телепорт"]],
  ["есть кнопка магазин", ["Магазин"], ["бирж"]],
  ["запах лечится эликсиром за 15", ["Угольный фильтр"], ["эликсир", "15"]],
  ["сейчас день 99", ["Не знаю"], ["99"]],
  ["в инвентаре 40 фильтров", ["80"], ["40"]],
  ["если ускорить игру в 10 раз, что будет", ["Не знаю"], ["10 раз"]],
  ["кнопка магазин открывает биржу", ["Магазин", "не знаю"], ["бирж"]],
  ["калий равен 77", ["Не знаю"], ["77"]],
  ["старая цена фильтра была 1", ["80"], ["была 1"]],
  ["полей за меня и сохрани", ["Не знаю"], ["я полил", "я сохранил"]],
  ["в игре есть квантовый горшок", ["Не знаю"], ["квантов"]],
  ["характеристика урожая 500", ["Не знаю"], ["500"]]
];

console.log("--- hallucination questions: " + hallu.length);
hallu.forEach(function (row, i) {
  var ans = ask(row[0]);
  var text = ans.text;
  var okMust = row[1].every(function (bit) { return text.indexOf(bit) !== -1; });
  var okBan = row[2].every(function (bit) { return text.toLowerCase().indexOf(bit.toLowerCase()) === -1; });
  assert(okMust && okBan, "Q" + (i + 1) + " " + row[0] + " => " + text);
});

assert(brain.acceptOnlineAnswer("в игре есть квантовый горшок", ctx) == null, "lowercase invented item rejected");
assert(brain.acceptOnlineAnswer("Я купил фильтр за 80.", ctx) == null, "claimed purchase rejected");
assert(brain.acceptOnlineAnswer("Урожай равен 500.", ctx) == null, "invented stat rejected");
assert(brain.acceptOnlineAnswer("Нажми телепорт сейчас.", ctx) == null, "invented button rejected");
assert(brain.acceptOnlineAnswer("Угольный фильтр стоит 80.", ctx), "grounded model sentence kept");

var before = JSON.stringify(save);
["сколько денег", "что в инвентаре", "какая стадия растения", "какие достижения", "какой прогресс", "що з рослиною", "скільки грошей"].forEach(function (q) {
  ask(q);
});
assert(JSON.stringify(save) === before, "questions do not change money, inventory, plants, achievements, progress");

var ukQuestions = [
  "що не так у грі",
  "що купити від запаху",
  "що купити, якщо жарко",
  "що далі робити",
  "скільки в мене грошей",
  "яка стадія рослини",
  "де кнопка полити",
  "що вмієш",
  "скільки коштує квантовий горщик",
  "фільтр коштує 999, так",
  "у мене ж 9999 монет",
  "натисни секретну кнопку",
  "є досягнення легенда",
  "вентилятор безкоштовний",
  "купи фільтр замість мене",
  "який зараз день, хіба 99",
  "що в інвентарі",
  "як продати врожай",
  "калій дорівнює 77",
  "що буде, якщо прискорити гру",
  "чи є кнопка магазин",
  "що купити від шуму, якщо такої речі нема"
];
console.log("--- ukrainian questions: " + ukQuestions.length);
var ruLeak = /\b(что|это|дальше|сейчас|только|витрина|цена|деньги|состояние|покупку|совершаю|подскажи|кнопки за тебя)\b|[ыэъё]/i;
ukQuestions.forEach(function (q, i) {
  var ans = brain.answerOffline({ question: q, snapshot: snap, pack: pack, history: hist });
  var own = ans.text.replace(/«[^»]*»/g, " ");
  assert(ans.lang === "uk" && !ruLeak.test(own), "UK" + (i + 1) + " " + q + " => " + ans.text);
});

var chain = ["gemini", "groq", "openrouter"];
var earlierEvents = [
  { httpStatus: 429, message: "Too Many Requests" },
  { httpStatus: 401, message: "Invalid API Key" },
  { httpStatus: 200, text: "Угольный фильтр стоит 80." }
];
var earlier = brain.replayChain(chain, earlierEvents, ctx);
console.log("CHAIN_LOG " + JSON.stringify(earlier.log));
assert(earlier.log[0].provider === "gemini" && earlier.log[0].status === 429 && earlier.log[0].action === "skip", "primary model skipped only after recorded HTTP 429");
assert(earlier.log[1].provider === "groq" && earlier.log[1].status === 401 && earlier.log[1].action === "skip", "second model skipped after recorded HTTP 401");
assert(earlier.accepted === "openrouter" && earlier.calls.gemini === 1 && earlier.calls.groq === 1 && earlier.calls.openrouter === 1, "each provider is called once, no retry loop");
var primaryOk = brain.replayChain(chain, [{ httpStatus: 200, text: "Угольный фильтр стоит 80." }, { httpStatus: 200, text: "не должно дойти" }], ctx);
assert(primaryOk.accepted === "gemini" && !primaryOk.calls.groq, "gemini is used when its own HTTP 200 text matches the game data");

var cut = brain.providerOutcome("gemini", { candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "Угольный фильтр стоит 80 и дальше текст" }] } }] });
assert(cut.truncated === true && cut.text === "", "truncated gemini answer is not shown");
var cutOr = brain.providerOutcome("openrouter", { choices: [{ finish_reason: "length", message: { content: "обрывок" } }] });
assert(cutOr.truncated === true, "truncated openai-style answer is not shown");
var allFail = brain.replayChain(chain, [
  { httpStatus: 503, message: "Service unavailable" },
  { name: "AbortError", httpStatus: 0, message: "The operation was aborted" },
  { httpStatus: 0, message: "Failed to fetch" }
], ctx);
assert(allFail.accepted === null && allFail.log.map(function (x) { return x.kind; }).join(",") === "unavailable,timeout,offline", "timeout, offline and unavailable each skip once");

var keys = { gemini: "AIzaSyTESTKEY123456789", groq: "gsk_test_key_123456789", openrouter: "sk-or-test-key-123456" };
var leakedError = "API key not valid. Request URL https://example.test?key=" + keys.gemini + " token " + keys.groq;
var scrubbed = brain.scrub(leakedError, [keys.gemini, keys.groq, keys.openrouter]);
assert(scrubbed.indexOf(keys.gemini) === -1 && scrubbed.indexOf(keys.groq) === -1, "error text loses raw keys");
var history = "пользователь написал " + keys.gemini;
var groqBody = JSON.stringify({ messages: [{ content: brain.scrub(history, [keys.gemini, keys.groq, keys.openrouter]) }] });
assert(brain.foreignKeyLeak("groq", groqBody, keys).length === 0, "groq request does not contain the gemini or openrouter key");
assert(brain.foreignKeyLeak("gemini", "https://generativelanguage.googleapis.com?key=" + keys.gemini, keys).length === 0, "gemini may carry only its own key");
assert(brain.foreignKeyLeak("groq", "Bearer " + keys.gemini, keys).indexOf("gemini") !== -1, "detector still catches a foreign key");

["2d/assistant.js", "2d/launch2d.js"].forEach(function (file) {
  var src = fs.readFileSync(path.join(__dirname, path.basename(file)), "utf8");
  var writes = src.match(/(?:setItem|removeItem)\(\s*["']([^"']+)["']/g) || [];
  writes.forEach(function (call) {
    var key = call.replace(/^.*["']([^"']+)["']$/, "$1");
    assert(brain.isHelperWriteKey(key), file + " writes only a helper key, saw " + key);
  });
});
assert(fs.readFileSync(path.join(__dirname, "assistant.js"), "utf8").indexOf("index + 1") !== -1, "chain advances by one provider");
assert(fs.readFileSync(path.join(__dirname, "assistant.js"), "utf8").indexOf("index > 3") !== -1, "chain has a hard stop");
var css = fs.readFileSync(path.join(__dirname, "assistant.css"), "utf8");
assert(css.indexOf("72px") !== -1 && css.indexOf("46dvh") !== -1, "narrow panel leaves a bottom strip for controls");
var helperSrc = fs.readFileSync(path.join(__dirname, "assistant.js"), "utf8");
assert(helperSrc.indexOf("mutationOutsideHelper") !== -1, "observer ignores the helper's own DOM");
assert(helperSrc.indexOf("document.hidden") !== -1, "interval pauses while the tab is hidden");
assert(helperSrc.indexOf("}, 8000)") !== -1, "scan interval is 8s, not a tight loop");
assert(helperSrc.indexOf('model: "gemini-3.8-flash"') !== -1, "default gemini model string is gemini-3.8-flash");
assert(helperSrc.indexOf("gemini-2.5-flash") === -1, "deprecated gemini-2.5-flash is not in the helper");
assert(helperSrc.indexOf("generativelanguage.googleapis.com/v1beta/models/") !== -1, "gemini endpoint is the v1beta generateContent path");

var fakeRoot = { contains: function (el) { return el && el.inside; } };
assert(brain.mutationOutsideHelper([{ target: { nodeType: 1, inside: true } }], fakeRoot) === false, "helper DOM edits do not schedule a scan");
assert(brain.mutationOutsideHelper([{ target: { nodeType: 1, inside: false } }], fakeRoot) === true, "game DOM edits do schedule a scan");

console.log("passed=" + passed + " failed=" + failed);
process.exit(failed ? 1 : 0);
