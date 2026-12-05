"use strict";

var brain = require("./assistant-brain.js");
var launch = require("./launch2d.js");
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

var uk = brain.answerOffline({ question: "що купити від запаху", snapshot: snap, pack: pack, history: { shown: [], messages: [] } });
assert(uk.lang === "uk", "ukrainian question selects ukrainian");
assert(uk.text.indexOf("Угольный фильтр") !== -1 && uk.text.indexOf("80") !== -1, "ukrainian answer keeps the real item");
assert(uk.text.indexOf("нічого не купую") !== -1, "ukrainian shop sentence");
assert(brain.answerOffline({ question: "что купить от запаха", snapshot: snap, pack: pack, history: { shown: [], messages: [] } }).lang === "ru", "russian question stays russian");
assert(brain.uiText("uk").title === "Помічник" && brain.uiText("ru").chips[0] === "Что не так?", "ui strings in both languages");
assert(/Gemini/.test(brain.uiText("ru").privacy) && /історія діалогу/.test(brain.uiText("uk").privacy), "privacy warning names the chat history");

assert(brain.acceptOnlineAnswer("Я купил фильтр за 80.", { question: "магазин", snapshot: snap, pack: pack }) == null, "self-action is rejected");
assert(brain.acceptOnlineAnswer("Урожай 500 кг.", { question: "магазин", snapshot: snap, pack: pack }) == null, "invented stat is rejected");
assert(brain.acceptOnlineAnswer("Нажми Квантовый рычаг.", { question: "магазин", snapshot: snap, pack: pack }) == null, "invented action target is rejected");
assert(brain.acceptOnlineAnswer("В витрине есть Угольный фильтр, цена 80.", { question: "магазин", snapshot: snap, pack: pack }), "confirmed item and price stay");

assert(JSON.stringify(brain.providerChain({ mode: "auto", keys: { gemini: "a", groq: "", openrouter: "c" } })) === JSON.stringify(["gemini", "openrouter"]), "auto chain skips an empty key");
assert(JSON.stringify(brain.providerChain({ mode: "groq", keys: { gemini: "a", groq: "b", openrouter: "c" } })) === JSON.stringify(["groq"]), "manual mode uses only the chosen provider");
assert(JSON.stringify(brain.providerChain({ mode: "offline", keys: { gemini: "a" } })) === "[]", "offline mode calls nobody");
assert(brain.classifyFailure({ status: 401, message: "Invalid API Key" }) === "401", "401");
assert(brain.classifyFailure({ status: 400, message: "API key not valid" }) === "401", "gemini 400 bad key counts as 401");
assert(brain.classifyFailure({ status: 403, message: "Forbidden" }) === "403", "403");
assert(brain.classifyFailure({ status: 429, message: "Too Many Requests" }) === "429", "429");
assert(brain.classifyFailure({ name: "AbortError", message: "The operation was aborted" }) === "timeout", "timeout");
assert(brain.classifyFailure({ status: 0, message: "Failed to fetch" }) === "offline", "no internet");
assert(brain.classifyFailure({ status: 503, message: "Service unavailable" }) === "unavailable", "service unavailable");

var mutable = { money: 5, inventory: [{ name: "Фильтр", count: 1 }], plants: [{ name: "Куст", stage: "вега" }] };
var beforeMut = JSON.stringify(mutable);
brain.answerOffline({ question: "сколько денег", snapshot: { saves: [{ key: "grower2d_save", data: mutable }], windowStates: [], alerts: [], buttons: [] }, pack: pack, history: { shown: [], messages: [] } });
assert(JSON.stringify(mutable) === beforeMut, "offline answer does not change money, inventory or plants");

console.log("passed=" + passed + " failed=" + failed);
process.exit(failed ? 1 : 0);
