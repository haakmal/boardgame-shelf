// Checked core updates; legacy text and explicit byte-aware packages. Public release bytes never use destination credentials.
import {compareReleases, validRelease, validReleaseStep, catalogueURL, maxUpdateSteps} from './update-discovery.js?v=1.5.0';
const hashPattern=/^[a-f0-9]{64}$/;
const validHash=value=>typeof value==='string'&&hashPattern.test(value);
const shaPattern=/^[a-f0-9]{40,64}$/;
const maxPackage=8*1024*1024, maxFile=900*1024;
const encoder=new TextEncoder();
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
export async function sha256(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');}
// Only core-owned files. Format 1 retains its original text-only allowlist. Project metadata, themes, media, saved weaves, workflows and release infrastructure are excluded.
function legacyCoreUpdatePath(path){
  if(typeof path!=='string'||path.length>240||!path.split('/').every(s=>/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(s)&&s!=='.'&&s!=='..'))return false;
  return /^(?:knott\/(?:index\.html|version\.json|(?:check|dev|publish)\.mjs|(?:core|workbench|tests)\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.(?:js|mjs|css|html|svg|md)|updates\/(?:0[1-9]\.\d+(?:\.\d+)?|[1-9]\d{0,3}\.\d+\.\d+)\.md)|fabric\/(?:(?:app|bindings|regions)\.js|style\.css|weaves\/[A-Za-z0-9_-]+\.(?:js|css|md))|docs\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.(?:md|js|css|html))$/.test(path);
}
// Additional paths are restricted to server modules and shipped device test assets.
const pngPath=path=>/^knott\/tests\/device-[a-z0-9-]+\/icon-[a-z0-9-]+\.png$/.test(path);
const extendedTextPath=path=>/^knott\/server\/[A-Za-z0-9][A-Za-z0-9_-]*\.mjs$/.test(path)||/^knott\/tests\/device-[a-z0-9-]+\/manifest\.webmanifest$/.test(path);
export function coreUpdatePath(path,format=2){
  return legacyCoreUpdatePath(path)||(format===2&&typeof path==='string'&&path.length<=240&&path.split('/').every(part=>/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(part)&&!/[\r\n]/.test(part))&&(pngPath(path)||extendedTextPath(path)));
}
function binaryBytes(source){
  if(typeof source!=='string'||!source.length||source.length>Math.ceil(maxFile/3)*4||source.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(source))throw Error('Invalid or oversized base64 update file.');
  let decoded;try{decoded=atob(source);}catch{throw Error('Invalid base64 update file.');}
  if(btoa(decoded)!==source||decoded.length>maxFile)throw Error('Noncanonical or oversized base64 update file.');
  return Uint8Array.from(decoded,c=>c.charCodeAt(0));
}
const pngSignature=[137,80,78,71,13,10,26,10];
const bytesOf=source=>{if(typeof source!=='string'||source.startsWith('\uFEFF')||source.includes('\0'))throw Error('Only UTF-8 text without a BOM or NUL is supported.');const bytes=encoder.encode(source);if(bytes.length>maxFile||decoder.decode(bytes)!==source)throw Error('Invalid or oversized UTF-8 update file.');return bytes;};
const fileBytes=file=>file.encoding==='base64'?binaryBytes(file.source):bytesOf(file.source);
export async function validateUpdatePackage(value,release){
  if(!release||release.kind!=='checked'||release.dataMigration!==null||!value||value.format!==(release.browserFormat??1)||![1,2].includes(value.format)||value.release!==release.version||value.baseRelease!==release.baseRelease||value.dataMigration!==null||!validReleaseStep(value.release,value.baseRelease)||!Array.isArray(value.files)||!value.files.length||value.files.length>150)throw Error('Invalid or incompatible update package.');
  const paths=new Set(),files=[];let total=0;
  for(const f of value.files){
    if(!f||!coreUpdatePath(f.path,value.format)||paths.has(f.path)||!(f.before===null||validHash(f.before))||!validHash(f.after))throw Error('Unsafe, duplicate or invalid update file.');
    const binary=pngPath(f.path);
    if(binary?f.encoding!=='base64':Object.hasOwn(f,'encoding'))throw Error('Invalid file encoding for update path.');
    const bytes=fileBytes(f);
    if(binary&&!pngSignature.every((n,i)=>bytes[i]===n))throw Error('Invalid PNG signature.');
    total+=bytes.length;if(total>maxPackage||await sha256(bytes)!==f.after)throw Error(`${f.path}: replacement checksum mismatch or package too large.`);
    paths.add(f.path);files.push({path:f.path,before:f.before,after:f.after,source:f.source,...(binary?{encoding:'base64'}:{})});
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
      const size=fileBytes(file).length;
      downloaded+=size;
      total+=size-(previous?fileBytes(previous).length:0);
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
  if(entry.type!=='blob'||entry.mode!=='100644'||!shaPattern.test(entry.sha)||entry.size>maxFile)throw Error(`${path}: expected a regular non-executable file.`);
  const blob=await repository.request(`git/blobs/${entry.sha}`);
  if(blob.encoding!=='base64'||typeof blob.content!=='string'||blob.content.length>maxFile*2)throw Error(`${path}: unsupported blob.`);
  const encoded=blob.content.replace(/\s/g,'');
  const bytes=encoded?binaryBytes(encoded):new Uint8Array();
  const source=pngPath(path)?encoded:decoder.decode(bytes);if(!pngPath(path))bytesOf(source);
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
  return {head,repository:repository.repository,branch:repository.branch,release:pkg.release,baseRelease:pkg.baseRelease,files,releases:pkg.releases};
}
export async function installReviewedUpdate(repository,review,{guard=()=>{},onProgress=()=>{}}={}){
  if(review.repository!==repository.repository||review.branch!==repository.branch||review.files.some(f=>f.status==='conflict'))throw Error('Update has conflicts or the destination changed. Review again.');
  if(!review.files.some(f=>f.status==='ready'))return {sha:review.head,files:0};
  guard();
  onProgress({stage:'recheck'});
  if(review.files.some(f=>f.encoding==='base64'))return installByteUpdate(repository,review,{guard,onProgress});
  return repository.commit(review.files.map(f=>({path:f.path,source:f.source,base:f.base})),`Update Knott to ${review.release}`,{beforeWrite:head=>{guard();if(head!==review.head)throw Error('Repository changed after review. Review the update again.');onProgress({stage:'commit'});}});
}

// Binary-aware installation is deliberately separate from editorial text publication.
// All repository access uses the existing authenticated transport; the reviewed immutable
// tree is rechecked before creating any objects, and the branch ref is never forced.
const byteInstalls=new WeakSet();
async function installByteUpdate(repository,review,{guard,onProgress}){
  if(byteInstalls.has(repository))throw Error('An update is already in progress.');
  byteInstalls.add(repository);
  try{
    const checked=await reviewUpdate(repository,{baseRelease:review.baseRelease,release:review.release,files:review.files,releases:review.releases});
    if(checked.head!==review.head||checked.repository!==review.repository||checked.branch!==review.branch||checked.files.some((f,i)=>f.status!==review.files[i].status||f.base!==review.files[i].base||f.status==='conflict'))throw Error('Repository changed after review. Review the update again.');
    guard();
    const pending=checked.files.filter(f=>f.status==='ready');
    if(!pending.length)return {sha:checked.head,files:0};
    // The existing verified review is the only source of replacement bytes.
    for(const f of pending){
      if(!coreUpdatePath(f.path)||await sha256(fileBytes(f))!==f.after||(pngPath(f.path)?f.encoding!=='base64':Object.hasOwn(f,'encoding')))throw Error('Invalid reviewed update file. Review again.');
    }
    const head=checked.head,parent=await repository.request(`git/commits/${head}`);
    if(!shaPattern.test(parent.tree?.sha||''))throw Error('Invalid repository tree.');
    guard();onProgress({stage:'commit'});
    const entries=[];
    for(const f of pending){
      const entry={path:f.path,mode:'100644',type:'blob'};
      if(f.encoding==='base64'){
        const blob=await repository.request('git/blobs',{method:'POST',body:{content:f.source,encoding:'base64'}});
        if(!shaPattern.test(blob.sha||''))throw Error('GitHub did not return a valid binary blob SHA.');
        entry.sha=blob.sha;
      }else entry.content=f.source;
      entries.push(entry);
    }
    const tree=await repository.request('git/trees',{method:'POST',body:{base_tree:parent.tree.sha,tree:entries}});
    if(!shaPattern.test(tree.sha||''))throw Error('GitHub did not return a valid update tree.');
    const commit=await repository.request('git/commits',{method:'POST',body:{message:`Update Knott to ${review.release}`,tree:tree.sha,parents:[head]}});
    if(!shaPattern.test(commit.sha||''))throw Error('GitHub did not return a valid update commit.');
    const branch=review.branch.split('/').map(encodeURIComponent).join('/');
    const ref=await repository.request(`git/ref/heads/${branch}`);
    guard();
    if(ref.object?.sha!==head)throw Error('Repository changed after review. Review the update again.');
    const receipt=()=>{repository.head=commit.sha;return {sha:commit.sha,url:commit.html_url||`https://github.com/${review.repository}/commit/${commit.sha}`,files:pending.length,alreadyApplied:checked.files.length-pending.length};};
    try{await repository.request(`git/refs/heads/${branch}`,{method:'PATCH',body:{sha:commit.sha,force:false}});}
    catch(error){
      if([401,403,404].includes(error.status))throw error;
      if([409,422].includes(error.status)){const conflict=Error('The branch moved or rejected this update. Review the repository before retrying.');conflict.code='CONFLICT';throw conflict;}
      try{const actual=await repository.request(`git/ref/heads/${branch}`);if(actual.object?.sha===commit.sha)return receipt();}catch{}
      const uncertain=Error('The update commit outcome could not be confirmed. Check the GitHub branch before trying again.');uncertain.code='UNCERTAIN';throw uncertain;
    }
    return receipt();
  }finally{byteInstalls.delete(repository);}
}
