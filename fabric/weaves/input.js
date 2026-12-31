/** Schema-driven Input controls. Save drafts first; optional explicit direct push. */
import {createSitePublisher} from "../../knott/core/site-publisher.js?v=04.14.1";
import {siteToast} from "../../knott/core/toast.js?v=04.9";
import { fieldVisible } from '../../knott/core/visibility.js';
import { assertRecords } from '../../knott/core/validation.js?v=1.5.0-alpha.2';
import { referenceChoices as sharedReferenceChoices } from '../../knott/core/references.js?v=04.14.1';
import { sameData } from '../../knott/core/layout.js';
import { fieldInputValue, fieldInputText, fieldLabel, hasFieldValue as present } from '../../knott/core/field-values.js?v=04.14.1';
import { inputControl, inputMode, inputField, resolveInputValues, resolveInputTarget, normaliseInputContext, loadRelatedSelection, relatedSelectionValue } from './input-config.js?v=0.6.0-rc.5&patch=1.5.0-alpha.2';

export { validateInputWeave } from './input-config.js?v=0.6.0-rc.5&patch=1.5.0-alpha.2';

const copy = value => structuredClone(value);
let sequence = 0;

/** The caller owns the root; cleanup removes listeners without clearing a newer mount. */
export async function mountInputWeave(root, {knott, writer, config, context = {}, preview, basePath, onResult, validate, select, isCurrent}) {
  const doc = root.ownerDocument || globalThis.document;
  const make = (tag, text, className) => {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const control = inputControl(config), mode = inputMode(config), compact = control !== 'form';
  let alive = true, busy = false, completed = false, client, schema, baseline, activeId = '', loadTicket = 0, storageReady = false;
  let direct=false;
  let suppliedContext, fixedTarget, valueOutput, simulated, syncTicket = 0, unsubscribe, publisher, receipt;
  const notifications = preview ? null : siteToast(doc);
  let controls = new Map(), touched = new Set(), fieldListeners = [], groups = [];
  let related = null, relatedOptions = null, relatedOwner, relatedIds = new Set(), relatedRows = [], relatedError = '';
  const listeners = [];
  const current = () => alive && isCurrent();
  function cleanup() { alive = false; loadTicket++; syncTicket++; unsubscribe?.(); fieldListeners.splice(0).forEach(dispose => dispose()); listeners.splice(0).forEach(dispose => dispose()); }
  function listen(node, type, handler, field = false) {
    node.addEventListener(type, handler);
    (field ? fieldListeners : listeners).push(() => node.removeEventListener(type, handler));
  }
  const title = make('h3', config.name || 'Untitled weave', 'knott-weave-title');
  const note = make('p', preview ? 'Preview only. Checking input does not save a draft.' : 'Saves a draft in this browser. Push if enabled, or publish from Workbench.', 'knott-weave-note');
  note.hidden = compact;
  const form = make('form', undefined, `knott-weave-form knott-weave-input knott-weave-input-${control}`); form.noValidate = true;
  const targetArea = make('div', undefined, 'knott-weave-target');
  const fieldsArea = make('div', undefined, 'knott-weave-fields');
  const status = make('p', 'Loading…', 'knott-weave-status'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const actions = make('div', undefined, 'knott-weave-actions');
  const action = (text, iconName, secondary = false) => {
    const button = make('button', undefined, `knott-weave-action${secondary ? ' knott-weave-action-secondary' : ''}`);
    const icon = make('span', undefined, 'knott-weave-icon'); icon.dataset.icon = iconName; icon.setAttribute('aria-hidden', 'true');
    button.append(icon, make('span', text)); return button;
  };
  const defaultLabel = control === 'button' && mode === 'update'
    ? `${(config.step ?? 1) > 0 ? '+' : '−'}${Math.abs(config.step ?? 1)}`
    : control === 'button' ? 'Add entry' : preview ? 'Check input' : 'Save draft';
  const actionIcon = control === 'button' ? (mode === 'update' && config.step < 0 ? 'arrow-down' : 'plus') : 'floppy-disk';
  const submit = action(compact && config.buttonLabel ? config.buttonLabel : defaultLabel, preview ? 'check' : actionIcon);
  submit.type = control === 'button' ? 'button' : 'submit'; submit.disabled = true;
  submit.hidden = control === 'toggle';
  if (compact) submit.title = preview ? 'Preview only; no draft is saved.' : 'Saves a draft in this browser. Push if enabled, or publish from Workbench.';
  const fresh = action('New entry', 'plus', true); fresh.type = 'button'; fresh.hidden = true;
  const reload = action(mode === 'update' ? 'Reload entry' : 'Reload form', 'arrow-down', true); reload.type = 'button'; reload.hidden = true;
  reload.title = 'Discard this form’s input and load the latest data.';
  const refreshChoices = action('Refresh choices', 'arrow-down', true); refreshChoices.type = 'button'; refreshChoices.hidden = true;
  refreshChoices.title = 'Update entry and reference choices without changing your input.';
  const workbench = make('a', 'Open Workbench', 'knott-weave-workbench');
  workbench.href = `${basePath.endsWith('/') ? basePath : `${basePath}/`}knott/`;
  workbench.hidden = compact;
  const push = action('Push', 'cloud-arrow-up', true); push.type='button'; push.hidden=true;
  actions.append(submit, push, fresh, reload, refreshChoices);
  function clearPush(){receipt=null;push.hidden=true;}
  function draftSaved(start, record, mode){
    if(direct){status.textContent='Saved on this device.';notifications?.show('Saved on this device.',{kind:'success'});return;}
    receipt=publisher?.finish(start,record,mode);
    const conn=publisher?.connection();
    push.hidden=!conn?.enabled || (!receipt && conn.available);
    push.title=conn?.destination?`Push to ${conn.destination.owner}/${conn.destination.repo} · ${conn.destination.branch}`:'';
    status.textContent=conn?.enabled ? !conn.available?'Draft saved. Push unavailable: no access key.':receipt?`Draft saved · ${conn.destination.owner}/${conn.destination.repo} · ${conn.destination.branch}`:'Draft saved. Review this file in Workbench before pushing.':'Draft saved in this browser. Publish from Workbench.';
    notifications?.show('Draft saved in this browser.',{kind:'success'});
  }
  listen(push,'click',async()=>{
    if(busy||!current())return;
    setBusy(true);push.setAttribute('aria-busy','true');const pushLabel=Array.from(push.children).at(-1);pushLabel.textContent='Pushing…';
    try{
      const result=await publisher.push(receipt,{message:`Update ${config.source} via ${config.name||'Knott Input'}`,onPublication:state=>{
        if(state.state==='published')notifications?.show('Published. The deployment completed.',{kind:'success'});
        else if(state.state==='failed')notifications?.show('Publishing failed. The Git commit is saved.',{kind:'error'});
        else if(state.state==='check'||state.state==='complete')notifications?.show('Commit saved. Check deployment in GitHub.');
      }});
      const message=result.acknowledged?`Committed to ${result.destination.branch}.`:'Committed to GitHub. Review local draft acknowledgement in Workbench.';
      notifications?.show(message,{kind:'success'});
      if(!current())return;clearPush();status.textContent=message;
    }catch(error){
      const message=`Failed: ${error.message}`;notifications?.show(message,{kind:'error'});
      if(!current())return;status.textContent=message;
      if(['UNCERTAIN','CONFLICT','REVIEW_REQUIRED','DISABLED'].includes(error.code))clearPush();
    }finally{if(current()){pushLabel.textContent='Push';push.setAttribute('aria-busy','false');setBusy(false);}}
  });
  if (!preview) actions.append(workbench);
  form.append(targetArea, fieldsArea, actions);
  root.replaceChildren(title, note, form, status);

  function draftValues(data = baseline || {}) {
    const draft = {...data};
    for (const [name, {field,node}] of controls) {
      if (touched.has(name)) draft[name] = fieldInputValue(field,node);
    }
    return draft;
  }
  function updateVisibility(data = baseline || {}) {
    if (control !== 'form') return;
    const draft = draftValues(data);
    for (const {field,node,row} of controls.values()) {
      row.hidden = !fieldVisible(field,draft,schema);
      node.required = !row.hidden && field.required === true && field.type !== 'boolean';
      node.disabled = row.hidden || busy || completed || !schema || !baseline;
    }
    for (const group of groups) group.hidden = Array.from(group.children).every(row => row.hidden);
    updateRelated(draft);
  }
  function setBusy(value) {
    busy = value;
    for (const {node,row} of controls.values()) node.disabled = !!row.hidden || busy || completed || !schema || !baseline;
    for (const node of targetArea.querySelectorAll('select')) node.disabled = busy;
    for (const node of relatedRows) node.disabled = busy || completed;
    submit.disabled = busy || completed || !schema || !baseline || !!relatedError;
    push.disabled=busy; fresh.disabled = busy; reload.disabled = busy; refreshChoices.disabled = busy || completed;
  }
  function storageCheck() {
    if (preview) return;
    // A previously usable store may recover after quota is freed; core persists
    // atomically and will throw again if saving still fails. Never accept a
    // memory-only client as a durable draft writer.
    storageReady ||= client?.status?.().storageAvailable === true;
    if (!storageReady) throw new Error(`This form cannot save: ${client?.status?.().storageWarning || (direct?'device storage is unavailable. Reload and try again.':'browser draft storage is unavailable. Enable storage for this site, reload and try again.')}`);
  }
  function dirty() { return touched.size > 0; }
  function clearFields() {
    fieldListeners.splice(0).forEach(dispose => dispose());
    controls = new Map(); touched = new Set(); groups = []; valueOutput = null;
    related=null;relatedOwner=undefined;relatedIds=new Set();relatedRows=[];relatedError='';fieldsArea.replaceChildren();
  }
  function updateRelated(draft, force=false) {
    if (!related || !relatedOptions) return;
    const rule=config.relatedSelection;
    const owner=draft[rule.via] || '';
    if (!force && owner===relatedOwner) return;
    const changed=owner!==relatedOwner;
    relatedOwner=owner;relatedError='';
    let options=[];
    try { options=relatedOptions(owner); } catch(error){relatedError=error.message;}
    if(changed) relatedIds=new Set(rule.initial==='all'?options.map(o=>o.value):[]);
    const allowed=new Set(options.map(o=>o.value));
    const stale=[...relatedIds].filter(id=>!allowed.has(id));
    const nodes=[];relatedRows=[];
    for(const choice of [...options,...stale.map(value=>({value,label:`${value} — unavailable`}))]) {
      const label=make('label',undefined,'knott-weave-checkbox'), check=make('input');
      check.type='checkbox';check.name=rule.field;check.value=choice.value;check.checked=relatedIds.has(choice.value);check.disabled=busy||completed;
      check.addEventListener('change',()=>{if(!current()||busy||completed)return;if(check.checked)relatedIds.add(choice.value);else relatedIds.delete(choice.value);touched.add(rule.field);});
      label.append(check,make('span',choice.label));nodes.push(label);relatedRows.push(check);
    }
    const heading=make('span',schema.fields.find(f=>f.name===rule.field).label||rule.field,'knott-weave-note');heading.id=related.id+'-label';related.replaceChildren(heading,...nodes);
    if(relatedError)related.append(make('p',relatedError,'knott-weave-status'));
    related.hidden=!nodes.length&&!relatedError;
    submit.disabled=busy||completed||!schema||!baseline||!!relatedError;
  }
  function fillChoices(node, options, value, {emptyLabel = 'Choose…', missingLabel = 'missing'} = {}) {
    const empty = make('option', emptyLabel); empty.value = ''; const items = [empty];
    if (present(value) && !options.some(option => option.value === value)) {
      const missing = make('option', `${value} — ${missingLabel}`); missing.value = value; items.push(missing);
    }
    for (const option of options) { const item = make('option', option.label); item.value = option.value; items.push(item); }
    node.replaceChildren(...items); node.value = value ?? '';
  }
  async function referenceChoices(field, id = activeId) {
    return sharedReferenceChoices(client, field, {source:config.source, id});
  }
  function showChoicesAction() {
    const referenceFields = control === 'form' && schema?.fields.some(field => field.type === 'reference' && (!config.fields || config.fields.includes(field.name)));
    refreshChoices.hidden = !schema || (!referenceFields && !config.relatedSelection && !(mode === 'update' && !fixedTarget));
  }
  function numericValue(field, record, required = false) {
    const value = record?.[field.name];
    const number = value === undefined || value === null ? field.default : value;
    if (typeof number === 'number' && Number.isFinite(number)) return number;
    if (required) throw new Error(`${field.label || field.name}: enter a number or define a numeric default before adjusting it.`);
    return undefined;
  }
  function syncFields(record) {
    for (const [name, {field, node}] of controls) {
      if (field.type === 'boolean') node.checked = record[name] === true;
      else {
        if (['select', 'reference'].includes(field.type) && present(record[name]) && ![...node.querySelectorAll('option')].some(option => option.value === record[name])) {
          const currentOption = make('option', `${record[name]} — current`); currentOption.value = record[name]; node.append(currentOption);
        }
        node.value = fieldInputText(field, record[name]);
      }
    }
    updateVisibility(record);
    if (valueOutput) {
      const value = numericValue(inputField(config, schema), record);
      valueOutput.textContent = value === undefined ? '—' : String(value);
    }
  }
  async function renderFields(data, ticket) {
    if (control === 'button') {
      clearFields();
      if (mode === 'update') {
        const field = inputField(config, schema), row = make('div', undefined, 'knott-weave-adjustment');
        const label = make('label', field.label || field.name);
        valueOutput = make('output', undefined, 'knott-weave-value'); valueOutput.id = `knott-input-${++sequence}`;
        valueOutput.setAttribute('aria-live', 'polite'); label.htmlFor = valueOutput.id;
        row.append(label, valueOutput); fieldsArea.append(row); syncFields(data);
      }
      return;
    }
    const wanted = config.fields || schema.fields.filter(field=>!['relation','structured-list'].includes(field.type)).map(field => field.name);
    const definitions = wanted.map(name => schema.fields.find(field => field.name === name));
    const referenceOptions = new Map();
    await Promise.all(definitions.filter(field => field.type === 'reference').map(async field => {
      referenceOptions.set(field.name, await referenceChoices(field, data.id));
    }));
    const nextRelated = config.relatedSelection ? await loadRelatedSelection(client,schema,config) : null;
    if (!current() || ticket !== loadTicket) return;
    clearFields(); relatedOptions=nextRelated;
    let booleans;
    for (const field of definitions) {
      const row = make('div', undefined, 'knott-weave-field'), id = `knott-input-${++sequence}`;
      const label = make('label', `${field.label || field.name}${field.required ? ' *' : ''}`); label.htmlFor = id;
      const head = make('div', undefined, 'knott-weave-field-head');
      let node;
      if (control === 'textarea' || ['textarea', 'markdown', 'list'].includes(field.type)) {
        node = make('textarea'); node.rows = field.type === 'list' ? 3 : 4;
        node.value = fieldInputText(field, data[field.name]);
      } else if (['select', 'reference'].includes(field.type)) {
        node = make('select');
        const options = field.type === 'reference' ? referenceOptions.get(field.name) : field.options.map(value => ({value, label: value}));
        fillChoices(node, options, data[field.name]);
      } else {
        node = make('input'); node.type = field.type === 'boolean' ? 'checkbox' : field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text';
        if (field.type === 'boolean') node.checked = data[field.name] === true;
        else node.value = fieldInputText(field, data[field.name]);
        if (['url', 'image'].includes(field.type)) { node.inputMode = 'url'; node.spellcheck = false; }
        if (field.type === 'number') { node.step = field.integer ? '1' : 'any'; if (field.min !== undefined) node.min = field.min; if (field.max !== undefined) node.max = field.max; }
      }
      node.id = id; node.name = field.name;
      // A required boolean may be false; native checkbox required means "must tick".
      node.required = field.required === true && field.type !== 'boolean';
      if (field.type === 'boolean') {
        label.textContent = ''; label.className = `knott-weave-checkbox${control === 'toggle' ? ' knott-weave-toggle' : ''}`;
        if (control === 'toggle') node.setAttribute('role', 'switch');
        label.append(node, make('span', `${field.label || field.name}${field.required ? ' *' : ''}`));
      }
      head.append(label);
      const help = field.description || (field.type === 'list' ? 'One item per line. Empty lines are ignored.' : field.type === 'markdown' ? 'Use simple Markdown. HTML is displayed as text.' : '');
      if (help) {
        const hint = make('details', undefined, 'knott-weave-hint'), toggle = make('summary', '?'); toggle.setAttribute('aria-label', `Help: ${field.label || field.name}`);
        const text = make('p', help); text.id = `${id}-help`; node.setAttribute('aria-describedby', text.id); hint.append(toggle, text); head.append(hint);
      }
      row.append(head); if (field.type !== 'boolean') row.append(node);
      const change = () => { if (!busy && !completed) { touched.add(field.name); updateVisibility(); } };
      listen(node, 'input', change, true);
      listen(node, 'change', event => { change(); if (control === 'toggle') return submitInput(event); }, true);
      controls.set(field.name, {field, node, row});
      if (field.type === 'boolean') { if (!booleans) { booleans = make('div', undefined, 'knott-weave-checkboxes'); fieldsArea.append(booleans); groups.push(booleans); } booleans.append(row); }
      else { booleans = null; fieldsArea.append(row); }
    }
    if(config.relatedSelection){related=make('div',undefined,'knott-weave-field');related.id=`knott-input-${++sequence}`;related.setAttribute('role','group');related.setAttribute('aria-labelledby',related.id+'-label');fieldsArea.append(related);updateRelated(data);}
  }
  async function loadEntry(id, {refresh = false} = {}) {
    const ticket = ++loadTicket; setBusy(true);
    const previousSchema = schema;
    try {
      if (refresh) await client.refresh?.(config.source);
      const [nextSchema, records] = await Promise.all([client.schema(config.source), client.get(config.source)]);
      if (!current() || ticket !== loadTicket) return;
      validate(config, nextSchema); schema = nextSchema;
      let nextBaseline;
      if (mode === 'update') {
        const matches = select(records, config), record = matches.find(item => item.id === id);
        if (!record) throw new Error(id ? 'This entry is no longer available to this form. Choose another entry or review its conditions.' : 'Choose an entry to edit.');
        nextBaseline = copy(record);
      } else nextBaseline = resolveInputValues(config, schema, suppliedContext);
      await renderFields(nextBaseline, ticket);
      if (!current() || ticket !== loadTicket) return;
      baseline = nextBaseline; activeId = mode === 'update' ? id : '';
      simulated = null;
      completed = false; fresh.hidden = true; clearPush();
      updateVisibility();
      showChoicesAction();
      reload.hidden = compact || mode !== 'update';
      status.textContent = compact && preview ? 'Preview only; no draft is saved.' : control === 'form' && schema.fields.some(field => field.required && (config.fields || schema.fields.map(item => item.name)).includes(field.name)) ? '* Required fields' : '';
      if (!preview && !client.status?.().storageAvailable) status.textContent = direct?'Device storage is unavailable. This form cannot save.':'Browser draft storage is unavailable. This form cannot save until storage is available.';
    } catch (error) {
      if (!current() || ticket !== loadTicket) return;
      schema = previousSchema;
      status.textContent = error.message;
      if (!controls.size) baseline = null;
      const selector = targetArea.querySelector('select'); if (selector) selector.value = activeId;
      reload.hidden = false;
    } finally { if (current() && ticket === loadTicket) setBusy(false); }
  }
  async function submitInput(event) {
    event.preventDefault();
    if (!current() || busy || completed || !baseline) return;
    setBusy(true);
    try {
      storageCheck();
      const nextSchema = await client.schema(config.source); validate(config, nextSchema);
      const values = mode === 'create' ? resolveInputValues(config, nextSchema, suppliedContext) : {}, expected = {};
      for (const [name, {field, node, row}] of controls) {
        if (row.hidden && !touched.has(name)) continue;
        const value = fieldInputValue(field, node);
        if (mode === 'create' || (touched.has(name) && !sameData(value, baseline[name]))) {
          values[name] = value; expected[name] = copy(baseline[name]);
        }
      }
      if(config.relatedSelection){
        const options=await loadRelatedSelection(client,nextSchema,config);
        const rule=config.relatedSelection;
        if((values[rule.via]||'')!==relatedOwner)throw Error('The controlling Reference changed. Review the form before saving.');
        values[rule.field]=relatedSelectionValue(nextSchema,rule,[...relatedIds],options(values[rule.via]));
      }
      const records = await client.get(config.source);
      let candidate;
      if (mode === 'update') {
        const stored = records.find(record => record.id === activeId);
        if (!stored) throw new Error('This entry no longer exists. Your input is kept.');
        if (!select(records, config).some(record => record.id === activeId)) throw new Error('This entry no longer matches this form’s conditions. Your input is kept. Review the entry in Workbench.');
        const latest = preview && simulated ? {...stored, ...simulated} : stored;
        if (control === 'button') {
          const field = inputField(config, nextSchema);
          // Adjust the current draft, not the value displayed when mounted.
          values[field.name] = numericValue(field, latest, true) + (config.step ?? 1);
          expected[field.name] = copy(latest[field.name]);
        }
        // Eligibility must still hold when core commits the update. Preserve
        // stricter expectations for fields the user has already edited.
        for (const {field} of config.filters || []) {
          if (!Object.hasOwn(expected, field)) expected[field] = copy(latest[field]);
        }
        for (const name of Object.keys(expected)) if (!sameData(latest[name], expected[name])) {
          const error = new Error('This entry has a newer edit. Your input is kept. Reload entry before saving again.'); error.code = 'STALE_KNOT'; throw error;
        }
        candidate = {...latest, ...values};
      } else {
        let id = 'input-preview'; while (records.some(record => record.id === id)) id += '-new';
        candidate = {...values, id};
      }
      const checked = mode === 'create' ? [...records, candidate] : records.map(record => record.id === activeId ? candidate : record);
      await assertRecords(checked, nextSchema, name => client.get(name));
      if (!current()) return;
      if (preview) {
        if (compact && mode === 'update') {
          simulated = {...simulated, ...values}; baseline = copy(candidate); touched.clear(); syncFields(candidate);
        }
        status.textContent = 'Input is valid. Preview only; no draft was saved.';
        onResult({mode, preview: true, result: copy(candidate)});
      } else if (mode === 'create') {
        const start=await publisher?.begin(config.source);
        const record = await client.add(config.source, values, ...((direct||client.subscribeRecordEvents)?[{provenance:{source:'fabric',...(config.id?{origin:config.id}:{})}}]:[]));
        if (!current()) return;
        completed = true; fresh.hidden = false;
        workbench.hidden = direct;
        draftSaved(start,record,'create');
        onResult({mode: 'create', preview: false, result: record});
      } else if (Object.keys(values).length) {
        const start=await publisher?.begin(config.source);
        const record = await client.update(config.source, activeId, values, {expected,...((direct||client.subscribeRecordEvents)?{provenance:{source:'fabric',...(config.id?{origin:config.id}:{})}}:{})});
        if (!current()) return;
        baseline = copy(record); touched.clear(); schema = nextSchema;
        // Another editor may have changed a field this form did not submit.
        // Match visible values to the returned record before resetting its baseline.
        syncFields(record); workbench.hidden = direct;
        reload.hidden = compact;
        draftSaved(start,record,'update');
        onResult({mode: 'update', preview: false, result: record});
      } else {
        baseline = copy(candidate); touched.clear(); syncFields(candidate);
        status.textContent = 'No changes to save.';
      }
    } catch (error) {
      if (!current()) return;
      status.textContent = error.message;
      if (compact || error.code === 'STALE_KNOT' || error.code === 'DRAFT_CONFLICT') reload.hidden = false;
    } finally { if (current()) setBusy(false); }
  }
  listen(form, 'submit', submitInput);
  if (control === 'button') listen(submit, 'click', submitInput);
  listen(fresh, 'click', () => loadEntry(''));
  listen(refreshChoices, 'click', async () => {
    if (busy || completed) return;
    setBusy(true);
    try {
      const choices = await Promise.all([...controls.values()].filter(item => item.field.type === 'reference').map(async ({field, node}) => ({node, options: await referenceChoices(field)})));
      const selector = targetArea.querySelector('select');
      if (selector) {
        const [records, structure] = await Promise.all([client.get(config.source), client.schema(config.source)]);
        const display = config.display || structure.presentation?.primary || structure.fields?.[0]?.name || 'id';
        choices.push({node: selector, options: select(records, config).map(record => ({value: record.id, label: fieldLabel(record[display], record.id)})), target: true});
      }
      const nextRelated=config.relatedSelection?await loadRelatedSelection(client,schema,config):null;
      if (!current()) return;
      if(nextRelated){relatedOptions=nextRelated;updateRelated(draftValues(),true);}
      for (const {node, options, target} of choices) fillChoices(node, options, node.value, target ? {emptyLabel: 'Choose an entry…', missingLabel: 'unavailable'} : {});
      status.textContent = 'Choices refreshed. Your input is kept.';
    } catch (error) { if (current()) status.textContent = error.message; }
    finally { if (current()) setBusy(false); }
  });
  listen(reload, 'click', () => {
    if (busy) return;
    if (dirty() && globalThis.confirm && !globalThis.confirm('Discard this form’s input and reload the latest entry?')) return;
    return loadEntry(activeId, {refresh: true});
  });
  // A compact control is a live view of one field until the user starts editing.
  // Keep the element itself so focus and unsaved text survive data notifications.
  async function syncCompact() {
    const ticket = ++syncTicket;
    if (!current() || busy || dirty() || !activeId) return;
    try {
      const [nextSchema, records] = await Promise.all([client.schema(config.source), client.get(config.source)]);
      if (!current() || ticket !== syncTicket || busy || dirty()) return;
      validate(config, nextSchema);
      const record = select(records, config).find(item => item.id === activeId);
      if (!record) throw new Error('This entry is no longer available to this control. Reload or choose another entry.');
      schema = nextSchema; baseline = copy(record); simulated = null;
      syncFields(record); setBusy(false);
    } catch (error) {
      if (!current() || ticket !== syncTicket || busy || dirty()) return;
      baseline = null; status.textContent = error.message; reload.hidden = false; setBusy(false);
    }
  }
  try {
    validate(config);
    suppliedContext = normaliseInputContext(context);
    fixedTarget = resolveInputTarget(config, suppliedContext);
    client = preview ? knott : typeof writer === 'function' ? await writer() : writer;
    if (!client?.get || !client?.schema || (!preview && (!client.add || !client.update))) throw new Error('This input form needs a draft writer. Use Knott’s embed loader or pass a writer explicitly.');
    storageReady = client.status?.().storageAvailable === true;
    direct=!preview&&client.writeMode==='direct';
    if(!preview&&(direct||knott?.writeMode==='direct')&&client!==knott)throw new Error('Direct recording requires the same read and write client.');
    if(direct){
      if(client.kind!=='device')throw new Error('Only device direct recording is supported in this checkpoint.');
      note.textContent='Saves directly on this device.';
      if(!compact)Array.from(submit.children).at(-1).textContent='Save';
      submit.title='Saves directly on this device.';workbench.hidden=true;
    }else if(!preview)publisher=createSitePublisher({client});
    schema = await client.schema(config.source); validate(config, schema);
    if (!current()) return cleanup;
    showChoicesAction();
    if (mode === 'update') {
      const records = select(await client.get(config.source), config);
      if (!current()) return cleanup;
      if (fixedTarget) await loadEntry(fixedTarget);
      else {
        const label = make('label', 'Entry'); const selector = make('select'); selector.id = `knott-input-${++sequence}`; selector.name = 'knott-entry'; label.htmlFor = selector.id;
        const display = config.display || schema.presentation?.primary || schema.fields?.[0]?.name || 'id';
        fillChoices(selector, records.map(record => ({value: record.id, label: fieldLabel(record[display], record.id)})), '', {emptyLabel: records.length ? 'Choose an entry…' : 'No matching entries'});
        targetArea.append(label, selector);
        listen(selector, 'change', async () => {
          if (busy) { selector.value = activeId; return; }
          if (dirty() && globalThis.confirm && !globalThis.confirm('Discard this form’s input and open another entry?')) { selector.value = activeId; return; }
          if (!selector.value) { baseline = null; activeId = ''; clearFields(); status.textContent = 'Choose an entry to edit.'; setBusy(false); return; }
          await loadEntry(selector.value);
        });
        status.textContent = records.length ? 'Choose an entry to edit.' : 'No matching entries.';
        setBusy(false);
      }
    } else await loadEntry('');
    if (compact && mode === 'update' && current()) unsubscribe = client.subscribe?.('*', event => {
      if (event.string === config.source || event.string === '*') return syncCompact();
    });
  } catch (error) { if (current()) { status.textContent = error.message; schema = null; reload.hidden = !client?.get; setBusy(false); } }
  return cleanup;
}
