/**
 * Zero-dependency Web Audio API retro sound effects synthesizer.
 * Safely unlocks on first user gesture and supports muting.
 */

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freqStart, freqEnd, duration, type = 'square', gainPeak = 0.12, delay = 0) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _noise(duration, gainPeak = 0.14, delay = 0) {
    if (this.muted || !this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  jump() {
    this._tone(240, 620, 0.14, 'square', 0.10);
  }

  coin() {
    this._tone(988, 988, 0.07, 'square', 0.09, 0);
    this._tone(1319, 1319, 0.18, 'square', 0.09, 0.07);
  }

  bump() {
    this._tone(180, 95, 0.1, 'triangle', 0.16);
  }

  brickBreak() {
    this._noise(0.14, 0.15);
    this._tone(210, 75, 0.12, 'sawtooth', 0.11);
  }

  punch() {
    this._noise(0.07, 0.12);
    this._tone(320, 120, 0.09, 'sawtooth', 0.11);
  }

  fireball() {
    this._tone(520, 180, 0.16, 'sawtooth', 0.11);
    this._noise(0.1, 0.08);
  }

  stomp() {
    this._tone(360, 680, 0.09, 'square', 0.12);
    this._tone(180, 90, 0.08, 'triangle', 0.12, 0.03);
  }

  enemyDefeat() {
    this._tone(440, 160, 0.14, 'square', 0.11);
    this._noise(0.09, 0.1);
  }

  powerup() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this._tone(n, n, 0.09, 'square', 0.09, i * 0.06));
  }

  checkpoint() {
    const notes = [587, 784, 988, 1175];
    notes.forEach((n, i) => this._tone(n, n, 0.11, 'triangle', 0.12, i * 0.07));
  }

  hurt() {
    this._tone(290, 110, 0.22, 'sawtooth', 0.14);
    this._noise(0.14, 0.1);
  }

  bossHit() {
    this._tone(260, 80, 0.18, 'sawtooth', 0.15);
    this._noise(0.12, 0.14);
  }

  bossSlam() {
    this._tone(120, 45, 0.24, 'triangle', 0.18);
    this._noise(0.18, 0.14);
  }

  bossDefeat() {
    const notes = [392, 494, 587, 784, 988, 1175];
    notes.forEach((n, i) => this._tone(n, n, 0.13, 'square', 0.11, i * 0.08));
    this._noise(0.35, 0.16, 0.05);
  }

  victory() {
    const melody = [
      [523, 0.11, 0.0],
      [659, 0.11, 0.11],
      [784, 0.11, 0.22],
      [1046, 0.18, 0.33],
      [784, 0.11, 0.54],
      [1046, 0.36, 0.66],
    ];
    for (const [freq, dur, delay] of melody) {
      this._tone(freq, freq, dur, 'square', 0.11, delay);
    }
  }
}
