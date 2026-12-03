// Geometry: coordinate transforms, measurement maths, and the drawing
// primitives used both for on-screen SVG and for the saved PDF appearance.

export const TYPE_INFO = {
  rect:        { label: 'Rectangle',   subject: 'Rectangle', kind: 'rect' },
  ellipse:     { label: 'Ellipse',     subject: 'Ellipse',   kind: 'rect' },
  line:        { label: 'Line',        subject: 'Line',      kind: 'pts', n: 2 },
  arrow:       { label: 'Arrow',       subject: 'Arrow',     kind: 'pts', n: 2 },
  polyline:    { label: 'Polyline',    subject: 'Polyline',  kind: 'pts' },
  polygon:     { label: 'Polygon',     subject: 'Polygon',   kind: 'pts', closed: true },
  cloud:       { label: 'Cloud',       subject: 'Cloud',     kind: 'pts', closed: true },
  pen:         { label: 'Pen',         subject: 'Pen',       kind: 'ink' },
  highlighter: { label: 'Highlighter', subject: 'Highlighter', kind: 'ink' },
  textbox:     { label: 'Text Box',    subject: 'Text Box',  kind: 'rect' },
  callout:     { label: 'Callout',     subject: 'Callout',   kind: 'rect' },
  note:        { label: 'Note',        subject: 'Note',      kind: 'rect', fixed: true },
  highlight:   { label: 'Highlight',   subject: 'Highlight', kind: 'quads' },
  underline:   { label: 'Underline',   subject: 'Underline', kind: 'quads' },
  strikeout:   { label: 'Strikeout',   subject: 'Strikeout', kind: 'quads' },
  stamp:       { label: 'Stamp',       subject: 'Stamp',     kind: 'rect' },
  image:       { label: 'Image',       subject: 'Image',     kind: 'rect' },
  m_length:    { label: 'Length',      subject: 'Length',    kind: 'pts', n: 2, measure: true },
  m_polylength:{ label: 'Polylength',  subject: 'Polylength', kind: 'pts', measure: true },
  m_area:      { label: 'Area',        subject: 'Area',      kind: 'pts', closed: true, measure: true },
  m_perimeter: { label: 'Perimeter',   subject: 'Perimeter', kind: 'pts', closed: true, measure: true },
  m_rect:      { label: 'Rectangle Area', subject: 'Area',   kind: 'rect', measure: true },
  m_angle:     { label: 'Angle',       subject: 'Angle',     kind: 'pts', n: 3, measure: true },
  m_count:     { label: 'Count',       subject: 'Count',     kind: 'pts', measure: true },
};

export const DEFAULT_STYLES = {
  rect:        { color: '#e0201b', width: 1.5, opacity: 1, fill: null, fillOpacity: 0.25, dash: 'solid', cloud: 0 },
  ellipse:     { color: '#e0201b', width: 1.5, opacity: 1, fill: null, fillOpacity: 0.25, dash: 'solid', cloud: 0 },
  line:        { color: '#e0201b', width: 1.5, opacity: 1, dash: 'solid', headStart: 'none', headEnd: 'none' },
  arrow:       { color: '#e0201b', width: 1.5, opacity: 1, dash: 'solid', headStart: 'none', headEnd: 'closed' },
  polyline:    { color: '#e0201b', width: 1.5, opacity: 1, dash: 'solid', headStart: 'none', headEnd: 'none' },
  polygon:     { color: '#e0201b', width: 1.5, opacity: 1, fill: null, fillOpacity: 0.25, dash: 'solid', cloud: 0 },
  cloud:       { color: '#e0201b', width: 1.5, opacity: 1, fill: null, fillOpacity: 0.25, dash: 'solid', cloud: 1, cloudSize: 14 },
  pen:         { color: '#1d4ed8', width: 2, opacity: 1 },
  highlighter: { color: '#ffe100', width: 12, opacity: 0.55 },
  textbox:     { color: '#e0201b', width: 1, opacity: 1, fill: '#ffffff', fillOpacity: 1, fontSize: 12, fontColor: '#e0201b', align: 'left', bold: false, dash: 'solid' },
  callout:     { color: '#e0201b', width: 1, opacity: 1, fill: '#ffffff', fillOpacity: 1, fontSize: 12, fontColor: '#e0201b', align: 'left', bold: false, headEnd: 'closed', dash: 'solid' },
  note:        { color: '#f5c400', opacity: 1 },
  highlight:   { color: '#ffe100', opacity: 0.6 },
  underline:   { color: '#1d4ed8', opacity: 1 },
  strikeout:   { color: '#e0201b', opacity: 1 },
  stamp:       { color: '#15803d', width: 2.5, opacity: 0.9 },
  image:       { color: '#000000', width: 0, opacity: 1 },
  m_length:    { color: '#1d4ed8', width: 1, opacity: 1, fontSize: 10, dash: 'solid' },
  m_polylength:{ color: '#1d4ed8', width: 1, opacity: 1, fontSize: 10, dash: 'solid' },
  m_area:      { color: '#1d4ed8', width: 1, opacity: 1, fill: '#3b82f6', fillOpacity: 0.2, fontSize: 10, dash: 'solid' },
  m_perimeter: { color: '#7c3aed', width: 1, opacity: 1, fontSize: 10, dash: 'solid' },
  m_rect:      { color: '#1d4ed8', width: 1, opacity: 1, fill: '#3b82f6', fillOpacity: 0.2, fontSize: 10, dash: 'solid' },
  m_angle:     { color: '#0f766e', width: 1, opacity: 1, fontSize: 10, dash: 'solid' },
  m_count:     { color: '#e0201b', width: 1, opacity: 1, fontSize: 10, symbolSize: 6 },
};

export const STAMPS = [
  { text: 'APPROVED', color: '#15803d' },
  { text: 'APPROVED AS NOTED', color: '#15803d' },
  { text: 'REVIEWED', color: '#1d4ed8' },
  { text: 'REVISE AND RESUBMIT', color: '#c2410c' },
  { text: 'REJECTED', color: '#b91c1c' },
  { text: 'FOR CONSTRUCTION', color: '#15803d' },
  { text: 'NOT FOR CONSTRUCTION', color: '#b91c1c' },
  { text: 'PRELIMINARY', color: '#c2410c' },
  { text: 'FOR REVIEW', color: '#1d4ed8' },
  { text: 'AS-BUILT', color: '#7c3aed' },
  { text: 'VOID', color: '#b91c1c' },
  { text: 'DRAFT', color: '#6b7280' },
  { text: 'CONFIDENTIAL', color: '#b91c1c' },
  { text: 'COMPLETED', color: '#15803d' },
  { text: 'FIELD VERIFY', color: '#c2410c' },
];

// ---------------------------------------------------------------- matrices
export function pageMatrix(pi, z = 1) {
  const { w, h, x0, y0 } = pi;
  switch ((pi.rotate || 0) % 360) {
    case 90:  return [0, z, z, 0, -z * y0, -z * x0];
    case 180: return [-z, 0, 0, z, z * (w + x0), -z * y0];
    case 270: return [0, -z, -z, 0, z * (y0 + h), z * (w + x0)];
    default:  return [z, 0, 0, -z, -z * x0, z * (y0 + h)];
  }
}
export function invert(m) {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}
export function mul(m1, m2) { // m1 applied first, then m2
  const [a, b, c, d, e, f] = m1, [A, B, C, D, E, F] = m2;
  return [a * A + b * C, a * B + b * D, c * A + d * C, c * B + d * D, e * A + f * C + E, e * B + f * D + F];
}
export const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export const dispSize = (pi) => ((pi.rotate || 0) % 180 ? [pi.h, pi.w] : [pi.w, pi.h]);
export function toDisp(pi, z, x, y) { return ap(pageMatrix(pi, z), x, y); }
export function toUser(pi, z, X, Y) { return ap(invert(pageMatrix(pi, z)), X, Y); }
export function userRectToDisp(pi, z, r) {
  const m = pageMatrix(pi, z);
  const a = ap(m, r[0], r[1]), b = ap(m, r[2], r[3]);
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
}
export function dispRectToUser(pi, z, R) {
  const m = invert(pageMatrix(pi, z));
  const a = ap(m, R[0], R[1]), b = ap(m, R[2], R[3]);
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
}
// User-space direction that appears as "right" on screen.
export function rightDir(pi) {
  const m = invert(pageMatrix(pi, 1));
  const v = [m[0], m[1]];
  const n = Math.hypot(v[0], v[1]);
  return [v[0] / n, v[1] / n];
}
// Text frame: x along u (user space), y up = left normal; origin (ox, oy)
export function frame(u, ox, oy) { return [u[0], u[1], -u[1], u[0], ox, oy]; }
export function uprightFrame(pi, ox, oy) { return frame(rightDir(pi), ox, oy); }
// a point given in frame coords with y measured DOWN
export const fpt = (fm, fx, fyd) => ap(fm, fx, -fyd);

// ---------------------------------------------------------------- basics
export const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export function normRect(r) {
  return [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])];
}
export function polyLen(pts, closed = false) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  if (closed && pts.length > 2) s += dist(pts[pts.length - 1], pts[0]);
  return s;
}
export function polyArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}
export function centroid(pts) {
  const A = polyArea(pts);
  if (Math.abs(A) < 1e-6) {
    const n = pts.length || 1;
    return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  }
  let cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    const f = x1 * y2 - x2 * y1;
    cx += (x1 + x2) * f; cy += (y1 + y2) * f;
  }
  return [cx / (6 * A), cy / (6 * A)];
}
export function rectPts(r) { return [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]; }
export function bboxOf(points) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const [x, y] of points) { if (x < x1) x1 = x; if (y < y1) y1 = y; if (x > x2) x2 = x; if (y > y2) y2 = y; }
  return [x1, y1, x2, y2];
}
export function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L = dx * dx + dy * dy;
  let t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
export function inPoly(p, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
export const inRect = (p, r, pad = 0) => p[0] >= r[0] - pad && p[0] <= r[2] + pad && p[1] >= r[1] - pad && p[1] <= r[3] + pad;
export const rectsOverlap = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

// ---------------------------------------------------------------- units / scale
const METERS = { in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344, mm: 0.001, cm: 0.01, m: 1, km: 1000, pt: 0.0254 / 72 };
export const UNITS = ['in', 'ft', 'yd', 'mm', 'cm', 'm'];
export const DISPLAY_UNITS = [
  ['ftin', 'Feet-inches (12\'-6 1/2")'], ['ft', 'Feet (decimal)'], ['in', 'Inches'], ['yd', 'Yards'],
  ['m', 'Meters'], ['cm', 'Centimeters'], ['mm', 'Millimeters'],
];
export const DEFAULT_SCALE = { ptsPerUnit: 72, unit: 'in', display: 'in', precision: 2, frac: 16, label: '1" = 1"' };

export function scaleFromRatio(paperLen, paperUnit, realLen, realUnit) {
  const paperPts = paperLen * METERS[paperUnit] / METERS.pt;
  return paperPts / realLen; // points per real unit
}

function gcd(a, b) { return b ? gcd(b, a % b) : a; }
export function fmtFtIn(meters, den = 16) {
  const neg = meters < 0; meters = Math.abs(meters);
  let inches = meters / METERS.in;
  let ft = Math.floor(inches / 12 + 1e-9);
  let rem = inches - ft * 12;
  let num = Math.round(rem * den);
  let whole = Math.floor(num / den); num -= whole * den;
  if (whole >= 12) { ft += 1; whole -= 12; }
  let frac = '';
  if (num) { const g = gcd(num, den); frac = ` ${num / g}/${den / g}`; }
  return `${neg ? '-' : ''}${ft}'-${whole}${frac}"`;
}
export function fmtLength(pts, scale) {
  const s = scale || DEFAULT_SCALE;
  const meters = pts / s.ptsPerUnit * METERS[s.unit];
  const d = s.display || s.unit;
  if (d === 'ftin') return fmtFtIn(meters, s.frac || 16);
  const v = meters / METERS[d];
  const suf = { ft: "'", in: '"', yd: ' yd', m: ' m', cm: ' cm', mm: ' mm' }[d] || ' ' + d;
  return v.toFixed(s.precision ?? 2) + suf;
}
export function lengthValue(pts, scale) {
  const s = scale || DEFAULT_SCALE;
  const meters = pts / s.ptsPerUnit * METERS[s.unit];
  const d = (s.display === 'ftin' ? 'ft' : s.display) || s.unit;
  return { value: meters / METERS[d], unit: d };
}
export function areaValue(pts2, scale) {
  const s = scale || DEFAULT_SCALE;
  const m2 = pts2 / (s.ptsPerUnit * s.ptsPerUnit) * METERS[s.unit] ** 2;
  const d = (s.display === 'ftin' ? 'ft' : s.display) || s.unit;
  return { value: m2 / METERS[d] ** 2, unit: { ft: 'sf', in: 'sq in', yd: 'sq yd', m: 'm²', cm: 'cm²', mm: 'mm²' }[d] || 'sq ' + d };
}
export function fmtArea(pts2, scale) {
  const a = areaValue(pts2, scale);
  const prec = (scale || DEFAULT_SCALE).precision ?? 2;
  return `${a.value.toLocaleString(undefined, { minimumFractionDigits: prec, maximumFractionDigits: prec })} ${a.unit}`;
}

// Returns {text, value, unit, label} for a measurement markup.
export function measureOf(m, scale) {
  const pts = m.pts || [];
  switch (m.type) {
    case 'm_length': { const L = pts.length > 1 ? dist(pts[0], pts[1]) : 0; return { ...lengthValue(L, scale), text: fmtLength(L, scale), kind: 'Length' }; }
    case 'm_polylength': { const L = polyLen(pts); return { ...lengthValue(L, scale), text: fmtLength(L, scale), kind: 'Length' }; }
    case 'm_perimeter': { const L = polyLen(pts, true); return { ...lengthValue(L, scale), text: fmtLength(L, scale), kind: 'Length' }; }
    case 'm_area': {
      const A = Math.abs(polyArea(pts));
      return { ...areaValue(A, scale), text: fmtArea(A, scale), kind: 'Area', perimeter: fmtLength(polyLen(pts, true), scale) };
    }
    case 'm_rect': {
      const r = m.rect; const w = r[2] - r[0], h = r[3] - r[1];
      return { ...areaValue(w * h, scale), text: fmtArea(w * h, scale), kind: 'Area', dims: `${fmtLength(w, scale)} x ${fmtLength(h, scale)}` };
    }
    case 'm_angle': {
      if (pts.length < 3) return { value: 0, unit: '°', text: '0°', kind: 'Angle' };
      const a1 = Math.atan2(pts[0][1] - pts[1][1], pts[0][0] - pts[1][0]);
      const a2 = Math.atan2(pts[2][1] - pts[1][1], pts[2][0] - pts[1][0]);
      let d = Math.abs(a1 - a2) * 180 / Math.PI; if (d > 180) d = 360 - d;
      return { value: d, unit: '°', text: d.toFixed(1) + '°', kind: 'Angle' };
    }
    case 'm_count': return { value: pts.length, unit: 'ea', text: `${pts.length} ea`, kind: 'Count' };
  }
  return null;
}

// ---------------------------------------------------------------- text layout
const _cv = document.createElement('canvas').getContext('2d');
export const FONT_STACK = 'Helvetica, Arial, "Liberation Sans", "Nimbus Sans", sans-serif';
export function textWidth(s, size, bold = false) {
  _cv.font = `${bold ? 'bold ' : ''}${size}px ${FONT_STACK}`;
  return _cv.measureText(s).width;
}
export function wrapText(text, maxW, size, bold = false) {
  const out = [];
  for (const para of String(text ?? '').split('\n')) {
    if (!para) { out.push(''); continue; }
    const words = para.split(/(\s+)/);
    let line = '';
    for (const w of words) {
      const cand = line + w;
      if (textWidth(cand, size, bold) <= maxW || !line.trim()) {
        if (textWidth(cand, size, bold) > maxW && !line.trim()) {
          // break very long word
          let chunk = '';
          for (const ch of w) {
            if (textWidth(chunk + ch, size, bold) > maxW && chunk) { out.push(chunk); chunk = ''; }
            chunk += ch;
          }
          line = chunk;
        } else line = cand;
      } else { out.push(line.replace(/\s+$/, '')); line = w.replace(/^\s+/, ''); }
    }
    out.push(line.replace(/\s+$/, ''));
  }
  return out;
}
export function layoutLines(lines, width, size, align, bold, pad, lh) {
  return lines.map((s, i) => {
    const tw = textWidth(s, size, bold);
    let x = pad;
    if (align === 'center') x = (width - tw) / 2;
    else if (align === 'right') x = width - pad - tw;
    return [x, pad + size * 0.8 + i * lh, s];
  });
}

// ---------------------------------------------------------------- path helpers
const P = {
  poly(pts, closed) {
    const d = pts.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]);
    if (closed) d.push(['Z']);
    return d;
  },
  ellipse(r) {
    const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, rx = (r[2] - r[0]) / 2, ry = (r[3] - r[1]) / 2;
    const k = 0.5522847498;
    return [['M', cx + rx, cy],
      ['C', cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry],
      ['C', cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy],
      ['C', cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry],
      ['C', cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy], ['Z']];
  },
  circle(c, r) { return P.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r]); },
};
export const paths = P;

export function ellipsePts(r, n = 40) {
  const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, rx = (r[2] - r[0]) / 2, ry = (r[3] - r[1]) / 2;
  const out = [];
  for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; out.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]); }
  return out;
}

// Revision cloud along a closed polygon.
export function cloudPath(pts, size = 14) {
  if (pts.length < 2) return [];
  const ccw = polyArea(pts) > 0;
  const d = [];
  let first = true;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const L = dist(a, b);
    if (L < 1e-6) continue;
    const k = Math.max(1, Math.round(L / size));
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    // outward normal
    const nx = ccw ? uy : -uy, ny = ccw ? -ux : ux;
    const seg = L / k;
    for (let j = 0; j < k; j++) {
      const p = [a[0] + ux * seg * j, a[1] + uy * seg * j];
      const q = [a[0] + ux * seg * (j + 1), a[1] + uy * seg * (j + 1)];
      const h = seg * 0.55;
      if (first) { d.push(['M', p[0], p[1]]); first = false; }
      d.push(['C', p[0] + nx * h - ux * seg * 0.1, p[1] + ny * h - uy * seg * 0.1,
        q[0] + nx * h + ux * seg * 0.1, q[1] + ny * h + uy * seg * 0.1, q[0], q[1]]);
    }
  }
  if (!d.length) return [];
  d.push(['Z']);
  return d;
}

// Smooth a freehand stroke with Catmull-Rom → cubic Bézier.
export function smoothPath(pts) {
  if (pts.length < 3) return P.poly(pts, false);
  const d = [['M', pts[0][0], pts[0][1]]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d.push(['C', p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]]);
  }
  return d;
}

// Ramer–Douglas–Peucker simplification
export function simplify(pts, eps) {
  if (pts.length < 3) return pts;
  let idx = -1, md = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i], pts[0], pts[pts.length - 1]);
    if (d > md) { md = d; idx = i; }
  }
  if (md > eps) {
    const a = simplify(pts.slice(0, idx + 1), eps), b = simplify(pts.slice(idx), eps);
    return a.slice(0, -1).concat(b);
  }
  return [pts[0], pts[pts.length - 1]];
}

function dashArray(style, w) {
  const ww = Math.max(w, 0.5);
  if (style.dash === 'dashed') return [ww * 4, ww * 3];
  if (style.dash === 'dotted') return [ww, ww * 2];
  if (style.dash === 'dashdot') return [ww * 5, ww * 2, ww, ww * 2];
  return null;
}

function head(tip, from, type, w, color, ca) {
  if (!type || type === 'none') return [];
  const L = dist(tip, from) || 1;
  const ux = (tip[0] - from[0]) / L, uy = (tip[1] - from[1]) / L;
  const s = Math.max(6, w * 3 + 5);
  const back = [tip[0] - ux * s, tip[1] - uy * s];
  const px = -uy * s * 0.42, py = ux * s * 0.42;
  const base = { stroke: color, w, ca, cap: 1, join: 1 };
  switch (type) {
    case 'open': return [{ t: 'path', ...base, d: [['M', back[0] + px, back[1] + py], ['L', tip[0], tip[1]], ['L', back[0] - px, back[1] - py]] }];
    case 'closed': return [{ t: 'path', ...base, fill: color, fa: ca, d: [['M', back[0] + px, back[1] + py], ['L', tip[0], tip[1]], ['L', back[0] - px, back[1] - py], ['Z']] }];
    case 'circle': return [{ t: 'path', ...base, fill: color, fa: ca, d: P.circle(tip, s * 0.3) }];
    case 'square': { const r = s * 0.28; return [{ t: 'path', ...base, fill: color, fa: ca, d: P.poly([[tip[0] - r, tip[1] - r], [tip[0] + r, tip[1] - r], [tip[0] + r, tip[1] + r], [tip[0] - r, tip[1] + r]], true) }]; }
    case 'diamond': { const r = s * 0.35; return [{ t: 'path', ...base, fill: color, fa: ca, d: P.poly([[tip[0] + ux * r, tip[1] + uy * r], [tip[0] - uy * r, tip[1] + ux * r], [tip[0] - ux * r, tip[1] - uy * r], [tip[0] + uy * r, tip[1] - ux * r]], true) }]; }
    case 'slash': { const r = s * 0.4; const dx = (ux - uy) * r * 0.707, dy = (uy + ux) * r * 0.707; return [{ t: 'path', ...base, d: [['M', tip[0] - dx, tip[1] - dy], ['L', tip[0] + dx, tip[1] + dy]] }]; }
    case 'butt': return [{ t: 'path', ...base, d: [['M', tip[0] + px, tip[1] + py], ['L', tip[0] - px, tip[1] - py]] }];
  }
  return [];
}

// Label with background box drawn upright (or along direction u)
function label(pi, at, text, style, u = null, offsetUp = 0, bg = true) {
  const size = style.fontSize || 10;
  const dir = u || rightDir(pi);
  const tw = textWidth(text, size, true);
  const pad = size * 0.3;
  const bw = tw + pad * 2, bh = size * 1.25 + pad;
  // frame origin = top-left of the box, centred on `at`, raised by offsetUp
  const nx = -dir[1], ny = dir[0];
  const cx = at[0] + nx * offsetUp, cy = at[1] + ny * offsetUp;
  const ox = cx - dir[0] * bw / 2 + nx * bh / 2, oy = cy - dir[1] * bw / 2 + ny * bh / 2;
  const fm = frame(dir, ox, oy);
  const corners = [fpt(fm, 0, 0), fpt(fm, bw, 0), fpt(fm, bw, bh), fpt(fm, 0, bh)];
  const out = [];
  if (bg) out.push({ t: 'path', fill: '#ffffff', fa: 0.85, d: P.poly(corners, true) });
  out.push({ t: 'text', m: fm, size, bold: true, color: style.color || '#000', lines: [[pad, pad * 0.5 + size * 0.95, text]] });
  return { prims: out, corners };
}

function readableDir(pi, a, b) {
  // direction along a→b flipped so text reads left-to-right on screen
  let u = [b[0] - a[0], b[1] - a[1]];
  const L = Math.hypot(u[0], u[1]) || 1;
  u = [u[0] / L, u[1] / L];
  const m = pageMatrix(pi, 1);
  const dx = m[0] * u[0] + m[2] * u[1], dy = m[1] * u[0] + m[3] * u[1];
  if (dx < -1e-6 || (Math.abs(dx) < 1e-6 && dy < 0)) u = [-u[0], -u[1]];
  return u;
}

// Text-like markups keep the orientation they were created with (m.rot), so they
// turn with the sheet when the page is rotated later, like the drawing content.
export const TEXT_ROT_TYPES = new Set(['textbox', 'callout', 'note', 'stamp', 'image']);
export function textPage(m, pi) {
  return (m.rot != null && TEXT_ROT_TYPES.has(m.type) && m.rot !== pi.rotate) ? { ...pi, rotate: m.rot } : pi;
}

// ---------------------------------------------------------------- primitives
// ctx = { pi, scale, images }
export function buildPrims(m, ctx) {
  const s = { ...(DEFAULT_STYLES[m.type] || {}), ...(m.style || {}) };
  const col = s.color || '#000000';
  const ca = s.opacity ?? 1;
  const w = s.width ?? 1;
  const dash = dashArray(s, w);
  const fill = s.fill || null;
  const fa = fill ? (s.fillOpacity ?? 1) * ca : 1;
  const stroke = w > 0 ? col : null;
  const base = { stroke, w, ca, dash, cap: 0, join: 0 };
  const out = [];
  const pi = textPage(m, ctx.pi);
  let measureText = null;

  const shape = (d, closed, opts = {}) => {
    out.push({ t: 'path', ...base, fill: closed ? fill : null, fa, d, ...opts });
  };

  switch (m.type) {
    case 'rect': case 'ellipse': {
      const r = m.rect;
      if (s.cloud) shape(cloudPath(m.type === 'rect' ? rectPts(r) : ellipsePts(r, 36), s.cloudSize || 14), true, { join: 1 });
      else shape(m.type === 'rect' ? P.poly(rectPts(r), true) : P.ellipse(r), true);
      break;
    }
    case 'line': case 'arrow': case 'polyline': {
      const pts = m.pts;
      shape(P.poly(pts, false), false, { cap: s.headEnd === 'none' && s.headStart === 'none' ? 1 : 0, join: 1 });
      if (pts.length >= 2) {
        out.push(...head(pts[pts.length - 1], pts[pts.length - 2], s.headEnd, w, col, ca));
        out.push(...head(pts[0], pts[1], s.headStart, w, col, ca));
      }
      break;
    }
    case 'polygon': case 'cloud': {
      const cl = m.type === 'cloud' || s.cloud;
      shape(cl ? cloudPath(m.pts, s.cloudSize || 14) : P.poly(m.pts, true), true, { join: 1 });
      break;
    }
    case 'pen': case 'highlighter': {
      for (const st of m.strokes || []) {
        out.push({ t: 'path', stroke: col, w, ca, cap: 1, join: 1, d: smoothPath(st),
          blend: m.type === 'highlighter' ? 'Multiply' : undefined });
      }
      break;
    }
    case 'highlight': {
      for (const q of m.quads || []) out.push({ t: 'path', fill: col, fa: ca, blend: 'Multiply', d: P.poly(rectPts(q), true) });
      break;
    }
    case 'underline': case 'strikeout': {
      for (const q of m.quads || []) {
        // quads are axis-aligned in user space; text runs along the longer side
        const qw = q[2] - q[0], qh = q[3] - q[1];
        const horizontal = qw >= qh || (pi.rotate % 180 === 0 && qw > qh * 0.5);
        const th = Math.max(0.8, (horizontal ? qh : qw) * 0.07);
        let a, b;
        if (horizontal) {
          const y = m.type === 'strikeout' ? (q[1] + q[3]) / 2 : q[1] + qh * 0.08;
          a = [q[0], y]; b = [q[2], y];
        } else {
          const rd = rightDir(pi);
          const x = m.type === 'strikeout' ? (q[0] + q[2]) / 2 : (rd[1] > 0 ? q[2] - qw * 0.08 : q[0] + qw * 0.08);
          a = [x, q[1]]; b = [x, q[3]];
        }
        out.push({ t: 'path', stroke: col, w: th, ca, d: [['M', ...a], ['L', ...b]] });
      }
      break;
    }
    case 'textbox': case 'callout': {
      const r = m.rect;
      const fs = s.fontSize || 12;
      const pad = Math.max(2, fs * 0.3);
      const dr = userRectToDisp(pi, 1, r);
      const W = dr[2] - dr[0];
      const fm = frameAtDispCorner(pi, r);
      if (m.type === 'callout' && m.pts && m.pts.length >= 2) {
        const tip = m.pts[0], knee = m.pts[1];
        const att = calloutAttach(r, knee);
        out.push({ t: 'path', stroke: col, w: Math.max(w, 0.75), ca, cap: 1, join: 1, d: P.poly([att, knee, tip], false) });
        out.push(...head(tip, knee, s.headEnd || 'closed', Math.max(w, 0.75), col, ca));
      }
      out.push({ t: 'path', stroke: w > 0 ? col : null, w, ca, dash, fill, fa: fill ? (s.fillOpacity ?? 1) * ca : 1, d: P.poly(rectPts(r), true) });
      const lines = wrapText(m.text || '', Math.max(4, W - pad * 2), fs, s.bold);
      out.push({ t: 'text', m: fm, size: fs, bold: !!s.bold, color: s.fontColor || col, ca,
        lines: layoutLines(lines, W, fs, s.align || 'left', s.bold, pad, fs * 1.2) });
      break;
    }
    case 'note': {
      const r = m.rect;
      const fm = frameAtDispCorner(pi, r);
      const S = 20;
      const bub = [[1, 1], [19, 1], [19, 14], [9, 14], [5, 19], [5, 14], [1, 14]].map(([x, y]) => fpt(fm, x * S / 20, y * S / 20));
      out.push({ t: 'path', stroke: '#5c4a00', w: 0.8, fill: col, fa: ca, ca, join: 1, d: P.poly(bub, true) });
      for (const yy of [5, 8, 11]) out.push({ t: 'path', stroke: '#5c4a00', w: 0.8, ca, d: [['M', ...fpt(fm, 4, yy)], ['L', ...fpt(fm, 16, yy)]] });
      break;
    }
    case 'stamp': {
      const r = m.rect;
      const dr = userRectToDisp(pi, 1, r);
      const W = dr[2] - dr[0], H = dr[3] - dr[1];
      const fm = frameAtDispCorner(pi, r);
      const sw = Math.max(1, Math.min(W, H) * 0.06);
      const inset = sw / 2;
      const rad = Math.min(W, H) * 0.15;
      out.push({ t: 'path', stroke: col, w: sw, ca, join: 1, d: roundRectFrame(fm, inset, inset, W - inset * 2, H - inset * 2, rad) });
      const sub = m.subtext || '';
      const mainH = sub ? H * 0.58 : H;
      const txt = m.text || 'STAMP';
      let fs = Math.min(mainH * 0.55, (W - sw * 4) / Math.max(1, textWidth(txt, 1, true)));
      fs = Math.max(4, fs);
      const tw = textWidth(txt, fs, true);
      const lines = [[(W - tw) / 2, (mainH + fs * 0.7) / 2 + (sub ? sw * 0.6 : 0), txt]];
      out.push({ t: 'text', m: fm, size: fs, bold: true, color: col, ca, lines });
      if (sub) {
        let fs2 = Math.min((H - mainH) * 0.6, (W - sw * 4) / Math.max(1, textWidth(sub, 1, false)));
        fs2 = Math.max(3, fs2);
        const tw2 = textWidth(sub, fs2, false);
        out.push({ t: 'text', m: fm, size: fs2, bold: false, color: col, ca, lines: [[(W - tw2) / 2, mainH + (H - mainH) * 0.45, sub]] });
      }
      break;
    }
    case 'image': {
      const r = m.rect;
      const dr = userRectToDisp(pi, 1, r);
      const W = dr[2] - dr[0], H = dr[3] - dr[1];
      const fm = frameAtDispCorner(pi, r);
      const img = ctx.images?.[m.image] || (String(m.image || '').startsWith('data:') ? m.image : null);
      const M = mul([W, 0, 0, H, 0, -H], fm);
      if (img) out.push({ t: 'image', m: M, data: img, ca });
      if (w > 0) out.push({ t: 'path', stroke: col, w, ca, d: P.poly(rectPts(r), true) });
      break;
    }
    case 'm_length': {
      const [a, b] = m.pts;
      const L = dist(a, b);
      measureText = fmtLength(L, ctx.scale);
      shape(P.poly([a, b], false), false);
      const u = L ? [(b[0] - a[0]) / L, (b[1] - a[1]) / L] : [1, 0];
      const t = Math.max(4, w * 4), nx = -u[1] * t, ny = u[0] * t;
      for (const p of [a, b]) out.push({ t: 'path', ...base, dash: null, d: [['M', p[0] - nx, p[1] - ny], ['L', p[0] + nx, p[1] + ny]] });
      out.push(...head(b, a, 'open', w, col, ca), ...head(a, b, 'open', w, col, ca));
      if (L > 0.1) {
        const lb = label(pi, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], labelText(m, measureText), s, readableDir(pi, a, b), (s.fontSize || 10) * 0.95);
        out.push(...lb.prims);
      }
      break;
    }
    case 'm_polylength': case 'm_perimeter': {
      const closed = m.type === 'm_perimeter';
      const pts = m.pts;
      const L = polyLen(pts, closed);
      measureText = fmtLength(L, ctx.scale);
      shape(P.poly(pts, closed), false, { join: 1 });
      for (const p of pts) out.push({ t: 'path', stroke: col, w: Math.max(0.5, w * 0.8), ca, d: P.circle(p, Math.max(1.5, w * 1.5)) });
      if (pts.length >= 2) {
        // label on the longest segment
        let bi = 0, bl = -1;
        const segs = closed ? pts.length : pts.length - 1;
        for (let i = 0; i < segs; i++) { const l = dist(pts[i], pts[(i + 1) % pts.length]); if (l > bl) { bl = l; bi = i; } }
        const a = pts[bi], b = pts[(bi + 1) % pts.length];
        out.push(...label(pi, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], labelText(m, measureText), s, readableDir(pi, a, b), (s.fontSize || 10) * 0.95).prims);
      }
      break;
    }
    case 'm_area': case 'm_rect': {
      const pts = m.type === 'm_rect' ? rectPts(m.rect) : m.pts;
      const A = Math.abs(polyArea(pts));
      measureText = fmtArea(A, ctx.scale);
      shape(P.poly(pts, true), true, { join: 1 });
      if (pts.length >= 3) {
        let txt = labelText(m, measureText);
        out.push(...label(pi, centroid(pts), txt, s).prims);
        if (m.type === 'm_rect') {
          const r = m.rect;
          const dims = `${fmtLength(r[2] - r[0], ctx.scale)} x ${fmtLength(r[3] - r[1], ctx.scale)}`;
          out.push(...label(pi, centroid(pts), dims, { ...s, fontSize: (s.fontSize || 10) * 0.85 }, null, -(s.fontSize || 10) * 1.6).prims);
        }
      }
      break;
    }
    case 'm_angle': {
      const pts = m.pts;
      shape(P.poly(pts, false), false, { join: 1 });
      if (pts.length >= 3) {
        const mo = measureOf(m, ctx.scale);
        measureText = mo.text;
        const v = pts[1];
        const r = Math.min(dist(v, pts[0]), dist(v, pts[2])) * 0.3;
        let a1 = Math.atan2(pts[0][1] - v[1], pts[0][0] - v[0]);
        let a2 = Math.atan2(pts[2][1] - v[1], pts[2][0] - v[0]);
        let da = a2 - a1;
        while (da > Math.PI) da -= 2 * Math.PI;
        while (da < -Math.PI) da += 2 * Math.PI;
        const arc = [];
        for (let i = 0; i <= 24; i++) { const t = a1 + da * i / 24; arc.push([v[0] + r * Math.cos(t), v[1] + r * Math.sin(t)]); }
        out.push({ t: 'path', stroke: col, w, ca, d: P.poly(arc, false) });
        const mid = a1 + da / 2;
        out.push(...label(pi, [v[0] + r * 1.9 * Math.cos(mid), v[1] + r * 1.9 * Math.sin(mid)], labelText(m, measureText), s).prims);
      }
      break;
    }
    case 'm_count': {
      const rs = s.symbolSize || 6;
      measureText = `${(m.pts || []).length} ea`;
      (m.pts || []).forEach((p, i) => {
        out.push({ t: 'path', stroke: col, w: Math.max(0.75, w), ca, fill: col, fa: 0.35 * ca, d: P.circle(p, rs) });
        out.push({ t: 'path', stroke: col, w: Math.max(0.75, w), ca, cap: 1, d: [['M', p[0] - rs * 0.5, p[1]], ['L', p[0] + rs * 0.5, p[1]], ['M', p[0], p[1] - rs * 0.5], ['L', p[0], p[1] + rs * 0.5]] });
      });
      if ((m.pts || []).length) {
        const p = m.pts[0];
        out.push(...label(pi, p, labelText(m, `Count: ${m.pts.length}`), s, null, rs * 2.6).prims);
      }
      break;
    }
  }
  const bb = primsBBox(out, m);
  return { prims: out, bbox: bb, measureText };
}

function labelText(m, value) { return m.label ? `${m.label}: ${value}` : value; }

export function frameAtDispCorner(pi, r) {
  // origin = the user-space corner that appears top-left on screen
  const M = pageMatrix(pi, 1);
  let best = null, bv = Infinity;
  for (const c of rectPts(r)) { const d = ap(M, c[0], c[1]); const v = d[0] + d[1]; if (v < bv) { bv = v; best = c; } }
  return uprightFrame(pi, best[0], best[1]);
}

function roundRectFrame(fm, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  const k = 0.5523 * r;
  const p = (a, b) => fpt(fm, a, b);
  return [['M', ...p(x + r, y)], ['L', ...p(x + w - r, y)], ['C', ...p(x + w - r + k, y), ...p(x + w, y + r - k), ...p(x + w, y + r)],
    ['L', ...p(x + w, y + h - r)], ['C', ...p(x + w, y + h - r + k), ...p(x + w - r + k, y + h), ...p(x + w - r, y + h)],
    ['L', ...p(x + r, y + h)], ['C', ...p(x + r - k, y + h), ...p(x, y + h - r + k), ...p(x, y + h - r)],
    ['L', ...p(x, y + r)], ['C', ...p(x, y + r - k), ...p(x + r - k, y), ...p(x + r, y)], ['Z']];
}

export function calloutAttach(r, knee) {
  const cands = [[r[0], (r[1] + r[3]) / 2], [r[2], (r[1] + r[3]) / 2], [(r[0] + r[2]) / 2, r[1]], [(r[0] + r[2]) / 2, r[3]]];
  let best = cands[0], bd = Infinity;
  for (const c of cands) { const d = dist(c, knee); if (d < bd) { bd = d; best = c; } }
  return best;
}

function primsBBox(prims, m) {
  const pts = [];
  let pad = 1;
  for (const p of prims) {
    if (p.t === 'path') {
      for (const seg of p.d) for (let i = 1; i < seg.length; i += 2) pts.push([seg[i], seg[i + 1]]);
      if (p.stroke) pad = Math.max(pad, (p.w || 1) / 2 + 1);
    } else if (p.t === 'text') {
      for (const [x, yd, s] of p.lines) {
        const tw = textWidth(s, p.size, p.bold);
        pts.push(fpt(p.m, x, yd - p.size), fpt(p.m, x + tw, yd + p.size * 0.3));
        pts.push(fpt(p.m, x, yd + p.size * 0.3), fpt(p.m, x + tw, yd - p.size));
      }
    } else if (p.t === 'image') {
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) pts.push(ap(p.m, u, v));
    }
  }
  if (m.rect) pts.push([m.rect[0], m.rect[1]], [m.rect[2], m.rect[3]]);
  if (!pts.length) return null;
  const b = bboxOf(pts);
  return [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad];
}

// ---------------------------------------------------------------- SVG output
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n = (v) => (Math.round(v * 100) / 100).toString();
export function dToSvg(d) {
  return d.map((s) => s[0] === 'Z' ? 'Z' : s[0] + s.slice(1).map(n).join(' ')).join('');
}
export function primsToSvg(prims) {
  let out = '';
  for (const p of prims) {
    if (p.t === 'path') {
      const attrs = [`d="${dToSvg(p.d)}"`];
      attrs.push(p.fill ? `fill="${p.fill}" fill-opacity="${n(p.fa ?? 1)}"` : 'fill="none"');
      if (p.stroke) {
        attrs.push(`stroke="${p.stroke}" stroke-width="${n(p.w || 1)}" stroke-opacity="${n(p.ca ?? 1)}"`);
        attrs.push(`stroke-linecap="${['butt', 'round', 'square'][p.cap || 0]}" stroke-linejoin="${['miter', 'round', 'bevel'][p.join || 0]}"`);
        if (p.dash) attrs.push(`stroke-dasharray="${p.dash.map(n).join(' ')}"`);
      }
      if (p.blend) attrs.push(`style="mix-blend-mode:multiply"`);
      out += `<path ${attrs.join(' ')}/>`;
    } else if (p.t === 'text') {
      const m = p.m;
      out += `<g transform="matrix(${m.map(n).join(' ')}) scale(1,-1)" fill="${p.color}" fill-opacity="${n(p.ca ?? 1)}" font-family='${FONT_STACK}' font-size="${n(p.size)}"${p.bold ? ' font-weight="bold"' : ''}>`;
      for (const [x, y, s] of p.lines) out += `<text x="${n(x)}" y="${n(y)}" xml:space="preserve">${esc(s)}</text>`;
      out += '</g>';
    } else if (p.t === 'image') {
      out += `<image href="${p.data}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" opacity="${n(p.ca ?? 1)}" transform="matrix(${p.m.map((v) => +v.toFixed(5)).join(' ')}) translate(0,1) scale(1,-1)"/>`;
    }
  }
  return out;
}

// ---------------------------------------------------------------- geometry ops
export function geomBounds(m) {
  if (m.rect) {
    const b = [...m.rect];
    if (m.type === 'callout' && m.pts) return bboxOf([[b[0], b[1]], [b[2], b[3]], ...m.pts]);
    return b;
  }
  if (m.pts && m.pts.length) return bboxOf(m.pts);
  if (m.strokes) return bboxOf(m.strokes.flat());
  if (m.quads && m.quads.length) return bboxOf(m.quads.flatMap((q) => [[q[0], q[1]], [q[2], q[3]]]));
  return [0, 0, 0, 0];
}

export function translate(m, dx, dy) {
  if (m.rect) m.rect = [m.rect[0] + dx, m.rect[1] + dy, m.rect[2] + dx, m.rect[3] + dy];
  if (m.pts) m.pts = m.pts.map(([x, y]) => [x + dx, y + dy]);
  if (m.strokes) m.strokes = m.strokes.map((s) => s.map(([x, y]) => [x + dx, y + dy]));
  if (m.quads) m.quads = m.quads.map((q) => [q[0] + dx, q[1] + dy, q[2] + dx, q[3] + dy]);
}

// map geometry from bbox `from` to bbox `to` (used for resizing ink / polys)
export function remap(m, from, to) {
  const sx = (to[2] - to[0]) / ((from[2] - from[0]) || 1), sy = (to[3] - to[1]) / ((from[3] - from[1]) || 1);
  const f = ([x, y]) => [to[0] + (x - from[0]) * sx, to[1] + (y - from[1]) * sy];
  if (m.pts) m.pts = m.pts.map(f);
  if (m.strokes) m.strokes = m.strokes.map((s) => s.map(f));
}

export function hitTest(m, p, tol, built) {
  const s = { ...(DEFAULT_STYLES[m.type] || {}), ...(m.style || {}) };
  const w = (s.width ?? 1) / 2 + tol;
  switch (m.type) {
    case 'rect': case 'm_rect': case 'textbox': case 'stamp': case 'image': case 'note': {
      const r = m.rect;
      if (m.type === 'rect' && !s.fill) {
        if (!inRect(p, r, w)) return false;
        return !inRect(p, [r[0] + w, r[1] + w, r[2] - w, r[3] - w]);
      }
      return inRect(p, r, tol);
    }
    case 'ellipse': {
      const r = m.rect, cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, rx = (r[2] - r[0]) / 2, ry = (r[3] - r[1]) / 2;
      const v = ((p[0] - cx) / (rx + w)) ** 2 + ((p[1] - cy) / (ry + w)) ** 2;
      if (v > 1) return false;
      if (s.fill) return true;
      const vi = ((p[0] - cx) / Math.max(1e-6, rx - w)) ** 2 + ((p[1] - cy) / Math.max(1e-6, ry - w)) ** 2;
      return vi >= 1;
    }
    case 'callout': {
      if (inRect(p, m.rect, tol)) return true;
      const pts = m.pts || [];
      if (pts.length >= 2) {
        const att = calloutAttach(m.rect, pts[1]);
        return segDist(p, pts[0], pts[1]) < w + 2 || segDist(p, pts[1], att) < w + 2;
      }
      return false;
    }
    case 'polygon': case 'cloud': case 'm_area': case 'm_perimeter': {
      const pts = m.pts;
      if ((s.fill || m.type === 'm_area') && inPoly(p, pts)) return true;
      for (let i = 0; i < pts.length; i++) if (segDist(p, pts[i], pts[(i + 1) % pts.length]) < w + (s.cloud || m.type === 'cloud' ? (s.cloudSize || 14) * 0.4 : 0)) return true;
      return labelHit(built, p, tol);
    }
    case 'line': case 'arrow': case 'polyline': case 'm_length': case 'm_polylength': case 'm_angle': {
      const pts = m.pts;
      for (let i = 1; i < pts.length; i++) if (segDist(p, pts[i - 1], pts[i]) < w + 1) return true;
      return labelHit(built, p, tol);
    }
    case 'pen': case 'highlighter':
      for (const st of m.strokes || []) {
        if (st.length === 1 && dist(st[0], p) < w) return true;
        for (let i = 1; i < st.length; i++) if (segDist(p, st[i - 1], st[i]) < w) return true;
      }
      return false;
    case 'highlight': case 'underline': case 'strikeout':
      return (m.quads || []).some((q) => inRect(p, q, tol * 0.5));
    case 'm_count': {
      const rs = (s.symbolSize || 6) + tol;
      return (m.pts || []).some((q) => dist(q, p) < rs) || labelHit(built, p, tol);
    }
  }
  return false;
}

function labelHit(built, p, tol) {
  if (!built) return false;
  for (const pr of built.prims) {
    if (pr.t === 'text') {
      for (const [x, yd, s] of pr.lines) {
        const tw = textWidth(s, pr.size, pr.bold);
        const poly = [fpt(pr.m, x, yd - pr.size), fpt(pr.m, x + tw, yd - pr.size), fpt(pr.m, x + tw, yd + pr.size * 0.3), fpt(pr.m, x, yd + pr.size * 0.3)];
        if (inPoly(p, poly)) return true;
      }
    }
  }
  return false;
}

export function markupIntersectsRect(m, r) {
  const b = geomBounds(m);
  return rectsOverlap(b, r);
}

export function uid() {
  return (crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(16) + Math.random().toString(16).slice(2))).replace(/-/g, '');
}
