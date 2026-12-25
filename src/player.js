// Procedural cricketers. Every pose is a handful of target points (feet, hands,
// pelvis, torso angles); two-bone IK fills in knees and elbows.
import * as THREE from 'three';
import * as B from './body.js';
import { brandFor, logo, batFace, batBack, willow } from './gear.js';
import { headGeo, headMat, locks } from './heads.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { THIGH, SHIN, UARM, FARM } = B, ANKLE = 0.09;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- geometry (shared) ---------- */
function rounded(w, h, d, r = 0.02) {
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI);
  s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - r, bevelSize: r / 2, bevelThickness: r / 2, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(d - r) / 2); return g;
}
const GEO = {
  bar: new THREE.TorusGeometry(0.094, 0.0032, 6, 26, Math.PI).rotateX(Math.PI / 2), rail: new THREE.CylinderGeometry(0.003, 0.003, 0.085, 6),
  hat: new THREE.CylinderGeometry(0.16, 0.172, 0.012, 32), hatTop: new THREE.CylinderGeometry(0.083, 0.096, 0.1, 28), band: new THREE.CylinderGeometry(0.0955, 0.0975, 0.026, 28),
  handle: new THREE.CylinderGeometry(0.0168, 0.0178, 0.3, 14), blade: rounded(0.108, 0.56, 0.034, 0.014), toe: rounded(0.106, 0.05, 0.036, 0.016),
  spine: new THREE.CylinderGeometry(0.034, 0.05, 0.5, 3).rotateY(Math.PI).scale(0.95, 1, 0.62), sticker: new THREE.PlaneGeometry(0.1, 0.38),
};
// near and far versions of every part, swapped by distance
let S = null, FAR = new Map(), NEAR = new Map();
let COLLAR;
export const sculptPlayers = high => { COLLAR = B.collar(); S = B.sculpt(high ? 1.12 : 1.5); const lo = B.sculpt(high ? 2.1 : 2.5); for (const k in S) [S[k]].flat().forEach((g, i) => { const l = [lo[k]].flat()[i]; FAR.set(g, l); NEAR.set(l, g); }); };
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.78, ...o });
const COMMON = { black: std('#17191c', { roughness: 0.5 }), steel: std('#aeb4bb', { metalness: 0.85, roughness: 0.3 }), wood: std('#d8b67c', { roughness: 0.55 }), grip: std('#23272e', { roughness: 0.95 }), straw: std('#efe6cf') };
// one tone per squad member, light (a) to dark (h)
export const TONE = { a: '#dba88a', b: '#cf9a78', c: '#bd8560', d: '#a8714c', e: '#925d3c', f: '#7a4b30', g: '#633a26', h: '#4e2d1e' };
const SKINS = ['#8d5a3a', '#a66f47', '#c48e66', '#5f3b29', '#d9a884', '#74492f'], HAIR = ['#120d0b', '#1a120e', '#2a1a11', '#0d0a09'];
let spot; const softSpot = () => { if (spot) return spot; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.45, '#777'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return (spot = new THREE.CanvasTexture(c)); };
const col = c => new THREE.Color(c);

/* ---------- poses ---------- */
export const P = () => ({
  p: [0, 0.92, 0], yaw: 0, pitch: 0.03, roll: 0, hipYaw: 0, hy: 0, hp: 0,
  fl: [0.12, 0, 0], fr: [-0.12, 0, 0], fyl: 0.15, fyr: -0.15, tl: 0, tr: 0,
  hl: [0.245, 0.82, 0.06], hr: [-0.245, 0.82, 0.06], bg: null, bd: null, bf: null, palm: 0,
});
export function mix(a, b, t) {
  const o = {};
  for (const k in a) {
    const x = a[k], y = b[k];
    o[k] = x == null || y == null ? y : Array.isArray(x) ? x.map((v, i) => lerp(v, y[i], t)) : lerp(x, y, t);
  }
  return o;
}
const pose = o => Object.assign(P(), o);
// Smooth curve through rows of [t, value, value, ...]
export function key(K, t) {
  const n = K.length; if (t <= K[0][0]) return K[0].slice(1); if (t >= K[n - 1][0]) return K[n - 1].slice(1);
  let i = 0; while (K[i + 1][0] < t) i++;
  const a = K[i], b = K[i + 1], p = K[i - 1] || a, q = K[i + 2] || b, h = b[0] - a[0], k = (t - a[0]) / h, k2 = k * k, k3 = k2 * k;
  return a.slice(1).map((v, j) => { const w = b[j + 1], ma = (w - p[j + 1]) / (b[0] - p[0]) * h, mb = (q[j + 1] - v) / (q[0] - a[0]) * h; return (2 * k3 - 3 * k2 + 1) * v + (k3 - 2 * k2 + k) * ma + (3 * k2 - 2 * k3) * w + (k3 - k2) * mb; });
}
// z, height and toe angle of a running foot while it is off the ground
const SWINGLEG = [[0, -0.5, 0, 0.85], [0.22, -0.52, 0.34, 1.1], [0.5, -0.02, 0.36, 0.5], [0.76, 0.42, 0.2, -0.05], [1, 0.3, 0, -0.25]];
// where the bowler is along the pitch, u seconds from release. The front foot lands behind the crease.
const BOWLZ = [[-0.62, -12.05], [-0.3, -10.33], [-0.12, -9.61], [0, -9.25], [0.14, -8.7], [0.3, -7.9], [0.5, -6.8], [0.72, -5.85], [0.95, -5.5]], BOWLZS = [[-0.62, -11.55], ...BOWLZ.slice(1)];
export const bowlerZ = (u, kind) => key(kind === 'spin' ? BOWLZS : BOWLZ, u)[0];
// pelvis height, lean, shoulder turn, side bend, hip turn
const BOWLBODY = [[-0.62, 0.88, 0.05, -0.3, 0, -0.1], [-0.45, 0.91, -0.12, -1.0, -0.05, -0.6], [-0.3, 0.86, -0.2, -1.3, -0.05, -0.8], [-0.12, 0.83, -0.08, -0.75, 0.12, -0.35], [0, 0.85, 0.16, 0.1, 0.24, 0], [0.12, 0.83, 0.62, 0.7, 0.12, 0.1], [0.28, 0.8, 0.72, 0.75, 0, 0.1], [0.5, 0.86, 0.3, 0.2, 0, 0]];
// bowling arm: angle, length, side; front arm: angle, length, side
const BOWLARM = [[-0.62, -3.9, 0.42, 0.08, 2.5, 0.42, -0.06], [-0.45, -4.3, 0.36, 0.12, 0.9, 0.5, -0.05], [-0.3, -3.3, 0.6, 0, 0.35, 0.6, 0], [-0.12, -1.6, 0.6, -0.06, 1.35, 0.58, 0.04], [0, 0.05, 0.6, -0.1, 2.6, 0.45, 0.06], [0.12, 1.75, 0.6, 0.12, 3.9, 0.5, 0.1], [0.28, 2.75, 0.55, 0.3, 4.3, 0.5, 0.12], [0.5, 2.7, 0.42, 0.06, 3.0, 0.42, 0.04]];

export const Poses = {
  stand: t => pose({ p: [0, 0.915 + Math.sin(t * 1.7) * 0.004, 0], hl: [0.245, 0.815, 0.07], hr: [-0.245, 0.815, 0.07] }),
  ready: t => pose({
    p: [0, 0.74 + Math.sin(t * 2) * 0.01, -0.08], pitch: 0.62, hp: -0.5, fl: [0.27, 0, 0], fr: [-0.27, 0, 0], fyl: 0.4, fyr: -0.4,
    hl: [0.22, 0.62, 0.4], hr: [-0.22, 0.62, 0.4],
  }),
  keeper: t => pose({
    p: [0, 0.46 + Math.sin(t * 2) * 0.008, -0.12], pitch: 0.55, hp: -0.4, fl: [0.27, 0, 0.02], fr: [-0.27, 0, 0.02], fyl: 0.5, fyr: -0.5,
    hl: [0.1, 0.42, 0.42], hr: [-0.1, 0.42, 0.42],
  }),
  // ph: stride phase, D: share of the stride each foot spends on the ground (planted, so it never slides)
  run: (ph, eff = 1, D = 0.27) => {
    const p = ph / (2 * Math.PI), leg = q => {
      q = ((q % 1) + 1) % 1; if (q < D) { const k = q / D; return [lerp(0.3, -0.5, k) * eff, 0, k < 0.2 ? -0.25 * (1 - k * 5) : Math.max(0, k - 0.5) * 1.7]; }
      const [z, y, t] = key(SWINGLEG, (q - D) / (1 - D)); return [z * eff, y * eff, t];
    };
    const L = leg(p), R = leg(p + 0.5), a = Math.cos((p - 0.02) * 2 * Math.PI), arm = (sg, f) => [sg * (0.23 - f * 0.08), 1.1 + f * 0.13 + f * f * 0.03, 0.1 + f * 0.26 * eff];
    return pose({
      p: [0, 0.885 - 0.028 * eff * Math.cos(4 * Math.PI * (p - D / 2)), 0], pitch: 0.17 * eff, yaw: a * 0.2 * eff, hipYaw: -a * 0.2 * eff, hp: -0.1, hy: -a * 0.18 * eff,
      fl: [0.075, L[1], L[0]], fr: [-0.075, R[1], R[0]], tl: L[2], tr: R[2], fyl: 0, fyr: 0, hl: arm(1, -a), hr: arm(-1, a),
    });
  },
  // Right-arm action. u: seconds relative to release. Take-off, back foot, front foot, release, follow-through.
  bowl: (u, kind = 'pace') => {
    const [y, pitch, yaw, roll, hip] = key(BOWLBODY, u), z = bowlerZ(u, kind), bound = kind === 'spin' ? 0.45 : 1, a = key(BOWLARM, u), air = clamp((u + 0.62) / 0.32, 0, 1);
    const foot = (keys, plants) => { // planted feet stay where they landed
      for (const [from, to, at] of plants) if (u >= from && u <= to) return [0, at - z, Math.max(0, (u - from) / (to - from) - 0.6) * 1.8];
      const v = key(keys, u); return [v[0], v[1], v[2]];
    };
    const l = foot([[-0.62, 0.02, -0.4, 0.9], [-0.45, 0.42, 0.12, 0.5], [-0.3, 0.45, 0.42, 0.1], [-0.2, 0.2, 0.68, -0.3], [-0.12, 0, 0.63, -0.3], [0.2, 0.03, -0.62, 1.1], [0.34, 0.36, -0.25, 0.8], [0.5, 0.1, 0.36, 0]], [[-0.12, 0.2, -8.98]]);
    const r = foot([[-0.62, 0.3, 0.15, 0.5], [-0.45, 0.26, 0.3, 0.2], [-0.3, 0, 0.13, 0], [-0.05, 0.02, -0.68, 1.1], [0.08, 0.4, -0.4, 1.1], [0.18, 0.22, 0.25, 0.2], [0.26, 0, 0.36, -0.1], [0.5, 0.02, -0.5, 1]], [[-0.3, -0.05, -10.2], [0.26, 0.5, bowlerZ(0.26, kind) + 0.36]]);
    const up = Math.sin(air * Math.PI) * 0.15 * bound, o = pose({ p: [0, y + up, 0], pitch, yaw, roll, hipYaw: hip, hy: -yaw * 0.75, hp: -pitch * 0.55, fl: [0.07, l[0] * (l[0] > 0.05 && u < -0.12 ? 0.6 + 0.4 * bound : 1), l[1]], fr: [-0.09, r[0], r[1]], tl: l[2], tr: r[2], fyl: 0, fyr: key([[-0.62, 0], [-0.32, -1.1], [-0.05, -0.8], [0.2, 0], [0.5, 0]], u)[0] });
    // both arms swing around their own shoulders; angle 0 is straight up, + is towards the batter
    const E1 = new THREE.Euler(pitch, yaw, roll, 'YXZ'), sh = sg => new THREE.Vector3(sg * 0.2, 0.43, 0).applyEuler(E1).add(new THREE.Vector3(...o.p));
    const hand = (sg, ang, len, side) => { const h = sh(sg); return [h.x + side, h.y + Math.cos(ang) * len, h.z + Math.sin(ang) * len]; };
    o.hr = hand(-1, a[0], a[1], a[2]); o.hl = hand(1, a[3], a[4], a[5]); return o;
  },
  throwing: u => { // 0..1
    const al = lerp(-1.7, 1.9, ease(clamp(u, 0, 1)));
    return pose({
      p: [0, 0.88, 0.04 + u * 0.1], pitch: lerp(-0.12, 0.4, u), yaw: lerp(-0.8, 0.5, u), hp: -0.1, fl: [0.12, 0, 0.36], fr: [-0.12, 0, -0.3], tr: u * 0.6,
      hr: [-0.26, 1.42 + Math.cos(al) * 0.42, 0.08 + Math.sin(al) * 0.5], hl: [0.25, 1.35 - u * 0.4, 0.5 - u * 0.4],
    });
  },
  // full-stretch stop to one side; x, y: the ball
  dive: (x, y) => { const s = Math.sign(x) || 1, h = clamp(y, 0.1, 1.1); return pose({ palm: 1, p: [x - s * 0.62, 0.24 + h * 0.45, 0.02], pitch: 0.3, roll: -s * 1.25, hp: -0.35, hipYaw: s * 0.3, hl: [x - s * 0.04 + 0.05, h, 0.2], hr: [x - s * 0.04 - 0.05, h, 0.2], fl: [x - s * 1.3 + 0.06, 0.07 + h * 0.2, -0.12], fr: [x - s * 1.26 - 0.06, 0.05 + h * 0.12, 0.1], tl: 0.9, tr: 0.7 }); },
  pickup: () => pose({ palm: 1, p: [0, 0.6, -0.1], pitch: 1.05, hp: -0.5, fl: [0.2, 0, 0.25], fr: [-0.18, 0, -0.25], tr: 0.5, hl: [0.08, 0.2, 0.55], hr: [-0.08, 0.16, 0.55] }),
  hold: () => pose({ palm: 1, p: [0, 0.88, 0], pitch: 0.1, hl: [0.07, 1.12, 0.3], hr: [-0.07, 1.12, 0.3], fl: [0.17, 0, 0.1], fr: [-0.17, 0, -0.1] }),
  // y: height of the ball, s: sideways offset in local space
  grab: (x, y, z) => {
    const low = clamp(1 - y / 0.9, 0, 1), side = clamp(Math.abs(x) / 0.9, 0, 1), sg = Math.sign(x) || 1;
    return pose({
      palm: 1, p: [x * 0.45, 0.9 - low * 0.42 - side * 0.12, z * 0.25 - low * 0.14], pitch: 0.12 + low * 0.95, roll: -sg * side * 0.65, hp: -0.3 - low * 0.25,
      hl: [x + 0.065, y - 0.02, z - 0.06], hr: [x - 0.065, y - 0.02, z - 0.06], fl: [0.25, side * (sg < 0 ? 0.08 : 0), low * 0.16], fr: [-0.25, side * (sg > 0 ? 0.08 : 0), low * -0.12], tr: low * 0.4,
    });
  },
  cheer: t => {
    const j = Math.max(0, Math.sin(t * 8)) * 0.22;
    return pose({ p: [0, 0.92 + j, 0], hp: -0.2, fl: [0.14, j, 0], fr: [-0.14, j, 0], tl: j * 2, tr: j * 2, hl: [0.34, 1.92 + j, 0.05], hr: [-0.34, 1.92 + j, 0.05] });
  },
  dejected: () => pose({ pitch: 0.12, hp: 0.45, hl: [0.2, 0.95, 0.14], hr: [-0.24, 0.85, 0.08] }),
  sig6: () => pose({ hp: -0.15, hl: [0.16, 1.98, 0.02], hr: [-0.16, 1.98, 0.02] }),
  sig4: t => pose({ hl: [0.25, 0.88, 0.08], hr: [0.05 + Math.sin(t * 7) * 0.4, 1.2, 0.42] }),
  sigOut: () => pose({ hr: [-0.16, 1.98, 0.14] }),
  sigWide: () => pose({ hl: [0.76, 1.42, 0.02], hr: [-0.76, 1.42, 0.02] }),
  sigNB: () => pose({ hr: [-0.76, 1.42, 0.02] }),
};

/* ---------- batting: bat grip (bg), bat direction (bd, grip to toe), bat face (bf) ---------- */
const batBase = o => pose({ yaw: 0.12, hy: 1.15, hp: 0.12, fl: [0.23, 0, 0], fr: [-0.23, 0, 0], fyl: 0.35, fyr: 0, ...o });
export const Bat = {
  stance: t => { const tap = Math.max(0, Math.sin(t * 5)) * 0.04; return batBase({ p: [0, 0.81, -0.05], pitch: 0.4, fl: [0.21, 0, 0], fr: [-0.21, 0, 0], bg: [0.02, 0.84, 0.33], bd: [-0.38, -0.92 + tap, 0.06], bf: [1, 0, 0.12] }); },
  lift: () => batBase({ p: [-0.04, 0.81, -0.05], pitch: 0.32, yaw: -0.12, bg: [-0.14, 1.03, 0.36], bd: [-0.6, 0.78, 0.02], bf: [0.75, 0.6, 0.1] }),
  // running between the wickets: bat in one hand, swinging with the arm; s: 0..1 stretch for the crease
  run: (q, s) => {
    const f = clamp((q.hr[2] - 0.1) / 0.26, -1, 1); q.bg = [...q.hr]; q.bg[0] -= 0.04; q.bg[1] -= 0.1; q.bd = [-0.12, -0.62 + f * 0.12, 0.62 + f * 0.2]; q.bf = [-0.9, 0, 0.2];
    if (s > 0) { const r = { ...q, p: [0, q.p[1] - 0.12, 0.05], pitch: 0.75, hp: -0.55, yaw: 0.45, bg: [-0.2, 0.62, 0.62], bd: [0, -0.62, 0.78], hl: [0.32, 1.0, -0.2] }; q = mix(q, r, ease(s)); }
    return q;
  },
  // c: contact point in batter-local space; k: 0..1 down to contact, 1..2 follow-through
  swing(kind, c, k, loft, aim = 0) {
    const reach = clamp(c[2] - 0.6, -0.3, 0.55), front = ['drive', 'defend', 'flick', 'slog'].includes(kind), flat = ['cut', 'pull', 'sweep'].includes(kind);
    // d: bat at contact, m/f: waypoints before and after, g2: where the hands finish, y: torso turn
    const D = {
      drive:  { m: [-0.92, -0.05, 0.1], d: [-0.02, -0.98, 0.14], f1: [0.95, -0.2, 0.18], f2: [0.1, 0.55, -0.82], g2: [0.4, 1.5, 0.2], y: [-0.15, 0.32, 0.95], face: [1, 0.05, 0.05], lean: 0.46 },
      slog:   { m: [-0.86, 0.1, 0.4], d: [0.12, -0.86, 0.42], f1: [0.94, 0.05, 0.1], f2: [-0.45, 0.35, -0.82], g2: [0.26, 1.66, 0.06], y: [-0.35, 0.4, 1.35], face: [1, 0.35, 0], lean: 0.2 },
      flick:  { m: [-0.9, -0.2, 0.1], d: [0.06, -0.97, 0.16], f1: [0.85, 0.1, -0.35], f2: [0.25, 0.75, -0.6], g2: [0.44, 1.26, 0.2], y: [-0.05, 0.4, 1.05], face: [0.9, 0, -0.4], lean: 0.38 },
      defend: { m: [-0.7, -0.6, 0.1], d: [-0.16, -0.97, 0.12], f1: [-0.15, -0.97, 0.12], f2: [-0.15, -0.97, 0.12], g2: null, y: [0, 0.15, 0.15], face: [1, -0.15, 0], lean: 0.5 },
      cut:    { m: [-0.75, 0.4, 0.5], d: [0.06, -0.2, 0.97], f1: [0.8, -0.1, 0.55], f2: [0.65, 0.5, -0.55], g2: [0.4, 1.32, 0.3], y: [-0.3, 0.1, 0.6], face: [0.55, 0.35, 0.3], lean: 0.34 },
      late:   { m: [-0.7, 0.35, 0.6], d: [-0.35, -0.35, 0.87], f1: [0.1, -0.5, 0.86], f2: [0.5, -0.4, 0.76], g2: [0.2, 1.0, 0.5], y: [-0.35, -0.1, 0.12], face: [0.1, 0.6, 0.5], lean: 0.45 },
      pull:   { m: [-0.74, 0.22, 0.64], d: [0.2, -0.08, 0.97], f1: [0.97, 0.15, 0.05], f2: [-0.35, 0.3, -0.89], g2: [0.22, 1.5, 0.08], y: [-0.4, 0.45, 1.4], face: [1, 0.1, -0.2], lean: 0.16 },
      sweep:  { m: [-0.72, 0.25, 0.64], d: [0.12, -0.3, 0.94], f1: [0.95, 0.05, 0.2], f2: [-0.3, 0.55, -0.78], g2: [0.3, loft ? 1.35 : 1.1, 0.16], y: [-0.4, 0.4, 1.3], face: [1, 0.2, -0.2], lean: 0.42 },
    }[kind];
    const n = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, m3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
    // smooth curve through the waypoints so the bat never changes speed abruptly
    const curve = (a, b, d, t) => n(a.map((v, i) => lerp(lerp(v, b[i] * 1.35, t), lerp(b[i] * 1.35, d[i], t), t)));
    if (front && kind !== 'defend') D.face = [Math.cos(aim * 0.7), D.face[1], Math.sin(aim * 0.7)]; // open or close the face to the target
    const long = front ? 0.57 - clamp(c[1] - 0.7, 0, 0.5) * 0.36 : 0.57, d = n(D.d), g = c.map((v, i) => v - d[i] * long), lift = Bat.lift(), g2 = D.g2 || g;
    const step = ease(clamp(k / 0.55, 0, 1)), after = ease(clamp((k - 1) / 0.75, 0, 1)), up = after * (kind === 'defend' ? 0.2 : 1);
    const base = clamp(g[2] - 0.4, -0.5, 0.35) * step; // give the arms room: step inside or across the line
    const legs = kind === 'sweep' ? { fl: [0.5, 0, base + 0.2], fr: [-0.42, up * 0.02, base], p: [0.02, 0.5, base], tr: 1.15, fyl: 0.6, fyr: 0.2 }
      : flat ? { fl: [0.24 + up * (kind === 'pull' ? 0.05 : 0), up * (kind === 'pull' ? 0.07 : 0), base - (kind === 'pull' ? 0.1 : 0)], fr: [-0.3, 0, base + (kind === 'cut' ? 0.16 : 0.08)], p: [-0.1, kind === 'pull' ? 0.86 : 0.8, base], tl: kind === 'cut' ? 0.3 : 0, fyl: 0.5 + up * (kind === 'pull' ? 0.6 : 0), fyr: kind === 'pull' ? 0.4 + up * 0.5 : 0 }
      : kind === 'slog' ? { fl: [0.42, 0, -0.12], fr: [-0.34, up * 0.05, 0.02], p: [0.06 + up * 0.06, 0.8 + up * 0.05, reach * 0.5], tr: up * 0.75, fyl: 1.0, fyr: up * 0.8 }
      : front ? { fl: [0.52, 0, clamp(c[2] - 0.3, -0.05, 0.5)], fr: [-0.27 + up * 0.05, up * 0.05, 0.02], p: [0.17 + up * 0.05, 0.76 + up * 0.04, 0.02 + reach * 0.75], tr: 0.35 + up * 0.5, fyl: 0.75, fyr: up * 0.55 }
      : { fl: [0.2, 0, 0.02 + reach * 0.5], fr: [-0.34, 0, 0.12 + reach * 0.85], p: [-0.14, 0.82, 0.06 + reach * 0.8], tl: 0.35, fyr: 0.1 };
    let bd, bg, yaw;
    if (k < 1) { const t = 0.3 * k + 0.7 * k * k * k; bd = curve(n(lift.bd), n(D.m), d, t); bg = m3(lift.bg, g, 1 - (1 - t) ** 1.5); yaw = lerp(D.y[0], D.y[1], ease(t)); }
    else { const t = clamp(k - 1, 0, 1), e = 1 - (1 - t) ** 2.4; bd = curve(d, n(D.f1), n(D.f2), e); bg = m3(g, g2, e); bg[0] += Math.sin(e * Math.PI) * (D.g2 ? 0.13 : 0); yaw = lerp(D.y[1], D.y[2], e); }
    const a = batBase({ ...legs, pitch: D.lean * (1 - up * 0.45), yaw, roll: front && kind !== 'slog' ? -0.1 * (1 - up) : kind === 'pull' ? 0.08 : 0, hipYaw: yaw * 0.45, hy: 1.12 - yaw * 0.85, hp: lerp(0.3, -0.08, up), bg, bd, bf: D.face });
    return step < 1 ? { ...mix(lift, a, step), bg, bd, bf: D.face } : a;
  },
  nonStriker: t => pose({ pitch: 0.2, p: [0, 0.88, 0], fl: [0.16, 0, 0.12], fr: [-0.16, 0, -0.12], hl: [0.22, 1.0, 0.2], bg: [-0.28, 0.98, 0.18], bd: [-0.12, -0.96, 0.25], bf: [0, 0.2, 1] }),
};
Bat.oneHand = new Set(['nonStriker']);

/* ---------- player ---------- */
const tmpM = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), Q = new THREE.Quaternion(), E = new THREE.Euler(), DOWN = V(0, -1, 0);

export class Player {
  // role: 'field' | 'bat' | 'keeper' | 'ump'
  constructor(scene, role, index = 0) {
    this.g = new THREE.Group(); scene.add(this.g); this.role = role; this.index = index;
    this.cur = P(); this.ph = index * 1.3; this.yaw = 0; 
    const s = 0.98 + ((index * 37) % 9) / 110;
    const c = col(this.tone = SKINS[(index * 7 + (role === 'bat' ? 1 : 2)) % SKINS.length]), white = new THREE.DataTexture(new Uint8Array([240, 236, 224, 255]), 1, 1); white.colorSpace = THREE.SRGBColorSpace; white.needsUpdate = true;
    this.g.scale.set(s * (0.96 + (index * 5 % 7) / 60), s, s * (0.98 + (index * 3 % 5) / 60));
    const u = this.u = { uSkin: { value: c }, uKit: { value: col('#fff') }, uTrim: { value: col('#222') }, uPants: { value: col('#15171a') }, uHair: { value: col(HAIR[index % 4]) }, uBeard: { value: [0.95, 0.5, 0.7, 0.9, 0.42, 0.6][index % 6] }, uPlain: { value: role === 'ump' ? 1 : 0 }, uMap: { value: white }, uGear: { value: white }, uBrand: { value: col('#222') }, uBrand2: { value: col('#fff') } };
    this.m = {}; const add = (k, geo, mat, parent = this.g, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return (this.m[k] = m); };
    // one continuous skinned body
    this.bones = B.BIND.map(p => { const b = new THREE.Bone(); b.position.set(...p); this.g.add(b); return b; });
    const body = this.body = new THREE.SkinnedMesh(S.body, B.bodyMat(u)); body.castShadow = body.receiveShadow = true; body.boundingSphere = new THREE.Sphere(V(0, 1, 0), 1.6); this.g.add(body);
    body.bind(new THREE.Skeleton(this.bones, B.BIND.map(p => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]))), new THREE.Matrix4());
    add('collar', COLLAR, B.collarMat(u), this.bones[1]).position.y = -0.92;
    const bat = role === 'bat', keep = role === 'keeper', hg = bat ? 'grip' : keep ? 'kglove' : 'hand', hm = bat ? B.gloveMat(u) : keep ? B.kgloveMat(u) : B.handMat(u), sm = B.shoeMat(u), pm = B.padMat(u);
    for (const q of ['l', 'r']) {
      add('ha' + q, S[hg + (q === 'r' ? 'R' : '')], hm); add('ft' + q, S.shoe, sm); const sn = this.m['sn' + q] = new THREE.Object3D(); this.g.add(sn); if (bat || keep) add('pd' + q, S.pad, pm, sn);
    }
    const head = this.head = new THREE.Group(); this.g.add(head); const face = index % 4, gear = bat ? 'helmet' : role === 'ump' ? 'hat' : 'cap'; add('head', headGeo(face, gear), headMat(face, u), head); const lk = locks(face, gear); if (lk) add('locks', lk.geo, lk.mat, head);
    head.scale.set(1 + ((index * 5) % 7 - 3) * 0.007, 1 + ((index * 3) % 5 - 2) * 0.009, 1 + ((index * 2) % 5 - 2) * 0.006);
    if (bat) {
      add('helmet', S.helmet, B.helmMat(u), head);
      [-0.012, -0.036, -0.06, -0.083].forEach((y, i) => { const b = add('bar' + i, GEO.bar, COMMON.steel, head, false); b.position.set(0, y, 0.03 - i * 0.004); b.scale.set(1 - i * 0.05, 1, 1.12 - i * 0.03); });
      for (const x of [-0.035, 0.035]) { const b = add('rail' + x, GEO.rail, COMMON.steel, head, false); b.position.set(x, -0.047, 0.121); b.rotation.x = 0.1; }
    } else if (role === 'ump') { add('hat', GEO.hat, COMMON.straw, head).position.y = 0.058; add('hatTop', GEO.hatTop, COMMON.straw, head).position.set(0, 0.105, -0.012); add('band', GEO.band, COMMON.black, head, false).position.set(0, 0.073, -0.012); }
    else add('cap', S.cap, B.capMat(u), head);
    if (bat) {
      const w = this.bat = new THREE.Group(); this.g.add(w); COMMON.wood.map ||= willow(); COMMON.wood.color.set('#fff'); // toe along -Y, face +Z
      this.stick = std('#fff', { roughness: 0.4, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }); this.back = std('#fff', { roughness: 0.45 }); this.grip = std('#222', { roughness: 0.95 });
      add('handle', GEO.handle, this.grip, w).position.y = -0.088; add('blade', GEO.blade, COMMON.wood, w).position.y = -0.51; add('spine', GEO.spine, this.back, w).position.set(0, -0.53, -0.02); add('sticker', GEO.sticker, this.stick, w, false).position.set(0, -0.43, 0.0192);
    }
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.34, depthWrite: false, alphaMap: softSpot() })); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.022; this.g.add(blob);
  }
  dress(kit, name = '', index = this.index) {
    const u = this.u; if (this.role === 'ump') { u.uKit.value.set('#f0ece0'); return; }
    u.uKit.value.set(kit.kit); u.uTrim.value.set(kit.trim); u.uPants.value.set(kit.pants || kit.kit).multiplyScalar(kit.pants ? 0.9 : 0.82); const q = kit.squad?.[clamp(index, 0, 10)]; this.sponsor(brandFor(q?.kit));
    if (q) u.uSkin.value.set(TONE[q.tone]);
    u.uMap.value = B.jersey(kit, name, String(q?.num ?? 7), kit.style || 0);
  }
  sponsor(b) {
    if (b === this.brand) return; this.brand = b; const u = this.u; u.uGear.value = logo(b); u.uBrand.value.set(b.a); u.uBrand2.value.set(b.b);
    if (this.bat) { this.stick.map = batFace(b); this.back.map = batBack(b); this.grip.color.set(b.b); this.stick.needsUpdate = this.back.needsUpdate = true; }
  }
  detail(cam) { // pixels matter, not metres: allow for zoom
    const far = cam.position.distanceTo(this.g.position) * Math.tan(cam.fov * Math.PI / 360) > 3.4; if (far === this.far) return; this.far = far;
    const T = far ? FAR : NEAR; this.g.traverse(o => { if (o.isMesh && T.has(o.geometry)) o.geometry = T.get(o.geometry); });
  }
  at(x, z, yaw) { this.g.position.set(x, 0, z); if (yaw !== undefined) { this.yaw = yaw; this.g.rotation.y = yaw; } }
  face(yaw, dt, k = 9) { let d = yaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * (1 - Math.exp(-k * dt)); this.g.rotation.y = this.yaw; }
  toLocal(v) { return this.g.worldToLocal(v.clone()); }
  handWorld(s = 'r') { this.g.updateMatrixWorld(); return this.m['ha' + s].localToWorld(V(0, 0.08, this.role === 'keeper' ? 0.075 : 0.05)); } // in the palm
  cup() { return this.handWorld('l').lerp(this.handWorld('r'), 0.5); } // between both hands
  // Blend toward a pose; rate Infinity sets it at once.
  to(p, dt, rate = 12) { this.cur = rate === Infinity ? p : mix(this.cur, p, 1 - Math.exp(-rate * dt)); this.apply(); }

  bone(mesh, a, dir, front) {
    Y.copy(dir).normalize(); Z.copy(front).addScaledVector(Y, -front.dot(Y));
    if (Z.lengthSq() < 1e-5) Z.set(0, 1, 0.01).addScaledVector(Y, -Y.y); Z.normalize();
    X.crossVectors(Y, Z); mesh.position.copy(a); mesh.quaternion.setFromRotationMatrix(tmpM.makeBasis(X, Y, Z));
  }
  ik(root, target, a, b, pole) {
    const d = target.clone().sub(root); let l = d.length(); const max = a + b - 0.002;
    if (l > max) { d.multiplyScalar(max / l); l = max; } l = Math.max(l, 0.12); d.normalize();
    const x = (a * a - b * b + l * l) / (2 * l), h = Math.sqrt(Math.max(0, a * a - x * x));
    const pp = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return { mid: root.clone().addScaledVector(d, x).addScaledVector(pp, h), end: root.clone().addScaledVector(d, l) };
  }
  // Close a glove on the handle at t: thumb side towards the blade, knuckles turned the way the forearm comes in.
  hold(t, fd, sg) {
    const d = V(0, -1, 0).applyQuaternion(this.bat.quaternion), y = fd.clone().addScaledVector(d, -fd.dot(d)); if (y.lengthSq() < 0.02) y.add(V(0, 0, 1).applyQuaternion(this.bat.quaternion).multiplyScalar(0.2)); y.normalize();
    y.addScaledVector(d, clamp(fd.dot(d), -0.38, 0.38)).normalize(); const x = d.multiplyScalar(-sg); x.addScaledVector(y, -x.dot(y)).normalize(); const z = V().crossVectors(x, y);
    this.hq = new THREE.Quaternion().setFromRotationMatrix(tmpM.makeBasis(x, y, z)); this.wr = t.clone().addScaledVector(y, -B.GRIP[1]).addScaledVector(z, -B.GRIP[2]);
  }
  // Turn a skin bone from its bind direction to `dir` with no twist, so joints never pinch.
  aimBone(i, at, dir, bind, parent) {
    const b = this.bones[i], rel = dir.clone().normalize().applyQuaternion(Q.copy(parent).invert()); b.position.copy(at); b.quaternion.copy(parent).multiply(Q.setFromUnitVectors(bind, rel)); return b.quaternion;
  }
  apply() {
    const c = this.cur, m = this.m, b = this.bones, pel = V(...c.p);
    const tq = new THREE.Quaternion().setFromEuler(E.set(c.pitch, c.yaw, c.roll, 'YXZ')), hq = new THREE.Quaternion().setFromEuler(E.set(c.pitch * 0.3, c.hipYaw + c.yaw * 0.4, c.roll * 0.3, 'YXZ'));
    const on = (x, y, z) => V(x, y, z).applyQuaternion(tq).add(pel);
    b[1].position.copy(pel); b[1].quaternion.copy(tq); b[0].position.copy(pel).y -= 0.02; b[0].quaternion.copy(hq);
    for (const s of ['l', 'r']) {
      const L = s === 'l', sg = L ? 1 : -1, f = c['f' + s], fy = c['fy' + s], toe = c['t' + s], root = V(sg * 0.09, -0.05, 0).applyQuaternion(hq).add(pel);
      const pole = V(Math.sin(fy * 0.8) + sg * 0.12, 0, 1), ank = V(f[0], f[1] + ANKLE + Math.sin(toe) * 0.1, f[2]), r = this.ik(root, ank, THIGH, SHIN, pole), up = r.mid.clone().sub(r.end);
      const tqn = this.aimBone(L ? 6 : 7, root, r.mid.clone().sub(root), V(sg * 0.01, -THIGH, 0.004).normalize(), hq).clone(); this.aimBone(L ? 8 : 9, r.mid, up.clone().negate(), DOWN, tqn);
      this.bone(m['sn' + s], r.end, up, pole); m['ft' + s].rotation.set(toe, fy, 0, 'YXZ'); m['ft' + s].position.set(0, -0.045, 0.06).applyEuler(m['ft' + s].rotation).add(r.end);
    }
    const root = { l: on(0.2, 0.43, 0), r: on(-0.2, 0.43, 0) }; let hl = V(...c.hl), hr = V(...c.hr);
    if (this.bat && c.bg) {
      const g = V(...c.bg), d = V(...c.bd).normalize(), max = UARM + FARM - 0.01;
      // keep the handle where both hands can hold it
      for (let i = 0; i < 4; i++) for (const [q, o] of this.oneHand ? [['r', 0.1]] : [['l', 0], ['r', 0.1]]) { const h = g.clone().addScaledVector(d, o), v = h.sub(root[q]), l = v.length(); if (l > max) g.addScaledVector(v, max / l - 1); }
      Y.copy(d).negate(); Z.set(...c.bf).addScaledVector(Y, -V(...c.bf).dot(Y)); if (Z.lengthSq() < 1e-4) Z.set(0.1, 0, 1).addScaledVector(Y, -Y.z); Z.normalize(); X.crossVectors(Y, Z);
      this.bat.position.copy(g); this.bat.quaternion.setFromRotationMatrix(tmpM.makeBasis(X, Y, Z)); hr = g.clone().addScaledVector(d, 0.1); if (!this.oneHand) hl = g.clone();
    }
    // the shoulder girdle rises and closes in as a hand goes overhead
    for (const [s, h] of [['l', hl], ['r', hr]]) { const up = clamp((h.y - root[s].y) / 0.5, 0, 1); if (up) root[s].add(V((s === 'l' ? -1 : 1) * 0.026 * up, 0.045 * up, 0).applyQuaternion(tq)); }
    for (const s of ['l', 'r']) {
      const L = s === 'l', sg = L ? 1 : -1, t = L ? hl : hr, grip = this.bat && c.bg && (!L || !this.oneHand);
      // batting: elbows away from the ribs. The wrist sits where the closed glove has the handle inside it.
      const pole = (grip ? V(sg * 0.95, -0.55, this.oneHand ? -0.5 : 0.25) : V(sg * 0.28, -0.5, -0.7)).applyQuaternion(tq); let wrist = t.clone(), r, fd;
      for (let i = 0; i < (grip ? 4 : 1); i++) { r = this.ik(root[s], wrist, UARM, FARM, pole); fd = r.end.clone().sub(r.mid).normalize(); if (grip) { this.hold(t, fd, sg); wrist = this.wr.clone(); } }
      const uq = this.aimBone(L ? 2 : 3, root[s], r.mid.clone().sub(root[s]), V(sg * B.AD[0], B.AD[1], 0), tq).clone(); this.aimBone(L ? 4 : 5, r.mid, fd, V(sg * B.AD[0], B.AD[1], 0), uq);
      if (grip) { m['ha' + s].position.copy(this.wr); m['ha' + s].quaternion.copy(this.hq); }
      else this.bone(m['ha' + s], r.end, fd, V(-sg * 0.6, -0.2 + c.palm * 0.75, 0.7 - c.palm * 0.15).applyQuaternion(tq));
    }
    const nk = on(0, 0.5, 0); this.head.quaternion.setFromEuler(E.set(c.pitch + c.hp, c.yaw + c.hy, c.roll * 0.3, 'YXZ'));
    Q.setFromEuler(E.set(c.pitch * 0.85 + c.hp * 0.3, c.yaw, c.roll * 0.8, 'YXZ')); this.head.position.copy(nk).add(V(0, 0.18, 0.012).applyQuaternion(Q));
  }
  runStep(dt, speed) {
    const L = clamp(1 + 0.34 * speed, 1.5, 3.2), e = clamp(0.35 + speed / 10, 0.5, 1); this.ph += dt * speed * 2 * Math.PI / L; return Poses.run(this.ph, e, 0.8 * e / L);
  }
}
