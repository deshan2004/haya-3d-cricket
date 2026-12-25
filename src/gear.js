// Equipment artwork.
import * as THREE from 'three';

// Names only: the lettering, marks and layouts are drawn here and are not the makers' logos.
export const BRANDS = [
  { name: 'MRF', a: '#d81e27', b: '#16181c', c: '#ffffff', mark: 'tri' }, { name: 'SS', a: '#e4a013', b: '#b3171d', c: '#1b1b1b', mark: 'bolt' }, { name: 'Kookaburra', a: '#12924c', b: '#c8e63c', c: '#ffffff', mark: 'chev' },
  { name: 'TON', a: '#b3171d', b: '#e8b52a', c: '#ffffff', mark: 'dia' }, { name: 'GM', a: '#1147a8', b: '#e23b2e', c: '#ffffff', mark: 'chev' }, { name: 'NB', a: '#1b1e24', b: '#e3342b', c: '#ffffff', mark: 'wave' },
  { name: 'CAT', a: '#17181b', b: '#f3b90c', c: '#f3b90c', mark: 'tri' }, { name: 'DSC', a: '#e8571a', b: '#182a5c', c: '#ffffff', mark: 'wave' }, { name: 'Gray-Nicolls', a: '#a51226', b: '#d9dde2', c: '#ffffff', mark: 'bolt' },
  { name: 'SG', a: '#0d6fb8', b: '#ffd21f', c: '#ffffff', mark: 'ring' },
];
const memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const sheet = (w, h, draw, wrap) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
function mark(g, kind, x, y, r) { // centred on x,y
  const poly = p => { g.beginPath(); p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a * r, y + b * r)); g.closePath(); g.fill(); };
  if (kind === 'tri') { poly([[-1, 0.8], [-0.1, -0.9], [0.25, -0.2], [-0.3, 0.8]]); poly([[0, 0.8], [0.45, 0], [1, 0.8]]); }
  else if (kind === 'chev') for (const d of [-0.65, 0, 0.65]) poly([[-0.75 + d * 0.8, -0.8], [-0.35 + d * 0.8, -0.8], [0.25 + d * 0.8, 0], [-0.35 + d * 0.8, 0.8], [-0.75 + d * 0.8, 0.8], [-0.15 + d * 0.8, 0]]);
  else if (kind === 'dia') { poly([[-0.9, 0], [0, -0.95], [0.12, -0.8], [-0.6, 0], [0.12, 0.8], [0, 0.95]]); poly([[-0.25, 0], [0.35, -0.65], [0.95, 0], [0.35, 0.65]]); }
  else if (kind === 'bolt') poly([[0.35, -1], [-0.75, 0.2], [-0.1, 0.2], [-0.4, 1], [0.75, -0.25], [0.08, -0.25]]);
  else if (kind === 'wave') for (const d of [-0.5, 0, 0.5]) { g.lineWidth = r * 0.26; g.strokeStyle = g.fillStyle; g.beginPath(); g.moveTo(x - r, y + (d + 0.15) * r); g.bezierCurveTo(x - r * 0.3, y + (d - 0.55) * r, x + r * 0.3, y + (d + 0.75) * r, x + r, y + (d - 0.05) * r); g.stroke(); }
  else { g.lineWidth = r * 0.34; g.strokeStyle = g.fillStyle; g.beginPath(); g.arc(x, y, r * 0.72, 0.5, 5.6); g.stroke(); poly([[0.1, -0.16], [1, -0.16], [1, 0.16], [0.1, 0.16]]); }
}
const font = (g, px) => { g.font = `800 ${px}px "Barlow Condensed", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; };

// White logo on black, used as a mask by the pad, glove and helmet shaders
export const logo = b => once('logo' + b.name, () => sheet(1024, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; mark(g, b.mark, 140, 128, 92); font(g, 220); g.textAlign = 'left'; g.fillText(b.name, 270, 142, 730); }));

export const batFace = b => once('face' + b.name, () => sheet(256, 973, (g, w, h) => {
  const strip = (c, y0, y1, s) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, y0 + s); g.lineTo(w, y0 - s); g.lineTo(w, y1 - s); g.lineTo(0, y1 + s); g.fill(); };
  strip(b.a, 40, 760, 34); strip(b.b, 770, 806, 34); strip(b.a, 818, 834, 34); strip(b.b, 40, 66, 34); g.save(); g.globalAlpha = 0.22; g.fillStyle = b.b; g.beginPath(); g.moveTo(w, 120); g.lineTo(w, 700); g.lineTo(90, 760); g.fill(); g.restore();
  g.fillStyle = b.c; mark(g, b.mark, w / 2, 158, 62); g.save(); g.translate(w / 2 + 8, 490); g.rotate(-Math.PI / 2); font(g, b.name.length < 4 ? 270 : 218); g.fillText(b.name, 0, 8, 500); g.restore();
  g.fillStyle = '#4a3517'; font(g, 34); g.fillText('GRADE 1 WILLOW', w / 2, 905, 220);
}));
export const chip = b => once('chip' + b.name, () => { const c = document.createElement('canvas'); c.width = 60; c.height = 208; const g = c.getContext('2d'); g.fillStyle = '#dcbc85'; g.fillRect(0, 0, 60, 208); g.drawImage(batFace(b).image, 3, 2, 54, 204); return c.toDataURL(); });
// Wraps the three-sided spine: the same sticker on each side of the ridge
export const batBack = b => once('back' + b.name, () => sheet(768, 1024, (g, w, h) => {
  grain(g, w, h); for (let i = 0; i < 3; i++) { const x = i * 256; g.fillStyle = b.a; g.fillRect(x, 60, 256, 640); g.fillStyle = b.b; g.fillRect(x, 716, 256, 26); g.fillStyle = b.c; g.save(); g.translate(x + 136, 380); g.rotate(-Math.PI / 2); font(g, 190); g.fillText(b.name, 0, 0, 560); g.restore(); }
}));
function grain(g, w, h) {
  g.fillStyle = '#dcbc85'; g.fillRect(0, 0, w, h); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let x = 6; x < w; x += w / 13 * (0.8 + r() * 0.4)) { g.strokeStyle = `rgba(128,84,36,${0.2 + r() * 0.22})`; g.lineWidth = w / 260 * (1 + r()); g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + r() * 10 - 5, h / 3, x + r() * 10 - 5, h * 0.66, x, h); g.stroke(); }
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(110,70,30,${r() * 0.12})`; g.fillRect(r() * w, r() * h, 1.5, 12 + r() * 40); }
}
export const willow = () => once('willow', () => { const t = sheet(256, 1024, grain, true); t.repeat.set(1 / 0.108, 1 / 0.56); return t; });
export const brandFor = name => BRANDS.find(b => b.name === name) || BRANDS[0];
