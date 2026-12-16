import { el, helpHint } from './dom.js';
import { renderMarkdown } from '../core/content.js?v=04.14.1';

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
export function mountMarkdownEditor(wrapper,input,commit,references){
  const toolbar=el('div',null,'markdown-toolbar');toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','Markdown formatting');
  const preview=el('div',null,'markdown-preview markdown');preview.hidden=true;
  function apply(change){if(!change||input.disabled)return;input.focus();input.setSelectionRange(change.start,change.end);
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
  let picker,closePicker;
  if(references){
    const insert=el('button','Insert reference','markdown-command');insert.type='button';insert.setAttribute('aria-expanded','false');controls.push(insert);toolbar.append(insert);
    picker=el('div',null,'reference-picker');picker.hidden=true;
    const search=el('input');search.type='search';search.placeholder='Search Fields, items or keys…';search.setAttribute('aria-label','Search Field references');search.autocomplete='off';
    const results=el('div',null,'reference-results');results.setAttribute('role','group');results.setAttribute('aria-label','Matching Field references');
    const status=el('p',null,'reference-result-status');status.setAttribute('role','status');
    picker.append(search,status,results);let start=0,end=0,choices=[],matches=[],buttons=[];
    closePicker=(focus=false)=>{picker.hidden=true;insert.setAttribute('aria-expanded','false');if(focus)input.focus();};
    function choose(choice){if(!choice)return;const value=`[[${choice.value}]]`;closePicker();apply({start,end,value,selectStart:start+value.length,selectEnd:start+value.length});}
    function show(){matches=searchReferenceChoices(choices,search.value);results.replaceChildren();buttons=[];
      status.textContent=matches.length?`${matches.length} ${matches.length===1?'reference':'references'}`:'No matching references';
      if(matches.length){const headings=el('div',null,'reference-result-heading');for(const label of ['Reference','Source','Part'])headings.append(el('span',label));results.append(headings);}
      for(const choice of matches){const control=el('button',null,'reference-result');control.type='button';control.dataset.reference=choice.value;control.title=choice.value;control.append(el('span',choice.label,'reference-result-label'),el('span',choice.source||'Recipe','reference-result-source'),el('span',choice.part||'Field','reference-result-part'));control.addEventListener('click',()=>choose(choice));buttons.push(control);results.append(control);}
    }
    insert.addEventListener('mousedown',event=>event.preventDefault());
    insert.addEventListener('click',()=>{if(!picker.hidden){closePicker(true);return;}start=input.selectionStart??input.value.length;end=input.selectionEnd??start;choices=references.choices();search.value='';show();picker.hidden=false;insert.setAttribute('aria-expanded','true');search.focus();});
    search.addEventListener('input',show);
    search.addEventListener('keydown',event=>{if(event.isComposing)return;if(event.key==='Enter'){event.preventDefault();choose(matches[0]);}else if(event.key==='ArrowDown'&&buttons.length){event.preventDefault();buttons[0].focus();}});
    picker.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closePicker(true);return;}const index=buttons.indexOf(event.target);if(index<0)return;if(event.key==='ArrowDown'){event.preventDefault();buttons[Math.min(buttons.length-1,index+1)].focus();}else if(event.key==='ArrowUp'){event.preventDefault();(buttons[index-1]||search).focus();}});
    toolbar.append(picker);
  }
  const refresh=()=>{if(!preview.hidden){const basePath=new URL('../../',import.meta.url).pathname;preview.innerHTML=renderMarkdown(input.value,{basePath,resolveReference:references?.resolveReference});}};
  const toggle=el('button','Preview','markdown-preview-toggle');toggle.type='button';toggle.setAttribute('aria-pressed','false');
  toggle.onclick=()=>{const opening=preview.hidden;preview.hidden=!opening;input.hidden=opening;controls.forEach(control=>control.disabled=opening);toggle.textContent=opening?'Edit':'Preview';toggle.setAttribute('aria-pressed',String(opening));if(opening){if(picker)closePicker();refresh();}else input.focus();};toolbar.append(toggle,helpHint('Bold **text**, italic *text*, strikethrough ~~text~~, lists - item or 1. item, headings # Heading, quotes > Quote, [link](https://example.com), inline `code` and fenced code. Ctrl/Cmd+B, I, Shift+X, Shift+8 and Shift+7 are formatting shortcuts.','Markdown help'));
  input.addEventListener('keydown',event=>{if(event.isComposing||input.disabled)return;let change;
    if((event.ctrlKey||event.metaKey)&&!event.altKey){const key=event.key.toLowerCase(),kind=!event.shiftKey&&key==='b'?'bold':!event.shiftKey&&key==='i'?'italic':event.shiftKey&&key==='x'?'strike':event.shiftKey&&(key==='8'||event.code==='Digit8')?'bullet':event.shiftKey&&(key==='7'||event.code==='Digit7')?'number':null;if(kind)change=formatMarkdown(input.value,input.selectionStart,input.selectionEnd,kind);}
    else if(event.key==='Enter'&&!event.shiftKey&&input.selectionStart===input.selectionEnd)change=continueMarkdownList(input.value,input.selectionStart);
    if(change){event.preventDefault();apply(change);}
  });
  // Keep original textarea mounted for form state, source conversion and validation.
  input.replaceWith(toolbar);wrapper.append(input,preview);
  input.addEventListener('invalid',()=>{if(!preview.hidden)toggle.onclick();});
  return refresh;
}
