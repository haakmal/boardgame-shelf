import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import { GUIDES, guideFor, resolveGuideLink, headingId, renderGuide, mountGuide, CHAPTERS, GUIDE_GROUPS } from '../../docs/guide.js';

const base = 'https://example.test/project/docs/';

test('guide IDs resolve only the fixed document map', () => {
  assert.equal(guideFor().path, 'handbook/start.md');
  assert.equal(guideFor('readme').path, '../README.md');
  assert.equal(guideFor('updating-knott').path, 'updating-knott.md');
  assert.equal(guideFor('knott-04-3-1').path, '../knott/updates/04.3.1.md');
  assert.equal(new Set(GUIDES.map(item => item.id)).size, GUIDES.length);
  for (const id of ['../../private', '__proto__', 'https://elsewhere.test', 'missing']) assert.throws(() => guideFor(id), /Guide not found/);
  assert.throws(() => renderGuide('# Unknown', 'missing', base), /Guide not found/);
});

test('Markdown links resolve from their source document and retain the project URL prefix', () => {
  assert.equal(resolveGuideLink('workbench.md#knots-and-fields', 'getting-started', base), `${base}?guide=workbench#knots-and-fields`);
  assert.equal(resolveGuideLink('#input-forms', 'loom', base), `${base}?guide=loom#input-forms`);
  assert.equal(resolveGuideLink('../README.md', 'overview', base), `${base}?guide=readme`);
  assert.equal(resolveGuideLink('updating-knott.md#data-migrations', 'overview', base), `${base}?guide=updating-knott#data-migrations`);
  assert.equal(resolveGuideLink('../knott/updates/04.3.1.md', 'updating-knott', base), `${base}?guide=knott-04-3-1`);
  assert.equal(resolveGuideLink('docs/loom.md', 'readme', base), `${base}?guide=loom`);
  assert.equal(resolveGuideLink('../../docs/api.md', 'brand', base), `${base}?guide=api`);
  assert.equal(resolveGuideLink('../fabric/themes/index/index.html', 'loom', base), 'https://example.test/project/fabric/themes/index/index.html');
  assert.equal(resolveGuideLink('../fabric/weaves/README.md#input-forms', 'api', base), `${base}?guide=weave-runtime#input-forms`);
  assert.equal(resolveGuideLink('https://example.net/README.md', 'overview', base), 'https://example.net/README.md');
  assert.equal(resolveGuideLink('https://example.net/a%20file', 'overview', base), 'https://example.net/a%20file');
});

test('unsafe links remain literal text and raw HTML never becomes markup', () => {
  for (const value of ['javascript:alert(1)', 'data:text/html,hello', 'file:///etc/passwd', '//elsewhere.test/x', 'https://user:secret@example.test/x', 'x%0ay', '..\\private', '%2f%2felsewhere.test']) {
    assert.equal(resolveGuideLink(value, 'overview', base), null, value);
  }
  const html = renderGuide('# Safe\n\n<script>alert(1)</script>\n\n[bad](javascript:alert) [good](https://example.net/?a=1&b=2) ![bad image](data:image/png;base64,test)', 'overview', base);
  assert.doesNotMatch(html, /<script|<img|href="javascript:|src="data:/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /href="https:\/\/example.net\/\?a=1&amp;b=2"/);
});

test('tables render semantic headers, escaped pipes and inline code without splitting code cells', () => {
  const html = renderGuide('| Field | Meaning |\n| --- | --- |\n| `create|update` | A \\| B |\n| [API](api.md) | <img src=x> |', 'overview', base);
  assert.match(html, /class="table-scroll"[^>]*tabindex="0"/);
  assert.match(html, /<th scope="col">Field<\/th><th scope="col">Meaning<\/th>/);
  assert.match(html, /<td><code>create\|update<\/code><\/td><td>A \| B<\/td>/);
  assert.match(html, /href="https:\/\/example.test\/project\/docs\/\?guide=api"/);
  assert.match(html, /&lt;img src=x&gt;/);
  assert.equal((html.match(/<tr>/g) || []).length, 3);
  assert.doesNotMatch(html, /<img/);
});

test('headings have stable unique anchors while code samples and inline code remain literal', () => {
  const source = '# Guide\n\n## Input forms\n\n[Jump](#input-forms)\n\n## Input forms\n\n`[sample](workbench.md)`\n\n```html\n# Not a heading\n<script>run()</script>\n[raw](api.md)\n| X | Y |\n| --- | --- |\n```';
  const html = renderGuide(source, 'loom', base);
  assert.equal(headingId('**Input forms**'), 'input-forms');
  assert.equal(headingId('A [link](api.md) & `code`'), 'a-link-code');
  assert.match(html, /<h1 id="guide">Guide<\/h1>/);
  assert.match(html, /<h2 id="input-forms">Input forms<\/h2>/);
  assert.match(html, /<h2 id="input-forms-1">Input forms<\/h2>/);
  assert.match(html, /href="https:\/\/example.test\/project\/docs\/\?guide=loom#input-forms"/);
  assert.match(html, /<code>\[sample\]\(workbench.md\)<\/code>/);
  assert.match(html, /<pre tabindex="0"><code># Not a heading\n&lt;script&gt;run\(\)&lt;\/script&gt;\n\[raw\]\(api.md\)/);
  assert.doesNotMatch(html, /id="not-a-heading"|<script>|<table>/);
});

function documentFixture() {
  const make = tag => ({ tagName: tag?.toUpperCase(), children: [], events: {}, attributes: {}, hidden: false, append(node) { this.children.push(node); }, addEventListener(name, fn) { this.events[name] = fn; }, setAttribute(name, value) { this.attributes[name] = value; }, removeAttribute(name) { delete this.attributes[name]; } });
  const nodes = Object.fromEntries(['guide-nav','guide-outline','guide-pager','guide-content', 'guide-status', 'guide-source'].map(id => [id, make()]));
  nodes['guide-content'].querySelectorAll=()=>[{id:'start',tagName:'H2',textContent:'Start'}];
  const doc = { getElementById: id => nodes[id] || null, createElement: make };
  return { doc, nodes };
}

test('the reader fetches one known guide, updates actions and scrolls to its heading', async () => {
  const { doc, nodes } = documentFixture(); let scrolls = 0;
  nodes.start = { scrollIntoView() { scrolls++; } };
  const location = { href: `${base}?guide=loom#start`, hash: '#start' };
  const requests = [];
  await mountGuide({ doc, location, baseURL: base, fetcher: async url => { requests.push(url); return { ok: true, text: async () => '# Loom\n\n## Start' }; } });
  assert.deepEqual(requests, [`${base}loom.md`]);
  assert.equal(nodes['guide-nav'].children.length, GUIDE_GROUPS.length);
  const current=nodes['guide-nav'].children.flatMap(group=>group.children[1].children).map(li=>li.children[0]).filter(link=>link.attributes['aria-current']==='page');
  assert.deepEqual(current.map(link=>link.href),[`${base}?guide=loom`]);
  const outline=nodes['guide-outline'].children[0].children[0].children[0];
  assert.equal(outline.href,'#start');assert.equal(outline.attributes['aria-current'],'location');
  assert.equal(nodes['guide-source'].href, `${base}loom.md`);
  assert.equal(doc.title, 'Knott / Loom');
  assert.equal(scrolls, 1);
  assert.equal(nodes['guide-status'].hidden, true);
  assert.equal(nodes['guide-content'].attributes['aria-busy'], 'false');
  assert.match(nodes['guide-content'].innerHTML, /<h2 id="start">Start<\/h2>/);
});

test('unknown guide parameters never fetch arbitrary files and load failures retain the source link', async () => {
  const unknown = documentFixture(); let calls = 0;
  await mountGuide({ ...unknown, location: { href: `${base}?guide=..%2Fprivate` }, baseURL: base, fetcher: async () => { calls++; } });
  assert.equal(calls, 0);
  assert.match(unknown.nodes['guide-status'].textContent, /Guide not found/);
  assert.equal(unknown.nodes['guide-source'].hidden, true);
  const failed = documentFixture();
  await mountGuide({ ...failed, location: { href: base }, baseURL: base, fetcher: async () => ({ ok: false, status: 404 }) });
  assert.match(failed.nodes['guide-status'].textContent, /HTTP 404/);
  assert.equal(failed.nodes['guide-source'].hidden, false);
  assert.equal(failed.nodes['guide-source'].href, `${base}handbook/start.md`);
});

test('Weave presentation guide and release notes are discoverable through the fixed guide map',()=>{
  assert.equal(guideFor('weave-presentation').path,'weave-presentation.md');
  assert.equal(guideFor('knott-04-12-3').path,'../knott/updates/04.12.3.md');
  assert.equal(resolveGuideLink('weave-presentation.md','loom',base),`${base}?guide=weave-presentation`);
});

test('handbook groups include every legacy ID once and chapter links are ordered',async()=>{
  assert.deepEqual(GUIDE_GROUPS.flatMap(group=>group[1]).sort(),GUIDES.map(g=>g.id).sort());
  const {doc,nodes}=documentFixture();
  await mountGuide({doc,location:{href:`${base}?guide=handbook-content`},baseURL:base,fetcher:async()=>({ok:true,text:async()=> '# Content'})});
  assert.equal(nodes['guide-pager'].children.length,2);
  assert.deepEqual(nodes['guide-pager'].children.map(link=>link.href),[`${base}?guide=${CHAPTERS[0]}`,`${base}?guide=${CHAPTERS[2]}`]);
});

test('all handbook chapters and their local reference links render and resolve under a project prefix',async()=>{
  const local=new URL('../../docs/',import.meta.url),root=new URL('../',local);
  for(const id of CHAPTERS){
    const guide=guideFor(id),source=await readFile(new URL(guide.path,local),'utf8'),html=renderGuide(source,id,base);
    assert.match(html,/<h1 id=/);assert.match(html,/<h2 id=/);
    for(const match of html.matchAll(/href="([^"]+)"/g)){
      const url=new URL(match[1].replaceAll('&amp;','&'),base);
      if(url.origin!==new URL(base).origin)continue;
      const target=url.searchParams.get('guide');
      if(target){
        const related=await readFile(new URL(guideFor(target).path,local),'utf8');
        if(url.hash)assert.ok(renderGuide(related,target,base).includes(`id="${decodeURIComponent(url.hash.slice(1))}"`),`${id}: ${url.href}`);
      }else {assert.ok(url.pathname.startsWith('/project/'));await access(new URL(decodeURIComponent(url.pathname.slice('/project/'.length)),root));}
    }
  }
});
