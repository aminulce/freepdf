// Page viewer: layout, tiled rendering, markup SVG layers.
import * as api from './api.js';
import * as G from './geom.js';

const GAP = 16, PAD = 28;
const TILE = 512;              // css px per tile
const BASE_MAX = 2000;         // max px on the long side of the base image
const NS = 'http://www.w3.org/2000/svg';

export class Viewer {
  constructor(app, el) {
    this.app = app;
    this.el = el;                       // scroll container
    this.inner = document.createElement('div');
    this.inner.className = 'pages';
    el.appendChild(this.inner);
    this.doc = null;
    this.pageEls = [];
    this.cache = new Map();             // markup id -> {key, built}
    this.mode = 'continuous';
    this.temp = new Map();              // page -> svg string (user space)
    this.tempDisp = new Map();          // page -> svg string (display space)
    this.textSel = null;
    this._raf = 0;
    this._tileTimer = 0;
    el.addEventListener('scroll', () => { this._onScroll(); this.app.onViewerScroll?.(this); }, { passive: true });
    window.addEventListener('resize', () => { if (this.doc) { this.layout(); this.update(); } });
    el.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
  }

  get dpr() { return window.devicePixelRatio || 1; }
  get zoom() { return this.doc ? this.doc.zoom : 1; }

  // ---------------------------------------------------------------- doc
  setDoc(doc) {
    if (this.doc) this.doc.scroll = { left: this.el.scrollLeft, top: this.el.scrollTop };
    this.doc = doc;
    this.inner.innerHTML = '';
    this.pageEls = [];
    this.cache.clear();
    this.temp.clear();
    this.tempDisp.clear();
    this.textSel = null;
    if (!doc) return;
    this.rebuild();
    if (doc._fresh) { doc._fresh = false; this.fitWidth(); this.el.scrollTop = 0; }
    else { this.el.scrollLeft = doc.scroll.left; this.el.scrollTop = doc.scroll.top; }
    this.update();
  }

  rebuild() {
    this.inner.innerHTML = '';
    this.pageEls = this.doc.pages.map((_, i) => this._makePage(i));
    this.layout();
  }

  _makePage(i) {
    const div = document.createElement('div');
    div.className = 'page';
    div.dataset.page = i;
    const img = document.createElement('img');
    img.className = 'base';
    img.draggable = false;
    img.alt = '';
    const tiles = document.createElement('div');
    tiles.className = 'tiles';
    const svg = document.createElementNS(NS, 'svg');
    svg.classList.add('mk');
    svg.innerHTML = '<g class="mk-g"></g><g class="mk-temp"></g><g class="mk-disp"></g>';
    div.append(img, tiles, svg);
    this.inner.appendChild(div);
    return { div, img, tiles, svg, g: svg.firstChild, gt: svg.children[1], gd: svg.children[2], baseScale: 0, tileScale: 0, tilesLoaded: new Set(), drawn: false, visible: false };
  }

  // ---------------------------------------------------------------- layout
  layout() {
    const d = this.doc; if (!d) return;
    const z = d.zoom;
    const vw = this.el.clientWidth;
    let y = PAD, maxW = 0;
    const L = [];
    const single = this.mode === 'single';
    d.pages.forEach((pi, i) => {
      const [w, h] = G.dispSize(pi);
      const W = Math.round(w * z), H = Math.round(h * z);
      if (single && i !== d.currentPage) { L.push({ x: 0, y: -99999, w: W, h: H, hidden: true }); return; }
      L.push({ x: 0, y, w: W, h: H });
      y += H + GAP;
      maxW = Math.max(maxW, W);
    });
    const totalW = Math.max(vw, maxW + PAD * 2);
    for (const l of L) l.x = Math.round((totalW - l.w) / 2);
    this.inner.style.width = totalW + 'px';
    this.inner.style.height = (y - GAP + PAD) + 'px';
    d.layout = L;
    L.forEach((l, i) => {
      const pe = this.pageEls[i]; if (!pe) return;
      pe.div.style.display = l.hidden ? 'none' : '';
      pe.div.style.left = l.x + 'px';
      pe.div.style.top = l.y + 'px';
      pe.div.style.width = l.w + 'px';
      pe.div.style.height = l.h + 'px';
      pe.svg.setAttribute('width', l.w);
      pe.svg.setAttribute('height', l.h);
      pe.svg.setAttribute('viewBox', `0 0 ${l.w} ${l.h}`);
      pe.g.setAttribute('transform', `matrix(${G.pageMatrix(d.pages[i], z).join(' ')})`);
      pe.gt.setAttribute('transform', `matrix(${G.pageMatrix(d.pages[i], z).join(' ')})`);
    });
  }

  // ---------------------------------------------------------------- visibility
  _onScroll() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.update(); });
  }

  visibleRange(margin = 1) {
    const d = this.doc; if (!d || !d.layout) return [];
    const top = this.el.scrollTop - this.el.clientHeight * margin;
    const bot = this.el.scrollTop + this.el.clientHeight * (1 + margin);
    const out = [];
    d.layout.forEach((l, i) => { if (!l.hidden && l.y + l.h >= top && l.y <= bot) out.push(i); });
    return out;
  }

  update() {
    const d = this.doc; if (!d || !d.layout) return;
    const vis = new Set(this.visibleRange(1));
    const near = new Set(this.visibleRange(4));
    this.pageEls.forEach((pe, i) => {
      if (vis.has(i)) {
        this._ensureBase(i);
        if (!pe.drawn) this.drawPage(i);
        pe.visible = true;
      } else {
        pe.visible = false;
        if (!near.has(i) && pe.baseScale) { pe.img.removeAttribute('src'); pe.baseScale = 0; }
        if (pe.tilesLoaded.size) { pe.tiles.innerHTML = ''; pe.tilesLoaded.clear(); pe.tileScale = 0; }
      }
    });
    // current page = the one occupying the viewport centre
    const mid = this.el.scrollTop + this.el.clientHeight / 2;
    let cur = d.currentPage;
    if (this.mode !== 'single') {
      let best = Infinity;
      d.layout.forEach((l, i) => {
        if (l.hidden) return;
        const dd = mid < l.y ? l.y - mid : mid > l.y + l.h ? mid - l.y - l.h : 0;
        if (dd < best) { best = dd; cur = i; }
      });
    }
    if (cur !== d.currentPage) { d.currentPage = cur; this.app.onPageChange(this); }
    clearTimeout(this._tileTimer);
    this._tileTimer = setTimeout(() => this._loadTiles(), 90);
  }

  _ensureBase(i) {
    const d = this.doc, pe = this.pageEls[i], l = d.layout[i];
    const [w, h] = G.dispSize(d.pages[i]);
    const want = Math.min(d.zoom * this.dpr, BASE_MAX / Math.max(w, h));
    const s = Math.round(want * 1000) / 1000;
    if (pe.baseScale === s && pe.baseVersion === d.version) return;
    // only reload when the change is meaningful
    if (pe.baseScale && pe.baseVersion === d.version && Math.abs(pe.baseScale - s) / s < 0.15 && pe.baseScale >= s) return;
    pe.baseScale = s;
    pe.baseVersion = d.version;
    const ver = d.version;
    api.render(d.id, { p: i, s, v: ver }).then((src) => {
      if (pe.baseScale === s && pe.baseVersion === ver && this.pageEls[i] === pe) pe.img.src = src;
    }).catch(() => {});
  }

  _loadTiles() {
    const d = this.doc; if (!d) return;
    const dpr = this.dpr;
    const ts = Math.round(d.zoom * dpr * 1000) / 1000;
    const vr = this.el.getBoundingClientRect();
    for (const i of this.visibleRange(0.25)) {
      const pe = this.pageEls[i], l = d.layout[i];
      if (pe.baseScale >= ts * 0.98) { if (pe.tilesLoaded.size) { pe.tiles.innerHTML = ''; pe.tilesLoaded.clear(); } continue; }
      if (pe.tileScale !== ts || pe.tileVersion !== d.version) {
        pe.tiles.innerHTML = ''; pe.tilesLoaded.clear(); pe.tileScale = ts; pe.tileVersion = d.version;
      }
      // page box relative to the viewport
      const px = l.x - this.el.scrollLeft, py = l.y - this.el.scrollTop;
      const x0 = Math.max(0, -px - 64), y0 = Math.max(0, -py - 64);
      const x1 = Math.min(l.w, vr.width - px + 64), y1 = Math.min(l.h, vr.height - py + 64);
      if (x1 <= x0 || y1 <= y0) continue;
      const [pw, ph] = G.dispSize(d.pages[i]);
      const fullW = Math.floor(pw * ts), fullH = Math.floor(ph * ts);
      for (let ty = Math.floor(y0 / TILE); ty * TILE < y1; ty++) {
        for (let tx = Math.floor(x0 / TILE); tx * TILE < x1; tx++) {
          const key = tx + ',' + ty;
          if (pe.tilesLoaded.has(key)) continue;
          pe.tilesLoaded.add(key);
          const dx = Math.round(tx * TILE * dpr), dy = Math.round(ty * TILE * dpr);
          const dw = Math.min(Math.round(TILE * dpr), fullW - dx), dh = Math.min(Math.round(TILE * dpr), fullH - dy);
          if (dw <= 0 || dh <= 0) continue;
          const im = document.createElement('img');
          im.className = 'tile';
          im.draggable = false;
          im.style.left = (dx / dpr) + 'px';
          im.style.top = (dy / dpr) + 'px';
          im.style.width = (dw / dpr) + 'px';
          im.style.height = (dh / dpr) + 'px';
          im.onload = () => im.classList.add('ok');
          pe.tiles.appendChild(im);
          api.render(d.id, { p: i, s: ts, tx: dx, ty: dy, tw: dw, th: dh, v: d.version }).then((src) => { if (im.isConnected) im.src = src; }).catch(() => {});
        }
      }
    }
  }

  // ---------------------------------------------------------------- markups
  ctx(page) {
    return { pi: this.doc.pages[page], scale: this.doc.scaleFor(page), images: this.doc.images };
  }

  built(m) {
    const scale = this.doc.scaleFor(m.page);
    const pi = this.doc.pages[m.page];
    const key = JSON.stringify([m.type, m.rect, m.pts, m.strokes, m.quads, m.style, m.text, m.subtext, m.label, m.image, scale, pi.rotate, pi.w, pi.h]);
    const c = this.cache.get(m.id);
    if (c && c.key === key) return c.built;
    const built = G.buildPrims(m, this.ctx(m.page));
    this.cache.set(m.id, { key, built });
    return built;
  }

  drawPage(i) {
    const pe = this.pageEls[i]; if (!pe) return;
    const d = this.doc;
    let html = '';
    for (const m of d.markups) {
      if (m.page !== i || d.hidden.has(m.id)) continue;
      const b = this.built(m);
      html += `<g data-id="${m.id}"${m.status ? ` data-status="${m.status}"` : ''}>${G.primsToSvg(b.prims)}</g>`;
    }
    pe.g.innerHTML = html;
    pe.gt.innerHTML = this.temp.get(i) || '';
    pe.drawn = true;
    this.drawOverlay(i);
  }

  redraw(pages) {
    if (!this.doc) return;
    const list = pages && pages.length ? pages : this.pageEls.map((_, i) => i);
    for (const i of list) {
      const pe = this.pageEls[i]; if (!pe) continue;
      if (pe.visible || pe.drawn) this.drawPage(i);
    }
  }

  setTemp(page, svg) {
    for (const [p] of this.temp) if (p !== page) { this.temp.delete(p); const pe = this.pageEls[p]; if (pe) pe.gt.innerHTML = ''; }
    if (page == null) return;
    this.temp.set(page, svg);
    const pe = this.pageEls[page];
    if (pe) pe.gt.innerHTML = svg;
  }
  setTempDisp(page, svg) {
    for (const [p] of this.tempDisp) if (p !== page) { this.tempDisp.delete(p); this.drawOverlay(p); }
    if (page == null) return;
    this.tempDisp.set(page, svg);
    this.drawOverlay(page);
  }
  clearTemp() { this.setTemp(null); this.setTempDisp(null); }

  // display-space overlay: selection handles, search hits, text selection
  drawOverlay(i) {
    const pe = this.pageEls[i]; if (!pe) return;
    const d = this.doc, z = d.zoom, pi = d.pages[i];
    let html = '';
    for (const hit of d.searchHits) {
      if (hit.page !== i) continue;
      for (const r of hit.rects) {
        const R = G.userRectToDisp(pi, z, [r[0], r[1], r[2], r[3]]);
        html += `<rect class="search-hit${hit.current ? ' current' : ''}" x="${R[0] - 1}" y="${R[1] - 1}" width="${R[2] - R[0] + 2}" height="${R[3] - R[1] + 2}"/>`;
      }
    }
    if (this.textSel && this.textSel.page === i) {
      for (const r of this.textSel.rects) {
        const R = G.userRectToDisp(pi, z, r);
        html += `<rect class="text-sel" x="${R[0]}" y="${R[1]}" width="${R[2] - R[0]}" height="${R[3] - R[1]}"/>`;
      }
    }
    html += this.app.tools ? this.app.tools.selectionSvg(i, this) : '';
    html += this.tempDisp.get(i) || '';
    pe.gd.innerHTML = html;
  }
  drawOverlays() { this.pageEls.forEach((pe, i) => { if (pe.drawn) this.drawOverlay(i); }); }

  // ---------------------------------------------------------------- coordinates
  pageAt(clientX, clientY, clamp = false) {
    const d = this.doc; if (!d || !d.layout) return null;
    const r = this.inner.getBoundingClientRect();
    const X = clientX - r.left, Y = clientY - r.top;
    let best = null, bd = Infinity;
    d.layout.forEach((l, i) => {
      if (l.hidden) return;
      const dx = X < l.x ? l.x - X : X > l.x + l.w ? X - l.x - l.w : 0;
      const dy = Y < l.y ? l.y - Y : Y > l.y + l.h ? Y - l.y - l.h : 0;
      const dd = Math.hypot(dx, dy);
      if (dd < bd) { bd = dd; best = i; }
    });
    if (best == null || (!clamp && bd > 0)) return null;
    const l = d.layout[best];
    let px = X - l.x, py = Y - l.y;
    if (clamp) { px = Math.max(0, Math.min(l.w, px)); py = Math.max(0, Math.min(l.h, py)); }
    const [x, y] = G.toUser(d.pages[best], d.zoom, px, py);
    return { page: best, X: px, Y: py, x, y };
  }
  // map a user point on a page to client coordinates
  toClient(page, x, y) {
    const d = this.doc, l = d.layout[page];
    const [X, Y] = G.toDisp(d.pages[page], d.zoom, x, y);
    const r = this.inner.getBoundingClientRect();
    return [r.left + l.x + X, r.top + l.y + Y];
  }

  // ---------------------------------------------------------------- zoom/nav
  _onWheel(e) {
    if (!this.doc) return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018));
      this.zoomTo(this.doc.zoom * f, e.clientX, e.clientY);
    }
  }

  zoomTo(z, cx, cy) {
    const d = this.doc; if (!d) return;
    z = Math.max(0.05, Math.min(64, z));
    const r = this.el.getBoundingClientRect();
    if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const anchor = this.pageAt(cx, cy, true);
    d.zoom = z;
    this.layout();
    if (anchor) {
      const l = d.layout[anchor.page];
      const [X, Y] = G.toDisp(d.pages[anchor.page], z, anchor.x, anchor.y);
      this.el.scrollLeft = l.x + X - (cx - r.left);
      this.el.scrollTop = l.y + Y - (cy - r.top);
    }
    for (const pe of this.pageEls) { pe.drawn = false; }
    this.update();
    this.app.onZoom(this);
  }

  fitWidth() {
    const d = this.doc; if (!d) return;
    const pi = d.pages[d.currentPage] || d.pages[0];
    const [w] = G.dispSize(pi);
    const z = (this.el.clientWidth - PAD * 2 - 4) / w;
    this._zoomKeepPage(z);
  }
  fitPage() {
    const d = this.doc; if (!d) return;
    const pi = d.pages[d.currentPage] || d.pages[0];
    const [w, h] = G.dispSize(pi);
    const z = Math.min((this.el.clientWidth - PAD * 2) / w, (this.el.clientHeight - PAD * 2) / h);
    this._zoomKeepPage(z);
    this.goToPage(d.currentPage, true);
  }
  _zoomKeepPage(z) {
    const d = this.doc;
    const cur = d.currentPage;
    const l0 = d.layout ? d.layout[cur] : null;
    const off = l0 ? (this.el.scrollTop - l0.y) / (l0.h || 1) : 0;
    d.zoom = Math.max(0.05, Math.min(64, z));
    this.layout();
    const l = d.layout[cur];
    this.el.scrollTop = l.y + off * l.h;
    this.el.scrollLeft = (this.inner.scrollWidth - this.el.clientWidth) / 2;
    for (const pe of this.pageEls) pe.drawn = false;
    this.update();
    this.app.onZoom(this);
  }

  goToPage(i, top = true) {
    const d = this.doc; if (!d) return;
    i = Math.max(0, Math.min(d.pages.length - 1, i));
    if (this.mode === 'single') { d.currentPage = i; this.layout(); this.el.scrollTop = 0; for (const pe of this.pageEls) pe.drawn = false; this.update(); this.app.onPageChange(this); return; }
    const l = d.layout[i];
    this.el.scrollTop = l.y - (top ? PAD / 2 : 0);
    d.currentPage = i;
    this.update();
    this.app.onPageChange(this);
  }

  // scroll so a user-space rect is visible (centred)
  showRect(page, rect, zoomToFit = false) {
    const d = this.doc;
    if (this.mode === 'single' && d.currentPage !== page) { d.currentPage = page; this.layout(); for (const pe of this.pageEls) pe.drawn = false; }
    if (zoomToFit) {
      const R = G.userRectToDisp(d.pages[page], 1, rect);
      const w = R[2] - R[0], h = R[3] - R[1];
      const z = Math.min(this.el.clientWidth / (w * 1.6 + 1), this.el.clientHeight / (h * 1.6 + 1), 8);
      d.zoom = Math.max(0.1, z);
      this.layout();
      for (const pe of this.pageEls) pe.drawn = false;
      this.app.onZoom(this);
    }
    const l = d.layout[page];
    const R = G.userRectToDisp(d.pages[page], d.zoom, rect);
    const cx = l.x + (R[0] + R[2]) / 2, cy = l.y + (R[1] + R[3]) / 2;
    this.el.scrollLeft = cx - this.el.clientWidth / 2;
    this.el.scrollTop = cy - this.el.clientHeight / 2;
    this.update();
  }

  setMode(mode) {
    this.mode = mode;
    this.layout();
    for (const pe of this.pageEls) pe.drawn = false;
    this.goToPage(this.doc ? this.doc.currentPage : 0);
  }

  // invalidate rendering after page operations
  pagesChanged() {
    this.cache.clear();
    const s = { left: this.el.scrollLeft, top: this.el.scrollTop };
    this.rebuild();
    this.el.scrollLeft = s.left; this.el.scrollTop = s.top;
    this.update();
  }
}
