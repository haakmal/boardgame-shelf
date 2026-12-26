import {chainPath,chainPathAvailable,assertSavedChains,validateChain} from '../core/chains.js?v=04.20.2';
import {describeWeaveStage} from '../../fabric/weaves/chain.js?v=04.20.2';
import {inputControl,inputMode} from '../../fabric/weaves/input-config.js?v=0.6.0-rc.5&patch=04.14.1';
import {parse,stringify} from '../core/yaml.js';
import {el,button,icon} from './dom.js';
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
function field(label,node){const wrap=el('label',null,node.type==='checkbox'?'checkbox-label loom-chain-checkbox':'loom-field');if(node.type==='checkbox')wrap.append(node,el('span',label));else wrap.append(el('span',label),node);return wrap;}
export function mountChainPanel({host,knott,getWeaves,onDirty,notify,canChange,editStage,leaveStage,stageDirty=()=>false,stageEditing=()=>false,onDefinition=()=>{},onPreview=()=>{},previewBusy=()=>false}){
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
    const chainId=chain.id,body=el('div',null,'loom-chain-detail'),name=el('input'),sourceChoices=Object.keys(manifest.strings).map(k=>[k,manifest.strings[k].label||k]);name.value=kind==='input'?'Input':kind==='selection'?'Selection':'';name.name='new-chain-stage-name';
    let type,source,saved,sourceField;const sourceDefault=activeStage()?.weave?.source||sourceChoices[0]?.[0]||'';
    if(kind==='weave'){saved=select('Add saved Weave',[['','Choose a saved Weave…'],...available.map(w=>[w.id,w.name||w.id])],'',()=>{});body.append(field('Saved Weave',saved));}
    else {body.append(field('Stage name',name));if(kind==='input'){type=select('Input type',['text','number','boolean','date','reference'].map(t=>[t,t]),'number',v=>{sourceField.hidden=v!=='reference';});body.append(field('Output type',type));}source=select(kind==='input'?'Input String':'Selection String',sourceChoices,sourceDefault,()=>{});sourceField=field('String',source);sourceField.hidden=kind==='input';body.append(sourceField);}
    const error=el('p','','loom-chain-error');error.setAttribute('role','alert');body.append(error);
    const submit=button('Add stage',async()=>{
      if(!guard()||chain?.id!==chainId||chain.stages.length>=100||dialog?.pending)return;
      const pending=dialog;pending.pending=true;submit.disabled=true;
      let stage;try{if(kind==='weave'){const w=available.find(v=>v.id===saved.value);if(!w)throw Error('Choose a saved Weave.');stage=newWeaveStage(w,chain.stages);if(!await editStage(clone(stage)))return;}
        else {const label=name.value.trim();if(!label)throw Error('Enter a stage name.');const id=slug(kind,chain.stages);if((kind==='selection'||type.value==='reference')&&!sourceChoices.some(([k])=>k===source.value))throw Error('Choose a String.');await leaveStage();stage=kind==='input'?{id,name:label,kind,outputs:{value:{type:type.value,...(type.value==='reference'?{source:source.value}:{})}},connections:{}}:{id,name:label,kind,weave:{type:'selection',source:source.value},connections:{collection:{stage:'',port:''}}};}
        if(!alive||dialog!==pending||chain?.id!==chainId)return;chain.stages.push(stage);selected=stage.id;dismiss({restore:false,force:true});await render();Array.from(host.querySelectorAll('.loom-chain-configure')).find(b=>b.getAttribute('aria-label')===`Configure ${stage.name}`)?.focus({preventScroll:true});
      }catch(e){error.textContent=e.message;}finally{pending.pending=false;submit.disabled=false;}
    },'primary','plus');
    openDialog(kind==='weave'?'Add saved Weave':kind==='selection'?'Add selection':'Add input',body,[submit],trigger,'add');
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
  async function chooseStage(id){if(!guard())return;const stage=chain.stages.find(s=>s.id===id);if(!stage)return;if(['input','selection'].includes(stage.kind))await leaveStage();else if(!await editStage(clone(stage)))return;selected=id;configuring=['input','selection'].includes(stage.kind);await render();}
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
      const row=el('div',null,'loom-chain-row');const line=el('div',null,'loom-chain-row-line');line.append(el('span',String(index+1).padStart(2,'0'),'loom-chain-index'));const chooseButton=button('',()=>chooseStage(stage.id),'loom-chain-stage');const stageLabel=el('span',stage.name);stageLabels.set(stage.id,stageLabel);chooseButton.append(stageLabel);chooseButton.setAttribute('aria-pressed',String(selected===stage.id));chooseButton.append(el('small',stage.kind==='input'?'Input':stage.kind==='action'?'Action':stage.kind==='selection'?'Selection':stage.weave.type==='counter'?'Counter':stage.weave.type==='randomiser'?'Randomiser':'Filtered list','loom-muted'));line.append(chooseButton);
      const configure=button('',async()=>{if(!guard())return;if(selected!==stage.id)await chooseStage(stage.id);if(selected===stage.id){configuring=true;await render();}},'quiet loom-chain-icon loom-chain-configure','gear');configure.title=`Configure ${stage.name}`;configure.setAttribute('aria-label',configure.title);configureButtons.set(stage.id,configure);line.append(configure);const menu=el('details',null,'menu loom-chain-menu'),trigger=el('summary',null,'button loom-chain-menu-trigger'),options=el('div',null,'menu-popover');trigger.append(icon('ellipsis'));trigger.title=`Stage actions: ${stage.name}`;trigger.setAttribute('aria-label',trigger.title);menu.append(trigger,options);line.append(menu);row.append(line);
      for(const [delta,label,glyph] of [[-1,'Move up','arrow-up'],[1,'Move down','arrow-down']]){const b=button(label,()=>{menu.open=false;if(index+delta<0||index+delta>=chain.stages.length)return;return change(()=>{const [s]=chain.stages.splice(index,1);chain.stages.splice(index+delta,0,s);});}, 'quiet',glyph);b.title=`${label}: ${stage.name}`;b.setAttribute('aria-label',b.title);b.disabled=index+delta<0||index+delta>=chain.stages.length;options.append(b);}list.append(row);
    }
    const available=getWeaves().filter(w=>stageKind(w));
    const addInput=button('Add input',()=>(additions.open=false,addStage('input',manifest,available,addTrigger)),'quiet','plus');
    const addSelection=button('Add selection',()=>(additions.open=false,addStage('selection',manifest,available,addTrigger)),'quiet','plus');
    const addWeave=button('Add saved Weave',()=>(additions.open=false,addStage('weave',manifest,available,addTrigger)),'quiet','plus');
    addSelection.disabled=!Object.keys(manifest.strings).length;addWeave.disabled=!available.length;
    const additions=el('details',null,'menu loom-chain-additions');const addTrigger=el('summary','Add stage','button');addTrigger.prepend(icon('plus'));addTrigger.setAttribute('aria-label','Add stage menu');const addOptions=el('div',null,'menu-popover');addOptions.append(addInput,addSelection,addWeave);additions.append(addTrigger,addOptions);nodes.push(additions,list);
    const stage=activeStage();let stageDetail=null;const configureButton=stage?configureButtons.get(stage.id):null;
    if(stage&&configuring){const detail=el('section',null,'loom-chain-detail');const detailTitle=el('h3',stage.name);detail.append(detailTitle);
      const nameInput=el('input');nameInput.value=stage.name;nameInput.name='chain-stage-name';const renameStage=()=>{if(guard()){stage.name=nameInput.value.trim();detailTitle.textContent=stage.name;stageLabels.get(stage.id).textContent=stage.name;if(configureButton){configureButton.title=`Configure ${stage.name}`;configureButton.setAttribute('aria-label',configureButton.title);}void validateNames();}};nameInput.addEventListener('input',renameStage);nameInput.addEventListener('change',renameStage);detail.append(field('Stage name',nameInput));
      if(stage.kind==='input'){
        const p=stage.outputs.value;detail.append(field('Output type',select('Input type',['text','number','boolean','date','reference'].map(v=>[v,v]),p.type,v=>change(()=>{stage.outputs.value={type:v,...(v==='reference'?{source:Object.keys(manifest.strings)[0]||''}:{})};}))));
        if(p.type==='reference')detail.append(field('String',select('Input String',Object.keys(manifest.strings).map(k=>[k,manifest.strings[k].label||k]),p.source,v=>change(()=>{p.source=v;}))));
      }else if(stage.kind==='selection'){detail.append(field('String',select('Selection String',Object.keys(manifest.strings).map(k=>[k,manifest.strings[k].label||k]),stage.weave.source,v=>change(()=>{stage.weave.source=v;}))));
      }else{
        detail.append(el('p','Stage settings are independent of the original saved Weave.','loom-muted'));detail.append(button('Edit stage settings',()=>{dismiss({restore:false});return chooseStage(stage.id);},'quiet','pen-to-square'));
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
    const state=el('p','','loom-muted');const previewButton=button('Preview Chain',()=>{if(guard()&&inspection?.graph) return onPreview(clone(chain));},'quiet','eye');nodes.push(footer,state,previewButton);
    if(baseline){const embed=el('details',null,'loom-chain-embed');embed.append(el('summary','Embed Chain'));const markup=el('textarea');markup.readOnly=true;markup.rows=3;markup.value=`<section data-knott-chain="${baseline.id}"></section>`;markup.setAttribute('aria-label','Chain embed HTML');embed.append(markup,el('p','Use on a page with Fabric’s Weave embed module and stylesheet. Publish the saved Chain first.','loom-muted'),button('Copy embed',async()=>{try{await navigator.clipboard.writeText(markup.value);notify('Chain embed copied.','success');}catch{markup.focus();markup.select();}},'quiet','copy'));const ids=el('textarea');ids.readOnly=true;ids.rows=Math.min(8,baseline.stages.length+1);ids.setAttribute('aria-label','Headless stage IDs');ids.value=baseline.stages.map(s=>`${s.name}: ${s.id}`).join('\n');embed.append(el('h3','Headless integration'),el('p','For theme-defined controls, use these stable stage IDs with the saved Chain session API.','loom-muted'),ids);nodes.push(embed);}

    function updateValidation(result){const msgs=[];if(result?.problem)msgs.push(el('p',result.problem,'loom-chain-error'));else if(result?.graph)msgs.push(el('p','Connections valid.','loom-muted'));for(const warning of result?.graph?.warnings||[])msgs.push(el('p',warning,'loom-muted'));validation.replaceChildren(...msgs);saveButton.disabled=busy||stageDirty()||!dirty()||!result?.graph;state.textContent=dirty()?'Unsaved Chain':'Saved Chain';previewButton.disabled=busy||previewBusy()||stageDirty()||!result?.graph;onDefinition(chain,!!result?.graph&&!stageDirty());status();}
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
