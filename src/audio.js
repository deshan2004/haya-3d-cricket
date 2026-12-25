// All sound is synthesised, so there are no audio files to load.
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.c) { this.c.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.c = new C(); this.out = c.createGain(); this.out.gain.value = this.on ? 0.8 : 0; this.out.connect(c.destination);
    const n = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    const layer = (f, q, g) => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; s.playbackRate.value = 0.7 + Math.random() * 0.5; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const a = c.createGain(); a.gain.value = g; s.connect(b).connect(a).connect(this.out); s.start(); return a; };
    this.crowd = layer(480, 0.7, 0.05); this.roar = layer(950, 0.8, 0);
  }
  mute(m) { this.on = !m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.c.currentTime, 0.05); }
  pause(p) { if (this.c) p ? this.c.suspend() : this.c.resume(); }
  cheer(a = 1, len = 2.5) { if (!this.c) return; const t = this.c.currentTime; for (const [g, v] of [[this.roar.gain, 0.3 * a], [this.crowd.gain, 0.05 + 0.25 * a]]) { g.cancelScheduledValues(t); g.setTargetAtTime(v, t, 0.12); g.setTargetAtTime(g === this.roar.gain ? 0 : 0.05, t + len, 0.9); } }
  burst(f, q, g, len, type = 'bandpass') { if (!this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.noise; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const a = c.createGain(); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(b).connect(a).connect(this.out); s.start(t, Math.random() * 3); s.stop(t + len); }
  tone(f0, f1, g, len, type = 'sine', at = 0) { if (!this.c) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(a).connect(this.out); o.start(t); o.stop(t + len); }
  bat(p = 1) { this.burst(1900, 1.1, 0.9 * p + 0.15, 0.06); this.tone(520, 190, 0.5 * p + 0.1, 0.09, 'triangle'); this.tone(1150, 700, 0.16 * p, 0.05); }
  edge() { this.burst(3600, 4, 0.5, 0.035); }
  bounce() { this.tone(150, 60, 0.28, 0.08); this.burst(500, 1, 0.12, 0.05); }
  catch() { this.burst(700, 1.2, 0.5, 0.07); this.tone(210, 90, 0.3, 0.08); }
  stumps() { [0, 0.03, 0.075].forEach((d, i) => { this.tone(950 - i * 190, 380, 0.4, 0.13, 'triangle', d); }); this.burst(2300, 1.4, 0.7, 0.16); }
  click() { this.tone(640, 860, 0.07, 0.05, 'triangle'); }
}
