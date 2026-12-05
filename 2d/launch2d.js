/* Запуск 2D-игры как в boot.js, плюс помощник. 3D этот файл не подключает.
   Помощник только читает файлы перед стартом и не меняет их. */
(function (root) {
  "use strict";

  function rewrite2dHtml(html, assets) {
    var out = String(html || "");
    var cssUrl = assets.cssUrl;
    var jsUrl = assets.jsUrl;
    if (/href=["']style\.css["']/.test(out)) {
      out = out.replace(/href=["']style\.css["']/, 'href="' + cssUrl + '"');
    } else if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, '<link rel="stylesheet" href="' + cssUrl + '"></head>');
    } else {
      out = '<link rel="stylesheet" href="' + cssUrl + '">' + out;
    }
    if (/src=["']game\.js["']/.test(out)) {
      out = out.replace(/src=["']game\.js["']/, 'src="' + jsUrl + '"');
    } else if (/<\/body>/i.test(out)) {
      out = out.replace(/<\/body>/i, '<script src="' + jsUrl + '"><\/script></body>');
    } else {
      out += '<script src="' + jsUrl + '"><\/script>';
    }
    var extra = '<link rel="stylesheet" href="' + assets.helperCss + '">' +
      '<script src="' + assets.brain + '"><\/script>' +
      '<script src="' + assets.ui + '"><\/script>';
    if (/<\/body>/i.test(out)) out = out.replace(/<\/body>/i, extra + "</body>");
    else out += extra;
    return out;
  }

  function launch2dGame(parts) {
    try { launch2dGameUnsafe(parts); }
    catch (e) {
      try { if (typeof launchGameFromParts === "function") launchGameFromParts(parts); } catch (e2) {}
    }
  }

  function launch2dGameUnsafe(parts) {
    var pack = null;
    try {
      if (root.GrowerHelperBrain && root.GrowerHelperBrain.buildHelperPack) {
        pack = root.GrowerHelperBrain.buildHelperPack(parts);
      }
    } catch (e) { pack = null; }
    if (!pack) pack = { version: 1, uiLines: [], labels: [], shop: [], buttons: [], saveKeys: [], windowKeys: [] };
    try { root.__GROWER_HELPER_PACK__ = pack; } catch (e) {}
    try { sessionStorage.setItem("grower2d.helper.pack", JSON.stringify(pack).slice(0, 350000)); } catch (e) {}

    var cssUrl = URL.createObjectURL(new Blob([parts.css || ""], { type: "text/css" }));
    var jsUrl = URL.createObjectURL(new Blob([parts.js || ""], { type: "text/javascript;charset=utf-8" }));
    var here = root.location && root.location.href ? root.location.href : "";
    var html = rewrite2dHtml(parts.html, {
      cssUrl: cssUrl,
      jsUrl: jsUrl,
      helperCss: new URL("assistant.css", here).href,
      brain: new URL("assistant-brain.js", here).href,
      ui: new URL("assistant.js", here).href
    });
    document.open();
    document.write(html);
    document.close();
  }

  root.launch2dGame = launch2dGame;
  root.rewrite2dHtml = rewrite2dHtml;
  if (typeof module !== "undefined" && module.exports) module.exports = { rewrite2dHtml: rewrite2dHtml };
})(typeof window !== "undefined" ? window : globalThis);
