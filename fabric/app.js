// Optional presentation layer. The API still returns ordinary records and arrays.
import { knott } from '../knott/core/knott.js?v=0.6.0-rc.5&patch=1.5.0-alpha.4';
import { isEntryOnly, knotHref, normalizeBasePath, stringPath } from '../knott/core/routes.js';
import { escapeHTML, renderKnotDetails } from '../knott/core/content.js?v=1.5.0-alpha.2';
import { resolveRelations, showRelation } from '../knott/core/relations.js?v=1.5.0-alpha.2';
import { referenceSpecs, structuredText } from '../knott/core/structured-list.js';
import { hasFieldValue } from '../knott/core/field-values.js?v=04.14.1';
import {applyReferenceSettings} from '../knott/core/reference-themes.js?v=1.5.0-alpha.2';
import {applyThemeChromeSettings} from '../knott/core/theme-chrome.js?v=1.5.0-alpha.2';

export function displayValue(value) {
  if (value === null || value === undefined || value === '') return '—';
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export async function loadString(store, name, { basePath = '/', snapshot } = {}) {
  const config = await store.config(), strings = config.strings ?? {};
  const key = name || config.fabric?.string || Object.keys(strings)[0];
  basePath = normalizeBasePath(basePath);
  if (!key) return { title: config.project?.name || 'Knott', columns: [], rows: [], records: [], links: [], references: {}, referenceFields: {}, config, schema: { fields: [] }, string: '', primary: 'id', basePath };
  if (!Object.hasOwn(strings, key)) throw new Error(`String not found: ${key}`);
  const [schema, records] = snapshot ? [snapshot.schema, snapshot.records] : await Promise.all([store.schema(key), store.get(key)]);
  const primary = schema.presentation?.primary || schema.fields.find(field=>field.type!=='relation')?.name || 'id';
  const keys = [...new Set([primary, ...(schema.presentation?.secondary ?? [])])];
  const columns = keys.map(key => ({ key, label: schema.fields.find(field => field.name === key)?.label || key }));
  const references = {}, referenceFields = {}, relatedStrings = new Map();
  for (const {field,key:referenceKey} of referenceSpecs(schema)) {
    if (!relatedStrings.has(field.string)) {
      relatedStrings.set(field.string, field.string === key
        ? Promise.resolve([records, schema])
        : Promise.all([store.get(field.string), store.schema(field.string)]));
    }
    const [related, structure] = await relatedStrings.get(field.string);
    const labelKey = field.display || structure.presentation?.primary || structure.fields.find(field=>field.type!=='relation')?.name || 'id';
    const labels = Object.fromEntries(related.map(record => [record.id, {
      label: displayValue(hasFieldValue(record[labelKey]) ? record[labelKey] : record.id),
      href: knotHref(config, field.string, record, { basePath })
    }]));
    referenceFields[referenceKey] = labels;
    // Retain the original per-String map for existing custom renderers. Each
    // source field has its own map so independent display choices stay distinct.
    references[field.string] ??= labels;
  }
  const relations = await resolveRelations(store,key,schema,{basePath,config,records});
  const rows = records.map(record => columns.map((column, index) => {
    const field = schema.fields.find(field => field.name === column.key);
    if (field?.type==='relation') return showRelation(field,record,schema)?(relations.get(field.name)?.get(record.id)||[]).map(item=>item.label).join(', '):'';
    if(field?.type==='structured-list')return structuredText(field,record[column.key],referenceFields)||'—';
    const value = field?.type === 'reference' ? referenceFields[field.name]?.[record[column.key]]?.label ?? record[column.key] : record[column.key];
    return index === 0 && (value == null || value === '' || (Array.isArray(value) && !value.length)) ? displayValue(record.id) : displayValue(value);
  }));
  const links = records.map(record => knotHref(config, key, record, { basePath }));
  return { title: strings[key].label || key, columns, rows, records, links, references, referenceFields, relations, config, schema, string: key, primary, basePath };
}

const e = escapeHTML;
function recordHref(model, index) {
  return isEntryOnly(model.records?.[index]) ? null : model.links?.[index] || null;
}
function titleHTML(model, row, index) {
  const href = recordHref(model, index);
  return href ? `<a class="knot-link" href="${e(href)}" data-knot-index="${index}">${e(row[0])}</a>` : `<span>${e(row[0])}</span>`;
}

/** Pure HTML renderer shared with the static publisher. No browser or framework needed. */
export function renderCollectionHTML(model, view = 'list') {
  if (!model.rows.length) return '<p class="empty-value">No records.</p>';
  if (view === 'table') return `<div class="table-scroll" tabindex="0" role="region" aria-label="${e(model.title)} table"><table><thead><tr>${model.columns.map(column => `<th scope="col">${e(column.label)}</th>`).join('')}</tr></thead><tbody>${model.rows.map((row, index) => `<tr>${row.map((value, column) => column === 0 ? `<th scope="row">${titleHTML(model, row, index)}</th>` : `<td>${e(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const tag = view === 'editorial' ? 'ol' : 'ul';
  return `<${tag} class="knot-list">${model.rows.map((row, index) => {
    const title = titleHTML(model, row, index);
    if (view !== 'editorial') return `<li>${title}</li>`;
    const details = model.columns.slice(1).map((column, i) => `<div><dt>${e(column.label)}</dt><dd>${e(row[i + 1])}</dd></div>`).join('');
    return `<li><div><div class="knot-title">${title}</div>${details ? `<dl class="knot-details">${details}</dl>` : ''}</div></li>`;
  }).join('')}</${tag}>`;
}

function element(doc, tag, text, className) {
  const node = doc.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function titleNode(doc, model, row, index) {
  const href = recordHref(model, index);
  const node = element(doc, href ? 'a' : 'span', row[0], href ? 'knot-link' : undefined);
  if (href) { node.setAttribute('href', href); node.setAttribute('data-knot-index', String(index)); }
  return node;
}

// DOM equivalent for source previews; text always enters through textContent.
export function renderKnots(doc, model, view) {
  if (view === 'table') {
    const wrap = element(doc, 'div', undefined, 'table-scroll');
    wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', `${model.title} table`);
    const table = element(doc, 'table'), head = element(doc, 'thead'), header = element(doc, 'tr');
    for (const column of model.columns) { const th = element(doc, 'th', column.label); th.scope = 'col'; header.append(th); }
    head.append(header);
    const body = element(doc, 'tbody');
    model.rows.forEach((row, index) => {
      const tr = element(doc, 'tr');
      row.forEach((value, i) => {
        const cell = element(doc, i === 0 ? 'th' : 'td', i === 0 ? undefined : value);
        if (i === 0) { cell.scope = 'row'; cell.append(titleNode(doc, model, row, index)); }
        tr.append(cell);
      });
      body.append(tr);
    });
    table.append(head, body); wrap.append(table); return wrap;
  }
  const list = element(doc, view === 'editorial' ? 'ol' : 'ul', undefined, 'knot-list');
  model.rows.forEach((row, index) => {
    const item = element(doc, 'li');
    if (view === 'editorial') {
      const content = element(doc, 'div'), title = element(doc, 'div', undefined, 'knot-title');
      title.append(titleNode(doc, model, row, index)); content.append(title);
      const details = element(doc, 'dl', undefined, 'knot-details');
      model.columns.slice(1).forEach((column, i) => {
        const pair = element(doc, 'div'); pair.append(element(doc, 'dt', column.label), element(doc, 'dd', row[i + 1])); details.append(pair);
      });
      if (model.columns.length > 1) content.append(details);
      item.append(content);
    } else item.append(titleNode(doc, model, row, index));
    list.append(item);
  });
  return list;
}

function previewKnot(root, model, index, trigger) {
  const record = model.records[index];
  if (!Number.isInteger(index) || !record || !recordHref(model, index)) return;
  const doc = root.ownerDocument, dialog = element(doc, 'dialog', undefined, 'knot-preview');
  const heading = element(doc, 'div', undefined, 'preview-heading'), title = element(doc, 'h2', model.rows[index][0]);
  title.id = 'knot-preview-title'; dialog.setAttribute('aria-labelledby', title.id);
  const close = element(doc, 'button', 'Close', 'quiet-button'); close.type = 'button';
  const closeDialog = () => { dialog.close(); dialog.remove(); trigger.focus(); };
  close.addEventListener('click', closeDialog); heading.append(title, close);
  const body = element(doc, 'div', undefined, 'preview-body');
  const labelsOnly = maps => Object.fromEntries(Object.entries(maps || {}).map(([name, records]) => [name, Object.fromEntries(Object.entries(records).map(([id, entry]) => [id, { label: entry.label }]))]));
  body.innerHTML = renderKnotDetails(model.schema, record, {
    basePath: model.basePath,
    references: labelsOnly(model.references),
    referenceFields: labelsOnly(model.referenceFields),
    relations: new Map([...model.relations||[]].map(([name,byID])=>[name,new Map([...byID].map(([id,items])=>[id,items.map(item=>({...item,href:null}))]))]))
  });
  const footer = element(doc, 'div', undefined, 'preview-footer');
  footer.append(element(doc, 'span', 'Source preview', 'preview-label'));
  footer.append(element(doc, 'code', recordHref(model, index), 'page-path'));
  const hint = element(doc, 'details', undefined, 'preview-help'), summary = element(doc, 'summary', '?');
  summary.setAttribute('aria-label', 'About source previews');
  hint.append(summary, element(doc, 'p', 'Publishing creates this page at its clean URL. This preview includes local drafts.'));
  footer.append(hint); dialog.append(heading, body, footer); doc.body.append(dialog);
  dialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
  dialog.addEventListener('click', event => { if (event.target === dialog) { const box = dialog.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeDialog(); } });
  dialog.showModal(); close.focus();
}

// No build is needed for source editing and preview. The published HTML is already complete.
export function mountIndex(root, store = knott, {thread, published = false, basePath: suppliedBase} = {}) {
  const doc = root.ownerDocument, title = root.querySelector('#title'), status = root.querySelector('#status'), target = root.querySelector('#knots');
  let revision = 0, model = null, prepared, lastSource, lastSchema, lastRecords, disposed = false;
  const basePath = suppliedBase || root.dataset.base || new URL('../', import.meta.url).pathname;
  const click = event => {
    if (event.button && event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const trigger = event.target.closest?.('[data-knot-index]');
    if (!trigger || !model || !root.contains(trigger)) return;
    const index = Number(trigger.getAttribute('data-knot-index'));
    if (!Number.isInteger(index) || !model.records[index] || !recordHref(model, index)) return;
    event.preventDefault(); previewKnot(root, model, index, trigger);
  };
  if (!published) root.addEventListener?.('click', click);
  async function render(snapshot) {
    const current = ++revision;
    try {
      let next;
      if (thread) {
        if (!snapshot || snapshot.status === 'loading') return;
        if (snapshot.status === 'error') throw new Error(snapshot.error);
        const data = thread.sourceSnapshot();
        if (!data) throw new Error('Thread source is unavailable.');
        if (!prepared || data.records !== lastSource || data.schema !== lastSchema) {
          lastSource=data.records; lastSchema=data.schema;
          prepared=loadString(store,thread.source,{basePath,snapshot:data}).then(full=>({full,indices:new Map(full.records.map((record,i)=>[record.id,i]))}));
          lastRecords=undefined;
        }
        const {full,indices}=await prepared;
        if (current !== revision) return;
        // Keep the full model prepared once per source revision. The Thread
        // supplies the matching records; map them to the existing row model.
        const positions=snapshot.records.map(record=>indices.get(record.id));
        if (positions.some(i=>i===undefined)) throw new Error('Thread and collection snapshot differ.');
        if (lastRecords && lastRecords.length===snapshot.records.length && lastRecords.every((r,i)=>r===snapshot.records[i])) return;
        lastRecords=snapshot.records;
        next={...full,records:snapshot.records,rows:positions.map(i=>full.rows[i]),links:positions.map(i=>full.links[i])};
      } else next = await loadString(store, root.dataset.string, { basePath });
      if (current !== revision) return;
      model = next;
      const selectedTheme = root.dataset.theme || model.config.fabric?.theme || 'index';
      applyReferenceSettings(doc,model.config,selectedTheme);
      applyThemeChromeSettings(doc,model.config,selectedTheme);
      const view = root.dataset.view || ({ index: 'list', editorial: 'editorial', table: 'table' }[selectedTheme] || 'list');
      const style = doc.getElementById?.('theme-style');
      if (style && /^[a-z][a-z0-9_-]*$/.test(selectedTheme)) style.href = `${model.basePath}fabric/themes/${selectedTheme}/style.css`;
      title.textContent = model.title; doc.title = model.title; target.replaceChildren();
      if (model.rows.length) target.append(renderKnots(doc, model, view));
      status.textContent = model.rows.length ? '' : 'No records.'; status.hidden = !!model.rows.length;
    } catch (error) {
      if (current !== revision) return;
      prepared=undefined;lastRecords=undefined;model=null;target.replaceChildren(); status.hidden = false; status.textContent = `Could not load data: ${error.message}`;
    }
  }
  const stopThread = thread?.subscribe(snapshot=>render(snapshot),{immediate:false});
  const unsubscribe = store.subscribe('*', event=>{
    if(disposed)return;
    if(!thread)return render();
    // Source revisions are handled by the Thread. Related labels, routes and
    // project presentation still need the established full model refresh.
    if(event?.string===thread.source)return;
    prepared=undefined;lastRecords=undefined;
    return render(thread.snapshot());
  });
  const ready = thread ? thread.ready().then(()=>{if(!disposed)return render(thread.snapshot());}).catch(error=>{if(!disposed){target.replaceChildren();status.hidden=false;status.textContent=error.message;}}) : render();
  return { ready, dispose() { if(disposed)return;disposed=true;revision++;unsubscribe();stopThread?.();root.removeEventListener?.('click', click); } };
}

/** Mount opted-in standard Fabric collection views using the embed loader's registry. */
const connectedRoots = new WeakSet();
export async function mountConnectedCollections(scope, {knott:store, threads, basePath='/', pathname=globalThis.location?.pathname, published=!!scope.querySelector?.('meta[name="knott-built"]')} = {}) {
  const disposers=[];
  const roots=[...scope.querySelectorAll('main[data-string][data-view][data-knott-thread]')];
  if(scope.matches?.('main[data-string][data-view][data-knott-thread]'))roots.unshift(scope);
  for(const root of roots){
    if(connectedRoots.has(root))continue;
    connectedRoots.add(root);
    let mounted;
    disposers.push(()=>{mounted?.dispose();connectedRoots.delete(root);});
    try{
      if(!root.querySelector('#knots')||!root.querySelector('#status')||!root.querySelector('#title'))throw new Error('A connected collection needs title, status and knots elements outside the publishing content slot.');
      const config=await store.config();
      // An explicit data-string wins. On built collection pages use their
      // actual route instead of accidentally selecting the homepage String.
      const path=pathname?.replace(/index\.html$/,'').replace(/\/?$/,'/');
      const route=published&&path?Object.keys(config.strings).find(key=>{const value=stringPath(config,key);return value!==null&&path===`${normalizeBasePath(basePath)}${value}/`;}):null;
      const source=root.dataset.string||route||config.fabric?.string||Object.keys(config.strings)[0];
      const thread=threads.open(root.dataset.knottThread,source);
      mounted=mountIndex(root,store,{thread,published,basePath});await mounted.ready;
    }catch(error){
      const status=root.querySelector('#status')||element(root.ownerDocument,'p');
      if(!root.contains(status))root.append(status);
      root.querySelector('#knots')?.replaceChildren();status.hidden=false;status.textContent=`Could not connect collection: ${error.message}`;
    }
  }
  return ()=>disposers.splice(0).forEach(dispose=>dispose());
}

if (typeof document !== 'undefined' && !document.querySelector('meta[name="knott-built"]')) {
  const root = document.querySelector('main[data-string][data-view]');
  if (root && root.dataset.knottThread === undefined) mountIndex(root);
}
