// The publisher rebases this module's script src; its own imports stay stable.
import { createKnott } from '../../knott/core/knott.js';
import { mountWeaves } from './runtime.js';

// Configurations and read-only weaves use published files. Input forms share a
// separate draft client, created only when a form needs it. Its default project
// root and storage key are the same ones used by Workbench.
const knott = createKnott({ storage: null });
let drafts;
const writer = () => (drafts ??= createKnott());
await mountWeaves(document, { knott, writer });
