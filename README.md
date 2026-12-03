# FreePDF: browser edition

The same FreePDF (markup, measurement, page tools, compare, split view) as
the Ubuntu desktop app, running entirely inside a web browser. There is no
server-side processing: PDFs are opened, rendered, edited and saved on your
own computer, so files never leave it.

## Run it

It is a static web app (plain HTML, CSS and JavaScript, no build step). It must be
served over `http://localhost` or `https://`, because browsers block its modules when the
page is opened as a `file://`.

* **Locally:** `./serve.sh`, then open http://localhost:8080. Any static server works,
  for example `python3 -m http.server`.
* **On a website or intranet:** copy the folder to any static host (GitHub Pages,
  Netlify, nginx, an S3 bucket …). Nothing needs to run on the server.

**Install it as an app.** In Chrome or Edge, use the install icon in the address bar
(or ⋮ → *Install FreePDF*). It then gets its own window and icon, opens PDFs from
your file manager ("Open with → FreePDF"), and works offline: everything is cached
after the first visit.

## Browser support

| | Chrome / Edge / Brave / Opera | Firefox / Safari |
|---|---|---|
| All markup, measurement, page and compare features | ✓ | ✓ |
| **Save** writes straight back to the original file | ✓ | downloads a copy instead |
| Recent files list | ✓ | – |
| Split Document saves into a folder you pick | ✓ | downloads each file |
| Install as an app, open PDFs from the desktop | ✓ | – |

## Differences from the desktop edition

The features are the same. A few things work the way browsers allow:

* **Opening and saving** use the browser's file dialogs. In Chrome and Edge, *Save* updates the
  file in place, like the desktop app; elsewhere it downloads the PDF.
* **Printing** opens the browser's print dialog (printer, copies, paper, duplex are chosen
  there), or opens the finished PDF in a new tab.
* **Rendering** uses pdf.js (Mozilla) instead of PDFium; files saved by either edition
  open in the other with all markups, statuses and scales intact.
* Unsaved work lives in the browser tab. Closing the tab asks first, but there is no
  background process.
* Encrypted (password-protected) PDFs cannot be edited.

## Files

```
index.html, app.css     the interface (shared with the desktop edition)
js/engine.js            in-browser PDF engine (render, text, annotations, page ops, compare)
js/api.js, js/files.js  engine API and browser file handling
js/*.js                 interface modules (same as desktop)
sw.js, manifest.webmanifest   offline cache and app install
vendor/pdfjs            pdf.js 6.2 (Apache-2.0, see vendor/pdfjs/LICENSE)
vendor/pdf-lib          pdf-lib 1.17 (MIT, see vendor/pdf-lib/LICENSE.md)
```
