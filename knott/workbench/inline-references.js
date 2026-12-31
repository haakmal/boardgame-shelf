import {el,icon} from './dom.js';
import {referenceOccurrences,groupReferenceChoices} from './reference-editing.js?v=1.5.0-alpha.2';

// Markdown offsets are UTF-16 offsets, just like textarea.selectionStart.
// The visual projection never becomes the persisted document.
export function inlineSegments(source){
  const segments=[];let at=0;
  for(const span of referenceOccurrences(source)){
    if(span.start>at)segments.push({start:at,end:span.start,text:source.slice(at,span.start)});
    segments.push({...span,text:source.slice(span.start,span.end)});at=span.end;
  }
  if(at<source.length)segments.push({start:at,end:source.length,text:source.slice(at)});
  return segments;
}
export function atomicRange(source,start,end=start){
  start=Math.max(0,Math.min(source.length,start));end=Math.max(start,Math.min(source.length,end));
  for(const span of referenceOccurrences(source)){
    if(start===end&&start>span.start&&start<span.end){start=end=span.end;continue;}
    if(start>span.start&&start<span.end)start=span.start;
    if(end>span.start&&end<span.end)end=span.end;
  }
  return {start,end};
}
const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
function previousCharacter(text,pos){if(!pos)return 0;const before=text.slice(0,pos);return pos-(graphemes?Array.from(graphemes.segment(before)).at(-1)?.segment.length||1:Array.from(before).at(-1).length);}
function nextCharacter(text,pos){if(pos===text.length)return pos;const after=text.slice(pos);return pos+(graphemes?graphemes.segment(after)[Symbol.iterator]().next().value.segment.length:Array.from(after)[0].length);}
export function inlineDeletion(source,start,end,type){
  if(start===end){
    if(type==='deleteContentBackward')start=previousCharacter(source,start);
    else if(type==='deleteContentForward')end=nextCharacter(source,end);
    else if(type==='deleteWordBackward')start-=source.slice(0,start).match(/(?:\s+|\S+\s*)$/u)?.[0].length||0;
    else if(type==='deleteWordForward')end+=source.slice(end).match(/^(?:\s+|\s*\S+)/u)?.[0].length||0;
    else if(/(?:Soft|Hard)LineBackward$/.test(type))start=start===0?0:source.lastIndexOf('\n',start-1)+1;
    else if(/(?:Soft|Hard)LineForward$/.test(type)){const next=source.indexOf('\n',end);end=next<0?source.length:next;}
    else if(type==='deleteEntireSoftLine'){start=start===0?0:source.lastIndexOf('\n',start-1)+1;const next=source.indexOf('\n',end);end=next<0?source.length:next+1;}
  }
  const range=atomicRange(source,start,end);return {...range,value:'',selectStart:range.start,selectEnd:range.start};
}
export function replaceInlineSource(source,change){
  const {start,end}=atomicRange(source,change.start,change.end);
  return {value:source.slice(0,start)+change.value+source.slice(end),start,end};
}
// Separate, bounded history for inline edits; native textarea history remains its own.
export function inlineHistory(limit=100){
  let undo=[],redo=[];
  return {record(state){undo.push(state);while(undo.length>limit||undo.reduce((n,s)=>n+s.value.length,0)>2_000_000)undo.shift();redo=[];},back(state){if(!undo.length)return null;redo.push(state);return undo.pop();},forward(state){if(!redo.length)return null;undo.push(state);return redo.pop();},clear(){undo=[];redo=[];}};
}

export function mountInlineReferences(input,references,{commit,onSelection,onPicker,onKey}){
  const host=el('div',null,'inline-reference-host');host.hidden=true;
  const surface=el('div',null,'inline-reference-editor');surface.contentEditable='true';surface.setAttribute('role','textbox');surface.setAttribute('aria-multiline','true');surface.setAttribute('aria-label',`Inline Markdown: ${input.name||'document'}`);surface.tabIndex=0;
  const menu=el('div',null,'inline-reference-menu');menu.hidden=true;menu.setAttribute('role','group');menu.setAttribute('aria-label','Reference parts');
  const status=el('p',null,'inline-reference-status');status.hidden=true;status.setAttribute('role','status');
  host.append(surface,menu,status);
  const history=inlineHistory(),chips=new Map();let active=false,rendered=null,composing=false,compositionBefore=null,menuAnchor=null;
  const showStatus=text=>{status.textContent=text;status.hidden=!text;};
  const snapshot=()=>({value:input.value,start:input.selectionStart??input.value.length,end:input.selectionEnd??input.value.length});
  const isChip=node=>chips.has(node);
  function nodeText(node){
    if(isChip(node))return chips.get(node).text;
    if(node.nodeType===3)return node.data;
    if(node.nodeName==='BR')return node.dataset?.inlineEnd==='true'?'':'\n';
    // Native IME/autocorrection may introduce a wrapper; never store its HTML.
    return Array.from(node.childNodes||[]).map((child,i)=>{const text=nodeText(child);return i>0&&/^(DIV|P)$/.test(child.nodeName)?'\n'+text:text;}).join('');
  }
  function offsetAt(node,offset){
    let found=false,result=0;
    function visit(current){
      if(current===node){found=true;result+=isChip(current)?(offset?nodeText(current).length:0):current.nodeType===3?Math.min(offset,current.data.length):Array.from(current.childNodes||[]).slice(0,offset).map(nodeText).join('').length;return;}
      if(isChip(current)){if(current.contains(node)){found=true;result+=nodeText(current).length;}else result+=nodeText(current).length;return;}
      if(current.nodeType===3||current.nodeName==='BR'){result+=nodeText(current).length;return;}
      for(const child of current.childNodes||[]){visit(child);if(found)return;}
    }
    visit(surface);return found?result:null;
  }
  function selection(){
    const sel=surface.ownerDocument.getSelection();if(!sel||!sel.rangeCount)return null;
    const range=sel.getRangeAt(0);if(!surface.contains(range.startContainer)||!surface.contains(range.endContainer))return null;
    const start=offsetAt(range.startContainer,range.startOffset),end=offsetAt(range.endContainer,range.endOffset);return start===null||end===null?null:{start,end};
  }
  function syncSelection(){if(!active||composing||input.disabled)return;const sel=selection();if(sel){const range=atomicRange(input.value,sel.start,sel.end);input.setSelectionRange(range.start,range.end);onSelection?.();}}
  function position(offset){
    let at=0;const nodes=Array.from(surface.childNodes);
    for(let i=0;i<nodes.length;i++){
      const node=nodes[i],length=nodeText(node).length;
      if(node.nodeType===3&&offset>=at&&offset<=at+length)return [node,offset-at];
      if(offset<=at)return [surface,i];
      if(offset<=at+length)return [surface,i+1];
      at+=length;
    }
    return [surface,nodes.length];
  }
  function select(start,end=start,focus=true){
    const range=atomicRange(input.value,start,end);input.setSelectionRange(range.start,range.end);
    if(!active||surface.contentEditable==='false')return;
    if(focus)surface.focus({preventScroll:true});
    const doc=surface.ownerDocument,sel=doc.getSelection(),domRange=doc.createRange();
    domRange.setStart(...position(range.start));domRange.setEnd(...position(range.end));sel.removeAllRanges();sel.addRange(domRange);input.setSelectionRange(range.start,range.end);onSelection?.();
  }
  function closeMenu(restore=false){const anchor=menuAnchor;menuAnchor=null;anchor?.setAttribute('aria-expanded','false');if(!menu.hidden){menu.hidden=true;menu.replaceChildren();}if(restore&&anchor?.isConnected)anchor.focus({preventScroll:true});}
  function display(span,groups){
    const resolved=references.resolveReference(span.token);const group=groups.find(g=>g.parts.some(p=>p.value===span.token));
    // Whole lists can be very long. Keep the chip compact; source and Preview retain full values.
    const text=resolved?.text==null?'':String(resolved.text);const count=group?.kind==='field'?groups.filter(p=>p.kind==='item'&&p.value.startsWith(group.value+'.id=')).length:0;const label=count?`${group.label} · ${count} ${count===1?'item':'items'}`:text;
    return {label:resolved?label||'(empty)':span.token,missing:!resolved,full:text};
  }
  function updateChip(node,span,groups){const value=display(span,groups);if(node.firstChild.textContent!==value.label)node.firstChild.textContent=value.label;node.classList.toggle('inline-reference-missing',value.missing);node.title=value.missing?`Unresolved: [[${span.token}]]`:`${value.full||'(empty)'} — [[${span.token}]]`;node.setAttribute('aria-label',`${value.missing?'Unresolved reference':'Reference'}: ${value.label}. Choose reference part.`);}
  function render(){
    closeMenu();chips.clear();const doc=surface.ownerDocument,fragment=doc.createDocumentFragment(),groups=groupReferenceChoices(references.choices());
    for(const span of inlineSegments(input.value)){
      if(!span.token){fragment.append(doc.createTextNode(span.text));continue;}
      const chip=el('span',null,'inline-reference-token');chip.contentEditable='false';chip.tabIndex=0;chip.setAttribute('role','button');chip.setAttribute('aria-expanded','false');chip.setAttribute('aria-haspopup','true');chip.append(el('span',null,'inline-reference-value'),icon('chevron-right'));chips.set(chip,span);updateChip(chip,span,groups);
      chip.addEventListener('mousedown',e=>e.preventDefault());chip.addEventListener('click',e=>{e.stopPropagation();openMenu(chip,span);});chip.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();openMenu(chip,span);}else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();closeMenu();select(e.key==='ArrowLeft'?span.start:span.end);}else if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();e.stopPropagation();apply({start:span.start,end:span.end,value:'',selectStart:span.start,selectEnd:span.start});}});
      fragment.append(chip);
    }
    if(!input.value||input.value.endsWith('\n')){const br=el('br');br.dataset.inlineEnd='true';fragment.append(br);}
    surface.replaceChildren(fragment);rendered=input.value;
  }
  function sync(reset=false){
    surface.contentEditable=input.disabled?'false':'true';surface.tabIndex=input.disabled?-1:0;
    surface.setAttribute('aria-disabled',String(input.disabled));surface.setAttribute('aria-required',String(input.required));
    if(!active||composing)return;
    if(reset||rendered!==input.value){const before=snapshot(),focused=surface.contains(surface.ownerDocument.activeElement);history.clear();render();if(focused)select(before.start,before.end);}
    else {const groups=groupReferenceChoices(references.choices());for(const [node,span] of chips)updateChip(node,span,groups);}
    for(const node of chips.keys())node.tabIndex=input.disabled?-1:0;if(input.disabled)closeMenu();
  }
  function save(state,start,end,focus=true){input.value=state;render();if(focus){select(start,end);const selection=surface.ownerDocument.getSelection(),r=selection?.rangeCount?selection.getRangeAt(0).getBoundingClientRect?.():null;if(r){const bounds=surface.getBoundingClientRect();if(r.bottom>bounds.bottom)surface.scrollTop+=r.bottom-bounds.bottom+8;else if(r.top<bounds.top)surface.scrollTop-=bounds.top-r.top+8;}}else input.setSelectionRange(start,end);commit();onSelection?.();showStatus('');}
  function apply(change){
    if(!change||input.disabled||composing)return;
    const before=snapshot(),next=replaceInlineSource(input.value,change);
    if(next.value===before.value){closeMenu();select(change.selectStart??next.start,change.selectEnd??change.selectStart??next.start);return;}
    history.record(before);const delta=next.start-change.start;
    save(next.value,(change.selectStart??change.start+change.value.length)+delta,(change.selectEnd??change.selectStart??change.start+change.value.length)+delta);
  }
  function undo(redo=false){if(input.disabled||composing)return;const next=redo?history.forward(snapshot()):history.back(snapshot());if(next)save(next.value,next.start,next.end);}
  function openMenu(anchor,span){
    if(input.disabled||!active||composing)return;if(menuAnchor===anchor&&!menu.hidden){closeMenu(true);return;}
    closeMenu();menuAnchor=anchor;anchor.setAttribute('aria-expanded','true');
    select(span.start,span.end,false);
    const groups=groupReferenceChoices(references.choices()),group=groups.find(g=>g.parts.some(p=>p.value===span.token))||groups.find(g=>g.kind==='item'&&span.token.startsWith(g.value+'.'));
    menu.append(el('p',group?.label||span.token,'inline-reference-menu-title'));
    for(const choice of group?.kind==='item'?group.parts:[]){
      const resolved=references.resolveReference(choice.value);const row=el('button',null,'inline-reference-option');row.type='button';row.setAttribute('aria-pressed',String(choice.value===span.token));row.append(el('span',choice.part),el('span',String(resolved?.text??'(unresolved)')||'(empty)','muted'));
      row.addEventListener('click',()=>{const value=`[[${choice.value}]]`;apply({start:span.start,end:span.end,value,selectStart:span.start+value.length,selectEnd:span.start+value.length});closeMenu();});menu.append(row);
    }
    const other=el('button','Choose another reference…','inline-reference-option');other.type='button';other.addEventListener('click',()=>{closeMenu();onPicker(span);});menu.append(other);
    menu.hidden=false;positionMenu();(menu.querySelector('button[aria-pressed="true"]')||menu.querySelector('button'))?.focus();
  }
  function positionMenu(){if(menu.hidden||!menuAnchor)return;const a=menuAnchor.getBoundingClientRect(),h=host.getBoundingClientRect(),bounds=surface.getBoundingClientRect();if(a.bottom<bounds.top||a.top>bounds.bottom){closeMenu();return;}menu.style.top=`${a.bottom-h.top+3}px`;menu.style.left=`${Math.max(0,Math.min(a.left-h.left,h.width-menu.offsetWidth))}px`;}
  // Prevent HTML ingress and use the same source model for ordinary text edits,
  // formatting, chip edits, clipboard and undo. Let IME compose natively.
  surface.addEventListener('beforeinput',event=>{
    if(!active||input.disabled)return;if(event.isComposing||composing)return;
    if(!event.cancelable)return;
    const type=event.inputType;event.preventDefault();syncSelection();let {start,end}=snapshot();
    const target=event.getTargetRanges?.()[0];if(target&&!(start===end&&/^deleteContent(?:Backward|Forward)$/.test(type))){const a=offsetAt(target.startContainer,target.startOffset),b=offsetAt(target.endContainer,target.endOffset);if(a!==null&&b!==null){start=a;end=b;}}
    if(type==='historyUndo'||type==='historyRedo'){undo(type==='historyRedo');return;}
    if(type==='insertParagraph'||type==='insertLineBreak'){apply({start,end,value:'\n',selectStart:start+1,selectEnd:start+1});return;}
    if(type==='insertText'||type==='insertReplacementText'||type==='insertFromComposition'){if(event.data!=null)apply({start,end,value:event.data,selectStart:start+event.data.length,selectEnd:start+event.data.length});return;}
    if(/^delete(?:Content|Word|SoftLine|HardLine|EntireSoftLine|ByCut|ByDrag)/.test(type)){apply(inlineDeletion(input.value,start,end,type));return;}
    if(type==='insertFromPaste'||type==='insertFromDrop'){const text=event.dataTransfer?.getData('text/plain');if(text!=null&&text!=='')apply({start,end,value:text,selectStart:start+text.length,selectEnd:start+text.length});return;}
    showStatus('This editing command is available in source mode.');
  });
  function reconcile(before){
    const value=nodeText(surface),range=selection()||{start:value.length,end:value.length},focused=surface.contains(surface.ownerDocument.activeElement);
    if(value!==before.value){history.record(before);save(value,range.start,range.end,focused);}else{render();if(focused)select(range.start,range.end);}
  }
  surface.addEventListener('compositionstart',()=>{syncSelection();compositionBefore=snapshot();composing=true;});
  surface.addEventListener('compositionend',()=>{if(!composing)return;composing=false;const before=compositionBefore;compositionBefore=null;reconcile(before);});
  surface.addEventListener('input',event=>{if(!composing&&!event.isComposing&&active)reconcile(snapshot());});
  surface.addEventListener('keydown',e=>{
    if(e.isComposing||composing){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();e.stopPropagation();}return;}syncSelection();const key=e.key.toLowerCase();
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&key==='a'){e.preventDefault();select(0,input.value.length);return;}
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&(key==='z'||key==='y')){e.preventDefault();undo(key==='y'||e.shiftKey);return;}
    if(!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(key==='arrowleft'||key==='arrowright')){const {start,end}=snapshot();if(start===end){const chip=referenceOccurrences(input.value).find(span=>key==='arrowleft'?span.end===start:span.start===start);if(chip){e.preventDefault();select(key==='arrowleft'?chip.start:chip.end);return;}}}
    if(onKey?.(e,apply))return;
  });
  for(const name of ['keyup','mouseup','focus'])surface.addEventListener(name,syncSelection);
  surface.addEventListener('click',()=>{closeMenu();syncSelection();});
  surface.addEventListener('scroll',positionMenu);
  surface.addEventListener('copy',event=>{syncSelection();const {start,end}=snapshot();if(start===end||!event.clipboardData||!selection())return;event.preventDefault();event.clipboardData.setData('text/plain',input.value.slice(start,end));});
  surface.addEventListener('cut',event=>{if(input.disabled)return;syncSelection();const {start,end}=snapshot();if(start===end||!event.clipboardData||!selection())return;event.preventDefault();event.clipboardData.setData('text/plain',input.value.slice(start,end));apply({start,end,value:'',selectStart:start,selectEnd:start});});
  surface.addEventListener('paste',event=>{if(input.disabled||!event.clipboardData)return;event.preventDefault();syncSelection();const {start,end}=snapshot(),value=event.clipboardData.getData('text/plain');if(!value)return;apply({start,end,value,selectStart:start+value.length,selectEnd:start+value.length});});
  // Dragging a token or rich DOM into the field is not a source-safe operation.
  surface.addEventListener('dragover',event=>event.preventDefault());surface.addEventListener('drop',event=>{event.preventDefault();showStatus('Use paste or source mode to insert dragged text.');});surface.addEventListener('dragstart',event=>event.preventDefault());
  menu.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeMenu(true);return;}const buttons=Array.from(menu.querySelectorAll('button')),i=buttons.indexOf(e.target);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();buttons[Math.max(0,Math.min(buttons.length-1,i+(e.key==='ArrowDown'?1:-1)))]?.focus();}});
  host.addEventListener('focusout',event=>{if(!host.contains(event.relatedTarget))closeMenu();});
  return {host,surface,active:()=>active,enable(){active=true;host.hidden=false;sync();const {start,end}=snapshot();select(start,end);},disable(){if(composing&&compositionBefore){composing=false;reconcile(compositionBefore);compositionBefore=null;}syncSelection();active=false;host.hidden=true;closeMenu();showStatus('');},sync,apply,select,syncSelection,focus(){const {start,end}=snapshot();select(start,end);},closeMenu};
}
