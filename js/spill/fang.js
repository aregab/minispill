/* Pepperkakeregn – fang godbitene som ramler ned fra taket, unngå kullbitene. */
(function () {
  "use strict";
  var M = window.Minispill;
  var T = M.theme.games.fang;
  var GAME = "fang";
  var W = 400;
  var H = 560;
  var ROOF = 90; // høyden på taket øverst
  var GROUND = H - 24;
  var LIVES = 3;

  var canvas = document.getElementById("brett");
  var ctx = canvas.getContext("2d");
  var dpr = window.devicePixelRatio || 1;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);

  var elScore = document.getElementById("poeng");
  var elLives = document.getElementById("liv");
  var elBest = document.getElementById("beste");
  var btnStart = document.getElementById("start");
  var listEl = document.getElementById("hs-list");

  var best = M.storageGet("best:" + GAME, 0);
  elBest.textContent = best;

  var basket, items, score, lives, state, last, spawnIn, elapsed, keys = {}, raf, popups;

  function reset() {
    basket = { x: W / 2, w: 74 };
    items = [];
    popups = [];
    score = 0;
    lives = LIVES;
    elapsed = 0;
    spawnIn = 0.6;
    state = "ready";
    updateHud();
    draw();
    message("Trykk Start");
  }

  function updateHud() {
    elScore.textContent = score;
    elLives.textContent = "❤️".repeat(lives) + "🤍".repeat(LIVES - lives);
  }

  function start() {
    if (state === "over") reset();
    if (state === "running") return;
    state = "running";
    btnStart.textContent = "Pause";
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function pause() {
    if (state !== "running") return;
    state = "paused";
    cancelAnimationFrame(raf);
    btnStart.textContent = "Fortsett";
    message("Pause");
  }

  // Vanskeligheten øker jevnt med tiden.
  function level() {
    return Math.min(1, elapsed / 120);
  }

  function spawn() {
    var bad = Math.random() < 0.12 + level() * 0.13;
    items.push({
      x: 30 + Math.random() * (W - 60),
      y: ROOF - 10,
      vy: 0,
      // Først sklir godbiten litt langs takkanten, så faller den.
      slide: 0.25 + Math.random() * 0.35,
      bad: bad,
      icon: bad ? T.bad : T.good[Math.floor(Math.random() * T.good.length)],
      rot: (Math.random() - 0.5) * 0.4,
    });
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    if (state === "running") raf = requestAnimationFrame(frame);
  }

  function update(dt) {
    elapsed += dt;
    var lv = level();

    // Kurven følger piltastene
    var dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (dir) moveTo(basket.x + dir * (320 + 160 * lv) * dt);

    spawnIn -= dt;
    if (spawnIn <= 0) {
      spawn();
      spawnIn = 1.15 - lv * 0.7 + Math.random() * 0.35;
    }

    var gravity = 260 + lv * 260;
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i];
      if (it.slide > 0) {
        it.slide -= dt;
        it.y += 18 * dt;
        continue;
      }
      var prevY = it.y;
      it.vy = Math.min(it.vy + gravity * dt, 260 + lv * 260);
      it.y += it.vy * dt;
      it.rot += dt * (it.bad ? 1 : 2);

      // Fanget?
      var top = GROUND - 44;
      if (it.y >= top && prevY <= top + 22 && Math.abs(it.x - basket.x) < basket.w / 2 + 6) {
        items.splice(i, 1);
        if (it.bad) {
          loseLife("Au!", it.x);
        } else {
          score += 10;
          popups.push({ x: it.x, y: top, text: "+10", t: 0.7 });
        }
        updateHud();
        continue;
      }
      // Truffet bakken
      if (it.y > GROUND) {
        items.splice(i, 1);
        if (!it.bad) loseLife("Mistet!", it.x);
        updateHud();
      }
    }
    popups.forEach(function (p) {
      p.t -= dt;
      p.y -= 30 * dt;
    });
    popups = popups.filter(function (p) { return p.t > 0; });
    if (lives <= 0) gameOver();
  }

  function loseLife(text, x) {
    lives--;
    popups.push({ x: x, y: GROUND - 60, text: text, t: 0.9, bad: true });
    if (navigator.vibrate) navigator.vibrate(40);
  }

  function gameOver() {
    state = "over";
    cancelAnimationFrame(raf);
    btnStart.textContent = "Spill igjen";
    draw();
    if (score > best) {
      best = score;
      M.storageSet("best:" + GAME, best);
      elBest.textContent = best;
    }
    M.showResult({
      game: GAME,
      score: score,
      title: "Tomt for liv!",
      text: "Du fanget " + score / 10 + " godbiter.",
      listEl: listEl,
      onAgain: function () {
        reset();
        start();
      },
    });
  }

  // ---------- Tegning ----------
  function emoji(ch, x, y, size, rot) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.font = size + "px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ch, 0, size * 0.06);
    ctx.restore();
  }

  function draw() {
    // Himmel
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0d1b2a");
    g.addColorStop(1, "#2b4c6e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Tak med takstein og snø
    ctx.fillStyle = T.roof;
    ctx.fillRect(0, 0, W, ROOF);
    ctx.fillStyle = "rgba(0,0,0,.18)";
    for (var y = 12; y < ROOF; y += 18)
      for (var x = (y / 18) % 2 ? 0 : 20; x < W; x += 40) ctx.fillRect(x, y, 36, 3);
    ctx.fillStyle = "#f4f8fb";
    ctx.beginPath();
    ctx.moveTo(0, ROOF - 6);
    for (x = 0; x <= W; x += 20) ctx.quadraticCurveTo(x + 10, ROOF + 10, x + 20, ROOF - 6);
    ctx.lineTo(W, ROOF - 14);
    ctx.lineTo(0, ROOF - 14);
    ctx.fill();

    // Snø på bakken
    ctx.fillStyle = "#e9f1f7";
    ctx.fillRect(0, GROUND, W, H - GROUND);

    items.forEach(function (it) {
      emoji(it.icon, it.x, it.y, 34, it.rot);
    });

    emoji(T.catcher, basket.x, GROUND - 26, 62);

    popups.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.t * 2));
      ctx.fillStyle = p.bad ? "#ff6b6b" : "#f2c14e";
      ctx.font = "bold 20px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
      ctx.globalAlpha = 1;
    });
  }

  function message(text) {
    ctx.fillStyle = "rgba(13,27,42,.65)";
    ctx.fillRect(0, H / 2 - 30, W, 60);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, W / 2, H / 2);
  }

  // ---------- Styring ----------
  function moveTo(x) {
    basket.x = Math.max(basket.w / 2, Math.min(W - basket.w / 2, x));
  }

  function pointerX(e) {
    var r = canvas.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * W;
  }

  canvas.addEventListener("pointerdown", function (e) {
    if (state === "ready" || state === "paused") start();
    if (state === "running") moveTo(pointerX(e));
  });
  canvas.addEventListener("pointermove", function (e) {
    if (state !== "running") return;
    if (e.pointerType === "mouse" || e.buttons || e.pressure) moveTo(pointerX(e));
  });

  document.addEventListener("keydown", function (e) {
    if (document.querySelector("dialog[open]")) return;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = true;
    else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = true;
    else if (e.key === " ") {
      state === "running" ? pause() : start();
    } else return;
    e.preventDefault();
    if (state === "ready" && (keys.left || keys.right)) start();
  });
  document.addEventListener("keyup", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
  });

  btnStart.addEventListener("click", function () {
    state === "running" ? pause() : start();
    btnStart.blur();
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) pause();
  });

  reset();
  M.renderList(listEl, GAME);
})();
