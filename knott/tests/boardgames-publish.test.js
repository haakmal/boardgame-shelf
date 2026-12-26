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
  assert.equal(bootstrap.search, '?v=boardgames-01.15', 'Published loader is pinned to this build.');
  const marker=doc.createElement('meta');marker.setAttribute('name','knott-theme-startup');marker.setAttribute('content','boardgames-01.15');doc.head.append(marker);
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
  assert.equal(new URL(app).searchParams.get('v'), 'boardgames-01.15');
  assert.equal(new URL(started.styleURL).searchParams.get('v'), 'boardgames-01.15');
  for (const file of ['assets/app.js', 'assets/model.js', 'settings.js', 'assets/fields.js', 'assets/layout.js', 'assets/icons.js', 'assets/appearance.js']) {
    const url = [...modules].find(value => new URL(value).pathname === `${site.pathname}${theme}/${file}`);
    assert.ok(url, `${output}: ${file} resolves`);
    assert.equal(new URL(url).searchParams.get('v'), file==='assets/app.js' ? 'boardgames-01.15' : file==='settings.js' ? 'boardgames-01.11' : ['assets/model.js','assets/fields.js'].includes(file) ? 'boardgames-01.10.1' : 'boardgames-01.13', `${output}: ${file} uses this release`);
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
      assert.match(html, /rel="modulepreload"[^>]*assets\/app\.js\?v=boardgames-01.15/);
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
 const {doc,hooks}=boardgameDocument();doc.baseURI='https://example.test/fork/';const moduleURL='https://example.test/fork/fabric/themes/boardgames/boot.js';let reads=0,imports=[];const ok=await bootBoardgames({document:doc,moduleURL,storage:null,now:()=>1,fetcher:async url=>{reads++;assert.match(url,/release\.json\?check=1/);return {ok:true,json:async()=>({version:'01.15'})};},loadModule:async url=>imports.push(url)});assert.equal(ok.ok,true);assert.equal(reads,1);assert.match(imports[0],/boardgames\/app\.js\?v=boardgames-01.15/);const failure=await bootBoardgames({document:doc,moduleURL,storage:null,fetcher:async()=>({ok:false,status:503}),loadModule:()=>assert.fail('Must not import on failed release probe')});assert.equal(failure.ok,false);assert.equal(hooks.static.hidden,false);assert.match(hooks.status.textContent,/Could not load/);
 });
