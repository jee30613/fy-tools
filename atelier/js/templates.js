// Style starters: closed outline shapes (bodice, neckline, sleeves, skirt or trousers)
// fitted to the current dress form. They are drawn as plain lines on the garment layer,
// so she can fill them, erase parts and redraw them like her own sketch.
import { curveThrough } from './form.js';

export const TEMPLATE_PARTS = [
  ['top', '上身', [['none', '不要'], ['fitted', '合身'], ['loose', '寬鬆'], ['crop', '短版'], ['corset', '馬甲'], ['jacket', '外套']]],
  ['neck', '領口', [['round', '圓領'], ['v', 'V領'], ['square', '方領'], ['boat', '一字領'], ['high', '高領'], ['shirt', '襯衫領']]],
  ['sleeve', '袖子', [['none', '無袖'], ['short', '短袖'], ['puff', '泡泡袖'], ['long', '長袖'], ['flare', '喇叭袖'], ['lantern', '燈籠袖']]],
  ['bottom', '下身', [['none', '不要'], ['aline', 'A字裙'], ['ball', '蓬蓬裙'], ['pencil', '窄裙'], ['pleated', '百褶裙'], ['pants', '長褲'], ['wide', '寬褲'], ['shorts', '短褲']]],
  ['length', '長度', [['short', '短'], ['knee', '中'], ['long', '長']]],
];

export function defaultTemplate() {
  return { top: 'fitted', neck: 'round', sleeve: 'short', bottom: 'aline', length: 'knee' };
}

const mirror = (cx, pts) => pts.map(([x, y]) => [2 * cx - x, y]);

// Returns pieces in drawing order. Each piece: { shape: Path2D, details: Path2D | null }.
export function templatePieces(geo, opt, view = 'front') {
  const { cx, y0, Y, s, neck } = geo;
  const { sh, bust, waist, hip } = geo.widths;
  const e = 6 * s;
  const front = view === 'front';
  const pieces = [];
  const armX = Math.max(sh, bust * 0.9);

  // ---------- bottom ----------
  const b = opt.bottom;
  if (b && b !== 'none') {
    const shape = new Path2D(), det = new Path2D();
    const wx = waist + e, hx = hip + e;
    const isPants = b === 'pants' || b === 'wide' || b === 'shorts';
    let hemY;
    if (isPants) {
      if (b === 'shorts') hemY = Y.hip + (opt.length === 'short' ? 60 : 140) * s;
      else hemY = opt.length === 'short' ? Y.hip + 150 * s : opt.length === 'knee' ? Y.hip + 300 * s : 940;
    } else {
      hemY = opt.length === 'short' ? Y.hip + 90 * s : opt.length === 'knee' ? Y.hip + 260 * s : 905;
    }
    hemY = Math.min(hemY, 945);
    const drop = hemY - Y.hip;
    if (!isPants) {
      let mid, hem;
      if (b === 'pencil') { mid = [cx + hx, Y.hip]; hem = [cx + hx - Math.min(16, drop * 0.08), hemY]; }
      else if (b === 'ball') { mid = [cx + hx + 30 + drop * 0.2, Y.hip + drop * 0.45]; hem = [cx + hx + 20 + drop * 0.3, hemY]; }
      else { mid = [cx + hx + 4, Y.hip]; hem = [cx + hx + 10 + drop * 0.42, hemY]; }
      const right = b === 'ball'
        ? [[cx + wx, Y.waist], [cx + hx + 14, Y.hip - 20 * s], mid, hem]
        : [[cx + wx, Y.waist], [cx + (wx + hx) / 2 + 3, (Y.waist + Y.hip) / 2], mid, hem];
      const left = mirror(cx, right).reverse();
      shape.moveTo(...right[0]);
      curveThrough(shape, right);
      shape.quadraticCurveTo(cx, hemY + (b === 'ball' ? 18 : 12) * s, left[0][0], left[0][1]);
      curveThrough(shape, left);
      shape.quadraticCurveTo(cx, Y.waist + 6 * s, right[0][0], right[0][1]);
      shape.closePath();
      // waistband
      det.moveTo(cx - wx - 40, Y.waist + 16 * s); det.quadraticCurveTo(cx, Y.waist + 22 * s, cx + wx + 40, Y.waist + 16 * s);
      if (b === 'pleated') {
        const n = 7;
        for (let i = 1; i < n * 2; i++) {
          if (i === n) continue;
          const t = i / (n * 2) * 2 - 1;
          det.moveTo(cx + t * wx, Y.waist + 16 * s); det.lineTo(cx + t * (hem[0] - cx), hemY + 20);
        }
      }
      if (b === 'pencil') { det.moveTo(cx, hemY + 20); det.lineTo(cx, hemY - Math.min(70 * s, drop * 0.3)); }
      if (b === 'ball') {
        for (const t of [-0.55, 0, 0.55]) {
          det.moveTo(cx + t * wx, Y.waist + 16 * s);
          det.quadraticCurveTo(cx + t * (hx + 30), Y.hip + drop * 0.3, cx + t * (hem[0] - cx) * 0.9, hemY + 20);
        }
      }
      if (!front && b !== 'ball') { det.moveTo(cx, Y.waist + 16 * s); det.lineTo(cx, Y.waist + 90 * s); }
    } else {
      const crotch = Y.hip + 48 * s;
      let outer, inner;
      if (b === 'wide') { outer = cx + hx + 26 + drop * 0.12; inner = cx + 6; }
      else if (b === 'shorts') { outer = cx + hx + 10; inner = cx + 10; }
      else { outer = cx + hx - 6 - drop * 0.03; inner = cx + 16 + drop * 0.02; }
      const right = [[cx + wx, Y.waist], [cx + (wx + hx) / 2 + 3, (Y.waist + Y.hip) / 2], [cx + hx + 2, Y.hip], [outer, hemY]];
      const leftOuter = mirror(cx, right).reverse();
      shape.moveTo(...right[0]);
      curveThrough(shape, right);
      shape.lineTo(inner, hemY + 4 * s);
      shape.lineTo(cx + 2, crotch + 10 * s);
      shape.quadraticCurveTo(cx, crotch, cx - 2, crotch + 10 * s);
      shape.lineTo(2 * cx - inner, hemY + 4 * s);
      shape.lineTo(...leftOuter[0]);
      curveThrough(shape, leftOuter);
      shape.quadraticCurveTo(cx, Y.waist + 6 * s, right[0][0], right[0][1]);
      shape.closePath();
      det.moveTo(cx - wx - 40, Y.waist + 16 * s); det.quadraticCurveTo(cx, Y.waist + 22 * s, cx + wx + 40, Y.waist + 16 * s);
      if (front) {
        det.moveTo(cx, Y.waist + 16 * s); det.lineTo(cx, crotch - 4 * s);
        // pockets
        det.moveTo(cx + wx - 30 * s, Y.waist + 16 * s); det.quadraticCurveTo(cx + wx - 4 * s, Y.waist + 40 * s, cx + hx + 20, Y.waist + 70 * s);
        det.moveTo(cx - wx + 30 * s, Y.waist + 16 * s); det.quadraticCurveTo(cx - wx + 4 * s, Y.waist + 40 * s, cx - hx - 20, Y.waist + 70 * s);
      } else {
        det.moveTo(cx, Y.waist + 16 * s); det.lineTo(cx, crotch - 4 * s);
        for (const d of [-1, 1]) det.rect(cx + d * wx * 0.55 - 18 * s, Y.waist + 45 * s, 36 * s, 40 * s);
      }
    }
    pieces.push({ shape, details: det });
  }

  // ---------- top ----------
  const t = opt.top;
  const hasBottom = b && b !== 'none';
  const sleeves = opt.sleeve && opt.sleeve !== 'none' && t !== 'corset' && t !== 'none';
  let shoulderTip = null, armpit = null;
  if (t && t !== 'none') {
    const shape = new Path2D(), det = new Path2D();
    const loose = t === 'loose' || t === 'jacket';
    const lx = loose ? 12 : 0;
    let hemY;
    if (t === 'crop') hemY = Y.bust + (Y.waist - Y.bust) * 0.5;
    else if (t === 'jacket') hemY = Y.hip + 30 * s;
    else if (t === 'corset') hemY = Y.waist + 12 * s;
    else hemY = hasBottom ? Y.waist : Y.hip + (loose ? 30 : 10) * s;
    const atWaist = hemY === Y.waist;

    const sideDown = (yTop) => {
      const pts = [];
      if (yTop < Y.bust - 5) pts.push([cx + bust + e + lx, Y.bust]);
      const midY = Math.min(hemY, (Y.bust + Y.waist) / 2);
      if (hemY > Y.bust + 20) pts.push([cx + (loose ? bust + e + lx : (bust + waist) / 2 + e + 2), midY]);
      if (hemY > (Y.bust + Y.waist) / 2 + 10) pts.push([cx + (loose ? Math.max(bust, hip) * 0.97 + e + lx : waist + e), Math.min(hemY, Y.waist)]);
      if (hemY > Y.waist + 15) pts.push([cx + (loose ? Math.max(bust, hip) + e + lx + 4 : (waist + hip) / 2 + e + 3), Math.min(hemY, Y.belly)]);
      if (hemY > Y.belly + 15) pts.push([cx + hip + e + lx + 4, hemY]);
      return pts;
    };

    if (t === 'corset') {
      const topY = Y.bust - 30 * s;
      const right = [[cx, Y.bust - 16 * s], [cx + bust * 0.45, Y.bust - 50 * s], [cx + bust + e - 4, topY], ...sideDown(topY)];
      const hemR = right[right.length - 1];
      const left = mirror(cx, right).reverse();
      shape.moveTo(...right[0]);
      curveThrough(shape, right);
      shape.lineTo(cx, hemY + 28 * s);
      shape.lineTo(...left[0]);
      curveThrough(shape, left);
      shape.closePath();
      for (const f of [0.35, 0.7]) for (const d of [-1, 1]) {
        det.moveTo(cx + d * f * (hemR[0] - cx), Y.bust - 60 * s); det.lineTo(cx + d * f * (hemR[0] - cx), hemY + 40 * s);
      }
      if (!front) for (let y = Y.bust; y < Y.waist; y += 22 * s) { det.moveTo(cx - 8, y); det.lineTo(cx + 8, y + 11 * s); det.moveTo(cx + 8, y); det.lineTo(cx - 8, y + 11 * s); }
    } else {
      // neckline, from the right neck point round to the left one
      let nk = opt.neck || 'round';
      if (t === 'jacket') nk = 'v';
      const nw = nk === 'boat' ? neck + (sh - neck) * 0.45 : nk === 'square' ? neck + 12 * s : neck + 4;
      const sn = [cx + nw, Y.neckBase - (nk === 'boat' ? -4 : 2) * s];
      shoulderTip = [cx + sh + e * 0.4 + lx * 0.5, Y.shoulder + 8 * s];
      armpit = [cx + armX + e * 0.6 + lx, Y.shoulder + 68 * s];
      const right = [];
      if (sleeves) right.push(shoulderTip, armpit);
      else right.push([cx + sh - 14 * s, Y.shoulder - 2 * s], [cx + armX - 12 * s, Y.shoulder + 40 * s], armpit);
      right.push(...sideDown(armpit[1]));
      const hemR = right[right.length - 1];
      const left = mirror(cx, right).reverse();
      shape.moveTo(...sn);
      shape.lineTo(...right[0]);
      curveThrough(shape, right);
      if (atWaist) shape.quadraticCurveTo(cx, hemY + 6 * s, left[0][0], left[0][1]);
      else shape.quadraticCurveTo(cx, hemY + 10 * s, left[0][0], left[0][1]);
      curveThrough(shape, left);
      shape.lineTo(2 * cx - sn[0], sn[1]);
      const depth = { round: front ? 24 : 8, v: front ? (t === 'jacket' ? Y.waist - Y.neckBase - 30 * s : 95 * s) : 40 * s, square: front ? 70 * s : 20 * s, boat: front ? 10 : 6, high: 0, shirt: front ? 22 : 8 }[nk];
      const d = nk === 'round' || nk === 'boat' || nk === 'shirt' ? depth * s : depth;
      if (nk === 'high') {
        const top = y0 + 8 * s;
        shape.lineTo(cx - neck - 3, top); shape.quadraticCurveTo(cx, top + 6 * s, cx + neck + 3, top);
        det.moveTo(cx - neck - 10, Y.neckBase - 4 * s); det.quadraticCurveTo(cx, Y.neckBase + 4 * s, cx + neck + 10, Y.neckBase - 4 * s);
      } else if (nk === 'v') {
        shape.lineTo(cx, sn[1] + d);
      } else if (nk === 'square') {
        shape.lineTo(2 * cx - sn[0], sn[1] + d); shape.lineTo(sn[0], sn[1] + d);
      } else {
        shape.bezierCurveTo(2 * cx - sn[0] + 2, sn[1] + d * 0.9, cx - nw * 0.55, sn[1] + d, cx, sn[1] + d);
        shape.bezierCurveTo(cx + nw * 0.55, sn[1] + d, sn[0] - 2, sn[1] + d * 0.9, sn[0], sn[1]);
      }
      shape.closePath();

      if (front && nk === 'shirt') {
        for (const dd of [-1, 1]) {
          det.moveTo(cx + dd * nw, sn[1]);
          det.lineTo(cx + dd * (nw + 18 * s), sn[1] + 36 * s);
          det.lineTo(cx + dd * 2, sn[1] + d + 4 * s);
        }
        det.moveTo(cx - 9 * s, sn[1] + d); det.lineTo(cx - 9 * s, hemY + 20);
        det.moveTo(cx + 9 * s, sn[1] + d); det.lineTo(cx + 9 * s, hemY + 20);
        for (let y = sn[1] + d + 30 * s; y < hemY - 10; y += 50 * s) { det.moveTo(cx + 3.5, y); det.arc(cx, y, 3.5, 0, Math.PI * 2); }
      }
      if (t === 'jacket') {
        if (front) {
          const vy = sn[1] + d;
          for (const dd of [-1, 1]) {
            det.moveTo(cx + dd * nw, sn[1]);
            det.lineTo(cx + dd * (nw + 26 * s), Y.shoulder + 24 * s);
            det.lineTo(cx + dd * (nw + 14 * s), Y.shoulder + 36 * s);
            det.lineTo(cx, vy);
            det.moveTo(cx + dd * (hemR[0] - cx) * 0.6, Y.waist + 40 * s); det.lineTo(cx + dd * (hemR[0] - cx) * 0.95, Y.waist + 40 * s);
          }
          det.moveTo(cx, vy); det.lineTo(cx, hemY + 20);
          for (const y of [vy + 20 * s, vy + 70 * s]) { det.moveTo(cx - 8 + 4, y); det.arc(cx - 8, y, 4, 0, Math.PI * 2); }
        } else {
          det.moveTo(cx, Y.neckBase); det.lineTo(cx, hemY + 20);
        }
      }
      if (!front && t === 'fitted' && hasBottom) { det.moveTo(cx, sn[1] + d); det.lineTo(cx, hemY + 20); }
    }
    pieces.push({ shape, details: det });
  }

  // ---------- sleeves ----------
  if (sleeves && shoulderTip) {
    const kind = opt.sleeve;
    const L = { short: 95, puff: 95, long: 330, flare: 320, lantern: 320 }[kind] * s;
    const shape = new Path2D(), det = new Path2D();
    for (const side of [1, -1]) {
      const T = side === 1 ? shoulderTip : [2 * cx - shoulderTip[0], shoulderTip[1]];
      const A = side === 1 ? armpit : [2 * cx - armpit[0], armpit[1]];
      const dx = 0.3 * side, dl = Math.hypot(0.3, 1);
      const d = [dx / dl, 1 / dl], n = [d[1] * side, -d[0] * side];
      const O = [(T[0] + A[0]) / 2, (T[1] + A[1]) / 2];
      const w0 = Math.hypot(T[0] - A[0], T[1] - A[1]) * 1.05;
      const at = (u, v) => [O[0] + d[0] * u + n[0] * v, O[1] + d[1] * u + n[1] * v];
      const prof = {
        short: [[0.5, 1.05], [1, 1.12]],
        puff: [[0.35, 1.75], [0.75, 1.55], [1, 0.95]],
        long: [[0.5, 0.92], [1, 0.72]],
        flare: [[0.5, 1.2], [1, 2.3]],
        lantern: [[0.3, 1.1], [0.7, 1.75], [0.92, 0.95], [1, 0.62]],
      }[kind];
      const outer = [T, ...prof.map(([u, k]) => at(u * L, w0 * k / 2))];
      const inner = [...prof.map(([u, k]) => at(u * L, -w0 * k / 2)).reverse(), A];
      shape.moveTo(...T);
      curveThrough(shape, outer);
      const hemC = at(L + (kind === 'flare' ? 14 * s : 6 * s), 0);
      shape.quadraticCurveTo(hemC[0], hemC[1], inner[0][0], inner[0][1]);
      curveThrough(shape, inner);
      const cap = at(-16 * s * (kind === 'puff' ? 2 : 1), w0 * 0.1);
      shape.quadraticCurveTo(cap[0], cap[1], T[0], T[1]);
      shape.closePath();
      if (kind === 'puff') {
        const a = at(L * 0.88, -w0), bb = at(L * 0.88, w0);
        det.moveTo(...a); det.lineTo(...bb);
        for (const v of [-0.25, 0.25]) { const p = at(0, v * w0), q = at(L * 0.5, v * w0 * 1.5); det.moveTo(...p); det.lineTo(...q); }
      }
      if (kind === 'lantern' || kind === 'long') {
        const a = at(L * 0.92, -w0), bb = at(L * 0.92, w0);
        det.moveTo(...a); det.lineTo(...bb);
      }
    }
    pieces.push({ shape, details: det });
  }
  return pieces;
}

// Draw the pieces: each one covers what is under it, so a jacket hides the skirt lines inside it.
export function drawTemplate(ctx, geo, opt, view, { color = '#2A2522', width = 2 } = {}) {
  const pieces = templatePieces(geo, opt, view);
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const p of pieces) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000'; ctx.fill(p.shape);
    ctx.restore();
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.stroke(p.shape);
    if (p.details) {
      ctx.save();
      ctx.clip(p.shape);
      ctx.lineWidth = width * 0.75;
      ctx.stroke(p.details);
      ctx.restore();
    }
  }
  ctx.restore();
  return pieces.length;
}
