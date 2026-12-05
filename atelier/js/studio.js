// The drawing engine: layered canvases over the dress form, tools, undo, zoom.
import { DOC_W, DOC_H, formGeometry, drawForm, defaultBody } from './form.js';
import { fabricPattern } from './fabrics.js';
import { drawSticker } from './stickers.js';
import { rgbToHex } from './color.js';
import { drawTemplate } from './templates.js';

// Bottom to top: an imported picture to trace over, a sketch layer, fabric and fills,
// the clothes' lines, accessories. Fabric sits under the lines so it never covers them.
export const LAYERS = ['ref', 'sketch', 'fabric', 'garment', 'accessory'];
export const DEFAULT_ALPHA = { ref: 40, sketch: 100, fabric: 100, garment: 100, accessory: 100 };
const VIEWS = ['front', 'back'];
const UNDO_LIMIT = 40;

export const TOOLS = {
  pencil: { name: '鉛筆', tip: '細線，用來打草稿、畫輪廓。' },
  marker: { name: '麥克筆', tip: '半透明，可以一層層疊色。' },
  watercolor: { name: '水彩', tip: '邊緣柔和暈開，適合輕輕上色。' },
  airbrush: { name: '噴槍', tip: '噴出細點，做漸層和陰影。' },
  fabric: { name: '布料筆刷', tip: '畫到哪裡，布料就長到哪裡。' },
  fill: { name: '填色桶', tip: '點一下，把線圍起來的區域填滿。' },
  eraser: { name: '橡皮擦', tip: '只會擦掉這一層，人台不會被擦到。' },
  sticker: { name: '裝飾', tip: '點一下貼上，拖曳可以連續貼，像一串珍珠。' },
  eyedropper: { name: '滴管', tip: '點畫面上的顏色，把它吸起來用。' },
};

function makeCanvas(dpr, cls) {
  const c = document.createElement('canvas');
  c.width = Math.round(DOC_W * dpr); c.height = Math.round(DOC_H * dpr);
  if (cls) c.className = cls;
  const ctx = c.getContext('2d', { willReadFrequently: cls === 'paint' });
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return c;
}

export class Studio extends EventTarget {
  constructor(viewport) {
    super();
    this.viewport = viewport;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.stage = document.createElement('div');
    this.stage.className = 'stage';
    this.stage.style.width = DOC_W + 'px'; this.stage.style.height = DOC_H + 'px';
    viewport.appendChild(this.stage);

    this.formCanvas = makeCanvas(this.dpr, 'form');
    this.stage.appendChild(this.formCanvas);
    this.layers = {};
    for (const v of VIEWS) {
      this.layers[v] = {};
      for (const l of LAYERS) {
        const c = makeCanvas(this.dpr, 'paint');
        c.dataset.view = v; c.dataset.layer = l;
        this.stage.appendChild(c);
        this.layers[v][l] = c;
      }
    }
    this.strokeCanvas = makeCanvas(this.dpr, 'stroke');
    this.stage.appendChild(this.strokeCanvas);
    // symmetry guide lines (never part of the picture) and their drag handles
    this.guideCanvas = makeCanvas(this.dpr, 'guide');
    this.stage.appendChild(this.guideCanvas);
    this.handles = {};
    for (const axis of ['x', 'y']) {
      const h = document.createElement('div');
      h.className = 'axis-handle';
      h.setAttribute('aria-label', axis === 'x' ? '拖曳移動直的定位線' : '拖曳移動橫的定位線');
      h.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); e.preventDefault();
        try { h.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        h.dragging = true;
      });
      h.addEventListener('pointermove', (e) => {
        if (!h.dragging) return;
        e.stopPropagation();
        const p = this.toDoc(e);
        const v = axis === 'x' ? Math.min(DOC_W - 10, Math.max(10, p.x)) : Math.min(DOC_H - 10, Math.max(10, p.y));
        this.set({ axis: { ...this.state.axis, [axis]: Math.round(v) } });
      });
      const end = (e) => { if (h.dragging) { h.dragging = false; e.stopPropagation(); this.changed(); } };
      h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
      this.stage.appendChild(h);
      this.handles[axis] = h;
    }

    this.state = {
      tool: 'pencil', color: '#1E1B18', size: 4, opacity: 100, fabric: 'lace', fillSource: 'color',
      sticker: 'bow', symmetry: '', axis: { x: DOC_W / 2, y: DOC_H / 2 }, layer: 'garment', view: 'front', guides: true, showForm: true,
      hidden: { ref: false, sketch: false, fabric: false, garment: false, accessory: false },
      layerAlpha: { ...DEFAULT_ALPHA },
    };
    this.body = defaultBody();
    this.undo = []; this.redo = [];
    this.view = { z: 1, x: 0, y: 0 };
    this.pointers = new Map();
    this.penSeen = false;
    this.stroke = null;
    this.gesture = null;

    this.bindEvents();
    this.renderForm();
    this.applyVisibility();
    new ResizeObserver(() => this.fit()).observe(viewport);
  }

  // ---------- state ----------
  set(patch) {
    Object.assign(this.state, patch);
    if ('view' in patch || 'hidden' in patch || 'layerAlpha' in patch) this.applyVisibility();
    if ('view' in patch || 'guides' in patch || 'showForm' in patch) this.renderForm();
    if ('symmetry' in patch || 'axis' in patch) this.renderGuides();
    this.dispatchEvent(new CustomEvent('state'));
  }

  setBody(body) {
    this.body = body;
    this.renderForm();
    this.changed();
  }

  renderForm() {
    const c = this.formCanvas, ctx = c.getContext('2d');
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.restore();
    if (!this.state.showForm) return;
    drawForm(ctx, formGeometry(this.body), { view: this.state.view, guides: this.state.guides });
  }

  applyVisibility() {
    for (const v of VIEWS) for (const l of LAYERS) {
      const c = this.layers[v][l];
      c.style.display = v === this.state.view && !this.state.hidden[l] ? '' : 'none';
      c.style.opacity = this.alphaOf(l);
    }
  }

  alphaOf(l) { return (this.state.layerAlpha[l] ?? 100) / 100; }

  activeCanvas() { return this.layers[this.state.view][this.state.layer]; }

  changed() { this.dispatchEvent(new CustomEvent('change')); }

  // ---------- zoom / pan ----------
  fit() {
    const r = this.viewport.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const z = Math.min(r.width / DOC_W, r.height / DOC_H) * 0.96;
    this.view = { z, x: (r.width - DOC_W * z) / 2, y: (r.height - DOC_H * z) / 2 };
    this.applyView();
  }

  applyView() {
    const { z, x, y } = this.view;
    this.stage.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
    this.placeHandles();
  }

  toDoc(e) {
    const r = this.viewport.getBoundingClientRect();
    return { x: (e.clientX - r.left - this.view.x) / this.view.z, y: (e.clientY - r.top - this.view.y) / this.view.z };
  }

  zoomAt(cx, cy, factor) {
    const z = Math.max(0.3, Math.min(8, this.view.z * factor));
    const f = z / this.view.z;
    this.view = { z, x: cx - (cx - this.view.x) * f, y: cy - (cy - this.view.y) * f };
    this.applyView();
  }

  // ---------- input ----------
  bindEvents() {
    const vp = this.viewport;
    vp.addEventListener('pointerdown', (e) => this.onDown(e));
    vp.addEventListener('pointermove', (e) => this.onMove(e));
    vp.addEventListener('pointerup', (e) => this.onUp(e));
    vp.addEventListener('pointercancel', (e) => this.onUp(e, true));
    vp.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = vp.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) this.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.01));
      else { this.view.x -= e.deltaX; this.view.y -= e.deltaY; this.applyView(); }
    }, { passive: false });
    // Stop iOS from turning a held pencil or finger into text selection or a magnifier.
    for (const t of ['touchstart', 'touchmove', 'gesturestart', 'gesturechange', 'contextmenu', 'selectstart']) {
      vp.addEventListener(t, (e) => e.preventDefault(), { passive: false });
    }
  }

  onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { this.viewport.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    if (e.pointerType === 'pen') {
      this.penSeen = true;
      if (this.gesture) this.endGesture(true);
      if (this.stroke) this.cancelStroke();
      this.startStroke(e);
      return;
    }
    if (e.pointerType === 'touch') {
      if (this.stroke && this.stroke.pointerType === 'pen') return; // palm resting while drawing
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size >= 2) {
        if (this.stroke) this.cancelStroke();
        this.startGesture();
      } else if (this.penSeen) {
        this.startGesture();
      } else {
        this.startStroke(e);
      }
      return;
    }
    this.startStroke(e);
  }

  onMove(e) {
    if (e.pointerType === 'touch' && this.pointers.has(e.pointerId)) {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.gesture) { this.moveGesture(); return; }
    }
    if (this.stroke && this.stroke.id === e.pointerId) {
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const ev of (evs.length ? evs : [e])) this.moveStroke(ev);
    }
  }

  onUp(e, cancelled) {
    if (e.pointerType === 'touch') {
      this.pointers.delete(e.pointerId);
      if (this.gesture) { if (this.pointers.size === 0) this.endGesture(cancelled); else this.startGesture(); }
    }
    if (this.stroke && this.stroke.id === e.pointerId) this.endStroke();
  }

  startGesture() {
    const pts = [...this.pointers.values()];
    const c = this.centroid(pts);
    const prev = this.gesture;
    this.gesture = {
      start: prev ? prev.start : performance.now(), maxTouches: Math.max(prev ? prev.maxTouches : 0, pts.length),
      moved: prev ? prev.moved : 0, cx: c.x, cy: c.y, dist: this.spread(pts), view: { ...this.view },
    };
  }

  moveGesture() {
    const g = this.gesture, pts = [...this.pointers.values()];
    const c = this.centroid(pts), d = this.spread(pts);
    const r = this.viewport.getBoundingClientRect();
    g.moved = Math.max(g.moved, Math.hypot(c.x - g.cx, c.y - g.cy), Math.abs(d - g.dist));
    const f = pts.length >= 2 && g.dist > 0 ? d / g.dist : 1;
    const z = Math.max(0.3, Math.min(8, g.view.z * f));
    const k = z / g.view.z;
    const ax = g.cx - r.left, ay = g.cy - r.top;
    this.view = { z, x: ax - (ax - g.view.x) * k + (c.x - g.cx), y: ay - (ay - g.view.y) * k + (c.y - g.cy) };
    this.applyView();
  }

  endGesture(cancelled) {
    const g = this.gesture;
    this.gesture = null;
    if (!g || cancelled) return;
    const quick = performance.now() - g.start < 300 && g.moved < 12;
    if (quick && g.maxTouches === 2) this.doUndo();
    else if (quick && g.maxTouches === 3) this.doRedo();
  }

  centroid(pts) {
    return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
  }

  spread(pts) {
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  // ---------- strokes ----------
  toolStyle() {
    const s = this.state, op = s.opacity / 100;
    switch (s.tool) {
      case 'pencil': return { width: Math.max(0.5, s.size * 0.3), alpha: op * 0.95, mode: 'source-over' };
      case 'marker': return { width: s.size, alpha: op * 0.55, mode: 'multiply' };
      case 'watercolor': return { width: s.size * 1.6, alpha: op * 0.7, mode: 'multiply' };
      case 'airbrush': return { width: s.size * 2, alpha: op, mode: 'source-over' };
      case 'fabric': return { width: s.size * 1.8, alpha: op, mode: 'source-over' };
      case 'eraser': return { width: s.size * 1.5, alpha: 1, mode: 'destination-out' };
      default: return { width: s.size, alpha: op, mode: 'source-over' };
    }
  }

  paintStyle(ctx) {
    const s = this.state;
    if (s.tool === 'fabric' || (s.tool === 'fill' && s.fillSource === 'fabric')) {
      return fabricPattern(ctx, s.fabric, s.color, this.dpr * 1.5);
    }
    return s.color;
  }

  startStroke(e) {
    const p = this.toDoc(e);
    const s = this.state;
    if (s.tool === 'eyedropper') { this.pick(p); return; }
    const v = this.layers[s.view];
    if (s.tool === 'fill' || s.tool === 'fabric') {
      if (this.state.hidden.fabric) this.set({ hidden: { ...this.state.hidden, fabric: false } });
    }
    if (s.tool === 'fill') {
      const lines = v.garment;
      this.floodFill(p, lines, lines.getContext('2d').getImageData(0, 0, lines.width, lines.height), v.fabric);
      return;
    }
    const layerKey = s.tool === 'fabric' ? 'fabric' : s.layer;
    const layer = v[layerKey];
    if (this.state.hidden[layerKey]) {
      this.dispatchEvent(new CustomEvent('notice', { detail: '這一層目前隱藏中，先在「圖層」打開它。' }));
      return;
    }
    const lctx = layer.getContext('2d');
    const before = lctx.getImageData(0, 0, layer.width, layer.height);
    const st = this.toolStyle();
    const direct = s.tool === 'eraser' || s.tool === 'sticker' || s.tool === 'fabric';
    const target = direct ? lctx : this.strokeCanvas.getContext('2d');
    if (!direct) {
      this.strokeCanvas.style.opacity = st.alpha * this.alphaOf(s.layer);
      this.strokeCanvas.style.mixBlendMode = st.mode === 'multiply' ? 'multiply' : 'normal';
    }
    this.stroke = {
      id: e.pointerId, pointerType: e.pointerType, layer, before, target, st, direct,
      style: this.paintStyle(target), last: p, lastMid: p, lastT: e.timeStamp, width: st.width,
      bbox: { x0: p.x, y0: p.y, x1: p.x, y1: p.y }, dist: 0, nextStamp: 0, sprayTimer: null,
    };
    target.save();
    if (s.tool === 'fabric') this.fabricBegin();
    if (s.tool === 'eraser') target.globalCompositeOperation = 'destination-out';
    this.dot(p, e);
    if (s.tool === 'airbrush') {
      this.stroke.sprayTimer = setInterval(() => this.stroke && this.spray(this.stroke.last), 30);
    }
  }

  widthFor(e, speed) {
    const st = this.stroke.st;
    const tool = this.state.tool;
    if (tool === 'airbrush' || tool === 'sticker' || tool === 'eraser' || tool === 'fabric') return st.width;
    let f;
    const pr = e.pressure;
    if (e.pointerType === 'pen' && pr > 0 && Math.abs(pr - 0.5) > 0.01) f = 0.35 + pr * 0.9;
    else f = Math.max(0.5, Math.min(1.1, 1.15 - speed * 0.25));
    const w = st.width * f;
    this.stroke.width = this.stroke.width * 0.7 + w * 0.3;
    return this.stroke.width;
  }

  // ---------- fabric brush ----------
  // The brush paints coverage into a mask; the fabric replaces whatever was under the mask,
  // so going over the same spot again never stacks the lace into a solid smudge.
  fabricBegin() {
    const S = this.stroke, L = S.layer, d = this.dpr;
    const mk = () => { const c = document.createElement('canvas'); c.width = L.width; c.height = L.height; return c; };
    S.base = mk(); S.base.getContext('2d').drawImage(L, 0, 0);
    S.mask = mk();
    const m = S.mask.getContext('2d'); m.setTransform(d, 0, 0, d, 0, 0);
    m.strokeStyle = m.fillStyle = '#000'; m.lineCap = 'round'; m.lineJoin = 'round';
    S.pat = mk();
    const pg = S.pat.getContext('2d'); pg.setTransform(d, 0, 0, d, 0, 0);
    pg.fillStyle = fabricPattern(pg, this.state.fabric, this.state.color, d * 1.5);
    pg.fillRect(0, 0, DOC_W, DOC_H);
    S.tmp = mk();
  }

  fabricSeg(a, b, w) {
    const S = this.stroke, d = this.dpr, m = S.mask.getContext('2d');
    let x0 = Infinity, x1 = -Infinity;
    let y0 = Infinity, y1 = -Infinity;
    this.mirrored((mir) => {
      const ax = mir.x(a.x), ay = mir.y(a.y), bx = mir.x(b.x), by = mir.y(b.y);
      m.lineWidth = w;
      m.beginPath(); m.moveTo(ax, ay); m.lineTo(bx, by); m.stroke();
      x0 = Math.min(x0, ax, bx); x1 = Math.max(x1, ax, bx);
      y0 = Math.min(y0, ay, by); y1 = Math.max(y1, ay, by);
    });
    this.grow(b.x, b.y, w); this.grow(a.x, a.y, w);
    const W = S.mask.width, H = S.mask.height, r = w / 2 + 2;
    const rx = Math.max(0, Math.floor((x0 - r) * d)), ry = Math.max(0, Math.floor((y0 - r) * d));
    const rw = Math.min(W, Math.ceil((x1 + r) * d)) - rx, rh = Math.min(H, Math.ceil((y1 + r) * d)) - ry;
    if (rw <= 0 || rh <= 0) return;
    const t = S.tmp.getContext('2d');
    t.clearRect(rx, ry, rw, rh);
    t.globalCompositeOperation = 'source-over';
    t.drawImage(S.pat, rx, ry, rw, rh, rx, ry, rw, rh);
    t.globalCompositeOperation = 'destination-in';
    t.drawImage(S.mask, rx, ry, rw, rh, rx, ry, rw, rh);
    t.globalCompositeOperation = 'source-over';
    const L = S.layer.getContext('2d');
    L.save();
    L.setTransform(1, 0, 0, 1, 0, 0);
    L.beginPath(); L.rect(rx, ry, rw, rh); L.clip();
    L.globalCompositeOperation = 'source-over'; L.globalAlpha = 1;
    L.clearRect(rx, ry, rw, rh);
    L.drawImage(S.base, rx, ry, rw, rh, rx, ry, rw, rh);
    L.globalCompositeOperation = 'destination-out';
    L.drawImage(S.mask, rx, ry, rw, rh, rx, ry, rw, rh);
    L.globalCompositeOperation = 'source-over';
    L.globalAlpha = S.st.alpha;
    L.drawImage(S.tmp, rx, ry, rw, rh, rx, ry, rw, rh);
    L.restore();
  }

  // ---------- symmetry ----------
  // Each copy of a mark: x() and y() map a point, fx/fy say which way it is flipped.
  mirrors() {
    const sym = this.state.symmetry === true ? 'x' : this.state.symmetry || '';
    const { x: ax, y: ay } = this.state.axis;
    const same = (v) => v, mx = (v) => 2 * ax - v, my = (v) => 2 * ay - v;
    const list = [{ x: same, y: same, fx: false, fy: false }];
    if (sym.includes('x')) list.push({ x: mx, y: same, fx: true, fy: false });
    if (sym.includes('y')) list.push({ x: same, y: my, fx: false, fy: true });
    if (sym === 'xy') list.push({ x: mx, y: my, fx: true, fy: true });
    return list;
  }

  mirrored(fn) { for (const m of this.mirrors()) fn(m); }

  grow(x, y, r) {
    const b = this.stroke.bbox;
    for (const m of this.mirrors()) {
      const xx = m.x(x), yy = m.y(y);
      b.x0 = Math.min(b.x0, xx - r); b.x1 = Math.max(b.x1, xx + r);
      b.y0 = Math.min(b.y0, yy - r); b.y1 = Math.max(b.y1, yy + r);
    }
  }

  renderGuides() {
    const c = this.guideCanvas, g = c.getContext('2d');
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.restore();
    const sym = this.state.symmetry === true ? 'x' : this.state.symmetry || '';
    const { x, y } = this.state.axis;
    g.save();
    g.strokeStyle = 'rgba(142,36,72,0.85)'; g.lineWidth = 2; g.setLineDash([8, 6]);
    g.beginPath();
    if (sym.includes('x')) { g.moveTo(x, 0); g.lineTo(x, DOC_H); }
    if (sym.includes('y')) { g.moveTo(0, y); g.lineTo(DOC_W, y); }
    g.stroke();
    g.restore();
    this.placeHandles();
  }

  placeHandles() {
    if (!this.handles) return;
    const sym = this.state.symmetry === true ? 'x' : this.state.symmetry || '';
    const size = 34 / this.view.z;
    const { x, y } = this.state.axis;
    for (const [axis, h] of Object.entries(this.handles)) {
      h.hidden = !sym.includes(axis);
      h.style.width = h.style.height = size + 'px';
      h.style.borderWidth = 3 / this.view.z + 'px';
      h.style.left = (axis === 'x' ? x : DOC_W - size * 0.7) - size / 2 + 'px';
      h.style.top = (axis === 'x' ? DOC_H - size * 0.7 : y) - size / 2 + 'px';
    }
  }

  dot(p, e) {
    const S = this.stroke, tool = this.state.tool, g = S.target;
    if (tool === 'sticker') { this.stamp(p, 0); return; }
    if (tool === 'airbrush') { this.spray(p); return; }
    if (tool === 'watercolor') { this.dab(p, S.st.width); return; }
    if (tool === 'fabric') { this.fabricSeg(p, p, S.st.width); return; }
    const w = this.widthFor(e, 0);
    this.mirrored((m) => {
      g.fillStyle = S.style; g.beginPath(); g.arc(m.x(p.x), m.y(p.y), w / 2, 0, Math.PI * 2); g.fill();
    });
    this.grow(p.x, p.y, w);
  }

  moveStroke(e) {
    const S = this.stroke;
    if (!S) return;
    const p = this.toDoc(e);
    const d = Math.hypot(p.x - S.last.x, p.y - S.last.y);
    if (d < 0.6) return;
    const dt = Math.max(1, e.timeStamp - S.lastT);
    const speed = (d * this.view.z) / dt; // screen px per ms
    const tool = this.state.tool, g = S.target;
    if (tool === 'sticker') {
      S.dist += d;
      const r = this.stickerRadius(), gap = this.state.sticker === 'stitch' ? r * 1.7 : r * 2.15;
      if (S.dist >= gap) { S.dist = 0; this.stamp(p, Math.atan2(p.y - S.last.y, p.x - S.last.x)); }
    } else if (tool === 'airbrush') {
      this.spray(p);
    } else if (tool === 'fabric') {
      this.fabricSeg(S.last, p, S.st.width);
    } else if (tool === 'watercolor') {
      const step = Math.max(1.5, S.st.width / 6);
      for (let t = step; t <= d; t += step) {
        this.dab({ x: S.last.x + (p.x - S.last.x) * (t / d), y: S.last.y + (p.y - S.last.y) * (t / d) }, S.st.width);
      }
    } else {
      const w = this.widthFor(e, speed);
      const mid = { x: (S.last.x + p.x) / 2, y: (S.last.y + p.y) / 2 };
      this.mirrored((m) => {
        g.strokeStyle = S.style; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(m.x(S.lastMid.x), m.y(S.lastMid.y));
        g.quadraticCurveTo(m.x(S.last.x), m.y(S.last.y), m.x(mid.x), m.y(mid.y)); g.stroke();
      });
      this.grow(p.x, p.y, w);
      S.lastMid = mid;
    }
    S.last = p; S.lastT = e.timeStamp;
  }

  dab(p, w) {
    const g = this.stroke.target, c = this.state.color;
    this.mirrored((m) => {
      const x = m.x(p.x), y = m.y(p.y);
      const rg = g.createRadialGradient(x, y, 0, x, y, w / 2);
      rg.addColorStop(0, c + '30'); rg.addColorStop(0.7, c + '18'); rg.addColorStop(1, c + '00');
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, w / 2, 0, Math.PI * 2); g.fill();
    });
    this.grow(p.x, p.y, w);
  }

  spray(p) {
    const g = this.stroke.target, r = this.stroke.st.width / 2;
    g.fillStyle = this.state.color;
    this.mirrored((m) => {
      const x0 = m.x(p.x), y0 = m.y(p.y);
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r;
        g.globalAlpha = 0.25 + Math.random() * 0.35;
        g.fillRect(x0 + Math.cos(a) * d, y0 + Math.sin(a) * d, 1.1, 1.1);
      }
    });
    g.globalAlpha = 1;
    this.grow(p.x, p.y, r + 2);
  }

  stickerRadius() { return 6 + this.state.size * 0.9; }

  stamp(p, angle) {
    const id = this.state.sticker, r = this.stickerRadius();
    const a = id === 'stitch' ? angle : 0;
    const g = this.stroke.target;
    g.globalAlpha = this.state.opacity / 100;
    this.mirrored((m) => {
      let ang = a;
      if (m.fx) ang = Math.PI - ang;
      if (m.fy) ang = -ang;
      drawSticker(g, id, m.x(p.x), m.y(p.y), r, this.state.color, ang);
    });
    g.globalAlpha = 1;
    this.grow(p.x, p.y, r * 1.3);
  }

  cancelStroke() {
    const S = this.stroke;
    if (!S) return;
    clearInterval(S.sprayTimer);
    S.target.restore();
    S.layer.getContext('2d').putImageData(S.before, 0, 0);
    this.clearStrokeCanvas();
    this.stroke = null;
  }

  clearStrokeCanvas() {
    const c = this.strokeCanvas, ctx = c.getContext('2d');
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.restore();
  }

  endStroke() {
    const S = this.stroke;
    if (!S) return;
    this.stroke = null;
    clearInterval(S.sprayTimer);
    const tool = this.state.tool;
    if (!['sticker', 'airbrush', 'watercolor', 'fabric'].includes(tool) && (S.lastMid.x !== S.last.x || S.lastMid.y !== S.last.y)) {
      // finish the tail of the curve so outlines close where the pen lifted
      const g = S.target;
      this.mirrored((m) => {
        g.strokeStyle = S.style; g.lineWidth = S.width; g.lineCap = 'round';
        g.beginPath(); g.moveTo(m.x(S.lastMid.x), m.y(S.lastMid.y)); g.lineTo(m.x(S.last.x), m.y(S.last.y)); g.stroke();
      });
    }
    S.target.restore();
    const lctx = S.layer.getContext('2d');
    if (!S.direct) {
      lctx.save();
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.globalAlpha = S.st.alpha;
      lctx.globalCompositeOperation = S.st.mode;
      lctx.drawImage(this.strokeCanvas, 0, 0);
      lctx.restore();
      this.clearStrokeCanvas();
    }
    this.pushUndo(S.layer, S.before, S.bbox);
  }

  // Store only the changed rectangle of the layer, before and after.
  pushUndo(layer, before, bbox) {
    const d = this.dpr, W = layer.width, H = layer.height;
    let x0 = 0, y0 = 0, x1 = W, y1 = H;
    if (bbox) {
      x0 = Math.max(0, Math.floor((bbox.x0 - 4) * d)); y0 = Math.max(0, Math.floor((bbox.y0 - 4) * d));
      x1 = Math.min(W, Math.ceil((bbox.x1 + 4) * d)); y1 = Math.min(H, Math.ceil((bbox.y1 + 4) * d));
    }
    if (x1 <= x0 || y1 <= y0) return;
    const w = x1 - x0, h = y1 - y0;
    const b = new ImageData(w, h);
    for (let row = 0; row < h; row++) {
      const src = ((y0 + row) * W + x0) * 4;
      b.data.set(before.data.subarray(src, src + w * 4), row * w * 4);
    }
    const after = layer.getContext('2d').getImageData(x0, y0, w, h);
    this.undo.push({ layer, x: x0, y: y0, before: b, after });
    if (this.undo.length > UNDO_LIMIT) this.undo.shift();
    this.redo = [];
    this.changed();
  }

  doUndo() {
    const u = this.undo.pop();
    if (!u) return;
    u.layer.getContext('2d').putImageData(u.before, u.x, u.y);
    this.redo.push(u);
    this.changed();
  }

  doRedo() {
    const u = this.redo.pop();
    if (!u) return;
    u.layer.getContext('2d').putImageData(u.after, u.x, u.y);
    this.undo.push(u);
    this.changed();
  }

  // Draw a style outline onto the garment layer of the current view, as one undo step.
  applyTemplate(opt) {
    const layer = this.layers[this.state.view].garment, ctx = layer.getContext('2d');
    if (this.state.hidden.garment) this.set({ hidden: { ...this.state.hidden, garment: false } });
    const before = ctx.getImageData(0, 0, layer.width, layer.height);
    drawTemplate(ctx, formGeometry(this.body), opt, this.state.view);
    this.pushUndo(layer, before, null);
  }

  // Put a picture (her own croquis, a photo) on the base layer of this side, fitted inside the page.
  async importRef(blob) {
    const bmp = await createImageBitmap(blob);
    const layer = this.layers[this.state.view].ref, ctx = layer.getContext('2d');
    const before = ctx.getImageData(0, 0, layer.width, layer.height);
    const k = Math.min(DOC_W / bmp.width, DOC_H / bmp.height);
    const w = bmp.width * k, h = bmp.height * k;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, layer.width, layer.height); ctx.restore();
    ctx.drawImage(bmp, (DOC_W - w) / 2, (DOC_H - h) / 2, w, h);
    bmp.close && bmp.close();
    this.pushUndo(layer, before, null);
  }

  clearLayer() {
    const layer = this.activeCanvas(), ctx = layer.getContext('2d');
    const before = ctx.getImageData(0, 0, layer.width, layer.height);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, layer.width, layer.height); ctx.restore();
    this.pushUndo(layer, before, null);
  }

  // ---------- fill ----------
  floodFill(p, layer, before, out = null) {
    const d = this.dpr, W = layer.width, H = layer.height, N = W * H;
    const sx = Math.floor(p.x * d), sy = Math.floor(p.y * d);
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
    const px = new Uint32Array(before.data.buffer);
    const target = px[sy * W + sx];
    const tr = target & 255, tg = (target >> 8) & 255, tb = (target >> 16) & 255, ta = target >>> 24;
    const empty = ta < 40;
    const gap = empty ? Math.round(2.5 * d) : 0;
    // clicking an old fill painted on the line layer (designs from before): recolour it in place
    if (!empty) out = null;

    // Pixels the fill may not enter. On empty paper, lines are thickened so small gaps still close.
    let blocked = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const v = px[i];
      if (empty) blocked[i] = (v >>> 24) >= 110 ? 1 : 0;
      else blocked[i] = Math.abs((v & 255) - tr) + Math.abs(((v >> 8) & 255) - tg) + Math.abs(((v >> 16) & 255) - tb) + Math.abs((v >>> 24) - ta) < 90 ? 0 : 1;
    }
    const dilate = (src, passes) => {
      for (let k = 0; k < passes; k++) {
        const out = new Uint8Array(src);
        for (let y = 0; y < H; y++) {
          const row = y * W;
          for (let x = 0; x < W; x++) {
            const i = row + x;
            if (src[i]) continue;
            if ((x > 0 && src[i - 1]) || (x < W - 1 && src[i + 1]) || (y > 0 && src[i - W]) || (y < H - 1 && src[i + W])) out[i] = 1;
          }
        }
        src = out;
      }
      return src;
    };
    if (gap) blocked = dilate(blocked, gap);
    if (blocked[sy * W + sx]) {
      this.dispatchEvent(new CustomEvent('notice', { detail: '點在線上了，請點在要填色的區域裡面。' }));
      return;
    }

    const mask = new Uint8Array(N);
    const stack = [sx, sy];
    let count = 0;
    const open = (i) => !mask[i] && !blocked[i];
    while (stack.length) {
      const y = stack.pop(); let x = stack.pop();
      let i = y * W + x;
      while (x >= 0 && open(i)) { x--; i--; }
      x++; i++;
      let up = false, down = false;
      while (x < W && open(i)) {
        mask[i] = 1; count++;
        if (y > 0) { if (open(i - W)) { if (!up) { stack.push(x, y - 1); up = true; } } else up = false; }
        if (y < H - 1) { if (open(i + W)) { if (!down) { stack.push(x, y + 1); down = true; } } else down = false; }
        x++; i++;
      }
    }
    if (!count) return;
    // spread back over the thickened border so the fill tucks under the outline
    const grown = dilate(mask, gap + 2);

    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    const mimg = new ImageData(W, H);
    const m32 = new Uint32Array(mimg.data.buffer);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (grown[y * W + x]) {
          m32[y * W + x] = 0xff000000;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    }
    const mc = document.createElement('canvas'); mc.width = W; mc.height = H;
    mc.getContext('2d').putImageData(mimg, 0, 0);
    const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
    const t = tmp.getContext('2d');
    t.drawImage(mc, 0, 0);
    t.globalCompositeOperation = 'source-in';
    t.setTransform(d, 0, 0, d, 0, 0);
    t.fillStyle = this.paintStyle(t);
    t.fillRect(0, 0, DOC_W, DOC_H);
    const dest = out || layer;
    const lctx = dest.getContext('2d');
    const tBefore = out ? lctx.getImageData(0, 0, W, H) : before;
    lctx.save();
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    if (out) {
      // replace: a region holds one fabric or colour, filling again swaps it instead of stacking
      lctx.globalCompositeOperation = 'destination-out';
      lctx.drawImage(mc, 0, 0);
      lctx.globalCompositeOperation = 'source-over';
    } else {
      lctx.globalCompositeOperation = empty ? 'destination-over' : 'source-over';
    }
    lctx.globalAlpha = this.state.opacity / 100;
    lctx.drawImage(tmp, 0, 0);
    lctx.restore();
    this.pushUndo(dest, tBefore, { x0: x0 / d, y0: y0 / d, x1: (x1 + 1) / d, y1: (y1 + 1) / d });
    if (empty && count > N * 0.6) {
      this.dispatchEvent(new CustomEvent('notice', { detail: '整張都填滿了，可能是線沒接起來。按「復原」，把缺口補起來再試一次。' }));
    }
  }

  // ---------- colour picking & export ----------
  pick(p) {
    const c = document.createElement('canvas'); c.width = c.height = 1;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 1, 1);
    const sx = p.x * this.dpr, sy = p.y * this.dpr;
    for (const src of this.visibleCanvases()) g.drawImage(src, sx, sy, 1, 1, 0, 0, 1, 1);
    const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
    this.dispatchEvent(new CustomEvent('picked', { detail: rgbToHex({ r, g: gg, b }) }));
  }

  visibleCanvases(view = this.state.view, withForm = this.state.showForm) {
    const list = withForm ? [this.formCanvas] : [];
    for (const l of LAYERS) if (!this.state.hidden[l]) list.push(this.layers[view][l]);
    return list;
  }

  // A finished picture of one side, with the form drawn plainly (no guides).
  composite(view = this.state.view, { scale = 1, background = '#FFFEFC', form = true } = {}) {
    const c = document.createElement('canvas');
    c.width = Math.round(DOC_W * this.dpr * scale); c.height = Math.round(DOC_H * this.dpr * scale);
    const g = c.getContext('2d');
    if (background) { g.fillStyle = background; g.fillRect(0, 0, c.width, c.height); }
    if (form) {
      g.save(); g.scale(this.dpr * scale, this.dpr * scale);
      drawForm(g, formGeometry(this.body), { view, guides: false });
      g.restore();
    }
    for (const l of LAYERS) {
      if (this.state.hidden[l]) continue;
      g.globalAlpha = this.alphaOf(l);
      g.drawImage(this.layers[view][l], 0, 0, c.width, c.height);
    }
    g.globalAlpha = 1;
    return c;
  }

  // ---------- load / save ----------
  async loadLayers(images) {
    for (const v of VIEWS) for (const l of LAYERS) {
      const c = this.layers[v][l], ctx = c.getContext('2d');
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
      const blob = images && images[v] && images[v][l];
      if (blob) {
        const bmp = await createImageBitmap(blob);
        ctx.drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close && bmp.close();
      }
      ctx.restore();
    }
    this.undo = []; this.redo = [];
  }

  async exportLayers() {
    const out = {};
    for (const v of VIEWS) {
      out[v] = {};
      for (const l of LAYERS) out[v][l] = await new Promise((r) => this.layers[v][l].toBlob(r, 'image/png'));
    }
    return out;
  }
}
