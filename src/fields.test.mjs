import assert from 'node:assert';
import { preset, moveTo, cleanFields, outCount, placeName, useField, MAX_OUT } from './fields.js';
import { FIELDS } from './sim.js';
for (const n of Object.keys(FIELDS)) { const p = preset(n); assert.equal(cleanFields([{ name: n, pos: p }]).length, 1, n); assert(outCount(p) <= MAX_OUT); console.log(n, outCount(p), FIELDS[n].pos.map((q, i) => `${q[0]}=${placeName(...p[i])}`).filter(t => t.split('=')[0] !== t.split('=')[1]).join(', ')); }
// 40,000 random drags must always leave a field that can be used
let none = 0; const p = preset('balanced');
for (let n = 0; n < 40000; n++) { const i = Math.random() * 9 | 0, r = moveTo(p, i, (Math.random() - .5) * 160, (Math.random() - .5) * 160 * (n % 3 ? 1 : .2)); if (!r) { none++; continue; } p[i] = [r.x, r.z]; if (n % 40 === 0) assert.equal(cleanFields([{ name: 'x', pos: p }]).length, 1); }
assert(none < 400, `no room ${none}`); assert.equal(cleanFields([{ pos: [[0, 0]] }, null, 3]).length, 0); assert.deepEqual(cleanFields('x'), []); assert.equal(moveTo(p, 0, NaN, 1), null);
const f = useField({ pos: p }, 'spin'); assert.equal(f.length, 11); assert.equal(f[1].role, 'Keeper'); assert.equal(f[5].hx, p[3][0]);
console.log('fields ok, no room', none);
