// Local, read-only fixture demonstration; not included in published websites.
import {readFile} from 'node:fs/promises';
import {createKnott} from '../core/knott.js';
import {runAggregate} from '../core/aggregate.js';
const knott=createKnott({base:new URL('./fixtures/project/',import.meta.url),storage:null,compiled:null,fetcher:async url=>{
  try{return new Response(await readFile(new URL(url)),{status:200});}catch{return new Response('',{status:404});}
}});
for(const [label,config] of [
  ['Play sessions by game',{source:'plays',operation:'count',groupBy:'game_id',order:'value-desc'}],
  ['Mean players by game',{source:'plays',operation:'mean',field:'players',groupBy:'game_id'}],
  ['Distinct games played',{source:'plays',operation:'distinct',field:'game_id'}],
  ['Sessions by exact date',{source:'plays',operation:'count',groupBy:'date'}],
  ['Game category frequency',{source:'games',operation:'count',groupBy:'categories',order:'value-desc'}]
]){
  const result=await runAggregate(knott,config);
  console.log(`\n${label} (${result.matchingCount} matching Knots)`);
  console.table(result.rows.map(({key,label,value,recordCount,missingCount})=>({key,label,value,recordCount,missingCount})));
  if(result.overlappingGroups) console.log('Category memberships may overlap; do not interpret as a partition.');
}
