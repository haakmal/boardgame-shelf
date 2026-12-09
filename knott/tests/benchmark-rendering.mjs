// Synthetic search/sort workload, not a browser rendering or startup benchmark.
// Run: node knott/tests/benchmark-rendering.mjs [previous-project-root]
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createRecordIndex, sortItems } from '../workbench/records.js';
const old=process.argv[2]?await import(pathToFileURL(path.resolve(process.argv[2],'knott/workbench/records.js')).href):null;
const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
const queries=['g','ga','gam','game','game 2','strategy','family','not present'];
function run(records,previous){
  let calls=0,sortCalls=0;
  const value=(record,key)=>{calls++;return key==='related'?record.related.join(' · '):String(record[key]);};
  const index=previous?null:createRecordIndex(records,['related'],value);
  const search=q=>previous?records.filter(record=>[JSON.stringify(record),value(record,'related')].join(' ').toLowerCase().includes(q)):index.filter(q);
  const sort=(items,sort)=> (previous?old.sortItems:sortItems)(items,sort,(record,key)=>{sortCalls++;return record[key];});
  const start=performance.now();
  for(const q of queries){const found=search(q);sort(found,{key:'title',direction:'ascending'});}
  return {ms:performance.now()-start,displayCalls:calls,sortCalls};
}
for(const count of [10,77,250,500,1000,2500]){
  const records=Array.from({length:count},(_,i)=>({id:`game-${i}`,title:`Game ${(i*37)%count}`,notes:`Notes for game ${i}`,related:[i%2?'Strategy':'Family']}));
  function sample(previous){for(let i=0;i<4;i++)run(records,previous);const samples=Array.from({length:11},()=>run(records,previous));return {medianMs:Number(median(samples.map(s=>s.ms)).toFixed(3)),displayCalls:samples[0].displayCalls,sortCalls:samples[0].sortCalls};}
  console.log(JSON.stringify({records:count,queries:queries.length,before:old?sample(true):undefined,after:sample(false),overflowExample:{columns:12,cells:count*11,previousListeners:count*11*7,currentListeners:7}}));
}
