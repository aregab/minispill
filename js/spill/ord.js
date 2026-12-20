/* Juleordet – gjett et ord på fem bokstaver. Grønn = riktig plass, gul = med i ordet. */
(function () {
  "use strict";
  var M = window.Minispill;
  var T = M.theme.games.ord;
  var GAME = "ord";
  var LEN = 5;
  var TRIES = 6;
  var LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅ";
  var ROWS = ["QWERTYUIOPÅ", "ASDFGHJKLØÆ", "+ZXCVBNM-"]; // + = Enter, - = slett

  var boardEl = document.getElementById("brett");
  var keysEl = document.getElementById("tastatur");
  var msgEl = document.getElementById("melding");
  var btnNext = document.getElementById("neste");
  var elScore = document.getElementById("poeng");
  var elStreak = document.getElementById("rekke");
  var elBest = document.getElementById("beste");
  var listEl = document.getElementById("hs-list");

  var best = M.storageGet("best:" + GAME, 0);
  elBest.textContent = best;

  var answer, row, guess, done, score, streak, used, keyState, tiles, keyEls;

  // ---------- Tastatur på skjermen ----------
  keyEls = {};
  ROWS.forEach(function (r) {
    var rowEl = document.createElement("div");
    rowEl.className = "ord-rad";
    r.split("").forEach(function (ch) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "ord-tast";
      if (ch === "+") {
        b.textContent = "Enter";
        b.className += " bred";
        b.dataset.key = "Enter";
      } else if (ch === "-") {
        b.textContent = "⌫";
        b.className += " bred";
        b.dataset.key = "Backspace";
        b.setAttribute("aria-label", "Slett");
      } else {
        b.textContent = ch;
        b.dataset.key = ch;
        keyEls[ch] = b;
      }
      rowEl.appendChild(b);
    });
    keysEl.appendChild(rowEl);
  });
  keysEl.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (b) press(b.dataset.key);
  });
  document.addEventListener("keydown", function (e) {
    if (document.querySelector("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    if (k === "Enter" || k === "Backspace" || LETTERS.indexOf(k) >= 0) {
      e.preventDefault();
      press(k);
    }
  });

  // ---------- Spill ----------
  function newGame() {
    score = 0;
    streak = 0;
    used = [];
    elScore.textContent = 0;
    elStreak.textContent = 0;
    newWord();
  }

  function newWord() {
    var pool = T.words.filter(function (w) { return used.indexOf(w) < 0; });
    if (!pool.length) {
      used = [];
      pool = T.words.slice();
    }
    answer = pool[Math.floor(Math.random() * pool.length)];
    used.push(answer);
    row = 0;
    guess = "";
    done = false;
    keyState = {};
    Object.keys(keyEls).forEach(function (k) { keyEls[k].removeAttribute("data-state"); });
    boardEl.innerHTML = "";
    tiles = [];
    for (var r = 0; r < TRIES; r++) {
      var rowEl = document.createElement("div");
      rowEl.className = "ord-rad";
      var cells = [];
      for (var c = 0; c < LEN; c++) {
        var t = document.createElement("div");
        t.className = "ord-rute";
        rowEl.appendChild(t);
        cells.push(t);
      }
      boardEl.appendChild(rowEl);
      tiles.push(cells);
    }
    say("");
  }

  function say(text) {
    msgEl.textContent = text;
  }

  function press(k) {
    if (done) {
      if (k === "Enter" && nextReady) nextWord();
      return;
    }
    if (k === "Backspace") {
      guess = guess.slice(0, -1);
    } else if (k === "Enter") {
      return submit();
    } else if (guess.length < LEN && LETTERS.indexOf(k) >= 0) {
      guess += k;
    }
    say("");
    tiles[row].forEach(function (t, i) {
      t.textContent = guess[i] || "";
      t.classList.toggle("fylt", !!guess[i]);
    });
  }

  // Fargelegg en gjetning. Håndterer like bokstaver riktig: grønne først, så gule så langt det er bokstaver igjen.
  function grade(g, a) {
    var res = [];
    var left = {};
    for (var i = 0; i < LEN; i++) {
      if (g[i] === a[i]) res[i] = "gronn";
      else left[a[i]] = (left[a[i]] || 0) + 1;
    }
    for (i = 0; i < LEN; i++) {
      if (res[i]) continue;
      if (left[g[i]]) {
        res[i] = "gul";
        left[g[i]]--;
      } else res[i] = "gra";
    }
    return res;
  }

  var RANK = { gra: 1, gul: 2, gronn: 3 };
  var nextReady = false;

  function submit() {
    if (guess.length < LEN) {
      say("Ordet må ha fem bokstaver.");
      shake();
      return;
    }
    var res = grade(guess, answer);
    tiles[row].forEach(function (t, i) {
      t.dataset.state = res[i];
      t.style.animationDelay = i * 80 + "ms";
      var ch = guess[i];
      if (!keyState[ch] || RANK[res[i]] > RANK[keyState[ch]]) {
        keyState[ch] = res[i];
        keyEls[ch].dataset.state = res[i];
      }
    });
    var won = guess === answer;
    row++;
    guess = "";
    if (won) {
      var gained = (TRIES + 1 - row) * 10;
      score += gained;
      streak++;
      elScore.textContent = score;
      elStreak.textContent = streak;
      if (score > best) {
        best = score;
        M.storageSet("best:" + GAME, best);
        elBest.textContent = best;
      }
      done = true;
      nextReady = true;
      say(["Utrolig!", "Strålende!", "Flott!", "Bra!", "Godt jobbet!", "Puh, i siste liten!"][row - 1] +
        " +" + gained + " poeng.");
      btnNext.hidden = false;
    } else if (row === TRIES) {
      done = true;
      nextReady = false;
      say("Ordet var " + answer + ".");
      setTimeout(function () {
        M.showResult({
          game: GAME,
          score: score,
          title: "Ordet var " + answer,
          text: streak ? "Du klarte " + streak + (streak === 1 ? " ord" : " ord på rad") + "." : "Bedre lykke neste gang!",
          listEl: listEl,
          onAgain: newGame,
        });
      }, 700);
    }
  }

  function nextWord() {
    nextReady = false;
    btnNext.hidden = true;
    newWord();
  }

  function shake() {
    var r = tiles[row][0].parentNode;
    r.classList.remove("rist");
    void r.offsetWidth;
    r.classList.add("rist");
  }

  btnNext.addEventListener("click", nextWord);

  newGame();
  M.renderList(listEl, GAME);
})();
