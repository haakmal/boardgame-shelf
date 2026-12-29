// Runtime behaviour in a small DOM harness; this does not test browser layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createKnott} from '../core/knott.js';
import {parse, stringify} from '../core/yaml.js';
import {loadWeaves, validateWeave, generateEmbed, mountWeave, mountWeaves, mountHeadlessWeave, createThreadRegistry} from '../../fabric/weaves/runtime.js';

class Element {
  constructor(tag, ownerDocument) { this.tagName=tag.toUpperCase(); this.ownerDocument=ownerDocument; this.children=[]; this.dataset={}; this.attributes={}; this.events=new Map(); this._text=''; this.className=''; }
  set textContent(value) { this._text=String(value); this.children=[]; }
  get textContent() { return this._text+this.children.map(node=>node.textContent).join(''); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this._text=''; this.children=[]; this.append(...nodes); }
  setAttribute(name,value) { this.attributes[name]=String(value); }
  matches(selector) {
    if(selector==='[data-knott-weave]')return Object.hasOwn(this.dataset,'knottWeave');
    if(selector==='script[data-knott-config]')return this.tagName==='SCRIPT'&&Object.hasOwn(this.attributes,'data-knott-config');
    if(selector.startsWith('.'))return this.className.split(' ').includes(selector.slice(1));
    return this.tagName===selector.toUpperCase();
  }
  querySelectorAll(selector) { return this.children.flatMap(node=>[...(node.matches(selector)?[node]:[]),...node.querySelectorAll(selector)]); }
  querySelector(selector) { return this.querySelectorAll(selector)[0]||null; }
  addEventListener(type,listener) { const listeners=this.events.get(type)||new Set();listeners.add(listener);this.events.set(type,listeners); }
  removeEventListener(type,listener) { this.events.get(type)?.delete(listener); }
  async fire(type) { for(const listener of this.events.get(type)||[])await listener({target:this,preventDefault(){}}); }
}
const doc={createElement(tag){return new Element(tag,doc);},createElementNS(_ns,tag){return new Element(tag,doc);}};
const root=()=>doc.createElement('section');
const embed=id=>{const node=root();node.dataset.knottWeave=id;return node;};
const base=new URL('https://example.test/collection/');
const fixtures=new URL('./fixtures/project/',import.meta.url);
const paths=['knott.yaml','data/schemas/games.yaml','data/schemas/plays.yaml','data/strings/games.yaml','data/strings/plays.yaml','fabric/weaves/saved.yaml'];
async function project() {
  const files=new Map(await Promise.all(paths.map(async path=>[path,await readFile(new URL(path,fixtures),'utf8')])));
  const storageData=new Map();
  const storage={getItem:key=>storageData.get(key)??null,setItem:(key,value)=>storageData.set(key,value),removeItem:key=>storageData.delete(key)};
  const fetcher=async url=>{const path=new URL(url).pathname.slice(base.pathname.length);return {ok:files.has(path),status:files.has(path)?200:404,text:async()=>files.get(path)||''};};
  const create=(options={})=>createKnott({base,fetcher,storage,...options});
  return {files,create,store:create(),storage};
}
async function until(predicate) {
  for(let attempt=0;attempt<100;attempt++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,5));}
  assert.fail('Weave did not reach the expected state.');
}
function observe(store) {
  let count=0;
  return {knott:{...store,subscribe(...args){count++;const off=store.subscribe(...args);return ()=>{count--;off();};}},count:()=>count};
}

test('saved weaves honour the manifest path, missing files are empty, and invalid lists are explicit',async()=>{
  const {files,create}=await project(),config=parse(files.get('knott.yaml'));
  config.weaves='data/other-weaves.yaml';files.set('knott.yaml',stringify(config));
  files.set(config.weaves,stringify([{id:'custom',name:'Custom',type:'counter',source:'games'}]));
  assert.equal((await loadWeaves(create()))[0].id,'custom');
  files.delete(config.weaves);assert.deepEqual(await loadWeaves(create()),[]);
  files.set(config.weaves,'not: a list');await assert.rejects(loadWeaves(create()),/Saved weaves in data\/other-weaves.yaml: Saved weaves must be a list/);
  files.set(config.weaves,stringify([{id:'same',type:'counter',source:'games'},{id:'same',type:'counter',source:'games'}]));
  await assert.rejects(loadWeaves(create()),/Duplicate weave ID: same/);
  files.set(config.weaves,stringify([{type:'counter',source:'games'}]));await assert.rejects(loadWeaves(create()),/Every saved weave needs an ID/);
  files.set(config.weaves,'- id: [broken');await assert.rejects(loadWeaves(create()),/Saved weaves in data\/other-weaves.yaml/);
});

test('typed conditions fail clearly instead of silently selecting the wrong records',async()=>{
  const {store}=await project(),schema=await store.schema('games');
  const config={name:'Unsaved',source:'games',type:'randomiser',filters:[{field:'available',operator:'eq',value:false}]};
  assert.equal(validateWeave(config,schema),config);
  assert.throws(()=>validateWeave({...config,filters:[{field:'available',operator:'eq',value:'false'}]},schema),/choose Yes or No/);
  assert.throws(()=>validateWeave({...config,filters:[{field:'min_players',operator:'lte',value:'4'}]},schema),/use a number/);
  assert.throws(()=>validateWeave({...config,filters:[{field:'categories',operator:'eq',value:'Strategy'}]},schema),/use contains/);
  assert.throws(()=>validateWeave({...config,filters:[{field:'title',operator:'gt',value:'Azul'}]},schema),/ordered comparisons/);
  assert.throws(()=>validateWeave({...config,filters:[{field:'missing',operator:'empty'}]},schema),/field not found/);
  assert.throws(()=>validateWeave({...config,filters:[{field:'title',operator:'contains'}]},schema),/Enter a value/);
  assert.throws(()=>validateWeave({...config,display:'missing'},schema),/Result field not found/);
  assert.throws(()=>validateWeave({...config,selectedIds:'azul'},schema),/list of IDs/);
  const slugCondition={...config,filters:[{field:'slug',operator:'gte',value:3}]};
  assert.equal(validateWeave(slugCondition,{fields:[{name:'slug',type:'number'}]}),slugCondition);
  assert.throws(()=>validateWeave(slugCondition,schema),/ordered comparisons/);
});

test('results inherit primary labels, escape text, and link only page-enabled records',async()=>{
  const {store}=await project();
  await store.update('games','azul',{title:'<img src=x onerror=alert(1)>',slug:'blue-tiles'});
  await store.update('games','cascadia',{entryOnly:true});
  const node=root(),dispose=await mountWeave(node,{knott:store,config:{name:'Games',source:'games',type:'filter'},basePath:'/collection/',linkTarget:'_blank'});
  const links=node.querySelectorAll('a');
  assert.equal(links.length,5);assert.equal(links[0].textContent,'<img src=x onerror=alert(1)>');
  assert.equal(links[0].href,'/collection/games/blue-tiles/');assert.equal(links[0].target,'_blank');assert.equal(links[0].rel,'noopener');
  assert.equal(node.querySelectorAll('img').length,0);assert.match(node.querySelectorAll('li').at(-1).textContent,/Cascadia/);
  await store.setStringPublishing('games',{enabled:false});
  await until(()=>node.querySelectorAll('a').length===0&&node.querySelectorAll('li').length===6);
  assert.equal(node.querySelectorAll('li')[0].textContent,'<img src=x onerror=alert(1)>');dispose();
});

test('named embeds follow saved changes and deletions, mount once and release every listener',async()=>{
  const {store}=await project(),watched=observe(store),scope=root(),first=embed('available-games-count'),second=embed('available-games-count');scope.append(first,second);
  const dispose=await mountWeaves(scope,{knott:watched.knott,basePath:'/collection/'});
  assert.equal(first.querySelector('.knott-weave-count').textContent,'6');assert.equal(watched.count(),2);
  const redundant=await mountWeaves(scope,{knott:watched.knott});assert.equal(watched.count(),2);redundant();assert.equal(watched.count(),2);
  const saved=await loadWeaves(store),count=saved.find(item=>item.type==='counter');count.filters=[{field:'min_players',operator:'eq',value:1}];
  await store.stageFile('fabric/weaves/saved.yaml',stringify(saved));
  await until(()=>first.querySelector('.knott-weave-count')?.textContent==='2'&&second.querySelector('.knott-weave-count')?.textContent==='2');
  await store.stageFile('fabric/weaves/saved.yaml',stringify(saved.filter(item=>item.id!==count.id)));
  await until(()=>first.textContent.includes('Weave not found')&&second.textContent.includes('Weave not found'));
  assert.equal(watched.count(),2);
  await store.stageFile('fabric/weaves/saved.yaml',stringify(saved));await until(()=>first.querySelector('.knott-weave-count')?.textContent==='2');
  dispose();dispose();assert.equal(watched.count(),0);assert.equal(first.textContent,'');assert.equal(Object.hasOwn(first.dataset,'knottMounted'),false);
  const remount=await mountWeaves(scope,{knott:watched.knott,basePath:'/collection/'});assert.equal(first.querySelector('.knott-weave-count').textContent,'2');remount();assert.equal(watched.count(),0);
});

test('published saved-ID embeds keep their current type, shortlist and label until the changed configuration is published',async()=>{
  const {store,files,create}=await project(),saved=await loadWeaves(store);
  const configuration=saved.find(item=>item.type==='counter');
  configuration.type='filter';configuration.filters=[{field:'min_players',operator:'eq',value:1}];
  configuration.selectedIds=['azul','wingspan'];configuration.display='id';
  await store.stageFile('fabric/weaves/saved.yaml',stringify(saved));
  const preview=embed('available-games-count'),published=embed('available-games-count');
  const stopPreview=await mountWeaves(preview,{knott:store,basePath:'/collection/'});
  const stopPublished=await mountWeaves(published,{knott:create({storage:null}),basePath:'/collection/'});
  assert.deepEqual(preview.querySelectorAll('li').map(node=>node.textContent),['wingspan']);
  assert.equal(published.querySelector('.knott-weave-count').textContent,'6');
  files.set('fabric/weaves/saved.yaml',stringify(saved));
  const afterPublish=embed('available-games-count'),stopAfter=await mountWeaves(afterPublish,{knott:create({storage:null}),basePath:'/collection/'});
  assert.deepEqual(afterPublish.querySelectorAll('li').map(node=>node.textContent),['wingspan']);
  assert.equal(afterPublish.querySelector('.knott-weave-count'),null);
  configuration.type='randomiser';configuration.buttonLabel='Pick tonight';
  await store.stageFile('fabric/weaves/saved.yaml',stringify(saved));
  await until(()=>preview.querySelector('button')?.textContent==='Pick tonight');
  const beforeSecondPublish=embed('available-games-count'),stopBeforeSecond=await mountWeaves(beforeSecondPublish,{knott:create({storage:null}),basePath:'/collection/'});
  assert.equal(beforeSecondPublish.querySelector('button'),null);assert.deepEqual(beforeSecondPublish.querySelectorAll('li').map(node=>node.textContent),['wingspan']);
  files.set('fabric/weaves/saved.yaml',stringify(saved));
  const final=embed('available-games-count'),stopFinal=await mountWeaves(final,{knott:create({storage:null}),basePath:'/collection/'});
  assert.equal(final.querySelector('button').textContent,'Pick tonight');
  await final.querySelector('button').fire('click');
  assert.equal(final.querySelector('a').textContent,'wingspan');
  assert.equal(final.querySelector('a').href,'/collection/games/wingspan/');
  assert.deepEqual(configuration.filters,[{field:'min_players',operator:'eq',value:1}]);
  assert.deepEqual(configuration.selectedIds,['azul','wingspan']);assert.equal(configuration.display,'id');
  assert.equal(configuration.id,'available-games-count');
  stopPreview();stopPublished();stopAfter();stopBeforeSecond();stopFinal();
});

test('randomiser shares the renderer, handles no matches, and picking does not write data',async()=>{
  const {store}=await project(),node=root(),config={type:'randomiser',source:'games',name:'Game picker',selectedIds:['azul'],buttonLabel:'Pick a game'};
  const dispose=await mountWeave(node,{knott:store,config,basePath:'/collection/'});
  const action=node.querySelector('button');assert.equal(action.textContent,'Pick a game');assert.equal(action.querySelector('.icon').attributes['aria-hidden'],'true');
  assert.equal(action.disabled,false);await action.fire('click');assert.equal(node.querySelector('a').textContent,'Azul');assert.equal(node.querySelector('a').href,'/collection/games/azul/');
  assert.equal(store.changes().length,0);
  await store.update('games','azul',{entryOnly:true});await until(()=>node.textContent.includes('Ready to pick.'));await action.fire('click');
  assert.equal(node.querySelector('a'),null);assert.match(node.querySelector('.knott-weave-selection').textContent,/Azul/);dispose();
  const empty=root(),stopEmpty=await mountWeave(empty,{knott:store,config:{...config,selectedIds:['missing']},basePath:'/collection/'});
  assert.equal(empty.querySelector('button').disabled,true);assert.match(empty.textContent,/No matching knots/);stopEmpty();
});

test('legacy inline embeds remain supported and can mount again after cleanup',async()=>{
  const {store}=await project(),watched=observe(store),node=embed(''),source=doc.createElement('script');
  source.setAttribute('data-knott-config','');source.textContent=JSON.stringify({name:'Snapshot counter',type:'counter',source:'games',filters:[]});node.append(source);
  const dispose=await mountWeaves(node,{knott:watched.knott,basePath:'/collection/'});assert.equal(node.querySelector('.knott-weave-count').textContent,'6');assert.equal(watched.count(),1);
  await store.stageFile('fabric/weaves/saved.yaml','[]');await until(()=>node.querySelector('.knott-weave-count')?.textContent==='6');
  dispose();assert.equal(watched.count(),0);
  const remount=await mountWeaves(node,{knott:watched.knott,basePath:'/collection/'});assert.equal(node.querySelector('.knott-weave-count').textContent,'6');remount();assert.equal(watched.count(),0);
});

test('a slower replaced preview cannot overwrite its successor or report an old result',async()=>{
  const {store}=await project(),node=root();let release,oldResults=0;
  const delayed=new Promise(resolve=>{release=resolve;});
  const first=mountWeave(node,{knott:{...store,get:async()=>delayed},config:{name:'Old',source:'games',type:'counter'},observe:false,onResult:()=>oldResults++});
  const second=await mountWeave(node,{knott:store,config:{name:'Current',source:'games',type:'counter'},observe:false});
  release([]);const disposeFirst=await first;
  assert.equal(oldResults,0);assert.equal(node.querySelector('h3').textContent,'Current');assert.equal(node.querySelector('.knott-weave-count').textContent,'6');
  disposeFirst();assert.equal(node.querySelector('h3').textContent,'Current');second();assert.equal(node.textContent,'');
});

test('saved-ID embeds resolve both assets from the HTML source at root and nested paths',()=>{
  const code=generateEmbed('game-picker',{basePath:'../../'});
  assert.match(code,/<section class="knott-weave" data-knott-weave="game-picker"><\/section>/);
  assert.ok(code.includes('<script type="module" src="../../fabric/weaves/embed.js"></script>'));
  assert.ok(code.includes('href="../../fabric/weaves/style.css"'));
  assert.ok(!code.includes('data-knott-config'));assert.ok(!code.includes('import '));
  for(const [prefix,sourceURL] of [['./','https://example.test/project/index.html'],['../../../','https://example.test/project/fabric/themes/index/index.html']]){
    const embedCode=generateEmbed('game-picker',{basePath:prefix});
    const [css,module]=[...embedCode.matchAll(/(?:href|src)="([^"]+)"/g)].map(match=>new URL(match[1],sourceURL).pathname);
    assert.equal(css,'/project/fabric/weaves/style.css');assert.equal(module,'/project/fabric/weaves/embed.js');
  }
  assert.throws(()=>generateEmbed('" onclick="alert(1)'),/valid ID/);assert.throws(()=>generateEmbed(''),/valid ID/);
  assert.throws(()=>generateEmbed('game-picker',{basePath:'https://example.com/'}),/relative path/);
  assert.ok(!generateEmbed('game-picker',{basePath:'folder"><img src=x>/'}).includes('<img'));
});

test('the external loader mounts saved IDs using published data even when matching browser drafts exist',async()=>{
  const {files}=await project(),repositoryBase=new URL('../../',import.meta.url);
  const values=new Map();let writes=0,reads=0;
  const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>{writes++;values.set(key,value);}};
  const fetcher=async url=>{reads++;const path=new URL(url).href.slice(repositoryBase.href.length);return {ok:files.has(path),status:files.has(path)?200:404,text:async()=>files.get(path)||''};};
  const draftClient=createKnott({base:repositoryBase,fetcher,storage}),saved=await loadWeaves(draftClient);
  saved.find(item=>item.id==='available-games-count').filters=[{field:'min_players',operator:'eq',value:1}];
  await draftClient.stageFile('fabric/weaves/saved.yaml',stringify(saved));
  const writeCount=writes,body=root(),first=embed('available-games-count'),second=embed('available-games-count');body.append(first,second);
  const globals=new Map(['document','fetch','localStorage'].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
  Object.defineProperty(globalThis,'document',{configurable:true,value:{...doc,querySelectorAll:selector=>body.querySelectorAll(selector)}});
  Object.defineProperty(globalThis,'fetch',{configurable:true,value:fetcher});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
  try{
    const moduleURL=new URL('../../fabric/weaves/embed.js',import.meta.url);
    await import(moduleURL);
    assert.equal(first.querySelector('.knott-weave-count').textContent,'6');
    assert.equal(second.querySelector('.knott-weave-count').textContent,'6');
    assert.equal(writes,writeCount);
    const afterFirstImport=reads;await import(moduleURL);
    assert.equal(reads,afterFirstImport);
    assert.equal(first.querySelectorAll('.knott-weave-count').length,1);
  }finally{
    for(const [name,descriptor] of globals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
  }
});

test('the external loader shares one input writer and Workbench drafts while read weaves stay published-only',async()=>{
  const {files}=await project(),repositoryBase=new URL('../../',import.meta.url);
  files.set('fabric/weaves/saved.yaml',stringify([
    {id:'log-a-play',name:'Log a play',type:'form',source:'plays',mode:'create',fields:['game_id','date','players']},
    {id:'plays-count',name:'Plays',type:'counter',source:'plays'}
  ]));
  const values=new Map();let writes=0;
  const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>{writes++;values.set(key,value);}};
  const fetcher=async url=>{const path=new URL(url).href.slice(repositoryBase.href.length);return {ok:files.has(path),status:files.has(path)?200:404,text:async()=>files.get(path)||''};};
  const body=root(),first=embed('log-a-play'),second=embed('log-a-play'),count=embed('plays-count');body.append(first,second,count);
  const globals=new Map(['document','fetch','localStorage'].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
  Object.defineProperty(globalThis,'document',{configurable:true,value:{...doc,querySelectorAll:selector=>body.querySelectorAll(selector)}});
  Object.defineProperty(globalThis,'fetch',{configurable:true,value:fetcher});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
  const fill=async(node,name,value)=>{
    const input=[...node.querySelectorAll('input'),...node.querySelectorAll('select')].find(item=>item.name===name);
    assert.ok(input,`Missing form control: ${name}`);input.value=value;await input.fire('input');
  };
  try{
    const moduleURL=new URL('../../fabric/weaves/embed.js?input-loader-test',import.meta.url);
    await import(moduleURL);
    assert.equal(count.querySelector('.knott-weave-count').textContent,'3');
    assert.equal(writes,0);
    for(const [node,game] of [[first,'azul'],[second,'root']]){
      await fill(node,'game_id',game);await fill(node,'date','2026-12-06');await fill(node,'players','4');
      await node.querySelector('form').fire('submit');
      assert.match(node.querySelector('.knott-weave-status').textContent,/Draft saved in this browser/);
    }
    assert.equal(writes,2,'Both forms must share current draft state without a same-page storage conflict.');
    const workbench=createKnott({base:repositoryBase,fetcher,storage});
    const plays=await workbench.get('plays');
    assert.equal(plays.length,5);assert.equal(plays.at(-1).game_id,'root');assert.equal(plays.at(-1).players,4);
    assert.deepEqual(workbench.changes().map(file=>file.path),['data/strings/plays.yaml']);
    assert.equal(count.querySelector('.knott-weave-count').textContent,'3');
    const published=createKnott({base:repositoryBase,fetcher,storage:null});
    assert.equal((await published.get('plays')).length,3);
    assert.ok([...values.keys()].every(key=>key.startsWith('knott:drafts:v2:')));
  }finally{
    for(const [name,descriptor] of globals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
  }
});

test('contextual filtered lists include entry-only related knots, hide true emptiness, and show errors',async()=>{
 const {store}=await project();
 await store.update('games','azul',{entryOnly:true});
 const config={name:'Related',source:'games',type:'filter',hideEmpty:true,filters:[{field:'id',operator:'eq',context:'knotId'}]};
 const matching=root(), empty=root(), missing=root(), preview=root();
 const dispose=await mountWeave(matching,{knott:store,config,context:{knotId:'azul'}});
 assert.equal(matching.hidden,false);assert.equal(matching.querySelectorAll('li').length,1);assert.equal(matching.querySelectorAll('a').length,0);
 const d2=await mountWeave(empty,{knott:store,config,context:{knotId:'missing'}});assert.equal(empty.hidden,true);
 const d3=await mountWeave(missing,{knott:store,config});assert.equal(missing.hidden,false);assert.match(missing.textContent,/Missing page value: knotId/);
 const d4=await mountWeave(preview,{knott:store,config,context:{knotId:'missing'},preview:true});assert.equal(preview.hidden,false);assert.match(preview.textContent,/No matching knots/);
 [dispose,d2,d3,d4].forEach(fn=>fn());
});

test('Filter embeds share a named Thread, preserve independent legacy results and visitor choices across data changes',async()=>{
  const {store}=await project(), observed=observe(store);
  const filters=[{id:'player-filter',name:'Players',type:'filter-controls',source:'games',thread:'shelf',controls:[{id:'players',label:'Players',kind:'range-contains',minField:'min_players',maxField:'max_players'}],filters:[{field:'available',operator:'eq',value:true}]},
    {id:'type-filter',name:'Type',type:'filter-controls',source:'games',thread:'shelf',controls:[{id:'type',label:'Type',kind:'multiselect',field:'categories'}]},
    {id:'independent',name:'All',type:'counter',source:'games'}];
  await store.stageFile('fabric/weaves/saved.yaml',stringify(filters));const before=store.changes();const page=root(),a=embed('player-filter'),b=embed('type-filter'),c=embed('independent');page.append(a,b,c);
  const stop=await mountWeaves(page,{knott:observed.knott});await until(()=>a.textContent.includes('6 matching knots')&&b.textContent.includes('6 matching knots'));
  const player=a.querySelectorAll('input').find(n=>n.name==='filter-players');player.value='1';await player.fire('input');assert.match(a.textContent,/2 matching knots/);assert.match(b.textContent,/2 matching knots/);assert.equal(c.querySelector('.knott-weave-count').textContent,'6');
  const category=b.querySelectorAll('input').find(n=>n.value==='Engine building');category.checked=true;await category.fire('change');assert.match(a.textContent,/1 matching knot/);assert.match(b.textContent,/1 matching knot/);
  assert.deepEqual(store.changes(),before);await a.querySelector('button').fire('click');assert.match(b.textContent,/1 matching knot/);
  await store.update('games','wingspan',{available:false});await until(()=>a.textContent.includes('0 matching knots')&&b.textContent.includes('0 matching knots'));
  assert.equal(b.querySelectorAll('input').find(n=>n.value==='Engine building').checked,true);await b.querySelector('button').fire('click');assert.match(a.textContent,/5 matching knots/);assert.equal(c.querySelector('.knott-weave-count').textContent,'6');
  stop();assert.equal(observed.count(),0);assert.equal(a.textContent,'');assert.equal(b.textContent,'');
});

test('Filter ranges retain the previous valid contribution on invalid input and only use one source read pair',async()=>{
  const {store}=await project();let gets=0,schemas=0;const client={...store,get(...args){gets++;return store.get(...args);},schema(...args){schemas++;return store.schema(...args);}};
  const node=root(),config={type:'filter-controls',name:'Range',source:'games',thread:'shelf',controls:[{id:'range',label:'Minimum players range',kind:'number-range',field:'min_players'}]};
  const stop=await mountWeave(node,{knott:client,config,preview:true});await until(()=>node.textContent.includes('6 matching knots'));
  const find=name=>node.querySelectorAll('input').find(n=>n.name===name);const from=find('filter-range-min'),to=find('filter-range-max');
  from.value='2';await from.fire('input');assert.match(node.textContent,/4 matching knots/);to.value='1';await to.fire('input');assert.match(node.textContent,/Previous filters retained/);assert.match(node.textContent,/4 matching knots/);assert.equal(gets,1);assert.equal(schemas,1);
  to.value='2';await to.fire('input');assert.doesNotMatch(node.textContent,/Previous filters retained/);assert.match(node.textContent,/4 matching knots/);await node.querySelector('button').fire('click');assert.match(node.textContent,/6 matching knots/);assert.equal(gets,1);assert.equal(schemas,1);stop();
});

test('connected consumers share a Filter Thread, keep local rules and never widen an empty pool',async()=>{
  const {store}=await project();let gets=0,schemas=0;
  const observed=observe(store),client={...observed.knott,get(...args){gets++;return store.get(...args);},schema(...args){schemas++;return store.schema(...args);}};
  const filter={id:'players',name:'Players',type:'filter-controls',source:'games',thread:'shelf',controls:[{id:'count',label:'Players',kind:'range-contains',minField:'min_players',maxField:'max_players'}]};
  const base={source:'games',fromThread:'shelf'};
  await store.stageFile('fabric/weaves/saved.yaml',stringify([filter,{...base,id:'count',type:'counter'},{...base,id:'list',type:'filter',selectedIds:['azul','wingspan']},{...base,id:'pick',type:'randomiser',resultCount:3},{id:'all',source:'games',type:'counter'}]));
  const page=root(),a=embed('players'),b=embed('count'),c=embed('list'),d=embed('pick'),e=embed('all');page.append(a,b,c,d,e);
  const before=store.changes();const stop=await mountWeaves(page,{knott:client,basePath:'/collection/'});await until(()=>b.querySelector('.knott-weave-count')?.textContent==='6');
  assert.equal(gets,2);assert.equal(schemas,2); // one Thread plus independent Counter
  const input=a.querySelector('input');input.value='1';await input.fire('input');await until(()=>b.querySelector('.knott-weave-count')?.textContent==='2');
  assert.equal(c.querySelectorAll('li').length,1);assert.equal(e.querySelector('.knott-weave-count').textContent,'6');
  await d.querySelector('button').fire('click');assert.equal(d.querySelectorAll('li').length,2);assert.equal(new Set(d.querySelectorAll('li').map(n=>n.textContent)).size,2);
  input.value='99';await input.fire('input');await until(()=>d.querySelector('button').disabled&&b.querySelector('.knott-weave-count')?.textContent==='0');
  assert.match(d.textContent,/No matching knots/);assert.equal(d.querySelectorAll('li').length,0);assert.match(c.textContent,/No matching knots/);
  assert.equal(gets,2);assert.equal(schemas,2);assert.deepEqual(store.changes(),before);
  await a.querySelector('button').fire('click');await until(()=>b.querySelector('.knott-weave-count')?.textContent==='6');assert.match(d.textContent,/Ready to pick/);
  assert.equal(validateWeave({...base,type:'randomiser',resultCount:3}).resultCount,3);assert.throws(()=>validateWeave({...base,type:'counter',fromThread:'../shelf'}),/Thread/);
  stop();assert.equal(observed.count(),0);
});

test('a connected embed can explicitly choose a Thread and a mismatched String fails closed',async()=>{
  const {store}=await project();const node=root(),a=embed('filter'),b=embed('count'),c=embed('bad');b.dataset.knottThread='shelf';node.append(a,b,c);
  await store.stageFile('fabric/weaves/saved.yaml',stringify([{id:'filter',type:'filter-controls',source:'games',thread:'shelf',controls:[{id:'search',label:'Search',kind:'search',field:'title'}]},{id:'count',type:'counter',source:'games'},{id:'bad',type:'counter',source:'plays',fromThread:'shelf'}]));
  const stop=await mountWeaves(node,{knott:store});await until(()=>b.querySelector('.knott-weave-count')?.textContent==='6');
  assert.match(c.textContent,/already uses String games/);assert.equal(c.querySelector('.knott-weave-count'),null);
  const input=a.querySelector('input');input.value='Azul';await input.fire('input');await until(()=>b.querySelector('.knott-weave-count')?.textContent==='1');stop();
});

test('previously inactive Filter settings on a legacy read weave stay inactive',async()=>{
  const {store}=await project(),node=root(),a=embed('filter'),b=embed('count');node.append(a,b);
  const controls=[{id:'search',label:'Search',kind:'search',field:'title'}];
  await store.stageFile('fabric/weaves/saved.yaml',stringify([{id:'filter',type:'filter-controls',source:'games',thread:'shelf',controls},{id:'count',type:'counter',source:'games',thread:'shelf',controls}]));
  const stop=await mountWeaves(node,{knott:store});await until(()=>b.querySelector('.knott-weave-count')?.textContent==='6');const input=a.querySelector('input');input.value='Azul';await input.fire('input');assert.equal(b.querySelector('.knott-weave-count').textContent,'6');stop();
});

test('presentation is optional, placement overrides saved presentation and saved changes do not change data',async()=>{
  const {store}=await project(),page=root(),a=embed('count'),b=embed('count'),c=embed('count');page.append(a,b,c);b.dataset.knottPresentation='inline';c.dataset.knottPresentation='block';
  const config={id:'count',type:'counter',source:'games',presentation:'compact'};
  await store.stageFile('fabric/weaves/saved.yaml',stringify([config]));const before=store.changes();
  const stop=await mountWeaves(page,{knott:store});
  assert.equal(a.dataset.knottPresentationResolved,'compact');assert.equal(b.dataset.knottPresentationResolved,'inline');assert.equal(c.dataset.knottPresentationResolved,undefined);
  for(const n of [a,b,c]){assert.equal(n.querySelector('.knott-weave-count').textContent,'6');assert.match(n.querySelector('.knott-weave-status').textContent,/6 matching knots/);}
  assert.deepEqual(store.changes(),before);assert.equal((await loadWeaves(store))[0].presentation,'compact');
  delete config.presentation;await store.stageFile('fabric/weaves/saved.yaml',stringify([config]));await until(()=>a.dataset.knottPresentationResolved===undefined&&a.querySelector('.knott-weave-count')?.textContent==='6');
  assert.equal(b.dataset.knottPresentationResolved,'inline');stop();assert.equal(b.dataset.knottPresentationResolved,undefined);assert.equal(b.dataset.knottPresentation,'inline');
  assert.match(generateEmbed('count',{presentation:'compact'}),/data-knott-presentation="compact"/);assert.doesNotMatch(generateEmbed('count'),/data-knott-presentation/);
  assert.throws(()=>generateEmbed('count',{presentation:'headless'}),/Headless/);assert.throws(()=>validateWeave({...config,presentation:'invalid'}),/presentation/);
  const invalid=embed('count');invalid.dataset.knottPresentation='invalid';const clear=await mountWeaves(invalid,{knott:store});assert.match(invalid.textContent,/presentation/);clear();
});

test('headless reads share a Thread without DOM or extra source reads, and draws never widen the pool',async()=>{
  const {store}=await project(),observed=observe(store);let gets=0,schemas=0;
  const client={...observed.knott,get(...args){gets++;return store.get(...args);},schema(...args){schemas++;return store.schema(...args);}};
  const threads=createThreadRegistry({knott:client});const thread=threads.open('shelf','games');
  let count,list,pick;const states=[];const base={knott:client,threads,onStatus:value=>states.push(value.status)};
  const config={source:'games',fromThread:'shelf'};
  const stopCount=await mountHeadlessWeave({...base,config:{...config,type:'counter'},onResult:v=>count=v});
  const stopList=await mountHeadlessWeave({...base,config:{...config,type:'filter'},onResult:v=>list=v});
  const stopPick=await mountHeadlessWeave({...base,config:{...config,type:'randomiser',resultCount:3},onResult:v=>pick=v});
  assert.equal(count.result,6);assert.equal(list.result.length,6);assert.equal(pick.result,null);assert.equal(gets,1);assert.equal(schemas,1);
  const drawn=await stopPick.draw();assert.equal(drawn.result.length,3);assert.equal(new Set(drawn.result.map(x=>x.id)).size,3);
  thread.setFilters('title',[{field:'title',operator:'eq',value:'Azul'}]);await until(()=>count.result===1&&list.result.length===1&&pick.matchingCount===1);
  assert.equal(pick.result,null);assert.equal(list.result[0].title,'Azul');assert.equal((await stopPick.draw()).result.length,1);
  thread.setFilters('title',[{field:'title',operator:'eq',value:'not a game'}]);await until(()=>count.result===0&&pick.matchingCount===0);assert.deepEqual((await stopPick.draw()).result,[]);assert.equal(gets,1);assert.equal(schemas,1);assert.equal(store.changes().length,0);
  assert.ok(states.includes('ready'));stopCount();stopList();stopPick();assert.equal(await stopPick.draw(),undefined);threads.dispose();assert.equal(observed.count(),0);
});

test('headless validation, failures and disposal are explicit; author owns error rendering',async()=>{
  const {store}=await project();const statuses=[];let calls=0;
  const broken={...store,get:async()=>{throw new Error('source unavailable');}};
  const options={knott:broken,config:{type:'counter',source:'games'},onResult:()=>calls++,onStatus:status=>statuses.push(status)};
  const stop=await mountHeadlessWeave(options);assert.deepEqual(statuses,[{status:'loading'},{status:'error',error:'source unavailable'}]);assert.equal(calls,0);stop();
  await assert.rejects(mountHeadlessWeave({...options,config:{type:'form',source:'games'}}),/read|Randomiser/);
  await assert.rejects(mountHeadlessWeave({...options,onStatus:undefined}),/callbacks/);
  const watched=observe(store);let release;let waiting=false;const delayed={...watched.knott,get:async(...args)=>{if(waiting)await new Promise(r=>release=r);return store.get(...args);}};
  const changes=[];const dispose=await mountHeadlessWeave({knott:delayed,config:{type:'randomiser',source:'games'},onStatus:()=>{},onResult:r=>changes.push(r)});waiting=true;const draw=dispose.draw();await until(()=>!!release);dispose();release();await draw;assert.equal(changes.length,1);assert.equal(watched.count(),0);
});

test('restyling a mounted Filter and connected picker preserves active conditions and eligibility',async()=>{
  const {store}=await project(),page=root(),a=embed('players'),b=embed('pick');page.append(a,b);
  const config=[{id:'players',source:'games',type:'filter-controls',thread:'shelf',presentation:'inline',controls:[{id:'players',label:'Players',kind:'range-contains',minField:'min_players',maxField:'max_players'}]},{id:'pick',source:'games',type:'randomiser',fromThread:'shelf'}];
  await store.stageFile('fabric/weaves/saved.yaml',stringify(config));const stop=await mountWeaves(page,{knott:store});
  await until(()=>a.querySelector('input')&&b.querySelector('button')?.disabled===false);const input=a.querySelector('input');input.value='1';await input.fire('input');await until(()=>b.textContent.includes('2 matching knots'));await b.querySelector('button').fire('click');const result=b.querySelector('.knott-weave-selection').textContent;assert.notEqual(result,'Ready to pick.');
  config[0].presentation='compact';config[1].presentation='inline';await store.stageFile('fabric/weaves/saved.yaml',stringify(config));await until(()=>a.dataset.knottPresentationResolved==='compact'&&b.dataset.knottPresentationResolved==='inline');
  assert.equal(a.querySelector('input'),input);assert.equal(input.value,'1');assert.match(a.textContent,/2 matching knots/);assert.match(b.textContent,/2 matching knots/);await b.querySelector('button').fire('click');assert.ok(['Wingspan','Cascadia'].includes(b.querySelector('.knott-weave-selection').textContent));stop();
});

test('visible reference matcher selects references, renders coverage, and clears without changing saved data',async()=>{
  const {store}=await project(),node=root();
  const config={type:'reference-matcher',source:'plays',matchField:'game_id',name:'Match games'};
  const before=store.changes();const stop=await mountWeave(node,{knott:store,config});
  assert.match(node.textContent,/Select references/);
  const select=node.querySelector('.knott-weave-match-controls').querySelector('select');
  select.value='azul';await select.fire('change');
  assert.match(node.textContent,/1 of 1 references · 100%/);
  assert.equal(node.querySelectorAll('progress').length,2);
  assert.match(node.textContent,/2 matching knots of 3/);
  const remove=node.querySelector('.knott-weave-match-selected').querySelector('button');await remove.fire('click');
  assert.match(node.textContent,/Select references/);assert.deepEqual(store.changes(),before);stop();
});

test('Reference matcher shares a source Thread and preserves selection when the pool changes',async()=>{
  const {store}=await project(),threads=createThreadRegistry({knott:store});
  const thread=threads.open('history','plays');let latest;
  const stop=await mountHeadlessWeave({knott:store,threads,config:{type:'reference-matcher',source:'plays',matchField:'game_id',fromThread:'history'},referenceIds:['azul'],onResult:value=>latest=value,onStatus:()=>{}});
  assert.equal(latest.matchingCount,2);thread.setFilters('players',[{field:'players',operator:'eq',value:3}]);
  await until(()=>latest.matchingCount===1);assert.deepEqual(latest.referenceIds,['azul']);assert.equal(latest.matches[0].id,'play-01');
  stop();threads.dispose();
});

test('saved Reference matcher retains visitor choices when the presentation or target data changes',async()=>{
  const {store}=await project(),node=embed('match');const config={id:'match',type:'reference-matcher',source:'plays',matchField:'game_id'};
  await store.stageFile('fabric/weaves/saved.yaml',stringify([config]));const stop=await mountWeaves(node,{knott:store});
  const choose=node.querySelector('.knott-weave-match-controls').querySelector('select');choose.value='azul';await choose.fire('change');
  assert.match(node.textContent,/2 matching knots/);
  await store.stageFile('fabric/weaves/saved.yaml',stringify([{...config,presentation:'compact'}]));
  await until(()=>node.dataset.knottPresentationResolved==='compact'&&node.textContent.includes('2 matching knots'));
  assert.equal(node.querySelector('.knott-weave-match-controls').querySelector('select'),choose);stop();
});

test('Aggregate saved and headless mounts resolve references and use identical read-only calculations',async()=>{
  const {store,files}=await project(),config={id:'stats',name:'Statistics',type:'aggregate',source:'plays',aggregate:{operation:'count',groupBy:'game_id',order:'value-desc'},chart:'bar'};
  files.set('fabric/weaves/saved.yaml',stringify([config]));const before=store.changes(),node=root(),results=[];
  const dispose=await mountWeave(node,{knott:store,config,onResult:r=>results.push(r.result)});assert.ok(node.querySelector('.knott-aggregate-bars'));assert.match(node.textContent,/Azul/);assert.match(node.textContent,/Root/);assert.ok(node.querySelector('table'));
  const head=[];const stop=await mountHeadlessWeave({knott:store,config,onResult:r=>head.push(r.result),onStatus:()=>{}});assert.deepEqual(head[0],results[0]);assert.deepEqual(head[0].rows.map(r=>[r.key,r.value]),[['azul',2],['root',1]]);assert.deepEqual(store.changes(),before);stop();dispose();
  const scope=root(),saved=embed('stats');scope.append(saved);const unmount=await mountWeaves(scope,{knott:store});assert.ok(saved.querySelector('.knott-aggregate-bars'));unmount();
});
test('Aggregate chart guards reject unsuitable definitions and fall back to data tables for unsuitable results',async()=>{
  const {store}=await project(),schema=await store.schema('plays'),base={type:'aggregate',source:'plays',aggregate:{operation:'count',groupBy:'game_id'}};
  assert.throws(()=>validateWeave({...base,chart:'line'},schema),/Number or Date/);assert.throws(()=>validateWeave({...base,chart:'value'},schema),/ungrouped/);
  assert.throws(()=>validateWeave({...base,chart:'donut',aggregate:{operation:'mean',field:'players',groupBy:'game_id'}},schema),/additive/);
  const node=root(),dispose=await mountWeave(node,{knott:store,config:{...base,chart:'donut'}});assert.ok(node.querySelector('.knott-aggregate-donut'));assert.ok(node.querySelector('table'));dispose();
  const empty=root(),stop=await mountWeave(empty,{knott:store,config:{...base,chart:'bar',filters:[{field:'players',operator:'gt',value:100}]}});assert.match(empty.textContent,/No matching groups/);stop();
});

test('saved Aggregate embeds share a Page Thread with Filter and Counter; local conditions and baseline are retained',async()=>{
 const {store}=await project(),observed=observe(store);let reads=0;
 const client={...observed.knott,get(name){if(name==='plays')reads++;return store.get(name);}};
 const definition={id:'history',name:'History',source:'plays',filters:[{field:'players',operator:'gte',value:2}]};
 // Restrict the baseline to Azul; Root must not reappear when visitor filters clear.
 definition.filters.push({field:'game_id',operator:'eq',value:'azul'});
 const threads=createThreadRegistry({knott:client,definitions:[definition]});
 const configs=[{id:'filter',type:'filter-controls',source:'plays',thread:'history',controls:[{id:'players',kind:'number',label:'Players',field:'players'}]},{id:'count',type:'counter',source:'plays'},{id:'monthly',type:'aggregate',source:'plays',aggregate:{operation:'count',groupBy:'date',interval:'month'},chart:'bar'},
  {id:'mean',type:'aggregate',source:'plays',fromThread:'history',aggregate:{operation:'mean',field:'players'},chart:'value',filters:[{field:'players',operator:'gte',value:3}]}];
 await store.stageFile('fabric/weaves/saved.yaml',stringify(configs));
 const scope=root(),filter=embed('filter'),counter=embed('count'),monthly=embed('monthly'),mean=embed('mean');counter.dataset.knottThread='history';monthly.dataset.knottThread='history';scope.append(filter,counter,monthly,mean);
 const before=store.changes(),stop=await mountWeaves(scope,{knott:client,threads});
 await until(()=>counter.querySelector('.knott-weave-count')?.textContent==='2'&&monthly.querySelectorAll('.knott-aggregate-bar-row').length===2&&mean.querySelector('.knott-weave-count')?.textContent==='3');
 assert.equal(reads,1);assert.match(monthly.textContent,/2026-11/);assert.match(monthly.textContent,/2026-12/);assert.doesNotMatch(monthly.textContent,/2026-09/);
 const input=filter.querySelector('input');input.value='2';await input.fire('input');await until(()=>counter.querySelector('.knott-weave-count')?.textContent==='1'&&monthly.querySelectorAll('.knott-aggregate-bar-row').length===1&&mean.querySelector('.knott-weave-count')?.textContent==='—');
 assert.match(monthly.textContent,/2026-12/);assert.doesNotMatch(monthly.textContent,/2026-11/);
 input.value='99';await input.fire('input');await until(()=>counter.querySelector('.knott-weave-count')?.textContent==='0'&&monthly.textContent.includes('No matching groups.'));
 await filter.querySelector('button').fire('click');await until(()=>counter.querySelector('.knott-weave-count')?.textContent==='2'&&monthly.querySelectorAll('.knott-aggregate-bar-row').length===2);assert.doesNotMatch(monthly.textContent,/2026-09/);
 assert.equal(reads,1);assert.deepEqual(store.changes(),before);stop();threads.dispose();assert.equal(observed.count(),0);
});

test('headless connected Aggregate updates reference labels and stops listening on disposal',async()=>{
 const {store}=await project(),observed=observe(store),threads=createThreadRegistry({knott:observed.knott});const view=threads.open('plays-view','plays');let result;
 const config={type:'aggregate',source:'plays',fromThread:'plays-view',aggregate:{operation:'count',groupBy:'game_id'}};
 const stop=await mountHeadlessWeave({knott:observed.knott,threads,config,onResult:r=>result=r.result,onStatus:()=>{}});
 assert.deepEqual(result.rows.map(r=>[r.label,r.value]),[['Azul',2],['Root',1]]);
 view.setFilters('players',[{field:'players',operator:'eq',value:3}]);await until(()=>result.matchingCount===1);assert.deepEqual(result.rows.map(r=>[r.label,r.value]),[['Azul',1]]);
 await store.update('games','azul',{title:'Azul revised'});await until(()=>result.rows[0].label==='Azul revised');
 stop();const last=result;view.clearFilters('players');await new Promise(resolve=>setTimeout(resolve,10));assert.equal(result,last);threads.dispose();assert.equal(observed.count(),0);
 assert.throws(()=>validateWeave({...config,fromThread:'../bad'}),/Thread/);
});

test('connected relational aggregate responds to related record updates and owner Thread filters',async()=>{
 const {files,create}=await project();const schema=parse(files.get('data/schemas/games.yaml'));schema.fields.push({name:'play_records',type:'relation',string:'plays',reference:'game_id'});files.set('data/schemas/games.yaml',stringify(schema));const store=create();
 const node=root(),scope=root(),filter=embed('owner-filter');scope.append(filter,node);node.dataset.knottWeave='coverage';const manifest=parse(files.get('knott.yaml'));manifest.fabric??={};manifest.fabric.threads=[{id:'owners',name:'Owners',source:'games',filters:[{field:'available',operator:'eq',value:true}]}];files.set('knott.yaml',stringify(manifest));
 files.set('fabric/weaves/saved.yaml',stringify([{id:'owner-filter',type:'filter-controls',source:'games',thread:'owners',controls:[{id:'min',kind:'number',label:'Minimum',field:'min_players'}]},{id:'coverage',type:'aggregate',source:'games',fromThread:'owners',aggregate:{operation:'count',relation:'play_records',relationMode:'coverage'},chart:'bar'}]));
 const dispose=await mountWeaves(scope,{knott:store});await until(()=>node.querySelector('.knott-aggregate-bars')?.textContent.includes('With related records2'));assert.match(node.querySelector('.knott-aggregate-bars').textContent,/Without related records4/);
 await store.update('plays','play-02',{game_id:'wingspan'});await until(()=>node.querySelector('.knott-aggregate-bars')?.textContent.includes('With related records2'));
 const input=filter.querySelector('input');input.value='1';await input.fire('input');await until(()=>node.querySelector('.knott-aggregate-bars')?.textContent.includes('With related records1'));assert.match(node.querySelector('.knott-aggregate-bars').textContent,/Without related records1/);
 await store.update('plays','play-02',{game_id:'azul'});await until(()=>node.querySelector('.knott-aggregate-bars')?.textContent.includes('With related records0'));assert.match(node.querySelector('.knott-aggregate-bars').textContent,/Without related records2/);dispose();
});
