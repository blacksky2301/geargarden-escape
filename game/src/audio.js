// Geargarden Escape — all sound is synthesized with WebAudio, no audio files.
// A soft garden bed (slow plucked notes) under layered mechanical SFX.
export class GardenAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bedTimer = null;
    this.noteIndex = 0;
  }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }
  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }
  tone(freq, dur, type = 'sine', gain = 0.15, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  noise(dur, gain = 0.08, freq = 900) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 1.2;
    const env = this.ctx.createGain();
    env.gain.value = gain;
    src.connect(filter).connect(env).connect(this.master);
    src.start(t);
  }
  step() { this.noise(0.05, 0.03, 500); }
  bump() { this.tone(140, 0.09, 'triangle', 0.08, 90); }
  gateTurn() { this.noise(0.16, 0.1, 700); this.tone(220, 0.18, 'square', 0.04, 160); this.tone(880, 0.1, 'sine', 0.05, null, 0.08); }
  gear(count) { [660, 880, 1320].slice(0, count + 1).forEach((f, i) => this.tone(f, 0.22, 'sine', 0.12, null, i * 0.07)); }
  unlockExit() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.12, null, i * 0.09)); }
  locked() { this.tone(196, 0.16, 'square', 0.06); this.tone(185, 0.2, 'square', 0.06, null, 0.12); }
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.13, null, i * 0.11)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.11, null, i * 0.14)); }
  startBed() {
    if (!this.ctx || this.bedTimer) return;
    const scale = [262, 294, 330, 392, 440, 523];
    this.bedTimer = setInterval(() => {
      if (this.muted) return;
      const f = scale[this.noteIndex % scale.length];
      this.noteIndex += [1, 2, 1, 3][this.noteIndex % 4];
      this.tone(f, 0.9, 'sine', 0.025);
      this.tone(f * 2, 0.5, 'sine', 0.008);
    }, 1400);
  }
  stopBed() {
    if (this.bedTimer) { clearInterval(this.bedTimer); this.bedTimer = null; }
  }
}
