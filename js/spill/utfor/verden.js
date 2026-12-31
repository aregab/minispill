/*
 * Fjellet rundt utforløypa: himmel, landskap, skog, snø, sikkerhetsnett, porter, publikum og målområde.
 */
(function () {
  "use strict";
  var U = window.Utfor, B = U.bane, THREE = window.THREE, clamp = U.clamp, mix = U.mix, smooth = U.smooth, noise = U.noise;

  var SUN = new THREE.Vector3(0.86, 0.37, -0.10).normalize();
  var FOG = new THREE.Color(0.40, 0.57, 0.86);
  var D0 = -58, D1 = Math.floor(B.end + 150);

  function canvas(w, h, draw) {
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    return c;
  }
  function texture(c, srgb) {
    var t = new THREE.CanvasTexture(c);
    if (srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  window.Utfor.lagVerden = function (scene, renderer) {
    var r = U.rng(77);
    scene.fog = new THREE.FogExp2(FOG, 0.000135);
    var W = { sun: SUN, uTime: { value: 0 } };

    // ---------- Lys ----------
    scene.add(new THREE.HemisphereLight(0x7fb0ff, 0xa9c2e6, 1.35));
    var sun = new THREE.DirectionalLight(0xffe6c2, 5.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    var sc = sun.shadow.camera;
    sc.left = -44; sc.right = 44; sc.top = 44; sc.bottom = -44; sc.near = 1; sc.far = 330;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    scene.add(sun, sun.target);

    var noiseTex = (function () {
      var n = 256, d = new Uint8Array(n * n * 4), q = U.rng(5);
      for (var i = 0; i < d.length; i++) d[i] = q() * 256;
      var t = new THREE.DataTexture(d, n, n);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = 4;
      t.needsUpdate = true;
      return t;
    })();
    W.noise = noiseTex;

    // ---------- Himmel ----------
    var sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { uSun: { value: SUN }, uFog: { value: FOG }, uNoise: { value: noiseTex }, uTime: W.uTime },
      vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: [
        "varying vec3 vD; uniform vec3 uSun, uFog; uniform sampler2D uNoise; uniform float uTime;",
        "float fb(vec2 p){ return texture2D(uNoise,p).r*0.5+texture2D(uNoise,p*2.1+0.3).r*0.25+texture2D(uNoise,p*4.3).r*0.14+texture2D(uNoise,p*9.1).r*0.11; }",
        "void main(){ vec3 d = normalize(vD); float y = max(d.y,0.0);",
        " vec3 c = mix(uFog*1.12, vec3(0.10,0.27,0.68), pow(smoothstep(0.0,0.62,y),0.62));",
        " float s = max(dot(d,uSun),0.0); c += vec3(1.0,0.86,0.62)*(pow(s,6.0)*0.16+pow(s,60.0)*0.5) + vec3(1.0,0.95,0.85)*smoothstep(0.9994,0.9997,s)*14.0;",
        // Tynne slørskyer
        " vec2 p = d.xz/(y+0.16); float cl = fb(p*vec2(0.006,0.0026)+uTime*0.00002) ; cl = smoothstep(0.56,0.80,cl + 0.10*fb(p*0.03))*smoothstep(0.02,0.22,y);",
        " c = mix(c, vec3(0.93,0.95,1.0)*0.95, cl*0.5); gl_FragColor = vec4(c,1.0); }",
      ].join("\n"),
    }));
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    scene.add(sky);
    W.sky = sky;

    // ---------- Skogen: hvor trærne står ----------
    function forest(x, d, y) { // 0..1, hvor tett skogen er
      var line = smooth(-95, -330, y);
      return line * smooth(0.30, 0.52, noise(x / 95 + 3, d / 95) * 0.65 + noise(x / 31, d / 31 + 7) * 0.35 + line * 0.1);
    }
    var trees = [];
    (function () {
      for (var d = -40; d < D1 + 60; d += 6.2) for (var sd = -1; sd <= 1; sd += 2) {
        for (var o = 7; o < 168; o += 6.2 + o * 0.012) {
          var dd = d + (r() - 0.5) * 6, u = sd * (B.half(dd) + o + (r() - 0.5) * 6), x = B.toX(u, dd), y = B.height(x, dd);
          if (dd > B.finish - 45 && o < 75) continue;
          var f = forest(x, dd, y);
          if (r() > f * (o < 13 ? 0.45 : 0.86) + (y < -60 && o > 12 ? 0.012 : 0)) continue;
          var h = (9 + r() * 13) * mix(0.55, 1, smooth(-120, -420, y));
          trees.push({ x: x, y: y - 0.3, d: dd, h: h, k: Math.floor(r() * 3), rot: r() * 6.28, u: u, tint: r() });
        }
      }
    })();

    // ---------- Skyggekart for hele løypa (lange treskygger langt fram) ----------
    var MW = 4096, MH = 128, MU = 60;
    var maskCanvas = canvas(MW, MH, function (g) {
      g.fillStyle = "#fff";
      g.fillRect(0, 0, MW, MH);
      function px(d) { return ((d - D0) / (D1 - D0)) * MW; }
      function py(u) { return (u / MU * 0.5 + 0.5) * MH; }
      var sx = -SUN.x / SUN.y, sd = SUN.z / SUN.y;
      g.fillStyle = "rgba(0,0,0,.82)";
      trees.forEach(function (t) {
        if (Math.abs(t.u) > 95) return;
        // Skyggen treffer lavere eller høyere terreng, så lengden justeres én gang
        var k = t.h, x1 = t.x + sx * k, d1 = t.d + sd * k, y1 = B.height(x1, d1);
        k = clamp(t.h + (t.y - y1) * 0.8, t.h * 0.4, t.h * 1.9);
        x1 = t.x + sx * k; d1 = t.d + sd * k;
        var w = t.h * 0.15, u1 = B.across(x1, d1);
        g.beginPath();
        g.moveTo(px(t.d - w), py(t.u));
        g.lineTo(px(d1), py(u1));
        g.lineTo(px(t.d + w), py(t.u));
        g.fill();
      });
    });
    var mask = texture(maskCanvas, false);
    mask.minFilter = THREE.LinearMipmapLinearFilter;

    // ---------- Snøen i og ved løypa ----------
    var cross = [];
    B.lips.forEach(function (l) { cross.push(l - 0.8, l - 12); });
    while (cross.length < 8) cross.push(-999);
    var snow = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
    snow.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, { uNoise: { value: noiseTex }, uMask: { value: mask }, uSun: { value: SUN }, uCross: { value: cross } });
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 aC; varying vec4 vC; varying vec3 vWP;")
        .replace("#include <project_vertex>", "#include <project_vertex>\n vC = aC; vWP = (modelMatrix*vec4(transformed,1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", [
          "#include <common>",
          "varying vec4 vC; varying vec3 vWP; uniform sampler2D uNoise, uMask; uniform vec3 uSun; uniform float uCross[8]; float gBake;",
          "float tn(vec2 p){ return texture2D(uNoise,p).r; }",
          "float h31(vec3 p){ p = fract(p*vec3(0.1031,0.1030,0.0973)); p += dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }",
          "float stripe(float x, float w){ float a = fwidth(x); return clamp((w-abs(x))/a+0.5,0.0,1.0)*min(1.0,w*2.0/a+0.15); }",
        ].join("\n"))
        .replace("#include <emissivemap_fragment>", [
          "float dist = length(cameraPosition-vWP); vec3 V = (cameraPosition-vWP)/dist; vec3 N = inverseTransformDirection(normal,viewMatrix);",
          "float up = vC.x, lineU = vC.y, dd = vC.z, halfW = vC.w;",
          "float piste = 1.0-smoothstep(halfW-1.0,halfW+3.5,abs(up));",
          "vec2 sp = vec2(vWP.x, mod(vWP.z,1024.0)); float near = exp(-dist*0.03);",
          "float e = 0.5/256.0; vec2 b1 = sp*0.0037, b2 = sp*0.03;",
          "vec2 gr = vec2(tn(b1+vec2(e,0.0))-tn(b1-vec2(e,0.0)), tn(b1+vec2(0.0,e))-tn(b1-vec2(0.0,e)))*mix(0.42,0.07,piste);",
          "gr += vec2(tn(b2+vec2(e,0.0))-tn(b2-vec2(e,0.0)), tn(b2+vec2(0.0,e))-tn(b2-vec2(0.0,e)))*mix(0.30,0.13,piste)*near;",
          // Riper og spor etter skikanter, trukket ut langs løypa
          "float worn = piste*exp(-pow((up-lineU)/6.5,2.0));",
          "float s1 = tn(vec2((up-lineU*0.7)*0.11, dd*0.0016)), s2 = tn(vec2((up-lineU*1.25)*0.41+0.3, dd*0.0042)), s3 = tn(vec2(up*1.3,dd*0.012));",
          "float scr = (s1-0.5)*0.42+(s2-0.5)*0.30*exp(-dist*0.012)*smoothstep(0.25,0.7,tn(vec2(up*0.02,dd*0.0009)))*1.6+(s3-0.5)*0.4*near; scr *= mix(0.35,1.0,worn)*piste;",
          "gr.x += scr*0.72*exp(-dist*0.010);",
          "N = normalize(N-vec3(gr.x,0.0,gr.y)); normal = normalize((viewMatrix*vec4(N,0.0)).xyz);",
          // Isen i idealsporet er litt blåere og blankere
          "vec3 alb = mix(vec3(0.90,0.925,0.96), vec3(0.70,0.79,0.90), worn*0.6); alb *= 1.0+scr*0.17; alb *= 0.97+0.06*tn(sp*0.0021);",
          "float blue = max(stripe(up-lineU-6.6,0.13), stripe(up-lineU+6.6,0.13))*(0.72+0.5*(s2-0.5));",
          "for (int i=0;i<8;i++) blue = max(blue, stripe(dd-uCross[i],0.14)*step(abs(up),halfW-3.0));",
          "blue *= piste*exp(-dist*0.0022); alb = mix(alb, vec3(0.05,0.17,0.62), blue*0.85);",
          "diffuseColor.rgb = alb;",
          "roughnessFactor = mix(0.8,0.42,worn);",
          // Bakt skygge brukes utenfor det skarpe skyggekartet
          "vec2 muv = vec2((dd-(" + D0.toFixed(1) + "))/" + (D1 - D0).toFixed(1) + ", 0.5-up/" + (MU * 2).toFixed(1) + ");",
          "gBake = mix(1.0, texture2D(uMask,muv).r, smoothstep(42.0,60.0,dist)*step(abs(up)," + MU.toFixed(1) + "));",
          // Glitter mot sola
          "vec3 cell = floor(vec3(sp.x*16.0,1.0,sp.y*16.0)); float gl = h31(cell); vec3 gn = normalize(vec3(h31(cell+7.0)-0.5,0.6,h31(cell+13.0)-0.5));",
          "float gs = pow(max(dot(reflect(-V,gn),uSun),0.0),90.0)*step(0.72,gl); vec2 cf = fract(sp*16.0)-0.5;",
          "totalEmissiveRadiance += gs*smoothstep(0.4,0.0,length(cf))*exp(-dist*0.09)*vec3(2.4,2.3,2.1);",
        ].join("\n"))
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.directDiffuse *= gBake; reflectedLight.directSpecular *= gBake;");
    };
    var COLS = [0];
    (function () { var u = 0, st = 2.2; while (u < 172) { if (u > 26) st *= 1.17; u += st; COLS.push(u); COLS.unshift(-u); } })();
    var nc = COLS.length, STEP = 2.5, BLOCK = 40;
    for (var bs = D0; bs < D1; bs += BLOCK * STEP) {
      var rows = BLOCK + 1, nn = rows * nc, pos = new Float32Array(nn * 3), aC = new Float32Array(nn * 4), nor = new Float32Array(nn * 3), idx = [], q = 0;
      for (var i = 0; i < rows; i++) for (var j = 0; j < nc; j++, q++) {
        var d = bs + i * STEP, x = B.toX(COLS[j], d), e = 0.8, edge = j === 0 || j === nc - 1;
        pos[q * 3] = x; pos[q * 3 + 1] = B.height(x, d) - (edge ? 25 : 0); pos[q * 3 + 2] = -d;
        var gx = B.height(x - e, d) - B.height(x + e, d), gz = B.height(x, d + e) - B.height(x, d - e), l = Math.hypot(gx, 2 * e, gz);
        nor[q * 3] = gx / l; nor[q * 3 + 1] = (2 * e) / l; nor[q * 3 + 2] = gz / l;
        aC[q * 4] = COLS[j]; aC[q * 4 + 1] = B.line(d); aC[q * 4 + 2] = d; aC[q * 4 + 3] = B.half(d);
        if (i < rows - 1 && j < nc - 1) idx.push(q, q + 1, q + nc + 1, q, q + nc + 1, q + nc);
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
      g.setAttribute("aC", new THREE.BufferAttribute(aC, 4));
      g.setIndex(idx);
      var m = new THREE.Mesh(g, snow);
      m.receiveShadow = true;
      scene.add(m);
    }

    // ---------- Fjell og dal rundt ----------
    function ridged(x, z, f, oct) {
      var v = 0, a = 1, w = 1;
      for (var o = 0; o < (oct || 5); o++) {
        var k = 1 - Math.abs(2 * noise(x * f + 60 + o * 13, z * f + 80) - 1);
        k *= k * w;
        w = clamp(k * 1.8, 0, 1);
        v += k * a;
        a *= 0.5;
        f *= 2.07;
      }
      return v;
    }
    function land(x, d) {
      var u = Math.abs(B.across(x, clamp(d, D0, D1))), y = B.height(x, clamp(d, D0, D1));
      if (d < 0) y += -d * 0.32 * smooth(0, 160, -d) + smooth(150, 1200, -d) * ridged(x, d, 1 / 900) * 260;
      var side = smooth(170, 1500, u), s = x < B.center(clamp(d, D0, D1)) ? 11 : 47;
      y += side * ((noise(d / 900 + s, s) - 0.25) * 420 + (ridged(x, d, 1 / 1300) - 0.5) * 420) * (1 - smooth(B.finish - 700, B.finish + 500, d) * 0.85);
      // Dalbunnen, og fjellsida på den andre siden av dalen
      y -= smooth(D1 - 60, D1 + 220, d) * 34;
      var o = d - (4050 + (noise(x / 800, 3) - 0.5) * 500);
      if (o > 0) y += 1900 * (1 - Math.exp(-o / 2500)) * (0.72 + 0.32 * ridged(x, d, 1 / 2300, 3)) + (ridged(x, d, 1 / 1100, 4) - 0.6) * 260 * smooth(0, 1400, o);
      if (u < 168 && d > D0 && d < D1 - 4) y -= 7;
      return y;
    }
    W.land = land;
    (function () {
      function axis(lo, mid0, mid1, hi, st, grow) {
        var a = [], v, s;
        for (v = mid0; v <= mid1; v += st) a.push(v);
        for (v = mid1, s = st; v < hi;) { s *= grow; v += s; a.push(v); }
        for (v = mid0, s = st; v > lo;) { s *= grow; v -= s; a.unshift(v); }
        return a;
      }
      var xs = axis(-7000, -560, 760, 7000, 40, 1.05), ds = axis(-1500, -120, 5300, 11000, 44, 1.03), n = xs.length, pos = [], idx = [], q = 0;
      for (var i = 0; i < ds.length; i++) for (var j = 0; j < n; j++, q++) {
        pos.push(xs[j], land(xs[j], ds[i]), -ds[i]);
        if (i < ds.length - 1 && j < n - 1) idx.push(q, q + 1, q + n + 1, q, q + n + 1, q + n);
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      var mat = new THREE.MeshStandardMaterial({ roughness: 1 });
      mat.onBeforeCompile = function (sh) {
        sh.uniforms.uNoise = { value: noiseTex };
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <project_vertex>", "#include <project_vertex>\n vWP = position;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; uniform sampler2D uNoise;\nfloat tn(vec2 p){ return texture2D(uNoise,p).r; }")
          .replace("#include <emissivemap_fragment>", [
            "vec3 N = inverseTransformDirection(normal,viewMatrix); vec2 p = vec2(vWP.x, vWP.z+vWP.y*1.4); float dist = length(cameraPosition-vWP);",
            "vec2 w = vWP.xz; float a = tn(w*0.00011)*0.45+tn(w*0.00047+0.2)*0.33+tn(w*0.0017)*0.22, b = tn(p*0.0042)*0.6+tn(p*0.013)*0.4, c = tn(p*0.045);",
            "N = normalize(N + (vec3(tn(p*0.0011),0.5,tn(p*0.0011+0.37))-0.5)*0.55 + (vec3(tn(p*0.006),0.5,tn(p*0.006+0.37))-0.5)*0.30); normal = normalize((viewMatrix*vec4(N,0.0)).xyz);",
            "vec3 alb = mix(vec3(0.80,0.86,0.95),vec3(0.93,0.95,0.98),b);",
            // Bart fjell der det er bratt
            "float rock = smoothstep(0.80,0.62,N.y+(b-0.5)*0.34)*smoothstep(-500.0,-100.0,vWP.y); alb = mix(alb, mix(vec3(0.13,0.12,0.12),vec3(0.27,0.25,0.24),c), rock*0.92);",
            "float line = smoothstep(-90.0,-330.0,vWP.y+(a-0.5)*420.0)*smoothstep(-1052.0,-1030.0,vWP.y);",
            "float wood = line*smoothstep(0.42,0.49,a*0.97+tn(w*0.006)*0.03+line*0.085);",
            "alb = mix(alb, mix(vec3(0.018,0.036,0.026),vec3(0.085,0.12,0.10),c*c), wood*(0.80+0.20*step(0.4,c)));",
            "diffuseColor.rgb = alb;",
          ].join("\n"));
      };
      var m = new THREE.Mesh(g, mat);
      m.frustumCulled = false;
      scene.add(m);
    })();

    // ---------- Trærne ----------
    var branchTex = texture(canvas(256, 256, function (g, w, h) {
      var q = U.rng(9);
      function needles(x, y, ang, len, dark) {
        for (var i = 0; i < len / 1.1; i++) {
          var k = (i * 1.1) / len, px = x + Math.cos(ang) * k * len, py = y + Math.sin(ang) * k * len;
          for (var s = -1; s <= 1; s += 2) {
            var a = ang + s * (0.75 + q() * 0.5), l = 5 + q() * 7;
            var v = dark * (0.7 + q() * 0.6);
            g.strokeStyle = q() < 0.3 ? "rgb(" + [205 + q() * 45, 218 + q() * 34, 238].map(Math.round) + ")" : "rgb(" + [30 * v, 56 * v, 38 * v].map(Math.round) + ")";
            g.lineWidth = 1 + q() * 1.3;
            g.beginPath();
            g.moveTo(px, py);
            g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
            g.stroke();
          }
        }
      }
      // Greina går fra nede (stammen) til oppe (spissen)
      for (var t = 0; t < 15; t++) for (var s = -1; s <= 1; s += 2) {
        var k = t / 15, L = (1 - k * 0.72) * 92 * (0.8 + q() * 0.3);
        needles(w / 2, h - 8 - k * 205, -Math.PI / 2 + s * (0.85 + q() * 0.22), L, 1);
      }
      needles(w / 2, h - 4, -Math.PI / 2, 240, 1.1);
      // Snø som ligger midt på greina
      for (t = 0; t < 90; t++) {
        k = q();
        g.fillStyle = "rgba(236,243,252," + (0.5 + q() * 0.4) + ")";
        g.beginPath();
        g.ellipse(w / 2 + (q() - 0.5) * 110 * (1 - k), h - 14 - k * 215, 3 + q() * 9, 2 + q() * 5, q() * 3, 0, 7);
        g.fill();
      }
    }));
    function treeGeo(sd, slim) { // høyde 1
      var q = U.rng(sd), P = [], N = [], T = [], C = [], I = [];
      function v(x, y, z, u, w, c) {
        var l = Math.hypot(x, z) || 1e-3, up = 0.75;
        var n = new THREE.Vector3(x / l, up, z / l).normalize();
        P.push(x, y, z); N.push(n.x, n.y, n.z); T.push(u, w); C.push(c, c, c);
        return P.length / 3 - 1;
      }
      var tiers = 17;
      for (var t = 0; t < tiers; t++) {
        var k = t / (tiers - 1), y = mix(0.1, 0.955, Math.pow(k, 0.93)), len = slim * (Math.pow(1 - k, 0.82) * 0.98 + 0.07) * (0.85 + q() * 0.3), num = Math.round(mix(9, 5, k));
        for (var b = 0; b < num; b++) {
          var a = (b / num) * 6.283 + t * 1.7 + q() * 0.5, L = len * (0.78 + q() * 0.44), dx = Math.cos(a), dz = Math.sin(a), wd = L * 0.52, dr = L * mix(0.62, 0.2, k), c = 0.55 + 0.45 * q();
          var a0 = v(-dz * wd * 0.5, y, dx * wd * 0.5, 0, 0, c * 0.45), a1 = v(dz * wd * 0.5, y, -dx * wd * 0.5, 1, 0, c * 0.45);
          var m0 = v(dx * L * 0.55 - dz * wd, y - dr * 0.45, dz * L * 0.55 + dx * wd, 0, 0.5, c * 0.85), m1 = v(dx * L * 0.55 + dz * wd, y - dr * 0.45, dz * L * 0.55 - dx * wd, 1, 0.5, c * 0.85);
          var e0 = v(dx * L - dz * wd * 0.8, y - dr * 0.8, dz * L + dx * wd * 0.8, 0, 1, c), e1 = v(dx * L + dz * wd * 0.8, y - dr * 0.8, dz * L - dx * wd * 0.8, 1, 1, c);
          I.push(a0, a1, m1, a0, m1, m0, m0, m1, e1, m0, e1, e0);
          // Hengende småkvister under greina, så treet er tett også sett nedenfra
          var hw = wd * 0.62;
          a0 = v(dx * L * 0.08, y + hw * 0.35, dz * L * 0.08, 0.12, 0.05, c * 0.4); a1 = v(dx * L * 0.08, y - hw * 1.25, dz * L * 0.08, 0.95, 0.05, c * 0.35);
          e0 = v(dx * L * 0.92, y - dr * 0.72 + hw * 0.25, dz * L * 0.92, 0.12, 0.95, c * 0.9); e1 = v(dx * L * 0.92, y - dr * 0.72 - hw * 1.05, dz * L * 0.92, 0.95, 0.95, c * 0.7);
          I.push(a0, a1, e1, a0, e1, e0);
        }
      }
      // Toppskudd
      for (t = 0; t < 2; t++) {
        a = t * 1.57;
        dx = Math.cos(a) * 0.022; dz = Math.sin(a) * 0.022;
        a0 = v(-dx, 0.9, -dz, 0.3, 0.3, 0.8); a1 = v(dx, 0.9, dz, 0.7, 0.3, 0.8); e0 = v(-dx * 0.4, 1, -dz * 0.4, 0.4, 0.97, 1); e1 = v(dx * 0.4, 1, dz * 0.4, 0.6, 0.97, 1);
        I.push(a0, a1, e1, a0, e1, e0);
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(T, 2));
      g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
      g.setIndex(I);
      return g;
    }
    var SLIM = [0.17, 0.2, 0.145], treeGeos = SLIM.map(function (s, i) { return treeGeo(20 + i, s); });
    // Mørk kjerne så man ikke ser tvers gjennom treet
    var coreGeo = new THREE.ConeGeometry(0.055, 0.86, 7).translate(0, 0.47, 0);
    var leafMat = new THREE.MeshStandardMaterial({ map: branchTex, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9 });
    leafMat.onBeforeCompile = function (sh) { // samme normal på begge sider av greina
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
    };
    var coreMat = new THREE.MeshStandardMaterial({ color: 0x111d15, roughness: 1 });

    // Langt unna brukes et bilde av treet
    var imp = new THREE.WebGLRenderTarget(768, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
    (function () {
      var s = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, 3, 1, 0, -5, 5), mat = new THREE.MeshBasicMaterial({ map: branchTex, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide });
      treeGeos.forEach(function (g, i) {
        [[g, mat], [coreGeo, new THREE.MeshBasicMaterial({ color: 0x111d15 })]].forEach(function (p) {
          var m = new THREE.Mesh(p[0], p[1]);
          m.position.set(i + 0.5, 0.005, 0);
          m.scale.set(2.2, 0.985, 2.2);
          s.add(m);
        });
      });
      renderer.setRenderTarget(imp);
      renderer.setClearColor(0x16241b, 0);
      renderer.clear();
      renderer.render(s, cam);
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x000000, 1);
    })();
    var NEAR = 105, uCam = { value: new THREE.Vector3() };
    var billMat = new THREE.ShaderMaterial({
      uniforms: { tex: { value: imp.texture }, uCam: uCam, uSun: { value: SUN }, uFog: { value: FOG }, uNear: { value: NEAR } },
      vertexShader: [
        "attribute vec4 aP; attribute vec2 aK; uniform vec3 uCam; uniform float uNear; varying vec2 vUv; varying vec3 vN; varying float vD, vT;",
        "void main(){ vec3 to = uCam-aP.xyz; float dist = length(to); vec2 f = normalize(to.xz); vec3 rt = vec3(f.y,0.0,-f.x);",
        " float h = aP.w*(aK.y < 9.0 ? step(uNear,dist) : 1.0); vec3 p = aP.xyz + rt*position.x*h*0.4545 + vec3(0.0,position.y*h,0.0);",
        " vUv = vec2((position.x+0.5+aK.x)/3.0, position.y); vN = normalize(rt*position.x*2.4+vec3(f.x,0.0,f.y)*0.75+vec3(0.0,0.5,0.0)); vD = dist; vT = fract(aK.y);",
        " gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }",
      ].join("\n"),
      fragmentShader: [
        "uniform sampler2D tex; uniform vec3 uSun, uFog; varying vec2 vUv; varying vec3 vN; varying float vD, vT;",
        "void main(){ vec4 c = texture2D(tex,vUv); vec2 dx = dFdx(vUv)*vec2(768.0,512.0); float lod = max(0.0,0.5*log2(dot(dx,dx)+1e-6)); if (c.a*(1.0+lod*0.35) < 0.45) discard;",
        " float l = max(dot(normalize(vN),uSun),0.0); vec3 col = c.rgb*mix(0.8,1.2,vT)*(vec3(1.0,0.90,0.74)*l*1.65+vec3(0.33,0.45,0.66)*(0.55+0.45*vUv.y));",
        " col = mix(uFog,col,exp(-pow(vD*0.000135,2.0))); gl_FragColor = vec4(col,1.0); }",
      ].join("\n"),
    });
    var billBase = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    function billboards(list, far) {
      if (!list.length) return;
      var g = new THREE.InstancedBufferGeometry(), P = new Float32Array(list.length * 4), K = new Float32Array(list.length * 2), box = new THREE.Box3();
      g.index = billBase.index;
      g.setAttribute("position", billBase.attributes.position);
      list.forEach(function (t, i) {
        P.set([t.x, t.y, -t.d, t.h], i * 4);
        K.set([t.k, (far ? 10 : 0) + t.tint * 0.99], i * 2);
        box.expandByPoint(new THREE.Vector3(t.x, t.y, -t.d));
      });
      g.setAttribute("aP", new THREE.InstancedBufferAttribute(P, 4));
      g.setAttribute("aK", new THREE.InstancedBufferAttribute(K, 2));
      g.instanceCount = list.length;
      g.boundingSphere = box.expandByScalar(25).getBoundingSphere(new THREE.Sphere());
      scene.add(new THREE.Mesh(g, billMat));
    }
    for (bs = -60; bs < D1 + 100; bs += 220) billboards(trees.filter(function (t) { return t.d >= bs && t.d < bs + 220; }));
    (function () { // skog lenger ute og i fjellsida over dalen
      var a = [], b = [], x, d, y, i;
      for (i = 0; i < 15000; i++) {
        d = 250 + r() * 3300;
        x = B.center(Math.min(d, D1)) + (r() < 0.5 ? -1 : 1) * (170 + Math.pow(r(), 1.4) * 620);
        y = land(x, d);
        if (r() < forest(x, d, y) && y > -1050) a.push({ x: x, y: y - 1, d: d, h: 13 + r() * 11, k: Math.floor(r() * 3), tint: r() });
      }
      for (i = 0; i < 16000; i++) {
        d = 3950 + Math.pow(r(), 1.5) * 2100;
        x = 150 + (r() - 0.5) * 3600;
        y = land(x, d);
        if (y > -1046 && r() < forest(x, d, y)) b.push({ x: x, y: y - 1, d: d, h: 15 + r() * 12, k: Math.floor(r() * 3), tint: r() });
      }
      billboards(a, true);
      billboards(b, true);
    })();
    var MAXN = 170, nearTrees = treeGeos.map(function (g) {
      var a = new THREE.InstancedMesh(g, leafMat, MAXN), b = new THREE.InstancedMesh(coreGeo, coreMat, MAXN);
      b.instanceMatrix = a.instanceMatrix;
      a.frustumCulled = b.frustumCulled = false;
      a.castShadow = a.receiveShadow = true;
      scene.add(a, b);
      return [a, b];
    });
    var o3 = new THREE.Object3D(), lastD = -1e9, lastX = 0;
    function placeNear(x, y, d, force) {
      if (!force && Math.hypot(d - lastD, x - lastX) < 4) return;
      lastD = d;
      lastX = x;
      var n = [0, 0, 0], lim = (NEAR + 4) * (NEAR + 4);
      for (var i = 0; i < trees.length; i++) {
        var t = trees[i], dd = t.d - d;
        if (dd < -40) continue;
        if (dd > NEAR + 6) break;
        var dx = t.x - x, dy = t.y - y;
        if (dx * dx + dy * dy + dd * dd > lim || n[t.k] >= MAXN) continue;
        o3.position.set(t.x, t.y, -t.d);
        o3.rotation.y = t.rot;
        o3.scale.setScalar(t.h);
        o3.updateMatrix();
        nearTrees[t.k][0].setMatrixAt(n[t.k]++, o3.matrix);
      }
      nearTrees.forEach(function (m, k) { m[0].count = m[1].count = n[k]; m[0].instanceMatrix.needsUpdate = true; });
    }
    trees.sort(function (p, q) { return p.d - q.d; });

    // ---------- Steiner i den øvre delen ----------
    (function () {
      var g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, c = new Float32Array(p.count * 3), i;
      for (i = 0; i < p.count; i++) {
        var x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.6 + 0.55 * noise(x * 1.5 + 9 + z, y * 1.5 + 4 - z * 1.2) + 0.22 * noise(x * 5 + 3 * z, y * 5 + 20);
        p.setXYZ(i, x * k, y * k * 0.8, z * k);
      }
      g.computeVertexNormals();
      for (i = 0; i < p.count; i++) {
        var s = smooth(0.45, 0.7, g.attributes.normal.getY(i)), v = 0.13 + 0.12 * noise(p.getX(i) * 9, p.getZ(i) * 9 + p.getY(i) * 7);
        c.set([mix(v, 0.88, s), mix(v * 0.95, 0.92, s), mix(v * 0.93, 0.98, s)], i * 3);
      }
      g.setAttribute("color", new THREE.BufferAttribute(c, 3));
      var list = [];
      for (i = 0; i < 520; i++) {
        var d = -30 + r() * 1500, sd = r() < 0.5 ? -1 : 1, u = sd * (B.half(d) + 9 + Math.pow(r(), 1.5) * 130), xx = B.toX(u, d);
        if (noise(xx / 60, d / 60 + 30) > 0.5 - d / 9000) list.push([xx, d, 0.7 + Math.pow(r(), 3) * 5]);
      }
      var m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), list.length);
      list.forEach(function (l, i) {
        o3.position.set(l[0], B.height(l[0], l[1]) + l[2] * 0.12, -l[1]);
        o3.rotation.set(0, r() * 6, 0);
        o3.scale.set(l[2] * (0.8 + r() * 0.7), l[2], l[2]);
        o3.updateMatrix();
        m.setMatrixAt(i, o3.matrix);
      });
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      o3.rotation.set(0, 0, 0);
    })();

    // ---------- Sikkerhetsnett ----------
    var netTex = texture(canvas(128, 128, function (g) {
      g.fillStyle = "rgba(214,24,34,.36)";
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = "rgba(226,26,38,.95)";
      g.lineWidth = 2.6;
      for (var i = -128; i < 256; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); }
      g.fillStyle = "rgba(236,30,42,1)";
      g.fillRect(0, 0, 128, 9);
      g.fillRect(0, 121, 128, 7);
    }));
    netTex.wrapS = THREE.RepeatWrapping;
    var netMat = new THREE.MeshStandardMaterial({ map: netTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.9, emissive: 0x4a0508 });
    var posts = [];
    function ribbon(from, to, uAt, hgt, mat, rep, step, lift) {
      for (var b = from; b < to; b += 200) {
        var P = [], T = [], I = [], n = 0, stop = Math.min(to, b + 200);
        for (var d = b; d <= stop + 0.01; d += step) {
          var x = B.toX(uAt(d), d), y = B.height(x, d) + (lift || 0), w = Math.sin(d * 1.7) * 0.05;
          P.push(x, y, -d, x + w, y + hgt, -d);
          T.push(d / rep, 0, d / rep, 1);
          if (n) I.push(n * 2 - 2, n * 2, n * 2 + 1, n * 2 - 2, n * 2 + 1, n * 2 - 1);
          n++;
        }
        var g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(T, 2));
        g.setIndex(I);
        g.computeVertexNormals();
        var m = new THREE.Mesh(g, mat);
        m.renderOrder = 2;
        scene.add(m);
      }
    }
    [-1, 1].forEach(function (sd) {
      function at(off) { return function (d) { return sd * (B.half(d) + off); }; }
      ribbon(14, B.finish - 8, at(0.6), 2.0, netMat, 2, 2.5);
      // Høye nett ytterst i svinger og ved sprang
      [[200, 560], [620, 980], [1330, 1640], [1930, 2130], [2370, 2620], [2990, 3160]].forEach(function (z) { ribbon(z[0], z[1], at(3.4), 3.6, netMat, 3, 2.5); });
      for (var d = 14; d < B.finish - 8; d += 5) posts.push([B.toX(sd * (B.half(d) + 0.6), d), d, 2.15, 0.03]);
    });
    var postMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xd8262f, roughness: 0.6 }), posts.length);
    posts.forEach(function (p, i) {
      o3.position.set(p[0], B.height(p[0], p[1]) - 0.1, -p[1]);
      o3.scale.set(p[3], p[2], p[3]);
      o3.updateMatrix();
      postMesh.setMatrixAt(i, o3.matrix);
    });
    scene.add(postMesh);

    // Reklameseil med egne navn
    var banner = texture(canvas(1024, 64, function (g) {
      [["#0c2f6b", "BORMIO"], ["#c8102e", "JULESPILL"], ["#f4f6fa", "UTFOR"], ["#0f7a4a", "STELVIO"]].forEach(function (b, i) {
        g.fillStyle = b[0];
        g.fillRect(i * 256, 0, 256, 64);
        g.fillStyle = b[0] === "#f4f6fa" ? "#c8102e" : "#fff";
        g.font = "italic 900 44px system-ui, Arial, sans-serif";
        g.textAlign = "center";
        g.fillText(b[1], i * 256 + 128, 48);
      });
    }));
    banner.wrapS = THREE.RepeatWrapping;
    var bannerMat = new THREE.MeshStandardMaterial({ map: banner, side: THREE.DoubleSide, roughness: 0.75 });
    // Speilvend på siden der teksten ellers ville stått feil vei
    var bannerFlip = bannerMat.clone();
    bannerFlip.map = banner.clone();
    bannerFlip.map.repeat.x = -1;
    [[30, 110], [215, 300], [1040, 1200], [1975, 2060], [2790, 2900], [3040, 3160]].forEach(function (z) {
      ribbon(z[0], z[1], function (d) { return B.half(d) + 0.45; }, 0.95, bannerFlip, 24, 2.5, 0.1);
      ribbon(z[0], z[1], function (d) { return -B.half(d) - 0.45; }, 0.95, bannerMat, 24, 2.5, 0.1);
    });

    // ---------- Porter ----------
    var flagTex = ["#d3121f", "#1550c8"].map(function (c) {
      return texture(canvas(128, 96, function (g) {
        g.fillStyle = c;
        g.fillRect(0, 0, 128, 96);
        g.fillStyle = "#fff";
        g.fillRect(0, 34, 128, 28);
        g.fillStyle = c;
        g.font = "900 24px system-ui, Arial";
        g.textAlign = "center";
        g.fillText("UTFOR", 64, 57);
      }));
    });
    var poleGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.75, 6).translate(0, 0.875, 0), flagGeo = new THREE.PlaneGeometry(1.15, 0.78, 6, 1).translate(0, 1.18, 0);
    W.gates = B.gates.map(function (g) {
      var flag = new THREE.MeshStandardMaterial({ map: flagTex[g.color], side: THREE.DoubleSide, roughness: 0.8 }), pm = new THREE.MeshStandardMaterial({ color: g.color ? 0x1550c8 : 0xd3121f });
      return [-1, 1].map(function (sd) {
        var o = new THREE.Group(), u = g.u + sd * (g.open + 0.6), x = B.toX(u, g.d);
        o.position.set(x, B.height(x, g.d) - 0.08, -g.d);
        o.rotation.y = -Math.atan(B.lateral(g.d));
        [-0.58, 0.58].forEach(function (px) { var p = new THREE.Mesh(poleGeo, pm); p.position.x = px; p.castShadow = true; o.add(p); });
        var f = new THREE.Mesh(flagGeo, flag);
        f.castShadow = true;
        o.add(f);
        scene.add(o);
        return { group: o, u: u, hit: 0, swing: 0 };
      });
    });

    // ---------- Publikum ----------
    var people = texture(canvas(1024, 256, function (g) {
      var q = U.rng(31), jackets = ["#d3222f", "#1c56c4", "#f0b51c", "#17875a", "#e9edf2", "#7a2a86", "#ec6a1c", "#20262f"];
      for (var i = 0; i < 8; i++) {
        g.save();
        g.translate(i * 128 + 64, 0);
        var up = i % 3 === 1, j = jackets[i];
        g.lineCap = "round";
        g.strokeStyle = ["#1c2230", "#2c313d", "#3a2f2a"][i % 3];
        g.lineWidth = 21;
        g.beginPath(); g.moveTo(-11, 160); g.lineTo(-13, 238); g.moveTo(11, 160); g.lineTo(14, 238); g.stroke();
        g.strokeStyle = j;
        g.lineWidth = 17;
        g.beginPath();
        if (up) { g.moveTo(-24, 88); g.lineTo(-42, 52); g.lineTo(-36, 16); g.moveTo(24, 88); g.lineTo(42, 52); g.lineTo(38, 14); }
        else { g.moveTo(-26, 88); g.lineTo(-37, 122); g.lineTo(-22, 142); g.moveTo(26, 88); g.lineTo(36, 122); g.lineTo(18, 138); }
        g.stroke();
        g.fillStyle = j;
        g.beginPath(); g.roundRect(-29, 74, 58, 96, 16); g.fill();
        g.fillStyle = "rgba(0,0,0,.2)";
        g.fillRect(-29, 120, 58, 5);
        g.fillRect(-1.5, 78, 3, 90);
        g.fillStyle = ["#e8b48f", "#c98d64", "#f0c4a4"][i % 3];
        g.beginPath(); g.ellipse(0, 52, 14, 17, 0, 0, 7); g.fill();
        g.fillStyle = jackets[(i + 3) % 8];
        g.beginPath(); g.ellipse(0, 44, 16, 14, 0, Math.PI, 0); g.fill();
        g.fillRect(-16, 42, 32, 6);
        g.fillStyle = "#15181f";
        g.fillRect(-12, 50, 24, 7);
        // Lys fra høyre
        g.globalCompositeOperation = "source-atop";
        var sh = g.createLinearGradient(-40, 0, 40, 0);
        sh.addColorStop(0, "rgba(10,25,60,.5)");
        sh.addColorStop(0.6, "rgba(10,25,60,0)");
        sh.addColorStop(1, "rgba(255,240,210,.35)");
        g.fillStyle = sh;
        g.fillRect(-64, 0, 128, 256);
        g.restore();
      }
    }));
    var crowdMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { tex: { value: people }, uTime: W.uTime, uCam: uCam, uFog: { value: FOG }, uCheer: { value: 0 } },
      vertexShader: "attribute vec4 aP; attribute vec2 aK; uniform vec3 uCam; uniform float uTime, uCheer; varying vec2 vUv; varying float vD, vT; void main(){ vec3 to = uCam-aP.xyz; vec2 f = normalize(to.xz); vec3 rt = vec3(f.y,0.0,-f.x); vD = length(to); float jump = max(0.0,sin(uTime*(6.0+aK.y*3.0)+aK.y*40.0))*0.22*smoothstep(110.0,30.0,vD); vec3 p = aP.xyz+rt*position.x*0.95*aP.w+vec3(0.0,position.y*1.9*aP.w+jump,0.0); vUv = vec2((position.x*0.98+0.5+aK.x)/8.0,position.y); vT = aK.y; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }",
      fragmentShader: "uniform sampler2D tex; uniform vec3 uFog; varying vec2 vUv; varying float vD, vT; void main(){ vec4 c = texture2D(tex,vUv); if (c.a < 0.4) discard; vec3 col = c.rgb*mix(0.75,1.15,vT); col = mix(uFog,col,exp(-pow(vD*0.000135,2.0))); gl_FragColor = vec4(col*0.85,1.0); }",
    });
    function crowd(list) {
      var g = new THREE.InstancedBufferGeometry(), P = new Float32Array(list.length * 4), K = new Float32Array(list.length * 2), box = new THREE.Box3();
      g.index = billBase.index;
      g.setAttribute("position", billBase.attributes.position);
      g.setAttribute("uv", billBase.attributes.uv);
      list.forEach(function (p, i) { P.set([p[0], p[1], p[2], 0.9 + r() * 0.15], i * 4); K.set([Math.floor(r() * 8), r()], i * 2); box.expandByPoint(new THREE.Vector3(p[0], p[1], p[2])); });
      g.setAttribute("aP", new THREE.InstancedBufferAttribute(P, 4));
      g.setAttribute("aK", new THREE.InstancedBufferAttribute(K, 2));
      g.instanceCount = list.length;
      g.boundingSphere = box.expandByScalar(3).getBoundingSphere(new THREE.Sphere());
      scene.add(new THREE.Mesh(g, crowdMat));
    }
    W.crowdZones = [[60, 120, 60], [225, 320, 190], [1060, 1180, 110], [1500, 1600, 90], [1985, 2100, 260], [2400, 2500, 130], [2860, 3150, 620]];
    W.crowdZones.forEach(function (z) {
      var list = [];
      for (var i = 0; i < z[2]; i++) {
        var d = z[0] + r() * (z[1] - z[0]), sd = r() < 0.5 ? -1 : 1, x = B.toX(sd * (B.half(d) + 4.6 + Math.pow(r(), 1.8) * 9), d);
        list.push([x, B.height(x, d) - 0.05, -d]);
      }
      crowd(list);
    });

    // ---------- Målområdet ----------
    function plain(color, rough) { return new THREE.MeshStandardMaterial({ color: color, roughness: rough === undefined ? 0.75 : rough }); }
    function add(geo, mat, x, y, z, parent) {
      var m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      (parent || scene).add(m);
      return m;
    }
    function sign(w, h, bg, text, color, size) {
      return new THREE.MeshStandardMaterial({ roughness: 0.7, map: texture(canvas(w, h, function (g) {
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        g.fillStyle = color;
        g.font = "900 " + size + "px system-ui, Arial, sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(text, w / 2, h / 2 + size * 0.05);
      })) });
    }
    (function () {
      var f = B.finish, cx = B.center(f), y = B.height(cx, f), red = plain(0xc8102e), steel = plain(0x9aa4b0, 0.4), wood = plain(0x9a6c46, 0.9), k, i;
      var arch = new THREE.Group();
      arch.position.set(cx, y, -f);
      scene.add(arch);
      [-13, 13].forEach(function (x) { add(new THREE.BoxGeometry(1.6, 9, 1.6), red, x, 4, 0, arch); });
      add(new THREE.BoxGeometry(27.6, 2.6, 1.6), [red, red, red, red, sign(1024, 96, "#c8102e", "MÅL", "#ffffff", 88), sign(1024, 96, "#c8102e", "BORMIO", "#ffffff", 80)], 0, 8.4, 0, arch);
      // Rød målstrek
      var ln = add(new THREE.PlaneGeometry(24, 0.7).rotateX(-Math.PI / 2 - 0.1), new THREE.MeshStandardMaterial({ color: 0xc8102e, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 0, 0.09, 0, arch);
      ln.castShadow = false;
      // Tribuner
      var people3 = [];
      [-1, 1].forEach(function (sd) {
        for (k = 0; k < 9; k++) {
          var u = sd * (44 + k * 1.5), d = f + 52, x = B.toX(u, d), gy = B.height(B.toX(sd * 42, d), d) + 0.5 + k * 0.75;
          add(new THREE.BoxGeometry(1.5, 0.75 * k + 3, 74), k % 2 ? steel : plain(0x7d8794, 0.5), x, gy - (0.75 * k + 3) / 2, -d);
          for (i = 0; i < 95; i++) if (r() < 0.88) people3.push([x, gy, -d + 36 - i * 0.76]);
        }
      });
      // Publikum og gjerde bakerst, og storskjerm
      var bd = B.end - 8, by = B.height(B.center(bd), bd);
      for (i = -36; i <= 36; i += 0.75) for (k = 0; k < 4; k++) people3.push([B.center(bd) + i + r() * 0.4, by + 0.6 + k * 0.55, -bd - 2 - k * 1.1]);
      crowd(people3);
      add(new THREE.BoxGeometry(78, 1.5, 0.3), (function () { var m = bannerMat.clone(); m.map = banner.clone(); m.map.repeat.set(3, 1); return m; })(), B.center(bd), by + 0.9, -bd);
      for (k = 0; k < 4; k++) add(new THREE.BoxGeometry(76, 0.55 * k + 2, 1.1), steel, B.center(bd), by + 0.6 + k * 0.55 - (0.55 * k + 2) / 2, -bd - 2 - k * 1.1);
      var sx = B.center(bd) - 25;
      add(new THREE.BoxGeometry(15, 9, 1), plain(0x14181f), sx, by + 10, -bd - 9);
      // Storskjermen viser tiden når løperen er i mål
      var sg, st2 = texture(canvas(448, 256, function (g) { sg = g; }));
      W.show = function (title, time) {
        sg.fillStyle = "#0b2558";
        sg.fillRect(0, 0, 448, 256);
        sg.fillStyle = "#c8102e";
        sg.fillRect(0, 0, 448, 66);
        sg.fillStyle = "#fff";
        sg.textAlign = "center";
        sg.font = "800 38px system-ui, Arial, sans-serif";
        sg.fillText(title, 224, 47);
        sg.font = "900 100px system-ui, Arial, sans-serif";
        sg.fillText(time, 224, 194);
        st2.needsUpdate = true;
      };
      W.show("BORMIO", "UTFOR");
      W.screen = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshBasicMaterial({ map: st2 }));
      W.screen.position.set(sx, by + 10, -bd - 8.4);
      scene.add(W.screen);
      [-6, 6].forEach(function (x) { add(new THREE.BoxGeometry(0.5, 14, 0.5), steel, sx + x, by + 4, -bd - 9.4); });
      // Hytter og telt
      var tent = plain(0xf2f5f9, 0.6);
      for (i = 0; i < 9; i++) {
        var tx = B.center(bd) + 34 + i * 8 - (i > 4 ? 120 : 0), td = bd + 14 + r() * 26, ty = land(tx, td);
        add(new THREE.BoxGeometry(6, 5, 6), i % 3 ? tent : red, tx, ty + 7, -td);
        add(new THREE.ConeGeometry(5, 3, 4).rotateY(Math.PI / 4), i % 3 ? tent : red, tx, ty + 11, -td);
      }
      // Starthuset
      var st = new THREE.Group();
      st.position.set(0, B.height(0, 0), 0);
      scene.add(st);
      var hut = new THREE.MeshStandardMaterial({ color: 0x9a6b42, roughness: 0.85, emissive: 0x4a3220, emissiveIntensity: 0.55 });
      add(new THREE.BoxGeometry(5.4, 0.5, 7), hut, 0, -0.27, 4.2, st);
      [-2.6, 2.6].forEach(function (x) { add(new THREE.BoxGeometry(0.22, 3.4, 6.6), hut, x, 1.6, 4.2, st); });
      add(new THREE.BoxGeometry(6.6, 0.24, 8.4), plain(0xe8eff8), 0, 3.5, 4.0, st);
      add(new THREE.BoxGeometry(6.4, 0.9, 0.18), [wood, wood, wood, wood, sign(512, 72, "#c8102e", "START", "#ffffff", 56), sign(512, 72, "#c8102e", "BORMIO", "#ffffff", 56)], 0, 3.05, -0.1, st);
      W.wand = add(new THREE.BoxGeometry(1.1, 0.03, 0.03), red, -0.28, 0.52, -0.3, st);
      add(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 8), steel, -0.84, 0.3, -0.3, st);
    })();

    // ---------- Fjellhytter langs løypa og byen i dalen ----------
    (function () {
      var wall = [0xf0e6d6, 0xd9b48a, 0xf5f0e8, 0x7b5236, 0xe6cfa8].map(function (c) { return plain(c, 0.9); }), spots = [];
      var body = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), roof = new THREE.CylinderGeometry(0.64, 0.64, 1.14, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 6 * 0).scale(1, 0.52, 1.06).translate(0, 1.1, 0);
      [[262, 1, 52], [1010, -1, 48], [1130, 1, 40], [1690, 1, 46], [2210, -1, 44], [2760, 1, 48]].forEach(function (h) {
        var x = B.toX(h[1] * h[2], h[0]);
        spots.push([x, B.height(x, h[0]) - 1.6, h[0], 13, 6.5, 9, h[1] * 0.4]);
      });
      var q = U.rng(4);
      for (var i = 0; i < 950; i++) {
        var a = q() * 6.28, R = Math.pow(q(), 0.7), x2 = -130 + Math.cos(a) * R * 1150, d2 = 3760 + Math.sin(a) * R * 330, y2 = land(x2, d2);
        if (Math.abs(x2 - 147) < 60 && d2 < 3480) continue;
        spots.push([x2, y2 - 1, d2, 10 + q() * 9, 6 + q() * 8, 9 + q() * 5, q() * 3]);
      }
      var M = wall.map(function (m, i) { return new THREE.InstancedMesh(body, m, Math.floor((spots.length - 1 - i) / wall.length) + 1); }), Rf = new THREE.InstancedMesh(roof, plain(0xe9f0f8, 0.9), spots.length);
      spots.forEach(function (s, i) {
        o3.position.set(s[0], s[1], -s[2]);
        o3.rotation.set(0, s[6], 0);
        o3.scale.set(s[3], s[4], s[5]);
        o3.updateMatrix();
        M[i % wall.length].setMatrixAt(Math.floor(i / wall.length), o3.matrix);
        Rf.setMatrixAt(i, o3.matrix);
      });
      M.concat(Rf).forEach(function (m) { m.castShadow = true; m.frustumCulled = false; scene.add(m); });
      o3.rotation.set(0, 0, 0);
      // Kirketårnet
      var cy = land(-60, 3700);
      add(new THREE.BoxGeometry(9, 42, 9), wall[2], -60, cy + 20, -3700);
      add(new THREE.ConeGeometry(7.5, 22, 4).rotateY(Math.PI / 4), plain(0x4a5560), -60, cy + 52, -3700);
    })();

    // ---------- Oppdatering ----------
    W.update = function (cam, x, y, d, dt, force) {
      uCam.value.copy(cam);
      sky.position.copy(cam);
      placeNear(cam.x, cam.y, -cam.z, force);
      var k = 88 / 2048, tx = Math.round(x / k) * k, tz = -Math.round((d + 27) / k) * k;
      sun.target.position.set(tx, y - 10, tz);
      sun.position.copy(sun.target.position).addScaledVector(SUN, 170);
      W.gates.forEach(function (g) {
        g.forEach(function (f) {
          if (!f.hit) return;
          f.swing += dt;
          f.group.rotation.x = -Math.sin(Math.min(f.swing * 9, 1.57)) * 1.25 * Math.exp(-f.swing * 1.6) * Math.cos(Math.max(0, f.swing - 0.17) * 13);
        });
      });
    };
    W.resetGates = function () { W.gates.forEach(function (g) { g.forEach(function (f) { f.hit = f.swing = 0; f.group.rotation.x = 0; }); }); };
    W.treeCount = trees.length;
    return W;
  };
})();
