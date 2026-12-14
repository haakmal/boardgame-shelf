import {el, button} from './dom.js';
import {formField} from './forms.js';
import {loadThemeContext, resolveThemeContext, mergeThemeSettings, roleSource, compatibleRoleFields} from '../core/theme-contract.js?v=04.13';

const own=(o,k)=>Object.hasOwn(o,k);
/** Pending controls are owned by the Appearance dialog, not persisted until Save. */
export function mountThemeConfiguration({host,knott,manifest,isCurrent,onChange,onError}) {
  const pending={}, contexts=new Map(); let selected='', request=0, roleRequest=0, roleHost;
  const changed=()=>onChange();
  function overrides(id) { return mergeThemeSettings(manifest.fabric?.themeSettings||{},pending)[id]||{}; }
  function set(id,group,key,value) {
    const baseline=manifest.fabric?.themeSettings?.[id]?.[group]||{};
    const entry=pending[id]||={}, values=entry[group]||{};
    const inherited=contexts.get(id)?.[group]?.[key];
    if((!own(baseline,key)&&(value===null||Object.is(value,inherited)))||(own(baseline,key)&&Object.is(value,baseline[key])))delete values[key];else values[key]=value;
    if(Object.keys(values).length)entry[group]=values;else delete entry[group];
    if(Object.keys(entry).length)pending[id]=entry;else delete pending[id];changed();
  }
  function currentContext(id,base) { return resolveThemeContext(base.contract,overrides(id),base.hint); }
  function resetControl(wrapper,id,group,def,render) {
    const status=el('p',null,'field-hint');const reset=button('Use theme value',()=>{set(id,group,def.key,null);render();},'quiet');
    function update(){const explicit=own(overrides(id)[group]||{},def.key);status.textContent=explicit?'Project override':'Inherits theme value';reset.hidden=!explicit;}
    update();wrapper.append(status,reset);return update;
  }
  function optionList(options,value) {return options.some(o=>o.value===String(value??''))?options:[{value:String(value??''),label:value==null?'Not configured':`${value} — unavailable`},...options];}
  async function renderRoles(id,base) {
    if(!roleHost)return;const ticket=++roleRequest, target=roleHost;
    const defs=base.contract.roles||[];target.replaceChildren();if(!defs.length)return;
    const context=currentContext(id,base);
    const sources=[...new Set(defs.map(def=>roleSource(def,context)).filter(source=>source&&own(manifest.strings,source)))];
    const schemas=new Map();await Promise.all(sources.map(async source=>{try{schemas.set(source,await knott.schema(source));}catch(error){schemas.set(source,error);}}));
    if(!isCurrent()||selected!==id||ticket!==roleRequest||target!==roleHost)return;
    for(const def of defs){
      const source=roleSource(def,context), schema=schemas.get(source), value=context.roles[def.key];
      const fields=compatibleRoleFields(def,context,schema);
      const options=optionList([{value:'',label:'Use theme value'},...fields.map(field=>({value:field.name,label:field.label||field.name}))],value);
      const control=formField(def.label,value??'',v=>{set(id,'roles',def.key,v||null);update();},{options,hint:`${source?manifest.strings[source]?.label||source:'Choose the source String first'} · ${def.types.join(', ')}${def.description?' · '+def.description:''}`});
      control.input.name=`theme-role-${def.key}`;
      if(!schema?.fields){control.input.disabled=true;control.wrapper.append(el('p',schema?.message||'Choose an available source String.','field-hint'));}
      const update=resetControl(control.wrapper,id,'roles',def,()=>void renderRoles(id,base));target.append(control.wrapper);
    }
  }
  function render(id,base) {
    host.replaceChildren();roleHost=null;if(!base)return;
    const {contract}=base,context=currentContext(id,base);
    host.append(el('h3',contract.name));
    if(contract.version||contract.description)host.append(el('p',[contract.version,contract.description].filter(Boolean).join(' · '),'field-hint'));
    if(context.unknown.length)host.append(el('p','Some legacy settings use JavaScript expressions. Their values cannot be inspected; an explicit override takes precedence.','field-hint'));
    const settingsPanel=el('details',null,'field');settingsPanel.append(el('summary','Theme settings'));settingsPanel.open=true;if(contract.settings?.length)host.append(settingsPanel);
    for(const def of contract.settings||[]){
      const value=context.settings[def.key];let options,type='text';
      if(def.type==='boolean')options=optionList([{value:'true',label:'Yes'},{value:'false',label:'No'}],value);
      if(def.type==='select')options=optionList(def.options.map(v=>({value:v,label:v})),value);
      if(def.type==='string')options=optionList(Object.entries(manifest.strings).map(([key,item])=>({value:key,label:item.label||key})),value);
      if(def.type==='number')type='number';
      const control=formField(def.label,value??'',v=>{
        const next=def.type==='boolean'?v===''?null:v==='true':def.type==='number'?v===''?null:Number(v):def.type==='string'&&v===''?null:v;
        set(id,'settings',def.key,next);update();if(def.type==='string')void renderRoles(id,base);
      },{options,type,hint:def.description});
      control.input.name=`theme-setting-${def.key}`;
      if(def.type==='number'){if(def.min!==undefined)control.input.min=String(def.min);if(def.max!==undefined)control.input.max=String(def.max);control.input.step=def.integer?'1':'any';}
      const update=resetControl(control.wrapper,id,'settings',def,()=>render(id,base));settingsPanel.append(control.wrapper);
    }
    const rolePanel=el('details',null,'field');rolePanel.append(el('summary','Field roles'));roleHost=el('div');rolePanel.append(roleHost);if(contract.roles?.length){host.append(rolePanel);void renderRoles(id,base);}
  }
  return {
    get dirty(){return Object.keys(pending).length>0;},
    patch(){return structuredClone(pending);},
    async show(id){
      selected=id;const ticket=++request;roleRequest++;host.replaceChildren();roleHost=null;
      try{
        const base=contexts.has(id)?contexts.get(id):await loadThemeContext(knott,manifest,id);
        if(!isCurrent()||ticket!==request)return;contexts.set(id,base);render(id,base);
      }catch(error){if(isCurrent()&&ticket===request){host.replaceChildren(el('p',error.message,'field-hint'));onError(error);}}
    }
  };
}
