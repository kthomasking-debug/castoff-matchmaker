'use strict';
// WebAudio sound effects and an original chiptune loop. Nothing here is sampled or copied.
const Snd = (() => {
  let ctx = null;
  let master = null;
  let sfxGain = null;
  let musicGain = null;
  let muffler = null;
  let sfxOn = true;
  let musicOn = true;
  let sfxVol = 0.8;
  let musicVol = 0.5;
  // Remember sound settings between visits (this browser only)
  const SET_KEY = 'bean4amSound';
  try {
    const v = JSON.parse(localStorage.getItem(SET_KEY) || '{}');
    if (typeof v.sfxOn === 'boolean') sfxOn = v.sfxOn;
    if (typeof v.musicOn === 'boolean') musicOn = v.musicOn;
    if (v.sfxVol >= 0 && v.sfxVol <= 1) sfxVol = v.sfxVol;
    if (v.musicVol >= 0 && v.musicVol <= 1) musicVol = v.musicVol;
  } catch (_) { /* private mode */ }
  function remember() {
    try { localStorage.setItem(SET_KEY, JSON.stringify({ sfxOn, musicOn, sfxVol, musicVol })); } catch (_) { /* private mode */ }
  }

  // Recorded sounds. Until one has loaded (or if it can't), the generated version plays instead.
  const samples = {};
  function loadSamples() {
    for (const n of ['bean_purr', 'shutter', 'door_meow']) {
      if (samples[n]) continue;
      samples[n] = { buf: null };
      fetch(`audio/sfx/${n}.mp3`)
        .then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
        .then((ab) => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)))
        .then((buf) => { samples[n].buf = buf; })
        .catch(() => {});
    }
  }
  function sample(name, vol, delay = 0) {
    const s = samples[name];
    if (!ctx || !s || !s.buf) return false;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = s.buf;
    g.gain.value = vol;
    src.connect(g);
    g.connect(sfxGain);
    src.start(ctx.currentTime + delay);
    return true;
  }

  // Bean's own purr, recorded on his pink blankey. Plays for the length asked, fades out, and stops when play stops.
  let purring = null;
  function stopPurr() {
    if (!purring) return;
    try { purring.stop(); } catch (_) { /* already over */ }
    purring = null;
  }
  function beanPurr(secs) {
    const s = samples.bean_purr;
    if (!ctx || !s || !s.buf) return false;
    stopPurr();
    const t = ctx.currentTime;
    const len = Math.min(secs, s.buf.duration);
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = s.buf;
    g.gain.setValueAtTime(1, t);
    g.gain.setValueAtTime(1, t + len - 0.4);
    g.gain.linearRampToValueAtTime(0, t + len);
    src.connect(g);
    g.connect(sfxGain);
    src.start(t, 0, len);
    src.onended = () => { if (purring === src) purring = null; };
    purring = src;
    return true;
  }

  function init() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.connect(ctx.destination);
      sfxGain = ctx.createGain();
      sfxGain.connect(master);
      musicGain = ctx.createGain();
      muffler = ctx.createBiquadFilter();
      muffler.type = 'lowpass';
      muffler.frequency.value = 20000;
      musicGain.connect(muffler);
      muffler.connect(master);
      loadSamples();
      apply();
    } catch (_) {
      ctx = null;
    }
  }

  function resume() {
    init();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  function apply() {
    if (!ctx) return;
    sfxGain.gain.value = sfxOn ? sfxVol : 0;
    musicGain.gain.value = musicOn ? musicVol * 0.7 : 0;
  }

  function tone(freq, dur, type = 'square', vol = 0.09, slideTo = null, delay = 0, dest = null) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(dest || sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol = 0.1, filterFreq = 2000, delay = 0, dest = null) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest || sfxGain);
    src.start(t0);
  }

  // ----- Effects -----
  const fx = {
    swat() { tone(380, 0.11, 'triangle', 0.12, 140); noise(0.07, 0.05, 3000); },
    zap() { tone(1400, 0.06, 'square', 0.05, 700); },
    poof() { tone(220, 0.16, 'sawtooth', 0.12, 55); tone(520, 0.12, 'square', 0.08, 780, 0.07); noise(0.18, 0.08, 900); },
    megaDown() { tone(120, 0.6, 'sawtooth', 0.16, 30); noise(0.5, 0.14, 500); [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'square', 0.09, null, 0.3 + i * 0.1)); },
    hit() { tone(300, 0.08, 'sawtooth', 0.08, 180); },
    shutter() { if (sample('shutter', 0.9)) return; noise(0.05, 0.3, 5200); noise(0.06, 0.24, 3200, 0.09); tone(1900, 0.25, 'sine', 0.05, 3800, 0.02); },
    crunch() { [0, 0.09, 0.2, 0.29].forEach((d) => noise(0.05, 0.28, 1500 + Math.random() * 1400, d)); },
    can() { tone(523, 0.09, 'square', 0.09); tone(659, 0.14, 'square', 0.09, null, 0.08); },
    key() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'square', 0.1, null, i * 0.08)); },
    power() { [392, 523, 659, 880].forEach((f, i) => tone(f, 0.09, 'triangle', 0.11, null, i * 0.05)); },
    hurt() { tone(180, 0.2, 'sawtooth', 0.12, 90); },
    locked() { tone(160, 0.12, 'square', 0.08); tone(130, 0.14, 'square', 0.08, null, 0.1); },
    bounce() { tone(700, 0.05, 'triangle', 0.05, 1000); },
    windup() { tone(200, 0.3, 'sawtooth', 0.05, 420); },
    // A cat from the real Castoff catio, calling as the door opens. Waits for the level-clear chime to finish.
    doorMeow() { sample('door_meow', 0.9, 0.7); },
    clear() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.2, 'square', 0.1, null, i * 0.11)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.28, 'sawtooth', 0.1, null, i * 0.2)); },
    meow() {
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, t0);
      osc.frequency.linearRampToValueAtTime(900, t0 + 0.12);
      osc.frequency.linearRampToValueAtTime(560, t0 + 0.38);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, t0);
      lp.frequency.linearRampToValueAtTime(2200, t0 + 0.14);
      lp.frequency.linearRampToValueAtTime(800, t0 + 0.38);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.05);
      g.gain.linearRampToValueAtTime(0.0001, t0 + 0.4);
      osc.connect(lp);
      lp.connect(g);
      g.connect(sfxGain);
      osc.start(t0);
      osc.stop(t0 + 0.42);
    },
    purr(secs = 2) { if (!beanPurr(secs)) tone(48, 0.8, 'sawtooth', 0.08); },
  };

  // ----- Music: A minor loop, i VI VII V -----
  const roots = [-24, -28, -26, -29]; // semitones from A4: A2 F2 G2 E2
  const minor = [true, false, false, false];
  let timer = null;
  let nextTime = 0;
  let step = 0;
  let stepDur = 0.25;

  const hz = (n) => 440 * Math.pow(2, n / 12);

  function scheduleStep(t, s) {
    const bar = Math.floor(s / 8) % 4;
    const i = s % 8;
    const root = roots[bar];
    const third = minor[bar] ? 3 : 4;
    const bassPat = [0, 0, 7, 0, 0, 7, 12, 7];
    const arpPat = [0, third, 7, 12, 7, third, 7, 12 + third];
    const delay = Math.max(0, t - ctx.currentTime);
    tone(hz(root + bassPat[i]), stepDur * 0.9, 'triangle', 0.5, null, delay, musicGain);
    tone(hz(root + 24 + arpPat[i]), stepDur * 0.6, 'square', 0.12, null, delay, musicGain);
    if (i % 4 === 0) tone(150, 0.12, 'sine', 0.5, 45, delay, musicGain);
    if (i % 2 === 1) noise(0.04, 0.12, 7000, delay, musicGain);
    // little melody on the second half of each 2 bars
    if (Math.floor(s / 8) % 2 === 1 && i % 2 === 0) {
      const mel = [12, 15, 19, 17][(i / 2) | 0];
      tone(hz(root + 24 + mel), stepDur * 1.6, 'triangle', 0.25, null, delay, musicGain);
    }
  }

  // ElevenLabs music tracks (music_v2_5), looped through the music gain. Falls back to the synth loop.
  const bufCache = {};
  let trackSrc = null;
  let musicToken = 0;

  function loadTrack(url) {
    if (!bufCache[url]) {
      bufCache[url] = fetch(url)
        .then((r) => { if (!r.ok) throw new Error('track'); return r.arrayBuffer(); })
        .then((ab) => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)));
    }
    return bufCache[url];
  }

  // Bean's eyes are closed: the band sounds far away
  function muffle(on) {
    if (ctx) muffler.frequency.setTargetAtTime(on ? 380 : 20000, ctx.currentTime, on ? 0.08 : 0.03);
  }

  function startMusic(tempo = 112, trackUrl = null, loopLen = 0) {
    if (!ctx) return;
    stopMusic();
    muffle(false);
    const token = ++musicToken;
    if (trackUrl) {
      loadTrack(trackUrl).then((buf) => {
        if (token !== musicToken) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        if (loopLen && buf.duration > loopLen + 0.3) { // jazz loops carry 0.3 s of music on each side for a clean seam
          src.loopStart = 0.3;
          src.loopEnd = 0.3 + loopLen;
        }
        src.connect(musicGain);
        src.start(0, src.loopStart);
        trackSrc = src;
      }).catch(() => {
        delete bufCache[trackUrl];
        if (token === musicToken) startSynth(tempo);
      });
      return;
    }
    startSynth(tempo);
  }

  function startSynth(tempo) {
    stepDur = 60 / tempo / 2;
    step = 0;
    nextTime = ctx.currentTime + 0.1;
    timer = setInterval(() => {
      if (!ctx) return;
      while (nextTime < ctx.currentTime + 0.25) {
        scheduleStep(nextTime, step);
        nextTime += stepDur;
        step++;
      }
    }, 60);
  }

  function stopMusic() {
    stopPurr();
    musicToken++;
    if (timer) clearInterval(timer);
    timer = null;
    if (trackSrc) { try { trackSrc.stop(); } catch (_) { /* already stopped */ } trackSrc = null; }
  }

  return {
    resume,
    fx,
    startMusic,
    stopMusic,
    muffle,
    get sfxVol() { return sfxVol; },
    get musicVol() { return musicVol; },
    get info() { return { purring: !!purring, samples: Object.keys(samples).filter((n) => samples[n].buf), loop: trackSrc && [trackSrc.loopStart, trackSrc.loopEnd], cut: muffler && muffler.frequency.value }; },
    setSfx(on) { sfxOn = on; apply(); remember(); },
    setMusic(on) { musicOn = on; apply(); remember(); },
    setSfxVol(v) { sfxVol = v; apply(); remember(); },
    setMusicVol(v) { musicVol = v; apply(); remember(); },
    get status() { return { track: !!trackSrc, synth: !!timer }; },
    get sfxOn() { return sfxOn; },
    get musicOn() { return musicOn; },
  };
})();
