/** Developer-facing Chain adapter for existing read Weaves and explicit create Inputs.
 * Saved Chain definitions can be loaded without changing standalone Weaves. No DOM mounting or publication. */
import {createChainContext,chainPath,chainPathAvailable,assertSavedChains} from '../../knott/core/chains.js?v=04.20.1';
import {validateWeave,runWeave,conditionContextKeys} from './runtime.js?v=0.6.0-rc.5&patch=04.15';
import {resolveInputValues,inputContextKeys,inputControl,inputMode} from './input-config.js?v=0.6.0-rc.5&patch=04.14.1';
import {assertRecords} from '../../knott/core/validation.js?v=04.14.1';
import {validateData,parse} from '../../knott/core/yaml.js';
const own=(o,k)=>Object.hasOwn(o,k);
const scalar=field=>{
  if(!field||['relation','structured-list'].includes(field.type))throw Error('Chain bindings need a scalar Field.');
  return field.type==='reference'?{type:'reference',source:field.string}:['number','date','boolean'].includes(field.type)?{type:field.type}:{type:'text'};
};
const records=source=>({type:'records',source});
const record=source=>({type:'record',source});
const fieldFor=(schema,key,source)=>key==='id'?{type:'reference',string:source}:key==='slug'?{type:'text'}:schema.fields.find(f=>f.name===key);
function addPort(ports,key,p){if(own(ports,key)&&JSON.stringify(ports[key])!==JSON.stringify(p))throw Error(`Incompatible uses of Chain input ${key}.`);Object.defineProperty(ports,key,{value:p,enumerable:true,configurable:true});}
function bindingsFor(weave,schema,connections,action){
  const inputs={};
  if(action){
    for(const [field,binding] of Object.entries(weave.values||{}))if(binding&&typeof binding==='object'&&own(binding,'context')){
      const def=fieldFor(schema,field,weave.source);if(def?.type==='list')throw Error('List-valued Action bindings are not supported yet.');addPort(inputs,binding.context,scalar(def));
    }
  }else{
    for(const rule of weave.filters||[])if(own(rule,'context'))addPort(inputs,rule.context,scalar(fieldFor(schema,rule.field,weave.source)));
    if(own(connections,'collection')){
      if(own(inputs,'collection')||weave.fromThread)throw Error('Choose one source collection, or one Thread, and reserve collection for record inputs.');
      addPort(inputs,'collection',records(weave.source));
    }
  }
  return inputs;
}
/** Inspect the same ports used by execution, even before all inputs are connected. */
export function describeWeaveStage(stage,schema){
  const connections=stage.connections??{};
  if(stage.kind==='input')return {id:stage.id,kind:'input',inputs:{},outputs:stage.outputs,connections};
  if(!['read','action'].includes(stage.kind))throw Error('Unknown Chain stage kind.');
  const action=stage.kind==='action',weave=stage.weave;
  if(!weave||(action?(weave.type!=='form'||inputControl(weave)!=='button'||inputMode(weave)!=='create'):!['filter','counter'].includes(weave.type)))throw Error('Supported stages: Filtered list, Counter and explicit create-button Actions.');
  validateWeave(weave,schema);
  const inputs=bindingsFor(weave,schema,connections,action);
  const outputs=action?{record:record(weave.source),id:{type:'reference',source:weave.source}}:weave.type==='filter'?{records:records(weave.source),count:{type:'number'}}:{count:{type:'number'}};
  return {id:stage.id,kind:stage.kind,inputs,outputs,connections};
}

/** Load project-owned definitions without running any stages. */
export async function loadSavedChains(knott){
  if(!chainPathAvailable(await knott.config()))throw Error('The Chain file path is already used by this project.');
  const raw=await knott.readFile(chainPath,{optional:true});return raw===null?[]:assertSavedChains(parse(raw));
}
/** Create a page-local Chain using explicit mappings. Input stages only supply data.
 * Read stages consume collection snapshots; Action stages stage one Knot via a supplied writer. */
export async function createWeaveChain({knott,writer,threads,stages,onError}={}){
  if(!knott?.schema||!knott?.get)throw Error('A Chain needs a Knott read client.');
  validateData(stages);const config=structuredClone(stages);
  if(!Array.isArray(config)||!config.length||config.length>100)throw Error('A Chain needs 1–100 stages.');
  const graph=[],handlers=Object.create(null),schemas=new Map();
  const schemaFor=async name=>{if(!schemas.has(name))schemas.set(name,await knott.schema(name));return schemas.get(name);};
  for(const stage of config){
    if(stage.kind==='input'){graph.push(describeWeaveStage(stage));continue;}
    const action=stage.kind==='action',weave=stage.weave,connections=stage.connections??{};
    const schema=await schemaFor(weave?.source),description=describeWeaveStage(stage,schema);
    const {inputs}=description;graph.push(description);
    handlers[stage.id]=async(values,{isCurrent})=>{
      const client=action?writer:knott;
      if(action&&(!client?.add||!client?.schema||!client?.get||client.status?.().storageAvailable!==true))throw Error('Chain Action requires an explicit durable draft writer.');
      const currentSchema=await client.schema(weave.source);validateWeave(weave,currentSchema);
      if(JSON.stringify(bindingsFor(weave,currentSchema,connections,action))!==JSON.stringify(inputs))throw Error('Chain binding schema changed; reopen the Chain.');
      const context=Object.fromEntries((action?inputContextKeys(weave):conditionContextKeys(weave)).map(k=>[k,values[k]]));
      if(action){
        const supplied=resolveInputValues(weave,currentSchema,context);
        const existing=await client.get(weave.source);let id='chain-check';while(existing.some(r=>r.id===id))id+='-new';
        await assertRecords([...existing,{...supplied,id}],currentSchema,name=>client.get(name));
        if(!isCurrent())throw Error('Chain Action no longer current.');
        const created=await client.add(weave.source,supplied);return {record:created,id:created.id};
      }
      let collection;
      if(weave.fromThread){if(!threads?.open)throw Error('Provide the page Thread registry.');const view=await threads.open(weave.fromThread,weave.source).ready();if(view.status!=='ready')throw Error(view.error||'Thread is not ready.');collection=view.records;}
      else collection=own(values,'collection')?values.collection:await knott.get(weave.source);
      const result=runWeave(weave,collection,{context,schema:currentSchema});
      return weave.type==='filter'?{records:result.matches,count:result.matchingCount}:{count:result.result};
    };
  }
  return createChainContext({stages:graph,handlers,onError});
}
