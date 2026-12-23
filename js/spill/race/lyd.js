/* Pepperkakerace: lyd laget med Web Audio. Melodien er "Jingle Bells" (1857, fri for alle). */
(function () {
  "use strict";
  const Race = window.PepperkakeRace;
  let ctx, master, engine, engineGain, engineFilter, noise, timer, nextNote, step;
  let on = true;

  const NOTE = { G4: 392, A4: 440, B4: 493.9, C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784 };
  // [tone, åttendedeler]
  const MELODY = [
    ["E5", 2], ["E5", 2], ["E5", 4], ["E5", 2], ["E5", 2], ["E5", 4], ["E5", 2], ["G5", 2], ["C5", 3], ["D5", 1], ["E5", 8],
    ["F5", 2], ["F5", 2], ["F5", 3], ["F5", 1], ["F5", 2], ["E5", 2], ["E5", 3], ["E5", 1], ["E5", 2], ["D5", 2], ["D5", 2], ["E5", 2], ["D5", 4], ["G5", 4],
    ["E5", 2], ["E5", 2], ["E5", 4], ["E5", 2], ["E5", 2], ["E5", 4], ["E5", 2], ["G5", 2], ["C5", 3], ["D5", 1], ["E5", 8],
    ["F5", 2], ["F5", 2], ["F5", 3], ["F5", 1], ["F5", 2], ["E5", 2], ["E5", 3], ["E5", 1], ["G5", 2], ["G5", 2], ["F5", 2], ["D5", 2], ["C5", 8],
  ];
  const BASS = [131, 131, 131, 131, 175, 131, 147, 196, 131, 131, 131, 131, 175, 131, 196, 131];
  const EIGHTH = 0.145;
  const tune = [];
  MELODY.forEach(([n, len]) => {
    tune.push(NOTE[n]);
    for (let i = 1; i < len; i++) tune.push(0);
  });

  function tone(freq, t, dur, vol, type, slide) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  function hiss(t, dur, vol, freq) {
    const s = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = noise;
    s.loop = true;
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = 1.2;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master);
    s.start(t);
    s.stop(t + dur);
  }

  function schedule() {
    while (nextNote < ctx.currentTime + 0.25) {
      const i = step % tune.length;
      if (tune[i]) {
        tone(tune[i] * 2, nextNote, 0.5, 0.05);
        tone(tune[i], nextNote, 0.35, 0.05, "triangle");
      }
      const b = BASS[Math.floor(i / 8)];
      if (i % 4 === 0) tone(b, nextNote, 0.22, 0.09, "triangle");
      if (i % 4 === 2) tone(b * 1.5, nextNote, 0.14, 0.045, "triangle");
      if (i % 2 === 0) hiss(nextNote, 0.06, 0.035, 7500); // dombjeller
      step++;
      nextNote += EIGHTH;
    }
  }

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    engine = ctx.createOscillator();
    engine.type = "sawtooth";
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(engineFilter).connect(engineGain).connect(master);
    engine.start();
    return true;
  }

  Race.sound = {
    // Må kalles fra et trykk, ellers nekter nettleseren å spille lyd.
    start(enabled) {
      on = enabled;
      if (!on || !init()) return;
      ctx.resume();
      clearInterval(timer);
      step = 0;
      nextNote = ctx.currentTime + 0.1;
      timer = setInterval(schedule, 80);
    },
    stop() {
      clearInterval(timer);
      timer = null;
      if (engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    engine(speed, boost, air) {
      if (!on || !ctx || !timer) return;
      const t = ctx.currentTime;
      engine.frequency.setTargetAtTime(38 + speed * 1.9 + (air ? 25 : 0), t, 0.06);
      engineFilter.frequency.setTargetAtTime(180 + speed * 9 + boost * 700, t, 0.08);
      engineGain.gain.setTargetAtTime(0.05, t, 0.1);
    },
    play(name) {
      if (!on || !ctx) return;
      const t = ctx.currentTime;
      if (name === "sweet") { tone(1320, t, 0.12, 0.09); tone(1760, t + 0.06, 0.18, 0.09); }
      if (name === "boost") { tone(220, t, 0.5, 0.12, "sawtooth", 880); hiss(t, 0.7, 0.16, 1800); }
      if (name === "crash") { tone(160, t, 0.3, 0.25, "square", 45); hiss(t, 0.35, 0.3, 700); }
      if (name === "wall") hiss(t, 0.16, 0.18, 500);
      if (name === "land") tone(120, t, 0.18, 0.22, "sine", 50);
      if (name === "count") tone(523, t, 0.25, 0.16, "triangle");
      if (name === "go") tone(1047, t, 0.6, 0.18, "triangle");
      if (name === "finish") [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.11, 0.6, 0.12, "triangle"));
    },
  };
})();
