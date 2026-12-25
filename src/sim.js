// Pure game physics: no rendering, no DOM. Units: metres, seconds.
// Pitch runs along z. Striker's stumps at z=+10.06, bowler's at z=-10.06.
// +x is the off side (all batters are right-handed).
import { DELIVERIES } from './data.js';

export const G = 9.81, STUMP_Z = 10.06, CREASE_Z = 8.84, CONTACT_Z = 8.5, BOUNDARY = 65;
export const BALL_R = 0.055, SWING = 0.16, RUN_TIME = 2.8;
const R = Math.random;
export const rand = (a, b) => a + R() * (b - a);
export const gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = a => a[Math.floor(R() * a.length)];

/* ---------- delivery ---------- */
export function makeDelivery({ type, x, z, paceMul = 1 }) {
  const d = DELIVERIES[type], v = d.v * paceMul;
  const spin = d.kind === 'spin';
  const o = { x: spin ? 0.4 : 0.35, y: 2.15, z: -8.7 };
  const t1 = (z - o.z) / v;
  const vy0 = (BALL_R - o.y + 0.5 * G * t1 * t1) / t1;
  const vx0 = (x - o.x - 0.5 * d.ax * t1 * t1) / t1;
  const vy2 = -(vy0 - G * t1) * (spin ? 0.52 : 0.6);
  const vz2 = v * 0.87, vx2 = (vx0 + d.ax * t1) * 0.9 + d.dev;
  const at = t => {
    if (t <= t1) return { x: o.x + vx0 * t + 0.5 * d.ax * t * t, y: o.y + vy0 * t - 0.5 * G * t * t, z: o.z + v * t };
    const s = t - t1;
    let y = BALL_R + vy2 * s - 0.5 * G * s * s;
    if (y < BALL_R) y = BALL_R;
    return { x: x + vx2 * s, y, z: z + vz2 * s };
  };
  const timeAt = zz => zz <= z ? (zz - o.z) / v : t1 + (zz - z) / vz2;
  const tContact = timeAt(CONTACT_Z);
  return {
    type, kind: d.kind, x, z, v, t1, at, timeAt, tContact,
    contact: at(tContact), stumps: at(timeAt(STUMP_Z)),
    kmh: Math.round(spin ? v * 5.6 : v * 5.4),
  };
}
export const hitsStumps = d => Math.abs(d.stumps.x) < 0.17 && d.stumps.y < 0.76;
export const isWide = d => d.contact.x > 1.05 || d.contact.x < -0.72;

/* ---------- bat on ball ---------- */
// err: seconds, negative = early. aim: radians, 0 = straight back past the bowler, + = off side.
export function resolveShot({ err, aim, shot, d, window = 1 }) {
  const a = Math.abs(err) / window, c = d.contact;
  const grade = a < 0.036 ? 'perfect' : a < 0.078 ? 'good' : err < 0 ? 'early' : 'late';
  if (c.x > 1.25 || c.x < -0.95 || c.y > 2.1) return { kind: 'miss', grade: 'reach' };
  const fire = (dir, speed, elev) => ({
    x: Math.sin(dir) * Math.cos(elev) * speed, y: Math.sin(elev) * speed, z: -Math.cos(dir) * Math.cos(elev) * speed,
  });
  const edge = () => {
    const inner = R() < 0.3;
    const dir = inner ? -rand(2.3, 2.9) : rand(2.55, 3.2);
    return { kind: 'edge', grade, vel: fire(dir, rand(13, 21), rand(-0.05, 0.3)) };
  };
  if (shot === 'defend') {
    if (a > 0.2) return { kind: 'miss', grade };
    if (a > 0.15) return edge();
    return { kind: 'hit', grade, vel: fire(clamp(aim, -0.9, 0.9) + rand(-0.3, 0.3), rand(3, 7), -0.15) };
  }
  if (a > 0.165) return { kind: 'miss', grade };
  if (a > 0.128) return R() < 0.45 ? { kind: 'miss', grade } : edge();

  // How natural is this direction for this line and length?
  const short = clamp((5 - d.z) / 6, 0, 1);
  const natural = clamp((c.x - 0.1) * 1.6, -1.1, 1.1);
  let off = Math.abs(aim - natural);
  if (short > 0.4 && Math.abs(aim) > 0.7) off *= 0.55;
  const fit = clamp(1.12 - Math.max(0, off - 0.9) * 0.24 - (d.z > 7 ? 0.12 : 0), 0.62, 1);
  const q = clamp(1 - Math.max(0, a - 0.03) / 0.13, 0, 1);
  const power = (0.45 + 0.55 * q) * fit;
  const dir = aim + err * 3.4 / window + gauss() * (0.03 + 0.11 * (1 - q) + 0.08 * (1 - fit));
  if (shot === 'loft') {
    const elev = 0.6 + (1 - q) * rand(0.05, 0.5) + rand(-0.05, 0.06);
    return { kind: 'hit', grade, power, vel: fire(dir, 14 + 20.5 * power + rand(-1.6, 1.2), elev) };
  }
  const pop = R() < (1 - q) * 0.4 ? rand(0.12, 0.34) : rand(-0.1, 0.02);
  return { kind: 'hit', grade, power, vel: fire(dir, 12 + 24 * power + rand(-1.5, 1.5), pop) };
}

/* ---------- fields ---------- */
const deg = Math.PI / 180;
const place = (a, r) => {
  let x = Math.sin(a * deg) * r, z = CREASE_Z - Math.cos(a * deg) * r;
  const m = Math.hypot(x, z); if (m > 60) { x *= 60 / m; z *= 60 / m; }
  return { x, z };
};
export const FIELDS = {
  attack:   { name: 'Attack',   pos: [['Slip', 164, 13], ['Gully', 135, 14], ['Point', 88, 24], ['Cover', 48, 26], ['Mid-off', 16, 28], ['Mid-on', -18, 28], ['Midwicket', -52, 25], ['Square leg', -92, 24], ['Fine leg', -145, 48]] },
  balanced: { name: 'Balanced', pos: [['Slip', 164, 13], ['Point', 86, 26], ['Cover', 46, 29], ['Mid-off', 14, 31], ['Mid-on', -18, 31], ['Midwicket', -52, 29], ['Deep square', -84, 57], ['Fine leg', -142, 50], ['Third man', 143, 50]] },
  defend:   { name: 'Spread',   pos: [['Point', 92, 28], ['Cover', 42, 29], ['Deep cover', 68, 58], ['Long-off', 17, 68], ['Long-on', -17, 68], ['Deep midwicket', -50, 64], ['Deep square', -88, 57], ['Midwicket', -45, 28], ['Third man', 143, 50]] },
};
export function makeField(name, kind) {
  const f = FIELDS[name].pos.map(([role, a, r]) => {
    if (kind === 'spin' && role === 'Slip') r = 4.5;
    return { role, ...place(a, r) };
  });
  return [
    { role: 'Bowler', x: 0.6, z: -5.5 },
    { role: 'Keeper', x: kind === 'spin' ? 0.35 : 0.5, z: kind === 'spin' ? 11.9 : 21 },
    ...f,
  ].map((p, i) => ({ ...p, hx: p.x, hz: p.z, i, state: 'ready', yaw: 0, moving: 0 }));
}

/* ---------- ball in play ---------- */
export function stepBall(b, dt) {
  const { p, v } = b;
  if (b.rolling) {
    const s = Math.hypot(v.x, v.z);
    const ns = Math.max(0, s - (2.1 + 0.13 * s) * dt), k = s ? ns / s : 0;
    v.x *= k; v.z *= k; p.x += v.x * dt; p.z += v.z * dt; p.y = BALL_R;
    return;
  }
  const s = Math.hypot(v.x, v.y, v.z), k = 0.0058 * s * dt;
  v.x -= v.x * k; v.y -= v.y * k + G * dt; v.z -= v.z * k;
  p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
  if (p.y < BALL_R && v.y < 0) {
    p.y = BALL_R; b.bounced = true; b.justBounced = true;
    v.y *= -0.48; v.x *= 0.86; v.z *= 0.86;
    if (v.y < 0.9) { v.y = 0; b.rolling = true; }
  }
}

// The ball is stepped at one fixed rate, in the match and when fielders judge where to go. With different
// steps the two paths drift apart and fielders wait where the ball never comes.
const H = 1 / 120;
export class Play {
  constructor({ pos, vel, field, autoRun = true, margin = 0.3, edge = false }) {
    this.ball = { p: { ...pos }, v: { ...vel }, bounced: false, rolling: false };
    this.f = field; this.auto = autoRun; this.margin = margin; this.edge = edge;
    this.t = 0; this.mode = 'free'; this.run = { active: false, p: 0, count: 0 };
    this.done = null; this.events = []; this.path = [{ x: pos.x, z: pos.z }];
    this.tried = new Set(); this.wantRun = false;
    this.speed = 6.8; this.acc = 0; this.was = { ...pos };
    this.plan(0.32);
  }
  plan(react) {
    const c = { p: { ...this.ball.p }, v: { ...this.ball.v }, bounced: this.ball.bounced, rolling: this.ball.rolling };
    let best = null; this.landing = null; this.boundaryT = null;
    const h = H, cand = [];
    for (let t = 0; t < 12; t += h) {
      const was = c.bounced; stepBall(c, h);
      if (!was && c.bounced) this.landing = { x: c.p.x, z: c.p.z, t: this.t + t };
      if (Math.hypot(c.p.x, c.p.z) > BOUNDARY) { this.boundaryT = this.t + t; break; }
      if (c.p.y > (c.bounced || c.v.y > 0 || Math.hypot(c.p.x, c.p.z) > 57 ? 2.3 : 1.5)) continue; // let a high ball drop to chest height, unless the rope is near
      for (const f of this.f) {
        if (f.out || cand[f.i]) continue;
        const r = this.edge && f.role === 'Keeper' ? 0.15 : react;
        if (t < (f.stun || 0)) continue;
        const reach = Math.max(0, t - r - (f.stun || 0)) * this.speed + 0.7;
        if (Math.hypot(f.x - c.p.x, f.z - c.p.z) <= reach) {
          cand[f.i] = { f, t: this.t + t, x: c.p.x, z: c.p.z, air: !c.bounced };
          if (!best || cand[f.i].t < best.t) best = cand[f.i];
        }
      }
      if (best && t > best.t - this.t + 1) break;
    }
    this.best = best; this.react = this.t + react;
    this.f.forEach(f => { if (f.state === 'chase' || f.state === 'back') f.state = 'ready'; });
    if (best) { best.f.state = 'chase'; best.f.tx = best.x; best.f.tz = best.z; }
    else if (this.landing || this.boundaryT) { // nobody gets there: nearest one gives chase
      const e = { x: c.p.x * 0.96, z: c.p.z * 0.96 };
      const n = [...this.f].sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0];
      n.state = 'chase'; n.tx = e.x; n.tz = e.z;
    }
    // keeper and bowler cover the stumps
    for (const f of this.f) if (f.state !== 'chase') {
      if (f.role === 'Keeper') { f.state = 'back'; f.tx = 0.3; f.tz = STUMP_Z + 0.7; }
      if (f.role === 'Bowler') { f.state = 'back'; f.tx = 0.3; f.tz = -STUMP_Z - 0.7; }
    }
    // someone else covers when the keeper or bowler goes for the ball
    const gone = this.f.find(f => f.state === 'chase' && f.i < 2);
    if (gone) { const z = (gone.i ? 1 : -1) * (STUMP_Z + 0.7), c = this.near(0.3, z, f => f.i > 1); if (c) { c.state = 'back'; c.tx = 0.3; c.tz = z; } }
  }
  near(x, z, ok) { let b = null, m = 1e9; for (const f of this.f) { const d = Math.hypot(f.x - x, f.z - z); if (ok(f) && d < m) { m = d; b = f; } } return b; }
  // where to draw the ball between two steps
  look() { const k = clamp(this.acc / H, 0, 1), a = this.was, b = this.ball.p; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }; }
  returnTime() { // when could the ball be back at the stumps?
    if (this.mode === 'throw') return this.throw.t1;
    if (this.mode === 'back') return this.t;
    const b = this.best; if (!b) return Infinity;
    const p = this.mode === 'held' ? this.ball.p : b;
    const t = this.mode === 'held' ? this.releaseT : b.t + 0.6;
    return t + this.throwTime(p).time;
  }
  throwTime(p) {
    const dS = Math.hypot(p.x, p.z - STUMP_Z), dN = Math.hypot(p.x, p.z + STUMP_Z);
    const d = Math.min(dS, dN);
    return { end: dS < dN ? 1 : -1, time: 0.12 + d / 25 };
  }
  requestRun() {
    if (this.done || this.mode === 'back') return false;
    if (this.run.active) { this.wantRun = this.run.p > 0.5; return this.wantRun; }
    this.run.active = true; this.run.p = 0; this.events.push('run'); return true;
  }
  think() {
    if (!this.auto || this.run.active || this.done || this.t < 0.25 || this.run.count >= 3) return;
    if (this.best && this.best.air && !this.ball.bounced && this.best.t - this.t < 1.6) return;
    if (this.edge && !this.ball.bounced) return;
    if (this.returnTime() - this.t > RUN_TIME + this.margin) this.requestRun();
  }
  finish(r) { this.done = { runs: this.run.count, ...r }; this.events.push('done'); }
  step(dt) { this.acc += dt; while (this.acc >= H - 1e-9 && !this.done) { this.acc -= H; Object.assign(this.was, this.ball.p); this.tick(H); } }
  tick(dt) {
    this.t += dt;
    const b = this.ball;
    // runners
    if (this.run.active) {
      this.run.p += dt / RUN_TIME;
      if (this.run.p >= 1) {
        this.run.active = false; this.run.p = 0; this.run.count++; this.events.push('ran');
        if (this.wantRun) { this.wantRun = false; this.requestRun(); }
        if (this.mode === 'back') return this.finish({});
      }
    }
    this.think();
    // ball
    if (this.mode === 'free') {
      stepBall(b, dt);
      if (b.justBounced) { b.justBounced = false; this.events.push('bounce'); }
      const r = Math.hypot(b.p.x, b.p.z);
      const l = this.path[this.path.length - 1];
      if (Math.hypot(l.x - b.p.x, l.z - b.p.z) > 2) this.path.push({ x: b.p.x, z: b.p.z });
      if (r >= BOUNDARY) return this.finish({ runs: b.bounced ? 4 : 6, boundary: b.bounced ? 4 : 6 });
      if (this.t > 14) return this.finish({});
      // it got past, or nobody is after it: think again
      if (!this.boundaryT || this.best) { const b2 = this.best; if (!b2 ? this.t > this.react + 1 : this.t > b2.t + 0.12 && !(b2.f.stun > 0)) this.plan(0); }
    } else if (this.mode === 'held') {
      const h = this.holder; b.p.x = h.x; b.p.z = h.z; b.p.y = 1.2;
      if (this.t >= this.releaseT) {
        const { end, time } = this.throwTime(h);
        const sz = end * (STUMP_Z + 0.7), own = Math.hypot(h.x, h.z - end * STUMP_Z) < 1.8, c = own ? h : this.near(0.3, sz, f => f !== h);
        this.recv = c && Math.hypot(c.x - 0.3, c.z - sz) < 6 ? c : null; if (this.recv && !own) { c.state = 'back'; c.tx = 0.3; c.tz = sz; }
        this.throw = { x: h.x, z: h.z, end, t0: this.t, t1: this.t + time };
        this.mode = 'throw'; h.state = 'throw'; h.stateT = this.t; this.events.push('throw');
      }
    } else if (this.mode === 'throw') {
      const w = this.throw, k = clamp((this.t - w.t0) / (w.t1 - w.t0), 0, 1), T = w.t1 - w.t0;
      b.p.x = w.x * (1 - k); b.p.z = w.z + (w.end * (STUMP_Z + 0.15) - w.z) * k;
      b.p.y = 1.7 * (1 - k) + 0.7 * k + 0.5 * G * T * T * k * (1 - k) * 0.55;
      if (k >= 1) {
        this.mode = 'back'; this.events.push('gather');
        if (this.run.active && this.run.p < 0.93) {
          // Runner heading to the striker's end on an odd-numbered run is the non-striker.
          const even = this.run.count % 2 === 0;
          const who = (w.end === 1) === even ? 'nonStriker' : 'striker';
          return this.finish({ out: 'runout', who, end: w.end });
        }
        if (!this.run.active) return this.finish({});
      }
    }
    // fielders
    for (const f of this.f) {
      f.moving = 0;
      if (f.stun > 0) { f.stun -= dt; continue; }
      if (f.state === 'chase' || f.state === 'back') {
        if (this.t < this.react && !(this.edge && f.role === 'Keeper')) continue;
        const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz);
        if (d > 0.12) {
          const s = Math.min(d, this.speed * (f.state === 'back' ? 0.8 : 1) * dt);
          let nx = f.x + dx / d * s, nz = f.z + dz / d * s; const q = Math.min(1, (BOUNDARY - 0.75) / Math.hypot(nx, nz)); nx *= q; nz *= q; // slide along the rope, never over it
          if (q === 1 || Math.hypot(nx - f.x, nz - f.z) > s * 0.2) { f.x = nx; f.z = nz; f.moving = 1; f.yaw = Math.atan2(dx, dz); }
        }
      }
      if (this.mode === 'free' && !this.tried.has(f.i) && this.t > 0.16) {
        // take it at the nearest point, not the moment it comes within an arm's length
        const d = Math.hypot(f.x - b.p.x, f.z - b.p.z), past = d >= (f.pd ?? 9) - 1e-4; f.pd = d;
        if (d < 1.0 && b.p.y < 2.45 && (past || d < 0.4) && (b.bounced || b.v.y > 0 || b.p.y < 1.6 || Math.hypot(b.p.x, b.p.z) > 57 || (past && d > 0.6))) this.attempt(f, d);
      }
    }
  }
  attempt(f, d) {
    const b = this.ball, s = Math.hypot(b.v.x, b.v.y, b.v.z);
    this.tried.add(f.i); f.dive = d > 0.72 && b.p.y < 1.3 && s > 6;
    if (!b.bounced) {
      let p = 0.96 - Math.max(0, s - 16) * 0.012 - (d > 0.75 ? 0.12 : 0) - Math.max(0, 0.7 - this.t) * 0.35;
      if (this.noCatch) p = Math.min(p, 1);
      if (R() < p) {
        this.hold(f);
        if (!this.noCatch) return this.finish({ runs: 0, out: 'caught', who: 'striker', by: f });
        return;
      }
      this.events.push('drop');
    } else if (R() < 0.975 - Math.max(0, s - 20) * 0.012) { this.hold(f); return; }
    else this.events.push('fumble');
    b.v.x *= 0.3; b.v.z *= 0.3; b.v.y = 1.5; f.stun = 0.7; f.state = 'ready';
    this.plan(0.25); this.tried.delete(f.i); f.retry = true;
  }
  hold(f) {
    this.f.forEach(o => { if (o !== f && o.state === 'chase') o.state = 'ready'; });
    this.from = { ...this.ball.p }; this.mode = 'held'; this.holder = f; f.state = 'hold'; f.stateT = this.t;
    this.releaseT = this.t + (this.t > 2.5 ? 0.6 : 0.5) + (f.dive ? 0.45 : 0); this.events.push('field');
  }
}

/* ---------- AI ---------- */
export function aiDelivery(kind, lvl, ctx) {
  const types = Object.keys(DELIVERIES).filter(k => DELIVERIES[k].kind === kind);
  const type = R() < 0.4 ? types[0] : pick(types);
  const r = R(), s = lvl.aiSpread;
  let z = kind === 'spin' ? 4.6 : 4;
  if (kind === 'pace') { if (r < (ctx.death ? 0.35 : 0.12)) z = 7.6; else if (r < 0.3) z = 0; else if (r < 0.5) z = 5.8; }
  else if (r < 0.25) z = 6.4;
  const dd = DELIVERIES[type];
  // Aim off for the movement so the ball finishes near off stump.
  const end = rand(-0.05, 0.42) + (R() < 0.12 ? rand(-0.4, 0.4) : 0);
  const x = end - dd.dev * (CONTACT_Z - z) / dd.v + gauss() * 0.11 * (s + 0.3);
  return { type, x: clamp(x, -0.9, 1.1), z: clamp(z + gauss() * s, -1.5, 8) };
}

// Decides how the computer plays a delivery.
export function aiShot(d, lvl, ctx) {
  const c = d.contact, on = hitsStumps(d);
  if (isWide(d) && R() < 0.8) return { shot: 'leave' };
  if (!on && c.x > 0.6 && R() < 0.2) return { shot: 'leave' };
  let hard = 0;
  if (d.z > 6.8) hard += 0.022;
  if (d.z > 3 && d.z < 5.4) hard += 0.009;
  if (d.z < 1) hard += 0.006;
  hard += Math.abs(DELIVERIES[d.type].dev) * 0.004 + (ctx.quality || 0) * 0.016 + (ctx.surprise ? 0.013 : 0);
  if (d.z > 8) hard -= 0.02;
  const settled = Math.min(0.012, (ctx.faced || 0) * 0.0012);
  const sigma = lvl.aiSigma * 0.82 + hard - settled + (ctx.tail ? 0.02 : 0);
  const agg = clamp(0.3 + ctx.aggression, 0.08, 0.92);
  const err = gauss() * sigma;
  if (R() > agg + 0.42) return { shot: 'defend', err, aim: rand(-0.4, 0.4) };
  // pick the widest gap out of a few natural options
  const natural = clamp((c.x - 0.1) * 1.6, -1.1, 1.1);
  let best = null;
  for (let i = 0; i < 6; i++) {
    const aim = clamp(natural + gauss() * 0.8, -2.2, 2.2);
    let gap = 9;
    for (const f of ctx.field) {
      if (f.i < 2) continue;
      const a = Math.atan2(f.x, CREASE_Z - f.z);
      gap = Math.min(gap, Math.abs(Math.atan2(Math.sin(a - aim), Math.cos(a - aim))));
    }
    if (!best || gap > best.gap) best = { aim, gap };
  }
  return { shot: R() < agg * 0.55 ? 'loft' : 'ground', err, aim: best.aim };
}
