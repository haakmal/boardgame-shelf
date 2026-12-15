import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createKnott} from '../core/knott.js';
import {createSitePublisher,directPublishingPreference} from '../core/site-publisher.js';
import {GitHubRepository} from '../core/github.js';
import {createProjectAccess,makeAuthentication,projectAuthentication} from '../workbench/local-lock.js';
const base='https://example.test/shelf/';
const destination={owner:'owner',repo:'shelf',branch:'main'};
const token='test-only-secret';
const store=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),map};};
async function fixture({failure}={}){
  const fixtureRoot=new URL('./fixtures/project/',import.meta.url);
  const paths=['knott.yaml','data/schemas/games.yaml','data/schemas/plays.yaml','data/strings/games.yaml','data/strings/plays.yaml','fabric/weaves/saved.yaml'];
  const published=new Map(await Promise.all(paths.map(async path=>[path,await readFile(new URL(path,fixtureRoot),'utf8')]))), remote=new Map(published);
  const storage=store(), draftStorage=store(), calls=[], notifications=[];
  let credentials={...destination,token}, head='a'.repeat(40), tree=[];
  const client=createKnott({base,storage:draftStorage,fetcher:async url=>{const path=new URL(url).pathname.slice('/shelf/'.length);return {ok:published.has(path),status:published.has(path)?200:404,text:async()=>published.get(path)};}});
  const preference=directPublishingPreference(base,storage);preference.set(destination);
  const response=(status,data)=>({ok:status>=200&&status<300,status,json:async()=>data});
  const repository=keys=>new GitHubRepository({...keys,fetcher:async(url,options)=>{
    const path=new URL(url).pathname.replace('/repos/owner/shelf/',''), body=options.body?JSON.parse(options.body):null;
    calls.push({path,method:options.method,body});
    if(failure==='unauthorized')return response(401,{message:'Bad credentials'});
    if(path==='git/ref/heads/main')return response(200,{object:{sha:head}});
    if(path.startsWith('contents/')){const file=decodeURIComponent(path.slice(9));return remote.has(file)?response(200,{type:'file',encoding:'base64',content:Buffer.from(remote.get(file)).toString('base64')}):response(404,{});}
    if(path===`git/commits/${head}`)return response(200,{tree:{sha:'tree-one'}});
    if(path==='git/trees'){tree=body.tree;return response(201,{sha:'tree-two'});}
    if(path==='git/commits')return response(201,{sha:'b'.repeat(40)});
    if(path==='git/refs/heads/main'){
      if(failure==='uncertain')throw new Error('Network timeout');
      if(failure==='forbidden')return response(403,{message:'Forbidden'});
      for(const file of tree)remote.set(file.path,file.content);head=body.sha;return response(200,{object:{sha:head}});
    }
    throw new Error(`Unexpected ${path}`);
  }});
  const publisher=createSitePublisher({client,project:base,storage,session:()=>({load:()=>credentials}),repository,monitor:(repo,sha,options)=>{notifications.push(sha);options.onChange({state:'published'});}});
  async function play(){const start=await publisher.begin('plays');const result=await client.add('plays',{game_id:'azul',date:'2026-12-09',players:2});return publisher.finish(start,result,'create');}
  return {client,storage,remote,preference,publisher,calls,play,notifications,credentials(value){credentials=value;}};
}
test('opt-in is scoped to repository and branch; no access key is returned',async()=>{
  const f=await fixture();assert.deepEqual(f.publisher.connection(),{enabled:true,available:true,destination});
  assert.ok(!JSON.stringify(f.publisher.connection()).includes(token));
  f.credentials(null);const receipt=await f.play();assert.ok(receipt);await assert.rejects(f.publisher.push(receipt),{code:'NO_ACCESS_KEY'});assert.equal(f.calls.length,0);assert.equal(f.client.changes().length,1);
  f.credentials({...destination,branch:'other',token});await assert.rejects(f.publisher.push(receipt),{code:'NO_ACCESS_KEY'});
  f.preference.set(null);assert.equal(await f.publisher.begin('plays'),null);await assert.rejects(f.publisher.push(receipt),{code:'DISABLED'});
});
test('direct push commits only the exact Input draft, retaining an unrelated saved weave',async()=>{
  const f=await fixture();await f.client.stageFile('fabric/weaves/saved.yaml','[]\n');const receipt=await f.play();assert.ok(receipt);assert.equal(f.publisher.preview(receipt).ready,true);
  const state=[];const result=await f.publisher.push(receipt,{onPublication:s=>state.push(s.state)});
  assert.equal(result.acknowledged,true);assert.equal(result.files,1);assert.deepEqual(state,['published']);assert.equal(f.notifications.length,1);
  assert.deepEqual(f.client.changes().map(v=>v.path),['fabric/weaves/saved.yaml']);
  assert.deepEqual(f.calls.find(c=>c.path==='git/trees').body.tree.map(v=>v.path),['data/strings/plays.yaml']);
  assert.match(f.remote.get('data/strings/plays.yaml'),/2026-12-09/);
  await assert.rejects(f.publisher.push(receipt),{code:'REVIEW_REQUIRED'});
});
test('pre-existing edits in the same file and referenced data cannot be swept into a push',async()=>{
  const f=await fixture();await f.client.add('plays',{game_id:'root',date:'2026-12-08'});assert.equal(await f.play(),null);
  const g=await fixture();await g.client.update('games','azul',{title:'Changed'});assert.equal(await g.play(),null);assert.equal(g.calls.length,0);
});
test('post-save changes and remote dependency changes block direct commits',async()=>{
  const f=await fixture();const receipt=await f.play();await f.client.add('plays',{game_id:'root',date:'2026-12-08'});await assert.rejects(f.publisher.push(receipt),{code:'REVIEW_REQUIRED'});assert.equal(f.calls.length,0);
  const g=await fixture();const r=await g.play();g.remote.set('data/schemas/games.yaml',g.remote.get('data/schemas/games.yaml')+'\n# newer\n');await assert.rejects(g.publisher.push(r),{code:'CONFLICT'});assert.ok(g.calls.every(c=>c.method==='GET'));assert.equal(g.client.changes().length,1);
});
test('remote target conflict, rejected access key and permission failure retain drafts',async()=>{
  const f=await fixture();const receipt=await f.play();f.remote.set('data/strings/plays.yaml',f.remote.get('data/strings/plays.yaml')+'\n# remote\n');await assert.rejects(f.publisher.push(receipt),{code:'CONFLICT'});assert.ok(f.calls.every(c=>c.method==='GET'));
  for(const [failure,status] of [['unauthorized',401],['forbidden',403]]){const g=await fixture({failure});const r=await g.play();await assert.rejects(g.publisher.push(r),{status});assert.equal(g.client.changes().length,1);}
});
test('uncertain outcomes retain the draft and block automatic or repeated direct push',async()=>{
  const f=await fixture({failure:'uncertain'});const r=await f.play();await assert.rejects(f.publisher.push(r),{code:'UNCERTAIN'});const count=f.calls.length;await assert.rejects(f.publisher.push(r),{code:'REVIEW_REQUIRED'});assert.equal(f.calls.length,count);assert.equal(f.client.changes().length,1);
});
test('project login applies to independent browsers; sign out and verifier rotation invalidate sessions',async()=>{
  const auth=await makeAuthentication('admin','unique test passphrase');
  assert.equal(projectAuthentication({}),null);assert.equal(projectAuthentication({workbench:{authentication:auth}}),auth);
  assert.throws(()=>projectAuthentication({workbench:{authentication:{enabled:true}}}),/verifier/);
  assert.ok(!JSON.stringify(auth).includes('unique test passphrase'));
  const session=store(),first=createProjectAccess({project:base,authentication:auth,session});
  assert.equal(first.signedIn(),false);assert.equal(await first.signIn('admin','wrong'),false);assert.equal(await first.signIn('wrong','unique test passphrase'),false);
  assert.equal(await first.signIn('admin','unique test passphrase'),true);
  assert.equal(createProjectAccess({project:base,authentication:auth,session}).signedIn(),true);
  assert.equal(createProjectAccess({project:base,authentication:auth,session:store()}).signedIn(),false);
  assert.equal(createProjectAccess({project:'https://example.test/other/',authentication:auth,session}).signedIn(),false);
  const next=await makeAuthentication('admin','unique test passphrase');assert.notEqual(next.salt,auth.salt);
  assert.equal(createProjectAccess({project:base,authentication:next,session}).signedIn(),false);
  first.signOut();assert.equal(first.signedIn(),false);
});

test('remembered Workbench access is opt-in, scoped to the verifier and independent of repository credentials',async()=>{
  const authentication=await makeAuthentication('admin','unique test passphrase');
  const device=store(), session=store();
  const create=(overrides={})=>createProjectAccess({project:base,authentication,device,session,...overrides});
  const first=create();assert.equal(await first.signIn('admin','wrong',{remember:true}),false);assert.equal(device.map.size,0);
  assert.equal(await first.signIn('admin','unique test passphrase',{remember:true}),true);assert.equal(device.map.size,1);assert.equal(session.map.size,0);
  assert.ok(!JSON.stringify([...device.map]).includes('unique test passphrase'));
  assert.equal(create({session:store()}).signedIn(),true);
  assert.equal(create({project:'https://example.test/other/'}).signedIn(),false);
  const rotated=await makeAuthentication('admin','another unique passphrase');assert.equal(create({authentication:rotated}).signedIn(),false);
  const fresh=create({session:store()});assert.equal(await fresh.signIn('admin','unique test passphrase'),true);assert.equal(device.map.size,0);
  assert.equal(create({session:store()}).signedIn(),false);
  await first.signIn('admin','unique test passphrase',{remember:true});
  device.setItem('repository-token','unchanged');first.signOut();assert.equal(create({session:store()}).signedIn(),false);assert.equal(device.getItem('repository-token'),'unchanged');
});
test('remembering falls back to the tab when persistent storage is unavailable',async()=>{
  const authentication=await makeAuthentication('admin','unique test passphrase');const session=store();
  const device={getItem:()=>null,removeItem(){},setItem(){throw new Error('blocked');}};
  const access=createProjectAccess({project:base,authentication,device,session});
  assert.equal(await access.signIn('admin','unique test passphrase',{remember:true}),true);assert.match(access.warning,/tab only/);assert.equal(session.map.size,1);
  access.signOut();assert.equal(session.map.size,0);
});
