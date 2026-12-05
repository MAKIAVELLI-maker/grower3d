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
  var applyLang = function (lang) { settings.uiLang = lang === "uk" ? "uk" : "ru"; };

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

  function emptySettings() {
    return { mode: "auto", uiLang: "ru", keys: { gemini: "", groq: "", openrouter: "" }, models: { gemini: "", groq: "", openrouter: "" } };
  }

  function loadSettings() {
    var base = emptySettings();
    try {
      var raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return base;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return base;
      if (parsed.keys && typeof parsed.keys === "object") {
        ["gemini", "groq", "openrouter"].forEach(function (id) { base.keys[id] = String(parsed.keys[id] || ""); });
      } else if (typeof parsed.apiKey === "string" && PROVIDERS[parsed.provider]) {
        base.keys[parsed.provider] = parsed.apiKey;
        base.mode = parsed.provider;
      }
      if (parsed.models && typeof parsed.models === "object") {
        ["gemini", "groq", "openrouter"].forEach(function (id) { base.models[id] = String(parsed.models[id] || ""); });
      } else if (parsed.model && PROVIDERS[base.mode]) base.models[base.mode] = String(parsed.model);
      if (parsed.mode === "auto" || parsed.mode === "offline" || PROVIDERS[parsed.mode]) base.mode = parsed.mode;
      if (parsed.uiLang === "uk" || parsed.uiLang === "ru") base.uiLang = parsed.uiLang;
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
      parsed.privacyShown = !!parsed.privacyShown;
      return parsed;
    } catch (e) { return empty; }
  }

  function saveHistory() {
    try {
      var slim = {
        shown: (history.shown || []).slice(-30),
        privacyShown: !!history.privacyShown,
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
    var titleEl = el("h2", "", "Помощник");
    var subEl = el("p", "", "Только чтение · игра не меняется");
    titles.appendChild(titleEl);
    titles.appendChild(subEl);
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
    var chipBtns = [];
    ["Что не так?", "Что купить?", "Что дальше?"].forEach(function (label) {
      var chip = el("button", "gh-chip", label);
      chip.type = "button";
      chip.addEventListener("click", function () { ask(chip.textContent.replace(/\?$/, "")); });
      chips.appendChild(chip);
      chipBtns.push(chip);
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
    var privacyEl = el("p", "", "");
    var modeLabel = el("label", "", "Режим");
    var modeSelect = document.createElement("select");
    modeSelect.id = "gh-mode";
    [["auto", "Авто: Gemini → Groq → OpenRouter → офлайн"], ["gemini", "Только Gemini"], ["groq", "Только Groq"], ["openrouter", "Только OpenRouter"], ["offline", "Только офлайн"]].forEach(function (pair) {
      var opt = document.createElement("option");
      opt.value = pair[0];
      opt.textContent = pair[1];
      modeSelect.appendChild(opt);
    });
    var keyInputs = {};
    ["gemini", "groq", "openrouter"].forEach(function (id) {
      var lab = el("label", "", "Личный ключ " + PROVIDERS[id].label);
      lab.setAttribute("data-gh-keylab", id);
      var input = document.createElement("input");
      input.type = "password";
      input.id = "gh-key-" + id;
      input.autocomplete = "off";
      input.spellcheck = false;
      input.placeholder = "Можно оставить пустым";
      settingsBox.appendChild(lab);
      settingsBox.appendChild(input);
      keyInputs[id] = input;
    });
    var row = el("div", "gh-row");
    var saveBtn = el("button", "gh-icon", "Сохранить ключи");
    saveBtn.type = "button";
    var clearBtn = el("button", "gh-icon", "Стереть ключи");
    clearBtn.type = "button";
    row.appendChild(saveBtn);
    row.appendChild(clearBtn);
    statusEl = el("div", "gh-status", "");
    settingsBox.insertBefore(modeSelect, settingsBox.firstChild);
    settingsBox.insertBefore(modeLabel, settingsBox.firstChild);
    settingsBox.insertBefore(privacyEl, settingsBox.firstChild);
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

    function paintStatus() {
      var t = brain.uiText(settings.uiLang);
      var chain = brain.providerChain(settings);
      if (!chain.length || settings.mode === "offline") statusEl.textContent = t.statusOff;
      else if (settings.mode === "auto") statusEl.textContent = t.statusAuto;
      else statusEl.textContent = t.statusManual + (PROVIDERS[settings.mode] ? PROVIDERS[settings.mode].label : settings.mode) + ".";
    }

    applyLang = function (lang) {
      settings.uiLang = lang === "uk" ? "uk" : "ru";
      var t = brain.uiText(settings.uiLang);
      titleEl.textContent = t.title;
      subEl.textContent = t.sub;
      gear.textContent = t.settings;
      close.textContent = t.close;
      launchBtn.setAttribute("aria-label", t.aria);
      panel.setAttribute("aria-label", t.dialog);
      inputEl.placeholder = t.placeholder;
      inputEl.setAttribute("aria-label", t.placeholder);
      send.textContent = t.send;
      chipBtns.forEach(function (btn, i) { btn.textContent = t.chips[i]; });
      privacyEl.textContent = t.privacy;
      saveBtn.textContent = t.save;
      clearBtn.textContent = t.clear;
      paintStatus();
    };

    function fillSettings() {
      modeSelect.value = settings.mode || "auto";
      ["gemini", "groq", "openrouter"].forEach(function (id) { keyInputs[id].value = settings.keys[id] || ""; });
      paintStatus();
    }
    applyLang(settings.uiLang);
    fillSettings();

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
        if (!logEl.childNodes.length) push("assistant", brain.answerOffline({ question: "", snapshot: safeSnap(), pack: pack, history: history, lang: settings.uiLang }).text);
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
      settings.mode = modeSelect.value || "auto";
      ["gemini", "groq", "openrouter"].forEach(function (id) { settings.keys[id] = keyInputs[id].value.trim(); });
      saveSettings(settings);
      paintStatus();
    });
    clearBtn.addEventListener("click", function () {
      settings.keys = { gemini: "", groq: "", openrouter: "" };
      saveSettings(settings);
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
    var lang = brain.detectLang(question);
    applyLang(lang);
    try { saveSettings(settings); } catch (e) {}
    var prior = { shown: (history.shown || []).slice(), messages: (history.messages || []).slice() };
    push("user", question);
    var t = brain.uiText(lang);
    var chain = brain.providerChain(settings);
    var pending = el("div", "gh-msg gh-bot", t.thinking);
    logEl.appendChild(pending);
    var snapshot = safeSnap();
    var offline;
    try {
      offline = brain.answerOffline({ question: question, snapshot: snapshot, pack: pack, history: prior, lang: lang });
    } catch (e) {
      finish(t.unknownRead);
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

    if (!chain.length || offline.refusal) {
      finish(offline.text);
      return;
    }
    if (!history.privacyShown) {
      history.privacyShown = true;
      var note = el("div", "gh-msg gh-bot", brain.privacySentText(lang, settings.mode));
      logEl.insertBefore(note, pending);
      history.messages.push({ role: "assistant", text: note.textContent });
      saveHistory();
    }
    runChain(chain, 0, question, snapshot, lang, []).then(function (result) {
      var note = result.notes.length ? result.notes.join(" ") + " " : "";
      if (!result.text) finish(note + t.fallback + " " + offline.text);
      else finish(note + result.text);
    }).catch(function () {
      finish(t.fallback + " " + offline.text);
    });
  }

  function providerBody(id, question, snapshot, lang) {
    var secrets = secretList();
    var messages = brain.onlineMessages(question, snapshot, pack, history.messages, lang).map(function (m) {
      return { role: m.role, content: brain.scrub(m.content, secrets) };
    });
    var model = (settings.models && settings.models[id]) || PROVIDERS[id].model;
    var key = settings.keys[id];
    if (id === "gemini") {
      return {
        url: "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(key),
        headers: { "Content-Type": "application/json" },
        body: {
          system_instruction: { parts: [{ text: brain.systemPrompt(lang) }] },
          contents: messages.map(function (m) {
            return { role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] };
          }),
          generationConfig: { maxOutputTokens: 280, temperature: 0.2 }
        }
      };
    }
    var headers = { "Content-Type": "application/json", "Authorization": "Bearer " + key };
    if (id === "openrouter") {
      headers["HTTP-Referer"] = location.origin;
      headers["X-Title"] = "Grower 2D helper";
    }
    return {
      url: id === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions",
      headers: headers,
      body: {
        model: model,
        temperature: 0.2,
        max_tokens: 280,
        messages: [{ role: "system", content: brain.systemPrompt(lang) }].concat(messages.map(function (m) {
          return { role: m.role, content: m.content };
        }))
      }
    };
  }

  function callProvider(id, question, snapshot, lang) {
    var req = providerBody(id, question, snapshot, lang);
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
          var err = new Error(brain.scrub(String(message), secretList()));
          err.status = res.status;
          throw err;
        }
        var outcome = brain.providerOutcome(id, json);
        if (outcome.truncated) {
          var cut = new Error("truncated");
          cut.status = 200;
          cut.truncated = true;
          throw cut;
        }
        if (!outcome.text) {
          var empty = new Error("пустой ответ");
          empty.status = res.status;
          throw empty;
        }
        return brain.scrub(outcome.text, secretList());
      });
    }).finally(function () { clearTimeout(timer); });
  }

  function secretList() {
    var keys = (settings && settings.keys) || {};
    return ["gemini", "groq", "openrouter"].map(function (id) { return keys[id]; }).filter(function (v) { return v && String(v).length >= 6; });
  }

  function runChain(chain, index, question, snapshot, lang, notes) {
    if (index >= chain.length || index > 3) return Promise.resolve({ text: null, notes: notes });
    var id = chain[index];
    return callProvider(id, question, snapshot, lang).then(function (text) {
      var accepted = brain.acceptOnlineAnswer(text, { question: question, snapshot: snapshot, pack: pack });
      if (!accepted) {
        notes.push(brain.scrub(brain.providerSkipText(lang, id, "ungrounded"), secretList()));
        return runChain(chain, index + 1, question, snapshot, lang, notes);
      }
      return { text: brain.scrub(accepted, secretList()), notes: notes };
    }).catch(function (err) {
      var kind = err && err.truncated ? "truncated" : brain.classifyFailure(err);
      notes.push(brain.scrub(brain.providerSkipText(lang, id, kind), secretList()));
      return runChain(chain, index + 1, question, snapshot, lang, notes);
    });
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
      var copy = brain.uiText(settings.uiLang);
      var text = copy.bubble + fresh.text + copy.bubbleTail;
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
      if (document.hidden) return;
      if (!document.getElementById("grower-helper-root")) {
        root = null;
        try { mount(); } catch (e) {}
      }
      scanProblems();
    }, 8000);
    try {
      var timer = null;
      var observer = new MutationObserver(function (records) {
        if (!brain.mutationOutsideHelper(records, document.getElementById("grower-helper-root"))) return;
        clearTimeout(timer);
        timer = setTimeout(scanProblems, 700);
      });
      observer.observe(document.body, { childList: true, subtree: true });
    } catch (e2) {}
  }

  try { boot(); } catch (e) {}
})();
