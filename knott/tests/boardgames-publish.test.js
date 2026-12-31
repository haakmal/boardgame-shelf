import test from 'node:test';
import assert from 'node:assert/strict';
import {cp, readFile, writeFile, mkdir, mkdtemp, rm, access, lstat} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {publish, renderTemplate} from '../publish.mjs';
import {parse, stringify} from '../core/yaml.js';
import {copyProjectFixture} from './project-fixture.js';
import {bootBoardgames} from '../../fabric/themes/boardgames/boot.js';
import {boardgameDocument} from './boardgames-dom.js';

const theme = 'fabric/themes/boardgames';
const sourceRoot = fileURLToPath(new URL('../../', import.meta.url));
const read = (root, name) => readFile(path.join(root, name), 'utf8');
const write = async (root, name, value) => {
  await mkdir(path.dirname(path.join(root, name)), {recursive: true});
  await writeFile(path.join(root, name), typeof value === 'string' ? value : stringify(value));
};

test('theme source titles have readable fallbacks without exposed template markers', async () => {
  for (const [file, title] of [['examples/home.html', 'The boardgame shelf'], ['index.html', 'The boardgame shelf'], ['knot.html', 'Game']]) {
    const source = await read(sourceRoot, `${theme}/${file}`);
    assert.equal(source.match(/<title\b[^>]*>([\s\S]*?)<\/title>/)?.[1], title);
    assert.ok(source.includes(`<title data-knott-title>${title}</title>`));
  }
});

test('opt-in title elements preserve literal record text and ordinary and legacy templates', () => {
  const title = '{{content}} &amp; &lt;Tiles&gt;', values = {title, content: '<title data-knott-title>Inserted content</title>', head: ''};
  const source = '<html><head><title class="plain > fallback" data-knott-title>Readable fallback</title></head><body>{{content}}</body></html>';
  const output = renderTemplate(source, values);
  assert.ok(output.includes(`<title class="plain > fallback" data-knott-title>${title}</title>`));
  assert.ok(output.includes('<body><title data-knott-title>Inserted content</title></body>'), 'Inserted content is not reinterpreted as a template.');

  const ordinary = '<html><head><title data-note="data-knott-title">My chosen title</title></head><body></body></html>';
  assert.ok(renderTemplate(ordinary, values).includes('<title data-note="data-knott-title">My chosen title</title>'));
  const legacy = '<html><head><title><!--knott:title-->Fallback<!--/knott:title--> · Archive</title></head><body></body></html>';
  assert.ok(renderTemplate(legacy, values).includes(`<title>${title} · Archive</title>`));
  const token = '<html><head><title class="{{string}}">{{title}}</title></head><body></body></html>';
  assert.ok(renderTemplate(token, {...values, string: 'catalog'}).includes(`<title class="catalog">${title}</title>`));
});

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'knott-boardgames-publish-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  await copyProjectFixture(root);
  const preserved = ['index.html', 'knott.yaml', 'data/schemas/games.yaml', 'data/schemas/plays.yaml',
    'data/strings/games.yaml', 'data/strings/plays.yaml', 'fabric/weaves/saved.yaml'];
  const before = new Map(await Promise.all(preserved.map(async name => [name, await read(root, name)])));
  // Installing the folder is additive. Activation below is a separate, explicit step.
  await cp(path.join(sourceRoot, theme), path.join(root, theme), {recursive: true});
  for (const [name, value] of before) assert.equal(await read(root, name), value, `Theme installation changed ${name}`);

  const config = parse(before.get('knott.yaml'));
  config.fabric = {...config.fabric, theme: 'boardgames', themes: ['index', 'boardgames'], string: 'games'};
  config.strings.games.publish = {enabled: true, path: 'library/games'};
  await write(root, 'knott.yaml', config);
  await write(root, 'index.html', await read(root, `${theme}/examples/home.html`));

  const schema = parse(before.get('data/schemas/games.yaml'));
  schema.fields.find(field => field.name === 'notes').type = 'markdown';
  schema.fields.push({name: 'image', label: 'Cover', type: 'image'});
  await write(root, 'data/schemas/games.yaml', schema);
  await write(root, 'data/strings/games.yaml', [
    {id: 'azul', slug: 'blue-tiles', title: 'Azul', min_players: 2, max_players: 4, categories: ['Abstract'],
      available: true, image: 'https://images.example.test/azul.png',
      notes: '**Before play**\n\nKeep {{title}} literal. <script>bad()</script>'},
    {id: 'root', title: 'Root', min_players: 2, max_players: 4, categories: ['Strategy'], available: true, notes: 'Read the faction rules.'},
    {id: 'spare', title: 'Spare pieces', entryOnly: true, min_players: 1, max_players: 1, categories: [], available: false, notes: 'An entry without a page.'}
  ]);
  await write(root, 'data/strings/plays.yaml', [{id: 'one-play', game_id: 'azul', date: '2026-12-07', players: 3}]);

  const placements = [
    {source: 'index.html', output: 'index.html', id: 'fixture-home-counter'},
    {source: `${theme}/index.html`, output: 'library/games/index.html', id: 'fixture-collection-counter'},
    {source: `${theme}/knot.html`, output: 'library/games/blue-tiles/index.html', id: 'fixture-detail-counter'}
  ];
  const saved = parse(before.get('fabric/weaves/saved.yaml'));
  for (const placement of placements) {
    const original = await read(root, placement.source);
    const insertion = /(<section\b[^>]*\bdata-bg-extra-weaves\b[^>]*>)/;
    assert.match(original, insertion, `${placement.source}: add an optional-weave placement outside the generated content`);
    const section = `<section class="knott-weave" data-knott-weave="${placement.id}"></section>`;
    const edited = original.replace(insertion, `$1\n${section}\n`);
    await write(root, placement.source, edited);
    placement.sourceText = edited;
    saved.push({id: placement.id, name: 'Fixture play count', type: 'counter', source: 'plays'});
  }
  await write(root, 'fabric/weaves/saved.yaml', saved);
  return {root, placements};
}

async function assertAssetGraph(root, site, html, output) {
  const documentURL = new URL(output, site), modules = new Set();
  const {doc} = boardgameDocument(); doc.baseURI = documentURL.href;
  async function localFile(url) {
    assert.equal(url.origin, site.origin);
    assert.ok(url.pathname.startsWith(site.pathname), `Asset lost the project prefix: ${url.href}`);
    const relative = decodeURIComponent(url.pathname.slice(site.pathname.length));
    const file = path.join(root, 'dist', relative);
    await access(file);
    return file;
  }
  async function module(url) {
    if (modules.has(url.href)) return;
    modules.add(url.href);
    const source = await readFile(await localFile(url), 'utf8');
    for (const match of source.matchAll(/\b(?:from\s*|import\s*\(\s*|import\s*)['"]([^'"]+)['"]/g)) {
      if (match[1].startsWith('.')) await module(new URL(match[1], url));
    }
  }
  for (const match of html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>/g)) {
    const href = match[0].match(/\bhref="([^"]+)"/)?.[1];
    assert.ok(href); await localFile(new URL(href.replaceAll('&amp;', '&'), documentURL));
    if (/\bid="theme-style"/.test(match[0])) {
      const style = doc.createElement('link'); style.id = 'theme-style';
      style.setAttribute('href', href.replaceAll('&amp;', '&')); doc.head.append(style);
    }
  }
  let bootstrap;
  for (const match of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)) {
    const url = new URL(match[1].replaceAll('&amp;', '&'), documentURL);
    await module(url);
    if (url.pathname === `${site.pathname}${theme}/boot.js`) bootstrap = url;
  }
  assert.ok(bootstrap, `${output}: a stable theme loader is included`);
  assert.equal(bootstrap.search, '?v=boardgames-01.17', 'Published loader is pinned to this build.');
  const marker=doc.createElement('meta');marker.setAttribute('name','knott-theme-startup');marker.setAttribute('content','boardgames-01.17');doc.head.append(marker);
  const started = await bootBoardgames({loadStyle:async(link,href)=>link.setAttribute('href',href),document: doc, moduleURL: bootstrap.href, storage: null, now: () => 0,
    fetcher: async (url, options) => {
      assert.fail('A pinned published page must not fetch release.json.');
    },
    loadModule: url => module(new URL(url))
  });
  assert.ok(started.ok, started.error?.message || `${output}: the theme loader starts`);
  await localFile(new URL(started.styleURL));
  const app = [...modules].find(value => new URL(value).pathname === `${site.pathname}${theme}/assets/app.js`);
  assert.ok(app, `${output}: theme application is included`);
  assert.equal(new URL(app).searchParams.get('v'), 'boardgames-01.17');
  assert.equal(new URL(started.styleURL).searchParams.get('v'), 'boardgames-01.17');
  for (const file of ['assets/app.js', 'assets/model.js', 'settings.js', 'assets/fields.js', 'assets/layout.js', 'assets/icons.js', 'assets/appearance.js']) {
    const url = [...modules].find(value => new URL(value).pathname === `${site.pathname}${theme}/${file}`);
    assert.ok(url, `${output}: ${file} resolves`);
    assert.equal(new URL(url).searchParams.get('v'), file==='assets/app.js' ? 'boardgames-01.17' : file==='settings.js' ? 'boardgames-01.11' : ['assets/model.js','assets/fields.js'].includes(file) ? 'boardgames-01.10.1' : 'boardgames-01.13', `${output}: ${file} uses this release`);
  }
  assert.ok([...modules].some(value => new URL(value).pathname === `${site.pathname}fabric/weaves/runtime.js` && new URL(value).searchParams.get('patch') === '04.15'));
  const cores = [...modules].filter(value => new URL(value).pathname === `${site.pathname}knott/core/knott.js`);
  assert.equal(cores.length, 1);
  assert.equal(new URL(cores[0]).searchParams.get('patch'), '04.16');
  for (const moved of ['model.js', 'fields.js', 'layout.js', 'icons.js', 'appearance.js']) {
    assert.ok(![...modules].some(value => new URL(value).pathname === `${site.pathname}${theme}/${moved}`), `${output}: no old root helper is requested`);
  }
}

for (const basePath of ['/Knott/', '/renamed-fork/']) {
  test(`board-game theme publishes a chosen homepage, clean detail routes and placed weaves under ${basePath}`, async t => {
    const {root, placements} = await fixture(t), site = new URL(basePath, 'https://example.test/');
    const configBefore = await read(root, 'knott.yaml'), gamesBefore = await read(root, 'data/strings/games.yaml');
    const result = await publish({root, baseURL: site.href});
    assert.deepEqual({pages: result.pages, strings: result.strings, knots: result.knots}, {pages: 4, strings: 1, knots: 2});
    for (const placement of placements) {
      const html = await read(root, `dist/${placement.output}`);
      assert.match(html, /<meta name="knott-compiled" content="/);
      assert.match(html, /&quot;basePath&quot;:&quot;[^&]+&quot;/);
      assert.match(html, /<!doctype html>/i);
      assert.match(html, /<meta name="knott-built"/);
      assert.ok(html.includes(`href="${basePath}knott/"`));
      assert.ok(html.includes(`data-knott-weave="${placement.id}"`), `${placement.output}: custom section survives`);
      for (const other of placements.filter(item => item.id !== placement.id)) {
        assert.ok(!html.includes(`data-knott-weave="${other.id}"`), 'Each placement retains its own embed');
      }
      assert.doesNotMatch(html, /<!--knott:(?:content|title|head)-->/);
      assert.equal(await read(root, placement.source), placement.sourceText, 'Publication leaves authored source intact');
      await assertAssetGraph(root, site, html, placement.output);
    }
    const home = await read(root, 'dist/index.html'), collection = await read(root, 'dist/library/games/index.html');
    for (const html of [home, collection]) {
      assert.match(html, /data-bg-page="catalog"/);
      assert.match(html, /<title data-knott-title>Games<\/title>/);
      assert.ok(html.includes(`href="${basePath}library/games/blue-tiles/"`));
      assert.match(html, /Spare pieces/);
      assert.match(html, /class="bg-published-preview"/);
      assert.match(html, /class="bg-preview-shelf"/);
      assert.match(html, /class="bg-preview-table"/);
      assert.match(html, /rel="modulepreload"[^>]*assets\/app\.js\?v=boardgames-01.17/);
      assert.doesNotMatch(html, /rel="modulepreload"[^>]*(?:assets\/chains\.js|weaves\/chain-session\.js)/);
      assert.match(html, /rel="preload" as="fetch"/);
      assert.match(html, /src="https:\/\/images\.example\.test\/azul\.png"/);
      assert.ok(!html.includes(`href="${basePath}library/games/spare/"`));
    }
    const detail = await read(root, 'dist/library/games/blue-tiles/index.html');
    assert.match(detail, /data-bg-page="detail"/);
    assert.match(detail, /<title data-knott-title>Azul<\/title>/);
    assert.match(detail, /<h1 data-bg-title>Azul<\/h1>/);
    assert.match(detail, /<strong>Before play<\/strong>/);
    assert.match(detail, /Keep \{\{title\}\} literal\./);
    assert.match(detail, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
    assert.ok(detail.includes(`href="${basePath}library/games/"`));
    assert.match(detail, /src="https:\/\/images\.example\.test\/azul\.png"/);
    assert.ok(detail.includes(`rel="canonical" href="${site.href}library/games/blue-tiles/"`));
    for (const absent of ['library/games/azul', 'library/games/spare', 'plays']) {
      await assert.rejects(lstat(path.join(root, 'dist', absent)), {code: 'ENOENT'});
    }
    assert.equal(await read(root, 'knott.yaml'), configBefore);
    assert.equal(await read(root, 'data/strings/games.yaml'), gamesBefore);
    assert.equal(await read(root, 'dist/data/strings/games.yaml'), gamesBefore);
    const sitemap = await read(root, 'dist/sitemap.xml');
    assert.ok(sitemap.includes(`${site.href}library/games/blue-tiles/`));
    assert.ok(!sitemap.includes(`${site.href}library/games/spare/`));
  });
}

test('published custom game titles are escaped once and template-like names remain literal', async t => {
  const {root} = await fixture(t);
  const records = parse(await read(root, 'data/strings/games.yaml'));
  records[0].title = 'Azul {{title}} & <tiles>';
  await write(root, 'data/strings/games.yaml', records);
  await publish({root, baseURL: 'https://example.test/boardgames/'});
  const detail = await read(root, 'dist/library/games/blue-tiles/index.html');
  assert.match(detail, /<title data-knott-title>Azul \{\{title\}\} &amp; &lt;tiles&gt;<\/title>/);
  assert.doesNotMatch(detail, /&amp;amp;|<title data-knott-title>[^<]*<tiles>/);
  assert.ok(detail.includes('href="/boardgames/knott/"'));
});

 test('unbuilt pages retain the release probe and stable wrapper; failed boot preserves static content',async()=>{
 const {doc,hooks}=boardgameDocument();doc.baseURI='https://example.test/fork/';const moduleURL='https://example.test/fork/fabric/themes/boardgames/boot.js';let reads=0,imports=[];const ok=await bootBoardgames({document:doc,moduleURL,storage:null,now:()=>1,fetcher:async url=>{reads++;assert.match(url,/release\.json\?check=1/);return {ok:true,json:async()=>({version:'01.17'})};},loadModule:async url=>imports.push(url)});assert.equal(ok.ok,true);assert.equal(reads,1);assert.match(imports[0],/boardgames\/app\.js\?v=boardgames-01.17/);const failure=await bootBoardgames({document:doc,moduleURL,storage:null,fetcher:async()=>({ok:false,status:503}),loadModule:()=>assert.fail('Must not import on failed release probe')});assert.equal(failure.ok,false);assert.equal(hooks.static.hidden,false);assert.match(hooks.status.textContent,/Could not load/);
 });

// These pages are authored through Fabric, not hardcoded by the theme.
for (const basePath of ['/Knott/', '/renamed-fork/']) {
  test(`Fabric Pages use Boardgame Shelf layouts and managed navigation under ${basePath}`, async t => {
    const {root,placements}=await fixture(t);
    const config=parse(await read(root,'knott.yaml'));
    config.fabric.threads=[{id:'abstract-games',name:'Abstract games',source:'games',filters:[{field:'min_players',operator:'gte',value:2},{field:'categories',operator:'contains',value:'Abstract'}]}];
    const page=(id,title,type,source,layout,extra={})=>({id,title,path:id,type,source,themeLayout:{theme:'boardgames',id:layout},...extra});
    config.fabric.pages=[
      page('history','Play history','collection',{string:'plays'},'history',{layout:'table'}),
      page('selected','Selected games','collection',{string:'games'},'collection',{layout:'table',thread:'abstract-games',components:[{kind:'weave',id:'available-games-count',region:'before',thread:true}]}),
      page('featured','Featured game','content',{string:'games',knot:'azul'},'content'),
      page('statistics','Statistics','composed',{},'composed',{components:[{kind:'weave',id:placements[0].id,region:'main'},{kind:'weave',id:'available-games-count',region:'main'}]}),
      page('picker','Pick a game','interaction',{},'composed',{components:[{kind:'weave',id:'available-game-picker',region:'main'}]})
    ];
    config.fabric.navigation=[{label:'Shelf',target:{kind:'home'}},...config.fabric.pages.map(p=>({label:p.title,target:{kind:'page',id:p.id}}))];
    await write(root,'knott.yaml',config);
    const before=await read(root,'knott.yaml'), games=await read(root,'data/strings/games.yaml');
    await publish({root,baseURL:`https://example.test${basePath}`});
    for(const [output,active] of [['index.html','Shelf'],['library/games/index.html',null],['library/games/blue-tiles/index.html',null],...config.fabric.pages.map(p=>[`${p.path}/index.html`,p.title])]){
      const html=await read(root,`dist/${output}`);
      assert.match(html,/class="bg-page-nav"/);
      assert.ok(html.includes(`href="${basePath}history/"`));
      assert.ok(html.includes(`href="${basePath}selected/"`));
      if(active)assert.ok(html.includes(`aria-current="page">${active}</a>`));
      else assert.doesNotMatch(html,/aria-current="page"/);
    }
    for(const p of config.fabric.pages){
      const html=await read(root,`dist/${p.path}/index.html`);
      assert.ok(html.includes(`bg-authored-${p.themeLayout.id}`));
      assert.ok(html.includes(`${basePath}fabric/themes/boardgames/assets/page.js?v=boardgames-01.17`));
      assert.ok(html.includes(`${basePath}fabric/themes/boardgames/style.css?v=boardgames-01.17`));
      assert.doesNotMatch(html,/data-bg-page="(?:catalog|detail)"|boardgames\/boot\.js|boardgames\/assets\/app\.js/);
    }
    const history=await read(root,'dist/history/index.html');
    assert.match(history,/<table>/);assert.match(history,/>Azul<\/span>/);assert.match(history,/2026-12-07/);assert.match(history,/>3<\/td>/);
    const selected=await read(root,'dist/selected/index.html');
    assert.match(selected,/data-knott-page-collection/);assert.match(selected,/data-knott-weave="available-games-count" data-knott-thread="abstract-games"/);assert.match(selected,/>Azul<\/a>/);assert.doesNotMatch(selected,/>Root<\/a>/);
    const stats=await read(root,'dist/statistics/index.html');assert.match(stats,/data-knott-weave="fixture-home-counter"/);assert.match(stats,/data-knott-weave="available-games-count"/);assert.match(stats,/fabric\/weaves\/embed\.js\?v=\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?(?=["'])/);
    const picker=await read(root,'dist/picker/index.html');assert.match(picker,/data-knott-weave="available-game-picker"/);
    assert.match(await read(root,'dist/featured/index.html'),/<strong>Before play<\/strong>/);
    assert.equal(await read(root,'knott.yaml'),before);assert.equal(await read(root,'data/strings/games.yaml'),games);
    delete config.fabric.navigation;await write(root,'knott.yaml',config);await publish({root,baseURL:`https://example.test${basePath}`});
    assert.match(await read(root,'dist/history/index.html'),/<!--knott:navigation-->/);
    assert.match(await read(root,'dist/history/index.html'),new RegExp(`href="${basePath}">Shelf</a>`));
    config.fabric.navigation=[];await write(root,'knott.yaml',config);await publish({root,baseURL:`https://example.test${basePath}`});
    assert.match(await read(root,'dist/history/index.html'),/<nav class="bg-page-nav" aria-label="Site navigation"><\/nav>/);
  });
}

// Statistics is a layout, not a second analytics engine. Use the actual published
// project files, core embed runtime, and an isolated DOM/controller harness.
import {createKnott} from '../core/knott.js';
import {createPageThreadRegistry,threadForPath} from '../core/saved-threads.js';
import {mountWeaves} from '../../fabric/weaves/runtime.js';
import {mountStatistics} from '../../fabric/themes/boardgames/assets/statistics.js';

async function until(predicate){for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,5));}assert.fail('Statistics did not reach expected state');}

test('Statistics layout publishes authored components and separates lifetime coverage from filtered activity',async t=>{
  const {root}=await fixture(t),config=parse(await read(root,'knott.yaml'));
  const schema=parse(await read(root,'data/schemas/games.yaml'));
  schema.fields.push({name:'play_records',label:'Play records',type:'relation',string:'plays',reference:'game_id'});
  await write(root,'data/schemas/games.yaml',schema);
  await write(root,'data/strings/plays.yaml',[
    {id:'a',game_id:'azul',date:'2026-11-04',players:2},
    {id:'b',game_id:'azul',date:'2026-12-07',players:3},
    {id:'c',game_id:'root',date:'2026-12-08',players:4}
  ]);
  const weaves=[
    {id:'collection',name:'Games in collection',type:'counter',source:'games'},
    {id:'lifetime',name:'Lifetime plays',type:'counter',source:'plays'},
    {id:'coverage',name:'Lifetime collection coverage',type:'aggregate',source:'games',aggregate:{operation:'count',relation:'play_records',relationMode:'coverage'},chart:'donut'},
    {id:'activity-filter',name:'Filter play activity',type:'filter-controls',source:'plays',thread:'activity',controls:[{id:'period',kind:'date-range',label:'Period',field:'date'},{id:'players',kind:'number',label:'Players',field:'players'}]},
    {id:'sessions',name:'Filtered sessions',type:'aggregate',source:'plays',aggregate:{operation:'count'},chart:'value'},
    {id:'distinct',name:'Filtered distinct games',type:'aggregate',source:'plays',aggregate:{operation:'distinct',field:'game_id'},chart:'value'},
    {id:'mean',name:'Filtered mean players',type:'aggregate',source:'plays',aggregate:{operation:'mean',field:'players'},chart:'value'},
    {id:'frequency',name:'Playing frequency',type:'aggregate',source:'plays',aggregate:{operation:'count',groupBy:'date',interval:'month',order:'group-asc'},chart:'line'},
    {id:'ranking',name:'Most played',type:'aggregate',source:'plays',aggregate:{operation:'count',groupBy:'game_id',order:'value-desc'},chart:'bar'}
  ];
  await write(root,'fabric/weaves/saved.yaml',[...parse(await read(root,'fabric/weaves/saved.yaml')),...weaves]);
  config.fabric.threads=[{id:'activity',name:'Play activity',source:'plays',filters:[]}];
  config.fabric.pages=[{id:'statistics',title:'Statistics',path:'stats/activity',type:'composed',source:{},themeLayout:{theme:'boardgames',id:'statistics'},thread:'activity',components:weaves.map((w,i)=>({kind:'weave',id:w.id,region:'main',...(i>=3?{thread:true}:{})}))}];
  config.fabric.navigation=[{label:'Shelf',target:{kind:'home'}},{label:'Statistics',target:{kind:'page',id:'statistics'}}];
  await write(root,'knott.yaml',config);
  const sourceNames=['knott.yaml','fabric/weaves/saved.yaml','data/strings/games.yaml','data/strings/plays.yaml'];
  const originals=await Promise.all(sourceNames.map(name=>read(root,name)));
  const base=new URL('https://example.test/renamed-statistics/');
  await publish({root,baseURL:base.href});
  const html=await read(root,'dist/stats/activity/index.html');
  assert.match(html,/bg-authored-statistics/);assert.match(html,/data-bg-statistics-toolbar hidden/);
  assert.match(html,/href="\/renamed-statistics\/stats\/activity\/" aria-current="page">Statistics/);
  assert.match(html,/fabric\/weaves\/embed\.js\?v=\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?(?=["'])/);
  assert.match(html,/fabric\/themes\/boardgames\/assets\/page\.js\?v=boardgames-01\.17/);
  assert.doesNotMatch(html,/boardgames\/boot\.js|boardgames\/assets\/app\.js/);
  const placements=[...html.matchAll(/data-knott-weave="([^"]+)"(?: data-knott-thread="([^"]+)")?/g)];
  assert.deepEqual(placements.map(m=>m[1]),weaves.map(w=>w.id));
  assert.deepEqual(placements.map(m=>m[2]),weaves.map((w,i)=>i>=3?'activity':undefined));
  assert.match(await read(root,'dist/fabric/themes/boardgames/assets/statistics.js'),/mountStatistics/);
  assert.match(await read(root,'dist/fabric/weaves/aggregate-view.js'),/renderAggregate/);
  const client=createKnott({base,storage:null,compiled:null,fetcher:async url=>{
    try{return new Response(await readFile(path.join(root,'dist',new URL(url).pathname.slice(base.pathname.length))),{status:200});}catch{return new Response('',{status:404});}
  }});
  const definition=threadForPath(await client.config(),base.pathname+'stats/activity/',base.pathname);
  assert.equal(definition.id,'activity');const threads=createPageThreadRegistry({knott:client,definition});t.after(()=>threads.dispose());
  const {doc}=boardgameDocument();doc.body.replaceChildren();
  const main=doc.createElement('main'),toolbar=doc.createElement('div');main.setAttribute('data-bg-statistics','');toolbar.setAttribute('data-bg-statistics-toolbar','');toolbar.hidden=true;
  const buttons=['charts','data'].map(mode=>{const b=doc.createElement('button');b.setAttribute('data-bg-statistics-mode',mode);toolbar.append(b);return b;});doc.body.append(toolbar,main);
  const nodes=new Map(placements.map(m=>{const node=doc.createElement('section');node.dataset.knottWeave=m[1];if(m[2])node.dataset.knottThread=m[2];main.append(node);return [m[1],node];}));
  let notify;class Observer {constructor(callback){notify=callback;}observe(node,opts){assert.equal(node,main);assert.deepEqual(opts,{childList:true,subtree:true});}disconnect(){notify=null;}}
  const disposeStats=mountStatistics({document:doc,Observer});t.after(disposeStats);
  const dispose=await mountWeaves(main,{knott:client,threads,basePath:base.pathname});t.after(dispose);
  const get=id=>nodes.get(id),value=id=>get(id).querySelector('.knott-weave-count')?.textContent;
  const details=id=>get(id).querySelector('.knott-aggregate-data');
  await until(()=>value('sessions')==='3'&&value('mean')==='3'&&get('coverage').querySelector('.knott-aggregate-donut')&&get('frequency').querySelector('.knott-aggregate-line')&&get('ranking').querySelectorAll('.knott-aggregate-bar-row').length===2);
  assert.equal(value('collection'),'3');assert.equal(value('lifetime'),'3');assert.equal(value('distinct'),'2');
  const coverage=get('coverage').querySelector('.knott-aggregate-legend').textContent;
  assert.match(coverage,/2 \(66\.66667%\)/);assert.match(coverage,/1 \(33\.33333%\)/);
  notify();assert.equal(toolbar.hidden,false);details('coverage').open=true;
  await buttons[1].click();assert.equal(main.dataset.bgStatisticsView,'data');assert.equal(buttons[1].getAttribute('aria-pressed'),'true');assert.ok(main.querySelectorAll('.knott-aggregate-data').every(d=>d.open));
  const filter=get('activity-filter'),players=filter.querySelectorAll('input').find(n=>n.name==='filter-players');players.value='2';await players.fire('input');
  await until(()=>value('sessions')==='1'&&value('distinct')==='1'&&value('mean')==='2'&&get('ranking').querySelectorAll('.knott-aggregate-bar-row').length===1);notify();
  assert.equal(details('ranking').open,true);assert.equal(value('lifetime'),'3');assert.equal(get('coverage').querySelector('.knott-aggregate-legend').textContent,coverage);
  players.value='99';await players.fire('input');await until(()=>value('sessions')==='0'&&get('ranking').textContent.includes('No matching groups.'));notify();assert.equal(toolbar.hidden,false);assert.equal(value('lifetime'),'3');
  await filter.querySelector('button').click();await until(()=>value('sessions')==='3'&&get('ranking').querySelectorAll('.knott-aggregate-bar-row').length===2);notify();assert.equal(details('ranking').open,true);
  const from=filter.querySelectorAll('input').find(n=>n.name==='filter-period-min');from.value='2026-12-01';await from.fire('input');
  await until(()=>value('sessions')==='2'&&value('mean')==='3.5'&&get('frequency').querySelector('.knott-aggregate-table'));notify();assert.equal(value('lifetime'),'3');assert.equal(get('coverage').querySelector('.knott-aggregate-legend').textContent,coverage);
  await filter.querySelector('button').click();await until(()=>value('sessions')==='3'&&get('frequency').querySelector('.knott-aggregate-line'));notify();
  await buttons[0].click();assert.equal(main.dataset.bgStatisticsView,'charts');assert.equal(details('coverage').open,true);assert.equal(details('ranking').open,false);
  assert.deepEqual(await Promise.all(sourceNames.map(name=>read(root,name))),originals);
  assert.deepEqual(await Promise.all(sourceNames.map(name=>read(root,'dist/'+name))),originals);
  disposeStats();assert.equal(notify,null);assert.equal(toolbar.hidden,true);
});
