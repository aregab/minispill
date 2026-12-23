/* Pakketårnet: pakkene, sløyfene, ballongen og nissen som slipper dem. */
(function () {
  "use strict";
  const T3 = window.THREE;
  const Tarn = window.Pakketarn;
  const V = T3.Vector3;

  // ---------- Hjelpere (brukes også i verden.js) ----------
  // Flytter, roterer, skalerer og farger en form, så mange former kan slås sammen til én.
  function part(geo, color, o) {
    o = o || {};
    const g = geo.index ? geo.toNonIndexed() : geo;
    const m = new T3.Matrix4().compose(
      new V(...(o.p || [0, 0, 0])),
      new T3.Quaternion().setFromEuler(new T3.Euler(...(o.r || [0, 0, 0]))),
      new V(...(o.s || [1, 1, 1]))
    );
    g.applyMatrix4(m);
    const c = color && color.isColor ? color : new T3.Color(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.setAttribute("color", new T3.BufferAttribute(col, 3));
    if (!g.attributes.uv) g.setAttribute("uv", new T3.BufferAttribute(new Float32Array(n * 2), 2));
    return g;
  }
  const merge = (list) => T3.mergeGeometries(list, false);
  function rng(seed) {
    return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  }
  function canvasTexture(size, paint, srgb) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    paint(c.getContext("2d"), size);
    const t = new T3.CanvasTexture(c);
    if (srgb !== false) t.colorSpace = T3.SRGBColorSpace;
    t.wrapS = t.wrapT = T3.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }

  // ---------- Avrundet eske ----------
  // Med simple = true blir det færre trekanter, til ting som står langt unna.
  function roundedBox(w, h, d, r, simple) {
    const CORNER = simple ? [0, 1] : [0, 0.12, 0.45, 1]; // tettere punkter i hjørnene
    const SEG = CORNER.length * 2 - 1;
    const g = new T3.BoxGeometry(1, 1, 1, SEG, SEG, SEG);
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
    const half = [w / 2, h / 2, d / 2];
    const p = [0, 0, 0], q = [0, 0, 0];
    for (let i = 0; i < pos.count; i++) {
      const face = [nor.getX(i), nor.getY(i), nor.getZ(i)];
      for (let k = 0; k < 3; k++) {
        const n = Math.round((pos.getComponent(i, k) + 0.5) * SEG);
        const a = n < CORNER.length ? -half[k] + CORNER[n] * r : half[k] - CORNER[SEG - n] * r;
        p[k] = a;
        q[k] = Math.max(-half[k] + r, Math.min(half[k] - r, a));
      }
      const l = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) || 1;
      const nx = (p[0] - q[0]) / l, ny = (p[1] - q[1]) / l, nz = (p[2] - q[2]) / l;
      nor.setXYZ(i, nx, ny, nz);
      pos.setXYZ(i, q[0] + nx * r, q[1] + ny * r, q[2] + nz * r);
      // Papiret går i meter, så mønsteret er like stort på alle pakker
      if (Math.abs(face[1]) > 0.5) uv.setXY(i, p[0], p[2]);
      else if (Math.abs(face[0]) > 0.5) uv.setXY(i, p[2], p[1]);
      else uv.setXY(i, p[0], p[1]);
    }
    return g;
  }

  // ---------- Gavepapir ----------
  // Mønsteret tegnes to ganger: som farge, og som kart over hva som er blank folie.
  function star(c, x, y, r, points, inner) {
    c.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i * Math.PI) / points - Math.PI / 2;
      const k = i % 2 ? r * inner : r;
      c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    c.closePath();
    c.fill();
  }
  // Tegner noe i forskjøvede rader som passer sammen i kantene
  function scatter(s, n, fn) {
    const k = s / n;
    for (let y = 0; y <= n; y++) for (let x = -1; x <= n; x++) fn((x + (y % 2 ? 0.75 : 0.25)) * k, y * k, k);
  }
  const PATTERNS = {
    stjerner: (c, s) => scatter(s, 4, (x, y, k) => star(c, x, y, k * 0.27, 5, 0.42)),
    striper: (c, s) => { for (let i = 0; i < 4; i++) { c.fillRect((i * s) / 4, 0, s / 9, s); c.fillRect((i * s) / 4 + s / 7, 0, s / 60, s); } },
    skra: (c, s) => {
      for (let i = -4; i < 8; i++) {
        c.beginPath();
        const x = (i * s) / 4;
        c.moveTo(x, 0); c.lineTo(x + s / 8, 0); c.lineTo(x + s / 8 + s, s); c.lineTo(x + s, s);
        c.fill();
      }
    },
    prikker: (c, s) => scatter(s, 4, (x, y, k) => { c.beginPath(); c.arc(x, y, k * 0.19, 0, 7); c.fill(); }),
    ruter: (c, s) => {
      c.globalAlpha = 0.55;
      for (let i = 0; i < 2; i++) { c.fillRect((i * s) / 2, 0, s / 6, s); c.fillRect(0, (i * s) / 2, s, s / 6); }
      c.globalAlpha = 1;
      for (let i = 0; i < 2; i++) { c.fillRect((i * s) / 2 + s / 3, 0, s / 50, s); c.fillRect(0, (i * s) / 2 + s / 3, s, s / 50); }
    },
    snofnugg: (c, s) => scatter(s, 3, (x, y, k) => {
      c.save();
      c.translate(x, y);
      c.lineWidth = k * 0.05;
      c.lineCap = "round";
      for (let i = 0; i < 6; i++) {
        c.rotate(Math.PI / 3);
        c.beginPath();
        c.moveTo(0, 0); c.lineTo(0, k * 0.34);
        c.moveTo(0, k * 0.2); c.lineTo(k * 0.09, k * 0.29);
        c.moveTo(0, k * 0.2); c.lineTo(-k * 0.09, k * 0.29);
        c.stroke();
      }
      c.restore();
    }),
    traer: (c, s) => scatter(s, 3, (x, y, k) => {
      for (let i = 0; i < 3; i++) {
        const w = k * (0.13 + i * 0.06), t = y - k * 0.3 + i * k * 0.15;
        c.beginPath();
        c.moveTo(x, t); c.lineTo(x + w, t + k * 0.22); c.lineTo(x - w, t + k * 0.22);
        c.fill();
      }
      c.fillRect(x - k * 0.03, y + k * 0.2, k * 0.06, k * 0.12);
    }),
    strikk: (c, s) => {
      const n = 32, k = s / n;
      const row = [".x...x...x...x..", "xxx.xxx.xxx.xxx.", ".x...x...x...x..", "................", "...x.......x....", "..xxx.....xxx...", ".xxxxx...xxxxx..", "xxx.xxx.xxx.xxx.", ".xxxxx...xxxxx..", "..xxx.....xxx...", "...x.......x....", "................"];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        if (y % 16 < 12 && row[y % 16][x % 16] === "x") c.fillRect(x * k, y * k, k * 0.92, k * 0.92);
      }
    },
  };
  // [papir, mønster, mønstertype, er mønsteret folie, sløyfe]
  const PAPERS = {
    jul: [
      ["#c4122a", "#ffd36a", "stjerner", 1, "#ffc93d"],
      ["#0d6b3c", "#f6fff4", "traer", 0, "#e01f35"],
      ["#fbf6ec", "#d3162f", "striper", 0, "#d3162f"],
      ["#17469e", "#dff1ff", "snofnugg", 1, "#f2f7ff"],
      ["#e9b53a", "#fff3c2", "prikker", 1, "#c4122a"],
      ["#b3142b", "#fff8ee", "strikk", 0, "#fff4df"],
      ["#0f7d74", "#ffd97a", "skra", 1, "#ffd05a"],
      ["#5b2a8c", "#ffcf6b", "stjerner", 1, "#ff8fc4"],
      ["#0f5c37", "#e2203a", "ruter", 0, "#ffc93d"],
      ["#e4547f", "#fff2f6", "snofnugg", 0, "#fff6fa"],
    ],
    paske: [
      ["#ffd23f", "#ffffff", "prikker", 0, "#8a4fd0"],
      ["#8fd16a", "#fff9d0", "skra", 0, "#ffcf33"],
      ["#b98be8", "#fff3b0", "stjerner", 1, "#ffe066"],
      ["#7cc8f2", "#ffffff", "striper", 0, "#ff8fb8"],
      ["#ff9ec0", "#ffffff", "ruter", 0, "#7ccf5a"],
    ],
  };
  let papers = null;
  function getPapers() {
    if (papers) return papers;
    papers = (PAPERS[window.Minispill && window.Minispill.themeKey] || PAPERS.jul).map(([paper, ink, kind, foil, bow]) => {
      const paint = (bg, fg) => (c, s) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, s, s);
        c.fillStyle = c.strokeStyle = fg;
        PATTERNS[kind](c, s);
      };
      // Grønn kanal er ruhet, blå er metall
      const mapR = canvasTexture(256, paint("rgb(0,88,26)", foil ? "rgb(0,56,235)" : "rgb(0,105,10)"), false);
      return {
        color: bow,
        paper: new T3.MeshStandardMaterial({
          map: canvasTexture(512, paint(paper, ink)), roughnessMap: mapR, metalnessMap: mapR, roughness: 1, metalness: 1, envMap: Tarn.env, envMapIntensity: 0.85,
        }),
        ribbon: new T3.MeshStandardMaterial({ color: bow, roughness: 0.24, metalness: 0.42, side: T3.DoubleSide, envMap: Tarn.env, envMapIntensity: 1.15 }),
      };
    });
    return papers;
  }

  // ---------- Sløyfe ----------
  // Et bånd som følger en bane, bredt langs z og smalere ved knuten
  function strip(fn, n, width) {
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const [x, y] = fn(t);
      const w = width(t) / 2;
      pos.push(x, y, -w, x, y + w * 0.18, 0, x, y, w);
      if (i < n) {
        const a = i * 3;
        idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4);
      }
    }
    const g = new T3.BufferGeometry();
    g.setAttribute("position", new T3.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  let bowGeo = null;
  function getBow() {
    if (bowGeo) return bowGeo;
    const list = [];
    const loop = (len, high, yaw, lift) => {
      const g = strip(
        (t) => [len * Math.sin(Math.PI * t) ** 0.8, 0.04 + lift + high * (0.5 - 0.5 * Math.cos(Math.PI * 2 * t * 0.5)) * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.4],
        22, (t) => 0.07 + 0.15 * Math.sin(Math.PI * t) ** 0.7
      );
      list.push(part(g, "#ffffff", { r: [0, yaw, 0] }));
    };
    for (let i = 0; i < 4; i++) loop(0.42, 0.24, Math.PI / 4 + (i * Math.PI) / 2, 0);
    for (let i = 0; i < 4; i++) loop(0.3, 0.32, (i * Math.PI) / 2, 0.03);
    for (const a of [0.35, 2.3, 4.4]) {
      const g = strip((t) => [0.55 * t, 0.05 + 0.05 * Math.sin(t * 7) * (1 - t * 0.5)], 12, () => 0.13);
      list.push(part(g, "#ffffff", { r: [0, a, 0] }));
    }
    list.push(part(new T3.SphereGeometry(0.075, 12, 8), "#ffffff", { p: [0, 0.13, 0], s: [1.1, 0.9, 1.1] }));
    bowGeo = merge(list);
    return bowGeo;
  }

  function makeGift(spec, kind) {
    const mats = getPapers()[kind % getPapers().length];
    const g = new T3.Group();
    const { w, h, d } = spec;
    const box = new T3.Mesh(roundedBox(w, h, d, 0.05), mats.paper);
    const rw = 0.2, lip = 0.018;
    const band = merge([
      part(roundedBox(w + lip * 2, h + lip, rw, 0.03), "#ffffff"),
      part(roundedBox(rw, h + lip, d + lip * 2, 0.03), "#ffffff"),
    ]);
    const ribbon = new T3.Mesh(band, mats.ribbon);
    const bow = new T3.Mesh(getBow(), mats.ribbon);
    bow.position.y = h / 2;
    bow.rotation.y = 0.4;
    [box, ribbon, bow].forEach((m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); });
    g.userData = { bow, color: mats.color, dispose() { box.geometry.dispose(); band.dispose(); } };
    return g;
  }

  // ---------- Luftballongen med nissen ----------
  function makeBalloon() {
    const g = new T3.Group();
    // Ballongen: en julekule med lys inni
    const profile = [];
    for (let i = 0; i <= 30; i++) {
      const t = i / 30;
      const a = Math.PI * t;
      const r = 1.18 * Math.sin(a) ** 0.92 * (1 + 0.18 * Math.cos(a)) + 0.3 * smooth(0.82, 1, t);
      profile.push(new T3.Vector2(Math.max(0.001, r), 2.15 + 1.25 * Math.cos(a)));
    }
    const skin = new T3.LatheGeometry(profile, 96);
    const pos = skin.attributes.position, uv = skin.attributes.uv;
    const col = new Float32Array(pos.count * 3);
    const c = new T3.Color();
    const paske = window.Minispill && window.Minispill.themeKey === "paske";
    const A = new T3.Color(paske ? "#ffc928" : "#c9102b"), B = new T3.Color(paske ? "#8fd16a" : "#fff3e2"), G = new T3.Color("#ffc23a");
    for (let i = 0; i < pos.count; i++) {
      const u = uv.getX(i), y = pos.getY(i);
      // 12 buede felter som på en ekte ballong
      const gore = Math.abs(Math.sin(u * Math.PI * 12));
      const k = 0.94 + 0.06 * Math.sqrt(gore);
      pos.setX(i, pos.getX(i) * k);
      pos.setZ(i, pos.getZ(i) * k);
      c.copy(Math.floor(u * 12 + 1e-4) % 2 ? A : B);
      if (Math.abs(y - 2.12) < 0.13) c.copy(G);
      // Flammen lyser opp duken nedenfra
      const glow = smooth(3.1, 0.9, y);
      c.multiplyScalar(0.4 + glow * 0.75);
      c.toArray(col, i * 3);
    }
    skin.setAttribute("color", new T3.BufferAttribute(col, 3));
    skin.computeVertexNormals();
    const skinMat = new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, side: T3.DoubleSide, envMap: Tarn.env, envMapIntensity: 0.55 });
    // Fargen lyser også litt av seg selv
    skinMat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vColor.rgb * vec3(.5, .3, .18);");
    };
    g.add(new T3.Mesh(skin, skinMat));

    const basket = canvasTexture(128, (x, s) => {
      x.fillStyle = "#6b3f1d"; x.fillRect(0, 0, s, s);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        x.fillStyle = (i + j) % 2 ? "#a86d36" : "#8a5427";
        x.beginPath(); x.roundRect((i * s) / 8 + 1, (j * s) / 8 + 2, s / 8 - 2, s / 8 - 4, 4); x.fill();
      }
    });
    basket.repeat.set(4, 1);
    const wall = new T3.Mesh(new T3.CylinderGeometry(0.4, 0.33, 0.42, 24, 1, true), new T3.MeshStandardMaterial({ map: basket, roughness: 0.8, side: T3.DoubleSide }));
    wall.position.y = 0.02;
    g.add(wall);

    const solid = [];
    const add = (geo, color, p, r, s) => solid.push(part(geo, color, { p, r, s }));
    add(new T3.CylinderGeometry(0.33, 0.33, 0.04, 24), "#5a3417", [0, -0.18, 0]);
    add(new T3.TorusGeometry(0.41, 0.045, 8, 28), "#d9a441", [0, 0.24, 0], [Math.PI / 2, 0, 0]);
    add(new T3.TorusGeometry(0.34, 0.04, 8, 28), "#d9a441", [0, -0.17, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      add(new T3.CylinderGeometry(0.012, 0.012, 0.78, 5), "#e8c98a", [Math.cos(a) * 0.37, 0.6, Math.sin(a) * 0.37]);
    }
    // Nissen
    const hatColor = paske ? "#8a4fd0" : "#d3122c";
    add(new T3.SphereGeometry(0.2, 18, 12), hatColor, [0, 0.2, 0], null, [1, 1.1, 0.9]);
    add(new T3.SphereGeometry(0.145, 18, 14), "#f2b48c", [0, 0.44, 0]);
    add(new T3.SphereGeometry(0.15, 16, 12), "#ffffff", [0, 0.37, 0.045], null, [0.95, 0.9, 0.8]);
    add(new T3.SphereGeometry(0.034, 10, 8), "#e88a6a", [0, 0.45, 0.16]);
    for (const x of [-1, 1]) {
      add(new T3.SphereGeometry(0.019, 8, 6), "#1c1414", [x * 0.055, 0.485, 0.131]);
      add(new T3.SphereGeometry(0.05, 10, 8), "#ffffff", [x * 0.042, 0.418, 0.15], [0, 0, x * -0.5], [1.2, 0.55, 0.6]);
      add(new T3.CapsuleGeometry(0.05, 0.2, 4, 10), hatColor, [x * 0.21, 0.26, 0.17], [1.05, 0, x * 0.35]);
      add(new T3.SphereGeometry(0.058, 10, 8), "#ffffff", [x * 0.23, 0.285, 0.33]);
    }
    add(new T3.TorusGeometry(0.135, 0.042, 8, 20), "#ffffff", [0, 0.53, 0], [Math.PI / 2, 0, 0]);
    add(new T3.ConeGeometry(0.14, 0.3, 18, 1), hatColor, [0.02, 0.68, -0.01], [0, 0, -0.14]);
    add(new T3.SphereGeometry(0.052, 10, 8), "#ffffff", [0.05, 0.84, -0.01]);
    // Lykter rundt kurven
    const solidMesh = new T3.Mesh(merge(solid), new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
    g.add(solidMesh);
    const bulbs = [];
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const cc = new T3.Color(["#ff3b30", "#ffd23f", "#3ddc6a", "#48a8ff"][i % 4]).multiplyScalar(2.2);
      bulbs.push(part(new T3.SphereGeometry(0.032, 8, 6), cc, { p: [Math.cos(a) * 0.445, 0.16 - Math.abs(Math.sin(a * 3)) * 0.07, Math.sin(a) * 0.445] }));
    }
    g.add(new T3.Mesh(merge(bulbs), new T3.MeshBasicMaterial({ vertexColors: true })));

    const flame = new T3.Mesh(new T3.SphereGeometry(0.075, 12, 10), new T3.MeshBasicMaterial({ color: new T3.Color(4, 2, 0.6) }));
    flame.position.y = 1.02;
    g.add(flame);
    const light = new T3.PointLight("#ffb45e", 14, 12, 1.5);
    light.position.y = 0.98;
    g.add(light);
    g.traverse((m) => { if (m.isMesh && m !== flame) m.castShadow = true; });

    // Tauet og kroken
    const rope = new T3.Mesh(new T3.CylinderGeometry(0.022, 0.022, 1, 6), new T3.MeshStandardMaterial({ color: "#f3d9a0", roughness: 0.8 }));
    const hook = new T3.Mesh(new T3.TorusGeometry(0.075, 0.022, 8, 16, Math.PI * 1.5), new T3.MeshStandardMaterial({ color: "#ffcf5a", envMap: Tarn.env, metalness: 0.9, roughness: 0.2 }));
    return { group: g, flame, light, rope, hook, elf: solidMesh };
  }
  function smooth(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  Object.assign(Tarn, { part, merge, rng, canvasTexture, smooth, makeGift, makeBalloon, roundedBox });
})();
