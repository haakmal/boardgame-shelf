import test from 'node:test';
import assert from 'node:assert/strict';
import {appearanceKey, mountAppearance} from '../../fabric/themes/boardgames/assets/appearance.js';
import {prepareLayout} from '../../fabric/themes/boardgames/assets/layout.js';
import {boardgameDocument} from './boardgames-dom.js';

const base = new URL('https://example.test/boardgames/');
function memoryStorage() {
  const values = new Map();
  return {values, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
}
function fixture({page = 'catalog'} = {}) {
  const {doc, hooks} = boardgameDocument({page});
  const heading = doc.createElement('header'); heading.setAttribute('class', 'bg-heading bg-masthead');
  hooks.title.after(heading); heading.append(hooks.title);
  const workbench = doc.createElement('a'); workbench.textContent = 'Workbench';
  workbench.setAttribute('data-bg-workbench', ''); workbench.setAttribute('href', '/boardgames/knott/');
  heading.append(workbench);
  return {doc, heading, workbench, hooks};
}
const control = doc => doc.querySelector('[data-bg-appearance]');
const choice = (doc, mode) => doc.querySelector(`button[data-bg-mode="${mode}"]`);
const summary = doc => control(doc).querySelector('summary');

test('appearance begins in Automatic and exposes three named choices without rewriting content', () => {
  const {doc, heading, workbench, hooks} = fixture(), storage = memoryStorage();
  hooks.title.textContent = 'My collection';
  const cleanup = mountAppearance({document: doc, base, storage});
  assert.equal(doc.documentElement.getAttribute('data-bg-mode'), 'auto');
  assert.equal(summary(doc).getAttribute('aria-label'), 'Appearance: Automatic');
  assert.deepEqual(control(doc).querySelectorAll('button').map(node => node.textContent), ['Automatic', 'Light', 'Dark']);
  assert.equal(choice(doc, 'auto').getAttribute('aria-pressed'), 'true');
  assert.equal(choice(doc, 'light').getAttribute('aria-pressed'), 'false');
  assert.equal(choice(doc, 'dark').getAttribute('aria-pressed'), 'false');
  assert.equal(control(doc).parentElement, workbench.parentElement);
  assert.equal(workbench.parentElement.parentElement, heading);
  assert.equal(workbench.getAttribute('href'), '/boardgames/knott/');
  assert.equal(hooks.title.textContent, 'My collection');
  assert.equal(storage.values.size, 0, 'Mounting does not create a preference or content write.');
  cleanup();
  assert.equal(workbench.parentElement, heading);
});

test('Light and Dark apply immediately, persist, update the button label and close the menu', async () => {
  const {doc} = fixture(), storage = memoryStorage();
  const cleanup = mountAppearance({document: doc, base, storage});
  for (const mode of ['dark', 'light']) {
    control(doc).open = true;
    await choice(doc, mode).fire('click');
    assert.equal(doc.documentElement.getAttribute('data-bg-mode'), mode);
    assert.equal(storage.getItem(appearanceKey(base)), mode);
    assert.equal(choice(doc, mode).getAttribute('aria-pressed'), 'true');
    assert.equal(choice(doc, 'auto').getAttribute('aria-pressed'), 'false');
    assert.equal(summary(doc).getAttribute('aria-label'), `Appearance: ${mode === 'dark' ? 'Dark' : 'Light'}`);
    assert.equal(control(doc).open, false);
    assert.equal(doc.activeElement, summary(doc));
  }
  cleanup();
});

test('a saved preference is shared by the shelf and detail pages but isolated from another project', async () => {
  const shelf = fixture(), storage = memoryStorage();
  const cleanupShelf = mountAppearance({document: shelf.doc, base, storage});
  await choice(shelf.doc, 'dark').fire('click');
  const detail = fixture({page: 'detail'}), other = fixture();
  const cleanupDetail = mountAppearance({document: detail.doc, base, storage});
  const cleanupOther = mountAppearance({document: other.doc, base: new URL('https://example.test/recipes/'), storage});
  assert.equal(detail.doc.documentElement.getAttribute('data-bg-mode'), 'dark');
  assert.equal(summary(detail.doc).getAttribute('aria-label'), 'Appearance: Dark');
  assert.equal(other.doc.documentElement.getAttribute('data-bg-mode'), 'auto');
  assert.equal(storage.values.size, 1);
  cleanupShelf(); cleanupDetail(); cleanupOther();
});

test('Automatic clears the explicit mode and remains the saved choice after reload', async () => {
  const storage = memoryStorage(); storage.setItem(appearanceKey(base), 'dark');
  const first = fixture();
  const cleanupFirst = mountAppearance({document: first.doc, base, storage});
  await choice(first.doc, 'auto').fire('click');
  assert.equal(first.doc.documentElement.getAttribute('data-bg-mode'), 'auto');
  assert.equal(storage.getItem(appearanceKey(base)), 'auto');
  const next = fixture();
  const cleanupNext = mountAppearance({document: next.doc, base, storage});
  assert.equal(next.doc.documentElement.getAttribute('data-bg-mode'), 'auto');
  assert.equal(summary(next.doc).getAttribute('aria-label'), 'Appearance: Automatic');
  cleanupFirst(); cleanupNext();
});

test('malformed storage falls back to Automatic and blocked storage leaves the control usable', async () => {
  const bad = fixture(), memory = memoryStorage(); memory.setItem(appearanceKey(base), 'midnight');
  const cleanupBad = mountAppearance({document: bad.doc, base, storage: memory});
  assert.equal(bad.doc.documentElement.getAttribute('data-bg-mode'), 'auto');
  cleanupBad();
  const blocked = fixture();
  blocked.doc.documentElement.setAttribute('data-bg-mode', 'light');
  const storage = {getItem() { throw new Error('Blocked'); }, setItem() { throw new Error('Blocked'); }};
  const cleanupBlocked = mountAppearance({document: blocked.doc, base, storage});
  assert.equal(blocked.doc.documentElement.getAttribute('data-bg-mode'), 'light', 'A preference already applied by the loader is retained.');
  await choice(blocked.doc, 'dark').fire('click');
  assert.equal(blocked.doc.documentElement.getAttribute('data-bg-mode'), 'dark');
  assert.equal(summary(blocked.doc).getAttribute('aria-label'), 'Appearance: Dark');
  cleanupBlocked();
});

test('the menu closes on an outside pointer and Escape restores the appearance button focus', async () => {
  const {doc} = fixture();
  const cleanup = mountAppearance({document: doc, base, storage: null});
  const menu = control(doc), button = summary(doc);
  menu.open = true;
  await doc.fire('pointerdown', {target: choice(doc, 'light')});
  assert.equal(menu.open, true, 'Pointers inside the menu do not close it prematurely.');
  await doc.fire('pointerdown', {target: doc.body});
  assert.equal(menu.open, false);
  menu.open = true;
  const event = await doc.fire('keydown', {key: 'Escape', target: choice(doc, 'dark')});
  assert.equal(event.defaultPrevented, true);
  assert.equal(menu.open, false);
  assert.equal(doc.activeElement, button);
  const closed = await doc.fire('keydown', {key: 'Escape'});
  assert.equal(closed.defaultPrevented, false, 'A closed menu does not consume unrelated Escape presses.');
  cleanup();
});

test('remounting after layout preparation keeps one control and releases old event handlers', async () => {
  const {doc, heading, workbench} = fixture(), storage = memoryStorage();
  const cleanupFirst = mountAppearance({document: doc, base, storage});
  const oldChoice = choice(doc, 'dark');
  await choice(doc, 'light').fire('click');
  prepareLayout(doc);
  const cleanupNext = mountAppearance({document: doc, base, storage});
  cleanupFirst();
  assert.equal(doc.querySelectorAll('[data-bg-appearance]').length, 1);
  assert.equal(doc.querySelectorAll('.bg-masthead-actions').length, 1);
  assert.equal(doc.documentElement.events.get('pointerdown').size, 1);
  assert.equal(doc.documentElement.events.get('keydown').size, 1);
  await oldChoice.fire('click');
  assert.equal(doc.documentElement.getAttribute('data-bg-mode'), 'light', 'The detached button no longer changes the preference.');
  cleanupNext(); cleanupNext();
  assert.equal(control(doc), null);
  assert.equal(doc.querySelectorAll('.bg-masthead-actions').length, 0);
  assert.equal(doc.documentElement.events.get('pointerdown').size, 0);
  assert.equal(doc.documentElement.events.get('keydown').size, 0);
  assert.equal(workbench.parentElement, heading);
});
