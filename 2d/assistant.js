/* Панель помощника внутри уже запущенной 2D-игры.
   Только чтение: не пишет в игровые ключи, не жмёт кнопки игры, не меняет деньги и растения.
   Без ключа и без сети отвечает офлайн. Ошибка сети не должна ронять игру. */
(function () {
  "use strict";
  if (window.__GROWER_HELPER_BOOTED__) return;
  window.__GROWER_HELPER_BOOTED__ = true;

  var brain = window.GrowerHelperBrain;
  if (!brain) return;

  var SETTINGS_KEY = "grower2d.helper.settings";
  var CHAT_KEY = "grower2d.helper.chat";
  var SEEN_KEY = "grower2d.helper.seen";
  var PACK_KEY = "grower2d.helper.pack";

  var PROVIDERS = {
    gemini: { label: "Gemini", model: "gemini-2.5-flash" },
    groq: { label: "Groq", model: "llama-3.1-8b-instant" },
    openrouter: { label: "OpenRouter", model: "openrouter/free" }
  };

  var pack = loadPack();
  var settings = loadSettings();
  var history = loadHistory();
  var busy = false;
  var root, logEl, panel, bubble, launchBtn, inputEl, statusEl;

  function loadPack() {
    try {
      if (window.__GROWER_HELPER_PACK__ && typeof window.__GROWER_HELPER_PACK__ === "object") return window.__GROWER_HELPER_PACK__;
    } catch (e) {}
    try {
      var raw = sessionStorage.getItem(PACK_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return brain.emptyPack();
  }

  function loadSettings() {
    var base = { provider: "gemini", apiKey: "", model: "" };
    try {
      var raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return base;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return base;
      base.provider = PROVIDERS[parsed.provider] ? parsed.provider : "gemini";
      base.apiKey = typeof parsed.apiKey === "string" ? parsed.apiKey : "";
      base.model = typeof parsed.model === "string" ? parsed.model : "";
    } catch (e) {}
    return base;
  }

  function saveSettings(next) {
    settings = next;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch (e) {}
  }

  function loadHistory() {
    var empty = { shown: [], messages: [] };
    try {
      var raw = sessionStorage.getItem(CHAT_KEY);
      if (!raw) return empty;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return empty;
      parsed.shown = Array.isArray(parsed.shown) ? parsed.shown.slice(-30) : [];
      parsed.messages = Array.isArray(parsed.messages) ? parsed.messages.slice(-20) : [];
      return parsed;
    } catch (e) { return empty; }
  }

  function saveHistory() {
    try {
      var slim = {
        shown: (history.shown || []).slice(-30),
        messages: (history.messages || []).slice(-20).map(function (m) {
          return { role: m.role, text: String(m.text || "").slice(0, 900) };
        })
      };
      sessionStorage.setItem(CHAT_KEY, JSON.stringify(slim));
    } catch (e) {}
  }

  function seenIds() {
    try {
      var raw = sessionStorage.getItem(SEEN_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }

  function rememberSeen(id) {
    try {
      var list = seenIds();
      if (list.indexOf(id) === -1) list.push(id);
      sessionStorage.setItem(SEEN_KEY, JSON.stringify(list.slice(-40)));
    } catch (e) {}
  }

  function cloneData(value, depth, keyName) {
    if (keyName && brain.isSecretStorage(keyName, typeof value === "string" ? value : "")) return undefined;
    if (depth > 4 || value == null) return value == null ? value : null;
    var t = typeof value;
    if (t === "number" || t === "boolean") return value;
    if (t === "string") {
      if (brain.isSecretStorage(keyName || "", value)) return undefined;
      return value.length > 180 ? value.slice(0, 180) : value;
    }
    if (t !== "object") return undefined;
    if (value.nodeType || value === window || value === document) return undefined;
    if (Array.isArray(value)) {
      var arr = [];
      for (var i = 0; i < value.length && i < 20; i++) {
        var item = cloneData(value[i], depth + 1, "");
        if (item !== undefined) arr.push(item);
      }
      return arr;
    }
    var out = {};
    var keys;
    try { keys = Object.keys(value).slice(0, 40); } catch (e) { return undefined; }
    for (var k = 0; k < keys.length; k++) {
      try {
        var child = cloneData(value[keys[k]], depth + 1, keys[k]);
        if (child !== undefined) out[keys[k]] = child;
      } catch (e2) {}
    }
    return out;
  }

  function readSnapshot() {
    var snap = brain.emptySnap();
    var keys = pack.saveKeys || [];
    for (var i = 0; i < keys.length; i++) {
      if (brain.isSecretStorage(keys[i], "")) continue;
      var raw = null;
      try { raw = localStorage.getItem(keys[i]); } catch (e) { raw = null; }
      if (raw == null) {
        try { raw = sessionStorage.getItem(keys[i]); } catch (e2) { raw = null; }
      }
      if (raw == null || brain.isSecretStorage(keys[i], raw)) continue;
      var data = null;
      try { data = JSON.parse(raw); } catch (e3) { data = raw.slice(0, 180); }
      var cloned = cloneData(data, 0, "");
      if (cloned !== undefined) snap.saves.push({ key: keys[i], data: cloned });
    }
    var winKeys = (pack.windowKeys || []).concat(["gameState", "game", "STATE", "save", "player", "world"]);
    var seenW = {};
    for (var w = 0; w < winKeys.length; w++) {
      var name = winKeys[w];
      if (!name || seenW[name] || brain.isSecretStorage(name, "")) continue;
      seenW[name] = 1;
      var value;
      try { value = window[name]; } catch (e4) { continue; }
      if (!value || typeof value !== "object" || typeof value === "function") continue;
      var copied = cloneData(value, 0, name);
      if (copied && typeof copied === "object") snap.windowStates.push({ key: name, data: copied });
    }
    try {
      var nodes = document.querySelectorAll("[role='alert'], [role='status'], .alert, .alarm, .toast, .warn, .warning, .danger, .error, .problem");
      for (var n = 0; n < nodes.length && snap.alerts.length < 8; n++) {
        if (root && root.contains(nodes[n])) continue;
        var text = (nodes[n].innerText || nodes[n].textContent || "").replace(/\s+/g, " ").trim();
        if (text.length >= 4 && text.length <= 180) snap.alerts.push(text);
      }
    } catch (e5) {}
    try {
      var buttons = document.querySelectorAll("button, [role='button'], a");
      for (var b = 0; b < buttons.length && snap.buttons.length < 20; b++) {
        if (root && root.contains(buttons[b])) continue;
        var label = (buttons[b].innerText || buttons[b].getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
        if (label.length >= 2 && label.length <= 40) snap.buttons.push(label);
      }
    } catch (e6) {}
    return snap;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function mount() {
    if (!document.body) return false;
    var existing = document.getElementById("grower-helper-root");
    if (existing) { root = existing; return true; }
    root = el("div");
    root.id = "grower-helper-root";

    launchBtn = el("button", "gh-launch", "Пом");
    launchBtn.type = "button";
    launchBtn.setAttribute("aria-label", "Открыть игрового помощника");

    bubble = el("button", "gh-bubble");
    bubble.type = "button";
    bubble.hidden = true;

    panel = el("section", "gh-panel");
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Игровой помощник");

    var head = el("div", "gh-head");
    var titles = el("div");
    titles.appendChild(el("h2", "", "Помощник"));
    titles.appendChild(el("p", "", "Только чтение · игра не меняется"));
    var gear = el("button", "gh-icon", "Настройки");
    gear.type = "button";
    var close = el("button", "gh-icon", "Закрыть");
    close.type = "button";
    head.appendChild(titles);
    head.appendChild(gear);
    head.appendChild(close);

    logEl = el("div", "gh-log");
    logEl.setAttribute("aria-live", "polite");

    var chips = el("div", "gh-chips");
    ["Что не так?", "Что купить?", "Что дальше?"].forEach(function (label) {
      var chip = el("button", "gh-chip", label);
      chip.type = "button";
      chip.addEventListener("click", function () { ask(label.replace(/\?$/, "")); });
      chips.appendChild(chip);
    });

    var form = el("form", "gh-form");
    inputEl = document.createElement("input");
    inputEl.type = "text";
    inputEl.maxLength = 400;
    inputEl.placeholder = "Спроси про магазин, ресурс или кнопку";
    inputEl.setAttribute("aria-label", "Вопрос помощнику");
    inputEl.autocomplete = "off";
    var send = el("button", "gh-send", "Спросить");
    send.type = "submit";
    form.appendChild(inputEl);
    form.appendChild(send);

    var settingsBox = el("div", "gh-settings");
    settingsBox.hidden = true;
    settingsBox.appendChild(el("p", "", "Ключ необязателен. Без него помощник работает по файлам и экрану игры. Если введёшь свой ключ, он лежит в localStorage этого браузера. Это не секрет: его видно на устройстве, в резервных копиях браузера и в инструментах разработчика. В GitHub ключ не попадает. Не вводи его на чужом компьютере."));
    var providerLabel = el("label", "", "Сервис");
    var provider = document.createElement("select");
    provider.id = "gh-provider";
    Object.keys(PROVIDERS).forEach(function (id) {
      var opt = document.createElement("option");
      opt.value = id;
      opt.textContent = PROVIDERS[id].label;
      provider.appendChild(opt);
    });
    var keyLabel = el("label", "", "Ключ API");
    var keyInput = document.createElement("input");
    keyInput.type = "password";
    keyInput.id = "gh-key";
    keyInput.autocomplete = "off";
    keyInput.spellcheck = false;
    keyInput.placeholder = "Можно оставить пустым";
    var modelLabel = el("label", "", "Модель, если нужна другая");
    var modelInput = document.createElement("input");
    modelInput.type = "text";
    modelInput.id = "gh-model";
    modelInput.placeholder = "Пусто — модель по умолчанию";
    var row = el("div", "gh-row");
    var saveBtn = el("button", "gh-icon", "Сохранить ключ");
    saveBtn.type = "button";
    var clearBtn = el("button", "gh-icon", "Стереть ключ");
    clearBtn.type = "button";
    row.appendChild(saveBtn);
    row.appendChild(clearBtn);
    statusEl = el("div", "gh-status", "");
    settingsBox.appendChild(providerLabel);
    settingsBox.appendChild(provider);
    settingsBox.appendChild(keyLabel);
    settingsBox.appendChild(keyInput);
    settingsBox.appendChild(modelLabel);
    settingsBox.appendChild(modelInput);
    settingsBox.appendChild(row);
    settingsBox.appendChild(statusEl);

    panel.appendChild(head);
    panel.appendChild(logEl);
    panel.appendChild(chips);
    panel.appendChild(form);
    panel.appendChild(settingsBox);
    root.appendChild(launchBtn);
    root.appendChild(bubble);
    root.appendChild(panel);
    document.body.appendChild(root);

    function fillSettings() {
      provider.value = settings.provider || "gemini";
      keyInput.value = settings.apiKey || "";
      modelInput.value = settings.model || "";
      paintStatus();
    }
    fillSettings();

    function paintStatus() {
      if (!settings.apiKey) statusEl.textContent = "Сейчас без ключа: ответы только из данных игры.";
      else statusEl.textContent = "Сейчас " + (PROVIDERS[settings.provider] || PROVIDERS.gemini).label + ". Если сервис молчит, отвечу по данным игры.";
    }

    function stop(e) { e.stopPropagation(); }

    root.addEventListener("pointerdown", stop);
    root.addEventListener("click", stop);
    root.addEventListener("touchstart", stop, { passive: true });
    root.addEventListener("keydown", function (e) {
      e.stopPropagation();
      if (e.key === "Escape" && !panel.hidden) {
        panel.hidden = true;
        inputEl.blur();
      }
    });

    function layout() {
      var narrow = Math.min(window.innerWidth || 1024, document.documentElement.clientWidth || 1024) <= 640;
      panel.classList.toggle("gh-narrow", narrow);
    }
    layout();
    window.addEventListener("resize", layout);

    launchBtn.addEventListener("click", function () {
      layout();
      panel.hidden = !panel.hidden;
      bubble.hidden = true;
      if (!panel.hidden) {
        if (!logEl.childNodes.length) push("assistant", brain.answerOffline({ question: "", snapshot: safeSnap(), pack: pack, history: history }).text);
        inputEl.focus();
      }
    });
    close.addEventListener("click", function () { panel.hidden = true; inputEl.blur(); });
    gear.addEventListener("click", function () {
      settingsBox.hidden = !settingsBox.hidden;
      if (!settingsBox.hidden) fillSettings();
    });
    bubble.addEventListener("click", function () {
      panel.hidden = false;
      bubble.hidden = true;
      var text = bubble.getAttribute("data-text") || "";
      if (text) push("assistant", text);
      inputEl.focus();
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = inputEl.value.trim();
      if (!q) return;
      inputEl.value = "";
      ask(q);
    });
    saveBtn.addEventListener("click", function () {
      saveSettings({
        provider: PROVIDERS[provider.value] ? provider.value : "gemini",
        apiKey: keyInput.value.trim(),
        model: modelInput.value.trim()
      });
      paintStatus();
    });
    clearBtn.addEventListener("click", function () {
      keyInput.value = "";
      saveSettings({ provider: settings.provider, apiKey: "", model: settings.model });
      fillSettings();
    });

    if (history.messages && history.messages.length) {
      history.messages.forEach(function (m) { append(m.role, m.text); });
    }
    return true;
  }

  function append(role, text) {
    if (!logEl) return;
    var node = el("div", "gh-msg " + (role === "user" ? "gh-user" : "gh-bot"), text);
    logEl.appendChild(node);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function push(role, text) {
    append(role, text);
    history.messages = history.messages || [];
    history.messages.push({ role: role, text: text });
    if (history.messages.length > 20) history.messages = history.messages.slice(-20);
    saveHistory();
  }

  function safeSnap() {
    try { return readSnapshot(); } catch (e) { return brain.emptySnap(); }
  }

  function ask(question) {
    if (busy) return;
    busy = true;
    var prior = { shown: (history.shown || []).slice(), messages: (history.messages || []).slice() };
    push("user", question);
    var pending = el("div", "gh-msg gh-bot", "Смотрю данные игры…");
    logEl.appendChild(pending);
    var snapshot = safeSnap();
    var offline;
    try {
      offline = brain.answerOffline({ question: question, snapshot: snapshot, pack: pack, history: prior });
    } catch (e) {
      finish("Не знаю. Не смог прочитать данные игры, поэтому ничего не придумываю.");
      return;
    }
    history.shown = offline.shown || history.shown;
    saveHistory();

    function finish(text) {
      pending.textContent = text;
      history.messages.push({ role: "assistant", text: text });
      if (history.messages.length > 20) history.messages = history.messages.slice(-20);
      saveHistory();
      busy = false;
      logEl.scrollTop = logEl.scrollHeight;
    }

    if (!settings.apiKey || offline.refusal) {
      finish(offline.text);
      return;
    }
    callProvider(question, snapshot).then(function (text) {
      var accepted = brain.acceptOnlineAnswer(text, { question: question, snapshot: snapshot, pack: pack });
      if (!accepted) finish("Сетевой ответ не совпал с данными игры, поэтому не использую его. " + offline.text);
      else finish(accepted);
    }).catch(function (err) {
      finish(brain.networkFailureText(err) + " " + offline.text);
    });
  }

  function providerBody(question, snapshot) {
    var messages = brain.onlineMessages(question, snapshot, pack, history.messages.slice(0, -1));
    var model = settings.model || PROVIDERS[settings.provider].model;
    if (settings.provider === "gemini") {
      var contents = messages.map(function (m) {
        return { role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] };
      });
      return {
        url: "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(settings.apiKey),
        headers: { "Content-Type": "application/json" },
        body: {
          system_instruction: { parts: [{ text: brain.systemPrompt() }] },
          contents: contents,
          generationConfig: { maxOutputTokens: 280, temperature: 0.3 }
        }
      };
    }
    var headers = { "Content-Type": "application/json", "Authorization": "Bearer " + settings.apiKey };
    var url = settings.provider === "groq"
      ? "https://api.groq.com/openai/v1/chat/completions"
      : "https://openrouter.ai/api/v1/chat/completions";
    if (settings.provider === "openrouter") {
      headers["HTTP-Referer"] = location.origin;
      headers["X-Title"] = "Grower 2D helper";
    }
    return {
      url: url,
      headers: headers,
      body: {
        model: model,
        temperature: 0.3,
        max_tokens: 280,
        messages: [{ role: "system", content: brain.systemPrompt() }].concat(messages.map(function (m) {
          return { role: m.role, content: m.content };
        }))
      }
    };
  }

  function callProvider(question, snapshot) {
    var req = providerBody(question, snapshot);
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 12000);
    return fetch(req.url, {
      method: "POST",
      headers: req.headers,
      body: JSON.stringify(req.body),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      return res.text().then(function (raw) {
        var json = null;
        try { json = JSON.parse(raw); } catch (e) {}
        if (!res.ok) {
          var message = raw.slice(0, 240);
          if (json && json.error) message = json.error.message || json.error.status || message;
          var err = new Error(message);
          err.status = res.status;
          throw err;
        }
        var text = brain.parseProviderResponse(settings.provider, json);
        if (!text) {
          var empty = new Error("пустой ответ");
          empty.status = res.status;
          throw empty;
        }
        return text;
      });
    }).finally(function () { clearTimeout(timer); });
  }

  function scanProblems() {
    try {
      var problems = brain.detectProblems(safeSnap());
      var seen = seenIds();
      var fresh = null;
      for (var i = 0; i < problems.length; i++) {
        if (seen.indexOf(problems[i].id) === -1) { fresh = problems[i]; break; }
      }
      if (launchBtn) launchBtn.classList.toggle("gh-hot", problems.length > 0);
      if (!fresh || !bubble || !panel || !panel.hidden) return;
      rememberSeen(fresh.id);
      var text = "В игре заметил: «" + fresh.text + "». Нажми, если нужна подсказка. Сам я ничего не меняю.";
      bubble.textContent = text;
      bubble.setAttribute("data-text", text);
      bubble.hidden = false;
      setTimeout(function () { if (bubble) bubble.hidden = true; }, 10000);
    } catch (e) {}
  }

  function boot() {
    if (!mount()) {
      document.addEventListener("DOMContentLoaded", function () { mount(); scanProblems(); });
      return;
    }
    setTimeout(scanProblems, 1200);
    setInterval(function () {
      if (!document.getElementById("grower-helper-root")) {
        root = null;
        try { mount(); } catch (e) {}
      }
      scanProblems();
    }, 8000);
    try {
      var timer = null;
      var observer = new MutationObserver(function () {
        clearTimeout(timer);
        timer = setTimeout(scanProblems, 700);
      });
      observer.observe(document.body, { childList: true, subtree: true });
    } catch (e2) {}
  }

  try { boot(); } catch (e) {}
})();
