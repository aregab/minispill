/* Gavestabelen – skyv like gaver sammen til større gaver. */
(function () {
  "use strict";
  var M = window.Minispill;
  var T = M.theme.games.gaver;
  var GAME = "gaver";
  var N = 4;
  var GOAL = 2048;

  var board = document.getElementById("brett");
  var elScore = document.getElementById("poeng");
  var elBest = document.getElementById("beste");
  var btnUndo = document.getElementById("angre");
  var listEl = document.getElementById("hs-list");

  // Farger per nivå (2, 4, 8, ...), fra snøhvit via rødt og grønt til gull.
  var COLORS = ["#f4f1ea", "#f6dede", "#f3b9b9", "#e88b8b", "#d9534f", "#c8102e",
    "#9ccf9f", "#5fae6a", "#1f7a3a", "#f7dd8b", "#f2c14e", "#e0a800"];

  var grid, tiles, nextId, score, best, over, reachedGoal, usedUndo, history, pending;
  best = M.storageGet("best:" + GAME, 0);
  elBest.textContent = best;

  for (var i = 0; i < N * N; i++) {
    var bg = document.createElement("div");
    bg.className = "gave-rute";
    board.appendChild(bg);
  }

  function level(v) {
    return Math.round(Math.log2(v)) - 1;
  }

  function place(t) {
    t.el.style.left = "calc(var(--gap) + " + t.c + " * ((100% - 5 * var(--gap)) / 4 + var(--gap)))";
    t.el.style.top = "calc(var(--gap) + " + t.r + " * ((100% - 5 * var(--gap)) / 4 + var(--gap)))";
  }

  function paint(t) {
    var l = level(t.v);
    t.el.style.background = COLORS[Math.min(l, COLORS.length - 1)];
    t.el.style.color = l >= 4 && l !== 9 && l !== 10 ? "#fff" : "#2b2b2b";
    t.el.innerHTML = '<span class="sym">' + T.tiles[Math.min(l, T.tiles.length - 1)] + '</span><span class="tall">' + t.v + "</span>";
    t.el.setAttribute("aria-label", String(t.v));
  }

  function createTile(r, c, v, cls) {
    var t = { id: nextId++, r: r, c: c, v: v, el: document.createElement("div") };
    t.el.className = "gave-flis" + (cls ? " " + cls : "");
    t.el.style.width = t.el.style.height = "calc((100% - 5 * var(--gap)) / 4)";
    place(t);
    paint(t);
    board.appendChild(t.el);
    tiles[t.id] = t;
    grid[r][c] = t;
    return t;
  }

  function addRandom() {
    var empty = [];
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) if (!grid[r][c]) empty.push([r, c]);
    if (!empty.length) return;
    var p = empty[Math.floor(Math.random() * empty.length)];
    createTile(p[0], p[1], Math.random() < 0.9 ? 2 : 4, "ny");
  }

  function clearBoard() {
    Object.keys(tiles || {}).forEach(function (id) {
      tiles[id].el.remove();
    });
    tiles = {};
    grid = [];
    for (var r = 0; r < N; r++) grid.push([null, null, null, null]);
  }

  function setScore(s) {
    score = s;
    elScore.textContent = score;
    if (score > best && !usedUndo) {
      best = score;
      M.storageSet("best:" + GAME, best);
      elBest.textContent = best;
    }
  }

  function newGame() {
    flush();
    nextId = 1;
    clearBoard();
    over = false;
    reachedGoal = false;
    usedUndo = false;
    history = null;
    btnUndo.disabled = true;
    setScore(0);
    addRandom();
    addRandom();
  }

  function snapshot() {
    var out = [];
    Object.keys(tiles).forEach(function (id) {
      var t = tiles[id];
      out.push({ r: t.r, c: t.c, v: t.v });
    });
    return { tiles: out, score: score, reachedGoal: reachedGoal };
  }

  function undo() {
    if (!history || over) return;
    flush();
    clearBoard();
    history.tiles.forEach(function (t) {
      createTile(t.r, t.c, t.v);
    });
    usedUndo = true;
    reachedGoal = history.reachedGoal;
    setScore(history.score);
    history = null;
    btnUndo.disabled = true;
  }

  // Fullfør forrige animasjon med en gang, så raske trykk aldri går tapt.
  function flush() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.run();
    pending = null;
  }

  // dr/dc: retningen gavene skyves i.
  function move(dr, dc) {
    if (over) return;
    flush();
    var before = snapshot();
    var moved = false;
    var gained = 0;
    var removed = [];
    var merged = [];

    for (var i = 0; i < N; i++) {
      // Rutene i én rad/kolonne, fra den siden gavene skyves mot.
      var cells = [];
      for (var k = 0; k < N; k++) {
        var j = (dr || dc) > 0 ? N - 1 - k : k;
        cells.push(dr ? { r: j, c: i } : { r: i, c: j });
      }
      var line = cells.map(function (p) { return grid[p.r][p.c]; }).filter(Boolean);
      var out = [];
      line.forEach(function (t) {
        var last = out[out.length - 1];
        if (last && last.v === t.v && merged.indexOf(last) < 0) {
          last.v *= 2;
          gained += last.v;
          merged.push(last);
          t.into = last;
          removed.push(t);
        } else {
          out.push(t);
        }
      });
      cells.forEach(function (p) { grid[p.r][p.c] = null; });
      out.forEach(function (t, idx) {
        var p = cells[idx];
        if (t.r !== p.r || t.c !== p.c) moved = true;
        t.r = p.r;
        t.c = p.c;
        grid[p.r][p.c] = t;
      });
    }
    if (removed.length) moved = true;
    if (!moved) return;

    history = before;
    btnUndo.disabled = false;

    Object.keys(tiles).forEach(function (id) {
      var t = tiles[id];
      if (t.into) {
        t.r = t.into.r;
        t.c = t.into.c;
      }
      t.el.classList.remove("ny", "slatt");
      place(t);
    });

    setScore(score + gained);
    addRandom();

    pending = {
      run: function () {
        removed.forEach(function (t) {
          t.el.remove();
          delete tiles[t.id];
        });
        merged.forEach(function (t) {
          paint(t);
          void t.el.offsetWidth; // start animasjonen på nytt
          t.el.classList.add("slatt");
        });
      },
    };
    pending.timer = setTimeout(function () {
      pending.run();
      pending = null;
    }, 100);

    var top = merged.reduce(function (m, t) { return Math.max(m, t.v); }, 0);
    if (!reachedGoal && top >= GOAL) {
      reachedGoal = true;
      setTimeout(function () {
        alertGoal();
      }, 150);
    }
    if (!canMove()) {
      over = true;
      btnUndo.disabled = true;
      setTimeout(finish, 400);
    }
  }

  function canMove() {
    for (var r = 0; r < N; r++)
      for (var c = 0; c < N; c++) {
        var t = grid[r][c];
        if (!t) return true;
        if (c < N - 1 && grid[r][c + 1] && grid[r][c + 1].v === t.v) return true;
        if (r < N - 1 && grid[r + 1][c] && grid[r + 1][c].v === t.v) return true;
      }
    return false;
  }

  function alertGoal() {
    var note = document.createElement("div");
    note.className = "stat";
    note.textContent = "Du nådde " + GOAL + "! Fortsett så langt du klarer.";
    board.parentNode.insertBefore(note, board);
    setTimeout(function () { note.remove(); }, 4000);
  }

  function finish() {
    var biggest = Object.keys(tiles).reduce(function (m, id) { return Math.max(m, tiles[id].v); }, 0);
    M.showResult({
      game: GAME,
      score: score,
      noSave: usedUndo,
      title: "Ingen flere trekk",
      text: usedUndo
        ? "Største gave: " + biggest + ". Du brukte angre, så denne runden teller ikke på topplista."
        : "Største gave: " + biggest + ".",
      listEl: listEl,
      onAgain: newGame,
    });
  }

  // ---------- Styring ----------
  var KEYS = {
    ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
    w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1],
  };
  document.addEventListener("keydown", function (e) {
    if (document.querySelector("dialog[open]")) return;
    var d = KEYS[e.key] || KEYS[e.key.toLowerCase && e.key.toLowerCase()];
    if (!d) return;
    e.preventDefault();
    move(d[0], d[1]);
  });

  var start = null;
  board.addEventListener("pointerdown", function (e) {
    start = { x: e.clientX, y: e.clientY };
  });
  board.addEventListener("pointerup", function (e) {
    if (!start) return;
    var dx = e.clientX - start.x;
    var dy = e.clientY - start.y;
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) move(0, dx > 0 ? 1 : -1);
    else move(dy > 0 ? 1 : -1, 0);
  });
  board.addEventListener("pointercancel", function () { start = null; });

  document.getElementById("nytt").addEventListener("click", function (e) {
    newGame();
    e.currentTarget.blur();
  });
  btnUndo.addEventListener("click", function () {
    undo();
    btnUndo.blur();
  });

  newGame();
  M.renderList(listEl, GAME);
})();
