// The publisher rebases this module's script src; its own imports stay stable.
import { createKnott } from '../../knott/core/knott.js?v=0.6.0-rc.5&patch=04.11';
import { mountWeaves } from './runtime.js?v=0.6.0-rc.5&patch=04.12.1';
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
await mountWeaves(document, { knott, writer, context, basePath });
