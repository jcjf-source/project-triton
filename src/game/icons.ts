/** Stroke icons share a 24-unit grid. The label belongs to the button. */
const paths = {
  'halden-compact': 'M12 2 3 7v10l9 5 9-5V7Z M3 7l9 5 9-5M12 12v10 M7 5l9 5v5',
  'verge-free': 'M3 5l9 16 9-16-9 5-9-5ZM12 5V2 M4 17l-2 3m18-3 2 3',
  'sol-directorate': 'M12 2 3 6v7q2 6 9 9 7-3 9-9V6ZM12 6v12M6 9l6 4 6-4M7 13l5 3 5-3',
  'corvane-guild': 'M3 13l9-10 9 10-4 8H7ZM6 13h12M12 8v10 M8 10q4-4 8 0',
  'free-captains': 'M3 4l18 16m0-16L3 20M6 4H3v4M18 4h3v4 M9 3l3 3 3-3M9 21l3-3 3 3',
  'hearth-coop': 'M4 15c-4-9 10-9 9-13 8 6 10 13 2 17H8q-3 0-4-4ZM12 21v-9M8 12l4 4 5-6',
  'isolde-combine': 'M12 2 2 10l10 12 10-12ZM2 10h20M12 2l-5 8 5 12 5-12-5-8Z',
  'glasswing-institute': 'M12 5v14M9 12 2 4l1 10 6-2-4 8 4-1 3-5 3 5 4 1-4-8 6 2 1-10-7 8',
  unclaimed: 'M12 2 9 9l-7 3 7 3 3 7 3-7 7-3-7-3Z',
  timer: 'M4 14a8 8 0 1 0 16 0 8 8 0 1 0-16 0 M9 2h6m-3 0v4m0 8 4-4m2-2 2-2',
  medal: 'M6 16a6 6 0 1 0 12 0 6 6 0 1 0-12 0 M9 10 4 2h5l5 8M12 7l3-5h5l-5 8 M12 14v4',
  files: 'M3 20V5h7l2 3h9v12Z M7 15l3 3 7-7',
  camera: 'M3 6h4l2-3h6l2 3h4v14H3z M16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
  reset: 'M3 4v6h6 M3 10a9 9 0 1 1 1 7',
  eye: 'M2 12Q12-4 22 12Q12 28 2 12Z M9 12a3 3 0 0 0 6 0 3 3 0 0 0-6 0',
  audio: 'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  muted: 'M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6',
  settings: 'M3 6h4m5 0h9M3 12h11m5 0h2M3 18h3m5 0h10 M7 6a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0 M14 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0 M6 18a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
  close: 'M5 5l14 14M5 19 19 5',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  shrink: 'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3',
  guide: 'M12 6C9 4 5 4 2 5v14q5-2 10 0q5-2 10 0V5q-5-2-10 1v13',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  back: 'M21 12H4m7-7-7 7 7 7',
  pilot: 'M12 2a7 7 0 0 0-7 7v5l4 5h6l4-5V9a7 7 0 0 0-7-7ZM5 8h14l-2 5H7zM4 17l-2 4m18-4 2 4',
  ship: 'M12 2l3 9 7 5v3l-8-2-2 4-2-4-8 2v-3l7-5z',
  log: 'M5 3h14v18H5z M9 3v18 M12 8h4m-4 4h3',
  bar: 'M3 4h18l-9 10z M7.5 9h9M12 14v6m-5 0h10',
  trade: 'M2 8h19l-5-5M22 16H3l5 5',
  jobs: 'M3 7h18v13H3z M8 7V4h8v3 M3 11l9 2 9-2 M12 12v3',
  shipyard: 'M13 6a6 6 0 0 0-5 8l-6 6 2 2 6-6a6 6 0 0 0 8-5l-4 2-3-3z M19 2v5m-2.5-2.5h5',
  map: 'M5 5l7 6 6-8M12 11l7 7-14 2 7-9 M2.5 5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0 M16 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  chart: 'M4 3l5 3 6-3 5 3v15l-5-3-6 3-5-3z M9 6v15M15 3v15',
  planet: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M4 12C-10 28 34 4 20 9',
  scan: 'M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4 M2 12h20M8 9a5 5 0 0 1 8 0m-8 6a5 5 0 0 0 8 0',
  target: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 1v5m0 12v5M1 12h5m12 0h5 M11 12h2',
  cross: 'M9 6h6m-3-3v6m-3 9h6m-3-3v6M3 12h6m6 0h6',
  fire: 'M4 19l4-10 3 1-4 10zM14 20l4-10 3 1-4 10zM9 5l1-2m9 3 1-2M14 15l-3-1 4-10 3 1z',
  pause: 'M6 4h3v16H6zM15 4h3v16h-3z',
  boost: 'M4 12l8-7 8 7M4 19l8-7 8 7',
  cruise: 'M5 5l7 7-7 7m8-14 7 7-7 7',
  missile: 'M6 14l3-5q6-6 12-6 0 6-6 12l-5 3-4-4zM8 10H5l-3 4h4m8 2v3l-4 3v-4M6 18l-3 3',
  flares: 'M12 3v7m-4 2L3 7m13 5 5-5M3 15l4 1m14-1-4 1M10 21l2-7 2 7',
  auto: 'M12 2l9 20-9-6-9 6z',
  gate: 'M6 3h12l4 9-4 9H6l-4-9Z M10 8h4l2 4-2 4h-4l-2-4Z M2 12h6m8 0h6M12 3v5m0 8v5',
  nav: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M8 16l3-5 5-3-3 5z',
  view: 'M2 12Q12-3 22 12Q12 27 2 12z M8.5 12a3.5 3.5 0 1 1 7 0a3.5 3.5 0 1 1-7 0',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  more: 'M3 6h18M3 12h18M3 18h18',
  check: 'M4 12l5 5L20 6',
  dock: 'M4 21V8l8-5 8 5v13M8 21v-9h8v9',
  steer: 'M3 12h18m-4-4 4 4-4 4M7 8l-4 4 4 4M12 2v20',
  roll: 'M3 10a9 9 0 0 1 18 0l-4-3m4 3 1-5M21 14a9 9 0 0 1-18 0l4 3m-4-3-1 5',
} as const;
export type Icon = keyof typeof paths;

export function icon(name: Icon): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const el = document.createElementNS(ns, 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('class', 'icon');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name]);
  el.append(path);
  return el;
}

export function insignia(faction: { id: string; color: string } | undefined) {
  const id = faction?.id ?? 'unclaimed';
  const crest = icon(Object.hasOwn(paths, id) ? id as Icon : 'unclaimed');
  crest.classList.add('insignia');
  crest.style.color = faction?.color ?? '#9cb7cd';
  return crest;
}

export function wordmark(): SVGSVGElement {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 505 81');
  el.setAttribute('class', 'wordmark');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `
    <path fill="currentColor" fill-rule="evenodd" d="
      M0 7H79L72 21H47V74H31V21H0Z
      M93 7H149Q170 7 170 29Q170 46 154 50L175 74H154L133 50H109V74H93Z M109 21V36H147Q154 36 154 28.5T147 21Z
      M191 7H208V74H191Z
      M226 7H305L298 21H273V74H257V21H226Z
      M350 5Q392 5 392 40.5T350 76T308 40.5T350 5Z M350 19Q325 19 325 40.5T350 62T375 40.5T350 19Z
      M414 74V7H431L488 53V7H504V74H487L430 28V74Z"/>
    <path d="M299 75Q339 42 402 4Q353 45 299 75Z" fill="var(--amber)"/>`;
  return el;
}
