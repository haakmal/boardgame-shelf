import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppearance } from '../workbench/appearance.js';

function setup({ saved = {}, fail = false, dark = true } = {}) {
  const values = new Map(Object.entries(saved));
  const buttonEvents = new Map(), mediaEvents = new Map();
  const button = {
    replaceChildren(...children) { this.children = children; },
    addEventListener(name, action) { buttonEvents.set(name, action); },
    removeEventListener(name, action) { if (buttonEvents.get(name) === action) buttonEvents.delete(name); }
  };
  const media = {
    matches: dark,
    addEventListener(name, action) { mediaEvents.set(name, action); },
    removeEventListener(name, action) { if (mediaEvents.get(name) === action) mediaEvents.delete(name); }
  };
  const root = { dataset: {} }, selector = {}, notices = [];
  globalThis.document = {
    createElement() { return { dataset: {}, setAttribute() {} }; },
    getElementById() { return selector; }
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem(key) { if (fail) throw new Error('Storage disabled'); return values.get(key) ?? null; },
    setItem(key, value) { if (fail) throw new Error('Storage disabled'); values.set(key, value); }
  } });
  const controller = createAppearance({ button, root, media, notify: message => notices.push(message) });
  return {
    controller, root, button, values, selector, notices, buttonEvents, mediaEvents,
    system(dark) { media.matches = dark; mediaEvents.get('change')?.(); },
    click() { buttonEvents.get('click')?.(); }
  };
}

test('appearance retains preference keys, system mode, density and labelled theme action', () => {
  const view = setup({ saved: { 'knott-theme': 'auto', 'knott-density': 'compact' } });
  assert.equal(view.root.dataset.theme, 'dark');
  assert.equal(view.root.dataset.density, 'compact');
  assert.equal(view.button.ariaLabel, 'Switch to light');
  assert.equal(view.button.children[0].dataset.icon, 'moon');
  view.system(false);
  assert.equal(view.root.dataset.theme, 'light');
  assert.equal(view.button.children[0].dataset.icon, 'sun');
  view.click();
  assert.equal(view.values.get('knott-theme'), 'dark');
  assert.equal(view.selector.value, 'dark');
  view.system(false);
  assert.equal(view.root.dataset.theme, 'dark');
  view.controller.setMode('auto');
  assert.equal(view.root.dataset.theme, 'light');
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
