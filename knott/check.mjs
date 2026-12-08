#!/usr/bin/env node
// Check Knott against isolated sample data, never the site's collection.
import { cp, mkdtemp, readdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { publish } from './publish.mjs';
import { copyProjectFixture } from './tests/project-fixture.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const tests = (await readdir(path.join(root, 'knott/tests')))
  .filter(name => name.endsWith('.test.js'))
  .sort()
  .map(name => path.join(root, 'knott/tests', name));
const result = spawnSync(process.execPath, ['--test', ...tests], { stdio: 'inherit', cwd: root });
if (result.error) throw result.error;
if (result.status !== 0) {
  process.exitCode = result.status || 1;
} else {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'knott-check-'));
  try {
    await copyProjectFixture(temporary);
    for (const entry of ['docs', 'README.md', 'CONTRIBUTING.md', 'THIRD_PARTY_NOTICES.md', 'CHANGELOG.md', 'LICENSE']) {
      await cp(path.join(root, entry), path.join(temporary, entry), { recursive: true });
    }
    const build = await publish({ root: temporary, baseURL: 'https://example.test/fork-check/' });
    console.log(`Checked a project-prefix build: ${build.pages} pages, ${build.knots} knots. Site data and dist were not changed.`);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
