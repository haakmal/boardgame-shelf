import {validateCompleteDeviceSnapshot} from './device-record-adapter.js?v=1.4.0';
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
export function createSnapshotTransport({endpoint,token,fetcher=globalThis.fetch,base=globalThis.location?.href,timeout=15000}={}){
  const url=new URL(endpoint??'/api/snapshot',base);
  if(url.username||url.password||url.search||url.hash||!(['https:'].includes(url.protocol)||(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))))throw fail('Use HTTPS or a loopback HTTP endpoint.');
  if(typeof token!=='string'||token.length<32||token.length>256||!/^[\x21-\x7e]+$/.test(token))throw fail('Supply the installation access token.');
  async function request(method,data){
    const body=data===undefined?undefined:JSON.stringify(data);if(body&&new TextEncoder().encode(body).length>syncLimit)throw fail('Snapshot exceeds 16 MiB.');
    let response;try{response=await fetcher(url.href,{method,headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},body,cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(timeout)});}catch{throw fail('Server unreachable. Device records remain saved.','SYNC_OFFLINE');}
    if(response.status===409)throw fail('Server records changed. Synchronise again or retain both copies.','SYNC_CONFLICT');
    if(response.status===401||response.status===403)throw fail('Server access denied. Check the installation token.','SYNC_ACCESS');
    if(!response.ok)throw fail(`Server rejected the request (${response.status}).`,'SYNC_SERVER');
    if(!response.headers.get('content-type')?.startsWith('application/json'))throw fail('Expected a JSON server response.');
    return validateSyncEnvelope(await readBounded(response));
  }
  return Object.freeze({read:()=>request('GET'),write:(serverId,revision,snapshot)=>request('PUT',{version:1,serverId,revision,snapshot})});
}
const receiptFor=(serverId,revision,digest,pending=null)=>({serverId,revision,digest,pending});
function checkReceipt(r){if(r===null)return;if(!r||!idOK(r.serverId)||!revisionOK(r.revision)||!digestOK(r.digest)||(r.pending!==null&&(!r.pending||!digestOK(r.pending.digest)||r.pending.revision!==r.revision+1)))throw fail('Invalid local synchronisation receipt.');}
const conflict=()=>fail('Both copies have changed. No records were overwritten. Export both backups before resolving.','SYNC_CONFLICT');
/** Manual, local-first synchronization. No implicit merge, background work or
 * server dependency for reads/writes. Durable push intent handles lost replies. */
export function createDeviceSync(adapter,transport){
  if(adapter?.kind!=='device'||typeof adapter.syncState!=='function'||typeof adapter.commitSync!=='function'||typeof transport?.read!=='function'||typeof transport?.write!=='function')throw fail('A synchronisable device adapter and transport are required.');
  let busy=false;
  return Object.freeze({async sync({adoptRemote=false}={}){
    if(busy)throw fail('Synchronisation is already running.','SYNC_BUSY');busy=true;
    try{
      let state=await adapter.syncState(),{snapshot,receipt}=state;checkReceipt(receipt);
      const remote=await validateSyncEnvelope(await transport.read());
      if(remote.snapshot.projectKey!==snapshot.projectKey||!sameData(remote.snapshot.config,snapshot.config)||!sameData(remote.snapshot.schemas,snapshot.schemas))throw fail('Server project or schema differs.','SYNC_PROJECT');
      const localDigest=await snapshotDigest(snapshot),remoteDigest=await snapshotDigest(remote.snapshot);
      const commit=(next,replacement)=>adapter.commitSync({expectedRevision:snapshot.revision,expectedReceipt:receipt,receipt:next,...(replacement?{snapshot:replacement}:{})});
      const base=receiptFor(remote.serverId,remote.revision,remoteDigest);
      if(receipt&&(receipt.serverId!==remote.serverId||remote.revision<receipt.revision||(remote.revision===receipt.revision&&remoteDigest!==receipt.digest)))throw fail('Server identity changed or its revision went backwards. Keep both backups.','SYNC_IDENTITY');
      if(!receipt){
        if(localDigest===remoteDigest){await commit(base);return {state:'paired',revision:remote.revision};}
        if(adoptRemote&&snapshot.revision===0&&Object.values(snapshot.records).every(rows=>rows.length===0)&&!(snapshot.provenance??[]).length){await commit(base,remote.snapshot);return {state:'pulled',revision:remote.revision};}
        throw fail('First connection requires matching datasets or explicit adoption into an unused empty device.','SYNC_UNPAIRED');
      }
      if(localDigest===remoteDigest){await commit(base);return {state:'current',revision:remote.revision};}
      // A committed push may have lost its reply, even if more local edits
      // were made since then. Recognize only the exact recorded push intent.
      if(receipt.pending&&remote.revision===receipt.pending.revision&&remoteDigest===receipt.pending.digest){
        await commit(base);receipt=base;
      }
      const localChanged=localDigest!==receipt.digest;
      const remoteChanged=remote.revision!==receipt.revision||remoteDigest!==receipt.digest;
      if(localChanged&&remoteChanged)throw conflict();
      if(remoteChanged){await commit(base,remote.snapshot);return {state:'pulled',revision:remote.revision};}
      if(!localChanged){await commit(base);return {state:'current',revision:remote.revision};}
      if(remote.revision===Number.MAX_SAFE_INTEGER)throw fail('Server revision limit reached.');
      const intent=receiptFor(remote.serverId,remote.revision,remoteDigest,{digest:localDigest,revision:remote.revision+1});
      await commit(intent);receipt=intent;
      const result=await validateSyncEnvelope(await transport.write(remote.serverId,remote.revision,snapshot));
      if(result.serverId!==remote.serverId||result.revision!==intent.pending.revision||await snapshotDigest(result.snapshot)!==localDigest)throw fail('Server acknowledgement does not match the pending snapshot.');
      await commit(receiptFor(result.serverId,result.revision,localDigest));
      return {state:'pushed',revision:result.revision};
    }finally{busy=false;}
  }});
}
