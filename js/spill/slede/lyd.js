/* Nissens sledetur: lyd laget med Web Audio. Musikken bygger på "Sjtsjedryk" (Mykola Leontovytsj, 1916, fri for alle). */
(function () {
  "use strict";
  let ctx, master, wet, noise, wind, windGain, timer, next, step, rush = false, on = true;
  const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const EIGHTH = 0.172;
  const BELL = [70, 0, 69, 70, 67, 0]; // én takt i 3/4
  const BASS = [43, 41, 39, 38], CHORDS = [[55, 58, 62], [53, 57, 62], [51, 55, 58], [50, 54, 57]];
  const ANSWER = [[74, 0, 74, 74, 72, 70], [69, 0, 69, 69, 67, 65], [67, 0, 67, 67, 70, 67], [66, 0, 69, 0, 74, 0]];

  function tone(f, t, dur, vol, type, slide, echo) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(master);
    if (echo) g.connect(wet);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  // Klokke: grunntone og skjeve overtoner
  function chime(n, t, vol, dur) {
    const f = hz(n);
    tone(f, t, dur || 0.9, vol, "sine", 0, true);
    tone(f * 2.76, t, 0.35, vol * 0.3, "sine", 0, true);
    tone(f * 5.4, t, 0.12, vol * 0.16, "sine");
  }
  function hiss(t, dur, vol, freq, to) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    s.loop = true;
    f.type = "bandpass";
    f.Q.value = 1.1;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master);
    s.start(t);
    s.stop(t + dur);
  }
  function pad(notes, t, dur, vol) {
    notes.forEach((n, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = "sawtooth";
      o.frequency.value = hz(n);
      o.detune.value = i * 7 - 7;
      f.type = "lowpass";
      f.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
      g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.1);
      o.connect(f).connect(g);
      g.connect(master);
      g.connect(wet);
      o.start(t);
      o.stop(t + dur * 1.15);
    });
  }
  function schedule() {
    while (next < ctx.currentTime + 0.3) {
      const i = step % 6, bar = Math.floor(step / 6), four = bar % 4, part = Math.floor(bar / 4) % 6;
      if (BELL[i]) {
        chime(BELL[i] + 12, next, i ? 0.045 : 0.062);
        if (part > 3 || rush) chime(BELL[i] + 24, next, 0.02, 0.4);
      }
      if (part > 0 && i === 0) { tone(hz(BASS[four]), next, 0.95, 0.12, "triangle"); tone(hz(BASS[four] + 12), next, 0.7, 0.04, "triangle"); }
      if (part > 1 && i === 0) pad(CHORDS[four], next, EIGHTH * 6, 0.016);
      if (part > 2 && part !== 4 && ANSWER[four][i]) tone(hz(ANSWER[four][i]), next, 0.32, 0.036, "triangle", 0, true);
      if (i % 2 === 0) hiss(next, 0.07, i ? 0.018 : 0.035, 8200); // dombjeller
      if (rush) { if (i % 3 === 0) tone(120, next, 0.13, 0.2, "sine", 45); hiss(next, 0.04, 0.03, 10000); }
      step++;
      next += EIGHTH;
    }
  }
  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.8;
    const limit = ctx.createDynamicsCompressor();
    master.connect(limit).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Romklang
    const len = Math.floor(ctx.sampleRate * 1.8), room = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const r = room.getChannelData(c); for (let i = 0; i < len; i++) r[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    wet = ctx.createGain();
    wet.gain.value = 0.4;
    const conv = ctx.createConvolver();
    conv.buffer = room;
    wet.connect(conv).connect(master);
    // Vind
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    wind = ctx.createBiquadFilter();
    wind.type = "bandpass";
    wind.Q.value = 0.7;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    s.connect(wind).connect(windGain).connect(master);
    s.start();
    return true;
  }

  window.Sledetur.sound = {
    // Må kalles fra et trykk, ellers nekter nettleseren å spille lyd.
    start(enabled, again) {
      on = enabled;
      if (!on || !init()) return;
      ctx.resume();
      clearInterval(timer);
      if (again || step === undefined) step = 0;
      next = ctx.currentTime + 0.1;
      timer = setInterval(schedule, 80);
    },
    stop() {
      clearInterval(timer);
      timer = null;
      if (windGain) windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    fly(speed, isRush) {
      rush = isRush;
      if (!on || !ctx || !timer) return;
      wind.frequency.setTargetAtTime(240 + speed * 9, ctx.currentTime, 0.2);
      windGain.gain.setTargetAtTime(0.02 + speed * 0.0008, ctx.currentTime, 0.2);
    },
    play(name, n) {
      if (!on || !ctx) return;
      const t = ctx.currentTime;
      if (name === "star") chime([79, 82, 84, 86, 89, 91, 94, 96][(n || 0) % 8], t, 0.07, 0.4);
      if (name === "drop") tone(700, t, 0.4, 0.07, "sine", 230);
      if (name === "hit") [67, 70, 74, 79].forEach((k, i) => chime(k + Math.min(n || 0, 5) * 2, t + i * 0.055, 0.1));
      if (name === "perfect") [79, 86, 91].forEach((k, i) => chime(k, t + 0.2 + i * 0.05, 0.07));
      if (name === "miss") { tone(210, t, 0.3, 0.13, "triangle", 95); hiss(t, 0.25, 0.16, 500); }
      if (name === "crash") { tone(150, t, 0.4, 0.3, "square", 40); hiss(t, 0.5, 0.35, 900, 200); }
      if (name === "near") hiss(t, 0.4, 0.16, 700, 2600);
      if (name === "rush") { hiss(t, 1.1, 0.25, 400, 7000); [67, 70, 74, 79, 82, 86].forEach((k, i) => chime(k, t + i * 0.07, 0.1)); }
      if (name === "low") tone(330, t, 0.16, 0.08, "triangle");
      if (name === "count") chime(74, t, 0.12);
      if (name === "go") [74, 79, 86].forEach((k) => chime(k, t, 0.1, 1.4));
      if (name === "end") [74, 70, 67, 62, 55].forEach((k, i) => chime(k, t + i * 0.2, 0.1, 1.4));
    },
  };
})();
