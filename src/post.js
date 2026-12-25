// Picture finishing for the High setting. The scene is drawn once into a high-range buffer; soft contact
// shading and glow are worked out at low resolution, and a single last pass puts it all on the screen.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const quad = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader, depthTest: false, depthWrite: false }));
const target = (w = 1, o = {}) => new THREE.WebGLRenderTarget(w, w, { depthBuffer: false, type: THREE.HalfFloatType, ...o });
export class Finish {
  constructor(renderer, scene, cam) {
    Object.assign(this, { r: renderer, scene, cam, glow: 0.3, contact: true });
    this.main = target(1, { depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) }); this.rt = target(1, { type: THREE.UnsignedByteType });
    this.lv = [0, 1, 2].map(() => [target(), target()]);
    const u = () => ({ tD: { value: null }, inv: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, pr: { value: 1 } });
    const at = 'uniform highp sampler2D tD; uniform mat4 inv; uniform vec2 px; uniform float pr; varying vec2 vUv; vec3 at(vec2 u){ vec4 p=inv*vec4(vec3(u,texture2D(tD,u).r)*2.-1.,1.); return p.xyz/p.w; }';
    this.a = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u(), vertexShader: vs, depthTest: false, depthWrite: false, fragmentShader: `${at}
      void main(){ vec3 p=at(vUv); float d=-p.z; if(d>130.){ gl_FragColor=vec4(1.); return; }
        vec3 r=at(vUv+vec2(px.x,0.))-p, l=p-at(vUv-vec2(px.x,0.)), t=at(vUv+vec2(0.,px.y))-p, b=p-at(vUv-vec2(0.,px.y));
        vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
        float R=max(.34,d*.016), s=R*pr/d*.5; vec2 g=mod(gl_FragCoord.xy,4.); float a0=(g.x*4.+g.y)*.3927, o=0.;
        for(int i=0;i<10;i++){ float k=(float(i)+.35+.5*fract((g.x+g.y*4.)*.37))/10., a=a0+float(i)*2.4; vec2 q=vUv+vec2(cos(a)*px.x/px.y,sin(a))*s*k; vec3 v=at(q)-p; float m=dot(v,v); o+=max(0.,dot(v,n)-.004*d*.25-.008)/(m+.012*R)*smoothstep(R*R*2.,R*R*.3,m)*R; }
        gl_FragColor=vec4(clamp(1.-o*.16,0.,1.),sqrt(d/130.),0.,1.); }` }));
    this.down = quad({ t: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } }, `uniform sampler2D t; uniform vec2 px; uniform float cut; varying vec2 vUv;
      vec3 g(vec2 o){ vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(8.)); float l=max(c.r,max(c.g,c.b)); return c*mix(1.,smoothstep(1.,1.6,l),cut); }
      void main(){ gl_FragColor=vec4((g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.25,1.); }`);
    this.blur = quad({ t: { value: null }, d: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 c=texture2D(t,vUv).rgb*.227; c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*.316; c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }`);
    this.last = quad({ ...u(), tA: { value: null }, tC: { value: null }, b0: { value: null }, b1: { value: null }, b2: { value: null }, glow: { value: 0.3 }, on: { value: 1 } }, `${at}
      uniform sampler2D tA,tC,b0,b1,b2; uniform float glow,on;
      void main(){ vec3 c=texture2D(tC,vUv).rgb; if(on>.5){ float z=-at(vUv).z; if(z<130.){ float s=0., w=0.;
          for(int x=0;x<4;x++) for(int y=0;y<4;y++){ vec2 a=texture2D(tA,vUv+(vec2(x,y)-1.5)*px).rg; float k=exp(-abs(a.g*a.g*130.-z)*6./(1.+z*.12))+1e-4; s+=a.r*k; w+=k; }
          float o=mix(s/w,1.,smoothstep(80.,130.,z)); o=mix(o,1.,smoothstep(.9,1.6,max(c.r,max(c.g,c.b)))); c*=mix(o*o*.6+o*.4,o,.35); } }
        c+=glow*(texture2D(b0,vUv).rgb*.6+texture2D(b1,vUv).rgb*.8+texture2D(b2,vUv).rgb*.9); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        c=clamp(gl_FragColor.rgb,0.,1.); c=mix(c,c*c*(3.-2.*c),.28); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.04); vec2 q=vUv-.5; c*=1.-.26*smoothstep(.2,.65,dot(q,q)*1.25);
        c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.; gl_FragColor=vec4(c,1.); }`);
  }
  setSize(w, h) {
    this.main.setSize(w, h); this.rt.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); this.lv.forEach((p, i) => p.forEach(t => t.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2)))));
    for (const q of [this.a, this.last]) q.material.uniforms.px.value.set(1 / this.rt.width, 1 / this.rt.height);
  }
  render() {
    const { r } = this, pass = (q, to) => { r.setRenderTarget(to); q.render(r); };
    r.setRenderTarget(this.main); r.render(this.scene, this.cam); const auto = r.autoClear; r.autoClear = false;
    for (const q of [this.a, this.last]) { const u = q.material.uniforms; u.tD.value = this.main.depthTexture; u.inv.value.copy(this.cam.projectionMatrixInverse); u.pr.value = this.cam.projectionMatrix.elements[5]; }
    if (this.contact) pass(this.a, this.rt);
    let src = this.main; const D = this.down.material.uniforms, B = this.blur.material.uniforms;
    this.lv.forEach(([a, b], i) => { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.cut.value = i ? 0 : 1; pass(this.down, a); B.t.value = a.texture; B.d.value.set(1 / a.width, 0); pass(this.blur, b); B.t.value = b.texture; B.d.value.set(0, 1 / a.height); pass(this.blur, a); src = a; });
    const u = this.last.material.uniforms; u.tA.value = this.rt.texture; u.tC.value = this.main.texture; u.b0.value = this.lv[0][0].texture; u.b1.value = this.lv[1][0].texture; u.b2.value = this.lv[2][0].texture; u.glow.value = this.glow; u.on.value = this.contact ? 1 : 0;
    pass(this.last, null); r.autoClear = auto;
  }
}
