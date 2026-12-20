/* Pipeslipp – fly over hustakene og slipp gavene ned i pipa. */
(function () {
  "use strict";
  var M = window.Minispill;
  var T = M.theme.games.pipe;
  var GAME = "pipe";
  var W = 600;
  var H = 380;
  var GROUND = 352;
  var SLEIGH_X = 150;
  var SLEIGH_Y = 46;
  var GRAVITY = 620;
  var LIVES = 3;
  var GIFT_HALF = 7; // hvor langt utenfor pipekanten gaven kan treffe og fortsatt telle
  var WALLS = ["#8c2f39", "#3d5a80", "#6b4f3a", "#2f6b4f", "#7a5c99", "#a0522d"];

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
  var btnDrop = document.getElementById("slipp");
  var listEl = document.getElementById("hs-list");

  var best = M.storageGet("best:" + GAME, 0);
  elBest.textContent = best;

  // Stjerner tegnes på samme sted hele tiden
  var stars = [];
  for (var i = 0; i < 60; i++) stars.push([Math.random() * W, Math.random() * 220, Math.random() * 1.6 + 0.4]);

  var houses, gifts, popups, score, lives, combo, hits, state, last, t, raf, speed;

  function reset() {
    houses = [];
    gifts = [];
    popups = [];
    score = 0;
    lives = LIVES;
    combo = 0;
    hits = 0;
    t = 0;
    speed = 140;
    var x = 260;
    while (x < W + 200) x = addHouse(x);
    state = "ready";
    updateHud();
    draw();
    message("Trykk Start");
  }

  function addHouse(x) {
    var w = 100 + Math.random() * 60;
    var wall = 60 + Math.random() * 70;
    var roof = 28 + Math.random() * 20;
    var cw = 30;
    var cx = x + w * (0.18 + Math.random() * 0.5);
    houses.push({
      x: x, w: w, wall: wall, roof: roof, cx: cx, cw: cw,
      color: WALLS[Math.floor(Math.random() * WALLS.length)],
      done: false,
    });
    return x + w + 50 + Math.random() * 110;
  }

  function wallTop(h) {
    return GROUND - h.wall;
  }

  // Høyden på taket i et punkt x (saltak).
  function roofY(h, x) {
    var mid = h.x + h.w / 2;
    var k = 1 - Math.abs(x - mid) / (h.w / 2);
    return wallTop(h) - h.roof * Math.max(0, k);
  }

  function chimneyTop(h) {
    return Math.min(roofY(h, h.cx), roofY(h, h.cx + h.cw)) - 26;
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

  function drop() {
    if (state === "ready" || state === "paused") return start();
    if (state !== "running") return;
    gifts.push({ x: SLEIGH_X, y: sleighY() + 14, vy: 40, rot: 0 });
  }

  function sleighY() {
    return SLEIGH_Y + Math.sin(t * 2.2) * 6;
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    if (state === "running") raf = requestAnimationFrame(frame);
  }

  function update(dt) {
    t += dt;
    speed = Math.min(330, 140 + hits * 4);
    var dx = speed * dt;
    houses.forEach(function (h) {
      h.x -= dx;
      h.cx -= dx;
    });
    houses = houses.filter(function (h) { return h.x + h.w > -20; });
    var lastH = houses[houses.length - 1];
    if (lastH.x + lastH.w < W + 60) addHouse(lastH.x + lastH.w + 50 + Math.random() * 110);

    for (var i = gifts.length - 1; i >= 0; i--) {
      var g = gifts[i];
      g.vy += GRAVITY * dt;
      g.y += g.vy * dt;
      g.rot += dt * 3;
      var result = null;
      for (var j = 0; j < houses.length && !result; j++) {
        var h = houses[j];
        // Snilt treff: det holder at en bit av gaven treffer pipa, også kanten.
        if (g.x >= h.cx - GIFT_HALF && g.x <= h.cx + h.cw + GIFT_HALF && g.y + GIFT_HALF >= chimneyTop(h) - 4) result = { hit: true, house: h };
        else if (g.x >= h.x && g.x <= h.x + h.w && g.y >= roofY(h, g.x)) result = { hit: false };
      }
      if (!result && g.y >= GROUND) result = { hit: false };
      if (!result) continue;
      gifts.splice(i, 1);
      if (result.hit) {
        combo++;
        hits++;
        var gained = 10 * Math.min(combo, 5);
        score += gained;
        result.house.done = true;
        popups.push({ x: g.x, y: chimneyTop(result.house) - 10, text: "+" + gained + (combo > 1 ? " ×" + Math.min(combo, 5) : ""), t: 0.9 });
      } else {
        combo = 0;
        lives--;
        popups.push({ x: g.x, y: g.y - 20, text: "Bom!", t: 0.9, bad: true });
        if (navigator.vibrate) navigator.vibrate(40);
      }
      updateHud();
    }
    popups.forEach(function (p) {
      p.t -= dt;
      p.y -= 30 * dt;
      p.x -= dx;
    });
    popups = popups.filter(function (p) { return p.t > 0; });
    if (lives <= 0) gameOver();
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
      title: "Tom for gaver!",
      text: "Du leverte " + hits + (hits === 1 ? " gave" : " gaver") + " ned pipa.",
      listEl: listEl,
      onAgain: function () {
        reset();
        start();
      },
    });
  }

  // ---------- Tegning ----------
  function emoji(ch, x, y, size, rot, flip) {
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    if (rot) ctx.rotate(rot);
    ctx.font = size + "px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ch, 0, size * 0.06);
    ctx.restore();
  }

  function drawHouse(h) {
    var top = wallTop(h);
    // Vegg
    ctx.fillStyle = h.color;
    ctx.fillRect(h.x + 6, top, h.w - 12, h.wall);
    // Vinduer
    ctx.fillStyle = h.done ? "#ffd86b" : "#f2c14e";
    var rows = Math.max(1, Math.floor((h.wall - 20) / 34));
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < 2; c++) {
        var wx = h.x + h.w * (c ? 0.62 : 0.2);
        var wy = top + 14 + r * 34;
        ctx.fillRect(wx, wy, 18, 18);
      }
    }
    // Dør
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillRect(h.x + h.w / 2 - 9, GROUND - 30, 18, 30);
    // Pipe
    var ct = chimneyTop(h);
    ctx.fillStyle = "#5a3a2e";
    ctx.fillRect(h.cx, ct, h.cw, wallTop(h) - ct);
    ctx.fillStyle = "#f4f8fb";
    ctx.fillRect(h.cx - 3, ct - 4, h.cw + 6, 6);
    // Røyk fra piper som har fått gave
    if (h.done) {
      ctx.fillStyle = "rgba(255,255,255,.25)";
      for (var k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(h.cx + h.cw / 2 + Math.sin(t * 2 + k) * 5, ct - 12 - k * 14, 6 + k * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Tak med snø
    ctx.fillStyle = "#2a2a35";
    ctx.beginPath();
    ctx.moveTo(h.x, top);
    ctx.lineTo(h.x + h.w / 2, top - h.roof);
    ctx.lineTo(h.x + h.w, top);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#f4f8fb";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(h.x + 2, top - 1);
    ctx.lineTo(h.x + h.w / 2, top - h.roof - 1);
    ctx.lineTo(h.x + h.w - 2, top - 1);
    ctx.stroke();
    // Pipa foran taket
    ctx.fillStyle = "#6e4535";
    ctx.fillRect(h.cx, ct, h.cw, roofY(h, h.cx + h.cw / 2) - ct + 2);
    ctx.fillStyle = "#f4f8fb";
    ctx.fillRect(h.cx - 3, ct - 4, h.cw + 6, 6);
  }

  function draw() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#08111f");
    g.addColorStop(1, "#1f3b5a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#fff";
    stars.forEach(function (s) {
      ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t * 2 + s[0]);
      ctx.fillRect(s[0], s[1], s[2], s[2]);
    });
    ctx.globalAlpha = 1;
    // Måne
    ctx.fillStyle = "#fdf3c4";
    ctx.beginPath();
    ctx.arc(510, 60, 30, 0, Math.PI * 2);
    ctx.fill();

    houses.forEach(drawHouse);

    ctx.fillStyle = "#e9f1f7";
    ctx.fillRect(0, GROUND, W, H - GROUND);

    gifts.forEach(function (gf) {
      emoji(T.gift, gf.x, gf.y, 26, Math.sin(gf.rot) * 0.4);
    });

    // Sleden med trekkdyr. Emojiene peker mot venstre, så de speilvendes.
    var sy = sleighY();
    emoji(T.puller, SLEIGH_X + 58, sy - 4, 38, 0, true);
    ctx.strokeStyle = "rgba(242,193,78,.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(SLEIGH_X + 16, sy);
    ctx.lineTo(SLEIGH_X + 46, sy);
    ctx.stroke();
    emoji(T.sleigh, SLEIGH_X, sy, 44, 0, true);
    // Sikte: en svak linje rett ned fra sleden
    ctx.strokeStyle = "rgba(255,255,255,.12)";
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.moveTo(SLEIGH_X, sy + 24);
    ctx.lineTo(SLEIGH_X, GROUND);
    ctx.stroke();
    ctx.setLineDash([]);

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
  canvas.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    drop();
  });
  btnDrop.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    drop();
  });
  document.addEventListener("keydown", function (e) {
    if (document.querySelector("dialog[open]")) return;
    if (e.key === " " || e.key === "ArrowDown" || e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat) drop();
    } else if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      pause();
    }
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
