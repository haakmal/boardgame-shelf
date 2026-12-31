/** Headless saved-Chain sessions. Trusted theme code supplies the UI and invokes Actions explicitly.
 * No DOM, storage factory, global context, automatic execution or publication. */
import {loadSavedChains,createWeaveChain} from './chain.js?v=1.5.0-alpha.4';
import {createThreadRegistry} from '../../knott/core/threads.js?v=1.1.0';

/** Read-only by default. The caller owns session lifetime and confirms writes via its UI. */
export async function openSavedChainSession({knott,id,mode='read',writer,threads,validate=()=>{},onError,random}={}){
  if(!['read','stage','direct'].includes(mode))throw Error('Choose read, stage or direct Chain session mode.');
  if(typeof id!=='string'||!id.trim())throw Error('Choose a saved Chain ID.');
  const chain=(await loadSavedChains(knott)).find(c=>c.id===id);
  if(!chain)throw Error(`Saved Chain not found: ${id}.`);
  // The validator may reject the definition but must not change its execution configuration.
  await validate(structuredClone(chain));
  const draft=mode!=='read'?(typeof writer==='function'?await writer():writer):undefined;
  if(mode==='stage'&&(!draft?.add||!draft?.schema||!draft?.get||draft.status?.().storageAvailable!==true))throw Error('Staging requires a durable project draft writer.');
  if(mode==='direct'&&(!draft?.add||draft.writeMode!=='direct'||draft.kind!=='device'||draft!==knott||draft.status?.().storageAvailable!==true))throw Error('Direct mode requires the same available direct record client.');
  if(mode==='stage'&&(draft?.writeMode==='direct'||knott?.writeMode==='direct'))throw Error('Choose direct mode for a direct record client.');
  const owned=!threads,registry=threads||createThreadRegistry({knott});
  let context;
  try{context=await createWeaveChain({knott,writer:draft,threads:registry,stages:chain.stages,onError,random,chainId:chain.id});}
  catch(error){if(owned)registry.dispose();throw error;}
  let disposed=false;
  return Object.freeze({
    id:chain.id,name:chain.name,mode,graph:context.graph,
    // Stable IDs are the contract; labels are for presentation only.
    stages:Object.freeze(chain.stages.map(s=>Object.freeze({id:s.id,name:s.name,kind:s.kind}))),
    snapshot:context.snapshot,subscribe:context.subscribe,setInput:context.setInput,
    choose:context.choose,run:context.run,invalidate:context.invalidate,reset:context.reset,
    async execute(stageId){if(mode==='read')throw Error('This Chain session is read-only.');return context.execute(stageId);},
    dispose(){if(disposed)return;context.dispose();disposed=true;if(owned)registry.dispose();}
  });
}
