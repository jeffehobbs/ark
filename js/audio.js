// ARK — WebAudio synth: SFX + chiptune music, no external assets.
'use strict';

const ArkAudio = (() => {
  let ctx = null;
  let master = null, sfxBus = null, musicBus = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;
  let nextNoteTime = 0;

  const MUTE_KEY = 'ark-muted';

  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { /* private mode */ }

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.55;
    sfxBus.connect(master);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.24;
    musicBus.connect(master);
    return true;
  }

  function resume() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
  }

  function midi(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // --- primitive voices -------------------------------------------------
  function blip(opts) {
    if (!ctx || muted) return;
    const {
      type = 'square', f0 = 440, f1 = f0, t = 0.08, vol = 0.5,
      when = 0, bus = sfxBus, curve = 'exp', atk = 0.005,
    } = opts;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, f0), t0);
    if (curve === 'exp' && f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + t);
    } else if (f1 !== f0) {
      osc.frequency.linearRampToValueAtTime(Math.max(1, f1), t0 + t);
    }
    // soft attack keeps pads mellow; near-instant for SFX
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + t);
    osc.connect(g); g.connect(bus);
    osc.start(t0); osc.stop(t0 + t + 0.02);
  }

  function noise(opts) {
    if (!ctx || muted) return;
    const { t = 0.1, vol = 0.3, when = 0, hp = 2000, bus = sfxBus } = opts;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * t));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = hp;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + t);
    src.connect(filter); filter.connect(g); g.connect(bus);
    src.start(t0);
  }

  // --- public SFX -------------------------------------------------------
  const SFX = {
    paddle()  { blip({ type: 'square', f0: 220, f1: 330, t: 0.06, vol: 0.35 }); },
    wall()    { blip({ type: 'square', f0: 180, f1: 160, t: 0.045, vol: 0.22 }); },
    brick(combo = 0) {
      const f = 380 + Math.min(combo, 10) * 55;
      blip({ type: 'square', f0: f, f1: f * 1.5, t: 0.07, vol: 0.4 });
    },
    silver()  { blip({ type: 'triangle', f0: 900, f1: 620, t: 0.09, vol: 0.4 }); noise({ t: 0.05, vol: 0.12, hp: 4000 }); },
    steel()   { blip({ type: 'triangle', f0: 1400, f1: 1200, t: 0.05, vol: 0.18 }); },
    laser()   { blip({ type: 'sawtooth', f0: 1200, f1: 180, t: 0.12, vol: 0.28 }); },
    powerup() {
      [523, 659, 784, 1047].forEach((f, i) =>
        blip({ type: 'square', f0: f, t: 0.09, vol: 0.3, when: i * 0.07 }));
    },
    extraLife() {
      blip({ type: 'square', f0: 988, t: 0.09, vol: 0.35 });
      blip({ type: 'square', f0: 1319, t: 0.25, vol: 0.35, when: 0.09 });
    },
    lifeLost() {
      blip({ type: 'sawtooth', f0: 400, f1: 60, t: 0.6, vol: 0.4, curve: 'exp' });
      noise({ t: 0.4, vol: 0.2, hp: 800 });
    },
    levelClear() {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) =>
        blip({ type: 'square', f0: f, t: 0.14, vol: 0.32, when: i * 0.11 }));
    },
    gameOver() {
      [392, 330, 262, 196].forEach((f, i) =>
        blip({ type: 'sawtooth', f0: f, t: 0.35, vol: 0.3, when: i * 0.3 }));
    },
    victory() {
      [523, 523, 523, 659, 784, 784, 659, 784, 1047].forEach((f, i) =>
        blip({ type: 'square', f0: f, t: 0.18, vol: 0.34, when: i * 0.16 }));
    },
    bossHit() { blip({ type: 'sawtooth', f0: 200, f1: 90, t: 0.15, vol: 0.4 }); },
    bossShot() { blip({ type: 'sawtooth', f0: 700, f1: 240, t: 0.18, vol: 0.22 }); },
    raider() {
      blip({ type: 'square', f0: 880, f1: 1760, t: 0.12, vol: 0.35 });
      blip({ type: 'square', f0: 1760, f1: 880, t: 0.12, vol: 0.3, when: 0.12 });
    },
    uiClick() { blip({ type: 'square', f0: 660, f1: 880, t: 0.05, vol: 0.25 }); },
    catch() { blip({ type: 'triangle', f0: 300, f1: 520, t: 0.08, vol: 0.3 }); },
  };

  // --- music: mellow 16-step loop (Am7 - Fmaj7 - Cmaj7 - G7), lookahead ---
  // Slow tempo, whole-note bass, soft sine pads, triangle lead, no drums.
  const BASS_ROOTS = [45, 41, 48, 43]; // A2 F2 C3 G2
  const PAD = [[60, 64, 67], [57, 60, 65], [64, 67, 71], [59, 62, 67]];
  const LEAD = [69, 72, 76, 72, 65, 69, 72, 69, 64, 67, 71, 67, 62, 67, 71, 74];
  const BPM = 84;
  const STEP_DUR = 60 / BPM / 4; // 16th notes

  function scheduleStep(step, t) {
    const when = t - ctx.currentTime;
    const bar = (step >> 2) & 3;
    const beat = step & 3;
    // bass — one warm whole note per bar
    if (beat === 0) {
      blip({ type: 'triangle', f0: midi(BASS_ROOTS[bar]), t: STEP_DUR * 3.4, vol: 0.4, when, bus: musicBus, curve: 'lin', atk: 0.02 });
      // pad — soft sine chord swelling under the bar
      for (const n of PAD[bar]) {
        blip({ type: 'sine', f0: midi(n), t: STEP_DUR * 3.8, vol: 0.045, when, bus: musicBus, curve: 'lin', atk: 0.12 });
      }
    }
    // lead — gentle triangle arpeggio on 8ths
    if (step % 2 === 0) {
      blip({ type: 'triangle', f0: midi(LEAD[step]), t: STEP_DUR * 1.7, vol: 0.09, when, bus: musicBus, curve: 'lin', atk: 0.03 });
    }
  }

  function scheduler() {
    if (!ctx) return;
    while (nextNoteTime < ctx.currentTime + 0.12) {
      scheduleStep(musicStep % 16, nextNoteTime);
      musicStep++;
      nextNoteTime += STEP_DUR;
    }
  }

  function startMusic() {
    if (!ensure() || musicTimer) return;
    musicStep = 0;
    nextNoteTime = ctx.currentTime + 0.05;
    musicTimer = setInterval(scheduler, 25);
  }

  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  // --- mute --------------------------------------------------------------
  function setMuted(m) {
    muted = m;
    try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch (e) { /* ignore */ }
    if (master) master.gain.value = m ? 0 : 0.9;
  }

  function toggleMute() { setMuted(!muted); return muted; }
  function isMuted() { return muted; }

  return {
    resume, SFX,
    startMusic, stopMusic,
    toggleMute, isMuted, setMuted,
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ArkAudio };
}