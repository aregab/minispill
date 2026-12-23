/* Pepperkakerace – kjør pepperkakebilen to runder gjennom godteriland på kortest mulig tid. */
(function () {
  "use strict";
  const M = window.Minispill;
  const T3 = window.THREE;
  const Race = window.PepperkakeRace;
  const { track, items, sound } = Race;
  const GAME = "race";
  const LAPS = 2;
  const STEP = 1 / 120; // fast tidssteg, så bilen kjører likt på alle maskiner
  const TOP_SPEED = 45;
  const BOOST_SPEED = 62;
  const SWEETS_FOR_BOOST = 8;
  const GRAVITY = 26;

  const $ = (id) => document.getElementById(id);
  const box = $("race");
  const canvas = $("brett");
  const listEl = $("hs-list");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = window.matchMedia("(pointer: coarse)").matches;

  M.renderList(listEl, GAME);
  let best = M.storageGet("best:" + GAME, 0);
  const showBest = () => { $("beste").textContent = best ? M.Highscore.format(GAME, best) : "–"; };
  showBest();

  let renderer;
  try {
    renderer = new T3.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  } catch (e) {
    $("race-meny").innerHTML = "<p>Nettleseren din støtter ikke 3D-grafikk (WebGL). Prøv en annen nettleser eller oppdater den du har.</p>";
    return;
  }

  // ---------- Scene ----------
  const scene = new T3.Scene();
  const camera = new T3.PerspectiveCamera(65, 1, 0.3, 1100);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T3.PCFShadowMap;
  renderer.toneMapping = T3.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  let world, composer, bloom, finish, sweetMesh, sparks;
  const cars = [];
  const RIVALS = [
    { color: "#1ea45a", trim: "#ffd23f", pace: 0.985, lane: -3 },
    { color: "#2f7be0", trim: "#ffffff", pace: 0.96, lane: 3 },
    { color: "#8c46d8", trim: "#ff8fc0", pace: 0.935, lane: -1 },
  ];

  function buildScene() {
    world = Race.buildWorld(scene);
    world.environment(renderer);
    [{ color: "#e01535", trim: "#3ddc97" }].concat(RIVALS).forEach((c, i) => {
      const model = Race.makeCar(c.color, c.trim);
      scene.add(model.group);
      cars.push({ model, player: i === 0, conf: c, s0: track.makeSample() });
    });
    const head = new T3.SpotLight("#ffe2ad", 130, 60, 0.5, 0.7, 1.7);
    head.position.set(0, 1.5, 1.6);
    head.target.position.set(0, -0.4, 22);
    cars[0].model.group.add(head, head.target);

    // Godteri: innpakkede karameller som snurrer
    const candy = Race.merge([
      Race.part(new T3.SphereGeometry(0.55, 14, 10), "#ffffff", { s: [1, 0.85, 0.85] }),
      Race.part(new T3.ConeGeometry(0.4, 0.55, 10, 1, true), "#ffffff", { p: [0.72, 0, 0], r: [0, 0, Math.PI / 2] }),
      Race.part(new T3.ConeGeometry(0.4, 0.55, 10, 1, true), "#ffffff", { p: [-0.72, 0, 0], r: [0, 0, -Math.PI / 2] }),
    ]);
    sweetMesh = new T3.InstancedMesh(candy, new T3.MeshStandardMaterial({
      vertexColors: true, roughness: 0.2, emissive: "#ffffff", emissiveIntensity: 0.12, side: T3.DoubleSide,
    }), items.sweets.length);
    sweetMesh.frustumCulled = false;
    items.sweets.forEach((s, i) => sweetMesh.setColorAt(i, new T3.Color(["#ff2f5f", "#ffc21a", "#25d98a", "#35b6ff", "#c05bff"][i % 5])));
    scene.add(sweetMesh);

    // Kullbiter
    const lump = new T3.SphereGeometry(1, 7, 5).toNonIndexed();
    const lp = lump.attributes.position;
    const v = new T3.Vector3();
    for (let i = 0; i < lp.count; i++) {
      v.fromBufferAttribute(lp, i);
      const k = 0.82 + 0.3 * Math.abs(Math.sin(Math.round(v.x * 50) * 1.7 + Math.round(v.y * 50) * 2.3 + Math.round(v.z * 50) * 3.1));
      lp.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k);
    }
    lump.computeVertexNormals();
    const coal = new T3.InstancedMesh(lump, new T3.MeshStandardMaterial({ color: "#1b1820", roughness: 0.35, flatShading: true, emissive: "#ff3a10", emissiveIntensity: 0.07 }), items.coal.length);
    const o = new T3.Object3D();
    items.coal.forEach((c, i) => {
      track.point(c.s, c.d, 0.55, o.position);
      o.rotation.set(i, i * 2, 0);
      o.updateMatrix();
      coal.setMatrixAt(i, o.matrix);
    });
    coal.castShadow = true;
    coal.frustumCulled = false;
    scene.add(coal);

    sparks = makeSparks();
  }

  // Partikler: melis fra hjulene, turbogløder og godteridryss
  function makeSparks() {
    const N = 420;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 4), size = new Float32Array(N);
    const vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), grav = new Float32Array(N);
    const g = new T3.BufferGeometry();
    g.setAttribute("position", new T3.BufferAttribute(pos, 3));
    g.setAttribute("tint", new T3.BufferAttribute(col, 4));
    g.setAttribute("size", new T3.BufferAttribute(size, 1));
    const uniforms = { map: { value: Race.tex.glow() }, px: { value: 600 } };
    const pt = new T3.Points(g, new T3.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: T3.AdditiveBlending,
      vertexShader: "attribute vec4 tint; attribute float size; uniform float px; varying vec4 c; void main(){ c = tint; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(size * px / max(-m.z, .5), 220.); }",
      fragmentShader: "uniform sampler2D map; varying vec4 c; void main(){ gl_FragColor = vec4(c.rgb, c.a * texture2D(map, gl_PointCoord).a); }",
    }));
    pt.frustumCulled = false;
    scene.add(pt);
    let next = 0;
    return {
      uniforms,
      emit(p, vx, vy, vz, color, sz, sec, gr) {
        const i = next;
        next = (next + 1) % N;
        p.toArray(pos, i * 3);
        vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
        col[i * 4] = color[0]; col[i * 4 + 1] = color[1]; col[i * 4 + 2] = color[2];
        size[i] = sz; life[i] = max[i] = sec; grav[i] = gr;
      },
      update(dt) {
        for (let i = 0; i < N; i++) {
          if (life[i] <= 0) { col[i * 4 + 3] = 0; continue; }
          life[i] -= dt;
          vel[i * 3 + 1] -= grav[i] * dt;
          for (let j = 0; j < 3; j++) pos[i * 3 + j] += vel[i * 3 + j] * dt;
          col[i * 4 + 3] = Math.max(0, life[i] / max[i]) * 0.8;
        }
        g.attributes.position.needsUpdate = g.attributes.tint.needsUpdate = g.attributes.size.needsUpdate = true;
      },
    };
  }
  const spread = (n) => (Math.random() - 0.5) * n;

  // ---------- Kvalitet: senkes av seg selv på maskiner som ikke henger med ----------
  const LEVELS = [
    { dpr: 2, bloom: true, samples: 4 },
    { dpr: 1.5, bloom: true, samples: 2 },
    { dpr: 1.15, bloom: true, samples: 0 },
    { dpr: 1, bloom: false, samples: 0 },
  ];
  let level = 0;
  let width = 0, height = 0;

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
      bloom = new T3.UnrealBloomPass(new T3.Vector2(4, 4), 0.24, 0.45, 1.1);
      composer.addPass(bloom);
      composer.addPass(new T3.OutputPass());
      finish = new T3.ShaderPass({
        uniforms: { tDiffuse: { value: null }, rush: { value: 0 } },
        vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        // Fartsuskarphet mot kantene under turbo, og en svak mørk ramme
        fragmentShader: `uniform sampler2D tDiffuse; uniform float rush; varying vec2 v;
          void main(){ vec2 c = v - vec2(.5, .45); float d = dot(c, c); vec3 col = texture2D(tDiffuse, v).rgb;
            if (rush > .02) { for (int i = 1; i < 7; i++) col += texture2D(tDiffuse, v - c * d * rush * float(i) * .07).rgb; col /= 7.; }
            // Litt mer farge og kontrast
            col = mix(vec3(dot(col, vec3(.3, .59, .11))), col, 1.16);
            col = (col - .5) * 1.16 + .465;
            gl_FragColor = vec4(col * (1. - d * .7), 1.); }`,
      });
      composer.addPass(finish);
    }
    width = 0; // tving ny størrelse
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
      // Gløden er uskarp uansett, så den regnes ut i halv størrelse
      bloom.setSize((w * renderer.getPixelRatio()) / 2, (h * renderer.getPixelRatio()) / 2);
    }
    camera.aspect = w / h;
  }

  // ---------- Tilstand ----------
  let state = "menu"; // menu, count, running, paused, over
  let before = "running"; // hva pausen avbrøt
  let time = 0; // løpstid i sekunder
  let clock = 0; // går hele tiden, til animasjoner
  let countdown = 0;
  let sweets = 0;
  let shake = 0;
  let zoom = 0;
  let input = 0;
  let braking = false;
  let lastLapShown = 0;
  const camDir = new T3.Vector3(0, 0, 1);

  function placeCars() {
    const grid = [[-20, 2.6], [-8, -2.6], [-12, 2.6], [-16, -2.6]];
    cars.forEach((c, i) => {
      Object.assign(c, {
        s: grid[i][0], d: grid[i][1], v: 0, h: 0, m: 0, steer: 0, boost: 0, spin: 0, hitCool: 0,
        vy: 0, air: false, airTime: 0, y: 0, ground: 0, roll: 0, squash: 0, done: false, wobble: i * 2.1,
      });
      c.ground = groundAt(c);
      c.y = c.ground;
    });
    items.sweets.forEach((s) => { s.taken = -1; });
    sweets = 0;
    time = 0;
    lastLapShown = 0;
    camDir.copy(track.sample(cars[0].s, cars[0].s0).tan);
    updateHud(true);
  }

  const gs = track.makeSample();
  function groundAt(c) {
    track.sample(c.s, gs);
    return gs.pos.y + gs.right.y * c.d + track.rampHeight(c.s);
  }

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ---------- Kjørefysikk ----------
  // h er hvor bilen peker og m hvor den faktisk glir, begge i forhold til veien.
  function drive(c, steer, brake, dt) {
    c.steer += (steer - c.steer) * Math.min(1, dt * 9);
    c.boost = Math.max(0, c.boost - dt);
    c.hitCool = Math.max(0, c.hitCool - dt);
    c.spin = Math.max(0, c.spin - dt);
    const pace = c.player ? 1 : c.pace;
    const snow = Math.abs(c.d) > track.HALF + 0.9 && !c.air;
    let top = c.boost > 0 ? BOOST_SPEED : TOP_SPEED * pace;
    if (snow) top *= 0.6;
    if (brake) top = Math.min(top, 14);
    if (c.spin > 0) top = 16;
    if (c.v < top) c.v += (c.boost > 0 ? 55 : 24) * (1 - (c.v / top) * 0.72) * dt;
    else c.v += (top - c.v) * Math.min(1, dt * (brake ? 2.6 : snow ? 2.2 : 1.3));

    const grip = c.air ? 0.4 : 1;
    const yaw = c.steer * 1.75 * Math.min(1, c.v / 14) * (1 - (0.2 * c.v) / BOOST_SPEED) * grip;
    const k = gs0(c).k;
    const ds = (c.v * Math.cos(c.m)) / Math.max(0.35, 1 - c.d * k) * dt;
    // Veien hjelper til litt i svingene, så også de minste klarer seg
    const help = 0.42;
    c.h += yaw * dt - k * ds * (1 - help);
    c.m -= k * ds * (1 - help);
    c.h -= c.h * (1 - Math.min(1, Math.abs(c.steer))) * 1.8 * dt;
    c.h = clamp(c.h, -1, 1);
    c.m += (c.h - c.m) * Math.min(1, dt * (c.air ? 0.5 : c.boost > 0 ? 6 : 5));
    const slip = Math.abs(c.h - c.m);
    if (!c.air) c.v -= c.v * slip * 0.35 * dt;
    c.slip = slip;
    c.s += ds;
    c.d += c.v * Math.sin(c.m) * dt;

    // Gjerdet
    if (Math.abs(c.d) > track.LIMIT) {
      const side = Math.sign(c.d);
      const into = Math.max(0, Math.sin(c.m) * side);
      c.d = side * track.LIMIT;
      if (into > 0.05) {
        c.v *= 1 - into * 0.55;
        c.m = -c.m * 0.35;
        c.h *= 0.4;
        if (c.player && c.hitCool <= 0) {
          sound.play("wall");
          shake = Math.max(shake, 0.25 + into);
          c.hitCool = 0.3;
          burst(c, 10, [1, 1, 1.2]);
        }
      }
    }

    // Høyde: bilen letter når bakken forsvinner fortere enn den faller
    const g = groundAt(c);
    const gv = (g - c.ground) / dt;
    c.ground = g;
    if (!c.air && c.vy - gv > 2.2) { c.air = true; c.airTime = 0; }
    if (c.air) {
      c.vy -= GRAVITY * dt;
      c.y += c.vy * dt;
      c.airTime += dt;
      if (c.y <= g) {
        c.air = false;
        if (c.airTime > 0.25) {
          c.squash = 1;
          if (c.player) { sound.play("land"); shake = Math.max(shake, 0.35); burst(c, 16, [1, 0.95, 1.1]); }
        }
      }
    }
    if (!c.air) { c.y = g; c.vy = gv; }
    c.squash = Math.max(0, c.squash - dt * 3.5);
  }
  function gs0(c) {
    return track.sample(c.s, c.s0);
  }

  const wp = new T3.Vector3();
  function burst(c, n, color) {
    for (let i = 0; i < n; i++) {
      wp.copy(c.model.group.position);
      wp.y += 0.4;
      sparks.emit(wp, spread(9), 2 + Math.random() * 5, spread(9), color, 0.5 + Math.random() * 0.4, 0.5 + Math.random() * 0.4, 9);
    }
  }

  function gap(a, b) {
    let g = track.mod(a - b);
    if (g > track.length / 2) g -= track.length;
    return g;
  }

  function give(c, sec) {
    c.boost = Math.max(c.boost, sec);
    if (c.player) { sound.play("boost"); }
  }

  function touchItems(c) {
    if (!c.air) {
      for (const p of items.pads) {
        const g = gap(c.s, p.s);
        if (g > 0 && g < 6 && Math.abs(c.d - p.d) < p.half + 0.7 && c.boost < 0.7) give(c, c.player ? 1.25 : 0.8);
      }
    }
    if (!c.player) return;
    const high = c.y - c.ground;
    items.sweets.forEach((s) => {
      if (s.taken >= 0 && time - s.taken < 12) return;
      if (Math.abs(gap(c.s, s.s)) < 2.4 && Math.abs(c.d - s.d) < 1.75 && high < 2) {
        s.taken = time;
        sweets++;
        sound.play("sweet");
        burst(c, 5, [1.4, 1, 0.4]);
        if (sweets >= SWEETS_FOR_BOOST) { sweets = 0; give(c, 1.7); say("Sukkersjokk!"); }
      }
    });
    if (c.hitCool <= 0 && high < 1) {
      for (const k of items.coal) {
        if (Math.abs(gap(c.s, k.s)) < 2.3 && Math.abs(c.d - k.d) < 1.7) {
          c.spin = 0.75;
          c.hitCool = 1.4;
          c.boost = 0;
          c.v *= 0.5;
          shake = 0.9;
          sound.play("crash");
          burst(c, 22, [1.6, 0.5, 0.15]);
          if (navigator.vibrate) navigator.vibrate(60);
          break;
        }
      }
    }
  }

  // Motstanderne følger en myk linje, svinger unna kull og andre biler.
  const ahead = track.makeSample();
  function autopilot(c, skill) {
    track.sample(c.s + 14, ahead);
    let target = c.conf.lane === undefined ? 0 : c.conf.lane + Math.sin(c.s * 0.012 + c.wobble) * 2;
    target += clamp(ahead.k * 160, -3.5, 3.5);
    for (const k of items.coal) {
      const g = gap(k.s, c.s);
      if (g > 0 && g < 34 && Math.abs(k.d - target) < 3) target = k.d + (target >= k.d ? 3.2 : -3.2);
    }
    for (const other of cars) {
      if (other === c) continue;
      const g = gap(other.s, c.s);
      if (g > 0 && g < 13 && other.v < c.v + 1 && Math.abs(other.d - target) < 2.4) target = other.d + (other.d > 0 ? -2.9 : 2.9);
    }
    target = clamp(target, -5.8, 5.8);
    const want = clamp((target - c.d) * 0.075, -0.4, 0.4);
    const feed = (ahead.k * c.v * 0.58) / 1.4;
    return clamp(feed + (want - c.h) * 3 * skill, -1, 1);
  }

  function bump() {
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const g = gap(a.s, b.s), x = a.d - b.d;
      if (Math.abs(g) > 4 || Math.abs(x) > 2.15 || Math.abs(a.y - b.y) > 1.4) continue;
      if (Math.abs(x) > 1.4 || Math.abs(g) < 1.5) {
        const push = (2.15 - Math.abs(x)) * 0.5 * (x >= 0 ? 1 : -1);
        a.d += push;
        b.d -= push;
      } else {
        const back = g < 0 ? a : b, front = g < 0 ? b : a;
        const over = back.v - front.v;
        if (over > 0) {
          front.v += over * 0.6;
          back.v -= over * 0.5;
          if (over > 5 && (back.player || front.player)) { sound.play("wall"); shake = Math.max(shake, 0.3); }
        }
        const fix = (4 - Math.abs(g)) * 0.5;
        back.s -= fix;
        front.s += fix;
      }
    }
  }

  function step(dt) {
    const racing = state === "running" || state === "menu" || state === "over";
    if (!racing) return;
    if (state === "running") time += dt;
    const me = cars[0];
    cars.forEach((c) => {
      let steer;
      let brake = false;
      if (c.player && state === "running") {
        steer = input;
        brake = braking;
      } else {
        steer = autopilot(c, 1);
        // Litt drahjelp: motstandere langt bak gir mer gass, og de langt foran slipper litt opp
        if (!c.player) c.pace = c.conf.pace + clamp((me.s - c.s) / 900, -0.05, 0.05);
      }
      drive(c, steer, brake, dt);
      touchItems(c);
    });
    bump();
    if (state === "running" && me.s >= LAPS * track.length) {
      // Nøyaktig tidspunkt for passering, ikke bare nærmeste steg
      win(time - (me.s - LAPS * track.length) / Math.max(1, me.v));
    }
  }

  const place = () => 1 + cars.filter((c) => !c.player && c.s > cars[0].s).length;

  function win(seconds) {
    const ms = Math.round(seconds * 1000);
    const pos = place();
    state = "over";
    sound.play("finish");
    $("race-tid").textContent = M.Highscore.format(GAME, ms);
    say(pos === 1 ? "Du vant!" : pos + ". plass!");
    for (let i = 0; i < 5; i++) burst(cars[0], 14, [[2, 0.4, 0.5], [2, 1.5, 0.3], [0.4, 1.8, 0.8]][i % 3]);
    const record = !best || ms < best;
    if (record) {
      best = ms;
      M.storageSet("best:" + GAME, best);
      showBest();
    }
    const mine = ++run;
    setTimeout(() => {
      if (mine !== run) return;
      sound.stop();
      leaveFull();
      M.showResult({
        game: GAME, score: ms, listEl, onAgain: start,
        onSaved: () => listEl.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" }),
        title: pos === 1 ? "Du vant løpet!" : "Du kom på " + pos + ". plass",
        text: record ? "Ny personlig rekord på " + LAPS + " runder!" : "Tiden din på " + LAPS + " runder:",
      });
      box.classList.remove("i-gang");
      $("start").textContent = "Kjør igjen";
      $("race-meny").hidden = false;
    }, 2600);
  }

  // ---------- Bilder på skjermen ----------
  const mat = new T3.Matrix4();
  const q = new T3.Quaternion();
  const fw = new T3.Vector3(), rt = new T3.Vector3(), upv = new T3.Vector3(), left = new T3.Vector3();
  const s2 = track.makeSample();

  function poseCar(c, dt) {
    const g = c.model.group;
    track.sample(c.s, s2);
    const spin = c.spin > 0 ? (c.spin / 0.75) * Math.PI * 2 : 0;
    const a = c.h + spin;
    fw.copy(s2.tan).multiplyScalar(Math.cos(a)).addScaledVector(s2.right, Math.sin(a));
    const inRamp = track.rampHeight(c.s) > 0;
    const pitch = c.air ? clamp(c.vy * 0.018, -0.3, 0.25) : inRamp ? 0.2 : 0;
    c.pitch = (c.pitch || 0) + (pitch - (c.pitch || 0)) * Math.min(1, dt * 9);
    fw.addScaledVector(s2.up, Math.sin(c.pitch)).normalize();
    left.crossVectors(s2.up, fw).normalize();
    upv.crossVectors(fw, left);
    mat.makeBasis(left, upv, fw);
    q.setFromRotationMatrix(mat);
    g.quaternion.copy(q);
    g.position.copy(s2.pos).addScaledVector(s2.right, c.d);
    g.position.y = c.y;
    c.roll += (clamp(c.steer * 0.13 + (c.h - c.m) * 0.25, -0.22, 0.22) - c.roll) * Math.min(1, dt * 8);
    const sq = Math.sin(c.squash * Math.PI) * 0.16;
    c.model.tilt.rotation.z = c.roll;
    c.model.tilt.position.y = Math.sin(clock * 38 + c.wobble) * 0.012 - sq * 0.4;
    c.model.tilt.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.3);
    c.model.wheels.forEach((w) => {
      w.spin.rotation.x += (c.v / 0.47) * dt;
      if (w.front) w.steer.rotation.y = -c.steer * 0.42;
    });
  }

  function trails(c) {
    const g = c.model.group;
    fw.set(0, 0, 1).applyQuaternion(g.quaternion);
    rt.set(-1, 0, 0).applyQuaternion(g.quaternion);
    if (!c.air && c.v > 12 && (c.slip > 0.13 || Math.abs(c.d) > track.HALF + 0.9)) {
      for (const x of [-0.9, 0.9]) {
        wp.copy(g.position).addScaledVector(rt, x).addScaledVector(fw, -1.4);
        wp.y += 0.2;
        sparks.emit(wp, spread(2) + fw.x * c.v * 0.3, 1 + Math.random() * 2, spread(2) + fw.z * c.v * 0.3, [0.55, 0.5, 0.62], 1 + Math.random() * 0.7, 0.5, 1);
      }
    }
    if (c.boost > 0) {
      for (const x of [-0.42, 0.42]) {
        wp.copy(g.position).addScaledVector(rt, x).addScaledVector(fw, -2.4);
        wp.y += 0.65;
        const hot = Math.random();
        sparks.emit(wp, fw.x * c.v * 0.72 + spread(2), spread(2), fw.z * c.v * 0.72 + spread(2), [0.2, 0.03 + hot * 0.07, 0.02 + (1 - hot) * 0.09], 0.28 + Math.random() * 0.24, 0.16, 0);
      }
    }
  }

  const look = new T3.Vector3();
  function moveCamera(dt) {
    const c = cars[0];
    const g = c.model.group.position;
    const portrait = clamp((1.15 - camera.aspect) / 0.6, 0, 1);
    track.sample(c.s, s2);
    fw.copy(s2.tan).multiplyScalar(Math.cos(c.h * 0.45)).addScaledVector(s2.right, Math.sin(c.h * 0.45));
    if (state === "menu" || state === "over") {
      // Rolig kameratur rundt bilen
      const a = state === "over" ? 2.6 + Math.sin(clock * 0.3) * 0.5 : Math.sin(clock * 0.16) * 1.25 + 2.75;
      const r = 9 + portrait * 3 + Math.sin(clock * 0.23) * 1.5;
      camDir.lerp(fw, Math.min(1, dt * 3)).normalize();
      const x = Math.cos(a), y = Math.sin(a);
      camera.position.set(g.x + (camDir.x * -x + camDir.z * y) * r, g.y + 3 + Math.sin(clock * 0.19) * 1, g.z + (camDir.z * -x - camDir.x * y) * r);
      const lim = Race.groundInfo(camera.position.x, camera.position.z).y + 1.6;
      camera.position.y = Math.max(camera.position.y, lim);
      look.set(g.x, g.y + 1.4 + portrait, g.z);
      camera.fov = 55 + portrait * 12;
    } else {
      camDir.lerp(fw, 1 - Math.exp(-dt * 7)).normalize();
      const intro = state === "count" ? clamp((countdown - 1.2) / 2.3, 0, 1) : 0;
      const e = intro * intro;
      const dist = 7.4 + portrait * 1.6 - zoom * 0.9 + e * 16;
      const high = 3.5 + portrait * 1.1 + e * 9;
      camera.position.copy(g).addScaledVector(camDir, -dist);
      camera.position.y = g.y - camDir.y * 0 + high;
      if (!calm && shake > 0) {
        camera.position.x += spread(shake * 0.7);
        camera.position.y += spread(shake * 0.7);
      }
      look.copy(g).addScaledVector(camDir, 9);
      look.y += 1.5;
      zoom += ((c.boost > 0 ? 1 : 0) - zoom) * Math.min(1, dt * 4);
      camera.fov = 62 + portrait * 13 + (calm ? 0 : zoom * 13 + (c.v / TOP_SPEED) * 4);
    }
    shake = Math.max(0, shake - dt * 2.4);
    // En motstander som ligger rett foran kameraet ville ha dekket hele bildet
    cars.forEach((r) => { r.model.group.visible = r.player || r.model.group.position.distanceTo(camera.position) > 5.5; });
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    sparks.uniforms.px.value = (height * renderer.getPixelRatio() * 0.6) / Math.tan((camera.fov * Math.PI) / 360);
  }

  const so = new T3.Object3D();
  function poseSweets() {
    items.sweets.forEach((s, i) => {
      track.point(s.s, s.d, 1.05 + Math.sin(clock * 3 + i) * 0.14 + track.rampHeight(s.s), so.position);
      so.rotation.set(0.35, clock * 2.4 + i * 0.5, 0);
      so.scale.setScalar(s.taken >= 0 && time - s.taken < 12 ? 0 : 1);
      so.updateMatrix();
      sweetMesh.setMatrixAt(i, so.matrix);
    });
    sweetMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------- Tekst over spillet ----------
  const map = $("race-kart").getContext("2d");
  const bounds = track.pts.reduce((b, p) => [Math.min(b[0], p.x), Math.max(b[1], p.x), Math.min(b[2], p.z), Math.max(b[3], p.z)], [1e9, -1e9, 1e9, -1e9]);
  const mapScale = 168 / Math.max(bounds[1] - bounds[0], bounds[3] - bounds[2]);
  const mx = (x) => 100 - (x - (bounds[0] + bounds[1]) / 2) * mapScale;
  const my = (z) => 100 - (z - (bounds[2] + bounds[3]) / 2) * mapScale;
  function drawMap() {
    map.clearRect(0, 0, 200, 200);
    map.beginPath();
    for (let i = 0; i < track.N; i += 8) map.lineTo(mx(track.pts[i].x), my(track.pts[i].z));
    map.closePath();
    map.lineJoin = "round";
    map.strokeStyle = "rgba(20,8,40,.65)";
    map.lineWidth = 13;
    map.stroke();
    map.strokeStyle = "#ff9ec6";
    map.lineWidth = 6;
    map.stroke();
    for (let i = cars.length - 1; i >= 0; i--) {
      const p = cars[i].model.group.position;
      map.beginPath();
      map.arc(mx(p.x), my(p.z), i ? 7 : 10, 0, 7);
      map.fillStyle = cars[i].conf.color;
      map.fill();
      map.lineWidth = 3;
      map.strokeStyle = "#fff";
      map.stroke();
    }
  }

  let sayTimer;
  function say(text) {
    const el = $("race-rop");
    el.textContent = text;
    el.classList.remove("vis");
    void el.offsetWidth; // start animasjonen på nytt
    el.classList.add("vis");
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => el.classList.remove("vis"), 1400);
  }

  const dots = $("race-sukker");
  dots.innerHTML = "<i></i>".repeat(SWEETS_FOR_BOOST);
  let hudTick = 0;
  function updateHud(force) {
    if (state === "running" || force) $("race-tid").textContent = M.Highscore.format(GAME, Math.round(time * 1000));
    if (!force && hudTick++ % 4) return;
    const c = cars[0];
    const lap = clamp(Math.floor(c.s / track.length) + 1, 1, LAPS);
    $("race-plass").textContent = place() + ".";
    $("race-runde").textContent = lap + "/" + LAPS;
    $("race-fart").textContent = Math.round(c.v * 3.6);
    [].forEach.call(dots.children, (el, i) => el.classList.toggle("pa", i < sweets || c.boost > 0));
    if (state === "running" && lap > 1 && lastLapShown < lap) {
      lastLapShown = lap;
      say(lap === LAPS ? "Siste runde!" : "Runde " + lap);
    }
    drawMap();
  }

  // ---------- Løkka ----------
  let last = 0, acc = 0, slow = 0, frames = 0, spent = 0;
  let slowBefore = 0, tuned = false; // til den automatiske kvaliteten
  let run = 0;
  let visible = true;

  function render() {
    resize();
    if (composer) {
      finish.uniforms.rush.value = calm ? 0 : zoom * (state === "running" ? 1 : 0);
      composer.render();
    } else renderer.render(scene, camera);
  }

  function advance(dt) {
    clock += dt;
    if (state === "count") {
      const was = Math.ceil(countdown);
      countdown -= dt;
      const now = Math.ceil(countdown);
      if (now !== was && now > 0 && now <= 3) { say(String(now)); sound.play("count"); }
      if (countdown <= 0) { state = "running"; say("Kjør!"); sound.play("go"); }
    }
    acc = Math.min(acc + dt, 0.1);
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    cars.forEach((c) => { poseCar(c, dt); trails(c); });
    sparks.update(dt);
    poseSweets();
    moveCamera(dt);
    const c = cars[0];
    world.update(clock, c.model.group.position, camera, height * renderer.getPixelRatio());
    if (state !== "menu") { sound.engine(c.v, c.boost > 0 ? 1 : 0, c.air); updateHud(); }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const ms = now - last;
    last = now;
    if (state === "paused" || document.hidden || !visible) { frames = spent = 0; return; }
    if (ms > 500) return; // kom nettopp tilbake til siden
    advance(Math.min(ms / 1000, 0.1));
    render();
    measure(ms);
  }

  // Måler farten over 45 bilder om gangen, og senker kvaliteten hvis det går for tregt.
  // Hjelper det ikke (som i strømsparing på iPhone, der alt er låst til 30 bilder i sekundet),
  // settes den tilbake.
  function measure(ms) {
    frames++;
    spent += ms;
    if (tuned || frames < 45) return;
    const mean = spent / frames;
    frames = spent = 0;
    slow = mean > 23 ? slow + 1 : 0;
    if (slow < 2) {
      if (!slow) slowBefore = 0;
      return;
    }
    slow = 0;
    if (slowBefore && mean > slowBefore * 0.92 && mean < 36) {
      setLevel(level - 1);
      tuned = true;
    } else if (level < LEVELS.length - 1) {
      slowBefore = mean;
      setLevel(level + 1);
    }
  }

  // ---------- Start, pause og fullskjerm ----------
  function enterFull() {
    document.documentElement.classList.add("race-lås");
    box.classList.add("full");
  }
  function leaveFull() {
    document.documentElement.classList.remove("race-lås");
    box.classList.remove("full");
  }

  let soundOn = M.storageGet("race-lyd", true);
  function showSound() {
    $("race-lyd").textContent = soundOn ? "🔊" : "🔇";
    $("race-lyd").setAttribute("aria-label", soundOn ? "Slå av lyd" : "Slå på lyd");
  }
  showSound();

  function start() {
    run++;
    if (touch) enterFull();
    $("race-meny").hidden = true;
    box.classList.add("i-gang");
    released();
    state = "count";
    countdown = 3.6;
    placeCars();
    sound.start(soundOn);
    canvas.focus({ preventScroll: true });
  }
  function pause() {
    if (state !== "running" && state !== "count") return;
    before = state;
    state = "paused";
    released();
    sound.stop();
    $("race-pause").hidden = false;
  }
  function resume() {
    $("race-pause").hidden = true;
    state = before;
    sound.start(soundOn);
  }
  function quit() {
    run++;
    $("race-pause").hidden = true;
    $("race-meny").hidden = false;
    box.classList.remove("i-gang");
    leaveFull();
    sound.stop();
    placeCars();
    state = "menu";
  }

  $("start").addEventListener("click", start);
  $("race-fortsett").addEventListener("click", resume);
  $("race-avslutt").addEventListener("click", quit);
  $("race-stopp").addEventListener("click", pause);
  $("race-stor").addEventListener("click", () => (box.classList.contains("full") ? leaveFull() : enterFull()));
  $("race-lyd").addEventListener("click", () => {
    soundOn = !soundOn;
    M.storageSet("race-lyd", soundOn);
    showSound();
    if (soundOn && state !== "menu" && state !== "paused") sound.start(true);
    else sound.stop();
  });

  // ---------- Styring ----------
  const keys = {};
  const fingers = new Map(); // finger -> -1 (venstre) eller 1 (høyre)
  function readInput() {
    const sides = Array.from(fingers.values());
    const l = keys.left || sides.includes(-1), r = keys.right || sides.includes(1);
    input = (r ? 1 : 0) - (l ? 1 : 0);
    braking = !!keys.down || (sides.includes(-1) && sides.includes(1));
    $("race-v").classList.toggle("trykt", !!l);
    $("race-h").classList.toggle("trykt", !!r);
  }
  function released() {
    fingers.clear();
    keys.left = keys.right = keys.down = false;
    readInput();
  }
  const KEYS = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowDown: "down", s: "down", S: "down", " ": "down" };
  document.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open]")) return;
    const playing = state === "running" || state === "count";
    if ((e.key === "Escape" || e.key === "p" || e.key === "P") && !e.repeat) {
      if (playing) pause();
      else if (state === "paused") resume();
    } else if (playing && (KEYS[e.key] || e.key === "ArrowUp")) {
      e.preventDefault();
      if (KEYS[e.key]) keys[KEYS[e.key]] = true;
      readInput();
    }
  });
  document.addEventListener("keyup", (e) => {
    if (KEYS[e.key]) { keys[KEYS[e.key]] = false; readInput(); }
  });
  const zone = $("race-styr");
  const side = (e) => {
    const b = zone.getBoundingClientRect();
    return e.clientX < b.left + b.width / 2 ? -1 : 1;
  };
  zone.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    zone.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, side(e));
    readInput();
  });
  zone.addEventListener("pointermove", (e) => {
    if (fingers.has(e.pointerId)) { fingers.set(e.pointerId, side(e)); readInput(); }
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((n) => zone.addEventListener(n, (e) => {
    fingers.delete(e.pointerId);
    readInput();
  }));
  // Safari på iPhone zoomer ellers ved raske trykk
  zone.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
  zone.addEventListener("contextmenu", (e) => e.preventDefault());
  window.addEventListener("blur", released);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); pause(); });
  if (window.IntersectionObserver) new IntersectionObserver((en) => { visible = en[en.length - 1].isIntersecting; }).observe(box);

  // La siden vises før verden bygges, det tar et øyeblikk
  $("start").disabled = true;
  setTimeout(() => {
    buildScene();
    setLevel(0);
    placeCars();
    $("start").disabled = false;
    $("start").textContent = "Start løpet";
    box.classList.add("klar");
    // ?debug i adressen: kan styre spillet trinn for trinn når det testes
    if (/[?&]debug/.test(location.search)) {
      window.raceDebug = {
        cars, track, items, renderer, scene, camera, start, step, advance, render, setLevel, autopilot,
        get state() { return state; }, get level() { return level; }, get time() { return time; }, steer(v, b) { input = v; braking = !!b; }, clock(t) { clock = t; },
      };
    } else requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
  }, 60);
})();
