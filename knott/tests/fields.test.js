// Field semantics and accessibility associations, without a browser layout engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import { recordFields } from '../workbench/fields.js';
import { structuredRecordEditor, structuredSchemaEditor } from '../workbench/structured-editor.js';

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.children = []; this.parentElement = null;
    this.attributes = {}; this.events = {}; this.dataset = {}; this.className = '';
    this._text = ''; this._value = ''; this.checked = false; this.required = false;
  }
  set textContent(value) { this._text = String(value ?? ''); this.children = []; }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  set value(value) { this._value = String(value ?? ''); }
  get value() { return this._value; }
  detach() {
    if (!this.parentElement) return;
    const position = this.parentElement.children.indexOf(this);
    if (position >= 0) this.parentElement.children.splice(position, 1);
    this.parentElement = null;
  }
  append(...nodes) { for (const node of nodes) { node.detach(); node.parentElement = this; this.children.push(node); } }
  prepend(...nodes) { for (const node of [...nodes].reverse()) { node.detach(); node.parentElement = this; this.children.unshift(node); } }
  replaceWith(node) {
    const parent = this.parentElement, position = parent.children.indexOf(this);
    node.detach(); parent.children[position] = node; node.parentElement = parent; this.parentElement = null;
  }
  setAttribute(name, value) { this.attributes[name] = String(value); if (name === 'id') this.id = String(value); }
  getAttribute(name) { return name === 'id' ? this.id ?? null : this.attributes[name] ?? null; }
  replaceChildren(...nodes) { for (const child of this.children) child.parentElement=null; this.children=[]; this._text=''; this.append(...nodes); }
  setSelectionRange(start,end) { this.selectionStart=start; this.selectionEnd=end; }
  focus() { this.focused=true; }
  addEventListener(name, listener) { (this.events[name] ??= []).push(listener); }
  async fire(name, props = {}) {
    const event = { target: this, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.propagationStopped=true; }, ...props };
    for (const listener of this.events[name] || []) await listener(event);
    return event;
  }
  querySelectorAll(query) {
    const selectors = query.split(',').map(part => part.trim());
    const matches = node => selectors.some(selector => selector.startsWith('.') ? node.className.split(/\s+/).includes(selector.slice(1)) : selector.startsWith('#') ? node.id === selector.slice(1) : node.tagName === selector.toUpperCase());
    return this.children.flatMap(node => [...(matches(node) ? [node] : []), ...node.querySelectorAll(query)]);
  }
  querySelector(query) { return this.querySelectorAll(query)[0] || null; }
}

function installDocument(t) {
  const previous = globalThis.document;
  globalThis.document = { createElement: tag => new Element(tag) };
  t.after(() => { if (previous === undefined) delete globalThis.document; else globalThis.document = previous; });
}

const controls = root => root.querySelectorAll('input,textarea,select');
const names = root => controls(root).map(input => input.name);
const noReferences = { get: async () => [], schema: async () => ({ fields: [] }) };

test('checkbox controls preserve Boolean values and notify with the edited field name', async t => {
  installDocument(t);
  const schema = { fields: [
    { name: 'available', label: 'Available', type: 'boolean', required: true },
    { name: 'favourite', label: 'Favourite', type: 'boolean' },
    { name: 'loaned', label: 'Loaned', type: 'boolean' }
  ] };
  const data = { available: true, favourite: false }, changes = [];
  const form = await recordFields(schema, data, noReferences, name => changes.push({ name, value: data[name] }));
  const [available, favourite, loaned] = controls(form);
  assert.deepEqual(controls(form).map(input => input.type), ['checkbox', 'checkbox', 'checkbox']);
  assert.deepEqual(controls(form).map(input => input.checked), [true, false, false]);
  assert.equal(available.required, false, 'a required Boolean permits false, unlike a required HTML checkbox');
  available.checked = false; available.value = 'ignored'; await available.fire('input');
  favourite.checked = true; await favourite.fire('input');
  loaned.checked = true; await loaned.fire('input');
  assert.deepEqual(data, { available: false, favourite: true, loaned: true });
  assert.deepEqual(changes, [
    { name: 'available', value: false }, { name: 'favourite', value: true }, { name: 'loaned', value: true }
  ]);
});

test('only consecutive Boolean fields share a grid and all fields retain schema order', async t => {
  installDocument(t);
  const schema = { fields: [
    { name: 'title', type: 'text' },
    { name: 'available', type: 'boolean' },
    { name: 'favourite', type: 'boolean' },
    { name: 'notes', type: 'textarea' },
    { name: 'loaned', type: 'boolean' },
    { name: 'players', type: 'number' }
  ] };
  const form = await recordFields(schema, {}, noReferences, () => {});
  assert.deepEqual(names(form), schema.fields.map(field => field.name));
  assert.deepEqual(form.querySelectorAll('.checkbox-grid').map(names), [['available', 'favourite'], ['loaned']]);
  assert.deepEqual(form.children.map(names), [['title'], ['available', 'favourite'], ['notes'], ['loaned'], ['players']]);
  assert.equal(form.querySelectorAll('.checkbox-grid').some(grid => grid.querySelector('textarea')), false);
});

test('every control has a matching label and a unique described help paragraph', async t => {
  installDocument(t);
  const schema = { fields: [
    { name: 'title', label: 'Game title', type: 'text', required: true, description: 'Use the title printed on the box.' },
    { name: 'available', label: 'Available', type: 'boolean' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
    { name: 'players', label: 'Players', type: 'number', min: 1 }
  ] };
  const form = await recordFields(schema, {}, noReferences, () => {}), inputs = controls(form);
  const labelNodes = form.querySelectorAll('label'), helpIds = [];
  assert.equal(new Set(inputs.map(input => input.id)).size, inputs.length);
  for (const input of inputs) {
    assert.ok(input.id);
    const matchingLabels = labelNodes.filter(label => label.htmlFor === input.id);
    assert.equal(matchingLabels.length, 1, `${input.name} has one associated label`);
    const field = schema.fields.find(field => field.name === input.name);
    assert.ok(matchingLabels[0].textContent.startsWith(field.label));
    const describedBy = input.getAttribute('aria-describedby');
    assert.ok(describedBy, `${input.name} identifies its help text`);
    const ids = describedBy.trim().split(/\s+/);
    const paragraphs = ids.map(id => form.querySelector(`#${id}`));
    assert.ok(paragraphs.some(node => node?.tagName === 'P' && node.textContent));
    for (const id of ids) { assert.ok(form.querySelector(`#${id}`), `Help target ${id} exists`); helpIds.push(id); }
  }
  assert.equal(new Set(helpIds).size, helpIds.length, 'each control uses its own help target');
  const titleHelp = form.querySelector(`#${inputs[0].getAttribute('aria-describedby')}`);
  assert.equal(titleHelp.textContent, 'Use the title printed on the box.');
  assert.ok(form.querySelectorAll('.field-help').every(hint => hint.querySelector('summary').getAttribute('aria-label').startsWith('Help:')));
  const second = await recordFields(schema, {}, noReferences, () => {});
  const firstIds = new Set(inputs.map(input => input.id));
  assert.ok(controls(second).every(input => !firstIds.has(input.id)), 'separate forms have distinct control IDs');
});

test('reference choices keep zero and false labels and store IDs when selected', async t => {
  installDocument(t);
  const records = [
    { id: 'zero', title: 'Title should not replace zero', value: 0 },
    { id: 'false-id', title: 'Title should not replace false', value: false },
    { id: 'empty-id', value: '' },
    { id: 'null-id', value: null },
    { id: 'missing-id' },
    { id: 'named', value: 'A readable label' }
  ];
  for (const override of [false, true]) {
    const field = { name: 'related', type: 'reference', string: 'values', ...(override ? { display: 'value' } : {}) };
    const data = { related: 'zero' }, changes = [], calls = [];
    const store = {
      get: async name => { calls.push(name); return records; },
      schema: async () => ({ presentation: { primary: override ? 'title' : 'value' }, fields: [] })
    };
    const form = await recordFields({ fields: [field] }, data, store, name => changes.push(name));
    const select = form.querySelector('select'), options = select.querySelectorAll('option');
    assert.deepEqual(options.slice(1).map(option => option.textContent), ['0', 'false', 'empty-id', 'null-id', 'missing-id', 'A readable label']);
    assert.deepEqual(options.slice(1).map(option => option.value), records.map(record => record.id));
    assert.equal(select.value, 'zero');
    assert.deepEqual(calls, ['values']);
    select.value = 'false-id'; await select.fire('input');
    assert.equal(data.related, 'false-id');
    assert.deepEqual(changes, ['related']);
  }
});

test('an incomplete native number remains invalid instead of becoming an empty saved value', async t => {
  installDocument(t);
  const data = { count: 3 };
  const form = await recordFields({ fields: [{ name: 'count', type: 'number' }] }, data, noReferences, () => {});
  const input = form.querySelector('input');
  // Browsers expose some incomplete number input as an empty value with badInput.
  input.value = ''; input.validity = { badInput: true };
  await input.fire('input');
  assert.ok(Number.isNaN(data.count));
  input.validity.badInput = false;
  await input.fire('input');
  assert.equal(data.count, null);
});

test('reference dropdown filters expansions and excludes current knot without erasing an existing unavailable value',async t=>{
 installDocument(t);
 const field={name:'base_game',type:'reference',string:'games',display:'title',excludeSelf:true,filters:[{field:'expansion',operator:'neq',value:true}]};
 const records=[{id:'base',title:'Core'},{id:'exp',title:'Expansion',expansion:true},{id:'self',title:'Self',expansion:false}];
 const data={id:'self',base_game:'exp'};
 const client={get:async()=>records,schema:async()=>({fields:[{name:'title',type:'text'},{name:'expansion',type:'boolean'}]})};
 const form=await recordFields({fields:[field]},data,client,()=>{},{source:'games'});
 const select=form.querySelector('select');assert.deepEqual(select.querySelectorAll('option').map(x=>x.value),['','exp','base']);assert.equal(select.value,'exp');assert.equal(data.base_game,'exp');
});

test('conditional fields update immediately, retain input, and remove hidden controls from keyboard navigation', async t => {
  installDocument(t);
  const schema = {fields:[
    {name:'expansion',type:'boolean'},
    {name:'base_game',type:'reference',string:'games',required:true,visibleWhen:[{field:'expansion',operator:'eq',value:true}]},
    {name:'other',type:'boolean',visibleWhen:[{field:'expansion',operator:'eq',value:true}]}
  ]};
  const data={id:'exp',base_game:'base'}, changes=[];
  const client={get:async()=>[{id:'base',title:'Core'}],schema:async()=>({fields:[{name:'title',type:'text'}]})};
  const form=await recordFields(schema,data,client,name=>changes.push(name),{source:'games'});
  const [expansion,base,other]=controls(form);
  assert.equal(base.parentElement.hidden,true); assert.equal(base.disabled,true); assert.equal(base.required,false);
  assert.equal(other.disabled,true); assert.equal(data.base_game,'base');
  expansion.checked=true; await expansion.fire('input');
  assert.equal(base.parentElement.hidden,false); assert.equal(base.disabled,false); assert.equal(base.required,true);
  assert.equal(base.value,'base'); assert.equal(other.disabled,false);
  base.value=''; await base.fire('input'); expansion.checked=false; await expansion.fire('input');
  assert.equal(data.base_game,''); assert.equal(base.disabled,true); assert.equal(form.querySelectorAll('.checkbox-grid').at(-1).hidden,true);
  expansion.checked=true; await expansion.fire('input'); assert.equal(base.value,''); assert.deepEqual(changes,['expansion','base_game','expansion','expansion']);
});

test('relation editor lists computed entries and only stores the optional website visibility flag',async t=>{
 installDocument(t);
 const structure={fields:[{name:'title',type:'text'},{name:'base_game',type:'reference',string:'games'},{name:'expansion',type:'boolean'},{name:'expansions',type:'relation',string:'games',reference:'base_game',perKnot:true}]};
 const client={schema:async()=>structure,get:async()=>[{id:'azul',title:'Azul'},{id:'mosaic',title:'Mosaic',base_game:'azul',entryOnly:true}],config:async()=>({strings:{games:{}}})};
 const data={id:'azul',title:'Azul'},changes=[];
 const form=await recordFields(structure,data,client,name=>changes.push(name),{source:'games'});
 assert.match(form.querySelector('.relation-editor-list').textContent,/Mosaic/);assert.ok(!names(form).includes('expansions'));
 const checkbox=controls(form).find(input=>input.name==='relationVisibility-expansions');assert.equal(checkbox.checked,true);checkbox.checked=false;await checkbox.fire('input');
 assert.deepEqual(data.relationVisibility,{expansions:false});assert.equal(data.expansions,undefined);assert.deepEqual(changes,['relationVisibility']);
});


test('list suggestions use only the matching String field and complete the active line with saved spelling',async t=>{
  installDocument(t);
  const schema={fields:[{name:'categories',label:'Categories',type:'list'},{name:'tags',type:'list'}]};
  const records=[{id:'azul',categories:['Abstract','Strategy','Strategy'],tags:['Strange']},{id:'root',categories:['Strategy','Asymmetric','  Tile placement  ']},{id:'mosaic',entryOnly:true,categories:['Strategic planning','Abstract']},{id:'other',categories:['','abc\ndef',null,7]}];
  const calls=[],changes=[],data={id:'new',categories:['Abstract','str','Tile placement']};
  const form=await recordFields(schema,data,{get:async name=>{calls.push(name);return records;}},name=>changes.push(name),{source:'games'});
  assert.deepEqual(calls,['games'],'load one collection snapshot, not a request per list');
  const [input,tags]=controls(form),panel=input.parentElement.querySelector('.list-suggestions');
  assert.equal(panel.hidden,true); assert.equal(input.getAttribute('aria-controls'),panel.id);
  input.setSelectionRange(12,12);await input.fire('focus');
  assert.deepEqual(panel.querySelectorAll('button').map(b=>b.textContent),['Strategic planning','Strategy']);
  assert.equal(panel.querySelectorAll('button').filter(b=>b.textContent==='Strategy').length,1);
  const choice=panel.querySelectorAll('button').find(b=>b.textContent==='Strategy');
  assert.equal(choice.type,'button'); assert.equal(choice.getAttribute('aria-label'),'Use Strategy');
  await choice.fire('click');assert.equal(input.value,'Abstract\nStrategy\nTile placement');
  assert.deepEqual(data.categories,['Abstract','Strategy','Tile placement']);assert.deepEqual(changes,['categories']);
  assert.equal(input.selectionStart,'Abstract\nStrategy'.length);assert.equal(input.focused,true);assert.equal(panel.hidden,true);
  input.value+='\nNovel category'; input.setSelectionRange(input.value.length,input.value.length);await input.fire('input');
  assert.equal(panel.hidden,true);assert.equal(data.categories.at(-1),'Novel category');
  await tags.fire('focus');assert.deepEqual(tags.parentElement.querySelector('.list-suggestions').querySelectorAll('button').map(b=>b.textContent),['Strange']);
  assert.equal(records[0].categories.length,3,'source records are not modified');
});

test('suggestions offer bounded, case-insensitive matches, keep free editing, and dismiss on leaving the field',async t=>{
  installDocument(t);
  const field={name:'categories',type:'list'},data={categories:['tile']};
  const records=[{categories:['Tile placement','Word','Deck building','Dice','Party','Strategy','Cooperative','Abstract','Auction','Euro','TILE','Other']}];
  const form=await recordFields({fields:[field]},data,{get:async()=>records},()=>{},{source:'games'});
  const input=form.querySelector('textarea'),wrapper=input.parentElement,panel=wrapper.querySelector('.list-suggestions');
  input.setSelectionRange(4,4);await input.fire('focus');
  assert.deepEqual(panel.querySelectorAll('button').map(b=>b.textContent),['TILE','Tile placement']);
  await wrapper.fire('focusout',{relatedTarget:panel.querySelector('button')});assert.equal(panel.hidden,false);
  const escape=await wrapper.fire('keydown',{key:'Escape'});assert.equal(escape.defaultPrevented,true);assert.equal(escape.propagationStopped,true);assert.equal(panel.hidden,true);
  input.value='';input.setSelectionRange(0,0);await input.fire('input');assert.equal(panel.querySelectorAll('button').length,6);
  await wrapper.fire('focusout',{relatedTarget:new Element('input')});assert.equal(panel.hidden,true);
  input.value='\nWord';input.setSelectionRange(0,0);await input.fire('focus');
  assert.equal(panel.querySelectorAll('button').some(b=>b.textContent==='Word'),false);
  input.setSelectionRange(0,5);await input.fire('click');assert.equal(panel.hidden,true,'do not replace a multi-line selection');
  assert.deepEqual(data.categories,[],'merely browsing suggestions does not change data');
});

test('Relation direct-child checkbox labels share the standard flex gap and typography',async()=>{
  const css=await readFile(new URL('../workbench/styles/ui.css',import.meta.url),'utf8');
  assert.match(css,/\.checkbox-label,\.field>\.checkbox-label,\.field-head>\.checkbox-label\s*\{[^}]*display:flex;[^}]*gap:var\(--space-2\)/);
});

test('structured item editor preserves IDs across add, reorder and typed edits; Markdown insertion resolves live values',async t=>{
 installDocument(t);
 const schema={fields:[{name:'ingredients',label:'Ingredients',type:'structured-list',itemFormat:'{quantity} {ingredient}',fields:[{name:'ingredient',type:'text'},{name:'quantity',type:'number'}]},{name:'method',type:'markdown',internalReferences:true}]};
 const data={ingredients:[{id:'flour',ingredient:'flour',quantity:1}],method:'Mix '},changes=[];
 const form=await recordFields(schema,data,noReferences,name=>changes.push(name));
 const findButton=(label)=>form.querySelectorAll('button').find(n=>n.textContent===label||n.getAttribute('aria-label')===label);
 const id=form.querySelectorAll('input').find(n=>n.getAttribute('aria-label')==='New item ID');
 id.value='milk';await findButton('Add item').fire('click');
 assert.deepEqual(data.ingredients.map(x=>x.id),['flour','milk']);
 let inputs=form.querySelectorAll('.structured-item')[1].querySelector('.structured-controls').querySelectorAll('input');
 inputs[0].value='milk';await inputs[0].fire('input');inputs[1].value='0.5';await inputs[1].fire('input');
 assert.equal(data.ingredients[1].quantity,0.5);
 await findButton('Move milk up').fire('click');assert.deepEqual(data.ingredients.map(x=>x.id),['milk','flour']);
 const md=form.querySelector('textarea');md.selectionStart=md.selectionEnd=md.value.length;md.setRangeText=function(text,start,end){this.value=this.value.slice(0,start)+text+this.value.slice(end);};
 await findButton('Insert reference').fire('click');const picker=form.querySelector('.reference-picker'),search=picker.querySelector('input');search.value='milk';await search.fire('input');const result=picker.querySelectorAll('.reference-result').find(n=>n.dataset.reference==='ingredients.id=milk');assert.ok(result);await result.fire('click');assert.equal(data.method,'Mix [[ingredients.id=milk]]');
 findButton('Preview').onclick();assert.match(form.querySelector('.markdown-preview').innerHTML,/0.5 milk/);
 inputs=form.querySelectorAll('.structured-item')[0].querySelector('.structured-controls').querySelectorAll('input');inputs[1].value='2';await inputs[1].fire('input');assert.match(form.querySelector('.markdown-preview').innerHTML,/2 milk/);
 await findButton('Remove milk').fire('click');assert.match(form.querySelector('.markdown-preview').innerHTML,/knott-reference-missing/);assert.ok(changes.includes('ingredients')&&changes.includes('method'));
});


test('Structured list checkboxes occupy a separate Options section from labelled inputs',async t=>{
  installDocument(t);
  const field={name:'ingredients',label:'Ingredients',type:'structured-list',fields:[{name:'ingredient',label:'Ingredient',type:'text'},{name:'optional',label:'Optional',type:'boolean'}]};
  const data={ingredients:[{id:'parsley',ingredient:'Parsley',optional:false}]};
  const record=await structuredRecordEditor(field,data,noReferences,()=>{});
  const item=record.querySelector('.structured-item'),inputs=item.querySelector('.structured-controls'),options=item.querySelector('.structured-options');
  assert.equal(inputs.querySelectorAll('input').length,1);
  assert.equal(inputs.querySelectorAll('input').some(control=>control.type==='checkbox'),false);
  assert.equal(options.querySelectorAll('input').filter(control=>control.type==='checkbox').length,1);
  assert.match(options.textContent,/Optional/);

  const definition={name:'quantity',label:'Quantity',type:'number',integer:true,required:true};
  const schema=structuredSchemaEditor({name:'ingredients',fields:[definition]}, {}, ()=>{});
  const schemaItem=schema.querySelector('.structured-item'),schemaInputs=schemaItem.querySelector('.structured-controls'),schemaOptions=schemaItem.querySelector('.structured-options');
  assert.equal(schemaInputs.querySelectorAll('input').filter(control=>control.type==='checkbox').length,0);
  assert.equal(schemaOptions.querySelectorAll('input').filter(control=>control.type==='checkbox').length,2);
  assert.match(schemaOptions.textContent,/Required/);assert.match(schemaOptions.textContent,/Whole numbers only/);
});

test('focused record editor retains conditional visibility from fields outside the editing subset',async t=>{
 installDocument(t);
 const schema={fields:[{name:'show',type:'boolean'},{name:'notes',type:'text',required:true,visibleWhen:[{field:'show',operator:'eq',value:true}]},{name:'other',type:'text'}]};
 const data={show:false,notes:'retained',other:'untouched'},changes=[];
 const form=await recordFields(schema,data,noReferences,name=>changes.push(name),{only:new Set(['notes'])});
 const [notes]=controls(form);assert.equal(controls(form).length,1);assert.equal(notes.name,'notes');assert.equal(notes.disabled,true);assert.equal(notes.parentElement.hidden,true);assert.deepEqual(data,{show:false,notes:'retained',other:'untouched'});
 const visible=await recordFields(schema,{...data,show:true},noReferences,()=>{},{only:new Set(['notes'])});assert.equal(controls(visible)[0].disabled,false);assert.equal(controls(visible)[0].required,true);assert.deepEqual(changes,[]);
});

test('renaming a structured reference updates every enabled Markdown field and live preview without changing linked Knots',async t=>{
  installDocument(t);
  const schema={fields:[{name:'method',type:'markdown',internalReferences:true},{name:'ingredients',label:'Ingredients',type:'structured-list',itemFormat:'{quantity} {ingredient}',fields:[{name:'ingredient',type:'text'},{name:'quantity',type:'number'}]},{name:'notes',type:'markdown',internalReferences:true},{name:'literal',type:'markdown'}]};
  const data={ingredients:[{id:'item-aabbccdd',ingredient:'Cream',quantity:100},{id:'cream',ingredient:'Other cream',quantity:200}],method:'Add [[ingredients.id=item-aabbccdd]]. `[[ingredients.id=item-aabbccdd]]`',notes:'Use [[ingredients.id=item-aabbccdd.quantity]]',literal:'[[ingredients.id=item-aabbccdd]]'},changes=[];
  const form=await recordFields(schema,data,noReferences,key=>changes.push(key));
  const first=form.querySelector('.structured-item'),edit=first.querySelector('.structured-reference-edit'),key=edit.querySelector('input');
  const button=(root,label)=>root.querySelectorAll('button').find(n=>n.textContent===label||n.getAttribute('aria-label')===label);
  await button(first,'Edit reference item-aabbccdd').fire('click');assert.equal(edit.hidden,false);assert.equal(edit.parentElement,first.querySelector('.structured-item-head'));assert.equal(first.querySelector('code').hidden,true);
  key.value='cream';await button(edit,'Update reference').fire('click');assert.equal(data.ingredients[0].id,'item-aabbccdd');assert.match(first.querySelector('p').textContent,/unique lowercase/);
  key.value='sauce-cream';await button(edit,'Cancel').fire('click');assert.equal(data.ingredients[0].id,'item-aabbccdd');assert.equal(edit.hidden,true);
  await button(first,'Edit reference item-aabbccdd').fire('click');key.value='sauce-cream';await button(edit,'Update reference').fire('click');
  assert.deepEqual(data.ingredients[0],{id:'sauce-cream',ingredient:'Cream',quantity:100});assert.equal(data.ingredients[1].id,'cream');
  assert.equal(data.method,'Add [[ingredients.id=sauce-cream]]. `[[ingredients.id=item-aabbccdd]]`');assert.equal(data.notes,'Use [[ingredients.id=sauce-cream.quantity]]');assert.equal(data.literal,'[[ingredients.id=item-aabbccdd]]');
  const method=form.querySelectorAll('textarea').find(n=>n.name==='method');assert.equal(method.value,data.method);assert.equal(form.querySelectorAll('textarea').find(n=>n.name==='notes').value,data.notes);
  const methodField=method.parentElement.parentElement;assert.deepEqual(methodField.querySelectorAll('mark').map(n=>n.textContent),['[[ingredients.id=sauce-cream]]']);
  button(methodField,'Preview').onclick();assert.match(methodField.querySelector('.markdown-preview').innerHTML,/100 Cream/);assert.doesNotMatch(methodField.querySelector('.markdown-preview').innerHTML,/knott-reference-missing/);
  const row=form.querySelector('.structured-item');const quantity=row.querySelector('.structured-controls').querySelectorAll('input')[1];quantity.value='150';await quantity.fire('input');assert.match(methodField.querySelector('.markdown-preview').innerHTML,/150 Cream/);
  assert.ok(changes.includes('method')&&changes.includes('notes')&&changes.includes('ingredients'));assert.ok(!changes.includes('literal'));
});
