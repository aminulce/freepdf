// Files in the browser: File System Access API where available (Chrome, Edge,
// Brave, Opera: open, save in place, recent files), plain upload/download elsewhere.
export const canSaveInPlace = 'showSaveFilePicker' in window;

const PDF_TYPES = [{ description: 'PDF documents', accept: { 'application/pdf': ['.pdf'] } }];
const OPEN_TYPES = [{ description: 'PDF and images', accept: { 'application/pdf': ['.pdf'], 'image/*': ['.png', '.jpg', '.jpeg', '.tif', '.tiff', '.bmp', '.gif', '.webp'] } }];

// Returns [{file, handle}] (handle is null without the File System Access API)
export async function pickFiles({ multiple = true, images = true, accept = null } = {}) {
  if ('showOpenFilePicker' in window && !accept) {
    try {
      const hs = await window.showOpenFilePicker({ multiple, types: images ? OPEN_TYPES : PDF_TYPES, excludeAcceptAllOption: false });
      return Promise.all(hs.map(async (h) => ({ file: await h.getFile(), handle: h })));
    } catch (e) { if (e.name === 'AbortError') return []; }
  }
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.multiple = multiple;
    inp.accept = accept || (images ? '.pdf,application/pdf,image/*' : '.pdf,application/pdf');
    inp.onchange = () => resolve([...inp.files].map((file) => ({ file, handle: null })));
    inp.addEventListener('cancel', () => resolve([]));
    inp.click();
  });
}

function mimeFor(name) {
  const ext = name.split('.').pop().toLowerCase();
  return { pdf: 'application/pdf', png: 'image/png', csv: 'text/csv', txt: 'text/plain' }[ext] || 'application/octet-stream';
}

export async function writeHandle(handle, data) {
  if (handle.queryPermission && (await handle.queryPermission({ mode: 'readwrite' })) !== 'granted') {
    if ((await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('Permission to write the file was denied');
  }
  const w = await handle.createWritable();
  await w.write(data);
  await w.close();
}

// Save data. Returns {handle, name, downloaded} or null when cancelled.
export async function saveData(data, suggestedName, { handle = null, forcePicker = false } = {}) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mimeFor(suggestedName) });
  if (handle && !forcePicker && handle.createWritable) {
    await writeHandle(handle, blob);
    return { handle, name: handle.name };
  }
  if (canSaveInPlace) {
    const ext = suggestedName.split('.').pop().toLowerCase();
    const types = ext === 'pdf' ? PDF_TYPES : [{ description: ext.toUpperCase() + ' file', accept: { [mimeFor(suggestedName)]: ['.' + ext] } }];
    try {
      const h = await window.showSaveFilePicker({ suggestedName, types });
      await writeHandle(h, blob);
      return { handle: h, name: h.name };
    } catch (e) {
      if (e.name === 'AbortError') return null;
      if (e.name !== 'SecurityError' && e.name !== 'TypeError') throw e;
    }
  }
  download(blob, suggestedName);
  return { handle: null, name: suggestedName, downloaded: true };
}

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

export async function pickDirectory() {
  if (!('showDirectoryPicker' in window)) return null;
  try { return await window.showDirectoryPicker({ mode: 'readwrite' }); } catch (e) { return e.name === 'AbortError' ? false : null; }
}
export async function writeToDir(dir, name, data) {
  const h = await dir.getFileHandle(name, { create: true });
  await writeHandle(h, new Blob([data], { type: mimeFor(name) }));
}

// ---------------------------------------------------------------- recent files (IndexedDB keeps file handles)
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('freepdf', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('recent', { keyPath: 'name' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction('recent', mode);
    const out = fn(t.objectStore('recent'));
    t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
    t.onerror = () => rej(t.error);
  });
}
export async function addRecent(handle) {
  if (!handle) return;
  try {
    const all = await listRecent();
    for (const r of all) if (r.handle && (await r.handle.isSameEntry?.(handle))) await tx('readwrite', (s) => s.delete(r.name));
    await tx('readwrite', (s) => s.put({ name: handle.name + '|' + Date.now(), label: handle.name, handle, time: Date.now() }));
    const fresh = await listRecent();
    for (const r of fresh.slice(15)) await tx('readwrite', (s) => s.delete(r.name));
  } catch (e) { /* storage unavailable */ }
}
export async function listRecent() {
  try {
    const rows = await tx('readonly', (s) => s.getAll());
    return (rows || []).sort((a, b) => b.time - a.time);
  } catch (e) { return []; }
}
export async function openRecent(entry) {
  const h = entry.handle;
  if (h.queryPermission && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted') {
    const p = await h.requestPermission({ mode: 'readwrite' });
    if (p !== 'granted' && (await h.queryPermission({ mode: 'read' })) !== 'granted') throw new Error('Permission to open the file was denied');
  }
  return { file: await h.getFile(), handle: h };
}
