import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { publish, renderTemplate } from '../publish.mjs';
import { stringify, parse as parseForComposition } from '../core/yaml.js';
import { generateEmbed } from '../../fabric/weaves/runtime.js';
import { copyProjectFixture } from './project-fixture.js';
import { createKnott } from '../core/knott.js';
import { checkTheme } from '../core/themes.js';

const sourceRoot = fileURLToPath(new URL('../../', import.meta.url));
const read = (root, file) => fs.readFile(path.join(root, file), 'utf8');
const write = async (root, file, value) => {
  await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true });
  await fs.writeFile(path.join(root, file), typeof value === 'string' ? value : stringify(value));
};
const absent = async (root, file) => assert.rejects(fs.lstat(path.join(root, file)), { code: 'ENOENT' });

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'knott-publish-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await copyProjectFixture(root);
  await write(root, 'knott/tests/private.test.js', 'test source');
  await write(root, 'knott/publish.mjs', 'publisher source');
  await write(root, 'data/unlisted.txt', 'unlisted data');
  const config = {
    project: { name: 'Shelf', description: 'A collection of games.' },
    fabric: { theme: 'index', string: 'games' },
    publishing: { enabled: true, branch: 'main' },
    strings: {
      games: { label: 'Games', schema: 'data/schemas/games.yaml', data: 'data/strings/games.yaml', publish: { enabled: true, path: 'games' } },
      plays: { label: 'Plays', schema: 'data/schemas/plays.yaml', data: 'data/strings/plays.yaml' }
    }
  };
  const schema = { presentation: { primary: 'title', secondary: ['players'] }, fields: [
    { name: 'title', label: 'Title', type: 'text', required: true },
    { name: 'players', label: 'Players', type: 'number', min: 1 },
    { name: 'notes', label: 'Notes', type: 'textarea' },
    { name: 'available', label: 'Available', type: 'boolean' }
  ] };
  const records = [{ id: 'azul', title: 'Azul', players: 2, available: false, notes: 'Read before playing.\n{{title}} <script>alert(1)</script>' }];
  await write(root, 'knott.yaml', config);
  await write(root, 'data/schemas/games.yaml', schema);
  await write(root, 'data/schemas/plays.yaml', { fields: [{ name: 'game_id', type: 'reference', string: 'games', required: true }] });
  await write(root, 'data/strings/games.yaml', records);
  await write(root, 'data/strings/plays.yaml', []);
  return { root, config, schema, records };
}

test('publisher writes complete clean pages and project-relative assets without touching source', async t => {
  const { root } = await fixture(t);
  await fs.cp(path.join(sourceRoot, 'knott/tests/device-offline'), path.join(root, 'knott/tests/device-offline'), {recursive:true});
  await fs.cp(path.join(sourceRoot, 'knott/server'), path.join(root, 'knott/server'), {recursive:true});
  await fs.cp(path.join(sourceRoot, 'knott/tests/device-server'), path.join(root, 'knott/tests/device-server'), {recursive:true});
  const originalIndex = (await read(root, 'index.html')).replace('<body>', '<body><aside>Custom home content</aside>');
  await write(root, 'index.html', originalIndex);
  const data = await read(root, 'data/strings/games.yaml');
  const result = await publish({ root, baseURL: 'https://example.github.io/shelf/' });
  assert.deepEqual({ pages: result.pages, strings: result.strings, knots: result.knots, base: result.basePath }, { pages: 3, strings: 1, knots: 1, base: '/shelf/' });
  const home = await read(root, 'dist/index.html'), detail = await read(root, 'dist/games/azul/index.html');
  assert.match(home, /Custom home content/);
  assert.match(home, /href="\/shelf\/games\/azul\/"/);
  assert.match(home, /href="\/shelf\/fabric\/style\.css"/);
  assert.match(detail, /href="\/shelf\/games\/"/);
  assert.match(detail, /Read before playing\./);
  assert.match(detail, /\{\{title\}\}/);
  assert.match(detail, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(detail, /<script>alert/);
  assert.match(detail, /<meta name="knott-built"/);
  assert.match(detail, /rel="canonical" href="https:\/\/example\.github\.io\/shelf\/games\/azul\/"/);
  assert.match(detail, /No/);
  assert.doesNotMatch(home, /Loading…|knott:content/);
  assert.match(await read(root, 'dist/sitemap.xml'), /https:\/\/example\.github\.io\/shelf\/games\/azul\//);
  assert.equal(await read(root, 'index.html'), originalIndex);
  assert.equal(await read(root, 'data/strings/games.yaml'), data);
  assert.equal(await read(root, 'dist/data/strings/games.yaml'), data);
  assert.equal(await read(root, 'dist/data/strings/plays.yaml'), await read(root, 'data/strings/plays.yaml'));
  await absent(root, 'dist/plays/index.html');
  await absent(root, 'dist/knott/tests');
  await absent(root, 'dist/knott/server');
  assert.doesNotMatch(home, /serviceWorker\.register|device-offline/);
  await absent(root, 'dist/knott/publish.mjs');
  await absent(root, 'dist/data/unlisted.txt');
});

test('published documentation includes its guide sources and notices without local Node tools', async t => {
  const { root } = await fixture(t);
  await fs.cp(path.join(sourceRoot, 'docs'), path.join(root, 'docs'), { recursive: true });
  const files = ['README.md', 'CONTRIBUTING.md', 'THIRD_PARTY_NOTICES.md', 'CHANGELOG.md', 'LICENSE'];
  for (const file of files) await fs.copyFile(path.join(sourceRoot, file), path.join(root, file));
  await write(root, 'knott/dev.mjs', 'local server source');
  await write(root, 'knott/check.mjs', 'local checks source');
  await publish({ root, baseURL: 'https://example.github.io/fork/' });
  for (const file of [...files, 'docs/index.html', 'docs/guide.js', 'docs/style.css', 'docs/getting-started.md', 'docs/handbook/start.md', 'docs/handbook/content.md', 'docs/handbook/weaves.md', 'docs/handbook/fabric.md', 'docs/handbook/publish.md', 'docs/handbook/develop.md']) {
    assert.equal(await read(root, `dist/${file}`), await read(root, file), `${file} remains available in published output`);
  }
  for (const file of ['knott/dev.mjs', 'knott/check.mjs', 'knott/publish.mjs', 'knott/tests']) await absent(root, `dist/${file}`);
});

for (const count of [1, 2]) test(`${count} saved embed${count === 1 ? '' : 's'} per homepage or theme source keep working asset paths after publication`, async t => {
  const { root } = await fixture(t);
  const site = new URL('https://example.github.io/shelf/');
  const placements = [
    { source: 'index.html', output: 'index.html', id: 'home-picker', prefix: './', slot: '<!--knott:content-->' },
    { source: 'fabric/themes/index/index.html', output: 'games/index.html', id: 'collection-picker', prefix: '../../../', slot: '<!--knott:content-->' },
    { source: 'fabric/themes/index/knot.html', output: 'games/azul/index.html', id: 'record-picker', prefix: '../../../', slot: '{{content}}' }
  ];
  const assets = html => [...html.matchAll(/\b(?:href|src)="([^"]*fabric\/weaves\/(?:style\.css|embed\.js))"/g)].map(match => match[1]);
  for (const placement of placements) {
    const original = await read(root, placement.source);
    placement.ids = Array.from({ length: count }, (_, index) => index ? `${placement.id}-${index + 1}` : placement.id);
    const embeds = placement.ids.map(id => generateEmbed(id, { basePath: placement.prefix }));
    for (const embed of embeds) {
      assert.equal(assets(embed).length, 2);
      for (const ref of assets(embed)) {
        const resolved = new URL(ref, new URL(placement.source, site));
        assert.ok(['fabric/weaves/style.css', 'fabric/weaves/embed.js'].some(file => resolved.href === new URL(file, site).href));
      }
    }
    assert.ok(original.includes(placement.slot));
    const edited = original.replace(placement.slot, `${embeds.join('\n')}\n${placement.slot}`);
    await write(root, placement.source, edited);
    placement.edited = edited;
  }
  await write(root, 'fabric/weaves/saved.yaml', placements.flatMap(({ids}) => ids.map(id => ({ id, name: id, type: 'randomiser', source: 'games' }))));
  await publish({ root, baseURL: site.href });
  for (const placement of placements) {
    const built = await read(root, `dist/${placement.output}`);
    for (const id of placement.ids) assert.ok(built.includes(`data-knott-weave="${id}"`));
    for (const other of placements.filter(item => item.id !== placement.id)) {
      for (const id of other.ids) assert.ok(!built.includes(`data-knott-weave="${id}"`));
    }
    assert.equal(assets(built).length, count * 2);
    for (const ref of assets(built)) {
      const resolved = new URL(ref, new URL(placement.output, site));
      assert.ok(resolved.pathname.startsWith(site.pathname), `${placement.output}: lost project prefix`);
      const relative = resolved.pathname.slice(site.pathname.length);
      assert.ok(['fabric/weaves/style.css', 'fabric/weaves/embed.js'].includes(relative));
      await fs.access(path.join(root, 'dist', relative));
    }
    assert.equal(await read(root, placement.source), placement.edited);
  }
  const loader = await read(root, 'dist/fabric/weaves/embed.js');
  const imports = [...loader.matchAll(/from\s+['"]([^'"]+)['"]/g)].map(match => match[1]);
  assert.equal(imports.length, 5);
  assert.ok(imports.some(ref => ref.includes("core/routes.js")));
  for (const ref of imports) {
    const resolved = new URL(ref, new URL('fabric/weaves/embed.js', site));
    assert.ok(resolved.pathname.startsWith(site.pathname));
    await fs.access(path.join(root, 'dist', resolved.pathname.slice(site.pathname.length)));
  }
});

test('published Input embeds keep explicit page values while rebasing their assets', async t => {
  const { root } = await fixture(t);
  const context = { gameId: 'azul', note: `Keep href='../../literal' and src="literal.png" <text> & quotes.` };
  const attribute = html => html.match(/data-knott-context="([^"]*)"/)?.[1];
  const placements = [
    { source: 'index.html', output: 'index.html', prefix: './', slot: '<!--knott:content-->' },
    { source: 'fabric/themes/index/knot.html', output: 'games/azul/index.html', prefix: '../../../', slot: '{{content}}' }
  ];
  for (const placement of placements) {
    placement.embed = generateEmbed('played', { basePath: placement.prefix, context });
    placement.edited = (await read(root, placement.source)).replace(placement.slot, `${placement.embed}\n${placement.slot}`);
    await write(root, placement.source, placement.edited);
  }
  await write(root, 'fabric/weaves/saved.yaml', [{ id: 'played', name: 'Played', type: 'form', control: 'button', source: 'plays', values: { game_id: { context: 'gameId' } } }]);
  await publish({ root, baseURL: 'https://example.github.io/renamed-fork/' });
  for (const placement of placements) {
    const built = await read(root, `dist/${placement.output}`);
    assert.equal(attribute(built), attribute(placement.embed), 'Page values must not be treated as HTML asset references.');
    assert.match(built, /href="\/renamed-fork\/fabric\/weaves\/style\.css"/);
    assert.match(built, /src="\/renamed-fork\/fabric\/weaves\/embed\.js"/);
    assert.equal(await read(root, placement.source), placement.edited);
  }
  assert.equal(await read(root, 'dist/fabric/weaves/input-config.js'), await read(sourceRoot, 'fabric/weaves/input-config.js'));
});

test('published collections and record pages honour independent reference field labels', async t => {
  const { root, config, schema, records } = await fixture(t);
  config.fabric.theme = 'table';
  config.strings.people = {
    label: 'People', schema: 'data/schemas/people.yaml', data: 'data/strings/people.yaml',
    publish: { enabled: true, path: 'people' }
  };
  schema.fields.push(
    { name: 'author', label: 'Author', type: 'reference', string: 'people', display: 'name' },
    { name: 'editor', label: 'Editor', type: 'reference', string: 'people', display: 'handle' }
  );
  schema.presentation.secondary = ['author', 'editor'];
  schema.presentation.detail = ['author', 'editor'];
  records[0].author = 'ada'; records[0].editor = 'ada';
  await write(root, 'knott.yaml', config);
  await write(root, 'data/schemas/games.yaml', schema);
  await write(root, 'data/strings/games.yaml', records);
  await write(root, 'data/schemas/people.yaml', { presentation: { primary: 'name' }, fields: [
    { name: 'name', type: 'text' }, { name: 'handle', type: 'text' }
  ] });
  await write(root, 'data/strings/people.yaml', [{ id: 'ada', name: 'Ada Example', handle: '@ada' }]);
  await publish({ root, baseURL: 'https://example.github.io/project/' });
  const collection = await read(root, 'dist/games/index.html');
  assert.match(collection, /<td>Ada Example<\/td><td>@ada<\/td>/);
  const detail = await read(root, 'dist/games/azul/index.html');
  assert.match(detail, /data-field="author"><dt>Author<\/dt><dd><a href="\/project\/people\/ada\/">Ada Example<\/a>/);
  assert.match(detail, /data-field="editor"><dt>Editor<\/dt><dd><a href="\/project\/people\/ada\/">@ada<\/a>/);
});

test('entry-only records remain in published lists and data without detail routes or reference links', async t => {
  const { root, config, records } = await fixture(t);
  records.push(
    { id: 'root', title: 'Root', slug: 'root-hidden', entryOnly: true, notes: 'Retained data.' },
    { id: 'cascadia', title: 'Cascadia', entryOnly: false }
  );
  config.strings.plays.publish = { enabled: true, path: 'plays' };
  await write(root, 'knott.yaml', config);
  await write(root, 'data/strings/games.yaml', records);
  await write(root, 'data/strings/plays.yaml', [{ id: 'play-1', game_id: 'root' }]);
  const data = await read(root, 'data/strings/games.yaml');
  const result = await publish({ root, baseURL: 'https://example.test/shelf/' });
  assert.deepEqual({ pages: result.pages, strings: result.strings, knots: result.knots }, { pages: 6, strings: 2, knots: 3 });
  for (const file of ['dist/index.html', 'dist/games/index.html']) {
    const html = await read(root, file);
    assert.match(html, /<span>Root<\/span>/);
    assert.match(html, /href="\/shelf\/games\/azul\/"/);
    assert.match(html, /href="\/shelf\/games\/cascadia\/"/);
    assert.doesNotMatch(html, /href="[^\"]*root-hidden/);
  }
  await absent(root, 'dist/games/root-hidden');
  const play = await read(root, 'dist/plays/play-1/index.html');
  assert.match(play, /Root/);
  assert.doesNotMatch(play, /href="[^\"]*root-hidden/);
  const sitemap = await read(root, 'dist/sitemap.xml');
  assert.equal((sitemap.match(/<loc>/g) || []).length, 6);
  assert.doesNotMatch(sitemap, /root-hidden/);
  assert.equal(await read(root, 'dist/data/strings/games.yaml'), data);
  assert.equal(await read(root, 'data/strings/games.yaml'), data);
});

test('switching an existing page to entry-only removes it on rebuild and restores its retained slug', async t => {
  const { root, records } = await fixture(t);
  records[0].slug = 'azul-original';
  await write(root, 'data/strings/games.yaml', records);
  const options = { root, baseURL: 'https://example.test/shelf/' };
  await publish(options);
  assert.match(await read(root, 'dist/games/azul-original/index.html'), /Read before playing/);
  records[0].entryOnly = true;
  await write(root, 'data/strings/games.yaml', records);
  const entry = await publish(options);
  assert.equal(entry.pages, 2); assert.equal(entry.knots, 0);
  await absent(root, 'dist/games/azul-original');
  assert.match(await read(root, 'dist/games/index.html'), /<span>Azul<\/span>/);
  assert.doesNotMatch(await read(root, 'dist/sitemap.xml'), /azul-original/);
  records[0].entryOnly = false;
  await write(root, 'data/strings/games.yaml', records);
  const restored = await publish(options);
  assert.equal(restored.pages, 3); assert.equal(restored.knots, 1);
  const detail = await read(root, 'dist/games/azul-original/index.html');
  assert.match(detail, /Read before playing/);
  assert.match(detail, /rel="canonical" href="https:\/\/example\.test\/shelf\/games\/azul-original\/"/);
  assert.match(await read(root, 'dist/sitemap.xml'), /azul-original/);
  assert.equal(await read(root, 'dist/data/strings/games.yaml'), stringify(records));
});

test('a string of entry-only records retains its index and permits dormant duplicate or unsafe slugs', async t => {
  const { root, config } = await fixture(t);
  config.fabric.theme = 'table';
  await write(root, 'knott.yaml', config);
  const records = [
    { id: 'one', title: 'First entry', slug: 'same', entryOnly: true },
    { id: 'two', title: 'Second entry', slug: 'same', entryOnly: true },
    { id: 'three', title: 'Third entry', slug: '../not-a-page', entryOnly: true }
  ];
  await write(root, 'data/strings/games.yaml', records);
  const result = await publish({ root, baseURL: 'https://example.test/' });
  assert.deepEqual({ pages: result.pages, strings: result.strings, knots: result.knots }, { pages: 2, strings: 1, knots: 0 });
  const index = await read(root, 'dist/games/index.html');
  assert.match(index, /<table>/);
  for (const record of records) assert.match(index, new RegExp(`<span>${record.title}</span>`));
  assert.deepEqual(await fs.readdir(path.join(root, 'dist/games')), ['index.html']);
  assert.equal((await read(root, 'dist/sitemap.xml')).match(/<loc>/g).length, 2);
  assert.equal(await read(root, 'dist/data/strings/games.yaml'), stringify(records));
});

test('an entry-only slug does not reserve a route needed by a different string', async t => {
  const { root, config, records } = await fixture(t);
  records[0].entryOnly = true;
  config.strings.plays.publish = { enabled: true, path: 'games/azul' };
  await write(root, 'knott.yaml', config);
  await write(root, 'data/strings/games.yaml', records);
  const result = await publish({ root });
  assert.deepEqual({ pages: result.pages, strings: result.strings, knots: result.knots }, { pages: 3, strings: 2, knots: 0 });
  assert.match(await read(root, 'dist/games/azul/index.html'), /<h1[^>]*>Plays<\/h1>/);
  records[0].entryOnly = false;
  await write(root, 'data/strings/games.yaml', records);
  await assert.rejects(publish({ root }), /Output collision/);
  assert.match(await read(root, 'dist/games/azul/index.html'), /<h1[^>]*>Plays<\/h1>/);
});

test('invalid entry-only metadata or field values preserve the previous published output', async t => {
  const { root, records } = await fixture(t);
  await publish({ root });
  const previous = await read(root, 'dist/games/azul/index.html');
  for (const entryOnly of ['true', null, 0, {}]) {
    await write(root, 'data/strings/games.yaml', [{ ...records[0], entryOnly }]);
    await assert.rejects(publish({ root }), /entryOnly/);
    assert.equal(await read(root, 'dist/games/azul/index.html'), previous);
    await absent(root, '.knott-publish.lock');
  }
  await write(root, 'data/strings/games.yaml', [{ ...records[0], entryOnly: true, players: 0 }]);
  await assert.rejects(publish({ root }), /at least 1/);
  assert.equal(await read(root, 'dist/games/azul/index.html'), previous);
  await write(root, 'data/strings/games.yaml', records);
  await write(root, 'data/strings/plays.yaml', [{ id: 'play-1', game_id: 'azul', entryOnly: 'false' }]);
  await assert.rejects(publish({ root }), /entryOnly/);
  assert.equal(await read(root, 'dist/games/azul/index.html'), previous);
});

test('custom-domain roots and selected themes are reflected in generated HTML', async t => {
  const { root, config } = await fixture(t);
  config.fabric.theme = 'editorial'; config.publishing.siteUrl = 'https://games.example/';
  await write(root, 'knott.yaml', config);
  await publish({ root });
  const home = await read(root, 'dist/index.html');
  assert.match(home, /href="\/fabric\/themes\/editorial\/style\.css"/);
  assert.match(home, /<ol class="knot-list"/);
  assert.match(home, /href="\/games\/azul\/"/);
  assert.match(home, /rel="canonical" href="https:\/\/games\.example\/"/);
  await publish({ root, baseURL: 'http://localhost:8000/' });
  assert.match(await read(root, 'dist/index.html'), /rel="canonical" href="http:\/\/localhost:8000\/"/);
});

test('a registered custom theme publishes its templates and styles while preserving homepage embeds', async t => {
  const { root, config } = await fixture(t);
  const home = (await read(root, 'index.html')).replace('<!--knott:content-->', `${generateEmbed('placed-picker')}\n<!--knott:content-->`);
  await write(root, 'index.html', home);
  await write(root, 'fabric/themes/shelf/index.html', '<!doctype html><html><head>{{head}}<link rel="stylesheet" href="style.css"></head><body data-selected="shelf-index"><h1>{{title}}</h1>{{content}}</body></html>');
  await write(root, 'fabric/themes/shelf/knot.html', '<!doctype html><html><head>{{head}}<link rel="stylesheet" href="style.css"></head><body data-selected="shelf-knot"><h1>{{title}}</h1>{{content}}</body></html>');
  await write(root, 'fabric/themes/shelf/style.css', 'body { color: #222; }');
  const client = createKnott({base: pathToFileURL(`${root}${path.sep}`), storage: null, fetcher: async url => {
    try {const source = await fs.readFile(url, 'utf8'); return {ok: true, status: 200, text: async () => source};}
    catch (error) {if (error.code !== 'ENOENT') throw error; return {ok: false, status: 404};}
  }});
  await checkTheme(client, 'shelf');
  await client.setFabric({theme: 'shelf', themes: ['index', 'shelf']});
  assert.deepEqual(client.changes().map(change => change.path), ['knott.yaml']);
  const changed = await client.config();
  assert.deepEqual(changed.strings, config.strings);
  assert.deepEqual(changed.publishing, config.publishing);
  // Committing the manifest draft makes the selection available to publishing.
  await write(root, 'knott.yaml', client.changes()[0].source);
  await publish({root, baseURL: 'https://example.test/Knott/'});
  const builtHome = await read(root, 'dist/index.html');
  assert.match(builtHome, /href="\/Knott\/fabric\/themes\/shelf\/style\.css"/);
  assert.match(builtHome, /data-knott-weave="placed-picker"/);
  assert.doesNotMatch(builtHome, /data-selected="shelf-index"/);
  assert.match(await read(root, 'dist/games/index.html'), /data-selected="shelf-index"/);
  assert.match(await read(root, 'dist/games/azul/index.html'), /data-selected="shelf-knot"/);
  assert.equal(await read(root, 'dist/fabric/themes/shelf/style.css'), 'body { color: #222; }');
  assert.equal(await read(root, 'dist/knott.yaml'), await read(root, 'knott.yaml'));
  assert.equal(await read(root, 'index.html'), home);
});

test('social images use the same project-root URL rules as visible content', async t => {
  const { root, records } = await fixture(t);
  records[0].image = '/fabric/media/cover.png'; await write(root, 'data/strings/games.yaml', records);
  await publish({ root, baseURL: 'https://example.github.io/shelf/' });
  const detail = await read(root, 'dist/games/azul/index.html');
  assert.match(detail, /property="og:image" content="https:\/\/example\.github\.io\/shelf\/fabric\/media\/cover\.png"/);
  assert.match(detail, />← Games<\/a>/);
  records[0].image = 'javascript:alert(1)'; await write(root, 'data/strings/games.yaml', records);
  await publish({ root, baseURL: 'https://example.github.io/shelf/' });
  assert.doesNotMatch(await read(root, 'dist/games/azul/index.html'), /property="og:image"/);
});

test('a failed rebuild preserves the last output and later successful builds remove stale pages', async t => {
  const { root, records } = await fixture(t);
  await publish({ root });
  const previous = await read(root, 'dist/games/azul/index.html');
  await write(root, 'data/strings/games.yaml', [...records, { id: 'different-id', slug: 'azul', title: 'Collision' }]);
  await assert.rejects(publish({ root }), /Output collision/);
  assert.equal(await read(root, 'dist/games/azul/index.html'), previous);
  await absent(root, '.knott-publish.lock');
  await write(root, 'data/strings/games.yaml', [{ id: 'new-game', title: 'New game' }]);
  await publish({ root });
  assert.match(await read(root, 'dist/games/new-game/index.html'), /New game/);
  await absent(root, 'dist/games/azul');
  assert.equal((await fs.readdir(root)).some(name => name.startsWith('.knott-build-') || name.startsWith('.knott-previous-')), false);
});

test('cross-string URL collisions fail before replacing output', async t => {
  const { root, config } = await fixture(t);
  config.strings.plays.publish = { enabled: true, path: 'games/azul' };
  await write(root, 'knott.yaml', config);
  await assert.rejects(publish({ root }), /Output collision/);
  await absent(root, 'dist');
});

test('invalid records and broken references fail even in strings without published pages', async t => {
  const { root } = await fixture(t);
  await write(root, 'data/strings/plays.yaml', [{ id: 'play-1', game_id: 'missing-game' }]);
  await assert.rejects(publish({ root }), /referenced knot missing-game does not exist/);
  await absent(root, 'dist');
  await write(root, 'data/strings/plays.yaml', []);
  await write(root, 'data/strings/games.yaml', [{ id: 'azul', title: 'Azul', players: 0 }]);
  await assert.rejects(publish({ root }), /at least 1/);
});

test('unsafe and unmanaged output folders are preserved', async t => {
  const { root } = await fixture(t);
  for (const out of ['', '.', '..', '../outside', '/tmp/knott', 'data', 'fabric', 'docs', 'knott', 'nested/output']) await assert.rejects(publish({ root, out }), /separate folder/);
  await write(root, 'dist/my-file.txt', 'Keep me');
  await assert.rejects(publish({ root }), /not a Knott build/);
  assert.equal(await read(root, 'dist/my-file.txt'), 'Keep me');
});

test('an output folder cannot become the source of authoritative data', async t => {
  const { root, config, records } = await fixture(t);
  await publish({ root });
  await write(root, 'dist/source.yaml', records);
  config.strings.games.data = 'dist/source.yaml'; await write(root, 'knott.yaml', config);
  await assert.rejects(publish({ root }), /cannot contain source data/);
  assert.deepEqual(await read(root, 'dist/source.yaml'), stringify(records));
});

test('symbolic links cannot publish outside files or redirect the output', async t => {
  const { root, config } = await fixture(t);
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'knott-outside-test-'));
  t.after(() => fs.rm(outside, { recursive: true, force: true }));
  await write(outside, 'keep.txt', 'Keep me');
  await fs.symlink(outside, path.join(root, 'dist'), 'dir');
  await assert.rejects(publish({ root }), /symbolic link/);
  assert.equal(await read(outside, 'keep.txt'), 'Keep me');
  await fs.unlink(path.join(root, 'dist'));
  await fs.symlink(path.join(outside, 'keep.txt'), path.join(root, 'data/linked.yaml'));
  config.strings.games.data = 'data/linked.yaml'; await write(root, 'knott.yaml', config);
  await assert.rejects(publish({ root }), /Symbolic links/);
  await absent(root, 'dist');
});

test('disabled publishing, unknown themes and malformed canonical locations stop explicitly', async t => {
  const { root, config } = await fixture(t);
  config.publishing.enabled = false; await write(root, 'knott.yaml', config);
  await assert.rejects(publish({ root }), /disabled/);
  config.publishing.enabled = true; config.fabric.theme = '../outside'; await write(root, 'knott.yaml', config);
  await assert.rejects(publish({ root }), /theme folder/);
  config.fabric.theme = 'index'; await write(root, 'knott.yaml', config);
  for (const baseURL of ['javascript:alert(1)', 'https://user:secret@example.test/', 'https://example.test/?x=1']) await assert.rejects(publish({ root, baseURL }), /site URL/);
  await assert.rejects(publish({ root, baseURL: 'https://example.test/project/', basePath: '/' }), /must match/);
});

test('template values are substituted once and custom templates need an explicit content slot', () => {
  const source = '<html><head><title><!--knott:title-->Old<!--/knott:title--></title><!--knott:head--><!--/knott:head--></head><body><!--knott:content-->Loading<!--/knott:content--></body></html>';
  const result = renderTemplate(source, { title: '{{content}}', content: '<p>{{title}}</p>', head: '<meta name="knott-built">' }, { requireContent: true });
  assert.match(result, /<title>\{\{content\}\}<\/title>/);
  assert.match(result, /<p>\{\{title\}\}<\/p>/);
  assert.throws(() => renderTemplate('<html><head></head><body>Custom page</body></html>', {}, { requireContent: true }), /content slot/);
});

test('a second build refuses an existing lock without changing output', async t => {
  const { root } = await fixture(t);
  await publish({ root });
  const previous = await read(root, 'dist/index.html');
  await write(root, '.knott-publish.lock', 'another process');
  await assert.rejects(publish({ root }), /Another Knott build/);
  assert.equal(await read(root, 'dist/index.html'), previous);
  assert.equal(await read(root, '.knott-publish.lock'), 'another process');
});

test('native inverse relations are in published detail HTML without a weave or a page for entry-only knots',async t=>{
  const {root,schema,records}=await fixture(t);
  schema.fields.push({name:'expansion',type:'boolean'},{name:'base_game',type:'reference',string:'games'},{name:'expansions',type:'relation',string:'games',reference:'base_game',display:'title',filters:[{field:'expansion',operator:'eq',value:true}]});
  await write(root,'data/schemas/games.yaml',schema);
  const data=[...records,{id:'mosaic',title:'Crystal Mosaic',entryOnly:true,expansion:true,base_game:'azul'},{id:'unrelated',title:'Unrelated',entryOnly:true,base_game:'azul'}];
  await write(root,'data/strings/games.yaml',data);
  await publish({root,baseURL:'https://example.test/shelf/'});
  const html=await read(root,'dist/games/azul/index.html');assert.match(html,/data-field="expansions"[^]*?<li>Crystal Mosaic<\/li>/);assert.doesNotMatch(html,/Unrelated/);await absent(root,'dist/games/mosaic/index.html');
  assert.equal(await read(root,'dist/data/strings/games.yaml'),await read(root,'data/strings/games.yaml'));
});

test('connected Fabric markup retains the static fallback inside its live collection target',async t=>{
  const {root}=await fixture(t);const src='fabric/themes/index/index.html';let html=await read(root,src);
  html=html.replace('data-view="list"','data-view="list" data-knott-thread="shelf"').replace(/<!--knott:content-->[\s\S]*?<!--\/knott:content-->/,'<p id="status" role="status" hidden></p><div id="knots"><!--knott:content--><p>Loading…</p><!--/knott:content--></div>');
  html=html.replace('../../../fabric/app.js','../../../fabric/weaves/embed.js');await write(root,src,html);
  await publish({root,baseURL:'https://example.test/renamed/'});const output=await read(root,'dist/games/index.html');
  assert.match(output,/data-knott-thread="shelf"/);assert.match(output,/<div id="knots"><ul class="knot-list">/);assert.match(output,/href="\/renamed\/games\/azul\/"/);assert.match(output,/src="\/renamed\/fabric\/weaves\/embed.js"/);assert.equal(await read(root,src),html);
});

test('publisher validates active theme contracts and explicit mappings without altering the last good build',async t=>{
 const {root,config}=await fixture(t);const contract={format:1,name:'Index',roles:[{key:'players',label:'Players',source:'games',types:['number']}]};
 await write(root,'fabric/themes/index/theme.yaml',contract);config.fabric.themeSettings={index:{roles:{players:'players'}}};await write(root,'knott.yaml',config);
 await publish({root,baseURL:'https://example.test/project/'});const before=await read(root,'dist/index.html');assert.match(await read(root,'dist/fabric/themes/index/theme.yaml'),/format: 1/);
 config.fabric.themeSettings.index.roles.players='title';await write(root,'knott.yaml',config);await assert.rejects(publish({root,baseURL:'https://example.test/project/'}),/compatible Field/);assert.equal(await read(root,'dist/index.html'),before);
 delete config.fabric.themeSettings;await write(root,'knott.yaml',config);await write(root,'fabric/themes/index/theme.yaml',{format:2,name:'Invalid'});await assert.rejects(publish({root,baseURL:'https://example.test/project/'}),/unsupported format/);assert.equal(await read(root,'dist/index.html'),before);
});

test('Fabric publishes authored Field/repeat layouts, partials, current Knot and fixed Thread filters under a prefix',async t=>{
 const {root}=await fixture(t);
 const manifest=parseForComposition(await read(root,'knott.yaml'));
 manifest.weaves='fabric/weaves/saved.yaml';
 await write(root,'knott.yaml',manifest);
 const schema=parseForComposition(await read(root,'data/schemas/games.yaml'));
 schema.presentation.layouts={index:{collection:'cards',knot:'detail'}};
 await write(root,'data/schemas/games.yaml',schema);
 await write(root,'fabric/themes/index/theme.yaml',{format:1,name:'Index',layouts:{collection:[{id:'cards',label:'Cards',template:'layouts/cards.html'}],knot:[{id:'detail',label:'Detail',template:'layouts/detail.html'}]}});
 await write(root,'fabric/themes/index/partials/header.html','<header><a href="{{base}}">Home</a></header>');
 await write(root,'fabric/themes/index/layouts/cards.html','<!doctype html><html><head><title>{{title}}</title></head><body><!--knott:include header--><section data-knott-weave="available"></section><main data-knott-string="current" data-knott-thread="shelf"><template data-knott-repeat><article><a data-knott-link data-knott-field="title"></a></article></template><div data-knott-results></div></main><script type="module" src="{{base}}fabric/weaves/embed.js"></script></body></html>');
 await write(root,'fabric/themes/index/layouts/detail.html','<!doctype html><html><head><title>{{title}}</title></head><body><!--knott:include header--><article data-knott-knot="current"><h1 data-knott-field="title"></h1><p data-knott-field="notes"></p></article></body></html>');
 await write(root,manifest.weaves,[{id:'available',type:'filter-controls',source:'games',thread:'shelf',controls:[{id:'q',kind:'search',label:'Search',field:'title'}],filters:[{field:'available',operator:'eq',value:true}]}]);
 await publish({root,basePath:'/fork/'});
 const collection=await read(root,'dist/games/index.html'),detail=await read(root,'dist/games/azul/index.html');
 assert.match(collection,/<header><a href="\/fork\/">Home<\/a><\/header>/);assert.match(collection,/<div data-knott-results><p class="empty-value">No matching Knots/);assert.match(collection,/src="\/fork\/fabric\/weaves\/embed.js"/);
 assert.match(detail,/<h1 data-knott-field="title">Azul<\/h1>/);assert.match(detail,/\{\{title\}\} &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
 const good=detail;await write(root,'fabric/themes/index/partials/header.html','<!--knott:include header-->');await assert.rejects(publish({root,basePath:'/fork/'}),/Recursive/);assert.equal(await read(root,'dist/games/azul/index.html'),good);
});

test('reference theme settings, Regions and the directory partial publish without replacing authored files',async t=>{
 const {root,config,schema}=await fixture(t);
 await fs.cp(path.join(sourceRoot,'fabric/themes/index'),path.join(root,'fabric/themes/index'),{recursive:true});
 config.fabric.themeSettings={index:{settings:{density:'compact',width:'wide'},regions:{introduction:['total']}}};
 config.weaves='fabric/weaves/saved.yaml';await write(root,config.weaves,[{id:'total',name:'Total',type:'counter',source:'games'}]);
 schema.presentation.layouts={index:{collection:'directory'}};
 await write(root,'knott.yaml',config);await write(root,'data/schemas/games.yaml',schema);
 const homepage=await read(root,'index.html');await publish({root,baseURL:'https://example.test/fork/'});
 const home=await read(root,'dist/index.html'),collection=await read(root,'dist/games/index.html');
 assert.match(home,/data-knott-density="compact"/);assert.match(collection,/data-knott-width="wide"/);assert.match(collection,/class="index-directory"/);assert.match(collection,/data-knott-region="introduction" data-knott-region-built=""><section class="knott-weave" data-knott-weave="total"/);
 assert.match(collection,/href="\/fork\/games\/azul\/"/);assert.match(collection,/href="\/fork\/fabric\/themes\/" data-knott-chrome="themes"><span data-knott-chrome-label="themes">Themes/);assert.doesNotMatch(collection,/knott:include/);assert.doesNotMatch(home,/data-knott-weave="total"/);assert.equal(await read(root,'index.html'),homepage);
 const previous=collection;config.fabric.themeSettings.index.regions.introduction=['missing'];await write(root,'knott.yaml',config);
 await assert.rejects(publish({root,baseURL:'https://example.test/fork/'}),/missing Weave missing/);assert.equal(await read(root,'dist/games/index.html'),previous);
});

test('placed Filter contributes fixed conditions to published declarative collection bindings',async t=>{
 const {root,config}=await fixture(t);config.fabric.themeSettings={index:{regions:{toolbar:['available']}}};config.weaves='fabric/weaves/saved.yaml';
 await write(root,'knott.yaml',config);await write(root,'fabric/themes/index/theme.yaml',{format:1,name:'Index',regions:[{id:'toolbar',label:'Toolbar'}]});
 await write(root,config.weaves,[{id:'available',name:'Available',type:'filter-controls',source:'games',thread:'shelf',filters:[{field:'available',operator:'eq',value:true}],controls:[{id:'title',kind:'search',field:'title',label:'Search'}]}]);
 await write(root,'fabric/themes/index/index.html','<!doctype html><html><head><title>{{title}}</title></head><body><div data-knott-region="toolbar"></div><section data-knott-string="current" data-knott-thread="shelf"><template data-knott-repeat><article><a data-knott-link data-knott-field="title"></a></article></template><div data-knott-results></div></section><script type="module" src="{{base}}fabric/weaves/embed.js"></script></body></html>');
 await publish({root,baseURL:'https://example.test/fork/'});const page=await read(root,'dist/games/index.html');
 assert.match(page,/data-knott-weave="available"/);assert.match(page,/<div data-knott-results><p class="empty-value">No matching Knots/);assert.doesNotMatch(page,/>Azul<\/a>/);
});

test('saved Chain placement keeps definition and lazy runtime under project prefix', async t => {
  const { root } = await fixture(t);
  await write(root, 'fabric/weaves/chains.yaml', [{id:'chain',name:'Count games',stages:[{id:'count',name:'Count games',kind:'read',weave:{name:'Count games',type:'counter',source:'games'},connections:{}}]}]);
  const definition = await read(root, 'fabric/weaves/chains.yaml');
  const html = (await read(root,'index.html')).replace('</body>', '<section data-knott-chain="chain"></section><script type="module" src="fabric/weaves/embed.js?v=04.20.3"></script></body>');
  await write(root,'index.html',html);
  await publish({root,baseURL:'https://example.test/chain-fork/'});
  assert.match(await read(root,'dist/index.html'), /data-knott-chain="chain"/);
  assert.match(await read(root,'dist/index.html'), /src="\/chain-fork\/fabric\/weaves\/embed\.js\?v=04\.20\.3"/);
  assert.equal(await read(root,'dist/fabric/weaves/chains.yaml'),definition);
  for(const name of ['chain-view.js','chain-embed.js','chain-session.js','chain.css']) assert.equal(await read(root,`dist/fabric/weaves/${name}`),await read(root,`fabric/weaves/${name}`));
});

test('authored collection and content Pages publish independently of String routes', async t=>{
  const {root,config}=await fixture(t);
  config.fabric.pages=[{id:'history',title:'History',path:'history',type:'collection',source:{string:'plays'},layout:'table'},{id:'featured',title:'Featured <game>',path:'featured',type:'content',source:{string:'games',knot:'azul'}}];
  await write(root,'knott.yaml',config);
  const result=await publish({root,baseURL:'https://example.test/shelf/'});
  assert.equal(result.pages,5);assert.equal(result.knots,1);
  const history=await read(root,'dist/history/index.html'),featured=await read(root,'dist/featured/index.html');
  assert.match(history,/<h1>History<\/h1>/);assert.match(history,/No records/);assert.match(featured,/Featured &lt;game&gt;/);assert.match(featured,/Read before playing/);assert.match(featured,/href="\/shelf\/fabric\/style.css"/);assert.match(featured,/href="\/shelf\/"/);
  assert.match(await read(root,'dist/sitemap.xml'),/https:\/\/example.test\/shelf\/featured\//);
  await read(root,'dist/games/azul/index.html');
  await absent(root,'dist/plays/index.html');
});
test('authored Page path collisions and missing source fail before replacing previous build',async t=>{
  const {root,config}=await fixture(t);await publish({root});const old=await read(root,'dist/index.html');
  const page={id:'feature',title:'Feature',path:'games/azul',type:'content',source:{string:'games',knot:'azul'}};
  config.fabric.pages=[page];await write(root,'knott.yaml',config);await assert.rejects(publish({root}),/Duplicate publishing path/);
  page.path='feature';page.source.knot='missing';await write(root,'knott.yaml',config);await assert.rejects(publish({root}),/missing Knot/);
  assert.equal(await read(root,'dist/index.html'),old);
});

test('Fabric composition publishes scoped theme layouts and ordered Weave/Chain embeds under a project prefix',async t=>{
  const {root,config}=await fixture(t);
  const comp=(kind,id,region='main')=>({kind,id,region});
  await write(root,'fabric/themes/index/theme.yaml',{format:1,name:'Index',layouts:{page:[{id:'dashboard',label:'Dashboard',template:'layouts/dashboard.html',types:['composed']}]}});
  await write(root,'fabric/themes/index/layouts/dashboard.html','<!doctype html><html><head><title data-knott-title>Page</title></head><body><main class="dashboard"><h1>{{title}}</h1><!--knott:content--><!--/knott:content--></main></body></html>');
  await write(root,'fabric/weaves/chains.yaml',[{id:'choose',name:'Choose',stages:[{id:'players',name:'Players',kind:'input',outputs:{value:{type:'number'}},connections:{}}]}]);
  config.fabric.pages=[{id:'dashboard',title:'Dashboard',path:'dashboard',type:'composed',source:{},themeLayout:{theme:'index',id:'dashboard'},components:[comp('weave','available-games-count'),comp('chain','choose')]},{id:'pick',title:'Pick',path:'pick',type:'interaction',source:{},components:[comp('chain','choose')]},{id:'feature',title:'Feature',path:'feature',type:'content',source:{string:'games',knot:'azul'},components:[comp('weave','available-games-count','before'),comp('weave','available-game-picker','after')]}];
  await write(root,'knott.yaml',config);const result=await publish({root,baseURL:'https://example.test/fork/'});assert.equal(result.pages,6);
  const dashboard=await read(root,'dist/dashboard/index.html'),pick=await read(root,'dist/pick/index.html'),feature=await read(root,'dist/feature/index.html');
  assert.match(dashboard,/class="dashboard"/);assert.match(dashboard,/<h1>Dashboard<\/h1>/);assert.match(dashboard,/data-knott-weave="available-games-count"[\s\S]*data-knott-chain="choose"/);assert.match(dashboard,/src="\/fork\/fabric\/weaves\/embed\.js\?v=1\.5\.0-alpha\.4"/);assert.match(dashboard,/href="\/fork\/fabric\/weaves\/style\.css\?v=1\.2\.0"/);assert.match(pick,/data-knott-chain="choose"/);assert.match(feature,/data-knott-weave="available-games-count"[\s\S]*Read before playing[\s\S]*data-knott-weave="available-game-picker"/);
  assert.equal(await read(root,'dist/fabric/weaves/chains.yaml'),await read(root,'fabric/weaves/chains.yaml'));
  // A missing component or malformed theme slot cannot destroy an existing output.
  config.fabric.pages[0].components[0].id='missing';await write(root,'knott.yaml',config);await assert.rejects(publish({root}),/missing weave/);assert.equal(await read(root,'dist/dashboard/index.html'),dashboard);
  config.fabric.pages[0].components[0].id='available-games-count';await write(root,'knott.yaml',config);await write(root,'fabric/themes/index/layouts/dashboard.html','<html><head></head><body><!--knott:content--></body></html>');await assert.rejects(publish({root}),/exactly one content slot/);assert.equal(await read(root,'dist/dashboard/index.html'),dashboard);
});

test('Fabric navigation renders ordered prefix-aware links only into opted-in slots, including neutral Pages',async t=>{
  const {root,config}=await fixture(t);
  config.fabric.pages=[{id:'history',title:'History',path:'history',type:'collection',source:{string:'plays'}}];
  config.fabric.navigation=[{label:'Home',target:{kind:'home'}},{label:'History <&>',target:{kind:'page',id:'history'}},{label:'Shelf',target:{kind:'string',id:'games'}},{label:'External',target:{kind:'external',url:'https://example.org/?a=1&b=2'}}];
  const slot='<nav aria-label="Site"><!--knott:navigation--><a href="/">Original menu</a><!--/knott:navigation--></nav>';
  for(const file of ['index.html','fabric/themes/index/index.html','fabric/themes/index/knot.html'])await write(root,file,(await read(root,file)).replace('</body>',slot+'</body>'));
  await write(root,'knott.yaml',config);await publish({root,baseURL:'https://example.test/fork/'});
  assert.match(await read(root,'dist/index.html'),/Original menu/);assert.doesNotMatch(await read(root,'dist/index.html'),/History &lt;&amp;&gt;/);
  assert.match(await read(root,'dist/history/index.html'),/href="\/fork\/history\/" aria-current="page">History &lt;&amp;&gt;/);
  await write(root,'fabric/themes/index/theme.yaml',{format:1,name:'Index',navigation:true});
  await publish({root,baseURL:'https://example.test/fork/'});
  const home=await read(root,'dist/index.html');assert.match(home,/href="\/fork\/" aria-current="page">Home<\/a> <a href="\/fork\/history\/">History &lt;&amp;&gt;<\/a> <a href="\/fork\/games\/">Shelf<\/a> <a href="https:\/\/example.org\/\?a=1&amp;b=2">External/);assert.doesNotMatch(home,/Original menu/);
  assert.match(await read(root,'dist/games/index.html'),/href="\/fork\/games\/" aria-current="page">Shelf/);
  assert.doesNotMatch((await read(root,'dist/games/azul/index.html')).match(/<nav aria-label="Site">[\s\S]*?<\/nav>/)[0],/aria-current/);
  await write(root,'fabric/themes/index/theme.yaml',{format:1,name:'Index',navigation:true,layouts:{page:[{id:'history',label:'History',template:'layouts/history.html',types:['collection']}]}});
  await write(root,'fabric/themes/index/layouts/history.html','<!doctype html><html><head><title>History</title></head><body>'+slot+'<main>{{content}}</main></body></html>');
  config.fabric.pages[0].themeLayout={theme:'index',id:'history'};
  config.fabric.pages[0].path='recent';await write(root,'knott.yaml',config);await publish({root,baseURL:'https://example.test/fork/'});assert.match(await read(root,'dist/index.html'),/href="\/fork\/recent\/"/);
  assert.match(await read(root,'dist/recent/index.html'),/href="\/fork\/recent\/" aria-current="page">History &lt;&amp;&gt;/);
  const saved=await read(root,'dist/index.html');config.fabric.pages=[];await write(root,'knott.yaml',config);await assert.rejects(publish({root}),/missing Page/);assert.equal(await read(root,'dist/index.html'),saved);
  config.fabric.navigation=[];await write(root,'knott.yaml',config);await publish({root});assert.match(await read(root,'dist/index.html'),/<nav aria-label="Site"><\/nav>/);
  delete config.fabric.navigation;await write(root,'knott.yaml',config);await publish({root});assert.match(await read(root,'dist/index.html'),/Original menu/);
});

test('Thread-backed Pages publish only baseline matches and connect compatible Weaves',async t=>{
 const {root,config,records}=await fixture(t);records.push({id:'large',title:'Large game',players:6});await write(root,'data/strings/games.yaml',records);
 config.fabric.threads=[{id:'small',name:'Small games',source:'games',filters:[{field:'players',operator:'lte',value:2}]}];
 config.fabric.pages=[{id:'small-page',title:'Small games',path:'small',type:'collection',source:{string:'games'},thread:'small',components:[{kind:'weave',id:'count',region:'before',thread:true}]}];
 await write(root,'fabric/weaves/saved.yaml',[{id:'count',name:'Count',type:'counter',source:'games'}]);await write(root,'knott.yaml',config);
 await publish({root,baseURL:'https://example.test/fork/'});const page=await read(root,'dist/small/index.html');assert.match(page,/data-knott-weave="count" data-knott-thread="small"/);assert.match(page,/data-knott-page-collection/);assert.match(page,/>Azul<\/a>/);assert.doesNotMatch(page,/>Large game<\/a>/);assert.match(await read(root,'dist/games/index.html'),/>Large game<\/a>/);
 config.fabric.threads=[];await write(root,'knott.yaml',config);await assert.rejects(publish({root}),/missing Thread/);assert.equal(await read(root,'dist/small/index.html'),page);
});

test('Fabric publishes a saved Aggregate placement with its renderer and unmodified data',async t=>{
 const {root,config}=await fixture(t);const before=await read(root,'data/strings/games.yaml');
 await write(root,'fabric/weaves/saved.yaml',[{id:'distribution',name:'Player distribution',type:'aggregate',source:'games',aggregate:{operation:'count',groupBy:'players'},chart:'bar'},{id:'players-filter',name:'Players',type:'filter-controls',source:'games',thread:'stats-view',controls:[{id:'players',kind:'number',label:'Players',field:'players'}]}]);
 config.fabric.threads=[{id:'stats-view',name:'Stats view',source:'games',filters:[]}];
 config.fabric.pages=[{id:'stats',title:'Statistics',path:'statistics',type:'composed',thread:'stats-view',source:{},components:[{kind:'weave',id:'players-filter',region:'main',thread:true},{kind:'weave',id:'distribution',region:'main',thread:true}]}];await write(root,'knott.yaml',config);
 await publish({root,baseURL:'https://example.test/renamed/'});const html=await read(root,'dist/statistics/index.html');assert.match(html,/data-knott-weave="distribution" data-knott-thread="stats-view"/);assert.match(html,/data-knott-weave="players-filter" data-knott-thread="stats-view"/);assert.match(html,/\/renamed\/fabric\/weaves\/embed\.js\?v=1\.5\.0-alpha\.4/);assert.match(await read(root,'dist/fabric/weaves/aggregate-view.js'),/renderAggregate/);assert.match(await read(root,'dist/knott/core/aggregate.js'),/aggregateKnots/);assert.equal(await read(root,'data/strings/games.yaml'),before);
});

test('Fabric publishes relational Aggregate placements and preserves owner and related YAML',async t=>{
 const {root,config,schema}=await fixture(t);schema.fields.push({name:'plays',label:'Play records',type:'relation',string:'plays',reference:'game_id'});await write(root,'data/schemas/games.yaml',schema);await write(root,'data/strings/plays.yaml',[{id:'play-one',game_id:'azul'}]);
 const before=await read(root,'data/strings/games.yaml'),related=await read(root,'data/strings/plays.yaml');
 await write(root,'fabric/weaves/saved.yaml',[{id:'coverage',name:'Coverage',type:'aggregate',source:'games',aggregate:{operation:'count',relation:'plays',relationMode:'coverage'},chart:'donut'}]);config.fabric.pages=[{id:'stats',title:'Statistics',path:'statistics',type:'composed',source:{},components:[{kind:'weave',id:'coverage',region:'main'}]}];await write(root,'knott.yaml',config);
 await publish({root,baseURL:'https://example.test/renamed/'});assert.match(await read(root,'dist/statistics/index.html'),/data-knott-weave="coverage"/);assert.match(await read(root,'dist/knott/core/aggregate.js'),/aggregateRelatedKnots/);assert.equal(await read(root,'dist/data/strings/games.yaml'),before);assert.equal(await read(root,'dist/data/strings/plays.yaml'),related);assert.equal(await read(root,'data/strings/games.yaml'),before);assert.equal(await read(root,'data/strings/plays.yaml'),related);
});
