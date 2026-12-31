import {allowsAuthoring} from './experience.js?v=1.5.0-alpha.1';
import {validateAggregate} from '../core/aggregate.js?v=1.5.0-alpha.2';
import {weaveKinds,weaveOptions,groupedOptions} from './authoring-choices.js?v=1.2.1';
import {renderAggregateEditor} from './loom-aggregate.js?v=1.5.0-alpha.2';
import {createThreadRegistry} from '../core/threads.js?v=1.1.0';
import {savedThreads} from '../core/saved-threads.js?v=1.5.0-alpha.2';
import {mountLoomLayout} from './loom-layout.js?v=1.3.0';
import {mountChainPanel,stageKind} from './loom-chains.js?v=1.5.0-alpha.4';
import {mountChainPreview} from './loom-chain-preview.js?v=1.5.0-alpha.4';
import { MATCHER_WEAVE, matcherFields } from '../core/reference-matcher.js?v=04.15';
import {loadThemeContext, discoverThreads} from '../core/theme-contract.js?v=1.5.0-alpha.2';
import {threadChoice} from './thread-choice.js?v=1.2.1';
import { FILTER_WEAVE } from '../core/filter-controls.js?v=0.6.0-rc.5&patch=04.12.1';
import { renderFilterEditor } from './loom-filter.js?v=0.6.0-rc.5&patch=04.13';
import { referenceChoices } from '../core/references.js?v=04.14.1';
import { toggle } from './forms.js';
import { conditionContextKeys } from '../core/conditions.js?v=04.14.1';
import { stringify } from '../core/yaml.js';
import { assertField } from '../core/validation.js?v=1.5.0-alpha.2';
import { fieldInputValue, fieldInputText } from '../core/field-values.js?v=04.14.1';
import { el, button, icon, helpHint } from './dom.js';
import { labelledField } from './forms.js';
import { operators, loadWeaves, validateWeave, select, mountWeave, generateEmbed, weavePresentations } from '../../fabric/weaves/runtime.js?v=0.6.0-rc.5&patch=1.5.0-alpha.3';
import {collectionItem} from '../../fabric/weaves/chain.js?v=1.5.0-alpha.4';
import { inputControl, inputMode, inputContextKeys, relatedSelectionFields, relatedSelectionRelation } from '../../fabric/weaves/input-config.js?v=0.6.0-rc.5&patch=1.5.0-alpha.2';

const copy = value => structuredClone(value);
const serialise = value => JSON.stringify(value);
const types = Object.fromEntries(Object.entries(weaveKinds).map(([key,value])=>[key,value.label]));
const inputControls = { form: 'Form', button: 'Button', number: 'Number', textarea: 'Text area', toggle: 'Toggle' };
const emptyOperators = new Set(['empty', 'filled']);
const siteBase = new URL('../../', import.meta.url).pathname;
let controlSequence = 0;

function option(value, label) {
  const node = el('option', label);
  node.value = String(value);
  return node;
}
function field(label, control, hint) {
  control.id ||= `loom-control-${++controlSequence}`;
  return labelledField(label, control, {
    hint,
    className: 'loom-field',
    headClassName: 'field-head loom-field-head'
  });
}
function allowedOperators(type) {
  if (['boolean', 'select', 'reference'].includes(type)) return ['eq', 'neq', 'empty', 'filled'];
  if(type==='structured-list')return ['empty','filled'];
  if (type === 'list') return ['contains', 'empty', 'filled'];
  if (['number', 'date'].includes(type)) return ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'empty', 'filled'];
  return ['eq', 'neq', 'contains', 'empty', 'filled'];
}
function initialRule(field) {
  if(field.type==='structured-list')return {field:field.name,operator:'filled'};
  return { field: field.name, operator: field.type === 'list' ? 'contains' : 'eq', value: field.type === 'boolean' ? true : field.type === 'number' ? 0 : '' };
}
function makeId(name, saved) {
  const stem = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'weave';
  const ids = new Set(saved.map(item => item.id));
  let id = stem, suffix = 2;
  while (ids.has(id)) id = `${stem}-${suffix++}`;
  return id;
}

/** A full workspace. Keep it mounted while switching views to retain form state. */
export async function mountLoom({ host, knott, notify = () => {}, onDirty = () => {}, active = true, isVisible = () => true, getAuthoringLevel = () => 'advanced' }) {
  let alive = true, busy = false, refreshing = false, sourceLoading = false, pendingRefresh = false;
  let manifest = { strings: {} }, saved = [], current = null, selected = '', clean = '', baselineRecord = null;
  let themeContext=null, threadDiscoveryError='', knownThreads=[];
  let schema = { fields: [] }, references = new Map(), relationSchemas=new Map(), filePath = '', sourceError = '', loadError = '';
  let previewTicket = 0, sourceTicket = 0, previewDispose, previewFingerprint = '', embedPath = './';
  let previewContext = {}, contextFingerprint = '';
  let selectionMode = 'all', cleanSelectionMode = 'all', cleanEmptySelection = false, selectionOpen = false, selectionQuery = '';
  let records = [], recordsSource = '', recordsReady = false, recordsLoading = false, recordsError = '', recordsTicket = 0, selectionUI, inputUI;
  let unsubscribe, deferredEvent = null, stageEdit=null, responsivePending=false, chainLoaded=false, chainPanel, chainPreview=null, chainPreviewDefinition='', chainPreviewBusy=false, previewMode='weave', latestChain=null, latestChainValid=false;
  let authoringLevel=getAuthoringLevel(),experienceQueued=false;
  const allows=capability=>allowsAuthoring(authoringLevel,capability);
  const canType=type=>Object.hasOwn(types,type)&&allows(`loom.weave.${type}`);
  // Existing specialised definitions are inspected and previewed, never rewritten in Basic.
  const inspectOnly=()=>!!current&&(!canType(current.type)||(!allows('loom.contextual-inputs')&&current.relatedSelection!==undefined)||(!allows('loom.page-values')&&(current.targetContext!==undefined||(current.filters||[]).some(rule=>Object.hasOwn(rule,'context'))||Object.values(current.values||{}).some(value=>value&&typeof value==='object'&&Object.hasOwn(value,'context')))));
  const previewSubscribers = new Set();
  const visible = () => active && isVisible();
  const relevant = event => !event || event.string==='*'||event.string===current?.source||(schema.fields?.some(field=>['reference','relation'].includes(field.type)&&field.string===event.string)||matcherFields(schema).some(spec=>spec.field.string===event.string));
  // Preview subscriptions use the same store, but do not render while hidden.
  const previewStore = {...knott, subscribe: (topic, callback) => {
    const entry={callback,pending:null};previewSubscribers.add(entry);
    const off=knott.subscribe?.(topic,event=>{
      if(!relevant(event))return;
      if(!visible()||!layout.shown('preview')){entry.pending={string:'*',type:'deferred'};return;}
      return callback(event);
    });
    return ()=>{previewSubscribers.delete(entry);off?.();};
  }};
  async function flushPreview(){
    for(const entry of previewSubscribers){
      if(!visible()||!alive||!layout.shown('preview'))break;
      if(entry.pending){const event=entry.pending;entry.pending=null;await entry.callback(event);}
    }
  }
  function defer(event){
    if(!deferredEvent)deferredEvent=event||{string:'*'};
    else if(deferredEvent.string!==event?.string)deferredEvent={string:'*'};
  }
  async function setActive(value){
    active=value;
    if(!visible()||!alive)return;
    const event=deferredEvent;deferredEvent=null;
    if(event)await refresh(event);
    if(syncExperience())await syncRegions();
    if(responsivePending)updateControls();
    await flushPreview();
  }


  const root = el('div', null, 'loom');
  const toolbar = el('div', null, 'loom-toolbar');
  const selector = el('select');
  selector.id = 'loom-weave'; selector.name = 'weave'; selector.setAttribute('aria-label', 'Weave');
  const selectorLabel = el('label', null, 'context-select loom-selector');
  selectorLabel.htmlFor = selector.id;
  selectorLabel.append(el('span', 'Weave'), selector);
  const create = button('New weave', () => chooseNew(), 'primary', 'plus'); create.id = 'loom-new';
  create.replaceChildren(icon('plus'),el('span','New weave','loom-new-label'));create.setAttribute('aria-label','New weave');create.title='New weave';
  const saveButton = button('Save', () => save(), 'primary', 'floppy-disk'); saveButton.id = 'loom-save';
  const discard = button('Discard', () => discardChanges(), 'quiet', 'xmark'); discard.id = 'loom-discard';
  const remove = button('Delete', () => removeCurrent(), 'quiet', 'trash'); remove.id = 'loom-delete';
  for (const [control, label, glyph] of [[saveButton, 'Save', 'floppy-disk'], [discard, 'Discard', 'xmark'], [remove, 'Delete', 'trash']]) {
    control.replaceChildren(icon(glyph), el('span', label, 'loom-action-label'));
    control.setAttribute('aria-label', label); control.title = label;
    control.className += ' loom-toolbar-action';
  }
  const dirtyState = el('span', '', 'loom-state'); dirtyState.setAttribute('aria-live', 'polite');
  const loomHelp = helpHint('Save a Weave or Chain as a draft. Publish to update the website. Switching workspaces keeps unfinished forms.', 'Help: Loom');
  const actions = el('div', null, 'loom-toolbar-actions');
  const chainToggle=button('',()=>toggleChains(),'quiet loom-chain-toggle','waypoints');chainToggle.append(el('span','Chains','loom-chain-toggle-label'));chainToggle.id='loom-chains-toggle';chainToggle.title='Chains';chainToggle.setAttribute('aria-label','Chains');chainToggle.setAttribute('aria-expanded','false');chainToggle.setAttribute('aria-controls','loom-chain-panel');
  const weaveToggle=button('',()=>toggleRegion('weaves'),'quiet loom-panel-toggle','grid-lines');weaveToggle.id='loom-weaves-toggle';weaveToggle.setAttribute('aria-controls','loom-config');weaveToggle.title='Weaves';weaveToggle.setAttribute('aria-label','Weaves');weaveToggle.append(el('span','Weaves','loom-panel-label'));
  const previewToggle=button('',()=>toggleRegion('preview'),'quiet loom-panel-toggle','eye');previewToggle.id='loom-preview-toggle';previewToggle.setAttribute('aria-controls','loom-test');previewToggle.title='Preview';previewToggle.setAttribute('aria-label','Preview');previewToggle.append(el('span','Preview','loom-panel-label'));
  chainToggle.className+=' loom-panel-toggle';const leading=el('div',null,'loom-toolbar-leading');const regionSwitch=el('div',null,'loom-region-switch');regionSwitch.setAttribute('role','group');regionSwitch.setAttribute('aria-label','Loom regions');regionSwitch.append(chainToggle,weaveToggle,previewToggle);leading.append(regionSwitch,selectorLabel,create);
  actions.append(saveButton, discard, remove, loomHelp);
  toolbar.append(leading, dirtyState, el('span', null, 'grow'), actions);

  const configPane = el('section', null, 'loom-config'); configPane.id='loom-config';configPane.setAttribute('aria-label', 'Weave configuration');
  const testPane = el('section', null, 'loom-test'); testPane.id='loom-test';testPane.setAttribute('aria-label', 'Weave preview');
  const previewHead = el('div', null, 'field-head loom-preview-head');
  const previewTitle = el('h2', 'Preview');
  const previewHelp = helpHint('Test Weaves without saving. Chain Actions can be tested or explicitly staged.', 'Help: Preview');
  const previewSwitch=el('div',null,'ui-view-switch loom-preview-switch');previewSwitch.setAttribute('role','group');previewSwitch.setAttribute('aria-label','Preview type');
  const weavePreviewButton=button('Weave',()=>selectPreview('weave'),'','grid-lines');weavePreviewButton.id='loom-preview-weave';weavePreviewButton.setAttribute('aria-pressed','true');
  const chainPreviewButton=button('Chain',()=>selectPreview('chain'),'','waypoints');chainPreviewButton.id='loom-preview-chain';chainPreviewButton.setAttribute('aria-pressed','false');
  previewSwitch.append(weavePreviewButton,chainPreviewButton);previewHead.append(previewTitle,previewSwitch,previewHelp);
  const previewValues = el('section', null, 'loom-preview-values'); previewValues.hidden = true;
  const preview = el('div', null, 'loom-preview'); preview.id = 'loom-preview';
  const embedActions = el('div', null, 'loom-embed-actions');
  const copyButton = button('Copy embed', () => copyEmbed(), 'quiet', 'copy'); copyButton.id = 'loom-copy';
  const codeButton = button('View code', () => toggleCode(), 'quiet', 'code'); codeButton.id = 'loom-code-toggle';
  codeButton.setAttribute('aria-expanded', 'false'); codeButton.setAttribute('aria-controls', 'loom-code');
  const embedHint = el('span', '', 'loom-embed-hint'); embedHint.setAttribute('role', 'status');
  embedActions.append(copyButton, codeButton, embedHint);
  const codePanel = el('section', null, 'loom-code'); codePanel.id = 'loom-code'; codePanel.hidden = true;
  const pathInput = el('input'); pathInput.name = 'embedPath'; pathInput.value = embedPath; pathInput.spellcheck = false;
  pathInput.addEventListener('input', () => { embedPath = pathInput.value; updateEmbed(); });
  const source = el('textarea'); source.readOnly = true; source.rows = 11; source.setAttribute('aria-label', 'Embed code'); source.spellcheck = false;
  codePanel.append(field('Path to site root', pathInput, 'Set this relative to the source HTML file where you paste the embed. Use ./ for root index.html or ../../../ for fabric/themes/index/index.html. Publishing adjusts the paths for generated pages.'), source);
  const weavePreviewHost=el('div',null,'loom-weave-preview');weavePreviewHost.append(previewValues,preview,embedActions,codePanel);
  const chainPreviewHost=el('section',null,'loom-chain-preview');chainPreviewHost.id='loom-chain-preview';chainPreviewHost.hidden=true;chainPreviewHost.setAttribute('aria-label','Chain preview');testPane.append(previewHead,weavePreviewHost,chainPreviewHost);
  const chainHost=el('aside',null,'loom-chain-panel');chainHost.id='loom-chain-panel';chainHost.hidden=true;chainHost.setAttribute('aria-label','Chain view');
  const body=el('div',null,'loom-body');root.append(toolbar,body);
  const layout=mountLoomLayout({body,panes:{chains:chainHost,weaves:configPane,preview:testPane},toggles:{chains:chainToggle,weaves:weaveToggle,preview:previewToggle},storageKey:`knott:loom-layout:v1:${siteBase}`,allowChains:allows('loom.chains'),onResponsiveChange:()=>{responsivePending=true;queueMicrotask(()=>{if(alive)updateControls();});}});
  chainLoaded=layout.shown('chains');
  function syncWeaveToolbar(){selectorLabel.hidden=!layout.shown('weaves');create.hidden=!layout.shown('weaves');}
  syncWeaveToolbar();
  host.replaceChildren(root);

  const dirty = () => current !== null && (serialise(current) !== clean || selectionMode !== cleanSelectionMode);
  chainPanel=mountChainPanel({host:chainHost,knott,getWeaves:()=>saved,onDirty:()=>{onDirty();scheduleExperience();},notify,canChange:()=>allows('loom.chains')&&alive&&!busy&&!refreshing&&!sourceLoading&&!chainPreviewBusy,previewBusy:()=>chainPreviewBusy,onDefinition:(definition,valid)=>{latestChain=definition?copy(definition):null;latestChainValid=valid;if(chainPreview&&(!valid||serialise([definition,savedThreads(manifest)])!==chainPreviewDefinition)&&!chainPreviewBusy)clearChainPreview();if(previewMode==='chain'&&layout.shown('preview'))queueMicrotask(()=>void syncChainPreview());},stageDirty:()=>!!stageEdit&&dirty(),stageEditing:()=>!!stageEdit,editStage:async stage=>{
    if(!canLeave())return false;layout.set('weaves',true);syncWeaveToolbar();stageEdit=stage;await setCurrent(stage.weave);return true;
  },leaveStage:async()=>{if(stageEdit){stageEdit=null;await setCurrent(saved[0]||null);}}});
  // Defer a level change until the existing editing session is safe to replace.
  function syncExperience(){
    if(!alive||!visible()||!current||authoringLevel===getAuthoringLevel()||busy||refreshing||sourceLoading||chainPreviewBusy||dirty()||stageEdit||chainPanel.isDirty())return false;
    authoringLevel=getAuthoringLevel();
    layout.setChainsAvailable(allows('loom.chains'));
    if(!allows('loom.chains')){previewMode='weave';clearChainPreview();chainLoaded=false;}
    if(!allows('loom.embed-source')){codePanel.hidden=true;codeButton.setAttribute('aria-expanded','false');codeButton.replaceChildren(icon('code'),el('span','View code'));}
    syncPreviewSwitch();renderConfig();updateControls();return true;
  }
  function scheduleExperience(){
    if(experienceQueued||!visible()||authoringLevel===getAuthoringLevel())return;
    experienceQueued=true;queueMicrotask(()=>{experienceQueued=false;if(syncExperience())void syncRegions().catch(error=>notify(error.message,'error'));});
  }
  function clearChainPreview(){if(chainPreviewBusy)return;const old=chainPreview;chainPreview=null;chainPreviewDefinition='';old?.destroy();}
  function syncPreviewSwitch(){previewSwitch.hidden=!allows('loom.chains');weavePreviewButton.setAttribute('aria-pressed',String(previewMode==='weave'));chainPreviewButton.setAttribute('aria-pressed',String(previewMode==='chain'));weavePreviewHost.hidden=previewMode!=='weave';chainPreviewHost.hidden=previewMode!=='chain';}
  async function syncChainPreview(){
    if(!alive||previewMode!=='chain'||!layout.shown('preview')||chainPreviewBusy||busy||refreshing||sourceLoading)return;
    if(!latestChain||!latestChainValid){clearChainPreview();chainPreviewHost.replaceChildren(el('p',latestChain?(stageEdit&&dirty()?'Apply or discard stage edits before previewing.':'Complete Chain connections before previewing.'):'No Chain selected. Create or choose a Chain.','loom-preview-message'));return;}
    const fingerprint=serialise([latestChain,savedThreads(manifest)]);if(chainPreview&&chainPreviewDefinition===fingerprint)return;
    clearChainPreview();chainPreviewDefinition=fingerprint;
    chainPreview=mountChainPreview({host:chainPreviewHost,knott,chain:copy(latestChain),definitions:savedThreads(manifest),notify,onClose:()=>selectPreview('weave'),onBusy:value=>{const was=chainPreviewBusy;chainPreviewBusy=value;chainHost.inert=value;chainHost.setAttribute('aria-busy',String(value));updateControls();if(was&&!value&&alive&&pendingRefresh&&!busy){pendingRefresh=false;if(visible())void refresh();else defer();}}});await chainPreview.ready;
  }
  async function selectPreview(mode){if(mode==='chain'&&!allows('loom.chains'))return;if(chainPreviewBusy||busy||refreshing||sourceLoading)return;previewMode=mode;syncPreviewSwitch();if(mode==='chain'){if(!chainLoaded){chainLoaded=true;await chainPanel.refresh();}await syncChainPreview();}else await updatePreview();}
  async function syncRegions(){
    if(!alive)return;
    syncWeaveToolbar();updateControls();
    if(allows('loom.chains')&&(layout.shown('chains')||(layout.shown('preview')&&previewMode==='chain'))&&!chainLoaded){chainLoaded=true;await chainPanel.refresh();}
    if(layout.shown('preview')){if(previewMode==='chain')await syncChainPreview();else await updatePreview();await flushPreview();}
    updateControls();
  }
  async function toggleRegion(key){if(busy||refreshing||sourceLoading||chainPreviewBusy)return;if(!layout.toggle(key))return;await syncRegions();}
  async function toggleChains(){return toggleRegion('chains');}
  const normalFields = () => [{ name: 'id', label: 'ID', type: 'text' }, ...(schema.fields || []).filter(item => item.name !== 'id' && item.type!=='relation')];
  const primaryField = () => schema.presentation?.primary || schema.fields?.find(field=>field.type!=='relation')?.name || 'id';
  const labelFields = () => [...normalFields().filter(item=>item.type!=='structured-list'), ...((schema.fields || []).some(item => item.name === 'slug') ? [] : [{name: 'slug', label: 'Slug', type: 'text'}])];
  const missingDisplay = () => !!current?.display && !labelFields().some(item => item.name === current.display);
  const defaultConfig = () => ({ name: '', type: 'randomiser', source: Object.keys(manifest.strings)[0] || '', filters: [], buttonLabel: 'Pick a knot' });
  const createsKnots = () => current?.type === 'form' && inputMode(current) === 'create';
  const usesSelection = () => !createsKnots() && current?.type !== FILTER_WEAVE;
  const needsRecords = () => (usesSelection() && selectionMode === 'selected') || (current?.type === 'form' && inputMode(current) === 'update');
  const waitingForRecords = () => needsRecords() && recordsLoading;
  const requiredInput = item => {
    if (!item.required || item.visibleWhen?.length || Object.hasOwn(current.values || {}, item.name)) return false;
    try { assertField(item, item.default); return false; }
    catch { return true; }
  };
  function includeRequiredInputs() {
    if (!createsKnots() || inputControl(current) !== 'form' || !Array.isArray(current.fields)) return;
    for (const item of schema.fields || []) if (item.type!=='structured-list'&&requiredInput(item) && !current.fields.includes(item.name)) current.fields.push(item.name);
  }
  function compactFields() {
    const control = inputControl(current);
    const allowed = control === 'textarea' ? ['text', 'textarea', 'markdown'] : control === 'toggle' ? ['boolean'] : ['number'];
    return (schema.fields || []).filter(item => allowed.includes(item.type));
  }
  function chooseCompactField() {
    if (inputControl(current) === 'form' || (inputControl(current) === 'button' && createsKnots())) return;
    const allowed = compactFields();
    const selected = allowed.find(item => current.fields?.includes(item.name)) || allowed[0];
    current.fields = selected ? [selected.name] : [];
  }

  function markClean() {
    clean = serialise(current); cleanSelectionMode = selectionMode;
    cleanEmptySelection = Array.isArray(current?.selectedIds) && current.selectedIds.length === 0;
  }
  function useAllKnots() {
    selectionMode = 'all';
    if (cleanEmptySelection) current.selectedIds = [];
    else delete current.selectedIds;
  }
  function resetRecords() {
    recordsTicket++; records = []; recordsSource = ''; recordsReady = false; recordsLoading = false; recordsError = '';
  }

  function problem() {
    if (loadError || sourceError) return loadError || sourceError;
    if (!current?.source) return 'Create a String in Workbench before making a weave.';
    if (!Object.hasOwn(manifest.strings, current.source)) return 'Choose an existing String for this weave.';
    if (!current.name?.trim()) return 'Give this weave a name.';
    if(stageEdit&&!stageKind(current))return 'Chains currently support Filtered list, Counter, Randomiser and explicit create-button Actions.';
    if (needsRecords() && recordsError) return `Unable to load knots: ${recordsError}`;
    if (usesSelection() && selectionMode === 'selected' && !current.selectedIds?.length) return 'Choose at least one knot, or use All matching knots.';
    try {
      validateWeave(current, schema);
      if(current.type==='aggregate'&&current.aggregate?.relation){const relation=schema.fields.find(f=>f.name===current.aggregate.relation);const related=relationSchemas.get(relation?.string);if(!related)throw Error('Related String is unavailable.');validateAggregate({...current.aggregate,source:current.source},schema,related);}
      if(current.type==='form'&&current.relatedSelection){const {via}=relatedSelectionFields(schema,current.relatedSelection);const owner=relationSchemas.get(via.string);if(!owner)throw Error('Controlling String is unavailable.');relatedSelectionRelation(schema,current.relatedSelection,owner);}
      if (current.type === 'form' && inputMode(current) === 'update' && current.targetId && recordsReady && !conditionContextKeys(current).length && !select(records, current).some(record => record.id === current.targetId)) {
        return 'The chosen entry is unavailable. Adjust the conditions or selected knots, or choose another entry.';
      }
      return '';
    }
    catch (error) { return error.message; }
  }
  function updateOptions() {
    selector.replaceChildren();
    if (!selected) selector.append(option('', stageEdit?`Chain stage · ${stageEdit.name}`:current?.name?.trim() || 'New weave'));
    groupedOptions(selector,weaveOptions(saved));
    if (selected && !saved.some(item => item.id === selected)) selector.append(option(selected, `${current.name || selected} — missing`));
    selector.value = selected;
  }
  function updateControls() {
    if (!alive) return;
    syncPreviewSwitch();codeButton.hidden=!allows('loom.embed-source')&&codePanel.hidden;
    root.setAttribute('aria-busy', String(busy || chainPreviewBusy || refreshing || sourceLoading || waitingForRecords()));
    saveButton.disabled = inspectOnly() || busy || chainPreviewBusy || refreshing || sourceLoading || waitingForRecords() || !!problem() || ((!!selected||!!stageEdit) && !dirty()) || (!!stageEdit&&!stageKind(current));
    saveButton.setAttribute('aria-label',stageEdit?'Apply stage settings':'Save');saveButton.title=stageEdit?'Apply stage settings':'Save';
    const actionLabel=saveButton.querySelector('.loom-action-label');if(actionLabel)actionLabel.textContent=stageEdit?'Apply stage':'Save';
    const layoutLocked=busy||refreshing||sourceLoading||chainPreviewBusy;layout.lock(layoutLocked);syncWeaveToolbar();
    if(responsivePending&&!layoutLocked&&visible()){responsivePending=false;queueMicrotask(()=>{if(alive)void syncRegions();});}
    weavePreviewButton.disabled=chainPreviewButton.disabled=busy||refreshing||sourceLoading||chainPreviewBusy;
    const showWeaveActions=layout.shown('weaves')||(!layout.isMobile()&&dirty());saveButton.hidden=remove.hidden=!showWeaveActions;
    create.disabled = busy || chainPreviewBusy || refreshing || sourceLoading || !!loadError;
    selector.disabled = busy || chainPreviewBusy || refreshing || sourceLoading || !!loadError;
    remove.disabled = inspectOnly() || busy || chainPreviewBusy || refreshing || sourceLoading || !selected || !!loadError;
    discard.hidden = !showWeaveActions||!dirty(); discard.disabled = busy || chainPreviewBusy || refreshing || sourceLoading;
    dirtyState.title=authoringLevel!==getAuthoringLevel()?'The authoring level will change after this editing session is resolved.':'';
    dirtyState.textContent = busy ? 'Saving…' : stageEdit ? (dirty()?'Unsaved stage':'Chain stage') : dirty() ? 'Unsaved' : selected ? 'Saved' : '';
    configPane.querySelectorAll('input,select,textarea,button').forEach(node => { node.disabled = busy || chainPreviewBusy || refreshing || sourceLoading || node.dataset.unavailable === 'true' || (['selected-knot', 'targetId'].includes(node.name) && (recordsLoading || !!recordsError)); });
    updateEmbed();
    onDirty();scheduleExperience();
  }
  function updateEmbed() {
    const blocked = stageEdit ? 'This stage belongs to the Chain. Save the Chain in its panel.' : !selected ? 'Save this weave to create its embed.' : dirty() ? 'Save changes before copying the embed.' : problem();
    let text = '';
    try { if (!blocked) text = generateEmbed(selected, { basePath: embedPath }); }
    catch (error) { embedHint.textContent = error.message; source.value = ''; copyButton.disabled = true; return; }
    source.value = text;
    copyButton.disabled = busy || chainPreviewBusy || refreshing || sourceLoading || waitingForRecords() || !!blocked;
    const bindings = [...new Set([...(current?.type === 'form' ? inputContextKeys(current) : []),...conditionContextKeys(current||{})])];
    embedHint.textContent = blocked || (bindings.length ? `Supply page values when embedding: ${bindings.join(', ')}. Preview values are not copied.` : '');
  }
  function toggleCode() {
    if(!allows('loom.embed-source')&&codePanel.hidden)return;
    codePanel.hidden = !codePanel.hidden;
    codeButton.setAttribute('aria-expanded', String(!codePanel.hidden));
    codeButton.replaceChildren(icon('code'), el('span', codePanel.hidden ? 'View code' : 'Hide code'));
    if (!codePanel.hidden) updateEmbed();else codeButton.hidden=!allows('loom.embed-source');
  }
  async function copyEmbed() {
    updateEmbed();
    if (copyButton.disabled || !source.value) return;
    try { await globalThis.navigator.clipboard.writeText(source.value); notify('Embed copied.', 'success'); }
    catch {
      if (codePanel.hidden) {if(allows('loom.embed-source'))toggleCode();else{codePanel.hidden=false;codeButton.hidden=false;codeButton.setAttribute('aria-expanded','true');codeButton.replaceChildren(icon('code'),el('span','Hide code'));}}
      source.focus(); source.select?.();
      notify('Select and copy the code shown below.');
    }
  }
  async function updatePreview() {
    if(!layout.shown('preview')||previewMode!=='weave')return;
    renderPreviewValues();
    const message = !loadError&&!selected&&!stageEdit&&!dirty()&&!current?.name ? 'No Weave selected. Create or choose a Weave.' : problem();
    const fingerprint = serialise({ current, previewContext, selectionMode, recordsError, schema, loadError, sourceError, message, routes: manifest.strings, definitions:savedThreads(manifest) });
    if (fingerprint === previewFingerprint) return;
    previewFingerprint = fingerprint;
    const ticket = ++previewTicket;
    previewDispose?.(); previewDispose = undefined;
    if (message) { preview.replaceChildren(el('p', message, 'loom-preview-message')); return; }
    const surface = el('section', null, 'knott-weave');
    preview.replaceChildren(surface);
    try {
      const registry=createThreadRegistry({knott:previewStore,definitions:savedThreads(manifest)});
      let unmount;try{unmount=await mountWeave(surface, { knott: previewStore, config: copy(current), context: copy(previewContext), preview: true, basePath: siteBase, linkTarget: '_blank', threads:registry });}catch(error){registry.dispose();throw error;}
      const dispose=()=>{unmount();registry.dispose();};
      if (!alive || ticket !== previewTicket) dispose();
      else previewDispose = dispose;
    } catch (error) {
      if (alive && ticket === previewTicket) preview.replaceChildren(el('p', error.message, 'loom-preview-message'));
    }
  }
  async function changed() { inputUI?.update(); updateControls(); if(stageEdit)await chainPanel.render(); await updatePreview(); }
  function textControl(name, value, action) {
    const input = el('input'); input.type = 'text'; input.name = name; input.value = value ?? '';
    input.addEventListener('input', async () => { action(input.value); await changed(); });
    return input;
  }
  function valueControl(item, value, name, action, { optional = false } = {}) {
    let input, event = 'input';
    if (item.type === 'boolean') {
      input = el('select'); event = 'change';
      if (optional) input.append(option('', 'Choose…'));
      input.append(option('true', 'Yes'), option('false', 'No'));
      input.value = value === undefined && optional ? '' : String(value === true);
    } else if (item.type === 'select' || (item.type === 'reference' && references.has(item.name))) {
      input = el('select'); event = 'change'; input.append(option('', 'Choose…'));
      const options = item.type === 'reference' ? references.get(item.name) : (item.options || []).map(value => typeof value === 'object' ? value : {value, label: value});
      if (value != null && value !== '' && !options.some(option => String(option.value) === String(value))) input.append(option(value, `${value} — unavailable`));
      for (const entry of options) input.append(option(entry.value, String(entry.label)));
      input.value = value ?? '';
    } else {
      input = el(['textarea', 'markdown', 'list'].includes(item.type) ? 'textarea' : 'input');
      if (input.tagName === 'TEXTAREA') input.rows = 3;
      else input.type = item.type === 'number' ? 'number' : item.type === 'date' ? 'date' : 'text';
      if (item.type === 'number') input.step = 'any';
      input.value = fieldInputText(item, value);
    }
    input.name = name;
    const read = () => optional && ['boolean', 'number', 'select', 'reference'].includes(item.type) && input.value === ''
      ? undefined : fieldInputValue(item, {value: input.value, checked: input.value === 'true', validity: input.validity});
    input.addEventListener(event, async () => { await action(read()); });
    return {input, read};
  }
  function renderPreviewValues() {
    const keys = [...new Set([...(current?.type === 'form' ? inputContextKeys(current) : []),...conditionContextKeys(current||{})])].filter(key=>/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(key)&&!['constructor','prototype'].includes(key));
    const fields = keys.filter(key=>!(stageEdit&&schema.fields?.some(item=>collectionItem(item)&&current.values?.[item.name]?.context===key))).map(key => ({key, item: inputMode(current) === 'update' ? {name: key, type: 'text'}
      : (schema.fields || []).find(item => current.values?.[item.name]?.context === key || current.filters?.some(rule=>rule.context===key&&rule.field===item.name)) || {name: key, type: 'text'}}));
    const fingerprint = serialise({fields, references: [...references]});
    previewValues.hidden = !fields.length;
    if (fingerprint === contextFingerprint) return;
    contextFingerprint = fingerprint; previewValues.replaceChildren();
    if (!fields.length) return;
    const heading = el('div', null, 'field-head loom-section-head');
    heading.append(el('h3', 'Preview values'), helpHint('Temporary page values for this preview. They are never saved in the weave or copied with its embed. Supply the same named values from the page using data-knott-context or the JavaScript context option.', 'Help: Preview values'));
    const controls = el('div', null, 'loom-context-fields');
    for (const {key, item} of fields) {
      const {input} = valueControl(item, previewContext[key], `preview-${key}`, async value => {
        if (value === undefined) delete previewContext[key]; else previewContext[key] = value;
        await updatePreview();
      }, {optional: true});
      controls.append(field(key, input, inputMode(current) === 'update' ? 'An entry ID from the chosen String, such as azul. Conditions and selected knots still apply.' : `A temporary ${item.type} value for ${item.label || item.name}.`));
    }
    previewValues.append(heading, controls);
  }
  async function readRecords({ reload = false } = {}) {
    if (!needsRecords()) {
      if (reload) { resetRecords(); selectionUI?.update(true); inputUI?.update(true); }
      return;
    }
    if (!current?.source || sourceError || !Object.hasOwn(manifest.strings, current.source)) return;
    const source = current.source, form = current;
    if (!reload && recordsSource === source && (recordsReady || recordsLoading)) return;
    const ticket = ++recordsTicket;
    recordsSource = source; recordsLoading = true; recordsError = '';
    selectionUI?.update(); inputUI?.update(); updateControls();
    try {
      const next = await knott.get(source);
      if (!alive || ticket !== recordsTicket || current !== form || current.source !== source) return;
      records = next; recordsReady = true;
    } catch (error) {
      if (alive && ticket === recordsTicket && current === form && current.source === source) {
        recordsError = error.message; recordsReady = false;
      }
    } finally {
      if (alive && ticket === recordsTicket && current === form && current.source === source) {
        recordsLoading = false; selectionUI?.update(true); inputUI?.update(true); updateControls();
      }
    }
  }
  function renderSelection() {
    const section = el('section', null, 'loom-selection');
    const panel = el('div', null, 'loom-selection-options'); panel.id = 'loom-selection-options';
    const toggle = button('Selection and labels', async () => {
      selectionOpen = !selectionOpen; update();
      if (selectionOpen) { await readRecords(); await changed(); }
    }, 'quiet', 'sliders');
    toggle.id = 'loom-selection-toggle'; toggle.setAttribute('aria-controls', panel.id);
    const chevron = icon('chevron-right'); chevron.className += ' loom-selection-chevron'; toggle.append(chevron);
    const mode = el('select'); mode.name = 'selectionMode';
    mode.append(option('all', 'All matching knots'), option('selected', 'Choose knots'));
    mode.addEventListener('change', async () => {
      if (!['all', 'selected'].includes(mode.value)) { mode.value = selectionMode; return; }
      if (mode.value === 'all') useAllKnots(); else selectionMode = 'selected';
      update(); await changed(); await readRecords(); await changed();
    });
    panel.append(field('Knots', mode, 'Choose a shortlist, or use all matching knots. Conditions still apply to every chosen knot. An empty saved selection means all knots; choose at least one before saving a shortlist.'));
    const chooser = el('div', null, 'loom-knot-chooser');
    const search = el('input'); search.name = 'knotSearch'; search.type = 'search'; search.value = selectionQuery; search.placeholder = 'Search knots';
    search.addEventListener('input', () => { selectionQuery = search.value; filterRows(); });
    const list = el('div', null, 'loom-knot-list checkbox-grid'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', 'Choose knots');
    const status = el('p', '', 'loom-muted'); status.setAttribute('role', 'status');
    const clear = button('Clear selection', async () => {
      useAllKnots(); update(); mode.focus(); await changed();
    }, 'quiet', 'xmark');
    const retry = button('Reload knots', async () => { await readRecords({reload: true}); await changed(); }, 'quiet', 'arrow-down');
    const actions = el('div', null, 'loom-selection-actions'); actions.append(clear, retry);
    chooser.append(field('Search knots', search), list, status, actions); panel.append(chooser);
    const display = el('select'); display.name = 'display';
    const choices = labelFields(), primary = primaryField();
    const primaryLabel = choices.find(item => item.name === primary)?.label || primary;
    display.append(option('', `String default (${primaryLabel})`));
    if (missingDisplay()) display.append(option(current.display, `${current.display} — missing`));
    choices.forEach(item => display.append(option(item.name, item.label || item.name)));
    display.value = current.display || '';
    display.addEventListener('change', async () => {
      if (display.value) current.display = display.value; else delete current.display;
      update(); inputUI?.update(); if (displayGroup.hidden) mode.focus(); await changed();
    });
    const displayGroup = el('div', null, 'loom-result-label');
    const primaryButton = button('Use primary field', async () => {
      delete current.display; display.value = ''; update(); inputUI?.update();
      (displayGroup.hidden ? mode : display).focus(); await changed();
    }, 'quiet', 'eye');
    displayGroup.append(field('Result label', display, 'Use the String’s primary field, or choose another value to label results and the Input entry chooser. Changing this label does not change the knot or its page link.'), primaryButton);
    panel.append(displayGroup); section.append(toggle, panel); configPane.append(section);
    let rows = [], listFingerprint = '';
    function rebuildRows() {
      const available = new Map(records.map(record => [record.id, record]));
      const values = records.map(record => {
        const value = record[primary];
        const label = value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)
          ? record.id : Array.isArray(value) ? value.join(', ') : typeof value === 'object' ? JSON.stringify(value) : String(value);
        return {id: record.id, label, missing: false};
      });
      for (const id of new Set(current.selectedIds || [])) if (!available.has(id)) values.push({id, label: `${id} — missing`, missing: true});
      const fingerprint = serialise(values);
      if (fingerprint === listFingerprint) return;
      listFingerprint = fingerprint; list.replaceChildren(); rows = [];
      const labels = new Map();
      values.forEach(item => labels.set(item.label, (labels.get(item.label) || 0) + 1));
      for (const item of values) {
        const row = el('label', null, 'checkbox-label loom-knot-option');
        const check = el('input'); check.type = 'checkbox'; check.name = 'selected-knot'; check.value = item.id;
        const label = el('span', item.label); label.className = 'loom-knot-label';
        if (!item.missing && labels.get(item.label) > 1) label.append(el('small', item.id, 'loom-muted'));
        row.append(check, label); list.append(row);
        check.addEventListener('change', async () => {
          const ids = current.selectedIds || [];
          current.selectedIds = check.checked ? ids.includes(item.id) ? ids : [...ids, item.id] : ids.filter(id => id !== item.id);
          if (item.missing && !check.checked) {
            if ((host.ownerDocument || globalThis.document).activeElement === check) search.focus();
            rows = rows.filter(entry => entry.check !== check);
            list.replaceChildren(...rows.map(entry => entry.row)); listFingerprint = '';
          }
          update(); await changed();
        });
        rows.push({row, check, searchable: `${item.label} ${item.id}`.toLocaleLowerCase()});
      }
    }
    function filterRows() {
      const query = selectionQuery.trim().toLocaleLowerCase();
      let visible = 0;
      for (const item of rows) { item.row.hidden = !!query && !item.searchable.includes(query); if (!item.row.hidden) visible++; }
      const count = new Set(current.selectedIds || []).size;
      status.textContent = recordsLoading ? 'Loading knots…' : recordsError ? 'Unable to load knots.'
        : !visible ? (query ? 'No knots match this search.' : 'No knots available.')
        : `${count} ${count === 1 ? 'knot' : 'knots'} selected`;
    }
    function update(rebuild = false) {
      section.hidden = !usesSelection();
      panel.hidden = !selectionOpen; toggle.setAttribute('aria-expanded', String(selectionOpen));
      mode.value = selectionMode; chooser.hidden = selectionMode !== 'selected';
      displayGroup.hidden = current.type === 'aggregate' || (current.type === 'counter' && !missingDisplay());
      primaryButton.hidden = !current.display;
      retry.hidden = !recordsError;
      if (rebuild) rebuildRows();
      for (const item of rows) item.check.checked = !!current.selectedIds?.includes(item.check.value);
      filterRows();
    }
    selectionUI = {update}; update(true);
  }
  function renderInputControls(section, onModeChange) {
    const control = el('select'); control.name = 'control';
    Object.entries(inputControls).forEach(([value, label]) => control.append(option(value, label)));
    control.value = inputControl(current);
    control.addEventListener('change', async () => {
      if (!Object.hasOwn(inputControls, control.value)) { control.value = inputControl(current); return; }
      if(current.relatedSelection&&control.value!=='form'){control.value=inputControl(current);notify('Remove the related selection before changing the control.','error');return;}
      const previous = inputControl(current);
      current.control = control.value;
      if (['number', 'textarea', 'toggle'].includes(control.value)) current.mode = 'update';
      else current.mode ||= 'create';
      if (previous === 'form' && current.control !== 'form' && current.buttonLabel === 'Pick a knot') {
        delete current.buttonLabel; labelInput.value = '';
      }
      if (current.control === 'button' && inputMode(current) === 'create') valuesOpen = true;
      chooseCompactField(); includeRequiredInputs(); onModeChange(); update();
      await changed(); await readRecords(); await changed();
    });
    section.append(field('Control', control, 'Form shows several fields. Button adds an entry or adjusts a number. Number, Text area and Toggle each update one compatible field. All changes are browser drafts until published from Workbench.'));
    const mode = el('select'); mode.name = 'mode';
    mode.append(option('create', 'Add knot'), option('update', 'Update knot'));
    mode.value = inputMode(current);
    mode.addEventListener('change', async () => {
      if (!['create', 'update'].includes(mode.value)) { mode.value = inputMode(current); return; }
      if(current.relatedSelection&&mode.value!=='create'){mode.value=inputMode(current);notify('Remove the related selection before changing the action.','error');return;}
      current.mode = mode.value;
      if (inputControl(current) === 'button' && mode.value === 'create') valuesOpen = true;
      chooseCompactField(); includeRequiredInputs(); onModeChange(); update();
      await changed(); await readRecords(); await changed();
    });
    const modeGroup = field('Action', mode, 'Add creates a new entry; Update edits an existing one. A button can add an entry or adjust a number. Changes stay in the current browser until published from Workbench on this same site. Inputs do not send visitors’ submissions to the site owner.');
    section.append(modeGroup);
    const target = el('select'); target.name = 'targetId';
    target.addEventListener('change', async () => {
      if (target.value) current.targetId = target.value; else delete current.targetId;
      delete current.targetContext;
      await changed();
    });
    const targetGroup = el('div', null, 'loom-input-target');
    const targetRetry = button('Reload entries', async () => { await readRecords({reload: true}); await changed(); }, 'quiet', 'arrow-down');
    const targetField = field('Entry', target, 'Let the person using the Input choose an entry, or choose one here. Conditions and selected knots still limit which entries can be edited.');
    const targetFromPage = el('input'); targetFromPage.type = 'checkbox'; targetFromPage.name = 'targetFromPage';
    const targetSwitch = el('label', null, 'checkbox-label loom-input-context-switch'); targetSwitch.append(targetFromPage, el('span', 'Use a page value'));
    const targetContext = textControl('targetContext', current.targetContext, value => { current.targetContext = value; delete current.targetId; });
    targetContext.placeholder = 'entryId'; targetContext.spellcheck = false;
    const targetContextField = field('Page value name', targetContext, 'The page supplies an entry ID under this name. For example, entryId can identify the current entry. This stores the name of the value, not an entry ID or JavaScript expression.');
    targetFromPage.addEventListener('change', async () => {
      if (targetFromPage.checked) { current.targetContext = targetContext.value; delete current.targetId; }
      else delete current.targetContext;
      update(); await changed();
    });
    targetGroup.append(targetField, ...(allows('loom.page-values')?[targetSwitch,targetContextField]:[]), targetRetry);
    section.append(targetGroup);
    const fields = el('section', null, 'loom-input-fields');
    const heading = el('div', null, 'field-head loom-section-head');
    heading.append(el('h3', 'Fields'), helpHint('Choose the fields shown in the form. Required fields stay included unless a default or supplied value covers them. Updates leave every other field unchanged. Labels, help, types and limits come from the String’s fields.', 'Help: Input fields'));
    const choices = el('div', null, 'loom-input-field-list checkbox-grid');
    choices.setAttribute('role', 'group'); choices.setAttribute('aria-label', 'Input fields');
    const available = (schema.fields || []).filter(item=>!['relation','structured-list'].includes(item.type));
    const shown = [...available];
    for (const name of current.fields || []) if (!available.some(item => item.name === name)) shown.push({name, label: `${name} — missing`});
    const rows = [];
    for (const item of shown) {
      const row = el('label', null, 'checkbox-label loom-input-field');
      const input = el('input'); input.type = 'checkbox'; input.name = 'input-field'; input.value = item.name;
      const label = el('span', item.label || item.name);
      input.addEventListener('change', async () => {
        const selectedFields = current.fields || available.map(field => field.name);
        current.fields = input.checked ? selectedFields.includes(item.name) ? selectedFields : [...selectedFields, item.name] : selectedFields.filter(name => name !== item.name);
        update(); await changed();
      });
      row.append(input, label); choices.append(row); rows.push({item, input});
    }
    fields.append(heading, choices);
    if (!shown.length) fields.append(el('p', 'Add fields to this String in Workbench.', 'loom-muted'));
    section.append(fields);
    const compactField = el('select'); compactField.name = 'inputField';
    compactField.addEventListener('change', async () => { current.fields = compactField.value ? [compactField.value] : []; await changed(); });
    const compactGroup = field('Field', compactField, 'Only fields compatible with this control are available. Updating this field leaves the rest of the entry unchanged.');
    const step = el('input'); step.name = 'step'; step.type = 'number'; step.step = 'any'; step.value = current.step ?? 1;
    step.addEventListener('input', async () => { current.step = fieldInputValue({type: 'number'}, step); await changed(); });
    const stepGroup = field('Step', step, 'Use 1 to increment, -1 to decrement, or another nonzero number. The field’s limits still apply.');
    const labelInput = textControl('inputButtonLabel', current.buttonLabel, value => { current.buttonLabel = value; });
    const labelGroup = field('Button text', labelInput, 'The action shown on the website. Leave blank to use the control’s default label.');
    section.append(compactGroup, stepGroup, labelGroup);

    const valuesSection = el('section', null, 'loom-input-values');
    const valuesPanel = el('div', null, 'loom-input-values-panel'); valuesPanel.id = 'loom-input-values-panel';
    let valuesOpen = !!Object.keys(current.values || {}).length || (inputControl(current) === 'button' && createsKnots());
    const valuesToggle = button('Values', () => { valuesOpen = !valuesOpen; update(); }, 'quiet');
    valuesToggle.id = 'loom-input-values-toggle'; valuesToggle.setAttribute('aria-controls', valuesPanel.id);
    const valuesChevron = icon('chevron-right'); valuesChevron.className += ' loom-selection-chevron'; valuesToggle.append(valuesChevron);
    const valuesHead = el('div', null, 'field-head loom-section-head');
    valuesHead.append(valuesToggle, helpHint('Supply values when adding an entry. Schema defaults are used unless replaced here. Fixed values are saved in the weave; Today is the local date at use; Page value reads a named value supplied by the page. Values shown in a form remain editable. A button needs every required value supplied here or by the schema.', 'Help: Input values'));
    const valueRows = [];
    const addValueField = el('select'); addValueField.name = 'valueField';
    const addValueButton = button('Add value', async () => {
      const entry = valueRows.find(row => row.item.name === addValueField.value);
      if (!entry) return;
      current.values = {...current.values, [entry.item.name]: entry.fixed.read()};
      valuesOpen = true; update(); await changed(); entry.fixed.input.focus();
    }, 'quiet', 'plus');
    const addValueGroup = el('div', null, 'loom-input-value-add');
    addValueGroup.append(field('Field', addValueField), addValueButton);
    const valueFields = [...available];
    const collectionFields=stageEdit?schema.fields.filter(item=>collectionItem(item)):[];
    for (const name of Object.keys(current.values || {})) if (!available.some(item => item.name === name)&&!collectionFields.some(item=>item.name===name)) valueFields.push({name, label: `${name} — missing`, type: 'text'});
    for (const item of valueFields) {
      const row = el('fieldset', null, 'loom-input-value');
      const value = current.values?.[item.name];
      const source = el('select'); source.name = `value-source-${item.name}`;
      source.append(option('default', 'Schema default'), option('fixed', 'Fixed value'));
      if (item.type === 'date') source.append(option('today', 'Today'));
      if(allows('loom.page-values'))source.append(option('context', 'Page value'));
      const currentSource = () => !Object.hasOwn(current.values || {}, item.name) ? 'default'
        : current.values[item.name]?.context !== undefined ? 'context' : current.values[item.name]?.preset === 'today' ? 'today' : 'fixed';
      source.value = currentSource();
      function setValue(value) {
        current.values = {...current.values, [item.name]: value};
      }
      const fixed = valueControl(item, source.value === 'fixed' ? value : item.default, `value-fixed-${item.name}`, async value => { setValue(value); await changed(); });
      const fixedGroup = field('Fixed value', fixed.input, item.type === 'list' ? 'Enter one item per line.' : undefined);
      const contextInput = textControl(`value-context-${item.name}`, source.value === 'context' ? value.context : '', value => { setValue({context: value}); });
      contextInput.placeholder = item.name; contextInput.spellcheck = false;
      const contextGroup = field('Page value name', contextInput, 'A simple name supplied by the page. Supply its temporary test value in Preview values.');
      source.addEventListener('change', async () => {
        if (source.value === 'default') {
          if (current.values) { delete current.values[item.name]; if (!Object.keys(current.values).length) delete current.values; }
        } else if (source.value === 'today' && item.type === 'date') setValue({preset: 'today'});
        else if (source.value === 'context') setValue({context: contextInput.value});
        else if (source.value === 'fixed') setValue(fixed.read());
        else { source.value = currentSource(); return; }
        const removed = source.value === 'default';
        includeRequiredInputs(); update(); await changed();
        if (removed) addValueField.focus();
      });
      const removeValue=button('',async()=>{if(current.values){delete current.values[item.name];if(!Object.keys(current.values).length)delete current.values;}includeRequiredInputs();update();await changed();addValueField.focus();},'quiet icon-button','trash');removeValue.title=`Remove value: ${item.label||item.name}`;removeValue.setAttribute('aria-label',removeValue.title);const valueHead=el('div',null,'loom-rule-head');valueHead.append(el('h4',item.label||item.name),removeValue);row.setAttribute('aria-label',item.label||item.name);row.append(valueHead,field('Value source',source,`${item.name} · ${item.type}. Choose how a new entry receives this value. Schema default removes this override.`),fixedGroup,contextGroup);
      valuesPanel.append(row); valueRows.push({row, item, source, currentSource, fixed, fixedGroup, contextGroup});
    }
    if (!valueFields.length) valuesPanel.append(el('p', 'Add fields to this String in Workbench.', 'loom-muted'));
    valuesPanel.append(addValueGroup);
    valuesSection.append(valuesHead, valuesPanel); section.append(valuesSection);
    const collectionSection=el('section',null,'loom-input-values'),collectionRows=[];
    if(collectionFields.length){collectionSection.append(el('h3','Collection values'),el('p','Connect a records output to a Structured list in one new Knot.','loom-muted'));
      for(const item of collectionFields){const check=el('input');check.type='checkbox';check.name=`collection-value-${item.name}`;const label=el('label',null,'checkbox-label');label.append(check,el('span',item.label||item.name));
        const name=textControl(`collection-context-${item.name}`,current.values?.[item.name]?.context||item.name,value=>{current.values={...current.values,[item.name]:{context:value}};});const nameGroup=field('Connection name',name,'Connect this input to a records output in the Chain panel.');
        check.addEventListener('change',async()=>{if(check.checked){if(!name.value)name.value=item.name;current.values={...current.values,[item.name]:{context:name.value}};}else if(current.values){delete current.values[item.name];if(!Object.keys(current.values).length)delete current.values;}update();await changed();});collectionRows.push({item,check,nameGroup});collectionSection.append(label,nameGroup);}
      section.append(collectionSection);}
    const relatedSection=el('section',null,'loom-input-values');
    const relatedChoice=el('select');relatedChoice.name='relatedSelection';
    const initial=el('select');initial.name='relatedInitial';initial.append(option('none','None selected'),option('all','All selected'));
    const initialGroup=field('Initially select',initial,'Applied when the controlling Reference changes. The person recording can change the selection.');
    const relatedCandidates=[];
    for(const target of schema.fields||[])for(const via of schema.fields||[]){
      if(via.type!=='reference'||target.type!=='structured-list')continue;
      const owner=relationSchemas.get(via.string);if(!owner)continue;
      for(const relation of owner.fields||[]){
        const rule={field:target.name,via:via.name,relation:relation.name};
        try{relatedSelectionRelation(schema,rule,owner);relatedCandidates.push({rule,label:`${target.label||target.name} — ${via.label||via.name} / ${relation.label||relation.name}`});}catch{}
      }
    }
    const key=rule=>rule?`${rule.field}/${rule.via}/${rule.relation}`:'';
    relatedChoice.append(option('','None'));
    for(const {rule,label} of relatedCandidates)relatedChoice.append(option(key(rule),label));
    if(current.relatedSelection&&!relatedCandidates.some(c=>key(c.rule)===key(current.relatedSelection)))relatedChoice.append(option(key(current.relatedSelection),'Existing selection — unavailable'));
    relatedChoice.value=key(current.relatedSelection);initial.value=current.relatedSelection?.initial||'none';
    relatedChoice.addEventListener('change',async()=>{
      if(!relatedChoice.value)delete current.relatedSelection;
      else{const picked=relatedCandidates.find(c=>key(c.rule)===relatedChoice.value);if(!picked)return;current.relatedSelection={...picked.rule,initial:initial.value};}
      update();await changed();
    });
    initial.addEventListener('change',async()=>{if(current.relatedSelection){current.relatedSelection.initial=initial.value;await changed();}});
    relatedSection.append(el('h3','Related selection'),field('Source relation',relatedChoice,'Choose an optional Structured list, a controlling Reference and its Relation. The choices appear only when related Knots are available.'),initialGroup);
    if(!relatedCandidates.length&&!current.relatedSelection)relatedSection.append(el('p','Add an optional Structured list with one required Reference item and a compatible Relation in Workbench.','loom-muted'));
    if(allows('loom.contextual-inputs')&&!stageEdit&&(relatedCandidates.length||current.relatedSelection))section.append(relatedSection);
    let targetFingerprint = '', compactFingerprint = '', valueChoicesFingerprint = '', modeControl = '';
    function update(rebuild = false) {
      section.hidden = current.type !== 'form';
      const chosenControl = inputControl(current), chosenMode = inputMode(current);
      control.value = chosenControl;
      if (modeControl !== chosenControl) {
        modeControl = chosenControl;
        mode.replaceChildren(option('create', chosenControl === 'button' ? 'Add entry' : 'Add knot'), option('update', chosenControl === 'button' ? 'Adjust number' : 'Update knot'));
      }
      mode.value = chosenMode;
      modeGroup.hidden = !['form', 'button'].includes(chosenControl);
      targetGroup.hidden = chosenMode !== 'update';
      targetFromPage.checked = Object.hasOwn(current, 'targetContext');
      targetField.hidden = targetFromPage.checked;
      targetContextField.hidden = !targetFromPage.checked;
      targetRetry.hidden = !recordsError;
      fields.hidden = chosenControl !== 'form';
      relatedSection.hidden=chosenControl!=='form'||chosenMode!=='create';
      relatedChoice.value=key(current.relatedSelection);initialGroup.hidden=!current.relatedSelection;initial.value=current.relatedSelection?.initial||'none';
      compactGroup.hidden = chosenControl === 'form' || (chosenControl === 'button' && chosenMode === 'create');
      stepGroup.hidden = chosenControl !== 'button' || chosenMode !== 'update';
      labelGroup.hidden = !['button', 'number', 'textarea'].includes(chosenControl);
      valuesSection.hidden = !createsKnots();
      collectionSection.hidden=!createsKnots()||chosenControl!=='button';for(const {item,check,nameGroup} of collectionRows){check.checked=!!current.values?.[item.name]?.context;nameGroup.hidden=!check.checked;}
      valuesPanel.hidden = !valuesOpen; valuesToggle.setAttribute('aria-expanded', String(valuesOpen));
      for (const row of valueRows) {
        row.source.value = row.currentSource();
        row.row.hidden = row.source.value === 'default';
        row.fixedGroup.hidden = row.source.value !== 'fixed';
        row.contextGroup.hidden = row.source.value !== 'context';
      }
      const unconfigured = available.filter(item => !Object.hasOwn(current.values || {}, item.name));
      const nextValueChoices = serialise(unconfigured);
      if (nextValueChoices !== valueChoicesFingerprint) {
        const selected = addValueField.value;
        valueChoicesFingerprint = nextValueChoices;
        addValueField.replaceChildren(...unconfigured.map(item => option(item.name, item.label || item.name)));
        addValueField.value = unconfigured.some(item => item.name === selected) ? selected : unconfigured[0]?.name || '';
      }
      addValueGroup.hidden = !unconfigured.length;
      addValueButton.dataset.unavailable = String(!unconfigured.length);
      for (const {item, input} of rows) {
        input.checked = !current.fields || current.fields.includes(item.name);
        input.dataset.unavailable = String(createsKnots() && chosenControl === 'form' && requiredInput(item) && input.checked);
      }
      const compactChoices = compactFields(), chosenField = current.fields?.length === 1 ? current.fields[0] : '';
      const nextCompact = serialise({compactChoices, chosenField});
      if (nextCompact !== compactFingerprint) {
        compactFingerprint = nextCompact;
        compactField.replaceChildren(option('', compactChoices.length ? 'Choose a field' : 'No compatible fields'));
        if (chosenField && !compactChoices.some(item => item.name === chosenField)) {
          const unavailable = option(chosenField, `${chosenField} — incompatible or missing`); unavailable.disabled = true; compactField.append(unavailable);
        }
        for (const item of compactChoices) compactField.append(option(item.name, item.label || item.name));
        compactField.value = chosenField;
      }
      const primary = current.display || primaryField();
      let eligible = [];
      if (current.type === 'form' && chosenMode === 'update') {
        try { validateWeave(current, schema); eligible = select(records, current, {context:previewContext,schema}); }
        catch { /* problem() explains incomplete conditions without widening the choices. */ }
      }
      const values = eligible.map(record => ({id: record.id, label: record[primary] == null || record[primary] === '' ? record.id : String(record[primary])}));
      const fingerprint = serialise({values, targetId: current.targetId, recordsLoading, control: chosenControl});
      if (rebuild || fingerprint !== targetFingerprint) {
        targetFingerprint = fingerprint; target.replaceChildren(option('', chosenControl === 'form' ? 'Choose in form' : 'Choose on website'));
        if (current.targetId && !values.some(item => item.id === current.targetId)) target.append(option(current.targetId, `${current.targetId} — ${recordsLoading ? 'loading' : 'unavailable'}`));
        const labels = new Map(); values.forEach(item => labels.set(item.label, (labels.get(item.label) || 0) + 1));
        for (const item of values) target.append(option(item.id, labels.get(item.label) > 1 ? `${item.label} (${item.id})` : item.label));
        target.value = current.targetId || '';
      }
    }
    inputUI = {update}; update(true);
  }
  function renderConfig() {
    selectionUI = null; inputUI = null;
    const heading=el('div',null,'loom-weave-head');heading.append(el('h2','Weaves'));configPane.replaceChildren(heading);
    if (!current) return;
    if(inspectOnly()){
      for(const [label,value] of [['Type',types[current.type]||current.type],['Name',current.name||selected],['String',manifest.strings[current.source]?.label||current.source]]){
        const control=el('input');control.value=value||'';control.readOnly=true;configPane.append(field(label,control));
      }
      configPane.append(el('p','Switch to Advanced in Settings > Experience to edit this Weave. Its saved configuration and preview remain available.','loom-muted'));
      return;
    }
    const typeSelect = el('select'); typeSelect.name = 'type';
    Object.entries(types).filter(([value])=>canType(value)&&(!stageEdit||['filter','counter','randomiser','form'].includes(value))).forEach(([value, label]) => typeSelect.append(option(value, label)));
    typeSelect.value = current.type;
    typeSelect.addEventListener('change', async () => {
      const next = typeSelect.value;
      if (!alive || busy || chainPreviewBusy || refreshing || sourceLoading || !canType(next)) { typeSelect.value = current.type; return; }
      if (next === current.type) return;
      const wasFilter = current.type === FILTER_WEAVE || current.type === MATCHER_WEAVE || current.type === 'aggregate';
      if(current.relatedSelection&&next!=='form'){typeSelect.value=current.type;notify('Remove the related selection before changing the type.','error');return;}
      current.type = next;
      if(next==='aggregate'){current.aggregate??={operation:'count'};delete current.display;}
      if (next === FILTER_WEAVE) { current.thread ||= `${current.source || 'collection'}-view`; current.controls ??= []; }
      if (next === 'form') { current.mode ||= inputMode(current); includeRequiredInputs(); }
      if (wasFilter || next === FILTER_WEAVE || next === MATCHER_WEAVE || next === 'aggregate') { renderConfig(); await changed(); await readRecords(); await changed(); configPane.querySelector('select')?.focus(); return; }
      // Retain the actual condition inputs, including incomplete native number input.
      renderButtonText(); updateType(); await changed(); await readRecords(); await changed();
    });
    configPane.append(field('Type', typeSelect, 'Randomiser picks one or more matching records. Filtered list shows every match. Counter counts matches. Aggregate calculates and charts grouped values. Reference matcher ranks coverage of selected references. Filter provides live Thread controls. Input adds or updates an entry as a browser draft. Changing type keeps this weave’s source and conditions.'));
    const name = textControl('name', current.name, value => { current.name = value; }); name.placeholder = 'Weave name';
    configPane.append(field('Name', name, 'The name shown above this weave. Renaming keeps its saved ID, so placed embeds continue to work.'));
    const presentation = el('select'); presentation.name = 'presentation';
    for (const mode of weavePresentations) presentation.append(option(mode, mode[0].toUpperCase()+mode.slice(1)));
    presentation.value = current.presentation ?? 'block';
    presentation.addEventListener('change', async () => {
      if (!alive || busy || chainPreviewBusy || refreshing || sourceLoading || !weavePresentations.includes(presentation.value)) { presentation.value = current.presentation ?? 'block'; return; }
      if (presentation.value === 'block') delete current.presentation; else current.presentation = presentation.value;
      await changed();
    });
    configPane.append(field('Presentation', presentation, 'Block retains the default layout. Inline fits a toolbar; Compact reduces spacing. Themes may override presentation per placement. Headless is available through the read-only developer API.'));
    const sourceSelect = el('select'); sourceSelect.name = 'source';
    if (!Object.keys(manifest.strings).length) sourceSelect.append(option('', 'No Strings available'));
    else if (!Object.hasOwn(manifest.strings, current.source)) sourceSelect.append(option(current.source || '', 'Choose a String'));
    for (const [id, definition] of Object.entries(manifest.strings)) sourceSelect.append(option(id, definition.label || id));
    sourceSelect.value = current.source;
    sourceSelect.addEventListener('change', async () => {
      const next = sourceSelect.value;
      if (!alive || busy || chainPreviewBusy || refreshing || sourceLoading || next === current.source) { sourceSelect.value = current.source; return; }
      if ((current.filters?.length || selectionMode === 'selected' || current.display || current.fields || current.targetId || current.targetContext || current.values || current.relatedSelection || current.controls?.length || current.thread || current.fromThread || current.matchField || current.aggregate?.field || current.aggregate?.groupBy || current.aggregate?.relation) && !globalThis.confirm('Changing the String clears this weave’s conditions, selected knots, result label, input fields, supplied values and Filter controls. Continue?')) { sourceSelect.value = current.source; return; }
      const form = current, ticket = sourceTicket + 1;
      current.source = next; current.filters = []; delete current.selectedIds; delete current.display; delete current.fields; delete current.targetId; delete current.targetContext; delete current.values; delete current.relatedSelection; delete current.thread; delete current.fromThread; delete current.controls; delete current.matchField;delete current.aggregate;delete current.chart;
      if(current.type === FILTER_WEAVE){current.thread = `${next || "collection"}-view`;current.controls=[];}
      previewContext = {}; contextFingerprint = '';
      selectionMode = 'all'; selectionQuery = ''; resetRecords();
      await readSchema();
      if (!alive || ticket !== sourceTicket || current !== form || current.source !== next) return;
      if (current.type === 'form') chooseCompactField();
      renderConfig(); await changed(); await readRecords(); await changed();
    });
    configPane.append(field('String', sourceSelect, 'The collection this weave uses. Inputs write to this String; other weaves read it. Fields and conditions come from its structure.'));
    if (current.type === FILTER_WEAVE) {
      const filterSection = el('section', null, 'loom-conditions');
      configPane.append(filterSection);
      renderFilterEditor(filterSection, {config: current, schema, field, option, textControl, changed, threadControl:()=>threadChoice({config:current,key:'thread',choices:knownThreads,field,option,textControl,changed,discoveryError:threadDiscoveryError})});
    }
    if (current.type === MATCHER_WEAVE) {
      const choices=matcherFields(schema);
      const matchField=el('select');matchField.name='matchField';matchField.append(option('','Choose a reference Field'));
      if(current.matchField&&!choices.some(spec=>spec.key===current.matchField))matchField.append(option(current.matchField,`${current.matchField} — unavailable`));
      for(const spec of choices){const parent=schema.fields.find(item=>item.name===spec.key.split('.')[0]);const label=spec.key.includes('.')?`${parent.label||parent.name} / ${spec.field.label||spec.field.name}`:spec.field.label||spec.key;matchField.append(option(spec.key,`${label} (${manifest.strings[spec.field.string]?.label||spec.field.string})`));}
      matchField.value=current.matchField||'';matchField.addEventListener('change',async()=>{if(matchField.value)current.matchField=matchField.value;else delete current.matchField;await changed();});
      const mode=el('select');mode.name='matchMode';mode.append(option('closest','Closest matches'),option('complete','Complete matches'));mode.value=current.matchMode||'closest';mode.addEventListener('change',async()=>{current.matchMode=mode.value;await changed();});
      configPane.append(field('Match field',matchField,'Choose a reference or a reference inside a Structured list. Its target String supplies visitor choices.'),field('Default match mode',mode,'Closest ranks by coverage. Complete requires every unique reference. Visitors can change this in the Weave.'));
    }
    if(current.type==='aggregate'){const aggregateSection=el('section',null,'loom-conditions');configPane.append(aggregateSection);renderAggregateEditor(aggregateSection,{config:current,schema,relationSchemas,el,field,option,changed});}
    const threadSlot = el('div');
    if(allows('loom.connections'))threadSlot.append(threadChoice({config:current,key:'fromThread',choices:knownThreads,field,option,textControl,changed,discoveryError:threadDiscoveryError}));
    else{
      const control=el('select');control.name='fromThread-choice';control.append(option('','Independent'));
      const matching=knownThreads.filter(item=>item.source===current.source);
      groupedOptions(control,matching.map(item=>({value:item.name,label:item.name,group:item.origins.some(o=>o.kind==='saved')?'Saved Threads':item.origins.some(o=>o.kind==='theme')?'Theme Threads':'Weave connections'})));
      if(current.fromThread&&!matching.some(item=>item.name===current.fromThread))control.append(option(current.fromThread,`${current.fromThread} (existing)`));
      control.value=current.fromThread||'';control.addEventListener('change',async()=>{if(control.value)current.fromThread=control.value;else delete current.fromThread;await changed();});
      threadSlot.append(field('Thread',control));
      threadSlot.hidden=!matching.length&&!current.fromThread;
    }
    if(current.type!==FILTER_WEAVE)configPane.append(threadSlot);
    const buttonSlot = el('div');
    function renderButtonText() {
      buttonSlot.hidden = current.type !== 'randomiser';
      buttonSlot.replaceChildren();
      if (!buttonSlot.hidden) buttonSlot.append(field('Button text', textControl('buttonLabel', current.buttonLabel || '', value => { current.buttonLabel = value; }), 'The action shown on the website. Leave blank to use “Pick a knot”.'));
    }
    const countSlot=el('div');
    const resultCount=el('input');resultCount.type='number';resultCount.name='resultCount';resultCount.min='1';resultCount.max='100';resultCount.step='1';resultCount.value=String(current.resultCount??1);
    resultCount.addEventListener('input',async()=>{current.resultCount=resultCount.value===''?null:Number(resultCount.value);await changed();});
    countSlot.append(field('Results per draw',resultCount,'Choose distinct Knots without replacement, up to the number of matches. One preserves the original picker.'));
    renderButtonText(); configPane.append(buttonSlot,countSlot);
    const inputSection = el('section', null, 'loom-input-config'); configPane.append(inputSection);
    const conditions = el('section', null, 'loom-conditions');
    const conditionsHead = el('div', null, 'field-head loom-section-head');
    conditionsHead.append(el('h3', current.type===FILTER_WEAVE?'Fixed conditions':'Conditions'), helpHint('Every condition must match, including when you choose specific knots. Without conditions, all chosen knots are eligible. Numbers, dates and Yes/No values retain their types.', 'Help: Conditions'));
    const rules = el('div', null, 'loom-rules');
    conditions.append(conditionsHead, rules);
    const add = button('Add condition', async () => {
      const first = schema.fields?.find(item=>item.type!=='relation') || normalFields()[0];
      current.filters ??= []; current.filters.push(initialRule(first));
      renderRules(); await changed(); [...rules.querySelectorAll('select')].at(-2)?.focus();
    }, 'quiet', 'plus');
    add.dataset.unavailable = String(!current.source || !!sourceError);
    conditions.append(add); configPane.append(conditions);
    const hideEmpty=toggle('Hide when no results',current.hideEmpty===true,value=>{current.hideEmpty=value;changed();});configPane.append(hideEmpty);
    function renderRules() {
      rules.replaceChildren();
      if (!current.filters?.length) rules.append(el('p', 'No conditions', 'loom-muted'));
      (current.filters || []).forEach((rule, index) => {
        const row = el('div', null, 'loom-rule');
        const fieldSelect = el('select'); fieldSelect.name = `rule-${index}-field`;
        const choices = normalFields();
        if (!choices.some(item => item.name === rule.field)) fieldSelect.append(option(rule.field, `${rule.field} — missing`));
        choices.forEach(item => fieldSelect.append(option(item.name, item.label || item.name)));
        fieldSelect.value = rule.field;
        const definition = choices.find(item => item.name === rule.field);
        fieldSelect.addEventListener('change', async () => {
          current.filters[index] = initialRule(choices.find(item => item.name === fieldSelect.value));
          renderRules(); await changed(); [...rules.querySelectorAll('select')].find(node => node.name === `rule-${index}-field`)?.focus();
        });
        const comparison = el('select'); comparison.name = `rule-${index}-operator`;
        const allowed = allowedOperators(definition?.type);
        if (!allowed.includes(rule.operator)) comparison.append(option(rule.operator, `${rule.operator} — unavailable`));
        allowed.forEach(key => comparison.append(option(key, operators[key])));
        comparison.value = rule.operator;
        comparison.addEventListener('change', async () => {
          rule.operator = comparison.value;
          if (emptyOperators.has(rule.operator)) {delete rule.value;delete rule.context;}
          else if (!Object.hasOwn(rule, 'value') && !Object.hasOwn(rule,'context')) rule.value = initialRule(definition || { name: rule.field }).value;
          renderRules(); await changed(); [...rules.querySelectorAll('select')].find(node => node.name === `rule-${index}-operator`)?.focus();
        });
        row.append(field('Field', fieldSelect), field('Comparison', comparison));
        if (!emptyOperators.has(rule.operator)) {
          const source = el('select');source.append(option('fixed','Fixed value'));if(allows('loom.page-values'))source.append(option('context','Page value'));source.value=Object.hasOwn(rule,'context')?'context':'fixed';source.name=`rule-${index}-source`;
          source.addEventListener('change',async()=>{if(source.value==='context'){delete rule.value;rule.context='knotId';}else{delete rule.context;rule.value=initialRule(definition||{name:rule.field}).value;}renderRules();await changed();});
          if(allows('loom.page-values'))row.append(field('Value source',source));
          let value;
          if(Object.hasOwn(rule,'context')){value=el('input');value.value=rule.context;value.addEventListener('input',async()=>{rule.context=value.value;await changed();});}
          else if (definition?.type === 'boolean') {
            value = el('select'); value.append(option(true, 'Yes'), option(false, 'No')); value.value = String(rule.value);
            value.addEventListener('change', async () => { rule.value = value.value === 'true'; await changed(); });
          } else if (definition?.type === 'select' || (definition?.type === 'reference' && references.has(definition.name))) {
            value = el('select'); value.append(option('', 'Choose…'));
            const options = definition.type === 'reference' ? references.get(definition.name) : (definition.options || []).map(item => typeof item === 'object' ? item : { value: item, label: item });
            if (rule.value && !options.some(item => String(item.value) === String(rule.value))) value.append(option(rule.value, `${rule.value} — missing`));
            options.forEach(item => value.append(option(item.value, String(item.label)))); value.value = rule.value ?? '';
            value.addEventListener('change', async () => { rule.value = value.value; await changed(); });
          } else {
            value = el('input'); value.type = definition?.type === 'number' ? 'number' : definition?.type === 'date' ? 'date' : 'text';
            if (definition?.type === 'number') value.step = 'any';
            value.value = rule.value ?? '';
            value.addEventListener('input', async () => { rule.value = definition?.type === 'number' ? value.value === '' ? null : Number(value.value) : value.value; await changed(); });
          }
          value.name = `rule-${index}-value`;
          row.append(field(Object.hasOwn(rule,'context')?'Page value name':'Value', value));
        }
        const removeRule = button('', async () => { current.filters.splice(index, 1); renderRules(); await changed(); add.focus(); }, 'quiet icon-button loom-remove-condition', 'trash');removeRule.title='Remove condition';removeRule.setAttribute('aria-label','Remove condition');
        const ruleHead=el('div',null,'loom-rule-head');ruleHead.append(el('h4',`Condition ${index+1}`),removeRule);row.prepend(ruleHead);rules.append(row);
      });
    }
    renderRules();
    renderSelection();
    renderInputControls(inputSection, updateType);
    function updateType() {
      conditions.hidden = createsKnots();hideEmpty.hidden=current.type!=='filter';
      threadSlot.hidden=!['filter','counter','randomiser','aggregate',MATCHER_WEAVE].includes(current.type);countSlot.hidden=current.type!=='randomiser';
      selectionUI?.update(); inputUI?.update();
    }
    updateType();
  }
  async function readSchema() {
    const ticket = ++sourceTicket;
    sourceLoading = true; updateControls();
    sourceError = ''; references = new Map(); relationSchemas=new Map();
    try {
      if (!current?.source || !Object.hasOwn(manifest.strings, current.source)) { schema = { fields: [] }; return; }
      const next = await knott.schema(current.source);
      if (!alive || ticket !== sourceTicket) return;
      schema = next;
      const links = (schema.fields || []).filter(item => item.type === 'reference' && item.string);
      const results = await Promise.allSettled(links.map(async field => {
        return referenceChoices(knott,field,{source:current.source});
      }));
      if (!alive || ticket !== sourceTicket) return;
      results.forEach((result, index) => { if (result.status === 'fulfilled') references.set(links[index].name, result.value); });
      const related=[...new Set(schema.fields.filter(f=>['relation','reference'].includes(f.type)).map(f=>f.string))];
      const structures=await Promise.allSettled(related.map(s=>s===current.source?Promise.resolve(next):knott.schema(s)));
      if(!alive||ticket!==sourceTicket)return;
      structures.forEach((result,i)=>{if(result.status==='fulfilled')relationSchemas.set(related[i],result.value);});
    } catch (error) { if (alive && ticket === sourceTicket) { schema = { fields: [] }; sourceError = error.message; } }
    finally { if (alive && ticket === sourceTicket) { sourceLoading = false; updateControls(); } }
  }
  function canLeave() { return !dirty() || globalThis.confirm('Discard unsaved changes to this weave?'); }
  async function setCurrent(value) {
    current = copy(value || defaultConfig()); selected = value?.id || '';
    previewContext = {}; contextFingerprint = '';
    const form = current;
    baselineRecord = value ? serialise(value) : null;
    selectionMode = current.selectedIds?.length ? 'selected' : 'all'; selectionQuery = ''; resetRecords();
    markClean(); updateOptions();
    await readSchema(); if (!alive || current !== form) return;
    selectionOpen = selectionMode === 'selected' || missingDisplay() || (current.type !== 'counter' && !!current.display && current.display !== primaryField());
    renderConfig(); await readRecords();
    if (!alive || current !== form) return;
    updateControls(); await updatePreview();
  }
  async function chooseNew() {
    if (busy || chainPreviewBusy || refreshing || sourceLoading || !canLeave()) return;
    stageEdit=null;await setCurrent(null);if(chainLoaded||stageEdit)await chainPanel.render(); configPane.querySelector('input')?.focus();
  }
  selector.addEventListener('change', async () => {
    if (busy || chainPreviewBusy || refreshing || sourceLoading || !canLeave()) { selector.value = selected; return; }
    stageEdit=null;await setCurrent(saved.find(item => item.id === selector.value) || null);if(chainLoaded||stageEdit)await chainPanel.render();
  });
  async function discardChanges() {
    if (busy || chainPreviewBusy || refreshing || sourceLoading || !canLeave()) return;
    if(stageEdit){const stage=stageEdit;await setCurrent(stage.weave);if(chainLoaded||stageEdit)await chainPanel.render();return;}
    try {
      manifest = await knott.config(); filePath = manifest.weaves || 'fabric/weaves/saved.yaml';
      saved = await loadWeaves(knott);
      await setCurrent(saved.find(item => item.id === selected) || null);if(chainLoaded||stageEdit)await chainPanel.render();
    } catch (error) { notify(error.message, 'error'); }
  }
  async function latestForWrite() {
    const nextManifest = await knott.config();
    const path = nextManifest.weaves || 'fabric/weaves/saved.yaml';
    if (path !== filePath) throw new Error('The weave file location changed. Discard this form and reopen the weave before saving.');
    const latest = await loadWeaves(knott);
    const previous = latest.find(item => item.id === selected);
    if (selected && serialise(previous) !== baselineRecord) throw new Error('This weave changed elsewhere. Your form is still here. Discard it to load the saved version before editing again.');
    return { path, latest };
  }
  async function finishWrite() {
    busy = false; updateControls();
    if (pendingRefresh) { pendingRefresh = false; if(visible())await refresh();else defer(); }
  }
  async function save() {
    if (busy || chainPreviewBusy || refreshing || sourceLoading || waitingForRecords() || !current || inspectOnly()) return false;
    const message = !loadError&&!selected&&!stageEdit&&!dirty()&&!current?.name ? 'No Weave selected. Create or choose a Weave.' : problem();
    if (message) { notify(message, 'error'); return false; }
    if(stageEdit){
      if(!dirty())return true;
      busy=true;updateControls();
      try{const snapshot=copy(current);snapshot.name=snapshot.name.trim();validateWeave(snapshot,schema);await chainPanel.updateWeave(stageEdit.id,snapshot);stageEdit.weave=copy(snapshot);markClean();notify('Stage settings applied. Save the Chain to keep them.','success');return true;}catch(error){notify(error.message,'error');return false;}finally{await finishWrite();if(chainLoaded||stageEdit)await chainPanel.render();}
    }
    if (selected && !dirty()) return allows('loom.chains')&&chainLoaded&&chainPanel.isDirty()?chainPanel.save():true;
    busy = true; updateControls();
    try {
      const { path, latest } = await latestForWrite();
      const snapshot = copy(current); snapshot.name = snapshot.name.trim();
      if (!snapshot.id) snapshot.id = makeId(snapshot.name, latest);
      validateWeave(snapshot, schema);
      const index = latest.findIndex(item => item.id === snapshot.id);
      if (index >= 0) latest[index] = snapshot; else latest.push(snapshot);
      await knott.stageFile(path, stringify(latest));
      if (!alive) return false;
      saved = latest; current.id = snapshot.id; current.name = snapshot.name; selected = snapshot.id;
      baselineRecord = serialise(snapshot); markClean(); updateOptions();
      const name = [...configPane.querySelectorAll('input')].find(item => item.name === 'name'); if (name) name.value = current.name;
      notify(knott.status?.().storageAvailable === false ? 'Weave kept for this visit. Export drafts or publish before closing.' : 'Weave draft saved.', 'success');
      return true;
    } catch (error) { if (alive) notify(error.message, 'error'); return false; }
    finally { if (alive) await finishWrite(); }
  }
  async function removeCurrent() {
    if (inspectOnly() || busy || chainPreviewBusy || refreshing || sourceLoading || !selected || !globalThis.confirm(`Delete “${current.name || selected}”? Placed embeds will no longer have this configuration after publishing. Unsaved changes to this weave will also be discarded.`)) return;
    busy = true; updateControls();
    try {
      const { path, latest } = await latestForWrite();
      const next = latest.filter(item => item.id !== selected);
      await knott.stageFile(path, stringify(next));
      if (!alive) return;
      saved = next; await setCurrent(saved[0] || null);
      notify('Weave removal saved as a draft.', 'success');
    } catch (error) { if (alive) notify(error.message, 'error'); }
    finally { if (alive) await finishWrite(); }
  }
  async function refresh(event) {
    if (!alive) return;
    if (busy || chainPreviewBusy || refreshing) { pendingRefresh = true; return; }
    refreshing = true; updateControls();
    try {
      const nextManifest = await knott.config();
      const stringsChanged = serialise(manifest.strings) !== serialise(nextManifest.strings);
      if(event && !stringsChanged && !relevant(event))return;
      if(event && !visible()){defer(event);return;}
      const latest = await loadWeaves(knott);
      if (!alive) return;
      if(event && !visible()){defer(event);return;}
      const oldThreads=serialise([knownThreads,threadDiscoveryError]);
      if (!event || event.string==='*' || serialise(manifest.fabric)!==serialise(nextManifest.fabric)) {
        try {themeContext=await loadThemeContext(knott,nextManifest);threadDiscoveryError='';}
        catch(error){themeContext=null;threadDiscoveryError=error.message;}
      }
      if(!alive)return;
      if(event&&!visible()){defer(event);return;}
      knownThreads=discoverThreads(nextManifest,latest,themeContext);
      const threadsChanged=serialise([knownThreads,threadDiscoveryError])!==oldThreads;
      manifest = nextManifest; saved = latest; loadError = '';
      if (!current) {
        filePath = manifest.weaves || 'fabric/weaves/saved.yaml';
        await setCurrent(saved[0] || null);
      } else if (!dirty()) {
        filePath = manifest.weaves || 'fabric/weaves/saved.yaml';
        const item = selected ? saved.find(item => item.id === selected) : null;
        if ((selected && (!item || serialise(item) !== baselineRecord))) await setCurrent(item || saved[0] || null);
        else {
          const before = serialise(schema), previousReferences = serialise([[...references],[...relationSchemas]]), previousSource = sourceError;
          await readSchema();
          if (threadsChanged || stringsChanged || serialise(schema) !== before || previousReferences !== serialise([[...references],[...relationSchemas]]) || previousSource !== sourceError) renderConfig();
          await readRecords({reload: true});
          updateOptions(); await updatePreview();
        }
      } else {
        const before = serialise(schema), previousReferences = serialise([[...references],[...relationSchemas]]);
        await readSchema();
        if (threadsChanged || stringsChanged || serialise(schema) !== before || previousReferences !== serialise([[...references],[...relationSchemas]])) renderConfig();
        await readRecords({reload: true});
        updateOptions(); await updatePreview();
      }
    } catch (error) {
      if (!alive) return;
      loadError = error.message;
      if (!current) { current = defaultConfig(); selectionMode = 'all'; markClean(); renderConfig(); }
      await updatePreview();
    } finally {
      if (alive) { refreshing = false; updateControls(); if(chainLoaded&&allows('loom.chains'))await chainPanel.refresh(); }
      if (pendingRefresh && alive && !busy) { pendingRefresh = false; if(visible())await refresh();else defer(); }
    }
  }

  unsubscribe = knott.subscribe?.('*', event => { if(visible())void refresh(event);else defer(event); });
  await refresh();
  return {
    refresh,
    setActive,
    save,
    isDirty: () => busy || chainPreviewBusy || dirty() || chainPanel.isDirty(),
    focus() { if(layout.shown('weaves'))selector.focus();else if(layout.shown('chains'))chainToggle.focus();else previewToggle.focus(); },
    destroy() {
      alive = false; previewTicket++; sourceTicket++; recordsTicket++; selectionUI = null; inputUI = null;
      unsubscribe?.(); previewDispose?.(); chainPreview?.destroy(); chainPanel.destroy(); layout.destroy(); host.replaceChildren();
    }
  };
}
