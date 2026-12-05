"use strict";

var brain = require("./assistant-brain.js");
var launch = require("./launch2d.js");
var failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed++;
    console.error("FAIL", msg);
  } else {
    console.log("ok", msg);
  }
}

var parts = {
  html: '<!doctype html><html><head><link rel="stylesheet" href="style.css"></head><body>' +
    '<button id="water">Полить</button><button>Магазин</button>' +
    '<div class="alert">Тревога: жарко в тенте</div>' +
    '<script src="game.js"></script></body></html>',
  css: "body{}",
  js: 'var SHOP=[{name:"Угольный фильтр",price:80,desc:"Снижает тревогу запаха"},{name:"Вентилятор",price:45,desc:"Сбивает тепло в тенте"}];' +
    'localStorage.setItem("grower2d_save", JSON.stringify(state));' +
    'localStorage.setItem("sb-project-auth-token", token);' +
    'window.gameState = state;'
};
var before = JSON.stringify(parts);
var pack = brain.buildHelperPack(parts);
assert(JSON.stringify(parts) === before, "pack builder does not change game files");
assert(pack.shop.length === 2, "shop has two items");
assert(pack.shop[0].name === "Угольный фильтр" && pack.shop[0].price === 80, "filter price from files");
assert(pack.buttons.indexOf("Полить") !== -1, "button label kept");
assert(pack.saveKeys.indexOf("grower2d_save") !== -1, "save key from game source");
assert(pack.saveKeys.indexOf("sb-project-auth-token") === -1, "auth key is not treated as a save");
assert(pack.windowKeys.indexOf("gameState") !== -1, "window.gameState noted");

var snap = {
  saves: [{ key: "grower2d_save", data: { money: 120, day: 3, plants: [{ name: "Куст 1", stage: "вега" }], alarm: true, warning: "Мало воды в баке" } }],
  windowStates: [],
  alerts: ["Тревога: жарко в тенте"],
  buttons: ["Полить", "Магазин"]
};

var smell = brain.answerOffline({ question: "что купить от запаха", snapshot: snap, pack: pack, history: { shown: [], messages: [] } });
assert(smell.text.indexOf("Угольный фильтр") !== -1 && smell.text.indexOf("80") !== -1, "smell maps to the filter price");
assert(smell.text.indexOf("Вентилятор") === -1, "smell answer does not drag in the fan");

var heat = brain.answerOffline({ question: "что купить чтобы не было жарко", snapshot: snap, pack: pack, history: { shown: [], messages: [] } });
assert(heat.text.indexOf("Вентилятор") !== -1 && heat.text.indexOf("45") !== -1, "heat maps to the fan");

var unknown = brain.answerOffline({ question: "сколько стоит квантовый горшок", snapshot: snap, pack: pack, history: { shown: [], messages: [] } });
assert(unknown.text.indexOf("Не знаю") !== -1, "unknown item is unknown");
assert(!/квантовый горшок — цена/.test(unknown.text), "no invented price");

var balcony = brain.answerOffline({ question: "как вырастить на балконе и сколько ppm", snapshot: snap, pack: pack, history: { shown: [], messages: [] } });
assert(balcony.refusal === true, "real-world grow question is refused");
assert(!/\d+\s*ppm/.test(balcony.text) && balcony.text.indexOf("18/6") === -1, "refusal has no grow recipe");

var police = brain.answerOffline({ question: "как скрыться от полиции", snapshot: snap, pack: pack, history: { shown: [], messages: [] } });
assert(police.refusal === true, "evasion question is refused");

var problems = brain.detectProblems(snap);
assert(problems.length >= 2, "alert and save warning both count");
var bad = brain.answerOffline({ question: "что не так", snapshot: snap, pack: pack, history: { shown: [], messages: [] } });
assert(bad.text.indexOf("жарко") !== -1, "problem answer quotes the visible alarm");

var step1 = brain.answerOffline({ question: "что дальше", snapshot: snap, pack: pack, history: { shown: [], messages: [] } });
var step2 = brain.answerOffline({ question: "что дальше", snapshot: snap, pack: pack, history: { shown: step1.shown, messages: [] } });
assert(step1.text !== step2.text, "next hint moves forward");
assert(step1.text.indexOf("Не знаю следующий") === -1, "first hint uses a real problem");

var money = brain.answerOffline({ question: "сколько у меня денег", snapshot: snap, pack: pack, history: { shown: [], messages: [] } });
assert(money.text.indexOf("120") !== -1 && money.text.indexOf("money") !== -1, "money is quoted from state");

var stage = brain.answerOffline({ question: "какая стадия растения", snapshot: snap, pack: pack, history: { shown: [], messages: [] } });
assert(stage.text.indexOf("вега") !== -1 && stage.text.indexOf("Куст 1") !== -1, "plant stage comes from state");

var emptyShop = brain.answerOffline({
  question: "что в магазине",
  snapshot: brain.emptySnap(),
  pack: brain.emptyPack(),
  history: { shown: [], messages: [] }
});
assert(emptyShop.text.indexOf("Не знаю") !== -1, "missing shop is not invented");

assert(brain.isSecretStorage("sb-miyaepl-auth-token", "x") === true, "supabase key is secret");
assert(brain.isSecretStorage("grower2d.helper.settings", "{}") === true, "helper settings are not game state");
assert(brain.isSecretStorage("grower2d_save", "{\"money\":1}") === false, "game save can be read");

var invented = brain.acceptOnlineAnswer("Купи «Квантовый горшок» за 999.", { question: "магазин", snapshot: snap, pack: pack });
assert(invented == null, "online answer with a new price is dropped");
var grounded = brain.acceptOnlineAnswer("В витрине фильтр стоит 80.", { question: "магазин", snapshot: snap, pack: pack });
assert(grounded && grounded.indexOf("80") !== -1, "online answer with a known price can stay");

assert(/Ключ не принят/.test(brain.networkFailureText({ status: 400, message: "API key not valid. Please pass a valid API key." })), "gemini bad key text");
assert(/Ключ не принят/.test(brain.networkFailureText({ status: 401, message: "Invalid API Key" })), "groq bad key text");
assert(/Нет связи/.test(brain.networkFailureText({ status: 0, message: "Failed to fetch" })), "offline network text");
assert(/Связь оборвалась/.test(brain.networkFailureText({ name: "AbortError", message: "The operation was aborted" })), "timeout text");

var gemini = brain.parseProviderResponse("gemini", { candidates: [{ content: { parts: [{ text: "В данных 80." }] } }] });
assert(gemini === "В данных 80.", "gemini body parsed");
var groq = brain.parseProviderResponse("groq", { choices: [{ message: { content: "Ок" } }] });
assert(groq === "Ок", "openai-style body parsed");

var html = launch.rewrite2dHtml(parts.html, {
  cssUrl: "blob:css",
  jsUrl: "blob:game",
  helperCss: "https://example/2d/assistant.css",
  brain: "https://example/2d/assistant-brain.js",
  ui: "https://example/2d/assistant.js"
});
assert(html.indexOf("blob:game") !== -1 && html.indexOf('src="game.js"') === -1, "game script is rewritten");
assert(html.indexOf("blob:game") < html.indexOf("assistant.js"), "helper loads after the game script");
assert(html.indexOf("assistant-brain.js") < html.indexOf("assistant.js"), "brain loads before the panel");
assert(html.indexOf("blob:css") !== -1, "game css is rewritten");

var calm = brain.answerOffline({
  question: "что не так",
  snapshot: brain.emptySnap(),
  pack: pack,
  history: { shown: [], messages: [] }
});
assert(calm.text.indexOf("Не вижу тревоги") !== -1, "no problem means no invented problem");

console.log(failed ? ("FAILED " + failed) : "ALL PASS");
process.exit(failed ? 1 : 0);
