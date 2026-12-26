import {el,button} from './dom.js';
import {formField,toggle} from './forms.js';
import {disclosure} from './disclosure.js?v=04.13.2';
import {fieldDefaults,fieldInputValue,fieldInputText} from '../core/field-values.js?v=04.14.1';
import {referenceChoices} from '../core/references.js?v=04.14.1';
import {STRUCTURED_TYPES,itemId} from '../core/structured-list.js';

export async function structuredRecordEditor(field,data,knott,changed,{source,quickAdd,renameReference}={}){
  const root=el('fieldset',null,'structured-record');
  const section=disclosure(field.label||field.name,{open:true});root.append(section.root);
  const list=el('div',null,'structured-items'), add=el('div',null,'structured-add');
  const rows=()=>Array.isArray(data[field.name])?data[field.name]:[];
  const options=new Map();
  for(const child of field.fields||[])if(child.type==='reference')options.set(child.name,await referenceChoices(knott,child,{source,id:data.id}));
  const key=el('input');key.type='text';key.placeholder='Item reference (optional)';key.setAttribute('aria-label','New item ID');key.autocomplete='off';
  const status=el('p',null,'muted');status.setAttribute('role','status');
  const commit=next=>{data[field.name]=next;changed();render();};
  function render(){
    list.replaceChildren();section.summary.textContent=`${field.label||field.name} (${rows().length})`;
    rows().forEach((row,index)=>{
      const card=el('div',null,'structured-item');const head=el('div',null,'structured-item-head');const reference=el('code',row.id);head.append(reference);
      const actions=el('div',null,'structured-actions');
      const move=direction=>{const next=[...rows()];[next[index],next[index+direction]]=[next[index+direction],next[index]];commit(next);};
      const up=button('',()=>move(-1),'quiet icon-button','arrow-up');up.disabled=index===0;up.setAttribute('aria-label',`Move ${row.id} up`);
      const down=button('',()=>move(1),'quiet icon-button','arrow-down');down.disabled=index===rows().length-1;down.setAttribute('aria-label',`Move ${row.id} down`);
      const remove=button('',()=>commit(rows().filter((_,i)=>i!==index)),'quiet icon-button','trash');remove.setAttribute('aria-label',`Remove ${row.id}`);
      for(const b of [up,down,remove])b.title=b.getAttribute('aria-label');actions.append(up,down,remove);card.append(head);
      let referenceError;
      if(renameReference){
        const edit=el('div',null,'structured-reference-edit');edit.hidden=true;
        const input=el('input');input.type='text';input.value=row.id;input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-label','Item reference');
        const error=el('p',null,'muted');error.setAttribute('role','alert');
        const toggle=button('',()=>{edit.hidden=false;reference.hidden=true;toggle.hidden=true;input.focus();},'quiet icon-button','pencil');toggle.setAttribute('aria-label',`Edit reference ${row.id}`);toggle.title='Edit reference';
        const close=()=>{edit.hidden=true;reference.hidden=false;toggle.hidden=false;input.value=row.id;error.textContent='';error.hidden=true;toggle.focus();};
        const cancel=button('',close,'quiet icon-button','xmark');cancel.title='Cancel';cancel.setAttribute('aria-label','Cancel');
        const apply=button('',()=>{
          const next=input.value.trim();
          if(!itemId(next)||rows().some((other,i)=>i!==index&&other.id===next)){error.textContent='Choose a unique lowercase item reference using letters, digits, hyphens or underscores.';error.hidden=false;input.focus();return;}
          if(next===row.id){close();return;}
          renameReference(row.id,next);render();
          Array.from(list.querySelectorAll('.structured-reference-trigger')).find(control=>control.dataset.referenceId===next)?.focus({preventScroll:true});
        },'quiet icon-button','check');apply.title='Update reference';apply.setAttribute('aria-label','Update reference');
        input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();apply.click();}else if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancel.click();}});
        toggle.className+=' structured-reference-trigger';toggle.dataset.referenceId=row.id;actions.prepend(toggle);edit.append(input,cancel,apply);head.append(edit);error.hidden=true;referenceError=error;
      }
      head.append(actions);
      const grid=el('div',null,'structured-controls'),flags=el('fieldset',null,'structured-options'),flagList=el('div',null,'structured-option-list');
      flags.append(el('legend','Options'));
      for(const child of field.fields){
        const label=child.label||child.name, value=row[child.name];
        if(child.type==='boolean'){flagList.append(toggle(label,value===true,v=>{row[child.name]=v;changed();}));continue;}
        let choices=child.type==='select'?(child.options||[]).map(v=>({value:v,label:v})):options.get(child.name);
        if(choices){choices=[{value:'',label:'Choose…'},...choices];if(value&&!choices.some(x=>x.value===value))choices.push({value,label:`${value} — unavailable`});}
        const {wrapper,input}=formField(label,fieldInputText(child,value),(_v,input)=>{row[child.name]=fieldInputValue(child,input);changed();},{type:child.type==='number'?'number':child.type==='date'?'date':child.type==='textarea'?'textarea':'text',options:choices,hint:child.description});
        if(child.type==='number'){input.step=child.integer?'1':'any';if(child.min!==undefined)input.min=child.min;if(child.max!==undefined)input.max=child.max;}
        input.required=child.required===true;grid.append(wrapper);
      }
      if(referenceError)card.append(referenceError);card.append(grid);if(flagList.children.length){flags.append(flagList);card.append(flags);}list.append(card);
    });
    if(!rows().length)list.append(el('p','No items.','muted'));
  }
  add.append(key,button('Add item',()=>{
    let id=key.value.trim();if(!id){id=`item-${crypto.randomUUID().slice(0,8)}`;}
    if(!itemId(id)||rows().some(row=>row.id===id)){status.textContent='Use a unique lowercase ID with letters, digits, hyphens or underscores.';key.focus();return;}
    const defaults=fieldDefaults({fields:field.fields});for(const child of field.fields)if(child.type==='boolean'&&!Object.hasOwn(defaults,child.name))defaults[child.name]=false;
    key.value='';status.textContent='';commit([...rows(),{id,...defaults}]);
  },'quiet','plus'));
  if(quickAdd){
    for(const child of field.fields.filter(child=>child.type==='reference'&&child.string)){
      const label=quickAdd.labels[child.string]||child.string;
      const suffix=field.fields.filter(f=>f.type==='reference'&&f.string===child.string).length>1?` (${child.label||child.name})`:'';
      const control=button(`Add to ${label}${suffix}`,()=>quickAdd.open(field,child,control),'quiet quick-add-trigger','plus');
      control.dataset.quickAddField=field.name;control.dataset.quickAddReference=child.name;control.setAttribute('aria-haspopup','dialog');add.append(control);
    }
  }
  section.body.append(list,add,status,el('p',renameReference?'Item references stay the same until explicitly renamed. Renaming updates this Knot’s Markdown references. Removing a referenced item requires updating its references before Save.':'Item IDs remain stable. Removing an item used in Markdown requires updating its references before Save.','muted'));render();return root;
}

export function structuredSchemaEditor(field,strings,changed){
  const section=disclosure('Item Fields',{open:true});field.fields??=[{name:'item',label:'Item',type:'text'}];
  const items=el('div',null,'structured-items');
  function render(){items.replaceChildren();field.fields.forEach((child,index)=>{
    const card=el('div',null,'structured-item');const head=el('div',null,'structured-item-head');head.append(el('strong',child.label||child.name));
    const actions=el('div',null,'structured-actions');
    for(const [direction,label] of [[-1,'↑'],[1,'↓']]){const control=button(label,()=>{[field.fields[index],field.fields[index+direction]]=[field.fields[index+direction],field.fields[index]];changed();render();},'quiet');control.disabled=index+direction<0||index+direction>=field.fields.length;control.setAttribute('aria-label',`Move ${child.name} ${direction<0?'up':'down'}`);actions.append(control);}
    actions.append(button('Remove',()=>{if(!confirm('Remove this item Field? Existing values must be reconciled before saving.'))return;field.fields.splice(index,1);changed();render();},'quiet'));card.append(head);
    const group=el('div',null,'structured-controls'),flags=el('fieldset',null,'structured-options'),flagList=el('div',null,'structured-option-list');
    group.append(formField('Label',child.label||'',v=>{child.label=v;changed();}).wrapper,formField('Field key',child.name,v=>{child.name=v.trim();changed();},{hint:'Keep keys stable once items use them.'}).wrapper,formField('Type',child.type,v=>{child.type=v;for(const k of ['default','options','min','max','integer','string','display','filters','excludeSelf'])delete child[k];if(v==='select')child.options=['option'];if(v==='reference')child.string=Object.keys(strings)[0];changed();render();},{options:STRUCTURED_TYPES}).wrapper);
    if(child.type==='select')group.append(formField('Options',(child.options||[]).join('\n'),v=>{child.options=v.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);changed();},{type:'textarea'}).wrapper);
    if(child.type==='reference')group.append(formField('Reference String',child.string,v=>{child.string=v;delete child.display;delete child.filters;changed();},{options:Object.entries(strings).map(([value,def])=>({value,label:def.label||value}))}).wrapper);
    if(child.type==='number')for(const bound of ['min','max'])group.append(formField(bound==='min'?'Minimum':'Maximum',child[bound],v=>{if(v==='')delete child[bound];else child[bound]=Number(v);changed();},{type:'number'}).wrapper);
    flagList.append(toggle('Required',child.required===true,v=>{child.required=v;changed();}));
    if(child.type==='number')flagList.append(toggle('Whole numbers only',child.integer===true,v=>{child.integer=v;changed();}));
    flags.append(el('legend','Options'),flagList);card.append(group,flags);items.append(card);
  });}
  section.body.append(formField('Item presentation pattern',field.itemFormat||'',v=>{if(v.trim())field.itemFormat=v;else delete field.itemFormat;changed();},{hint:'Use {field_key} placeholders in the desired order. Leave blank to join the item Fields.'}).wrapper,items,button('Add item Field',()=>{let n=1;while(field.fields.some(f=>f.name===`field_${n}`))n++;field.fields.push({name:`field_${n}`,label:'New Field',type:'text'});changed();render();},'quiet','plus'));render();return section.root;
}
