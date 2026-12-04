// Procedural fabric tiles, tinted with the chosen colour.
import { shade, rgba, isLight } from './color.js';

export const FABRICS = [
  { id: 'solid', name: '素色' },
  { id: 'lace', name: '蕾絲', sheer: true },
  { id: 'tulle', name: '薄紗', sheer: true },
  { id: 'chiffon', name: '雪紡', sheer: true },
  { id: 'organza', name: '歐根紗', sheer: true },
  { id: 'satin', name: '絲緞' },
  { id: 'sequin', name: '亮片' },
  { id: 'denim', name: '牛仔布' },
  { id: 'plaid', name: '格紋' },
  { id: 'houndstooth', name: '千鳥格' },
  { id: 'stripes', name: '條紋' },
  { id: 'dots', name: '圓點' },
  { id: 'floral', name: '碎花' },
  { id: 'knit', name: '針織' },
  { id: 'corduroy', name: '燈芯絨' },
  { id: 'tweed', name: '毛呢' },
  { id: 'leather', name: '皮革' },
];

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DRAW = {
  solid: [8, (g, c) => { g.fillStyle = c; g.fillRect(0, 0, 8, 8); }],
  lace: [28, (g, c) => {
    g.fillStyle = rgba(c, 0.12); g.fillRect(0, 0, 28, 28);
    g.strokeStyle = rgba(c, 0.45); g.lineWidth = 0.6;
    g.beginPath();
    for (let i = 0; i <= 28; i += 7) { g.moveTo(i, 0); g.lineTo(i - 14, 28); g.moveTo(i, 0); g.lineTo(i + 14, 28); }
    g.stroke();
    g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 1.3;
    g.beginPath(); g.arc(14, 14, 7.5, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(14, 14, 2.6, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      g.beginPath(); g.ellipse(14 + Math.cos(a) * 5, 14 + Math.sin(a) * 5, 2.2, 1.1, a, 0, Math.PI * 2); g.stroke();
    }
    g.lineWidth = 1;
    for (const [x, y] of [[0, 0], [28, 0], [0, 28], [28, 28]]) { g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.stroke(); }
  }],
  tulle: [8, (g, c) => {
    g.fillStyle = rgba(c, 0.22); g.fillRect(0, 0, 8, 8);
    g.strokeStyle = rgba(shade(c, -0.15), 0.6); g.lineWidth = 0.5;
    g.beginPath(); g.moveTo(0, 4); g.lineTo(2, 0); g.lineTo(6, 0); g.lineTo(8, 4); g.lineTo(6, 8); g.lineTo(2, 8); g.closePath(); g.stroke();
  }],
  chiffon: [16, (g, c) => {
    g.fillStyle = rgba(c, 0.38); g.fillRect(0, 0, 16, 16);
    g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, 16); g.lineTo(16, 0); g.stroke();
  }],
  organza: [48, (g, c) => {
    const gr = g.createLinearGradient(0, 0, 48, 0);
    gr.addColorStop(0, rgba(c, 0.25)); gr.addColorStop(0.5, rgba(shade(c, 0.6), 0.55)); gr.addColorStop(1, rgba(c, 0.25));
    g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
  }],
  satin: [48, (g, c) => {
    const gr = g.createLinearGradient(0, 0, 48, 0);
    gr.addColorStop(0, shade(c, -0.28)); gr.addColorStop(0.25, c); gr.addColorStop(0.5, shade(c, 0.5));
    gr.addColorStop(0.75, c); gr.addColorStop(1, shade(c, -0.28));
    g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
  }],
  sequin: [12, (g, c) => {
    g.fillStyle = shade(c, -0.35); g.fillRect(0, 0, 12, 12);
    for (const [x, y] of [[3, 3], [9, 3], [0, 9], [6, 9], [12, 9], [3, 15], [9, 15], [3, -3], [9, -3]]) {
      const rg = g.createRadialGradient(x - 1, y - 1, 0, x, y, 3.6);
      rg.addColorStop(0, shade(c, 0.75)); rg.addColorStop(0.6, c); rg.addColorStop(1, shade(c, -0.3));
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, 3.4, 0, Math.PI * 2); g.fill();
    }
  }],
  denim: [8, (g, c) => {
    g.fillStyle = c; g.fillRect(0, 0, 8, 8);
    g.strokeStyle = shade(c, 0.28); g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(-2, 2); g.lineTo(2, -2); g.moveTo(0, 8); g.lineTo(8, 0); g.moveTo(6, 10); g.lineTo(10, 6); g.stroke();
    g.strokeStyle = shade(c, -0.2); g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(-2, 6); g.lineTo(6, -2); g.moveTo(2, 10); g.lineTo(10, 2); g.stroke();
  }],
  plaid: [40, (g, c) => {
    g.fillStyle = c; g.fillRect(0, 0, 40, 40);
    g.fillStyle = rgba(shade(c, -0.55), 0.45); g.fillRect(0, 12, 40, 14); g.fillRect(12, 0, 14, 40);
    g.fillStyle = rgba(shade(c, 0.7), 0.85); g.fillRect(0, 18, 40, 2); g.fillRect(18, 0, 2, 40);
    g.fillStyle = rgba(shade(c, -0.6), 0.6); g.fillRect(0, 4, 40, 1.5); g.fillRect(4, 0, 1.5, 40);
  }],
  houndstooth: [16, (g, c) => {
    g.fillStyle = isLight(c) ? '#2A2522' : '#F7F3EC'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = c;
    g.fillRect(0, 0, 8, 8);
    g.beginPath(); g.moveTo(8, 0); g.lineTo(12, 0); g.lineTo(16, 4); g.lineTo(16, 8); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(0, 8); g.lineTo(4, 8); g.lineTo(8, 12); g.lineTo(8, 16); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(8, 8); g.lineTo(16, 16); g.lineTo(12, 16); g.lineTo(8, 12); g.closePath(); g.fill();
  }],
  stripes: [14, (g, c) => {
    g.fillStyle = isLight(c) && c !== '#FFFFFF' ? '#2A2522' : '#FBF8F3'; g.fillRect(0, 0, 14, 14);
    g.fillStyle = c; g.fillRect(0, 0, 6, 14);
  }],
  dots: [18, (g, c) => {
    g.fillStyle = c; g.fillRect(0, 0, 18, 18);
    g.fillStyle = isLight(c) ? '#2A2522' : '#FBF8F3';
    for (const [x, y] of [[4.5, 4.5], [13.5, 13.5]]) { g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill(); }
  }],
  floral: [32, (g, c) => {
    g.fillStyle = shade(c, 0.86); g.fillRect(0, 0, 32, 32);
    const flower = (x, y, r) => {
      g.fillStyle = '#7FA37A';
      g.beginPath(); g.ellipse(x + r * 1.6, y + r * 0.9, r * 0.9, r * 0.4, 0.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = c;
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5;
        g.beginPath(); g.arc(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75, r * 0.6, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#E8C76A'; g.beginPath(); g.arc(x, y, r * 0.42, 0, Math.PI * 2); g.fill();
    };
    flower(8, 9, 3.6); flower(24, 24, 3.2); flower(25, 6, 2); flower(7, 26, 2);
  }],
  knit: [12, (g, c) => {
    g.fillStyle = c; g.fillRect(0, 0, 12, 12);
    g.strokeStyle = shade(c, -0.22); g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(0, 1); g.lineTo(6, 10); g.lineTo(12, 1); g.stroke();
    g.strokeStyle = shade(c, 0.18); g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(0, 4); g.lineTo(6, 13); g.lineTo(12, 4); g.stroke();
  }],
  corduroy: [8, (g, c) => {
    g.fillStyle = c; g.fillRect(0, 0, 8, 8);
    g.fillStyle = shade(c, -0.25); g.fillRect(0, 0, 1.6, 8);
    g.fillStyle = shade(c, 0.2); g.fillRect(4, 0, 1.2, 8);
  }],
  tweed: [24, (g, c) => {
    g.fillStyle = c; g.fillRect(0, 0, 24, 24);
    const r = rng(7), cols = [shade(c, -0.45), shade(c, 0.55), '#FFFFFF', shade(c, -0.2)];
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = rgba(cols[i % 4], 0.55); g.lineWidth = 0.9;
      const x = r() * 24, y = r() * 24, h = r() < 0.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (h ? 2.5 : 0), y + (h ? 0 : 2.5)); g.stroke();
    }
  }],
  leather: [48, (g, c) => {
    g.fillStyle = c; g.fillRect(0, 0, 48, 48);
    const r = rng(11);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)';
      g.beginPath(); g.arc(r() * 48, r() * 48, 0.5 + r() * 1.1, 0, Math.PI * 2); g.fill();
    }
  }],
};

const cache = new Map();

export function fabricTile(id, color, scale = 2) {
  const key = id + color + scale;
  if (cache.has(key)) return cache.get(key);
  const [size, draw] = DRAW[id] || DRAW.solid;
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.round(size * scale);
  const g = cv.getContext('2d');
  g.scale(scale, scale);
  draw(g, color);
  if (cache.size > 120) cache.clear();
  cache.set(key, cv);
  return cv;
}

// A pattern that renders at document scale on a context transformed by `scale`.
export function fabricPattern(ctx, id, color, scale = 2) {
  const p = ctx.createPattern(fabricTile(id, color, scale), 'repeat');
  if (p.setTransform) p.setTransform(new DOMMatrix().scale(1 / scale));
  return p;
}
