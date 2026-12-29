import test from 'node:test';
import assert from 'node:assert/strict';
import {createKnott} from '../core/knott.js';
import {stringify} from '../core/yaml.js';
import {assertThemeContract, loadThemeContract, loadThemeContext, legacyHints, discoverThreads, mergeThemeSettings, applyThemeOverrides, compatibleRoleFields} from '../core/theme-contract.js';

const contract={format:1,name:'Shelf',version:'1.0',settings:[
 {key:'games',label:'Games String',type:'string',default:'games',legacy:'games'},
 {key:'thread',label:'Thread',type:'thread',default:'shelf',legacy:'thread'},
 {key:'count',label:'Recent plays',type:'number',integer:true,min:1,default:5,legacy:'recentPlays'},
 {key:'title',label:'Title',type:'text',required:true,default:'Default title',legacy:'title'},
 {key:'density',label:'Density',type:'select',options:['compact','comfortable'],default:'compact'},
 {key:'covers',label:'Covers',type:'boolean',default:true}
],roles:[{key:'duration',label:'Duration',sourceSetting:'games',types:['number'],default:'minutes',legacy:'fields.games.duration'}],threads:[{id:'shelf',label:'Catalogue',sourceSetting:'games',nameSetting:'thread'}]};
function fixture(){
 const manifest={fabric:{theme:'shelf',string:'games',custom:{keep:true}},strings:{games:{data:'data/games.yaml',schema:'data/games-schema.yaml'},plays:{data:'data/plays.yaml',schema:'data/plays-schema.yaml'}}};
 const files=new Map([['knott.yaml',stringify(manifest)],['fabric/themes/shelf/theme.yaml',stringify(contract)],['fabric/themes/shelf/settings.js',"export const settings = { title: 'Legacy title', games: 'games', thread: 'evening', recentPlays: 7, fields:{games:{duration:'duration'}} };"],['data/games.yaml','[]'],['data/plays.yaml','[]'],['data/games-schema.yaml',stringify({fields:[{name:'duration',type:'number'},{name:'minutes',type:'number'},{name:'title',type:'text'}]})],['data/plays-schema.yaml',stringify({fields:[{name:'players',type:'number'}]})]]);
 const values=new Map(), requests=[];
 const store=createKnott({base:'https://theme.test/fork/',storage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},fetcher:async url=>{const p=new URL(url).pathname.slice('/fork/'.length);requests.push(p);return{ok:files.has(p),status:files.has(p)?200:404,text:async()=>files.get(p)??''};}});
 return {manifest,files,store,requests};
}
test('optional theme contracts are checked data, not executable code, and legacy absence remains valid',async()=>{
 const {store,requests}=fixture();assert.deepEqual(await loadThemeContract(store,'shelf'),contract);assert.equal(await loadThemeContract(store,'index'),null);
 const count=requests.length;await assert.rejects(loadThemeContract(store,'../unsafe'),/folder/);assert.equal(requests.length,count);
 for(const edit of [c=>c.format=2,c=>c.settings.push(c.settings[0]),c=>c.settings[2].default=0,c=>c.roles[0].sourceSetting='count',c=>c.roles[0].types=['script'],c=>c.threads[0].id='../shelf',c=>c.settings[0].legacy='constructor.name',c=>c.threads[0].nameSetting='title']){const c=structuredClone(contract);edit(c);assert.throws(()=>assertThemeContract(c),/Theme contract/);}
 assert.equal(store.changes().length,0);
});
test('legacy hints never evaluate code, reject dynamic or mutable declarations, and explicit overrides take precedence',async()=>{
 const {store,manifest,files}=fixture();let context=await loadThemeContext(store,manifest);assert.equal(context.settings.title,'Legacy title');assert.equal(context.settings.thread,'evening');assert.equal(context.roles.duration,'duration');assert.equal(context.settings.covers,true);
 const source="export const settings = {thread: (globalThis.__knottThemeExecuted = true, 'unsafe')};";
 assert.equal(legacyHints(source)('thread').kind,'unknown');assert.equal(globalThis.__knottThemeExecuted,undefined);
 assert.equal(legacyHints("export const settings = {thread:'shelf'}; settings.thread='changed';")('thread').kind,'unknown');
 files.set('fabric/themes/shelf/settings.js',source);context=await loadThemeContext(store,manifest,'shelf',{fresh:true});assert.equal(context.settings.thread,undefined);assert.ok(context.unknown.includes('settings.thread'));
 context=await loadThemeContext(store,manifest,'shelf',{overrides:{settings:{thread:'mine'}}});assert.equal(context.settings.thread,'mine');assert.equal(context.settings.games,'games');assert.equal(globalThis.__knottThemeExecuted,undefined);
});
test('Thread discovery combines declarations and active saved types, respects source and detects ambiguous names',async()=>{
 const {store,manifest}=fixture(),context=await loadThemeContext(store,manifest);
 const choices=discoverThreads(manifest,[{id:'f',name:'Filter',type:'filter-controls',source:'games',thread:'evening'},{id:'r',type:'randomiser',source:'games',thread:'dormant',fromThread:'evening'},{id:'old',type:'filter',source:'games',thread:'inactive'},{id:'other',type:'counter',source:'plays',fromThread:'evening'},{id:'stats',type:'aggregate',source:'plays',fromThread:'statistics'},{id:'input',type:'form',source:'games',fromThread:'input-thread'}],context);
 assert.deepEqual(choices.map(c=>[c.name,c.source,c.conflict,c.origins.length]),[['evening','games',true,3],['evening','plays',true,1],['statistics','plays',false,1]]);
 assert.equal(choices[0].origins[0].label,'Shelf');assert.equal(store.changes().length,0);
});
test('theme overrides merge atomically with other project settings, reject incompatible mappings and reset to legacy',async()=>{
 const {store,files}=fixture();await store.setFabric({themeSettings:{shelf:{settings:{count:9,covers:false},roles:{duration:'minutes'}}}});
 await store.setFabric({themeSettings:{shelf:{settings:{title:'New title'}}}});
 const before=store.changes();for(const patch of [{settings:{count:1.5}},{settings:{thread:'bad/name'}},{settings:{games:'missing'}},{settings:{games:'plays'}},{roles:{duration:'title'}},{roles:{duration:'missing'}},{settings:{not_declared:true}}]){
  await assert.rejects(store.setFabric({themeSettings:{shelf:patch}}),/Theme contract/);assert.deepEqual(store.changes(),before);
 }
 await store.setFabric({themeSettings:{shelf:{settings:{count:null},roles:{duration:null}}}});
 const config=await store.config();assert.deepEqual(config.fabric.themeSettings,{shelf:{settings:{covers:false,title:'New title'}}});assert.deepEqual(config.fabric.custom,{keep:true});
 const context=await loadThemeContext(store,config);assert.equal(context.settings.count,7);assert.equal(context.roles.duration,'duration');assert.equal(context.settings.title,'New title');assert.equal(context.settings.covers,false);
 assert.deepEqual(store.changes().map(x=>x.path),['knott.yaml']);assert.match(files.get('fabric/themes/shelf/settings.js'),/Legacy title/);
 await store.setFabric({themeSettings:{shelf:{settings:{title:null,covers:null}}}});assert.equal((await store.config()).fabric.themeSettings,undefined);
});
test('role type and reference-target compatibility, immutable legacy adaptation and cross-theme merge',()=>{
 const ctx={settings:{games:'games'}};const def={types:['reference'],referenceSourceSetting:'games'};
 assert.deepEqual(compatibleRoleFields(def,ctx,{fields:[{name:'correct',type:'reference',string:'games'},{name:'wrong',type:'reference',string:'plays'}]}).map(f=>f.name),['correct']);
 const previous={shelf:{settings:{title:'A'}},other:{settings:{density:'compact'}}};assert.deepEqual(mergeThemeSettings(previous,{shelf:{settings:{count:3}}}),{shelf:{settings:{title:'A',count:3}},other:previous.other});
 const legacy={title:'Legacy',recentPlays:4,fields:{games:{duration:'old',image:'cover'}},other:()=>1};
 const result=applyThemeOverrides(contract,legacy,{settings:{title:'Project',count:2},roles:{duration:'minutes'}});
 assert.equal(result.title,'Project');assert.equal(result.recentPlays,2);assert.deepEqual(result.fields.games,{duration:'minutes',image:'cover'});assert.equal(legacy.fields.games.duration,'old');assert.equal(result.other,legacy.other);
});

test('Region placements are ordered manifest overrides; invalid IDs leave prior drafts intact',async()=>{
 const {store,files}=fixture();const withRegions={...contract,regions:[{id:'toolbar',label:'Toolbar'},{id:'after',label:'After collection'}]};
 files.set('fabric/themes/shelf/theme.yaml',stringify(withRegions));files.set('fabric/weaves/saved.yaml',stringify([{id:'a',type:'counter',source:'games'},{id:'b',type:'counter',source:'plays'}]));
 await store.setFabric({themeSettings:{shelf:{regions:{toolbar:['b','a']}}}});
 assert.deepEqual((await store.config()).fabric.themeSettings.shelf.regions,{toolbar:['b','a']});
 const before=store.changes();
 for(const regions of [{toolbar:['a','a']},{toolbar:['missing']},{unknown:['a']},{toolbar:'a'},{toolbar:['../unsafe']}]){
  await assert.rejects(store.setFabric({themeSettings:{shelf:{regions}}}),/Theme contract/);assert.deepEqual(store.changes(),before);
 }
 await store.setFabric({themeSettings:{shelf:{settings:{title:'Keep'},regions:{after:['a']}}}});
 await store.setFabric({themeSettings:{shelf:{regions:{toolbar:null}}}});
 assert.deepEqual((await store.config()).fabric.themeSettings.shelf,{settings:{title:'Keep'},regions:{after:['a']}});
 assert.throws(()=>assertThemeContract({...contract,regions:[{id:'x',label:'First'},{id:'x',label:'Second'}]}),/duplicate Region/);
 assert.throws(()=>assertThemeContract({...contract,regions:[{id:'../x',label:'Unsafe'}]}),/invalid/);
});


test('theme chrome declarations expose only marked controls and save per-theme visibility and labels',async()=>{
 const {store,files}=fixture();const withChrome={...contract,chrome:[{id:'workbench',label:'Workbench link',kind:'link',defaultLabel:'Workbench'},{id:'handbook',label:'Handbook link',kind:'link',defaultLabel:'Handbook'}]};
 files.set('fabric/themes/shelf/theme.yaml',stringify(withChrome));
 await store.setFabric({themeSettings:{shelf:{chrome:{workbench:{visible:false,label:'Workspace'},handbook:{label:'Guide'}}}}});
 assert.deepEqual((await store.config()).fabric.themeSettings.shelf.chrome,{workbench:{visible:false,label:'Workspace'},handbook:{label:'Guide'}});
 const before=store.changes();await assert.rejects(store.setFabric({themeSettings:{shelf:{chrome:{'site-name':{visible:false}}}}}),/unknown chrome control/);assert.deepEqual(store.changes(),before);
 await store.setFabric({themeSettings:{shelf:{chrome:{workbench:{visible:null,label:null}}}}});
 assert.deepEqual((await store.config()).fabric.themeSettings.shelf.chrome,{handbook:{label:'Guide'}});
 assert.throws(()=>assertThemeContract({...contract,chrome:[{id:'bad/id',label:'Bad',kind:'link'}]}),/chrome/);
 assert.throws(()=>assertThemeContract({...contract,chrome:[{id:'workbench',label:'Workbench',kind:'unknown'}]}),/chrome/);
});

test('legacy themes without theme.yaml can still use the common chrome overrides',async()=>{
 const {store}=fixture();
 await store.setFabric({themeSettings:{index:{chrome:{workbench:{visible:false,label:'Workspace'}}}}});
 assert.deepEqual((await store.config()).fabric.themeSettings.index.chrome,{workbench:{visible:false,label:'Workspace'}});
});

test('theme contracts accept named Chain connections and reject an invalid Action target setting',()=>{
 const c={format:1,name:'Chain theme',settings:[{key:'plays',label:'Play history',type:'string',default:'plays'},{key:'record',label:'Record play',type:'chain',default:'',chainActionSourceSetting:'plays',legacy:'playChain'}]};
 assert.deepEqual(assertThemeContract(c),c);
 assert.deepEqual(applyThemeOverrides(c,{playChain:''},{settings:{record:'record-a-play'}}),{playChain:'record-a-play'});
 assert.throws(()=>applyThemeOverrides(c,{playChain:''},{settings:{record:'../invalid'}}),/valid chain/);
 assert.throws(()=>assertThemeContract({...c,settings:[c.settings[0],{...c.settings[1],chainActionSourceSetting:'missing'}]}),/Chain Action source/);
});
