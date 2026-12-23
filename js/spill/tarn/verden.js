/* Pakketårnet: himmelen, julebyen, skyene og snøen rundt tårnet. */
(function () {
  "use strict";
  const T3 = window.THREE;
  const Tarn = window.Pakketarn;
  const { part, merge, rng, canvasTexture, smooth } = Tarn;
  const V = T3.Vector3;
  const FOG = new T3.Color("#1b2556");

  const glowTexture = () => canvasTexture(128, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.2, "rgba(255,255,255,.55)");
    g.addColorStop(0.5, "rgba(255,255,255,.14)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  });

  // ---------- Himmel. "alt" går fra 0 på bakken til 1 i verdensrommet ----------
  const sky = { time: { value: 0 }, alt: { value: 0 }, moon: { value: new V(-0.95, 0.17, -0.6).normalize() } };
  function makeSky() {
    const m = new T3.Mesh(new T3.SphereGeometry(10, 48, 32), new T3.ShaderMaterial({
      side: T3.BackSide, depthWrite: false, fog: false, uniforms: sky,
      vertexShader: "varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }",
      fragmentShader: `
        varying vec3 vDir; uniform float time, alt; uniform vec3 moon;
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          vec3 d = normalize(vDir);
          float e = d.y, up = max(e, 0.);
          vec3 low = mix(vec3(.34,.17,.36), vec3(.05,.10,.30), alt);
          vec3 mid = mix(vec3(.06,.10,.31), vec3(.012,.03,.13), alt);
          vec3 top = mix(vec3(.02,.04,.17), vec3(.003,.006,.035), alt);
          vec3 col = mix(low, mid, smoothstep(-.02, .14, e));
          col = mix(col, top, smoothstep(.1, .6, e));
          // Under horisonten: mørkere dis, så byen forsvinner mykt når man kommer høyt
          col = mix(col, mix(vec3(.05,.07,.19), vec3(.02,.035,.11), alt), smoothstep(.0, -.25, e));
          // Tynt lysende luftlag i horisonten når man er høyt oppe
          col += vec3(.12,.35,.8) * exp(-abs(e + .02) * 28.) * alt * .8;
          // Nordlys
          vec2 a = normalize(d.xz + 1e-4);
          vec3 au = vec3(0);
          for (int i = 0; i < 3; i++) {
            float k = float(i);
            float wob = n(a * (1.8 + k * .7) + vec2(k * 9.1, time * .04));
            float wave = n(a * 6. + vec2(time * .08 + k * 4., -time * .03));
            float base = .015 + k * .055 + wob * .13 + wave * .04 - alt * .03;
            float t = (e - base) / (.17 + .08 * wob);
            float rays = .4 + .85 * n(a * (52. + k * 16.) + vec2(time * .28, k * 7.));
            float body = smoothstep(-.05, .05, t) * exp(-max(t, 0.) * 2.8) * rays;
            float patchy = smoothstep(.22, .68, n(a * 1.7 + vec2(k * 3.3 + time * .025, 5.)));
            vec3 c = mix(vec3(.08, 1., .5), vec3(.42, .25, 1.), smoothstep(.15, .9, t));
            c = mix(c, vec3(1., .22, .62), smoothstep(.04, -.05, t) * .65);
            au += c * body * patchy * (1. - k * .18);
          }
          col += au * mix(.62, 1.05, smoothstep(0., .5, alt)) ;
          // Stjerner i to størrelser
          for (int i = 0; i < 2; i++) {
            float sc = i == 0 ? 95. : 190.;
            vec3 q = d * sc; vec3 id = floor(q);
            float s = h(id.xy + id.z * 17.3 + float(i) * 3.);
            float lim = mix(.985, .955, alt);
            if (s > lim) col += mix(vec3(1.,.85,.7), vec3(.75,.88,1.), fract(s * 777.)) * smoothstep(.4, .0, length(fract(q) - .5))
              * (.55 + .45 * sin(time * 2.2 + s * 9000.)) * smoothstep(-.02, .14, e) * (i == 0 ? 1.7 : .9);
          }
          // Melkeveien høyt oppe
          float band = dot(d, normalize(vec3(.5, .8, -.6)));
          col += vec3(.28,.25,.5) * exp(-band * band * 26.) * (n(d.xz * 9.) * .7 + n(d.xy * 22.) * .5) * alt * .5 * smoothstep(0., .2, e);
          // Måne
          float m = dot(d, moon);
          vec3 sx = normalize(cross(moon, vec3(0,1,0))); vec3 sy = cross(sx, moon);
          vec2 mp = vec2(dot(d, sx), dot(d, sy)) / .068;
          float disc = smoothstep(1., .95, length(mp)) * step(0., m);
          float cr = n(mp * 2.4 + 7.) * .5 + n(mp * 6. + 3.) * .25 + n(mp * 13.) * .1;
          col = mix(col, vec3(1.65, 1.55, 1.28) * (.55 + cr * .75), disc);
          col += vec3(.6,.56,.62) * pow(max(m, 0.), 260.) * .5 + vec3(.25,.24,.4) * pow(max(m, 0.), 22.) * .4;
          gl_FragColor = vec4(col, 1.);
        }`,
    }));
    m.frustumCulled = false;
    m.renderOrder = -10;
    return m;
  }

  // ---------- Omgivelser som speiles i gavepapir og sløyfer ----------
  function environment(renderer, scene) {
    const s = new T3.Scene();
    const col = (hex, k) => new T3.MeshBasicMaterial({ color: new T3.Color(hex).multiplyScalar(k), side: T3.DoubleSide });
    s.add(new T3.Mesh(new T3.SphereGeometry(20, 16, 12), col("#1b2750", 0.8)));
    const panel = (w, h, x, y, z, hex, k) => {
      const m = new T3.Mesh(new T3.PlaneGeometry(w, h), col(hex, k));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
    panel(12, 4, 0, 12, 0, "#ffd6a0", 5);
    panel(5, 9, 11, 4, 8, "#cfe2ff", 3.4);
    panel(3, 9, 5, 3, 13, "#ffffff", 2.4);
    panel(10, 3, -10, 5, -9, "#3dffa0", 2.2);
    panel(9, 3, 9, 6, -11, "#a070ff", 2);
    panel(30, 30, 0, -9, 0, "#7f93c8", 0.6);
    for (let i = 0; i < 14; i++) panel(0.7, 0.7, Math.cos(i * 0.45) * 13, -2.5 + (i % 3), Math.sin(i * 0.45) * 13, "#ffb45a", 14);
    const gen = new T3.PMREMGenerator(renderer);
    const rt = gen.fromScene(s, 0.03);
    scene.environment = Tarn.env = rt.texture;
    scene.environmentIntensity = 0.3; // byen er mørk, pakkene får sin egen styrke
    gen.dispose();
  }

  // ---------- Julebyen ----------
  const HOUSES = ["#a8262a", "#d9a441", "#efe6d2", "#35608a", "#a8262a", "#4b7a55"];
  const warm = new T3.Color(2.6, 1.35, 0.42);
  function houseGeo(color, wide, tall) {
    const W = 3.2 * wide, D = 4, H = 2.4 * tall, R = 1.9;
    const list = [], light = [];
    const wall = new T3.Shape();
    wall.moveTo(-W / 2, 0); wall.lineTo(W / 2, 0); wall.lineTo(W / 2, H); wall.lineTo(0, H + R); wall.lineTo(-W / 2, H); wall.lineTo(-W / 2, 0);
    const body = new T3.ExtrudeGeometry(wall, { depth: D, bevelEnabled: false });
    body.translate(0, 0, -D / 2);
    list.push(part(body, color));
    const slope = Math.atan2(R, W / 2), len = Math.hypot(R, W / 2) + 0.45;
    for (const x of [-1, 1]) {
      const cx = x * (W / 4 + 0.1), cy = H + R / 2 + 0.06;
      list.push(part(new T3.BoxGeometry(len, 0.14, D + 0.6), "#3a2a2a", { p: [cx, cy, 0], r: [0, 0, -x * slope] }));
      list.push(part(Tarn.roundedBox(len + 0.12, 0.3, D + 0.75, 0.13, true), "#f4f8ff", { p: [cx, cy + 0.2, 0], r: [0, 0, -x * slope] }));
      list.push(part(new T3.BoxGeometry(0.14, H, 0.14), "#ffffff", { p: [x * W / 2, H / 2, D / 2] }));
    }
    list.push(part(new T3.BoxGeometry(0.6, 1.5, 0.6), "#7a4438", { p: [W * 0.22, H + R * 0.95, -D * 0.2] }));
    list.push(part(Tarn.roundedBox(0.78, 0.26, 0.78, 0.1, true), "#f4f8ff", { p: [W * 0.22, H + R * 0.95 + 0.82, -D * 0.2] }));
    list.push(part(new T3.BoxGeometry(0.75, 1.35, 0.1), "#2f4a35", { p: [0, 0.68, D / 2 + 0.03] }));
    list.push(part(new T3.TorusGeometry(0.2, 0.06, 4, 10), "#1f7a3a", { p: [0, 1, D / 2 + 0.12] }));
    const pane = (x, y, z, ry) => {
      const c = Math.cos(ry), s = Math.sin(ry);
      light.push(part(new T3.BoxGeometry(0.62, 0.78, 0.06), warm, { p: [x, y, z], r: [0, ry, 0] }));
      list.push(part(new T3.BoxGeometry(0.06, 0.8, 0.12), "#ffffff", { p: [x, y, z], r: [0, ry, 0] }));
      list.push(part(new T3.BoxGeometry(0.66, 0.06, 0.12), "#ffffff", { p: [x, y, z], r: [0, ry, 0] }));
      for (const k of [-1, 1]) list.push(part(new T3.BoxGeometry(0.09, 0.94, 0.14), "#ffffff", { p: [x + c * k * 0.34, y, z - s * k * 0.34], r: [0, ry, 0] }));
      list.push(part(new T3.BoxGeometry(0.86, 0.13, 0.24), "#f4f8ff", { p: [x, y - 0.45, z], r: [0, ry, 0] }));
    };
    for (let f = 0; f < Math.round(tall * 1.2); f++) for (const x of [-1, 1]) {
      pane(x * W * 0.32, 1.35 + f * 1.45, D / 2 + 0.02, 0);
      for (const z of [-1.1, 1.1]) pane(x * (W / 2 + 0.02), 1.35 + f * 1.45, z, Math.PI / 2);
    }
    pane(0, H + 0.45, D / 2 + 0.02, 0);
    return { solid: merge(list), light: merge(light) };
  }
  function churchGeo() {
    const list = [], light = [];
    const a = houseGeo("#f2ede2", 1.5, 1.7);
    list.push(a.solid.applyMatrix4(new T3.Matrix4().makeScale(1, 1, 1.5)));
    light.push(a.light.applyMatrix4(new T3.Matrix4().makeScale(1, 1, 1.5)));
    list.push(part(new T3.BoxGeometry(2.6, 9, 2.6), "#f2ede2", { p: [0, 4.5, 3.6] }));
    list.push(part(new T3.ConeGeometry(2.05, 6.5, 4), "#51657e", { p: [0, 12.2, 3.6], r: [0, Math.PI / 4, 0] }));
    list.push(part(new T3.BoxGeometry(0.1, 1.3, 0.1), "#ffd05a", { p: [0, 16, 3.6] }));
    list.push(part(new T3.BoxGeometry(0.7, 0.1, 0.1), "#ffd05a", { p: [0, 16.2, 3.6] }));
    for (const [x, z, r] of [[0, 4.92, 0], [1.32, 3.6, Math.PI / 2], [-1.32, 3.6, Math.PI / 2]]) {
      light.push(part(new T3.BoxGeometry(0.8, 1.7, 0.06), warm, { p: [x, 7, z], r: [0, r, 0] }));
    }
    return { solid: merge(list), light: merge(light) };
  }
  function pineGeo(r) {
    const list = [part(new T3.CylinderGeometry(0.16, 0.22, 0.8, 6), "#4a3122", { p: [0, 0.4, 0] })];
    for (let i = 0; i < 4; i++) {
      const rad = 1.35 - i * 0.3, y = 1.2 + i * 0.85;
      list.push(part(new T3.ConeGeometry(rad, 1.4, 9), i % 2 ? "#1f5240" : "#194636", { p: [0, y, 0], r: [0, r() * 3, 0] }));
      list.push(part(new T3.ConeGeometry(rad * 0.68, 0.95, 9), "#c3d2f0", { p: [0, y + 0.29, 0], r: [0, r() * 3, 0] }));
    }
    return merge(list);
  }

  function build(scene) {
    const r = rng(2424);
    const solid = new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
    const lit = new T3.MeshBasicMaterial({ vertexColors: true });
    const glowTex = glowTexture();
    const town = new T3.Group(); // skjules når man er høyt over skyene
    scene.add(town);
    const o = new T3.Object3D();
    const spots = [{ x: 0, z: 0, r: 7 }];
    const free = (x, z, rad) => spots.every((s) => (s.x - x) ** 2 + (s.z - z) ** 2 > (s.r + rad) ** 2);
    const glows = []; // lysflekker på snøen
    const halos = []; // lys i lufta
    const hill = (x, z) => {
      const d = Math.hypot(x, z);
      return smooth(16, 80, d) * (3.2 + 2.6 * Math.sin(x * 0.06 + 1) * Math.cos(z * 0.05)) + smooth(70, 190, d) * 15 * (0.6 + 0.4 * Math.sin(Math.atan2(z, x) * 5 + 1));
    };
    function instances(geo, mat, items, shadow) {
      const im = new T3.InstancedMesh(geo, mat, items.length);
      items.forEach((it, i) => {
        o.position.set(it.x, it.y, it.z);
        o.rotation.set(0, it.ry || 0, 0);
        o.scale.setScalar(it.s || 1);
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      });
      im.castShadow = im.receiveShadow = !!shadow;
      im.computeBoundingSphere();
      town.add(im);
      return im;
    }

    // ---------- Bakken ----------
    const ground = new T3.PlaneGeometry(520, 520, 110, 110);
    ground.rotateX(-Math.PI / 2);
    const gp = ground.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      // Tettest i midten
      const x = gp.getX(i), z = gp.getZ(i), k = 0.12 + 0.88 * (Math.max(Math.abs(x), Math.abs(z)) / 260) ** 1.1;
      gp.setX(i, x * k);
      gp.setZ(i, z * k);
      gp.setY(i, hill(x * k, z * k));
    }
    ground.computeVertexNormals();
    const snowMat = new T3.MeshStandardMaterial({ color: "#dfe9ff", roughness: 0.9 });
    snowMat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp; float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          vec3 gc = floor(vWp * 9.); float gh = h31(gc);
          float tw = sin(gh * 400. + dot(normalize(vWp - cameraPosition), vec3(90., 60., 90.)));
          totalEmissiveRadiance += vec3(.9,.95,1.2) * step(.97, gh) * smoothstep(.7, 1., tw) * smoothstep(.4, 0., length(fract(vWp * 9.) - .5)) * smoothstep(45., 8., length(vWp - cameraPosition)) * 2.5;`);
    };
    const gm = new T3.Mesh(ground, snowMat);
    gm.receiveShadow = true;
    town.add(gm);

    // ---------- Sokkelen midt på torget ----------
    const H = Tarn.BASE, B = Tarn.BASE_HALF;
    const stand = [
      part(Tarn.roundedBox(B * 2, 0.24, B * 2, 0.07), "#f7faff", { p: [0, H - 0.12, 0] }),
      part(Tarn.roundedBox(B * 2 - 0.3, H, B * 2 - 0.3, 0.05), "#8f1d2c", { p: [0, H / 2 - 0.1, 0] }),
      part(Tarn.roundedBox(B * 2 + 0.5, 0.3, B * 2 + 0.5, 0.1), "#c9d3e8", { p: [0, 0.12, 0] }),
      part(new T3.CylinderGeometry(4.6, 4.9, 0.16, 40), "#aab6d2", { p: [0, 0.02, 0] }),
    ];
    const bulbs = [];
    const BULB = ["#ff4438", "#ffd040", "#45e07a", "#4fb2ff", "#ff7ad0"].map((c) => new T3.Color(c).multiplyScalar(2.4));
    for (let f = 0; f < 4; f++) for (let i = 0; i < 9; i++) {
      const u = (i / 8 - 0.5) * (B * 2 - 0.3), v = H - 0.33 - 0.13 * Math.abs(Math.sin((i / 8) * Math.PI * 2));
      const a = (f * Math.PI) / 2, n = B - 0.1;
      bulbs.push(part(new T3.SphereGeometry(0.055, 8, 6), BULB[(i + f) % 5], { p: [Math.cos(a) * n - Math.sin(a) * u, v, Math.sin(a) * n + Math.cos(a) * u] }));
    }
    const sm = new T3.Mesh(merge(stand), new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
    sm.castShadow = sm.receiveShadow = true;
    town.add(sm);

    // ---------- Det store juletreet ----------
    const TREE = { x: -10.5, z: -5.2 };
    spots.push({ x: TREE.x, z: TREE.z, r: 4.5 });
    {
      const list = [part(new T3.CylinderGeometry(0.45, 0.6, 1.6, 10), "#4a3122", { p: [0, 0.8, 0] })];
      const TH = 12;
      const radius = (y) => 3.6 * (1 - (y - 1) / TH) ** 0.9;
      for (let i = 0; i < 9; i++) {
        const y = 1.1 + i * 1.25, rad = radius(y) + 0.25;
        const cone = new T3.ConeGeometry(rad, 2.3, 26, 3);
        const cp = cone.attributes.position;
        for (let j = 0; j < cp.count; j++) {
          const a = Math.atan2(cp.getZ(j), cp.getX(j)), rr = Math.hypot(cp.getX(j), cp.getZ(j));
          const k = 1 + 0.12 * Math.sin(a * 13) * (rr / rad);
          cp.setX(j, cp.getX(j) * k); cp.setZ(j, cp.getZ(j) * k); cp.setY(j, cp.getY(j) - 0.25 * Math.cos(a * 13) * (rr / rad));
        }
        cone.computeVertexNormals();
        list.push(part(cone, i % 2 ? "#17563c" : "#134a33", { p: [0, y + 1, 0] }));
      }
      for (let i = 0; i < 60; i++) {
        const y = 1.4 + (i / 60) * 10, a = i * 2.4;
        list.push(part(new T3.SphereGeometry(0.2, 10, 8), ["#d3162f", "#e9b53a", "#dfe9ff"][i % 3], { p: [Math.cos(a) * (radius(y) + 0.3), y, Math.sin(a) * (radius(y) + 0.3)] }));
      }
      const tl = [];
      for (let i = 0; i < 230; i++) {
        const y = 1.2 + (i / 230) * 10.8, a = i * 0.29;
        tl.push(part(new T3.SphereGeometry(0.075, 6, 5), i % 4 ? new T3.Color(3, 1.9, 0.7) : BULB[i % 5], { p: [Math.cos(a) * (radius(y) + 0.42), y, Math.sin(a) * (radius(y) + 0.42)] }));
      }
      const st = new T3.Shape();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 + Math.PI / 2, k = i % 2 ? 0.42 : 1;
        st[i ? "lineTo" : "moveTo"](Math.cos(a) * k, Math.sin(a) * k);
      }
      const star = new T3.ExtrudeGeometry(st, { depth: 0.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.1, bevelSegments: 1 });
      tl.push(part(star, new T3.Color(3.4, 2.3, 0.6), { p: [0, 14, 0], r: [0, Math.PI / 4, 0] }));
      const tree = new T3.Mesh(merge(list), new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
      const tlm = new T3.Mesh(merge(tl), lit);
      for (const m of [tree, tlm]) { m.position.set(TREE.x, 0, TREE.z); town.add(m); }
      tree.castShadow = tree.receiveShadow = true;
      glows.push({ x: TREE.x, z: TREE.z, r: 9, c: "#ffb04a", k: 0.7 });
      halos.push({ x: TREE.x, y: 14, z: TREE.z, s: 7, c: "#ffc860", k: 0.7 }, { x: TREE.x, y: 6, z: TREE.z, s: 11, c: "#ff9d3c", k: 0.06 });
    }

    // ---------- Kirka og husene ----------
    const groups = HOUSES.map((c, i) => ({ geo: houseGeo(c, 1 + (i % 3) * 0.16, i % 2 ? 1 : 1.55), items: [] }));
    const church = { x: 4, z: -27 };
    spots.push({ x: church.x, z: church.z, r: 7 });
    {
      const g = churchGeo();
      const it = [{ x: church.x, y: hill(church.x, church.z) - 0.2, z: church.z, ry: 0.35, s: 1.15 }];
      instances(g.solid, solid, it);
      instances(g.light, lit, it);
      glows.push({ x: church.x + 2, z: church.z + 7, r: 9, c: "#ffb04a", k: 0.6 });
    }
    let made = 0;
    for (let n = 0; n < 2500 && made < 125; n++) {
      const ring = n < 60 ? 12.5 + r() * 5 : 18 + r() * 72;
      // De fleste husene står bak tårnet, der kameraet ser
      const a = made % 4 ? -2.36 + (r() + r() - 1) * 1.15 : r() * Math.PI * 2;
      const x = Math.cos(a) * ring, z = Math.sin(a) * ring;
      if (!free(x, z, 2.6)) continue;
      // Ingen hus rett foran kameraet
      if (ring < 24 && x + z > 6) continue;
      spots.push({ x, z, r: 2.7 });
      const s = 0.95 + r() * 0.3;
      const ry = Math.atan2(-x, -z) + (r() - 0.5) * 0.7;
      groups[made % groups.length].items.push({ x, y: hill(x, z) - 0.12, z, ry, s });
      glows.push({ x: x + Math.sin(ry) * 3.3, z: z + Math.cos(ry) * 3.3, r: 5.5, c: "#ff9f3e", k: 0.6 });
      if (ring > 26) halos.push({ x, y: hill(x, z) + 2, z, s: 7, c: "#ff9a3c", k: 0.22 });
      made++;
    }
    groups.forEach((g) => {
      if (!g.items.length) return;
      // Bare husene rundt torget er nær nok til å kaste synlig skygge
      const near = g.items.filter((h) => Math.hypot(h.x, h.z) < 20), far = g.items.filter((h) => !near.includes(h));
      if (near.length) instances(g.geo.solid, solid, near, true);
      if (far.length) instances(g.geo.solid, solid, far);
      instances(g.geo.light, lit, g.items);
    });

    // ---------- Lyktestolper, snømenn og lysslynger ----------
    const lampSolid = merge([
      part(new T3.CylinderGeometry(0.05, 0.08, 2.7, 8), "#20283c", { p: [0, 1.35, 0] }),
      part(new T3.CylinderGeometry(0.16, 0.2, 0.2, 8), "#20283c", { p: [0, 0.1, 0] }),
      part(new T3.ConeGeometry(0.3, 0.26, 6), "#f4f8ff", { p: [0, 3.22, 0] }),
      part(new T3.TorusGeometry(0.2, 0.055, 6, 14), "#1f7a3a", { p: [0, 2.3, 0.09] }),
    ]);
    const lampLight = part(new T3.CylinderGeometry(0.19, 0.13, 0.38, 6), new T3.Color(3.4, 2, 0.8), { p: [0, 2.9, 0] });
    const lamps = [];
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i * Math.PI) / 4;
      lamps.push({ x: Math.cos(a) * 6.1, y: 0, z: Math.sin(a) * 6.1, ry: -a });
    }
    instances(lampSolid, solid, lamps, true);
    instances(lampLight, lit, lamps);
    lamps.forEach((l) => {
      glows.push({ x: l.x, z: l.z, r: 4.2, c: "#ffbd66", k: 0.75 });
      halos.push({ x: l.x, y: 2.9, z: l.z, s: 2.6, c: "#ffb450", k: 0.6 });
    });
    const wire = [];
    lamps.forEach((a, i) => {
      const b = lamps[(i + 1) % lamps.length];
      for (let j = 1; j < 9; j++) {
        const t = j / 9;
        wire.push(part(new T3.SphereGeometry(0.06, 6, 5), BULB[j % 5], { p: [a.x + (b.x - a.x) * t, 3 - Math.sin(t * Math.PI) * 0.55, a.z + (b.z - a.z) * t] }));
      }
    });
    town.add(new T3.Mesh(merge(bulbs.concat(wire)), lit));
    const man = merge([
      part(new T3.SphereGeometry(0.62, 18, 14), "#f6f9ff", { p: [0, 0.5, 0] }),
      part(new T3.SphereGeometry(0.44, 18, 14), "#f6f9ff", { p: [0, 1.3, 0] }),
      part(new T3.SphereGeometry(0.31, 18, 14), "#f6f9ff", { p: [0, 1.92, 0] }),
      part(new T3.ConeGeometry(0.055, 0.36, 8), "#ff8a2a", { p: [0, 1.92, 0.45], r: [Math.PI / 2, 0, 0] }),
      part(new T3.SphereGeometry(0.04, 6, 6), "#181820", { p: [0.11, 2.02, 0.27] }),
      part(new T3.SphereGeometry(0.04, 6, 6), "#181820", { p: [-0.11, 2.02, 0.27] }),
      part(new T3.TorusGeometry(0.3, 0.085, 8, 18), "#c4122a", { p: [0, 1.64, 0], r: [Math.PI / 2, 0, 0] }),
      part(new T3.CylinderGeometry(0.21, 0.23, 0.36, 16), "#20202c", { p: [0, 2.33, 0] }),
      part(new T3.CylinderGeometry(0.36, 0.36, 0.05, 18), "#20202c", { p: [0, 2.17, 0] }),
    ]);
    instances(man, solid, [{ x: 4.6, y: 0, z: -3.4, ry: 0.6 }, { x: -3, y: 0, z: 5.4, ry: 1.2, s: 0.8 }], true);

    // ---------- Skogen ----------
    const pines = [];
    for (let n = 0; n < 3000 && pines.length < 420; n++) {
      const a = r() * Math.PI * 2, d = 15 + Math.sqrt(r()) * 120;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!free(x, z, 0.7) || (d < 26 && x + z > 8)) continue;
      if (d < 60) spots.push({ x, z, r: 0.6 });
      pines.push({ x, y: hill(x, z) - 0.1, z, ry: r() * 6, s: 0.8 + r() * 0.95 });
    }
    instances(pineGeo(r), solid, pines, false);

    // ---------- Fjellene ----------
    const ridge = (rad, height, color, seed) => {
      const N = 220, rows = 7;
      const pos = [], idx = [], col = [];
      const rr = rng(seed);
      const ph = [rr() * 9, rr() * 9, rr() * 9, rr() * 9];
      const base = new T3.Color(color), white = new T3.Color("#dbe6ff");
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        const jag = Math.abs(Math.sin(a * 9 + ph[0])) * 0.5 + Math.abs(Math.sin(a * 21 + ph[1])) * 0.28 + Math.abs(Math.sin(a * 47 + ph[2])) * 0.13 + 0.25 * Math.sin(a * 3 + ph[3]) + 0.3;
        for (let j = 0; j < rows; j++) {
          const t = j / (rows - 1);
          const wob = Math.sin(a * 63 + j * 2.1) * 5 * (1 - t) + Math.sin(a * 37 - j * 1.3) * 7 * (1 - t);
          const R = rad + t * 55 + wob;
          const y = -4 + jag * height * t;
          pos.push(Math.cos(a) * R, y, Math.sin(a) * R);
          const snow = smooth(0.1, 0.55, t + 0.2 * Math.sin(a * 80 + j));
          const c = base.clone().lerp(white, snow * 0.85);
          col.push(c.r, c.g, c.b);
          if (i < N && j < rows - 1) { const k = i * rows + j; idx.push(k, k + rows, k + 1, k + rows, k + rows + 1, k + 1); }
        }
      }
      let g = new T3.BufferGeometry();
      g.setAttribute("position", new T3.Float32BufferAttribute(pos, 3));
      g.setAttribute("color", new T3.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g = g.toNonIndexed();
      g.computeVertexNormals();
      const m = new T3.Mesh(g, new T3.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: T3.DoubleSide }));
      town.add(m);
    };
    ridge(185, 17, "#33457c", 77);
    ridge(255, 36, "#2b3a70", 1234);

    // ---------- Lysflekker på snøen ----------
    {
      const g = new T3.PlaneGeometry(2, 2);
      g.rotateX(-Math.PI / 2);
      const im = new T3.InstancedMesh(g, new T3.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), glows.length);
      glows.forEach((l, i) => {
        o.position.set(l.x, hill(l.x, l.z) + 0.12, l.z);
        o.rotation.set(0, 0, 0);
        o.scale.set(l.r, 1, l.r);
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
        im.setColorAt(i, new T3.Color(l.c).multiplyScalar(l.k * 0.5));
      });
      im.renderOrder = 1;
      town.add(im);
    }
    // Myke punkter: lyshaloer og skyer
    function sprites(list, map, additive) {
      const g = new T3.BufferGeometry();
      g.setAttribute("position", new T3.Float32BufferAttribute(list.flatMap((l) => [l.x, l.y, l.z]), 3));
      g.setAttribute("tint", new T3.Float32BufferAttribute(list.flatMap((l) => { const c = new T3.Color(l.c); return [c.r, c.g, c.b, l.k]; }), 4));
      g.setAttribute("size", new T3.Float32BufferAttribute(list.map((l) => l.s), 1));
      const m = new T3.Points(g, new T3.ShaderMaterial({
        uniforms: { map: { value: map }, px: Tarn.px }, transparent: true, depthWrite: false, blending: additive ? T3.AdditiveBlending : T3.NormalBlending,
        vertexShader: "attribute vec4 tint; attribute float size; uniform float px; varying vec4 c; void main(){ c = tint; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(size * px / max(-m.z, .5), 480.); }",
        fragmentShader: "uniform sampler2D map; varying vec4 c; void main(){ gl_FragColor = vec4(c.rgb, c.a * texture2D(map, gl_PointCoord).a); }",
      }));
      m.frustumCulled = false;
      return m;
    }
    const haloPts = sprites(halos, glowTex, true);
    town.add(haloPts);

    // ---------- Skyer i flere lag, som tårnet vokser opp gjennom ----------
    const cloudTex = canvasTexture(512, (c, s) => {
      const q = rng(91);
      for (let i = 0; i < 70; i++) {
        const a = q() * 6.28, d = Math.sqrt(q()) * 0.31;
        const x = s / 2 + Math.cos(a) * d * s * 1.15, y = s * 0.55 + Math.sin(a) * d * s * 0.42, rad = s * (0.05 + q() * 0.1);
        const g = c.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, "rgba(255,255,255,.34)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, s, s);
      }
      // Lys på toppen fra månen, blå skygge under
      c.globalCompositeOperation = "source-atop";
      const g = c.createLinearGradient(0, s * 0.33, 0, s * 0.75);
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.45, "#aebbe6"); g.addColorStop(1, "#4d5b96");
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
    });
    const cloudMat = new T3.MeshBasicMaterial({ map: cloudTex, color: "#c9d4ff", transparent: true, opacity: 0.8, depthWrite: false, fog: false });
    const clouds = new T3.InstancedMesh(new T3.PlaneGeometry(1, 0.62), cloudMat, 90);
    clouds.frustumCulled = false;
    const cl = [];
    for (let i = 0; i < 90; i++) {
      // Skyteppet ligger på 15-19 meter, og noen skyer flyter høyere
      const high = i > 66;
      const d = (high ? 17 : 14) + Math.sqrt(r()) * 85;
      cl.push({ a: r() * 6.28, d, y: high ? 26 + r() * 34 : 13.5 + r() * 5, s: 13 + d * 0.28 + r() * 9, v: (0.05 + r() * 0.12) / d });
    }
    cl.sort((a, b) => b.d - a.d);
    scene.add(clouds);
    const cq = new T3.Quaternion();

    // ---------- Reinsdyrene og sleden som flyr forbi ----------
    const flight = new T3.Group();
    {
      const deer = (x) => [
        part(new T3.CapsuleGeometry(0.2, 0.6, 4, 10), "#8a5a34", { p: [x, 0, 0], r: [0, 0, Math.PI / 2] }),
        part(new T3.CapsuleGeometry(0.1, 0.4, 4, 8), "#8a5a34", { p: [x + 0.45, 0.34, 0], r: [0, 0, -0.6] }),
        part(new T3.SphereGeometry(0.14, 10, 8), "#9a6a42", { p: [x + 0.68, 0.58, 0], s: [1.5, 0.9, 0.85] }),
        ...[[-0.35, -0.8], [-0.25, -0.5], [0.3, 0.6], [0.4, 0.95]].map(([dx, rr], i) => part(new T3.CapsuleGeometry(0.045, 0.5, 3, 6), "#6f4627", { p: [x + dx * 1.25, -0.35, i % 2 ? 0.1 : -0.1], r: [0, 0, rr] })),
        ...[-1, 1].flatMap((k) => [
          part(new T3.CylinderGeometry(0.018, 0.025, 0.5, 5), "#ead9b8", { p: [x + 0.58, 0.88, k * 0.13], r: [k * 0.4, 0, 0.25] }),
          part(new T3.CylinderGeometry(0.014, 0.02, 0.25, 5), "#ead9b8", { p: [x + 0.62, 0.98, k * 0.17], r: [k * 0.5, 0, -0.7] }),
        ]),
      ];
      const s = [...deer(2.2), ...deer(3.9), ...deer(5.6)];
      s.push(part(new T3.CapsuleGeometry(0.42, 1, 6, 12), "#c4122a", { p: [0, 0.05, 0], r: [0, 0, Math.PI / 2], s: [1, 0.85, 1.1] }));
      s.push(part(new T3.BoxGeometry(0.16, 0.9, 0.95), "#c4122a", { p: [-0.78, 0.45, 0], r: [0, 0, 0.25] }));
      for (const z of [-0.36, 0.36]) s.push(part(new T3.CapsuleGeometry(0.04, 2, 4, 6), "#ffd05a", { p: [0.1, -0.5, z], r: [0, 0, Math.PI / 2] }));
      s.push(part(new T3.SphereGeometry(0.36, 12, 10), "#d3122c", { p: [0.1, 0.62, 0] }), part(new T3.SphereGeometry(0.2, 12, 10), "#f2b48c", { p: [0.14, 1.03, 0] }));
      s.push(part(new T3.SphereGeometry(0.19, 10, 8), "#ffffff", { p: [0.24, 0.92, 0] }), part(new T3.ConeGeometry(0.2, 0.45, 10), "#d3122c", { p: [0.06, 1.3, 0], r: [0, 0, 0.4] }));
      s.push(part(new T3.SphereGeometry(0.45, 12, 10), "#7a4a2a", { p: [-0.45, 0.65, 0] }), part(new T3.CylinderGeometry(0.012, 0.012, 5, 4), "#ffd05a", { p: [3, 0.25, 0], r: [0, 0, Math.PI / 2] }));
      const m = new T3.Mesh(merge(s), new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: "#ffffff", emissiveIntensity: 0.05 }));
      const nose = new T3.Mesh(new T3.SphereGeometry(0.07, 8, 6), new T3.MeshBasicMaterial({ color: new T3.Color(6, 0.4, 0.3) }));
      nose.position.set(6.5, 0.57, 0);
      flight.add(m, nose);
      flight.scale.setScalar(1.35);
      flight.visible = false;
      scene.add(flight);
    }

    // ---------- Snø ----------
    const SN = 1100;
    const sp = new Float32Array(SN * 3), sd = new Float32Array(SN);
    for (let i = 0; i < SN; i++) { sp[i * 3] = r() * 30; sp[i * 3 + 1] = r() * 24; sp[i * 3 + 2] = r() * 30; sd[i] = r(); }
    const sg = new T3.BufferGeometry();
    sg.setAttribute("position", new T3.BufferAttribute(sp, 3));
    sg.setAttribute("rnd", new T3.BufferAttribute(sd, 1));
    const su = { time: { value: 0 }, eye: { value: new V() }, map: { value: glowTex }, px: Tarn.px, amount: { value: 1 } };
    const snow = new T3.Points(sg, new T3.ShaderMaterial({
      uniforms: su, transparent: true, depthWrite: false,
      vertexShader: `attribute float rnd; uniform float time, px; uniform vec3 eye; varying float a;
        void main(){ vec3 size = vec3(30., 24., 30.);
          vec3 p = position + vec3(sin(time * .5 + rnd * 40.) * .9 + time * .35, -time * (.9 + rnd * .9), cos(time * .4 + rnd * 70.) * .9);
          p = mod(p - eye + size * .5, size) - size * .5 + eye;
          vec4 m = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * m;
          gl_PointSize = min((.05 + rnd * .07) * px / max(-m.z, .6), 26.);
          a = smoothstep(.8, 2.5, -m.z) * smoothstep(24., 14., -m.z) * (.45 + rnd * .5); }`,
      fragmentShader: "uniform sampler2D map; uniform float amount; varying float a; void main(){ float t = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(1.05, 1.1, 1.25, min(1., t * 1.7) * a * amount); }",
    }));
    snow.frustumCulled = false;
    snow.renderOrder = 5;
    scene.add(snow);

    const skyMesh = makeSky();
    scene.add(skyMesh);
    scene.fog = new T3.FogExp2(FOG.clone(), 0.0085);

    // ---------- Lys ----------
    const hemi = new T3.HemisphereLight("#6f8dff", "#3a3f7c", 0.36);
    const moon = new T3.DirectionalLight("#a9c4ff", 1.0);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    Object.assign(moon.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 50 });
    moon.shadow.bias = -0.0006;
    moon.shadow.normalBias = 0.025;
    moon.shadow.radius = 3;
    scene.add(hemi, moon, moon.target);

    let flightT = -9;
    return {
      glowTex, town, moon,
      environment: (renderer) => environment(renderer, scene),
      // Kalles hvert bilde. top er høyden på toppen av tårnet.
      update(dt, t, camera, focusY, span) {
        sky.time.value = su.time.value = t;
        su.eye.value.copy(camera.position);
        const y = camera.position.y;
        const alt = smooth(16, 55, y);
        sky.alt.value = alt;
        su.amount.value = 1 - 0.55 * smooth(24, 50, y);
        scene.fog.density = 0.0085 - 0.003 * smooth(4, 20, y);
        town.visible = y < 95;
        // Skyer
        cq.copy(camera.quaternion);
        cl.forEach((c, i) => {
          c.a += c.v * dt;
          o.position.set(Math.cos(c.a) * c.d, c.y, Math.sin(c.a) * c.d);
          // Skyer som kameraet er midt inni, krymper bort så de ikke dekker bildet
          const near = o.position.distanceTo(camera.position);
          const k = c.s * smooth(5, 16, near);
          o.quaternion.copy(cq);
          o.scale.set(k, k, 1);
          o.updateMatrix();
          clouds.setMatrixAt(i, o.matrix);
        });
        clouds.instanceMatrix.needsUpdate = true;
        cloudMat.opacity = 0.1 + 0.7 * smooth(5, 17, y);
        // Månelyset følger toppen av tårnet, så skyggene alltid er skarpe
        const sc = span || 8;
        moon.target.position.set(0, focusY - 2, 0);
        moon.position.set(9, focusY + 16, 3.5);
        if (Math.abs(moon.shadow.camera.right - sc) > 0.5) {
          Object.assign(moon.shadow.camera, { left: -sc, right: sc, top: sc, bottom: -sc });
          moon.shadow.camera.updateProjectionMatrix();
        }
        // Nissen flyr forbi av og til
        flightT += dt;
        if (flightT > 26) flightT = 0;
        const ft = flightT / 13;
        flight.visible = ft >= 0 && ft < 1;
        if (flight.visible) {
          const a = -2.36 + (0.5 - ft) * 1.5; // forbi bak tårnet
          flight.position.set(Math.cos(a) * 34, focusY + 3.4 + Math.sin(ft * Math.PI) * 2.2, Math.sin(a) * 34);
          flight.rotation.set(0, -a + Math.PI / 2, Math.cos(ft * Math.PI) * 0.16 + Math.sin(t * 4) * 0.03, "YXZ");
        }
        return flight;
      },
    };
  }

  Tarn.px = { value: 600 }; // piksler per meter på én meters avstand
  Tarn.buildWorld = build;
})();
