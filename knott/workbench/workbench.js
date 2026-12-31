import {createExperience, authoringLevels, allowsAuthoring, experienceComparison} from './experience.js?v=1.5.0-alpha.1';
import {mountFabricPages} from './fabric-pages.js?v=1.5.0-alpha.4';
import {chainPath,chainPathAvailable,assertSavedChains} from '../core/chains.js?v=1.5.0-alpha.4';
import {openQuickAdd,validateQuickAdd} from './quick-add.js?v=1.5.0-alpha.2';
import {queueItems,focusedChanges,queueProgress} from './sequential-edit.js?v=04.18.4';
import {fieldKey,fieldProperties,planFieldChange,reviewFieldRemoval} from './bulk-fields.js?v=1.5.0-alpha.2';
import {editableFields,draftData,sharedValue,planBulk,bulkOperations,bulkOperandReady} from './bulk-edit.js?v=04.18.2';
import {processingStatus} from './processing.js?v=1.2.2';
import {fetchCumulativeUpdate,reviewUpdate,installReviewedUpdate} from './update-installation.js?v=1.5.0';
import {installedRelease,releaseRepository,catalogueURL,releasePage,updatePreference,createUpdateDiscovery,browserUpdatePath} from './update-discovery.js?v=1.5.0';
import {encodeDraftBackup,decodeDraftBackup,recoveryFingerprint,backupLimit} from './draft-recovery.js?v=04.16.1';
import {createKnotDraftStore,draftScope} from './knot-drafts.js?v=04.18.1';
import {recordKey,draftKey,changeSelection,planKnotDeletion} from './selection.js?v=04.18';
import {mountHelpPopups} from './help-popups.js?v=04.16';
import {sameData} from '../core/layout.js';
import {createReferenceSummaries,summaryText} from './reference-summary.js?v=1.5.0-alpha.2';
import {structuredSchemaEditor} from './structured-editor.js?v=04.20.8';
import {referenceSpecs,structuredText} from '../core/structured-list.js';
import {disclosure} from './disclosure.js?v=04.13.2';
import {loadThemeContract} from '../core/theme-contract.js?v=1.5.0-alpha.2';
import {directPublishingPreference} from '../core/site-publisher.js?v=04.14.1';
import {createProjectAccess,makeAuthentication,projectAuthentication} from './local-lock.js?v=04.14';
import { knott } from '../core/knott.js?v=0.6.0-rc.5&patch=1.5.0-alpha.4';
import { parse, stringify } from '../core/yaml.js';
import { GitHubRepository } from '../core/github.js?v=0.6.0-rc.5&patch=04.14.1';
import { createRepositorySession } from '../core/repository-session.js';
import { monitorPublication } from '../core/publishing.js';
import { referenceEditor, visibilityEditor, relationEditor } from './reference-editor.js?v=1.5.0-alpha.2';
import { resolveRelations } from '../core/relations.js?v=1.5.0-alpha.2';
import { referenceLabels as buildReferenceLabels } from '../core/references.js?v=04.14.1';
import { validateConditions } from '../core/conditions.js?v=04.14.1';
import { assertSchema, assertRecords } from '../core/validation.js?v=1.5.0-alpha.2';
import { el, button, display, download, icon, helpHint } from './dom.js';
import { formField, toggle } from './forms.js';
import { mountConfiguration } from './configuration.js?v=1.5.0-alpha.2';
import { createAppearance, accentOptions } from './appearance.js?v=04.20.10';
import { mountSiteAppearance } from './site-appearance.js?v=0.6.0-rc.5&patch=1.5.0-alpha.4';
import { recordView, fieldsTable, observeTableValues, recordColumns, nextSort, createRecordIndex, updateRecordSelection } from './records.js?v=0.6.0-rc.5&patch=1.5.0-alpha.2';
import { mountGettingStarted } from './getting-started.js?v=0.6.0-rc.5&patch=04.16';
import { tarFiles } from '../core/archive.js';
import { fieldDefaults } from '../core/field-values.js?v=04.14.1';
import { orderedList } from '../core/list-order.js';
import { recordFields, fieldTypes } from './fields.js?v=1.5.0-alpha.2';
import { createToast } from '../core/toast.js?v=04.9';
import { anchorMenu } from './menus.js';
import { issueUrl } from '../project.js';

export { knott };

const $ = id => document.getElementById(id);
const toaster = createToast($('toast'), { duration: 10000 });
anchorMenu($('string-menu'));
const reportIssue=$('report-issue'), reportUrl=issueUrl();
if(reportIssue){reportIssue.hidden=!reportUrl;if(reportUrl)reportIssue.href=reportUrl;}
let manifest, stringName, schema, knots = [], selected = null, view = 'table';
let editor = null, repository = null, repoSettings = {}, request = 0, renderTicket = 0, referenceLabels = {}, relationLabels = new Map();
let uiBusy = false, bench = 'knots';
let publication = null, publicationMonitor = null, updateReceipt = null;
let fabricPages=null;
let activeWorkspace = 'workbench', loom = null, loomMount = null, loomModule = null, workspaceRequest = 0;
let benchPending = new Set(), benchRefresh = null;
let projectManifest, projectConfigTicket=0;
let projectEditor = null, projectReturnFocus = null, pendingProjectFocus = null;
let settingsVisible=false, activeSettingsSection="appearance";
const websiteSections={experience:'settings-experience',preferences:'settings-preferences',accessibility:'settings-accessibility',appearance:'appearance',content:'settings-content',connections:'settings-connections',regions:'settings-regions',mappings:'settings-mappings',advanced:'settings-advanced'};
const settingsSections={...websiteSections,'local-lock':'local-lock-settings',configuration:'configuration',drafts:'draft-recovery',updates:'update-settings',repository:'project-settings',publishing:'publishing-settings',storage:'storage-settings'};
let connectionAttempt = 0, connecting = false;
let stopObservingTable = () => {};
let recordSnapshot = null, renderedKnots = null, editorialFilter='all', readyBaseCache=null;
let selectionMode=false, selectionScope=null, selectionKeys=new Set(), selectionAnchor=null, selectionItems=new Map();
const workspaceFocus = { workbench: null, loom: null };
const projectRoot = new URL('../../', import.meta.url).href;
const experiencePreferences=createExperience({project:projectRoot});
const updateChecks=updatePreference(projectRoot);
const updates=createUpdateDiscovery({onChange:renderUpdateStatus});
const localEditorialScope=draftScope(projectRoot);
const editorialScope = () => draftScope(projectRoot,repoSettings);
const visibleEditorialScope = scope => scope===editorialScope()||scope===localEditorialScope;
const editorialStore = (scope=editorialScope()) => createKnotDraftStore(()=>localStorage,scope);
let editorialWarning='';
function editorialDrafts(){
  const scopes=[...new Set([editorialScope(),localEditorialScope])], drafts=[];editorialWarning='';
  for(const scope of scopes){try{drafts.push(...editorialStore(scope).read().map(d=>({...d,scope})));}catch{editorialWarning='Some unfinished drafts could not be read from browser storage.';}}
  return drafts;
}
function persistEditorial(current){
  if(!visibleEditorialScope(current.scope))throw new Error('The repository or branch changed. Return to the original destination to save this draft.');
  const entry=editorialStore(current.scope).save({id:current.draftId||crypto.randomUUID(),string:stringName,originalId:current.originalId,base:current.base,data:current.data,tab:current.tab,source:current.tab==='source'?current.source:null},current.draftRevision||null);
  current.draftId=entry.id;current.draftRevision=entry.revision;current.dirty=false;current.editorial=true;
  $('edit-state').textContent='Draft saved';
  return entry;
}
function saveEditorial(){
  if(uiBusy||editor?.kind!=='record')return;
  const first=!editor.draftId;persistEditorial(editor);
  if(first){$('record-menu').hidden=false;$('record-actions').replaceChildren(button('Discard draft',safe(discardEditorial),'quiet','file-x'));}
  renderRecords();notify('Unfinished knot saved in this browser. It is not ready to publish.','success');
}
function discardEditorial(){
  if(editor?.kind!=='record'||!editor.draftId)return;
  if(!confirm('Discard this unfinished draft? Any earlier ready or published version remains unchanged.'))return;
  editorialStore(editor.scope).remove(editor.draftId,editor.draftRevision);dismiss(true);notify('Unfinished draft discarded.');
}
mountHelpPopups();
const sortMemory=new Map();
function sortPreference(mode=bench) {
  const key=`knott:sort:${projectRoot}:${stringName}:${mode}`;
  if(!sortMemory.has(key)) {try{const value=JSON.parse(localStorage.getItem(key)||'null');sortMemory.set(key,value&&typeof value.key==='string'&&['ascending','descending'].includes(value.direction)?value:null);}catch{sortMemory.set(key,null);}}
  return sortMemory.get(key);
}
function changeSort(key) {
  const storageKey=`knott:sort:${projectRoot}:${stringName}:${bench}`;
  const next=nextSort(sortPreference(),key);sortMemory.set(storageKey,next);
  try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{}
  const wrap=$('records').querySelector('.table-wrap'), position=wrap?.scrollLeft||0, top=wrap?.scrollTop||0;
  renderRecords();const updated=$('records').querySelector('.table-wrap');if(updated){updated.scrollLeft=position;updated.scrollTop=top;}
  [...$('records').querySelectorAll('.sort-heading')].find(node=>node.dataset.sortKey===key)?.focus({preventScroll:true});
}
const publicationKey = `knott:publication:${projectRoot}`;
const repositorySettingsKey = `knott:repository:${projectRoot}`;
const repositorySession = createRepositorySession({ project: projectRoot });
const directPreference=directPublishingPreference(projectRoot);
let projectAccess, workspaceStarted=false;
async function publishedAuthentication(){
  // Never use a pending manifest draft to decide whether the public login is enabled.
  const response=await fetch(new URL('knott.yaml',projectRoot),{cache:'no-cache'});
  if(!response.ok)throw new Error(`Cannot read project access (HTTP ${response.status}).`);
  const value=parse(await response.text());
  if(!value||typeof value.strings!=='object'||!value.strings)throw new Error('Invalid project configuration.');
  return projectAuthentication(value);
}
async function openLocalLock(){
  const current=projectPanel('Workbench login','local-lock');if(!current)return;
  const source=await knott.readFile('knott.yaml',{fresh:true});if(projectEditor!==current)return;
  const config=parse(source), existing=projectAuthentication(config), detail=$('project-detail');
  detail.append(el('p','One account for this project. Save, then publish or export knott.yaml to make the login active across browsers. Fabric remains public. This client-side gate is not authentication; the verifier is public and can be bypassed or attacked offline. GitHub still authorizes writes.','hint'));
  detail.append(el('p',projectAccess?.enabled?'Published login is enabled.':'Published login is not enabled.','hint'));
  const username=formField('Username',existing?.username||'',modifiedProject);username.input.autocomplete='username';detail.append(username.wrapper);
  const password=formField('New password','',modifiedProject,{type:'password',hint:'Use a unique password of at least twelve characters, never your GitHub password or token.'});password.input.autocomplete='new-password';detail.append(password.wrapper);
  const confirmation=formField('Confirm password','',modifiedProject,{type:'password'});confirmation.input.autocomplete='new-password';detail.append(confirmation.wrapper);
  async function saveAuthentication(disable=false){
    await operation(async()=>{
      if(disable){config.workbench={...config.workbench,authentication:{enabled:false}};}
      else {if(password.input.value!==confirmation.input.value)throw new Error('Passwords do not match.');config.workbench={...config.workbench,authentication:await makeAuthentication(username.input.value,password.input.value)};}
      await knott.stageConfiguration('knott.yaml',stringify(config),source);
      password.input.value='';confirmation.input.value='';closeProject(true);notify('Login draft saved. Publish or export to activate on the next page load.','success');
    });
  }
  current.save=safe(()=>saveAuthentication());
  $('project-actions').append(button(existing?'Save new credentials':'Enable login',current.save,'primary'));
  if(existing)$('project-actions').append(button('Disable login',safe(async()=>{if(confirm('Disable project login after publishing this change?'))await saveAuthentication(true);}),'quiet destructive'));
}
$('local-lock-settings').onclick=()=>safe(openLocalLock)();
$('project-sign-out').onclick=()=>{
  if(uiBusy||!projectAccess?.enabled)return;
  if(workspacesDirty()||projectEditor?.dirty||(!knott.status().storageAvailable&&knott.changes().length)){notify('Save or discard unfinished edits before signing out. Export drafts if browser storage is unavailable.','error');return;}
  const result=projectAccess.signOut();if(result.warning){document.body.dataset.access='pending';$('local-lock-form').hidden=true;$('local-lock-status').textContent=result.warning;return;}document.body.dataset.access='pending';globalThis.location.reload();
};
$('local-lock-form').addEventListener('submit',async event=>{
  event.preventDefault();const field=$('local-lock-password'),submit=$('local-lock-submit');if(submit.disabled||!projectAccess)return;submit.disabled=true;
  try{if(!await projectAccess.signIn($('project-login-username').value,field.value,{remember:$('local-lock-remember').checked===true}))throw new Error('Incorrect username or password.');field.value='';$('local-lock-status').textContent='';await startWorkspace();if(projectAccess.warning)notify(projectAccess.warning,'error');}
  catch(error){$('local-lock-status').textContent=error.message;field.value='';field.focus();}finally{submit.disabled=false;}
});
const publishingEnabled = () => projectManifest?.publishing?.enabled === true;
const safe = action => (...args) => Promise.resolve().then(() => action(...args)).catch(showError);
const titleOf = record => display(record[schema?.presentation?.primary || schema?.fields?.find(field=>field.type!=='relation')?.name || 'id'] ?? record.id);
function notify(message, kind = 'info') { toaster.show(message, { kind }); }
function draftNotice(action = 'Draft saved') {
  return knott.status().storageAvailable ? `${action} locally.` : `${action} for this visit only. Export drafts before leaving.`;
}
async function operation(action,{announce=false}={}) {
  if (uiBusy) return;
  uiBusy = true;
  $('workspace').inert = true;
  $('loom-workspace').inert = true; $('fabric-workspace').inert = true;
  $('project-detail').inert = true; $('project-actions').inert = true; $('settings-navigation').inert=true;
  document.querySelector('.top').inert = true;
  // The update panel announces through the non-inert project-state live region.
  if(!announce)document.body.setAttribute('aria-busy','true');
  updateStatus();
  try { return await action(); }
  finally {
    uiBusy = false; $('workspace').inert = false; $('loom-workspace').inert = false; $('fabric-workspace').inert = false;
    $('project-detail').inert = false; $('project-actions').inert = false; $('settings-navigation').inert=false; document.querySelector('.top').inert = false;
    document.body.removeAttribute('aria-busy'); updateStatus();
    if(pendingProjectFocus){restoreProjectFocus(pendingProjectFocus);pendingProjectFocus=null;}
    if(activeWorkspace==='workbench')await flushBenchChanges();
  }
}
function showError(error) {
  let message = error?.message || String(error);
  if(error?.status===401&&!error.connectionHandled){
    const warning=disconnectRepository();if(warning)message+=` ${warning}`;
    if(projectEditor?.kind==='commit')showCommit({reviewState:projectEditor.reviewState});
  }
  notify(message, 'error');
}
function updateStatus() {
  const status = knott.status(), count = status.dirtyCount;
  $('change-count').textContent = count;
  $('mobile-commit').hidden = !count; $('mobile-commit').disabled = !count || uiBusy;
  $('mobile-commit-label').textContent = `${publishingEnabled()?'Publish':'Commit'} changes (${count})`;
  $('commit-label').textContent = publishingEnabled() ? 'Publish' : 'Commit';
  $('commit-icon').dataset.icon = publishingEnabled() ? 'cloud-arrow-up' : 'code-branch';
  $('commit').disabled = !count || uiBusy; $('commit').hidden = !count;
  $('connection-status').textContent = repository ? `${repoSettings.owner}/${repoSettings.repo} · ${repoSettings.branch}` : 'Local drafts';
  $('connection-button').dataset.connected = String(!!repository);
  $('connection-label').textContent = repository ? 'Connected' : connecting ? 'Connecting…' : 'Local';
  $('connection-button').setAttribute('aria-label', repository ? 'Repository connected' : 'Repository not connected');
  $('connection-button').title = repository ? `Connected to ${repoSettings.owner}/${repoSettings.repo} · ${repoSettings.branch}` : 'Connect a repository';
  if(projectEditor?.kind==='repository') {
    if(projectEditor.connectionNode)projectEditor.connectionNode.textContent=repository?'Connected':connecting?'Connecting…':'Not connected';
    if(projectEditor.connectAction)projectEditor.connectAction.textContent=connecting?'Connecting…':repository?'Reconnect':'Connect repository';
    if(projectEditor.disconnectAction)projectEditor.disconnectAction.hidden=!repository&&!connecting&&!repositorySession.load();
    if(projectEditor.reviewAction)projectEditor.reviewAction.disabled=!repository||!count||uiBusy;
  }
  if (projectEditor?.kind === 'start' && projectEditor.connectionNode) {
    projectEditor.connectionNode.textContent = repository
      ? `Repository: ${repoSettings.owner}/${repoSettings.repo} · ${repoSettings.branch}`
      : connecting ? 'Repository: connecting…' : 'Repository: local drafts';
  }
  if(editor?.kind==='record'&&!editor.dirty&&!editor.draftId&&editor.originalId)$('edit-state').textContent=recordIsReady(editor.data)?'Ready':'';
  $('file-status').textContent = count ? `${count} file${count === 1 ? '' : 's'} pending` : '';
  $('status').textContent = status.storageWarning || '';
  const link = $('publication-status'), matches = publication && publication.repository === `${repoSettings.owner}/${repoSettings.repo}` && publication.branch === repoSettings.branch;
  link.hidden = !matches;
  if (matches) {
    const symbol=publication.state==='published'?'circle-check':publication.state==='failed'?'circle-x':'cloud-arrow-up';
    if(link.dataset.state!==publication.state||link.querySelector('.publication-label')?.textContent!==publication.label)link.replaceChildren(icon(symbol),el('span',publication.label,'publication-label'));
    link.dataset.state=publication.state||'';link.href=publication.url;link.title=`Commit ${publication.sha.slice(0,7)}. ${publication.detail || 'Open publishing status in GitHub.'}`;
  }else{link.replaceChildren();delete link.dataset.state;link.removeAttribute('href');link.removeAttribute('title');}
  if(projectEditor?.kind==='publishing'&&projectEditor.statusNode)projectEditor.statusNode.textContent=matches?publication.label:'No publishing status checked.';
}
function workspacesDirty() { return !!editor?.dirty || !!loom?.isDirty() || !!fabricPages?.isDirty(); }
function loadLoomModule() {
  // Importing the module does not mount a workspace or read project data.
  return loomModule ||= import('./loom.js?v=0.6.0-rc.5&patch=1.5.0-alpha.4').catch(error=>{loomModule=null;throw error;});
}
function preloadLoom() {
  const preload=()=>{ if(workspaceStarted && document.body.dataset.access==='ready') void loadLoomModule().catch(()=>{}); };
  if(typeof globalThis.requestIdleCallback==='function') globalThis.requestIdleCallback(preload,{timeout:1500});
  else setTimeout(preload,150);
}
function mountLoomOnce() {
  const host=$('loom-workspace');
  if(!loomMount){
    const loading=el('p','Loading Loom…','hint'), panel=el('div',null,'loom-test');loading.setAttribute('role','status');panel.append(loading);host.replaceChildren(panel);host.setAttribute('aria-busy','true');
    loomMount=loadLoomModule().then(({mountLoom})=>mountLoom({host,knott,notify,onDirty:updateStatus,getAuthoringLevel:()=>experiencePreferences.level,active:activeWorkspace==='loom'&&!settingsVisible,isVisible:()=>activeWorkspace==='loom'&&!settingsVisible})).then(controller=>{
      loom=controller;host.removeAttribute('aria-busy');return controller;
    }).catch(error=>{
      loomMount=null;host.removeAttribute('aria-busy');
      const message=el('p','Unable to load Loom.','hint'), panel=el('div',null,'loom-test');message.setAttribute('role','status');panel.append(message,button('Retry',safe(()=>switchWorkspace('loom'))));host.replaceChildren(panel);throw error;
    });
  }
  return loomMount;
}
async function switchWorkspace(next) {
  if(uiBusy)return;
  if(settingsVisible){if(!canLeaveProject())return;closeProject(true);}
  if(projectEditor || (next===activeWorkspace && (next!=='loom'||loom)&&(next!=='fabric'||fabricPages?.loaded)))return;
  const ticket=++workspaceRequest;
  activeWorkspace=next;
  $('workspace').hidden=next!=='workbench';$('loom-workspace').hidden=next!=='loom';$('fabric-workspace').hidden=next!=='fabric';
  $('fabric-view').setAttribute('aria-pressed',String(next==='fabric'));
  $('workbench-view').setAttribute('aria-pressed',String(next==='workbench'));
  $('loom-view').setAttribute('aria-pressed',String(next==='loom'));
  $('skip-workspace').href=next==='loom'?'#loom-workspace':next==='fabric'?'#fabric-workspace':'#browser';
  document.title=`Knott / ${next==='loom'?'Loom':next==='fabric'?'Fabric':'Workbench'}`;
  if(next!=='loom')void loom?.setActive(false);
  const host=next==='loom'?$('loom-workspace'):next==='fabric'?$('fabric-workspace'):$('workspace');
  function restoreFocus(){
    const remembered=workspaceFocus[next];
    if(remembered&&remembered!==host&&host.contains(remembered)&&!remembered.disabled)remembered.focus();
    else if(next==='loom')loom?loom.focus():host.focus();
    else if(next==='fabric')host.focus();
    else (!$('inspector').hidden?$('inspector-title'):$('browser')).focus();
  }
  restoreFocus();
  if(next==='loom') {
    const wasMounted=!!loom;
    if(!loom) await mountLoomOnce();
    // The last requested view wins, even if the first import is still pending.
    if(ticket!==workspaceRequest||settingsVisible){if(activeWorkspace!=='loom'||settingsVisible)void loom.setActive(false);return;}
    const refreshing=loom.setActive(true);
    if(!wasMounted && document.activeElement===host)restoreFocus();
    await refreshing;
  } else if(next==='fabric'){fabricPages??=mountFabricPages({host,knott,notify,onDirty:updateStatus,getAuthoringLevel:()=>experiencePreferences.level});await fabricPages.refresh();}
  else await flushBenchChanges();
}
function canLeaveProject() {
  return !uiBusy && (!projectEditor?.dirty || confirm('Discard the unsaved changes in these project settings? Previously saved drafts will remain.'));
}
function setSettingsVisible(visible) {
  if(settingsVisible===visible)return;
  settingsVisible=visible;
  const dialog=$('project-dialog'), page=$('settings-content-area');
  if(visible){
    if(dialog.open)dialog.close();
    document.body.append($('toast'));
    $('settings-publishing-nav').append($('publishing-tabs'));
    page.append($('project-head'),$('project-detail'),$('project-actions'));
    ++workspaceRequest;void loom?.setActive(false);
  }else{
    dialog.append($('project-head'),$('publishing-tabs'),$('project-detail'),$('project-actions'));
    if(activeWorkspace==='loom')void loom?.setActive(true).catch(showError);
    if(activeWorkspace==='fabric')fabricPages?.applyExperience();
  }
  $('settings-workspace').hidden=!visible;
  $('workspace').hidden=visible||activeWorkspace!=='workbench';$('loom-workspace').hidden=visible||activeWorkspace!=='loom';
  $('settings-menu').setAttribute('aria-pressed',String(visible));
  $('fabric-workspace').hidden=visible||activeWorkspace!=='fabric';
  $('fabric-view').setAttribute('aria-pressed',String(!visible&&activeWorkspace==='fabric'));
  $('workbench-view').setAttribute('aria-pressed',String(!visible&&activeWorkspace==='workbench'));
  $('loom-view').setAttribute('aria-pressed',String(!visible&&activeWorkspace==='loom'));
  $('skip-workspace').href=visible?'#settings-workspace':activeWorkspace==='loom'?'#loom-workspace':activeWorkspace==='fabric'?'#fabric-workspace':'#browser';
  document.title=`Knott / ${visible?'Settings':activeWorkspace==='loom'?'Loom':activeWorkspace==='fabric'?'Fabric':'Workbench'}`;
  $('project-close').setAttribute('aria-label',visible?'Return to workspace':'Close project dialog');
  $('project-close').title=visible?'Return to workspace':'Close project dialog';
}
const specialisedSettings={connections:'settings.advanced',mappings:'settings.advanced',advanced:'settings.advanced',configuration:'settings.configuration'};
const sectionAllowed=section=>!specialisedSettings[section]||experiencePreferences.allows(specialisedSettings[section]);
let settingsOptionGroups,settingsLevel;
function updateSettingsAvailability(){
  if(settingsLevel===experiencePreferences.level)return;
  const selector=$('settings-section-select');
  settingsOptionGroups??=Array.from(selector.querySelectorAll('optgroup'),group=>({group,options:Array.from(group.querySelectorAll('option'))}));
  for(const [section,id] of Object.entries(settingsSections))$(id).hidden=!sectionAllowed(section);
  for(const {group,options} of settingsOptionGroups)group.replaceChildren(...options.filter(o=>sectionAllowed(o.value)));
  settingsLevel=experiencePreferences.level;selector.value=activeSettingsSection;
}
function selectSettingsSection(section,title){
  updateSettingsAvailability();
  for(const [key,id] of Object.entries(settingsSections))$(id).setAttribute('aria-pressed',String(key===section));
  if(Object.hasOwn(settingsSections,section)){activeSettingsSection=section;$('settings-section-select').value=section;}
  $('project-title').textContent=title;
  $('project-detail').scrollTop=0;
}
function projectPanel(title,kind) {
  if(!canLeaveProject()||!sectionAllowed(kind))return null;
  const dialog=$('project-dialog'),page=Object.hasOwn(settingsSections,kind);
  if(!projectEditor)projectReturnFocus=document.activeElement;
  projectEditor={kind,dirty:false};
  setSettingsVisible(page);
  dialog.classList.toggle('configuration-dialog',kind==='configuration');
  $('publishing-tabs').hidden=!page;
  selectSettingsSection(kind,title);$('project-state').textContent='';
  $('project-detail').replaceChildren();$('project-actions').replaceChildren();
  if(!page&&!dialog.open){dialog.append($('toast'));dialog.showModal();}
  const activeTab=settingsSections[kind];
  if(page&&activeTab){if(document.activeElement!==$('settings-section-select'))$(activeTab).focus();}else $('project-title').focus();
  return projectEditor;
}
function modifiedProject() { if(projectEditor){projectEditor.dirty=true;$('project-state').textContent='Unsaved';} }
function restoreProjectFocus(preferred) {
  let target=preferred;
  const menu=target?.closest('details.menu');
  if(menu&&!menu.open)target=menu.querySelector('summary');
  if(!target||target===document.body||!document.body.contains(target)||target.disabled||target.closest('[hidden]'))target=$(activeWorkspace==='loom'?'loom-view':activeWorkspace==='fabric'?'fabric-view':'workbench-view');
  target.focus();
}
function closeProject(force=false) {
  if(!force&&!canLeaveProject())return;
  projectEditor=null;setSettingsVisible(false);if($('project-dialog').open)$('project-dialog').close();document.body.append($('toast'));
  const target=projectReturnFocus||$(activeWorkspace==='loom'?'loom-view':activeWorkspace==='fabric'?'fabric-view':'workbench-view');
  projectReturnFocus=null;
  if(uiBusy)pendingProjectFocus=target;else restoreProjectFocus(target);
}
function openGettingStarted() {
  const current = projectPanel('Getting started', 'start');
  if (!current) return;
  const openWorkspace = next => safe(async () => {
    closeProject();
    if (!projectEditor) await switchWorkspace(next);
  });
  const guide = mountGettingStarted({
    host: $('project-detail'),
    actions: $('project-actions'),
    onWorkbench: openWorkspace('workbench'),
    onRepository: safe(openRepository),
    onPublishing: safe(openPublishing),
    onLoom: openWorkspace('loom')
  });
  current.connectionNode = guide.connectionNode;
  updateStatus();
}
function modified() {
  if (!editor) return;
  editor.dirty = true; $('edit-state').textContent = 'Unsaved';
  // Once explicitly saved, subsequent edits to the unfinished draft auto-save.
  if(editor.kind==='record'&&editor.draftId){try{persistEditorial(editor);}catch(error){notify(error.message,'error');}} $('structure-state').hidden = !(editor.kind === 'schema' && $('inspector').hidden);
}
function canLeave() {
  if (uiBusy) return false;
  if (editor?.dirty && !confirm('Discard the unsaved changes in this inspector? Previously saved drafts will remain.')) return false;
  return true;
}
let stopObservingTitle=()=>{};
function setInspectorTitle(title){
  stopObservingTitle(); const heading=$('inspector-title'), text=el('span',title,'table-cell-value inspector-title-value');
  text.dataset.label=title;heading.replaceChildren(text);stopObservingTitle=observeTableValues(heading);
}
function panel(title, tabs = false) {
  $('inspector').hidden = false; $('structure-state').hidden=true; setInspectorTitle(title); $('record-menu').hidden = true; $('record-menu').open = false; $('record-actions').replaceChildren();
  $('inspector-tabs').hidden = !tabs; $('edit-state').textContent = editor?.dirty ? 'Unsaved' : editor?.draftId?'Draft saved':editor?.kind==='record'&&editor.originalId&&recordIsReady(editor.data)?'Ready':'';
  $('detail').replaceChildren(); $('inspector-actions').replaceChildren();
  if(bench==='knots')renderRecords();
}
function dismiss(force = false) {
  if (!force && !canLeave()) return;
  resetSelection();
  editor = null; selected = null; $('inspector').hidden = true; $('structure-state').hidden=true;
  bench = 'knots'; markNav(); renderRecords();
}
function markNav() {
  $('bench-knots').setAttribute('aria-pressed',String(bench==='knots'));
  $('bench-fields').setAttribute('aria-pressed',String(bench==='strings'));
  $('columns').hidden=bench!=='knots';$('field-order').hidden=bench!=='strings';
  for(const [id,mode] of [['columns','columns'],['field-order','order']])$(id).setAttribute('aria-pressed',String(editor?.kind==='schema'&&editor.openField===mode&&!$('inspector').hidden));
  $('strings').value = stringName || '';
  $('heading').textContent = bench === 'strings' ? 'Fields' : 'Knots';
  $('empty-work').textContent = bench === 'strings' ? 'Select a field' : 'Select a knot';
  $('new').title = $('new').ariaLabel = bench === 'strings' ? 'New field' : 'New knot';
  $('new-label').textContent=$('new').title;
  $('workspace-hint').textContent=bench==='strings'?'Fields define the selected string. Choose a field to edit it. Order arranges fields for every knot. Save stages the whole structure.':'A string is a collection, such as Games or Recipes. Open a knot to edit it. Columns controls the table layout; Page fields is in String actions.';
  $('view-menu').hidden = bench === 'strings';
  $('select-mode').hidden=!schema||(!selectionMode&&!experiencePreferences.allows('workbench.bulk-edit'));
  if(editor?.kind==='schema'&&!$('inspector').hidden){
    const sourceAvailable=editor.tab==='source'||experiencePreferences.allows('workbench.schema-source');
    $('source-tab').hidden=!sourceAvailable;$('inspector-tabs').hidden=!sourceAvailable;
  }
  $('select-mode').title=bench==='strings'?'Select fields':'Select knots';$('select-mode').setAttribute('aria-label',$('select-mode').title);$('selection-bar').setAttribute('aria-label',bench==='strings'?'Field selection':'Knot selection');
  $('select-mode').setAttribute('aria-pressed',String(selectionMode));
  $('structure-state').hidden = !(editor?.kind==='schema' && editor.dirty && $('inspector').hidden);
  $('bench-knots').disabled = !schema; $('bench-fields').disabled = !schema; $('columns').disabled = !schema; $('field-order').disabled = !schema; $('page-fields').disabled = !schema; $('new').disabled = !schema;
  $('export-string').disabled = !stringName;
  $('remove-string').disabled = !stringName;
}
async function renderNav(nextManifest) {
  manifest = nextManifest || await knott.config();
  projectConfigTicket++;projectManifest=manifest;
  const items = Object.entries(manifest.strings).map(([name, definition]) => {
    const item = el('option', definition.label || name); item.value = name; return item;
  });
  const blank = el('option', items.length ? 'Select string' : 'No strings'); blank.value = ''; blank.disabled = true; blank.hidden = !!items.length;
  $('strings').replaceChildren(blank, ...items); $('strings').disabled = !items.length; markNav();
}
function benchDependsOn(name) {
  return name==='*'||name===stringName||(schema?.fields.some(field=>field.type==='relation'&&field.string===name)||referenceSpecs(schema).some(spec=>spec.field.string===name));
}
function queueBenchChange(event) {
  benchPending.add(event?.string||'*');updateStatus();
  if(activeWorkspace==='workbench'&&!uiBusy)void flushBenchChanges().catch(showError);
  else if(activeWorkspace==='loom'||activeWorkspace==='fabric'){
    // Project-wide controls still need the manifest, but not the hidden table.
    const ticket=++projectConfigTicket;
    void knott.config().then(next=>{if(ticket===projectConfigTicket){projectManifest=next;updateStatus();}}).catch(showError);
  }
}
async function flushBenchChanges() {
  if(benchRefresh)return benchRefresh;
  if(activeWorkspace!=='workbench'||uiBusy||!benchPending.size)return;
  benchRefresh=(async()=>{
    while(activeWorkspace==='workbench'&&!uiBusy&&benchPending.size){
      const topics=benchPending;benchPending=new Set();
      try {
        const next=await knott.config();
        if(activeWorkspace!=='workbench'||uiBusy){for(const name of topics)benchPending.add(name);break;}
        const manifestChanged=JSON.stringify(next)!==JSON.stringify(manifest);
        if(manifestChanged)await renderNav(next);
        const name=stringName, ticket=request;
        if(!name||!manifest.strings[name]){
          if(manifestChanged&&!editor?.dirty){const first=Object.keys(manifest.strings)[0];if(first)await selectString(first,{initial:true});else emptyWorkspace();}
          else if(name&&!manifest.strings[name])notify('The selected String no longer exists. Your unfinished form is retained; export any needed values before leaving it.','error');
          continue;
        }
        if(!manifestChanged&&![...topics].some(benchDependsOn))continue;
        const [structure,records]=await Promise.all([knott.schema(name),knott.get(name)]);
        const [labels,related]=await Promise.all([referenceMap(name,structure,records),resolveRelations(knott,name,structure,{records})]);
        if(activeWorkspace!=='workbench'||uiBusy){for(const topic of topics)benchPending.add(topic);break;}
        if(request!==ticket||stringName!==name)continue;
        const fingerprint=(value)=>JSON.stringify(value,(_key,item)=>item instanceof Map?[...item]:item);
        if(fingerprint([schema,knots,referenceLabels,relationLabels])!==fingerprint([structure,records,labels,related])){
          const previous=$('records').querySelector('.table-wrap'), left=previous?.scrollLeft||0, top=previous?.scrollTop||0;
          schema=structure;knots=records;referenceLabels=labels;relationLabels=related;renderRecords();
          const table=$('records').querySelector('.table-wrap');if(table){table.scrollLeft=left;table.scrollTop=top;}
        } else renderRecords();
      } catch(error){showError(error);}
    }
    updateStatus();
  })();
  try{await benchRefresh;}finally{benchRefresh=null;if(activeWorkspace==='workbench'&&!uiBusy&&benchPending.size)void flushBenchChanges().catch(showError);}
}
async function referenceMap(name, structure, records) {
  return buildReferenceLabels(knott, name, structure, records, display);
}
function fieldValue(record, name) { if(relationLabels.has(name))return (relationLabels.get(name).get(record.id)||[]).map(item=>item.label).join(' · ')||'—';const field=schema?.fields.find(field=>field.name===name);if(field?.type==='structured-list')return structuredText(field,record[name],referenceLabels)||'—';return referenceLabels[name]?.[record[name]] ?? display(orderedList(field,record[name])); }
function emptyWorkspace() {
  resetSelection();
  request++;editor=null;selected=null;stringName=null;schema=null;knots=[];referenceLabels={};relationLabels=new Map();bench='knots';
  $('inspector').hidden=true;$('structure-state').hidden=true;$('new').hidden=true;$('toolbar').hidden=true;
  markNav();renderRecords();updateStatus();
}
async function selectString(name, {initial = false} = {}) {
  if (!initial && !canLeave()) { markNav(); return; }
  const ticket = ++request;
  const [structure, records] = await Promise.all([knott.schema(name), knott.get(name)]);
  if (ticket !== request) return;
  const [labels,relations]=await Promise.all([referenceMap(name,structure,records),resolveRelations(knott,name,structure,{records})]);
  if(ticket!==request)return;
  resetSelection();editor = null; selected = null; $('inspector').hidden = true;
  stringName = name; editorialFilter='all'; schema = structure; knots = records; referenceLabels=labels;relationLabels=relations;
  $('new').hidden = false; $('toolbar').hidden = false; $('search').value = '';searchState(false);
  markNav(); renderRecords(); updateStatus();
  if (bench === 'strings') await openStructure({skipGuard:true});
}
function updateViewControl() {
  const label=view==='table'?'Table':'List';
  $('view-label').textContent=label;$('view-icon').dataset.icon=view;
  $('view-options').setAttribute('aria-label',`View options: ${label}`);$('view-options').title=`View options: ${label}`;
  $('list-view').setAttribute('aria-pressed',String(view==='list'));$('table-view').setAttribute('aria-pressed',String(view==='table'));
}
function replaceRecords(...nodes) {
  renderedKnots=null;
  stopObservingTable();
  const root = $('records');
  root.replaceChildren(...nodes);
  if([...root.querySelectorAll('tr,.record,.unfinished-row')].some(row=>row.dataset.workbenchRow||row.dataset.draftId)){
    const draftList=root.querySelector('.unfinished-knots');
    const scroll=root.querySelector('.table-wrap')||(!root.querySelector('.record-list')&&draftList?draftList:root);
    const footer=el('div',null,'records-end');
    const top=button('Back to top',()=>{scroll.scrollTop=0;root.scrollTop=0;if(draftList)draftList.scrollTop=0;scroll.focus({preventScroll:true});},'quiet','arrow-up');
    if(!scroll.className.includes('table-wrap'))scroll.tabIndex=-1;
    footer.append(top);scroll.append(footer);
  }
  stopObservingTable = observeTableValues(root);
}
// Match stable keys, not labels or row indices (which can change during sorting).
function acknowledgeRows(keys,{drafts=false}={}){
  const rows=[...$('records').querySelectorAll('tr,.record,.unfinished-row')].filter(row=>keys.includes(drafts?row.dataset.workbenchDraft:row.dataset.workbenchRow));
  for(const row of rows){
    row.classList.toggle('just-saved',true);
    row.addEventListener('animationend',()=>row.classList.remove('just-saved'),{once:true});
  }
  if(rows.length===1){
    const row=rows[0];row.scrollIntoView?.({block:'nearest',inline:'nearest'});
    (row.tagName==='BUTTON'?row:row.querySelector('button'))?.focus({preventScroll:true});
  }
  return rows.length;
}
function closeCompletedEditor(){
  selected=null;editor=bench==='strings'?schemaListEditor():null;
  $('inspector').hidden=true;$('structure-state').hidden=true;
  $('detail').replaceChildren();$('inspector-actions').replaceChildren();$('record-actions').replaceChildren();$('record-menu').hidden=true;$('record-menu').open=false;
  $('edit-state').textContent='';markNav();
}
function resetSelection(){
  selectionMode=false;selectionScope=null;selectionKeys=new Set();selectionAnchor=null;selectionItems=new Map();
  $('selection-bar').hidden=true;$('select-mode').setAttribute('aria-pressed','false');
}
function selectionContext(){return JSON.stringify([bench,stringName,editorialScope()]);}
function isSelectionEditor(){return ['selection','field-selection','sequence'].includes(editor?.kind);}
function schemaListEditor(){return {kind:'schema',data:structuredClone(schema),dirty:false,tab:'form',source:null,originalKeys:new Set(schema.fields.map(f=>f.name)),openField:null};}
function leaveSelection(){if(!canLeave())return;if(bench==='strings'){resetSelection();editor=schemaListEditor();$('inspector').hidden=true;markNav();renderRecords();}else dismiss(true);}
function visibleSelectionKeys(){return [...$('records').querySelectorAll('.selection-control')].map(node=>node.dataset.selectionKey);}
function decorateSelection(node,key,label){
  node.classList.toggle('selection-control',true);node.dataset.selectionKey=key;
  node.setAttribute('role','checkbox');node.setAttribute('aria-checked',String(selectionKeys.has(key)));node.setAttribute('aria-label',`Select ${label}`);
  const mark=el('span',selectionKeys.has(key)?'✓':'','selection-mark');mark.setAttribute('aria-hidden','true');node.prepend(mark);
}
function selectionChanged(focusKey=null){
  const before=$('records').querySelector('.table-wrap'),left=before?.scrollLeft||0,top=before?.scrollTop||0,outer=$('records').scrollTop||0;
  if(!selectionKeys.size&&isSelectionEditor()){editor=bench==='strings'?schemaListEditor():null;$('inspector').hidden=true;}
  if(selectionKeys.size&&(isSelectionEditor()||window.innerWidth>820))openSelection();else renderRecords();
  const after=$('records').querySelector('.table-wrap');if(after){after.scrollLeft=left;after.scrollTop=top;}$('records').scrollTop=outer;
  if(focusKey)[...$('records').querySelectorAll('.selection-control')].find(node=>node.dataset.selectionKey===focusKey)?.focus({preventScroll:true});
}
function toggleSelection(key,event={}){
  if(!selectionMode||uiBusy||!canLeave())return;
  selectionKeys=changeSelection(selectionKeys,visibleSelectionKeys(),key,selectionAnchor,event.shiftKey===true);
  selectionAnchor=key;selectionChanged(key);
}
function toggleSelectionMode(){
  if(uiBusy||!schema)return;
  if(selectionMode){leaveSelection();return;}
  if(!experiencePreferences.allows('workbench.bulk-edit'))return;
  if(!canLeave())return;
  editor=null;selected=null;$('inspector').hidden=true;selectionMode=true;selectionScope=selectionContext();markNav();renderRecords();
}
function renderSelectionBar(){
  const host=$('selection-bar');host.hidden=!selectionMode;if(!selectionMode)return;
  const visible=visibleSelectionKeys(), hidden=[...selectionKeys].filter(key=>!visible.includes(key)).length;
  const all=visible.length>0&&visible.every(key=>selectionKeys.has(key));
  const selectAll=button(all?'Deselect visible':'Select visible',()=>{if(!canLeave())return;for(const key of visible)all?selectionKeys.delete(key):selectionKeys.add(key);selectionAnchor=null;selectionChanged();},'quiet');selectAll.disabled=!visible.length;
  const clear=button('Clear',()=>{if(!canLeave())return;selectionKeys.clear();selectionAnchor=null;selectionChanged();},'quiet');clear.disabled=!selectionKeys.size;
  const review=button('Review selection',()=>{if(!isSelectionEditor()||$('inspector').hidden)openSelection();$('inspector-title').focus();},'quiet');review.disabled=!selectionKeys.size;
  const count=el('span',`${selectionKeys.size} selected${hidden?` · ${hidden} hidden`:''}`,'small');count.setAttribute('aria-live','polite');
  host.replaceChildren(count,selectAll,clear,review);
}
function openSelection(){
  if(!selectionMode||!selectionKeys.size||uiBusy)return;
  if(bench==='strings')return openFieldSelection();
  const items=[...selectionKeys].map(key=>selectionItems.get(key)).filter(Boolean);
  const current={kind:'selection',dirty:false,scope:selectionContext(),string:stringName,items:structuredClone(items),schema:structuredClone(schema),changes:Object.create(null),loading:new Set()};
  editor=current;selected=null;panel(`${items.length} selected`);
  const records=items.filter(item=>item.kind==='record'),drafts=items.filter(item=>item.kind==='draft');
  $('detail').append(el('p',`${records.length} knots · ${drafts.length} unfinished drafts`,'muted'),el('p','Enable only the fields you want to change. Other values stay untouched. Changes are saved locally until publication.','hint'));
  const list=el('div',null,'selection-review');for(const item of items){const line=el('div',null,'selection-review-row');line.append(el('span',titleOf(item.kind==='record'?item.record:item.draft.data)),el('span',item.kind==='record'?(recordIsReady(item.record)?'Ready':'Published'):'Draft','small muted'));list.append(line);}$('detail').append(list);
  const menu=el('details',null,'menu bulk-actions-menu'), trigger=el('summary','Actions','button');trigger.prepend(icon('ellipsis'));trigger.setAttribute('aria-label','Bulk actions');
  const actions=el('div',null,'menu-popover');menu.append(trigger,actions);$('inspector-actions').append(menu);
  const del=button(`Delete ${records.length} selected knot${records.length===1?'':'s'}`,safe(()=>deleteSelected(current)),'destructive selection-delete','trash');del.disabled=!records.length;
  const discard=button(`Discard ${drafts.length} selected draft${drafts.length===1?'':'s'}`,safe(()=>discardSelected(current)),'destructive selection-delete','file-x');discard.disabled=!drafts.length;
  mountBulkEditor(current,actions);
  if(experiencePreferences.allows('workbench.sequential-edit'))actions.append(button('Edit sequentially',safe(()=>openSequence(current)),'bulk-action','list-checks'));
  if(actions.children.length)actions.append(el('hr',null,'project-menu-divider'));
  actions.append(discard,del);
  for(const action of actions.querySelectorAll('button'))action.addEventListener('click',()=>{menu.open=false;if(editor===current)trigger.focus({preventScroll:true});});
}
// A sequential session is an in-memory queue; saved revisions retain the existing
// editorial storage and publication lifecycle. No queue action writes directly to Git.
function checkSequence(current){
  if(editor!==current||!selectionMode||selectionContext()!==current.scope||!sameData(schema,current.schema))throw new Error('The String, schema or repository changed. Return to the selection and start again.');
}
function openSequence(selection){
  checkSelectionReview(selection);if(!canLeave())return;
  const fields=editableFields(selection.schema);if(!fields.length)throw new Error('There are no editable fields in this String.');
  const drafts=editorialDrafts();if(editorialWarning)throw new Error(editorialWarning);
  const items=queueItems(selection.items,visibleSelectionKeys(),drafts.filter(d=>d.string===selection.string));
  const current={kind:'sequence',scope:selection.scope,string:selection.string,schema:selection.schema,items,fields:new Set(),index:0,results:new Map(),dirty:false,phase:'setup',generation:0};
  editor=current;panel('Sequential editing');
  const root=el('div',null,'sequence-setup');$('detail').append(el('p',`${items.length} selected entries · Choose the fields to edit on each knot. Values are saved individually, not applied to every knot.`,'hint'),root);
  const start=button('Start editing',safe(async()=>{checkSequence(current);if(!current.fields.size)return;current.phase='edit';await renderSequence(current);}), 'primary','check');start.disabled=true;
  for(const field of fields){const control=el('input');control.type='checkbox';control.name=`sequence-field-${field.name}`;control.setAttribute('aria-label',`Include ${field.label||field.name}`);const label=el('label',field.label||field.name,'sequence-choice');label.prepend(control);label.append(el('span',field.type,'small muted'));root.append(label);control.addEventListener('change',()=>{control.checked?current.fields.add(field.name):current.fields.delete(field.name);start.disabled=!current.fields.size;});}
  $('inspector-actions').append(button('Back',safe(()=>returnToSelection(current)),'quiet'),start);
}
function returnToSelection(current){checkSequence(current);if(!canLeave())return;current.dirty=false;openSelection();}
async function sequenceNavigate(current,index,skip=false){
  checkSequence(current);if(!canLeave())return;
  if(skip&&current.index<current.items.length&&!current.results.has(current.index))current.results.set(current.index,'skipped');
  current.index=index;current.dirty=false;await renderSequence(current);
}
async function renderSequence(current){
  checkSequence(current);const ticket=++current.generation;current.dirty=false;current.changes=Object.create(null);current.data=null;current.form=null;
  const total=current.items.length,done=queueProgress(current.results,total);
  panel('Sequential editing');const detail=$('detail'),actions=$('inspector-actions');
  const header=el('div',null,'sequence-header'),row=el('div',null,'sequence-position');
  row.append(el('span',current.index<total?`${current.index+1} of ${total}`:'Queue complete'),el('span',`${done.handled} of ${total} handled`,'small muted'));header.append(row);
  const progress=el('progress');progress.setAttribute('max',String(total));progress.setAttribute('value',String(done.handled));progress.setAttribute('aria-label','Entries handled');header.append(progress);detail.append(header);
  if(current.index>=total){
    detail.append(el('p',`${done.drafts} drafts saved · ${done.ready} marked ready · ${done.skipped} skipped`,'hint'),el('p','Changes remain local until you publish. You can return to any entry or go back to the selection.','muted'));
    actions.append(button('Previous',safe(()=>sequenceNavigate(current,total-1)),'quiet'),button('Done',safe(()=>returnToSelection(current)),'primary','check'));return;
  }
  const item=current.items[current.index], label=titleOf(item.kind==='record'?item.record:item.draft.data);
  detail.append(el('h3',label==='—'?'Untitled knot':label,'sequence-title'),el('p',`${item.kind==='draft'?'Unfinished draft':recordIsReady(item.record)?'Ready':'Published'}${current.results.has(current.index)?` · ${current.results.get(current.index)==='draft'?'Draft saved':current.results.get(current.index)==='ready'?'Marked ready':'Skipped'}`:''}`,'small muted'));
  const nav=el('div',null,'sequence-nav'),previous=button('Previous',safe(()=>sequenceNavigate(current,current.index-1)),'quiet'),skip=button('Skip',safe(()=>sequenceNavigate(current,current.index+1,true)),'quiet');
  previous.disabled=current.index===0;nav.append(previous,skip);detail.append(nav);
  const menu=el('details',null,'menu bulk-actions-menu'),trigger=el('summary','Actions','button'),options=el('div',null,'menu-popover');trigger.prepend(icon('ellipsis'));trigger.setAttribute('aria-label','Sequential actions');menu.append(trigger,options);actions.append(menu);
  const save=button('Save draft & next',safe(()=>saveSequence(current,false)),'bulk-action','floppy-disk'),ready=button('Mark ready & next',safe(()=>saveSequence(current,true)),'bulk-action','check');save.disabled=ready.disabled=true;
  options.append(save,ready,el('hr',null,'project-menu-divider'),button('Return to selection',safe(()=>returnToSelection(current)),'bulk-action'));
  for(const action of options.querySelectorAll('button'))action.addEventListener('click',()=>{menu.open=false;if(editor===current)trigger.focus({preventScroll:true});});
  const host=el('div',null,'sequence-form');host.append(el('p','Loading fields…','muted'));detail.append(host);
  try{
    current.baseline=structuredClone(item.kind==='record'?item.record:draftData(item.draft));current.data=structuredClone(current.baseline);
    const sync=()=>{if(editor!==current||ticket!==current.generation)return;current.changes=focusedChanges(current.baseline,current.data,current.fields);current.dirty=Object.keys(current.changes).length>0;$('edit-state').textContent=current.dirty?'Unsaved':'';save.disabled=ready.disabled=!current.dirty;};
    const form=await recordFields(current.schema,current.data,knott,sync,{source:current.string,only:current.fields});
    if(editor!==current||ticket!==current.generation)return;
    current.form=form;host.replaceChildren(form);sync();
    host.append(el('p','Only the chosen fields are shown. Conditional fields still follow the full schema; Mark ready validates the entire knot.','small muted'));
  }catch(error){if(editor===current&&ticket===current.generation)host.replaceChildren(el('p',error.message,'hint'),el('p','Skip this entry or return to the selection to repair it individually.','muted'));}
}
async function saveSequence(current,ready){
  checkSequence(current);if(uiBusy||!current.dirty||!current.form)return;
  const index=current.index,item=current.items[index],scope=item.kind==='draft'?item.draft.scope:editorialScope();
  if(!visibleEditorialScope(scope))throw new Error('The repository or branch changed. Reopen the selection.');
  if(ready&&scope!==editorialScope()&&!confirm('Mark this unassigned draft ready for the connected repository?'))return;
  let warning='';
  $('edit-state').textContent=ready?'Marking ready…':'Saving draft…';
  try{await operation(async()=>{
    checkSequence(current);const definition=manifest.strings[current.string],path=definition.data;
    const [expected,liveSchema]=await Promise.all([knott.readFile(path,{fresh:true}),knott.readFile(definition.schema,{fresh:true}).then(parse)]);
    checkSequence(current);if(!sameData(liveSchema,current.schema))throw new Error('The field structure changed. Reopen the selection.');
    const drafts=editorialDrafts();if(editorialWarning)throw new Error(editorialWarning);
    const plan=planBulk([item],parse(expected),drafts,liveSchema,current.changes,{string:current.string,scope,ready,pages:definition.publish?.enabled===true});
    const store=editorialStore(scope);let replacement;
    if(ready){
      const targets=new Map([[current.string,Promise.resolve(plan.records)]]),getTarget=name=>{if(!targets.has(name))targets.set(name,knott.get(name));return targets.get(name);};
      await assertRecords(plan.affected,liveSchema,getTarget);
      await knott.stageFile(path,stringify(plan.records),{expected,provenance:{source:'workbench',origin:'mark-ready'}});
      try{store.removeMany(plan.entries.filter(x=>x.expected!==null).map(x=>({id:x.entry.id,revision:x.expected})));}catch(error){warning=`Marked ready, but draft cleanup failed. Do not mark the same draft ready again: ${error.message}`;}
      const record=plan.affected[0];replacement={key:recordKey(record.id),kind:'record',record};
    }else{
      const draft={...store.saveMany(plan.entries)[0],scope};replacement={key:draftKey(draft),kind:'draft',draft};
    }
    // Record the successful write before refreshing. Never repeat it if refresh fails.
    current.items[index]=replacement;current.results.set(index,ready?'ready':'draft');current.dirty=false;current.changes=Object.create(null);current.form=null;
    selectionKeys.delete(item.key);selectionKeys.add(replacement.key);selectionAnchor=null;current.index=index+1;
    try{await reloadCollection();}catch(error){warning=[warning,`Saved, but refreshing failed: ${error.message}`].filter(Boolean).join(' ');}
  });}catch(error){if(editor===current)$('edit-state').textContent=current.dirty?'Unsaved':'Saved';throw error;}
  if(editor===current){await renderSequence(current);notify(warning||(ready?draftNotice('Knot marked ready'):'Draft saved in this browser.'),warning?'error':'success');}
}
function mountBulkEditor(current,actions){
  let values;try{values=current.items.map(item=>item.kind==='record'?item.record:draftData(item.draft));}catch(error){$('detail').append(el('p',error.message,'hint'));return;}
  const fields=editableFields(current.schema), root=el('div',null,'bulk-fields');$('detail').append(root);
  const save=button('Save drafts',safe(()=>applyBulkSelection(current,false)),'bulk-action','floppy-disk');
  const ready=button('Mark ready',safe(()=>applyBulkSelection(current,true)),'bulk-action','check');
  actions.append(save,ready);
  const sync=()=>{const active=Object.keys(current.changes);current.dirty=active.length>0;$('edit-state').textContent=current.dirty?'Unsaved':'';const blocked=!active.length||current.loading.size>0||active.some(name=>!bulkOperandReady(fields.find(f=>f.name===name),current.changes[name]));save.disabled=ready.disabled=blocked;};
  sync();
  for(const field of fields){
    const initial=sharedValue(values,field.name), wrapper=el('section',null,'bulk-field'), head=el('div',null,'bulk-field-head'), label=el('label',field.label||field.name), enabled=el('input');enabled.type='checkbox';enabled.name=`bulk-enable-${field.name}`;enabled.setAttribute('aria-label',`Edit ${field.label||field.name}`);label.prepend(enabled);head.append(label,el('span',field.type,'small muted'));wrapper.append(head);
    const summary=el('p',initial.mixed?'Mixed values':(initial.value===undefined?'Not set':field.type==='structured-list'?`${initial.value?.length||0} items`:display(initial.value)),'bulk-field-value');wrapper.append(summary);
    const wide=['textarea','markdown','list','structured-list'].includes(field.type),controls=el('div',null,`bulk-field-editor${wide?' bulk-field-editor-wide':''}`);controls.hidden=true;wrapper.append(controls);root.append(wrapper);
    let generation=0, modeValues=new Map();
    enabled.addEventListener('change',safe(async()=>{
      ++generation;modeValues=new Map();
      if(!enabled.checked){delete current.changes[field.name];current.loading.delete(field.name);controls.hidden=true;controls.replaceChildren();summary.hidden=false;sync();return;}
      summary.hidden=true;controls.hidden=false;
      const host=el('div',null,'bulk-operand');
      const action=formField('Operation','set',safe(async value=>renderOperand(value)),{options:bulkOperations(field)});
      action.input.setAttribute('aria-label',`Operation for ${field.label||field.name}`);action.input.name=`bulk-operation-${field.name}`;
      controls.replaceChildren(action.wrapper,host);
      async function renderOperand(mode){
        const ticket=++generation;
        if(!modeValues.has(mode))modeValues.set(mode,mode==='set'&&!initial.mixed?structuredClone(initial.value):undefined);
        const draft={[field.name]:modeValues.get(mode)};
        const change=()=>{if(editor!==current||ticket!==generation)return;modeValues.set(mode,structuredClone(draft[field.name]));current.changes[field.name]={mode,value:modeValues.get(mode)};sync();};
        current.changes[field.name]={mode,value:modeValues.get(mode)};
        if(mode==='clear'){current.loading.delete(field.name);host.hidden=true;host.replaceChildren();controls.classList.toggle('bulk-clear',true);sync();return;}
        host.hidden=false;controls.classList.toggle('bulk-clear',false);current.loading.add(field.name);sync();host.replaceChildren(el('p','Loading field…','muted'));
        try{
          const f={...field,label:mode==='increase'||mode==='decrease'?'Amount':'Value'};delete f.visibleWhen;
          if(mode!=='set'){delete f.min;delete f.max;f.required=false;}
          const form=await recordFields({...current.schema,fields:[f]},draft,knott,change,{source:current.string});
          if(editor!==current||ticket!==generation)return;
          if(field.type==='boolean'){
            const control=formField('Value',draft[field.name]===undefined?'':String(draft[field.name]),value=>{draft[field.name]=value===''?undefined:value==='true';change();},{options:[{value:'',label:'Choose…'},{value:'true',label:'True'},{value:'false',label:'False'}]});
            form.replaceChildren(control.wrapper);
          }
          host.replaceChildren(form);
          const help=mode==='increase'||mode==='decrease'?'Enter a positive amount. Every selected knot must already have a number.':field.type==='list'&&mode==='append'?'Existing items are kept; exact duplicates are skipped.':field.type==='list'&&mode==='remove'?'Remove exact matching items only.':field.type==='structured-list'&&mode==='append'?'Existing items are kept. Item IDs must not collide.':mode==='append'||mode==='prepend'?'Text is joined exactly as entered, including spaces and line breaks.':'';
          if(help)host.append(el('p',help,'small muted bulk-operation-hint'));
        }catch(error){if(editor===current&&ticket===generation){enabled.checked=false;delete current.changes[field.name];controls.hidden=true;summary.hidden=false;throw error;}}
        finally{if(editor===current&&ticket===generation){current.loading.delete(field.name);sync();}}
      }
      await renderOperand('set');
    }));
  }
}
async function applyBulkSelection(current,ready){
  checkSelectionReview(current);if(current.loading.size)return;
  if(!Object.keys(current.changes).length)throw new Error('Enable at least one field.');
  if(Object.entries(current.changes).some(([name,change])=>!bulkOperandReady(current.schema.fields.find(f=>f.name===name),change)))throw new Error('Complete all enabled operations before continuing.');
  const draftScopes=new Set(current.items.filter(i=>i.kind==='draft').map(i=>i.draft.scope));
  if(draftScopes.size>1)throw new Error('Select drafts from one storage scope at a time.');
  const scope=[...draftScopes][0]||editorialScope();
  if(!visibleEditorialScope(scope))throw new Error('The repository changed. Review the selection again.');
  if(scope!==editorialScope()&&current.items.some(i=>i.kind==='record'))throw new Error('Edit unassigned drafts separately from connected knots.');
  const fields=Object.keys(current.changes).map(name=>{const change=current.changes[name];return `${current.schema.fields.find(f=>f.name===name)?.label||name}: ${bulkOperations(current.schema.fields.find(f=>f.name===name)).find(o=>o.value===change.mode)?.label||change.mode}${change.mode==='clear'?'':` ${JSON.stringify(change.value)}`}`;});
  const names=current.items.map(i=>titleOf(i.kind==='record'?i.record:i.draft.data));
  if(!confirm(`${ready?'Mark ready':'Save drafts for'} ${current.items.length} selected entries?\n\nFields: ${fields.join(', ')}\nEntries: ${names.join(', ')}${ready&&scope!==editorialScope()?'\nUnassigned drafts will be staged for the connected repository.':''}\n\nOther values remain unchanged. Publish is separate.`))return;
  let warning='',completedKeys=[];
  await operation(async()=>{
    checkSelectionReview(current);const definition=manifest.strings[current.string], path=definition.data;
    const [expected,liveSchema]=await Promise.all([knott.readFile(path,{fresh:true}),knott.readFile(definition.schema,{fresh:true}).then(parse)]);
    if(!sameData(liveSchema,current.schema))throw new Error('The field structure changed. Review the selection again.');
    const drafts=editorialDrafts();if(editorialWarning)throw new Error(editorialWarning);
    const plan=planBulk(current.items,parse(expected),drafts,liveSchema,current.changes,{string:current.string,scope,ready,pages:definition.publish?.enabled===true});
    const store=editorialStore(scope);
    if(ready){
      // Name the failing entry; the core still validates the complete collection and routes on staging.
      const targets=new Map([[current.string,Promise.resolve(plan.records)]]);
      const getTarget=name=>{if(!targets.has(name))targets.set(name,knott.get(name));return targets.get(name);};
      for(const row of plan.affected){try{await assertRecords([row],liveSchema,getTarget);}catch(error){throw new Error(`${titleOf(row)} (${row.id}): ${error.message}`);}}
      await knott.stageFile(path,stringify(plan.records),{expected,provenance:{source:'workbench',origin:'mark-ready'}});
      try{store.removeMany(plan.entries.filter(x=>x.expected!==null).map(x=>({id:x.entry.id,revision:x.expected})));}catch(error){warning=`Changes marked ready, but draft cleanup failed. Do not mark the same drafts ready again: ${error.message}`;}
      completedKeys=plan.affected.map(record=>record.id);
      if(editorialFilter==='drafts'||editorialFilter==='published')editorialFilter='all';
    }else{store.saveMany(plan.entries);completedKeys=plan.entries.map(({entry})=>draftKey({...entry,scope}));if(['ready','published'].includes(editorialFilter))editorialFilter='all';}
    current.dirty=false;selectionKeys.clear();selectionAnchor=null;closeCompletedEditor();
    try{await reloadCollection();}catch(error){warning=[warning,`Saved, but refreshing failed: ${error.message}`].filter(Boolean).join(' ');}
  });
  const visible=acknowledgeRows(completedKeys,{drafts:!ready});
  notify(warning||(ready?draftNotice('Selected knots marked ready'):'Selected drafts saved in this browser.')+(visible<completedKeys.length?' Some saved entries are hidden by the current filter.':''),warning?'error':'success');
}
function checkSelectionReview(current){
  if(editor!==current||!selectionMode||selectionContext()!==current.scope||current.items.length!==selectionKeys.size||current.items.some(item=>!selectionKeys.has(item.key)))throw new Error('Selection changed. Review it again.');
}
async function deleteSelected(current){
  checkSelectionReview(current);const records=current.items.filter(item=>item.kind==='record');if(!records.length)return;
  if(!canLeave())return;
  if(!confirm(`Stage deletion of ${records.length} selected knot(s)? Unfinished drafts are not discarded. Publish remains separate.`))return;
  await operation(async()=>{
    checkSelectionReview(current);
    // A single managed file operation validates all remaining records and incoming references.
    const path=manifest.strings[current.string].data, expected=await knott.readFile(path,{fresh:true});
    const drafts=editorialDrafts();if(editorialWarning)throw new Error(editorialWarning);
    const next=planKnotDeletion(parse(expected),records.map(item=>item.record),drafts.filter(d=>d.string===current.string));
    await knott.stageFile(path,stringify(next),{expected,provenance:{source:'workbench',origin:'bulk-remove'}});
    for(const item of records)selectionKeys.delete(item.key);
    editor=null;$('inspector').hidden=true;await reloadCollection();
  });
  notify(draftNotice(`${records.length} knot removal(s) staged`),'success');
}
async function discardSelected(current){
  checkSelectionReview(current);const drafts=current.items.filter(item=>item.kind==='draft');if(!drafts.length)return;
  const scopes=new Set(drafts.map(item=>item.draft.scope));
  if(scopes.size!==1)throw new Error('Select drafts from one repository scope at a time. Unassigned and connected drafts use separate browser storage.');
  const scope=drafts[0].draft.scope;if(!visibleEditorialScope(scope))throw new Error('The repository changed. Review again.');
  if(!canLeave())return;
  if(!confirm(`Discard ${drafts.length} unfinished draft(s)? Ready and published versions will remain unchanged.`))return;
  await operation(async()=>{
    checkSelectionReview(current);editorialStore(scope).removeMany(drafts.map(item=>item.draft));
    for(const item of drafts)selectionKeys.delete(item.key);editor=null;$('inspector').hidden=true;renderRecords();
  });notify(`${drafts.length} unfinished draft(s) discarded.`,'success');
}
function renderRecords() {
  if(selectionMode&&selectionContext()!==selectionScope){resetSelection();if(isSelectionEditor()){editor=bench==='strings'?schemaListEditor():null;$('inspector').hidden=true;}}
  updateViewControl();
  $('knot-status-filter').hidden=true;
  if (!schema) {
    recordSnapshot=null;editorialFilter='all';
    const nodes=[];
    if(manifest&&!Object.keys(manifest.strings).length){const empty=el('div',null,'empty');empty.append(el('h3','No strings'),button('New string',newString));nodes.push(empty);}
    replaceRecords(...nodes);
    return;
  }
  if(bench==='strings'&&selectionMode){renderSelectedFields();return;}
  if (bench === 'strings' && editor?.kind === 'schema') { renderFieldList(editor); return; }
  // Only the active collection is retained. New data, schemas or resolved labels
  // replace the snapshot, so search and display never reuse an old revision.
  const dependencies=[knots,schema,referenceLabels,relationLabels];
  if (!recordSnapshot || dependencies.some((value,index)=>value!==recordSnapshot.dependencies[index])) {
    const summary=createReferenceSummaries(schema,referenceLabels);
    const referenceKeys=schema.fields.filter(field=>field.type==='markdown'&&field.internalReferences).map(field=>field.name);
    recordSnapshot={dependencies,summary,index:createRecordIndex(knots,[...Object.keys(referenceLabels),...relationLabels.keys(),...referenceKeys],(record,key)=>{const parts=summary(record,key);return parts?summaryText(parts):fieldValue(record,key);})};
  }
  const query = $('search').value.trim().toLowerCase();
  const layout=editor?.kind==='schema'&&editor.openField==='columns'?editor.data:schema;
  const fullDetails=$('inspector').hidden || editor?.kind==='schema'&&editor.openField==='columns';
  const label=manifest.strings[stringName]?.label || stringName;
  const sort=sortPreference();
  // Column drafts can mutate in place; derive the layout key from actual visible columns.
  const columns=recordColumns(layout,fullDetails);
  const local=editorialDrafts().filter(d=>d.string===stringName);
  const baseline=readyBase();const readyIds=new Set(baseline?knots.filter(record=>recordIsReady(record,baseline)).map(record=>record.id):[]);
  renderEditorialFilter(local.length,readyIds.size,knots.length-readyIds.size);
  const draftVersions=local.map(d=>[d.scope,d.id,d.revision]);
  if(selectionMode){
    selectionItems=new Map([...knots.map(record=>({key:recordKey(record.id),kind:'record',record})),...local.map(draft=>({key:draftKey(draft),kind:'draft',draft}))].map(item=>[item.key,item]));
    for(const key of selectionKeys)if(!selectionItems.has(key))selectionKeys.delete(key);
  }
  const key=JSON.stringify([stringName,query,view,label,sort,editorialFilter,[...readyIds],draftVersions,editorialWarning,selectionMode,[...selectionKeys],columns.map(name=>[name,layout.fields.find(f=>f.name===name)?.label||name,layout.fields.find(f=>f.name===name)?.type])]);
  if (renderedKnots?.snapshot===recordSnapshot && renderedKnots.key===key) {
    if (renderedKnots.root&&!selectionMode) updateRecordSelection(renderedKnots.root,selected);
    if(!selectionMode)for(const row of $('records').querySelectorAll('.unfinished-row'))row.setAttribute('aria-current',String(row.dataset.draftId===editor?.draftId));
    renderSelectionBar();return;
  }
  const records=editorialFilter==='drafts'?[]:recordSnapshot.index.filter(query).filter(record=>editorialFilter==='all'||(editorialFilter==='ready'?readyIds.has(record.id):!readyIds.has(record.id)));
  const unfinished=el('section',null,'unfinished-knots');
  const visibleDrafts=(editorialFilter==='all'||editorialFilter==='drafts'?local:[]).filter(d=>!query||JSON.stringify(d.data).toLowerCase().includes(query)||(d.source||'').toLowerCase().includes(query));
  if(editorialWarning)unfinished.append(el('p',editorialWarning,'hint'));
  if(visibleDrafts.length){
    const heading=el('div',null,'unfinished-heading');heading.append(el('h3','Drafts'),el('span',String(visibleDrafts.length),'small muted'));unfinished.append(heading);
    for(const draft of visibleDrafts){
      const label=titleOf(draft.data)==='—'?'Untitled knot':titleOf(draft.data);
      const row=button(label,selectionMode?event=>toggleSelection(draftKey(draft),event):safe(()=>openEditorial(draft)),'unfinished-row');row.append(el('span',draft.scope===localEditorialScope&&draft.scope!==editorialScope()?'Unassigned':draft.originalId?'Draft revision':'Draft','small muted'));
      row.dataset.draftId=draft.id;row.dataset.workbenchDraft=draftKey(draft);if(selectionMode)decorateSelection(row,draftKey(draft),label);else row.setAttribute('aria-current',String(editor?.draftId===draft.id));unfinished.append(row);
    }
  }
  const draftsNodes=unfinished.children.length?[unfinished]:[];
  if (!records.length) {
    const empty=el('div',null,'empty');empty.append(el('h3',query?'No matches':editorialFilter==='drafts'?'No unfinished drafts':editorialFilter==='ready'?'No ready knots':editorialFilter==='published'?'No published knots':'No knots'));
    replaceRecords(...draftsNodes,...(visibleDrafts.length?[]:[empty]));renderedKnots={snapshot:recordSnapshot,key,root:null};renderSelectionBar();return;
  }
  const root=recordView({schema:layout,records,selected,view,fullDetails,label,
    fieldValue:recordSnapshot.index.value,referenceSummary:recordSnapshot.summary,onOpen:safe(openRecord),sort,onSort:changeSort,multi:selectionMode?{has:record=>selectionKeys.has(recordKey(record.id)),toggle:(record,event)=>toggleSelection(recordKey(record.id),event),decorate:(node,record,label)=>decorateSelection(node,recordKey(record.id),label)}:null});
  replaceRecords(...draftsNodes,root);renderedKnots={snapshot:recordSnapshot,key,root};renderSelectionBar();
}

function defaults() {
  const values = fieldDefaults(schema);
  // Untouched list/checkbox controls still have their existing Workbench values.
  for (const field of schema.fields) {
    if (['list','structured-list', 'boolean'].includes(field.type) && values[field.name] == null) {
      values[field.name] = field.type !== 'boolean' ? [] : false;
    }
  }
  return values;
}
function readyBase(){
  const pending=knott.changes().find(file=>file.path===manifest?.strings?.[stringName]?.data);
  if(!pending){readyBaseCache=null;return null;}
  if(readyBaseCache?.path===pending.path&&readyBaseCache.source===pending.base)return readyBaseCache.records;
  try{const records=new Map((pending.base===null?[]:parse(pending.base)).map(item=>[item.id,item]));readyBaseCache={path:pending.path,source:pending.base,records};return records;}catch{return null;}
}
function recordIsReady(record,baseline=readyBase()){
  // Array.filter passes an index as the second argument; callers use an explicit callback.
  return !!baseline&&!sameData(record,baseline.get(record.id));
}
function renderEditorialFilter(drafts,ready,published){
  const host=$('knot-status-filter');host.hidden=!drafts&&!ready&&editorialFilter==='all';
  if(host.hidden)return;
  const signature=JSON.stringify([drafts,ready,published,editorialFilter]);
  if(host.dataset.signature===signature)return;
  host.dataset.signature=signature;
  host.replaceChildren(...[['all','All',drafts+ready+published],['drafts','Drafts',drafts],['ready','Ready',ready],['published','Published',published]].map(([value,label,count])=>{
    const control=button(`${label} (${count})`,()=>{editorialFilter=value;renderRecords();},'quiet');control.setAttribute('aria-pressed',String(editorialFilter===value));return control;
  }));
}
function newRecord() { if(!canLeave())return;if(selectionMode)resetSelection();return openRecord(defaults(), true,true); }
async function openRecord(record, isNew = false, skipGuard = false) {
  if (!skipGuard && !canLeave()) return;
  if(!isNew){const saved=editorialDrafts().find(d=>d.string===stringName&&d.originalId===record.id);if(saved)return openEditorial(saved,true);}
  selected = isNew ? null : record.id;
  editor = {kind:'record', data:structuredClone(record), originalId:isNew ? null : record.id, dirty:isNew, tab:'form', source:null,scope:editorialScope(),base:isNew?null:structuredClone(record),ready:!isNew&&recordIsReady(record)};
  await renderEditor();
  if (isNew) $('detail').querySelector('input,textarea,select')?.focus();
  else if (window.innerWidth<=820) $('inspector-title').focus();
}
async function openEditorial(draft,skipGuard=false){
  if(!skipGuard&&!canLeave())return;
  if(!visibleEditorialScope(draft.scope))throw new Error('This draft belongs to a different repository or branch.');
  const latest=editorialStore(draft.scope).read().find(d=>d.id===draft.id);
  if(!latest||latest.string!==stringName)throw new Error('This draft is no longer available.');
  editor={kind:'record',data:structuredClone(latest.data),originalId:latest.originalId,base:latest.base,dirty:false,tab:latest.tab==='source'?'source':'form',source:latest.source,scope:draft.scope,draftId:latest.id,draftRevision:latest.revision,editorial:true};
  selected=latest.originalId;await renderEditor();
}
function applySource() {
  if (!editor || editor.tab !== 'source') return;
  const parsed = parse(editor.source);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Use a YAML mapping for this record or structure.');
  if (editor.kind === 'record' && editor.originalId && parsed.id !== editor.originalId) throw new Error('Keep the existing id unchanged. It connects this knot to its references.');
  if (editor.kind === 'schema') {
    assertSchema(parsed);
    const removed=[...editor.originalKeys].filter(key=>!parsed.fields.some(field=>field.name===key));
    const added=parsed.fields.some(field=>!editor.originalKeys.has(field.name));
    if(added && removed.some(key=>knots.some(record=>Object.hasOwn(record,key)))) throw new Error('Field key cannot be changed while values exist. Change its label instead, or remove and add fields separately.');
  }
  editor.data = parsed;
  if(editor.kind==='schema'&&editor.openField!==null&&typeof editor.openField==='number'&&!parsed.fields[editor.openField])editor.openField='order';
}
async function switchEditorTab(tab) {
  if (uiBusy) return;
  if (!editor || editor.tab === tab) return;
  if(tab==='source'&&editor.kind==='schema'&&!experiencePreferences.allows('workbench.schema-source'))return;
  applySource(); editor.tab = tab; editor.source = tab === 'source' ? stringify(editor.data) : null; if(editor.draftId){try{persistEditorial(editor);}catch(error){editor.dirty=true;notify(error.message,'error');}} await renderEditor();
}
async function quickAddToRecord(current, field, reference, trigger) {
  if(uiBusy||editor!==current||current.tab!=='form'||current.quickAddOpening||$('inspector').querySelector('.quick-add-dialog[open]'))return;
  const source=stringName,scope=editorialScope(),originalSchema=structuredClone(schema),structured=field.type==='structured-list';
  if(!manifest.strings[reference.string])throw new Error('The linked String is not available.');
  trigger.disabled=true;current.quickAddOpening=true;
  try{
    const targetSchema=await knott.schema(reference.string), label=manifest.strings[reference.string].label||reference.string;
    if(editor!==current||stringName!==source)return;
    await openQuickAdd({host:$('inspector'),trigger,label,field,reference,targetSchema,source,parentId:current.data.id,client:knott,recordFields,previousValue:structured?undefined:current.data[field.name],rows:structured&&Array.isArray(current.data[field.name])?current.data[field.name]:[],isCurrent:()=>editor===current&&stringName===source&&current.tab==='form'&&$('detail').contains(trigger)&&scope===editorialScope(),
      save:async(target,item)=>{
        if(uiBusy||editor!==current||stringName!==source||scope!==editorialScope()||!visibleEditorialScope(current.scope))throw new Error('The editing destination changed. Cancel and reopen Quick Add.');
        if(current.scope!==scope&&!confirm(`Stage the new Knot for ${repoSettings.owner}/${repoSettings.repo} (${repoSettings.branch})? The parent draft remains unassigned until marked ready.`))throw new Error('Creation cancelled. No Knot was staged.');
        return operation(async()=>{
          if(current.draftId&&editorialStore(current.scope).read().find(d=>d.id===current.draftId)?.revision!==current.draftRevision)throw new Error('The parent draft changed in another tab. Cancel and reopen it.');
          const [liveParent,liveTarget]=await Promise.all([knott.schema(source),knott.schema(reference.string)]);
          if(!sameData(liveParent,originalSchema)||!sameData(liveParent.fields.find(f=>f.name===field.name),field)||!sameData(liveTarget,targetSchema))throw new Error('A String schema changed. Cancel and reopen the parent Knot.');
          const rows=structured&&Array.isArray(current.data[field.name])?current.data[field.name]:[];
          const entry=await validateQuickAdd({client:knott,source,parentId:current.data.id,field,reference,targetSchema:liveTarget,target,item,rows});
          const record=await knott.add(reference.string,target,{provenance:{source:'workbench',origin:'quick-add'}});
          current.data[field.name]=structured?[...rows,{...entry,[reference.name]:record.id}]:record.id;
          modified();return record;
        });
      },completed:async()=>{
        try{const top=$('detail').scrollTop;await renderEditor();$('detail').scrollTop=top;const next=Array.from($('detail').querySelectorAll('.quick-add-trigger')).find(node=>node.dataset.quickAddField===field.name&&node.dataset.quickAddReference===reference.name);next?.focus({preventScroll:true});notify(draftNotice(`Knot added to ${label} and linked to ${structured?'this list':field.label||field.name}`),'success');}
        catch(error){notify(`Knot staged and linked, but refreshing the form failed: ${error.message}. Your editing buffer is retained.`,'error');}
      }});
  }finally{trigger.disabled=false;current.quickAddOpening=false;}
}
async function renderEditor() {
  const current = editor;
  if (!current || !['record','schema'].includes(current.kind)) return;
  const ticket=++renderTicket;
  const isRecord = current.kind === 'record';
  if(!isRecord&&bench==='strings')renderFieldList(current);
  const title = isRecord
    ? current.originalId ? titleOf(current.data) : current.draftId?(titleOf(current.data)==='—'?'Untitled knot':titleOf(current.data)):'New knot'
    : ({columns:'Columns',order:'Field order',pages:'Page fields'})[current.openField] ? ({columns:'Columns',order:'Field order',pages:'Page fields'})[current.openField]
      : current.data.fields[current.openField]?.label || current.data.fields[current.openField]?.name || 'Structure';
  panel(title, true);
  const sourceAvailable=isRecord||current.tab==='source'||experiencePreferences.allows('workbench.schema-source');
  $('source-tab').hidden=!sourceAvailable;
  $('inspector-tabs').hidden=!sourceAvailable;
  $('form-tab').setAttribute('aria-pressed',String(current.tab === 'form')); $('source-tab').setAttribute('aria-pressed',String(current.tab === 'source'));
  if (current.tab === 'source') {
    const label = el('label','YAML source','field-label'), source = el('textarea',null,'source-editor'); source.id = 'yaml-source'; label.htmlFor = source.id;
    source.value = current.source ?? stringify(current.data); current.source = source.value; source.spellcheck = false;
    source.addEventListener('input',()=>{ current.source = source.value; modified(); });
    const head=el('div',null,'field-head');head.append(label,helpHint('Saving normalises YAML formatting and removes comments.'));$('detail').append(head,source); 
  } else if (isRecord) {
    const form = await recordFields(schema,current.data,knott,modified,{source:stringName,quickAdd:{labels:Object.fromEntries(Object.entries(manifest.strings).map(([key,def])=>[key,def.label||key])),open:safe((field,reference,trigger)=>quickAddToRecord(current,field,reference,trigger))}});
    if (editor !== current || ticket!==renderTicket || current.tab!=='form') return;
    current.form = form; $('detail').append(form);
    const pageOptions=el('div',null,'page-options'), pageHead=el('div',null,'field-head');
    let slugInput;
    const entryOnly=toggle('Entry only',current.data.entryOnly===true,checked=>{
      current.data.entryOnly=checked;
      if(slugInput)slugInput.disabled=checked;
      modified();
    });
    const entryInput=entryOnly.querySelector('input');entryInput.name='entryOnly';entryInput.id=`control-${crypto.randomUUID()}`;entryOnly.htmlFor=entryInput.id;
    const entryHint=helpHint('Keep this knot in lists, references and weaves without a page or modal. Its existing slug is retained. Pages must also be enabled for the string to create a page.','Help: Entry only');
    const entryDescription=entryHint.querySelector('p');entryDescription.id=`${entryInput.id}-help`;entryInput.setAttribute('aria-describedby',entryDescription.id);
    pageHead.append(entryOnly,entryHint);pageOptions.append(pageHead);
    if (manifest.strings[stringName].publish?.enabled === true && !schema.fields.some(field => field.name === 'slug')) {
      const slug = formField('Page slug', current.data.slug || current.originalId || '', value => {
        if (value.trim()) current.data.slug = value.trim(); else delete current.data.slug;
        modified();
      }, { hint: current.originalId ? 'The final part of this page’s URL. Changing it changes the URL; old links are not redirected.' : 'Optional. A stable slug is made from the primary label when you first save this knot.' });
      slug.input.name = 'slug'; slug.input.spellcheck = false; slug.input.disabled=current.data.entryOnly===true;slugInput=slug.input;pageOptions.append(slug.wrapper);
    }
    form.append(pageOptions);
  } else await renderStructure(current,ticket);
  if (editor !== current || ticket!==renderTicket) return;
  const actions = $('inspector-actions');
  if (isRecord && current.originalId && !current.draftId) {
    $('record-menu').hidden = false;
    $('record-actions').append(button('Delete',safe(async()=>{
      if (!confirm(`Delete “${titleOf(current.data)}”? This change will be a local draft until committed.`)) return;
      await operation(async()=>{await knott.remove(stringName,current.originalId,{provenance:{source:'workbench',origin:'remove'}}); editor = null; dismiss(true); await reloadCollection();}); notify(draftNotice('Knot removal saved'),'success');
    }),'quiet','trash'));
    $('record-actions').append(button('Duplicate',safe(async()=>{
      if (!canLeave()) return;
      const copy=structuredClone(current.data); delete copy.id; delete copy.slug;
      const primary=schema.presentation?.primary;
      if (primary && typeof copy[primary] === 'string') copy[primary] += ' (copy)';
      await openRecord(copy,true,true);
    }),'quiet','copy'));
  }
  if(isRecord){
    if(current.draftId){$('record-menu').hidden=false;$('record-actions').append(button('Discard draft',safe(discardEditorial),'quiet','file-x'));}
    if(current.originalId&&recordIsReady(current.base||current.data))$('detail').append(el('p','An earlier approved revision is pending publication. Saving unfinished edits does not withdraw it. Mark ready again to replace it.','field-hint'));
    const draft=button('Save draft',safe(saveEditorial),'quiet','floppy-disk');draft.title='Keep incomplete work in this browser';actions.append(draft);
    const ready=button('Mark ready',safe(saveEditor),'primary','check');ready.title='Validate and stage this knot for publication';actions.append(ready);
  }else{const save=button('Save',safe(saveEditor),'primary','floppy-disk');save.title='Save local draft';actions.append(save);}
  markNav();
}
async function saveEditor() {
  if (uiBusy || !editor || !['record','schema'].includes(editor.kind)) return;
  const current=editor;let cleanupWarning, completedKeys=[];
  if (current.tab === 'form' && current.form && !current.form.reportValidity()) return;
  if(current.kind==='record'&&!visibleEditorialScope(current.scope))throw new Error('The repository or branch changed. Reopen this knot in the correct destination.');
  if(current.kind==='record'&&current.scope===localEditorialScope&&current.scope!==editorialScope()&&!confirm(`Mark this unassigned local edit ready for ${repoSettings.owner}/${repoSettings.repo} (${repoSettings.branch})?`))return;
  if(current.draftId){const latest=editorialStore(current.scope).read().find(d=>d.id===current.draftId);if(latest?.revision!==current.draftRevision)throw new Error('This draft changed in another tab. Reopen it before marking ready.');}
  if(!manifest.strings[stringName])throw new Error('This String no longer exists. Your form is unchanged.');
  applySource();
  if(current.kind==='schema'){
    completedKeys=current.data.fields.filter(field=>!sameData(field,schema.fields.find(old=>old.name===field.name))).map(field=>field.name);
    if(typeof current.openField==='number'&&current.data.fields[current.openField])completedKeys=[...new Set([...completedKeys,current.data.fields[current.openField].name])];
  }
  await operation(async()=>{
    if (current.kind === 'record') {
      for(const field of schema.fields) if(Array.isArray(current.data[field.name])) current.data[field.name]=orderedList(field,current.data[field.name]);
      let record;
      if (current.originalId) {
        if (current.data.id !== current.originalId) throw new Error('A knot id is stable and cannot be changed.');
        if(current.draftId)await knott.refresh(stringName);
        const dataPath=manifest.strings[stringName].data, expected=await knott.readFile(dataPath);
        const records = parse(expected), index = records.findIndex(item=>item.id===current.originalId);
        if (index<0) throw new Error('This knot no longer exists. Close the inspector and reload the string.');
        if(!sameData(current.base,records[index]))throw new Error('The underlying knot changed since this draft was created. Your draft is preserved. Review the current version before copying or merging your edits.');
        record = structuredClone(current.data); records[index] = record;
        await knott.stageFile(dataPath,stringify(records),{expected,provenance:{source:'workbench',origin:'mark-ready'}});
      } else record=await knott.add(stringName,current.draftId&&!current.data.id?{...current.data,id:current.draftId}:current.data,{provenance:{source:'workbench',origin:'mark-ready'}});
      current.data=record; completedKeys=[record.id]; current.originalId=record.id; selected=record.id;current.base=structuredClone(record);current.ready=true;
      if(current.draftId){
        try{editorialStore(current.scope).remove(current.draftId,current.draftRevision);}catch(error){cleanupWarning=`Knot marked ready, but the unfinished draft could not be removed. Do not mark the same draft ready again: ${error.message}`;}
        current.draftId=null;current.draftRevision=null;current.editorial=false;
      }
      current.scope=editorialScope();if(editorialFilter==='drafts'||editorialFilter==='published')editorialFilter='all';
    } else { assertSchema(current.data); for(const {field} of referenceSpecs(current.data).filter(({field})=>field.filters!==undefined||field.display!==undefined)) {const target=field.string===stringName?current.data:await knott.schema(field.string);validateConditions(field.filters||[],target);if(field.display&&field.display!=='id'&&!target.fields.some(item=>item.name===field.display))throw new Error('Reference display field not found: '+field.display); } await knott.setSchema(stringName,current.data); schema=await knott.schema(stringName); current.originalKeys=new Set(schema.fields.map(f=>f.name)); }
    current.dirty=false; $('structure-state').hidden=true; current.source = current.tab === 'source' ? stringify(current.data) : null;
    closeCompletedEditor();
    try{await reloadCollection();if(bench==='strings'){editor=schemaListEditor();renderRecords();}}catch(error){cleanupWarning=[cleanupWarning,`Saved, but refreshing failed: ${error.message}`].filter(Boolean).join(' ');}
  });
  if(current.kind==='schema'&&bench!=='strings')completedKeys=[];
  const visible=acknowledgeRows(completedKeys);
  const hidden=completedKeys.length>visible?' Some saved entries are hidden by the current filter.':'';
  notify(cleanupWarning||(current.kind==='record'?draftNotice('Marked ready for publication'):draftNotice('Saved'))+hidden,cleanupWarning?'error':'success');
}
async function reloadCollection() {
  await renderNav();
  if (stringName && manifest.strings[stringName]) {
    [schema,knots]=await Promise.all([knott.schema(stringName),knott.get(stringName)]); [referenceLabels,relationLabels]=await Promise.all([referenceMap(stringName,schema,knots),resolveRelations(knott,stringName,schema,{records:knots})]); renderRecords();
  }
  updateStatus();
}
function renderSelectedFields(){
  selectionItems=new Map(schema.fields.map(field=>[fieldKey(field.name),{key:fieldKey(field.name),field}]));
  for(const key of selectionKeys)if(!selectionItems.has(key))selectionKeys.delete(key);
  if(!selectionKeys.size&&editor?.kind==='field-selection'){editor=schemaListEditor();$('inspector').hidden=true;}
  replaceRecords(fieldsTable({fields:schema.fields,query:$('search').value.trim().toLowerCase(),label:manifest.strings[stringName]?.label||stringName,sort:sortPreference(),onSort:changeSort,multi:{has:field=>selectionKeys.has(fieldKey(field.name)),toggle:(field,event)=>toggleSelection(fieldKey(field.name),event),decorate:(node,field,label)=>decorateSelection(node,fieldKey(field.name),label)}}));
  renderSelectionBar();
}
function openFieldSelection(){
  const items=[...selectionKeys].map(key=>selectionItems.get(key)).filter(Boolean);
  const current={kind:'field-selection',scope:selectionContext(),string:stringName,items:structuredClone(items),schema:structuredClone(schema),changes:Object.create(null),dirty:false};
  editor=current;selected=null;panel(`${items.length} fields selected`);
  $('detail').append(el('p','Edit shared schema properties. Field keys and types stay unchanged. Stored Knot values are never removed by field deletion.','hint'));
  const list=el('div',null,'selection-review');for(const {field} of items){const line=el('div',null,'selection-review-row');line.append(el('span',field.label||field.name),el('span',field.type,'small muted'));list.append(line);}$('detail').append(list);
  const menu=el('details',null,'menu bulk-actions-menu'),trigger=el('summary','Actions','button'),actions=el('div',null,'menu-popover');trigger.prepend(icon('ellipsis'));trigger.setAttribute('aria-label','Bulk field actions');menu.append(trigger,actions);$('inspector-actions').append(menu);
  const save=button('Save field changes',safe(()=>applyFieldSelection(current,'edit')),'bulk-action','floppy-disk');save.disabled=true;
  const first=button('Move selected to start',safe(()=>applyFieldSelection(current,'first')),'bulk-action','arrow-up'),last=button('Move selected to end',safe(()=>applyFieldSelection(current,'last')),'bulk-action','arrow-down');
  const remove=button(`Delete ${items.length} selected field${items.length===1?'':'s'}`,safe(()=>applyFieldSelection(current,'delete')),'destructive selection-delete','trash');
  actions.append(save,first,last,el('hr',null,'project-menu-divider'),remove);
  for(const action of actions.querySelectorAll('button'))action.addEventListener('click',()=>{menu.open=false;if(editor===current)trigger.focus({preventScroll:true});});
  const root=el('div',null,'bulk-fields');$('detail').append(root);
  const fields=items.map(i=>i.field),enabled=new Set();current.enabled=enabled;const sync=()=>{current.dirty=enabled.size>0;save.disabled=!enabled.size||[...enabled].some(key=>!Object.hasOwn(current.changes,key));$('edit-state').textContent=current.dirty?'Unsaved':'';};
  for(const prop of fieldProperties(fields)){
    const section=el('section',null,'bulk-field'),head=el('div',null,'bulk-field-head'),label=el('label',prop.label),enable=el('input');enable.type='checkbox';enable.name=`field-bulk-enable-${prop.key}`;enable.setAttribute('aria-label',`Edit ${prop.label}`);label.prepend(enable);head.append(label);section.append(head);root.append(section);
    const values=fields.map(f=>f[prop.key]??(prop.type==='boolean'?false:prop.type==='order'?'manual':'')),mixed=values.some(v=>!sameData(v,values[0]));
    const summary=el('p',mixed?'Mixed values':display(values[0]),'bulk-field-value'),host=el('div',null,'bulk-field-editor bulk-field-editor-wide');host.hidden=true;section.append(summary,host);
    enable.addEventListener('change',()=>{
      if(!enable.checked){enabled.delete(prop.key);delete current.changes[prop.key];host.hidden=true;summary.hidden=false;host.replaceChildren();sync();return;}
      enabled.add(prop.key);const options=prop.type==='boolean'?[{value:'',label:'Choose…'},{value:'true',label:'Yes'},{value:'false',label:'No'}]:prop.type==='order'?[{value:'',label:'Choose…'},{value:'manual',label:'As entered'},{value:'alphabetical',label:'Alphabetical'}]:null;
      const value=mixed?'':String(values[0]);const set=v=>{if(options&&v==='')delete current.changes[prop.key];else current.changes[prop.key]=prop.type==='boolean'?v==='true':v;sync();};
      const control=formField('Value',value,set,options?{options}:{type:'textarea'});control.input.name=`field-bulk-value-${prop.key}`;host.replaceChildren(control.wrapper);host.hidden=false;summary.hidden=true;
      // Mixed text is not silently cleared merely by enabling the control.
      if(!mixed)set(value);else sync();
      if(prop.type==='text')host.append(button('Clear help text',()=>{control.input.value='';set('');},'quiet'));
    });
  }
}
async function applyFieldSelection(current,mode){
  checkSelectionReview(current);if(mode==='edit'&&(!current.enabled.size||[...current.enabled].some(key=>!Object.hasOwn(current.changes,key))))throw new Error('Choose a value for every enabled property, or disable it.');
  if(mode!=='edit'&&!canLeave())return;
  if(mode==='delete'&&loom?.isDirty())throw new Error('Save or discard the unfinished Loom form before removing fields.');
  let completed=false,warning='';
  await operation(async()=>{
    checkSelectionReview(current);
    const config=await knott.config(),definition=config.strings[current.string];if(!definition)throw new Error('String no longer exists.');
    const expected=await knott.readFile(definition.schema,{fresh:true}),previous=parse(expected);
    if(!sameData(previous,current.schema))throw new Error('The schema changed. Reopen the selection before editing.');
    const fields=current.items.map(item=>item.field);
    if(mode==='delete'){
      const schemas=Object.fromEntries(await Promise.all(Object.entries(config.strings).map(async([name,def])=>[name,parse(await knott.readFile(def.schema,{fresh:true}))])));
      const records=parse(await knott.readFile(definition.data,{fresh:true})),source=await knott.readFile(config.weaves||'fabric/weaves/saved.yaml',{fresh:true,optional:true}),weaves=source===null?[]:parse(source);
      if(!Array.isArray(weaves))throw new Error('Saved Weaves could not be checked.');
      if(chainPathAvailable(config)){const chainSource=await knott.readFile(chainPath,{fresh:true,optional:true});if(chainSource!==null){for(const chain of assertSavedChains(parse(chainSource)))for(const stage of chain.stages)if(stage.weave)weaves.push({...stage.weave,name:`${chain.name} / ${stage.name} (Chain stage)`});}}
      const drafts=editorialDrafts();if(editorialWarning)throw new Error(editorialWarning);
      const review=reviewFieldRemoval({source:current.string,schema:previous,selected:fields,schemas,records,drafts:drafts.filter(d=>d.string===current.string),weaves,fabric:config.fabric});
      if(review.blockers.length){$('detail').querySelector('.field-removal-review')?.remove();const block=el('section',null,'field-removal-review');block.append(el('p','Field deletion blocked. Resolve these dependencies first.'));for(const warning of review.blockers)block.append(el('p',warning,'hint'));$('detail').append(block);throw new Error(review.blockers[0]);}
      if(!confirm(`Remove ${fields.length} selected field(s) from the schema? ${review.storedValues} stored value(s) across ${review.affectedRecords} knot(s) will remain in YAML. Custom themes and page-local Threads are not automatically checked; review them before publishing. Continue?`))return;
    }else if(!confirm(mode==='edit'?`Save schema property changes to ${fields.length} selected field(s)? Existing knots must remain valid.`:`Move ${fields.length} selected field(s) to the ${mode==='first'?'start':'end'} of the stored field order?`))return;
    const next=planFieldChange(previous,fields,current.changes,mode);
    await knott.stageFile(definition.schema,stringify(next),{expected});
    current.dirty=false;selectionKeys.clear();selectionAnchor=null;closeCompletedEditor();completed=true;
    try{await reloadCollection();editor=schemaListEditor();renderRecords();}catch(error){warning=`Saved, but refreshing failed: ${error.message}`;}
  });
  if(completed){if(mode!=='delete')acknowledgeRows(current.items.map(({field})=>field.name));notify(warning||draftNotice('Field changes saved'),warning?'error':'success');}
}
function renderFieldList(current) {
  const onOpen = safe(async index => {
    const name=current.data.fields[index]?.name;
    applySource();
    current.tab = 'form';
    current.openField = current.data.fields.findIndex(field=>field.name===name);
    if(current.openField<0)current.openField='order';
    await renderEditor();
    if (window.innerWidth <= 820) $('inspector-title').focus();
  });
  replaceRecords(fieldsTable({
    fields: current.data.fields,
    query: $('search').value.trim().toLowerCase(),
    label: manifest.strings[stringName]?.label || stringName,
    selected: current.openField,
    onOpen, sort:sortPreference(), onSort:changeSort
  }));
}

async function addField() {
  if(selectionMode){if(!canLeave())return;resetSelection();editor=schemaListEditor();markNav();}
  if(editor?.kind!=='schema')return;
  applySource();editor.tab='form';
  const fields=editor.data.fields;let index=1;while(fields.some(f=>f.name===`field_${index}`))index++;
  fields.push({name:`field_${index}`,label:'New field',type:'text'});editor.openField=fields.length-1;
  $('search').value='';searchState(false);modified();await renderEditor();$('detail').querySelector('input')?.focus();
}
async function renderStructure(current,ticket) {
  const root=$('detail'), structure=current.data;
  structure.presentation ||= {};
  structure.presentation.primary ??= structure.fields.find(field=>field.type!=='relation')?.name || 'id';
  structure.presentation.secondary ??= [];
  if(typeof current.openField==='number') {
    const index=current.openField, field=structure.fields[index];
    if(!field){root.append(el('p','Select a field','muted'));return;}
    const body=el('div',null,'structure-field-body');
    // Existing Relations remain in the full schema and are still resolved in
    // record forms. Basic inspects their definition without rewriting it.
    const canConfigureRelation=experiencePreferences.allows('workbench.relations');
    if(field.type==='relation'&&!canConfigureRelation){
      for(const [name,value] of [['Label',field.label||field.name],['Field key',field.name],['Type','Relation'],['Source string',manifest.strings[field.string]?.label||field.string],['Reference field',[field.reference,...(field.additionalReferences||[])].join(' / ')]]){
        body.append(formField(name,value||'',()=>{},{readOnly:true}).wrapper);
      }
      body.append(el('p','Switch to Advanced in Settings > Experience to configure this Relation.','hint'));
      root.append(body);return;
    }
    const label=formField('Label',field.label || '',value=>{field.label=value;setInspectorTitle(value || field.name);modified();if(bench==='strings')renderFieldList(current);});
    const isExisting=current.originalKeys.has(field.name);
    const key=formField('Field key',field.name,value=>{field.name=value.trim();modified();},{readOnly:isExisting,hint:isExisting?'Saved field keys stay stable. Change the label instead.':'Use a key such as title or player_count.'});
    if(isExisting){key.wrapper.append(el('p','Saved key — change its label instead.','muted'));key.input.addEventListener('keydown',event=>{if((event.key.length===1||['Backspace','Delete'].includes(event.key))&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();notify('Field key cannot be changed. Change its label instead.','error');}});}
    const type=formField('Type',field.type,value=>{field.type=value;delete field.default;delete field.order;if(value!=='structured-list'){delete field.fields;delete field.itemFormat;}if(value!=='markdown')delete field.internalReferences;if(!['reference','relation'].includes(value)){delete field.string;delete field.display;delete field.filters;} if(value!=='reference')delete field.excludeSelf;if(value!=='relation'){delete field.reference;delete field.additionalReferences;delete field.perKnot;delete field.order;delete field.hideEmpty;}else{delete field.required;delete field.default;}modified();safe(renderEditor)();},{options:fieldTypes.filter(value=>value!=='relation'||canConfigureRelation).map(value=>({value,label:value==='structured-list'?'structured list':value})),hint:'Controls the stored value and the editing control. Existing knots must remain valid.'});
    const flags=el('div',null,'checkbox-grid');flags.setAttribute('role','group');flags.setAttribute('aria-label','Field options');
    if(field.type!=='relation')flags.append(toggle('Required',field.required===true,value=>{field.required=value;modified();}));
    if(field.type==='number')flags.append(toggle('Whole numbers only',field.integer===true,value=>{field.integer=value;modified();}));
    if(field.type==='boolean')flags.append(toggle('Default value: on',field.default===true,value=>{field.default=value;modified();}));
    body.append(label.wrapper,key.wrapper,type.wrapper,formField('Help text',field.description || '',value=>{if(value.trim())field.description=value;else delete field.description;modified();},{type:'textarea',hint:'Optional. Appears only when the field help icon is opened.'}).wrapper,flags);
    if (field.type === 'number') {
      const row=el('div',null,'field-row');
      for(const [key,label] of [['min','Minimum'],['max','Maximum']]) row.append(formField(label,field[key],value=>{if(value==='')delete field[key];else field[key]=Number(value);modified();},{type:'number'}).wrapper);
      body.append(row);
    }
    if(field.type==='structured-list')body.append(structuredSchemaEditor(field,manifest.strings,modified));
    if(field.type==='markdown')body.append(toggle('Enable internal Field references',field.internalReferences===true,v=>{if(v)field.internalReferences=true;else delete field.internalReferences;modified();}));
    if(field.type==='list') body.append(formField('Item order',field.order || 'manual',value=>{if(value==='manual')delete field.order;else field.order=value;modified();},{options:[{value:'manual',label:'As entered'},{value:'alphabetical',label:'Alphabetical'}],hint:'Alphabetical lists are displayed sorted and saved in order when a knot is saved.'}).wrapper);
    if (field.type==='select') body.append(formField('Options',(field.options||[]).map(v=>typeof v==='object'?v.value:v).join('\n'),value=>{field.options=value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);modified();},{type:'textarea',hint:'One option per line.'}).wrapper);
    if (field.type==='reference') {
      if (!field.string) field.string=Object.keys(manifest.strings)[0];
      body.append(formField('Reference string',field.string,value=>{field.string=value;delete field.display;delete field.filters;delete field.excludeSelf;modified();safe(renderEditor)();},{options:Object.entries(manifest.strings).map(([value,def])=>({value,label:def.label || value}))}).wrapper);
      const target=field.string===stringName?structure:await knott.schema(field.string);
      if(editor!==current || ticket!==renderTicket)return;
      body.append(referenceEditor(field,target,{source:stringName,changed:modified}));
    }
    if(field.type==='relation'){
      if(!field.string)field.string=stringName;
      body.append(formField('Source string',field.string,value=>{field.string=value;delete field.reference;delete field.additionalReferences;delete field.display;delete field.filters;modified();safe(renderEditor)();},{options:Object.entries(manifest.strings).map(([value,def])=>({value,label:def.label||value}))}).wrapper);
      const target=field.string===stringName?structure:await knott.schema(field.string);
      if(editor!==current || ticket!==renderTicket)return;
      body.append(relationEditor(field,target,stringName,modified));
    }
    if(!['boolean','reference','relation','structured-list'].includes(field.type)) body.append(formField('Default value',field.type==='list'?(field.default||[]).join('\n'):field.default,value=>{
      if(value==='')delete field.default;
      else field.default=field.type==='number'?Number(value):field.type==='list'?value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean):value;
      modified();
    },{type:field.type==='number'?'number':field.type==='date'?'date':['list','textarea','markdown'].includes(field.type)?'textarea':'text',hint:'Optional. Used for new knots.'}).wrapper);
    body.append(visibilityEditor(field,structure,modified));
    const controls=el('div',null,'structure-actions');
    controls.append(button('Remove field',()=>{
      if (isExisting && !confirm('Remove this field from the editing form? Its stored values will remain in the YAML.')) return;
      structure.fields.splice(index,1); structure.presentation.secondary=(structure.presentation.secondary||[]).filter(key=>key!==field.name);
      if (structure.presentation.columns) structure.presentation.columns=structure.presentation.columns.filter(key=>key!==field.name);
      if (structure.presentation.detail) structure.presentation.detail=structure.presentation.detail.filter(key=>key!==field.name);
      if(structure.presentation.primary===field.name)structure.presentation.primary=structure.fields.find(field=>field.type!=='relation')?.name || 'id';
      current.openField=structure.fields.length?Math.min(index,structure.fields.length-1):'order'; modified(); renderEditor();
    },'quiet destructive','trash'));body.append(controls);root.append(body); return;
  }
  if(current.openField==='order') {
    root.append(el('p','Arrange fields for every knot in this String. Drag a row or use its arrow buttons. Clear any table sort to see the stored order there.','muted'));
    const list=el('div',null,'field-order-list');root.append(list);
    const original=structure.fields.slice();let dragged=null;
    const move=(from,to)=>{
      if(from===to||from<0||to<0||from>=structure.fields.length||to>=structure.fields.length)return;
      const [field]=structure.fields.splice(from,1);structure.fields.splice(to,0,field);modified();draw();
      if(bench==='strings')renderFieldList(current);
    };
    function draw(){
      list.replaceChildren();
      structure.fields.forEach((field,index)=>{
        const row=el('div',null,'field-order-row');row.draggable=true;row.dataset.field=field.name;
        const grip=el('span','', 'field-order-grip');grip.setAttribute('aria-hidden','true');
        const label=el('span',field.label||field.name,'field-order-label');label.title=field.name;
        const arrow=(direction,offset)=>{const control=button('',()=>{move(index,index+offset);const row=[...list.children].find(item=>item.dataset.field===field.name);const controls=[...row.querySelectorAll('button')];(controls.find(b=>b.dataset.direction===direction&&!b.disabled)||controls.find(b=>!b.disabled))?.focus();},'icon-button quiet',`arrow-${direction}`);control.dataset.direction=direction;control.disabled=index+offset<0||index+offset>=structure.fields.length;control.setAttribute('aria-label',`Move ${field.label||field.name} ${direction}`);control.title=`Move ${field.label||field.name} ${direction}`;return control;};
        row.append(grip,el('span',String(index+1),'muted'),label,arrow('up',-1),arrow('down',1));
        row.addEventListener('dragstart',event=>{dragged=field.name;event.dataTransfer?.setData('text/plain',field.name);if(event.dataTransfer)event.dataTransfer.effectAllowed='move';});
        row.addEventListener('dragover',event=>{if(dragged!==null){event.preventDefault();if(event.dataTransfer)event.dataTransfer.dropEffect='move';row.classList.toggle('drop-target',true);}});
        row.addEventListener('dragleave',()=>row.classList.toggle('drop-target',false));
        row.addEventListener('drop',event=>{event.preventDefault();const from=structure.fields.findIndex(item=>item.name===dragged);dragged=null;row.classList.toggle('drop-target',false);move(from,index);});
        row.addEventListener('dragend',()=>{dragged=null;for(const item of list.children)item.classList.toggle('drop-target',false);});
        list.append(row);
      });
    }
    draw();root.append(button('Reset order',()=>{structure.fields=original.slice();modified();draw();if(bench==='strings')renderFieldList(current);},'quiet destructive'));return;
  }
  if(current.openField==='columns') {
    const refresh=()=>{modified();renderRecords();};
    const primaryOptions=[{value:'id',label:'ID'},...structure.fields.filter(f=>f.type!=='relation').map(f=>({value:f.name,label:f.label||f.name}))];
    root.append(formField('Primary label',structure.presentation.primary,value=>{structure.presentation.primary=value;modified();renderEditor();},{hint:'The first column and the main label of a knot across the project.',options:primaryOptions}).wrapper);
    const automatic=!Array.isArray(structure.presentation.columns);
    root.append(toggle('Automatic columns',automatic,checked=>{if(checked)delete structure.presentation.columns;else structure.presentation.columns=recordColumns(structure,true).filter(name=>name!==structure.presentation.primary);modified();renderEditor();}));
    root.append(el('p',automatic?'Automatic: all fields when closed; supporting fields when the inspector is open. Changing a selection switches to fixed columns.':'Choose columns to display regardless of whether the inspector is open.','muted'));
    const group=el('div',null,'checkbox-grid');group.setAttribute('role','group');group.setAttribute('aria-label','Visible columns');
    const visible=recordColumns(structure,true);
    for(const field of [{name:'id',label:'ID'},...structure.fields]){
      const isPrimary=field.name===structure.presentation.primary;
      const control=toggle(field.label||field.name,isPrimary||visible.includes(field.name),checked=>{const values=new Set(recordColumns(structure,true).filter(name=>name!==structure.presentation.primary));checked?values.add(field.name):values.delete(field.name);structure.presentation.columns=[...values];if(automatic){modified();renderEditor();}else refresh();});
      control.querySelector('input').disabled=isPrimary;group.append(control);
    }
    root.append(group);return;
  }
  if(current.openField!=='pages')return;
  const detail=el('div',null,'field'), detailHead=el('div',null,'field-head'),detailLabel=el('span','Page fields','field-label');detailLabel.id='page-fields-heading';
  detailHead.append(detailLabel,helpHint('Each page shows all fields by default. Choose fields to limit the expanded view; their order follows the selection list in the YAML source.','Help: Page fields'));
  const detailOptions=el('div',null,'checkbox-grid');detailOptions.setAttribute('role','group');detailOptions.setAttribute('aria-labelledby',detailLabel.id);
  detailOptions.append(toggle('Show all fields',!Array.isArray(structure.presentation.detail),checked=>{
    if(checked)delete structure.presentation.detail;else structure.presentation.detail=structure.fields.map(field=>field.name);
    modified();renderEditor();
  }));
  if(Array.isArray(structure.presentation.detail))for(const field of structure.fields)detailOptions.append(toggle(field.label||field.name,structure.presentation.detail.includes(field.name),checked=>{
    const values=new Set(structure.presentation.detail);checked?values.add(field.name):values.delete(field.name);structure.presentation.detail=[...values];modified();
  }));
  detail.append(detailHead,detailOptions);root.append(detail);
  const activeTheme=(await knott.config()).fabric?.theme||'index';
  if(editor!==current||ticket!==renderTicket)return;
  const layouts=el('div',null,'field');
  try {
    const contract=await loadThemeContract(knott,activeTheme,{fresh:true});
    if(editor!==current||ticket!==renderTicket)return;
    for(const [kind,label] of [['collection','Collection layout'],['knot','Knot layout']]){
      const choices=contract?.layouts?.[kind]||[],value=structure.presentation.layouts?.[activeTheme]?.[kind]||'';
      if(!choices.length&&!value)continue;
      const options=[{value:'',label:'Theme default'},...choices.map(item=>({value:item.id,label:item.label}))];
      if(value&&!choices.some(item=>item.id===value))options.push({value,label:`${value} — unavailable`});
      const control=formField(label,value,next=>{
        const themes=structure.presentation.layouts??={}, entry=themes[activeTheme]??={};
        if(next)entry[kind]=next;else delete entry[kind];
        if(!Object.keys(entry).length)delete themes[activeTheme];if(!Object.keys(themes).length)delete structure.presentation.layouts;
        modified();
      },{options,hint:`Website layout supplied by ${contract?.name||activeTheme}.`});
      control.input.name=`page-layout-${kind}`;layouts.append(control.wrapper);
    }
    if(layouts.children.length)root.append(layouts);
  }catch(error){if(editor===current&&ticket===renderTicket)root.append(el('p',error.message,'field-hint'));}

}
async function openStructure({skipGuard=false}={}) {
  if(!skipGuard && !canLeave())return;
  resetSelection();bench='strings'; markNav(); $('search').value='';searchState(false);
  selected=null;editor={kind:'schema',data:structuredClone(schema),dirty:false,tab:'form',source:null,originalKeys:new Set(schema.fields.map(f=>f.name)),openField:null};$('inspector').hidden=true;renderRecords();
}
async function openLayout(mode) {
  if(uiBusy||!schema)return;
  if(selectionMode||editor?.kind!=='schema') {
    if(!canLeave())return;
    resetSelection();
    selected=null;editor={kind:'schema',data:structuredClone(schema),dirty:false,tab:'form',source:null,originalKeys:new Set(schema.fields.map(f=>f.name)),openField:null};
  }
  applySource();editor.tab='form';editor.openField=mode;markNav();
  await renderEditor();
}
async function switchBench(next) {
  if(uiBusy||!schema)return;
  if(selectionMode&&next==='strings'&&bench==='strings')return;
  if(next==='strings'&&editor?.kind==='schema') {
    applySource();editor.tab='form';editor.openField=null;$('inspector').hidden=true;markNav();renderFieldList(editor);return;
  }
  if(!canLeave())return;
  if(next==='strings')await openStructure({skipGuard:true});
  else{dismiss(true);$('search').value='';searchState(false);renderRecords();}
}
async function removeCurrentString() {
  if(!stringName||!canLeave())return;
  const name=stringName, label=manifest.strings[name].label||name;
  if(editorialDrafts().some(d=>d.string===name))throw new Error('This String contains unfinished drafts. Mark them ready or discard them before removing the String.');
  if(!confirm(`Remove “${label}” from the workbench and site configuration? Its YAML files will remain in Git. This change is saved as a local draft.`))return;
  await operation(async()=>{
    await knott.removeString(name);
    editor=null;selected=null;stringName=null;schema=null;knots=[];referenceLabels={};relationLabels=new Map();$('inspector').hidden=true;
    await renderNav();const next=Object.keys(manifest.strings)[0];
    if(next)await selectString(next,{initial:true});else emptyWorkspace();
  });
  notify(draftNotice(`Removed ${label} from the project`),'success');
}
function newString() {
  if(!canLeave())return;
  editor={kind:'new-string',dirty:false}; bench='knots';selected=null;markNav();panel('New string');
  let label='',key='',keyEdited=false;
  const labelField=formField('String name','',value=>{label=value;if(!keyEdited){key=value.toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-|-$/g,'');keyField.input.value=key;}modified();});
  const keyField=formField('String key','',value=>{key=value.trim();keyEdited=true;modified();},{hint:'A short key used in files and the JavaScript API.'});
  $('detail').append(labelField.wrapper,keyField.wrapper);
  $('inspector-actions').append(button('Create string',safe(async()=>{
    if(!label.trim())throw new Error('Give the string a name.');
    await operation(async()=>{
      await knott.createString({id:key,label:label.trim(),fields:[{name:'title',label:'Title',type:'text',required:true}]});
      editor.dirty=false;await renderNav();await selectString(key,{initial:true});await openStructure({skipGuard:true});
    });notify(draftNotice('String created'),'success');
  }),'primary'));labelField.input.focus();
}
const appearancePreferences = createAppearance({ button: $('theme-toggle'), notify });

async function configuration() {
  const current = projectPanel('Configuration','configuration'); if(!current)return;
  const mounted = await mountConfiguration({root:$('project-detail'), actions:$('project-actions'), store:knott,
    current:()=>projectEditor===current, changed:dirty=>{if(projectEditor===current){current.dirty=dirty;$('project-state').textContent=dirty?'Unsaved':'';}},
    notify, confirmDiscard:()=>confirm('Discard unsaved changes to this file?'),
    save:safe(async(path,source,expected)=>{
      if(projectEditor!==current)return;
      if(path==='knott.yaml' && workspacesDirty())throw new Error('Save or discard unfinished Workbench and Loom forms before changing project configuration.');
      await operation(async()=>{const previous=manifest;await knott.stageConfiguration(path,source,expected);current.dirty=false;await refreshReconciledEditors([path],previous);closeProject(true);});
      notify(draftNotice('Configuration saved'),'success');
    })});
  if(mounted && projectEditor===current) current.save=mounted.submit;
}
function appearance(section='appearance') {
  if(uiBusy||!sectionAllowed(section))return;
  if(projectEditor?.kind==='appearance'&&settingsVisible){projectEditor.showSection(section);return;}
  const manifest=projectManifest;
  const current = projectPanel('Appearance', 'appearance');
  if (!current) return;
  const experience=el('section',null,'settings-form-section');
  const comparison=el('fieldset',null,'experience-comparison');
  comparison.append(el('legend','Authoring level','field-label'));
  const options=el('div',null,'experience-options');
  const choices=[];
  function syncExperienceChoice(){
    for(const choice of choices){
      const selected=choice.input.value===experiencePreferences.level;
      choice.input.checked=selected;
      choice.card.classList.toggle('is-selected',selected);
      choice.status.textContent=selected?'Selected':'Select';
    }
  }
  function selectExperience(value){
    if(!experiencePreferences.setLevel(value))notify('This preference will last for this visit only.');
    syncExperienceChoice();markNav();updateSettingsAvailability();
  }
  for(const level of authoringLevels){
    const card=el('label',null,'experience-option');
    const title=el('strong',level==='basic'?'Basic':'Advanced','experience-option-title');
    title.id=`experience-title-${level}`;
    const input=el('input');input.type='radio';input.name='authoring-level';input.id=`authoring-level-${level}`;input.value=level;
    input.setAttribute('aria-labelledby',title.id);
    input.setAttribute('aria-describedby',`experience-summary-${level}`);
    const status=el('span',null,'experience-option-status');
    const head=el('span',null,'experience-option-head');head.append(input,title,status);
    const summary=el('span',level==='basic'?'Content, pages and common interactions.':'Full authoring and configuration.','hint');summary.id=`experience-summary-${level}`;
    const list=el('span',null,'experience-feature-list');list.setAttribute('role','list');list.setAttribute('aria-label','Included authoring tools');
    for(const [name,capability] of experienceComparison){
      if(!allowsAuthoring(level,capability))continue;
      const row=el('span',null,'experience-feature');row.setAttribute('role','listitem');
      row.append(el('span',name),icon('check'));
      list.append(row);
    }
    card.append(head,summary,list);options.append(card);choices.push({input,card,status});
    input.addEventListener('change',()=>{if(input.checked)selectExperience(level);});
  }
  comparison.append(options);syncExperienceChoice();
  experience.append(comparison,el('p','Existing advanced components remain active. Switch levels at any time; project data and publication are unchanged.','hint'),button('Restore experience default',()=>selectExperience('advanced'),'settings-reset','undo'));
  const heading = el('div', null, 'section-heading');
  heading.append(el('h3', 'Workbench'), helpHint('Mode and density apply immediately in this browser. They do not change the website or create project drafts.', 'Help: Workbench appearance'));
  const mode = formField('Mode', appearancePreferences.mode, appearancePreferences.setMode, {
    options: [
      { value: 'auto', label: 'Automatic' },
      { value: 'light', label: 'Light' },
      { value: 'dark', label: 'Dark' }
    ]
  });
  mode.input.id = 'appearance-mode';
  mode.input.name = 'appearance-mode';
  mode.wrapper.querySelector('label').htmlFor = mode.input.id;
  const density = formField('Density', appearancePreferences.density, appearancePreferences.setDensity, {
    options: ['comfortable', 'compact']
  });
  density.input.name = density.input.id = 'appearance-density';density.wrapper.querySelector('label').htmlFor=density.input.id;
  const accent = formField('Accent', appearancePreferences.accent, appearancePreferences.setAccent, {options:accentOptions.map(value=>({value,label:value[0].toUpperCase()+value.slice(1)})),hint:'Applies to authoring controls only. Website colours and status colours are unchanged.'});
  accent.input.name=accent.input.id='appearance-accent';accent.wrapper.querySelector('label').htmlFor=accent.input.id;
  const preferences=el('section',null,'settings-form-section');preferences.append(heading,mode.wrapper,density.wrapper,accent.wrapper,button('Restore preference defaults',()=>appearancePreferences.resetPreferences(),'settings-reset','undo'));
  const accessibility=el('section',null,'settings-form-section');
  accessibility.append(el('h3','Accessibility'),el('p','Local display preferences.','hint'));
  for(const [key,label,options,hint] of [
    ['motion','Animations',[['system','Respect system setting'],['off','Off']],''],
    ['contrast','Contrast',[['system','Respect system setting'],['high','High contrast']],''],
    ['invert','Invert appearance',[['off','Off'],['on','On']],'Swap light and dark surfaces; images and status colours stay unchanged.'],
    ['textSize','Text size',[['normal','Normal'],['large','Large'],['largest','Largest']],''],
    ['typeface','Typeface',[['system','System sans-serif'],['serif','Serif'],['mono','Monospace']],'']
  ]){
    const setting=formField(label,appearancePreferences.accessibility[key],value=>appearancePreferences.setAccessibility(key,value),{options:options.map(([value,label])=>({value,label})),hint});
    setting.input.name=setting.input.id=`accessibility-${key}`;setting.wrapper.querySelector('label').htmlFor=setting.input.id;accessibility.append(setting.wrapper);
  }
  accessibility.append(button('Restore accessibility defaults',()=>appearancePreferences.resetAccessibility(),'settings-reset','undo'));
  const websiteHost=el('div',null,'settings-website');
  $('project-detail').append(experience,preferences,accessibility,websiteHost);
  let website, activeSection=section;
  const saveAppearance = safe(async () => {
    if (projectEditor !== current || uiBusy || !website?.dirty || website.checking) return;
    await operation(async () => {
      const patch = await website.prepareSave();
      if (projectEditor !== current || !patch) return;
      if (Object.keys(patch).length) await knott.setFabric(patch);
      current.dirty = false;
      await renderNav(); closeProject(true); updateStatus();
      notify(draftNotice('Website appearance saved'), 'success');
    });
  });
  const save = button('Save', saveAppearance, 'primary', 'floppy-disk');
  save.id = 'appearance-save'; save.disabled = true;
  current.save = saveAppearance;
  website = mountSiteAppearance({
    host: websiteHost, knott, fabric: manifest.fabric, manifest, projectRoot,
    isCurrent: () => projectEditor === current,
    onChange: ({dirty, checking}) => {
      if (projectEditor !== current) return;
      current.dirty = dirty; $('project-state').textContent = dirty ? 'Unsaved' : '';
      save.disabled = !dirty || checking;
      save.hidden=['experience','preferences','accessibility'].includes(activeSection)&&!dirty;
    },
    onError: showError
  });
  const scope=el('span','Project settings · Save stages changes locally','field-hint');
  $('project-actions').append(scope,el('span', null, 'grow'), button('Done', () => closeProject(), ''), save);
  current.showSection=section=>{
    activeSection=section;const local=['experience','preferences','accessibility'].includes(section);experience.hidden=section!=='experience';preferences.hidden=section!=='preferences';accessibility.hidden=section!=='accessibility';websiteHost.hidden=local;save.hidden=local&&!website.dirty;
    website.showSection(local?'appearance':section);
    scope.textContent=local?(website.dirty?'Local preferences apply immediately. Website changes are pending.':'Local preferences apply immediately.'):'Project settings · Save stages changes locally';
    selectSettingsSection(section,({experience:'Experience',preferences:'Preferences',accessibility:'Accessibility',appearance:'Appearance',content:'Content',connections:'Connections',regions:'Regions',mappings:'Field mappings',advanced:'Advanced'})[section]);
    if(document.activeElement!==$('settings-section-select'))$(websiteSections[section]).focus();
  };
  current.showSection(section);
}
function savePreference(key,value) { try{localStorage.setItem(key,value);}catch{notify('This preference will last for this visit only.');} }
function rememberPublication(value) {
  publication = value;
  if(updateReceipt&&projectEditor?.kind==='updates'&&!uiBusy)renderUpdates(projectEditor);
  savePreference(publicationKey,JSON.stringify(value));
  updateStatus();
}
function trackPublication(sha, workflow = projectManifest?.publishing?.workflow || 'knott-publish.yml') {
  publicationMonitor?.stop();
  if(!repository)return;
  const current=repository, metadata={repository:current.repository,branch:current.branch,workflow};
  rememberPublication({...metadata,sha,state:'waiting',label:'Waiting for publishing',url:current.workflowUrl(workflow)});
  publicationMonitor=monitorPublication(current,sha,{workflow,onChange:result=>{
    if(repository!==current)return;
    rememberPublication({...metadata,...result});
    if(result.state==='published')notify('Published. The deployment completed.','success');
  }});
}
function checkPublication() {
  if(!repository){notify('Connect the repository to check publishing.');return;}
  const saved=publication?.repository===repository.repository&&publication.branch===repository.branch?publication:null;
  trackPublication(saved?.sha || repository.head,saved?.workflow || projectManifest?.publishing?.workflow || 'knott-publish.yml');
}
async function openPublishing() {
  const manifest=projectManifest;
  const current=projectPanel('Publishing','publishing');if(!current)return;
  const settings={enabled:publishingEnabled(),branch:manifest.publishing?.branch || 'main',workflow:manifest.publishing?.workflow || 'knott-publish.yml'};
  const fabric={string:manifest.fabric?.string || Object.keys(manifest.strings)[0] || ''};
  const pages=Object.fromEntries(Object.entries(manifest.strings).map(([name,definition])=>[name,{enabled:definition.publish?.enabled===true,path:definition.publish?.path || name}]));
  const original={settings:structuredClone(settings),fabric:structuredClone(fabric),pages:structuredClone(pages)};
  const root=$('project-detail'), heading=el('div',null,'field-head');
  const publishToggle=toggle('Publish site',settings.enabled,value=>{settings.enabled=value;modifiedProject();});publishToggle.querySelector('input').name='publishing-enabled';
  heading.append(publishToggle,helpHint('Save keeps drafts in this browser. Publish commits them to GitHub; the included workflow runs Node and deploys the generated pages. In GitHub, choose Settings → Pages → Source → GitHub Actions once.','Help: Publish site'));
  const enabled=el('div',null,'field');enabled.append(heading);root.append(enabled);
  const branch=formField('Publishing branch',settings.branch,value=>{settings.branch=value.trim();modifiedProject();},{hint:'Connect to this same branch before publishing. The workflow reads this setting from knott.yaml.'});branch.input.name='publishing-branch';root.append(branch.wrapper);
  const home=formField('Homepage string',fabric.string,value=>{fabric.string=value;modifiedProject();},{options:Object.entries(manifest.strings).map(([value,definition])=>({value,label:definition.label || value})),hint:'The string shown on the homepage. Choose the website theme in Appearance. Enable pages below for clickable clean URLs.'});home.input.name='homepage-string';home.input.disabled=!Object.keys(manifest.strings).length;root.append(home.wrapper);
  const pageHeading=el('div',null,'section-heading');pageHeading.append(el('h3','Pages'),helpHint('Enable individual pages for each string that needs them. These switches control generated pages, not data privacy. Source data used by the browser workbench is included in the public site.','Help: Pages'));root.append(pageHeading);
  for(const [name,value] of Object.entries(pages)) {
    const group=el('div',null,'field');
    const path=formField('URL path',value.path,next=>{value.path=next.trim();modifiedProject();},{hint:'Relative to the site root, such as games or notes. Each knot adds its own slug.'});
    path.wrapper.hidden=!value.enabled;path.input.name=`publish-path-${name}`;
    const enable=toggle(manifest.strings[name].label||name,value.enabled,next=>{value.enabled=next;path.wrapper.hidden=!next;modifiedProject();});
    enable.querySelector('input').name=`publish-enabled-${name}`;
    group.append(enable,path.wrapper);root.append(group);
  }
  const statusHeading=el('div',null,'section-heading');statusHeading.append(el('h3','Status'));root.append(statusHeading);
  const status=el('p',publication&&publication.repository===repository?.repository?publication.label:'No publishing status checked.','info');current.statusNode=status;root.append(status);
  const check=button('Check publishing',safe(checkPublication));check.disabled=!repository;root.append(check);
  if(repoSettings.owner&&repoSettings.repo) {
    const workflow=el('a','Open workflow','button');workflow.href=`https://github.com/${encodeURIComponent(repoSettings.owner)}/${encodeURIComponent(repoSettings.repo)}/actions/workflows/${encodeURIComponent(settings.workflow)}`;workflow.target='_blank';workflow.rel='noopener';root.append(workflow);
  }
  const {root:help,body:helpBody}=disclosure('Test locally',{className:'local-testing'});helpBody.append(el('p','From the project folder, build once and serve the result:','hint'),el('pre','node knott/publish.mjs\npython3 -m http.server 8000 --directory dist'),el('p','Open http://localhost:8000/. Rebuild after exporting any browser drafts into the project. The browser preview does not run Node.','hint'));root.append(help);
  current.save=safe(async()=>{
    if(projectEditor!==current)return;
    if(!settings.branch)throw new Error('Enter a publishing branch.');
    if(!fabric.string&&Object.keys(manifest.strings).length)throw new Error('Choose a homepage string.');
    await operation(async()=>{
      // Only explicitly changed settings are staged; unrelated manifest values survive.
      // The small core exposes separate setters. If a later setter fails, keep
      // the input open and explicitly identify any earlier saved drafts.
      let saved=0;
      try {
        if(JSON.stringify(fabric)!==JSON.stringify(original.fabric)){const patch={...fabric};if(!patch.string)delete patch.string;await knott.setFabric(patch);saved++;}
        for(const [name,value] of Object.entries(pages))if(JSON.stringify(value)!==JSON.stringify(original.pages[name])){await knott.setStringPublishing(name,value);saved++;}
        if(JSON.stringify(settings)!==JSON.stringify(original.settings)){await knott.setPublishing(settings);saved++;}
      } catch(error) {
        if(saved)throw new Error(`${error.message} Earlier changes in this panel were saved as local drafts. Review them before publishing.`);
        throw error;
      }
      current.dirty=false;await renderNav();closeProject(true);updateStatus();
    });notify(draftNotice('Publishing settings saved'),'success');
  });
  $('project-actions').append(el('span',null,'grow'),button('Save',current.save,'primary','floppy-disk'));
}
function repositoryDetails(value) {
  if(!value || typeof value.owner!=='string' || typeof value.repo!=='string')return {};
  const owner=value.owner.trim(),repo=value.repo.trim(),branch=typeof value.branch==='string'&&value.branch.trim()?value.branch.trim():'main';
  if(!/^[a-z0-9_.-]+$/i.test(owner)||!/^[a-z0-9_.-]+$/i.test(repo)||[owner,repo].some(part=>part==='.'||part==='..'))return {};
  return {owner,repo,branch};
}
function sameRepository(left,right) {
  return !!left && !!right && left.owner===right.owner && left.repo===right.repo && left.branch===right.branch;
}
function disconnectRepository() {
  connectionAttempt++;connecting=false;publicationMonitor?.stop();repository?.disconnect();repository=null;
  const {warning}=repositorySession.clear();updateStatus();return warning;
}
async function connectRepository(credentials,{remember=false}={}) {
  const ticket=++connectionAttempt;connecting=true;updateStatus();
  let next;
  try {
    next=new GitHubRepository(credentials);await next.connect();
    if(ticket!==connectionAttempt){next.disconnect();return null;}
    publicationMonitor?.stop();repository?.disconnect();repository=next;repoSettings=repositoryDetails(credentials);
    const stored=repositorySession.save(credentials,{remember});
    try{localStorage.setItem(repositorySettingsKey,JSON.stringify(repoSettings));}catch{/* The saved connection also carries its scoped settings. */}
    renderRecords();return stored;
  }catch(error){
    next?.disconnect();
    if(ticket!==connectionAttempt)return null;
    if(error.status===401){
      const saved=repositorySession.load();
      if(sameRepository(saved,credentials)&&saved.token===credentials.token){
        const {warning}=repositorySession.clear();if(warning)error.message+=` ${warning}`;
        repository?.disconnect();repository=null;publicationMonitor?.stop();
      }
      error.connectionHandled=true;
    }
    throw error;
  }finally{if(ticket===connectionAttempt){connecting=false;updateStatus();}}
}
async function reconnectSavedRepository() {
  if(connectionAttempt||connecting||repository)return;
  const saved=repositorySession.load();if(!saved)return;
  try {
    const result=await connectRepository(saved,{remember:saved.remember});
    if(result?.warning)notify(result.warning);
  }catch(error){showError(error);}
}
function openStorage(){
  if(!projectPanel('Storage','storage'))return;
  const root=$('project-detail');
  root.append(el('h3','Repository','section-heading'),el('p','Active for this authoring project. Records are staged and published through Git.','hint'),el('h3','Device applications','section-heading'),el('p','Standalone Fabric applications can save directly on the device, with optional self-hosted synchronisation. Their records are separate from this repository.','hint'),el('p','Configure device storage in the application entry point. Existing projects are not migrated by changing a preference.','hint'));
  const guide=el('a','Device application setup');guide.href='../docs/index.html?guide=standalone-applications';guide.target='_blank';guide.rel='noopener noreferrer';root.append(guide);
  const local=el('a','Inspect application backup');local.href='apps/inspect/';local.target='_blank';local.rel='noopener noreferrer';root.append(el('p','hint','Read an exported application snapshot locally. No connection to the live database or Git. Open in the local Knott development server.'),local);
}
async function openRepository() {
  const current=projectPanel('Repository','repository');if(!current)return;
  const saved=repositorySession.load();
  const explanation=el('p',repository?'Connected':connecting?'Connecting…':'Not connected','info');current.connectionNode=explanation;$('project-detail').append(explanation);
  const repo=formField('GitHub repository',repoSettings.owner?`${repoSettings.owner}/${repoSettings.repo}`:'',()=>{},{hint:'owner/repository'});
  const branch=formField('Branch',repoSettings.branch || 'main',()=>{});
  const token=formField('Access token','',()=>{},{type:'password',hint:'Contents: read and write for this repository. Actions: read is optional for publishing status. Leave blank to reuse a saved token for exactly this repository and branch. Tokens stay in this browser, never in project files.'});token.input.name='repository-token';token.input.autocomplete='off';token.input.spellcheck=false;
  const remember=toggle('Remember on this device',sameRepository(saved,repoSettings)&&saved.remember,()=>{});
  const rememberInput=remember.querySelector('input');rememberInput.name='remember-repository';
  const rememberField=el('div',null,'field'),rememberHead=el('div',null,'field-head');
  rememberHead.append(remember,helpHint('The default connection lasts for this tab’s session and survives refresh. Remembering keeps it in this browser until Disconnect. Local and hosted sites have separate browser storage.','Help: Remember on this device'));rememberField.append(rememberHead);
  $('project-detail').append(repo.wrapper,branch.wrapper,token.wrapper,rememberField);
  const allowedDestination=directPreference.get();
  const direct=toggle('Allow direct Push from this website',sameRepository(allowedDestination,repoSettings),value=>{
    try{if(value&&!repository)throw new Error('Connect the repository first.');directPreference.set(value?repoSettings:null);notify(value?'Direct Push enabled for this repository.':'Direct Push disabled.','success');}
    catch(error){direct.querySelector('input').checked=!!directPreference.get();showError(error);}
  });direct.querySelector('input').disabled=!repository&&!allowedDestination;direct.querySelector('input').name='direct-publishing';
  $('project-detail').append(direct,el('p','Allows a single Input action to be committed from the website using this browser’s connected access key. Review other drafts in Workbench. Only enable on trusted themes.','hint'));
  const connect=button(repository?'Reconnect':'Connect repository',safe(async()=>{
    const parts=repo.input.value.trim().replace(/^https:\/\/github.com\//,'').replace(/\/$/,'').split('/');
    if(parts.length!==2||!parts.every(Boolean))throw new Error('Enter a repository as owner/repository.');
    const settings={owner:parts[0],repo:parts[1].replace(/\.git$/,''),branch:branch.input.value.trim() || 'main'};
    const available=repositorySession.load();
    const accessToken=token.input.value.trim() || (sameRepository(available,settings)?available.token:'');
    if(!accessToken)throw new Error('Enter an access token for this repository and branch.');
    connect.disabled=true;connect.textContent='Connecting…';
    try {
      const result=await operation(()=>connectRepository({...settings,token:accessToken},{remember:rememberInput.checked}));
      token.input.value='';
      if(result){await openRepository();notify(result.warning || 'Repository connected.',result.warning?'info':'success');}
    }finally{connect.disabled=false;connect.textContent=repository?'Reconnect':'Connect repository';}
  }),'primary');
  current.connectAction=connect;$('project-actions').append(connect);
  const disconnect=button('Disconnect',()=>{
    const warning=disconnectRepository();openRepository();notify(warning || 'Disconnected. Saved credentials forgotten; local drafts are retained.');
  },'quiet destructive');
  disconnect.hidden=!repository&&!connecting&&!saved;current.disconnectAction=disconnect;$('project-actions').append(disconnect);
  const check=button('Review GitHub changes',safe(()=>reviewGitHubChanges()),'', 'code-branch');check.disabled=!repository||!knott.changes().length;current.reviewAction=check;$('project-detail').append(check);
  const changes=knott.changes();
  const heading=el('div',null,'section-heading');heading.append(el('h3','Local drafts'),el('span',String(changes.length),'small muted'));$('project-detail').append(heading);
  const exportButton=button('Export drafts',()=>exportDrafts());exportButton.disabled=!changes.length;
  const reset=button('Discard saved drafts',safe(async()=>{
    if(workspacesDirty()){notify('Save or discard unfinished Workbench and Loom edits before discarding saved drafts.','error');return;}
    if(!confirm('Discard every saved local draft and return to the published files? Export your drafts first if you want to keep them.'))return;
    await operation(async()=>{await knott.resetDrafts();editor=null;dismiss(true);await renderNav();closeProject(true);});
    if(!manifest.strings[stringName])stringName=Object.keys(manifest.strings)[0];
    if(stringName)await selectString(stringName);else emptyWorkspace();
    notify('Local drafts discarded. Published files remain unchanged.');
  }),'quiet destructive');reset.disabled=!changes.length;
  $('project-detail').append(exportButton,reset);
}
// Recovery works only on unfinished editorial drafts, separate from the file queue.
function openDraftRecovery(){
  const current=projectPanel('Drafts','drafts');if(!current)return;
  const root=$('project-detail'), actions=$('project-actions');
  root.append(el('p','Back up unfinished Knots in this browser. Backups contain draft values, including incomplete YAML, but no repository credentials or approved file changes. Keep them private.','hint'));
  const scopes=[...new Set([editorialScope(),localEditorialScope])];
  for(const scope of scopes){
    const store=editorialStore(scope), label=scope===localEditorialScope?'Unassigned / local project':'Connected repository / branch';
    const section=el('section');section.append(el('h3',label));
    let drafts;try{drafts=store.read();}catch(error){section.append(el('p',error.message,'hint'));root.append(section);continue;}
    section.append(el('p',`${drafts.length} unfinished draft${drafts.length===1?'':'s'}.`,'muted'));
    const exp=button('Export unfinished drafts',safe(()=>{
      if(!visibleEditorialScope(scope))throw new Error('Repository changed. Reopen Drafts.');
      if(editor?.dirty)throw new Error('Save or discard the current unsaved form before exporting.');
      const latest=store.read();if(!latest.length)throw new Error('There are no unfinished drafts in this scope.');
      download(`knott-unfinished-${scope===localEditorialScope?'local':'repository'}-${new Date().toISOString().slice(0,10)}.json`,encodeDraftBackup(scope,latest),'application/json');
      notify(`${latest.length} unfinished drafts exported. Nothing was published.`,'success');
    }));exp.disabled=!drafts.length;section.append(exp);root.append(section);
  }
  root.append(el('h3','Restore backup'),el('p','Choose a backup from this exact project URL and repository branch. Existing drafts are never replaced. Missing Strings and conflicting entries are skipped.','hint'));
  const input=el('input');input.type='file';input.accept='.json,application/json';input.setAttribute('aria-label','Unfinished draft backup');root.append(input);
  const review=el('div');review.setAttribute('aria-live','polite');root.append(review);
  const restore=button('Restore drafts',safe(()=>{}),'primary');restore.disabled=true;actions.append(restore);
  let ticket=0;
  input.onchange=safe(async()=>{
    const attempt=++ticket;restore.disabled=true;review.replaceChildren();
    const file=input.files?.[0];if(!file)return;
    try{
      if(file.size>backupLimit)throw new Error('Choose a draft backup no larger than 10 MiB.');
      const backup=decodeDraftBackup(await file.text());if(projectEditor!==current||attempt!==ticket)return;
      if(!visibleEditorialScope(backup.scope))throw new Error('This backup belongs to a different project URL, repository or branch. Connect to the original destination first.');
      const store=editorialStore(backup.scope), strings=new Set(Object.keys(manifest.strings));
      const plan=store.previewRecovery(backup,strings), expected=recoveryFingerprint(plan);
      for(const [key,label] of [['add','Ready to restore'],['skipped','Already present'],['conflicts','Conflicting local draft (kept unchanged)'],['missing','String missing (not restored)']]){
        review.append(el('p',`${label}: ${plan[key].length}`));
        if(plan[key].length){const list=el('ul');for(const d of plan[key])list.append(el('li',`${d.string} / ${d.originalId||(typeof d.data.title==='string'&&d.data.title)||(typeof d.data.id==='string'&&d.data.id)||'Untitled knot'}`));review.append(list);}
      }
      restore.disabled=!plan.add.length;
      restore.onclick=safe(()=>{
        if(projectEditor!==current||attempt!==ticket)return;
        if(!visibleEditorialScope(backup.scope))throw new Error('Repository changed. Reopen Drafts.');
        if(editor?.dirty)throw new Error('Save or discard the current unsaved form before restoring.');
        const count=store.restore(backup,new Set(Object.keys(manifest.strings)),expected);
        renderRecords();openDraftRecovery();notify(`${count} unfinished drafts restored. Mark ready is still required before publication.`,'success');
      });
    }catch(error){if(projectEditor===current&&attempt===ticket)review.append(el('p',error.message,'hint'));}
  });
}
$('draft-recovery').onclick=safe(openDraftRecovery);
function renderUpdateStatus(){
  const state=updates.state;
  const notice=$('update-notice'), latest=state.plan?.latest;
  notice.hidden=!latest;
  notice.title=latest?`Knott ${latest.version} available — open Updates`:'Check for updates';
  notice.setAttribute('aria-label',latest?`Update available: Knott ${latest.version}. Open Updates.`:'Open Updates');
  if(projectEditor?.kind==='updates'&&!projectEditor.installReview&&!projectEditor.updateError&&!projectEditor.updateProcessing&&!uiBusy)renderUpdates(projectEditor);
}
function openUpdates(){
  const current=projectPanel('Updates','updates');if(!current)return;
  const root=$('project-detail');
  const source=el('a',releaseRepository);source.href=releaseRepository;source.target='_blank';source.rel='noopener noreferrer';root.append(source);
  const automatic=toggle('Check automatically when Workbench opens',updateChecks.automatic,value=>{
    if(!updateChecks.setAutomatic(value))notify('Could not save this preference in browser storage. It applies for this visit only.','error');
    if(value)void updates.check();
  });root.append(automatic);
  current.updateBody=el('section',null,'update-summary');current.updateBody.setAttribute('aria-live','polite');root.append(current.updateBody);
  current.updateCheck=button('Check for updates',safe(async()=>{current.installReview=null;current.updateError=null;current.updateMode=null;await updates.check();if(projectEditor===current)renderUpdates(current);}));$('project-actions').append(current.updateCheck);
  renderUpdates(current);
}
function renderUpdates(current){
  if(!current.updateBody)return;
  const state=updates.state, root=current.updateBody, plan=state.plan;
  root.replaceChildren();current.updateCheck.disabled=state.status==='checking';
  if(updateReceipt){renderUpdateReceipt(root);return;}
  const versions=el('div',null,'update-versions');
  for(const [label,value] of [['Installed version',installedRelease],['Available version',plan?.latest?.version||'—']]){
    const col=el('div');col.append(el('p',label,'muted'),el('h3',value));versions.append(col);
  }root.append(versions);
  if(state.status==='idle')root.append(el('p','Not checked yet.'));
  if(state.status==='checking')root.append(processingStatus({title:'Checking for updates…'}).node);
  if(state.status==='error')root.append(processingStatus({state:'error',title:'Could not check for updates',detail:state.error}).node,el('p','Try again or use the local installer.','hint'));
  if(state.status==='ready'){
    root.append(el('p',state.checkedAt?`Last checked: ${new Date(state.checkedAt).toLocaleString()}`:'','muted'));
    if(!plan.latest)root.append(processingStatus({state:'success',title:'Up to date.'}).node);
    else if(!plan.next)root.append(el('p','A newer release is listed, but no supported upgrade path starts at your installed version. Manual reconciliation is required.','hint'));
    else {
      const next=plan.next, path=browserUpdatePath(plan);
      const chosen=current.updateMode==='next'?path.steps.slice(0,1):path.steps;
      const target=chosen.at(-1)||next;
      if(path.steps.length>1){
        const choices=formField('Update target',current.updateMode==='next'?'next':'latest',value=>{current.updateMode=value;renderUpdates(current);current.updateBody.querySelector('select')?.focus();},{options:[{value:'latest',label:`${path.target.version} — ${path.steps.length} releases`},{value:'next',label:`${next.version} — next release only`}]});
        root.append(choices.wrapper);
      }
      root.append(el('h3',chosen.length>1?`Update to ${target.version}`:`Next update: ${next.version}`),el('p',target.notes,'update-notes'));
      root.append(el('p',next.kind==='manual'?'Manual update required.':next.browserSha256?'Review before installing.':'Checked package available. Use the local installer for this release.','hint'));
      root.append(el('p',next.dataMigration?`Data migration: ${next.dataMigration}`:'No data migration.','hint'));
      if(chosen.length>1){
        const details=el('details',null,'update-release-list');details.append(el('summary',`Included releases (${chosen.length})`));
        const list=el('ul');for(const release of chosen){const item=el('li');item.append(el('strong',release.version),el('p',release.notes,'update-notes'));list.append(item);}details.append(list);root.append(details);
      }
      if(path.blocked&&path.steps.length)root.append(el('p',`Browser update stops at ${path.target.version}. ${path.blocked.version} ${path.steps.length>=32?'is beyond the per-review release limit; check again after installing.':'requires a separate installation or manual checkpoint.'}`,'hint'));
      if(plan.gap)root.append(el('p','The listed path does not reach the newest release. Recheck after applying the supported steps.','hint'));
      const link=el('a','View release and installation files');link.href=releasePage(target);link.target='_blank';link.rel='noopener noreferrer';root.append(link);
      if(chosen.length){
        const review=button(chosen.length>1?'Review cumulative update':'Review update',safe(()=>beginUpdateReview(current,chosen)),'primary');
        review.disabled=!repository;root.append(el('p',repository?`Destination: ${repository.repository} / ${repository.branch}`:'Connect the destination repository under Publishing before reviewing an update.','hint'),review);
      }
    }
  }
}
function guardUpdate(connected){
  if(repository!==connected||!connected)throw Error('The repository connection changed. Review again.');
  if(connected.branch!==(projectManifest?.publishing?.branch||'main'))throw Error('Connect to the configured project publishing branch before updating.');
  if(workspacesDirty()||knott.changes().length)throw Error('Save unfinished forms and publish or export and resolve approved file changes before updating.');
}
// Keep the panel populated while the normal operation lock protects all writes.
const updateStageLabels={download:'Retrieving release package…',verify:'Verifying package checksums…',repository:'Reading repository tree…',files:'Checking repository files…',recheck:'Rechecking repository files and branch…',commit:'Creating Git commit…'};
async function runUpdateOperation(current,title,action,failureTitle){
  const view=processingStatus({title,detail:'Preparing…'});
  const announce=$('project-state');current.updateProcessing=true;current.updateError=null;
  current.updateBody.replaceChildren(view.node);current.updateCheck.disabled=true;
  $('project-close').disabled=true;
  const report=({stage,checked,total,release,step,steps})=>{
    const detail=(updateStageLabels[stage]||'')+(release&&steps>1?` ${release} (${step}/${steps})`:'');
    view.set({title,detail,checked,total});
    announce.textContent=Number.isInteger(checked)?`${checked} of ${total} files checked`:detail;
  };
  announce.textContent=title;
  try{return await operation(()=>action(report),{announce:true});}
  catch(error){
    if(projectEditor===current){
      current.installReview=null;current.updateError=true;
      const root=current.updateBody;
      root.replaceChildren(processingStatus({state:'error',title:failureTitle,detail:error.message||String(error)}).node,
        el('p','Check the repository and review again.','hint'),
        button('Back to updates',safe(()=>{current.updateError=null;renderUpdates(current);}),'quiet'));
    }
    throw error;
  }finally{
    current.updateProcessing=false;current.updateCheck.disabled=updates.state.status==='checking';$('project-close').disabled=false;announce.textContent='';
  }
}
async function beginUpdateReview(current,releases){
  if(projectEditor!==current||uiBusy||updateReceipt)return;
  const connected=repository;
  const result=await runUpdateOperation(current,'Reviewing update…',async report=>{guardUpdate(connected);const pkg=await fetchCumulativeUpdate(installedRelease,releases,{onProgress:report});guardUpdate(connected);return reviewUpdate(connected,pkg,{onProgress:report});},'Update review failed');
  if(projectEditor!==current||repository!==connected)return;
  current.installReview=result;renderInstallReview(current,connected,result);
}
function renderInstallReview(current,connected,result){
  const root=current.updateBody;root.replaceChildren();
  const conflicts=result.files.filter(f=>f.status==='conflict'), ready=result.files.filter(f=>f.status==='ready');
  root.append(processingStatus({state:conflicts.length?'error':'success',title:conflicts.length?'Review found conflicts':'Review complete'}).node,el('h3',`Review update to ${result.release}`),el('p',`${result.repository} / ${result.branch}`),el('p',`Reviewed commit: ${result.head.slice(0,12)}`,'muted'),el('p',`${ready.length} ready · ${conflicts.length} conflicts · ${result.files.length-ready.length-conflicts.length} already applied`,'hint'));
  if(result.releases?.length>1)root.append(el('p',`Includes ${result.releases.length} releases: ${result.releases.map(r=>r.version).join(' → ')}. One commit.`,'hint'));
  const list=el('div',null,'update-file-list');list.setAttribute('role','region');list.setAttribute('aria-label','Reviewed update files');list.tabIndex=0;
  const table=el('table',null,'update-file-table');table.setAttribute('aria-label','Files in this update');
  const head=el('thead'), headings=el('tr');
  for(const label of ['File','Status']){const cell=el('th',label);cell.setAttribute('scope','col');headings.append(cell);}head.append(headings);table.append(head);
  const body=el('tbody');
  for(const f of result.files){
    const row=el('tr'), file=el('td'), status=el('td'), label=el('span',null,'update-file-state');
    const [text,symbol,tone]=f.status==='ready'?(f.before===null?['Add','plus','ready']:['Replace','pen-to-square','ready']):f.status==='already-applied'?['Already applied','check','applied']:['Conflict','circle-x','conflict'];
    const path=el('span',f.path,'update-file-path');file.append(path);
    if(f.reason)file.append(el('p',f.reason,'update-file-reason'));
    label.dataset.state=tone;label.append(icon(symbol),el('span',text));status.append(label);row.append(file,status);body.append(row);
  }
  table.append(body);list.append(table);
  root.append(list,el('p',conflicts.length?'No files will be changed. Resolve conflicts locally.':'Only listed files change. Back up unfinished drafts before installing.','hint'));
  const apply=button('Install update',safe(async()=>{
    if(projectEditor!==current||current.installReview!==result||uiBusy)return;
    if(!confirm(`Install Knott ${result.release} in ${result.repository} on ${result.branch}? This creates a separate Git commit.`))return;
    const receipt=await runUpdateOperation(current,'Installing update…',report=>installReviewedUpdate(connected,result,{guard:()=>guardUpdate(connected),onProgress:report}),'Update installation failed');
    updateReceipt={...receipt,release:result.release,repository:result.repository,branch:result.branch};current.installReview=null;
    if(receipt.files&&publishingEnabled())trackPublication(receipt.sha);
    if(projectEditor===current)renderUpdates(current);notify('Update committed to GitHub. Wait for deployment before reloading.','success');
  }),'primary');apply.disabled=!!conflicts.length||!ready.length;
  const back=button('Back to updates',safe(()=>{current.installReview=null;renderUpdates(current);}),'quiet');root.append(back,apply);
  if(!conflicts.length&&!ready.length)root.append(el('p','This release is already present in the destination. Check deployment, then reload Workbench.','hint'));
}
function renderUpdateReceipt(root){
  const r=updateReceipt;root.append(processingStatus({state:'success',title:`Update ${r.release} committed`}).node,el('p',`${r.repository} / ${r.branch}`),el('p','Reload after deployment.','hint'));
  if(r.url){const link=el('a','View update commit');link.href=r.url;link.target='_blank';link.rel='noopener noreferrer';root.append(link);}
  if(publication?.sha===r.sha&&publication.repository===r.repository&&publication.branch===r.branch){
    const state=publication.state==='published'?'success':publication.state==='failed'?'error':['waiting','publishing'].includes(publication.state)?'working':null;
    if(state)root.append(processingStatus({state,title:publication.label,detail:publication.detail||''}).node);
    else root.append(el('p',publication.detail||publication.label,'hint'));
    const link=el('a','View publishing status');link.href=publication.url;link.target='_blank';link.rel='noopener noreferrer';root.append(link);}
}
$('update-settings').onclick=safe(openUpdates);
$('update-notice').onclick=safe(openUpdates);
function exportDrafts() {
  const changes=knott.changes();if(!changes.length){notify('There are no saved drafts to export.');return;}
  download('knott-drafts.tar',tarFiles(changes));notify(`${changes.length} changed file${changes.length===1?'':'s'} exported. Drafts remain here until committed or discarded.`);
}
function selectedReviewChanges(changes, selection) {
  const selected=changes.filter(file=>selection.has(file.path));
  const pending=new Map(knott.changes().map(file=>[file.path,file]));
  for(const file of selected)if(JSON.stringify(pending.get(file.path))!==JSON.stringify(file))throw new Error('Drafts changed after this review. Open the review again before publishing or committing.');
  return selected;
}
function guardReconciliation(paths) {
  const changed=new Set(paths), definition=manifest.strings[stringName];
  const workbenchAffected=changed.has('knott.yaml') || (definition&&(changed.has(definition.data)||changed.has(definition.schema)));
  if(editor?.dirty&&workbenchAffected)throw new Error('Save or discard the unfinished Workbench form before resolving its files. Your form is unchanged.');
  if(fabricPages?.isDirty()&&changed.has('knott.yaml'))throw new Error('Save or discard the unfinished Fabric changes before resolving project configuration.');
  if(loom?.isDirty()&&(changed.has('knott.yaml')||changed.has(projectManifest.weaves || 'fabric/weaves/saved.yaml')||changed.has('fabric/weaves/chains.yaml')))throw new Error('Save or discard the unfinished Loom form before resolving its configuration file. Your form is unchanged.');
}
async function refreshReconciledEditors(paths, previousManifest) {
  const changed=new Set(paths), previous=previousManifest.strings[stringName];
  const affected=changed.has('knott.yaml') || (previous&&(changed.has(previous.data)||changed.has(previous.schema)));
  const fieldName=editor?.kind==='schema'&&typeof editor.openField==='number'?editor.data.fields[editor.openField]?.name:null;
  await renderNav();
  if(!manifest.strings[stringName]){
    const first=Object.keys(manifest.strings)[0];
    if(first)await selectString(first,{initial:true});else emptyWorkspace();
  }else{
    await reloadCollection();
    if(affected&&editor&&!editor.dirty&&!editor.draftId){
      if(editor.kind==='record'){
        const record=knots.find(item=>item.id===editor.originalId);
        if(!record){editor=null;selected=null;$('inspector').hidden=true;markNav();renderRecords();}
        else{editor.data=structuredClone(record);editor.base=structuredClone(record);editor.source=editor.tab==='source'?stringify(record):null;await renderEditor();}
      }else if(editor.kind==='schema'){
        editor.data=structuredClone(schema);editor.originalKeys=new Set(schema.fields.map(field=>field.name));
        editor.source=editor.tab==='source'?stringify(schema):null;
        if(fieldName){const index=schema.fields.findIndex(field=>field.name===fieldName);editor.openField=index<0?null:index;if(index<0)$('inspector').hidden=true;}
        if(!$('inspector').hidden)await renderEditor();else renderRecords();
      }
    }
  }
  if(loom)await loom.refresh();
  if(fabricPages)await fabricPages.refresh();
  updateStatus();
}
async function reviewGitHubChanges({changes=knott.changes(),reviewState,review}={}) {
  if(!repository)throw new Error('Connect a repository before reviewing GitHub changes.');
  if(!changes.length){notify('There are no selected drafts to review.');return;}
  const connected=repository;
  const result=review || await operation(()=>connected.review(changes));
  if(repository!==connected)throw new Error('The repository connection changed. Review these files again.');
  const state=reviewState || {selection:new Set(changes.map(file=>file.path)),message:'Update Knott data'};
  const current=projectPanel('Review GitHub changes','reconcile');if(!current)return;
  current.reviewState=state;
  const conflicts=result.files.filter(file=>file.status==='conflict');
  const applied=result.files.filter(file=>file.status==='already-applied');
  $('project-detail').append(el('p',conflicts.length?`${conflicts.length} file${conflicts.length===1?' differs':'s differ'} from GitHub. Choose a resolution for each. Applying updates local drafts; Publish is a separate step.`:applied.length?'Some selected drafts already match GitHub. Apply to acknowledge them locally.':'The selected drafts have no file conflicts with GitHub. Return to review to publish them.','info'));
  const choices=[];
  for(const file of result.files){
    const section=el('section',null,'reconcile-file');
    section.append(el('h3',file.path));
    if(file.status!=='conflict'){
      section.append(el('p',file.status==='already-applied'?'Already matches GitHub':'Ready to commit','hint'));
      $('project-detail').append(section);continue;
    }
    const remote=el('details',null,'file-list');remote.append(el('summary','GitHub source'),el('pre',file.remoteSource===null?'This file does not exist in GitHub.':file.remoteSource));section.append(remote);
    let draft=file.source, choice='';
    const resolution=formField('Resolution','',()=>{},{options:[{value:'',label:'Choose a resolution'},{value:'github',label:'Use GitHub'},{value:'draft',label:'Use edited draft'}]});
    resolution.input.name='conflict-resolution';resolution.input.dataset.path=file.path;
    for(const option of resolution.input.children)if(option.value==='github')option.disabled=file.remoteSource===null;
    const proposed=formField('Proposed source',draft,value=>{draft=value;modifiedProject();},{type:'textarea',hint:'Review or edit the complete file. Use edited draft keeps this text against the reviewed GitHub version. No GitHub file changes until you publish.'});
    proposed.input.className='source-editor';proposed.input.rows=10;proposed.input.name='conflict-source';proposed.input.dataset.path=file.path;
    resolution.input.addEventListener('change',()=>{
      const next=resolution.input.value;
      if(!['','github','draft'].includes(next)||(next==='github'&&file.remoteSource===null)){resolution.input.value=choice;return;}
      choice=next;proposed.input.readOnly=choice==='github';proposed.input.value=choice==='github'?file.remoteSource:draft;
      modifiedProject();updateApply();
    });
    section.append(resolution.wrapper,proposed.wrapper);$('project-detail').append(section);
    choices.push({file,chosen:()=>choice,resolved:()=>choice==='github'?file.remoteSource:draft});
  }
  const applyResolution=safe(async()=>{
    if(projectEditor!==current||uiBusy)return;
    if(repository!==connected)throw new Error('The repository connection changed. Review these files again.');
    if(choices.some(item=>!item.chosen()))throw new Error('Choose a resolution for every conflicting file.');
    const entries=[...applied.map(file=>({...file,resolvedSource:file.remoteSource})),...choices.map(item=>({...item.file,resolvedSource:item.resolved()}))];
    if(!entries.length)return;
    guardReconciliation(entries.map(file=>file.path));
    const previousManifest=manifest;
    await operation(async()=>{await knott.reconcileChanges(entries);await refreshReconciledEditors(entries.map(file=>file.path),previousManifest);});
    current.dirty=false;showCommit({reviewState:state});notify('Resolutions saved locally. Review the selected files before publishing.','success');
  });
  const apply=button('Apply resolutions',applyResolution,'primary','check');
  function updateApply(){apply.disabled=uiBusy||(!choices.length&&!applied.length)||choices.some(item=>!item.chosen());}
  current.save=applyResolution;
  $('project-actions').append(button('Export drafts',exportDrafts),button('Back to review',()=>showCommit({reviewState:state}),'quiet'),el('span',null,'grow'),apply);
  updateApply();
}
function showCommit({reviewState}={}) {
  const publishing=publishingEnabled();
  const current=projectPanel(publishing?'Publish changes':'Commit changes','commit');if(!current)return;
  const changes=knott.changes();
  if(editorialDrafts().length)$('project-detail').append(el('p','Unfinished knot drafts are excluded. Only validated, staged files can be committed.','hint'));
  const state=reviewState || {selection:new Set(changes.map(file=>file.path)),message:'Update Knott data'};
  current.reviewState=state;
  const count=el('p','','info');count.setAttribute('aria-live','polite');$('project-detail').append(count);
  const files=el('div',null,'file-list');
  let commit,check;
  function updateSelection(){
    const selected=changes.filter(file=>state.selection.has(file.path)).length;
    count.textContent=`${selected} of ${changes.length} file${changes.length===1?'':'s'} selected. Unselected files stay as local drafts.`;
    if(commit)commit.disabled=!selected||uiBusy;if(check)check.disabled=!selected||uiBusy;
  }
  for(const file of changes){
    const row=el('div',null,'review-file'),include=el('input');include.type='checkbox';include.checked=state.selection.has(file.path);include.name='publish-file';include.dataset.path=file.path;
    const label=el('label',file.path,'checkbox-label');label.prepend(include);
    include.addEventListener('change',()=>{include.checked?state.selection.add(file.path):state.selection.delete(file.path);updateSelection();});
    const detail=el('details'),summary=el('summary','Source');detail.append(summary,el('pre',file.source));row.append(label,detail);files.append(row);
  }
  $('project-detail').append(files);
  const message=formField('Commit message',state.message,value=>{state.message=value;},{hint:publishing?'This commit starts the publishing workflow. Deployment is confirmed separately in the status bar.':undefined});message.input.name='commit-message';$('project-detail').append(message.wrapper);
  $('project-detail').append(el('p',repository?`${repoSettings.owner}/${repoSettings.repo} · ${repoSettings.branch}`:'Connect a repository to commit, or export these drafts for local Git.','hint'));
  $('project-actions').append(button('Export drafts',exportDrafts));
  if(!repository){$('project-actions').append(el('span',null,'grow'),button('Connect repository',safe(openRepository),'primary'));updateSelection();return;}
  check=button('Check GitHub',safe(async()=>{
    const pending=selectedReviewChanges(changes,state.selection);if(!pending.length)return;
    state.message=message.input.value;
    await reviewGitHubChanges({changes:pending,reviewState:state});
  }),'quiet','code-branch');$('project-actions').append(check,el('span',null,'grow'));
  const actionLabel=publishing?'Publish to GitHub':'Commit to GitHub', actionIcon=publishing?'cloud-arrow-up':'code-branch';
  commit=button(actionLabel,safe(async()=>{
    if(!message.input.value.trim())throw new Error('Add a commit message.');
    const latest=await knott.config();
    if(publishing!==(latest.publishing?.enabled===true))throw new Error('Publishing settings changed. Open the review again.');
    if(publishing&&repository.branch!==(latest.publishing?.branch || 'main'))throw new Error(`Publishing uses ${latest.publishing?.branch || 'main'}. Connect to that branch before publishing.`);
    const pending=selectedReviewChanges(changes,state.selection);if(!pending.length)return;
    state.message=message.input.value;
    try{
      await operation(async()=>{
        commit.disabled=true;commit.replaceChildren(icon(actionIcon),el('span','Committing…'));
        const result=await repository.commit(pending,state.message.trim());await knott.acceptChanges(pending);closeProject(true);await reloadCollection();
        const written=result.files ?? pending.length;
        if(written===0)notify('Selected files already match GitHub. Local drafts acknowledged.','success');
        else{
          notify(`Committed ${written} file${written===1?'':'s'} to ${repoSettings.branch}${result?.sha?` · ${result.sha.slice(0,7)}`:''}.`,'success');
          if(publishing)trackPublication(result.sha);
        }
      });
    }catch(error){
      if(error.code!=='CONFLICT')throw error;
      await reviewGitHubChanges({changes:pending,reviewState:state,review:error.review});
    }finally{commit.replaceChildren(icon(actionIcon),el('span',actionLabel));updateSelection();}
  }),'primary',actionIcon);$('project-actions').append(commit);updateSelection();
}

$('save-structure').onclick=safe(saveEditor);
$('new').onclick=safe(()=>bench==='strings'?addField():newRecord());
$('bench-knots').onclick=safe(()=>switchBench('knots'));$('bench-fields').onclick=safe(()=>switchBench('strings'));$('columns').onclick=safe(()=>openLayout('columns'));$('field-order').onclick=safe(()=>openLayout('order'));$('page-fields').onclick=safe(()=>openLayout('pages'));
$('strings').onchange=safe(async()=>{const next=$('strings').value;if(canLeave()){await operation(()=>selectString(next,{initial:true})).catch(error=>{markNav();throw error;});}else markNav();});
function searchState(open){
  $('mobile-search').setAttribute('aria-expanded',String(open));
  $('mobile-search').classList.toggle('has-query',!!$('search').value);
  $('browser').classList.toggle('search-open',open);
  if(open)$('search').focus();
}
$('mobile-search').onclick=()=>searchState($('mobile-search').getAttribute('aria-expanded')!=='true');
$('search').oninput=()=>{$('mobile-search').classList.toggle('has-query',!!$('search').value);renderRecords();};
$('search').addEventListener('keydown',event=>{if(event.key==='Escape'&&window.innerWidth<=820){event.preventDefault();event.stopPropagation();searchState(false);$('mobile-search').focus();}});
const inspectorWidthKey=`knott:inspector-width:${projectRoot}`;
function setInspectorWidth(extended){
  $('workspace').classList.toggle('wide-inspector',extended);const control=$('inspector-width');
  control.setAttribute('aria-pressed',String(extended));control.setAttribute('aria-label',extended?'Restore editor width':'Extend editor');control.title=extended?'Restore editor width':'Extend editor';
  $('inspector-width-icon').dataset.icon=extended?'square-arrow-right-enter':'square-arrow-left-enter';
  try{localStorage.setItem(inspectorWidthKey,extended?'wide':'default');}catch{}
}
try{setInspectorWidth(localStorage.getItem(inspectorWidthKey)==='wide');}catch{setInspectorWidth(false);}
$('inspector-width').onclick=()=>setInspectorWidth($('inspector-width').getAttribute('aria-pressed')!=='true');
$('mobile-commit').onclick=showCommit;
$('list-view').onclick=()=>{view='list';renderRecords();};$('table-view').onclick=()=>{view='table';renderRecords();};
$('select-mode').onclick=toggleSelectionMode;
function closeEditor(){if(uiBusy)return;if(isSelectionEditor()){if(!canLeave())return;editor=bench==='strings'?schemaListEditor():null;$('inspector').hidden=true;renderRecords();return;}if(editor?.kind==='schema'){try{applySource();editor.tab='form';editor.openField=null;$('inspector').hidden=true;markNav();renderRecords();}catch(error){showError(error);}return;}dismiss();}
$('close').onclick=closeEditor;$('form-tab').onclick=safe(()=>switchEditorTab('form'));$('source-tab').onclick=safe(()=>switchEditorTab('source'));
$('publishing-menu').onclick=safe(openRepository);$('settings-menu').onclick=safe(()=>appearance());
$('fabric-view').onclick=safe(()=>switchWorkspace('fabric'));
for(const [section,id] of Object.entries(websiteSections))$(id).onclick=safe(()=>appearance(section));
$('configuration').onclick=safe(configuration);$('project-settings').onclick=safe(openRepository);$('commit').onclick=showCommit;
$('getting-started').onclick=openGettingStarted;
$('connection-button').onclick=safe(openRepository);
$('publishing-settings').onclick=safe(openPublishing);$('storage-settings').onclick=safe(openStorage);
$('settings-section-select').onchange=async()=>{
  const selector=$('settings-section-select'),target=selector.value;
  // Reuse the normal navigation and its dirty-form guard. Restore the actual
  // selection if navigation is refused or fails.
  try { if(Object.hasOwn(settingsSections,target)&&sectionAllowed(target)&&target!==activeSettingsSection)await $(settingsSections[target]).onclick?.(); }
  finally { selector.value=activeSettingsSection; }
};
$('workbench-view').onclick=safe(()=>switchWorkspace('workbench'));
$('loom-view').onclick=safe(()=>switchWorkspace('loom'));
$('project-close').onclick=()=>closeProject();
$('project-dialog').addEventListener('cancel',event=>{event.preventDefault();closeProject();});
$('new-string').onclick=newString;$('remove-string').onclick=safe(removeCurrentString);
$('export-string').onclick=safe(async()=>{if(stringName)download(`${stringName}.yaml`,await knott.readFile(manifest.strings[stringName].data),'text/yaml');});
document.addEventListener('click',event=>{document.querySelectorAll('details.menu[open],details.field-help[open]').forEach(menu=>{if(!menu.contains(event.target)||event.target.closest('.menu-popover button,.menu-popover a'))menu.open=false;});});
document.addEventListener('focusin',event=>{
  if($('workspace').contains(event.target))workspaceFocus.workbench=event.target;
  if($('loom-workspace').contains(event.target))workspaceFocus.loom=event.target;
});
window.addEventListener('storage',event=>{if(event.key===editorialStore().key||event.key===editorialStore(localEditorialScope).key){if(schema&&bench==='knots')renderRecords();}});
window.addEventListener('beforeunload',event=>{if(workspacesDirty()||projectEditor?.dirty||(!knott.status().storageAvailable && knott.changes().length)){event.preventDefault();event.returnValue='';}});
document.addEventListener('keydown',event=>{
  if(!workspaceStarted||event.defaultPrevented||document.querySelector('.markdown-reference-dialog[open],.quick-add-dialog[open]'))return;
  if(event.key==='Escape'){
    const menus=[...document.querySelectorAll('details[open].menu,details[open].field-help')];
    if(menus.length){event.preventDefault();menus.forEach(menu=>menu.open=false);return;}
    if(projectEditor){event.preventDefault();closeProject();return;}
    if(activeWorkspace==='workbench'&&selectionMode){event.preventDefault();leaveSelection();return;}
    if(activeWorkspace==='workbench'&&!$('inspector').hidden)closeEditor();
  }
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){
    event.preventDefault();
    if(uiBusy)return;
    if(projectEditor)return projectEditor.save?.();
    if(activeWorkspace==='loom')return safe(()=>loom?.save())();
    if(activeWorkspace==='fabric')return safe(()=>fabricPages?.save())();
    if(editor?.kind==='record')return safe(saveEditorial)();
    if(editor?.kind==='sequence'&&editor.dirty)return safe(()=>saveSequence(editor,false))();
    if(editor?.kind==='selection'&&editor.dirty)return safe(()=>applyBulkSelection(editor,false))();
    if(editor?.kind==='field-selection'&&editor.dirty)return safe(()=>applyFieldSelection(editor,'edit'))();
    if(editor?.kind==='schema'&&(editor.dirty||!$('inspector').hidden))return safe(saveEditor)();
  }
});
try{repoSettings=repositoryDetails(JSON.parse(localStorage.getItem(repositorySettingsKey) || localStorage.getItem('knott-repository') || '{}'));}catch{}
const savedConnection=repositorySession.load();if(savedConnection)repoSettings=repositoryDetails(savedConnection);
try {
  const saved=JSON.parse(localStorage.getItem(publicationKey) || 'null');
  const prefix=`https://github.com/${encodeURIComponent(repoSettings.owner)}/${encodeURIComponent(repoSettings.repo)}/actions/`;
  if(saved&&/^[a-f0-9]{40,64}$/i.test(saved.sha||'')&&typeof saved.label==='string'&&typeof saved.url==='string'&&saved.url.startsWith(prefix)&&/^[a-z0-9_.-]+\.ya?ml$/i.test(saved.workflow||''))publication=saved;
}catch{}
async function startWorkspace(){
  if(workspaceStarted)return;
  workspaceStarted=true;document.body.dataset.access='ready';$('project-sign-out').hidden=!projectAccess?.enabled;$('project-sign-out-group').hidden=!projectAccess?.enabled;
knott.subscribe('*',queueBenchChange);
try{
  await renderNav();const first=Object.keys(manifest.strings)[0];
  if(first)await selectString(first,{initial:true});else emptyWorkspace();
  const parameters = new URLSearchParams(globalThis.location?.search || '');
  if (parameters.get('view') === 'loom') await switchWorkspace('loom');
  if (parameters.get('view') === 'fabric') await switchWorkspace('fabric');
  if (parameters.get('setup') === '1') openGettingStarted();
}catch(error){$('heading').textContent='Unable to load';showError(error);}

  preloadLoom();
  void reconnectSavedRepository();
  if(updateChecks.automatic)void updates.check();
}
try{
  const authentication=await publishedAuthentication();let session,device;try{session=globalThis.sessionStorage;}catch{}try{device=globalThis.localStorage;}catch{}
  projectAccess=createProjectAccess({project:projectRoot,authentication,session,device});
  if(projectAccess.signedIn())await startWorkspace();
  else {$('local-lock-status').textContent='';$('local-lock-form').hidden=false;$('project-login-username').focus();}
}catch(error){$('local-lock-status').textContent=`${error.message} Check knott.yaml or return to the website.`;}
