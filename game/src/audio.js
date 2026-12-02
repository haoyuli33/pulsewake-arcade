// Synthesized sound, no audio files: a driving A-minor bass and sparkle loop plus
// one-shot effects, all built from oscillators and filtered noise. The audio context
// is created lazily on the first player gesture, so a page that never gets input
// stays silent, and muted state lives on the master gain.

const MUSIC_BPM = 112;
const BEAT = 60 / MUSIC_BPM;
// A-minor roots, one bar each: Am, F, C, G — bass plays the root, sparkle the triad.
const BASS_NOTES = [55.0, 43.65, 65.41, 49.0];
const SPARKLE_NOTES = [
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [196.0, 261.63, 329.63],
  [196.0, 246.94, 293.66],
];

export function createAudio() {
  let ctx = null;
  let master = null;
  let musicBus = null;
  let sfxBus = null;
  let noiseBuffer = null;
  let muted = false;
  let musicTimer = null;
  let nextNoteTime = 0;
  let stepIndex = 0;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      musicBus = ctx.createGain();
      musicBus.gain.value = 0.34;
      musicBus.connect(master);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.9;
      sfxBus.connect(master);
      const length = Math.floor(ctx.sampleRate * 0.5);
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      ctx = null;
      return false;
    }
    return true;
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(bus, type, freq, start, duration, peak, slideTo) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  function noise(start, duration, peak, filterFreq, filterType) {
    if (!ctx) return;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType || 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(sfxBus);
    source.start(start);
    source.stop(start + duration + 0.05);
  }

  function scheduleStep() {
    if (!ctx) return;
    while (nextNoteTime < ctx.currentTime + 0.25) {
      const bar = Math.floor(stepIndex / 8) % 4;
      const beatInBar = stepIndex % 8;
      const bass = BASS_NOTES[bar];
      if (beatInBar % 2 === 0) {
        tone(musicBus, 'sawtooth', bass, nextNoteTime, BEAT * 0.9, 0.16);
        tone(musicBus, 'sine', bass / 2, nextNoteTime, BEAT * 0.95, 0.22);
      }
      if (beatInBar % 4 === 2) {
        const triad = SPARKLE_NOTES[bar];
        tone(musicBus, 'sine', triad[(beatInBar / 2) % 3 | 0] * 2, nextNoteTime, BEAT * 0.5, 0.05);
      }
      if (beatInBar === 7) {
        tone(musicBus, 'sine', SPARKLE_NOTES[bar][2] * 2, nextNoteTime, BEAT * 0.4, 0.04);
      }
      nextNoteTime += BEAT / 2;
      stepIndex += 1;
    }
  }

  function startMusic() {
    if (!ctx || musicTimer !== null) return;
    nextNoteTime = ctx.currentTime + 0.1;
    stepIndex = 0;
    musicTimer = window.setInterval(scheduleStep, 90);
  }

  function stopMusic() {
    if (musicTimer !== null) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function now() {
    return ctx ? ctx.currentTime : 0;
  }

  return {
    unlock,
    startMusic,
    stopMusic,
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.9;
    },
    isMuted() {
      return muted;
    },
    pickup() {
      if (!ctx) return;
      const t = now();
      tone(sfxBus, 'sine', 880, t, 0.09, 0.22);
      tone(sfxBus, 'sine', 1318.5, t + 0.06, 0.12, 0.2);
    },
    shatter() {
      if (!ctx) return;
      const t = now();
      noise(t, 0.22, 0.5, 2400);
      tone(sfxBus, 'square', 220, t, 0.16, 0.14, 55);
    },
    graze() {
      if (!ctx) return;
      tone(sfxBus, 'sine', 1567.98, now(), 0.07, 0.1);
    },
    dash() {
      if (!ctx) return;
      const t = now();
      noise(t, 0.18, 0.32, 900, 'highpass');
      tone(sfxBus, 'sine', 180, t, 0.18, 0.12, 720);
    },
    hit() {
      if (!ctx) return;
      const t = now();
      noise(t, 0.5, 0.7, 320, 'lowpass');
      tone(sfxBus, 'sine', 110, t, 0.45, 0.5, 32);
    },
    wave() {
      if (!ctx) return;
      const t = now();
      tone(sfxBus, 'sawtooth', 220, t, 0.28, 0.12);
      tone(sfxBus, 'sawtooth', 277.18, t, 0.28, 0.12);
      tone(sfxBus, 'sawtooth', 329.63, t + 0.14, 0.34, 0.12);
    },
    gameOver() {
      if (!ctx) return;
      const t = now();
      tone(sfxBus, 'sawtooth', 220, t, 0.3, 0.14, 110);
      tone(sfxBus, 'sawtooth', 164.81, t + 0.28, 0.3, 0.14, 82.4);
      tone(sfxBus, 'sine', 110, t + 0.56, 0.6, 0.2, 55);
    },
    click() {
      if (!ctx) return;
      tone(sfxBus, 'sine', 660, now(), 0.06, 0.12);
    },
  };
}
