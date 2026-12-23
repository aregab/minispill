/* Pepperkakerace: teksturer som tegnes i nettleseren, og hjelpere for å bygge former. */
(function () {
  "use strict";
  const T3 = window.THREE;
  const Race = window.PepperkakeRace;

  // Tilfeldige tall som blir like hver gang, så banen alltid ser lik ut.
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function canvasTexture(w, h, draw, opts) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new T3.CanvasTexture(c);
    if (!opts || !opts.data) t.colorSpace = T3.SRGBColorSpace;
    if (opts && opts.repeat) t.wrapS = t.wrapT = T3.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }

  const SWEETS = ["#ff3b5c", "#ffd23f", "#3ddc97", "#4cc9ff", "#ffffff", "#b86bff"];

  const tex = {
    // Pepperkakedeig med stekte flekker
    biscuit: () => canvasTexture(256, 256, (c, w, h) => {
      const r = rng(4);
      c.fillStyle = "#b9682c";
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) {
        const dark = r() < 0.6;
        c.fillStyle = dark ? "rgba(92,42,12," + r() * 0.3 + ")" : "rgba(240,170,95," + r() * 0.3 + ")";
        c.beginPath();
        c.arc(r() * w, r() * h, r() * (r() < 0.05 ? 7 : 2.6) + 0.4, 0, 7);
        c.fill();
      }
    }, { repeat: true }),

    // Rosa glasur med strøssel og hvite melisstriper langs kantene
    glaze: () => canvasTexture(1024, 1024, (c, w, h) => {
      const r = rng(9);
      c.fillStyle = "#e8538f";
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) {
        const x = r() * w, y = r() * h, s = 60 + r() * 120;
        for (const oy of [-h, 0, h]) {
          const g = c.createRadialGradient(x, y + oy, 0, x, y + oy, s);
          g.addColorStop(0, r() < 0.5 ? "rgba(255,150,190,.28)" : "rgba(190,30,100,.2)");
          g.addColorStop(1, "rgba(230,80,140,0)");
          c.fillStyle = g;
          c.fillRect(x - s, y + oy - s, s * 2, s * 2);
        }
      }
      c.lineCap = "round";
      for (let i = 0; i < 230; i++) {
        const x = 70 + r() * (w - 140), y = 16 + r() * (h - 32), a = r() * 7, l = 9;
        for (const pass of [0, 1]) {
          c.strokeStyle = pass ? SWEETS[Math.floor(r() * SWEETS.length)] : "rgba(110,10,50,.45)";
          c.lineWidth = 8;
          const o = pass ? 0 : 4;
          c.beginPath();
          c.moveTo(x - Math.cos(a) * l + o, y - Math.sin(a) * l + o);
          c.lineTo(x + Math.cos(a) * l + o, y + Math.sin(a) * l + o);
          c.stroke();
        }
      }
      c.fillStyle = "#fffaf5";
      for (const side of [0, 1]) {
        c.beginPath();
        c.moveTo(side * w, 0);
        for (let y = 0; y <= h; y += 8) {
          const wave = 34 + Math.sin((y / h) * Math.PI * 16) * 9 + Math.sin((y / h) * Math.PI * 6) * 6;
          c.lineTo(side ? w - wave : wave, y);
        }
        c.lineTo(side * w, h);
        c.fill();
      }
      c.fillRect(w / 2 - 11, h * 0.08, 22, h * 0.34);
      c.fillRect(w / 2 - 11, h * 0.58, 22, h * 0.34);
    }, { repeat: true }),

    // Skrå polkagrisstriper
    stripes: () => canvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = "#fff6f2";
      c.fillRect(0, 0, w, h);
      for (let i = -1; i < 3; i++) {
        const stripe = (x, bw, color) => {
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(x, 0); c.lineTo(x + bw, 0); c.lineTo(x + bw + w, h); c.lineTo(x + w, h);
          c.fill();
        };
        stripe(i * w - w, 58, "#d9122f");
        stripe(i * w - w + 78, 12, "#e8455c");
      }
    }, { repeat: true }),

    // Kjærlighet på pinne: spiral i én farge og hvitt
    swirl: (color) => canvasTexture(256, 256, (c, w) => {
      const img = c.createImageData(w, w);
      const col = new T3.Color(color).convertLinearToSRGB();
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
        const dx = x - w / 2, dy = y - w / 2;
        const v = Math.sin(Math.atan2(dy, dx) * 3 + Math.hypot(dx, dy) * 0.085);
        const m = Math.max(0, Math.min(1, v * 6 + 0.5));
        const i = (y * w + x) * 4;
        img.data[i] = 255 * (m + (1 - m) * col.r);
        img.data[i + 1] = 255 * (m * 0.96 + (1 - m) * col.g);
        img.data[i + 2] = 255 * (m * 0.94 + (1 - m) * col.b);
        img.data[i + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    }),

    // Peppermyntehjul
    mint: () => canvasTexture(256, 256, (c, w) => {
      c.fillStyle = "#fffaf6";
      c.fillRect(0, 0, w, w);
      c.translate(w / 2, w / 2);
      c.fillStyle = "#d9122f";
      for (let i = 0; i < 6; i++) {
        c.rotate(Math.PI / 3);
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(50, -40, 128, -26);
        c.lineTo(128, 48);
        c.quadraticCurveTo(50, 10, 0, 0);
        c.fill();
      }
      c.fillStyle = "#fffaf6";
      c.beginPath();
      c.arc(0, 0, 22, 0, 7);
      c.fill();
    }),

    // Turbofelt med lysende piler
    pad: () => canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = "#083b3a";
      c.fillRect(0, 0, w, h);
      c.lineWidth = 26;
      c.lineJoin = "round";
      c.strokeStyle = "#5bffd8";
      for (let i = 0; i < 2; i++) {
        const y = i * 128;
        c.beginPath();
        c.moveTo(46, y + 96); c.lineTo(128, y + 36); c.lineTo(210, y + 96);
        c.stroke();
      }
    }, { repeat: true }),

    waffle: () => canvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = "#f3bf62";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#c07c28";
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) c.fillRect(x * 64 + 9, y * 64 + 9, 46, 46);
      c.fillStyle = "#d9963d";
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) c.fillRect(x * 64 + 17, y * 64 + 17, 38, 38);
    }, { repeat: true }),

    banner: () => canvasTexture(1024, 192, (c, w, h) => {
      c.fillStyle = "#c3102b";
      c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 48) for (let y = 0; y < 2; y++) {
        c.fillStyle = (x / 48 + y) % 2 ? "#fff8f0" : "#2a120a";
        c.fillRect(x, y * 20, 48, 20);
        c.fillRect(x, h - 40 + y * 20, 48, 20);
      }
      c.fillStyle = "#fff8f0";
      c.font = "900 92px 'Arial Rounded MT Bold', system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("PEPPERKAKERACE", w / 2, h / 2 + 4, w - 60);
    }),

    glow: () => canvasTexture(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.35, "rgba(255,255,255,.45)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }),
  };

  // ---------- Former ----------
  // Gir en form én farge og eventuelt plassering, klar til å slås sammen med andre.
  function part(geo, color, place) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const c = new T3.Color(color);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
    g.setAttribute("color", new T3.BufferAttribute(arr, 3));
    if (place) {
      const o = new T3.Object3D();
      if (place.p) o.position.set(...place.p);
      if (place.r) o.rotation.set(...place.r);
      if (place.s) typeof place.s === "number" ? o.scale.setScalar(place.s) : o.scale.set(...place.s);
      o.updateMatrix();
      g.applyMatrix4(o.matrix);
    }
    return g;
  }
  const merge = (list) => T3.mergeGeometries(list, false);

  // Omriss av en pepperkakemann, cirka 2 høy, med føttene i y = 0.
  function gingerShape() {
    const s = new T3.Shape();
    s.moveTo(0, 0.55);
    s.bezierCurveTo(0.08, 0.3, 0.12, 0.05, 0.38, 0.02);
    s.bezierCurveTo(0.68, 0, 0.7, 0.25, 0.58, 0.45);
    s.bezierCurveTo(0.45, 0.7, 0.42, 0.8, 0.42, 0.95);
    s.bezierCurveTo(0.6, 0.92, 0.95, 0.85, 0.98, 1.08);
    s.bezierCurveTo(1, 1.32, 0.7, 1.34, 0.32, 1.32);
    s.bezierCurveTo(0.62, 1.5, 0.56, 2.08, 0, 2.08);
    s.bezierCurveTo(-0.56, 2.08, -0.62, 1.5, -0.32, 1.32);
    s.bezierCurveTo(-0.7, 1.34, -1, 1.32, -0.98, 1.08);
    s.bezierCurveTo(-0.95, 0.85, -0.6, 0.92, -0.42, 0.95);
    s.bezierCurveTo(-0.42, 0.8, -0.45, 0.7, -0.58, 0.45);
    s.bezierCurveTo(-0.7, 0.25, -0.68, 0, -0.38, 0.02);
    s.bezierCurveTo(-0.12, 0.05, -0.08, 0.3, 0, 0.55);
    return s;
  }

  // Pepperkakemann: { biscuit, icing } som hver sin sammenslåtte form. Ser mot +z.
  function gingerMan(scarf) {
    const shape = gingerShape();
    const body = new T3.ExtrudeGeometry(shape, {
      depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 8,
    });
    body.translate(0, 0, -0.08);
    const outline = shape.getPoints(8).map((p) => new T3.Vector3(p.x * 0.88, (p.y - 1.05) * 0.93 + 1.05, 0));
    outline.pop();
    const icing = [];
    for (const z of [0.15, -0.15]) {
      const path = new T3.CatmullRomCurve3(outline.map((p) => new T3.Vector3(p.x, p.y, z)), true);
      icing.push(part(new T3.TubeGeometry(path, 90, 0.025, 5, true), "#ffffff"));
    }
    const ball = (x, y, z, r, color) => icing.push(part(new T3.SphereGeometry(r, 10, 8), color, { p: [x, y, z] }));
    ball(-0.18, 1.78, 0.16, 0.06, "#2a120a");
    ball(0.18, 1.78, 0.16, 0.06, "#2a120a");
    ball(0, 1.05, 0.16, 0.075, "#e01535");
    ball(0, 0.8, 0.16, 0.075, "#19a552");
    icing.push(part(new T3.TorusGeometry(0.2, 0.03, 6, 14, Math.PI), "#ffffff", { p: [0, 1.65, 0.15], r: [0, 0, Math.PI] }));
    icing.push(part(new T3.TorusGeometry(0.33, 0.085, 8, 18), scarf, { p: [0, 1.33, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.62, 1] }));
    return { biscuit: part(body, "#ffffff"), icing: merge(icing) };
  }

  Object.assign(Race, { rng, tex, part, merge, gingerMan, SWEETS });
})();
