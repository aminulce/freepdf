// FreePDF application shell.
import * as api from './api.js';
import * as G from './geom.js';
import { DocState, makeView } from './doc.js';
import { Viewer } from './viewer.js';
import { Tools, TOOL_LIST } from './tools.js';
import { Sidebar, Props, MarkupList, StatusBar, esc, h } from './panels.js';
import { Dialogs } from './dialogs.js';
import { Menus } from './menus.js';
import { icon, logo } from './icons.js';
import * as files from './files.js';

const ZOOM_STEPS = [0.05, 0.1, 0.125, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64];

const TOOLBAR = [
  ['select', 'pan', 'zoom', 'textsel'],
  ['textbox', 'callout', 'note'],
  ['highlight', 'underline', 'strikeout'],
  ['pen', 'highlighter', 'eraser'],
  ['line', 'arrow', 'polyline', 'rect', 'ellipse', 'polygon', 'cloud'],
  ['stamp', 'image', 'snapshot'],
  ['calibrate', 'm_length', 'm_polylength', 'm_area', 'm_rect', 'm_perimeter', 'm_angle', 'm_count'],
];

class App {
  constructor() {
    this.docs = [];
    this.panes = [];
    this.active = 0;
    this.split = null;          // null | 'v' | 'h'
    this.syncPanes = false;
    this.clip = null;
    this.toolList = TOOL_LIST;
    this.layoutState = { right: true, bottom: true };
  }

  async init() {
    const st = await api.get('state');
    this.version = st.version;
    this.config = st.config;
    this.config.prefs = this.config.prefs || {};
    this.recentFiles = await files.listRecent();
    document.documentElement.dataset.theme = this.config.prefs.theme || 'dark';
    this.layoutState = { right: true, bottom: this.config.prefs.showList !== false, ...(this.config.prefs.layout || {}) };

    this.panes = [0, 1].map((i) => {
      const el = document.querySelector(`.pane[data-pane="${i}"]`);
      return { i, el, head: el.querySelector('.pane-head'), viewer: new Viewer(this, el.querySelector('.viewport')), views: new Map(), doc: null };
    });
    this.status = new StatusBar(this, document.getElementById('statusbar'));
    this.tools = new Tools(this);
    for (const p of this.panes) this.tools.attach(p.viewer);
    this.bindPaneSplitter();
    this.dialogs = new Dialogs(this);
    this.sidebar = new Sidebar(this, document.getElementById('sidebar'));
    this.props = new Props(this, document.getElementById('props'));
    this.list = new MarkupList(this, document.getElementById('markuplist'));
    this.menus = new Menus(this, document.getElementById('menubar'));
    this.pageOps = new PageOps(this);
    this.buildToolbar();
    this.bindKeys();
    this.bindDrop();
    this.bindResizers();
    this.applyLayout();
    this.sidebar.show(this.config.prefs.sideTab || 'thumbs');
    if (this.config.prefs.sideCollapsed) this.sidebar.el.classList.add('collapsed');
    for (const info of st.docs) this.addDoc(info, false);
    if (this.docs.length) this.switchTo(this.docs[0]);
    this.renderTabs();
    this.renderWelcome();
    this.status.update();
    this.props.render();
    // installed as an app: open PDFs handed over by the operating system
    if ('launchQueue' in window) {
      window.launchQueue.setConsumer(async (params) => {
        for (const h of params.files || []) await this.openFile(await h.getFile(), h);
      });
    }
    window.addEventListener('beforeunload', (e) => {
      if (this.docs.some((d) => d.dirty)) { e.preventDefault(); e.returnValue = ''; }
    });
    window.addEventListener('paste', (e) => this.onSystemPaste(e));
  }

  // ---------------------------------------------------------------- panes / split view
  get pane() { return this.panes[this.active]; }
  get viewer() { return this.pane.viewer; }
  get doc() { return this.pane.doc; }
  get viewers() { return this.panes.map((p) => p.viewer); }
  // viewers (any pane) currently showing the given document
  viewersOf(d) { const r = d && d.real; return this.panes.filter((p) => (p === this.pane || this.split) && p.doc && p.doc.real === r).map((p) => p.viewer); }

  viewFor(pane, d) {
    if (!d) return null;
    let v = pane.views.get(d.real);
    if (!v) { v = makeView(d.real); pane.views.set(d.real, v); }
    return v;
  }

  setActivePane(viewerOrIndex) {
    const i = typeof viewerOrIndex === 'number' ? viewerOrIndex : this.panes.findIndex((p) => p.viewer === viewerOrIndex);
    if (i < 0 || i === this.active) return;
    this.tools?.cancelTextEdit();
    this.active = i;
    this.panes.forEach((p) => p.el.classList.toggle('on', p.i === i));
    this.afterSwitch();
  }

  setSplit(mode) {
    const box = document.getElementById('panes');
    const second = this.panes[1];
    if (!mode) {
      if (this.active === 1) { this.panes[0].doc = second.doc ? this.viewFor(this.panes[0], second.doc) : this.panes[0].doc; this.panes[0].viewer.setDoc(this.panes[0].doc); }
      this.split = null;
      this.active = 0;
      second.el.hidden = true;
      box.querySelector('.pane-split').hidden = true;
      box.classList.remove('split-v', 'split-h');
      this.panes[0].el.classList.add('on'); second.el.classList.remove('on');
      this.panes[0].el.style.flex = '';
    } else {
      if (!this.doc) { this.toast('Open a document first'); return; }
      this.split = mode;
      box.classList.toggle('split-v', mode === 'v');
      box.classList.toggle('split-h', mode === 'h');
      second.el.hidden = false;
      box.querySelector('.pane-split').hidden = false;
      if (!second.doc || !this.docs.includes(second.doc.real)) {
        // start the second pane on the same document, same page
        const d = this.panes[0].doc;
        second.doc = this.viewFor(second, d);
        second.doc.currentPage = d.currentPage;
        second.doc.zoom = d.zoom;
        second.doc._fresh = false;
        second.viewer.setDoc(second.doc);
        second.viewer.goToPage(d.currentPage);
      }
    }
    requestAnimationFrame(() => {
      for (const p of this.panes) if (p.doc && !p.el.hidden) { p.viewer.layout(); p.viewer.update(); }
      if (mode && this.panes[1].doc?._pendingFit) { this.panes[1].viewer.fitWidth(); }
    });
    this.renderPaneHeads();
    this.status.update();
  }

  renderPaneHeads() {
    for (const p of this.panes) {
      if (!this.split) { p.head.innerHTML = ''; continue; }
      const cur = p.doc ? p.doc.real : null;
      p.head.innerHTML = `<select title="Document shown in this pane">${this.docs.map((d) => `<option value="${d.id}"${d === cur ? ' selected' : ''}>${esc(d.name)}${d.dirty ? ' •' : ''}</option>`).join('')}</select>
        <span class="ph-page">${p.doc ? `Page ${esc(p.doc.pages[p.doc.currentPage]?.label || '')} of ${p.doc.pages.length} · ${Math.round(p.doc.zoom * 100)}%` : ''}</span>
        <span class="grow"></span>
        <button class="ib" data-a="close" title="Close split view">${icon('close')}</button>`;
      p.head.querySelector('select').onchange = (e) => {
        const d = this.docs.find((x) => x.id === e.target.value);
        this.setActivePane(p.i);
        if (d) this.switchTo(d);
      };
      p.head.querySelector('[data-a=close]').onclick = () => { this.setActivePane(p.i); this.setSplit(null); };
      p.head.onmousedown = (e) => { if (!e.target.closest('select,button')) this.setActivePane(p.i); };
    }
  }

  bindPaneSplitter() {
    const sp = document.querySelector('.pane-split');
    sp.addEventListener('pointerdown', (e) => {
      const box = document.getElementById('panes').getBoundingClientRect();
      const a = this.panes[0].el;
      sp.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        const f = this.split === 'h' ? (ev.clientY - box.top) / box.height : (ev.clientX - box.left) / box.width;
        const k = Math.max(0.15, Math.min(0.85, f));
        a.style.flex = `${k} 1 0`; this.panes[1].el.style.flex = `${1 - k} 1 0`;
        for (const p of this.panes) if (p.doc) { p.viewer.layout(); p.viewer.update(); }
      };
      const up = () => { sp.removeEventListener('pointermove', mv); sp.removeEventListener('pointerup', up); };
      sp.addEventListener('pointermove', mv); sp.addEventListener('pointerup', up);
    });
  }

  // keep the other pane at the same zoom and scroll position (for comparing sheets)
  onViewerScroll(v) {
    if (!this.split || !this.syncPanes || this._syncing || v !== this.viewer) return;
    const other = this.panes.find((p) => p.viewer !== v);
    if (!other || !other.doc) return;
    this._syncing = true;
    if (Math.abs(other.doc.zoom - v.doc.zoom) > 1e-6) { other.doc.zoom = v.doc.zoom; other.viewer.layout(); for (const pe of other.viewer.pageEls) pe.drawn = false; }
    other.viewer.el.scrollLeft = v.el.scrollLeft;
    other.viewer.el.scrollTop = v.el.scrollTop;
    other.viewer.update();
    this._syncing = false;  // the other pane's own scroll events are ignored: it is not active
    this.renderPaneHeadsSoon();
  }
  toggleSync() {
    this.syncPanes = !this.syncPanes;
    if (this.syncPanes) this.onViewerScroll(this.viewer);
    this.toast(this.syncPanes ? 'Panes scroll and zoom together' : 'Panes move independently');
    this.status.update();
  }
  renderPaneHeadsSoon() {
    if (!this.split) return;
    clearTimeout(this._phT);
    this._phT = setTimeout(() => this.renderPaneHeads(), 120);
  }

  // ---------------------------------------------------------------- toolbar
  buildToolbar() {
    const tb = document.getElementById('toolbar');
    const label = (id) => this.toolList.find((t) => t[0] === id);
    let html = `<div class="tb-group">
      <button class="tb" data-cmd="open" title="Open (Ctrl+O)">${icon('open')}</button>
      <button class="tb" data-cmd="save" title="Save (Ctrl+S)">${icon('save')}</button>
      <button class="tb" data-cmd="print" title="Print (Ctrl+P)">${icon('print')}</button>
      <button class="tb" data-cmd="undo" title="Undo (Ctrl+Z)">${icon('undo')}</button>
      <button class="tb" data-cmd="redo" title="Redo (Ctrl+Y)">${icon('redo')}</button></div>`;
    for (const grp of TOOLBAR) {
      html += '<div class="tb-group">' + grp.map((id) => {
        const t = label(id);
        const extra = id === 'stamp' ? `<span class="tb-drop" data-cmd="stamps" title="Choose stamp">${icon('chevron')}</span>` : '';
        return `<button class="tb tool" data-tool="${id}" title="${esc(t[1])} (${esc(t[2])})">${icon(id)}${extra}</button>`;
      }).join('') + '</div>';
    }
    html += `<span class="grow"></span><div class="tb-group">
      <button class="tb" data-cmd="splitv" title="Split view side by side">${icon('splitv')}</button>
      <button class="tb" data-cmd="splith" title="Split view top and bottom">${icon('splith')}</button>
      <button class="tb" data-cmd="compare" title="Compare documents">${icon('compare')}</button>
      <button class="tb" data-cmd="list" title="Markups list (Ctrl+L)">${icon('list')}</button>
      <button class="tb" data-cmd="props" title="Properties panel (F3)">${icon('props')}</button></div>`;
    tb.innerHTML = html;
    tb.addEventListener('click', (e) => {
      const c = e.target.closest('[data-cmd]')?.dataset.cmd;
      if (c) {
        e.stopPropagation();
        ({ open: () => this.openDialog(), save: () => this.doc && this.save(this.doc), print: () => this.doc && this.dialogs.print(),
          undo: () => this.undo(), redo: () => this.redo(), stamps: () => this.doc && this.dialogs.stampPicker(),
          compare: () => this.doc && this.dialogs.compare(),
          splitv: () => this.setSplit(this.split === 'v' ? null : 'v'), splith: () => this.setSplit(this.split === 'h' ? null : 'h'), list: () => this.togglePanel('bottom'), props: () => this.togglePanel('right') })[c]?.();
        return;
      }
      const t = e.target.closest('[data-tool]')?.dataset.tool;
      if (t && this.doc) this.tools.setTool(t);
    });
    this.onToolChange();
  }

  onToolChange() {
    document.querySelectorAll('#toolbar [data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === this.tools.active));
    document.querySelector('#toolbar [data-cmd=splitv]')?.classList.toggle('on', this.split === 'v');
    document.querySelector('#toolbar [data-cmd=splith]')?.classList.toggle('on', this.split === 'h');
    this.viewer.el.style.cursor = '';
    if (this.props) this.props.render();
  }

  // ---------------------------------------------------------------- docs & tabs
  addDoc(info, activate = true) {
    let d = this.docs.find((x) => x.id === info.id);
    if (!d) {
      const saved = info.already ? DocState.restoreSaved(info) : null;
      if (saved) {
        info = { ...info, markups: saved.markups, scales: saved.scales, path: saved.path, name: saved.name };
      }
      d = new DocState(info);
      if (saved) {
        Object.assign(d.images, saved.images || {});
        if (saved.version !== info.version) api.post(`doc/${d.id}/restore`, { version: saved.version }).then((r) => { d.version = r.version; d.pages = r.pages; d.outline = r.outline; d.history[0].version = r.version; d.emit('pages'); }).catch(() => {});
        if (saved.dirty) { d.savedIndex = -1; }
      }
      d._fresh = true;
      d.on((what) => this.onDocEvent(d, what));
      this.docs.push(d);
    }
    if (activate) this.switchTo(d);
    this.renderTabs();
    this.renderWelcome();
    return d;
  }

  onDocEvent(d, what) {
    if (what === 'pages') for (const v of this.viewersOf(d)) v.pagesChanged();
    if (what === 'markups') for (const v of this.viewersOf(d)) if (v !== this.viewer) { v.redraw(); v.drawOverlays(); }
    if (d === this.doc?.real && what === 'pages') { this.sidebar.render(); this.status.update(); }
    this.renderTabs();
    this.renderPaneHeadsSoon();
  }

  switchTo(d) {
    this.tools?.finishDraft(true);
    this.tools?.cancelTextEdit();
    const pane = this.pane;
    pane.doc = this.viewFor(pane, d);
    pane.viewer.setDoc(pane.doc);
    this.afterSwitch();
  }

  afterSwitch() {
    const d = this.doc;
    this.renderTabs();
    this.sidebar.render();
    this.props.render();
    this.list.render();
    this.status.update();
    this.renderWelcome();
    this.renderPaneHeads();
    this.onToolChange();
    document.title = d ? `${d.name} - FreePDF` : 'FreePDF';
  }

  renderTabs() {
    const el = document.getElementById('tabs');
    el.innerHTML = this.docs.map((d) => `<div class="tab${d === this.doc?.real ? ' on' : ''}" data-id="${d.id}" title="${esc(d.path || d.name)}">
        ${icon('page')}<span class="tab-name">${esc(d.name)}</span>${d.dirty ? '<span class="dirty" title="Unsaved changes">●</span>' : ''}
        <button class="tab-x" data-close="${d.id}" title="Close (Ctrl+W)">${icon('close')}</button></div>`).join('') +
      `<button class="tab-add" title="Open (Ctrl+O)">${icon('plus')}</button>`;
    el.onclick = (e) => {
      const c = e.target.closest('[data-close]');
      if (c) { e.stopPropagation(); this.closeDoc(this.docs.find((d) => d.id === c.dataset.close)); return; }
      if (e.target.closest('.tab-add')) { this.openDialog(); return; }
      const t = e.target.closest('.tab');
      if (t) { const d = this.docs.find((x) => x.id === t.dataset.id); if (d && d !== this.doc?.real) this.switchTo(d); }
    };
    el.onauxclick = (e) => { const t = e.target.closest('.tab'); if (t && e.button === 1) this.closeDoc(this.docs.find((d) => d.id === t.dataset.id)); };
    if (this.doc) document.title = `${this.doc.dirty ? '• ' : ''}${this.doc.name} - FreePDF`;
  }

  renderWelcome() {
    const w = document.getElementById('welcome');
    if (this.docs.length) { w.hidden = true; return; }
    w.hidden = false;
    const rec = (this.recentFiles || []).slice(0, 8);
    w.innerHTML = `<div class="welcome-card">
      <div class="wc-logo">${logo('big')}<div><h1>FreePDF</h1><p>Markup, measure and manage PDFs.</p></div></div>
      <div class="wc-actions">
        <button class="btn primary lg" data-a="open">${icon('open')} Open PDF...</button>
        <button class="btn lg" data-a="new">${icon('page')} New blank document</button>
        <button class="btn lg" data-a="combine">${icon('combine')} Combine files...</button>
      </div>
      ${rec.length ? `<div class="wc-recent"><div class="tc-title">Recent</div>${rec.map((r, i) => `<div class="wc-r" data-r="${i}">${icon('page')}<span>${esc(r.label)}</span><small>${esc(new Date(r.time).toLocaleDateString())}</small></div>`).join('')}</div>` : ''}
      <p class="muted">Or drop PDF files anywhere in this window.${files.canSaveInPlace ? '' : ' This browser saves by downloading; use Chrome or Edge to save directly back to your files.'}</p></div>`;
    w.onclick = (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'open') this.openDialog();
      if (a === 'new') this.dialogs.newDocument();
      if (a === 'combine') this.combineDialog();
      const r = e.target.closest('[data-r]');
      if (r) this.openRecent(rec[+r.dataset.r]);
    };
  }

  // ---------------------------------------------------------------- file ops
  async openDialog() {
    const picked = await files.pickFiles({ multiple: true });
    for (const p of picked) await this.openFile(p.file, p.handle);
  }

  async openFile(file, handle = null) {
    if (handle) {
      for (const d of this.docs) {
        if (d.handle && (await d.handle.isSameEntry?.(handle))) { this.switchTo(d); return d; }
      }
    }
    this.busy(true, 'Opening ' + file.name + '...');
    try {
      const info = await api.upload(file, handle);
      const d = this.addDoc(info);
      d.handle = handle;
      d.path = handle ? file.name : null;
      if (handle) { await files.addRecent(handle); this.recentFiles = await files.listRecent(); }
      this.renderTabs();
      this.props.render();
      return d;
    } catch (e) { this.error(e); return null; } finally { this.busy(false); }
  }

  async openRecent(entry) {
    try { const r = await files.openRecent(entry); await this.openFile(r.file, r.handle); }
    catch (e) { this.error(e); }
  }

  async combineDialog() {
    const picked = await files.pickFiles({ multiple: true });
    if (!picked.length) return;
    this.busy(true, 'Combining...');
    try { this.addDoc(await api.post('combine', { files: picked.map((p) => p.file) })); } catch (e) { this.error(e); } finally { this.busy(false); }
  }

  savePayload(d) {
    const markups = d.markups.map((m) => {
      const ctx = { pi: d.pages[m.page], scale: d.scaleFor(m.page), images: d.images };
      const b = G.buildPrims(m, ctx);
      const out = { ...m, prims: b.prims, bbox: b.bbox };
      if (b.measureText) out.measureText = b.measureText;
      return out;
    }).filter((m) => m.bbox);
    return { markups, scales: d.scales };
  }

  async save(d, opts = {}) {
    if (!d) return false;
    this.tools.commitTextEdit();
    const real = d.real || d;
    if (!real.handle) return this.saveAs(d, opts);
    this.busy(true, 'Saving...');
    try {
      const bytes = await api.post(`doc/${d.id}/build`, { ...this.savePayload(d), ...opts });
      await files.saveData(bytes, real.name, { handle: real.handle });
      d.markSaved();
      this.toast('Saved ' + real.name);
      this.renderTabs();
      return true;
    } catch (e) { this.error(e); return false; } finally { this.busy(false); }
  }

  async saveAs(d, opts = {}) {
    if (!d) return false;
    this.tools.commitTextEdit();
    const real = d.real || d;
    let suggest = real.name;
    if (opts.flatten) suggest = suggest.replace(/(\.pdf)?$/i, ' (flattened).pdf');
    if (!/\.pdf$/i.test(suggest)) suggest += '.pdf';
    this.busy(true, 'Preparing PDF...');
    let bytes;
    try { bytes = await api.post(`doc/${d.id}/build`, { ...this.savePayload(d), ...opts }); } catch (e) { this.busy(false); this.error(e); return false; }
    this.busy(false);
    try {
      const r = await files.saveData(bytes, suggest, { forcePicker: true });
      if (!r) return false;
      if (!opts.copy) {
        real.name = r.name; real.handle = r.handle; real.path = r.handle ? r.name : null;
        const ed = api.engineDoc(real.id); if (ed) { ed.name = r.name; ed.handle = r.handle; }
        d.markSaved();
        if (r.handle) { await files.addRecent(r.handle); this.recentFiles = await files.listRecent(); }
      }
      this.toast(r.downloaded ? `Downloaded ${r.name}` : `Saved ${r.name}`);
      this.renderTabs();
      this.props.render();
      return true;
    } catch (e) { this.error(e); return false; }
  }

  async closeDoc(d) {
    if (!d) return false;
    d = d.real;
    if (d.dirty) {
      if (d !== this.doc?.real) this.switchTo(d);
      const r = await this.dialogs.saveChanges(d);
      if (!r) return false;
      if (r === 'save' && !(await this.save(d))) return false;
    }
    api.post(`doc/${d.id}/close`).catch(() => {});
    d.forget();
    const i = this.docs.indexOf(d);
    this.docs.splice(i, 1);
    const next = this.docs[Math.min(i, this.docs.length - 1)] || null;
    for (const p of this.panes) {
      p.views.delete(d);
      if (p.doc && p.doc.real === d) {
        p.doc = next ? this.viewFor(p, next) : null;
        p.viewer.setDoc(p.doc);
      }
    }
    if (!this.docs.length && this.split) this.setSplit(null);
    this.afterSwitch();
    this.renderTabs();
    this.renderWelcome();
    this.props.render();
    return true;
  }

  async closeAll() {
    for (const d of [...this.docs]) if (!(await this.closeDoc(d))) return false;
    return true;
  }

  async quit() {
    if (!(await this.closeAll())) return;
    window.close();
    this.toast('All documents closed. You can close this tab.');
  }

  async saveText(text, name, mime = 'text/plain') {
    try { const r = await files.saveData(new Blob([text], { type: mime }), name); if (r) this.toast((r.downloaded ? 'Downloaded ' : 'Saved ') + r.name); }
    catch (e) { this.error(e); }
  }

  async exportPageImage() {
    const d = this.doc; if (!d) return;
    const dpi = await this.dialogs.prompt('Export Page as PNG', 'Resolution (DPI)', '150');
    if (!dpi) return;
    this.busy(true, 'Exporting...');
    let blob;
    try { blob = await api.post(`doc/${d.id}/export_png`, { ...this.savePayload(d), page: d.currentPage, dpi: +dpi || 150 }); }
    catch (e) { this.busy(false); this.error(e); return; }
    this.busy(false);
    try { const r = await files.saveData(blob, d.name.replace(/\.pdf$/i, '') + `_p${d.currentPage + 1}.png`); if (r) this.toast((r.downloaded ? 'Downloaded ' : 'Saved ') + r.name); }
    catch (e) { this.error(e); }
  }

  async exportPageText() {
    const d = this.doc; if (!d) return;
    const r = await api.get(`doc/${d.id}/pagetext`, { p: d.currentPage });
    this.saveText(r.text, d.name.replace(/\.pdf$/i, '') + `_p${d.currentPage + 1}.txt`);
  }

  async flattenAll() {
    const d = this.doc; if (!d) return;
    const ok = await this.dialogs.confirm('Flatten Markups', 'This burns all markups into the page content of a <b>new copy</b> of the document. Markups in the copy can no longer be edited. Continue?', 'Save Flattened Copy');
    if (ok) this.saveAs(d, { flatten: true, copy: true });
  }

  // ---------------------------------------------------------------- change hooks
  onSelection() {
    for (const v of this.viewersOf(this.doc)) v.drawOverlays();
    this.props.render();
    this.list.syncSelection();
  }
  onMarkupsChanged(pages = null) {
    for (const v of this.viewersOf(this.doc)) { v.redraw(pages); v.drawOverlays(); }
    this.list.render();
    this.props.render();
    this.sidebar.refresh('markups');
    this.renderTabs();
  }
  onPageChange(v) {
    this.renderPaneHeadsSoon();
    if (v && v !== this.viewer) return;
    this.status.update();
    this.sidebar.refresh('page');
    if (this.list.pageOnly) this.list.render();
    if (!this.doc?.selection.size) this.props.render();
  }
  onZoom(v) {
    this.renderPaneHeadsSoon();
    if (v && v !== this.viewer) return;
    this.status.update();
    if (this.syncPanes) this.onViewerScroll(this.viewer);
  }

  recordRecent(m) {
    const p = this.config.prefs;
    p.recentTools = p.recentTools || [];
    const item = { type: m.type, subject: m.subject, style: { ...m.style }, name: m.subject };
    if (m.type === 'stamp') item.text = m.text;
    const key = JSON.stringify([item.type, item.subject, item.style.color, item.style.fill, item.text]);
    p.recentTools = [item, ...p.recentTools.filter((x) => JSON.stringify([x.type, x.subject, x.style?.color, x.style?.fill, x.text]) !== key)].slice(0, 12);
    this.saveConfigSoon();
    if (this.sidebar.tab === 'toolchest') this.sidebar.render();
  }

  addSelectionToToolChest() {
    const d = this.doc; if (!d || !d.selection.size) { this.toast('Select a markup first'); return; }
    const m = d.byId([...d.selection][0]);
    const item = { type: m.type, subject: m.subject, name: m.subject || G.TYPE_INFO[m.type].label, style: { ...m.style } };
    if (m.type === 'stamp' || m.type === 'textbox' || m.type === 'callout') item.text = m.text;
    if (m.label) item.label = m.label;
    this.config.toolchest = [...(this.config.toolchest || []), item];
    this.saveConfigSoon();
    this.sidebar.show('toolchest');
    this.toast('Added to Tool Chest');
  }

  _cfgTimer = 0;
  saveConfigSoon() {
    clearTimeout(this._cfgTimer);
    this._cfgTimer = setTimeout(() => {
      this.config.prefs.layout = this.layoutState;
      this.config.prefs.sideTab = this.sidebar.tab;
      this.config.prefs.sideCollapsed = this.sidebar.el.classList.contains('collapsed');
      api.post('config', this.config).catch(() => {});
    }, 400);
  }

  // ---------------------------------------------------------------- editing commands
  async undo() {
    const d = this.doc; if (!d) return;
    this.tools.finishDraft(true);
    const l = await d.undo();
    if (l) { this.toast('Undo: ' + l, 1200); this.onMarkupsChanged(); this.status.update(); }
  }
  async redo() {
    const d = this.doc; if (!d) return;
    const l = await d.redo();
    if (l) { this.toast('Redo: ' + l, 1200); this.onMarkupsChanged(); this.status.update(); }
  }

  deleteSelection() {
    const d = this.doc; if (!d || !d.selection.size) return;
    const ids = [...d.selection];
    const locked = ids.filter((id) => d.byId(id)?.locked);
    d.remove(ids, 'Delete');
    if (locked.length) this.toast(`${locked.length} locked markup${locked.length > 1 ? 's were' : ' was'} not deleted`);
    this.onMarkupsChanged();
    this.onSelection();
  }

  copy() {
    const d = this.doc; if (!d) return;
    if (this.viewer.textSel && !d.selection.size) {
      const txt = this.viewer.textSel.text || '';
      navigator.clipboard?.writeText(txt).then(() => this.toast('Text copied'), () => this.fallbackCopy(txt));
      return;
    }
    if (!d.selection.size) return;
    const ms = [...d.selection].map((id) => d.byId(id)).filter(Boolean);
    const images = {};
    for (const m of ms) if (m.image && d.images[m.image]) images[m.image] = d.images[m.image];
    this.clip = { markups: JSON.parse(JSON.stringify(ms)), images, page: ms[0].page, pastes: 0 };
    const txt = ms.map((m) => m.text || m.comment).filter(Boolean).join('\n');
    if (txt) navigator.clipboard?.writeText(txt).catch(() => {});
    this.toast(`${ms.length} markup${ms.length > 1 ? 's' : ''} copied`, 1200);
  }
  fallbackCopy(txt) {
    const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); this.toast('Text copied'); } catch (e) { /* ignore */ }
    ta.remove();
  }
  cut() { this.copy(); this.deleteSelection(); }

  paste(at = null) {
    const d = this.doc, c = this.clip; if (!d || !c) return;
    if (c.image) return this.placeImageMarkup(c.image, at);
    Object.assign(d.images, c.images);
    c.pastes++;
    const target = at ? at.page : (this.tools.lastPointer ? this.tools.lastPointer.page : d.currentPage);
    const b = G.bboxOf(c.markups.map((m) => G.geomBounds(m)).flatMap((r) => [[r[0], r[1]], [r[2], r[3]]]));
    let dx, dy;
    const p = at || (this.tools.lastPointer && this.tools.lastPointer.page === target ? this.tools.lastPointer : null);
    if (p) { dx = p.x - (b[0] + b[2]) / 2; dy = p.y - (b[1] + b[3]) / 2; }
    else if (target === c.page) { dx = 10 * c.pastes; dy = -10 * c.pastes; }
    else { dx = 0; dy = 0; }
    const now = new Date().toISOString();
    const copies = c.markups.map((m) => { const n = JSON.parse(JSON.stringify(m)); n.id = G.uid(); n.page = target; n.created = n.modified = now; n.locked = false; G.translate(n, dx, dy); return n; });
    d.addMany(copies, 'Paste');
    d.selection = new Set(copies.map((x) => x.id));
    this.onMarkupsChanged();
    this.onSelection();
  }
  duplicate() {
    const d = this.doc; if (!d || !d.selection.size) return;
    const now = new Date().toISOString();
    const copies = [...d.selection].map((id) => d.byId(id)).filter(Boolean).map((m) => { const n = JSON.parse(JSON.stringify(m)); n.id = G.uid(); n.created = n.modified = now; n.locked = false; G.translate(n, 12, -12); return n; });
    d.addMany(copies, 'Duplicate');
    d.selection = new Set(copies.map((x) => x.id));
    this.onMarkupsChanged();
    this.onSelection();
  }
  selectAll(doc) {
    const d = this.doc; if (!d) return;
    d.selection = new Set(d.markups.filter((m) => (doc || m.page === d.currentPage) && !d.hidden.has(m.id)).map((m) => m.id));
    this.onSelection();
  }
  setStatus(ids, status) {
    const d = this.doc; if (!d || !ids.length) return;
    d.update(ids, (m) => { m.status = status; }, 'Set status');
    this.onMarkupsChanged();
  }
  toggleLock() {
    const d = this.doc; if (!d) return;
    const ids = [...d.selection];
    const lock = !ids.every((id) => d.byId(id)?.locked);
    d.update(ids, (m) => { m.locked = lock; }, lock ? 'Lock' : 'Unlock');
    this.onMarkupsChanged();
  }

  setScale(pages, sc) {
    const d = this.doc; if (!d) return;
    for (const p of pages) { if (sc) d.scales[p] = { ...sc }; else delete d.scales[p]; }
    d.commit(sc ? 'Set scale' : 'Clear scale', pages);
    this.viewer.cache.clear();
    this.onMarkupsChanged(pages);
    this.status.update();
    this.sidebar.refresh('page');
    this.toast(sc ? `Scale ${sc.label} set on ${pages.length} page${pages.length > 1 ? 's' : ''}` : 'Scale cleared');
  }

  async setOutline(items, label) {
    const d = this.doc;
    try {
      const r = await api.post(`doc/${d.id}/outline`, { items });
      d.outline = r.outline;
      d.version = r.version;
      d.snapshot(label);
      this.sidebar.render();
      this.renderTabs();
    } catch (e) { this.error(e); }
  }

  markupFromTextSel(type) {
    const ts = this.viewer.textSel, d = this.doc;
    if (!ts || !ts.rects.length) return;
    const m = this.tools.newMarkup(type, ts.page, { quads: ts.rects.map((r) => G.normRect(r)) });
    m.text = ts.text;
    d.add(m, 'Add ' + type);
    this.viewer.textSel = null;
    this.recordRecent(m);
    this.onMarkupsChanged();
  }

  highlightSearchResults() {
    const d = this.doc; if (!d || !d.searchHits.length) return;
    const list = d.searchHits.map((hit) => {
      const m = this.tools.newMarkup('highlight', hit.page, { quads: hit.rects.map((r) => G.normRect(r)) });
      m.text = this.sidebar._lastQ;
      return m;
    });
    d.addMany(list, 'Highlight search results');
    this.onMarkupsChanged();
    this.toast(`${list.length} highlights added`);
  }

  // ---------------------------------------------------------------- images & snapshot
  pickImage() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/png,image/jpeg,image/gif,image/webp,image/bmp,image/svg+xml';
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) { if (!this.tools.pendingImage) this.tools.setTool('select'); return; }
      const url = await this.toPngDataUrl(f);
      await this.setPendingImage(url);
      this.toast('Click or drag on the page to place the image');
    };
    inp.click();
  }

  async toPngDataUrl(blob) {
    const src = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
    if (/^data:image\/(png|jpeg)/.test(src)) return src;
    const img = await loadImage(src);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || 400; c.height = img.naturalHeight || 300;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }

  async setPendingImage(url) {
    const img = await loadImage(url);
    const key = 'img_' + (await import('./doc.js')).hashStr(url);
    if (this.doc) this.doc.images[key] = url;
    let w = img.naturalWidth * 72 / 150, hh = img.naturalHeight * 72 / 150;
    const k = Math.min(1, 300 / Math.max(w, hh));
    this.tools.pendingImage = { key, url, w: w * k, h: hh * k };
    if (this.tools.active !== 'image') this.tools.setTool('image');
  }

  async placeImageMarkup(url, at = null) {
    const d = this.doc; if (!d) return;
    await this.setPendingImage(url);
    const pi = d.pages[at ? at.page : d.currentPage];
    const page = at ? at.page : d.currentPage;
    const pend = this.tools.pendingImage;
    let cx, cy;
    if (at) { cx = at.x; cy = at.y; } else {
      const r = this.viewer.el.getBoundingClientRect();
      const p = this.viewer.pageAt(r.left + r.width / 2, r.top + r.height / 2, true);
      [cx, cy] = p && p.page === page ? [p.x, p.y] : [pi.x0 + pi.w / 2, pi.y0 + pi.h / 2];
    }
    const [X, Y] = G.toDisp(pi, 1, cx, cy);
    const rect = G.dispRectToUser(pi, 1, [X - pend.w / 2, Y - pend.h / 2, X + pend.w / 2, Y + pend.h / 2]);
    const m = this.tools.newMarkup('image', page, { rect });
    m.image = pend.key;
    d.add(m, 'Paste image');
    d.selection = new Set([m.id]);
    this.tools.pendingImage = null;
    this.tools.setTool('select');
    this.onMarkupsChanged();
    this.onSelection();
  }

  async snapshot(page, R) {
    const d = this.doc, dpr = 2;
    const s = Math.round(d.zoom * dpr * 1000) / 1000;
    const tx = Math.round(R[0] * dpr), ty = Math.round(R[1] * dpr), tw = Math.round((R[2] - R[0]) * dpr), th = Math.round((R[3] - R[1]) * dpr);
    try {
      const src = await api.render(d.id, { p: page, s, tx, ty, tw, th, v: d.version });
      // composite markups on top
      const base = await loadImage(src);
      const c = document.createElement('canvas'); c.width = tw; c.height = th;
      const g = c.getContext('2d');
      g.drawImage(base, 0, 0);
      const pe = this.viewer.pageEls[page];
      const svg = pe.svg.cloneNode(true);
      svg.querySelector('.mk-disp').remove(); svg.querySelector('.mk-temp').remove();
      svg.setAttribute('viewBox', `${R[0]} ${R[1]} ${R[2] - R[0]} ${R[3] - R[1]}`);
      svg.setAttribute('width', tw); svg.setAttribute('height', th);
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const ov = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.outerHTML));
      g.drawImage(ov, 0, 0, tw, th);
      const url = c.toDataURL('image/png');
      this.clip = { image: url };
      let copied = false;
      try {
        const pngBlob = await new Promise((res) => c.toBlob(res, 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        copied = true;
      } catch (e) { /* clipboard not permitted */ }
      this.toast(copied ? 'Snapshot copied to clipboard. Ctrl+V pastes it as an image markup.' : 'Snapshot ready. Ctrl+V pastes it as an image markup.');
    } catch (e) { this.error(e); }
  }

  async onSystemPaste(e) {
    if (!this.doc || e.target.closest('input,textarea')) return;
    const items = [...(e.clipboardData?.items || [])];
    const img = items.find((i) => i.type.startsWith('image/'));
    if (img && !(this.clip && this.clip.markups)) {
      e.preventDefault();
      const url = await this.toPngDataUrl(img.getAsFile());
      this.placeImageMarkup(url, this.tools.lastPointer);
    }
  }

  // ---------------------------------------------------------------- zoom
  zoomStep(dir) {
    const d = this.doc; if (!d) return;
    const z = d.zoom;
    const next = dir > 0 ? ZOOM_STEPS.find((s) => s > z * 1.01) : [...ZOOM_STEPS].reverse().find((s) => s < z / 1.01);
    if (next) this.viewer.zoomTo(next);
  }

  // ---------------------------------------------------------------- panels
  togglePanel(which, force) {
    if (which === 'left') {
      const col = this.sidebar.el.classList.contains('collapsed');
      if (force === undefined ? col : force) this.sidebar.show(this.sidebar.tab); else this.sidebar.show(null);
    } else {
      this.layoutState[which] = force === undefined ? !(this.layoutState[which] !== false) : force;
      this.applyLayout();
    }
    this.saveConfigSoon();
  }
  applyLayout() {
    document.getElementById('props').classList.toggle('hidden', this.layoutState.right === false);
    document.getElementById('markuplist').classList.toggle('hidden', this.layoutState.bottom === false);
    document.getElementById('rz-bottom').classList.toggle('hidden', this.layoutState.bottom === false);
    if (this.layoutState.bottomH) document.getElementById('markuplist').style.height = this.layoutState.bottomH + 'px';
    if (this.layoutState.rightW) document.getElementById('props').style.width = this.layoutState.rightW + 'px';
    if (this.list) this.list.render();
    requestAnimationFrame(() => { if (this.doc) { this.viewer.layout(); this.viewer.update(); } });
  }
  bindResizers() {
    const rb = document.getElementById('rz-bottom');
    rb.addEventListener('pointerdown', (e) => {
      const ml = document.getElementById('markuplist');
      const startY = e.clientY, startH = ml.offsetHeight;
      rb.setPointerCapture(e.pointerId);
      const mv = (ev) => { ml.style.height = Math.max(90, Math.min(window.innerHeight * 0.7, startH - (ev.clientY - startY))) + 'px'; };
      const up = () => { rb.removeEventListener('pointermove', mv); rb.removeEventListener('pointerup', up); this.layoutState.bottomH = ml.offsetHeight; this.saveConfigSoon(); if (this.doc) { this.viewer.layout(); this.viewer.update(); } };
      rb.addEventListener('pointermove', mv); rb.addEventListener('pointerup', up);
    });
  }
  setTheme(t) { document.documentElement.dataset.theme = t; this.config.prefs.theme = t; this.saveConfigSoon(); }

  // ---------------------------------------------------------------- keyboard
  bindKeys() {
    document.addEventListener('keydown', (e) => {
      const tag = e.target.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable;
      if (document.querySelector('.modal-back')) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (ctrl) {
        const map = {
          o: () => this.openDialog(), s: () => (e.shiftKey ? this.saveAs(this.doc) : this.save(this.doc)), w: () => this.closeDoc(this.doc),
          p: () => this.doc && this.dialogs.print(), f: () => this.doc && this.sidebar.focusSearch(), n: () => this.dialogs.newDocument(),
          z: () => (e.shiftKey ? this.redo() : this.undo()), y: () => this.redo(),
          l: () => this.togglePanel('bottom'), d: () => this.duplicate(),
          '\\': () => this.setSplit(this.split ? null : 'v'),
          '0': () => this.viewer.fitPage(), '1': () => this.viewer.zoomTo(1), '2': () => this.viewer.fitWidth(),
          '=': () => (e.shiftKey ? this.pageOps.rotate(this.sidebar.selectedPages(), 90) : this.zoomStep(1)), '+': () => (e.shiftKey ? this.pageOps.rotate(this.sidebar.selectedPages(), 90) : this.zoomStep(1)),
          '-': () => (e.shiftKey ? this.pageOps.rotate(this.sidebar.selectedPages(), -90) : this.zoomStep(-1)), _: () => this.pageOps.rotate(this.sidebar.selectedPages(), -90),
        };
        if (!typing) Object.assign(map, {
          c: () => this.copy(), x: () => this.cut(), v: () => { if (this.clip) this.paste(); },
          a: () => this.selectAll(e.shiftKey),
        });
        if (map[k]) {
          if (k === 'v' && !this.clip) return; // let the system paste event through
          e.preventDefault(); map[k](); return;
        }
        return;
      }
      if (typing) return;
      if (e.key === 'F1') { e.preventDefault(); this.dialogs.shortcuts(); return; }
      if (e.key === 'F3') { e.preventDefault(); this.togglePanel('right'); return; }
      if (e.key === 'F4') { e.preventDefault(); this.togglePanel('left'); return; }
      if (!this.doc) return;
      if (e.key === ' ' && !this.tools.space) { this.tools.space = true; this.viewer.el.classList.add('space'); e.preventDefault(); return; }
      if (this.tools.key(e)) { e.preventDefault(); return; }
      if (e.key === 'PageDown') { e.preventDefault(); this.viewer.goToPage(this.doc.currentPage + 1); return; }
      if (e.key === 'PageUp') { e.preventDefault(); this.viewer.goToPage(this.doc.currentPage - 1); return; }
      if (e.key === 'Home') { e.preventDefault(); this.viewer.goToPage(0); return; }
      if (e.key === 'End') { e.preventDefault(); this.viewer.goToPage(this.doc.pages.length - 1); return; }
      if (e.altKey) return;
      const combo = (e.shiftKey ? 'Shift+' : '') + e.key.toUpperCase();
      const t = this.toolList.find((x) => x[2] === combo);
      if (t) {
        e.preventDefault();
        if (t[0] === 'stamp') this.dialogs.stampPicker(); else this.tools.setTool(t[0]);
      }
    });
    document.addEventListener('keyup', (e) => {
      if (e.key === ' ') { this.tools.space = false; this.viewer.el.classList.remove('space'); }
    });
  }

  // ---------------------------------------------------------------- drag & drop
  bindDrop() {
    const ov = document.getElementById('drop-overlay');
    let depth = 0;
    window.addEventListener('dragenter', (e) => { if (e.dataTransfer.types.includes('Files')) { depth++; ov.hidden = false; } });
    window.addEventListener('dragleave', (e) => { if (e.dataTransfer.types.includes('Files')) { depth = Math.max(0, depth - 1); if (!depth) ov.hidden = true; } });
    window.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
    window.addEventListener('drop', async (e) => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault(); depth = 0; ov.hidden = true;
      const files = [...e.dataTransfer.files];
      // images dropped onto an open page become image markups
      const p = this.viewer.pageAt(e.clientX, e.clientY, false);
      for (const f of files) {
        if (p && this.doc && f.type.startsWith('image/')) {
          this.placeImageMarkup(await this.toPngDataUrl(f), p);
          continue;
        }
        this.busy(true, 'Opening ' + f.name + '...');
        this.busy(false);
        await this.openFile(f, null);
      }
    });
  }

  // ---------------------------------------------------------------- feedback
  toast(msg, ms = 2600) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => el.classList.remove('show'), ms);
  }
  error(e) {
    console.error(e);
    this.dialogs.message('Something went wrong', `<p>${esc(e && e.message ? e.message : String(e))}</p>`);
  }
  busy(on, msg = '') {
    const el = document.getElementById('busy');
    clearTimeout(this._busyT);
    if (on) { this._busyT = setTimeout(() => { el.hidden = false; el.querySelector('span').textContent = msg; }, 250); }
    else el.hidden = true;
  }

  afterPageOp() {
    for (const v of this.viewersOf(this.doc)) v.pagesChanged();
    this.sidebar.render();
    this.list.render();
    this.status.update();
    this.renderTabs();
    this.props.render();
  }
}

class PageOps {
  constructor(app) { this.app = app; }
  get doc() { return this.app.doc; }
  async run(body, label) {
    const d = this.doc; if (!d) return;
    this.app.busy(true, label + '...');
    try { await d.pageOp(body, label); this.app.afterPageOp(); } catch (e) { this.app.error(e); } finally { this.app.busy(false); }
  }
  rotate(pages, delta) { return this.run({ op: 'rotate', pages, delta }, 'Rotate pages'); }
  async remove(pages, silent = false) {
    const d = this.doc;
    if (pages.length >= d.pages.length) { this.app.toast('A document must keep at least one page'); return; }
    const n = pages.filter((p) => d.markups.some((m) => m.page === p)).length;
    if (!silent) {
      const ok = await this.app.dialogs.confirm('Delete Pages', `Delete ${pages.length} page${pages.length > 1 ? 's' : ''}${n ? ` (and the markups on ${n === 1 ? 'it' : 'them'})` : ''}? You can undo this.`, 'Delete', true);
      if (!ok) return;
    }
    this.app.sidebar.thumbSel.clear();
    return this.run({ op: 'delete', pages }, 'Delete pages');
  }
  moveTo(pages, to) {
    const d = this.doc, n = d.pages.length;
    const set = new Set(pages);
    const rest = [...Array(n).keys()].filter((i) => !set.has(i));
    const before = [...Array(to).keys()].filter((i) => !set.has(i)).length;
    const order = [...rest.slice(0, before), ...pages, ...rest.slice(before)];
    if (order.every((v, i) => v === i)) return;
    this.app.sidebar.thumbSel = new Set(pages.map((_, k) => before + k));
    return this.run({ op: 'move', order }, 'Move pages');
  }
  reverse() { const n = this.doc.pages.length; return this.run({ op: 'move', order: [...Array(n).keys()].reverse() }, 'Reverse pages'); }
}

function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

const app = new App();
window.freepdf = app;
app.init();
