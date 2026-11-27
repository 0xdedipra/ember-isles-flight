// All sound is synthesised with WebAudio — no audio files. A sawtooth
// engine note that follows the throttle, wind noise that follows the
// airspeed, a two-note chime for a ring, a thud for the touchdown and a
// beeper for the stall warning. Everything is guarded: a browser that
// refuses audio simply plays the game silent.

export function createSound() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let windGain = null;
  let windFilter = null;
  let beepTimer = 0;

  function start() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);

      // Engine: two detuned saws through a lowpass, pitch set by RPM.
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 58;
      const engine2 = ctx.createOscillator();
      engine2.type = 'square';
      engine2.frequency.value = 29;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(engineFilter);
      engine2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engine.start();
      engine2.start();

      // Wind: a looped noise buffer through a bandpass.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 480;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      noise.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      noise.start();

      sound.master = master;
    } catch {
      ctx = null;
    }
  }

  const sound = {
    master: null,

    /** Follow the flight state: engine pitch and wind with speed. */
    update(state, dt) {
      if (!ctx || !engine) return;
      const rpm = 58 + state.throttle * 74 + state.speed * 0.12;
      engine.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(0.12 + state.throttle * 0.5, ctx.currentTime, 0.1);
      const wind = Math.min(0.65, state.speed / 130);
      windGain.gain.setTargetAtTime(state.onGround ? wind * 0.3 : wind, ctx.currentTime, 0.15);
      windFilter.frequency.setTargetAtTime(320 + state.speed * 9, ctx.currentTime, 0.2);
      // Stall beeper: two short blips a second while the wing is stalled.
      if (state.stalled) {
        beepTimer -= dt;
        if (beepTimer <= 0) {
          beepTimer = 0.5;
          blip(1180, 0.09, 0.25);
        }
      }
    },

    /** The ring chime: a bright fifth, struck twice. */
    chime() {
      if (!ctx) return;
      blip(880, 0.16, 0.3);
      setTimeout(() => blip(1318, 0.22, 0.3), 90);
    },

    /** A soft low thud for the wheels meeting the strip. */
    thud(strength = 1) {
      if (!ctx) return;
      blip(74, 0.18, 0.5 * strength, 'sine');
    },
  };

  function blip(freq, seconds, gainValue, type = 'sine') {
    if (!ctx || !sound.master) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      osc.connect(gain);
      gain.connect(sound.master);
      osc.start();
      osc.stop(ctx.currentTime + seconds + 0.02);
    } catch {
      /* silent on any audio failure */
    }
  }

  return { start, ...sound };
}
