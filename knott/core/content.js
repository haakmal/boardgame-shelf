// Small, shared presentation helpers. Values are escaped; templates stay editable HTML.
import { formatStructuredItem, resolveInternalReference } from './structured-list.js';
import { orderedList } from './list-order.js';
import { showRelation } from './relations.js?v=1.5.0-alpha.2';
import { fieldVisible } from './visibility.js';
import { normalizeBasePath } from './routes.js';

export const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));

/** Relative links and images start at the project root, including on project Pages sites. */
export function resolveContentURL(value, { basePath = '/', image = false } = {}) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const source = value.trim();
  if (/[\x00-\x20\x7f\\]/.test(source) || source.startsWith('//')) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(source)) {
    try {
      const url = new URL(source);
      if (['http:', 'https:'].includes(url.protocol) && url.hostname) return url.href;
      if (!image && url.protocol === 'mailto:' && url.pathname && !url.search) return url.href;
    } catch {}
    return null;
  }
  if (source.startsWith('#')) return image ? null : source;
  if (source.startsWith('?')) return null;
  const path = source.split(/[?#]/, 1)[0];
  let decoded;
  try { decoded = decodeURIComponent(path); } catch { return null; }
  if (/[\\\x00-\x20\x7f]/.test(decoded) || /%(?:2e|2f|5c)/i.test(decoded) || /%(?:2f|5c)/i.test(path)) return null;
  if (decoded.split('/').some(part => part === '..' || part === '.')) return null;
  if (!path.replace(/^\//, '') || decoded.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(decoded)) return null;
  try {
    const base = normalizeBasePath(basePath);
    const url = new URL(base + source.replace(/^\//, ''), 'https://knott.invalid');
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return null; }
}

// References are atomic inside emphasis, including IDs with underscores.
function delimiterEnd(source,delimiter,start,options){
  if(!options.resolveReference)return source.indexOf(delimiter,start);
  for(let i=start;i<source.length;i++){
    if(source[i]==='\\'){i++;continue;}
    if(source.startsWith('[[',i)){const end=source.indexOf(']]',i+2);if(end>=0){i=end+1;continue;}}
    if(source[i]==='`'){const end=source.indexOf('`',i+1);if(end>i){i=end;continue;}}
    if(source.startsWith(delimiter,i))return i;
  }return -1;
}

function inlineMarkdown(source, options, depth = 0, links = true) {
  if (depth > 8) return escapeHTML(source);
  let result = '', i = 0;
  while (i < source.length) {
    const character = source[i];
    if (character === '\\' && i + 1 < source.length) { result += escapeHTML(source[i + 1]); i += 2; continue; }
    if (character === '`') {
      const end = source.indexOf('`', i + 1);
      if (end > i + 1) { result += `<code>${escapeHTML(source.slice(i + 1, end))}</code>`; i = end + 1; continue; }
    }
    if(options.resolveReference&&character==='['&&source[i+1]==='['){
      const end=source.indexOf(']]',i+2);
      if(end>=0){const token=source.slice(i+2,end),resolved=options.resolveReference(token);
        if(resolved)result+=`<span class="knott-reference" data-knott-reference="${escapeHTML(token)}" data-knott-target="${escapeHTML(resolved.target)}">${escapeHTML(resolved.text)}</span>`;
        else {options.onMissingReference?.(token);result+=`<span class="knott-reference-missing">${escapeHTML(source.slice(i,end+2))}</span>`;}
        i=end+2;continue;
      }
    }
    if (links && (character === '[' || (character === '!' && source[i + 1] === '['))) {
      const image = character === '!', start = i + (image ? 2 : 1);
      const middle = source.indexOf('](', start), end = middle >= 0 ? source.indexOf(')', middle + 2) : -1;
      if (middle >= start && end > middle + 2) {
        const label = source.slice(start, middle), href = resolveContentURL(source.slice(middle + 2, end), { ...options, image });
        if (href) {
          result += image ? `<img src="${escapeHTML(href)}" alt="${escapeHTML(label)}" loading="lazy">` : `<a href="${escapeHTML(href)}">${inlineMarkdown(label, options, depth + 1, false)}</a>`;
          i = end + 1; continue;
        }
      }
    }
    if (character === '~' && source[i+1] === '~') {
      const end = delimiterEnd(source,'~~',i+2,options);
      if (end > i+2) { result += `<del>${inlineMarkdown(source.slice(i+2,end),options,depth+1,links)}</del>`; i=end+2; continue; }
    }
    if (character === '*' || character === '_') {
      const delimiter = source[i + 1] === character ? character + character : character;
      const end = delimiterEnd(source,delimiter,i+delimiter.length,options);
      if (end > i + delimiter.length) {
        const tag = delimiter.length === 2 ? 'strong' : 'em';
        result += `<${tag}>${inlineMarkdown(source.slice(i + delimiter.length, end), options, depth + 1, links)}</${tag}>`;
        i = end + delimiter.length; continue;
      }
    }
    result += character === '\n' ? '<br>\n' : escapeHTML(character); i++;
  }
  return result;
}

/** Deliberately small Markdown: paragraphs, headings, lists, quotes, emphasis, links and code. */
export function renderMarkdown(value, options = {}) {
  const lines = String(value ?? '').replace(/\r\n?/g, '\n').split('\n'), output = [];
  const blockStart = line => /^(?:\s*$|```|#{1,6}\s|\s*[-*+]\s|\s*\d+\.\s|>\s?)/.test(line);
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.startsWith('```')) {
      const code = []; i++;
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]);
      if (i < lines.length) i++;
      output.push(`<pre><code>${escapeHTML(code.join('\n'))}</code></pre>`); continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      const level = Math.min(6, heading[1].length + 1);
      output.push(`<h${level}>${inlineMarkdown(heading[2], options)}</h${level}>`); i++; continue;
    }
    if (/^>\s?/.test(line)) {
      const quote = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ''));
      output.push(`<blockquote><p>${inlineMarkdown(quote.join('\n'), options)}</p></blockquote>`); continue;
    }
    const list = /^(\s*[-*+]\s+|\s*\d+\.\s+)/.exec(line);
    if (list) {
      const ordered = /\d/.test(list[1]), rule = ordered ? /^\s*\d+\.\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;
      const items = []; let item;
      while (i < lines.length && (item = rule.exec(lines[i]))) { items.push(`<li>${inlineMarkdown(item[1], options)}</li>`); i++; }
      const tag = ordered ? 'ol' : 'ul'; output.push(`<${tag}>${items.join('')}</${tag}>`); continue;
    }
    const paragraph = [line]; i++;
    while (i < lines.length && !blockStart(lines[i])) paragraph.push(lines[i++]);
    output.push(`<p>${inlineMarkdown(paragraph.join('\n'), options)}</p>`);
  }
  return output.join('\n');
}

export function renderFieldValue(field, value, { basePath = '/', referenceLabel, referenceHref, schema, record, referenceFields = {} } = {}) {
  if (field.type === 'boolean') return value === true ? 'Yes' : 'No';
  if (value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) return '<span class="empty-value">—</span>';
  if (field.type === 'markdown') return `<div class="markdown">${renderMarkdown(value, { basePath, ...(field.internalReferences&&schema&&record?{resolveReference:token=>resolveInternalReference(token,schema,record,referenceFields)}:{}) })}</div>`;
  if (field.type === 'structured-list') return renderStructuredList(field,value,referenceFields);
  if (field.type === 'url') {
    const href = resolveContentURL(value, { basePath });
    return href ? `<a href="${escapeHTML(href)}">${escapeHTML(value)}</a>` : escapeHTML(value);
  }
  if (field.type === 'image') {
    const href = resolveContentURL(value, { basePath, image: true });
    return href ? `<img class="knot-image" src="${escapeHTML(href)}" alt="${escapeHTML(field.label || field.name)}" loading="lazy">` : escapeHTML(value);
  }
  if (field.type === 'reference') {
    const label = referenceLabel ?? value;
    // The references map is normally built from knotHref; still validate supplied values.
    const href = typeof referenceHref === 'string' && /^\/(?!\/)/.test(referenceHref) && !/[\x00-\x20\\]/.test(referenceHref) ? referenceHref : null;
    return href ? `<a href="${escapeHTML(href)}">${escapeHTML(label)}</a>` : escapeHTML(label);
  }
  if (Array.isArray(value)) return `<ul class="value-list">${orderedList(field,value).map(item => `<li>${escapeHTML(item)}</li>`).join('')}</ul>`;
  if (typeof value === 'object') return `<pre>${escapeHTML(JSON.stringify(value, null, 2))}</pre>`;
  return `<span class="plain-value">${escapeHTML(value)}</span>`;
}

export function renderStructuredList(field,value,refs={}){
  return `<ul class="value-list structured-list">${(Array.isArray(value)?value:[]).map(item=>`<li data-knott-item="${escapeHTML(field.name+'.id='+item.id)}"><span data-knott-item-text>${escapeHTML(formatStructuredItem(field,item,refs))}</span></li>`).join('')}</ul>`;
}

export function renderKnotDetails(schema, record, { basePath = '/', references = {}, referenceFields = {}, relations = new Map() } = {}) {
  const primary = schema.presentation?.primary || schema.fields.find(field=>field.type!=='relation')?.name || 'id';
  const keys = schema.presentation?.detail ?? schema.fields.filter(field => field.name !== primary).map(field => field.name);
  const definitions = new Map(schema.fields.map(field => [field.name, field]));
  definitions.set('id', { name: 'id', label: 'ID', type: 'text' });
  return `<dl class="knot-fields">${keys.map(key => {
    const field = definitions.get(key); if (!field || !fieldVisible(field, record, schema)) return '';
    if (field.type==='relation') {
      if (!showRelation(field,record,schema)) return '';
      const items=relations.get(key)?.get(record.id)||[];
      if (!items.length && field.hideEmpty!==false) return '';
      const content=items.length?`<ul class="value-list relation-list">${items.map(item=>`<li>${renderFieldValue({type:'reference'},item.id,{referenceLabel:item.label,referenceHref:item.href})}</li>`).join('')}</ul>`:'<span class="empty-value">No related knots.</span>';
      return `<div class="knot-field" data-field="${escapeHTML(key)}"><dt>${escapeHTML(field.label||key)}</dt><dd>${content}</dd></div>`;
    }
    const value = record[key];
    if (field.type !== 'boolean' && (value == null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.some(item => item != null && String(item).trim())))) return '';
    const reference = field.type === 'reference'
      ? (referenceFields[field.name] ?? references[field.string])?.[record[key]]
      : null;
    const content = renderFieldValue(field, record[key], { basePath, referenceLabel: reference?.label, referenceHref: reference?.href, schema, record, referenceFields });
    return `<div class="knot-field" data-field="${escapeHTML(key)}"><dt>${escapeHTML(field.label || key)}</dt><dd>${content}</dd></div>`;
  }).join('')}</dl>`;
}
