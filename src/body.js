// Human geometry sculpted from smooth distance fields, meshed once at start-up
// and shared by every player. Colour, kit and face detail are painted per pixel.
import * as THREE from 'three';

export const THIGH = 0.405, SHIN = 0.385, UARM = 0.29, FARM = 0.265;
export const SH = [0.2, 1.35, 0], AD = [0.643, -0.766, 0], HIP = [0.09, 0.87, 0];
const len = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c), // Math.hypot is several times slower
  mix = (a, b, t) => a + (b - a) * t, cl = v => Math.max(0, Math.min(1, v));
export const sstep = (a, b, v) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = len(a, b, d), m = len(a / r[0], b / r[1], d / r[2]); return m < 1e-6 ? -Math.min(...r) : k * (k - 1) / m; };
const cone = (x, y, z, a, b, r1, r2) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = cl(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)); return len(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - mix(r1, r2, t); };
const box = (x, y, z, c, h, r) => { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return len(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; };

function surface(f, lo, hi, h, reach = 0.012) { // naive surface nets
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / h) + 1), [nx, ny, nz] = n, id = (i, j, k) => i + nx * (j + ny * k), v = new Float32Array(nx * ny * nz);
  // sample in 4x4x4 blocks and skip any block whose centre is well clear of the surface
  for (let K = 0; K < nz; K += 4) for (let J = 0; J < ny; J += 4) for (let I = 0; I < nx; I += 4) {
    const c = f(lo[0] + (I + 1.5) * h, lo[1] + (J + 1.5) * h, lo[2] + (K + 1.5) * h), far = Math.abs(c) > 6 * h;
    for (let k = K; k < Math.min(K + 4, nz); k++) for (let j = J; j < Math.min(J + 4, ny); j++) for (let i = I; i < Math.min(I + 4, nx); i++) v[id(i, j, k)] = far ? c : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  }
  const cell = new Int32Array(v.length).fill(-1), pos = [], ix = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = id(i, j, k), u = o + nx, w = o + nx * ny, r = w + nx, sg = v[o] < 0;
    if (sg === v[o + 1] < 0 && sg === v[u] < 0 && sg === v[u + 1] < 0 && sg === v[w] < 0 && sg === v[w + 1] < 0 && sg === v[r] < 0 && sg === v[r + 1] < 0) continue;
    let c = 0, sx = 0, sy = 0, sz = 0;
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, p = e & 1, q = (e >> 1) & 1, a = ax === 0 ? [0, p, q] : ax === 1 ? [p, 0, q] : [p, q, 0], b = a.slice(); b[ax] = 1;
      const va = v[id(i + a[0], j + a[1], k + a[2])], vb = v[id(i + b[0], j + b[1], k + b[2])]; if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb); c++; sx += a[0] + (b[0] - a[0]) * t; sy += a[1] + (b[1] - a[1]) * t; sz += a[2] + (b[2] - a[2]) * t;
    }
    if (c) { cell[id(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + sx / c) * h, lo[1] + (j + sy / c) * h, lo[2] + (k + sz / c) * h); }
  }
  const quad = (a, b, c, d, flip) => flip ? ix.push(a, c, b, a, d, c) : ix.push(a, b, c, a, c, d);
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[id(i, j, k)] < 0;
    if (s !== v[id(i + 1, j, k)] < 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !s);
    if (s !== v[id(i, j + 1, k)] < 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !s);
    if (s !== v[id(i, j, k + 1)] < 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !s);
  }
  const nor = new Float32Array(pos.length), e = h * 0.6;
  for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = len(a, b, c) || 1; nor[i] = a / l; nor[i + 1] = b / l; nor[i + 2] = c / l; }
  const oc = new Float32Array(pos.length / 3); // how much open sky each point sees
  for (let i = 0; i < oc.length; i++) { let o = 0, w = 0.5; for (let q = 1; q < 5; q++) { const r = reach * q, k = i * 3; o += w * cl((r - f(pos[k] + nor[k] * r, pos[k + 1] + nor[k + 1] * r, pos[k + 2] + nor[k + 2] * r)) / r); w *= 0.62; } oc[i] = 1 - cl(o); }
  const g = new THREE.BufferGeometry(); g.setAttribute('oc', new THREE.BufferAttribute(oc, 1)); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(ix); return g;
}
const arm = t => [SH[0] + AD[0] * t, SH[1] + AD[1] * t, 0];
const knee = [0.1, HIP[1] - THIGH, 0.004], ankle = [0.1, HIP[1] - THIGH - SHIN, 0];

function bodyField(sx, y, z) {
  const x = Math.abs(sx);
  // jersey: hangs off the shoulders and chest instead of hugging the muscles
  let d = ell(x, y, z, [0, 1.25, 0], [0.163, 0.2, 0.102]);
  d = smin(d, ell(x, y, z, [0.058, 1.285, 0.036], [0.1, 0.095, 0.058]), 0.1);
  d = smin(d, ell(x, y, z, [0.075, 1.3, -0.042], [0.095, 0.12, 0.06]), 0.08);
  d = smin(d, ell(x, y, z, [0, 1.07, 0.004], [0.158, 0.26, 0.113]), 0.1);
  d = smin(d, cone(x, y, z, [0.03, 1.436, -0.018], [0.188, 1.368, -0.006], 0.04, 0.046), 0.07);
  d = smin(d, smax(ell(x, y, z, [0, 0.93, -0.004], [0.176, 0.3, 0.138]), 0.836 - y, 0.006), 0.07);
  const sl = (x - SH[0]) * AD[0] + (y - SH[1]) * AD[1];
  d = smin(d, smax(cone(x, y, z, arm(0), arm(0.23), 0.057, 0.073), sl - 0.234, 0.005), 0.055);
  // cloth: folds fan out of the armpit, drop from the chest to the hem, and wrap round the sleeve
  const px = 0.225 - x, py = y - 1.2, fan = Math.atan2(py, px), fr = len(px, py), turn = Math.atan2(sx, z);
  d += Math.sin(fan * 8.5 + sx * 9 + (z > 0 ? 0 : 1.7)) * 0.0036 * sstep(0.03, 0.08, fr) * sstep(0.19, 0.1, fr) * sstep(0, 0.05, px);
  d += (Math.sin(turn * 7 + Math.sin(y * 7 + turn * 2) * 1.5) + 0.5 * Math.sin(turn * 13 + y * 9)) * 0.0036 * sstep(1.2, 0.9, y) * sstep(0.03, 0.0, sl - 0.02);
  d += Math.sin(sl * 88 + z * 38 + sx * 5 + Math.sin(z * 40) * 0.8) * 0.0026 * sstep(0.05, 0.12, sl) * sstep(0.24, 0.215, sl) * sstep(0.12, 0.09, len(x - SH[0] - sl * AD[0], y - SH[1] - sl * AD[1], z));
  // arms
  d = smin(d, cone(x, y, z, arm(0.08), arm(UARM), 0.048, 0.039), 0.008);
  d = smin(d, ell(x, y, z, [...arm(0.16)].map((v, i) => v + (i === 2 ? 0.012 : 0)), [0.05, 0.05, 0.044]), 0.03);
  d = smin(d, cone(x, y, z, arm(UARM), arm(UARM + 0.1), 0.039, 0.043), 0.02);
  d = smin(d, cone(x, y, z, arm(UARM + 0.08), arm(UARM + FARM), 0.043, 0.027), 0.025);
  // neck
  d = smin(d, cone(x, y, z, [0, 1.42, -0.014], [0, 1.57, 0.004], 0.058, 0.053), 0.022);
  // trousers
  let t = ell(x, y, z, [0, 0.905, 0], [0.152, 0.1, 0.109]);
  t = smin(t, ell(x, y, z, [0.075, 0.875, -0.058], [0.078, 0.088, 0.066]), 0.05);
  t = smin(t, cone(x, y, z, HIP, knee, 0.09, 0.068), 0.045);
  t = smin(t, ell(x, y, z, [0.105, 0.7, 0.022], [0.072, 0.17, 0.066]), 0.05);
  t = smin(t, cone(x, y, z, knee, [ankle[0], 0.09, -0.006], 0.066, 0.063), 0.03);
  t = smin(t, ell(x, y, z, [0.103, 0.335, -0.026], [0.057, 0.12, 0.055]), 0.04);
  t = smax(t, 0.062 - y, 0.01);
  t += Math.sin(y * 70 + z * 18 + Math.sin(sx * 40)) * 0.0027 * (sstep(0.14, 0, Math.abs(y - 0.47)) + sstep(0.24, 0.08, y) + sstep(0.12, 0, Math.abs(y - 0.8)) * 0.6);
  return smin(d, t, 0.012);
}
// bones: 0 hip, 1 torso, then left/right pairs: 2,3 upper arm; 4,5 forearm; 6,7 thigh; 8,9 shin
export const BIND = (() => { const m = p => [p, [-p[0], p[1], p[2]]]; return [[0, 0.9, 0], [0, 0.92, 0], ...m(SH), ...m(arm(UARM)), ...m(HIP), ...m(knee)]; })();
function skin(g) {
  const p = g.attributes.position, I = [], W = [];
  for (let i = 0; i < p.count; i++) {
    const sx = p.getX(i), x = Math.abs(sx), y = p.getY(i), z = p.getZ(i), L = sx >= 0 ? 0 : 1, w = {}, add = (b, v) => { if (v > 0.001) w[b] = (w[b] || 0) + v; };
    const qx = x - SH[0], qy = y - SH[1], s = qx * AD[0] + qy * AD[1], pr = len(qx - s * AD[0], qy - s * AD[1], z);
    const under = sstep(0, 0.055, -qx * -AD[1] - qy * AD[0]), a = sstep(-0.045 + 0.06 * under, 0.085 + 0.105 * under, s) * (1 - sstep(0.1, 0.15, pr)) * (y > 0.8 ? 1 : 0), el = sstep(UARM - 0.045, UARM + 0.045, s);
    add(2 + L, a * (1 - el)); add(4 + L, a * el); const r = 1 - a, hip = 1 - sstep(0.93, 1.13, y); add(1, r * (1 - hip));
    const leg = 1 - sstep(0.8, 0.93, y), kn = 1 - sstep(knee[1] - 0.055, knee[1] + 0.055, y), R = r * hip; add(0, R * (1 - leg));
    const right = 1 - sstep(-0.035, 0.035, sx); add(6, R * leg * (1 - kn) * (1 - right)); add(7, R * leg * (1 - kn) * right); add(8 + L, R * leg * kn);
    const top = Object.entries(w).sort((m, n) => n[1] - m[1]).slice(0, 4), sum = top.reduce((m, n) => m + n[1], 0); for (let k = 0; k < 4; k++) { I.push(top[k] ? +top[k][0] : 0); W.push(top[k] ? top[k][1] / sum : 0); }
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); return g;
}
function handField(x, y, z) {
  let d = ell(x, y, z, [0, 0.04, 0], [0.041, 0.05, 0.0175]); d = smin(d, cone(x, y, z, [0, -0.03, 0], [0, 0.02, 0], 0.025, 0.025), 0.02);
  [-0.03, -0.0105, 0.0095, 0.029].forEach((f, i) => { const l = [0.9, 1, 0.97, 0.8][i], a = [f, 0.074, 0.002], b = [f * 1.03, 0.074 + 0.03 * l, 0.022], c = [f, 0.07 + 0.012 * l, 0.05]; d = smin(d, cone(x, y, z, a, b, 0.0102, 0.0092), 0.006); d = smin(d, cone(x, y, z, b, c, 0.0092, 0.008), 0.003); });
  d = smin(d, cone(x, y, z, [-0.034, 0.026, 0.006], [-0.041, 0.052, 0.03], 0.012, 0.0105), 0.01); return smin(d, cone(x, y, z, [-0.041, 0.052, 0.03], [-0.024, 0.066, 0.052], 0.0105, 0.0085), 0.004);
}
// A batting glove closed around a handle that runs along X through (GRIP[1], GRIP[2])
export const GRIP = [0, 0.066, 0.04];
const gripField = (x, y, z) => {
  let d = ell(x, y, z, [0, 0.036, 0.001], [0.047, 0.054, 0.023]); d = smin(d, cone(x, y, z, [0, -0.03, 0], [0, 0.02, 0], 0.03, 0.031), 0.02);
  [-0.036, -0.0125, 0.0115, 0.0345].forEach((f, i) => { const l = [0.94, 1, 0.98, 0.9][i], p = [[f, 0.068, 0.002], [f, 0.068 + 0.037 * l, 0.019], [f, 0.068 + 0.033 * l, 0.058], [f, 0.062, 0.073 * l + 0.004]]; for (let k = 0; k < 3; k++) d = smin(d, cone(x, y, z, p[k], p[k + 1], [0.0148, 0.0142, 0.0128][k], [0.0142, 0.0128, 0.0118][k]), k ? 0.002 : 0.004); });
  d = smin(d, cone(x, y, z, [-0.036, 0.02, 0.006], [-0.052, 0.036, 0.036], 0.0165, 0.0155), 0.01); d = smin(d, cone(x, y, z, [-0.052, 0.036, 0.036], [-0.044, 0.058, 0.072], 0.0155, 0.013), 0.004);
  return smin(d, smax(cone(x, y, z, [0, -0.075, 0], [0, 0, 0], 0.046, 0.039), -0.075 - y, 0.008), 0.012);
};
// the sculpted hands are left hands; the right ones are true mirror images
const mirror = g => { const q = g.clone(), p = q.attributes.position, n = q.attributes.normal, ix = q.index.array; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); if (n) n.setX(i, -n.getX(i)); } for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } return q; };
const keepField = (x, y, z) => smin(ell(x, y, z, [0, 0.07, 0.012], [0.068, 0.095, 0.03]), smin(cone(x, y, z, [-0.05, 0.03, 0.01], [-0.075, 0.085, 0.035], 0.021, 0.019), cone(x, y, z, [0, -0.07, 0], [0, 0, 0], 0.046, 0.04), 0.02), 0.022);
function shoeField(x, y, z) {
  let d = ell(x, y, z, [0.003, -0.016, 0.066], [0.045, 0.042, 0.078]); d = smin(d, ell(x, y, z, [0, -0.012, -0.066], [0.037, 0.05, 0.056]), 0.05); d = smin(d, cone(x, y, z, [0, 0.0, 0.03], [0, 0.03, -0.045], 0.036, 0.04), 0.035);
  d = smin(d, smax(cone(x, y, z, [0, 0, -0.056], [0, 0.07, -0.062], 0.041, 0.045), y - 0.062, 0.008), 0.02); const sole = smax(ell(x, y, z, [0.002, -0.036, 0.002], [0.052, 0.05, 0.148]), y + 0.027, 0.004); return smax(smin(d, sole, 0.004), -0.044 - y, 0.006);
}
function padField(x, y, z) { // origin at the ankle, +Y up the shin
  const bend = z + x * x * 6.5, top = smin(box(x, y, bend, [0, 0.21, 0.07], [0.082, 0.21, 0.02], 0.018), box(x, y, bend, [0, 0.5, 0.066], [0.08, 0.075, 0.018], 0.018), 0.006);
  let d = top - Math.abs(Math.cos(x * 88)) * 0.0055 * sstep(0.41, 0.38, y); for (const k of [0.4, 0.425]) d = smin(d, cone(Math.abs(x), y, bend, [0, k, 0.084], [0.07, k, 0.078], 0.0135, 0.013), 0.004);
  return smin(d, box(Math.abs(x), y, z, [0.074, 0.22, 0.022], [0.012, 0.17, 0.036], 0.011), 0.014);
}
const helmField = (sx, y, z) => { const x = Math.abs(sx); let d = ell(x, y, z, [0, 0.036, -0.012], [0.097, 0.112, 0.121]); d = smax(d, -0.062 - y, 0.008); d = smax(d, Math.min(z - 0.028, 0.03 - y), 0.008); d = smin(d, smax(ell(x, y + z * z * -0.2 + 0.0, z, [0, 0.036, 0.09], [0.08, 0.009, 0.068]), 0.03 - z, 0.01), 0.008); return d + Math.max(0, 0.004 - Math.abs(x - 0.022)) * 0.8 * sstep(0.06, 0.1, y); };
const capField = (sx, y, z) => { const x = Math.abs(sx); let d = smax(ell(x, y, z, [0, 0.04, -0.014], [0.086, 0.089, 0.107]), 0.036 - y + z * 0.06, 0.006); d = smin(d, smax(ell(x, y + x * x * 2.2, z, [0, 0.043, 0.095], [0.073, 0.0062, 0.088]), 0.05 - z, 0.012), 0.006); return smin(d, len(x, y - 0.128, z + 0.014) - 0.006, 0.004); };

// The visible neck belongs to the head, so the body's own neck drops inside it above the collar.
function tuck(g) {
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = y - (1.447 - z * 0.28); if (y > 1.4 && Math.abs(x) < 0.1 && up > 0.004) { const k = 1 - 0.45 * sstep(0.004, 0.016, up); p.setXYZ(i, x * k, y - Math.max(0, up - 0.012) * 0.8, (z + 0.01) * k - 0.01); } } return g;
}
// A fold-over polo collar, open at the throat, laid on top of the shirt.
export function collar() {
  const N = 72, rows = [[0.063, -0.016, 0.2], [0.0635, 0.004, 0.24], [0.065, 0.017, 0.27], [0.0685, 0.0205, 0.28], [0.0725, 0.0165, 0.3], [0, 0.25, 0.33], [0, 0.5, 0.36], [0, 0.75, 0.38], [0, 1, 0.4], [1, 1, 0.41]], pos = [], ix = [], oc = [];
  for (let j = 0; j < rows.length; j++) for (let i = 0; i <= N; i++) {
    const [a, b, gap] = rows[j], th = gap + (2 * Math.PI - 2 * gap) * i / N, front = Math.exp(-((Math.min(th, 2 * Math.PI - th) / 0.75) ** 2)), base = 1.447 - 0.016 * Math.cos(th) - 0.012 * front, L = 0.034 + 0.02 * front;
    let R = a, y = base + b; if (j > 4) { R = 0.0725 + L * 0.55 * b; y = base + 0.0165 - L * b; }
    if (a === 1) R -= 0.001;
    const at = q => [Math.sin(th) * q, y, -0.01 + Math.cos(th) * q / 0.95]; if (j > 3) { const lift = a === 1 ? 0.0005 : 0.0045; for (let k = 0; k < 60 && bodyField(...at(R)) < lift; k++) R += 0.001; }
    pos.push(...at(R)); oc.push(j < 2 ? 0.45 : a === 1 ? 0.5 : 1);
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < N; i++) { const o = j * (N + 1) + i, u = o + N + 1; ix.push(o, o + 1, u, o + 1, u + 1, u); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('oc', new THREE.Float32BufferAttribute(oc, 1)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export function sculpt(f) {
  const o = {
    body: skin(tuck(surface(bodyField, [-0.7, 0.03, -0.18], [0.7, 1.62, 0.19], 0.0125 * f, 0.022))),
    hand: surface(handField, [-0.06, -0.07, -0.035], [0.06, 0.13, 0.075], 0.0052 * f), grip: surface(gripField, [-0.08, -0.095, -0.06], [0.07, 0.13, 0.1], 0.0056 * f), kglove: surface(keepField, [-0.12, -0.13, -0.06], [0.09, 0.19, 0.08], 0.0095 * f),
    shoe: surface(shoeField, [-0.07, -0.06, -0.17], [0.07, 0.09, 0.17], 0.0082 * f), pad: surface(padField, [-0.12, -0.03, -0.04], [0.12, 0.62, 0.12], 0.0085 * f), helmet: surface(helmField, [-0.12, -0.09, -0.155], [0.12, 0.17, 0.18], 0.0075 * f), cap: surface(capField, [-0.11, 0, -0.14], [0.11, 0.17, 0.19], 0.0065 * f),
  };
  for (const k of ['hand', 'grip', 'kglove']) o[k + 'R'] = mirror(o[k]);
  return o;
}

/* ---------- painted materials ---------- */
const NOISE = `float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
function painted(key, uniforms, code, base = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.8, ...base });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float oc;varying float vO;varying vec3 bp;varying vec3 bn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nbp=position;bn=normal;vO=oc;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vO;varying vec3 bp;varying vec3 bn;\nuniform vec3 uSkin,uKit,uTrim,uPants,uHair;uniform float uBeard,uPlain;uniform sampler2D uMap,uGear;uniform vec3 uBrand,uBrand2;float mk(vec2 p){return all(greaterThan(p,vec2(0.)))&&all(lessThan(p,vec2(1.)))?textureLod(uGear,p,clamp(log2(length(vViewPosition)*.9),0.,5.)).r:0.;}float H=0.,Ro=.8,Sk=0.,Sh=0.;\n${NOISE}\n${DRAPE}`)
      .replace('#include <color_fragment>', `float near=1.-smoothstep(7.,26.,length(vViewPosition));vec3 C=vec3(1.);\n${code}\nC*=mix(mix(vec3(.4),vec3(.42,.27,.23),Sk),vec3(1.),smoothstep(.15,.95,vO));diffuseColor.rgb=C;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=Ro;')
      .replace('#include <normal_fragment_maps>', `{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float lx=length(sx)*.8,ly=length(sy)*.8,hx=clamp(dFdx(H),-lx,lx)*near,hy=clamp(dFdy(H),-ly,ly)*near,det=dot(sx,r1);normal=normalize(abs(det)*normal-sign(det)*(hx*r1+hy*r2));}`);
    // skin lets light bleed through; cloth catches it at grazing angles
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{float fr=pow(1.-saturate(dot(normalize(normal),normalize(vViewPosition))),3.);vec3 lit=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;outgoingLight+=reflectedLight.indirectDiffuse*vec3(.5,.13,.07)*Sk+lit*vec3(.22,.06,.03)*Sk+lit*fr*Sh*.7;}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key; return m;
}
// soft creases: rounded ridges stretched along whichever way the cloth hangs
const DRAPE = 'float drape(vec3 p){p+=vec3(nn(p*.6),nn(p*.6+5.),nn(p*.6+11.))*1.1;float n=2.*nn(p)-1.;return 1.-sqrt(n*n+.035);}';
const SKIN = 'vec3 sk=uSkin*(.9+.16*nn(bp*60.))*mix(vec3(1.),vec3(1.06,.95,.92),nn(bp*24.));Ro=.46+.16*nn(bp*90.);Sk=1.;';
export const bodyMat = u => painted('body', u, `
  float ax=abs(bp.x);vec2 q=vec2(ax-.2,bp.y-1.35);float s=dot(q,vec2(.643,-.766));float pr=length(vec3(q-s*vec2(.643,-.766),bp.z));bool arm=pr<.115&&s>.07;
  float collar=bp.y-(1.447-bp.z*.28);
  float vee=(bp.y-1.392)*.62-ax;
  if(!arm&&bp.y>1.39&&ax<.072&&(collar>.006&&length(bp.xz+vec2(0.,.01))<.0675||vee>0.&&bp.z>0.)){if(bp.z>0.){${SKIN}C=sk*(1.-.35*smoothstep(.004,.0,vee));}else C=mix(uTrim,uKit,uPlain)*.6;}
  else if(arm&&s>.2305){${SKIN}C=sk;H=.0006*nn(bp*vec3(70.));}
  else if(bp.y<.838){C=uPants;float st=smoothstep(.0135,.011,abs(bp.z+.004))*step(.1,ax)*step(0.,bn.x*bp.x)*(1.-uPlain);C=mix(C,uTrim,st);H=.0085*drape(vec3(bp.x*13.,bp.y*5.+bp.x*4.,bp.z*12.))+.0035*drape(vec3(bp.x*9.,bp.y*19.+bp.z*8.,bp.z*9.)+7.);Ro=.86;Sh=.5;}
  else{vec2 uv=vec2((bp.x+.3)/.6,(bp.y-.86)/.62);float bk=step(bp.z,-.004);vec2 gx=dFdx(uv)*vec2(.5,1.),gy=dFdy(uv)*vec2(.5,1.);uv.x=mix(uv.x*.5,.5+.5*(1.-uv.x),bk);C=textureGrad(uMap,uv,gx,gy).rgb;
    if(arm){C=uKit;C=mix(C,uTrim,smoothstep(.2105,.212,s)*(1.-uPlain));C=mix(C,uTrim,smoothstep(.011,.009,abs(q.y-.045*0.-s*-.643-.047))*0.);}
    // button placket under the collar
    if(!arm&&bp.z>.02&&bp.y>1.298&&bp.y<1.41&&ax<.0165){C=mix(C,mix(uTrim,uKit,uPlain),.0+step(ax,.0155)*.92);C*=1.-.4*smoothstep(.0022,.0008,abs(ax-.0145))-.45*smoothstep(.002,.0008,abs(bp.x-.0125));C*=1.-.35*smoothstep(.0025,.001,abs(bp.y-1.301));
      float bt=min(length(bp.xy-vec2(0.,1.372)),length(bp.xy-vec2(0.,1.33)));C=mix(C,vec3(.82),smoothstep(.0052,.0045,bt));C*=1.-.5*smoothstep(.0016,.0008,abs(bt-.0055));}
    // stitched seams: armhole and shoulder
    float seam=min(pr<.12?abs(s-.028-.25*max(0.,-q.y)*0.):1.,(bp.y>1.33&&!arm)?abs(bp.z-.004):1.);C*=1.-.3*smoothstep(.0022,.0007,seam);
    C*=1.-.22*smoothstep(.0016,.0006,abs(bp.y-.852))-.18*(arm?smoothstep(.0014,.0005,abs(s-.2105)):0.);float aw=smoothstep(.02,.1,s)*(1.-smoothstep(.09,.115,pr)),up=smoothstep(1.1,1.3,bp.y);
    vec3 qa=vec3(s*15.+bp.z*6.,bp.z*6.,q.y*4.),qd=vec3(bp.x*15.,bp.y*3.2,bp.z*13.),qc=vec3(ax*7.+bp.y*4.,bp.y*9.-ax*7.,bp.z*7.);
    H=mix(mix(.0075*drape(qd+3.)+.0026*drape(qd*2.1+9.),.0065*drape(qc+5.)+.002*drape(qc*2.2),up),.007*drape(qa+1.)+.0024*drape(qa*2.1+4.),aw)-.0009*smoothstep(.004,.0,seam);Ro=.78;Sh=.6;vec2 kn=fract(vec2(bp.x+bp.z,bp.y)*260.)-.5;C*=1.-.13*smoothstep(.12,.3,.5-length(kn))*(1.-smoothstep(1.5,5.,length(vViewPosition)));}
`);
export const collarMat = u => painted('collar', u, `C=mix(uTrim,uKit,uPlain);float rib=sin(atan(bp.x,bp.z+.01)*230.);C*=.96+.05*rib*(1.-smoothstep(1.,3.,length(vViewPosition)));H=.0012*nn(bp*vec3(60.));Ro=.8;Sh=.5;`, { side: THREE.DoubleSide });
export const handMat = u => painted('hand', u, `${SKIN}C=sk*(1.-.12*smoothstep(.0,.05,bp.z));H=.0005*nn(bp*150.);`);
export const gloveMat = u => painted('glove', u, `C=vec3(.86,.85,.81);float b=step(.5,fract(bp.y*30.));float fin=step(.03,bp.y)*step(bp.z,.004);C=mix(C,uBrand,fin*step(abs(bp.x+.0105),.0095));C=mix(C,uBrand2,fin*step(abs(bp.x-.029),.009));C=mix(C,uBrand,step(bp.y,-.022));
  C=mix(C,vec3(.95),mk(vec2(.5-bp.x/.074,(bp.y+.056)/.0185-.35))*step(bp.z,0.));C=mix(C,uBrand2,step(abs(bp.y+.0205),.0022));C=mix(C,uBrand,mk(vec2(.5-bp.x/.062,(bp.y-.004)/.0165))*step(bp.z,0.));C*=.88+.12*b;Ro=.6;H=.001*nn(bp*120.);`);
export const kgloveMat = u => painted('kglove', u, `C=mix(uBrand,vec3(.86,.85,.8),step(bp.y,.0));C=mix(C,uBrand,mk(vec2(.5-bp.x/.08,(bp.y+.06)/.02))*step(bp.z,0.));C=mix(C,vec3(.08),step(.02,bp.z)*step(.0,bp.y)*.55);Ro=.55;H=.0012*nn(bp*130.);`);
export const shoeMat = u => painted('shoe', u, `C=vec3(.88,.88,.86);float sole=step(bp.y,-.029);C=mix(C,uTrim,step(.018,abs(bp.x))*step(abs(fract(bp.z*22.-bp.y*14.)-.5),.2)*step(abs(bp.z+.004),.05)*(1.-sole));C=mix(C,vec3(.25),step(.026,bp.y)*step(abs(bp.x),.02)*step(.0,bp.z)*step(.5,fract(bp.z*70.)));C=mix(C,vec3(.7,.7,.68),sole);C=mix(C,uPants*.4,uPlain*.96);Ro=.5;H=.0006*nn(bp*140.);`);
export const padMat = u => painted('pad', u, `C=vec3(.87,.86,.82);C=mix(C,uKit,step(.392,bp.y)*step(bp.y,.434)*step(.03,bp.z));float fr=step(.045,bp.z);C=mix(C,uBrand,fr*step(.442,bp.y)*step(bp.y,.562));C=mix(C,uBrand2,fr*step(abs(bp.y-.446),.004));C=mix(C,vec3(.96),fr*mk(vec2(.5+bp.x/.134,(bp.y-.484)/.0335)));
  C=mix(C,uBrand,fr*mk(vec2((bp.y-.09)/.24,.5-(bp.x-.0)/.06)));C=mix(C,uBrand2,step(bp.y,.028)*step(.02,bp.z));C*=.93+.09*nn(bp*vec3(30.,12.,30.));Ro=.62;H=.0012*nn(bp*90.);`);
export const helmMat = u => painted('helm', u, `C=uKit;C=mix(C,uTrim,step(abs(length(bp.xy-vec2(0.,.085))-.0105),.0035)*step(.05,bp.z));C=mix(C,vec3(.95),mk(vec2(.5-sign(bp.x)*(bp.z+.03)/.078,(bp.y-.02)/.0195))*step(.07,abs(bp.x)));Ro=.46;H=.0003*nn(bp*200.);`);
export const capMat = u => painted('cap', u, `C=uKit;float a=atan(bp.x,bp.z+.014);C=mix(C,uTrim,step(.088,bp.z)*step(bp.y,.052)*step(.4,uPlain+1.));C*=1.-.25*smoothstep(.035,.0,abs(fract(a*.955+.5)-.5))*step(.05,bp.y);C=mix(C,uTrim,step(length(bp.xy-vec2(0.,.083)),.0125)*step(.04,bp.z));Ro=.82;H=.0002*nn(bp*vec3(260.));`);

/* ---------- jersey artwork: front on the left half, back on the right ---------- */
const arts = new Map();
export function jersey(kit, name, num, style) {
  const key = [kit.id, kit.kit, name, num].join(); if (arts.has(key)) return arts.get(key);
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d'); g.fillStyle = kit.kit; g.fillRect(0, 0, 2048, 1024);
  const shade = (a, b, x, y, X, Y) => { const l = g.createLinearGradient(x, y, X, Y); l.addColorStop(0, a); l.addColorStop(1, b); return l; };
  for (const o of [0, 1024]) {
    g.save(); g.beginPath(); g.rect(o, 0, 1024, 1024); g.clip(); g.translate(o, 0); g.fillStyle = shade('rgba(0,0,0,0)', 'rgba(0,0,0,.24)', 0, 420, 0, 1024); g.fillRect(0, 0, 1024, 1024); g.fillStyle = kit.trim;
    if (style === 0) for (let i = 0; i < 15; i++) { g.globalAlpha = 0.07 + i * 0.03; g.beginPath(); g.moveTo(0, 600 + i * 30); g.lineTo(512, 660 + i * 30); g.lineTo(1024, 600 + i * 30); g.lineTo(1024, 606 + i * 31); g.lineTo(512, 666 + i * 31); g.lineTo(0, 606 + i * 31); g.fill(); }
    else if (style === 1) for (let i = 0; i < 9; i++) { g.globalAlpha = 0.34 - i * 0.032; g.beginPath(); g.moveTo(-60, 1000 - i * 52); g.lineTo(1090, 640 - i * 52); g.lineTo(1090, 658 - i * 52); g.lineTo(-60, 1024 - i * 52); g.fill(); }
    else if (style === 2) for (let i = 0; i < 26; i++) { g.globalAlpha = 0.16; g.fillRect(190 + i * 26, 0, 4, 1024); }
    else for (let i = 0; i < 90; i++) { const x = (i * 197) % 1024, y = 520 + ((i * 131) % 500); g.globalAlpha = 0.1 + (y - 520) / 2200; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 46, y + 26); g.lineTo(x, y + 52); g.lineTo(x - 46, y + 26); g.fill(); }
    g.globalAlpha = 1; g.beginPath(); g.moveTo(236, 1024); g.quadraticCurveTo(262, 780, 236, 560); g.lineTo(150, 500); g.lineTo(150, 1024); g.fill(); g.beginPath(); g.moveTo(788, 1024); g.quadraticCurveTo(762, 780, 788, 560); g.lineTo(874, 500); g.lineTo(874, 1024); g.fill(); g.restore();
  }
  const text = (t, x, y, px, max) => { g.font = `800 ${px}px "Barlow Condensed", sans-serif`; g.lineJoin = 'round'; g.lineWidth = px * 0.09; g.strokeStyle = 'rgba(0,0,0,.35)'; g.strokeText(t, x, y, max); g.fillText(t, x, y, max); };
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = kit.ink || '#fff'; text(kit.name.toUpperCase(), 512, 455, 92, 400); text(num, 655, 300, 74, 90);
  g.fillStyle = kit.trim; g.beginPath(); g.moveTo(338, 262); g.lineTo(402, 262); g.lineTo(402, 306); g.lineTo(370, 340); g.lineTo(338, 306); g.fill(); g.fillStyle = kit.kit; g.beginPath(); g.arc(370, 292, 15, 0, 7); g.fill();
  g.fillStyle = kit.ink || '#fff'; text(name.toUpperCase(), 1536, 262, 88, 400); text(num, 1536, 480, 330, 380);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; arts.set(key, t); if (arts.size > 60) { const [k, v] = arts.entries().next().value; v.dispose(); arts.delete(k); } return t;
}
