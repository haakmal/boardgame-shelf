import { renderMarkdown } from '../core/content.js?v=1.5.0-alpha.2';
import { resolveInternalReference } from '../core/structured-list.js';

const entities={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"};
const decode=text=>text.replace(/&(?:amp|lt|gt|quot|#39);/g,entity=>entities[entity]);

// Flatten only the closed, escaped markup produced by our shared Markdown renderer.
// No authored HTML enters the table, and no links or images are mounted in rows.
export function referenceSummary(value,schema,record,refs={}) {
  const html=renderMarkdown(value,{resolveReference:token=>resolveInternalReference(token,schema,record,refs)});
  const parts=[];
  const append=(text,kind='text')=>{
    if(!text)return;
    const last=parts.at(-1);
    if(kind==='text'&&last?.kind===kind)last.text+=text;
    else parts.push({kind,text});
  };
  const tokens=/<span class="knott-reference(?:-missing)?"[^>]*>[^<]*<\/span>|<[^>]*>|[^<]+/g;
  for(const match of html.matchAll(tokens)){
    const token=match[0];
    if(token.startsWith('<span class="knott-reference')){
      append(decode(token.slice(token.indexOf('>')+1,-7)),token.startsWith('<span class="knott-reference-missing"')?'missing':'reference');
    }else if(token.startsWith('<img ')){
      append(decode(token.match(/\balt="([^"]*)"/)?.[1]||''));
    }else if(/^<\/?(?:p|li|ol|ul|blockquote|pre|h[1-6]|br)(?:\s|>)/.test(token))append(' ');
    else if(!token.startsWith('<'))append(decode(token));
  }
  for(const part of parts)part.text=part.text.replace(/\s+/g,' ');
  if(parts[0]?.kind==='text')parts[0].text=parts[0].text.trimStart();
  if(parts.at(-1)?.kind==='text')parts.at(-1).text=parts.at(-1).text.trimEnd();
  return parts.filter(part=>part.text);
}

export function createReferenceSummaries(schema,refs={}){
  const fields=new Set(schema.fields.filter(field=>field.type==='markdown'&&field.internalReferences).map(field=>field.name));
  const cache=new WeakMap();
  return (record,key)=>{
    if(!fields.has(key)||typeof record[key]!=='string'||!record[key].includes('[['))return null;
    let map=cache.get(record);if(!map)cache.set(record,map=new Map());
    if(!map.has(key))map.set(key,referenceSummary(record[key],schema,record,refs));
    return map.get(key);
  };
}
export const summaryText=parts=>parts.map(part=>part.text).join('');
