/* Nissens sledetur: hjelpere for former, teksturer og materialer. */
(function () {
  "use strict";
  const T3 = window.THREE;
  const S = (window.Sledetur = {});

  // Tilfeldige tall fra et frø
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Gir en form én farge og plassering, klar til å slås sammen med andre.
  function part(geo, color, p, r, s) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const c = new T3.Color(color);
    const arr = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < arr.length; i += 3) c.toArray(arr, i);
    g.setAttribute("color", new T3.BufferAttribute(arr, 3));
    const o = new T3.Object3D();
    if (p) o.position.set(...p);
    if (r) o.rotation.set(...r);
    if (s) typeof s === "number" ? o.scale.setScalar(s) : o.scale.set(...s);
    o.updateMatrix();
    return g.applyMatrix4(o.matrix);
  }
  const merge = (list) => T3.mergeGeometries(list, false);
  const curve = (pts, closed) => new T3.CatmullRomCurve3(pts.map((a) => new T3.Vector3(...a)), !!closed);
  const tube = (pts, r, seg, sides) => new T3.TubeGeometry(curve(pts), seg || 20, r, sides || 7);

  // Et lag av en gran: kjegle med ujevn, taggete kant, og snø som ligger i flekker
  function branches(r, h, n, seed) {
    const rand = rng(seed);
    const g = new T3.ConeGeometry(r, h, n * 2, 2, true);
    const p = g.attributes.position, row = n * 2 + 1;
    const jag = [];
    for (let i = 0; i < n * 2; i++) jag.push((i % 2 ? 0.74 : 1.04) + rand() * 0.1);
    jag.push(jag[0]);
    for (let i = 0; i < p.count; i++) {
      const y = Math.floor(i / row), k = y === 2 ? jag[i % row] : y === 1 ? (1 + jag[i % row]) / 2 : 1;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) - (y === 2 ? (jag[i % row] - 0.8) * h * 0.35 : 0), p.getZ(i) * k);
    }
    g.computeVertexNormals();
    return g;
  }

  function canvasTexture(w, h, draw, repeat) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new T3.CanvasTexture(c);
    t.colorSpace = T3.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = T3.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }

  // ---------- Buet verden ----------
  // Alt langt fremme bøyes ned og til siden, så det kjennes som å fly over en liten klode.
  const bendUniform = { value: new T3.Vector2(0, 0.0003) };
  const BEND = `
    { float bf = max(-dot(mvPosition.xyz, (viewMatrix * vec4(0., 0., 1., 0.)).xyz) - 24., 0.); bf *= bf;
      mvPosition.xyz += (viewMatrix * vec4(bend.x * bf, -bend.y * bf, 0., 0.)).xyz;
      gl_Position = projectionMatrix * mvPosition; }`;
  function bend(mat, key, patch) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.bend = bendUniform;
      sh.vertexShader = "uniform vec2 bend;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n" + BEND);
      if (patch) patch(sh);
    };
    mat.customProgramCacheKey = () => "slede-" + (key || "");
    return mat;
  }

  Object.assign(S, { rng, part, merge, curve, tube, branches, canvasTexture, bend, BEND, bendUniform });
})();
