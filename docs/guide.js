/** A small reader for Knott's own Markdown guides. No arbitrary files are fetched. */
import { escapeHTML, renderMarkdown } from '../knott/core/content.js?v=04.14.1';

export const GUIDES = Object.freeze([
  ['handbook', '01 / Start here', 'handbook/start.md'],
  ['handbook-content', '02 / Structure content', 'handbook/content.md'],
  ['handbook-weaves', '03 / Connect interactions', 'handbook/weaves.md'],
  ['handbook-fabric', '04 / Compose the site', 'handbook/fabric.md'],
  ['handbook-publish', '05 / Publish and operate', 'handbook/publish.md'],
  ['handbook-develop', '06 / Extend and maintain', 'handbook/develop.md'],
  ['chains', 'Chains', 'chains.md'],
  ['settings', 'Settings and workspaces', 'settings.md'],
  ['authoring-ui', 'Authoring UI contract', 'authoring-ui.md'],
  ['persistence', 'Persistence architecture', 'persistence.md'],
  ['record-events', 'Record events', 'record-events.md'],
  ['standalone-applications', 'Standalone applications', 'standalone-applications.md'],
  ['knott-1-5-0', 'Knott 1.5.0', '../knott/updates/1.5.0.md'],
  ['knott-1-5-0-rc-1', 'Knott 1.5.0-rc.1', '../knott/updates/1.5.0-rc.1.md'],
  ['knott-1-5-0-alpha-7', 'Knott 1.5.0-alpha.7', '../knott/updates/1.5.0-alpha.7.md'],
  ['knott-1-5-0-alpha-6', 'Knott 1.5.0-alpha.6', '../knott/updates/1.5.0-alpha.6.md'],
  ['knott-1-5-0-alpha-5', 'Knott 1.5.0-alpha.5', '../knott/updates/1.5.0-alpha.5.md'],
  ['knott-1-5-0-alpha-3', 'Knott 1.5.0-alpha.3', '../knott/updates/1.5.0-alpha.3.md'],
  ['knott-1-4-0', 'Knott 1.4.0', '../knott/updates/1.4.0.md'],
  ['knott-1-3-0', 'Knott 1.3.0', '../knott/updates/1.3.0.md'],
  ['update-discovery', 'Browser update distribution', 'update-discovery.md'],
  ['stable-releases', 'Stable releases', 'stable-releases.md'],
  ['aggregate', 'Aggregate Weaves and visualisation', 'aggregate.md'],
  ['knott-1-2-2', 'Knott 1.2.2', '../knott/updates/1.2.2.md'],
  ['knott-1-2-1', 'Knott 1.2.1', '../knott/updates/1.2.1.md'],
  ['knott-1-2-0', 'Knott 1.2.0', '../knott/updates/1.2.0.md'],
  ['knott-1-1-0', 'Knott 1.1.0', '../knott/updates/1.1.0.md'],
  ['knott-1-0-0', 'Knott 1.0.0', '../knott/updates/1.0.0.md'],
  ['structured-content', 'Structured lists and internal references', 'structured-content.md'],
  ['knott-04-20-11', 'Knott 04.20.11 changes', '../knott/updates/04.20.11.md'],
  ['knott-04-20-10', 'Knott 04.20.10 changes', '../knott/updates/04.20.10.md'],
  ['knott-04-20-9', 'Knott 04.20.9 changes', '../knott/updates/04.20.9.md'],
  ['knott-04-20-8', 'Knott 04.20.8 changes', '../knott/updates/04.20.8.md'],
  ['knott-04-20-7', 'Knott 04.20.7 changes', '../knott/updates/04.20.7.md'],
  ['knott-04-20-3', 'Knott 04.20.3 changes', '../knott/updates/04.20.3.md'],
  ['knott-04-20-2', 'Knott 04.20.2 changes', '../knott/updates/04.20.2.md'],
  ['knott-04-20-1', 'Knott 04.20.1 changes', '../knott/updates/04.20.1.md'],
  ['knott-04-20', 'Knott 04.20 changes', '../knott/updates/04.20.md'],
  ['knott-04-19-5', 'Knott 04.19.5 changes', '../knott/updates/04.19.5.md'],
  ['knott-04-19-4', 'Knott 04.19.4 changes', '../knott/updates/04.19.4.md'],
  ['knott-04-19-3', 'Knott 04.19.3 changes', '../knott/updates/04.19.3.md'],
  ['knott-04-19-2', 'Knott 04.19.2 changes', '../knott/updates/04.19.2.md'],
  ['knott-04-19-1', 'Knott 04.19.1 changes', '../knott/updates/04.19.1.md'],
  ['knott-04-19', 'Knott 04.19 changes', '../knott/updates/04.19.md'],
  ['knott-04-18-7', 'Knott 04.18.7 changes', '../knott/updates/04.18.7.md'],
  ['knott-04-18-6', 'Knott 04.18.6 changes', '../knott/updates/04.18.6.md'],
  ['knott-04-18-5', 'Knott 04.18.5 changes', '../knott/updates/04.18.5.md'],
  ['knott-04-18-4', 'Knott 04.18.4 changes', '../knott/updates/04.18.4.md'],
  ['knott-04-17-3', 'Knott 04.17.3 changes', '../knott/updates/04.17.3.md'],
  ['knott-04-17-2', 'Knott 04.17.2 changes', '../knott/updates/04.17.2.md'],
  ['knott-04-17-1', 'Knott 04.17.1 changes', '../knott/updates/04.17.1.md'],
  ['knott-04-17', 'Knott 04.17 changes', '../knott/updates/04.17.md'],
  ['knott-04-16-1', 'Knott 04.16.1 changes', '../knott/updates/04.16.1.md'],
  ['knott-04-16', 'Knott 04.16 changes', '../knott/updates/04.16.md'],
  ['knott-04-15', 'Knott 04.15 changes', '../knott/updates/04.15.md'],
  ['reference-matcher', 'Reference matcher Weaves', 'reference-matcher.md'],
  ['knott-04-14-3', 'Knott 04.14.3 changes', '../knott/updates/04.14.3.md'],
  ['knott-04-14-2', 'Knott 04.14.2 changes', '../knott/updates/04.14.2.md'],
  ['knott-04-14-1', 'Knott 04.14.1 changes', '../knott/updates/04.14.1.md'],
  ['knott-04-14', 'Knott 04.14 changes', '../knott/updates/04.14.md'],
  ['getting-started', 'Getting started', 'getting-started.md'],
  ['overview', 'Guide overview', 'README.md'],
  ['workbench', 'Workbench', 'workbench.md'],
  ['loom', 'Loom', 'loom.md'],
  ['publishing', 'Publishing', 'publishing.md'],
  ['fabric', 'Themes', 'fabric.md'],
  ['regions', 'Regions and reference themes', 'regions.md'],
  ['knott-04-13-2', 'Knott 04.13.2 changes', '../knott/updates/04.13.2.md'],
  ['fabric-composition', 'Fabric composition', 'fabric-composition.md'],
  ['knott-04-13-1', 'Knott 04.13.1 changes', '../knott/updates/04.13.1.md'],
  ['theme-contracts', 'Theme contracts and configuration', 'theme-contracts.md'],
  ['knott-04-13', 'Knott 04.13 changes', '../knott/updates/04.13.md'],
  ['api', 'Data API', 'api.md'],
  ['weave-recipes', 'Weave recipes', 'weave-recipes.md'],
  ['weave-patterns', 'Weave patterns', 'weave-patterns.md'],
  ['weave-runtime', 'Weave runtime', '../fabric/weaves/README.md'],
  ['decisions', 'Decisions', 'decisions.md'],
  ['principles', 'Design charter', 'principles.md'],
  ['terminology', 'Terminology', 'terminology.md'],
  ['threads', 'Threads', 'threads.md'],
  ['filter-weaves', 'Filter Weaves', 'filter-weaves.md'],
  ['weave-presentation', 'Weave presentation', 'weave-presentation.md'],
  ['knott-04-12-3', 'Knott 04.12.3 changes', '../knott/updates/04.12.3.md'],
  ['connected-weaves', 'Connected Weaves and Fabric', 'connected-weaves.md'],
  ['knott-04-12-2', 'Knott 04.12.2 changes', '../knott/updates/04.12.2.md'],
  ['knott-04-12-1', 'Knott 04.12.1 changes', '../knott/updates/04.12.1.md'],
  ['knott-04-12', 'Knott 04.12 changes', '../knott/updates/04.12.md'],
  ['capability-baseline', 'Capability baseline', 'capability-baseline.md'],
  ['updating-knott', 'Updating Knott', 'updating-knott.md'],
  ['knott-04-3-1', 'Knott 04.3.1 changes', '../knott/updates/04.3.1.md'],
  ['updates', 'Updates', 'updates.md'],
  ['verification', 'Verification', 'verification.md'],
  ['readme', 'Project README', '../README.md'],
  ['contributing', 'Contributing', '../CONTRIBUTING.md'],
  ['notices', 'Third-party notices', '../THIRD_PARTY_NOTICES.md'],
  ['changelog', 'Changelog', '../CHANGELOG.md'],
  ['brand', 'Brand assets', '../knott/brand/README.md']
].map(([id, label, path]) => Object.freeze({ id, label, path })));

export function guideFor(id = 'handbook') {
  const guide = GUIDES.find(item => item.id === id);
  if (!guide) throw new Error('Guide not found. Choose a guide from the menu.');
  return guide;
}

/** Resolve from the Markdown file, including files outside docs/. */
export function resolveGuideLink(value, id, baseURL) {
  const guide = guideFor(id);
  if (typeof value !== 'string' || !value) return null;
  try {
    const decoded = decodeURIComponent(value);
    if (/[\x00-\x20\x7f\\]/.test(value) || /[\x00-\x1f\x7f\\]/.test(decoded) || decoded.startsWith('//')) return null;
    const base = new URL(baseURL), target = new URL(value, new URL(guide.path, base));
    if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) return null;
    const match = GUIDES.find(item => {
      const file = new URL(item.path, base);
      return file.origin === target.origin && file.pathname === target.pathname;
    });
    return match ? new URL(`?guide=${match.id}${target.hash}`, base).href : target.href;
  } catch { return null; }
}

function rewriteLinks(text, id, baseURL) {
  return text.replace(/(`[^`]*`)|(!?\[[^\]\n]*\]\()([^\n)]*)(\))/g, (match, code, start, value, end) => {
    if (code) return code;
    const link = resolveGuideLink(value, id, baseURL);
    return link ? `${start}${link}${end}` : match.replace('[', '\\[');
  });
}

export function headingId(text) {
  return text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*_]/g, '')
    .normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s+/g, '-') || 'section';
}

function cells(line) {
  const source = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const result = []; let cell = '', code = false;
  for (let i = 0; i < source.length; i++) {
    const character = source[i];
    if (character === '\\' && i + 1 < source.length) { cell += character + source[++i]; continue; }
    if (character === '`') code = !code;
    if (character === '|' && !code) { result.push(cell.trim()); cell = ''; }
    else cell += character;
  }
  result.push(cell.trim()); return result;
}

export function renderGuide(source, id = 'getting-started', baseURL = 'https://knott.invalid/docs/') {
  guideFor(id);
  const lines = String(source).replace(/\r\n?/g, '\n').split('\n'), output = [], used = new Set();
  const inline = text => renderMarkdown(`x ${rewriteLinks(text, id, baseURL)}`).replace(/^<p>x /, '').replace(/<\/p>$/, '');
  const fence = line => /^\s{0,3}(`{3,}|~{3,})/.exec(line);
  const table = i => i + 1 < lines.length && lines[i].includes('|')
    && cells(lines[i + 1]).every(value => /^:?-{3,}:?$/.test(value))
    && cells(lines[i]).length === cells(lines[i + 1]).length;
  for (let i = 0; i < lines.length;) {
    const opening = fence(lines[i]);
    if (opening) {
      const code = []; i++;
      while (i < lines.length && !(fence(lines[i])?.[1].startsWith(opening[1]))) code.push(lines[i++]);
      if (i < lines.length) i++;
      output.push(`<pre tabindex="0"><code>${escapeHTML(code.join('\n'))}</code></pre>`); continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(lines[i]);
    if (heading) {
      const base = headingId(heading[2]); let anchor = base, suffix = 1;
      while (used.has(anchor)) anchor = `${base}-${suffix++}`;
      used.add(anchor);
      output.push(`<h${heading[1].length} id="${escapeHTML(anchor)}">${inline(heading[2])}</h${heading[1].length}>`); i++; continue;
    }
    if (table(i)) {
      const headers = cells(lines[i]), rows = []; i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|') && !fence(lines[i])) rows.push(cells(lines[i++]));
      output.push(`<div class="table-scroll" role="region" aria-label="Reference table" tabindex="0"><table><thead><tr>${headers.map(text => `<th scope="col">${inline(text)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${headers.map((_, index) => `<td>${inline(row[index] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); continue;
    }
    const block = [lines[i++]];
    while (i < lines.length && !fence(lines[i]) && !/^#{1,6}\s/.test(lines[i]) && !table(i)) block.push(lines[i++]);
    output.push(renderMarkdown(block.map(line => rewriteLinks(line, id, baseURL)).join('\n')));
  }
  return output.join('\n');
}

// The handbook is the reading order. Existing guide IDs remain stable reference routes.
export const CHAPTERS = Object.freeze(['handbook','handbook-content','handbook-weaves','handbook-fabric','handbook-publish','handbook-develop']);
export const GUIDE_GROUPS = Object.freeze([
  ['Handbook', CHAPTERS],
  ['Content and interactions', ['aggregate','chains','structured-content','getting-started','workbench','loom','weave-recipes','weave-patterns','threads','filter-weaves','connected-weaves','weave-presentation','reference-matcher']],
  ['Design and development', ['persistence','record-events','standalone-applications','authoring-ui','fabric','theme-contracts','fabric-composition','regions','api','weave-runtime','brand']],
  ['Project and maintenance', ['settings','stable-releases','update-discovery','publishing','updating-knott','principles','terminology','capability-baseline','decisions','verification','contributing','notices','readme','overview']],
  ['Release history', ['knott-1-5-0','knott-1-5-0-rc-1','knott-1-5-0-alpha-7','knott-1-5-0-alpha-6','knott-1-5-0-alpha-5','knott-1-5-0-alpha-3','knott-1-4-0','knott-1-3-0','knott-1-2-2','knott-1-2-1','knott-1-2-0','knott-1-1-0','knott-1-0-0','knott-04-20-11','knott-04-20-10','knott-04-20-9','knott-04-20-8','knott-04-20-7','knott-04-20-3','knott-04-20-2','knott-04-20-1','knott-04-20','knott-04-19-5','knott-04-19-4','knott-04-19-3','knott-04-19-2','knott-04-19-1','knott-04-19','knott-04-18-7','knott-04-18-6','knott-04-18-5','knott-04-18-4','knott-04-17-3','knott-04-17-2','knott-04-17-1','knott-04-17','knott-04-16-1','knott-04-16','knott-04-15','knott-04-14-3','knott-04-14-2','knott-04-14-1','knott-04-14','knott-04-13-2','knott-04-13-1','knott-04-13','knott-04-12-3','knott-04-12-2','knott-04-12-1','knott-04-12','knott-04-3-1','updates','changelog']]
]);
function element(doc,tag,text){const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;return node;}
function guideLink(doc,id,baseURL,label){const guide=guideFor(id),link=element(doc,'a',label||guide.label);link.href=new URL(`?guide=${id}`,baseURL).href;return link;}
export function mountNavigation({doc,id,baseURL}){
  const nav=doc.getElementById('guide-nav');
  if(!nav)return;
  for(const [label,ids] of GUIDE_GROUPS){
    const group=element(doc,label==='Handbook'?'div':'details');group.className='nav-group';
    group.append(element(doc,label==='Handbook'?'h2':'summary',label));
    if(label!=='Handbook')group.open=ids.includes(id);
    const list=element(doc,'ul');
    for(const item of ids){const li=element(doc,'li'),link=guideLink(doc,item,baseURL);if(item===id)link.setAttribute('aria-current','page');li.append(link);list.append(li);}
    group.append(list);nav.append(group);
  }
  const pager=doc.getElementById('guide-pager'),index=CHAPTERS.indexOf(id);
  if(pager&&index>=0){
    if(index>0)pager.append(guideLink(doc,CHAPTERS[index-1],baseURL,`Previous: ${guideFor(CHAPTERS[index-1]).label}`));
    if(index<CHAPTERS.length-1)pager.append(guideLink(doc,CHAPTERS[index+1],baseURL,`Next: ${guideFor(CHAPTERS[index+1]).label}`));
  }
}
export function mountOutline({doc,content,location}){
  const outline=doc.getElementById('guide-outline');if(!outline)return;
  const headings=[...content.querySelectorAll('h2[id], h3[id]')];
  if(!headings.length){outline.append(element(doc,'p','No subsections.'));return;}
  const list=element(doc,'ul'),links=[];
  for(const heading of headings){
    const li=element(doc,'li'),link=element(doc,'a',heading.textContent);link.href=`#${encodeURIComponent(heading.id)}`;
    li.className=heading.tagName==='H3'?'outline-subsection':'';li.append(link);list.append(li);links.push(link);
  }
  outline.append(list);
  const view=doc.defaultView;
  function mark(){
    let index=0;
    if(view){for(let i=0;i<headings.length;i++){if(headings[i].getBoundingClientRect().top>120)break;index=i;}}
    else {const found=headings.findIndex(heading=>`#${encodeURIComponent(heading.id)}`===location.hash);if(found>=0)index=found;}
    links.forEach((link,i)=>i===index?link.setAttribute('aria-current','location'):link.removeAttribute('aria-current'));
  }
  mark();view?.addEventListener('scroll',mark,{passive:true});view?.addEventListener('hashchange',mark);
}
export async function mountGuide({ doc, location, fetcher = globalThis.fetch?.bind(globalThis), baseURL }) {
  const content = doc.getElementById('guide-content');
  const status = doc.getElementById('guide-status'), source = doc.getElementById('guide-source');
  const id = new URL(location.href).searchParams.get('guide') || 'handbook';
  mountNavigation({doc,id,baseURL});
  const media=doc.defaultView?.matchMedia?.('(max-width: 860px)');
  if(media){const sync=()=>{for(const name of ['chapters-panel','outline-panel']){const panel=doc.getElementById(name);if(panel)panel.open=!media.matches;}};sync();media.addEventListener?.('change',sync);}
  let available = false;
  try {
    const guide = guideFor(id);
    source.href = new URL(guide.path, baseURL).href; available = true;
    doc.title = `Knott / ${guide.label}`;
    const response = await fetcher(source.href, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Could not load this guide (HTTP ${response.status}). Open its Markdown source or choose another guide.`);
    content.innerHTML = renderGuide(await response.text(), id, baseURL);
    status.hidden = true;
    if (location.hash) {
      let anchor; try { anchor = decodeURIComponent(location.hash.slice(1)); } catch { anchor = ''; }
      doc.getElementById(anchor)?.scrollIntoView?.();
    }
    mountOutline({doc,content,location});
  } catch (error) { status.textContent = error.message; source.hidden = !available; }
  finally { content.setAttribute('aria-busy', 'false'); }
}

if (typeof document !== 'undefined' && document.querySelector('[data-knott-guide]')) {
  await mountGuide({ doc: document, location: window.location, baseURL: new URL('./', import.meta.url) });
}
