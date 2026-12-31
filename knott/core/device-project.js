import {openDeviceRecordAdapter} from './device-record-adapter.js?v=1.5.0-alpha.4';
import {createDeviceApplicationClient} from './device-application.js?v=1.5.0-alpha.4';
import {exportDeviceBackup} from './device-backup.js?v=1.5.0-alpha.4';
import {createDeviceSync,createSnapshotTransport} from './device-sync.js?v=1.5.0-alpha.4';
import {createThreadRegistry} from './threads.js?v=1.1.0';
import {mountWeaves} from '../../fabric/weaves/runtime.js?v=0.6.0-rc.5&patch=1.5.0-alpha.3';
import {mountSavedChains} from '../../fabric/weaves/chain-embed.js?v=1.5.0-alpha.4';

/** Explicit standalone application entry point. No repository reads, writes,
 * account, service worker registration, or implicit migration. */
export async function openDeviceProject({scope,projectKey,config,schemas,records={},definitions={},threadDefinitions=[],basePath='/',indexedDB=globalThis.indexedDB}={}) {
  if(!scope||typeof scope.querySelectorAll!=='function')throw new TypeError('Supply the application DOM scope.');
  const savedDefinitions=structuredClone(definitions);
  const adapter=await openDeviceRecordAdapter({projectKey,config,schemas,records,indexedDB});
  let threads,disposeWeaves,disposeChains,closed=false,syncing=false;
  const close=()=>{if(closed)return;closed=true;try{disposeChains?.();}finally{try{disposeWeaves?.();}finally{try{threads?.dispose();}finally{adapter.close();}}}};
  const assertOpen=()=>{if(closed)throw new Error('Device project is closed.');};
  try{
    const client=await createDeviceApplicationClient(adapter,savedDefinitions);
    threads=createThreadRegistry({knott:client,definitions:threadDefinitions});
    const options={knott:client,writer:client,threads,basePath};
    disposeWeaves=await mountWeaves(scope,options);
    disposeChains=await mountSavedChains(scope,options);
    return Object.freeze({client,close,
      exportBackup(){assertOpen();return exportDeviceBackup(adapter,{definitions:savedDefinitions});},
      async synchronise({adoptRemote=false,...transportOptions}={}){
        assertOpen();if(syncing)throw new Error('Synchronisation is already running.');syncing=true;
        try{return await createDeviceSync(adapter,createSnapshotTransport(transportOptions)).sync({adoptRemote});}finally{syncing=false;}
      }
    });
  }catch(error){close();throw error;}
}
