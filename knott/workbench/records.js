import { el, button, icon } from './dom.js';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export function nextSort(current, key) {
  return current?.key !== key ? {key, direction:'ascending'} : current.direction === 'ascending' ? {key, direction:'descending'} : null;
}
export function sortItems(items, sort, valueOf) {
  if (!sort || !['ascending','descending'].includes(sort.direction)) return items;
  const direction = sort.direction === 'ascending' ? 1 : -1;
  const empty = value => value == null || (typeof value==='string' && !value.trim()) || (Array.isArray(value) && !value.length);
  return [...items].sort((a,b) => {
    const x=valueOf(a,sort.key), y=valueOf(b,sort.key);
    if (empty(x) || empty(y)) return Number(empty(x))-Number(empty(y));
    return direction * ((typeof x === 'number' && typeof y === 'number') || (typeof x === 'boolean' && typeof y === 'boolean') ? Number(x)-Number(y) : collator.compare(String(x),String(y)));
  });
}
export function recordColumns(schema, fullDetails) {
  const primary = schema.presentation?.primary || schema.fields.find(field=>field.type!=='relation')?.name || 'id';
  const configured = schema.presentation?.columns ?? schema.presentation?.secondary ?? [];
  const chosen = Array.isArray(schema.presentation?.columns) ? configured : fullDetails ? [...configured, ...schema.fields.map(field=>field.name)] : configured;
  return [...new Set([primary,...schema.fields.map(field=>field.name).filter(name=>chosen.includes(name)),...chosen.filter(name=>name==='id')])];
}
export function recordSortValue(schema, record, name, fieldValue) {
  const field=schema.fields.find(item=>item.name===name);
  if (field?.type==='relation') { const label=fieldValue(record,name);return label==='—'?null:label; }
  const raw=record[name];
  if (raw==null || (typeof raw==='string' && !raw.trim()) || (Array.isArray(raw)&&!raw.length)) return null;
  if (field?.type==='reference' || field?.type==='list') return fieldValue(record,name);
  return raw;
}
function tableFrame(label, title, columns, className, sort, onSort) {
  const wrapper = el('div', null, 'table-wrap');
  wrapper.tabIndex = 0;
  wrapper.setAttribute('role', 'region');
  wrapper.setAttribute('aria-label', label);

  const table = el('table', null, className);
  table.dataset.columns = String(columns.length);
  table.style.setProperty('--table-columns', String(columns.length));
  table.setAttribute('aria-label', title);
  const head = el('thead');
  const row = el('tr');
  for (const {key,label} of columns) {
    const cell = el('th');
    if (onSort) {
      const active=sort?.key===key ? sort.direction : 'none';
      cell.setAttribute('aria-sort',active);
      const next=nextSort(sort,key);
      const control=button('',()=>onSort(key),'sort-heading');
      control.dataset.sortKey=key;
      control.setAttribute('aria-label',`${label}: ${next ? 'sort '+next.direction : 'restore original order'}`);
      control.title=`${label}: ${next ? 'sort '+next.direction : 'restore original order'}`;
      const glyph=el('span',null,'sort-glyph');glyph.setAttribute('aria-hidden','true');
      if(active==='none')glyph.append(icon('arrow-up'),icon('arrow-down'));else glyph.append(icon(active==='ascending'?'arrow-up':'arrow-down'));
      control.append(el('span',label,'sort-label'),glyph);cell.append(control);
    } else cell.textContent=label;
    cell.scope = 'col';
    cell.title = label;
    row.append(cell);
  }
  head.append(row);
  const body = el('tbody');
  table.append(head, body);
  wrapper.append(table);
  return { wrapper, body };
}

function activateRow(row, onOpen) {
  row.addEventListener('click', event => {
    if (!event.target.closest('button') && !event.target.closest('.table-cell-value.is-overflowing') && !window.getSelection?.()?.toString()) onOpen();
  });
}

function tableValue(value, label) {
  const node = el('span', value, 'table-cell-value');
  node.dataset.label = label;
  return node;
}

/** Mount after rendering; keep the fades in sync with the remaining scroll range. */
export function observeTableValues(root) {
  const values = [...root.querySelectorAll('.table-cell-value')];
  if (!values.length) return () => {};
  const listeners = new AbortController();
  const drags = new Map();
  const update = node => {
    const maximum = node.scrollWidth - node.clientWidth;
    const overflowing = node.clientWidth > 0 && maximum > 0;
    const position = Math.max(0, Math.min(maximum, node.scrollLeft || 0));
    node.classList.toggle('is-overflowing', overflowing);
    // Allow for fractional scroll offsets and browser rounding at the end.
    node.classList.toggle('has-more-left', overflowing && position > 0.5);
    node.classList.toggle('has-more-right', overflowing && maximum - position > 0.5);
    if (overflowing) {
      node.setAttribute('tabindex', '0');
      node.setAttribute('role', 'group');
      node.setAttribute('aria-label', `${node.dataset.label}. Scroll horizontally or use Left and Right arrow keys for the full value.`);
    } else {
      node.removeAttribute('tabindex');
      node.removeAttribute('role');
      node.removeAttribute('aria-label');
    }
  };
  const options = { signal: listeners.signal };
  const endDrag = (node, event) => {
    const drag = drags.get(node);
    if (!drag || (event && event.pointerId !== drag.id)) return;
    drags.delete(node);
    node.classList.toggle('is-dragging', false);
    if (node.hasPointerCapture?.(drag.id)) node.releasePointerCapture(drag.id);
  };
  for (const node of values) {
    node.addEventListener('scroll', () => update(node), { ...options, passive: true });
    node.addEventListener('keydown', event => {
      if (!node.closest('.is-overflowing') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const offsets = { ArrowLeft: -40, ArrowRight: 40 };
      const maximum = node.scrollWidth - node.clientWidth;
      if (event.key === 'Home') node.scrollLeft = 0;
      else if (event.key === 'End') node.scrollLeft = maximum;
      else if (Object.hasOwn(offsets, event.key)) node.scrollLeft = Math.max(0, Math.min(maximum, (node.scrollLeft || 0) + offsets[event.key]));
      else return;
      event.preventDefault();
      update(node);
    }, options);
    node.addEventListener('pointerdown', event => {
      // Leave touch/pen scrolling native and modified mouse gestures available for selection.
      if (event.pointerType !== 'mouse' || event.button !== 0 || event.isPrimary === false || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || !node.closest('.is-overflowing')) return;
      if (typeof node.setPointerCapture !== 'function') return;
      try { node.setPointerCapture(event.pointerId); } catch { return; }
      drags.set(node, { id: event.pointerId, x: event.clientX, position: node.scrollLeft || 0 });
      node.classList.toggle('is-dragging', true);
      event.preventDefault();
      node.focus({ preventScroll: true });
    }, options);
    node.addEventListener('pointermove', event => {
      const drag = drags.get(node);
      if (!drag || event.pointerId !== drag.id) return;
      node.scrollLeft = Math.max(0, Math.min(node.scrollWidth - node.clientWidth, drag.position + drag.x - event.clientX));
      update(node);
    }, options);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      node.addEventListener(type, event => endDrag(node, event), options);
    }
    update(node);
  }
  const observer = typeof ResizeObserver === 'function'
    ? new ResizeObserver(entries => entries.forEach(({ target }) => {
      update(target);
      if (!target.closest('.is-overflowing')) endDrag(target);
    }))
    : null;
  values.forEach(node => observer?.observe(node));
  // A font can change text width without changing the cell's border box.
  root.ownerDocument?.fonts?.ready?.then(() => {
    if (!listeners.signal.aborted) values.forEach(update);
  }).catch(() => {});
  return () => {
    listeners.abort();
    observer?.disconnect();
    for (const node of drags.keys()) endDrag(node);
  };
}

/** Render supplied records; the Workbench owns filtering, selection and editing. */
export function recordView({
  schema, records, selected, view, fullDetails, label, fieldValue, onOpen, sort, onSort
}) {
  const columns = recordColumns(schema,fullDetails);
  const primary = columns[0];
  const activeSort=sort && columns.includes(sort.key)?sort:null;
  records=sortItems(records,activeSort,(record,key)=>recordSortValue(schema,record,key,fieldValue));
  const labelOf = name => schema.fields.find(field => field.name === name)?.label || name;

  if (view === 'table') {
    const { wrapper, body } = tableFrame(`${label} table`, 'Knots', columns.map(key=>({key,label:labelOf(key)})), 'data-table', activeSort, onSort);
    for (const knot of records) {
      const row = el('tr');
      const recordLabel = fieldValue(knot, primary);
      row.classList.toggle('active', selected === knot.id);
      columns.forEach((name, index) => {
        const cell = el('td');
        cell.dataset.label = labelOf(name);
        cell.dataset.field = name;
        if (index === 0) {
          const select = button(recordLabel, () => onOpen(knot));
          select.title = recordLabel;
          select.setAttribute('aria-label', `Inspect ${recordLabel}`);
          if (selected === knot.id) select.setAttribute('aria-current', 'true');
          cell.append(select);
        } else {
          cell.append(tableValue(fieldValue(knot, name), `${labelOf(name)} for ${recordLabel}`));
        }
        row.append(cell);
      });
      activateRow(row, () => onOpen(knot));
      body.append(row);
    }
    return wrapper;
  }

  // List is explicit. Table retains its columns at every viewport width.
  const list = el('div', null, 'record-list');
  for (const knot of records) {
    const row = button('', () => onOpen(knot), `record${selected === knot.id ? ' active' : ''}`);
    row.setAttribute('aria-label', `Inspect ${fieldValue(knot, primary)}`);
    if (selected === knot.id) row.setAttribute('aria-current', 'true');
    const text = el('span', null, 'record-content');
    text.append(el('strong', fieldValue(knot, primary)));
    const values = el('span', null, 'record-fields');
    for (const name of columns.slice(1)) {
      const cell = el('span', null, 'record-field');
      cell.dataset.field = name;
      cell.append(el('span', labelOf(name), 'record-field-label'), el('span', fieldValue(knot, name)));
      values.append(cell);
    }
    if (columns.length > 1) text.append(values);
    row.append(text);
    list.append(row);
  }
  return list;
}

/** The Fields table uses the same accessible frame as the Knots table. */
export function fieldsTable({ fields, query, label, selected, onOpen, sort, onSort }) {
  const { wrapper, body } = tableFrame(`${label} fields table`, 'Fields', [{key:'label',label:'Field'},{key:'type',label:'Type'},{key:'name',label:'Key'}], 'data-table fields-table',sort,onSort);
  const indexed=fields.map((field,index)=>({field,index}));
  sortItems(indexed,sort,({field},key)=>key==='label'?field.label||field.name:field[key]).forEach(({field,index}) => {
    if (!`${field.label || ''} ${field.name} ${field.type}`.toLowerCase().includes(query)) return;
    const label = field.label || field.name;
    const row = el('tr');
    const name = el('td');
    const select = button(label, () => onOpen(index));
    select.title = label;
    row.classList.toggle('active', selected === index);
    select.setAttribute('aria-label', `Edit ${label}`);
    if (selected === index) select.setAttribute('aria-current', 'true');
    name.append(select);
    const type = el('td', null, 'field-list-type'), key = el('td', null, 'field-list-key');
    type.append(tableValue(field.type, `Type for ${label}`));
    key.append(tableValue(field.name, `Key for ${label}`));
    row.append(name, type, key);
    activateRow(row, () => onOpen(index));
    body.append(row);
  });

  if (!body.children.length) {
    const row = el('tr');
    const cell = el('td', query ? 'No matching fields' : 'No fields', 'empty');
    cell.colSpan = 3;
    row.append(cell);
    body.append(row);
  }
  return wrapper;
}
