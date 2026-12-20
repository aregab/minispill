/* Pepperkakeregn – godbiter faller ned på et snødekt tak, triller av kanten, og du fanger dem. */
(function () {
  "use strict";
  var M = window.Minispill;
  var T = M.theme.games.fang;
  var GAME = "fang";
  var W = 400;
  var H = 560;
  // Saltaket: mønet (toppen) i midten og takskjegget (kantene) på hver side.
  var RIDGE_X = W / 2;
  var RIDGE_Y = 140;
  var EAVE_L = 95;
  var EAVE_R = W - 95;
  var EAVE_Y = 215;
  var SLOPE = (EAVE_Y - RIDGE_Y) / (RIDGE_X - EAVE_L);
  var COS = 1 / Math.sqrt(1 + SLOPE * SLOPE);
  var SIN = SLOPE * COS;
  var R = 16; // radius på en godbit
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

  function roofY(x) {
    return RIDGE_Y + Math.abs(x - RIDGE_X) * SLOPE;
  }

  function spawn() {
    var bad = Math.random() < 0.12 + level() * 0.13;
    items.push({
      x: EAVE_L + 14 + Math.random() * (EAVE_R - EAVE_L - 28),
      y: -20,
      vx: 0,
      vy: 60,
      mode: "fall", // fall -> tak -> luft
      grip: 0.35 + Math.random() * 0.4, // hvor mye snøen bremser (0 = glatt, 1 = står stille)
      bad: bad,
      icon: bad ? T.bad : T.good[Math.floor(Math.random() * T.good.length)],
      rot: 0,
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
    if (dir) moveTo(basket.x + dir * (330 + 150 * lv) * dt);

    spawnIn -= dt;
    if (spawnIn <= 0) {
      spawn();
      spawnIn = 1.5 - lv * 0.85 + Math.random() * 0.5;
    }

    var g = 520 + lv * 180;
    var top = GROUND - 44;
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i];

      if (it.mode === "fall") {
        // Faller fra himmelen ned på taket
        it.vy += g * dt;
        it.y += it.vy * dt;
        if (it.y + R >= roofY(it.x)) {
          it.mode = "tak";
          it.y = roofY(it.x) - R;
          // Lander den nesten på mønet, vipper den til en tilfeldig side.
          it.side = Math.abs(it.x - RIDGE_X) < 4 ? (Math.random() < 0.5 ? -1 : 1) : it.x < RIDGE_X ? -1 : 1;
          it.speed = 10 + Math.random() * 30;
          it.wobble = 0.15 + Math.random() * 0.35; // ligger litt i ro i snøen først
        }
        continue;
      }

      if (it.mode === "tak") {
        // Triller nedover taket. Snøen bremser, men vanskeligere nivå gir glattere tak.
        if (it.wobble > 0) {
          it.wobble -= dt;
          it.rot = Math.sin(it.wobble * 30) * 0.15;
          continue;
        }
        var acc = g * SIN * (1 - it.grip * (1 - lv * 0.5));
        it.speed = Math.min(it.speed + acc * dt, 150 + lv * 110);
        it.x += it.side * it.speed * COS * dt;
        it.y = roofY(it.x) - R;
        it.rot += (it.side * it.speed * dt) / R;
        if (it.x <= EAVE_L || it.x >= EAVE_R) {
          // Over takskjegget: nå faller den fritt
          it.mode = "luft";
          it.vx = it.side * it.speed * COS;
          it.vy = it.speed * SIN;
        }
        continue;
      }

      // I lufta etter at den har trillet av taket
      var prevY = it.y;
      it.vy += g * dt;
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      it.rot += it.vx * dt * 0.04;
      if (it.x < R) {
        it.x = R;
        it.vx = Math.abs(it.vx) * 0.5;
      } else if (it.x > W - R) {
        it.x = W - R;
        it.vx = -Math.abs(it.vx) * 0.5;
      }

      // Fanget?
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
    ctx.fillStyle = "#fdf3c4";
    ctx.beginPath();
    ctx.arc(66, 62, 24, 0, Math.PI * 2);
    ctx.fill();

    // Husvegg med vinduer
    var wallL = EAVE_L + 22;
    var wallR = EAVE_R - 22;
    ctx.fillStyle = "#6b2a2a";
    ctx.fillRect(wallL, EAVE_Y - 6, wallR - wallL, GROUND - EAVE_Y + 6);
    ctx.fillStyle = "rgba(0,0,0,.18)";
    for (var y = EAVE_Y + 10; y < GROUND; y += 16) ctx.fillRect(wallL, y, wallR - wallL, 2);
    ctx.fillStyle = "#f2c14e";
    ctx.fillRect(wallL + 18, EAVE_Y + 50, 30, 34);
    ctx.fillRect(wallR - 48, EAVE_Y + 50, 30, 34);
    ctx.fillStyle = "#3a1717";
    ctx.fillRect(RIDGE_X - 18, GROUND - 70, 36, 70);
    ctx.fillStyle = "#6b2a2a";
    ctx.fillRect(wallL + 31, EAVE_Y + 50, 4, 34);
    ctx.fillRect(wallR - 35, EAVE_Y + 50, 4, 34);

    // Taket
    ctx.fillStyle = T.roof;
    ctx.beginPath();
    ctx.moveTo(EAVE_L - 4, EAVE_Y + 14);
    ctx.lineTo(RIDGE_X, RIDGE_Y + 14);
    ctx.lineTo(EAVE_R + 4, EAVE_Y + 14);
    ctx.lineTo(EAVE_R, EAVE_Y);
    ctx.lineTo(RIDGE_X, RIDGE_Y);
    ctx.lineTo(EAVE_L, EAVE_Y);
    ctx.closePath();
    ctx.fill();
    // Tykt snølag på taket, med små klumper
    ctx.strokeStyle = "#f4f8fb";
    ctx.lineWidth = 9;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(EAVE_L - 2, EAVE_Y - 2);
    ctx.lineTo(RIDGE_X, RIDGE_Y - 3);
    ctx.lineTo(EAVE_R + 2, EAVE_Y - 2);
    ctx.stroke();
    ctx.fillStyle = "#f4f8fb";
    [EAVE_L - 2, EAVE_R + 2].forEach(function (ex) {
      // Snø som henger over kanten
      ctx.beginPath();
      ctx.arc(ex, EAVE_Y + 2, 6, 0, Math.PI * 2);
      ctx.fill();
    });
    // Pipe
    ctx.fillStyle = "#5a3a2e";
    ctx.fillRect(RIDGE_X + 34, RIDGE_Y - 22, 22, 44);
    ctx.fillStyle = "#f4f8fb";
    ctx.fillRect(RIDGE_X + 31, RIDGE_Y - 26, 28, 6);

    // Snø på bakken
    ctx.fillStyle = "#e9f1f7";
    ctx.fillRect(0, GROUND, W, H - GROUND);

    items.forEach(function (it) {
      emoji(it.icon, it.x, it.y, R * 2.1, it.rot);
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
