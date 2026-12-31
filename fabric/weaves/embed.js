// The publisher rebases this module's script src; its own imports stay stable.
import { createKnott } from '../../knott/core/knott.js?v=0.6.0-rc.5&patch=1.5.0-alpha.4';
import { mountWeaves } from './runtime.js?v=0.6.0-rc.5&patch=1.5.0-alpha.3';
import { pageKnotContext } from '../../knott/core/routes.js?v=1.1.0';
import { applyThemeChromeSettings } from '../../knott/core/theme-chrome.js?v=1.5.0-alpha.2';

import {createPageThreadRegistry,threadForPath} from '../../knott/core/saved-threads.js?v=1.5.0-alpha.2';

// Configurations and read-only weaves use published files. Input forms share a
// separate draft client, created only when a form needs it. Its default project
// root and storage key are the same ones used by Workbench.
const knott = createKnott({ storage: null });
const projectConfig = await knott.config();
applyThemeChromeSettings(document,projectConfig,projectConfig.fabric?.theme||'');
let drafts;
const writer = () => (drafts ??= createKnott());
const basePath = new URL('../../', import.meta.url).pathname;
if(document.querySelector?.('[data-knott-region]')) {
  const {mountRegions}=await import('../regions.js?v=1.5.0-alpha.2');
  try {await mountRegions(document,{knott,theme:document.querySelector('main[data-theme]')?.dataset.theme||undefined});} catch(error){const first=document.querySelector('[data-knott-region]');if(first){const status=document.createElement('p');status.setAttribute('role','status');status.textContent=`Could not load Region: ${error.message}`;first.append(status);}}
}
// Empty built regions need no project/schema requests or registry. A source
// preview may have added placements above, so inspect after expansion.
if(['[data-knott-weave]', '[data-knott-chain]', 'main[data-string][data-view][data-knott-thread]', '[data-knott-string]', '[data-knott-knot]', '[data-knott-page-collection]'].some(selector=>document.querySelectorAll(selector).length)) {
// A failed route lookup must not widen a contextual filter. Its own missing-value error remains visible.
const context = globalThis.location?.pathname ? await pageKnotContext(knott, globalThis.location.pathname, basePath).catch(() => ({})) : {};
const definition=threadForPath(projectConfig,globalThis.location?.pathname,basePath);
const threads = createPageThreadRegistry({knott,definition});
await mountWeaves(document, { knott, writer, context, basePath, threads });
if(definition&&document.querySelector?.('[data-knott-page-collection]')){
  const {mountPageThreadCollections}=await import('./page-thread.js?v=1.5.0-alpha.4');
  await mountPageThreadCollections(document,{knott,threads,definition,basePath});
}
if(document.querySelector?.('[data-knott-chain]')) {
  const {mountSavedChains}=await import('./chain-embed.js?v=1.5.0-alpha.4');
  await mountSavedChains(document,{knott,writer,basePath,threads});
}
if(document.querySelector?.('main[data-string][data-view][data-knott-thread]')) {
  const {mountConnectedCollections} = await import('../app.js?v=1.5.0-alpha.4');
  await mountConnectedCollections(document,{knott,threads,basePath});
}
if(document.querySelector?.('[data-knott-string], [data-knott-knot]')) {
  const {mountBindings} = await import('../bindings.js?v=1.5.0-alpha.2');
  await mountBindings(document,{knott,threads,context,basePath});
}
}
