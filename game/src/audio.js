// Ember Fist: every sound is synthesized with WebAudio — no audio files, no network.
// The context starts on the first user gesture; M toggles mute.
export function createAudio() {
  let context = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!ensure() || muted) return;
    const t0 = context.currentTime;
    const osc = context.createOscillator();
    const g = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    if (!ensure() || muted) return;
    const t0 = context.currentTime;
    const len = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = context.createBufferSource();
    src.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = context.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    punch(kind) {
      if (kind === 'light') {
        noise(0.07, 0.5, 2400);
        tone(190, 0.08, 'sine', 0.5, 90);
      } else if (kind === 'heavy') {
        noise(0.12, 0.7, 1500);
        tone(130, 0.14, 'sine', 0.7, 55);
      } else {
        noise(0.18, 0.8, 1100);
        tone(100, 0.22, 'sawtooth', 0.4, 40);
      }
    },
    block() {
      tone(1400, 0.05, 'square', 0.18, 900);
      noise(0.04, 0.25, 5000);
    },
    jump() {
      noise(0.12, 0.15, 900);
    },
    ko() {
      tone(70, 0.5, 'sine', 0.9, 30);
      noise(0.4, 0.6, 700);
    },
    round() {
      tone(660, 0.1, 'triangle', 0.4);
      setTimeout(() => tone(880, 0.14, 'triangle', 0.4), 110);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.35), i * 120));
    },
  };
}
