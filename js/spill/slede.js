/* Nissens sledetur – fly sleden over byen, slipp pakkene i pipene som lyser, og styr unna hindringene. */
(function () {
  "use strict";
  const M = window.Minispill;
  const T3 = window.THREE;
  const S = window.Sledetur;
  const { part, merge, tube, branches, bend, BEND, bendUniform, sound, road, whiteUv, bulb } = S;
  const GAME = "slede";
  const LOW = 15.5, HIGH = 33, SIDE = 23; // hvor sleden kan fly
  const RUSH_AT = 6; // så mange treff på rad gir stjerneskudd
  const RUSH_TIME = 6.5;
  const FALL = 60, PUSH = 12; // tyngdekraft og startfart for pakkene

  const $ = (id) => document.getElementById(id);
  const box = $("slede");
  const canvas = $("brett");
  const listEl = $("hs-list");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const spread = (n) => (Math.random() - 0.5) * n;

  M.renderList(listEl, GAME);
  let best = M.storageGet("best:" + GAME, 0);
  const showBest = () => { $("beste").textContent = best ? M.Highscore.format(GAME, best) : "–"; };
  showBest();

  let renderer;
  try {
    renderer = new T3.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  } catch (e) {
    $("slede-meny").innerHTML = "<p>Nettleseren din støtter ikke 3D-grafikk (WebGL). Prøv en annen nettleser eller oppdater den du har.</p>";
    return;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T3.PCFShadowMap;
  renderer.toneMapping = T3.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new T3.Scene();
  const camera = new T3.PerspectiveCamera(62, 1, 0.5, 1200);
  let world, sleigh, sparks, trail, beams, marker, starMesh, giftBox, giftRibbon, glowTex;

  // ---------- Hindringer ----------
  // near(o, x, y, z) gir avstanden fra et punkt til hindringen
  const KINDS = {
    kirke: {
      make() {
        const t = [], l = [];
        const add = (g, c, p, r) => t.push(part(g, c, p, r));
        add(new T3.BoxGeometry(5.2, 17, 5.2), "#e9e6df", [0, 8.5, 0]);
        for (const y of [6, 11.5, 16.8]) add(new T3.BoxGeometry(5.7, 0.4, 5.7), "#c9c4ba", [0, y, 0]);
        add(new T3.ConeGeometry(4.3, 3, 4), "#2f5d50", [0, 18.4, 0], [0, Math.PI / 4, 0]);
        add(new T3.ConeGeometry(2.6, 10.5, 8), "#376b5c", [0, 23.6, 0]);
        add(new T3.ConeGeometry(4.0, 2.2, 4), "#eaf1ff", [0.15, 19.1, 0.15], [0, Math.PI / 4, 0]);
        add(new T3.CylinderGeometry(0.07, 0.07, 2, 5), "#e8b030", [0, 29.6, 0]);
        add(new T3.BoxGeometry(1, 0.14, 0.14), "#e8b030", [0, 29.9, 0]);
        const nave = new T3.Shape([[-4, 0], [4, 0], [4, 6.5], [0, 11], [-4, 6.5]].map((a) => new T3.Vector2(...a)));
        t.push(part(new T3.ExtrudeGeometry(nave, { depth: 14, bevelEnabled: false }), "#e9e6df", [0, 0, -16.5]));
        const sl = Math.atan2(4.5, 4);
        for (const x of [-1, 1]) add(new T3.BoxGeometry(6.7, 0.5, 14.8), "#eaf1ff", [x * 2.25, 9.0, -9.5], [0, 0, -x * sl]);
        for (const z of [-1, 1]) {
          l.push(whiteUv(part(new T3.CircleGeometry(1.25, 24), new T3.Color(2.2, 1.6, 0.8), [0, 14.2, z * 2.68], [0, z > 0 ? 0 : Math.PI, 0])));
          add(new T3.TorusGeometry(1.3, 0.13, 6, 24), "#e8b030", [0, 14.2, z * 2.7]);
          add(new T3.BoxGeometry(0.13, 1.0, 0.08), "#20150c", [0, 14.6, z * 2.76]);
          add(new T3.BoxGeometry(0.75, 0.12, 0.08), "#20150c", [0.3, 14.2, z * 2.76]);
        }
        for (const x of [-1, 1]) {
          l.push(whiteUv(part(new T3.CircleGeometry(1.25, 24), new T3.Color(2.2, 1.6, 0.8), [x * 2.68, 14.2, 0], [0, (x * Math.PI) / 2, 0])));
          for (let i = 0; i < 4; i++) for (const [g, y] of [[new T3.PlaneGeometry(1.1, 2.6), 3.4], [new T3.CircleGeometry(0.55, 12, 0, Math.PI), 4.7]]) l.push(whiteUv(part(g, new T3.Color(2.6, 1.3, 0.4), [x * 4.04, y, -5 - i * 3], [0, (x * Math.PI) / 2, 0])));
        }
        for (let i = 0; i < 40; i++) { const k = i / 40, r = 2.7 * (1 - k); l.push(bulb(1, Math.cos(i * 1.1) * r, 18.6 + k * 10.2, Math.sin(i * 1.1) * r, 0.16)); }
        l.push(bulb(1, 0, 30.9, 0, 0.5));
        return [[t, "trim"], [l, "lit"]];
      },
      place(o, r) { const s = r() < 0.5 ? -1 : 1; o.x = road(o.z) + s * 12; o.y = 0; o.ry = (-s * Math.PI) / 2; o.solids = [[o.x, o.z, 6], [o.x + s * 10, o.z, 9]]; },
      near(o, x, y, z) {
        const dx = Math.abs(x - o.x), dz = Math.abs(z - o.z);
        if (y < 17.5) return Math.hypot(Math.max(0, dx - 2.7), Math.max(0, dz - 2.7));
        return Math.hypot(dx, dz) - Math.max(0, 2.9 * (1 - (y - 17.5) / 13));
      },
    },
    gran: {
      make() {
        const t = [part(new T3.CylinderGeometry(0.9, 1.3, 4, 10), "#4b2e1c", [0, 2, 0])], l = [];
        for (let i = 0; i < 7; i++) {
          const r = 7.6 - i * 1.02, y = 4.8 + i * 3.2;
          t.push(part(branches(r, 5.8, 13, i + 1), i % 2 ? "#17664a" : "#1d7656", [0, y, 0], [0, i * 0.5, 0]));
          t.push(part(branches(r * 0.84, 5, 9, i + 21), "#d6e4ff", [0, y + 0.65, 0], [0, i, 0]));
        }
        for (let i = 0; i < 170; i++) {
          const k = i / 170, y = 2.6 + k * 21.5, layer = Math.min(6, Math.floor((y - 2) / 3.2));
          const r = (7.6 - layer * 1.02) * (1 - (((y - 2) / 3.2) % 1) * 0.5) + 0.12;
          l.push(bulb(i, Math.cos(i * 0.74) * r, y, Math.sin(i * 0.74) * r, 0.25));
        }
        const star = new T3.Shape();
        for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? 0.75 : 1.8; i ? star.lineTo(Math.cos(a) * q, Math.sin(a) * q) : star.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
        l.push(whiteUv(part(new T3.ExtrudeGeometry(star, { depth: 0.4, bevelEnabled: false }), new T3.Color(6, 3.8, 1), [0, 27.8, -0.2])));
        return [[t, "trim"], [l, "lit"]];
      },
      place(o) { o.x = road(o.z); o.y = 0; o.ry = 0; o.solids = [[o.x, o.z, 8]]; },
      near(o, x, y, z) { return Math.hypot(x - o.x, z - o.z) - Math.max(0, 7.6 * (1 - (y - 2) / 27)); },
    },
    ballong: {
      make() {
        const t = [], l = [], N = 16;
        const prof = [[0.75, -5.4], [1.5, -4.6], [3.3, -2.7], [4.7, -0.4], [5, 1.4], [4.5, 3.4], [2.9, 4.9], [0, 5.5]].map((a) => new T3.Vector2(...a));
        for (let i = 0; i < N; i++) t.push(part(new T3.LatheGeometry(new T3.SplineCurve(prof).getPoints(18), 2, (i / N) * Math.PI * 2, (Math.PI * 2) / N), i % 2 ? "#fff3e2" : "#d3152c"));
        t.push(part(new T3.TorusGeometry(4.98, 0.17, 6, 40), "#f0b32c", [0, 1.1, 0], [Math.PI / 2, 0, 0]));
        t.push(part(new T3.BoxGeometry(1.7, 1.2, 1.7), "#8a5a2f", [0, -8.1, 0]), part(new T3.BoxGeometry(1.95, 0.22, 1.95), "#5e3a1c", [0, -7.5, 0]));
        for (const x of [-0.75, 0.75]) for (const z of [-0.75, 0.75]) t.push(part(tube([[x, -7.5, z], [x * 0.95, -6.4, z * 0.95], [x * 0.8, -5.3, z * 0.8]], 0.04, 4, 4), "#3a2a1c"));
        t.push(part(new T3.SphereGeometry(0.42, 10, 8), "#eeb08c", [0, -6.9, 0]), part(new T3.ConeGeometry(0.42, 0.9, 10), "#1f8a4c", [0, -6.3, 0]));
        l.push(whiteUv(part(new T3.ConeGeometry(0.28, 1, 8), new T3.Color(6, 2.8, 0.7), [0, -5.6, 0])));
        for (let i = 0; i < 26; i++) l.push(bulb(i, Math.cos((i / 26) * 6.283) * 5.05, 1.1 - Math.abs(Math.sin((i / 26) * 6.283 * 4)) * 0.9, Math.sin((i / 26) * 6.283) * 5.05, 0.2));
        return [[t, "silk"], [l, "lit"]];
      },
      place(o, r) { o.x = clamp(o.want + spread(8), -17, 17); o.y = 21 + r() * 9; o.ry = r() * 6; o.solids = []; o.sway = r() * 6; },
      near(o, x, y, z) { return Math.min(Math.hypot(x - o.px, y - o.py, z - o.z) - 5, Math.hypot(x - o.px, y - o.py + 7.5, z - o.z) - 1.2); },
    },
    portal: {
      make() {
        const t = [], l = [];
        for (const x of [-15.5, 15.5]) {
          t.push(part(new T3.CylinderGeometry(1.1, 1.7, 26, 10), "#a62b2f", [x, 13, 0]));
          for (let i = 0; i < 4; i++) t.push(part(new T3.CylinderGeometry(1.22 + (3 - i) * 0.13, 1.3 + (3 - i) * 0.13, 2, 10), "#efe9df", [x, 4 + i * 6.4, 0]));
          t.push(part(new T3.ConeGeometry(1.9, 3, 10), "#eaf1ff", [x, 27.6, 0]));
          l.push(bulb(1, x, 29.6, 0, 0.6));
        }
        for (let i = 0; i <= 44; i++) { const k = i / 44 - 0.5; l.push(bulb(i, k * 30, 24 - (0.25 - k * k) * 9, 0, 0.23)); }
        t.push(part(tube([[-15.4, 24.2, 0], [-7.5, 22.5, 0], [0, 21.9, 0], [7.5, 22.5, 0], [15.4, 24.2, 0]], 0.09, 30, 5), "#1f6b3a"));
        for (const x of [-4.4, 4.4]) t.push(part(new T3.CylinderGeometry(0.05, 0.05, 1.4, 4), "#222", [x, 21.6, 0]));
        t.push(part(new T3.BoxGeometry(11.6, 3.3, 0.4), "#5c0d18", [0, 19.6, -0.02]));
        for (let i = 0; i < 34; i++) { const k = i / 34; const [x, y] = k < 0.4 ? [-5.8 + (k / 0.4) * 11.6, 1.65] : k < 0.5 ? [5.8, 1.65 - ((k - 0.4) / 0.1) * 3.3] : k < 0.9 ? [5.8 - ((k - 0.5) / 0.4) * 11.6, -1.65] : [-5.8, -1.65 + ((k - 0.9) / 0.1) * 3.3]; l.push(bulb(1, x, 19.6 + y, 0.15, 0.17)); }
        return [[t, "trim"], [l, "lit"]];
      },
      extra(group) {
        const tex = S.canvasTexture(1024, 256, (c, w, h) => {
          c.fillStyle = "#5c0d18"; c.fillRect(0, 0, w, h);
          c.font = "900 190px Georgia, 'Times New Roman', serif"; c.textAlign = "center"; c.textBaseline = "middle";
          c.fillStyle = "#ffe9b0"; c.fillText("GOD JUL", w / 2, h / 2 + 10, w - 60);
        });
        const m = new T3.Mesh(new T3.PlaneGeometry(11, 2.8), bend(new T3.MeshBasicMaterial({ map: tex, color: new T3.Color(2, 1.8, 1.4) }), "sign"));
        m.position.set(0, 19.6, 0.22);
        m.frustumCulled = false;
        group.add(m);
      },
      place(o, r) { o.x = road(o.z); o.y = r() < 0.5 ? -0.5 : 4.5 + r() * 1.5; o.ry = 0; o.solids = [[o.x - 15.5, o.z, 3], [o.x + 15.5, o.z, 3]]; },
      near(o, x, y, z) {
        const dx = x - o.x, dz = Math.abs(z - o.z), h = y - o.y;
        const pole = h < 29 ? Math.hypot(Math.abs(dx) - 15.5, dz) - 1.5 : 9;
        const sign = Math.hypot(Math.max(0, Math.abs(dx) - 5.8), Math.max(0, Math.abs(h - 19.6) - 1.65), dz);
        const k = dx / 30;
        const wire = Math.abs(k) < 0.5 ? Math.hypot(h - (24 - (0.25 - k * k) * 9), dz) - 0.2 : 9;
        return Math.min(pole, sign, wire);
      },
    },
  };

  function buildObstacles() {
    const silk = bend(new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: "#ff7a3a", emissiveIntensity: 0.2, side: T3.DoubleSide, envMapIntensity: 0.8 }), "silk");
    const mats = { trim: world.M.trim, lit: world.M.lit, silk };
    for (const key in KINDS) {
      const k = KINDS[key];
      const geos = k.make().map(([list, m]) => [merge(list), mats[m], m !== "lit"]);
      k.free = [];
      for (let i = 0; i < 4; i++) {
        const g = new T3.Group();
        geos.forEach(([geo, mat, shadow]) => { const m = new T3.Mesh(geo, mat); m.castShadow = m.receiveShadow = shadow; m.frustumCulled = false; g.add(m); });
        if (k.extra) k.extra(g);
        g.visible = false;
        scene.add(g);
        k.free.push(g);
      }
    }
  }

  // ---------- Løypa: pipene som venter, hindringer og stjerner ----------
  let targets = [], obstacles = [], stars = [];
  let genZ, genN, genX, genY, random;
  const difficulty = (z) => 1 - Math.exp(z / 4200); // 0 i starten, nærmer seg 1

  function resetLevel(seed) {
    random = S.rng(seed);
    obstacles.forEach((o) => { o.mesh.visible = false; KINDS[o.kind].free.push(o.mesh); });
    targets = []; obstacles = []; stars = [];
    genZ = -95; genN = 0; genX = 0; genY = 21;
    world.reset();
  }
  function extend(limit) {
    while (genZ > limit) {
      const d = difficulty(genZ), z0 = genZ, x0 = genX, y0 = genY;
      const side = genN < 2 ? 1 : random() < 0.62 ? -Math.sign(genX || 1) : Math.sign(genX || 1);
      const type = Math.floor(random() * 3), T = S.TYPES[type];
      const ry = (-side * Math.PI) / 2, c = world.houses[type].chimney;
      const z = genZ - (genN ? 96 + 18 * d + random() * 26 : 60);
      const hz = z + c.x * Math.sin(ry) - c.z * Math.cos(ry);
      const hx = road(hz) + side * (13.8 + random() * 2);
      targets.push({ type, hx, hz, ry, x: hx + c.x * Math.cos(ry) + c.z * Math.sin(ry), y: c.y, z, state: 0, glow: 0 });
      genX = targets[targets.length - 1].x;
      genY = LOW + 2 + random() * 9;
      genZ = z;
      // Hindring midt mellom to hus
      let o = null;
      if (genN > 1 && random() < 0.62 + d * 0.38) {
        const kinds = Object.keys(KINDS).filter((k) => KINDS[k].free.length && !(k === "gran" && world.iceAt(z + 45) > 0.05) && (k !== "portal" || genN > 4));
        const kind = kinds[Math.floor(random() * kinds.length)];
        if (kind) {
          o = { kind, z: (z0 + z) / 2 + spread(8), want: (x0 + genX) / 2, min: 99, hit: false, mesh: KINDS[kind].free.pop() };
          KINDS[kind].place(o, random);
          o.px = o.x; o.py = o.y;
          o.mesh.position.set(o.x, o.y, o.z);
          o.mesh.rotation.y = o.ry;
          o.mesh.visible = true;
          obstacles.push(o);
        }
      }
      // Stjerner viser en trygg vei videre
      const n = 7;
      for (let i = 1; i <= n; i++) {
        const k = i / (n + 1), e = k * k * (3 - 2 * k);
        const s = { x: lerp(x0, genX, e), y: lerp(y0, genY, e) + Math.sin(k * Math.PI) * 2.5, z: lerp(z0, z, k), taken: false };
        if (o && Math.abs(s.z - o.z) < 24 && KINDS[o.kind].near(o, s.x, s.y, o.z) < 4.5) continue;
        stars.push(s);
      }
      genN++;
    }
  }
  const level = (z0) => {
    extend(z0 - 30);
    const solids = [];
    targets.forEach((t) => solids.push([t.hx, t.hz, 7]));
    obstacles.forEach((o) => solids.push(...o.solids));
    return { targets, solids };
  };

  // ---------- Bygg scenen ----------
  function buildScene() {
    glowTex = S.canvasTexture(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.3, "rgba(255,255,255,.45)"); g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    });
    world = S.buildWorld(scene, renderer);
    sleigh = S.makeSleigh();
    scene.add(sleigh.root);
    const lamp = new T3.PointLight("#ffb765", 26, 15, 1.7);
    lamp.position.set(0, 3.6, 3.6);
    const red = new T3.PointLight("#ff3a20", 9, 9, 1.8);
    red.position.set(0, 2.3, -11.2);
    const fill = new T3.PointLight("#9fc4ff", 60, 34, 1.5); // svakt lys bakfra, så sleden ikke blir en silhuett
    fill.position.set(3, 7, 12);
    sleigh.root.add(lamp, red, fill);
    buildObstacles();

    // Lyssøyler over pipene som venter
    beams = new T3.InstancedMesh(new T3.CylinderGeometry(1, 1, 1, 18, 1, true).translate(0, 0.5, 0), new T3.ShaderMaterial({
      uniforms: { bend: bendUniform, time: { value: 0 } }, transparent: true, depthWrite: false, side: T3.DoubleSide, blending: T3.AdditiveBlending,
      vertexShader: `uniform vec2 bend; varying vec2 q; varying vec3 c; varying float f;
        void main(){ q = uv; c = instanceColor; vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.); c *= smoothstep(14., 60., -mvPosition.z) * .8 + .2;
          vec3 nn = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * vec3(normal.x, 0., normal.z)); f = abs(dot(nn, normalize(mvPosition.xyz))); ${BEND} }`,
      fragmentShader: `uniform float time; varying vec2 q; varying vec3 c; varying float f;
        void main(){ float a = pow(clamp(1. - q.y, 0., 1.), 1.8) * smoothstep(0., .9, f) * (.75 + .25 * sin(q.y * 34. - time * 7.)); gl_FragColor = vec4(c * a, 1.); }`,
    }), 14);
    beams.setColorAt(0, new T3.Color());
    beams.frustumCulled = false;
    beams.renderOrder = 8;
    scene.add(beams);

    // Siktet på taket: her lander pakken hvis du slipper nå
    marker = new T3.Group();
    const ringMat = new T3.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0.9, depthTest: false, fog: false });
    const ring = new T3.Mesh(new T3.RingGeometry(1.25, 1.6, 36).rotateX(-Math.PI / 2), ringMat);
    const dot = new T3.Mesh(new T3.CircleGeometry(0.3, 16).rotateX(-Math.PI / 2), ringMat);
    marker.add(ring, dot);
    for (let i = 0; i < 4; i++) { const m = new T3.Mesh(new T3.PlaneGeometry(0.22, 0.8).translate(0, 2.0, 0).rotateX(-Math.PI / 2), ringMat); m.rotation.y = (i * Math.PI) / 2; marker.add(m); }
    marker.children.forEach((m) => { m.renderOrder = 9; });
    marker.mat = ringMat;
    scene.add(marker);

    // Stjerner
    const sh = new T3.Shape();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? 0.34 : 0.8; i ? sh.lineTo(Math.cos(a) * q, Math.sin(a) * q) : sh.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
    const sg = new T3.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.12, bevelSegments: 2 }).translate(0, 0, -0.08);
    starMesh = new T3.InstancedMesh(sg, bend(new T3.MeshStandardMaterial({ color: "#ffc531", metalness: 0.4, roughness: 0.25, emissive: "#ff9d12", emissiveIntensity: 1.5 }), "star"), 80);
    starMesh.frustumCulled = false;
    scene.add(starMesh);

    // Pakker som faller
    giftBox = new T3.InstancedMesh(new T3.BoxGeometry(1.15, 1.0, 1.15), new T3.MeshStandardMaterial({ roughness: 0.3, emissive: "#ffffff", emissiveIntensity: 0.12 }), 12);
    giftRibbon = new T3.InstancedMesh(merge([
      part(new T3.BoxGeometry(1.2, 1.04, 0.24), "#fff"), part(new T3.BoxGeometry(0.24, 1.04, 1.2), "#fff"),
      part(new T3.TorusGeometry(0.24, 0.08, 6, 12), "#fff", [0.24, 0.68, 0], [0, 0, 0.5]), part(new T3.TorusGeometry(0.24, 0.08, 6, 12), "#fff", [-0.24, 0.68, 0], [0, 0, -0.5]),
    ]), new T3.MeshStandardMaterial({ color: "#ffd25a", roughness: 0.25, emissive: "#ffb020", emissiveIntensity: 0.5 }), 12);
    giftBox.setColorAt(0, new T3.Color());
    giftBox.frustumCulled = giftRibbon.frustumCulled = false;
    giftBox.castShadow = true;
    scene.add(giftBox, giftRibbon);

    sparks = makeSparks(calm ? 350 : 900);
    trail = makeTrail();
  }

  function makeSparks(N) {
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 4), size = new Float32Array(N);
    const vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), grav = new Float32Array(N);
    const g = new T3.BufferGeometry();
    g.setAttribute("position", new T3.BufferAttribute(pos, 3));
    g.setAttribute("tint", new T3.BufferAttribute(col, 4));
    g.setAttribute("size", new T3.BufferAttribute(size, 1));
    const uniforms = { map: { value: glowTex }, px: { value: 600 } };
    const pt = new T3.Points(g, new T3.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: T3.AdditiveBlending,
      vertexShader: "attribute vec4 tint; attribute float size; uniform float px; varying vec4 c; void main(){ c = tint; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(size * px / max(-m.z, .5), 160.); }",
      fragmentShader: "uniform sampler2D map; varying vec4 c; void main(){ gl_FragColor = vec4(c.rgb, c.a * texture2D(map, gl_PointCoord).a); }",
    }));
    pt.frustumCulled = false;
    pt.renderOrder = 8;
    scene.add(pt);
    let next = 0;
    return {
      uniforms,
      emit(x, y, z, vx, vy, vz, c, sz, sec, gr) {
        const i = next;
        next = (next + 1) % N;
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
        col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2];
        size[i] = sz; life[i] = max[i] = sec; grav[i] = gr;
      },
      update(dt) {
        for (let i = 0; i < N; i++) {
          if (life[i] <= 0) { col[i * 4 + 3] = 0; continue; }
          life[i] -= dt;
          vel[i * 3 + 1] -= grav[i] * dt;
          for (let j = 0; j < 3; j++) pos[i * 3 + j] += vel[i * 3 + j] * dt;
          const k = Math.max(0, life[i] / max[i]);
          col[i * 4 + 3] = k * (0.65 + 0.35 * Math.sin(life[i] * 40 + i));
        }
        for (const k in g.attributes) g.attributes[k].needsUpdate = true;
      },
    };
  }

  // To lysende bånd etter meiene
  function makeTrail() {
    const N = 46, pos = new Float32Array(N * 4 * 3), info = new Float32Array(N * 4 * 2), idx = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) {
      const v = s * N * 2 + i * 2 + j;
      info[v * 2] = i / (N - 1); info[v * 2 + 1] = j;
      if (i < N - 1 && !j) idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
    const g = new T3.BufferGeometry();
    g.setAttribute("position", new T3.BufferAttribute(pos, 3));
    g.setAttribute("info", new T3.BufferAttribute(info, 2));
    g.setIndex(idx);
    const uniforms = { time: { value: 0 }, rush: { value: 0 }, power: { value: 1 } };
    const m = new T3.Mesh(g, new T3.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, side: T3.DoubleSide, blending: T3.AdditiveBlending,
      vertexShader: "attribute vec2 info; varying vec2 q; varying float d; void main(){ q = info; vec4 m = modelViewMatrix * vec4(position, 1.); d = -m.z; gl_Position = projectionMatrix * m; }",
      fragmentShader: `uniform float time, rush, power; varying vec2 q; varying float d;
        void main(){ float e = clamp(1. - abs(q.y * 2. - 1.), 0., 1.); float a = pow(clamp(1. - q.x, 0., 1.), 1.5) * (e * e * .6 + pow(e, 9.) * 1.6) * smoothstep(2., 9., d);
          vec3 c = mix(vec3(1., .62, .2), vec3(.15, 1., .62), smoothstep(.0, .75, q.x + sin(time * 3. + q.x * 9.) * .12));
          c = mix(c, .6 + .6 * cos(vec3(0., 2.1, 4.2) + q.x * 9. - time * 9.), rush);
          gl_FragColor = vec4(c * a * (.75 + rush * .8) * power, 1.); }`,
    }));
    m.frustumCulled = false;
    m.renderOrder = 7;
    scene.add(m);
    const hist = [];
    const p = new T3.Vector3();
    return {
      uniforms,
      clear() { hist.length = 0; },
      update(z) {
        const now = [-0.85, 0.85].map((x) => { p.set(x, 0.05, 1.9).applyMatrix4(sleigh.body.matrixWorld); return [p.x, p.y]; });
        hist.unshift([now, z + 1.9]);
        // Punktene ligger med fast avstand bakover, uansett bildefrekvens
        while (hist.length > 2 && hist[hist.length - 2][1] - z > 40) hist.pop();
        let k = 0;
        for (let i = 0; i < N; i++) {
          const want = z + 1.9 + i * 0.62;
          while (k < hist.length - 2 && hist[k + 1][1] < want) k++;
          const a = hist[k], b = hist[Math.min(k + 1, hist.length - 1)];
          const t = b[1] > a[1] ? clamp((want - a[1]) / (b[1] - a[1]), 0, 1) : 0;
          for (let s = 0; s < 2; s++) {
            const x = lerp(a[0][s][0], b[0][s][0], t), y = lerp(a[0][s][1], b[0][s][1], t), w = 0.2 + i * 0.017;
            const v = (s * N * 2 + i * 2) * 3;
            pos[v] = x - w; pos[v + 3] = x + w;
            pos[v + 1] = pos[v + 4] = y - i * 0.018;
            pos[v + 2] = pos[v + 5] = want;
          }
        }
        g.attributes.position.needsUpdate = true;
      },
    };
  }

  // ---------- Kvalitet: senkes av seg selv på maskiner som ikke henger med ----------
  const LEVELS = [
    { dpr: 2, bloom: true, samples: 4 },
    { dpr: 1.5, bloom: true, samples: 2 },
    { dpr: 1.15, bloom: true, samples: 0 },
    { dpr: 1, bloom: false, samples: 0 },
  ];
  let quality = 0, width = 0, height = 0, composer, bloom, finish;
  function setQuality(n) {
    quality = clamp(n, 0, LEVELS.length - 1);
    const q = LEVELS[quality];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
    if (composer) {
      composer.passes.forEach((p) => p.dispose && p.dispose());
      composer.dispose();
      composer = null;
    }
    if (q.bloom) {
      composer = new T3.EffectComposer(renderer, new T3.WebGLRenderTarget(4, 4, { type: T3.HalfFloatType, samples: q.samples }));
      composer.addPass(new T3.RenderPass(scene, camera));
      bloom = new T3.UnrealBloomPass(new T3.Vector2(4, 4), 0.36, 0.55, 1.0);
      composer.addPass(bloom);
      composer.addPass(new T3.OutputPass());
      finish = new T3.ShaderPass({
        uniforms: { tDiffuse: { value: null }, rush: { value: 0 }, hurt: { value: 0 } },
        vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: `uniform sampler2D tDiffuse; uniform float rush, hurt; varying vec2 v;
          void main(){ vec2 c = v - vec2(.5, .52); float d = dot(c, c); vec3 col = texture2D(tDiffuse, v).rgb;
            if (rush > .02) { for (int i = 1; i < 7; i++) col += texture2D(tDiffuse, v - c * d * rush * float(i) * .045).rgb; col /= 7.; }
            col = mix(vec3(dot(col, vec3(.3, .59, .11))), col, 1.14);
            col = (col - .5) * 1.18 + .475;
            col = mix(col, vec3(.8, .05, .1), hurt * d * 1.6);
            gl_FragColor = vec4(col * (1. - d * .75), 1.); }`,
      });
      composer.addPass(finish);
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
      const r = renderer.getPixelRatio();
      composer.setPixelRatio(r);
      composer.setSize(w, h);
      bloom.setSize((w * r) / 2, (h * r) / 2);
    }
    camera.aspect = w / h;
  }

  // ---------- Tilstand ----------
  let state = "menu"; // menu, count, running, paused, over
  let before = "running";
  let clock = 0, countdown = 0, time = 0, run = 0;
  let score = 0, combo = 0, dust = 1, rush = 0, rushMix = 0, delivered = 0, starRow = 0, starTime = 0;
  let safe = 0, shake = 0, hurt = 0, reload = 0, slow = 0, lowBeep = 0, turn = 0;
  const me = { x: 0, y: 20, z: 0, vx: 0, vy: 0, v: 30, tx: 0, ty: 20, roll: 0 };
  let gifts = [];
  const playing = () => state === "running" || state === "count";

  function reset(seed) {
    Object.assign(me, { x: 0, y: 21, z: 0, vx: 0, vy: 0, v: 30, tx: 0, ty: 21, roll: 0 });
    gifts = [];
    score = combo = delivered = starRow = time = rush = safe = shake = hurt = reload = slow = 0;
    dust = 1;
    trail.clear();
    resetLevel(seed);
    world.stream(0, level);
    hud(true);
  }

  // ---------- Pakkene ----------
  const fallTime = (h) => (-PUSH + Math.sqrt(PUSH * PUSH + 2 * FALL * Math.max(0, h))) / FALL;
  const landing = () => me.z - me.v * fallTime(me.y + 0.4 - 11);
  // Huset som får pakken hvis den slippes nå
  function aim() {
    const z = landing();
    let bestT = null, bestD = 1;
    for (const t of targets) {
      if (t.state) continue;
      const d = Math.hypot((t.x - me.x) / (rush > 0 ? 16 : 3.5), (t.z - z) / Math.max(5.5, me.v * 0.16));
      if (d < bestD) { bestD = d; bestT = t; }
    }
    return bestT && { t: bestT, dx: Math.abs(bestT.x - me.x), dz: Math.abs(bestT.z - z) };
  }
  const WRAP = ["#d3152c", "#1f9d55", "#2f6fe0", "#8c46d8", "#f2f4ff", "#ff6fa5"];
  function drop() {
    if (reload > 0 || !(state === "running" || state === "menu")) return;
    reload = 0.3;
    const a = aim();
    const g = { x0: me.x, y0: me.y + 0.4, z0: me.z, x: me.x, y: me.y + 0.4, z: me.z, t: 0, v: me.v, hit: null, color: new T3.Color(WRAP[Math.floor(Math.random() * WRAP.length)]), spin: Math.random() * 6 };
    g.T = fallTime(g.y0 - (a ? a.t.y : 6.5));
    if (a) {
      a.t.state = 1; // pakken er på vei
      g.hit = a.t;
      g.perfect = a.dx < 1.4 && a.dz < Math.max(1.8, me.v * 0.055);
    }
    gifts.push(g);
    if (state === "running") sound.play("drop");
  }
  function land(g) {
    const live = state === "running";
    if (g.hit) {
      const t = g.hit;
      t.state = 2;
      t.glow = 1;
      const cols = g.perfect ? [[2.4, 1.6, 0.4], [0.5, 2.2, 1.1], [2.2, 0.5, 1.4]] : [[2.2, 1.4, 0.4], [0.5, 1.9, 0.9]];
      for (let i = 0; i < (g.perfect ? 80 : 46); i++) {
        const a = Math.random() * 6.283, q = 2 + Math.random() * 7;
        sparks.emit(t.x, t.y, t.z, Math.cos(a) * q, 9 + Math.random() * 17, Math.sin(a) * q - me.v * 0.35, cols[i % cols.length], 0.5 + Math.random() * 0.8, 0.9 + Math.random() * 0.9, 17);
      }
      if (!live) return;
      combo++;
      delivered++;
      const mult = multiplier();
      const pts = (g.perfect ? 150 : 100) * mult;
      score += pts;
      dust = Math.min(1, dust + (g.perfect ? 0.19 : 0.15));
      popup((g.perfect ? "Midt i pipa! " : "") + "+" + pts, t.x, t.y + 5, t.z, g.perfect ? "topp" : "");
      sound.play("hit", mult - 1);
      if (g.perfect) sound.play("perfect");
      if (combo % RUSH_AT === 0 && rush <= 0) {
        rush = RUSH_TIME;
        say("Stjerneskudd!");
        sound.play("rush");
      }
      hud(true);
    } else {
      for (let i = 0; i < 26; i++) sparks.emit(g.x, 7, g.z, spread(9), 3 + Math.random() * 7, spread(9), [0.55, 0.65, 0.85], 0.8 + Math.random(), 0.7, 12);
      if (!live) return;
      combo = 0;
      dust -= 0.035;
      popup("Bom!", g.x, 10, g.z, "bom");
      sound.play("miss");
      hud(true);
    }
  }
  const multiplier = () => Math.min(5, 1 + Math.floor(Math.max(0, combo - 1) / 2)) * (rush > 0 ? 2 : 1);

  // ---------- Autopilot, til bakgrunnen i menyen og til testing ----------
  function autopilot(skill) {
    const land_ = landing();
    const t = targets.find((q) => !q.state && q.z < land_ + 2);
    let x = t ? t.x : 0, y = 21;
    const s = stars.find((q) => !q.taken && q.z < me.z - 6);
    if (s && t && land_ - t.z > 45) { x = s.x; y = s.y; }
    for (const o of obstacles) {
      const d = me.z - 6 - o.z;
      if (d < -8 || d > me.v * 1.25) continue;
      const near = KINDS[o.kind].near;
      let bestC = 1e9, bx = x, by = y;
      for (let ax = -SIDE + 1; ax < SIDE; ax += 2) for (let ay = LOW + 0.5; ay < HIGH; ay += 2) {
        if (near(o, ax, ay + 1, o.z) < 4.2) continue;
        const c = Math.hypot(ax - x, (ay - y) * 1.2) + Math.hypot(ax - me.x, ay - me.y) * 0.4;
        if (c < bestC) { bestC = c; bx = ax; by = ay; }
      }
      x = bx; y = by;
      break;
    }
    me.tx = x; me.ty = y;
    const a = aim();
    if (a && a.dz < me.v * 0.04 + 0.6 && a.dx < 3 && Math.random() < skill) drop();
  }

  // ---------- Ett steg ----------
  function step(dt) {
    if (state === "paused") return;
    const live = state === "running";
    if (live) {
      time += dt;
      dust -= dt * (0.034 + time * 0.00042) * (rush > 0 ? 0.4 : 1); // øker hele tiden, så alle turer tar slutt
      if (dust < 0.25 && (lowBeep -= dt) < 0) { lowBeep = 0.7; sound.play("low"); }
    }
    if (state === "menu") autopilot(0.8);
    if (keys.left || keys.right) me.tx = clamp(me.tx + (keys.right ? 1 : -1) * (keys.left && keys.right ? 0 : 44) * dt, -SIDE, SIDE);
    if (keys.up || keys.down) me.ty = clamp(me.ty + (keys.up ? 1 : -1) * 30 * dt, LOW, HIGH);
    rush = Math.max(0, rush - dt);
    safe = Math.max(0, safe - dt);
    slow = Math.max(0, slow - dt);
    reload -= dt;
    const cruise = state === "menu" ? 27 : state === "over" ? 17 : state === "count" ? 30 : 34 + 27 * (1 - Math.exp(-time / 95));
    const want = cruise * (rush > 0 ? 1.4 : 1) * (slow > 0 ? 0.55 : 1);
    me.v += (want - me.v) * Math.min(1, dt * 2.2);
    if (state === "over") { me.tx = 0; me.ty = 29; }
    // Myk fjær mot der fingeren vil
    const stiff = 70, damp = 14.5;
    me.vx += ((me.tx - me.x) * stiff - me.vx * damp) * dt;
    me.vy += ((me.ty - me.y) * stiff - me.vy * damp) * dt;
    me.vx = clamp(me.vx, -52, 52);
    me.vy = clamp(me.vy, -34, 34);
    me.x += me.vx * dt;
    me.y += me.vy * dt;
    me.z -= me.v * dt;

    // Pakkene
    for (const g of gifts) {
      g.t += dt;
      const t = Math.min(g.t, g.T), k = t / g.T;
      g.y = g.y0 - PUSH * t - 0.5 * FALL * t * t;
      g.z = g.z0 - g.v * t;
      g.x = g.x0;
      if (g.hit) {
        const e = k * k * (3 - 2 * k);
        g.x = lerp(g.x0, g.hit.x, e);
        g.z = lerp(g.z, g.hit.z, e);
      }
      if (g.t >= g.T) { land(g); g.dead = true; }
      else if (Math.random() < 0.7) sparks.emit(g.x, g.y, g.z, spread(2), spread(2), spread(2) - g.v * 0.3, [1.4, 0.9, 0.3], 0.45, 0.45, 0);
    }
    gifts = gifts.filter((g) => !g.dead);
    if (rush > 0 && live) { const a = aim(); if (a && a.dz < me.v * 0.05) { reload = 0; drop(); } }

    // Husene som ble passert uten pakke
    const edge = landing() + Math.max(5.5, me.v * 0.16);
    for (const t of targets) {
      if (!t.state && t.z > edge) {
        t.state = 3;
        if (live && combo) { combo = 0; hud(true); }
      }
    }

    // Stjerner
    const reach = rush > 0 ? 7 : 2.8;
    for (const s of stars) {
      if (s.taken || s.z < me.z - 11 || s.z > me.z + 3) continue;
      if (Math.abs(s.x - me.x) < reach && Math.abs(s.y - me.y - 1.2) < reach) {
        s.taken = true;
        for (let i = 0; i < 9; i++) sparks.emit(s.x, s.y, s.z, spread(8), spread(8), -me.v + spread(8), [2, 1.3, 0.3], 0.45, 0.5, 5);
        if (!live) continue;
        starRow = clock - starTime < 1.2 ? starRow + 1 : 0;
        starTime = clock;
        score += 10 * (rush > 0 ? 2 : 1);
        dust = Math.min(1, dust + 0.008);
        sound.play("star", starRow);
      }
    }

    // Hindringer
    for (const o of obstacles) {
      const dz = o.z - me.z;
      if (o.kind === "ballong") {
        o.px = o.x + Math.sin(clock * 0.6 + o.sway) * 2.2;
        o.py = o.y + Math.sin(clock * 0.9 + o.sway) * 0.8;
        o.mesh.position.set(o.px, o.py, o.z);
      }
      if (dz < -26 || dz > 12 || o.hit) continue;
      const near = KINDS[o.kind].near;
      const lean = me.vx * 0.09;
      const d = Math.min(near(o, me.x, me.y + 1.3, me.z) - 1.3, near(o, me.x + lean * 0.5, me.y + 1.2, me.z - 5) - 1.0, near(o, me.x + lean, me.y + 1.2, me.z - 9.2) - 0.6);
      o.min = Math.min(o.min, d);
      if (d < 0 && safe <= 0 && rush <= 0 && live) {
        o.hit = true;
        crash();
      } else if (dz > 8 && !o.done) {
        o.done = true;
        if (o.min < 2 && o.min > 0 && live) { score += 50; popup("Nære på! +50", me.x, me.y + 4.5, me.z, ""); sound.play("near"); }
      }
    }
    if (live && dust <= 0) finishRun();
  }

  function crash() {
    combo = 0;
    dust -= 0.2;
    safe = 1.8;
    slow = 0.9;
    shake = 1;
    hurt = 1;
    sound.play("crash");
    popup("Au!", me.x, me.y + 4.5, me.z, "bom");
    for (let i = 0; i < 60; i++) sparks.emit(me.x + spread(3), me.y + 1 + spread(2), me.z - 4, spread(22), spread(18), -me.v * 0.7 + spread(16), i % 3 ? [0.8, 0.9, 1.2] : [2, 0.9, 0.3], 0.7 + Math.random() * 0.8, 0.9, 12);
    if (navigator.vibrate) navigator.vibrate(70);
    hud(true);
  }

  function finishRun() {
    state = "over";
    dust = 0;
    rush = 0;
    released();
    say("Tomt for stjernestøv!");
    sound.play("end");
    const record = score > best;
    if (record) {
      best = score;
      M.storageSet("best:" + GAME, best);
      showBest();
    }
    const mine = ++run, total = score, n = delivered;
    setTimeout(() => {
      if (mine !== run) return;
      sound.stop();
      leaveFull();
      box.classList.remove("i-gang");
      $("start").textContent = "Fly igjen";
      $("slede-meny").hidden = false;
      M.showResult({
        game: GAME, score: total, listEl, onAgain: start,
        onSaved: () => listEl.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" }),
        title: n === 1 ? "Du leverte 1 pakke" : "Du leverte " + n + " pakker",
        text: record && total ? "Ny personlig rekord!" : "Poengene dine:",
      });
    }, 2900);
  }

  // ---------- Bildet ----------
  const o3 = new T3.Object3D(), tmp = new T3.Color(), look = new T3.Vector3(), eye = new T3.Vector3(), at = new T3.Vector3();
  const GOLD = new T3.Color(1.5, 0.85, 0.22), GREEN = new T3.Color(0.25, 1.9, 0.75), DONE = new T3.Color(0.5, 1.1, 1.6);

  function draw3d(dt) {
    world.stream(me.z, level);
    while (targets.length && targets[0].z > me.z + 60) targets.shift();
    while (stars.length && stars[0].z > me.z + 40) stars.shift();
    while (obstacles.length && obstacles[0].z > me.z + 45) {
      const o = obstacles.shift();
      o.mesh.visible = false;
      KINDS[o.kind].free.push(o.mesh);
    }

    const root = sleigh.root;
    root.position.set(me.x, me.y, me.z);
    root.updateMatrix();
    sleigh.pose(clock, me.vx, me.vy, 7 + me.v * 0.16, 0);
    root.visible = !(safe > 0 && Math.floor(safe * 12) % 2);
    root.updateMatrixWorld(true);
    trail.uniforms.time.value = clock;
    trail.uniforms.rush.value = rushMix;
    trail.uniforms.power.value = state === "over" ? 0.25 : 0.55 + dust * 0.6;
    trail.update(me.z);
    // Stjernestøv
    const amount = state === "over" ? 0.2 : rush > 0 ? 5 : 2.2;
    for (let i = Math.floor(amount * dt * 60 + Math.random()); i > 0; i--) {
      const c = rush > 0 ? [[2, 0.6, 1.2], [0.4, 1.6, 2], [2, 1.5, 0.4]][i % 3] : Math.random() < 0.6 ? [1.5, 0.95, 0.35] : [0.4, 1.4, 0.95];
      sparks.emit(me.x + spread(2.2), me.y + 0.1 + spread(0.8), me.z + 1.8, spread(3) - me.vx * 0.05, spread(2) - 0.6, -me.v * 0.62 + spread(5), c, 0.2 + Math.random() * 0.4, 0.5 + Math.random() * 0.6, 2.5);
    }
    sparks.update(dt);

    const a = aim();
    // Lyssøylene
    beams.material.uniforms.time.value = clock;
    let n = 0;
    for (const t of targets) {
      if (n >= 14) break;
      const on = t.state < 2 ? 1 : (t.glow = Math.max(0, t.glow - dt * 1.1));
      if (t.state === 3 || on <= 0) continue;
      const ready = a && a.t === t;
      const w = t.state === 2 ? 1.2 + (1 - on) * 5 : 1.15 + Math.sin(clock * 4 + t.z) * 0.1;
      o3.position.set(t.x, t.y, t.z);
      o3.rotation.set(0, 0, 0);
      o3.scale.set(w, t.state === 2 ? 26 + (1 - on) * 26 : 34, w);
      o3.updateMatrix();
      beams.setMatrixAt(n, o3.matrix);
      beams.setColorAt(n++, tmp.copy(t.state === 2 ? DONE : ready || t.state === 1 ? GREEN : GOLD).multiplyScalar(on * (ready ? 1.1 : 0.7)));
    }
    beams.count = n;
    beams.instanceMatrix.needsUpdate = beams.instanceColor.needsUpdate = true;

    // Siktet
    marker.visible = state === "running" || state === "count";
    marker.position.set(me.x, 11.4, landing());
    marker.rotation.y = clock * 1.5;
    marker.scale.setScalar(a ? 1.35 + Math.sin(clock * 22) * 0.1 : 1);
    marker.mat.color.setRGB(...(a ? [0.35, 2.4, 0.9] : [1.1, 1.1, 1.1]));
    marker.mat.opacity = a ? 1 : 0.6;
    $("slede-slipp").classList.toggle("klar", !!a && state === "running");

    n = 0;
    for (const s of stars) {
      if (n >= 80) break;
      if (s.taken || s.z > me.z + 2) continue; // passerte stjerner ville dekket kameraet
      o3.position.set(s.x, s.y + Math.sin(clock * 3 + s.z) * 0.15, s.z);
      o3.rotation.set(0, clock * 2.6 + s.z * 0.1, 0);
      o3.scale.setScalar(1);
      o3.updateMatrix();
      starMesh.setMatrixAt(n++, o3.matrix);
    }
    starMesh.count = n;
    starMesh.instanceMatrix.needsUpdate = true;

    n = 0;
    for (const g of gifts) {
      if (n >= 12) break;
      o3.position.set(g.x, g.y, g.z);
      o3.rotation.set(g.t * 5, g.spin + g.t * 3, g.t * 2);
      o3.scale.setScalar(1);
      o3.updateMatrix();
      giftBox.setMatrixAt(n, o3.matrix);
      giftRibbon.setMatrixAt(n, o3.matrix);
      giftBox.setColorAt(n++, g.color);
    }
    giftBox.count = giftRibbon.count = n;
    giftBox.instanceMatrix.needsUpdate = giftRibbon.instanceMatrix.needsUpdate = giftBox.instanceColor.needsUpdate = true;

    moveCamera(dt);
    // Verden svinger sakte til høyre og venstre
    const w = 0.0033;
    bendUniform.value.x = Math.cos(me.z * w) * 0.00021;
    turn = Math.sin(-me.z * w) * 0.16;
    rushMix += ((rush > 0 ? 1 : 0) - rushMix) * Math.min(1, dt * 3.5);
    world.update(clock, root.position, camera, height * renderer.getPixelRatio(), rushMix, turn);
    hurt = Math.max(0, hurt - dt * 1.6);
  }

  let camMix = 0;
  function moveCamera(dt) {
    const tall = clamp((1.2 - camera.aspect) / 0.7, 0, 1);
    // Sett fra siden og litt bakfra, med månen bak
    const ang = 0.95 + Math.sin(clock * 0.13) * 0.42, r = 15.5 + tall * 9;
    eye.set(me.x + Math.sin(ang) * r, me.y + 1.6 + Math.sin(clock * 0.21) * 1.6, me.z - 3 + Math.cos(ang) * r);
    at.set(me.x, me.y + 2.2 - tall * 1.5, me.z - 4.5);
    const chase = state === "running" || state === "paused" ? 1 : state === "count" ? clamp((3.1 - countdown) / 2.2, 0, 1) : 0;
    camMix = state === "over" ? Math.max(0, camMix - dt * 0.7) : chase;
    const e = camMix * camMix * (3 - 2 * camMix);
    const back = 14.5 + tall * 7, up = 6.6 + tall * 2.8;
    const fx = me.x * 0.84, fy = me.y * 0.72 + 5.6;
    camera.position.set(lerp(eye.x, fx, e), lerp(eye.y, fy + up, e), lerp(eye.z, me.z + back, e));
    look.set(lerp(at.x, me.x * 0.9, e), lerp(at.y, me.y * 0.72 + 5.2 - tall * 1.4, e), lerp(at.z, me.z - 24, e));
    if (!calm && shake > 0) { camera.position.x += spread(shake); camera.position.y += spread(shake); }
    shake = Math.max(0, shake - dt * 2.2);
    // Sett fra siden kan en hindring komme mellom kameraet og sleden
    for (const o of obstacles) o.mesh.visible = e > 0.6 || o.z < me.z - 32;
    camera.fov = lerp(46 + tall * 12, 60 + tall * 14 + (calm ? 0 : rushMix * 13), e);
    camera.lookAt(look);
    if (!calm) camera.rotateZ(-me.vx * 0.0016 * e);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sparks.uniforms.px.value = (height * renderer.getPixelRatio() * 0.6) / Math.tan((camera.fov * Math.PI) / 360);
  }

  // ---------- Tekst over spillet ----------
  const pv = new T3.Vector3();
  function popup(text, x, y, z, cls) {
    pv.set(x, y, z).project(camera);
    const el = document.createElement("span");
    el.className = "slede-tekst " + (cls || "");
    el.textContent = text;
    el.style.left = clamp(50 + pv.x * 50, 18, 82) + "%";
    el.style.top = clamp(50 - pv.y * 50, 24, 74) + "%";
    $("slede-tekster").appendChild(el);
    setTimeout(() => el.remove(), 1100);
  }
  let sayTimer;
  function say(text, ms) {
    const el = $("slede-rop");
    el.textContent = text;
    el.classList.toggle("lang", text.length > 9);
    el.classList.remove("vis");
    void el.offsetWidth; // start animasjonen på nytt
    el.classList.add("vis");
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => el.classList.remove("vis"), ms || 1400);
  }
  let shown = -1, tick = 0;
  function hud(force) {
    if (!force && tick++ % 3) return;
    if (score !== shown) { shown = score; $("slede-poeng").textContent = score.toLocaleString("nb-NO"); }
    const m = multiplier();
    $("slede-ganger").textContent = m > 1 ? "×" + m : "";
    $("slede-nivå").style.transform = "scaleX(" + clamp(dust, 0, 1).toFixed(3) + ")";
    $("slede-støv").classList.toggle("lavt", dust < 0.25 && state === "running");
    const left = rush > 0 ? RUSH_AT : combo % RUSH_AT;
    [].forEach.call($("slede-rekke").children, (el, i) => el.classList.toggle("pa", i < left));
  }
  $("slede-rekke").innerHTML = "<i></i>".repeat(RUSH_AT);

  // Korte tips første gang
  let taught = M.storageGet("slede-tips", false), tip = "";
  function tips() {
    let text = "";
    if (!taught && state === "running") {
      if (delivered >= 2 || time > 40) { taught = true; M.storageSet("slede-tips", true); }
      else if (time < 2.2) text = touch ? "Dra fingeren for å styre" : "Styr med musa eller piltastene";
      else if (aim()) text = "Slipp nå!";
      else text = "Fly mot lyset over pipa";
    }
    if (text !== tip) { tip = text; $("slede-tips").textContent = text; }
  }

  // ---------- Løkka ----------
  let last = 0, sluggish = 0, frames = 0, spent = 0, slowBefore = 0, tuned = false, visible = true;
  function render() {
    resize();
    if (composer) {
      finish.uniforms.rush.value = calm ? 0 : rushMix;
      finish.uniforms.hurt.value = hurt;
      composer.render();
    } else renderer.render(scene, camera);
  }
  function advance(dt) {
    clock += dt;
    if (state === "count") {
      const was = Math.ceil(countdown);
      countdown -= dt;
      const now = Math.ceil(countdown);
      if (now !== was && now > 0 && now <= 3) { say(String(now), 900); sound.play("count"); }
      if (countdown <= 0) { state = "running"; say("Ho ho ho!"); sound.play("go"); }
    }
    const n = Math.max(1, Math.ceil(dt * 90));
    for (let i = 0; i < n; i++) step(dt / n);
    resize();
    draw3d(dt);
    if (state !== "menu") { sound.fly(me.v, rush > 0); hud(); tips(); }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const ms = now - last;
    last = now;
    if (state === "paused" || document.hidden || !visible) { frames = spent = 0; return; }
    if (ms > 500) return;
    advance(clamp(ms / 1000, 0.001, 0.1));
    render();
    measure(ms);
  }
  // Senker kvaliteten hvis det går tregt. Hjelper det ikke (som i strømsparing på iPhone,
  // der alt er låst til 30 bilder i sekundet), settes den tilbake.
  function measure(ms) {
    frames++;
    spent += ms;
    if (tuned || frames < 45) return;
    const mean = spent / frames;
    frames = spent = 0;
    sluggish = mean > 23 ? sluggish + 1 : 0;
    if (sluggish < 2) { if (!sluggish) slowBefore = 0; return; }
    sluggish = 0;
    if (slowBefore && mean > slowBefore * 0.92 && mean < 36) { setQuality(quality - 1); tuned = true; }
    else if (quality < LEVELS.length - 1) { slowBefore = mean; setQuality(quality + 1); }
  }

  // ---------- Start, pause og fullskjerm ----------
  function enterFull() { document.documentElement.classList.add("race-lås"); box.classList.add("full"); }
  function leaveFull() { document.documentElement.classList.remove("race-lås"); box.classList.remove("full"); }
  let soundOn = M.storageGet("slede-lyd", true);
  function showSound() {
    $("slede-lyd").textContent = soundOn ? "🔊" : "🔇";
    $("slede-lyd").setAttribute("aria-label", soundOn ? "Slå av lyd" : "Slå på lyd");
  }
  showSound();
  function start() {
    run++;
    if (touch) enterFull();
    $("slede-meny").hidden = true;
    box.classList.add("i-gang");
    released();
    reset((Math.random() * 1e9) | 0);
    state = "count";
    countdown = 3.4;
    camMix = 0;
    sound.start(soundOn, true);
    canvas.focus({ preventScroll: true });
  }
  function pause() {
    if (!playing()) return;
    before = state;
    state = "paused";
    released();
    sound.stop();
    $("slede-pause").hidden = false;
  }
  function resume() {
    $("slede-pause").hidden = true;
    state = before;
    sound.start(soundOn);
  }
  function quit() {
    run++;
    $("slede-pause").hidden = true;
    $("slede-meny").hidden = false;
    box.classList.remove("i-gang");
    leaveFull();
    sound.stop();
    state = "menu";
    reset(7);
  }
  $("start").addEventListener("click", start);
  $("slede-fortsett").addEventListener("click", resume);
  $("slede-avslutt").addEventListener("click", quit);
  $("slede-stopp").addEventListener("click", pause);
  $("slede-stor").addEventListener("click", () => (box.classList.contains("full") ? leaveFull() : enterFull()));
  $("slede-lyd").addEventListener("click", () => {
    soundOn = !soundOn;
    M.storageSet("slede-lyd", soundOn);
    showSound();
    if (soundOn && state !== "menu" && state !== "paused") sound.start(true);
    else sound.stop();
  });

  // ---------- Styring ----------
  var keys = {};
  let finger = null; // { id, x, y, at, moved }
  function released() { finger = null; keys = {}; }
  const KEYS = { ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right", ArrowUp: "up", w: "up", ArrowDown: "down", s: "down" };
  const keyOf = (e) => KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  document.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open]")) return;
    if ((e.key === "Escape" || e.key.toLowerCase() === "p") && !e.repeat) {
      if (playing()) pause();
      else if (state === "paused") resume();
    } else if (playing() && (keyOf(e) || e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      if (keyOf(e)) keys[keyOf(e)] = true;
      else if (!e.repeat && state === "running") drop();
    }
  });
  document.addEventListener("keyup", (e) => { if (keyOf(e)) keys[keyOf(e)] = false; });

  const zone = $("slede-styr");
  const mouse = (e) => {
    const b = zone.getBoundingClientRect();
    me.tx = clamp((((e.clientX - b.left) / b.width) * 2 - 1) * 1.25, -1, 1) * SIDE;
    me.ty = lerp(HIGH, LOW, clamp(((e.clientY - b.top) / b.height - 0.15) / 0.7, 0, 1));
  };
  zone.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (!playing()) return;
    if (e.pointerType === "mouse") { mouse(e); if (state === "running") drop(); return; }
    // Første finger styrer. Et trykk med en finger til slipper en pakke.
    if (finger) { if (state === "running") drop(); return; }
    zone.setPointerCapture(e.pointerId);
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), moved: 0 };
  });
  zone.addEventListener("pointermove", (e) => {
    if (!playing()) return;
    if (e.pointerType === "mouse") return mouse(e);
    if (!finger || e.pointerId !== finger.id) return;
    const k = 48 / Math.min(box.clientWidth, 460);
    const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    finger.x = e.clientX;
    finger.y = e.clientY;
    finger.moved += Math.hypot(dx, dy);
    me.tx = clamp(me.tx + dx * k, -SIDE, SIDE);
    me.ty = clamp(me.ty - dy * k * 0.8, LOW, HIGH);
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((n) => zone.addEventListener(n, (e) => {
    if (!finger || e.pointerId !== finger.id) return;
    const tap = n === "pointerup" && performance.now() - finger.at < 230 && finger.moved < 10;
    finger = null;
    if (tap && state === "running") drop();
  }));
  $("slede-slipp").addEventListener("pointerdown", (e) => { e.preventDefault(); if (state === "running") drop(); });
  // Safari på iPhone zoomer ellers ved raske trykk
  [zone, $("slede-slipp")].forEach((el) => {
    el.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  });
  window.addEventListener("blur", released);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); pause(); });
  if (window.IntersectionObserver) new IntersectionObserver((en) => { visible = en[en.length - 1].isIntersecting; }).observe(box);

  // La siden vises før verden bygges, det tar et øyeblikk
  $("start").disabled = true;
  setTimeout(() => {
    buildScene();
    setQuality(0);
    reset(7);
    $("start").disabled = false;
    $("start").textContent = "Start turen";
    box.classList.add("klar");
    // ?debug i adressen: kan styre spillet trinn for trinn når det testes
    if (/[?&]debug/.test(location.search)) {
      window.sledeDebug = {
        me, renderer, scene, camera, start, step, advance, render, setQuality, autopilot, drop, reset, KINDS, aim,
        get state() { return state; }, set state(v) { state = v; }, set countdown(v) { countdown = v; }, set rush(v) { rush = v; }, set dust(v) { dust = v; },
        get info() { return { score, combo, dust, rush, delivered, time, v: me.v, z: me.z, quality }; },
        get targets() { return targets; }, get obstacles() { return obstacles; }, clock(t) { clock = t; },
      };
    } else requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
  }, 60);
})();
