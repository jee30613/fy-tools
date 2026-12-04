// The dress form (armless mannequin on a wooden stand), drawn from body measurements.

export const DOC_W = 600;
export const DOC_H = 1000;

export const GENDERS = [['female', '女生'], ['male', '男生'], ['child', '小孩']];
export const BUILDS = [['slim', '纖細'], ['standard', '標準'], ['plus', '豐滿'], ['athletic', '運動']];
export const ADJUSTS = [['shoulder', '肩寬'], ['bust', '胸圍'], ['waist', '腰圍'], ['hip', '臀圍']];

// Half-widths in document pixels, and a vertical scale for the torso.
const BASE = {
  female: { neck: 26, shoulder: 98, bust: 106, waist: 72, hip: 114, scale: 1 },
  male: { neck: 32, shoulder: 120, bust: 114, waist: 94, hip: 104, scale: 1.04 },
  child: { neck: 24, shoulder: 80, bust: 82, waist: 78, hip: 86, scale: 0.78 },
};
const BUILD = {
  slim: { neck: 0.95, shoulder: 0.96, bust: 0.92, waist: 0.88, hip: 0.92, belly: 0 },
  standard: { neck: 1, shoulder: 1, bust: 1, waist: 1, hip: 1, belly: 0 },
  plus: { neck: 1.15, shoulder: 1.1, bust: 1.3, waist: 1.5, hip: 1.32, belly: 1 },
  athletic: { neck: 1.08, shoulder: 1.12, bust: 1.05, waist: 0.95, hip: 0.97, belly: 0 },
};

export function defaultBody() {
  return { gender: 'female', build: 'standard', adj: { shoulder: 100, bust: 100, waist: 100, hip: 100 } };
}

// Catmull-Rom through points, as cubic Béziers appended to a Path2D.
export function curveThrough(path, pts) {
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const t = 1 / 6;
    path.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t,
      p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t,
      p2[0], p2[1],
    );
  }
}

export function formGeometry(body) {
  const b = BASE[body.gender] || BASE.female;
  const k = BUILD[body.build] || BUILD.standard;
  const a = body.adj || {};
  const w = (n) => b[n] * k[n] * ((a[n] ?? 100) / 100);
  const s = b.scale;
  const cx = DOC_W / 2;
  const floor = 962, standTop = 892, pole = 300;
  const bottomY = standTop - pole;
  const y0 = bottomY - 470 * s;
  const neck = b.neck * k.neck, sh = w('shoulder'), bust = w('bust'), waist = w('waist'), hip = w('hip');
  const Y = {
    neckBase: y0 + 45 * s, shoulder: y0 + 82 * s, bust: y0 + 185 * s,
    waist: y0 + 305 * s, belly: y0 + 362 * s, hip: y0 + 420 * s, bottom: bottomY,
  };
  const right = [
    [cx + neck, y0],
    [cx + neck, Y.neckBase],
    [cx + neck + (sh - neck) * 0.6, Y.shoulder - 14 * s],
    [cx + sh, Y.shoulder + 8 * s],
    [cx + Math.max(sh, bust * 0.9) + 2, Y.shoulder + 44 * s],
    [cx + bust * 0.985, Y.bust - 38 * s],
    [cx + bust, Y.bust],
    [cx + (bust + waist) / 2 + 2, (Y.bust + Y.waist) / 2],
    [cx + waist, Y.waist],
    [cx + (waist + hip) / 2 + k.belly * 12, Y.belly],
    [cx + hip, Y.hip],
    [cx + hip * 0.96, Y.bottom],
  ];
  const left = right.map(([x, y]) => [2 * cx - x, y]).reverse();
  const path = new Path2D();
  path.moveTo(...right[0]);
  curveThrough(path, right);
  path.quadraticCurveTo(cx, Y.bottom + 14 * s, left[0][0], left[0][1]);
  curveThrough(path, left);
  path.closePath();

  const maxW = Math.max(sh, bust, hip) + 10;
  const armY = Y.shoulder + 40 * s;
  const armX = Math.max(sh, bust * 0.9) - 4;
  return {
    cx, y0, floor, standTop, neck, maxW, path, Y, s,
    widths: { sh, bust, waist, hip },
    armholes: [{ x: cx - armX, y: armY, rx: 9 * s, ry: 30 * s }, { x: cx + armX, y: armY, rx: 9 * s, ry: 30 * s }],
  };
}

function wood(ctx, x0, x1) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, '#5E4030'); g.addColorStop(0.5, '#9A7250'); g.addColorStop(1, '#5E4030');
  return g;
}

export function drawForm(ctx, geo, { view = 'front', guides = true } = {}) {
  const { cx, y0, floor, standTop, neck, maxW, path, Y, s } = geo;
  ctx.save();
  // floor shadow
  const sg = ctx.createRadialGradient(cx, floor, 0, cx, floor, 150);
  sg.addColorStop(0, 'rgba(30,27,24,0.28)'); sg.addColorStop(1, 'rgba(30,27,24,0)');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.ellipse(cx, floor, 150, 26, 0, 0, Math.PI * 2); ctx.fill();
  // tripod
  ctx.strokeStyle = '#5E4030'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, standTop); ctx.quadraticCurveTo(cx - 40, standTop + 40, cx - 92, floor - 4);
  ctx.moveTo(cx, standTop); ctx.quadraticCurveTo(cx + 40, standTop + 40, cx + 92, floor - 4);
  ctx.moveTo(cx, standTop); ctx.lineTo(cx, floor + 4);
  ctx.stroke();
  // pole and collar
  ctx.fillStyle = wood(ctx, cx - 6, cx + 6);
  ctx.fillRect(cx - 6, Y.bottom - 4, 12, standTop - Y.bottom + 10);
  ctx.fillRect(cx - 14, Y.bottom + 6, 28, 12);
  // neck cap and knob
  ctx.fillStyle = wood(ctx, cx - neck + 4, cx + neck - 4);
  ctx.beginPath(); ctx.roundRect(cx - neck + 4, y0 - 26, 2 * neck - 8, 32, 5); ctx.fill();
  ctx.fillStyle = wood(ctx, cx - 13, cx + 13);
  ctx.beginPath(); ctx.ellipse(cx, y0 - 40, 12, 14, 0, 0, Math.PI * 2); ctx.fill();
  // torso
  const tg = ctx.createLinearGradient(cx - maxW, 0, cx + maxW, 0);
  tg.addColorStop(0, '#BCAA92'); tg.addColorStop(0.4, '#F0E8DB'); tg.addColorStop(0.55, '#FAF5EC'); tg.addColorStop(1, '#B3A089');
  ctx.fillStyle = tg; ctx.fill(path);
  ctx.strokeStyle = '#A8967F'; ctx.lineWidth = 1.5; ctx.stroke(path);
  for (const h of geo.armholes) {
    ctx.fillStyle = '#D6C8B5';
    ctx.beginPath(); ctx.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#B5A48F'; ctx.lineWidth = 1; ctx.stroke();
  }
  if (guides) {
    ctx.save();
    ctx.clip(path);
    ctx.setLineDash([5, 6]); ctx.strokeStyle = 'rgba(140,120,96,0.7)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx, Y.neckBase); ctx.lineTo(cx, Y.bottom + 20);
    for (const y of [Y.bust, Y.waist, Y.hip]) { ctx.moveTo(cx - 300, y); ctx.quadraticCurveTo(cx, y + 8 * s, cx + 300, y); }
    // princess seams (front) or back darts
    const off = view === 'front' ? 0.45 : 0.38;
    for (const dir of [-1, 1]) {
      const sx = cx + dir * (neck + (geo.widths.sh - neck) * 0.5);
      ctx.moveTo(sx, Y.shoulder - 6 * s);
      ctx.bezierCurveTo(cx + dir * geo.widths.bust * off, Y.bust, cx + dir * geo.widths.waist * off, Y.waist,
        cx + dir * geo.widths.hip * off, Y.bottom + 20);
    }
    ctx.stroke();
    ctx.restore();
    // measurement-tape labels
    ctx.fillStyle = 'rgba(110,94,76,0.75)'; ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'left';
    const lx = cx + Math.max(geo.widths.bust, geo.widths.hip) + 16;
    ctx.fillText('胸線', lx, Y.bust + 4); ctx.fillText('腰線', lx, Y.waist + 4); ctx.fillText('臀線', lx, Y.hip + 4);
    ctx.textAlign = 'center';
    ctx.fillText(view === 'front' ? '正面' : '背面', cx, floor + 30);
  }
  ctx.restore();
}
