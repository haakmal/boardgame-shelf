// Minimal asynchronous transactional model for adapter unit tests, NOT an
// IndexedDB polyfill or a browser conformance test. All transactions serialize.
export function indexedDBModel(){
  const databases=new Map();let failNextWrite=false;let commits=0;
  const later=fn=>setTimeout(fn,0);
  const clone=value=>structuredClone(value);
  return {get commits(){return commits;},failWrite(){failNextWrite=true;},
    open(name){const req={};later(()=>{
      let data=databases.get(name),fresh=!data;
      if(fresh){data={value:undefined,queue:Promise.resolve()};databases.set(name,data);}
      let closed=false;
      const db={createObjectStore(){},close(){closed=true;},transaction(_store,mode){
        if(closed)throw new Error('Connection closed');
        let release;const prior=data.queue;data.queue=new Promise(r=>{release=r;});
        let aborted=false,done=false,staged,hasWrite=false;
        const tx={error:null,abort(){if(done)throw new Error('Transaction finished');aborted=true;},objectStore(){return {
          get(){const request={};prior.then(()=>later(()=>{
            request.result=clone(data.value);request.onsuccess?.();later(()=>{
              if(mode==='readwrite'&&hasWrite&&failNextWrite){failNextWrite=false;aborted=true;tx.error=Object.assign(new Error('Quota exceeded'),{name:'QuotaExceededError'});}
              done=true;if(aborted){tx.onabort?.();}else{if(hasWrite){data.value=clone(staged);commits++;}tx.oncomplete?.();}release();
            });
          }));return request;},
          put(value){if(mode!=='readwrite')throw new Error('Readonly');staged=clone(value);hasWrite=true;return {};},
          add(value){if(data.value!==undefined)throw new Error('Existing key');return this.put(value);}
        };}};return tx;
      }};req.result=db;if(fresh)req.onupgradeneeded?.();req.onsuccess?.();
    });return req;}
  };
}
