/* Pakketårnet – slipp pakkene fra ballongen og bygg det høyeste tårnet. */
(function () {
  "use strict";
  const M = window.Minispill;
  const T3 = window.THREE;
  const Tarn = window.Pakketarn;
  const { sound, smooth, BASE } = Tarn;
  const V = T3.Vector3;
  const GAME = "tarn";
  const LIVES = 3;
  const DROP = 2.3; // så høyt over tårnet pakken henger
  const SWING = 2.6; // så langt ut til siden den svinger
  const ROPE = 0.85;
  const LATENCY = 0.025; // sekunder fra trykk til spillet får vite om det
  const COMBO_LIFE = 3; // så mange perfekte på rad gir et hjerte

  const $ = (id) => document.getElementById(id);
  const box = $("tarn");
  const listEl = $("hs-list");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phone = window.matchMedia("(pointer: coarse)").matches;

  M.renderList(listEl, GAME);
  let best = M.storageGet("best:" + GAME, 0);
  const showBest = () => { $("beste").textContent = best ? M.Highscore.format(GAME, best) : "–"; };
  showBest();

  let renderer;
  try {
    renderer = new T3.WebGLRenderer({ canvas: $("brett"), antialias: true, powerPreference: "high-performance" });
  } catch (e) {
    $("tarn-meny").innerHTML = "<p>Nettleseren din støtter ikke 3D-grafikk (WebGL). Prøv en annen nettleser eller oppdater den du har.</p>";
    return;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T3.PCFShadowMap;
  renderer.toneMapping = T3.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new T3.Scene();
  const camera = new T3.PerspectiveCamera(40, 1, 0.3, 700);
  let world, balloon, sparks, guide, ring, composer;

  // ---------- Partikler: gullstøv, snøsprut og fyrverkeri ----------
  function makeSparks() {
    const N = 900;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 4), size = new Float32Array(N);
    const vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), grav = new Float32Array(N), drag = new Float32Array(N);
    const g = new T3.BufferGeometry();
    g.setAttribute("position", new T3.BufferAttribute(pos, 3));
    g.setAttribute("tint", new T3.BufferAttribute(col, 4));
    g.setAttribute("size", new T3.BufferAttribute(size, 1));
    const pt = new T3.Points(g, new T3.ShaderMaterial({
      uniforms: { map: { value: world.glowTex }, px: Tarn.px }, transparent: true, depthWrite: false, blending: T3.AdditiveBlending,
      vertexShader: "attribute vec4 tint; attribute float size; uniform float px; varying vec4 c; void main(){ c = tint; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(size * px / max(-m.z, .5), 200.); }",
      fragmentShader: "uniform sampler2D map; varying vec4 c; void main(){ gl_FragColor = vec4(c.rgb, c.a * texture2D(map, gl_PointCoord).a); }",
    }));
    pt.frustumCulled = false;
    pt.renderOrder = 6;
    scene.add(pt);
    let next = 0;
    return {
      emit(x, y, z, vx, vy, vz, c, sz, sec, gr, dr) {
        const i = next;
        next = (next + 1) % N;
        pos.set([x, y, z], i * 3);
        vel.set([vx, vy, vz], i * 3);
        col.set([c.r, c.g, c.b, 1], i * 4);
        size[i] = sz; life[i] = max[i] = sec; grav[i] = gr; drag[i] = dr || 0;
      },
      update(dt) {
        for (let i = 0; i < N; i++) {
          if (life[i] <= 0) { col[i * 4 + 3] = 0; continue; }
          life[i] -= dt;
          const k = Math.exp(-drag[i] * dt);
          vel[i * 3 + 1] -= grav[i] * dt;
          for (let j = 0; j < 3; j++) { vel[i * 3 + j] *= k; pos[i * 3 + j] += vel[i * 3 + j] * dt; }
          col[i * 4 + 3] = Math.max(0, life[i] / max[i]);
        }
        for (const n of ["position", "tint", "size"]) g.attributes[n].needsUpdate = true;
      },
    };
  }
  const spread = (n) => (Math.random() - 0.5) * n;
  const hot = (c, k) => new T3.Color(c).multiplyScalar(k);
  const GOLD = hot("#ffc23a", 2.4), SNOW = hot("#dfeaff", 0.9);

  // Sprut fra kantene på en pakke
  function edgeBurst(g, n, color, speed, size, grav) {
    const y = g.top - g.h;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const k = 1 / Math.max(Math.abs(c) / (g.w / 2), Math.abs(s) / (g.d / 2));
      const v = speed * (0.5 + Math.random());
      sparks.emit(g.x + c * k, y + 0.03, g.z + s * k, c * v, 0.3 + Math.random() * speed * 0.7, s * v, color, size * (0.6 + Math.random()), 0.5 + Math.random() * 0.6, grav, 1.5);
    }
  }
  const FIRE = ["#ff4a5e", "#ffcf4a", "#4dff9a", "#5ab8ff", "#d77bff"];
  const rockets = [];
  function fireworks(n) {
    if (calm) return;
    for (let i = 0; i < n; i++) rockets.push({ t: i * 0.38 + Math.random() * 0.2, a: -2.36 + spread(0.75), c: FIRE[Math.floor(Math.random() * FIRE.length)] });
  }
  function updateRockets(dt) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      const f = rockets[i];
      f.t -= dt;
      if (f.t > 0) continue;
      rockets.splice(i, 1);
      sound.play("rakett");
      const d = 12, x = Math.cos(f.a) * d, z = Math.sin(f.a) * d, y = view.y + 2.4 + Math.random() * 2.4;
      const c = hot(f.c, 2.6);
      for (let j = 0; j < 90; j++) {
        const u = Math.random() * 2 - 1, a = Math.random() * 6.28, s = Math.sqrt(1 - u * u), v = 6.5 * (0.85 + Math.random() * 0.2);
        sparks.emit(x, y, z, Math.cos(a) * s * v, u * v, Math.sin(a) * s * v, j % 5 ? c : GOLD, 0.2, 1.1 + Math.random() * 0.7, 1.6, 1.5);
      }
    }
  }

  // ---------- Kvalitet: senkes av seg selv på maskiner som ikke henger med ----------
  const LEVELS = [
    { dpr: 2, bloom: true, samples: 4 },
    { dpr: 1.5, bloom: true, samples: 4 },
    { dpr: 1.2, bloom: true, samples: 0 },
    { dpr: 1, bloom: false },
  ];
  let level = 0, width = 0, height = 0;
  function setLevel(n) {
    level = Math.min(n, LEVELS.length - 1);
    const q = LEVELS[level];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
    if (composer) {
      composer.passes.forEach((p) => p.dispose && p.dispose());
      composer.dispose();
      composer = null;
    }
    if (q.bloom) {
      composer = new T3.EffectComposer(renderer, new T3.WebGLRenderTarget(4, 4, { type: T3.HalfFloatType, samples: q.samples }));
      composer.addPass(new T3.RenderPass(scene, camera));
      composer.addPass(new T3.UnrealBloomPass(new T3.Vector2(4, 4), 0.36, 0.5, 1.0));
      composer.addPass(new T3.OutputPass());
      composer.addPass(new T3.ShaderPass({
        uniforms: { tDiffuse: { value: null } },
        vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: `uniform sampler2D tDiffuse; varying vec2 v;
          void main(){ vec3 c = texture2D(tDiffuse, v).rgb; vec2 q = v - .5;
            c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.14);
            c = (c - .5) * 1.12 + .485;
            gl_FragColor = vec4(c * (1. - dot(q, q) * .62), 1.); }`,
      }));
    }
    width = 0;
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
    // Hele svingen skal få plass i bredden, også på en smal telefon
    camera.fov = T3.MathUtils.clamp((2 * Math.atan(0.235 / camera.aspect) * 180) / Math.PI, 36, 56);
    camera.updateProjectionMatrix();
    Tarn.px.value = (renderer.getPixelRatio() * h) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
  // Måler tida per bilde, og går ned et hakk hvis det hakker over tid
  let slow = 0, seen = 0;
  function watchSpeed(ms) {
    if (ms > 200) return;
    seen++;
    slow = slow * 0.96 + ms * 0.04;
    if (seen > 70 && slow > 23.5 && level < LEVELS.length - 1) {
      setLevel(level + 1);
      seen = 0;
      slow = 0;
    }
  }

  // ---------- Spillet ----------
  let tower, state = "meny"; // meny, spill, pause, slutt
  let next = null, meshes = [], count, lives, combo, peak, passed, swingT, axis, speedUp, acc, slowmo, shake, sway, swayV, wob, endT, clock = 0, collapsed, lastMilestone;
  const view = { y: 3, dist: 13, az: Math.PI / 4, lift: 0 };

  function clearTower() {
    meshes.forEach((m) => { scene.remove(m.mesh); m.mesh.userData.dispose(); });
    meshes = [];
    if (next) { scene.remove(next.mesh); next.mesh.userData.dispose(); next = null; }
    rockets.length = 0;
  }

  function newTower() {
    clearTower();
    tower = Tarn.createTower({
      land(g, speed) { sound.play("dunk"); shake = Math.min(0.16, speed * 0.016); g.squash = 1; },
      perfect() { combo++; },
      placed: onPlaced,
      miss: onMiss,
      collapse: onCollapse,
      bump(speed) { sound.play("bump", speed); },
    });
    count = 0;
    lives = LIVES;
    combo = 0;
    peak = 0;
    lastMilestone = 0;
    passed = false;
    collapsed = false;
    swingT = 0;
    acc = 0;
    slowmo = 1;
    shake = 0;
    sway = swayV = wob = 0;
    endT = 0;
  }

  function newGift() {
    const n = count++;
    // Pakkene blir gradvis mindre, og svinger raskere
    const size = 1.72 - 0.5 * smooth(0, 34, n);
    const long = 0.88 + Math.random() * 0.24;
    const spec = {
      w: size * long,
      d: size * (2 - long) * 0.98,
      h: 0.6 + Math.random() * 0.38,
      yaw: n < 4 ? 0 : spread(0.34),
    };
    const kinds = 10;
    let kind = Math.floor(Math.random() * kinds);
    if (kind === lastKind) kind = (kind + 1) % kinds;
    const mesh = Tarn.makeGift(spec, kind);
    scene.add(mesh);
    axis = n % 2;
    speedUp = Math.min(1, n / 45);
    swingT = Math.random() < 0.5 ? -Math.PI / 2 : Math.PI / 2;
    next = { spec, mesh, kind, x: 0, y: 0, z: 0, grow: 0 };
  }
  const swingSpeed = () => 1.4 + 1.5 * Math.sqrt(speedUp);

  function moveGift(dt) {
    if (!next) return;
    swingT += swingSpeed() * dt;
    next.grow = Math.min(1, next.grow + dt * 5);
    const under = tower.topGift();
    const a = Math.sin(swingT) * SWING;
    // Høyt oppe tar vinden tak, og pakken svinger litt på tvers også
    const cross = Math.sin(swingT * 1.6 + 1) * 0.3 * smooth(12, 40, count);
    next.x = axis ? a : under.x + cross;
    next.z = axis ? under.z + cross : a;
    next.y = tower.top() + DROP + next.spec.h / 2;
    next.lean = Math.cos(swingT) * 0.13;
    placeNext();
  }
  function placeNext() {
    const k = 1 - Math.pow(1 - next.grow, 3);
    next.mesh.position.set(next.x, next.y, next.z);
    next.mesh.rotation.set(0, next.spec.yaw, 0);
    next.mesh.scale.setScalar(Math.max(0.01, k));
  }

  function drop() {
    if (state !== "spill" || tower.busy() || tower.broken() || !next || next.grow < 0.6) return;
    moveGift(-LATENCY); // der pakken var da spilleren så den
    const g = tower.drop(next.spec, next.x, next.y, next.z);
    next.mesh.scale.setScalar(1);
    g.mesh = next.mesh;
    meshes.push(g);
    lastDrop = { x: next.x, y: next.y, z: next.z };
    lastKind = next.kind;
    next = null;
    sound.play("slipp");
  }
  let lastKind = -1;
  let lastDrop = { x: 0, y: 5, z: 0 };

  const metres = () => Math.max(0, Math.round(tower.height() * 100));
  function onPlaced(g, margin) {
    if (g.demo) return;
    peak = Math.max(peak, metres());
    edgeBurst(g, 14, SNOW, 1.6, 0.16, 3);
    if (g.perfect) {
      sound.play("perfekt", combo);
      edgeBurst(g, 46, GOLD, 3.2, 0.13, 3.5);
      ripple(g);
      if (combo % COMBO_LIFE === 0 && lives < LIVES) {
        lives++;
        shout("Nytt hjerte!", "god");
        sound.play("hjerte");
      } else shout(combo > 1 ? "Perfekt x" + combo : "Perfekt!", "god");
    } else {
      combo = 0;
      if (margin < 0.13) { shout("Tårnet svaier!", "fare"); sound.play("knirk"); }
    }
    wob = 1 - smooth(0.04, 0.32, margin);
    swayV += 0.5 + wob;
    const m = Math.floor(peak / 1000);
    if (m > lastMilestone) {
      lastMilestone = m;
      shout(m * 10 + " meter!", "stor");
      sound.play("milepael");
      fireworks(4);
    } else if (best && !passed && peak > best) {
      passed = true;
      shout("Ny rekord!", "stor");
      sound.play("milepael");
      fireworks(3);
    }
    sound.intensity(peak / 3000);
    hud();
    newGift();
  }
  function onMiss() {
    combo = 0;
    lives--;
    sound.play("bom");
    hud();
    if (lives <= 0) return finish(false);
    shout("Bom!", "fare");
    newGift();
  }
  function onCollapse(at, g) {
    combo = 0;
    // Pakken som veltet tårnet, teller ikke
    collapsed = true;
    slowmo = 0.35;
    sound.play("knirk");
    setTimeout(() => sound.play("ras"), 700);
    shout("Tårnet raser!", "fare");
    finish(true);
  }

  function finish() {
    state = "slutt";
    endT = 0;
    box.classList.add("ferdig");
    sound.stop();
    hud();
  }
  function showEnd() {
    const score = peak;
    const record = score > best;
    if (record) {
      best = score;
      M.storageSet("best:" + GAME, best);
      showBest();
    }
    M.showResult({
      game: GAME, score, listEl,
      title: record ? "Ny rekord!" : collapsed ? "Tårnet raste!" : "Tom for hjerter!",
      text: "Du stablet " + placedCount() + (placedCount() === 1 ? " pakke." : " pakker."),
      onAgain: start,
      onSaved: toMenu,
    });
    // Lukkes dialogen med Escape, skal man ikke bli stående fast
    const dlg = document.querySelector(".result-dialog");
    if (dlg) dlg.addEventListener("cancel", toMenu);
  }
  const placedCount = () => tower.placed.length - (collapsed ? 1 : 0);

  function hud() {
    $("tarn-hoyde").textContent = (peak / 100).toFixed(1).replace(".", ",");
    const el = $("tarn-liv");
    el.setAttribute("aria-label", lives + " hjerter igjen");
    Array.from(el.children).forEach((h, i) => h.classList.toggle("tapt", i >= lives));
  }
  let shoutTimer;
  function shout(text, kind) {
    const el = $("tarn-rop");
    el.textContent = text;
    el.className = "tarn-rop";
    void el.offsetWidth; // start animasjonen på nytt
    el.className = "tarn-rop vis " + kind;
    clearTimeout(shoutTimer);
    shoutTimer = setTimeout(() => { el.className = "tarn-rop"; }, 1500);
  }

  // Lysring som brer seg ut fra et perfekt treff
  const rings = [];
  function ripple(g) {
    const m = new T3.Mesh(ring.geometry, ring.material.clone());
    m.position.set(g.x, g.top - g.h + 0.02, g.z);
    scene.add(m);
    rings.push({ m, t: 0, s: Math.max(g.w, g.d) * 0.62 });
  }

  // ---------- Fullskjerm på mobil ----------
  function enterFull() { box.classList.add("full"); document.documentElement.classList.add("tarn-lås"); resize(); }
  function leaveFull() { box.classList.remove("full"); document.documentElement.classList.remove("tarn-lås"); resize(); }

  function start() {
    sound.start();
    sound.intensity(0);
    if (phone || window.innerWidth < 700) enterFull();
    newTower();
    state = "spill";
    box.classList.add("i-gang");
    box.classList.remove("ferdig");
    $("tarn-meny").hidden = true;
    $("tarn-pause").hidden = true;
    recordLine.visible = best > 150;
    recordLine.position.y = BASE + best / 100;
    hud();
    newGift();
  }
  function toMenu() {
    state = "meny";
    sound.stop();
    leaveFull();
    box.classList.remove("i-gang", "ferdig");
    $("tarn-meny").hidden = false;
    $("tarn-pause").hidden = true;
    recordLine.visible = false;
    demo();
  }
  function pause() {
    if (state !== "spill") return;
    state = "pause";
    sound.sleep();
    $("tarn-pause").hidden = false;
  }
  function resume() {
    state = "spill";
    sound.wake();
    $("tarn-pause").hidden = true;
    last = performance.now();
  }

  // Pynt i menyen: et ferdig tårn
  function demo() {
    newTower();
    const r = Tarn.rng(2025);
    for (let i = 0; i < 6; i++) {
      const size = 1.72 - i * 0.05, long = 0.9 + r() * 0.2;
      const spec = { w: size * long, d: size * (2 - long), h: 0.62 + r() * 0.34, yaw: (r() - 0.5) * 0.5, demo: true };
      const g = tower.drop(spec, (r() - 0.5) * 0.35, tower.top() + spec.h / 2 + 0.05, (r() - 0.5) * 0.35);
      for (let n = 0; n < 400 && tower.busy(); n++) tower.step();
      g.mesh = Tarn.makeGift(spec, [0, 3, 1, 4, 7, 2][i]);
      g.squash = 0;
      g.covered = i < 5 ? 1 : 0;
      scene.add(g.mesh);
      meshes.push(g);
    }
    shake = sway = swayV = wob = 0;
    count = 0;
    lastDrop = { x: 1.2, y: tower.top() + DROP, z: -0.6 };
    view.y = tower.top();
  }

  // ---------- Tegning ----------
  const tmp = new V();
  function syncGifts(dt) {
    const placed = tower.placed;
    for (let i = meshes.length - 1; i >= 0; i--) {
      const g = meshes[i];
      if (g.gone) {
        // Tapte pakker krymper bort
        const s = g.mesh.scale.x - dt * 4;
        if (s <= 0.02) { scene.remove(g.mesh); g.mesh.userData.dispose(); meshes.splice(i, 1); } else g.mesh.scale.setScalar(s);
        continue;
      }
      const b = g.body;
      g.mesh.position.copy(b.position);
      g.mesh.quaternion.copy(b.quaternion);
      const bow = g.mesh.userData.bow;
      const at = g.locked ? placed.indexOf(g) : -1;
      // Sløyfa klemmes flat når neste pakke lander oppå
      const covered = at >= 0 && at < placed.length - 1;
      g.covered = Math.max(g.covered || 0, covered ? Math.min(1, (g.covered || 0) + dt * 14) : 0);
      bow.scale.set(1 + g.covered * 0.25, Math.max(0.02, 1 - g.covered), 1 + g.covered * 0.25);
      bow.visible = g.covered < 1;
      // Pakkene fjærer litt når det lander noe på toppen
      if (g.squash > 0) g.squash = Math.max(0, g.squash - dt * 2.4);
      if (at >= 0) {
        const depth = placed.length - 1 - at;
        const s = placed[placed.length - 1].squash || 0;
        const q = s > 0 && depth < 5 ? Math.sin((1 - s) * 13 - depth * 0.7) * s * s * 0.075 * Math.pow(0.6, depth) : 0;
        g.mesh.scale.set(1 + q * 0.5, 1 - q, 1 + q * 0.5);
        g.mesh.position.y -= (q * g.h) / 2;
        // Tårnet svaier mykt, mest på toppen
        const h = g.mesh.position.y - BASE;
        const k = Math.min(0.2, h * h * 0.0009 + h * 0.003) * sway;
        g.mesh.position.x += k;
        g.mesh.position.z -= k * 0.6;
      }
    }
  }

  function swayAt(y) {
    const h = y - BASE;
    return Math.min(0.2, h * h * 0.0009 + h * 0.003) * sway;
  }

  function drawBalloon(t, dt) {
    let x, y, z;
    if (next) {
      ({ x, y, z } = next);
      y += next.spec.h / 2;
      lastDrop = { x, y, z };
    } else {
      // Tom krok: ballongen stiger litt før neste pakke
      lastDrop.y += dt * 1.2;
      ({ x, y, z } = lastDrop);
    }
    const lean = next ? next.lean : 0;
    const g = balloon.group;
    const bob = Math.sin(t * 1.7) * 0.05;
    const bx = x - (axis ? lean : 0) * 1.4, bz = z - (axis ? 0 : lean) * 1.4;
    g.position.set(bx, y + ROPE + 0.24 + bob, bz);
    g.rotation.set((axis ? 0 : -lean) * 0.9, Math.PI / 4 + Math.sin(t * 0.6) * 0.25, (axis ? lean : 0) * 0.9);
    const from = tmp.set(bx, y + ROPE + 0.05 + bob, bz);
    const to = new V(x, y + (next ? 0.12 : 0.25), z);
    balloon.rope.position.copy(from).lerp(to, 0.5);
    balloon.rope.scale.y = from.distanceTo(to);
    balloon.rope.quaternion.setFromUnitVectors(new V(0, 1, 0), from.clone().sub(to).normalize());
    balloon.hook.position.copy(to);
    balloon.hook.rotation.y = Math.PI / 4;
    balloon.flame.scale.set(1, 1.5 + Math.sin(t * 23) * 0.25 + Math.sin(t * 37) * 0.2, 1);
    balloon.light.intensity = 17 + Math.sin(t * 19) * 1.2 + Math.sin(t * 31);
  }

  function drawGuide(t) {
    // Lysende felt på tårnet som viser hvor pakken lander
    guide.visible = !!next && state !== "meny";
    if (!guide.visible) return;
    const under = tower.topGift();
    guide.position.set(next.x, tower.top() + 0.03, next.z);
    guide.rotation.y = next.spec.yaw;
    guide.scale.set(next.spec.w, 1, next.spec.d);
    const off = Math.hypot(next.x - under.x, next.z - under.z);
    const hit = off < Tarn.PERFECT * 1.6;
    guide.material.color.set(hit ? "#7dffa8" : "#ffffff");
    guide.material.opacity = (hit ? 0.95 : 0.5) * smooth(2.6, 1.4, off);
  }

  function moveCamera(dt, t) {
    const top = tower.top();
    const wide = camera.aspect > 1;
    let y = top, dist = 13.4, az = Math.PI / 4 + Math.sin(t * 0.11) * 0.1, lift = wide ? 2.7 : 4.1, look = wide ? 1.45 : 1.15;
    if (state === "meny") {
      az = Math.PI / 4 + Math.sin(t * 0.14) * 0.32;
      dist = wide ? 13 : 14;
      lift = wide ? 1.1 : 1.4;
      look = wide ? 0.4 : -0.5;
    }
    if (state === "slutt") {
      // Trekk ut og vis hele tårnet
      const h = Math.max(4, peak / 100);
      const k = smooth(collapsed ? 0.9 : 0.4, 3, endT);
      y = T3.MathUtils.lerp(top, BASE + h * 0.5, k);
      if (collapsed) y = T3.MathUtils.lerp(BASE + peak / 100, BASE + h * 0.42, k);
      dist = 13.4 + k * h * (wide ? 1.05 : 0.8);
      az += endT * 0.12;
      lift += k * h * 0.18;
      look = T3.MathUtils.lerp(look, 0.4, k);
    }
    const f = 1 - Math.exp(-dt * (state === "slutt" ? 3 : 4.5));
    view.y += (y - view.y) * f;
    view.dist += (dist - view.dist) * f;
    view.az += (az - view.az) * f;
    view.lift += (lift - view.lift) * f;
    view.look = view.look === undefined ? look : view.look + (look - view.look) * f;
    const s = calm ? 0 : shake;
    camera.position.set(Math.cos(view.az) * view.dist + spread(s), Math.max(1.3, view.y + view.lift) + spread(s), Math.sin(view.az) * view.dist + spread(s));
    camera.lookAt(0, view.y + view.look, 0);
    shake *= Math.exp(-dt * 9);
  }

  function update(dt) {
    clock += dt;
    const t = clock;
    if (state !== "pause") {
      acc += Math.min(dt, 0.06) * slowmo;
      while (acc >= tower.STEP) { tower.step(); acc -= tower.STEP; }
      if (state === "spill") moveGift(dt);
      if (state === "slutt") {
        const before = endT;
        endT += dt;
        if (collapsed && endT > 1.3) slowmo = Math.min(1, slowmo + dt * 0.7);
        const wait = collapsed ? 4.2 : 3.4;
        if (before < wait && endT >= wait) showEnd();
      }
    }
    // Svaiing som en dempet fjær, pluss konstant uro når tårnet er skjevt
    swayV += (-sway * 26 - swayV * 1.6 + Math.sin(t * 2.1) * wob * 9) * Math.min(dt, 0.03);
    sway += swayV * Math.min(dt, 0.03) * 3;
    sway = T3.MathUtils.clamp(sway, -1.6, 1.6);
    syncGifts(dt);
    drawBalloon(t, dt);
    drawGuide(t);
    recordLine.material.opacity = 0.5 + 0.25 * Math.sin(t * 3);
    for (let i = rings.length - 1; i >= 0; i--) {
      const q = rings[i];
      q.t += dt * 1.7;
      if (q.t >= 1) { scene.remove(q.m); q.m.material.dispose(); rings.splice(i, 1); continue; }
      q.m.scale.setScalar(q.s * (1 + (1 - Math.pow(1 - q.t, 3)) * 2.2));
      q.m.material.opacity = (1 - q.t) * 0.9;
    }
    updateRockets(dt);
    sparks.update(dt);
    moveCamera(dt, t);
    const flight = world.update(dt, t, camera, view.y, state === "slutt" ? 8 + Math.min(14, peak / 220) : 8);
    if (flight.visible && Math.random() < dt * 40) {
      sparks.emit(flight.position.x, flight.position.y - 0.4, flight.position.z, spread(0.6), spread(0.6), spread(0.6), GOLD, 0.35, 1.3, 0.6, 0.5);
    }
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
    if (state === "pause") { resize(); return; }
    watchSpeed(ms);
    update(Math.min(0.06, ms / 1000));
    render();
  }

  // ---------- Oppstart ----------
  const recordLine = new T3.Mesh(
    new T3.TorusGeometry(1.75, 0.022, 8, 90).rotateX(Math.PI / 2),
    new T3.MeshBasicMaterial({ color: hot("#ffc83a", 2.2), transparent: true, depthWrite: false })
  );
  function build() {
    world = Tarn.buildWorld(scene);
    world.environment(renderer);
    sparks = makeSparks();
    balloon = Tarn.makeBalloon();
    scene.add(balloon.group, balloon.rope, balloon.hook);
    recordLine.visible = false;
    scene.add(recordLine);
    // Ramme som viser hvor pakken lander
    const tex = Tarn.canvasTexture(128, (c, s) => {
      c.clearRect(0, 0, s, s);
      c.fillStyle = "rgba(255,255,255,.22)";
      c.fillRect(2, 2, s - 4, s - 4);
      c.strokeStyle = "#fff";
      c.lineWidth = 7;
      c.strokeRect(5, 5, s - 10, s - 10);
    });
    guide = new T3.Mesh(new T3.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, fog: false }));
    guide.renderOrder = 4;
    scene.add(guide);
    ring = new T3.Mesh(new T3.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ color: GOLD, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, side: T3.DoubleSide, fog: false }));
    demo();
    setLevel(0);
    update(0.016);
    render();
    box.classList.add("klar");
    const btn = $("start");
    btn.disabled = false;
    btn.textContent = "Spill";
  }

  $("start").addEventListener("click", start);
  $("tarn-stopp").addEventListener("click", pause);
  $("tarn-fortsett").addEventListener("click", resume);
  $("tarn-avslutt").addEventListener("click", toMenu);
  $("tarn-stor").addEventListener("click", () => (box.classList.contains("full") ? leaveFull() : enterFull()));
  let sounding = M.storageGet("lyd:" + GAME, true);
  const soundBtn = $("tarn-lyd");
  const showSound = () => {
    soundBtn.textContent = sounding ? "🔊" : "🔇";
    soundBtn.setAttribute("aria-label", sounding ? "Slå av lyd" : "Slå på lyd");
    sound.toggle(sounding);
  };
  soundBtn.addEventListener("click", () => { sounding = !sounding; M.storageSet("lyd:" + GAME, sounding); showSound(); });
  showSound();

  $("tarn-trykk").addEventListener("pointerdown", (e) => { e.preventDefault(); drop(); });
  $("tarn-trykk").addEventListener("contextmenu", (e) => e.preventDefault());
  window.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open]") || e.repeat) return;
    if (e.key === "Escape" || e.key === "p") { if (state === "spill") pause(); else if (state === "pause") resume(); return; }
    if ((e.code === "Space" || e.key === "ArrowDown") && state === "spill") { e.preventDefault(); drop(); }
  });
  // Mellomrom skal slippe pakken, ikke trykke på en knapp som har fokus
  window.addEventListener("keyup", (e) => { if (e.code === "Space" && state === "spill") e.preventDefault(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  if (window.IntersectionObserver) new IntersectionObserver((e) => { onScreen = e[0].isIntersecting; }).observe(box);

  // Til testing: styr spillet fra konsollen
  Tarn.debug = { get tower() { return tower; }, get next() { return next; }, get state() { return state; }, get peak() { return peak; }, get level() { return level; }, update, render, drop, setLevel, renderer, scene, camera, view, world: () => world };

  setTimeout(() => {
    build();
    last = performance.now();
    if (!/[?&]stille/.test(location.search)) requestAnimationFrame(frame);
  }, 30);
})();
