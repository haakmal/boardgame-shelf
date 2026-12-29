import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {referenceChoices} from '../core/references.js';
import {filterKnots, validateConditions} from '../core/conditions.js';
import {pageKnotContext} from '../core/routes.js';
import {assertSchema} from '../core/validation.js';
const records=[{id:'base',slug:'blue-tiles',title:'Core',expansion:false},{id:'old',title:'Older game'},{id:'exp',title:'Expansion',expansion:true,base_game:'base',entryOnly:true},{id:'other',title:'Another expansion',expansion:true,base_game:'old',entryOnly:true}];
const schema={presentation:{primary:'title'},fields:[{name:'title',type:'text'},{name:'expansion',type:'boolean'},{name:'base_game',type:'reference',string:'games'}]};
const config={strings:{games:{publish:{enabled:true,path:'library/games'}}}};
const client={get:async()=>records,schema:async()=>schema,config:async()=>config};
test('reference labels, exclusions, missing legacy booleans, and self-exclusion preserve IDs',async()=>{
 const field={name:'base_game',type:'reference',string:'games',display:'title',excludeSelf:true,filters:[{field:'expansion',operator:'neq',value:true}]};
 assert.deepEqual(await referenceChoices(client,field,{source:'games',id:'base'}),[{value:'old',label:'Older game'}]);
 assert.deepEqual(await referenceChoices(client,field,{source:'plays',id:'base'}),[{value:'base',label:'Core'},{value:'old',label:'Older game'}]);
 assert.deepEqual(await referenceChoices(client,{...field,display:'id'},{source:'games',id:'exp'}),[{value:'base',label:'base'},{value:'old',label:'old'}]);
 assert.equal(records[2].base_game,'base');
});
test('contextual condition resolves typed values and fails closed on missing or wrong context',()=>{
 const filters=[{field:'expansion',operator:'eq',value:true},{field:'base_game',operator:'eq',context:'knotId'}];
 validateConditions(filters,schema,{allowContext:true});
 assert.deepEqual(filterKnots(records,filters,{schema,context:{knotId:'base'}}).map(r=>r.id),['exp']);
 assert.deepEqual(filterKnots(records,filters,{schema,context:{knotId:'old'}}).map(r=>r.id),['other']);
 assert.throws(()=>filterKnots(records,filters,{schema}),/Missing page value/);
 assert.throws(()=>filterKnots(records,filters,{schema,context:{knotId:42}}),/use text/);
 assert.throws(()=>validateConditions([{...filters[1],value:'base'}],schema,{allowContext:true}),/one valid page value/);
 assert.throws(()=>validateConditions(filters,schema),/one valid page value/);
 assert.throws(()=>assertSchema({fields:[{...schema.fields[2],filters:[filters[1]]}]}),/one valid page value/);
});
test('published context matches actual stable ID rather than custom slug; entry-only and unrelated routes lack context',async()=>{
 assert.deepEqual(await pageKnotContext(client,'/my-site/library/games/blue-tiles/index.html','/my-site/'),{knotId:'base',stringId:'games'});
 assert.deepEqual(await pageKnotContext(client,'/my-site/library/games/exp/','/my-site/'),{});
 assert.deepEqual(await pageKnotContext(client,'/my-site/library/games/','/my-site/'),{});
 assert.deepEqual(await pageKnotContext(client,'/elsewhere/library/games/blue-tiles/','/my-site/'),{});
});
test('status bar matches the independent installed release metadata',async()=>{
 const version=JSON.parse(await readFile(new URL('../version.json',import.meta.url),'utf8'));
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 assert.equal(html.match(/id="knott-version"[^>]*>Knott ([^<]+)/)?.[1],version.version);
 assert.ok(version.version==='04.20.12');
});
