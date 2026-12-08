import test from 'node:test';
import assert from 'node:assert/strict';
import { anchorMenu } from '../workbench/menus.js';

function fixture({ left = 220, width = 190, viewport = 800, open = false, popup = true } = {}) {
  const listeners = target => {
    target.events = new Map();
    target.addEventListener = (event, callback) => target.events.set(event, callback);
    target.removeEventListener = (event, callback) => { if (target.events.get(event) === callback) target.events.delete(event); };
    target.fire = event => target.events.get(event)?.();
    return target;
  };
  const observed = [], offsets = new Map();
  let callback, disconnected = false;
  const view = listeners({ innerWidth: viewport, ResizeObserver: class {
    constructor(fn) { callback = fn; }
    observe(node) { observed.push(node); }
    disconnect() { disconnected = true; }
  } });
  const doc = { defaultView: view, documentElement: { clientWidth: viewport } };
  const menu = listeners({
    open, ownerDocument: doc, parentElement: {},
    getBoundingClientRect: () => ({ left }),
    querySelector: () => popup ? { getBoundingClientRect: () => ({ width }) } : null,
    style: { setProperty: (key, value) => offsets.set(key, value), removeProperty: key => offsets.delete(key) }
  });
  const dispose = anchorMenu(menu);
  return {
    menu, view, doc, offsets, observed, dispose,
    get disconnected() { return disconnected; },
    toggle(value) { menu.open = value; menu.fire('toggle'); },
    reflow(value) { left = value; callback(); },
    resize(value) { doc.documentElement.clientWidth = value; view.innerWidth = value; view.fire('resize'); }
  };
}

test('the menu aligns beneath its own trigger and clears the correction when closed', () => {
  const h = fixture();
  assert.equal(h.offsets.has('--menu-left'), false);
  h.toggle(true);
  assert.equal(h.offsets.get('--menu-left'), '0px');
  h.toggle(false);
  assert.equal(h.offsets.has('--menu-left'), false);
});

test('a right-edge trigger shifts only enough to preserve the viewport gutter', () => {
  const h = fixture({ left: 740, width: 190, viewport: 800, open: true });
  assert.equal(h.offsets.get('--menu-left'), '-142px');
  assert.equal(740 + Number.parseFloat(h.offsets.get('--menu-left')) + 190, 788);
});

test('wrapping back to the left edge removes a stale correction and handles left overflow', () => {
  const h = fixture({ left: 270, width: 190, viewport: 360, open: true });
  assert.equal(h.offsets.get('--menu-left'), '-112px');
  h.reflow(12);
  assert.equal(h.offsets.get('--menu-left'), '0px');
  h.reflow(4);
  assert.equal(h.offsets.get('--menu-left'), '8px');
  assert.deepEqual(h.observed, [h.menu, h.menu.parentElement]);
});

test('resizing recalculates the offset and cleanup removes observers and listeners', () => {
  const h = fixture({ left: 220, open: true });
  assert.equal(h.offsets.get('--menu-left'), '0px');
  h.resize(360);
  assert.equal(h.offsets.get('--menu-left'), '-62px');
  h.resize(800);
  assert.equal(h.offsets.get('--menu-left'), '0px');
  h.dispose();
  assert.equal(h.offsets.size, 0);
  assert.equal(h.disconnected, true);
  assert.equal(h.menu.events.has('toggle'), false);
  assert.equal(h.view.events.has('resize'), false);
});

test('a missing popup is harmless before the markup is available', () => {
  const h = fixture({ popup: false, open: true });
  assert.equal(h.offsets.size, 0);
  h.resize(320);
  h.dispose();
});
