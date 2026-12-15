import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceSummary,summaryText,createReferenceSummaries} from '../workbench/reference-summary.js';
const schema={fields:[{name:'title',type:'text'},{name:'method',type:'markdown',internalReferences:true},{name:'old',type:'markdown'},{name:'ingredients',type:'structured-list',itemFormat:'{quantity} {ingredient}',fields:[{name:'quantity',type:'number'},{name:'ingredient',type:'reference'}]}]};
const refs={'ingredients.ingredient':{parsley:'fresh parsley'}};
const record={title:'<script>&',ingredients:[{id:'parsley',quantity:2,ingredient:'parsley'}],method:'1. Add **[[ingredients.id=parsley]]**.\n2. Fold in [[title]].\n\n`[[literal]]` and \\[[escaped]]\n\n`` `code`\n\n[[unknown]]',old:'[[title]]'};
test('table summary uses Markdown resolution, preserves literal code and escapes, and never emits HTML',()=>{
  const parts=referenceSummary(record.method,schema,record,refs);
  assert.deepEqual(parts.filter(p=>p.kind==='reference').map(p=>p.text),['2 fresh parsley','<script>&']);
  assert.deepEqual(parts.filter(p=>p.kind==='missing').map(p=>p.text),['[[unknown]]']);
  assert.match(summaryText(parts),/^Add 2 fresh parsley\. Fold in <script>&\./);
  assert.match(summaryText(parts),/\[\[literal\]\] and \[\[escaped\]\]/);
  assert.match(summaryText(referenceSummary('![dish](https://example.test/image.jpg) [site](https://example.test/)',schema,record,refs)),/^dish site$/);
  assert.equal(summaryText(referenceSummary('[[title]]',schema,{title:'&lt;script&gt;'})), '&lt;script&gt;');
  assert.equal(summaryText(referenceSummary('[[ingredients.id=parsley.quantity]]',schema,{...record,ingredients:[{...record.ingredients[0],quantity:0}]},refs)),'0');
});
test('summary snapshot caches per record and opts in only for enabled Markdown fields',()=>{
  const summary=createReferenceSummaries(schema,refs);
  assert.equal(summary(record,'old'),null);assert.equal(summary(record,'title'),null);
  assert.equal(summary(record,'method'),summary(record,'method'));
  assert.equal(summary({...record,method:'plain'},'method'),null);
  assert.equal(summaryText(summary({...record,method:'[[ingredients.id=parsley]]',ingredients:[{...record.ingredients[0],quantity:4}]},'method')),'4 fresh parsley');
});

test('reference search matches labels, stable keys and multiple words',async()=>{
  const {searchReferenceChoices}=await import('../workbench/markdown-editor.js');
  const choices=[{label:'Ingredients / 2 g parsley',value:'ingredients.id=parsley'},{label:'Ingredients / 2 g parsley / Quantity',value:'ingredients.id=parsley.quantity'},{label:'Servings',value:'servings'}];
  assert.deepEqual(searchReferenceChoices(choices,'PARsley'),choices.slice(0,2));
  assert.deepEqual(searchReferenceChoices(choices,'quantity parsley'),[choices[1]]);
  assert.deepEqual(searchReferenceChoices(choices,'id=parsley.quantity'),[choices[1]]);
  assert.deepEqual(searchReferenceChoices(choices,'  '),choices);
  assert.deepEqual(searchReferenceChoices(choices,'flour'),[]);
});
