// ── Procedural looping music via Web Audio API ──────────────────────────────
// No audio files needed. Two tracks: 'menu' and 'game'.
// Usage:
//   MusicPlayer.play('menu')   — starts/fades to menu track
//   MusicPlayer.play('game')   — starts/fades to game track
//   MusicPlayer.stop()         — fades out and stops
//   MusicPlayer.setUrgent(true)— speeds up game track when timer is low

type Track = 'menu' | 'game';

// Shared AudioContext created on first play (after user gesture)
let _ctx: AudioContext | null = null;
let _currentTrack: Track | null = null;
let _stopCurrent: (() => void) | null = null;

function getCtx(): AudioContext {
  if (!_ctx) {
    _ctx = new (window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  }
  if (_ctx.state === 'suspended') _ctx.resume();
  return _ctx;
}

// ── Menu music ───────────────────────────────────────────────────────────────
// Slow ambient pad: repeating chords C-Am-F-G at ~70 BPM
function startMenuMusic(ctx: AudioContext, masterGain: GainNode): () => void {
  let alive = true;
  const BPM = 70;
  const BEAT = 60 / BPM;
  const CHORD_BEATS = 4; // each chord lasts 4 beats

  // Note frequencies for a soft pad (sine waves, slightly detuned)
  const CHORDS = [
    [261.6, 329.6, 392.0, 523.3],  // C major  (C4 E4 G4 C5)
    [220.0, 261.6, 329.6, 440.0],  // A minor  (A3 C4 E4 A4)
    [174.6, 220.0, 261.6, 349.2],  // F major  (F3 A3 C4 F4)
    [196.0, 246.9, 293.7, 392.0],  // G major  (G3 B3 D4 G4)
  ];

  let chordIdx = 0;
  let activeOscs: OscillatorNode[] = [];

  function playChord() {
    if (!alive) return;

    // Fade out old oscillators
    activeOscs.forEach(o => {
      try { o.stop(ctx.currentTime + 0.4); } catch { /* already stopped */ }
    });
    activeOscs = [];

    const chord = CHORDS[chordIdx % CHORDS.length];
    chord.forEach((freq, i) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type      = 'sine';
      osc.frequency.value = freq * (1 + (i % 2 === 0 ? 0.002 : -0.002)); // slight detune
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 0.4);
      gain.gain.linearRampToValueAtTime(0.06, ctx.currentTime + BEAT * CHORD_BEATS - 0.3);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + BEAT * CHORD_BEATS);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + BEAT * CHORD_BEATS + 0.1);
      activeOscs.push(osc);
    });

    chordIdx++;
  }

  // Add a soft bass note
  function playBass() {
    if (!alive) return;
    const chord = CHORDS[(chordIdx - 1) % CHORDS.length];
    const freq  = chord[0] / 2;  // one octave down
    const osc   = ctx.createOscillator();
    const gain  = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.1);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + BEAT * 0.9);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start();
    osc.stop(ctx.currentTime + BEAT);
  }

  playChord();
  playBass();

  const interval = setInterval(() => {
    if (!alive) { clearInterval(interval); return; }
    playChord();
    playBass();
  }, BEAT * CHORD_BEATS * 1000);

  return () => {
    alive = false;
    clearInterval(interval);
    activeOscs.forEach(o => { try { o.stop(); } catch { /* already stopped */ } });
  };
}

// ── Gameplay music ───────────────────────────────────────────────────────────
// Rhythmic synth pulse: repeating 8-step bassline + hi-hat + kick
function startGameMusic(ctx: AudioContext, masterGain: GainNode): () => void {
  let alive   = true;
  let urgent  = false;

  // Expose urgency setter
  (window as unknown as { _musicUrgent?: (v: boolean) => void })._musicUrgent = (v) => { urgent = v; };

  const baseBPM = 120;

  // Bassline: Cm pentatonic (C3 Eb3 G3 Bb3 C4)
  const BASSLINE = [130.8, 155.6, 196.0, 233.1, 261.6, 196.0, 155.6, 130.8];

  let step = 0;

  function tick() {
    if (!alive) return;
    const BPM  = urgent ? 148 : baseBPM;
    const BEAT = 60 / BPM / 2; // 8th-note pulse

    // Bass synth
    if (step % 2 === 0) {
      const freq = BASSLINE[Math.floor(step / 2) % BASSLINE.length];
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      // Low-pass filter for warmth
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 600;
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + BEAT * 0.9);
      osc.connect(lpf);
      lpf.connect(gain);
      gain.connect(masterGain);
      osc.start();
      osc.stop(ctx.currentTime + BEAT);
    }

    // Kick on beats 1 and 3 (steps 0, 4)
    if (step % 4 === 0) {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.4, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    }

    // Hi-hat every step
    {
      const buf  = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.04), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
      const src  = ctx.createBufferSource();
      const gain = ctx.createGain();
      const hpf  = ctx.createBiquadFilter();
      hpf.type = 'highpass';
      hpf.frequency.value = 8000;
      src.buffer = buf;
      gain.gain.setValueAtTime(step % 2 === 0 ? 0.06 : 0.03, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.03);
      src.connect(hpf);
      hpf.connect(gain);
      gain.connect(masterGain);
      src.start();
    }

    step = (step + 1) % (BASSLINE.length * 2);

    const BPMnext = urgent ? 148 : baseBPM;
    const BEATnext = 60 / BPMnext / 2;
    if (alive) setTimeout(tick, BEATnext * 1000);
  }

  tick();

  return () => {
    alive = false;
    delete (window as unknown as { _musicUrgent?: unknown })._musicUrgent;
  };
}

// ── Public API ───────────────────────────────────────────────────────────────

export const MusicPlayer = {
  play(track: Track): void {
    if (_currentTrack === track) return;
    this.stop();
    _currentTrack = track;

    const ctx = getCtx();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.6, ctx.currentTime + 1.5);  // fade in
    master.connect(ctx.destination);

    const stopFn = track === 'menu'
      ? startMenuMusic(ctx, master)
      : startGameMusic(ctx, master);

    _stopCurrent = () => {
      master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8);  // fade out
      setTimeout(() => { stopFn(); master.disconnect(); }, 900);
    };
  },

  stop(): void {
    if (_stopCurrent) { _stopCurrent(); _stopCurrent = null; }
    _currentTrack = null;
  },

  setUrgent(urgent: boolean): void {
    (window as unknown as { _musicUrgent?: (v: boolean) => void })._musicUrgent?.(urgent);
  },
};
