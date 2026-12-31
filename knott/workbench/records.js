import { el, button, icon } from './dom.js';
import {summaryText} from './reference-summary.js?v=1.5.0-alpha.2';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export function nextSort(current, key) {
  return current?.key !== key ? {key, direction:'ascending'} : current.direction === 'ascending' ? {key, direction:'descending'} : null;
}
export function sortItems(items, sort, valueOf) {
  if (!sort || !['ascending','descending'].includes(sort.direction)) return items;
  const direction = sort.direction === 'ascending' ? 1 : -1;
  const empty = value => value == null || (typeof value==='string' && !value.trim()) || (Array.isArray(value) && !value.length);
  return items.map(item=>({item,value:valueOf(item,sort.key)})).sort((a,b) => {
    const x=a.value, y=b.value;
    if (empty(x) || empty(y)) return Number(empty(x))-Number(empty(y));
    return direction * ((typeof x === 'number' && typeof y === 'number') || (typeof x === 'boolean' && typeof y === 'boolean') ? Number(x)-Number(y) : collator.compare(String(x),String(y)));
  }).map(entry=>entry.item);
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
  if (['reference','list','structured-list'].includes(field?.type)) return fieldValue(record,name);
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
    if (!event.target.closest('button') && !event.target.closest('.table-cell-value.is-overflowing') && !window.getSelection?.()?.toString()) onOpen(event);
  });
}

function tableValue(value, label, parts) {
  const node = el('span', value, 'table-cell-value');
  node.dataset.label = label;
  if(parts){node.replaceChildren();for(const part of parts){const span=el('span',part.text,part.kind==='reference'?'table-reference':part.kind==='missing'?'table-reference-missing':'');if(part.kind==='missing')span.title='Unresolved Field reference';node.append(span);}}
  return node;
}

/** Cache derived values for one immutable collection snapshot. */
export function createRecordIndex(records, relatedKeys, fieldValue) {
  const values = new WeakMap(), searchable = new WeakMap();
  function value(record, name) {
    let fields = values.get(record);
    if (!fields) { fields = new Map(); values.set(record, fields); }
    if (!fields.has(name)) fields.set(name, fieldValue(record, name));
    return fields.get(name);
  }
  return {value, filter(query) {
    if (!query) return records;
    return records.filter(record => {
      if (!searchable.has(record)) searchable.set(record, [JSON.stringify(record), ...relatedKeys.map(key=>value(record,key))].join(' ').toLowerCase());
      return searchable.get(record).includes(query);
    });
  }};
}

/** Keep cell interactions on the container; measure all widths before changing layout. */
export function observeTableValues(root) {
  const values = [...root.querySelectorAll('.table-cell-value')];
  if (!values.length) return () => {};
  const members = new Set(values), listeners = new AbortController(), drags = new Map(), states = new WeakMap();
  const measure = node => {
    const width = node.clientWidth, maximum = node.scrollWidth - width;
    const overflowing = width > 0 && maximum > 0;
    const position = Math.max(0, Math.min(maximum, node.scrollLeft || 0));
    return {overflowing, left:overflowing && position > 0.5, right:overflowing && maximum-position > 0.5};
  };
  const apply = (node, state) => {
    const previous = states.get(node);
    for (const [key, cls] of [['overflowing','is-overflowing'],['left','has-more-left'],['right','has-more-right']]) {
      if (previous?.[key] !== state[key]) node.classList.toggle(cls,state[key]);
    }
    if (previous?.overflowing !== state.overflowing) {
      if (state.overflowing) {
        node.setAttribute('tabindex','0'); node.setAttribute('role','group');
        node.setAttribute('aria-label',`${node.dataset.label}. Scroll horizontally or use Left and Right arrow keys for the full value.`);
      } else {
        node.removeAttribute('tabindex'); node.removeAttribute('role'); node.removeAttribute('aria-label');
      }
    }
    states.set(node,state);
  };
  const endDrag = (node, event) => {
    const drag = drags.get(node);
    if (!drag || (event && event.pointerId !== drag.id)) return;
    drags.delete(node);
    node.classList.toggle('is-dragging',false);
    if (node.hasPointerCapture?.(drag.id)) node.releasePointerCapture(drag.id);
  };
  const batch = nodes => {
    const measurements = nodes.map(node=>[node,measure(node)]);
    for (const [node,state] of measurements) { apply(node,state); if (!state.overflowing) endDrag(node); }
  };
  const update = node => batch([node]);
  const listen = (type, handler, options={}) => root.addEventListener(type,event=>{
    const node=event.target.closest?.('.table-cell-value');
    if (members.has(node)) handler(node,event);
  },{signal:listeners.signal,...options});
  // Element scroll does not bubble; capture it at the container instead.
  listen('scroll',node=>update(node),{capture:true,passive:true});
  listen('keydown',(node,event)=>{
    if (!node.closest('.is-overflowing') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const offsets={ArrowLeft:-40,ArrowRight:40};
    const maximum=node.scrollWidth-node.clientWidth;
    if (event.key==='Home') node.scrollLeft=0;
    else if (event.key==='End') node.scrollLeft=maximum;
    else if (Object.hasOwn(offsets,event.key)) node.scrollLeft=Math.max(0,Math.min(maximum,(node.scrollLeft||0)+offsets[event.key]));
    else return;
    event.preventDefault(); update(node);
  });
  listen('pointerdown',(node,event)=>{
    if (event.pointerType!=='mouse' || event.button!==0 || event.isPrimary===false || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || !node.closest('.is-overflowing')) return;
    if (typeof node.setPointerCapture!=='function') return;
    try { node.setPointerCapture(event.pointerId); } catch { return; }
    drags.set(node,{id:event.pointerId,x:event.clientX,position:node.scrollLeft||0});
    node.classList.toggle('is-dragging',true); event.preventDefault(); node.focus({preventScroll:true});
  });
  listen('pointermove',(node,event)=>{
    const drag=drags.get(node);
    if (!drag || event.pointerId!==drag.id) return;
    node.scrollLeft=Math.max(0,Math.min(node.scrollWidth-node.clientWidth,drag.position+drag.x-event.clientX)); update(node);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) listen(type,endDrag);
  batch(values);
  const observer=typeof ResizeObserver==='function' ? new ResizeObserver(entries=>{
    if (!listeners.signal.aborted) batch(entries.map(({target})=>target).filter(node=>members.has(node)));
  }) : null;
  values.forEach(node=>observer?.observe(node));
  root.ownerDocument?.fonts?.ready?.then(()=>{if(!listeners.signal.aborted) batch(values);}).catch(()=>{});
  return ()=>{ listeners.abort(); observer?.disconnect(); for(const node of drags.keys()) endDrag(node); };
}

const selections = new WeakMap();
/** Change just the previously selected and newly selected controls. */
export function updateRecordSelection(root, selected) {
  const state=selections.get(root);
  if (!state || state.selected===selected) return;
  for (const [id,active] of [[state.selected,false],[selected,true]]) {
    const entry=state.rows.get(id);
    if (!entry) continue;
    entry.row.classList.toggle('active',active);
    if (active) entry.control.setAttribute('aria-current','true');
    else entry.control.removeAttribute('aria-current');
  }
  state.selected=selected;
}

/** Render supplied records; the Workbench owns filtering, selection and editing. */
export function recordView({
  schema, records, selected, view, fullDetails, label, fieldValue, onOpen, sort, onSort, referenceSummary, multi=null
}) {
  const columns = recordColumns(schema,fullDetails);
  const primary = columns[0];
  const activeSort=sort && columns.includes(sort.key)?sort:null;
  records=sortItems(records,activeSort,(record,key)=>{const parts=view==='table'?referenceSummary?.(record,key):null;return parts?summaryText(parts):recordSortValue(schema,record,key,fieldValue);});
  const labels = new Map(schema.fields.map(field=>[field.name,field.label||field.name]));
  const labelOf = name => labels.get(name) || name;
  const rows = new Map();

  if (view === 'table') {
    const { wrapper, body } = tableFrame(`${label} table`, 'Knots', columns.map(key=>({key,label:labelOf(key)})), 'data-table', activeSort, onSort);
    if(multi){const table=wrapper.querySelector('table');table.classList.toggle('multi-table',true);const heading=el('th',null,'selection-column');heading.scope='col';heading.setAttribute('aria-label','Selection');table.querySelector('thead').children[0].prepend(heading);}
    for (const knot of records) {
      const row = el('tr');
      row.dataset.workbenchRow=knot.id;
      const primaryParts=referenceSummary?.(knot,primary);
      const recordLabel = primaryParts?summaryText(primaryParts):fieldValue(knot, primary);
      row.classList.toggle('active', multi ? multi.has(knot) : selected === knot.id);
      if(multi){const cell=el('td',null,'selection-column'), control=button('',event=>multi.toggle(knot,event));multi.decorate(control,knot,recordLabel);cell.append(control);row.append(cell);}
      columns.forEach((name, index) => {
        const cell = el('td');
        cell.dataset.label = labelOf(name);
        cell.dataset.field = name;
        if (index === 0) {
          const select = button(recordLabel, event => multi ? multi.toggle(knot,event) : onOpen(knot));
          select.title = recordLabel;
          if(primaryParts){select.replaceChildren();for(const part of primaryParts)select.append(el('span',part.text,part.kind==='reference'?'table-reference':part.kind==='missing'?'table-reference-missing':''));}
          select.setAttribute('aria-label', `Inspect ${recordLabel}`);
          if(multi){select.tabIndex=-1;select.setAttribute('aria-label',recordLabel);}
          else if (selected === knot.id) select.setAttribute('aria-current', 'true');
          cell.append(select);
          rows.set(knot.id,{row,control:select});
        } else {
          cell.append(tableValue(fieldValue(knot, name), `${labelOf(name)} for ${recordLabel}`, referenceSummary?.(knot,name)));
        }
        row.append(cell);
      });
      activateRow(row, event => multi ? multi.toggle(knot,event) : onOpen(knot));
      body.append(row);
    }
    selections.set(wrapper,{rows,selected});
    return wrapper;
  }

  // List is explicit. Table retains its columns at every viewport width.
  const list = el('div', null, 'record-list');
  for (const knot of records) {
    const row = button('', event => multi ? multi.toggle(knot,event) : onOpen(knot), `record${(multi ? multi.has(knot) : selected === knot.id) ? ' active' : ''}`);
    row.dataset.workbenchRow=knot.id;
    const recordLabel=fieldValue(knot,primary);
    row.setAttribute('aria-label', `Inspect ${recordLabel}`);
    rows.set(knot.id,{row,control:row});
    if (!multi && selected === knot.id) row.setAttribute('aria-current', 'true');
    const text = el('span', null, 'record-content');
    text.append(el('strong', recordLabel));
    const values = el('span', null, 'record-fields');
    for (const name of columns.slice(1)) {
      const cell = el('span', null, 'record-field');
      cell.dataset.field = name;
      cell.append(el('span', labelOf(name), 'record-field-label'), el('span', fieldValue(knot, name)));
      values.append(cell);
    }
    if (columns.length > 1) text.append(values);
    row.append(text);
    if(multi)multi.decorate(row,knot,recordLabel);
    list.append(row);
  }
  selections.set(list,{rows,selected});
  return list;
}

/** The Fields table uses the same accessible frame as the Knots table. */
export function fieldsTable({ fields, query, label, selected, onOpen, sort, onSort, multi=null }) {
  const { wrapper, body } = tableFrame(`${label} fields table`, 'Fields', [{key:'label',label:'Field'},{key:'type',label:'Type'},{key:'name',label:'Key'}], 'data-table fields-table',sort,onSort);
  if(multi){const table=wrapper.querySelector('table');table.classList.toggle('multi-table',true);const heading=el('th',null,'selection-column');heading.scope='col';heading.setAttribute('aria-label','Selection');table.querySelector('thead').children[0].prepend(heading);}
  const indexed=fields.map((field,index)=>({field,index}));
  sortItems(indexed,sort,({field},key)=>key==='label'?field.label||field.name:field[key]).forEach(({field,index}) => {
    if (!`${field.label || ''} ${field.name} ${field.type}`.toLowerCase().includes(query)) return;
    const label = field.label || field.name;
    const row = el('tr');
    row.dataset.workbenchRow=field.name;
    const name = el('td');
    const select = button(label, event => multi?multi.toggle(field,event):onOpen(index));
    select.title = label;
    row.classList.toggle('active', multi?multi.has(field):selected === index);
    if(multi){const cell=el('td',null,'selection-column'),control=button('',event=>multi.toggle(field,event));multi.decorate(control,field,label);cell.append(control);row.append(cell);select.tabIndex=-1;}
    select.setAttribute('aria-label', `Edit ${label}`);
    if (!multi&&selected === index) select.setAttribute('aria-current', 'true');
    name.append(select);
    const type = el('td', null, 'field-list-type'), key = el('td', null, 'field-list-key');
    type.append(tableValue(field.type, `Type for ${label}`));
    key.append(tableValue(field.name, `Key for ${label}`));
    row.append(name, type, key);
    activateRow(row, event => multi?multi.toggle(field,event):onOpen(index));
    body.append(row);
  });

  if (!body.children.length) {
    const row = el('tr');
    const cell = el('td', query ? 'No matching fields' : 'No fields', 'empty');
    cell.colSpan = multi?4:3;
    row.append(cell);
    body.append(row);
  }
  return wrapper;
}
