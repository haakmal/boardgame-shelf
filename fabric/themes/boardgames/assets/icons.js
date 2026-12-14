// Small original outline symbols for the theme; no icon package or network load.
const shapes = {
  wrench: [['path', {d: 'M14.7 6.3a4.5 4.5 0 0 0-5.8 5.8l-5.6 5.6a2.1 2.1 0 0 0 3 3l5.6-5.6a4.5 4.5 0 0 0 5.8-5.8l-2.9 2.9-3-3 2.9-2.9Z'}]],
  players: [
    ['circle', {cx: 9, cy: 7, r: 3}],
    ['path', {d: 'M3 20v-2a6 6 0 0 1 12 0v2M17 4a3 3 0 0 1 0 6M18 13a5 5 0 0 1 3 5v2'}]
  ],
  plays: [['path', {d: 'M4 8a9 9 0 1 1-1 7M4 3v5h5M12 7v5l3 2'}]],
  clock: [['circle', {cx: 12, cy: 12, r: 9}], ['path', {d: 'M12 6v6l4 2'}]],
  neglected: [
    ['circle', {cx: 12, cy: 12, r: 9}],
    ['path', {d: 'M12 6v6l4 2'}]
  ],
  plus: [['path', {d: 'M12 5v14M5 12h14'}]],
  close: [['path', {d: 'm6 6 12 12M6 18 18 6'}]],
  unavailable: [
    ['circle', {cx: 12, cy: 12, r: 9}],
    ['path', {d: 'm6 6 12 12'}]
  ],
  search: [
    ['circle', {cx: 10.5, cy: 10.5, r: 6.5}],
    ['path', {d: 'm16 16 4 4'}]
  ],
  filters: [
    ['path', {d: 'M4 7h7m4 0h5M4 17h3m4 0h9'}],
    ['circle', {cx: 13, cy: 7, r: 2}],
    ['circle', {cx: 9, cy: 17, r: 2}]
  ],
  automatic: [
    ['rect', {x: 3, y: 4, width: 18, height: 13, rx: 2}],
    ['path', {d: 'M12 17v4M8 21h8'}]
  ],
  sun: [
    ['circle', {cx: 12, cy: 12, r: 4}],
    ['path', {d: 'M12 2v2M12 20v2M2 12h2M20 12h2m-3-9-1.5 1.5M6.5 17.5 5 19M5 5l1.5 1.5m11 11L19 19'}]
  ],
  moon: [
    ['path', {d: 'M20.5 14A8.7 8.7 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z'}]
  ]
};

export function icon(doc, name) {
  const entries = shapes[name];
  if (!entries) throw new Error(`Unknown theme icon: ${name}`);
  const ns = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(ns, 'svg');
  for (const [key, value] of Object.entries({class: 'bg-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false'})) svg.setAttribute(key, value);
  for (const [tag, attributes] of entries) {
    const part = doc.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attributes)) part.setAttribute(key, String(value));
    svg.append(part);
  }
  return svg;
}
