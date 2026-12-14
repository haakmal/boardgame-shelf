import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {filterKnots, select, randomPick, counter, runWeave, generateSnippet} from '../../fabric/weaves/runtime.js';

const knots=[
  {id:'a',title:'Alpha',min:1,max:4,available:true,tags:['Strategy','Abstract'],notes:'',zero:0},
  {id:'b',title:'Beta',min:2,max:8,available:false,tags:['Party'],notes:'Includes word play',zero:0},
  {id:'c',title:'Gamma',min:5,max:6,available:true,tags:[],notes:null}
];
test('all conditions apply, booleans and numbers retain their types',()=>{
  assert.deepEqual(filterKnots(knots,[{field:'min',operator:'lte',value:4},{field:'max',operator:'gte',value:4},{field:'available',operator:'eq',value:true}]).map(k=>k.id),['a']);
  assert.deepEqual(filterKnots(knots,[{field:'available',operator:'eq',value:false}]).map(k=>k.id),['b']);
  assert.equal(filterKnots(knots,[{field:'available',operator:'eq',value:'false'}]).length,0);
});
test('contains supports text and list values; empty preserves false and zero',()=>{
  assert.equal(filterKnots(knots,[{field:'tags',operator:'contains',value:'strategy'}])[0].id,'a');
  assert.equal(filterKnots(knots,[{field:'notes',operator:'contains',value:'WORD'}])[0].id,'b');
  assert.equal(filterKnots(knots,[{field:'available',operator:'empty'}]).length,0);
  assert.equal(filterKnots(knots,[{field:'zero',operator:'empty'}]).length,1);
  assert.equal(filterKnots(knots,[{field:'notes',operator:'empty'}]).length,2);
});
test('selection subset and filters compose; unknown operators fail clearly',()=>{
  assert.equal(select(knots,{selectedIds:[]}).length,3);
  assert.deepEqual(select(knots,{selectedIds:['a','c'],filters:[{field:'min',operator:'gte',value:2}]}).map(k=>k.id),['c']);
  assert.throws(()=>filterKnots(knots,[{field:'min',operator:'execute',value:'alert(1)'}]),/incomplete/);
  assert.equal(filterKnots(knots,[{field:'toString',operator:'filled'}]).length,0);
});
test('random selection covers boundaries, empty pools, zero weights and invalid sources',()=>{
  assert.equal(randomPick([]),null);
  assert.equal(randomPick(knots,{random:()=>0}).id,'a');
  assert.equal(randomPick(knots,{random:()=>.99999999}).id,'c');
  assert.equal(randomPick(knots,{random:()=>0,weight:k=>k.id==='b'?1:0}).id,'b');
  assert.equal(randomPick(knots,{weight:()=>0}),null);
  assert.throws(()=>randomPick(knots,{weight:()=>-1}),/non-negative/);
  assert.throws(()=>randomPick(knots,{random:()=>1}),/Random source/);
});
test('weave output gives transparent counts and leaves input unchanged',()=>{
  const before=JSON.stringify(knots),config={type:'counter',filters:[{field:'available',operator:'eq',value:true}]};
  const output=runWeave(config,knots);
  assert.equal(output.inputCount,3);assert.equal(output.matchingCount,2);assert.equal(output.result,2);
  assert.equal(counter(knots),3);assert.equal(JSON.stringify(knots),before);
  assert.throws(()=>runWeave({type:'unknown'},knots),/Unknown weave/);
});
test('generated embeds are independent of DOM IDs and safe at HTML script boundaries',()=>{
  const config={id:'picker',name:'</script><img onerror=alert(1)>',type:'randomiser',source:'games',display:'title',filters:[],selectedIds:[],buttonLabel:'Pick'};
  const code=generateSnippet(config,{basePath:'../'});
  assert.ok(code.includes('"../knott/core/knott.js"'));assert.ok(code.includes('"../fabric/weaves/runtime.js"'));
  assert.ok(!code.includes('id="picker"'));assert.ok(code.includes('\\u003c/script\\u003e'));
  assert.equal((code.match(/<\/script>/g)||[]).length,2);
  const dataScript=code.match(/<script type="application\/json" data-knott-config>([\s\S]*?)<\/script>/)[1];
  assert.deepEqual(JSON.parse(dataScript),config);
  const moduleScript=code.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  const parsed=spawnSync(process.execPath,['--check','--input-type=module'],{input:moduleScript,encoding:'utf8'});
  assert.equal(parsed.status,0,parsed.stderr);
  assert.throws(()=>generateSnippet(config,{basePath:'https://example.com/'}),/relative path/);
});
test('embed folder paths remain relative module specifiers after normalisation',()=>{
  const config={name:'Counter',type:'counter',source:'games',display:'title',filters:[]};
  assert.ok(generateSnippet(config,{basePath:'site/'}).includes('from "./site/knott/core/knott.js"'));
  assert.ok(generateSnippet(config,{basePath:'  site  '}).includes('from "./site/fabric/weaves/runtime.js"'));
  assert.ok(generateSnippet(config,{basePath:'  ../  '}).includes('from "../knott/core/knott.js"'));
  assert.ok(generateSnippet(config,{basePath:'.'}).includes('from "./knott/core/knott.js"'));
  assert.throws(()=>generateSnippet(config,{basePath:'  https://example.com/  '}),/relative path/);
});

test('optional multiple randomiser results are unique, bounded and preserve the single-result contract',()=>{
  const before=structuredClone(knots),config={type:'randomiser',source:'games'};
  assert.equal(runWeave(config,knots,{random:()=>0}).result.id,'a');
  assert.equal(runWeave({...config,resultCount:1},[],{random:()=>0}).result,null);
  assert.deepEqual(runWeave({...config,resultCount:5},knots,{random:()=>0}).result.map(k=>k.id),['a','b','c']);
  assert.deepEqual(runWeave({...config,resultCount:3},[],{random:()=>0}).result,[]);
  assert.deepEqual(runWeave({...config,resultCount:3},knots,{random:()=>0,weight:k=>k.id==='b'?1:0}).result.map(k=>k.id),['b']);
  assert.deepEqual(knots,before);
  for(const resultCount of [0,101,1.5,'2',null])assert.throws(()=>runWeave({...config,resultCount},knots),/Result count/);
});
