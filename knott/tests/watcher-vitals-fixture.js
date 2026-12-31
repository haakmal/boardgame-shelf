import {config as oldConfig,schemas as oldSchemas,records as oldRecords,definitions as oldDefinitions} from './relational-vitals-fixture.js?v=1.5.0-alpha.2';
import {parse,stringify} from '../core/yaml.js';
export const config=structuredClone(oldConfig),schemas=structuredClone(oldSchemas),records=structuredClone(oldRecords);
config.strings.reviews={label:'Review entries',schema:'reviews.schema.yaml',data:'reviews.yaml'};
schemas.reviews={fields:[{name:'observation',type:'reference',string:'observations',required:true},{name:'sample_value',type:'number',required:true},{name:'note',type:'text',required:true}]};records.reviews=[];
export const chain={id:'sample-review',name:'Review fictional samples',stages:[
 {id:'watch',name:'Observation created',kind:'watcher',weave:{type:'watcher',source:'observations',event:'created',valueField:'value',filters:[{field:'value',operator:'gte',value:10}]},connections:{}},
 {id:'review',name:'Create review entry',kind:'action',weave:{type:'form',control:'button',source:'reviews',values:{observation:{context:'sample'},sample_value:{context:'number'},note:'Fictional sample meets the test condition'}},connections:{sample:{stage:'watch',port:'id'},number:{stage:'watch',port:'value'}}}
]};
export const definitions={'fabric/weaves/saved.yaml':stringify([...parse(oldDefinitions['fabric/weaves/saved.yaml']),{id:'review-count',name:'Review entries',type:'aggregate',source:'reviews',aggregate:{operation:'count'},chart:'value'}]),'fabric/weaves/chains.yaml':stringify([chain])};
