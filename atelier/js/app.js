import { Studio, TOOLS, LAYERS, DEFAULT_ALPHA } from './studio.js';
import { FABRICS, fabricPattern, fabricTile } from './fabrics.js';
import { STICKERS, drawSticker } from './stickers.js';
import { GENDERS, BUILDS, ADJUSTS, defaultBody, DOC_W, DOC_H, formGeometry, drawForm } from './form.js';
import { TEMPLATE_PARTS, defaultTemplate, drawTemplate } from './templates.js';
import { BASIC_COLORS, harmonies, hexToHsv, hsvToHex, hsvToRgb } from './color.js';
import { listDesigns, getDesign, putDesign, deleteDesign, newId, askPersistence } from './store.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids) n.append(k);
  return n;
};

const ICONS = {
  pencil: '<path d="M4 20l4-1L19 8l-3-3L5 16l-1 4z"/><path d="M14 7l3 3"/>',
  marker: '<path d="M7 17l-3 4 5-2"/><path d="M7 17l2 2 11-11-4-4L5 15z"/>',
  watercolor: '<path d="M20 3l-9 9"/><path d="M11 12c-3-1-6 1-6 4 0 2-1 3-2 4 4 0 9-1 9-5"/>',
  airbrush: '<rect x="9" y="10" width="8" height="11" rx="2"/><path d="M11 10V7h4v3"/><path d="M4 5h.01M6 8h.01M3 9h.01M6 3h.01"/>',
  fabric: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 10h16M4 15h16M10 4v16M15 4v16"/>',
  fill: '<path d="M4 11l7-7 7 7-7 7z"/><path d="M4 11h14"/><path d="M20 15c0 2 1 3 1 4a1.5 1.5 0 0 1-3 0c0-1 1-2 2-4z"/>',
  eraser: '<path d="M4 16l9-9 6 6-7 7H8z"/><path d="M10 20h10"/>',
  sticker: '<path d="M12 12L4 7v10z"/><path d="M12 12l8-5v10z"/><circle cx="12" cy="12" r="2"/>',
  eyedropper: '<path d="M14 4l6 6"/><path d="M17 3l4 4-3 3-4-4z"/><path d="M14 7L5 16v3h3l9-9"/>',
};

const studio = new Studio($('#viewport'));
let current = null; // design record (without layer blobs)
let dirty = false, saveTimer = null, saving = null;

// ---------- persistence ----------
const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('doudou.' + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('doudou.' + k, JSON.stringify(v)); } catch {} },
};

function markDirty() {
  if (!current) return;
  dirty = true;
  $('#saveState').textContent = '尚未儲存';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 1500);
}

async function save() {
  clearTimeout(saveTimer);
  if (!current || !dirty) return saving;
  if (saving) { await saving; return save(); }
  dirty = false;
  $('#saveState').textContent = '儲存中…';
  saving = (async () => {
    const layers = await studio.exportLayers();
    const thumb = await new Promise((r) => studio.composite('front', { scale: 0.3 }).toBlob(r, 'image/jpeg', 0.85));
    current.updated = Date.now();
    const { layerAlpha, hidden, showForm, axis } = studio.state;
    await putDesign({ ...current, body: studio.body, layers, thumb, layerAlpha, hidden, showForm, axis });
    $('#saveState').textContent = '已儲存';
  })().catch((err) => {
    console.error(err);
    dirty = true;
    $('#saveState').textContent = '儲存失敗，稍後再試';
  }).finally(() => { saving = null; });
  return saving;
}

studio.addEventListener('change', () => { markDirty(); updateUndo(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

// ---------- screens ----------
const APP_VERSION = '1.5';
$('#appVersion').textContent = '版本 ' + APP_VERSION;
function show(id) {
  if (id === 'gallery' && typeof updateReady !== 'undefined' && updateReady) { location.reload(); return; }
  for (const s of $$('.screen')) s.hidden = s.id !== id;
  if (id === 'studio') requestAnimationFrame(() => studio.fit());
}

async function openDesign(id, { showStudio = true } = {}) {
  const rec = await getDesign(id);
  if (!rec) return;
  current = { id: rec.id, name: rec.name, created: rec.created, updated: rec.updated };
  studio.body = rec.body || defaultBody();
  await studio.loadLayers(rec.layers);
  studio.set({
    view: 'front',
    layerAlpha: { ...DEFAULT_ALPHA, ...(rec.layerAlpha || {}) },
    hidden: Object.fromEntries(LAYERS.map((l) => [l, !!(rec.hidden && rec.hidden[l])])),
    showForm: rec.showForm ?? LS.get('showForm', true),
    layer: rec.layerAlpha ? studio.state.layer : 'garment',
    axis: rec.axis || { x: DOC_W / 2, y: DOC_H / 2 },
  });
  dirty = false;
  $('#designName').value = rec.name;
  $('#saveState').textContent = '已儲存';
  renderBodyPane();
  updateUndo();
  if (showStudio) show('studio');
}

async function createDesign() {
  const all = await listDesigns();
  const rec = { id: newId(), name: `我的設計 ${all.length + 1}`, created: Date.now(), updated: Date.now(), body: defaultBody(), layers: null, thumb: null };
  await putDesign(rec);
  await openDesign(rec.id);
}

let thumbUrls = [];
async function renderGallery() {
  thumbUrls.forEach((u) => URL.revokeObjectURL(u)); thumbUrls = [];
  const cards = $('#cards');
  cards.replaceChildren();
  const add = el('button', { className: 'new-card' });
  add.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>開始新設計</span>';
  add.onclick = createDesign;
  cards.append(add);
  for (const d of await listDesigns()) {
    const card = el('article', { className: 'card' });
    const open = el('button', { className: 'link-btn', style: 'padding:0', ariaLabel: `打開「${d.name}」` });
    const img = el('img', { className: 'thumb', alt: '' });
    if (d.thumb) { const u = URL.createObjectURL(d.thumb); thumbUrls.push(u); img.src = u; }
    open.append(img);
    open.onclick = () => openDesign(d.id);
    const date = new Date(d.updated);
    const meta = el('div', { className: 'meta' },
      el('strong', { textContent: d.name }),
      el('span', { textContent: `${date.getMonth() + 1}/${date.getDate()} 更新` }));
    const acts = el('div', { className: 'card-actions' });
    const sr = el('button', { className: 'btn small', textContent: '展示間' });
    sr.onclick = async () => { await openDesign(d.id, { showStudio: false }); openShowroom('gallery'); };
    const dup = el('button', { className: 'btn small', textContent: '複製' });
    dup.onclick = async () => {
      const full = await getDesign(d.id);
      await putDesign({ ...full, id: newId(), name: full.name + ' 副本', created: Date.now(), updated: Date.now() });
      renderGallery();
    };
    const del = el('button', { className: 'btn small danger', textContent: '刪除' });
    del.onclick = async () => {
      if (!confirm(`確定要刪除「${d.name}」嗎？刪除後就找不回來了。`)) return;
      await deleteDesign(d.id); renderGallery();
    };
    acts.append(sr, dup, del);
    meta.append(acts);
    card.append(open, meta);
    cards.append(card);
  }
}

$('#backBtn').onclick = async () => { await save(); current = null; await renderGallery(); show('gallery'); };
$('#designName').addEventListener('input', (e) => { if (current) { current.name = e.target.value.trim() || '未命名'; markDirty(); } });

// ---------- toolbar ----------
const toolbar = $('#toolbar');
for (const [id, t] of Object.entries(TOOLS)) {
  const b = el('button', { className: 'tool', type: 'button' });
  b.dataset.tool = id;
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg><span>${t.name}</span>`;
  b.onclick = () => setTool(id);
  toolbar.append(b);
}
// Each tool remembers its own size, so a fine pencil stays fine after using a big brush.
const SIZE_DEFAULTS = { pencil: 4, marker: 8, watercolor: 14, airbrush: 12, fabric: 14, eraser: 10, sticker: 10 };
const toolSizes = { ...SIZE_DEFAULTS, ...LS.get('toolSizes', {}) };
function sizeFor(id) { return toolSizes[id] ?? 8; }
let prevTool = 'pencil';
function setTool(id) {
  if (id === 'eyedropper' && studio.state.tool !== 'eyedropper') prevTool = studio.state.tool;
  if (id === 'sticker' && studio.state.layer !== 'accessory') studio.set({ layer: 'accessory' }), toast('裝飾會貼在「配件」圖層');
  else if (id === 'fabric' || id === 'fill') studio.set({ layer: 'fabric' });
  else if (['pencil', 'marker', 'watercolor', 'airbrush'].includes(id)
    && ((studio.state.tool === 'sticker' && studio.state.layer === 'accessory') || studio.state.layer === 'fabric')) studio.set({ layer: 'garment' });
  studio.set({ tool: id, size: sizeFor(id) });
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}
studio.addEventListener('notice', (e) => toast(e.detail));

function syncUI() {
  const s = studio.state;
  for (const b of $$('.tool')) b.classList.toggle('on', b.dataset.tool === s.tool);
  $('#tip').innerHTML = `<b>${TOOLS[s.tool].name}</b>：${TOOLS[s.tool].tip}`;
  $('#fillSeg').hidden = s.tool !== 'fill';
  for (const b of $$('#fillSeg button')) b.classList.toggle('on', b.dataset.fill === s.fillSource);
  for (const b of $$('#viewSeg button')) b.classList.toggle('on', b.dataset.view === s.view);
  const sym = s.symmetry === true ? 'x' : s.symmetry || '';
  for (const b of $$('#symSeg button')) b.classList.toggle('on', b.dataset.sym === sym);
  $('#centerAxis').hidden = !sym;
  $('#guides').checked = s.guides;
  $('#showForm').checked = s.showForm;
  $('#formToggle').classList.toggle('on', s.showForm);
  $('#formToggle').setAttribute('aria-pressed', String(s.showForm));
  $('#size').value = s.size; $('#sizeOut').textContent = s.size;
  for (const f of $$('#fabricGrid .fabric')) f.classList.toggle('on', f.dataset.id === s.fabric);
  for (const f of $$('#stickerGrid .fabric')) f.classList.toggle('on', f.dataset.id === s.sticker);
  renderLayers();
  renderBrushPreview();
}
studio.addEventListener('state', syncUI);

function renderBrushPreview() {
  const s = studio.state, box = $('#currentSwatch');
  const usesFabric = s.tool === 'fabric' || (s.tool === 'fill' && s.fillSource === 'fabric');
  if (usesFabric) {
    const c = el('canvas', { width: 116, height: 116 });
    const g = c.getContext('2d'); g.scale(2, 2);
    g.fillStyle = '#F2EEE8'; g.fillRect(0, 0, 58, 58);
    g.fillStyle = fabricPattern(g, s.fabric, s.color, 4); g.fillRect(0, 0, 58, 58);
    box.style.background = `url(${c.toDataURL()}) center / cover`;
  } else {
    box.style.background = s.color;
  }
}

$('#size').oninput = (e) => {
  const v = +e.target.value;
  toolSizes[studio.state.tool] = v; LS.set('toolSizes', toolSizes);
  studio.set({ size: v });
};
$('#opacity').oninput = (e) => { studio.set({ opacity: +e.target.value }); $('#opOut').textContent = e.target.value + '%'; };
for (const b of $$('#symSeg button')) {
  b.onclick = () => {
    studio.set({ symmetry: b.dataset.sym });
    LS.set('symmetry', b.dataset.sym);
    if (b.dataset.sym) toast('拖曳定位線上的小圓點可以移動定位線');
  };
}
$('#centerAxis').onclick = () => { studio.set({ axis: { x: DOC_W / 2, y: DOC_H / 2 } }); markDirty(); };
for (const b of $$('#fillSeg button')) b.onclick = () => studio.set({ fillSource: b.dataset.fill });
for (const b of $$('#viewSeg button')) b.onclick = () => studio.set({ view: b.dataset.view });
$('#fitBtn').onclick = () => studio.fit();
$('#undoBtn').onclick = () => studio.doUndo();
$('#redoBtn').onclick = () => studio.doRedo();
function updateUndo() {
  $('#undoBtn').disabled = !studio.undo.length;
  $('#redoBtn').disabled = !studio.redo.length;
}
document.addEventListener('keydown', (e) => {
  if ($('#studio').hidden || e.target.matches('input[type=text], input:not([type])')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? studio.doRedo() : studio.doUndo(); }
});

// ---------- tabs ----------
for (const t of $$('.tabs button')) {
  t.onclick = () => {
    for (const x of $$('.tabs button')) x.classList.toggle('on', x === t);
    for (const p of $$('[data-pane]')) p.hidden = p.dataset.pane !== t.dataset.tab;
    if (t.dataset.tab === 'style') renderStylePreview();
  };
}

// ---------- colour ----------
const pad = $('#svPad');
let hsv = hexToHsv(studio.state.color);
let recent = LS.get('recent', []);
let palette = LS.get('palette', []);
let recentTimer;

function drawPad() {
  const g = pad.getContext('2d'), W = pad.width, H = pad.height;
  const hue = hsvToRgb({ h: hsv.h, s: 1, v: 1 });
  g.fillStyle = `rgb(${hue.r},${hue.g},${hue.b})`; g.fillRect(0, 0, W, H);
  const wg = g.createLinearGradient(0, 0, W, 0); wg.addColorStop(0, '#fff'); wg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = wg; g.fillRect(0, 0, W, H);
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(1, '#000');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const x = hsv.s * W, y = (1 - hsv.v) * H;
  g.lineWidth = 5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2; g.strokeStyle = '#1E1B18'; g.beginPath(); g.arc(x, y, 17, 0, Math.PI * 2); g.stroke();
}

function setColor(hex, fromPicker = false) {
  hex = hex.toUpperCase();
  if (!fromPicker) hsv = hexToHsv(hex);
  studio.set({ color: hex });
  $('#hue').value = Math.round(hsv.h);
  $('#hexOut').textContent = hex;
  $('#chipBig').style.background = hex;
  drawPad();
  for (const s of $$('.swatch')) s.classList.toggle('on', s.dataset.c === hex);
  renderHarmonies();
  clearTimeout(fabricTimer); fabricTimer = setTimeout(renderFabricGrid, 120);
  clearTimeout(recentTimer);
  recentTimer = setTimeout(() => {
    recent = [hex, ...recent.filter((c) => c !== hex)].slice(0, 12);
    LS.set('recent', recent); renderSwatches('#recentColors', recent, '畫過的顏色會出現在這裡');
  }, 900);
}

function padPick(e) {
  const r = pad.getBoundingClientRect();
  hsv.s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  hsv.v = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
  setColor(hsvToHex(hsv), true);
}
pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); padPick(e); });
pad.addEventListener('pointermove', (e) => { if (e.buttons || e.pressure > 0) padPick(e); });
$('#hue').oninput = (e) => { hsv.h = +e.target.value; if (hsv.s < 0.05) hsv.s = 0.7; if (hsv.v < 0.05) hsv.v = 0.8; setColor(hsvToHex(hsv), true); };

function renderSwatches(sel, colors, emptyText) {
  const box = $(sel);
  box.replaceChildren();
  if (!colors.length) { box.append(el('span', { className: 'empty', textContent: emptyText })); return; }
  for (const c of colors) {
    const b = el('button', { className: 'swatch', ariaLabel: c });
    b.dataset.c = c; b.style.background = c;
    b.classList.toggle('on', c === studio.state.color);
    b.onclick = () => setColor(c);
    box.append(b);
  }
}

function renderHarmonies() {
  const box = $('#harmonies');
  box.replaceChildren();
  for (const h of harmonies(studio.state.color)) {
    const row = el('div', { className: 'row' });
    for (const c of h.colors) {
      const b = el('button', { ariaLabel: c, title: c }); b.style.background = c;
      b.onclick = () => setColor(c);
      row.append(b);
    }
    box.append(el('div', { className: 'harmony', title: h.note }, el('span', { className: 'name', textContent: h.name }), row));
  }
}

$('#saveColorBtn').onclick = () => {
  const c = studio.state.color;
  palette = [c, ...palette.filter((x) => x !== c)].slice(0, 24);
  LS.set('palette', palette); renderSwatches('#myPalette', palette, '按「＋存色票」把喜歡的顏色存起來');
  toast('已存進我的色票');
};
$('#clearPalette').onclick = () => {
  if (!palette.length || !confirm('要清除我的色票嗎？')) return;
  palette = []; LS.set('palette', palette); renderSwatches('#myPalette', palette, '按「＋存色票」把喜歡的顏色存起來');
};
$('#eyedropBtn').onclick = () => setTool('eyedropper');
studio.addEventListener('picked', (e) => { setColor(e.detail); setTool(prevTool); toast('已吸取顏色 ' + e.detail); });

// ---------- fabrics & stickers ----------
let fabricTimer;
function renderFabricGrid() {
  const grid = $('#fabricGrid');
  if (!grid.children.length) {
    for (const f of FABRICS) {
      const b = el('button', { className: 'fabric' }, el('canvas', { width: 160, height: 104 }), el('span', { textContent: f.name }));
      b.dataset.id = f.id;
      b.onclick = () => { studio.set({ fabric: f.id }); if (studio.state.tool === 'fill') studio.set({ fillSource: 'fabric' }); else setTool('fabric'); };
      grid.append(b);
    }
  }
  for (const b of grid.children) {
    const c = b.querySelector('canvas'), g = c.getContext('2d');
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.fillStyle = '#F2EEE8'; g.fillRect(0, 0, 80, 52);
    g.fillStyle = '#FFFFFF'; g.fillRect(40, 0, 40, 52); // shows off sheer fabrics
    g.fillStyle = fabricPattern(g, b.dataset.id, studio.state.color, 4); g.fillRect(0, 0, 80, 52);
  }
  syncUI();
}

function renderStickerGrid() {
  const grid = $('#stickerGrid');
  for (const s of STICKERS) {
    const c = el('canvas', { width: 160, height: 104 });
    const b = el('button', { className: 'fabric' }, c, el('span', { textContent: s.name }));
    b.dataset.id = s.id;
    b.onclick = () => { studio.set({ sticker: s.id }); setTool('sticker'); };
    grid.append(b);
  }
  paintStickers();
}
function paintStickers() {
  for (const b of $$('#stickerGrid .fabric')) {
    const c = b.querySelector('canvas'), g = c.getContext('2d');
    g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 80, 52);
    const color = studio.state.color;
    drawSticker(g, b.dataset.id, 40, 26, 18, color, 0);
  }
}

// ---------- body ----------
function renderBodyPane() {
  const b = studio.body;
  const seg = (box, items, key) => {
    box.replaceChildren();
    for (const [id, name] of items) {
      const btn = el('button', { textContent: name });
      btn.classList.toggle('on', b[key] === id);
      btn.onclick = () => { studio.setBody({ ...studio.body, [key]: id }); renderBodyPane(); };
      box.append(btn);
    }
  };
  seg($('#genderSeg'), GENDERS, 'gender');
  seg($('#buildSeg'), BUILDS, 'build');
  const adj = $('#adjusts');
  adj.replaceChildren();
  for (const [id, name] of ADJUSTS) {
    const v = (b.adj && b.adj[id]) ?? 100;
    const out = el('output', { textContent: v + '%' });
    const input = el('input', { type: 'range', min: 70, max: 150, value: v });
    input.oninput = () => {
      out.textContent = input.value + '%';
      studio.setBody({ ...studio.body, adj: { ...studio.body.adj, [id]: +input.value } });
    };
    adj.append(el('label', {}, name + ' ', out, input));
  }
}
$('#resetBody').onclick = () => { studio.setBody({ ...studio.body, adj: defaultBody().adj }); renderBodyPane(); };
$('#showForm').onchange = (e) => { studio.set({ showForm: e.target.checked }); LS.set('showForm', e.target.checked); };
$('#formToggle').onclick = () => {
  const on = !studio.state.showForm;
  studio.set({ showForm: on }); LS.set('showForm', on);
  toast(on ? '人台出現了' : '人台收起來了，可以在白紙上自由畫');
};

// ---------- style starters ----------
let styleOpt = { ...defaultTemplate(), ...LS.get('styleOpt', {}) };
function renderStyleParts() {
  const box = $('#styleParts');
  box.replaceChildren();
  for (const [key, label, opts] of TEMPLATE_PARTS) {
    const chips = el('div', { className: 'chips' });
    for (const [id, name] of opts) {
      const b = el('button', { type: 'button', textContent: name });
      b.classList.toggle('on', styleOpt[key] === id);
      const noTop = styleOpt.top === 'none';
      if ((key === 'neck' && (noTop || styleOpt.top === 'corset' || styleOpt.top === 'jacket'))
        || (key === 'sleeve' && (noTop || styleOpt.top === 'corset'))
        || (key === 'length' && styleOpt.bottom === 'none')) b.disabled = true;
      b.onclick = () => { styleOpt = { ...styleOpt, [key]: id }; LS.set('styleOpt', styleOpt); renderStyleParts(); };
      chips.append(b);
    }
    box.append(el('div', { className: 'part-group' }, el('h4', { textContent: label }), chips));
  }
  renderStylePreview();
}
function renderStylePreview() {
  const c = $('#stylePreview'), g = c.getContext('2d');
  const geo = formGeometry(studio.body);
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
  // frame the torso and legs region of the document
  const top = geo.y0 - 50, bottom = 960, h = bottom - top, k = c.height / h;
  g.setTransform(k, 0, 0, k, c.width / 2 - DOC_W / 2 * k, -top * k);
  drawForm(g, geo, { view: studio.state.view, guides: false });
  drawTemplate(g, geo, styleOpt, studio.state.view, { width: 2.4 });
}
$('#applyStyle').onclick = () => {
  if (styleOpt.top === 'none' && styleOpt.bottom === 'none') { toast('先選上身或下身喔'); return; }
  if (studio.state.layer !== 'garment') studio.set({ layer: 'garment' });
  studio.applyTemplate(styleOpt);
  setTool('fill');
  toast('線稿畫好了！用填色桶點一下就能上色，不喜歡可以按復原');
};

let lastPreviewKey = '';
function maybePreview() {
  if ($('[data-pane="style"]').hidden) return;
  const key = JSON.stringify([studio.body, studio.state.view, styleOpt]);
  if (key !== lastPreviewKey) { lastPreviewKey = key; renderStylePreview(); }
}
studio.addEventListener('state', maybePreview);
studio.addEventListener('change', maybePreview);
$('#guides').onchange = (e) => studio.set({ guides: e.target.checked });

// ---------- layers ----------
const EYE = '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.3 6.3C3.6 8.2 2 12 2 12s4 7 10 7a9.7 9.7 0 0 0 4.2-.9"/></svg>';
const LAYER_NAMES = { accessory: '配件（裝飾、貼紙）', garment: '衣服線條', fabric: '布料、填色', sketch: '草稿', ref: '底圖' };
const layerRows = {};
function buildLayers() {
  const box = $('#layerList');
  for (const id of [...LAYERS].reverse()) {
    const row = el('div', { className: 'layer' });
    const pick = el('button', { className: 'pick', textContent: LAYER_NAMES[id] });
    pick.onclick = () => studio.set({ layer: id });
    const eye = el('button', { className: 'icon-btn' });
    eye.onclick = () => { const h = studio.state.hidden; studio.set({ hidden: { ...h, [id]: !h[id] } }); markDirty(); };
    const out = el('output');
    const range = el('input', { type: 'range', min: 0, max: 100, step: 5, ariaLabel: LAYER_NAMES[id] + '的透明度' });
    range.oninput = () => { studio.set({ layerAlpha: { ...studio.state.layerAlpha, [id]: +range.value } }); markDirty(); };
    const top = el('div', { className: 'layer-top' }, pick);
    if (id === 'ref') {
      const imp = el('button', { className: 'btn small', textContent: '匯入圖片' });
      imp.onclick = () => $('#refFile').click();
      top.append(imp);
    }
    top.append(eye);
    row.append(top, el('label', { className: 'layer-alpha' }, '不透明度 ', out, range));
    box.append(row);
    layerRows[id] = { row, eye, out, range };
  }
}
function renderLayers() {
  const s = studio.state;
  for (const id of LAYERS) {
    const r = layerRows[id];
    if (!r) continue;
    r.row.classList.toggle('on', s.layer === id);
    r.row.classList.toggle('off', !!s.hidden[id]);
    r.eye.innerHTML = s.hidden[id] ? EYE_OFF : EYE;
    r.eye.setAttribute('aria-label', s.hidden[id] ? '顯示這一層' : '隱藏這一層');
    const v = s.layerAlpha[id] ?? 100;
    if (document.activeElement !== r.range) r.range.value = v;
    r.out.textContent = v + '%';
  }
}
buildLayers();

// Import her own figure drawing (or any picture) as the base layer, to trace over.
for (const b of $$('.import-ref')) b.onclick = () => $('#refFile').click();
$('#refFile').onchange = async (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    await studio.importRef(f);
  } catch (err) {
    console.error(err); toast('這張圖片打不開，換一張試試'); return;
  }
  const a = studio.state.layerAlpha;
  studio.set({
    showForm: false,
    hidden: { ...studio.state.hidden, ref: false },
    layerAlpha: { ...a, ref: a.ref >= 90 ? 40 : a.ref },
    layer: 'garment',
  });
  if (studio.state.tool === 'sticker' || studio.state.tool === 'fill') setTool('pencil');
  markDirty();
  toast('底圖放好了！在「圖層」可以調它的透明度，畫的線會在「衣服」這一層');
};
$('#clearLayer').onclick = () => {
  const name = studio.state.layer === 'garment' ? '衣服' : '配件';
  if (confirm(`要清除「${name}」這一層嗎？（之後還可以按復原）`)) studio.clearLayer();
};

// ---------- export ----------
async function shareOrDownload(canvas, filename) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = el('a', { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
$('#exportBtn').onclick = () => {
  const v = studio.state.view;
  shareOrDownload(studio.composite(v), `${current ? current.name : '設計'}-${v === 'front' ? '正面' : '背面'}.png`);
};

// ---------- showroom ----------
const BACKDROPS = [['boutique', '精品店'], ['salon', '古典沙龍'], ['garden', '花園'], ['studio', '攝影棚']];
let srBg = LS.get('showroomBg', 'boutique'), srView = 'front', srFrom = 'studio';

function drawBackdrop(g, W, H, id) {
  const floorY = H * 0.8;
  if (id === 'boutique') {
    const w = g.createLinearGradient(0, 0, 0, floorY); w.addColorStop(0, '#F1E9DE'); w.addColorStop(1, '#E2D4C2');
    g.fillStyle = w; g.fillRect(0, 0, W, floorY);
    g.strokeStyle = '#D3C2AB'; g.lineWidth = 4;
    for (const x of [0.08, 0.38, 0.68]) {
      g.beginPath(); g.roundRect(W * x, H * 0.12, W * 0.24, floorY - H * 0.2, [W * 0.12, W * 0.12, 0, 0]); g.stroke();
    }
    const f = g.createLinearGradient(0, floorY, 0, H); f.addColorStop(0, '#CDB89C'); f.addColorStop(1, '#AF977A');
    g.fillStyle = f; g.fillRect(0, floorY, W, H - floorY);
  } else if (id === 'salon') {
    g.fillStyle = '#8FA287'; g.fillRect(0, 0, W, floorY);
    g.fillStyle = '#839779';
    for (let x = 0; x < W; x += 80) g.fillRect(x, 0, 36, H * 0.6);
    const wood = g.createLinearGradient(0, H * 0.6, 0, floorY); wood.addColorStop(0, '#9A7250'); wood.addColorStop(1, '#7A5638');
    g.fillStyle = wood; g.fillRect(0, H * 0.6, W, floorY - H * 0.6);
    g.strokeStyle = '#6B4A32'; g.lineWidth = 4;
    for (let x = 30; x < W; x += 240) g.strokeRect(x, H * 0.63, 200, floorY - H * 0.66);
    g.fillStyle = '#6B4A32'; g.fillRect(0, floorY, W, H - floorY);
    g.fillStyle = 'rgba(142,36,72,0.55)'; g.beginPath(); g.ellipse(W / 2, H * 0.92, W * 0.32, H * 0.06, 0, 0, Math.PI * 2); g.fill();
  } else if (id === 'garden') {
    const sky = g.createLinearGradient(0, 0, 0, H * 0.7); sky.addColorStop(0, '#BFDDF2'); sky.addColorStop(1, '#F6EEDF');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = '#B7D3A0'; g.beginPath(); g.ellipse(W * 0.2, H * 0.72, W * 0.4, H * 0.14, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#A3C68B'; g.beginPath(); g.ellipse(W * 0.8, H * 0.74, W * 0.45, H * 0.16, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#9CC07F'; g.fillRect(0, floorY - H * 0.04, W, H);
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const cols = ['#F2C9D3', '#FFFFFF', '#F1D27A', '#E7A3B6'];
    for (let i = 0; i < 160; i++) {
      g.fillStyle = cols[i % 4];
      g.beginPath(); g.arc(rnd() * W, floorY - H * 0.03 + rnd() * H * 0.25, 3 + rnd() * 4, 0, Math.PI * 2); g.fill();
    }
  } else {
    const r = g.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, W * 0.75);
    r.addColorStop(0, '#FFFFFF'); r.addColorStop(1, '#D6D0C7');
    g.fillStyle = r; g.fillRect(0, 0, W, H);
  }
  const spot = g.createRadialGradient(W / 2, H * 0.3, 0, W / 2, H * 0.3, W * 0.45);
  spot.addColorStop(0, 'rgba(255,255,255,0.35)'); spot.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = spot; g.fillRect(0, 0, W, H);
}

function renderShowroom() {
  const c = $('#showroomCanvas'), W = 1600, H = 1200;
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  drawBackdrop(g, W, H, srBg);
  const art = studio.composite(srView, { background: null });
  const h = H * 0.95, w = h * (DOC_W / DOC_H);
  g.drawImage(art, (W - w) / 2, H * 0.03, w, h);
  g.fillStyle = srBg === 'salon' ? 'rgba(255,255,255,0.92)' : 'rgba(30,27,24,0.85)';
  g.font = 'italic 44px Didot, "Bodoni 72", Georgia, serif';
  g.fillText(current ? current.name : '', 48, H - 70);
  g.font = 'italic 22px Didot, "Bodoni 72", Georgia, serif';
  g.fillText('Atelier Doudou', 50, H - 36);
  for (const b of $$('#bgSeg button')) b.classList.toggle('on', b.dataset.bg === srBg);
  for (const b of $$('#srViewSeg button')) b.classList.toggle('on', b.dataset.view === srView);
}

function openShowroom(from) {
  srFrom = from; srView = studio.state.view;
  $('#showroomName').textContent = current ? current.name : '';
  renderShowroom();
  show('showroom');
}
for (const [id, name] of BACKDROPS) {
  const b = el('button', { textContent: name }); b.dataset.bg = id;
  b.onclick = () => { srBg = id; LS.set('showroomBg', id); renderShowroom(); };
  $('#bgSeg').append(b);
}
for (const b of $$('#srViewSeg button')) b.onclick = () => { srView = b.dataset.view; renderShowroom(); };
$('#showroomBtn').onclick = async () => { await save(); openShowroom('studio'); };
$('#showroomBack').onclick = async () => {
  if (srFrom === 'studio') show('studio');
  else { current = null; await renderGallery(); show('gallery'); }
};
$('#photoBtn').onclick = () => shareOrDownload($('#showroomCanvas'), `${current ? current.name : '作品'}-展示間.png`);

// ---------- start ----------
renderSwatches('#basicColors', BASIC_COLORS, '');
renderSwatches('#recentColors', recent, '畫過的顏色會出現在這裡');
renderSwatches('#myPalette', palette, '按「＋存色票」把喜歡的顏色存起來');
renderStickerGrid();
setColor(studio.state.color);
renderFabricGrid();
renderBodyPane();
renderStyleParts();
let stickerTimer;
studio.addEventListener('state', () => { clearTimeout(stickerTimer); stickerTimer = setTimeout(paintStickers, 120); });
studio.set({ showForm: LS.get('showForm', true), size: sizeFor(studio.state.tool), symmetry: LS.get('symmetry', '') });
syncUI();
updateUndo();
askPersistence();
renderGallery().then(() => show('gallery'));

// When a new version takes over, reload: right away in the gallery, or when she goes back to it.
let updateReady = false;
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => reg.update()).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    if (!$('#gallery').hidden) location.reload();
    else { updateReady = true; toast('有新版本了，回到作品集就會更新'); }
  });
}
