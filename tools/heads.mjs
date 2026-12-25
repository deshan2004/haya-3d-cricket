// Cuts the heads out of the Microsoft Rocketbox avatars (MIT) and packs them for the game.
// Usage: node tools/heads.mjs <folder with the .fbx and .tga files>   (macOS: uses sips for images)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
globalThis.window = globalThis; globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {} }) };
const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
const dir = process.argv[2], out = {}, OY = 1.683, OZ = 0.0225, V = 0.36; // V: half-range of the packed coordinates
for (const [n, id] of [['01', 'm021'], ['02', 'm301'], ['03', 'm300'], ['04', 'm026']]) {
  const b = readFileSync(`${dir}/Sports_Male_${n}.fbx`), root = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); root.updateMatrixWorld(true);
  let mesh; root.traverse(o => { if (o.isMesh) mesh = o; });
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, mats = [mesh.material].flat().map(m => m.name);
  for (const part of ['head', 'opacity']) {
    const mi = mats.indexOf(`${id}_${part}`); if (mi < 0) continue; const pos = [], nor = [], uv = [], ix = [], seen = new Map();
    for (const q of g.groups) if (q.materialIndex === mi) for (let i = q.start; i < q.start + q.count; i += 3) {
      if (Math.max(P.getY(i), P.getY(i + 1), P.getY(i + 2)) < 148.5) continue;
      for (let k = i; k < i + 3; k++) { const v = [P.getX(k) / 100, P.getY(k) / 100 - OY, P.getZ(k) / 100 - OZ, N.getX(k), N.getY(k), N.getZ(k), U.getX(k), U.getY(k)], key = v.map(x => x.toFixed(4)).join(); let j = seen.get(key); if (j === undefined) { j = pos.length / 3; seen.set(key, j); pos.push(...v.slice(0, 3)); nor.push(...v.slice(3, 6)); uv.push(...v.slice(6)); } ix.push(j); }
    }
    for (let i = 0; i < pos.length; i += 3) if (part === 'head' && pos[i + 1] < -0.105) { // slim the neck so it sits inside the collar
      pos[i + 1] = Math.max(pos[i + 1], -0.215); const t = Math.min(1, (-0.105 - pos[i + 1]) / 0.04), z = pos[i + 2] + 0.022, r = Math.hypot(pos[i], z), k = r > 0.03 ? 1 + (0.0585 / r - 1) * t : 1; pos[i] *= k; pos[i + 2] = z * k - 0.022;
    }
    const lim = [0, 1, 2].map(a => { const s = pos.filter((_, i) => i % 3 === a); return [Math.min(...s), Math.max(...s)].map(x => +x.toFixed(3)); });
    const ring = pos.reduce((r, _, i) => { if (i % 3 === 0 && pos[i + 1] < lim[1][0] + 0.03) r = Math.max(r, Math.abs(pos[i])); return r; }, 0);
    const uvr = [Math.min(...uv), Math.max(...uv)]; console.log(n, part, 'tris', ix.length / 3, 'verts', pos.length / 3, 'x/y/z', JSON.stringify(lim), 'neck half-width', ring.toFixed(3), 'uv', uvr.map(x => x.toFixed(2)).join('..'));
    const pack = (a, s) => Buffer.from(Int16Array.from(a, v => Math.round(Math.max(-1, Math.min(1, v / s)) * 32767)).buffer).toString('base64');
    (out[n] ??= {})[part] = { p: pack(pos, V), n: pack(nor, 1), u: pack(uv, 2), i: Buffer.from(Uint16Array.from(ix).buffer).toString('base64') };
  }
  const t = readFileSync(`${dir}/${id}_head_color.tga`), up = t[17] & 32, sum = [0, 0, 0]; let cnt = 0;
  for (const [x0, x1, y0, y1] of [[660, 800, 760, 880], [1250, 1390, 760, 880], [900, 1150, 1240, 1400]]) for (let y = y0; y < y1; y += 4) for (let x = x0; x < x1; x += 4) { const o = 18 + t[0] + ((up ? y : 2047 - y) * 2048 + x) * 3; for (let c = 0; c < 3; c++) sum[c] += (t[o + 2 - c] / 255) ** 2.2; cnt++; }
  out[n].tone = sum.map(v => +(v / cnt).toFixed(4)); console.log(n, 'skin', out[n].tone);
  const img = (src, dst, size, q) => execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', String(q), '-Z', String(size), `${dir}/${src}.tga`, '--out', `src/assets/${dst}.jpg`], { stdio: 'ignore' });
  img(`${id}_head_color`, `face${n}`, 1024, 84); img(`${id}_head_normal`, `bump${n}`, 1024, 80);
}
execFileSync('sips', ['-s', 'format', 'png', '-Z', '512', `${dir}/m300_opacity_color.tga`, '--out', 'src/assets/locks03.png'], { stdio: 'ignore' });
writeFileSync('src/assets/heads.json', JSON.stringify(out));
