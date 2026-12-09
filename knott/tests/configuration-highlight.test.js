import test from 'node:test';
import assert from 'node:assert/strict';
import {highlightSource} from '../workbench/configuration.js';
test('configuration highlighting distinguishes YAML keys, scalars and comments and escapes source',()=>{
 const result=highlightSource('title: "<script>"\nenabled: true\n# Note\npath: fabric/themes/boardgames','yaml');
 assert.match(result,/<span class="syntax-key">title<\/span>/);
 assert.match(result,/<span class="syntax-string">&quot;&lt;script&gt;&quot;<\/span>/);
 assert.match(result,/<span class="syntax-literal">true<\/span>/);
 assert.match(result,/<span class="syntax-comment"># Note<\/span>/);
 assert.doesNotMatch(result,/<script>/);
});
test('JavaScript source highlights incomplete strings without evaluating source',()=>{
 const result=highlightSource('export const settings = { enabled: false, name: "Incomplete','js');
 assert.match(result,/syntax-keyword">export/); assert.match(result,/syntax-key">enabled/); assert.match(result,/syntax-literal">false/); assert.match(result,/syntax-string">&quot;Incomplete/);
});
