import {weaveOptions,groupedOptions,weaveKind} from './authoring-choices.js?v=1.2.1';
import {chainPath,chainPathAvailable,assertSavedChains} from '../core/chains.js?v=1.5.0-alpha.4';
import {parse} from '../core/yaml.js';
import {el, button, icon} from './dom.js';
import {formField,toggle} from './forms.js';
import {loadWeaves} from '../../fabric/weaves/runtime.js?v=0.6.0-rc.5&patch=1.5.0-alpha.3';
import {loadThemeContext, resolveThemeContext, mergeThemeSettings, roleSource, compatibleRoleFields} from '../core/theme-contract.js?v=1.5.0-alpha.2';
import {THEME_CHROME_OPTIONS} from '../core/theme-chrome.js?v=1.5.0-alpha.2';

const own=(o,k)=>Object.hasOwn(o,k);
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)?a.length===b.length&&a.every((v,i)=>v===b[i]):Object.is(a,b);
/** Pending controls are owned by the Settings workspace, not persisted until Save. */
export function mountThemeConfiguration({host,knott,manifest,isCurrent,onChange,onError}) {
  const pending={}, contexts=new Map(); let selected='', request=0, roleRequest=0, roleHost;
  let savedWeaves=[], weaveError='', savedChains=[], chainError='', section='appearance';
  const buckets=new Map();
  const chainTarget=def=>def.chainActionSourceSetting||(def.key==='play_chain'&&def.legacy==='playChain'?'plays':null);
  const isChain=def=>def.type==='chain'||!!chainTarget(def);
  const groupFor=def=>def.group||(def.type==='string'?'content':def.type==='thread'||def.weaveType||isChain(def)||def.legacy?.startsWith('weaves.')?'connections':'advanced');
  function showSection(value){section=value;for(const [key,node] of buckets)node.hidden=key!==section;}
  function groupHost(key){
    if(!buckets.has(key)){const node=el('section',null,'settings-form-section');node.dataset.settingsSection=key;node.hidden=key!==section;buckets.set(key,node);host.append(node);}
    return buckets.get(key);
  }
  function subgroup(parent,label){const node=el('div',null,'settings-field-group');node.append(el('h3',label));parent.append(node);return node;}
  function chainOptions(def,context){const target=chainTarget(def);return savedChains.filter(c=>!target||(!c.stages.some(s=>s.kind==='watcher')&&c.stages.filter(s=>s.kind==='action').length===1&&c.stages.some(s=>s.kind==='action'&&s.weave.source===context.settings[target]))).map(c=>({value:c.id,label:c.name||c.id}));}
  const changed=()=>onChange();
  function overrides(id) { return mergeThemeSettings(manifest.fabric?.themeSettings||{},pending)[id]||{}; }
  function set(id,group,key,value) {
    const baseline=manifest.fabric?.themeSettings?.[id]?.[group]||{};
    const entry=pending[id]||={}, values=entry[group]||{};
    const inherited=group==='regions'?[]:contexts.get(id)?.[group]?.[key];
    if((!own(baseline,key)&&(value===null||same(value,inherited)))||(own(baseline,key)&&same(value,baseline[key])))delete values[key];else values[key]=value;
    if(Object.keys(values).length)entry[group]=values;else delete entry[group];
    if(Object.keys(entry).length)pending[id]=entry;else delete pending[id];changed();
  }
  function setChrome(id,key,property,value) {
    const saved=manifest.fabric?.themeSettings?.[id]?.chrome?.[key]||{}, entry=pending[id]||{}, group=entry.chrome||{}, values={...group[key]};
    const inherited=property==='visible'?true:null, hasSaved=own(saved,property);
    if((hasSaved&&Object.is(value,saved[property]))||(!hasSaved&&Object.is(value,inherited)))delete values[property];
    else if(Object.is(value,inherited))values[property]=null;
    else values[property]=value;
    if(Object.keys(values).length)group[key]=values;else delete group[key];
    if(Object.keys(group).length)entry.chrome=group;else delete entry.chrome;
    if(Object.keys(entry).length)pending[id]=entry;else delete pending[id];changed();
  }
  function renderChrome(id,base) {
    const definitions=base?.contract&&Object.hasOwn(base.contract,'chrome')?base.contract.chrome:THEME_CHROME_OPTIONS;
    const body=subgroup(groupHost('appearance'),'Site identity and links');
    body.append(el('p','These controls apply to matching elements marked by the selected theme. Unmarked elements remain under the theme’s HTML and CSS.','field-hint'));
    if(!definitions.length)body.append(el('p','This theme has no declared site identity or core links. Add chrome markers and declarations to expose controls here.','field-hint'));
    for(const raw of definitions){
      const def={...(THEME_CHROME_OPTIONS.find(item=>item.id===raw.id)||{}),...raw};
      const row=el('div',null,'theme-chrome-item'),current=()=>overrides(id).chrome?.[def.id]||{};
      const head=el('div',null,'theme-chrome-item-head');let reset;
      function updateReset(){if(reset)reset.hidden=!own(current(),'label')&&!own(current(),'visible');}
      const visibility=toggle(def.kind==='identity'?'Show site name':`Show ${def.label.toLowerCase().replace(/\s+link$/i,'')} link`,current().visible!==false,value=>{setChrome(id,def.id,'visible',value?true:false);updateReset();});
      const visibilityInput=visibility.querySelector('input');if(visibilityInput)visibilityInput.name=`theme-chrome-${def.id}-visible`;
      head.append(visibility);
      const control=formField(def.kind==='identity'?'Site name':'Link label',current().label||'',value=>{setChrome(id,def.id,'label',value.trim()?value.trim():null);updateReset();},{hint:def.description});
      control.input.placeholder=def.defaultLabel;control.input.name=`theme-chrome-${def.id}-label`;
      reset=button('Use theme value',()=>{setChrome(id,def.id,'visible',true);setChrome(id,def.id,'label',null);render(id,contexts.get(id));},'');
      updateReset();row.append(head,control.wrapper,reset);body.append(row);
    }
  }
  function currentContext(id,base) { return resolveThemeContext(base.contract,overrides(id),base.hint); }
  function resetControl(wrapper,id,group,def,render) {
    const reset=button('Use theme value',()=>{set(id,group,def.key,null);render();},'quiet');reset.className+=' settings-reset';
    function update(){const explicit=own(overrides(id)[group]||{},def.key);reset.hidden=!explicit;}
    update();wrapper.append(reset);return update;
  }
  function optionList(options,value) {return options.some(o=>o.value===String(value??''))?options:[{value:String(value??''),label:value==null?'Not configured':`${value} — unavailable`},...options];}
  async function renderRoles(id,base) {
    if(!roleHost)return;const ticket=++roleRequest, target=roleHost;
    const defs=base.contract.roles||[];target.replaceChildren();if(!defs.length)return;
    const context=currentContext(id,base);
    const sources=[...new Set(defs.map(def=>roleSource(def,context)).filter(source=>source&&own(manifest.strings,source)))];
    const schemas=new Map();await Promise.all(sources.map(async source=>{try{schemas.set(source,await knott.schema(source));}catch(error){schemas.set(source,error);}}));
    if(!isCurrent()||selected!==id||ticket!==roleRequest||target!==roleHost)return;
    const groups=new Map();
    for(const def of defs){
      const source=roleSource(def,context), schema=schemas.get(source), value=context.roles[def.key];
      const fields=compatibleRoleFields(def,context,schema);
      const options=optionList([{value:'',label:'Use theme value'},...fields.map(field=>({value:field.name,label:field.label||field.name}))],value);
      const control=formField(def.label,value??'',v=>{set(id,'roles',def.key,v||null);update();},{options,hint:def.description});
      control.input.name=`theme-role-${def.key}`;
      if(!schema?.fields){control.input.disabled=true;control.wrapper.append(el('p',schema?.message||'Choose an available source String.','field-hint'));}
      const update=resetControl(control.wrapper,id,'roles',def,()=>void renderRoles(id,base));if(!groups.has(source)){const group=el('div',null,'settings-field-group');group.append(el('h3',manifest.strings[source]?.label||source||'Unassigned String'));groups.set(source,group);target.append(group);}groups.get(source).append(control.wrapper);
    }
  }
  function render(id,base) {
    host.replaceChildren();buckets.clear();roleHost=null;
    const appearance=groupHost('appearance');
    if(base?.contract?.name)appearance.append(el('h3',base.contract.name),el('p',base.contract.description||'Theme configuration','field-hint'));
    renderChrome(id,base);
    if(!base){appearance.append(el('p','This theme uses its default configuration.','field-hint'));for(const key of ['content','connections','regions','mappings','advanced'])groupHost(key).append(el('p','No settings declared by this theme.','field-hint'));return;}
    const {contract}=base,context=currentContext(id,base),definitions=contract.settings||[];
    const connectionGroups=new Map();
    function targetFor(def){const group=groupFor(def),node=groupHost(group);if(group!=='connections')return node;
      const label=isChain(def)?'Chains':def.weaveType||def.legacy?.startsWith('weaves.')?'Weaves':def.type==='thread'?'Threads':'Other connections';
      if(!connectionGroups.has(label))connectionGroups.set(label,subgroup(node,label));return connectionGroups.get(label);}
    if(weaveError&&definitions.some(d=>d.weaveType))groupHost('connections').append(el('p','Saved Weaves could not be loaded. Enter an ID manually.','field-hint'));
    if(chainError&&definitions.some(isChain))groupHost('connections').append(el('p','Saved Chains could not be loaded. Existing IDs are retained.','field-hint'));
    if(context.unknown.length)groupHost('advanced').append(el('p','Some theme values are computed in JavaScript. Set a custom value if needed.','field-hint'));
    for(const def of [...definitions].sort((a,b)=>['appearance','content','connections','advanced'].indexOf(groupFor(a))-['appearance','content','connections','advanced'].indexOf(groupFor(b)))){
      const value=context.settings[def.key];let options,type='text';
      if(def.type==='boolean')options=optionList([{value:'true',label:'Yes'},{value:'false',label:'No'}],value);
      if(def.type==='select')options=optionList(def.options.map(v=>({value:v,label:v})),value);
      if(def.type==='string')options=optionList(Object.entries(manifest.strings).map(([key,item])=>({value:key,label:item.label||key})),value);
      if(def.weaveType&&!weaveError)options=optionList([{value:'',label:'None'},...savedWeaves.filter(w=>w.type===def.weaveType&&(!def.weaveSourceSetting||w.source===context.settings[def.weaveSourceSetting])).map(w=>({value:w.id,label:w.name||w.id}))],value);
      if(isChain(def))options=optionList([{value:'',label:'None'},...chainOptions(def,context)],value);
      if(def.type==='number')type='number';
      const control=formField(def.label,value??'',v=>{
        const next=def.type==='boolean'?v===''?null:v==='true':def.type==='number'?v===''?null:Number(v):def.type==='string'&&v===''?null:v;
        set(id,'settings',def.key,next);update();if(def.type==='string'){if(definitions.some(d=>d.weaveSourceSetting===def.key||chainTarget(d)===def.key))render(id,base);else void renderRoles(id,base);}
      },{options,type,hint:def.description});
      control.input.name=`theme-setting-${def.key}`;
      if(isChain(def)){
        control.input.disabled=!!chainError;
        if(value&&!chainError&&!chainOptions(def,context).some(o=>o.value===value))control.wrapper.append(el('p','The saved Chain is unavailable or targets a different String. Choose another Chain or None.','field-hint'));
      }
      if(def.type==='number'){if(def.min!==undefined)control.input.min=String(def.min);if(def.max!==undefined)control.input.max=String(def.max);control.input.step=def.integer?'1':'any';}
      const update=resetControl(control.wrapper,id,'settings',def,()=>render(id,base));targetFor(def).append(control.wrapper);
    }
    roleHost=groupHost('mappings');if(contract.roles?.length)void renderRoles(id,base);else roleHost.append(el('p','No Field mappings declared by this theme.','field-hint'));
    if(contract.regions?.length){
      const body=groupHost('regions');
      body.append(el('p','Place saved Weaves in areas provided by this theme. Only pages with the corresponding region slot display them.','field-hint'));
      if(weaveError)body.append(el('p','Saved Weaves could not be loaded. Existing placements are retained.','field-hint'));
      for(const def of contract.regions){
        const group=el('div',null,'region-editor');group.append(el('h4',def.label));if(def.description)group.append(el('p',def.description,'field-hint'));
        const list=el('div',null,'region-items');group.append(list);const addRow=el('div',null,'region-add');group.append(addRow);
        function draw(){
          const ids=overrides(id).regions?.[def.id]||[];list.replaceChildren();addRow.replaceChildren();
          if(!ids.length)list.append(el('p','No Weaves placed.','field-hint'));
          const save=next=>{set(id,'regions',def.id,next);draw();};
          ids.forEach((weave,index)=>{
            const row=el('div',null,'region-item'),item=savedWeaves.find(w=>w.id===weave),label=el('span',item?.name||weave,'fabric-component-label');label.prepend(icon(weaveKind(item?.type).icon));
            const move=delta=>{const next=[...ids];[next[index],next[index+delta]]=[next[index+delta],next[index]];save(next);};
            const up=button('Move up',()=>move(-1),'','arrow-up'),down=button('Move down',()=>move(1),'','arrow-down'),remove=button('Remove',()=>save(ids.filter((_,i)=>i!==index)),'','xmark');
            up.disabled=index===0||!!weaveError;down.disabled=index===ids.length-1||!!weaveError;remove.disabled=!!weaveError;
            for(const [control,action] of [[up,'Move up'],[down,'Move down'],[remove,'Remove']]){control.setAttribute('aria-label',`${action}: ${label.textContent}`);}
            row.append(label,up,down,remove);list.append(row);
          });
          const options=[{value:'',label:'Choose a Weave'},...weaveOptions(savedWeaves.filter(w=>!ids.includes(w.id)))];
          let choice='';const picker=formField('Add Weave','',value=>{choice=value;add.disabled=!choice||!!weaveError;},{options});picker.input.name=`theme-region-${def.id}`;picker.input.replaceChildren();groupedOptions(picker.input,options);picker.input.value='';
          const add=button('Add',()=>{if(choice&&!ids.includes(choice))save([...ids,choice]);},'','plus');add.disabled=true;picker.input.disabled=!!weaveError||options.length===1;addRow.append(picker.wrapper,add);
        }
        draw();body.append(group);
      }
    }
    for(const key of ['content','connections','regions','advanced']){const node=groupHost(key);if(!node.children.length)node.append(el('p','No settings declared by this theme.','field-hint'));}
    showSection(section);
  }
  return {
    showSection,
    get dirty(){return Object.keys(pending).length>0;},
    patch(){return structuredClone(pending);},
    async show(id){
      selected=id;const ticket=++request;roleRequest++;host.replaceChildren();buckets.clear();roleHost=null;host.append(el('p','Loading theme configuration…','field-hint'));
      try{
        const base=contexts.has(id)?contexts.get(id):await loadThemeContext(knott,manifest,id);
        if(!isCurrent()||ticket!==request)return;
        if(base?.contract.settings?.some(def=>def.weaveType)||base?.contract.regions?.length){try{const list=await loadWeaves(knott);if(!isCurrent()||ticket!==request)return;savedWeaves=list;weaveError='';}catch(error){if(!isCurrent()||ticket!==request)return;weaveError=error.message;savedWeaves=[];}}
        if(base?.contract.settings?.some(isChain)){try{
          if(!chainPathAvailable(manifest))throw Error('Chain path unavailable');
          const raw=await knott.readFile(chainPath,{optional:true,fresh:true});if(!isCurrent()||ticket!==request)return;
          savedChains=raw===null?[]:assertSavedChains(parse(raw));chainError='';
        }catch(error){if(!isCurrent()||ticket!==request)return;chainError=error.message;savedChains=[];}}
        contexts.set(id,base);render(id,base);
      }catch(error){if(isCurrent()&&ticket===request){host.replaceChildren(el('p',error.message,'field-hint'));onError(error);}}
    }
  };
}
