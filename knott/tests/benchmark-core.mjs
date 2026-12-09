// Diagnostic benchmark, not a timing threshold in the regression suite.
// Run from the repository root: node knott/tests/benchmark-core.mjs [old-project-root]
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {createKnott} from '../core/knott.js';
import {stringify} from '../core/yaml.js';
const previous=process.argv[2]?(await import(pathToFileURL(path.resolve(process.argv[2],'knott/core/knott.js')).href)).createKnott:null;
const manifest=stringify({strings:{games:{data:'data/games.yaml',schema:'data/games-schema.yaml'}}});
const schema=stringify({presentation:{primary:'title'},fields:[{name:'title',type:'text'},{name:'players',type:'number'},{name:'categories',type:'list'},{name:'notes',type:'text'}]});
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
function make(create,source,diagnostics=false){
  const sources=new Map([['knott.yaml',manifest],['data/games.yaml',source],['data/games-schema.yaml',schema]]);
  let requests=0;
  const client=create({base:'https://bench.invalid/',storage:null,diagnostics,fetcher:async url=>{
    requests++;const value=sources.get(new URL(url).pathname.slice(1));
    return {ok:value!==undefined,status:value===undefined?404:200,text:async()=>value};
  }});
  return {client,requests:()=>requests};
}
const cold=k=>Promise.all([k.get('games'),k.schema('games'),k.config()]);
// A synthetic editor/read-only preview burst, not a browser startup simulation.
const burst=async k=>{await cold(k);await k.get('games');await k.get('games','game-0');};
async function measure(create,source){
  const {client,requests}=make(create,source);await cold(client);const coldRequests=requests();
  for(let i=0;i<4;i++)await burst(client);
  const times=[];for(let i=0;i<11;i++){const start=performance.now();await burst(client);times.push(performance.now()-start);}
  return {coldRequests,warmMedianMs:Number(median(times).toFixed(3))};
}
for(const count of [10,77,250,500,1000,2500]){
  const source=stringify(Array.from({length:count},(_,i)=>({id:`game-${i}`,title:`Game ${i}`,players:2+i%5,categories:['strategy','family','cards'],notes:'A short catalogue description, including setup and play details.'})));
  const before=previous?await measure(previous,source):undefined;
  const after=await measure(createKnott,source);
  const {client}=make(createKnott,source,true);await cold(client);await burst(client);
  console.log(JSON.stringify({records:count,yamlBytes:Buffer.byteLength(source),before,after,diagnosticSample:client.performanceStats()}));
}
