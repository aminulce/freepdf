// Original line icons (20x20 grid, stroke = currentColor).
const I = {
  select: '<path d="M5 3l10 6.5-4.6 1L13 16l-2 1-2.6-5.4L5 15z"/>',
  pan: '<path d="M7 10V5.5a1.2 1.2 0 012.4 0V9m0-4.5V4a1.2 1.2 0 012.4 0v5m0-3.8a1.2 1.2 0 012.4 0V10m0-2.5a1.2 1.2 0 012.4 0V12c0 3-2 5-5 5h-1c-2 0-3-1-4.2-2.6L3.4 11a1.2 1.2 0 012-1.3L7 11.5"/>',
  zoom: '<circle cx="8.5" cy="8.5" r="5"/><path d="M12.2 12.2L17 17M6.5 8.5h4M8.5 6.5v4"/>',
  textsel: '<path d="M4 4h12M10 4v12M7 16h6"/><path d="M3 3v14" stroke-dasharray="1.5 1.5"/>',
  textbox: '<rect x="3" y="4" width="14" height="12" rx="1"/><path d="M7 8h6M10 8v5"/>',
  callout: '<rect x="8" y="3" width="10" height="7" rx="1"/><path d="M8 7H5.5L3 16"/><path d="M10.5 6.5h5"/>',
  note: '<path d="M3 4h14v9h-6l-4 3v-3H3z"/><path d="M6 7.5h8M6 10h5"/>',
  highlight: '<path d="M4 15h12" stroke-width="3" opacity=".45"/><path d="M6 12l6-8 3 2-6 8H6z"/>',
  underline: '<path d="M6 4v5a4 4 0 008 0V4M4 16.5h12"/>',
  strikeout: '<path d="M14 6.5c-.6-1.6-2-2.5-4-2.5-2.2 0-3.6 1.1-3.6 2.7 0 3.5 7.6 2 7.6 6 0 1.8-1.6 3.3-4 3.3-2.1 0-3.6-1-4.2-2.6M3 10h14"/>',
  pen: '<path d="M4 16l1-4 8.5-8.5 3 3L8 15z"/><path d="M11.5 5.5l3 3"/>',
  highlighter: '<path d="M6 13l-2 4h5l1-2"/><path d="M7 12l7-8 3 3-8 7z"/><path d="M8 14l-2-2" />',
  eraser: '<path d="M8 17h9M3.5 12.5l7-7.5 5 4.5-7 8H6z"/><path d="M7 9l5 4.5"/>',
  line: '<path d="M4 16L16 4"/>',
  arrow: '<path d="M4 16L16 4M9 4h7v7"/>',
  polyline: '<path d="M3 15l4-8 5 6 5-9"/><circle cx="3" cy="15" r="1"/><circle cx="17" cy="4" r="1"/>',
  rect: '<rect x="3.5" y="5" width="13" height="10" rx=".5"/>',
  ellipse: '<ellipse cx="10" cy="10" rx="7" ry="5"/>',
  polygon: '<path d="M10 3l7 5-3 8H6L3 8z"/>',
  cloud: '<path d="M5 8a2 2 0 013.4-1.4A2 2 0 0112 6a2 2 0 013 2 2 2 0 01.5 3.8A2 2 0 0113 14a2 2 0 01-3.2.6A2 2 0 016.5 14 2 2 0 014.6 11 2 2 0 015 8z"/>',
  stamp: '<path d="M8 3h4v5l2 2v2H6v-2l2-2z"/><path d="M4 14h12v3H4z"/>',
  image: '<rect x="3" y="4" width="14" height="12" rx="1"/><circle cx="7.5" cy="8" r="1.3"/><path d="M3 14l4-3.5 3 2.5 3-3 4 4"/>',
  snapshot: '<path d="M3 7V4h3M14 4h3v3M17 13v3h-3M6 16H3v-3"/><circle cx="10" cy="10" r="2.5"/>',
  calibrate: '<path d="M3 13l10-10 4 4-10 10z"/><path d="M6 10l1.5 1.5M8 8l2 2M10 6l1.5 1.5M12 4l2 2"/>',
  m_length: '<path d="M3 10h14M3 6.5v7M17 6.5v7M5.5 8L3 10l2.5 2M14.5 8l2.5 2-2.5 2"/>',
  m_polylength: '<path d="M3 15l5-8 4 5 5-7"/><path d="M2.5 16.5l1-3M16 3l2 1.5" />',
  m_area: '<path d="M4 4h9l3 5v7H4z" fill="currentColor" fill-opacity=".25"/>',
  m_rect: '<rect x="3.5" y="5" width="13" height="10" fill="currentColor" fill-opacity=".25"/><path d="M3.5 3v2M16.5 3v2"/>',
  m_perimeter: '<path d="M4 4h9l3 5v7H4z" stroke-dasharray="2 1.5"/>',
  m_angle: '<path d="M4 16h13M4 16L13 5"/><path d="M9 16a5 5 0 00-1.8-3.8"/>',
  m_count: '<circle cx="6" cy="7" r="2.5"/><circle cx="14" cy="7" r="2.5"/><circle cx="10" cy="14" r="2.5"/>',
  open: '<path d="M3 6.5V16h14V7.5H10L8.5 5H3z"/>',
  save: '<path d="M4 3h10l3 3v11H4z"/><path d="M7 3v4h6V3M7 17v-5h7v5"/>',
  print: '<path d="M6 8V3h8v5M6 14H4V8h12v6h-2"/><rect x="6" y="11" width="8" height="6"/>',
  undo: '<path d="M7 5L3 9l4 4"/><path d="M3 9h9a4 4 0 010 8H9"/>',
  redo: '<path d="M13 5l4 4-4 4"/><path d="M17 9H8a4 4 0 000 8h3"/>',
  thumbs: '<rect x="3" y="3" width="6" height="6"/><rect x="11" y="3" width="6" height="6"/><rect x="3" y="11" width="6" height="6"/><rect x="11" y="11" width="6" height="6"/>',
  bookmarks: '<path d="M6 3h8v14l-4-3-4 3z"/>',
  search: '<circle cx="8.5" cy="8.5" r="5"/><path d="M12.2 12.2L17 17"/>',
  toolchest: '<rect x="3" y="7" width="14" height="10" rx="1"/><path d="M7 7V4h6v3M3 11h14M9 10v2h2v-2"/>',
  scale: '<path d="M2 13h16v4H2z"/><path d="M5 13v2M8 13v2.5M11 13v2M14 13v2.5"/><path d="M4 9h12M4 9l2-2M4 9l2 2M16 9l-2-2M16 9l-2 2"/>',
  props: '<path d="M4 5h12M4 10h12M4 15h12"/><circle cx="7" cy="5" r="1.5" fill="currentColor"/><circle cx="13" cy="10" r="1.5" fill="currentColor"/><circle cx="9" cy="15" r="1.5" fill="currentColor"/>',
  list: '<path d="M7 5h10M7 10h10M7 15h10"/><circle cx="4" cy="5" r=".8"/><circle cx="4" cy="10" r=".8"/><circle cx="4" cy="15" r=".8"/>',
  first: '<path d="M5 4v12M15 4l-7 6 7 6"/>',
  prev: '<path d="M13 4l-7 6 7 6"/>',
  next: '<path d="M7 4l7 6-7 6"/>',
  last: '<path d="M15 4v12M5 4l7 6-7 6"/>',
  fitwidth: '<path d="M3 4v12M17 4v12M6 10h8M6 10l2-2M6 10l2 2M14 10l-2-2M14 10l-2 2"/>',
  fitpage: '<rect x="5" y="3" width="10" height="14"/><path d="M8 7h4v6H8z" stroke-dasharray="1.5 1"/>',
  zoomin: '<circle cx="8.5" cy="8.5" r="5"/><path d="M12.2 12.2L17 17M6.5 8.5h4M8.5 6.5v4"/>',
  zoomout: '<circle cx="8.5" cy="8.5" r="5"/><path d="M12.2 12.2L17 17M6.5 8.5h4"/>',
  rotate: '<path d="M15.5 8A6 6 0 104 10.5"/><path d="M16 3v5h-5"/>',
  rotateccw: '<path d="M4.5 8A6 6 0 1116 10.5"/><path d="M4 3v5h5"/>',
  trash: '<path d="M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11"/>',
  plus: '<path d="M10 4v12M4 10h12"/>',
  close: '<path d="M5 5l10 10M15 5L5 15"/>',
  check: '<path d="M4 10.5l4 4 8-9"/>',
  lock: '<rect x="4.5" y="9" width="11" height="8" rx="1"/><path d="M7 9V6.5a3 3 0 016 0V9"/>',
  magnet: '<path d="M5 4v6a5 5 0 0010 0V4h-3v6a2 2 0 01-4 0V4z"/><path d="M5 7h3M12 7h3"/>',
  repeat: '<path d="M4 9V7a2 2 0 012-2h9M13 3l2 2-2 2M16 11v2a2 2 0 01-2 2H5M7 17l-2-2 2-2"/>',
  compare: '<rect x="3" y="4" width="9" height="11" rx=".5"/><rect x="8" y="6" width="9" height="11" rx=".5" stroke-dasharray="2 1.2"/>',
  page: '<path d="M5 3h7l4 4v10H5z"/><path d="M12 3v4h4"/>',
  insert: '<path d="M5 3h7l4 4v10H5z"/><path d="M10.5 9v6M7.5 12h6"/>',
  extract: '<path d="M5 3h7l4 4v10H5z"/><path d="M10.5 15V9M8 11.5l2.5-2.5 2.5 2.5"/>',
  combine: '<rect x="3" y="3" width="8" height="10"/><rect x="9" y="7" width="8" height="10"/>',
  chevron: '<path d="M6 8l4 4 4-4"/>',
  eye: '<path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z"/><circle cx="10" cy="10" r="2.5"/>',
  csv: '<path d="M5 3h7l4 4v10H5z"/><path d="M7 11h7M7 14h7M10 9v7"/>',
  logo: '<path d="M4 3h8l4 4v10H4z" fill="currentColor" fill-opacity=".18"/><path d="M12 3v4h4"/><path d="M6.5 14.5l2.5-4 2 2.5 2.5-4.5" stroke-width="1.8"/>',
  menu: '<path d="M3 5h14M3 10h14M3 15h14"/>',
  splitv: '<rect x="3" y="4" width="14" height="12" rx="1"/><path d="M10 4v12"/>',
  splith: '<rect x="3" y="4" width="14" height="12" rx="1"/><path d="M3 10h14"/>',
  split: '<path d="M5 3h7l4 4v4M5 3v14h5"/><path d="M13 14h6M16 11v6" />',
  status: '<circle cx="10" cy="10" r="6.5"/><path d="M7 10l2 2 4-4"/>',
};

let _logoN = 0;
const LOGO_BODY = `<defs><radialGradient id="pmWax{U}" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#9f67ff"/><stop offset=".55" stop-color="#6d28d9"/><stop offset="1" stop-color="#3b0764"/></radialGradient>
<linearGradient id="pmGold{U}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".5" stop-color="#f5b301"/><stop offset="1" stop-color="#b45309"/></linearGradient>
<linearGradient id="pmPaper{U}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset="1" stop-color="#f3ead6"/></linearGradient></defs>
<path d="M12 5h25l13 13v38a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z" fill="url(#pmPaper{U})" stroke="#c8b27c" stroke-width="1.6"/>
<path d="M37 5v10a3 3 0 0 0 3 3h10" fill="#eadcb6" stroke="#c8b27c" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M18 16h12M18 22h22M18 28h18" stroke="#b9a678" stroke-width="2.4" stroke-linecap="round"/>
<path d="M33 49l-5 13 5-2.5 3 4 3.5-12M49 49l5 13-5-2.5-3 4-3.5-12" fill="url(#pmGold{U})" stroke="#92400e" stroke-width=".8" stroke-linejoin="round"/>
<path d="M54.90 42.00 L54.66 42.60 L54.01 43.14 L53.35 43.63 L53.04 44.12 L53.22 44.71 L53.73 45.41 L54.19 46.16 L54.27 46.83 L53.81 47.31 L53.00 47.60 L52.19 47.82 L51.70 48.17 L51.64 48.78 L51.85 49.60 L52.00 50.44 L51.81 51.07 L51.20 51.35 L50.32 51.32 L49.46 51.23 L48.86 51.36 L48.58 51.88 L48.49 52.70 L48.34 53.53 L47.95 54.04 L47.28 54.07 L46.47 53.72 L45.69 53.33 L45.10 53.25 L44.67 53.65 L44.32 54.39 L43.91 55.12 L43.38 55.48 L42.75 55.29 L42.11 54.71 L41.53 54.10 L41.00 53.85 L40.47 54.10 L39.89 54.71 L39.25 55.29 L38.62 55.48 L38.09 55.12 L37.68 54.39 L37.33 53.65 L36.90 53.25 L36.31 53.33 L35.53 53.72 L34.72 54.07 L34.05 54.04 L33.66 53.53 L33.51 52.70 L33.42 51.88 L33.14 51.36 L32.54 51.23 L31.68 51.32 L30.80 51.35 L30.19 51.07 L30.00 50.44 L30.15 49.60 L30.36 48.78 L30.30 48.17 L29.81 47.82 L29.00 47.60 L28.19 47.31 L27.73 46.83 L27.81 46.16 L28.27 45.41 L28.78 44.71 L28.96 44.12 L28.65 43.63 L27.99 43.14 L27.34 42.60 L27.10 42.00 L27.41 41.41 L28.11 40.87 L28.84 40.40 L29.21 39.92 L29.08 39.36 L28.61 38.68 L28.18 37.96 L28.14 37.32 L28.62 36.87 L29.44 36.61 L30.25 36.41 L30.74 36.08 L30.78 35.49 L30.55 34.68 L30.36 33.84 L30.52 33.20 L31.09 32.92 L31.93 32.93 L32.75 33.00 L33.30 32.83 L33.53 32.27 L33.58 31.40 L33.69 30.53 L34.05 29.96 L34.69 29.88 L35.48 30.16 L36.23 30.49 L36.82 30.51 L37.24 30.06 L37.59 29.27 L38.01 28.49 L38.55 28.10 L39.19 28.25 L39.85 28.81 L40.45 29.40 L41.00 29.65 L41.55 29.40 L42.15 28.81 L42.81 28.25 L43.45 28.10 L43.99 28.49 L44.41 29.27 L44.76 30.06 L45.18 30.51 L45.77 30.49 L46.52 30.16 L47.31 29.88 L47.95 29.96 L48.31 30.53 L48.42 31.40 L48.47 32.27 L48.70 32.83 L49.25 33.00 L50.07 32.93 L50.91 32.92 L51.48 33.20 L51.64 33.84 L51.45 34.68 L51.22 35.49 L51.26 36.07 L51.75 36.41 L52.56 36.61 L53.38 36.87 L53.86 37.32 L53.82 37.96 L53.39 38.68 L52.92 39.36 L52.79 39.92 L53.16 40.40 L53.89 40.87 L54.59 41.41Z" fill="url(#pmWax{U})" stroke="#2e1065" stroke-width=".8"/>
<circle cx="41" cy="42" r="8.6" fill="none" stroke="url(#pmGold{U})" stroke-width="1.6"/>
<path d="M38.4 47.6V36.6h6.4M38.4 41.9h4.8" fill="none" stroke="url(#pmGold{U})" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
// Full-colour app logo (unique gradient ids per instance)
export function logo(cls = '') {
  const u = 'l' + (++_logoN);
  return `<svg class="logo ${cls}" viewBox="0 0 64 64" aria-label="FreePDF">${LOGO_BODY.replaceAll('{U}', u)}</svg>`;
}

export function icon(name, cls = '') {
  const body = I[name] || I.page;
  return `<svg class="ic ${cls}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
