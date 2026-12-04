// Color helpers: hex <-> rgb <-> hsv, tints, harmonies.

export function hexToRgb(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return ('#' + c(r) + c(g) + c(b)).toUpperCase();
}

export function rgbToHsv({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}

export function hsvToRgb({ h, s, v }) {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

export const hexToHsv = (hex) => rgbToHsv(hexToRgb(hex));
export const hsvToHex = (hsv) => rgbToHex(hsvToRgb(hsv));

// amt > 0 mixes toward white, amt < 0 toward black.
export function shade(hex, amt) {
  const { r, g, b } = hexToRgb(hex);
  const t = amt > 0 ? 255 : 0, p = Math.abs(amt);
  return rgbToHex({ r: r + (t - r) * p, g: g + (t - g) * p, b: b + (t - b) * p });
}

export function rgba(hex, a) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export const isLight = (hex) => luminance(hex) > 0.45;

function rotate(hex, deg) {
  const c = hexToHsv(hex);
  return hsvToHex({ h: (c.h + deg + 360) % 360, s: c.s, v: c.v });
}

// Colour-harmony suggestions, each a named group of swatches.
export function harmonies(hex) {
  const c = hexToHsv(hex);
  const soft = (h) => hsvToHex({ h: c.h, s: Math.max(0.08, c.s * 0.45), v: Math.min(1, c.v * 0.6 + 0.4) });
  return [
    { name: '互補色', note: '對比強烈、很搶眼', colors: [hex, rotate(hex, 180)] },
    { name: '類似色', note: '柔和、和諧', colors: [rotate(hex, -30), hex, rotate(hex, 30)] },
    { name: '三角配色', note: '活潑、繽紛', colors: [hex, rotate(hex, 120), rotate(hex, 240)] },
    { name: '同色深淺', note: '高雅、一致', colors: [shade(hex, -0.45), shade(hex, -0.2), hex, shade(hex, 0.35), soft(hex)] },
  ];
}

export const BASIC_COLORS = [
  '#1E1B18', '#FFFFFF', '#8A8075', '#E8E1D6', '#F4E4C9', '#CDB08C',
  '#8E2448', '#C0392B', '#E7A3B6', '#F2C9D3', '#E67E22', '#F1C40F',
  '#9CCBB4', '#2E7D5B', '#A9CCE3', '#2D4E86', '#1B2A49', '#7D5BA6',
];
