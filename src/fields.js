// Fields the player sets up: nine fielders on the ground, the bowler and keeper stay where they are.
// Pure maths, no DOM. x+ is the off side; the striker is at z = +8.95.
import { makeField, CREASE_Z } from './sim.js';
export const MAX_OUT = 6, MAX_FIELDS = 3; // the ready-made Spread field also has six outside the circle
const HOLD = [[0, 8.95, 3.5], [0.5, 21, 1.8], [0.35, 11.9, 1.8]]; // batter, keeper to pace, keeper to spin
const ringOf = (x, z) => Math.hypot(x, Math.max(Math.abs(z) - 10.06, 0));
export const outside = (x, z) => ringOf(x, z) > 27.4;
export const outCount = pos => pos.filter(p => outside(...p)).length;
// a ready-made field to start from; someone standing right on the circle counts as inside it
export const preset = name => makeField(name, 'pace').slice(2).map(f => { const r = ringOf(f.x, f.z), k = r > 27.4 && r < 29 ? 27.2 / r : 1; return [f.x * k, Math.abs(f.z) < 10.06 ? f.z : f.z * k]; });
export function placeName(x, z) {
  const a = Math.atan2(x, CREASE_Z - z) * 180 / Math.PI, m = Math.abs(a), r = Math.hypot(x, CREASE_Z - z), o = outside(x, z), n = (deep, mid, near, d = 10) => (o ? deep : r < d ? near : mid);
  if (a >= 0) return m < 32 ? n('Long-off', 'Mid-off', 'Silly mid-off', 13) : m < 70 ? n('Deep cover', 'Cover', 'Silly point') : m < 105 ? n('Deep point', 'Point', 'Silly point') : m < 126 ? n('Deep back point', 'Backward point', 'Gully', 20) : n('Third man', 'Short third', m < 150 ? 'Gully' : 'Slip', 20);
  return m < 32 ? n('Long-on', 'Mid-on', 'Silly mid-on', 13) : m < 72 ? n('Deep midwicket', 'Midwicket', 'Short leg') : m < 105 ? n('Deep square leg', 'Square leg', 'Short leg') : m < 126 ? n('Deep back square', 'Backward square', 'Short leg') : n('Fine leg', 'Short fine leg', 'Leg slip', 15);
}
const clear = (pos, i, x, z) => !(Math.abs(x) < 2.19 && z > -21.5 && z < 12) && HOLD.every(([a, b, r]) => Math.hypot(x - a, z - b) > r - 0.01) && pos.every((p, k) => k === i || Math.hypot(x - p[0], z - p[1]) > 2.19);
// Move fielder i towards (x, z). Gives the nearest allowed spot, or null when there is no room.
export function moveTo(pos, i, x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null; let full = false; const others = pos.filter((_, k) => k !== i);
  for (let n = 0; n < 12; n++) {
    const m = Math.hypot(x, z); if (m > 60) { x *= 60 / m; z *= 60 / m; }
    if (outside(x, z) && outCount(others) >= MAX_OUT) { full = true; const q = 27.2 / ringOf(x, z), e = Math.max(Math.abs(z) - 10.06, 0); x *= q; if (e) z = Math.sign(z) * (10.06 + e * q); }
    if (Math.abs(x) < 2.2 && z > -21.5 && z < 12) x = x < 0 ? -2.2 : 2.2; // off the pitch and the run-up
    for (const [a, b, r] of [...HOLD, ...others.map(p => [p[0], p[1], 2.2])]) { const d = Math.hypot(x - a, z - b); if (d < r) { const u = d > 0.01 ? (x - a) / d : 1, v = d > 0.01 ? (z - b) / d : 0; x = a + u * r; z = b + v * r; } }
    if (clear(pos, i, x, z) && Math.hypot(x, z) < 60.01 && !(outside(x, z) && outCount(others) >= MAX_OUT)) return { x, z, full };
  }
  return null;
}
// Saved fields can be missing or damaged. Anything that is not nine allowed places is dropped.
export function cleanFields(s) {
  return (Array.isArray(s) ? s : []).filter(f => Array.isArray(f?.pos) && f.pos.length === 9 && f.pos.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.hypot(...p) < 60.1) && f.pos.every((p, i) => clear(f.pos, i, ...p)) && outCount(f.pos) <= MAX_OUT)
    .slice(0, MAX_FIELDS).map((f, i) => ({ name: String(f.name || '').trim().slice(0, 12) || `Field ${i + 1}`, pos: f.pos.map(p => [...p]) }));
}
export const useField = (f, kind) => makeField('balanced', kind).map((p, i) => { if (i < 2) return p; const [x, z] = f.pos[i - 2]; return { ...p, role: placeName(x, z), x, z, hx: x, hz: z }; });
