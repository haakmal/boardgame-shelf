import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GitHubRepository} from '../core/github.js';
import {sha256,coreUpdatePath,validateUpdatePackage,fetchCumulativeUpdate,reviewUpdate,installReviewedUpdate} from '../workbench/update-installation.js';
import {validateCatalogue,planUpdates,browserUpdatePath} from '../workbench/update-discovery.js';
const text=new TextEncoder(),hash=s=>sha256(text.encode(s));
const vp='knott/version.json',icon='knott/tests/device-offline/icon-192.png',manifest='knott/tests/device-offline/manifest.webmanifest',server='knott/server/storage.mjs';
const png=await readFile(new URL('./device-offline/icon-192.png',import.meta.url));
const oldPng=await readFile(new URL('./device-offline/icon-512.png',import.meta.url));
const versions=n=>JSON.stringify({version:`1.4.${n}`})+'\n';
const entry=(from,to,format=1)=>({kind:'checked',version:`1.4.${to}`,baseRelease:`1.4.${from}`,dataMigration:null,notes:'Fixture only',tag:`v1.4.${to}`,archive:'fixture.tar',manifest:'fixture.json',...(format===2?{browserFormat:2}:{})});
const file=async(path,before,source)=>({path,before:before===null?null:await hash(before),after:await hash(source),source});
const imageFile=async(before=oldPng,after=png)=>({path:icon,before:before===null?null:await sha256(before),after:await sha256(after),source:Buffer.from(after).toString('base64'),encoding:'base64'});
async function fixture(from=1,to=2,format=2,extra=[]){
  const release=entry(from,to,format);
  const pkg={format,release:release.version,baseRelease:release.baseRelease,dataMigration:null,files:[await file(vp,versions(from),versions(to)),...extra]};
  return {release,pkg};
}
async function payload(f){const body=JSON.stringify(f.pkg);return {body,release:{...f.release,browserSha256:await hash(body)}};}
const head='a'.repeat(40), tree='b'.repeat(40), commit='c'.repeat(40), newTree='d'.repeat(40), newBlob='e'.repeat(40);
// Exercise the real GitHub adapter. Simulate immutable tree/contents/blob reads and record all writes.
function destination({records=new Map([[vp,Buffer.from(versions(1))],[icon,oldPng]]),modes={},move=false,failBlob=false,rejectRef=false}={}){
  const calls=[];let current=head,reads=0;
  const blobs=new Map([...records].map(([p,b],i)=>[(i+1).toString(16).padStart(40,'0'),{p,b}]));
  const response=(value,status=200)=>new Response(JSON.stringify(value),{status});
  const repo=new GitHubRepository({owner:'owner',repo:'fixture',branch:'main',token:'fixture-token',fetcher:async(url,options)=>{
    const u=new URL(url),path=u.pathname.split('/repos/owner/fixture/')[1],method=options.method,body=options.body?JSON.parse(options.body):null;
    calls.push({path,method,body,ref:u.searchParams.get('ref')});assert.equal(options.headers.Authorization,'Bearer fixture-token');
    if(path==='git/ref/heads/main'){reads++;if(move&&reads===2)current='f'.repeat(40);return response({object:{sha:current}});}
    if(path.startsWith('git/commits/')&&method==='GET')return response({tree:{sha:tree}});
    if(path.startsWith('git/trees/')&&method==='GET')return response({tree:[...blobs].map(([sha,{p,b}])=>({path:p,sha,type:'blob',mode:modes[p]||'100644',size:b.length}))});
    if(path.startsWith('git/blobs/')&&method==='GET'){const b=blobs.get(path.split('/').at(-1)).b;return response({encoding:'base64',content:b.toString('base64').replace(/(.{60})/g,'$1\n')});}
    if(path.startsWith('contents/')){const p=decodeURIComponent(path.slice(9)),b=records.get(p);return b===undefined?response({},404):response({type:'file',encoding:'base64',content:b.toString('base64'),sha:'blob'});}
    if(path==='git/blobs'&&method==='POST')return failBlob?response({message:'Rejected'},422):response({sha:newBlob});
    if(path==='git/trees'&&method==='POST')return response({sha:newTree});
    if(path==='git/commits'&&method==='POST')return response({sha:commit});
    if(path==='git/refs/heads/main'&&method==='PATCH'){if(rejectRef)return response({message:'Branch moved'},422);current=body.sha;return response({object:{sha:current}});}
    throw Error(`${method} ${path}`);
  }});
  return {repo,calls,writes:()=>calls.filter(c=>c.method!=='GET')};
}
test('format 2 handles byte-verified PNGs and core text while preserving legacy boundaries',async()=>{
  const f=await fixture(1,2,2,[await imageFile(),await file(manifest,null,'{"name":"Example"}\n'),await file(server,null,'export {};\n')]);
  const validated=await validateUpdatePackage(f.pkg,f.release);assert.equal(validated.files.length,4);assert.equal(validated.files[1].encoding,'base64');assert.deepEqual(Buffer.from(validated.files[1].source,'base64'),png);
  const legacy=await fixture(1,2,1);assert.equal((await validateUpdatePackage(legacy.pkg,legacy.release)).files.length,1);
  for(const p of [icon,manifest,server]){assert.equal(coreUpdatePath(p,1),false);assert.equal(coreUpdatePath(p,2),true);}
  for(const p of ['knott/project.js','knott.yaml','package.json','index.html','data/games.yaml','fabric/themes/boardgames/icon-192.png','knott/releases/packages/1.4.2.json','knott/server/secrets.json','knott/server/.env','knott/tests/device-offline/photo.png','knott/tests/device-offline/../icon-192.png','.github/workflows/publish.yml'])assert.equal(coreUpdatePath(p),false,p);
});
test('rejects incorrect format, binary/text confusion, tampering, unsafe paths and malformed base64',async()=>{
  const f=await fixture(1,2,2,[await imageFile()]);
  const alterations=[p=>p.format=1,p=>p.files[1].source+='\n',p=>p.files[1].source='====',p=>p.files[1].source='iA==',p=>p.files[1].source='iB==',p=>p.files[1].source='A'.repeat(1300000),p=>p.files[1].after='0'.repeat(64),p=>delete p.files[1].encoding,p=>p.files[1].path='fabric/themes/boardgames/icon-192.png',p=>p.files[1].path=vp,p=>p.files[0].encoding='base64',p=>p.files[1].source='iVBORw0KGgoA',p=>p.files[1].path='knott/tests/device-offline/icon-a.png\n'];
  for(const alter of alterations){const p=structuredClone(f.pkg);alter(p);await assert.rejects(validateUpdatePackage(p,f.release));}
  await assert.rejects(validateUpdatePackage(f.pkg,entry(1,2,1)));
  const bad=await fixture(1,2,2,[{...await file(server,null,'text'),encoding:'base64'}]);await assert.rejects(validateUpdatePackage(bad.pkg,bad.release));
});
test('catalogue validates explicit format 2 and preserves contiguous install path',()=>{
  const e={...entry(1,2,2),browserSha256:'a'.repeat(64)};const list=validateCatalogue({format:1,releases:[e]});assert.equal(list[0].browserFormat,2);assert.equal(browserUpdatePath(planUpdates('1.4.1',list)).target.version,'1.4.2');
  for(const bad of [{...e,browserFormat:3},{...e,browserFormat:'2'},entry(1,2,2)])assert.throws(()=>validateCatalogue({format:1,releases:[bad]}));
});
test('mixed cumulative packages keep byte hash chains, public retrieval is credential-free',async()=>{
  const f1=await payload(await fixture(1,2,1));const f2=await payload(await fixture(2,3,2,[await imageFile()]));const f3=await payload(await fixture(3,4,2,[await imageFile(png,oldPng)]));
  const list=[f1,f2,f3];const fetcher=async(url,options)=>{assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.headers,undefined);return new Response(list.find(f=>url.endsWith(`${f.release.version}.json`)).body);};
  const pkg=await fetchCumulativeUpdate('1.4.1',list.map(f=>f.release),{fetcher});assert.equal(pkg.release,'1.4.4');const image=pkg.files.find(f=>f.path===icon);assert.equal(image.before,await sha256(oldPng));assert.equal(image.after,await sha256(oldPng));assert.deepEqual(Buffer.from(image.source,'base64'),oldPng);
  const bad=await payload(await fixture(3,4,2,[await imageFile(oldPng,png)]));list[2]=bad;await assert.rejects(fetchCumulativeUpdate('1.4.1',list.map(f=>f.release),{fetcher}),/checksum chain is broken/);
  await assert.rejects(fetchCumulativeUpdate('1.4.1',[{...f1.release,browserSha256:'0'.repeat(64)}],{fetcher}),/checksum mismatch/);
});
test('review and install mixed package with actual GitHub adapter: binary blob, one non-force commit',async()=>{
  const f=await fixture(1,2,2,[await imageFile(),await file(manifest,null,'{}\n'),await file(server,null,'export {};\n')]);const pkg=await validateUpdatePackage(f.pkg,f.release);const d=destination();const review=await reviewUpdate(d.repo,pkg);
  assert.equal(d.writes().length,0);assert.ok(review.files.every(f=>f.status==='ready'));assert.equal(review.files[1].base,oldPng.toString('base64'));
  const receipt=await installReviewedUpdate(d.repo,review);assert.equal(receipt.sha,commit);assert.equal(receipt.files,4);
  const writes=d.writes();assert.deepEqual(writes.map(c=>c.path),['git/blobs','git/trees','git/commits','git/refs/heads/main']);assert.deepEqual(writes[0].body,{encoding:'base64',content:png.toString('base64')});
  assert.deepEqual(writes[1].body.tree.find(f=>f.path===icon),{path:icon,mode:'100644',type:'blob',sha:newBlob});assert.equal(writes[1].body.tree.find(f=>f.path===server).content,'export {};\n');assert.deepEqual(writes[2].body.parents,[head]);assert.deepEqual(writes[3].body,{sha:commit,force:false});
});
test('binary conflicts, symlinks, executable blobs, stale head and upload failure block ref changes',async()=>{
  const f=await fixture(1,2,2,[await imageFile()]);const pkg=await validateUpdatePackage(f.pkg,f.release);
  for(const d of [destination({records:new Map([[vp,Buffer.from(versions(1))],[icon,Buffer.from('custom')]])}),destination({modes:{[icon]:'120000'}}),destination({modes:{[icon]:'100755'}})]){const review=await reviewUpdate(d.repo,pkg);assert.ok(review.files.some(f=>f.status==='conflict'));await assert.rejects(installReviewedUpdate(d.repo,review),/conflicts/);assert.equal(d.writes().length,0);}
  const moved=destination({move:true});await assert.rejects(installReviewedUpdate(moved.repo,await reviewUpdate(moved.repo,pkg)),/changed after review/);assert.equal(moved.writes().length,0);
  const failed=destination({failBlob:true});await assert.rejects(installReviewedUpdate(failed.repo,await reviewUpdate(failed.repo,pkg)),/Rejected/);assert.deepEqual(failed.writes().map(c=>c.path),['git/blobs']);
  const rejected=destination({rejectRef:true});await assert.rejects(installReviewedUpdate(rejected.repo,await reviewUpdate(rejected.repo,pkg)),/branch moved/i);assert.equal(rejected.writes().at(-1).body.force,false);
});
test('binary addition, already-applied bytes and text-only publication stay distinct',async()=>{
  const f=await fixture(1,2,2,[await imageFile(null)]);const pkg=await validateUpdatePackage(f.pkg,f.release);const d=destination({records:new Map([[vp,Buffer.from(versions(1))]])});assert.equal((await reviewUpdate(d.repo,pkg)).files[1].status,'ready');
  const applied=destination({records:new Map([[vp,Buffer.from(versions(2))],[icon,png]])});const reviewed=await reviewUpdate(applied.repo,pkg);assert.ok(reviewed.files.every(f=>f.status==='already-applied'));assert.equal((await installReviewedUpdate(applied.repo,reviewed)).files,0);assert.equal(applied.writes().length,0);
  const t=destination();await t.repo.commit([{path:vp,base:versions(1),source:versions(2)}],'Text only');assert.deepEqual(t.writes().map(c=>c.path),['git/trees','git/commits','git/refs/heads/main']);
});
