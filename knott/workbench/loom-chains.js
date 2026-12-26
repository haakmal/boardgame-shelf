import {chainPath,chainPathAvailable,assertSavedChains,validateChain} from '../core/chains.js?v=04.20.2';
import {describeWeaveStage} from '../../fabric/weaves/chain.js?v=04.20.2';
import {inputControl,inputMode} from '../../fabric/weaves/input-config.js?v=0.6.0-rc.5&patch=04.14.1';
import {parse,stringify} from '../core/yaml.js';
import {el,button} from './dom.js';
const clone=structuredClone, json=JSON.stringify;
const own=(o,k)=>Object.hasOwn(o,k);
const slug=(name,items)=>{const stem=(name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'stage').replace(/^[^a-z]+/,'s-');let id=stem,n=2;while(items.some(s=>s.id===id)||['constructor','prototype','__proto__'].includes(id))id=`${stem}-${n++}`;return id;};
export function stageKind(w){return ['filter','counter','randomiser'].includes(w.type)?'read':w.type==='form'&&inputControl(w)==='button'&&inputMode(w)==='create'?'action':null;}
export function newWeaveStage(w,stages){const kind=stageKind(w);if(!kind)throw Error('This Weave type is not supported in Chains yet.');const weave=clone(w);delete weave.id;return {id:slug(w.name||w.type,stages),name:w.name||w.type,kind,weave,connections:{}};}
export async function loadChains(knott,{fresh=false}={}){const manifest=await knott.config();if(!chainPathAvailable(manifest))throw Error('The Chain file path is already used by this project.');const raw=await knott.readFile(chainPath,{optional:true,fresh});return {raw,items:raw===null?[]:assertSavedChains(parse(raw))};}
export async function inspectChain(knott,chain){
  const manifest=await knott.config(),descriptions=new Map(),errors=new Map(),schemas=new Map();
  for(const stage of chain.stages)try{
    let schema=null;if(stage.kind!=='input'){const source=stage.weave.source;if(!schemas.has(source))schemas.set(source,await knott.schema(source));schema=schemas.get(source);}
    const d=describeWeaveStage(stage,schema);for(const p of [...Object.values(d.inputs),...Object.values(d.outputs)])if(p.source&&!own(manifest.strings,p.source))throw Error(`Unknown String: ${p.source}.`);
    descriptions.set(stage.id,d);
  }catch(e){errors.set(stage.id,e.message);}
  let graph=null,problem='';try{assertSavedChains([chain]);if(errors.size)throw Error([...errors.values()][0]);graph=validateChain([...descriptions.values()]);}catch(e){problem=e.message;}
  return {descriptions,errors,graph,problem};
}
export function choicesFor(inspection,stageId,port){const p=inspection.descriptions.get(stageId)?.inputs[port];if(!p)return [];return [...inspection.descriptions.values()].filter(s=>s.id!==stageId).flatMap(s=>Object.entries(s.outputs).filter(([,o])=>o.type===p.type&&o.source===p.source).map(([key])=>({stage:s.id,port:key})));}
export async function saveChain(knott,chain,baseline){const {problem}=await inspectChain(knott,chain);if(problem)throw Error(problem);const {raw,items}=await loadChains(knott,{fresh:true});const existing=items.find(c=>c.id===chain.id);if(json(existing??null)!==json(baseline??null))throw Error('This Chain changed elsewhere. Your form is retained. Reopen it before saving.');const next=clone(items),index=next.findIndex(c=>c.id===chain.id);if(index<0)next.push(clone(chain));else next[index]=clone(chain);await knott.stageFile(chainPath,stringify(next),{expected:raw});return next;}
const typeLabel=p=>p.source?`${p.type} · ${p.source}`:p.type;
function choice(value,label){const o=el('option',label);o.value=value;return o;}
function select(label,values,value,change){const node=el('select');node.setAttribute('aria-label',label);node.append(...values.map(([v,l])=>choice(v,l)));node.value=value;node.addEventListener('change',()=>change(node.value));return node;}
function field(label,node){const wrap=el('label',null,'loom-field');wrap.append(el('span',label),node);return wrap;}
export function mountChainPanel({host,knott,getWeaves,onDirty,notify,canChange,editStage,leaveStage,stageDirty=()=>false,stageEditing=()=>false,onDefinition=()=>{},onPreview=()=>{},previewBusy=()=>false}){
  let items=[],chain=null,baseline=null,selected='',busy=false,loaded=false,loadError='',ticket=0,alive=true;
  const dirty=()=>chain!==null&&json(chain)!==json(baseline);
  const status=()=>onDirty();
  const activeStage=()=>chain?.stages.find(s=>s.id===selected);
  function guard(){if(stageDirty()){notify('Apply or discard the unfinished stage settings first.','error');return false;}return !busy&&!previewBusy()&&canChange();}
  const fail=e=>notify(e.message,'error');
  async function refresh(){if(!alive||busy)return;try{const data=await loadChains(knott);if(!alive)return;items=data.items;loaded=true;loadError='';if(!dirty()&&!stageEditing()){const current=chain&&items.find(c=>c.id===chain.id);chain=clone(current||items[0]||null);baseline=clone(chain);if(!chain?.stages.some(s=>s.id===selected))selected=chain?.stages[0]?.id||'';}}catch(e){loadError=e.message;loaded=false;}await render();}
  async function choose(id){if(!guard()||dirty()&&!globalThis.confirm('Discard unsaved Chain changes?'))return render();await leaveStage();chain=clone(items.find(c=>c.id===id)||null);baseline=clone(chain);selected=chain?.stages[0]?.id||'';await render();}
  async function create(){if(!guard()||dirty()&&!globalThis.confirm('Discard unsaved Chain changes?'))return;await leaveStage();chain={id:slug('chain',items),name:'New Chain',stages:[]};baseline=null;selected='';await render();}
  async function change(fn){if(!guard())return;fn();await render();}
  async function chooseStage(id){if(!guard())return;const stage=chain.stages.find(s=>s.id===id);if(!stage)return;if(['input','selection'].includes(stage.kind))await leaveStage();else if(!await editStage(clone(stage)))return;selected=id;await render();}
  async function save(){if(!chain||!guard()||!dirty())return false;busy=true;await render();try{items=await saveChain(knott,chain,baseline);baseline=clone(chain);notify('Chain draft saved.','success');return true;}catch(e){fail(e);return false;}finally{busy=false;await render();}}
  async function remove(){if(!chain||!guard()||!globalThis.confirm(`Delete “${chain.name}”?`))return;busy=true;await render();try{const {raw,items:latest}=await loadChains(knott,{fresh:true});if(json(latest.find(c=>c.id===chain.id)??null)!==json(baseline))throw Error('This Chain changed elsewhere. Reopen it before deleting.');if(baseline)await knott.stageFile(chainPath,stringify(latest.filter(c=>c.id!==chain.id)),{expected:raw});await leaveStage();items=latest.filter(c=>c.id!==chain.id);chain=clone(items[0]||null);baseline=clone(chain);selected=chain?.stages[0]?.id||'';notify('Chain removed.','success');}catch(e){fail(e);}finally{busy=false;await render();}}
  async function updateWeave(id,weave){const stage=chain?.stages.find(s=>s.id===id);if(!stage)throw Error('This Chain stage is no longer available.');const kind=stageKind(weave);if(!kind)throw Error('Choose a supported Chain stage type.');stage.kind=kind;stage.weave=clone(weave);delete stage.weave.id;await render();}
  async function render(){const token=++ticket;if(!alive)return;let inspection=null,manifest={strings:{}};if(chain&&loaded){try{manifest=await knott.config();inspection=await inspectChain(knott,chain);}catch(e){inspection={descriptions:new Map(),errors:new Map(),problem:e.message};}}if(!alive||token!==ticket)return;
    onDefinition(chain,!!inspection?.graph&&!stageDirty());
    const nodes=[],stageLabels=new Map();const header=el('div',null,'loom-chain-head');header.append(el('h2','Chains'),button('New Chain',create,'quiet','plus'));nodes.push(header);
    if(loadError){nodes.push(el('p',loadError,'loom-chain-error'),button('Retry',refresh));host.replaceChildren(...nodes);status();return;}
    if(!loaded){nodes.push(el('p','Loading Chains…','loom-muted'));host.replaceChildren(...nodes);return;}
    const chooser=select('Chain',[['','Choose a Chain…'],...items.map(c=>[c.id,c.name]),...(chain&&!items.some(c=>c.id===chain.id)?[[chain.id,chain.name]]:[])],chain?.id||'',choose);chooser.id='loom-chain-select';nodes.push(chooser,el('p','Connect stages and preview the complete Chain, or test an individual Weave.','loom-muted'));
    if(!chain){nodes.push(el('p','Create a Chain to connect Inputs and saved Weaves.','loom-muted'));host.replaceChildren(...nodes);status();return;}
    const title=el('input');title.value=chain.name;title.name='chain-name';const renameChain=()=>{if(guard()){chain.name=title.value.trim();const o=[...chooser.querySelectorAll('option')].find(o=>o.value===chain.id);if(o)o.textContent=chain.name||'Untitled Chain';void validateNames();}};title.addEventListener('input',renameChain);title.addEventListener('change',renameChain);nodes.push(field('Chain name',title));
    const list=el('div',null,'loom-chain-stages');list.setAttribute('aria-label','Chain stages');
    for(const [index,stage] of chain.stages.entries()){
      const row=el('div',null,'loom-chain-row');const chooseButton=button('',()=>chooseStage(stage.id),'loom-chain-stage');const stageLabel=el('span',stage.name);stageLabels.set(stage.id,stageLabel);chooseButton.append(stageLabel);chooseButton.setAttribute('aria-pressed',String(selected===stage.id));chooseButton.append(el('small',stage.kind==='input'?'Input':stage.kind==='action'?'Action':stage.kind==='selection'?'Selection':stage.weave.type==='counter'?'Counter':stage.weave.type==='randomiser'?'Randomiser':'Filtered list','loom-muted'));row.append(chooseButton);
      for(const [delta,label,glyph] of [[-1,'Move up','arrow-up'],[1,'Move down','arrow-down']]){const b=button('',()=>change(()=>{const [s]=chain.stages.splice(index,1);chain.stages.splice(index+delta,0,s);}), 'quiet loom-chain-icon',glyph);b.title=`${label}: ${stage.name}`;b.setAttribute('aria-label',b.title);b.disabled=index+delta<0||index+delta>=chain.stages.length;row.append(b);}list.append(row);
    }
    nodes.push(list);
    const addInput=button('Add input',async()=>{if(!guard()||chain.stages.length>=100)return;await leaveStage();await change(()=>{const id=slug('input',chain.stages);chain.stages.push({id,name:'Input',kind:'input',outputs:{value:{type:'number'}},connections:{}});selected=id;});},'quiet','plus');
    const available=getWeaves().filter(w=>stageKind(w));const addSelect=select('Add saved Weave',[['','Add saved Weave…'],...available.map(w=>[w.id,w.name||w.id])],'',async id=>{const w=available.find(v=>v.id===id);if(w&&guard()&&chain.stages.length<100){const stage=newWeaveStage(w,chain.stages);if(!await editStage(clone(stage)))return;chain.stages.push(stage);selected=stage.id;await render();}});
    const addSelection=button('Add selection',async()=>{if(!guard()||chain.stages.length>=100)return;await leaveStage();await change(()=>{const id=slug('selection',chain.stages),source=chain.stages.find(s=>s.id===selected)?.weave?.source||Object.keys(manifest.strings)[0]||'';chain.stages.push({id,name:'Selection',kind:'selection',weave:{type:'selection',source},connections:{collection:{stage:'',port:''}}});selected=id;});},'quiet','plus');
    addSelection.disabled=!Object.keys(manifest.strings).length;nodes.push(addInput,addSelection,addSelect);const stage=activeStage();
    if(stage){const detail=el('section',null,'loom-chain-detail');const detailTitle=el('h3',stage.name);detail.append(detailTitle);
      const nameInput=el('input');nameInput.value=stage.name;nameInput.name='chain-stage-name';const renameStage=()=>{if(guard()){stage.name=nameInput.value.trim();detailTitle.textContent=stage.name;stageLabels.get(stage.id).textContent=stage.name;void validateNames();}};nameInput.addEventListener('input',renameStage);nameInput.addEventListener('change',renameStage);detail.append(field('Stage name',nameInput));
      if(stage.kind==='input'){
        const p=stage.outputs.value;detail.append(field('Output type',select('Input type',['text','number','boolean','date','reference'].map(v=>[v,v]),p.type,v=>change(()=>{stage.outputs.value={type:v,...(v==='reference'?{source:Object.keys(manifest.strings)[0]||''}:{})};}))));
        if(p.type==='reference')detail.append(field('String',select('Input String',Object.keys(manifest.strings).map(k=>[k,manifest.strings[k].label||k]),p.source,v=>change(()=>{p.source=v;}))));
      }else if(stage.kind==='selection'){detail.append(field('String',select('Selection String',Object.keys(manifest.strings).map(k=>[k,manifest.strings[k].label||k]),stage.weave.source,v=>change(()=>{stage.weave.source=v;}))));
      }else{
        detail.append(el('p','Stage settings are independent of the original saved Weave.','loom-muted'));detail.append(button('Edit stage settings',()=>chooseStage(stage.id),'quiet','pen-to-square'));
        if(stage.kind==='read'&&!stage.weave.fromThread){const check=el('input');check.type='checkbox';check.checked=own(stage.connections,'collection');check.addEventListener('change',()=>change(()=>{if(check.checked)stage.connections.collection={stage:'',port:''};else delete stage.connections.collection;}));detail.append(field('Connect collection output',check));}
        if(stage.weave.type==='randomiser'){const check=el('input');check.type='checkbox';check.checked=own(stage.connections,'quantity');check.addEventListener('change',()=>change(()=>{if(check.checked)stage.connections.quantity={stage:'',port:''};else delete stage.connections.quantity;}));detail.append(field('Connect draw quantity',check));}
      }
      const d=inspection?.descriptions.get(stage.id);
      if(d){detail.append(el('h3','Inputs'));const keys=new Set([...Object.keys(d.inputs),...Object.keys(stage.connections||{})]);if(!keys.size)detail.append(el('p','No inputs required.','loom-muted'));
        for(const key of keys){const p=d.inputs[key],connection=stage.connections[key],current=connection?.stage?`${connection.stage}.${connection.port}`:'';
          const opts=choicesFor(inspection,stage.id,key).map(c=>[`${c.stage}.${c.port}`,`${chain.stages.find(s=>s.id===c.stage)?.name||c.stage} · ${c.port}`]);if(current&&!opts.some(([v])=>v===current))opts.push([current,`${current} (incompatible or missing)`]);
          const control=select(`Connect ${key}`,[['','Not connected'],...opts],current,v=>change(()=>{if(!v){if(key==='collection'||key==='quantity')stage.connections[key]={stage:'',port:''};else delete stage.connections[key];}else{const [s,port]=v.split('.');stage.connections[key]={stage:s,port};}}));control.name=`chain-connection-${key}`;detail.append(field(`${key} · ${p?typeLabel(p):'obsolete input'}`,control));}
        detail.append(el('h3','Outputs'));for(const [key,p] of Object.entries(d.outputs)){const r=el('div',null,'loom-chain-output');r.append(el('code',key),el('span',typeLabel(p),'loom-muted'));detail.append(r);}
      }else if(inspection?.errors.has(stage.id))detail.append(el('p',inspection.errors.get(stage.id),'loom-chain-error'));
      detail.append(button('Remove stage',async()=>{if(!guard())return;await leaveStage();chain.stages=chain.stages.filter(s=>s.id!==stage.id);selected=chain.stages[0]?.id||'';await render();},'quiet','trash'));nodes.push(detail);
    }
    const validation=el('div',null,'loom-chain-validation');validation.setAttribute('aria-live','polite');nodes.push(validation);
    const footer=el('div',null,'loom-chain-head');const saveButton=button('Save Chain',save,'primary','floppy-disk');footer.append(saveButton,button('Discard Chain',async()=>{if(!guard()||!globalThis.confirm('Discard unsaved Chain changes?'))return;await leaveStage();chain=clone(baseline);selected=chain?.stages[0]?.id||'';await refresh();},'quiet','xmark'),button('Delete Chain',remove,'quiet','trash'));
    const state=el('p','','loom-muted');const previewButton=button('Preview Chain',()=>{if(guard()&&inspection?.graph) return onPreview(clone(chain));},'quiet','eye');nodes.push(footer,state,previewButton);
    function updateValidation(result){const msgs=[];if(result?.problem)msgs.push(el('p',result.problem,'loom-chain-error'));else if(result?.graph)msgs.push(el('p','Connections valid.','loom-muted'));for(const warning of result?.graph?.warnings||[])msgs.push(el('p',warning,'loom-muted'));validation.replaceChildren(...msgs);saveButton.disabled=busy||stageDirty()||!dirty()||!result?.graph;state.textContent=dirty()?'Unsaved Chain':'Saved Chain';previewButton.disabled=busy||previewBusy()||stageDirty()||!result?.graph;onDefinition(chain,!!result?.graph&&!stageDirty());status();}
    function validateNames(){if(!alive||token!==ticket)return;let result={...inspection,graph:null,problem:''};try{assertSavedChains([chain]);if(inspection.errors.size)throw Error([...inspection.errors.values()][0]);result.graph=validateChain([...inspection.descriptions.values()]);}catch(e){result.problem=e.message;}inspection=result;updateValidation(result);}
    updateValidation(inspection);if(stageDirty())nodes.push(el('p','Apply or discard stage settings in the Weave toolbar first.','loom-muted'));
    host.replaceChildren(...nodes);if(busy||stageDirty()||previewBusy())host.querySelectorAll('button,input,select').forEach(n=>n.disabled=true);status();
  }
  return {refresh,render,save,updateWeave,isDirty:()=>busy||dirty(),destroy(){alive=false;ticket++;},getStage:()=>activeStage()};
}
