// Direct publishing is an explicit, opt-in, single-input receipt. No credential is returned.
import { createRepositorySession } from './repository-session.js';
import { GitHubRepository } from './github.js?v=0.6.0-rc.5&patch=04.13.2';
import { parse } from './yaml.js';
import { sameData } from './layout.js';
import { monitorPublication } from './publishing.js';
const defaultProject = new URL('../../', import.meta.url).href;
const target = value => value && {owner:value.owner, repo:value.repo, branch:value.branch};
const matches = (a,b) => !!a && !!b && a.owner===b.owner && a.repo===b.repo && a.branch===b.branch;
const error = (code,message) => Object.assign(new Error(message),{code});
const reviewRequired = () => error('REVIEW_REQUIRED','Review in Workbench: this action cannot be committed separately. Your draft is retained.');
function browserStorage() { try { return globalThis.localStorage; } catch { return null; } }
export function directPublishingPreference(project=defaultProject, storage=browserStorage()) {
  const key=`knott:direct-publishing:${new URL(project).href}`;
  return {
    get(){try {const v=JSON.parse(storage?.getItem(key)||'null');return v && ['owner','repo','branch'].every(k=>typeof v[k]==='string'&&v[k])?target(v):null;}catch{return null;}},
    set(value){if(!storage)throw new Error('Browser storage is unavailable.');if(value)storage.setItem(key,JSON.stringify(target(value)));else storage.removeItem(key);}
  };
}
export function createSitePublisher({client,project=defaultProject,storage=browserStorage(),session=()=>createRepositorySession({project}),repository=credentials=>new GitHubRepository(credentials),monitor=monitorPublication}={}) {
  const preference=directPublishingPreference(project,storage), receipts=new WeakMap();
  let busy=false;
  const credentials=()=>session().load();
  function connection(){const dest=preference.get(), saved=credentials();return {enabled:!!dest,available:matches(dest,saved),destination:dest};}
  function currentChanges(){client.syncDrafts?.();return client.changes();}
  async function begin(string){
    const conn=connection(); if(!conn.enabled)return null;
    try {
      const pending=currentChanges(); const manifest=await client.config(), def=manifest.strings[string];
      if(!def)throw reviewRequired();
      const schema=await client.schema(string), paths=new Set(['knott.yaml',def.schema]);
      for(const f of schema.fields||[])if(f.type==='reference') {const ref=manifest.strings[f.string];if(!ref)throw reviewRequired();paths.add(ref.schema);if(ref.data!==def.data)paths.add(ref.data);}
      if(pending.some(f=>f.path===def.data||paths.has(f.path)))throw reviewRequired();
      const dependencies=await Promise.all([...paths].map(async path=>({path,source:await client.readFile(path)})));
      const before=await client.readFile(def.data);
      if(currentChanges().some(f=>f.path===def.data||paths.has(f.path)))throw reviewRequired();
      return {string,path:def.data,before,dependencies,manifest,destination:conn.destination};
    }catch{return null;}
  }
  function finish(start,record,mode){
    if(!start)return null;
    try {
      const files=currentChanges(), file=files.find(f=>f.path===start.path);
      if(!file||file.base!==start.before||files.some(f=>start.dependencies.some(d=>d.path===f.path)))return null;
      const before=parse(start.before), after=parse(file.source);
      if(!Array.isArray(before)||!Array.isArray(after)||!record?.id)return null;
      const found=before.some(r=>r.id===record.id);
      if((mode==='create'&&found)||(mode==='update'&&!found)||!['create','update'].includes(mode))return null;
      const expected=mode==='create'?[...before,record]:before.map(r=>r.id===record.id?record:r);
      if(!sameData(expected,after))return null;
      const receipt=Object.freeze({string:start.string,id:record.id});
      receipts.set(receipt,{...start,file:{...file},state:'draft'});return receipt;
    }catch{return null;}
  }
  function check(receipt){
    const entry=receipts.get(receipt), conn=connection();
    if(!conn.enabled)throw error('DISABLED','Direct publishing is disabled. Your draft is retained.');
    if(!conn.available)throw error('NO_ACCESS_KEY','No access key for the enabled repository. Connect through Workbench. Your draft is retained.');
    if(!entry||!matches(entry.destination,conn.destination)||entry.state!=='draft')throw reviewRequired();
    const files=currentChanges();
    if(!files.some(f=>sameData(f,entry.file))||files.some(f=>entry.dependencies.some(d=>d.path===f.path)))throw reviewRequired();
    return entry;
  }
  function preview(receipt){try{const entry=check(receipt);return {ready:true,path:entry.path,destination:target(entry.destination)};}catch(e){return {ready:false,code:e.code,message:e.message};}}
  async function push(receipt,{message='Update Knott data',onPublication=()=>{}}={}){
    if(busy)throw error('BUSY','A push is already in progress.');
    const entry=check(receipt), saved=credentials();if(!matches(saved,entry.destination))throw reviewRequired();
    busy=true;let repo;
    try {
      repo=repository(saved);
      const result=await repo.commit([entry.file],message,{beforeWrite:async head=>{
        for(const dep of entry.dependencies){const remote=await repo.readFile(dep.path,head);if((remote?.source??null)!==dep.source)throw error('CONFLICT','A related file changed in GitHub. Review in Workbench. Your draft is retained.');}
        check(receipt);if(credentials()?.token!==saved.token)throw error('NO_ACCESS_KEY','Repository connection changed. Your draft is retained.');
      }});
      entry.state='committed';
      let acknowledged=true;
      try {await client.acceptChanges([entry.file]);acknowledged=!currentChanges().some(f=>sameData(f,entry.file));}catch{acknowledged=false;}
      if(entry.manifest.publishing?.enabled===true&&entry.manifest.publishing.branch===entry.destination.branch){
        try {monitor(repo,result.sha,{workflow:entry.manifest.publishing.workflow||'knott-publish.yml',onChange:onPublication});}catch{/* Commit already succeeded. */}
      }
      return {...result,acknowledged,destination:target(entry.destination)};
    }catch(e){if(e.code==='UNCERTAIN')entry.state='uncertain';throw e;}finally{busy=false;}
  }
  return Object.freeze({connection,begin,finish,preview,push});
}
