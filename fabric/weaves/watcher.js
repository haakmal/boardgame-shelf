/** One explicitly activated local session per client / Chain. No durable queue or replay. */
import {createWeaveChain} from './chain.js?v=1.5.0-alpha.4';
import {assertSavedChains} from '../../knott/core/chains.js?v=1.5.0-alpha.4';
import {describeWatcher,watcherMatches,watcherOutputs,isWatcherChain,isConsequentialOrigin} from '../../knott/core/watcher-config.js?v=1.5.0-alpha.4';
const owners=new WeakMap();
const queueLimit=50,eventLimit=1000,receiptLimit=20;
const clone=structuredClone;
const message=e=>e instanceof Error?e.message:String(e);

async function prepare(knott,chain){
  assertSavedChains([chain]);if(!isWatcherChain(chain))throw Error('Choose a consequential Chain.');
  const context=await createWeaveChain({knott,stages:chain.stages,dryRun:true,consequential:true,chainId:chain.id});context.dispose();
  const stage=chain.stages[0],schema=await knott.schema(stage.weave.source);describeWatcher(stage,schema);return stage;
}
async function runEvent({knott,chain,event,dryRun=false,isActive=()=>true}){
  const stage=chain.stages[0],schema=await knott.schema(stage.weave.source);
  describeWatcher(stage,schema);
  if(!watcherMatches(stage,event,schema))return {status:'skipped',completedActions:0};
  let completedActions=0,context;
  try{
    context=await createWeaveChain({knott,writer:dryRun?undefined:knott,stages:chain.stages,dryRun,consequential:true,chainId:chain.id,allowAction:isActive});
    context.setWatcher(stage.id,watcherOutputs(stage,event,schema));
    for(const id of context.graph.order){
      if(!isActive())return {status:'stopped',completedActions};
      const s=context.graph.stages.find(s=>s.id===id);
      if(s.kind==='watcher')continue;
      if(s.kind==='read')await context.run(id);
      else if(s.kind==='action'){await context.execute(id);completedActions++;}
    }
    return {status:dryRun?'tested':'completed',completedActions};
  }catch(e){return {status:isActive()?'failed':'stopped',completedActions,error:message(e)};}
  finally{context?.dispose();}
}
/** A simulated event uses the current sample record. No writer and no subscription. */
export async function testWatcherChain({knott,chain,recordId}){
  chain=clone(chain);const stage=await prepare(knott,chain),w=stage.weave;
  const row=await knott.get(w.source,recordId);if(!row)throw Error('Choose an existing sample Knot.');
  const event={version:1,id:row.id,string:w.source,type:w.event,before:w.event==='created'?null:row,after:w.event==='removed'?null:row,changedFields:w.changedField?[w.changedField]:Object.keys(row).filter(k=>k!=='id'),occurredAt:new Date().toISOString(),origin:{source:'api',origin:'watcher-preview'}};
  return runEvent({knott,chain,event,dryRun:true});
}
/** Caller authorizes local writes for the supplied, already saved definition.
 * Uses the same client for event delivery, reads and writes. */
export async function startWatcherSession({knott,chain,onChange=()=>{}}){
  chain=clone(chain);
  if(typeof knott?.subscribeRecordEvents!=='function'||typeof knott?.add!=='function'||knott.status?.().storageAvailable!==true)throw Error('Watcher requires an available durable record client.');
  if(knott.writeMode==='direct'&&knott.kind!=='device')throw Error('Only device direct recording is supported.');
  await prepare(knott,chain);
  let owned=owners.get(knott);if(!owned)owners.set(knott,owned=new Set());
  if(owned.has(chain.id))throw Error('This Watcher is already active on this client.');owned.add(chain.id);
  let active=true,busy=false,reason='',off,draining=Promise.resolve(),queue=[],seen=new Set(),receipts=[],total=0,discarded=0;
  const snapshot=()=>clone({active,busy,reason,pending:queue.length,total,discarded,receipts});
  function notify(){try{onChange(snapshot());}catch{/* presentation cannot veto writes */}}
  function release(){if(!active&&!busy)owned.delete(chain.id);}
  function halt(why){active=false;reason=why;off?.();discarded+=queue.length;queue=[];release();notify();}
  async function drain(){
    if(busy||!active)return;
    busy=true;notify();
    try{while(active&&queue.length){const event=queue.shift();let result;
      try{result=await runEvent({knott,chain,event,isActive:()=>active});}catch(e){result={status:'failed',completedActions:0,error:message(e)};}
      total++;receipts.unshift({eventId:event.eventId,recordId:event.id,type:event.type,occurredAt:event.occurredAt,...result});receipts.splice(receiptLimit);
      if(result.status==='failed'){halt('Paused after a failed operation. Review the outcome before enabling again.');break;}
      notify();
    }}finally{busy=false;release();notify();}
  }
  function receive(event){
    const w=chain.stages[0].weave;
    if(!active||event?.version!==1||event.string!==w.source||event.type!==w.event||event.origin?.source==='import'||isConsequentialOrigin(event.origin)||w.changedField&&!event.changedFields?.includes(w.changedField))return;
    if(typeof event.eventId!=='string'||!event.eventId||seen.has(event.eventId))return;
    if(seen.size>=eventLimit||queue.length>=queueLimit){discarded++;halt('Paused at the local execution limit. Pending events were not processed.');return;}
    seen.add(event.eventId);queue.push(clone(event));
    if(!busy)draining=drain();else notify();
  }
  try{off=knott.subscribeRecordEvents(receive);}catch(e){owned.delete(chain.id);throw e;}
  notify();return Object.freeze({snapshot,stop:()=>halt('Watcher stopped. Pending events were not processed.'),async settled(){await draining;return snapshot();}});
}
