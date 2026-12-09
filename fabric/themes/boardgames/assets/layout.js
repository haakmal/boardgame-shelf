import {icon} from './icons.js?v=boardgames-01.9.1';

const addClass = (node, name) => {
  if (node) node.setAttribute('class', [...new Set(`${node.getAttribute('class') || ''} ${name}`.trim().split(/\s+/))].join(' '));
};

/** Upgrade the original homepage shell in place, retaining authored content. */
export function prepareLayout(doc) {
  const main = doc.querySelector('[data-bg-page]');
  if (!main) return {};
  const make = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.setAttribute('class', className);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const hook = name => doc.querySelector(`[data-bg-${name}]`);
  const heading = main.querySelector('.bg-heading'), nav = doc.querySelector('.bg-site-nav');
  const workbench = hook('workbench') || [...(nav?.querySelectorAll('a') || [])].find(link => /(?:^|\/)knott\/?(?:[?#].*)?$/.test(link.getAttribute('href') || ''));
  if (heading && workbench) {
    addClass(heading, 'bg-masthead'); addClass(workbench, 'bg-workbench');
    workbench.setAttribute('data-bg-workbench', '');
    workbench.setAttribute('aria-label', 'Workbench'); workbench.setAttribute('title', 'Workbench');
    workbench.replaceChildren(icon(doc, 'wrench'));
    (heading.querySelector('.bg-masthead-actions') || heading).append(workbench);
    if (main.dataset.bgPage === 'catalog') nav?.querySelector('[data-bg-home]')?.remove();
    if (nav && !nav.children.length) nav.remove();
  }
  if (main.dataset.bgPage !== 'catalog') return {};

  const toolbar = main.querySelector('.bg-toolbar');
  let filters = hook('filters'), summary = filters?.querySelector('summary'), count = hook('filter-count');
  if (toolbar) {
    if (!filters) {
      filters = make('details', 'bg-filters'); filters.setAttribute('data-bg-filters', '');
      summary = make('summary'); summary.append(icon(doc, 'filters'), make('span', '', 'Filters'));
      count = make('span', 'bg-filter-count'); count.setAttribute('data-bg-filter-count', ''); count.hidden = true;
      summary.append(count);
      filters.append(summary, make('div', 'bg-filter-panel'));
    }
    const panel = filters.querySelector('.bg-filter-panel');
    for (const node of [hook('players')?.closest('.bg-field'), hook('category')?.closest('.bg-field'), main.querySelector('.bg-neglect-control')]) {
      if (node && panel && node.parentElement !== panel) panel.append(node);
    }
    const search = hook('search')?.closest('.bg-search');
    if (search) {
      addClass(search.querySelector('span'), 'bg-sr-only');
      if (!search.querySelector('svg')) search.prepend(icon(doc, 'search'));
    }
    const pick = hook('pick'), view = main.querySelector('.bg-view-switch');
    toolbar.append(...[search, filters, pick, view].filter(Boolean));
    const status = hook('picker-status'), selection = hook('selection');
    if (status) {
      addClass(status, 'bg-picker-status'); status.id ||= 'bg-picker-status';
      if (pick) pick.setAttribute('aria-describedby', status.id);
    }
    toolbar.after(...[status, selection].filter(Boolean));
    // Only remove emptied original wrappers; keep unrelated authored nodes.
    const start = main.querySelector('.bg-picker-start');
    if (start && !start.children.length) start.remove();
    const picker = main.querySelector('.bg-picker');
    if (picker && !picker.children.length) picker.remove();
  }
  const selection = hook('selection');
  let clear = hook('clear');
  if (selection && !clear) {
    clear = make('button', 'bg-button bg-selection-close'); clear.type = 'button';
    clear.setAttribute('data-bg-clear', ''); clear.setAttribute('aria-label', 'Clear selection'); clear.title = 'Clear selection';
    clear.append(icon(doc, 'close')); selection.append(clear);
  }
  return {filters, summary, count, clear};
}
