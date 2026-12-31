import {assertRecordAdapter} from './record-adapter.js?v=1.5.0-alpha.3';
import {chainPath} from './chains.js?v=1.5.0-alpha.4';

/** Opt-in runtime client. Supply only saved definitions, never a repository reader. */
export async function createDeviceApplicationClient(adapter,definitions={}) {
  assertRecordAdapter(adapter);
  if(adapter.kind!=='device'||adapter.writeMode!=='direct')throw new Error('A device record adapter is required.');
  const config=await adapter.config();
  const allowed=new Set([config.weaves||'fabric/weaves/saved.yaml',chainPath]);
  for(const def of Object.values(config.strings||{}))if(allowed.has(def.data)||allowed.has(def.schema))throw new Error('Definition path conflicts with a String.');
  const files=new Map();
  for(const [path,value] of Object.entries(definitions)){
    if(!allowed.has(path)||typeof value!=='string')throw new Error('Only explicit saved Weave and Chain definitions are supported.');
    files.set(path,value);
  }
  return Object.freeze({...adapter,async readFile(path,{optional=false}={}){
    if(!allowed.has(path))throw new Error('Device runtime cannot read repository files.');
    if(files.has(path))return files.get(path);
    if(optional)return null;
    throw new Error('Definition file not supplied.');
  }});
}
