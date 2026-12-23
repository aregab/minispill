/* Pakketårnet: lyd laget med Web Audio. Melodien er "Carol of the Bells" (Mykola Leontovytsj, 1916, fri for alle). */
(function () {
  "use strict";
  const Tarn = window.Pakketarn;
  let ctx, master, noise, timer, nextNote = 0, step = 0;
  let on = true, intensity = 0, playing = false;

  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  // Firetoners-motivet i 3/4, med åttendedeler. 0 betyr at tonen holdes.
  const BELL = [82, 0, 81, 82, 79, 0];
  const BASS = [67, 65, 63, 62, 67, 65, 63, 62, 60, 62, 63, 62, 60, 62, 55, 55];
  const HIGH = { 8: [86, 86, 86, 84, 82, 82], 9: [82, 82, 82, 81, 79, 79], 10: [81, 81, 82, 81, 79, 79], 11: [74, 0, 0, 74, 0, 0], 12: [86, 86, 86, 84, 82, 82], 13: [82, 82, 82, 81, 79, 79], 14: [79, 81, 82, 84, 86, 87], 15: [86, 0, 0, 0, 0, 0] };

  function tone(freq, t, dur, vol, type, slide) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  const bell = (freq, t, vol, dur) => {
    tone(freq, t, dur || 0.7, vol);
    tone(freq * 2.76, t, 0.22, vol * 0.28);
    tone(freq * 2, t, 0.4, vol * 0.3);
  };
  function hiss(t, dur, vol, freq, q) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    s.loop = true;
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q || 0.8;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master);
    s.start(t);
    s.stop(t + dur);
  }

  // Musikken får flere lag og høyere tempo jo høyere tårnet er
  function schedule() {
    const len = 0.21 - 0.055 * intensity;
    if (nextNote < ctx.currentTime) nextNote = ctx.currentTime + 0.05;
    while (nextNote < ctx.currentTime + 0.25) {
      const i = step % 6, bar = Math.floor(step / 6) % 16;
      if (BELL[i]) bell(midi(BELL[i]), nextNote, 0.035);
      if (intensity > 0.12 && i === 0) { tone(midi(BASS[bar] - 12), nextNote, len * 6, 0.06, "triangle"); }
      if (intensity > 0.3 && HIGH[bar] && HIGH[bar][i]) bell(midi(HIGH[bar][i]), nextNote, 0.032);
      if (intensity > 0.5) hiss(nextNote, 0.05, i % 2 ? 0.012 : 0.028, 8500, 1.5);
      nextNote += len;
      step++;
    }
  }

  const sound = {
    // Må kalles fra et trykk, ellers får ikke iPhone lov til å spille lyd
    start() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        master = ctx.createGain();
        master.gain.value = on ? 0.9 : 0;
        master.connect(comp).connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      ctx.resume();
      playing = true;
      clearInterval(timer);
      timer = setInterval(() => { if (ctx.state === "running") schedule(); }, 60);
    },
    stop() {
      playing = false;
      clearInterval(timer);
    },
    sleep() { clearInterval(timer); if (ctx) ctx.suspend(); },
    wake() { if (ctx && playing) sound.start(); },
    toggle(v) {
      on = v;
      if (ctx) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.02);
    },
    intensity(v) { intensity = Math.max(0, Math.min(1, v)); },
    play(name, k) {
      if (!ctx || ctx.state !== "running" || !on) return;
      const t = ctx.currentTime;
      if (name === "slipp") { tone(720, t, 0.09, 0.09, "triangle", 320); hiss(t, 0.3, 0.07, 1400); }
      if (name === "dunk") { tone(130, t, 0.2, 0.4, "sine", 48); hiss(t, 0.1, 0.2, 380); hiss(t, 0.05, 0.08, 2600); }
      if (name === "perfekt") {
        const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
        const n = 79 + scale[Math.min(k - 1, scale.length - 1)];
        [0, 4, 7, 12].forEach((d, i) => bell(midi(n + d), t + i * 0.055, 0.1, 1));
        hiss(t, 0.5, 0.03, 9000);
      }
      if (name === "hjerte") [72, 76, 79, 84, 88].forEach((n, i) => bell(midi(n), t + i * 0.08, 0.1));
      if (name === "bom") { tone(330, t, 0.35, 0.13, "sawtooth", 110); tone(220, t + 0.16, 0.45, 0.12, "sawtooth", 70); }
      if (name === "milepael") [67, 71, 74, 79, 83, 86].forEach((n, i) => bell(midi(n), t + i * 0.07, 0.09, 1.2));
      if (name === "knirk") { tone(95, t, 0.5, 0.12, "sawtooth", 140); hiss(t, 0.5, 0.05, 700, 6); }
      if (name === "ras") { hiss(t, 1.6, 0.35, 180); tone(80, t, 1.2, 0.3, "sine", 30); }
      if (name === "bump") { tone(110 + Math.random() * 60, t, 0.12, Math.min(0.3, k * 0.035), "sine", 45); hiss(t, 0.07, Math.min(0.16, k * 0.02), 500); }
      if (name === "rakett") { tone(300, t, 0.5, 0.03, "sine", 1500); hiss(t + 0.55, 0.7, 0.12, 900); }
    },
  };
  Tarn.sound = sound;
})();
