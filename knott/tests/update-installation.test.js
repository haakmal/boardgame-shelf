import test from 'node:test';
import assert from 'node:assert/strict';
import {sha256,coreUpdatePath,validateUpdatePackage,fetchUpdatePackage,reviewUpdate,installReviewedUpdate} from '../workbench/update-installation.js';
import {validateCatalogue} from '../workbench/update-discovery.js';
const enc=new TextEncoder(),hash=s=>sha256(enc.encode(s));
const old='{"version":"04.17.1"}\n',next='{"version":"04.17.2"}\n',file='knott/version.json',added='knott/updates/04.17.2.md',head='a'.repeat(40),treeSha='b'.repeat(40),blobSha='c'.repeat(40);
const release={version:'04.17.2',baseRelease:'04.17.1',kind:'checked',dataMigration:null,notes:'Test',tag:'v04.17.2',archive:'update.tar',manifest:'manifest.json'};
async function fixture(){return {format:1,release:release.version,baseRelease:release.baseRelease,dataMigration:null,files:[{path:file,before:await hash(old),after:await hash(next),source:next},{path:added,before:null,after:await hash('notes\n'),source:'notes\n'}]};}
function repo({source=old,mode='100644',truncated=false,writeHead=head}={}){const writes=[];return {repository:'owner/target',branch:'main',writes,async connect(){return {head};},async request(path){if(path.startsWith('git/commits/'))return {tree:{sha:treeSha}};if(path.startsWith('git/trees/'))return {truncated,tree:[{path:file,type:'blob',mode,sha:blobSha}]};if(path.startsWith('git/blobs/'))return {encoding:'base64',content:Buffer.from(source).toString('base64')};throw Error(path);},async commit(changes,message,{beforeWrite}){await beforeWrite(writeHead);writes.push({changes,message});return {sha:'d'.repeat(40),files:changes.length};}};}
test('browser packages are limited to checked core text files and verified against replacement hashes',async()=>{
  const f=await fixture();assert.equal((await validateUpdatePackage(f,release)).files.length,2);
  for(const path of ['CHANGELOG.md','knott.yaml','index.html','data/games.yaml','fabric/themes/editorial/index.html','fabric/media/a.jpg','fabric/weaves/saved.yaml','knott/releases/catalogue.json','.github/workflows/test.yml','knott/core/../project.js','knott/project.js'])assert.equal(coreUpdatePath(path),false,path);
  for(const alter of [f=>f.files[1].source='tampered',f=>f.files[1].path='data/recipes.yaml',f=>f.files[1].path=file,f=>f.dataMigration='manual',f=>f.release='04.18',f=>f.files.shift()]){const value=structuredClone(f);alter(value);await assert.rejects(validateUpdatePackage(value,release));}
});
test('public payload fetch is credential-free and fails on a mismatched catalogue hash',async()=>{
  const raw=JSON.stringify(await fixture()),browserSha256=await hash(raw),r={...release,browserSha256};
  const fetcher=async(url,opts)=>{assert.equal(url,'https://raw.githubusercontent.com/haakmal/knott/main/knott/releases/packages/04.17.2.json');assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');assert.equal(opts.headers,undefined);return new Response(raw);};
  assert.equal(validateCatalogue({format:1,releases:[r]})[0].browserSha256,browserSha256);
  assert.equal((await fetchUpdatePackage(r,{fetcher})).release,r.version);
  await assert.rejects(fetchUpdatePackage({...r,browserSha256:'0'.repeat(64)},{fetcher}),/checksum/);
  await assert.rejects(fetchUpdatePackage(release,{fetcher}),/manual/);
});
test('review reads pinned Git objects and commit remains separate, guarded and bound to the reviewed head',async()=>{
  const pkg=await validateUpdatePackage(await fixture(),release),r=repo(),review=await reviewUpdate(r,pkg);
  assert.deepEqual(review.files.map(f=>f.status),['ready','ready']);assert.equal(r.writes.length,0);
  await installReviewedUpdate(r,review);assert.equal(r.writes.length,1);assert.equal(r.writes[0].message,'Update Knott to 04.17.2');assert.equal(r.writes[0].changes[0].base,old);
  const moved=repo({writeHead:'f'.repeat(40)});await assert.rejects(installReviewedUpdate(moved,await reviewUpdate(moved,pkg)),/changed after review/);assert.equal(moved.writes.length,0);
  await assert.rejects(installReviewedUpdate(r,review,{guard:()=>{throw Error('pending edits');}}),/pending edits/);assert.equal(r.writes.length,1);
});
test('modified files, symlinks, wrong versions and truncated trees cannot be installed',async()=>{
  const pkg=await validateUpdatePackage(await fixture(),release);
  for(const options of [{source:'custom'},{mode:'120000'},{mode:'100755'},{source:next}]){const r=repo(options),review=await reviewUpdate(r,pkg);assert.ok(review.files.some(f=>f.status==='conflict'));await assert.rejects(installReviewedUpdate(r,review),/conflicts/);assert.equal(r.writes.length,0);}
  await assert.rejects(reviewUpdate(repo({truncated:true}),pkg),/incomplete/);
});

test('actual GitHub adapter builds one non-force commit against the reviewed head',async()=>{
  const {GitHubRepository}=await import('../core/github.js');const pkg=await validateUpdatePackage(await fixture(),release);
  const calls=[],commitSha='d'.repeat(40),newTree='e'.repeat(40);
  const r=new GitHubRepository({owner:'owner',repo:'target',branch:'main',token:'test-token',fetcher:async(url,opts)=>{
    const path=url.split('/repos/owner/target/')[1];calls.push({path,method:opts.method,body:opts.body&&JSON.parse(opts.body)});assert.equal(opts.headers.Authorization,'Bearer test-token');
    const respond=(data,status=200)=>({ok:status<400,status,json:async()=>data});
    if(path==='git/ref/heads/main')return respond({object:{sha:head}});
    if(path===`git/commits/${head}`)return respond({tree:{sha:treeSha}});
    if(path===`git/trees/${treeSha}?recursive=1`)return respond({tree:[{path:file,type:'blob',mode:'100644',sha:blobSha}]});
    if(path===`git/blobs/${blobSha}`)return respond({encoding:'base64',content:Buffer.from(old).toString('base64')});
    if(path.startsWith(`contents/${file}?`))return respond({type:'file',encoding:'base64',content:Buffer.from(old).toString('base64'),sha:blobSha});
    if(path.startsWith(`contents/${added}?`))return respond({},404);
    if(path==='git/trees')return respond({sha:newTree});if(path==='git/commits')return respond({sha:commitSha});if(path==='git/refs/heads/main')return respond({object:{sha:commitSha}});throw Error(path);
  }});
  const review=await reviewUpdate(r,pkg);assert.ok(calls.every(c=>c.method==='GET'));
  const result=await installReviewedUpdate(r,review);assert.equal(result.sha,commitSha);assert.equal(result.files,2);
  const writes=calls.filter(c=>c.method!=='GET');assert.deepEqual(writes.map(c=>c.method),['POST','POST','PATCH']);assert.deepEqual(writes[1].body.parents,[head]);assert.deepEqual(writes[2].body,{sha:commitSha,force:false});assert.equal(writes[0].body.tree[0].content,next);
});

test('progress reports real file checks and commit stages, including conflicts',async()=>{
  const pkg=await validateUpdatePackage(await fixture(),release),events=[],r=repo();
  const report=e=>events.push(e);
  const review=await reviewUpdate(r,pkg,{onProgress:report});
  assert.deepEqual(events,[{stage:'repository'},{stage:'files',checked:0,total:2},{stage:'files',checked:1,total:2},{stage:'files',checked:2,total:2}]);
  events.length=0;await installReviewedUpdate(r,review,{onProgress:report});assert.deepEqual(events,[{stage:'recheck'},{stage:'commit'}]);
  events.length=0;const conflict=await reviewUpdate(repo({mode:'120000'}),pkg,{onProgress:report});assert.equal(conflict.files[0].status,'conflict');assert.deepEqual(events.at(-1),{stage:'files',checked:2,total:2});
  const raw=JSON.stringify(await fixture());events.length=0;
  await fetchUpdatePackage({...release,browserSha256:await hash(raw)},{fetcher:async()=>new Response(raw),onProgress:report});assert.deepEqual(events,[{stage:'download'},{stage:'verify'}]);
});

async function cumulativeFixture({breakChain=false,unsafe=false}={}){
  const first=await fixture();
  const final='{"version":"04.17.3"}\n',newer='updated notes\n';
  const second={format:1,release:'04.17.3',baseRelease:'04.17.2',dataMigration:null,files:[
    {path:file,before:await hash(next),after:await hash(final),source:final},
    {path:unsafe?'data/recipes.yaml':added,before:await hash(breakChain?'wrong':'notes\n'),after:await hash(newer),source:newer},
    {path:'knott/core/example.js',before:null,after:await hash('export {};'),source:'export {};'}]};
  const raw=[JSON.stringify(first),JSON.stringify(second)];
  const entries=[{...release,browserSha256:await hash(raw[0])},{...release,version:second.release,baseRelease:second.baseRelease,browserSha256:await hash(raw[1])}];
  const fetcher=async(url,opts)=>{assert.equal(opts.credentials,'omit');return new Response(raw[url.endsWith('04.17.2.json')?0:1]);};
  return {entries,fetcher,final,newer};
}
test('cumulative preparation collapses additions and repeated replacements into one guarded commit',async()=>{
  const {fetchCumulativeUpdate}=await import('../workbench/update-installation.js');
  const {entries,fetcher,final,newer}=await cumulativeFixture(),events=[];
  const pkg=await fetchCumulativeUpdate('04.17.1',entries,{fetcher,onProgress:e=>events.push(e)});
  assert.equal(pkg.files.length,3);assert.equal(pkg.baseRelease,'04.17.1');assert.equal(pkg.release,'04.17.3');assert.deepEqual(pkg.releases.map(r=>r.version),['04.17.2','04.17.3']);
  assert.equal(pkg.files[0].before,await hash(old));assert.equal(pkg.files[0].source,final);assert.equal(pkg.files[1].before,null);assert.equal(pkg.files[1].source,newer);assert.deepEqual(events.map(e=>[e.stage,e.step,e.steps]),[['download',1,2],['verify',1,2],['download',2,2],['verify',2,2]]);
  const r=repo(),review=await reviewUpdate(r,pkg);assert.equal(r.writes.length,0);assert.equal(review.releases.length,2);assert.equal(review.files.every(f=>f.status==='ready'),true);
  await installReviewedUpdate(r,review);assert.equal(r.writes.length,1);assert.equal(r.writes[0].message,'Update Knott to 04.17.3');assert.equal(r.writes[0].changes.length,3);
  const stale=repo({source:next});assert.equal((await reviewUpdate(stale,pkg)).files[0].status,'conflict');
  const changed=repo({writeHead:'f'.repeat(40)});await assert.rejects(installReviewedUpdate(changed,await reviewUpdate(changed,pkg)),/changed after review/);assert.equal(changed.writes.length,0);
});
test('cumulative preparation rejects broken hashes, gaps, unavailable packages and manual boundaries without partial results',async()=>{
  const {fetchCumulativeUpdate}=await import('../workbench/update-installation.js');
  const good=await cumulativeFixture(),bad=await cumulativeFixture({breakChain:true}),unsafe=await cumulativeFixture({unsafe:true});
  await assert.rejects(fetchCumulativeUpdate('04.17.1',bad.entries,{fetcher:bad.fetcher}),/checksum chain is broken/);
  await assert.rejects(fetchCumulativeUpdate('04.17.1',unsafe.entries,{fetcher:unsafe.fetcher}),/Unsafe/);
  for(const entries of [[good.entries[1]],[...good.entries].reverse(),[good.entries[0],{...good.entries[1],kind:'manual',dataMigration:'migration'}],[good.entries[0],{...good.entries[1],browserSha256:undefined}]]){
    let called=false;await assert.rejects(fetchCumulativeUpdate('04.17.1',entries,{fetcher:()=>{called=true;throw Error('unexpected');}}),/not continuous/);assert.equal(called,false);
  }
  await assert.rejects(fetchCumulativeUpdate('04.17.1',good.entries,{fetcher:async(url,opts)=>url.endsWith('04.17.3.json')?new Response('',{status:404}):good.fetcher(url,opts)}),/04.17.3.*HTTP 404.*No update was applied/);
  await assert.rejects(fetchCumulativeUpdate('04.17.1',[good.entries[0],{...good.entries[1],browserSha256:'0'.repeat(64)}],{fetcher:good.fetcher}),/checksum mismatch/);
});
