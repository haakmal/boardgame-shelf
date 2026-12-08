import test from 'node:test';
import assert from 'node:assert/strict';
import { tarFiles } from '../core/archive.js';
import { tarFiles as legacyTarFiles } from '../workbench/dom.js';

test('draft exports retain ustar headers, UTF-8 file data and zero-block termination', async () => {
  const files = [
    { path: 'data/strings/games.yaml', source: 'title: Azul\nnotes: déjà joué\n' },
    { path: 'data/schemas/games.yaml', source: 'fields: []\n' }
  ];
  const archive = tarFiles(files);
  const bytes = new Uint8Array(await archive.arrayBuffer());
  const decode = (start, length) => new TextDecoder().decode(bytes.slice(start, start + length)).replace(/\0.*$/, '');
  let offset = 0;
  for (const file of files) {
    assert.equal(decode(offset, 100), file.path);
    assert.equal(decode(offset + 257, 6), 'ustar');
    assert.equal(decode(offset + 263, 2), '00');
    const size = Number.parseInt(decode(offset + 124, 12), 8);
    assert.equal(size, new TextEncoder().encode(file.source).length);
    const header = bytes.slice(offset, offset + 512);
    const storedChecksum = Number.parseInt(decode(offset + 148, 8), 8);
    header.fill(32, 148, 156);
    assert.equal(storedChecksum, header.reduce((sum, byte) => sum + byte, 0));
    assert.equal(decode(offset + 512, size), file.source);
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  assert.equal(bytes.length, offset + 1024);
  assert.ok(bytes.slice(offset).every(byte => byte === 0));
  assert.equal(archive.type, 'application/x-tar');
  assert.equal(legacyTarFiles, tarFiles);
});

test('draft exports reject relative traversal and paths beyond the documented UTF-8 limit', () => {
  for (const path of ['', '/absolute.yaml', '../outside.yaml', 'data/../outside.yaml']) {
    assert.throws(() => tarFiles([{ path, source: '' }]), /Invalid export path/);
  }
  assert.throws(() => tarFiles([{ path: 'é'.repeat(51), source: '' }]), /100 UTF-8 bytes/);
  assert.doesNotThrow(() => tarFiles([{ path: 'a'.repeat(100), source: '' }]));
});
