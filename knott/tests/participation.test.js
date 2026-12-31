import test from 'node:test';
import assert from 'node:assert/strict';
import {assertSchema} from '../core/validation.js';
import {assertRelationTarget,resolveRelations} from '../core/relations.js';
import {aggregateRelatedKnots,runAggregate} from '../core/aggregate.js';
import {presentationFor} from '../../fabric/weaves/aggregate-view.js';
import {openDeviceRecordAdapter} from '../core/device-record-adapter.js';
import {createDeviceApplicationClient} from '../core/device-application.js';
import {createWeaveChain} from '../../fabric/weaves/chain.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
const relation={name:'participation',type:'relation',string:'plays',reference:'game',additionalReferences:['extras.game']};
const schemas={games:{fields:[{name:'title',type:'text'}, {name:'eligible',type:'boolean'},relation]},plays:{fields:[{name:'game',type:'reference',string:'games',required:true},{name:'extras',type:'structured-list',fields:[{name:'game',type:'reference',string:'games',required:true,filters:[{field:'eligible',operator:'eq',value:true}]}]},{name:'players',type:'number'}]}};
const config={strings:{games:{schema:'games.schema.yaml',data:'games.yaml'},plays:{schema:'plays.schema.yaml',data:'plays.yaml'}}};
const games=[{id:'a',title:'A',eligible:false},{id:'b',title:'B',eligible:true},{id:'c',title:'C',eligible:true},{id:'d',title:'D',eligible:false}];
const plays=[{id:'one',game:'a',players:3,extras:[{id:'one',game:'b'},{id:'two',game:'b'},{id:'three',game:'a'}]},{id:'two',game:'b',extras:[{id:'one',game:'c'}]},{id:'three',game:'a',players:4}];
const client={config:async()=>config,schema:async n=>schemas[n],get:async n=>n==='games'?games:plays};
const relationAggregate=(options={})=>aggregateRelatedKnots({source:'games',relation:'participation',operation:'count',...options},games,{schema:schemas.games,relatedSchema:schemas.plays,relatedKnots:plays});
test('nested and combined inverse paths resolve each child once per owner, preserve legacy rows and reject invalid paths',async()=>{
 assertSchema(schemas.games);assertRelationTarget(relation,'games',schemas.plays);const map=(await resolveRelations(client,'games',schemas.games)).get('participation');assert.deepEqual(map.get('a').map(r=>r.id),['one','three']);assert.deepEqual(map.get('b').map(r=>r.id),['one','two']);assert.deepEqual(map.get('c').map(r=>r.id),['two']);assert.equal(map.has('d'),false);
 const nested={...relation,reference:'extras.game',additionalReferences:[]};assertRelationTarget(nested,'games',schemas.plays);const n=(await resolveRelations(client,'games',{fields:[nested]})).get('participation');assert.deepEqual(n.get('b').map(r=>r.id),['one']);
 for(const bad of ['extras.game.extra','__proto__.x','extras..game'])assert.throws(()=>assertSchema({fields:[{...relation,reference:bad}]}));assert.throws(()=>assertSchema({fields:[{...relation,additionalReferences:['game']}]}));assert.throws(()=>assertRelationTarget({...relation,additionalReferences:['extras.missing']},'games',schemas.plays));
});
test('participation counts are non-additive, coverage is exclusive, session count remains unchanged',()=>{
 const r=relationAggregate();assert.deepEqual(r.rows.map(x=>[x.key,x.value]),[['a',2],['b',2],['c',1],['d',0]]);assert.equal(r.relatedCount,3);assert.equal(r.relatedMembershipCount,5);assert.equal(r.overlappingGroups,true);assert.equal(presentationFor(r,'donut').kind,'table');
 const c=relationAggregate({relationMode:'coverage'});assert.deepEqual(c.rows.map(x=>x.value),[3,1]);assert.equal(c.overlappingGroups,false);assert.equal(presentationFor(c,'donut').kind,'donut');
 const m=relationAggregate({operation:'mean',field:'players'});assert.equal(m.rows.find(x=>x.key==='b').missingCount,1);assert.equal(m.missingMeasureCount,1);
 const f=relationAggregate({selectedIds:['b']});assert.equal(f.relatedCount,2);assert.equal(f.relatedMembershipCount,2);assert.equal(f.overlappingGroups,false);
});
test('device-backed nested relations and typed collection Actions create one record, reject stale choices and wrong ports',async()=>{
 const adapter=await openDeviceRecordAdapter({projectKey:'participation-alpha2',config,schemas,records:{games,plays:[]},indexedDB:indexedDBModel()});const k=await createDeviceApplicationClient(adapter,{});
 const stages=[{id:'eligible',kind:'read',weave:{type:'filter',source:'games',filters:[{field:'eligible',operator:'eq',value:true}]}},{id:'save',kind:'action',weave:{type:'form',control:'button',source:'plays',values:{game:'a',extras:{context:'items'},players:2}},connections:{items:{stage:'eligible',port:'records'}}}];
 try{const c=await createWeaveChain({knott:k,writer:k,stages});await c.run('eligible');assert.equal((await k.get('plays')).length,0);await k.update('games','b',{eligible:false});await assert.rejects(c.execute('save'),/no longer eligible/);assert.equal((await k.get('plays')).length,0);await k.update('games','b',{eligible:true});await c.run('eligible');const {record}=await c.execute('save');assert.deepEqual(record.extras,[{id:'item-1',game:'b'},{id:'item-2',game:'c'}]);assert.equal((await k.get('plays')).length,1);assert.equal((await runAggregate(k,{source:'games',relation:'participation',operation:'count'})).relatedMembershipCount,3);assert.equal((await k.relations('games')).get('participation').get('b').length,1);await assert.rejects(c.execute('save'),/completed/);c.dispose();const wrong=structuredClone(stages);wrong[1].connections.items.port='count';await assert.rejects(createWeaveChain({knott:k,stages:wrong}),/incompatible/);}finally{adapter.close();}
});
test('Vitals fixture measures context participation without increasing observations',async()=>{
 const {config,schemas,records,definitions}=await import('./relational-vitals-fixture.js');const adapter=await openDeviceRecordAdapter({projectKey:'vitals-alpha2-test',config,schemas,records,indexedDB:indexedDBModel()});const k=await createDeviceApplicationClient(adapter,definitions);
 try{await k.add('observations',{measurement:'paired',date:'2026-12-31',value:12,second:8,contexts_used:[{id:'item-1',context:'morning'},{id:'item-2',context:'evening'}]});await k.add('observations',{measurement:'single',date:'2026-12-31',value:7});const result=await runAggregate(k,{source:'contexts',relation:'observations',operation:'count'});assert.deepEqual(result.rows.map(r=>r.value),[1,1]);assert.equal(result.relatedCount,1);assert.equal(result.relatedMembershipCount,2);assert.equal((await k.get('observations')).length,2);}finally{adapter.close();}
});
