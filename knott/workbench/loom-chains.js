import {groupedOptions,weaveOptions,weaveKind} from './authoring-choices.js?v=1.2.1';
import {chainPath,chainPathAvailable,assertSavedChains,validateChain} from '../core/chains.js?v=1.5.0-alpha.4';
import {describeWeaveStage} from '../../fabric/weaves/chain.js?v=1.5.0-alpha.4';
import {inputControl,inputMode} from '../../fabric/weaves/input-config.js?v=0.6.0-rc.5&patch=1.5.0-alpha.2';
import {parse,stringify} from '../core/yaml.js';
import {el,button,icon} from './dom.js';
import {watcherEvents,watcherValueFields} from '../core/watcher-config.js?v=1.5.0-alpha.4';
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
  return {descriptions,errors,graph,problem,schemas};
}
export function choicesFor(inspection,stageId,port){const p=inspection.descriptions.get(stageId)?.inputs[port];if(!p)return [];return [...inspection.descriptions.values()].filter(s=>s.id!==stageId).flatMap(s=>Object.entries(s.outputs).filter(([,o])=>o.type===p.type&&o.source===p.source).map(([key])=>({stage:s.id,port:key})));}
export async function saveChain(knott,chain,baseline){const {problem}=await inspectChain(knott,chain);if(problem)throw Error(problem);const {raw,items}=await loadChains(knott,{fresh:true});const existing=items.find(c=>c.id===chain.id);if(json(existing??null)!==json(baseline??null))throw Error('This Chain changed elsewhere. Your form is retained. Reopen it before saving.');const next=clone(items),index=next.findIndex(c=>c.id===chain.id);if(index<0)next.push(clone(chain));else next[index]=clone(chain);await knott.stageFile(chainPath,stringify(next),{expected:raw});return next;}
const typeLabel=p=>p.source?`${p.type} · ${p.source}`:p.type;
function choice(value,label){const o=el('option',label);o.value=value;return o;}
function select(label,values,value,change){const node=el('select');node.setAttribute('aria-label',label);node.append(...values.map(([v,l])=>choice(v,l)));node.value=value;node.addEventListener('change',()=>change(node.value));return node;}
function field(label,node){const wrap=el('label',null,node.type==='checkbox'?'checkbox-label loom-chain-checkbox':'loom-field');if(node.type==='checkbox')wrap.append(node,el('span',label));else wrap.append(el('span',label),node);return wrap;}
export function mountChainPanel({host,knott,getWeaves,onDirty,notify,canChange,editStage,leaveStage,stageDirty=()=>false,stageEditing=()=>false,onDefinition=()=>{},previewBusy=()=>false}){
  let items=[],chain=null,baseline=null,selected='',busy=false,loaded=false,loadError='',ticket=0,alive=true,dialog=null,configuring=false,adding=false;
  function dismiss({restore=true,force=false}={}){if(dialog?.pending&&!force)return;const current=dialog;dialog=null;adding=false;configuring=false;if(current){current.node.close();current.node.remove();if(restore)current.trigger?.focus({preventScroll:true});}}
  function openDialog(title,body,actions,trigger,kind){
    const n=el('dialog',null,'project-dialog chain-stage-dialog');n.setAttribute('aria-label',title);const head=el('div',null,'inspector-head'),foot=el('div',null,'inspector-foot');
    head.append(el('h2',title),button(kind==='add'?'Cancel':'Done',()=>dismiss(),'quiet'));foot.append(...actions);body.className+=' detail chain-stage-dialog-body';n.append(head,body,foot);n.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
    n.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();e.stopPropagation();}});
    const r=host.getBoundingClientRect?.();if(r?.width>0&&r.height>0){const inset=8;n.style.setProperty('--chain-dialog-left',`${Math.max(0,r.left)+inset}px`);n.style.setProperty('--chain-dialog-width',`${Math.max(1,r.width-2*inset)}px`);n.style.setProperty('--chain-dialog-top',`${Math.max(0,r.top)+inset}px`);n.style.setProperty('--chain-dialog-height',`${Math.max(1,r.height-2*inset)}px`);}
    host.append(n);dialog={node:n,trigger,kind};adding=kind==='add';configuring=kind==='configure';n.showModal();body.querySelector('input,select,button')?.focus();return n;
  }
  function addStage(kind,manifest,available,trigger){
    if(!guard()||chain.stages.length>=100||dialog)return;
    const chainId=chain.id,body=el('div',null,'loom-chain-detail'),name=el('input'),sourceChoices=Object.keys(manifest.strings).map(k=>[k,manifest.strings[k].label||k]);name.value=kind==='input'?'Input':kind==='selection'?'Selection':kind==='watcher'?'Watcher':'';name.name='new-chain-stage-name';
    let type,source,saved,sourceField;const sourceDefault=activeStage()?.weave?.source||sourceChoices[0]?.[0]||'';
    if(kind==='weave'){saved=select('Add saved Weave',[['','Choose a saved Weave…']],'',()=>{});groupedOptions(saved,weaveOptions(available));saved.value='';body.append(field('Saved Weave',saved));}
    else {body.append(field('Stage name',name));if(kind==='input'){type=select('Input type',['text','number','boolean','date','reference'].map(t=>[t,t]),'number',v=>{sourceField.hidden=v!=='reference';});body.append(field('Output type',type));}source=select(kind==='input'?'Input String':kind==='watcher'?'Watch String':'Selection String',sourceChoices,sourceDefault,()=>{});sourceField=field('String',source);sourceField.hidden=kind==='input';body.append(sourceField);}
    const error=el('p','','loom-chain-error');error.setAttribute('role','alert');body.append(error);
    const submit=button('Add stage',async()=>{
      if(!guard()||chain?.id!==chainId||chain.stages.length>=100||dialog?.pending)return;
      const pending=dialog;pending.pending=true;submit.disabled=true;
      let stage;try{if(kind==='weave'){const w=available.find(v=>v.id===saved.value);if(!w)throw Error('Choose a saved Weave.');stage=newWeaveStage(w,chain.stages);}
        else {const label=name.value.trim();if(!label)throw Error('Enter a stage name.');const id=slug(kind,chain.stages);if((kind==='selection'||kind==='watcher'||type?.value==='reference')&&!sourceChoices.some(([k])=>k===source.value))throw Error('Choose a String.');await leaveStage();stage=kind==='input'?{id,name:label,kind,outputs:{value:{type:type.value,...(type.value==='reference'?{source:source.value}:{})}},connections:{}}:kind==='watcher'?{id,name:label,kind,weave:{type:'watcher',source:source.value,event:'created'},connections:{}}:{id,name:label,kind,weave:{type:'selection',source:source.value},connections:{collection:{stage:'',port:''}}};}
        if(!alive||dialog!==pending||chain?.id!==chainId)return;if(kind==='watcher')chain.stages.unshift(stage);else chain.stages.push(stage);selected=stage.id;dismiss({restore:false,force:true});await render();Array.from(host.querySelectorAll('.loom-chain-configure')).find(b=>b.getAttribute('aria-label')===`Configure ${stage.name}`)?.focus({preventScroll:true});
      }catch(e){error.textContent=e.message;}finally{pending.pending=false;submit.disabled=false;}
    },'primary','plus');
    openDialog(kind==='weave'?'Add saved Weave':kind==='selection'?'Add selection':kind==='watcher'?'Add Watcher':'Add input',body,[submit],trigger,'add');
  }
  const dirty=()=>chain!==null&&json(chain)!==json(baseline);
  const status=()=>onDirty();
  const activeStage=()=>chain?.stages.find(s=>s.id===selected);
  function guard(){if(stageDirty()){notify('Apply or discard the unfinished stage settings first.','error');return false;}return !busy&&!previewBusy()&&canChange();}
  const fail=e=>notify(e.message,'error');
  async function refresh(){if(!alive||busy)return;try{const data=await loadChains(knott);if(!alive)return;items=data.items;loaded=true;loadError='';if(!dirty()&&!stageEditing()){const current=chain&&items.find(c=>c.id===chain.id);chain=clone(current||items[0]||null);baseline=clone(chain);if(!chain?.stages.some(s=>s.id===selected))selected=chain?.stages[0]?.id||'';}}catch(e){loadError=e.message;loaded=false;}await render();}
  async function choose(id){if(!guard()||dirty()&&!globalThis.confirm('Discard unsaved Chain changes?'))return render();await leaveStage();chain=clone(items.find(c=>c.id===id)||null);baseline=clone(chain);selected=chain?.stages[0]?.id||'';await render();}
  async function create(){if(!guard()||dirty()&&!globalThis.confirm('Discard unsaved Chain changes?'))return;await leaveStage();chain={id:slug('chain',items),name:'New Chain',stages:[]};baseline=null;selected='';await render();}
  async function change(fn){if(!guard())return;fn();await render();}
  async function chooseStage(id){if(!guard()||!chain.stages.some(s=>s.id===id))return;selected=id;configuring=true;await render();}
  async function openWeave(id){if(!guard())return;const stage=chain.stages.find(s=>s.id===id);if(!stage||!['read','action'].includes(stage.kind)||!await editStage(clone(stage)))return;selected=id;configuring=false;await render();}
  async function save(){if(!chain||!guard()||!dirty())return false;busy=true;await render();try{items=await saveChain(knott,chain,baseline);baseline=clone(chain);notify('Chain draft saved.','success');return true;}catch(e){fail(e);return false;}finally{busy=false;await render();}}
  async function remove(){if(!chain||!guard()||!globalThis.confirm(`Delete “${chain.name}”?`))return;busy=true;await render();try{const {raw,items:latest}=await loadChains(knott,{fresh:true});if(json(latest.find(c=>c.id===chain.id)??null)!==json(baseline))throw Error('This Chain changed elsewhere. Reopen it before deleting.');if(baseline)await knott.stageFile(chainPath,stringify(latest.filter(c=>c.id!==chain.id)),{expected:raw});await leaveStage();items=latest.filter(c=>c.id!==chain.id);chain=clone(items[0]||null);baseline=clone(chain);selected=chain?.stages[0]?.id||'';notify('Chain removed.','success');}catch(e){fail(e);}finally{busy=false;await render();}}
  async function updateWeave(id,weave){const stage=chain?.stages.find(s=>s.id===id);if(!stage)throw Error('This Chain stage is no longer available.');const kind=stageKind(weave);if(!kind)throw Error('Choose a supported Chain stage type.');stage.kind=kind;stage.weave=clone(weave);delete stage.weave.id;await render();}
  async function render(){if(adding)return;const token=++ticket;if(!alive)return;let inspection=null,manifest={strings:{}};if(chain&&loaded){try{manifest=await knott.config();inspection=await inspectChain(knott,chain);}catch(e){inspection={descriptions:new Map(),errors:new Map(),problem:e.message};}}if(!alive||token!==ticket)return;
    onDefinition(chain,!!inspection?.graph&&!stageDirty());
    const nodes=[],stageLabels=new Map(),configureButtons=new Map();const header=el('div',null,'loom-chain-head');header.append(el('h2','Chains'),button('New Chain',create,'quiet','plus'));nodes.push(header);
    if(loadError){nodes.push(el('p',loadError,'loom-chain-error'),button('Retry',refresh));host.replaceChildren(...nodes);status();return;}
    if(!loaded){nodes.push(el('p','Loading Chains…','loom-muted'));host.replaceChildren(...nodes);return;}
    const chooser=select('Chain',[['','Choose a Chain…'],...items.map(c=>[c.id,c.name]),...(chain&&!items.some(c=>c.id===chain.id)?[[chain.id,chain.name]]:[])],chain?.id||'',choose);chooser.id='loom-chain-select';nodes.push(field('Chain',chooser));
    if(!chain){nodes.push(el('p','Create a Chain to connect Inputs and saved Weaves.','loom-muted'));host.replaceChildren(...nodes);status();return;}
    const title=el('input');title.value=chain.name;title.name='chain-name';const renameChain=()=>{if(guard()){chain.name=title.value.trim();const o=[...chooser.querySelectorAll('option')].find(o=>o.value===chain.id);if(o)o.textContent=chain.name||'Untitled Chain';void validateNames();}};title.addEventListener('input',renameChain);title.addEventListener('change',renameChain);nodes.push(field('Chain name',title));
    const list=el('div',null,'loom-chain-stages');list.setAttribute('aria-label','Chain stages');
    for(const [index,stage] of chain.stages.entries()){
      const row=el('div',null,'loom-chain-row');const line=el('div',null,'loom-chain-row-line');line.append(el('span',String(index+1).padStart(2,'0'),'loom-chain-index'));const chooseButton=button('',()=>chooseStage(stage.id),'loom-chain-stage');chooseButton.className+=' loom-chain-configure';chooseButton.title=`Configure ${stage.name}`;chooseButton.setAttribute('aria-label',chooseButton.title);configureButtons.set(stage.id,chooseButton);const stageLabel=el('span',stage.name);stageLabels.set(stage.id,stageLabel);chooseButton.append(icon(stage.kind==='input'?'input':stage.kind==='selection'?'list-checks':stage.kind==='watcher'?'eye':weaveKind(stage.weave?.type).icon),stageLabel);chooseButton.setAttribute('aria-pressed',String(selected===stage.id));chooseButton.append(el('small',stage.kind==='input'?'Input':stage.kind==='action'?'Action':stage.kind==='selection'?'Selection':stage.kind==='watcher'?'Watcher':stage.weave.type==='counter'?'Counter':stage.weave.type==='randomiser'?'Randomiser':'Filtered list','loom-muted'));line.append(chooseButton);
      const actions=el('div',null,'loom-chain-actions');
      if(['read','action'].includes(stage.kind)){const open=button('',()=>openWeave(stage.id),'quiet icon-button loom-chain-icon','square-arrow-right-enter');open.title=`Open Weave: ${stage.name}`;open.setAttribute('aria-label',open.title);actions.append(open);}
      for(const [delta,label,glyph] of [[-1,'Move up','arrow-up'],[1,'Move down','arrow-down']]){const b=button('',async()=>{if(index+delta<0||index+delta>=chain.stages.length||!guard())return;await change(()=>{const [s]=chain.stages.splice(index,1);chain.stages.splice(index+delta,0,s);});const controls=Array.from(host.querySelectorAll('button'));(controls.find(n=>n.getAttribute('aria-label')===b.title&&!n.disabled)||controls.find(n=>n.getAttribute('aria-label')===`Configure ${stage.name}`))?.focus();},'quiet icon-button loom-chain-icon',glyph);b.title=`${label}: ${stage.name}`;b.setAttribute('aria-label',b.title);b.disabled=index+delta<0||index+delta>=chain.stages.length||stage.kind==='watcher'||chain.stages[index+delta]?.kind==='watcher';actions.append(b);}
      line.append(actions);row.append(line);list.append(row);
    }
    const watching=chain.stages.some(s=>s.kind==='watcher');const available=getWeaves().filter(w=>stageKind(w)&&(!watching||stageKind(w)==='action'||(['filter','counter'].includes(w.type)&&!w.fromThread)));
    const addInput=button('Add input',()=>(additions.open=false,addStage('input',manifest,available,addTrigger)),'quiet','input');
    const addWatcher=button('Add Watcher',()=>(additions.open=false,addStage('watcher',manifest,available,addTrigger)),'quiet','eye');
    addWatcher.disabled=!Object.keys(manifest.strings).length||chain.stages.some(s=>s.kind==='watcher'||s.kind==='input'||s.kind==='selection');
    const addSelection=button('Add selection',()=>(additions.open=false,addStage('selection',manifest,available,addTrigger)),'quiet','list-checks');
    const addWeave=button('Add saved Weave',()=>(additions.open=false,addStage('weave',manifest,available,addTrigger)),'quiet','grid-lines');
    addInput.disabled=watching;addSelection.disabled=watching||!Object.keys(manifest.strings).length;addWeave.disabled=!available.length;
    const additions=el('details',null,'menu loom-chain-additions');const addTrigger=el('summary','Add stage','button');addTrigger.prepend(icon('plus'));addTrigger.setAttribute('aria-label','Add stage menu');const addOptions=el('div',null,'menu-popover');addOptions.append(addInput,addWatcher,addSelection,addWeave);additions.append(addTrigger,addOptions);nodes.push(additions,list);
    const stage=activeStage();let stageDetail=null;const configureButton=stage?configureButtons.get(stage.id):null;
    if(stage&&configuring){const detail=el('section',null,'loom-chain-detail');const detailTitle=el('h3',stage.name);detail.append(detailTitle);
      const nameInput=el('input');nameInput.value=stage.name;nameInput.name='chain-stage-name';const renameStage=()=>{if(guard()){stage.name=nameInput.value.trim();detailTitle.textContent=stage.name;stageLabels.get(stage.id).textContent=stage.name;if(configureButton){configureButton.title=`Configure ${stage.name}`;configureButton.setAttribute('aria-label',configureButton.title);}void validateNames();}};nameInput.addEventListener('input',renameStage);nameInput.addEventListener('change',renameStage);detail.append(field('Stage name',nameInput));
      if(stage.kind==='input'){
        const p=stage.outputs.value;detail.append(field('Output type',select('Input type',['text','number','boolean','date','reference'].map(v=>[v,v]),p.type,v=>change(()=>{stage.outputs.value={type:v,...(v==='reference'?{source:Object.keys(manifest.strings)[0]||''}:{})};}))));
        if(p.type==='reference')detail.append(field('String',select('Input String',Object.keys(manifest.strings).map(k=>[k,manifest.strings[k].label||k]),p.source,v=>change(()=>{p.source=v;}))));
      }else if(stage.kind==='watcher'){
        const w=stage.weave,schema=inspection?.schemas?.get(w.source),fields=(schema?.fields||[]).filter(f=>f.type!=='relation');
        detail.append(field('String',select('Watch String',Object.keys(manifest.strings).map(k=>[k,manifest.strings[k].label||k]),w.source,v=>change(()=>{w.source=v;delete w.changedField;delete w.valueField;delete w.filters;}))));
        detail.append(field('Event',select('Watch event',watcherEvents.map(v=>[v,`Knot ${v}`]),w.event,v=>change(()=>{w.event=v;delete w.changedField;}))));
        if(w.event==='updated')detail.append(field('Changed Field',select('Changed Field',[['','Any Field'],...fields.map(f=>[f.name,f.label||f.name])],w.changedField||'',v=>change(()=>{if(v)w.changedField=v;else delete w.changedField;}))));
        detail.append(field('Output value',select('Output value',[['','No additional value'],...watcherValueFields(schema).map(f=>[f.name,f.label||f.name])],w.valueField||'',v=>change(()=>{if(v)w.valueField=v;else delete w.valueField;}))));
        detail.append(el('h3','Condition'));
        const rules=w.filters||[],rule=rules[0],eligible=watcherValueFields(schema),f=eligible.find(f=>f.name===rule?.field);
        const defaultValue=f=>f.type==='number'?0:f.type==='boolean'?true:f.type==='date'?'2000-01-01':f.type==='select'?(f.options?.[0]??''):'';
        if(rules.length>1)detail.append(el('p','Multiple stored conditions are retained. Edit through Chain source tooling.','loom-muted'));
        else {
          detail.append(field('Condition Field',select('Condition Field',[['','No condition'],...eligible.map(f=>[f.name,f.label||f.name])],rule?.field||'',v=>change(()=>{const next=eligible.find(f=>f.name===v);if(next)w.filters=[{field:v,operator:'filled'}];else delete w.filters;}))));
          if(f){const ops=[['filled','Has a value'],['empty','Is empty'],['eq','Is'],['neq','Is not'],...(['number','date'].includes(f.type)?[['gt','Greater than'],['gte','At least'],['lt','Less than'],['lte','At most']]:[])];
            detail.append(field('Comparison',select('Comparison',ops,rule.operator,v=>change(()=>{rule.operator=v;if(['empty','filled'].includes(v))delete rule.value;else if(!own(rule,'value'))rule.value=defaultValue(f);}))));
            if(!['empty','filled'].includes(rule.operator)){
              if(f.type==='boolean')detail.append(field('Value',select('Condition value',[['true','Yes'],['false','No']],String(rule.value),v=>change(()=>{rule.value=v==='true';}))));
              else{const value=el('input');value.type=f.type==='number'?'number':f.type==='date'?'date':'text';if(f.type==='number')value.step='any';value.value=rule.value??'';value.setAttribute('aria-label','Condition value');value.addEventListener('change',()=>change(()=>{rule.value=f.type==='number'&&value.value.trim()!==''?Number(value.value):value.value;}));detail.append(field('Value',value));}
            }
          }
        }
        detail.append(el('p','Conditions use the resulting record (previous record for removal). Enable explicitly in the active application.','loom-muted'));
      }else if(stage.kind==='selection'){detail.append(field('String',select('Selection String',Object.keys(manifest.strings).map(k=>[k,manifest.strings[k].label||k]),stage.weave.source,v=>change(()=>{stage.weave.source=v;}))));
      }else{
        detail.append(el('p','Stage settings are independent of the original saved Weave.','loom-muted'));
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
      detail.append(button('Remove stage',async()=>{if(!guard())return;dismiss({restore:false});await leaveStage();chain.stages=chain.stages.filter(s=>s.id!==stage.id);selected=chain.stages[0]?.id||'';await render();},'quiet','trash'));stageDetail=detail;
    }
    const validation=el('div',null,'loom-chain-validation');validation.setAttribute('aria-live','polite');nodes.push(validation);
    const footer=el('div',null,'loom-chain-head');const saveButton=button('Save Chain',save,'primary','floppy-disk');footer.append(saveButton,button('Discard Chain',async()=>{if(!guard()||!globalThis.confirm('Discard unsaved Chain changes?'))return;await leaveStage();chain=clone(baseline);selected=chain?.stages[0]?.id||'';await refresh();},'quiet','xmark'),button('Delete Chain',remove,'quiet','trash'));
    const state=el('p','','loom-muted');nodes.push(footer,state);
    if(baseline){const embed=el('details',null,'loom-chain-embed');embed.append(el('summary','Embed Chain'));const markup=el('textarea');markup.readOnly=true;markup.rows=3;markup.value=`<section data-knott-chain="${baseline.id}"></section>`;markup.setAttribute('aria-label','Chain embed HTML');embed.append(markup,el('p','Use on a page with Fabric’s Weave embed module and stylesheet. Publish the saved Chain first.','loom-muted'),button('Copy embed',async()=>{try{await navigator.clipboard.writeText(markup.value);notify('Chain embed copied.','success');}catch{markup.focus();markup.select();}},'quiet','copy'));const ids=el('textarea');ids.readOnly=true;ids.rows=Math.min(8,baseline.stages.length+1);ids.setAttribute('aria-label','Headless stage IDs');ids.value=baseline.stages.map(s=>`${s.name}: ${s.id}`).join('\n');embed.append(el('h3','Headless integration'),el('p','For theme-defined controls, use these stable stage IDs with the saved Chain session API.','loom-muted'),ids);nodes.push(embed);}

    function updateValidation(result){const msgs=[];if(result?.problem)msgs.push(el('p',result.problem,'loom-chain-error'));else if(result?.graph)msgs.push(el('p','Connections valid.','loom-muted'));for(const warning of result?.graph?.warnings||[])msgs.push(el('p',warning,'loom-muted'));validation.replaceChildren(...msgs);saveButton.disabled=busy||stageDirty()||!dirty()||!result?.graph;state.textContent=dirty()?'Unsaved Chain':'Saved Chain';onDefinition(chain,!!result?.graph&&!stageDirty());status();}
    function validateNames(){if(!alive||token!==ticket)return;let result={...inspection,graph:null,problem:''};try{assertSavedChains([chain]);if(inspection.errors.size)throw Error([...inspection.errors.values()][0]);result.graph=validateChain([...inspection.descriptions.values()]);}catch(e){result.problem=e.message;}inspection=result;updateValidation(result);}
    updateValidation(inspection);if(stageDirty())nodes.push(el('p','Apply or discard stage settings in the Weave toolbar first.','loom-muted'));
    const scroll=host.scrollTop;const old=dialog,focus=old?.node.ownerDocument?.activeElement,focusKey=focus?.getAttribute?.('aria-label')||focus?.name;
    if(old){old.node.close();old.node.remove();dialog=null;}
    host.replaceChildren(...nodes);if(Number.isFinite(scroll))host.scrollTop=scroll;
    if(stageDetail&&configuring&&!busy&&!stageDirty()&&!previewBusy()){
      const opened=openDialog(`Configure ${stage.name}`,stageDetail,[],configureButton,'configure');
      if(focusKey)Array.from(opened.querySelectorAll('input,select,button')).find(n=>n.getAttribute('aria-label')===focusKey||n.name===focusKey)?.focus();
    }else configuring=false;
    if(busy||stageDirty()||previewBusy())host.querySelectorAll('button,input,select').forEach(n=>n.disabled=true);status();
  }
  return {refresh,render,save,updateWeave,isDirty:()=>busy||dirty(),destroy(){alive=false;ticket++;dismiss({restore:false,force:true});},getStage:()=>activeStage()};
}
