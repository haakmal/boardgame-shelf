import {renameItemReferences} from './reference-editing.js?v=1.5.0-alpha.2';
import {structuredRecordEditor} from './structured-editor.js?v=04.20.8';
import {referenceLabels} from '../core/references.js?v=04.14.1';
import {internalReferenceChoices,resolveInternalReference} from '../core/structured-list.js?v=04.14.3';
import { orderedList } from '../core/list-order.js';
import { mountMarkdownEditor } from './markdown-editor.js?v=1.5.0-alpha.2';
import { el, button, helpHint } from './dom.js';
import { fieldInputValue, fieldInputText, fieldLabel } from '../core/field-values.js?v=04.14.1';
import { fieldVisible } from '../core/visibility.js';
import { resolveRelations } from '../core/relations.js?v=1.5.0-alpha.2';
import { referenceChoices } from '../core/references.js?v=04.14.1';
let controlSequence = 0;
const fieldHelp = {
  text: 'Enter a single line of text.', textarea: 'Enter longer plain text. Line breaks are preserved.',
  number: 'Enter a number within any defined limits.', boolean: 'Checked is true; unchecked is false.',
  date: 'Choose a calendar date.', list: 'One item per line. Choose a suggestion to reuse an existing value, or enter a new one. Empty lines are ignored.',
  select: 'Choose one of the configured options.', reference: 'Select a knot from the linked string.',
  url: 'Enter an https:// link, an email link, or a path within this site.',
  image: 'Enter an https:// image URL or a repository path such as fabric/media/cover.jpg.'
};
export { FIELD_TYPES as fieldTypes } from '../core/field-values.js?v=04.14.1';
/** Suggestions are drawn from the same field of the current String, never a fixed vocabulary. */
function listSuggestions(wrapper, input, field, records, commit) {
  const values = [...new Set(records.flatMap(record => Array.isArray(record[field.name])
    ? record[field.name].filter(value => typeof value === 'string').map(value => value.trim()).filter(value => value && !/[\r\n]/.test(value)) : []))]
    .sort((a,b) => a.localeCompare(b, undefined, {sensitivity:'base'}) || a.localeCompare(b));
  if (!values.length) return;
  const panel = el('div', null, 'list-suggestions');
  panel.id = `${input.id}-suggestions`;
  panel.setAttribute('role','group');
  panel.setAttribute('aria-label',`Suggestions for ${field.label || field.name}`);
  panel.hidden = true;
  input.setAttribute('aria-controls',panel.id);
  wrapper.append(panel);
  const close = () => { panel.hidden = true; panel.replaceChildren(); };
  const activeLine = () => {
    const text = input.value, caret = input.selectionStart ?? text.length, end = input.selectionEnd ?? caret;
    const start = caret === 0 ? 0 : text.lastIndexOf('\n',caret-1)+1;
    const next = text.indexOf('\n',caret);
    const stop = next < 0 ? text.length : next;
    return end > stop ? null : {text,start,stop,query:text.slice(start,stop).trim()};
  };
  let focused = false;
  function refresh() {
    if (!focused || input.disabled) return close();
    const line = activeLine();
    if (!line) return close();
    const {text,start,stop,query} = line;
    const needle = query.toLocaleLowerCase();
    const used = new Set((text.slice(0,start)+'\n'+text.slice(stop)).split(/\r?\n/).map(value => value.trim().toLocaleLowerCase()));
    const matches = values.filter(value => !used.has(value.toLocaleLowerCase()) && value !== query && value.toLocaleLowerCase().includes(needle));
    // Prefix matches first; preserve alphabetical order within each group.
    matches.sort((a,b) => Number(b.toLocaleLowerCase().startsWith(needle))-Number(a.toLocaleLowerCase().startsWith(needle)));
    close();
    if (!matches.length) return;
    panel.append(el('span','Suggestions','list-suggestions-label'));
    for (const value of matches.slice(0,6)) {
      const choice = el('button',value,'list-suggestion');
      choice.type = 'button';
      choice.setAttribute('aria-label',`Use ${value}`);
      // Keep the caret when using a pointer. Keyboard users can Tab to the buttons.
      choice.addEventListener('mousedown',event => event.preventDefault());
      choice.addEventListener('click',() => {
        if (input.disabled || input.value !== text) return close();
        input.value = text.slice(0,start)+value+text.slice(stop);
        input.focus();
        input.setSelectionRange(start+value.length,start+value.length);
        close();
        commit();
      });
      panel.append(choice);
    }
    panel.hidden = false;
  }
  input.addEventListener('focus',()=>{focused=true;refresh();});
  input.addEventListener('input',event=>{if(!event.isComposing)refresh();});
  input.addEventListener('compositionend',refresh);
  input.addEventListener('click',refresh);
  input.addEventListener('keyup',event=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(event.key))refresh();});
  // Only dismiss on leaving the entire field, including its suggestion buttons.
  wrapper.addEventListener('focusout',event=>{
    let target=event.relatedTarget;
    while(target && target!==wrapper)target=target.parentElement;
    if(!target){focused=false;close();}
  });
  wrapper.addEventListener('keydown',event=>{
    if(event.key==='Escape' && !panel.hidden){event.preventDefault();event.stopPropagation();input.focus();close();}
  });
}

export async function recordFields(schema, data, knott, onChange, {source, only, quickAdd} = {}) {
  const fields=only?schema.fields.filter(field=>only.has(field.name)):schema.fields;
  const form = el('form');
  form.addEventListener('submit', e => e.preventDefault());
  let checkboxGroup;
  const entries = [], groups = [], previews=[];
  const refs=fields.some(field=>field.type==='markdown'&&field.internalReferences)?await referenceLabels(knott,source,schema,undefined,v=>Array.isArray(v)?v.join(', '):typeof v==='boolean'?(v?'Yes':'No'):String(v??'')):{};
  function updateVisibility() {
    for (const {field,wrapper,input} of entries) {
      const visible = fieldVisible(field,data,schema);
      wrapper.hidden = !visible;
      if (input) { input.disabled = !visible; input.required = visible && field.required === true && !['boolean','relation'].includes(field.type); }
    }
    for (const group of groups) group.hidden = Array.from(group.children).every(child => child.hidden);
    previews.forEach(refresh=>refresh());
  }
  const relations=fields.some(field=>field.type==='relation')?await resolveRelations(knott,source,schema):new Map();
  const listRecords = source && fields.some(field=>field.type==='list') ? await knott.get(source) : [];
  for (const field of fields) {
    const wrapper = el('div', null, 'field');
    const id = `field-${++controlSequence}`;
    const label = el('label', field.label || field.name);
    label.htmlFor = id;
    let input;
    if(field.type==='structured-list'){
      const renameReference=only?undefined:(oldId,newId)=>{
        const updates=schema.fields.filter(f=>f.type==='markdown'&&f.internalReferences).map(f=>[f.name,renameItemReferences(data[f.name],field.name,oldId,newId)]).filter(([key,value])=>value!==data[key]);
        data[field.name]=data[field.name].map(row=>row.id===oldId?{...row,id:newId}:row);
        for(const [key,value] of updates){data[key]=value;const entry=entries.find(e=>e.field.name===key);if(entry?.input)entry.input.value=value;}
        previews.forEach(refresh=>refresh(true));updateVisibility();for(const [key] of updates)onChange(key);onChange(field.name);
      };
      input=await structuredRecordEditor(field,data,knott,()=>{updateVisibility();onChange(field.name);},{source,quickAdd,renameReference});
      wrapper.append(input);entries.push({field,wrapper,input});form.append(wrapper);checkboxGroup=undefined;continue;
    }
    if (field.type==='relation') {
      const items=relations.get(field.name)?.get(data.id)||[];
      wrapper.append(el('div',field.label||field.name,'field-label'));
      if (items.length) { const list=el('ul',null,'relation-editor-list'); for(const item of items)list.append(el('li',item.label));wrapper.append(list); }
      else wrapper.append(el('p','No related knots.','muted'));
      if(field.perKnot){
        input=el('input');input.type='checkbox';input.checked=data.relationVisibility?.[field.name]!==false;input.id=id;input.name=`relationVisibility-${field.name}`;
        const control=el('label','Show on website','checkbox-label');control.htmlFor=id;control.prepend(input);wrapper.append(control);
        input.addEventListener('input',()=>{data.relationVisibility={...data.relationVisibility,[field.name]:input.checked};onChange('relationVisibility');});
      }
      entries.push({field,wrapper,input}); form.append(wrapper);checkboxGroup=undefined;continue;
    }
    if (field.type === 'boolean') {
      input = el('input'); input.type = 'checkbox'; input.checked = data[field.name] === true;
      label.className = 'checkbox-label'; label.prepend(input); wrapper.append(label);
    } else {
      if (field.required) label.append(el('span', '*', 'required-mark'));
      if (['textarea','markdown','list'].includes(field.type)) {
        input = el('textarea'); input.rows = field.type === 'list' ? 3 : 4;
        input.value = fieldInputText(field, orderedList(field,data[field.name]));
      } else if (['select','reference'].includes(field.type)) {
        input = el('select'); const empty = el('option','Choose…'); empty.value = ''; input.append(empty);
        let options = [];
        if (field.type === 'reference' && field.string) {
          options = await referenceChoices(knott, field, {source, id:data.id});
          const existing = data[field.name];
          if (existing && !options.some(option => option.value === existing)) options.unshift({value:existing, label:`${existing} — current (unavailable)`});
        } else options = (field.options || []).map(x => typeof x === 'object' ? x : {value:x,label:x});
        for (const option of options) { const node = el('option',String(option.label)); node.value = String(option.value); input.append(node); }
        input.value = fieldInputText(field, orderedList(field,data[field.name]));
      } else {
        input = el('input'); input.type = field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text';
        input.value = fieldInputText(field, orderedList(field,data[field.name]));
        if (['url','image'].includes(field.type)) { input.inputMode = 'url'; input.spellcheck = false; }
        if (field.type === 'number') { input.step = field.integer ? '1' : 'any'; if (field.min !== undefined) input.min = field.min; if (field.max !== undefined) input.max = field.max; }
      }
      input.required = field.required === true;
      wrapper.append(label,input);
    }
    input.id = id; input.name = field.name;
    entries.push({field,wrapper,input});
    const commit = () => {
      data[field.name] = orderedList(field,fieldInputValue(field, input));
      updateVisibility();
      onChange(field.name);
    };
    input.addEventListener('input', commit);
    const help = field.description || fieldHelp[field.type];
    if (help) {
      const head=el('div',null,'field-head');
      const hint=helpHint(help,`Help: ${field.label || field.name}`);
      const description=hint.querySelector('p');description.id=`${id}-help`;
      input.setAttribute('aria-describedby',description.id);
      label.replaceWith(head);head.append(label,hint);
    }
    if (field.type === 'markdown') {const refresh=mountMarkdownEditor(wrapper,input,commit,field.internalReferences?{choices:()=>internalReferenceChoices(schema,data,refs),resolveReference:token=>resolveInternalReference(token,schema,data,refs)}:undefined);if(refresh)previews.push(refresh);}
    if (field.type === 'list') listSuggestions(wrapper,input,field,listRecords,commit);
    if (quickAdd && field.type==='reference' && field.string && Object.hasOwn(quickAdd.labels,field.string)) {
      const label=quickAdd.labels[field.string]||field.string;
      const control=button(`Create in ${label}`,()=>quickAdd.open(field,field,control),'quiet quick-add-trigger','plus');
      control.dataset.quickAddField=field.name;control.dataset.quickAddReference=field.name;
      control.setAttribute('aria-haspopup','dialog');control.setAttribute('aria-label',`Create in ${label} for ${field.label||field.name}`);
      const actions=el('div',null,'reference-quick-add');actions.append(control);wrapper.append(actions);
    }
    if (field.type === 'boolean') {
      if (!checkboxGroup) {
        checkboxGroup=el('div',null,'checkbox-grid');
        form.append(checkboxGroup); groups.push(checkboxGroup);
      }
      checkboxGroup.append(wrapper);
    } else {
      checkboxGroup=undefined;
      form.append(wrapper);
    }
  }
  updateVisibility();
  return form;
}
