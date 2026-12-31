// Enhance the pre-rendered collection without altering the Page heading or theme.
import {loadString,renderCollectionHTML} from '../app.js?v=1.5.0-alpha.4';
export function collectionSubset(model,records){
  const positions=new Map(model.records.map((r,i)=>[r.id,i]));
  const indices=records.map(r=>positions.get(r.id));
  if(indices.some(i=>i===undefined))throw Error('Thread and collection snapshot differ.');
  return {...model,records,rows:indices.map(i=>model.rows[i]),links:indices.map(i=>model.links[i])};
}
export async function mountPageThreadCollections(scope,{knott,threads,definition,basePath='/'}){
  if(!definition)return ()=>{};
  const hosts=[...scope.querySelectorAll('[data-knott-page-collection]')];
  if(!hosts.length)return ()=>{};
  const thread=threads.open(definition.id,definition.source);
  let ticket=0,disposed=false,cache,previousSource;
  async function render(snapshot,refresh=false){
    if(disposed||snapshot.status==='loading')return;
    const current=++ticket;
    try{
      if(snapshot.status!=='ready')throw Error(snapshot.error||'Thread is unavailable.');
      const source=thread.sourceSnapshot();
      if(refresh||!cache||source.records!==previousSource?.records||source.schema!==previousSource?.schema){previousSource=source;cache=loadString(knott,definition.source,{basePath,snapshot:source});}
      const model=collectionSubset(await cache,snapshot.records);
      if(disposed||current!==ticket)return;
      for(const host of hosts){const html=renderCollectionHTML(model,host.dataset.view||'list');if(host.innerHTML!==html)host.innerHTML=html;}
    }catch(error){if(disposed||current!==ticket)return;for(const host of hosts){host.textContent=`Could not load collection: ${error.message}`;}}
  }
  const stop=thread.subscribe(snapshot=>void render(snapshot),{immediate:false});
  const unsubscribe=knott.subscribe('*',event=>{if(event?.string!==definition.source)void render(thread.snapshot(),true);});
  await render(await thread.ready());
  return ()=>{disposed=true;ticket++;stop();unsubscribe();};
}
