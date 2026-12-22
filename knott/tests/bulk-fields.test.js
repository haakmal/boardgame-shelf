import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldProperties,planFieldChange,reviewFieldRemoval} from '../workbench/bulk-fields.js';
const schema={fields:[{name:'title',type:'text',required:true},{name:'notes',type:'textarea'},{name:'count',type:'number'},{name:'tags',type:'list'}],presentation:{primary:'title',secondary:['notes','count'],columns:['title','notes'],detail:['notes','tags']}};
const pick=(...keys)=>schema.fields.filter(f=>keys.includes(f.name));
const review=(selected,options={})=>reviewFieldRemoval({source:'games',schema,selected,schemas:{games:schema},records:[],drafts:[],weaves:[],fabric:{},...options});
test('bulk schema properties only modify explicitly selected compatible fields',()=>{
 const result=planFieldChange(schema,pick('title','notes'),{required:false,description:'Shared help'});
 assert.deepEqual(result.fields.slice(0,2),[{...schema.fields[0],required:false,description:'Shared help'},{...schema.fields[1],required:false,description:'Shared help'}]);
 assert.deepEqual(result.fields.slice(2),schema.fields.slice(2));assert.equal(schema.fields[0].required,true);
 assert.throws(()=>planFieldChange(schema,pick('notes'),{type:'number'}),/Unsupported/);
 assert.throws(()=>planFieldChange(schema,pick('notes'),{integer:true}),/Unsupported/);
 assert.throws(()=>planFieldChange(schema,[{...schema.fields[0],required:false}],{required:true}),/changed/);
 assert.ok(fieldProperties(pick('count')).some(p=>p.key==='integer'));
 assert.ok(fieldProperties([{name:'inverse',type:'relation'}]).every(p=>p.key!=='required'));
});
test('batch schema removal adjusts presentation and preserves data; ordering retains relative order',()=>{
 const result=planFieldChange(schema,pick('title','notes'),{},'delete');assert.deepEqual(result.fields,pick('count','tags'));
 assert.deepEqual(result.presentation,{primary:'count',secondary:['count'],columns:[],detail:['tags']});
 assert.deepEqual(planFieldChange(schema,pick('notes','tags'),{},'first').fields.map(f=>f.name),['notes','tags','title','count']);
 assert.deepEqual(planFieldChange(schema,pick('title','count'),{},'last').fields.map(f=>f.name),['notes','tags','title','count']);
 const rows=[{id:'a',title:'Game',notes:'Text'},{id:'b',notes:'Other'}];assert.deepEqual(review(pick('notes'),{records:rows}),{blockers:[],affectedRecords:2,storedValues:2});assert.equal(rows[0].notes,'Text');
});
test('deletion checks local and incoming schema dependencies, saved Weaves and draft content',()=>{
 const selected=pick('title');
 const changed={...schema,fields:[...schema.fields,{name:'special',type:'text',visibleWhen:[{field:'title',operator:'filled'}]}]};
 const other={fields:[{name:'game',type:'reference',string:'games',display:'title'},{name:'items',type:'structured-list',fields:[{name:'game',type:'reference',string:'games',filters:[{field:'title',operator:'filled'}]}]}]};
 const result=review(selected,{schemas:{games:changed,other},weaves:[{source:'games',name:'Picker',display:'title'},{source:'other',name:'Independent',display:'title'}],drafts:[{id:'a',data:{title:'Draft'},tab:'form'},{id:'b',source:'[invalid',tab:'source'}],fabric:{bindings:{name:'title'}}});
 assert.match(result.blockers.join('\n'),/visibility/);assert.match(result.blockers.join('\n'),/Reference other\/items.game/);assert.match(result.blockers.join('\n'),/Picker/);assert.doesNotMatch(result.blockers.join('\n'),/Independent/);assert.match(result.blockers.join('\n'),/draft a/);assert.match(result.blockers.join('\n'),/draft b/);assert.match(result.blockers.join('\n'),/Fabric/);
});
test('internal Markdown tokens and structured matcher paths protect referenced fields',()=>{
 const structure={...schema,fields:[...schema.fields,{name:'body',type:'markdown',internalReferences:true}]};
 const result=review(pick('tags'),{schema:structure,schemas:{games:structure},records:[{id:'a',body:'See [[tags]]'}],weaves:[{source:'games',name:'Matcher',matchField:'tags.item'}]});
 assert.match(result.blockers.join('\n'),/Markdown/);assert.match(result.blockers.join('\n'),/Matcher/);
});
