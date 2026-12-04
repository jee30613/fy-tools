// Decoration stamps. Each draws centred at (0,0) with radius 1, coloured by `c`.
import { shade } from './color.js';

export const STICKERS = [
  { id: 'bow', name: '蝴蝶結', tinted: true },
  { id: 'pearl', name: '珍珠' },
  { id: 'button', name: '鈕扣', tinted: true },
  { id: 'flower', name: '花朵', tinted: true },
  { id: 'heart', name: '愛心', tinted: true },
  { id: 'star', name: '星星', tinted: true },
  { id: 'gem', name: '水鑽' },
  { id: 'lacemotif', name: '蕾絲花片', tinted: true },
  { id: 'stitch', name: '車縫線', tinted: true },
];

const DRAW = {
  bow(g, c) {
    const d = shade(c, -0.3);
    g.fillStyle = c; g.strokeStyle = d; g.lineWidth = 0.06;
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(0, 0);
      g.bezierCurveTo(s * 0.5, -0.75, s * 1.05, -0.55, s * 0.95, 0);
      g.bezierCurveTo(s * 1.05, 0.55, s * 0.5, 0.75, 0, 0); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(s * 0.1, 0.12); g.lineTo(s * 0.45, 0.95); g.lineTo(s * 0.62, 0.78); g.lineTo(s * 0.25, 0.08); g.closePath(); g.fill(); g.stroke();
    }
    g.beginPath(); g.ellipse(0, 0, 0.2, 0.26, 0, 0, Math.PI * 2); g.fillStyle = shade(c, -0.1); g.fill(); g.stroke();
  },
  pearl(g) {
    const rg = g.createRadialGradient(-0.3, -0.35, 0.05, 0, 0, 1);
    rg.addColorStop(0, '#FFFFFF'); rg.addColorStop(0.5, '#F3EEE6'); rg.addColorStop(1, '#C9BFB2');
    g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
  },
  button(g, c) {
    g.fillStyle = c; g.strokeStyle = shade(c, -0.35); g.lineWidth = 0.08;
    g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.arc(0, 0, 0.72, 0, Math.PI * 2); g.stroke();
    g.fillStyle = shade(c, -0.45);
    for (const [x, y] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) { g.beginPath(); g.arc(x, y, 0.11, 0, Math.PI * 2); g.fill(); }
  },
  flower(g, c) {
    g.fillStyle = c; g.strokeStyle = shade(c, -0.25); g.lineWidth = 0.05;
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      g.beginPath(); g.ellipse(Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.48, 0.36, a, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    g.fillStyle = '#E8C76A'; g.beginPath(); g.arc(0, 0, 0.28, 0, Math.PI * 2); g.fill();
  },
  heart(g, c) {
    g.fillStyle = c; g.strokeStyle = shade(c, -0.3); g.lineWidth = 0.06;
    g.beginPath(); g.moveTo(0, 0.9);
    g.bezierCurveTo(-1.2, 0.1, -0.85, -0.95, 0, -0.42);
    g.bezierCurveTo(0.85, -0.95, 1.2, 0.1, 0, 0.9); g.fill(); g.stroke();
  },
  star(g, c) {
    g.fillStyle = c; g.strokeStyle = shade(c, -0.3); g.lineWidth = 0.06;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.42 : 1, a = (i * Math.PI) / 5 - Math.PI / 2;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath(); g.fill(); g.stroke();
  },
  gem(g) {
    const pts = [[0, -1], [0.75, -0.35], [0.55, 0.75], [-0.55, 0.75], [-0.75, -0.35]];
    const cols = ['#EAF4FF', '#BFD9F2', '#9CC2E8', '#D6E9FA', '#FFFFFF'];
    for (let i = 0; i < 5; i++) {
      const a = pts[i], b = pts[(i + 1) % 5];
      g.fillStyle = cols[i]; g.beginPath(); g.moveTo(0, 0); g.lineTo(...a); g.lineTo(...b); g.closePath(); g.fill();
    }
    g.strokeStyle = '#8FA9C4'; g.lineWidth = 0.05; g.beginPath(); pts.forEach((p) => g.lineTo(...p)); g.closePath(); g.stroke();
  },
  lacemotif(g, c) {
    g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 0.08;
    g.beginPath(); g.arc(0, 0, 0.55, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(0, 0, 0.18, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.beginPath(); g.arc(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.2, 0, Math.PI * 2); g.stroke();
    }
  },
  stitch(g, c) {
    g.strokeStyle = c; g.lineWidth = 0.22; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-0.45, 0); g.lineTo(0.45, 0); g.stroke();
  },
};

export function drawSticker(g, id, x, y, r, color, angle = 0) {
  g.save();
  g.translate(x, y); g.rotate(angle); g.scale(r, r);
  (DRAW[id] || DRAW.heart)(g, color);
  g.restore();
}
