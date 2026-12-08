import test from 'node:test';
import assert from 'node:assert/strict';
import { monitorPublication } from '../core/publishing.js';

const sha='a'.repeat(40), url='https://github.com/owner/knott/actions/workflows/knott-publish.yml';
function fixture(read) {
  const queued=[],updates=[],cancelled=[];
  const repository={workflowUrl:()=>url,publication:read};
  const watcher=monitorPublication(repository,sha,{attempts:2,onChange:value=>updates.push(value),schedule:fn=>{queued.push(fn);return queued.length;},cancel:id=>cancelled.push(id)});
  return {queued,updates,cancelled,watcher};
}
test('status monitoring stops after a bounded wait and gives the workflow link',async()=>{
  let checks=0;
  const f=fixture(async()=>{checks++;return {sha,url,state:'waiting',label:'Waiting for publishing'};});
  await f.watcher.ready;assert.equal(f.updates[0].state,'waiting');assert.equal(f.queued.length,1);
  await f.queued[0]();assert.equal(checks,2);assert.equal(f.updates.at(-1).state,'check');assert.equal(f.updates.at(-1).url,url);assert.equal(f.queued.length,1);
});
test('status permission failure is an explicit fallback, with no retry',async()=>{
  const f=fixture(async()=>{const error=new Error('Forbidden');error.status=403;throw error;});
  await f.watcher.ready;assert.equal(f.updates[0].state,'check');assert.match(f.updates[0].detail,/Actions read/);assert.equal(f.queued.length,0);
});
test('cancelled monitoring ignores an outstanding response',async()=>{
  let resolve;
  const f=fixture(()=>new Promise(done=>{resolve=done;}));
  f.watcher.stop();resolve({sha,url,state:'published',label:'Published'});await f.watcher.ready;
  assert.equal(f.updates.length,0);assert.equal(f.queued.length,0);
});
test('published and failed outcomes stop monitoring immediately',async()=>{
  for(const state of ['published','failed','complete']) {
    const f=fixture(async()=>({sha,url,state}));await f.watcher.ready;
    assert.equal(f.updates[0].state,state);assert.equal(f.queued.length,0);
  }
});
