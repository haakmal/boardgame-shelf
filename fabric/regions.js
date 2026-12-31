import {regionMarkup} from '../knott/core/fabric-regions.js?v=1.5.0-alpha.2';
import {loadThemeContract} from '../knott/core/theme-contract.js?v=1.5.0-alpha.2';

/** Expand unbuilt slots before mounting Weaves, using the page's existing owner. */
export async function mountRegions(scope,{knott,config,theme,contract}={}) {
  const roots=[...scope.querySelectorAll('[data-knott-region]')].filter(root=>!root.closest?.('template'));
  if(scope.matches?.('[data-knott-region]')&&!roots.includes(scope))roots.unshift(scope);
  if(!roots.some(root=>root.getAttribute('data-knott-region-built')===null))return;
  config??=await knott.config();theme??=config.fabric?.theme||'index';
  contract??=await loadThemeContract(knott,theme);
  const placements=config.fabric?.themeSettings?.[theme]?.regions, pending=[],seen=new Set();
  for(const root of roots){
    const id=root.getAttribute('data-knott-region'),html=regionMarkup(contract,placements,id);
    if(html===null)continue;
    if(seen.has(id))throw new Error(`Region ${id} occurs more than once on this page.`);seen.add(id);
    if(root.closest?.('[data-knott-string], [data-knott-knot]'))throw new Error(`Keep Region ${id} outside Field binding scopes.`);
    if(root.getAttribute('data-knott-region-built')!==null)continue;
    if(root.tagName!=='DIV'||(root.innerHTML??root.textContent??'').trim()||root.children?.length)throw new Error(`Region ${id} needs an empty div slot.`);
    pending.push({root,id});
  }
  // Validate every slot first, then construct actual embed nodes without
  // replacing authored content or a previously mounted Input.
  for(const {root,id} of pending){
    for(const weave of placements?.[id]||[]){const node=root.ownerDocument.createElement('section');node.className='knott-weave';node.setAttribute('data-knott-weave',weave);root.append(node);}
    root.setAttribute('data-knott-region-built','');
  }
}
