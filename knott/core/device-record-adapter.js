import {assertRecordAdapter} from './record-adapter.js';
import {assertSchema,assertRecords,isObject} from './validation.js?v=04.14.1';
import {validateData} from './yaml.js';
import {fieldDefaults} from './field-values.js?v=04.14.1';
import {referenceSpecs} from './structured-list.js';
import {assertRelationSchemas,resolveRelations} from './relations.js';
import {sameData} from './layout.js';
import {assertAuthoredPages} from './pages.js?v=1.2.0';
import {isEntryOnly,knotSlug,slugify,stringPath} from './routes.js';

const copy = structuredClone;
const storeName = 'state', stateKey = 'project';
const plain = value => isObject(value) && Object.getPrototypeOf(value) === Object.prototype;
const errorWith = (message,code) => Object.assign(new Error(message),{code});
const conflict = () => errorWith('Device records changed during the operation. Reopen and try again.','DEVICE_CONFLICT');

/** Opt-in, bounded project snapshot store. No production callers, file writes,
 * network, automatic imports, fallback storage or schema migration. */
export async function openDeviceRecordAdapter({projectKey,config,schemas,records={},restoreSnapshot,indexedDB=globalThis.indexedDB}={}) {
  if(typeof projectKey!=='string'||!projectKey.trim()||projectKey.length>512)throw new Error('An explicit device project key is required.');
  if(!indexedDB?.open)throw errorWith('IndexedDB is unavailable. Nothing was saved.','DEVICE_STORAGE');
  validateData(config);validateData(schemas);validateData(records);
  if(!plain(config)||!plain(config.strings)||!plain(schemas)||!plain(records))throw new Error('Supply project configuration, schemas and optional initial records.');
  const names=Object.keys(config.strings);
  if(Object.keys(schemas).length!==names.length||names.some(n=>!Object.hasOwn(schemas,n))||Object.keys(records).some(n=>!names.includes(n)))throw new Error('Device schemas and initial records must match the project Strings.');
  const manifest=copy(config),structures=copy(schemas);
  for(const name of names){
    assertSchema(structures[name]);
    for(const {field} of referenceSpecs(structures[name]))if(!names.includes(field.string))throw new Error(`Unknown reference string: ${field.string}.`);
  }
  await assertRelationSchemas(names,n=>structures[n]);
  const seed={format:1,projectKey,revision:0,provenance:[],config:manifest,schemas:structures,records:Object.fromEntries(names.map(n=>[n,copy(Object.hasOwn(records,n)?records[n]:[])]))};
  // A restore is a seed-only operation. It cannot replace any existing state,
  // including an empty project that was intentionally initialized earlier.
  if(restoreSnapshot!==undefined){
    validateDeviceSnapshot(restoreSnapshot);
    if(!sameData(restoreSnapshot.config,manifest)||!sameData(restoreSnapshot.schemas,structures)||!sameData(restoreSnapshot.records,seed.records))throw new Error('Restore data does not match the supplied project definitions.');
    seed.revision=restoreSnapshot.revision;
    seed.provenance=copy(restoreSnapshot.provenance??[]);
  }
  function known(name){if(!names.includes(name))throw new Error(`Unknown string: ${name}`);}
  const validate=(snapshot,name)=>validateRecordCollections(snapshot,manifest,structures,name);
  function assertSnapshot(s){
    if(!s||s.format!==1||s.projectKey!==projectKey||!Number.isSafeInteger(s.revision)||s.revision<0||!plain(s.records)||Object.keys(s.records).length!==names.length||names.some(n=>!Array.isArray(s.records[n])))throw errorWith('Device data is missing or incompatible. No records were replaced.','DEVICE_FORMAT');
    if(!sameData(s.config,manifest)||!sameData(s.schemas,structures))throw errorWith('Device project definitions changed. Migration is not supported in this checkpoint.','DEVICE_SCHEMA');
    // Alpha.2 snapshots remain readable; legacy records have unknown origin.
    if(s.provenance===undefined)s.provenance=[];
    if(!Array.isArray(s.provenance))throw errorWith('Device provenance is incompatible.','DEVICE_FORMAT');
    return s;
  }
  const db=await new Promise((resolve,reject)=>{
    let blocked=false;const req=indexedDB.open(`knott:device:v1:${projectKey}`,1);
    req.onupgradeneeded=()=>{if(blocked){req.transaction.abort();return;}req.result.createObjectStore(storeName);};
    req.onblocked=()=>{blocked=true;reject(errorWith('Device database is blocked by another connection.','DEVICE_STORAGE'));};
    req.onerror=()=>reject(req.error||errorWith('Could not open device storage.','DEVICE_STORAGE'));
    req.onsuccess=()=>{if(blocked)req.result.close();else resolve(req.result);};
  });
  let closed=false,available=true,warning='';const listeners=new Map();
  function close(){if(!closed){closed=true;available=false;db.close();listeners.clear();}}
  db.onversionchange=()=>{warning='Device database changed. Reopen the adapter.';close();};
  db.onclose=()=>{closed=true;available=false;warning='Device database connection closed.';listeners.clear();};
  function notify(name,type){for(const topic of new Set([name,'*']))for(const cb of listeners.get(topic)||[]){try{cb({string:name,type});}catch(error){console.warn('Knott subscriber failed:',error);}}}
  // Never await validation inside an active IDB transaction. Read a detached
  // snapshot, validate outside, then compare and put in one readwrite tx.
  function transaction(mode,operate){
    if(closed)return Promise.reject(errorWith('Device storage is closed.','DEVICE_STORAGE'));
    return new Promise((resolve,reject)=>{
      let tx,result,failure;
      const fail=error=>{failure=error;try{tx.abort();}catch{reject(error);}};
      try{tx=db.transaction(storeName,mode);const store=tx.objectStore(storeName),req=store.get(stateKey);
        tx.oncomplete=()=>{available=true;warning='';resolve(result);};
        tx.onabort=()=>reject(failure||tx.error||errorWith('Device transaction aborted. Nothing was saved.','DEVICE_STORAGE'));
        req.onsuccess=()=>{try{result=operate(req.result,store);}catch(error){fail(error);}};
      }catch(error){reject(error);}
    }).catch(error=>{if(error.code!=='DEVICE_CONFLICT'){available=false;warning=['DEVICE_FORMAT','DEVICE_SCHEMA'].includes(error.code)?error.message:'Device storage could not complete the operation. Nothing was saved.';}throw error;});
  }
  const read=()=>transaction('readonly',s=>assertSnapshot(s));
  try{
    // Seed is used only if absent; opening again cannot overwrite records.
    const existing=await transaction('readonly',s=>s);
    const occupied=()=>errorWith('Restore destination already exists. Choose a new project key.','DEVICE_EXISTS');
    if(restoreSnapshot!==undefined&&existing!==undefined)throw occupied();
    if(existing===undefined){await validate(seed);await transaction('readwrite',(s,store)=>{if(s===undefined)store.add(seed,stateKey);else if(restoreSnapshot!==undefined)throw occupied();else assertSnapshot(s);});}
    await validate(await read());
  }catch(error){close();throw error;}
  async function mutate(name,operation,origin,kind){
    known(name);
    for(let attempt=0;attempt<5;attempt++){
      const snapshot=await read(),before=snapshot.revision;
      const result=operation(snapshot.records[name],snapshot);
      if(result.unchanged)return copy(result.value);
      snapshot.records[name]=result.records;
      const entries=snapshot.provenance;
      const id=kind==='remove'?origin:result.value.id;
      const index=entries.findIndex(e=>e.string===name&&e.id===id);
      if(kind==='remove'){if(index>=0)entries.splice(index,1);}
      else {
        const previous=index>=0?entries[index]:null;
        const now=new Date().toISOString();
        const entry={string:name,id,createdAt:previous?.createdAt??(kind==='add'?now:null),updatedAt:now,
          source:previous?.source??(kind==='add'?origin.source:'unknown'),origin:previous?.origin??(kind==='add'?origin.origin:null),
          lastSource:origin.source,lastOrigin:origin.origin,revision:(previous?.revision??0)+1};
        if(index>=0)entries[index]=entry;else entries.push(entry);
      }
      await validate(snapshot,name);
      if(before===Number.MAX_SAFE_INTEGER)throw new Error('Device revision limit reached.');
      snapshot.revision=before+1;
      try{await transaction('readwrite',(current,store)=>{if(assertSnapshot(current).revision!==before)throw conflict();store.put(snapshot,stateKey);});}
      catch(error){if(error.code==='DEVICE_CONFLICT'&&attempt<4)continue;throw error;}
      notify(name,'change');return copy(result.value);
    }
    throw conflict();
  }
  function expect(options){
    if(!plain(options)||Reflect.ownKeys(options).some(k=>!['expected','provenance'].includes(k)))throw new Error('Update options must contain only expected and provenance.');
    const desc=Object.getOwnPropertyDescriptor(options,'expected');if(desc&&!Object.hasOwn(desc,'value'))throw new Error('Expected fields must be ordinary values.');
    if(desc?.value===undefined)return [];
    if(!plain(desc.value))throw new Error('Expected fields must be supplied as a plain object.');
    return Reflect.ownKeys(desc.value).map(k=>{const d=Object.getOwnPropertyDescriptor(desc.value,k);if(typeof k!=='string'||!Object.hasOwn(d,'value'))throw new Error('Expected fields must use text keys and ordinary values.');validateData({[k]:d.value===undefined?null:d.value});return [k,copy(d.value)];});
  }
  function inputOrigin(options,update=false){
    if(!plain(options)||Reflect.ownKeys(options).some(k=>k!=='provenance'&&!(update&&k==='expected')))throw new Error('Unsupported device write options.');
    const d=Object.getOwnPropertyDescriptor(options,'provenance');
    if(d&&!Object.hasOwn(d,'value'))throw new Error('Provenance must be ordinary data.');
    const value=d?.value??{source:'api'};
    validateData(value);
    if(!plain(value)||Object.keys(value).some(k=>!['source','origin'].includes(k))||!['fabric','workbench','import','api'].includes(value.source)||
       (value.origin!==undefined&&(typeof value.origin!=='string'||!value.origin.trim()||value.origin.length>512)))throw new Error('Invalid input provenance.');
    return {source:value.source,origin:value.origin??null};
  }
  const adapter={contractVersion:1,kind:'device',writeMode:'direct',close,
    async exportSnapshot(){const {_sync,...snapshot}=await read();return copy(snapshot);},
    // Synchronisation bookkeeping is local to this installation, never exported
    // in backups or transferred as record data. CAS protects both state and receipt.
    async syncState(){const {_sync,...snapshot}=await read();return {snapshot:copy(snapshot),receipt:copy(_sync??null)};},
    async commitSync({expectedRevision,expectedReceipt,receipt,snapshot}={}){
      validateData(receipt);if(snapshot!==undefined){await validateCompleteDeviceSnapshot(snapshot);if(snapshot.projectKey!==projectKey||!sameData(snapshot.config,manifest)||!sameData(snapshot.schemas,structures))throw new Error('Sync project definitions differ.');}
      await transaction('readwrite',(current,store)=>{
        const s=assertSnapshot(current);if(s.revision!==expectedRevision||!sameData(s._sync??null,expectedReceipt))throw conflict();
        let next=s;if(snapshot!==undefined){const revision=Math.max(s.revision,snapshot.revision);if(revision===Number.MAX_SAFE_INTEGER)throw new Error('Device revision limit reached.');next={...copy(snapshot),provenance:copy(snapshot.provenance??[]),revision:revision+1};}
        next._sync=copy(receipt);store.put(next,stateKey);
      });
      if(snapshot!==undefined)for(const name of names)notify(name,'refresh');
    },
    async config(){return copy(manifest);},async schema(name){known(name);return copy(structures[name]);},
    async get(name,id){known(name);const rows=(await read()).records[name];return id===undefined?rows:rows.find(r=>r.id===id)??null;},
    async relations(name,{basePath='/'}={}){known(name);const s=await read();return resolveRelations({config:()=>manifest,schema:n=>structures[n],get:n=>s.records[n]},name,structures[name],{basePath,config:manifest,records:s.records[name]});},
    async refresh(name){const rows=await adapter.get(name);notify(name,'refresh');return rows;},
    async provenance(name,id){known(name);return (await read()).provenance.find(e=>e.string===name&&e.id===id)??null;},
    async add(name,data,options={}){known(name);const origin=inputOrigin(options);if(!plain(data))return Promise.reject(new Error('A knot must be an object.'));validateData(data);const record={...fieldDefaults(structures[name]),...copy(data),id:data.id||globalThis.crypto.randomUUID()};
      return mutate(name,rows=>{const next=copy(record);if(manifest.strings[name].publish?.enabled&&!isEntryOnly(next)&&!next.slug){const candidate=slugify(next[structures[name].presentation?.primary||structures[name].fields.find(f=>f.type!=='relation')?.name]||next.id)||slugify(next.id);const occupied=new Set(rows.filter(r=>!isEntryOnly(r)).map(knotSlug));let slug=candidate,suffix=2;while(occupied.has(slug))slug=`${candidate}-${suffix++}`;next.slug=slug;}return {records:[...rows,next],value:next};},origin,'add');},
    async update(name,id,patch,options={}){if(!plain(patch))throw new Error('An update must be an object.');validateData(patch);patch=copy(patch);if(Object.hasOwn(patch,'id')&&patch.id!==id)throw new Error('A knot id is stable and cannot be changed.');const origin=inputOrigin(options,true),expected=expect(options);
      return mutate(name,rows=>{const i=rows.findIndex(r=>r.id===id);if(i<0)throw new Error(`Knot not found: ${id}.`);for(const [field,value] of expected)if(!sameData(Object.hasOwn(rows[i],field)?rows[i][field]:undefined,value))throw errorWith('This knot changed after the form opened. Reload before saving again.','STALE_KNOT');const next={...rows[i],...patch,id};if(sameData(rows[i],next))return {unchanged:true,value:rows[i]};rows[i]=next;return {records:rows,value:next};},origin,'update');},
    async remove(name,id){return mutate(name,(rows,s)=>{if(!rows.some(r=>r.id===id))throw new Error(`Knot not found: ${id}.`);const next=rows.filter(r=>r.id!==id);for(const n of names){const specs=referenceSpecs(structures[n]).filter(spec=>spec.field.string===name);const found=(n===name?next:s.records[n]).find(r=>specs.some(spec=>spec.values(r).includes(id)));if(found)throw new Error(`This knot is referenced by ${n} (${found.id}). Remove or change that reference first.`);}return {records:next,value:true};},id,'remove');},
    subscribe(name,callback){if(typeof callback!=='function')throw new Error('Subscribe needs a callback.');if(name!=='*')known(name);if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(callback);return ()=>listeners.get(name)?.delete(callback);},
    status(){return {storageAvailable:available&&!closed,storageWarning:warning,dirtyCount:0};}
  };
  return Object.freeze(assertRecordAdapter(adapter));
}

/** Validate the versioned portable record envelope before any restore write.
 * Schema/record/relationship checks still run in openDeviceRecordAdapter. */
export function validateDeviceSnapshot(s){
  validateData(s);
  if(!plain(s)||s.format!==1||typeof s.projectKey!=='string'||!s.projectKey.trim()||s.projectKey.length>512||!Number.isSafeInteger(s.revision)||s.revision<0||!plain(s.config)||!plain(s.schemas)||!plain(s.records)||Object.keys(s).some(k=>!['format','projectKey','revision','config','schemas','records','provenance'].includes(k)))throw new Error('Invalid device backup snapshot.');
  if(!plain(s.config.strings)||Object.keys(s.records).length!==Object.keys(s.config.strings).length||Object.keys(s.config.strings).some(n=>!Array.isArray(s.records[n])))throw new Error('Backup records must match its Strings.');
  const entries=s.provenance===undefined?[]:s.provenance;
  if(!Array.isArray(entries))throw new Error('Invalid backup provenance.');
  const ids=new Map(Object.entries(s.records).map(([n,rows])=>[n,new Set(rows.map(r=>r?.id))])),seen=new Set();
  const stamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
  const origin=v=>v===null||(typeof v==='string'&&v.trim()&&v.length<=512);
  const sources=['fabric','workbench','import','api'];
  for(const e of entries){
    if(!plain(e)||Object.keys(e).length!==9||!['string','id','createdAt','updatedAt','source','origin','lastSource','lastOrigin','revision'].every(k=>Object.hasOwn(e,k))||typeof e.id!=='string'||!ids.get(e.string)?.has(e.id)||seen.has(JSON.stringify([e.string,e.id]))||!Number.isSafeInteger(e.revision)||e.revision<1||e.revision>s.revision||!stamp(e.updatedAt)||!(e.createdAt===null||stamp(e.createdAt))||!['unknown',...sources].includes(e.source)||!sources.includes(e.lastSource)||!origin(e.origin)||!origin(e.lastOrigin)||(e.source==='unknown'?(e.createdAt!==null||e.origin!==null):e.createdAt===null))throw new Error('Invalid or orphaned backup provenance.');
    seen.add(JSON.stringify([e.string,e.id]));
  }
  return s;
}

/** Shared collection checks used by both device and server persistence. */
async function validateRecordCollections(snapshot,manifest,structures,name){
  const names=Object.keys(manifest.strings),get=n=>{if(!names.includes(n))throw new Error(`Unknown string: ${n}`);return snapshot.records[n];};
  for(const n of name===undefined?names:[name])await assertRecords(get(n),structures[n],get);
  await assertAuthoredPages(manifest,get);
  const paths=new Set();
  for(const n of names){const path=stringPath(manifest,n);if(path===null)continue;
    for(const endpoint of [path,...get(n).filter(r=>!isEntryOnly(r)).map(r=>`${path}/${knotSlug(r)}`)]){
      if(paths.has(endpoint))throw new Error(`Duplicate publishing path or page slug: ${endpoint}.`);paths.add(endpoint);
    }
  }
}
/** Validate an entire external snapshot, without opening browser storage. */
export async function validateCompleteDeviceSnapshot(snapshot){
  validateDeviceSnapshot(snapshot);
  const {config,schemas}=snapshot,names=Object.keys(config.strings);
  if(Object.keys(schemas).length!==names.length||names.some(n=>!Object.hasOwn(schemas,n)))throw new Error('Snapshot schemas must match its Strings.');
  for(const n of names){assertSchema(schemas[n]);for(const {field} of referenceSpecs(schemas[n]))if(!names.includes(field.string))throw new Error(`Unknown reference string: ${field.string}.`);}
  await assertRelationSchemas(names,n=>schemas[n]);await validateRecordCollections(snapshot,config,schemas);return snapshot;
}
