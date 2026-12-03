// Browser edition: the same API the interface uses, answered by the in-page engine.
import { engine, EngineError, PdfDoc } from './engine.js';

export const TOKEN = '';
export class ApiError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

const CONFIG_KEY = 'freepdf-config';
const DEFAULT_CONFIG = { author: 'User', recent: [], toolchest: [], stamps: [], prefs: {} };
export function loadConfig() {
  try { return { ...DEFAULT_CONFIG, ...JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}') }; } catch (e) { return { ...DEFAULT_CONFIG }; }
}
export function saveConfig(cfg) { try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ } }

const payload = (d) => engine.payload(d);
const bytesOf = (b) => (b instanceof Uint8Array ? b : new Uint8Array(b));

async function route(method, path, body = {}, q = {}) {
  const parts = path.split('/');
  if (parts[0] === 'doc') {
    const d = engine.doc(parts[1]);
    const op = parts[2];
    const n = (k) => +q[k];
    switch (op) {
      case 'info': return d.info();
      case 'close': d.close(); engine.docs.delete(d.id); return { ok: true };
      case 'textsel': return d.textSelect(n('p'), n('x1'), n('y1'), n('x2'), n('y2'), q.mode || 'flow');
      case 'hastext': return { text: await d.hasText(n('p'), n('x'), n('y')) };
      case 'pagetext': return { text: await d.pageText(n('p')) };
      case 'search': return { results: await d.search(q.q || '', q.case === '1' || q.case === 1, q.word === '1' || q.word === 1) };
      case 'restore': return d.restore(+body.version);
      case 'pageop': return engine.pageOp(d, body);
      case 'outline': {
        const items = body.items || [...(d._outline || []), { title: body.title || 'Bookmark', page: body.page | 0, level: 0 }];
        const outline = await d.setOutline(items);
        return { outline, version: d.version };
      }
      // returns the finished PDF bytes (save / save as / download / print)
      case 'build': case 'print': return bytesOf(await d.buildOutput(body.markups, body.scales, { flatten: !!body.flatten || op === 'print', flattenAll: !!body.flatten || op === 'print', pages: body.pages || null }));
      case 'extract': {
        const bytes = await d.buildOutput(body.markups, body.scales, { flatten: !!body.flatten, pages: body.pages });
        if (body.asBytes) return bytesOf(bytes);
        return payload(await engine.openBytes(bytes, body.name || 'Extracted.pdf'));
      }
      case 'split': {
        const out = [];
        const width = String(body.groups.length).length;
        for (let k = 0; k < body.groups.length; k++) {
          const label = (body.names && body.names[k]) || String(k + 1).padStart(width, '0');
          const safe = label.replace(/[^\w .-]/g, '').trim() || String(k + 1);
          const bytes = await d.buildOutput(body.withMarkups === false ? [] : body.markups, body.scales, { flatten: !!body.flatten, pages: body.groups[k] });
          out.push({ name: `${body.stem}_${safe}.pdf`, bytes: bytesOf(bytes) });
        }
        return { files: out };
      }
      case 'export_png': {
        const bytes = await d.buildOutput(body.markups, body.scales, { flatten: true, pages: [body.page | 0] });
        const tmp = await PdfDoc.open(bytesOf(bytes), 'tmp.pdf');
        const c = await tmp.renderCanvas(0, (body.dpi || 150) / 72);
        tmp.close();
        return new Promise((res) => c.toBlob(res, 'image/png'));
      }
    }
    throw new ApiError('unknown operation ' + op, 404);
  }
  switch (path) {
    case 'state': return { version: '1.0.0-web', config: loadConfig(), docs: [], dialogs: true };
    case 'config': if (method === 'POST') saveConfig(body); return loadConfig();
    case 'ping': case 'events': return { ok: true, events: [] };
    case 'new': return payload(await engine.newDoc(+body.w || 612, +body.h || 792, +body.pages || 1));
    case 'combine': return payload(await engine.combine(body.files, body.name));
    case 'compare/overlay': {
      const bytes = await engine.overlay(engine.doc(body.a), body.pa | 0, engine.doc(body.b), body.pb | 0, body.colorA, body.colorB);
      const da = engine.doc(body.a), db = engine.doc(body.b);
      return payload(await engine.openBytes(bytes, `Overlay - ${da.name.replace(/\.pdf$/i, '')} vs ${db.name.replace(/\.pdf$/i, '')}.pdf`));
    }
    case 'compare/diff': return { boxes: await engine.diff(engine.doc(body.a), body.pa | 0, engine.doc(body.b), body.pb | 0, +(body.sensitivity ?? 0.5)) };
    case 'printers': return { printers: [], default: null, lp: false };
  }
  throw new ApiError('unknown endpoint ' + path, 404);
}

async function wrap(p) {
  try { return await p; } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof EngineError) throw new ApiError(e.message, e.status);
    console.error(e);
    throw new ApiError(e && e.message ? e.message : String(e), 500);
  }
}

export const get = (path, query = {}) => wrap(route('GET', path, {}, query));
export const post = (path, body = {}) => wrap(route('POST', path, body, {}));
export async function upload(file, handle = null) {
  const d = await wrap(engine.openBytes(new Uint8Array(await file.arrayBuffer()), file.name));
  d.handle = handle;
  return payload(d);
}
// page image: resolves to an object URL
export function render(docId, q) {
  const d = engine.doc(docId);
  const tile = q.tw ? [+q.tx, +q.ty, +q.tw, +q.th] : null;
  return wrap(d.render(+q.p, +q.s, tile, q.f === 'j' ? 'jpeg' : 'png'));
}
export const engineDoc = (id) => engine.docs.get(id);
export function url() { throw new Error('url() is not available in the browser edition; use render()'); }
