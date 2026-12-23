/* Pepperkakerace: landskapet rundt banen. Himmel, nordlys, snø, godteri, hus og lys. */
(function () {
  "use strict";
  const T3 = window.THREE;
  const Race = window.PepperkakeRace;
  const { track, part, merge, rng, tex } = Race;
  const V = T3.Vector3;

  // ---------- Støy til terreng ----------
  function hash(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  const CENTER = { x: 45, z: -22 };
  const smooth = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  function groundInfo(x, z) {
    const near = track.nearest(x, z);
    const r = Math.hypot(x - CENTER.x, z - CENTER.z);
    const hills = 3 + noise(x * 0.018, z * 0.018) * 15 + noise(x * 0.06, z * 0.06) * 4 + smooth(255, 420, r) * 60;
    const edge = smooth(15, 52, near.dist);
    return { y: (near.y - 1.3) * (1 - edge) + hills * edge, dist: near.dist };
  }

  // ---------- Lamper: lysflekker som males rett i snøen og veien (gratis for mobilen) ----------
  const lamps = [];
  function lamp(x, y, z, color, radius, power) {
    lamps.push({ x, y, z, c: new T3.Color(color).multiplyScalar((power || 1) * 0.6), r: radius });
  }
  function paintGlow(geo) {
    const pos = geo.attributes.position;
    const glow = new Float32Array(pos.count * 3);
    for (const l of lamps) {
      for (let i = 0; i < pos.count; i++) {
        const dx = pos.getX(i) - l.x;
        if (dx > l.r || dx < -l.r) continue;
        const dz = pos.getZ(i) - l.z;
        const q = 1 - (dx * dx + dz * dz) / (l.r * l.r);
        if (q <= 0) continue;
        const f = q * q;
        glow[i * 3] += l.c.r * f;
        glow[i * 3 + 1] += l.c.g * f;
        glow[i * 3 + 2] += l.c.b * f;
      }
    }
    geo.setAttribute("glow", new T3.BufferAttribute(glow, 3));
  }
  // Legger lampelyset til et vanlig materiale, og glitter i snøen om ønskelig.
  function withGlow(mat, glitter) {
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 glow; varying vec3 vGlow; varying vec3 vWp;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = glow; vWp = (modelMatrix * vec4(position, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vGlow; varying vec3 vWp;" +
          "float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * diffuseColor.rgb;" +
          (glitter
            ? `float gd = length(vWp - cameraPosition);
               vec3 gc = floor(vWp * 7.0);
               float gh = h31(gc);
               float tw = sin(gh * 400.0 + dot(normalize(vWp - cameraPosition), vec3(90.0, 60.0, 90.0)));
               vec3 gf = fract(vWp * 7.0) - .5;
               totalEmissiveRadiance += vec3(.9, .95, 1.2) * step(.965, gh) * smoothstep(.75, 1.0, tw) * smoothstep(.4, .0, length(gf)) * smoothstep(55.0, 8.0, gd) * 2.2;`
            : ""));
    };
    mat.customProgramCacheKey = () => "glow" + (glitter ? 1 : 0);
    return mat;
  }

  // ---------- Himmel ----------
  const MOON = new V(-0.42, 0.44, 0.79).normalize();
  const skyUniforms = { time: { value: 0 }, moon: { value: MOON } };
  function makeSky() {
    const mat = new T3.ShaderMaterial({
      side: T3.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
      vertexShader: "varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }",
      fragmentShader: `
        varying vec3 vDir; uniform float time; uniform vec3 moon;
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          vec3 d = normalize(vDir);
          float e = max(d.y, 0.0);
          vec3 col = mix(vec3(.30,.13,.36), vec3(.045,.06,.21), smoothstep(0., .32, e));
          col = mix(col, vec3(.012,.018,.075), smoothstep(.25, .9, e));
          vec2 a = normalize(d.xz + 1e-4);
          // Nordlys: tre gardiner med skarp underkant og stråler oppover
          vec3 au = vec3(0);
          for (int i = 0; i < 3; i++) {
            float k = float(i);
            float wob = n(a * (1.7 + k * .6) + vec2(k * 9.1, time * .035));
            float wave = n(a * 5.5 + vec2(time * .07 + k * 4., -time * .03));
            float base = .10 + k * .13 + wob * .24 + wave * .07;
            float t = (e - base) / (.26 + .12 * wob);
            float rays = .45 + .75 * n(a * (46. + k * 14.) + vec2(time * .25, k * 7.));
            float body = smoothstep(-.05, .04, t) * exp(-max(t, 0.) * 3.2) * rays;
            float patchy = smoothstep(.28, .72, n(a * 1.6 + vec2(k * 3.3 + time * .02, 5.)));
            vec3 c = mix(vec3(.10, 1., .52), vec3(.55, .22, 1.), smoothstep(.12, .85, t));
            c = mix(c, vec3(1., .25, .6), smoothstep(.03, -.04, t) * .7);
            au += c * body * patchy * (1.05 - k * .2);
          }
          col += au * .95;
          // Stjerner
          vec3 q = d * 150.; vec3 id = floor(q);
          float s = h(id.xy + id.z * 17.3);
          if (s > .985) col += vec3(.9,.95,1.) * smoothstep(.42, .0, length(fract(q) - .5)) * (.6 + .4 * sin(time * 2. + s * 9000.)) * smoothstep(.02,.2,d.y) * 1.2;
          // Måne med krater, litt som en melisdrysset kake
          float m = dot(d, moon);
          vec3 side = normalize(cross(moon, vec3(0,1,0))); vec3 upv = cross(side, moon);
          vec2 mp = vec2(dot(d, side), dot(d, upv)) / .062;
          float disc = smoothstep(1., .96, length(mp)) * step(0., m);
          float crater = n(mp * 2.6 + 7.) * .5 + n(mp * 6. + 3.) * .25;
          col = mix(col, vec3(1.7, 1.55, 1.2) * (.62 + crater * .7), disc);
          col += vec3(.55,.5,.62) * pow(max(m, 0.), 220.) * .5 + vec3(.25,.22,.4) * pow(max(m, 0.), 18.) * .35;
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    const sky = new T3.Mesh(new T3.SphereGeometry(10, 48, 32), mat);
    sky.frustumCulled = false;
    sky.renderOrder = 10; // tegnes sist, bare der ingenting dekker den
    return sky;
  }

  // ---------- Bånd langs banen (vei, kanter, snøskuldre) ----------
  function ribbon(profile, vRepeat) {
    const n = Math.floor(track.N / 1.0);
    const w = profile.length;
    const pos = new Float32Array((n + 1) * w * 3);
    const uv = new Float32Array((n + 1) * w * 2);
    const idx = [];
    const p = new V();
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * track.length;
      for (let j = 0; j < w; j++) {
        track.point(s, profile[j][0], profile[j][1], p);
        p.toArray(pos, (i * w + j) * 3);
        uv[(i * w + j) * 2] = profile[j][2] === undefined ? j / (w - 1) : profile[j][2];
        uv[(i * w + j) * 2 + 1] = (i / n) * vRepeat;
        if (i < n && j < w - 1) {
          const a = i * w + j;
          idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
        }
      }
    }
    const g = new T3.BufferGeometry();
    g.setAttribute("position", new T3.BufferAttribute(pos, 3));
    g.setAttribute("uv", new T3.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function build(scene) {
    const r = rng(2412);
    const L = track.length;
    const std = (o) => new T3.MeshStandardMaterial(o);
    const M = {
      biscuit: Race.carMaterials().biscuit,
      gloss: std({ vertexColors: true, roughness: 0.3, envMapIntensity: 1 }),
      sugar: std({ vertexColors: true, roughness: 0.75, envMapIntensity: 0.5 }),
      light: new T3.MeshBasicMaterial({ vertexColors: true }),
      stripes: std({ map: tex.stripes(), roughness: 0.25, envMapIntensity: 1 }),
    };
    const spots = []; // opptatte plasser, så ting ikke havner oppå hverandre
    const free = (x, z, rad) => spots.every((s) => (s.x - x) ** 2 + (s.z - z) ** 2 > (s.r + rad) ** 2);
    const take = (x, z, rad) => spots.push({ x, z, r: rad });
    const o = new T3.Object3D();
    const p = new V();

    // Mange like ting deles i ruter på kartet, så bare de som er i bildet tegnes.
    function scatter(geo, mat, items, shadow) {
      const cells = {};
      items.forEach((it) => {
        const key = Math.floor((it.x + 400) / 130) + ":" + Math.floor((it.z + 400) / 130);
        (cells[key] = cells[key] || []).push(it);
      });
      Object.values(cells).forEach((list) => {
        const im = new T3.InstancedMesh(geo, mat, list.length);
        list.forEach((it, i) => {
          o.position.set(it.x, it.y, it.z);
          o.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0, "YXZ");
          o.scale.setScalar(it.s || 1);
          o.updateMatrix();
          im.setMatrixAt(i, o.matrix);
          if (it.color) im.setColorAt(i, it.color);
        });
        im.castShadow = !!shadow;
        im.computeBoundingSphere();
        scene.add(im);
      });
    }
    // Plass ved siden av banen, vendt mot veien
    function beside(s, d, extra) {
      track.point(s, d, 0, p);
      const sm = track.sample(s, track.makeSample());
      const f = sm.right.clone().multiplyScalar(-Math.sign(d));
      return Object.assign({ x: p.x, z: p.z, y: groundInfo(p.x, p.z).y - 0.15, ry: Math.atan2(f.x, f.z) }, extra);
    }
    const okSide = (it, min) => track.nearest(it.x, it.z).dist > min;

    // ---------- Pepperkakehus ----------
    const houses = [];
    const houseAt = (s, d, size) => {
      const h = beside(s, d, { s: size });
      if (!okSide(h, 17 + size * 1.5) || !free(h.x, h.z, 6 * size)) return;
      take(h.x, h.z, 6 * size);
      h.y -= 0.3;
      h.ry += (r() - 0.5) * 0.5;
      houses.push(h);
      const fx = Math.sin(h.ry), fz = Math.cos(h.ry);
      lamp(h.x + fx * 7 * size, h.y, h.z + fz * 7 * size, "#ff9a3c", 15 * size, 0.75);
    };
    for (let i = 0; i < 9; i++) for (const side of [-1, 1]) houseAt(-70 + i * 21 + r() * 5, side * (23 + r() * 5), 1.05 + r() * 0.5);
    for (const f of [0.3, 0.33, 0.36, 0.52, 0.55, 0.7, 0.73, 0.76, 0.93]) for (const side of [-1, 1]) {
      if (r() < 0.75) houseAt(f * L + r() * 14, side * (25 + r() * 8), 1.1 + r() * 0.8);
    }
    {
      const wall = new T3.Shape();
      wall.moveTo(-3, 0); wall.lineTo(3, 0); wall.lineTo(3, 3.6); wall.lineTo(0, 6.6); wall.lineTo(-3, 3.6); wall.lineTo(-3, 0);
      const body = new T3.ExtrudeGeometry(wall, { depth: 7, bevelEnabled: false });
      body.translate(0, 0, -3.5);
      const uv = body.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.22, uv.getY(i) * 0.22);
      const bis = [part(body, "#ffffff"), part(new T3.BoxGeometry(1, 2.4, 1), "#d9b8a0", { p: [1.6, 6.2, -1.8] })];
      const sug = [], glo = [], lig = [];
      const add = (list, geo, col, pp, rr, ss) => list.push(part(geo, col, { p: pp, r: rr, s: ss }));
      const slope = Math.atan2(3, 3);
      for (const x of [-1, 1]) {
        add(sug, new T3.BoxGeometry(5.1, 0.42, 7.9), "#ffffff", [x * 1.72, 5.12, 0], [0, 0, -x * slope]);
        for (let i = 0; i < 9; i++) add(sug, new T3.SphereGeometry(0.38 + (i % 3) * 0.08, 8, 6), "#ffffff", [x * 3.5, 3.24, -3.7 + i * 0.92], null, [0.8, 1.5 + (i % 2) * 0.8, 1]);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) add(glo, new T3.SphereGeometry(0.36, 10, 6), Race.SWEETS[(i * 2 + j + (x > 0 ? 3 : 0)) % 6], [x * (1.05 + j * 1.35), 6.1 - j * 1.38, -2.7 + i * 1.8]);
        add(glo, new T3.CylinderGeometry(0.2, 0.2, 3.6, 8), "#e01535", [x * 2.95, 1.8, 3.6]);
        for (let i = 0; i < 4; i++) add(glo, new T3.CylinderGeometry(0.215, 0.215, 0.4, 8), "#ffffff", [x * 2.95, 0.5 + i * 0.85, 3.6], [0, 0, 0.25]);
      }
      add(sug, new T3.CylinderGeometry(0.34, 0.34, 7.9, 8), "#ffffff", [0, 6.85, 0], [Math.PI / 2, 0, 0]);
      add(sug, new T3.BoxGeometry(1.35, 0.4, 1.35), "#ffffff", [1.6, 7.5, -1.8]);
      // Dør og varme vinduer
      add(glo, new T3.CylinderGeometry(0.85, 0.85, 0.16, 20, 1, false, 0, Math.PI), "#8c1127", [0, 1.75, 3.52], [Math.PI / 2, Math.PI / 2, 0]);
      add(glo, new T3.BoxGeometry(1.7, 1.75, 0.16), "#8c1127", [0, 0.88, 3.52]);
      add(sug, new T3.TorusGeometry(0.9, 0.1, 6, 16, Math.PI), "#ffffff", [0, 1.75, 3.6]);
      add(glo, new T3.SphereGeometry(0.11, 8, 6), "#ffd23f", [0.55, 1.15, 3.68]);
      const warm = new T3.Color(2.1, 0.95, 0.2);
      const windowAt = (x, y, z, ry, w) => {
        const c = Math.cos(ry), s = Math.sin(ry);
        add(lig, new T3.BoxGeometry(w, w, 0.08), warm, [x, y, z], [0, ry, 0]);
        for (const k of [-1, 0, 1]) {
          add(sug, new T3.BoxGeometry(0.1, w + 0.2, 0.14), "#ffffff", [x + c * k * w / 2, y, z - s * k * w / 2], [0, ry, 0]);
          add(sug, new T3.BoxGeometry(w + 0.2, 0.1, 0.14), "#ffffff", [x, y + k * w / 2, z], [0, ry, 0]);
        }
      };
      windowAt(-1.85, 1.9, 3.53, 0, 1.05); windowAt(1.85, 1.9, 3.53, 0, 1.05); windowAt(0, 4.4, 3.53, 0, 1.1);
      for (const z of [-1.8, 1.4]) { windowAt(3.03, 1.9, z, Math.PI / 2, 1.2); windowAt(-3.03, 1.9, z, -Math.PI / 2, 1.2); }
      scatter(merge(bis), M.biscuit, houses, true);
      scatter(merge(sug), M.sugar, houses, true);
      scatter(merge(glo), M.gloss, houses);
      scatter(merge(lig), M.light, houses);
    }

    // ---------- Kjempegrana midt i banen ----------
    const big = { x: 72, z: -92 };
    big.y = groundInfo(big.x, big.z).y - 1;
    take(big.x, big.z, 24);
    lamp(big.x, big.y, big.z, "#ffb45e", 60, 0.7);
    {
      const parts = [], bulbs = [];
      for (let i = 0; i < 7; i++) {
        const rad = 19 - i * 2.5, y = 8 + i * 5.6;
        parts.push(part(new T3.ConeGeometry(rad, 10, 28, 1), i % 2 ? "#146b3c" : "#187a45", { p: [0, y + 2, 0] }));
        parts.push(part(new T3.TorusGeometry(rad * 0.97, 0.75, 6, 36), "#f6fbff", { p: [0, y - 2.9, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.8] }));
      }
      parts.push(part(new T3.CylinderGeometry(2.4, 3, 8, 12), "#6b3517", { p: [0, 2, 0] }));
      const colors = [[3, 0.15, 0.2], [3.2, 1.6, 0.2], [0.15, 2.2, 0.7], [0.2, 0.9, 3.4], [2.6, 0.25, 2.2]];
      for (let i = 0; i < 230; i++) {
        const t = i / 230, y = 5 + t * 41;
        const layer = Math.min(6, Math.max(0, (y - 5) / 5.6));
        const f = 1 - (layer % 1) * 0.42;
        const rad = (19 - Math.floor(layer) * 2.5) * f + 0.4;
        const a = t * 75;
        bulbs.push(part(new T3.SphereGeometry(0.42, 6, 5), new T3.Color(...colors[i % 5]), { p: [Math.cos(a) * rad, y, Math.sin(a) * rad] }));
      }
      const star = new T3.Shape();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? 1.6 : 3.9;
        i ? star.lineTo(Math.cos(a) * q, Math.sin(a) * q) : star.moveTo(Math.cos(a) * q, Math.sin(a) * q);
      }
      const sg = new T3.ExtrudeGeometry(star, { depth: 0.8, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.5 });
      bulbs.push(part(sg, new T3.Color(5, 3.3, 0.9), { p: [0, 52, -0.4] }));
      const tree = new T3.Group();
      tree.add(new T3.Mesh(merge(parts), M.sugar), new T3.Mesh(merge(bulbs), M.light));
      tree.position.set(big.x, big.y, big.z);
      scene.add(tree);
    }

    // ---------- Pepperkakemenn som heier ----------
    {
      const man = Race.gingerMan("#19a552");
      const list = [];
      [0.045, 0.16, 0.285, 0.42, 0.5, 0.655, 0.8, 0.9].forEach((f, i) => {
        const m = beside(f * L, (i % 2 ? 1 : -1) * 18, { s: 3.3 });
        if (!okSide(m, 15) || !free(m.x, m.z, 3)) return;
        take(m.x, m.z, 3.5);
        lamp(m.x, m.y, m.z, "#ffd9a0", 13, 0.5);
        list.push(m);
      });
      scatter(man.biscuit, M.biscuit, list, true);
      scatter(man.icing, M.gloss, list);
    }

    // ---------- Kjærlighet på pinne (lyser svakt) ----------
    const LOLLY = ["#ff2f6d", "#23c483", "#ff9b1f", "#7d5bff", "#19a8ff"];
    LOLLY.forEach((color, ci) => {
      const list = [];
      for (let i = 0; i < 15; i++) {
        const side = r() < 0.5 ? -1 : 1;
        const it = beside(r() * L, side * (13.5 + r() * 9), { s: 0.8 + r() * 0.9 });
        if (!okSide(it, 13) || !free(it.x, it.z, 2)) continue;
        take(it.x, it.z, 2);
        const sm = track.sample(track.nearest(it.x, it.z).i / track.N * L, track.makeSample());
        it.ry = Math.atan2(-sm.tan.x, -sm.tan.z) + (r() - 0.5) * 0.6; // forsiden mot bilen som kommer
        it.rz = (r() - 0.5) * 0.14;
        list.push(it);
        lamp(it.x, it.y, it.z, color, 11, 0.8);
      }
      const t = tex.swirl(color);
      const disc = new T3.SphereGeometry(1.75, 28, 14);
      const uv = disc.attributes.uv, ps = disc.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / 3.6 + 0.5, ps.getY(i) / 3.6 + 0.5);
      disc.scale(1, 1, 0.3);
      disc.translate(0, 6.6, 0);
      scatter(disc, std({ map: t, emissiveMap: t, emissive: "#ffffff", emissiveIntensity: 0.55, roughness: 0.18, envMapIntensity: 1.2 }), list, true);
      const stick = part(new T3.CylinderGeometry(0.14, 0.14, 5.4, 8), "#fff4e8", { p: [0, 2.4, 0] });
      const bow = part(new T3.TorusGeometry(0.3, 0.12, 6, 12), color, { p: [0, 4.75, 0], r: [Math.PI / 2, 0, 0] });
      scatter(merge([stick, bow]), M.gloss, list);
    });

    // ---------- Polkagrisstokker, noen med lyslenker over veien ----------
    const caneCurve = new T3.CatmullRomCurve3([[0, 0, 0], [0, 3, 0], [0, 6, 0], [0, 7.3, 0.35], [0, 8, 1.4], [0, 7.5, 2.5], [0, 6.7, 2.7]].map((a) => new V(...a)));
    const cane = new T3.TubeGeometry(caneCurve, 34, 0.36, 9);
    for (let i = 0, uv = cane.attributes.uv; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 2);
    const canes = [];
    const bulbs = [];
    const bulbColors = [[3.2, 0.15, 0.2], [3.4, 1.6, 0.2], [0.12, 2.2, 0.6], [0.2, 0.9, 3.4], [2.8, 0.25, 2.2]].map((c) => new T3.Color(...c));
    const tip = (it) => new V(it.x + Math.sin(it.ry) * 2.7, it.y + 6.7, it.z + Math.cos(it.ry) * 2.7);
    let prev = null;
    const STEP = 23;
    for (let i = 0; i < Math.floor(L / STEP); i++) {
      const s = i * STEP + 6;
      const f = s / L;
      const side = i % 2 ? 1 : -1;
      const it = beside(s, side * 11.6, { s: 1 });
      const tunnel = f > 0.405 && f < 0.485;
      if (!okSide(it, 10.5) || tunnel) { prev = null; continue; }
      it.y = track.point(s, side * 11.6, 0, p).y - 0.6;
      canes.push(it);
      take(it.x, it.z, 1.5);
      const lit = f < 0.17 || (f > 0.28 && f < 0.4) || (f > 0.5 && f < 0.58) || f > 0.68;
      const end = tip(it);
      if (lit && prev) {
        for (let j = 1; j < 15; j++) {
          const t = j / 15;
          bulbs.push({
            x: prev.x + (end.x - prev.x) * t, y: prev.y + (end.y - prev.y) * t - Math.sin(t * Math.PI) * 1.1,
            z: prev.z + (end.z - prev.z) * t, color: bulbColors[(i + j) % 5],
          });
        }
        lamp((prev.x + end.x) / 2, 0, (prev.z + end.z) / 2, "#ffb066", 19, 0.5);
      }
      prev = lit ? end : null;
    }
    scatter(cane, M.stripes, canes, true);
    scatter(new T3.SphereGeometry(0.2, 8, 6), new T3.MeshBasicMaterial(), bulbs);

    // ---------- Lysende godteritunnel ----------
    {
      const arches = [];
      const colors = [[2.2, 0.06, 0.5], [0.05, 1.5, 0.75], [2.2, 0.75, 0.04], [0.45, 0.16, 2.4]].map((c) => new T3.Color(...c));
      const a0 = 0.41 * L;
      const sm = track.makeSample();
      for (let i = 0; i < 22; i++) {
        const s = a0 + i * 6.2;
        track.sample(s, sm);
        const c = colors[i % 4];
        arches.push({ x: sm.pos.x, y: sm.pos.y - 0.6, z: sm.pos.z, ry: Math.atan2(sm.tan.x, sm.tan.z), color: c });
        lamp(sm.pos.x, 0, sm.pos.z, c.clone().multiplyScalar(0.55), 14, 0.9);
      }
      scatter(new T3.TorusGeometry(10.8, 0.24, 8, 40, Math.PI), new T3.MeshBasicMaterial(), arches);
      scatter(new T3.TorusGeometry(11.5, 0.5, 8, 40, Math.PI), std({ color: "#fff4f0", roughness: 0.35 }), arches.map((a) => Object.assign({}, a, { color: null })), true);
    }

    // ---------- Geleknapper, marshmallows og glaserte graner ----------
    {
      const drops = [], mallows = [], trees = [];
      const GUM = ["#ff2447", "#18c964", "#ffb300", "#a24bff", "#ff6a1f", "#17b6ff"].map((c) => new T3.Color(c));
      for (let i = 0; i < 330; i++) {
        const it = beside(r() * L, (r() < 0.5 ? -1 : 1) * (12.6 + r() * 12), { s: 0.55 + r() * r() * 1.8 });
        if (!okSide(it, 12 + it.s) || !free(it.x, it.z, it.s)) continue;
        take(it.x, it.z, it.s);
        if (i % 4) { it.color = GUM[i % 6]; drops.push(it); } else { it.rz = r() < 0.3 ? 1.57 : 0; it.s *= 0.9; mallows.push(it); }
      }
      for (let i = 0; i < 1500 && trees.length < 330; i++) {
        const a = r() * 6.283, q = Math.sqrt(r()) * 330;
        const x = CENTER.x + Math.cos(a) * q, z = CENTER.z + Math.sin(a) * q;
        const g = groundInfo(x, z);
        const s = 0.8 + r() * 1.3;
        if (g.dist < 19 || !free(x, z, 2.6 * s)) continue;
        take(x, z, 2.2 * s);
        trees.push({ x, z, y: g.y - 0.4, s, ry: r() * 6 });
      }
      const drop = merge([
        part(new T3.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#ffffff", { p: [0, 0.5, 0], s: [0.86, 1, 0.86] }),
        part(new T3.CylinderGeometry(0.86, 1.05, 0.7, 16, 1, true), "#ffffff", { p: [0, 0.18, 0] }),
      ]);
      const gum = std({ vertexColors: true, roughness: 0.4, envMapIntensity: 1.1 });
      // Sukkerkorn og litt lys gjennom geleen
      gum.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLp = position;");
        sh.fragmentShader = sh.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vLp; float gh(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }")
          .replace("#include <color_fragment>", "#include <color_fragment>\nfloat gr = step(.8, gh(floor(vLp * 26.0)));\nvec3 gel = diffuseColor.rgb; diffuseColor.rgb = mix(gel, vec3(1.0), gr * .55);")
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += gel * .22;");
      };
      scatter(drop, gum, drops, true);
      scatter(merge([
        part(new T3.CylinderGeometry(0.8, 0.8, 1.1, 18), "#ffe3ec", { p: [0, 0.55, 0] }),
        part(new T3.SphereGeometry(0.8, 18, 8), "#fff4f7", { p: [0, 1.08, 0], s: [1, 0.24, 1] }),
      ]), M.sugar, mallows, true);

      const tp = [part(new T3.CylinderGeometry(0.35, 0.45, 1.6, 7), "#6b3517", { p: [0, 0.6, 0] })];
      for (let i = 0; i < 4; i++) {
        const rad = 2.5 - i * 0.55, y = 2.3 + i * 1.5;
        tp.push(part(new T3.ConeGeometry(rad, 2.6, 11), i % 2 ? "#17663d" : "#1c7a49", { p: [0, y, 0] }));
        tp.push(part(new T3.ConeGeometry(rad * 0.74, 1.95, 11), "#f4faff", { p: [0, y + 0.42, 0], r: [0, 0.3, 0] }));
      }
      scatter(merge(tp), M.sugar, trees, true);
      const tl = [];
      for (let i = 0; i < 16; i++) {
        const layer = i % 4, a = i * 2.4, rad = (2.5 - layer * 0.55) * 0.97;
        tl.push(part(new T3.SphereGeometry(0.15, 5, 4), new T3.Color(...[[3, 0.4, 0.4], [3, 1.9, 0.5], [0.5, 1.4, 3]][i % 3]), { p: [Math.cos(a) * rad, 1.12 + layer * 1.5, Math.sin(a) * rad] }));
      }
      tl.push(part(new T3.SphereGeometry(0.32, 8, 6), new T3.Color(3.6, 2.4, 0.7), { p: [0, 8.2, 0] }));
      scatter(merge(tl), M.light, trees.filter((t, i) => i % 3 === 0));
    }

    // ---------- Målportal ----------
    {
      const sm = track.sample(0, track.makeSample());
      const gate = new T3.Group();
      gate.position.copy(sm.pos);
      gate.rotation.y = Math.atan2(sm.tan.x, sm.tan.z);
      for (const x of [-1, 1]) {
        const path = new T3.CatmullRomCurve3([[x * 11, -1, 0], [x * 11, 4, 0], [x * 11, 8.5, 0], [x * 9.8, 11, 0], [x * 7.5, 11.8, 0]].map((a) => new V(...a)));
        const g = new T3.TubeGeometry(path, 40, 0.75, 14);
        for (let i = 0, uv = g.attributes.uv; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 3);
        const m = new T3.Mesh(g, M.stripes);
        m.castShadow = true;
        gate.add(m);
      }
      const ban = tex.banner();
      const sign = new T3.Mesh(new T3.BoxGeometry(17, 3.1, 0.4), std({ map: ban, emissiveMap: ban, emissive: "#ffffff", emissiveIntensity: 0.55, roughness: 0.4 }));
      sign.position.y = 9.7;
      const lights = [];
      for (let i = 0; i < 25; i++) for (const y of [8, 11.4]) lights.push(part(new T3.SphereGeometry(0.17, 8, 6), new T3.Color(5, 3.2, 1.1), { p: [-8.4 + i * 0.7, y, 0] }));
      gate.add(sign, new T3.Mesh(merge(lights), M.light));
      // Sjakkrutet målstrek
      const checks = [];
      for (let i = 0; i < 14; i++) for (let j = 0; j < 3; j++) checks.push(part(new T3.PlaneGeometry(1, 1), (i + j) % 2 ? "#ffffff" : "#2a120a", { p: [-6.5 + i, 0.05, j - 1], r: [-Math.PI / 2, 0, 0] }));
      const line = new T3.Mesh(merge(checks), M.gloss);
      line.receiveShadow = true;
      gate.add(line);
      scene.add(gate);
      lamp(sm.pos.x, 0, sm.pos.z, "#ffc27a", 26, 0.8);
    }

    // ---------- Vei ----------
    const H = track.HALF;
    const roadProfile = [];
    for (let j = 0; j <= 8; j++) roadProfile.push([-H + (j / 8) * 2 * H, 0]);
    const glaze = tex.glaze();
    const addRibbon = (profile, rep, mat, shadow) => {
      const g = ribbon(profile, rep);
      paintGlow(g);
      const m = new T3.Mesh(g, mat);
      m.receiveShadow = shadow;
      m.frustumCulled = false;
      scene.add(m);
    };
    addRibbon(roadProfile, Math.round(L / 14), withGlow(std({ map: glaze, bumpMap: glaze, bumpScale: 1.5, roughness: 0.3, envMapIntensity: 0.9 })), true);
    const kerb = withGlow(std({ map: tex.stripes(), roughness: 0.35 }));
    const snowMat = withGlow(std({ color: "#d3dffa", roughness: 0.8, envMapIntensity: 0.6 }), true);
    for (const x of [-1, 1]) {
      // Radene må gå fra venstre mot høyre for at flatene skal vende opp
      const order = (list) => (x < 0 ? list.reverse() : list);
      addRibbon(order([[x * H, 0, 0], [x * (H + 0.15), 0.16, 0.1], [x * (H + 0.95), 0.18, 0.5], [x * (H + 1.15), -0.05, 0.6]]), Math.round(L / 2.2), kerb, true);
      addRibbon(order([[x * (H + 0.9), 0], [x * (H + 2.2), 0.12], [x * (H + 3.6), 0.3], [x * (H + 5.4), 0], [x * (H + 8), -1.4], [x * (H + 10), -3]]), 1, snowMat, true);
      const rail = [];
      for (let j = 0; j <= 7; j++) rail.push([x * (H + 3.35) - Math.cos((j / 7) * Math.PI * 2) * 0.17, 0.95 + Math.sin((j / 7) * Math.PI * 2) * 0.17, j / 7]);
      addRibbon(rail, Math.round(L / 1.4), withGlow(std({ map: tex.stripes(), roughness: 0.25, side: T3.DoubleSide })), false);
    }
    const posts = [];
    for (let s = 0; s < L; s += 5) for (const x of [-1, 1]) {
      track.point(s, x * (H + 3.35), 0, p);
      posts.push({ x: p.x, y: p.y, z: p.z });
    }
    scatter(part(new T3.CylinderGeometry(0.3, 0.34, 1.2, 9), "#fff0f4", { p: [0, 0.55, 0] }), M.sugar, posts, true);

    // Vaffelhopp
    const waffle = std({ map: tex.waffle(), roughness: 0.55 });
    const syrup = new T3.MeshBasicMaterial({ color: new T3.Color(3.4, 1.5, 0.3) });
    track.rampStarts.forEach((rs) => {
      const pos = [], uv = [], idx = [];
      const n = 14;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= 4; j++) {
        const s = rs + (i / n) * track.RAMP_LENGTH;
        track.point(s, -H + j * (H / 2), track.rampHeight(Math.min(s, rs + track.RAMP_LENGTH - 0.01)) + 0.03, p);
        pos.push(p.x, p.y, p.z);
        uv.push(j * 1.4, (i / n) * 5);
        if (i < n && j < 4) { const a = i * 5 + j; idx.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); }
      }
      // Bakkant ned til veien
      const base = pos.length / 3;
      for (let j = 0; j <= 4; j++) for (const h of [track.RAMP_HEIGHT + 0.03, -0.2]) {
        track.point(rs + track.RAMP_LENGTH, -H + j * (H / 2), h, p);
        pos.push(p.x, p.y, p.z);
        uv.push(j * 1.4, h);
        if (j < 4) { const a = base + j * 2 + (h < 0 ? 1 : 0); if (h > 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const g = new T3.BufferGeometry();
      g.setAttribute("position", new T3.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new T3.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new T3.Mesh(g, waffle);
      waffle.side = T3.DoubleSide;
      m.receiveShadow = true;
      scene.add(m);
      const lipPts = [];
      for (let j = 0; j <= 6; j++) lipPts.push(track.point(rs + track.RAMP_LENGTH, -H + (j / 6) * 2 * H, track.RAMP_HEIGHT + 0.08, new V()));
      scene.add(new T3.Mesh(new T3.TubeGeometry(new T3.CatmullRomCurve3(lipPts), 12, 0.13, 6), syrup));
    });

    // Turbofelt
    const padTex = tex.pad();
    const padMat = new T3.MeshBasicMaterial({ map: padTex, color: new T3.Color(1.9, 1.9, 1.9) });
    Race.items.pads.forEach((pad) => {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= 6; i++) for (let j = 0; j < 2; j++) {
        track.point(pad.s + i, pad.d + (j ? 1 : -1) * pad.half, 0.06, p);
        pos.push(p.x, p.y, p.z);
        uv.push(j, i / 6);
        if (i < 6 && !j) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const g = new T3.BufferGeometry();
      g.setAttribute("position", new T3.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new T3.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      scene.add(new T3.Mesh(g, padMat));
      track.point(pad.s + 3, pad.d, 0, p);
      lamp(p.x, 0, p.z, "#2fffc8", 7, 0.5);
    });

    // ---------- Terreng ----------
    {
      const SIZE = 860, SEG = 200;
      const g = new T3.PlaneGeometry(SIZE, SIZE, SEG, SEG);
      g.rotateX(-Math.PI / 2);
      g.translate(CENTER.x, 0, CENTER.z);
      const ps = g.attributes.position;
      for (let i = 0; i < ps.count; i++) ps.setY(i, groundInfo(ps.getX(i), ps.getZ(i)).y);
      g.computeVertexNormals();
      paintGlow(g);
      const m = new T3.Mesh(g, snowMat);
      m.receiveShadow = true;
      scene.add(m);
    }

    // ---------- Fjell av pepperkake med melis på toppen ----------
    {
      const pos = [], col = [], idx = [];
      const low = new T3.Color("#3a2350"), mid = new T3.Color("#5b3a78"), snow = new T3.Color("#b9c4f2"), c = new T3.Color();
      const n = 220, rows = 6;
      for (let layer = 0; layer < 2; layer++) {
        const base = pos.length / 3;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
          const peak = 45 + layer * 45 + Math.abs(noise(cx * 5 + layer * 9 + 20, cz * 5 + 20) - 0.5) * 150 + noise(cx * 17 + 40, cz * 17 + 40) * 30;
          for (let j = 0; j < rows; j++) {
            const t = j / (rows - 1);
            const rad = 470 + layer * 90 + t * 60 + noise(i * 0.7, j * 1.3 + layer * 5) * 22;
            pos.push(CENTER.x + cx * rad, -20 + peak * t, CENTER.z + cz * rad);
            c.copy(low).lerp(mid, t);
            if (peak * t > 62 + noise(i * 0.9, layer) * 22) c.copy(snow).multiplyScalar(0.7 + noise(i * 1.7, j) * 0.45);
            if (layer) c.lerp(low, 0.35);
            c.toArray(col, col.length);
            if (i < n && j < rows - 1) { const q = base + i * rows + j; idx.push(q, q + 1, q + rows, q + 1, q + rows + 1, q + rows); }
          }
        }
      }
      const g = new T3.BufferGeometry();
      g.setAttribute("position", new T3.Float32BufferAttribute(pos, 3));
      g.setAttribute("color", new T3.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      scene.add(new T3.Mesh(g, new T3.MeshBasicMaterial({ vertexColors: true, fog: false, side: T3.DoubleSide })));
    }

    // ---------- Snøfall ----------
    const snowUniforms = { time: { value: 0 }, cam: { value: new V() }, size: { value: 1 } };
    {
      const n = 1500, pos = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i++) pos[i] = r();
      const g = new T3.BufferGeometry();
      g.setAttribute("position", new T3.BufferAttribute(pos, 3));
      const pt = new T3.Points(g, new T3.ShaderMaterial({
        uniforms: snowUniforms, transparent: true, depthWrite: false,
        vertexShader: `uniform float time, size; uniform vec3 cam; varying float a;
          void main(){ vec3 box = vec3(70., 36., 70.);
            vec3 q = position * box + vec3(sin(time * .7 + position.y * 40.) * 1.2 + time * 1.5, -time * (2.2 + position.x * 2.), cos(time * .5 + position.x * 40.));
            q = mod(q - cam, box) - box * .5 + cam;
            vec4 m = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * m;
            a = smoothstep(1.5, 6., -m.z) * smoothstep(36., 20., -m.z);
            gl_PointSize = size * (.7 + position.z) * 90. / max(-m.z, 1.); }`,
        fragmentShader: "varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(.95, .97, 1.1, smoothstep(.5, .1, d) * a * .75); }",
      }));
      pt.frustumCulled = false;
      scene.add(pt);
    }

    const sky = makeSky();
    scene.add(sky);
    scene.fog = new T3.FogExp2("#2c1f58", 0.0036);
    scene.environmentIntensity = 0.7;

    scene.add(new T3.HemisphereLight("#7f92ff", "#6a3a70", 0.75));
    const moon = new T3.DirectionalLight("#c4d0ff", 1.55);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1536, 1536);
    const cam = moon.shadow.camera;
    cam.left = cam.bottom = -46;
    cam.right = cam.top = 46;
    cam.near = 1;
    cam.far = 220;
    moon.shadow.bias = -0.0006;
    moon.shadow.normalBias = 0.05;
    scene.add(moon, moon.target);

    return {
      moon,
      // Speilinger i glasur og lakk kommer fra en egen liten scene med bare himmelen
      environment(renderer) {
        const s = new T3.Scene();
        s.add(makeSky());
        const pm = new T3.PMREMGenerator(renderer);
        scene.environment = pm.fromScene(s, 0.02, 1, 50).texture;
        pm.dispose();
      },
      update(time, focus, camera, pixelHeight) {
        skyUniforms.time.value = time;
        snowUniforms.time.value = time;
        snowUniforms.cam.value.copy(camera.position);
        snowUniforms.size.value = pixelHeight / 900;
        padTex.offset.y = -time * 1.6;
        // Skyggekartet følger bilen i hele steg, så skyggene ikke flimrer
        const q = 92 / 1536 * 8;
        moon.target.position.set(Math.round(focus.x / q) * q, Math.round(focus.y / q) * q, Math.round(focus.z / q) * q);
        moon.position.copy(moon.target.position).addScaledVector(MOON, 110);
      },
    };
  }

  Race.buildWorld = build;
  Race.groundInfo = groundInfo;
})();
