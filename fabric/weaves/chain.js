/** Developer-facing Chain adapter for existing read Weaves and explicit create Inputs.
 * Saved Chain definitions can be loaded without changing standalone Weaves. No DOM mounting or publication. */
import {createChainContext,chainPath,chainPathAvailable,assertSavedChains} from '../../knott/core/chains.js?v=1.5.0-alpha.4';
import {validateWeave,runWeave,conditionContextKeys} from './runtime.js?v=0.6.0-rc.5&patch=1.5.0-alpha.3';
import {resolveInputValues,inputContextKeys,inputControl,inputMode} from './input-config.js?v=0.6.0-rc.5&patch=1.5.0-alpha.2';
import {assertRecords} from '../../knott/core/validation.js?v=1.5.0-alpha.2';
import {validateData,parse} from '../../knott/core/yaml.js';
import {describeWatcher,validateWatcherStages,consequentialOrigin} from '../../knott/core/watcher-config.js?v=1.5.0-alpha.4';
import {filterKnots} from '../../knott/core/conditions.js?v=04.14.1';
const own=(o,k)=>Object.hasOwn(o,k);
const scalar=field=>{
  if(!field||['relation','structured-list'].includes(field.type))throw Error('Chain bindings need a scalar Field.');
  return field.type==='reference'?{type:'reference',source:field.string}:['number','date','boolean'].includes(field.type)?{type:field.type}:{type:'text'};
};
const records=source=>({type:'records',source});
export function collectionItem(field){return field?.type==='structured-list'&&field.fields?.length===1&&field.fields[0].type==='reference'&&field.fields[0].required===true?field.fields[0]:null;}
export function resolveChainActionValues(weave,schema,context){
 const config=structuredClone(weave);
 for(const [name,binding] of Object.entries(weave.values||{})){const item=collectionItem(schema.fields.find(f=>f.name===name));if(!item||!binding||!own(binding,'context'))continue;const collection=context[binding.context];
 if(!Array.isArray(collection)||collection.some(r=>!r||typeof r.id!=='string'||!r.id.trim())||new Set(collection.map(r=>r.id)).size!==collection.length)throw Error(`Provide a distinct record collection for ${name}.`);
 config.values[name]=collection.map((r,i)=>({id:`item-${i+1}`,[item.name]:r.id}));}
 return resolveInputValues(config,schema,context);
}
async function validateCollectionBindings(client,weave,schema,supplied){
 for(const [name,binding] of Object.entries(weave.values||{})){const item=collectionItem(schema.fields.find(f=>f.name===name));if(!item||!binding||!own(binding,'context'))continue;
 const [targetSchema,targets]=await Promise.all([client.schema(item.string),client.get(item.string)]);const eligible=new Set(filterKnots(targets,item.filters||[],{schema:targetSchema}).map(r=>r.id));
 if(supplied[name].some(row=>!eligible.has(row[item.name])))throw Error(`${name}: a connected record is no longer eligible. Run the read stage again.`);}
}
const record=source=>({type:'record',source});
const fieldFor=(schema,key,source)=>key==='id'?{type:'reference',string:source}:key==='slug'?{type:'text'}:schema.fields.find(f=>f.name===key);
function addPort(ports,key,p){if(own(ports,key)&&JSON.stringify(ports[key])!==JSON.stringify(p))throw Error(`Incompatible uses of Chain input ${key}.`);Object.defineProperty(ports,key,{value:p,enumerable:true,configurable:true});}
function bindingsFor(weave,schema,connections,action){
  const inputs={};
  if(action){
    for(const [field,binding] of Object.entries(weave.values||{}))if(binding&&typeof binding==='object'&&own(binding,'context')){
      const def=fieldFor(schema,field,weave.source),item=collectionItem(def);if(def?.type==='list')throw Error('List-valued Action bindings are not supported yet.');addPort(inputs,binding.context,item?records(item.string):scalar(def));
    }
  }else{
    for(const rule of weave.filters||[])if(own(rule,'context'))addPort(inputs,rule.context,scalar(fieldFor(schema,rule.field,weave.source)));
    if(own(connections,'collection')){
      if(own(inputs,'collection')||weave.fromThread)throw Error('Choose one source collection, or one Thread, and reserve collection for record inputs.');
      addPort(inputs,'collection',records(weave.source));
    }
    if(weave.type==='randomiser'&&own(connections,'quantity')){if(own(inputs,'quantity'))throw Error('Reserve quantity for the Randomiser draw size.');addPort(inputs,'quantity',{type:'number'});}
  }
  return inputs;
}
/** Inspect the same ports used by execution, even before all inputs are connected. */
export function describeWeaveStage(stage,schema){
  const connections=stage.connections??{};
  if(stage.kind==='watcher')return describeWatcher(stage,schema);
  if(stage.kind==='input')return {id:stage.id,kind:'input',inputs:{},outputs:stage.outputs,connections};
  if(stage.kind==='selection'){const source=stage.weave?.source;if(stage.weave?.type!=='selection'||!source||!schema)throw Error('Selection needs a source String.');return {id:stage.id,kind:'selection',inputs:{collection:records(source)},outputs:{record:record(source),id:{type:'reference',source}},connections};}
  if(!['read','action'].includes(stage.kind))throw Error('Unknown Chain stage kind.');
  const action=stage.kind==='action',weave=stage.weave;
  if(!weave||(action?(weave.type!=='form'||inputControl(weave)!=='button'||inputMode(weave)!=='create'):!['filter','counter','randomiser'].includes(weave.type)))throw Error('Supported stages: Filtered list, Counter, Randomiser, Selection and explicit create-button Actions.');
  validateWeave(weave,schema);
  const inputs=bindingsFor(weave,schema,connections,action);
  const outputs=action?{record:record(weave.source),id:{type:'reference',source:weave.source}}:['filter','randomiser'].includes(weave.type)?{records:records(weave.source),count:{type:'number'}}:{count:{type:'number'}};
  return {id:stage.id,kind:stage.kind,inputs,outputs,connections};
}

/** Load project-owned definitions without running any stages. */
export async function loadSavedChains(knott){
  if(!chainPathAvailable(await knott.config()))throw Error('The Chain file path is already used by this project.');
  const raw=await knott.readFile(chainPath,{optional:true});return raw===null?[]:assertSavedChains(parse(raw));
}
/** Create a page-local Chain using explicit mappings. Input stages only supply data.
 * Read stages consume collection snapshots; Action stages stage one Knot via a supplied writer. */
export async function createWeaveChain({knott,writer,threads,stages,onError,dryRun=false,random,chainId,consequential=false,allowAction=()=>true}={}){
  if(!knott?.schema||!knott?.get)throw Error('A Chain needs a Knott read client.');
  validateData(stages);const config=structuredClone(stages);
  if(!Array.isArray(config)||!config.length||config.length>100)throw Error('A Chain needs 1–100 stages.');
  validateWatcherStages(config);
  if(config.some(s=>s.kind==='watcher')&&!consequential)throw Error('Use a Watcher session for a consequential Chain.');
  const graph=[],handlers=Object.create(null),schemas=new Map();
  const schemaFor=async name=>{if(!schemas.has(name))schemas.set(name,await knott.schema(name));return schemas.get(name);};
  for(const stage of config){
    if(stage.kind==='input'){graph.push(describeWeaveStage(stage));continue;}
    const action=stage.kind==='action',weave=stage.weave,connections=stage.connections??{};
    const schema=await schemaFor(weave?.source),description=describeWeaveStage(stage,schema);
    const {inputs}=description;graph.push(description);if(stage.kind==='selection'||stage.kind==='watcher')continue;
    handlers[stage.id]=async(values,{isCurrent})=>{
      const client=action&&!dryRun?writer:knott;
      if(action&&!dryRun&&(!client?.add||!client?.schema||!client?.get||client.status?.().storageAvailable!==true))throw Error('Chain Action requires an explicit durable draft writer.');
      if(action&&!dryRun&&(client.writeMode==='direct'||knott?.writeMode==='direct')&&client!==knott)throw Error('Direct recording requires the same read and write client.');
      if(action&&!dryRun&&client.writeMode==='direct'&&client.kind!=='device')throw Error('Only device direct recording is supported in this checkpoint.');
      const currentSchema=await client.schema(weave.source);validateWeave(weave,currentSchema);
      if(JSON.stringify(bindingsFor(weave,currentSchema,connections,action))!==JSON.stringify(inputs))throw Error('Chain binding schema changed; reopen the Chain.');
      const context=Object.fromEntries((action?inputContextKeys(weave):conditionContextKeys(weave)).map(k=>[k,values[k]]));
      if(action){
        const supplied=resolveChainActionValues(weave,currentSchema,context);
        await validateCollectionBindings(client,weave,currentSchema,supplied);
        const existing=await client.get(weave.source);let id='chain-check';while(existing.some(r=>r.id===id))id+='-new';
        await assertRecords([...existing,{...supplied,id}],currentSchema,name=>client.get(name));
        if(!isCurrent())throw Error('Chain Action no longer current.');
        if(!dryRun&&!allowAction())throw Error('Watcher stopped before the Action started.');
        const created=dryRun?{...supplied,id}:await client.add(weave.source,supplied,...((client.writeMode==='direct'||client.subscribeRecordEvents)?[{provenance:{source:'fabric',origin:consequential?consequentialOrigin(chainId,stage.id):chainId?`${chainId}/${stage.id}`:stage.id}}]:[]));return {record:created,id:created.id};
      }
      let collection;
      if(weave.fromThread){if(!threads?.open)throw Error('Provide the page Thread registry.');const view=await threads.open(weave.fromThread,weave.source).ready();if(view.status!=='ready')throw Error(view.error||'Thread is not ready.');collection=view.records;}
      else collection=own(values,'collection')?values.collection:await knott.get(weave.source);
      const config=weave.type==='randomiser'&&own(values,'quantity')?{...weave,resultCount:values.quantity}:weave;
      const result=runWeave(config,collection,{context,schema:currentSchema,...(random?{random}:{})});
      if(weave.type==='randomiser'){const drawn=Array.isArray(result.result)?result.result:result.result?[result.result]:[];return {records:drawn,count:drawn.length};}
      return weave.type==='filter'?{records:result.matches,count:result.matchingCount}:{count:result.result};
    };
  }
  return createChainContext({stages:graph,handlers,onError});
}
