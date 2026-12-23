/* Alpint i nordlys – endeløs skitur i 3D med hopp, triks og et snøskred i hælene. Bruker three.js (js/vendor). */
(function () {
  "use strict";
  var M = window.Minispill;
  var T = M.theme.games.alpint;
  var GAME = "alpint";

  var stage = document.getElementById("scene");
  var canvas = document.getElementById("brett");
  var $ = function (id) { return document.getElementById(id); };
  var elDist = $("distanse"), elBest = $("beste"), elGap = $("skred"), elGapBar = $("skredbar"), elHud = $("hud");
  var elPop = $("popup"), elHint = $("hint"), elCover = $("cover"), elWhite = $("hvit");
  var btnStart = $("start"), btnPause = $("pause"), btnSound = $("lyd"), btnFull = $("full");
  var listEl = $("hs-list");
  var best = M.storageGet("best:" + GAME, 0);

  function meters(n) { return Math.floor(n).toLocaleString("nb-NO") + " m"; }
  elBest.textContent = meters(best);
  M.renderList(listEl, GAME);

  var THREE = window.THREE;
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: "high-performance" });
    if (!renderer.capabilities.isWebGL2) throw new Error("WebGL2 mangler");
  } catch (e) {
    elCover.innerHTML = "<p>Dette spillet trenger 3D-grafikk (WebGL), og det får vi ikke til i denne nettleseren. Prøv en nyere nettleser.</p>";
    return;
  }

  // ---------- Småverktøy ----------
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var V3 = THREE.Vector3;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mix(a, b, k) { return a + (b - a) * k; }
  function smooth(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function damp(a, b, rate, dt) { return a + (b - a) * (1 - Math.exp(-rate * dt)); }
  function rng(seed) {
    var a = seed | 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var seed = 7;
  function hash2(x, y) {
    var h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed * 9176;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, y) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    return mix(mix(hash2(ix, iy), hash2(ix + 1, iy), fx), mix(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), fx), fy);
  }

  // ---------- Terreng ----------
  // s = meter nedover fjellet (verdens -z). Løypa svinger rundt center(s).
  var SLOPE = 0.3;
  function center(s) {
    var k = smooth(20, 200, s);
    return k * (15 * Math.sin(s / 97) + 9 * Math.sin(s / 53 + 1.3));
  }
  function halfWidth(s) { return 17 + 4 * Math.sin(s / 61) - Math.min(4, Math.max(0, s) / 1000); }
  function height(x, s) {
    var u = Math.abs(x - center(s)), side = Math.max(0, u - halfWidth(s));
    var f = Math.min(1, side / 12);
    return -SLOPE * s + 5 * Math.sin(s / 70) + 1.5 * Math.sin(s / 24 + 1) +
      (0.62 * side * side) / (side + 14) +
      (vnoise(x / 9, s / 9) - 0.5) * (0.5 + f * 1.4) +
      (vnoise(x / 31 + 40, s / 31) - 0.5) * 9 * f;
  }

  // ---------- Scene ----------
  var scene = new THREE.Scene();
  var FOG = new THREE.Color(0x0e2a42);
  scene.fog = new THREE.FogExp2(FOG, 0.0068);
  var camera = new THREE.PerspectiveCamera(62, 1, 0.3, 2200);
  var MOON = new V3(-0.26, 0.36, -0.9).normalize();

  var hemi = new THREE.HemisphereLight(0x5fd8c0, 0x16243f, 0.95);
  scene.add(hemi);
  var moon = new THREE.DirectionalLight(0xb4ccff, 1.9);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  var sc = moon.shadow.camera;
  sc.left = -48; sc.right = 48; sc.top = 48; sc.bottom = -48; sc.near = 1; sc.far = 260;
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.08;
  scene.add(moon, moon.target);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // Støytekstur som brukes av nordlys, snø og skred
  var noiseTex = (function () {
    var n = 256, d = new Uint8Array(n * n * 4), r = rng(5);
    for (var i = 0; i < d.length; i++) d[i] = r() * 256;
    var t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  })();

  var LAMPS = 8;
  var U = {
    uTime: { value: 0 },
    uNoise: { value: noiseTex },
    uAurora: { value: null },
    uLamp: { value: [] },
    uHead: { value: new V3() },
    uHeadDir: { value: new V3(0, 0, -1) },
    uHeadOn: { value: 1 },
    uGlow: { value: new THREE.Color(0x3dffb0) },
    uMoon: { value: MOON },
  };
  for (var li = 0; li < LAMPS; li++) U.uLamp.value.push(new V3(0, -9999, 0));

  // ---------- Fullskjermspass ----------
  var quadScene = new THREE.Scene();
  var quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  quadScene.add(quad);
  var QUAD_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  function pass(fs, uniforms, extra) {
    return new THREE.ShaderMaterial(Object.assign({
      vertexShader: QUAD_VS, fragmentShader: fs, uniforms: uniforms, depthTest: false, depthWrite: false,
    }, extra));
  }
  function drawPass(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  // Nordlyset tegnes til en egen tekstur (halvkule sett ovenfra) og brukes både på himmelen og som gjenskinn i snøen.
  var hasFloat = !!renderer.extensions.get("EXT_color_buffer_float") || !!renderer.extensions.get("EXT_color_buffer_half_float");
  var HDR = hasFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
  var auroraRT = new THREE.WebGLRenderTarget(640, 640, {
    type: HDR, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });
  U.uAurora.value = auroraRT.texture;
  var auroraMat = pass([
    "varying vec2 vUv; uniform float uTime; uniform sampler2D uNoise;",
    "float n(vec2 p){ return textureLod(uNoise, p / 256.0, 0.0).r; }",
    "float sn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return n(i + f + 0.5); }",
    "float curtain(vec2 p, out float sweep){",
    "  float t = uTime * 0.05;",
    "  vec2 w = vec2(sn(p*0.55 + vec2(t, 3.0)), sn(p*0.55 + vec2(17.0, -t))) - 0.5;",
    "  vec2 q = p + w * 2.6;",
    "  float a = sn(vec2(q.x*0.16 + t*0.6, q.y*0.75 + 9.0));",
    "  float b = sn(vec2(q.x*0.2 + 31.0, q.y*0.55 - t*0.8));",
    "  float r1 = pow(1.0 - abs(a*2.0 - 1.0), 22.0);",
    "  float r2 = pow(1.0 - abs(b*2.0 - 1.0), 30.0) * 0.8;",
    "  sweep = sn(p*0.35 + vec2(-t*1.7, 50.0));",
    "  float ra = sn(vec2(q.x*7.0 + t*7.0, q.y*1.5)); float rays = 0.25 + 1.5 * ra * ra;",
    "  return (r1 + r2) * rays * (0.35 + 1.4*smoothstep(0.3, 0.7, sweep));",
    "}",
    "void main(){",
    "  vec2 q = vUv*2.0 - 1.0; float r2 = dot(q,q);",
    "  if (r2 > 1.05) { gl_FragColor = vec4(0.0); return; }",
    "  vec3 rd = vec3(2.0*q.x, 1.0 - r2, 2.0*q.y) / (1.0 + r2);",
    "  float jit = n(gl_FragCoord.xy + 0.5);",
    "  vec3 col = vec3(0.0);",
    "  for (int i = 0; i < 38; i++) {",
    "    float f = (float(i) + jit) / 38.0;",
    "    float pt = (0.85 + f*0.62) / (max(rd.y, 0.0) + 0.2);",
    "    float sw; float d = curtain(rd.xz * pt * 1.5 + vec2(4.0, 0.0), sw);",
    "    float fall = smoothstep(0.0, 0.07, f) * exp(-f*3.4);",
    "    vec3 c = mix(vec3(0.10,1.0,0.48), vec3(0.08,0.75,0.95), smoothstep(0.05,0.4,f));",
    "    c = mix(c, vec3(0.72,0.18,0.95), smoothstep(0.22,0.75,f + (sw-0.5)*0.35));",
    "    c = mix(vec3(1.0,0.25,0.55), c, smoothstep(0.0,0.09,f));",
    "    col += c * d * fall;",
    "  }",
    "  col *= 0.44 * smoothstep(-0.02, 0.16, rd.y);",
    "  gl_FragColor = vec4(col, 1.0);",
    "}",
  ].join("\n"), { uTime: U.uTime, uNoise: U.uNoise });

  var sky = new THREE.Mesh(
    new THREE.SphereGeometry(1000, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { uAurora: U.uAurora, uTime: U.uTime, uMoon: U.uMoon, uFog: { value: FOG } },
      vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: [
        "varying vec3 vD; uniform sampler2D uAurora; uniform float uTime; uniform vec3 uMoon, uFog;",
        "float h(vec3 p){ p = fract(p*vec3(0.1031,0.1030,0.0973)); p += dot(p, p.yxz+33.33); return fract((p.x+p.y)*p.z); }",
        "void main(){",
        "  vec3 d = normalize(vD); float y = max(d.y, 0.0);",
        "  vec3 c = mix(uFog*1.15, vec3(0.006,0.016,0.045), smoothstep(-0.02,0.42,d.y));",
        // Stjerner
        "  vec3 g = d*170.0, id = floor(g), f = fract(g)-0.5; float r = h(id);",
        "  float st = smoothstep(0.975,1.0,r) * smoothstep(0.32,0.0,length(f - (vec3(h(id+1.0),h(id+2.0),h(id+3.0))-0.5)*0.5));",
        "  st *= 0.65 + 0.35*sin(uTime*2.5 + r*900.0);",
        "  c += st * vec3(0.8,0.9,1.0) * 1.6 * smoothstep(0.02,0.25,d.y);",
        // Måne med krater og glorie
        "  float m = dot(d, uMoon); float a = acos(clamp(m,-1.0,1.0));",
        "  float disc = smoothstep(0.0345,0.0325,a);",
        "  float cr = h(floor(d*90.0))*0.12 + 0.12*sin(d.x*160.0)*sin(d.y*190.0);",
        "  c = mix(c, vec3(1.9,1.8,1.55)*(0.9-cr), disc);",
        "  c += vec3(0.45,0.55,0.75)*(0.35*exp(-a*16.0) + 0.12*exp(-a*4.0))*(1.0-disc);",
        "  vec2 uv = d.xz/(1.0+y)*0.5+0.5;",
        "  c += textureLod(uAurora, uv, 1.3).rgb * (1.0-disc*0.8) * smoothstep(-0.05,0.02,d.y);",
        "  gl_FragColor = vec4(c,1.0);",
        "}",
      ].join("\n"),
    })
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  // ---------- Materialer: vanlig fysisk materiale + lykter, hodelykt og nordlys ----------
  function patch(mat, kind) {
    mat.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP;" + (kind === "snow" ? "attribute float aU; varying float vU;" : ""))
        .replace("#include <project_vertex>", "#include <project_vertex>\n vec4 wp4 = vec4(transformed,1.0);\n#ifdef USE_INSTANCING\n wp4 = instanceMatrix*wp4;\n#endif\n vWP = (modelMatrix*wp4).xyz;" + (kind === "snow" ? "vU = aU;" : ""));
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", [
          "#include <common>",
          "varying vec3 vWP; uniform float uTime, uHeadOn; uniform sampler2D uNoise, uAurora; uniform vec3 uLamp[" + LAMPS + "]; uniform vec3 uHead, uHeadDir, uGlow, uMoon;",
          kind === "snow" ? "varying float vU;" : "",
          "float tn(vec2 p){ return texture2D(uNoise, p).r; }",
          "float h31(vec3 p){ p = fract(p*vec3(0.1031,0.1030,0.0973)); p += dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }",
        ].join("\n"))
        .replace("#include <emissivemap_fragment>", [
          "vec3 V = normalize(cameraPosition - vWP); float camD = length(cameraPosition - vWP);",
          "vec3 N = inverseTransformDirection(normal, viewMatrix);",
          kind === "snow" ? [
            "vec2 sp = vec2(vWP.x, mod(vWP.z, 512.0));",
            "float near = exp(-camD*0.035);",
            "float e = 0.5/256.0;",
            "vec2 b1 = sp*0.0042, b2 = sp*0.037;",
            "vec2 gr = vec2(tn(b1+vec2(e,0.0))-tn(b1-vec2(e,0.0)), tn(b1+vec2(0.0,e))-tn(b1-vec2(0.0,e)))*0.42;",
            "gr += vec2(tn(b2+vec2(e,0.0))-tn(b2-vec2(e,0.0)), tn(b2+vec2(0.0,e))-tn(b2-vec2(0.0,e)))*0.36*near;",
            "float piste = 1.0 - smoothstep(12.0, 17.0, abs(vU));",
            // Spor etter tråkkemaskinen
            "gr = mix(gr*1.7, gr*0.75, piste);",
            "gr.x += piste * cos(vU*21.0) * 0.32 * exp(-camD*0.05);",
            "N = normalize(N - vec3(gr.x, 0.0, gr.y));",
            "normal = normalize((viewMatrix*vec4(N,0.0)).xyz);",
            "diffuseColor.rgb *= mix(vec3(0.95,0.98,1.0), vec3(0.80,0.90,1.0), piste*0.55);",
            // Gjenskinn av nordlys og måne, og glitrende korn
            "vec3 R = reflect(-V, normalize(mix(N, vec3(0.0,1.0,0.0), 0.35))); R.y = abs(R.y);",
            "vec3 au = textureLod(uAurora, R.xz/(1.0+R.y)*0.5+0.5, 4.0).rgb;",
            "float fr = pow(1.0 - max(dot(N,V),0.0), 3.0);",
            "totalEmissiveRadiance += au * (0.07 + 0.42*fr) * (0.6 + 0.6*piste);",
            "vec3 au2 = textureLod(uAurora, vec2(0.5) + vec2(sin(vWP.x*0.012), cos(mod(vWP.z,1024.0)*0.0123))*0.22, 6.0).rgb;",
            "totalEmissiveRadiance += au2 * 0.16;",
            "vec3 cell = floor(vec3(sp.x, vWP.y*0.0, sp.y)*13.0); float gl = h31(cell);",
            "vec3 gn = normalize(vec3(h31(cell+7.0)-0.5, 0.55, h31(cell+13.0)-0.5));",
            "float gs = pow(max(dot(reflect(-V, gn), uMoon),0.0), 60.0) + 0.30*pow(max(dot(gn, normalize(V+vec3(0.0,1.0,0.0))),0.0), 90.0);",
            "vec2 cf = fract(sp*13.0)-0.5;",
            "totalEmissiveRadiance += step(0.80,gl) * gs * smoothstep(0.35,0.0,length(cf)) * exp(-camD*0.055) * vec3(2.6,2.9,3.4);",
          ].join("\n") : "",
          kind === "skier" ? "totalEmissiveRadiance += diffuseColor.rgb*0.16 + (uGlow*0.7+vec3(0.12,0.2,0.4))*pow(1.0-max(dot(N,V),0.0),2.5)*mix(0.75,0.22,min(diffuseColor.g*1.2,1.0));" : "",
          "vec3 warm = vec3(0.0);",
          "for (int i=0;i<" + LAMPS + ";i++){ vec3 l = uLamp[i]-vWP; float d2 = dot(l,l); if (d2 < 420.0) { warm += vec3(1.0,0.50,0.16) * (max(dot(N,l)/sqrt(d2),0.0)*0.85+0.15) * 9.0/(3.0+d2) * smoothstep(420.0,120.0,d2); } }",
          kind === "skier" ? "" : "vec3 hl = vWP-uHead; float hd = length(hl); hl /= hd; float cone = smoothstep(0.86,0.985,dot(hl,uHeadDir)); warm += vec3(1.0,0.90,0.72)*cone*uHeadOn*(max(dot(N,-hl),0.0)*0.9+0.08)*9.0/(8.0+hd*0.55+hd*hd*0.018)*0.95;",
          "totalEmissiveRadiance += diffuseColor.rgb*warm;",
        ].join("\n"));
    };
    mat.customProgramCacheKey = function () { return "alpint-" + kind; };
    return mat;
  }
  var snowMat = patch(new THREE.MeshStandardMaterial({ color: 0xe6effa, roughness: 0.82, metalness: 0 }), "snow");
  var propMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), "prop");
  function solid(color, rough, emissive) {
    var m = new THREE.MeshStandardMaterial({ color: color, roughness: rough === undefined ? 0.7 : rough });
    if (emissive) { m.emissive.set(color); m.emissiveIntensity = emissive; }
    return patch(m, "skier");
  }

  // ---------- Geometri ----------
  function paint(geo, color) {
    var g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, a = new Float32Array(n * 3);
    var c = new THREE.Color(color);
    for (var i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    return g;
  }
  function merge(list) {
    var out = new THREE.BufferGeometry();
    ["position", "normal", "color"].forEach(function (name) {
      var len = 0, o = 0;
      list.forEach(function (g) { len += g.attributes[name].array.length; });
      var a = new Float32Array(len);
      list.forEach(function (g) { a.set(g.attributes[name].array, o); o += g.attributes[name].array.length; });
      out.setAttribute(name, new THREE.BufferAttribute(a, 3));
    });
    return out;
  }
  function treeGeo(tiers, tall, wide, sd) {
    var r = rng(sd), parts = [paint(new THREE.CylinderGeometry(0.16, 0.26, 1.6, 6).translate(0, 0.6, 0), 0x3a2a20)];
    for (var i = 0; i < tiers; i++) {
      var k = i / (tiers - 1), rad = mix(wide, 0.42, Math.pow(k, 0.85)), y = mix(1.0, tall - 1.1, k), h = mix(2.1, 1.35, k);
      var seg = 11, rot = r() * 6;
      [0, 1].forEach(function (snow) {
        var g = new THREE.ConeGeometry(rad * (snow ? 0.86 : 1), h * (snow ? 0.9 : 1), seg, 1, !!snow);
        var p = g.attributes.position;
        for (var j = 0; j < p.count; j++) {
          var ang = Math.atan2(p.getZ(j), p.getX(j)), low = clamp(0.5 - p.getY(j) / h, 0, 1);
          var wob = 1 + (0.2 * Math.sin(ang * 5 + rot * 3) + 0.1 * Math.sin(ang * 3 + rot)) * low;
          p.setX(j, p.getX(j) * wob);
          p.setZ(j, p.getZ(j) * wob);
          // Greinene henger litt ned ytterst
          p.setY(j, p.getY(j) - low * low * 0.35 * (1 + 0.6 * Math.sin(ang * 5 + rot * 3)));
        }
        g.rotateY(rot);
        g.computeVertexNormals();
        parts.push(paint(g.translate(0, y + h / 2 + (snow ? 0.17 : 0), 0), snow ? 0xdfeaf6 : k > 0.5 ? 0x1d4a3a : 0x143a30));
      });
    }
    return merge(parts);
  }
  var TREES = [treeGeo(6, 8.6, 2.0, 1), treeGeo(5, 6.4, 2.2, 2), treeGeo(4, 4.2, 1.6, 3)];
  var rockGeo = (function () {
    var g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, r = [];
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.78 + 0.42 * vnoise(x * 1.7 + 9 + z, y * 1.7 + 4 - z * 1.3);
      p.setXYZ(i, x * k, y * k * 0.85, z * k);
    }
    g.computeVertexNormals();
    var n = g.attributes.normal, c = new Float32Array(p.count * 3);
    for (i = 0; i < p.count; i++) {
      var s = smooth(0.35, 0.62, n.getY(i));
      c[i * 3] = mix(0.075, 0.8, s); c[i * 3 + 1] = mix(0.09, 0.88, s); c[i * 3 + 2] = mix(0.13, 0.97, s);
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    return g;
  })();
  var lampGeo = merge([
    paint(new THREE.CylinderGeometry(0.06, 0.09, 3, 6).translate(0, 1.5, 0), 0x2b2320),
    paint(new THREE.BoxGeometry(0.75, 0.07, 0.07).translate(0.3, 2.95, 0), 0x2b2320),
    paint(new THREE.ConeGeometry(0.3, 0.24, 6).translate(0.6, 2.9, 0), 0xdfeaf6),
  ]);
  var bulbGeo = new THREE.SphereGeometry(0.17, 10, 8);
  var bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.6, 0.8), fog: false });
  var glowBallGeo = new THREE.IcosahedronGeometry(0.1, 1);
  var glowBallMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  var giftGeo = (function () {
    var a = [paint(new THREE.BoxGeometry(0.8, 0.8, 0.8), 0xffffff)];
    var gold = 0xffc53a;
    var box = a.pop();
    a.push(paint(new THREE.BoxGeometry(0.84, 0.84, 0.18), gold), paint(new THREE.BoxGeometry(0.18, 0.84, 0.84), gold));
    a.push(paint(new THREE.TorusGeometry(0.15, 0.05, 6, 12).rotateY(0.5).translate(0.15, 0.52, 0), gold));
    a.push(paint(new THREE.TorusGeometry(0.15, 0.05, 6, 12).rotateY(-0.5).translate(-0.15, 0.52, 0), gold));
    return { box: box, ribbon: merge(a) };
  })();
  var giftMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }), "skier");
  var RAMP_W = 3.4;
  function rampShape(k) { return k * k * 0.75 + k * 0.25; } // høyde 0..1 langs hoppet
  function rampGeo(len, h) {
    var pos = [], idx = [], uv = [], n = 12, i;
    for (i = 0; i <= n; i++) {
      var k = i / n, y = rampShape(k) * h, z = -k * len;
      pos.push(-RAMP_W, y, z, RAMP_W, y, z, -RAMP_W - 0.5, y - h - 1.5, z, RAMP_W + 0.5, y - h - 1.5, z);
      uv.push(0, k, 1, k, 0, k, 1, k);
      if (i < n) {
        var a = i * 4, b = a + 4;
        idx.push(a, a + 1, b + 1, a, b + 1, b, a + 2, a, b, a + 2, b, b + 2, a + 1, a + 3, b + 3, a + 1, b + 3, b + 1);
      }
    }
    var e = n * 4;
    idx.push(e, e + 1, e + 3, e, e + 3, e + 2);
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g = g.toNonIndexed();
    g.computeVertexNormals();
    return paint(g, 0xc4dcf5);
  }
  var RAMPS = [{ len: 11, h: 2.3 }, { len: 14, h: 3.5 }];
  RAMPS.forEach(function (r) { r.geo = rampGeo(r.len, r.h); });
  // Lysende piler på hoppet
  var arrowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: "varying vec2 vUv; uniform float uTime; void main(){ float x = abs(vUv.x-0.5)*2.0; float v = fract(vUv.y*3.0 + x*0.55 - uTime*1.6); float a = smoothstep(0.0,0.08,v)*smoothstep(0.34,0.24,v)*step(x,0.62); float edge = smoothstep(0.93,0.955,x)*smoothstep(1.0,0.985,x); vec3 c = mix(vec3(0.1,1.6,1.1), vec3(1.7,0.35,1.5), vUv.y); gl_FragColor = vec4(c*(a*0.38+edge*0.8), 1.0); }",
  });
  RAMPS.forEach(function (r) {
    var pos = [], uv = [], idx = [], n = 12;
    for (var i = 0; i <= n; i++) {
      var k = i / n;
      pos.push(-RAMP_W, rampShape(k) * r.h + 0.04, -k * r.len, RAMP_W, rampShape(k) * r.h + 0.04, -k * r.len);
      uv.push(0, k, 1, k);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    }
    r.arrow = new THREE.BufferGeometry();
    r.arrow.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    r.arrow.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    r.arrow.setIndex(idx);
  });
  var cabinGeo = merge([
    paint(new THREE.BoxGeometry(6, 3, 5).translate(0, 1.2, 0), 0x4a2a1c),
    paint(new THREE.BoxGeometry(6.8, 0.3, 3.9).rotateX(0.62).translate(0, 3.6, 1.5), 0xe2edf8),
    paint(new THREE.BoxGeometry(6.8, 0.3, 3.9).rotateX(-0.62).translate(0, 3.6, -1.5), 0xe2edf8),
    paint(new THREE.CylinderGeometry(2.6, 2.6, 5.9, 3, 1).rotateZ(Math.PI / 2).scale(1, 0.62, 0.95).translate(0, 3.0, 0), 0x3b2016),
    paint(new THREE.BoxGeometry(0.8, 1.8, 0.8).translate(1.8, 4.7, 0.6), 0x55433d),
    paint(new THREE.BoxGeometry(0.95, 0.2, 0.95).translate(1.8, 5.65, 0.6), 0xe2edf8),
  ]);
  var windowGeo = merge([-1.7, 1.7].reduce(function (a, x) {
    [2.52, -2.52].forEach(function (z) { a.push(paint(new THREE.BoxGeometry(1.1, 1, 0.06).translate(x, 1.5, z), 0xffffff)); });
    a.push(paint(new THREE.BoxGeometry(0.06, 1, 1.1).translate(x > 0 ? 3.02 : -3.02, 1.5, 0), 0xffffff));
    return a;
  }, []));
  var windowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.35, 0.42) });

  // ---------- Løypebiter som gjenbrukes ----------
  var CL = 64, ROWS = 32, AHEAD = 5, BEHIND = 2;
  var COLS = [];
  (function () {
    var u = 0, step = 1.7, half = [0];
    while (u < 125) { if (u > 28) step *= 1.17; u += step; half.push(u); }
    for (var i = half.length - 1; i > 0; i--) COLS.push(-half[i]);
    COLS = COLS.concat(half);
  })();
  var gridIndex = (function () {
    var idx = [], n = COLS.length;
    for (var r = 0; r < ROWS; r++) for (var c = 0; c < n - 1; c++) {
      var a = r * n + c, b = a + n;
      idx.push(a, a + 1, b + 1, a, b + 1, b);
    }
    return idx;
  })();
  var GIFT_COLORS = T.gifts.map(function (c) { return new THREE.Color(c); });
  var BULB_COLORS = [[4, 0.5, 0.4], [0.6, 3.2, 0.8], [0.6, 1.4, 4.5], [4, 2.4, 0.5]].map(function (c) { return new THREE.Color(c[0], c[1], c[2]); });
  var dummy = new THREE.Object3D();
  var chunks = [];

  function Chunk() {
    var g = new THREE.BufferGeometry(), n = COLS.length * (ROWS + 1);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("aU", new THREE.BufferAttribute(new Float32Array(n), 1));
    g.setIndex(gridIndex);
    this.group = new THREE.Group();
    this.ground = new THREE.Mesh(g, snowMat);
    this.ground.receiveShadow = true;
    this.group.add(this.ground);
    var self = this;
    function inst(geo, mat, max, shadow) {
      var m = new THREE.InstancedMesh(geo, mat, max);
      m.castShadow = !!shadow;
      m.receiveShadow = !!shadow;
      m.boundingSphere = new THREE.Sphere(new V3(0, 0, -CL / 2), 150);
      m.max = max;
      self.group.add(m);
      return m;
    }
    this.trees = TREES.map(function (t) { return inst(t, propMat, 60, true); });
    this.rocks = inst(rockGeo, propMat, 14, true);
    this.lamps = inst(lampGeo, propMat, 3, true);
    this.bulbs = inst(bulbGeo, bulbMat, 3);
    this.lights = inst(glowBallGeo, glowBallMat, 90);
    this.gifts = inst(giftGeo.box, giftMat, 8, true);
    this.ribbons = inst(giftGeo.ribbon, giftMat, 8);
    this.ribbons.instanceMatrix = this.gifts.instanceMatrix; // båndet følger pakken, men får ikke pakkens farge
    this.gifts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(24), 3);
    this.lights.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(270), 3);
    this.rampMeshes = RAMPS.map(function (r) {
      var o = new THREE.Group(), m = new THREE.Mesh(r.geo, propMat);
      m.castShadow = m.receiveShadow = true;
      o.add(m, new THREE.Mesh(r.arrow, arrowMat));
      self.group.add(o);
      return o;
    });
    this.cabin = new THREE.Group();
    var cab = new THREE.Mesh(cabinGeo, propMat);
    cab.castShadow = cab.receiveShadow = true;
    this.cabin.add(cab, new THREE.Mesh(windowGeo, windowMat));
    this.group.add(this.cabin);
    scene.add(this.group);
  }

  Chunk.prototype.build = function (index) {
    this.index = index;
    var s0 = index * CL, y0 = height(center(s0), s0), r = rng(index * 7919 + seed * 131);
    this.s0 = s0;
    this.y0 = y0;
    this.group.position.set(0, y0, -s0);
    var P = this.ground.geometry.attributes.position, N = this.ground.geometry.attributes.normal, A = this.ground.geometry.attributes.aU;
    var i = 0, e = 0.7;
    for (var row = 0; row <= ROWS; row++) {
      var s = s0 + (row * CL) / ROWS, c = center(s);
      for (var k = 0; k < COLS.length; k++, i++) {
        var x = c + COLS[k];
        P.setXYZ(i, x, height(x, s) - y0, -(s - s0));
        var nx = height(x - e, s) - height(x + e, s), nz = height(x, s + e) - height(x, s - e), l = Math.hypot(nx, 2 * e, nz);
        N.setXYZ(i, nx / l, (2 * e) / l, nz / l);
        A.setX(i, COLS[k] * (17 / halfWidth(s)));
      }
    }
    P.needsUpdate = N.needsUpdate = A.needsUpdate = true;
    this.ground.geometry.computeBoundingSphere();

    this.solids = [];  // { x, s, y, r, h }
    this.ramps = [];
    this.giftList = [];
    this.lampPos = [];
    var self = this, count = { rocks: 0, lamps: 0, lights: 0, trees: [0, 0, 0] };
    function put(mesh, i, x, y, s, sx, sy, ry, tilt) {
      dummy.position.set(x, y - y0, -(s - s0));
      dummy.rotation.set(tilt || 0, ry || 0, 0);
      dummy.scale.set(sx, sy, sx);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    function tree(type, x, s, scale, lit) {
      if (count.trees[type] >= 60) return;
      var y = height(x, s) - 0.25, ry = r() * 6.28;
      put(self.trees[type], count.trees[type]++, x, y, s, scale, scale * (0.9 + r() * 0.3), ry, (r() - 0.5) * 0.08);
      self.solids.push({ x: x, s: s, y: y, r: 0.55 * scale, h: [8, 6, 4][type] * scale });
      if (!lit) return;
      var tall = [8.6, 6.4, 4.2][type] * scale, wide = [2, 2.2, 1.6][type] * scale;
      for (var q = 0; q < 26 && count.lights < 90; q++) {
        var f = q / 26, a = q * 2.1, rr = wide * (1 - f) * 0.98 + 0.12;
        put(self.lights, count.lights, x + Math.cos(a) * rr, y + 1.1 + f * (tall - 1.2), s + Math.sin(a) * rr, 1, 1);
        self.lights.setColorAt(count.lights++, BULB_COLORS[q % 4]);
      }
    }
    var mid = s0 + CL / 2;
    var diff = clamp(s0 / 2500, 0, 1);

    // Hopp
    var free = []; // områder i løypa som må være åpne: [s fra, s til, x, bredde]
    if (index >= 1 && (index === 1 || r() < 0.62)) {
      var type = r() < 0.3 + diff * 0.35 ? 1 : 0, rs = s0 + 6 + r() * 30, rx = center(rs) + (index === 1 ? 0 : (r() - 0.5) * 18);
      var ry0 = height(rx, rs) - 0.08;
      this.ramps.push({ x: rx, s: rs, len: RAMPS[type].len, h: RAMPS[type].h });
      this.rampMeshes.forEach(function (m, j) {
        m.visible = j === type;
        m.position.set(rx, ry0 - y0, -(rs - s0));
        // Hoppet følger bakken, så høyden legges oppå hellingen
        m.rotation.x = -Math.atan((height(rx, rs) - height(rx, rs + RAMPS[type].len)) / RAMPS[type].len);
      });
      free.push([rs - 26, rs + 62, rx, 4.6]);
    } else this.rampMeshes.forEach(function (m) { m.visible = false; });
    this.free = free;
    var prev = chunks.filter(function (c) { return c !== self && c.index === index - 1; })[0];
    if (prev) free = free.concat(prev.free || []);
    function blocked(x, s) { return free.some(function (f) { return s > f[0] && s < f[1] && Math.abs(x - f[2]) < f[3]; }); }

    // Skog langs sidene
    for (var t = 0; t < 104; t++) {
      var ts = s0 + r() * CL, side = r() < 0.5 ? -1 : 1, off = halfWidth(ts) + 1.5 + Math.pow(r(), 1.6) * 62;
      var tx = center(ts) + side * off;
      if (vnoise(tx / 14, ts / 14) < 0.3) continue;
      tree(r() < 0.5 ? 0 : r() < 0.6 ? 1 : 2, tx, ts, 0.8 + r() * 0.75, off < halfWidth(ts) + 9 && r() < 0.16);
    }
    // Hindringer i løypa
    var rocks = 0, n = index < 2 ? 0 : Math.round(1.4 + diff * 4 + r() * 1.6);
    for (t = 0; t < n; t++) {
      var os = s0 + r() * CL, ou = (r() - 0.5) * 2 * (halfWidth(os) - 1), ox = center(os) + ou;
      if (blocked(ox, os)) continue;
      if (r() < 0.55) tree(r() < 0.5 ? 1 : 2, ox, os, 0.75 + r() * 0.3, r() < 0.4);
      else {
        var sc2 = 0.8 + r() * 0.8, oy = height(ox, os);
        put(this.rocks, rocks++, ox, oy + sc2 * 0.2, os, sc2, sc2, r() * 6);
        this.solids.push({ x: ox, s: os, y: oy, r: sc2 * 0.85, h: sc2 * 0.95 });
      }
    }
    for (t = 0; t < 6; t++) {
      var qs = s0 + r() * CL, qx = center(qs) + (r() < 0.5 ? -1 : 1) * (halfWidth(qs) + 1 + r() * 22), qk = 0.8 + r() * 1.7;
      put(this.rocks, rocks++, qx, height(qx, qs) + qk * 0.1, qs, qk, qk, r() * 6);
      this.solids.push({ x: qx, s: qs, y: height(qx, qs), r: qk * 0.85, h: qk * 0.9 });
    }
    // Lykter
    for (t = 0; t < 2; t++) {
      var ls = s0 + 12 + t * 32, sd = (index + t) % 2 ? 1 : -1, lx = center(ls) + sd * (halfWidth(ls) + 0.4), ly = height(lx, ls);
      put(this.lamps, t, lx, ly, ls, 1, 1, sd > 0 ? Math.PI : 0);
      put(this.bulbs, t, lx - sd * 0.6, ly + 2.68, ls, 1, 1);
      this.lampPos.push(new V3(lx - sd * 0.6, ly + 2.6, -ls));
      this.solids.push({ x: lx, s: ls, y: ly, r: 0.15, h: 3 });
    }
    // Hytte
    this.cabin.visible = index > 0 && index % 4 === 2;
    if (this.cabin.visible) {
      var cs = mid + 6, cd = r() < 0.5 ? -1 : 1, cxx = center(cs) + cd * (halfWidth(cs) + 9), cy = Math.min(height(cxx - 3, cs), height(cxx + 3, cs)) + 0.3;
      this.cabin.position.set(cxx, cy - y0, -(cs - s0));
      this.cabin.rotation.y = cd * 0.35;
      this.solids = this.solids.filter(function (o) { return Math.hypot(o.x - cxx, o.s - cs) > 7; });
      this.trees.forEach(function (m, ti) {
        var mt = new THREE.Matrix4();
        for (var a = 0; a < count.trees[ti]; a++) {
          m.getMatrixAt(a, mt);
          if (Math.hypot(mt.elements[12] - cxx, -mt.elements[14] + s0 - cs) < 7) { mt.elements[13] -= 60; m.setMatrixAt(a, mt); }
        }
      });
      this.solids.push({ x: cxx, s: cs, y: cy, r: 3.3, h: 5 });
    }
    // Gaver: en rekke i løypa, eller i lufta etter et hopp
    if (index >= 1) {
      var ramp = this.ramps[0], num = 5;
      if (ramp && r() < 0.6) {
        for (t = 0; t < 4; t++) {
          var gs = ramp.s + ramp.len + 5 + t * 6, k2 = (t + 1) / 5;
          this.giftList.push({ x: ramp.x, s: gs, y: height(ramp.x, gs) + 1.2 + ramp.h * 0.7 + 7.5 * k2 * (1 - k2) });
        }
      } else {
        var g0 = s0 + 8 + r() * 20, u0 = (r() - 0.5) * 18, du = (r() - 0.5) * 2.2;
        for (t = 0; t < num; t++) {
          var gs2 = g0 + t * 6, gx = center(gs2) + clamp(u0 + du * t, -12, 12);
          var bad = this.solids.some(function (o) { return Math.hypot(o.x - gx, o.s - gs2) < 2.6; });
          if (!bad && !blocked(gx, gs2)) this.giftList.push({ x: gx, s: gs2, y: height(gx, gs2) + 0.95 });
        }
      }
    }
    this.giftList.forEach(function (g, gi) { self.gifts.setColorAt(gi, GIFT_COLORS[(gi + index) % GIFT_COLORS.length]); });
    this.gifts.count = this.ribbons.count = this.giftList.length;
    this.gifts.instanceColor.needsUpdate = true;
    this.rocks.count = rocks;
    this.lamps.count = this.bulbs.count = 2;
    this.lights.count = count.lights;
    this.lights.instanceColor.needsUpdate = true;
    this.trees.forEach(function (m, j) { m.count = count.trees[j]; m.instanceMatrix.needsUpdate = true; });
    [this.rocks, this.lamps, this.bulbs, this.lights].forEach(function (m) { m.instanceMatrix.needsUpdate = true; });
  };

  Chunk.prototype.spinGifts = function (t) {
    if (!this.giftList.length) return;
    for (var i = 0; i < this.giftList.length; i++) {
      var g = this.giftList[i], k = g.taken ? 0 : 1;
      dummy.position.set(g.x, g.y - this.y0 + Math.sin(t * 3 + i) * 0.12, -(g.s - this.s0));
      dummy.rotation.set(0.2, t * 2 + i * 0.6, 0);
      dummy.scale.setScalar(k * 0.95);
      dummy.updateMatrix();
      this.gifts.setMatrixAt(i, dummy.matrix);
    }
    this.gifts.instanceMatrix.needsUpdate = true;
  };

  for (var ci = 0; ci < AHEAD + BEHIND + 1; ci++) chunks.push(new Chunk());
  function placeChunks(s, force) {
    var base = Math.floor(s / CL), want = [];
    for (var i = -BEHIND; i <= AHEAD; i++) want.push(base + i);
    var idle = chunks.filter(function (c) { return force || want.indexOf(c.index) < 0; });
    want.forEach(function (w) {
      if (!force && chunks.some(function (c) { return c.index === w; })) return;
      idle.shift().build(w);
    });
    // Bare trærne nær nissen trenger skygge
    chunks.forEach(function (c) {
      var near = c.index >= base - 1 && c.index <= base + 1;
      c.trees.forEach(function (m) { m.castShadow = near; });
      c.rocks.castShadow = c.lamps.castShadow = near;
    });
  }

  // Bakken slik skiene kjenner den, med hopp
  function rampAt(x, s) {
    for (var i = 0; i < chunks.length; i++) {
      var list = chunks[i].ramps;
      for (var j = 0; list && j < list.length; j++) {
        var r = list[j], k = (s - r.s) / r.len;
        if (k >= 0 && k <= 1 && Math.abs(x - r.x) < RAMP_W + 0.25) return { r: r, k: k };
      }
    }
    return null;
  }
  function ground(x, s) {
    var h = height(x, s), a = rampAt(x, s);
    if (a) {
      var y0 = height(a.r.x, a.r.s), y1 = height(a.r.x, a.r.s + a.r.len);
      h = Math.max(h, mix(y0, y1, a.k) + rampShape(a.k) * a.r.h);
    }
    return h;
  }

  // ---------- Fjell i det fjerne ----------
  var mountains = (function () {
    var pos = [], idx = [], n = 420, m = 30, saved = seed;
    seed = 21;
    function rise(x, z, r) {
      var v = 0, amp = 1, f = 1 / 330, w = 1;
      for (var o = 0; o < 6; o++) {
        var k = 1 - Math.abs(2 * vnoise(x * f + 60 + o * 13, z * f + 80) - 1);
        k *= k * w;
        w = clamp(k * 1.7, 0, 1);
        v += k * amp;
        amp *= 0.5;
        f *= 2.07;
      }
      return -95 + smooth(330, 640, r) * (v * 205 + 12) - smooth(820, 1000, r) * 60;
    }
    for (var i = 0; i <= n; i++) {
      var a = ((i % n) / n) * Math.PI * 2 + Math.PI; // skjøten ligger bak kameraet
      for (var j = 0; j < m; j++) {
        var r = 330 + 620 * Math.pow(j / (m - 1), 1.1), x = Math.sin(a) * r, z = -Math.cos(a) * r;
        pos.push(x, rise(x, z, r), z);
        if (i < n && j < m - 1) { var q = i * m + j; idx.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); }
      }
    }
    seed = saved;
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    var N = g.attributes.normal;
    for (j = 0; j < m; j++) N.setXYZ(n * m + j, N.getX(j), N.getY(j), N.getZ(j));
    var mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uFog: { value: FOG }, uMoon: U.uMoon, uGlow: U.uGlow, uNoise: U.uNoise },
      vertexShader: "varying vec3 vN, vP; void main(){ vN = normal; vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: [
        "varying vec3 vN, vP; uniform vec3 uFog, uMoon, uGlow; uniform sampler2D uNoise;",
        "void main(){ vec3 n = normalize(vN); if (n.y < 0.0) n = -n;",
        " float t = texture2D(uNoise, vP.xz*0.0009).r*0.6 + texture2D(uNoise, vec2(vP.x+vP.z, vP.y*0.35)*0.0035).g*0.4;",
        " float rock = smoothstep(0.66,0.54, n.y + (t-0.5)*0.35);",
        " vec3 alb = mix(vec3(0.62,0.74,0.92), vec3(0.06,0.085,0.14), rock*0.85);",
        // Månen står bak fjellene, så sidelyset er dratt litt mot kameraet for å få fram formene
        " float l = max(dot(n, normalize(uMoon+vec3(-1.1,0.1,0.85))),0.0);",
        " vec3 c = alb*(vec3(0.40,0.54,0.88)*pow(l,1.4)*1.1 + uGlow*0.10*n.y + 0.035);",
        " float f = mix(0.18,0.5,smoothstep(420.0,900.0,length(vP.xz))); f = max(f, smoothstep(45.0,-55.0,vP.y));",
        " gl_FragColor = vec4(mix(c,uFog,f),1.0); }",
      ].join("\n"),
    });
    var mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = -5;
    scene.add(mesh);
    return mesh;
  })();

  // ---------- Snøfall ----------
  var snowfall = (function () {
    var n = 1100, p = new Float32Array(n * 3), r = rng(3);
    for (var i = 0; i < n * 3; i++) p[i] = r();
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    var m = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: U.uTime, uCam: { value: new V3() }, uPx: { value: 1 }, uGlow: U.uGlow },
      vertexShader: [
        "uniform float uTime, uPx; uniform vec3 uCam; varying float vA;",
        "void main(){ vec3 box = vec3(44.0,26.0,44.0);",
        " vec3 p = position*box + vec3(uTime*1.3 + sin(uTime+position.x*40.0)*0.6, -uTime*(1.6+position.x*1.5), sin(uTime*0.7+position.y*30.0)*0.6);",
        " p = mod(p - uCam, box) - box*0.5 + uCam; vec4 mv = viewMatrix*vec4(p,1.0);",
        " gl_Position = projectionMatrix*mv; float d = -mv.z; gl_PointSize = clamp(uPx*(0.035+position.z*0.05)/max(d,0.1), 1.0, uPx*0.03);",
        " vA = smoothstep(22.0,9.0,d)*smoothstep(0.6,2.5,d); }",
      ].join("\n"),
      fragmentShader: "varying float vA; uniform vec3 uGlow; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(vec3(0.75,0.88,1.0)+uGlow*0.12, smoothstep(0.5,0.1,d)*vA*0.75); }",
    }));
    m.frustumCulled = false;
    scene.add(m);
    return m;
  })();

  // ---------- Snøsprut ----------
  var spray = (function () {
    var n = 700, g = new THREE.BufferGeometry();
    var pos = new Float32Array(n * 3), dat = new Float32Array(n * 2), vel = new Float32Array(n * 3), life = new Float32Array(n), max = new Float32Array(n), size = new Float32Array(n), next = 0;
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aD", new THREE.BufferAttribute(dat, 2));
    var m = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uPx: snowfall.material.uniforms.uPx, uGlow: U.uGlow },
      vertexShader: "attribute vec2 aD; uniform float uPx; varying float vA; void main(){ vec4 mv = viewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = min(uPx*aD.x/max(-mv.z,0.2), uPx*0.35); vA = aD.y*smoothstep(0.4,2.5,-mv.z); }",
      fragmentShader: "varying float vA; uniform vec3 uGlow; void main(){ float d = length(gl_PointCoord-0.5)*2.0; float a = pow(max(1.0-d,0.0),1.4); gl_FragColor = vec4(mix(vec3(0.62,0.76,0.98), vec3(0.95,1.0,1.05), 1.0-gl_PointCoord.y)+uGlow*0.10, a*vA); }",
    }));
    m.frustumCulled = false;
    m.renderOrder = 4;
    scene.add(m);
    return {
      add: function (x, y, z, vx, vy, vz, sz, t) {
        var i = next;
        next = (next + 1) % n;
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
        life[i] = max[i] = t;
        size[i] = sz;
      },
      update: function (dt) {
        for (var i = 0; i < n; i++) {
          if (life[i] <= 0) { dat[i * 2 + 1] = 0; continue; }
          life[i] -= dt;
          var k = Math.max(0, life[i] / max[i]), dr = Math.exp(-1.8 * dt);
          vel[i * 3] *= dr; vel[i * 3 + 2] *= dr;
          vel[i * 3 + 1] = vel[i * 3 + 1] * dr - 5.5 * dt;
          pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
          dat[i * 2] = size[i] * (1 + (1 - k) * 2.6);
          dat[i * 2 + 1] = k * k * 0.42;
        }
        g.attributes.position.needsUpdate = g.attributes.aD.needsUpdate = true;
      },
      clear: function () { life.fill(0); },
    };
  })();
  function burst(x, y, s, n, power, vs) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.28, p = power * (0.4 + Math.random());
      spray.add(x + Math.cos(a) * 0.4, y + 0.15, -s + Math.sin(a) * 0.4, Math.cos(a) * p, p * (0.4 + Math.random() * 0.9), Math.sin(a) * p - (vs || 0), 0.25 + Math.random() * 0.4, 0.5 + Math.random() * 0.7);
    }
  }

  // ---------- Skispor ----------
  var tracks = (function () {
    var n = 220, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 4 * 3), al = new Float32Array(n * 4), idx = [], head = 0, last = null;
    for (var i = 0; i < n; i++) for (var k = 0; k < 2; k++) {
      var a = i * 4 + k * 2, b = ((i + 1) % n) * 4 + k * 2;
      idx.push(a, a + 1, b + 1, a, b + 1, b);
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aA", new THREE.BufferAttribute(al, 1));
    g.setIndex(idx);
    var m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      vertexShader: "attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }",
      fragmentShader: "varying float vA; void main(){ gl_FragColor = vec4(0.03,0.09,0.2,vA*0.55); }",
    }));
    m.frustumCulled = false;
    m.renderOrder = 1;
    scene.add(m);
    return {
      add: function (x, s, ang, on) {
        if (last && Math.hypot(last[0] - x, last[1] - s) < 0.7) return;
        last = [x, s];
        var c = Math.cos(ang), sn = Math.sin(ang);
        for (var k = 0; k < 2; k++) for (var e = 0; e < 2; e++) {
          var off = (k ? 0.18 : -0.18) + (e ? 0.055 : -0.055), px = x + off * c, ps = s - off * sn, i = head * 4 + k * 2 + e;
          pos[i * 3] = px; pos[i * 3 + 1] = ground(px, ps) + 0.05; pos[i * 3 + 2] = -ps;
          al[i] = on ? 1 : 0;
        }
        // Neste punkt skjules, så ringen ikke henger sammen med slutten
        var nx = (head + 1) % n;
        for (i = 0; i < 4; i++) { al[nx * 4 + i] = 0; for (e = 0; e < 3; e++) pos[(nx * 4 + i) * 3 + e] = pos[(head * 4 + i) * 3 + e]; }
        head = nx;
        g.attributes.position.needsUpdate = g.attributes.aA.needsUpdate = true;
      },
      clear: function () { al.fill(0); last = null; g.attributes.aA.needsUpdate = true; },
    };
  })();

  // ---------- Snøskredet ----------
  var avalanche = (function () {
    var n = 170, g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1), r = rng(11);
    g.index = base.index;
    g.setAttribute("position", base.attributes.position);
    var P = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), S = new THREE.InstancedBufferAttribute(new Float32Array(n), 1), puffs = [];
    for (var i = 0; i < n; i++) {
      puffs.push({ u: (r() * 2 - 1) * 44, back: (1 - i / n) * 30, up: Math.pow(r(), 1.5), size: 6 + r() * 7, ph: r() * 6.28, sp: 0.6 + r() });
      S.setX(i, r());
    }
    g.setAttribute("aP", P);
    g.setAttribute("aS", S);
    g.instanceCount = n;
    var m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uNoise: U.uNoise, uGlow: U.uGlow, uFog: { value: FOG } },
      vertexShader: "attribute vec4 aP; attribute float aS; varying vec2 vQ; varying float vS, vA, vD; void main(){ vQ = position.xy*2.0; vS = aS; vec4 mv = viewMatrix*vec4(aP.xyz,1.0); vD = -mv.z; mv.xy += position.xy*aP.w; vA = smoothstep(2.0,11.0,vD); gl_Position = projectionMatrix*mv; }",
      fragmentShader: [
        "varying vec2 vQ; varying float vS, vA, vD; uniform float uTime; uniform sampler2D uNoise; uniform vec3 uGlow, uFog;",
        "void main(){ float c = cos(vS*6.28+uTime*(vS-0.5)*1.4), s = sin(vS*6.28+uTime*(vS-0.5)*1.4); vec2 q = mat2(c,-s,s,c)*vQ;",
        " vec2 b = q*0.012 + vS*3.7; float n = texture2D(uNoise,b).r*0.5 + texture2D(uNoise,b*2.3+0.1).r*0.32 + texture2D(uNoise,b*5.1).r*0.18;",
        " float r = length(vQ); float a = smoothstep(1.0,0.45, r + (n-0.5)*1.1); if (a < 0.01) discard;",
        " float z = sqrt(max(0.0,1.0-r*r)); float l = clamp(0.42 + vQ.y*0.42 + (n-0.5)*1.25 + z*0.12, 0.0, 1.0);",
        " vec3 col = mix(vec3(0.10,0.17,0.32), vec3(0.88,0.96,1.06), l) + uGlow*0.10*l;",
        " col = mix(col, uFog, 1.0-exp(-vD*vD*0.00003)); gl_FragColor = vec4(col, a*vA*0.92); }",
      ].join("\n"),
    }));
    m.frustumCulled = false;
    m.renderOrder = 3;
    scene.add(m);
    return {
      mesh: m,
      update: function (front, t, arms) {
        var cx = center(front);
        for (var i = 0; i < n; i++) {
          var p = puffs[i], roll = t * p.sp * 1.7 + p.ph, e = p.u / 44;
          // Armene på sidene ligger litt foran midten
          var s = front - p.back + arms * e * e + Math.sin(roll) * 2.2, x = cx + p.u + Math.cos(roll * 0.7) * 1.5;
          var hgt = 2 + 11 * p.up * smooth(0, 16, p.back);
          P.setXYZW(i, x, height(x, s) + hgt * 0.8 + Math.cos(roll) * 1.3, -s, p.size * (0.85 + 0.2 * Math.sin(roll * 1.3)));
        }
        P.needsUpdate = true;
      },
    };
  })();

  // ---------- Skikjøreren ----------
  var skier = (function () {
    var root = new THREE.Group(), tilt = new THREE.Group(), pivot = new THREE.Group(), body = new THREE.Group();
    root.add(tilt);
    tilt.add(pivot);
    pivot.position.y = 0.85;
    pivot.add(body);
    body.position.y = -0.85;
    var red = solid(T.jacket, 0.75), white = solid(0xf3f3f0, 0.95), dark = solid(0x20242c, 0.6), skin = solid(0xe9ad88, 0.7), pants = solid(T.pants, 0.8);
    var gold = solid(0xf2b63a, 0.35), sack = solid(0x7a4a28, 0.95), ski = solid(0xffd23f, 0.3), metal = solid(0xaab4c0, 0.35);
    function add(geo, mat, parent, x, y, z) {
      var m = new THREE.Mesh(geo, mat);
      m.position.set(x || 0, y || 0, z || 0);
      m.castShadow = true;
      (parent || body).add(m);
      return m;
    }
    // Ski
    var skiGeo = new THREE.BoxGeometry(0.115, 0.03, 1.9, 1, 1, 16);
    (function () {
      var p = skiGeo.attributes.position;
      for (var i = 0; i < p.count; i++) {
        var z = p.getZ(i), k = Math.max(0, (-z - 0.62) / 0.33), b = Math.max(0, (z - 0.85) / 0.1);
        p.setY(i, p.getY(i) + k * k * 0.17 + b * 0.02);
        p.setX(i, p.getX(i) * (1 + 0.16 * Math.abs(z)) * (k > 0.7 ? 1 - (k - 0.7) * 1.9 : 1));
      }
      skiGeo.computeVertexNormals();
    })();
    var feet = [-1, 1].map(function (sd) {
      var f = new THREE.Group();
      add(skiGeo, ski, f, 0, 0.03, -0.12);
      add(new THREE.BoxGeometry(0.13, 0.05, 0.42), dark, f, 0, 0.07, 0.02);
      add(new THREE.CapsuleGeometry(0.085, 0.17, 4, 10).rotateX(Math.PI / 2), dark, f, 0, 0.15, -0.05);
      add(new THREE.CylinderGeometry(0.085, 0.09, 0.22, 10), dark, f, 0, 0.27, 0.04);
      add(new THREE.TorusGeometry(0.09, 0.035, 8, 14).rotateX(Math.PI / 2), white, f, 0, 0.38, 0.04);
      f.position.x = sd * 0.17;
      body.add(f);
      return f;
    });
    var LEG = 0.36, ARM = 0.29;
    function limb(len, rad, mat) { return add(new THREE.CapsuleGeometry(rad, len, 4, 10), mat); }
    var legs = [0, 1].map(function () { return [limb(LEG, 0.115, pants), limb(LEG, 0.09, pants)]; });
    var torso = new THREE.Group();
    body.add(torso);
    var coat = [[0.0, -0.16], [0.30, -0.16], [0.33, -0.10], [0.31, 0.05], [0.285, 0.2], [0.27, 0.36], [0.2, 0.52], [0.1, 0.6], [0, 0.61]].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    add(new THREE.LatheGeometry(coat, 22), red, torso);
    add(new THREE.TorusGeometry(0.315, 0.06, 10, 24).rotateX(Math.PI / 2), white, torso, 0, -0.14, 0);
    add(new THREE.TorusGeometry(0.297, 0.032, 8, 24).rotateX(Math.PI / 2), dark, torso, 0, 0.1, 0);
    add(new THREE.BoxGeometry(0.12, 0.1, 0.04), gold, torso, 0, 0.1, -0.32);
    // Sekk med gaver på ryggen
    var bag = add(new THREE.SphereGeometry(0.27, 16, 12).scale(1, 1.12, 0.82), sack, torso, 0, 0.27, 0.34);
    add(new THREE.TorusGeometry(0.1, 0.03, 6, 14).rotateX(Math.PI / 2 - 0.2), gold, torso, 0, 0.57, 0.33);
    add(new THREE.ConeGeometry(0.15, 0.16, 10, 1, true).rotateX(Math.PI), sack, torso, 0, 0.64, 0.33);
    add(new THREE.BoxGeometry(0.15, 0.15, 0.15).rotateY(0.6), solid(T.gifts[1], 0.5), torso, 0.03, 0.7, 0.33);
    // Hode
    var head = new THREE.Group();
    head.position.set(0, 0.74, -0.03);
    torso.add(head);
    add(new THREE.SphereGeometry(0.175, 20, 16), skin, head);
    add(new THREE.SphereGeometry(0.17, 16, 12).scale(1.02, 1.25, 0.75), white, head, 0, -0.13, -0.085);
    add(new THREE.SphereGeometry(0.036, 10, 8), solid(0xf08a72, 0.6), head, 0, -0.005, -0.19);
    var gog = add(new THREE.CapsuleGeometry(0.058, 0.16, 4, 12).rotateZ(Math.PI / 2).scale(1, 1, 0.7), solid(0x17303a, 0.08), head, 0, 0.055, -0.145);
    gog.material.metalness = 0.6;
    add(new THREE.TorusGeometry(0.178, 0.022, 6, 22).rotateX(Math.PI / 2), dark, head, 0, 0.055, 0);
    add(new THREE.TorusGeometry(0.165, 0.052, 10, 22).rotateX(Math.PI / 2), white, head, 0, 0.12, 0);
    var lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.4, 3.2) }));
    lampBulb.position.set(0, 0.13, -0.21);
    head.add(lampBulb);
    // Luen er en kjede av ledd som slenger etter
    var hat = [], parent = head, rad = [0.165, 0.135, 0.1, 0.066, 0.035];
    for (var i = 0; i < 4; i++) {
      var seg = new THREE.Group();
      seg.position.y = i ? 0.14 : 0.13;
      parent.add(seg);
      add(new THREE.CylinderGeometry(rad[i + 1], rad[i], 0.16, 14), red, seg, 0, 0.07, 0);
      hat.push(seg);
      parent = seg;
    }
    add(new THREE.SphereGeometry(0.075, 12, 10), white, parent, 0, 0.18, 0);
    // Armer med staver
    var arms = [0, 1].map(function () { return [limb(ARM - 0.06, 0.082, red), limb(ARM - 0.08, 0.07, red)]; });
    var hands = [0, 1].map(function () {
      var h = new THREE.Group();
      add(new THREE.SphereGeometry(0.082, 10, 8), dark, h);
      add(new THREE.TorusGeometry(0.075, 0.03, 6, 12), white, h, 0, 0, 0.08);
      var pole = new THREE.Group();
      add(new THREE.CylinderGeometry(0.013, 0.01, 1.15, 6), metal, pole, 0, -0.5, 0);
      add(new THREE.CylinderGeometry(0.055, 0.055, 0.015, 10), dark, pole, 0, -1.0, 0);
      h.add(pole);
      h.pole = pole;
      body.add(h);
      return h;
    });
    // Snøball når nissen tryner
    var ball = add(new THREE.IcosahedronGeometry(0.95, 3), solid(0xe8f1fa, 0.95), pivot);
    ball.visible = false;
    scene.add(root);

    var UP = new V3(0, 1, 0), d = new V3(), a = new V3(), b = new V3(), knee = new V3();
    function between(m, p, q) {
      m.position.copy(p).add(q).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(UP, d.copy(q).sub(p).normalize());
    }
    function joint(p, q, len, pole) { // to like lange ledd
      var l = Math.min(d.copy(q).sub(p).length(), len * 1.98);
      d.normalize();
      var h = Math.sqrt(Math.max(0, len * len - (l * l) / 4));
      knee.copy(pole).addScaledVector(d, -pole.dot(d)).normalize().multiplyScalar(h).addScaledVector(d, l / 2).add(p);
      return knee;
    }
    var FWD = new V3(), hatV = { x: 0.3, z: 0 }, pose = { crouch: 0.3, air: 0, steer: 0, wave: 0 };

    return {
      root: root, tilt: tilt, pivot: pivot, ball: ball, bulb: lampBulb, body: body, pose: pose,
      animate: function (p, t, dt) {
        pose.crouch = damp(pose.crouch, p.crouch, 9, dt);
        pose.air = damp(pose.air, p.air, 8, dt);
        pose.steer = damp(pose.steer, p.steer, 8, dt);
        pose.tuck = damp(pose.tuck || 0, p.tuck, 11, dt);
        var cr = clamp(pose.crouch + pose.tuck * 0.5, 0, 1), st = pose.steer, bob = Math.sin(t * 9) * 0.012 * p.speed;
        var hipY = mix(0.98, 0.6, cr) + bob, hipZ = mix(0.05, 0.3, cr), pitch = mix(0.12, 0.85, cr);
        feet.forEach(function (f, i) {
          var sd = i ? 1 : -1;
          f.position.set(sd * (0.17 + pose.air * 0.07), 0, sd * -st * 0.12 + pose.tuck * 0.05);
          f.rotation.set(pose.air * -0.12, sd * pose.air * -0.1 * (1 - pose.tuck), -st * 0.45);
          a.set(sd * 0.11 + st * 0.13, hipY, hipZ);
          b.set(f.position.x, 0.32, f.position.z + 0.03);
          joint(a, b, LEG + 0.03, FWD.set(sd * 0.12, 0.2, -1));
          between(legs[i][0], a, knee);
          between(legs[i][1], knee, b);
        });
        torso.position.set(st * 0.13, hipY + 0.06, hipZ - 0.02);
        torso.rotation.set(-pitch, -st * 0.2, st * 0.26);
        head.rotation.set(pitch * 0.82, -st * 0.35, -st * 0.2);
        torso.updateMatrix();
        hands.forEach(function (h, i) {
          var sd = i ? 1 : -1;
          a.set(sd * 0.27, 0.42, 0).applyMatrix4(torso.matrix);
          var spread = pose.air * (1 - pose.tuck);
          b.set(sd * mix(0.36, 0.68, spread) + st * 0.2, mix(mix(1.02, 0.86, cr), 1.42, spread) - pose.tuck * 0.2, mix(mix(-0.28, -0.42, cr), -0.05, spread));
          b.y += Math.sin(t * 7 + i * 2) * 0.03 * spread;
          if (p.wave && i) b.set(0.55, 1.75 + Math.sin(t * 9) * 0.05, -0.1 + Math.sin(t * 9) * 0.12);
          joint(a, b, ARM, FWD.set(sd * 1, -0.6, 0.5));
          var hand = d.copy(b).sub(a), L = Math.min(hand.length(), ARM * 1.98);
          b.copy(a).addScaledVector(hand.normalize(), L);
          between(arms[i][0], a, knee);
          between(arms[i][1], knee, b);
          h.position.copy(b);
          h.pole.rotation.set(-mix(0.35, 1.25, Math.max(cr * (1 - spread), 0.2)), 0, sd * (0.12 + spread * 0.5));
        });
        // Lue: fart bakover og sving til siden
        hatV.x = damp(hatV.x, 0.18 + p.speed * 0.42 - pose.air * 0.32 + Math.sin(t * 13) * 0.05 * p.speed, 6, dt);
        hatV.z = damp(hatV.z, st * 0.4 + Math.sin(t * 5) * 0.06, 5, dt);
        hat.forEach(function (s, i) { s.rotation.set(hatV.x * (0.75 + i * 0.12) + Math.sin(t * 11 - i) * 0.05 * p.speed, 0, hatV.z * 0.7); });
        bag.rotation.z = Math.sin(t * 8) * 0.03;
      },
    };
  })();

  // ---------- Etterbehandling: glød, toning og vignett ----------
  var rt = {}, blurDown, blurUp, bright, final;
  bright = pass("varying vec2 vUv; uniform sampler2D tex; uniform vec2 px; void main(){ vec3 c = (texture2D(tex,vUv+px*vec2(-1.0,-1.0)).rgb+texture2D(tex,vUv+px*vec2(1.0,-1.0)).rgb+texture2D(tex,vUv+px*vec2(-1.0,1.0)).rgb+texture2D(tex,vUv+px).rgb)*0.25; c = min(c, vec3(6.0)); float l = max(c.r,max(c.g,c.b)); gl_FragColor = vec4(c*smoothstep(0.62,1.25,l),1.0); }", { tex: { value: null }, px: { value: new THREE.Vector2() } });
  blurDown = pass("varying vec2 vUv; uniform sampler2D tex; uniform vec2 px; void main(){ vec3 c = texture2D(tex,vUv).rgb*4.0; c += texture2D(tex,vUv+px).rgb+texture2D(tex,vUv-px).rgb+texture2D(tex,vUv+vec2(px.x,-px.y)).rgb+texture2D(tex,vUv+vec2(-px.x,px.y)).rgb; gl_FragColor = vec4(c/8.0,1.0); }", { tex: { value: null }, px: { value: new THREE.Vector2() } });
  blurUp = pass("varying vec2 vUv; uniform sampler2D tex; uniform vec2 px; void main(){ vec3 c = texture2D(tex,vUv+vec2(-2.0*px.x,0.0)).rgb+texture2D(tex,vUv+vec2(2.0*px.x,0.0)).rgb+texture2D(tex,vUv+vec2(0.0,2.0*px.y)).rgb+texture2D(tex,vUv-vec2(0.0,2.0*px.y)).rgb; c += 2.0*(texture2D(tex,vUv+px).rgb+texture2D(tex,vUv-px).rgb+texture2D(tex,vUv+vec2(px.x,-px.y)).rgb+texture2D(tex,vUv+vec2(-px.x,px.y)).rgb); gl_FragColor = vec4(c/12.0*0.85,1.0); }", { tex: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
  final = pass([
    "varying vec2 vUv; uniform sampler2D tex, bloom, uNoise; uniform float uSpeed, uTime, uAspect, uDanger;",
    "vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }",
    "void main(){ vec2 q = vUv-vec2(0.5,0.46); float r = length(q*vec2(min(uAspect,1.0)*0.5+0.5,1.0));",
    " vec3 c; if (uSpeed > 0.02) { c = vec3(0.0); float k = uSpeed*0.05*smoothstep(0.18,0.75,r); for (int i=0;i<6;i++) c += texture2D(tex, vUv - q*k*float(i)/5.0).rgb; c /= 6.0; } else c = texture2D(tex,vUv).rgb;",
    " c += texture2D(bloom,vUv).rgb*0.55;",
    // Snøføyka fra skredet velter inn fra kantene når det nærmer seg
    " if (uDanger > 0.01) { vec2 p = vec2((vUv.x-0.5)*uAspect, vUv.y)*0.011; float n = texture2D(uNoise, p+vec2(0.0,uTime*0.0035)).r*0.5+texture2D(uNoise, p*2.3+vec2(0.3,uTime*0.009)).r*0.32+texture2D(uNoise, p*5.0+vec2(0.0,uTime*0.02)).r*0.18;",
    "  float e = abs(vUv.x-0.5)*2.0; e = max(e, 1.0-vUv.y*1.7) - vUv.y*0.25; float d = smoothstep(1.05,1.5, e + (n-0.5)*1.3 + uDanger*0.62); c = mix(c, mix(vec3(0.22,0.33,0.55), vec3(0.85,0.95,1.05), n), d*0.9); }",
    " c = aces(c*1.22); c = pow(c, vec3(1.0/2.2)); float l = dot(c,vec3(0.3,0.59,0.11)); c = mix(vec3(l),c,1.14);",
    " c *= 1.0 - 0.36*smoothstep(0.38,0.95,r);",
    " c += (fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5)/200.0;",
    " gl_FragColor = vec4(c,1.0); }",
  ].join("\n"), { tex: { value: null }, bloom: { value: null }, uSpeed: { value: 0 }, uDanger: { value: 0 }, uNoise: U.uNoise, uTime: U.uTime, uAspect: { value: 1 } });

  var quality = 1, sizeKey = "";
  function resize() {
    var w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
    var key = w + "x" + h + "@" + dpr;
    if (!w || !h || key === sizeKey) return;
    sizeKey = key;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    var W = Math.floor(w * dpr), H = Math.floor(h * dpr);
    if (rt.main) { rt.main.dispose(); rt.mips.forEach(function (m) { m.dispose(); }); }
    rt.main = new THREE.WebGLRenderTarget(W, H, { type: HDR, samples: 4 });
    rt.mips = [];
    for (var i = 1; i <= 5; i++) rt.mips.push(new THREE.WebGLRenderTarget(Math.max(2, W >> i), Math.max(2, H >> i), { type: HDR, depthBuffer: false }));
    final.uniforms.uAspect.value = w / h;
    snowfall.material.uniforms.uPx.value = H;
  }
  var frameNo = 0;
  function render() {
    if (frameNo++ % 2 === 0) drawPass(auroraMat, auroraRT);
    renderer.setRenderTarget(rt.main);
    renderer.render(scene, camera);
    function step(mat, src, dst) {
      mat.uniforms.tex.value = src.texture;
      mat.uniforms.px.value.set(1 / src.width, 1 / src.height);
      drawPass(mat, dst);
    }
    var m = rt.mips;
    step(bright, rt.main, m[0]);
    for (var i = 1; i < m.length; i++) step(blurDown, m[i - 1], m[i]);
    renderer.autoClear = false;
    for (i = m.length - 1; i > 0; i--) step(blurUp, m[i], m[i - 1]);
    renderer.autoClear = true;
    final.uniforms.tex.value = rt.main.texture;
    final.uniforms.bloom.value = m[0].texture;
    drawPass(final, null);
  }

  // ---------- Lyd ----------
  var sound = (function () {
    var ctx, master, wind, carve, rumble, on = M.storageGet("alpint-lyd", true);
    function noise(type, freq, q) {
      var len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = buf; src.loop = true;
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(master);
      src.start();
      return { f: f, g: g };
    }
    function tone(freq, at, len, vol, type, to) {
      if (!ctx) return;
      var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + len + 0.05);
    }
    function label() {
      btnSound.textContent = on ? "🔊" : "🔇";
      btnSound.setAttribute("aria-label", on ? "Slå av lyd" : "Slå på lyd");
    }
    label();
    return {
      init: function () {
        if (!ctx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = on ? 0.8 : 0;
          master.connect(ctx.destination);
          wind = noise("bandpass", 500, 0.6);
          carve = noise("highpass", 2600, 0.4);
          rumble = noise("lowpass", 95, 0.8);
        }
        if (ctx.state !== "running") ctx.resume();
      },
      toggle: function () {
        on = !on;
        M.storageSet("alpint-lyd", on);
        if (master) master.gain.value = on ? 0.8 : 0;
        label();
      },
      set: function (speed, turn, danger) {
        if (!ctx) return;
        var t = ctx.currentTime;
        wind.g.gain.setTargetAtTime(speed * 0.16, t, 0.12);
        wind.f.frequency.setTargetAtTime(300 + speed * 900, t, 0.12);
        carve.g.gain.setTargetAtTime(turn * 0.12, t, 0.05);
        rumble.g.gain.setTargetAtTime(danger * 1.3, t, 0.2);
      },
      gift: function (n) { var f = 880 * Math.pow(2, [0, 2, 4, 7, 9, 12][Math.min(n, 5)] / 12); tone(f, 0, 0.35, 0.16); tone(f * 2, 0.04, 0.4, 0.08); },
      trick: function (n) { [523, 659, 784, 1047, 1319].slice(0, 2 + Math.min(n, 3)).forEach(function (f, i) { tone(f, i * 0.07, 0.4, 0.14, "triangle"); }); },
      swoosh: function () { tone(260, 0, 0.35, 0.09, "sine", 760); },
      jump: function () { tone(190, 0, 0.22, 0.14, "sine", 420); },
      crash: function () { tone(150, 0, 0.45, 0.45, "triangle", 38); tone(90, 0.12, 0.4, 0.3, "sine", 32); },
      sleep: function () { if (ctx && ctx.state === "running") ctx.suspend(); },
    };
  })();

  // ---------- Spilltilstand ----------
  var G = 17, TRICK_TIME = 0.62;
  var state = "ready"; // ready, running, paused, caught, over
  var P, time = 0, playT = 0, shake = 0, firstRun = !M.storageGet("alpint-sett", false);
  var stats;

  function reset() {
    seed = 1 + Math.floor(Math.random() * 9999);
    P = {
      x: 0, s: 6, y: 0, v: 0, vy: 0, ang: 0, steer: 0, air: false, airT: 0, boost: 0, gap: 62, hop: 0,
      crash: 0, safe: 0, trick: null, queue: null, chain: [], slopeV: 0, caught: 0, giftRun: 0, giftT: 0,
    };
    stats = { tricks: 0, gifts: 0 };
    placeChunks(0, true);
    P.y = ground(P.x, P.s);
    playT = 0;
    spray.clear();
    tracks.clear();
    skier.pivot.rotation.set(0, 0, 0);
    skier.ball.visible = false;
    skier.body.visible = true;
    elWhite.style.opacity = 0;
    camBlend = 0;
    hud();
  }

  var popTimer;
  function popup(text, sub, cls) {
    elPop.className = "alp-popup " + (cls || "");
    elPop.innerHTML = "";
    var b = document.createElement("b");
    b.textContent = text;
    elPop.appendChild(b);
    if (sub) { var s = document.createElement("span"); s.textContent = sub; elPop.appendChild(s); }
    void elPop.offsetWidth;
    elPop.classList.add("vis");
    clearTimeout(popTimer);
    popTimer = setTimeout(function () { elPop.classList.remove("vis"); }, 1300);
  }
  function hint(text) {
    elHint.textContent = text || "";
    elHint.classList.toggle("vis", !!text);
  }
  function hud() {
    elDist.textContent = meters(Math.max(0, P.s - 6));
    var g = Math.max(0, Math.round(P.gap));
    elGap.textContent = g + " m";
    elGapBar.style.transform = "scaleX(" + clamp(1 - P.gap / 75, 0.02, 1) + ")";
    elHud.classList.toggle("fare", P.gap < 24 && state === "running");
  }

  function baseSpeed(s) { return 20 + Math.min(13, s / 230); }

  var TRICKS = {
    up: { name: "Forlengs salto", axis: "x", dir: -1 },
    down: { name: "Baklengs salto", axis: "x", dir: 1 },
    left: { name: "360", axis: "y", dir: 1 },
    right: { name: "360", axis: "y", dir: -1 },
  };
  function doTrick(dir) {
    if (state !== "running" || !P.air || P.crash > 0) return;
    if (P.trick) { P.queue = dir; return; }
    P.trick = { def: TRICKS[dir], t: 0 };
    sound.swoosh();
  }
  function hop() {
    if (state !== "running" || P.crash > 0) return;
    if (P.air) return;
    P.hop = 0.12;
  }

  function crash(text) {
    P.crash = 1.25;
    P.v = Math.min(P.v, 9);
    P.boost = 0;
    P.trick = P.queue = null;
    P.chain = [];
    P.steer = 0;
    shake = 1;
    sound.crash();
    burst(P.x, P.y, P.s, 70, 5, 6);
    popup(text, "", "bad");
    if (navigator.vibrate) navigator.vibrate(80);
  }

  function land(relV) {
    P.air = false;
    if (P.trick && P.trick.t / TRICK_TIME < 0.8) return crash("Tryne i snøen!");
    if (P.trick) P.chain.push(P.trick.def.name);
    P.trick = P.queue = null;
    var n = P.chain.length;
    burst(P.x, P.y, P.s, Math.round(clamp(relV * 3, 6, 40)), clamp(relV * 0.3, 1, 4), P.v * 0.5);
    shake = Math.max(shake, clamp(relV / 28, 0, 0.5));
    if (n) {
      var gain = 5 * n + 3 * (n - 1);
      P.gap = Math.min(80, P.gap + gain);
      P.boost = Math.min(12, P.boost + 6 + n * 2);
      stats.tricks += n;
      var names = P.chain.every(function (c) { return c === "360"; }) ? String(360 * n) : P.chain.length > 2 ? n + " triks på rad" : P.chain.join(" + ");
      popup(names + "!", "Turbo! +" + gain + " m forsprang", "good");
      sound.trick(n);
      P.chain = [];
    }
  }

  function update(dt) {
    playT += dt;
    var input = keySteer() || drag.steer;
    P.safe = Math.max(0, P.safe - dt);
    P.giftT -= dt;
    var target = baseSpeed(P.s) + P.boost;
    P.boost = Math.max(0, P.boost - dt * 4.5);

    if (P.crash > 0) {
      P.crash -= dt;
      target = 8;
      input = 0;
      if (Math.random() < 0.6) burst(P.x, P.y, P.s, 2, 2, P.v);
      if (P.crash <= 0) {
        P.safe = 1.6;
        burst(P.x, P.y, P.s, 45, 4, 4);
        if (!P.air) { P.vy = P.slopeV + 4; P.air = true; P.airT = 0; }
      }
    }
    P.steer = damp(P.steer, P.air ? input * 0.35 : input, P.air ? 3 : 8, dt);
    P.ang = damp(P.ang, P.steer * 0.78, P.air ? 2 : 6.5, dt);
    P.v += clamp(target - P.v, -16 * dt, 9.5 * dt);
    var brake = Math.abs(P.ang) * 0.16;
    var vs = P.v * mix(1, Math.cos(P.ang), 0.5) * (1 - brake * 0.4), vx = P.v * Math.sin(P.ang);
    var oldS = P.s;
    P.s += vs * dt;
    P.x += vx * dt;
    // Sidene skyver tilbake mot løypa
    var u = P.x - center(P.s), w = halfWidth(P.s);
    if (Math.abs(u) > w) P.x -= Math.sign(u) * (Math.abs(u) - w) * 0.9 * dt;
    if (Math.abs(u) > w + 13) P.x = center(P.s) + Math.sign(u) * (w + 13);

    var gr = ground(P.x, P.s);
    if (!P.air) {
      var hopped = P.hop > 0;
      P.hop = 0;
      var ny = P.y + P.vy * dt - G * dt * dt;
      if (hopped) {
        P.vy = Math.max(P.vy, P.slopeV) + 6.6;
        P.y += P.vy * dt;
        takeOff();
      } else if (ny > gr + 0.14) {
        P.y = ny;
        P.vy -= G * dt;
        takeOff();
      } else {
        var vy = clamp((gr - P.y) / dt, -P.v * 0.8, P.v * 0.62);
        P.vy = vy;
        P.slopeV = damp(P.slopeV, vy, 12, dt);
        P.y = gr;
      }
    } else {
      P.airT += dt;
      P.vy -= G * dt;
      P.y += P.vy * dt;
      if (P.trick) {
        P.trick.t += dt;
        if (P.trick.t >= TRICK_TIME) {
          P.chain.push(P.trick.def.name);
          P.trick = null;
          if (P.queue) { var q = P.queue; P.queue = null; doTrick(q); }
        }
      }
      if (P.y <= gr) {
        var e = 0.8, slopeVy = ((ground(P.x, P.s + e) - gr) / e) * vs, rel = slopeVy - P.vy;
        P.y = gr;
        P.vy = P.slopeV = slopeVy;
        if (P.crash > 0) P.air = false;
        else land(rel);
      }
    }
    placeChunks(P.s);

    // Kollisjoner og gaver
    chunks.forEach(function (c) {
      if (P.s < c.s0 - 6 || P.s > c.s0 + CL + 6) return;
      for (var i = 0; i < c.solids.length && P.crash <= 0; i++) {
        var o = c.solids[i];
        if (o.s < oldS - 2.5 || o.s > P.s + 2.5) continue;
        var ds = clamp(o.s, oldS, P.s) - o.s, dx = P.x - o.x, dist = Math.hypot(dx, ds);
        if (P.y > o.y + o.h) continue;
        if (dist < o.r + 0.32) {
          if (P.safe > 0) continue;
          P.x += (dx >= 0 ? 1 : -1) * (o.r + 0.8 - Math.abs(dx));
          crash(o.h > 2 ? "Rett i treet!" : "Au, en stein!");
        } else if (!o.near && !P.air && dist < o.r + 1.25 && P.s > o.s && P.v > 15) {
          o.near = true;
          if (Math.abs(P.x - center(P.s)) < w) {
            P.gap = Math.min(80, P.gap + 2);
            P.boost = Math.min(12, P.boost + 2);
            popup("Nære på!", "+2 m forsprang");
          }
        }
      }
      c.giftList.forEach(function (g) {
        if (g.taken || Math.abs(g.s - P.s) > 1.5 || Math.abs(g.x - P.x) > 1.45 || Math.abs(g.y - P.y - 0.9) > 1.9) return;
        g.taken = true;
        P.giftRun = P.giftT > 0 ? P.giftRun + 1 : 0;
        P.giftT = 1.2;
        stats.gifts++;
        P.gap = Math.min(80, P.gap + 1.5);
        P.boost = Math.min(12, P.boost + 1.2);
        sound.gift(P.giftRun);
        for (var k = 0; k < 10; k++) spray.add(g.x, g.y, -g.s, (Math.random() - 0.5) * 7, Math.random() * 5, -P.v * 0.8 + (Math.random() - 0.5) * 5, 0.16, 0.5);
      });
    });

    // Skredet tar innpå hele tiden og blir raskere utover
    var creep = 0.9 + Math.min(4.2, P.s / 800) + smooth(55, 80, P.gap) * 3;
    P.gap += (vs - (baseSpeed(P.s) + creep) * (P.s < 60 ? 0.6 : 1)) * dt;

    if (!P.air && P.crash <= 0) {
      var tq = Math.abs(P.steer), rate = (P.v / 26) * (0.25 + tq * 2.4);
      for (var j = 0; j < 4; j++) if (Math.random() < rate * dt * 36) {
        var sd = tq > 0.15 ? Math.sign(P.steer) : Math.random() < 0.5 ? -1 : 1;
        spray.add(P.x - sd * 0.25, P.y + 0.08, -P.s + 0.5 + Math.random() * 0.5, -sd * (1 + tq * 6 * Math.random()), 1 + Math.random() * 3.4 * (0.4 + tq), -P.v * 0.45, 0.16 + Math.random() * 0.3 * (0.5 + tq), 0.45 + Math.random() * 0.5);
      }
    }
    tracks.add(P.x, P.s, P.ang, !P.air && P.crash <= 0);

    if (P.gap <= 1.5) return caught();
    if (firstRun) tutorial();
  }

  function takeOff() {
    P.air = true;
    P.airT = 0;
    P.chain = [];
    drag.anchor();
    sound.jump();
  }

  var touch = window.matchMedia("(pointer: coarse)").matches;
  function tutorial() {
    if (playT < 3) hint(touch ? "Dra fingeren sideveis for å svinge" : "Sving med ← →");
    else if (P.air && !P.trick && !stats.tricks) hint(touch ? "Sveip i lufta for triks!" : "Trykk ↑ ↓ ← → for triks!");
    else if (playT > 5 && playT < 8.5) hint(touch ? "Sveip opp for å hoppe" : "Hopp med mellomrom");
    else if (playT > 14 && playT < 18) hint("Triks og gaver gir forsprang på skredet");
    else hint("");
    if (playT > 19) { firstRun = false; M.storageSet("alpint-sett", true); hint(""); }
  }

  function caught() {
    state = "caught";
    P.caught = 0;
    P.trick = null;
    hint("");
    elPop.classList.remove("vis");
    sound.crash();
    hud();
  }

  function gameOver() {
    state = "over";
    sound.set(0, 0, 0);
    var dist = Math.floor(P.s - 6), record = dist > best;
    if (record) {
      best = dist;
      M.storageSet("best:" + GAME, best);
      elBest.textContent = meters(best);
    }
    btnStart.textContent = "Spill igjen";
    elCover.hidden = false;
    elHud.hidden = true;
    btnPause.hidden = true;
    elWhite.classList.add("ton");
    elWhite.style.opacity = 0;
    M.showResult({
      game: GAME,
      score: dist,
      title: record ? "Ny personlig rekord!" : "Tatt av skredet!",
      text: "Du klarte " + stats.tricks + " triks og plukket " + stats.gifts + (stats.gifts === 1 ? " gave." : " gaver."),
      listEl: listEl,
      onAgain: function () { start(); },
    });
  }

  // ---------- Kamera ----------
  var camPos = new V3(), camLook = new V3(), wantPos = new V3(), wantLook = new V3(), camBlend = 0, fov = 62, camY = 0;
  function moveCamera(dt) {
    var tall = camera.aspect < 0.8, sp = clamp((P.v - 14) / 26, 0, 1);
    var px = P.x, pz = -P.s;
    if (state === "ready" || state === "over") {
      // Åpningsbildet: nissen forfra i halvprofil og sakte vandring
      var a = Math.sin(time * 0.13) * 0.35 + 0.42, R = tall ? 6.4 : 5.4;
      wantPos.set(px + Math.sin(a) * R, P.y + 1.15, pz + Math.cos(a) * R);
      wantPos.y = Math.max(wantPos.y, height(wantPos.x, -wantPos.z) + 0.7);
      wantLook.set(px - (tall ? 0 : 0.6), P.y + (tall ? 1.9 : 1.75), pz - 1);
      camPos.copy(wantPos);
      camLook.copy(wantLook);
      fov = 60;
    } else if (state === "caught") {
      wantPos.set(px + 3.5, 0, pz - 11);
      wantPos.y = Math.max(height(wantPos.x, -wantPos.z) + 2.2, P.y + 0.4);
      wantLook.set(px, P.y + 2.6, pz + 6);
      var k = 1 - Math.exp(-5 * dt);
      camPos.lerp(wantPos, k);
      camPos.y = Math.max(camPos.y, height(camPos.x, -camPos.z) + 1.5);
      camLook.lerp(wantLook, k);
      fov = damp(fov, 64, 4, dt);
    } else {
      // Start: se opp mot skredet, sving så rundt bak nissen
      camBlend = Math.min(1, camBlend + dt / 2.1);
      var b = smooth(0.12, 1, camBlend), th = (1 - b) * Math.PI * 0.94;
      var back = mix(6.5, (tall ? 7.6 : 6.6) + sp * 1.6, b), up = mix(1.6, tall ? 3.1 : 2.6, b);
      camY = P.air ? damp(camY, P.y, 7, dt) : damp(camY, P.y, 16, dt);
      if (Math.abs(camY - P.y) > 4) camY = P.y + Math.sign(camY - P.y) * 4;
      var cx = px - Math.sin(P.ang) * back * 0.45;
      wantPos.set(cx + Math.sin(th) * back, 0, pz + Math.cos(th) * back);
      wantPos.y = Math.max(camY + up + Math.cos(th) * back * 0.17, height(wantPos.x, -wantPos.z) + 1.3);
      wantLook.set(mix(px, px + Math.sin(P.ang) * 6, b), camY + mix(2.4, tall ? 1.35 : 1.5, b), pz + mix(6, -9, b));
      camPos.x = damp(camPos.x, wantPos.x, camBlend < 1 ? 14 : 9, dt);
      camPos.y = damp(camPos.y, wantPos.y, 20, dt);
      camPos.z = wantPos.z;
      camLook.x = damp(camLook.x, wantLook.x, 9, dt);
      camLook.y = damp(camLook.y, wantLook.y, 14, dt);
      camLook.z = wantLook.z;
      fov = damp(fov, (tall ? 68 : 60) + sp * 14 + P.boost * 0.5, 4, dt);
    }
    shake = Math.max(0, shake - dt * 1.7);
    var danger = state === "running" ? clamp(1 - P.gap / 30, 0, 1) : state === "caught" ? 1 : 0;
    var q = calm ? 0 : shake * shake * 0.5 + danger * 0.07;
    camera.position.set(camPos.x + Math.sin(time * 47) * q, camPos.y + Math.sin(time * 59 + 1) * q, camPos.z);
    camera.up.set(0, 1, 0);
    camera.lookAt(camLook);
    if (state === "running") camera.rotateZ(-P.steer * 0.06 * camBlend);
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // ---------- Tegn figuren ut fra tilstanden ----------
  var glowA = new THREE.Color(0x2bffa0), glowB = new THREE.Color(0x55c8ff), glowC = new THREE.Color(0xc46bff), headDir = new V3();
  function pose(dt) {
    var run = state === "running" || state === "paused" || state === "caught";
    var e = 0.9, sx = Math.sin(P.ang), cs = Math.cos(P.ang);
    var g1 = ground(P.x + sx * e, P.s + cs * e), g0 = ground(P.x - sx * e, P.s - cs * e), pitch;
    if (P.air) pitch = clamp(Math.atan2(P.vy, Math.max(P.v, 6)) * 0.55, -0.7, 0.4);
    else pitch = clamp(Math.atan2(g1 - g0, 2 * e), -0.7, 0.5);
    if (state === "ready" || state === "over") {
      P.ang = -1.15; // står på tvers av bakken
      pitch = Math.atan2(height(P.x - 0.82, P.s + 0.37) - height(P.x + 0.82, P.s - 0.37), 1.8);
    }
    skier.root.position.set(P.x, P.y, -P.s);
    skier.root.rotation.set(0, -P.ang, 0);
    skier.tilt.rotation.x = damp(skier.tilt.rotation.x, pitch, run ? 14 : 99, dt);
    skier.tilt.rotation.z = damp(skier.tilt.rotation.z, P.air ? 0 : -P.steer * 0.42, 9, dt);
    var tr = P.trick, k = tr ? smooth(0, 1, tr.t / TRICK_TIME) * Math.PI * 2 : 0;
    var rolling = P.crash > 0;
    skier.ball.visible = rolling;
    if (rolling) {
      skier.pivot.rotation.x -= dt * 11;
      skier.pivot.rotation.y = Math.sin(time * 5) * 0.4;
      skier.ball.scale.setScalar(clamp((1.25 - P.crash) * 5, 0.3, 1));
      skier.pivot.scale.setScalar(1);
    } else skier.pivot.rotation.set(tr && tr.def.axis === "x" ? k * tr.def.dir : 0, tr && tr.def.axis === "y" ? k * tr.def.dir : 0, 0);
    var sp = clamp(P.v / 30, 0, 1);
    skier.animate({
      crouch: state === "ready" || state === "over" ? 0.12 : P.air ? 0.35 : mix(0.4, 0.78, sp) + (P.boost > 4 ? 0.15 : 0) - Math.abs(P.steer) * 0.1,
      air: P.air ? 1 : 0, steer: state === "ready" ? 0 : P.steer, tuck: tr ? 1 : 0, speed: run ? sp : 0, wave: state === "ready",
    }, time, dt);
    // Hodelykt
    skier.root.updateMatrixWorld(true);
    skier.bulb.getWorldPosition(U.uHead.value);
    headDir.set(Math.sin(P.ang * 1.15), -0.36 + pitch * 0.25, -Math.cos(P.ang * 1.15)).normalize();
    U.uHeadDir.value.copy(headDir);
    U.uHeadOn.value = damp(U.uHeadOn.value, rolling || !run ? 0 : 1, 6, dt);
  }

  function ambience(dt) {
    U.uTime.value = time;
    // Fargen på lyset fra nordlyset skifter sakte
    var a = 0.5 + 0.5 * Math.sin(time * 0.11), b = 0.5 + 0.5 * Math.sin(time * 0.073 + 2);
    U.uGlow.value.copy(glowA).lerp(glowB, a * 0.6).lerp(glowC, b * 0.42);
    hemi.color.copy(U.uGlow.value).lerp(glowB, 0.35);
    hemi.intensity = 0.5 + 0.2 * Math.sin(time * 0.5) * Math.sin(time * 0.31);
    var tx = Math.round(P.x / 4) * 4, tz = -Math.round((P.s + 24) / 4) * 4, ty = Math.round(P.y / 4) * 4 - 6;
    moon.target.position.set(tx, ty, tz);
    moon.position.set(tx, ty, tz).addScaledVector(MOON, 130);
    // De nærmeste lyktene lyser opp snøen
    var all = [];
    chunks.forEach(function (c) { all = all.concat(c.lampPos); });
    var z = -P.s - 14;
    all.sort(function (p, q) { return Math.abs(p.z - z) - Math.abs(q.z - z); });
    for (var i = 0; i < LAMPS; i++) if (all[i]) U.uLamp.value[i].copy(all[i]);
    chunks.forEach(function (c) { c.spinGifts(time); });
    sky.position.copy(camera.position);
    mountains.position.set(camera.position.x * 0.85, camera.position.y - 6, camera.position.z);
    snowfall.material.uniforms.uCam.value.copy(camera.position);
    spray.update(dt);
    var show = state !== "ready" && state !== "over";
    avalanche.mesh.visible = show && (P.gap < 45 || camBlend < 1);
    if (avalanche.mesh.visible) avalanche.update(P.s - P.gap, time, mix(26, 9, smooth(10, 40, P.gap)));
    final.uniforms.uDanger.value = damp(final.uniforms.uDanger.value, state === "running" && camBlend > 0.8 ? clamp(1 - (P.gap - 4) / 24, 0, 1) : 0, 4, dt);
    final.uniforms.uSpeed.value = state === "running" && !calm ? clamp((P.v - 20) / 18, 0, 1) * 0.9 : 0;
  }

  // ---------- Hovedløkke ----------
  var last = 0, raf = 0, onScreen = true, slow = 0, seen = 0;
  function tick(dt) {
    time += dt;
    if (state === "running") {
      // Faste små steg gir lik fysikk på alle maskiner
      var n = Math.max(1, Math.ceil(dt / 0.0125));
      for (var i = 0; i < n && state === "running"; i++) update(dt / n);
      hud();
      sound.set(clamp(P.v / 34, 0, 1), P.air || P.crash > 0 ? 0 : Math.abs(P.steer) * clamp(P.v / 25, 0, 1), clamp(1 - P.gap / 65, 0, 1));
    } else if (state === "caught") {
      P.caught += dt;
      P.v = damp(P.v, 7, 2, dt);
      P.s += P.v * dt * 0.6;
      P.air = false;
      P.y = ground(P.x, P.s);
      P.gap -= 14 * dt;
      elWhite.style.opacity = smooth(0.85, 1.6, P.caught);
      if (P.caught > 1.8) gameOver();
    }
    pose(dt);
    moveCamera(dt);
    ambience(dt);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    var raw = (now - last) / 1000, dt = Math.min(0.05, raw);
    last = now;
    if (!onScreen || document.hidden || state === "paused") return;
    resize();
    if (!rt.main) return;
    tick(dt);
    render();
    // Senk oppløsningen hvis maskinen ikke henger med
    if (state === "running" && raw < 0.25) {
      slow += raw;
      if (++seen >= 60) {
        if (slow / seen > 0.0215 && quality > 0.5) quality = Math.max(0.5, quality - 0.15);
        slow = seen = 0;
      }
    }
  }

  // ---------- Start, pause og fullskjerm ----------
  var small = window.matchMedia("(max-width: 820px), (max-height: 500px)");
  function full(on) {
    stage.classList.toggle("full", on);
    document.documentElement.classList.toggle("alp-las", on);
    btnFull.textContent = on ? "✕" : "⛶";
    btnFull.setAttribute("aria-label", on ? "Lukk fullskjerm" : "Fullskjerm");
  }
  function start() {
    sound.init();
    if (state === "paused") {
      state = "running";
    } else if (state !== "running") {
      if (state === "over" || P.s > 6) reset();
      P.ang = 0;
      P.v = 9;
      state = "running";
    }
    if (touch && small.matches) full(true);
    drag.anchor();
    elCover.hidden = true;
    elHud.hidden = btnPause.hidden = false;
    elWhite.classList.remove("ton");
    last = performance.now();
    slow = seen = 0;
  }
  function pause() {
    if (state !== "running") return;
    state = "paused";
    sound.sleep();
    btnStart.textContent = "Fortsett";
    elCover.hidden = false;
    btnPause.hidden = true;
  }
  btnStart.addEventListener("click", function () { start(); btnStart.blur(); });
  btnPause.addEventListener("click", pause);
  btnSound.addEventListener("click", function () { sound.toggle(); btnSound.blur(); });
  btnFull.addEventListener("click", function () {
    var on = !stage.classList.contains("full");
    if (!on) pause();
    full(on);
    btnFull.blur();
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden) { pause(); sound.sleep(); } });
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { onScreen = e[e.length - 1].isIntersecting; }).observe(stage);

  // ---------- Styring ----------
  var keys = {};
  function keySteer() { return (keys.right ? 1 : 0) - (keys.left ? 1 : 0); }
  var drag = {
    id: null, x0: 0, x: 0, y: 0, steer: 0, hist: [],
    anchor: function () { this.x0 = this.x; this.steer = 0; this.hist = []; },
  };
  canvas.addEventListener("pointerdown", function (e) {
    if (state !== "running" || drag.id !== null) return;
    e.preventDefault();
    drag.id = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ikke støttet */ }
    drag.x0 = drag.x = e.clientX;
    drag.y = e.clientY;
    drag.steer = 0;
    drag.hist = [[e.timeStamp, e.clientX, e.clientY]];
  });
  canvas.addEventListener("pointermove", function (e) {
    if (e.pointerId !== drag.id) return;
    e.preventDefault();
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.hist.push([e.timeStamp, e.clientX, e.clientY]);
    while (drag.hist.length > 1 && e.timeStamp - drag.hist[0][0] > 160) drag.hist.shift();
    var dx = drag.x - drag.hist[0][1], dy = drag.y - drag.hist[0][2], ax = Math.abs(dx), ay = Math.abs(dy);
    if (P.air) {
      if (Math.max(ax, ay) > 30) {
        doTrick(ax > ay ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down");
        drag.anchor();
      }
      return;
    }
    if (dy < -34 && ay > ax * 1.4) {
      hop();
      drag.hist = [];
      return;
    }
    var reach = 58;
    // Ankeret følger med når fingeren går lenger enn full sving, så det er raskt å snu
    if (drag.x - drag.x0 > reach) drag.x0 = drag.x - reach;
    if (drag.x - drag.x0 < -reach) drag.x0 = drag.x + reach;
    var v = (drag.x - drag.x0) / reach;
    drag.steer = Math.sign(v) * Math.pow(Math.abs(v), 1.15);
  });
  ["pointerup", "pointercancel"].forEach(function (n) {
    canvas.addEventListener(n, function (e) {
      if (e.pointerId !== drag.id) return;
      drag.id = null;
      drag.steer = 0;
    });
  });
  // iPhone: ikke rull eller zoom siden mens man spiller
  stage.addEventListener("touchmove", function (e) { if (stage.classList.contains("full") || state === "running") e.preventDefault(); }, { passive: false });
  stage.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  var KEY = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down" };
  document.addEventListener("keydown", function (e) {
    if (document.querySelector("dialog[open]")) return;
    if (e.key === "Escape" || e.key === "p" || e.key === "P") { state === "paused" ? start() : pause(); return; }
    if ((e.key === " " || e.key === "Enter") && state !== "running" && state !== "caught") {
      if (e.target.closest && e.target.closest("a,button")) return;
      e.preventDefault();
      if (!e.repeat) start();
      return;
    }
    if (state !== "running") return;
    if (e.key === " ") { e.preventDefault(); if (!e.repeat) hop(); return; }
    var k = KEY[e.key];
    if (!k) return;
    e.preventDefault();
    if (e.repeat) return;
    if (P.air && P.crash <= 0) doTrick(k);
    else if (k === "up") hop();
    if (k === "left" || k === "right") keys[k] = true;
  });
  document.addEventListener("keyup", function (e) { var k = KEY[e.key]; if (k) keys[k] = false; });
  window.addEventListener("blur", function () { keys = {}; });

  reset();
  raf = requestAnimationFrame(frame);
})();
