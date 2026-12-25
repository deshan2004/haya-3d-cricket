// The opening film and the toss: where everyone stands and where the camera is at each moment.
import * as THREE from 'three';
import { Poses, Bat, bowlerZ } from './player.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = k => (k = clamp(k, 0, 1), k * k * (3 - 2 * k)), mixV = (a, b, k) => V(...a).lerp(V(...b), k);
const shot = (p, l, f, c = 1.6) => ({ p: p.isVector3 ? p : V(...p), l: l.isVector3 ? l : V(...l), f, c, ball: null });

/* ---------- opening: the ground, a ball bowled, a ball hit ---------- */
export const FILM = 7.1;
export function filmShot(t, { fielders, cast }, dt) {
  if (t >= FILM) return null;
  if (t < 2.7) { const k = ease(t / 2.9); const s = shot(mixV([48, 27, 40], [19, 6.5, 27], k), mixV([0, 9, 0], [0, 1.5, 0], k), 50); s.ball = V(0, -5, 0); return s; }
  if (t < 4.9) {
    const v = t - 2.7, u = -0.8 + v * 0.52, b = fielders[0], z = u < -0.62 ? bowlerZ(-0.62, 'pace') + (u + 0.62) * 6.5 : bowlerZ(u, 'pace'); b.at(0.56, z, 0); b.to(u < -0.62 ? b.runStep(dt * 0.52, 6.5) : Poses.bowl(u, 'pace'), 0, Infinity);
    const s = shot([2.6 - v * 0.3, 0.65, -4.6], [0.3, 1.4, z], 40); s.ball = u < 0 ? b.handWorld('r') : V(0.35, 2.15 - u * 4, z + 0.4 + u * 34); s.word = 'Bowl'; s.trail = u >= 0; return s;
  }
  const v = t - 4.9, k = v < 0.95 ? v / 0.95 : 1 + (v - 0.95) * 0.82, c = [0.4, 0.7, 0.7], m = cast.st; m.oneHand = false; m.at(-0.62, 8.95, Math.PI / 2); m.to(k < 0.12 ? Bat.lift() : Bat.swing('slog', c, Math.min(k, 2), true, 0), 0, Infinity);
  const s = shot([3.5 - v * 0.2, 0.75, 5.5], [-0.35, 1.25 + Math.max(0, k - 1) * 0.35, 8.9], 38), a = 1 - k, o = k - 1; s.ball = k < 1 ? V(0.08, 0.7 + a * 0.5, 8.55 - a * 11) : V(0.08 - o * 5, 0.7 + o * 15, 8.55 - o * 20); s.word = 'Bat'; s.trail = true; s.hit = k >= 1; return s;
}

/* ---------- toss ---------- */
function face(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#e0ac3c'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = g.fillStyle = '#6d4508'; g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke(); g.lineCap = 'butt'; draw(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export class Coin {
  constructor(scene) {
    const heads = face(g => { g.lineWidth = 30; g.beginPath(); g.moveTo(128, 196); g.lineTo(128, 128); g.moveTo(128, 138); g.lineTo(78, 56); g.moveTo(128, 138); g.lineTo(178, 56); g.stroke(); g.beginPath(); g.arc(128, 66, 22, 0, 7); g.fill(); }); // the umpire from the logo: a head
    const tails = face(g => { g.lineWidth = 15; for (const x of [92, 128, 164]) { g.beginPath(); g.moveTo(x, 80); g.lineTo(x, 200); g.stroke(); } g.lineWidth = 11; g.beginPath(); g.moveTo(80, 68); g.lineTo(125, 68); g.moveTo(131, 68); g.lineTo(176, 68); g.stroke(); });
    const mat = map => new THREE.MeshStandardMaterial({ color: '#ffe6ae', map, metalness: 0.35, roughness: 0.4 });
    this.m = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.014, 48), [new THREE.MeshStandardMaterial({ color: '#c9962f', metalness: 0.5, roughness: 0.4 }), mat(heads), mat(tails)]); this.m.rotation.y = Math.PI / 2; this.m.castShadow = true;
    this.g = new THREE.Group(); this.g.add(this.m); this.g.visible = false; scene.add(this.g);
  }
}
export const FLIP = 1.75, LAND = V(0.3, 0.05, 1.55), LOOKED = 3.9;
export const cardShot = t => { const k = ease(t / 4.2); return { ...shot(mixV([-34, 15, 40], [-13, 6, 21], k), mixV([0, 6, 0], [0, 1, 0], k), 48), ball: V(0, -5, 0) }; };
// st: 'call' | 'flip' | 'end', t: seconds in that stage, res: 'heads' | 'tails'
export function tossShot({ st, t, res }, clock, { fielders, cast }, coin) {
  const put = (m, x, z, y, p) => { m.at(x, z, y); m.to(p, 0, Infinity); }, hand = () => V(-0.16, 1.2, -0.1);
  const up = st === 'flip' ? clamp(t / 0.16, 0, 1) - ease((t - 0.7) / 0.5) : 0, h = Poses.stand(clock); if (st !== 'end' || t < 0) { const low = st === 'flip' && t > 1.1 ? ease((t - 1.1) / 0.5) : 0; h.hr = [-0.15 - low * 0.095, 1.12 + up * 0.36 - low * 0.305, 0.36 - low * 0.29]; }
  put(cast.ump, 0, -0.45, 0, h); put(fielders[2], -1.2, 0.05, 0.95, Poses.stand(clock + 1)); put(fielders[3], 1.2, 0.05, -0.95, Poses.stand(clock + 2.2));
  [4, 5, 6, 0].forEach((n, i) => put(fielders[n], -2.5 - i * 0.85, -3.6 - i * 0.12, 0.3, Poses.stand(clock + n))); [7, 8, 9, 10].forEach((n, i) => put(fielders[n], 2.5 + i * 0.85, -3.6 - i * 0.12, -0.3, Poses.stand(clock + n)));
  cast.ns.at(-34, -44); cast.st.at(-36, -44);
  const g = coin.g, flat = (res === 'tails' ? Math.PI : 0); g.visible = true; let s = shot([Math.sin(clock * 0.25) * 0.5, 1.55, 5.3], [0, 1.25, 0], 40, 1.9);
  if (st === 'call') { g.position.copy(hand()); g.rotation.x = 0; g.scale.setScalar(0.6); }
  else {
    const y0 = 1.55, v = (4.905 * FLIP * FLIP - y0 + LAND.y) / FLIP, k = Math.min(t / FLIP, 1), air = st === 'flip' && t < FLIP, hop = st === 'flip' ? clamp((t - FLIP) / 0.32, 0, 1) : 1;
    g.position.set(-0.16 + (LAND.x + 0.16) * k, air ? y0 + v * t - 4.905 * t * t : LAND.y + Math.sin(hop * Math.PI) * 0.1, -0.1 + (LAND.z + 0.1) * k); g.rotation.x = air ? flat + (k - 1) * Math.PI * 22 : flat + Math.sin(hop * Math.PI) * 0.35; g.scale.setScalar(air ? 1 + Math.sin(k * Math.PI) * 0.9 : 1);
    if (air) s = shot([0, 1.3, 5.7], [0, 1.25 + Math.max(0, g.position.y - 1.6) * 0.62, 0], 46, 1.7);
    else if (st === 'flip') { const z = ease((t - FLIP - 0.3) / 1.4); s = shot([LAND.x + 0.05, 0.95 - z * 0.25, LAND.z + 0.62 - z * 0.15], [LAND.x, LAND.y, LAND.z], 34, 1.3); }
  }
  s.ball = V(0, -5, 0); return s;
}
