import {el} from './dom.js';
const keys=['chains','weaves','preview'];
const defaults={'chains':[100],'weaves':[100],'preview':[100],'chains,weaves':[40,60],'chains,preview':[35,65],'weaves,preview':[60,40],'chains,weaves,preview':[35,40,25]};
const minWidth={chains:220,weaves:260,preview:220};
export function layoutState(raw){
  const visible=keys.filter(k=>Array.isArray(raw?.visible)&&raw.visible.includes(k));
  const widths={};for(const [key,base] of Object.entries(defaults)){
    const v=raw?.widths?.[key];widths[key]=Array.isArray(v)&&v.length===base.length&&v.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=10)&&Math.abs(v.reduce((a,b)=>a+b,0)-100)<.01?[...v]:[...base];
  }
  const desktop=visible.length?visible:['weaves','preview'];
  return {visible:desktop,widths,mobile:keys.includes(raw?.mobile)?raw.mobile:desktop.includes('weaves')?'weaves':desktop[0]};
}
export function resizePair(weights,index,delta,pixels=0,pairKeys=[]){
  const next=[...weights],total=next[index]+next[index+1];
  const left=Math.max(10,pixels?100*(minWidth[pairKeys[0]]||220)/pixels:0),right=Math.max(10,pixels?100*(minWidth[pairKeys[1]]||220)/pixels:0);
  if(left+right>total)return next;
  next[index]=Math.min(total-right,Math.max(left,next[index]+delta));next[index+1]=total-next[index];return next;
}
// Visibility is presentation only: panes are never reparented or remounted.
export const mobileLoomQuery='(max-width: 900px)';
export function mountLoomLayout({body,panes,toggles,onChange=()=>{},onResponsiveChange=()=>{},media=globalThis.matchMedia?.(mobileLoomQuery),storage,storageKey='knott:loom-layout:v1',allowChains=true}){
  let raw;try{storage??=globalThis.localStorage;raw=JSON.parse(storage?.getItem(storageKey)||'null');}catch{}
  let advancedState=layoutState(raw),basicState;
  try{basicState=layoutState(JSON.parse(storage?.getItem(`${storageKey}:basic`)||'null'));}catch{basicState=layoutState(null);}
  basicState.visible=basicState.visible.filter(k=>k!=='chains');if(!basicState.visible.length)basicState.visible=['weaves','preview'];if(basicState.mobile==='chains')basicState.mobile='weaves';
  let state=allowChains?advancedState:basicState,locked=false,drag=null,mobile=!!media?.matches;
  const visible=()=>mobile?[state.mobile]:state.visible;
  const separators=keys.slice(0,-1).map(k=>{
    const handle=el('div',null,'loom-resize');handle.setAttribute('role','separator');handle.setAttribute('aria-orientation','vertical');handle.tabIndex=0;handle.dataset.after=k;
    handle.addEventListener('keydown',e=>{
      if(mobile||locked||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const index=state.visible.indexOf(k),weights=state.widths[state.visible.join(',')];
      if(index<0||index>=weights.length-1)return;
      resize(index,e.key==='Home'?-100:e.key==='End'?100:e.key==='ArrowLeft'?-2:2);persist();
    });
    handle.addEventListener('pointerdown',e=>{
      if(mobile||locked||e.button!==0)return;const index=state.visible.indexOf(k),pixels=available();if(index<0||index>=state.visible.length-1||!pixels)return;
      e.preventDefault();drag={handle,id:e.pointerId,x:e.clientX,index,weights:[...state.widths[state.visible.join(',')]],pixels};handle.setPointerCapture?.(e.pointerId);handle.focus();
    });
    handle.addEventListener('pointermove',e=>{if(drag?.handle!==handle||drag.id!==e.pointerId)return;const key=state.visible.join(',');state.widths[key]=resizePair(drag.weights,drag.index,(e.clientX-drag.x)*100/drag.pixels,drag.pixels,state.visible.slice(drag.index,drag.index+2));render();});
    function finish(e){if(drag?.handle===handle&&drag.id===e.pointerId){drag=null;persist();}}
    handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);handle.addEventListener('lostpointercapture',finish);return handle;
  });
  body.append(panes.chains,separators[0],panes.weaves,separators[1],panes.preview);
  function available(){return Math.max(0,(body.getBoundingClientRect?.().width||0)-8*(state.visible.length-1));}
  function persist(){try{storage?.setItem(allowChains?storageKey:`${storageKey}:basic`,JSON.stringify(state));}catch{}}
  function resize(index,delta){const k=state.visible.join(',');state.widths[k]=resizePair(state.widths[k],index,delta,available(),state.visible.slice(index,index+2));render();}
  function render(){
    const active=visible(),weights=state.widths[active.join(',')];const grid=[];
    for(const k of keys){const index=active.indexOf(k),shown=index!==-1;panes[k].hidden=!shown;toggles[k].setAttribute('aria-pressed',String(shown));toggles[k].setAttribute('aria-expanded',String(shown));toggles[k].hidden=k==='chains'&&!allowChains;toggles[k].disabled=locked||(k==='chains'&&!allowChains)||(!mobile&&shown&&active.length===1);
      if(shown){grid.push(`minmax(${minWidth[k]}px,${weights[index]}fr)`);if(index<weights.length-1)grid.push('8px');}
    }
    for(const handle of separators){const index=active.indexOf(handle.dataset.after);handle.hidden=mobile||index<0||index===weights.length-1;handle.tabIndex=handle.hidden||locked?-1:0;handle.setAttribute('aria-disabled',String(locked));if(!handle.hidden){const pair=weights[index]+weights[index+1];handle.setAttribute('aria-label',`Resize ${state.visible[index]} and ${state.visible[index+1]}`);handle.setAttribute('aria-controls',`${panes[state.visible[index]].id} ${panes[state.visible[index+1]].id}`);const pixels=available();const minLeft=Math.max(10,pixels?100*minWidth[state.visible[index]]/pixels:0),minRight=Math.max(10,pixels?100*minWidth[state.visible[index+1]]/pixels:0);handle.setAttribute('aria-valuemin',String(Math.min(Math.round(weights[index]/pair*100),Math.ceil(minLeft/pair*100))));handle.setAttribute('aria-valuemax',String(Math.max(Math.round(weights[index]/pair*100),Math.floor((pair-minRight)/pair*100))));handle.setAttribute('aria-valuenow',String(Math.round(weights[index]/pair*100)));}}
    body.style?.setProperty('--loom-grid',mobile?'minmax(0,1fr)':grid.join(' '));body.dataset.panelCount=String(active.length);body.dataset.layout=mobile?'single':'split';
  }
  function set(k,shown){
    if(!keys.includes(k)||(k==='chains'&&!allowChains))return false;
    if(mobile){if(!shown||state.mobile===k)return false;state.mobile=k;}
    else {if(state.visible.includes(k)===shown||(!shown&&state.visible.length===1))return false;state.visible=keys.filter(v=>v===k?shown:state.visible.includes(v));}
    drag=null;render();persist();onChange(k,shown);return true;
  }
  function responsiveChange(event){const next=!!event.matches;if(next===mobile)return;mobile=next;drag=null;render();onResponsiveChange();}
  if(media?.addEventListener)media.addEventListener('change',responsiveChange);else media?.addListener?.(responsiveChange);
  render();return {setChainsAvailable(value){value=!!value;if(value===allowChains)return;allowChains=value;drag=null;state=allowChains?advancedState:basicState;render();},set,toggle:k=>!locked&&set(k,mobile||!state.visible.includes(k)),shown:k=>visible().includes(k),isMobile:()=>mobile,lock:value=>{locked=!!value;if(locked)drag=null;render();},destroy(){drag=null;if(media?.removeEventListener)media.removeEventListener('change',responsiveChange);else media?.removeListener?.(responsiveChange);}};
}
