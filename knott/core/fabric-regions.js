// Regions are optional, ordered saved-Weave placements. They never own data,
// write configuration, or replace authored content outside their empty slot.
import {htmlTokens} from './fabric-bindings.js?v=1.5.0-alpha.2';
import {escapeHTML} from './content.js?v=1.5.0-alpha.2';

export function regionMarkup(contract,placements,id) {
  if(!contract?.regions?.some(r=>r.id===id))return null;
  const ids=Object.hasOwn(placements||{},id)?placements[id]:[];
  if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(v=>typeof v!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(v)))throw new Error(`Invalid Region ${id}.`);
  return ids.map(id=>`<section class="knott-weave" data-knott-weave="${escapeHTML(id)}"></section>`).join('');
}

/** Expand only explicitly empty div slots, outside templates/binding scopes. */
export function renderRegions(html,contract,placements) {
  if(!contract?.regions?.length)return html;
  const tokens=htmlTokens(html),changes=[],seen=new Set();let depth=0;
  for(const [i,t] of tokens.entries()){
    if(t.tag==='template'){depth+=t.close?-1:1;continue;}
    if(depth||t.close||!t.attrs.has('data-knott-region'))continue;
    const id=t.attrs.get('data-knott-region'),content=regionMarkup(contract,placements,id);
    if(content===null)continue;
    if(seen.has(id))throw new Error(`Region ${id} occurs more than once on this page.`);
    seen.add(id);
    const end=tokens[i+1];
    if(t.tag!=='div'||!end?.close||end.tag!=='div'||html.slice(t.end,end.start).trim())throw new Error(`Region ${id} needs an empty div slot.`);
    // A marker lets the browser keep the published placements instead of
    // replacing a mounted Input. Empty regions add no visible wrapper styles.
    changes.push({start:t.end-1,end:end.start,text:` data-knott-region-built="">${content}`});
  }
  for(const c of changes.reverse())html=html.slice(0,c.start)+c.text+html.slice(c.end);
  return html;
}
