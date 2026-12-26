// The publisher rebases this module's script src; its own imports stay stable.
import { createKnott } from '../../knott/core/knott.js?v=0.6.0-rc.5&patch=04.16';
import { mountWeaves, createThreadRegistry } from './runtime.js?v=0.6.0-rc.5&patch=04.15';
import { pageKnotContext } from '../../knott/core/routes.js?v=04.5';
import { applyThemeChromeSettings } from '../../knott/core/theme-chrome.js?v=04.14.3';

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
  const {mountRegions}=await import('../regions.js?v=04.20.5');
  try {await mountRegions(document,{knott,theme:document.querySelector('main[data-theme]')?.dataset.theme||undefined});} catch(error){const first=document.querySelector('[data-knott-region]');if(first){const status=document.createElement('p');status.setAttribute('role','status');status.textContent=`Could not load Region: ${error.message}`;first.append(status);}}
}
// Empty built regions need no project/schema requests or registry. A source
// preview may have added placements above, so inspect after expansion.
if(['[data-knott-weave]', '[data-knott-chain]', 'main[data-string][data-view][data-knott-thread]', '[data-knott-string]', '[data-knott-knot]'].some(selector=>document.querySelectorAll(selector).length)) {
// A failed route lookup must not widen a contextual filter. Its own missing-value error remains visible.
const context = globalThis.location?.pathname ? await pageKnotContext(knott, globalThis.location.pathname, basePath).catch(() => ({})) : {};
const threads = createThreadRegistry({knott});
await mountWeaves(document, { knott, writer, context, basePath, threads });
if(document.querySelector?.('[data-knott-chain]')) {
  const {mountSavedChains}=await import('./chain-embed.js?v=04.20.7');
  await mountSavedChains(document,{knott,writer,basePath,threads});
}
if(document.querySelector?.('main[data-string][data-view][data-knott-thread]')) {
  const {mountConnectedCollections} = await import('../app.js?v=04.14.1');
  await mountConnectedCollections(document,{knott,threads,basePath});
}
if(document.querySelector?.('[data-knott-string], [data-knott-knot]')) {
  const {mountBindings} = await import('../bindings.js?v=04.20.5');
  await mountBindings(document,{knott,threads,context,basePath});
}
}
