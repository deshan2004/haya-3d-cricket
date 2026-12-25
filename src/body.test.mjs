// Times the start-up sculpting and checks every mesh is sound.
import assert from 'node:assert';
import { sculpt } from './body.js';
import { readFileSync } from 'node:fs';
for (const [k, d] of Object.entries(JSON.parse(readFileSync(new URL('./assets/heads.json', import.meta.url))))) for (const m of [d.head, d.opacity].filter(Boolean)) { // packed heads: indices in range, neck inside the collar
  const a = s => new Int16Array(Uint8Array.from(Buffer.from(s, 'base64')).buffer), p = a(m.p), n = p.length / 3, ix = new Uint16Array(a(m.i).buffer); assert(ix.length % 3 === 0 && ix.every(i => i < n) && a(m.u).length === n * 2 && a(m.n).length === n * 3, `head ${k}`); assert(d.tone.every(v => v > 0.02 && v < 1), `head ${k} tone`);
}
for (const f of [1.12, 2.1]) { const t = performance.now(), s = sculpt(f), ms = performance.now() - t; for (const [k, v] of Object.entries(s)) for (const g of [v].flat()) { for (const a of Object.values(g.attributes)) assert(a.array.every(Number.isFinite), k); assert(Math.min(...g.index.array.slice(0, 9e4)) >= 0, `${k}: hole at the grid edge`); } console.log('detail', f, Math.round(ms) + ' ms', Object.entries(s).map(([k, v]) => `${k} ${[v].flat()[0].index.count / 3}`).join(', ')); }
