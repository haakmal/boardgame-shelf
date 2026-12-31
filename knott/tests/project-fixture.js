import { cp } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const sourceRoot = fileURLToPath(new URL('../../', import.meta.url));
const runtimeEntries = [
  'knott/core', 'knott/vendor', 'knott/workbench', 'knott/brand',
  'knott/index.html', 'knott/version.json', 'knott/project.js', 'fabric/app.js', 'fabric/bindings.js', 'fabric/regions.js', 'fabric/style.css',
  'fabric/weaves/aggregate-view.js', 'fabric/weaves/page-thread.js', 'fabric/weaves/chain.js', 'fabric/weaves/watcher.js', 'fabric/weaves/watcher-view.js', 'fabric/weaves/chain-session.js', 'fabric/weaves/chain-view.js', 'fabric/weaves/chain-embed.js', 'fabric/weaves/chain.css', 'fabric/weaves/filter.js', 'fabric/weaves/runtime.js', 'fabric/weaves/input.js', 'fabric/weaves/input-config.js', 'fabric/weaves/embed.js',
  'fabric/weaves/style.css', 'fabric/weaves/README.md'
];

// Exercise the real runtime with test-owned pages and data. A site's homepage,
// themes, media and saved weave catalog are not inputs to Knott's own checks.
export async function copyProjectFixture(root) {
  for (const entry of runtimeEntries) {
    await cp(path.join(sourceRoot, entry), path.join(root, entry), { recursive: true });
  }
  await cp(path.join(sourceRoot, 'knott/tests/fixtures/project'), root, { recursive: true });
}
