/*
 * Pakketårnet: fysikken (cannon-es).
 * Pakken som slippes er alltid i bevegelse. Når den ligger i ro, låses den, og
 * så regnes det ut om tyngdepunktet over hver pakke fortsatt har støtte. Mangler
 * støtten ett sted, slippes alt over løs, og tårnet velter på ordentlig.
 */
(function () {
  "use strict";
  const C = window.CANNON;
  const Tarn = (window.Pakketarn = window.Pakketarn || {});
  const STEP = 1 / 120;
  const BASE = 1; // høyden på sokkelen
  const BASE_HALF = 1.5;
  const PERFECT = 0.11; // så mange meter unna midten regnes som perfekt

  // Hjørnene til en pakke sett ovenfra (mot klokka)
  function corners(p) {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => {
      const x = (a * p.w) / 2, z = (b * p.d) / 2;
      return [p.x + x * c + z * s, p.z - x * s + z * c];
    });
  }
  const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  function area(poly) {
    let sum = 0;
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; sum += a[0] * b[1] - b[0] * a[1]; });
    return sum / 2;
  }
  const ccw = (poly) => (area(poly) < 0 ? poly.slice().reverse() : poly);
  // Flaten der to pakker berører hverandre
  function overlap(p, q) {
    let out = ccw(corners(p));
    const clip = ccw(corners(q));
    for (let i = 0; i < 4 && out.length; i++) {
      const a = clip[i], b = clip[(i + 1) % 4];
      const inn = out;
      out = [];
      inn.forEach((v, j) => {
        const n = inn[(j + 1) % inn.length];
        const sv = side(a, b, v), sn = side(a, b, n);
        if (sv >= 0) out.push(v);
        if (sv >= 0 !== sn >= 0) {
          const t = sv / (sv - sn);
          out.push([v[0] + (n[0] - v[0]) * t, v[1] + (n[1] - v[1]) * t]);
        }
      });
    }
    return out;
  }
  // Avstand fra et punkt til nærmeste kant. Negativ når punktet er utenfor.
  function margin(poly, x, z) {
    if (poly.length < 3) return -1;
    let m = Infinity;
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len > 1e-6) m = Math.min(m, side(a, b, [x, z]) / len);
    });
    return m;
  }

  function createTower(on) {
    // on: { land(gift, speed), perfect(gift), placed(gift, margin), miss(gift), collapse(index), bump(speed) }
    const world = new C.World({ gravity: new C.Vec3(0, -20, 0) });
    world.solver.iterations = 25;
    world.defaultContactMaterial.friction = 0.55;
    world.defaultContactMaterial.restitution = 0.02;
    world.defaultContactMaterial.contactEquationStiffness = 3e7;
    const fixed = (hx, hy, hz, y) => {
      const b = new C.Body({ mass: 0, shape: new C.Box(new C.Vec3(hx, hy, hz)) });
      b.position.y = y;
      world.addBody(b);
      return b;
    };
    fixed(200, 1, 200, -1);
    fixed(BASE_HALF, BASE / 2, BASE_HALF, BASE / 2);
    const base = { x: 0, z: 0, yaw: 0, w: BASE_HALF * 2, d: BASE_HALF * 2, top: BASE };

    const placed = [];
    const loose = []; // pakker som har falt av
    let active = null;
    let broken = false;
    let freed = [];
    let rest = 0;

    const topGift = () => placed[placed.length - 1] || base;
    const all = () => placed.concat(loose, active ? [active] : []);

    function drop(spec, x, y, z) {
      const body = new C.Body({
        mass: spec.w * spec.h * spec.d,
        shape: new C.Box(new C.Vec3(spec.w / 2, spec.h / 2, spec.d / 2)),
        linearDamping: 0.01,
        angularDamping: 0.05,
      });
      body.position.set(x, y, z);
      body.quaternion.setFromAxisAngle(new C.Vec3(0, 1, 0), spec.yaw);
      body.fixedRotation = true;
      body.updateMassProperties();
      body.velocity.set(0, -2, 0);
      const gift = Object.assign({}, spec, { body, mass: body.mass, touched: false, time: 0 });
      body.gift = gift;
      body.addEventListener("collide", (e) => {
        const speed = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (!gift.touched) gift.hit = Math.max(gift.hit || 0, speed);
        else if (speed > 2.5) on.bump(speed, gift);
        // Et hardt støt river løs pakker lenger ned når tårnet først raser
        if (broken && speed > 2.2 && e.body.gift && e.body.type === C.Body.STATIC) freed.push(e.body.gift);
      });
      world.addBody(body);
      active = gift;
      rest = 0;
      return gift;
    }

    function lock(g, x, z, yaw, bottom) {
      const b = g.body;
      b.type = C.Body.STATIC;
      b.mass = 0;
      b.updateMassProperties();
      b.velocity.setZero();
      b.angularVelocity.setZero();
      b.position.set(x, bottom + g.h / 2, z);
      b.quaternion.setFromAxisAngle(new C.Vec3(0, 1, 0), yaw);
      b.aabbNeedsUpdate = true;
      Object.assign(g, { x, z, yaw, top: bottom + g.h, locked: true });
    }
    function release(g) {
      if (!g.locked) return;
      g.locked = false;
      const b = g.body;
      b.type = C.Body.DYNAMIC;
      b.mass = g.mass;
      b.fixedRotation = false;
      b.updateMassProperties();
      b.wakeUp();
    }

    // Finner det svakeste punktet i tårnet.
    function stability() {
      let m = 0, mx = 0, mz = 0;
      let worst = Infinity, at = -1, dx = 0, dz = 0;
      for (let i = placed.length - 1; i >= 0; i--) {
        const g = placed[i], under = placed[i - 1] || base;
        m += g.mass; mx += g.x * g.mass; mz += g.z * g.mass;
        const k = margin(overlap(g, under), mx / m, mz / m);
        if (k < worst) { worst = k; at = i; dx = mx / m - under.x; dz = mz / m - under.z; }
      }
      return { margin: worst, at, dx, dz };
    }

    function accept(g, x, z, yaw, bottom) {
      lock(g, x, z, yaw, bottom);
      placed.push(g);
      active = null;
      const s = stability();
      if (s.margin < 0) {
        broken = true;
        const len = Math.hypot(s.dx, s.dz) || 1;
        for (let i = s.at; i < placed.length; i++) {
          release(placed[i]);
          // Et lite dytt, så raset kommer i gang uten lang venting
          const k = 0.12 * (i - s.at + 1);
          placed[i].body.velocity.set((s.dx / len) * k, 0, (s.dz / len) * k);
        }
        on.collapse(s.at, g);
      } else {
        on.placed(g, s.margin);
      }
    }
    function lose(g) {
      active = null;
      g.lostFor = 0;
      loose.push(g);
      on.miss(g);
    }

    function step() {
      world.step(STEP);
      while (freed.length) release(freed.pop());
      for (let i = loose.length - 1; i >= 0; i--) {
        loose[i].lostFor += STEP;
        if (loose[i].lostFor > 3.5 && !broken) {
          world.removeBody(loose[i].body);
          loose[i].gone = true;
          loose.splice(i, 1);
        }
      }
      const g = active;
      if (!g) return;
      const b = g.body, under = topGift();
      g.time += STEP;
      if (!g.touched) {
        if (!g.hit) return;
        g.touched = true;
        g.time = 0;
        on.land(g, g.hit);
        const c = Math.cos(under.yaw), s = Math.sin(under.yaw);
        const dx = b.position.x - under.x, dz = b.position.z - under.z;
        const onTop = b.position.y > under.top;
        if (onTop && placed.length && Math.abs(dx * c - dz * s) < PERFECT && Math.abs(dx * s + dz * c) < PERFECT) {
          g.perfect = true;
          on.perfect(g);
          accept(g, under.x, under.z, under.yaw, under.top);
          return;
        }
        b.fixedRotation = false;
        b.updateMassProperties();
      }
      if (b.position.y < under.top + 0.05) return lose(g);
      const up = b.quaternion.vmult(new C.Vec3(0, 1, 0));
      const calm = b.velocity.length() < 0.25 && b.angularVelocity.length() < 0.25;
      const flat = up.y > 0.994 && Math.abs(b.position.y - g.h / 2 - under.top) < 0.06;
      rest = calm && flat ? rest + STEP : 0;
      if (rest > 0.12) {
        const f = b.quaternion.vmult(new C.Vec3(1, 0, 0));
        accept(g, b.position.x, b.position.z, Math.atan2(-f.z, f.x), under.top);
      } else if (g.time > 2.5) {
        // Ligger og vipper: gi den en dytt utover
        const len = Math.hypot(b.position.x - under.x, b.position.z - under.z) || 1;
        b.velocity.x += ((b.position.x - under.x) / len) * 0.1;
        b.velocity.z += ((b.position.z - under.z) / len) * 0.1;
        if (g.time > 5) lose(g);
      }
    }

    return {
      STEP, placed, drop, step, stability, all, topGift,
      top: () => topGift().top,
      height: () => topGift().top - BASE,
      busy: () => !!active,
      broken: () => broken,
    };
  }

  Tarn.createTower = createTower;
  Tarn.BASE = BASE;
  Tarn.BASE_HALF = BASE_HALF;
  Tarn.PERFECT = PERFECT;
})();
