// Menu bar and context menus.
import * as G from './geom.js';
import { icon, logo } from './icons.js';
import { esc, STATUSES } from './panels.js';

export class Menus {
  constructor(app, bar) {
    this.app = app;
    this.bar = bar;
    this.open = null;
    this.ctx = document.getElementById('ctxmenu');
    document.addEventListener('mousedown', (e) => {
      if (!e.target.closest('.menu-pop') && !e.target.closest('.mb-item') && !e.target.closest('.brand') && !e.target.closest('.rail-logo')) this.closeAll();
    });
    window.addEventListener('blur', () => this.closeAll());
    this.renderBar();
  }

  defs() {
    const a = this.app, d = a.doc, has = !!d;
    const sel = has ? d.selection.size : 0;
    const recent = (a.recentFiles || []).slice(0, 10);
    const tool = (id) => {
      const t = a.toolList.find((x) => x[0] === id);
      return { label: t[1], key: t[2], icon: id, fn: () => a.tools.setTool(id), disabled: !has, checked: a.tools.active === id };
    };
    return {
      File: [
        { label: 'New Document...', fn: () => a.dialogs.newDocument(), key: 'Ctrl+N' },
        { label: 'Open...', fn: () => a.openDialog(), key: 'Ctrl+O', icon: 'open' },
        { label: 'Open Recent', sub: recent.length ? recent.map((r) => ({ label: r.label, hint: new Date(r.time).toLocaleString(), fn: () => a.openRecent(r) })) : [{ label: '(none)', disabled: true }] },
        { label: 'Combine Files into New PDF...', fn: () => a.combineDialog(), icon: 'combine' },
        { sep: true },
        { label: 'Save', fn: () => a.save(d), key: 'Ctrl+S', disabled: !has, icon: 'save' },
        { label: 'Save As...', fn: () => a.saveAs(d), key: 'Ctrl+Shift+S', disabled: !has },
        { label: 'Save Flattened Copy...', fn: () => a.saveAs(d, { flatten: true, copy: true }), disabled: !has },
        { label: 'Export', disabled: !has, sub: [
          { label: 'Current Page as PNG...', fn: () => a.exportPageImage() },
          { label: 'Markups Summary (CSV)...', fn: () => a.list.exportCsv() },
          { label: 'Page Text (TXT)...', fn: () => a.exportPageText() },
        ] },
        { sep: true },
        { label: 'Print...', fn: () => a.dialogs.print(), key: 'Ctrl+P', disabled: !has, icon: 'print' },
        { sep: true },
        { label: 'Close', fn: () => a.closeDoc(d), key: 'Ctrl+W', disabled: !has },
        { label: 'Close All', fn: () => a.closeAll(), disabled: !has },
        { sep: true },
        { label: 'Preferences...', fn: () => a.dialogs.preferences() },
        { label: 'Close All and Exit', fn: () => a.quit() },
      ],
      Edit: [
        { label: 'Undo', fn: () => a.undo(), key: 'Ctrl+Z', disabled: !has || !d.canUndo(), icon: 'undo' },
        { label: 'Redo', fn: () => a.redo(), key: 'Ctrl+Y', disabled: !has || !d.canRedo(), icon: 'redo' },
        { sep: true },
        { label: 'Cut', fn: () => a.cut(), key: 'Ctrl+X', disabled: !sel },
        { label: 'Copy', fn: () => a.copy(), key: 'Ctrl+C', disabled: !sel && !a.viewer.textSel },
        { label: 'Paste', fn: () => a.paste(), key: 'Ctrl+V', disabled: !has || !a.clip },
        { label: 'Duplicate', fn: () => a.duplicate(), key: 'Ctrl+D', disabled: !sel },
        { label: 'Delete', fn: () => a.deleteSelection(), key: 'Del', disabled: !sel },
        { sep: true },
        { label: 'Select All on Page', fn: () => a.selectAll(false), key: 'Ctrl+A', disabled: !has },
        { label: 'Select All Markups', fn: () => a.selectAll(true), key: 'Ctrl+Shift+A', disabled: !has },
        { label: 'Deselect', fn: () => { d.selection.clear(); a.onSelection(); }, key: 'Esc', disabled: !sel },
        { sep: true },
        { label: 'Find...', fn: () => a.sidebar.focusSearch(), key: 'Ctrl+F', disabled: !has, icon: 'search' },
      ],
      View: [
        { label: 'Zoom In', fn: () => a.zoomStep(1), key: 'Ctrl+=', disabled: !has, icon: 'zoomin' },
        { label: 'Zoom Out', fn: () => a.zoomStep(-1), key: 'Ctrl+-', disabled: !has, icon: 'zoomout' },
        { label: 'Actual Size', fn: () => a.viewer.zoomTo(1), key: 'Ctrl+1', disabled: !has },
        { label: 'Fit Page', fn: () => a.viewer.fitPage(), key: 'Ctrl+0', disabled: !has, icon: 'fitpage' },
        { label: 'Fit Width', fn: () => a.viewer.fitWidth(), key: 'Ctrl+2', disabled: !has, icon: 'fitwidth' },
        { sep: true },
        { label: 'Split Vertical (side by side)', fn: () => a.setSplit('v'), checked: a.split === 'v', disabled: !has, icon: 'splitv', key: 'Ctrl+\\' },
        { label: 'Split Horizontal (top / bottom)', fn: () => a.setSplit('h'), checked: a.split === 'h', disabled: !has, icon: 'splith' },
        { label: 'Single View', fn: () => a.setSplit(null), checked: !a.split, disabled: !a.split },
        { label: 'Sync Split Panes', fn: () => a.toggleSync(), checked: a.syncPanes, disabled: !a.split },
        { sep: true },
        { label: 'Continuous Pages', fn: () => a.viewer.setMode('continuous'), checked: a.viewer.mode === 'continuous', disabled: !has },
        { label: 'Single Page', fn: () => a.viewer.setMode('single'), checked: a.viewer.mode === 'single', disabled: !has },
        { sep: true },
        { label: 'Side Panel', fn: () => a.togglePanel('left'), key: 'F4', checked: !a.sidebar.el.classList.contains('collapsed') },
        { label: 'Properties Panel', fn: () => a.togglePanel('right'), key: 'F3', checked: a.layoutState.right !== false },
        { label: 'Markups List', fn: () => a.togglePanel('bottom'), key: 'Ctrl+L', checked: a.layoutState.bottom !== false },
        { sep: true },
        { label: 'Pages', fn: () => a.sidebar.show('thumbs') }, { label: 'Bookmarks', fn: () => a.sidebar.show('bookmarks') },
        { label: 'Search', fn: () => a.sidebar.show('search') }, { label: 'Tool Chest', fn: () => a.sidebar.show('toolchest') },
        { label: 'Measurements', fn: () => a.sidebar.show('scale') },
        { sep: true },
        { label: 'Dark Theme', fn: () => a.setTheme('dark'), checked: document.documentElement.dataset.theme !== 'light' },
        { label: 'Light Theme', fn: () => a.setTheme('light'), checked: document.documentElement.dataset.theme === 'light' },
      ],
      Document: [
        { label: 'Insert Pages...', fn: () => a.dialogs.insertPages(), disabled: !has, icon: 'insert' },
        { label: 'Extract Pages...', fn: () => a.dialogs.extractPages(a.sidebar.selectedPages()), disabled: !has, icon: 'extract' },
        { label: 'Delete Pages', fn: () => a.pageOps.remove(a.sidebar.selectedPages()), disabled: !has || d.pages.length < 2, icon: 'trash' },
        { label: 'Rotate Pages Right', fn: () => a.pageOps.rotate(a.sidebar.selectedPages(), 90), disabled: !has, icon: 'rotate', key: 'Ctrl+Shift+=' },
        { label: 'Rotate Pages Left', fn: () => a.pageOps.rotate(a.sidebar.selectedPages(), -90), disabled: !has, icon: 'rotateccw', key: 'Ctrl+Shift+-' },
        { label: 'Reverse Page Order', fn: () => a.pageOps.reverse(), disabled: !has },
        { label: 'Split Document into Files...', fn: () => a.dialogs.splitDocument(), disabled: !has || d.pages.length < 2, icon: 'split' },
        { sep: true },
        { label: 'Compare Documents...', fn: () => a.dialogs.compare(), disabled: !has, icon: 'compare' },
        { sep: true },
        { label: 'Add Bookmark for This Page', fn: () => { a.sidebar.show('bookmarks'); a.sidebar.actions.querySelector('[data-a=add]')?.click(); }, disabled: !has, icon: 'bookmarks' },
        { label: 'Flatten All Markups', fn: () => a.flattenAll(), disabled: !has },
      ],
      Markup: [
        tool('textbox'), tool('callout'), tool('note'), { sep: true },
        tool('highlight'), tool('underline'), tool('strikeout'), { sep: true },
        tool('pen'), tool('highlighter'), tool('eraser'), { sep: true },
        tool('line'), tool('arrow'), tool('polyline'), tool('rect'), tool('ellipse'), tool('polygon'), tool('cloud'), { sep: true },
        { label: 'Stamp...', fn: () => a.dialogs.stampPicker(), disabled: !has, icon: 'stamp' }, tool('image'), tool('snapshot'),
        { sep: true },
        { label: 'Set Status', disabled: !sel, sub: STATUSES.map((s) => ({ label: s || 'None', fn: () => a.setStatus([...d.selection], s) })) },
        { label: 'Lock / Unlock', fn: () => a.toggleLock(), disabled: !sel },
        { label: 'Bring to Front', fn: () => { d.reorder([...d.selection], true); a.onMarkupsChanged(); }, disabled: !sel },
        { label: 'Send to Back', fn: () => { d.reorder([...d.selection], false); a.onMarkupsChanged(); }, disabled: !sel },
        { label: 'Add to Tool Chest', fn: () => a.addSelectionToToolChest(), disabled: !sel },
      ],
      Measure: [
        tool('calibrate'), { label: 'Set Scale...', fn: () => a.dialogs.scale(d.currentPage), disabled: !has, icon: 'scale' }, { sep: true },
        tool('m_length'), tool('m_polylength'), tool('m_area'), tool('m_rect'), tool('m_perimeter'), tool('m_angle'), tool('m_count'),
      ],
      Help: [
        { label: 'Keyboard Shortcuts', fn: () => a.dialogs.shortcuts(), key: 'F1' },
        { label: 'About FreePDF', fn: () => a.dialogs.about() },
      ],
    };
  }

  renderBar() {
    this.bar.innerHTML = `<button class="brand" data-m="__app" title="FreePDF menu">${logo()}<b>FreePDF</b></button>` +
      Object.keys(this.defs()).map((k) => `<button class="mb-item" data-m="${k}">${k}</button>`).join('');
    this.bar.querySelector('.brand').addEventListener('mousedown', (e) => { e.preventDefault(); this.appMenu(e.currentTarget); });
    this.bar.querySelectorAll('.mb-item').forEach((b) => {
      b.addEventListener('mousedown', (e) => { e.preventDefault(); this.open === b.dataset.m ? this.closeAll() : this.openMenu(b); });
      b.addEventListener('mouseenter', () => { if (this.open && this.open !== b.dataset.m) this.openMenu(b); });
    });
  }

  openMenu(btn) {
    this.closeAll();
    const items = this.defs()[btn.dataset.m];
    const r = btn.getBoundingClientRect();
    this.open = btn.dataset.m;
    btn.classList.add('on');
    this.pop(items, r.left, r.bottom, 'bar');
  }

  pop(items, x, y, kind = 'ctx', parent = null) {
    const el = document.createElement('div');
    el.className = 'menu-pop';
    el.dataset.kind = kind;
    for (const it of items) {
      if (!it) continue;
      if (it.sep) { el.insertAdjacentHTML('beforeend', '<div class="m-sep"></div>'); continue; }
      const row = document.createElement('div');
      row.className = 'm-item' + (it.disabled ? ' dis' : '') + (it.sub ? ' has-sub' : '');
      row.innerHTML = `<span class="m-ic">${it.checked ? icon('check') : it.icon ? icon(it.icon) : ''}</span><span class="m-l" title="${esc(it.hint || '')}">${esc(it.label)}</span><span class="m-k">${esc(it.key || '')}</span>${it.sub ? '<span class="m-arrow">›</span>' : ''}`;
      if (it.sub && !it.disabled) {
        row.addEventListener('mouseenter', () => {
          el.querySelectorAll(':scope > .m-item.subopen').forEach((x) => x.classList.remove('subopen'));
          document.querySelectorAll('.menu-pop').forEach((p) => { if (p._parent === el) p.remove(); });
          row.classList.add('subopen');
          const rr = row.getBoundingClientRect();
          this.pop(it.sub, rr.right - 2, rr.top - 4, kind, el);
        });
      } else {
        row.addEventListener('mouseenter', () => {
          document.querySelectorAll('.menu-pop').forEach((p) => { if (p._parent === el) p.remove(); });
        });
        row.addEventListener('mouseup', (e) => {
          if (it.disabled || it.sub) return;
          e.stopPropagation();
          this.closeAll();
          try { const r = it.fn && it.fn(); if (r && r.catch) r.catch((err) => this.app.error(err)); } catch (err) { this.app.error(err); }
        });
      }
      el.appendChild(row);
    }
    el._parent = parent;
    document.body.appendChild(el);
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    if (x + r.width > vw - 4) x = parent ? parent.getBoundingClientRect().left - r.width + 2 : vw - r.width - 4;
    if (y + r.height > vh - 4) y = Math.max(4, vh - r.height - 4);
    el.style.left = x + 'px'; el.style.top = y + 'px';
    return el;
  }

  show(x, y, items) { this.closeAll(); this.pop(items, x, y, 'ctx'); }

  closeAll() {
    document.querySelectorAll('.menu-pop').forEach((p) => p.remove());
    document.querySelectorAll('.mb-item.on, .brand.on, .rail-logo.on').forEach((b) => b.classList.remove('on'));
    this.open = null;
  }

  // App menu shown from the logo buttons (menu bar and left rail)
  appMenu(anchor) {
    const wasOpen = anchor.classList.contains('on');
    this.closeAll();
    if (wasOpen) return;
    const a = this.app, d = this.defs();
    const r = anchor.getBoundingClientRect();
    const vertical = anchor.closest('.side-tabs');
    anchor.classList.add('on');
    this.open = '__app';
    this.pop([
      ...d.File.slice(0, 7), { sep: true },
      { label: 'Print...', fn: () => a.dialogs.print(), key: 'Ctrl+P', disabled: !a.doc, icon: 'print' },
      { label: 'Preferences...', fn: () => a.dialogs.preferences() },
      { label: 'Keyboard Shortcuts', fn: () => a.dialogs.shortcuts(), key: 'F1' },
      { label: 'About FreePDF', fn: () => a.dialogs.about() },
      { sep: true },
      { label: 'Close All and Exit', fn: () => a.quit() },
    ], vertical ? r.right + 4 : r.left, vertical ? r.top : r.bottom, 'bar');
  }

  markupMenu(x, y, ids, p = null) {
    const a = this.app, d = a.doc;
    if (!ids.length) {
      this.show(x, y, [
        { label: 'Paste', fn: () => a.paste(p), disabled: !a.clip, key: 'Ctrl+V' },
        { label: 'Select All on Page', fn: () => a.selectAll(false), key: 'Ctrl+A' },
        { sep: true },
        { label: 'Set Scale...', fn: () => a.dialogs.scale(p ? p.page : d.currentPage), icon: 'scale' },
        { label: 'Rotate Page Right', fn: () => a.pageOps.rotate([p ? p.page : d.currentPage], 90), icon: 'rotate' },
        { label: 'Rotate Page Left', fn: () => a.pageOps.rotate([p ? p.page : d.currentPage], -90), icon: 'rotateccw' },
        { label: 'Add Note Here', fn: () => { a.tools.setTool('note'); } },
      ]);
      return;
    }
    const ms = ids.map((id) => d.byId(id)).filter(Boolean);
    const m = ms[0];
    const locked = ms.every((x) => x.locked);
    this.show(x, y, [
      ...(ms.length === 1 && (m.type === 'textbox' || m.type === 'callout') ? [{ label: 'Edit Text', fn: () => a.tools.startTextEdit(m) }] : []),
      { label: 'Properties / Comment', fn: () => a.props.focusComment(), icon: 'props' },
      { label: 'Set Status', sub: STATUSES.map((s) => ({ label: s || 'None', fn: () => a.setStatus(ids, s), checked: ms.every((x) => (x.status || '') === s) })) },
      { sep: true },
      { label: 'Cut', fn: () => a.cut(), key: 'Ctrl+X' },
      { label: 'Copy', fn: () => a.copy(), key: 'Ctrl+C' },
      { label: 'Duplicate', fn: () => a.duplicate(), key: 'Ctrl+D' },
      { label: 'Delete', fn: () => a.deleteSelection(), key: 'Del', icon: 'trash' },
      { sep: true },
      { label: locked ? 'Unlock' : 'Lock', fn: () => a.toggleLock(), icon: 'lock' },
      { label: 'Bring to Front', fn: () => { d.reorder(ids, true); a.onMarkupsChanged(); } },
      { label: 'Send to Back', fn: () => { d.reorder(ids, false); a.onMarkupsChanged(); } },
      { sep: true },
      { label: 'Add to Tool Chest', fn: () => a.addSelectionToToolChest(), icon: 'toolchest' },
      { label: 'Set as Default Style', fn: () => { a.tools.setToolStyle(m.type, { ...m.style }); a.toast('Default style updated'); } },
      { label: 'Zoom to Markup', fn: () => a.viewer.showRect(m.page, G.geomBounds(m), true), icon: 'zoom' },
    ]);
  }

  pageMenu(x, y, pages) {
    const a = this.app;
    const n = pages.length;
    this.show(x, y, [
      { label: `Go to Page`, fn: () => a.viewer.goToPage(pages[0]), disabled: n !== 1 },
      { sep: true },
      { label: `Rotate ${n > 1 ? n + ' Pages' : 'Page'} Right`, fn: () => a.pageOps.rotate(pages, 90), icon: 'rotate' },
      { label: `Rotate ${n > 1 ? n + ' Pages' : 'Page'} Left`, fn: () => a.pageOps.rotate(pages, -90), icon: 'rotateccw' },
      { label: 'Insert Pages...', fn: () => a.dialogs.insertPages(), icon: 'insert' },
      { label: `Extract ${n > 1 ? n + ' Pages' : 'Page'}...`, fn: () => a.dialogs.extractPages(pages), icon: 'extract' },
      { label: `Delete ${n > 1 ? n + ' Pages' : 'Page'}`, fn: () => a.pageOps.remove(pages), icon: 'trash', disabled: n >= a.doc.pages.length },
      { sep: true },
      { label: 'Set Scale...', fn: () => a.dialogs.scale(pages[0]), icon: 'scale' },
    ]);
  }

  textSelMenu(x, y) {
    const a = this.app;
    this.show(x, y, [
      { label: 'Copy Text', fn: () => a.copy(), key: 'Ctrl+C' },
      { sep: true },
      { label: 'Highlight', fn: () => a.markupFromTextSel('highlight'), icon: 'highlight' },
      { label: 'Underline', fn: () => a.markupFromTextSel('underline'), icon: 'underline' },
      { label: 'Strikeout', fn: () => a.markupFromTextSel('strikeout'), icon: 'strikeout' },
    ]);
  }
}
