import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutState,resizePair} from '../workbench/loom-layout.js';
test('Loom layout preferences reject malformed, empty and impossible stored state',()=>{
  assert.deepEqual(layoutState(null).visible,['weaves','preview']);
  assert.deepEqual(layoutState({visible:[]}).visible,['weaves','preview']);
  const result=layoutState({visible:['preview','chains','unknown','chains'],widths:{'chains,preview':[15,85],'weaves,preview':[1,99],'chains,weaves':[Infinity,0]}});
  assert.deepEqual(result.visible,['chains','preview']);assert.deepEqual(result.widths['chains,preview'],[15,85]);assert.deepEqual(result.widths['weaves,preview'],[60,40]);assert.deepEqual(result.widths['chains,weaves'],[40,60]);
});
test('Loom resizing adjusts only adjacent panels and honours bounded widths',()=>{
  const initial=[35,40,25];assert.deepEqual(resizePair(initial,0,5),[40,35,25]);assert.deepEqual(initial,[35,40,25]);
  assert.deepEqual(resizePair([40,60],0,100,1000,['chains','weaves']),[74,26]);assert.deepEqual(resizePair([40,60],0,-100,1000,['chains','weaves']),[22,78]);assert.deepEqual(resizePair([40,60],0,20,400,['chains','weaves']),[40,60]);
});

test('Mobile layout preference is independent and legacy layouts receive a sensible active region',()=>{
  assert.equal(layoutState(null).mobile,'weaves');
  assert.equal(layoutState({visible:['chains','preview']}).mobile,'chains');
  assert.equal(layoutState({visible:['preview'],mobile:'unknown'}).mobile,'preview');
  assert.equal(layoutState({visible:['chains','weaves'],mobile:'preview'}).mobile,'preview');
});
