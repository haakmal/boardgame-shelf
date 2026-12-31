import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {offlineShellPlan,shellRequest,installOfflineShell,activateOfflineShell,attachOfflineShell} from '../core/offline-shell.js';
import {assets,version} from './device-offline/shell-assets.js';
import {deviceShellAssets} from './device-shell-graph.js';
const scope='https://example.test/fork/knott/tests/device-offline/';
function cachesModel(){const stores=new Map();return {keys:async()=>[...stores.keys()],delete:async name=>stores.delete(name),open:async name=>{if(!stores.has(name))stores.set(name,new Map());const map=stores.get(name);return {put:async(url,response)=>map.set(typeof url==='string'?url:url.url,response),match:async url=>map.get(typeof url==='string'?url:url.url)};}};}
const ok=async url=>({ok:true,url,redirected:false,type:'basic'});
test('offline shell lists the complete static JS/CSS dependency closure with prefix-safe URLs',async()=>{
 assert.deepEqual(assets,await deviceShellAssets());const plan=offlineShellPlan({scope,version,assets});assert.equal(plan.urls.length,assets.length);assert.ok(plan.urls.includes(scope));assert.ok(plan.urls.includes('https://example.test/fork/knott/core/device-backup.js?v=1.5.0-alpha.4'));assert.ok(plan.urls.every(url=>!url.includes('/data/')));
 const manifest=JSON.parse(await readFile(new URL('./device-offline/manifest.webmanifest',import.meta.url),'utf8'));assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./');assert.equal(manifest.display,'standalone');for(const icon of manifest.icons){const data=await readFile(new URL('./device-offline/'+icon.src,import.meta.url));const size=Number(icon.sizes.split('x')[0]);assert.equal(data.readUInt32BE(16),size);assert.equal(data.readUInt32BE(20),size);assert.ok(plan.urls.includes(new URL(icon.src,scope).href));}
});
test('shell matching is exact, same-origin and GET only; private data and API URLs are not cached',()=>{
 const p=offlineShellPlan({scope,version:'v1',assets:['./','app.js?v=1']});assert.ok(shellRequest(p,{method:'GET',url:scope+'app.js?v=1'}));for(const [method,url] of [['POST',scope],['GET',scope+'app.js?v=2'],['GET',scope+'backup.json'],['GET','https://example.test/api/records'],['GET','https://elsewhere.test/app.js?v=1'],['GET','https://example.test/fork/knott/index.html']])assert.equal(shellRequest(p,{method,url}),false);
 for(const bad of ['https://elsewhere.test/app.js','../../data/records.yaml','backup.json','../../../index.html','app.js#fragment'])assert.throws(()=>offlineShellPlan({scope,version:'v1',assets:['./',bad]}));assert.throws(()=>offlineShellPlan({scope,version:'v1',assets:['app.js']}));
});
test('failed new shell installation leaves old version and other project caches intact',async()=>{
 const caches=cachesModel(),old=offlineShellPlan({scope,version:'v1',assets:['./','app.js?v=1']}),next=offlineShellPlan({scope,version:'v2',assets:['./','app.js?v=2']}),other=offlineShellPlan({scope:'https://example.test/other/',version:'v1',assets:['./']});await installOfflineShell(old,{caches,fetcher:ok});await installOfflineShell(other,{caches,fetcher:ok});
 await assert.rejects(installOfflineShell(next,{caches,fetcher:async url=>url.endsWith('v=2')?{ok:false}:ok(url)}),/Could not cache/);assert.deepEqual(await caches.keys(),[old.cacheName,other.cacheName]);await installOfflineShell(next,{caches,fetcher:async(url,options)=>{assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');return ok(url);}});await activateOfflineShell(next,caches);assert.deepEqual(await caches.keys(),[other.cacheName,next.cacheName]);await installOfflineShell(next,{caches,fetcher:()=>{throw Error('Existing complete cache should be retained');}});
});
test('service worker handles only allowlisted requests and does not runtime cache network responses',async()=>{
 const caches=cachesModel(),events=new Map();let fetches=0,claimed=0;const worker={registration:{scope},caches,clients:{claim:async()=>claimed++},fetch:async url=>{fetches++;return ok(typeof url==='string'?url:url.url);},addEventListener:(name,fn)=>events.set(name,fn)};
 const plan=attachOfflineShell(worker,{version:'v1',assets:['./','app.js']});let promise;events.get('install')({waitUntil:p=>promise=p});await promise;events.get('activate')({waitUntil:p=>promise=p});await promise;assert.equal(claimed,1);assert.equal(fetches,2);
 let reply;events.get('fetch')({request:{method:'GET',url:scope+'app.js'},respondWith:p=>reply=p});assert.equal((await reply).url,scope+'app.js');assert.equal(fetches,2);events.get('fetch')({request:{method:'GET',url:scope+'private.json'},respondWith:()=>assert.fail('Private URL was intercepted')});assert.equal((await (await caches.open(plan.cacheName)).match(scope+'private.json')),undefined);
});
