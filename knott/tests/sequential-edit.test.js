import test from 'node:test';
import assert from 'node:assert/strict';
import {queueItems,focusedChanges,queueProgress} from '../workbench/sequential-edit.js';
const a={key:'a',kind:'record',record:{id:'a',title:'A'}},b={key:'b',kind:'record',record:{id:'b',title:'B'}},c={key:'c',kind:'draft',draft:{id:'c',originalId:null,data:{title:'C'}}};
test('queue follows the visible order and includes hidden selection snapshots last',()=>{
 const result=queueItems([c,b,a],['x','a','b'],[]);assert.deepEqual(result.map(i=>i.key),['a','b','c']);result[0].record.title='changed';assert.equal(a.record.title,'A');
});
test('queue rejects competing revisions and published rows with unfinished drafts',()=>{
 const revision={key:'d',kind:'draft',draft:{id:'draft-a',originalId:'a',data:{id:'a'}}};
 assert.throws(()=>queueItems([a,revision],['a'],[]),/one revision/);
 assert.throws(()=>queueItems([a],['a'],[revision.draft]),/unfinished revision/);
});
test('focused changes preserve untouched, nonselected and unchanged values',()=>{
 const before={title:'A',number:0,flag:false,list:['a'],notes:'keep',other:'keep'},after={title:'A',number:1,flag:false,list:['a','b'],other:'unwanted'};
 const result=focusedChanges(before,after,new Set(['number','title','flag','list','notes']));assert.deepEqual({...result},{number:{mode:'set',value:1},list:{mode:'set',value:['a','b']},notes:{mode:'clear'}});result.list.value.push('c');assert.deepEqual(after.list,['a','b']);
});
test('progress counts entries once and separates drafts, approvals and skips',()=>{
 const results=new Map([[0,'draft'],[1,'skipped']]);results.set(0,'ready');assert.deepEqual(queueProgress(results,3),{handled:2,drafts:0,ready:1,skipped:1});
});
