// Camera angles the player can choose and adjust. p: where the camera stands, l: where it looks, f: lens
// (degrees), c: how much wider the lens may go on a tall screen. Pure data and maths, no DOM.
export const VIEWS = {
  bat: {
    classic: { n: 'Classic', p: [0.3, 3.3, 17.6], l: [0.05, 0.1, 1], f: 34, c: 1.5 },
    close: { n: 'Close', p: [0.6, 3.6, 14.9], l: [-0.05, 0.2, 4.4], f: 38, c: 1.5 },
    high: { n: 'High', p: [0.3, 10, 23], l: [0, 0, -3], f: 31, c: 1.5 },
    tv: { n: 'TV', p: [-0.2, 6.4, -31], l: [0, -0.15, 3.4], f: 16.5, c: 2.1 },
  },
  bowl: {
    tv: { n: 'TV', p: [-0.2, 6.4, -31], l: [0, -0.15, 3.4], f: 16.5, c: 2.1 },
    bowler: { n: 'Bowler', p: [1.9, 3, -6.5], l: [0, 0, 6], f: 27, c: 1.8, run: true }, // p.z: behind the bowler, all the way in
    high: { n: 'High', p: [0, 15, -30], l: [0, 0, 2], f: 24, c: 2 },
    keeper: { n: 'Keeper', p: [0.3, 3.3, 17.6], l: [0.05, 0.1, 1], f: 34, c: 1.5 },
  },
  ball: { follow: { n: 'Follow' }, close: { n: 'Close' }, tv: { n: 'TV' }, high: { n: 'High' } },
  run: { window: { n: 'Window' }, full: { n: 'Full screen' }, off: { n: 'Off' } },
};
// h: metres up, d: distance, a: degrees round, t: look up or down (metres), z: zoom
export const DIALS = { h: ['Height', -3, 9, 0.1, 0], d: ['Distance', 0.6, 1.5, 0.01, 1], a: ['Angle', -40, 40, 1, 0], t: ['Look up or down', -3, 3, 0.05, 0], z: ['Zoom', 0.6, 1.8, 0.01, 1] };
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
export const flat = () => Object.fromEntries(Object.entries(DIALS).map(([k, d]) => [k, d[4]]));
// Saved cameras can be missing or damaged: keep what makes sense, fill in the rest.
export function cleanCams(s) {
  const out = {};
  for (const [w, vs] of Object.entries(VIEWS)) {
    const o = s?.[w] || {}, ks = Object.keys(vs); out[w] = { view: ks.includes(o.view) ? o.view : ks[0], adj: {} };
    for (const k of ks) { const a = o.adj?.[k]; if (a) out[w].adj[k] = Object.fromEntries(Object.entries(DIALS).map(([q, d]) => [q, Number.isFinite(a[q]) ? lim(a[q], d[1], d[2]) : d[4]])); }
  }
  return out;
}
// Apply the player's changes to a camera pose { p, l, f } (plain x, y, z objects), in place.
export function adjust(o, a) {
  if (!a) return o; const { p, l } = o, r = a.a * Math.PI / 180, x = (p.x - l.x) * a.d, z = (p.z - l.z) * a.d, c = Math.cos(r), s = Math.sin(r);
  p.x = l.x + x * c + z * s; p.z = l.z - x * s + z * c; p.y = Math.max(0.6, l.y + (p.y - l.y) * a.d + a.h);
  const q = Math.hypot(p.x, p.z); if (q > 72) { p.x *= 72 / q; p.z *= 72 / q; } // stay in front of the stands
  l.y += a.t; o.f = lim(o.f / a.z, 5, 80); return o;
}
