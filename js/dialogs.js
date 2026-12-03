// Modal dialogs.
import * as api from './api.js';
import * as G from './geom.js';
import { icon, logo } from './icons.js';
import { esc, h } from './panels.js';
import * as files from './files.js';

export const ARCH_SCALES = [
  ['1/16" = 1\'-0"', 1 / 16], ['3/32" = 1\'-0"', 3 / 32], ['1/8" = 1\'-0"', 1 / 8], ['3/16" = 1\'-0"', 3 / 16],
  ['1/4" = 1\'-0"', 1 / 4], ['3/8" = 1\'-0"', 3 / 8], ['1/2" = 1\'-0"', 1 / 2], ['3/4" = 1\'-0"', 3 / 4],
  ['1" = 1\'-0"', 1], ['1 1/2" = 1\'-0"', 1.5], ['3" = 1\'-0"', 3], ['12" = 1\'-0" (full)', 12],
];
export const ENG_SCALES = [10, 20, 30, 40, 50, 60, 100, 200, 500];
export const METRIC_SCALES = [1, 2, 5, 10, 20, 25, 50, 75, 100, 125, 200, 250, 500, 1000, 1250, 2500];

export const PAGE_SIZES = [
  ['same', 'Same as current page'], ['letter', 'Letter 8.5 x 11 in', 612, 792], ['legal', 'Legal 8.5 x 14 in', 612, 1008],
  ['tabloid', 'Tabloid 11 x 17 in', 792, 1224], ['archc', 'ARCH C 18 x 24 in', 1296, 1728], ['archd', 'ARCH D 24 x 36 in', 1728, 2592],
  ['arche1', 'ARCH E1 30 x 42 in', 2160, 3024], ['a4', 'A4 210 x 297 mm', 595.28, 841.89], ['a3', 'A3 297 x 420 mm', 841.89, 1190.55],
  ['a1', 'A1 594 x 841 mm', 1683.78, 2383.94], ['a0', 'A0 841 x 1189 mm', 2383.94, 3370.39],
];

export class Dialogs {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('modal-root');
  }

  // ---------------------------------------------------------------- core
  modal(title, body, buttons = [['OK', 'ok', true], ['Cancel', null]], opts = {}) {
    return new Promise((resolve) => {
      const wrap = h(`<div class="modal-back"><div class="modal ${opts.cls || ''}" role="dialog" aria-label="${esc(title)}">
          <div class="modal-head"><span>${esc(title)}</span><button class="ib" data-x title="Close">${icon('close')}</button></div>
          <div class="modal-body"></div>
          <div class="modal-foot">${buttons.map(([t, v, primary, danger], i) => `<button class="btn${primary ? ' primary' : ''}${danger ? ' danger' : ''}" data-i="${i}">${esc(t)}</button>`).join('')}</div>
        </div></div>`);
      const bodyEl = wrap.querySelector('.modal-body');
      if (typeof body === 'string') bodyEl.innerHTML = body; else bodyEl.appendChild(body);
      const done = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey, true); resolve(v); };
      const onKey = (e) => {
        if (!this.root.contains(wrap) || this.root.lastElementChild !== wrap) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); }
        if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && !e.target.closest('.no-enter')) {
          const prim = buttons.findIndex((b) => b[2]);
          if (prim >= 0) { e.preventDefault(); e.stopPropagation(); finish(prim); }
        }
      };
      const finish = (i) => {
        const v = buttons[i][1];
        if (v && opts.validate && opts.validate(v, bodyEl) === false) return;
        done(v && opts.collect ? { action: v, ...opts.collect(bodyEl) } : v);
      };
      wrap.querySelector('[data-x]').onclick = () => done(null);
      wrap.querySelectorAll('.modal-foot .btn').forEach((b) => b.onclick = () => finish(+b.dataset.i));
      wrap.addEventListener('mousedown', (e) => { if (e.target === wrap && !opts.sticky) done(null); });
      document.addEventListener('keydown', onKey, true);
      this.root.appendChild(wrap);
      if (opts.onOpen) opts.onOpen(bodyEl, done);
      setTimeout(() => (bodyEl.querySelector('[autofocus]') || bodyEl.querySelector('input,select,textarea'))?.focus(), 30);
    });
  }

  async prompt(title, label, value = '') {
    const r = await this.modal(title, `<label class="fld col"><span>${esc(label)}</span><input class="pv" value="${esc(value)}" autofocus></label>`,
      [['OK', 'ok', true], ['Cancel', null]], { collect: (b) => ({ v: b.querySelector('.pv').value }) });
    return r ? r.v : null;
  }

  confirm(title, msg, okLabel = 'OK', danger = false) {
    return this.modal(title, `<p>${msg}</p>`, [[okLabel, 'ok', true, danger], ['Cancel', null]]);
  }

  message(title, html) { return this.modal(title, html, [['OK', 'ok', true]]); }

  async saveChanges(doc) {
    return this.modal('Unsaved changes', `<p>Save changes to <b>${esc(doc.name)}</b> before closing?</p>`,
      [['Save', 'save', true], ["Don't Save", 'discard', false, true], ['Cancel', null]]);
  }

  // ---------------------------------------------------------------- scale
  async scale(page) {
    const d = this.app.doc; if (!d) return;
    const cur = d.scales[page] || null;
    const body = h(`<div class="scale-dlg">
      <div class="tabs-row"><label><input type="radio" name="sk" value="arch" checked> Architectural</label>
        <label><input type="radio" name="sk" value="eng"> Engineering</label>
        <label><input type="radio" name="sk" value="metric"> Metric</label>
        <label><input type="radio" name="sk" value="custom"> Custom</label></div>
      <div class="pane arch"><label class="fld"><span>Scale</span><select class="s-arch">${ARCH_SCALES.map(([l, v], i) => `<option value="${i}"${i === 4 ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
      <div class="pane eng" hidden><label class="fld"><span>Scale</span><select class="s-eng">${ENG_SCALES.map((v) => `<option value="${v}">1" = ${v}'</option>`).join('')}</select></label></div>
      <div class="pane metric" hidden><label class="fld"><span>Scale</span><select class="s-met">${METRIC_SCALES.map((v) => `<option value="${v}"${v === 100 ? ' selected' : ''}>1:${v}</option>`).join('')}</select></label>
        <label class="fld"><span>Real unit</span><select class="s-met-u"><option>m</option><option>mm</option><option>cm</option></select></label></div>
      <div class="pane custom" hidden><div class="fld"><span>Paper</span><div class="row"><input type="number" class="c-pl" value="1" step="any"><select class="c-pu"><option>in</option><option>mm</option><option>cm</option></select></div></div>
        <div class="fld"><span>= Real</span><div class="row"><input type="number" class="c-rl" value="10" step="any"><select class="c-ru">${G.UNITS.map((u) => `<option${u === 'ft' ? ' selected' : ''}>${u}</option>`).join('')}</select></div></div></div>
      <hr>
      <label class="fld"><span>Display as</span><select class="s-disp">${G.DISPLAY_UNITS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label>
      <label class="fld"><span>Precision</span><select class="s-prec"><option value="0">0</option><option value="1">0.0</option><option value="2" selected>0.00</option><option value="3">0.000</option></select></label>
      <label class="fld"><span>Fractions</span><select class="s-frac"><option value="2">1/2"</option><option value="4">1/4"</option><option value="8">1/8"</option><option value="16" selected>1/16"</option><option value="32">1/32"</option></select></label>
      <label class="fld"><span>Apply to</span><select class="s-apply"><option value="page">This page (${esc(d.pages[page].label)})</option><option value="all">All pages</option><option value="range">Page range...</option></select></label>
      <label class="fld s-range-row" hidden><span>Pages</span><input class="s-range" placeholder="e.g. 1-3, 5"></label>
      ${cur ? `<p class="muted">Current: ${esc(cur.label)}</p>` : ''}
    </div>`);
    const kinds = body.querySelectorAll('[name=sk]');
    const disp = body.querySelector('.s-disp');
    const sync = () => {
      const k = body.querySelector('[name=sk]:checked').value;
      body.querySelectorAll('.pane').forEach((p) => { p.hidden = !p.classList.contains(k); });
      if (k === 'arch' || k === 'eng') disp.value = 'ftin';
      if (k === 'metric') disp.value = body.querySelector('.s-met-u').value;
    };
    kinds.forEach((r) => r.addEventListener('change', sync));
    body.querySelector('.s-met-u').addEventListener('change', sync);
    body.querySelector('.s-apply').addEventListener('change', (e) => { body.querySelector('.s-range-row').hidden = e.target.value !== 'range'; });
    disp.value = cur?.display || 'ftin';
    if (cur?.precision != null) body.querySelector('.s-prec').value = cur.precision;
    const r = await this.modal('Set Scale', body, [['Apply', 'ok', true], ['Cancel', null]]);
    if (!r) return;
    const k = body.querySelector('[name=sk]:checked').value;
    let sc;
    if (k === 'arch') {
      const [label, inch] = ARCH_SCALES[+body.querySelector('.s-arch').value];
      sc = { ptsPerUnit: G.scaleFromRatio(inch, 'in', 1, 'ft'), unit: 'ft', label: label.replace(' (full)', '') };
    } else if (k === 'eng') {
      const v = +body.querySelector('.s-eng').value;
      sc = { ptsPerUnit: G.scaleFromRatio(1, 'in', v, 'ft'), unit: 'ft', label: `1" = ${v}'` };
    } else if (k === 'metric') {
      const v = +body.querySelector('.s-met').value; const u = body.querySelector('.s-met-u').value;
      // 1 unit on paper (in mm) = v units real
      sc = { ptsPerUnit: G.scaleFromRatio(1, 'mm', v / 1000 * { m: 1, mm: 1000, cm: 100 }[u], u), unit: u, label: `1:${v}` };
    } else {
      const pl = +body.querySelector('.c-pl').value, pu = body.querySelector('.c-pu').value;
      const rl = +body.querySelector('.c-rl').value, ru = body.querySelector('.c-ru').value;
      if (!(pl > 0 && rl > 0)) return;
      sc = { ptsPerUnit: G.scaleFromRatio(pl, pu, rl, ru), unit: ru, label: `${pl} ${pu} = ${rl} ${ru}` };
    }
    sc.display = disp.value;
    sc.precision = +body.querySelector('.s-prec').value;
    sc.frac = +body.querySelector('.s-frac').value;
    this.app.setScale(this.pagesFor(body.querySelector('.s-apply').value, body.querySelector('.s-range').value, page), sc);
  }

  pagesFor(apply, range, page) {
    const n = this.app.doc.pages.length;
    if (apply === 'all') return [...Array(n).keys()];
    if (apply === 'range') return parseRange(range, n);
    return [page];
  }

  async calibrate(page, distPts) {
    const body = h(`<div>
      <p>Enter the real-world length of the line you just drew.</p>
      <div class="fld"><span>Known length</span><div class="row"><input type="number" class="k-len" step="any" value="10" autofocus>
        <select class="k-unit">${G.UNITS.map((u) => `<option${u === 'ft' ? ' selected' : ''}>${u}</option>`).join('')}</select></div></div>
      <div class="fld"><span>or feet-inches</span><input class="k-ftin" placeholder="e.g. 12'-6 1/2&quot;"></div>
      <label class="fld"><span>Display as</span><select class="k-disp">${G.DISPLAY_UNITS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label>
      <label class="fld"><span>Apply to</span><select class="k-apply"><option value="page">This page</option><option value="all">All pages</option></select></label>
      <p class="muted">Measured on paper: ${(distPts / 72).toFixed(3)} in (${(distPts * 25.4 / 72).toFixed(1)} mm)</p></div>`);
    const unit = body.querySelector('.k-unit'), disp = body.querySelector('.k-disp');
    const syncDisp = () => { disp.value = unit.value === 'ft' || unit.value === 'in' ? 'ftin' : unit.value; };
    unit.addEventListener('change', syncDisp); syncDisp();
    const r = await this.modal('Calibrate Scale', body, [['Calibrate', 'ok', true], ['Cancel', null]]);
    if (!r) return;
    let len = +body.querySelector('.k-len').value, u = unit.value;
    const fi = body.querySelector('.k-ftin').value.trim();
    if (fi) { const ft = parseFtIn(fi); if (ft != null) { len = ft; u = 'ft'; } }
    if (!(len > 0) || !(distPts > 0)) { this.app.toast('Invalid length'); return; }
    const sc = { ptsPerUnit: distPts / len, unit: u, display: disp.value, precision: 2, frac: 16 };
    sc.label = `Calibrated (${(distPts / 72).toFixed(2)}" = ${fi || len + ' ' + u})`;
    this.app.setScale(body.querySelector('.k-apply').value === 'all' ? [...Array(this.app.doc.pages.length).keys()] : [page], sc);
  }

  // ---------------------------------------------------------------- stamps
  async stampPicker() {
    const app = this.app, t = app.tools;
    const custom = app.config.stamps || [];
    const all = [...G.STAMPS, ...custom];
    const body = h(`<div class="stamp-dlg">
      <div class="stamp-grid">${all.map((s, i) => `<button class="stamp-opt${s.text === t.stamp.text ? ' on' : ''}" data-i="${i}" style="color:${s.color};border-color:${s.color}">${esc(s.text)}${i >= G.STAMPS.length ? '<i title="Custom">★</i>' : ''}</button>`).join('')}</div>
      <hr><div class="fld"><span>Custom stamp</span><div class="row"><input class="cs-text" placeholder="Stamp text"><input type="color" class="cs-color" value="#1d4ed8"><button class="btn sm" data-a="add">Add</button></div></div>
      <label class="chk"><input type="checkbox" class="cs-sub" ${t.stampSub ? 'checked' : ''}> Include author and date</label></div>`);
    let chosen = all.findIndex((s) => s.text === t.stamp.text);
    body.querySelector('.stamp-grid').addEventListener('click', (e) => {
      const b = e.target.closest('.stamp-opt'); if (!b) return;
      chosen = +b.dataset.i;
      body.querySelectorAll('.stamp-opt').forEach((x) => x.classList.toggle('on', x === b));
    });
    body.querySelector('[data-a=add]').onclick = () => {
      const text = body.querySelector('.cs-text').value.trim().toUpperCase();
      if (!text) return;
      app.config.stamps = [...custom, { text, color: body.querySelector('.cs-color').value }];
      app.saveConfigSoon();
      body.closest('.modal-back').remove();
      this.stampPicker();
    };
    body.querySelector('.cs-text').addEventListener('keydown', (e) => e.stopPropagation());
    const r = await this.modal('Choose Stamp', body, [['Use Stamp', 'ok', true], ['Cancel', null]], { cls: 'wide' });
    if (!r) return;
    t.stampSub = body.querySelector('.cs-sub').checked;
    if (chosen >= 0) t.stamp = all[chosen];
    t.setTool('stamp');
  }

  async stampText(m) {
    const v = await this.prompt('Stamp Text', 'Text', m.text || '');
    if (v != null) { this.app.doc.update([m.id], (x) => { x.text = v; }, 'Edit stamp'); this.app.onMarkupsChanged(); }
  }

  // ---------------------------------------------------------------- pages
  async insertPages() {
    const d = this.app.doc; if (!d) return;
    const others = this.app.docs.filter((x) => x !== d.real);
    const body = h(`<div>
      <div class="tabs-row"><label><input type="radio" name="src" value="blank" checked> Blank pages</label>
        <label><input type="radio" name="src" value="file"> From file</label>
        ${others.length ? '<label><input type="radio" name="src" value="doc"> From open document</label>' : ''}</div>
      <div class="pane blank"><label class="fld"><span>Size</span><select class="b-size">${PAGE_SIZES.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
        <label class="fld"><span>Orientation</span><select class="b-or"><option value="p">Portrait</option><option value="l">Landscape</option></select></label>
        <label class="fld"><span>Count</span><input type="number" class="b-count" value="1" min="1" max="500"></label></div>
      <div class="pane file" hidden><div class="fld"><span>File</span><div class="row"><input class="f-path" placeholder="No file chosen" readonly><button class="btn sm" data-a="browse">Browse...</button></div></div>
        <label class="fld"><span>Pages</span><input class="f-pages" placeholder="All pages (or e.g. 1-3, 7)"></label></div>
      ${others.length ? `<div class="pane doc" hidden><label class="fld"><span>Document</span><select class="o-doc">${others.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select></label>
        <label class="fld"><span>Pages</span><input class="o-pages" placeholder="All pages (or e.g. 1-3, 7)"></label></div>` : ''}
      <hr><label class="fld"><span>Position</span><select class="pos"><option value="after">After current page (${esc(d.pages[d.currentPage].label)})</option><option value="before">Before current page</option><option value="start">At beginning</option><option value="end" selected>At end</option></select></label>
    </div>`);
    body.querySelectorAll('[name=src]').forEach((r) => r.addEventListener('change', () => {
      const k = body.querySelector('[name=src]:checked').value;
      body.querySelectorAll('.pane').forEach((p) => { p.hidden = !p.classList.contains(k); });
    }));
    let chosenFile = null;
    body.querySelector('[data-a=browse]').onclick = async () => {
      const picked = await files.pickFiles({ multiple: false });
      if (picked[0]) { chosenFile = picked[0].file; body.querySelector('.f-path').value = chosenFile.name; }
    };
    const r = await this.modal('Insert Pages', body, [['Insert', 'ok', true], ['Cancel', null]]);
    if (!r) return;
    const pos = body.querySelector('.pos').value;
    const at = pos === 'after' ? d.currentPage + 1 : pos === 'before' ? d.currentPage : pos === 'start' ? 0 : d.pages.length;
    const src = body.querySelector('[name=src]:checked').value;
    try {
      if (src === 'blank') {
        const k = body.querySelector('.b-size').value;
        const sz = PAGE_SIZES.find((p) => p[0] === k);
        let w = sz[2], hh = sz[3];
        if (w && body.querySelector('.b-or').value === 'l') [w, hh] = [hh, w];
        await d.pageOp({ op: 'blank', at, w, h: hh, count: +body.querySelector('.b-count').value || 1 }, 'Insert blank pages');
      } else if (src === 'file') {
        if (!chosenFile) { this.app.toast('Choose a file to insert'); return; }
        const pr = body.querySelector('.f-pages').value.trim();
        await d.pageOp({ op: 'insert_file', at, file: chosenFile, pages: pr ? parseRange(pr, 100000) : null }, 'Insert pages');
      } else {
        const o = this.app.docs.find((x) => x.id === body.querySelector('.o-doc').value);
        const pr = body.querySelector('.o-pages').value.trim();
        const payload = this.app.savePayload(o);
        await d.pageOp({ op: 'insert_doc', src: o.id, at, pages: pr ? parseRange(pr, o.pages.length) : null, markups: payload.markups, scales: payload.scales }, 'Insert pages');
      }
      this.app.afterPageOp();
    } catch (e) { this.app.error(e); }
  }

  async extractPages(pages) {
    const d = this.app.doc; if (!d) return;
    const body = h(`<div>
      <label class="fld"><span>Pages</span><input class="x-pages" value="${esc(rangeText(pages.map((p) => p + 1)))}"></label>
      <label class="chk"><input type="checkbox" class="x-mk" checked> Include markups</label>
      <label class="chk"><input type="checkbox" class="x-flat"> Flatten markups</label>
      <label class="chk"><input type="checkbox" class="x-del"> Delete pages after extracting</label>
      <label class="fld"><span>Output</span><select class="x-out"><option value="tab">Open as new document</option><option value="file">Save to file...</option></select></label></div>`);
    const r = await this.modal('Extract Pages', body, [['Extract', 'ok', true], ['Cancel', null]]);
    if (!r) return;
    const sel = parseRange(body.querySelector('.x-pages').value, d.pages.length);
    if (!sel.length) return;
    const payload = this.app.savePayload(d);
    const req = { pages: sel, markups: body.querySelector('.x-mk').checked ? payload.markups : [], scales: payload.scales, flatten: body.querySelector('.x-flat').checked, name: d.name.replace(/\.pdf$/i, '') + ' (extract).pdf' };
    try {
      if (body.querySelector('.x-out').value === 'file') {
        const bytes = await api.post(`doc/${d.id}/extract`, { ...req, asBytes: true });
        const res = await files.saveData(bytes, req.name);
        if (!res) return;
        this.app.toast((res.downloaded ? 'Downloaded ' : 'Saved ') + res.name);
      } else {
        const info = await api.post(`doc/${d.id}/extract`, req);
        this.app.addDoc(info);
      }
      if (body.querySelector('.x-del').checked) { await this.app.pageOps.remove(sel, true); }
    } catch (e) { this.app.error(e); }
  }

  async splitDocument() {
    const d = this.app.doc; if (!d) return;
    const n = d.pages.length;
    const top = d.outline.filter((b) => b.level === 0 && b.page != null);
    const body = h(`<div>
      <div class="tabs-row" style="flex-direction:column;gap:8px">
        <label><input type="radio" name="sm" value="each" checked> Every page as its own file (${n} files)</label>
        <label><input type="radio" name="sm" value="n"> Every <input type="number" class="sp-n" value="2" min="1" max="${n}" style="width:64px"> pages</label>
        <label><input type="radio" name="sm" value="ranges"> Page ranges: <input class="sp-r" placeholder="1-3; 4-10; 11-${n}" style="width:180px"></label>
        ${top.length ? `<label><input type="radio" name="sm" value="bm"> At top-level bookmarks (${top.length} files, named after bookmarks)</label>` : ''}
      </div>
      <label class="chk"><input type="checkbox" class="sp-mk" checked> Include markups</label>
      <label class="chk"><input type="checkbox" class="sp-flat"> Flatten markups</label>
      <p class="muted">Files are named ${esc(d.name.replace(/\.pdf$/i, ''))}_1.pdf, _2.pdf ... ${files.canSaveInPlace ? 'Next you choose the folder to save them in.' : 'They will be downloaded.'}</p></div>`);
    body.querySelectorAll('.sp-n, .sp-r').forEach((i) => i.addEventListener('focus', () => { i.closest('label').querySelector('input[type=radio]').checked = true; }));
    const r = await this.modal('Split Document', body, [['Split...', 'ok', true], ['Cancel', null]]);
    if (!r) return;
    const mode = body.querySelector('[name=sm]:checked').value;
    let groups = [], names = [];
    if (mode === 'each') groups = [...Array(n).keys()].map((i) => [i]);
    else if (mode === 'n') { const k = Math.max(1, +body.querySelector('.sp-n').value || 1); for (let i = 0; i < n; i += k) groups.push([...Array(Math.min(k, n - i)).keys()].map((j) => i + j)); }
    else if (mode === 'ranges') groups = body.querySelector('.sp-r').value.split(';').map((p) => parseRange(p, n)).filter((g) => g.length);
    else {
      const starts = [...new Set(top.map((b) => b.page))].sort((a, b) => a - b);
      if (starts[0] !== 0) starts.unshift(0);
      starts.forEach((s, k) => { const e = k + 1 < starts.length ? starts[k + 1] : n; groups.push([...Array(e - s).keys()].map((j) => s + j)); names.push(top.find((b) => b.page === s)?.title || ''); });
    }
    if (!groups.length) { this.app.toast('No pages selected'); return; }
    const dir = await files.pickDirectory();
    if (dir === false) return;          // cancelled
    const stem = d.name.replace(/\.pdf$/i, '');
    const p = this.app.savePayload(d);
    this.app.busy(true, 'Splitting...');
    try {
      const res = await api.post(`doc/${d.id}/split`, { stem, groups, names, markups: p.markups, scales: p.scales, withMarkups: body.querySelector('.sp-mk').checked, flatten: body.querySelector('.sp-flat').checked });
      if (dir) { for (const f of res.files) await files.writeToDir(dir, f.name, f.bytes); this.app.toast(`Saved ${res.files.length} files to ${dir.name}`, 4000); }
      else { for (const f of res.files) { files.download(new Blob([f.bytes], { type: 'application/pdf' }), f.name); await new Promise((r) => setTimeout(r, 250)); } this.app.toast(`Downloaded ${res.files.length} files`, 4000); }
    } catch (e) { this.app.error(e); } finally { this.app.busy(false); }
  }

  async newDocument() {
    const body = h(`<div><label class="fld"><span>Size</span><select class="b-size">${PAGE_SIZES.slice(1).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
      <label class="fld"><span>Orientation</span><select class="b-or"><option value="p">Portrait</option><option value="l">Landscape</option></select></label>
      <label class="fld"><span>Pages</span><input type="number" class="b-count" value="1" min="1" max="500"></label></div>`);
    const r = await this.modal('New Document', body, [['Create', 'ok', true], ['Cancel', null]]);
    if (!r) return;
    const sz = PAGE_SIZES.find((p) => p[0] === body.querySelector('.b-size').value);
    let w = sz[2], hh = sz[3];
    if (body.querySelector('.b-or').value === 'l') [w, hh] = [hh, w];
    const info = await api.post('new', { w, h: hh, pages: +body.querySelector('.b-count').value || 1 });
    this.app.addDoc(info);
  }

  // ---------------------------------------------------------------- print
  async print() {
    const d = this.app.doc; if (!d) return;
    const body = h(`<div>
      <label class="fld"><span>Pages</span><select class="p-which"><option value="all">All pages</option><option value="cur">Current page (${esc(d.pages[d.currentPage].label)})</option><option value="range">Range...</option></select></label>
      <label class="fld p-range-row" hidden><span>Range</span><input class="p-range" placeholder="e.g. 1-3, 5"></label>
      <p class="muted">Markups are printed as they appear on screen. Printer, copies, paper size and duplex are chosen in your browser's print window.</p></div>`);
    body.querySelector('.p-which').addEventListener('change', (e) => { body.querySelector('.p-range-row').hidden = e.target.value !== 'range'; });
    const r = await this.modal('Print', body, [['Print...', 'ok', true], ['Open as PDF in new tab', 'tab'], ['Cancel', null]]);
    if (!r) return;
    const which = body.querySelector('.p-which').value;
    const pages = which === 'all' ? null : which === 'cur' ? [d.currentPage] : parseRange(body.querySelector('.p-range').value, d.pages.length);
    this.app.busy(true, 'Preparing print...');
    try {
      const bytes = await api.post(`doc/${d.id}/print`, { ...this.app.savePayload(d), pages });
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      if (r === 'tab') { window.open(url, '_blank'); return; }
      const fr = document.createElement('iframe');
      fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
      fr.src = url;
      document.body.appendChild(fr);
      fr.onload = () => {
        setTimeout(() => {
          try { fr.contentWindow.focus(); fr.contentWindow.print(); }
          catch (e) { window.open(url, '_blank'); }
          setTimeout(() => fr.remove(), 60000);
        }, 300);
      };
    } catch (e) { this.app.error(e); } finally { this.app.busy(false); }
  }

  // ---------------------------------------------------------------- compare
  async compare() {
    const docs = this.app.docs;
    if (!docs.length) return;
    const cur = this.app.doc.real;
    const other = (this.app.split && this.app.panes.find((p) => p !== this.app.pane)?.doc?.real) || docs.find((x) => x !== cur) || cur;
    const opts = (sel) => docs.map((o) => `<option value="${o.id}"${o === sel ? ' selected' : ''}>${esc(o.name)}</option>`).join('');
    const body = h(`<div class="cmp-dlg">
      <p class="muted">Compare two revisions of a drawing. Choose the older sheet as A and the newer one as B.</p>
      <div class="grid2"><div><b>A (old)</b><label class="fld"><span>Document</span><select class="c-a">${opts(other)}</select></label><label class="fld"><span>Page</span><input type="number" class="c-pa" value="1" min="1"></label></div>
      <div><b>B (new)</b><label class="fld"><span>Document</span><select class="c-b">${opts(cur)}</select></label><label class="fld"><span>Page</span><input type="number" class="c-pb" value="${cur.currentPage + 1}" min="1"></label></div></div>
      <div class="tabs-row"><label><input type="radio" name="cm" value="diff" checked> Cloud the differences on B</label><label><input type="radio" name="cm" value="overlay"> Overlay A (red) and B (blue)</label></div>
      <label class="fld"><span>Sensitivity</span><input type="range" class="c-sens" min="0" max="1" step="0.05" value="0.5"></label></div>`);
    const r = await this.modal('Compare Documents', body, [['Compare', 'ok', true], ['Cancel', null]], { cls: 'wide' });
    if (!r) return;
    const a = body.querySelector('.c-a').value, b = body.querySelector('.c-b').value;
    const pa = +body.querySelector('.c-pa').value - 1, pb = +body.querySelector('.c-pb').value - 1;
    const mode = body.querySelector('[name=cm]:checked').value;
    this.app.busy(true, 'Comparing...');
    try {
      if (mode === 'overlay') {
        const info = await api.post('compare/overlay', { a, pa, b, pb });
        this.app.addDoc(info);
      } else {
        const res = await api.post('compare/diff', { a, pa, b, pb, sensitivity: +body.querySelector('.c-sens').value });
        const bd = this.app.docs.find((x) => x.id === b);
        const pi = bd.pages[pb];
        const list = res.boxes.map(([x, y, w, hh]) => {
          const rect = G.dispRectToUser(pi, 1, [x, y, x + w, y + hh]);
          const m = this.app.tools.newMarkup('rect', pb, { rect });
          m.style = { ...m.style, cloud: 1, cloudSize: 10, color: '#e0201b', width: 1.25 };
          m.subject = 'Compare Difference';
          m.comment = 'Change detected';
          return m;
        });
        this.app.switchTo(bd);
        if (list.length) bd.addMany(list, 'Compare differences');
        this.app.viewer.goToPage(pb);
        this.app.onMarkupsChanged();
        this.app.toast(list.length ? `${list.length} difference${list.length === 1 ? '' : 's'} clouded on page ${pb + 1}` : 'No differences found');
      }
    } catch (e) { this.app.error(e); } finally { this.app.busy(false); }
  }

  // ---------------------------------------------------------------- misc
  async preferences() {
    const c = this.app.config;
    const body = h(`<div>
      <label class="fld"><span>Author name</span><input class="pr-author" value="${esc(c.author || '')}"></label>
      <label class="chk"><input type="checkbox" class="pr-reuse" ${this.app.tools.reuse ? 'checked' : ''}> Keep drawing tools active after use</label>
      <label class="chk"><input type="checkbox" class="pr-snap" ${this.app.tools.snap ? 'checked' : ''}> Snap to markup points</label>
      <label class="chk"><input type="checkbox" class="pr-ml" ${c.prefs.showList !== false ? 'checked' : ''}> Show markups list on start</label>
      <label class="fld"><span>Theme</span><select class="pr-theme"><option value="dark">Dark</option><option value="light"${c.prefs.theme === 'light' ? ' selected' : ''}>Light</option></select></label>
      <hr><button class="btn sm" data-a="resetstyles">Reset all tool styles to defaults</button></div>`);
    body.querySelector('[data-a=resetstyles]').onclick = () => {
      c.prefs.styles = {};
      for (const t of Object.keys(G.DEFAULT_STYLES)) this.app.tools.styles[t] = { ...G.DEFAULT_STYLES[t] };
      this.app.toast('Tool styles reset');
    };
    const r = await this.modal('Preferences', body, [['Save', 'ok', true], ['Cancel', null]]);
    if (!r) return;
    c.author = body.querySelector('.pr-author').value.trim();
    this.app.tools.reuse = c.prefs.reuse = body.querySelector('.pr-reuse').checked;
    this.app.tools.snap = c.prefs.snap = body.querySelector('.pr-snap').checked;
    c.prefs.showList = body.querySelector('.pr-ml').checked;
    c.prefs.theme = body.querySelector('.pr-theme').value;
    document.documentElement.dataset.theme = c.prefs.theme;
    this.app.saveConfigSoon();
    this.app.status.update();
  }

  shortcuts() {
    const rows = [
      ['Open / Save / Save As', 'Ctrl+O / Ctrl+S / Ctrl+Shift+S'], ['Close tab', 'Ctrl+W'], ['Print', 'Ctrl+P'], ['Find text', 'Ctrl+F'],
      ['Undo / Redo', 'Ctrl+Z / Ctrl+Y'], ['Copy / Cut / Paste / Duplicate', 'Ctrl+C / Ctrl+X / Ctrl+V / Ctrl+D'], ['Select all on page', 'Ctrl+A'],
      ['Delete markup', 'Delete'], ['Nudge', 'Arrow keys (Shift = 10x)'], ['Zoom', 'Ctrl+wheel, Ctrl+= / Ctrl+-'], ['Fit page / width', 'Ctrl+0 / Ctrl+2'],
      ['Pan', 'Hold Space, or middle mouse'], ['Next / previous page', 'PgDn / PgUp'], ['Finish polyline / polygon', 'Double-click or Enter'],
      ['Remove last vertex', 'Backspace while drawing'], ['Constrain angle / square', 'Hold Shift'], ['Bypass snap', 'Hold Alt'], ['Duplicate by dragging', 'Alt+drag'],
      ['Markups list', 'Ctrl+L'], ['Toggle side / properties panels', 'F4 / F3'],
    ];
    const tools = this.app.toolList.map(([id, label, key]) => [label, key]);
    this.message('Keyboard Shortcuts', `<div class="grid2 sc"><table>${rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td><kbd>${esc(b)}</kbd></td></tr>`).join('')}</table>
      <table>${tools.map(([a, b]) => `<tr><td>${esc(a)}</td><td><kbd>${esc(b)}</kbd></td></tr>`).join('')}</table></div>`).then(() => {});
    this.root.lastElementChild?.querySelector('.modal')?.classList.add('wide');
  }

  about() {
    this.message('About FreePDF', `<div class="about">${logo('big')}<h2>FreePDF ${esc(this.app.version)}</h2>
      <p>PDF markup, measurement and page tools in your browser. Files never leave this computer: everything runs inside the page, with no account or cloud service.</p>
      <p class="muted">Rendering by pdf.js (Mozilla), PDF editing by pdf-lib. Both are open source; their licenses are in vendor/.</p></div>`);
  }
}

export function parseRange(s, n) {
  const out = [];
  for (const part of String(s || '').split(/[,;\s]+/)) {
    if (!part) continue;
    const m = part.match(/^(\d+)?\s*-\s*(\d+)?$/);
    if (m) {
      const a = m[1] ? +m[1] : 1, b = m[2] ? +m[2] : n;
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (i >= 1 && i <= n) out.push(i - 1);
    } else if (/^\d+$/.test(part)) { const i = +part; if (i >= 1 && i <= n) out.push(i - 1); }
  }
  return [...new Set(out)].sort((a, b) => a - b);
}
export function rangeText(nums) {
  const out = [];
  let i = 0;
  nums = [...nums].sort((a, b) => a - b);
  while (i < nums.length) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    out.push(i === j ? `${nums[i]}` : `${nums[i]}-${nums[j]}`);
    i = j + 1;
  }
  return out.join(', ');
}
export function parseFtIn(s) {
  // 12'-6 1/2"  |  12' 6"  |  6"  |  12.5'
  const m = s.replace(/\s+/g, ' ').trim().match(/^(?:(-?\d+(?:\.\d+)?)\s*')?\s*-?\s*(?:(\d+(?:\.\d+)?)?(?:\s*(\d+)\/(\d+))?\s*"?)?$/);
  if (!m) return null;
  const ft = m[1] ? +m[1] : 0;
  const inch = (m[2] ? +m[2] : 0) + (m[3] && m[4] ? +m[3] / +m[4] : 0);
  const v = ft + inch / 12;
  return v > 0 ? v : null;
}
