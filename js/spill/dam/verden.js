/* Dam i hytta: stua, bordet, brettet og brikkene. */
(function () {
  "use strict";
  const T3 = window.THREE;
  const Dam = window.Dam;
  const V = T3.Vector3;

  // ---------- Hjelpere (brukes også i motstander.js) ----------
  function canvasTexture(w, h, paint) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    paint(c.getContext("2d"), w, h);
    const t = new T3.CanvasTexture(c);
    t.colorSpace = T3.SRGBColorSpace;
    t.wrapS = t.wrapT = T3.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }
  function rng(seed) {
    return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  }
  const mat = (color, rough, more) => new T3.MeshStandardMaterial(Object.assign({ color, roughness: rough === undefined ? 0.7 : rough }, more));
  function mesh(geo, material, x, y, z, parent, flat) {
    const m = new T3.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    if (!flat) m.castShadow = true;
    m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  }
  // Eske med avrundede kanter
  function slab(w, h, d, r) {
    const s = new T3.Shape(), x = w / 2 - r, z = d / 2 - r;
    s.absarc(x, z, r, 0, Math.PI / 2);
    s.absarc(-x, z, r, Math.PI / 2, Math.PI);
    s.absarc(-x, -z, r, Math.PI, Math.PI * 1.5);
    s.absarc(x, -z, r, Math.PI * 1.5, Math.PI * 2);
    const b = Math.min(0.06, h / 3);
    const g = new T3.ExtrudeGeometry(s, { depth: h - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 6 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -h + b, 0); // oversiden ligger i y = 0
    return g;
  }
  // Tre med årer. Lysere og mørkere striper langs x.
  function woodTexture(base, dark, planks, seed) {
    const r = rng(seed);
    return canvasTexture(1024, 1024, (c, w, h) => {
      c.fillStyle = base;
      c.fillRect(0, 0, w, h);
      const p = h / planks;
      for (let i = 0; i < planks; i++) {
        c.save();
        c.beginPath();
        c.rect(0, i * p, w, p);
        c.clip();
        c.globalAlpha = r() * 0.22;
        c.fillStyle = r() < 0.5 ? dark : "#ffdcae";
        c.fillRect(0, i * p, w, p);
        c.strokeStyle = dark;
        const knot = r() * w, ky = (i + 0.3 + r() * 0.4) * p;
        for (let k = 0; k < 34; k++) {
          const y0 = i * p + (k / 34) * p + r() * 5;
          c.globalAlpha = 0.06 + r() * 0.2;
          c.lineWidth = 0.6 + r() * 2.2;
          c.beginPath();
          for (let x = 0; x <= w; x += 32) {
            const near = Math.exp(-(((x - knot) / 70) ** 2));
            c.lineTo(x, y0 + Math.sin((x / w) * 6.283 * 2 + i * 2) * 5 + Math.sign(y0 - ky) * near * p * 0.16);
          }
          c.stroke();
        }
        c.globalAlpha = 0.55;
        c.fillStyle = dark;
        c.beginPath();
        c.ellipse(knot, ky, p * 0.09, p * 0.05, 0, 0, 7);
        c.fill();
        c.restore();
        c.globalAlpha = 0.6;
        c.fillStyle = "#1a0c05";
        c.fillRect(0, i * p - 1.5, w, 3);
      }
      c.globalAlpha = 1;
    });
  }
  const at = (sq) => new V((sq & 7) - 3.5, 0, (sq >> 3) - 3.5);

  // ---------- Brikkene ----------
  const R = 0.405, H = 0.23;
  function pieceShape() {
    const p = [[0, 0], [R - 0.05, 0], [R, 0.05], [R, H - 0.05], [R - 0.05, H], [R - 0.1, H], [0, H]].map((q) => new T3.Vector2(q[0], q[1]));
    const g = new T3.LatheGeometry(p, 48);
    // Oversiden får bildet, sett rett ovenfra
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (2 * R), 0.5 - pos.getZ(i) / (2 * R));
    return g;
  }
  // Peppermynte: røde og hvite virvler
  const mint = () => canvasTexture(256, 256, (c, w) => {
    const m = w / 2;
    c.fillStyle = "#fffaf4";
    c.fillRect(0, 0, w, w);
    c.fillStyle = "#d4142c";
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.2832;
      c.beginPath();
      c.moveTo(m, m);
      for (let k = 0; k <= 20; k++) c.lineTo(m + Math.cos(a + k * 0.045) * k * 0.05 * m * 1.45, m + Math.sin(a + k * 0.045) * k * 0.05 * m * 1.45);
      for (let k = 20; k >= 0; k--) c.lineTo(m + Math.cos(a + 0.52 + k * 0.045) * k * 0.05 * m * 1.45, m + Math.sin(a + 0.52 + k * 0.045) * k * 0.05 * m * 1.45);
      c.fill();
    }
  });
  // Pepperkake med melisglasur
  const cookie = () => canvasTexture(256, 256, (c, w) => {
    const m = w / 2, r = rng(77);
    c.fillStyle = "#8a4a1c";
    c.fillRect(0, 0, w, w);
    for (let i = 0; i < 700; i++) {
      c.fillStyle = r() < 0.5 ? "rgba(60,24,5,.25)" : "rgba(214,140,70,.22)";
      c.beginPath();
      c.arc(r() * w, r() * w, 1 + r() * 3, 0, 7);
      c.fill();
    }
    c.strokeStyle = c.fillStyle = "#fffdf8";
    c.lineCap = "round";
    c.lineWidth = 9;
    c.beginPath();
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * 6.2832, q = w * 0.395 + Math.sin(a * 12) * w * 0.022;
      c.lineTo(m + Math.cos(a) * q, m + Math.sin(a) * q);
    }
    c.stroke();
    c.lineWidth = 8;
    c.translate(m, m);
    for (let i = 0; i < 6; i++) {
      c.rotate(Math.PI / 3);
      c.beginPath();
      c.moveTo(0, 0); c.lineTo(0, w * 0.27);
      c.moveTo(0, w * 0.15); c.lineTo(w * 0.07, w * 0.22);
      c.moveTo(0, w * 0.15); c.lineTo(-w * 0.07, w * 0.22);
      c.stroke();
    }
  });

  function crownGeometry() {
    const list = [];
    const add = (g, x, y, z) => { g.translate(x, y, z); list.push(g.index ? g.toNonIndexed() : g); };
    add(new T3.CylinderGeometry(0.21, 0.19, 0.12, 24, 1, true), 0, 0.06, 0);
    add(new T3.TorusGeometry(0.195, 0.024, 8, 28).rotateX(Math.PI / 2), 0, 0.01, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, x = Math.cos(a) * 0.205, z = Math.sin(a) * 0.205;
      add(new T3.ConeGeometry(0.075, 0.17, 4), x, 0.18, z);
      add(new T3.SphereGeometry(0.036, 10, 8), x, 0.275, z);
    }
    return T3.mergeGeometries(list, false);
  }

  let kit = null;
  function pieceKit() {
    const shape = pieceShape();
    kit = {
      shape,
      mats: {
        1: new T3.MeshPhysicalMaterial({ map: mint(), roughness: 0.24, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
        [-1]: mat("#ffffff", 0.78, { map: cookie() }),
      },
      crown: crownGeometry(),
      gold: mat("#ffc23c", 0.24, { metalness: 0.95, side: T3.DoubleSide, emissive: "#7a4300", emissiveIntensity: 0.35 }),
    };
  }
  function makePiece(value) {
    if (!kit) pieceKit();
    const g = new T3.Group();
    const m = kit.mats[Math.sign(value)];
    const base = mesh(kit.shape, m, 0, 0, 0, g);
    base.rotation.y = Math.random() * 6;
    // En dame er to brikker oppå hverandre, med krone på
    const top = new T3.Group();
    mesh(kit.shape, m, 0, H + 0.005, 0, top);
    const crown = mesh(kit.crown, kit.gold, 0, H * 2 + 0.02, 0, top);
    crown.scale.setScalar(1.45);
    top.visible = Math.abs(value) === 2;
    g.add(top);
    return { group: g, top, crown, value };
  }

  // ---------- Stua ----------
  function buildRoom(scene, renderer) {
    const r = rng(4711);
    scene.background = new T3.Color("#1a0f0b");

    // Lys: varm lampe over bordet, peis fra høyre, måne fra vinduet
    scene.add(new T3.HemisphereLight("#ffe2bd", "#4a2616", 0.75));
    const lamp = new T3.SpotLight("#ffdcae", 520, 40, 0.72, 0.75, 1.9);
    lamp.position.set(-4.5, 12.5, 6.5);
    lamp.target.position.set(0, 0, -1.5);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.camera.near = 4;
    lamp.shadow.camera.far = 30;
    lamp.shadow.bias = -0.0004;
    lamp.shadow.normalBias = 0.03;
    lamp.shadow.radius = 4;
    scene.add(lamp, lamp.target);
    const fire = new T3.PointLight("#ff9a4e", 75, 30, 1.8);
    fire.position.set(10, 2.5, -5);
    const moon = new T3.PointLight("#7fb0ff", 90, 22, 1.7);
    moon.position.set(-4, 6.5, -10.5);
    scene.add(fire, moon);

    // Tømmervegg
    const logTex = woodTexture("#8f6a48", "#4a301c", 4, 12);
    logTex.repeat.set(3, 1);
    const logs = new T3.InstancedMesh(new T3.CylinderGeometry(0.72, 0.72, 44, 18).rotateZ(Math.PI / 2), mat("#c8c2b4", 0.85, { map: logTex }), 22);
    const m4 = new T3.Matrix4(), q = new T3.Quaternion(), one = new V(1, 1, 1);
    for (let i = 0; i < 22; i++) {
      q.setFromEuler(new T3.Euler(r() * 6, 0, 0));
      logs.setMatrixAt(i, m4.compose(new V((r() - 0.5) * 4, -13.8 + i * 1.26, -13.4), q, one));
      logs.setColorAt(i, new T3.Color().setScalar(0.78 + r() * 0.25));
    }
    logs.receiveShadow = true;
    scene.add(logs);

    // Vindu med vinternatt, midt bak motstanderen
    const win = new T3.Group();
    win.position.set(0, 6.6, -12.5);
    scene.add(win);
    const W = 8.4, Hh = 6.2;
    const night = canvasTexture(1024, 768, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#0a1a48"); g.addColorStop(0.55, "#27509a"); g.addColorStop(1, "#7f9ed0");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const n = c.createLinearGradient(0, 40, 0, 330);
      n.addColorStop(0, "rgba(70,255,180,0)"); n.addColorStop(0.7, "rgba(70,255,180,.4)"); n.addColorStop(1, "rgba(70,255,180,0)");
      c.fillStyle = n;
      for (let x = 0; x < w; x += 3) { c.globalAlpha = 0.35 + 0.35 * Math.sin(x * 0.05) * Math.sin(x * 0.013); c.fillRect(x, Math.sin(x * 0.008) * 60, 3, 330); }
      c.globalAlpha = 1;
      c.fillStyle = "#fff";
      for (let i = 0; i < 110; i++) { c.globalAlpha = 0.3 + r() * 0.7; c.beginPath(); c.arc(r() * w, r() * h * 0.6, 0.7 + r() * 1.7, 0, 7); c.fill(); }
      c.globalAlpha = 1;
      c.shadowColor = "#fff4c8"; c.shadowBlur = 60;
      c.fillStyle = "#fff6d8";
      c.beginPath(); c.arc(w * 0.17, h * 0.24, 46, 0, 7); c.fill();
      c.shadowBlur = 0;
      const hill = (y, amp, col, k) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 8) c.lineTo(x, y + Math.sin(x * k + y) * amp + Math.sin(x * k * 2.7) * amp * 0.4); c.lineTo(w, h); c.fill(); };
      hill(h * 0.66, 46, "#5f82bb", 0.009);
      hill(h * 0.78, 24, "#a8c1e2", 0.007);
      for (let i = 0; i < 26; i++) {
        const x = (i / 25) * w + (r() - 0.5) * 40, y = h * (0.8 + r() * 0.1), s = 60 + r() * 80;
        for (let k = 0; k < 4; k++) {
          for (const [col, d] of [["#16344a", 0], ["#e6f0fc", -7]]) {
            c.fillStyle = col;
            c.globalAlpha = d ? 0.75 : 1;
            const t = y - s + k * s * 0.2 + d, b = t + s * (d ? 0.17 : 0.36), e = s * (0.1 + k * 0.085) * (d ? 0.6 : 1);
            c.beginPath(); c.moveTo(x, t); c.lineTo(x + e, b); c.lineTo(x - e, b); c.fill();
          }
        }
        c.globalAlpha = 1;
      }
      hill(h * 0.93, 10, "#dfeafa", 0.006);
    });
    const glass = new T3.Mesh(new T3.PlaneGeometry(W, Hh), new T3.MeshBasicMaterial({ map: night, fog: false, color: new T3.Color(0.85, 0.85, 0.85) }));
    win.add(glass);
    const frameMat = mat("#f3e6cf", 0.6);
    const bar = (w, h, x, y, d) => mesh(new T3.BoxGeometry(w, h, d || 0.3), frameMat, x, y, 0.15, win);
    bar(W + 0.8, 0.45, 0, Hh / 2, 0.6); bar(W + 1.2, 0.4, 0, -Hh / 2, 1.1);
    bar(0.45, Hh, -W / 2, 0, 0.6); bar(0.45, Hh, W / 2, 0, 0.6);
    bar(0.2, Hh, -W / 6, 0); bar(0.2, Hh, W / 6, 0); bar(W, 0.2, 0, 0.6);
    const snowMat = mat("#eef5ff", 0.9);
    for (let i = 0; i < 9; i++) mesh(new T3.SphereGeometry(0.42, 14, 10), snowMat, -W / 2 + 0.6 + i * 0.9, -Hh / 2 + 0.15, 0.1, win).scale.set(1.5, 0.42 + r() * 0.3, 0.5);
    // Gardiner
    const cloth = canvasTexture(256, 256, (c, w) => {
      c.fillStyle = "#a81d2c"; c.fillRect(0, 0, w, w);
      c.fillStyle = "rgba(255,236,205,.9)";
      for (let i = 0; i < 4; i++) { c.fillRect(i * 64, 0, 7, w); c.fillRect(0, i * 64, w, 7); }
      c.fillStyle = "rgba(60,0,8,.28)";
      for (let i = 0; i < 4; i++) { c.fillRect(i * 64 + 26, 0, 18, w); c.fillRect(0, i * 64 + 26, w, 18); }
    });
    for (const s of [-1, 1]) {
      const g = new T3.PlaneGeometry(2.6, Hh + 0.6, 40, 12), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) / (Hh + 0.6) + 0.5, pinch = 1 - 0.55 * Math.exp(-(((y - 0.36) / 0.2) ** 2));
        p.setX(i, s * (1.3 - (1.3 - s * p.getX(i)) * pinch));
        p.setZ(i, Math.sin(p.getX(i) * 9) * 0.13);
      }
      g.computeVertexNormals();
      mesh(g, mat("#ffffff", 0.95, { map: cloth, side: T3.DoubleSide }), s * (W / 2 - 0.5), 0.1, 0.55, win);
    }

    // Granbar med lys over vinduet
    const needles = [], bulbs = [], colors = ["#ff4a3c", "#ffc845", "#4ee07c", "#58a8ff"];
    const cone = new T3.ConeGeometry(0.045, 0.62, 4);
    for (let i = 0; i <= 46; i++) {
      const u = i / 46, x = (u - 0.5) * (W + 2.6), y = Hh / 2 + 0.15 + Math.abs(Math.sin(u * Math.PI * 3)) * -0.75 + 0.45;
      for (let k = 0; k < 9; k++) {
        const g = cone.clone();
        g.translate(0, 0.27, 0).rotateZ((r() - 0.5) * 3.4).rotateX(r() * 1.7).rotateY(r() * 6);
        needles.push(g.translate(x, y, 0.75).toNonIndexed());
      }
      if (i % 3 === 1) {
        const b = new T3.Mesh(new T3.SphereGeometry(0.13, 12, 10), new T3.MeshBasicMaterial({ color: new T3.Color(colors[i % 4]).multiplyScalar(2.2) }));
        b.position.set(x, y - 0.2, 1.15);
        b.userData = { base: b.material.color.clone(), p: r() * 6 };
        win.add(b);
        bulbs.push(b);
      }
    }
    mesh(T3.mergeGeometries(needles, false), mat("#1f5a34", 0.9), 0, 0, 0, win);

    // Peis til høyre
    const hearth = new T3.Group();
    hearth.position.set(13, -5, -11);
    hearth.rotation.y = -0.45;
    scene.add(hearth);
    const stone = canvasTexture(512, 512, (c, w) => {
      c.fillStyle = "#4b4642"; c.fillRect(0, 0, w, w);
      for (let y = 0; y < 8; y++) for (let x = -1; x < 6; x++) {
        const k = 118 + r() * 50;
        c.fillStyle = `rgb(${k + 10},${k},${k - 10})`;
        c.beginPath();
        c.roundRect(x * 90 + (y % 2) * 45 + 4, y * 64 + 4, 82, 56, 16);
        c.fill();
      }
    });
    const stoneMat = mat("#ffffff", 0.95, { map: stone });
    mesh(new T3.BoxGeometry(1.8, 8, 2.4), stoneMat, -3, 4, 0, hearth);
    mesh(new T3.BoxGeometry(1.8, 8, 2.4), stoneMat, 3, 4, 0, hearth);
    mesh(new T3.BoxGeometry(7.8, 9, 2.4), stoneMat, 0, 12.4, 0, hearth);
    mesh(new T3.BoxGeometry(9, 0.5, 3.2), mat("#6b3d1d", 0.7), 0, 8.1, 0.2, hearth);
    mesh(new T3.PlaneGeometry(5, 8), new T3.MeshBasicMaterial({ color: "#1c0803" }), 0, 4, -0.6, hearth, true);
    const flames = [];
    for (let i = 0; i < 9; i++) {
      const f = new T3.Mesh(new T3.SphereGeometry(0.62, 12, 10), new T3.MeshBasicMaterial({ color: new T3.Color(i % 3 ? "#ff7a1c" : "#ffcf4a").multiplyScalar(1.7), transparent: true, opacity: 0.85, depthWrite: false }));
      f.position.set(-1.6 + i * 0.4, 5, 0.3);
      f.userData.p = i * 1.7;
      hearth.add(f);
      flames.push(f);
    }
    // Julestrømper på peishylla
    [["#c4182c", -2.4], ["#1f7a46", -0.2], ["#c4182c", 2]].forEach(([col, x]) => {
      mesh(new T3.CapsuleGeometry(0.42, 1.5, 6, 14), mat(col, 0.95), x, 6.7, 1.9, hearth);
      mesh(new T3.CapsuleGeometry(0.4, 0.7, 6, 14).rotateZ(Math.PI / 2 - 0.3), mat(col, 0.95), x + 0.4, 5.75, 1.9, hearth);
      mesh(new T3.CylinderGeometry(0.55, 0.55, 0.5, 18), snowMat, x, 7.6, 1.9, hearth);
    });

    // Juletre til venstre
    const tree = new T3.Group();
    tree.position.set(-11.4, -5, -9);
    scene.add(tree);
    const green = [];
    for (let k = 0; k < 7; k++) {
      const y = 3 + k * 1.75, rad = 4.1 - k * 0.55;
      const g = new T3.ConeGeometry(rad, 2.9, 36, 4), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getZ(i), p.getX(i)), w = 1 + 0.13 * Math.sin(a * 11 + k) + (r() - 0.5) * 0.1;
        p.setX(i, p.getX(i) * w);
        p.setZ(i, p.getZ(i) * w);
        p.setY(i, p.getY(i) - (w - 1) * 1.6);
      }
      green.push(g.translate(0, y, 0));
    }
    const treeGeo = T3.mergeGeometries(green, false);
    treeGeo.computeVertexNormals();
    mesh(treeGeo, mat("#1d5a36", 0.95), 0, 0, 0, tree);
    for (let i = 0; i < 90; i++) {
      const u = r(), y = 2.2 + u * 12, rad = (4.2 - u * 3.9) * 0.93, a = i * 2.4;
      const lit = i % 2;
      const b = new T3.Mesh(new T3.SphereGeometry(lit ? 0.1 : 0.27, 14, 10), lit
        ? new T3.MeshBasicMaterial({ color: new T3.Color("#ffd27a").multiplyScalar(2.6) })
        : mat(["#d3202f", "#f0b93a", "#e8eef5"][i % 3], 0.2, { metalness: 0.6 }));
      b.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
      tree.add(b);
      if (lit) { b.userData = { base: b.material.color.clone(), p: r() * 6 }; bulbs.push(b); }
    }

    // ---------- Bordet ----------
    const tableTex = woodTexture("#a4673a", "#54290f", 6, 5);
    const table = mesh(new T3.BoxGeometry(30, 0.7, 18), mat("#ffffff", 0.55, { map: tableTex }), 0, -0.85, 3.6, scene);
    table.geometry.attributes.uv.needsUpdate = true;
    // Rød løper under brettet
    const runner = canvasTexture(512, 512, (c, w) => {
      c.fillStyle = "#b01c2c"; c.fillRect(0, 0, w, w);
      c.fillStyle = "#fff3df";
      for (const y of [18, 40, w - 48, w - 26]) c.fillRect(0, y, w, 8);
      for (const y of [84, w - 84]) for (let i = 0; i < 8; i++) {
        c.save();
        c.translate(i * 64 + 32, y);
        for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(0, 0); c.lineTo(9, -13); c.lineTo(0, -27); c.lineTo(-9, -13); c.fill(); }
        c.restore();
      }
    });
    runner.repeat.set(3, 1);
    mesh(new T3.BoxGeometry(29, 0.04, 11.6), mat("#ffffff", 0.95, { map: runner }), 0, -0.48, 0, scene, true);

    // Brettet: ramme og ruter
    const oak = woodTexture("#7a431f", "#33160a", 5, 31);
    oak.repeat.set(0.12, 0.12);
    mesh(slab(9.3, 0.42, 9.3, 0.28), mat("#ffffff", 0.42, { map: oak }), 0, -0.05, 0, scene);
    const squares = canvasTexture(1024, 1024, (c, w) => {
      const k = w / 8;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const dark = (x + y) & 1;
        c.fillStyle = dark ? "#1d5140" : "#f1dfbe";
        c.fillRect(x * k, y * k, k, k);
        c.save();
        c.beginPath(); c.rect(x * k, y * k, k, k); c.clip();
        for (let i = 0; i < 26; i++) {
          c.strokeStyle = dark ? "rgba(4,26,18,.35)" : "rgba(170,112,52,.24)";
          c.lineWidth = 0.6 + r() * 2;
          const o = r() * k, b = (r() - 0.5) * 16;
          c.beginPath();
          if (dark) { c.moveTo(x * k, y * k + o); c.quadraticCurveTo(x * k + k / 2, y * k + o + b, x * k + k, y * k + o); } else { c.moveTo(x * k + o, y * k); c.quadraticCurveTo(x * k + o + b, y * k + k / 2, x * k + o, y * k + k); }
          c.stroke();
        }
        c.restore();
      }
      c.strokeStyle = "#d8a440";
      c.lineWidth = 10;
      c.strokeRect(0, 0, w, w);
    });
    mesh(new T3.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), mat("#ffffff", 0.38, { map: squares }), 0, 0, 0, scene, true);

    // Kakaokopp, stearinlys og kakefat
    const mug = new T3.Group();
    mug.position.set(6.4, -0.46, -2.6);
    scene.add(mug);
    const enamel = mat("#1f6a4a", 0.25);
    mesh(new T3.LatheGeometry([[0, 0], [0.72, 0], [0.8, 0.08], [0.8, 1.5], [0.74, 1.54], [0.7, 1.5], [0.7, 0.2]].map((p) => new T3.Vector2(...p)), 36), enamel, 0, 0, 0, mug);
    mesh(new T3.TorusGeometry(0.42, 0.11, 12, 28), enamel, 0.95, 0.78, 0, mug);
    mesh(new T3.CircleGeometry(0.71, 30).rotateX(-Math.PI / 2), mat("#5a2c14", 0.3), 0, 1.33, 0, mug);
    for (let i = 0; i < 7; i++) mesh(slab(0.26, 0.2, 0.26, 0.08), snowMat, Math.cos(i * 2.2) * 0.38 * (i % 3 ? 1 : 0.2), 1.5, Math.sin(i * 2.2) * 0.38, mug).rotation.set(r(), r() * 3, r());
    const candles = [];
    [[-6.1, -3.4, 1.7], [-7.2, -2.5, 1.05], [7.7, -4.2, 1.5]].forEach(([x, z, h]) => {
      mesh(new T3.CylinderGeometry(0.62, 0.5, 0.16, 28), mat("#d9a441", 0.3, { metalness: 0.8 }), x, -0.38, z, scene);
      mesh(new T3.CylinderGeometry(0.33, 0.35, h, 24), mat("#fff3dc", 0.5, { emissive: "#ff9a3c", emissiveIntensity: 0.16 }), x, -0.3 + h / 2, z, scene);
      const f = new T3.Mesh(new T3.SphereGeometry(0.13, 14, 12), new T3.MeshBasicMaterial({ color: new T3.Color("#ffc35a").multiplyScalar(3.2) }));
      f.position.set(x, h - 0.02, z);
      scene.add(f);
      candles.push(f);
    });
    const glow = new T3.PointLight("#ffa648", 22, 11, 1.8);
    glow.position.set(-6.3, 2.2, -2.8);
    scene.add(glow);
    const plate = new T3.Group();
    plate.position.set(-6.9, -0.46, 1.6);
    scene.add(plate);
    mesh(new T3.LatheGeometry([[0, 0], [0.9, 0], [1.4, 0.16], [1.42, 0.2], [0.9, 0.08], [0, 0.08]].map((p) => new T3.Vector2(...p)), 40), mat("#f6f8fb", 0.2), 0, 0, 0, plate);
    if (!kit) pieceKit();
    [[-0.4, 0.1, 0.2, 0], [0.45, 0.1, 0.1, 0], [0, 0.1, -0.5, 0], [0.05, 0.3, 0, 0.12]].forEach(([x, y, z, a]) => {
      const c = mesh(kit.shape, kit.mats[-1], x, y, z, plate);
      c.rotation.set(a, x * 9, 0);
    });

    // Speilinger
    const env = new T3.Scene();
    const panel = (w, h, x, y, z, hex, k) => {
      const m = new T3.Mesh(new T3.PlaneGeometry(w, h), new T3.MeshBasicMaterial({ color: new T3.Color(hex).multiplyScalar(k), side: T3.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    env.add(new T3.Mesh(new T3.SphereGeometry(20, 16, 12), new T3.MeshBasicMaterial({ color: "#5a3620", side: T3.BackSide })));
    panel(5, 5, -4, 12, 6, "#ffe0b0", 7);
    panel(6, 4, 0, 6, -12, "#6f9cff", 2.4);
    panel(4, 5, 13, 1, -4, "#ff7a2a", 5);
    const gen = new T3.PMREMGenerator(renderer);
    scene.environment = gen.fromScene(env, 0.04).texture;
    scene.environmentIntensity = 0.42;
    gen.dispose();

    return {
      update(t) {
        const f = Math.sin(t * 11) * 0.07 + Math.sin(t * 23.7) * 0.05;
        fire.intensity = 75 * (1 + f * 1.5);
        glow.intensity = 22 * (1 + f);
        candles.forEach((c, i) => c.scale.set(1, 1.9 + Math.sin(t * 9 + i * 2) * 0.18 + f, 1));
        flames.forEach((m) => {
          const k = (t * 0.9 + m.userData.p) % 1;
          m.position.y = 4.9 + k * 1.7;
          m.scale.set(1.1 - k * 0.8, 1.7 - k * 0.6, 0.6);
          m.material.opacity = 0.85 * (1 - k * k);
        });
        bulbs.forEach((b) => b.material.color.copy(b.userData.base).multiplyScalar(0.72 + 0.28 * Math.sin(t * 1.6 + b.userData.p)));
      },
    };
  }

  Object.assign(Dam, { canvasTexture, mat, mesh, rng, at, makePiece, buildRoom, PIECE_H: H });
})();
