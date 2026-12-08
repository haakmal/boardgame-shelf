import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtemp, mkdir, writeFile, readFile, symlink, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDevServer, devOptions } from '../dev.mjs';

async function fixture(t) {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'knott-dev-test-'));
  const root = path.join(temporary, 'site');
  await mkdir(path.join(root, 'knott'), { recursive: true });
  await mkdir(path.join(root, 'data'));
  await writeFile(path.join(root, 'index.html'), '<h1>Website</h1>');
  await writeFile(path.join(root, 'knott/index.html'), '<h1>Workbench</h1>');
  await writeFile(path.join(root, 'module.js'), 'export const example = true;');
  await writeFile(path.join(root, 'data/games.yaml'), '- id: azul\n');
  await writeFile(path.join(root, '.env'), 'PRIVATE=value');
  await writeFile(path.join(temporary, 'outside.txt'), 'Outside the selected folder');
  const server = await createDevServer({ root });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(temporary, { recursive: true, force: true });
  });
  const read = (url, options = {}) => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: server.address().port, path: url, ...options }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject); req.end();
  });
  return { root, temporary, read };
}

test('local server serves source assets and folder indexes with usable content types', async t => {
  const { read } = await fixture(t);
  assert.equal((await read('/')).body, '<h1>Website</h1>');
  assert.equal((await read('/knott/')).body, '<h1>Workbench</h1>');
  const module = await read('/module.js');
  assert.match(module.headers['content-type'], /javascript/);
  assert.equal(module.headers['cache-control'], 'no-store');
  const yaml = await read('/data/games.yaml');
  assert.match(yaml.headers['content-type'], /text\/plain/);
  assert.equal(yaml.body, '- id: azul\n');
  const head = await read('/module.js', { method: 'HEAD' });
  assert.equal(head.status, 200); assert.equal(head.body, ''); assert.ok(Number(head.headers['content-length']) > 0);
});

test('folder redirects retain a query and missing pages stay missing', async t => {
  const { read } = await fixture(t);
  const redirect = await read('/knott?view=loom');
  assert.equal(redirect.status, 308); assert.equal(redirect.headers.location, '/knott/?view=loom');
  assert.equal((await read('/unknown/')).status, 404);
  assert.equal((await read('/data/')).status, 404, 'No directory listing or homepage fallback.');
});

test('static serving rejects writes, hidden files, traversal and non-local hosts', async t => {
  const { read, root } = await fixture(t);
  const before = await readFile(path.join(root, 'data/games.yaml'), 'utf8');
  assert.equal((await read('/data/games.yaml', { method: 'POST' })).status, 405);
  assert.equal((await read('/.env')).status, 404);
  assert.equal((await read('/%2e%2e/outside.txt')).status, 403);
  assert.equal((await read('/data%5c..%5c.env')).status, 403);
  assert.equal((await read('//knott')).status, 403);
  assert.equal((await read('/%E0%A4%A')).status, 400);
  assert.equal((await read('/', { headers: { Host: 'outside.example' } })).status, 403);
  assert.equal(await readFile(path.join(root, 'data/games.yaml'), 'utf8'), before);
});

test('symlinks cannot expose a file outside the selected folder', async t => {
  const { root, temporary, read } = await fixture(t);
  try {
    await symlink(path.join(temporary, 'outside.txt'), path.join(root, 'linked.txt'));
  } catch (error) {
    if (error.code === 'EPERM') return t.skip('This account cannot create test symlinks.');
    throw error;
  }
  assert.equal((await read('/linked.txt')).status, 403);
});

test('local server options keep a stable default URL and reject invalid ports or folders', () => {
  const root = path.resolve(os.tmpdir(), 'knott-options');
  assert.deepEqual(devOptions([], root), { root, port: 8000 });
  assert.deepEqual(devOptions(['--port', '8123', '--dir', 'dist'], root), { root: path.join(root, 'dist'), port: 8123 });
  assert.deepEqual(devOptions(['--dir', './dist'], root), { root: path.join(root, 'dist'), port: 8000 });
  assert.deepEqual(devOptions(['--dir', '.'], root), { root, port: 8000 });
  assert.deepEqual(devOptions(['--help'], root), { help: true });
  for (const port of ['0', '-1', '65536', 'abc', '8000.5']) assert.throws(() => devOptions(['--port', port], root), /Port/);
  for (const dir of ['../', '.git', './.git', 'docs/../.git']) assert.throws(() => devOptions(['--dir', dir], root), /inside this project/);
  assert.throws(() => devOptions(['--port'], root), /Missing/);
  assert.throws(() => devOptions(['--host', '0.0.0.0'], root), /Unknown/);
});
