import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, writeFile, rm, access, symlink} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {migrateBoardgames, relocations} from '../migrations/boardgames-01.4.mjs';

// Historical 01.3 bytes: keep these stable as the current theme evolves.
const oldFields = "/** Theme roles point to existing fields; no schema or record is renamed. */\nimport {validKey} from '../../../knott/core/validation.js';\n\nconst defaults = Object.freeze({\n  games: Object.freeze({\n    title: 'title', minPlayers: 'min_players', maxPlayers: 'max_players',\n    categories: 'categories', available: 'available', image: 'image'\n  }),\n  plays: Object.freeze({game: 'game_id', date: 'date'})\n});\nconst plain = value => value !== null && typeof value === 'object' && !Array.isArray(value)\n  && [Object.prototype, null].includes(Object.getPrototypeOf(value));\n\n/** Omitted roles keep the starter's names. Callers receive an independent map. */\nexport function resolveFields(overrides = {}) {\n  if (!plain(overrides)) throw new Error('Theme fields must be an object with games and plays mappings.');\n  for (const group of Object.keys(overrides)) {\n    if (!Object.hasOwn(defaults, group)) throw new Error(`Unknown theme field group: ${group}. Use games or plays.`);\n  }\n  const result = {};\n  for (const [group, roles] of Object.entries(defaults)) {\n    const supplied = Object.hasOwn(overrides, group) ? overrides[group] : {};\n    if (!plain(supplied)) throw new Error(`Theme fields.${group} must map roles to field keys.`);\n    for (const [role, key] of Object.entries(supplied)) {\n      if (!Object.hasOwn(roles, role)) throw new Error(`Unknown theme field role: ${group}.${role}.`);\n      if (!validKey(key)) throw new Error(`Theme fields.${group}.${role} needs a valid schema field key.`);\n    }\n    result[group] = {...roles, ...supplied};\n  }\n  return result;\n}\n";
const oldRecipes = "# Reference recipes for Boardgames theme 01. Nothing is installed automatically.\n# Prefer making them in Loom for the walkthrough and using its actual saved IDs.\n# To use YAML instead, append chosen entries to the existing list at the manifest's\n# weaves path, keep other entries, and avoid duplicate IDs. Publish/export as usual.\n\n- id: boardgame-picker\n  name: Game picker\n  type: randomiser\n  source: games\n  display: title\n  filters:\n    - field: available\n      operator: eq\n      value: true\n  buttonLabel: Pick a game\n\n- id: boardgame-played\n  name: Record a play\n  type: form\n  control: button\n  source: plays\n  mode: create\n  buttonLabel: Played\n  values:\n    game_id: {context: gameId}\n    date: {preset: today}\n\n- id: boardgame-available\n  name: Available games\n  type: counter\n  source: games\n  filters:\n    - field: available\n      operator: eq\n      value: true\n\n- id: boardgame-four-player\n  name: Games for four\n  type: filter\n  source: games\n  display: title\n  filters:\n    - field: available\n      operator: eq\n      value: true\n    - field: min_players\n      operator: lte\n      value: 4\n    - field: max_players\n      operator: gte\n      value: 4\n";

const theme = 'fabric/themes/boardgames/';
const write = async (root, relative, value) => {
  const file = path.join(root, relative);
  await mkdir(path.dirname(file), {recursive: true});
  await writeFile(file, value);
};
const bytes = (root, relative) => readFile(path.join(root, relative));

async function fixture(t) {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'knott-theme-cleanup-'));
  t.after(() => rm(temporary, {recursive: true, force: true}));
  const root = path.join(temporary, 'site'); await mkdir(root);
  const protectedPaths = ['index.html', 'README.md', 'knott.yaml', 'data/strings/games.yaml', 'data/schemas/games.yaml',
    'fabric/weaves/saved.yaml', theme + 'settings.js', theme + 'app.js'];
  for (const name of protectedPaths) await write(root, name, 'My existing content: ' + name + '\n');
  await write(root, 'package.json', JSON.stringify({name: 'my-own-boardgame-fork', type: 'module'}));
  await write(root, 'knott/publish.mjs', '// Publisher marker\n');
  await write(root, theme + 'release.json', JSON.stringify({name: 'boardgames', version: '01.4'}));
  for (const name of ['index.html', 'knot.html', 'style.css', 'boot.js', 'assets/app.js']) await write(root, theme + name, 'New theme file: ' + name + '\n');
  for (const move of relocations) await write(root, move.to, 'New destination: ' + move.to + '\n');
  await write(root, theme + 'fields.js', oldFields);
  await write(root, theme + 'recipes.yaml', oldRecipes);
  const preserved = new Map(await Promise.all(protectedPaths.map(async name => [name, await bytes(root, name)])));
  return {root, temporary, preserved};
}

async function assertOldFilesRemain(root) {
  assert.equal((await bytes(root, theme + 'fields.js')).toString(), oldFields);
  assert.equal((await bytes(root, theme + 'recipes.yaml')).toString(), oldRecipes);
}

test('cleanup previews by default, removes only original files, preserves authored data and is repeatable', async t => {
  const {root, preserved} = await fixture(t);
  const preview = await migrateBoardgames({root});
  assert.equal(preview.ok, true); assert.equal(preview.dryRun, true);
  assert.deepEqual(preview.candidates, [theme + 'fields.js', theme + 'recipes.yaml']);
  assert.deepEqual(preview.removed, []); await assertOldFilesRemain(root);
  const applied = await migrateBoardgames({root, apply: true});
  assert.equal(applied.ok, true); assert.deepEqual(applied.removed, preview.candidates);
  for (const name of applied.removed) await assert.rejects(access(path.join(root, name)), {code: 'ENOENT'});
  for (const move of relocations) await access(path.join(root, move.to));
  for (const [name, original] of preserved) assert.deepEqual(await bytes(root, name), original, name);
  const repeated = await migrateBoardgames({root, apply: true});
  assert.equal(repeated.ok, true); assert.deepEqual(repeated.candidates, []); assert.deepEqual(repeated.removed, []);
});

test('one modified old file prevents every deletion and its contents are never printed', async t => {
  const {root} = await fixture(t), custom = oldFields + '\n// private local edit\n';
  await write(root, theme + 'fields.js', custom);
  const result = await migrateBoardgames({root, apply: true});
  assert.equal(result.ok, false); assert.deepEqual(result.removed, []);
  assert.equal((await bytes(root, theme + 'fields.js')).toString(), custom);
  assert.equal((await bytes(root, theme + 'recipes.yaml')).toString(), oldRecipes);
  assert.ok(result.issues.some(issue => issue.path === theme + 'fields.js' && /Modified/.test(issue.reason)));
  assert.doesNotMatch(JSON.stringify(result), /private local edit/);
});

test('missing or empty destination files block cleanup before any old file is removed', async t => {
  for (const empty of [false, true]) {
    const {root} = await fixture(t), target = theme + 'docs/WALKTHROUGH.md';
    if (empty) await write(root, target, ''); else await rm(path.join(root, target));
    const result = await migrateBoardgames({root, apply: true});
    assert.equal(result.ok, false); assert.deepEqual(result.removed, []);
    assert.ok(result.issues.some(issue => issue.path === target));
    await assertOldFilesRemain(root);
  }
});

test('symlinked old files and destination folders are rejected without following them outside the project', async t => {
  for (const kind of ['old-file', 'destination-folder', 'theme-folder']) {
    const {root, temporary} = await fixture(t), outside = path.join(temporary, 'outside');
    await mkdir(outside);
    const sentinel = path.join(outside, 'sentinel'); await writeFile(sentinel, 'Untouched outside content');
    let target, link;
    if (kind === 'old-file') { target = sentinel; link = path.join(root, theme, 'icons.js'); }
    if (kind === 'destination-folder') {
      target = outside; link = path.join(root, theme, 'assets'); await rm(link, {recursive: true});
    }
    if (kind === 'theme-folder') {
      target = outside; link = path.resolve(root, theme); await rm(link, {recursive: true});
    }
    await symlink(target, link, kind === 'old-file' ? 'file' : 'dir');
    const result = await migrateBoardgames({root, apply: true});
    assert.equal(result.ok, false); assert.deepEqual(result.removed, []);
    assert.ok(result.issues.some(issue => /Symbolic links/.test(issue.reason)));
    assert.equal(await readFile(sentinel, 'utf8'), 'Untouched outside content');
    if (kind !== 'theme-folder') await assertOldFilesRemain(root);
  }
});

test('the cleanup validates its project and installed release and rejects a symlinked project root', async t => {
  for (const invalid of ['manifest', 'package', 'release', 'root-link']) {
    const {root, temporary} = await fixture(t);
    let chosen = root;
    if (invalid === 'manifest') await rm(path.join(root, 'knott.yaml'));
    if (invalid === 'package') await write(root, 'package.json', '{}');
    if (invalid === 'release') await write(root, theme + 'release.json', JSON.stringify({name: 'boardgames', version: '01.3'}));
    if (invalid === 'root-link') { chosen = path.join(temporary, 'linked-site'); await symlink(root, chosen, 'dir'); }
    const result = await migrateBoardgames({root: chosen, apply: true});
    assert.equal(result.ok, false); assert.deepEqual(result.removed, []);
    await assertOldFilesRemain(root);
  }
});

test('CLI dry-run and apply use the installed project and leave an unrelated working directory alone', async t => {
  const {root, temporary} = await fixture(t);
  const script = 'knott/migrations/boardgames-01.4.mjs';
  await write(root, script, await readFile(fileURLToPath(new URL('../migrations/boardgames-01.4.mjs', import.meta.url))));
  const run = promisify(execFile), executable = path.join(root, script);
  const preview = await run(process.execPath, [executable], {cwd: temporary});
  assert.match(preview.stdout, /Would remove 2 unchanged 01\.3 files/);
  await assertOldFilesRemain(root);
  const applied = await run(process.execPath, [executable, '--apply'], {cwd: temporary});
  assert.match(applied.stdout, /Removed 2 unchanged 01\.3 files/);
  const repeat = await run(process.execPath, [executable], {cwd: temporary});
  assert.match(repeat.stdout, /already clean/);
  await assert.rejects(run(process.execPath, [executable, '--force'], {cwd: temporary}), error => {
    assert.equal(error.code, 1); assert.match(error.stderr, /Usage:/); return true;
  });
});

test('CLI runs through an aliased parent path, including when Node preserves the entry path', async t => {
  for (const flags of [[], ['--preserve-symlinks-main']]) {
    const {root, temporary, preserved} = await fixture(t);
    const script = 'knott/migrations/boardgames-01.4.mjs';
    await write(root, script, await readFile(new URL('../migrations/boardgames-01.4.mjs', import.meta.url)));
    const alias = path.join(temporary, 'parent alias');
    await symlink(temporary, alias, 'dir');
    const executable = path.join(alias, 'site', script), run = promisify(execFile);
    const preview = await run(process.execPath, [...flags, executable], {cwd: temporary});
    assert.match(preview.stdout, /Would remove 2 unchanged 01\.3 files/);
    assert.equal(preview.stderr, '');
    await assertOldFilesRemain(root);
    const applied = await run(process.execPath, [...flags, executable, '--apply'], {cwd: temporary});
    assert.match(applied.stdout, /Removed 2 unchanged 01\.3 files/);
    assert.equal(applied.stderr, '');
    for (const [name, original] of preserved) assert.deepEqual(await bytes(root, name), original);
    const repeated = await run(process.execPath, [...flags, executable], {cwd: temporary});
    assert.match(repeated.stdout, /already clean/);
  }
});

test('importing the installed migration does not run its CLI or apply cleanup', async t => {
  const {root, temporary} = await fixture(t);
  const script = 'knott/migrations/boardgames-01.4.mjs';
  await write(root, script, await readFile(new URL('../migrations/boardgames-01.4.mjs', import.meta.url)));
  const alias = path.join(temporary, 'import alias');
  await symlink(temporary, alias, 'dir');
  const moduleURL = pathToFileURL(path.join(alias, 'site', script));
  const importer = path.join(temporary, 'importer.mjs');
  await writeFile(importer, `import ${JSON.stringify(moduleURL.href)};\nconsole.log('Import only');\n`);
  // Even --apply in the importing process must not start the migration command.
  const result = await promisify(execFile)(process.execPath, [importer, '--apply'], {cwd: temporary});
  assert.equal(result.stdout, 'Import only\n');
  assert.equal(result.stderr, '');
  await assertOldFilesRemain(root);
});
