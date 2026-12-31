import {loadSavedChains} from './chain.js?v=1.5.0-alpha.4';
import {mountChainView} from './chain-view.js?v=1.5.0-alpha.4';

/** Mount one saved Chain by stable ID. Invalid definitions remain visible as errors. */
export async function mountSavedChain(host,{knott,id=host.getAttribute('data-knott-chain'),writer,threads,basePath='/',initialMode='stage',validate=()=>{},isCurrent=()=>true}={}){
  const doc=host.ownerDocument||globalThis.document;
  if(doc?.head&&!doc.querySelector('link[data-knott-chain-style]')){const style=doc.createElement('link');style.rel='stylesheet';style.href=new URL('./chain.css?v=04.20.7',import.meta.url).href;style.setAttribute('data-knott-chain-style','');doc.head.append(style);}
  const status=host.ownerDocument?.createElement('p')||document.createElement('p');status.setAttribute('role','status');status.textContent='Loading Chain…';host.replaceChildren(status);
  try{
    const chain=(await loadSavedChains(knott)).find(c=>c.id===id);
    if(!chain)throw Error(`Saved Chain not found: ${id||'(empty ID)'}.`);
    await validate(chain);
    if(!isCurrent())return ()=>{};
    const view=mountChainView({host,knott,chain,writer,threads,basePath,initialMode,presentation:'standard'});
    await view.ready;
    if(!isCurrent())view.destroy();
    return ()=>view.destroy();
  }catch(error){if(isCurrent()){host.replaceChildren(status);status.textContent=`Could not load Chain: ${error.message}`;}return ()=>{};}
}
/** Each placement has an independent execution context. Shared Threads are borrowed, never disposed. */
export async function mountSavedChains(root,options){
  const hosts=Array.from(root.querySelectorAll('[data-knott-chain]'));
  const disposers=await Promise.all(hosts.map(host=>mountSavedChain(host,{...options,id:host.getAttribute('data-knott-chain')})));
  return ()=>disposers.forEach(dispose=>dispose());
}
