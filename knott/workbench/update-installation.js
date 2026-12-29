// Checked, text-only core updates. Public release bytes never use destination credentials.
import {compareReleases, validRelease, validReleaseStep, catalogueURL, maxUpdateSteps} from './update-discovery.js?v=04.20.12';
const hashPattern=/^[a-f0-9]{64}$/;
const validHash=value=>typeof value==='string'&&hashPattern.test(value);
const shaPattern=/^[a-f0-9]{40,64}$/;
const maxPackage=8*1024*1024, maxFile=900*1024;
const encoder=new TextEncoder();
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
export async function sha256(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');}
// Only core-owned text. Project metadata, themes, media, saved weaves, workflows and release infrastructure are excluded.
export function coreUpdatePath(path){
  if(typeof path!=='string'||path.length>240||!path.split('/').every(s=>/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(s)&&s!=='.'&&s!=='..'))return false;
  return /^(?:knott\/(?:index\.html|version\.json|(?:check|dev|publish)\.mjs|(?:core|workbench|tests)\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.(?:js|mjs|css|html|svg|md)|updates\/(?:0[1-9]\.\d+(?:\.\d+)?|[1-9]\d{0,3}\.\d+\.\d+)\.md)|fabric\/(?:(?:app|bindings|regions)\.js|style\.css|weaves\/[A-Za-z0-9_-]+\.(?:js|css|md))|docs\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.(?:md|js|css|html))$/.test(path);
}
const bytesOf=source=>{if(typeof source!=='string'||source.startsWith('\uFEFF')||source.includes('\0'))throw Error('Only UTF-8 text without a BOM or NUL is supported.');const bytes=encoder.encode(source);if(bytes.length>maxFile||decoder.decode(bytes)!==source)throw Error('Invalid or oversized UTF-8 update file.');return bytes;};
export async function validateUpdatePackage(value,release){
  if(!release||release.kind!=='checked'||release.dataMigration!==null||!value||value.format!==1||value.release!==release.version||value.baseRelease!==release.baseRelease||value.dataMigration!==null||!validReleaseStep(value.release,value.baseRelease)||!Array.isArray(value.files)||!value.files.length||value.files.length>150)throw Error('Invalid or incompatible update package.');
  const paths=new Set(),files=[];let total=0;
  for(const f of value.files){
    if(!f||!coreUpdatePath(f.path)||paths.has(f.path)||!(f.before===null||validHash(f.before))||!validHash(f.after))throw Error('Unsafe, duplicate or invalid update file.');
    const bytes=bytesOf(f.source);total+=bytes.length;if(total>maxPackage||await sha256(bytes)!==f.after)throw Error(`${f.path}: replacement checksum mismatch or package too large.`);
    paths.add(f.path);files.push({path:f.path,before:f.before,after:f.after,source:f.source});
  }
  for(const p of paths)if(p.split('/').some((_,i,a)=>i>0&&paths.has(a.slice(0,i).join('/'))))throw Error('Colliding update paths.');
  const version=files.find(f=>f.path==='knott/version.json');
  if(!version||!version.before||JSON.parse(version.source).version!==release.version)throw Error('Update must include matching core version metadata.');
  return {release:release.version,baseRelease:release.baseRelease,files};
}
export async function fetchUpdatePackage(release,{fetcher=globalThis.fetch,timeout=20000,onProgress=()=>{}}={}){
  if(!release||release.kind!=='checked'||release.dataMigration!==null||!validRelease(release.version)||!validHash(release.browserSha256))throw Error('This release requires the manual installer.');
  const url=new URL(`packages/${release.version}.json`,catalogueURL).href;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
  try{
    onProgress({stage:'download'});
    const response=await fetcher(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:controller.signal});
    if(!response.ok)throw Error(`Update package unavailable (HTTP ${response.status}).`);
    if(Number(response.headers?.get('content-length'))>maxPackage)throw Error('Update package too large.');
    if(!response.body?.getReader)throw Error('Streaming package reads are unavailable; use the manual installer.');
    const reader=response.body.getReader(),chunks=[];let size=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxPackage){await reader.cancel();throw Error('Update package too large.');}chunks.push(value);}}finally{reader.releaseLock();}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    onProgress({stage:'verify'});
    if(await sha256(bytes)!==release.browserSha256)throw Error('Release package checksum mismatch.');
    return await validateUpdatePackage(JSON.parse(decoder.decode(bytes)),release);
  }finally{clearTimeout(timer);}
}
/** Assemble verified replacements without installing intermediate files. */
export async function fetchCumulativeUpdate(installed,releases,{fetcher=globalThis.fetch,onProgress=()=>{}}={}){
  if(!Array.isArray(releases)||!releases.length||releases.length>maxUpdateSteps)throw Error('Invalid or oversized cumulative release path.');
  let cursor=installed;
  for(const release of releases){
    if(!release||release.baseRelease!==cursor||!validReleaseStep(release.version,cursor)||release.kind!=='checked'||release.dataMigration!==null||!validHash(release.browserSha256))throw Error('Release path is not continuous or requires manual installation.');
    cursor=release.version;
  }
  const merged=new Map();let total=0,downloaded=0;
  for(const [index,release] of releases.entries()){
    let pkg;
    try{pkg=await fetchUpdatePackage(release,{fetcher,onProgress:event=>onProgress({...event,release:release.version,step:index+1,steps:releases.length})});}
    catch(error){throw Error(`Release ${release.version}: ${error.message}. No update was applied. Choose the next release or use the manual installer.`);}
    for(const file of pkg.files){
      const previous=merged.get(file.path);
      if(previous&&previous.after!==file.before)throw Error(`${release.version}: ${file.path}: release checksum chain is broken. No update was applied.`);
      const size=bytesOf(file.source).length;
      downloaded+=size;
      total+=size-(previous?bytesOf(previous.source).length:0);
      merged.set(file.path,{...file,before:previous?previous.before:file.before});
      if(total>maxPackage||merged.size>500||downloaded>64*1024*1024)throw Error('Combined update exceeds safe review limits. Install the next release first.');
    }
  }
  for(const path of merged.keys())if(path.split('/').some((_,i,a)=>i>0&&merged.has(a.slice(0,i).join('/'))))throw Error('Colliding cumulative update paths.');
  return {baseRelease:installed,release:cursor,files:[...merged.values()],releases:releases.map(r=>({version:r.version,notes:r.notes}))};
}
async function treeAt(repository,head){
  if(!shaPattern.test(head))throw Error('Invalid repository head.');
  const commit=await repository.request(`git/commits/${head}`);
  if(!shaPattern.test(commit.tree?.sha||''))throw Error('Invalid repository tree.');
  const tree=await repository.request(`git/trees/${commit.tree.sha}?recursive=1`);
  if(tree.truncated||!Array.isArray(tree.tree))throw Error('Repository tree is incomplete; use the manual installer.');
  return new Map(tree.tree.map(entry=>[entry.path,entry]));
}
async function exactFile(repository,tree,path){
  const segments=path.split('/');
  for(let i=1;i<segments.length;i++){const parent=tree.get(segments.slice(0,i).join('/'));if(parent&&(parent.type!=='tree'||parent.mode!=='040000'))throw Error(`${path}: non-directory ancestor.`);}
  const entry=tree.get(path);if(!entry)return null;
  if(entry.type!=='blob'||entry.mode!=='100644'||!shaPattern.test(entry.sha)||entry.size>maxFile)throw Error(`${path}: expected a regular non-executable text file.`);
  const blob=await repository.request(`git/blobs/${entry.sha}`);
  if(blob.encoding!=='base64'||typeof blob.content!=='string'||blob.content.length>maxFile*2)throw Error(`${path}: unsupported blob.`);
  const bytes=Uint8Array.from(atob(blob.content.replace(/\s/g,'')),c=>c.charCodeAt(0));
  const source=decoder.decode(bytes);bytesOf(source);
  return {source,hash:await sha256(bytes)};
}
export async function reviewUpdate(repository,pkg,{onProgress=()=>{}}={}){
  onProgress({stage:'repository'});
  const {head}=await repository.connect(),tree=await treeAt(repository,head),files=[];
  onProgress({stage:'files',checked:0,total:pkg.files.length});
  for(const file of pkg.files){
    let current;try{current=await exactFile(repository,tree,file.path);}catch(error){files.push({...file,status:'conflict',reason:error.message});onProgress({stage:'files',checked:files.length,total:pkg.files.length});continue;}
    const digest=current?.hash??null;
    const status=digest===file.after?'already-applied':digest===file.before?'ready':'conflict';
    files.push({...file,status,base:current?.source??null,reason:status==='conflict'?'Repository file differs from the expected original and replacement.':''});
    onProgress({stage:'files',checked:files.length,total:pkg.files.length});
  }
  const version=files.find(f=>f.path==='knott/version.json');
  if(!version)throw Error('Missing destination version metadata.');
  if(version.status!=='conflict'){
    let found;try{found=JSON.parse(version.base).version;}catch{}
    if(found!==(version.status==='already-applied'?pkg.release:pkg.baseRelease)){version.status='conflict';version.reason='Destination core version does not match the release prerequisite.';}
    if(version.status==='already-applied'&&files.some(f=>f.status==='ready')){version.status='conflict';version.reason='Destination already reports the new version but other files are incomplete; reconcile manually.';}
  }
  return {head,repository:repository.repository,branch:repository.branch,release:pkg.release,files,releases:pkg.releases};
}
export async function installReviewedUpdate(repository,review,{guard=()=>{},onProgress=()=>{}}={}){
  if(review.repository!==repository.repository||review.branch!==repository.branch||review.files.some(f=>f.status==='conflict'))throw Error('Update has conflicts or the destination changed. Review again.');
  if(!review.files.some(f=>f.status==='ready'))return {sha:review.head,files:0};
  guard();
  onProgress({stage:'recheck'});
  return repository.commit(review.files.map(f=>({path:f.path,source:f.source,base:f.base})),`Update Knott to ${review.release}`,{beforeWrite:head=>{guard();if(head!==review.head)throw Error('Repository changed after review. Review the update again.');onProgress({stage:'commit'});}});
}
