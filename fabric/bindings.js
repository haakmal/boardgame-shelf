// Browser enhancement uses the same Field renderer as the publisher. The caller
// owns its Knott client and registry, so ordinary embeds and collections share it.
import {bindingSpec,bindingData,renderBindingScope,bindingOutput} from '../knott/core/fabric-bindings.js?v=1.5.0-alpha.2';
import {stringPath,normalizeBasePath} from '../knott/core/routes.js';
import {loadThemeContext,roleSource} from '../knott/core/theme-contract.js?v=1.5.0-alpha.2';
const mounted=new WeakSet();
export async function mountBindings(scope,{knott,threads,context={},basePath='/'}={}){
  const roots=[...scope.querySelectorAll('[data-knott-string], [data-knott-knot]')];
  if(scope.matches?.('[data-knott-string], [data-knott-knot]'))roots.unshift(scope);
  const cleanups=[],config=await knott.config(),theme=await loadThemeContext(knott,config);
  if(!context.stringId){const current=globalThis.location?.pathname?.replace(/index\.html$/,'').replace(/\/?$/,'/');const route=Object.keys(config.strings||{}).find(id=>{const value=stringPath(config,id);return value!==null&&current===`${normalizeBasePath(basePath)}${value}/`;});context={...context,stringId:route||config.fabric?.string||Object.keys(config.strings||{})[0]};}
  const roles={};
  for(const def of theme?.contract.roles||[]){const source=roleSource(def,theme);if(source&&theme.roles[def.key])(roles[source]??={})[def.key]=theme.roles[def.key];}
  for(const root of roots){
    if(mounted.has(root)||root.closest?.('template'))continue;
    mounted.add(root);let alive=true,ticket=0,stop,unsubscribe,sourceSnapshot,dataPromise,previous;
    const html=root.outerHTML,output=root.querySelector('[data-knott-results]')||root;
    const failure=error=>{if(!alive)return;const node=root.ownerDocument.createElement('p');node.className='empty-value';node.setAttribute('role','status');node.textContent=`Could not load content: ${error.message||error}`;output.replaceChildren(node);previous=undefined;};
    cleanups.push(()=>{alive=false;ticket++;stop?.();unsubscribe?.();mounted.delete(root);});
    try{
      const spec=bindingSpec(html,context);const thread=spec.thread?threads.open(spec.thread,spec.source):null;
      async function render(snapshot,refresh=false){
        const current=++ticket;
        try{
          if(snapshot&&snapshot.status==='loading')return;
          if(snapshot&&snapshot.status!=='ready')throw new Error(snapshot.error||'Thread is not ready.');
          const source=thread?.sourceSnapshot();
          if(refresh||!dataPromise||source?.records!==sourceSnapshot?.records||source?.schema!==sourceSnapshot?.schema){sourceSnapshot=source;dataPromise=bindingData(knott,spec.source,{snapshot:source,roles:roles[spec.source]||{}});}
          const data=await dataPromise;
          const result=bindingOutput(renderBindingScope(html,{context,data,config,basePath,records:snapshot?.records??data.records}),context);
          if(!alive||current!==ticket)return;
          if(previous!==result){output.innerHTML=result;previous=result;}
        }catch(error){if(alive&&current===ticket)failure(error);}
      }
      stop=thread?.subscribe(snapshot=>void render(snapshot),{immediate:false});
      unsubscribe=knott.subscribe?.('*',event=>{if(thread&&event?.string===spec.source)return;void render(thread?.snapshot(),true);});
      if(thread)await thread.ready();
      await render(thread?.snapshot());
    }catch(error){failure(error);}
  }
  return ()=>cleanups.splice(0).forEach(fn=>fn());
}
