// The publisher rebases this module's script src; its own imports stay stable.
import { createKnott } from '../../knott/core/knott.js?v=0.6.0-rc.5&patch=04.13.1';
import { mountWeaves, createThreadRegistry } from './runtime.js?v=0.6.0-rc.5&patch=04.13.1';
import { pageKnotContext } from '../../knott/core/routes.js?v=04.5';

// Configurations and read-only weaves use published files. Input forms share a
// separate draft client, created only when a form needs it. Its default project
// root and storage key are the same ones used by Workbench.
const knott = createKnott({ storage: null });
let drafts;
const writer = () => (drafts ??= createKnott());
const basePath = new URL('../../', import.meta.url).pathname;
// A failed route lookup must not widen a contextual filter. Its own missing-value error remains visible.
const context = globalThis.location?.pathname ? await pageKnotContext(knott, globalThis.location.pathname, basePath).catch(() => ({})) : {};
const threads = createThreadRegistry({knott});
await mountWeaves(document, { knott, writer, context, basePath, threads });
if(document.querySelector?.('main[data-string][data-view][data-knott-thread]')) {
  const {mountConnectedCollections} = await import('../app.js?v=0.6.0-rc.5&patch=04.12.2');
  await mountConnectedCollections(document,{knott,threads,basePath});
}
if(document.querySelector?.('[data-knott-string], [data-knott-knot]')) {
  const {mountBindings} = await import('../bindings.js?v=04.13.1');
  await mountBindings(document,{knott,threads,context,basePath});
}
