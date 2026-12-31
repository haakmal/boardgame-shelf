/** Record-level persistence boundary. This does not own project assets,
 * authoring drafts, publishing, credentials, or adapter selection. */
export const recordAdapterContract = Object.freeze({
  version: 1,
  methods: Object.freeze(['config','schema','get','relations','refresh','add','update','remove','subscribe','status']),
  writeModes: Object.freeze({repository:'staged',device:'direct',server:'direct'})
});

/** Structural check only; semantic conformance requires adapter tests.
 * No I/O or automatic migration is performed here. */
export function assertRecordAdapter(adapter) {
  if (!adapter || typeof adapter !== 'object' || adapter.contractVersion !== recordAdapterContract.version ||
      !Object.hasOwn(recordAdapterContract.writeModes, adapter.kind) ||
      adapter.writeMode !== recordAdapterContract.writeModes[adapter.kind]) {
    throw new TypeError('Unsupported record adapter contract or write mode.');
  }
  for (const method of recordAdapterContract.methods) {
    if (typeof adapter[method] !== 'function') throw new TypeError(`Record adapter requires ${method}().`);
  }
  return adapter;
}

/** Bridge to the current Knott client. Writes retain the existing draft
 * semantics, validation, notifications and errors. This is not a new store.
 * Opt-in for development/tests; the production client is unchanged. */
export function createRepositoryRecordAdapter(client) {
  const adapter = {contractVersion:recordAdapterContract.version,kind:'repository',writeMode:'staged'};
  for (const method of recordAdapterContract.methods) {
    if (typeof client?.[method] !== 'function') throw new TypeError(`Repository client requires ${method}().`);
    adapter[method] = client[method].bind(client);
  }
  if(typeof client.subscribeRecordEvents==='function')adapter.subscribeRecordEvents=client.subscribeRecordEvents.bind(client);
  return Object.freeze(assertRecordAdapter(adapter));
}
