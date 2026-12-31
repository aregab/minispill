/*
 * Utfor: realistisk utforrenn på tid i 3D. Løypa ligger i js/spill/utfor/bane.js, løperen i loper.js og fjellet i verden.js.
 * spill/utfor.html?debug stopper bildeløkka og gir window.utforDebug, så spillet kan kjøres trinn for trinn (har autopilot).
 */
(function () {
  "use strict";
  var M = window.Minispill;
  var GAME = "utfor", U = window.Utfor, B = U.bane, THREE = window.THREE;
  var clamp = U.clamp, mix = U.mix, smooth = U.smooth, V3 = THREE.Vector3;
  var debug = /[?&]debug/.test(location.search);
  function damp(a, b, rate, dt) { return a + (b - a) * (1 - Math.exp(-rate * dt)); }

  var $ = function (id) { return document.getElementById(id); };
  var stage = $("scene"), canvas = $("brett"), elHud = $("hud"), elTime = $("tid"), elSpeed = $("fart"), elSplit = $("mellomtid"), elPart = $("parti");
  var elPop = $("popup"), elHint = $("hint"), elCover = $("cover"), elBlack = $("svart"), elProg = $("framdrift");
  var btnStart = $("start"), btnPause = $("pause"), btnSound = $("lyd"), btnFull = $("full"), btnAgain = $("omstart"), listEl = $("hs-list");
  var best = M.storageGet("best:" + GAME, 0), bestSplits = M.storageGet("utfor-mellomtider", null);
  function clock(ms) { return M.Highscore.format(GAME, ms); }
  function showBest() { $("beste").textContent = best ? clock(best) : "–"; }
  showBest();
  M.renderList(listEl, GAME);

  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: "high-performance" });
  } catch (e) {
    elCover.innerHTML = "<p>Dette spillet trenger 3D-grafikk (WebGL), og det får vi ikke til i denne nettleseren. Prøv en nyere nettleser.</p>";
    return;
  }
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  var hasFloat = !!renderer.extensions.get("EXT_color_buffer_float") || !!renderer.extensions.get("EXT_color_buffer_half_float");
  var HDR = hasFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

  var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.2, 14000);
  var world = U.lagVerden(scene, renderer), uTime = world.uTime;

  // ---------- Løperen ----------
  var env = (function () { // omgivelser som speiles i hjelm, briller og drakt
    var s = new THREE.Scene(), sky = new THREE.Mesh(world.sky.geometry, world.sky.material);
    s.add(sky, new THREE.Mesh(new THREE.CircleGeometry(8000, 24).rotateX(-Math.PI / 2).translate(0, -300, 0), new THREE.MeshBasicMaterial({ color: 0x9db6da })));
    var g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0, 1, 20000).texture;
    return t;
  })();
  function mat(color, rough, metal) { return new THREE.MeshStandardMaterial({ color: color, roughness: rough, metalness: metal || 0, envMap: env, envMapIntensity: 0.75 }); }
  function canvasTex(w, h, draw) {
    var c = document.createElement("canvas");
    c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  var bib = canvasTex(256, 256, function (g) {
    g.clearRect(0, 0, 256, 256);
    g.textAlign = "center";
    g.fillStyle = "#fff";
    g.font = "900 34px system-ui, Arial, sans-serif";
    g.fillText("UTFOR", 128, 52);
    g.font = "italic 900 176px system-ui, Arial, sans-serif";
    g.fillText("7", 122, 210);
  });
  var suit = mat(0xffffff, 0.42);
  suit.side = THREE.DoubleSide;
  suit.onBeforeCompile = function (sh) {
    sh.uniforms.uBib = { value: bib };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest, vRestN;").replace("#include <begin_vertex>", "#include <begin_vertex>\n vRest = position; vRestN = normal;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest, vRestN; uniform sampler2D uBib;\nfloat band(float x, float w){ float a = fwidth(x)+1e-4; return clamp((w-abs(x))/a+0.5,0.0,1.0); }\nfloat over(float x){ float a = fwidth(x)+1e-4; return clamp(x/a+0.5,0.0,1.0); }")
      .replace("#include <color_fragment>", [
        "vec3 p = vRest; float ax = abs(p.x);",
        "vec3 navy = vec3(0.010,0.022,0.085), red = vec3(0.70,0.012,0.030), white = vec3(0.86,0.89,0.94), sky = vec3(0.03,0.22,0.72);",
        "vec3 c = navy;",
        // Skrå felter over ryggen, røde armer og striper langs beina
        "float w = p.y - 1.19 + p.x*0.62 + sin(p.x*9.0)*0.012;",
        "float torso = step(p.y,1.62)*step(0.86,p.y);",
        "c = mix(c, red, over(-w+0.0)*over(p.y-0.93)); c = mix(c, white, band(w-0.012,0.016)*torso); c = mix(c, sky, band(w-0.05,0.012)*torso);",
        "float arm = over(ax-0.215)*over(p.y-0.93); c = mix(c, red, arm); c = mix(c, white, band(ax-0.225,0.009)*over(p.y-1.0)); c = mix(c, navy, over(ax-0.47)*over(p.y-0.93)); c = mix(c, white, band(ax-0.47,0.008)*over(p.y-0.93));",
        "float leg = over(0.93-p.y); float outer = ax-0.150-0.02*sin(p.y*7.0); c = mix(c, red, leg*over(outer)); c = mix(c, white, leg*band(outer,0.007));",
        "c = mix(c, sky, leg*band(p.y-0.60-p.x*0.0,0.012)); c = mix(c, white, leg*band(p.y-0.635,0.007));",
        "vec4 b = texture2D(uBib, vec2(p.x/0.27+0.5,(p.y-1.225)/0.25)); vec2 q = abs(vec2(p.x/0.27,(p.y-1.35)/0.25)); c = mix(c, b.rgb, b.a*step(max(q.x,q.y),0.5)*step(0.1,vRestN.z));",
        // Søm og stoff
        "c *= 1.0-0.5*band(ax-0.128,0.0025)*step(0.95,p.y)*step(0.0,vRestN.z); c *= 0.93+0.07*sin(p.x*900.0)*sin(p.y*900.0)*exp(-length(fwidth(p))*300.0);",
        "diffuseColor.rgb = c;",
      ].join("\n"));
  };
  var helmet = mat(0xf4f6fa, 0.16);
  helmet.onBeforeCompile = function (sh) {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\n vRest = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;\nfloat band(float x, float w){ float a = fwidth(x)+1e-4; return clamp((w-abs(x))/a+0.5,0.0,1.0); }")
      .replace("#include <color_fragment>", "vec3 p = vRest; vec3 c = vec3(0.70,0.012,0.03); c = mix(c, vec3(0.9), band(p.x,0.034)); c = mix(c, vec3(0.012,0.025,0.10), band(p.x,0.017)); c = mix(c, vec3(0.012,0.025,0.10), band(p.y+0.12,0.055)); diffuseColor.rgb = c;");
  };
  var skiTop = canvasTex(64, 1024, function (g, w, h) {
    g.fillStyle = "#1b49b8"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#c8102e"; g.fillRect(0, 0, w, 210); g.fillRect(0, h - 130, w, 130);
    g.fillStyle = "#0c1a45"; g.fillRect(0, 210, w, 18); g.fillRect(0, h - 146, w, 16);
    g.save();
    g.translate(w / 2, 420); g.rotate(-Math.PI / 2);
    g.font = "italic 900 46px system-ui, Arial"; g.textAlign = "center"; g.fillStyle = "#fff"; g.fillText("UTFOR 218", 0, 16);
    g.restore();
  });
  var skiMat = mat(0xffffff, 0.28);
  skiMat.map = skiTop;
  var skier = U.lagLoper({
    suit: suit, helmet: helmet, skin: mat(0xd99a76, 0.6), lens: mat(0xff9a2e, 0.06, 0.85), strap: mat(0xf2b81e, 0.5), dark: mat(0x14171d, 0.5),
    boot: mat(0xf1f3f6, 0.25), bind: mat(0xc8102e, 0.35), ski: skiMat, glove: mat(0x16181e, 0.7), pole: mat(0x2f3640, 0.35, 0.5),
  });
  scene.add(skier.root);

  // ---------- Snøsprut ----------
  var uPx = { value: 800 };
  var spray = (function () {
    var n = 900, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), dat = new Float32Array(n * 2), vel = new Float32Array(n * 3), life = new Float32Array(n), max = new Float32Array(n), size = new Float32Array(n), next = 0;
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aD", new THREE.BufferAttribute(dat, 2));
    var m = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uPx: uPx, uNoise: { value: world.noise } },
      vertexShader: "attribute vec2 aD; uniform float uPx; varying float vA, vR; void main(){ vec4 mv = viewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = min(uPx*aD.x/max(-mv.z,0.2), uPx*0.4); vA = aD.y*smoothstep(0.5,2.6,-mv.z); vR = fract(position.x*7.13); }",
      fragmentShader: "varying float vA, vR; uniform sampler2D uNoise; void main(){ vec2 q = gl_PointCoord-0.5; float d = length(q)*2.0; float t = texture2D(uNoise, gl_PointCoord*0.045+vR).r; float a = smoothstep(1.0,0.1,d+(t-0.5)*0.9); vec3 c = mix(vec3(0.55,0.68,0.92), vec3(1.15,1.08,0.98), clamp(0.5+q.x*0.9-q.y*0.5+(t-0.5)*0.5,0.0,1.0)); gl_FragColor = vec4(c, a*vA); }",
    }));
    m.frustumCulled = false;
    m.renderOrder = 4;
    scene.add(m);
    return {
      add: function (x, y, z, vx, vy, vz, sz, t) {
        var i = next;
        next = (next + 1) % n;
        pos.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3);
        life[i] = max[i] = t; size[i] = sz;
      },
      update: function (dt) {
        for (var i = 0; i < n; i++) {
          if (life[i] <= 0) { dat[i * 2 + 1] = 0; continue; }
          life[i] -= dt;
          var k = Math.max(0, life[i] / max[i]), dr = Math.exp(-2.1 * dt);
          vel[i * 3] *= dr; vel[i * 3 + 2] *= dr; vel[i * 3 + 1] = vel[i * 3 + 1] * dr - 4.5 * dt;
          for (var j = 0; j < 3; j++) pos[i * 3 + j] += vel[i * 3 + j] * dt;
          dat[i * 2] = size[i] * (1 + (1 - k) * 3);
          dat[i * 2 + 1] = k * k * 0.5;
        }
        g.attributes.position.needsUpdate = g.attributes.aD.needsUpdate = true;
      },
      clear: function () { life.fill(0); },
    };
  })();
  function burst(n, power, fwd) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.28, p = power * (0.4 + Math.random());
      spray.add(P.x + Math.cos(a) * 0.5, P.y + 0.15, -P.d + Math.sin(a) * 0.5, Math.cos(a) * p + Math.sin(P.psi) * fwd, p * (0.4 + Math.random()), Math.sin(a) * p - fwd, 0.2 + Math.random() * 0.4, 0.5 + Math.random() * 0.8);
    }
  }

  // ---------- Skispor ----------
  var tracks = (function () {
    var n = 260, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 12), al = new Float32Array(n * 4), idx = [], head = 0, last = null;
    for (var i = 0; i < n; i++) for (var k = 0; k < 2; k++) { var a = i * 4 + k * 2, b = ((i + 1) % n) * 4 + k * 2; idx.push(a, a + 1, b + 1, a, b + 1, b); }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aA", new THREE.BufferAttribute(al, 1));
    g.setIndex(idx);
    var m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      vertexShader: "attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }",
      fragmentShader: "varying float vA; void main(){ gl_FragColor = vec4(0.16,0.26,0.46,vA*0.4); }",
    }));
    m.frustumCulled = false;
    m.renderOrder = 1;
    scene.add(m);
    return {
      add: function (x, d, ang, wide, on) {
        if (last && Math.hypot(last[0] - x, last[1] - d) < 0.6) return;
        last = [x, d];
        var c = Math.cos(ang), s = Math.sin(ang), e, i;
        for (var k = 0; k < 2; k++) for (e = 0; e < 2; e++) {
          var off = (k ? 0.19 : -0.19) + (e ? wide : -wide), px = x + off * c, pd = d - off * s;
          i = head * 4 + k * 2 + e;
          pos.set([px, B.height(px, pd) + 0.04, -pd], i * 3);
          al[i] = on ? 1 : 0;
        }
        var nx = (head + 1) % n;
        for (i = 0; i < 4; i++) { al[nx * 4 + i] = 0; for (e = 0; e < 3; e++) pos[(nx * 4 + i) * 3 + e] = pos[(head * 4 + i) * 3 + e]; }
        head = nx;
        g.attributes.position.needsUpdate = g.attributes.aA.needsUpdate = true;
      },
      clear: function () { al.fill(0); last = null; g.attributes.aA.needsUpdate = true; },
    };
  })();

  // ---------- Etterbehandling ----------
  var quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  quadScene.add(quad);
  function pass(fs, uniforms, extra) {
    return new THREE.ShaderMaterial(Object.assign({ vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0); }", fragmentShader: fs, uniforms: uniforms, depthTest: false, depthWrite: false }, extra));
  }
  function drawPass(m, target) { quad.material = m; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); }
  function tp() { return { tex: { value: null }, px: { value: new THREE.Vector2() } }; }
  var HEAD = "varying vec2 vUv; uniform sampler2D tex; uniform vec2 px; ";
  var bright = pass(HEAD + "void main(){ vec3 c = (texture2D(tex,vUv+px*vec2(-1.0,-1.0)).rgb+texture2D(tex,vUv+px*vec2(1.0,-1.0)).rgb+texture2D(tex,vUv+px*vec2(-1.0,1.0)).rgb+texture2D(tex,vUv+px).rgb)*0.25; c = min(c,vec3(8.0)); float l = max(c.r,max(c.g,c.b)); gl_FragColor = vec4(c*smoothstep(1.25,2.4,l),1.0); }", tp());
  var blurDown = pass(HEAD + "void main(){ vec3 c = texture2D(tex,vUv).rgb*4.0; c += texture2D(tex,vUv+px).rgb+texture2D(tex,vUv-px).rgb+texture2D(tex,vUv+vec2(px.x,-px.y)).rgb+texture2D(tex,vUv+vec2(-px.x,px.y)).rgb; gl_FragColor = vec4(c/8.0,1.0); }", tp());
  var blurUp = pass(HEAD + "void main(){ vec3 c = texture2D(tex,vUv+vec2(-2.0*px.x,0.0)).rgb+texture2D(tex,vUv+vec2(2.0*px.x,0.0)).rgb+texture2D(tex,vUv+vec2(0.0,2.0*px.y)).rgb+texture2D(tex,vUv-vec2(0.0,2.0*px.y)).rgb; c += 2.0*(texture2D(tex,vUv+px).rgb+texture2D(tex,vUv-px).rgb+texture2D(tex,vUv+vec2(px.x,-px.y)).rgb+texture2D(tex,vUv+vec2(-px.x,px.y)).rgb); gl_FragColor = vec4(c/12.0*0.85,1.0); }", tp(), { blending: THREE.AdditiveBlending, transparent: true });
  var final = pass([
    "varying vec2 vUv; uniform sampler2D tex, bloom; uniform float uSpeed, uAspect;",
    "vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }",
    "void main(){ vec2 q = vUv-vec2(0.5,0.44); float r = length(q*vec2(min(uAspect,1.0)*0.5+0.5,1.0));",
    // Fartsuskarphet ute i kantene
    " vec3 c; if (uSpeed > 0.02) { c = vec3(0.0); float k = uSpeed*0.024*smoothstep(0.24,0.75,r); for (int i=0;i<7;i++) c += texture2D(tex, vUv-q*k*float(i)/6.0).rgb; c /= 7.0; } else c = texture2D(tex,vUv).rgb;",
    " c += texture2D(bloom,vUv).rgb*0.28;",
    " c = aces(c*0.70); c = pow(c,vec3(1.0/2.2)); float l = dot(c,vec3(0.3,0.59,0.11)); c = mix(vec3(l),c,1.10); c = mix(c, c*c*(3.0-2.0*c), 0.22);",
    " c *= 1.0-0.22*smoothstep(0.42,0.95,r); c += (fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5)/220.0;",
    " gl_FragColor = vec4(c,1.0); }",
  ].join("\n"), { tex: { value: null }, bloom: { value: null }, uSpeed: { value: 0 }, uAspect: { value: 1 } });

  var rt = {}, quality = 1, sizeKey = "";
  function resize() {
    var w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2) * quality, key = w + "x" + h + "@" + dpr;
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
    uPx.value = H;
  }
  function render() {
    renderer.setRenderTarget(rt.main);
    renderer.render(scene, camera);
    function step(m, src, dst) { m.uniforms.tex.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); drawPass(m, dst); }
    var m = rt.mips, i;
    step(bright, rt.main, m[0]);
    for (i = 1; i < m.length; i++) step(blurDown, m[i - 1], m[i]);
    renderer.autoClear = false;
    for (i = m.length - 1; i > 0; i--) step(blurUp, m[i], m[i - 1]);
    renderer.autoClear = true;
    final.uniforms.tex.value = rt.main.texture;
    final.uniforms.bloom.value = m[0].texture;
    drawPass(final, null);
  }

  // ---------- Lyd ----------
  var sound = (function () {
    var ctx, master, wind, edge, crowd, on = M.storageGet("utfor-lyd", true), bell = 0;
    function noise(type, freq, q) {
      var len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = buf; src.loop = true;
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(master); src.start();
      return { f: f, g: g };
    }
    function tone(freq, at, len, vol, type, to) {
      if (!ctx) return;
      var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + len + 0.05);
    }
    function label() { btnSound.textContent = on ? "🔊" : "🔇"; btnSound.setAttribute("aria-label", on ? "Slå av lyd" : "Slå på lyd"); }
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
          wind = noise("bandpass", 500, 0.5);
          edge = noise("bandpass", 3400, 0.5);
          crowd = noise("bandpass", 900, 0.7);
        }
        if (ctx.state !== "running") ctx.resume();
      },
      toggle: function () { on = !on; M.storageSet("utfor-lyd", on); if (master) master.gain.value = on ? 0.8 : 0; label(); },
      set: function (speed, scrape, near, dt) {
        if (!ctx) return;
        var t = ctx.currentTime;
        wind.g.gain.setTargetAtTime(speed * speed * 0.34, t, 0.12);
        wind.f.frequency.setTargetAtTime(260 + speed * 950, t, 0.12);
        edge.g.gain.setTargetAtTime(scrape * 0.16, t, 0.04);
        crowd.g.gain.setTargetAtTime(near * 0.12, t, 0.3);
        // Kubjeller fra publikum
        bell -= dt;
        if (near > 0.15 && bell <= 0) {
          bell = 0.04 + Math.random() * 0.13;
          var f = 520 + Math.random() * 500;
          tone(f, 0, 0.16, 0.035 * near, "square");
          tone(f * 1.51, 0, 0.12, 0.028 * near, "square");
        }
      },
      beep: function (go) { tone(go ? 1320 : 880, 0, go ? 0.6 : 0.16, 0.22, "square"); },
      land: function (k) { tone(110, 0, 0.25, 0.2 + 0.4 * k, "triangle", 38); },
      flag: function () { tone(300, 0, 0.09, 0.3, "square", 90); },
      crash: function () { tone(150, 0, 0.45, 0.45, "triangle", 38); tone(90, 0.12, 0.5, 0.35, "sine", 30); },
      split: function (good) { tone(good ? 880 : 520, 0, 0.18, 0.1, "triangle"); tone(good ? 1175 : 415, 0.12, 0.3, 0.1, "triangle"); },
      sleep: function () { if (ctx && ctx.state === "running") ctx.suspend(); },
    };
  })();

  // ---------- Tilstand ----------
  var G = 9.81, state = "ready"; // ready, countdown, running, paused, finished, over
  var P, time = 0, shake = 0, count = 0, before = "running", firstRun = !M.storageGet("utfor-sett-2", false), black = 0;
  function reset() {
    P = { x: 0, d: 0.9, y: B.height(0, 0.9), v: 0, vy: 0, psi: 0, steer: 0, lean: 0, air: false, airT: 0, crash: 0, spin: 0, t: 0, pen: 0, gate: 0, missed: 0, split: 0, splits: [], part: -1, scrape: 0, maxV: 0, comp: 0, sy: 0, finT: 0, net: 0, jump: 0, grade: 0 };
    spray.clear();
    tracks.clear();
    world.resetGates();
    black = 0;
    shake = 0;
    camInit = true;
    elSplit.className = "utf-split";
    elPart.classList.remove("vis");
    hud();
  }

  var popTimer, splitTimer, partTimer;
  function popup(text, sub, cls) {
    elPop.className = "utf-popup " + (cls || "");
    elPop.textContent = "";
    var b = document.createElement("b");
    b.textContent = text;
    elPop.appendChild(b);
    if (sub) { var s = document.createElement("span"); s.textContent = sub; elPop.appendChild(s); }
    void elPop.offsetWidth;
    elPop.classList.add("vis");
    clearTimeout(popTimer);
    popTimer = setTimeout(function () { elPop.classList.remove("vis"); }, 1500);
  }
  function sides(on) { sideL.classList.toggle("vis", on); sideR.classList.toggle("vis", on); }
  function hint(t) { if (t) elHint.textContent = t; elHint.classList.toggle("vis", !!t); }
  function total() { return state === "finished" ? P.time : Math.round((P.t + P.pen) * 1000); }
  function hud() {
    elTime.textContent = clock(total());
    elSpeed.textContent = Math.round(P.v * 3.6);
    elProg.style.transform = "scaleX(" + clamp(P.d / B.finish, 0, 1) + ")";
  }
  function showSplit(i) {
    var t = total(), ref = bestSplits && bestSplits[i];
    P.splits[i] = t;
    var df = ref ? (t - ref) / 1000 : 0;
    elSplit.textContent = "";
    var a = document.createElement("span"), b = document.createElement("b");
    a.textContent = i < B.splits.length ? "Mellomtid " + (i + 1) + "  " + clock(t) : "Mål  " + clock(t);
    b.textContent = ref ? (df < 0 ? "−" : "+") + Math.abs(df).toFixed(2).replace(".", ",") : "";
    elSplit.appendChild(a);
    elSplit.appendChild(b);
    elSplit.className = "utf-split vis" + (ref ? (df <= 0 ? " foran" : " bak") : "");
    sound.split(!ref || df <= 0);
    clearTimeout(splitTimer);
    splitTimer = setTimeout(function () { elSplit.classList.remove("vis"); }, 3200);
  }

  function crash(text) {
    if (P.crash > 0) return;
    P.crash = 2.5;
    P.air = false;
    P.steer = 0;
    P.spin = Math.random() < 0.5 ? -1 : 1;
    shake = 1;
    sound.crash();
    burst(80, 5, P.v * 0.6);
    popup(text, "", "bak");
    if (navigator.vibrate) navigator.vibrate(90);
  }

  function update(dt) {
    var running = state === "running", inp = running ? input() : { x: 0, brake: 1 };
    if (running) P.t += dt;
    P.jump = Math.max(0, P.jump - dt);

    if (P.crash > 0) {
      // Sklir på siden mot nettet
      P.crash -= dt;
      P.v = Math.max(3, P.v - (P.v > 20 ? 17 : 11) * dt);
      if (Math.random() < 0.7) burst(2, 2, P.v * 0.7);
      black = smooth(0.45, 0.05, P.crash);
      if (P.crash <= 0) {
        P.d += 4;
        P.x = B.toX(clamp(B.line(P.d), -8, 8), P.d);
        P.psi = Math.atan(B.lateral(P.d));
        P.v = 11;
        P.vy = 0;
        P.y = B.height(P.x, P.d);
        P.lean = P.steer = 0;
        P.air = false;
        tracks.clear();
        spray.clear();
        camInit = true;
      }
    } else black = Math.max(0, black - dt * 3);

    P.steer = damp(P.steer, inp.x, fingers.length ? 6.5 : 9, dt); // mykere inn i svingen med finger enn med taster
    var s = P.crash > 0 ? 0 : P.steer, as = Math.abs(s), course = Math.atan(B.lateral(P.d));
    var e = 1.2, sx = Math.sin(P.psi), cs = Math.cos(P.psi), h0 = B.height(P.x, P.d);
    var grade = (B.height(P.x + sx * e, P.d + cs * e) - B.height(P.x - sx * e, P.d - cs * e)) / (2 * e), ca = 1 / Math.sqrt(1 + grade * grade);
    P.grade = damp(P.grade, grade, 10, dt);
    var tuck = 1 - smooth(0.12, 0.6, as), acc = 0, scrape = 0, lat = 0;

    if (!P.air) {
      // Svingradien begrenses av hvor hardt kantene griper
      var kMax = Math.min(0.055, 12.6 / Math.max(P.v * P.v, 60)), kap = s * kMax;
      lat = kap * P.v * P.v;
      P.psi += kap * P.v * dt;
      if (as < 0.2 && P.crash <= 0) P.psi += clamp(course - P.psi, -0.3, 0.3) * 0.55 * dt; // skiene søker nedover løypa
      acc = -G * grade * ca - 0.028 * G * ca - mix(0.0044, 0.00212, tuck) * P.v * P.v - Math.abs(lat) * 0.055;
      var skid = smooth(0.72, 1, as) * smooth(12, 24, P.v);
      acc -= skid * 2.6 + inp.brake * (state === "finished" ? 9 : 7);
      scrape = clamp(as * 0.7 + skid * 0.6 + inp.brake * 0.8, 0, 1) * smooth(4, 18, P.v);
      if (P.d < 24 && P.v < 9 && running) acc += 4.5; // staker ut fra start
    } else acc = -0.0016 * P.v * P.v;
    if (P.crash <= 0) P.v = Math.max(0, P.v + acc * dt);
    P.scrape = damp(P.scrape, scrape, 12, dt);
    P.lean = damp(P.lean, P.air ? s * 0.12 : Math.atan(lat / G) * 1.02, P.air ? 4 : 8, dt);
    P.maxV = Math.max(P.maxV, P.v);

    var vh = P.v * (P.air ? 1 : ca), oldD = P.d;
    P.d += Math.cos(P.psi) * vh * dt;
    P.x += Math.sin(P.psi) * vh * dt;

    // Hopp: løperen forlater bakken når den faller raskere enn tyngden
    var gr = B.height(P.x, P.d);
    if (!P.air) {
      var ny = P.y + P.vy * dt - G * dt * dt;
      if (ny > gr + 0.035 && P.v > 9 && P.crash <= 0) {
        P.air = true;
        P.airT = 0;
        P.vy -= G * dt;
        P.y = ny;
        P.jumpD = P.d;
        if (P.jump > 0) { P.vy -= 1.9; P.pressed = true; } else P.pressed = false; // trykket hoppet: lavere og raskere
      } else {
        var vy = clamp((gr - P.y) / dt, -40, 12);
        P.comp = damp(P.comp, clamp((vy - P.vy) / dt / 30, -0.4, 1), 6, dt);
        P.vy = damp(P.vy, vy, 60, dt);
        P.y = gr;
      }
    } else {
      P.airT += dt;
      P.vy -= G * dt;
      P.y += P.vy * dt;
      if (P.y <= gr) {
        var ground = grade * vh, hit = ground - P.vy, len = P.d - P.jumpD;
        P.y = gr;
        P.vy = ground;
        P.air = false;
        if (P.airT > 0.3) {
          P.comp = clamp(hit / 9, 0, 1);
          shake = Math.max(shake, clamp(hit / 16, 0, 0.6));
          burst(Math.round(clamp(hit * 4, 4, 36)), clamp(hit * 0.35, 1, 4), P.v * 0.7);
          sound.land(clamp(hit / 10, 0, 1));
          if (hit > 13.5 || (hit > 5 && Math.abs(P.psi - course) > 0.75)) crash("Fall i landingen!");
          else if (len > 14) popup(Math.round(len) + " meter", P.pressed ? "Trykket hoppet fint!" : "", "foran");
        }
      }
    }

    // Sikkerhetsnettene
    var u = B.across(P.x, P.d), lim = B.half(P.d) - 0.25;
    P.net = Math.max(0, P.net - dt);
    if (Math.abs(u) > lim) {
      var side = Math.sign(u), into = P.v * Math.sin((P.psi - course) * side);
      P.x = B.toX(side * lim, P.d);
      if (P.crash > 0) { P.v *= Math.exp(-3 * dt); P.psi = course; }
      else if (into > 7.5) crash("Rett i nettet!");
      else {
        P.psi = course - side * 0.05;
        P.v = Math.max(5, P.v - (into > 1 ? into * 0.9 : 0) - 9 * dt);
        if (P.net <= 0) { popup("Borti nettet", "Du mister fart", "bak"); shake = Math.max(shake, 0.35); sound.flag(); }
        P.net = 1;
      }
    }

    if (running) {
      // Porter
      var g = B.gates[P.gate];
      if (g && P.d >= g.d) {
        var gu = B.across(P.x, g.d), flags = world.gates[P.gate];
        P.gate++;
        var into = false;
        flags.forEach(function (f) {
          var off = Math.abs(gu - f.u);
          if (off > 0.85 || P.y > B.height(P.x, g.d) + 1.4) return;
          // Skulderen borti flagget er lov. Rett gjennom flagget teller som bom.
          if (off < 0.62) into = true;
          f.hit = 1;
          f.swing = 0;
          P.v *= into ? 0.93 : 0.975;
          sound.flag();
          shake = Math.max(shake, into ? 0.5 : 0.25);
        });
        // Skiene må passere mellom de to innerste stengene
        if (Math.abs(gu - g.u) > g.open && P.crash <= 0) {
          P.missed++;
          P.pen += 3;
          popup(into ? "Kjørte i porten" : "Bommet på porten", "+3 sekunder", "bak");
          sound.split(false);
        }
      }
      while (P.split < B.splits.length && P.d >= B.splits[P.split]) showSplit(P.split++);
      var part = -1;
      B.sections.forEach(function (q, i) { if (P.d >= q.d) part = i; });
      if (part !== P.part) {
        P.part = part;
        if (part > 0) {
          elPart.textContent = B.sections[part].name;
          elPart.classList.add("vis");
          clearTimeout(partTimer);
          partTimer = setTimeout(function () { elPart.classList.remove("vis"); }, 2600);
        }
      }
      if (P.d >= B.finish) {
        P.t -= (P.d - B.finish) / Math.max(1, vh * Math.cos(P.psi));
        P.time = total();
        world.show(!best || P.time < best ? "NY BESTETID" : "I MÅL", clock(P.time));
        P.crash = 0;
        black = 0;
        state = "finished";
        showSplit(B.splits.length);
        hint("");
        sides(false);
        release();
      } else if (firstRun) tutorial();
    }

    // Snøsprut fra stålkantene
    if (!P.air && P.crash <= 0 && P.v > 5) {
      var rate = (0.05 + P.scrape * 2.6) * (P.v / 28), sd = Math.sign(s) || 1;
      for (var j = 0; j < 5; j++) if (Math.random() < rate * dt * 40) {
        var f = Math.random(), back = 0.5 - Math.random() * 1.1, off = -sd * 0.22 * (as > 0.1 ? 1 : (Math.random() < 0.5 ? 1 : -1));
        spray.add(P.x + off * cs - sx * back, P.y + 0.05, -(P.d - off * sx - cs * back), -sd * cs * (0.6 + f * 6.5 * P.scrape) + sx * P.v * 0.55, 0.7 + f * 3.6 * (0.25 + P.scrape), -cs * P.v * 0.55, 0.1 + Math.random() * 0.26 * (0.5 + P.scrape), 0.35 + Math.random() * 0.55);
      }
    }
    tracks.add(P.x, P.d, P.psi, 0.035 + P.scrape * 0.07, !P.air && P.crash <= 0);
  }

  var touch = window.matchMedia("(pointer: coarse)").matches;
  function tutorial() {
    sides(touch && P.t < 9.5);
    if (P.t < 5) hint(touch ? "Hold på venstre eller høyre side for å svinge" : "Sving med ← →");
    else if (P.t < 9.5) hint(touch ? "Kjør mellom flaggene. Slipp for å stå i hockey." : "Kjør mellom flaggene. Rett fram i hockey er raskest.");
    else if (P.t > 22 && P.t < 27) hint("Små, tidlige svinger holder farten oppe");
    else hint("");
    if (P.t > 28) { firstRun = false; M.storageSet("utfor-sett-2", true); }
  }

  function over() {
    state = "over";
    var t = P.time, record = !best || t < best, old = best;
    if (record) {
      best = t;
      bestSplits = P.splits.slice();
      M.storageSet("best:" + GAME, best);
      M.storageSet("utfor-mellomtider", bestSplits);
      showBest();
    }
    btnStart.textContent = "Kjør igjen";
    elCover.hidden = false;
    elHud.hidden = btnPause.hidden = btnAgain.hidden = true;
    var diff = old && !record ? " Du var " + ((t - old) / 1000).toFixed(2).replace(".", ",") + " s bak din beste tid." : "";
    M.showResult({
      game: GAME, score: t,
      title: record ? "Ny personlig rekord!" : "I mål!",
      text: "Toppfart " + Math.round(P.maxV * 3.6) + " km/t" + (P.missed ? ", " + P.missed + (P.missed === 1 ? " bommet port" : " bommede porter") + " (+" + P.missed * 3 + " s)" : ", alle porter klart") + "." + diff + " Vinnertiden i OL 2026 var 1:51,61.",
      listEl: listEl,
      onAgain: function () { start(); },
      onSaved: function () {
        full(false);
        listEl.scrollIntoView({ block: "center" });
      },
    });
  }

  // ---------- Kamera ----------
  var camPos = new V3(), camLook = new V3(), want = new V3(), look = new V3(), fov = 58, camInit = true, camPsi = 0, camY = 0;
  function moveCamera(dt) {
    var tall = camera.aspect < 0.8, sp = clamp((P.v - 12) / 26, 0, 1), z = -P.d;
    if (state === "ready" || state === "over") {
      // Forfra i startbua, med rolig bevegelse
      var a = 0.55 + Math.sin(time * 0.16) * 0.22, R = tall ? 5.0 : 4.6;
      if (state === "over") a += 0.6;
      want.set(P.x + Math.sin(a) * R, P.y + 0.75, z - Math.cos(a) * R);
      want.y = Math.max(want.y, B.height(want.x, -want.z) + 0.8);
      look.set(P.x + (tall ? 0 : -0.5), P.y + (tall ? 0.95 : 1.1), z);
      fov = damp(fov, 50, 6, dt);
      if (state === "ready") { camPos.copy(want); camLook.copy(look); } else { camPos.lerp(want, 1 - Math.exp(-2 * dt)); camLook.lerp(look, 1 - Math.exp(-3 * dt)); }
    } else if (state === "finished" && P.finT > 0.7) {
      var b = P.psi + 2.5;
      want.set(P.x + Math.sin(b) * 6, P.y + 1.5, z - Math.cos(b) * 6);
      want.y = Math.max(want.y, B.height(want.x, -want.z) + 0.9);
      look.set(P.x, P.y + 1.1, z);
      camPos.lerp(want, 1 - Math.exp(-2.2 * dt));
      camLook.lerp(look, 1 - Math.exp(-6 * dt));
      fov = damp(fov, 52, 3, dt);
    } else {
      camPsi = camInit ? P.psi : damp(camPsi, P.psi, 4.5, dt);
      camY = camInit ? P.y : damp(camY, P.y, P.air ? 9 : 22, dt);
      var back = (tall ? 3.35 : 3.3) + sp * 0.7, up = (tall ? 1.75 : 1.6) + sp * 0.1, gx = Math.sin(camPsi), gz = Math.cos(camPsi);
      var rise = clamp(-P.grade, -0.1, 0.62);
      want.set(P.x - gx * back, camY + up + back * rise * 0.72, z + gz * back);
      want.y = Math.max(want.y, B.height(want.x, -want.z) + 1.0);
      look.set(P.x + gx * 9, camY + (tall ? 0.55 : 0.8) - 9 * rise * 0.86, z - gz * 9);
      if (camInit) { camPos.copy(want); camLook.copy(look); camInit = false; }
      camPos.x = damp(camPos.x, want.x, 16, dt); camPos.z = want.z; camPos.y = damp(camPos.y, want.y, 20, dt);
      camLook.x = damp(camLook.x, look.x, 10, dt); camLook.z = look.z; camLook.y = damp(camLook.y, look.y, 9, dt);
      fov = damp(fov, (tall ? 66 : 56) + sp * 13, 4, dt);
    }
    shake = Math.max(0, shake - dt * 1.8);
    var q = calm ? 0 : shake * shake * 0.35 + (state === "running" && !P.air ? sp * 0.012 + P.scrape * 0.012 : 0);
    camera.position.set(camPos.x + Math.sin(time * 61) * q, camPos.y + Math.sin(time * 73 + 1) * q, camPos.z);
    camera.lookAt(camLook);
    if (state === "running") camera.rotateZ(-P.lean * 0.085);
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // ---------- Løperens bevegelser ----------
  var slope = new V3(), fwd = new V3(), right = new V3(), mtx = new THREE.Matrix4(), quat = new THREE.Quaternion();
  function posture(dt) {
    var e = 0.7, sx = Math.sin(P.psi), cs = Math.cos(P.psi), idle = state === "ready" || state === "countdown" || state === "over";
    // Rotasjon etter bakken (eller banen gjennom lufta)
    var dyf = (B.height(P.x + sx * e, P.d + cs * e) - B.height(P.x - sx * e, P.d - cs * e)) / (2 * e), dys = (B.height(P.x + cs * e, P.d - sx * e) - B.height(P.x - cs * e, P.d + sx * e)) / (2 * e);
    if (P.air) dyf = mix(P.vy / Math.max(P.v, 8), dyf, 0.45);
    fwd.set(sx, dyf, -cs).normalize();
    right.set(cs, dys, sx).normalize();
    slope.crossVectors(right, fwd).normalize();
    right.crossVectors(fwd, slope);
    mtx.makeBasis(right, slope, fwd.clone().negate());
    quat.setFromRotationMatrix(mtx);
    skier.root.position.set(P.x, P.y + 0.005, -P.d);
    skier.root.quaternion.slerp(quat, idle || P.crash > 0 ? 1 : 1 - Math.exp(-(P.air ? 6 : 22) * dt));
    var s = P.steer, as = Math.abs(s), sp = smooth(6, 20, P.v), j = Math.sin(time * 31) * 0.006 * sp + Math.sin(time * 47) * 0.004 * sp, p, rate = 9;
    skier.lean.rotation.set(0, 0, 0);
    skier.lean.position.set(0, 0, 0);
    if (P.crash > 0) {
      var ct = 2.5 - P.crash, lie = smooth(0, 0.3, ct);
      skier.lean.rotation.set(0, P.spin * ct * 3.2 * Math.exp(-ct * 0.5), P.spin * lie * 1.42);
      skier.lean.position.set(-P.spin * lie * 0.2, lie * 0.22, 0);
      p = { hipY: 0.72, hipZ: 0.1, pitch: 0.5, hx: 0.5, hy: 1.1, hz: -0.2, flail: 1 - smooth(1.2, 2.4, ct) * 0.7, elbow: 0.9 };
      rate = 12;
    } else if (state === "finished" && P.v < 9) { // jubel i målområdet
      p = { hipY: 0.88, hipZ: 0.06, pitch: 0.12, hx: 0.42, hy: 1.85 + Math.sin(time * 7) * 0.05, hz: -0.1, elbow: 0.9, wide: 0.2, poleUp: 1 };
      rate = 5;
    } else if (idle) {
      p = { hipY: 0.83, hipZ: 0.17 + Math.sin(time * 1.6) * 0.01, pitch: 0.62 + Math.sin(time * 1.6) * 0.02, curl: 0.35, hx: 0.36, hy: 0.98, hz: -0.5, elbow: 0.75, wide: 0.17 };
      if (state === "countdown") { p.hipZ = 0.3 - 0.12 * smooth(2, 3, count); p.pitch = 0.8; }
    } else if (P.d < 26 && P.v < 11) { // staking ut fra start
      var ph = Math.sin(time * 8.5);
      p = { hipY: 0.8 + ph * 0.05, hipZ: 0.16, pitch: 0.75 - ph * 0.28, hx: 0.36, hy: 1.02 + ph * 0.3, hz: -0.28 - ph * 0.38, elbow: 0.6 };
      rate = 16;
    } else {
      var tuck = (1 - smooth(0.1, 0.55, as)) * sp, comp = clamp(P.comp, -0.3, 1);
      p = {
        hipY: mix(0.79, 0.615, tuck) - comp * 0.13 + j, hipZ: mix(0.21, 0.35, tuck), pitch: mix(0.80, 1.22, tuck) + comp * 0.08, curl: mix(0.4, 0.55, tuck),
        hx: mix(0.44, 0.065, tuck), hy: mix(0.92, 0.64, tuck) - comp * 0.1 + j, hz: mix(-0.42, -0.66, tuck), elbow: mix(0.85, 0.25, tuck), wide: mix(0.2, 0.185, tuck),
        roll: P.lean, split: 0.13, look: -s * 0.35, twist: s * 0.16, armL: Math.max(0, -s) * 0.15 + Math.max(0, s) * 0.55, armR: Math.max(0, s) * 0.15 + Math.max(0, -s) * 0.55,
      };
      if (P.air) {
        var open = smooth(0.1, 0.5, P.airT) * (0.35 + 0.15 * Math.sin(time * 5));
        p = { hipY: 0.63, hipZ: 0.27, pitch: 1.02, curl: 0.5, hx: 0.16 + open * 0.55, hy: 0.7 + open * 0.3, hz: -0.6, elbow: 0.6, lift: 1, wide: 0.2, roll: P.lean, armL: open * 0.25 * (1 + Math.sin(time * 6)), armR: open * 0.25 * (1 - Math.sin(time * 6)) };
        rate = 7;
      }
    }
    skier.pose(p, time, dt, rate);
  }

  // ---------- Hovedløkke ----------
  var last = 0, onScreen = true, slow = 0, seen = 0;
  function near() {
    var k = 0;
    world.crowdZones.forEach(function (z) { k = Math.max(k, smooth(z[0] - 70, z[0] + 10, P.d) * smooth(z[1] + 60, z[1] - 10, P.d) * Math.min(1, z[2] / 200)); });
    return k;
  }
  function tick(dt) {
    time += dt;
    uTime.value = time;
    if (state === "countdown") {
      var c0 = Math.floor(count);
      count += dt;
      if (Math.floor(count) !== c0) {
        if (count < 3) { sound.beep(false); popup(String(3 - Math.floor(count)), ""); }
        else { sound.beep(true); popup("Kjør!", "", "foran"); state = "running"; P.v = 2.5; world.wand.rotation.y = -1.4; }
      }
    }
    if (state === "running" || state === "finished") {
      var n = Math.max(1, Math.ceil(dt / 0.0085));
      for (var i = 0; i < n; i++) update(dt / n);
      hud();
      sound.set(clamp(P.v / 38, 0, 1), P.air ? 0 : P.scrape * (P.crash > 0 ? 0 : 1), state === "finished" ? 1 : near(), dt);
      if (state === "finished") {
        P.finT += dt;
        if (P.finT > 4.2) { sound.set(0, 0, 0.3, 0); over(); }
      }
    }
    posture(dt);
    moveCamera(dt);
    spray.update(dt);
    world.update(camera.position, P.x, P.y, P.d, dt);
    elBlack.style.opacity = black;
    final.uniforms.uSpeed.value = state === "running" && !calm ? clamp((P.v - 18) / 20, 0, 1) : 0;
  }
  function frame(now) {
    requestAnimationFrame(frame);
    var raw = (now - last) / 1000, dt = Math.min(0.05, raw);
    last = now;
    if (!onScreen || document.hidden || state === "paused") return;
    resize();
    if (!rt.main) return;
    tick(dt);
    render();
    if (state === "running" && raw < 0.25) { // senk oppløsningen hvis maskinen ikke henger med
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
    document.documentElement.classList.toggle("utf-las", on);
    btnFull.textContent = on ? "✕" : "⛶";
    btnFull.setAttribute("aria-label", on ? "Lukk fullskjerm" : "Fullskjerm");
  }
  function start(again) {
    sound.init();
    if (state === "paused" && !again) state = before;
    else {
      reset();
      state = "countdown";
      count = -0.4;
      world.wand.rotation.y = 0;
    }
    if (touch && small.matches) full(true);
    release();
    elCover.hidden = true;
    elHud.hidden = btnPause.hidden = btnAgain.hidden = false;
    last = performance.now();
    slow = seen = 0;
  }
  function pause() {
    if (state !== "running" && state !== "countdown" && state !== "finished") return;
    before = state;
    state = "paused";
    sound.sleep();
    btnStart.textContent = "Fortsett";
    elCover.hidden = false;
    btnPause.hidden = true;
  }
  btnStart.addEventListener("click", function () { start(); btnStart.blur(); });
  btnAgain.addEventListener("click", function () { start(true); btnAgain.blur(); });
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
  // Hold på venstre eller høyre side for å svinge. Nærmere kanten gir krappere sving.
  // En finger på hver side bremser, og et sveip opp trykker hoppet.
  var keys = {}, fingers = [], press = { steer: 0, brake: 0 }, sideL = $("side-v"), sideR = $("side-h");
  function input() {
    if (auto) return autopilot();
    var k = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (keys.up) P.jump = 0.35;
    return { x: k * 0.92 || press.steer, brake: keys.down ? 1 : press.brake };
  }
  function readFingers() {
    var f = fingers[fingers.length - 1], left = false, right = false, pull = 0;
    fingers.forEach(function (q) {
      if (q.v < 0) left = true; else right = true;
      pull = Math.max(pull, smooth(80, 140, q.dy));
    });
    var both = left && right;
    press.steer = !f || both ? 0 : (f.v < 0 ? -1 : 1) * (0.4 + 0.52 * Math.min(1, Math.abs(f.v)));
    press.brake = both ? 1 : pull;
    sideL.classList.toggle("pa", left);
    sideR.classList.toggle("pa", right);
  }
  function place(f, e) {
    var box = canvas.getBoundingClientRect();
    f.v = ((e.clientX - box.left) / box.width) * 2 - 1;
    f.dy = e.clientY - f.y0;
    if (f.dy < -36) { P.jump = 0.45; f.y0 = e.clientY; f.dy = 0; }
  }
  function release() { fingers = []; readFingers(); }
  canvas.addEventListener("pointerdown", function (e) {
    if (state !== "running" && state !== "countdown") return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ikke støttet */ }
    var f = { id: e.pointerId, y0: e.clientY, v: 0, dy: 0 };
    place(f, e);
    fingers = fingers.filter(function (q) { return q.id !== f.id; }).concat(f);
    readFingers();
  });
  canvas.addEventListener("pointermove", function (e) {
    var f = fingers.filter(function (q) { return q.id === e.pointerId; })[0];
    if (!f) return;
    e.preventDefault();
    place(f, e);
    readFingers();
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (n) {
    canvas.addEventListener(n, function (e) {
      fingers = fingers.filter(function (q) { return q.id !== e.pointerId; });
      readFingers();
    });
  });
  stage.addEventListener("touchmove", function (e) { if (stage.classList.contains("full") || state === "running") e.preventDefault(); }, { passive: false });
  stage.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  var KEY = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowUp: "up", w: "up", W: "up", " ": "up", ArrowDown: "down", s: "down", S: "down" };
  document.addEventListener("keydown", function (e) {
    if (document.querySelector("dialog[open]")) return;
    if (e.key === "Escape" || e.key === "p" || e.key === "P") { state === "paused" ? start() : pause(); return; }
    if ((e.key === "r" || e.key === "R") && !e.ctrlKey && !e.metaKey && state !== "ready") { start(true); return; }
    if ((e.key === " " || e.key === "Enter") && (state === "ready" || state === "paused" || state === "over")) {
      if (e.target.closest && e.target.closest("a,button")) return;
      e.preventDefault();
      if (!e.repeat) start();
      return;
    }
    var k = KEY[e.key];
    if (!k || (state !== "running" && state !== "countdown")) return;
    e.preventDefault();
    keys[k] = true;
  });
  document.addEventListener("keyup", function (e) { var k = KEY[e.key]; if (k) keys[k] = false; });
  window.addEventListener("blur", function () { keys = {}; release(); });

  // Autopilot til testing: sikter mot ideallinja litt lenger framme
  var auto = 0;
  function autopilot() {
    var ah = P.v * 1.15 + 7, d = P.d + ah, tx = B.toX(B.line(d), d), want = Math.atan2(tx - P.x, ah), err = want - P.psi;
    var kMax = Math.min(0.055, 12.6 / Math.max(P.v * P.v, 60));
    return { x: clamp((2 * Math.sin(err) / ah / kMax) * auto, -1, 1), brake: 0 };
  }

  reset();
  if (debug) {
    window.utforDebug = {
      get P() { return P; }, get state() { return state; }, set state(v) { state = v; }, start: start, tick: tick, resize: resize, render: render, renderer: renderer, world: world, skier: skier, scene: scene, camera: camera,
      auto: function (v) { auto = v; }, press: press,
      jump: function (d) { P.d = d; P.x = B.toX(B.line(d), d); P.psi = Math.atan(B.lateral(d)); P.y = B.height(P.x, d); P.air = false; P.crash = 0; P.vy = -10; P.gate = B.gates.filter(function (g) { return g.d < d; }).length; P.split = B.splits.filter(function (s) { return s < d; }).length; camInit = true; },
    };
  } else requestAnimationFrame(frame);
})();
