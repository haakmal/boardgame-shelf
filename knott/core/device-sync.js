import {validateCompleteDeviceSnapshot} from './device-record-adapter.js?v=1.5.0-alpha.4';
import {sameData} from './layout.js';

export const syncLimit=16*1024*1024;
const fail=(message,code='SYNC_PROTOCOL')=>Object.assign(new Error(message),{code});
const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v!==null&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
export async function snapshotDigest(snapshot){
  const {revision,...data}=snapshot;data.provenance??=[];
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(data)))),b=>b.toString(16).padStart(2,'0')).join('');
}
const digestOK=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const idOK=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
const revisionOK=v=>Number.isSafeInteger(v)&&v>=0;
export async function validateSyncEnvelope(value){
  if(!value||Object.keys(value).length!==4||value.version!==1||!idOK(value.serverId)||!revisionOK(value.revision))throw fail('Invalid server response.');
  await validateCompleteDeviceSnapshot(value.snapshot);return value;
}
async function readBounded(response){
  if(Number(response.headers.get('content-length'))>syncLimit)throw fail('Server response exceeds 16 MiB.');
  const reader=response.body?.getReader();if(!reader)throw fail('Server response is missing.');
  const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>syncLimit)throw fail('Server response exceeds 16 MiB.');text+=decoder.decode(value,{stream:true});}return JSON.parse(text+decoder.decode());}finally{await reader.cancel().catch(()=>{});}
}
/** Same-origin API by default. Tokens are supplied in memory, not saved. */
export function createSnapshotTransport({endpoint,token,fetcher=globalThis.fetch,base=globalThis.location?.href,timeout=15000,remembered=false}={}){
  const url=new URL(endpoint??'/api/snapshot',base);
  if(url.username||url.password||url.search||url.hash||!(['https:'].includes(url.protocol)||(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))))throw fail('Use HTTPS or a loopback HTTP endpoint.');
  if(remembered ? (!base||url.origin!==new URL(base).origin||url.protocol!=='https:'||url.pathname!=='/api/snapshot'||token!==undefined) : (typeof token!=='string'||token.length<32||token.length>256||!/^[\x21-\x7e]+$/.test(token)))throw fail('Supply the installation access token.');
  async function request(method,data){
    const body=data===undefined?undefined:JSON.stringify(data);if(body&&new TextEncoder().encode(body).length>syncLimit)throw fail('Snapshot exceeds 16 MiB.');
    let response;try{response=await fetcher(url.href,{method,headers:{...(remembered?{}:{Authorization:`Bearer ${token}`}),...(body?{'Content-Type':'application/json'}:{})},body,cache:'no-store',credentials:remembered?'same-origin':'omit',redirect:'error',signal:AbortSignal.timeout(timeout)});}catch{throw fail('Server unreachable. Device records remain saved.','SYNC_OFFLINE');}
    if(response.status===409)throw Object.assign(fail('Server revision changed during synchronisation. Retry safely.','SYNC_CONFLICT'),{retryable:true});
    if(response.status===401)throw fail(remembered?'Device authorisation expired or was revoked. Authorise again.':'Installation token not accepted.','SYNC_ACCESS');
    if(response.status===403)throw fail('Server rejected the HTTPS host or origin. Check the deployment address.','SYNC_ORIGIN');
    if(!response.ok)throw fail(`Server rejected the request (${response.status}).`,'SYNC_SERVER');
    if(!response.headers.get('content-type')?.startsWith('application/json'))throw fail('Expected a JSON server response.');
    return validateSyncEnvelope(await readBounded(response));
  }
  return Object.freeze({read:()=>request('GET'),write:(serverId,revision,snapshot)=>request('PUT',{version:1,serverId,revision,snapshot})});
}
// The last agreed snapshot is local bookkeeping only, never part of an export.
const receiptFor=(serverId,revision,digest,baseline,pending=null)=>({serverId,revision,digest,baseline:structuredClone(baseline),pending});
function checkReceipt(r){if(r===null)return;if(!r||!idOK(r.serverId)||!revisionOK(r.revision)||!digestOK(r.digest)||(r.pending!==null&&(!r.pending||!digestOK(r.pending.digest)||r.pending.revision!==r.revision+1)))throw fail('Invalid local synchronisation receipt.');}
const conflict=(message='Both copies changed the same record or their common history cannot be verified. No conflicting records were overwritten. Export both backups before resolving.')=>fail(message,'SYNC_CONFLICT');
const compatible=(a,b)=>a.projectKey===b.projectKey&&sameData(a.config,b.config)&&sameData(a.schemas,b.schemas);
const key=e=>JSON.stringify([e.string,e.id]);
const equal=(a,b)=>a===undefined||b===undefined?a===b:sameData(a,b);
const provenanceMap=s=>new Map((s.provenance??[]).map(e=>[key(e),e]));
/** Recover only a provable legacy baseline. Intersection is a candidate, never
 * a heuristic acceptance: the complete old receipt digest MUST match. */
export async function recoverLegacyBaseline(local,remote,digest){
  for(const [a,b] of [[local,remote],[remote,local]]){
    const pb=provenanceMap(b),records={};
    for(const name of Object.keys(a.records)){const other=new Map(b.records[name].map(r=>[r.id,r]));records[name]=a.records[name].filter(r=>equal(r,other.get(r.id)));}
    const kept=new Set(Object.entries(records).flatMap(([name,rows])=>rows.map(r=>key({string:name,id:r.id}))));
    const provenance=(a.provenance??[]).filter(e=>kept.has(key(e))&&equal(e,pb.get(key(e))));
    const candidate={...a,records,provenance,revision:Math.max(a.revision,b.revision)};
    if(await snapshotDigest(candidate)===digest){await validateCompleteDeviceSnapshot(candidate);return candidate;}
  }
  throw conflict('The previous common snapshot cannot be verified. Keep both backups; manual reconciliation is required.');
}
/** Three-way whole-record reconciliation. Stable IDs, never date matching or
 * last-writer-wins. Preserve base order, then remote and local additions. */
export async function reconcileSnapshots(base,local,remote){
  if(!compatible(base,local)||!compatible(base,remote))throw fail('Server project or schema differs.','SYNC_PROJECT');
  const bp=provenanceMap(base),lp=provenanceMap(local),rp=provenanceMap(remote),selected=new Map(),records={},conflicts=[];
  for(const name of Object.keys(base.records)){
    const maps=[base,local,remote].map(s=>new Map(s.records[name].map(r=>[r.id,r])));
    const ids=new Set([...maps[0].keys(),...maps[2].keys(),...maps[1].keys()]);records[name]=[];
    for(const id of ids){const [b,l,r]=maps.map(m=>m.get(id));const k=key({string:name,id});let row,prov;
      if(equal(l,r)){row=r;prov=rp.get(k)??lp.get(k);} // identical content: prefer acknowledged provenance
      else if(equal(l,b)){row=r;prov=rp.get(k);}
      else if(equal(r,b)){row=l;prov=lp.get(k);}
      else {conflicts.push({string:name,id});continue;}
      if(row!==undefined){records[name].push(row);if(prov)selected.set(k,prov);}
    }
  }
  if(conflicts.length)throw Object.assign(conflict(`${conflicts.length} record conflict(s). No conflicting records were overwritten. Export both backups for review.`),{conflicts});
  const provenance=[];for(const k of new Set([...bp.keys(),...rp.keys(),...lp.keys()]))if(selected.has(k))provenance.push(selected.get(k));
  const merged=structuredClone({...remote,revision:Math.max(base.revision,local.revision,remote.revision),records,provenance});
  try{await validateCompleteDeviceSnapshot(merged);}catch{throw conflict('Combined records violate the project schema or relationships. Keep both backups for review.');}
  return merged;
}
/** Local-first CAS synchronisation. Persist exact common baseline and pending
 * intent before network write; no mutation events for received snapshots. */
export function createDeviceSync(adapter,transport){
  if(adapter?.kind!=='device'||typeof adapter.syncState!=='function'||typeof adapter.commitSync!=='function'||typeof transport?.read!=='function'||typeof transport?.write!=='function')throw fail('A synchronisable device adapter and transport are required.');
  let busy=false;
  return Object.freeze({async sync({adoptRemote=false}={}){
    if(busy)throw fail('Synchronisation is already running.','SYNC_BUSY');busy=true;
    try{
      let {snapshot,receipt}=await adapter.syncState();checkReceipt(receipt);
      const remote=await validateSyncEnvelope(await transport.read());
      if(!compatible(remote.snapshot,snapshot))throw fail('Server project or schema differs.','SYNC_PROJECT');
      let localDigest=await snapshotDigest(snapshot);const remoteDigest=await snapshotDigest(remote.snapshot);
      const commit=(next,replacement)=>adapter.commitSync({expectedRevision:snapshot.revision,expectedReceipt:receipt,receipt:next,...(replacement?{snapshot:replacement}:{})});
      const base=receiptFor(remote.serverId,remote.revision,remoteDigest,remote.snapshot);
      if(receipt&&(receipt.serverId!==remote.serverId||remote.revision<receipt.revision||(remote.revision===receipt.revision&&remoteDigest!==receipt.digest)))throw fail('Server identity changed or its revision went backwards. Keep both backups.','SYNC_IDENTITY');
      if(!receipt){
        if(localDigest===remoteDigest){await commit(base);return {state:'paired',revision:remote.revision};}
        if(adoptRemote&&snapshot.revision===0&&Object.values(snapshot.records).every(rows=>rows.length===0)&&!(snapshot.provenance??[]).length){await commit(base,remote.snapshot);return {state:'pulled',revision:remote.revision};}
        throw fail('First connection requires matching datasets or explicit adoption into an unused empty device.','SYNC_UNPAIRED');
      }
      if(localDigest===remoteDigest){await commit(base);return {state:'current',revision:remote.revision};}
      if(receipt.pending&&remote.revision===receipt.pending.revision&&remoteDigest===receipt.pending.digest){await commit(base);receipt=base;}
      // If an unacknowledged push could have been followed by other writes,
      // never guess its outcome (in particular, never infer a deletion).
      if(receipt.pending&&remote.revision>receipt.pending.revision)throw conflict('A previous push has an uncertain outcome and the server has advanced. Keep both backups for review.');
      const localChanged=localDigest!==receipt.digest;
      const remoteChanged=remote.revision!==receipt.revision||remoteDigest!==receipt.digest;
      let next=snapshot,merged=false;
      if(localChanged&&remoteChanged){
        let common=receipt.baseline;
        if(common){if(!compatible(common,snapshot)||await snapshotDigest(common)!==receipt.digest)throw conflict('Stored common snapshot could not be verified. Keep both backups.');await validateCompleteDeviceSnapshot(common);}
        else common=await recoverLegacyBaseline(snapshot,remote.snapshot,receipt.digest);
        next=await reconcileSnapshots(common,snapshot,remote.snapshot);merged=true;
      }else if(remoteChanged){await commit(base,remote.snapshot);return {state:'pulled',revision:remote.revision};}
      else if(!localChanged){await commit(base);return {state:'current',revision:remote.revision};}
      const nextDigest=await snapshotDigest(next);
      if(nextDigest===remoteDigest){await commit(base,next);return {state:'merged',revision:remote.revision};}
      if(remote.revision===Number.MAX_SAFE_INTEGER)throw fail('Server revision limit reached.');
      const intent=receiptFor(remote.serverId,remote.revision,remoteDigest,remote.snapshot,{digest:nextDigest,revision:remote.revision+1});
      // Merge into local storage BEFORE sending; an interrupted push cannot
      // lose remote additions or mistake them for subsequent local deletions.
      await commit(intent,merged?next:undefined);
      const current=await adapter.syncState();
      if(!sameData(current.receipt,intent)||await snapshotDigest(current.snapshot)!==nextDigest)throw fail('Device changed during synchronisation. Try again.','SYNC_BUSY');
      snapshot=current.snapshot;receipt=intent;
      let result;try{result=await validateSyncEnvelope(await transport.write(remote.serverId,remote.revision,snapshot));}catch(e){
        // A definitive CAS rejection means this particular request did not commit.
        // Release only our exact intent; a lost/ambiguous reply remains pending.
        if(e.retryable===true){const latest=await adapter.syncState();if(sameData(latest.receipt,intent))await adapter.commitSync({expectedRevision:latest.snapshot.revision,expectedReceipt:intent,receipt:base});}
        throw e;
      }
      if(result.serverId!==remote.serverId||result.revision!==intent.pending.revision||await snapshotDigest(result.snapshot)!==nextDigest)throw fail('Server acknowledgement does not match the pending snapshot.');
      await commit(receiptFor(result.serverId,result.revision,nextDigest,result.snapshot));
      return {state:merged?'merged':'pushed',revision:result.revision};
    }finally{busy=false;}
  }});
}
/** Authorise/revoke this browser through an HttpOnly cookie on the private
 * HTTPS origin. The installation token never enters persistent JS storage. */
export async function deviceAuthorisation(action,{token,base=globalThis.location?.href,fetcher=globalThis.fetch}={}){
  if(!['enrol','revoke','status'].includes(action))throw fail('Unknown device operation.');
  const url=new URL('/api/device',base);if(url.protocol!=='https:'||url.origin!==new URL(base).origin)throw fail('Device authorisation requires the private HTTPS origin.','SYNC_ORIGIN');
  if(action==='enrol'&&(typeof token!=='string'||token.length<32||token.length>256||!/^[\x21-\x7e]+$/.test(token)))throw fail('Supply the installation access token.','SYNC_ACCESS');
  let response;try{response=await fetcher(url.href,{method:action==='status'?'GET':action==='enrol'?'POST':'DELETE',headers:action==='enrol'?{Authorization:`Bearer ${token}`}:{},credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});}catch{throw fail('Server unreachable. Device records remain saved.','SYNC_OFFLINE');}
  if(response.status===401)throw fail('Device or installation token not authorised.','SYNC_ACCESS');if(response.status===403)throw fail('Server rejected the HTTPS host or origin.','SYNC_ORIGIN');if(!response.ok)throw fail(`Device authorisation failed (${response.status}).`,'SYNC_SERVER');if(!response.headers.get('content-type')?.startsWith('application/json'))throw fail('Expected a JSON authorisation response.');const result=await response.json();if(typeof result?.authorised!=='boolean')throw fail('Invalid authorisation response.');return result;
}
