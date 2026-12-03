// Per-document state: page info, markups, scales, undo history.
import * as api from './api.js';
import { DEFAULT_SCALE, uid, TEXT_ROT_TYPES } from './geom.js';

const HISTORY_LIMIT = 150;

export class DocState {
  constructor(payload) {
    this.id = payload.id;
    this.name = payload.name;
    this.path = payload.path;
    this.version = payload.version;
    this.pages = payload.pages;
    this.outline = payload.outline || [];
    this.images = {};
    this.markups = (payload.markups || []).map((m) => this._adopt(m));
    this.scales = {};
    for (const [k, v] of Object.entries(payload.scales || {})) this.scales[+k] = v;
    this.selection = new Set();
    this.zoom = 1;
    this.scroll = { left: 0, top: 0 };
    this.currentPage = 0;
    this.history = [];
    this.hIndex = -1;
    this.savedIndex = 0;
    this.layout = null;
    this.searchHits = [];
    this.hidden = new Set(); // markup ids hidden in the view (filtered)
    this.listeners = new Set();
    this.snapshot('Open');
    this.savedIndex = this.hIndex;
  }

  _adopt(m) {
    m = { ...m };
    if (!m.id) m.id = uid();
    m.style = m.style || {};
    if (m.rot == null && TEXT_ROT_TYPES.has(m.type)) m.rot = this.pages?.[m.page]?.rotate || 0;
    if (m.image && String(m.image).startsWith('data:')) {
      const key = 'img_' + hashStr(m.image);
      this.images[key] = m.image;
      m.image = key;
    }
    return m;
  }

  get real() { return this; }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(what, detail) { for (const fn of this.listeners) fn(what, detail); }

  get dirty() { return this.hIndex !== this.savedIndex; }

  scaleFor(page) { return this.scales[page] || DEFAULT_SCALE; }

  byId(id) { return this.markups.find((m) => m.id === id); }
  pageMarkups(p) { return this.markups.filter((m) => m.page === p); }

  // ---------------------------------------------------------------- history
  snapshot(label) {
    this._persistSoon();
    const state = {
      label,
      markups: JSON.stringify(this.markups),
      scales: JSON.stringify(this.scales),
      version: this.version,
    };
    this.history.splice(this.hIndex + 1);
    this.history.push(state);
    if (this.history.length > HISTORY_LIMIT) {
      const drop = this.history.length - HISTORY_LIMIT;
      this.history.splice(0, drop);
      this.savedIndex -= drop;
    }
    this.hIndex = this.history.length - 1;
  }

  // Replace the current history entry (merge a follow-up edit into the last step)
  amend(label) {
    const cur = this.history[this.hIndex];
    this.history[this.hIndex] = { label: label || cur.label, markups: JSON.stringify(this.markups), scales: JSON.stringify(this.scales), version: this.version };
    this.emit('markups', { pages: null });
  }

  // Call after a change. `pages` = pages whose markups changed (for redraw).
  commit(label, pages = null) {
    this.snapshot(label);
    this.emit('markups', { pages });
  }

  async _apply(state) {
    const old = this.version;
    this.markups = JSON.parse(state.markups);
    this.scales = {};
    for (const [k, v] of Object.entries(JSON.parse(state.scales))) this.scales[+k] = v;
    if (state.version !== old) {
      const info = await api.post(`doc/${this.id}/restore`, { version: state.version });
      this.version = info.version;
      this.pages = info.pages;
      this.outline = info.outline;
      this.selection.clear();
      this.emit('pages');
    } else {
      for (const id of [...this.selection]) if (!this.byId(id)) this.selection.delete(id);
      this.emit('markups', { pages: null });
    }
  }

  canUndo() { return this.hIndex > 0; }
  canRedo() { return this.hIndex < this.history.length - 1; }
  async undo() {
    if (!this.canUndo()) return null;
    const label = this.history[this.hIndex].label;
    this.hIndex--;
    await this._apply(this.history[this.hIndex]);
    return label;
  }
  async redo() {
    if (!this.canRedo()) return null;
    this.hIndex++;
    await this._apply(this.history[this.hIndex]);
    return this.history[this.hIndex].label;
  }

  // ---------------------------------------------------------------- mutations
  add(m, label) {
    m = this._adopt(m);
    this.markups.push(m);
    this.commit(label || 'Add markup', [m.page]);
    return m;
  }
  addMany(list, label) {
    const pages = new Set();
    for (const m of list) { const a = this._adopt(m); this.markups.push(a); pages.add(a.page); }
    this.commit(label || 'Add markups', [...pages]);
  }
  remove(ids, label = 'Delete') {
    const set = new Set(ids);
    const pages = new Set(this.markups.filter((m) => set.has(m.id)).map((m) => m.page));
    this.markups = this.markups.filter((m) => !set.has(m.id) || m.locked);
    for (const id of set) this.selection.delete(id);
    this.commit(label, [...pages]);
  }
  update(ids, fn, label = 'Edit') {
    const set = new Set(ids);
    const pages = new Set();
    const now = new Date().toISOString();
    for (const m of this.markups) {
      if (set.has(m.id)) { fn(m); m.modified = now; pages.add(m.page); }
    }
    this.commit(label, [...pages]);
  }
  reorder(ids, toFront) {
    const set = new Set(ids);
    const sel = this.markups.filter((m) => set.has(m.id));
    const rest = this.markups.filter((m) => !set.has(m.id));
    this.markups = toFront ? rest.concat(sel) : sel.concat(rest);
    this.commit(toFront ? 'Bring to front' : 'Send to back', [...new Set(sel.map((m) => m.page))]);
  }

  // After a page operation the engine returns map old->new (-1 deleted)
  applyPageMap(map) {
    this.markups = this.markups.filter((m) => map[m.page] !== undefined && map[m.page] >= 0)
      .map((m) => ({ ...m, page: map[m.page] }));
    const sc = {};
    for (const [k, v] of Object.entries(this.scales)) { const nk = map[+k]; if (nk !== undefined && nk >= 0) sc[nk] = v; }
    this.scales = sc;
    this.selection.clear();
  }

  async pageOp(body, label) {
    const r = await api.post(`doc/${this.id}/pageop`, body);
    this.applyPageMap(r.map);
    if (r.markups) for (const m of r.markups) this.markups.push(this._adopt(m));
    if (r.scales) for (const [k, v] of Object.entries(r.scales)) this.scales[+k] = v;
    this.version = r.info.version;
    this.pages = r.info.pages;
    this.outline = r.info.outline;
    this.snapshot(label);
    this.emit('pages');
    return r;
  }

  markSaved() { this.savedIndex = this.hIndex; this.emit('saved'); this._persistSoon(); }

  // keep unsaved work across an accidental window reload (Ctrl+R)
  _persistSoon() {
    clearTimeout(this._pt);
    this._pt = setTimeout(() => {
      try {
        sessionStorage.setItem('pm-doc-' + this.id, JSON.stringify({
          version: this.version, markups: this.markups, scales: this.scales, images: this.images,
          dirty: this.dirty, path: this.path, name: this.name,
        }));
      } catch (e) { /* quota exceeded: ignore */ }
    }, 300);
  }
  static restoreSaved(info) {
    try {
      const raw = sessionStorage.getItem('pm-doc-' + info.id);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  forget() { try { sessionStorage.removeItem('pm-doc-' + this.id); } catch (e) { /* ignore */ } }
}

export function hashStr(s) {
  let h1 = 0x811c9dc5, h2 = 0;
  const step = Math.max(1, Math.floor(s.length / 4000));
  for (let i = 0; i < s.length; i += step) {
    h1 ^= s.charCodeAt(i); h1 = Math.imul(h1, 16777619);
    h2 = (h2 * 31 + s.charCodeAt(i)) | 0;
  }
  return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16) + s.length.toString(16);
}

// A pane's view of a document: zoom/scroll/page are per pane, everything else
// (markups, selection, history...) is the shared document.
const VIEW_KEYS = new Set(['zoom', 'scroll', 'currentPage', 'layout', '_fresh']);
export function makeView(doc) {
  const local = { zoom: doc.zoom || 1, scroll: { left: 0, top: 0 }, currentPage: doc.currentPage || 0, layout: null, _fresh: true };
  return new Proxy(doc, {
    get(t, k) {
      if (VIEW_KEYS.has(k)) return local[k];
      if (k === '__isView') return true;
      const v = Reflect.get(t, k, t);
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set(t, k, v) {
      if (VIEW_KEYS.has(k)) { local[k] = v; return true; }
      return Reflect.set(t, k, v, t);
    },
  });
}
