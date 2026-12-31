import {disclosure} from './disclosure.js?v=04.13.2';
import { el, button } from './dom.js';
import {referenceSpecs} from '../core/structured-list.js';
import { formField, toggle } from './forms.js';
import { operators } from '../core/conditions.js?v=04.14.1';
export function referenceEditor(field, schema, {source, changed}) {
  const root = el('section', null, 'reference-editor');
  const fields = [{name:'id',label:'ID',type:'text'}, ...schema.fields.filter(item=>item.type!=='relation')];
  const options = fields.map(f=>({value:f.name,label:f.label||f.name}));
  if (field.display && !options.some(f=>f.value===field.display)) options.push({value:field.display,label:`${field.display} — missing`});
  root.append(formField('Display field',field.display||'',value=>{if(value)field.display=value;else delete field.display;changed();},{options:[{value:'',label:'Primary label (automatic)'},...options]}).wrapper);
  if(source===field.string) root.append(toggle('Exclude current knot',field.excludeSelf===true,value=>{field.excludeSelf=value;changed();}));
  root.append(el('h3','Conditions'),el('p','Only matching knots are offered for new selections. Existing references are retained.','muted'));
  root.append(conditionEditor(field, 'filters', fields, changed));
  return root;
}

export function visibilityEditor(field, schema, changed) {
  const {root:section,summary,body}=disclosure(field.visibleWhen?.length ? `Visibility (${field.visibleWhen.length})` : 'Visibility',{className:'visibility-editor'});
  const fields = schema.fields.filter(item => item !== field && item.name !== field.name && item.type!=='relation');
  body.append(el('p','Always visible when no conditions are set. All conditions must match the current knot. Hidden values are retained.','muted'));
  body.append(conditionEditor(field, 'visibleWhen', fields, () => {
    if (!field.visibleWhen?.length) delete field.visibleWhen;
    summary.textContent = field.visibleWhen?.length ? `Visibility (${field.visibleWhen.length})` : 'Visibility';
    changed();
  }));
  return section;
}

function conditionEditor(owner, key, fields, changed) {
  const root = el('div', null, 'reference-editor');
  const options = fields.map(f => ({value:f.name,label:f.label||f.name}));
  const rules=el('div',null,'loom-rules');root.append(rules);
  const allowed=type=>type==='structured-list'?['empty','filled']:type==='list'?['contains','empty','filled']:['boolean','reference','select'].includes(type)?['eq','neq','empty','filled']:['number','date'].includes(type)?['eq','neq','gt','gte','lt','lte','empty','filled']:['eq','neq','contains','empty','filled'];
  const initial=f=>({field:f.name,operator:allowed(f.type)[0],...(f.type==='structured-list'?{}:{value:f.type==='boolean'?true:f.type==='number'?0:''})});
  function draw(){rules.replaceChildren();for(const [i,rule] of (owner[key]||[]).entries()){
    const row=el('div',null,'loom-rule'), def=fields.find(f=>f.name===rule.field)||{name:rule.field,type:'text'};
    row.append(formField('Field',rule.field,v=>{owner[key][i]=initial(fields.find(f=>f.name===v));changed();draw();},{options:fields.some(f=>f.name===rule.field)?options:options.concat({value:rule.field,label:`${rule.field} — missing`})}).wrapper);
    row.append(formField('Comparison',rule.operator,v=>{rule.operator=v;if(['empty','filled'].includes(v))delete rule.value;else if(!Object.hasOwn(rule,'value'))rule.value=initial(def).value;changed();draw();},{options:allowed(def.type).map(value=>({value,label:operators[value]}))}).wrapper);
    if(!['empty','filled'].includes(rule.operator))row.append(formField('Value',String(rule.value??''),v=>{rule.value=def.type==='boolean'?v==='true':def.type==='number'?(v===''?null:Number(v)):v;changed();},{type:def.type==='number'?'number':def.type==='date'?'date':'text',options:def.type==='boolean'?[{value:'true',label:'Yes'},{value:'false',label:'No'}]:def.type==='select'?def.options:undefined}).wrapper);
    row.append(button('Remove condition',()=>{owner[key].splice(i,1);changed();draw();},'quiet','xmark'));rules.append(row);
  }}
  const add=button('Add condition',()=>{(owner[key]??=[]).push(initial(fields[0]));changed();draw();},'quiet','plus');add.disabled=!fields.length;root.append(add);draw();return root;
}

export function relationEditor(field, schema, owner, changed) {
  const root=el('section',null,'reference-editor');
  const links=referenceSpecs(schema).filter(s=>s.field.string===owner).map(s=>({value:s.key,label:s.key.includes('.')?`${schema.fields.find(f=>f.name===s.key.split('.')[0])?.label||s.key.split('.')[0]} / ${s.field.label||s.field.name}`:s.field.label||s.key}));
  const options=[...links];if(field.reference&&!options.some(o=>o.value===field.reference))options.push({value:field.reference,label:`${field.reference} — missing`});
  const extras=el('div',null,'reference-editor');
  function drawExtras(){extras.replaceChildren();const other=links.filter(o=>o.value!==field.reference);for(const key of field.additionalReferences||[])if(!other.some(o=>o.value===key))other.push({value:key,label:`${key} — missing`});if(!other.length)return;
    extras.append(el('h3','Also match'),el('p','Include a related Knot once when any selected path points here.','muted'));
    for(const option of other)extras.append(toggle(option.label,(field.additionalReferences||[]).includes(option.value),checked=>{const next=new Set(field.additionalReferences||[]);if(checked)next.add(option.value);else next.delete(option.value);if(next.size)field.additionalReferences=[...next];else delete field.additionalReferences;changed();}));}
  root.append(formField('Reference field',field.reference||'',value=>{field.reference=value;const next=(field.additionalReferences||[]).filter(p=>p!==value);if(next.length)field.additionalReferences=next;else delete field.additionalReferences;drawExtras();changed();},{options:[{value:'',label:'Choose a reference field'},...options],hint:'Find related Knots by a Reference or a Structured List item Reference.'}).wrapper);drawExtras();root.append(extras);
  const fields=[{name:'id',label:'ID',type:'text'},...schema.fields.filter(item=>item.type!=='relation')];
  root.append(formField('Display field',field.display||'',value=>{if(value)field.display=value;else delete field.display;changed();},{options:[{value:'',label:'Primary label (automatic)'},...fields.map(item=>({value:item.name,label:item.label||item.name}))]}).wrapper);
  root.append(formField('Order',field.order||'alphabetical',value=>{field.order=value;changed();},{options:[{value:'alphabetical',label:'Alphabetical'},{value:'source',label:'Source order'}]}).wrapper);
  root.append(toggle('Hide when empty',field.hideEmpty!==false,value=>{field.hideEmpty=value;changed();}));
  root.append(toggle('Allow per-knot website visibility',field.perKnot===true,value=>{field.perKnot=value;changed();}));
  root.append(el('h3','Conditions'),el('p','Optional conditions restrict the incoming knots. The relation is never stored as a list.','muted'),conditionEditor(field,'filters',fields,changed));
  return root;
}
