export const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (className) node.className = className;
  return node;
};
export function icon(name) {
  const node = el('span', null, 'icon');
  node.dataset.icon = name;
  node.setAttribute('aria-hidden', 'true');
  return node;
}
export function helpHint(text, label = 'Help') {
  const hint = el('details', null, 'field-help');
  const summary = el('summary');
  summary.setAttribute('aria-label', label);
  summary.title = label;
  summary.append(icon('circle-question'));
  hint.append(summary, el('p', text));
  return hint;
}
export function button(label, action, className = '', iconName) {
  const node = el('button', label, className);
  node.type = 'button';
  if (iconName) node.prepend(icon(iconName));
  if (action) node.addEventListener('click', action);
  return node;
}
export function display(value) {
  if (Array.isArray(value)) return value.join(' · ');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value == null || value === '') return '—';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}
export function download(name, content, type = 'text/plain') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const link = el('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// Kept for existing imports; archive encoding has no DOM dependency.
export { tarFiles } from '../core/archive.js';
