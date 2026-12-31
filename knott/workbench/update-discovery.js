// Read-only release discovery. Never uses the connected repository session.
export const installedRelease = '1.4.1';
export const releaseRepository = 'https://github.com/haakmal/knott';
export const catalogueURL = 'https://raw.githubusercontent.com/haakmal/knott/main/knott/releases/catalogue-v1.json';
const limit = 256 * 1024;
// Leading-zero legacy generations sort before the stable release era.
// Stable releases use canonical numeric major.minor.patch (no prereleases).
const legacyPattern = /^0[1-9]\.(?:0|[1-9]\d{0,3})(?:\.[1-9]\d{0,3})?$/;
const stablePattern = /^[1-9]\d{0,3}\.(?:0|[1-9]\d{0,3})\.(?:0|[1-9]\d{0,3})$/;
export function validRelease(value) {
  return typeof value === 'string' && (legacyPattern.test(value) || stablePattern.test(value));
}
function parts(value) {
  if (!validRelease(value)) throw new Error('Invalid Knott release version.');
  const [major, minor, patch=0] = value.split('.').map(Number);
  return [legacyPattern.test(value) ? 0 : 1, major, minor, patch];
}
export function compareReleases(a,b) {
  const x=parts(a), y=parts(b);
  for(let i=0;i<x.length;i++) if(x[i]!==y[i]) return Math.sign(x[i]-y[i]);
  return 0;
}
export function validReleaseStep(version,base) {
  if (!validRelease(version) || !validRelease(base) || compareReleases(version,base)<=0) return false;
  return legacyPattern.test(version) === legacyPattern.test(base) || (base==='04.20.12' && version==='1.0.0');
}
const assetName = value => typeof value==='string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/.test(value);
export function validateCatalogue(value) {
  if(!value || value.format!==1 || !Array.isArray(value.releases) || value.releases.length>500) throw new Error('Unsupported release catalogue format.');
  const seen=new Set(), bases=new Set();
  return value.releases.map(r=>{
    if(!r || typeof r!=='object' || !validReleaseStep(r.version,r.baseRelease) || seen.has(r.version) || bases.has(r.baseRelease)) throw new Error('Invalid or ambiguous release sequence.');
    if(!['checked','manual'].includes(r.kind) || typeof r.notes!=='string' || r.notes.length>4000 || !assetName(r.tag) || !assetName(r.archive)) throw new Error('Invalid release metadata.');
    if(!Object.hasOwn(r,'dataMigration') || !(r.dataMigration===null || (typeof r.dataMigration==='string' && r.dataMigration.trim() && r.dataMigration.length<=500))) throw new Error('Invalid migration declaration.');
    if(r.kind==='checked' && (r.dataMigration!==null || !assetName(r.manifest))) throw new Error('Checked releases require a manifest and no migration.');
    if(Object.hasOwn(r,'browserSha256') && (r.kind!=='checked'||typeof r.browserSha256!=='string'||! /^[a-f0-9]{64}$/.test(r.browserSha256)))throw new Error('Invalid browser package checksum.');
    if(Object.hasOwn(r,'browserFormat') && (r.browserFormat!==2 || !r.browserSha256))throw new Error('Invalid browser package format.');
    seen.add(r.version);bases.add(r.baseRelease);
    return {version:r.version,baseRelease:r.baseRelease,kind:r.kind,notes:r.notes,tag:r.tag,archive:r.archive,manifest:r.kind==='checked'?r.manifest:null,dataMigration:r.dataMigration,...(r.browserSha256?{browserSha256:r.browserSha256}:{}),...(r.browserFormat===2?{browserFormat:2}:{})};
  }).sort((a,b)=>compareReleases(a.version,b.version));
}
export function planUpdates(installed,releases) {
  parts(installed);
  const newer=releases.filter(r=>compareReleases(r.version,installed)>0);
  const latest=newer.at(-1)||null, byBase=new Map(releases.map(r=>[r.baseRelease,r]));
  const steps=[];let cursor=installed;
  while(byBase.has(cursor)) {const next=byBase.get(cursor);steps.push(next);cursor=next.version;}
  return {latest,steps,next:steps[0]||null,gap:!!latest && cursor!==latest.version};
}
// Only a contiguous, migration-free prefix can be installed together.
export const maxUpdateSteps=32;
export function browserUpdatePath(plan){
  const steps=[];
  for(const release of plan?.steps||[]){
    if(steps.length>=maxUpdateSteps||release.kind!=='checked'||release.dataMigration!==null||!release.browserSha256)break;
    steps.push(release);
  }
  return {steps,target:steps.at(-1)||null,blocked:plan?.steps?.[steps.length]||null};
}
export function releasePage(release) {return `${releaseRepository}/releases/tag/${encodeURIComponent(release.tag)}`;}
export async function fetchReleaseCatalogue({fetcher=globalThis.fetch,timeout=8000}={}) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeout);
  try {
    const response=await fetcher(catalogueURL,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:controller.signal});
    if(!response.ok)throw new Error(`Release catalogue unavailable (HTTP ${response.status}).`);
    if(Number(response.headers?.get('content-length'))>limit)throw new Error('Release catalogue is too large.');
    let text;
    if(response.body?.getReader){
      const reader=response.body.getReader(); const decoder=new TextDecoder();let size=0;text='';
      try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new Error('Release catalogue is too large.');}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
    }else{text=await response.text();if(new TextEncoder().encode(text).length>limit)throw new Error('Release catalogue is too large.');}
    let parsed;try{parsed=JSON.parse(text);}catch{throw new Error('Release catalogue is not valid JSON.');}
    return validateCatalogue(parsed);
  }finally{clearTimeout(timer);}
}
export function updatePreference(project, storage=()=>globalThis.localStorage){
  const key=`knott:update-check:${project}`;let automatic=true;
  try{automatic=storage().getItem(key)!=='off';}catch{}
  return {get automatic(){return automatic;},setAutomatic(value){automatic=!!value;try{storage().setItem(key,automatic?'on':'off');return true;}catch{return false;}}};
}
export function createUpdateDiscovery({load=()=>fetchReleaseCatalogue(),installed=installedRelease,onChange=()=>{}}={}){
  let state={status:'idle',plan:null,checkedAt:null,error:null},pending=null;
  const update=next=>{state=next;onChange(state);};
  return {get state(){return state;},check(){
    if(pending)return pending;
    update({status:'checking',plan:state.plan,checkedAt:state.checkedAt,error:null});
    pending=Promise.resolve().then(load).then(releases=>update({status:'ready',plan:planUpdates(installed,releases),checkedAt:new Date().toISOString(),error:null}),error=>update({status:'error',plan:null,checkedAt:null,error:error?.name==='AbortError'?'Release catalogue request timed out.':String(error?.message||'Unable to check for updates.')})).catch(()=>update({status:'error',plan:null,checkedAt:null,error:'Unable to read release catalogue.'})).finally(()=>{pending=null;});
    return pending;
  }};
}
