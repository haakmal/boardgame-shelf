// Shared light-dismiss help overlays. Preserve details/summary semantics and IDs.
export function mountHelpPopups(doc=document, win=window) {
  let active=null;
  function close(restore=false) {
    if(!active)return;
    const {hint,summary,panel}=active;active=null;
    if(typeof panel.hidePopover==='function') {try{panel.hidePopover();}catch{}}
    hint.open=false;panel.removeAttribute('popover');panel.style.removeProperty('left');panel.style.removeProperty('top');panel.style.removeProperty('max-height');
    if(restore)summary.focus();
  }
  function position(){
    if(!active)return;
    const {hint,summary,panel}=active;
    if(!doc.body.contains(hint)||!hint.open||(summary.getClientRects&&!summary.getClientRects().length)){close();return;}
    const a=summary.getBoundingClientRect(), rect=panel.getBoundingClientRect();
    const anchor={top:a.top??0,bottom:a.bottom??a.height,right:a.right??a.width};
    const width=win.innerWidth, height=win.innerHeight || 800;
    if(anchor.bottom<0||anchor.top>height){close();return;}
    const below=height-anchor.bottom-12, above=anchor.top-12;
    const placeAbove=below<Math.min(rect.height,100)&&above>below;
    const available=Math.max(32,placeAbove?above:below);
    panel.style.setProperty('max-height',`${available}px`);
    panel.style.setProperty('left',`${Math.max(8,Math.min(anchor.right-rect.width,width-rect.width-8))}px`);
    panel.style.setProperty('top',`${Math.max(8,placeAbove?anchor.top-Math.min(rect.height,available)-6:anchor.bottom+6)}px`);
  }
  doc.addEventListener('click',event=>{
    const summary=event.target.closest?.('summary'),hint=summary?.parentElement;
    if(hint?.matches?.('details.field-help')){
      event.preventDefault();
      if(active?.hint===hint){close();return;}
      close();const panel=hint.querySelector('p');if(!panel)return;
      hint.open=true;active={hint,summary,panel};
      if(typeof panel.showPopover==='function'){
        panel.setAttribute('popover','manual');try{panel.showPopover();}catch{panel.removeAttribute('popover');}
      }
      position();return;
    }
    if(active&&!active.hint.contains(event.target))close();
  },true);
  doc.addEventListener('keydown',event=>{if(event.key==='Escape'&&active){event.preventDefault();event.stopImmediatePropagation?.();close(true);}},true);
  doc.addEventListener('toggle',event=>{if(event.target===active?.hint&&!active.hint.open)close();},true);
  win.addEventListener('resize',position);win.addEventListener('scroll',position,true);
  // Rerendering a field, closing a dialog, or switching workspace dismisses help.
  if(typeof MutationObserver==='function')new MutationObserver(()=>{if(active&&(!doc.body.contains(active.hint)||!active.summary.getClientRects().length))close();}).observe(doc.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','open']});
  return {close};
}
