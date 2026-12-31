/*
 * Utforløperen: kropp, hjelm og støvler modelleres som myke former (avstandsfunksjoner) og gjøres om til
 * trekantnett når siden lastes. Kroppen er ett sammenhengende nett som bøyes av et skjelett.
 * I modellen er y opp og løperen ser mot -z.
 */
(function () {
  "use strict";
  var U = window.Utfor, THREE = window.THREE, clamp = U.clamp, mix = U.mix, smooth = U.smooth;
  function V(x, y, z) { return new THREE.Vector3(x, y, z); }

  // ---------- Avstandsfunksjoner ----------
  function cone(px, py, pz, a, b, ra, rb) { // kapsel med ulik tykkelse i endene
    var bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, ax = px - a.x, ay = py - a.y, az = pz - a.z;
    var t = clamp((ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz), 0, 1);
    return Math.hypot(ax - bx * t, ay - by * t, az - bz * t) - mix(ra, rb, t);
  }
  function ball(px, py, pz, x, y, z, rx, ry, rz) {
    var qx = (px - x) / rx, qy = (py - y) / ry, qz = (pz - z) / rz, l = Math.hypot(qx, qy, qz);
    return (l - 1) * Math.min(rx, ry, rz);
  }
  function box(px, py, pz, x, y, z, hx, hy, hz, r) {
    var qx = Math.abs(px - x) - hx + r, qy = Math.abs(py - y) - hy + r, qz = Math.abs(pz - z) - hz + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  }
  function join(a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }

  // Overflaten der f = 0, som trekantnett (surface nets)
  function sculpt(f, lo, hi, step) {
    var nx = Math.ceil((hi[0] - lo[0]) / step) + 1, ny = Math.ceil((hi[1] - lo[1]) / step) + 1, nz = Math.ceil((hi[2] - lo[2]) / step) + 1;
    var g = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], i, j, k, e;
    function I(a, b, c) { return a + nx * (b + ny * c); }
    for (k = 0; k < nz; k++) for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) g[I(i, j, k)] = f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
    var C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
    var E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (k = 0; k < nz - 1; k++) for (j = 0; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
      var v = C.map(function (c) { return g[I(i + c[0], j + c[1], k + c[2])]; }), n = 0, x = 0, y = 0, z = 0;
      for (e = 0; e < 12; e++) {
        var a = E[e][0], b = E[e][1];
        if ((v[a] < 0) === (v[b] < 0)) continue;
        var t = v[a] / (v[a] - v[b]);
        x += mix(C[a][0], C[b][0], t); y += mix(C[a][1], C[b][1], t); z += mix(C[a][2], C[b][2], t);
        n++;
      }
      if (!n) continue;
      id[I(i, j, k)] = pos.length / 3;
      pos.push(lo[0] + (i + x / n) * step, lo[1] + (j + y / n) * step, lo[2] + (k + z / n) * step);
    }
    function face(a, b, c, d, flip) { if (flip) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); }
    for (k = 1; k < nz - 1; k++) for (j = 1; j < ny - 1; j++) for (i = 1; i < nx - 1; i++) {
      var s = g[I(i, j, k)] < 0;
      if (s !== g[I(i + 1, j, k)] < 0) face(id[I(i, j - 1, k - 1)], id[I(i, j, k - 1)], id[I(i, j, k)], id[I(i, j - 1, k)], s);
      if (s !== g[I(i, j + 1, k)] < 0) face(id[I(i - 1, j, k - 1)], id[I(i - 1, j, k)], id[I(i, j, k)], id[I(i, j, k - 1)], s);
      if (s !== g[I(i, j, k + 1)] < 0) face(id[I(i - 1, j - 1, k)], id[I(i, j - 1, k)], id[I(i, j, k)], id[I(i - 1, j, k)], s);
    }
    var geo = new THREE.BufferGeometry(), nor = new Float32Array(pos.length), h = step * 0.6;
    for (i = 0; i < pos.length; i += 3) {
      var X = pos[i], Y = pos[i + 1], Z = pos[i + 2];
      var gx = f(X + h, Y, Z) - f(X - h, Y, Z), gy = f(X, Y + h, Z) - f(X, Y - h, Z), gz = f(X, Y, Z + h) - f(X, Y, Z - h), l = Math.hypot(gx, gy, gz) || 1;
      nor[i] = gx / l; nor[i + 1] = gy / l; nor[i + 2] = gz / l;
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setIndex(idx);
    return geo;
  }

  // ---------- Kroppen i hvilestilling ----------
  var R = {
    hip: V(0, 0.95, 0), waist: V(0, 1.13, 0.005), neck: V(0, 1.47, 0.02), head: V(0, 1.62, -0.01),
    hipJ: V(0.095, 0.93, 0), knee: V(0.12, 0.52, -0.02), ankle: V(0.13, 0.1, 0.02),
    sho: V(0.185, 1.4, 0.015), elb: V(0.385, 1.18, 0.02), wri: V(0.575, 0.99, 0.0),
  };
  var LEN = {
    thigh: R.hipJ.distanceTo(R.knee), shin: R.knee.distanceTo(R.ankle), upper: R.sho.distanceTo(R.elb), fore: R.elb.distanceTo(R.wri),
    low: R.hip.distanceTo(R.waist), high: R.waist.distanceTo(R.neck),
  };
  function body(px, y, z) {
    var x = Math.abs(px), d;
    // Overkropp
    d = ball(x, y, z, 0, 1.27, 0.005, 0.178, 0.235, 0.125);
    d = join(d, ball(x, y, z, 0.075, 1.36, 0.045, 0.115, 0.13, 0.085), 0.06);  // skulderblad
    d = join(d, ball(x, y, z, 0.07, 1.33, -0.07, 0.1, 0.09, 0.06), 0.05);     // bryst
    d = join(d, ball(x, y, z, 0, 1.08, 0.0, 0.14, 0.14, 0.1), 0.09);          // midje
    d = join(d, ball(x, y, z, 0, 0.95, 0.005, 0.165, 0.12, 0.115), 0.08);     // hofte
    d = join(d, ball(x, y, z, 0.075, 0.91, 0.065, 0.092, 0.1, 0.085), 0.05);  // sete
    d = join(d, cone(x, y, z, V(0, 1.42, 0.02), V(0, 1.56, 0.0), 0.075, 0.058), 0.07);
    d = join(d, cone(x, y, z, V(0.04, 1.45, 0.02), V(0.17, 1.415, 0.015), 0.062, 0.062), 0.05);
    // Beina
    var leg = cone(x, y, z, R.hipJ, V(0.118, 0.56, -0.015), 0.098, 0.061);
    leg = join(leg, ball(x, y, z, 0.108, 0.74, -0.035, 0.074, 0.17, 0.07), 0.05); // framside lår
    leg = join(leg, ball(x, y, z, R.knee.x, R.knee.y, R.knee.z - 0.012, 0.055, 0.062, 0.058), 0.04);
    leg = join(leg, cone(x, y, z, R.knee, R.ankle, 0.055, 0.042), 0.03);
    leg = join(leg, ball(x, y, z, 0.125, 0.39, 0.03, 0.05, 0.12, 0.052), 0.05);  // legg
    d = join(d, leg, 0.045);
    // Armene
    var arm = cone(x, y, z, R.sho, R.elb, 0.057, 0.042);
    arm = join(arm, ball(x, y, z, 0.2, 1.395, 0.012, 0.068, 0.066, 0.066), 0.04);
    arm = join(arm, cone(x, y, z, R.elb, R.wri, 0.044, 0.03), 0.02);
    return join(d, arm, 0.04);
  }

  // Bein i skjelettet: hvilestart, hvileslutt og retning som viser "fram"
  var BONES = [
    ["pelvis", R.hip, R.waist, 0.14], ["chest", R.waist, R.neck, 0.15],
    ["thighL", R.hipJ, R.knee, 0.08, -1], ["thighR", R.hipJ, R.knee, 0.08, 1], ["shinL", R.knee, R.ankle, 0.05, -1], ["shinR", R.knee, R.ankle, 0.05, 1],
    ["upperL", R.sho, R.elb, 0.05, -1], ["upperR", R.sho, R.elb, 0.05, 1], ["foreL", R.elb, R.wri, 0.04, -1], ["foreR", R.elb, R.wri, 0.04, 1],
  ].map(function (b) {
    var a = b[1].clone(), c = b[2].clone();
    if (b[4]) { a.x *= b[4]; c.x *= b[4]; }
    return { name: b[0], a: a, b: c, r: b[3], side: b[4] || 0 };
  });

  function basis(m, a, b, front) { // y langs beinet, z bakover
    var y = V(0, 0, 0).subVectors(b, a).normalize(), z = front.clone().negate();
    z.addScaledVector(y, -z.dot(y)).normalize();
    var x = V(0, 0, 0).crossVectors(y, z);
    return m.makeBasis(x, y, z).setPosition(a);
  }

  window.Utfor.lagLoper = function (mats) {
    var root = new THREE.Group(), lean = new THREE.Group();
    root.add(lean);
    function mesh(geo, mat, parent) {
      var m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      (parent || lean).add(m);
      return m;
    }
    // Kropp med skjelett
    var geo = sculpt(body, [-0.68, 0.02, -0.2], [0.68, 1.64, 0.22], 0.0165), p = geo.attributes.position, n = p.count;
    var si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), i, j;
    for (i = 0; i < n; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = BONES.map(function (b, bi) {
        if (b.side && b.side * x < -0.03) return [0, bi];
        var d = Math.max(0.004, cone(x, y, z, b.a, b.b, b.r * 0.6, b.r * 0.6));
        return [Math.pow(1 / d, 4.2), bi];
      }).sort(function (a, b) { return b[0] - a[0]; }), sum = w[0][0] + w[1][0] + w[2][0] + w[3][0];
      for (j = 0; j < 4; j++) { si[i * 4 + j] = w[j][1]; sw[i * 4 + j] = w[j][0] / sum; }
    }
    geo.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
    geo.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    var FRONT = V(0, 0, -1), bones = BONES.map(function (b) {
      var o = new THREE.Bone();
      b.bone = o;
      b.rest = basis(new THREE.Matrix4(), b.a, b.b, FRONT);
      o.matrixAutoUpdate = false;
      o.matrix.copy(b.rest);
      lean.add(o);
      return o;
    });
    var skin = new THREE.SkinnedMesh(geo, mats.suit);
    skin.castShadow = skin.receiveShadow = true;
    skin.frustumCulled = false;
    lean.add(skin);
    skin.bind(new THREE.Skeleton(bones, BONES.map(function (b) { return b.rest.clone().invert(); })), new THREE.Matrix4());
    var byName = {};
    BONES.forEach(function (b) { byName[b.name] = b; });

    // Hjelm med briller, sentrert i hodet
    var head = new THREE.Group();
    head.matrixAutoUpdate = false;
    lean.add(head);
    mesh(sculpt(function (x, y, z) {
      var d = ball(x, y, z, 0, 0.02, 0.012, 0.126, 0.137, 0.152);
      d = join(d, ball(Math.abs(x), y, z, 0.075, -0.075, 0.0, 0.05, 0.08, 0.075), 0.04); // øreklaff
      return Math.max(d, -box(x, y, z, 0, -0.085, -0.15, 0.082, 0.115, 0.1, 0.04));
    }, [-0.17, -0.2, -0.2], [0.17, 0.2, 0.2], 0.0125), mats.helmet, head);
    mesh(new THREE.SphereGeometry(0.094, 16, 12).scale(0.9, 1.15, 1).translate(0, -0.05, -0.03), mats.skin, head);
    mesh(new THREE.SphereGeometry(0.1, 24, 14, 0, Math.PI * 2, 1.1, 0.95).scale(0.98, 0.95, 0.72).translate(0, -0.005, -0.078), mats.lens, head);
    // Brillestropp rundt hjelmen
    mesh(new THREE.TorusGeometry(0.139, 0.0085, 6, 40).scale(1, 1, 2.6).rotateX(Math.PI / 2).scale(0.925, 1, 1.1).translate(0, 0.02, 0.012), mats.strap, head);
    mesh(new THREE.BoxGeometry(0.036, 0.034, 0.014).translate(0, 0.02, 0.168), mats.dark, head);

    // Støvler, bindinger og ski
    var shaft = sculpt(function (x, y, z) { // skaftet, origo i ankelen, y langs leggen
      var d = cone(x, y, z, V(0, -0.02, 0.0), V(0, 0.25, 0.006), 0.062, 0.071);
      d = Math.max(d, y - 0.235);
      d = Math.max(d, -cone(x, y, z, V(0, 0.15, 0), V(0, 0.4, 0.0), 0.054, 0.056));
      return Math.min(join(d, box(x, y, z, 0, 0.09, 0.066, 0.02, 0.1, 0.014, 0.01), 0.02), box(x, y, z, 0, 0.19, -0.002, 0.078, 0.014, 0.076, 0.012));
    }, [-0.11, -0.12, -0.12], [0.11, 0.28, 0.12], 0.011);
    var shell = sculpt(function (x, y, z) { // skallet, origo i ankelen
      var d = cone(x, y, z, V(0, -0.045, 0.045), V(0, -0.055, -0.13), 0.056, 0.05);
      d = join(d, cone(x, y, z, V(0, -0.02, 0.01), V(0, 0.03, 0.0), 0.062, 0.064), 0.05);
      d = Math.max(d, -(y + 0.086));
      return Math.min(d, box(x, y, z, 0, -0.092, -0.035, 0.034, 0.014, 0.16, 0.008));
    }, [-0.1, -0.13, -0.24], [0.1, 0.12, 0.15], 0.011);
    var skiGeo = new THREE.BoxGeometry(1, 0.016, 2.14, 4, 1, 40);
    (function () {
      var q = skiGeo.attributes.position;
      for (var i = 0; i < q.count; i++) {
        var z = q.getZ(i) - 0.12, t = clamp((-z - 0.98) / 0.21, 0, 1), k = (z + 1.19) / 2.14;
        var wide = 0.067 + 0.028 * Math.pow(Math.abs(k * 2 - 1), 1.7) * (k < 0.5 ? 1.1 : 0.85);
        q.setXYZ(i, q.getX(i) * wide * (t > 0.35 ? Math.sqrt(Math.max(0.08, 1 - Math.pow((t - 0.35) / 0.65, 2))) : 1), q.getY(i) * (1 - t * 0.5) + t * t * 0.09 + 0.012, z);
      }
      skiGeo.computeVertexNormals();
    })();
    var feet = [-1, 1].map(function (sd) {
      var f = new THREE.Group();
      lean.add(f);
      mesh(skiGeo, mats.ski, f);
      mesh(new THREE.BoxGeometry(0.066, 0.022, 0.52).translate(0, 0.03, -0.02), mats.dark, f);
      mesh(new THREE.BoxGeometry(0.056, 0.05, 0.1).translate(0, 0.062, -0.235), mats.bind, f);
      mesh(new THREE.BoxGeometry(0.06, 0.06, 0.12).translate(0, 0.066, 0.185), mats.bind, f);
      mesh(shell, mats.boot, f).position.set(0, 0.155, 0.02);
      for (var k = 0; k < 2; k++) mesh(new THREE.BoxGeometry(0.016, 0.02, 0.06).translate(sd * 0.062, 0.12 + k * 0.045, -0.06 + k * 0.03), mats.strap, f);
      var s = mesh(shaft, mats.boot, lean);
      s.matrixAutoUpdate = false;
      f.shaft = s;
      f.sd = sd;
      return f;
    });

    // Hansker og bøyde utforstaver
    var glove = sculpt(function (x, y, z) {
      var d = ball(x, y, z, 0, 0.045, 0, 0.044, 0.058, 0.05);
      d = join(d, cone(x, y, z, V(0, -0.03, 0), V(0, 0.01, 0), 0.041, 0.035), 0.02);
      return join(d, cone(x, y, z, V(0.0, 0.03, -0.035), V(0, 0.075, -0.045), 0.019, 0.016), 0.015);
    }, [-0.08, -0.1, -0.09], [0.08, 0.13, 0.09], 0.0105);
    var bend = new THREE.CatmullRomCurve3([V(0, 0.05, -0.06), V(0, 0, 0.05), V(0.0, -0.07, 0.24), V(0, -0.075, 0.5), V(0, 0.03, 0.8), V(0, 0.075, 1.1)]);
    var hands = [-1, 1].map(function (sd) {
      var h = new THREE.Group(), pole = new THREE.Group();
      h.matrixAutoUpdate = false;
      lean.add(h);
      lean.add(pole);
      mesh(glove, mats.glove, h);
      mesh(new THREE.TubeGeometry(bend, 24, 0.0085, 6), mats.pole, pole);
      mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.13, 8).rotateX(Math.PI / 2 - 0.35).translate(0, 0.02, 0), mats.dark, pole);
      mesh(new THREE.CylinderGeometry(0.012, 0.034, 0.035, 10).rotateX(-Math.PI / 2).translate(0, 0.072, 1.05), mats.strap, pole);
      h.pole = pole;
      h.sd = sd;
      return h;
    });

    // ---------- Positur ----------
    var tmp = new THREE.Matrix4(), a = V(0, 0, 0), dir = V(0, 0, 0), kneeP = V(0, 0, 0);
    function reach(p, q, l1, l2, pole, out) { // ledd mellom to bein; q flyttes hvis den er for langt unna
      dir.subVectors(q, p);
      var L = clamp(dir.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998);
      dir.normalize();
      q.copy(p).addScaledVector(dir, L);
      var k = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
      a.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
      return out.copy(p).addScaledVector(dir, k).addScaledVector(a, h);
    }
    function setBone(name, p, q, front) {
      var b = byName[name];
      basis(b.bone.matrix, p, q, front);
      b.bone.matrixWorldNeedsUpdate = true;
    }
    var UPV = V(0, 1, 0), S = {};
    var P0 = { hipY: 0.9, hipZ: 0.05, pitch: 0.2, curl: 0.2, hx: 0.3, hy: 1.0, hz: -0.35, wide: 0.17, elbow: 0.6, look: 0, roll: 0, twist: 0, split: 0, side: 0, armL: 0, armR: 0, lift: 0, flail: 0, poleUp: 0 };
    for (var key in P0) S[key] = P0[key];

    // p: ønsket positur, rate: hvor fort den nås
    function pose(p, t, dt, rate) {
      for (var k in P0) S[k] += ((p[k] === undefined ? P0[k] : p[k]) - S[k]) * (1 - Math.exp(-(rate || 9) * dt));
      var fl = S.flail;
      // Føtter: skiene kantes med svingen, innerskia ligger litt foran
      feet.forEach(function (f, i) {
        var sd = f.sd, inner = clamp(sd * S.roll * 2.2, -1, 1);
        f.position.set(sd * S.wide, Math.max(0, inner) * 0.02 + S.lift * (0.03 + 0.03 * i), -inner * S.split);
        f.rotation.set(-S.lift * 0.08 + Math.sin(t * 9 + i) * 0.4 * fl, sd * -0.012 + Math.sin(t * 7 + i * 3) * 0.5 * fl, -S.roll * 0.92);
        f.updateMatrix();
        f.ank = V(0, 0.155, 0.02).applyMatrix4(f.matrix);
      });
      // Hofta legges inn i svingen, overkroppen rettes delvis opp igjen
      var sr = Math.sin(S.roll), cr = Math.cos(S.roll);
      var hip = V(sr * S.hipY * 0.92 + S.side, S.hipY * mix(1, cr, 0.85), S.hipZ);
      var tr = S.roll * 0.42, pe = S.pitch - S.curl * 0.5, pc = S.pitch + S.curl * 0.5;
      function along(pitch, roll, len) { return V(Math.sin(roll) * Math.cos(pitch), Math.cos(pitch) * Math.cos(roll), -Math.sin(pitch)).multiplyScalar(len); }
      function front(pitch, yaw) { return V(-Math.sin(yaw), -Math.sin(pitch) * 0.999, -Math.cos(pitch) * Math.cos(yaw)).normalize(); }
      var waist = hip.clone().add(along(pe, tr * 1.2, LEN.low)), neck = waist.clone().add(along(pc, tr * 0.8, LEN.high));
      setBone("pelvis", hip, waist, front(pe, S.twist * 0.4));
      setBone("chest", waist, neck, front(pc, S.twist));
      var pm = byName.pelvis.bone.matrix, cm = byName.chest.bone.matrix, cRest = tmp.copy(byName.chest.rest).invert().clone(), pRest = tmp.copy(byName.pelvis.rest).invert().clone();
      feet.forEach(function (f) {
        var h = V(f.sd * R.hipJ.x, R.hipJ.y, R.hipJ.z).applyMatrix4(pRest).applyMatrix4(pm), q = f.ank.clone();
        var kf = V(f.sd * 0.1 + sr * 0.75, 0.25, -1);
        reach(h, q, LEN.thigh, LEN.shin, kf, kneeP);
        // Beinet strekkes ikke lenger enn det er, så ankelen holdes på plass og kneet følger etter
        var side = f.sd < 0 ? "L" : "R", knee = kneeP.clone();
        setBone("thigh" + side, h, knee, kf);
        setBone("shin" + side, knee, f.ank, kf);
        basis(f.shaft.matrix, f.ank, knee, FRONT);
        f.shaft.matrixWorldNeedsUpdate = true;
      });
      // Hode: blikket holdes framover og nesten i vater
      var hd = R.head.clone().applyMatrix4(cRest).applyMatrix4(cm), lk = V(-Math.sin(S.look), -0.16 - S.pitch * 0.05, -1).normalize();
      basis(head.matrix, hd, hd.clone().add(V(Math.sin(tr * 0.45), 1, -0.12 - S.pitch * 0.12)), lk);
      head.matrixWorldNeedsUpdate = true;
      hands.forEach(function (h, i) {
        var sd = h.sd, sh = V(sd * R.sho.x, R.sho.y, R.sho.z).applyMatrix4(cRest).applyMatrix4(cm), up = sd < 0 ? S.armL : S.armR;
        var w = V(sd * (S.hx + up * 0.3) + hip.x * 0.55 + (neck.x - hip.x) * 0.9, S.hy + up * 0.28, S.hz + up * 0.22);
        if (fl > 0.01) w.add(V(Math.sin(t * 8 + i * 2) * 0.3, Math.sin(t * 11 + i) * 0.35 + 0.2, Math.cos(t * 9 + i) * 0.3).multiplyScalar(fl));
        var ef = V(sd * S.elbow, -1 + S.elbow * 0.5, 0.35), side = sd < 0 ? "L" : "R";
        reach(sh, w, LEN.upper, LEN.fore, ef, kneeP);
        setBone("upper" + side, sh, kneeP, FRONT);
        setBone("fore" + side, kneeP, w, FRONT);
        var fd = V(0, 0, 0).subVectors(w, kneeP).normalize();
        basis(h.matrix, w, w.clone().add(fd), UPV);
        h.matrixWorldNeedsUpdate = true;
        h.pole.position.copy(w).addScaledVector(fd, 0.05);
        h.pole.rotation.set(-0.14 + S.pitch * 0.06 + up * 0.35 + S.poleUp * -1.2 + Math.sin(t * 13 + i) * 0.02 + fl * Math.sin(t * 10 + i) * 0.8, sd * (0.13 + S.hx * 0.42 + up * 0.35), 0);
      });
    }
    pose({}, 0, 1, 99);
    return { root: root, lean: lean, pose: pose, state: S, feet: feet, triangles: geo.index.count / 3 };
  };
})();
