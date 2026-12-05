/* Офлайн-мозг помощника 2D. Ничего не покупает и не пишет в сохранения.
   Ответы только из переданных файлов игры и снимка состояния. Нет факта — «не знаю». */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.GrowerHelperBrain = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var STOP = {
    что: 1, как: 1, это: 1, для: 1, или: 1, мне: 1, мой: 1, моя: 1, моё: 1, мое: 1,
    про: 1, ещё: 1, еще: 1, надо: 1, можно: 1, игра: 1, игры: 1, игре: 1, игру: 1,
    только: 1, меня: 1, тебя: 1, есть: 1, нет: 1, при: 1, под: 1, над: 1, где: 1,
    кто: 1, чем: 1, чтобы: 1, купить: 1, купи: 1, стоит: 1, сколько: 1, какой: 1,
    какая: 1, какие: 1, какое: 1, почему: 1, зачем: 1, помощник: 1, подскажи: 1,
    подсказка: 1, сейчас: 1, очень: 1, просто: 1, когда: 1, если: 1, уже: 1, ещё: 1,
    мне: 1, его: 1, нее: 1, неё: 1, этот: 1, эта: 1, эти: 1, том: 1, тот: 1, все: 1,
    всё: 1, так: 1, там: 1, тут: 1, вот: 1, дай: 1, скажи: 1, пожалуйста: 1
  };

  var GROUPS = [
    ["жар", "тепл", "холод", "температур"],
    ["запах", "вонь", "фильтр"],
    ["шум", "тих", "громк", "звук"],
    ["свет", "ламп", "темно", "освещ"],
    ["вод", "полив", "влаж", "сух", "засух"],
    ["элект", "отключ", "питан", "энерг"],
    ["азот", "фосфор", "калий", "npk", "удобр"],
    ["деньг", "монет", "цена", "дорог"]
  ];

  function normalize(s) {
    return String(s || "").toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
  }

  function words(s) {
    return normalize(s).split(/[^a-z0-9а-я]+/).filter(function (w) {
      return w.length >= 3 && !STOP[w];
    });
  }

  function expand(word) {
    var set = [word];
    for (var i = 0; i < GROUPS.length; i++) {
      var g = GROUPS[i];
      for (var j = 0; j < g.length; j++) {
        if (word.indexOf(g[j]) !== -1) {
          for (var k = 0; k < g.length; k++) set.push(g[k]);
          break;
        }
      }
    }
    return set;
  }

  function uniq(list) {
    var seen = {};
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      var k = typeof v === "string" ? normalize(v) : JSON.stringify(v);
      if (!k || seen[k]) continue;
      seen[k] = 1;
      out.push(v);
    }
    return out;
  }

  function cyrillicBits(s) {
    var m = String(s || "").match(/[А-Яа-яЁё][А-Яа-яЁё0-9 ,.:«»"()\-]{1,80}/g);
    if (!m) return [];
    return m.map(function (x) { return x.trim(); }).filter(function (x) { return x.length >= 2; });
  }

  function emptyPack() {
    return { version: 1, uiLines: [], labels: [], shop: [], buttons: [], saveKeys: [], windowKeys: [] };
  }

  function emptySnap() {
    return { saves: [], windowStates: [], alerts: [], buttons: [] };
  }

  function extractQuoted(js) {
    var found = [];
    var n = js.length;
    var i = 0;
    var seen = 0;
    while (i < n && seen < 5000 && found.length < 160) {
      var c = js.charAt(i);
      if (c !== '"' && c !== "'") { i++; continue; }
      var j = i + 1;
      var s = "";
      while (j < n && js.charAt(j) !== c && s.length < 100) {
        if (js.charAt(j) === "\\") { j += 2; continue; }
        s += js.charAt(j);
        j++;
      }
      seen++;
      if (js.charAt(j) === c && s.length >= 2 && s.length <= 90 && /[А-Яа-яЁё]/.test(s)) {
        var around = js.slice(Math.max(0, i - 90), Math.min(n, j + 1 + 90));
        var context = cyrillicBits(around).filter(function (x) { return normalize(x) !== normalize(s); }).slice(0, 3);
        found.push({ text: s, context: context });
      }
      i = j + 1;
    }
    var seenT = {};
    return found.filter(function (item) {
      var k = normalize(item.text);
      if (seenT[k]) return false;
      seenT[k] = 1;
      return true;
    });
  }

  function pickFieldString(block, names) {
    for (var i = 0; i < names.length; i++) {
      var re = new RegExp("\\b" + names[i] + "\\b\\s*:\\s*[\"']([^\"']{1,80})[\"']", "i");
      var m = block.match(re);
      if (m) return m[1];
    }
    return "";
  }

  function pickFieldNumber(block, names) {
    for (var i = 0; i < names.length; i++) {
      var re = new RegExp("\\b" + names[i] + "\\b\\s*:\\s*(\\d{1,9})", "i");
      var m = block.match(re);
      if (m) return Number(m[1]);
    }
    return null;
  }

  function extractShop(js) {
    var items = [];
    var re = /\{[^{}]{0,700}\}/g;
    var m;
    while ((m = re.exec(js)) && items.length < 40) {
      var block = m[0];
      var name = pickFieldString(block, ["name", "title", "label", "item", "nome"]);
      if (!name || !/[А-Яа-яЁё]/.test(name)) continue;
      var price = pickFieldNumber(block, ["price", "cost", "buyPrice", "costPrice"]);
      var desc = pickFieldString(block, ["desc", "description", "text", "hint", "about", "info", "effect", "use"]);
      if (price == null && !desc) continue;
      if (desc === name) desc = "";
      items.push({ name: name, price: price, desc: desc || "" });
    }
    var seen = {};
    return items.filter(function (it) {
      var k = normalize(it.name);
      if (seen[k]) return false;
      seen[k] = 1;
      return true;
    });
  }

  function extractButtons(html) {
    var out = [];
    var re = /<(button|a)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    var m;
    while ((m = re.exec(html)) && out.length < 40) {
      var text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (text.length >= 2 && text.length <= 40) out.push(text);
    }
    var re2 = /<(?:input|button)\b[^>]*\bvalue=["']([^"']{2,40})["']/gi;
    while ((m = re2.exec(html)) && out.length < 50) out.push(m[1]);
    var re3 = /(?:aria-label|title|placeholder)=["']([^"']{2,80})["']/gi;
    while ((m = re3.exec(html)) && out.length < 60) {
      if (/[А-Яа-яЁё]/.test(m[1])) out.push(m[1]);
    }
    return uniq(out);
  }

  function extractUiLines(html) {
    var clean = String(html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, "\n")
      .replace(/<style[\s\S]*?<\/style>/gi, "\n")
      .replace(/<[^>]+>/g, "\n");
    var lines = clean.split(/\n+/).map(function (l) { return l.replace(/\s+/g, " ").trim(); });
    var out = [];
    for (var i = 0; i < lines.length && out.length < 60; i++) {
      if (lines[i].length >= 2 && lines[i].length <= 120 && /[А-Яа-яЁё]/.test(lines[i])) out.push(lines[i]);
    }
    return uniq(out);
  }

  function extractKeys(js, kind) {
    var re = kind === "local"
      ? /localStorage\s*\.\s*setItem\s*\(\s*["']([^"']{1,80})["']/g
      : /sessionStorage\s*\.\s*setItem\s*\(\s*["']([^"']{1,80})["']/g;
    var out = [];
    var m;
    while ((m = re.exec(js)) && out.length < 20) out.push(m[1]);
    return out;
  }

  function extractWindowKeys(js) {
    var re = /window\s*\.\s*([A-Za-z_$][\w$]{0,40})\s*=/g;
    var ban = { location: 1, document: 1, name: 1, status: 1, onload: 1, onerror: 1, opener: 1, parent: 1, top: 1, frames: 1, length: 1, self: 1, console: 1, localStorage: 1, sessionStorage: 1, navigator: 1 };
    var out = [];
    var m;
    while ((m = re.exec(js)) && out.length < 20) {
      if (!ban[m[1]] && m[1].indexOf("GROWER_HELPER") !== 0 && m[1].indexOf("__GROWER_HELPER") !== 0) out.push(m[1]);
    }
    return uniq(out);
  }

  function isSecretStorage(key, value) {
    var k = String(key || "");
    if (/^grower2d\.helper\./.test(k)) return true;
    if (/auth|token|supabase|^sb-|jwt|password|secret|credential|cookie/i.test(k)) return true;
    if (typeof value === "string" && value.length > 40 && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)) return true;
    return false;
  }

  function buildHelperPack(parts) {
    var pack = emptyPack();
    try {
      var html = String((parts && parts.html) || "");
      var js = String((parts && parts.js) || "");
      pack.uiLines = extractUiLines(html);
      pack.labels = extractQuoted(js);
      pack.shop = extractShop(js);
      pack.buttons = extractButtons(html);
      pack.saveKeys = uniq(extractKeys(js, "local").concat(extractKeys(js, "session"))).filter(function (k) {
        return !isSecretStorage(k, "");
      });
      pack.windowKeys = extractWindowKeys(js);
    } catch (e) {}
    return pack;
  }

  function pid(text) {
    var h = 0;
    var s = String(text || "");
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return "p" + h.toString(16);
  }

  function walk(value, path, fn, depth) {
    if (depth > 5 || value == null) return;
    if (Array.isArray(value)) {
      for (var i = 0; i < value.length && i < 20; i++) walk(value[i], path + "[" + i + "]", fn, depth + 1);
      return;
    }
    if (typeof value !== "object") return;
    if (path) {
      var leaf = path.replace(/\[\d+\]/g, "").split(".").pop() || path;
      fn(path, leaf, value);
    }
    var keys = Object.keys(value);
    for (var k = 0; k < keys.length && k < 40; k++) {
      var key = keys[k];
      var child = value[key];
      var next = path ? path + "." + key : key;
      fn(next, key, child);
      if (child && typeof child === "object") walk(child, next, fn, depth + 1);
    }
  }

  function detectProblems(snapshot) {
    var snap = snapshot || emptySnap();
    var out = [];
    var alerts = snap.alerts || [];
    for (var i = 0; i < alerts.length; i++) {
      var t = String(alerts[i] || "").replace(/\s+/g, " ").trim();
      if (t.length >= 4 && t.length <= 180) out.push({ id: pid(t), text: t });
    }
    function takeState(data) {
      walk(data, "", function (path, key, value) {
        if (!/alarm|alert|warn|problem|trouble|danger|тревог|проблем|перегрев|ошибк/i.test(key)) return;
        if (value === true) out.push({ id: pid(path), text: "В данных поле " + path + " включено." });
        else if (typeof value === "string" && value.trim().length >= 4 && value.length <= 180) {
          out.push({ id: pid(path + ":" + value), text: value.trim() });
        }
      }, 0);
    }
    (snap.saves || []).forEach(function (s) { takeState(s.data); });
    (snap.windowStates || []).forEach(function (s) { takeState(s.data); });
    var seen = {};
    var clean = [];
    for (var n = 0; n < out.length && clean.length < 8; n++) {
      var key = normalize(out[n].text);
      if (!key || seen[key]) continue;
      seen[key] = 1;
      clean.push(out[n]);
    }
    return clean;
  }

  function isRealWorld(q) {
    var s = normalize(q);
    if (/полиц|участков|не палить|не спалить|обойти закон|скрыться от|отмаз/.test(s)) return true;
    if (/продать|продажа людей|курьер|закладк|оптом|барыг/.test(s)) return true;
    if (/в реал|по-настоящему|не в игре|на балконе|в квартире|фотопериод|\bppm\b|\bec\b|мл\/л|дозировк|где купить сем|семена купить/.test(s)) return true;
    if (/сосед|подъезд|чтобы не узнал/.test(s) && /запах|шум|скры/.test(s)) return true;
    return false;
  }

  function refusalText() {
    return "Я отвечаю только про игровой мир и его механики. Настоящие схемы выращивания, дозировки, продажу и способы обойти закон не подсказываю.";
  }

  function itemBlob(it) {
    return normalize(it.name + " " + (it.desc || ""));
  }

  function scoreItem(question, it) {
    var qWords = words(question);
    var blob = itemBlob(it);
    var name = normalize(it.name);
    var score = 0;
    if (name && normalize(question).indexOf(name) !== -1) score += 6;
    for (var i = 0; i < qWords.length; i++) {
      var stems = expand(qWords[i]);
      for (var j = 0; j < stems.length; j++) {
        if (blob.indexOf(stems[j]) !== -1) score += stems[j] === qWords[i] ? 3 : 2;
      }
    }
    return score;
  }

  function formatItem(it) {
    var line = "«" + it.name + "»";
    if (typeof it.price === "number") line += " — цена " + it.price;
    if (it.desc) line += ". Подпись в игре: «" + it.desc + "»";
    return line;
  }

  function shopIntent(q) {
    return /магазин|купить|купи|цена|стоит|витрин|товар|предмет|что взять|что купить/.test(normalize(q));
  }

  function problemIntent(q) {
    return /что не так|проблем|тревог|почему красн|что случил|ошибк|предупреди/.test(normalize(q));
  }

  function nextIntent(q) {
    return /^(что дальше|дальше|и дальше|следующ|что делать дальше)/.test(normalize(q));
  }

  function helpIntent(q) {
    return /как играть|что умеешь|кто ты|помощь|с чего начать|новичок|обучен/.test(normalize(q));
  }

  function resourceIntent(q) {
    return /сколько|ресурс|деньг|монет|стади|растен|куст|прогресс|уровен|инвентар|npk|азот|фосфор|калий/.test(normalize(q));
  }

  function collectPlants(snapshot) {
    var plants = [];
    function take(data) {
      walk(data, "", function (path, key, value) {
        if (!value || typeof value !== "object" || Array.isArray(value)) return;
        var stage = value.stage || value.стадия || value.phase;
        var name = value.name || value.title || value.имя;
        if (stage && name) plants.push({ name: String(name), stage: String(stage), path: path });
      }, 0);
    }
    (snapshot.saves || []).forEach(function (s) { take(s.data); });
    (snapshot.windowStates || []).forEach(function (s) { take(s.data); });
    var seenPlant = {};
    return plants.filter(function (p) {
      var k = normalize(p.name + "|" + p.stage);
      if (seenPlant[k]) return false;
      seenPlant[k] = 1;
      return true;
    }).slice(0, 6);
  }

  function collectNumbers(snapshot, question) {
    var q = normalize(question);
    var hits = [];
    function keyOk(key) {
      var k = normalize(key);
      if (!/money|coin|cash|water|energy|npk|nitrogen|phosphor|potassium|day|level|temp|heat|smell|noise|power|азот|фосфор|калий|деньг|монет|вода|свет|влаж|темп|день|стад/.test(k)) return false;
      var qw = words(q);
      if (!qw.length) return true;
        if (/денег|деньг|монет/.test(q) && /money|coin|cash|деньг|денег|монет/.test(k)) return true;
      if (/вод|полив/.test(q) && /water|вод|влаж/.test(k)) return true;
      if (/npk|азот|фосфор|калий|удобр/.test(q) && /npk|nitrogen|phosphor|potassium|азот|фосфор|калий/.test(k)) return true;
      if (/стади|день\b|прогресс|уровен/.test(q) && /day|level|stage|стад|день|level/.test(k)) return true;
      for (var i = 0; i < qw.length; i++) if (k.indexOf(qw[i]) !== -1) return true;
      return false;
    }
    function take(data) {
      walk(data, "", function (path, key, value) {
        if (typeof value !== "number" && typeof value !== "string") return;
        if (!keyOk(key)) return;
        hits.push(path + " = " + value);
      }, 0);
    }
    (snapshot.saves || []).forEach(function (s) { take(s.data); });
    (snapshot.windowStates || []).forEach(function (s) { take(s.data); });
    return uniq(hits).slice(0, 8);
  }

  function matchingLabels(question, pack) {
    var qWords = words(question);
    if (!qWords.length) return [];
    var hits = [];
    var labels = (pack && pack.labels) || [];
    for (var i = 0; i < labels.length; i++) {
      var blob = normalize(labels[i].text + " " + (labels[i].context || []).join(" "));
      var score = 0;
      for (var w = 0; w < qWords.length; w++) {
        var stems = expand(qWords[w]);
        for (var s = 0; s < stems.length; s++) if (blob.indexOf(stems[s]) !== -1) score++;
      }
      if (score > 0) hits.push({ score: score, item: labels[i] });
    }
    hits.sort(function (a, b) { return b.score - a.score; });
    return hits.slice(0, 3).map(function (h) { return h.item; });
  }

  function shopMatches(question, pack) {
    var items = (pack && pack.shop) || [];
    var scored = [];
    for (var i = 0; i < items.length; i++) {
      var sc = scoreItem(question, items[i]);
      if (sc >= 2) scored.push({ score: sc, item: items[i] });
    }
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, 3).map(function (s) { return s.item; });
  }

  function catalog(pack) {
    return ((pack && pack.shop) || []).slice(0, 5);
  }

  function relateShop(problemText, pack) {
    return shopMatches(problemText, pack);
  }

  function buttonList(pack, snapshot) {
    return uniq((pack.buttons || []).concat((snapshot && snapshot.buttons) || [])).slice(0, 8);
  }

  function effectiveQuestion(question, messages) {
    var n = normalize(question);
    if (!/^(а |и )?(он|она|оно|это|его|ее|этот|эта)\b/.test(n)) return question;
    var prev = "";
    var list = messages || [];
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i].role === "user") { prev = list[i].text; break; }
    }
    return prev ? prev + " " + question : question;
  }

  function answerOffline(opts) {
    opts = opts || {};
    var pack = opts.pack || emptyPack();
    var snapshot = opts.snapshot || emptySnap();
    var history = opts.history || { shown: [], messages: [] };
    var shown = (history.shown || []).slice();
    var question = String(opts.question || "").trim();
    var q = effectiveQuestion(question, history.messages);

    if (!question) {
      var helloProblems = detectProblems(snapshot);
      if (helloProblems.length) {
        return { text: "Вижу в игре: «" + helloProblems[0].text + "». Спроси «что не так» или «что дальше». Я только читаю и ничего не меняю.", shown: shown, refusal: false };
      }
      return { text: "Спроси про магазин, предмет, ресурс или кнопку. Если в данных игры этого нет, скажу «не знаю». Деньги, растения и сохранения я не трогаю.", shown: shown, refusal: false };
    }

    if (isRealWorld(q)) return { text: refusalText(), shown: shown, refusal: true };

    if (problemIntent(q)) {
      var problems = detectProblems(snapshot);
      if (!problems.length) {
        return { text: "Не вижу тревоги в том, что могу прочитать: ни в тексте экрана, ни в полях состояния. Если игра прячет цифры внутри себя и не показывает их, я этого не знаю.", shown: shown, refusal: false };
      }
      var lines = problems.slice(0, 3).map(function (p) { return "«" + p.text + "»"; });
      var extra = "";
      var rel = relateShop(problems[0].text, pack);
      if (rel.length) extra = " По тексту витрины рядом лежит " + formatItem(rel[0]) + ".";
      return { text: "Сейчас в данных игры: " + lines.join("; ") + "." + extra + " Я это только показываю, кнопки за тебя не нажимаю.", shown: shown, refusal: false };
    }

    if (nextIntent(q)) {
      var seq = detectProblems(snapshot);
      var next = null;
      for (var i = 0; i < seq.length; i++) {
        if (shown.indexOf(seq[i].id) === -1) { next = seq[i]; break; }
      }
      if (next) {
        shown.push(next.id);
        var shop = relateShop(next.text, pack);
        var tip = "Дальше по данным: «" + next.text + "».";
        if (shop.length) tip += " В магазине из файлов к этому ближе " + formatItem(shop[0]) + ".";
        else tip += " Что именно купить, из витрины не видно — не выдумываю.";
        tip += " Это подсказка, состояние игры я не меняю.";
        return { text: tip, shown: shown, refusal: false };
      }
      var goal = findGoal(snapshot);
      if (goal) return { text: "Тревоги, которые я ещё не называл, кончились. В состоянии есть цель: «" + goal + "». Как её пройти по шагам, в данных не написано.", shown: shown, refusal: false };
      return { text: "Не знаю следующий шаг: в прочитанном состоянии нет новой тревоги и нет поля цели.", shown: shown, refusal: false };
    }

    if (helpIntent(q)) {
      var btns = buttonList(pack, snapshot);
      var btnText = btns.length ? " Нашёл кнопки: " + btns.map(function (b) { return "«" + b + "»"; }).join(", ") + "." : "";
      var shopN = (pack.shop || []).length;
      var shopText = shopN ? " В файлах витрина на " + shopN + " предмет(ов) — спроси «что купить» или цель, например про запах или тепло." : " Витрину с ценами в файлах я не нашёл.";
      return { text: "Я помощник внутри игры и только читаю её данные." + btnText + shopText + " Чего нет в файлах или на экране — про то скажу «не знаю».", shown: shown, refusal: false };
    }

    if (shopIntent(q)) {
      var asksCatalog = /магазин|витрин|что купить|ассортимент|что взять/.test(normalize(q));
      if (!(pack.shop || []).length) {
        if (asksCatalog) {
          return { text: "Не знаю ассортимент: в файлах игры нет витрины с названиями и ценами. Сам покупку не делаю.", shown: shown, refusal: false };
        }
      } else {
        var matched = shopMatches(q, pack);
        if (matched.length) {
          return { text: "По тексту игры ближе всего " + matched.map(formatItem).join(" ") + ". Покупку я не совершаю.", shown: shown, refusal: false };
        }
        if (words(q).length === 0 || /^(что купить|что в магазине|ассортимент|магазин)\b/.test(normalize(q))) {
          return { text: "В файлах игры витрина такая: " + catalog(pack).map(formatItem).join(" ") + " Это всё, что удалось прочитать. Купить можешь только ты, кнопкой в игре.", shown: shown, refusal: false };
        }
        if (asksCatalog) {
          return { text: "Не знаю, что из магазина подойдёт: в витрине нет предмета с такими словами. Выдумывать товар не буду.", shown: shown, refusal: false };
        }
      }
    }

    if (resourceIntent(q)) {
      var plants = collectPlants(snapshot);
      var nums = collectNumbers(snapshot, q);
      if (/растен|куст|стади/.test(normalize(q)) && plants.length) {
        return { text: "В состоянии сейчас: " + plants.map(function (p) { return "«" + p.name + "», стадия «" + p.stage + "»"; }).join("; ") + ". Других растений в прочитанных данных нет.", shown: shown, refusal: false };
      }
      if (nums.length) {
        return { text: "В прочитанном состоянии: " + nums.join("; ") + ". Это значения из игры, я их не менял. Если нужного поля нет в этой строке — я его не вижу.", shown: shown, refusal: false };
      }
      if (plants.length && /прогресс|как дел/.test(normalize(q))) {
        return { text: "Из прогресса вижу только растения: " + plants.map(function (p) { return "«" + p.name + "» — «" + p.stage + "»"; }).join("; ") + ".", shown: shown, refusal: false };
      }
    }

    var labels = matchingLabels(q, pack);
    var namedShop = shopMatches(q, pack);
    var namedBtns = buttonList(pack, snapshot).filter(function (b) {
      return normalize(q).indexOf(normalize(b)) !== -1 || words(b).some(function (w) { return words(q).indexOf(w) !== -1; });
    });
    if (namedShop.length || labels.length || namedBtns.length) {
      var bits = [];
      if (namedShop.length) bits.push("В витрине: " + namedShop.map(formatItem).join(" "));
      if (namedBtns.length) bits.push("Есть кнопка " + namedBtns.slice(0, 3).map(function (b) { return "«" + b + "»"; }).join(", ") + ". Что она меняет, я скажу только если это написано рядом — иначе не знаю.");
      if (labels.length) {
        bits.push(labels.map(function (l) {
          var line = "В файлах есть текст «" + l.text + "»";
          if (l.context && l.context.length) line += ", рядом: «" + l.context[0] + "»";
          return line;
        }).join(". "));
      }
      return { text: bits.join(" ") + " Ничего сверх этих строк я не добавляю.", shown: shown, refusal: false };
    }

    return { text: "Не знаю. В файлах игры и в текущем состоянии такого нет.", shown: shown, refusal: false };
  }

  function findGoal(snapshot) {
    var goal = "";
    function take(data) {
      if (goal) return;
      walk(data, "", function (path, key, value) {
        if (goal) return;
        if (!/quest|goal|task|objective|цель|задани/.test(normalize(key))) return;
        if (typeof value === "string" && value.trim().length >= 4 && value.length <= 160) goal = value.trim();
      }, 0);
    }
    (snapshot.saves || []).forEach(function (s) { take(s.data); });
    (snapshot.windowStates || []).forEach(function (s) { take(s.data); });
    return goal;
  }

  function systemPrompt() {
    return "Ты помощник внутри учебной игры «Жизнь Гровера 2D». Отвечай по-русски, коротко, на ты, дружелюбно. Только игровой мир: предметы, магазин, ресурсы, кнопки, тревоги, прогресс. Не давай реальных инструкций по выращиванию, дозировок, схем света, продажи и обхода закона. Опирайся только на блок ДАННЫЕ. Если факта там нет, начни с «Не знаю». Не выдумывай цены, предметы и кнопки. Ты ничего не покупаешь и не меняешь. 2–5 коротких предложений.";
  }

  function contextBlock(question, snapshot, pack) {
    var problems = detectProblems(snapshot).map(function (p) { return p.text; });
    var shop = (pack.shop || []).slice(0, 12);
    var labels = matchingLabels(question, pack).map(function (l) { return l.text; });
    var plants = collectPlants(snapshot);
    var block = {
      тревоги: problems,
      витрина: shop,
      кнопки: buttonList(pack, snapshot),
      подписи: labels,
      растения: plants,
      поля: collectNumbers(snapshot, ""),
      строкиЭкрана: (pack.uiLines || []).slice(0, 25),
      текстЭкрана: (snapshot.alerts || []).slice(0, 6)
    };
    var raw = JSON.stringify(block);
    if (raw.length > 3500) raw = raw.slice(0, 3500);
    return raw;
  }

  function onlineMessages(question, snapshot, pack, messages) {
    var prior = (messages || []).slice(-6).map(function (m) {
      return { role: m.role === "assistant" ? "assistant" : "user", content: String(m.text || "").slice(0, 500) };
    });
    prior.push({ role: "user", content: "ДАННЫЕ:\n" + contextBlock(question, snapshot, pack) + "\nВОПРОС:\n" + String(question || "").slice(0, 400) });
    return prior;
  }

  function parseProviderResponse(provider, json) {
    if (!json || typeof json !== "object") return "";
    if (provider === "gemini") {
      var parts = json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts;
      if (!parts) return "";
      return parts.map(function (p) { return p && p.text || ""; }).join("").trim();
    }
    var content = json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    if (typeof content === "string") return content.trim();
    if (Array.isArray(content)) {
      return content.map(function (p) { return typeof p === "string" ? p : (p && p.text) || ""; }).join("").trim();
    }
    return "";
  }

  function acceptOnlineAnswer(text, ctx) {
    var t = String(text || "").replace(/\s+/g, " ").trim();
    if (!t) return null;
    if (t.length > 900) t = t.slice(0, 900);
    var blob = normalize(JSON.stringify({
      q: ctx && ctx.question,
      pack: ctx && ctx.pack,
      snapshot: ctx && ctx.snapshot
    }));
    var quotes = t.match(/«([^»]{3,80})»/g) || [];
    for (var i = 0; i < quotes.length; i++) {
      var inner = normalize(quotes[i].slice(1, -1));
      if (inner && blob.indexOf(inner) === -1 && inner !== "не знаю") return null;
    }
    var nums = t.match(/\d{2,}/g) || [];
    for (var n = 0; n < nums.length; n++) {
      if (blob.indexOf(nums[n]) === -1) return null;
    }
    return t;
  }

  function networkFailureText(err) {
    var status = err && err.status;
    var msg = String((err && (err.message || err.name)) || "");
    if (err && (err.name === "AbortError" || /abort/i.test(msg))) return "Связь оборвалась. Отвечаю по данным игры.";
    if (status === 401 || status === 403 || /api key|invalid api|unauth|permission|API_KEY_INVALID|not valid/i.test(msg)) {
      return "Ключ не принят. Отвечаю по данным игры.";
    }
    if (status === 0 || /failed to fetch|network|offline|load failed/i.test(msg)) {
      return "Нет связи с сервисом. Отвечаю по данным игры.";
    }
    return "Сервис не ответил. Отвечаю по данным игры.";
  }

  return {
    normalize: normalize,
    buildHelperPack: buildHelperPack,
    detectProblems: detectProblems,
    answerOffline: answerOffline,
    isRealWorld: isRealWorld,
    isSecretStorage: isSecretStorage,
    systemPrompt: systemPrompt,
    onlineMessages: onlineMessages,
    parseProviderResponse: parseProviderResponse,
    acceptOnlineAnswer: acceptOnlineAnswer,
    networkFailureText: networkFailureText,
    emptyPack: emptyPack,
    emptySnap: emptySnap
  };
});
