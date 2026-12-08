// The layout adapter upgrades an authored 01.1 homepage without replacing data,
// input nodes, custom links or additional weave placements. No layout engine here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareLayout} from '../../fabric/themes/boardgames/assets/layout.js';
import {boardgameDocument} from './boardgames-dom.js';

function fixture({modern = false, customNavigation = true} = {}) {
  const {doc, hooks} = boardgameDocument({extraWeave: 'my-saved-counter'});
  const make = (tag, className = '', text) => {
    const node = doc.createElement(tag); node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  hooks.title.textContent = 'My own shelf title';
  const heading = make('header', modern ? 'bg-heading bg-masthead' : 'bg-heading');
  hooks.title.after(heading); heading.append(hooks.title);
  const workbench = make('a', modern ? 'bg-workbench' : '', 'Workbench');
  workbench.setAttribute('href', 'knott/'); workbench.href = 'knott/';
  const navigation = make('nav', 'bg-site-nav');
  hooks.home.className = 'bg-home'; hooks.home.textContent = 'Board games';
  hooks.home.setAttribute('href', './'); hooks.home.href = './';
  navigation.append(hooks.home);
  const custom = make('a', 'my-rules-link', 'House rules');
  custom.setAttribute('href', 'rules.html'); custom.href = 'rules.html';
  if (modern) {
    workbench.setAttribute('data-bg-workbench', ''); heading.append(workbench);
    hooks.home.remove();
  } else navigation.append(workbench);
  if (customNavigation) navigation.append(custom);
  if (navigation.children.length) doc.body.prepend(navigation);

  const toolbar = make('div', 'bg-toolbar'); hooks.catalog.prepend(toolbar);
  const labels = {};
  for (const [name, label] of [['search', 'Search'], ['players', 'Players'], ['category', 'Type']]) {
    const wrapper = make('label', `bg-field bg-${name}`);
    wrapper.append(make('span', '', label), hooks[name]); toolbar.append(wrapper); labels[name] = wrapper;
  }
  const neglected = make('div', 'bg-neglect-control');
  const check = make('label', 'bg-check'); check.append(hooks.neglected, make('span', '', 'Neglected only'));
  const help = make('details', 'bg-help'); help.setAttribute('data-bg-help', '');
  help.append(make('summary', '', '?'), make('p', '', 'Count the latest five plays.'));
  neglected.append(check, help); toolbar.append(neglected);
  const view = make('fieldset', 'bg-view-switch');
  view.append(...doc.querySelectorAll('[data-bg-view]')); toolbar.append(view);
  const picker = make('section', 'bg-picker'), pickerStart = make('div', 'bg-picker-start');
  if (modern) {
    const filters = make('details', 'bg-filters'); filters.setAttribute('data-bg-filters', '');
    const summary = make('summary', '', 'Filters'), count = make('span', 'bg-filter-count');
    count.setAttribute('data-bg-filter-count', ''); count.hidden = true; summary.append(count);
    const panel = make('div', 'bg-filter-panel'); panel.append(labels.players, labels.category, neglected);
    filters.append(summary, panel); toolbar.append(filters, hooks.pick);
    const clear = make('button', 'bg-icon-button', ''); clear.type = 'button';
    clear.setAttribute('data-bg-clear', ''); clear.setAttribute('aria-label', 'Clear selection');
    hooks.selection.append(clear);
  } else {
    pickerStart.append(hooks.pick, hooks['picker-status']);
    picker.append(pickerStart, hooks.selection); toolbar.after(picker);
  }
  hooks.search.value = 'Root'; hooks.players.value = '3'; hooks.category.value = 'Strategy';
  hooks.neglected.checked = true;
  const extra = hooks['extra-weaves'].querySelector('[data-knott-weave]');
  return {doc, hooks, heading, workbench, navigation, custom, labels, toolbar, picker, pickerStart, neglected, view, extra};
}

function assertPreserved(state) {
  const {doc, hooks, heading, workbench, labels, toolbar, neglected, extra} = state;
  assert.equal(doc.querySelector('[data-bg-title]'), hooks.title);
  assert.equal(hooks.title.textContent, 'My own shelf title');
  assert.equal(doc.querySelector('[data-bg-workbench]'), workbench);
  assert.equal(workbench.getAttribute('href'), 'knott/');
  assert.equal(workbench.parentElement, heading);
  assert.match(heading.className, /\bbg-masthead\b/);
  assert.equal(doc.querySelector('[data-bg-search]'), hooks.search);
  assert.equal(hooks.search.value, 'Root'); assert.equal(hooks.players.value, '3');
  assert.equal(hooks.category.value, 'Strategy'); assert.equal(hooks.neglected.checked, true);
  const panel = doc.querySelector('.bg-filter-panel');
  assert.equal(labels.players.parentElement, panel); assert.equal(labels.category.parentElement, panel);
  assert.equal(neglected.parentElement, panel);
  assert.equal(labels.search.parentElement, toolbar);
  assert.equal(hooks.pick.parentElement, toolbar);
  assert.equal(doc.querySelector('[data-knott-weave]'), extra);
  assert.equal(extra.parentElement, hooks['extra-weaves']);
  assert.equal(doc.querySelectorAll('[data-bg-filters]').length, 1);
  assert.equal(doc.querySelectorAll('[data-bg-filter-count]').length, 1);
  assert.equal(doc.querySelectorAll('[data-bg-clear]').length, 1);
}

test('legacy homepage adaptation preserves authored controls, paths and embeds and is idempotent', () => {
  const state = fixture();
  prepareLayout(state.doc);
  assertPreserved(state);
  assert.equal(state.doc.documentElement.contains(state.hooks.home), false);
  assert.equal(state.doc.documentElement.contains(state.custom), true, 'Unrelated authored navigation remains.');
  assert.equal(state.custom.getAttribute('href'), 'rules.html');
  assert.equal(state.picker.parentElement, null, 'The empty former picker wrapper is removed.');
  const filters = state.doc.querySelector('[data-bg-filters]'), clear = state.doc.querySelector('[data-bg-clear]');
  prepareLayout(state.doc);
  assertPreserved(state);
  assert.equal(state.doc.querySelector('[data-bg-filters]'), filters);
  assert.equal(state.doc.querySelector('[data-bg-clear]'), clear);
});

test('legacy navigation disappears only after its authored links have all moved or been removed', () => {
  const state = fixture({customNavigation: false});
  prepareLayout(state.doc);
  assertPreserved(state);
  assert.equal(state.navigation.parentElement, null);
});

test('a compact source template keeps its existing menu, controls, heading and action nodes', () => {
  const state = fixture({modern: true});
  const filters = state.doc.querySelector('[data-bg-filters]'), clear = state.doc.querySelector('[data-bg-clear]');
  prepareLayout(state.doc);
  assertPreserved(state);
  assert.equal(state.doc.querySelector('[data-bg-filters]'), filters);
  assert.equal(state.doc.querySelector('[data-bg-clear]'), clear);
  assert.equal(state.doc.documentElement.contains(state.custom), true);
});
