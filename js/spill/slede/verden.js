/* Nissens sledetur: himmelen, byen og landskapet. Verden lages i ruter på 100 meter etter hvert som sleden flyr mot -z. */
(function () {
  "use strict";
  const T3 = window.THREE;
  const S = window.Sledetur;
  const { part, merge, branches, bend, BEND, bendUniform, canvasTexture, rng } = S;
  const V = T3.Vector3;
  const CH = 100, SLOTS = 6; // rutelengde og antall ruter som finnes samtidig
  const MOON = new V(-0.2, 0.235, -0.95).normalize();
  const LIGHT = new V(-0.5, 0.72, -0.62).normalize(); // litt høyere enn månen, så skyggene ikke blir uendelige

  // ---------- Kart ----------
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function hash(x, y) { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    let u = x - ix, v = y - iy;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const road = (z) => Math.sin(z * 0.011) * 3.4 + Math.sin(z * 0.0047 + 1) * 2.4;
  // Landskapet veksler: landsby, skog, by langs en frossen elv, skog ...
  const CYCLE = 1100;
  const phase = (z) => ((((-z) % CYCLE) + CYCLE) % CYCLE);
  const iceAt = (z) => { const p = phase(z); return smooth(520, 570, p) * (1 - smooth(870, 920, p)); };
  const woodsAt = (z) => { const p = phase(z); return smooth(310, 350, p) * (1 - smooth(480, 520, p)) + smooth(930, 960, p) * (1 - smooth(1050, 1090, p)); };
  function height(x, z) {
    const d = Math.abs(x - road(z));
    const e = smooth(58, 125, d);
    return e * (6 + noise(x * 0.021 + 50, z * 0.021) * 34 + noise(x * 0.07, z * 0.07) * 6) - iceAt(z) * smooth(10.5, 8.5, d) * 0.5;
  }

  // ---------- Himmel ----------
  const skyUniforms = { time: { value: 0 }, moon: { value: MOON }, rush: { value: 0 }, turn: { value: 0 } };
  function makeSky(simple) {
    const mat = new T3.ShaderMaterial({
      side: T3.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
      vertexShader: "varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); gl_Position = p.xyww; }",
      fragmentShader: `
        varying vec3 vDir; uniform float time, rush, turn; uniform vec3 moon;
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          vec3 d = normalize(vDir);
          float c0 = cos(turn), s0 = sin(turn);
          vec3 w = vec3(d.x * c0 - d.z * s0, d.y, d.x * s0 + d.z * c0);
          float e = max(d.y, 0.);
          vec3 col = mix(vec3(.16,.20,.42), vec3(.028,.06,.19), smoothstep(0., .24, e));
          col = mix(col, vec3(.006,.013,.06), smoothstep(.2, .85, e));
          col += vec3(.42,.17,.20) * exp(-e * 17.) * .55;
          // Nordlys: foldede gardiner med skarp underkant og høye stråler
          float az = atan(w.x, -w.z);
          vec3 au = vec3(0.);
          for (int i = 0; i < ${simple ? 2 : 4}; i++) {
            float k = float(i);
            float x = az * (2.1 + k * .5) + k * 13.7;
            float fold = n(vec2(x * 1.3, time * .05 + k * 3.)) * 1.6 + n(vec2(x * 3.1 - time * .04, k * 7.)) * .5;
            float base = .05 + k * .075 + fold * .095;
            float t = (e - base) / (.2 + .09 * n(vec2(x, 3. + k)));
            float rays = .35 + .95 * n(vec2(x * 21. + fold * 9., time * .22 + k * 5.));
            float body = smoothstep(-.06, .03, t) * exp(-max(t, 0.) * 2.6) * rays;
            float patchy = smoothstep(.22, .7, n(vec2(x * .8 + 4.2, time * .03 + k * 5.)));
            vec3 c = mix(vec3(.06, 1., .48), vec3(.12, .55, 1.), smoothstep(.1, .6, t));
            c = mix(c, vec3(.72, .2, 1.), smoothstep(.45, 1.25, t));
            c = mix(c, vec3(1., .3, .62), smoothstep(.02, -.05, t) * .7);
            c = mix(c, mix(vec3(1.1, .3, .5), vec3(.5, .25, 1.1), smoothstep(.1, .9, t)), rush * .75);
            au += c * body * patchy * (1.05 - k * .16);
          }
          col += au * (.92 + rush * .5);
          // Stjerner
          for (int i = 0; i < 2; i++) {
            vec3 q = w * (120. + float(i) * 95.); vec3 id = floor(q);
            float s = h(id.xy + id.z * 17.3);
            if (s > .982) col += mix(vec3(.75,.85,1.), vec3(1.,.85,.65), h(id.yz)) * smoothstep(.45, .0, length(fract(q) - .5)) * (.55 + .45 * sin(time * 2.4 + s * 9000.)) * smoothstep(.03,.2,d.y) * (1.5 - float(i) * .7);
          }
          // Stor måne med hav og krater
          float m = dot(w, moon);
          vec3 sd = normalize(cross(moon, vec3(0,1,0))), up = cross(sd, moon);
          vec2 mp = vec2(dot(w, sd), dot(w, up)) / .098;
          float r = length(mp), disc = smoothstep(1., .975, r) * step(0., m);
          if (disc > 0.) {
            float sea = smoothstep(.42, .68, n(mp * 1.9 + 4.3) * .7 + n(mp * 5. + 9.) * .3);
            float pit = n(mp * 13. + 3.) * .16 + n(mp * 29.) * .09;
            vec3 mc = vec3(1.4, 1.3, 1.1) * (1. - sea * .5) * (.8 + pit) * (1. - .3 * pow(r, 5.));
            col = mix(col, mc, disc);
          }
          float g = max(m, 0.);
          col += (vec3(.55,.55,.62) * pow(g, 170.) * .5 + vec3(.2,.26,.44) * pow(g, 20.) * .4) * (1. - disc);
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    const sky = new T3.Mesh(new T3.SphereGeometry(10, 48, 32), mat);
    sky.frustumCulled = false;
    sky.renderOrder = 5;
    return sky;
  }

  // ---------- Teksturer ----------
  const planks = () => canvasTexture(256, 256, (c, w, h) => {
    const r = rng(3);
    for (let i = 0; i < 16; i++) {
      const l = 205 + r() * 50;
      c.fillStyle = `rgb(${l},${l},${l})`;
      c.fillRect(0, i * 16, w, 16);
      c.fillStyle = "rgba(20,10,20,.55)";
      c.fillRect(0, i * 16, w, 2.5);
      for (let j = 0; j < 8; j++) { c.fillStyle = `rgba(40,25,20,${r() * 0.12})`; c.fillRect(r() * w, i * 16 + 3 + r() * 11, 20 + r() * 60, 1); }
    }
  }, true);

  // Fire vinduer i ett bilde, og en hvit rute nederst til lyspærer
  const windows = () => canvasTexture(512, 256, (c) => {
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(i * 128, 0);
      const g = c.createRadialGradient(64, 92, 6, 64, 76, 110);
      g.addColorStop(0, "#fff0b8"); g.addColorStop(0.45, "#ffc25a"); g.addColorStop(1, "#d96a1c");
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 160);
      if (i === 1) { // juletre
        c.fillStyle = "#23512c";
        for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(64, 38 + k * 26); c.lineTo(38 - k * 5, 80 + k * 28); c.lineTo(90 + k * 5, 80 + k * 28); c.fill(); }
        ["#ff4530", "#ffe45a", "#5ad1ff", "#ff4530", "#ffe45a"].forEach((f, k) => { c.fillStyle = f; c.beginPath(); c.arc(50 + ((k * 19) % 33), 66 + k * 15, 4.5, 0, 7); c.fill(); });
        c.fillStyle = "#fffbd0"; c.beginPath(); c.arc(64, 36, 7, 0, 7); c.fill();
      }
      if (i === 2) { // adventsstake
        c.fillStyle = "#7a2b10";
        c.beginPath(); c.moveTo(18, 150); c.lineTo(64, 104); c.lineTo(110, 150); c.fill();
        for (let k = 0; k < 7; k++) { const x = 22 + k * 14, y = 132 - (3 - Math.abs(k - 3)) * 13; c.fillStyle = "#fff"; c.fillRect(x - 2.5, y - 16, 5, 18); c.fillStyle = "#fffde0"; c.beginPath(); c.arc(x, y - 21, 5, 0, 7); c.fill(); }
      }
      if (i !== 2) { // gardiner
        c.fillStyle = i === 3 ? "rgba(170,30,30,.8)" : "rgba(255,240,215,.65)";
        c.beginPath(); c.moveTo(0, 0); c.lineTo(50, 0); c.quadraticCurveTo(38, 70, 8, 110); c.lineTo(0, 160); c.fill();
        c.beginPath(); c.moveTo(128, 0); c.lineTo(78, 0); c.quadraticCurveTo(90, 70, 120, 110); c.lineTo(128, 160); c.fill();
      }
      c.fillStyle = "#f3ece2";
      c.fillRect(60, 0, 8, 160); c.fillRect(0, 60, 128, 7);
      c.fillRect(0, 0, 128, 9); c.fillRect(0, 151, 128, 9); c.fillRect(0, 0, 9, 160); c.fillRect(119, 0, 9, 160);
      c.restore();
    }
    c.fillStyle = "#fff";
    c.fillRect(0, 160, 512, 96);
  });
  const whiteUv = (g) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.15); return g; };
  const pane = (kind, x, y, z, ry, w, h, bright) => {
    const g = new T3.PlaneGeometry(w, h);
    const uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, (kind + uv.getX(i)) / 4, 0.375 + uv.getY(i) * 0.625);
    return part(g, new T3.Color(1, 1, 1).multiplyScalar(bright || 2.3), [x, y, z], [0, ry, 0]);
  };
  const BULBS = [[4, 0.35, 0.3], [3.8, 2.2, 0.5], [0.3, 2.8, 0.9], [0.35, 1.3, 4]];
  const bulb = (i, x, y, z, r) => whiteUv(part(new T3.OctahedronGeometry(r || 0.13), new T3.Color(...BULBS[((i % 4) + 4) % 4]), [x, y, z]));

  // ---------- Hus. Forsiden vender mot +z før de dreies mot veien. ----------
  const TYPES = [
    { w: 7, d: 9, h: 4.4, rise: 3.6, gable: true },
    { w: 7, d: 10.5, h: 4.2, rise: 3.3, gable: false },
    { w: 6.6, d: 8.5, h: 6.8, rise: 3.0, gable: true },
  ];
  function houseGeometry(t) {
    const { w, d, h, rise } = t;
    const wall = new T3.Shape();
    wall.moveTo(-w / 2, 0); wall.lineTo(w / 2, 0); wall.lineTo(w / 2, h); wall.lineTo(0, h + rise); wall.lineTo(-w / 2, h); wall.lineTo(-w / 2, 0);
    const box = new T3.ExtrudeGeometry(wall, { depth: d, bevelEnabled: false });
    box.translate(0, 0, -d / 2);
    const uv = box.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.22, uv.getY(i) * 0.22);
    const walls = [part(box, "#ffffff")], trim = [], lit = [];
    const SNOW = "#eaf1ff", WOOD = "#e9e4dc";
    const slope = Math.atan2(rise, w / 2), len = Math.hypot(rise, w / 2) + 0.75;
    for (const x of [-1, 1]) {
      // Tykt snølag med runde kanter
      const cx = x * (len / 2) * Math.cos(slope), cy = h + rise - (len / 2) * Math.sin(slope);
      trim.push(part(new T3.BoxGeometry(len, 0.2, d + 1.1), "#54392c", [cx, cy + 0.08, 0], [0, 0, -x * slope]));
      trim.push(part(new T3.BoxGeometry(len + 0.05, 0.42, d + 1.3), SNOW, [cx + x * 0.16, cy + 0.38, 0], [0, 0, -x * slope]));
      const ex = x * len * Math.cos(slope), ey = h + rise - len * Math.sin(slope);
      trim.push(part(new T3.CapsuleGeometry(0.3, d + 0.9, 2, 6), SNOW, [ex + x * 0.1, ey + 0.3, 0], [Math.PI / 2, 0, 0]));
      for (let i = 0; i < 7; i++) trim.push(part(new T3.ConeGeometry(0.07, 0.5 + (i % 3) * 0.28, 4, 1, true), "#bcd8ff", [ex + x * 0.12, ey - 0.15 - (i % 3) * 0.12, -d / 2 + 0.7 + (i * (d - 1.2)) / 6], [Math.PI, 0, 0]));
      for (const z of [-d / 2, d / 2]) trim.push(part(new T3.BoxGeometry(0.3, h, 0.3), WOOD, [(x * w) / 2, h / 2, z]));
      // Lyslenker langs takskjegget og gavlen
      for (let i = 0; i < 11; i++) lit.push(bulb(i + (x > 0 ? 2 : 0), ex + x * 0.28, ey + 0.02, -d / 2 + (i * d) / 10));
      for (let i = 1; i < 9; i++) lit.push(bulb(i, ex * (i / 9), h + rise - ((h + rise - ey) * i) / 9 - 0.12, d / 2 + 0.62));
    }
    trim.push(part(new T3.CapsuleGeometry(0.32, d + 0.9, 2, 6), SNOW, [0, h + rise + 0.42, 0], [Math.PI / 2, 0, 0]));
    // Pipa. Toppen er der pakkene skal ned.
    const top = h + rise + 1.7, px = w * 0.2, pz = -d * 0.18;
    trim.push(part(new T3.BoxGeometry(1.5, 3.4, 1.5), "#9c4a38", [px, top - 1.7, pz]));
    for (const [a, b, e, f] of [[0, -0.72, 1.9, 0.4], [0, 0.72, 1.9, 0.4], [-0.72, 0, 0.4, 1.1], [0.72, 0, 0.4, 1.1]]) {
      trim.push(part(new T3.BoxGeometry(e, 0.3, f), "#7d3528", [px + a, top - 0.1, pz + b]));
      trim.push(part(new T3.BoxGeometry(e, 0.24, f), SNOW, [px + a, top + 0.14, pz + b]));
    }
    trim.push(part(new T3.BoxGeometry(1.1, 0.05, 1.1), "#1a0c0a", [px, top + 0.02, pz]));

    // Dører og vinduer, på siden som vender mot veien og på de andre
    const door = (x, z, ry) => {
      const at = (a, y, b) => [x + Math.cos(ry) * a + Math.sin(ry) * b, y, z - Math.sin(ry) * a + Math.cos(ry) * b];
      trim.push(part(new T3.BoxGeometry(1.7, 2.7, 0.14), WOOD, at(0, 1.35, 0.05), [0, ry, 0]));
      trim.push(part(new T3.BoxGeometry(1.25, 2.35, 0.16), "#2c5e45", at(0, 1.2, 0.1), [0, ry, 0]));
      trim.push(part(new T3.TorusGeometry(0.36, 0.13, 5, 9), "#2a8a45", at(0, 1.75, 0.24), [0, ry, 0]));
      trim.push(part(new T3.BoxGeometry(0.28, 0.2, 0.1), "#d3152c", at(0, 1.4, 0.36), [0, ry, 0]));
      trim.push(part(new T3.BoxGeometry(2.2, 0.3, 1.1), SNOW, at(0, 2.95, 0.5), [0, ry, 0]));
      lit.push(whiteUv(part(new T3.SphereGeometry(0.17, 7, 5), new T3.Color(5, 2.8, 1), at(1.15, 2.2, 0.25))));
    };
    const win = (k, x, y, z, ry, s) => {
      lit.push(pane(k, x + Math.sin(ry) * 0.05, y, z + Math.cos(ry) * 0.05, ry, 1.25 * (s || 1), 1.55 * (s || 1)));
      trim.push(part(new T3.BoxGeometry(1.6 * (s || 1), 0.2, 0.34), SNOW, [x + Math.sin(ry) * 0.14, y - 0.86 * (s || 1), z + Math.cos(ry) * 0.14], [0, ry, 0]));
    };
    const floors = h > 6 ? [1.8, 4.9] : [2.1];
    if (t.gable) door(0, d / 2, 0); else door(w / 2, 0, Math.PI / 2);
    floors.forEach((y, f) => {
      for (const x of [-1, 1]) win(x > 0 ? 1 : 3, x * w * 0.31, y, d / 2, 0);
      if (f) win(2, 0, y, d / 2, 0);
      win(0, -1.5, y, -d / 2, Math.PI); win(2, 1.5, y, -d / 2, Math.PI);
      for (const x of [-1, 1]) for (const z of [-0.3, 0.3]) win(z > 0 ? 2 : x > 0 ? 1 : 0, (x * w) / 2, y, z * d, (x * Math.PI) / 2);
    });
    win(2, 0, h + rise * 0.36, d / 2, 0, 0.85);
    win(0, 0, h + rise * 0.36, -d / 2, Math.PI, 0.85);
    const roof = new T3.Shape([[-w / 2 - 0.6, h - 0.3], [w / 2 + 0.6, h - 0.3], [0, h + rise + 0.6]].map((a) => new T3.Vector2(...a)));
    const shadow = merge([part(new T3.ExtrudeGeometry(roof, { depth: d + 1.3, bevelEnabled: false }), "#fff", [0, 0, -d / 2 - 0.65]), part(new T3.BoxGeometry(w, h, d), "#fff", [0, h / 2, 0]), part(new T3.BoxGeometry(1.8, 3.4, 1.8), "#fff", [px, top - 1.7, pz])]);
    if (!t.gable) shadow.rotateY(-Math.PI / 2);
    let out = [walls, trim, lit].map(merge), chimney = new V(px, top, pz);
    if (!t.gable) { out.forEach((g) => g.rotateY(-Math.PI / 2)); chimney.applyAxisAngle(new V(0, 1, 0), -Math.PI / 2); }
    return { walls: out[0], trim: out[1], lit: out[2], shadow, chimney };
  }
  const WALLS = ["#b3282d", "#c8902f", "#e8e2d4", "#3f6f9c", "#a83a26", "#5f8a63", "#d9a441", "#8c2f3a", "#7f98ad"].map((c) => new T3.Color(c));

  S.buildWorld = function (scene, renderer) {
    const std = (o) => new T3.MeshStandardMaterial(o);
    const plank = planks();
    const M = {
      walls: bend(std({ map: plank, bumpMap: plank, bumpScale: 1.4, roughness: 0.8, vertexColors: true, envMapIntensity: 0.6 }), "w", (sh) => {
        // Varmt skjær fra gata og vinduene nederst på veggene
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vH;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvH = position.y;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vH;")
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1., .56, .26) * (.16 + .5 * exp(-vH * .38));");
      }),
      trim: bend(std({ vertexColors: true, roughness: 0.75, envMapIntensity: 0.55 }), "t"),
      lit: bend(new T3.MeshBasicMaterial({ vertexColors: true, map: windows() }), "l"),
      shine: bend(std({ vertexColors: true, roughness: 0.3, envMapIntensity: 1.2 }), "s"),
    };

    // En samling like ting. Hver rute i verden eier sin egen del av plassene.
    const o = new T3.Object3D();
    const ghost = new T3.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const ZERO = new T3.Matrix4().makeScale(0, 0, 0);
    const pools = [];
    function pool(geo, mat, per, opt) {
      const m = new T3.InstancedMesh(geo, mat, per * SLOTS);
      m.frustumCulled = false;
      // Skyggen kommer fra en enkel utgave av formen, det sparer mange trekanter
      let shade = null;
      if (opt && opt.shadow) {
        shade = new T3.InstancedMesh(opt.shadow, ghost, per * SLOTS);
        shade.instanceMatrix = m.instanceMatrix;
        shade.frustumCulled = false;
        shade.castShadow = true;
        scene.add(shade);
      }
      m.receiveShadow = !!(opt && opt.receive);
      if (opt && opt.color) m.setColorAt(0, new T3.Color(1, 1, 1));
      for (let i = 0; i < per * SLOTS; i++) m.setMatrixAt(i, ZERO);
      scene.add(m);
      const p = {
        m, n: 0, slot: 0,
        begin(slot) { p.slot = slot; p.n = 0; },
        add(x, y, z, ry, s, color, sy) {
          if (p.n >= per) return;
          o.position.set(x, y, z);
          o.rotation.set(0, ry || 0, 0);
          o.scale.set(s || 1, sy || s || 1, s || 1);
          o.updateMatrix();
          const i = p.slot * per + p.n++;
          m.setMatrixAt(i, o.matrix);
          if (color) m.setColorAt(i, color);
          return i;
        },
        end() {
          for (let i = p.n; i < per; i++) m.setMatrixAt(p.slot * per + i, ZERO);
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        },
      };
      pools.push(p);
      return p;
    }

    const houses = TYPES.map((t) => {
      const g = houseGeometry(t);
      return { chimney: g.chimney, walls: pool(g.walls, M.walls, 13, { shadow: g.shadow, receive: true, color: true }), trim: pool(g.trim, M.trim, 13, { receive: true }), lit: pool(g.lit, M.lit, 13, { color: true }) };
    });

    // Graner med tung snø
    const pine = [part(new T3.CylinderGeometry(0.3, 0.42, 1.8, 6), "#4b2e1c", [0, 0.7, 0])];
    for (let i = 0; i < 4; i++) {
      const r = 2.5 - i * 0.54, y = 2.4 + i * 1.6;
      pine.push(part(branches(r, 2.8, 6, i + 1), i % 2 ? "#1d5a49" : "#256a54", [0, y, 0], [0, i, 0]));
      pine.push(part(branches(r * 0.88, 2.5, 5, i + 11), "#d3e2ff", [0.05, y + 0.26, 0.05], [0, i + 0.4, 0]));
    }
    const pines = pool(merge(pine), M.trim, 62, { receive: true, shadow: merge([0, 1, 2].map((i) => part(new T3.ConeGeometry(2.4 - i * 0.7, 4, 7), "#fff", [0, 2.8 + i * 2.1, 0]))) });
    const treeLights = [];
    for (let i = 0; i < 26; i++) {
      const t = i / 26, y = 1.5 + t * 6.6, layer = Math.floor(t * 4), r = (2.5 - layer * 0.54) * (1 - ((t * 4) % 1) * 0.5);
      treeLights.push(whiteUv(part(new T3.OctahedronGeometry(0.14), new T3.Color(4, 2.5, 0.9), [Math.cos(i * 2.2) * r, y, Math.sin(i * 2.2) * r])));
    }
    treeLights.push(whiteUv(part(new T3.OctahedronGeometry(0.42), new T3.Color(6, 4, 1.2), [0, 9, 0])));
    const litPines = pool(merge(treeLights), M.lit, 14);

    // Gatelykter, snømenn og hekker
    const lampPost = merge([
      part(new T3.CylinderGeometry(0.07, 0.12, 3.6, 6), "#20242e", [0, 1.8, 0]), part(new T3.BoxGeometry(0.62, 0.1, 0.62), "#20242e", [0, 3.62, 0]),
      part(new T3.ConeGeometry(0.5, 0.42, 4), "#eaf1ff", [0, 4.45, 0], [0, Math.PI / 4, 0]), part(new T3.TorusGeometry(0.3, 0.09, 5, 12), "#2a8a45", [0, 3.1, 0.12]),
    ]);
    const posts = pool(lampPost, M.trim, 12, { shadow: part(new T3.CylinderGeometry(0.12, 0.12, 4.4, 5), "#fff", [0, 2.2, 0]) });
    const lanterns = pool(whiteUv(part(new T3.BoxGeometry(0.44, 0.6, 0.44), new T3.Color(5, 2.9, 1.1), [0, 3.95, 0])), M.lit, 12);
    const sb = (r, x, y, z, c) => part(new T3.SphereGeometry(r, 12, 9), c || "#eef4ff", [x, y, z]);
    const snowmen = pool(merge([
      sb(0.95, 0, 0.8, 0), sb(0.68, 0, 2, 0), sb(0.48, 0, 2.95, 0), sb(0.07, -0.16, 3.05, 0.42, "#111"), sb(0.07, 0.16, 3.05, 0.42, "#111"), sb(0.08, 0, 2.1, 0.66, "#111"), sb(0.08, 0, 1.8, 0.66, "#111"),
      part(new T3.ConeGeometry(0.09, 0.6, 6), "#ff7a1a", [0, 2.92, 0.7], [Math.PI / 2, 0, 0]), part(new T3.TorusGeometry(0.44, 0.13, 6, 14), "#d3152c", [0, 2.52, 0], [Math.PI / 2, 0, 0]),
      part(new T3.CylinderGeometry(0.34, 0.36, 0.55, 12), "#1b1b24", [0, 3.62, 0]), part(new T3.CylinderGeometry(0.58, 0.58, 0.07, 14), "#1b1b24", [0, 3.36, 0]),
    ]), M.trim, 4, { shadow: part(new T3.ConeGeometry(1, 3.8, 8), "#fff", [0, 1.9, 0]) });
    const fence = [];
    for (let i = 0; i < 9; i++) fence.push(part(new T3.BoxGeometry(0.16, 1.05, 0.08), "#ded9d0", [-3.6 + i * 0.9, 0.5, 0]));
    fence.push(part(new T3.BoxGeometry(7.6, 0.12, 0.1), "#ded9d0", [0, 0.7, 0]), part(new T3.BoxGeometry(7.6, 0.16, 0.2), "#eaf1ff", [0, 1.08, 0]));
    const fences = pool(merge(fence), M.trim, 18, {});

    // Lys på bakken under vinduer og lykter
    const glowQuad = new T3.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const glows = pool(glowQuad, new T3.ShaderMaterial({
      uniforms: { bend: bendUniform }, transparent: true, depthWrite: false, blending: T3.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: `uniform vec2 bend; varying vec2 q; varying vec3 c; void main(){ q = uv - .5; c = instanceColor;
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.); c *= exp(mvPosition.z * .0042); ${BEND} }`,
      fragmentShader: "varying vec2 q; varying vec3 c; void main(){ float f = max(0., 1. - dot(q, q) * 4.); gl_FragColor = vec4(c * f * f, 1.); }",
    }), 70, { color: true });
    glows.m.renderOrder = 1;
    const WARM = new T3.Color(0.95, 0.42, 0.1), LAMP = new T3.Color(1.15, 0.58, 0.17);

    // ---------- Bakken ----------
    const NX = 60, NZ = 20, WIDE = 420;
    const groundMat = bend(std({ color: "#bccdf5", roughness: 0.82, envMapIntensity: 0.6 }), "g", (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 info; varying vec2 vInfo; varying vec3 vWp;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvInfo = info; vWp = (modelMatrix * vec4(position, 1.)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec2 vInfo; varying vec3 vWp;
          float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          vec2 gp = vec2(vWp.x, mod(vWp.z, 2000.));
          float rx = vInfo.x, ice = smoothstep(.4, .6, vInfo.y);
          float nn = n2(gp * .35), fine = n2(gp * 2.6);
          diffuseColor.rgb *= .84 + nn * .18 + fine * .08;
          // Vei med hjulspor, og smale stier på tvers til husene
          float way = smoothstep(4.3, 3.5, abs(rx) + nn * .8) * (1. - ice);
          float cross_ = smoothstep(1.4, 1., abs(mod(gp.y, 50.) - 25.) + fine * .4) * smoothstep(48., 42., abs(rx)) * (1. - smoothstep(.02, .2, vInfo.y));
          float track_ = smoothstep(.35, .1, abs(abs(abs(rx) - 1.7) - .6)) * (.6 + fine * .5);
          vec3 packed_ = mix(vec3(.42, .45, .6), vec3(.2, .2, .28), track_);
          diffuseColor.rgb = mix(diffuseColor.rgb, packed_, max(way, cross_ * .55));
          // Frossen elv
          float river = smoothstep(9.4, 8.6, abs(rx) + nn * 1.2) * ice;
          float crack = smoothstep(.03, .0, abs(n2(gp * .22 + 9.) - .5)) + smoothstep(.025, .0, abs(n2(gp * .5 + 30.) - .5)) * .6;
          float dust = smoothstep(.55, .85, n2(gp * vec2(.16, .07) + 4.));
          vec3 iceCol = mix(vec3(.018, .06, .12), vec3(.45, .62, .8), clamp(crack * .5 + dust * .6, 0., 1.));
          diffuseColor.rgb = mix(diffuseColor.rgb, iceCol, river);
          float slick = river * (1. - dust * .8);`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .13, slick);")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float gd = length(vWp - cameraPosition);
          vec2 gc = floor(gp * 4.); float gh = h2(gc);
          float tw = sin(gh * 400. + dot(normalize(vWp - cameraPosition), vec3(90., 60., 90.)));
          totalEmissiveRadiance += vec3(.8, .92, 1.2) * step(.95, gh) * smoothstep(.7, 1., tw) * smoothstep(.45, .0, length(fract(gp * 4.) - .5)) * smoothstep(95., 20., gd) * (1. - way) * (1. - slick) * 2.4;`)
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n#ifdef USE_ENVMAP\nreflectedLight.indirectSpecular += slick * radiance * .35;\n#endif");
    });
    const chunks = [];
    for (let s = 0; s < SLOTS; s++) {
      const g = new T3.PlaneGeometry(WIDE, CH, NX, NZ).rotateX(-Math.PI / 2);
      const ps = g.attributes.position;
      // Tettere midt på, der elva og veien er
      for (let i = 0; i < ps.count; i++) { const t = ps.getX(i) / (WIDE / 2); ps.setX(i, Math.sign(t) * (Math.abs(t) * 0.3 + Math.pow(Math.abs(t), 2.4) * 0.7) * (WIDE / 2)); }
      g.setAttribute("info", new T3.BufferAttribute(new Float32Array(ps.count * 2), 2));
      const m = new T3.Mesh(g, groundMat);
      m.receiveShadow = true;
      m.frustumCulled = false;
      scene.add(m);
      chunks.push({ m, index: -1 });
    }

    // Røyk fra pipene
    const PUFFS = 7, SMOKERS = 9;
    const smokePos = new Float32Array(SLOTS * SMOKERS * PUFFS * 3), smokeSeed = new Float32Array(SLOTS * SMOKERS * PUFFS * 2);
    const smokeGeo = new T3.BufferGeometry();
    smokeGeo.setAttribute("position", new T3.BufferAttribute(smokePos, 3));
    smokeGeo.setAttribute("seed", new T3.BufferAttribute(smokeSeed, 2));
    const airUniforms = { time: { value: 0 }, size: { value: 900 }, bend: bendUniform, cam: { value: new V() }, rush: { value: 0 } };
    const smoke = new T3.Points(smokeGeo, new T3.ShaderMaterial({
      uniforms: airUniforms, transparent: true, depthWrite: false,
      vertexShader: `uniform vec2 bend; uniform float time, size; attribute vec2 seed; varying float a;
        void main(){ float t = fract(seed.x + time * .13); vec3 p = position + vec3(t * 2.6 + sin(time + seed.y * 9.) * t * .5, t * 7., t * 1.2);
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.); a = step(-500., position.y) * smoothstep(0., .12, t) * (1. - t) * exp(mvPosition.z * .006);
          ${BEND} gl_PointSize = min(size * (.8 + t * 2.8) / max(-mvPosition.z, 1.), 150.); }`,
      fragmentShader: "varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(.42, .46, .66, smoothstep(.5, .05, d) * a * .34); }",
    }));
    smoke.frustumCulled = false;
    smoke.renderOrder = 6;
    scene.add(smoke);

    // ---------- Fyll en rute ----------
    function fill(slot, index, level) {
      const z1 = -index * CH, z0 = z1 - CH;
      const r = rng(index * 7919 + 77);
      const ch = chunks[slot];
      ch.index = index;
      const g = ch.m.geometry, ps = g.attributes.position, info = g.attributes.info;
      ch.m.position.set(0, 0, (z0 + z1) / 2);
      for (let i = 0; i < ps.count; i++) {
        const z = ps.getZ(i) + ch.m.position.z, x = ps.getX(i);
        ps.setY(i, height(x, z));
        info.setXY(i, x - road(z), iceAt(z));
      }
      ps.needsUpdate = info.needsUpdate = true;
      g.computeVertexNormals();
      pools.forEach((p) => p.begin(slot));

      const taken = [];
      const free = (x, z, rad) => taken.every((t) => (t[0] - x) ** 2 + (t[1] - z) ** 2 > (t[2] + rad) ** 2);
      level.solids.forEach((s) => taken.push(s));
      let smokers = 0;
      const base = slot * SMOKERS * PUFFS;
      for (let i = 0; i < SMOKERS * PUFFS; i++) smokePos[(base + i) * 3 + 1] = -9999;

      const house = (type, x, z, ry, color, bright, puff) => {
        const h = houses[type];
        h.walls.add(x, 0, z, ry, 1, color);
        h.trim.add(x, 0, z, ry);
        h.lit.add(x, 0, z, ry, 1, new T3.Color(bright, bright, bright));
        const fx = Math.sin(ry), fz = Math.cos(ry);
        glows.add(x + fx * 5.5, 0.12, z + fz * 5.5, 0, 8.5, WARM.clone().multiplyScalar(bright));
        if (puff && smokers < SMOKERS) {
          const c = h.chimney;
          for (let i = 0; i < PUFFS; i++) {
            const k = base + smokers * PUFFS + i;
            smokePos[k * 3] = x + c.x * fz + c.z * fx;
            smokePos[k * 3 + 1] = c.y;
            smokePos[k * 3 + 2] = z - c.x * fx + c.z * fz;
            smokeSeed[k * 2] = i / PUFFS + r() * 0.06;
            smokeSeed[k * 2 + 1] = r();
          }
          smokers++;
        }
      };
      // Husene som venter på pakker: huset legges slik at pipa havner nøyaktig der den skal
      level.targets.forEach((t) => {
        if (t.z > z1 || t.z <= z0) return;
        house(t.type, t.hx, t.hz, t.ry, WALLS[Math.floor(r() * WALLS.length)], 1.25, false);
      });
      // Resten av byen
      for (const side of [-1, 1]) [14.6, 29.5, 44].forEach((off, row) => {
        for (let z = z1 - 5 - r() * 6; z > z0; z -= 14.5 + r() * 5) {
          const woods = woodsAt(z);
          if (r() < 0.1 + row * 0.12 + woods * 0.95) continue;
          const x = road(z) + side * (off + r() * 2);
          if (!free(x, z, 6.4)) continue;
          taken.push([x, z, 6]);
          house(Math.floor(r() * 3), x, z, (-side * Math.PI) / 2 + (r() - 0.5) * 0.16, WALLS[Math.floor(r() * WALLS.length)], r() < 0.15 ? 0.25 : 0.75 + r() * 0.45, r() < 0.45);
          if (row === 0 && r() < 0.6 && iceAt(z) < 0.3) fences.add(road(z) + side * 6.6, 0, z, Math.PI / 2);
        }
      });
      for (let i = 0; i < 5; i++) {
        const z = z1 - 10 - i * 20, side = i % 2 ? 1 : -1, x = road(z) + side * (5.3 + iceAt(z) * 5.2);
        if (woodsAt(z) > 0.7) continue;
        if (!free(x, z, 0)) continue;
        posts.add(x, 0, z);
        lanterns.add(x, 0, z);
        glows.add(x, 0.14, z, 0, 8, LAMP);
      }
      for (let i = 0; i < 3; i++) {
        const z = z1 - r() * CH, x = road(z) + (r() < 0.5 ? -1 : 1) * (7 + r() * 2 + iceAt(z) * 4);
        if (free(x, z, 1.4)) { taken.push([x, z, 1.2]); snowmen.add(x, 0, z, x > road(z) ? -Math.PI / 2 : Math.PI / 2, 0.8 + r() * 0.3); }
      }
      for (let i = 0; i < 190; i++) {
        const z = z1 - r() * CH, side = r() < 0.5 ? -1 : 1;
        const woods = woodsAt(z);
        const d = r() < 0.25 + woods * 0.5 ? 10 + r() * 48 : 52 + r() * 95;
        const x = road(z) + side * d;
        const s = 0.7 + r() * 0.75;
        if (!free(x, z, 2.3 * s)) continue;
        taken.push([x, z, 1.9 * s]);
        const y = height(x, z) - 0.2, ry = r() * 6;
        pines.add(x, y, z, ry, s);
        if (r() < 0.22 && d < 60 && woods < 0.8) { litPines.add(x, y, z, ry, s); glows.add(x, 0.13, z, 0, 5.5 * s, WARM); }
      }
      pools.forEach((p) => p.end());
      smokeGeo.attributes.position.needsUpdate = smokeGeo.attributes.seed.needsUpdate = true;
    }

    // ---------- Fjell i horisonten, følger kameraet ----------
    const range = new T3.Group();
    {
      // Skarpe rygger av "foldet" støy, med lyset fra månen malt rett inn i fargene
      const ridge = (x, y) => 1 - Math.abs(noise(x, y) - 0.5) * 2;
      const n = 420, rows = 18, pos = [], col = [], idx = [];
      const P = [];
      for (let i = 0; i <= n; i++) {
        const a = ((i % n) / n) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
        for (let j = 0; j < rows; j++) {
          const t = j / (rows - 1), rad = 560 + t * 330, x = cx * rad, z = cz * rad;
          const big = ridge(x * 0.0055 + 20, z * 0.0055 + 7), mid = ridge(x * 0.014 + 3, z * 0.014 + 31), low = ridge(x * 0.036, z * 0.036 + 9);
          P.push(new V(x, -105 + smooth(0, 0.75, t) * (62 + big * big * 88 + mid * mid * 46 * big + low * 17), z));
        }
      }
      const u = new V(), v = new V(), nn = new V(), c = new T3.Color(), haze = new T3.Color("#2b3468"), shade = new T3.Color("#1d2c5e"), bright = new T3.Color("#a9c1f5"), rock = new T3.Color("#1a2145");
      const tri = (a, b, d) => {
        u.subVectors(P[b], P[a]); v.subVectors(P[d], P[a]); nn.crossVectors(u, v).normalize();
        if (nn.y < 0) nn.negate();
        const h = (P[a].y + P[b].y + P[d].y) / 3;
        const lit = Math.max(0, nn.x * -0.72 + nn.y * 0.55 + nn.z * 0.42);
        c.copy(shade).lerp(bright, Math.min(1, lit * lit * 1.5));
        if (nn.y < 0.62) c.lerp(rock, 0.55);
        c.lerp(haze, 1 - smooth(-60, 25, h) * 0.94);
        for (const k of [a, b, d]) { P[k].toArray(pos, pos.length); c.toArray(col, col.length); }
      };
      for (let i = 0; i < n; i++) for (let j = 0; j < rows - 1; j++) { const q = i * rows + j; tri(q, q + 1, q + rows); tri(q + 1, q + rows + 1, q + rows); }
      const g = new T3.BufferGeometry();
      g.setAttribute("position", new T3.Float32BufferAttribute(pos, 3));
      g.setAttribute("color", new T3.Float32BufferAttribute(col, 3));
      const m = new T3.Mesh(g, new T3.MeshBasicMaterial({ vertexColors: true, fog: false, side: T3.DoubleSide }));
      m.frustumCulled = false;
      range.add(m);
      scene.add(range);
    }

    // ---------- Snøvær ----------
    {
      const n = 2200, pos = new Float32Array(n * 3), r = rng(8);
      for (let i = 0; i < n * 3; i++) pos[i] = r();
      const g = new T3.BufferGeometry();
      g.setAttribute("position", new T3.BufferAttribute(pos, 3));
      const pt = new T3.Points(g, new T3.ShaderMaterial({
        uniforms: airUniforms, transparent: true, depthWrite: false,
        vertexShader: `uniform float time, size; uniform vec3 cam; varying float a;
          void main(){ vec3 box = vec3(80., 44., 90.);
            vec3 q = position * box + vec3(sin(time * .7 + position.y * 40.) * 1.2 + time * 1.2, -time * (2. + position.x * 2.), cos(time * .5 + position.x * 40.));
            vec3 mid = cam + vec3(0., 0., -38.);
            q = mod(q - mid, box) - box * .5 + mid;
            vec4 m = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * m;
            a = smoothstep(2., 9., -m.z) * smoothstep(82., 45., -m.z);
            gl_PointSize = clamp(size * (.1 + position.z * position.z * .16) / max(-m.z, 1.), 1., 26.); }`,
        fragmentShader: "varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(.93, .97, 1.1, smoothstep(.5, .12, d) * a * .72); }",
      }));
      pt.frustumCulled = false;
      pt.renderOrder = 7;
      scene.add(pt);
    }

    // ---------- Lys og himmel ----------
    const sky = makeSky();
    scene.add(sky);
    scene.fog = new T3.FogExp2("#232c5c", 0.0033);
    const env = new T3.Scene();
    env.add(makeSky(true));
    const pm = new T3.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.02, 1, 50).texture;
    pm.dispose();
    scene.environmentIntensity = 0.62;
    scene.add(new T3.HemisphereLight("#7294ff", "#3d3a70", 0.62));
    const moon = new T3.DirectionalLight("#b9ceff", 1.75);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 260 });
    moon.shadow.bias = -0.0006;
    moon.shadow.normalBias = 0.08;
    scene.add(moon, moon.target);

    return {
      road, iceAt, houses, M, CH,
      reset() { chunks.forEach((c) => { c.index = -1; }); },
      // Lager rutene som trengs rundt z. level(z) gir hindringer og husene som venter.
      stream(z, level) {
        const first = Math.max(0, Math.floor((-z - 30) / CH));
        for (let i = first; i < first + SLOTS; i++) if (chunks[i % SLOTS].index !== i) fill(i % SLOTS, i, level(-(i + 1) * CH));
      },
      update(time, focus, camera, pixels, rush, turn) {
        skyUniforms.time.value = airUniforms.time.value = time;
        skyUniforms.rush.value = rush;
        skyUniforms.turn.value = turn;
        airUniforms.cam.value.copy(camera.position);
        airUniforms.size.value = pixels;
        range.position.set(camera.position.x, 0, camera.position.z);
        range.rotation.y = turn;
        const q = (124 / 2048) * 16;
        moon.target.position.set(Math.round(focus.x / q) * q, 0, Math.round((focus.z - 36) / q) * q);
        moon.position.copy(moon.target.position).addScaledVector(LIGHT, 130);
      },
    };
  };

  Object.assign(S, { TYPES, MOON, whiteUv, bulb, pane, road, iceAt });
})();
