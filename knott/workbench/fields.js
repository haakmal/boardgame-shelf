import { el, helpHint } from './dom.js';
import { fieldInputValue, fieldInputText, fieldLabel } from '../core/field-values.js';
import { fieldVisible } from '../core/visibility.js';
import { resolveRelations } from '../core/relations.js';
import { referenceChoices } from '../core/references.js';
let controlSequence = 0;
const fieldHelp = {
  text: 'Enter a single line of text.', textarea: 'Enter longer plain text. Line breaks are preserved.',
  number: 'Enter a number within any defined limits.', boolean: 'Checked is true; unchecked is false.',
  date: 'Choose a calendar date.', list: 'One item per line. Empty lines are ignored.',
  select: 'Choose one of the configured options.', reference: 'Select a knot from the linked string.',
  markdown: 'Use simple Markdown for headings, emphasis, lists, links and code. HTML is displayed as text.',
  url: 'Enter an https:// link, an email link, or a path within this site.',
  image: 'Enter an https:// image URL or a repository path such as fabric/media/cover.jpg.'
};
export { FIELD_TYPES as fieldTypes } from '../core/field-values.js';
export async function recordFields(schema, data, knott, onChange, {source} = {}) {
  const form = el('form');
  form.addEventListener('submit', e => e.preventDefault());
  let checkboxGroup;
  const entries = [], groups = [];
  function updateVisibility() {
    for (const {field,wrapper,input} of entries) {
      const visible = fieldVisible(field,data,schema);
      wrapper.hidden = !visible;
      if (input) { input.disabled = !visible; input.required = visible && field.required === true && !['boolean','relation'].includes(field.type); }
    }
    for (const group of groups) group.hidden = Array.from(group.children).every(child => child.hidden);
  }
  const relations=await resolveRelations(knott,source,schema);
  for (const field of schema.fields) {
    const wrapper = el('div', null, 'field');
    const id = `field-${++controlSequence}`;
    const label = el('label', field.label || field.name);
    label.htmlFor = id;
    let input;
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
        input.value = fieldInputText(field, data[field.name]);
      } else if (['select','reference'].includes(field.type)) {
        input = el('select'); const empty = el('option','Choose…'); empty.value = ''; input.append(empty);
        let options = [];
        if (field.type === 'reference' && field.string) {
          options = await referenceChoices(knott, field, {source, id:data.id});
          const existing = data[field.name];
          if (existing && !options.some(option => option.value === existing)) options.unshift({value:existing, label:`${existing} — current (unavailable)`});
        } else options = (field.options || []).map(x => typeof x === 'object' ? x : {value:x,label:x});
        for (const option of options) { const node = el('option',String(option.label)); node.value = String(option.value); input.append(node); }
        input.value = fieldInputText(field, data[field.name]);
      } else {
        input = el('input'); input.type = field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text';
        input.value = fieldInputText(field, data[field.name]);
        if (['url','image'].includes(field.type)) { input.inputMode = 'url'; input.spellcheck = false; }
        if (field.type === 'number') { input.step = field.integer ? '1' : 'any'; if (field.min !== undefined) input.min = field.min; if (field.max !== undefined) input.max = field.max; }
      }
      input.required = field.required === true;
      wrapper.append(label,input);
    }
    input.id = id; input.name = field.name;
    entries.push({field,wrapper,input});
    input.addEventListener('input', () => {
      data[field.name] = fieldInputValue(field, input);
      updateVisibility();
      onChange(field.name);
    });
    const help = field.description || fieldHelp[field.type];
    if (help) {
      const head=el('div',null,'field-head');
      const hint=helpHint(help,`Help: ${field.label || field.name}`);
      const description=hint.querySelector('p');description.id=`${id}-help`;
      input.setAttribute('aria-describedby',description.id);
      label.replaceWith(head);head.append(label,hint);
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
