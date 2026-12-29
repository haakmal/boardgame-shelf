import {groupedOptions} from './authoring-choices.js?v=1.2.1';
import {el} from './dom.js';

/** A known-Thread selector with the original manual name escape hatch. */
export function threadChoice({config,key,choices,field,option,textControl,changed,discoveryError}) {
  const required=key==='thread', matching=choices.filter(item=>item.source===config.source);
  const root=el('div'), current=()=>config[key]||'';
  function write(value){if(value||required)config[key]=value;else delete config[key];}
  const manual=textControl(key,current(),value=>{write(required?value:value.trim());update();});
  manual.placeholder=required?'e.g. shelf':'Independent';
  const manualRow=field(matching.length?'Thread name':'Thread',manual,required?'Choose a page-local Thread name. No data is written when a visitor filters.':'Optional. Blank keeps this Weave independent. Use the same name and String as the other components on your page.');
  const note=el('p',null,'loom-muted');
  let select,custom=false;
  if(matching.length){
    select=el('select');select.name=`${key}-choice`;
    if(!required)select.append(option('','Independent'));
    groupedOptions(select,matching.map(item=>({value:item.name,label:item.name,group:item.origins.some(o=>o.kind==='saved')?'Saved Threads':item.origins.some(o=>o.kind==='theme')?'Theme Threads':'Weave connections'})));
    // A colon cannot occur in a valid Thread name.
    select.append(option(':custom','Enter a Thread name…'));
    select.addEventListener('change',async()=>{
      if(select.value===':custom'){custom=true;manualRow.hidden=false;manual.focus();return;}
      custom=false;write(select.value);manual.value=current();update();await changed();
    });
    root.append(field('Thread',select,'Known connections for this String. These are declarations, not live website mounts.'));
  }
  root.append(manualRow,note);
  function update(){
    const name=current(), found=matching.find(item=>item.name===name), other=choices.filter(item=>item.name===name&&item.source!==config.source);
    if(select){select.value=custom?':custom':found?name:!name&&!required?'':':custom';manualRow.hidden=select.value!==':custom';}
    const parts=[];
    if(found)parts.push(found.origins.map(o=>o.kind==='theme'?`${o.label} (theme)`:o.label).join(' · '));
    else if(name)parts.push('Custom Thread name; no matching declaration yet.');
    else if(!required)parts.push('Independent.');
    if(other.length)parts.push(`Also declared for ${[...new Set(other.map(o=>o.source))].join(', ')}. Use a different name if both Strings appear on the same page.`);
    if(discoveryError)parts.push(`Theme Thread discovery unavailable: ${discoveryError}`);
    note.textContent=parts.join(' ');note.hidden=!parts.length;
  }
  update();return root;
}
