#!/usr/bin/env node
// After extracting 01.4, remove only unchanged files relocated from theme 01.3.
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat, open, realpath, unlink} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const theme = 'fabric/themes/boardgames/';
const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
export const relocations = Object.freeze([
  ['appearance.js', 'assets/appearance.js', '3da8e3f4b116f909c4f567a06892912e965ece1a9c363b6e6f93d6ce34a9372c'],
  ['fields.js', 'assets/fields.js', '675d6f9f71dc0bc1ee0519b0cf740f378dd37c7230d7181c723cb0707ecc3fe4'],
  ['icons.js', 'assets/icons.js', '8bfffd457ac3a2fb42a45bfbb31e5efd44d90107aa6422f43960a7910d8dd284'],
  ['layout.js', 'assets/layout.js', 'ddc23e8fd8dcc9afba9ff9a56b531f3ff621e780886ba87b50305c793b66b936'],
  ['model.js', 'assets/model.js', '5722ab55d249f54c8cad1df9f5bb30f13c24d5316d17b5557e9d6c937db2d113'],
  ['home.html', 'examples/home.html', '58cbde58e9a332a81361b1a0f5bb00629154315f2c0a28599e0458e5c5cdb8c3'],
  ['recipes.yaml', 'examples/recipes.yaml', '4fe4e2de9b200bc2cdf9d518c9b125c0fe90fa2e2242448feaad971dbbf45876'],
  ['WALKTHROUGH.md', 'docs/WALKTHROUGH.md', '3e707dbb12276cf6816b436fcb146d64abd5272bc29b8b18670db7ac8a5250de'],
  ['CHANGELOG.md', 'docs/CHANGELOG.md', '5fae233d1ed8cfa8c4a6c73cd653352cba1f26f6ab4e7392b3b238c6bf4b16e9']
].map(([from, to, hash]) => Object.freeze({from: theme + from, to: theme + to, hash})));

/** Dry-run by default. All markers, destinations and old files pass before removal. */
export async function migrateBoardgames({root = projectRoot, apply = false} = {}) {
  const issues = [], candidates = [], removed = [];
  const problem = (file, reason) => {
    if (!issues.some(item => item.path === file && item.reason === reason)) issues.push({path: file, reason});
  };
  const result = () => ({ok: issues.length === 0, dryRun: !apply, candidates, removed, issues});
  let directory;
  try {
    const resolved = path.resolve(root), entry = await lstat(resolved);
    if (entry.isSymbolicLink() || !entry.isDirectory()) throw new Error('Not a regular project directory');
    directory = await realpath(resolved);
  } catch {
    problem('.', 'Use the project directory containing knott.yaml and package.json.');
    return result();
  }

  async function file(relative, {optional = false} = {}) {
    const parts = relative.split('/');
    if (path.isAbsolute(relative) || parts.some(part => !part || part === '.' || part === '..')) {
      problem(relative, 'The migration path must stay inside the project.'); return null;
    }
    let current = directory;
    for (let index = 0; index < parts.length; index++) {
      current = path.join(current, parts[index]);
      let entry;
      try { entry = await lstat(current); }
      catch (error) {
        if (optional && error.code === 'ENOENT') return null;
        problem(relative, error.code === 'ENOENT' ? 'Missing; extract the complete 01.4 update first.' : 'Could not inspect this path.');
        return null;
      }
      if (entry.isSymbolicLink()) {
        problem(parts.slice(0, index + 1).join('/'), 'Symbolic links are not followed. Use regular files and folders.'); return null;
      }
      if (index < parts.length - 1 ? !entry.isDirectory() : !entry.isFile()) {
        problem(parts.slice(0, index + 1).join('/'), 'Expected a regular ' + (index < parts.length - 1 ? 'folder.' : 'file.')); return null;
      }
      if (index === parts.length - 1 && !optional && entry.size === 0) {
        problem(relative, 'Empty; extract the complete 01.4 update first.'); return null;
      }
    }
    return current;
  }

  async function contents(relative, options) {
    const location = await file(relative, options);
    if (!location) return null;
    let handle;
    try {
      handle = await open(location, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
      return await handle.readFile();
    } catch {
      problem(relative, 'Could not read a regular file. No cleanup was applied.'); return null;
    } finally { await handle?.close(); }
  }

  await file('knott.yaml');
  await file('knott/publish.mjs');
  const packageSource = await contents('package.json');
  if (packageSource) {
    try {
      const metadata = JSON.parse(packageSource.toString());
      if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata) || metadata.type !== 'module') throw new Error();
    } catch { problem('package.json', 'Expected a Knott project package with type "module".'); }
  }
  const releaseSource = await contents(theme + 'release.json');
  if (releaseSource) {
    try {
      const release = JSON.parse(releaseSource.toString());
      if (release.name !== 'boardgames' || release.version !== '01.4') throw new Error();
    } catch { problem(theme + 'release.json', 'Expected Boardgames 01.4; extract that update before cleanup.'); }
  }
  // The root entry point remains so an already-cached 01.3 bootstrap still works.
  for (const name of ['index.html', 'knot.html', 'style.css', 'settings.js', 'boot.js', 'app.js', 'assets/app.js']) {
    await file(theme + name);
  }
  for (const move of relocations) {
    await file(move.to);
    const previous = await contents(move.from, {optional: true});
    if (previous === null) continue;
    if (createHash('sha256').update(previous).digest('hex') !== move.hash) {
      problem(move.from, 'Modified since 01.3; compare with ' + move.to + ', keep your changes, then remove the old copy yourself.');
    } else candidates.push(move.from);
  }
  if (issues.length || !apply) return result();
  for (const relative of candidates) {
    try { await unlink(path.join(directory, relative)); removed.push(relative); }
    catch { problem(relative, 'Could not remove this old file; cleanup stopped.'); break; }
  }
  return result();
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--apply') || args.length > 1) {
    console.error('Usage: node knott/migrations/boardgames-01.4.mjs [--apply]'); process.exitCode = 1; return;
  }
  const report = await migrateBoardgames({apply: args.includes('--apply')});
  if (!report.ok) {
    console.error(report.removed.length ? 'Cleanup stopped; removed ' + report.removed.length + ' old files.' : 'No files were removed.');
    for (const issue of report.issues) console.error('- ' + issue.path + ': ' + issue.reason);
    process.exitCode = 1; return;
  }
  if (!report.candidates.length) { console.log('The Boardgames theme folder is already clean.'); return; }
  console.log((report.dryRun ? 'Would remove ' : 'Removed ') + report.candidates.length + ' unchanged 01.3 files:');
  for (const name of report.candidates) console.log('- ' + name);
  if (report.dryRun) console.log('Apply: node knott/migrations/boardgames-01.4.mjs --apply');
}

async function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    // Node can resolve directory aliases before creating import.meta.url.
    // Compare actual files, so paths such as /var and /private/var agree.
    const [entry, current] = await Promise.all([
      realpath(process.argv[1]),
      realpath(fileURLToPath(import.meta.url))
    ]);
    return entry === current;
  } catch { return false; }
}

if (await isDirectExecution()) {
  main().catch(() => { console.error('Cleanup could not finish. Check file permissions and run the dry-run again.'); process.exitCode = 1; });
}
