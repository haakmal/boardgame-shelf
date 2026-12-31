import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {installedRelease,catalogueURL,compareReleases,validateCatalogue,planUpdates,fetchReleaseCatalogue,releasePage,updatePreference,createUpdateDiscovery,browserUpdatePath} from '../workbench/update-discovery.js';
const release=(version,baseRelease,extra={})=>({version,baseRelease,kind:'checked',notes:'Maintenance.',tag:`v${version}`,archive:`knott-${version}.tar`,manifest:`knott-${version}-update.json`,dataMigration:null,...extra});
const catalogue=(...releases)=>({format:1,releases});
test('stable version matches status and browser discovery',async()=>{
  const version=JSON.parse(await readFile(new URL('../version.json',import.meta.url),'utf8')).version;
  assert.equal(version,'1.5.0');
  assert.equal(installedRelease,version);
  assert.ok((await readFile(new URL('../index.html',import.meta.url),'utf8')).includes(`Knott ${version}</span>`));
  assert.equal(planUpdates(version,[]).latest,null);
});
test('numeric versions and explicit prerequisites determine the sequence',()=>{
  assert.equal(compareReleases('04.9.4','04.17'),-1);assert.equal(compareReleases('04.17.10','04.17.2'),1);
  const list=validateCatalogue(catalogue(release('04.18','04.17.1',{kind:'manual',dataMigration:'Manual migration'}),release('04.17.1','04.17')));
  const result=planUpdates('04.17',list);assert.equal(result.latest.version,'04.18');assert.equal(result.next.version,'04.17.1');assert.deepEqual(result.steps.map(r=>r.version),['04.17.1','04.18']);assert.equal(result.gap,false);
  assert.equal(planUpdates('04.18',list).latest,null);assert.equal(planUpdates('04.16.1',list).gap,true);assert.equal(planUpdates('04.16.1',list).next,null);
  assert.equal(planUpdates('04.17',[]).latest,null);
});
test('rejects ambiguous paths, malformed metadata, unsafe assets and undeclared migrations',()=>{
  for(const value of [catalogue(release('04.17.1','04.17'),release('04.18','04.17')),catalogue(release('04.17','04.18')),catalogue(release('04.17.0','04.17')),catalogue(release('04.18','04.17',{tag:'../../evil'})),catalogue(release('04.18','04.17',{manifest:'https://other.example/m'})),catalogue(release('04.18','04.17',{dataMigration:'migrate'})),catalogue(release('04.18','04.17',{dataMigration:undefined})),{format:2,releases:[]}])assert.throws(()=>validateCatalogue(value));
  assert.equal(releasePage(validateCatalogue(catalogue(release('04.17.1','04.17')))[0]),'https://github.com/haakmal/knott/releases/tag/v04.17.1');
});
test('fetch only reads the fixed public catalogue with no credentials, referrer or redirects',async()=>{
  const releases=await fetchReleaseCatalogue({fetcher:async(url,opts)=>{assert.equal(url,catalogueURL);assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.equal(opts.headers,undefined);return {ok:true,text:async()=>JSON.stringify(catalogue(release('04.17.1','04.17')))};}});
  assert.equal(releases[0].version,'04.17.1');
  await assert.rejects(fetchReleaseCatalogue({fetcher:async()=>({ok:false,status:404})}),/HTTP 404/);
  await assert.rejects(fetchReleaseCatalogue({fetcher:async()=>({ok:true,text:async()=>'{broken'})}),/not valid JSON/);
  await assert.rejects(fetchReleaseCatalogue({fetcher:async()=>({ok:true,text:async()=> 'x'.repeat(262145)})}),/too large/);
  await assert.rejects(fetchReleaseCatalogue({timeout:5,fetcher:(_url,{signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError'))))}),/aborted/);
});
test('automatic preference is project-scoped and storage failure remains non-fatal',()=>{
  const map=new Map(),storage=()=>({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)});const a=updatePreference('a',storage);assert.equal(a.automatic,true);assert.equal(a.setAutomatic(false),true);assert.equal(updatePreference('a',storage).automatic,false);assert.equal(updatePreference('b',storage).automatic,true);
  const unavailable=updatePreference('a',()=>{throw Error('unavailable')});assert.equal(unavailable.setAutomatic(false),false);assert.equal(unavailable.automatic,false);
});
test('coalesces concurrent checks, reports failure and permits retry',async()=>{
  let calls=0,finish,states=[];const d=createUpdateDiscovery({installed:'04.17',load:()=>{calls++;return new Promise((resolve,reject)=>finish={resolve,reject});},onChange:s=>states.push(s.status)});
  const first=d.check();assert.equal(first,d.check());await Promise.resolve();finish.reject(Error('offline'));await first;assert.equal(d.state.status,'error');assert.equal(calls,1);
  const second=d.check();await Promise.resolve();finish.resolve(validateCatalogue(catalogue(release('04.17.1','04.17'))));await second;assert.equal(d.state.plan.next.version,'04.17.1');assert.deepEqual(states,['checking','error','checking','ready']);
});

test('browser path stops at the first manual or unavailable package and never jumps a catalogue gap',async()=>{
  const {browserUpdatePath,maxUpdateSteps}=await import('../workbench/update-discovery.js');
  const checked={browserSha256:'a'.repeat(64)};
  for(const barrier of [release('04.19.3','04.19.2',{kind:'manual',dataMigration:'manual'}),release('04.19.3','04.19.2')]){
    const plan=planUpdates('04.19.1',validateCatalogue(catalogue(release('04.19.2','04.19.1',checked),barrier,release('04.19.4','04.19.3',checked))));
    const path=browserUpdatePath(plan);assert.equal(path.target.version,'04.19.2');assert.equal(path.blocked.version,'04.19.3');assert.equal(path.steps.length,1);
    assert.equal(browserUpdatePath(planUpdates('04.19.2',validateCatalogue(catalogue(barrier)))).target,null);
  }
  const gap=planUpdates('04.19.1',validateCatalogue(catalogue(release('04.19.2','04.19.1',checked),release('04.19.4','04.19.3',checked))));assert.equal(gap.gap,true);assert.equal(browserUpdatePath(gap).target.version,'04.19.2');
  const many=Array.from({length:maxUpdateSteps+1},(_,i)=>release(`04.19.${i+2}`,`04.19.${i+1}`,checked));assert.equal(browserUpdatePath(planUpdates('04.19.1',validateCatalogue(catalogue(...many)))).steps.length,maxUpdateSteps);
});

test('1.5.0 is discoverable from 1.4.1 but is a checked terminal-only edge',()=>{
 const releases=validateCatalogue(catalogue(release('1.5.0','1.4.1',{archive:'knott-1.5.0-responsive-applications-update.tar'})));
 const plan=planUpdates('1.4.1',releases);assert.equal(plan.next.version,'1.5.0');assert.equal(plan.gap,false);assert.equal(browserUpdatePath(plan).target,null);assert.equal(browserUpdatePath(plan).blocked.version,'1.5.0');assert.equal(planUpdates(installedRelease,releases).latest,null);
});
