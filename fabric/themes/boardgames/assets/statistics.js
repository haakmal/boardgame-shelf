// Presentation only. No data client, network reads, or statistical calculations.
const mounted = new WeakMap();
export function mountStatistics({document: doc=globalThis.document, Observer=globalThis.MutationObserver}={}) {
  const root=doc?.querySelector('[data-bg-statistics]');
  const toolbar=doc?.querySelector('[data-bg-statistics-toolbar]');
  if(!root || !toolbar) return () => {};
  mounted.get(root)?.();
  const buttons=Array.from(toolbar.querySelectorAll('[data-bg-statistics-mode]'));
  let mode='charts', alive=true;
  const original=new Map();
  function restore(){for(const [details,open] of original) details.open=open;original.clear();}
  function refresh(){
    if(!alive)return;
    const tables=Array.from(root.querySelectorAll('.knott-aggregate-data'));
    const current=new Set(tables);
    for(const [details] of original)if(!current.has(details))original.delete(details);
    // Keep the toolbar available when a filter temporarily yields no groups.
    if(tables.length)toolbar.hidden=false;
    if(mode==='data')for(const details of tables){if(!original.has(details))original.set(details,details.open);details.open=true;}
  }
  function select(value){
    if(!alive || !['charts','data'].includes(value))return;
    if(value==='charts')restore();
    mode=value;root.setAttribute('data-bg-statistics-view',value);
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.bgStatisticsMode===value));
    refresh();
  }
  const listeners=buttons.map(button=>{const handler=()=>select(button.dataset.bgStatisticsMode);button.addEventListener('click',handler);return ()=>button.removeEventListener('click',handler);});
  // The existing embed runtime replaces Aggregate output after Thread changes.
  // Observe child changes only; opening disclosures cannot recursively trigger us.
  const observer=typeof Observer==='function'?new Observer(refresh):null;
  observer?.observe(root,{childList:true,subtree:true});
  select('charts');
  const dispose=()=>{if(!alive)return;alive=false;observer?.disconnect();listeners.forEach(remove=>remove());restore();root.setAttribute('data-bg-statistics-view','charts');toolbar.hidden=true;for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.bgStatisticsMode==='charts'));if(mounted.get(root)===dispose)mounted.delete(root);};
  mounted.set(root,dispose);return dispose;
}
