/* Dam i hytta – vinn over nissen, snømannen eller nissemor, og bruk minst mulig tid på trekkene dine. */
(function () {
  "use strict";
  const M = window.Minispill;
  const T3 = window.THREE;
  const Dam = window.Dam;
  const { rules, sound, at, PIECE_H } = Dam;
  const V = T3.Vector3;
  const YOU = 1, FOE = -1;
  const QUIET_LIMIT = 80; // så mange trekk på rad uten slag eller brikkeflytt gir uavgjort (40 hver)
  const LABEL = { lett: "Lett", middels: "Middels", vanskelig: "Vanskelig" };

  const $ = (id) => document.getElementById(id);
  const box = $("dam");
  const canvas = $("brett");
  const listEl = $("hs-list");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phone = window.matchMedia("(pointer: coarse)").matches;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  let level = M.storageGet("dam-nivaa", "lett");
  if (!LABEL[level]) level = "lett";
  const gameKey = () => "dam-" + level;

  function showLevel() {
    const info = Dam.OPPONENTS[level];
    document.querySelectorAll("[data-nivaa]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-nivaa") === level)));
    $("dam-navn").textContent = info.name;
    $("dam-om").textContent = info.about;
    $("dam-motnavn").textContent = info.name;
    $("hs-nivaa").textContent = LABEL[level];
    const best = M.storageGet("best:" + gameKey(), 0);
    $("beste").textContent = best ? M.Highscore.format(gameKey(), best) : "–";
    M.renderList(listEl, gameKey());
  }

  let renderer;
  try {
    renderer = new T3.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (e) {
    showLevel();
    $("dam-meny").innerHTML = "<p>Nettleseren din støtter ikke 3D-grafikk (WebGL). Prøv en annen nettleser eller oppdater den du har.</p>";
    return;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T3.PCFShadowMap;
  renderer.toneMapping = T3.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new T3.Scene();
  const camera = new T3.PerspectiveCamera(34, 1, 0.5, 90);
  let room, foe, composer;

  // ---------- Kvalitet: senkes av seg selv på maskiner som ikke henger med ----------
  const LEVELS = [
    { dpr: 2, bloom: true, samples: 4 },
    { dpr: 1.5, bloom: true, samples: 4 },
    { dpr: 1.25, bloom: false },
    { dpr: 1, bloom: false },
  ];
  let quality = 0, width = 0, height = 0, slow = 0, seen = 0;
  function setQuality(n) {
    quality = n;
    const q = LEVELS[n];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
    if (composer) {
      composer.passes.forEach((p) => p.dispose && p.dispose());
      composer.dispose();
      composer = null;
    }
    if (q.bloom) {
      composer = new T3.EffectComposer(renderer, new T3.WebGLRenderTarget(4, 4, { type: T3.HalfFloatType, samples: q.samples }));
      composer.addPass(new T3.RenderPass(scene, camera));
      composer.addPass(new T3.UnrealBloomPass(new T3.Vector2(4, 4), 0.3, 0.55, 1.0));
      composer.addPass(new T3.OutputPass());
    }
    width = 0;
  }
  function watchSpeed(ms) {
    if (ms > 200 || job) return; // tenkingen til motstanderen skal ikke telle med
    seen++;
    slow = slow * 0.96 + ms * 0.04;
    if (seen > 70 && slow > 24 && quality < LEVELS.length - 1) {
      setQuality(quality + 1);
      seen = slow = 0;
    }
  }

  // ---------- Kamera: finner avstanden der alt som skal synes, akkurat får plass ----------
  const pose = { menu: null, play: null, k: 0 };
  function fit(elevation, points, margin) {
    const e = (elevation * Math.PI) / 180;
    const dir = new V(0, Math.sin(e), Math.cos(e)), up = new V(0, Math.cos(e), -Math.sin(e));
    const ty = Math.tan((camera.fov * Math.PI) / 360), tx = ty * camera.aspect;
    const hi = 1 - (2 * margin.top) / height, lo = -1 + (2 * margin.bottom) / height, side = 1 - (2 * margin.side) / width;
    const target = new V(0, 0, -1);
    let near = 6, far = 90;
    const p = new V();
    const spanY = () => {
      let a = 9, b = -9, x = 0;
      for (const q of points) {
        p.copy(q).sub(target);
        const depth = pose.d - p.dot(dir);
        const y = p.dot(up) / (depth * ty);
        a = Math.min(a, y);
        b = Math.max(b, y);
        x = Math.max(x, Math.abs(q.x) / (depth * tx));
      }
      return [a, b, x];
    };
    for (let i = 0; i < 26; i++) {
      pose.d = (near + far) / 2;
      let s;
      for (let j = 0; j < 8; j++) {
        s = spanY();
        target.addScaledVector(up, ((s[0] + s[1] - hi - lo) / 2) * pose.d * ty);
      }
      if (s[1] - s[0] <= hi - lo && s[2] <= side) far = pose.d;
      else near = pose.d;
    }
    return { pos: target.clone().addScaledVector(dir, far), target };
  }
  function resize() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    placeCamera();
  }
  function placeCamera() {
    if (!width || !foe) return;
    const top = foe.top(), narrow = width / height < 0.8;
    const css = getComputedStyle(box);
    const safeTop = parseFloat(css.paddingTop) || 0, safeBottom = parseFloat(css.paddingBottom) || 0;
    const board = [new V(-4.7, 0, 4.7), new V(4.7, 0, 4.7), new V(-4.7, 0, -4.7), new V(4.7, 0, -4.7), top];
    // Liggende telefon: brettet går foran, så rutene blir store nok å treffe
    if (height < 480 && !narrow) pose.play = fit(62, [...board.slice(0, 4), new V(0, 1.6, -6.7)], { top: 4, bottom: 4, side: 6 });
    else pose.play = fit(narrow ? 54 : 47, board, { top: (narrow ? 108 : 30) + safeTop, bottom: 62 + safeBottom, side: 6 });
    pose.menu = fit(17, [top, new V(-2.9, -0.4, -4), new V(2.9, -0.4, -4)], { top: (narrow ? 64 : 24) + safeTop, bottom: $("dam-meny").offsetHeight * 0.86 + safeBottom || 230, side: 10 });
  }
  const camPos = new V(), camAt = new V();
  function moveCamera(dt, t) {
    const goal = state === "meny" ? 0 : 1;
    pose.k += (goal - pose.k) * (calm ? 1 : 1 - Math.exp(-dt * 3.2));
    if (Math.abs(goal - pose.k) < 0.001) pose.k = goal;
    camPos.lerpVectors(pose.menu.pos, pose.play.pos, pose.k);
    camAt.lerpVectors(pose.menu.target, pose.play.target, pose.k);
    camera.position.copy(camPos);
    if (!calm) camera.position.x += Math.sin(t * 0.3) * 0.5 * (1 - pose.k);
    camera.lookAt(camAt);
  }

  // ---------- Merker på brettet ----------
  const marks = [];
  function buildMarks() {
    const ring = new T3.RingGeometry(0.41, 0.5, 48).rotateX(-Math.PI / 2);
    const dot = new T3.CircleGeometry(0.17, 32).rotateX(-Math.PI / 2);
    const plate = new T3.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2);
    const make = (geo, color, opacity) => {
      const m = new T3.Mesh(geo, new T3.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false }));
      m.visible = false;
      scene.add(m);
      return m;
    };
    for (let s = 0; s < 64; s++) {
      const m = { ring: make(ring, "#ffe14d", 1), dot: make(dot, "#ffd45e", 0.95), last: make(plate, "#ffcf5a", 0.24) };
      const p = at(s);
      m.ring.position.set(p.x, 0.014, p.z);
      m.dot.position.set(p.x, 0.016, p.z);
      m.last.position.set(p.x, 0.008, p.z);
      marks.push(m);
    }
    cursorMark = make(new T3.RingGeometry(0.58, 0.68, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), "#ffffff", 1);
  }
  let cursorMark, cursor = -1;
  function showMarks() {
    const mine = state === "spill" && turn === YOU && !anim;
    const targets = mine && sel ? nextSquares() : [];
    marks.forEach((m, s) => {
      m.ring.visible = mine && (sel ? s === sel.square : legal.some((l) => l.from === s));
      m.dot.visible = targets.includes(s);
      m.last.visible = lastMove.includes(s);
    });
    cursorMark.visible = mine && cursor >= 0;
    if (cursor >= 0) cursorMark.position.copy(at(cursor)).setY(0.018);
  }

  // ---------- Spillet ----------
  let state = "meny"; // meny, spill, pause, slutt
  let board = rules.startBoard(), turn = YOU, legal = [], sel = null, lastMove = [], anim = null, job = null;
  let pieces = new Array(64).fill(null), flying = [], used = 0, quiet = 0, history = {}, wait = 0, after = null, clock = 0;

  const posKey = (b, side) => side + ":" + b.join("");
  const count = (side) => board.reduce((n, p) => n + (p * side > 0 ? 1 : 0), 0);

  function setPieces() {
    pieces.forEach((p) => p && scene.remove(p.group));
    flying.forEach((f) => scene.remove(f.p.group));
    flying = [];
    pieces = Array.from(board, (v, s) => {
      if (!v) return null;
      const p = Dam.makePiece(v);
      p.group.position.copy(at(s));
      scene.add(p.group);
      return p;
    });
  }

  function newGame() {
    board = rules.startBoard();
    turn = YOU;
    sel = anim = job = after = null;
    lastMove = [];
    history = {};
    used = quiet = wait = 0;
    cursor = -1;
    setPieces();
    legal = rules.moves(board, YOU);
  }

  function status(text) { $("dam-status").textContent = text; }
  const fmt = (ms) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  function hud() {
    $("dam-mine").textContent = count(YOU);
    $("dam-deres").textContent = count(FOE);
    $("dam-tid").textContent = fmt(used);
  }

  let sayTimer;
  function say(text, sec) {
    const el = $("dam-boble");
    el.textContent = text;
    el.classList.add("vis");
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => el.classList.remove("vis"), (sec || 3) * 1000);
  }
  let hintTimer;
  function hint(text) {
    const el = $("dam-hint");
    el.textContent = text;
    el.classList.add("vis");
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => el.classList.remove("vis"), 2600);
  }

  function beginTurn() {
    legal = rules.moves(board, turn);
    sel = null;
    hud();
    const k = posKey(board, turn);
    history[k] = (history[k] || 0) + 1;
    if (!legal.length) return finish(-turn);
    if (history[k] >= 3 || quiet >= QUIET_LIMIT) return finish(0);
    if (turn === YOU) {
      status(legal[0].taken.length ? "Du må slå" : "Din tur");
      foe.mood("glad");
      // Bare én brikke å slå med: den velges med en gang
      if (legal[0].taken.length && legal.every((l) => l.from === legal[0].from)) select(legal[0].from, true);
    } else {
      status("Tenker …");
      foe.mood("tenker");
      job = rules.think(board, FOE, level, (b, side) => history[posKey(b, side)] || 0);
      wait = 0.55 + Math.random() * 0.4;
    }
    showMarks();
  }

  function select(square, quietly) {
    const options = legal.filter((l) => l.from === square);
    if (!options.length) return false;
    sel = { from: square, square, options, step: 0 };
    if (!quietly) sound.play("velg");
    showMarks();
    return true;
  }
  const nextSquares = () => sel.options.map((l) => l.path[sel.step]);

  // Spilleren trykket på en rute
  function tap(square, silent) {
    if (state !== "spill" || turn !== YOU || anim) return;
    if (sel && nextSquares().includes(square)) return go(square);
    if (sel && sel.step > 0) { if (!silent) hint("Fortsett å slå med den samme brikken."); return; }
    if (silent) return;
    if (square >= 0 && select(square)) return;
    if (square >= 0 && board[square] > 0) {
      sound.play("nei");
      hint(legal[0].taken.length ? "Du må slå når du kan. Bruk en brikke med gul ring." : "Den brikken kan ikke flyttes nå.");
    }
  }

  // Flytter den valgte brikken ett steg, og fortsetter til trekket er ferdig
  function go(square) {
    const step = sel.step;
    sel.options = sel.options.filter((l) => l.path[step] === square);
    const m = sel.options[0], hit = m.taken[step];
    const piece = pieces[sel.from], from = at(sel.square), to = at(square);
    const far = from.distanceTo(to);
    anim = { piece, from, to, t: 0, hit, dur: hit === undefined ? 0.24 + far * 0.035 : 0.34 + far * 0.03, high: hit === undefined ? 0.35 : 0.95 };
    if (turn === FOE) { anim.dur *= 1.35; }
    anim.done = () => {
      sel.square = square;
      sel.step++;
      if (sel.step < m.path.length) {
        // Flere veier videre: spilleren velger. Ellers går det av seg selv.
        const nexts = new Set(nextSquares());
        if (turn === YOU && nexts.size > 1) { showMarks(); return; }
        go(nextSquares()[0]);
      } else commit(m);
    };
    showMarks();
  }

  function commit(m) {
    const p = pieces[m.from], end = m.path[m.path.length - 1], was = board[m.from];
    const undo = rules.play(board, m);
    pieces[m.from] = null;
    pieces[end] = p;
    lastMove = [m.from, end];
    m.taken.forEach((s, i) => {
      flying.push({ p: pieces[s], t: -i * 0.09, from: pieces[s].group.position.clone(), spin: Math.random() * 6 - 3 });
      pieces[s] = null;
    });
    const crowned = board[end] !== was;
    if (crowned) {
      p.value = board[end];
      p.top.visible = true;
      p.pop = 0;
      sound.play("krone");
    }
    quiet = m.taken.length || Math.abs(undo.p) === 1 ? 0 : quiet + 1;
    const T = foe.info;
    if (turn === FOE) {
      if (m.taken.length) { foe.mood("ler", 1.8); foe.chew(); }
      if (crowned) say(pick(T.king));
      else if (m.taken.length > 1 || (m.taken.length && Math.random() < 0.4)) say(pick(T.take));
    } else {
      if (m.taken.length) foe.mood(m.taken.length > 1 ? "oi" : "sur", 1.3);
      if (crowned) say(pick(T.youKing));
      else if (m.taken.length > 1 || (m.taken.length && Math.random() < 0.4)) say(pick(T.lose));
    }
    sel = null;
    turn = -turn;
    hud();
    showMarks();
    wait = m.taken.length ? 0.45 : 0.12;
    after = beginTurn;
  }

  function finish(winner) {
    state = "slutt";
    showMarks();
    status(winner === YOU ? "Du vant!" : winner ? "Du tapte" : "Uavgjort");
    foe.reach(null);
    if (winner === FOE) { foe.mood("ler"); foe.cheer(); sound.play("tap"); say(foe.info.won, 5); }
    if (winner === YOU) { foe.mood("oi"); sound.play("vinn"); say(foe.info.lost, 5); }
    if (!winner) foe.mood("glad");
    wait = 1.9;
    after = () => (winner === YOU ? showWin() : showEnd(winner));
  }
  function showWin() {
    const game = gameKey(), score = Math.max(1, Math.round(used));
    const best = M.storageGet("best:" + game, 0);
    const record = !best || score < best;
    if (record) M.storageSet("best:" + game, score);
    M.showResult({
      game, score, listEl,
      title: "Du vant!",
      text: "Du slo " + foe.info.name + " på nivået " + LABEL[level].toLowerCase() + (record && best ? ", med ny rekord." : "."),
      onAgain: start,
      onSaved: toMenu,
    });
    if (record) $("beste").textContent = M.Highscore.format(game, score);
    // Dialogen lages når topplista er hentet. Lukkes den med Escape, går vi til menyen.
    document.addEventListener("cancel", function back(e) {
      if (!e.target.classList.contains("result-dialog")) return;
      document.removeEventListener("cancel", back, true);
      toMenu();
    }, true);
  }
  function showEnd(winner) {
    $("dam-sluttittel").textContent = winner ? foe.info.name + " vant" : "Uavgjort";
    $("dam-sluttekst").textContent = winner
      ? (count(YOU) ? "Du hadde ingen lovlige trekk igjen." : "Alle brikkene dine er spist opp.")
      : quiet >= QUIET_LIMIT ? "Det gikk 40 trekk hver uten at noe ble slått." : "Den samme stillingen kom opp tre ganger.";
    $("dam-slutt").hidden = false;
    $("dam-igjen").focus();
  }

  // ---------- Meny, pause og fullskjerm ----------
  function enterFull() { box.classList.add("full"); document.documentElement.classList.add("dam-las"); resize(); }
  function leaveFull() { box.classList.remove("full"); document.documentElement.classList.remove("dam-las"); resize(); }
  function start() {
    sound.start();
    if (phone || window.innerWidth < 700) enterFull();
    newGame();
    state = "spill";
    box.classList.add("i-gang");
    ["dam-meny", "dam-pause", "dam-slutt"].forEach((id) => { $(id).hidden = true; });
    foe.reach(null);
    say(pick(foe.info.start), 3.5);
    beginTurn();
    canvas.focus({ preventScroll: true });
  }
  function toMenu() {
    state = "meny";
    sound.stop();
    leaveFull();
    newGame();
    box.classList.remove("i-gang");
    $("dam-boble").classList.remove("vis");
    $("dam-meny").hidden = false;
    $("dam-pause").hidden = $("dam-slutt").hidden = true;
    foe.reach(null);
    foe.mood("glad");
    showMarks();
  }
  function pause() {
    if (state !== "spill") return;
    state = "pause";
    sound.sleep();
    $("dam-pause").hidden = false;
    $("dam-fortsett").focus();
  }
  function resume() {
    state = "spill";
    sound.wake();
    $("dam-pause").hidden = true;
    last = performance.now();
  }
  function setLevel(key) {
    level = key;
    M.storageSet("dam-nivaa", level);
    showLevel();
    swapFoe();
  }
  function swapFoe() {
    if (foe) foe.remove();
    foe = Dam.makeOpponent(scene, level);
    foe.hello();
    placeCamera();
  }

  // ---------- Bevegelse ----------
  const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  const p = new V();
  function animate(dt) {
    if (anim) {
      const a = anim;
      a.t += dt / a.dur;
      const u = Math.min(1, a.t), e = ease(u), g = a.piece.group;
      g.position.lerpVectors(a.from, a.to, e);
      g.position.y = Math.sin(u * Math.PI) * a.high;
      g.rotation.x = a.hit === undefined ? 0 : Math.sin(u * Math.PI) * -0.25 * Math.sign(a.to.z - a.from.z);
      if (turn === FOE) foe.reach(p.copy(g.position).setY(g.position.y + (a.piece.top.visible ? PIECE_H * 2 : PIECE_H)));
      foe.look(g.position);
      // Den slåtte brikken trykkes flat når det hoppes over den
      if (a.hit !== undefined && u > 0.45 && !a.hurt) { a.hurt = true; sound.play("slag"); }
      if (a.hurt) pieces[a.hit].group.scale.set(1.06, 0.45, 1.06);
      if (u >= 1) {
        g.position.y = 0;
        g.rotation.x = 0;
        sound.play("flytt");
        anim = null;
        a.done();
        if (!anim && turn === YOU) foe.reach(null); // hånden tilbake når trekket er ferdig
      }
    }
    // Spiste brikker: til munnen på motstanderen, eller til deg
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.t += dt * 1.7;
      if (f.t < 0) continue;
      const u = Math.min(1, f.t), g = f.p.group;
      const to = f.p.value > 0 ? foe.mouth() : p.set(camPos.x * 0.5 + 1.5, 1.5, 7.5);
      g.position.lerpVectors(f.from, to, u * u);
      g.position.y += Math.sin(u * Math.PI) * 1.6;
      g.rotation.set(u * f.spin, 0, u * 5);
      g.scale.setScalar(1 - u * u * 0.75);
      if (u >= 1) { scene.remove(g); flying.splice(i, 1); }
    }
    pieces.forEach((q) => {
      if (!q || Math.abs(q.value) !== 2) return;
      if (q.pop !== undefined && q.pop < 1) {
        q.pop = Math.min(1, q.pop + dt * 2);
        const u = 1 - q.pop;
        q.top.position.y = u * u * 1.6;
      }
      if (!calm) q.crown.rotation.y += dt * 0.6;
    });
  }

  function update(dt) {
    if (state === "pause") return;
    clock += dt;
    animate(dt);
    if (wait > 0 && !anim) wait -= dt;
    else if (after && !anim) { const f = after; after = null; f(); }
    else if (job && state === "spill" && !anim) {
      const m = job.run(9);
      if (m) {
        job = null;
        sel = { from: m.from, square: m.from, options: [m], step: 0 };
        // Hånden rekker fram til brikken først
        anim = { piece: pieces[m.from], from: at(m.from), to: at(m.from), t: 0, dur: 0.3, high: 0, done: () => go(m.path[0]) };
      }
    }
    if (state === "spill" && turn === YOU && !anim && !after) {
      used += dt * 1000;
      const text = fmt(used);
      if ($("dam-tid").textContent !== text) $("dam-tid").textContent = text;
      if (!sel) foe.look(p.set(0, 11, 7)); // ser opp på deg
    }
    if (state === "meny") foe.look(p.set(Math.sin(clock * 0.5) * 2, 3, 12));
    const pulse = 0.82 + Math.sin(clock * 4) * 0.18;
    marks.forEach((m) => {
      if (m.ring.visible) m.ring.material.opacity = pulse;
      if (m.dot.visible) m.dot.scale.setScalar(0.85 + pulse * 0.25);
    });
    foe.update(dt, clock);
    room.update(clock);
    moveCamera(dt, clock);
    // Snakkeboblen følger hodet
    const h = p.copy(foe.top()).project(camera);
    const wide = width / height >= 0.8;
    const el = $("dam-boble");
    el.style.left = wide ? ((h.x + 1) / 2) * width + height * 0.13 + "px" : "50%";
    el.style.top = wide ? Math.max(8, ((1 - h.y) / 2) * height + height * 0.05) + "px" : Math.max(64, ((1 - h.y) / 2) * height - 8) + "px";
  }
  function render() {
    resize();
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }
  let last = 0, onScreen = true;
  function frame(now) {
    requestAnimationFrame(frame);
    const ms = now - last;
    last = now;
    if (document.hidden || (!onScreen && state === "meny")) return;
    if (state === "pause" && width === box.clientWidth && height === box.clientHeight) return;
    watchSpeed(ms);
    // Klokka skal gå riktig også når bildet hakker
    if (ms > 60 && ms < 2000 && state === "spill" && turn === YOU && !anim && !after) used += ms - 60;
    update(Math.min(0.06, ms / 1000));
    render();
  }

  // ---------- Styring ----------
  const ray = new T3.Raycaster(), plane = new T3.Plane(new V(0, 1, 0), -PIECE_H * 0.6), mouse = new T3.Vector2();
  function squareAt(e) {
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(mouse, camera);
    if (!ray.ray.intersectPlane(plane, p)) return -1;
    const c = Math.floor(p.x + 4), q = Math.floor(p.z + 4);
    return c < 0 || q < 0 || c > 7 || q > 7 ? -1 : q * 8 + c;
  }
  let down = -1;
  canvas.addEventListener("pointerdown", (e) => {
    if (state !== "spill" || (e.pointerType === "mouse" && e.button)) return;
    e.preventDefault();
    cursor = -1;
    down = squareAt(e);
    tap(down);
  });
  // Man kan også dra brikken dit den skal
  canvas.addEventListener("pointerup", (e) => {
    const s = squareAt(e);
    if (s >= 0 && s !== down && down >= 0) tap(s, true);
    down = -1;
  });
  window.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") { if (state === "spill") pause(); else if (state === "pause") resume(); return; }
    if (state !== "spill" || document.activeElement !== canvas) return;
    const step = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) {
      e.preventDefault();
      if (cursor < 0) cursor = legal.length && turn === YOU ? legal[0].from : 40;
      else if (cursor + step >= 0 && cursor + step < 64 && !(Math.abs(step) === 1 && cursor >> 3 !== (cursor + step) >> 3)) cursor += step;
      showMarks();
    }
    if ((e.key === "Enter" || e.key === " ") && cursor >= 0) { e.preventDefault(); tap(cursor); }
  });

  $("start").addEventListener("click", start);
  $("dam-igjen").addEventListener("click", start);
  $("dam-stopp").addEventListener("click", pause);
  $("dam-fortsett").addEventListener("click", resume);
  $("dam-avslutt").addEventListener("click", toMenu);
  $("dam-tilmeny").addEventListener("click", toMenu);
  $("dam-stor").addEventListener("click", () => (box.classList.contains("full") ? leaveFull() : enterFull()));
  document.querySelectorAll("[data-nivaa]").forEach((b) => b.addEventListener("click", () => setLevel(b.getAttribute("data-nivaa"))));
  let sounding = M.storageGet("lyd:dam", true);
  const showSound = () => {
    $("dam-lyd").textContent = sounding ? "🔊" : "🔇";
    $("dam-lyd").setAttribute("aria-label", sounding ? "Slå av lyd" : "Slå på lyd");
    sound.toggle(sounding);
  };
  $("dam-lyd").addEventListener("click", () => { sounding = !sounding; M.storageSet("lyd:dam", sounding); showSound(); });
  showSound();
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  if (window.IntersectionObserver) new IntersectionObserver((e) => { onScreen = e[0].isIntersecting; }).observe(box);

  // ---------- Oppstart ----------
  showLevel();
  const debug = /[?&]debug/.test(location.search);
  setTimeout(() => {
    room = Dam.buildRoom(scene, renderer);
    buildMarks();
    newGame();
    setQuality(0);
    swapFoe();
    resize();
    update(0.016);
    render();
    box.classList.add("klar");
    $("start").disabled = false;
    $("start").textContent = "Spill";
    last = performance.now();
    if (!debug) requestAnimationFrame(frame);
  }, 30);

  // Til testing: spill/dam.html?debug stopper bildeløkka, så spillet kan kjøres trinn for trinn fra konsollen
  if (debug) {
    window.damDebug = {
      get state() { return state; }, get turn() { return turn; }, get board() { return board; }, get legal() { return legal; }, get used() { return used; }, get busy() { return !!(anim || after || job); },
      update, render, tap, start, setQuality, renderer, camera, pose, get foe() { return foe; },
      setBoard(b, side) { board = Int8Array.from(b); turn = side || YOU; after = anim = job = null; wait = 0; history = {}; quiet = 0; setPieces(); beginTurn(); },
      // Hvor en rute er på skjermen, i piksler fra øverst til venstre i spillet
      screen(sq) { const q = at(sq).setY(PIECE_H * 0.6).project(camera); return [((q.x + 1) / 2) * width, ((1 - q.y) / 2) * height]; },
    };
  }
})();
