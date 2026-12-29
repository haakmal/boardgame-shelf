import {el} from './dom.js';
// Shared type vocabulary for authoring; never change stored identifiers.
export const weaveKinds = Object.freeze({randomiser:{label:'Randomiser',icon:'shuffle'},filter:{label:'Filtered list',icon:'list'},counter:{label:'Counter',icon:'hash'},aggregate:{label:'Aggregate',icon:'chart-column'},form:{label:'Input',icon:'input'},'filter-controls':{label:'Filter',icon:'filter'},'reference-matcher':{label:'Reference matcher',icon:'link'}});
export const weaveKind = type => Object.hasOwn(weaveKinds,type)?weaveKinds[type]:{label:'Other Weaves',icon:'grid-lines'};
export function groupedOptions(select, entries) {
  const groups=new Map();
  for(const {value,label,group} of entries){
    const option=el('option',label);option.value=String(value);
    if(!group){select.append(option);continue;}
    if(!groups.has(group)){const node=el('optgroup');node.label=group;groups.set(group,node);select.append(node);}
    groups.get(group).append(option);
  }
  return select;
}
export function weaveOptions(items) {
  return items.map(w=>({value:w.id,label:w.name||w.id,group:weaveKind(w.type).label})).sort((a,b)=>a.group.localeCompare(b.group)||a.label.localeCompare(b.label));
}
export function threadOptions(items,strings={}) {
  return items.map(t=>({value:t.id,label:t.name||t.id,group:strings[t.source]?.label||t.source})).sort((a,b)=>a.group.localeCompare(b.group)||a.label.localeCompare(b.label));
}
