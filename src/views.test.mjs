import assert from 'node:assert';
import { VIEWS, DIALS, cleanCams, adjust, flat } from './views.js';
const c = cleanCams({ bat: { view: 'nope', adj: { tv: { h: 999, z: 'x' }, bad: {} } }, bowl: 7 });
assert.equal(c.bat.view, 'classic'); assert.equal(c.bat.adj.tv.h, DIALS.h[2]); assert.equal(c.bat.adj.tv.z, 1); assert(!c.bat.adj.bad); assert.equal(c.run.view, 'window'); assert.deepEqual(cleanCams(null), cleanCams({}));
const mk = v => ({ p: { x: v.p[0], y: v.p[1], z: v.p[2] }, l: { x: v.l[0], y: v.l[1], z: v.l[2] }, f: v.f });
for (const w of ['bat', 'bowl']) for (const v of Object.values(VIEWS[w])) {
  const a = adjust(mk(v), flat()), b = mk(v); for (const k of 'xyz') assert(Math.abs(a.p[k] - b.p[k]) < 1e-9); // no change by default
  for (const h of [-3, 9]) for (const d of [0.6, 1.5]) for (const g of [-40, 40]) { const q = adjust(mk(v), { h, d, a: g, t: 0, z: 1.8 }); assert(q.p.y >= 0.6 && Math.hypot(q.p.x, q.p.z) <= 72.01 && q.f >= 5); }
}
console.log('views ok');
