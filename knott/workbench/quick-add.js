import {el,button} from './dom.js';
import {suggestedItemId} from './reference-editing.js?v=1.5.0-alpha.2';
import {itemId} from '../core/structured-list.js';
import {fieldDefaults} from '../core/field-values.js?v=04.14.1';
import {assertField,assertRecords} from '../core/validation.js?v=1.5.0-alpha.2';
import {referenceChoices} from '../core/references.js?v=04.14.1';

export function quickDefaults(schema){
  const data=fieldDefaults(schema);
  for(const field of schema.fields)if(data[field.name]==null&&['list','structured-list','boolean'].includes(field.type))data[field.name]=field.type==='boolean'?false:[];
  return data;
}

// Validate both halves before staging anything. The parent may still be incomplete.
export async function validateQuickAdd({client,source,parentId,field,reference,targetSchema,target,item,rows}){
  const structured=field.type==='structured-list';
  const actual=structured?field.fields.find(child=>child.name===reference.name):field;
  if(actual?.type!=='reference'||actual.name!==reference.name||actual.string!==reference.string)throw new Error('The reference Field changed. Reopen Quick Add.');
  const existing=await client.get(reference.string);
  if(existing.some(record=>record.id===target.id))throw new Error('The new Knot ID is already in use. Reopen Quick Add.');
  const candidate=structured?{...item,[reference.name]:target.id}:target.id;
  if(structured&&rows.some(row=>row.id===candidate.id))throw new Error('The list item ID is already in use. Reopen Quick Add.');
  assertField(field,structured?[candidate]:candidate);
  const read=async name=>name===reference.string?[...existing,target]:client.get(name);
  await assertRecords([target],targetSchema,read);
  const overlay={get:read,schema:name=>client.schema(name)};
  const choices=await referenceChoices(overlay,reference,{source,id:parentId});
  if(!choices.some(choice=>choice.value===target.id))throw new Error('The new Knot does not satisfy this reference Field’s conditions.');
  for(const child of structured?field.fields:[])if(child.type==='reference'&&child.name!==reference.name&&candidate[child.name]){
    const values=await referenceChoices(overlay,child,{source,id:parentId});
    if(!values.some(choice=>choice.value===candidate[child.name]))throw new Error(`${child.label||child.name}: choose an available reference.`);
  }
  return candidate;
}

// Native modal isolates keyboard/pointer interaction. The dialog is attached outside
// the parent form so the two schema-driven forms never become nested HTML forms.
export async function openQuickAdd({host,trigger,label,field,reference,targetSchema,source,parentId,client,recordFields,save,completed,previousValue,rows=[],isCurrent=()=>true}){
  const structured=field.type==='structured-list';
  const target={...quickDefaults(targetSchema),id:crypto.randomUUID()};
  const itemSchema=structured?{fields:field.fields.filter(child=>child.name!==reference.name)}:null;
  const item=structured?{...quickDefaults(itemSchema),id:suggestedItemId('',rows)}:null;
  const dialog=el('dialog',null,'project-dialog quick-add-dialog');
  const title=el('h2',`Add to ${label}`);title.id=`quick-add-${target.id}`;dialog.setAttribute('aria-labelledby',title.id);
  const head=el('div',null,'inspector-head');head.append(title);
  const body=el('div',null,'detail quick-add-body'),foot=el('div',null,'inspector-foot');
  const status=el('p',null,'quick-add-status');status.setAttribute('role','alert');
  let busy=false;
  const close=()=>{if(!busy){dialog.close();dialog.remove();trigger.focus({preventScroll:true});}};
  const cancel=button('Cancel',close,'quiet');
  const itemKey=structured?el('input'):null;
  const suggested=()=>suggestedItemId(target[targetSchema.presentation?.primary]??target.title??target.name,rows);
  const updateSuggestion=()=>{if(itemKey)itemKey.placeholder=suggested();};
  const targetForm=await recordFields(targetSchema,target,client,updateSuggestion,{source:reference.string});
  if(itemKey){itemKey.type='text';itemKey.name='quick-add-item-reference';itemKey.id=`quick-add-item-reference-${target.id}`;itemKey.autocomplete='off';itemKey.spellcheck=false;updateSuggestion();}
  // Item reference choices must use the parent Knot identity (not the list item ID).
  const itemValues=structured?{...item,id:parentId}:null;
  const itemForm=structured?await recordFields(itemSchema,itemValues,client,()=>{},{source}):null;
  const submit=button(structured?'Create & add':'Create & link',async()=>{
    if(busy||!targetForm.reportValidity()||(itemForm&&!itemForm.reportValidity()))return;
    const key=structured?(itemKey.value.trim()||suggested()):null;
    if(structured&&(!itemId(key)||rows.some(row=>row.id===key))){status.textContent='Choose a unique lowercase item reference using letters, digits, hyphens or underscores.';itemKey.focus();return;}
    busy=true;cancel.disabled=true;submit.disabled=true;body.inert=true;status.textContent='';
    let result;
    try{result=await save(target,structured?{...itemValues,id:key}:null);}
    catch(error){status.textContent=error.message;busy=false;cancel.disabled=false;submit.disabled=false;body.inert=false;return;}
    dialog.close();dialog.remove();await completed(result);
  },'primary','check');
  head.append(cancel);
  body.append(el('p',structured?'Create a Knot in the linked String and add one item to this list. The new Knot is staged; the parent remains in its current editing state.':`Create a Knot in ${label} and link it to ${field.label||field.name}. The new Knot is staged; the parent remains in its current editing state.`,'hint'));
  if(!structured&&previousValue)body.append(el('p','This will replace the current reference in the parent form. The previously linked Knot will not be changed.','hint'));
  body.append(el('h3',`${label} · New Knot`),targetForm);
  if(structured){const keyField=el('div',null,'field'),keyLabel=el('label','Item reference (optional)');keyLabel.htmlFor=itemKey.id;keyField.append(keyLabel,itemKey,el('p','Leave blank to use the suggested readable reference. Unique within this list; editable later.','muted'));body.append(el('h3',`${field.label||field.name} · List item`),el('p',`${reference.label||reference.name} will link to the new Knot automatically.`,'muted'),keyField,itemForm);}
  foot.append(status,submit);dialog.append(head,body,foot);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  dialog.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();event.stopPropagation();}});
  const rect=host.getBoundingClientRect();
  if(rect.width>0&&rect.height>0){
    dialog.style.setProperty('--quick-add-left',`${Math.max(0,rect.left??0)+12}px`);
    dialog.style.setProperty('--quick-add-width',`${Math.max(1,rect.width-24)}px`);
    if(Number.isFinite(rect.top)&&Number.isFinite(rect.bottom)&&Number.isFinite(window.innerHeight)){
      dialog.style.setProperty('--quick-add-top',`${Math.max(0,rect.top)+12}px`);
      dialog.style.setProperty('--quick-add-bottom',`${Math.max(0,window.innerHeight-rect.bottom)+12}px`);
      dialog.style.setProperty('--quick-add-height',`${Math.max(1,rect.height-24)}px`);
    }
  }
  if(!isCurrent())return null;
  host.append(dialog);dialog.showModal();targetForm.querySelector('input,textarea,select')?.focus();return dialog;
}
