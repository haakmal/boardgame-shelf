#!/usr/bin/env node
// A checked installer for this maintenance package. No content migrations.
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = path.dirname(fileURLToPath(import.meta.url));
const allowed = new Set([
  "fabric/themes/boardgames/README.md",
  "fabric/themes/boardgames/app.js",
  "fabric/themes/boardgames/assets/app.js",
  "fabric/themes/boardgames/assets/appearance.js",
  "fabric/themes/boardgames/assets/icons.js",
  "fabric/themes/boardgames/assets/layout.js",
  "fabric/themes/boardgames/assets/model.js",
  "fabric/themes/boardgames/boot.js",
  "fabric/themes/boardgames/docs/CHANGELOG.md",
  "fabric/themes/boardgames/docs/WALKTHROUGH.md",
  "fabric/themes/boardgames/examples/home.html",
  "fabric/themes/boardgames/examples/project/CHANGELOG.md",
  "fabric/themes/boardgames/index.html",
  "fabric/themes/boardgames/knot.html",
  "fabric/themes/boardgames/release.json",
  "fabric/themes/boardgames/style.css",
  "knott/tests/boardgames-app.test.js",
  "knott/tests/boardgames-boot.test.js",
  "knott/tests/boardgames-publish.test.js"
]);
const digest = value => createHash('sha256').update(value).digest('hex');
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const regular = value => value && typeof value === 'object' && !Array.isArray(value);
const message = error => error.code ? `${error.message} (${error.code})` : error.message;

function safePath(value) {
  if (typeof value !== 'string' || !value || value.includes('\\') || value.includes('\0') || path.posix.isAbsolute(value) || path.win32.isAbsolute(value) || value.split('/').some(part => !part || part === '.' || part === '..' || part === '.git')) {
    throw new Error(`Unsafe update path: ${String(value)}.`);
  }
  return value;
}

/** Inspect every existing ancestor. Missing descendants are permitted for additions. */
async function inspect(root, relative, { optional = false, directory = false } = {}) {
  const parts = safePath(relative).split('/');
  let location = root, stat;
  for (let index = 0; index < parts.length; index++) {
    location = path.join(location, parts[index]);
    try { stat = await fs.lstat(location); }
    catch (error) {
      if (optional && error.code === 'ENOENT') return null;
      throw new Error(`${relative}: ${error.code === 'ENOENT' ? 'missing required file or directory' : 'could not inspect path'}.`);
    }
    if (stat.isSymbolicLink()) throw new Error(`${relative}: symbolic links are not supported.`);
    const needsDirectory = index < parts.length - 1 || directory;
    if (needsDirectory ? !stat.isDirectory() : !stat.isFile()) throw new Error(`${relative}: expected a regular ${needsDirectory ? 'directory' : 'file'}.`);
  }
  return { location, stat };
}

async function read(root, relative, optional = false) {
  const entry = await inspect(root, relative, { optional });
  if (!entry) return null;
  const handle = await fs.open(entry.location, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.dev !== entry.stat.dev || stat.ino !== entry.stat.ino) throw new Error(`${relative}: file changed while being inspected.`);
    const bytes = await handle.readFile();
    return { bytes, hash: digest(bytes), mode: stat.mode & 0o7777 };
  } finally { await handle.close(); }
}

async function directoryRoot(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} is required.`);
  // Resolve a supplied directory alias once, then reject links within that root.
  const root = await fs.realpath(path.resolve(value));
  if (!(await fs.lstat(root)).isDirectory()) throw new Error(`${label} must be a directory.`);
  return root;
}

function validateManifest(manifest) {
  if (!regular(manifest) || manifest.format !== 1) throw new Error('Expected update.json with format 1.');
  if (!Object.hasOwn(manifest, 'dataMigration') || manifest.dataMigration !== null) throw new Error('This installer only supports updates without a data migration. Follow the migration instructions supplied with the release.');
  if (typeof manifest.id !== 'string' || !/^[A-Za-z0-9._-]{1,100}$/.test(manifest.id) || typeof manifest.description !== 'string') throw new Error('The update needs an id and description.');
  if (!Array.isArray(manifest.files) || !manifest.files.length) throw new Error('The update has no file manifest.');
  const paths = new Set();
  for (const file of manifest.files) {
    if (!regular(file)) throw new Error('Every update file needs a path and hashes.');
    safePath(file.path);
    if (paths.has(file.path)) throw new Error(`Duplicate update path: ${file.path}.`);
    if (!(file.before === null || hash(file.before)) || !hash(file.after)) throw new Error(`${file.path}: expected SHA-256 before/after hashes (or null before an addition).`);
    paths.add(file.path);
  }
  for (const file of paths) {
    if ([...paths].some(other => other !== file && other.startsWith(`${file}/`))) throw new Error(`Ancestor collision in update paths: ${file}.`);
  }
  for (const file of paths) if (!allowed.has(file)) throw new Error(`${file}: this maintenance package is not allowed to change that path.`);
  for (const file of allowed) if (!paths.has(file)) throw new Error(`${file}: missing from this maintenance package's manifest.`);
}

async function payloadFiles(root, relative = 'files') {
  await inspect(root, relative, { directory: true });
  const result = [];
  for (const name of await fs.readdir(path.join(root, relative))) {
    const child = `${relative}/${name}`, stat = await fs.lstat(path.join(root, child));
    if (stat.isSymbolicLink()) throw new Error(`${child}: symbolic links are not supported.`);
    if (stat.isDirectory()) result.push(...await payloadFiles(root, child));
    else if (stat.isFile()) result.push(child.slice('files/'.length));
    else throw new Error(`${child}: expected a regular payload file or directory.`);
  }
  return result;
}

const same = (a, b) => a === null ? b === null : b !== null && a.hash === b.hash && a.mode === b.mode;

async function recheck(root, plan) {
  for (const file of plan) {
    if (!same(file.original, await read(root, file.path, true))) throw new Error(`${file.path}: changed after review; update stopped.`);
  }
}

async function ensureParents(root, relative, created) {
  const parts = relative.split('/').slice(0, -1);
  for (let index = 1; index <= parts.length; index++) {
    const parent = parts.slice(0, index).join('/');
    if (await inspect(root, parent, { optional: true, directory: true })) continue;
    try { await fs.mkdir(path.join(root, parent)); created.push(parent); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    await inspect(root, parent, { directory: true });
  }
}

async function stage(root, relative, bytes, mode, temporary) {
  await inspect(root, path.posix.dirname(relative), { directory: true });
  const name = `${path.posix.dirname(relative)}/.knott-update-${randomUUID()}.tmp`;
  const handle = await fs.open(path.join(root, name), 'wx', mode);
  temporary.add(name);
  try { await handle.writeFile(bytes); await handle.chmod(mode); await handle.sync(); }
  finally { await handle.close(); }
  return name;
}

/** Exported for isolated checks; the CLI always uses its own sibling payload. */
export async function updateProject({ root, apply = false, bundleRoot = packageRoot } = {}) {
  const report = { ok: false, dryRun: !apply, id: '', description: '', ready: [], additions: [], skipped: [], applied: [], restored: [], issues: [] };
  const temporary = new Set(), created = [], written = [];
  let destination;
  try {
    destination = await directoryRoot(root, '--root');
    const bundle = await directoryRoot(bundleRoot, 'Update directory');
    for (const marker of ['knott.yaml', 'package.json', 'knott/index.html']) await read(destination, marker);
    const installed = await read(destination, 'knott/version.json', true);
    if (!installed || JSON.parse(installed.bytes.toString('utf8')).version !== '04.9.2') throw new Error('Install Knott 04.9.2 before applying Boardgames 01.8.');
    const manifest = JSON.parse((await read(bundle, 'update.json')).bytes.toString('utf8'));
    validateManifest(manifest);
    report.id = manifest.id; report.description = manifest.description;
    const payload = new Set(await payloadFiles(bundle));
    for (const item of payload) if (!allowed.has(item)) throw new Error(`${item}: unexpected file in update payload.`);
    const plan = [];
    for (const file of manifest.files) {
      try {
        const content = await read(bundle, `files/${file.path}`);
        if (content.hash !== file.after) throw new Error(`${file.path}: payload hash does not match update.json.`);
        const original = await read(destination, file.path, true);
        if (original?.hash === file.after) { report.skipped.push(file.path); plan.push({ ...file, original, content, skip: true }); }
        else if ((original?.hash ?? null) === file.before) {
          report.ready.push(file.path);
          if (original === null) report.additions.push(file.path);
          plan.push({ ...file, original, content, skip: false });
        }
        else throw new Error(`${file.path}: ${original === null ? 'expected original file is missing' : file.before === null ? 'an existing file conflicts with this addition' : 'locally modified or from a different version'}; kept unchanged.`);
      } catch (error) { report.issues.push(message(error)); }
    }
    if (report.issues.length) return report;
    if (!apply || !report.ready.length) { report.ok = true; return report; }
    await recheck(destination, plan);
    // Stage complete files first. Only then start replacing installed files.
    for (const file of plan.filter(item => !item.skip)) {
      await ensureParents(destination, file.path, created);
      file.temporary = await stage(destination, file.path, file.content.bytes, file.original?.mode ?? 0o644, temporary);
    }
    await recheck(destination, plan);
    for (const file of plan.filter(item => !item.skip)) {
      await recheck(destination, [file]);
      await inspect(destination, file.temporary);
      await fs.rename(path.join(destination, file.temporary), path.join(destination, file.path));
      temporary.delete(file.temporary);
      written.push(file); report.applied.push(file.path);
    }
    report.ok = true;
  } catch (error) {
    report.issues.push(message(error));
    // Restore only files still matching our own write. Preserve intervening edits.
    for (const file of written.reverse()) {
      try {
        const expected = { hash: file.after, mode: file.original?.mode ?? 0o644 };
        if (!same(expected, await read(destination, file.path, true))) throw new Error('changed again; restore manually');
        if (file.original === null) await fs.unlink(path.join(destination, file.path));
        else {
          const rollback = await stage(destination, file.path, file.original.bytes, file.original.mode, temporary);
          if (!same(expected, await read(destination, file.path, true))) throw new Error('changed again; restore manually');
          await fs.rename(path.join(destination, rollback), path.join(destination, file.path));
          temporary.delete(rollback);
        }
        report.restored.push(file.path);
      } catch (failure) { report.issues.push(`${file.path}: could not roll back — ${message(failure)}.`); }
    }
  } finally {
    for (const name of temporary) {
      try { if (await inspect(destination, name, { optional: true })) await fs.unlink(path.join(destination, name)); }
      catch (error) { report.ok = false; report.issues.push(`${name}: could not remove staging file — ${message(error)}.`); }
    }
    if (!report.ok) for (const name of created.reverse()) {
      try { if (await inspect(destination, name, { optional: true, directory: true })) await fs.rmdir(path.join(destination, name)); }
      catch (error) { if (error.code !== 'ENOTEMPTY') report.issues.push(`${name}: could not remove empty staging directory — ${message(error)}.`); }
    }
  }
  return report;
}

const usage = 'Usage: node update.mjs --root /path/to/site [--apply]\n\nWithout --apply, checks the complete package and previews changes.\nUse --help to show this message. No data migrations are supported.';

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') { console.log(usage); return; }
  let root, apply = false;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--root' && root === undefined && args[index + 1] && !args[index + 1].startsWith('--')) root = args[++index];
    else if (arg === '--apply' && !apply) apply = true;
    else throw new Error(`Unknown, repeated or incomplete option: ${arg}.\n${usage}`);
  }
  if (!root) throw new Error(`--root is required; the current directory is never selected automatically.\n${usage}`);
  const result = await updateProject({ root, apply });
  if (!result.ok) {
    console.error(result.applied.length ? 'Update did not finish.' : 'No update was applied.');
    for (const issue of result.issues) console.error(`- ${issue}`);
    if (result.restored.length) console.error(`Restored ${result.restored.length} previously replaced files.`);
    process.exitCode = 1; return;
  }
  if (!result.ready.length) { console.log(`${result.id}: already installed; no files changed.`); return; }
  if (result.dryRun) {
    console.log(`${result.id}: would update ${result.ready.length} files${result.skipped.length ? `; ${result.skipped.length} already installed` : ''}.`);
    for (const name of result.ready) console.log(`- ${result.additions.includes(name) ? 'add' : 'replace'} ${name}`);
    for (const name of result.skipped) console.log(`- already installed ${name}`);
    console.log('To apply, add --apply to the same command.');
  } else console.log(`${result.id}: applied ${result.applied.length} files${result.skipped.length ? `; ${result.skipped.length} already installed` : ''}.`);
}

async function directExecution() {
  if (!process.argv[1]) return false;
  try { return await fs.realpath(process.argv[1]) === await fs.realpath(fileURLToPath(import.meta.url)); }
  catch { return false; }
}

if (await directExecution()) main().catch(error => { console.error(message(error)); process.exitCode = 1; });
