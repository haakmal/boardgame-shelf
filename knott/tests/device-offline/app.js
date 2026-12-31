import {openDeviceRecordAdapter} from '../../core/device-record-adapter.js?v=1.5.0-alpha.4';
import {openDeviceProject} from '../../core/device-project.js?v=1.5.0-alpha.4';
import {exportDeviceBackup,inspectDeviceBackup,restoreDeviceBackup,deviceBackupLimit} from '../../core/device-backup.js?v=1.5.0-alpha.4';
import {offlineShellPlan} from '../../core/offline-shell.js?v=1.4.0';
import {sameData} from '../../core/layout.js';
import {stringify} from '../../core/yaml.js';
import {version,assets} from './shell-assets.js';
const $=id=>document.getElementById(id),status=$('status'),offline=$('offline'),scope=new URL('./',location.href).href;
const sourceKey='alpha4-disposable-portability-source',restoreKey='alpha4-disposable-portability-restored';
const config={strings:{samples:{label:'Samples',schema:'samples.schema.yaml',data:'samples.yaml'}}},schemas={samples:{fields:[{name:'value',label:'Sample value',type:'number',required:true}]}},definitions={'fabric/weaves/saved.yaml':stringify([{id:'record-sample',name:'Record a sample',type:'form',source:'samples',fields:['value']},{id:'count-samples',name:'Stored observations',type:'aggregate',source:'samples',aggregate:{operation:'count'},chart:'value'}])};
const plan=offlineShellPlan({scope,version,assets});
let adapter,dispose,reviewed=null,reviewTicket=0,restoring=false,resetting=false;
const workerURL=new URL('sw.js',scope).href;
const message=e=>e?.message||String(e);
async function refreshOffline(){
  if(!navigator.serviceWorker||!globalThis.caches){offline.textContent='Offline installation is unavailable in this browser.';return false;}
  const reg=await navigator.serviceWorker.getRegistration(scope);
  if(reg?.scope===scope&&(reg.waiting||reg.installing)){offline.textContent=reg.waiting?'Update waiting. Close all copies of this page and reopen.':'Offline shell is installing.';return false;}
  if(reg?.scope!==scope||reg.active?.scriptURL!==workerURL||navigator.serviceWorker.controller?.scriptURL!==workerURL){offline.textContent=reg?.waiting?'Update waiting. Close all copies of this page and reopen.':'Offline shell not yet controlling this page.';return false;}
  if(!(await caches.keys()).includes(plan.cacheName)){offline.textContent='Offline shell is missing. Prepare again or reload online.';return false;}
  const cache=await caches.open(plan.cacheName);
  for(const url of plan.urls)if(!await cache.match(url)){offline.textContent='Offline shell is incomplete. Reinstall online.';return false;}
  offline.textContent='Offline shell ready. Test by disconnecting and reloading.';return true;
}
$('prepare').addEventListener('click',async()=>{
  $('prepare').disabled=true;offline.textContent='Preparing offline shell…';
  try{if(!navigator.serviceWorker||!isSecureContext)throw Error('Use HTTPS or localhost.');const reg=await navigator.serviceWorker.register(workerURL,{scope,type:'module'});if(reg.scope!==scope)throw Error('Unexpected service worker scope.');
    const installing=reg.installing;if(installing)await new Promise((resolve,reject)=>{const check=()=>{if(installing.state==='redundant'){installing.removeEventListener('statechange',check);reject(Error('Offline shell installation failed.'));}else if(['installed','activated'].includes(installing.state)){installing.removeEventListener('statechange',check);resolve();}};installing.addEventListener('statechange',check);check();});
    await refreshOffline();
  }catch(e){offline.textContent=message(e);}finally{$('prepare').disabled=false;}
});
navigator.serviceWorker?.addEventListener('controllerchange',()=>refreshOffline().catch(e=>offline.textContent=message(e)));
refreshOffline().catch(e=>offline.textContent=message(e));
$('persist').addEventListener('click',async()=>{try{const granted=await navigator.storage?.persist?.();$('persistence').textContent=granted?'Persistent storage granted. Keep a backup anyway.':'Persistent storage not granted or unsupported. Keep regular backups.';}catch(e){$('persistence').textContent=message(e);}});
$('backup').addEventListener('click',async()=>{ $('backup').disabled=true;try{const text=await exportDeviceBackup(adapter,{definitions});const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='knott-fictional-device-backup.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent='Backup prepared. Check your downloads.';}catch(e){status.textContent=message(e);}finally{$('backup').disabled=false;}});
$('file').addEventListener('change',async()=>{const ticket=++reviewTicket;reviewed=null;$('restore').disabled=true;$('review').textContent='Inspecting backup…';try{const file=$('file').files[0];if(!file)throw Error('Choose a backup.');if(file.size>deviceBackupLimit)throw Error('Backup exceeds 16 MiB.');const text=await file.text(),info=await inspectDeviceBackup(text);if(ticket!==reviewTicket)return;if(!sameData(info.snapshot.config,config)||!sameData(info.snapshot.schemas,schemas)||!sameData(info.definitions,definitions))throw Error('This test page accepts only its own fictional backup format.');reviewed=text;$('review').textContent=`${info.summary.strings[0].count} observations · ${info.summary.provenance} provenance entries. Restore into a separate test copy.`;$('restore').disabled=false;}catch(e){if(ticket===reviewTicket)$('review').textContent=message(e);}});
$('restore').addEventListener('click',async()=>{if(!reviewed||restoring||resetting)return;restoring=true;$('restore').disabled=true;$('file').disabled=true;$('reset').disabled=true;let result,reopened;try{result=await restoreDeviceBackup({text:reviewed,projectKey:restoreKey});const snapshot=await result.adapter.exportSnapshot();result.adapter.close();reopened=await openDeviceRecordAdapter({projectKey:restoreKey,config,schemas});const actual=await reopened.exportSnapshot();if(!sameData(snapshot,actual))throw Error('Reopen verification failed.');$('restored').textContent=`Restored ${actual.records.samples.length} observations and ${actual.provenance.length} provenance entries. Reopened successfully. Original unchanged.`;}catch(e){$('restored').textContent=message(e);}finally{result?.adapter.close();reopened?.close();restoring=false;$('file').disabled=false;$('reset').disabled=false;$('restore').disabled=!reviewed;}});
function deleteDB(key){return new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase('knott:device:v1:'+key);req.onsuccess=resolve;req.onerror=()=>reject(req.error);req.onblocked=()=>status.textContent='Close other copies of this test page to finish removal.';});}
$('reset').addEventListener('click',async()=>{if(restoring||!confirm('Remove only the two fictional portability test databases?'))return;resetting=true;$('reset').disabled=true;$('backup').disabled=true;$('restore').disabled=true;$('file').disabled=true;dispose?.();adapter?.close();try{await deleteDB(sourceKey);await deleteDB(restoreKey);status.textContent='Test databases removed. Reload to start again.';}catch(e){status.textContent=message(e);}});
$('uninstall').addEventListener('click',async()=>{try{const reg=await navigator.serviceWorker?.getRegistration(scope);if(reg?.scope===scope&&[reg.active,reg.waiting,reg.installing].filter(Boolean).every(w=>w.scriptURL===workerURL))await reg.unregister();for(const name of await caches.keys())if(name.startsWith(plan.prefix))await caches.delete(name);offline.textContent='Offline shell removed. Close this page before reopening online. Records are unchanged.';}catch(e){offline.textContent=message(e);}});
try{const project=await openDeviceProject({scope:document,projectKey:sourceKey,config,schemas,definitions});adapter=project.client;dispose=project.close;status.textContent='Ready. Record a fictional value, then export or test offline.';$('backup').disabled=false;$('file').disabled=false;$('reset').disabled=false;}catch(e){adapter?.close();status.textContent=message(e);}
