import {validateConditions,filterKnots} from './conditions.js?v=04.14.1';
import {validateData} from './yaml.js';

export const watcherEvents=Object.freeze(['created','updated','removed']);
export const isWatcherChain=chain=>chain?.stages?.some(stage=>stage.kind==='watcher')===true;
const scalarTypes=new Set(['text','textarea','markdown','select','url','image','number','boolean','date','reference']);
const own=(o,k)=>Object.hasOwn(o,k);
export function watcherValueFields(schema){return (schema?.fields??[]).filter(f=>scalarTypes.has(f.type));}
export function describeWatcher(stage,schema){
  const w=stage.weave;validateData(w);
  if(!w||w.type!=='watcher'||typeof w.source!=='string'||!schema||!watcherEvents.includes(w.event)||Object.keys(w).some(k=>!['type','source','event','changedField','filters','valueField'].includes(k)))throw Error('Invalid Watcher configuration. Choose a String and record event.');
  if(Object.keys(stage.connections??{}).length)throw Error('A Watcher cannot receive connected inputs.');
  if(w.changedField!==undefined&&(w.event!=='updated'||!schema.fields.some(f=>f.name===w.changedField&&f.type!=='relation')))throw Error('Choose an existing changed Field for an update Watcher.');
  validateConditions(w.filters??[],schema);
  const outputs={id:{type:'reference',source:w.source},record:{type:'record',source:w.source},eventTime:{type:'text'}};
  if(w.event!=='created')outputs.before={type:'record',source:w.source};
  if(w.event!=='removed')outputs.after={type:'record',source:w.source};
  if(w.valueField!==undefined){const field=watcherValueFields(schema).find(f=>f.name===w.valueField);if(!field)throw Error('Choose a scalar Watcher output Field.');outputs.value=field.type==='reference'?{type:'reference',source:field.string}:['number','date','boolean'].includes(field.type)?{type:field.type}:{type:'text'};}
  return {id:stage.id,kind:'watcher',inputs:{},outputs,connections:{}};
}
// A first local Watcher is deterministic and has no interactive or page-local stages.
export function validateWatcherStages(stages){
  if(!stages.some(s=>s.kind==='watcher'))return;
  if(stages[0]?.kind!=='watcher'||stages.filter(s=>s.kind==='watcher').length!==1)throw Error('A consequential Chain needs exactly one Watcher as its first stage.');
  if(stages.length>20||!stages.some(s=>s.kind==='action'))throw Error('A consequential Chain needs an Action and at most 20 stages.');
  for(const s of stages.slice(1))if(!['read','action'].includes(s.kind)||s.kind==='read'&&(!['filter','counter'].includes(s.weave?.type)||s.weave.fromThread))throw Error('Watchers support deterministic Filtered list, Counter and create Action stages, without page Threads or interactive stages.');
}
export function watcherMatches(stage,event,schema){
  const w=stage.weave;
  if(event?.version!==1||event.string!==w.source||event.type!==w.event||event.origin?.source==='import'||isConsequentialOrigin(event.origin))return false;
  if(w.changedField&&!event.changedFields?.includes(w.changedField))return false;
  const record=event.type==='removed'?event.before:event.after;
  return !!record&&filterKnots([record],w.filters??[],{schema}).length===1;
}
export function watcherOutputs(stage,event,schema){
  const description=describeWatcher(stage,schema),record=event.type==='removed'?event.before:event.after;
  const outputs={id:event.id,record,eventTime:event.occurredAt};
  if(own(description.outputs,'before'))outputs.before=event.before;
  if(own(description.outputs,'after'))outputs.after=event.after;
  if(own(description.outputs,'value')){
    const v=record?.[stage.weave.valueField];if(v===undefined||v===null||v==='')throw Error('The selected Watcher output Field has no value.');outputs.value=v;
  }
  return outputs;
}
export const consequentialOrigin=(chainId,stageId)=>`watcher:${chainId}/${stageId}`;
export const isConsequentialOrigin=origin=>origin?.source==='fabric'&&typeof origin.origin==='string'&&origin.origin.startsWith('watcher:');
