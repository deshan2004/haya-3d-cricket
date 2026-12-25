// Scanned-photo heads from the Microsoft Rocketbox library (MIT), packed by tools/heads.mjs.
import * as THREE from 'three';
import DATA from './assets/heads.json';
import f1 from './assets/face01.jpg'; import f2 from './assets/face02.jpg'; import f3 from './assets/face03.jpg'; import f4 from './assets/face04.jpg';
import b1 from './assets/bump01.jpg'; import b2 from './assets/bump02.jpg'; import b3 from './assets/bump03.jpg'; import b4 from './assets/bump04.jpg';
import lockImg from './assets/locks03.png';

const KEYS = ['01', '02', '03', '04'], FACE = [f1, f2, f3, f4], BUMP = [b1, b2, b3, b4], memo = new Map();
const once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
const tex = (src, colour) => once(src, () => { const t = new THREE.TextureLoader().load(src); t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; });

// Hair must stay under the headgear: [centre y, z, radii x, y, z, height where it starts, blend]
const GEAR = { cap: [0.04, -0.014, 0.082, 0.084, 0.102, 0.03, 0.02], helmet: [0.036, -0.012, 0.092, 0.106, 0.115, -0.07, 0.02], hat: [0.03, -0.012, 0.08, 0.085, 0.09, 0.03, 0.02] };
function build(d, gear) {
  const g = new THREE.BufferGeometry(), un = (s, k) => Float32Array.from(new Int16Array(bytes(s)), v => v / 32767 * k), p = un(d.p, 0.36), [cy, cz, rx, ry, rz, from, soft] = GEAR[gear];
  for (let i = 0; i < p.length; i += 3) {
    const y = p[i + 1] - cy, z = p[i + 2] - cz, r = Math.hypot(p[i] / rx, y / ry, z / rz), w = Math.min(1, Math.max(0, (p[i + 1] - from + z * -0.06) / soft)) * (gear === 'helmet' ? Math.min(1, Math.max(0, (0.05 - p[i + 2]) / 0.03 + Math.max(0, p[i + 1] - 0.03) * 60 + Math.max(0, Math.abs(p[i]) - 0.08) * 150)) : 1);
    if (r > 1) { const k = 1 + (1 / r - 1) * w; p[i] *= k; p[i + 1] = cy + y * k; p[i + 2] = cz + z * k; }
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(un(d.n, 1), 3)); g.setAttribute('uv', new THREE.BufferAttribute(un(d.u, 2), 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(d.i)), 1)); return g;
}
export const headGeo = (i, gear) => once(`g${i}${gear}`, () => build(DATA[KEYS[i]].head, gear));

export function headMat(i, u) {
  const m = new THREE.MeshStandardMaterial({ map: tex(FACE[i], true), normalMap: tex(BUMP[i]), roughness: 0.55 }), tone = new THREE.Vector3(...DATA[KEYS[i]].tone);
  m.onBeforeCompile = s => {
    s.uniforms.uSkin = u.uSkin; s.uniforms.uTone = { value: tone };
    // The photo keeps its pores, lips and stubble; only its overall tone moves to this player's.
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSkin,uTone;float Sk=0.,Eye=0.;')
      .replace('#include <map_fragment>', `vec3 C=texture2D(map,vMapUv).rgb;Eye=step(vMapUv.x,.36)*step(vMapUv.y,.17);float inner=step(vMapUv.x,.23)*step(vMapUv.y,.38);float lum=dot(C,vec3(.3,.5,.2))/dot(uTone,vec3(.3,.5,.2));Sk=smoothstep(.12,.45,lum)*(1.-max(Eye,inner));vec3 k=uSkin/uTone;k=mix(vec3(dot(k,vec3(.4,.45,.15))),k,.6);C*=mix(k,vec3(1.),max(Eye,inner));
        float ir=length(vMapUv-vec2(.2627,.068)),deep=smoothstep(.5,.2,uSkin.r);C=mix(C,C*mix(vec3(1.),vec3(.62,.33,.17),deep),Eye*smoothstep(.0195,.0165,ir));C*=mix(1.,.72,Eye);diffuseColor.rgb=C;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.72,.5,Sk),.12,Eye);')
      .replace('#include <opaque_fragment>', 'outgoingLight+=(reflectedLight.indirectDiffuse*vec3(.4,.11,.06)+reflectedLight.directDiffuse*vec3(.16,.045,.02))*Sk;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'photo-head'; return m;
}
export function locks(i, gear) {
  const d = DATA[KEYS[i]].opacity; if (!d) return null;
  const hang = () => { // under a helmet only the locks behind the ears show
    const g = build(d, gear); if (gear !== 'helmet') return g; const p = g.attributes.position, ix = [...g.index.array], out = [];
    for (let k = 0; k < ix.length; k += 3) { const t = ix.slice(k, k + 3); if (t.every(v => p.getZ(v) < -0.03 && p.getY(v) < -0.035)) out.push(...t); } g.setIndex(out); return g;
  };
  return { geo: once(`l${i}${gear}`, hang), mat: once('lockMat', () => new THREE.MeshStandardMaterial({ map: tex(lockImg, true), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 })) };
}
