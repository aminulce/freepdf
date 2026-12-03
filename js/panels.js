// Side panels, properties, markups list and status bar.
import * as api from './api.js';
import * as G from './geom.js';
import { icon, logo } from './icons.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
const SWATCHES = ['#e0201b', '#f97316', '#ffe100', '#15803d', '#1d4ed8', '#7c3aed', '#db2777', '#000000', '#6b7280', '#ffffff'];
export const STATUSES = ['', 'Accepted', 'Rejected', 'Cancelled', 'Completed', 'In Progress', 'Question'];

// ====================================================================== Sidebar
export class Sidebar {
  constructor(app, el) {
    this.app = app;
    this.el = el;
    this.tab = 'thumbs';
    this.thumbSel = new Set();
    this.searchResults = [];
    this.searchIdx = -1;
    el.innerHTML = `
      <div class="side-tabs">
        <button class="rail-logo" title="FreePDF menu">${logo()}</button>
        ${[['thumbs', 'Pages'], ['bookmarks', 'Bookmarks'], ['search', 'Search'], ['toolchest', 'Tool Chest'], ['scale', 'Measurements']]
          .map(([k, t]) => `<button class="side-tab" data-tab="${k}" title="${t}">${icon(k)}</button>`).join('')}
      </div>
      <div class="side-body">
        <div class="side-head"><span class="side-title"></span><span class="side-actions"></span></div>
        <div class="side-content"></div>
      </div>`;
    this.content = el.querySelector('.side-content');
    this.title = el.querySelector('.side-title');
    this.actions = el.querySelector('.side-actions');
    el.querySelector('.rail-logo').addEventListener('mousedown', (e) => { e.preventDefault(); this.app.menus.appMenu(e.currentTarget); });
    el.querySelectorAll('.side-tab').forEach((b) => b.addEventListener('click', () => this.show(b.dataset.tab === this.tab && !el.classList.contains('collapsed') ? null : b.dataset.tab)));
    this.thumbObserver = new IntersectionObserver((ents) => {
      for (const en of ents) if (en.isIntersecting) this._loadThumb(en.target);
    }, { root: this.content, rootMargin: '300px' });
  }

  show(tab) {
    if (!tab) { this.el.classList.add('collapsed'); this.app.viewer.update(); return; }
    this.el.classList.remove('collapsed');
    this.tab = tab;
    this.el.querySelectorAll('.side-tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    this.render();
    requestAnimationFrame(() => { if (this.app.doc) { this.app.viewer.layout(); this.app.viewer.update(); } });
  }

  render() {
    const t = this.tab;
    this.title.textContent = { thumbs: 'Pages', bookmarks: 'Bookmarks', search: 'Search', toolchest: 'Tool Chest', scale: 'Measurements' }[t];
    this.actions.innerHTML = '';
    this.content.innerHTML = '';
    this.content.className = 'side-content ' + t;
    if (t === 'toolchest') return this.renderToolChest();
    if (!this.app.doc) { this.content.innerHTML = '<div class="empty">No document open</div>'; return; }
    if (t === 'thumbs') this.renderThumbs();
    else if (t === 'bookmarks') this.renderBookmarks();
    else if (t === 'search') this.renderSearch();
    else if (t === 'scale') this.renderScale();
  }

  refresh(what) {
    if (this.el.classList.contains('collapsed')) return;
    if (what === 'page' && this.tab === 'thumbs') return this.markCurrentThumb();
    if (what === 'page' && this.tab === 'scale') return this.renderScale();
    if (what === 'markups' && this.tab === 'thumbs') return this.updateThumbBadges();
    if (what === 'markups' && this.tab === 'scale') return this.renderScale();
    if (what === 'markups') return;
    this.render();
  }

  // ------------------------------------------------------------ thumbnails
  renderThumbs() {
    const d = this.app.doc;
    this.actions.innerHTML = `
      <button class="ib" data-a="rotl" title="Rotate selected pages left">${icon('rotateccw')}</button>
      <button class="ib" data-a="rotr" title="Rotate selected pages right">${icon('rotate')}</button>
      <button class="ib" data-a="ins" title="Insert pages...">${icon('insert')}</button>
      <button class="ib" data-a="ext" title="Extract selected pages...">${icon('extract')}</button>
      <button class="ib" data-a="del" title="Delete selected pages">${icon('trash')}</button>`;
    this.actions.onclick = (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      const pages = this.selectedPages();
      if (a === 'rotl') this.app.pageOps.rotate(pages, -90);
      if (a === 'rotr') this.app.pageOps.rotate(pages, 90);
      if (a === 'ins') this.app.dialogs.insertPages();
      if (a === 'ext') this.app.dialogs.extractPages(pages);
      if (a === 'del') this.app.pageOps.remove(pages);
    };
    const W = 150;
    const frag = document.createDocumentFragment();
    d.pages.forEach((pi, i) => {
      const [w, hh] = G.dispSize(pi);
      const th = Math.round(W * hh / w);
      const el = h(`<div class="thumb" data-page="${i}" draggable="true">
          <div class="thumb-img" style="width:${W}px;height:${Math.min(th, 260)}px"><img alt="" draggable="false"><span class="badge"></span></div>
          <div class="thumb-label">${esc(pi.label)}</div></div>`);
      el.addEventListener('click', (e) => this.thumbClick(e, i));
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!this.thumbSel.has(i)) { this.thumbSel = new Set([i]); this.markCurrentThumb(); } this.app.menus.pageMenu(e.clientX, e.clientY, this.selectedPages()); });
      el.addEventListener('dragstart', (e) => { if (!this.thumbSel.has(i)) { this.thumbSel = new Set([i]); this.markCurrentThumb(); } e.dataTransfer.setData('text/x-pm-pages', JSON.stringify(this.selectedPages())); e.dataTransfer.effectAllowed = 'move'; });
      el.addEventListener('dragover', (e) => { if (!e.dataTransfer.types.includes('text/x-pm-pages')) return; e.preventDefault(); const r = el.getBoundingClientRect(); el.classList.toggle('drop-before', e.clientY < r.top + r.height / 2); el.classList.toggle('drop-after', e.clientY >= r.top + r.height / 2); });
      el.addEventListener('dragleave', () => el.classList.remove('drop-before', 'drop-after'));
      el.addEventListener('drop', (e) => {
        e.preventDefault();
        const after = el.classList.contains('drop-after');
        el.classList.remove('drop-before', 'drop-after');
        const pages = JSON.parse(e.dataTransfer.getData('text/x-pm-pages') || '[]');
        this.app.pageOps.moveTo(pages, after ? i + 1 : i);
      });
      el._scale = W / w;
      frag.appendChild(el);
    });
    this.content.appendChild(frag);
    this.content.querySelectorAll('.thumb').forEach((t) => this.thumbObserver.observe(t));
    this.markCurrentThumb();
    this.updateThumbBadges();
  }
  _loadThumb(el) {
    const d = this.app.doc; if (!d) return;
    const i = +el.dataset.page;
    const img = el.querySelector('img');
    const key = d.version + ':' + i;
    if (img.dataset.key === key) return;
    img.dataset.key = key;
    api.render(d.id, { p: i, s: Math.round(el._scale * (window.devicePixelRatio || 1) * 1000) / 1000, v: d.version, f: 'j' })
      .then((src) => { if (img.dataset.key === key) img.src = src; }).catch(() => {});
  }
  thumbClick(e, i) {
    if (e.shiftKey && this.thumbSel.size) {
      const anchor = this._anchor ?? [...this.thumbSel][0];
      const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)];
      this.thumbSel = new Set(); for (let k = a; k <= b; k++) this.thumbSel.add(k);
    } else if (e.ctrlKey || e.metaKey) {
      if (this.thumbSel.has(i)) this.thumbSel.delete(i); else this.thumbSel.add(i);
      this._anchor = i;
    } else {
      this.thumbSel = new Set([i]); this._anchor = i;
      this.app.viewer.goToPage(i);
    }
    this.markCurrentThumb();
  }
  selectedPages() {
    const d = this.app.doc;
    const s = [...this.thumbSel].filter((i) => i < d.pages.length).sort((a, b) => a - b);
    return s.length ? s : [d.currentPage];
  }
  markCurrentThumb() {
    const d = this.app.doc; if (!d) return;
    this.content.querySelectorAll('.thumb').forEach((t) => {
      const i = +t.dataset.page;
      t.classList.toggle('current', i === d.currentPage);
      t.classList.toggle('sel', this.thumbSel.has(i));
    });
    const cur = this.content.querySelector('.thumb.current');
    if (cur && this.tab === 'thumbs') {
      const cr = cur.getBoundingClientRect(), pr = this.content.getBoundingClientRect();
      if (cr.top < pr.top || cr.bottom > pr.bottom) cur.scrollIntoView({ block: 'nearest' });
    }
  }
  updateThumbBadges() {
    const d = this.app.doc; if (!d) return;
    const counts = {};
    for (const m of d.markups) counts[m.page] = (counts[m.page] || 0) + 1;
    this.content.querySelectorAll('.thumb').forEach((t) => {
      const n = counts[+t.dataset.page] || 0;
      const b = t.querySelector('.badge');
      b.textContent = n || '';
      b.style.display = n ? '' : 'none';
    });
  }

  // ------------------------------------------------------------ bookmarks
  renderBookmarks() {
    const d = this.app.doc;
    this.actions.innerHTML = `<button class="ib" data-a="add" title="Add bookmark for current page">${icon('plus')}</button>
      <button class="ib" data-a="del" title="Delete selected bookmark">${icon('trash')}</button>`;
    this.actions.onclick = async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'add') {
        const title = await this.app.dialogs.prompt('Add Bookmark', 'Title', `Page ${d.pages[d.currentPage].label}`);
        if (title) this.app.setOutline([...d.outline, { title, page: d.currentPage, level: 0 }], 'Add bookmark');
      }
      if (a === 'del' && this._bmSel != null) {
        const items = d.outline.filter((_, i) => i !== this._bmSel);
        this._bmSel = null;
        this.app.setOutline(items, 'Delete bookmark');
      }
    };
    if (!d.outline.length) { this.content.innerHTML = '<div class="empty">No bookmarks.<br>Use + to bookmark the current page.</div>'; return; }
    d.outline.forEach((b, i) => {
      const el = h(`<div class="bm${i === this._bmSel ? ' sel' : ''}" style="padding-left:${8 + b.level * 14}px" title="Page ${b.page != null ? b.page + 1 : '-'}">${icon('bookmarks')}<span>${esc(b.title)}</span></div>`);
      el.addEventListener('click', () => { this._bmSel = i; this.content.querySelectorAll('.bm').forEach((x, k) => x.classList.toggle('sel', k === i)); if (b.page != null) this.app.viewer.goToPage(b.page); });
      el.addEventListener('dblclick', async () => {
        const title = await this.app.dialogs.prompt('Rename Bookmark', 'Title', b.title);
        if (title) this.app.setOutline(d.outline.map((x, k) => (k === i ? { ...x, title } : x)), 'Rename bookmark');
      });
      this.content.appendChild(el);
    });
  }

  // ------------------------------------------------------------ search
  renderSearch() {
    const box = h(`<div class="search-box">
        <div class="row"><input type="search" class="search-q" placeholder="Find text in document" value="${esc(this._lastQ || '')}"><button class="btn primary sm" data-a="go">Search</button></div>
        <div class="row opts"><label><input type="checkbox" class="s-case"> Match case</label><label><input type="checkbox" class="s-word"> Whole words</label></div>
        <div class="row s-summary"></div>
      </div>`);
    const list = h('<div class="search-results"></div>');
    this.content.append(box, list);
    const q = box.querySelector('.search-q');
    const run = () => this.runSearch(q.value, box.querySelector('.s-case').checked, box.querySelector('.s-word').checked);
    box.querySelector('[data-a=go]').onclick = run;
    q.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { if (q.value === this._lastQ && this.searchResults.length) this.step(e.shiftKey ? -1 : 1); else run(); } });
    this.drawResults();
    if (this._focusNext) { this._focusNext = false; setTimeout(() => { q.focus(); q.select(); }, 0); }
  }
  focusSearch() { this._focusNext = true; this.show('search'); }
  async runSearch(qs, mcase, word) {
    const d = this.app.doc; if (!d || !qs) return;
    this._lastQ = qs;
    const r = await api.get(`doc/${d.id}/search`, { q: qs, case: mcase ? 1 : 0, word: word ? 1 : 0 });
    this.searchResults = r.results;
    this.searchIdx = -1;
    d.searchHits = r.results.map((x) => ({ ...x }));
    this.drawResults();
    if (r.results.length) this.step(1);
    else { this.app.viewer.drawOverlays(); }
  }
  drawResults() {
    const list = this.content.querySelector('.search-results');
    const sum = this.content.querySelector('.s-summary');
    if (!list) return;
    list.innerHTML = '';
    const res = this.searchResults;
    if (sum) sum.innerHTML = this._lastQ ? `${res.length} result${res.length === 1 ? '' : 's'}${res.length ? ` <button class="btn sm" data-a="hlall">Highlight all</button>` : ''}` : '';
    sum?.querySelector('[data-a=hlall]')?.addEventListener('click', () => this.app.highlightSearchResults());
    const q = (this._lastQ || '').toLowerCase();
    res.slice(0, 1500).forEach((r, i) => {
      const ctx = esc(r.context);
      const k = ctx.toLowerCase().indexOf(esc(q));
      const html = k >= 0 ? ctx.slice(0, k) + '<mark>' + ctx.slice(k, k + esc(q).length) + '</mark>' + ctx.slice(k + esc(q).length) : ctx;
      const el = h(`<div class="sr${i === this.searchIdx ? ' cur' : ''}"><span class="pg">p.${r.page + 1}</span><span class="ctx">${html}</span></div>`);
      el.onclick = () => { this.searchIdx = i - 1; this.step(1); };
      list.appendChild(el);
    });
  }
  step(dir) {
    const res = this.searchResults; if (!res.length) return;
    this.searchIdx = (this.searchIdx + dir + res.length) % res.length;
    const r = res[this.searchIdx];
    const d = this.app.doc;
    d.searchHits.forEach((x, i) => { x.current = i === this.searchIdx; });
    const b = G.bboxOf(r.rects.flatMap((q) => [[q[0], q[1]], [q[2], q[3]]]));
    this.app.viewer.showRect(r.page, b);
    this.app.viewer.drawOverlays();
    this.content.querySelectorAll('.sr').forEach((el, i) => el.classList.toggle('cur', i === this.searchIdx));
    this.content.querySelector('.sr.cur')?.scrollIntoView({ block: 'nearest' });
  }

  // ------------------------------------------------------------ tool chest
  renderToolChest() {
    const app = this.app;
    const cfg = app.config;
    this.actions.innerHTML = `<button class="ib" data-a="add" title="Add selected markup to My Tools">${icon('plus')}</button>`;
    this.actions.onclick = () => app.addSelectionToToolChest();
    const section = (title, items, kind) => {
      const sec = h(`<div class="tc-sec"><div class="tc-title">${title}</div><div class="tc-items"></div></div>`);
      const box = sec.querySelector('.tc-items');
      if (!items.length) box.innerHTML = `<div class="empty sm">${kind === 'mine' ? 'Right-click a markup → "Add to Tool Chest"' : 'Tools you use appear here'}</div>`;
      items.forEach((it, i) => {
        const col = it.style?.color || '#888';
        const fill = it.style?.fill;
        const el = h(`<div class="tc-item" title="${esc(G.TYPE_INFO[it.type]?.label || it.type)}${it.text ? ': ' + esc(it.text) : ''}">
          <span class="tc-ic" style="color:${col}">${icon(it.type)}</span>
          <span class="tc-name">${esc(it.name || it.subject || G.TYPE_INFO[it.type]?.label)}</span>
          <span class="tc-sw" style="background:${fill || 'transparent'};border-color:${col}"></span></div>`);
        el.onclick = () => app.tools.setTool(it.type, JSON.parse(JSON.stringify(it)));
        el.oncontextmenu = (e) => {
          e.preventDefault();
          if (kind === 'builtin') return;
          app.menus.show(e.clientX, e.clientY, [
            kind === 'mine' && { label: 'Rename...', fn: async () => { const n = await app.dialogs.prompt('Rename Tool', 'Name', it.name || ''); if (n) { it.name = n; app.saveConfigSoon(); this.render(); } } },
            { label: 'Remove', fn: () => { const arr = kind === 'mine' ? cfg.toolchest : cfg.prefs.recentTools; arr.splice(i, 1); app.saveConfigSoon(); this.render(); } },
          ].filter(Boolean));
        };
        box.appendChild(el);
      });
      return sec;
    };
    this.content.appendChild(section('My Tools', cfg.toolchest || [], 'mine'));
    this.content.appendChild(section('Recent', (cfg.prefs?.recentTools || []).slice(0, 12), 'recent'));
    this.content.appendChild(section('Built-in', BUILTIN_TOOLS, 'builtin'));
  }

  // ------------------------------------------------------------ measurements
  renderScale() {
    const d = this.app.doc;
    if (!d) return;
    const p = d.currentPage;
    const sc = d.scaleFor(p);
    const has = !!d.scales[p];
    const totals = {};
    for (const m of d.markups) {
      if (m.page !== p || !G.TYPE_INFO[m.type]?.measure) continue;
      const v = G.measureOf(m, d.scaleFor(m.page));
      if (!v) continue;
      const key = v.kind + '|' + v.unit;
      totals[key] = totals[key] || { kind: v.kind, unit: v.unit, value: 0, n: 0 };
      totals[key].value += v.value; totals[key].n++;
    }
    this.content.innerHTML = `
      <div class="scale-card">
        <div class="lbl">Page ${esc(d.pages[p].label)} scale</div>
        <div class="scale-val">${esc(has ? sc.label : 'Not set (1" = 1")')}</div>
        <div class="btn-row"><button class="btn sm primary" data-a="set">Set Scale...</button><button class="btn sm" data-a="cal">Calibrate</button></div>
        ${has ? `<div class="btn-row"><button class="btn sm" data-a="all">Apply to all pages</button><button class="btn sm" data-a="clr">Clear</button></div>` : ''}
      </div>
      <div class="tc-title">Measure</div>
      <div class="m-tools">${['m_length', 'm_polylength', 'm_area', 'm_rect', 'm_perimeter', 'm_angle', 'm_count'].map((t) => `<button class="ib lg" data-tool="${t}" title="${G.TYPE_INFO[t].label}">${icon(t)}<span>${G.TYPE_INFO[t].label}</span></button>`).join('')}</div>
      <div class="tc-title">Totals on this page</div>
      <div class="totals">${Object.values(totals).map((t) => `<div><span>${t.kind} (${t.n})</span><b>${t.kind === 'Count' ? t.value : t.value.toLocaleString(undefined, { maximumFractionDigits: sc.precision ?? 2 })} ${esc(t.unit)}</b></div>`).join('') || '<div class="empty sm">No measurements yet</div>'}</div>`;
    this.content.onclick = (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      const tool = e.target.closest('[data-tool]')?.dataset.tool;
      if (tool) this.app.tools.setTool(tool);
      if (a === 'set') this.app.dialogs.scale(p);
      if (a === 'cal') this.app.tools.setTool('calibrate');
      if (a === 'all') this.app.setScale(d.pages.map((_, i) => i), sc);
      if (a === 'clr') this.app.setScale([p], null);
    };
  }
}

export const BUILTIN_TOOLS = [
  { type: 'cloud', name: 'Revision Cloud', subject: 'Revision Cloud', style: { color: '#e0201b', width: 1.5, cloud: 1, cloudSize: 14 } },
  { type: 'callout', name: 'Callout (Red)', subject: 'Callout', style: { color: '#e0201b', fontColor: '#e0201b', fill: '#ffffff', fontSize: 12 } },
  { type: 'textbox', name: 'Comment Text', subject: 'Comment', style: { color: '#1d4ed8', fontColor: '#1d4ed8', width: 0, fill: null, fontSize: 12 } },
  { type: 'arrow', name: 'Arrow (Red)', subject: 'Arrow', style: { color: '#e0201b', width: 2, headEnd: 'closed' } },
  { type: 'rect', name: 'Hatch Area', subject: 'Area of Work', style: { color: '#f97316', width: 1, fill: '#f97316', fillOpacity: 0.2 } },
  { type: 'highlight', name: 'Highlight (Yellow)', subject: 'Highlight', style: { color: '#ffe100', opacity: 0.6 } },
  { type: 'highlight', name: 'Highlight (Green)', subject: 'Highlight', style: { color: '#7cf07a', opacity: 0.6 } },
  { type: 'stamp', name: 'Approved', subject: 'Approved', text: 'APPROVED', style: { color: '#15803d' } },
  { type: 'stamp', name: 'Rejected', subject: 'Rejected', text: 'REJECTED', style: { color: '#b91c1c' } },
  { type: 'stamp', name: 'Reviewed', subject: 'Reviewed', text: 'REVIEWED', style: { color: '#1d4ed8' } },
  { type: 'm_length', name: 'Length (Blue)', subject: 'Length', style: { color: '#1d4ed8' } },
  { type: 'm_area', name: 'Area (Green)', subject: 'Area', style: { color: '#15803d', fill: '#22c55e', fillOpacity: 0.2 } },
  { type: 'm_count', name: 'Count (Red)', subject: 'Count', style: { color: '#e0201b' } },
  { type: 'm_count', name: 'Count (Blue)', subject: 'Count', style: { color: '#1d4ed8' } },
];

// ====================================================================== Properties
export class Props {
  constructor(app, el) {
    this.app = app;
    this.el = el;
    el.innerHTML = `<div class="panel-head"><span>Properties</span></div><div class="props-body"></div>`;
    this.body = el.querySelector('.props-body');
  }

  focusComment() {
    if (this.app.layoutState.right === false) this.app.togglePanel('right', true);
    setTimeout(() => this.body.querySelector('[data-k=comment]')?.focus(), 30);
  }

  render() {
    const app = this.app, d = app.doc;
    if (!d) { this.body.innerHTML = '<div class="empty">Open a PDF to begin.</div>'; return; }
    const sel = [...d.selection].map((id) => d.byId(id)).filter(Boolean);
    if (this._editing && document.activeElement && this.body.contains(document.activeElement) && sel.length && this._lastSelKey === sel.map((m) => m.id).join()) {
      // don't rebuild while the user is typing in a field; just refresh measurement text
      this.refreshMeasure(sel);
      return;
    }
    this._lastSelKey = sel.map((m) => m.id).join();
    const tool = app.tools.active;
    if (!sel.length && G.DEFAULT_STYLES[tool]) return this.renderTool(tool);
    if (!sel.length) return this.renderDoc();
    this.renderMarkups(sel);
  }

  renderDoc() {
    const d = this.app.doc;
    const pi = d.pages[d.currentPage];
    const [w, hh] = G.dispSize(pi);
    const nm = d.markups.length;
    this.body.innerHTML = `
      <div class="pgroup"><div class="pg-title">Document</div>
        <div class="kv"><span>Name</span><b title="${esc(d.path || '')}">${esc(d.name)}</b></div>
        <div class="kv"><span>Location</span><b class="path" title="${esc(d.path || '')}">${esc(d.path ? d.path.replace(/\/[^/]*$/, '') : '(not saved)')}</b></div>
        <div class="kv"><span>Pages</span><b>${d.pages.length}</b></div>
        <div class="kv"><span>Markups</span><b>${nm}</b></div></div>
      <div class="pgroup"><div class="pg-title">Page ${esc(pi.label)}</div>
        <div class="kv"><span>Size</span><b>${(w / 72).toFixed(2)}" x ${(hh / 72).toFixed(2)}" (${(w * 25.4 / 72).toFixed(0)} x ${(hh * 25.4 / 72).toFixed(0)} mm)</b></div>
        <div class="kv"><span>Rotation</span><b>${pi.rotate}°</b></div>
        <div class="kv"><span>Scale</span><b><a href="#" data-a="scale">${esc(d.scales[d.currentPage]?.label || 'Not set')}</a></b></div></div>
      <div class="hint">Select a markup to edit its properties, or pick a tool to set its defaults.</div>`;
    this.body.querySelector('[data-a=scale]').onclick = (e) => { e.preventDefault(); this.app.dialogs.scale(d.currentPage); };
  }

  renderTool(tool) {
    const s = this.app.tools.styleFor(tool);
    this.body.innerHTML = `<div class="pgroup"><div class="pg-title">${esc(G.TYPE_INFO[tool]?.label || tool)} tool defaults</div></div>`;
    this.body.appendChild(this.styleFields(tool, s, (patch) => this.app.tools.setToolStyle(tool, patch), true));
    if (tool === 'stamp') {
      const st = this.app.tools.stamp;
      const g = h(`<div class="pgroup"><div class="pg-title">Stamp</div><div class="kv"><span>Text</span><b>${esc(st.text)}</b></div><button class="btn sm" data-a="pick">Choose stamp...</button></div>`);
      g.querySelector('[data-a=pick]').onclick = () => this.app.dialogs.stampPicker();
      this.body.appendChild(g);
    }
  }

  renderMarkups(sel) {
    const app = this.app, d = app.doc;
    const m = sel[0];
    const multi = sel.length > 1;
    const sameType = sel.every((x) => x.type === m.type);
    const type = sameType ? m.type : null;
    const s = { ...G.DEFAULT_STYLES[m.type], ...m.style };
    const ids = sel.map((x) => x.id);
    const info = G.TYPE_INFO[m.type];
    const fmtDate = (iso) => { try { return iso ? new Date(iso).toLocaleString() : ''; } catch (e) { return iso; } };
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div class="pgroup"><div class="pg-title">${multi ? `${sel.length} markups selected` : esc(info?.label || m.type)}${m.locked ? ' <span class="pill">Locked</span>' : ''}</div>
        <label class="fld"><span>Subject</span><input data-k="subject" value="${esc(multi ? (sel.every((x) => x.subject === m.subject) ? m.subject : '') : m.subject)}" placeholder="${multi ? '(mixed)' : ''}"></label>
        ${info?.measure ? `<label class="fld"><span>Label</span><input data-k="label" value="${esc(m.label || '')}" placeholder="e.g. Wall A"></label>` : ''}
        ${(type === 'textbox' || type === 'callout') && !multi ? `<label class="fld col"><span>Text</span><textarea data-k="text" rows="3">${esc(m.text || '')}</textarea></label>` : ''}
        ${type === 'stamp' && !multi ? `<label class="fld"><span>Stamp text</span><input data-k="text" value="${esc(m.text || '')}"></label><label class="fld"><span>Sub text</span><input data-k="subtext" value="${esc(m.subtext || '')}"></label>` : ''}
        <label class="fld col"><span>Comment</span><textarea data-k="comment" rows="3" placeholder="Add a comment...">${esc(multi ? '' : m.comment || '')}</textarea></label>
        <label class="fld"><span>Status</span><select data-k="status">${STATUSES.map((st) => `<option value="${st}"${(m.status || '') === st ? ' selected' : ''}>${st || 'None'}</option>`).join('')}</select></label>
        <label class="fld"><span>Author</span><input data-k="author" value="${esc(m.author || '')}"></label>
        ${!multi ? `<div class="kv sm"><span>Created</span><b>${esc(fmtDate(m.created))}</b></div><div class="kv sm"><span>Modified</span><b>${esc(fmtDate(m.modified))}</b></div><div class="kv sm"><span>Page</span><b>${esc(d.pages[m.page]?.label)}</b></div>` : ''}
        <label class="chk"><input type="checkbox" data-k="locked"${m.locked ? ' checked' : ''}> Locked</label>
      </div>
      <div class="pgroup measure-box"></div>`;
    this.body.innerHTML = '';
    this.body.appendChild(wrap);
    this.refreshMeasure(sel);
    // text fields
    wrap.querySelectorAll('[data-k]').forEach((inp) => {
      const k = inp.dataset.k;
      const apply = (commit) => {
        const v = inp.type === 'checkbox' ? inp.checked : inp.value;
        if (commit) {
          d.update(ids, (x) => { x[k] = v; }, 'Edit ' + k);
          app.onMarkupsChanged();
        } else {
          for (const x of sel) x[k] = v;
          app.viewer.redraw([...new Set(sel.map((x) => x.page))]);
        }
      };
      inp.addEventListener('focus', () => { this._editing = true; });
      inp.addEventListener('blur', () => { this._editing = false; });
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && inp.tagName === 'INPUT') inp.blur(); });
      if (inp.tagName === 'SELECT' || inp.type === 'checkbox') inp.addEventListener('change', () => apply(true));
      else { inp.addEventListener('input', () => apply(false)); inp.addEventListener('change', () => apply(true)); }
    });
    const styleType = type || m.type;
    this.body.appendChild(this.styleFields(styleType, s, (patch, commit) => {
      if (commit) {
        d.update(ids, (x) => { x.style = { ...x.style, ...patch }; }, 'Change style');
        app.onMarkupsChanged();
      } else {
        for (const x of sel) x.style = { ...x.style, ...patch };
        app.viewer.redraw([...new Set(sel.map((x) => x.page))]);
      }
    }));
    const act = h(`<div class="pgroup actions">
      <button class="btn sm" data-a="chest">${icon('toolchest')} Add to Tool Chest</button>
      <button class="btn sm" data-a="def">Set as tool default</button>
      <button class="btn sm danger" data-a="del">${icon('trash')} Delete</button></div>`);
    act.onclick = (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'chest') app.addSelectionToToolChest();
      if (a === 'def') { app.tools.setToolStyle(m.type, { ...m.style }); app.toast(`Defaults for ${info.label} updated`); }
      if (a === 'del') app.deleteSelection();
    };
    this.body.appendChild(act);
  }

  refreshMeasure(sel) {
    const box = this.body.querySelector('.measure-box');
    if (!box) return;
    const d = this.app.doc;
    const ms = sel.filter((m) => G.TYPE_INFO[m.type]?.measure);
    if (!ms.length) { box.style.display = 'none'; return; }
    box.style.display = '';
    let html = '<div class="pg-title">Measurement</div>';
    if (ms.length === 1) {
      const m = ms[0];
      const v = G.measureOf(m, d.scaleFor(m.page));
      html += `<div class="measure-val">${esc(v.text)}</div>`;
      if (v.perimeter) html += `<div class="kv sm"><span>Perimeter</span><b>${esc(v.perimeter)}</b></div>`;
      if (v.dims) html += `<div class="kv sm"><span>Dimensions</span><b>${esc(v.dims)}</b></div>`;
      if (m.type === 'm_area' || m.type === 'm_polylength' || m.type === 'm_perimeter') html += `<div class="kv sm"><span>Vertices</span><b>${m.pts.length}</b></div>`;
    } else {
      const tot = {};
      for (const m of ms) { const v = G.measureOf(m, d.scaleFor(m.page)); const k = v.kind + v.unit; tot[k] = tot[k] || { ...v, value: 0, n: 0 }; tot[k].value += v.value; tot[k].n++; }
      for (const t of Object.values(tot)) html += `<div class="kv"><span>Total ${t.kind} (${t.n})</span><b>${t.value.toLocaleString(undefined, { maximumFractionDigits: 3 })} ${esc(t.unit)}</b></div>`;
    }
    const p = ms[0].page;
    html += `<div class="kv sm"><span>Scale</span><b><a href="#" data-a="scale">${esc(d.scales[p]?.label || 'Not set')}</a></b></div>`;
    box.innerHTML = html;
    box.querySelector('[data-a=scale]').onclick = (e) => { e.preventDefault(); this.app.dialogs.scale(p); };
  }

  styleFields(type, s, onChange, isTool = false) {
    const has = (k) => k in (G.DEFAULT_STYLES[type] || {});
    const g = h(`<div class="pgroup"><div class="pg-title">Appearance</div></div>`);
    const add = (html) => { const el = h(html); g.appendChild(el); return el; };
    const colorRow = (label, key, val, allowNone = false) => {
      const el = add(`<div class="fld color"><span>${label}</span><div class="cwrap">
        ${allowNone ? `<label class="none"><input type="checkbox" ${val ? 'checked' : ''}> </label>` : ''}
        <input type="color" value="${val || '#ffffff'}" ${allowNone && !val ? 'disabled' : ''}>
        <div class="swatches">${SWATCHES.map((c) => `<button class="sw" style="background:${c}" data-c="${c}" title="${c}"></button>`).join('')}</div></div></div>`);
      const ci = el.querySelector('input[type=color]');
      const cb = el.querySelector('.none input');
      ci.addEventListener('input', () => onChange({ [key]: ci.value }, false));
      ci.addEventListener('change', () => onChange({ [key]: ci.value }, true));
      if (cb) cb.addEventListener('change', () => { ci.disabled = !cb.checked; onChange({ [key]: cb.checked ? ci.value : null }, true); });
      el.querySelectorAll('.sw').forEach((b) => b.addEventListener('click', () => { ci.value = b.dataset.c; if (cb) { cb.checked = true; ci.disabled = false; } onChange({ [key]: b.dataset.c }, true); }));
    };
    const numRow = (label, key, val, min, max, step, unit = '') => {
      const el = add(`<label class="fld"><span>${label}</span><div class="num"><input type="range" min="${min}" max="${max}" step="${step}" value="${val}"><input type="number" min="${min}" max="${max}" step="${step}" value="${+(+val).toFixed(2)}"><i>${unit}</i></div></label>`);
      const [r, n] = el.querySelectorAll('input');
      r.addEventListener('input', () => { n.value = r.value; onChange({ [key]: +r.value }, false); });
      r.addEventListener('change', () => onChange({ [key]: +r.value }, true));
      n.addEventListener('keydown', (e) => e.stopPropagation());
      n.addEventListener('change', () => { r.value = n.value; onChange({ [key]: +n.value }, true); });
    };
    const selRow = (label, key, val, opts) => {
      const el = add(`<label class="fld"><span>${label}</span><select>${opts.map(([v, t]) => `<option value="${v}"${String(val) === String(v) ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`);
      el.querySelector('select').addEventListener('change', (e) => onChange({ [key]: e.target.value }, true));
    };
    if (has('color')) colorRow(type === 'textbox' || type === 'callout' ? 'Border' : 'Color', 'color', s.color);
    if (has('fill')) colorRow('Fill', 'fill', s.fill, true);
    if (has('opacity')) numRow('Opacity', 'opacity', s.opacity ?? 1, 0.05, 1, 0.05);
    if (has('fillOpacity') && s.fill) numRow('Fill opacity', 'fillOpacity', s.fillOpacity ?? 1, 0.05, 1, 0.05);
    if (has('width')) numRow('Line width', 'width', s.width ?? 1, type === 'textbox' || type === 'callout' || type === 'image' ? 0 : 0.25, type === 'highlighter' ? 40 : 12, 0.25, 'pt');
    if (has('dash')) selRow('Line style', 'dash', s.dash || 'solid', [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted'], ['dashdot', 'Dash-dot']]);
    if (['rect', 'ellipse', 'polygon', 'cloud'].includes(type)) {
      const el = add(`<label class="chk"><input type="checkbox" ${s.cloud ? 'checked' : ''}> Cloud border</label>`);
      el.querySelector('input').addEventListener('change', (e) => onChange({ cloud: e.target.checked ? 1 : 0 }, true));
      if (s.cloud || type === 'cloud') numRow('Arc size', 'cloudSize', s.cloudSize || 14, 4, 60, 1, 'pt');
    }
    const heads = [['none', 'None'], ['open', 'Open arrow'], ['closed', 'Closed arrow'], ['circle', 'Circle'], ['square', 'Square'], ['diamond', 'Diamond'], ['slash', 'Slash'], ['butt', 'Bar']];
    if (has('headStart')) selRow('Start', 'headStart', s.headStart || 'none', heads);
    if (has('headEnd')) selRow(type === 'callout' ? 'Leader end' : 'End', 'headEnd', s.headEnd || 'none', heads);
    if (has('fontSize')) numRow('Font size', 'fontSize', s.fontSize || 12, 4, 72, 1, 'pt');
    if (has('fontColor')) colorRow('Font color', 'fontColor', s.fontColor);
    if (has('bold')) {
      const el = add(`<label class="chk"><input type="checkbox" ${s.bold ? 'checked' : ''}> Bold</label>`);
      el.querySelector('input').addEventListener('change', (e) => onChange({ bold: e.target.checked }, true));
    }
    if (has('align')) selRow('Align', 'align', s.align || 'left', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']]);
    if (has('symbolSize')) numRow('Symbol size', 'symbolSize', s.symbolSize || 6, 2, 30, 0.5, 'pt');
    return g;
  }
}

// ====================================================================== Markups list
const COLS = [
  ['subject', 'Subject', 150], ['page', 'Page', 50], ['content', 'Label / Text', 200], ['comment', 'Comment', 200],
  ['author', 'Author', 100], ['modified', 'Date', 135], ['status', 'Status', 95], ['measurement', 'Measurement', 130], ['color', 'Color', 50],
];

export class MarkupList {
  constructor(app, el) {
    this.app = app;
    this.el = el;
    this.sort = { key: 'page', dir: 1 };
    this.filter = '';
    this.typeFilter = '';
    this.statusFilter = null;
    this.pageOnly = false;
    this.hideFiltered = false;
    el.innerHTML = `
      <div class="ml-bar">
        <span class="ml-title">${icon('list')} Markups</span>
        <input type="search" class="ml-filter" placeholder="Filter markups...">
        <select class="ml-type"><option value="">All types</option></select>
        <select class="ml-status"><option value="">Any status</option>${STATUSES.filter(Boolean).map((s) => `<option>${s}</option>`).join('')}<option value="__none">No status</option></select>
        <label class="chk"><input type="checkbox" class="ml-page"> This page</label>
        <label class="chk" title="Hide markups that don't match the filter on the drawing"><input type="checkbox" class="ml-hide"> Hide others</label>
        <span class="grow"></span>
        <select class="ml-setstatus" title="Set status of selected"><option value="">Set status...</option>${STATUSES.map((s) => `<option value="${s || '__clear'}">${s || 'None'}</option>`).join('')}</select>
        <button class="btn sm" data-a="csv">${icon('csv')} Export CSV</button>
        <button class="ib" data-a="close" title="Hide markups list">${icon('close')}</button>
      </div>
      <div class="ml-table-wrap"><table class="ml-table"><thead><tr>${COLS.map(([k, t, w]) => `<th data-k="${k}" style="width:${w}px">${t}<i></i></th>`).join('')}</tr></thead><tbody></tbody></table></div>
      <div class="ml-foot"></div>`;
    this.tbody = el.querySelector('tbody');
    this.foot = el.querySelector('.ml-foot');
    el.querySelector('.ml-filter').addEventListener('input', (e) => { this.filter = e.target.value.toLowerCase(); this.render(); });
    el.querySelector('.ml-filter').addEventListener('keydown', (e) => e.stopPropagation());
    el.querySelector('.ml-type').addEventListener('change', (e) => { this.typeFilter = e.target.value; this.render(); });
    el.querySelector('.ml-status').addEventListener('change', (e) => { this.statusFilter = e.target.value || null; this.render(); });
    el.querySelector('.ml-page').addEventListener('change', (e) => { this.pageOnly = e.target.checked; this.render(); });
    el.querySelector('.ml-hide').addEventListener('change', (e) => { this.hideFiltered = e.target.checked; this.render(); });
    el.querySelector('.ml-setstatus').addEventListener('change', (e) => {
      const v = e.target.value; e.target.value = '';
      if (v) this.app.setStatus([...this.app.doc.selection], v === '__clear' ? '' : v);
    });
    el.querySelector('thead').addEventListener('click', (e) => {
      const k = e.target.closest('th')?.dataset.k; if (!k) return;
      this.sort = { key: k, dir: this.sort.key === k ? -this.sort.dir : 1 };
      this.render();
    });
    el.querySelector('[data-a=csv]').onclick = () => this.exportCsv();
    el.querySelector('[data-a=close]').onclick = () => this.app.togglePanel('bottom', false);
    this.tbody.addEventListener('click', (e) => this.rowClick(e));
    this.tbody.addEventListener('dblclick', (e) => {
      const id = e.target.closest('tr')?.dataset.id; const m = id && this.app.doc.byId(id);
      if (m) this.app.viewer.showRect(m.page, G.geomBounds(m), true);
    });
    this.tbody.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const id = e.target.closest('tr')?.dataset.id; if (!id) return;
      const d = this.app.doc;
      if (!d.selection.has(id)) { d.selection = new Set([id]); this.app.onSelection(); }
      this.app.menus.markupMenu(e.clientX, e.clientY, [...d.selection]);
    });
  }

  rowData(m) {
    const d = this.app.doc;
    const mv = G.TYPE_INFO[m.type]?.measure ? G.measureOf(m, d.scaleFor(m.page)) : null;
    return {
      m, subject: m.subject || G.TYPE_INFO[m.type]?.label || m.type, page: m.page + 1, pageLabel: d.pages[m.page]?.label,
      content: m.label || m.text || '', comment: m.comment || '', author: m.author || '', modified: m.modified || m.created || '',
      status: m.status || '', measurement: mv ? mv.text : '', mval: mv ? mv.value : null, munit: mv ? mv.unit : '', mkind: mv ? mv.kind : '',
      color: (m.style && m.style.color) || G.DEFAULT_STYLES[m.type]?.color || '',
    };
  }

  rows() {
    const d = this.app.doc; if (!d) return [];
    let rows = d.markups.map((m) => this.rowData(m));
    const f = this.filter;
    rows = rows.filter((r) => {
      if (this.pageOnly && r.m.page !== d.currentPage) return false;
      if (this.typeFilter && r.subject !== this.typeFilter) return false;
      if (this.statusFilter) { if (this.statusFilter === '__none' ? r.status : r.status !== this.statusFilter) return false; }
      if (f && !`${r.subject} ${r.content} ${r.comment} ${r.author} ${r.status} ${r.measurement} ${r.pageLabel}`.toLowerCase().includes(f)) return false;
      return true;
    });
    const { key, dir } = this.sort;
    rows.sort((a, b) => {
      let x = key === 'measurement' ? a.mval ?? -Infinity : a[key], y = key === 'measurement' ? b.mval ?? -Infinity : b[key];
      if (typeof x === 'string') { x = x.toLowerCase(); y = String(y).toLowerCase(); }
      return (x < y ? -1 : x > y ? 1 : 0) * dir || (a.page - b.page);
    });
    return rows;
  }

  render() {
    if (this.el.classList.contains('hidden')) return;
    const d = this.app.doc;
    const typeSel = this.el.querySelector('.ml-type');
    if (!d) { this.tbody.innerHTML = ''; this.foot.textContent = ''; return; }
    const subjects = [...new Set(d.markups.map((m) => m.subject || G.TYPE_INFO[m.type]?.label))].sort();
    const cur = typeSel.value;
    typeSel.innerHTML = '<option value="">All types</option>' + subjects.map((s) => `<option${s === cur ? ' selected' : ''}>${esc(s)}</option>`).join('');
    const rows = this.rows();
    this.el.querySelectorAll('th').forEach((th) => { th.querySelector('i').textContent = th.dataset.k === this.sort.key ? (this.sort.dir > 0 ? ' ▲' : ' ▼') : ''; });
    const fmt = (iso) => { if (!iso) return ''; const t = new Date(iso); return isNaN(t) ? iso : t.toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); };
    const maxRows = 3000;
    this.tbody.innerHTML = rows.slice(0, maxRows).map((r) => `<tr data-id="${r.m.id}" class="${d.selection.has(r.m.id) ? 'sel' : ''}">
        <td><span class="ml-ic" style="color:${r.color}">${icon(r.m.type)}</span>${esc(r.subject)}${r.m.locked ? ' 🔒' : ''}</td>
        <td>${esc(r.pageLabel)}</td><td>${esc(r.content)}</td><td>${esc(r.comment)}</td><td>${esc(r.author)}</td>
        <td>${esc(fmt(r.modified))}</td><td>${r.status ? `<span class="st st-${esc(r.status.replace(/\s/g, ''))}">${esc(r.status)}</span>` : ''}</td>
        <td class="num">${esc(r.measurement)}</td><td><span class="sw" style="background:${r.color}"></span></td></tr>`).join('');
    // totals
    const tot = {};
    for (const r of rows) if (r.mkind) { const k = r.mkind + '|' + r.munit; tot[k] = tot[k] || { kind: r.mkind, unit: r.munit, v: 0, n: 0 }; tot[k].v += r.mval; tot[k].n++; }
    this.foot.innerHTML = `<span>${rows.length} of ${d.markups.length} markups${rows.length > maxRows ? ` (showing ${maxRows})` : ''}</span>` +
      Object.values(tot).map((t) => `<span class="tot">${t.kind}: <b>${t.kind === 'Count' ? t.v : t.v.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${esc(t.unit)}</b> (${t.n})</span>`).join('');
    // hide filtered markups on the drawing
    const before = d.hidden.size;
    d.hidden.clear();
    if (this.hideFiltered) { const keep = new Set(rows.map((r) => r.m.id)); for (const m of d.markups) if (!keep.has(m.id)) d.hidden.add(m.id); }
    if (before || d.hidden.size) this.app.viewer.redraw();
  }

  syncSelection() {
    const d = this.app.doc; if (!d) return;
    this.tbody.querySelectorAll('tr').forEach((tr) => tr.classList.toggle('sel', d.selection.has(tr.dataset.id)));
    const first = this.tbody.querySelector('tr.sel');
    if (first) {
      const wrap = this.el.querySelector('.ml-table-wrap');
      const a = first.getBoundingClientRect(), b = wrap.getBoundingClientRect();
      if (a.top < b.top + 24 || a.bottom > b.bottom) first.scrollIntoView({ block: 'nearest' });
    }
  }

  rowClick(e) {
    const tr = e.target.closest('tr'); if (!tr) return;
    const d = this.app.doc, id = tr.dataset.id;
    if (e.ctrlKey || e.metaKey) { if (d.selection.has(id)) d.selection.delete(id); else d.selection.add(id); }
    else if (e.shiftKey && this._anchor) {
      const ids = [...this.tbody.querySelectorAll('tr')].map((r) => r.dataset.id);
      const [a, b] = [ids.indexOf(this._anchor), ids.indexOf(id)].sort((x, y) => x - y);
      d.selection = new Set(ids.slice(a, b + 1));
    } else { d.selection = new Set([id]); this._anchor = id; }
    const m = d.byId(id);
    if (m && !e.ctrlKey && !e.shiftKey) this.app.viewer.showRect(m.page, G.geomBounds(m));
    this.app.onSelection();
  }

  csv() {
    const rows = this.rows();
    const q = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const head = ['Subject', 'Page', 'Label/Text', 'Comment', 'Author', 'Date', 'Status', 'Measurement', 'Value', 'Unit', 'Color', 'Type'];
    const lines = [head.join(',')];
    for (const r of rows) lines.push([r.subject, r.pageLabel, r.content, r.comment, r.author, r.modified, r.status, r.measurement, r.mval ?? '', r.munit, r.color, r.m.type].map(q).join(','));
    return lines.join('\n');
  }

  async exportCsv() {
    const d = this.app.doc; if (!d) return;
    const name = d.name.replace(/\.pdf$/i, '') + ' - Markups.csv';
    await this.app.saveText(this.csv(), name, 'text/csv');
  }
}

// ====================================================================== Status bar
export class StatusBar {
  constructor(app, el) {
    this.app = app;
    this.el = el;
    el.innerHTML = `
      <div class="sb-group nav">
        <button class="ib" data-a="first" title="First page (Home)">${icon('first')}</button>
        <button class="ib" data-a="prev" title="Previous page (PgUp)">${icon('prev')}</button>
        <input class="sb-page" value="" title="Page"><span class="sb-of"></span>
        <button class="ib" data-a="next" title="Next page (PgDn)">${icon('next')}</button>
        <button class="ib" data-a="last" title="Last page (End)">${icon('last')}</button>
      </div>
      <div class="sb-group zoom">
        <button class="ib" data-a="zout" title="Zoom out (Ctrl+-)">${icon('zoomout')}</button>
        <input class="sb-zoom" list="zoomlist" title="Zoom">
        <datalist id="zoomlist">${[10, 25, 50, 75, 100, 150, 200, 300, 400, 800, 1600].map((z) => `<option value="${z}%">`).join('')}</datalist>
        <button class="ib" data-a="zin" title="Zoom in (Ctrl+=)">${icon('zoomin')}</button>
        <button class="ib" data-a="fitw" title="Fit width (Ctrl+2)">${icon('fitwidth')}</button>
        <button class="ib" data-a="fitp" title="Fit page (Ctrl+0)">${icon('fitpage')}</button>
        <button class="sb-btn" data-a="mode" title="Toggle continuous / single page">Continuous</button>
      </div>
      <div class="sb-group coords"><span class="sb-xy"></span><span class="sb-live"></span></div>
      <span class="grow"></span>
      <div class="sb-group toggles">
        <button class="sb-btn sb-scale" data-a="scale" title="Measurement scale for this page">${icon('scale')}<span></span></button>
        <button class="sb-btn tog" data-a="sync" title="Scroll and zoom split panes together" hidden>${icon('splitv')} Sync</button>
        <button class="sb-btn tog" data-a="snap" title="Snap to markup points (hold Alt to bypass)">${icon('magnet')} Snap</button>
        <button class="sb-btn tog" data-a="ortho" title="Constrain angles to 45° (or hold Shift)">Ortho</button>
        <button class="sb-btn tog" data-a="reuse" title="Keep drawing tools active after each markup">${icon('repeat')} Reuse tool</button>
      </div>`;
    el.addEventListener('click', (e) => this.click(e));
    const pg = el.querySelector('.sb-page');
    pg.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key !== 'Enter') return;
      const d = app.doc; if (!d) return;
      const v = pg.value.trim();
      let idx = d.pages.findIndex((p) => p.label === v);
      if (idx < 0) idx = parseInt(v, 10) - 1;
      if (idx >= 0 && idx < d.pages.length) app.viewer.goToPage(idx);
      pg.blur();
    });
    const zm = el.querySelector('.sb-zoom');
    zm.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { this.setZoomFromInput(); zm.blur(); } });
    zm.addEventListener('change', () => this.setZoomFromInput());
    this.update();
  }

  setZoomFromInput() {
    const v = parseFloat(this.el.querySelector('.sb-zoom').value);
    if (v > 0 && this.app.doc) this.app.viewer.zoomTo(v / 100);
  }

  click(e) {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    const app = this.app, v = app.viewer, d = app.doc;
    const t = app.tools;
    switch (a) {
      case 'snap': t.snap = !t.snap; app.config.prefs.snap = t.snap; app.saveConfigSoon(); break;
      case 'ortho': t.ortho = !t.ortho; break;
      case 'sync': app.toggleSync(); break;
      case 'reuse': t.reuse = !t.reuse; app.config.prefs.reuse = t.reuse; app.saveConfigSoon(); break;
    }
    if (!d) { this.update(); return; }
    switch (a) {
      case 'first': v.goToPage(0); break;
      case 'prev': v.goToPage(d.currentPage - 1); break;
      case 'next': v.goToPage(d.currentPage + 1); break;
      case 'last': v.goToPage(d.pages.length - 1); break;
      case 'zin': app.zoomStep(1); break;
      case 'zout': app.zoomStep(-1); break;
      case 'fitw': v.fitWidth(); break;
      case 'fitp': v.fitPage(); break;
      case 'mode': v.setMode(v.mode === 'single' ? 'continuous' : 'single'); break;
      case 'scale': app.dialogs.scale(d.currentPage); break;
    }
    this.update();
  }

  update() {
    const app = this.app, d = app.doc, t = app.tools;
    const q = (s) => this.el.querySelector(s);
    if (t) {
      q('[data-a=snap]').classList.toggle('on', t.snap);
      q('[data-a=ortho]').classList.toggle('on', t.ortho);
      q('[data-a=reuse]').classList.toggle('on', t.reuse);
    }
    q('[data-a=sync]').hidden = !app.split;
    q('[data-a=sync]').classList.toggle('on', !!app.syncPanes);
    if (!d) { q('.sb-page').value = ''; q('.sb-of').textContent = ''; q('.sb-zoom').value = ''; q('.sb-scale span').textContent = ''; return; }
    if (document.activeElement !== q('.sb-page')) q('.sb-page').value = d.pages[d.currentPage]?.label || '';
    q('.sb-of').textContent = `(${d.currentPage + 1} of ${d.pages.length})`;
    if (document.activeElement !== q('.sb-zoom')) q('.sb-zoom').value = Math.round(d.zoom * 100) + '%';
    q('.sb-scale span').textContent = d.scales[d.currentPage]?.label || 'No scale';
    q('[data-a=mode]').textContent = app.viewer.mode === 'single' ? 'Single page' : 'Continuous';
  }

  setCoords(p) {
    const el = this.el.querySelector('.sb-xy');
    if (!p || !this.app.doc) { el.textContent = ''; return; }
    const d = this.app.doc;
    const sc = d.scaleFor(p.page);
    const X = p.X / d.zoom, Y = p.Y / d.zoom;
    el.textContent = `X ${G.fmtLength(X, sc)}   Y ${G.fmtLength(Y, sc)}`;
  }
  setLive(text) { this.el.querySelector('.sb-live').textContent = text ? '⟶ ' + text : ''; }
}
