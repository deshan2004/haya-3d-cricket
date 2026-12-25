// Records what was drawn for each ball and plays the big moments back in slow motion.
// It only reads the match: nothing here can change a score.
import * as THREE from 'three';
import { mix } from './player.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export class Replay {
  constructor(world, players) { this.w = world; this.pl = players; this.clear(); }
  clear() { this.f = []; this.t = 0; this.m = {}; this.shots = null; }
  mark(k) { if (this.m[k] === undefined) this.m[k] = this.t; }
  record(dt, ball, trail) {
    this.t += dt; if (this.f.length > 1800) return;
    this.f.push({ t: this.t, b: [ball.x, ball.y, ball.z], trail, s: this.w.stumpState(), p: this.pl.map(q => [q.g.position.x, q.g.position.z, q.yaw, q.cur, q.oneHand]) });
  }
  // what: 'six' | 'four' | 'bowled' | 'lbw' | 'caught' | 'runout'; who: indexes into the player list
  plan(what, who, end = 1) {
    if (this.f.length < 10) return false;
    const first = this.f[0].t, stop = this.t, { hit = stop, end: over = stop } = this.m, at = i => this.now.p[i], S = [];
    const add = (from, to, speed, cam) => { from = Math.max(from, first); to = Math.min(to, stop); if (to - from > 0.2) S.push({ from, to, speed, cam }); };
    // the shot, from the off side and low, dead slow as bat meets ball
    const near = (a, b) => t => { const d = Math.abs(t - hit); return d < 0.1 ? 0.12 : d < 0.25 ? 0.28 : t < hit ? a : b; };
    const batter = (_, k) => ({ p: V(2.75 - k * 0.5, 1.15 + k * 0.15, 6.75 + k * 0.35), l: V(-0.32, 1.02, 8.85), f: 34 });
    const face = i => (_, k) => { const [x, z, yaw] = at(i); return { p: V(x + Math.sin(yaw + 0.35) * (2.5 - k * 0.5), 1.6, z + Math.cos(yaw + 0.35) * (2.5 - k * 0.5)), l: V(x, 1.5, z), f: 32 }; };
    if (what === 'six' || what === 'four') {
      add(hit - 0.5, hit + 0.42, near(0.5, 0.45), batter);
      const from = Math.max(hit + 0.35, over - 3.4); let dir = null; // then ride behind the ball to the rope
      add(from, over + 0.45, Math.max(0.75, (over + 0.45 - from) / 3.4), (b, k, dt) => {
        const q = this.sample(Math.min(this.at + 0.12, stop)).b, v = V(q[0] - b.x, 0, q[2] - b.z); if (v.length() > 0.05) { v.normalize(); dir = dir ? dir.lerp(v, 1 - Math.exp(-4 * dt)).normalize() : v; } dir ||= V(b.x, 0, b.z).normalize();
        return { p: V(b.x - dir.x * 5.5, Math.max(1.1, b.y + (what === 'six' ? 1.6 : 1.3)), b.z - dir.z * 5.5), l: V(b.x + dir.x * 5, Math.max(0.4, b.y * 0.92), b.z + dir.z * 5), f: 46 };
      });
    } else if (what === 'bowled') {
      add(hit - 0.4, over + 0.65, t => (Math.abs(t - over) < 0.14 ? 0.12 : t < over ? 0.32 : 0.3), (_, k) => ({ p: V(2.5 - k * 0.5, 0.75, 7.9 + k * 0.3), l: V(-0.15, 0.85, 9.6), f: 42 }));
      add(over + 0.8, over + 2.3, 0.7, face(who.by));
    } else if (what === 'lbw') {
      add(hit - 0.4, over + 0.35, t => (Math.abs(t - over) < 0.12 ? 0.13 : 0.32), (_, k) => ({ p: V(2.2 - k * 0.4, 0.8, 7.2 + k * 0.3), l: V(-0.3, 0.6, 9), f: 36 }));
      add(over + 0.4, over + 2, 0.7, (_, k) => ({ p: V(-0.35, 1.75, -10.4 - k * 0.5), l: V(-0.75, 1.6, -13.4), f: 34 }));
    } else if (what === 'caught') {
      add(hit - 0.4, Math.min(hit + 0.35, over - 0.05), near(0.5, 0.45), batter);
      const c = who.by; let side = null;
      add(over - 0.8, over + 1.5, t => (t < over - 0.25 ? 0.6 : t < over + 0.25 ? 0.22 : 0.7), (b, k) => {
        const [x, z] = at(c); if (!side) { const h = Math.hypot(x, z - 9) || 1; side = V((9 - z) / h * 0.45 - x / h, 0, x / h * 0.45 - (z - 9) / h).normalize(); }
        const r = 4.2 - k * 1.3, near = clamp(1 - Math.hypot(b.x - x, b.z - z) / 9, 0, 1); return { p: V(x + side.x * r, 1.65, z + side.z * r), l: V(x, lerp(1.35, clamp(b.y, 1, 2.4), near * 0.4), z), f: 36 };
      });
    } else {
      const e = end === -1 ? -1 : 1; add(over - 0.9, over + 0.7, t => (Math.abs(t - over) < 0.15 ? 0.13 : 0.42), (_, k) => ({ p: V(4.4 - k * 0.6, 1.1, e * (7.6 + k * 0.4)), l: V(0, 0.8, e * 8.7), f: 50 }));
    }
    if (!S.length) return false; this.shots = S; this.i = 0; this.at = S[0].from; this.lead = 0.26; this.cut = true; return true;
  }
  sample(t) {
    const f = this.f; let a = 0, b = f.length - 1; while (b - a > 1) { const m = (a + b) >> 1; f[m].t <= t ? (a = m) : (b = m); }
    const A = f[a], B = f[b], k = clamp((t - A.t) / (B.t - A.t || 1), 0, 1); return { A, B, k, b: A.b.map((v, i) => lerp(v, B.b[i], k)), p: A.p.map((q, i) => [lerp(q[0], B.p[i][0], k), lerp(q[1], B.p[i][1], k), turn(q[2], B.p[i][2], k)]) };
  }
  // Advances and draws one frame. Returns the camera and ball, 'wait' under the opening wipe, or null when it is over.
  step(dt, onPass) {
    if ((this.lead -= dt) > 0) return 'wait';
    let s = this.shots[this.i]; const was = this.at; this.at += dt * (typeof s.speed === 'function' ? s.speed(this.at) : s.speed);
    for (const k of ['hit', 'end']) if (this.m[k] > was && this.m[k] <= this.at) onPass(k);
    if (this.at >= s.to) { if (++this.i >= this.shots.length) return null; s = this.shots[this.i]; this.at = s.from; this.cut = true; }
    const n = this.now = this.sample(this.at), cut = this.cut; this.cut = false;
    this.pl.forEach((q, i) => { const x = n.A.p[i], y = n.B.p[i]; q.oneHand = x[4]; q.at(n.p[i][0], n.p[i][1], n.p[i][2]); q.cur = mix(x[3], y[3], n.k); q.apply(); });
    this.w.setStumps(n.A.s, n.B.s, n.k); const ball = V(...n.b);
    return { ball, trail: n.A.trail && !cut, cut, ...s.cam(ball, (this.at - s.from) / (s.to - s.from), dt) };
  }
}
