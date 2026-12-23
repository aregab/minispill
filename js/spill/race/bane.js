/*
 * Pepperkakerace: selve banen. Alt på banen måles i to tall:
 *   s = hvor langt langs banen (meter fra målstreken), d = hvor langt til høyre for midten.
 */
(function () {
  "use strict";
  const T3 = window.THREE;
  const Race = (window.PepperkakeRace = window.PepperkakeRace || {});

  // Punktene banen går gjennom: x, høyde, z. Flytt på dem for å endre banen.
  const POINTS = [
    [0, 4, -60], [0, 4, 40], [8, 7, 125], [65, 12, 188], [145, 16, 180], [192, 12, 115], [160, 7, 45],
    [178, 6, -25], [242, 10, -70], [250, 17, -150], [175, 20, -200], [100, 15, -168], [35, 9, -205],
    [-50, 6, -232], [-125, 8, -180], [-155, 13, -85], [-118, 16, 0], [-142, 13, 80], [-108, 10, 145],
    [-58, 8, 110], [-58, 6, 20], [-68, 3, -60], [-56, 3, -122], [-20, 3, -128],
  ];
  const HALF = 7; // halve veibredden
  const LIMIT = 9.6; // så langt ut kommer bilen før den treffer gjerdet
  const RAMPS = [0.235, 0.6, 0.86]; // hopp, som andel av runden
  const RAMP_LENGTH = 13;
  const RAMP_HEIGHT = 1.9;

  const curve = new T3.CatmullRomCurve3(POINTS.map((p) => new T3.Vector3(p[0], p[1], p[2])), true, "centripetal");
  curve.arcLengthDivisions = 3000;
  const length = curve.getLength();
  const N = Math.round(length);
  const pts = curve.getSpacedPoints(N).slice(0, N);
  const wrap = (i) => ((i % N) + N) % N;

  // Retning, kurve (positiv = høyresving) og helning for hver meter.
  const tan = pts.map((p, i) => pts[wrap(i + 1)].clone().sub(pts[wrap(i - 1)]).normalize());
  const rawCurve = tan.map((t, i) => {
    const a = tan[wrap(i - 2)];
    const b = tan[wrap(i + 2)];
    return Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z) / ((4 * length) / N);
  });
  function smooth(arr, r) {
    return arr.map((v, i) => {
      let sum = 0;
      for (let j = -r; j <= r; j++) sum += arr[wrap(i + j)];
      return sum / (2 * r + 1);
    });
  }
  const curv = smooth(rawCurve, 5);
  const bank = smooth(curv, 14).map((k) => Math.max(-0.2, Math.min(0.2, k * 7)));
  const right = tan.map((t, i) => {
    const flat = new T3.Vector3(-t.z, 0, t.x).normalize();
    const c = Math.cos(bank[i]);
    return new T3.Vector3(flat.x * c, -Math.sin(bank[i]), flat.z * c);
  });
  const up = right.map((r, i) => r.clone().cross(tan[i]).normalize());

  const mod = (s) => ((s % length) + length) % length;

  function sample(s, out) {
    const f = (mod(s) / length) * N;
    const i = Math.floor(f) % N;
    const j = (i + 1) % N;
    const t = f - Math.floor(f);
    out.pos.lerpVectors(pts[i], pts[j], t);
    out.tan.lerpVectors(tan[i], tan[j], t).normalize();
    out.right.lerpVectors(right[i], right[j], t).normalize();
    out.up.lerpVectors(up[i], up[j], t).normalize();
    out.k = curv[i] + (curv[j] - curv[i]) * t;
    return out;
  }
  const makeSample = () => ({
    pos: new T3.Vector3(), tan: new T3.Vector3(), right: new T3.Vector3(), up: new T3.Vector3(), k: 0,
  });

  const rampStarts = RAMPS.map((r) => r * length);
  function rampHeight(s) {
    const m = mod(s);
    for (const r of rampStarts) {
      const x = (m - r) / RAMP_LENGTH;
      if (x >= 0 && x <= 1) return RAMP_HEIGHT * x * x * (1.6 - 0.6 * x);
    }
    return 0;
  }

  const tmp = makeSample();
  function point(s, d, h, out) {
    sample(s, tmp);
    return out.copy(tmp.pos).addScaledVector(tmp.right, d).addScaledVector(tmp.up, h || 0);
  }

  // Nærmeste punkt på banen fra et sted i terrenget.
  function nearest(x, z) {
    let best = 1e12;
    let bi = 0;
    const test = (i) => {
      const dx = pts[i].x - x;
      const dz = pts[i].z - z;
      const q = dx * dx + dz * dz;
      if (q < best) { best = q; bi = i; }
    };
    for (let i = 0; i < N; i += 6) test(i);
    const mid = bi;
    for (let j = -5; j <= 5; j++) test(wrap(mid + j));
    const r = right[bi];
    const side = (x - pts[bi].x) * r.x + (z - pts[bi].z) * r.z;
    return { i: bi, dist: Math.sqrt(best), y: pts[bi].y + r.y * Math.max(-16, Math.min(16, side)) };
  }

  Race.track = {
    length, N, HALF, LIMIT, pts, right, up, curv, mod, sample, makeSample, point, nearest,
    rampStarts, rampHeight, RAMP_LENGTH, RAMP_HEIGHT,
  };

  // Ting på veien. s er andel av runden, d er meter til høyre for midten.
  const at = (list) => list.map(([f, d]) => ({ s: f * length, d }));
  const pads = at([[0.06, 0], [0.2, 0], [0.345, 3.4], [0.5, -3.4], [0.575, 0], [0.745, 3.4], [0.835, 0]]);
  pads.forEach((p) => { p.half = 2; });
  const sweets = [];
  // Hver rekke: start, antall, sidelengs start og slutt. Rekkene viser vei gjennom svingene.
  [
    [0.03, 5, 0, 0], [0.095, 5, 3.5, -3.5], [0.15, 5, -4, -4], [0.262, 5, 0, 0], [0.31, 5, -3, 3.4], [0.385, 5, -4, 2],
    [0.43, 6, 3, -3], [0.53, 5, 0, 4], [0.628, 5, 0, 0], [0.68, 5, -4, 4], [0.775, 5, 3, -3], [0.89, 5, 0, 0], [0.945, 5, 4, 0],
  ].forEach(([f, n, a, b]) => {
    for (let i = 0; i < n; i++) sweets.push({ s: f * length + i * 5, d: a + ((b - a) * i) / (n - 1), taken: -1 });
  });
  const coal = at([
    [0.12, 3.5], [0.128, -2.5], [0.175, 1], [0.29, 3], [0.297, -4], [0.365, -2], [0.415, 4.5], [0.46, 0], [0.545, -4],
    [0.555, 3], [0.65, 2], [0.658, -4.5], [0.715, 0], [0.79, -4], [0.8, 3.5], [0.925, -3], [0.932, 3.5],
  ]);
  Race.items = { pads, sweets, coal };
})();
