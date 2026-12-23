/* Pepperkakerace: pepperkakebilene. Bilen peker mot +z. */
(function () {
  "use strict";
  const T3 = window.THREE;
  const Race = window.PepperkakeRace;
  const { part, merge } = Race;
  let shared;

  function materials() {
    if (shared) return shared;
    const biscuit = Race.tex.biscuit();
    shared = {
      biscuit: new T3.MeshStandardMaterial({ map: biscuit, bumpMap: biscuit, emissiveMap: biscuit, emissive: "#ffffff", emissiveIntensity: 0.16, bumpScale: 1.2, roughness: 0.72, vertexColors: true, envMapIntensity: 0.7 }),
      gloss: new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0, envMapIntensity: 1.2 }),
      lamp: new T3.MeshBasicMaterial({ vertexColors: true }),
      wheelSide: new T3.MeshStandardMaterial({ map: Race.tex.mint(), roughness: 0.25 }),
      tyre: new T3.MeshStandardMaterial({ color: "#3a1a10", roughness: 0.5 }),
      hat: null,
    };
    return shared;
  }

  // Sidesnittet av bilen: x er lengde, y er høyde.
  function bodyShape() {
    const s = new T3.Shape();
    s.moveTo(-1.95, 0.42);
    s.bezierCurveTo(-2.15, 0.75, -2.05, 1.12, -1.6, 1.18);
    s.lineTo(-0.95, 1.2);
    s.lineTo(-0.8, 0.98);
    s.lineTo(0.42, 0.98);
    s.lineTo(0.6, 1.2);
    s.bezierCurveTo(1.2, 1.2, 1.95, 1.05, 2.1, 0.72);
    s.bezierCurveTo(2.18, 0.5, 2.05, 0.38, 1.85, 0.38);
    s.lineTo(-1.95, 0.38);
    return s;
  }

  function makeCar(color, trim) {
    const m = materials();
    const car = new T3.Group();
    const tilt = new T3.Group(); // krenger i svingene
    car.add(tilt);

    const width = 1.5;
    const shape = bodyShape();
    const body = new T3.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.14, bevelSegments: 4, curveSegments: 10 });
    body.translate(0, 0, -width / 2);
    body.rotateY(-Math.PI / 2);
    const uv = body.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, uv.getY(i) * 0.4);

    const biscuitParts = [part(body, "#ffffff")];
    const gloss = [];
    const lamps = [];
    const add = (geo, col, p, r, s) => gloss.push(part(geo, col, { p, r, s }));

    // Melisglasur rundt kanten på begge sider
    const pts = shape.getPoints(10).slice(0, -1);
    for (const x of [-0.87, 0.87]) {
      const line = pts.map((p) => new T3.Vector3(x, (p.y - 0.8) * 0.88 + 0.8, p.x * 0.95));
      gloss.push(part(new T3.TubeGeometry(new T3.CatmullRomCurve3(line, true, "catmullrom", 0.1), 110, 0.042, 6, true), "#ffffff"));
      // Bølger av glasur og nonstop på dørene
      const wave = [];
      for (let i = 0; i <= 24; i++) wave.push(new T3.Vector3(x * 1.01, 0.7 + Math.sin(i * 1.05) * 0.075, -1.45 + i * 0.12));
      gloss.push(part(new T3.TubeGeometry(new T3.CatmullRomCurve3(wave), 70, 0.034, 5), trim));
      for (let i = 0; i < 4; i++) add(new T3.SphereGeometry(0.1, 12, 8), Race.SWEETS[i], [x * 1.02, 0.95, -1.55 + (i > 1 ? 1.75 : 0) + i * 0.3], null, [0.5, 1, 1]);
    }
    // Panser og bakpart: farget glasur
    add(new T3.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), color, [0, 1.1, 1.15], null, [0.72, 0.2, 0.72]);
    add(new T3.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), color, [0, 1.16, -1.36], null, [0.76, 0.17, 0.44]);
    for (let i = 0; i < 3; i++) add(new T3.SphereGeometry(0.11, 12, 8), i % 2 ? "#ffffff" : trim, [0, 1.3 - Math.abs(i - 1) * 0.03, 0.75 + i * 0.36]);

    // Bakvinge av pepperkake på polkagrisstenger
    const wing = new T3.BoxGeometry(2.1, 0.1, 0.52);
    biscuitParts.push(part(wing, "#ffffff", { p: [0, 1.86, -1.8], r: [-0.12, 0, 0] }));
    for (const x of [-0.65, 0.65]) add(new T3.CylinderGeometry(0.06, 0.06, 0.65, 8), "#e01535", [x, 1.52, -1.72]);
    for (const z of [-2.06, -1.54]) add(new T3.CylinderGeometry(0.045, 0.045, 2.1, 6), "#ffffff", [0, 1.88 - (z + 1.8) * 0.12, z], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 5; i++) add(new T3.SphereGeometry(0.09, 10, 6), Race.SWEETS[(i * 2) % 6], [-0.8 + i * 0.4, 1.94, -1.8]);

    // Støtfangere, frontrute, eksosrør
    for (const z of [2.2, -2.13]) {
      const b = new T3.CylinderGeometry(0.11, 0.11, 1.75, 10);
      add(b, "#ffffff", [0, 0.48, z], [0, 0, Math.PI / 2]);
    }
    for (const x of [-0.42, 0.42]) add(new T3.CylinderGeometry(0.12, 0.09, 0.4, 12), "#5b2a16", [x, 0.62, -2.18], [Math.PI / 2, 0, 0]);
    add(new T3.TorusGeometry(0.62, 0.05, 8, 20, Math.PI), "#ffffff", [0, 1.12, 0.52], [-0.3, 0, 0], [1, 0.75, 1]);
    // Skilt
    add(new T3.BoxGeometry(0.62, 0.22, 0.05), "#ffffff", [0, 0.86, -2.16]);

    // Lykter: gule og røde geleknapper
    const drop = () => new T3.SphereGeometry(0.17, 14, 10);
    for (const x of [-0.58, 0.58]) {
      lamps.push(part(drop(), new T3.Color(2.8, 1.9, 0.8), { p: [x, 0.86, 2.1], s: [1, 1, 0.7] }));
      lamps.push(part(drop(), new T3.Color(1.7, 0.02, 0.05), { p: [x, 0.88, -2.08], s: [1.15, 0.85, 0.6] }));
    }

    // Sjåføren: pepperkakemann med nisselue
    const man = Race.gingerMan(trim);
    const seat = new T3.Object3D();
    seat.position.set(0, 0.55, -0.32);
    seat.scale.setScalar(0.72);
    seat.updateMatrix();
    biscuitParts.push(man.biscuit.applyMatrix4(seat.matrix));
    gloss.push(man.icing.applyMatrix4(seat.matrix));
    add(new T3.ConeGeometry(0.36, 0.62, 16, 3), color, [0, 2.24, -0.36], [-0.28, 0, 0]);
    add(new T3.TorusGeometry(0.33, 0.1, 8, 18), "#ffffff", [0, 1.96, -0.3], [Math.PI / 2 - 0.28, 0, 0]);
    add(new T3.SphereGeometry(0.13, 12, 8), "#ffffff", [0, 2.53, -0.47]);

    for (const [list, mat] of [[biscuitParts, m.biscuit], [gloss, m.gloss], [lamps, m.lamp]]) {
      const mesh = new T3.Mesh(merge(list), mat);
      mesh.castShadow = mat !== m.lamp;
      mesh.receiveShadow = mat === m.biscuit;
      tilt.add(mesh);
    }

    // Peppermyntehjul
    const wheelGeo = new T3.CylinderGeometry(0.47, 0.47, 0.36, 24);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheels = [];
    for (const [x, z] of [[-0.98, 1.25], [0.98, 1.25], [-0.98, -1.25], [0.98, -1.25]]) {
      const steer = new T3.Group();
      steer.position.set(x, 0.47, z);
      const w = new T3.Mesh(wheelGeo, [m.tyre, m.wheelSide, m.wheelSide]);
      w.castShadow = true;
      steer.add(w);
      car.add(steer);
      wheels.push({ steer, spin: w, front: z > 0 });
    }
    return { group: car, tilt, wheels };
  }

  Race.makeCar = makeCar;
  Race.carMaterials = materials;
})();
