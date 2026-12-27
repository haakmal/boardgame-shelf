import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppearance } from '../workbench/appearance.js';
import {readFile} from 'node:fs/promises';

function setup({ saved = {}, fail = false, dark = true } = {}) {
  const values = new Map(Object.entries(saved));
  const buttonEvents = new Map(), mediaEvents = new Map();
  const button = {
    dataset: {},
    replaceChildren(...children) { this.children = children; },
    addEventListener(name, action) { buttonEvents.set(name, action); },
    removeEventListener(name, action) { if (buttonEvents.get(name) === action) buttonEvents.delete(name); }
  };
  const media = {
    matches: dark,
    addEventListener(name, action) { mediaEvents.set(name, action); },
    removeEventListener(name, action) { if (mediaEvents.get(name) === action) mediaEvents.delete(name); }
  };
  const root = { dataset: {} }, selectors = new Map(), notices = [];
  globalThis.document = {
    createElement() { return { dataset: {}, setAttribute() {} }; },
    getElementById(id) { if(!selectors.has(id))selectors.set(id,{});return selectors.get(id); }
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem(key) { if (fail) throw new Error('Storage disabled'); return values.get(key) ?? null; },
    setItem(key, value) { if (fail) throw new Error('Storage disabled'); values.set(key, value); }
  } });
  const controller = createAppearance({ button, root, media, notify: message => notices.push(message) });
  return {
    controller, root, button, values, selector:selectors.get('appearance-mode'), selectors, notices, buttonEvents, mediaEvents,
    system(dark) { media.matches = dark; mediaEvents.get('change')?.(); },
    click() { buttonEvents.get('click')?.(); }
  };
}

test('appearance retains preference keys, system mode, density and labelled theme action', () => {
  const view = setup({ saved: { 'knott-theme': 'auto', 'knott-density': 'compact' } });
  assert.equal(view.root.dataset.theme, 'dark');
  assert.equal(view.root.dataset.density, 'compact');
  assert.equal(view.button.ariaLabel, 'Appearance: Automatic. Switch to Light');
  assert.equal(view.button.children[0].dataset.icon, 'monitor');
  view.system(false);
  assert.equal(view.root.dataset.theme, 'light');
  assert.equal(view.button.children[0].dataset.icon, 'monitor');
  view.click(); assert.equal(view.controller.mode,'light');
  assert.equal(view.button.children[0].dataset.icon,'sun');
  view.system(true); assert.equal(view.root.dataset.theme,'light');
  view.click();
  assert.equal(view.values.get('knott-theme'), 'dark');
  assert.equal(view.selector.value, 'dark');
  assert.equal(view.button.children[0].dataset.icon,'moon');
  view.system(false);
  assert.equal(view.root.dataset.theme, 'dark');
  view.click(); assert.equal(view.controller.mode,'auto');
  assert.equal(view.root.dataset.theme, 'light');
  assert.equal(view.button.children[0].dataset.icon,'monitor');
  view.controller.setDensity('comfortable');
  assert.equal(view.values.get('knott-density'), 'comfortable');
  view.controller.destroy();
  assert.equal(view.buttonEvents.size, 0);
  assert.equal(view.mediaEvents.size, 0);
});

test('appearance stays usable without storage and ignores unsupported preference values', () => {
  const view = setup({ fail: true });
  assert.equal(view.controller.mode, 'auto');
  view.controller.setMode('light');
  view.controller.setDensity('compact');
  assert.equal(view.root.dataset.theme, 'light');
  assert.equal(view.root.dataset.density, 'compact');
  assert.equal(view.notices.length, 2);
  assert.ok(view.notices.every(message => message.includes('this visit only')));
  view.controller.setMode('unknown');
  view.controller.setDensity('unknown');
  assert.equal(view.controller.mode, 'light');
  assert.equal(view.controller.density, 'compact');
  view.controller.destroy();
});

test('accent is local, persistent, validated and survives appearance mode changes',()=>{
  const v=setup({saved:{'knott-accent':'teal'}});assert.equal(v.root.dataset.accent,'teal');v.controller.setAccent('violet');assert.equal(v.values.get('knott-accent'),'violet');v.system(false);assert.equal(v.root.dataset.accent,'violet');v.controller.setAccent('invalid');assert.equal(v.controller.accent,'violet');v.controller.setAccent('monochrome');assert.equal(v.root.dataset.accent,'monochrome');v.controller.destroy();
  const bad=setup({saved:{'knott-accent':'invalid'}});assert.equal(bad.controller.accent,'monochrome');bad.controller.destroy();
});


test('accessibility preferences persist, validate and keep appearance inversion reversible',()=>{
  const v=setup({saved:{'knott-theme':'light','knott-a11y-motion':'off','knott-a11y-contrast':'high','knott-a11y-textSize':'largest','knott-a11y-typeface':'serif','knott-a11y-invert':'on'}});
  assert.equal(v.root.dataset.theme,'dark');assert.equal(v.root.dataset.motion,'off');assert.equal(v.root.dataset.contrast,'high');assert.equal(v.root.dataset.textSize,'largest');assert.equal(v.root.dataset.typeface,'serif');
  v.controller.setAccessibility('invert','off');assert.equal(v.root.dataset.theme,'light');assert.equal(v.values.get('knott-a11y-invert'),'off');
  v.controller.setAccessibility('textSize','bad');assert.equal(v.controller.accessibility.textSize,'largest');v.controller.setAccessibility('textSize','large');assert.equal(v.root.dataset.textSize,'large');assert.equal(v.values.get('knott-a11y-textSize'),'large');
  v.controller.setAccessibility('invert','on');v.click();assert.equal(v.root.dataset.theme,'light');assert.equal(v.controller.mode,'dark');v.controller.setAccessibility('invert','off');assert.equal(v.root.dataset.theme,'dark');
  v.controller.setAccent('teal');assert.equal(v.root.dataset.accent,'teal');assert.equal(v.root.dataset.contrast,'high');v.controller.destroy();
  const bad=setup({saved:{'knott-a11y-motion':'bad'}});assert.equal(bad.root.dataset.motion,'system');bad.controller.destroy();
});


test('reset scopes restore defaults, sync mounted controls and preserve unrelated browser storage',()=>{
  const v=setup({saved:{'knott-theme':'dark','knott-density':'compact','knott-accent':'teal','knott-a11y-motion':'off','knott-a11y-contrast':'high','knott-a11y-invert':'on','knott-a11y-textSize':'largest','knott-a11y-typeface':'serif','unrelated':'keep'}});
  v.controller.resetAccessibility();
  const defaults={motion:'system',contrast:'system',invert:'off',textSize:'normal',typeface:'system'};
  assert.deepEqual(v.controller.accessibility,defaults);
  for(const [key,value] of Object.entries(defaults)){
    assert.equal(v.values.get(`knott-a11y-${key}`),value);
    assert.equal(v.root.dataset[key],value);
    assert.equal(v.selectors.get(`accessibility-${key}`).value,value);
  }
  assert.equal(v.controller.mode,'dark');assert.equal(v.controller.density,'compact');assert.equal(v.controller.accent,'teal');
  v.controller.setAccessibility('motion','off');v.controller.resetPreferences();
  assert.equal(v.controller.mode,'auto');assert.equal(v.controller.density,'comfortable');assert.equal(v.controller.accent,'monochrome');
  assert.equal(v.selectors.get('appearance-mode').value,'auto');assert.equal(v.selectors.get('appearance-density').value,'comfortable');assert.equal(v.selectors.get('appearance-accent').value,'monochrome');
  assert.equal(v.controller.accessibility.motion,'off');assert.equal(v.values.get('unrelated'),'keep');v.controller.destroy();
});


test('wordmark hover uses the light/dark accent tokens with sufficient contrast and local outline icons',async()=>{
  const brand=await readFile(new URL('../workbench/styles/brand.css',import.meta.url),'utf8');
  const tokens=await readFile(new URL('../workbench/themes/default.css',import.meta.url),'utf8');
  assert.match(brand,/\.wordmark:hover,\.wordmark:focus-visible \{ --wordmark-ink:var\(--accent\)/);
  assert.match(brand,/background:var\(--wordmark-ink\)/);
  function luminance(hex){const expanded=hex.length===3?hex.split('').map(c=>c+c).join(''):hex;const channels=expanded.match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;}
  function contrast(a,b){const [hi,lo]=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (hi+.05)/(lo+.05);}
  for(const palette of ['blue','teal','violet','ochre'])for(const dark of [false,true]){
    const prefix=dark?':root[data-theme="dark"]':':root';
    const rule=tokens.split(`${prefix}[data-accent="${palette}"] {`)[1].split('}')[0];
    const accent=rule.match(/--accent:#([0-9a-f]+);/)[1];
    assert.ok(contrast(accent,dark?'171717':'ffffff')>=4.5,`${palette} ${dark?'dark':'light'}`);
  }
  for(const name of ['trash','monitor','undo']){const svg=await readFile(new URL(`../workbench/icons/${name}.svg`,import.meta.url),'utf8');assert.match(svg,/fill="none" stroke="currentColor"/);assert.match(svg,/stroke-linecap="round"/);}
});
