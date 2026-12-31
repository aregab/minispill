/*
 * Utforløypa. Lengde, fall og rekkefølgen på partiene følger Stelvio i Bormio (3442 m lang, 1023 m fall),
 * mens svinger og sideterreng er laget for spillet.
 * d er meter rett nedover fjellet (verdens -z), x er sideveis og y er høyde (0 ved start).
 */
(function () {
  "use strict";
  var LENGTH = 3442, DROP = 1023;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mix(a, b, k) { return a + (b - a) * k; }
  function smooth(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function rng(seed) {
    var a = seed | 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(x, y) {
    var h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + 1741;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(x, y) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    return mix(mix(hash(ix, iy), hash(ix + 1, iy), fx), mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx), fy);
  }

  // [d, fall (høyde per meter), retning (sideveis per meter), helling på tvers, halv bredde]
  var KEYS = [
    [-60, 0.0, 0, 0, 14], [0, 0.04, 0, 0, 12], [8, 0.1, 0, 0, 12], [24, 0.6, 0, 0, 13], [120, 0.6, 0.05, 0, 17], [172, 0.36, 0.08, 0, 19],
    [206, 0.27, 0.05, 0, 20], [214, 0.47, 0.03, 0, 20], [290, 0.46, 0, 0, 20], // La Rocca
    [350, 0.3, 0.3, 0.05, 15], [450, 0.3, -0.18, -0.05, 14], [560, 0.31, 0.25, 0.04, 15], // Canalino Sertorelli
    [640, 0.37, 0.4, 0.06, 19], [800, 0.38, -0.5, -0.08, 20], [950, 0.33, 0.42, 0.06, 20], // Fontana Lunga
    [1060, 0.17, 0.05, 0, 21], [1220, 0.17, -0.12, 0, 21], // Pian dell'Orso
    [1330, 0.37, 0.45, -0.12, 18], [1470, 0.37, 0.62, -0.17, 18], [1580, 0.33, 0.3, -0.06, 18], // Carcentina
    [1710, 0.26, -0.45, -0.06, 20], [1830, 0.3, -0.12, 0, 20], // Ciuk
    [1905, 0.3, 0, 0, 20], [1935, 0.27, 0, 0, 20], [1943, 0.52, 0, 0, 20], [2045, 0.53, 0.02, 0, 21], // San Pietro
    [2130, 0.25, 0.3, 0.04, 19], [2230, 0.2, 0.28, 0, 18], [2310, 0.26, -0.1, 0, 18], // Sali dell'Ermellino
    [2390, 0.5, -0.5, -0.07, 20], [2480, 0.48, -0.42, -0.07, 20], // La Konta
    [2600, 0.31, 0.38, 0.06, 17], [2740, 0.3, -0.25, -0.03, 17], // Bosco Basso
    [2860, 0.36, 0.12, 0, 19], [2940, 0.33, 0, 0, 20], [2972, 0.26, 0, 0, 21], [2980, 0.43, 0, 0, 22], [3050, 0.4, 0, 0, 23], // Feleit
    [3110, 0.12, 0, 0, 25], [3150, 0.03, 0, 0, 32], [3220, -0.05, 0, 0, 38], [3300, -0.2, 0, 0, 38], [3600, -0.02, 0, 0, 38],
  ];
  var FINISH = 3118;
  var SECTIONS = [
    [30, "Startbakken"], [185, "La Rocca"], [320, "Canalino Sertorelli"], [610, "Fontana Lunga"], [1010, "Pian dell'Orso"], [1290, "Carcentina"],
    [1640, "Ciuk"], [1890, "San Pietro"], [2100, "Sali dell'Ermellino"], [2350, "La Konta"], [2540, "Bosco Basso"], [2830, "Feleit"],
  ];
  var LIPS = [206, 1935, 2972];

  function key(col, d) {
    var i = 1;
    while (i < KEYS.length - 1 && KEYS[i][0] < d) i++;
    var a = KEYS[i - 1], b = KEYS[i];
    return mix(a[col], b[col], smooth(a[0], b[0], d));
  }

  // Skaler løypa så lengden og fallet stemmer med den ekte
  function measure(kd, kg) {
    var arc = 0, y = 0;
    for (var d = 0; d < FINISH; d++) {
      var g = key(1, d) * kg, h = key(2, d);
      y += g * kd;
      arc += Math.sqrt(1 + g * g + h * h) * kd;
    }
    return { arc: arc, drop: y };
  }
  var KD = 1, KG = 1;
  for (var it = 0; it < 12; it++) {
    var m = measure(KD, KG);
    KD *= LENGTH / m.arc;
    m = measure(KD, KG);
    KG *= DROP / m.drop;
  }

  var D0 = -60, N = Math.ceil(3500 * KD) - D0;
  var Y = new Float64Array(N + 1), X = new Float64Array(N + 1), H = new Float32Array(N + 1), TILT = new Float32Array(N + 1), HALF = new Float32Array(N + 1), ARC = new Float64Array(N + 1);
  (function () {
    var i, zero = -D0;
    for (i = 0; i <= N; i++) {
      var d = (i + D0) / KD;
      H[i] = key(2, d);
      TILT[i] = key(3, d);
      HALF[i] = key(4, d);
    }
    for (i = zero; i < N; i++) {
      var g = key(1, (i + 0.5 + D0) / KD) * KG, h = (H[i] + H[i + 1]) / 2;
      Y[i + 1] = Y[i] - g;
      X[i + 1] = X[i] + h;
      ARC[i + 1] = ARC[i] + Math.sqrt(1 + g * g + h * h);
    }
    for (i = zero; i > 0; i--) { Y[i - 1] = Y[i]; X[i - 1] = X[i]; ARC[i - 1] = ARC[i] - 1; }
  })();
  function at(a, d) {
    var f = clamp(d - D0, 0, N - 0.001), i = Math.floor(f);
    return a[i] + (a[i + 1] - a[i]) * (f - i);
  }
  function center(d) { return at(X, d); }
  function lateral(d) { return at(H, d); }           // sideveis per meter
  function half(d) { return at(HALF, d); }
  function across(x, d) { var h = at(H, d); return (x - at(X, d)) / Math.sqrt(1 + h * h); } // meter fra midten, på tvers av løypa
  function toX(u, d) { var h = at(H, d); return at(X, d) + u * Math.sqrt(1 + h * h); }

  var finish = FINISH * KD, end = 3225 * KD;

  function height(x, d) {
    var u = across(x, d), a = Math.abs(u), w = at(HALF, d), out = Math.max(0, a - w - 3);
    var y = at(Y, d) + at(TILT, d) * clamp(u, -w - 8, w + 8);
    y += (noise(x / 62, d / 62) - 0.5) * 0.5 * smooth(20, 60, d);
    if (out > 0) {
      var f = smooth(0, 26, out), sd = u < 0 ? 7 : 31;
      // Skråninger som veksler mellom å stige og falle langs løypa
      var lean = (noise(d / 260 + sd, sd) - 0.36) * 0.75 * (1 - 0.75 * smooth(finish - 200, finish - 60, d));
      var far = 170 * (1 - Math.exp(-out / 170));
      y += lean * far * f + (noise(x / 38 + sd, d / 38) - 0.5) * 9 * f + (noise(x / 13, d / 13) - 0.5) * 1.8 * f;
      y += (noise(x / 170, d / 170 + 9) - 0.5) * 46 * smooth(20, 190, out) * (1 - 0.7 * smooth(finish - 200, finish, d));
    }
    return y;
  }

  // Porter: to flagg med åpning på omtrent ti meter
  var gates = [], line = new Float32Array(N + 1);
  (function () {
    var r = rng(12), d = 92, side = 1, i, lips = LIPS.map(function (l) { return l * KD; });
    while (d < finish - 45) {
      var nearLip = lips.some(function (l) { return d > l - 45 && d < l + 85; }), gd = d;
      if (!nearLip || lips.some(function (l) { return Math.abs(d - l + 22) < 24; })) {
        var off = nearLip ? 0 : side * (2.5 + r() * 4.5);
        gates.push({ d: gd, u: off, open: 5.2, color: gates.length % 2 });
        side = -side;
      }
      d += 74 + r() * 18;
    }
    var pts = [{ d: 0, u: 0 }].concat(gates, [{ d: finish, u: 0 }, { d: N, u: 0 }]), j = 0;
    for (i = 0; i <= N; i++) {
      var dd = i + D0;
      while (j < pts.length - 2 && pts[j + 1].d < dd) j++;
      line[i] = mix(pts[j].u, pts[j + 1].u, smooth(pts[j].d, pts[j + 1].d, dd));
    }
  })();

  window.Utfor = {
    clamp: clamp, mix: mix, smooth: smooth, rng: rng, noise: noise,
    bane: {
      LENGTH: LENGTH, DROP: DROP, finish: finish, end: end,
      center: center, lateral: lateral, half: half, across: across, toX: toX, height: height,
      mid: function (d) { return at(Y, d); }, arc: function (d) { return at(ARC, d); },
      line: function (d) { return at(line, d); }, // ideallinja, meter fra midten
      gates: gates,
      lips: LIPS.map(function (l) { return l * KD; }),
      sections: SECTIONS.map(function (s) { return { d: s[0] * KD, name: s[1] }; }),
      splits: [0.22, 0.47, 0.72].map(function (k) { return finish * k; }),
    },
  };
})();
