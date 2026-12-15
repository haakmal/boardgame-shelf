// Opt-in HTML composition. This is a bounded fragment transformer, not a general
// HTML parser: scopes require explicit, balanced tags and contain no executable
// or interactive components. Everything outside a scope is left byte-for-byte.
import {referenceSpecs, structuredText, resolveInternalReference} from './structured-list.js';
import {escapeHTML, resolveContentURL, renderMarkdown, renderStructuredList} from './content.js?v=04.14.1';
import {knotHref} from './routes.js';
import {fieldLabel} from './field-values.js?v=04.14.1';
import {createThreadRegistry} from './threads.js?v=0.6.0-rc.5&patch=04.12.1';
import {compileFilterControls} from './filter-controls.js?v=0.6.0-rc.5&patch=04.12.1';

const own=(obj,key)=>Object.hasOwn(obj||{},key);
const voidTags=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const rawTags=new Set(['script','style','textarea','title','xmp','iframe','noembed','noframes','noscript']);
const forbidden=new Set(['script','style','iframe','object','embed','form','input','button','select','textarea','svg','math','link','meta','base','title','head','html','body','noscript','xmp','plaintext']);
const fail=message=>{throw new Error(`Fabric binding: ${message}`);};
const identifier=/^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const decode=s=>s.replace(/&(?:amp|quot|apos|lt|gt|#39|#34|#x27|#x22);/gi,m=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>','&#39;':"'",'&#34;':'"','&#x27;':"'",'&#x22;':'"'})[m.toLowerCase()]);
function attributes(opening){
  const result=new Map(); const name=/^<([a-z][\w:-]*)/i.exec(opening);
  if(!name)return result;
  const body=opening.slice(name[0].length,-1).replace(/\/\s*$/,'');
  const re=/\s+([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g;
  for(const m of body.matchAll(re)){const key=m[1].toLowerCase();if(!result.has(key))result.set(key,decode(m[2]??m[3]??m[4]??''));}
  return result;
}
// Tokenise quoted attributes, comments, and raw text without inspecting script,
// style or ordinary text. No regex substitution ever examines inserted values.
export function htmlTokens(html){
  const tokens=[]; const re=/<!--[\s\S]*?(?:-->|$)|<![^>]*>|<\/?[a-z][\w:-]*(?=[\s/>])(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi;
  let m;
  while((m=re.exec(html))){
    if(m[0].startsWith('<!'))continue;
    const name=/^<(\/?)([a-z][\w:-]*)/i.exec(m[0]);if(!name)continue;
    const tag=name[2].toLowerCase(), close=!!name[1];
    tokens.push({tag,close,start:m.index,end:re.lastIndex,raw:m[0],attrs:close?new Map():attributes(m[0]),void:voidTags.has(tag)});
    if(!close&&rawTags.has(tag)){
      const end=new RegExp(`<\\/${tag}\\s*>`,'ig');end.lastIndex=re.lastIndex;const match=end.exec(html);if(!match){re.lastIndex=html.length;continue;}re.lastIndex=match.index;
    }
  }
  return tokens;
}
const isScope=t=>!t.close&&(t.attrs.has('data-knott-string')||t.attrs.has('data-knott-knot'));
function closing(tokens,i){
  const first=tokens[i];if(first.void)return i;
  const stack=[first.tag];
  for(let j=i+1;j<tokens.length;j++){
    const t=tokens[j];if(t.close){if(stack.pop()!==t.tag)fail(`use explicit balanced tags inside <${first.tag}> (unexpected </${t.tag}>).`);if(!stack.length)return j;}
    else if(!t.void)stack.push(t.tag);
  }
  fail(`missing closing tag for <${first.tag}>.`);
}
export function bindingScopes(html){
  const tokens=htmlTokens(html), scopes=[];
  let templateDepth=0;
  for(let i=0;i<tokens.length;i++){
    const t=tokens[i];if(t.tag==='template'){templateDepth+=t.close?-1:1;continue;}
    if(!isScope(t)||templateDepth)continue;
    if(t.void||forbidden.has(t.tag)||(t.attrs.has('data-knott-field')||t.attrs.has('data-knott-region'))||[...t.attrs.keys()].some(k=>k.startsWith('on')))fail('a binding scope must be a container, not a Field element.');
    const end=closing(tokens,i), last=tokens[end];
    const children=tokens.slice(i+1,end);
    if(children.filter(c=>!c.close&&c.tag==='template'&&!c.attrs.has('data-knott-repeat')).length)fail('only the repeat template is supported inside a binding scope.');
    for(const child of children){if(child.close)continue;if(isScope(child))fail('nested binding scopes are not supported.');if(forbidden.has(child.tag)||child.attrs.has('data-knott-weave')||child.attrs.has('data-knott-region')||[...child.attrs.keys()].some(k=>k.startsWith('on')))fail(`keep interactive and executable elements outside binding scopes (<${child.tag}>).`);}
    scopes.push({opening:t,closing:last,children,start:t.start,end:last.end,html:html.slice(t.start,last.end)});i=end;
  }
  return scopes;
}
function replaceRanges(html,replacements){let next=html;for(const r of [...replacements].sort((a,b)=>b.start-a.start))next=next.slice(0,r.start)+r.value+next.slice(r.end);return next;}
function setAttribute(raw,name,value){
  // Match actual attributes, never a quoted attribute value.
  const tokens=/\s+([^\s"'<>/=]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'`=<>]+))?/g;
  const head=/^<[a-z][\w:-]*/i.exec(raw)[0];let rest=raw.slice(head.length);
  rest=rest.replace(tokens,(match,key)=>key.toLowerCase()===name?'':match);
  return head+rest.replace(/\s*\/?>(?=$)/,end=>(value==null?'':` ${name}="${escapeHTML(value)}"`)+end);
}
function scopeSpec(scope,context){
  const a=scope.opening.attrs,knot=a.get('data-knott-knot'), requested=a.get('data-knott-string');
  const source=requested==='current'||requested===''||(!requested&&knot==='current')?context.stringId:requested;
  if(!source||!identifier.test(source))fail('choose a valid source String.');
  const repeats=scope.children.filter(t=>!t.close&&t.attrs.has('data-knott-repeat'));
  const outputs=scope.children.filter(t=>!t.close&&t.attrs.has('data-knott-results'));
  if(repeats.length){
    if(knot!==undefined||repeats.length!==1||outputs.length!==1||repeats[0].tag!=='template'||outputs[0].void)fail('a collection needs one template[data-knott-repeat] and one separate data-knott-results container.');
    if(scope.children.some(t=>!t.close&&t.attrs.has('data-knott-field')&&t.start<repeats[0].start&&t.start<outputs[0].start))fail('collection Fields belong inside the repeat template.');
    const thread=a.get('data-knott-thread');if(thread!==undefined&&!identifier.test(thread))fail('invalid Thread name.');
    return {source,thread,repeat:repeats[0],output:outputs[0]};
  }
  if(outputs.length||a.has('data-knott-thread')||!knot)fail('a single-Knot scope needs data-knott-knot; Threads require a repeat template.');
  if(knot==='current'&&(!context.knotId||context.stringId!==source))fail('current Knot is available only on a matching Knot page.');
  return {source,id:knot==='current'?context.knotId:knot};
}
export function bindingSpec(html, context={}){const scopes=bindingScopes(html);if(scopes.length!==1)fail('expected exactly one binding scope.');return scopeSpec(scopes[0],context);}
function valueFor(key,record,schema,refs,roles){
  const fieldKey=key.startsWith('@')?roles?.[key.slice(1)]:key;
  if(!fieldKey)return {value:null};
  const field=schema.fields.find(f=>f.name===fieldKey);
  if(!field&&fieldKey!=='id'&&fieldKey!=='slug'){if(key.startsWith('@'))return {value:null};fail(`unknown Field ${fieldKey}.`);}
  if(field?.type==='relation')fail(`computed relation ${fieldKey} is not a stored Field binding.`);
  const value=own(record,fieldKey)?record[fieldKey]:null;
  if(field?.type==='select'){const label=field.options?.find(option=>typeof option==='object'&&option.value===value)?.label;return {value:label??value,raw:value,field};}
  return {value:field?.type==='reference'&&value!=null?refs?.[fieldKey]?.[value]??value:value,raw:value,field};
}
function renderFields(html,record,schema,options){
  const tokens=htmlTokens(html), changes=[];
  for(let i=0;i<tokens.length;i++){
    const t=tokens[i],a=t.attrs;if(t.close||(!a.has('data-knott-field')&&!a.has('data-knott-link')&&!a.has('data-knott-alt')))continue;
    if(forbidden.has(t.tag)||t.tag==='template')fail(`unsupported Field element <${t.tag}>.`);
    let opening=t.raw, replacement;
    if(a.has('data-knott-field')){
      const {value,raw,field}=valueFor(a.get('data-knott-field'),record,schema,options.refs,options.roles);
      const mode=a.get('data-knott-as')|| (t.tag==='img'?'image':field?.type==='markdown'?'markdown':field?.type==='structured-list'?'structured-list':'text');
      if(!['text','markdown','structured-list','image','url'].includes(mode))fail(`unsupported binding mode ${mode}.`);
      if(mode==='image'||mode==='url'){
        if(mode==='image'&&t.tag!=='img'||mode==='url'&&t.tag!=='a')fail(`${mode} needs ${mode==='image'?'img':'a'}.`);
        opening=setAttribute(opening,mode==='image'?'src':'href',resolveContentURL(raw,{basePath:options.basePath,image:mode==='image'}));
      }else{
        if(t.void)fail('text needs an element with a closing tag.');
        if(['markdown','structured-list'].includes(mode)&&!['div','section','article','aside','main'].includes(t.tag))fail('Markdown needs a block container such as div or section.');
        if(mode==='structured-list'&&field?.type!=='structured-list')fail('structured-list mode requires a Structured list Field.');
        replacement=mode==='markdown'?renderMarkdown(value??'',{basePath:options.basePath,...(field?.internalReferences?{resolveReference:token=>resolveInternalReference(token,schema,record,options.refs)}:{})}):mode==='structured-list'?renderStructuredList(field,raw,options.refs):escapeHTML(field?.type==='structured-list'?structuredText(field,raw,options.refs):fieldLabel(value,''));
      }
    }
    if(a.has('data-knott-link')){if(t.tag!=='a')fail('data-knott-link belongs on an anchor.');if(a.get('data-knott-as')==='url')fail('choose a Field URL or Knot link, not both.');opening=setAttribute(opening,'href',record?.id?knotHref(options.config,options.source,record,{basePath:options.basePath}):null);}
    if(a.has('data-knott-alt')){if(t.tag!=='img')fail('data-knott-alt belongs on an image.');opening=setAttribute(opening,'alt',fieldLabel(valueFor(a.get('data-knott-alt'),record,schema,options.refs,options.roles).value,''));}
    if(replacement!==undefined){const j=closing(tokens,i);if(tokens.slice(i+1,j).some(c=>!c.close&&(c.attrs.has('data-knott-field')||c.attrs.has('data-knott-alt')||c.attrs.has('data-knott-link'))))fail('a text binding cannot contain another binding.');changes.push({start:t.start,end:tokens[j].end,value:opening+replacement+tokens[j].raw});i=j;}
    else changes.push({start:t.start,end:t.end,value:opening});
  }
  return replaceRanges(html,changes);
}
export async function bindingData(store,source,{snapshot,roles}={}){
  const [schema,records]=snapshot?[snapshot.schema,snapshot.records]:await Promise.all([store.schema(source),store.get(source)]);
  if(!schema?.fields||!Array.isArray(records))fail(`unknown String ${source}.`);
  const refs={},related=new Map();
  for(const {field,key:referenceKey} of referenceSpecs(schema)){
    if(!related.has(field.string))related.set(field.string,field.string===source?Promise.resolve([schema,records]):Promise.all([store.schema(field.string),store.get(field.string)]));
    const [target,rows]=await related.get(field.string),key=field.display||target.presentation?.primary||target.fields.find(f=>f.type!=='relation')?.name||'id';
    refs[referenceKey]=Object.fromEntries(rows.map(r=>[r.id,fieldLabel(r[key],r.id)]));
  }
  return {schema,records,refs,roles};
}
/** Same renderer is used by publication and the browser, with a supplied snapshot. */
export function renderBindingScope(html,{context={},data,config,basePath='/',records=data.records}={}){
  const [scope]=bindingScopes(html);if(!scope)fail('missing scope.');const spec=scopeSpec(scope,context),options={...data,config,basePath,source:spec.source};
  if(!spec.repeat){const record=records.find(r=>r.id===spec.id);if(!record)fail(`Knot ${spec.id} not found in ${spec.source}.`);return html.slice(0,scope.opening.end)+renderFields(html.slice(scope.opening.end,scope.closing.start),record,data.schema,options)+html.slice(scope.closing.start);}
  const {children}=scope, ri=children.indexOf(spec.repeat),oi=children.indexOf(spec.output),re=closing(children,ri),oe=closing(children,oi);
  if(ri<oi&&oi<=re||oi<ri&&ri<=oe)fail('repeat template and results must be separate.');
  for(const [index,t] of children.entries())if(!t.close&&(t.attrs.has('data-knott-field')||t.attrs.has('data-knott-link')||t.attrs.has('data-knott-alt'))&&!(index>ri&&index<re)&&!(index>oi&&index<oe))fail('collection Fields belong inside the repeat template.');
  const template=html.slice(spec.repeat.end,children[re].start);
  if(htmlTokens(template).some(t=>!t.close&&t.attrs.has('id')))fail('use classes rather than repeated HTML IDs.');
  // Validate template even when there are no matching Knots.
  renderFields(template,{},data.schema,options);
  const result=records.map(record=>renderFields(template,record,data.schema,options)).join('');
  return replaceRanges(html,[{start:spec.output.end,end:children[oe].start,value:result||'<p class="empty-value">No matching Knots.</p>'}]);
}
/** Static page initial state uses saved Filter fixed conditions, not visitor state. */
export async function renderPageBindings(html,{store,context={},basePath='/',savedWeaves=[],roles={}}){
  const scopes=bindingScopes(html);if(!scopes.length)return html;
  const config=await store.config(), registry=createThreadRegistry({knott:{...store,subscribe:()=>()=>{}}});
  const dataCache=new Map();const changes=[];
  try{
    const specs=scopes.map(scope=>scopeSpec(scope,context));
    const active=new Map(specs.filter(s=>s.thread).map(s=>[s.thread,registry.open(s.thread,s.source)]));
    let sequence=0;
    // Only saved-ID embeds actually present in the authored page contribute.
    const tokens=htmlTokens(html);let templateDepth=0;
    for(const [index,t] of tokens.entries()){
      if(t.tag==='template'){templateDepth+=t.close?-1:1;continue;}
      if(templateDepth||t.close||!t.attrs.has('data-knott-weave'))continue;
      const id=t.attrs.get('data-knott-weave');let weave=savedWeaves.find(w=>w.id===id);
      if(!id&&!t.void){const end=closing(tokens,index),script=tokens.slice(index+1,end).find(item=>!item.close&&item.tag==='script'&&item.attrs.has('data-knott-config'));if(script){const close=tokens[tokens.indexOf(script)+1];weave=JSON.parse(html.slice(script.end,close.start));}}
      if(!weave&&(active.has(t.attrs.get('data-knott-thread'))||(active.size&&id&&!t.attrs.has('data-knott-thread'))))fail(`missing Weave ${id}.`);
      if(!weave||weave.type!=='filter-controls')continue;
      const name=t.attrs.get('data-knott-thread')??weave.thread,thread=active.get(name);if(!thread)continue;
      if(thread.source!==weave.source)fail(`Thread ${name} uses a different String.`);
      const values={...(context.knotId?context:{}),...(t.attrs.has('data-knott-context')?JSON.parse(t.attrs.get('data-knott-context')):{})};
      const schema=await store.schema(weave.source);thread.setFilters(`static-${++sequence}`,compileFilterControls({...weave,thread:name},schema,{},values));
    }
    for(let i=0;i<scopes.length;i++){
      const scope=scopes[i],spec=specs[i],thread=spec.thread?active.get(spec.thread):null;
      if(thread)await thread.ready();
      if(!dataCache.has(spec.source))dataCache.set(spec.source,bindingData(store,spec.source,{snapshot:thread?.sourceSnapshot(),roles:roles[spec.source]||{}}));
      const data=await dataCache.get(spec.source),snapshot=thread?.snapshot();
      if(snapshot&&snapshot.status!=='ready')fail(snapshot.error||'Thread is not ready.');
      changes.push({start:scope.start,end:scope.end,value:renderBindingScope(scope.html,{context,data,config,basePath,records:snapshot?.records??data.records})});
    }
    return replaceRanges(html,changes);
  }finally{registry.dispose();}
}

/** Extract only the content owned by the binding, retaining surrounding layout. */
export function bindingOutput(html,context={}) {
  const [scope]=bindingScopes(html),spec=scopeSpec(scope,context);
  if(!spec.repeat)return html.slice(scope.opening.end,scope.closing.start);
  const index=scope.children.indexOf(spec.output),end=closing(scope.children,index);
  return html.slice(spec.output.end,scope.children[end].start);
}
