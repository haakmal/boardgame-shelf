import { el, button } from './dom.js';
import { formField, toggle } from './forms.js';
import { operators } from '../core/conditions.js';
export function referenceEditor(field, schema, {source, changed}) {
  const root = el('section', null, 'reference-editor');
  const fields = [{name:'id',label:'ID',type:'text'}, ...schema.fields];
  const options = fields.map(f=>({value:f.name,label:f.label||f.name}));
  if (field.display && !options.some(f=>f.value===field.display)) options.push({value:field.display,label:`${field.display} — missing`});
  root.append(formField('Display field',field.display||'',value=>{if(value)field.display=value;else delete field.display;changed();},{options:[{value:'',label:'Primary label (automatic)'},...options]}).wrapper);
  if(source===field.string) root.append(toggle('Exclude current knot',field.excludeSelf===true,value=>{field.excludeSelf=value;changed();}));
  root.append(el('h3','Conditions'),el('p','Only matching knots are offered for new selections. Existing references are retained.','muted'));
  root.append(conditionEditor(field, 'filters', fields, changed));
  return root;
}

export function visibilityEditor(field, schema, changed) {
  const section = el('details', null, 'visibility-editor');
  const summary = el('summary', field.visibleWhen?.length ? `Visibility (${field.visibleWhen.length})` : 'Visibility');
  section.append(summary);
  const fields = schema.fields.filter(item => item !== field && item.name !== field.name);
  const body = el('div', null, 'visibility-body');
  body.append(el('p','Always visible when no conditions are set. All conditions must match the current knot. Hidden values are retained.','muted'));
  body.append(conditionEditor(field, 'visibleWhen', fields, () => {
    if (!field.visibleWhen?.length) delete field.visibleWhen;
    summary.textContent = field.visibleWhen?.length ? `Visibility (${field.visibleWhen.length})` : 'Visibility';
    changed();
  }));
  section.append(body); return section;
}

function conditionEditor(owner, key, fields, changed) {
  const root = el('div', null, 'reference-editor');
  const options = fields.map(f => ({value:f.name,label:f.label||f.name}));
  const rules=el('div',null,'loom-rules');root.append(rules);
  const allowed=type=>type==='list'?['contains','empty','filled']:['boolean','reference','select'].includes(type)?['eq','neq','empty','filled']:['number','date'].includes(type)?['eq','neq','gt','gte','lt','lte','empty','filled']:['eq','neq','contains','empty','filled'];
  const initial=f=>({field:f.name,operator:allowed(f.type)[0],value:f.type==='boolean'?true:f.type==='number'?0:''});
  function draw(){rules.replaceChildren();for(const [i,rule] of (owner[key]||[]).entries()){
    const row=el('div',null,'loom-rule'), def=fields.find(f=>f.name===rule.field)||{name:rule.field,type:'text'};
    row.append(formField('Field',rule.field,v=>{owner[key][i]=initial(fields.find(f=>f.name===v));changed();draw();},{options:fields.some(f=>f.name===rule.field)?options:options.concat({value:rule.field,label:`${rule.field} — missing`})}).wrapper);
    row.append(formField('Comparison',rule.operator,v=>{rule.operator=v;if(['empty','filled'].includes(v))delete rule.value;else if(!Object.hasOwn(rule,'value'))rule.value=initial(def).value;changed();draw();},{options:allowed(def.type).map(value=>({value,label:operators[value]}))}).wrapper);
    if(!['empty','filled'].includes(rule.operator))row.append(formField('Value',String(rule.value??''),v=>{rule.value=def.type==='boolean'?v==='true':def.type==='number'?(v===''?null:Number(v)):v;changed();},{type:def.type==='number'?'number':def.type==='date'?'date':'text',options:def.type==='boolean'?[{value:'true',label:'Yes'},{value:'false',label:'No'}]:def.type==='select'?def.options:undefined}).wrapper);
    row.append(button('Remove condition',()=>{owner[key].splice(i,1);changed();draw();},'quiet','xmark'));rules.append(row);
  }}
  const add=button('Add condition',()=>{(owner[key]??=[]).push(initial(fields[0]));changed();draw();},'quiet','plus');add.disabled=!fields.length;root.append(add);draw();return root;
}
