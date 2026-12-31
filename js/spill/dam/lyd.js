/* Dam i hytta: lyd laget med Web Audio. Melodien er "Glade jul" (Franz Xaver Gruber, 1818, fri for alle). */
(function () {
  "use strict";
  const Dam = window.Dam;
  let ctx, master, noise, timer, on = true, step = 0, next = 0, playing = false;
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  // [tone, lengde i åttendedeler]
  const SONG = [
    [67, 3], [69, 1], [67, 2], [64, 6], [67, 3], [69, 1], [67, 2], [64, 6],
    [74, 4], [74, 2], [71, 6], [72, 4], [72, 2], [67, 6],
    [69, 4], [69, 2], [72, 3], [71, 1], [69, 2], [67, 3], [69, 1], [67, 2], [64, 6],
    [69, 4], [69, 2], [72, 3], [71, 1], [69, 2], [67, 3], [69, 1], [67, 2], [64, 6],
    [74, 4], [74, 2], [77, 3], [74, 1], [71, 2], [72, 6], [76, 6],
    [72, 3], [67, 1], [64, 2], [67, 3], [65, 1], [62, 2], [60, 12],
  ];
  const C = [48, 55, 64], G = [43, 55, 62], F = [41, 57, 60];
  const BARS = [C, C, C, C, G, G, C, C, F, F, C, C, F, F, C, C, G, G, C, C, C, G, C, C];
  const melody = {};
  let len = 0;
  SONG.forEach(([n, l]) => { melody[len] = n; len += l; });

  function tone(f, t, dur, vol, type, slide) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  const box = (n, t, vol) => { tone(midi(n), t, 1.5, vol); tone(midi(n) * 3.01, t, 0.35, vol * 0.2); };
  function hiss(t, dur, vol, freq, q) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q || 1;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur);
  }
  const E = 0.33; // sekunder per åttendedel
  function schedule() {
    while (next < ctx.currentTime + 0.4) {
      const s = step % (len + 12); // to takter pause før den begynner på nytt
      if (melody[s]) box(melody[s] + 12, next, 0.05);
      const bar = BARS[Math.floor(s / 6)];
      if (bar && s % 2 === 0) box(bar[(s % 6) / 2] + 12, next, 0.018);
      if (Math.random() < 0.3) hiss(next + Math.random() * E, 0.03, 0.05, 1500 + Math.random() * 2500, 3); // peisen knitrer
      next += E;
      step++;
    }
  }
  const PLAY = {
    velg: (t) => tone(620, t, 0.07, 0.07, "triangle"),
    flytt: (t) => { tone(210, t, 0.09, 0.3, "triangle", 95); hiss(t, 0.05, 0.35, 1100); },
    slag: (t) => { for (let i = 0; i < 5; i++) hiss(t + i * 0.035, 0.05, 0.4, 1800 + Math.random() * 2200, 2); tone(170, t, 0.12, 0.3, "triangle", 70); },
    krone: (t) => [72, 76, 79, 84, 88].forEach((n, i) => box(n, t + i * 0.08, 0.13)),
    nei: (t) => { tone(190, t, 0.1, 0.12, "triangle"); tone(150, t + 0.1, 0.14, 0.12, "triangle"); },
    vinn: (t) => [67, 72, 76, 79, 76, 79, 84].forEach((n, i) => { box(n + 12, t + i * 0.13, 0.14); tone(midi(n), t + i * 0.13, 0.3, 0.08, "triangle"); }),
    tap: (t) => [67, 65, 64, 60].forEach((n, i) => tone(midi(n - 5), t + i * 0.24, 0.42, 0.14, "triangle")),
  };

  Dam.sound = {
    start() {
      if (!ctx) {
        const A = window.AudioContext || window.webkitAudioContext;
        if (!A) return;
        ctx = new A();
        master = ctx.createGain();
        master.gain.value = on ? 0.8 : 0;
        master.connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      ctx.resume();
      if (playing) return;
      playing = true;
      step = 0;
      next = ctx.currentTime + 0.6;
      timer = setInterval(schedule, 120);
    },
    stop() { playing = false; clearInterval(timer); },
    sleep() { if (ctx) ctx.suspend(); },
    wake() { if (ctx) { ctx.resume(); } },
    toggle(v) { on = v; if (master) master.gain.value = v ? 0.8 : 0; },
    play(name) { if (ctx && on && ctx.state === "running") PLAY[name](ctx.currentTime + 0.005); },
  };
})();
