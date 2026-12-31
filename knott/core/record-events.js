import {sameData} from './layout.js';
import {validateData} from './yaml.js';

// Session-local observation, not a durable event log or a job queue.
export const recordEventVersion=1;
const plain=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
const copy=structuredClone;
export function recordOrigin(options={},allowed=['provenance']) {
  if(!plain(options)||Reflect.ownKeys(options).some(k=>!allowed.includes(k)))throw new Error('Unsupported record write options.');
  const d=Object.getOwnPropertyDescriptor(options,'provenance');
  if(d&&!Object.hasOwn(d,'value'))throw new Error('Provenance must be ordinary data.');
  const v=d?.value??{source:'api'};validateData(v);
  if(!plain(v)||Object.keys(v).some(k=>!['source','origin'].includes(k))||!['fabric','workbench','import','api'].includes(v.source)||
      (v.origin!==undefined&&(typeof v.origin!=='string'||!v.origin.trim()||v.origin.length>512)))throw new Error('Invalid input provenance.');
  return {source:v.source,origin:v.origin??null};
}
export function recordChanges(before,after){
  const old=new Map(before.map(r=>[r.id,r])),next=new Map(after.map(r=>[r.id,r])),changes=[];
  for(const id of new Set([...old.keys(),...next.keys()])){
    const a=old.get(id)??null,b=next.get(id)??null;
    if(sameData(a,b))continue;
    const changedFields=[...new Set([...Object.keys(a??{}),...Object.keys(b??{})])].filter(k=>k!=='id'&&(!sameData(a?.[k],b?.[k])||Object.hasOwn(a??{},k)!==Object.hasOwn(b??{},k))).sort();
    changes.push({id,type:a===null?'created':b===null?'removed':'updated',before:copy(a),after:copy(b),changedFields});
  }
  return changes;
}
const token=()=>globalThis.crypto?.randomUUID?.()??`event-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
export function createRecordEvents(writeMode){
  const subscribers=new Set();let closed=false;
  // Listeners receive detached values and cannot veto a completed write.
  const report=()=>{try{console.warn('Knott record event subscriber failed.');}catch{}};
  return Object.freeze({
    subscribe(callback){if(closed)throw new Error('Record events are closed.');if(typeof callback!=='function')throw new TypeError('Record event subscriber must be a function.');subscribers.add(callback);return ()=>subscribers.delete(callback);},
    get observed(){return !closed&&subscribers.size>0;},
    prepare(string,before,after,origin,revision=null){
      if(closed||!subscribers.size||origin.source==='import')return [];
      const changes=recordChanges(before,after);if(!changes.length)return [];
      const operationId=token(),size=changes.length;
      return changes.map((c,index)=>({version:recordEventVersion,eventId:`${operationId}:${index+1}`,operationId,index,size,string,writeMode,revision,origin:copy(origin),...c}));
    },
    emit(events){if(closed||!events.length)return;const occurredAt=new Date().toISOString(),listeners=[...subscribers];
      for(const event of events)for(const callback of listeners){if(closed||!subscribers.has(callback))continue;try{Promise.resolve(callback(copy({...event,occurredAt}))).catch(report);}catch{report();}}
    },
    close(){closed=true;subscribers.clear();}
  });
}
