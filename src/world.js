import * as THREE from 'three';
import { STUMP_Z, BOUNDARY, BALL_R } from './sim.js';
import { Crowd } from './crowd.js';

// The roof and the back of the stands shade everything on the sun's side, players included. The stadium is a
// ring, so this is worked out from the light's direction instead of drawing the whole ground into a shadow map.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
  #if UNROLLED_LOOP_INDEX == 0
  { vec3 wq=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz, wl=normalize((vec4(directLight.direction,0.)*viewMatrix).xyz);
    float up=max(wl.y,.05), rr=length(wq.xz+wl.xz*max(33.-wq.y,0.)/up), rb=length(wq.xz+wl.xz*max(24.-wq.y,0.)/up);
    directLight.color*=1.-.94*max(smoothstep(80.5,83.5,rr)*(1.-smoothstep(100.,104.,rr)),smoothstep(98.5,100.5,rb)); }
  #endif`);

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const rnd = (a, b) => a + Math.random() * (b - a);

export const LIGHTS = {
  day:   { top: '#1d62b8', mid: '#7db8e6', low: '#dcebf2', sun: [-60, 75, 45], sunC: '#fff3dc', sunI: 3.7, hemi: ['#d6e6f6', '#6d7560', 1.0], fill: 0.2, exp: 0.88, env: 0.95, lamp: 0.0, stars: 0, cloud: 0.85, fog: '#cfe0ea', glow: 0.7 },
  dusk:  { top: '#27305f', mid: '#c8728a', low: '#ffb066', sun: [-85, 52, -40], sunC: '#ffb06a', sunI: 3.4, hemi: ['#c3b0d2', '#63604f', 0.6], fill: 0.55, exp: 0.95, env: 0.8, lamp: 0.75, stars: 0.2, cloud: 0.8, fog: '#c99a94', glow: 1 },
  night: { top: '#03060f', mid: '#0a1630', low: '#1c2f4d', sun: [34, 100, 38], sunC: '#eef4ff', sunI: 2.1, hemi: ['#9fb2d6', '#46504a', 0.5], fill: 0.5, exp: 1.0, env: 0.6, lamp: 1, stars: 1, cloud: 0.12, fog: '#101c30', glow: 0 },
};

export class World {
  constructor(renderer, quality) {
    this.scene = new THREE.Scene(); this.q = quality; this.r = renderer; this.time = { value: 0 }; this.hype = { value: 0 };
    this.scene.fog = new THREE.Fog('#000', 90, 420);
    this.sky(); this.lights(); this.ground(); this.stands(); this.boards(); this.lamps(); this.screens(); this.stumps(); this.ball(); this.fx(); this.markers();
  }
  sky() {
    this.skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, stars: { value: 0 }, cloud: { value: 0 }, glow: { value: 0 }, t: this.time };
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top,mid,low,sun; uniform float stars,cloud,glow,t;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
        void main(){ vec3 v=normalize(d); float y=max(v.y,0.);
          vec3 c=mix(low,mid,smoothstep(0.,.28,y)); c=mix(c,top,smoothstep(.2,.8,y));
          float s=max(dot(v,normalize(sun)),0.); c+=glow*vec3(1.,.85,.6)*(pow(s,900.)*6.+pow(s,24.)*.28);
          vec2 q=v.xz/(y+.18); float f=smoothstep(.5,.85,fbm(q*1.3+t*.006)); c=mix(c,mix(low,vec3(1.),.55),f*cloud*smoothstep(.02,.25,y)*.8);
          vec2 g=floor(v.xz/(y+.4)*190.); float st=step(.9975,h(g)); c+=stars*st*h(g+3.)*smoothstep(.1,.5,y)*.9;
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.scene.add(this.dome = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), m));
  }
  // What shiny and soft surfaces reflect: this sky, the ring of stands, the grass and, after dark, the lamps
  reflect(name, L) {
    this.envs ??= {}; if (!this.envs[name]) {
      const s = new THREE.Scene(), dome = new THREE.Mesh(this.dome.geometry, this.dome.material); s.add(dome); const flat = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide, fog: false }), d = name === 'day' ? 1 : name === 'dusk' ? 0.6 : 0.35;
      const g = new THREE.Mesh(new THREE.CircleGeometry(80, 40), flat('#5c7048', 0.5 * d)); g.rotation.x = -Math.PI / 2; g.position.y = -1.6; const st = new THREE.Mesh(new THREE.CylinderGeometry(95, 78, 30, 40, 1, true), flat('#75808e', 0.6 * d)); st.position.y = 13; s.add(g, st);
      if (L.lamp) for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * Math.PI * 2, m = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), flat('#eef4ff', 22 * L.lamp)); m.position.set(Math.sin(a) * 100, 55, Math.cos(a) * 100); m.lookAt(0, 0, 0); s.add(m); }
      const p = new THREE.PMREMGenerator(this.r); this.envs[name] = p.fromScene(s, 0.02, 0.1, 900).texture; p.dispose();
    }
    this.scene.environment = this.envs[name]; this.scene.environmentIntensity = L.env;
  }
  lights() {
    this.hemi = new THREE.HemisphereLight(); this.sun = new THREE.DirectionalLight(); const s = this.sun;
    s.castShadow = true; const n = this.q === 'high' ? 4096 : 1024; s.shadow.mapSize.set(n, n);
    const c = s.shadow.camera; c.left = c.bottom = -34; c.right = c.top = 34; c.near = 20; c.far = 220; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.03;
    this.fills = [[-60, 50, 40], [40, 50, -65], [-50, 55, -50]].map(p => { const l = new THREE.DirectionalLight('#eaf2ff', 0); l.position.set(...p); this.scene.add(l); return l; });
    this.scene.add(this.hemi, s, s.target);
  }
  setTime(name) {
    const L = this.L = LIGHTS[name], u = this.skyU;
    u.top.value.set(L.top); u.mid.value.set(L.mid); u.low.value.set(L.low); u.sun.value.set(...L.sun); u.stars.value = L.stars; u.cloud.value = L.cloud; u.glow.value = L.glow;
    this.hemi.color.set(L.hemi[0]); this.hemi.groundColor.set(L.hemi[1]); this.hemi.intensity = L.hemi[2];
    this.sun.color.set(L.sunC); this.sun.intensity = L.sunI; this.sunDir = new THREE.Vector3(...L.sun).normalize().multiplyScalar(110); this.shadowAt(0, 4);
    this.fills.forEach(f => (f.intensity = L.fill)); this.scene.fog.color.set(L.fog); this.r.toneMappingExposure = L.exp;
    this.lampMat.color.setScalar(0.35 + L.lamp * 5); this.flares.forEach(f => (f.material.opacity = L.lamp * 0.75));
    this.boardMat.color.setScalar(name === 'day' ? 0.85 : 1.15); this.ribbon.color.setScalar(name === 'day' ? 0.9 : 1.5); this.glass.emissiveIntensity = name === 'day' ? 0.12 : 0.9; this.reflect(name, L);
  }
  shadowAt(x, z) {
    const s = 68 / this.sun.shadow.mapSize.x; x = Math.round(x / s) * s; z = Math.round(z / s) * s;
    this.sun.target.position.set(x, 0, z); this.sun.position.copy(this.sunDir).add(this.sun.target.position);
  }
  ground() {
    // blades of grass seen from above, repeating every couple of metres
    const N = 1024, blades = tex(canvas(N, N, c => {
      c.fillStyle = '#5c5c5c'; c.fillRect(0, 0, N, N); c.lineCap = 'round';
      for (let i = 0; i < 26000; i++) { const x = rnd(0, N), y = rnd(0, N), a = rnd(0, 6.3), l = rnd(8, 26), v = Math.floor(rnd(50, 110) + i / 26000 * 95), dx = Math.cos(a) * l, dy = Math.sin(a) * l; c.strokeStyle = `rgb(${v},${v},${v})`; c.lineWidth = rnd(1.2, 3);
        for (const ox of [0, -N, N]) for (const oy of [0, -N, N]) { if (x + ox < -30 || x + ox > N + 30 || y + oy < -30 || y + oy > N + 30) continue; c.beginPath(); c.moveTo(x + ox, y + oy); c.quadraticCurveTo(x + ox + dx * 0.5 + dy * 0.2, y + oy + dy * 0.5 - dx * 0.2, x + ox + dx, y + oy + dy); c.stroke(); } }
    })); blades.wrapS = blades.wrapT = THREE.RepeatWrapping; blades.anisotropy = 16; blades.colorSpace = THREE.NoColorSpace;
    const TURF = `
        float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        vec3 turf(vec2 p,float w){
          float a=sin(p.x*.5236), b=sin(p.y*.5236), stripe=.5+.36*(smoothstep(-w,w,a)-.5)*2.*.62+.36*(smoothstep(-w,w,b)-.5)*2.*.38;
          vec3 g=mix(vec3(.043,.128,.018),vec3(.108,.232,.036),stripe);
          g*=.84+.32*(n(p*.09)*.6+n(p*.45)*.4); g=mix(g,vec3(.21,.215,.075),smoothstep(.55,.95,n(p*.21+9.))*.24*n(p*1.7));
          float sq=(1.-smoothstep(7.,11.,abs(p.x)))*(1.-smoothstep(12.,14.,abs(p.y))); g=mix(g,g*vec3(1.35,1.14,1.05),sq*.6); // the square is cut shorter and drier
          if(length(p)>${(BOUNDARY + 1).toFixed(1)}) g*=.8; return g; }`;
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
    m.onBeforeCompile = s => { s.uniforms.uB = { value: blades };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 wp; uniform sampler2D uB; ${TURF}`)
        .replace('#include <color_fragment>', `
        float dist=length(vViewPosition), w=fwidth(wp.x*.5236)+fwidth(wp.z*.5236)+.05; vec3 g=turf(wp.xz,w);
        float b1=texture2D(uB,wp.xz*.62).r, b2=texture2D(uB,mat2(.8,.6,-.6,.8)*wp.xz*.27+.3).r, b3=texture2D(uB,mat2(.6,-.8,.8,.6)*wp.xz*.085).r;
        float bl=(b1*.5+b2*.3+b3*.2)/.46; g*=mix(1.,bl*bl*.9+.05,.95-.35*smoothstep(10.,60.,dist)); g=mix(g,g*vec3(1.25,1.08,.7),smoothstep(1.1,1.7,bl)*.5);
        // 30-yard circle, painted on the blades
        vec2 q=vec2(wp.x,max(abs(wp.z)-10.06,0.)); float ring=abs(length(q)-27.4);
        g=mix(g,vec3(.78),(1.-smoothstep(.04,.05+fwidth(ring),ring))*clamp(bl*.7,.2,.8));
        diffuseColor.rgb=g;`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 e=vec2(dFdx(bl),dFdy(bl)); vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition), r1=cross(py,normal), r2=cross(normal,px); float de=dot(px,r1); normal=normalize(abs(de)*normal-sign(de)*(e.x*r1+e.y*r2)*.012*(1.-smoothstep(8.,40.,dist))); }`);
    };
    // Standing tufts around whatever the camera looks at
    if (this.q === 'high') {
      const n = 60000, S = 15, tg = new THREE.InstancedBufferGeometry(), v = [], tip = [], off = new Float32Array(n * 4);
      for (let i = 0; i < 5; i++) { const a = i * 2.4, x = Math.cos(a) * 0.022, z = Math.sin(a) * 0.022, u = Math.cos(a * 1.7) * 0.0042, q = Math.sin(a * 1.7) * 0.0042, k = 0.7 + (i % 3) * 0.2; v.push(x - u, 0, z - q, x + u, 0, z + q, x * 2 + q * 2, k, z * 2 + u * 2); tip.push(0, 0, 1); }
      for (let i = 0; i < n; i++) off.set([rnd(0, S), rnd(0, S), rnd(0, 6.3), Math.random()], i * 4);
      tg.instanceCount = n; tg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); tg.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1)); tg.setAttribute('off', new THREE.InstancedBufferAttribute(off, 4));
      const tm = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }); this.tuftAt = { value: new THREE.Vector2() };
      tm.onBeforeCompile = s => { s.uniforms.uC = this.tuftAt; s.uniforms.uT = this.time;
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float tip; attribute vec4 off; uniform vec2 uC; uniform float uT; varying vec3 vG; ${TURF}`).replace('#include <begin_vertex>', `
          vec2 c=off.xy+floor((uC-off.xy)/${S}.+.5)*${S}.; float away=length(c-uC), hh=(.016+.022*off.w)*(1.-smoothstep(${(S * 0.3).toFixed(1)},${(S * 0.5).toFixed(1)},away));
          if((abs(c.x)<1.72&&abs(c.y)<11.4)||length(c)>75.) hh=0.; if(abs(c.x)<8.&&abs(c.y)<12.5) hh*=.55;
          float ca=cos(off.z), sa=sin(off.z); vec3 transformed=vec3(c.x+(position.x*ca-position.z*sa)*min(1.,hh*70.),position.y*hh,c.y+(position.x*sa+position.z*ca)*min(1.,hh*70.));
          transformed.x+=tip*sin(uT*1.6+c.x*.8+c.y*.5)*.006; vG=turf(c,.05)*mix(.5,1.5,tip)*(.8+.45*off.w);`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 nonPerturbedNormal=normal;'); };
      const t = new THREE.Mesh(tg, tm); t.frustumCulled = false; t.receiveShadow = true; this.scene.add(t);
    }
    const g = new THREE.Mesh(new THREE.CircleGeometry(78, 96), m); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; this.scene.add(g);
    // pitch
    const W = 512, H = 3400, pw = 3.3, ph = 22.6, px = x => (x / pw + 0.5) * W, pz = z => (z / ph + 0.5) * H;
    const pc = canvas(W, H, c => {
      c.fillStyle = '#c3aa76'; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 26000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '90,70,35' : '235,218,175'},${rnd(0.03, 0.14)})`; c.fillRect(rnd(0, W), rnd(0, H), rnd(1, 5), rnd(2, 26)); }
      for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(98,120,52,${rnd(0.02, 0.09)})`; c.beginPath(); c.ellipse(rnd(0, W), rnd(0, H), rnd(5, 40), rnd(10, 80), 0, 0, 7); c.fill(); }
      c.strokeStyle = 'rgba(80,58,28,.35)'; for (let i = 0; i < 46; i++) { c.lineWidth = rnd(0.6, 1.8); let x = rnd(0, W), y = rnd(0, H); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 7; k++) c.lineTo(x += rnd(-16, 16), y += rnd(-6, 26)); c.stroke(); }
      for (const s of [-1, 1]) { // worn footmarks
        for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(120,88,48,${rnd(0.04, 0.14)})`; c.beginPath(); c.ellipse(px(rnd(-0.7, 0.7)), pz(s * rnd(8.2, 9.6)), rnd(8, 36), rnd(8, 40), 0, 0, 7); c.fill(); }
        c.fillStyle = '#f8f5ec'; const line = (x, z, w, h) => c.fillRect(px(x) - w / 2 * W / pw, pz(z) - h / 2 * H / ph, w * W / pw, h * H / ph);
        line(0, s * STUMP_Z, 2.64, 0.05); line(0, s * 8.84, 3.3, 0.05); for (const q of [-1.32, 1.32]) line(q, s * 10.05, 0.05, 2.44);
      }
      const e = c.createLinearGradient(0, 0, W, 0); e.addColorStop(0, 'rgba(70,110,40,.75)'); e.addColorStop(0.07, 'rgba(70,110,40,0)'); e.addColorStop(0.93, 'rgba(70,110,40,0)'); e.addColorStop(1, 'rgba(70,110,40,.75)'); c.fillStyle = e; c.fillRect(0, 0, W, H);
    });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map: tex(pc), bumpMap: tex(pc), bumpScale: 1.6, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    p.rotation.x = -Math.PI / 2; p.position.y = 0.012; p.receiveShadow = true; this.scene.add(p);
    // rope
    const rope = new THREE.Mesh(new THREE.TorusGeometry(BOUNDARY, 0.13, 8, 180), new THREE.MeshStandardMaterial({ map: (() => { const t = tex(canvas(64, 8, c => { c.fillStyle = '#f4f1e8'; c.fillRect(0, 0, 64, 8); c.fillStyle = '#d2281f'; c.fillRect(0, 0, 22, 8); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, 1, 8); c.fillRect(22, 0, 1, 8); })); t.wrapS = THREE.RepeatWrapping; t.repeat.x = 150; return t; })(), roughness: 0.6 })); rope.rotation.x = Math.PI / 2; rope.position.y = 0.1; this.scene.add(rope);
  }
  stands() {
    const prof = [], rows = []; const P = (r, y) => prof.push(new THREE.Vector2(r, y));
    P(73, 0); P(73, 1.9);
    for (let i = 0; i < 14; i++) { const r = 73.2 + i * 0.95, y = 1.5 + i * 0.52; P(r, y); P(r + 0.95, y); rows.push([r + 0.45, y]); }
    P(87, 9.2); P(87, 11); P(86, 11); P(86, 13.2);
    for (let i = 0; i < 14; i++) { const r = 86.3 + i * 0.92, y = 12.6 + i * 0.7; P(r, y); P(r + 0.92, y); rows.push([r + 0.42, y]); }
    P(100, 23); P(100, 30);
    const conc = new THREE.MeshStandardMaterial({ color: '#8d949c', roughness: 0.9, side: THREE.DoubleSide, flatShading: true });
    conc.onBeforeCompile = s => { // steps, aisles with painted edges, weathering
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <color_fragment>', `
        float an=degrees(atan(wp.x,wp.z))+360., am=mod(an,15.), rr=length(wp.xz); vec3 nn=normalize(cross(dFdx(wp),dFdy(wp))); float flat_=step(.7,abs(nn.y));
        float ais=step(am,.95)*step(73.1,rr); diffuseColor.rgb=mix(vec3(.20,.22,.25),vec3(.36,.38,.40),flat_)*(1.-.35*step(100.,rr+.4)*step(.985,cos(an*1.2*3.14159)));
        if(rr>98.6&&wp.y>23.) diffuseColor.rgb=mix(vec3(.17,.20,.24),vec3(.27,.30,.34),step(.12,fract(an/3.))*step(.1,fract(wp.y/2.3)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.56,.56),ais*.8); if(ais>.5&&flat_>.5&&mod(rr-(rr<86.2?73.2:86.3),rr<86.2?.95:.92)<.14) diffuseColor.rgb=vec3(.85,.6,.05);
        if(rr<73.1) diffuseColor.rgb=vec3(.10,.13,.17);`); };
    this.scene.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 120), conc));
    // fascia between tiers, roof
    // a lit ribbon with the teams on it, and hospitality boxes behind glass below
    this.ribC = canvas(2048, 64, () => {}); this.ribT = tex(this.ribC); this.ribT.wrapS = THREE.RepeatWrapping; this.ribT.repeat.x = -7; this.ribbon = new THREE.MeshBasicMaterial({ map: this.ribT, side: THREE.BackSide });
    const fas = new THREE.Mesh(new THREE.CylinderGeometry(85.95, 85.95, 1.7, 120, 1, true), this.ribbon); fas.position.y = 12.1; this.scene.add(fas);
    const box = tex(canvas(1024, 64, c => { for (let i = 0; i < 16; i++) { const g = c.createLinearGradient(0, 0, 0, 64), on = Math.random() < 0.75; g.addColorStop(0, on ? '#ffe2ae' : '#31404c'); g.addColorStop(1, on ? '#a8763e' : '#141c24'); c.fillStyle = g; c.fillRect(i * 64, 0, 64, 64); for (let k = 0; k < 4; k++) { c.fillStyle = 'rgba(16,18,24,.85)'; const x = i * 64 + rnd(6, 56); c.fillRect(x - 5, 36, 10, 28); c.beginPath(); c.arc(x, 30, 4.5, 0, 7); c.fill(); } c.fillStyle = '#dfe4e8'; c.fillRect(i * 64, 0, 3, 64); } })); box.wrapS = THREE.RepeatWrapping; box.repeat.x = 9;
    this.glass = new THREE.MeshStandardMaterial({ map: box, emissiveMap: box, emissive: '#fff', roughness: 0.12, side: THREE.BackSide }); const gl = new THREE.Mesh(new THREE.CylinderGeometry(86.9, 86.9, 1.7, 120, 1, true), this.glass); gl.position.y = 10.1; this.scene.add(gl);
    const roof = [[101, 30], [98, 31.5], [90, 32.8], [82, 33.2], [81.6, 32.7], [90, 32.1], [100, 30]].map(a => new THREE.Vector2(...a));
    this.scene.add(new THREE.Mesh(new THREE.LatheGeometry(roof, 60), new THREE.MeshStandardMaterial({ color: '#e6eaee', roughness: 0.5, side: THREE.DoubleSide, flatShading: true })));
    const N = 48, sup = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 11, 0.35), new THREE.MeshStandardMaterial({ color: '#cfd5da', roughness: 0.5 }), N), o = new THREE.Object3D();
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; o.position.set(Math.sin(a) * 97, 27, Math.cos(a) * 97); o.rotation.set(-0.35, a, 0, 'YXZ'); o.updateMatrix(); sup.setMatrixAt(i, o.matrix); } this.scene.add(sup);
    // roof trusses
    const T = 72, tr = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.22, 19.5), sup.material, T), pu = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.0016, 5, 120), sup.material, 3);
    for (let i = 0; i < T; i++) { const a = i / T * Math.PI * 2; o.position.set(Math.sin(a) * 91.5, 31.1, Math.cos(a) * 91.5); o.rotation.set(0.12, a, 0, 'YXZ'); o.updateMatrix(); tr.setMatrixAt(i, o.matrix); }
    [84, 90, 96].forEach((q, i) => { o.position.set(0, 31.9 - i * 0.75, 0); o.rotation.set(Math.PI / 2, 0, 0); o.scale.set(q, q, q); o.updateMatrix(); pu.setMatrixAt(i, o.matrix); }); o.scale.setScalar(1); tr.frustumCulled = pu.frustumCulled = false; this.scene.add(tr, pu);
    this.crowd = new Crowd(this.scene, this.r, rows, this.q === 'high' ? 0.58 : 0.8, this.time, this.hype);
  }
  setCrowd(a, b) {
    this.crowd.dress(a, b); const g = this.ribC.getContext('2d'), txt = [[a, 0], [b, 1024]]; for (const [t, x] of txt) { g.fillStyle = t.kit; g.fillRect(x, 0, 1024, 64); g.fillStyle = t.trim; g.fillRect(x, 0, 1024, 5); g.fillRect(x, 59, 1024, 5); g.fillStyle = '#fff'; g.font = '800 46px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((t.name || t.id).toUpperCase(), x + 512, 34); } this.ribT.needsUpdate = true;
  }
  boards() { // invented sponsors
    const ads = [['KANDY LEAF TEA', '#f4efe0', '#0f5a38'], ['Volta Batteries', '#ffd21f', '#14181f'], ['LAGOON AIR', '#ffffff', '#0b6fb8'], ['Pettah Paints', '#fff4dd', '#c2371f'], ['MARLIN BANK', '#dff3ff', '#142a54'], ['Tuk! Rides', '#1b1b1b', '#ffb61c']];
    const c = canvas(4096, 128, g => ads.forEach(([t, f, b], i) => { const w = 4096 / 6; g.fillStyle = b; g.fillRect(i * w, 0, w + 1, 128); g.fillStyle = f; g.font = '800 84px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, (i + 0.5) * w, 68); }));
    const t = tex(c); t.wrapS = THREE.RepeatWrapping; t.repeat.x = -4; this.boardTex = t; this.boardMat = new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(69, 69, 1.15, 120, 1, true), this.boardMat); m.position.y = 0.6; this.scene.add(m);
    for (const s of [-1, 1]) { const sc = new THREE.Mesh(new THREE.BoxGeometry(15, 6.5, 0.3), new THREE.MeshStandardMaterial({ color: '#1b2128', roughness: 0.95 })); sc.position.set(0, 3.2, s * 71); this.scene.add(sc); }
  }
  lamps() {
    this.lampMat = new THREE.MeshBasicMaterial({ color: '#fff', fog: false }); this.flares = [];
    const steel = new THREE.MeshStandardMaterial({ color: '#8f99a3', roughness: 0.5, metalness: 0.4 });
    const glow = tex(canvas(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(235,244,255,.95)'); r.addColorStop(0.18, 'rgba(205,225,255,.42)'); r.addColorStop(1, 'rgba(160,190,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));
    for (let i = 0; i < 6; i++) {
      const a = (i + 0.5) / 6 * Math.PI * 2, g = new THREE.Group(); g.position.set(Math.sin(a) * 104, 0, Math.cos(a) * 104); g.rotation.y = a + Math.PI;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.5, 54, 10), steel); pole.position.y = 27; g.add(pole);
      const rack = new THREE.Group(); rack.position.set(0, 56, 0.8); rack.rotation.x = 0.42; const back = new THREE.Mesh(new THREE.BoxGeometry(13, 8.5, 0.4), steel); rack.add(back);
      const lamps = new THREE.InstancedMesh(new THREE.CircleGeometry(0.62, 14), this.lampMat, 40), o = new THREE.Object3D();
      for (let k = 0; k < 40; k++) { o.position.set((k % 8 - 3.5) * 1.55, (Math.floor(k / 8) - 2) * 1.6, 0.25); o.updateMatrix(); lamps.setMatrixAt(k, o.matrix); } lamps.frustumCulled = false; rack.add(lamps);
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); f.scale.setScalar(42); f.position.z = 2; rack.add(f); this.flares.push(f); g.add(rack); this.scene.add(g);
    }
  }
  screens() {
    this.scrC = canvas(1024, 448, () => {}); this.scrT = tex(this.scrC);
    const m = new THREE.MeshBasicMaterial({ map: this.scrT }), dark = new THREE.MeshStandardMaterial({ color: '#15191e' });
    for (const a of [Math.PI + 0.3, 0.3]) { const g = new THREE.Group(); g.position.set(Math.sin(a) * 92, 42, Math.cos(a) * 92); g.rotation.set(0.12, a + Math.PI, 0, 'YXZ'); const f = new THREE.Mesh(new THREE.BoxGeometry(33, 15, 1), dark), s = new THREE.Mesh(new THREE.PlaneGeometry(32, 14), m); s.position.z = 0.6; g.add(f, s);
      for (const x of [-12, 12]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 14, 0.8), dark); p.position.set(x, -13, 0); g.add(p); } this.scene.add(g); }
  }
  screen(big, sub, color) {
    const g = this.scrC.getContext('2d'); g.fillStyle = '#0b1210'; g.fillRect(0, 0, 1024, 448); g.fillStyle = color; g.fillRect(0, 0, 1024, 30); g.fillRect(0, 418, 1024, 30);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 230px "Barlow Condensed", sans-serif'; g.fillText(big, 512, 195, 960); g.font = '600 72px "Barlow Condensed", sans-serif'; g.fillStyle = '#ffd25a'; g.fillText(sub, 512, 345, 960); this.scrT.needsUpdate = true;
  }
  stumps() {
    this.wk = {}; const wood = new THREE.MeshStandardMaterial({ color: '#f0d9a4', roughness: 0.45 });
    for (const e of [1, -1]) {
      const led = new THREE.MeshBasicMaterial({ color: '#d9b56a' }), parts = [];
      for (let i = -1; i <= 1; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.71, 12).translate(0, 0.355, 0), wood); s.home = [i * 0.095, 0, e * STUMP_Z]; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0215, 0.0215, 0.07, 12), led); b.position.y = 0.55; s.add(b); parts.push(s); }
      for (const i of [-1, 1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.1, 8).rotateZ(Math.PI / 2), led); b.home = [i * 0.05, 0.725, e * STUMP_Z]; parts.push(b); }
      parts.forEach(p => { p.castShadow = true; this.scene.add(p); }); this.wk[e] = { parts, led, broken: false };
    }
    this.resetStumps();
  }
  // for replays: where every broken stump and bail is
  stumpState() { let o = null; for (const [e, w] of Object.entries(this.wk)) if (w.broken) (o ??= {})[e] = w.parts.map(p => [...p.position.toArray(), p.rotation.x, p.rotation.y, p.rotation.z]); return o; }
  setStumps(a, b, k) {
    for (const [e, w] of Object.entries(this.wk)) { const A = a?.[e], B = b?.[e]; A ? w.led.color.setRGB(6, 0.5, 0.3) : w.led.color.set('#d9b56a');
      w.parts.forEach((p, i) => { p.vel = null; if (!A) { p.position.set(...p.home); p.rotation.set(0, 0, 0); return; } const q = A[i].map((v, j) => v + ((B?.[i][j] ?? v) - v) * k); p.position.set(q[0], q[1], q[2]); p.rotation.set(q[3], q[4], q[5]); }); }
  }
  resetStumps() { for (const w of Object.values(this.wk)) { w.broken = false; w.led.color.set('#d9b56a'); w.parts.forEach(p => { p.position.set(...p.home); p.rotation.set(0, 0, 0); p.vel = null; }); } }
  breakStumps(end, hard = 1) {
    const w = this.wk[end]; if (w.broken) return; w.broken = true; w.led.color.setRGB(6, 0.5, 0.3);
    w.parts.forEach((p, i) => { const bail = i > 2; if (!bail && i !== 1 && Math.random() < 0.45) return; p.vel = [rnd(-1.2, 1.2), bail ? rnd(2.5, 4.5) : rnd(0.6, 2) * hard, end * rnd(1.5, 4) * hard]; p.spin = [end * rnd(3, 9), rnd(-3, 3), rnd(-4, 4)]; });
  }
  ball() {
    const b = this.ballM = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 20, 16), new THREE.MeshStandardMaterial({ color: '#fbfaf4', roughness: 0.35, emissive: '#ffffff', emissiveIntensity: 0.25 })); b.castShadow = true;
    const seam = new THREE.Mesh(new THREE.TorusGeometry(BALL_R, 0.005, 6, 28), new THREE.MeshStandardMaterial({ color: '#b3301e' })); b.add(seam); this.scene.add(b);
    const n = this.trailN = 26; this.trail = []; const g = this.trailG = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); const al = new Float32Array(n * 2), ix = [];
    for (let i = 0; i < n; i++) { al[i * 2] = al[i * 2 + 1] = (1 - i / (n - 1)) ** 1.6; if (i < n - 1) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } g.setAttribute('al', new THREE.BufferAttribute(al, 1)); g.setIndex(ix);
    this.trailM = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color('#ffe9a8') } }, vertexShader: 'attribute float al; varying float a; void main(){a=al; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float a; uniform vec3 c; void main(){gl_FragColor=vec4(c,a*.6);}' })); this.trailM.frustumCulled = false; this.scene.add(this.trailM);
  }
  setBall(x, y, z, trail, cam) {
    const b = this.ballM, d = Math.hypot(b.position.x - x, b.position.z - z); b.rotation.x += d * 3; b.position.set(x, y, z);
    const dist = cam.position.distanceTo(b.position); b.scale.setScalar(Math.max(1, dist * Math.tan(cam.fov * Math.PI / 360) / 7.5)); // keep it readable from afar
    if (!trail) { this.trail.length = 0; this.trailM.visible = false; return; }
    this.trail.unshift(b.position.clone()); if (this.trail.length > this.trailN) this.trail.pop(); this.trailM.visible = this.trail.length > 2;
    const p = this.trailG.attributes.position, s = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i < this.trailN; i++) { const q = this.trail[Math.min(i, this.trail.length - 1)], o = this.trail[Math.max(0, Math.min(i, this.trail.length - 1) - 1)], o2 = this.trail[Math.min(i + 1, this.trail.length - 1)]; s.subVectors(o, o2).cross(v.subVectors(cam.position, q)); if (s.lengthSq() > 1e-9) s.normalize(); s.multiplyScalar(BALL_R * b.scale.x * 0.85 * (1 - i / this.trailN)); p.setXYZ(i * 2, q.x + s.x, q.y + s.y, q.z + s.z); p.setXYZ(i * 2 + 1, q.x - s.x, q.y - s.y, q.z - s.z); } p.needsUpdate = true;
  }
  fx() {
    const n = this.pn = 1400, g = new THREE.BufferGeometry(); this.pp = new Float32Array(n * 3).fill(-99); this.pv = new Float32Array(n * 3); this.pc = new Float32Array(n * 4); this.ps = new Float32Array(n); this.pl = new Float32Array(n); this.pm = new Float32Array(n); this.pg = new Float32Array(n); this.pi = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.pc, 4)); g.setAttribute('sz', new THREE.BufferAttribute(this.ps, 1));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute vec4 col; attribute float sz; varying vec4 c; void main(){c=col; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=sz*900./-m.z;}', fragmentShader: 'varying vec4 c; void main(){float d=length(gl_PointCoord-.5); if(d>.5)discard; gl_FragColor=vec4(c.rgb,c.a*smoothstep(.5,.15,d));}' })); this.pts.frustumCulled = false; this.scene.add(this.pts);
  }
  emit(x, y, z, vx, vy, vz, c, size, life, grav) { const i = this.pi = (this.pi + 1) % this.pn; this.pp.set([x, y, z], i * 3); this.pv.set([vx, vy, vz], i * 3); this.pc.set([c.r, c.g, c.b, 1], i * 4); this.ps[i] = size; this.pl[i] = this.pm[i] = life; this.pg[i] = grav; }
  dust(x, z, n = 14, col = '#d9c393') { const c = new THREE.Color(col); for (let i = 0; i < n; i++) this.emit(x, 0.06, z, rnd(-0.9, 0.9), rnd(0.4, 1.6), rnd(-0.6, 1.2), c, rnd(0.03, 0.09), rnd(0.3, 0.7), 3); }
  firework(kit) { const a = rnd(0, 6.3), x = Math.sin(a) * 88, z = Math.cos(a) * 88, y = rnd(42, 62), c = new THREE.Color(Math.random() < 0.5 ? kit.trim : kit.kit).lerp(new THREE.Color('#fff'), 0.25).multiplyScalar(2.6); for (let i = 0; i < 90; i++) { const u = rnd(-1, 1), t = rnd(0, 6.3), s = Math.sqrt(1 - u * u), v = rnd(13, 17); this.emit(x, y, z, Math.cos(t) * s * v, u * v, Math.sin(t) * s * v, c, 0.75, rnd(1, 1.7), 6); } }
  markers() {
    const ring = (a, b, c, o = 1) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 48), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, side: THREE.DoubleSide, toneMapped: false })); m.renderOrder = 5; return m; };
    const t = this.target = new THREE.Group(); t.add(ring(0.17, 0.23, '#ffd33d'), ring(0, 0.055, '#ffd33d')); t.rotation.x = -Math.PI / 2; t.position.y = 0.03; this.scene.add(t);
    this.ringOut = ring(0.93, 1, '#ffffff', 0.9); this.ringIn = ring(0.86, 1, '#ffd33d', 0.9); this.scene.add(this.ringOut, this.ringIn);
    // aim arrow, tip along -Z
    const s = new THREE.Shape(); s.moveTo(-0.1, 1.1); s.lineTo(-0.16, 3.5); s.lineTo(-0.42, 3.5); s.lineTo(0, 4.4); s.lineTo(0.42, 3.5); s.lineTo(0.16, 3.5); s.lineTo(0.1, 1.1); const ag = new THREE.ShapeGeometry(s); ag.rotateX(-Math.PI / 2);
    this.aim = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: '#ffd33d', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); this.aim.position.y = 0.035; this.aim.renderOrder = 2; this.scene.add(this.aim);
    this.drop = new THREE.Group(); this.drop.add(ring(0.8, 1, '#ff5a3c', 0.85)); this.drop.rotation.x = -Math.PI / 2; this.drop.position.y = 0.05; this.scene.add(this.drop);
    [this.target, this.ringOut, this.ringIn, this.aim, this.drop].forEach(m => (m.visible = false));
  }
  // keep the standing grass in front of the camera
  tufts(cam) { if (!this.tuftAt) return; const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; this.tuftAt.value.set(cam.position.x - e[8] / l * 6.2, cam.position.z - e[10] / l * 6.2); }
  update(dt) {
    this.time.value += dt; this.boardTex.offset.x += dt * 0.012; this.ribT.offset.x += dt * 0.006; this.hype.value = Math.max(0, this.hype.value - dt * 0.22);
    for (const w of Object.values(this.wk)) for (const p of w.parts) if (p.vel) { p.vel[1] -= 9.8 * dt; p.position.x += p.vel[0] * dt; p.position.y += p.vel[1] * dt; p.position.z += p.vel[2] * dt; p.rotation.x += p.spin[0] * dt; p.rotation.y += p.spin[1] * dt; p.rotation.z += p.spin[2] * dt; if (p.position.y < 0.03 && p.vel[1] < 0) { p.position.y = 0.03; if (p.vel[1] > -1.2) { p.vel = null; p.rotation.x = Math.PI / 2; p.rotation.y = 0; } else { p.vel = p.vel.map((v, i) => i === 1 ? -v * 0.3 : v * 0.5); p.spin = p.spin.map(v => v * 0.4); } } }
    let any = false;
    for (let i = 0; i < this.pn; i++) if (this.pl[i] > 0) { any = true; this.pl[i] -= dt; const k = i * 3; this.pv[k + 1] -= this.pg[i] * dt; const f = 1 - dt * 0.9; this.pv[k] *= f; this.pv[k + 1] *= f; this.pv[k + 2] *= f; for (let q = 0; q < 3; q++) this.pp[k + q] += this.pv[k + q] * dt; this.pc[i * 4 + 3] = Math.max(0, this.pl[i] / this.pm[i]); if (this.pl[i] <= 0) this.pp[k + 1] = -99; }
    if (any) for (const a of ['position', 'col']) this.pts.geometry.attributes[a].needsUpdate = true; this.pts.geometry.attributes.sz.needsUpdate = any;
  }
}
