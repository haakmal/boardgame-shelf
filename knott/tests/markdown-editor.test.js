import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMarkdown, continueMarkdownList } from '../workbench/markdown-editor.js';
import { renderMarkdown } from '../core/content.js';
const apply=(text,change)=>text.slice(0,change.start)+change.value+text.slice(change.end);
test('Markdown commands wrap and unwrap only the selection and keep its range',()=>{
  for(const [kind,mark] of [['bold','**'],['italic','*'],['strike','~~']]){
    const text='one two three', change=formatMarkdown(text,4,7,kind), next=apply(text,change);
    assert.equal(next,`one ${mark}two${mark} three`);
    assert.equal(next.slice(change.selectStart,change.selectEnd),'two');
    assert.equal(apply(next,formatMarkdown(next,change.selectStart,change.selectEnd,kind)),text);
  }
  const empty=formatMarkdown('one',3,3,'bold');assert.equal(apply('one',empty),'one****');assert.equal(empty.selectStart,5);assert.equal(empty.selectEnd,5);
});
test('Markdown list commands affect selected lines, continue and end lists',()=>{
  const text='one\ntwo\nthree';
  const changed=apply(text,formatMarkdown(text,0,7,'bullet'));assert.equal(changed,'- one\n- two\nthree');
  assert.equal(apply(changed,formatMarkdown(changed,0,11,'bullet')),text);
  assert.equal(apply(text,formatMarkdown(text,0,7,'number')),'1. one\n2. two\nthree');
  assert.equal(apply('2. two',continueMarkdownList('2. two',6)),'2. two\n3. ');
  assert.equal(apply('- ',continueMarkdownList('- ',2)),'');
  assert.equal(continueMarkdownList('plain',5),null);
});
test('Markdown strikethrough uses escaped content, including inside other formatting',()=>{
  assert.equal(renderMarkdown('~~<script>~~'),' <p><del>&lt;script&gt;</del></p>'.trim());
  assert.equal(renderMarkdown('**~~old~~**'),'<p><strong><del>old</del></strong></p>');
  assert.equal(renderMarkdown('`~~literal~~`'),'<p><code>~~literal~~</code></p>');
});

import {referenceOccurrences,referenceAt,renameItemReferences,suggestedItemId,groupReferenceChoices} from '../workbench/reference-editing.js';
test('item reference rename updates active whole and part tokens only, retaining literal code, escapes, other items and line endings',()=>{
  const original='Mix **[[ingredients.id=cream]]** and [[ingredients.id=cream.quantity]].\r\n'+
    '[[ingredients.id=cream-2]] [[toppings.id=cream]] `[[ingredients.id=cream]]` \\[[ingredients.id=cream]]\r\n\r\n'+
    '```\r\n[[ingredients.id=cream.quantity]]\r\n```\r\n\r\n[Use [[ingredients.id=cream.unit]]](https://example.test/) ![[[ingredients.id=cream]]](cream.png)';
  const expected=original.replace('**[[ingredients.id=cream]]**','**[[ingredients.id=sauce-cream]]**').replace('and [[ingredients.id=cream.quantity]]','and [[ingredients.id=sauce-cream.quantity]]').replace('Use [[ingredients.id=cream.unit]]','Use [[ingredients.id=sauce-cream.unit]]');
  assert.equal(renameItemReferences(original,'ingredients','cream','sauce-cream'),expected);
  const code=original.indexOf('`[[')+4;assert.equal(referenceAt(original,code),null);
  const live=original.indexOf('[[ingredients.id=cream]]')+4;assert.equal(referenceAt(original,live).token,'ingredients.id=cream');
  assert.ok(referenceOccurrences(original).some(span=>span.token==='ingredients.id=cream.unit'));
});
test('readable item IDs are unique within the list, with safe short fallbacks',()=>{
  assert.equal(suggestedItemId('Crème fraîche'),'creme-fraiche');
  assert.equal(suggestedItemId('Cream',[{id:'cream'},{id:'cream-2'}]),'cream-3');
  assert.equal(suggestedItemId('Constructor'),'item-constructor');
  assert.equal(suggestedItemId('100 ml'),'item-100-ml');
  assert.equal(suggestedItemId('奶油'),'item');
});
test('picker groups structured subfields into one choice per item without conflating separate lists',()=>{
  const a={kind:'item',value:'ingredients.id=cream',label:'100 ml cream'},b={kind:'subfield',value:a.value+'.quantity',label:a.label},c={kind:'item',value:'toppings.id=cream',label:a.label},d={kind:'field',value:'servings'};
  const groups=groupReferenceChoices([a,b,c,d]);assert.equal(groups.length,3);assert.deepEqual(groups[0].parts,[a,b]);assert.deepEqual(groups[1].parts,[c]);assert.deepEqual(groups[2].parts,[d]);
});
