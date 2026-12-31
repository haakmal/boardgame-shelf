// A dependency-free DOM harness for workbench controller regression tests.
// This exercises event handlers and data persistence, not browser layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stringify,parse} from '../core/yaml.js';
import {spawnSync} from 'node:child_process';
import {issueUrl} from '../project.js';
import {recordView, fieldsTable, observeTableValues} from '../workbench/records.js';
import {display} from '../workbench/dom.js';
class Element {
  constructor(tag='div') { this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attributes={};this.events={};this.value='';this.hidden=false;this.open=false;this.className='';this.ownerDocument=globalThis.document;this._text='';this.style={setProperty(name,value){this[name]=value;},removeProperty(name){delete this[name];}}; }
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  set textContent(v){this.replaceChildren();this._text=String(v??'');}
  append(...nodes){for(const n of nodes){if(n instanceof Element){n.remove();n.parent=this;this.children.push(n);}}}
  prepend(n){n.parent=this;this.children.unshift(n);}
  replaceChildren(...nodes){for(const child of this.children)child.parent=null;this.children=[];this._text='';this.append(...nodes);}
  replaceWith(n){const i=this.parent.children.indexOf(this);this.parent.children[i]=n;n.parent=this.parent;}
  setAttribute(k,v){this.attributes[k]=String(v);}
  removeAttribute(k){delete this.attributes[k];}
  getAttribute(k){return this.attributes[k]??null;}
  getBoundingClientRect(){return {width:360,height:80};}
  addEventListener(k,fn,options){(this.events[k]??=[]).push(fn);options?.signal?.addEventListener('abort',()=>{this.events[k]=this.events[k].filter(handler=>handler!==fn);},{once:true});}
  removeEventListener(k,fn){this.events[k]=(this.events[k]||[]).filter(handler=>handler!==fn);}
  async fire(k,values={}){const event={target:this,preventDefault(){},...values};await this['on'+k]?.(event);for(const fn of this.events[k]||[])await fn(event);}
  get classList(){return {toggle:(k,on)=>{const parts=new Set(this.className.split(' ').filter(Boolean));on?parts.add(k):parts.delete(k);this.className=[...parts].join(' ');},remove:k=>{this.className=this.className.split(' ').filter(x=>x!==k).join(' ');}};}
  matches(selector){
    const tag=selector.match(/^([a-z][\w-]*)/i)?.[1];if(tag&&this.tagName!==tag.toUpperCase())return false;
    const id=selector.match(/#([\w-]+)/)?.[1];if(id&&this.id!==id)return false;
    for(const [,name] of selector.matchAll(/\.([\w-]+)/g))if(!this.className.split(' ').includes(name))return false;
    for(const [,name,value] of selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)){
      const present=name==='hidden'?this.hidden:name==='open'?this.open:Object.hasOwn(this.attributes,name);
      if(!present||(value!==undefined&&this.getAttribute(name)!==value))return false;
    }
    return true;
  }
  closest(selector){for(let node=this;node;node=node.parent)if(node.matches(selector))return node;return null;}
  querySelectorAll(query){const selectors=query.split(',').map(s=>s.trim());const matches=n=>selectors.some(selector=>n.matches(selector));return this.children.flatMap(n=>[...(matches(n)?[n]:[]),...n.querySelectorAll(query)]);}
  querySelector(query){return this.querySelectorAll(query)[0]||null;}
  contains(node){return this===node||this.children.some(child=>child.contains(node));}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(node=>node!==this);this.parent=null;}
  get parentElement(){return this.parent||null;}
  showModal(){this.open=true;}
  close(){this.open=false;}
  setPointerCapture(id){this.capturedPointer=id;}
  hasPointerCapture(id){return this.capturedPointer===id;}
  releasePointerCapture(id){if(this.hasPointerCapture(id))this.capturedPointer=undefined;}
  focus(){document.activeElement=this;for(const listener of documentEvents.focusin||[])listener({target:this});}
  reportValidity(){return true;}
}
const page=await readFile(new URL('../index.html',import.meta.url),'utf8');
const nodes=new Map([...page.matchAll(/<([a-z][\w-]*)\b[^>]*?\bid="([^"]+)"[^>]*>/g)].map(([,tag,id])=>{const node=new Element(tag);node.id=id;return [id,node];}));
const $=id=>nodes.get(id)||document.body.querySelector(`#${id}`);
const projectOpen=()=> $('project-dialog').open||!$('settings-workspace').hidden;
const theme={matches:true,listeners:[],addEventListener(k,fn){this.listeners.push(fn);},change(v){this.matches=v;this.listeners.forEach(fn=>fn());}};
const storage=new Map();let confirmAnswer=true;const confirmations=[];
const documentEvents={},windowEvents={};
globalThis.document={getElementById:$,createElement:tag=>new Element(tag),documentElement:new Element('html'),body:new Element('body'),querySelector:s=>document.body.querySelector(s),querySelectorAll:s=>document.body.querySelectorAll(s),addEventListener(k,fn){(documentEvents[k]??=[]).push(fn);}};
// Keep actual parent relationships for workspace focus and native-dialog tests.
const stack=[];const voidTags=new Set(['meta','link','input','br','hr','img']);
for(const match of page.matchAll(/<(\/?)([a-z][\w-]*)\b([^>]*)>/g)) {
  const [,closing,tag,attrs]=match;
  if(closing){while(stack.length&&stack.pop().tagName!==tag.toUpperCase()){};continue;}
  const id=attrs.match(/\bid="([^"]+)"/)?.[1];
  const node=tag==='body'?document.body:tag==='html'?document.documentElement:nodes.get(id)||new Element(tag);
  node.ownerDocument=document;
  node.className=attrs.match(/\bclass="([^"]+)"/)?.[1]||'';
  node.hidden=/\bhidden(?:\s|$)/.test(attrs);
  if(tag==='option')node.value=attrs.match(/\bvalue="([^"]*)"/)?.[1]||'';
  if(stack.length)stack.at(-1).append(node);
  if(!voidTags.has(tag))stack.push(node);
}
const top=document.querySelector('.top');
globalThis.window={innerWidth:1200,addEventListener(k,fn){(windowEvents[k]??=[]).push(fn);}};
const dispatch=async(listeners,type,values={})=>{const event={key:'',target:document.activeElement,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...values};for(const listener of listeners[type]||[])await listener(event);return event;};
globalThis.matchMedia=query=>query==='(prefers-color-scheme: dark)'?theme:{matches:false,addEventListener(){},removeEventListener(){}};
globalThis.confirm=message=>{confirmations.push(message);return confirmAnswer;};
const progress=new Element('rect');progress.setAttribute('data-toast-progress','');
const timer=new Element('svg');timer.className='toast-timer';timer.append(progress);
$('toast').append(timer,$('toast-message'),$('toast-close'));
for(const node of nodes.values())node.ownerDocument=globalThis.document;
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}});
const sessionStorageValues=new Map();
Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:k=>sessionStorageValues.get(k)??null,setItem:(k,v)=>sessionStorageValues.set(k,v),removeItem:k=>sessionStorageValues.delete(k)}});
const projectBase=new URL('../../',import.meta.url), fixtureBase=new URL('./fixtures/project/',import.meta.url);
const fixtureOverrides=new Map();
globalThis.fetch=async url=>{try{
  const path=new URL(url).pathname.slice(projectBase.pathname.length);
  const override=fixtureOverrides.get(path);
  const content=fixtureOverrides.has(path) ? typeof override==='function' ? await override() : override : await readFile(new URL(path,fixtureBase),'utf8');
  return {ok:content!==null,status:content===null?404:200,text:async()=>content??''};
}catch{return {ok:false,status:404,text:async()=>''};}};
const accessMode=process.env.KNOTT_TEST_ACCESS_UI;
let reloads=0;
if(accessMode){
  const {makeAuthentication}=await import('../workbench/local-lock.js');
  const {parse,stringify}=await import('../core/yaml.js');
  const config=parse(await readFile(new URL('knott.yaml',fixtureBase),'utf8'));
  config.workbench={authentication:await makeAuthentication('editor','unique test passphrase')};
  fixtureOverrides.set('knott.yaml',stringify(config));
  globalThis.location={search:'?view=loom',reload(){reloads++;}};
}
const reconnectMode=process.env.KNOTT_TEST_RECONNECT_UI;
const setupQuery=process.env.KNOTT_TEST_SETUP_UI;
if(setupQuery)globalThis.location={search:setupQuery};
let releaseConnection,bootRequests=0;
if(reconnectMode){
  const {createRepositorySession}=await import('../core/repository-session.js');
  createRepositorySession({project:projectBase.href}).save({owner:'owner',repo:'remembered',branch:'main',token:'remembered-test-token'},{remember:reconnectMode==='device'});
  storage.set('knott-repository',JSON.stringify({owner:'legacy',repo:'different',branch:'old'}));
  const sourceFetch=globalThis.fetch;
  globalThis.fetch=async(url,options)=>{
    if(!String(url).startsWith('https://api.github.com/'))return sourceFetch(url,options);
    bootRequests++;
    if(reconnectMode==='offline')throw new Error('Test network unavailable');
    if(reconnectMode==='expired')return {ok:false,status:401,json:async()=>({message:'Bad credentials'})};
    if(['disconnect-race','replace-race'].includes(reconnectMode)&&bootRequests===1)await new Promise(resolve=>{releaseConnection=resolve;});
    return {ok:true,status:200,json:async()=>({object:{sha:'a'.repeat(40)}})};
  };
}
const nativeTimeout=globalThis.setTimeout;globalThis.setTimeout=(fn,ms,...args)=>{const timer=nativeTimeout(fn,ms,...args);if(ms>=5000)timer.unref();return timer;};
const continuityMode=process.env.KNOTT_TEST_CONTINUITY_UI;
let releaseWeaves, weavesRequested=0, idlePreload;
if(continuityMode){
  globalThis.requestIdleCallback=callback=>{idlePreload=callback;};
  const source=await readFile(new URL('fabric/weaves/saved.yaml',fixtureBase),'utf8');
  fixtureOverrides.set('fabric/weaves/saved.yaml',async()=>{weavesRequested++;await new Promise(resolve=>{releaseWeaves=resolve;});return source;});
}
const {knott}=await import('../workbench/workbench.js');
if(continuityMode){
  assert.ok(idlePreload);idlePreload();
  for(let i=0;i<5;i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(weavesRequested,0,'Module preload does not fetch weave data');
  const first=$('loom-view').fire('click');
  for(let i=0;i<200&&!releaseWeaves;i++)await new Promise(resolve=>setTimeout(resolve,1));
  assert.equal(weavesRequested,1);assert.ok(releaseWeaves);
  assert.equal($('workspace').hidden,true);assert.equal($('loom-workspace').hidden,false);assert.equal($('loom-workspace').getAttribute('aria-busy'),'true');
  await $('workbench-view').fire('click');assert.equal($('workspace').hidden,false);
  releaseWeaves();await first;
  assert.equal($('workspace').hidden,false);assert.equal($('loom-workspace').hidden,true);
  await $('loom-view').fire('click');assert.equal($('loom-workspace').hidden,false);assert.equal(weavesRequested,1);
  assert.equal($('loom-workspace').getAttribute('aria-busy'),null);
  process.exit(0);
}
if(accessMode){
  assert.notEqual(document.body.dataset.access,'ready');
  assert.equal($('local-lock-form').hidden,false);
  assert.equal($('records').children.length,0);
  assert.equal($('loom-workspace').hidden,true);
  $('project-login-username').value='editor';$('local-lock-password').value='wrong';
  await $('local-lock-form').fire('submit');assert.match($('local-lock-status').textContent,/Incorrect/);
  $('local-lock-remember').checked=accessMode==='remember';
  $('local-lock-password').value='unique test passphrase';await $('local-lock-form').fire('submit');
  assert.equal([...storage.keys()].some(k=>k.startsWith('knott:project-access:')),accessMode==='remember');
  assert.equal(document.body.dataset.access,'ready');assert.equal($('loom-workspace').hidden,false);
  assert.equal($('project-sign-out').hidden,false);assert.equal(knott.changes().length,0);
  await $('project-sign-out').fire('click');assert.equal(reloads,1);assert.equal(document.body.dataset.access,'pending');
  assert.equal([...sessionStorageValues.keys()].some(k=>k.startsWith('knott:project-access:')),false);
  assert.equal([...storage.keys()].some(k=>k.startsWith('knott:project-access:')),false);
  process.exit(0);
}
if(setupQuery){
  assert.equal(projectOpen(),true);
  assert.equal($('project-title').textContent,'Getting started');
  assert.deepEqual(knott.changes(),[]);
  assert.equal($('strings').value,'games');
  if(setupQuery.includes('view=loom'))assert.equal($('loom-workspace').hidden,false);
  await $('project-close').fire('click');
  assert.equal(projectOpen(),false);
  await $('getting-started').fire('click');
  assert.equal(projectOpen(),true);
  assert.deepEqual(knott.changes(),[]);
  process.exit(0);
}
if(reconnectMode){
  const settle=async()=>{for(let index=0;index<12;index++)await new Promise(resolve=>setImmediate(resolve));};
  const press=async text=>{const action=$('project-actions').querySelectorAll('button').find(node=>node.textContent===text);assert.ok(action);await action.fire('click');};
  await settle();
  if(reconnectMode==='disconnect-race'){
    assert.equal($('connection-label').textContent,'Connecting…');await $('connection-button').fire('click');await press('Disconnect');releaseConnection();await settle();
    assert.equal($('connection-label').textContent,'Local');
    assert.ok(![...storage.values(),...sessionStorageValues.values()].some(value=>value.includes('remembered-test-token')));
  }else if(reconnectMode==='replace-race'){
    await $('connection-button').fire('click');const inputs=$('project-detail').querySelectorAll('input');inputs[0].value='owner/replacement';inputs[1].value='next';inputs[2].value='replacement-test-token';
    await press('Connect repository');releaseConnection();await settle();
    assert.equal($('connection-label').textContent,'Connected');assert.match($('connection-status').textContent,/owner\/replacement · next/);
    assert.ok([...sessionStorageValues.values()].some(value=>value.includes('replacement-test-token')));
    assert.ok(![...storage.values(),...sessionStorageValues.values()].some(value=>value.includes('remembered-test-token')));
  }else if(reconnectMode==='expired'){
    assert.equal($('connection-label').textContent,'Local');assert.equal(bootRequests,1);
    assert.ok(![...storage.values(),...sessionStorageValues.values()].some(value=>value.includes('remembered-test-token')));
  }else if(reconnectMode==='offline'){
    assert.equal($('connection-label').textContent,'Local');assert.equal(bootRequests,1);
    assert.ok([...sessionStorageValues.values()].some(value=>value.includes('remembered-test-token')));
  }else{
    assert.equal($('connection-label').textContent,'Connected');assert.equal(bootRequests,1);assert.match($('connection-status').textContent,/owner\/remembered · main/);
    await $('connection-button').fire('click');assert.equal($('project-detail').querySelectorAll('input')[2].value,'');
    assert.equal($('project-detail').querySelectorAll('input').find(node=>node.name==='remember-repository').checked,reconnectMode==='device');
  }
  assert.ok(!JSON.stringify(await knott.files()).includes('remembered-test-token'));
  process.exit(0);
}
const click=async (root,text)=>{if(root===$('inspector-actions')&&text==='Save'&&root.querySelectorAll('button').some(b=>b.textContent==='Mark ready'))text='Mark ready';const b=root.querySelectorAll('button').find(b=>b.textContent===text);assert.ok(b,`Missing button: ${text}`);await b.fire('click');};
const projectField=name=>{const field=$('project-detail').querySelectorAll('input,textarea,select').find(node=>node.name===name);assert.ok(field,`Missing project field: ${name}`);return field;};
const experienceRadios=()=>$('project-detail').querySelectorAll('input').filter(node=>node.name==='authoring-level');
const selectedExperience=()=>experienceRadios().find(node=>node.checked)?.value;
const chooseProject=async(name,value)=>{if(name==='authoring-level'){const radios=experienceRadios();const field=radios.find(node=>node.value===value);assert.ok(field);for(const radio of radios)radio.checked=radio===field;await field.fire('change');return;}const field=projectField(name);field.value=value;await field.fire('change');};
const mockTheme=async id=>{for(const file of ['index.html','knot.html','style.css'])fixtureOverrides.set(`fabric/themes/${id}/${file}`,await readFile(new URL(`fabric/themes/index/${file}`,fixtureBase),'utf8'));};
const clearMockTheme=id=>{for(const file of ['index.html','knot.html','style.css'])fixtureOverrides.delete(`fabric/themes/${id}/${file}`);};
const record=async label=>{const b=$('records').querySelectorAll('button').find(b=>!b.dataset.sortKey&&b.textContent.startsWith(label));assert.ok(b,`Missing row: ${label}`);await b.fire('click');};
const edit=async(name,value)=>{const n=$(projectOpen()?'project-detail':'detail').querySelectorAll('input,textarea,select').find(n=>n.name===name);assert.ok(n,`Missing field: ${name}`);n.value=value;await n.fire('input');};
const select=async(id,value)=>{$(id).value=value;await $(id).fire('change');};
const entryOnlyControl=()=>$('detail').querySelectorAll('input').find(node=>node.name==='entryOnly');
const setEntryOnly=async value=>{const input=entryOnlyControl();assert.ok(input,'Missing Entry only toggle');input.checked=value;await input.fire('change');};
const mode=async value=>{await $(value==='strings'?'bench-fields':'bench-knots').fire('click');};
const assertView=value=>{const label=value==='table'?'Table':'List';assert.equal($('view-label').textContent,label);assert.equal($('view-icon').dataset.icon,value);assert.equal($('view-options').attributes['aria-label'],`View options: ${label}`);assert.equal($('view-options').title,`View options: ${label}`);assert.equal($(`${value}-view`).attributes['aria-pressed'],'true');};
const assertTheme=(value,mode='auto')=>{assert.equal(document.documentElement.dataset.theme,value);assert.equal($('theme-toggle').dataset.mode,mode);assert.equal($('theme-toggle').querySelector('span').dataset.icon,({auto:'monitor',dark:'moon',light:'sun'})[mode]);assert.match($('theme-toggle').ariaLabel,/Appearance: /);};
await test('workspace starts with a string and no forced editor; automatic mode follows system',()=>{assert.equal($('strings').value,'games');assert.equal($('inspector').hidden,true);assert.equal(projectOpen(),false);assertTheme('dark');assert.equal($('commit').hidden,true);assertView('table');theme.change(false);assertTheme('light');});

await test('Getting started opens on request, links readable guides and stages no changes',async()=>{
  const before=knott.changes();
  await $('getting-started').fire('click');
  assert.equal(projectOpen(),true);
  assert.equal($('project-title').textContent,'Getting started');
  assert.deepEqual($('project-detail').querySelectorAll('h3').map(node=>node.textContent),[
    'Explore data','Connect your repository','Publish your website','Make a weave'
  ]);
  assert.match($('project-detail').textContent,/Repository: local drafts/);
  assert.match($('project-detail').textContent,/Save draft keeps an unfinished Knot in this browser/);
  assert.ok($('project-detail').querySelectorAll('summary').some(node=>node.getAttribute('aria-label')==='Help: Published files'));
  const guide=$('project-actions').querySelector('a');
  assert.equal(guide.href,'../docs/?guide=getting-started');assert.equal(guide.target,'_blank');assert.equal(guide.rel,'noopener');
  assert.match(page,/<a id="documentation" href="\.\.\/docs\/"/);
  assert.ok($('getting-started').querySelector('span').className.includes('icon'));
  await $('project-close').fire('click');assert.equal(projectOpen(),false);
  await $('getting-started').fire('click');assert.equal($('project-title').textContent,'Getting started');
  await click($('project-actions'),'Open Workbench');
  assert.equal(projectOpen(),false);assert.equal($('workspace').hidden,false);
  assert.deepEqual(knott.changes(),before);
});

await test('Getting started routes between workspaces without losing unfinished record or weave input',async()=>{
  const before=knott.changes();
  await record('Azul');await edit('notes','Keep my unfinished onboarding note');
  const note=$('detail').querySelectorAll('textarea').find(node=>node.name==='notes');
  await $('getting-started').fire('click');await click($('project-detail'),'Open data');
  assert.equal($('detail').querySelectorAll('textarea').find(node=>node.name==='notes'),note);
  assert.equal(note.value,'Keep my unfinished onboarding note');assert.equal($('edit-state').textContent,'Unsaved');
  await $('getting-started').fire('click');await click($('project-detail'),'Open Loom');
  assert.equal(projectOpen(),false);assert.equal($('loom-workspace').hidden,false);
  const name=$('loom-workspace').querySelectorAll('input').find(node=>node.name==='name');
  name.value='Keep my unfinished onboarding weave';await name.fire('input');
  await $('getting-started').fire('click');await click($('project-actions'),'Open Workbench');
  assert.equal($('workspace').hidden,false);assert.equal(note.value,'Keep my unfinished onboarding note');
  await $('getting-started').fire('click');await click($('project-detail'),'Open Loom');
  assert.equal($('loom-workspace').querySelectorAll('input').find(node=>node.name==='name'),name);
  assert.equal(name.value,'Keep my unfinished onboarding weave');assert.deepEqual(knott.changes(),before);
  await click($('loom-workspace'),'Discard');
  await $('workbench-view').fire('click');await $('close').fire('click');
  assert.deepEqual(knott.changes(),before);
});

await test('Getting started reuses repository and publishing dialogs and respects project draft guards',async()=>{
  const before=knott.changes();
  await $('getting-started').fire('click');await click($('project-detail'),'Repository');
  assert.equal($('project-title').textContent,'Repository');
  assert.equal($('project-detail').querySelectorAll('input').find(node=>node.name==='repository-token').value,'');
  await $('getting-started').fire('click');await click($('project-detail'),'Publishing');
  assert.equal($('project-title').textContent,'Publishing');
  await edit('publishing-branch','unfinished-setup-branch');
  confirmAnswer=false;await $('getting-started').fire('click');
  assert.equal($('project-title').textContent,'Publishing');
  assert.equal($('project-detail').querySelectorAll('input').find(node=>node.name==='publishing-branch').value,'unfinished-setup-branch');
  confirmAnswer=true;await $('getting-started').fire('click');
  assert.equal($('project-title').textContent,'Getting started');
  assert.deepEqual(knott.changes(),before);
  await $('project-close').fire('click');
});

await test('an explicit setup URL opens the guide after the requested workspace loads',()=>{
  for(const query of ['?setup=1','?view=loom&setup=1']){
    const result=spawnSync(process.execPath,[new URL(import.meta.url).pathname],{
      encoding:'utf8',env:{...process.env,KNOTT_TEST_SETUP_UI:query},timeout:15000
    });
    assert.equal(result.status,0,`${query}: ${result.stderr || result.stdout}`);
  }
});
await test('strings are labelled collections; Knots, Fields and layout actions act within their context',async()=>{
  assert.equal($('bench'),null);
  assert.deepEqual($('strings').children.filter(option=>option.value).map(option=>option.textContent),['Games','Play history']);
  assert.equal($('bench-knots').attributes['aria-pressed'],'true');assert.equal($('connection-label').textContent,'Local');assert.equal($('connection-button').dataset.connected,'false');
  await mode('strings');assert.equal($('strings').value,'games');assert.equal($('bench-fields').attributes['aria-pressed'],'true');
  assert.ok(!$('records').querySelectorAll('button').some(button=>button.textContent==='Presentation'));
  assert.equal($('columns').hidden,true);await $('field-order').fire('click');assert.equal($('inspector-title').textContent,'Field order');assert.equal($('field-order').attributes['aria-pressed'],'true');
  assert.equal($('strings').value,'games');await mode('knots');assert.equal($('strings').value,'games');
  assert.equal($('field-order').hidden,true);await $('columns').fire('click');assert.equal($('inspector-title').textContent,'Columns');assert.equal($('bench-knots').getAttribute('aria-pressed'),'true');assert.equal($('columns').getAttribute('aria-pressed'),'true');await $('close').fire('click');
});
await test('closed inspector displays all schema columns; open inspector uses configured fields',async()=>{
  const headers=()=>$('records').querySelectorAll('th').map(x=>x.textContent);
  assert.deepEqual(headers(),['Title','Minimum players','Maximum players','Categories','Available','Notes']);
  await record('Azul');
  assert.deepEqual(headers(),['Title','Minimum players','Maximum players','Categories']);
  assert.equal($('inspector').hidden,false);
  await $('close').fire('click');
  assert.equal($('inspector').hidden,true);
  assert.equal(headers().length,6);
});
await test('list presentation preserves labels and complete supporting values',async()=>{
  await $('list-view').fire('click');
  assertView('list');
  const first=$('records').querySelectorAll('button')[0];
  assert.ok(first.textContent.includes('CategoriesAbstract · Strategy'));
  assert.ok(first.textContent.includes('AvailableYes'));
  await record('Azul');
  assert.ok(!$('records').querySelectorAll('button')[0].textContent.includes('AvailableYes'));
  await $('close').fire('click');
  await $('table-view').fire('click');
  assertView('table');
});
await test('compact table values retain URLs, multiline notes and tags without opening during scrolling',async()=>{
  const cover='https://cf.geekdo-images.com/_04xA-d-rfygm0c49HE4vA__itemrep@2x/img/y8voqbS1PSXTwdM-hIhQYDNACls=/fit-in/492x600/filters:strip_icc()/pic1170986.jpg';
  const game={id:'sample',title:'A complete game title that can exceed its column',cover,notes:'First line\nSecond line with the complete note',categories:['Abstract strategy','Tile placement','Family game'],players:4};
  const fields=Object.keys(game).filter(name=>name!=='id').map(name=>({name,label:name,type:'text'}));
  let opened=0;
  const root=recordView({schema:{fields},records:[game],selected:null,view:'table',fullDetails:true,label:'Games',fieldValue:(record,name)=>display(record[name]),onOpen:()=>{opened++;}});
  document.body.append(root);
  const row=root.querySelector('tbody').querySelector('tr');
  const value=name=>row.querySelectorAll('td').find(cell=>cell.dataset.field===name).querySelector('.table-cell-value');
  for(const name of ['cover','notes','categories']){value(name).clientWidth=120;value(name).scrollWidth=400;}
  value('players').clientWidth=120;value('players').scrollWidth=12;
  // Initial measurement also supports browsers without ResizeObserver.
  const disconnect=observeTableValues(root);
  try{
    assert.equal(value('cover').textContent,cover);
    assert.equal(value('notes').textContent,game.notes);
    assert.equal(value('categories').textContent,game.categories.join(' · '));
    assert.ok(root.querySelectorAll('th').every(header=>header.title===header.textContent));
    const inspect=row.querySelector('button');
    assert.equal(inspect.title,game.title);assert.equal(inspect.getAttribute('aria-label'),`Inspect ${game.title}`);
    for(const name of ['cover','notes','categories']){
      const node=value(name);
      assert.equal(node.getAttribute('tabindex'),'0');
      assert.equal(node.getAttribute('role'),'group');
      assert.match(node.getAttribute('aria-label'),new RegExp(`^${name} for `));
      await row.fire('click',{target:node});
    }
    assert.equal(opened,0);
    assert.equal(value('players').getAttribute('tabindex'),null);
    assert.equal(value('players').getAttribute('aria-label'),null);
    await row.fire('click',{target:value('players')});assert.equal(opened,1);
    await inspect.fire('click');assert.equal(opened,2);
  }finally{disconnect();root.remove();}

  const fieldRoot=fieldsTable({fields:[{name:'a_long_field_key',label:'A complete field label',type:'reference'}],query:'',label:'Games',selected:null,onOpen:()=>{}});
  assert.equal(fieldRoot.querySelector('button').title,'A complete field label');
  assert.deepEqual(fieldRoot.querySelectorAll('.table-cell-value').map(node=>node.textContent),['reference','a_long_field_key']);
});
await test('field fades follow scroll position, keyboard and mouse drag; touch remains native',async()=>{
  const root=elForTest();
  function elForTest(){
    const container=new Element('div');
    for(const text of ['Long field','Short field']){const node=new Element('span');node.className='table-cell-value';node.dataset.label=text;node.textContent=text;container.append(node);}
    return container;
  }
  const [long,short]=root.children;
  long.clientWidth=100;long.scrollWidth=300;long.scrollLeft=0;
  short.clientWidth=100;short.scrollWidth=50;short.scrollLeft=0;
  const original=globalThis.ResizeObserver;
  let resize,disconnected=false;
  globalThis.ResizeObserver=class{constructor(fn){resize=fn;}observe(){}disconnect(){disconnected=true;}};
  const disconnect=observeTableValues(root);
  const edges=node=>[node.matches('.has-more-left'),node.matches('.has-more-right')];
  try{
    assert.deepEqual(edges(long),[false,true]);assert.deepEqual(edges(short),[false,false]);
    assert.equal(Object.values(root.events).flat().length,7);
    assert.equal(Object.values(long.events).flat().length,0);
    long.scrollLeft=65;await root.fire('scroll',{target:long});assert.deepEqual(edges(long),[true,true]);
    long.scrollLeft=199.8;await root.fire('scroll',{target:long});assert.deepEqual(edges(long),[true,false]);
    long.scrollLeft=0;await root.fire('scroll',{target:long});assert.deepEqual(edges(long),[false,true]);
    let prevented=0;const key=key=>root.fire('keydown',{target:long,key,preventDefault(){prevented++;}});
    await key('ArrowRight');assert.equal(long.scrollLeft,40);assert.deepEqual(edges(long),[true,true]);
    await key('End');assert.equal(long.scrollLeft,200);assert.deepEqual(edges(long),[true,false]);
    await key('ArrowLeft');assert.equal(long.scrollLeft,160);
    await key('Home');assert.equal(long.scrollLeft,0);assert.equal(prevented,4);
    await root.fire('keydown',{target:long,key:'ArrowDown',preventDefault(){prevented++;}});assert.equal(prevented,4);
    await root.fire('pointerdown',{target:long,pointerType:'touch',button:0,pointerId:2,clientX:80,preventDefault(){prevented++;}});assert.equal(prevented,4);assert.equal(long.capturedPointer,undefined);
    await root.fire('pointerdown',{target:long,pointerType:'mouse',button:0,pointerId:1,clientX:80,preventDefault(){prevented++;}});
    assert.equal(prevented,5);assert.equal(long.capturedPointer,1);assert.ok(long.matches('.is-dragging'));
    await root.fire('pointermove',{target:long,pointerId:9,clientX:20});assert.equal(long.scrollLeft,0);
    await root.fire('pointermove',{target:long,pointerId:1,clientX:20});assert.equal(long.scrollLeft,60);assert.deepEqual(edges(long),[true,true]);
    await root.fire('pointercancel',{target:long,pointerId:1});assert.equal(long.capturedPointer,undefined);assert.ok(!long.matches('.is-dragging'));
    await root.fire('pointermove',{target:long,pointerId:1,clientX:0});assert.equal(long.scrollLeft,60);
    long.clientWidth=350;resize([{target:long}]);assert.deepEqual(edges(long),[false,false]);assert.equal(long.getAttribute('tabindex'),null);
    long.clientWidth=100;long.scrollLeft=0;resize([{target:long}]);assert.deepEqual(edges(long),[false,true]);
    await root.fire('pointerdown',{target:long,pointerType:'mouse',button:0,pointerId:3,clientX:80});assert.equal(long.capturedPointer,3);
    disconnect();assert.ok(disconnected);assert.equal(long.capturedPointer,undefined);assert.ok(!long.matches('.is-dragging'));
    long.scrollLeft=120;await root.fire('scroll',{target:long});assert.deepEqual(edges(long),[false,true]);
  }finally{disconnect();if(original===undefined)delete globalThis.ResizeObserver;else globalThis.ResizeObserver=original;}
});
await test('compact field CSS hides only inner scrollbars and keeps the fade independent of row colour',async()=>{
  const css=await readFile(new URL('../workbench/styles/workbench.css',import.meta.url),'utf8');
  assert.match(css,/\.table-cell-value \{[^}]*white-space:nowrap[^}]*overflow-x:auto[^}]*scrollbar-width:none/);
  assert.match(css,/\.table-cell-value::-webkit-scrollbar \{ display:none; \}/);
  assert.match(css,/mask-image:linear-gradient\(to right,/);
  assert.match(css,/\.table-cell-value\.has-more-left \{ --cell-fade-left:min\(16px,25%\);/);
  assert.match(css,/\.table-cell-value\.has-more-right \{ --cell-fade-right:min\(16px,25%\);/);
  assert.match(css,/\.table-wrap \{[^}]*overflow:auto/);
  assert.doesNotMatch(css,/\.table-wrap[^}]*scrollbar-width:none/);
});
await test('overflow focusability follows column resizing and observers disconnect when the table changes',async()=>{
  const original=globalThis.ResizeObserver,observers=[];
  globalThis.ResizeObserver=class{
    constructor(callback){this.callback=callback;this.values=[];this.disconnected=false;observers.push(this);}
    observe(node){assert.ok(document.body.contains(node),'Measure values after mounting');this.values.push(node);}
    disconnect(){this.disconnected=true;}
  };
  try{
    await $('list-view').fire('click');await $('table-view').fire('click');
    const first=observers.at(-1),value=first.values[0];
    assert.ok(value);assert.equal(value.getAttribute('tabindex'),null);
    value.clientWidth=90;value.scrollWidth=250;first.callback([{target:value}]);
    assert.equal(value.getAttribute('tabindex'),'0');
    value.clientWidth=300;first.callback([{target:value}]);
    assert.equal(value.getAttribute('tabindex'),null);assert.equal(value.getAttribute('role'),null);assert.equal(value.getAttribute('aria-label'),null);
    value.clientWidth=0;first.callback([{target:value}]);assert.equal(value.getAttribute('tabindex'),null);
    await $('list-view').fire('click');assert.equal(first.disconnected,true);assert.equal(observers.length,1);
    await $('table-view').fire('click');const second=observers.at(-1);assert.notEqual(second,first);
    $('search').value='no results for observer cleanup';await $('search').fire('input');
    assert.equal(second.disconnected,true);assert.equal($('records').querySelector('table'),null);
    $('search').value='';await $('search').fire('input');const third=observers.at(-1);
    await mode('strings');assert.equal(third.disconnected,true);
    assert.ok($('records').querySelector('.fields-table'));assert.ok(observers.at(-1).values.length);
    await mode('knots');
  }finally{
    if(original===undefined)delete globalThis.ResizeObserver;else globalThis.ResizeObserver=original;
    $('search').value='';await mode('knots');await $('list-view').fire('click');await $('table-view').fire('click');
  }
  assert.ok(observers.every(observer=>observer.disconnected));
});
await test('every record field has contextual help, including boolean and text areas',async()=>{
  await record('Azul');
  const hints=$('detail').querySelectorAll('.field-help');
  assert.equal(hints.length,8);
  assert.ok(hints.some(h=>h.textContent.includes('Checked is true')));
  assert.ok(hints.some(h=>h.textContent.includes('Line breaks are preserved')));
  assert.ok(hints.every(h=>h.querySelector('summary').attributes['aria-label'].startsWith('Help:')));
  await $('close').fire('click');
});
await test('appearance shortcut cycles Automatic, Light, Dark and back to Automatic',async()=>{await $('theme-toggle').fire('click');assertTheme('light','light');theme.change(true);assertTheme('light','light');await $('theme-toggle').fire('click');assertTheme('dark','dark');theme.change(false);assertTheme('dark','dark');await $('theme-toggle').fire('click');assertTheme('light');await $('appearance').fire('click');assert.equal(projectField('appearance-mode').value,'auto');await $('project-close').fire('click');});
await test('Appearance separates browser preferences from pending website selection and guards unsaved choices',async()=>{
  const before=knott.changes(),original=(await knott.config()).fabric.theme;
  await $('appearance').fire('click');
  assert.deepEqual($('project-detail').querySelectorAll('h3').map(node=>node.textContent),['Workbench','Accessibility','Website']);
  assert.deepEqual($('project-detail').querySelectorAll('select').map(node=>node.name),['appearance-mode','appearance-density','appearance-accent','accessibility-motion','accessibility-contrast','accessibility-invert','accessibility-textSize','accessibility-typeface','website-theme']);
  assert.equal($('appearance-save').disabled,true);
  assert.equal($('theme-preview').href,new URL(`fabric/themes/${original}/`,projectBase).href);
  assert.equal($('theme-preview').target,'_blank');assert.equal($('theme-preview').rel,'noopener');
  await chooseProject('appearance-mode','dark');assertTheme('dark','dark');
  await chooseProject('appearance-density','compact');assert.equal(document.documentElement.dataset.density,'compact');await chooseProject('appearance-accent','blue');assert.equal(document.documentElement.dataset.accent,'blue');assert.equal(storage.get('knott-accent'),'blue');
  assert.equal($('project-state').textContent,'');assert.deepEqual(knott.changes(),before);
  await chooseProject('appearance-mode','auto');await chooseProject('appearance-density','comfortable');await chooseProject('appearance-accent','monochrome');
  await chooseProject('website-theme','editorial');
  assert.equal($('theme-preview').href,new URL('fabric/themes/editorial/',projectBase).href);
  assert.equal($('project-state').textContent,'Unsaved');assert.equal($('appearance-save').disabled,false);
  assert.deepEqual(knott.changes(),before);assert.equal((await knott.config()).fabric.theme,original);
  confirmAnswer=false;await click($('project-actions'),'Done');
  assert.equal(projectOpen(),true);assert.equal(projectField('website-theme').value,'editorial');
  await chooseProject('website-theme',original);
  assert.equal($('project-state').textContent,'');assert.equal($('appearance-save').disabled,true);
  await click($('project-actions'),'Done');assert.equal(projectOpen(),false);
  confirmAnswer=true;assert.deepEqual(knott.changes(),before);
});
await test('Appearance Save uses the current project, stages only the theme and preserves unfinished record input',async()=>{
  const before=await knott.readFile('knott.yaml');
  try{
    await record('Azul');await edit('notes','Keep this unfinished appearance note');
    const note=$('detail').querySelectorAll('textarea').find(node=>node.name==='notes');
    await $('appearance').fire('click');await chooseProject('website-theme','editorial');
    // Simulate another settings editor saving while Appearance remains open.
    await knott.setFabric({string:'plays'});await knott.setPublishing({branch:'preview-branch'});
    const latest=await knott.config();
    const event=await dispatch(documentEvents,'keydown',{key:'s',ctrlKey:true});
    assert.equal(event.defaultPrevented,true);assert.equal(projectOpen(),false);
    assert.deepEqual(await knott.config(),{...latest,fabric:{...latest.fabric,theme:'editorial'}});
    assert.equal((await knott.config()).fabric.themes,undefined);
    assert.equal($('detail').querySelectorAll('textarea').find(node=>node.name==='notes'),note);
    assert.equal(note.value,'Keep this unfinished appearance note');assert.equal($('edit-state').textContent,'Unsaved');
  }finally{
    confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');
    if(!$('inspector').hidden)await $('close').fire('click');await knott.resetDrafts();
  }
});
await test('custom theme registration is pending, merges newer choices and checks files again before Save',async()=>{
  const before=await knott.readFile('knott.yaml');await mockTheme('boardgames');
  try{
    await $('appearance').fire('click');await edit('theme-folder','boardgames');await $('theme-add').fire('click');
    assert.equal(projectField('website-theme').value,'boardgames');assert.equal(projectField('theme-folder').value,'');
    assert.equal($('theme-preview').href,new URL('fabric/themes/boardgames/',projectBase).href);
    assert.equal(await knott.readFile('knott.yaml'),before);assert.equal($('project-state').textContent,'Unsaved');
    await knott.setFabric({themes:['index','editorial','table','another-theme']});
    const latest=await knott.readFile('knott.yaml');
    fixtureOverrides.set('fabric/themes/boardgames/style.css',null);
    await click($('project-actions'),'Save');
    assert.equal(projectOpen(),true);assert.equal(projectField('website-theme').value,'boardgames');
    assert.equal($('project-state').textContent,'Unsaved');assert.equal($('appearance-save').disabled,false);
    assert.match($('toast-message').textContent,/fabric\/themes\/boardgames\/style\.css.*missing/);
    assert.equal(await knott.readFile('knott.yaml'),latest);
    await mockTheme('boardgames');await click($('project-actions'),'Save');
    assert.equal(projectOpen(),false);
    const fabric=(await knott.config()).fabric;
    assert.equal(fabric.theme,'boardgames');assert.equal(fabric.string,'games');
    assert.deepEqual(fabric.themes,['index','editorial','table','another-theme','boardgames']);
  }finally{
    confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');
    await knott.resetDrafts();clearMockTheme('boardgames');
  }
});
await test('unavailable and invalid custom folders keep corrective input without staging changes',async()=>{
  const before=knott.changes();
  await $('appearance').fire('click');
  for(const [name,pattern] of [['missing-theme',/fabric\/themes\/missing-theme\/index\.html/],['../outside',/simple theme folder name/]]){
    await edit('theme-folder',name);await $('theme-add').fire('click');
    assert.equal(projectField('theme-folder').value,name);assert.equal(projectField('website-theme').value,'index');
    assert.equal($('appearance-save').disabled,true);assert.equal($('project-state').textContent,'');
    assert.match($('toast-message').textContent,pattern);assert.deepEqual(knott.changes(),before);
  }
  await $('project-close').fire('click');
});
await test('a delayed theme check cannot change a replacement Appearance dialog',async()=>{
  const before=knott.changes();await mockTheme('slow-theme');
  let release;const waiting=new Promise(resolve=>{release=resolve;});
  const css=fixtureOverrides.get('fabric/themes/slow-theme/style.css');
  fixtureOverrides.set('fabric/themes/slow-theme/style.css',async()=>{await waiting;return css;});
  try{
    await $('appearance').fire('click');await edit('theme-folder','slow-theme');
    const pending=$('theme-add').fire('click');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal($('theme-add').disabled,true);
    await $('project-close').fire('click');await $('appearance').fire('click');
    await chooseProject('website-theme','editorial');
    release();await pending;
    assert.equal(projectField('website-theme').value,'editorial');assert.equal(projectField('theme-folder').value,'');
    assert.ok(!projectField('website-theme').children.some(option=>option.value==='slow-theme'));
    assert.equal($('project-state').textContent,'Unsaved');assert.equal($('appearance-save').disabled,false);
    assert.deepEqual(knott.changes(),before);
  }finally{
    release();confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');clearMockTheme('slow-theme');
  }
});
await test('Publishing only saves its homepage string and preserves a newer website theme',async()=>{
  const before=await knott.readFile('knott.yaml');
  try{
    await $('publishing-settings').fire('click');
    assert.deepEqual($('project-detail').querySelectorAll('select').map(node=>node.name),['homepage-string']);
    await chooseProject('homepage-string','plays');
    await knott.setFabric({theme:'editorial',themes:['editorial','table']});
    await click($('project-actions'),'Save');assert.equal(projectOpen(),false);
    assert.deepEqual((await knott.config()).fabric,{theme:'editorial',string:'plays',themes:['editorial','table']});
  }finally{
    confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await knott.resetDrafts();
  }
});
await test('record edits guard string navigation and Save stages a knot',async()=>{await record('Azul');await edit('notes','Workspace check');confirmAnswer=false;await select('strings','plays');assert.equal($('strings').value,'games');assert.equal($('inspector-title').textContent,'Azul');confirmAnswer=true;await click($('inspector-actions'),'Save');assert.equal((await knott.get('games')).find(g=>g.id==='azul').notes,'Workspace check');assert.equal($('commit').hidden,false);});
await test('field table labels its columns and preserves schema editing across selection, filtering and narrow views',async()=>{
  await mode('strings');assert.equal($('inspector').hidden,true);
  const table=$('records').querySelector('table'),wrap=$('records').querySelector('.table-wrap');
  assert.ok(table);assert.equal(table.attributes['aria-label'],'Fields');
  assert.deepEqual(table.querySelectorAll('th').map(node=>node.textContent),['Field','Type','Key']);
  assert.ok(table.querySelectorAll('th').every(node=>node.scope==='col'));
  assert.equal(wrap.tabIndex,0);assert.equal(wrap.attributes.role,'region');assert.equal(wrap.attributes['aria-label'],'Games fields table');
  const row=table.querySelector('tbody').querySelector('tr');
  assert.deepEqual(row.querySelectorAll('td').map(node=>node.textContent),['Title','text','title']);
  const editField=row.querySelector('button');assert.equal(editField.type,'button');assert.equal(editField.attributes['aria-label'],'Edit Title');
  editField.focus();await editField.fire('click');assert.equal($('inspector-title').textContent,'Title');
  assert.equal($('records').querySelector('tbody').querySelector('button').attributes['aria-current'],'true');
  await $('new').fire('click');const label=$('detail').querySelectorAll('input')[0];label.value='Studio note';await label.fire('input');
  await record('Minimum players');await $('close').fire('click');
  assert.equal($('bench-fields').attributes['aria-pressed'],'true');assert.equal($('inspector').hidden,true);assert.equal($('structure-state').hidden,false);
  const previousWidth=window.innerWidth;window.innerWidth=360;
  try{
    $('search').value='not-a-field';await $('search').fire('input');
    const filtered=$('records').querySelector('table');assert.ok(filtered);assert.equal($('records').querySelector('.record-list'),null);
    assert.deepEqual(filtered.querySelectorAll('th').map(node=>node.textContent),['Field','Type','Key']);
    const empty=filtered.querySelector('tbody').querySelector('td');assert.equal(empty.colSpan,3);assert.equal(empty.textContent,'No matching fields');
    $('search').value='';await $('search').fire('input');
    await record('Minimum players');assert.equal(document.activeElement,$('inspector-title'));await $('close').fire('click');
  }finally{window.innerWidth=previousWidth;}
  await $('save-structure').fire('click');assert.ok((await knott.schema('games')).fields.some(f=>f.label==='Studio note'));
  assert.equal($('inspector').hidden,true);assert.equal($('structure-state').hidden,true);
});
await test('new knot can be saved using generated form and Source remains accessible',async()=>{await mode('knots');await $('new').fire('click');await edit('title','Test game');await click($('inspector-actions'),'Save');assert.ok((await knott.get('games')).some(g=>g.title==='Test game'));assert.equal($('inspector').hidden,true);await record('Test game');await $('source-tab').fire('click');assert.match($('detail').querySelector('textarea').value,/Test game/);await $('form-tab').fire('click');assert.ok($('detail').querySelector('form'));});
await test('selecting a different string retains the selected workbench',async()=>{await mode('strings');await select('strings','plays');assert.equal($('bench-fields').attributes['aria-pressed'],'true');assert.equal($('strings').value,'plays');assert.ok($('records').textContent.includes('Game'));await record('Game');assert.ok($('detail').querySelector('select'));});
await test('create a string from its actions menu and keep it in the shared manifest',async()=>{await $('new-string').fire('click');const inputs=$('detail').querySelectorAll('input');inputs[0].value='Design notes';await inputs[0].fire('input');assert.equal(inputs[1].value,'design-notes');await click($('inspector-actions'),'Create string');assert.equal($('strings').value,'design-notes');assert.equal($('bench-fields').attributes['aria-pressed'],'true');assert.ok((await knott.config()).strings['design-notes']);assert.equal((await knott.schema('design-notes')).fields[0].name,'title');});
await test('project menu preserves repository and publish review access and exposes the configured issue destination',async()=>{
  assert.ok($('report-issue'));assert.equal($('report-issue').hidden,!issueUrl());
  if(issueUrl())assert.equal($('report-issue').href,issueUrl());
  await $('project-settings').fire('click');assert.equal($('project-title').textContent,'Repository');
  assert.ok($('project-detail').querySelectorAll('button').some(b=>b.textContent==='Export drafts'));
  await $('commit').fire('click');assert.equal($('project-title').textContent,'Publish changes');
  assert.ok($('project-actions').querySelectorAll('button').some(b=>b.textContent==='Connect repository'));
});

await test('schema help text is editable and reused in the record form',async()=>{
  await $('project-close').fire('click');
  await select('strings','games');await mode('strings');await record('Title');
  const help=$('detail').querySelector('textarea');help.value='Use the printed game title.';await help.fire('input');
  await click($('inspector-actions'),'Save');
  assert.equal((await knott.schema('games')).fields.find(f=>f.name==='title').description,'Use the printed game title.');
  await mode('knots');await record('Azul');
  assert.ok($('detail').querySelectorAll('.field-help').some(h=>h.textContent.includes('Use the printed game title.')));
  await $('close').fire('click');
});
await test('schema flags share a checkbox grid and controls describe their hint boxes',async()=>{
  await mode('strings');await record('Minimum players');
  const flags=$('detail').querySelector('.checkbox-grid');assert.equal(flags.attributes.role,'group');
  assert.deepEqual(flags.querySelectorAll('label').map(label=>label.textContent),['Required','Whole numbers only']);
  const described=$('detail').querySelectorAll('input,textarea,select').filter(input=>input.attributes['aria-describedby']);
  assert.ok(described.length>=3);
  for(const input of described){const hint=$('detail').querySelector(`#${input.attributes['aria-describedby']}`);assert.ok(hint);assert.equal(hint.tagName,'P');assert.ok(hint.textContent.length);}
  await record('Available');assert.deepEqual($('detail').querySelector('.checkbox-grid').querySelectorAll('label').map(label=>label.textContent),['Required','Default value: on']);
  await mode('knots');
});
await test('field visibility can be configured through Fields, used in Knots, and removed without erasing data',async()=>{
  await mode('strings'); await record('Notes');
  const section=$('detail').querySelector('.visibility-editor'); assert.ok(section); assert.equal(section.open,false);
  await click(section,'Add condition');
  let fields=section.querySelectorAll('select'); fields[0].value='available'; await fields[0].fire('change');
  fields=section.querySelectorAll('select'); assert.equal(fields[1].value,'eq'); assert.equal(fields[2].value,'true');
  await click($('inspector-actions'),'Save');
  const schema=await knott.schema('games');assert.deepEqual(schema.fields.find(f=>f.name==='notes').visibleWhen,[{field:'available',operator:'eq',value:true}]);
  await mode('knots'); await record('Azul');
  const inputs=$('detail').querySelectorAll('input,textarea,select'), available=inputs.find(n=>n.name==='available'), notes=inputs.find(n=>n.name==='notes');
  const original=available.checked, old=notes.value;available.checked=false;await available.fire('input');assert.equal(notes.disabled,true);assert.equal(notes.value,old);
  available.checked=true;await available.fire('input');assert.equal(notes.disabled,false);assert.equal(notes.value,old);
  available.checked=original;await available.fire('input');await click($('inspector-actions'),'Save');
  await mode('strings');await record('Notes');await click($('detail').querySelector('.visibility-editor'),'Remove condition');await click($('inspector-actions'),'Save');
  assert.equal(Object.hasOwn((await knott.schema('games')).fields.find(f=>f.name==='notes'),'visibleWhen'),false);
  await mode('knots');
});
await test('Page fields and Fields preserve the same unsaved structure and Columns guards record edits',async()=>{
  await mode('strings');await record('Title');
  const help=$('detail').querySelector('textarea');help.value='A label chosen for this string.';await help.fire('input');
  await $('page-fields').fire('click');assert.equal($('strings').value,'games');assert.equal($('edit-state').textContent,'Unsaved');
  const groups=$('detail').querySelectorAll('.checkbox-grid');assert.equal(groups.length,1);
  assert.deepEqual(groups.map(group=>{assert.equal(group.attributes.role,'group');return $('detail').querySelector(`#${group.attributes['aria-labelledby']}`).textContent;}),['Page fields']);
  await mode('strings');assert.equal($('inspector').hidden,true);assert.equal($('structure-state').hidden,false);
  confirmAnswer=false;await mode('knots');assert.equal($('bench-fields').attributes['aria-pressed'],'true');confirmAnswer=true;
  await $('save-structure').fire('click');assert.equal((await knott.schema('games')).fields.find(field=>field.name==='title').description,'A label chosen for this string.');
  await mode('knots');await record('Azul');await edit('notes','Keep this unsaved note');
  confirmAnswer=false;await $('columns').fire('click');assert.equal($('bench-knots').attributes['aria-pressed'],'true');assert.equal($('inspector-title').textContent,'Azul');
  assert.equal($('detail').querySelectorAll('textarea').find(node=>node.name==='notes').value,'Keep this unsaved note');
  confirmAnswer=true;await click($('inspector-actions'),'Save');await $('close').fire('click');
});
await test('wide schemas remain tables with every field and complete values',async()=>{
  const sc=await knott.schema('games');sc.fields.push({name:'long_value',label:'Long value',type:'text'},{name:'extra_value',label:'Extra value',type:'text'});await knott.setSchema('games',sc);
  const long='a'.repeat(240);await knott.update('games','azul',{long_value:long,extra_value:'another value'});
  await select('strings','games');
  const table=$('records').querySelector('table'),wrap=$('records').querySelector('.table-wrap');
  assert.ok(table);assert.equal($('records').querySelector('.record-list'),null);
  const headers=table.querySelectorAll('th');assert.equal(headers.length,sc.fields.length);assert.ok(headers.length>7);
  assert.ok(headers.every(header=>header.scope==='col'));
  assert.equal(table.style['--table-columns'],String(headers.length));
  assert.equal(wrap.tabIndex,0);assert.equal(wrap.attributes.role,'region');assert.equal(wrap.attributes['aria-label'],'Games table');
  const cells=table.querySelector('tbody').querySelector('tr').querySelectorAll('td');
  assert.equal(cells.find(cell=>cell.dataset.field==='long_value').textContent,long);
  assert.equal(cells.find(cell=>cell.dataset.field==='extra_value').textContent,'another value');
});
await test('mobile width preserves the selected Table or List view and inspector columns',async()=>{
  const originalWidth=window.innerWidth;window.innerWidth=390;
  try {
    await $('table-view').fire('click');
    assertView('table');
    const columns=$('records').querySelectorAll('th').length;assert.ok(columns>7);
    assert.equal($('table-view').attributes['aria-pressed'],'true');
    assert.ok($('records').querySelector('table'));assert.equal($('records').querySelector('.record-list'),null);
    await $('list-view').fire('click');
    assertView('list');
    assert.equal($('list-view').attributes['aria-pressed'],'true');
    assert.equal($('records').querySelector('table'),null);assert.ok($('records').querySelector('.record-list'));
    assert.ok($('records').querySelectorAll('button')[0].textContent.includes('Extra valueanother value'));
    $('search').value='no matching record for view test';await $('search').fire('input');
    assert.equal($('records').querySelectorAll('button').length,0);assertView('list');
    await $('table-view').fire('click');assertView('table');
    assert.equal($('records').querySelector('table'),null); // No matches still keeps the selected mode visible.
    await $('list-view').fire('click');await select('strings','plays');assertView('list');
    assert.ok($('records').querySelector('.record-list'));
    await select('strings','games');assertView('list');
    await $('table-view').fire('click');await record('Azul');
    assert.equal($('inspector').hidden,false);assert.equal($('records').querySelectorAll('th').length,4);
    await $('close').fire('click');
    assert.equal($('inspector').hidden,true);assert.equal($('records').querySelectorAll('th').length,columns);
    assertView('table');
  } finally { window.innerWidth=originalWidth; }
});
await test('publishing settings open without staging and Save deliberately stages configuration',async()=>{
  const before=JSON.stringify(knott.changes());
  await $('publishing-settings').fire('click');
  assert.equal($('project-title').textContent,'Publishing');assert.equal(JSON.stringify(knott.changes()),before);
  const enabled=$('project-detail').querySelectorAll('input').find(n=>n.name==='publishing-enabled');
  enabled.checked=false;await enabled.fire('change');
  assert.equal((await knott.config()).publishing.enabled,true);assert.equal($('project-state').textContent,'Unsaved');
  await click($('project-actions'),'Save');assert.equal((await knott.config()).publishing.enabled,false);assert.equal($('commit-label').textContent,'Commit');assert.equal($('commit-icon').dataset.icon,'code-branch');
  await $('commit').fire('click');assert.equal($('project-title').textContent,'Commit changes');
  await $('publishing-settings').fire('click');const restored=$('project-detail').querySelectorAll('input').find(n=>n.name==='publishing-enabled');
  restored.checked=true;await restored.fire('change');await click($('project-actions'),'Save');
  assert.equal($('commit-label').textContent,'Publish');assert.equal($('commit-icon').dataset.icon,'cloud-arrow-up');
});
await test('a knot retains its stable page slug when its title changes and duplicates get a fresh slug',async()=>{
  await select('strings','games');await record('Test game');
  const before=(await knott.get('games')).find(knot=>knot.title==='Test game');assert.ok(before.slug);
  await edit('title','Renamed test');await click($('inspector-actions'),'Save');
  assert.equal((await knott.get('games',before.id)).slug,before.slug);
  await record('Renamed test');await click($('record-actions'),'Duplicate');await click($('inspector-actions'),'Save');
  const duplicate=(await knott.get('games')).find(knot=>knot.title==='Renamed test (copy)');
  assert.ok(duplicate);assert.notEqual(duplicate.slug,before.slug);assert.notEqual(duplicate.id,before.id);
  await $('close').fire('click');
});
await test('Entry only keeps the slug and unsaved form values through Source and back',async()=>{
  await select('strings','games');await record('Azul');
  await edit('slug','azul-entry');await edit('notes','A retained entry-only note.');await setEntryOnly(true);
  assert.equal($('detail').querySelectorAll('input').find(node=>node.name==='slug').disabled,true);
  const input=entryOnlyControl();assert.ok($('detail').querySelectorAll('p').some(node=>node.id===input.attributes['aria-describedby']));
  await $('source-tab').fire('click');assert.match($('detail').querySelector('textarea').value,/entryOnly: true/);
  await $('form-tab').fire('click');assert.equal(entryOnlyControl().checked,true);
  await click($('inspector-actions'),'Save');
  const saved=await knott.get('games','azul');assert.deepEqual([saved.slug,saved.notes,saved.entryOnly],['azul-entry','A retained entry-only note.',true]);
  await $('close').fire('click');await record('Azul'); // Data remains editable in the CMS.
  assert.equal(entryOnlyControl().checked,true);await setEntryOnly(false);
  assert.equal($('detail').querySelectorAll('input').find(node=>node.name==='slug').disabled,false);
  await click($('inspector-actions'),'Save');assert.equal((await knott.get('games','azul')).slug,'azul-entry');assert.equal((await knott.get('games','azul')).entryOnly,false);
  await $('close').fire('click');
});
await test('new and duplicated entry-only knots keep their mode without generating a slug',async()=>{
  await $('new').fire('click');await edit('title','Data point');await setEntryOnly(true);await click($('inspector-actions'),'Save');
  const original=(await knott.get('games')).find(knot=>knot.title==='Data point');assert.equal(original.entryOnly,true);assert.equal(original.slug,undefined);
  await record('Data point');await click($('record-actions'),'Duplicate');assert.equal(entryOnlyControl().checked,true);await click($('inspector-actions'),'Save');
  const duplicate=(await knott.get('games')).find(knot=>knot.title==='Data point (copy)');assert.equal(duplicate.entryOnly,true);assert.equal(duplicate.slug,undefined);assert.notEqual(duplicate.id,original.id);
  await $('close').fire('click');
});
await test('Entry only remains available for strings without pages and respects schema-owned slug fields',async()=>{
  await select('strings','plays');const first=(await knott.get('plays'))[0];await record('Azul');
  await setEntryOnly(true);assert.ok(!$('detail').querySelectorAll('input').some(node=>node.name==='slug'));await click($('inspector-actions'),'Save');
  assert.equal((await knott.get('plays',first.id)).entryOnly,true);await $('close').fire('click');
  const original=await knott.schema('games');await knott.setSchema('games',{...original,fields:[...original.fields,{name:'slug',label:'Custom slug',type:'text'}]});
  await select('strings','games');await record('Azul');await setEntryOnly(true);
  const controls=$('detail').querySelectorAll('input').filter(node=>node.name==='slug');assert.equal(controls.length,1);assert.ok(!controls[0].disabled);
  await edit('slug','azul-entry');await click($('inspector-actions'),'Save');await record('Azul');await setEntryOnly(false);await click($('inspector-actions'),'Save');
  await $('close').fire('click');await knott.setSchema('games',original);await select('strings','games');
});
await test('invalid Entry only source leaves saved data and corrective input intact',async()=>{
  await record('Azul');const before=JSON.stringify(knott.changes());await $('source-tab').fire('click');
  const source=$('detail').querySelector('textarea');source.value=source.value.replace('entryOnly: false','entryOnly: yes');await source.fire('input');
  await click($('inspector-actions'),'Save');assert.match($('toast-message').textContent,/entryOnly must be true or false/);
  assert.equal(JSON.stringify(knott.changes()),before);assert.match(source.value,/entryOnly: yes/);assert.equal($('inspector').hidden,false);
  source.value=source.value.replace('entryOnly: yes','entryOnly: false');await source.fire('input');await click($('inspector-actions'),'Save');await $('close').fire('click');
});
await test('page detail field selection is saved through the String actions Page fields view',async()=>{
  await mode('strings');await $('page-fields').fire('click');
  const all=$('detail').querySelectorAll('label').find(label=>label.textContent==='Show all fields').querySelector('input');
  all.checked=false;await all.fire('change');for(let i=0;i<100&&!$('inspector-actions').querySelectorAll('button').some(node=>node.textContent==='Save');i++)await new Promise(resolve=>setTimeout(resolve,5));
  const detailGroups=$('detail').querySelectorAll('.field'), group=detailGroups.at(-1);
  const notes=group.querySelectorAll('label').find(label=>label.textContent==='Notes').querySelector('input');
  notes.checked=false;await notes.fire('change');await click($('inspector-actions'),'Save');
  const structure=await knott.schema('games');assert.ok(Array.isArray(structure.presentation.detail));assert.ok(!structure.presentation.detail.includes('notes'));
  await mode('knots');
});
await test('invalid page settings retain the input and disclose any earlier draft saves',async()=>{
  const notes=(await knott.get('games','azul')).notes;
  const fabric=(await knott.config()).fabric;
  await $('publishing-settings').fire('click');
  await chooseProject('homepage-string','plays');
  await edit('publish-path-games','../outside');
  await click($('project-actions'),'Save');
  assert.equal(projectOpen(),true);assert.equal($('project-state').textContent,'Unsaved');
  assert.match($('toast-message').textContent,/Earlier changes.*local drafts/);
  assert.equal($('toast').dataset.kind,'error');assert.equal($('inspector-error'),null);assert.equal($('status').textContent,'');
  assert.equal((await knott.config()).fabric.string,'plays');assert.equal((await knott.config()).fabric.theme,fabric.theme);assert.equal((await knott.config()).strings.games.publish.path,'games');
  assert.equal((await knott.get('games','azul')).notes,notes);
  const message=$('toast-message').textContent;await edit('publish-path-games','games');assert.equal($('toast').hidden,false);assert.equal($('toast-message').textContent,message);
  await click($('project-actions'),'Save');assert.equal(projectOpen(),false);assert.equal($('toast').dataset.kind,'success');
  await knott.setFabric({string:fabric.string});
});
await test('publishing refuses a different connected branch before any Git mutation',async()=>{
  const originalFetch=globalThis.fetch, calls=[];
  globalThis.fetch=async(url,options)=>{
    if(!String(url).startsWith('https://api.github.com/'))return originalFetch(url,options);
    calls.push({url,options});return {ok:true,status:200,json:async()=>({object:{sha:'a'.repeat(40)}})};
  };
  await $('project-settings').fire('click');
  const inputs=$('project-detail').querySelectorAll('input');inputs[0].value='owner/knott';inputs[1].value='other';inputs[2].value='private-session-token';
  await click($('project-actions'),'Connect repository');
  await $('commit').fire('click');
  assert.equal($('project-actions').querySelectorAll('button').find(node=>node.textContent==='Publish to GitHub').querySelector('span').dataset.icon,'cloud-arrow-up');
  await click($('project-actions'),'Publish to GitHub');
  assert.match($('toast-message').textContent,/Connect to that branch/);
  assert.ok(calls.every(call=>call.options.method==='GET'));assert.equal(calls.length,1);assert.ok(knott.changes().length);
  assert.ok(![...storage.values()].some(value=>value.includes('private-session-token')));
  await $('project-settings').fire('click');
  const reconnect=$('project-detail').querySelectorAll('input');reconnect[0].value='owner/knott';reconnect[1].value='main';reconnect[2].value='private-session-token';
  await click($('project-actions'),'Reconnect');await $('commit').fire('click');
  await knott.update('games','azul',{notes:'A draft changed after review.'});
  await click($('project-actions'),'Publish to GitHub');
  assert.match($('toast-message').textContent,/Drafts changed after this review/);
  assert.ok(calls.every(call=>call.options.method==='GET'));assert.equal(calls.length,2);
  await $('publishing-settings').fire('click');let enabled=$('project-detail').querySelectorAll('input').find(n=>n.name==='publishing-enabled');
  enabled.checked=false;await enabled.fire('change');await click($('project-actions'),'Save');await $('commit').fire('click');
  assert.equal($('project-actions').querySelectorAll('button').find(node=>node.textContent==='Commit to GitHub').querySelector('span').dataset.icon,'code-branch');
  await $('publishing-settings').fire('click');enabled=$('project-detail').querySelectorAll('input').find(n=>n.name==='publishing-enabled');
  enabled.checked=true;await enabled.fire('change');await click($('project-actions'),'Save');
  globalThis.fetch=originalFetch;
});
await test('connection indicator tracks successful connection, invalid credentials and disconnection',async()=>{
  const issueDestination=$('report-issue').href;
  await $('connection-button').fire('click');await click($('project-actions'),'Disconnect');
  assert.equal($('connection-label').textContent,'Local');assert.equal($('connection-button').dataset.connected,'false');
  const originalFetch=globalThis.fetch,calls=[];let denied=false;
  globalThis.fetch=async(url,options)=>{
    if(!String(url).startsWith('https://api.github.com/'))return originalFetch(url,options);
    calls.push({url,options});assert.equal(options.method,'GET');
    return {ok:!denied,status:denied?401:200,json:async()=>denied?{message:'Bad credentials'}:{object:{sha:'c'.repeat(40)}}};
  };
  const connect=async()=>{
    await $('connection-button').fire('click');const inputs=$('project-detail').querySelectorAll('input');
    inputs[0].value='owner/knott';inputs[1].value='main';inputs[2].value='fresh-session-token';await click($('project-actions'),'Connect repository');
  };
  try {
    await connect();assert.equal($('connection-button').dataset.connected,'true');assert.equal($('connection-label').textContent,'Connected');assert.equal($('toast').dataset.kind,'success');
    assert.equal($('report-issue').href,issueDestination);
    assert.match($('connection-status').textContent,/owner\/knott/);assert.equal($('status').textContent,'');
    await $('getting-started').fire('click');
    assert.match($('project-detail').textContent,/Repository: owner\/knott · main/);
    assert.ok(!$('project-detail').textContent.includes('fresh-session-token'));
    denied=true;await $('commit').fire('click');await click($('project-actions'),'Publish to GitHub');
    assert.equal($('connection-button').dataset.connected,'false');assert.equal($('connection-label').textContent,'Local');
    assert.equal($('toast').dataset.kind,'error');assert.match($('toast-message').textContent,/did not accept this token/);assert.equal($('status').textContent,'');
    assert.ok($('project-actions').querySelectorAll('button').some(button=>button.textContent==='Connect repository'));
    denied=false;await connect();await click($('project-actions'),'Disconnect');
    assert.equal($('connection-label').textContent,'Local');assert.equal($('connection-button').dataset.connected,'false');
    assert.equal($('report-issue').href,issueDestination);
    assert.ok(![...storage.values()].some(value=>value.includes('fresh-session-token')));assert.ok(knott.changes().length);
  } finally {globalThis.fetch=originalFetch;}
});
await test('repository credentials survive refresh, remain scoped, and Disconnect forgets both storage modes',async()=>{
  const sourceFetch=globalThis.fetch,calls=[];
  globalThis.fetch=async(url,options)=>{
    if(!String(url).startsWith('https://api.github.com/'))return sourceFetch(url,options);
    calls.push({url,options});return {ok:true,status:200,json:async()=>({object:{sha:'b'.repeat(40)}})};
  };
  try{
    await $('connection-button').fire('click');let inputs=$('project-detail').querySelectorAll('input');
    inputs[0].value='owner/persistent';inputs[1].value='main';inputs[2].value='private-persistence-test-token';
    await click($('project-actions'),'Connect repository');
    assert.ok([...sessionStorageValues.values()].some(value=>value.includes('private-persistence-test-token')));
    assert.ok(![...storage.values()].some(value=>value.includes('private-persistence-test-token')));
    assert.ok(!JSON.stringify(await knott.files()).includes('private-persistence-test-token'));
    inputs=$('project-detail').querySelectorAll('input');assert.equal(inputs[2].value,'');
    inputs.find(node=>node.name==='remember-repository').checked=true;
    await click($('project-actions'),'Reconnect');
    assert.ok([...storage.values()].some(value=>value.includes('private-persistence-test-token')));
    assert.ok(![...sessionStorageValues.values()].some(value=>value.includes('private-persistence-test-token')));
    inputs=$('project-detail').querySelectorAll('input');inputs[1].value='another-branch';const before=calls.length;
    await click($('project-actions'),'Reconnect');assert.equal(calls.length,before);assert.match($('toast-message').textContent,/Enter an access token/);
    inputs[1].value='main';inputs.find(node=>node.name==='remember-repository').checked=false;
    await click($('project-actions'),'Reconnect');
    assert.ok([...sessionStorageValues.values()].some(value=>value.includes('private-persistence-test-token')));
    assert.ok(![...storage.values()].some(value=>value.includes('private-persistence-test-token')));
    const pending=knott.changes();await click($('project-actions'),'Disconnect');
    assert.ok(![...storage.values(),...sessionStorageValues.values()].some(value=>value.includes('private-persistence-test-token')));
    assert.deepEqual(knott.changes(),pending);
  }finally{globalThis.fetch=sourceFetch;}
});
await test('startup reconnects tab/device credentials once and handles rejection, offline and connection races',()=>{
  for(const mode of ['tab','device','expired','offline','disconnect-race','replace-race']){
    const result=spawnSync(process.execPath,[new URL(import.meta.url).pathname],{encoding:'utf8',env:{...process.env,KNOTT_TEST_RECONNECT_UI:mode},timeout:15000});
    assert.equal(result.status,0,`${mode}: ${result.stderr || result.stdout}`);
  }
});
await test('Workbench and Loom retain dirty records, view state and focus; shortcuts save only the visible workspace',async()=>{
  await $('project-close').fire('click');await select('strings','games');await mode('knots');await record('Azul');
  const savedNote=(await knott.get('games','azul')).notes;
  await edit('notes','Unfinished Workbench note');
  const note=$('detail').querySelectorAll('textarea').find(node=>node.name==='notes');note.focus();
  $('search').value='Azul';await $('search').fire('input');await $('list-view').fire('click');
  const recordForm=$('detail').querySelector('form'),rows=$('records').children[0],before=confirmations.length;
  confirmAnswer=false;
  try {
    const initialMount=$('loom-view').fire('click');await Promise.resolve();await $('workbench-view').fire('click');await initialMount;
    assert.equal($('workspace').hidden,false);assert.equal($('loom-workspace').hidden,true); // Last choice wins while lazy mounting.
    await $('loom-view').fire('click');
    assert.equal($('workspace').hidden,true);assert.equal($('loom-workspace').hidden,false);
    assert.equal($('loom-view').getAttribute('aria-pressed'),'true');assert.equal(document.title,'Knott / Loom');assert.equal($('skip-workspace').href,'#loom-workspace');
    assert.ok(document.activeElement===$('loom-weave'),'Loom receives focus');assert.equal(confirmations.length,before);
    const loomRoot=$('loom-workspace').children[0],name=$('loom-workspace').querySelectorAll('input').find(node=>node.name==='name');
    name.value='Shared workspace picker';await name.fire('input');name.focus();
    assert.equal((await dispatch(windowEvents,'beforeunload')).defaultPrevented,true);
    await $('workbench-view').fire('click');
    assert.ok($('detail').querySelector('form')===recordForm,'Record form stays mounted');assert.ok($('records').children[0]===rows,'Record list stays mounted on workspace switches');
    assert.equal(note.value,'Unfinished Workbench note');assert.equal($('search').value,'Azul');assertView('list');
    assert.ok(document.activeElement===note,'Record input focus is restored');assert.equal(document.title,'Knott / Workbench');assert.equal($('skip-workspace').href,'#browser');
    await $('loom-view').fire('click');
    assert.ok($('loom-workspace').children[0]===loomRoot,'Loom stays mounted');assert.ok(document.activeElement===name,'Loom input focus is restored');
    await dispatch(documentEvents,'keydown',{key:'Escape'});
    assert.equal($('inspector').hidden,false);assert.equal($('edit-state').textContent,'Unsaved');assert.equal(confirmations.length,before);
    const save=await dispatch(documentEvents,'keydown',{key:'s',ctrlKey:true});assert.equal(save.defaultPrevented,true);
    assert.match(await knott.readFile((await knott.config()).weaves),/Shared workspace picker/);
    assert.equal((await knott.get('games','azul')).notes,savedNote);assert.equal($('edit-state').textContent,'Unsaved');
    await $('workbench-view').fire('click');await dispatch(documentEvents,'keydown',{key:'s',metaKey:true});
    assert.equal((await knott.get('games','azul')).notes,savedNote);assert.equal($('edit-state').textContent,'Draft saved');await click($('inspector-actions'),'Mark ready');assert.equal((await knott.get('games','azul')).notes,'Unfinished Workbench note');assert.equal($('inspector').hidden,true);
    assert.equal((await dispatch(windowEvents,'beforeunload')).defaultPrevented,false);
  } finally {confirmAnswer=true;}
  await $('close').fire('click');$('search').value='';await $('search').fire('input');await $('table-view').fire('click');
});
await test('dirty schema Source and Loom forms survive project dialogs, guarded settings and reset attempts',async()=>{
  await mode('strings');await record('Title');
  const help=$('detail').querySelector('textarea');help.value='Retained across workspaces.';await help.fire('input');
  await $('source-tab').fire('click');const source=$('detail').querySelector('textarea'),value=source.value;source.focus();
  const fieldRows=$('records').textContent;
  await $('loom-view').fire('click');
  const name=$('loom-workspace').querySelectorAll('input').find(node=>node.name==='name');name.value='Unfinished Loom name';await name.fire('input');name.focus();
  const before=JSON.stringify(knott.changes()),confirmCount=confirmations.length;
  confirmAnswer=false;
  try {
    await $('project-settings').fire('click');
    assert.equal(projectOpen(),true);assert.equal($('project-dialog').open,false);assert.ok($('toast').parentElement===document.body,'Page notifications remain in the body');
    assert.equal($('workspace').hidden,true);assert.equal($('loom-workspace').hidden,true);assert.equal($('settings-workspace').hidden,false);assert.ok($('detail').querySelector('textarea')===source,'Schema source stays mounted');
    await click($('project-detail'),'Discard saved drafts');
    assert.match($('toast-message').textContent,/unfinished Workbench and Loom edits/);assert.equal(JSON.stringify(knott.changes()),before);assert.equal(confirmations.length,confirmCount);
    await $('toast-close').fire('click');assert.equal($('toast').hidden,true);
    await $('project-close').fire('click');assert.ok($('toast').parentElement===document.body,'Single toast returns to body');assert.ok(document.activeElement===name,'Loom input focus is restored');
    $('settings-menu').focus();await $('settings-menu').fire('click');await $('project-close').fire('click');
    assert.ok(document.activeElement===$('project-menu').querySelector('summary'),'A closed-menu invoker returns focus to its menu button');
    name.focus();
    assert.equal(name.value,'Unfinished Loom name');assert.ok($('detail').querySelector('textarea')===source,'Schema source stays mounted');
    await $('publishing-settings').fire('click');
    await edit('publishing-branch','loom-test');
    await dispatch(documentEvents,'keydown',{key:'Escape'});assert.equal(projectOpen(),true);assert.equal($('project-state').textContent,'Unsaved');
    assert.equal((await dispatch(windowEvents,'beforeunload')).defaultPrevented,true);
    await dispatch(documentEvents,'keydown',{key:'s',ctrlKey:true});
    assert.equal((await knott.config()).publishing.branch,'loom-test');assert.equal(projectOpen(),false);
    assert.ok($('toast').parentElement===document.body,'Single toast returns to body');assert.ok(document.activeElement===name||document.activeElement===$('loom-view'),'Focus returns to the input or its workspace while it refreshes');
    assert.equal(name.value,'Unfinished Loom name');assert.equal(source.value,value);assert.equal($('edit-state').textContent,'Unsaved');
    assert.ok(!(await knott.readFile((await knott.config()).weaves)).includes('Unfinished Loom name'));
    await $('commit').fire('click');assert.equal($('project-title').textContent,'Publish changes');
    await $('project-close').fire('click');
    await $('workbench-view').fire('click');
    assert.ok($('detail').querySelector('textarea')===source,'Schema source stays mounted');assert.equal(source.value,value);assert.ok(document.activeElement===source,'Schema source focus is restored');
    assert.equal($('records').textContent,fieldRows);assert.ok($('records').querySelectorAll('button').some(node=>node.getAttribute('aria-current')==='true'&&node.textContent.startsWith('Title')));assert.equal($('source-tab').getAttribute('aria-pressed'),'true');
    await dispatch(documentEvents,'keydown',{key:'s',ctrlKey:true});
    assert.equal((await knott.schema('games')).fields.find(field=>field.name==='title').description,'Retained across workspaces.');
    assert.equal((await dispatch(windowEvents,'beforeunload')).defaultPrevented,true); // The hidden Loom form is still dirty.
  } finally {confirmAnswer=true;}
  await $('loom-view').fire('click');await $('loom-discard').fire('click');await $('workbench-view').fire('click');
  await mode('knots');await $('publishing-settings').fire('click');await edit('publishing-branch','main');await click($('project-actions'),'Save');
});
await test('a successful commit acknowledges saved drafts without replacing unfinished workspace forms',async()=>{
  await $('publishing-settings').fire('click');
  const enabled=$('project-detail').querySelectorAll('input').find(node=>node.name==='publishing-enabled');enabled.checked=false;await enabled.fire('change');await click($('project-actions'),'Save');
  await record('Azul');const savedNote=(await knott.get('games','azul')).notes;
  await edit('notes','Record text not included in this commit');const note=$('detail').querySelectorAll('textarea').find(node=>node.name==='notes');
  await $('loom-view').fire('click');const name=$('loom-workspace').querySelectorAll('input').find(node=>node.name==='name');
  name.value='Weave text not included in this commit';await name.fire('input');
  const {GitHubRepository}=await import('../core/github.js?v=0.6.0-rc.5&patch=04.14.1');
  const originalCommit=GitHubRepository.prototype.commit,originalFetch=globalThis.fetch;let committed;
  GitHubRepository.prototype.commit=async files=>{committed=structuredClone(files);return {sha:'d'.repeat(40)};};
  globalThis.fetch=async(url,options)=>String(url).startsWith('https://api.github.com/')?{ok:true,status:200,json:async()=>({object:{sha:'c'.repeat(40)}})}:originalFetch(url,options);
  try {
    await $('project-settings').fire('click');const inputs=$('project-detail').querySelectorAll('input');
    inputs[0].value='owner/knott';inputs[1].value='main';inputs[2].value='test-session-token';await click($('project-actions'),'Connect repository');await $('project-close').fire('click');
    $('commit').focus();await $('commit').fire('click');await click($('project-actions'),'Commit to GitHub');
    assert.ok(committed.length);assert.ok(!JSON.stringify(committed).includes('not included in this commit'));
    assert.equal(knott.changes().length,0);assert.equal(projectOpen(),false);assert.equal($('commit').hidden,true);
    assert.ok(document.activeElement===$('loom-view'),'A hidden Commit invoker falls back to the active workspace');
    assert.ok($('toast').parentElement===document.body);assert.equal($('toast').dataset.kind,'success');
    assert.equal($('workspace').hidden,true);assert.equal($('loom-workspace').hidden,false);
    assert.ok($('detail').querySelectorAll('textarea').includes(note),'Unfinished record input remains mounted after commit');
    assert.equal(note.value,'Record text not included in this commit');assert.equal($('edit-state').textContent,'Unsaved');
    assert.equal((await knott.get('games','azul')).notes,savedNote);
    assert.equal($('loom-workspace').querySelectorAll('input').find(node=>node.name==='name').value,'Weave text not included in this commit');
    assert.equal((await dispatch(windowEvents,'beforeunload')).defaultPrevented,true);
    await $('project-settings').fire('click');await click($('project-actions'),'Disconnect');await $('project-close').fire('click');
  } finally {GitHubRepository.prototype.commit=originalCommit;globalThis.fetch=originalFetch;}
  await $('loom-discard').fire('click');await $('workbench-view').fire('click');await $('close').fire('click');
  await $('publishing-settings').fire('click');const restored=$('project-detail').querySelectorAll('input').find(node=>node.name==='publishing-enabled');
  restored.checked=true;await restored.fire('change');await click($('project-actions'),'Save');
});
const {parse:parseYAML,stringify:stringifyYAML}=await import('../core/yaml.js');
const {GitHubRepository,GitConflictError}=await import('../core/github.js?v=0.6.0-rc.5&patch=04.14.1');
const settleUI=async()=>{for(let index=0;index<10;index++)await new Promise(resolve=>setImmediate(resolve));};
async function withRepositoryUI(overrides,action){
  const originals=Object.fromEntries(['connect','review','commit','publication'].map(name=>[name,GitHubRepository.prototype[name]]));
  const receipts={commits:[],publications:0};
  GitHubRepository.prototype.connect=async function(){this.head='e'.repeat(40);return {head:this.head};};
  GitHubRepository.prototype.publication=async function(sha){receipts.publications++;return {sha,state:'published',label:'Published',url:'https://github.com/owner/knott/actions/runs/1'};};
  GitHubRepository.prototype.commit=async function(files,message){receipts.commits.push({files:structuredClone(files),message});return {files:files.length,alreadyApplied:0,sha:'f'.repeat(40)};};
  for(const [key,value] of Object.entries(overrides))GitHubRepository.prototype[key]=value;
  try{
    await $('project-settings').fire('click');const inputs=$('project-detail').querySelectorAll('input');inputs[0].value='owner/knott';inputs[1].value='main';inputs[2].value='reconcile-ui-test-token';
    await click($('project-actions'),$('project-actions').querySelectorAll('button').some(node=>node.textContent==='Reconnect')?'Reconnect':'Connect repository');
    await $('project-close').fire('click');await action(receipts);
  }finally{
    confirmAnswer=true;await $('project-settings').fire('click');await click($('project-actions'),'Disconnect');await $('project-close').fire('click');
    for(const [name,method] of Object.entries(originals))GitHubRepository.prototype[name]=method;
  }
}
async function includeOnly(paths){
  for(const input of $('project-detail').querySelectorAll('input').filter(node=>node.name==='publish-file')){input.checked=paths.includes(input.dataset.path);await input.fire('change');}
}
async function stageWeaveName(name){
  const path=(await knott.config()).weaves,values=parseYAML(await knott.readFile(path));values[0].name=name;await knott.stageFile(path,stringifyYAML(values));await settleUI();return path;
}
const resolution=()=> $('project-detail').querySelectorAll('select').find(node=>node.name==='conflict-resolution');
const proposed=()=> $('project-detail').querySelectorAll('textarea').find(node=>node.name==='conflict-source');
async function chooseResolution(value){const control=resolution();assert.ok(control);control.value=value;await control.fire('change');}

await test('selected-file publishing ignores newer unselected drafts and preserves them locally',async()=>{
  const gamesPath=(await knott.config()).strings.games.data;
  await knott.update('games','azul',{notes:'A Games draft outside this publish.'});
  const weavePath=await stageWeaveName('Selected weave');
  await withRepositoryUI({},async receipts=>{
    await $('commit').fire('click');await includeOnly([]);
    assert.equal($('project-actions').querySelectorAll('button').find(node=>node.textContent==='Publish to GitHub').disabled,true);
    await includeOnly([weavePath]);
    await knott.update('games','azul',{notes:'A newer unselected Games draft.'});await settleUI();
    await click($('project-actions'),'Publish to GitHub');
    assert.deepEqual(receipts.commits[0].files.map(file=>file.path),[weavePath]);
    assert.ok(knott.changes().some(file=>file.path===gamesPath&&file.source.includes('A newer unselected Games draft.')));
    assert.ok(!knott.changes().some(file=>file.path===weavePath));
  });
});

await test('a conflict review applies an explicit merged draft, preserves selection/message and refreshes a clean affected form',async()=>{
  const gamesPath=(await knott.config()).strings.games.data;
  const local=await knott.get('games');local.push({id:'reconciliation-local',title:'Local addition',categories:[],available:true});
  await knott.stageFile(gamesPath,stringifyYAML(local));await settleUI();
  const remote=local.filter(record=>record.id!=='reconciliation-local').map(record=>record.id==='azul'?{...record,notes:'GitHub notes retained by the merge',entryOnly:true}:record);
  const remoteSource=stringifyYAML(remote),merged=stringifyYAML([...remote,local.at(-1)]);
  const weavePath=await stageWeaveName('Saved counter before conflict');
  await record('Azul');const oldNotes=$('detail').querySelectorAll('textarea').find(node=>node.name==='notes');
  await $('loom-view').fire('click');const unfinished=$('loom-workspace').querySelectorAll('input').find(node=>node.name==='name');unfinished.value='Unfinished unrelated weave';await unfinished.fire('input');
  let attempts=0;
  await withRepositoryUI({commit:async function(files,message){
    attempts++;
    if(attempts===1)throw new GitConflictError('Games changed in GitHub.',{head:'e'.repeat(40),files:files.map(file=>({...file,remoteSource:file.path===gamesPath?remoteSource:file.base,status:file.path===gamesPath?'conflict':'ready'}))});
    return {files:files.length,alreadyApplied:0,sha:'f'.repeat(40)};
  }},async()=>{
    await $('commit').fire('click');await includeOnly([gamesPath,weavePath]);
    await edit('commit-message','Publish the reviewed game data');
    await click($('project-actions'),'Publish to GitHub');
    assert.equal($('project-title').textContent,'Review GitHub changes');
    assert.equal($('project-actions').querySelectorAll('button').find(node=>node.textContent==='Apply resolutions').disabled,true);
    const before=knott.changes();await chooseResolution('draft');proposed().value=merged;await proposed().fire('input');
    assert.deepEqual(knott.changes(),before);await click($('project-actions'),'Apply resolutions');await settleUI();
    assert.equal(attempts,1);assert.equal($('project-title').textContent,'Publish changes');
    assert.equal($('project-detail').querySelectorAll('input').find(node=>node.name==='commit-message').value,'Publish the reviewed game data');
    assert.deepEqual($('project-detail').querySelectorAll('input').filter(node=>node.name==='publish-file'&&node.checked).map(node=>node.dataset.path).sort(),[gamesPath,weavePath].sort());
    const reconciled=knott.changes().find(file=>file.path===gamesPath);assert.equal(reconciled.base,remoteSource);
    assert.equal((await knott.get('games','azul')).entryOnly,true);assert.ok(await knott.get('games','reconciliation-local'));
    const refreshedNotes=$('detail').querySelectorAll('textarea').find(node=>node.name==='notes');assert.notEqual(refreshedNotes,oldNotes);assert.equal(refreshedNotes.value,'GitHub notes retained by the merge');
    assert.equal(unfinished.value,'Unfinished unrelated weave');assert.ok($('loom-workspace').contains(unfinished));
    await click($('project-actions'),'Publish to GitHub');assert.equal(attempts,2);
    assert.equal(unfinished.value,'Unfinished unrelated weave');assert.ok(!knott.changes().some(file=>[gamesPath,weavePath].includes(file.path)));
  });
  await $('loom-discard').fire('click');await $('workbench-view').fire('click');await $('close').fire('click');
});

await test('Use GitHub guards an affected unfinished form and then clears only that file draft',async()=>{
  const gamesPath=(await knott.config()).strings.games.data;
  await knott.update('games','azul',{notes:'Local version before choosing GitHub'});const weavePath=await stageWeaveName('Weave draft retained after GitHub choice');
  const remote=(await knott.get('games')).map(record=>record.id==='azul'?{...record,notes:'Accepted GitHub note'}:record),remoteSource=stringifyYAML(remote);
  await record('Azul');await edit('notes','Unfinished affected record');const note=$('detail').querySelectorAll('textarea').find(node=>node.name==='notes');
  await withRepositoryUI({review:async files=>({head:'e'.repeat(40),files:files.map(file=>({...file,remoteSource,status:'conflict'}))})},async()=>{
    await $('commit').fire('click');await includeOnly([gamesPath]);await click($('project-actions'),'Check GitHub');await chooseResolution('github');
    assert.equal(proposed().readOnly,true);assert.equal(proposed().value,remoteSource);
    await click($('project-actions'),'Apply resolutions');assert.match($('toast-message').textContent,/unfinished Workbench form/);
    assert.ok($('detail').contains(note));assert.equal(note.value,'Unfinished affected record');assert.ok(knott.changes().some(file=>file.path===gamesPath));
    await $('project-close').fire('click');await $('close').fire('click');await record('Azul');
    await $('commit').fire('click');await includeOnly([gamesPath]);await click($('project-actions'),'Check GitHub');await chooseResolution('github');await click($('project-actions'),'Apply resolutions');await settleUI();
    assert.ok(!knott.changes().some(file=>file.path===gamesPath));assert.ok(knott.changes().some(file=>file.path===weavePath));
    assert.equal((await knott.get('games','azul')).notes,'Accepted GitHub note');assert.equal($('detail').querySelectorAll('textarea').find(node=>node.name==='notes').value,'Accepted GitHub note');
    assert.equal($('project-actions').querySelectorAll('button').find(node=>node.textContent==='Publish to GitHub').disabled,true);
  });
  await $('close').fire('click');
});

await test('missing remote files cannot be accepted implicitly and invalid proposed YAML preserves drafts',async()=>{
  const gamesPath=(await knott.config()).strings.games.data;await knott.update('games','azul',{notes:'Explicitly restoring a deleted file'});
  await withRepositoryUI({review:async files=>({head:'e'.repeat(40),files:files.map(file=>({...file,remoteSource:null,status:'conflict'}))})},async()=>{
    await $('commit').fire('click');await includeOnly([gamesPath]);await click($('project-actions'),'Check GitHub');
    assert.equal(resolution().children.find(node=>node.value==='github').disabled,true);
    await chooseResolution('github');assert.equal(resolution().value,'');
    await chooseResolution('draft');const valid=proposed().value,before=knott.changes();proposed().value='[unclosed';await proposed().fire('input');
    await click($('project-actions'),'Apply resolutions');assert.equal($('project-title').textContent,'Review GitHub changes');assert.deepEqual(knott.changes(),before);
    assert.equal(proposed().value,'[unclosed');assert.equal($('toast').dataset.kind,'error');
    proposed().value=valid;await proposed().fire('input');await click($('project-actions'),'Apply resolutions');
    assert.equal(knott.changes().find(file=>file.path===gamesPath).base,null);
  });
});

await test('already-applied selected files are acknowledged without starting publication',async()=>{
  const path=await stageWeaveName('Already in GitHub');
  await withRepositoryUI({commit:async files=>({files:0,alreadyApplied:files.length,sha:'e'.repeat(40)})},async receipts=>{
    await $('commit').fire('click');await includeOnly([path]);await click($('project-actions'),'Publish to GitHub');
    assert.ok(!knott.changes().some(file=>file.path===path));assert.equal(receipts.publications,0);
    assert.match($('toast-message').textContent,/already match GitHub/);
  });
});

await test('string removal reports inbound references in one toast and keeps the selected string',async()=>{
  await $('project-close').fire('click');
  await select('strings','games');const before=JSON.stringify(knott.changes());
  await $('remove-string').fire('click');
  assert.equal($('strings').value,'games');assert.ok((await knott.config()).strings.games);assert.equal(JSON.stringify(knott.changes()),before);
  assert.equal($('toast').dataset.kind,'error');assert.match($('toast-message').textContent,/reference/i);assert.equal($('status').textContent,'');
  assert.match(confirmations.at(-1),/workbench and site configuration/);assert.match(confirmations.at(-1),/YAML files will remain in Git/);
  const message=$('toast-message').textContent;await $('toast-close').fire('click');assert.equal($('toast').hidden,true);assert.equal($('inspector-error'),null);
  assert.ok(message.length);
});
await test('removing an unreferenced string retains saved YAML drafts and selects a remaining collection',async()=>{
  await select('strings','design-notes');const definition=(await knott.config()).strings['design-notes'];
  const source=await knott.readFile(definition.data),schemaSource=await knott.readFile(definition.schema);
  confirmAnswer=false;await $('remove-string').fire('click');assert.ok((await knott.config()).strings['design-notes']);confirmAnswer=true;
  await $('remove-string').fire('click');assert.equal((await knott.config()).strings['design-notes'],undefined);
  assert.equal(await knott.readFile(definition.data),source);assert.equal(await knott.readFile(definition.schema),schemaSource);
  assert.equal($('strings').value,'games');assert.equal($('toast').dataset.kind,'success');assert.ok(!$('strings').children.some(option=>option.value==='design-notes'));
});
await test('removing the final string leaves a usable New string action',async()=>{
  await select('strings','plays');await $('remove-string').fire('click');assert.equal((await knott.config()).strings.plays,undefined);
  await knott.stageFile((await knott.config()).weaves,'[]\n');
  await $('remove-string').fire('click');assert.deepEqual(Object.keys((await knott.config()).strings),[]);
  assert.equal($('strings').disabled,true);assert.equal($('bench-knots').disabled,true);assert.equal($('bench-fields').disabled,true);assert.equal($('columns').disabled,true);assert.equal($('remove-string').disabled,true);
  assert.ok($('records').textContent.includes('No strings'));assert.ok($('records').querySelectorAll('button').some(button=>button.textContent==='New string'));
});
await test('publishing settings save in an empty project without writing an invalid homepage',async()=>{
  assert.deepEqual(Object.keys((await knott.config()).strings),[]);await $('publishing-settings').fire('click');
  const choices=$('project-detail').querySelectorAll('select');assert.equal(choices.length,1);assert.equal(choices[0].disabled,true);
  await edit('publishing-branch','release');
  await click($('project-actions'),'Save');assert.equal(projectOpen(),false);assert.equal($('toast').dataset.kind,'success');
  await $('appearance').fire('click');
  const theme=$('project-detail').querySelectorAll('select').find(node=>node.name==='website-theme');
  theme.value='editorial';await theme.fire('change');await click($('project-actions'),'Save');
  const config=await knott.config();assert.equal(config.fabric.theme,'editorial');assert.equal(config.publishing.branch,'release');assert.equal(config.fabric.string,undefined);
});
await test('an empty project can create a fresh string after saving settings',async()=>{
  await click($('records'),'New string');
  const inputs=$('detail').querySelectorAll('input');inputs[0].value='Recipes';await inputs[0].fire('input');await click($('inspector-actions'),'Create string');
  assert.equal($('strings').value,'recipes');assert.equal($('strings').disabled,false);assert.equal($('bench-fields').attributes['aria-pressed'],'true');assert.ok((await knott.config()).strings.recipes);
});

await test('Configuration opens existing theme source, retains unsaved edits, validates and saves through drafts',async()=>{
  const path='fabric/themes/editorial/settings.js', original='export const settings = {title: "Original"};\n';
  fixtureOverrides.set(path,original);
  await $('configuration').fire('click');
  assert.equal($('project-title').textContent,'Configuration');
  await click($('project-detail'),'editorial/settings.js');
  const source=$('configuration-source'); assert.equal(source.value,original);
  const detail=$('project-detail'), gutter=detail.querySelector('.configuration-gutter'), highlight=detail.querySelector('.configuration-highlight');
  const mirror=detail.querySelector('.configuration-highlight-window'), gutterWindow=detail.querySelector('.configuration-gutter-window');
  assert.match(highlight.innerHTML,/syntax-keyword/); assert.match(highlight.innerHTML,/syntax-string/);
  source.value=Array.from({length:80},(_,i)=>`// line ${i+1}`).join('\n');
  source.clientWidth=320; source.clientHeight=210; source.scrollLeft=35; source.scrollTop=630;
  await source.fire('input'); await source.fire('scroll');
  assert.equal(gutter.textContent.split('\n').length,80);
  assert.equal(gutter.style.transform,'translateY(-630px)');
  assert.equal(highlight.style.transform,'translate(-35px, -630px)');
  assert.equal(mirror.style.width,'320px'); assert.equal(gutterWindow.style.height,'210px');
  assert.equal(mirror.style.height,'210px');
  source.scrollLeft=0; source.scrollTop=0; await source.fire('scroll');
  assert.equal(gutter.style.transform,'translateY(0px)');

  source.value='export const =';await source.fire('input');
  await click($('project-actions'),'Save');assert.equal($('toast').dataset.kind,'error');assert.equal(source.value,'export const =');
  confirmAnswer=false;await $('project-close').fire('click');assert.equal(projectOpen(),true);confirmAnswer=true;
  const edited='// Preserve comments\nexport const settings = {title: "New"};\n';source.value=edited;await source.fire('input');
  await click($('project-actions'),'Save');assert.equal(projectOpen(),false);assert.equal(await knott.readFile(path),edited);assert.ok(knott.changes().some(file=>file.path===path));
});

await test('sorting headings cycle, preserve stored data, and remember each String independently',async()=>{
  await knott.resetDrafts();await mode('knots');await select('strings','games');await $('table-view').fire('click');
  const original=await knott.get('games'), before=JSON.stringify(knott.changes());
  const labels=()=>$('records').querySelector('tbody').querySelectorAll('button').map(node=>node.textContent);
  const heading=key=>$('records').querySelectorAll('.sort-heading').find(node=>node.dataset.sortKey===key);
  const direction=key=>heading(key).parent.getAttribute('aria-sort');
  assert.deepEqual(labels(),original.map(item=>item.title));
  await heading('min_players').fire('click');assert.equal(direction('min_players'),'ascending');assert.deepEqual(labels().slice(0,2),['Wingspan','Cascadia']);
  await heading('min_players').fire('click');assert.equal(direction('min_players'),'descending');assert.deepEqual(labels().slice(-2),['Wingspan','Cascadia']);
  await select('strings','plays');assert.equal(direction('date'),'none');await heading('date').fire('click');assert.equal(direction('date'),'ascending');
  await select('strings','games');assert.equal(direction('min_players'),'descending');
  await heading('min_players').fire('click');assert.equal(direction('min_players'),'none');assert.deepEqual(labels(),original.map(item=>item.title));
  assert.deepEqual(await knott.get('games'),original);assert.equal(JSON.stringify(knott.changes()),before);
  await select('strings','plays');await heading('date').fire('click');await heading('date').fire('click');await select('strings','games');
});
await test('Columns previews fixed selection without leaving Knots or modifying website field selection',async()=>{
  await select('strings','games');const original=await knott.schema('games');
  const headers=()=>$('records').querySelectorAll('th').map(node=>node.textContent);
  await $('columns').fire('click');assert.equal($('bench-knots').getAttribute('aria-pressed'),'true');
  const notes=$('detail').querySelectorAll('label').find(node=>node.textContent==='Notes').querySelector('input');notes.checked=false;await notes.fire('change');
  assert.ok(!headers().includes('Notes'));assert.deepEqual(await knott.schema('games'),original);
  await click($('inspector-actions'),'Save');await $('close').fire('click');assert.ok(!headers().includes('Notes'));
  await record('Azul');assert.ok(!headers().includes('Notes'));await $('close').fire('click');
  const next=await knott.schema('games');assert.deepEqual(next.presentation.secondary,original.presentation.secondary);assert.deepEqual(next.presentation.detail,original.presentation.detail);
  assert.ok(Array.isArray(next.presentation.columns));
  await $('columns').fire('click');const automatic=$('detail').querySelectorAll('label').find(node=>node.textContent==='Automatic columns').querySelector('input');automatic.checked=true;await automatic.fire('change');await click($('inspector-actions'),'Save');await $('close').fire('click');assert.ok(headers().includes('Notes'));
});
await test('Order supports keyboard buttons and drag, retains unsaved changes and saves only schema order',async()=>{
  await select('strings','games');const original=await knott.schema('games'), records=await knott.get('games');
  await mode('strings');await $('field-order').fire('click');
  const rows=()=>$('detail').querySelectorAll('.field-order-row');
  const keyOrder=()=>rows().map(row=>row.dataset.field);
  assert.deepEqual(keyOrder(),original.fields.map(field=>field.name));
  const arrow=rows()[3].querySelectorAll('button')[0];await arrow.fire('click');assert.equal(keyOrder()[2],'categories');
  const dragged=rows().find(row=>row.dataset.field==='notes'), target=rows()[1];await dragged.fire('dragstart',{dataTransfer:{setData(){}}});await target.fire('dragover');await target.fire('drop');assert.equal(keyOrder()[1],'notes');
  assert.deepEqual(await knott.schema('games'),original);
  await click($('detail'),'Reset order');assert.deepEqual(keyOrder(),original.fields.map(field=>field.name));
  await rows()[3].querySelectorAll('button')[0].fire('click');const expected=keyOrder();await click($('inspector-actions'),'Save');
  assert.deepEqual((await knott.schema('games')).fields.map(field=>field.name),expected);assert.deepEqual(await knott.get('games'),records);
  await $('close').fire('click');const fieldHeader=$('records').querySelectorAll('.sort-heading').find(node=>node.dataset.sortKey==='name');await fieldHeader.fire('click');
  await record('Categories');assert.equal($('inspector-title').textContent,'Categories');await $('close').fire('click');
  await mode('knots');await record('Azul');const form=$('detail').querySelector('form');assert.ok(form.querySelectorAll('input,textarea,select').findIndex(node=>node.name==='categories')<form.querySelectorAll('input,textarea,select').findIndex(node=>node.name==='max_players'));await $('close').fire('click');
});

test('published project login gates both Workbench and Loom, then signs out',()=>{
  const result=spawnSync(process.execPath,[new URL(import.meta.url).pathname],{encoding:'utf8',env:{...process.env,KNOTT_TEST_ACCESS_UI:'1'},timeout:15000});
  assert.equal(result.status,0,result.stderr||result.stdout);
});

await test('grouped settings navigation retains the workspace and guards unsaved changes',async()=>{
  await $('project-close').fire('click');confirmAnswer=true;
  await $('publishing-menu').fire('click');
  assert.equal($('project-title').textContent,'Repository');assert.equal($('publishing-tabs').hidden,false);assert.equal($('settings-tabs').hidden,false);
  assert.equal($('project-settings').getAttribute('aria-pressed'),'true');
  await $('publishing-settings').fire('click');assert.equal($('publishing-settings').getAttribute('aria-pressed'),'true');
  await edit('publishing-branch','unsaved-tab-test');confirmAnswer=false;
  await $('project-settings').fire('click');assert.equal($('publishing-settings').getAttribute('aria-pressed'),'true');assert.equal($('project-state').textContent,'Unsaved');
  confirmAnswer=true;await $('project-settings').fire('click');assert.equal($('project-settings').getAttribute('aria-pressed'),'true');
  await $('project-close').fire('click');await $('settings-menu').fire('click');assert.equal($('settings-tabs').hidden,false);assert.equal($('publishing-tabs').hidden,false);
  await $('configuration').fire('click');assert.equal($('configuration').getAttribute('aria-pressed'),'true');assert.equal($('project-title').textContent,'Configuration');await $('project-close').fire('click');
});

await test('mobile search retains the query when closed; inspector width preference is independent of record data',async()=>{
  await knott.resetDrafts();await mode('knots');await select('strings','games');await $('table-view').fire('click');
  await $('mobile-search').fire('click');assert.equal($('mobile-search').getAttribute('aria-expanded'),'true');assert.equal(document.activeElement,$('search'));
  $('search').value='Azul';await $('search').fire('input');assert.ok($('records').textContent.includes('Azul'));assert.ok(!$('records').textContent.includes('Wingspan'));
  await $('mobile-search').fire('click');assert.equal($('mobile-search').getAttribute('aria-expanded'),'false');assert.equal($('search').value,'Azul');assert.ok($('mobile-search').className.includes('has-query'));
  $('search').value='';await $('search').fire('input');assert.ok(!$('mobile-search').className.includes('has-query'));
  await record('Azul');const data=await knott.get('games');await $('inspector-width').fire('click');assert.equal($('inspector-width').getAttribute('aria-pressed'),'true');assert.ok($('workspace').className.includes('wide-inspector'));assert.equal($('inspector-width-icon').dataset.icon,'square-arrow-right-enter');
  await $('inspector-width').fire('click');assert.equal($('inspector-width').getAttribute('aria-pressed'),'false');assert.equal($('inspector-width-icon').dataset.icon,'square-arrow-left-enter');assert.deepEqual(await knott.get('games'),data);await $('close').fire('click');
});

await test('List order can be configured in Fields and Markdown controls preserve the edited record',async()=>{
  await knott.resetDrafts();await mode('knots');await select('strings','games');
  const old=await knott.get('games');await mode('strings');await record('Categories');
  const control=$('detail').querySelectorAll('select').find(node=>node.querySelectorAll('option').some(option=>option.value==='alphabetical'));assert.ok(control);
  control.value='alphabetical';await control.fire('change');await click($('inspector-actions'),'Save');
  assert.equal((await knott.schema('games')).fields.find(field=>field.name==='categories').order,'alphabetical');assert.deepEqual(await knott.get('games'),old);
  await $('close').fire('click');await mode('knots');const next=await knott.schema('games');next.fields.find(field=>field.name==='notes').type='markdown';await knott.setSchema('games',next);
  await select('strings','plays');await select('strings','games');await record('Azul');
  const textarea=$('detail').querySelectorAll('textarea').find(node=>node.name==='notes');assert.ok(textarea);
  textarea.value='Played today';textarea.selectionStart=0;textarea.selectionEnd=6;
  textarea.setSelectionRange=(start,end)=>{textarea.selectionStart=start;textarea.selectionEnd=end;};textarea.setRangeText=(value,start,end)=>{textarea.value=textarea.value.slice(0,start)+value+textarea.value.slice(end);};
  const bold=$('detail').querySelector('.markdown-bold');assert.ok(bold);await bold.fire('click');assert.equal(textarea.value,'**Played** today');
  const preview=$('detail').querySelector('.markdown-preview-toggle');await preview.fire('click');assert.equal(textarea.hidden,true);assert.match($('detail').querySelector('.markdown-preview').innerHTML,/<strong>Played<\/strong>/);await preview.fire('click');assert.equal(textarea.hidden,false);
  await edit('categories','Strategy\nAbstract');await click($('inspector-actions'),'Save');const saved=(await knott.get('games')).find(k=>k.id==='azul');assert.deepEqual(saved.categories,['Abstract','Strategy']);assert.equal(saved.notes,'**Played** today');await $('close').fire('click');
});

await test('control icons and menu order remain consistent across compact and desktop Workbench',async()=>{
  assert.match(page,/id="project-menu"[\s\S]*?data-icon="menu"/);
  assert.ok(page.indexOf('id="bench-fields"')<page.indexOf('id="string-menu"'));
  assert.match(page,/id="string-menu"[\s\S]*?data-icon="line-squiggle"/);
  assert.ok(page.indexOf('id="record-menu"')<page.indexOf('id="inspector-width"'));
  assert.ok(page.indexOf('id="inspector-width"')<page.indexOf('id="close"'));
  assert.match(page,/id="project-sign-out"[^>]*class="destructive"/);
  assert.match(page,/id="close"[^>]*class="destructive icon-button quiet"/);
  const css=await readFile(new URL('../workbench/styles/workbench.css',import.meta.url),'utf8');
  const ui=await readFile(new URL('../workbench/styles/ui.css',import.meta.url),'utf8');
  assert.match(ui,/\.quiet\s*\{[^}]*border-color:var\(--border\)/);assert.match(ui,/\.menu>summary\.icon-button[^}]*border-color:transparent/);
  assert.match(ui,/--destructive-text/);
  assert.doesNotMatch(css,/inspector-width-icon\[data-icon=expand\]/);
  for(const glyph of ['menu','line-squiggle','square-arrow-left-enter','square-arrow-right-enter']) {
    const icon=await readFile(new URL(`../workbench/icons/${glyph}.svg`,import.meta.url),'utf8');
    assert.match(icon,/<svg[^>]*viewBox="0 0 24 24"/);
  }
  const loomCSS=await readFile(new URL('../workbench/styles/loom.css',import.meta.url),'utf8');
  assert.match(loomCSS,/\.loom-toolbar \{ flex:none; min-width:0;/);
  assert.match(loomCSS,/\.loom-selector>select \{[^}]*width:100%; max-width:none; min-width:0;/);
  assert.match(loomCSS,/\.loom-toolbar-leading \{ display:contents; \}/);
  assert.match(loomCSS,/\.loom-region-switch \{ grid-column:1\/4; grid-row:1;/);
  assert.match(loomCSS,/\.loom-toolbar-actions \{ grid-column:4\/-1; grid-row:1;/);
  assert.match(loomCSS,/\.loom-selector \{ grid-column:1\/5; grid-row:2;/);
  assert.match(loomCSS,/#loom-new \{ grid-column:5; grid-row:2;/);
  assert.match(css,/\.settings-mobile-navigation \{ display:block; \}/);
  assert.match(css,/\.settings-section-list \{ display:none; \}/);
  const sectionOptions=[...page.match(/<select id="settings-section-select"[\s\S]*?<\/select>/)[0].matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(sectionOptions,['experience','preferences','accessibility','local-lock','appearance','content','connections','regions','mappings','advanced','repository','storage','publishing','configuration','drafts','updates']);
});

await test('inspector view switch persists in footer without losing edits or bypassing source validation',async()=>{
  assert.match(page,/id="string-menu"[\s\S]*?class="string-actions-label">String Actions<\/span>/);
  const svg=await readFile(new URL('../workbench/icons/line-squiggle.svg',import.meta.url),'utf8');
  assert.match(svg,/d="M7 3\.5c5-2 7 2\.5 3 4C1\.5 10 2 15 5 16c5 2 9-10 14-7s\.5 13\.5-4 12c-5-2\.5\.5-11 6-2"/);
  const rail=$('inspector-tabs').parentElement;
  assert.ok(rail.className.includes('inspector-rail'));
  assert.equal($('inspector-actions').parentElement,rail);
  assert.equal($('edit-state').parentElement,rail);
  assert.deepEqual(rail.children.map(node=>node.id),['inspector-tabs','edit-state','inspector-actions']);
  await mode('knots');await select('strings','games');await record('Azul');
  const before=JSON.stringify(knott.changes());
  await edit('notes','Draft retained through the footer switch');
  assert.equal($('inspector-tabs').hidden,false);
  assert.equal($('form-tab').getAttribute('aria-pressed'),'true');
  await $('source-tab').fire('click');
  assert.equal($('source-tab').getAttribute('aria-pressed'),'true');
  assert.equal($('form-tab').getAttribute('aria-pressed'),'false');
  const source=$('detail').querySelector('textarea'),valid=source.value;
  assert.match(valid,/Draft retained through the footer switch/);
  source.value='[';await source.fire('input');await $('form-tab').fire('click');
  assert.equal($('source-tab').getAttribute('aria-pressed'),'true');
  assert.equal($('detail').querySelector('textarea').value,'[');
  source.value=valid;await source.fire('input');await $('form-tab').fire('click');
  assert.equal($('form-tab').getAttribute('aria-pressed'),'true');
  assert.equal($('detail').querySelectorAll('textarea').find(node=>node.name==='notes').value,'Draft retained through the footer switch');
  assert.equal($('edit-state').textContent,'Unsaved');
  assert.equal(JSON.stringify(knott.changes()),before);
  await $('close').fire('click');
  await $('new-string').fire('click');
  assert.equal($('inspector-tabs').hidden,true);
  assert.ok($('inspector-actions').querySelectorAll('button').some(node=>node.textContent==='Create string'));
  await $('close').fire('click');
  const css=await readFile(new URL('../workbench/styles/workbench.css',import.meta.url),'utf8');
  const ui=await readFile(new URL('../workbench/styles/ui.css',import.meta.url),'utf8');
  assert.match(ui,/\.bench-switch,\.editor-view-switch,\.ui-view-switch \{[^}]*border:1px solid var\(--border\)/);
  assert.match(css,/\.inspector-foot\.inspector-rail \{ flex:none; flex-wrap:nowrap; \}/);
  assert.match(css,/#inspector \.inspector-head \{ display:flex; flex-wrap:nowrap;/);
  assert.match(css,/#string-menu>summary>span:not\(\.icon\) \{ display:none; \}/);
});

await test('fixed-column selection and inspector tabs preserve mounted rows; searches and draft edits invalidate them',async()=>{
  await knott.resetDrafts();await mode('knots');await select('strings','games');await $('table-view').fire('click');
  const original=await knott.schema('games');
  await knott.setSchema('games',{...original,presentation:{...original.presentation,columns:['notes']}});
  await select('strings','plays');await select('strings','games');
  const root=$('records').querySelector('.table-wrap');
  const azul=root.querySelectorAll('button').find(node=>node.textContent==='Azul');
  const wingspan=root.querySelectorAll('button').find(node=>node.textContent==='Wingspan');
  await record('Azul');assert.equal($('records').querySelector('.table-wrap'),root);assert.equal(azul.getAttribute('aria-current'),'true');
  await record('Wingspan');assert.equal($('records').querySelector('.table-wrap'),root);assert.equal(azul.getAttribute('aria-current'),null);assert.equal(wingspan.getAttribute('aria-current'),'true');
  await $('source-tab').fire('click');await $('form-tab').fire('click');assert.equal($('records').querySelector('.table-wrap'),root);
  await $('close').fire('click');assert.equal($('records').querySelector('.table-wrap'),root);assert.equal(wingspan.getAttribute('aria-current'),null);
  $('search').value='azul';await $('search').fire('input');assert.notEqual($('records').querySelector('.table-wrap'),root);assert.ok(!$('records').textContent.includes('Wingspan'));
  $('search').value='';await $('search').fire('input');await record('Azul');await edit('notes','Unique cached-search revision');await click($('inspector-actions'),'Save');await $('close').fire('click');
  $('search').value='unique cached-search revision';await $('search').fire('input');assert.ok($('records').textContent.includes('Azul'));assert.ok(!$('records').textContent.includes('Wingspan'));
  $('search').value='';await $('search').fire('input');await knott.resetDrafts();await select('strings','plays');await select('strings','games');
});

await test('hidden Workbench retains rows until activation and skips unrelated collection refreshes',async()=>{
  await $('project-close').fire('click');await $('workbench-view').fire('click');await $('close').fire('click');await select('strings','games');await mode('knots');
  $('search').value='';await $('search').fire('input');await $('table-view').fire('click');await settleUI();
  const rows=$('records').children[0];
  await $('loom-view').fire('click');
  const previous=await knott.get('games','azul');
  await knott.update('games','azul',{title:'Azul deferred continuity'});await settleUI();
  assert.equal($('records').children[0],rows);assert.doesNotMatch($('records').textContent,/Azul deferred continuity/);
  await $('workbench-view').fire('click');await settleUI();
  assert.match($('records').textContent,/Azul deferred continuity/);assert.notEqual($('records').children[0],rows);
  const updated=$('records').children[0];await knott.refresh('plays');await settleUI();assert.equal($('records').children[0],updated);
  await $('loom-view').fire('click');await $('workbench-view').fire('click');assert.equal($('records').children[0],updated);
  await knott.update('games','azul',{title:previous.title});await settleUI();
});

await test('idle module preload performs no project reads; first Loom switch displays before delayed data and last choice wins',()=>{
  const result=spawnSync(process.execPath,[new URL(import.meta.url).pathname],{encoding:'utf8',env:{...process.env,KNOTT_TEST_CONTINUITY_UI:'1'},timeout:15000});
  assert.equal(result.status,0,result.stderr||result.stdout);
});

await test('project-wide publishing controls remain current while Workbench data refresh is deferred',async()=>{
  await $('loom-view').fire('click');const before=$('records').children[0];const settings=(await knott.config()).publishing;
  await knott.setPublishing({...settings,enabled:!settings.enabled});await settleUI();
  assert.equal($('commit-label').textContent,settings.enabled?'Commit':'Publish');assert.equal($('records').children[0],before);
  await knott.setPublishing(settings);await settleUI();await $('workbench-view').fire('click');
  assert.equal($('commit-label').textContent,settings.enabled?'Publish':'Commit');
});

await test('Appearance stages contract settings and compatible Field mappings together, without changing legacy source',async()=>{
 const id='contract-theme';await mockTheme(id);
 const path=`fabric/themes/${id}/theme.yaml`, legacyPath=`fabric/themes/${id}/settings.js`;
 const contract={format:1,name:'Contract theme',chrome:[{id:'workbench',label:'Workbench link',kind:'link',defaultLabel:'Workbench'}],settings:[{key:'title',label:'Site title',type:'text',default:'Default',legacy:'title',group:'appearance'},{key:'count',label:'Recent plays',type:'number',min:1,integer:true,default:5},{key:'games',label:'Collection',type:'string',default:'games',group:'content'},{key:'picker',label:'Picker',type:'text',default:'',weaveType:'randomiser',weaveSourceSetting:'games',group:'connections'}],roles:[{key:'players',label:'Player maximum',source:'games',types:['number'],default:'max_players'}]};
 const legacy="export const settings = {title:'Legacy title'};";
 fixtureOverrides.set(path,stringify(contract));fixtureOverrides.set(legacyPath,legacy);
 try{
  await $('appearance').fire('click');await edit('theme-folder',id);await $('theme-add').fire('click');
  for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(projectField('theme-setting-title').value,'Legacy title');
  const sections=$('project-detail').querySelectorAll('.settings-form-section');const section=key=>sections.find(p=>p.dataset.settingsSection===key);assert.ok(section('appearance').contains(projectField('theme-chrome-workbench-label')));assert.ok(section('appearance').contains(projectField('theme-setting-title')));assert.ok(section('advanced').contains(projectField('theme-setting-count')));assert.ok(section('mappings').contains(projectField('theme-role-players')));assert.equal(section('connections').hidden,true);await $('settings-connections').fire('click');assert.equal(section('connections').hidden,false);assert.equal(section('appearance').hidden,true);const picker=projectField('theme-setting-picker');assert.equal(picker.tagName,'SELECT');assert.ok(picker.children.some(o=>o.value==='available-game-picker'));assert.ok(!picker.children.some(o=>o.value==='record-a-play'));
  const roles=projectField('theme-role-players');assert.ok(roles.children.some(o=>o.value==='min_players'));assert.ok(!roles.children.some(o=>o.value==='title'));
  await edit('theme-setting-title','Project title');await edit('theme-setting-count','8');await chooseProject('theme-role-players','min_players');await edit('theme-chrome-workbench-label','Workspace');const workbenchVisible=projectField('theme-chrome-workbench-visible');workbenchVisible.checked=false;workbenchVisible.onchange();assert.equal(knott.changes().length,0);
  await click($('project-actions'),'Save');assert.equal(projectOpen(),false);assert.deepEqual((await knott.config()).fabric.themeSettings[id],{settings:{title:'Project title',count:8},roles:{players:'min_players'},chrome:{workbench:{label:'Workspace',visible:false}}});assert.deepEqual(knott.changes().map(x=>x.path),['knott.yaml']);assert.equal(await knott.readFile(legacyPath),legacy);
  await $('appearance').fire('click');for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(projectField('theme-setting-title').value,'Project title');
  const titleWrapper=projectField('theme-setting-title').parentElement;const titleReset=titleWrapper.querySelectorAll('button').find(b=>b.textContent==='Use theme value'&&!b.hidden);assert.ok(titleReset);await titleReset.fire('click');assert.equal(projectField('theme-setting-title').value,'Legacy title');await click($('project-actions'),'Save');assert.equal((await knott.config()).fabric.themeSettings[id].settings.title,undefined);
 }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await knott.resetDrafts();clearMockTheme(id);fixtureOverrides.delete(path);fixtureOverrides.delete(legacyPath);}
});

await test('legacy themes without a contract still expose common site identity and link controls',async()=>{
 const id='legacy-chrome-theme';await mockTheme(id);
 try{
  await $('appearance').fire('click');await edit('theme-folder',id);await $('theme-add').fire('click');for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));
  const panel=$('project-detail').querySelectorAll('.settings-form-section').find(p=>p.dataset.settingsSection==='appearance');assert.ok(panel&&!panel.hidden);assert.ok(projectField('theme-chrome-workbench-label'));
  await edit('theme-chrome-workbench-label','Workspace');await click($('project-actions'),'Save');
  assert.deepEqual((await knott.config()).fabric.themeSettings[id].chrome,{workbench:{label:'Workspace'}});
 }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await knott.resetDrafts();clearMockTheme(id);}
});

await test('named website layouts are optional, saved per theme in the Page fields inspector',async()=>{
 const path='fabric/themes/index/theme.yaml';fixtureOverrides.set(path,stringify({format:1,name:'Index',layouts:{collection:[{id:'gallery',label:'Gallery',template:'layouts/gallery.html'}],knot:[{id:'article',label:'Article',template:'layouts/article.html'}]}}));
 try{
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await mode('strings');await $('page-fields').fire('click');await settleUI();
  const find=name=>$('detail').querySelectorAll('select').find(n=>n.name===name);const collection=find('page-layout-collection'),knot=find('page-layout-knot');assert.ok(collection&&knot,$('detail').textContent);assert.equal(collection.value,'');collection.value='gallery';await collection.fire('change');knot.value='article';await knot.fire('change');await click($('inspector-actions'),'Save');
  assert.deepEqual((await knott.schema('games')).presentation.layouts,{index:{collection:'gallery',knot:'article'}});assert.deepEqual(knott.changes().map(x=>x.path),['data/schemas/games.yaml']);
 }finally{confirmAnswer=true;await mode('knots');await knott.resetDrafts();fixtureOverrides.delete(path);}
});

await test('Appearance uses a dedicated Regions section and saves ordered Regions only on explicit Save',async()=>{
 const id='region-theme',path=`fabric/themes/${id}/theme.yaml`;await mockTheme(id);fixtureOverrides.set(path,stringify({format:1,name:'Region theme',regions:[{id:'toolbar',label:'Toolbar'}]}));
 try{
  await $('appearance').fire('click');await edit('theme-folder',id);await $('theme-add').fire('click');for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));
  const region=$('project-detail').querySelectorAll('.settings-form-section').find(p=>p.dataset.settingsSection==='regions');assert.ok(region&&region.hidden);await $('settings-regions').fire('click');assert.equal(region.hidden,false);
  const add=async value=>{const picker=projectField('theme-region-toolbar');assert.ok(picker.querySelectorAll('option').some(o=>o.value===value));await chooseProject('theme-region-toolbar',value);const button=region.querySelectorAll('button').find(b=>b.textContent==='Add');await button.fire('click');};
  await add('available-game-picker');await add('available-games-count');
  const rows=()=>region.querySelectorAll('.region-item');assert.equal(rows().length,2);const move=rows()[1].querySelectorAll('button').find(b=>b.getAttribute('aria-label')?.startsWith('Move up:'));await move.fire('click');assert.match(rows()[0].textContent,/Available games/);
  await $('appearance').fire('click');assert.equal(region.hidden,true);await $('settings-regions').fire('click');assert.equal(rows().length,2);assert.equal(knott.changes().length,0);
  await click($('project-actions'),'Save');assert.deepEqual((await knott.config()).fabric.themeSettings[id].regions,{toolbar:['available-games-count','available-game-picker']});
 }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await knott.resetDrafts();clearMockTheme(id);fixtureOverrides.delete(path);}
});

await test('Workbench Remember me control persists only when checked and sign out clears it',()=>{
  const result=spawnSync(process.execPath,[new URL(import.meta.url).pathname],{encoding:'utf8',env:{...process.env,KNOTT_TEST_ACCESS_UI:'remember'},timeout:15000});
  assert.equal(result.status,0,result.stdout+result.stderr);
});

await test('reference-aware table cells render safe highlights and the searchable picker preserves the insertion range',async()=>{
  const {createReferenceSummaries}=await import('../workbench/reference-summary.js');
  const {mountMarkdownEditor}=await import('../workbench/markdown-editor.js');
  const structure={presentation:{primary:'title',secondary:['method']},fields:[{name:'title',type:'text'},{name:'method',type:'markdown',internalReferences:true},{name:'servings',type:'number'}]};
  const row={id:'test',title:'Recipe',method:'Use [[servings]] bowls. `[[literal]]`',servings:2};
  const root=recordView({schema:structure,records:[row],view:'table',fullDetails:false,label:'Recipes',fieldValue:(record,key)=>String(record[key]??''),onOpen:()=>{},referenceSummary:createReferenceSummaries(structure)});
  const highlight=root.querySelector('.table-reference');assert.equal(highlight.textContent,'2');assert.match(root.querySelector('.table-cell-value').textContent,/Use 2 bowls\. \[\[literal\]\]/);assert.doesNotMatch(root.querySelector('.table-cell-value').textContent,/\[\[servings\]\]/);
  const workbenchCSS=await readFile(new URL('../workbench/styles/workbench.css',import.meta.url),'utf8');assert.match(workbenchCSS,/reference-choice-row[^}]*grid-template-columns/);assert.match(workbenchCSS,/reference-result-part-select[^}]*width:100%/);
  const wrapper=new Element(),area=new Element('textarea');wrapper.append(area);area.value='Add something now';area.selectionStart=4;area.selectionEnd=13;
  area.setSelectionRange=(a,b)=>{area.selectionStart=a;area.selectionEnd=b;};area.setRangeText=(value,a,b)=>{area.value=area.value.slice(0,a)+value+area.value.slice(b);};let commits=0;
  mountMarkdownEditor(wrapper,area,()=>{commits++;},{choices:()=>[{label:'Parsley',source:'Ingredients',part:'Whole item',kind:'item',itemId:'parsley',value:'ingredients.id=parsley'},{label:'Parsley',source:'Ingredients',part:'Quantity',kind:'subfield',itemId:'parsley',value:'ingredients.id=parsley.quantity'},{label:'Servings',source:'Recipe',part:'Field',kind:'field',value:'servings'}],resolveReference:()=>({text:'2 g parsley',target:'ingredients.id=parsley'})});
  const insert=wrapper.querySelectorAll('button').find(b=>b.textContent==='Insert reference');await insert.fire('click');const picker=wrapper.querySelector('.reference-picker'),search=picker.querySelector('input');assert.equal(document.activeElement,search);assert.equal(picker.hidden,false);assert.equal(picker.querySelectorAll('.reference-result').length,1);assert.equal(picker.querySelector('select').children.length,2);assert.equal(picker.querySelector('.reference-result').children.length,2);await click(picker,'Knot fields');assert.equal(picker.querySelectorAll('.reference-result').length,1);assert.equal(picker.querySelector('.reference-result').dataset.reference,'servings');await click(picker,'Structured items');
  search.value='parsley quantity';await search.fire('input');assert.equal(picker.querySelectorAll('.reference-result').length,1);await search.fire('keydown',{key:'Enter'});assert.equal(area.value,'Add [[ingredients.id=parsley.quantity]] now');assert.equal(commits,1);assert.equal(picker.hidden,true);assert.equal(document.activeElement,area);assert.equal(insert.textContent,'Edit reference');
  await insert.fire('click');const part=picker.querySelector('select');assert.equal(part.value,'ingredients.id=parsley.quantity');part.value='ingredients.id=parsley';await part.fire('change');await picker.querySelector('.reference-result').fire('click');assert.equal(area.value,'Add [[ingredients.id=parsley]] now');assert.equal(commits,2);
  await insert.fire('click');search.value='nonexistent';await search.fire('input');assert.equal(picker.querySelectorAll('.reference-result').length,0);assert.equal(picker.querySelector('.reference-result-status').textContent,'No matching references');await search.fire('keydown',{key:'Enter'});assert.equal(commits,2);
  await picker.fire('keydown',{key:'Escape',target:search,stopPropagation(){}});assert.equal(picker.hidden,true);assert.equal(document.activeElement,area);
});

await test('unfinished knot is recoverable without entering the publication queue; approval validates it',async()=>{
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');$('search').value='';await $('search').fire('input');
  const before=await knott.get('games');await $('new').fire('click');await edit('notes','Incomplete editorial test');
  await click($('inspector-actions'),'Save draft');assert.equal($('edit-state').textContent,'Draft saved');assert.deepEqual(knott.changes(),[]);assert.deepEqual(await knott.get('games'),before);
  assert.equal((await dispatch(windowEvents,'beforeunload')).defaultPrevented,false);
  await $('close').fire('click');await click($('knot-status-filter'),'Drafts (1)');assert.equal($('records').querySelectorAll('.unfinished-row').length,1);
  await $('records').querySelector('.unfinished-row').fire('click');assert.equal($('detail').querySelectorAll('textarea').find(n=>n.name==='notes').value,'Incomplete editorial test');
  await click($('inspector-actions'),'Mark ready');assert.match($('toast-message').textContent,/required/i);assert.deepEqual(knott.changes(),[]);
  await edit('title','Editorial test knot');await $('source-tab').fire('click');const source=$('detail').querySelector('textarea'),valid=source.value;source.value='[unfinished';await source.fire('input');
  await $('close').fire('click');await $('records').querySelector('.unfinished-row').fire('click');assert.equal($('detail').querySelector('textarea').value,'[unfinished');assert.deepEqual(knott.changes(),[]);
  await click($('inspector-actions'),'Mark ready');assert.deepEqual(knott.changes(),[]);assert.equal($('detail').querySelector('textarea').value,'[unfinished');
  const reopened=$('detail').querySelector('textarea');reopened.value=valid;await reopened.fire('input');await click($('inspector-actions'),'Mark ready');assert.ok((await knott.get('games')).some(r=>r.title==='Editorial test knot'));assert.equal($('inspector').hidden,true);assert.equal($('records').querySelectorAll('.unfinished-row').length,0);
  await $('close').fire('click');await click($('knot-status-filter'),'Ready (1)');assert.ok($('records').textContent.includes('Editorial test knot'));assert.ok(!$('records').textContent.includes('Azul'));
  await click($('knot-status-filter'),`Published (${before.length})`);assert.ok($('records').textContent.includes('Azul'));assert.ok(!$('records').textContent.includes('Editorial test knot'));
  await knott.resetDrafts();await settleUI();await select('strings','games');
});

await test('a saved draft revision never replaces an independently changed knot without review',async()=>{
  await record('Azul');await edit('notes','Unfinished revision');await click($('inspector-actions'),'Save draft');await $('close').fire('click');
  await knott.update('games','azul',{notes:'Newer approved revision'});await settleUI();await $('records').querySelector('.unfinished-row').fire('click');
  await click($('inspector-actions'),'Mark ready');assert.match($('toast-message').textContent,/underlying knot changed/i);assert.equal((await knott.get('games','azul')).notes,'Newer approved revision');
  assert.equal($('detail').querySelectorAll('textarea').find(n=>n.name==='notes').value,'Unfinished revision');
  await click($('record-actions'),'Discard draft');assert.equal($('records').querySelectorAll('.unfinished-row').length,0);assert.equal((await knott.get('games','azul')).notes,'Newer approved revision');await knott.resetDrafts();await settleUI();
});

await test('contextual hints overlay, switch, dismiss outside and restore focus on Escape',async()=>{
  await $('appearance').fire('click');const hints=$('project-detail').querySelectorAll('.field-help');assert.ok(hints.length>=2);
  const first=hints[0],second=hints[1],a=first.querySelector('summary'),b=second.querySelector('summary');
  await dispatch(documentEvents,'click',{target:a});assert.equal(first.open,true);assert.ok(first.querySelector('p').style.left.endsWith('px'));
  await dispatch(documentEvents,'click',{target:b});assert.equal(first.open,false);assert.equal(second.open,true);
  await dispatch(documentEvents,'click',{target:second.querySelector('p')});assert.equal(second.open,true);
  await dispatch(documentEvents,'keydown',{key:'Escape',target:b});assert.equal(second.open,false);assert.equal(document.activeElement,b);assert.equal(projectOpen(),true);
  await dispatch(documentEvents,'click',{target:a});await dispatch(documentEvents,'click',{target:$('project-title')});assert.equal(first.open,false);
  await $('project-close').fire('click');
});

await test('draft recovery reviews backup and restores unfinished knots without staging file changes',async()=>{
  const {draftScope,createKnotDraftStore}=await import('../workbench/knot-drafts.js');
  const {encodeDraftBackup}=await import('../workbench/draft-recovery.js');
  const scope=draftScope(projectBase.href),store=createKnotDraftStore(()=>localStorage,scope);
  const fake=new Map(),other=createKnotDraftStore(()=>({getItem:k=>fake.get(k)??null,setItem:(k,v)=>fake.set(k,v)}),scope);
  const saved=other.save({id:'recover-test',string:'games',originalId:null,base:null,data:{title:'Recovered test'},tab:'source',source:'[unfinished'});
  const payload=encodeDraftBackup(scope,[saved]);const before=knott.changes();
  await $('draft-recovery').fire('click');assert.equal($('draft-recovery').getAttribute('aria-pressed'),'true');
  const input=$('project-detail').querySelector('input');input.files=[{size:payload.length,text:async()=>payload}];await input.fire('change');
  assert.match($('project-detail').textContent,/Ready to restore: 1/);assert.equal(store.read().some(d=>d.id===saved.id),false);
  await click($('project-actions'),'Restore drafts');assert.equal(store.read().find(d=>d.id===saved.id).source,'[unfinished');assert.deepEqual(knott.changes(),before);
  await $('project-close').fire('click');assert.match($('records').textContent,/Recovered test/);
  const restored=store.read().find(d=>d.id===saved.id);store.remove(restored.id,restored.revision);await select('strings','games');
});

test('Updates settings discovers a newer release without staging files and supports disabling automatic checks',async()=>{
  const priorFetch=globalThis.fetch, before=JSON.stringify(knott.changes());let calls=0;
  try {
    globalThis.fetch=async(url,options)=>{
      if(String(url)==='https://raw.githubusercontent.com/haakmal/knott/main/knott/releases/catalogue-v1.json'){
        calls++;assert.equal(options.credentials,'omit');return {ok:true,text:async()=>JSON.stringify({format:1,releases:[{version:'1.5.1',baseRelease:'1.5.0',kind:'checked',notes:'Example release',tag:'v1.5.1',archive:'update.tar',manifest:'update.json',dataMigration:null}]})};
      }return priorFetch(url,options);
    };
    await $('update-settings').fire('click');assert.equal($('update-settings').getAttribute('aria-pressed'),'true');
    await click($('project-actions'),'Check for updates');assert.equal(calls,1);assert.equal($('update-notice').hidden,false);assert.match($('update-notice').getAttribute('aria-label'),/1\.5\.1/);assert.match($('project-detail').textContent,/1\.5\.0/);assert.match($('project-detail').textContent,/Example release/);assert.match($('project-detail').textContent,/Installed version/);assert.equal(JSON.stringify(knott.changes()),before);
    const automatic=$('project-detail').querySelector('input');automatic.checked=false;await automatic.fire('change');assert.equal(storage.get(`knott:update-check:${projectBase.href}`),'off');
    await $('project-close').fire('click');await $('update-notice').fire('click');assert.equal($('update-settings').getAttribute('aria-pressed'),'true');await $('project-close').fire('click');
  }finally{globalThis.fetch=priorFetch;storage.delete(`knott:update-check:${projectBase.href}`);}
});

await test('browser update review is separate from Publish and requires explicit confirmation',async()=>{
  const priorFetch=globalThis.fetch,originalRequest=GitHubRepository.prototype.request;
  const {sha256}=await import('../workbench/update-installation.js');const hash=s=>sha256(new TextEncoder().encode(s));
  const old=JSON.stringify({version:'1.5.0'}),next=JSON.stringify({version:'1.5.1'}),path='knott/version.json';
  const newPath='knott/workbench/example.js', appliedPath='knott/workbench/already.js', changedPath='knott/workbench/changed.js';
  const updated='export const value=2;', original='export const value=1;';
  const payload=JSON.stringify({format:1,release:'1.5.1',baseRelease:'1.5.0',dataMigration:null,files:[{path,before:await hash(old),after:await hash(next),source:next},{path:newPath,before:null,after:await hash(updated),source:updated},{path:appliedPath,before:await hash(original),after:await hash(updated),source:updated},{path:changedPath,before:await hash(original),after:await hash(updated),source:updated}]});
  const entry={version:'1.5.1',baseRelease:'1.5.0',kind:'checked',dataMigration:null,notes:'Test browser update',tag:'v1.5.1',archive:'update.tar',manifest:'update.json',browserSha256:await hash(payload)};
  const final=JSON.stringify({version:'1.5.2'});
  const payload2=JSON.stringify({format:1,release:'1.5.2',baseRelease:'1.5.1',dataMigration:null,files:[{path,before:await hash(next),after:await hash(final),source:final}]});
  const entry2={...entry,version:'1.5.2',baseRelease:'1.5.1',tag:'v1.5.2',browserSha256:await hash(payload2)};
  const queue=JSON.stringify(knott.changes());assert.equal(queue,'[]');
  let failPackage=true, conflict=true, releaseBlob;const blobGate=new Promise(resolve=>releaseBlob=resolve);
  try{
    globalThis.fetch=async(url,opts)=>String(url).endsWith('/catalogue-v1.json')?new Response(JSON.stringify({format:1,releases:[entry,entry2]})):String(url).endsWith('/packages/1.5.1.json')?new Response(payload):String(url).endsWith('/packages/1.5.2.json')?(failPackage?new Response('',{status:503}):new Response(payload2)):priorFetch(url,opts);
    GitHubRepository.prototype.request=async function(path){if(path.startsWith('git/commits/'))return {tree:{sha:'a'.repeat(40)}};if(path.startsWith('git/trees/'))return {tree:[['knott/version.json','b'],[appliedPath,'c'],[changedPath,'d']].map(([path,key])=>({path,type:'blob',mode:'100644',sha:key.repeat(40)}))};if(path.startsWith('git/blobs/')){await blobGate;const source=path.endsWith('b'.repeat(40))?old:path.endsWith('c'.repeat(40))?updated:conflict?'customised':original;return {encoding:'base64',content:Buffer.from(source).toString('base64')};}throw Error(path);};
    await withRepositoryUI({},async receipts=>{
      await $('update-settings').fire('click');await click($('project-actions'),'Check for updates');
      assert.match($('project-detail').textContent,/Included releases \(2\)/);
      const target=$('project-detail').querySelector('select');target.value='next';await target.fire('change');assert.match($('project-detail').textContent,/Next update: 1.5.1/);
      const targetAgain=$('project-detail').querySelector('select');targetAgain.value='latest';await targetAgain.fire('change');
      await click($('project-detail'),'Review cumulative update');assert.match($('project-detail').textContent,/Update review failed/);assert.equal($('project-detail').querySelector('.processing-status').dataset.state,'error');assert.equal($('project-detail').inert,false);
      await click($('project-detail'),'Back to updates');failPackage=false;
      const reviewing=click($('project-detail'),'Review cumulative update');
      try{for(let i=0;i<100&&!$('project-detail').textContent.includes('0 of 4 files checked');i++)await new Promise(resolve=>setTimeout(resolve,2));
        assert.match($('project-detail').textContent,/Reviewing update/);assert.match($('project-detail').textContent,/0 of 4 files checked/);assert.equal($('project-detail').querySelector('progress').getAttribute('value'),'0');assert.equal($('project-detail').querySelector('.processing-status').dataset.state,'working');assert.equal($('project-close').disabled,true);
      }finally{releaseBlob();await reviewing;}
      const reviewTable=$('project-detail').querySelector('.update-file-table');assert.equal(reviewTable.tagName,'TABLE');assert.deepEqual(reviewTable.querySelectorAll('th').map(n=>n.textContent),['File','Status']);
      const states=reviewTable.querySelectorAll('.update-file-state');assert.deepEqual(states.map(n=>[n.textContent,n.dataset.state,n.querySelector('.icon').dataset.icon]),[['Replace','ready','pen-to-square'],['Add','ready','plus'],['Already applied','applied','check'],['Conflict','conflict','circle-x']]);
      assert.match(reviewTable.querySelector('.update-file-reason').textContent,/differs/);assert.equal($('project-detail').querySelectorAll('button').find(n=>n.textContent==='Install update').disabled,true);assert.equal(receipts.commits.length,0);
      conflict=false;await click($('project-detail'),'Back to updates');await click($('project-detail'),'Review cumulative update');
      assert.match($('project-detail').textContent,/Includes 2 releases/);assert.match($('project-detail').textContent,/3 ready/);assert.match($('project-detail').textContent,/Review complete/);assert.equal($('project-detail').querySelector('.processing-status').dataset.state,'success');assert.equal(receipts.commits.length,0);
      confirmAnswer=false;await click($('project-detail'),'Install update');assert.equal(receipts.commits.length,0);
      const originalCommit=GitHubRepository.prototype.commit;let releaseCommit;const commitGate=new Promise(resolve=>releaseCommit=resolve);
      GitHubRepository.prototype.commit=async function(...args){await args[2].beforeWrite(this.head);await commitGate;return originalCommit.apply(this,args);};
      confirmAnswer=true;const installing=click($('project-detail'),'Install update');
      try{await settleUI();assert.match($('project-detail').textContent,/Installing update/);assert.match($('project-detail').textContent,/Creating Git commit/);assert.equal($('project-detail').querySelector('.processing-status').dataset.state,'working');assert.equal($('project-detail').querySelector('progress').hidden,true);assert.equal(receipts.commits.length,0);}
      finally{releaseCommit();await installing;GitHubRepository.prototype.commit=originalCommit;}
      assert.equal(receipts.commits.length,1);assert.equal(receipts.commits[0].message,'Update Knott to 1.5.2');assert.match($('project-detail').textContent,/Update 1\.5\.2 committed/);assert.equal($('project-detail').querySelector('.processing-status').dataset.state,'success');assert.equal(JSON.stringify(knott.changes()),queue);await settleUI();assert.equal($('publication-status').hidden,false);assert.equal($('publication-status').querySelector('.icon').dataset.icon,'circle-check');assert.equal($('publication-status').querySelector('.publication-label').textContent,'Published');await $('project-close').fire('click');
    });
  }finally{globalThis.fetch=priorFetch;GitHubRepository.prototype.request=originalRequest;confirmAnswer=true;}
});

await test('multi-select preserves hidden rows, supports list/table and range, and stages only reviewed removals',async()=>{
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await $('table-view').fire('click');
  const pick=label=>$('records').querySelectorAll('.selection-control').find(node=>node.getAttribute('aria-label')===`Select ${label}`);
  await $('select-mode').fire('click');assert.equal($('select-mode').getAttribute('aria-pressed'),'true');
  await pick('Carcassonne').fire('click');assert.match($('inspector-title').textContent,/1 selected/);
  $('search').value='Wingspan';await $('search').fire('input');assert.match($('selection-bar').textContent,/1 selected · 1 hidden/);
  await click($('selection-bar'),'Select visible');assert.match($('inspector-title').textContent,/2 selected/);assert.match($('selection-bar').textContent,/2 selected · 1 hidden/);
  $('search').value='';await $('search').fire('input');await $('list-view').fire('click');assert.equal(pick('Carcassonne').getAttribute('aria-checked'),'true');assert.equal(pick('Wingspan').getAttribute('aria-checked'),'true');
  confirmAnswer=false;await click($('inspector-actions'),'Delete 2 selected knots');assert.deepEqual(knott.changes(),[]);
  confirmAnswer=true;await click($('inspector-actions'),'Delete 2 selected knots');await settleUI();assert.equal(knott.changes().length,1);assert.equal((await knott.get('games')).some(r=>r.id==='carcassonne'||r.id==='wingspan'),false);
  await knott.resetDrafts();await settleUI();await click($('selection-bar'),'Clear');await $('table-view').fire('click');await pick('Azul').fire('click');await pick('Codenames').fire('click',{shiftKey:true});assert.match($('selection-bar').textContent,/3 selected/);
  await click($('inspector-actions'),'Delete 3 selected knots');assert.match($('toast-message').textContent,/referenced/);assert.deepEqual(knott.changes(),[]);
  await dispatch(documentEvents,'keydown',{key:'Escape'});assert.equal($('select-mode').getAttribute('aria-pressed'),'false');assert.equal($('selection-bar').hidden,true);assert.equal($('inspector').hidden,true);
});

await test('multi-select discards unfinished drafts without changing published records or queue',async()=>{
  await knott.resetDrafts();await settleUI();await select('strings','games');const before=await knott.get('games');
  await record('Azul');await edit('notes','Draft revision for selection test');await click($('inspector-actions'),'Save draft');await $('close').fire('click');
  await $('new').fire('click');await edit('title','New draft for selection test');await click($('inspector-actions'),'Save draft');await $('close').fire('click');
  await $('select-mode').fire('click');const pick=label=>$('records').querySelectorAll('.selection-control').find(node=>node.getAttribute('aria-label')===`Select ${label}`);
  // Select the underlying row, not its separate unfinished revision.
  const published=$('records').querySelectorAll('.selection-control').filter(node=>node.getAttribute('aria-label')==='Select Azul').find(node=>!node.className.includes('unfinished-row'));
  await published.fire('click');await click($('inspector-actions'),'Delete 1 selected knot');assert.match($('toast-message').textContent,/draft revision/);assert.deepEqual(knott.changes(),[]);
  await click($('selection-bar'),'Clear');await click($('knot-status-filter'),'Drafts (2)');await click($('selection-bar'),'Select visible');assert.match($('detail').textContent,/0 knots · 2 unfinished drafts/);
  await click($('inspector-actions'),'Discard 2 selected drafts');assert.deepEqual(knott.changes(),[]);assert.deepEqual(await knott.get('games'),before);assert.equal($('records').querySelectorAll('.unfinished-row').length,0);
  await $('select-mode').fire('click');await select('strings','games');
});

await test('narrow selection keeps the list visible until explicit review and closing review keeps selections',async()=>{
  await knott.resetDrafts();await settleUI();await select('strings','games');await $('table-view').fire('click');
  const prior=window.innerWidth;window.innerWidth=390;
  try{
    await $('select-mode').fire('click');await $('records').querySelector('.selection-control').fire('click');
    assert.equal($('inspector').hidden,true);assert.match($('selection-bar').textContent,/1 selected/);
    await click($('selection-bar'),'Review selection');assert.equal($('inspector').hidden,false);
    await $('close').fire('click');assert.equal($('inspector').hidden,true);assert.match($('selection-bar').textContent,/1 selected/);
    await select('strings','plays');assert.equal($('select-mode').getAttribute('aria-pressed'),'false');assert.equal($('selection-bar').hidden,true);
  }finally{window.innerWidth=prior;await select('strings','games');}
});

await test('bulk editor uses dedicated leading table cell and only applies enabled fields',async()=>{
 await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await $('table-view').fire('click');
 assert.equal($('select-mode').parentElement.className,'view-tools');
 const before=await knott.get('games');await $('select-mode').fire('click');
 const pick=label=>$('records').querySelectorAll('.selection-control').find(n=>n.getAttribute('aria-label')===`Select ${label}`);
 assert.equal(pick('Carcassonne').parentElement.className,'selection-column');assert.equal(pick('Carcassonne').parentElement.parentElement.children[0],pick('Carcassonne').parentElement);
 await pick('Carcassonne').fire('click');await pick('Wingspan').fire('click');
 assert.match($('detail').textContent,/Mixed values/);const enable=name=>$('detail').querySelectorAll('input').find(n=>n.name===`bulk-enable-${name}`);
 enable('notes').checked=true;await enable('notes').fire('change');await edit('notes','Shared note');
 // Confirming selection changes is required while edits are unsaved.
 confirmAnswer=false;await pick('Codenames').fire('click');assert.match($('selection-bar').textContent,/2 selected/);await click($('inspector-actions'),'Mark ready');assert.deepEqual(knott.changes(),[]);
 confirmAnswer=true;await click($('inspector-actions'),'Mark ready');assert.equal(knott.changes().length,1);
 assert.equal($('inspector').hidden,true);assert.deepEqual($('records').querySelectorAll('.just-saved').map(n=>n.dataset.workbenchRow).sort(),['carcassonne','wingspan']);
 const after=await knott.get('games');assert.deepEqual(after,before.map(r=>['carcassonne','wingspan'].includes(r.id)?{...r,notes:'Shared note'}:r));
 await $('select-mode').fire('click');await knott.resetDrafts();await settleUI();
});

await test('bulk drafts remain local and invalid ready batch cannot stage partial records',async()=>{
 await knott.resetDrafts();await settleUI();await select('strings','games');await $('table-view').fire('click');const before=await knott.get('games');
 await $('select-mode').fire('click');const pick=label=>$('records').querySelectorAll('.selection-control').find(n=>n.getAttribute('aria-label')===`Select ${label}`);
 await pick('Carcassonne').fire('click');await pick('Wingspan').fire('click');
 const enable=name=>$('detail').querySelectorAll('input').find(n=>n.name===`bulk-enable-${name}`);
 enable('title').checked=true;await enable('title').fire('change');await edit('title','');await click($('inspector-actions'),'Mark ready');assert.match($('toast-message').textContent,/required/);assert.deepEqual(knott.changes(),[]);assert.deepEqual(await knott.get('games'),before);
 await click($('inspector-actions'),'Save drafts');assert.deepEqual(knott.changes(),[]);assert.deepEqual(await knott.get('games'),before);assert.equal($('records').querySelectorAll('.unfinished-row').length,2);assert.equal($('records').querySelectorAll('.just-saved').length,2);assert.equal($('inspector').hidden,true);
 await click($('knot-status-filter'),'Drafts (2)');await click($('selection-bar'),'Select visible');
 await click($('inspector-actions'),'Discard 2 selected drafts');assert.equal($('records').querySelectorAll('.unfinished-row').length,0);
 await $('select-mode').fire('click');await select('strings','games');
});

await test('bulk Mark ready stages existing and new drafts together and cleans only selected drafts',async()=>{
 await knott.resetDrafts();await settleUI();await select('strings','games');const before=await knott.get('games');
 await $('new').fire('click');await edit('title','Disposable bulk draft');await click($('inspector-actions'),'Save draft');await $('close').fire('click');
 await $('new').fire('click');await edit('title','Keep this draft');await click($('inspector-actions'),'Save draft');await $('close').fire('click');
 await $('select-mode').fire('click');const pick=label=>$('records').querySelectorAll('.selection-control').find(n=>n.getAttribute('aria-label')===`Select ${label}`);
 await pick('Carcassonne').fire('click');await pick('Disposable bulk draft').fire('click');
 const enable=$('detail').querySelectorAll('input').find(n=>n.name==='bulk-enable-notes');enable.checked=true;await enable.fire('change');await edit('notes','Ready together');
 await click($('inspector-actions'),'Mark ready');assert.equal(knott.changes().length,1);
 const rows=await knott.get('games');assert.equal(rows.length,before.length+1);assert.equal(rows.find(r=>r.id==='carcassonne').notes,'Ready together');assert.equal(rows.find(r=>r.title==='Disposable bulk draft').notes,'Ready together');assert.equal($('records').querySelectorAll('.unfinished-row').length,1);assert.match($('records').textContent,/Keep this draft/);
 await click($('knot-status-filter'),'Drafts (1)');await click($('selection-bar'),'Select visible');await click($('inspector-actions'),'Discard 1 selected draft');await $('select-mode').fire('click');await knott.resetDrafts();await settleUI();await select('strings','games');
});

await test('bulk actions occupy one menu and transformations use explicit operands without replacing other fields',async()=>{
 await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await $('table-view').fire('click');
 const before=await knott.get('games');await $('select-mode').fire('click');
 const pick=label=>$('records').querySelectorAll('.selection-control').find(n=>n.getAttribute('aria-label')===`Select ${label}`);
 await pick('Carcassonne').fire('click');await pick('Wingspan').fire('click');
 const rail=$('inspector-actions'),menu=rail.querySelector('.bulk-actions-menu');assert.equal(rail.children.length,1);assert.equal(menu.tagName,'DETAILS');assert.equal(menu.querySelector('summary').textContent,'Actions');
 const actions=menu.querySelectorAll('button');assert.equal(actions.find(n=>n.textContent.startsWith('Discard')).querySelector('.icon').dataset.icon,'file-x');assert.equal(actions.find(n=>n.textContent.startsWith('Delete')).querySelector('.icon').dataset.icon,'trash');
 const enable=async name=>{const n=$('detail').querySelectorAll('input').find(n=>n.name===`bulk-enable-${name}`);n.checked=true;await n.fire('change');return n.closest('.bulk-field');};
 const operation=async(name,value)=>{const n=$('detail').querySelectorAll('select').find(n=>n.name===`bulk-operation-${name}`);n.value=value;await n.fire('change');};
 const numeric=await enable('max_players');assert.equal(numeric.querySelector('.bulk-field-editor').className,'bulk-field-editor');
 await operation('max_players','increase');assert.equal(actions.find(n=>n.textContent==='Mark ready').disabled,true);await edit('max_players','1');
 const tags=await enable('categories');assert.match(tags.querySelector('.bulk-field-editor').className,/bulk-field-editor-wide/);await operation('categories','append');await edit('categories','Favourite\nFavourite');
 const note=await enable('notes');assert.match(note.querySelector('.bulk-field-editor').className,/bulk-field-editor-wide/);await operation('notes','prepend');await edit('notes','Prefix ');
 await operation('max_players','decrease');assert.equal(actions.find(n=>n.textContent==='Mark ready').disabled,true);await operation('max_players','increase');assert.equal(actions.find(n=>n.textContent==='Mark ready').disabled,false);
 menu.open=true;await dispatch(documentEvents,'keydown',{key:'Escape'});assert.equal(menu.open,false);assert.equal($('select-mode').getAttribute('aria-pressed'),'true');
 menu.open=true;await click(rail,'Mark ready');assert.equal(knott.changes().length,1);assert.equal(menu.open,false);
 assert.deepEqual(await knott.get('games'),before.map(r=>['carcassonne','wingspan'].includes(r.id)?{...r,max_players:r.max_players+1,categories:[...r.categories,'Favourite'],notes:'Prefix '+r.notes}:r));
 await $('select-mode').fire('click');await knott.resetDrafts();await settleUI();await select('strings','games');
});

await test('Fields selection shares leading controls, supports filtered selection and preserves schema values',async()=>{
 await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await mode('strings');
 const before=await knott.schema('games'),records=await knott.get('games');await $('select-mode').fire('click');
 assert.equal($('select-mode').hidden,false);assert.equal($('select-mode').getAttribute('aria-label'),'Select fields');
 const pick=label=>$('records').querySelectorAll('.selection-control').find(n=>n.getAttribute('aria-label')===`Select ${label}`);
 assert.equal(pick('Minimum players').parentElement.className,'selection-column');
 await pick('Minimum players').fire('click');await pick('Maximum players').fire('click');
 assert.match($('inspector-title').textContent,/2 fields selected/);
 $('search').value='notes';await $('search').fire('input');assert.match($('selection-bar').textContent,/2 hidden/);$('search').value='';await $('search').fire('input');
 const enable=$('detail').querySelectorAll('input').find(n=>n.name==='field-bulk-enable-integer');enable.checked=true;await enable.fire('change');
 const value=$('detail').querySelectorAll('select').find(n=>n.name==='field-bulk-value-integer');value.value='true';await value.fire('change');
 await click($('inspector-actions'),'Save field changes');assert.equal(knott.changes().length,1);assert.deepEqual(await knott.get('games'),records);
 assert.deepEqual((await knott.schema('games')).fields,before.fields.map(f=>['min_players','max_players'].includes(f.name)?{...f,integer:true}:f));
 assert.equal($('bench-fields').getAttribute('aria-pressed'),'true');await $('select-mode').fire('click');assert.equal($('bench-fields').getAttribute('aria-pressed'),'true');
 await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');
});

await test('Fields deletion blocks saved Weave dependencies and preserves data for permitted removal',async()=>{
 await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await mode('strings');
 const before=await knott.schema('games'),records=await knott.get('games');await $('select-mode').fire('click');
 const pick=label=>$('records').querySelectorAll('.selection-control').find(n=>n.getAttribute('aria-label')===`Select ${label}`);
 await pick('Title').fire('click');await pick('Notes').fire('click');await click($('inspector-actions'),'Delete 2 selected fields');
 assert.match($('detail').textContent,/Field deletion blocked/);assert.match($('detail').textContent,/Saved Weave/);assert.deepEqual(knott.changes(),[]);
 await click($('selection-bar'),'Clear');await pick('Minimum players').fire('click');await pick('Notes').fire('click');
 confirmAnswer=false;await click($('inspector-actions'),'Delete 2 selected fields');assert.deepEqual(knott.changes(),[]);
 confirmAnswer=true;await click($('inspector-actions'),'Delete 2 selected fields');assert.equal(knott.changes().length,1);
 assert.deepEqual((await knott.schema('games')).fields,before.fields.filter(f=>!['min_players','notes'].includes(f.name)));assert.deepEqual(await knott.get('games'),records);
 await $('select-mode').fire('click');await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');
});

await test('Fields selection on mobile opens only on review, exits without changing bench and supports stored order',async()=>{
 await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await mode('strings');const before=await knott.schema('games');const width=window.innerWidth;window.innerWidth=390;
 try{await $('select-mode').fire('click');const pick=label=>$('records').querySelectorAll('.selection-control').find(n=>n.getAttribute('aria-label')===`Select ${label}`);
 await pick('Notes').fire('click');assert.equal($('inspector').hidden,true);await click($('selection-bar'),'Review selection');assert.equal($('inspector').hidden,false);
 await $('close').fire('click');assert.equal($('inspector').hidden,true);assert.match($('selection-bar').textContent,/1 selected/);
 await click($('selection-bar'),'Review selection');await click($('inspector-actions'),'Move selected to start');assert.deepEqual((await knott.schema('games')).fields,[before.fields.find(f=>f.name==='notes'),...before.fields.filter(f=>f.name!=='notes')]);
 await dispatch(documentEvents,'keydown',{key:'Escape'});assert.equal($('bench-fields').getAttribute('aria-pressed'),'true');assert.equal($('select-mode').getAttribute('aria-pressed'),'false');
 }finally{window.innerWidth=width;await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');}
});

await test('bulk required changes reject invalid existing Knots without staging or losing the inspector',async()=>{
 await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await mode('strings');const before=await knott.schema('games'),rows=await knott.get('games');
 await $('select-mode').fire('click');const pick=label=>$('records').querySelectorAll('.selection-control').find(n=>n.getAttribute('aria-label')===`Select ${label}`);
 await pick('Title').fire('click');await pick('Notes').fire('click');
 const enable=$('detail').querySelectorAll('input').find(n=>n.name==='field-bulk-enable-required');enable.checked=true;await enable.fire('change');
 const value=$('detail').querySelectorAll('select').find(n=>n.name==='field-bulk-value-required');value.value='true';await value.fire('change');
 await click($('inspector-actions'),'Save field changes');assert.match($('toast-message').textContent,/required/);assert.deepEqual(knott.changes(),[]);assert.deepEqual(await knott.schema('games'),before);assert.deepEqual(await knott.get('games'),rows);assert.equal($('inspector').hidden,false);
 value.value='false';await value.fire('change');await click($('inspector-actions'),'Save field changes');assert.equal(knott.changes().length,1);assert.equal((await knott.schema('games')).fields.find(f=>f.name==='title').required,false);
 await $('select-mode').fire('click');await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');
});

await test('sequential editing focuses selected fields, saves independently, revisits and retains selection',async()=>{
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await $('table-view').fire('click');
  const before=await knott.get('games');const {createKnotDraftStore}=await import('../workbench/knot-drafts.js');
  const prefix='knott:knot-drafts:v1:';const stores=()=>[...storage.keys()].filter(k=>k.startsWith(prefix)).map(k=>createKnotDraftStore(()=>localStorage,k.slice(prefix.length)));
  const findDraft=()=>stores().map(store=>({store,draft:store.read().find(d=>d.originalId==='carcassonne'&&d.data.notes==='First individual note')})).find(x=>x.draft);
  await $('select-mode').fire('click');const pick=label=>$('records').querySelectorAll('.selection-control').find(n=>n.getAttribute('aria-label')===`Select ${label}`);
  await pick('Wingspan').fire('click');await pick('Carcassonne').fire('click');await click($('inspector-actions'),'Edit sequentially');
  assert.match($('detail').textContent,/2 selected entries/);
  const start=$('inspector-actions').querySelectorAll('button').find(n=>n.textContent==='Start editing');assert.equal(start.disabled,true);
  const focus=$('detail').querySelectorAll('input').find(n=>n.name==='sequence-field-notes');focus.checked=true;await focus.fire('change');assert.equal(start.disabled,false);
  await click($('inspector-actions'),'Start editing');assert.match($('detail').textContent,/1 of 2/);assert.match($('detail').querySelector('.sequence-title').textContent,/Carcassonne/);
  assert.deepEqual($('detail').querySelectorAll('input,textarea,select').map(n=>n.name),['notes']);
  await edit('notes','First individual note');confirmAnswer=false;await click($('detail'),'Skip');assert.match($('detail').textContent,/1 of 2/);assert.equal($('detail').querySelector('textarea').value,'First individual note');confirmAnswer=true;
  await click($('inspector-actions'),'Save draft & next');assert.deepEqual(knott.changes(),[]);assert.ok(findDraft(),$('toast-message').textContent);assert.equal(findDraft().draft.data.notes,'First individual note');assert.deepEqual(await knott.get('games'),before);
  assert.match($('detail').textContent,/2 of 2/);assert.equal($('detail').querySelector('.sequence-title').textContent,'Wingspan');assert.equal($('detail').querySelector('textarea').value,before.find(r=>r.id==='wingspan').notes);
  await click($('detail'),'Previous');assert.equal($('detail').querySelector('textarea').value,'First individual note');assert.match($('detail').textContent,/Draft saved/);
  await click($('detail'),'Skip');await edit('notes','Second individual note');await click($('inspector-actions'),'Mark ready & next');assert.equal(knott.changes().length,1);
  assert.deepEqual(await knott.get('games'),before.map(r=>r.id==='wingspan'?{...r,notes:'Second individual note'}:r));assert.match($('detail').textContent,/1 drafts saved · 1 marked ready · 0 skipped/);
  assert.equal($('detail').querySelector('progress').getAttribute('value'),'2');await click($('inspector-actions'),'Done');assert.match($('inspector-title').textContent,/2 selected/);
  const {draft,store}=findDraft();store.remove(draft.id,draft.revision);await $('select-mode').fire('click');await knott.resetDrafts();await settleUI();await select('strings','games');
});

await test('sequential approval validates the whole record and detects stale entries; skip does not write',async()=>{
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await $('table-view').fire('click');
  const before=await knott.get('games');await $('select-mode').fire('click');const pick=label=>$('records').querySelectorAll('.selection-control').find(n=>n.getAttribute('aria-label')===`Select ${label}`);
  await pick('Carcassonne').fire('click');await pick('Wingspan').fire('click');await click($('inspector-actions'),'Edit sequentially');const focus=$('detail').querySelectorAll('input').find(n=>n.name==='sequence-field-title');focus.checked=true;await focus.fire('change');await click($('inspector-actions'),'Start editing');
  await edit('title','');await click($('inspector-actions'),'Mark ready & next');assert.match($('toast-message').textContent,/required/);assert.deepEqual(knott.changes(),[]);assert.equal($('detail').querySelector('input').value,'');assert.match($('detail').textContent,/1 of 2/);
  // An externally staged update invalidates the reviewed snapshot, not the form.
  await knott.update('games','carcassonne',{notes:'Another revision'});await settleUI();await edit('title','New title');await click($('inspector-actions'),'Mark ready & next');assert.match($('toast-message').textContent,/changed/);assert.equal((await knott.get('games','carcassonne')).title,before.find(r=>r.id==='carcassonne').title);
  await click($('detail'),'Skip');assert.match($('detail').textContent,/2 of 2/);await click($('detail'),'Skip');assert.match($('detail').textContent,/0 drafts saved · 0 marked ready · 2 skipped/);assert.equal(knott.changes().length,1);
  await click($('inspector-actions'),'Done');await $('select-mode').fire('click');await knott.resetDrafts();await settleUI();await select('strings','games');
});

await test('sequential editing promotes a new draft and skips malformed YAML without altering it',async()=>{
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await $('table-view').fire('click');const before=await knott.get('games');
  await $('new').fire('click');await edit('title','Sequence new draft');await click($('inspector-actions'),'Save draft');await $('close').fire('click');
  await $('new').fire('click');await edit('title','Sequence invalid source');await $('source-tab').fire('click');const source=$('detail').querySelector('textarea');source.value='[invalid';await source.fire('input');await click($('inspector-actions'),'Save draft');await $('close').fire('click');
  await $('select-mode').fire('click');await click($('knot-status-filter'),'Drafts (2)');await click($('selection-bar'),'Select visible');await click($('inspector-actions'),'Edit sequentially');const focus=$('detail').querySelectorAll('input').find(n=>n.name==='sequence-field-notes');focus.checked=true;await focus.fire('change');await click($('inspector-actions'),'Start editing');
  for(let i=0;i<2;i++){
    if($('detail').textContent.includes('invalid YAML')){assert.equal($('inspector-actions').querySelectorAll('button').find(n=>n.textContent==='Mark ready & next').disabled,true);await click($('detail'),'Skip');}
    else{await edit('notes','New draft completed in queue');await click($('inspector-actions'),'Mark ready & next');}
  }
  assert.match($('detail').textContent,/0 drafts saved · 1 marked ready · 1 skipped/);const after=await knott.get('games');assert.equal(after.length,before.length+1);assert.equal(after.find(r=>r.title==='Sequence new draft').notes,'New draft completed in queue');
  assert.equal(knott.changes().length,1);assert.equal($('records').querySelectorAll('.unfinished-row').length,1);await click($('inspector-actions'),'Done');await click($('selection-bar'),'Clear');await click($('selection-bar'),'Select visible');await click($('inspector-actions'),'Discard 1 selected draft');await $('select-mode').fire('click');await knott.resetDrafts();await settleUI();await select('strings','games');
});


await test('successful individual saves close inspector, clear controls and highlight stable row; back to top follows scroll container',async()=>{
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await $('table-view').fire('click');
  await record('Azul');await edit('notes','Completion feedback');await click($('inspector-actions'),'Mark ready');
  assert.equal($('inspector').hidden,true);assert.equal($('detail').children.length,0);assert.equal($('inspector-actions').children.length,0);assert.match($('toast-message').textContent,/Marked ready/);
  let highlighted=$('records').querySelectorAll('.just-saved');assert.equal(highlighted.length,1);assert.equal(highlighted[0].dataset.workbenchRow,'azul');assert.notEqual(highlighted[0].querySelector('button').getAttribute('aria-current'),'true');
  await highlighted[0].fire('animationend');assert.equal($('records').querySelectorAll('.just-saved').length,0);
  const wrap=$('records').querySelector('.table-wrap'),footer=wrap.querySelector('.records-end');assert.equal(wrap.children.at(-1),footer);wrap.scrollTop=400;$('records').scrollTop=100;await click(footer,'Back to top');assert.equal(wrap.scrollTop,0);assert.equal($('records').scrollTop,0);
  await $('list-view').fire('click');await record('Azul');await edit('notes','List completion');await click($('inspector-actions'),'Mark ready');highlighted=$('records').querySelectorAll('.just-saved');assert.equal(highlighted[0].dataset.workbenchRow,'azul');assert.equal(highlighted[0].tagName,'BUTTON');$('records').scrollTop=400;await click($('records').querySelector('.records-end'),'Back to top');assert.equal($('records').scrollTop,0);
  await mode('strings');await record('Notes');const help=$('detail').querySelector('textarea');help.value='New field guidance';await help.fire('input');await click($('inspector-actions'),'Save');
  assert.equal($('inspector').hidden,true);assert.equal($('bench-fields').getAttribute('aria-pressed'),'true');assert.equal($('records').querySelector('.just-saved').dataset.workbenchRow,'notes');assert.match($('toast-message').textContent,/Saved/);
  await record('Notes');assert.equal($('detail').querySelector('textarea').value,'New field guidance');await $('close').fire('click');await mode('knots');await knott.resetDrafts();await settleUI();await select('strings','games');await $('table-view').fire('click');
});

await test('Markdown help is a modal showing supported references and leaves the editing buffer unchanged',async()=>{
  const {mountMarkdownEditor}=await import('../workbench/markdown-editor.js');
  const wrapper=new Element(),area=new Element('textarea');wrapper.append(area);area.value='Existing **content**';let commits=0;
  mountMarkdownEditor(wrapper,area,()=>{commits++;});
  const trigger=wrapper.querySelector('.markdown-reference-trigger'),dialog=wrapper.querySelector('.markdown-reference-dialog');
  assert.equal(trigger.getAttribute('aria-haspopup'),'dialog');await trigger.fire('click');assert.equal(dialog.open,true);
  for(const syntax of ['[[servings]]','[[ingredients]]','[[ingredients.id=butter]]','[[ingredients.id=butter.quantity]]','![Alt text](fabric/media/image.webp)'])assert.ok(dialog.textContent.includes(syntax));
  assert.match(dialog.textContent,/Enable internal Field references/);await click(dialog,'Close');assert.equal(dialog.open,false);await dialog.fire('close');assert.equal(document.activeElement,trigger);assert.equal(area.value,'Existing **content**');assert.equal(commits,0);
  const css=await readFile(new URL('../workbench/styles/workbench.css',import.meta.url),'utf8');const ui=await readFile(new URL('../workbench/styles/ui.css',import.meta.url),'utf8');assert.match(ui,/\.field-head \{[^}]*min-height:var\(--help-size\)/);assert.match(css,/prefers-reduced-motion:reduce[^}]*just-saved/);
});

await test('Quick Add stages a referenced Knot and appends one structured item without leaving the parent editor',async()=>{
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','plays');
  const structure=await knott.schema('plays');structure.fields.push({name:'extras',label:'Extra games',type:'structured-list',fields:[{name:'game',label:'Game',type:'reference',string:'games',required:true,filters:[{field:'available',operator:'eq',value:true}]},{name:'quantity',label:'Quantity',type:'number',min:1,required:true},{name:'preparation',type:'text'}]});
  structure.fields.push({name:'instructions',label:'Instructions',type:'markdown',internalReferences:true});await knott.setSchema('plays',structure);await settleUI();await select('strings','plays');
  await $('new').fire('click');await edit('game_id','azul');await edit('date','2026-12-26');await edit('players','4');
  const before=await knott.get('games'),queue=JSON.stringify(knott.changes());
  const open=async()=>{await click($('detail'),'Add to Games');const d=$('inspector').querySelector('.quick-add-dialog');assert.ok(d);assert.equal(d.open,true);return d;};
  const set=async(d,name,value)=>{const n=d.querySelectorAll('input,textarea,select').find(n=>n.name===name);assert.ok(n,name);n.value=value;await n.fire('input');};
  let d=await open();await set(d,'title','Unsubmitted game');await click(d,'Cancel');assert.equal($('inspector').querySelector('.quick-add-dialog'),null);assert.equal(JSON.stringify(knott.changes()),queue);assert.equal($('detail').querySelectorAll('input').find(n=>n.name==='players').value,'4');
  d=await open();await click(d,'Create & add');assert.match(d.querySelector('.quick-add-status').textContent,/required/);assert.equal(JSON.stringify(knott.changes()),queue);
  await set(d,'title','Azul');await set(d,'quantity','2');const available=d.querySelectorAll('input').find(n=>n.name==='available');available.checked=false;await available.fire('input');await click(d,'Create & add');assert.match(d.querySelector('.quick-add-status').textContent,/conditions/);assert.equal(JSON.stringify(knott.changes()),queue);
  available.checked=true;await available.fire('input');await set(d,'preparation','Variant');const key=d.querySelectorAll('input').find(n=>n.name==='quick-add-item-reference');assert.equal(key.placeholder,'azul');await set(d,'quick-add-item-reference','Invalid ID');await click(d,'Create & add');assert.match(d.querySelector('.quick-add-status').textContent,/unique lowercase/);assert.equal(JSON.stringify(knott.changes()),queue);await set(d,'quick-add-item-reference','azul-variant');await click(d,'Create & add');assert.equal($('inspector').querySelector('.quick-add-dialog'),null);assert.equal($('inspector').hidden,false);assert.equal($('strings').value,'plays');assert.equal($('detail').querySelectorAll('input').find(n=>n.name==='players').value,'4');
  const added=(await knott.get('games')).find(k=>!before.some(old=>old.id===k.id));assert.equal(added.title,'Azul');assert.equal(added.available,true);assert.equal(knott.changes().some(f=>f.path==='data/strings/plays.yaml'),false);
  await edit('instructions','Use [[extras.id=azul-variant.quantity]] games.');const row=$('detail').querySelector('.structured-item');await row.querySelector('.structured-reference-trigger').fire('click');const rename=row.querySelector('.structured-reference-edit');rename.querySelector('input').value='azul-play';await rename.querySelectorAll('button').find(n=>n.getAttribute('aria-label')==='Update reference').fire('click');assert.equal($('detail').querySelectorAll('textarea').find(n=>n.name==='instructions').value,'Use [[extras.id=azul-play.quantity]] games.');
  await $('source-tab').fire('click');const source=$('detail').querySelector('textarea').value;assert.ok(source.includes(added.id));assert.match(source,/quantity: 2/);assert.match(source,/preparation: Variant/);await $('form-tab').fire('click');await click($('inspector-actions'),'Mark ready');assert.equal($('inspector').hidden,true);
  const parent=(await knott.get('plays')).find(k=>k.extras?.some(i=>i.game===added.id));assert.equal(parent.players,4);assert.equal(parent.extras[0].quantity,2);assert.equal(parent.extras[0].game,added.id);assert.equal(parent.extras[0].id,'azul-play');assert.equal(parent.instructions,'Use [[extras.id=azul-play.quantity]] games.');
  await knott.resetDrafts();await settleUI();await select('strings','games');
});

await test('Quick Add retains a saved parent draft, blocks stale schemas and permits incomplete sibling items',async()=>{
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','plays');
  const structure=await knott.schema('plays');structure.fields.push({name:'extras',label:'Extra games',type:'structured-list',fields:[{name:'game',type:'reference',string:'games',required:true},{name:'quantity',type:'number',min:1,required:true}]});
  await knott.setSchema('plays',structure);await settleUI();await select('strings','plays');
  await $('new').fire('click');await edit('players','7');await click($('detail'),'Add item');await click($('inspector-actions'),'Save draft');
  const before=await knott.get('games');
  const open=async()=>{await click($('detail'),'Add to Games');return $('inspector').querySelector('.quick-add-dialog');};
  const set=async(d,name,value)=>{const n=d.querySelectorAll('input,textarea,select').find(n=>n.name===name);assert.ok(n,name);n.value=value;await n.fire('input');};
  let d=await open();await set(d,'title','Quick Add draft test');await set(d,'quantity','1');
  await dispatch(documentEvents,'keydown',{key:'s',ctrlKey:true});assert.equal(d.open,true);assert.deepEqual(await knott.get('games'),before);
  const target=await knott.schema('games');target.fields.find(f=>f.name==='notes').description='Changed while modal open';await knott.setSchema('games',target);await settleUI();
  await click(d,'Create & add');assert.match(d.querySelector('.quick-add-status').textContent,/schema changed/);assert.deepEqual(await knott.get('games'),before);await d.fire('cancel');assert.equal(d.open,false);
  d=await open();await set(d,'title','Quick Add draft test');await set(d,'quantity','1');await click(d,'Create & add');assert.equal($('inspector').querySelector('.quick-add-dialog'),null);
  const added=(await knott.get('games')).find(k=>!before.some(old=>old.id===k.id));assert.equal(added.title,'Quick Add draft test');
  assert.equal($('edit-state').textContent,'Draft saved');assert.equal(knott.changes().some(f=>f.path==='data/strings/plays.yaml'),false);
  await $('close').fire('click');await record('Untitled knot');await $('source-tab').fire('click');const text=$('detail').querySelector('textarea').value;assert.ok(text.includes(added.id));assert.match(text,/players: 7/);assert.match(text,/quantity: 1/);assert.match(text,/id: quick-add-draft-test/);await $('form-tab').fire('click');await click($('record-actions'),'Discard draft');assert.ok(await knott.get('games',added.id));
  await knott.resetDrafts();await settleUI();await select('strings','games');
});

await test('Scalar Reference Quick Add stages and links a new Knot while preserving existing values and the old target',async()=>{
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','plays');
  const structure=await knott.schema('plays');structure.fields.find(f=>f.name==='game_id').filters=[{field:'available',operator:'eq',value:true}];
  await knott.setSchema('plays',structure);await settleUI();await select('strings','plays');
  await $('new').fire('click');await edit('game_id','azul');await edit('date','2026-12-26');await edit('players','4');
  const before=await knott.get('games'),queue=JSON.stringify(knott.changes());
  const current=()=> $('detail').querySelectorAll('select').find(n=>n.name==='game_id');
  const trigger=()=> $('detail').querySelectorAll('.quick-add-trigger').find(n=>n.dataset.quickAddField==='game_id');
  const open=async()=>{assert.ok(trigger());assert.equal(trigger().getAttribute('aria-haspopup'),'dialog');await trigger().fire('click');const d=$('inspector').querySelector('.quick-add-dialog');assert.ok(d?.open);assert.equal(d.querySelectorAll('form').length,1);assert.match(d.textContent,/replace the current reference/);return d;};
  const set=async(d,name,value)=>{const n=d.querySelectorAll('input,textarea,select').find(n=>n.name===name);assert.ok(n,name);n.value=value;await n.fire('input');};
  let d=await open();await set(d,'title','Cancelled target');await click(d,'Cancel');assert.equal(document.activeElement,trigger());assert.equal(current().value,'azul');assert.equal(JSON.stringify(knott.changes()),queue);
  d=await open();await click(d,'Create & link');assert.match(d.querySelector('.quick-add-status').textContent,/required/);assert.equal(JSON.stringify(knott.changes()),queue);
  await set(d,'title','Azul');const available=d.querySelectorAll('input').find(n=>n.name==='available');available.checked=false;await available.fire('input');await click(d,'Create & link');assert.match(d.querySelector('.quick-add-status').textContent,/conditions/);assert.equal(current().value,'azul');assert.equal(JSON.stringify(knott.changes()),queue);
  available.checked=true;await available.fire('input');await click(d,'Create & link');assert.equal($('inspector').querySelector('.quick-add-dialog'),null);
  const added=(await knott.get('games')).find(k=>!before.some(old=>old.id===k.id));assert.ok(added);assert.equal(added.title,'Azul');assert.equal(current().value,added.id);assert.ok(current().querySelectorAll('option').some(n=>n.value===added.id));assert.equal(document.activeElement,trigger());
  assert.deepEqual(await knott.get('games','azul'),before.find(k=>k.id==='azul'));assert.equal($('detail').querySelectorAll('input').find(n=>n.name==='players').value,'4');assert.equal($('detail').querySelectorAll('input').find(n=>n.name==='date').value,'2026-12-26');assert.equal(knott.changes().some(f=>f.path==='data/strings/plays.yaml'),false);
  await click($('inspector-actions'),'Mark ready');assert.equal($('inspector').hidden,true);const parent=(await knott.get('plays')).find(k=>k.game_id===added.id);assert.equal(parent.players,4);
  await knott.resetDrafts();await settleUI();await select('strings','games');
});

await test('Scalar Reference Quick Add retains saved draft data and rejects stale target schemas',async()=>{
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','plays');
  await $('new').fire('click');await edit('players','6');await click($('inspector-actions'),'Save draft');
  const before=await knott.get('games');const open=async()=>{await click($('detail'),'Create in Games');return $('inspector').querySelector('.quick-add-dialog');};
  const setTitle=async d=>{const n=d.querySelectorAll('input').find(n=>n.name==='title');n.value='Scalar draft test';await n.fire('input');};
  let d=await open();assert.doesNotMatch(d.textContent,/replace the current reference/);await setTitle(d);
  const target=await knott.schema('games');target.fields.find(f=>f.name==='notes').description='Changed during scalar creation';await knott.setSchema('games',target);await settleUI();
  await click(d,'Create & link');assert.match(d.querySelector('.quick-add-status').textContent,/schema changed/);assert.deepEqual(await knott.get('games'),before);await d.fire('cancel');
  d=await open();await setTitle(d);await click(d,'Create & link');const added=(await knott.get('games')).find(k=>!before.some(old=>old.id===k.id));assert.equal(added.title,'Scalar draft test');assert.equal($('edit-state').textContent,'Draft saved');assert.equal(knott.changes().some(f=>f.path==='data/strings/plays.yaml'),false);
  await $('close').fire('click');await record(added.id);await $('source-tab').fire('click');const source=$('detail').querySelector('textarea').value;assert.ok(source.includes(added.id));assert.match(source,/players: 6/);await $('form-tab').fire('click');await click($('record-actions'),'Discard draft');assert.ok(await knott.get('games',added.id));
  await knott.resetDrafts();await settleUI();await select('strings','games');
});

await test('Settings is a full workspace: navigation retains theme edits, guards departure and restores the previous authoring form',async()=>{
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');await record('Azul');
  const notes=$('detail').querySelectorAll('textarea').find(n=>n.name==='notes');notes.value='Settings keeps this note';await notes.fire('input');notes.focus();
  const before=JSON.stringify(knott.changes());
  try{
    await $('settings-menu').fire('click');assert.equal($('settings-workspace').hidden,false);assert.equal($('project-dialog').open,false);assert.equal($('workspace').hidden,true);assert.equal($('loom-workspace').hidden,true);assert.equal(document.title,'Knott / Settings');assert.equal($('skip-workspace').href,'#settings-workspace');assert.equal($('settings-menu').getAttribute('aria-pressed'),'true');
    await chooseProject('website-theme','editorial');const selector=projectField('website-theme');await $('settings-connections').fire('click');assert.equal($('project-state').textContent,'Unsaved');assert.equal(selector.value,'editorial');assert.equal($('settings-connections').getAttribute('aria-pressed'),'true');
    await $('settings-preferences').fire('click');assert.equal($('project-state').textContent,'Unsaved');assert.equal($('appearance-save').hidden,false);await $('appearance').fire('click');assert.equal(projectField('website-theme'),selector);
    confirmAnswer=false;await $('workbench-view').fire('click');assert.equal($('settings-workspace').hidden,false);assert.equal(selector.value,'editorial');assert.equal(JSON.stringify(knott.changes()),before);
    confirmAnswer=true;await $('workbench-view').fire('click');assert.equal($('settings-workspace').hidden,true);assert.equal($('workspace').hidden,false);assert.equal($('settings-menu').getAttribute('aria-pressed'),'false');assert.equal(notes.value,'Settings keeps this note');assert.equal($('detail').querySelectorAll('textarea').find(n=>n.name==='notes'),notes);assert.equal(document.activeElement,notes);assert.equal(JSON.stringify(knott.changes()),before);
    await $('settings-menu').fire('click');await $('settings-preferences').fire('click');assert.equal($('appearance-save').hidden,true);await $('project-close').fire('click');
  }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');if(!$('inspector').hidden)await $('close').fire('click');await knott.resetDrafts();}
});

await test('Settings provides named Chain connections for new and existing theme contracts, retaining IDs and filtering Action targets',async()=>{
  const id='chain-theme',path=`fabric/themes/${id}/theme.yaml`,chainsPath='fabric/weaves/chains.yaml';await mockTheme(id);
  const action=(id,source)=>({id,name:id,kind:'action',weave:{type:'form',source,control:'button',mode:'create'},connections:{}});
  fixtureOverrides.set(chainsPath,stringify([{id:'chain',name:'Record a play',stages:[action('record','plays')]},{id:'wrong',name:'Other action',stages:[action('create','games')]},{id:'multiple',name:'Multiple writes',stages:[action('first','plays'),action('second','plays')]}]));
  fixtureOverrides.set(path,stringify({format:1,name:'Chain theme',settings:[{key:'plays',label:'Play history',type:'string',default:'plays',group:'content'},{key:'record',label:'Record play',type:'chain',default:'',chainActionSourceSetting:'plays',group:'connections'},{key:'play_chain',label:'Legacy play Chain',type:'text',default:'',legacy:'playChain',group:'connections'}]}));
  try{
    await $('settings-menu').fire('click');await edit('theme-folder',id);await $('theme-add').fire('click');await $('settings-connections').fire('click');
    for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));
    for(const key of ['record','play_chain']){const n=projectField(`theme-setting-${key}`);assert.equal(n.tagName,'SELECT');assert.deepEqual(n.children.map(o=>[o.value,o.textContent]),[['','None'],['chain','Record a play']]);await chooseProject(`theme-setting-${key}`,'chain');}
    await $('settings-content').fire('click');await chooseProject('theme-setting-plays','games');await $('settings-connections').fire('click');const select=projectField('theme-setting-record');assert.ok(select.children.some(o=>o.value==='wrong'));assert.ok(select.children.some(o=>o.value==='chain'&&o.textContent.includes('unavailable')));assert.match(select.parentElement.textContent,/unavailable or targets a different String/);
    await $('settings-content').fire('click');await chooseProject('theme-setting-plays','plays');await $('settings-connections').fire('click');assert.equal(projectField('theme-setting-record').value,'chain');
    assert.deepEqual(knott.changes(),[]);await click($('project-actions'),'Save');assert.equal(projectOpen(),false);const saved=(await knott.config()).fabric.themeSettings[id].settings;assert.equal(saved.record,'chain');assert.equal(saved.play_chain,'chain');assert.deepEqual(knott.changes().map(c=>c.path),['knott.yaml']);
  }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await knott.resetDrafts();clearMockTheme(id);fixtureOverrides.delete(path);fixtureOverrides.delete(chainsPath);}
});

await test('Accessibility is a dedicated local section and preserves pending Website changes',async()=>{
  await knott.resetDrafts();await settleUI();const before=JSON.stringify(knott.changes());
  try{
    await $('settings-menu').fire('click');await chooseProject('website-theme','editorial');await $('settings-accessibility').fire('click');assert.equal($('settings-accessibility').getAttribute('aria-pressed'),'true');assert.equal($('project-state').textContent,'Unsaved');
    await chooseProject('accessibility-motion','off');await chooseProject('accessibility-contrast','high');await chooseProject('accessibility-textSize','largest');await chooseProject('accessibility-typeface','serif');
    assert.equal(document.documentElement.dataset.motion,'off');assert.equal(document.documentElement.dataset.contrast,'high');assert.equal(document.documentElement.dataset.textSize,'largest');assert.equal(document.documentElement.dataset.typeface,'serif');assert.equal(storage.get('knott-a11y-motion'),'off');assert.equal(JSON.stringify(knott.changes()),before);
    await $('appearance').fire('click');assert.equal(projectField('website-theme').value,'editorial');await $('settings-accessibility').fire('click');await chooseProject('accessibility-motion','system');await chooseProject('accessibility-contrast','system');await chooseProject('accessibility-textSize','normal');await chooseProject('accessibility-typeface','system');
  }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await knott.resetDrafts();}
});


await test('Experience is a local preference and preserves pending website settings',async()=>{
  await knott.resetDrafts();await settleUI();const before=JSON.stringify(knott.changes());
  const key=`knott:experience:${projectBase.href}`;
  try{
    await $('settings-menu').fire('click');await chooseProject('website-theme','editorial');
    const nav=$('settings-section-select');nav.focus();nav.value='experience';await nav.fire('change');
    assert.equal(document.activeElement,nav);assert.equal($('project-title').textContent,'Experience');
    assert.equal($('settings-experience').getAttribute('aria-pressed'),'true');assert.equal($('project-state').textContent,'Unsaved');
    assert.equal(selectedExperience(),'advanced');
    assert.deepEqual(experienceRadios().map(r=>[r.type,r.value]),[['radio','basic'],['radio','advanced']]);
    assert.equal($('project-detail').querySelectorAll('.experience-option').length,2);
    const [basic,advanced]=$('project-detail').querySelectorAll('.experience-option');
    assert.doesNotMatch(basic.textContent,/Aggregates and visualisations|Hidden|Visible/);
    assert.match(advanced.textContent,/Aggregates and visualisations/);
    assert.doesNotMatch(advanced.textContent,/Hidden|Visible/);
    assert.ok(basic.querySelectorAll('.experience-feature').length<advanced.querySelectorAll('.experience-feature').length);
    for(const card of [basic,advanced])for(const row of card.querySelectorAll('.experience-feature'))assert.equal(row.querySelector('.icon').dataset.icon,'check');
    await chooseProject('authoring-level','basic');assert.equal(storage.get(key),'basic');assert.equal(JSON.stringify(knott.changes()),before);
    await $('appearance').fire('click');assert.equal(projectField('website-theme').value,'editorial');
    await $('settings-experience').fire('click');assert.equal(selectedExperience(),'basic');
    await $('project-close').fire('click');await $('settings-experience').fire('click');
    assert.equal(selectedExperience(),'basic');assert.equal($('appearance-save').hidden,true);
    await click($('project-detail'),'Restore experience default');assert.equal(selectedExperience(),'advanced');assert.equal(storage.get(key),'advanced');assert.equal(JSON.stringify(knott.changes()),before);
  }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await knott.resetDrafts();}
});

await test('mobile Settings dropdown uses existing sections and restores the active choice when departure is cancelled',async()=>{
  await knott.resetDrafts();await settleUI();const before=JSON.stringify(knott.changes());
  try {
    await $('settings-menu').fire('click');const nav=$('settings-section-select');assert.equal(nav.value,'appearance');
    await chooseProject('website-theme','editorial');nav.focus();nav.value='accessibility';await nav.fire('change');
    assert.equal(nav.value,'accessibility');assert.equal(document.activeElement,nav);assert.equal($('settings-accessibility').getAttribute('aria-pressed'),'true');
    await chooseProject('accessibility-invert','on');await chooseProject('accessibility-contrast','high');await click($('project-detail'),'Restore accessibility defaults');
    assert.equal(projectField('accessibility-invert').value,'off');assert.equal(projectField('accessibility-contrast').value,'system');assert.equal($('project-state').textContent,'Unsaved');
    nav.value='appearance';await nav.fire('change');assert.equal(projectField('website-theme').value,'editorial');
    confirmAnswer=false;nav.value='repository';await nav.fire('change');assert.equal(nav.value,'appearance');assert.equal(projectField('website-theme').value,'editorial');
    nav.value='preferences';await nav.fire('change');await chooseProject('appearance-accent','teal');await chooseProject('appearance-density','compact');await click($('project-detail'),'Restore preference defaults');
    assert.equal(projectField('appearance-accent').value,'monochrome');assert.equal(projectField('appearance-density').value,'comfortable');assert.equal(JSON.stringify(knott.changes()),before);
    confirmAnswer=true;nav.value='repository';await nav.fire('change');assert.equal(nav.value,'repository');assert.equal($('project-title').textContent,'Repository');
  }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await knott.resetDrafts();}
});

await test('Fabric is the third workspace and stages independent Pages without losing edits across navigation',async()=>{
  await knott.resetDrafts();await settleUI();
  try{
    await $('fabric-view').fire('click');const host=$('fabric-workspace');assert.equal(host.hidden,false);assert.equal($('workspace').hidden,true);assert.equal($('loom-workspace').hidden,true);assert.equal(document.title,'Knott / Fabric');assert.equal(document.querySelector('#settings-view'),null);
    await click(host,'New Page');const field=name=>host.querySelectorAll('input,select').find(n=>n.name===name);
    field('page-title').value='Featured games';await field('page-title').fire('input');field('page-path').value='featured-games';await field('page-path').fire('input');
    await $('settings-menu').fire('click');assert.equal(host.hidden,true);await $('project-close').fire('click');assert.equal(host.hidden,false);
    await $('workbench-view').fire('click');await $('fabric-view').fire('click');assert.equal(field('page-title').value,'Featured games');
    await click(host,'Save Page');const pages=(await knott.config()).fabric.pages;assert.equal(pages.length,1);assert.equal(pages[0].path,'featured-games');assert.deepEqual(knott.changes().map(c=>c.path),['knott.yaml']);
    await click(host,'Remove Page');assert.deepEqual((await knott.config()).fabric.pages,[]);
    await knott.setFabric({pages:[{id:'featured',title:'Featured',path:'featured',type:'content',source:{string:'games',knot:(await knott.get('games'))[0].id}}]});
    await assert.rejects(knott.remove('games',(await knott.get('games'))[0].id),/missing Knot|referenced/);
    await assert.rejects(knott.removeString('games'),/used by Page/);
  }finally{confirmAnswer=true;await $('workbench-view').fire('click');await knott.resetDrafts();await settleUI();}
});

await test('Fabric composes saved components, previews without writes, and protects referenced Weaves',async()=>{
  await knott.resetDrafts();await settleUI();
  try{
    await $('fabric-view').fire('click');const host=$('fabric-workspace');
    const field=name=>host.querySelectorAll('input,select').find(n=>n.name===name);
    const set=async(name,value,event='input')=>{const el=field(name);assert.ok(el,name);el.value=value;await el.fire(event);};
    await click(host,'New Page');await set('page-title','Game dashboard');await set('page-path','dashboard');await set('page-page-type','composed','change');
    const add=async id=>{const picker=field('page-add-main');const option=picker.querySelectorAll('option').find(o=>o.textContent.startsWith(id));assert.ok(option,id);picker.value=option.value;await picker.fire('change');const row=picker.parent;await click(row,'Add');};
    await add('Game picker');await add('Available games');
    const up=host.querySelectorAll('button').filter(b=>b.getAttribute('aria-label')==='Move component up').at(-1);await up.fire('click');
    await click(host,'Preview');assert.ok(host.textContent.includes('Game dashboard'));assert.ok(host.textContent.indexOf('Available games')<host.textContent.indexOf('Game picker'));assert.equal(knott.changes().length,0);
    await click(host,'Edit');await click(host,'Save Page');
    const page=(await knott.config()).fabric.pages[0];assert.deepEqual(page.components.map(c=>c.id),['available-games-count','available-game-picker']);
    const weaves=parse(await knott.readFile('fabric/weaves/saved.yaml'));
    await assert.rejects(knott.stageFile('fabric/weaves/saved.yaml',stringify(weaves.filter(w=>w.id!=='available-games-count'))),/missing weave/);
    await click(host,'Remove Page');assert.deepEqual((await knott.config()).fabric.pages,[]);
  }finally{confirmAnswer=true;await $('workbench-view').fire('click');await knott.resetDrafts();await settleUI();}
});

await test('Fabric chooses declared theme layouts and protects a saved Chain used by an Interaction Page',async()=>{
  const contractPath='fabric/themes/index/theme.yaml',templatePath='fabric/themes/index/layouts/interaction.html',chainsPath='fabric/weaves/chains.yaml';
  const chain={id:'choose',name:'Choose players',stages:[{id:'players',name:'Players',kind:'input',outputs:{value:{type:'number'}},connections:{}}]};
  fixtureOverrides.set(contractPath,stringify({format:1,name:'Index',layouts:{page:[{id:'interaction',label:'Interaction shell',template:'layouts/interaction.html',types:['interaction']}]}}));
  fixtureOverrides.set(templatePath,'<!doctype html><html><head><title>Page</title></head><body>{{content}}</body></html>');fixtureOverrides.set(chainsPath,stringify([chain]));
  await knott.resetDrafts();await settleUI();
  try{
    await $('fabric-view').fire('click');const host=$('fabric-workspace');
    const field=name=>host.querySelectorAll('input,select').find(n=>n.name===name);
    const set=async(name,value,event='input')=>{const el=field(name);assert.ok(el,name);el.value=value;await el.fire(event);};
    await click(host,'New Page');await set('page-title','Choose');await set('page-path','choose');await set('page-page-type','interaction','change');
    assert.ok(field('page-theme-layout').children.some(o=>o.value==='interaction'));await set('page-theme-layout','interaction','change');
    const picker=field('page-add-main'),option=picker.querySelectorAll('option').find(o=>o.textContent.startsWith('Choose players'));assert.ok(option);picker.value=option.value;await picker.fire('change');await click(picker.parent,'Add');
    await click(host,'Save Page');const page=(await knott.config()).fabric.pages[0];assert.deepEqual(page.themeLayout,{theme:'index',id:'interaction'});assert.deepEqual(page.components,[{kind:'chain',id:'choose',region:'main'}]);
    await assert.rejects(knott.stageFile(chainsPath,'[]'),/missing chain choose/);await click(host,'Remove Page');assert.deepEqual((await knott.config()).fabric.pages,[]);
  }finally{confirmAnswer=true;await $('workbench-view').fire('click');fixtureOverrides.delete(contractPath);fixtureOverrides.delete(templatePath);fixtureOverrides.delete(chainsPath);await knott.resetDrafts();await settleUI();}
});

await test('Fabric navigation stages named links, preserves unsaved editing and protects linked Pages and Strings',async()=>{
  await knott.resetDrafts();await settleUI();
  try{
    await knott.setFabric({pages:[{id:'history',title:'History',path:'history',type:'collection',source:{string:'plays'}}]});
    await knott.setStringPublishing('games',{enabled:true,path:'games'});
    await $('fabric-view').fire('click');const host=$('fabric-workspace');
    await click(host,'Navigation');await click(host,'Create navigation');await click(host,'Add link');
    const field=name=>host.querySelectorAll('input,select').find(n=>n.name===name);
    const set=async(name,value,event='input')=>{const f=field(name);assert.ok(f,name);f.value=value;await f.fire(event);};
    await set('navigation-label-1','Play history');await set('navigation-target-1','page:history','change');
    await $('settings-menu').fire('click');await $('project-close').fire('click');assert.equal(field('navigation-label-1').value,'Play history');
    confirmAnswer=false;await click(host,'Pages');assert.ok(field('navigation-label-1'));confirmAnswer=true;
    await click(host,'Add link');await set('navigation-label-2','Games');await set('navigation-target-2','string:games','change');
    await click(host,'Add link');await set('navigation-label-3','Reference');await set('navigation-target-3','external','change');await set('navigation-url-3','javascript:alert(1)');
    const before=(await knott.readFile('knott.yaml'));await click(host,'Save Navigation');assert.equal(await knott.readFile('knott.yaml'),before);
    await set('navigation-url-3','https://example.org/');await host.querySelectorAll('button').filter(b=>b.getAttribute('aria-label')==='Move link up').at(-1).fire('click');
    await click(host,'Save Navigation');assert.deepEqual((await knott.config()).fabric.navigation.map(n=>n.label),['Home','Play history','Reference','Games']);assert.deepEqual(knott.changes().map(c=>c.path),['knott.yaml']);
    await assert.rejects(knott.setFabric({pages:[]}),/missing Page/);await assert.rejects(knott.setStringPublishing('games',{enabled:false}),/published String/);
    await click(host,'Use theme default');await click(host,'Save Navigation');assert.equal((await knott.config()).fabric.navigation,undefined);
    await click(host,'Pages');await click(host,'Remove Page');assert.deepEqual((await knott.config()).fabric.pages,[]);
  }finally{confirmAnswer=true;await $('workbench-view').fire('click');await knott.resetDrafts();await settleUI();}
});

await test('Fabric authors and attaches a named Thread with fixed conditions without copying data',async()=>{
  await knott.resetDrafts();await settleUI();
  try{
    await $('fabric-view').fire('click');const host=$('fabric-workspace');await click(host,'Threads');await click(host,'New Thread');await settleUI();
    const field=name=>host.querySelectorAll('input,select').find(n=>n.name===name);
    const set=async(name,value,event='input')=>{const f=field(name);assert.ok(f,name);f.value=value;await f.fire(event);};
    await set('thread-name','Azul only');await click(host,'Add condition');await settleUI();await set('thread-value-0','Azul');
    await click(host,'Save Threads');await settleUI();const threads=(await knott.config()).fabric.threads;assert.equal(threads.length,1);assert.equal(threads[0].id,'azul-only');assert.deepEqual(threads[0].filters,[{field:'title',operator:'eq',value:'Azul'}]);
    await click(host,'Pages');await click(host,'New Page');await set('page-title','Azul page');await set('page-path','azul-page');await set('page-page-thread','azul-only','change');await click(host,'Preview');await settleUI();assert.match(host.textContent,/Azul/);assert.doesNotMatch(host.textContent,/Codenames/);
    await click(host,'Edit');await click(host,'Save Page');await settleUI();assert.equal((await knott.config()).fabric.pages[0].thread,'azul-only');assert.deepEqual(knott.changes().map(c=>c.path),['knott.yaml']);
    await assert.rejects(knott.setFabric({threads:[]}),/missing Thread/);await assert.rejects(knott.removeString('games'),/saved Thread/);
  }finally{confirmAnswer=true;await $('workbench-view').fire('click');await knott.resetDrafts();await settleUI();}
});

await test('Fabric toolbar selects Pages and Threads without losing guarded edits, navigation has a dedicated sticky preview',async()=>{
  await knott.resetDrafts();await settleUI();
  try{
    await knott.setFabric({pages:[{id:'first',title:'First',path:'first-page',type:'collection',source:{string:'games'},layout:'list'},{id:'second',title:'Second',path:'second-page',type:'collection',source:{string:'games'},layout:'table'}]});
    await $('fabric-view').fire('click');await settleUI();const host=$('fabric-workspace');await click(host,'Pages');
    const field=name=>host.querySelectorAll('input,select').find(n=>n.name===name);
    const picker=field('fabric-page-picker');assert.ok(picker);assert.equal(picker.querySelector('optgroup').label,'Collection');
    assert.equal(host.querySelector('.fabric-toolbar').querySelectorAll('button').find(b=>b.textContent==='Threads').querySelector('.icon').dataset.icon,'spool');
    const title=field('page-title');title.value='Unsaved first';await title.fire('input');confirmAnswer=false;picker.value='second';await picker.fire('change');assert.equal(picker.value,'first');assert.equal(field('page-title').value,'Unsaved first');
    confirmAnswer=true;picker.value='second';await picker.fire('change');assert.equal(field('page-title').value,'Second');
    await click(host,'Navigation');assert.equal(host.dataset.mode,'navigation');assert.equal(host.querySelector('.fabric-page-list').hidden,true);
    await click(host,'Create navigation');const sticky=host.querySelector('.fabric-navigation-sticky');assert.ok(sticky);assert.match(sticky.textContent,/Home/);
    const label=field('navigation-label-0');label.value='Shelf';await label.fire('input');assert.match(sticky.textContent,/Shelf/);
    await click(host,'Threads');await click(host,'New Thread');await settleUI();assert.ok(field('fabric-thread-picker'));
    assert.equal(host.querySelectorAll('button').find(b=>b.textContent==='Remove Thread').querySelector('.icon').dataset.icon,'trash');
    assert.equal(host.querySelectorAll('button').find(b=>b.textContent==='Save Threads').querySelector('.icon').dataset.icon,'floppy-disk');
    const css=await readFile(new URL('../workbench/styles/workbench.css',import.meta.url),'utf8');assert.match(css,/@media\(max-width:900px\)[\s\S]*?\.fabric-page-list \{ display:none; \}/);assert.match(css,/\.fabric-navigation-sticky \{ position:sticky; top:0;/);
  }finally{confirmAnswer=true;await $('workbench-view').fire('click');await knott.resetDrafts();await settleUI();}
});

await test('Fabric placements own their Thread checkboxes and all primary authoring actions stay in the toolbar',async()=>{
  await knott.resetDrafts();await settleUI();
  try{
    await $('fabric-view').fire('click');await settleUI();const previous=$('fabric-workspace');await click(previous,'Pages');await $('workbench-view').fire('click');
    await knott.setFabric({threads:[{id:'all-games',name:'All games',source:'games',filters:[]}],pages:[{id:'stats',title:'Statistics',path:'stats',type:'composed',source:{},thread:'all-games',components:[{kind:'weave',id:'available-games-count',region:'main',thread:true},{kind:'weave',id:'available-game-picker',region:'main'}]}]});
    await $('fabric-view').fire('click');await settleUI();const host=$('fabric-workspace');await click(host,'Pages');
    const picker=host.querySelectorAll('select').find(n=>n.name==='fabric-page-picker');picker.value='stats';await picker.fire('change');
    const toolbar=()=>host.querySelector('.fabric-toolbar'),actions=()=>toolbar().querySelector('.fabric-toolbar-actions');
    const has=(node,text)=>node.querySelectorAll('button').some(b=>b.textContent===text);
    assert.ok(has(actions(),'Save Page'));assert.ok(has(actions(),'Discard'));assert.ok(has(actions(),'Remove Page'));
    const placements=host.querySelectorAll('.fabric-placement');assert.equal(placements.length,2);
    assert.equal(placements[0].querySelector('input').checked,true);assert.equal(placements[1].querySelector('input').checked,false);
    for(const placement of placements){assert.ok(placement.querySelector('.checkbox-label'));assert.equal(placement.querySelectorAll('input').length,1);}
    const second=placements[1].querySelector('input');second.checked=true;await second.fire('change');await click(toolbar(),'Save Page');await settleUI();
    assert.deepEqual((await knott.config()).fabric.pages[0].components.map(c=>c.thread),[true,true]);
    await click(host,'Navigation');assert.ok(has(toolbar(),'Create navigation'));await click(toolbar(),'Create navigation');assert.ok(has(toolbar(),'Add link'));assert.ok(has(actions(),'Save Navigation'));assert.ok(has(actions(),'Use theme default'));
    await click(toolbar(),'Add link');assert.equal(host.querySelectorAll('input').filter(n=>n.name?.startsWith('navigation-label-')).length,2);
    await click(host,'Threads');assert.ok(has(toolbar(),'New Thread'));assert.ok(has(actions(),'Remove Thread'));assert.ok(has(actions(),'Save Threads'));await settleUI();await click(host,'Add condition');await settleUI();assert.ok(has(host.querySelector('.fabric-page-detail'),'Add condition'));
    const css=await readFile(new URL('../workbench/styles/workbench.css',import.meta.url),'utf8');const ui=await readFile(new URL('../workbench/styles/ui.css',import.meta.url),'utf8');
    assert.match(css,/\.fabric-placement\+\.fabric-placement[^\{]*\{ border-top:1px solid var\(--border\)/);assert.doesNotMatch(css,/\.fabric-thread-check input[^}]*width:auto/);assert.match(ui,/input\[type=checkbox\] \{ width:16px; min-width:16px; max-width:16px; height:16px; min-height:16px; max-height:16px;/);assert.match(ui,/select optgroup \{ font-weight:700/);assert.match(ui,/select option \{ font-weight:400/);
  }finally{confirmAnswer=true;await $('workbench-view').fire('click');await knott.resetDrafts();await settleUI();}
});

await test('Processing feedback keeps the message and icon in place while measured progress changes',async()=>{
  const {processingStatus}=await import('../workbench/processing.js');
  const view=processingStatus({title:'Reviewing',detail:'Checking files'});const symbol=view.node.querySelector('.icon'),message=view.node.querySelector('.processing-message'),progress=view.node.querySelector('progress');
  assert.equal(progress.hidden,true);assert.equal(message.textContent,'ReviewingChecking files');assert.equal(message.querySelector('progress'),null);
  view.set({title:'Reviewing',detail:'Checking files',checked:2,total:4});assert.equal(view.node.querySelector('.icon'),symbol);assert.equal(view.node.querySelector('.processing-message'),message);assert.equal(progress.hidden,false);assert.equal(progress.getAttribute('value'),'2');
  view.set({state:'success',title:'Review complete'});assert.equal(progress.hidden,true);assert.equal(symbol.dataset.icon,'circle-check');
  const css=await readFile(new URL('../workbench/styles/ui.css',import.meta.url),'utf8');assert.match(css,/\.processing-status>\.icon \{ grid-column:1; grid-row:1;/);assert.match(css,/\.processing-message \{ grid-column:2; grid-row:1;/);assert.match(css,/\.processing-status\[data-state="working"\] > \.icon \{ color:var\(--accent\)/);assert.match(css,/\.processing-status progress \{[^}]*color:var\(--accent\)/);
});

await test('Basic Workbench hides new bulk sessions, but preserves existing inspector and selection edits',async()=>{
  const change=async level=>{await $('settings-experience').fire('click');await chooseProject('authoring-level',level);await $('project-close').fire('click');};
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');
  try{
    const before=JSON.stringify(knott.changes());
    await record('Azul');await edit('notes','Unfinished across experience switch');
    const control=$('detail').querySelectorAll('textarea').find(n=>n.name==='notes');
    await change('basic');assert.equal($('select-mode').hidden,true);assert.equal($('inspector').hidden,false);assert.equal(control.value,'Unfinished across experience switch');assert.ok($('detail').contains(control));assert.equal($('source-tab').hidden,false);
    assert.equal(JSON.stringify(knott.changes()),before);
    await $('close').fire('click');await $('select-mode').fire('click');assert.equal($('selection-bar').hidden,true);
    await mode('strings');assert.equal($('select-mode').hidden,true);
    await change('advanced');assert.equal($('select-mode').hidden,false);
    await mode('knots');await $('select-mode').fire('click');
    const pick=$('records').querySelectorAll('.selection-control').find(n=>n.getAttribute('aria-label')==='Select Azul');assert.ok(pick);await pick.fire('click');
    await change('basic');assert.equal($('select-mode').hidden,false);assert.match($('selection-bar').textContent,/1 selected/);
    await $('select-mode').fire('click');assert.equal($('select-mode').hidden,true);assert.equal($('selection-bar').hidden,true);
    assert.equal(JSON.stringify(knott.changes()),before);
  }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await change('advanced');await select('strings','games');await mode('knots');await knott.resetDrafts();await settleUI();}
});

await test('Basic Workbench preserves advanced Relation definitions when editing ordinary Fields',async()=>{
  const change=async level=>{await $('settings-experience').fire('click');await chooseProject('authoring-level',level);await $('project-close').fire('click');};
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');
  const original=await knott.schema('games');const relation={name:'play_records',label:'Play records',type:'relation',string:'plays',reference:'game_id',perKnot:true,hideEmpty:true,filters:[{field:'players',operator:'gte',value:2}]};
  try{
    await knott.setSchema('games',{...original,fields:[...original.fields,relation]});await settleUI();await select('strings','games');
    await change('basic');await record('Azul');assert.match($('detail').textContent,/Play records/);assert.ok($('detail').querySelectorAll('input').some(n=>n.name==='relationVisibility-play_records'));await $('close').fire('click');
    await mode('strings');await record('Play records');assert.match($('detail').textContent,/Switch to Advanced/);assert.equal($('source-tab').hidden,true);assert.ok($('detail').querySelectorAll('input').every(n=>n.readOnly));assert.ok(!$('detail').querySelectorAll('button').some(n=>n.textContent==='Remove field'));await $('close').fire('click');
    await record('Notes');const type=$('detail').querySelectorAll('select').find(n=>n.children.some(o=>o.value==='structured-list'));assert.ok(type);assert.ok(!type.children.some(o=>o.value==='relation'));assert.ok(type.children.some(o=>o.value==='reference'));
    const label=$('detail').querySelectorAll('input')[0];label.value='Observation notes';await label.fire('input');await click($('inspector-actions'),'Save');
    const updated=await knott.schema('games');assert.deepEqual(updated.fields.find(f=>f.name===relation.name),relation);assert.equal(updated.fields.find(f=>f.name==='notes').label,'Observation notes');
    await change('advanced');await record('Play records');assert.equal($('source-tab').hidden,false);assert.ok($('detail').querySelectorAll('select').some(n=>n.children.some(o=>o.value==='relation')));assert.ok($('detail').querySelectorAll('button').some(n=>n.textContent==='Remove field'));
  }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await change('advanced');await mode('knots');await knott.resetDrafts();await settleUI();await select('strings','games');}
});

await test('Switching to Basic keeps unfinished schema Source and hides the tab after returning to Form',async()=>{
  const change=async level=>{await $('settings-experience').fire('click');await chooseProject('authoring-level',level);await $('project-close').fire('click');};
  await knott.resetDrafts();await settleUI();await mode('knots');await select('strings','games');
  try{
    await mode('strings');await record('Notes');await $('source-tab').fire('click');
    const source=$('detail').querySelector('textarea'),original=await knott.schema('games');const edited=structuredClone(original);edited.fields.find(f=>f.name==='notes').description='Unfinished schema source';source.value=stringify(edited);await source.fire('input');
    const before=JSON.stringify(knott.changes());await change('basic');assert.equal($('source-tab').hidden,false);assert.ok($('detail').contains(source));assert.equal(source.value,stringify(edited));assert.equal(JSON.stringify(knott.changes()),before);
    await $('form-tab').fire('click');assert.equal($('source-tab').hidden,true);assert.ok($('detail').querySelectorAll('textarea').some(n=>n.value==='Unfinished schema source'));
    await $('source-tab').fire('click');assert.equal($('source-tab').hidden,true);assert.equal($('detail').querySelector('#yaml-source'),null);
    await change('advanced');assert.equal($('source-tab').hidden,false);await $('source-tab').fire('click');assert.deepEqual(parse($('detail').querySelector('textarea').value),edited);assert.equal(JSON.stringify(knott.changes()),before);
  }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await change('advanced');await mode('knots');await knott.resetDrafts();await settleUI();await select('strings','games');}
});

await test('Basic Fabric preserves connected Pages and advanced saved components while permitting ordinary edits',async()=>{
 const change=async level=>{await $('settings-experience').fire('click');await chooseProject('authoring-level',level);await $('project-close').fire('click');};
 const path='fabric/weaves/saved.yaml',chainPath='fabric/weaves/chains.yaml';
 const aggregate={id:'stats',name:'Play statistics',type:'aggregate',source:'games',aggregate:{operation:'count',groupBy:'min_players'},chart:'bar'};
 const chain={id:'choose',name:'Choose players',stages:[{id:'players',name:'Players',kind:'input',outputs:{value:{type:'number'}},connections:{}}]};
 await knott.resetDrafts();await settleUI();
 const saved=parse(await knott.readFile(path));fixtureOverrides.set(path,stringify([...saved,aggregate]));fixtureOverrides.set(chainPath,stringify([chain]));
 try{
   await $('fabric-view').fire('click');const host=$('fabric-workspace');await click(host,'Pages');await $('workbench-view').fire('click');
   await knott.setFabric({threads:[{id:'all-games',name:'All games',source:'games',filters:[]}],pages:[{id:'stats',title:'Statistics',path:'stats',type:'composed',source:{},thread:'all-games',components:[{kind:'weave',id:'stats',region:'main',thread:true},{kind:'chain',id:'choose',region:'main'}]}]});
   await $('fabric-view').fire('click');await settleUI();await click(host,'Pages');const field=name=>host.querySelectorAll('input,select').find(n=>n.name===name);
   const before=structuredClone((await knott.config()).fabric),changes=JSON.stringify(knott.changes());
   await change('basic');assert.ok(!host.querySelectorAll('button').some(b=>b.textContent==='Threads'));assert.equal(field('page-page-thread').readOnly,true);assert.equal(field('page-page-thread').value,'All games');
   assert.match(host.textContent,/Play statistics/);assert.match(host.textContent,/Choose players/);const checkbox=host.querySelector('.fabric-placement').querySelector('input');assert.equal(checkbox.checked,true);assert.equal(checkbox.disabled,true);
   assert.equal(JSON.stringify(knott.changes()),changes);
   const type=field('page-page-type');type.value='collection';await type.fire('change');assert.equal(field('page-page-type').value,'composed');assert.match($('toast-message').textContent,/Switch to Advanced/);
   const title=field('page-title');title.value='Updated statistics';await title.fire('input');await click(host,'Save Page');await settleUI();
   const after=(await knott.config()).fabric;assert.deepEqual(after,{...before,pages:[{...before.pages[0],title:'Updated statistics'}]});
   await change('advanced');assert.ok(host.querySelectorAll('button').some(b=>b.textContent==='Threads'));assert.equal(field('page-page-thread').tagName,'SELECT');assert.equal(host.querySelector('.fabric-placement').querySelector('input').disabled,false);
   await click(host,'Threads');await settleUI();const name=field('thread-name');name.value='Pending thread name';await name.fire('input');const pending=JSON.stringify(knott.changes());
   await change('basic');assert.equal(host.dataset.mode,'threads');assert.ok(host.contains(name));assert.equal(name.value,'Pending thread name');assert.equal(JSON.stringify(knott.changes()),pending);
   await click(host,'Save Threads');await settleUI();assert.equal(host.dataset.mode,'pages');assert.ok(!host.querySelectorAll('button').some(b=>b.textContent==='Threads'));assert.equal((await knott.config()).fabric.threads[0].name,'Pending thread name');assert.deepEqual((await knott.config()).fabric.pages,after.pages);
 }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await change('advanced');await $('workbench-view').fire('click');fixtureOverrides.delete(path);fixtureOverrides.delete(chainPath);await knott.resetDrafts();await settleUI();}
});

await test('Basic Settings removes specialised options from both navigation surfaces without discarding hidden edits',async()=>{
 const id='experience-theme',path=`fabric/themes/${id}/theme.yaml`;await mockTheme(id);fixtureOverrides.set(path,stringify({format:1,name:'Experience theme',settings:[{key:'title',label:'Title',type:'text',default:'Original',group:'appearance'},{key:'count',label:'Count',type:'number',default:5,group:'advanced'}]}));
 await knott.resetDrafts();await settleUI();
 try{
   await $('appearance').fire('click');await edit('theme-folder',id);await $('theme-add').fire('click');await settleUI();
   await $('settings-advanced').fire('click');await edit('theme-setting-count','8');await $('settings-experience').fire('click');const before=JSON.stringify(knott.changes());await chooseProject('authoring-level','basic');
   const hidden=['connections','mappings','advanced','configuration'],selector=$('settings-section-select'),options=()=>selector.querySelectorAll('option').map(o=>o.value);
   for(const key of hidden){assert.equal($(key==='configuration'?key:`settings-${key}`).hidden,true);assert.ok(!options().includes(key));}
   for(const key of ['experience','preferences','accessibility','local-lock','appearance','content','regions','repository','publishing','drafts','updates'])assert.ok(options().includes(key),key);
   assert.equal(JSON.stringify(knott.changes()),before);assert.equal($('project-state').textContent,'Unsaved');selector.value='advanced';await selector.fire('change');assert.equal(selector.value,'experience');await $('configuration').fire('click');assert.equal($('project-title').textContent,'Experience');
   await $('appearance').fire('click');await edit('theme-setting-title','Basic title');await click($('project-actions'),'Save');assert.deepEqual((await knott.config()).fabric.themeSettings[id].settings,{title:'Basic title',count:8});
   await $('settings-experience').fire('click');await chooseProject('authoring-level','advanced');for(const key of hidden){assert.equal($(key==='configuration'?key:`settings-${key}`).hidden,false);assert.ok(options().includes(key));}
   await $('settings-advanced').fire('click');await settleUI();assert.equal(Number(projectField('theme-setting-count').value),8);
 }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await $('settings-experience').fire('click');await chooseProject('authoring-level','advanced');await $('project-close').fire('click');await knott.resetDrafts();clearMockTheme(id);fixtureOverrides.delete(path);await settleUI();}
});

await test('Storage is informational and available in both authoring levels without staging changes',async()=>{
 const before=JSON.stringify(knott.changes());
 await $('storage-settings').fire('click');assert.equal($('project-title').textContent,'Storage');assert.match($('project-detail').textContent,/Active for this authoring project/);assert.match($('project-detail').textContent,/Standalone Fabric applications/);assert.match($('project-detail').textContent,/Inspect application backup/);assert.equal($('project-detail').querySelectorAll('input').length,0);assert.equal($('storage-settings').hidden,false);assert.equal(JSON.stringify(knott.changes()),before);await $('project-close').fire('click');
});

await test('Loom authors a related selection from existing Reference and Relation Fields, preserving it in Basic',async()=>{
 const change=async level=>{await $('settings-experience').fire('click');await chooseProject('authoring-level',level);await $('project-close').fire('click');};
 await knott.resetDrafts();await settleUI();const path=(await knott.config()).weaves;
 try{
  const games=await knott.schema('games'),plays=await knott.schema('plays');games.fields.push({name:'base_game',type:'reference',string:'games'},{name:'expansions',label:'Expansions',type:'relation',string:'games',reference:'base_game'});plays.fields.push({name:'expansions_used',label:'Expansions used',type:'structured-list',fields:[{name:'game',type:'reference',string:'games',required:true}]});
  await knott.setSchema('games',games);await knott.setSchema('plays',plays);
  const saved=parse(await knott.readFile(path));await knott.stageFile(path,stringify([...saved,{id:'contextual-test',name:'Contextual test',type:'form',source:'plays',fields:['game_id','date','players']}]));await $('loom-view').fire('click');await settleUI();await select('loom-weave','contextual-test');
  const host=$('loom-workspace'),field=name=>host.querySelectorAll('input,select').find(n=>n.name===name);
  const choice=field('relatedSelection');assert.ok(choice);assert.ok(choice.children.some(o=>o.value==='expansions_used/game_id/expansions'));choice.value='expansions_used/game_id/expansions';await choice.fire('change');const initial=field('relatedInitial');initial.value='all';await initial.fire('change');await $('loom-save').fire('click');await settleUI();
  const config=parse(await knott.readFile(path)).find(w=>w.id==='contextual-test');assert.deepEqual(config.relatedSelection,{field:'expansions_used',via:'game_id',relation:'expansions',initial:'all'});
  const before=JSON.stringify(knott.changes());await change('basic');await settleUI();assert.equal(field('relatedSelection'),undefined);assert.match(host.textContent,/Advanced/);assert.equal(JSON.stringify(knott.changes()),before);await change('advanced');await settleUI();assert.equal(field('relatedSelection').value,'expansions_used/game_id/expansions');
 }finally{confirmAnswer=true;if(projectOpen())await $('project-close').fire('click');await change('advanced');await $('workbench-view').fire('click');await knott.resetDrafts();await settleUI();}
});
