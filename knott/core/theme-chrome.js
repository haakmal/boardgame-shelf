import {htmlTokens} from './fabric-bindings.js?v=1.5.0-alpha.2';
import {escapeHTML} from './content.js?v=1.5.0-alpha.2';

/** Common controls available to every theme; a theme opts in with data-knott-chrome markers. */
export const THEME_CHROME_OPTIONS = Object.freeze([
  {id:'site-name',label:'Site name',kind:'identity',defaultLabel:'Theme site name',description:'Changes the visible site identity where the theme marks it.'},
  {id:'workbench',label:'Workbench',kind:'link',defaultLabel:'Workbench',description:'The link to Knott editing.'},
  {id:'handbook',label:'Handbook',kind:'link',defaultLabel:'Handbook',description:'The link to the project handbook.'},
  {id:'themes',label:'Themes',kind:'link',defaultLabel:'Themes',description:'The link to the theme directory.'},
  {id:'home',label:'Home / return',kind:'link',defaultLabel:'Home',description:'The link back to the collection or homepage.'}
]);

const own=(value,key)=>value!=null&&Object.hasOwn(value,key);
const runtimeState=new WeakMap();

function matchingClose(tokens,index){
  const first=tokens[index];if(first.void)return -1;
  const stack=[first.tag];
  for(let i=index+1;i<tokens.length;i++){
    const token=tokens[i];
    if(token.close){if(stack.pop()!==token.tag)return -1;if(!stack.length)return i;}
    else if(!token.void&&!/\/\s*>$/.test(token.raw))stack.push(token.tag);
  }
  return -1;
}
function addAttributes(raw,values){
  let result=raw;
  for(const [name,value] of Object.entries(values)){
    const pattern=new RegExp(`\\s${name}(?:\\s*=\\s*([\"'])(.*?)\\1)?(?=\\s|/?>)`,'i');
    const replacement=` ${name}=\"${escapeHTML(value)}\"`;
    if(pattern.test(result))result=result.replace(pattern,replacement);
    else{
      const close=/\s*\/?>$/.exec(result)?.[0]||'>';
      result=result.slice(0,-close.length)+replacement+close;
    }
  }
  return result;
}
function replacements(html,edits){let result=html;for(const edit of edits.sort((a,b)=>b.start-a.start))result=result.slice(0,edit.start)+edit.value+result.slice(edit.end);return result;}

function inferChromeKey(token){
  if(token.tag!=='a')return null;
  const href=token.attrs.get('href')||'';
  if(!href||/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(href))return null;
  const path=href.split(/[?#]/,1)[0].replace(/\/+$/,'/');
  if(/(?:^|\/)knott\/$/.test(path))return 'workbench';
  if(/(?:^|\/)docs\/$/.test(path))return 'handbook';
  if(/(?:^|\/)fabric\/themes\/$/.test(path))return 'themes';
  return null;
}
function replaceLeadingAnchorText(inner,label){
  const firstTag=inner.indexOf('<'),end=firstTag<0?inner.length:firstTag,prefix=inner.slice(0,end);
  if(!prefix.trim())return null;
  const leading=prefix.match(/^\s*/)?.[0]||'',trailing=prefix.match(/\s*$/)?.[0]||'';
  const middle=prefix.slice(leading.length,prefix.length-trailing.length);
  return middle?`${leading}${escapeHTML(label)}${trailing}${inner.slice(end)}`:null;
}

export function renderThemeChromeSettings(html,config,theme){
  const settings=config?.fabric?.themeSettings?.[theme]?.chrome||{};
  if(!Object.keys(settings).length)return html;
  const tokens=htmlTokens(html),edits=[];
  for(let i=0;i<tokens.length;i++){
    const token=tokens[i];if(token.close)continue;
    const key=token.attrs.get('data-knott-chrome')||inferChromeKey(token),attributes={};
    if(key&&settings[key]?.visible===false){attributes.hidden='';attributes['aria-hidden']='true';}
    if(key&&typeof settings[key]?.label==='string'&&settings[key].label.trim()&&token.tag==='a'){
      const end=matchingClose(tokens,i),inner=end>=0?html.slice(token.end,tokens[end].start):'',hasChild=end>=0&&tokens.slice(i+1,end).some(child=>!child.close&&child.attrs.get('data-knott-chrome-label')===key);
      if(!hasChild){attributes['aria-label']=settings[key].label;attributes.title=settings[key].label;if(end>=0){const replaced=replaceLeadingAnchorText(inner,settings[key].label);if(replaced!==null)edits.push({start:token.end,end:tokens[end].start,value:replaced});}}
    }
    if(Object.keys(attributes).length){const opening=addAttributes(token.raw,attributes);if(opening!==token.raw)edits.push({start:token.start,end:token.end,value:opening});}
    const labelKey=token.attrs.get('data-knott-chrome-label'),label=labelKey?settings[labelKey]?.label:null;
    if(labelKey&&typeof label==='string'&&label.trim()){
      const end=matchingClose(tokens,i);
      if(end>=0)edits.push({start:token.end,end:tokens[end].start,value:escapeHTML(label)});
    }
  }
  return replacements(html,edits);
}

export function applyThemeChromeSettings(doc,config,theme){
  if(!doc?.querySelectorAll)return;
  const settings=config?.fabric?.themeSettings?.[theme]?.chrome||{};
  const chromeElements=new Set([...doc.querySelectorAll('[data-knott-chrome]'),...doc.querySelectorAll('a[href]')]);
  for(const element of chromeElements){
    const key=element.getAttribute('data-knott-chrome')||inferChromeKey({tag:element.tagName?.toLowerCase(),attrs:{get:name=>element.getAttribute(name)}});if(!key)continue;
    let state=runtimeState.get(element);
    if(!state){state={hidden:element.hasAttribute?.('hidden')??false,aria:element.getAttribute?.('aria-hidden')??null,label:element.getAttribute?.('aria-label')??null,title:element.getAttribute?.('title')??null};runtimeState.set(element,state);}
    if(settings[key]?.visible===false){element.setAttribute('hidden','');element.setAttribute('aria-hidden','true');}
    else{
      if(state.hidden)element.setAttribute('hidden','');else element.removeAttribute('hidden');
      if(state.aria===null)element.removeAttribute('aria-hidden');else element.setAttribute('aria-hidden',state.aria);
    }
    const label=settings[key]?.label;
    if(typeof label==='string'&&label.trim()){
      const target=element.querySelector?.(`[data-knott-chrome-label="${key}"]`);
      if(!target&&element.tagName?.toLowerCase()==='a'){
        const textNode=[...(element.childNodes||[])].find(node=>node.nodeType===3&&String(node.nodeValue||'').trim());
        if(textNode){const value=String(textNode.nodeValue),leading=value.match(/^\s*/)?.[0]||'',trailing=value.match(/\s*$/)?.[0]||'';textNode.nodeValue=`${leading}${label}${trailing}`;}
        element.setAttribute('aria-label',label);element.setAttribute('title',label);
      }
    }else if(element.tagName?.toLowerCase()==='a'){
      if(state.label===null)element.removeAttribute('aria-label');else element.setAttribute('aria-label',state.label);
      if(state.title===null)element.removeAttribute('title');else element.setAttribute('title',state.title);
    }
  }
  for(const element of doc.querySelectorAll('[data-knott-chrome-label]')){
    const key=element.getAttribute('data-knott-chrome-label'),label=settings[key]?.label;
    let state=runtimeState.get(element);if(!state){state={text:element.textContent};runtimeState.set(element,state);}
    element.textContent=typeof label==='string'&&label.trim()?label:state.text;
  }
}
