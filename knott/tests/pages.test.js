import test from 'node:test';
import assert from 'node:assert/strict';
import {assertAuthoredPages,authoredPages,pageHref} from '../core/pages.js';
const config=()=>({strings:{games:{publish:{enabled:true,path:'games'}},notes:{}},fabric:{pages:[{id:'about',title:'About',path:'about',type:'content',source:{string:'notes',knot:'about'}}]}});
const records=name=>name==='games'?[{id:'azul'}]:[{id:'about',entryOnly:true}];
test('independent Page sources can be unpublished or entry-only',async()=>{const c=config();assert.equal((await assertAuthoredPages(c,records)).length,1);assert.equal(pageHref(c.fabric.pages[0],'/project/'),'/project/about/');});
test('Page routes reject unsafe paths, existing routes, and missing sources',async()=>{for(const path of ['','/about','../about','docs/about','a%2Fb','a//b']){const c=config();c.fabric.pages[0].path=path;assert.throws(()=>authoredPages(c),/Invalid or reserved/);}for(const path of ['games','games/azul']){const c=config();c.fabric.pages[0].path=path;await assert.rejects(assertAuthoredPages(c,records),/Duplicate/);}const c=config();c.fabric.pages[0].source.knot='missing';await assert.rejects(assertAuthoredPages(c,records),/missing Knot/);});

import {assertPageAssets,pageThemeLayout} from '../core/pages.js';
import {assertThemeContract} from '../core/theme-contract.js';
import {stringify} from '../core/yaml.js';
import {pageKnotContext} from '../core/routes.js';
const placement=(kind,id,region='main')=>({kind,id,region});
const layout={id:'dashboard',label:'Dashboard',template:'layouts/dashboard.html',types:['composed']};
const contract={format:1,name:'Test',layouts:{page:[layout]}};
const chain={id:'choose',name:'Choose',stages:[{id:'players',name:'Players',kind:'input',outputs:{value:{type:'number'}},connections:{}}]};
const composed={id:'dashboard',title:'Dashboard',path:'dashboard',type:'composed',source:{},components:[placement('weave','count'),placement('chain','choose')],themeLayout:{theme:'index',id:'dashboard'}};
test('Page composition validates component order, regions, and interaction cardinality',()=>{
  const c=config();c.fabric.pages=[structuredClone(composed)];assert.equal(authoredPages(c)[0].components.length,2);
  c.fabric.pages[0].components.push(placement('chain','choose','after'));assert.throws(()=>authoredPages(c),/only once/);
  c.fabric.pages[0].components=[placement('weave','count','before')];assert.throws(()=>authoredPages(c),/at least one main/);
  c.fabric.pages[0].type='interaction';assert.throws(()=>authoredPages(c),/exactly one/);
  c.fabric.pages[0].components=[placement('chain','choose')];assert.equal(authoredPages(c).length,1);
  const d=config();d.fabric.pages[0].components=[placement('weave','count')];assert.throws(()=>authoredPages(d),/source occupies/);
});
test('Theme Page layouts are typed, scoped, and checked with saved component references',async()=>{
  assert.deepEqual(assertThemeContract(contract),contract);
  for(const bad of [{...layout,types:['unknown']},{...layout,template:'../x.html'},{...layout,types:[]}])assert.throws(()=>assertThemeContract({...contract,layouts:{page:[bad]}}),/Theme contract/);
  const c=config();c.fabric.pages=[structuredClone(composed)];
  const files=new Map([['fabric/themes/index/theme.yaml',stringify(contract)],['fabric/themes/index/layouts/dashboard.html','{{content}}'],['fabric/weaves/saved.yaml',stringify([{id:'count',name:'Count'}])],['fabric/weaves/chains.yaml',stringify([chain])]]);
  const read=async path=>files.get(path)??null;
  await assertPageAssets(c,read);assert.equal(pageThemeLayout(composed,'index',contract).template,layout.template);assert.equal(pageThemeLayout(composed,'other',null),null);
  files.delete('fabric/weaves/chains.yaml');await assert.rejects(assertPageAssets(c,read),/missing chain choose/);
  files.set('fabric/weaves/chains.yaml',stringify([chain]));files.delete('fabric/themes/index/layouts/dashboard.html');await assert.rejects(assertPageAssets(c,read),/missing theme layout/);
});
test('Authored Content Pages expose the original Knot context, including entry-only data',async()=>{
  const c=config(),client={config:async()=>c,get:async(name,id)=>records(name).find(r=>r.id===id)};
  assert.deepEqual(await pageKnotContext(client,'/fork/about/index.html','/fork/'),{knotId:'about',stringId:'notes'});
});

import {savedThreads,assertThreadSchemas,threadForPath,filterSavedThread} from '../core/saved-threads.js';
test('Page Threads validate source, condition types and stable routes',async()=>{
 const c=config();c.fabric.threads=[{id:'small',name:'Small games',source:'games',filters:[{field:'players',operator:'lte',value:2}]}];
 c.fabric.pages=[{id:'small-page',title:'Small',path:'small',type:'collection',source:{string:'games'},thread:'small'}];
 const schema={fields:[{name:'players',type:'number'}]};assert.equal(savedThreads(c).length,1);await assertThreadSchemas(c,async()=>schema);
 assert.equal(threadForPath(c,'/fork/small/index.html','/fork/').id,'small');assert.equal(threadForPath(c,'/fork/games/','/fork/'),null);
 assert.deepEqual(filterSavedThread(c.fabric.threads[0],[{id:'a',players:2},{id:'b',players:4},{id:'c'}],schema).map(r=>r.id),['a']);
 const bad=structuredClone(c);bad.fabric.threads=[];assert.throws(()=>authoredPages(bad),/missing Thread/);
 c.fabric.threads[0].filters[0].value='2';await assert.rejects(assertThreadSchemas(c,async()=>schema),/use a number/);
 c.fabric.pages[0].source.string='notes';assert.throws(()=>authoredPages(c),/compatible Thread/);
});
