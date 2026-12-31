import {openDeviceRecordAdapter,validateDeviceSnapshot} from './device-record-adapter.js?v=1.5.0-alpha.4';
import {validateData,parse} from './yaml.js';
import {assertSavedChains,chainPath} from './chains.js?v=1.5.0-alpha.4';
import {loadWeaves,validateWeave} from '../../fabric/weaves/runtime.js?v=0.6.0-rc.5&patch=1.5.0-alpha.3';

import {describeWatcher} from './watcher-config.js?v=1.5.0-alpha.4';

export const deviceBackupLimit=16*1024*1024;
const plain=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
function bounded(text){if(typeof text!=='string'||text.length>deviceBackupLimit||new TextEncoder().encode(text).length>deviceBackupLimit)throw new Error('Device backup must be JSON text up to 16 MiB.');return text;}
async function definitionsFor(snapshot,definitions){
  validateData(definitions);
  const weavePath=snapshot.config.weaves||'fabric/weaves/saved.yaml';
  const allowed=new Set([weavePath,chainPath]);
  if(!plain(definitions)||Object.entries(definitions).some(([path,value])=>!allowed.has(path)||typeof value!=='string'||Object.values(snapshot.config.strings).some(d=>d.data===path||d.schema===path))||weavePath===chainPath)throw new Error('Backup definitions must be explicit saved Weave or Chain files.');
  const client={config:()=>snapshot.config,readFile:path=>definitions[path]??null};
  for(const weave of await loadWeaves(client)){
    if(!Object.hasOwn(snapshot.schemas,weave.source))throw new Error('Backup Weave refers to an unknown String.');
    validateWeave(weave,snapshot.schemas[weave.source]);
  }
  if(Object.hasOwn(definitions,chainPath))for(const chain of assertSavedChains(parse(definitions[chainPath])))for(const stage of chain.stages){
    if(stage.kind==='input')continue;
    if(!Object.hasOwn(snapshot.schemas,stage.weave.source))throw new Error('Backup Chain refers to an unknown String.');
    if(stage.kind==='watcher')describeWatcher(stage,snapshot.schemas[stage.weave.source]);
    else validateWeave(stage.weave,snapshot.schemas[stage.weave.source]);
  }
  return structuredClone(definitions);
}
/** Read one coherent snapshot. No browser storage other than the adapter is read. */
export async function exportDeviceBackup(adapter,{definitions={}}={}){
  if(adapter?.kind!=='device'||typeof adapter.exportSnapshot!=='function')throw new Error('A device adapter is required.');
  const snapshot=validateDeviceSnapshot(await adapter.exportSnapshot());
  return bounded(JSON.stringify({format:'knott-device-backup',version:1,snapshot,definitions:await definitionsFor(snapshot,definitions)},null,2)+'\n');
}
/** Inspect structure and definitions, without creating a database. Full record/schema
 * validation is performed again by the seed-only restore operation. */
export async function inspectDeviceBackup(text){
  const value=JSON.parse(bounded(text));validateData(value);
  if(!plain(value)||value.format!=='knott-device-backup'||value.version!==1||Object.keys(value).length!==4||!Object.hasOwn(value,'definitions'))throw new Error('Unsupported device backup format.');
  const snapshot=validateDeviceSnapshot(value.snapshot);
  const definitions=await definitionsFor(snapshot,value.definitions);
  return {snapshot,definitions,summary:{source:snapshot.projectKey,revision:snapshot.revision,strings:Object.keys(snapshot.records).map(name=>({name,count:snapshot.records[name].length})),provenance:(snapshot.provenance??[]).length}};
}
/** Explicitly create a separate dataset. Never merge, replace or publish. */
export async function restoreDeviceBackup({text,projectKey,indexedDB=globalThis.indexedDB}={}){
  const {snapshot,definitions}=await inspectDeviceBackup(text);
  const adapter=await openDeviceRecordAdapter({projectKey,config:snapshot.config,schemas:snapshot.schemas,records:snapshot.records,restoreSnapshot:snapshot,indexedDB});
  return {adapter,definitions};
}
