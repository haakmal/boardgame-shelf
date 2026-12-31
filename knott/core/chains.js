/** Ephemeral, explicitly owned Chain graph. No DOM, storage, global context or automatic writes. */
import {validateData} from './yaml.js';
import {validateWatcherStages} from './watcher-config.js?v=1.5.0-alpha.4';
const own = (o,k) => Object.hasOwn(o,k);
const name = v => typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(v) && !['constructor','prototype','__proto__'].includes(v);
const plain = v => v !== null && typeof v === 'object' && [Object.prototype,null].includes(Object.getPrototypeOf(v));
const kinds = new Set(['text','number','boolean','date','reference','record','records']);
function copy(v){ validateData(v); return structuredClone(v); }
function freeze(v){if(v && typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
function port(p){
  if(!plain(p)||!kinds.has(p.type)||Object.keys(p).some(k=>!['type','source'].includes(k)))throw Error('Invalid Chain port type.');
  const scoped=['reference','record','records'].includes(p.type);
  if(scoped?!name(p.source):own(p,'source'))throw Error('Collection and reference ports need a String; scalar ports do not.');
  return {...p};
}
function ports(p={}){if(!plain(p))throw Error('Chain ports must be a mapping.');return Object.fromEntries(Object.entries(p).map(([k,v])=>{if(!name(k))throw Error('Invalid Chain port name.');return [k,port(v)];}));}
const compatible=(a,b)=>a.type===b.type&&a.source===b.source;
function equal(a,b){if(Object.is(a,b))return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>own(b,k)&&equal(a[k],b[k]));}
function record(v){return plain(v)&&typeof v.id==='string'&&v.id.trim().length>0;}
function value(p,v){
  const ok=p.type==='text'?typeof v==='string':p.type==='number'?typeof v==='number'&&Number.isFinite(v):p.type==='boolean'?typeof v==='boolean':p.type==='date'?typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v:p.type==='reference'?typeof v==='string'&&!!v.trim():p.type==='record'?record(v):Array.isArray(v)&&v.every(record)&&new Set(v.map(r=>r.id)).size===v.length;
  if(!ok)throw Error(`Invalid ${p.type} Chain value.`);return copy(v);
}
/** Order is presentation, not dependency. Reject unknown ports, type mismatches and cycles. */
export function validateChain(stages){
  if(!Array.isArray(stages)||!stages.length||stages.length>100)throw Error('A Chain needs 1–100 stages.');
  const seen=new Map();
  const graph=stages.map(s=>{
    if(!plain(s)||!name(s.id)||seen.has(s.id)||!['input','watcher','read','selection','action'].includes(s.kind))throw Error('Invalid or duplicate Chain stage.');
    const inputs=ports(s.inputs),outputs=ports(s.outputs),connections=s.connections??{};
    if(!plain(connections)||Object.keys(connections).length!==Object.keys(inputs).length||Object.keys(inputs).some(k=>!own(connections,k)))throw Error(`${s.id}: connect every input exactly once.`);
    if(!Object.keys(outputs).length||(['input','watcher'].includes(s.kind)&&Object.keys(inputs).length))throw Error(`${s.id}: invalid input/output ports.`);
    if(s.kind==='selection'&&(Object.keys(inputs).length!==1||inputs.collection?.type!=='records'||Object.keys(outputs).length!==2||outputs.record?.type!=='record'||outputs.id?.type!=='reference'||outputs.record.source!==inputs.collection.source||outputs.id.source!==inputs.collection.source))throw Error(`${s.id}: Selection requires a collection and its matching record and ID outputs.`);
    const stage={id:s.id,kind:s.kind,inputs,outputs,connections:copy(connections)};seen.set(s.id,stage);return stage;
  });
  const warnings=[];
  for(const [i,s] of graph.entries())for(const [k,c] of Object.entries(s.connections)){
    if(!plain(c)||Object.keys(c).length!==2||!name(c.stage)||!name(c.port)||!seen.has(c.stage)||!own(seen.get(c.stage).outputs,c.port))throw Error(`${s.id}.${k}: unknown source output.`);
    if(!compatible(seen.get(c.stage).outputs[c.port],s.inputs[k]))throw Error(`${s.id}.${k}: incompatible Chain port types.`);
    if(graph.findIndex(t=>t.id===c.stage)>i)warnings.push(`${s.id}.${k} depends on a later stage ${c.stage}.`);
  }
  const done=new Set(),visiting=new Set();
  function visit(id){if(visiting.has(id))throw Error('Chain dependency cycle.');if(done.has(id))return;visiting.add(id);for(const c of Object.values(seen.get(id).connections))visit(c.stage);visiting.delete(id);done.add(id);}
  graph.forEach(s=>visit(s.id));return freeze({stages:graph,warnings,order:[...done]});
}
/** Handlers are supplied by trusted local code, never interpreted from configuration. */
export function createChainContext({stages,handlers={},onError=()=>{}}){
  const graph=validateChain(stages),defs=new Map(graph.stages.map(s=>[s.id,s])),state=new Map(graph.stages.map(s=>[s.id,{status:'idle',outputs:null,error:null,ticket:0}]));
  const listeners=new Set();let closed=false,writing=false,revision=0;
  for(const s of graph.stages)if(['read','action'].includes(s.kind)&&(!own(handlers,s.id)||typeof handlers[s.id]!=='function'))throw Error(`${s.id}: missing Chain handler.`);
  const executors=new Map(graph.stages.filter(s=>['read','action'].includes(s.kind)).map(s=>[s.id,handlers[s.id]]));
  const assertOpen=()=>{if(closed)throw Error('Chain is disposed.');};
  const mutable=()=>{assertOpen();if(writing)throw Error('A Chain Action is in progress.');};
  const get=id=>{if(!defs.has(id))throw Error(`Unknown Chain stage: ${id}.`);return defs.get(id);};
  const ready=s=>Object.values(s.connections).every(c=>state.get(c.stage).status==='ready');
  function snapshot(){assertOpen();return freeze({revision,busy:writing,stages:graph.stages.map(s=>{const t=state.get(s.id);return {id:s.id,kind:s.kind,status:t.status,canChoose:!writing&&s.kind==='selection'&&ready(s),canRun:!writing&&['read','action'].includes(s.kind)&&t.status!=='running'&&!(s.kind==='action'&&t.status==='ready')&&ready(s),outputs:t.outputs===null?null:copy(t.outputs),error:t.error};})});}
  function emit(){revision++;const current=snapshot();for(const fn of [...listeners])try{fn(current);}catch(e){try{onError(e);}catch{}}}
  function clear(id,include=true,seen=new Set()){if(seen.has(id))return;seen.add(id);if(include){const t=state.get(id);t.ticket++;t.status='idle';t.outputs=null;t.error=null;}for(const s of graph.stages)if(Object.values(s.connections).some(c=>c.stage===id))clear(s.id,true,seen);}
  function checked(s,outputs){if(!plain(outputs)||Object.keys(outputs).length!==Object.keys(s.outputs).length||Object.keys(s.outputs).some(k=>!own(outputs,k)))throw Error(`${s.id}: return every declared output exactly once.`);return freeze(Object.fromEntries(Object.entries(s.outputs).map(([k,p])=>[k,value(p,outputs[k])])));}
  function setInput(id,outputs,kind='input'){mutable();const s=get(id);if(s.kind!==kind)throw Error('Only Input stages accept supplied values.');const next=checked(s,outputs);const t=state.get(id);if(t.status==='ready'&&equal(t.outputs,next))return snapshot();clear(id);t.outputs=next;t.status='ready';emit();return snapshot();}
  function choose(id,recordId){mutable();const s=get(id);if(s.kind!=='selection')throw Error('Only Selection stages accept a choice.');if(!ready(s))throw Error(`${id}: upstream collection is not ready.`);const connection=s.connections.collection,collection=state.get(connection.stage).outputs[connection.port];const record=collection.find(r=>r.id===recordId);if(!record)throw Error('Choose a record from the current collection.');const next=checked(s,{record,id:record.id}),t=state.get(id);if(t.status==='ready'&&equal(t.outputs,next))return snapshot();clear(id);t.outputs=next;t.status='ready';emit();return snapshot();}
  async function invoke(id,kind){mutable();const s=get(id),t=state.get(id);if(s.kind!==kind)throw Error(kind==='action'?'Only an Action may be explicitly executed.':'Only a read stage may be run.');if(t.status==='running')throw Error('Stage already running.');if(kind==='action'&&t.status==='ready')throw Error('Action already completed; reset or change an upstream input before repeating.');if(!ready(s))throw Error(`${id}: upstream inputs are not ready.`);
    const inputs=freeze(Object.fromEntries(Object.entries(s.connections).map(([k,c])=>[k,copy(state.get(c.stage).outputs[c.port])])));
    clear(id);const ticket=t.ticket;t.status='running';if(kind==='action')writing=true;emit();
    const current=()=>!closed&&t.ticket===ticket;
    try{if(!current())return null;const outputs=await executors.get(id)(inputs,{isCurrent:current});if(!current())return null;t.outputs=checked(s,outputs);t.status='ready';return copy(t.outputs);}
    catch(error){if(!current())return null;t.status='error';t.error=error instanceof Error?error.message:String(error);throw error;}
    finally{if(kind==='action')writing=false;if(current())emit();}
  }
  return Object.freeze({graph,snapshot,setInput:(id,outputs)=>setInput(id,outputs),setWatcher:(id,outputs)=>setInput(id,outputs,'watcher'),choose,run:id=>invoke(id,'read'),execute:id=>invoke(id,'action'),
    invalidate(id){mutable();get(id);clear(id);emit();},reset(){mutable();for(const s of graph.stages)clear(s.id);emit();},
    subscribe(fn){assertOpen();if(typeof fn!=='function')throw Error('Chain listener must be a function.');listeners.add(fn);return ()=>listeners.delete(fn);},
    dispose(){mutable();closed=true;listeners.clear();state.clear();}});
}

// Project-owned YAML, deliberately separate from the standalone Weave catalogue.
export const chainPath='fabric/weaves/chains.yaml';
export function assertSavedChains(value){
  validateData(value);
  if(!Array.isArray(value))throw Error('Saved Chains must be a list.');
  const ids=new Set();
  for(const chain of value){
    if(!plain(chain)||!name(chain.id)||ids.has(chain.id)||typeof chain.name!=='string'||!chain.name.trim()||!Array.isArray(chain.stages)||!chain.stages.length||chain.stages.length>100)throw Error('Invalid or duplicate saved Chain.');
    ids.add(chain.id);validateWatcherStages(chain.stages);const stages=new Set();
    for(const stage of chain.stages){
      if(!plain(stage)||!name(stage.id)||stages.has(stage.id)||typeof stage.name!=='string'||!stage.name.trim()||!['input','watcher','read','selection','action'].includes(stage.kind)||!plain(stage.connections??{}))throw Error('Invalid or duplicate saved Chain stage.');
      stages.add(stage.id);
      if(stage.kind==='input')validateChain([{id:stage.id,kind:'input',outputs:stage.outputs,connections:stage.connections??{}}]);
      else if(!plain(stage.weave)||typeof stage.weave.source!=='string')throw Error('Saved Chain stage needs a Weave configuration.');
    }
  }
  return value;
}
export function chainPathAvailable(manifest){return (manifest.weaves||'fabric/weaves/saved.yaml')!==chainPath&&!Object.values(manifest.strings||{}).some(d=>d.data===chainPath||d.schema===chainPath);}
