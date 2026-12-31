import { el, button, icon } from './dom.js';
import { renderMarkdown } from '../core/content.js?v=1.5.0-alpha.2';
import {mountInlineReferences,inlineSegments} from './inline-references.js?v=1.5.0-alpha.2';
import {groupReferenceChoices,referenceAt} from './reference-editing.js?v=1.5.0-alpha.2';

export function formatMarkdown(text,start,end,kind){
  const delimiters={bold:'**',italic:'*',strike:'~~'};
  if(delimiters[kind]){
    const mark=delimiters[kind],selected=text.slice(start,end);
    if(selected.startsWith(mark)&&selected.endsWith(mark)&&selected.length>=2*mark.length){return {start,end,value:selected.slice(mark.length,-mark.length),selectStart:start,selectEnd:end-2*mark.length};}
    if(start>=mark.length&&text.slice(start-mark.length,start)===mark&&text.slice(end,end+mark.length)===mark){return {start:start-mark.length,end:end+mark.length,value:selected,selectStart:start-mark.length,selectEnd:end-mark.length};}
    return {start,end,value:mark+selected+mark,selectStart:start+mark.length,selectEnd:end+mark.length};
  }
  if(kind!=='bullet'&&kind!=='number')return null;
  const from=(start===0?0:text.lastIndexOf('\n',start-1)+1), stop=text.indexOf('\n',Math.max(start,end-1)), to=stop<0?text.length:stop;
  const lines=text.slice(from,to).split('\n');const rule=kind==='bullet'?/^\s*[-*+]\s+/:/^\s*\d+\.\s+/;
  const remove=lines.every(line=>rule.test(line));const value=lines.map((line,i)=>remove?line.replace(rule,''):(kind==='bullet'?'- ':`${i+1}. `)+line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, '')).join('\n');
  return {start:from,end:to,value,selectStart:from,selectEnd:from+value.length};
}
export function continueMarkdownList(text,position){
  const start=(position===0?0:text.lastIndexOf('\n',position-1)+1),line=text.slice(start,position),match=/^(\s*)([-*+]|(\d+)\.)\s+(.*)$/.exec(line);
  if(!match)return null;
  if(!match[4].trim()&&(text[position]==='\n'||position===text.length))return {start,end:position,value:'',selectStart:start,selectEnd:start};
  const value='\n'+match[1]+(match[3]?`${Number(match[3])+1}.`:match[2])+' ';
  return {start:position,end:position,value,selectStart:position+value.length,selectEnd:position+value.length};
}
export function searchReferenceChoices(choices,query){
  const terms=String(query??'').toLowerCase().trim().split(/\s+/).filter(Boolean);
  return choices.filter(choice=>{const text=`${choice.label} ${choice.source||''} ${choice.part||''} ${choice.itemId||''} ${choice.value}`.toLowerCase();return terms.every(term=>text.includes(term));});
}
let helpSequence=0;
export const markdownReferenceGroups=[
  ['Text and structure',[
    ['Paragraphs','First paragraph\n\nSecond paragraph'],['Line break','First line\nSecond line'],['Headings','# Heading through ###### Heading'],['Bold','**text** or __text__'],['Italic','*text* or _text_'],['Strikethrough','~~text~~'],['Blockquote','> Quote'],['Bulleted list','- Item\n- Item (also * or +)'],['Numbered list','1. First\n2. Second']]],
  ['Links, images and code',[
    ['Link','[Label](https://example.com)'],['Image','![Alt text](fabric/media/image.webp)'],['Inline code','`code`'],['Code block','```\ncode\n```'],['Escape formatting','\\*literal asterisk']]],
  ['Internal Field references',[
    ['Field value','[[servings]]'],['Whole structured list','[[ingredients]]'],['Whole item','[[ingredients.id=butter]]'],['Item subfield','[[ingredients.id=butter.quantity]]']]],
  ['Keyboard shortcuts',[
    ['Bold / Italic','Ctrl/Cmd+B / Ctrl/Cmd+I'],['Strikethrough','Ctrl/Cmd+Shift+X'],['Bulleted / numbered list','Ctrl/Cmd+Shift+8 / Ctrl/Cmd+Shift+7']]]
];
function referenceHelp(wrapper){
  const dialog=el('dialog',null,'project-dialog markdown-reference-dialog'), id=`markdown-reference-${++helpSequence}`;
  const title=el('h2','Markdown quick reference');title.id=id;dialog.setAttribute('aria-labelledby',id);
  const head=el('div',null,'inspector-head');head.append(title);
  const close=button('Close',()=>dialog.close(),'quiet','x');head.append(close);
  const body=el('div',null,'detail markdown-reference-content');
  body.append(el('p','Knott supports the following Markdown syntax. Tables, task lists, horizontal rules and raw HTML are not rendered as Markdown features.','hint'));
  for(const [heading,examples] of markdownReferenceGroups){
    const section=el('section');section.append(el('h3',heading));
    if(heading==='Internal Field references')section.append(el('p','Enable internal Field references in the Markdown field settings. Use field keys and stable item IDs from this Knot, not labels or row positions. Markdown and computed relation fields cannot be referenced. Insert reference separates list items from Knot fields. Choose a whole item or its part. Place the caret in an existing token and use Edit reference to change its selection. Inline references shows interactive resolved values while retaining Markdown source; switch it off to edit raw tokens. Rename an item in its structured list to update its references throughout this Knot.','hint'));
    const list=el('dl',null,'markdown-reference-examples');
    for(const [label,syntax] of examples){const row=el('div');const value=el('dd');value.append(el('code',syntax));row.append(el('dt',label),value);list.append(row);}
    section.append(list);body.append(section);
  }
  dialog.append(head,body);wrapper.append(dialog);
  const trigger=button('',()=>{dialog.showModal();close.focus();},'markdown-command markdown-reference-trigger','circle-question');
  trigger.title='Markdown quick reference';trigger.setAttribute('aria-label','Markdown quick reference');trigger.setAttribute('aria-haspopup','dialog');
  dialog.addEventListener('close',()=>trigger.focus({preventScroll:true}));
  dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();}});
  return trigger;
}
export function mountMarkdownEditor(wrapper,input,commit,references){
  const toolbar=el('div',null,'markdown-toolbar');toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','Markdown formatting');
  const preview=el('div',null,'markdown-preview markdown');preview.hidden=true;
  let inline,inlineToggle,sourceToggle,sourceHost,sourceMirror,openPicker;
  let mirroredSource;
  // The native textarea owns text, selection, undo and accessibility. The
  // decorative backdrop paints only the backgrounds of active reference spans.
  // It never accepts input or replaces any of the actual source characters.
  function syncSourceHighlight(){
    if(!sourceMirror)return;
    if(mirroredSource!==input.value){
      mirroredSource=input.value;
      const nodes=inlineSegments(input.value).map(segment=>el(segment.token?'mark':'span',segment.text));
      // A trailing newline in a textarea creates another visible line.
      if(input.value.endsWith('\n'))nodes.push(el('span','\u200b'));
      sourceMirror.replaceChildren(...nodes);
    }
    sourceMirror.scrollTop=input.scrollTop||0;sourceMirror.scrollLeft=input.scrollLeft||0;
  }
  function setInlineWanted(wanted){
    inlineWanted=wanted;
    sourceToggle?.setAttribute('aria-pressed',String(!wanted));
    inlineToggle?.setAttribute('aria-pressed',String(wanted));
  }
  const focusEditor=()=>inline?.active()?inline.focus():input.focus();
  function apply(change){if(!change||input.disabled)return;if(inline?.active()){inline.apply(change);return;}input.focus();input.setSelectionRange(change.start,change.end);
    // insertText uses the browser's native edit history where supported. Fall back to setRangeText.
    let inserted=false;try{inserted=document.execCommand?.('insertText',false,change.value)===true;}catch{}
    if(!inserted)input.setRangeText(change.value,change.start,change.end,'end');
    commit();
    input.setSelectionRange(change.selectStart,change.selectEnd);
  }
  const controls=[];
  for(const [kind,label,glyph,shortcut] of [['bold','Bold','B','Ctrl/Cmd+B'],['italic','Italic','I','Ctrl/Cmd+I'],['strike','Strikethrough','S','Ctrl/Cmd+Shift+X'],['bullet','Bulleted list','•','Ctrl/Cmd+Shift+8'],['number','Numbered list','1.','Ctrl/Cmd+Shift+7']]){
    const control=el('button',glyph,`markdown-command markdown-${kind}`);control.type='button';control.title=`${label} (${shortcut})`;control.setAttribute('aria-label',label);control.addEventListener('mousedown',event=>event.preventDefault());control.addEventListener('click',()=>apply(formatMarkdown(input.value,input.selectionStart,input.selectionEnd,kind)));controls.push(control);toolbar.append(control);
  }
  let picker,closePicker,updateReferenceCommand,pickerSource;
  if(references){
    const insert=el('button','Insert reference','markdown-command');insert.type='button';insert.setAttribute('aria-expanded','false');controls.push(insert);toolbar.append(insert);
    picker=el('div',null,'reference-picker');picker.hidden=true;
    const tabs=el('div',null,'reference-picker-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Reference source');
    const itemsTab=el('button','Structured items','markdown-command'),fieldsTab=el('button','Knot fields','markdown-command');itemsTab.type=fieldsTab.type='button';tabs.append(itemsTab,fieldsTab);
    const search=el('input');search.type='search';search.placeholder='Search references…';search.setAttribute('aria-label','Search Field references');search.autocomplete='off';
    const results=el('div',null,'reference-results');results.setAttribute('role','group');results.setAttribute('aria-label','Matching Field references');
    const status=el('p',null,'reference-result-status');status.setAttribute('role','status');
    picker.append(tabs,search,status,results);let start=0,end=0,groups=[],matches=[],buttons=[],actions=[],scope='items',editing=null;
    const currentToken=()=>referenceAt(input.value,input.selectionStart,input.selectionEnd);
    updateReferenceCommand=()=>{insert.textContent=currentToken()?'Edit reference':'Insert reference';};
    closePicker=(focus=false)=>{picker.hidden=true;insert.setAttribute('aria-expanded','false');if(focus)focusEditor();updateReferenceCommand();};
    function choose(choice){if(!choice)return;if(input.value!==pickerSource){closePicker();return;}const value=`[[${choice.value}]]`;closePicker();apply({start,end,value,selectStart:start+value.length,selectEnd:start+value.length});updateReferenceCommand();}
    function show(){
      itemsTab.setAttribute('aria-pressed',String(scope==='items'));fieldsTab.setAttribute('aria-pressed',String(scope==='fields'));
      matches=groups.filter(group=>(scope==='items'?group.kind==='item':group.kind==='field')&&searchReferenceChoices(group.parts,search.value).length);
      results.replaceChildren();buttons=[];actions=[];
      status.textContent=matches.length?`${matches.length} ${scope==='items'?(matches.length===1?'item':'items'):(matches.length===1?'field':'fields')}${scope==='items'?' · Choose a part, then select.':''}`:'No matching references';
      for(const group of matches){
        const row=el('div',null,'reference-choice-row'),control=el('button',null,'reference-result');control.type='button';control.dataset.reference=group.value;control.title=group.value;
        const label=el('span',group.label,'reference-result-label'),source=el('span',group.kind==='item'?`${group.source} · ${group.itemId}`:group.value,'reference-result-source');control.append(label,source);row.append(control);
        const matchingParts=searchReferenceChoices(group.parts,search.value);
        let part=group.parts.find(choice=>choice.value===editing?.token)||(matchingParts.length===1?matchingParts[0]:group.parts[0]);
        if(group.parts.length>1){
          const select=el('select',null,'reference-result-part-select');select.setAttribute('aria-label',`Part of ${group.label} (${group.itemId})`);
          for(const choice of group.parts){const option=el('option',choice.part);option.value=choice.value;select.append(option);}
          select.value=part.value;control.title=part.value;select.addEventListener('change',()=>{part=group.parts.find(choice=>choice.value===select.value)||group.parts[0];control.title=part.value;});row.append(select);
        }
        const action=()=>choose(part);control.addEventListener('click',action);buttons.push(control);actions.push(action);results.append(row);
      }
    }
    itemsTab.addEventListener('click',()=>{scope='items';show();search.focus();});fieldsTab.addEventListener('click',()=>{scope='fields';show();search.focus();});
    insert.addEventListener('mousedown',event=>event.preventDefault());
    openPicker=(span)=>{
      pickerSource=input.value;editing=span||currentToken();start=editing?.start??input.selectionStart??input.value.length;end=editing?.end??input.selectionEnd??start;groups=groupReferenceChoices(references.choices());
      const selected=groups.find(group=>group.parts.some(choice=>choice.value===editing?.token));scope=selected?(selected.kind==='item'?'items':'fields'):groups.some(group=>group.kind==='item')?'items':'fields';
      search.value=selected?.itemId||'';show();picker.hidden=false;insert.setAttribute('aria-expanded','true');search.focus();
    };
    insert.addEventListener('click',()=>{if(!picker.hidden){closePicker(true);return;}inline?.syncSelection();openPicker();});
    for(const event of ['click','keyup','select','input'])input.addEventListener(event,updateReferenceCommand);
    search.addEventListener('input',show);
    search.addEventListener('keydown',event=>{if(event.isComposing)return;if(event.key==='Enter'&&actions.length){event.preventDefault();actions[0]();}else if(event.key==='ArrowDown'&&buttons.length){event.preventDefault();buttons[0].focus();}});
    picker.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closePicker(true);return;}const index=buttons.indexOf(event.target);if(index<0)return;if(event.key==='ArrowDown'){event.preventDefault();buttons[Math.min(buttons.length-1,index+1)].focus();}else if(event.key==='ArrowUp'){event.preventDefault();(buttons[index-1]||search).focus();}});
    toolbar.append(picker);
  }
  const refresh=(reset=false)=>{if(picker&&(reset===true||(!picker.hidden&&input.value!==pickerSource)))closePicker();inline?.sync(reset);syncSourceHighlight();if(inlineToggle){inlineToggle.disabled=input.disabled||!preview.hidden;sourceToggle.disabled=inlineToggle.disabled;}updateReferenceCommand?.();if(!preview.hidden){const basePath=new URL('../../',import.meta.url).pathname;preview.innerHTML=renderMarkdown(input.value,{basePath,resolveReference:references?.resolveReference});}};
  const toggle=el('button','Preview','markdown-preview-toggle');toggle.type='button';toggle.setAttribute('aria-pressed','false');
  let inlineWanted=false;
  function keyCommand(event,applyChange){if(event.isComposing||input.disabled)return false;let change;
    if((event.ctrlKey||event.metaKey)&&!event.altKey){const key=event.key.toLowerCase(),kind=!event.shiftKey&&key==='b'?'bold':!event.shiftKey&&key==='i'?'italic':event.shiftKey&&key==='x'?'strike':event.shiftKey&&(key==='8'||event.code==='Digit8')?'bullet':event.shiftKey&&(key==='7'||event.code==='Digit7')?'number':null;if(kind)change=formatMarkdown(input.value,input.selectionStart,input.selectionEnd,kind);}
    else if(event.key==='Enter'&&!event.shiftKey&&input.selectionStart===input.selectionEnd)change=continueMarkdownList(input.value,input.selectionStart);
    if(change){event.preventDefault();applyChange(change);return true;}return false;
  }
  function showEditor(focus=true){
    if(!preview.hidden){inline?.disable();input.hidden=true;if(sourceHost)sourceHost.hidden=true;return;}
    if(inlineWanted){
      if(!inline){inline=mountInlineReferences(input,references,{commit,onSelection:updateReferenceCommand,onPicker:openPicker,onKey:keyCommand});wrapper.append(inline.host);inline.surface.addEventListener('pointerdown',()=>{if(picker&&!picker.hidden)closePicker();});}
      input.hidden=true;if(sourceHost)sourceHost.hidden=true;inline.enable();
    }else{inline?.disable();input.hidden=false;if(sourceHost)sourceHost.hidden=false;syncSourceHighlight();if(focus)input.focus();}
  }
  if(references){
    const viewSwitch=el('div',null,'editor-view-switch markdown-reference-switch');viewSwitch.setAttribute('role','group');viewSwitch.setAttribute('aria-label','Reference editing view');
    const changeView=wanted=>{if(input.disabled||!preview.hidden||wanted===inlineWanted)return;if(picker)closePicker();setInlineWanted(wanted);showEditor();};
    sourceToggle=button('',()=>changeView(false),'markdown-source-toggle');sourceToggle.append(icon('code'),el('span','Source','markdown-reference-label'));sourceToggle.setAttribute('aria-label','Source');sourceToggle.title='Edit raw Markdown source';
    inlineToggle=button('',()=>changeView(true),'inline-reference-toggle');inlineToggle.append(icon('link'),el('span','Inline references','markdown-reference-label'));inlineToggle.setAttribute('aria-label','Inline references');inlineToggle.title='Edit with interactive inline references';
    setInlineWanted(false);viewSwitch.append(sourceToggle,inlineToggle);toolbar.append(viewSwitch);controls.push(sourceToggle,inlineToggle);
  }
  toggle.onclick=()=>{const opening=preview.hidden;preview.hidden=!opening;controls.forEach(control=>control.disabled=opening);toggle.textContent=opening?'Edit':'Preview';toggle.setAttribute('aria-pressed',String(opening));if(opening){if(picker)closePicker();showEditor(false);refresh();}else showEditor();};toolbar.append(toggle,referenceHelp(wrapper));
  input.addEventListener('keydown',event=>keyCommand(event,apply));
  input.addEventListener('pointerdown',()=>{if(picker&&!picker.hidden)closePicker();});
  // Keep original textarea mounted for form state, source conversion and validation.
  input.replaceWith(toolbar);
  if(references){
    sourceHost=el('div',null,'markdown-source-host');sourceMirror=el('div',null,'markdown-source-highlight');sourceMirror.setAttribute('aria-hidden','true');
    sourceHost.append(sourceMirror,input);wrapper.append(sourceHost,preview);
    input.addEventListener('input',syncSourceHighlight);input.addEventListener('scroll',syncSourceHighlight);
    syncSourceHighlight();
  }else wrapper.append(input,preview);
  input.addEventListener('invalid',()=>{if(!preview.hidden)toggle.onclick();if(inline?.active()){setInlineWanted(false);showEditor();}});
  return refresh;
}
