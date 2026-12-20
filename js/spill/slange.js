/* Sledeslangen – et slangespill med reinsdyr og gaver. */
(function () {
  "use strict";
  var M = window.Minispill;
  var T = M.theme.games.slange;
  var GAME = "slange";
  var N = 20; // ruter per side
  var SIZE = 520;

  var canvas = document.getElementById("brett");
  var ctx = canvas.getContext("2d");
  var dpr = window.devicePixelRatio || 1;
  canvas.width = SIZE * dpr;
  canvas.height = SIZE * dpr;
  ctx.scale(dpr, dpr);
  var C = SIZE / N;

  var elScore = document.getElementById("poeng");
  var elBest = document.getElementById("beste");
  var btnStart = document.getElementById("start");
  var listEl = document.getElementById("hs-list");

  var DIRS = { opp: [0, -1], ned: [0, 1], venstre: [-1, 0], hoyre: [1, 0] };
  var snake, dir, queue, food, foodIcon, score, speed, timer, state; // state: ready | running | paused | over
  var best = M.storageGet("best:" + GAME, 0);
  elBest.textContent = best;

  function reset() {
    snake = [
      { x: 6, y: 10 },
      { x: 5, y: 10 },
      { x: 4, y: 10 },
    ];
    dir = DIRS.hoyre;
    queue = [];
    score = 0;
    speed = 140;
    elScore.textContent = 0;
    placeFood();
    state = "ready";
    draw();
    message("Trykk Start eller en piltast");
  }

  function placeFood() {
    var free = [];
    for (var y = 0; y < N; y++)
      for (var x = 0; x < N; x++)
        if (!snake.some(function (s) { return s.x === x && s.y === y; })) free.push({ x: x, y: y });
    food = free[Math.floor(Math.random() * free.length)];
    foodIcon = T.food[Math.floor(Math.random() * T.food.length)];
  }

  function start() {
    if (state === "over") reset();
    if (state === "running") return;
    state = "running";
    btnStart.textContent = "Pause";
    loop();
  }

  function pause() {
    if (state !== "running") return;
    state = "paused";
    clearTimeout(timer);
    btnStart.textContent = "Fortsett";
    draw();
    message("Pause");
  }

  function loop() {
    step();
    if (state === "running") timer = setTimeout(loop, speed);
  }

  function step() {
    if (queue.length) dir = queue.shift();
    var head = { x: snake[0].x + dir[0], y: snake[0].y + dir[1] };
    var eating = head.x === food.x && head.y === food.y;
    // Halen flytter seg samtidig, så det er lov å gå inn der halen var (hvis vi ikke spiser).
    var body = eating ? snake : snake.slice(0, -1);
    var hit =
      head.x < 0 || head.y < 0 || head.x >= N || head.y >= N ||
      body.some(function (s) { return s.x === head.x && s.y === head.y; });
    if (hit) return gameOver();

    snake.unshift(head);
    if (eating) {
      score += 10;
      elScore.textContent = score;
      speed = Math.max(65, speed - 3);
      if (snake.length === N * N) return gameOver(true);
      placeFood();
    } else {
      snake.pop();
    }
    draw();
  }

  function gameOver(won) {
    state = "over";
    clearTimeout(timer);
    btnStart.textContent = "Spill igjen";
    draw(true);
    if (score > best) {
      best = score;
      M.storageSet("best:" + GAME, best);
      elBest.textContent = best;
    }
    M.showResult({
      game: GAME,
      score: score,
      title: won ? "Fullt brett!" : "Krasj i snøfonna!",
      text: "Du samlet " + score / 10 + " gaver.",
      listEl: listEl,
      onAgain: function () {
        reset();
        start();
      },
    });
  }

  // ---------- Tegning ----------
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function emoji(ch, cx, cy, size) {
    ctx.font = size + "px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ch, cx, cy + size * 0.06);
  }

  function draw(crashed) {
    // Rutete snømark
    for (var y = 0; y < N; y++)
      for (var x = 0; x < N; x++) {
        ctx.fillStyle = (x + y) % 2 ? "#e3edf5" : "#f1f6fa";
        ctx.fillRect(x * C, y * C, C, C);
      }

    emoji(foodIcon, food.x * C + C / 2, food.y * C + C / 2, C * 0.85);

    // Gavetoget (kroppen), tegnet bakfra så hodet havner øverst
    for (var i = snake.length - 1; i > 0; i--) {
      var s = snake[i];
      ctx.fillStyle = T.body[i % T.body.length];
      roundRect(s.x * C + 2, s.y * C + 2, C - 4, C - 4, 6);
      ctx.fill();
      // gavebånd
      ctx.fillStyle = "rgba(255,215,90,.9)";
      ctx.fillRect(s.x * C + C / 2 - 2, s.y * C + 2, 4, C - 4);
      ctx.fillRect(s.x * C + 2, s.y * C + C / 2 - 2, C - 4, 4);
    }

    var h = snake[0];
    if (crashed) {
      ctx.fillStyle = "rgba(200,16,46,.35)";
      ctx.fillRect(h.x * C, h.y * C, C, C);
    }
    ctx.save();
    // Speilvend hodet når det går mot høyre, så reinsdyret ser fremover
    if (dir === DIRS.hoyre) {
      ctx.translate((h.x * C + C / 2) * 2, 0);
      ctx.scale(-1, 1);
    }
    emoji(T.head, h.x * C + C / 2, h.y * C + C / 2, C * 1.05);
    ctx.restore();
  }

  function message(text) {
    ctx.fillStyle = "rgba(13,27,42,.6)";
    ctx.fillRect(0, SIZE / 2 - 30, SIZE, 60);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, SIZE / 2, SIZE / 2);
  }

  // ---------- Styring ----------
  function turn(name) {
    var d = DIRS[name];
    var last = queue.length ? queue[queue.length - 1] : dir;
    if (d === last || (d[0] === -last[0] && d[1] === -last[1])) return;
    if (queue.length < 2) queue.push(d);
    if (state === "ready" || state === "paused") start();
  }

  var KEYS = {
    ArrowUp: "opp", ArrowDown: "ned", ArrowLeft: "venstre", ArrowRight: "hoyre",
    w: "opp", s: "ned", a: "venstre", d: "hoyre", W: "opp", S: "ned", A: "venstre", D: "hoyre",
  };
  document.addEventListener("keydown", function (e) {
    if (document.querySelector("dialog[open]")) return;
    if (KEYS[e.key]) {
      e.preventDefault();
      if (state !== "over") turn(KEYS[e.key]);
    } else if (e.key === " ") {
      e.preventDefault();
      state === "running" ? pause() : start();
    }
  });

  btnStart.addEventListener("click", function () {
    state === "running" ? pause() : start();
    btnStart.blur();
  });

  document.querySelectorAll(".styrekryss [data-dir]").forEach(function (b) {
    b.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (state !== "over") turn(b.getAttribute("data-dir"));
    });
  });

  var touch = null;
  canvas.addEventListener("touchstart", function (e) {
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  canvas.addEventListener("touchmove", function (e) {
    if (!touch) return;
    e.preventDefault();
    var dx = e.touches[0].clientX - touch.x;
    var dy = e.touches[0].clientY - touch.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (state !== "over") turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "hoyre" : "venstre") : dy > 0 ? "ned" : "opp");
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: false });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) pause();
  });

  reset();
  M.renderList(listEl, GAME);
})();
