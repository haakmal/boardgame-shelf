import test from 'node:test';
import assert from 'node:assert/strict';
import {applyBulk,planBulk,sharedValue,draftData,bulkOperations,bulkOperandReady} from '../workbench/bulk-edit.js';
const schema={fields:[{name:'title',type:'text',required:true},{name:'count',type:'number'},{name:'tags',type:'list',order:'alphabetical'},{name:'available',type:'boolean',default:true},{name:'computed',type:'relation'}]};
const records=[{id:'one',title:'One',count:0,tags:['Z'],available:false},{id:'two',title:'Two',count:3,tags:['A']}];
const item=record=>({kind:'record',record});
const scope='scope',string='games',opts={scope,string,idFactory:()=>crypto.randomUUID()};
const makeDraft=(over={})=>({scope,string,id:'draft-a',revision:'rev',originalId:null,base:null,data:{title:'Incomplete'},tab:'form',source:null,...over});
test('bulk shared values distinguish mixed, false, zero, missing and arrays',()=>{
 assert.deepEqual(sharedValue(records,'count'),{mixed:true,value:0});assert.deepEqual(sharedValue(records,'available'),{mixed:true,value:false});
 assert.deepEqual(sharedValue([{tags:['x']},{tags:['x']}],'tags'),{mixed:false,value:['x']});assert.equal(sharedValue(records,'missing').mixed,false);
});
test('only enabled fields change and identity/computed fields cannot be written',()=>{
 const next=applyBulk(records[0],schema,{tags:{mode:'set',value:['Z','A']},count:{mode:'clear'}});
 assert.deepEqual(next,{id:'one',title:'One',tags:['A','Z'],available:false});assert.deepEqual(records[0].tags,['Z']);
 assert.throws(()=>applyBulk(records[0],schema,{id:{mode:'set',value:'x'}}),/cannot be bulk/);
 assert.throws(()=>applyBulk(records[0],schema,{computed:{mode:'clear'}}),/cannot be bulk/);
 assert.throws(()=>applyBulk(records[0],schema,{title:{mode:'set',value:undefined}}),/Enter a value/);
});
test('mixed published and unfinished items plan one batch while preserving baselines',()=>{
 const draft=makeDraft();const changes={count:{mode:'set',value:7}};
 const local=planBulk([item(records[0]),{kind:'draft',draft}],records,[draft],schema,changes,opts);
 assert.deepEqual(local.records,records);assert.equal(local.entries.length,2);assert.deepEqual(local.entries[0].entry.base,records[0]);assert.equal(local.entries[1].expected,'rev');assert.equal(local.entries[1].entry.data.count,7);
 const ready=planBulk([item(records[0]),{kind:'draft',draft}],records,[draft],schema,changes,{...opts,ready:true,pages:true});
 assert.equal(ready.records[0].count,7);assert.deepEqual(ready.records[1],records[1]);assert.equal(ready.records[2].id,'draft-a');assert.equal(ready.records[2].slug,'incomplete');
});
test('reject stale records, conflicting drafts, wrong scopes and invalid YAML before planning writes',()=>{
 const changes={count:{mode:'set',value:7}},draft=makeDraft({originalId:'one',base:records[0],data:{...records[0],title:'Edited'}});
 assert.throws(()=>planBulk([item(records[0])],records,[draft],schema,changes,opts),/unfinished revision/);
 assert.throws(()=>planBulk([item({...records[0],count:9})],records,[],schema,changes,opts),/changed/);
 assert.throws(()=>planBulk([{kind:'draft',draft}],records,[{...draft,revision:'new'}],schema,changes,opts),/changed/);
 assert.throws(()=>planBulk([{kind:'draft',draft}],records,[draft],schema,changes,{...opts,scope:'other'}),/scope changed/);
 assert.throws(()=>planBulk([{kind:'draft',draft}], [{...records[0],count:9},records[1]],[draft],schema,changes,{...opts,ready:true}),/Underlying knot/);
 assert.throws(()=>draftData(makeDraft({tab:'source',source:'[invalid'})));
 assert.deepEqual(draftData(makeDraft({tab:'source',source:'title: From source'})),{title:'From source'});
});
test('explicit clear does not reinsert defaults for new drafts',()=>{
 const draft=makeDraft();const plan=planBulk([{kind:'draft',draft}],records,[draft],schema,{available:{mode:'clear'}},{...opts,ready:true});assert.equal(Object.hasOwn(plan.records.at(-1),'available'),false);
});

test('contextual operations preserve exact text, existing list order, and scalar references',()=>{
 const extended={fields:[...schema.fields,{name:'link',type:'reference',string:'games'},{name:'notes',type:'markdown'}]};
 const row={...records[0],tags:['Z','Z','A'],notes:'Existing'};
 const next=applyBulk(row,extended,{title:{mode:'prepend',value:'A: '},notes:{mode:'append',value:'\n\nNew'},tags:{mode:'append',value:['A','B','B']},count:{mode:'increase',value:2}});
 assert.equal(next.title,'A: One');assert.equal(next.notes,'Existing\n\nNew');assert.deepEqual(next.tags,['A','B','Z','Z']);assert.equal(next.count,2);assert.deepEqual(row.tags,['Z','Z','A']);
 assert.deepEqual(applyBulk(row,extended,{tags:{mode:'remove',value:['Z']}}).tags,['A']);
 assert.equal(applyBulk(records[1],extended,{count:{mode:'decrease',value:1}}).count,2);
 assert.equal(applyBulk({},extended,{notes:{mode:'append',value:'new'}}).notes,'new');
 assert.equal(Object.hasOwn(applyBulk({},extended,{tags:{mode:'remove',value:['A']}}),'tags'),false);
 assert.deepEqual(bulkOperations(extended.fields.find(f=>f.name==='link')).map(o=>o.value),['set','clear']);
 assert.throws(()=>applyBulk(row,extended,{link:{mode:'append',value:'abc'}}),/operation/);
});
test('relative numbers require existing finite numbers and positive explicit amounts',()=>{
 const field=schema.fields.find(f=>f.name==='count');
 for(const value of [undefined,null,0,-1,NaN,Infinity,'1'])assert.equal(bulkOperandReady(field,{mode:'increase',value}),false);
 assert.equal(bulkOperandReady(field,{mode:'increase',value:1}),true);
 assert.throws(()=>applyBulk({},schema,{count:{mode:'increase',value:1}}),/existing number/);
 assert.throws(()=>applyBulk({count:Number.MAX_VALUE},schema,{count:{mode:'increase',value:Number.MAX_VALUE}}),/not finite/);
 assert.throws(()=>planBulk([item(records[0]),item({...records[1],count:null})],[records[0],{...records[1],count:null}],[],schema,{count:{mode:'increase',value:1}},opts),/Two:.*existing number/);
});
test('structured appends preserve existing stable item IDs and reject collisions',()=>{
 const field={name:'ingredients',type:'structured-list',fields:[{name:'ingredient',type:'reference',string:'ingredients'}]};
 const extended={fields:[...schema.fields,field]},row={...records[0],ingredients:[{id:'original',ingredient:'butter'}]},value=[{id:'new',ingredient:'salt'}];
 assert.deepEqual(applyBulk(row,extended,{ingredients:{mode:'append',value}}).ingredients,[...row.ingredients,...value]);
 assert.deepEqual(row.ingredients,[{id:'original',ingredient:'butter'}]);
 assert.throws(()=>applyBulk(row,extended,{ingredients:{mode:'append',value:[{id:'original',ingredient:'salt'}]}}),/distinct IDs/);
 assert.throws(()=>applyBulk(row,extended,{ingredients:{mode:'append',value:[...value,...value]}}),/distinct IDs/);
});
