import {icon} from './icons.js?v=boardgames-01.9.1';

const modes = [
  {value: 'auto', label: 'Automatic', icon: 'automatic'},
  {value: 'light', label: 'Light', icon: 'sun'},
  {value: 'dark', label: 'Dark', icon: 'moon'}
];
const validMode = value => modes.some(mode => mode.value === value);
const mounted = new WeakMap();

export const appearanceKey = base => `knott:boardgames:appearance:${new URL(base).href}`;

/** A browser preference for this shelf, independent of content and Workbench. */
export function mountAppearance({document: doc = globalThis.document, base, storage} = {}) {
  const key = appearanceKey(base), previous = mounted.get(doc);
  let mode = previous?.key === key ? previous.mode : previous ? 'auto' : doc.documentElement.getAttribute('data-bg-mode');
  if (!validMode(mode)) mode = 'auto';
  previous?.cleanup();
  try {
    if (storage === undefined) storage = globalThis.localStorage;
    const saved = storage?.getItem(key);
    if (validMode(saved)) mode = saved;
  } catch { /* The choice still works for this page when storage is unavailable. */ }

  const state = {key, mode, cleanup: null}, listeners = [];
  let alive = true;
  const make = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.setAttribute('class', className);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const listen = (node, name, callback) => {
    node.addEventListener(name, callback);
    listeners.push(() => node.removeEventListener(name, callback));
  };
  const main = doc.querySelector('[data-bg-page]');
  const workbench = doc.querySelector('[data-bg-workbench]');
  const heading = main?.querySelector('.bg-heading') || doc.querySelector('.bg-masthead');
  const target = heading || doc.querySelector('.bg-site-nav') || workbench?.parentElement;
  let actions, createdActions = false, control, summary;
  const buttons = [];

  function apply(value) {
    state.mode = value;
    doc.documentElement.setAttribute('data-bg-mode', value);
    const current = modes.find(item => item.value === value);
    if (summary) {
      const label = `Appearance: ${current.label}`;
      summary.setAttribute('aria-label', label); summary.setAttribute('title', label);
      summary.replaceChildren(icon(doc, current.icon), make('span', 'bg-sr-only', label));
    }
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.bgMode === value));
  }
  function close(restoreFocus = false) {
    if (!control?.open) return;
    control.open = false;
    if (restoreFocus) summary.focus();
  }

  if (target) {
    actions = target.querySelector('.bg-masthead-actions');
    if (!actions) {
      actions = make('div', 'bg-masthead-actions'); target.append(actions); createdActions = true;
    }
    control = make('details', 'bg-appearance'); control.setAttribute('data-bg-appearance', '');
    summary = make('summary');
    const panel = make('div', 'bg-appearance-panel');
    panel.setAttribute('role', 'group'); panel.setAttribute('aria-label', 'Appearance');
    for (const item of modes) {
      const button = make('button'); button.setAttribute('type', 'button');
      button.setAttribute('data-bg-mode', item.value);
      button.append(icon(doc, item.icon), make('span', '', item.label));
      listen(button, 'click', () => {
        apply(item.value);
        try { storage?.setItem(key, item.value); } catch {}
        close(true);
      });
      buttons.push(button); panel.append(button);
    }
    control.append(summary, panel); actions.prepend(control);
    if (workbench && workbench.parentElement !== actions) actions.append(workbench);
    listen(doc, 'pointerdown', event => {
      if (control.open && !control.contains(event.target)) close();
    });
    listen(doc, 'keydown', event => {
      if (event.key === 'Escape' && control.open) { event.preventDefault(); close(true); }
    });
  }
  apply(mode);
  state.cleanup = () => {
    if (!alive) return;
    alive = false; listeners.forEach(dispose => dispose());
    control?.remove();
    if (createdActions) {
      if (workbench?.parentElement === actions) actions.after(workbench);
      if (!actions.children.length) actions.remove();
    }
    if (mounted.get(doc) === state) mounted.delete(doc);
  };
  mounted.set(doc, state);
  return state.cleanup;
}
