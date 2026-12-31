// Native-like form events and schema/core integration; browser layout is separate.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createKnott} from '../core/knott.js';
import {parse, stringify} from '../core/yaml.js';
import {validateWeave, mountWeave, mountWeaves, generateSnippet} from '../../fabric/weaves/runtime.js';

export class InputElement {
  constructor(tag, ownerDocument) { this.tagName=tag.toUpperCase(); this.ownerDocument=ownerDocument; this.children=[]; this.dataset={}; this.attributes={}; this.events=new Map(); this._text=''; this._value=''; this.className=''; this.checked=false; this.hidden=false; this.disabled=false; }
  set textContent(value) { this._text=String(value); this.children=[]; }
  get textContent() { return this._text+this.children.map(node=>node.textContent).join(''); }
  set value(value) { this._value=String(value); }
  get value() { return this._value; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this._text=''; this.children=[]; this.append(...nodes); }
  setAttribute(name,value) { this.attributes[name]=String(value); }
  matches(selector) {
    if(selector==='[data-knott-weave]')return Object.hasOwn(this.dataset,'knottWeave');
    if(selector==='script[data-knott-config]')return this.tagName==='SCRIPT'&&Object.hasOwn(this.attributes,'data-knott-config');
    if(selector.startsWith('.'))return this.className.split(' ').includes(selector.slice(1));
    return this.tagName===selector.toUpperCase();
  }
  querySelectorAll(selector) { const values=this.children.flatMap(node=>[...(node.matches(selector)?[node]:[]),...node.querySelectorAll(selector)]); return {length:values.length,[Symbol.iterator]:()=>values[Symbol.iterator](),forEach:fn=>values.forEach(fn)}; }
  querySelector(selector) { return [...this.querySelectorAll(selector)][0]||null; }
  addEventListener(type,listener) { const listeners=this.events.get(type)||new Set();listeners.add(listener);this.events.set(type,listeners); }
  removeEventListener(type,listener) { this.events.get(type)?.delete(listener); }
  async fire(type) { const event={target:this,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}}; for(const listener of this.events.get(type)||[])await listener(event); return event; }
}
export const inputDocument={createElement(tag){return new InputElement(tag,inputDocument);}};
const root=()=>inputDocument.createElement('section');
const base=new URL('https://example.test/collection/');
const fixtures=new URL('./fixtures/project/',import.meta.url);
const paths=['knott.yaml','data/schemas/games.yaml','data/schemas/plays.yaml','data/strings/games.yaml','data/strings/plays.yaml','fabric/weaves/saved.yaml'];
export async function inputProject() {
  const files=new Map(await Promise.all(paths.map(async path=>[path,await readFile(new URL(path,fixtures),'utf8')])));
  const storageData=new Map(); let fail=false;
  const storage={getItem:key=>storageData.get(key)??null,setItem:(key,value)=>{if(fail)throw new Error('Quota');storageData.set(key,value);},removeItem:key=>storageData.delete(key)};
  const fetcher=async url=>{const path=new URL(url).pathname.slice(base.pathname.length);return {ok:files.has(path),status:files.has(path)?200:404,text:async()=>files.get(path)||''};};
  const create=(options={})=>createKnott({base,fetcher,storage,...options});
  return {files,create,store:create(),storage,storageData,failStorage(value){fail=value;}};
}
const control=(node,name)=>['input','select','textarea'].flatMap(tag=>[...node.querySelectorAll(tag)]).find(item=>item.name===name);
const button=(node,text)=>[...node.querySelectorAll('button')].find(item=>item.textContent===text);
const message=node=>node.querySelector('.knott-weave-status').textContent;
async function enter(node,name,value) { const input=control(node,name); assert.ok(input,`Missing field ${name}`); if(input.type==='checkbox')input.checked=value;else input.value=value;await input.fire('input'); }
const submit=node=>node.querySelector('form').fire('submit');
async function until(predicate) { for(let i=0;i<100;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,2));}assert.fail('State did not settle'); }
const createConfig={type:'form',source:'plays',name:'Log a play'};

test('input configurations validate selected fields, actions and omitted required defaults',()=>{
  const schema={fields:[{name:'title',type:'text',required:true},{name:'available',type:'boolean',required:true,default:false}]};
  assert.equal(validateWeave({type:'form',source:'games',fields:['title']},schema).type,'form');
  assert.throws(()=>validateWeave({type:'form',source:'games',fields:['available']},schema),/Include title/);
  assert.throws(()=>validateWeave({type:'form',source:'games',fields:[]},schema),/at least one/);
  assert.throws(()=>validateWeave({type:'form',source:'games',fields:['title','title']},schema),/duplicates|only once/);
  assert.throws(()=>validateWeave({type:'form',source:'games',fields:['missing']},schema),/Input field not found/);
  assert.throws(()=>validateWeave({type:'form',source:'games',mode:'delete'},schema),/create or update/);
  assert.throws(()=>validateWeave({type:'form',source:'games',targetId:''},schema),/valid knot ID/);
  assert.equal(validateWeave({type:'form',source:'games',mode:'update',fields:['available']},schema).mode,'update');
  const inactive={type:'form',source:'games',fields:['title'],display:'removed_field',filters:[{field:'old_number',operator:'gte',value:null}]};
  assert.equal(validateWeave(inactive,schema),inactive);
  assert.throws(()=>validateWeave({...inactive,mode:'update'},schema),/Result field not found/);
  assert.throws(()=>validateWeave({...inactive,type:'filter'},schema),/Result field not found/);
  assert.match(generateSnippet({type:'form',source:'games'}),/mountWeaves\(document, \{ knott, writer: knott \}\)/);
});

test('a play form saves one typed, referenced draft and requires New entry before another create',async()=>{
  const {store,create}=await inputProject(),node=root(),count=(await store.get('plays')).length;
  const dispose=await mountWeave(node,{knott:create({storage:null}),writer:store,config:createConfig,basePath:'/collection/'});
  assert.equal(control(node,'game_id').querySelector('option').textContent,'Choose…');
  assert.ok([...control(node,'game_id').querySelectorAll('option')].some(option=>option.value==='azul'&&option.textContent==='Azul'));
  await enter(node,'game_id','azul');await enter(node,'date','2026-12-06');await enter(node,'players','3');
  await Promise.all([submit(node),submit(node)]);
  assert.equal((await store.get('plays')).length,count+1);
  const saved=(await store.get('plays')).at(-1); assert.equal(saved.game_id,'azul');assert.equal(saved.players,3);assert.equal(saved.date,'2026-12-06');
  assert.equal((await create().get('plays')).at(-1).id,saved.id);
  assert.equal((await create({storage:null}).get('plays')).length,count);
  assert.match(message(node),/Draft saved in this browser/);assert.equal(button(node,'Save draft').disabled,true);
  await submit(node);assert.equal((await store.get('plays')).length,count+1);
  assert.equal(node.querySelector('a').href,'/collection/knott/');
  await button(node,'New entry').fire('click');assert.equal(control(node,'date').value,'');assert.equal(button(node,'Save draft').disabled,false);
  dispose();assert.equal(node.textContent,'');
});

test('typed validation, invalid references and impossible dates keep form input without drafts',async()=>{
  const {store}=await inputProject(),node=root();await mountWeave(node,{knott:store,writer:store,config:createConfig});
  await submit(node);assert.match(message(node),/Game is required/);assert.equal(store.status().dirtyCount,0);
  await enter(node,'game_id','missing');await enter(node,'date','2026-12-06');await submit(node);
  assert.match(message(node),/referenced knot missing/);assert.equal(control(node,'game_id').value,'missing');
  await enter(node,'game_id','azul');await enter(node,'date','2026-02-30');await submit(node);assert.match(message(node),/valid calendar date/);
  await enter(node,'date','2026-12-06');await enter(node,'players','0');await submit(node);assert.match(message(node),/at least 1/);
  assert.equal(control(node,'players').value,'0');assert.equal(store.status().dirtyCount,0);
});

test('all existing field types round trip and required false booleans are valid',async()=>{
  const {files,create}=await inputProject(),manifest=parse(files.get('knott.yaml'));
  manifest.strings.entries={label:'Entries',data:'data/strings/entries.yaml',schema:'data/schemas/entries.yaml'};files.set('knott.yaml',stringify(manifest));files.set('data/strings/entries.yaml','[]\n');
  const fields=[{name:'title',type:'text',required:true},{name:'body',type:'markdown'},{name:'notes',type:'textarea'},{name:'website',type:'url'},{name:'image',type:'image'},{name:'category',type:'select',options:['A','B']},{name:'tags',type:'list'},{name:'active',type:'boolean',required:true},{name:'hidden_default',type:'number',required:true,default:4}];
  files.set('data/schemas/entries.yaml',stringify({fields}));const store=create(),node=root();
  await mountWeave(node,{knott:store,writer:store,config:{type:'form',source:'entries',fields:fields.slice(0,-1).map(field=>field.name)}});
  await enter(node,'title','<script>text</script>');await enter(node,'body','# Heading');await enter(node,'notes','One\nTwo');await enter(node,'website','https://example.test');await enter(node,'image','fabric/media/cover.jpg');await enter(node,'category','B');await enter(node,'tags',' first \n\nsecond');
  assert.equal(control(node,'active').required,false);await submit(node);
  const record=(await store.get('entries'))[0];assert.equal(record.active,false);assert.deepEqual(record.tags,['first','second']);assert.equal(record.hidden_default,4);assert.equal(record.title,'<script>text</script>');assert.equal(record.body,'# Heading');assert.equal(record.notes,'One\nTwo');assert.equal(record.website,'https://example.test');assert.equal(record.category,'B');assert.equal(record.image,'fabric/media/cover.jpg');assert.equal(node.querySelector('script'),null);
});

test('preview checks create and update input without calling add or update',async()=>{
  const {store}=await inputProject();let writes=0;
  const read={...store,add(){writes++;throw new Error('Unexpected write');},update(){writes++;throw new Error('Unexpected write');}};
  const node=root();await mountWeave(node,{knott:read,writer:()=>{throw new Error('Preview must not resolve writer');},preview:true,config:createConfig});
  await enter(node,'game_id','azul');await enter(node,'date','2026-12-06');await submit(node);
  assert.match(message(node),/Input is valid.*no draft was saved/);assert.equal(writes,0);assert.equal(store.status().dirtyCount,0);assert.equal(button(node,'Save draft'),undefined);assert.equal(button(node,'Check input').disabled,false);
  const edit=root();await mountWeave(edit,{knott:read,preview:true,config:{type:'form',source:'games',mode:'update',targetId:'azul',fields:['notes']}});
  await enter(edit,'notes','Preview notes');await submit(edit);assert.match(message(edit),/Input is valid/);assert.equal(writes,0);assert.notEqual((await store.get('games','azul')).notes,'Preview notes');
});

test('updates preserve hidden data and merge unrelated edits, then show the returned values',async()=>{
  const {store}=await inputProject();await store.update('games','azul',{slug:'azul-path',entryOnly:true,custom:{keep:7},notes:'Original'});
  const node=root();await mountWeave(node,{knott:store,writer:store,config:{type:'form',source:'games',mode:'update',targetId:'azul',fields:['notes','available']}});
  await enter(node,'notes','A new note');await store.update('games','azul',{available:false,min_players:2});
  await submit(node);assert.match(message(node),/Draft saved/);
  const record=await store.get('games','azul');assert.equal(record.notes,'A new note');assert.equal(record.available,false);assert.equal(record.min_players,2);assert.equal(record.id,'azul');assert.equal(record.slug,'azul-path');assert.equal(record.entryOnly,true);assert.deepEqual(record.custom,{keep:7});
  assert.equal(control(node,'available').checked,false);
  await enter(node,'available',true);await submit(node);assert.equal((await store.get('games','azul')).available,true);
});

test('successful update sync keeps a newly referenced ID selectable without replacing the field',async()=>{
  const {store}=await inputProject(),node=root();
  await mountWeave(node,{knott:store,writer:store,config:{type:'form',source:'plays',mode:'update',targetId:'play-01',fields:['game_id','date']}});
  const reference=control(node,'game_id');await enter(node,'date','2026-12-06');
  const added=await store.add('games',{title:'Added elsewhere'});
  await store.update('plays','play-01',{game_id:added.id});
  assert.ok(![...reference.querySelectorAll('option')].some(option=>option.value===added.id));
  await submit(node);assert.match(message(node),/Draft saved/);
  const saved=await store.get('plays','play-01');assert.equal(saved.game_id,added.id);assert.equal(saved.date,'2026-12-06');
  assert.equal(control(node,'game_id'),reference);assert.equal(reference.value,added.id);
  assert.ok([...reference.querySelectorAll('option')].some(option=>option.value===added.id));
  await button(node,'Refresh choices').fire('click');assert.equal(reference.value,added.id);
  assert.ok([...reference.querySelectorAll('option')].some(option=>option.value===added.id&&option.textContent==='Added elsewhere'));
});

test('a stale edit retains typed values and Reload entry explicitly retrieves the newer value',async()=>{
  const {store}=await inputProject(),node=root();await mountWeave(node,{knott:store,writer:store,config:{type:'form',source:'games',mode:'update',targetId:'azul',fields:['notes']}});
  await enter(node,'notes','My input');await store.update('games','azul',{notes:'Newer edit'});await submit(node);
  assert.match(message(node),/newer edit.*input is kept/);assert.equal(control(node,'notes').value,'My input');assert.equal((await store.get('games','azul')).notes,'Newer edit');
  await button(node,'Reload entry').fire('click');assert.equal(control(node,'notes').value,'Newer edit');
  await enter(node,'notes','Reconciled');await submit(node);assert.equal((await store.get('games','azul')).notes,'Reconciled');
});

test('update targets honour selected IDs and conditions and recheck eligibility at submit',async()=>{
  const {store}=await inputProject(),node=root();const config={type:'form',source:'games',mode:'update',fields:['notes'],selectedIds:['azul','wingspan'],filters:[{field:'available',operator:'eq',value:true}]};
  await mountWeave(node,{knott:store,writer:store,config});
  const target=control(node,'knott-entry');assert.deepEqual([...target.querySelectorAll('option')].map(option=>option.value),['','azul','wingspan']);assert.equal(button(node,'Save draft').disabled,true);
  target.value='azul';await target.fire('change');await enter(node,'notes','Should stay here');await store.update('games','azul',{available:false});await submit(node);
  assert.match(message(node),/no longer matches.*input is kept/);assert.equal(control(node,'notes').value,'Should stay here');assert.notEqual((await store.get('games','azul')).notes,'Should stay here');
  const missing=root();await mountWeave(missing,{knott:store,writer:store,config:{...config,targetId:'cascadia'}});assert.match(message(missing),/no longer available/);assert.equal(button(missing,'Save draft').disabled,true);
});

test('storage failures preserve input, permit a retry after recovery, and never accept memory-only writes',async()=>{
  const {store,failStorage,create}=await inputProject(),node=root();await mountWeave(node,{knott:store,writer:store,config:createConfig});
  await enter(node,'game_id','azul');await enter(node,'date','2026-12-06');failStorage(true);await submit(node);assert.match(message(node),/could not save/);assert.equal(control(node,'date').value,'2026-12-06');assert.equal(store.status().dirtyCount,0);
  failStorage(false);await submit(node);assert.match(message(node),/Draft saved/);assert.equal(store.status().storageAvailable,true);
  const volatile=create({storage:null}),blocked=root();await mountWeave(blocked,{knott:volatile,writer:volatile,config:createConfig});await enter(blocked,'game_id','azul');await enter(blocked,'date','2026-12-06');await submit(blocked);assert.match(message(blocked),/storage is unavailable/);assert.equal(volatile.status().dirtyCount,0);
  const missing=root();await mountWeave(missing,{knott:volatile,config:createConfig});assert.match(message(missing),/needs a draft writer/);assert.equal(button(missing,'Save draft').disabled,true);
});

test('saved forms keep typed input across unrelated data notifications and release their listeners',async()=>{
  const {store}=await inputProject();await store.stageFile('fabric/weaves/saved.yaml',stringify([{id:'input-notes',type:'form',source:'games',mode:'update',targetId:'azul',fields:['notes']}]))
  const node=root();node.dataset.knottWeave='input-notes';const dispose=await mountWeaves(node,{knott:store,writer:store});
  const input=control(node,'notes');await enter(node,'notes','Keep this while another draft changes');await store.update('games','wingspan',{notes:'Separate'});
  await new Promise(resolve=>setTimeout(resolve,10));assert.equal(control(node,'notes'),input);assert.equal(input.value,'Keep this while another draft changes');
  await submit(node);assert.match(message(node),/Draft saved/);await new Promise(resolve=>setTimeout(resolve,10));assert.equal(control(node,'notes'),input);
  dispose();assert.equal(input.events.get('input').size,0);assert.equal(node.textContent,'');assert.equal(node.dataset.knottMounted,undefined);
});

test('two forms share a lazy writer without overwriting each other’s edits',async()=>{
  const {store,create}=await inputProject(),a=root(),b=root(),reader=create({storage:null});let resolutions=0;
  const writer=()=>{resolutions++;return store;},config={type:'form',source:'games',mode:'update',targetId:'azul',fields:['notes']};
  await Promise.all([mountWeave(a,{knott:reader,writer,config}),mountWeave(b,{knott:reader,writer,config})]);
  await enter(a,'notes','First form');await enter(b,'notes','Second form');await submit(a);await submit(b);
  assert.equal(resolutions,2);assert.equal((await store.get('games','azul')).notes,'First form');assert.match(message(b),/newer edit/);assert.equal(control(b,'notes').value,'Second form');
});

test('Refresh choices picks up other form drafts without replacing typed fields or their baselines',async()=>{
  const {store}=await inputProject(),add=root(),play=root(),edit=root();
  await mountWeave(add,{knott:store,writer:store,config:{type:'form',source:'games',fields:['title']}});
  await mountWeave(play,{knott:store,writer:store,config:createConfig});
  await mountWeave(edit,{knott:store,writer:store,config:{type:'form',source:'games',mode:'update',fields:['notes'],filters:[{field:'available',operator:'eq',value:true}]}});
  const target=control(edit,'knott-entry');target.value='azul';await target.fire('change');await enter(edit,'notes','Typing while choices refresh');
  const notes=control(edit,'notes'),date=control(play,'date');await enter(play,'game_id','azul');await enter(play,'date','2026-12-06');await enter(play,'players','2');
  await enter(add,'title','New game');await submit(add);const added=(await store.get('games')).find(record=>record.title==='New game');
  assert.ok(added);assert.ok(![...control(play,'game_id').querySelectorAll('option')].some(option=>option.value===added.id));
  await button(play,'Refresh choices').fire('click');await button(edit,'Refresh choices').fire('click');
  assert.ok([...control(play,'game_id').querySelectorAll('option')].some(option=>option.value===added.id&&option.textContent==='New game'));
  assert.ok([...target.querySelectorAll('option')].some(option=>option.value===added.id));
  assert.equal(control(play,'date'),date);assert.equal(date.value,'2026-12-06');assert.equal(control(play,'game_id').value,'azul');assert.equal(control(edit,'notes'),notes);assert.equal(notes.value,'Typing while choices refresh');
  await store.update('games','azul',{notes:'Changed elsewhere',available:false});await button(edit,'Refresh choices').fire('click');
  assert.equal(target.value,'azul');assert.ok([...target.querySelectorAll('option')].some(option=>option.value==='azul'&&option.textContent.endsWith('— unavailable')));
  await submit(edit);assert.match(message(edit),/no longer matches/);assert.equal(notes.value,'Typing while choices refresh');
  await enter(play,'game_id',added.id);await submit(play);assert.equal((await store.get('plays')).at(-1).game_id,added.id);
});

test('a changed saved form configuration replaces the old form while the same configuration preserves it',async()=>{
  const {store}=await inputProject(),config={id:'input-notes',type:'form',source:'games',mode:'update',targetId:'azul',fields:['notes']};
  await store.stageFile('fabric/weaves/saved.yaml',stringify([config]));const node=root();node.dataset.knottWeave=config.id;const dispose=await mountWeaves(node,{knott:store,writer:store});
  const original=control(node,'notes');await store.stageFile('fabric/weaves/saved.yaml',stringify([{...config,fields:['available']}]))
  await until(()=>control(node,'available'));assert.equal(control(node,'notes'),undefined);assert.equal(original.events.get('input').size,0);dispose();
});

async function countingProject({defaultValue, count = 0, maximum = 5} = {}) {
  const project = await inputProject(), schema = parse(project.files.get('data/schemas/games.yaml'));
  schema.fields.push({name:'count',label:'Count',type:'number',integer:true,min:0,max:maximum,...(defaultValue === undefined ? {} : {default:defaultValue})});
  project.files.set('data/schemas/games.yaml', stringify(schema));
  const records = parse(project.files.get('data/strings/games.yaml'));
  if (count !== undefined) records.find(record=>record.id==='azul').count = count;
  project.files.set('data/strings/games.yaml', stringify(records));
  return {...project,store:project.create()};
}
const adjustConfig = {type:'form',control:'button',mode:'update',source:'games',targetId:'azul',fields:['count']};
const value = node => node.querySelector('.knott-weave-value').textContent;
const click = node => node.querySelector('.knott-weave-action').fire('click');

test('Button create resolves supplied values into one draft and requires New entry to repeat',async()=>{
  const {store}=await inputProject(),node=root(),context={gameId:'azul'},before=(await store.get('plays')).length;
  const now=new Date(),today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const config={...createConfig,control:'button',fields:['removed'],buttonLabel:'Log a play',values:{game_id:{context:'gameId'},date:{preset:'today'},players:2}};
  const dispose=await mountWeave(node,{knott:store,writer:store,config,context});
  context.gameId='wingspan'; // Mounted page values are a snapshot.
  assert.equal([...node.querySelectorAll('input')].length,0);
  assert.equal(button(node,'Log a play').disabled,false);
  await Promise.all([click(node),click(node)]);
  const records=await store.get('plays'),saved=records.at(-1);
  assert.equal(records.length,before+1);assert.equal(saved.game_id,'azul');assert.equal(saved.date,today);assert.equal(saved.players,2);
  assert.equal(button(node,'Log a play').disabled,true);assert.equal(node.querySelector('.knott-weave-workbench').hidden,false);
  await click(node);assert.equal((await store.get('plays')).length,before+1);
  await button(node,'New entry').fire('click');await click(node);assert.equal((await store.get('plays')).length,before+2);
  dispose();
});

test('full forms preserve hidden creation values, allow supplied values to be edited, and ignore old button labels',async()=>{
  const {store}=await inputProject(),node=root();
  await mountWeave(node,{knott:store,writer:store,context:{gameId:'azul'},config:{...createConfig,fields:['players'],buttonLabel:'Randomise',values:{game_id:{context:'gameId'},date:'2026-12-07',players:2}}});
  assert.ok(button(node,'Save draft'));assert.equal(button(node,'Randomise'),undefined);
  assert.equal(control(node,'players').value,'2');assert.equal(control(node,'game_id'),undefined);
  await enter(node,'players','3');await submit(node);
  const saved=(await store.get('plays')).at(-1);
  assert.equal(saved.game_id,'azul');assert.equal(saved.date,'2026-12-07');assert.equal(saved.players,3);
  const edit=root();
  await mountWeave(edit,{knott:store,writer:store,context:{entry:'azul'},config:{type:'form',source:'games',mode:'update',targetContext:'entry',fields:['notes']}});
  assert.equal(control(edit,'knott-entry'),undefined);await enter(edit,'notes','Page-bound full form');await submit(edit);
  assert.equal((await store.get('games','azul')).notes,'Page-bound full form');
});

test('Number and Text area controls save typed values, preserve metadata, and reject invalid input',async()=>{
  const {store}=await countingProject(),number=root(),text=root();
  await store.update('games','azul',{entryOnly:true,custom:{keep:true}});
  await mountWeave(number,{knott:store,writer:store,context:{entry:'azul'},config:{...adjustConfig,targetId:undefined,targetContext:'entry',control:'number',buttonLabel:'Set count'}});
  assert.equal(control(number,'count').type,'number');assert.equal(control(number,'count').min,0);assert.equal(control(number,'count').max,5);
  await enter(number,'count','2.5');await submit(number);assert.match(message(number),/whole number|integer/);assert.equal(control(number,'count').value,'2.5');
  await enter(number,'count','6');await submit(number);assert.match(message(number),/at most 5/);
  await enter(number,'count','3');await submit(number);assert.match(message(number),/Draft saved/);assert.equal((await store.get('games','azul')).count,3);
  await mountWeave(text,{knott:store,writer:store,config:{type:'form',control:'textarea',source:'games',targetId:'azul',fields:['title']}});
  assert.equal(control(text,'title').tagName,'TEXTAREA');
  await enter(text,'title','Azul: new title');await submit(text);
  const record=await store.get('games','azul');assert.equal(record.title,'Azul: new title');assert.equal(record.entryOnly,true);assert.deepEqual(record.custom,{keep:true});assert.equal(record.count,3);
});

test('Toggle saves on change and clean controls follow another control using the same writer',async()=>{
  const {store}=await inputProject(),a=root(),b=root(),config={type:'form',control:'toggle',source:'games',targetId:'azul',fields:['available']};
  const disposeA=await mountWeave(a,{knott:store,writer:store,config}),disposeB=await mountWeave(b,{knott:store,writer:store,config});
  const first=control(a,'available'),second=control(b,'available');assert.equal(first.attributes.role,'switch');assert.equal(first.checked,true);
  first.checked=false;await first.fire('change');assert.equal((await store.get('games','azul')).available,false);
  await until(()=>second.checked===false);assert.equal(control(b,'available'),second);
  second.checked=true;await second.fire('change');await until(()=>first.checked===true);assert.equal((await store.get('games','azul')).available,true);
  disposeA();disposeB();assert.equal(first.events.get('change').size,0);assert.equal(second.events.get('input').size,0);
});

test('adjustment buttons read the latest draft, guard expected values, and obey positive and negative bounds',async()=>{
  const {store}=await countingProject(),node=root(),expected=[];
  const writer={...store,subscribe(){return()=>{};},update(...args){expected.push(args[3]);return store.update(...args);}};
  await mountWeave(node,{knott:store,writer,config:adjustConfig});assert.equal(value(node),'0');
  await store.update('games','azul',{count:3});assert.equal(value(node),'0');
  await click(node);assert.equal((await store.get('games','azul')).count,4);assert.equal(value(node),'4');assert.deepEqual(expected[0],{expected:{count:3},provenance:{source:'fabric'}});
  await click(node);assert.equal(value(node),'5');await click(node);assert.match(message(node),/at most 5/);assert.equal((await store.get('games','azul')).count,5);
  const decrement=root();await mountWeave(decrement,{knott:store,writer:store,config:{...adjustConfig,step:-2,buttonLabel:'Remove two'}});
  await click(decrement);assert.equal(value(decrement),'3');await click(decrement);assert.equal(value(decrement),'1');await click(decrement);
  assert.match(message(decrement),/at least 0/);assert.equal((await store.get('games','azul')).count,1);
});

test('adjustment defaults are explicit and a missing number is never silently treated as zero',async()=>{
  const project=await countingProject({defaultValue:2}),records=parse(project.files.get('data/strings/games.yaml'));
  delete records.find(record=>record.id==='azul').count;project.files.set('data/strings/games.yaml',stringify(records));
  const store=project.create(),node=root();await mountWeave(node,{knott:store,writer:store,config:adjustConfig});
  assert.equal(value(node),'2');await click(node);assert.equal((await store.get('games','azul')).count,3);
  const noDefault=await countingProject(),empty=parse(noDefault.files.get('data/strings/games.yaml'));
  delete empty.find(record=>record.id==='azul').count;noDefault.files.set('data/strings/games.yaml',stringify(empty));
  const missingStore=noDefault.create(),missing=root();await mountWeave(missing,{knott:missingStore,writer:missingStore,config:adjustConfig});
  assert.equal(value(missing),'—');await click(missing);assert.match(message(missing),/enter a number or define a numeric default/);assert.equal(missingStore.status().dirtyCount,0);
});

test('rapid adjustments serialize and clean number controls refresh without replacing their field',async()=>{
  const {store}=await countingProject(),adjust=root(),edit=root();let release,calls=0;
  const pending=new Promise(resolve=>{release=resolve;});
  const writer={...store,async update(...args){calls++;await pending;return store.update(...args);}};
  await mountWeave(adjust,{knott:store,writer,config:adjustConfig});
  await mountWeave(edit,{knott:store,writer:store,config:{...adjustConfig,control:'number'}});const input=control(edit,'count');
  const first=click(adjust);await until(()=>calls===1);await click(adjust);assert.equal(calls,1);release();await first;
  await until(()=>input.value==='1');assert.equal(control(edit,'count'),input);assert.equal((await store.get('games','azul')).count,1);
});

test('an adjustment detects a write that lands between its read and its guarded update',async()=>{
  const {store}=await countingProject(),node=root();let release,started=false;
  const pending=new Promise(resolve=>{release=resolve;});
  const writer={...store,async update(...args){started=true;await pending;return store.update(...args);}};
  await mountWeave(node,{knott:store,writer,config:adjustConfig});
  const save=click(node);await until(()=>started);await store.update('games','azul',{count:2});release();await save;
  assert.match(message(node),/changed after the form opened/);assert.equal((await store.get('games','azul')).count,2);assert.equal(button(node,'Reload entry').hidden,false);
  await click(node);assert.equal((await store.get('games','azul')).count,3);assert.equal(value(node),'3');
});

test('a conditional update cannot save after another writer changes eligibility during the write',async()=>{
  const {store}=await countingProject(),node=root();let release,started=false;
  const pending=new Promise(resolve=>{release=resolve;});
  const writer={...store,async update(...args){started=true;await pending;return store.update(...args);}};
  await mountWeave(node,{knott:store,writer,config:{...adjustConfig,filters:[{field:'available',operator:'eq',value:true}]}});
  const save=click(node);await until(()=>started);await store.update('games','azul',{available:false});release();await save;
  assert.match(message(node),/changed after the form opened/);assert.equal(button(node,'Reload entry').hidden,false);
  const record=await store.get('games','azul');assert.equal(record.available,false);assert.equal(record.count,0);
});

test('clean compact controls observe draft resets and stop editing an ineligible entry',async()=>{
  const {store}=await countingProject(),node=root();
  await mountWeave(node,{knott:store,writer:store,config:{...adjustConfig,control:'number',filters:[{field:'available',operator:'eq',value:true}]}});
  const input=control(node,'count');await store.update('games','azul',{count:2});await until(()=>input.value==='2');
  await store.resetDrafts();await until(()=>input.value==='0');
  await store.update('games','azul',{available:false});await until(()=>input.disabled);
  assert.match(message(node),/no longer available/);assert.equal(button(node,'Save draft').disabled,true);
  await submit(node);assert.equal((await store.get('games','azul')).count,0);
});

test('compact preview simulates adjustment and toggle values but never resolves a writer or stages data',async()=>{
  const {store}=await countingProject(),results=[],node=root(),toggle=root();let writes=0;
  const reader={...store,add(){writes++;throw new Error('Unexpected add');},update(){writes++;throw new Error('Unexpected update');},remove(){writes++;throw new Error('Unexpected remove');},stageFile(){writes++;throw new Error('Unexpected stage');}};
  const writer=()=>{throw new Error('Preview must not resolve a writer');};
  await mountWeave(node,{knott:reader,writer,preview:true,config:{...adjustConfig,filters:[{field:'count',operator:'gte',value:0}]},onResult:result=>results.push(result)});
  await click(node);await click(node);assert.equal(value(node),'2');assert.equal(results.at(-1).result.count,2);assert.equal(results.at(-1).preview,true);
  await mountWeave(toggle,{knott:reader,writer,preview:true,config:{type:'form',control:'toggle',source:'games',targetId:'azul',fields:['available']}});
  const input=control(toggle,'available');input.checked=false;await input.fire('change');assert.match(message(toggle),/Preview only/);input.checked=true;await input.fire('change');assert.match(message(toggle),/Input is valid/);
  assert.equal((await store.get('games','azul')).count,0);assert.equal((await store.get('games','azul')).available,true);assert.equal(writes,0);assert.equal(store.status().dirtyCount,0);
  const create=root();await mountWeave(create,{knott:reader,writer,preview:true,context:{game:'azul'},config:{...createConfig,control:'button',values:{game_id:{context:'game'},date:{preset:'today'}}}});
  await click(create);assert.match(message(create),/Input is valid/);assert.equal(writes,0);assert.equal(store.status().dirtyCount,0);
});

test('compact input errors retain edits and expose recovery without accepting invalid context or schema types',async()=>{
  const {store}=await countingProject(),node=root();
  await mountWeave(node,{knott:store,writer:store,config:{...adjustConfig,control:'textarea'}});assert.match(message(node),/needs a text \/ textarea \/ markdown field/);assert.equal(button(node,'Save draft').disabled,true);
  const missing=root();await mountWeave(missing,{knott:store,writer:store,config:{...adjustConfig,targetId:undefined,targetContext:'entry'}});assert.match(message(missing),/Provide the page value/);assert.equal(button(missing,'+1').disabled,true);
  const invalid=root();await mountWeave(invalid,{knott:store,writer:store,context:{entry:3},config:{...adjustConfig,targetId:undefined,targetContext:'entry'}});assert.match(message(invalid),/must be a knot ID/);
  const reference=root();await mountWeave(reference,{knott:store,writer:store,context:{game:'removed'},config:{...createConfig,control:'button',values:{game_id:{context:'game'},date:'2026-12-07'}}});await click(reference);assert.match(message(reference),/referenced knot removed/);
  assert.equal(store.status().dirtyCount,0);
});

test('dirty compact text survives unrelated changes and retains a stale edit until explicitly reloaded',async()=>{
  const {store}=await inputProject(),node=root();
  await mountWeave(node,{knott:store,writer:store,config:{type:'form',control:'textarea',source:'games',targetId:'azul',fields:['notes']}});
  const input=control(node,'notes');await enter(node,'notes','Typed here');await store.update('games','azul',{available:false});await submit(node);
  assert.equal((await store.get('games','azul')).notes,'Typed here');assert.equal((await store.get('games','azul')).available,false);assert.equal(control(node,'notes'),input);
  await enter(node,'notes','Keep my edit');await store.update('games','azul',{notes:'Changed elsewhere'});await submit(node);
  assert.match(message(node),/newer edit/);assert.equal(input.value,'Keep my edit');assert.equal(button(node,'Reload entry').hidden,false);
  await button(node,'Reload entry').fire('click');assert.equal(control(node,'notes').value,'Changed elsewhere');
});

test('compact controls preserve input on storage failure, retry safely, and release subscriptions on disposal',async()=>{
  const {store,failStorage}=await countingProject(),node=root();let subscriptions=0;
  const writer={...store,subscribe(name,handler){subscriptions++;const dispose=store.subscribe(name,handler);return()=>{subscriptions--;dispose();};}};
  const dispose=await mountWeave(node,{knott:store,writer,config:{...adjustConfig,control:'number'}});assert.equal(subscriptions,1);
  await enter(node,'count','2');failStorage(true);await submit(node);assert.match(message(node),/could not save/);assert.equal(control(node,'count').value,'2');assert.equal(store.status().dirtyCount,0);
  failStorage(false);await submit(node);assert.equal((await store.get('games','azul')).count,2);assert.match(message(node),/Draft saved/);
  const input=control(node,'count');dispose();assert.equal(subscriptions,0);assert.equal(input.events.get('input').size,0);await store.update('games','azul',{count:3});assert.equal(node.textContent,'');
});

test('a saved Button weave binds each embed section to its own page value through one writer',async()=>{
  const {store}=await inputProject(),scope=root(),a=root(),b=root(),missing=root(),before=(await store.get('plays')).length;
  const config={id:'log-play',...createConfig,control:'button',values:{game_id:{context:'gameId'},date:'2026-12-07'}};
  await store.stageFile('fabric/weaves/saved.yaml',stringify([config]));
  for (const node of [a,b,missing]) {node.dataset.knottWeave=config.id;scope.append(node);}
  a.dataset.knottContext=JSON.stringify({gameId:'azul'});b.dataset.knottContext=JSON.stringify({gameId:'wingspan'});
  const dispose=await mountWeaves(scope,{knott:store,writer:store});
  assert.match(message(missing),/Provide the page value/);assert.equal(button(missing,'Add entry').disabled,true);
  await click(a);await click(b);await click(missing);
  const added=(await store.get('plays')).slice(before);assert.equal(added.length,2);assert.deepEqual(added.map(record=>record.game_id),['azul','wingspan']);
  assert.deepEqual(parse(await store.readFile('fabric/weaves/saved.yaml')),[config]);dispose();
});

test('saved Input context stays fixed through refreshes and changes only after dispose and remount',async()=>{
  const {store}=await inputProject(),node=root(),context={entry:'azul'};let refreshes=0;
  const config={id:'context-notes',type:'form',control:'textarea',source:'games',targetContext:'entry',fields:['notes']};
  await store.stageFile('fabric/weaves/saved.yaml',stringify([config]));
  const reader={...store,subscribe(topic,handler){return store.subscribe(topic,async event=>{await handler(event);refreshes++;});}};
  node.dataset.knottWeave=config.id;node.dataset.knottContext=JSON.stringify({label:'Original section'});
  const dispose=await mountWeaves(node,{knott:reader,writer:store,context}),input=control(node,'notes');
  await enter(node,'notes','Keep this input on Azul');
  context.entry='wingspan';node.dataset.knottContext=JSON.stringify({entry:'cascadia'});
  const before=refreshes;await store.update('games','wingspan',{notes:'Trigger a saved-weave refresh'});await until(()=>refreshes>before);
  assert.equal(control(node,'notes'),input);assert.equal(input.value,'Keep this input on Azul');
  await submit(node);assert.equal((await store.get('games','azul')).notes,'Keep this input on Azul');assert.equal((await store.get('games','cascadia')).notes,'');
  dispose();
  const disposeAgain=await mountWeaves(node,{knott:reader,writer:store,context});
  assert.notEqual(control(node,'notes'),input);assert.equal(control(node,'notes').value,'');
  await enter(node,'notes','Cascadia after remount');await submit(node);
  assert.equal((await store.get('games','cascadia')).notes,'Cascadia after remount');
  assert.equal((await store.get('games','wingspan')).notes,'Trigger a saved-weave refresh');disposeAgain();
});

test('malformed context is isolated to its section while a valid neighbouring embed remains usable',async()=>{
  const {store}=await inputProject(),scope=root(),invalid=root(),valid=root(),before=(await store.get('plays')).length;
  const config={id:'context-play',...createConfig,control:'button',values:{game_id:{context:'gameId'},date:'2026-12-07'}};
  await store.stageFile('fabric/weaves/saved.yaml',stringify([config]));
  invalid.dataset.knottWeave=config.id;invalid.dataset.knottContext='{not-json';
  valid.dataset.knottWeave=config.id;valid.dataset.knottContext=JSON.stringify({gameId:'azul'});scope.append(invalid,valid);
  const dispose=await mountWeaves(scope,{knott:store,writer:store});
  assert.ok(message(invalid));assert.equal(button(invalid,'Add entry'),undefined);assert.equal(button(valid,'Add entry').disabled,false);
  await click(valid);const records=await store.get('plays');assert.equal(records.length,before+1);assert.equal(records.at(-1).game_id,'azul');dispose();
});

test('conditional Input fields reveal on edit, validate when visible, and retain entered values when hidden again',async()=>{
  const {files,create}=await inputProject();
  const schema=parse(files.get('data/schemas/games.yaml'));
  schema.fields.push({name:'expansion',type:'boolean'},{name:'base_game',label:'Base game',type:'reference',string:'games',required:true,visibleWhen:[{field:'expansion',operator:'eq',value:true}]});
  files.set('data/schemas/games.yaml',stringify(schema));
  const store=create(),node=root();
  const config={type:'form',source:'games',fields:['title','expansion','base_game'],values:{min_players:1,max_players:2,available:true}};
  await mountWeave(node,{knott:store,writer:store,config});
  const baseGame=control(node,'base_game'); assert.ok(baseGame); assert.equal(baseGame.disabled,true); assert.equal(baseGame.required,false);
  await enter(node,'title','New expansion'); await enter(node,'expansion',true);
  assert.equal(baseGame.disabled,false); assert.equal(baseGame.required,true);
  await submit(node); assert.match(message(node),/Base game is required/);
  await enter(node,'base_game','azul'); await enter(node,'expansion',false); assert.equal(baseGame.disabled,true);
  await enter(node,'expansion',true); assert.equal(baseGame.value,'azul'); await enter(node,'expansion',false);
  await submit(node); assert.match(message(node),/Draft saved/);const record=(await store.get('games')).at(-1);
  assert.equal(record.base_game,'azul'); assert.equal(record.expansion,false);
  const edit=root(); await mountWeave(edit,{knott:store,writer:store,config:{type:'form',mode:'update',source:'games',targetId:record.id,fields:['expansion','base_game']}});
  assert.equal(control(edit,'base_game').disabled,true); await enter(edit,'expansion',true); assert.equal(control(edit,'base_game').value,'azul'); await submit(edit);assert.equal((await store.get('games',record.id)).base_game,'azul');
});

test('create Input skips untouched hidden fields rather than writing an empty value',async()=>{
  const {files,create}=await inputProject(); const schema=parse(files.get('data/schemas/games.yaml'));
  schema.fields.push({name:'expansion',type:'boolean'},{name:'base_game',type:'reference',string:'games',required:true,visibleWhen:[{field:'expansion',operator:'eq',value:true}]});
  files.set('data/schemas/games.yaml',stringify(schema)); const store=create(),node=root();
  await mountWeave(node,{knott:store,writer:store,config:{type:'form',source:'games',fields:['title','expansion','base_game'],values:{min_players:1,max_players:2,available:true}}});
  await enter(node,'title','New base'); await submit(node); assert.match(message(node),/Draft saved/); assert.equal(Object.hasOwn((await store.get('games')).at(-1),'base_game'),false);
});

test('enabled direct publishing displays Push and a missing access key leaves the new draft intact',async()=>{
  const {directPublishingPreference}=await import('../core/site-publisher.js');
  const project=new URL('../../',import.meta.url).href;
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage'), data=new Map();
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true});
  try{
    directPublishingPreference(project,storage).set({owner:'owner',repo:'shelf',branch:'main'});
    const {store}=await inputProject(),node=root();
    await mountWeave(node,{knott:store,writer:store,config:createConfig});
    assert.equal(button(node,'Push').hidden,true);
    await enter(node,'game_id','azul');await enter(node,'date','2026-12-09');await submit(node);
    assert.equal(button(node,'Push').hidden,false);assert.match(message(node),/no access key/);
    await button(node,'Push').fire('click');assert.match(message(node),/Failed: No access key/);assert.equal(store.changes().length,1);
    const preview=root();await mountWeave(preview,{knott:store,config:createConfig,preview:true});
    await enter(preview,'game_id','azul');await enter(preview,'date','2026-12-09');await submit(preview);assert.equal(button(preview,'Push').hidden,true);
  }finally{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage;}
});

test('presentation-only changes retain live Input values, validation and the existing draft writer',async()=>{
  const {store}=await inputProject(),node=root();const config={...createConfig,id:'play-style',presentation:'inline'};
  await store.stageFile('fabric/weaves/saved.yaml',stringify([config]));node.dataset.knottWeave=config.id;
  const stop=await mountWeaves(node,{knott:store,writer:store});assert.equal(node.dataset.knottPresentationResolved,'inline');
  const original=control(node,'players');await enter(node,'game_id','azul');await enter(node,'date','2026-12-06');await enter(node,'players','0');await submit(node);assert.match(message(node),/at least 1/);
  config.presentation='compact';await store.stageFile('fabric/weaves/saved.yaml',stringify([config]));
  await new Promise(resolve=>setImmediate(resolve));assert.equal(node.dataset.knottPresentationResolved,'compact');assert.equal(control(node,'players'),original);assert.equal(original.value,'0');assert.match(message(node),/at least 1/);
  const count=(await store.get('plays')).length;await enter(node,'players','4');await submit(node);assert.equal((await store.get('plays')).length,count+1);assert.equal((await store.get('plays')).at(-1).players,4);assert.match(message(node),/Draft saved/);stop();
});

test('device Input writes directly, preserves failed form values and refreshes a mounted Aggregate',async()=>{
  const {openDeviceRecordAdapter}=await import('../core/device-record-adapter.js');
  const {createDeviceApplicationClient}=await import('../core/device-application.js');
  const {indexedDBModel}=await import('./fixtures/indexeddb-model.js');
  const {mountHeadlessWeave}=await import('../../fabric/weaves/runtime.js');
  const {store}=await inputProject(),config=await store.config(),names=Object.keys(config.strings),schemas=Object.fromEntries(await Promise.all(names.map(async n=>[n,await store.schema(n)]))),records=Object.fromEntries(await Promise.all(names.map(async n=>[n,await store.get(n)]))),indexedDB=indexedDBModel();
  const options={projectKey:'direct-input',config,schemas,records,indexedDB};const adapter=await openDeviceRecordAdapter(options),client=await createDeviceApplicationClient(adapter);
  const node=root(),results=[],events=[];client.subscribeRecordEvents(e=>events.push(e));
  const stop=await mountHeadlessWeave({knott:client,config:{type:'aggregate',source:'plays',aggregate:{operation:'count'}},onResult:r=>results.push(r),onStatus:()=>{}});
  const dispose=await mountWeave(node,{knott:client,writer:client,config:{...createConfig,id:'record-play'},basePath:'/collection/'});
  assert.ok(button(node,'Save'));assert.ok(node.querySelector('.knott-weave-workbench').hidden);assert.ok(button(node,'Push').hidden);
  await enter(node,'game_id','azul');await enter(node,'date','2026-12-30');await enter(node,'players','3');
  indexedDB.failWrite();await submit(node);assert.doesNotMatch(message(node),/Saved on this device/);assert.equal(control(node,'players').value,'3');assert.equal((await client.get('plays')).length,3);assert.equal(events.length,0);
  await Promise.all([submit(node),submit(node)]);assert.equal((await client.get('plays')).length,4);assert.match(message(node),/Saved on this device/);assert.ok(button(node,'Push').hidden);assert.ok(node.querySelector('.knott-weave-workbench').hidden);
  const saved=(await client.get('plays')).at(-1);assert.equal((await client.provenance('plays',saved.id)).origin,'record-play');assert.equal(events.length,1);assert.equal(events[0].origin.origin,'record-play');assert.equal(events[0].after.id,saved.id);assert.equal(store.changes().length,0);
  await until(()=>results.some(r=>r.result?.rows?.[0]?.value===4||r.rows?.[0]?.value===4));
  dispose();stop();adapter.close();const reopened=await openDeviceRecordAdapter(options);assert.equal((await reopened.get('plays',saved.id)).players,3);reopened.close();
});

test('device update Input keeps original provenance, validates previews without writes and refuses a mixed repository writer',async()=>{
  const {openDeviceRecordAdapter}=await import('../core/device-record-adapter.js');const {indexedDBModel}=await import('./fixtures/indexeddb-model.js');
  const {store}=await inputProject(),config=await store.config(),names=Object.keys(config.strings),schemas=Object.fromEntries(await Promise.all(names.map(async n=>[n,await store.schema(n)]))),records=Object.fromEntries(await Promise.all(names.map(async n=>[n,await store.get(n)])));
  const client=await openDeviceRecordAdapter({projectKey:'direct-update',config,schemas,records,indexedDB:indexedDBModel()});
  await client.add('plays',{id:'sample',game_id:'azul',date:'2026-12-30',players:2},{provenance:{source:'import'}});
  const node=root(),settings={type:'form',id:'correct-play',source:'plays',name:'Correct a play',mode:'update',targetId:'sample',fields:['players']};
  const stopPreview=await mountWeave(node,{knott:client,writer:client,config:settings,preview:true});await enter(node,'players','4');await submit(node);assert.equal((await client.get('plays','sample')).players,2);assert.match(message(node),/Preview only/);stopPreview();
  const stop=await mountWeave(node,{knott:client,writer:client,config:settings});await enter(node,'players','4');await submit(node);assert.match(message(node),/Saved on this device/);assert.equal((await client.get('plays','sample')).players,4);const meta=await client.provenance('plays','sample');assert.equal(meta.source,'import');assert.equal(meta.lastSource,'fabric');assert.equal(meta.lastOrigin,'correct-play');assert.equal(meta.revision,2);stop();
  const invalid=await mountWeave(node,{knott:client,writer:store,config:createConfig});assert.match(message(node),/same read and write client/);assert.equal(store.changes().length,0);invalid();client.close();
});

test('standalone device project mounts saved Input and Aggregate, exports and reopens without repository writes',async()=>{
 const {openDeviceProject}=await import('../core/device-project.js');
 const {indexedDBModel}=await import('./fixtures/indexeddb-model.js');
 const {inspectDeviceBackup}=await import('../core/device-backup.js');
 const {store}=await inputProject(),config=await store.config(),names=Object.keys(config.strings),schemas=Object.fromEntries(await Promise.all(names.map(async n=>[n,await store.schema(n)]))),records=Object.fromEntries(await Promise.all(names.map(async n=>[n,await store.get(n)]))),indexedDB=indexedDBModel();
 const scope=root(),input=root(),count=root();input.dataset.knottWeave='record-play';count.dataset.knottWeave='count-plays';scope.append(input,count);
 const definitions={[config.weaves||'fabric/weaves/saved.yaml']:stringify([{...createConfig,id:'record-play'},{type:'aggregate',name:'Observations',id:'count-plays',source:'plays',aggregate:{operation:'count'},chart:'value'}])};
 const options={scope,projectKey:'standalone-integration',config,schemas,records,definitions,indexedDB};
 const project=await openDeviceProject(options);
 try{
  assert.equal(project.client.kind,'device');assert.ok(button(input,'Save'));
  await enter(input,'game_id','azul');await enter(input,'date','2026-12-30');await enter(input,'players','3');await submit(input);assert.match(message(input),/Saved on this device/);
  await until(()=>count.textContent.includes('4'));assert.equal((await project.client.get('plays')).length,4);
  const backup=await inspectDeviceBackup(await project.exportBackup());assert.equal(backup.snapshot.records.plays.length,4);assert.equal(backup.snapshot.provenance.length,1);assert.deepEqual(backup.definitions,definitions);assert.equal(store.changes().length,0);
 }finally{project.close();project.close();}
 assert.throws(()=>project.exportBackup(),/closed/);assert.equal(input.textContent,'');
 const reopened=await openDeviceProject({...options,records:{}});try{assert.equal((await reopened.client.get('plays')).length,4);}finally{reopened.close();}
 await assert.rejects(openDeviceProject({...options,scope:null}),/DOM scope/);
});

// Contextual Input creates one record, not one event per selected relation.
async function contextualFixture(){
  const p=await inputProject();const g=await p.store.schema('games'),s=await p.store.schema('plays');
  g.fields.push({name:'base_game',type:'reference',string:'games'},{name:'expansions',type:'relation',string:'games',reference:'base_game',display:'title',filters:[{field:'available',operator:'eq',value:true}]});
  s.fields.push({name:'expansions_used',label:'Expansions used',type:'structured-list',fields:[{name:'game',type:'reference',string:'games',required:true}]});
  await p.store.setSchema('games',g);await p.store.setSchema('plays',s);
  for(const [id,title,base_game,available] of [['azul-extra','Azul extra','azul',true],['azul-other','Azul other','azul',true],['azul-disabled','Azul disabled','azul',false],['root-extra','Root extra','root',true]])await p.store.add('games',{id,title,base_game,available});
  const config={...createConfig,id:'contextual-play',fields:['game_id','date','players'],relatedSelection:{field:'expansions_used',via:'game_id',relation:'expansions'}};
  return {...p,config};
}
const relatedChecks=node=>[...node.querySelectorAll('input')].filter(n=>n.name==='expansions_used');
async function toggleRelated(node,id,checked=true){const check=relatedChecks(node).find(c=>c.value===id);assert.ok(check,id);check.checked=checked;await check.fire('change');}
test('contextual Input derives eligible choices, resets on owner change and creates one session',async()=>{
  const {store,config}=await contextualFixture(),node=root(),dispose=await mountWeave(node,{knott:store,writer:store,config});
  try{
    assert.equal(relatedChecks(node).length,0);await enter(node,'game_id','azul');assert.deepEqual(relatedChecks(node).map(n=>n.value),['azul-extra','azul-other']);
    await toggleRelated(node,'azul-extra');await enter(node,'game_id','carcassonne');assert.equal(relatedChecks(node).length,0);await enter(node,'game_id','root');assert.deepEqual(relatedChecks(node).map(n=>n.value),['root-extra']);assert.equal(relatedChecks(node)[0].checked,false);
    await enter(node,'game_id','azul');assert.ok(relatedChecks(node).every(c=>!c.checked));await toggleRelated(node,'azul-extra');await enter(node,'date','2026-12-30');await enter(node,'players','3');const count=(await store.get('plays')).length;await submit(node);
    const rows=await store.get('plays');assert.equal(rows.length,count+1);assert.deepEqual(rows.at(-1).expansions_used,[{id:'item-1',game:'azul-extra'}]);assert.match(message(node),/Draft saved/);
  }finally{dispose();}
});
test('contextual Input accepts supplied Page reference, preview writes nothing and an empty selection is explicit',async()=>{
  const {store,config}=await contextualFixture();config.fields=['players'];config.values={game_id:{context:'gameId'},date:{preset:'today'}};config.relatedSelection.initial='all';const node=root();const before=JSON.stringify(store.changes());
  let dispose=await mountWeave(node,{knott:store,writer:store,config,context:{gameId:'azul'},preview:true});assert.ok(relatedChecks(node).every(c=>c.checked));await toggleRelated(node,'azul-extra',false);await toggleRelated(node,'azul-other',false);await enter(node,'players','2');await submit(node);assert.match(message(node),/Preview only/);assert.equal(JSON.stringify(store.changes()),before);dispose();
  dispose=await mountWeave(node,{knott:store,writer:store,config,context:{gameId:'carcassonne'}});assert.equal(relatedChecks(node).length,0);await enter(node,'players','2');await submit(node);assert.deepEqual((await store.get('plays')).at(-1).expansions_used,[]);dispose();
});
test('contextual Input refuses stale related selections and refresh preserves other input',async()=>{
  const {store,config}=await contextualFixture(),node=root(),dispose=await mountWeave(node,{knott:store,writer:store,config});await enter(node,'game_id','azul');await enter(node,'date','2026-12-30');await enter(node,'players','3');await toggleRelated(node,'azul-extra');
  const count=(await store.get('plays')).length;await store.update('games','azul-extra',{available:false});await submit(node);assert.match(message(node),/no longer eligible/);assert.equal((await store.get('plays')).length,count);assert.equal(control(node,'players').value,'3');
  await button(node,'Refresh choices').fire('click');assert.ok(relatedChecks(node).find(n=>n.value==='azul-extra').checked);await toggleRelated(node,'azul-extra',false);await submit(node);assert.equal((await store.get('plays')).length,count+1);dispose();
});
test('contextual Input records directly on device and retains choices after transaction failure',async()=>{
  const {store,config:weave}=await contextualFixture(),{openDeviceRecordAdapter}=await import('../core/device-record-adapter.js'),{indexedDBModel}=await import('./fixtures/indexeddb-model.js');
  const config=await store.config(),names=Object.keys(config.strings),schemas=Object.fromEntries(await Promise.all(names.map(async n=>[n,await store.schema(n)]))),records=Object.fromEntries(await Promise.all(names.map(async n=>[n,await store.get(n)]))),indexedDB=indexedDBModel();
  const opts={projectKey:'contextual-direct',config,schemas,records,indexedDB};const client=await openDeviceRecordAdapter(opts),node=root();const dispose=await mountWeave(node,{knott:client,writer:client,config:weave});
  try{await enter(node,'game_id','azul');await enter(node,'date','2026-12-30');await enter(node,'players','3');await toggleRelated(node,'azul-other');const before=(await client.get('plays')).length;indexedDB.failWrite();await submit(node);assert.equal((await client.get('plays')).length,before);assert.ok(relatedChecks(node).find(n=>n.value==='azul-other').checked);await submit(node);const saved=(await client.get('plays')).at(-1);assert.deepEqual(saved.expansions_used,[{id:'item-1',game:'azul-other'}]);assert.match(message(node),/Saved on this device/);assert.equal((await client.provenance('plays',saved.id)).origin,'contextual-play');}finally{dispose();client.close();}
  const restored=await openDeviceRecordAdapter(opts);try{assert.deepEqual((await restored.get('plays')).at(-1).expansions_used,[{id:'item-1',game:'azul-other'}]);}finally{restored.close();}
});
test('contextual configuration refuses unsupported list, mode, supplied target, missing controller and wrong relation',async()=>{
  const {store,config}=await contextualFixture(),schema=await store.schema('plays');
  for(const next of [{...config,mode:'update'},{...config,control:'button'},{...config,fields:['date','players']},{...config,values:{expansions_used:[]}},{...config,relatedSelection:{...config.relatedSelection,field:'players'}}])assert.throws(()=>validateWeave(next,schema));
  const node=root(),dispose=await mountWeave(node,{knott:store,writer:store,config:{...config,relatedSelection:{...config.relatedSelection,relation:'missing'}}});assert.match(message(node),/Choose a Relation/);assert.equal(button(node,'Save draft').disabled,true);dispose();
});

test('Vitals fictional fixture uses conditional scalar Fields, contextual selection and direct device persistence',async()=>{
 const {config,schemas,records,definitions}=await import('./contextual-vitals-fixture.js');const {openDeviceProject}=await import('../core/device-project.js');const {indexedDBModel}=await import('./fixtures/indexeddb-model.js');
 const scope=root(),node=root(),counter=root();node.dataset.knottWeave='record-sample';counter.dataset.knottWeave='sample-count';scope.append(node,counter);
 const options={scope,config,schemas,records,definitions,projectKey:'vitals-synthetic-test',indexedDB:indexedDBModel()};const project=await openDeviceProject(options);
 try{
  await enter(node,'measurement','paired');await enter(node,'value','12');await submit(node);assert.match(message(node),/Second sample value|required/);assert.equal((await project.client.get('observations')).length,0);
  await enter(node,'second','8');const check=[...node.querySelectorAll('input')].find(n=>n.name==='contexts_used'&&n.value==='morning');assert.ok(check);check.checked=true;await check.fire('change');await submit(node);assert.match(message(node),/Saved on this device/);
  const saved=(await project.client.get('observations')).at(-1);assert.equal(saved.second,8);assert.deepEqual(saved.contexts_used,[{id:'item-1',context:'morning'}]);await until(()=>counter.textContent.includes('1'));
  await button(node,'New entry').fire('click');await enter(node,'measurement','single');assert.equal([...node.querySelectorAll('input')].filter(n=>n.name==='contexts_used').length,0);assert.equal(control(node,'second').disabled,true);await enter(node,'value','7');await submit(node);assert.deepEqual((await project.client.get('observations')).at(-1).contexts_used,[]);
 }finally{project.close();}
 const reopened=await openDeviceProject(options);try{assert.equal((await reopened.client.get('observations')).length,2);}finally{reopened.close();}
});
