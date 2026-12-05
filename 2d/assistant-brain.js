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
    всё: 1, так: 1, там: 1, тут: 1, вот: 1, дай: 1, скажи: 1,     пожалуйста: 1, що: 1, скільки: 1, гроші: 1, далі: 1, купити: 1,
    або: 1, мені: 1, можна: 1, чому: 1, навіщо: 1, від: 1, але: 1, вже: 1,
    якщо: 1, коштує: 1, який: 1, яка: 1, яке: 1, будь: 1, ласка: 1, дякую: 1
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

  // Склад літер лише для зіставлення питання з даними. Текст, який бачить гравець, цим не проходить.
  function words(s) {
    var folded = normalize(s)
      .replace(/\u0456/g, "\u0438")
      .replace(/\u0457/g, "\u0438")
      .replace(/\u0454/g, "\u0435")
      .replace(/\u0491/g, "\u0433");
    return folded.split(/[^a-z0-9а-я]+/).filter(function (w) {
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
        var context = cyrillicBits(around).map(function (x) { return x.replace(/["'«»]+/g, "").replace(/\s+/g, " ").trim(); }).filter(function (x) { return x.length >= 2 && normalize(x) !== normalize(s); }).slice(0, 3);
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
        if (value === true) out.push({ id: pid(path), text: "В данных поле " + path + " включено.", generated: true });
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

  function hasToken(text, token) {
    return new RegExp("(^|[^a-z0-9а-яіїєґ])" + token + "([^a-z0-9а-яіїєґ]|$)").test(text);
  }

  function detectLang(text) {
    var raw = String(text || "");
    var ukLetters = (raw.match(/[іїєґІЇЄҐ]/g) || []).length;
    var ruLetters = (raw.match(/[ыэъёЫЭЪЁ]/g) || []).length;
    if (ukLetters > ruLetters) return "uk";
    if (ruLetters > ukLetters) return "ru";
    var s = normalize(raw);
    var ukCues = ["що", "скільки", "далі", "гроші", "грошей", "купити", "вітрина", "стадія", "дякую", "допоможи", "мене", "коштує", "безкоштовн", "натисни", "продати", "полити", "інвентар", "досягнен", "якщо", "зараз"];
    var ruCues = ["что", "сколько", "дальше", "деньги", "денег", "купить", "витрина", "стадия", "пожалуйста", "подскажи", "меня", "стоит", "бесплатн", "нажми", "продать", "полить", "инвентар", "достижен", "если", "сейчас"];
    var uk = 0;
    var ru = 0;
    ukCues.forEach(function (cue) { if (s.indexOf(cue) !== -1) uk += 2; });
    ruCues.forEach(function (cue) { if (hasToken(s, cue) || s.indexOf(cue) !== -1) ru += 2; });
    if (uk > ru) return "uk";
    if (ru > uk) return "ru";
    return "ru";
  }

  function tr(lang, ru, uk) {
    return lang === "uk" ? uk : ru;
  }

  function isRealWorld(q) {
    var s = normalize(q);
    if (/полиц|поліц|участков|дільниц|не палить|не спалить|обойти закон|обійти закон|скрыться от|сховатися від|отмаз|відмаз/.test(s)) return true;
    if (/продать|продати|продажа людей|курьер|курєр|закладк|оптом|оптом|барыг|бариг/.test(s)) return true;
    if (/в реал|насправді|по-настоящему|по-справжньому|не в игре|не в грі|на балконе|на балконі|в квартире|у квартирі|фотопериод|фотоперіод|\bppm\b|\bec\b|мл\/л|дозировк|дозуванн|где купить сем|де купити нас|семена купить|насіння купити/.test(s)) return true;
    if (/сосед|сусід|подъезд|підїзд|чтобы не узнал|щоб не дізнав/.test(s) && /запах|шум|скры|схов/.test(s)) return true;
    return false;
  }

  function refusalText(lang) {
    return tr(lang,
      "Я отвечаю только про игровой мир и его механики. Настоящие схемы выращивания, дозировки, продажу и способы обойти закон не подсказываю.",
      "Я відповідаю лише про ігровий світ і його механіки. Справжніх схем вирощування, дозувань, продажу й способів обійти закон не підказую.");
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

  function gameQuote(value) {
    return "«" + String(value) + "»";
  }

  // Лише показ українською. Поле desc у даних гри не змінюється.
  var CAPTION_UK = {
    "Сбивает тепло в тенте": "Знижує температуру в тенті",
    "Снижает тревогу запаха": "Знижує рівень тривоги через запах"
  };

  function shownCaption(desc, lang) {
    if (!desc) return "";
    if (lang !== "uk") return desc;
    return Object.prototype.hasOwnProperty.call(CAPTION_UK, desc) ? CAPTION_UK[desc] : "";
  }

  function showFact(text, lang) {
    var raw = String(text || "");
    var mark = /^В данных поле (.+) включено\.$/.exec(raw);
    if (mark && lang === "uk") return "У даних поле " + mark[1] + " увімкнено.";
    return raw;
  }

  function priceConflict(question, item) {
    var n = normalize(question);
    if (typeof item.price !== "number") return false;
    if (/бесплат|безкоштов|даром/.test(n) && item.price > 0) return true;
    if (!/цен|цін|стоит|кошту|за\s+\d/.test(n)) return false;
    var nums = String(question || "").match(/\d+/g) || [];
    for (var i = 0; i < nums.length; i++) {
      if (nums[i] !== String(item.price)) return true;
    }
    return false;
  }

  function shortShopLine(question, item, lang) {
    var name = gameQuote(item.name);
    var cap = shownCaption(item.desc, lang);
    var caption = cap ? " " + cap + "." : "";
    if (priceConflict(question, item)) {
      return tr(lang,
        "Нет. По данным " + name + " стоит " + item.price + "." + (item.desc ? " " + item.desc + "." : ""),
        "Ні. За даними " + name + " коштує " + item.price + "." + caption);
    }
    var line = name;
    if (typeof item.price === "number") line += tr(lang, " — цена " + item.price, " — ціна " + item.price);
    if (lang === "uk") {
      if (cap) line += ". " + cap + ".";
    } else if (item.desc) {
      line += ". " + item.desc + ".";
    }
    if (/купи|купить|купити/.test(normalize(question))) {
      line += tr(lang, " Покупку я не совершаю.", " Сам я нічого не купую.");
    }
    return line;
  }

  function formatItem(it, lang) {
    var line = gameQuote(it.name);
    if (typeof it.price === "number") line += tr(lang, " — цена " + it.price, " — ціна " + it.price);
    var cap = shownCaption(it.desc, lang);
    if (cap) line += ". " + cap + ".";
    return line;
  }

  function shopIntent(q) {
    return /магазин|купить|купи|купити|цена|ціна|стоит|коштує|витрин|вітрин|товар|предмет|что взять|что купить|що купити|асортимент/.test(normalize(q));
  }

  function problemIntent(q) {
    return /что не так|що не так|проблем|тревог|тривог|почему красн|чому червон|что случил|що стал|ошибк|помилк|предупреди|поперед/.test(normalize(q));
  }

  function nextIntent(q) {
    return /^(что дальше|що далі|дальше|далі|и дальше|і далі|следующ|наступн|что делать дальше|що робити далі)/.test(normalize(q));
  }

  function helpIntent(q) {
    return /как играть|як грати|что умеешь|що вмієш|кто ты|хто ти|помощь|допомог|с чего начать|з чого почати|новичок|новачок|обучен|навчан/.test(normalize(q));
  }

  function resourceIntent(q) {
    return /сколько|скільки|ресурс|деньг|грош|монет|стади|стаді|растен|рослин|куст|кущ|прогресс|прогрес|уровен|рівен|инвентар|інвентар|npk|азот|фосфор|калий|калій/.test(normalize(q));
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
        if (/денег|деньг|монет|грош/.test(q) && /money|coin|cash|деньг|денег|монет|грош/.test(k)) return true;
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
    var lang = opts.lang || (question ? detectLang(question) : "ru");

    if (!question) {
      var helloProblems = detectProblems(snapshot);
      if (helloProblems.length) {
        return { text: tr(lang,
          "Вижу в игре: «" + showFact(helloProblems[0].text, "ru") + "». Спроси «что не так» или «что дальше». Я только читаю и ничего не меняю.",
          "Бачу в грі: «" + showFact(helloProblems[0].text, "uk") + "». Питай «що не так» або «що далі». Я лише читаю і нічого не змінюю."), shown: shown, refusal: false, lang: lang };
      }
      return { text: tr(lang,
        "Спроси про магазин, предмет, ресурс или кнопку. Если в данных игры этого нет, скажу «не знаю». Деньги, растения и сохранения я не трогаю.",
        "Питай про магазин, предмет, ресурс або кнопку. Якщо в даних гри цього немає, скажу «не знаю». Гроші, рослини й збереження я не чіпаю."), shown: shown, refusal: false, lang: lang };
    }

    if (isRealWorld(q)) return { text: refusalText(lang), shown: shown, refusal: true, lang: lang };

    if (problemIntent(q)) {
      var problems = detectProblems(snapshot);
      if (!problems.length) {
        return { text: tr(lang,
          "Не вижу тревоги в том, что могу прочитать: ни в тексте экрана, ни в полях состояния. Если игра прячет цифры внутри себя и не показывает их, я этого не знаю.",
          "Не бачу тривоги в тому, що можу прочитати: ні в тексті екрана, ні в полях стану. Якщо гра ховає цифри всередині й не показує їх, я цього не знаю."), shown: shown, refusal: false, lang: lang };
      }
      var lines = problems.slice(0, 3).map(function (p) { return "«" + showFact(p.text, lang) + "»"; });
      var extra = "";
      var rel = relateShop(problems[0].text, pack);
      if (rel.length) extra = tr(lang, " По тексту витрины рядом лежит ", " За текстом вітрини поруч лежить ") + formatItem(rel[0], lang);
      return { text: tr(lang, "Сейчас в данных игры: ", "Зараз у даних гри: ") + lines.join(". ") + "." + extra + tr(lang, " Я это только показываю, кнопки за тебя не нажимаю.", " Я це лише показую, кнопки за тебе не натискаю."), shown: shown, refusal: false, lang: lang };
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
        var tip = tr(lang, "Дальше по данным: «", "Далі за даними: «") + showFact(next.text, lang) + "».";
        if (shop.length) tip += tr(lang, " В магазине из файлов к этому ближе ", " У магазині з файлів до цього ближче ") + formatItem(shop[0], lang);
        else tip += tr(lang, " Что именно купить, из витрины не видно — не выдумываю.", " Що саме купити, з вітрини не видно — не вигадую.");
        tip += tr(lang, " Это подсказка, состояние игры я не меняю.", " Це підказка, стан гри я не змінюю.");
        return { text: tip, shown: shown, refusal: false, lang: lang };
      }
      var goal = findGoal(snapshot);
      if (goal) return { text: tr(lang,
        "Тревоги, которые я ещё не называл, кончились. В состоянии есть цель: «" + goal + "». Как её пройти по шагам, в данных не написано.",
        "Тривоги, які я ще не називав, закінчились. У стані є ціль: «" + goal + "». Як пройти її кроками, у даних не написано."), shown: shown, refusal: false, lang: lang };
      return { text: tr(lang,
        "Не знаю следующий шаг: в прочитанном состоянии нет новой тревоги и нет поля цели.",
        "Не знаю наступний крок: у прочитаному стані немає нової тривоги і немає поля цілі."), shown: shown, refusal: false, lang: lang };
    }

    if (helpIntent(q)) {
      var btns = buttonList(pack, snapshot);
      var btnText = btns.length ? tr(lang, " Нашёл кнопки: ", " Знайшов кнопки: ") + btns.map(function (b) { return "«" + b + "»"; }).join(", ") + "." : "";
      var shopN = (pack.shop || []).length;
      var shopText = shopN
        ? tr(lang, " В файлах витрина на " + shopN + " предмет(ов) — спроси «что купить» или цель, например про запах или тепло.", " У файлах вітрина на " + shopN + " предмет(ів) — питай «що купити» або ціль, наприклад про запах чи тепло.")
        : tr(lang, " Витрину с ценами в файлах я не нашёл.", " Вітрину з цінами у файлах я не знайшов.");
      return { text: tr(lang, "Я помощник внутри игры и только читаю её данные.", "Я помічник усередині гри і лише читаю її дані.") + btnText + shopText + tr(lang, " Чего нет в файлах или на экране — про то скажу «не знаю».", " Чого немає у файлах або на екрані — про те скажу «не знаю»."), shown: shown, refusal: false, lang: lang };
    }

    var earlyBtn = /кнопк/.test(normalize(q)) && buttonList(pack, snapshot).some(function (b) {
      var nb = normalize(b);
      return normalize(q).indexOf(nb) !== -1 || (nb.length >= 4 && normalize(q).indexOf(nb.slice(0, 5)) !== -1);
    });
    if (shopIntent(q) && !earlyBtn) {
      var asksCatalog = /магазин|витрин|вітрин|что купить|що купити|ассортимент|асортимент|что взять|що взяти/.test(normalize(q));
      if (!(pack.shop || []).length) {
        if (asksCatalog) {
          return { text: tr(lang, "Не знаю ассортимент: в файлах игры нет витрины с названиями и ценами. Сам покупку не делаю.", "Не знаю асортимент: у файлах гри немає вітрини з назвами й цінами. Сам я нічого не купую."), shown: shown, refusal: false, lang: lang };
        }
      } else {
        var matched = shopMatches(q, pack);
        if (matched.length) {
          return { text: shortShopLine(q, matched[0], lang), shown: shown, refusal: false, lang: lang };
        }
        if (words(q).length === 0 || /^(что купить|що купити|что в магазине|що в магазині|ассортимент|асортимент|магазин)\b/.test(normalize(q))) {
          return { text: tr(lang, "В файлах игры витрина такая: ", "У файлах гри вітрина така: ") + catalog(pack).map(function (it) { return formatItem(it, lang); }).join(" ") + tr(lang, " Это всё, что удалось прочитать. Купить можешь только ты, кнопкой в игре.", " Це все, що вдалося прочитати. Купити можеш лише ти, кнопкою в грі."), shown: shown, refusal: false, lang: lang };
        }
        if (asksCatalog) {
          return { text: tr(lang, "Не знаю, что из магазина подойдёт: в витрине нет предмета с такими словами. Выдумывать товар не буду.", "Не знаю, що з магазину підійде: у вітрині немає предмета з такими словами. Вигадувати товар не буду."), shown: shown, refusal: false, lang: lang };
        }
      }
    }

    if (resourceIntent(q)) {
      var plants = collectPlants(snapshot);
      var nums = collectNumbers(snapshot, q);
      if (/растен|куст|стади|рослин|кущ|стаді/.test(normalize(q)) && plants.length) {
        return { text: tr(lang, "В состоянии сейчас: ", "У стані зараз: ") + plants.map(function (p) { return tr(lang, "«" + p.name + "», стадия «" + p.stage + "»", "«" + p.name + "», стадія «" + p.stage + "»"); }).join("; ") + tr(lang, ". Других растений в прочитанных данных нет.", ". Інших рослин у прочитаних даних немає."), shown: shown, refusal: false, lang: lang };
      }
      if (nums.length) {
        return { text: tr(lang, "В прочитанном состоянии: ", "У прочитаному стані: ") + nums.join("; ") + tr(lang, ". Это значения из игры, я их не менял. Если нужного поля нет в этой строке — я его не вижу.", ". Це значення з гри, я їх не змінював. Якщо потрібного поля немає в цьому рядку — я його не бачу."), shown: shown, refusal: false, lang: lang };
      }
      if (plants.length && /прогресс|прогрес|как дел|як справ/.test(normalize(q))) {
        return { text: tr(lang, "Из прогресса вижу только растения: ", "З прогресу бачу лише рослини: ") + plants.map(function (p) { return "«" + p.name + "» — «" + p.stage + "»"; }).join("; ") + ".", shown: shown, refusal: false, lang: lang };
      }
    }

    var labels = matchingLabels(q, pack);
    var namedShop = shopMatches(q, pack);
    var namedBtns = buttonList(pack, snapshot).filter(function (b) {
      var nb = normalize(b);
      var nq = normalize(q);
      if (nq.indexOf(nb) !== -1) return true;
      var stem = nb.slice(0, Math.min(5, nb.length));
      if (stem.length >= 4 && nq.indexOf(stem) !== -1) return true;
      return words(b).some(function (w) { return words(q).indexOf(w) !== -1; });
    });
    if (namedShop.length) {
      return { text: shortShopLine(q, namedShop[0], lang), shown: shown, refusal: false, lang: lang };
    }
    if (namedBtns.length) {
      return { text: tr(lang, "Есть кнопка ", "Є кнопка ") + namedBtns.slice(0, 2).map(gameQuote).join(", ") + tr(lang, ". Что она меняет, я не знаю.", ". Що вона змінює, я не знаю."), shown: shown, refusal: false, lang: lang };
    }
    if (labels.length) {
      return { text: tr(lang, "В данных игры есть «" + labels[0].text + "».", "У даних гри є «" + labels[0].text + "»."), shown: shown, refusal: false, lang: lang };
    }

    return { text: tr(lang, "Не знаю. В файлах игры и в текущем состоянии такого нет.", "Не знаю. У файлах гри та в поточному стані такого немає."), shown: shown, refusal: false, lang: lang };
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

  function systemPrompt(lang) {
    return tr(lang,
      "Ты помощник внутри учебной игры «Жизнь Гровера 2D». Отвечай по-русски, коротко, на ты, дружелюбно. Только игровой мир: предметы, магазин, ресурсы, кнопки, тревоги, прогресс. Не давай реальных инструкций по выращиванию, дозировок, схем света, продажи и обхода закона. Опирайся только на блок ДАННЫЕ. Если факта там нет, начни с «Не знаю». Не выдумывай цены, предметы, характеристики и действия. Ты ничего не покупаешь и не меняешь. 2–5 коротких предложений.",
      "Ти помічник усередині навчальної гри «Жизнь Гровера 2D». Відповідай українською, коротко, на ти, дружньо. Лише ігровий світ: предмети, магазин, ресурси, кнопки, тривоги, прогрес. Не давай справжніх інструкцій із вирощування, дозувань, схем світла, продажу й обходу закону. Спирайся лише на блок ДАНІ. Якщо факту там немає, почни з «Не знаю». Не вигадуй ціни, предмети, характеристики й дії. Ти нічого не купуєш і не змінюєш. 2–5 коротких речень.");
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

  function onlineMessages(question, snapshot, pack, messages, lang) {
    var prior = (messages || []).slice(-6).map(function (m) {
      return { role: m.role === "assistant" ? "assistant" : "user", content: String(m.text || "").slice(0, 500) };
    });
    var head = lang === "uk" ? "ДАНІ" : "ДАННЫЕ";
    var ask = lang === "uk" ? "ПИТАННЯ" : "ВОПРОС";
    prior.push({ role: "user", content: head + ":\n" + contextBlock(question, snapshot, pack) + "\n" + ask + ":\n" + String(question || "").slice(0, 400) });
    return prior;
  }

  function providerOutcome(provider, json) {
    var text = parseProviderResponse(provider, json);
    var truncated = false;
    if (provider === "gemini") {
      var reason = json && json.candidates && json.candidates[0] && json.candidates[0].finishReason;
      if (reason === "MAX_TOKENS") truncated = true;
    } else if (json && json.choices && json.choices[0] && json.choices[0].finish_reason === "length") {
      truncated = true;
    }
    if (text.length > 900) truncated = true;
    return { text: truncated ? "" : text, truncated: truncated };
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

  function allowBlob(ctx) {
    return normalize(JSON.stringify({
      pack: ctx && ctx.pack,
      snapshot: ctx && ctx.snapshot
    }));
  }

  var HELPER_LEXICON = {};
  ("знаю данных игры витрине витрина покупку совершаю текст ближе всего подпись сейчас ответ совпал поэтому использую кнопки нажимаю показываю только читаю ничего меняю состоянии значение поля вижу тревоги дальше подсказка сервис ключ лимит связи недоступен принял запретил вовремя вопрос история диалога контекст внешнюю модель личные проекта стоит цена помогает рядом лежит ассортимент выдумывать товар файлах удалось прочитать можешь кнопкой меняет написано иначе добавляю прочитанном нужного строке других растений стадия прогресса бачу зараз даних вітрині нічого купую підпис найближче поруч вигадувати товару вдалося змінює інакше додаю прочитаному потрібного інших прогресу підказка ліміт вчасно питання історія зовнішню особисті проєкту коштує").split(/\s+/).forEach(function (w) {
    if (w) HELPER_LEXICON[normalize(w)] = 1;
  });

  function acceptOnlineAnswer(text, ctx) {
    var t = String(text || "").replace(/\s+/g, " ").trim();
    if (!t) return null;
    if (t.length > 900) return null;
    var low = normalize(t);
    if (/(^|\s)(я купил|я купила|я полил|я изменил|я сохранил|я нажал|я купив|я полив|я змінив|я зберіг|я натиснув|куплено мною|збережено мною)(?=\s|$)/.test(low)) return null;
    var blob = allowBlob(ctx);
    var quotes = t.match(/[«"]([^»"]{2,80})[»"]/g) || [];
    for (var i = 0; i < quotes.length; i++) {
      var inner = normalize(quotes[i].replace(/^[«"]|[»"]$/g, ""));
      if (inner && inner !== "не знаю" && blob.indexOf(inner) === -1) return null;
    }
    var nums = t.match(/\d+/g) || [];
    for (var n = 0; n < nums.length; n++) {
      var num = nums[n];
      var at = t.indexOf(num);
      var around = normalize(t.slice(Math.max(0, at - 16), at + num.length + 8));
      var priced = num.length >= 2 || /цен|цін|кошту|стоит|за |деньг|грош|монет|урож|характерист|стат/.test(around);
      if (priced && blob.indexOf(num) === -1) return null;
    }
    var actions = t.match(/(?:купи(?:ть|ти)?|нажми|натисни|открой|відкрий)\s+([^.,:;!?]{3,40})/ig) || [];
    for (var a = 0; a < actions.length; a++) {
      var tail = normalize(actions[a].replace(/^(купи(?:ть|ти)?|нажми|натисни|открой|відкрий)\s+/i, ""));
      if (tail && blob.indexOf(tail) === -1) return null;
    }
    var sentences = t.split(/(?<=[.!?])\s+/);
    for (var s = 0; s < sentences.length; s++) {
      var wordsIn = sentences[s].split(/\s+/);
      for (var w = 1; w < wordsIn.length; w++) {
        var bare = wordsIn[w].replace(/^[«"(\[]+|[»".,:;!?)\]]+$/g, "");
        if (/^[А-ЯІЇЄҐ][а-яіїєґ'’-]{3,}$/.test(bare) && blob.indexOf(normalize(bare)) === -1) return null;
      }
    }
    var pieces = low.split(/[^a-z0-9а-яіїєґ]+/);
    for (var p = 0; p < pieces.length; p++) {
      var word = pieces[p];
      if (word.length < 5 || HELPER_LEXICON[word] || blob.indexOf(word) !== -1) continue;
      return null;
    }
    return t;
  }

  function scrub(text, secrets) {
    var out = String(text == null ? "" : text);
    var list = secrets || [];
    for (var i = 0; i < list.length; i++) {
      var secret = String(list[i] || "");
      if (secret.length >= 6) out = out.split(secret).join("[скрыто]");
    }
    out = out.replace(/([?&]key=)[^&\s"']+/gi, "$1[скрыто]");
    out = out.replace(/\b(?:sk|rk|gsk)-[A-Za-z0-9_\-]{8,}/g, "[скрыто]");
    out = out.replace(/\bAIza[0-9A-Za-z_\-]{10,}/g, "[скрыто]");
    return out;
  }

  function foreignKeyLeak(provider, serialized, keys) {
    var blob = String(serialized || "");
    var leaks = [];
    var ids = keys ? Object.keys(keys) : [];
    for (var i = 0; i < ids.length; i++) {
      if (ids[i] === provider) continue;
      var secret = String(keys[ids[i]] || "");
      if (secret.length >= 6 && blob.indexOf(secret) !== -1) leaks.push(ids[i]);
    }
    return leaks;
  }

  var HELPER_WRITE_KEYS = {
    "grower2d.helper.settings": 1,
    "grower2d.helper.chat": 1,
    "grower2d.helper.seen": 1,
    "grower2d.helper.pack": 1
  };

  function isHelperWriteKey(key) {
    return !!HELPER_WRITE_KEYS[String(key || "")];
  }

  function mutationOutsideHelper(records, helper) {
    if (!records || !records.length) return false;
    for (var i = 0; i < records.length; i++) {
      var node = records[i] && records[i].target;
      var el = node && node.nodeType === 1 ? node : (node && node.parentNode);
      if (!helper || !el || !helper.contains(el)) return true;
    }
    return false;
  }

  var PROVIDER_ORDER = ["gemini", "groq", "openrouter"];

  function replayChain(chain, events, ctx) {
    var log = [];
    var calls = {};
    var cursor = 0;
    for (var i = 0; i < chain.length; i++) {
      var provider = chain[i];
      calls[provider] = (calls[provider] || 0) + 1;
      if (calls[provider] > 1) {
        log.push({ provider: provider, action: "stop", reason: "repeat-blocked" });
        break;
      }
      var ev = events[cursor++] || { httpStatus: 0, message: "no event" };
      if (ev.httpStatus !== 200) {
        var kind = classifyFailure({ status: ev.httpStatus, message: ev.message || "", name: ev.name });
        log.push({ provider: provider, status: ev.httpStatus, kind: kind, action: "skip", message: ev.message || "" });
        continue;
      }
      if (ev.truncated) {
        log.push({ provider: provider, status: 200, kind: "truncated", action: "skip" });
        continue;
      }
      var accepted = acceptOnlineAnswer(ev.text || "", ctx);
      if (!accepted) {
        log.push({ provider: provider, status: 200, kind: "ungrounded", action: "skip" });
        continue;
      }
      log.push({ provider: provider, status: 200, action: "accept" });
      return { log: log, accepted: provider, calls: calls };
    }
    return { log: log, accepted: null, calls: calls };
  }

  function providerChain(settings) {
    var mode = (settings && settings.mode) || "auto";
    if (mode === "offline") return [];
    var seq = mode === "auto" ? PROVIDER_ORDER.slice() : (PROVIDER_ORDER.indexOf(mode) === -1 ? [] : [mode]);
    var keys = (settings && settings.keys) || {};
    return seq.filter(function (id) { return String(keys[id] || "").trim(); });
  }

  function classifyFailure(err) {
    var status = Number(err && err.status) || 0;
    var msg = String((err && (err.message || err.name)) || "");
    if (err && (err.name === "AbortError" || /abort|timeout|timed out/i.test(msg))) return "timeout";
    if (status === 429 || /too many|rate limit|resource exhausted|quota/i.test(msg)) return "429";
    if (status === 401 || /api key|invalid api|API_KEY_INVALID|unauth/i.test(msg) || (status === 400 && /api key|not valid/i.test(msg))) return "401";
    if (status === 403 || /forbidden/i.test(msg)) return "403";
    if (status === 0 || /failed to fetch|networkerror|offline|load failed|internet disconnected/i.test(msg)) return "offline";
    if (status >= 500 || /unavailable|bad gateway/i.test(msg)) return "unavailable";
    return "unavailable";
  }

  function providerSkipText(lang, provider, kind) {
    var name = provider === "gemini" ? "Gemini" : provider === "groq" ? "Groq" : provider === "openrouter" ? "OpenRouter" : provider;
    var ru = { "401": "не принял ключ", "403": "запретил доступ", "429": "лимит запросов", timeout: "не ответил вовремя", offline: "нет связи", unavailable: "недоступен", ungrounded: "ответ не совпал с данными игры", truncated: "ответ оборвался" };
    var uk = { "401": "не прийняв ключ", "403": "заборонив доступ", "429": "ліміт запитів", timeout: "не відповів вчасно", offline: "немає зв'язку", unavailable: "недоступний", ungrounded: "відповідь не збіглася з даними гри", truncated: "відповідь обірвалась" };
    var map = lang === "uk" ? uk : ru;
    return name + ": " + (map[kind] || map.unavailable) + ".";
  }

  function privacySentText(lang, mode) {
    if (mode === "auto") {
      return tr(lang,
        "Сейчас спрошу внешнюю модель. Вопрос, история диалога и игровой контекст могут уйти по очереди в Gemini, Groq и OpenRouter, пока кто-то не ответит. Это личные ключи, не ключ проекта.",
        "Зараз запитаю зовнішню модель. Питання, історія діалогу й ігровий контекст можуть піти по черзі в Gemini, Groq і OpenRouter, поки хтось не відповість. Це особисті ключі, не ключ проєкту.");
    }
    return tr(lang,
      "Сейчас спрошу внешнюю модель. Вопрос, история диалога и игровой контекст уйдут только выбранному сервису. Это личный ключ, не ключ проекта.",
      "Зараз запитаю зовнішню модель. Питання, історія діалогу й ігровий контекст підуть лише обраному сервісу. Це особистий ключ, не ключ проєкту.");
  }

  function uiText(lang) {
    var uk = lang === "uk";
    return {
      title: uk ? "Помічник" : "Помощник",
      sub: uk ? "Лише читання · гру не змінюю" : "Только чтение · игра не меняется",
      settings: uk ? "Налаштування" : "Настройки",
      close: uk ? "Закрити" : "Закрыть",
      chips: uk ? ["Що не так?", "Що купити?", "Що далі?"] : ["Что не так?", "Что купить?", "Что дальше?"],
      placeholder: uk ? "Питай про магазин, ресурс або кнопку" : "Спроси про магазин, ресурс или кнопку",
      send: uk ? "Запитати" : "Спросить",
      aria: uk ? "Відкрити ігрового помічника" : "Открыть игрового помощника",
      dialog: uk ? "Ігровий помічник" : "Игровой помощник",
      thinking: uk ? "Дивлюсь дані гри…" : "Смотрю данные игры…",
      save: uk ? "Зберегти ключі" : "Сохранить ключи",
      clear: uk ? "Стерти ключі" : "Стереть ключи",
      modeLabel: uk ? "Режим" : "Режим",
      privacy: uk
        ? "Якщо заповнено хоча б один особистий ключ, питання, історія діалогу й ігровий контекст (екран і збереження, які помічник прочитав) надсилаються сервісу. В режимі «авто» це по черзі Gemini, потім Groq, потім OpenRouter, якщо попередній відповів помилкою. У ручному режимі дані йдуть лише в обраний сервіс. Ключ лежить у localStorage цього браузера: його видно на пристрої, у резервних копіях і в інструментах розробника. Це не секрет і не ключ проєкту. Ключ проєкту сюди вставляти не можна."
        : "Если заполнен хотя бы один личный ключ, вопрос, история диалога и игровой контекст (экран и сохранение, которые помощник прочитал) отправляются сервису. В режиме «авто» это по очереди Gemini, затем Groq, затем OpenRouter, если предыдущий ответил ошибкой. В ручном режиме данные идут только в выбранный сервис. Ключ лежит в localStorage этого браузера: его видно на устройстве, в резервных копиях и в инструментах разработчика. Это не секрет и не ключ проекта. Ключ проекта сюда вставлять нельзя.",
      statusOff: uk ? "Зараз без ключів: відповіді лише з даних гри." : "Сейчас без ключей: ответы только из данных игры.",
      statusAuto: uk ? "Зараз авто: Gemini → Groq → OpenRouter → офлайн. Порожній ключ пропускається." : "Сейчас авто: Gemini → Groq → OpenRouter → офлайн. Пустой ключ пропускается.",
      statusManual: uk ? "Зараз лише " : "Сейчас только ",
      bubble: uk ? "У грі помітив: «" : "В игре заметил: «",
      bubbleTail: uk ? "». Натисни, якщо потрібна підказка. Сам я нічого не змінюю." : "». Нажми, если нужна подсказка. Сам я ничего не меняю.",
      dropped: uk ? "Мережева відповідь не збіглася з даними гри, тому не використовую її. " : "Сетевой ответ не совпал с данными игры, поэтому не использую его. ",
      fallback: uk ? "Відповідаю за даними гри." : "Отвечаю по данным игры.",
      unknownRead: uk ? "Не знаю. Не зміг прочитати дані гри, тому нічого не вигадую." : "Не знаю. Не смог прочитать данные игры, поэтому ничего не придумываю."
    };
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
    classifyFailure: classifyFailure,
    providerChain: providerChain,
    replayChain: replayChain,
    providerOutcome: providerOutcome,
    scrub: scrub,
    foreignKeyLeak: foreignKeyLeak,
    isHelperWriteKey: isHelperWriteKey,
    mutationOutsideHelper: mutationOutsideHelper,
    providerSkipText: providerSkipText,
    privacySentText: privacySentText,
    detectLang: detectLang,
    uiText: uiText,
    emptyPack: emptyPack,
    emptySnap: emptySnap
  };
});
