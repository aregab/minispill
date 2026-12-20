/* Nissesveiperen – finn alle trygge ruter uten å treffe en kullbit. */
(function () {
  "use strict";
  var M = window.Minispill;
  var T = M.theme.games.sveiper;

  // Høyst 10 kolonner, så rutene blir store nok å treffe med fingeren på mobil.
  var LEVELS = {
    lett: { label: "Lett", rows: 9, cols: 9, mines: 10 },
    middels: { label: "Middels", rows: 14, cols: 10, mines: 22 },
    vanskelig: { label: "Vanskelig", rows: 20, cols: 10, mines: 36 },
  };

  var boardEl = document.getElementById("brett");
  var elLeft = document.getElementById("igjen");
  var elTime = document.getElementById("tid");
  var btnOpen = document.getElementById("modus-apne");
  var btnFlag = document.getElementById("modus-flagg");
  document.getElementById("flagg-ikon").textContent = T.flag;
  var elHsLevel = document.getElementById("hs-nivaa");
  var listEl = document.getElementById("hs-list");

  var levelKey = LEVELS[M.storageGet("sveiper-nivaa", "lett")] ? M.storageGet("sveiper-nivaa", "lett") : "lett";
  var L, cells, started, over, opened, flags, startTime, tick, flagMode = false;

  function gameKey() {
    return "sveiper-" + levelKey;
  }

  function newGame() {
    L = LEVELS[levelKey];
    clearInterval(tick);
    started = false;
    over = false;
    opened = 0;
    flags = 0;
    elTime.textContent = "0,0";
    cells = [];
    boardEl.innerHTML = "";
    boardEl.style.gridTemplateColumns = "repeat(" + L.cols + ", 1fr)";
    boardEl.style.maxWidth = L.cols * 48 + "px";
    for (var r = 0; r < L.rows; r++) {
      for (var c = 0; c < L.cols; c++) {
        var b = document.createElement("button");
        b.className = "sveip-rute";
        b.type = "button";
        b.setAttribute("aria-label", "Rad " + (r + 1) + ", kolonne " + (c + 1));
        var cell = { r: r, c: c, mine: false, n: 0, open: false, flag: false, el: b };
        b._cell = cell;
        cells.push(cell);
        boardEl.appendChild(b);
      }
    }
    updateLeft();
    document.querySelectorAll("[data-nivaa]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-nivaa") === levelKey ? "true" : "false");
    });
    elHsLevel.textContent = L.label;
  }

  function at(r, c) {
    return r >= 0 && c >= 0 && r < L.rows && c < L.cols ? cells[r * L.cols + c] : null;
  }

  function neighbours(cell) {
    var out = [];
    for (var dr = -1; dr <= 1; dr++)
      for (var dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        var n = at(cell.r + dr, cell.c + dc);
        if (n) out.push(n);
      }
    return out;
  }

  // Kullbitene legges ut etter første klikk, aldri på eller rundt ruten man trykket på.
  function layMines(first) {
    var safe = neighbours(first).concat([first]);
    var pool = cells.filter(function (c) { return safe.indexOf(c) < 0; });
    for (var i = 0; i < L.mines; i++) {
      var k = i + Math.floor(Math.random() * (pool.length - i));
      var tmp = pool[i];
      pool[i] = pool[k];
      pool[k] = tmp;
      pool[i].mine = true;
    }
    cells.forEach(function (c) {
      c.n = neighbours(c).filter(function (n) { return n.mine; }).length;
    });
    started = true;
    startTime = performance.now();
    tick = setInterval(function () {
      elTime.textContent = ((performance.now() - startTime) / 1000).toFixed(1).replace(".", ",");
    }, 100);
  }

  function updateLeft() {
    elLeft.textContent = L.mines - flags;
  }

  function reveal(cell) {
    if (cell.open || cell.flag) return;
    if (!started) layMines(cell);
    if (cell.mine) return lose(cell);
    var stack = [cell];
    while (stack.length) {
      var c = stack.pop();
      if (c.open || c.flag) continue;
      c.open = true;
      opened++;
      c.el.classList.add("apen");
      if (c.n) {
        c.el.textContent = c.n;
        c.el.setAttribute("data-n", c.n);
      } else {
        neighbours(c).forEach(function (n) {
          if (!n.open && !n.mine) stack.push(n);
        });
      }
    }
    if (opened === L.rows * L.cols - L.mines) win();
  }

  // Klikk på et åpent tall: åpne naboene hvis riktig antall er flagget.
  function chord(cell) {
    var ns = neighbours(cell);
    var flagged = ns.filter(function (n) { return n.flag; }).length;
    if (flagged !== cell.n) return;
    ns.forEach(function (n) {
      if (!over) reveal(n);
    });
  }

  function toggleFlag(cell) {
    if (cell.open || over) return;
    cell.flag = !cell.flag;
    flags += cell.flag ? 1 : -1;
    cell.el.textContent = cell.flag ? T.flag : "";
    updateLeft();
  }

  function stop() {
    over = true;
    clearInterval(tick);
  }

  function lose(hit) {
    stop();
    cells.forEach(function (c) {
      if (c.mine && !c.flag) {
        c.el.textContent = c === hit ? T.boom : T.mine;
        c.el.classList.add("apen");
      }
    });
    hit.el.classList.add("smell");
    elLeft.textContent = "Au!";
  }

  function win() {
    var ms = Math.round(performance.now() - startTime);
    stop();
    elTime.textContent = (ms / 1000).toFixed(1).replace(".", ",");
    cells.forEach(function (c) {
      if (c.mine && !c.flag) c.el.textContent = T.flag;
    });
    elLeft.textContent = 0;
    M.showResult({
      game: gameKey(),
      score: ms,
      title: "Alt ryddet!",
      text: "Du fant alle trygge ruter på " + L.label.toLowerCase() + ".",
      listEl: listEl,
      onAgain: newGame,
    });
  }

  // ---------- Styring ----------
  var press = null; // for å holde fingeren inne på mobil

  boardEl.addEventListener("click", function (e) {
    var cell = e.target._cell;
    if (!cell || over) return;
    if (press && press.flagged) {
      press = null;
      return;
    }
    if (cell.open) chord(cell);
    else if (flagMode) toggleFlag(cell);
    else reveal(cell);
  });

  boardEl.addEventListener("contextmenu", function (e) {
    var cell = e.target._cell;
    if (!cell) return;
    e.preventDefault();
    if (press && press.pointerType === "touch") return; // håndteres av langt trykk
    toggleFlag(cell);
  });

  boardEl.addEventListener("pointerdown", function (e) {
    press = null;
    var cell = e.target._cell;
    if (!cell || e.pointerType === "mouse") return;
    press = { pointerType: e.pointerType, flagged: false };
    var p = press;
    p.timer = setTimeout(function () {
      if (!cell.open && !over) {
        toggleFlag(cell);
        p.flagged = true;
        if (navigator.vibrate) navigator.vibrate(30);
      }
    }, 250);
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) {
    boardEl.addEventListener(ev, function () {
      if (press) clearTimeout(press.timer);
      if (press && !press.flagged) press = null;
    });
  });

  function setMode(flag) {
    flagMode = flag;
    btnFlag.setAttribute("aria-pressed", String(flag));
    btnOpen.setAttribute("aria-pressed", String(!flag));
    boardEl.classList.toggle("merkemodus", flag);
  }
  btnOpen.addEventListener("click", function () { setMode(false); });
  btnFlag.addEventListener("click", function () { setMode(true); });

  document.getElementById("nytt").addEventListener("click", newGame);

  document.querySelectorAll("[data-nivaa]").forEach(function (b) {
    b.addEventListener("click", function () {
      levelKey = b.getAttribute("data-nivaa");
      M.storageSet("sveiper-nivaa", levelKey);
      newGame();
      M.renderList(listEl, gameKey());
    });
  });

  newGame();
  M.renderList(listEl, gameKey());
})();
