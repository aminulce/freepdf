// FreePDF in-browser engine: everything the desktop app's Python engine does,
// done in the browser. pdf.js renders and reads text; pdf-lib edits structure,
// writes annotations (with appearance streams) and builds output files.
import * as pdfjsLib from '../vendor/pdfjs/pdf.min.mjs';

const VENDOR = new URL('../vendor/pdfjs/', import.meta.url).href;
pdfjsLib.GlobalWorkerOptions.workerSrc = VENDOR + 'pdf.worker.min.mjs';

const L = window.PDFLib;
const { PDFDocument, PDFName, PDFDict, PDFArray, PDFNumber, PDFString, PDFHexString, PDFRef, PDFRawStream, PDFStream, PDFBool, degrees, decodePDFRawStream } = L;

const PM_KEY = 'FreePDF';
const LEGACY_KEYS = ['PlanMark'];
const SCALE_KEY = 'FreePDFScale';
const LEGACY_SCALE_KEYS = ['PlanMarkScale'];
const MAX_VERSIONS = 40;
const IMPORTABLE = new Set(['/Square', '/Circle', '/Line', '/PolyLine', '/Polygon', '/Ink', '/FreeText', '/Text', '/Highlight', '/Underline', '/StrikeOut', '/Squiggly']);

export class EngineError extends Error { constructor(m, status = 400) { super(m); this.status = status; } }

const N = (s) => PDFName.of(s);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(16).slice(2) + Date.now().toString(16)).replace(/-/g, '');
const shortId = () => uid().slice(0, 12);

// ------------------------------------------------------------------ pdf-lib helpers
function num(o, d = 0) { return o instanceof PDFNumber ? o.asNumber() : d; }
function nameOf(o) { return o instanceof PDFName ? o.asString() : null; }
function textOf(o) {
  if (!o) return '';
  if (o instanceof PDFString || o instanceof PDFHexString) { try { return o.decodeText(); } catch (e) { return ''; } }
  if (o instanceof PDFName) return o.decodeText();
  return '';
}
function look(dict, key) { try { return dict.lookup(N(key)); } catch (e) { return undefined; } }
function nums(arr) { if (!(arr instanceof PDFArray)) return []; const out = []; for (let i = 0; i < arr.size(); i++) out.push(num(arr.lookup(i), 0)); return out; }
function pairs(arr) { const v = nums(arr); const out = []; for (let i = 0; i + 1 < v.length; i += 2) out.push([v[i], v[i + 1]]); return out; }
function hexFromArr(arr) {
  const v = nums(arr);
  let r, g, b;
  if (v.length === 1) r = g = b = v[0];
  else if (v.length === 3) [r, g, b] = v;
  else if (v.length === 4) { const [c, m, y, k] = v; r = (1 - c) * (1 - k); g = (1 - m) * (1 - k); b = (1 - y) * (1 - k); }
  else return null;
  return '#' + [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x * 255))).toString(16).padStart(2, '0')).join('');
}
function rgb(hex) {
  let h = (hex || '#000000').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [0, 2, 4].map((i) => (parseInt(h.slice(i, i + 2), 16) || 0) / 255);
}
const f = (v) => { let s = (+v).toFixed(4).replace(/\.?0+$/, ''); return s === '-0' || s === '' ? '0' : s; };
function pdfDate(iso) {
  const d = iso ? new Date(iso) : new Date();
  const t = isNaN(d) ? new Date() : d;
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `D:${t.getUTCFullYear()}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}${p(t.getUTCHours())}${p(t.getUTCMinutes())}${p(t.getUTCSeconds())}Z`;
}
function isoFromPdfDate(s) {
  const m = /D?:?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?/.exec(s || '');
  if (!m) return null;
  const [y, mo = 1, d = 1, h = 0, mi = 0, se = 0] = m.slice(1).map((x, i) => (x ? +x : [2000, 1, 1, 0, 0, 0][i]));
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi, se));
  return isNaN(t) ? null : t.toISOString();
}
const WINANSI_EXTRA = { '‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '...', '•': '\x95', '′': "'", '″': '"' };
function pdfText(s) {
  let out = '';
  for (const ch of s) {
    const o = ch.codePointAt(0);
    if (ch === '(' || ch === ')' || ch === '\\') out += '\\' + ch;
    else if (o < 32) out += ' ';
    else if (o < 256) out += ch;
    else out += WINANSI_EXTRA[ch] || '?';
  }
  return out;
}
const textObj = (s) => PDFHexString.fromText(String(s));

// ------------------------------------------------------------------ IMPORT
function commonOf(a, pi) {
  const style = {};
  const c = hexFromArr(look(a, 'C')); if (c) style.color = c;
  const ic = hexFromArr(look(a, 'IC')); if (ic) style.fill = ic;
  const ca = look(a, 'CA'); if (ca instanceof PDFNumber) style.opacity = ca.asNumber();
  const bs = look(a, 'BS');
  let w = null;
  if (bs instanceof PDFDict) {
    const W = look(bs, 'W'); if (W instanceof PDFNumber) w = W.asNumber();
    if (nameOf(look(bs, 'S')) === '/D') style.dash = 'dashed';
  }
  if (w == null) { const b = look(a, 'Border'); if (b instanceof PDFArray && b.size() >= 3) w = num(b.lookup(2), 1); }
  if (w != null) style.width = w;
  const be = look(a, 'BE');
  if (be instanceof PDFDict && nameOf(look(be, 'S')) === '/C') style.cloud = num(look(be, 'I'), 1) || 1;
  const F = num(look(a, 'F'), 0);
  return {
    id: textOf(look(a, 'NM')) || uid(), page: pi, style,
    author: textOf(look(a, 'T')), subject: textOf(look(a, 'Subj')), comment: textOf(look(a, 'Contents')),
    created: isoFromPdfDate(textOf(look(a, 'CreationDate'))) || isoFromPdfDate(textOf(look(a, 'M'))),
    modified: isoFromPdfDate(textOf(look(a, 'M'))), status: '', locked: !!(F & 128),
  };
}
function rectOf(a) {
  const r = nums(look(a, 'Rect'));
  if (r.length < 4) return [0, 0, 0, 0];
  return [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])];
}
function inset(rect, a, w) {
  const rd = nums(look(a, 'RD'));
  if (rd.length === 4) return [rect[0] + rd[0], rect[1] + rd[1], rect[2] - rd[2], rect[3] - rd[3]];
  const h = w / 2;
  return [rect[0] + h, rect[1] + h, rect[2] - h, rect[3] - h];
}
const HEADS = { '/OpenArrow': 'open', '/ClosedArrow': 'closed', '/Circle': 'circle', '/Square': 'square', '/Diamond': 'diamond', '/Butt': 'butt', '/ROpenArrow': 'open', '/RClosedArrow': 'closed', '/Slash': 'slash' };
const HEADS_OUT = { open: 'OpenArrow', closed: 'ClosedArrow', circle: 'Circle', square: 'Square', diamond: 'Diamond', butt: 'Butt', slash: 'Slash', none: 'None' };

function annotToMarkup(a, pi) {
  const st = nameOf(look(a, 'Subtype')) || '';
  if (!IMPORTABLE.has(st)) return null;
  const m = commonOf(a, pi);
  const style = m.style;
  const w = style.width ?? 1;
  const it = nameOf(look(a, 'IT')) || '';
  const rect = rectOf(a);
  if (st === '/Square') { m.type = 'rect'; m.rect = inset(rect, a, w); }
  else if (st === '/Circle') { m.type = 'ellipse'; m.rect = inset(rect, a, w); }
  else if (st === '/Line') {
    const pts = pairs(look(a, 'L')); if (pts.length < 2) return null;
    m.pts = pts.slice(0, 2);
    const le = look(a, 'LE');
    let hs = 'none', he = 'none';
    if (le instanceof PDFArray && le.size() === 2) { hs = HEADS[nameOf(le.lookup(0))] || 'none'; he = HEADS[nameOf(le.lookup(1))] || 'none'; }
    style.headStart = hs; style.headEnd = he;
    m.type = (it === '/LineDimension' || look(a, 'Measure')) ? 'm_length' : (hs !== 'none' || he !== 'none' ? 'arrow' : 'line');
  } else if (st === '/PolyLine' || st === '/Polygon') {
    const pts = pairs(look(a, 'Vertices')); if (pts.length < 2) return null;
    m.pts = pts;
    if (st === '/Polygon') m.type = it === '/PolygonDimension' ? 'm_area' : (style.cloud ? 'cloud' : 'polygon');
    else m.type = it === '/PolyLineDimension' ? 'm_polylength' : 'polyline';
  } else if (st === '/Ink') {
    const il = look(a, 'InkList'); const strokes = [];
    if (il instanceof PDFArray) for (let i = 0; i < il.size(); i++) { const s = pairs(il.lookup(i)); if (s.length) strokes.push(s); }
    if (!strokes.length) return null;
    m.type = 'pen'; m.strokes = strokes;
  } else if (st === '/FreeText') {
    const da = textOf(look(a, 'DA'));
    let mm = /([\d.]+)\s+Tf/.exec(da); if (mm) style.fontSize = +mm[1] || 12;
    mm = /([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/.exec(da);
    if (mm) style.fontColor = '#' + [mm[1], mm[2], mm[3]].map((x) => Math.round(+x * 255).toString(16).padStart(2, '0')).join('');
    if (style.color) { style.fill = style.color; delete style.color; }
    style.color = style.fontColor || '#000000';
    if (style.width == null) style.width = look(a, 'BS') ? 1 : 0;
    m.text = m.comment; m.comment = '';
    const box = inset(rect, a, 0);
    const cl = look(a, 'CL');
    if (it === '/FreeTextCallout' && cl) { m.type = 'callout'; m.pts = pairs(cl).slice(0, 2); }
    else m.type = 'textbox';
    m.rect = box;
    const q = num(look(a, 'Q'), 0);
    style.align = ['left', 'center', 'right'][q] || 'left';
  } else if (st === '/Text') {
    m.type = 'note'; m.rect = [rect[0], rect[3] - 20, rect[0] + 20, rect[3]];
  } else {
    const qp = nums(look(a, 'QuadPoints'));
    const quads = [];
    for (let i = 0; i + 7 < qp.length; i += 8) {
      const xs = [qp[i], qp[i + 2], qp[i + 4], qp[i + 6]], ys = [qp[i + 1], qp[i + 3], qp[i + 5], qp[i + 7]];
      quads.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
    }
    m.type = { '/Highlight': 'highlight', '/Underline': 'underline', '/StrikeOut': 'strikeout', '/Squiggly': 'underline' }[st];
    m.quads = quads.length ? quads : [rect];
  }
  return m;
}

async function imageFromAP(a) {
  try {
    const ap = look(a, 'AP'); const nst = ap && look(ap, 'N');
    const res = nst && look(nst.dict || nst, 'Resources');
    const xo = res && look(res, 'XObject');
    if (!(xo instanceof PDFDict)) return null;
    for (const [, ref] of xo.entries()) {
      const img = xo.context.lookup(ref);
      if (!(img instanceof PDFRawStream) || nameOf(img.dict.lookup(N('Subtype'))) !== '/Image') continue;
      const filter = img.dict.lookup(N('Filter'));
      const fname = filter instanceof PDFArray ? nameOf(filter.lookup(0)) : nameOf(filter);
      if (fname === '/DCTDecode') return 'data:image/jpeg;base64,' + b64(img.contents);
      const W = num(img.dict.lookup(N('Width'))), H = num(img.dict.lookup(N('Height')));
      const raw = decodePDFRawStream(img).decode();
      const cs = nameOf(img.dict.lookup(N('ColorSpace')));
      const ch = cs === '/DeviceGray' ? 1 : 3;
      let alpha = null;
      const sm = img.dict.lookup(N('SMask'));
      if (sm instanceof PDFRawStream) alpha = decodePDFRawStream(sm).decode();
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const ctx = c.getContext('2d'); const id = ctx.createImageData(W, H);
      for (let i = 0; i < W * H; i++) {
        id.data[i * 4] = raw[i * ch]; id.data[i * 4 + 1] = raw[i * ch + (ch === 3 ? 1 : 0)]; id.data[i * 4 + 2] = raw[i * ch + (ch === 3 ? 2 : 0)];
        id.data[i * 4 + 3] = alpha ? alpha[i] : 255;
      }
      ctx.putImageData(id, 0, 0);
      return c.toDataURL('image/png');
    }
  } catch (e) { /* ignore */ }
  return null;
}

function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(s) { const bin = atob(s); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }

async function extractMarkups(pdf) {
  const markups = [], scales = {};
  const pages = pdf.getPages();
  for (let pi = 0; pi < pages.length; pi++) {
    const node = pages[pi].node;
    for (const k of [SCALE_KEY, ...LEGACY_SCALE_KEYS]) {
      const v = node.lookup(N(k));
      if (v) { try { scales[pi] = JSON.parse(textOf(v)); } catch (e) { /* ignore */ } if (k !== SCALE_KEY) node.delete(N(k)); }
    }
    const annots = node.Annots();
    if (!annots) continue;
    const keep = [], lifted = [], dropPopups = new Set();
    for (let i = 0; i < annots.size(); i++) {
      const ref = annots.get(i);
      const a = annots.lookup(i);
      if (!(a instanceof PDFDict)) { keep.push(ref); continue; }
      let m = null;
      try {
        const key = [PM_KEY, ...LEGACY_KEYS].find((k) => a.has(N(k)));
        if (key) {
          try {
            m = JSON.parse(textOf(a.lookup(N(key))));
            m.page = pi;
            if (m.type === 'image' && !m.image) m.image = await imageFromAP(a);
          } catch (e) { m = null; }
        }
        if (!m) m = annotToMarkup(a, pi);
      } catch (e) { m = null; }
      if (!m) { keep.push(ref); continue; }
      const pop = a.get(N('Popup'));
      if (pop instanceof PDFRef) dropPopups.add(pop.toString());
      lifted.push(m);
    }
    if (lifted.length) {
      const final = keep.filter((ref) => {
        if (!(ref instanceof PDFRef)) return true;
        if (dropPopups.has(ref.toString())) return false;
        const a = pdf.context.lookup(ref);
        if (a instanceof PDFDict && nameOf(a.lookup(N('Subtype'))) === '/Popup') {
          const par = a.lookup(N('Parent'));
          if (par instanceof PDFDict && IMPORTABLE.has(nameOf(par.lookup(N('Subtype'))))) return false;
        }
        return true;
      });
      node.set(N('Annots'), pdf.context.obj(final));
      markups.push(...lifted);
    }
  }
  return { markups, scales };
}

// ------------------------------------------------------------------ EXPORT
class Res {
  constructor(pdf) { this.pdf = pdf; this.gs = new Map(); this.images = new Map(); this.font = false; }
  gstate(ca, fa, blend) {
    const key = `${ca.toFixed(3)}|${fa.toFixed(3)}|${blend || ''}`;
    if (!this.gs.has(key)) {
      const d = { Type: 'ExtGState', CA: +ca.toFixed(3), ca: +fa.toFixed(3) };
      if (blend) d.BM = blend;
      this.gs.set(key, ['GS' + this.gs.size, d]);
    }
    return this.gs.get(key)[0];
  }
  async image(dataUrl) {
    if (this.images.has(dataUrl)) return this.images.get(dataUrl)[0];
    const [head, body] = dataUrl.split(',');
    let bytes = unb64(body);
    let img;
    if (/image\/jpe?g/.test(head)) img = await this.pdf.embedJpg(bytes);
    else if (/image\/png/.test(head)) img = await this.pdf.embedPng(bytes);
    else { bytes = unb64((await toPngDataUrl(dataUrl)).split(',')[1]); img = await this.pdf.embedPng(bytes); }
    const name = 'Im' + this.images.size;
    this.images.set(dataUrl, [name, img.ref]);
    return name;
  }
  dict() {
    const ctx = this.pdf.context;
    const r = {};
    if (this.gs.size) { const g = {}; for (const [n, d] of this.gs.values()) g[n] = ctx.obj(d); r.ExtGState = ctx.obj(g); }
    if (this.font) r.Font = ctx.obj({
      Helv: ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding' }),
      HeBo: ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica-Bold', Encoding: 'WinAnsiEncoding' }),
    });
    if (this.images.size) { const x = {}; for (const [n, ref] of this.images.values()) x[n] = ref; r.XObject = ctx.obj(x); }
    return ctx.obj(r);
  }
}

async function primsToContent(prims, res) {
  const out = [];
  const w = (s) => out.push(s);
  for (const p of prims || []) {
    if (p.t === 'path') {
      const stroke = p.stroke, fill = p.fill;
      if (!stroke && !fill) continue;
      w('q');
      const ca = stroke ? +(p.ca ?? 1) : 1, fa = fill ? +(p.fa ?? 1) : 1;
      if (ca < 1 || fa < 1 || p.blend) w(`/${res.gstate(ca, fa, p.blend)} gs`);
      if (stroke) {
        w(`${rgb(stroke).map(f).join(' ')} RG`); w(`${f(p.w ?? 1)} w`); w(`${p.cap | 0} J ${p.join | 0} j`);
        if (p.dash) w(`[${p.dash.map(f).join(' ')}] 0 d`);
      }
      if (fill) w(`${rgb(fill).map(f).join(' ')} rg`);
      for (const seg of p.d || []) {
        const nums2 = seg.slice(1).map(f).join(' ');
        if (seg[0] === 'M') w(nums2 + ' m'); else if (seg[0] === 'L') w(nums2 + ' l'); else if (seg[0] === 'C') w(nums2 + ' c'); else if (seg[0] === 'Z') w('h');
      }
      w(stroke && fill ? 'B' : fill ? 'f' : 'S');
      w('Q');
    } else if (p.t === 'text') {
      if (!p.lines || !p.lines.length) continue;
      res.font = true;
      w('q');
      const ca = +(p.ca ?? 1);
      if (ca < 1) w(`/${res.gstate(ca, ca)} gs`);
      w(`${(p.m || [1, 0, 0, 1, 0, 0]).map(f).join(' ')} cm`);
      w(`${rgb(p.color).map(f).join(' ')} rg`);
      w(`BT /${p.bold ? 'HeBo' : 'Helv'} ${f(p.size || 12)} Tf`);
      for (const [x, yd, txt] of p.lines) { w(`1 0 0 1 ${f(x)} ${f(-yd)} Tm`); w(`(${pdfText(txt)}) Tj`); }
      w('ET Q');
    } else if (p.t === 'image' && p.data) {
      const name = await res.image(p.data);
      w('q');
      const ca = +(p.ca ?? 1);
      if (ca < 1) w(`/${res.gstate(ca, ca)} gs`);
      w(`${p.m.map(f).join(' ')} cm /${name} Do Q`);
    }
  }
  return out.join('\n');
}

const SUBTYPE = {
  rect: 'Square', ellipse: 'Circle', line: 'Line', arrow: 'Line', polyline: 'PolyLine', polygon: 'Polygon', cloud: 'Polygon',
  pen: 'Ink', highlighter: 'Ink', textbox: 'FreeText', callout: 'FreeText', note: 'Text', highlight: 'Highlight', underline: 'Underline',
  strikeout: 'StrikeOut', stamp: 'Stamp', image: 'Stamp', m_length: 'Line', m_polylength: 'PolyLine', m_area: 'Polygon',
  m_perimeter: 'PolyLine', m_angle: 'PolyLine', m_count: 'Square', m_rect: 'Polygon', m_radius: 'Circle',
};
const BLOB_DROP = new Set(['prims', 'bbox', 'image', '_sel']);

function measureDict(ctx, scale) {
  if (!scale || !(scale.ptsPerUnit > 0)) return null;
  const unit = scale.unit || 'ft';
  const lab = scale.label || `1 pt = ${f(1 / scale.ptsPerUnit)} ${unit}`;
  const nf = ctx.obj({ U: textObj(unit), C: 1 / scale.ptsPerUnit, D: 100, RT: textObj(''), RD: textObj('.') });
  return ctx.obj({ Type: 'Measure', Subtype: 'RL', R: textObj(lab), X: ctx.obj([nf]), D: ctx.obj([nf]), A: ctx.obj([ctx.obj({ U: textObj('sq ' + unit), C: 1, D: 100 })]) });
}

async function buildAnnotation(pdf, pageRef, m, scale) {
  const ctx = pdf.context;
  const typ = m.type, sub = SUBTYPE[typ];
  if (!sub || !m.bbox) return null;
  const style = m.style || {};
  let [x1, y1, x2, y2] = m.bbox;
  if (x2 - x1 < 0.5) x2 = x1 + 0.5;
  if (y2 - y1 < 0.5) y2 = y1 + 0.5;
  const rect = [x1, y1, x2, y2];
  const res = new Res(pdf);
  const content = await primsToContent(m.prims, res);
  const ap = ctx.flateStream(content, { Type: 'XObject', Subtype: 'Form', BBox: rect, Resources: res.dict() });
  const apRef = ctx.register(ap);

  const a = ctx.obj({ Type: 'Annot', Subtype: sub, Rect: rect });
  a.set(N('F'), PDFNumber.of(4 | (m.locked ? 128 : 0)));
  a.set(N('NM'), textObj(m.id || uid()));
  a.set(N('M'), PDFString.of(pdfDate(m.modified)));
  a.set(N('CreationDate'), PDFString.of(pdfDate(m.created)));
  if (m.author) a.set(N('T'), textObj(m.author));
  if (m.subject) a.set(N('Subj'), textObj(m.subject));
  let contents = m.comment || '';
  if (typ === 'textbox' || typ === 'callout') contents = m.text || '';
  else if (typ.startsWith('m_') && m.measureText) contents = m.measureText + (contents ? '\n' + contents : '');
  else if (['highlight', 'underline', 'strikeout'].includes(typ) && !contents && m.text) contents = m.text;
  if (contents) a.set(N('Contents'), textObj(contents));
  if (style.color && typ !== 'textbox' && typ !== 'callout') a.set(N('C'), ctx.obj(rgb(style.color)));
  const fill = style.fill;
  if (fill && ['rect', 'ellipse', 'polygon', 'cloud', 'm_area', 'm_rect', 'line', 'arrow'].includes(typ)) a.set(N('IC'), ctx.obj(rgb(fill)));
  const op = +(style.opacity ?? 1);
  if (op < 1) a.set(N('CA'), PDFNumber.of(op));
  const bs = ctx.obj({ Type: 'Border', W: +(style.width ?? 1), S: 'S' });
  if (style.dash === 'dashed' || style.dash === 'dotted') { bs.set(N('S'), N('D')); bs.set(N('D'), ctx.obj(style.dash === 'dashed' ? [3, 2] : [1, 2])); }
  if (!['note', 'highlight', 'underline', 'strikeout', 'stamp', 'image'].includes(typ)) a.set(N('BS'), bs);
  if (style.cloud && ['rect', 'polygon', 'cloud', 'ellipse'].includes(typ)) a.set(N('BE'), ctx.obj({ S: 'C', I: +style.cloud }));
  const pts = m.pts || [];
  const flat = (ps) => ctx.obj(ps.flat().map(Number));
  if (sub === 'Line' && pts.length >= 2) {
    a.set(N('L'), flat(pts.slice(0, 2)));
    a.set(N('LE'), ctx.obj([N(HEADS_OUT[style.headStart || 'none'] || 'None'), N(HEADS_OUT[style.headEnd || 'none'] || 'None')]));
    if (typ === 'm_length') { a.set(N('IT'), N('LineDimension')); a.set(N('Cap'), PDFBool.True); }
  } else if ((sub === 'PolyLine' || sub === 'Polygon') && pts.length) {
    a.set(N('Vertices'), flat(pts));
    if (typ === 'm_area' || typ === 'm_rect') a.set(N('IT'), N('PolygonDimension'));
    else if (typ === 'm_polylength' || typ === 'm_perimeter') a.set(N('IT'), N('PolyLineDimension'));
    else if (typ === 'cloud') { a.set(N('IT'), N('PolygonCloud')); if (!a.has(N('BE'))) a.set(N('BE'), ctx.obj({ S: 'C', I: +(style.cloud || 1) })); }
  } else if (sub === 'Ink') {
    a.set(N('InkList'), ctx.obj((m.strokes || []).map((s) => flat(s))));
  } else if ((sub === 'Square' || sub === 'Circle') && m.rect) {
    const r = m.rect;
    a.set(N('RD'), ctx.obj([Math.max(0, r[0] - x1), Math.max(0, r[1] - y1), Math.max(0, x2 - r[2]), Math.max(0, y2 - r[3])]));
  } else if (sub === 'FreeText') {
    const fs = +(style.fontSize || 12);
    a.set(N('DA'), PDFString.of(`/Helv ${f(fs)} Tf ${rgb(style.fontColor || '#000000').map(f).join(' ')} rg`));
    a.set(N('DS'), PDFString.of(`font: Helvetica ${f(fs)}pt; color: ${style.fontColor || '#000000'}`));
    a.set(N('Q'), PDFNumber.of({ left: 0, center: 1, right: 2 }[style.align || 'left'] || 0));
    if (fill) a.set(N('C'), ctx.obj(rgb(fill)));
    const r = m.rect;
    if (r) a.set(N('RD'), ctx.obj([Math.max(0, r[0] - x1), Math.max(0, r[1] - y1), Math.max(0, x2 - r[2]), Math.max(0, y2 - r[3])]));
    if (typ === 'callout' && pts.length >= 2) {
      a.set(N('IT'), N('FreeTextCallout'));
      a.set(N('CL'), flat(pts.slice(0, 2)));
      a.set(N('LE'), N(HEADS_OUT[style.headEnd || 'open'] || 'OpenArrow'));
    }
  } else if (sub === 'Text') {
    a.set(N('Name'), N('Comment')); a.set(N('Open'), PDFBool.False);
  } else if (['Highlight', 'Underline', 'StrikeOut'].includes(sub)) {
    const qp = [];
    for (const [qx1, qy1, qx2, qy2] of m.quads || []) qp.push(qx1, qy2, qx2, qy2, qx1, qy1, qx2, qy1);
    a.set(N('QuadPoints'), ctx.obj(qp));
  } else if (sub === 'Stamp') {
    a.set(N('Name'), N((m.text || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 30) || 'Stamp'));
  }
  if (typ.startsWith('m_')) { const md = measureDict(ctx, scale); if (md) a.set(N('Measure'), md); }
  const blob = {}; for (const [k, v] of Object.entries(m)) if (!BLOB_DROP.has(k)) blob[k] = v;
  a.set(N(PM_KEY), textObj(JSON.stringify(blob)));
  a.set(N('AP'), ctx.obj({ N: apRef }));
  a.set(N('P'), pageRef);
  return { annot: a, apRef };
}

async function writeMarkups(pdf, markups, scales, flatten) {
  const byPage = new Map();
  for (const m of markups || []) { const p = +m.page; if (!byPage.has(p)) byPage.set(p, []); byPage.get(p).push(m); }
  const pages = pdf.getPages();
  for (let pi = 0; pi < pages.length; pi++) {
    const page = pages[pi];
    const sc = scales ? scales[pi] : null;
    if (sc) page.node.set(N(SCALE_KEY), textObj(JSON.stringify(sc)));
    else if (page.node.has(N(SCALE_KEY))) page.node.delete(N(SCALE_KEY));
    const items = byPage.get(pi) || [];
    if (!items.length) continue;
    if (flatten) {
      const ops = [];
      for (const m of items) {
        const b = await buildAnnotation(pdf, page.ref, m, sc);
        if (!b) continue;
        const name = page.node.newXObject('PMfl', b.apRef);
        ops.push(`q ${name.asString()} Do Q`);
      }
      wrapPage(pdf, page, ops.join('\n'));
      continue;
    }
    const existing = page.node.Annots();
    const arr = existing ? existing : pdf.context.obj([]);
    for (const m of items) {
      const b = await buildAnnotation(pdf, page.ref, m, sc);
      if (b) arr.push(pdf.context.register(b.annot));
    }
    page.node.set(N('Annots'), arr);
  }
}

function wrapPage(pdf, page, ops) {
  if (!ops) return;
  const ctx = pdf.context;
  const start = ctx.register(ctx.stream('q\n'));
  const end = ctx.register(ctx.flateStream('\nQ\n' + ops + '\n'));
  const contents = page.node.Contents();
  if (contents instanceof PDFArray) page.node.wrapContentStreams(start, end);
  else {
    const cur = page.node.get(N('Contents'));
    page.node.set(N('Contents'), ctx.obj(cur ? [start, cur, end] : [start, end]));
  }
}

function flattenExisting(pdf) {
  for (const page of pdf.getPages()) {
    const annots = page.node.Annots();
    if (!annots) continue;
    const keep = [], ops = [];
    for (let i = 0; i < annots.size(); i++) {
      const ref = annots.get(i), a = annots.lookup(i);
      const st = a instanceof PDFDict ? nameOf(a.lookup(N('Subtype'))) : null;
      const apd = a instanceof PDFDict ? a.lookup(N('AP')) : null;
      const apN = apd instanceof PDFDict ? apd.get(N('N')) : null;
      const apObj = apN instanceof PDFRef ? pdf.context.lookup(apN) : null;
      if (!st || ['/Link', '/Widget', '/Popup'].includes(st) || !(apObj instanceof PDFStream || apObj instanceof PDFRawStream) || (num(a.lookup(N('F')), 0) & 2)) { keep.push(ref); continue; }
      const bb = nums(apObj.dict.lookup(N('BBox')));
      const r = rectOf(a);
      const mtx = nums(apObj.dict.lookup(N('Matrix')));
      const M = mtx.length === 6 ? mtx : [1, 0, 0, 1, 0, 0];
      const xs = [], ys = [];
      for (const [px, py] of [[bb[0], bb[1]], [bb[2], bb[1]], [bb[0], bb[3]], [bb[2], bb[3]]]) { xs.push(M[0] * px + M[2] * py + M[4]); ys.push(M[1] * px + M[3] * py + M[5]); }
      const tb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const sx = (r[2] - r[0]) / ((tb[2] - tb[0]) || 1), sy = (r[3] - r[1]) / ((tb[3] - tb[1]) || 1);
      const name = page.node.newXObject('PMfx', apN);
      ops.push(`q ${f(sx)} 0 0 ${f(sy)} ${f(r[0] - tb[0] * sx)} ${f(r[1] - tb[1] * sy)} cm ${name.asString()} Do Q`);
    }
    if (ops.length) { wrapPage(pdf, page, ops.join('\n')); page.node.set(N('Annots'), pdf.context.obj(keep)); }
  }
}

function writeOutline(pdf, items) {
  const ctx = pdf.context;
  const cat = pdf.catalog;
  if (!items.length) { cat.delete(N('Outlines')); return; }
  const pages = pdf.getPages();
  const rootRef = ctx.nextRef();
  const nodes = items.map((it) => ({ it, ref: ctx.nextRef(), kids: [], parent: null }));
  const stack = [], top = [];
  for (const nd of nodes) {
    const lvl = Math.max(0, it(nd).level | 0);
    while (stack.length && stack[stack.length - 1].lvl >= lvl) stack.pop();
    if (stack.length) { nd.parent = stack[stack.length - 1].nd; nd.parent.kids.push(nd); } else top.push(nd);
    stack.push({ lvl, nd });
  }
  function it(nd) { return nd.it; }
  const count = (nd) => nd.kids.reduce((s, k) => s + 1 + count(k), 0);
  const emit = (list, parentRef) => list.forEach((nd, i) => {
    const pg = pages[Math.max(0, Math.min(pages.length - 1, nd.it.page | 0))];
    const d = { Title: textObj(nd.it.title || 'Bookmark'), Parent: parentRef, Dest: ctx.obj([pg.ref, N('XYZ'), null, null, null]) };
    if (i > 0) d.Prev = list[i - 1].ref;
    if (i < list.length - 1) d.Next = list[i + 1].ref;
    if (nd.kids.length) { d.First = nd.kids[0].ref; d.Last = nd.kids[nd.kids.length - 1].ref; d.Count = count(nd); }
    ctx.assign(nd.ref, ctx.obj(d));
    emit(nd.kids, nd.ref);
  });
  emit(top, rootRef);
  ctx.assign(rootRef, ctx.obj({ Type: 'Outlines', First: top[0].ref, Last: top[top.length - 1].ref, Count: nodes.length }));
  cat.set(N('Outlines'), rootRef);
}

// ------------------------------------------------------------------ images → PDF
export async function toPngDataUrl(src) {
  const img = await loadImage(src);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || 400; c.height = img.naturalHeight || 300;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
function loadImage(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
async function blobToDataUrl(blob) { return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); }); }

async function imagesToPdf(blobs) {
  const pdf = await PDFDocument.create();
  for (const b of blobs) {
    let url = await blobToDataUrl(b);
    let img;
    if (/^data:image\/jpe?g/.test(url)) img = await pdf.embedJpg(unb64(url.split(',')[1]));
    else { if (!/^data:image\/png/.test(url)) url = await toPngDataUrl(url); img = await pdf.embedPng(unb64(url.split(',')[1])); }
    const w = img.width * 72 / 150, h = img.height * 72 / 150;
    const page = pdf.addPage([w, h]);
    page.drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  if (!pdf.getPageCount()) pdf.addPage([612, 792]);
  return pdf.save();
}
const isPdf = (bytes) => bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;

// ------------------------------------------------------------------ document
export class PdfDoc {
  constructor(name) {
    this.id = shortId();
    this.name = name || 'Untitled.pdf';
    this.path = null;
    this.handle = null;
    this.versions = new Map();
    this.version = 0;
    this.renderCache = new Map();
    this.text = new Map();
  }

  static async open(bytes, name) {
    const d = new PdfDoc(name);
    d.pdf = await loadLib(bytes);
    const r = await extractMarkups(d.pdf);
    d.initialMarkups = r.markups;
    d.initialScales = r.scales;
    await d.commit();
    return d;
  }

  async commit() {
    const bytes = await this.pdf.save({ updateFieldAppearances: false });
    this.version += 1;
    this.versions.set(this.version, bytes);
    while (this.versions.size > MAX_VERSIONS) this.versions.delete(this.versions.keys().next().value);
    await this._loadJs(bytes);
    return this.version;
  }

  async _loadJs(bytes) {
    const oldTask = this.jsTask;
    this.jsTask = pdfjsLib.getDocument({
      data: bytes.slice(), cMapUrl: VENDOR + 'cmaps/', cMapPacked: true, standardFontDataUrl: VENDOR + 'standard_fonts/',
      wasmUrl: VENDOR + 'wasm/', iccUrl: VENDOR + 'iccs/', isEvalSupported: false,
    });
    this.js = await this.jsTask.promise;
    this.pageProxies = [];
    for (let i = 1; i <= this.js.numPages; i++) this.pageProxies.push(await this.js.getPage(i));
    this.text.clear();
    for (const u of this.renderCache.values()) URL.revokeObjectURL(u);
    this.renderCache.clear();
    this._outline = await this._readOutline();
    if (oldTask) Promise.resolve(oldTask.destroy()).catch(() => {});
  }

  async restore(v) {
    const bytes = this.versions.get(v);
    if (!bytes) throw new EngineError(`version ${v} no longer available`, 409);
    this.pdf = await loadLib(bytes);
    this.version = v;
    await this._loadJs(bytes);
    return this.info();
  }

  close() { try { this.jsTask?.destroy(); } catch (e) { /* ignore */ } for (const u of this.renderCache.values()) URL.revokeObjectURL(u); }
  pageCount() { return this.pdf.getPageCount(); }

  pagesInfo() {
    const labels = this._labels || [];
    return this.pageProxies.map((p, i) => {
      const [x0, y0, x1, y1] = p.view;
      return { w: x1 - x0, h: y1 - y0, x0, y0, rotate: ((p.rotate % 360) + 360) % 360, label: labels[i] || String(i + 1) };
    });
  }

  async _readOutline() {
    try { this._labels = await this.js.getPageLabels(); } catch (e) { this._labels = null; }
    const out = [];
    let ol = null;
    try { ol = await this.js.getOutline(); } catch (e) { return out; }
    const walk = async (items, lvl) => {
      for (const it of items || []) {
        let page = null;
        try {
          let dest = it.dest;
          if (typeof dest === 'string') dest = await this.js.getDestination(dest);
          if (Array.isArray(dest) && dest[0] != null) page = typeof dest[0] === 'number' ? dest[0] : await this.js.getPageIndex(dest[0]);
        } catch (e) { /* ignore */ }
        out.push({ title: it.title, level: lvl, page });
        await walk(it.items, lvl + 1);
      }
    };
    await walk(ol, 0);
    return out;
  }

  info() { return { id: this.id, name: this.name, path: this.path, version: this.version, pages: this.pagesInfo(), outline: this._outline || [] }; }

  // ---------------------------------------------------------------- render
  async renderCanvas(page, scale, tile = null, grayscale = false) {
    const p = this.pageProxies[page];
    const vp = p.getViewport({ scale });
    const c = document.createElement('canvas');
    const W = tile ? tile[2] : Math.max(1, Math.floor(vp.width)), H = tile ? tile[3] : Math.max(1, Math.floor(vp.height));
    c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: grayscale });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    await p.render({ canvasContext: ctx, canvas: c, viewport: vp, transform: tile ? [1, 0, 0, 1, -tile[0], -tile[1]] : undefined, annotationMode: pdfjsLib.AnnotationMode.ENABLE, background: '#ffffff' }).promise;
    return c;
  }

  async render(page, scale, tile = null, fmt = 'png') {
    const key = [this.version, page, scale, tile && tile.join(','), fmt].join('|');
    const hit = this.renderCache.get(key);
    if (hit) { this.renderCache.delete(key); this.renderCache.set(key, hit); return hit; }
    const c = await this.renderCanvas(page, scale, tile);
    const blob = await new Promise((res) => c.toBlob(res, fmt === 'jpeg' ? 'image/jpeg' : 'image/png', 0.85));
    const url = URL.createObjectURL(blob);
    this.renderCache.set(key, url);
    while (this.renderCache.size > 300) { const k = this.renderCache.keys().next().value; URL.revokeObjectURL(this.renderCache.get(k)); this.renderCache.delete(k); }
    return url;
  }

  // ---------------------------------------------------------------- text
  async chars(page) {
    if (this.text.has(page)) return this.text.get(page);
    const tc = await this.pageProxies[page].getTextContent();
    const cv = document.createElement('canvas').getContext('2d');
    const chars = [];
    let lastY = null, lastX = null;
    for (const it of tc.items) {
      if (!('str' in it)) continue;
      const s = it.str;
      const [a, b, c, d, e, fy] = it.transform;
      const fh = Math.hypot(c, d) || it.height || 10;
      let ux = a, uy = b; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
      const vx = -uy, vy = ux;
      if (s.length) {
        if (lastY != null && chars.length && chars[chars.length - 1].c !== '\n' && chars[chars.length - 1].c !== ' ') {
          const gap = Math.abs(fy - lastY) > fh * 0.5 ? '\n' : (Math.abs(e - lastX) > fh * 0.15 ? ' ' : '');
          if (gap) chars.push({ c: gap, box: null });
        }
        cv.font = `${100}px Helvetica, Arial, sans-serif`;
        const total = cv.measureText(s).width || 1;
        const W = it.width || total / 100 * fh;
        let acc = 0;
        for (const ch of s) {
          const cw = cv.measureText(ch).width / total * W;
          const x0 = acc, x1 = acc + cw; acc = x1;
          const corners = [[x0, -0.22 * fh], [x1, -0.22 * fh], [x1, 0.88 * fh], [x0, 0.88 * fh]].map(([px, py]) => [e + ux * px + vx * py, fy + uy * px + vy * py]);
          const xs = corners.map((q) => q[0]), ys = corners.map((q) => q[1]);
          chars.push({ c: ch, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], line: `${Math.round(fy)}:${Math.round(e)}` });
        }
        lastY = fy; lastX = e + ux * W;
      }
      if (it.hasEOL) { chars.push({ c: '\n', box: null }); lastY = null; }
    }
    // a run id per visual line for rect merging
    let run = 0;
    for (let i = 0; i < chars.length; i++) { if (chars[i].c === '\n') run++; chars[i].run = run; }
    const text = chars.map((x) => x.c).join('');
    const r = { chars, text };
    this.text.set(page, r);
    return r;
  }

  static _rectsFor(chars, a, b) {
    const rects = [];
    let cur = null, curRun = null;
    for (let i = a; i <= b; i++) {
      const ch = chars[i];
      if (!ch.box) { if (ch.c === '\n') { if (cur) rects.push(cur); cur = null; } continue; }
      if (/\s/.test(ch.c)) continue;   // spaces can span wide gaps between words
      const bx = ch.box;
      const sameLine = cur && curRun === ch.run && Math.abs((cur[1] + cur[3]) / 2 - (bx[1] + bx[3]) / 2) < (bx[3] - bx[1]) * 0.6;
      if (sameLine) cur = [Math.min(cur[0], bx[0]), Math.min(cur[1], bx[1]), Math.max(cur[2], bx[2]), Math.max(cur[3], bx[3])];
      else { if (cur) rects.push(cur); cur = [...bx]; curRun = ch.run; }
    }
    if (cur) rects.push(cur);
    return rects;
  }

  static _nearest(chars, x, y, maxd) {
    let best = null, bd = maxd * maxd;
    for (let i = 0; i < chars.length; i++) {
      const b = chars[i].box; if (!b) continue;
      const cx = Math.min(Math.max(x, b[0]), b[2]), cy = Math.min(Math.max(y, b[1]), b[3]);
      const d = (cx - x) ** 2 + (cy - y) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  async textSelect(page, x1, y1, x2, y2, mode = 'flow') {
    const { chars } = await this.chars(page);
    if (!chars.length) return { rects: [], text: '' };
    let a, b;
    if (mode === 'box') {
      const lx = Math.min(x1, x2), hx = Math.max(x1, x2), ly = Math.min(y1, y2), hy = Math.max(y1, y2);
      const idx = chars.map((c, i) => (c.box && (c.box[0] + c.box[2]) / 2 >= lx && (c.box[0] + c.box[2]) / 2 <= hx && (c.box[1] + c.box[3]) / 2 >= ly && (c.box[1] + c.box[3]) / 2 <= hy ? i : -1)).filter((i) => i >= 0);
      if (!idx.length) return { rects: [], text: '' };
      a = idx[0]; b = idx[idx.length - 1];
    } else {
      a = PdfDoc._nearest(chars, x1, y1, 6) ?? PdfDoc._nearest(chars, x1, y1, 30);
      b = PdfDoc._nearest(chars, x2, y2, 6) ?? PdfDoc._nearest(chars, x2, y2, 30);
      if (a != null && b == null) b = PdfDoc._nearest(chars, x2, y2, 1e5);
      else if (b != null && a == null) a = PdfDoc._nearest(chars, x1, y1, 1e5);
      if (a == null || b == null) return { rects: [], text: '' };
      if (a > b) [a, b] = [b, a];
    }
    return { rects: PdfDoc._rectsFor(chars, a, b), text: chars.slice(a, b + 1).map((c) => c.c).join('') };
  }

  async hasText(page, x, y) { const { chars } = await this.chars(page); return PdfDoc._nearest(chars, x, y, 3) != null; }
  async pageText(page) { return (await this.chars(page)).text; }

  async search(q, matchCase = false, word = false, limit = 2000) {
    const out = [];
    if (!q) return out;
    const needle = matchCase ? q : q.toLowerCase();
    for (let p = 0; p < this.pageProxies.length; p++) {
      const { chars, text } = await this.chars(p);
      const hay = matchCase ? text : text.toLowerCase();
      let i = hay.indexOf(needle);
      while (i >= 0) {
        const okWord = !word || ((i === 0 || !/\w/.test(hay[i - 1])) && (i + needle.length >= hay.length || !/\w/.test(hay[i + needle.length])));
        if (okWord) {
          const rects = PdfDoc._rectsFor(chars, i, i + needle.length - 1);
          if (rects.length) out.push({ page: p, rects, context: text.slice(Math.max(0, i - 30), i + needle.length + 30).replace(/\s+/g, ' ') });
          if (out.length >= limit) return out;
        }
        i = hay.indexOf(needle, i + Math.max(1, needle.length));
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- page ops
  async rotatePages(pages, delta) {
    for (const i of pages) { const pg = this.pdf.getPage(i); pg.setRotation(degrees(((pg.getRotation().angle + delta) % 360 + 360) % 360)); }
    await this.commit();
    return { map: [...Array(this.pageCount()).keys()] };
  }
  async deletePages(pages) {
    const n = this.pageCount();
    const set = new Set(pages);
    if (set.size >= n) throw new EngineError('Cannot delete every page in the document');
    [...set].sort((a, b) => b - a).forEach((i) => this.pdf.removePage(i));
    const map = []; let k = 0;
    for (let i = 0; i < n; i++) map.push(set.has(i) ? -1 : k++);
    await this.commit();
    return { map };
  }
  async movePages(order) {
    const n = this.pageCount();
    if ([...order].sort((a, b) => a - b).some((v, i) => v !== i)) throw new EngineError('bad page order');
    const pages = this.pdf.getPages();
    for (let i = n - 1; i >= 0; i--) this.pdf.removePage(i);
    order.forEach((old, k) => this.pdf.insertPage(k, pages[old]));
    const map = new Array(n);
    order.forEach((old, k) => { map[old] = k; });
    await this.commit();
    return { map };
  }
  async insertBlank(at, w, h, count = 1) {
    const n = this.pageCount();
    if (!(w && h)) {
      const ref = this.pdf.getPage(Math.min(Math.max(at - 1, 0), n - 1));
      const cb = ref.getCropBox();
      [w, h] = ref.getRotation().angle % 180 ? [cb.height, cb.width] : [cb.width, cb.height];
    }
    for (let k = 0; k < count; k++) this.pdf.insertPage(at + k, [w || 612, h || 792]);
    await this.commit();
    return { map: [...Array(n).keys()].map((i) => (i < at ? i : i + count)) };
  }
  async insertDocument(at, bytes, pages = null) {
    const src = await loadLib(bytes);
    const ex = await extractMarkups(src);
    const sel = pages && pages.length ? pages : [...Array(src.getPageCount()).keys()];
    const n = this.pageCount();
    const copied = await this.pdf.copyPages(src, sel);
    copied.forEach((pg, k) => this.pdf.insertPage(at + k, pg));
    const pos = new Map(sel.map((old, k) => [old, at + k]));
    const markups = ex.markups.filter((m) => pos.has(m.page)).map((m) => ({ ...m, page: pos.get(m.page), id: uid() }));
    const scales = {};
    for (const [k, v] of Object.entries(ex.scales)) if (pos.has(+k)) scales[pos.get(+k)] = v;
    await this.commit();
    return { map: [...Array(n).keys()].map((i) => (i < at ? i : i + sel.length)), markups, scales };
  }
  async cropPages(pages, box) {
    for (const i of pages) {
      const pg = this.pdf.getPage(i);
      if (!box) pg.node.delete(N('CropBox'));
      else pg.setCropBox(box[0], box[1], box[2] - box[0], box[3] - box[1]);
    }
    await this.commit();
    return { map: [...Array(this.pageCount()).keys()] };
  }
  async setOutline(items) {
    writeOutline(this.pdf, items);
    await this.commit();
    return this._outline;
  }

  // ---------------------------------------------------------------- output
  async buildOutput(markups, scales, { flatten = false, pages = null, flattenAll = false } = {}) {
    let out = await loadLib(this.versions.get(this.version));
    let mk = markups || [];
    let sc = {}; for (const [k, v] of Object.entries(scales || {})) sc[+k] = v;
    if (pages) {
      const np = await PDFDocument.create();
      const copied = await np.copyPages(out, pages);
      copied.forEach((pg) => np.addPage(pg));
      const remap = new Map(pages.map((old, k) => [old, k]));
      mk = mk.filter((m) => remap.has(m.page)).map((m) => ({ ...m, page: remap.get(m.page) }));
      const ns = {}; for (const [k, v] of Object.entries(sc)) if (remap.has(+k)) ns[remap.get(+k)] = v;
      sc = ns;
      out = np;
    }
    await writeMarkups(out, mk, sc, flatten);
    if (flattenAll) flattenExisting(out);
    out.setProducer('FreePDF');
    out.setCreator(out.getCreator() || 'FreePDF');
    return out.save({ updateFieldAppearances: false });
  }
}

async function loadLib(bytes) {
  try { return await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false }); }
  catch (e) { throw new EngineError('Could not read this PDF: ' + e.message); }
}

// ------------------------------------------------------------------ compare
async function grayPair(da, pa, db, pb, width) {
  const ia = da.pagesInfo()[pa], ib = db.pagesInfo()[pb];
  const wa = ia.rotate % 180 ? ia.h : ia.w, wb = ib.rotate % 180 ? ib.h : ib.w;
  const A = await da.renderCanvas(pa, width / wa, null, true);
  let B = await db.renderCanvas(pb, width / wb, null, true);
  if (B.width !== A.width || B.height !== A.height) {
    const c = document.createElement('canvas'); c.width = A.width; c.height = A.height;
    c.getContext('2d').drawImage(B, 0, 0, A.width, A.height); B = c;
  }
  const g = (cv) => { const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, A.width, A.height).data; const o = new Uint8Array(A.width * A.height); for (let i = 0; i < o.length; i++) o[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000; return o; };
  return { A: g(A), B: g(B), W: A.width, H: A.height, sb: width / wb };
}

async function overlayPdf(da, pa, db, pb, colA = '#d32020', colB = '#1d5fd6') {
  const { A, B, W, H } = await grayPair(da, pa, db, pb, 2400);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'); const id = ctx.createImageData(W, H);
  const ca = rgb(colA).map((v) => v * 255), cb = rgb(colB).map((v) => v * 255);
  for (let i = 0; i < W * H; i++) {
    const fa = (255 - A[i]) / 255, fb = (255 - B[i]) / 255;
    for (let k = 0; k < 3; k++) {
      const la = 255 - fa * (255 - ca[k]), lb = 255 - fb * (255 - cb[k]);
      id.data[i * 4 + k] = la * lb / 255;
    }
    id.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  const info = da.pagesInfo()[pa];
  const w = info.rotate % 180 ? info.h : info.w, h = info.rotate % 180 ? info.w : info.h;
  const pdf = await PDFDocument.create();
  const img = await pdf.embedPng(unb64(c.toDataURL('image/png').split(',')[1]));
  pdf.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
  return pdf.save();
}

async function diffRegions(da, pa, db, pb, sensitivity = 0.5) {
  const width = 3000;
  const { A, B, W, H, sb } = await grayPair(da, pa, db, pb, width);
  const thr = 40 + (1 - sensitivity) * 120;
  const cell = 8, gw = Math.ceil(W / cell), gh = Math.ceil(H / cell);
  const grid = new Uint8Array(gw * gh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (Math.abs(A[i] - B[i]) > thr) grid[((y / cell) | 0) * gw + ((x / cell) | 0)] = 1;
  }
  // grow regions so nearby changes merge (like the desktop MaxFilter)
  const grow = Math.max(1, Math.round(width / 160 / cell));
  const g2 = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (grid[y * gw + x]) {
    for (let dy = -grow; dy <= grow; dy++) for (let dx = -grow; dx <= grow; dx++) {
      const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) g2[yy * gw + xx] = 1;
    }
  }
  const seen = new Uint8Array(gw * gh), boxes = [];
  for (let s = 0; s < gw * gh; s++) {
    if (!g2[s] || seen[s]) continue;
    const stack = [s]; seen[s] = 1;
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    while (stack.length) {
      const k = stack.pop(); const y = (k / gw) | 0, x = k % gw;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const nk = ny * gw + nx; if (g2[nk] && !seen[nk]) { seen[nk] = 1; stack.push(nk); }
      }
    }
    const pad = 4;
    boxes.push([(x0 * cell - pad) / sb, (y0 * cell - pad) / sb, ((x1 + 1) * cell - x0 * cell + 2 * pad) / sb, ((y1 + 1) * cell - y0 * cell + 2 * pad) / sb]);
  }
  return boxes;
}

// ------------------------------------------------------------------ the engine (API surface used by the UI)
export class Engine {
  constructor() { this.docs = new Map(); }
  doc(id) { const d = this.docs.get(id); if (!d) throw new EngineError('Document is not open', 404); return d; }
  payload(d) { return { ...d.info(), markups: d.initialMarkups || [], scales: d.initialScales || {} }; }

  async openBytes(bytes, name) {
    bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (!isPdf(bytes)) {
      try { bytes = new Uint8Array(await imagesToPdf([new Blob([bytes])])); name = name.replace(/\.[^.]+$/, '') + '.pdf'; } catch (e) { throw new EngineError('Not a PDF or image file'); }
    }
    const d = await PdfDoc.open(bytes, name);
    this.docs.set(d.id, d);
    return d;
  }
  async newDoc(w = 612, h = 792, pages = 1) {
    const pdf = await PDFDocument.create();
    for (let i = 0; i < pages; i++) pdf.addPage([w, h]);
    return this.openBytes(await pdf.save(), 'Untitled.pdf');
  }
  async combine(files, name = 'Combined.pdf') {
    const toBytes = async (f) => { let b = new Uint8Array(await f.arrayBuffer()); if (!isPdf(b)) b = new Uint8Array(await imagesToPdf([f])); return b; };
    const d = await this.openBytes(await toBytes(files[0]), name);
    const mk = [...d.initialMarkups], sc = { ...d.initialScales };
    for (const f of files.slice(1)) {
      const r = await d.insertDocument(d.pageCount(), await toBytes(f));
      mk.push(...r.markups); Object.assign(sc, r.scales);
    }
    d.initialMarkups = mk; d.initialScales = sc;
    return d;
  }
  async pageOp(d, b) {
    let r;
    switch (b.op) {
      case 'rotate': r = await d.rotatePages(b.pages, b.delta ?? 90); break;
      case 'delete': r = await d.deletePages(b.pages); break;
      case 'move': r = await d.movePages(b.order); break;
      case 'blank': r = await d.insertBlank(b.at, b.w, b.h, b.count || 1); break;
      case 'insert_file': {
        let bytes = new Uint8Array(await b.file.arrayBuffer());
        if (!isPdf(bytes)) bytes = new Uint8Array(await imagesToPdf([b.file]));
        r = await d.insertDocument(b.at, bytes, b.pages); break;
      }
      case 'insert_doc': {
        const other = this.doc(b.src);
        r = await d.insertDocument(b.at, await other.buildOutput(b.markups, b.scales), b.pages); break;
      }
      case 'crop': r = await d.cropPages(b.pages, b.box); break;
      default: throw new EngineError('unknown page op');
    }
    r.info = d.info();
    return r;
  }
  overlay = overlayPdf;
  diff = diffRegions;
}

export const engine = new Engine();
