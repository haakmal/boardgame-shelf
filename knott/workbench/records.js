import { el, button } from './dom.js';

function tableFrame(label, title, columns, className) {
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
  for (const label of columns) {
    const cell = el('th', label);
    cell.scope = 'col';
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
    if (!event.target.closest('button') && !window.getSelection?.()?.toString()) onOpen();
  });
}

/** Render supplied records; the Workbench owns filtering, selection and editing. */
export function recordView({
  schema, records, selected, view, fullDetails, label, fieldValue, onOpen
}) {
  const primary = schema.presentation?.primary || schema.fields[0]?.name || 'id';
  const configured = schema.presentation?.secondary || [];
  const columns = [...new Set([
    primary,
    ...configured,
    ...(fullDetails ? schema.fields.map(field => field.name) : [])
  ])];
  const labelOf = name => schema.fields.find(field => field.name === name)?.label || name;

  if (view === 'table') {
    const { wrapper, body } = tableFrame(`${label} table`, 'Knots', columns.map(labelOf), 'data-table');
    for (const knot of records) {
      const row = el('tr');
      row.classList.toggle('active', selected === knot.id);
      columns.forEach((name, index) => {
        const cell = el('td');
        cell.dataset.label = labelOf(name);
        cell.dataset.field = name;
        if (index === 0) {
          const select = button(fieldValue(knot, name), () => onOpen(knot));
          select.setAttribute('aria-label', `Inspect ${fieldValue(knot, name)}`);
          if (selected === knot.id) select.setAttribute('aria-current', 'true');
          cell.append(select);
        } else {
          cell.textContent = fieldValue(knot, name);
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
export function fieldsTable({ fields, query, label, selected, onOpen }) {
  const { wrapper, body } = tableFrame(`${label} fields table`, 'Fields', ['Field', 'Type', 'Key'], 'data-table fields-table');
  fields.forEach((field, index) => {
    if (!`${field.label || ''} ${field.name} ${field.type}`.toLowerCase().includes(query)) return;
    const label = field.label || field.name;
    const row = el('tr');
    const name = el('td');
    const select = button(label, () => onOpen(index));
    row.classList.toggle('active', selected === index);
    select.setAttribute('aria-label', `Edit ${label}`);
    if (selected === index) select.setAttribute('aria-current', 'true');
    name.append(select);
    row.append(name, el('td', field.type, 'field-list-type'), el('td', field.name, 'field-list-key'));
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
