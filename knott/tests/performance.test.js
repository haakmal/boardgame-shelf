import test from 'node:test';
import assert from 'node:assert/strict';
import {createKnott} from '../core/knott.js';
import {stringify} from '../core/yaml.js';
import {referenceLabels} from '../core/references.js';

const dataPath='data/games.yaml', schemaPath='data/schema.yaml';
function fixture({storage=null, diagnostics=true}={}) {
  const files=new Map([
    ['knott.yaml',stringify({strings:{games:{data:dataPath,schema:schemaPath}}})],
    [dataPath,stringify([{id:'one',title:'One',tags:['a']}])],
    [schemaPath,stringify({fields:[{name:'title',type:'text'},{name:'tags',type:'list'}]})]
  ]);
  const calls=new Map();
  const control={before:null};
  const response=source=>({status:source===undefined?404:200,ok:source!==undefined,text:async()=>source});
  const fetcher=async url=>{
    const path=new URL(url).pathname.slice(1);calls.set(path,(calls.get(path)||0)+1);
    const source=files.get(path); await control.before?.(path); return response(source);
  };
  const make=()=>createKnott({base:'https://test.invalid/',fetcher,storage,diagnostics});
  return {files,calls,control,make,k:make()};
}
const gate=()=>{let release;const promise=new Promise(r=>release=r);return {promise,release};};

test('concurrent requests share source and validated parsing; returned objects are isolated',async()=>{
  const {k,calls}=fixture();
  const [records,schema,config]=await Promise.all([k.get('games'),k.schema('games'),k.config()]);
  assert.deepEqual([...calls.values()],[1,1,1]);
  records[0].tags.push('changed'); schema.fields[0].name='wrong'; config.strings.games.data='wrong';
  assert.deepEqual((await k.get('games'))[0].tags,['a']);
  assert.equal((await k.schema('games')).fields[0].name,'title');
  assert.equal((await k.config()).strings.games.data,dataPath);
  const stats=k.performanceStats();assert.equal(stats.parseCalls,3);assert.equal(stats.requests,3);assert.ok(stats.joinedRequests>=2);assert.ok(stats.parsedHits>=3);
  stats.requests=0;assert.equal(k.performanceStats().requests,3);
  assert.equal(fixture({diagnostics:false}).k.performanceStats(),null);
});

test('draft save, reset, receipt and fresh publication use effective source bytes',async()=>{
  const {k,files}=fixture(); await k.get('games');
  await k.update('games','one',{title:'Draft'});assert.equal((await k.get('games','one')).title,'Draft');
  await k.resetDrafts();assert.equal((await k.get('games','one')).title,'One');
  await k.update('games','one',{title:'Published'});const changes=k.changes();await k.acceptChanges(changes);
  assert.equal((await k.refresh('games'))[0].title,'Published');
  files.set(dataPath,changes[0].source);assert.equal((await k.refresh('games'))[0].title,'Published');
  files.set(dataPath,stringify([{id:'one',title:'New remote'}]));assert.equal((await k.refresh('games'))[0].title,'New remote');
});

test('external drafts invalidate by effective bytes without mixing draft and published clients',async()=>{
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const f=fixture({storage}), other=f.make();await f.k.get('games');
  await other.update('games','one',{title:'Other tab'});f.k.syncDrafts();assert.equal((await f.k.get('games','one')).title,'Other tab');
  await other.resetDrafts();f.k.syncDrafts();assert.equal((await f.k.get('games','one')).title,'One');
  const publicReader=createKnott({base:'https://test.invalid/',storage:null,fetcher:async url=>({ok:true,status:200,text:async()=>f.files.get(new URL(url).pathname.slice(1))})});
  await other.update('games','one',{title:'Private draft'});assert.equal((await publicReader.get('games','one')).title,'One');
});

test('optional and required callers share a missing response but retain their own semantics',async()=>{
  const {k,files,calls}=fixture();
  const [optional,required]=await Promise.allSettled([k.readFile('missing.yaml',{optional:true}),k.readFile('missing.yaml')]);
  assert.equal(optional.value,null);assert.match(required.reason.message,/HTTP 404/);assert.equal(calls.get('missing.yaml'),1);
  await assert.rejects(k.readFile('missing.yaml'),/HTTP 404/);
  files.set('missing.yaml','[]');assert.equal(await k.readFile('missing.yaml',{fresh:true}),'[]');
});

test('transport failure is retryable and invalid YAML is not cached as a parsed object',async()=>{
  const {k,files,control}=fixture(); control.before=()=>{throw Error('offline');};
  const failed=await Promise.allSettled([k.readFile(dataPath),k.readFile(dataPath)]);assert.ok(failed.every(r=>r.status==='rejected'));assert.equal(k.performanceStats().pendingRequests,0);
  control.before=null;files.set(dataPath,'x: 1\nx: 2');await assert.rejects(k.get('games'),/unique/);
  const count=k.performanceStats().parseCalls;await assert.rejects(k.get('games'),/unique/);assert.equal(k.performanceStats().parseCalls,count+1);
  files.set(dataPath,stringify([{id:'two'}]));assert.equal((await k.refresh('games'))[0].id,'two');
});

test('fresh request supersedes ordinary in-flight read; late response cannot overwrite cache',async()=>{
  const {k,files,control,calls}=fixture(),blocked=gate(),entered=gate();
  control.before=async path=>{if(path===dataPath&&calls.get(path)===1){entered.release();await blocked.promise;}};
  const old=k.readFile(dataPath);await entered.promise;files.set(dataPath,'- id: fresh');
  const fresh=await Promise.all([k.readFile(dataPath,{fresh:true}),k.readFile(dataPath,{fresh:true})]);assert.deepEqual(fresh,['- id: fresh','- id: fresh']);
  blocked.release();assert.match(await old,/One/);assert.equal(await k.readFile(dataPath),'- id: fresh');assert.equal(calls.get(dataPath),2);
});

test('a pending receipt read cannot erase a newer external draft',async()=>{
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const {k,files,control,make}=fixture({storage});await k.update('games','one',{title:'Committed'});const changes=k.changes();await k.acceptChanges(changes);
  const other=make();await other.get('games'); // prime the other client's published cache
  files.set(dataPath,changes[0].source);const entered=gate(),blocked=gate();let once=true;
  control.before=async path=>{if(path===dataPath&&once){once=false;entered.release();await blocked.promise;}};
  const refresh=k.readFile(dataPath,{fresh:true});await entered.promise;
  await other.update('games','one',{title:'New draft'});k.syncDrafts();
  blocked.release();assert.match(await refresh,/New draft/);
  assert.equal((await k.get('games','one')).title,'New draft');assert.equal(k.changes().length,1);
});

test('reference label indexes load each distinct target once and reuse self data',async()=>{
  const related=[{id:'x',title:'X',number:0,flag:false}], target={presentation:{primary:'title'},fields:[]};
  const calls=[];const client={get:async name=>{calls.push('get:'+name);return related;},schema:async name=>{calls.push('schema:'+name);return target;}};
  const structure={fields:[{name:'a',type:'reference',string:'other'},{name:'b',type:'reference',string:'other'},{name:'c',type:'reference',string:'other',display:'number'},{name:'d',type:'reference',string:'other',display:'flag'},{name:'self',type:'reference',string:'games',display:'title'}]};
  const labels=await referenceLabels(client,'games',structure,[{id:'own',title:'Own'}],String);
  assert.deepEqual(calls,['get:other','schema:other']);assert.deepEqual(labels,{a:{x:'X'},b:{x:'X'},c:{x:'0'},d:{x:'false'},self:{own:'Own'}});assert.equal(labels.a,labels.b);
});
