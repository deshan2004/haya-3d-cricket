// The crowd: a dozen or so modelled people are drawn once into a picture, and every seat shows one of
// them. In that picture red is shirt, green is skin and blue is hair and trousers, so each can be tinted.
import * as THREE from 'three';

const COLS = 8, CW = 1.1, CH = 2.2, V = (a) => new THREE.Vector3(...a);
const chan = ['1.,0.,0.', '0.,1.,0.', '0.,0.,1.'].map(c => new THREE.ShaderMaterial({ side: THREE.DoubleSide,
  vertexShader: 'varying vec3 n,p; void main(){ n=normalize(normalMatrix*normal); p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 n,p; void main(){ vec3 m=normalize(n); float l=.38+.62*clamp(dot(m,normalize(vec3(.35,.75,.55))),0.,1.); gl_FragColor=vec4(vec3(${c})*l,1.); }` }));
const [SHIRT, SKIN, DARK] = chan;

function figure(g, v, up) {
  const add = (geo, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
  const ball = new THREE.SphereGeometry(1, 20, 14);
  const limb = (a, b, r, m) => { a = V(a); b = V(b); const l = a.distanceTo(b), o = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), m); o.position.copy(a).lerp(b, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(o); };
  const h = up ? 0.9 : 0.46, lean = (v % 3 - 1) * 0.03, sh = h + 0.5, hx = lean * 1.6;
  if (up) for (const s of [-1, 1]) limb([s * 0.09, 0.05, 0], [s * 0.09, h, 0], 0.075, DARK);
  else for (const s of [-1, 1]) { limb([s * 0.09, h, 0.05], [s * 0.13, h + 0.02, 0.42], 0.08, DARK); limb([s * 0.13, h, 0.44], [s * 0.13, 0.06, 0.4], 0.06, DARK); }
  add(ball, SHIRT, lean * 0.5, h + 0.16, 0, 0.17, 0.26, 0.13); add(ball, SHIRT, lean, h + 0.36, 0, 0.2, 0.22, 0.125); limb([lean - 0.13, sh - 0.03, 0], [lean + 0.13, sh - 0.03, 0], 0.065, SHIRT);
  limb([hx, sh, 0], [hx, sh + 0.12, 0.01], 0.05, SKIN); const hy = sh + 0.2; add(ball, SKIN, hx, hy, 0.02, 0.082, 0.112, 0.098);
  add(ball, DARK, hx, hy + 0.035, -0.012, 0.09, 0.105, 0.1); if (v % 4 === 1) for (const s of [-1, 1]) limb([hx + s * 0.075, hy, -0.02], [hx + s * 0.085, hy - 0.17, 0], 0.035, DARK);
  if (v % 4 === 2) { add(ball, SHIRT, hx, hy + 0.055, 0, 0.095, 0.075, 0.105); add(ball, SHIRT, hx, hy + 0.045, 0.1, 0.07, 0.014, 0.075); }
  for (const s of [-1, 1]) add(ball, DARK, hx + s * 0.032, hy + 0.008, 0.112, 0.014, 0.009, 0.01);
  const S = s => [lean + s * 0.2, sh - 0.04, 0], arm = (s, e, w) => { const a = S(s), m = a.map((q, i) => q + (e[i] - q) * 0.62); limb(a, m, 0.052, SHIRT); limb(m, e, 0.038, SKIN); limb(e, w, 0.034, SKIN); add(ball, SKIN, w[0], w[1], w[2], 0.045, 0.055, 0.04); };
  if (up) for (const s of [-1, 1]) { const k = [0.12, 0.2, 0.05, 0.26, 0.16, 0.1, 0.22, 0.08][v], one = v === 5 && s > 0; one ? arm(s, [0.32, sh - 0.26, 0.08], [0.2, sh - 0.12, 0.25]) : arm(s, [s * (0.27 + k * 0.4), sh + 0.17, 0.05], [s * (0.2 + k), sh + 0.44, 0.08]); }
  else for (const s of [-1, 1]) {
    if (v % 4 === 3) arm(s, [s * 0.25, sh - 0.25, 0.14], [s * 0.03, sh - 0.1, 0.3]); // clapping
    else if (v === 2 && s > 0) arm(s, [0.27, sh - 0.22, 0.14], [0.1, sh + 0.12, 0.26]); // phone
    else if (v === 5 && s < 0) arm(s, [-0.3, sh + 0.14, 0.05], [-0.26, sh + 0.42, 0.08]);
    else arm(s, [s * 0.27, sh - 0.28, 0.06], [s * 0.12, h + 0.12, 0.32]);
  }
  if (up && v === 3) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.42, 14, 1), SHIRT), p = f.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 13) * 0.05); f.geometry.computeVertexNormals(); f.position.set(0, sh + 0.55, 0.1); g.add(f); }
}
function seat(g) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.05), SHIRT); b.position.set(0, 0.62, -0.1); b.rotation.x = -0.15; const s = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.4), SHIRT); s.position.set(0, 0.4, 0.12); s.rotation.x = -0.25; const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.05), DARK); l.position.set(0, 0.19, 0); g.add(b, s, l);
}
function atlas(r) {
  const sc = new THREE.Scene(); for (let v = 0; v < COLS; v++) for (const up of [0, 1]) { const g = new THREE.Group(); g.position.set((v + 0.5) * CW, up * CH + 0.02, 0); up || v < 7 ? figure(g, v, up) : seat(g); sc.add(g); }
  const c = new THREE.OrthographicCamera(0, COLS * CW, 2 * CH, 0, -5, 5), rt = new THREE.WebGLRenderTarget(COLS * 160, 640, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const col = new THREE.Color(), al = r.getClearAlpha(), old = r.getRenderTarget(); r.getClearColor(col); r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.render(sc, c); r.setRenderTarget(old); r.setClearColor(col, al);
  sc.traverse(o => o.geometry?.dispose()); return rt.texture;
}

const rnd = (a, b) => a + Math.random() * (b - a), SK = ['#8a5a3c', '#a87048', '#c79068', '#5b3826', '#dcae88', '#744628'], DK = ['#15120f', '#1d1a18', '#1a2233', '#2b2b30', '#3a2a1e'];
const GREY = new THREE.Color('#8d8a86'), MIX = ['#e9e6dc', '#c4c9cf', '#39424e', '#d7a13b', '#7c4a5a', '#5f86a8', '#f0ede4', '#2f6b52'];
export class Crowd {
  constructor(scene, renderer, rows, gap, time, hype) {
    const map = atlas(renderer), m = new THREE.MeshLambertMaterial({ color: '#fff', alphaToCoverage: true });
    m.onBeforeCompile = s => {
      s.uniforms.uT = time; s.uniforms.uH = hype; s.uniforms.uA = { value: map };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 who; attribute vec3 skin,dark; uniform float uT,uH; varying vec2 vA; varying vec3 vS,vK;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float live=step(who.x,6.5), sd=who.y, j=live*step(sd,uH*1.15); vS=skin; vK=dark;
          vA=vec2((who.x+(position.x/${CW.toFixed(1)}*who.z+.5))/8.,(j+position.y/${CH.toFixed(1)})*.5);
          transformed.xy*=who.w; transformed.y+=j*abs(sin(uT*(6.+sd*4.)+sd*40.))*.3*uH; transformed.x+=live*sin(uT*(.8+sd)+sd*60.)*.025*(1.+uH*3.)*position.y;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uA; varying vec2 vA; varying vec3 vS,vK;')
        .replace('#include <color_fragment>', `vec4 a=texture2D(uA,vA); if(a.a<.3) discard; vec3 k=a.rgb/a.a; diffuseColor.rgb=(k.r*vColor.rgb+k.g*vS+k.b*vK)*1.25; diffuseColor.a=smoothstep(.25,.7,a.a);`);
    };
    const quad = new THREE.PlaneGeometry(CW, CH).translate(0, CH / 2, 0); for (let i = 0; i < 4; i++) quad.attributes.normal.setXYZ(i, 0, 0.6, 0.8);
    const W = 16, wedge = Array.from({ length: W }, () => []); this.parts = [];
    for (const [r, y] of rows) { const n = Math.floor(Math.PI * 2 * r / gap); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; if ((a * 180 / Math.PI) % 15 < 0.95) continue; wedge[Math.floor(a / (Math.PI * 2) * W) % W].push([a + rnd(-0.0006, 0.0006), r + rnd(-0.06, 0.06), y, Math.random() < 0.09]); } }
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (const list of wedge) {
      const n = list.length, who = new Float32Array(n * 4), skin = new Float32Array(n * 3), dark = new Float32Array(n * 3), g = quad.clone(), im = new THREE.InstancedMesh(g, m, n);
      list.forEach(([a, r, y, no], i) => { who.set([no ? 7 : Math.floor(Math.random() * 7), Math.random(), Math.random() < 0.5 && !no ? -1 : 1, no ? 1 : rnd(0.9, 1.06)], i * 4); c.set(SK[Math.floor(Math.random() * 6)]).toArray(skin, i * 3); c.set(no ? '#50565c' : DK[Math.floor(Math.random() * 5)]).multiplyScalar(1.5).toArray(dark, i * 3); o.position.set(Math.sin(a) * r, y, Math.cos(a) * r); o.rotation.set(0, a + Math.PI, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
      g.setAttribute('who', new THREE.InstancedBufferAttribute(who, 4)); g.setAttribute('skin', new THREE.InstancedBufferAttribute(skin, 3)); g.setAttribute('dark', new THREE.InstancedBufferAttribute(dark, 3)); im.computeBoundingSphere(); im.who = who; scene.add(im); this.parts.push(im);
    }
  }
  dress(a, b) {
    const c = new THREE.Color();
    for (const w of this.parts) { for (let i = 0; i < w.count; i++) { if (w.who[i * 4] === 7) { w.setColorAt(i, c.set('#3d5f8f')); continue; } const r = Math.random(); w.setColorAt(i, c.set(r < 0.3 ? a.kit : r < 0.39 ? a.trim : r < 0.51 ? b.kit : MIX[Math.floor(Math.random() * 8)]).lerp(GREY, rnd(0.08, 0.3)).multiplyScalar(rnd(0.75, 1.1))); } w.instanceColor.needsUpdate = true; }
  }
}
