/* Dam i hytta: de tre motstanderne på den andre siden av bordet. Egne figurer, laget for denne siden. */
(function () {
  "use strict";
  const T3 = window.THREE;
  const Dam = window.Dam;
  const { mat, mesh, rng, canvasTexture } = Dam;
  const V = T3.Vector3;
  const TABLE = -0.5;
  const BACK = -6.7; // der motstanderen sitter

  const INFO = {
    lett: {
      name: "Pelle Smånisse",
      about: "Fant akkurat ut hvordan brikkene går. Glemmer seg ofte.",
      start: ["Skal vi spille? Jeg har øvd!", "Jeg får pepperkakene, du får dropsene!"],
      take: ["Nam! Den tok jeg!", "Så du den?", "Hihi, min nå!"],
      lose: ["Oi, den så jeg ikke.", "Hei, den skulle jeg spise!", "Æsj da!"],
      king: ["Jeg fikk krone!", "Se på meg, jeg er konge!"],
      youKing: ["Wow, fin krone!", "Kan jeg også få en sånn?"],
      won: "Jeg vant! Jeg må fortelle det til mamma!",
      lost: "Du er skikkelig god! En gang til?",
    },
    middels: {
      name: "Snømannen Snøfte",
      about: "Kald i hodet og tenker noen trekk fram. Trives dårlig ved peisen.",
      start: ["Kan vi skynde oss? Jeg drypper litt.", "La oss spille, før jeg smelter."],
      take: ["Iskaldt utført.", "Den gikk rett i kjøleskapet.", "Snøft! Takk for den."],
      lose: ["Brr, den svei.", "Nå ble jeg varm i toppen.", "Det var frekt."],
      king: ["Krone passer fint til flosshatt.", "Nå blir det kaldt for deg."],
      youKing: ["En dame? Nå svetter jeg.", "Den kronen kler deg."],
      won: "Kaldt og rolig. Slik gjør vi det på jordet.",
      lost: "Jeg er helt smeltet. Godt spilt!",
    },
    vanskelig: {
      name: "Nissemor Magna",
      about: "Har ikke tapt siden 1962. Ser langt fram, og gir deg ingenting gratis.",
      start: ["Sett deg, vennen. Dette går fort.", "Kakao først, så skal du få bank."],
      take: ["Takk for den, vennen.", "Den hadde jeg ventet på.", "Du må se litt lenger fram."],
      lose: ["Jaså, du kan jo dette.", "Nei, se der ja.", "Den skal du få igjen for."],
      king: ["Endelig noen på mitt nivå.", "Nå rydder vi bordet."],
      youKing: ["En dame. Du overrasker meg.", "Pass godt på henne."],
      won: "Slik ja. Ta en pepperkake som trøst.",
      lost: "Slått i mitt eget kjøkken! Godt gjort.",
    },
  };

  // Myk kant av pels: en ring med ujevn overflate
  function fur(r, tube, material, squash) {
    const g = new T3.TorusGeometry(r, tube, 14, 60), p = g.attributes.position, q = new V(), c = new V();
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i);
      c.set(q.x, q.y, 0).setLength(r);
      const n = 1 + 0.1 * Math.sin(q.x * 23 + q.z * 31) * Math.sin(q.y * 27 + q.z * 17) + 0.06 * Math.sin(q.x * 47 + q.y * 41);
      q.sub(c).multiplyScalar(n).add(c);
      p.setXYZ(i, q.x, q.y, q.z);
    }
    g.rotateX(Math.PI / 2);
    g.computeVertexNormals();
    const m = mesh(g, material);
    m.scale.y = squash || 1;
    return m;
  }
  const lathe = (pts, seg) => new T3.LatheGeometry(pts.map((p) => new T3.Vector2(p[0], p[1])), seg || 40);
  const knit = (a, b) => {
    const t = canvasTexture(256, 256, (c, w) => {
      c.fillStyle = a;
      c.fillRect(0, 0, w, w);
      c.fillStyle = "rgba(0,0,0,.16)";
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { c.beginPath(); c.ellipse(x * 8 + 2, y * 8 + 4, 1.2, 4, 0.5, 0, 7); c.ellipse(x * 8 + 6, y * 8 + 4, 1.2, 4, -0.5, 0, 7); c.fill(); }
      c.fillStyle = b;
      const row = ["...x....", "..xxx...", ".xxxxx..", "xxx.xxx.", ".xxxxx..", "..xxx...", "...x....", "........", "x.x.x.x.", ".x.x.x.x"];
      row.forEach((l, y) => { for (let x = 0; x < 32; x++) if (l[x % 8] === "x") c.fillRect(x * 8, 112 + y * 8, 7.4, 7.4); });
    });
    t.repeat.set(3, 1.4);
    return t;
  };

  // Hodet peker mot spilleren (+z). Ansiktet er felles, og hver figur får sin egen pynt.
  function makeFace(head, o) {
    const f = { eyes: [], brows: [], mouths: {}, mood: "glad" };
    const dark = mat("#17100d", 0.2), white = mat("#ffffff", 0.18);
    for (const s of [-1, 1]) {
      const e = new T3.Group();
      e.position.set(s * o.eyeX, o.eyeY, o.eyeZ);
      const size = o.eye;
      if (!o.coal) mesh(new T3.SphereGeometry(size, 24, 18), white, 0, 0, 0, e, true).scale.set(0.92, 1.12, 0.5);
      const pupil = new T3.Group();
      if (!o.coal) mesh(new T3.SphereGeometry(size * 0.62, 20, 16), mat(o.iris, 0.25), 0, 0, size * 0.32, pupil, true).scale.z = 0.42;
      mesh(new T3.SphereGeometry(size * (o.coal ? 0.95 : 0.4), 20, 16), dark, 0, 0, size * (o.coal ? 0 : 0.44), pupil, true).scale.z = o.coal ? 0.7 : 0.5;
      const shine = new T3.Mesh(new T3.SphereGeometry(size * 0.15, 10, 8), new T3.MeshBasicMaterial({ color: "#ffffff" }));
      shine.position.set(-size * 0.2, size * 0.24, size * 0.68);
      pupil.add(shine);
      e.add(pupil);
      e.userData.pupil = pupil;
      head.add(e);
      f.eyes.push(e);
      const b = mesh(new T3.CapsuleGeometry(o.browR || 0.05, size * 1.2, 4, 10).rotateZ(Math.PI / 2), mat(o.brow, 0.9), s * o.eyeX, o.eyeY + size * 1.65, o.eyeZ + 0.06, head);
      b.userData = { s, y: b.position.y };
      f.brows.push(b);
    }
    // Munnene er buer. Bare én vises om gangen.
    const line = (fn, r) => {
      const pts = [];
      for (let i = 0; i <= 12; i++) { const u = i / 6 - 1; pts.push(new V(u * o.mouthW, fn(u), o.mouthZ - u * u * 0.09)); }
      const g = new T3.Group();
      if (o.coal) pts.filter((p, i) => i % 2 === 0).forEach((p) => mesh(new T3.SphereGeometry(0.07, 12, 10), dark, p.x, p.y, p.z, g, true));
      else mesh(new T3.TubeGeometry(new T3.CatmullRomCurve3(pts), 24, r || 0.035, 8), mat(o.lip, 0.6), 0, 0, 0, g, true);
      return g;
    };
    const put = (name, g) => { g.position.y = o.mouthY; g.visible = false; head.add(g); f.mouths[name] = g; };
    put("glad", line((u) => u * u * 0.17));
    put("sur", line((u) => -u * u * 0.13));
    put("tenker", line((u) => u * 0.05));
    const open = (w, h) => {
      const g = new T3.Group();
      mesh(new T3.SphereGeometry(1, 24, 16), mat("#4a0d12", 0.6), 0, -0.02, o.mouthZ - 0.04, g, true).scale.set(w, h, 0.1);
      if (!o.coal) mesh(new T3.SphereGeometry(1, 18, 12), mat("#e2606a", 0.5), 0, -h * 0.45, o.mouthZ, g, true).scale.set(w * 0.6, h * 0.4, 0.09);
      return g;
    };
    put("ler", open(o.mouthW * 0.85, 0.2));
    put("oi", open(0.13, 0.17));
    f.set = (mood) => {
      f.mood = mood;
      for (const k in f.mouths) f.mouths[k].visible = k === mood;
      const tilt = { glad: 0.05, ler: 0.12, sur: -0.34, tenker: -0.12, oi: 0.22 }[mood], up = { glad: 0, ler: 0.05, sur: -0.06, tenker: 0, oi: 0.13 }[mood];
      f.brows.forEach((b) => { b.userData.tilt = -b.userData.s * tilt; b.userData.up = up + (mood === "tenker" && b.userData.s > 0 ? 0.1 : 0); });
    };
    f.set("glad");
    return f;
  }

  const SKIN = { pelle: "#f6c39c", magna: "#f0b893" };
  function head(group, y, z, r, color) {
    const h = new T3.Group();
    h.position.set(0, y, z);
    group.add(h);
    const m = mesh(new T3.SphereGeometry(r, 48, 36), mat(color, 0.62), 0, 0, 0, h);
    return { h, ball: m };
  }
  const nisseHat = (h, r, y, tall, color, bend, trim) => {
    // Toppen av lua bøyer seg til siden
    const g = new T3.ConeGeometry(r, tall, 40, 24), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getY(i) / tall + 0.5;
      p.setX(i, p.getX(i) + bend * u * u);
      p.setY(i, p.getY(i) - Math.abs(bend) * 0.45 * u * u * u + Math.sin(u * 15) * 0.03);
    }
    g.computeVertexNormals();
    const hat = new T3.Group();
    hat.position.set(0, y, -0.08);
    hat.rotation.x = -0.12;
    h.add(hat);
    mesh(g, mat(color, 0.9), 0, tall / 2, 0, hat);
    const f = fur(r * 0.97, 0.2, trim, 0.95);
    hat.add(f);
    f.position.y = 0.04;
    mesh(new T3.IcosahedronGeometry(0.25, 3), trim, bend, tall * 1 - Math.abs(bend) * 0.45, 0, hat);
    return hat;
  };

  const BUILD = {
    lett(g) {
      const wool = mat("#ffffff", 0.95, { map: knit("#c4202f", "#fff4e0") }), trim = mat("#fff8ee", 1);
      mesh(lathe([[0, -1.6], [1.35, -1.6], [1.42, 0], [1.2, 1], [0.75, 1.65], [0.42, 1.85], [0, 1.9]]), wool, 0, 0, 0, g);
      const f = fur(0.5, 0.17, trim); f.position.y = 1.8; g.add(f);
      const { h } = head(g, 2.95, 0.1, 1.12, SKIN.pelle);
      const skin = mat(SKIN.pelle, 0.62), hair = mat("#f0b64a", 0.75);
      for (const s of [-1, 1]) {
        const e = mesh(new T3.SphereGeometry(0.3, 20, 16), skin, s * 1.13, -0.05, 0, h); e.scale.set(0.5, 1.05, 0.8); e.rotation.z = -s * 0.25;
        mesh(new T3.SphereGeometry(0.26, 18, 12), mat("#f08a78", 0.8), s * 0.66, -0.3, 0.82, h, true).scale.set(1, 0.72, 0.22);
        for (let i = 0; i < 3; i++) mesh(new T3.SphereGeometry(0.032, 8, 6), mat("#b8683c"), s * (0.5 + i * 0.12), -0.12 - (i % 2) * 0.09, 1 - i * 0.055, h, true);
      }
      mesh(new T3.SphereGeometry(0.19, 20, 16), mat("#f2a283", 0.55), 0, -0.1, 1.14, h);
      for (let i = 0; i < 9; i++) {
        const a = (i - 4) * 0.27, c = mesh(new T3.SphereGeometry(0.24, 16, 12), hair, Math.sin(a) * 1.02, 0.56 + Math.cos(a * 2) * 0.05, Math.cos(a) * 0.98 - 0.02, h);
        c.scale.set(0.62, 1.15, 0.5);
        c.rotation.set(-0.35, a, (i % 2 ? 0.35 : -0.25));
      }
      nisseHat(h, 1.12, 0.62, 2.1, "#cf2030", 0.85, trim);
      return { head: h, face: makeFace(h, { eyeX: 0.4, eyeY: 0.16, eyeZ: 0.93, eye: 0.235, iris: "#3f7fc4", brow: "#d99a34", mouthW: 0.36, mouthY: -0.52, mouthZ: 1.0, lip: "#a63c38" }), sleeve: wool, hand: mat("#2c8a50", 0.95), cuff: trim, shoulder: [1.15, 1.05], arm: 0.33, top: 5.1 };
    },
    middels(g) {
      const c = canvasTexture(256, 256, (k, w) => { const r = rng(9); k.fillStyle = "#f7fbff"; k.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { k.fillStyle = r() < 0.5 ? "rgba(160,190,230,.18)" : "rgba(255,255,255,.7)"; k.beginPath(); k.arc(r() * w, r() * w, 1 + r() * 4, 0, 7); k.fill(); } });
      const snow = mat("#ffffff", 0.88, { map: c }), coal = mat("#1b1b20", 0.45), felt = mat("#23232c", 0.7);
      mesh(new T3.SphereGeometry(1.75, 48, 36), snow, 0, 0.1, 0, g);
      for (let i = 0; i < 2; i++) mesh(new T3.SphereGeometry(0.13, 14, 12), coal, 0, 0.55 + i * 0.52, 1.68 - i * 0.24, g);
      const { h, ball } = head(g, 2.72, 0.1, 1.16, "#ffffff");
      ball.material = snow;
      const scarf = canvasTexture(128, 128, (k, w) => { k.fillStyle = "#1e7a4c"; k.fillRect(0, 0, w, w); k.fillStyle = "#f4d98a"; for (let i = 0; i < 4; i++) k.fillRect(i * 32, 0, 11, w); });
      scarf.repeat.set(7, 1);
      const sm = mat("#ffffff", 0.95, { map: scarf });
      const ring = mesh(new T3.TorusGeometry(0.98, 0.27, 16, 48).rotateX(Math.PI / 2), sm, 0, 1.72, 0.05, g); ring.scale.y = 0.95;
      const tail = mesh(new T3.CapsuleGeometry(0.26, 1.0, 6, 14), sm, 0.72, 0.98, 1.36, g); tail.scale.z = 0.45; tail.rotation.set(-0.18, 0, 0.14);
      const carrot = mesh(new T3.ConeGeometry(0.19, 1.05, 18, 8), mat("#f07a1e", 0.6), 0.02, -0.1, 1.55, h); carrot.rotation.x = Math.PI / 2 + 0.08;
      const hat = new T3.Group(); hat.position.set(0.1, 0.86, -0.1); hat.rotation.set(-0.08, 0, -0.13); h.add(hat);
      mesh(lathe([[0, 0], [1.35, 0], [1.42, 0.06], [1.35, 0.13], [0.86, 0.14], [0.8, 0.3], [0.88, 1.38], [0.84, 1.46], [0, 1.46]], 48), felt, 0, 0, 0, hat);
      mesh(new T3.CylinderGeometry(0.84, 0.83, 0.3, 40, 1, true), mat("#c4202f", 0.7), 0, 0.31, 0, hat);
      for (const s of [-1, 1]) { const l = mesh(new T3.SphereGeometry(0.2, 14, 10), mat("#2a8a4e", 0.6), 0.45 + s * 0.17, 0.42, 0.74, hat); l.scale.set(1, 0.5, 0.3); l.rotation.z = s * 0.5; }
      mesh(new T3.SphereGeometry(0.09, 12, 10), mat("#e2202f", 0.3), 0.45, 0.42, 0.83, hat);
      // Svettedråper som triller når det blir varmt
      const drops = [-1, 1].map((s) => { const d = mesh(new T3.SphereGeometry(0.09, 14, 12), mat("#8fd0ff", 0.05, { transparent: true, opacity: 0.85 }), s * 0.78, 0.4, 0.86, h, true); d.scale.y = 1.5; return d; });
      return { head: h, face: makeFace(h, { eyeX: 0.4, eyeY: 0.26, eyeZ: 1.03, eye: 0.17, coal: true, brow: "#4a2f1c", browR: 0.045, mouthW: 0.44, mouthY: -0.56, mouthZ: 1.04 }), sleeve: mat("#5a3a22", 0.95), hand: mat("#c4202f", 0.95), cuff: mat("#fff8ee", 1), shoulder: [1.45, 0.75], arm: 0.11, top: 4.95, drops };
    },
    vanskelig(g) {
      const wool = mat("#ffffff", 0.95, { map: knit("#6a2a4c", "#f1c9a8") }), silver = mat("#e9e6ea", 0.7), gold = mat("#e8b64a", 0.25, { metalness: 0.9 });
      mesh(lathe([[0, -1.6], [1.62, -1.6], [1.66, 0], [1.4, 0.95], [0.85, 1.55], [0.45, 1.8], [0, 1.85]]), wool, 0, 0, 0, g);
      // Sjal
      const shawl = mat("#ffffff", 0.95, { map: knit("#1f6a5c", "#ffe3a8"), side: T3.DoubleSide });
      mesh(lathe([[0.62, 1.78], [1.12, 1.42], [1.6, 0.85], [1.82, 0.2], [1.88, 0.1], [1.78, 0.12]]), shawl, 0, 0, 0, g);
      mesh(new T3.SphereGeometry(0.2, 20, 16), gold, 0, 1.36, 1.24, g).scale.z = 0.5;
      const { h } = head(g, 2.86, 0.1, 1.1, SKIN.magna);
      for (const s of [-1, 1]) {
        mesh(new T3.SphereGeometry(0.3, 18, 12), mat("#e88674", 0.8), s * 0.6, -0.32, 0.8, h, true).scale.set(1, 0.72, 0.25);
        const rim = mesh(new T3.TorusGeometry(0.315, 0.034, 10, 40), gold, s * 0.38, 0.06, 1.13, h, true); rim.rotation.y = s * 0.16;
        const arm = mesh(new T3.CylinderGeometry(0.022, 0.022, 0.95, 8).rotateX(Math.PI / 2), gold, s * 0.88, 0.1, 0.68, h, true); arm.rotation.y = -s * 0.42;
        mesh(new T3.SphereGeometry(0.075, 12, 10), gold, s * 1.1, -0.42, 0.16, h);
        // Hår i bølger fra midtskillen, og fletter i nakken
        for (let i = 0; i < 5; i++) { const a = 0.17 + i * 0.3, b = mesh(new T3.SphereGeometry(0.33, 18, 14), silver, s * Math.sin(a) * 1.0, 0.68 - i * 0.13, Math.cos(a) * 0.86, h); b.scale.set(1, 0.72, 0.62); b.rotation.y = s * a; }
        mesh(new T3.SphereGeometry(0.44, 20, 16), silver, s * 1.05, -0.02, -0.25, h).scale.set(0.7, 1, 1);
      }
      mesh(new T3.CylinderGeometry(0.03, 0.03, 0.2, 8).rotateZ(Math.PI / 2), gold, 0, 0.1, 1.19, h, true);
      mesh(new T3.SphereGeometry(0.17, 20, 16), mat("#e79a7c", 0.55), 0, -0.16, 1.12, h);
      nisseHat(h, 1.06, 0.72, 1.5, "#9c1b30", -0.62, mat("#fff8ee", 1));
      return { head: h, face: makeFace(h, { eyeX: 0.38, eyeY: 0.06, eyeZ: 0.95, eye: 0.19, iris: "#4b7a4a", brow: "#dcd8de", browR: 0.07, mouthW: 0.3, mouthY: -0.55, mouthZ: 0.99, lip: "#b0323e" }), sleeve: wool, hand: mat("#c4202f", 0.95), cuff: mat("#fff8ee", 1), shoulder: [1.38, 1.0], arm: 0.36, top: 4.7 };
    },
  };

  function limb(r, material, scene) {
    return mesh(new T3.CylinderGeometry(r * 0.92, r, 1, 18), material, 0, 0, 0, scene);
  }
  const UP = new V(0, 1, 0), d = new V();
  function stretch(m, a, b) {
    d.subVectors(b, a);
    const l = d.length();
    m.position.copy(a).addScaledVector(d, 0.5);
    m.scale.y = l;
    m.quaternion.setFromUnitVectors(UP, d.divideScalar(l || 1));
  }

  function makeOpponent(scene, key) {
    const root = new T3.Group(), g = new T3.Group();
    root.position.set(0, TABLE, BACK);
    root.add(g);
    const o = BUILD[key](g);
    scene.add(root);
    const arms = [-1, 1].map((s) => {
      const a = {
        s, upper: limb(o.arm, o.sleeve, root), lower: limb(o.arm, o.sleeve, root),
        elbow: mesh(new T3.SphereGeometry(o.arm * 0.97, 18, 14), o.sleeve, 0, 0, 0, root),
        hand: new T3.Group(), pos: new V(s * 1.5, 0.3, 1.9), rest: new V(s * 1.62, 0.27, 1.85),
      };
      const palm = mesh(new T3.SphereGeometry(0.37, 24, 18), o.hand, 0, 0, 0.12, a.hand);
      palm.scale.set(0.9, 0.62, 1.15);
      mesh(new T3.SphereGeometry(0.16, 16, 12), o.hand, -s * 0.3, 0.02, 0.05, a.hand).scale.set(1, 0.85, 1.5);
      const c = fur(0.3, 0.12, o.cuff);
      c.rotation.x = Math.PI / 2;
      c.position.z = -0.27;
      a.hand.add(c);
      root.add(a.hand);
      return a;
    });
    const look = new V(0, 0, 3), goal = new V(0, 0, 3), shoulder = new V(), elbow = new V(), wrist = new V();
    let lean = 0, blink = 2, chew = 0, moodT = 0, idle = "glad", grab = null, hop = 0, wave = 0;
    const me = {
      key, info: INFO[key], root,
      top: () => new V(0, o.top + TABLE, BACK),
      // Der maten forsvinner inn
      mouth: () => o.head.localToWorld(new V(0, -0.5, 1.2)),
      look(p) { goal.copy(p); },
      mood(name, sec) { o.face.set(name); moodT = sec || 0; if (!sec) idle = name; },
      chew() { chew = 1.1; },
      cheer() { hop = 1.6; },
      // Hånden følger et punkt på brettet (null = tilbake på bordet)
      reach(p) { grab = p; },
      hello() { wave = 1.6; },
      update(dt, t) {
        const k = 1 - Math.exp(-dt * 7);
        if (moodT > 0 && (moodT -= dt) <= 0) o.face.set(idle);
        // Lener seg fram for å rekke langt
        const far = grab ? Math.max(0, (grab.z + 4.2) / 7.7) : 0;
        lean += (far - lean) * k;
        g.rotation.x = lean * 0.3;
        g.position.z = lean * 0.9;
        g.position.y = Math.sin(t * 1.7) * 0.025;
        if (hop > 0) { hop -= dt; g.position.y += Math.abs(Math.sin(hop * 7)) * 0.28; }
        look.lerp(goal, 1 - Math.exp(-dt * 5));
        const lx = Math.atan2(look.x, look.z - BACK), ly = Math.atan2(2.4 - look.y, Math.hypot(look.x, look.z - BACK));
        const think = o.face.mood === "tenker" ? 1 : 0;
        o.head.rotation.set(ly * 0.42 - lean * 0.3 + (chew > 0 ? Math.sin(chew * 26) * 0.03 : 0), lx * 0.75, Math.sin(t * 0.8) * 0.03 + think * 0.09);
        o.face.eyes.forEach((e) => {
          const p = e.userData.pupil;
          p.position.set(lx * 0.09, -ly * 0.1 + 0.02, 0);
        });
        if ((blink -= dt) < 0) blink = 2 + Math.random() * 3;
        const lid = blink < 0.13 ? 0.1 : 1;
        o.face.eyes.forEach((e) => { e.scale.y = lid; });
        o.face.brows.forEach((b) => {
          b.rotation.z += ((b.userData.tilt || 0) - b.rotation.z) * k;
          b.position.y += (b.userData.y + (b.userData.up || 0) - b.position.y) * k;
        });
        if (chew > 0) {
          chew -= dt;
          const open = o.face.mouths[o.face.mood];
          open.scale.y = 1 + Math.sin(chew * 26) * 0.5;
          if (chew <= 0) open.scale.y = 1;
        }
        if (o.drops) o.drops.forEach((q, i) => { const u = (t * 0.22 + i * 0.5) % 1; q.position.y = 0.55 - u * 0.75; q.position.z = 0.86 + Math.sin(u * 3.14) * 0.12; q.scale.setScalar(Math.min(1, u * 5, (1 - u) * 5) + 0.01); });
        if (wave > 0) wave -= dt;
        const side = grab && grab.x < -0.2 ? 0 : 1; // hånden på samme side som brikken
        arms.forEach((a, i) => {
          const want = d.copy(a.rest);
          if (grab && i === side) want.set(grab.x, grab.y - TABLE + 0.3, grab.z - BACK - 0.12);
          else if (wave > 0 && i === 1) want.set(2.25 + Math.sin(wave * 11) * 0.3, 2.7, 0.9);
          else if (think && i === 0) want.set(-0.42, 1.95, 1.42);
          else if (hop > 0) want.set(a.s * 1.9, 3 + Math.sin(hop * 14) * 0.3, 0.8);
          a.pos.lerp(want, 1 - Math.exp(-dt * (grab && i === side ? 22 : 8)));
          a.hand.position.copy(a.pos);
          shoulder.set(a.s * o.shoulder[0], o.shoulder[1], 0.15);
          g.updateMatrix();
          shoulder.applyMatrix4(g.matrix);
          const dist = shoulder.distanceTo(a.pos);
          elbow.copy(shoulder).lerp(a.pos, 0.5);
          const bend = Math.max(0.12, 1.15 - dist * 0.2);
          elbow.x += a.s * bend * 0.8;
          elbow.y += dist > 3 ? 0.5 : -bend * 0.35;
          a.hand.lookAt(root.localToWorld(wrist.copy(a.pos).multiplyScalar(2).sub(elbow)));
          wrist.copy(a.pos).lerp(elbow, 0.26 / Math.max(0.3, a.pos.distanceTo(elbow)));
          stretch(a.upper, shoulder, elbow);
          stretch(a.lower, elbow, wrist);
          a.elbow.position.copy(elbow);
        });
      },
      remove() { scene.remove(root); root.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); },
    };
    return me;
  }

  Object.assign(Dam, { makeOpponent, OPPONENTS: INFO });
})();
