/** Opt-in, exact-URL application shell caching. Never runtime-cache data. */
export function offlineShellPlan({scope,version,assets}){
  const base=new URL(scope);
  if(!['http:','https:'].includes(base.protocol)||!base.pathname.endsWith('/')||base.search||base.hash||base.username||base.password||typeof version!=='string'||! /^[A-Za-z0-9._-]{1,80}$/.test(version)||!Array.isArray(assets)||!assets.length||assets.length>500)throw new Error('Invalid offline shell configuration.');
  const urls=new Set();
  for(const asset of assets){
    if(typeof asset!=='string'||!asset||asset.includes('\\'))throw new Error('Invalid shell asset.');
    const url=new URL(asset,base);
    if(url.origin!==base.origin||url.username||url.password||url.hash||! /\.(?:html|js|mjs|css|svg|png|ico|woff2?|webmanifest)$/.test(url.pathname)&&url.href!==base.href)throw new Error('Offline assets must be explicit same-origin shell files, not data or API endpoints.');
    if(url.pathname.endsWith('.html')&&!url.pathname.startsWith(base.pathname))throw new Error('Offline HTML must remain within the application scope.');
    if(urls.has(url.href))throw new Error('Duplicate offline shell asset.');
    urls.add(url.href);
  }
  if(!urls.has(base.href))throw new Error('Include the application start URL in its offline shell.');
  const prefix=`knott-shell:${encodeURIComponent(base.href)}:`;
  return Object.freeze({scope:base.href,prefix,cacheName:prefix+version,urls:Object.freeze([...urls])});
}
export function shellRequest(plan,request){return request.method==='GET'&&plan.urls.includes(request.url);}
export async function installOfflineShell(plan,{caches,fetcher}){
  // A version is immutable. Do not delete a working cache if an attempted
  // reinstall of that version fails; stage fetched responses before writes.
  const existing=await caches.keys();
  if(existing.includes(plan.cacheName)){
    const cache=await caches.open(plan.cacheName);
    for(const url of plan.urls)if(!await cache.match(url))throw new Error('Existing shell cache is incomplete. Remove it before reinstalling.');
    return;
  }
  const responses=[];
  for(const url of plan.urls){
    const response=await fetcher(url,{cache:'no-store',credentials:'omit',redirect:'error'});
    if(!response.ok||response.redirected||response.type==='opaque'||(response.url&&response.url!==url))throw new Error('Could not cache application asset: '+url);
    responses.push([url,response]);
  }
  const cache=await caches.open(plan.cacheName);
  try{for(const [url,response] of responses)await cache.put(url,response);}
  catch(error){await caches.delete(plan.cacheName);throw error;}
}
export async function activateOfflineShell(plan,caches){
  const cache=await caches.open(plan.cacheName);
  for(const url of plan.urls)if(!await cache.match(url))throw new Error('Application shell is incomplete.');
  for(const name of await caches.keys())if(name.startsWith(plan.prefix)&&name!==plan.cacheName)await caches.delete(name);
}
export function attachOfflineShell(worker,{version,assets}){
  const plan=offlineShellPlan({scope:worker.registration.scope,version,assets});
  worker.addEventListener('install',event=>event.waitUntil(installOfflineShell(plan,{caches:worker.caches,fetcher:worker.fetch.bind(worker)})));
  worker.addEventListener('activate',event=>event.waitUntil(activateOfflineShell(plan,worker.caches).then(()=>worker.clients.claim())));
  worker.addEventListener('fetch',event=>{
    if(!shellRequest(plan,event.request))return;
    event.respondWith(worker.caches.open(plan.cacheName).then(cache=>cache.match(event.request)).then(response=>response||worker.fetch(event.request)));
  });
  // No skipWaiting: a newer shell waits until existing pages have closed.
  return plan;
}
