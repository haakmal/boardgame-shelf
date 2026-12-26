import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,mkdtemp,rm,access} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {publish} from '../publish.mjs';
import {parse,stringify} from '../core/yaml.js';
import {copyProjectFixture} from './project-fixture.js';
import {imageState,mountImageStates} from '../core/media-state.js';
import {validateProgressive,modulePreloads,startupDataPaths} from '../core/progressive-publish.js';

function image({src='a.png',complete=false,naturalWidth=0,eligible=true}={}) {
  const a=new Map(src?[['src',src]]:[]);
  return {complete,naturalWidth,eligible,currentSrc:'',matches(selector){return selector==='img'||this.eligible;},getAttribute:k=>a.get(k)??null,setAttribute:(k,v)=>a.set(k,v),removeAttribute:k=>a.delete(k)};
}
test('image states distinguish pending, cached success, failure and missing without hiding images',()=>{
  assert.equal(imageState(image()),'pending');
  assert.equal(imageState(image({complete:true,naturalWidth:80})),'loaded');
  assert.equal(imageState(image({complete:true})),'error');
  assert.equal(imageState(image({src:null,complete:true})),'missing');
  const responsive=image({src:null});responsive.setAttribute('srcset','a.png 1x, b.png 2x');assert.equal(imageState(responsive),'pending');
});
test('media observer handles inserted, changed, cached and failed images and opt-out',()=>{
  const pending=image(),cached=image({complete:true,naturalWidth:50}),off=image();off.setAttribute('data-knott-image','off');
  const handlers=new Map();let observer,disconnected=false;
  class Observer {constructor(callback){observer=callback;}observe(root,options){assert.ok(options.subtree);assert.ok(options.attributeFilter.includes('src'));}disconnect(){disconnected=true;}}
  const root={querySelectorAll:()=>[pending,cached,off],addEventListener:(k,v,capture)=>{assert.equal(capture,true);handlers.set(k,v);},removeEventListener:k=>handlers.delete(k)};
  const stop=mountImageStates(root,{Observer});assert.equal(mountImageStates(root,{Observer}),stop);
  const attr='data-knott-image-state';assert.equal(pending.getAttribute(attr),'pending');assert.equal(cached.getAttribute(attr),'loaded');assert.equal(off.getAttribute(attr),null);
  pending.complete=true;pending.naturalWidth=100;handlers.get('load')({target:pending});assert.equal(pending.getAttribute(attr),'loaded');
  pending.setAttribute('src','b.png');pending.complete=false;observer([{type:'attributes',target:pending}]);assert.equal(pending.getAttribute(attr),'pending');
  pending.complete=true;pending.naturalWidth=0;handlers.get('error')({target:pending});assert.equal(pending.getAttribute(attr),'error');
  const next=image({complete:true,naturalWidth:50});observer([{type:'childList',addedNodes:[next]}]);assert.equal(next.getAttribute(attr),'loaded');
  next.setAttribute('data-knott-image','off');observer([{type:'attributes',target:next}]);assert.equal(next.getAttribute(attr),null);stop();assert.equal(disconnected,true);assert.equal(handlers.size,0);
});
const contract={format:1,name:'Test',version:'01.13',settings:[{key:'games',type:'string',label:'Games',default:'games'},{key:'plays',type:'string',label:'Plays',default:'plays'}],roles:[{key:'title',label:'Title',sourceSetting:'games',types:['text'],default:'title'}]};
const descriptor={format:1,entry:'assets/app.js',bootstrap:'boot.js',collection:{sourceSetting:'games',template:'partials/collection-preview.html',requiredRoles:['title']},preloadSettings:['games','plays']};
test('progressive descriptor rejects unsafe paths, unknown roles and unknown source settings',()=>{
  const valid=validateProgressive(descriptor,contract,'index');assert.equal(valid.entryURL,'fabric/themes/index/assets/app.js?v=index-01.13');
  for(const patch of [{entry:'../evil.js'},{entry:'https://external.test/a.js'},{bootstrap:'/boot.js'},{preloadSettings:['missing']},{collection:{...descriptor.collection,template:'../secret.html'}},{collection:{...descriptor.collection,requiredRoles:['missing']}},{format:2}]) assert.throws(()=>validateProgressive({...descriptor,...patch},contract,'index'),/Invalid progressive/);
  assert.deepEqual(startupDataPaths({strings:{games:{data:'games.yaml',schema:'game-schema.yaml'},plays:{data:'plays.yaml',schema:'play-schema.yaml'},other:{data:'other.yaml'}}},{settings:{games:'games',plays:'plays'}},valid,'games'),['knott.yaml','game-schema.yaml','games.yaml','play-schema.yaml','plays.yaml']);
});
test('module hints follow static relative imports with exact queries, dedupe cycles and leave dynamic/external imports lazy',async()=>{
  const sources=new Map([['fabric/themes/index/assets/app.js',`import './helper.js?v=1'; import '../../../../knott/core/shared.js?v=2'; import('lazy.js'); import 'https://outside.test/x.js';`],['fabric/themes/index/assets/helper.js',`export * from '../../../../knott/core/shared.js?v=2';`],['knott/core/shared.js',`import '../../fabric/themes/index/assets/helper.js?v=1';`]]);
  const result=await modulePreloads('fabric/themes/index/assets/app.js?v=index-01.13',async f=>{if(!sources.has(f))throw Error('missing');return sources.get(f);});
  assert.deepEqual(result,['fabric/themes/index/assets/app.js?v=index-01.13','fabric/themes/index/assets/helper.js?v=1','knott/core/shared.js?v=2']);
});
test('opted-in publication renders the static preview, pins asset URLs and preloads compiled bytes without editing source files',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'knott-progressive-'));t.after(()=>rm(root,{recursive:true,force:true}));await copyProjectFixture(root);
  const theme='fabric/themes/index',write=async(f,s)=>{await mkdir(path.dirname(path.join(root,f)),{recursive:true});await writeFile(path.join(root,f),s);};
  await write(`${theme}/theme.yaml`,stringify(contract));await write(`${theme}/progressive.json`,JSON.stringify(descriptor));
  await write(`${theme}/assets/app.js`,`import '../helper.js?v=1';`);await write(`${theme}/helper.js`,'export const x=1;');await write(`${theme}/boot.js`,'export const start=()=>{};');
  await write(`${theme}/partials/collection-preview.html`,`<section class="preview" data-knott-string="current"><template data-knott-repeat><article><a data-knott-link data-knott-field="@title"></a></article></template><div data-knott-results></div></section>`);
  let source=await readFile(path.join(root,'index.html'),'utf8');source=source.replace('src="fabric/app.js"','src="fabric/themes/index/boot.js"');await write('index.html',source);
  await publish({root,baseURL:'https://example.test/fork/'});
  const html=await readFile(path.join(root,'dist/index.html'),'utf8');assert.match(html,/class="preview"/);assert.match(html,/>Azul<\/a>/);assert.match(html,/href="\/fork\/games\/azul\/"/);
  assert.match(html,/name="knott-theme-startup" content="index-01.13"/);assert.match(html,/src="\/fork\/fabric\/themes\/index\/boot\.js\?v=index-01.13"/);assert.match(html,/href="\/fork\/fabric\/themes\/index\/style\.css\?v=index-01.13"/);
  assert.match(html,/rel="modulepreload" href="\/fork\/fabric\/themes\/index\/assets\/app\.js\?v=index-01.13"/);assert.match(html,/rel="modulepreload" href="\/fork\/fabric\/themes\/index\/helper\.js\?v=1"/);
  const preloads=[...html.matchAll(/rel="preload" as="fetch" crossorigin="anonymous" href="\/fork\/(knott\/compiled\/[a-f0-9]{64}\.json)"/g)];assert.equal(preloads.length,5);for(const p of preloads)await access(path.join(root,'dist',p[1]));
  assert.match(html,/<style data-knott-media-state>/);assert.match(html,/src="\/fork\/knott\/core\/media-state\.js\?v=04.18.6"/);assert.equal(await readFile(path.join(root,'index.html'),'utf8'),source);
  const detail=await readFile(path.join(root,'dist/games/azul/index.html'),'utf8');assert.doesNotMatch(detail,/class="preview"/);assert.match(detail,/<style data-knott-media-state>/);
  const config=parse(await readFile(path.join(root,'knott.yaml'),'utf8'));config.publishing.compiledData=false;await write('knott.yaml',stringify(config));await publish({root,baseURL:'https://example.test/fork/'});assert.doesNotMatch(await readFile(path.join(root,'dist/index.html'),'utf8'),/as="fetch"/);
});
