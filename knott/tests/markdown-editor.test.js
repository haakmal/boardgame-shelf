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
