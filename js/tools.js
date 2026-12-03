// Interaction: tools for drawing markups, selecting, editing and measuring.
import * as api from './api.js';
import * as G from './geom.js';

const HANDLE = 5;          // handle half-size in px
const SNAP_PX = 9;

const DRAG_RECT = new Set(['rect', 'ellipse', 'textbox', 'm_rect', 'stamp', 'image', 'snapshot', 'zoom']);
const TEXT_MARKUP = new Set(['highlight', 'underline', 'strikeout', 'textsel']);
const MULTI_PT = { polyline: 0, polygon: 0, cloud: 0, m_polylength: 0, m_area: 0, m_perimeter: 0, line: 2, arrow: 2, m_length: 2, m_angle: 3, calibrate: 2 };
const FREEHAND = new Set(['pen', 'highlighter', 'eraser']);
const ONE_SHOT = new Set(['textbox', 'callout', 'note', 'stamp', 'image', 'snapshot', 'calibrate']);

export const TOOL_LIST = [
  // id, label, key, icon
  ['select', 'Select', 'V'], ['pan', 'Pan', 'Shift+G'], ['zoom', 'Zoom Area', 'Shift+Z'], ['textsel', 'Select Text', 'Shift+T'],
  ['textbox', 'Text Box', 'T'], ['callout', 'Callout', 'Q'], ['note', 'Note', 'N'],
  ['highlight', 'Highlight', 'H'], ['underline', 'Underline', 'U'], ['strikeout', 'Strikeout', 'K'],
  ['pen', 'Pen', 'P'], ['highlighter', 'Highlighter', 'I'], ['eraser', 'Eraser', 'Shift+E'],
  ['line', 'Line', 'L'], ['arrow', 'Arrow', 'A'], ['polyline', 'Polyline', 'O'],
  ['rect', 'Rectangle', 'R'], ['ellipse', 'Ellipse', 'E'], ['polygon', 'Polygon', 'G'], ['cloud', 'Cloud', 'C'],
  ['stamp', 'Stamp', 'S'], ['image', 'Image', 'Shift+I'], ['snapshot', 'Snapshot', 'Shift+C'],
  ['calibrate', 'Calibrate', 'Shift+B'], ['m_length', 'Length', 'Shift+L'], ['m_polylength', 'Polylength', 'Shift+O'],
  ['m_area', 'Area', 'Shift+A'], ['m_rect', 'Rectangle Area', 'Shift+R'], ['m_perimeter', 'Perimeter', 'Shift+P'],
  ['m_angle', 'Angle', 'Shift+N'], ['m_count', 'Count', 'Shift+K'],
];

export class Tools {
  constructor(app) {
    this.app = app;
    this.active = 'select';
    this.preset = null;        // {style, subject, text, label, ...} from tool chest
    this.draft = null;
    this.drag = null;
    this.space = false;
    this.lastPointer = null;
    this.reuse = true;
    this.snap = true;
    this.ortho = false;
    this.countId = null;
    this.inkGroup = null;
    this.stamp = G.STAMPS[0];
    this.stampSub = true;
    this.pendingImage = null;
    const prefs = app.config.prefs || {};
    this.styles = {};
    for (const t of Object.keys(G.DEFAULT_STYLES)) this.styles[t] = { ...G.DEFAULT_STYLES[t], ...((prefs.styles || {})[t] || {}) };
    if (prefs.reuse !== undefined) this.reuse = prefs.reuse;
    if (prefs.snap !== undefined) this.snap = prefs.snap;
  }

  // listen on a pane's viewport; interacting with a pane makes it the active one
  attach(viewer) {
    const el = viewer.el, app = this.app;
    const activate = (e) => { if (app.viewer !== viewer) { this.finishDraft(true); app.setActivePane(viewer); } };
    el.addEventListener('pointerdown', (e) => { activate(e); this.down(e); });
    el.addEventListener('pointermove', (e) => { if (app.viewer === viewer || this.drag) this.move(e); });
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.up(e));
    el.addEventListener('dblclick', (e) => { if (app.viewer === viewer) this.dbl(e); });
    el.addEventListener('contextmenu', (e) => { activate(e); this.context(e); });
    el.addEventListener('pointerleave', () => app.status.setCoords(null));
    el.dataset.tool = this.active;
  }

  setToolAttr(id) { for (const v of this.app.viewers) v.el.dataset.tool = id; }

  get doc() { return this.app.doc; }
  get viewer() { return this.app.viewer; }
  get zoom() { return this.doc ? this.doc.zoom : 1; }

  // ---------------------------------------------------------------- tool switching
  setTool(id, preset = null) {
    this.finishDraft(true);
    this.cancelTextEdit(false);
    if (this.active === 'textsel' && id !== 'textsel') { this.viewer.textSel = null; this.viewer.drawOverlays(); }
    this.active = id;
    this.preset = preset;
    this.countId = null;
    this.inkGroup = null;
    this.setToolAttr(id);
    if (id === 'image' && !this.pendingImage) this.app.pickImage();
    if (id === 'stamp' && preset && preset.text) this.stamp = { text: preset.text, color: preset.style?.color || this.stamp.color };
    this.app.onToolChange();
  }

  styleFor(type) {
    const s = { ...this.styles[type] };
    if (this.preset && this.preset.type === type && this.preset.style) Object.assign(s, this.preset.style);
    if (type === 'stamp' && this.stamp) s.color = this.stamp.color;
    return s;
  }

  setToolStyle(type, patch) {
    Object.assign(this.styles[type], patch);
    if (this.preset && this.preset.type === type && this.preset.style) Object.assign(this.preset.style, patch);
    const prefs = this.app.config.prefs || (this.app.config.prefs = {});
    prefs.styles = prefs.styles || {};
    prefs.styles[type] = { ...(prefs.styles[type] || {}), ...patch };
    this.app.saveConfigSoon();
  }

  newMarkup(type, page, geom) {
    const now = new Date().toISOString();
    const pre = this.preset && this.preset.type === type ? this.preset : {};
    const m = {
      id: G.uid(), type, page, ...geom,
      style: this.styleFor(type),
      subject: pre.subject || G.TYPE_INFO[type].subject,
      author: this.app.config.author || '',
      created: now, modified: now, status: '', comment: '', label: pre.label || '',
    };
    if (pre.text && type !== 'stamp') m.text = pre.text;
    if (G.TEXT_ROT_TYPES.has(type)) m.rot = this.doc.pages[page]?.rotate || 0;
    return m;
  }

  // ---------------------------------------------------------------- pointer helpers
  pt(e, clamp = true) {
    const p = this.viewer.pageAt(e.clientX, e.clientY, clamp);
    return p;
  }

  // snapping to markup vertices and ortho constraint
  adjust(p, prev, e) {
    if (!p) return p;
    const d = this.doc, z = d.zoom, pi = d.pages[p.page];
    let x = p.x, y = p.y, snapped = false;
    if (this.snap && !e.altKey) {
      let best = SNAP_PX / z;
      for (const m of d.markups) {
        if (m.page !== p.page || (this.draft && m.id === this.draft.id)) continue;
        const cands = m.pts ? m.pts : m.rect ? G.rectPts(m.rect) : [];
        for (const c of cands) {
          const dd = Math.hypot(c[0] - p.x, c[1] - p.y);
          if (dd < best) { best = dd; x = c[0]; y = c[1]; snapped = true; }
        }
      }
      if (this.draft && this.draft.pts && this.draft.pts.length > 2 && G.TYPE_INFO[this.draft.type]?.closed) {
        const f = this.draft.pts[0];
        if (Math.hypot(f[0] - p.x, f[1] - p.y) < SNAP_PX / z) { x = f[0]; y = f[1]; snapped = true; }
      }
    }
    if (!snapped && prev && (e.shiftKey || this.ortho)) {
      // constrain to 45° steps in display space
      const [PX, PY] = G.toDisp(pi, z, prev[0], prev[1]);
      const [X, Y] = G.toDisp(pi, z, x, y);
      const ang = Math.atan2(Y - PY, X - PX);
      const step = Math.PI / 4;
      const a = Math.round(ang / step) * step;
      const L = Math.hypot(X - PX, Y - PY);
      [x, y] = G.toUser(pi, z, PX + L * Math.cos(a), PY + L * Math.sin(a));
    }
    return { ...p, x, y, snapped };
  }

  // ---------------------------------------------------------------- events
  down(e) {
    if (!this.doc) return;
    if (e.target.closest('.text-editor')) return;
    if (this.textEdit) this.commitTextEdit();
    this.viewer.el.focus({ preventScroll: true });
    // middle button or space → pan
    if (e.button === 1 || (e.button === 0 && (this.space || this.active === 'pan'))) {
      e.preventDefault();
      this.drag = { kind: 'pan', x: e.clientX, y: e.clientY, sl: this.viewer.el.scrollLeft, st: this.viewer.el.scrollTop };
      this.viewer.el.setPointerCapture(e.pointerId);
      this.viewer.el.classList.add('panning');
      return;
    }
    if (e.button !== 0) return;
    // our own double-click detection (pointer capture suppresses dblclick)
    const now = performance.now();
    const isDbl = this._lastDown && now - this._lastDown.t < 400 && Math.hypot(e.clientX - this._lastDown.x, e.clientY - this._lastDown.y) < 6;
    this._lastDown = isDbl ? null : { t: now, x: e.clientX, y: e.clientY };
    if (isDbl && (this.draft?.pts || this.active === 'select')) { e.preventDefault(); this._dblHandled = now; this.dbl(e); return; }
    const p = this.pt(e, false);
    const t = this.active;

    if (t === 'select') return this.selectDown(e, p);
    if (!p) return;
    e.preventDefault();
    this.viewer.el.setPointerCapture(e.pointerId);

    if (FREEHAND.has(t)) {
      this.drag = { kind: 'ink', page: p.page, pts: [[p.x, p.y]] };
      if (t === 'eraser') { this.drag.erased = new Set(); this.eraseAt(p); }
      return;
    }
    if (t === 'note') {
      const S = 20 / 1; // note icon is 20pt square
      const [X, Y] = [p.X, p.Y];
      const r = G.dispRectToUser(this.doc.pages[p.page], this.zoom, [X, Y, X + S * this.zoom, Y + S * this.zoom]);
      const m = this.doc.add(this.newMarkup('note', p.page, { rect: r }), 'Add note');
      this.afterCreate(m, true);
      this.app.props.focusComment();
      return;
    }
    if (t === 'm_count') {
      const q = this.adjust(p, null, e);
      const cur = this.countId && this.doc.byId(this.countId);
      if (cur && cur.page === q.page) {
        this.doc.update([cur.id], (m) => { m.pts = [...m.pts, [q.x, q.y]]; }, 'Count');
      } else {
        const m = this.doc.add(this.newMarkup('m_count', q.page, { pts: [[q.x, q.y]] }), 'Count');
        this.countId = m.id;
      }
      this.app.onMarkupsChanged();
      return;
    }
    if (t === 'callout') {
      if (!this.draft) {
        this.draft = { type: 'callout', page: p.page, tip: [p.x, p.y] };
        this.drawDraft(p);
      } else if (this.draft.page === p.page) {
        this.finishCallout(p);
      }
      return;
    }
    if (t in MULTI_PT) {
      const q = this.adjust(p, this.draft?.pts?.at(-1), e);
      if (!this.draft || this.draft.page !== p.page) {
        this.draft = { type: t, page: p.page, pts: [[q.x, q.y]], downAt: [e.clientX, e.clientY], fixedN: MULTI_PT[t] };
      } else {
        // closing click on first point finishes closed shapes
        const first = this.draft.pts[0];
        if (this.draft.pts.length > 2 && G.TYPE_INFO[t]?.closed && Math.hypot(first[0] - q.x, first[1] - q.y) < 1e-6) {
          this.finishDraft(); return;
        }
        this.draft.pts.push([q.x, q.y]);
        if (this.draft.fixedN && this.draft.pts.length >= this.draft.fixedN) { this.finishDraft(); return; }
      }
      this.draft.cursor = [q.x, q.y];
      this.drawDraft();
      return;
    }
    if (DRAG_RECT.has(t) || TEXT_MARKUP.has(t)) {
      this.drag = { kind: 'rect', page: p.page, a: [p.X, p.Y], b: [p.X, p.Y], ua: [p.x, p.y], ub: [p.x, p.y], tool: t };
      if (TEXT_MARKUP.has(t)) { this.viewer.textSel = null; }
      return;
    }
  }

  move(e) {
    if (!this.doc) return;
    const p = this.pt(e, false);
    if (p) { this.lastPointer = p; this.app.status.setCoords(p); } else this.app.status.setCoords(null);
    const d = this.drag;
    if (d) {
      if (d.kind === 'pan') {
        this.viewer.el.scrollLeft = d.sl - (e.clientX - d.x);
        this.viewer.el.scrollTop = d.st - (e.clientY - d.y);
        return;
      }
      const pp = this.viewer.pageAt(e.clientX, e.clientY, true);
      if (!pp) return;
      if (d.kind === 'ink') {
        if (pp.page !== d.page) return;
        const last = d.pts[d.pts.length - 1];
        if (Math.hypot(pp.x - last[0], pp.y - last[1]) * this.zoom < 1.5) return;
        d.pts.push([pp.x, pp.y]);
        if (this.active === 'eraser') { this.eraseAt(pp); this.drawEraser(pp); return; }
        const m = this.newMarkup(this.active, d.page, { strokes: [d.pts] });
        this.viewer.setTemp(d.page, G.primsToSvg(G.buildPrims(m, this.viewer.ctx(d.page)).prims));
        return;
      }
      if (d.kind === 'rect') {
        if (pp.page !== d.page) {
          const l = this.doc.layout[d.page];
          const r = this.viewer.inner.getBoundingClientRect();
          pp.X = Math.max(0, Math.min(l.w, e.clientX - r.left - l.x));
          pp.Y = Math.max(0, Math.min(l.h, e.clientY - r.top - l.y));
          [pp.x, pp.y] = G.toUser(this.doc.pages[d.page], this.zoom, pp.X, pp.Y);
        }
        d.b = [pp.X, pp.Y]; d.ub = [pp.x, pp.y];
        if (e.shiftKey && !TEXT_MARKUP.has(d.tool)) {
          const s = Math.max(Math.abs(d.b[0] - d.a[0]), Math.abs(d.b[1] - d.a[1]));
          d.b = [d.a[0] + Math.sign(d.b[0] - d.a[0] || 1) * s, d.a[1] + Math.sign(d.b[1] - d.a[1] || 1) * s];
          d.ub = G.toUser(this.doc.pages[d.page], this.zoom, d.b[0], d.b[1]);
        }
        this.drawRectDrag();
        return;
      }
      if (d.kind === 'marquee') {
        d.b = [pp.X, pp.Y]; d.page2 = pp.page;
        const [x1, y1] = [Math.min(d.a[0], d.b[0]), Math.min(d.a[1], d.b[1])];
        const [x2, y2] = [Math.max(d.a[0], d.b[0]), Math.max(d.a[1], d.b[1])];
        this.viewer.setTempDisp(d.page, `<rect class="marquee" x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}"/>`);
        return;
      }
      if (d.kind === 'move' || d.kind === 'handle') return this.editDrag(e, pp);
      return;
    }
    // hover
    if (this.draft && p) {
      if (this.draft.page === p.page) {
        const q = this.adjust(p, this.draft.pts?.at(-1) || this.draft.tip, e);
        this.draft.cursor = [q.x, q.y];
        this.drawDraft(q);
      }
      return;
    }
    if (this.active === 'select' && p) this.hoverCursor(p);
    if (this.active === 'eraser' && p) this.drawEraser(p);
  }

  up(e) {
    const d = this.drag;
    if (!d) {
      // click-and-drag for 2-point tools: finish on release if moved
      if (this.draft && this.draft.fixedN === 2 && this.draft.pts.length === 1 && this.draft.downAt) {
        const moved = Math.hypot(e.clientX - this.draft.downAt[0], e.clientY - this.draft.downAt[1]);
        if (moved > 6) {
          const p = this.viewer.pageAt(e.clientX, e.clientY, true);
          const q = this.adjust(p, this.draft.pts[0], e);
          if (q && q.page === this.draft.page) { this.draft.pts.push([q.x, q.y]); this.finishDraft(); }
        }
        if (this.draft) this.draft.downAt = null;
      }
      return;
    }
    this.drag = null;
    try { this.viewer.el.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (d.kind === 'pan') { this.viewer.el.classList.remove('panning'); return; }
    if (d.kind === 'ink') return this.finishInk(d);
    if (d.kind === 'rect') return this.finishRect(d, e);
    if (d.kind === 'marquee') return this.finishMarquee(d, e);
    if (d.kind === 'move' || d.kind === 'handle') return this.finishEdit(d);
  }

  dbl(e) {
    if (!this.doc) return;
    if (e.type === 'dblclick' && this._dblHandled && performance.now() - this._dblHandled < 500) return;
    if (this.draft && this.draft.pts) {
      // the double click added a duplicate point - remove it
      const pts = this.draft.pts;
      if (pts.length >= 2) {
        const a = pts[pts.length - 1], b = pts[pts.length - 2];
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) * this.zoom < 4) pts.pop();
      }
      this.finishDraft();
      return;
    }
    if (this.active !== 'select') return;
    const p = this.pt(e, false);
    if (!p) return;
    const m = this.hit(p);
    if (!m) return;
    if (m.type === 'textbox' || m.type === 'callout') this.startTextEdit(m);
    else if (m.type === 'stamp') this.app.dialogs.stampText(m);
    else this.app.props.focusComment();
  }

  context(e) {
    if (!this.doc) return;
    e.preventDefault();
    if (this.draft) { this.finishDraft(); return; }
    const p = this.pt(e, false);
    if (this.active === 'textsel' && this.viewer.textSel) return this.app.menus.textSelMenu(e.clientX, e.clientY);
    if (!p) return;
    const m = this.hit(p);
    if (m && !this.doc.selection.has(m.id)) { this.doc.selection.clear(); this.doc.selection.add(m.id); this.app.onSelection(); }
    this.app.menus.markupMenu(e.clientX, e.clientY, m ? [...this.doc.selection] : [], p);
  }

  // ---------------------------------------------------------------- hit testing
  hit(p, among = null) {
    const d = this.doc, tol = 4 / d.zoom;
    const list = d.markups.filter((m) => m.page === p.page && !d.hidden.has(m.id));
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i];
      if (among && !among.has(m.id)) continue;
      if (G.hitTest(m, [p.x, p.y], tol, this.viewer.built(m))) return m;
    }
    return null;
  }

  handlesFor(m, d = this.doc) {
    const pi = d.pages[m.page], z = d.zoom;
    const hs = [];
    const kind = G.TYPE_INFO[m.type]?.kind;
    if (m.locked) return hs;
    if (m.rect && kind === 'rect' && !G.TYPE_INFO[m.type].fixed) {
      const R = G.userRectToDisp(pi, z, m.rect);
      const xs = [R[0], (R[0] + R[2]) / 2, R[2]], ys = [R[1], (R[1] + R[3]) / 2, R[3]];
      let k = 0;
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        if (i === 1 && j === 1) continue;
        hs.push({ kind: 'box', i, j, X: xs[i], Y: ys[j], id: k++ });
      }
    }
    if (m.type === 'callout' && m.pts) {
      m.pts.forEach((p, idx) => { const [X, Y] = G.toDisp(pi, z, p[0], p[1]); hs.push({ kind: 'vtx', idx, X, Y }); });
    } else if (m.pts && kind === 'pts') {
      m.pts.forEach((p, idx) => { const [X, Y] = G.toDisp(pi, z, p[0], p[1]); hs.push({ kind: 'vtx', idx, X, Y }); });
    }
    if (kind === 'ink') {
      const R = G.userRectToDisp(pi, z, G.geomBounds(m));
      for (const [i, j] of [[0, 0], [2, 0], [0, 2], [2, 2]]) hs.push({ kind: 'box', i, j, X: i ? R[2] : R[0], Y: j ? R[3] : R[1] });
    }
    return hs;
  }

  selectionSvg(page, viewer = this.viewer) {
    const d = viewer.doc; if (!d) return '';
    let out = '';
    const sel = d.markups.filter((m) => m.page === page && d.selection.has(m.id));
    const z = d.zoom, pi = d.pages[page];
    for (const m of sel) {
      const b = viewer.built(m);
      const bb = b.bbox || G.geomBounds(m);
      const R = G.userRectToDisp(pi, z, bb);
      out += `<rect class="sel-box${m.locked ? ' locked' : ''}" x="${R[0] - 2}" y="${R[1] - 2}" width="${R[2] - R[0] + 4}" height="${R[3] - R[1] + 4}"/>`;
      if (sel.length <= 30) for (const h of this.handlesFor(m, d)) {
        out += h.kind === 'vtx'
          ? `<circle class="handle vtx" cx="${h.X}" cy="${h.Y}" r="${HANDLE}"/>`
          : `<rect class="handle" x="${h.X - HANDLE}" y="${h.Y - HANDLE}" width="${HANDLE * 2}" height="${HANDLE * 2}"/>`;
      }
    }
    return out;
  }

  handleAt(p) {
    const d = this.doc;
    for (const id of d.selection) {
      const m = d.byId(id);
      if (!m || m.page !== p.page) continue;
      for (const h of this.handlesFor(m)) if (Math.abs(h.X - p.X) <= HANDLE + 2 && Math.abs(h.Y - p.Y) <= HANDLE + 2) return { m, h };
    }
    return null;
  }

  hoverCursor(p) {
    const el = this.viewer.el;
    const hh = this.handleAt(p);
    if (hh) {
      if (hh.h.kind === 'vtx') { el.style.cursor = 'crosshair'; return; }
      const { i, j } = hh.h;
      el.style.cursor = (i === 1) ? 'ns-resize' : (j === 1) ? 'ew-resize' : ((i === j) ? 'nwse-resize' : 'nesw-resize');
      return;
    }
    const m = this.hit(p);
    el.style.cursor = m ? (m.locked ? 'pointer' : 'move') : '';
    const tip = m ? [m.subject, m.comment || m.text, m.author].filter(Boolean).join(' · ') : '';
    if (el.title !== tip) el.title = tip;
  }

  // ---------------------------------------------------------------- selection & editing
  selectDown(e, p) {
    const d = this.doc;
    if (!p) { if (!e.shiftKey) { d.selection.clear(); this.app.onSelection(); } return; }
    e.preventDefault();
    this.viewer.el.setPointerCapture(e.pointerId);
    const hh = this.handleAt(p);
    if (hh) {
      this.drag = { kind: 'handle', m: hh.m, h: hh.h, start: p, orig: JSON.parse(JSON.stringify(hh.m)) };
      return;
    }
    const m = this.hit(p);
    if (m) {
      if (e.shiftKey || e.ctrlKey) {
        if (d.selection.has(m.id)) d.selection.delete(m.id); else d.selection.add(m.id);
        this.app.onSelection();
        return;
      }
      if (!d.selection.has(m.id)) { d.selection.clear(); d.selection.add(m.id); this.app.onSelection(); }
      const sel = d.markups.filter((x) => d.selection.has(x.id) && !x.locked && G.TYPE_INFO[x.type]?.kind !== 'quads');
      this.drag = { kind: 'move', start: p, items: sel.map((x) => ({ m: x, orig: JSON.parse(JSON.stringify(x)) })), moved: false, copy: e.altKey };
      return;
    }
    if (!e.shiftKey) { d.selection.clear(); this.app.onSelection(); }
    this.drag = { kind: 'marquee', page: p.page, a: [p.X, p.Y], b: [p.X, p.Y] };
  }

  editDrag(e, pp) {
    const d = this.drag, doc = this.doc, z = doc.zoom;
    if (d.kind === 'move') {
      const dpx = Math.hypot(pp.X - d.start.X, pp.Y - d.start.Y);
      if (!d.moved && dpx < 3) return;
      d.moved = true;
      const pi = doc.pages[d.start.page];
      let dX = (pp.X - d.start.X), dY = (pp.Y - d.start.Y);
      if (e.shiftKey) { if (Math.abs(dX) > Math.abs(dY)) dY = 0; else dX = 0; }
      const inv = G.invert(G.pageMatrix(pi, z));
      const dx = inv[0] * dX + inv[2] * dY, dy = inv[1] * dX + inv[3] * dY;
      const pages = new Set();
      for (const it of d.items) {
        Object.assign(it.m, JSON.parse(JSON.stringify(it.orig)));
        G.translate(it.m, dx, dy);
        pages.add(it.m.page);
      }
      this.viewer.redraw([...pages]);
      return;
    }
    if (d.kind === 'handle') {
      const m = d.m, h = d.h, pi = doc.pages[m.page];
      Object.assign(m, JSON.parse(JSON.stringify(d.orig)));
      if (h.kind === 'vtx') {
        const prev = m.pts[h.idx - 1] || m.pts[h.idx + 1];
        const q = this.adjust({ ...pp, page: m.page }, e.shiftKey ? prev : null, e);
        m.pts[h.idx] = [q.x, q.y];
      } else {
        const bb = m.rect && G.TYPE_INFO[m.type]?.kind === 'rect' ? m.rect : G.geomBounds(m);
        const R = G.userRectToDisp(pi, z, bb);
        const N = [...R];
        if (h.i === 0) N[0] = pp.X; if (h.i === 2) N[2] = pp.X;
        if (h.j === 0) N[1] = pp.Y; if (h.j === 2) N[3] = pp.Y;
        if ((e.shiftKey || m.type === 'image') && h.i !== 1 && h.j !== 1) {
          // keep aspect
          const ar = (R[2] - R[0]) / ((R[3] - R[1]) || 1);
          const w = Math.abs(N[2] - N[0]), hgt = Math.abs(N[3] - N[1]);
          if (w / ar > hgt) { const nh = w / ar; if (h.j === 0) N[1] = N[3] - nh; else N[3] = N[1] + nh; }
          else { const nw = hgt * ar; if (h.i === 0) N[0] = N[2] - nw; else N[2] = N[0] + nw; }
        }
        const U = G.dispRectToUser(pi, z, N);
        if (m.rect && G.TYPE_INFO[m.type]?.kind === 'rect') m.rect = U;
        else G.remap(m, bb, U);
      }
      this.viewer.redraw([m.page]);
    }
  }

  finishEdit(d) {
    if (d.kind === 'move') {
      if (!d.moved) return;
      const ids = d.items.map((i) => i.m.id);
      const after = d.items.map((i) => JSON.parse(JSON.stringify(i.m)));
      if (d.copy) {
        // alt-drag: duplicate, leave originals in place
        for (const it of d.items) Object.assign(it.m, it.orig);
        const copies = after.map((m) => ({ ...m, id: G.uid() }));
        this.doc.addMany(copies, 'Duplicate');
        this.doc.selection = new Set(copies.map((c) => c.id));
      } else {
        for (const it of d.items) Object.assign(it.m, it.orig);
        this.doc.update(ids, (m) => { const a = after.find((x) => x.id === m.id); Object.assign(m, a); }, 'Move');
      }
    } else {
      const after = JSON.parse(JSON.stringify(d.m));
      Object.assign(d.m, d.orig);
      this.doc.update([d.m.id], (m) => Object.assign(m, after), 'Resize');
    }
    this.app.onMarkupsChanged();
  }

  finishMarquee(d, e) {
    this.viewer.setTempDisp(null);
    const doc = this.doc, pi = doc.pages[d.page];
    const R = [Math.min(d.a[0], d.b[0]), Math.min(d.a[1], d.b[1]), Math.max(d.a[0], d.b[0]), Math.max(d.a[1], d.b[1])];
    if (R[2] - R[0] < 3 && R[3] - R[1] < 3) { this.app.onSelection(); return; }
    const U = G.dispRectToUser(pi, doc.zoom, R);
    for (const m of doc.markups) {
      if (m.page === d.page && !doc.hidden.has(m.id) && G.markupIntersectsRect(m, U)) doc.selection.add(m.id);
    }
    this.app.onSelection();
  }

  // ---------------------------------------------------------------- drawing
  drawDraft(cursorP) {
    const d = this.draft; if (!d) return;
    const ctx = this.viewer.ctx(d.page);
    if (d.type === 'callout') {
      const c = d.cursor || d.tip;
      const m = this.calloutFrom(d.tip, c);
      this.viewer.setTemp(d.page, G.primsToSvg(G.buildPrims(m, ctx).prims));
      return;
    }
    const pts = d.cursor ? [...d.pts, d.cursor] : d.pts;
    let type = d.type;
    if (type === 'calibrate') type = 'm_length';
    const m = this.newMarkup(type, d.page, { pts });
    if (type === 'm_length' && d.type === 'calibrate') m.style = { ...m.style, color: '#d97706' };
    let svg = '';
    if (pts.length >= 2 || type === 'm_count') svg = G.primsToSvg(G.buildPrims(m, ctx).prims);
    // vertex dots
    const z = this.zoom;
    for (const p of d.pts) svg += `<circle cx="${p[0]}" cy="${p[1]}" r="${3 / z}" fill="#fff" stroke="#2563eb" stroke-width="${1.2 / z}"/>`;
    this.viewer.setTemp(d.page, svg);
    if (G.TYPE_INFO[type]?.measure || d.type === 'calibrate') this.app.status.setLive(G.measureOf(m, ctx.scale)?.text || '');
  }

  calloutFrom(tip, c) {
    const pi = this.doc.pages[this.draft ? this.draft.page : 0];
    const z = this.zoom;
    const s = this.styleFor('callout');
    const fs = s.fontSize || 12;
    const [CX, CY] = G.toDisp(pi, z, c[0], c[1]);
    const [TX] = G.toDisp(pi, z, tip[0], tip[1]);
    const W = 160 * z, H = (fs * 1.2 + Math.max(2, fs * 0.3) * 2) * z;
    const right = CX >= TX;
    const R = right ? [CX, CY - H / 2, CX + W, CY + H / 2] : [CX - W, CY - H / 2, CX, CY + H / 2];
    const rect = G.dispRectToUser(pi, z, R);
    const kneeD = [right ? CX - 14 * z : CX + 14 * z, CY];
    const knee = G.toUser(pi, z, kneeD[0], kneeD[1]);
    return this.newMarkup('callout', this.draft ? this.draft.page : 0, { rect, pts: [tip, knee], text: '' });
  }

  finishCallout(p) {
    const d = this.draft;
    const m = this.calloutFrom(d.tip, [p.x, p.y]);
    this.draft = null;
    this.viewer.clearTemp();
    const added = this.doc.add(m, 'Add callout');
    this.afterCreate(added, true);
    this.startTextEdit(added, true);
  }

  drawRectDrag() {
    const d = this.drag;
    const [x1, y1] = [Math.min(d.a[0], d.b[0]), Math.min(d.a[1], d.b[1])];
    const [x2, y2] = [Math.max(d.a[0], d.b[0]), Math.max(d.a[1], d.b[1])];
    const t = d.tool;
    if (TEXT_MARKUP.has(t)) {
      this.queryTextSel(d);
      return;
    }
    if (t === 'snapshot' || t === 'zoom') {
      this.viewer.setTempDisp(d.page, `<rect class="marquee${t === 'snapshot' ? ' snap' : ''}" x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}"/>`);
      return;
    }
    const pi = this.doc.pages[d.page];
    const rect = G.dispRectToUser(pi, this.zoom, [x1, y1, x2, y2]);
    const m = this.makeRectMarkup(t, d.page, rect);
    this.viewer.setTemp(d.page, G.primsToSvg(G.buildPrims(m, this.viewer.ctx(d.page)).prims));
    if (t === 'm_rect') this.app.status.setLive(G.measureOf(m, this.doc.scaleFor(d.page))?.text || '');
  }

  makeRectMarkup(t, page, rect) {
    const geom = { rect };
    if (t === 'stamp') {
      const m = this.newMarkup('stamp', page, geom);
      m.text = this.stamp.text;
      m.subject = this.preset?.subject || 'Stamp';
      if (this.stampSub) m.subtext = `${this.app.config.author || ''} ${new Date().toLocaleDateString()}`.trim();
      return m;
    }
    if (t === 'image') {
      const m = this.newMarkup('image', page, geom);
      m.image = this.pendingImage?.key;
      return m;
    }
    return this.newMarkup(t, page, geom);
  }

  _tsTimer = 0;
  queryTextSel(d, final = false) {
    clearTimeout(this._tsTimer);
    const go = async () => {
      const [x1, y1] = d.ua, [x2, y2] = d.ub;
      try {
        const r = await api.get(`doc/${this.doc.id}/textsel`, { p: d.page, x1, y1, x2, y2, mode: d.mode || 'flow' });
        d.sel = r;
        if (this.drag === d || final) {
          this.viewer.textSel = { page: d.page, rects: r.rects, text: r.text };
          this.viewer.drawOverlay(d.page);
        }
        return r;
      } catch (err) { return { rects: [], text: '' }; }
    };
    if (final) return go();
    this._tsTimer = setTimeout(go, 30);
    return null;
  }

  async finishRect(d, e) {
    const t = d.tool;
    const pi = this.doc.pages[d.page], z = this.zoom;
    let R = [Math.min(d.a[0], d.b[0]), Math.min(d.a[1], d.b[1]), Math.max(d.a[0], d.b[0]), Math.max(d.a[1], d.b[1])];
    const tiny = (R[2] - R[0]) < 4 && (R[3] - R[1]) < 4;
    this.viewer.clearTemp();
    this.app.status.setLive('');

    if (TEXT_MARKUP.has(t)) {
      if (tiny && t === 'textsel') { this.viewer.textSel = null; this.viewer.drawOverlay(d.page); return; }
      const r = await this.queryTextSel(d, true);
      if (t === 'textsel') return;
      this.viewer.textSel = null;
      this.viewer.drawOverlay(d.page);
      let quads = (r && r.rects) || [];
      if (!quads.length || (t === 'highlight' && e.altKey)) {
        if (t !== 'highlight' || tiny) { if (t !== 'highlight') this.app.toast('No text found here. Drag across selectable text.'); return; }
        quads = [G.dispRectToUser(pi, z, R)];
      }
      quads = quads.map((q) => G.normRect(q));
      const m = this.newMarkup(t, d.page, { quads });
      if (r && r.text) m.text = r.text;
      const added = this.doc.add(m, 'Add ' + t);
      this.afterCreate(added);
      return;
    }
    if (t === 'zoom') {
      if (tiny) { this.viewer.zoomTo(this.zoom * (e.altKey ? 0.5 : 2), e.clientX, e.clientY); return; }
      this.viewer.showRect(d.page, G.dispRectToUser(pi, z, R), true);
      return;
    }
    if (t === 'snapshot') {
      if (tiny) return;
      this.app.snapshot(d.page, R);
      if (!this.reuse) this.setTool('select');
      return;
    }
    if (tiny) {
      // default sizes for click placement
      const [X, Y] = d.a;
      let w = 120, h = 80;
      if (t === 'textbox') { const fs = this.styleFor('textbox').fontSize || 12; w = 180; h = fs * 1.2 + Math.max(2, fs * 0.3) * 2; }
      else if (t === 'stamp') { w = Math.max(140, G.textWidth(this.stamp.text, 22, true) + 30); h = this.stampSub ? 58 : 42; }
      else if (t === 'image' && this.pendingImage) { w = this.pendingImage.w; h = this.pendingImage.h; }
      else if (t === 'rect' || t === 'ellipse' || t === 'm_rect') return;
      R = t === 'textbox' ? [X, Y, X + w * z, Y + h * z] : [X - w * z / 2, Y - h * z / 2, X + w * z / 2, Y + h * z / 2];
    }
    if (t === 'image' && !this.pendingImage) { this.app.pickImage(); return; }
    const rect = G.dispRectToUser(pi, z, R);
    const m = this.makeRectMarkup(t, d.page, rect);
    const added = this.doc.add(m, 'Add ' + G.TYPE_INFO[t].label.toLowerCase());
    this.afterCreate(added, t === 'textbox');
    if (t === 'textbox') this.startTextEdit(added, true);
  }

  finishInk(d) {
    this.viewer.clearTemp();
    if (this.active === 'eraser') {
      if (d.erased.size) this.doc.remove([...d.erased], 'Erase');
      this.viewer.doc.hidden.clear();
      this.app.onMarkupsChanged();
      return;
    }
    const pts = G.simplify(d.pts, 0.6 / this.zoom);
    const now = Date.now();
    const g = this.inkGroup && this.doc.byId(this.inkGroup.id);
    if (g && g.page === d.page && g.type === this.active && now - this.inkGroup.t < 2500) {
      this.doc.update([g.id], (m) => { m.strokes = [...m.strokes, pts]; }, 'Ink');
      this.inkGroup.t = now;
    } else {
      const m = this.doc.add(this.newMarkup(this.active, d.page, { strokes: [pts] }), 'Add ink');
      this.inkGroup = { id: m.id, t: now };
    }
    this.app.onMarkupsChanged();
  }

  eraseAt(p) {
    const tol = (this.styles.pen.width || 2) + 6 / this.zoom;
    for (const m of this.doc.markups) {
      if (m.page !== p.page || (m.type !== 'pen' && m.type !== 'highlighter') || m.locked) continue;
      if (G.hitTest(m, [p.x, p.y], tol)) {
        this.drag.erased.add(m.id);
        this.doc.hidden.add(m.id);
        this.viewer.redraw([m.page]);
      }
    }
  }
  drawEraser(p) {
    this.viewer.setTempDisp(p.page, `<circle class="eraser" cx="${p.X}" cy="${p.Y}" r="8"/>`);
  }

  finishDraft(cancel = false) {
    const d = this.draft;
    if (!d) return;
    this.draft = null;
    this.viewer.clearTemp();
    this.app.status.setLive('');
    if (cancel || !d.pts) return;
    const info = G.TYPE_INFO[d.type] || {};
    let pts = d.pts;
    // remove consecutive duplicates
    pts = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-6);
    if (info.closed && pts.length > 3) {
      const f = pts[0], l = pts[pts.length - 1];
      if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 1e-6) pts.pop();
    }
    const need = d.type === 'calibrate' ? 2 : info.n || (info.closed ? 3 : 2);
    if (pts.length < need) return;
    if (d.type === 'calibrate') {
      this.app.dialogs.calibrate(d.page, G.dist(pts[0], pts[1]));
      this.setTool('select');
      return;
    }
    const m = this.doc.add(this.newMarkup(d.type, d.page, { pts }), 'Add ' + info.label.toLowerCase());
    this.afterCreate(m);
  }

  afterCreate(m, forceSelect = false) {
    this.app.recordRecent(m);
    if (!this.reuse || ONE_SHOT.has(this.active) || forceSelect) {
      if (ONE_SHOT.has(this.active) || !this.reuse) {
        this.active = 'select';
        this.setToolAttr('select');
        this.preset = null;
        this.app.onToolChange();
      }
      this.doc.selection = new Set([m.id]);
    }
    this.app.onMarkupsChanged();
    this.app.onSelection();
  }

  // ---------------------------------------------------------------- text editing
  startTextEdit(m, isNew = false) {
    this.cancelTextEdit(false);
    const doc = this.doc, z = doc.zoom;
    const pi = G.textPage(m, doc.pages[m.page]);
    if (pi !== doc.pages[m.page]) {
      // text runs in a different direction than the current view: edit in the panel
      this.doc.selection = new Set([m.id]); this.app.onSelection();
      setTimeout(() => this.app.props.body.querySelector('[data-k=text]')?.focus(), 30);
      return;
    }
    const pe = this.viewer.pageEls[m.page];
    const s = { ...G.DEFAULT_STYLES[m.type], ...m.style };
    const R = G.userRectToDisp(pi, z, m.rect);
    const fs = s.fontSize || 12;
    const pad = Math.max(2, fs * 0.3);
    const ta = document.createElement('textarea');
    ta.className = 'text-editor';
    ta.value = m.text || '';
    ta.spellcheck = true;
    Object.assign(ta.style, {
      left: R[0] + 'px', top: R[1] + 'px', width: (R[2] - R[0]) + 'px', minHeight: (R[3] - R[1]) + 'px',
      fontSize: (fs * z) + 'px', lineHeight: (fs * 1.2 * z) + 'px', padding: `${(pad - fs * 0.2 + fs * 0.2) * z}px ${pad * z}px`,
      paddingTop: (pad * z) + 'px',
      color: s.fontColor || s.color, background: s.fill || 'rgba(255,255,255,0.92)', textAlign: s.align || 'left',
      fontWeight: s.bold ? 'bold' : 'normal', fontFamily: G.FONT_STACK,
    });
    pe.div.appendChild(ta);
    const autosize = () => { ta.style.height = 'auto'; ta.style.height = Math.max(R[3] - R[1], ta.scrollHeight) + 'px'; };
    ta.addEventListener('input', autosize);
    ta.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); this.commitTextEdit(); }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.commitTextEdit(); }
    });
    ta.addEventListener('blur', () => setTimeout(() => { if (this.textEdit && this.textEdit.ta === ta) this.commitTextEdit(); }, 0));
    this.textEdit = { m, ta, isNew };
    // hide the drawn text while editing
    const g = pe.g.querySelector(`[data-id="${m.id}"]`);
    if (g) g.style.opacity = '0.15';
    setTimeout(() => { ta.focus(); autosize(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 0);
  }

  commitTextEdit() {
    const te = this.textEdit; if (!te) return;
    this.textEdit = null;
    const text = te.ta.value;
    te.ta.remove();
    const m = this.doc.byId(te.m.id);
    if (!m) return;
    if (!text.trim() && te.isNew) {
      this.doc.remove([m.id], 'Remove empty text');
      this.app.onMarkupsChanged();
      return;
    }
    const pi = G.textPage(m, this.doc.pages[m.page]);
    const s = { ...G.DEFAULT_STYLES[m.type], ...m.style };
    const fs = s.fontSize || 12, pad = Math.max(2, fs * 0.3);
    const R = G.userRectToDisp(pi, 1, m.rect);
    const lines = G.wrapText(text, Math.max(4, R[2] - R[0] - pad * 2), fs, s.bold);
    const needH = lines.length * fs * 1.2 + pad * 2;
    const newRect = needH > R[3] - R[1] + 0.5 ? G.dispRectToUser(pi, 1, [R[0], R[1], R[2], R[1] + needH]) : m.rect;
    if (text !== m.text || newRect !== m.rect) {
      if (te.isNew) {
        m.text = text; m.rect = newRect; m.modified = new Date().toISOString();
        this.doc.amend('Add ' + G.TYPE_INFO[m.type].label.toLowerCase());
      } else this.doc.update([m.id], (x) => { x.text = text; x.rect = newRect; }, 'Edit text');
    } else this.viewer.redraw([m.page]);
    this.app.onMarkupsChanged();
  }

  cancelTextEdit(commit = true) {
    if (!this.textEdit) return;
    if (commit) return this.commitTextEdit();
    this.textEdit.ta.remove();
    this.textEdit = null;
  }

  // ---------------------------------------------------------------- keyboard
  key(e) {
    const doc = this.doc;
    if (!doc) return false;
    if (e.key === 'Escape') {
      if (this.draft) { this.finishDraft(true); return true; }
      if (this.active === 'm_count' && this.countId) { this.countId = null; return true; }
      if (this.active !== 'select') { this.setTool('select'); return true; }
      if (doc.selection.size) { doc.selection.clear(); this.app.onSelection(); return true; }
      if (this.viewer.textSel) { this.viewer.textSel = null; this.viewer.drawOverlays(); return true; }
      return false;
    }
    if (e.key === 'Enter' && this.draft) { this.finishDraft(); return true; }
    if (e.key === 'Enter' && this.active === 'm_count') { this.countId = null; this.app.toast('Count finished. Click to start a new count.'); return true; }
    if (e.key === 'Backspace' && this.draft && this.draft.pts) {
      this.draft.pts.pop();
      if (!this.draft.pts.length) this.finishDraft(true); else this.drawDraft();
      return true;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && doc.selection.size) {
      this.app.deleteSelection();
      return true;
    }
    if (e.key.startsWith('Arrow') && doc.selection.size && !e.ctrlKey) {
      const step = (e.shiftKey ? 10 : 1) / doc.zoom;
      const sel = [...doc.selection].map((id) => doc.byId(id)).filter((m) => m && !m.locked && G.TYPE_INFO[m.type].kind !== 'quads');
      if (!sel.length) return true;
      const pi = doc.pages[sel[0].page];
      const inv = G.invert(G.pageMatrix(pi, 1));
      const dX = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dY = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      const dx = inv[0] * dX + inv[2] * dY, dy = inv[1] * dX + inv[3] * dY;
      doc.update(sel.map((m) => m.id), (m) => G.translate(m, dx, dy), 'Nudge');
      this.app.onMarkupsChanged();
      return true;
    }
    return false;
  }
}
