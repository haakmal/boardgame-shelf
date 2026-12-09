// Real publisher and client, in-memory transport to isolate CPU and payload.
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {gzipSync} from 'node:zlib';
import path from 'node:path';
import os from 'node:os';
import {publish} from '../publish.mjs';
import {createKnott} from '../core/knott.js';
import {parse,stringify} from '../core/yaml.js';
import {copyProjectFixture} from './project-fixture.js';
const root=await mkdtemp(path.join(os.tmpdir(),'knott-compiled-bench-'));
const base='https://bench.invalid/collection/';
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
const relative='data/strings/games.yaml', schema='data/schemas/games.yaml';
const decode=value=>value.replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');
try{
  await copyProjectFixture(root);
  const config=parse(await readFile(path.join(root,'knott.yaml'),'utf8'));config.strings.games.publish.enabled=false;
  await writeFile(path.join(root,'knott.yaml'),stringify(config));await writeFile(path.join(root,'data/strings/plays.yaml'),'[]\n');
  for(const records of [10,77,250,500,1000,2500]){
    await writeFile(path.join(root,relative),stringify(Array.from({length:records},(_,i)=>({id:`game-${i}`,title:`Game ${i}`,min_players:1,max_players:2+i%5,categories:['strategy','family','cards'],available:true,notes:'A short catalogue description, including setup and play details.'}))));
    await publish({root,baseURL:base});
    const html=await readFile(path.join(root,'dist/index.html'),'utf8'),index=JSON.parse(decode(html.match(/<meta name="knott-compiled" content="([^"]*)">/)[1]));
    const files=new Map();for(const name of ['knott.yaml',relative,schema])for(const entry of [name,`knott/compiled/${index.files[name]}.json`])files.set(entry,await readFile(path.join(root,'dist',entry),'utf8'));
    const make=compiled=>{let requests=0,bytes=0,gzipBytes=0;const client=createKnott({base,storage:null,compiled,diagnostics:true,fetcher:async url=>{const name=new URL(url).pathname.slice(new URL(base).pathname.length),body=files.get(name);requests++;if(body!==undefined){bytes+=Buffer.byteLength(body);gzipBytes+=gzipSync(body).length;}return {ok:body!==undefined,status:body===undefined?404:200,text:async()=>body};}});return {client,metrics:()=>({requests,bytes,gzipBytes,...client.performanceStats()})};};
    // Time without measuring gzip in the hot path (separate payload counters).
    const sample=async compiled=>{const k=createKnott({base,storage:null,compiled,diagnostics:false,fetcher:async url=>{const body=files.get(new URL(url).pathname.slice(new URL(base).pathname.length));return {ok:body!==undefined,status:body===undefined?404:200,text:async()=>body};}});const start=performance.now();await Promise.all([k.get('games'),k.schema('games'),k.config()]);return performance.now()-start;};
    for(let i=0;i<4;i++){await sample(null);await sample(index);}
    const yaml=[],json=[];for(let i=0;i<11;i++){if(i%2){json.push(await sample(index));yaml.push(await sample(null));}else{yaml.push(await sample(null));json.push(await sample(index));}}
    const results={records};for(const [name,compiled,times] of [['yaml',null,yaml],['compiled',index,json]]){const k=make(compiled);await Promise.all([k.client.get('games'),k.client.schema('games'),k.client.config()]);const {requests,bytes,gzipBytes,parseCalls,compiledHits}=k.metrics();results[name]={medianMs:+median(times).toFixed(3),requests,bytes,gzipBytes,parseCalls,compiledHits};}
    console.log(JSON.stringify(results));
  }
}finally{await rm(root,{recursive:true,force:true});}
