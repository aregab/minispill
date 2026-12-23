/* Nissens sledetur: sleden, nissen og reinsdyrene. Alt peker mot -z. */
(function () {
  "use strict";
  const T3 = window.THREE;
  const S = window.Sledetur;
  const { part, merge, tube, curve } = S;
  const GOLD = "#ffb52e", RED = "#c40f24", WHITE = "#f7f9ff";
  const ball = (r, w, h) => new T3.SphereGeometry(r, w || 16, h || 12);

  // ---------- Slede og nisse ----------
  function sleigh() {
    const paint = [], gold = [], soft = [], light = [];

    // Skroget: et tykt, buet bånd sett fra siden, trukket ut i bredden. x er fremover her.
    const hull = curve([[-1.55, 1.75, 0], [-1.5, 1.1, 0], [-1.2, 0.62, 0], [-0.4, 0.5, 0], [0.6, 0.5, 0], [1.3, 0.62, 0], [1.72, 1.05, 0], [1.72, 1.5, 0], [1.42, 1.62, 0]]).getPoints(40);
    const band = new T3.Shape();
    const inner = hull.map((p, i) => {
      const a = hull[Math.max(0, i - 1)], b = hull[Math.min(40, i + 1)];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      return [p.x - ((b.y - a.y) / l) * 0.12, p.y + ((b.x - a.x) / l) * 0.12];
    });
    hull.forEach((p, i) => (i ? band.lineTo(p.x, p.y) : band.moveTo(p.x, p.y)));
    inner.reverse().forEach((p) => band.lineTo(p[0], p[1]));
    const tub = new T3.ExtrudeGeometry(band, { depth: 1.7, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 2 });
    tub.translate(0, 0, -0.85);
    tub.rotateY(Math.PI / 2);
    paint.push(part(tub, RED));

    // Sidene med svungen overkant
    const side = new T3.Shape();
    side.moveTo(-1.5, 1.72);
    side.bezierCurveTo(-1.1, 1.75, -0.95, 1.25, -0.3, 1.15);
    side.bezierCurveTo(0.4, 1.05, 0.7, 1.0, 1.15, 1.35);
    side.bezierCurveTo(1.4, 1.5, 1.7, 1.3, 1.66, 1.02);
    side.bezierCurveTo(1.55, 0.7, 1.3, 0.6, 0.6, 0.52);
    side.lineTo(-0.5, 0.52);
    side.bezierCurveTo(-1.2, 0.58, -1.5, 1, -1.5, 1.72);
    const rim = side.getPoints(14);
    rim.pop();
    for (const x of [-0.88, 0.88]) {
      const g = new T3.ExtrudeGeometry(side, { depth: 0.08, bevelEnabled: false, curveSegments: 14 });
      g.translate(0, 0, -0.04);
      g.rotateY(Math.PI / 2);
      paint.push(part(g, "#a50b1e", [x, 0, 0]));
      const out = x + Math.sign(x) * 0.05;
      gold.push(part(new T3.TubeGeometry(curve(rim.map((p) => [out, p.y, -p.x]), true), 90, 0.045, 6, true), GOLD));
      // Snirkel på siden
      const swirl = [];
      for (let i = 0; i <= 26; i++) {
        const a = i * 0.36, q = 0.27 * (1 - i / 30);
        swirl.push([out, 0.88 + Math.sin(a) * q, 0.62 + Math.cos(a) * q]);
      }
      gold.push(part(tube(swirl, 0.024, 50, 5), GOLD));
      gold.push(part(tube([[out, 0.78, 0.3], [out, 0.95, -0.2], [out, 0.8, -0.7], [out, 1.05, -1.2]], 0.024, 24, 5), GOLD));
      // Meier
      gold.push(part(tube([[x, 0.05, 1.9], [x, 0, 1.2], [x, 0, -1.3], [x, 0.12, -2], [x, 0.6, -2.42], [x, 1.02, -2.28], [x, 1.0, -1.98], [x, 0.8, -2.02]], 0.065, 60, 8), GOLD));
      for (const z of [-1, 0, 1]) gold.push(part(tube([[x, 0, z], [x * 0.98, 0.3, z + 0.08], [x * 0.92, 0.55, z]], 0.042, 8, 6), GOLD));
      // Lyslenke langs kanten
      for (let i = 0; i < 9; i++) {
        const p = rim[Math.floor(2 + i * 2.6)];
        light.push(part(ball(0.05, 6, 5), new T3.Color(...[[3.2, 0.3, 0.25], [3, 1.9, 0.5], [0.3, 2.4, 0.8]][i % 3]), [out * 1.03, p.y + 0.06, -p.x]));
      }
    }
    // Pynt på baksiden: krans med sløyfe og gullkant
    soft.push(part(new T3.TorusGeometry(0.33, 0.11, 8, 22), "#1f8a4c", [0, 1.2, 1.68]));
    for (let i = 0; i < 9; i++) light.push(part(ball(0.042, 6, 5), new T3.Color(...[[3.2, 0.3, 0.25], [3, 1.9, 0.5]][i % 2]), [Math.cos(i * 0.7) * 0.33, 1.2 + Math.sin(i * 0.7) * 0.33, 1.79]));
    for (const x of [-1, 1]) gold.push(part(new T3.TorusGeometry(0.12, 0.045, 6, 12), GOLD, [x * 0.13, 0.86, 1.78], [0, 0, x * 0.5], [1.2, 0.8, 1]));
    gold.push(part(tube([[-0.86, 1.76, 1.6], [0, 1.9, 1.62], [0.86, 1.76, 1.6]], 0.06, 14, 7), GOLD));
    gold.push(part(tube([[-0.84, 0.72, 1.42], [0, 0.66, 1.42], [0.84, 0.72, 1.42]], 0.045, 14, 7), GOLD));
    // Lykter bak
    for (const x of [-0.72, 0.72]) {
      gold.push(part(new T3.CylinderGeometry(0.1, 0.13, 0.08, 8), GOLD, [x, 1.86, 1.55]));
      gold.push(part(new T3.ConeGeometry(0.16, 0.15, 8), GOLD, [x, 2.2, 1.55]));
      light.push(part(new T3.CylinderGeometry(0.09, 0.09, 0.24, 8), new T3.Color(3.4, 1.8, 0.6), [x, 2.01, 1.55]));
    }

    // Sekken med pakker
    soft.push(part(ball(0.78, 20, 14), "#8a5a2f", [0, 1.45, 0.75], null, [1, 1.05, 0.85]));
    soft.push(part(ball(0.6, 18, 12), "#7d4f28", [0.1, 1.95, 0.8], null, [1.05, 0.75, 0.85]));
    const gifts = [["#1f9d55", -0.42, 2.38, 0.72, 0.42], ["#2f6fe0", 0.12, 2.5, 0.95, 0.46], ["#e8b020", 0.52, 2.3, 0.62, 0.36], ["#d42a55", -0.05, 2.35, 0.45, 0.36], ["#f2f4ff", -0.2, 2.72, 0.85, 0.3]];
    gifts.forEach(([col, x, y, z, s], i) => {
      const rot = [0.2 * (i % 3) - 0.2, i * 1.1, 0.25 - 0.12 * i];
      paint.push(part(new T3.BoxGeometry(s, s, s), col, [x, y, z], rot));
      gold.push(part(new T3.BoxGeometry(s * 1.03, s * 1.03, s * 0.18), i === 2 ? RED : GOLD, [x, y, z], rot));
      gold.push(part(new T3.BoxGeometry(s * 0.18, s * 1.03, s * 1.03), i === 2 ? RED : GOLD, [x, y, z], rot));
    });

    // Nissen
    const coat = new T3.LatheGeometry([[0, 0], [0.55, 0], [0.64, 0.25], [0.6, 0.6], [0.46, 0.92], [0.24, 1.1], [0, 1.14]].map((a) => new T3.Vector2(...a)), 22);
    soft.push(part(coat, "#cf1428", [0, 0.72, -0.35]));
    soft.push(part(new T3.TorusGeometry(0.27, 0.12, 8, 18), WHITE, [0, 1.76, -0.35], [Math.PI / 2, 0, 0]));
    paint.push(part(new T3.TorusGeometry(0.6, 0.06, 6, 24), "#17120f", [0, 1.2, -0.35], [Math.PI / 2, 0, 0]));
    soft.push(part(ball(0.3), "#eeb08c", [0, 2.02, -0.4]));
    soft.push(part(ball(0.075, 8, 6), "#e07a62", [0, 2.02, -0.7]));
    for (const [x, y, z, r] of [[0, 1.84, -0.6, 0.23], [-0.17, 1.92, -0.54, 0.17], [0.17, 1.92, -0.54, 0.17], [0, 1.68, -0.63, 0.17], [-0.27, 2.02, -0.42, 0.12], [0.27, 2.02, -0.42, 0.12]]) soft.push(part(ball(r, 10, 8), WHITE, [x, y, z]));
    for (const x of [-0.11, 0.11]) paint.push(part(ball(0.035, 6, 5), "#1a100c", [x, 2.09, -0.67]));
    // Lua, med tuppen blafrende bakover
    soft.push(part(new T3.TorusGeometry(0.27, 0.095, 8, 20), WHITE, [0, 2.2, -0.37], [Math.PI / 2 - 0.12, 0, 0]));
    const hat = [];
    const hc = curve([[0, 2.16, -0.37], [0, 2.48, -0.3], [0.05, 2.7, -0.02], [0.12, 2.66, 0.34]]);
    for (let i = 0; i < 9; i++) hat.push(part(ball(0.29 * (1 - i / 10.5), 14, 10), "#cf1428", hc.getPoint(i / 8).toArray()));
    soft.push(...hat, part(ball(0.13, 10, 8), WHITE, [0.13, 2.62, 0.44]));
    // Armene holder tømmene
    for (const x of [-1, 1]) {
      soft.push(part(tube([[x * 0.42, 1.6, -0.35], [x * 0.68, 1.35, -0.6], [x * 0.42, 1.34, -1]], 0.15, 12, 9), "#cf1428"));
      soft.push(part(new T3.TorusGeometry(0.14, 0.065, 7, 14), WHITE, [x * 0.44, 1.34, -0.96]));
      soft.push(part(ball(0.14, 10, 8), "#1d6b3a", [x * 0.4, 1.36, -1.1]));
    }
    return { paint: merge(paint), gold: merge(gold), soft: merge(soft), light: merge(light) };
  }

  // ---------- Reinsdyr ----------
  function deer(red) {
    const fur = [], gloss = [];
    const COAT = "#a86c40", DARK = "#70452a", PALE = "#d9bf9f";
    fur.push(part(new T3.CapsuleGeometry(0.36, 0.85, 6, 14), COAT, [0, 1.3, 0.05], [Math.PI / 2, 0, 0], [1, 1, 1.05]));
    fur.push(part(ball(0.4), COAT, [0, 1.34, -0.42], null, [0.95, 1.08, 1]));
    fur.push(part(ball(0.33, 12, 10), PALE, [0, 1.16, -0.52], null, [0.85, 0.85, 0.9]));
    fur.push(part(tube([[0, 1.38, -0.5], [0, 1.72, -0.82], [0, 2.02, -0.98]], 0.21, 10, 10), COAT));
    fur.push(part(tube([[0, 1.18, -0.68], [0, 1.5, -0.94], [0, 1.8, -1.06]], 0.15, 8, 8), PALE));
    fur.push(part(ball(0.21, 14, 10), COAT, [0, 2.1, -1.08], null, [0.95, 1, 1.2]));
    fur.push(part(ball(0.145, 12, 9), DARK, [0, 2.0, -1.36], null, [0.95, 0.85, 1.3]));
    fur.push(part(ball(0.13, 8, 6), PALE, [0, 1.45, 0.66], null, [0.8, 1.3, 0.8]));
    for (const x of [-1, 1]) {
      fur.push(part(new T3.ConeGeometry(0.075, 0.26, 7), COAT, [x * 0.26, 2.2, -0.96], [0, 0, -x * 1.15]));
      gloss.push(part(ball(0.036, 7, 5), "#0c0705", [x * 0.17, 2.14, -1.22]));
      const horn = (pts, r) => fur.push(part(tube(pts.map((q) => [q[0] * x, q[1], q[2]]), r, 12, 6), "#e2cba6"));
      horn([[0.08, 2.26, -1], [0.26, 2.6, -0.82], [0.42, 2.92, -0.92], [0.36, 3.2, -1.12]], 0.038);
      horn([[0.2, 2.5, -0.87], [0.24, 2.68, -1.12], [0.2, 2.8, -1.24]], 0.03);
      horn([[0.36, 2.78, -0.86], [0.55, 2.98, -0.76], [0.58, 3.14, -0.78]], 0.028);
    }
    gloss.push(part(ball(red ? 0.1 : 0.062, 10, 8), red ? "#ff2010" : "#120a08", [0, 2.03, -1.54]));
    // Seletøy med dombjeller
    gloss.push(part(new T3.TorusGeometry(0.42, 0.045, 6, 22), RED, [0, 1.34, -0.3], null, [0.93, 1.02, 1]));
    gloss.push(part(new T3.TorusGeometry(0.385, 0.04, 6, 22), RED, [0, 1.3, 0.3]));
    gloss.push(part(new T3.TorusGeometry(0.235, 0.05, 6, 18), RED, [0, 1.72, -0.84], [-0.75, 0, 0]));
    for (let i = 0; i < 7; i++) {
      const a = -0.35 + (i / 6) * (Math.PI + 0.7);
      gloss.push(part(ball(0.055, 7, 6), GOLD, [Math.cos(a) * 0.42, 1.34 + Math.sin(a) * 0.46, -0.3]));
    }
    return { fur: merge(fur), gloss: merge(gloss) };
  }

  const TEAM = [[-0.75, -3.7], [0.75, -3.7], [-0.75, -6.5], [0.75, -6.5], [0, -9.1]]; // Rudolf fremst
  const LEGS = [[-0.2, -0.42, 0], [0.2, -0.42, 0.5], [-0.2, 0.48, 3.3], [0.2, 0.48, 3.8]];

  S.makeSleigh = function () {
    const std = (o) => new T3.MeshStandardMaterial(Object.assign({ vertexColors: true }, o));
    const mats = {
      paint: std({ roughness: 0.2, envMapIntensity: 1.5 }),
      gold: std({ roughness: 0.24, metalness: 0.75, envMapIntensity: 2.2, emissive: "#ff9a20", emissiveIntensity: 0.12 }),
      soft: std({ roughness: 0.85, envMapIntensity: 0.6 }),
      light: new T3.MeshBasicMaterial({ vertexColors: true }),
    };
    const root = new T3.Group();
    const body = new T3.Group();
    root.add(body);
    const geo = sleigh();
    for (const k in geo) {
      const m = new T3.Mesh(geo[k], mats[k]);
      m.castShadow = k !== "light";
      body.add(m);
    }

    const plain = deer(false), rudolf = deer(true);
    const herd = TEAM.map(([x, z], i) => {
      const g = new T3.Group();
      const d = i === 4 ? rudolf : plain;
      const a = new T3.Mesh(d.fur, mats.soft), b = new T3.Mesh(d.gloss, mats.paint);
      a.castShadow = true;
      g.add(a, b);
      root.add(g);
      return { g, x, z, phase: i * 1.3 };
    });
    const nose = new T3.Mesh(new T3.SphereGeometry(0.115, 10, 8), new T3.MeshBasicMaterial({ color: new T3.Color(7, 0.5, 0.25) }));
    nose.position.set(0, 2.03, -1.55);
    herd[4].g.add(nose);

    const upper = merge([part(new T3.CapsuleGeometry(0.095, 0.4, 4, 8), "#a86c40", [0, -0.24, 0])]);
    const lower = merge([part(new T3.CapsuleGeometry(0.058, 0.42, 4, 7), "#70452a", [0, -0.25, 0]), part(new T3.CylinderGeometry(0.065, 0.09, 0.14, 8), "#1c110a", [0, -0.53, 0])]);
    const up = new T3.InstancedMesh(upper, mats.soft, 20), low = new T3.InstancedMesh(lower, mats.soft, 20);
    up.frustumCulled = low.frustumCulled = false;
    up.castShadow = low.castShadow = true;
    root.add(up, low);

    // Tømmer: tynne gylne snorer fra dyr til dyr
    const reins = new T3.InstancedMesh(new T3.CylinderGeometry(0.022, 0.022, 1, 5), new T3.MeshBasicMaterial({ color: new T3.Color(1.5, 0.75, 0.22) }), 12);
    reins.frustumCulled = false;
    root.add(reins);

    const o = new T3.Object3D(), leg = new T3.Object3D(), q = new T3.Matrix4();
    const A = new T3.Vector3(), B = new T3.Vector3(), UP = new T3.Vector3(0, 1, 0);
    const anchor = (d, x, v) => v.set(x, 1.5, -0.1).applyMatrix4(d.g.matrix);

    return {
      root, body, mats, nose,
      // vx og vy er farten sideveis og oppover, run er hvor fort dyra løper
      pose(clock, vx, vy, run, tilt) {
        body.rotation.set(vy * 0.012 + Math.sin(clock * 2.1) * 0.02, -vx * 0.012, -vx * 0.022 + tilt, "YXZ");
        body.position.y = Math.sin(clock * 2.1) * 0.07;
        herd.forEach((d, i) => {
          const f = -d.z / 9;
          const t = clock * run + d.phase;
          d.g.position.set(d.x + vx * f * 0.11, vy * f * 0.12 + Math.abs(Math.sin(t)) * 0.16 - 0.1 + Math.sin(clock * 1.7 + i) * 0.05, d.z);
          d.g.rotation.set(vy * 0.018 + Math.sin(t + 0.6) * 0.06, -vx * 0.02, -vx * 0.013, "YXZ");
          d.g.updateMatrix();
          LEGS.forEach(([x, z, ph], j) => {
            const swing = Math.sin(t + ph), front = z < 0 ? 1 : 0;
            o.position.set(x, 1.18, z);
            o.rotation.set(swing * 0.85, 0, 0);
            o.updateMatrix();
            q.multiplyMatrices(d.g.matrix, o.matrix);
            up.setMatrixAt(i * 4 + j, q);
            leg.position.set(0, -0.5, 0);
            leg.rotation.set((front ? -1 : -0.75) * Math.max(0, Math.cos(t + ph) + 0.35), 0, 0);
            leg.updateMatrix();
            q.multiply(leg.matrix);
            low.setMatrixAt(i * 4 + j, q);
          });
        });
        up.instanceMatrix.needsUpdate = low.instanceMatrix.needsUpdate = true;
        body.updateMatrix();
        let n = 0;
        const rope = (a, b) => {
          o.position.copy(a).add(b).multiplyScalar(0.5);
          o.quaternion.setFromUnitVectors(UP, B.clone().sub(a).normalize());
          o.scale.set(1, a.distanceTo(b), 1);
          o.updateMatrix();
          reins.setMatrixAt(n++, o.matrix);
        };
        for (const s of [0, 1]) for (const e of [-0.4, 0.4]) {
          A.set(s ? 0.4 : -0.4, 1.36, -1.1).applyMatrix4(body.matrix);
          anchor(herd[s], e, B); rope(A, B);
          A.copy(B); anchor(herd[2 + s], e, B); rope(A, B);
          A.copy(B); anchor(herd[4], e, B); rope(A, B);
        }
        o.scale.setScalar(1);
        reins.instanceMatrix.needsUpdate = true;
        nose.material.color.setRGB(6 + Math.sin(clock * 5) * 1.5, 0.45, 0.22);
      },
    };
  };
})();
