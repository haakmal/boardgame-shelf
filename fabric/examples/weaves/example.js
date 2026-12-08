import { createKnott } from '../../../knott/core/knott.js';
import { knotHref } from '../../../knott/core/routes.js';
import { loadWeaves, mountWeaves } from '../../weaves/runtime.js';

// This page reads files only. The Loom preview uses the workbench's draft client.
const knott = createKnott({ storage: null });
const basePath = new URL('../../../', import.meta.url).pathname;
const status = document.getElementById('example-status');

try {
  const config = await knott.config();
  const weave = (await loadWeaves(knott)).find(item => item.type === 'randomiser');
  if (!weave) {
    status.textContent = 'Create and publish a randomiser in Loom to use this example.';
  } else {
    const schema = await knott.schema(weave.source);
    const records = await knott.get(weave.source);
    const primary = schema.presentation?.primary || schema.fields?.[0]?.name || 'id';
    document.getElementById('example-title').textContent = config.strings[weave.source]?.label || weave.source;
    const picker = document.getElementById('picker');
    picker.dataset.knottWeave = weave.id;
    picker.hidden = false;
    await mountWeaves(document, { knott, basePath });
    const list = document.getElementById('example-list');
    for (const record of records) {
      const item = document.createElement('li');
      const href = knotHref(config, weave.source, record, { basePath });
      const label = document.createElement(href ? 'a' : 'span');
      const value = record[primary] ?? record.id;
      label.textContent = Array.isArray(value) ? value.join(' · ') : String(value);
      if (href) label.href = href;
      item.append(label);
      list.append(item);
    }
    status.textContent = `${records.length} ${records.length === 1 ? 'entry' : 'entries'}`;
  }
} catch (error) {
  status.textContent = `Unable to load this example. ${error.message}`;
}
