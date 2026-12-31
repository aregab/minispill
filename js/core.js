/*
 * Felles kode for alle sidene: tema, highscore, navnedialog og reklameplasser.
 */
(function () {
  "use strict";

  var cfg = window.MINISPILL_CONFIG || {};
  var themes = window.MINISPILL_THEMES || {};

  // ---------- Tema ----------
  var params = new URLSearchParams(location.search);
  var themeKey = themes[params.get("tema")] ? params.get("tema") : themes[cfg.theme] ? cfg.theme : "jul";
  var theme = themes[themeKey];

  // Highscore-lister per spill. order "desc" = høyest er best, "asc" = lavest er best.
  var GAMES = {
    slede: { order: "desc", unit: "points" },
    race: { order: "asc", unit: "clock" },
    utfor: { order: "asc", unit: "clock" },
    tarn: { order: "desc", unit: "height" },
    ord: { order: "desc", unit: "points" },
    fang: { order: "desc", unit: "points" },
    pipe: { order: "desc", unit: "points" },
    slange: { order: "desc", unit: "points" },
    gaver: { order: "desc", unit: "points" },
    "dam-lett": { order: "asc", unit: "clock" },
    "dam-middels": { order: "asc", unit: "clock" },
    "dam-vanskelig": { order: "asc", unit: "clock" },
    "sveiper-lett": { order: "asc", unit: "time" },
    "sveiper-middels": { order: "asc", unit: "time" },
    "sveiper-vanskelig": { order: "asc", unit: "time" },
  };
  var LIST_SIZE = 10;

  // Teksten til et spill. Spill som ikke er laget for alle temaer, bruker juleversjonen.
  function gameTexts(key) {
    return theme.games[key] || themes.jul.games[key];
  }

  function formatScore(game, score) {
    if (GAMES[game] && GAMES[game].unit === "clock") {
      var cs = Math.floor(score / 10);
      var sec = ((cs % 6000) / 100).toFixed(2).replace(".", ",");
      return Math.floor(cs / 6000) + ":" + (sec.length < 5 ? "0" : "") + sec;
    }
    if (GAMES[game] && GAMES[game].unit === "time") {
      return (score / 1000).toFixed(1).replace(".", ",") + " s";
    }
    if (GAMES[game] && GAMES[game].unit === "height") {
      return (score / 100).toFixed(2).replace(".", ",") + " m";
    }
    return Number(score).toLocaleString("nb-NO") + " p";
  }

  function isBetter(game, a, b) {
    return GAMES[game].order === "asc" ? a < b : a > b;
  }

  // ---------- Lagring i nettleseren (reserve) ----------
  function storageGet(key, fallback) {
    try {
      var v = localStorage.getItem("minispill:" + key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  }
  function storageSet(key, value) {
    try {
      localStorage.setItem("minispill:" + key, JSON.stringify(value));
    } catch (e) {
      /* privat modus e.l. – ignorer */
    }
  }

  var localBackend = {
    name: "local",
    top: function (game) {
      return Promise.resolve(storageGet("hs:" + game, []));
    },
    submit: function (game, name, score) {
      var list = storageGet("hs:" + game, []);
      list.push({ name: name, score: score, created_at: new Date().toISOString() });
      list.sort(function (a, b) {
        return GAMES[game].order === "asc" ? a.score - b.score : b.score - a.score;
      });
      storageSet("hs:" + game, list.slice(0, LIST_SIZE));
      return Promise.resolve();
    },
  };

  // ---------- Supabase (felles liste på nett) ----------
  function supabaseBackend(url, key) {
    var base = url.replace(/\/+$/, "") + "/rest/v1/scores";
    var headers = { apikey: key, "Content-Type": "application/json" };
    // Gamle "anon"-nøkler er JWT-er og sendes også som Bearer. Nye "publishable"-nøkler sendes bare som apikey.
    if (key.indexOf("eyJ") === 0) headers.Authorization = "Bearer " + key;

    return {
      name: "supabase",
      top: function (game) {
        var q =
          "?select=name,score,created_at&game=eq." + encodeURIComponent(game) +
          "&order=score." + GAMES[game].order + ",created_at.asc&limit=" + LIST_SIZE;
        return fetch(base + q, { headers: headers }).then(function (r) {
          if (!r.ok) throw new Error("Supabase svarte " + r.status);
          return r.json();
        });
      },
      submit: function (game, name, score) {
        return fetch(base, {
          method: "POST",
          headers: Object.assign({ Prefer: "return=minimal" }, headers),
          body: JSON.stringify({ game: game, name: name, score: score }),
        }).then(function (r) {
          if (!r.ok) throw new Error("Supabase svarte " + r.status);
        });
      },
    };
  }

  var sb = cfg.supabase || {};
  var remote = sb.url && sb.anonKey ? supabaseBackend(sb.url, sb.anonKey) : null;
  var usingLocal = !remote;

  // Prøv nettlisten først. Hvis den feiler, brukes listen i nettleseren.
  function withFallback(method, args) {
    if (!remote || usingLocal) return localBackend[method].apply(null, args);
    return remote[method].apply(null, args).catch(function (err) {
      console.warn("Highscore på nett feilet, bruker lokal liste:", err);
      usingLocal = true;
      return localBackend[method].apply(null, args);
    });
  }

  var Highscore = {
    top: function (game) {
      return withFallback("top", [game]);
    },
    submit: function (game, name, score) {
      return withFallback("submit", [game, name, score]);
    },
    isLocal: function () {
      return usingLocal;
    },
    format: formatScore,
  };

  // ---------- Visning av highscore-liste ----------
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function renderList(el, game, highlight) {
    if (!el) return Promise.resolve([]);
    el.innerHTML = '<li class="hs-empty">Laster …</li>';
    return Highscore.top(game).then(function (list) {
      if (!list.length) {
        el.innerHTML = '<li class="hs-empty">Ingen resultater ennå. Bli den første!</li>';
      } else {
        var marked = false;
        el.innerHTML = list
          .map(function (row) {
            var mine = !marked && highlight && row.name === highlight.name && row.score === highlight.score;
            if (mine) marked = true;
            return (
              '<li class="' + (mine ? "hs-mine" : "") + '"><span class="hs-name">' + escapeHtml(row.name) +
              '</span><span class="hs-score">' + formatScore(game, row.score) + "</span></li>"
            );
          })
          .join("");
      }
      var note = el.parentNode && el.parentNode.querySelector(".hs-note");
      if (note) {
        note.textContent = Highscore.isLocal()
          ? "Listen lagres bare i denne nettleseren."
          : "Felles liste for alle som spiller.";
      }
      return list;
    });
  }

  function qualifies(game, score, list) {
    if (list.length < LIST_SIZE) return true;
    return isBetter(game, score, list[list.length - 1].score);
  }

  // ---------- Dialog for navn etter endt spill ----------
  function cleanName(s) {
    return String(s || "").replace(/\s+/g, " ").trim().slice(0, 16);
  }

  function showResult(opts) {
    // opts: { game, score, title, text, listEl, onAgain, onSaved, noSave }
    // onSaved kalles etter lagring. Uten den starter spillet på nytt.
    return Highscore.top(opts.game)
      .catch(function () {
        return [];
      })
      .then(function (list) {
        var canSave = !opts.noSave && opts.score > 0 && qualifies(opts.game, opts.score, list);
        var dlg = document.createElement("dialog");
        dlg.className = "result-dialog";
        dlg.innerHTML =
          "<h2>" + escapeHtml(opts.title) + "</h2>" +
          "<p>" + escapeHtml(opts.text) + "</p>" +
          '<p class="result-score">' + formatScore(opts.game, opts.score) + "</p>" +
          (canSave
            ? '<form class="result-form"><label for="hs-name">Du kom på topplista! Skriv navnet ditt:</label>' +
              '<input id="hs-name" name="name" maxlength="16" autocomplete="nickname" required>' +
              '<div class="result-buttons"><button type="submit" class="btn btn-primary">Lagre</button>' +
              '<button type="button" class="btn" data-again>Spill igjen</button></div></form>'
            : '<div class="result-buttons"><button type="button" class="btn btn-primary" data-again>Spill igjen</button></div>');
        document.body.appendChild(dlg);

        var input = dlg.querySelector("input");
        if (input) input.value = storageGet("name", "");

        function close(again) {
          dlg.close();
          dlg.remove();
          if (again && opts.onAgain) opts.onAgain();
        }
        dlg.addEventListener("cancel", function () {
          dlg.remove();
        });
        dlg.querySelectorAll("[data-again]").forEach(function (b) {
          b.addEventListener("click", function () {
            close(true);
          });
        });
        var form = dlg.querySelector("form");
        if (form) {
          form.addEventListener("submit", function (e) {
            e.preventDefault();
            var name = cleanName(input.value);
            if (!name) return;
            storageSet("name", name);
            var btn = form.querySelector("button[type=submit]");
            btn.disabled = true;
            btn.textContent = "Lagrer …";
            Highscore.submit(opts.game, name, opts.score)
              .catch(function (err) {
                console.warn(err);
              })
              .then(function () {
                renderList(opts.listEl, opts.game, { name: name, score: opts.score });
                close(!opts.onSaved);
                if (opts.onSaved) opts.onSaved();
              });
          });
        }
        dlg.showModal();
        if (input) input.select();
      });
  }

  // ---------- Reklameplasser ----------
  function setupAds() {
    var ads = cfg.ads || {};
    var slots = document.querySelectorAll(".annonse");
    if (!ads.enabled || !ads.client) {
      slots.forEach(function (s) {
        s.hidden = true;
      });
      return;
    }
    var script = document.createElement("script");
    script.async = true;
    script.crossOrigin = "anonymous";
    script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(ads.client);
    document.head.appendChild(script);
    slots.forEach(function (s) {
      var slotId = (ads.slots || {})[s.getAttribute("data-plass")];
      if (!slotId) {
        s.hidden = true;
        return;
      }
      s.innerHTML =
        '<ins class="adsbygoogle" style="display:block" data-ad-client="' + escapeHtml(ads.client) +
        '" data-ad-slot="' + escapeHtml(slotId) + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    });
  }

  // ---------- Fallende snø (eller blomster) ----------
  function setupFalling() {
    if (!theme.falling || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var box = document.createElement("div");
    box.className = "falling";
    box.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 28; i++) {
      var s = document.createElement("span");
      s.textContent = theme.falling;
      s.style.left = Math.random() * 100 + "%";
      s.style.fontSize = 8 + Math.random() * 14 + "px";
      s.style.animationDuration = 8 + Math.random() * 12 + "s";
      s.style.animationDelay = -Math.random() * 20 + "s";
      s.style.opacity = 0.3 + Math.random() * 0.5;
      box.appendChild(s);
    }
    document.body.prepend(box);
  }

  // ---------- Tekster fra tema og innstillinger ----------
  function applyTexts() {
    document.body.setAttribute("data-theme", themeKey);
    document.querySelectorAll("[data-site-name]").forEach(function (el) {
      el.textContent = cfg.siteName || "Minispill";
    });
    document.querySelectorAll("[data-tagline]").forEach(function (el) {
      el.textContent = theme.tagline;
    });
    document.querySelectorAll("[data-game-title]").forEach(function (el) {
      el.textContent = gameTexts(el.getAttribute("data-game-title")).title;
    });
    document.querySelectorAll("[data-game-icon]").forEach(function (el) {
      el.textContent = gameTexts(el.getAttribute("data-game-icon")).icon;
    });
    document.querySelectorAll("[data-game-intro]").forEach(function (el) {
      el.textContent = gameTexts(el.getAttribute("data-game-intro")).intro;
    });
    var page = document.body.getAttribute("data-game");
    if (page) document.title = gameTexts(page).title + " – " + (cfg.siteName || "Minispill");
    // Behold ?tema=... i lenker mellom sidene mens man tester.
    if (params.get("tema")) {
      document.querySelectorAll("a[href$='.html']").forEach(function (a) {
        a.href = a.getAttribute("href") + "?tema=" + encodeURIComponent(params.get("tema"));
      });
    }
  }

  // ---------- Spillfliser på forsiden ----------
  var GAME_LIST = [
    { key: "dam", kind: "Brettspill i 3D", image: "img/dam.jpg" },
    { key: "utfor", kind: "Utforrenn i 3D", image: "img/utfor.jpg" },
    { key: "slede", kind: "Flytur i 3D", image: "img/slede.jpg" },
    { key: "race", kind: "Bilspill i 3D", image: "img/race.jpg" },
    { key: "tarn", kind: "Stabling i 3D", image: "img/tarn.jpg" },
    { key: "ord", kind: "Ordspill" },
    { key: "fang", kind: "Fang og unngå" },
    { key: "pipe", kind: "Treff pipa" },
    { key: "slange", kind: "Slangespill" },
    { key: "gaver", kind: "Slå sammen" },
    { key: "sveiper", kind: "Logikk" },
  ];

  function renderGameGrid() {
    var grid = document.querySelector("[data-spillgrid]");
    if (!grid) return;
    grid.innerHTML = GAME_LIST.filter(function (g) {
      return theme.games[g.key]; // spillet finnes i dette temaet
    }).map(function (g) {
      var t = theme.games[g.key];
      var best = storageGet("best:" + g.key, 0);
      return (
        '<a class="flis' + (g.image ? " stor" : "") + '" href="spill/' + g.key + '.html" style="--c:' + escapeHtml(t.color) +
        (g.image ? ";background-image:url(" + g.image + ")" : "") + '">' +
        (g.image ? "" : '<span class="ikon" aria-hidden="true">' + t.icon + "</span>") +
        '<span class="type">' + g.kind + "</span>" +
        "<h2>" + escapeHtml(t.title) + "</h2>" +
        (best ? '<span class="rekord">Din beste: ' + formatScore(g.key, best) + "</span>" : "") +
        "</a>"
      );
    }).join("");
  }

  renderGameGrid();
  applyTexts();
  setupFalling();
  setupAds();

  window.Minispill = {
    theme: theme,
    themeKey: themeKey,
    Highscore: Highscore,
    renderList: renderList,
    showResult: showResult,
    storageGet: storageGet,
    storageSet: storageSet,
  };
})();
