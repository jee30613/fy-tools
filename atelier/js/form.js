// The dress form (armless mannequin on a wooden stand), drawn from body measurements.

export const DOC_W = 600;
export const DOC_H = 1000;

export const GENDERS = [['female', '女生'], ['male', '男生'], ['child', '小孩']];
export const BUILDS = [['slim', '纖細'], ['standard', '標準'], ['plus', '豐滿'], ['athletic', '運動']];
export const ADJUSTS = [['shoulder', '肩寬'], ['bust', '胸圍'], ['waist', '腰圍'], ['hip', '臀圍']];

// Half-widths in document pixels, and a vertical scale for the torso.
// Proportions follow a real dressmaker's form: the bust is no wider than the shoulders.
const BASE = {
  female: { neck: 22, shoulder: 92, bust: 88, waist: 62, hip: 97, scale: 1 },
  male: { neck: 27, shoulder: 112, bust: 102, waist: 86, hip: 94, scale: 1.04 },
  child: { neck: 19, shoulder: 72, bust: 70, waist: 66, hip: 74, scale: 0.78 },
};
const BUILD = {
  slim: { neck: 0.95, shoulder: 0.97, bust: 0.93, waist: 0.9, hip: 0.93, belly: 0 },
  standard: { neck: 1, shoulder: 1, bust: 1, waist: 1, hip: 1, belly: 0 },
  plus: { neck: 1.14, shoulder: 1.12, bust: 1.32, waist: 1.55, hip: 1.36, belly: 1 },
  athletic: { neck: 1.08, shoulder: 1.1, bust: 1.04, waist: 0.96, hip: 0.97, belly: 0 },
};

// Points along a quadratic Bézier (excluding the start point).
function quadPts(out, p0, c, p1, n = 10) {
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]);
  }
}
// Points along a Catmull-Rom curve through pts (excluding the first).
function splinePts(out, pts, n = 10) {
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    for (let j = 1; j <= n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
}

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
  const neck = b.neck * k.neck, sh = Math.max(w('shoulder'), w('bust') * 0.97), bust = w('bust'), waist = w('waist'), hip = w('hip');
  const Y = {
    neckBase: y0 + 45 * s, shoulder: y0 + 82 * s, bust: y0 + 185 * s,
    waist: y0 + 305 * s, belly: y0 + 362 * s, hip: y0 + 420 * s, bottom: bottomY,
  };
  // Right half of the outline, top to bottom: neck column, sloping shoulder,
  // rounded shoulder point, arm cap, underarm, then bust, waist and hip.
  const right = [[cx + neck, y0], [cx + neck, Y.neckBase - 12 * s]];
  quadPts(right, right[1], [cx + neck + 1, Y.neckBase], [cx + neck + 16 * s, Y.neckBase + 4 * s], 6);
  right.push([cx + sh - 16 * s, Y.shoulder - 6 * s]);
  quadPts(right, right[right.length - 1], [cx + sh + 1, Y.shoulder - 3 * s], [cx + sh + 1, Y.shoulder + 16 * s], 8);
  quadPts(right, right[right.length - 1], [cx + sh + 3 * s, Y.shoulder + 44 * s], [cx + sh, Y.shoulder + 70 * s], 8);
  const underarm = right[right.length - 1];
  splinePts(right, [
    underarm,
    [cx + Math.max(bust * 0.97, sh - 6 * s), Y.bust - 42 * s],
    [cx + bust, Y.bust],
    [cx + (bust + waist) / 2 + 1, (Y.bust + Y.waist) / 2],
    [cx + waist, Y.waist],
    [cx + (waist + hip) / 2 + 3 + k.belly * 12, Y.belly],
    [cx + hip, Y.hip],
    [cx + hip * 0.97, Y.bottom],
  ]);
  const left = right.map(([x, y]) => [2 * cx - x, y]).reverse();
  const path = new Path2D();
  path.moveTo(...right[0]);
  for (const pt of right) path.lineTo(...pt);
  path.quadraticCurveTo(cx, Y.bottom + 14 * s, left[0][0], left[0][1]);
  for (const pt of left) path.lineTo(...pt);
  path.closePath();

  const maxW = Math.max(sh, bust, hip) + 10;
  const armY = Y.shoulder + 28 * s;
  const armX = sh - 4 * s;
  return {
    cx, y0, floor, standTop, neck, maxW, path, Y, s,
    widths: { sh, bust, waist, hip },
    armholes: [{ x: cx - armX, y: armY, rx: 13 * s, ry: 31 * s }, { x: cx + armX, y: armY, rx: 13 * s, ry: 31 * s }],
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
  ctx.save();
  ctx.clip(path);
  for (const h of geo.armholes) {
    ctx.fillStyle = 'rgba(150,130,108,0.22)';
    ctx.beginPath(); ctx.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#A8967F'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  // seam where the neck meets the shoulders
  ctx.strokeStyle = 'rgba(150,130,108,0.6)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx - neck - 14 * s, Y.neckBase + 4 * s);
  ctx.quadraticCurveTo(cx, Y.neckBase + 16 * s, cx + neck + 14 * s, Y.neckBase + 4 * s); ctx.stroke();
  ctx.restore();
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
