import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp, readFile, writeFile, rm, readdir} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {publish} from '../publish.mjs';
import {createKnott} from '../core/knott.js';
import {pageCompiledIndex} from '../core/compiled.js';
import {parse, stringify} from '../core/yaml.js';
import {copyProjectFixture} from './project-fixture.js';

const base = 'https://example.test/renamed-fork/';
const data = 'data/strings/games.yaml', schema = 'data/schemas/games.yaml';
const decodeAttr = value=>value.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
const indexFrom = html=>JSON.parse(decodeAttr(html.match(/<meta name="knott-compiled" content="([^"]*)">/)[1]));
const artifactPath = digest=>`knott/compiled/${digest}.json`;
const sha = body=>createHash('sha256').update(body).digest('hex');
const memoryStorage = ()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};
const records = Array.from({length:77},(_,i)=>({id:`game-${i}`,title:`Game ${i}`,min_players:1,max_players:4,categories:['strategy','family'],available:false,notes:'A note with <html> & "quotes".'}));
async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(),'knott-compiled-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await copyProjectFixture(root);
  const manifest=parse(await readFile(path.join(root,'knott.yaml'),'utf8'));
  // A large catalogue without generating dozens of unrelated detail pages.
  manifest.strings.games.publish.enabled=false;
  await writeFile(path.join(root,'knott.yaml'),stringify(manifest));
  await writeFile(path.join(root,data),'# Preserve this authored comment.\n'+stringify(records));
  await writeFile(path.join(root,"data/strings/plays.yaml"),"[]\n");
  const build=async()=>{await publish({root,baseURL:base});return indexFrom(await readFile(path.join(root,'dist/index.html'),'utf8'));};
  const index=await build();
  const requests=[], overrides=new Map();
  const fetcher=async(url,options)=>{
    const relative=decodeURIComponent(new URL(url).pathname.slice(new URL(base).pathname.length));
    requests.push({relative,cache:options.cache});
    let body=overrides.get(relative);
    if(!overrides.has(relative))try{body=await readFile(path.join(root,'dist',relative),'utf8');}catch(e){if(e.code!=='ENOENT')throw e;}
    return {ok:body!==undefined&&body!==null,status:body==null?404:200,text:async()=>body};
  };
  const client=(options={})=>createKnott({base,fetcher,storage:null,diagnostics:true,compiled:index,...options});
  return {root,manifest,build,index,requests,overrides,fetcher,client};
}

test('publisher emits deterministic content-addressed snapshots, no source modification, no editor marker',async t=>{
  const f=await fixture(t), {root,index}=f;
  assert.equal(index.format,1);assert.equal(index.basePath,'/renamed-fork/');
  assert.equal(Object.keys(index.files).length,5); // manifest, two data files, two schemas
  for(const [relative,digest] of Object.entries(index.files)){
    const body=await readFile(path.join(root,'dist',artifactPath(digest)),'utf8'), entry=JSON.parse(body);
    assert.equal(sha(body),digest);assert.equal(entry.path,relative);
    assert.equal(entry.source,await readFile(path.join(root,relative),'utf8'));
    assert.equal(entry.source,await readFile(path.join(root,'dist',relative),'utf8'));
    assert.deepEqual(entry.value,parse(entry.source));
  }
  assert.doesNotMatch(await readFile(path.join(root,'dist/knott/index.html'),'utf8'),/name="knott-compiled"/);
  assert.doesNotMatch(await readFile(path.join(root,'index.html'),'utf8'),/name="knott-compiled"/);
  assert.deepEqual(await f.build(),index);
  const changed=records.map((record,i)=>i?record:{...record,title:'Changed'});
  await writeFile(path.join(root,data),stringify(changed));const next=await f.build();
  assert.notEqual(next.files[data],index.files[data]);assert.equal(next.files[schema],index.files[schema]);
  assert.ok(!(await readdir(path.join(root,'dist/knott/compiled'))).includes(`${index.files[data]}.json`));
  f.manifest.publishing.compiledData=false;await writeFile(path.join(root,'knott.yaml'),stringify(f.manifest));
  await publish({root,baseURL:base});assert.doesNotMatch(await readFile(path.join(root,'dist/index.html'),'utf8'),/name="knott-compiled"/);
  await assert.rejects(readFile(path.join(root,'dist',artifactPath(next.files[data]))),{code:'ENOENT'});
});

test('compiled cold read has no YAML requests or YAML parsing and safe copies; source read returns exact bytes',async t=>{
  const f=await fixture(t), k=f.client();
  const [games,structure,config]=await Promise.all([k.get('games'),k.schema('games'),k.config()]);
  assert.deepEqual(games,records);assert.equal(structure.fields[0].name,'title');assert.ok(config.strings.games);
  assert.equal(f.requests.length,3);assert.ok(f.requests.every(r=>r.relative.startsWith('knott/compiled/')&&r.cache==='force-cache'));
  assert.equal(k.performanceStats().parseCalls,0);assert.equal(k.performanceStats().compiledHits,3);
  games[0].categories.push('wrong');assert.deepEqual((await k.get('games','game-0')).categories,['strategy','family']);
  assert.equal(await k.readFile(data),await readFile(path.join(f.root,data),'utf8'));
});

test('missing, corrupt, and wrong-path artifacts fall back to ordinary YAML; no marker means no compiled probe',async t=>{
  const f=await fixture(t);
  for(const bad of [null,'{"format":1}', 'not json']){
    f.overrides.set(artifactPath(f.index.files[data]),bad);f.requests.length=0;
    const k=f.client();assert.deepEqual(await k.get('games'),records);
    assert.equal(k.performanceStats().compiledFallbacks,1);assert.equal(k.performanceStats().parseCalls,1);
    assert.equal(f.requests.filter(r=>r.relative===data).length,1);
    await k.get('games');assert.equal(f.requests.filter(r=>r.relative===data).length,1);
  }
  const wrong=await readFile(path.join(f.root,'dist',artifactPath(f.index.files[schema])),'utf8');
  f.overrides.set(artifactPath(f.index.files[schema]),wrong);
  const index={...f.index,files:{...f.index.files,[data]:f.index.files[schema]}};
  assert.deepEqual(await f.client({compiled:index}).get('games'),records);
  f.requests.length=0;assert.deepEqual(await f.client({compiled:null}).get('games'),records);
  assert.ok(f.requests.every(r=>!r.relative.startsWith('knott/compiled/')));
});

test('compiled page metadata is scoped to the correct base, including project-prefix routes',async t=>{
  const f=await fixture(t);
  const doc={URL:base+'games/game-1/',querySelector:()=>({getAttribute:()=>JSON.stringify(f.index)})};
  assert.deepEqual(pageCompiledIndex(new URL(base),doc),f.index);
  assert.equal(pageCompiledIndex(new URL('https://other.test/renamed-fork/'),doc),null);
  assert.equal(pageCompiledIndex(new URL('https://example.test/'),doc),null);
  assert.equal(pageCompiledIndex(new URL(base),{...doc,querySelector:()=>({getAttribute:()=>'{bad'})}),null);
});

test('drafts, cross-tab changes, exact Git base and publication receipts take precedence',async t=>{
  const f=await fixture(t),storage=memoryStorage(),k=f.client({storage});
  const original=await k.readFile(data);await k.update('games','game-0',{title:'Draft'});
  assert.equal(k.changes()[0].base,original);assert.equal((await k.get('games','game-0')).title,'Draft');
  assert.equal((await f.client().get('games','game-0')).title,'Game 0');
  const other=f.client({storage});assert.equal((await other.get('games','game-0')).title,'Draft');
  await other.update('games','game-0',{title:'New draft'});k.syncDrafts();assert.equal((await k.get('games','game-0')).title,'New draft');
  await k.resetDrafts();assert.equal((await k.get('games','game-0')).title,'Game 0');
  await k.update('games','game-0',{title:'Committed'});const changes=k.changes();await k.acceptChanges(changes);
  const newPage=f.client({storage});assert.equal((await newPage.get('games','game-0')).title,'Committed');
  f.overrides.set(data,changes[0].source);assert.equal((await newPage.refresh('games'))[0].title,'Committed');
  f.overrides.set(data,stringify(records.map((r,i)=>i?r:{...r,title:'Remote'})));assert.equal((await newPage.refresh('games'))[0].title,'Remote');
  assert.equal((await newPage.get('games','game-0')).title,'Remote');
});

test('explicit refresh supersedes a delayed compiled read and never reuses old snapshot',async t=>{
  const f=await fixture(t);let release,entered;const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);
  const fetcher=async(url,options)=>{if(new URL(url).pathname.endsWith(f.index.files[data]+'.json')){entered();await gate;}return f.fetcher(url,options);};
  const k=f.client({fetcher});const old=k.get('games');await started;
  f.overrides.set(data,stringify(records.map((r,i)=>i?r:{...r,title:'New'})));
  assert.equal((await k.refresh('games'))[0].title,'New');release();await old;
  assert.equal((await k.get('games','game-0')).title,'New');
});

test('non-JSON-lossless values use YAML, and invalid opt-out values fail build',async t=>{
  const f=await fixture(t), source=(await readFile(path.join(f.root,data),'utf8')).replace('min_players: 1','min_players: -0');
  // Use an unconstrained numeric field to verify negative zero, not a schema error.
  const s=parse(await readFile(path.join(f.root,schema),'utf8'));delete s.fields.find(field=>field.name==='min_players').min;
  await writeFile(path.join(f.root,schema),stringify(s));await writeFile(path.join(f.root,data),source);
  const index=await f.build();assert.ok(!Object.hasOwn(index.files,data));
  assert.ok(Object.is((await f.client({compiled:index}).get('games'))[0].min_players,-0));
  f.manifest.publishing.compiledData='false';await writeFile(path.join(f.root,'knott.yaml'),stringify(f.manifest));
  await assert.rejects(publish({root:f.root,baseURL:base}),/compiledData must be true or false/);
});
