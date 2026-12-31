# Record events and Watchers — 1.5.0-alpha.4

The event lifecycle introduced in alpha.3 separates successful record mutations from reactive invalidations. Alpha.4 uses those events for explicitly enabled local Watchers. Existing subscriptions remain unchanged; they still notify mounted Threads, Aggregates and authoring views of changes, refreshes and other invalidations.

## Observe explicit record changes

```js
const stop = client.subscribeRecordEvents(event => {
  // Inspect only in a disposable development project.
  // Do not send personal records to a console, network or external service.
  renderLocalDiagnostic(event.type, event.changedFields);
});
// At teardown:
stop();
```

The repository client, its opt-in record adapter, and the direct device client expose the optional subscription. Adapter contract version 1 remains compatible; adapters without the optional method do not support record events. Events are prepared only if an observer is registered and delivered to current subscribers in the originating client session. They are not a persistent log, a cross-tab broadcast or an execution queue. They are not saved in the YAML, IndexedDB snapshot, backup, server replica or cache.

| Property | Meaning |
| --- | --- |
| version | Event envelope version (1) |
| eventId / operationId | Unique delivery identity and grouping identity for one write; not a durable idempotency receipt |
| index / size | Zero-based position and number of changes within the operation |
| string / id | Stable String and Knot identity |
| type | created, updated or removed |
| before / after | Detached record snapshots; null for an absent record |
| changedFields | Sorted top-level Field keys, excluding id; nested changes identify their containing Field |
| origin | source and optional origin identifier of the initiating operation |
| writeMode | staged (local repository draft), direct (committed device transaction) |
| revision | Committed device snapshot revision or null in repository mode |
| occurredAt | UTC device-clock timestamp assigned at delivery, not a user-entered observation time |

Origin sources are api, fabric, workbench and import (import suppresses delivery). Input Weaves supply their saved ID; Chain Actions supply chain/stage ID when available. Workbench marks ready, quick add, and removes identify the relevant operation. External custom code may supply `{provenance:{source:'api',origin:'example'}}` to add, update and remove; managed collection stageFile also accepts provenance and its existing expected source. These labels are not authenticated identities. Device provenance remains unchanged in storage; repository events add no stored provenance metadata.

## Transaction boundary

Events are prepared from the actual validated before/after values, then delivered after persistence. Repository events require successful durable browser staging, not Git publication. Device events require the successful revision-checked transaction; retries that fail do not deliver. Managed collection staging emits a grouped batch for created, updated and removed records, not one event per Field. Reordering records and no-op updates do not emit events. Each listener receives detached copies. Listener exceptions or rejected promises cannot invalidate a completed write. The callback is not awaited; do not use this interface as a guaranteed action runner.

No events on read, refresh, preview, unsaved editorial drafts, schema/manifest edits, String removal/creation, explicit imports, reset, external draft adoption, publication acknowledgement, snapshot synchronisation, seed or restore. The old reactive subscriptions still work. Changes introduced outside the record mutation API are not replayed. No event for a repository write that only survives in volatile memory. No universal interception of arbitrary user code or raw Git changes.

## Synthetic Vitals check

Open `/knott/tests/event-vitals.html`. Record a fictional observation, inspect one created event, correct the last sample, inspect the updated event and changedFields, refresh (no new event), remove a sample (removed event), and reload (records persist but the event view starts empty). Clear event view does not remove observations. Remove fictional test dataset only affects the dedicated alpha.3 database. Keep previous fixture databases intact. No personal information or live server is needed.

## Consequential Chains

A Watcher is the first stage of a Chain, not a standalone Weave or another workspace. In Advanced Loom, open Chains, choose New Chain, then Add Watcher. Choose the source String and Knot created/updated/removed. For updates, optionally choose one changed Field. An optional fixed condition tests the after record (or before record on removal); it does not compare the two snapshots. Conditions are evaluated for each event, not just when a condition changes from false to true. Use a changed Field and condition together for a meaningful transition. Choose an optional scalar output Field if a downstream stage needs its value. The existing typed connection selectors distinguish references by String. A Watcher has no inputs.

Add a saved Filtered list, Counter or create-button Input Action and connect the typed outputs. A consequential Chain has exactly one initiating Watcher, at most twenty stages, at least one Action, no interactive Input/Selection, Randomiser or page-local Thread. Constant Actions without connections are permitted; connected stages run in dependency order. Actions remain existing create operations; generic update, delete, loop and arbitrary code execution are not introduced. A missing or invalid output fails the run rather than defaulting to an unrelated value. The editor offers one fixed condition; more than one stored condition can be supplied as a list through reviewed YAML and is preserved in Loom. Conditions are ANDed.

| Output | Type and availability |
| --- | --- |
| id | Reference to source String; deletion ID is historical and may no longer be a valid write target |
| record | Source record, after for creation/update, before for removal |
| before | Source record on update/removal |
| after | Source record on creation/update |
| eventTime | Text, UTC ISO timestamp of the event |
| value | Optional typed scalar Field from record (including a String-scoped Reference) |

`changedFields`, origin, event and operation identity remain on the underlying event envelope; only the listed ports are exposed to Chain bindings in alpha.4. Fixed conditions accept existing validated comparisons, without context bindings.

### Test and enable

1. In Loom, Save Chain, switch the preview to Chain, select an existing sample Knot and choose Test event. The simulated event uses that sample as the applicable snapshot, and, for updates, simulates the configured changed Field. It does not reconstruct historical changes. It validates Actions without saving and never subscribes. A dependent Action referencing a hypothetical record created by an earlier Action may fail the test because no such record is actually persisted; do not treat a preview as a transaction rehearsal.
2. Place the saved Chain on a Fabric Page together with the relevant Input Weave(s) using the same runtime writer, or mount it in a standalone device application. The placed Chain presents Enable Watcher; it is disabled on initial mount. Confirm to enable. The definition is a snapshot for the session; stop and remount after editing its configuration. Read-only placements cannot enable it.
3. Perform an intentional recording in that active client. Each matching event executes one Chain run; existing data is not replayed. The view shows session outcomes, including the source ID, event type and count of completed Actions. A non-matching condition is skipped. An event outside the selected String/type/changed Field is ignored. Stop Watcher removes the subscription and discards pending work. Reload starts disabled. Existing records are unaffected.

Repository mode stages follow-up Knots in the originating browser's draft client; publication remains explicit and separate. Device mode commits through the same direct device client. A Watcher does not monitor Workbench in a separate tab, another adapter instance or external Git changes. There is no global Workbench activation switch. Standard page placements share the embed writer factory; custom themes must deliberately share one client. Boardgame Shelf's manual Chain connection is unchanged and does not accept consequential Chains. Use contextual Inputs rather than Watchers for expansion participation in a single play session.

### Execution limits and failure semantics

The runner owns one active session per client object and Chain ID. It serialises event processing, ignores duplicate event IDs during the session, holds at most 50 queued events, tracks at most 1,000 eligible event IDs, and retains the latest 20 outcomes in memory. Reaching either limit pauses rather than evicting deduplication history. Discarded pending work is counted. The original write is already committed; each Action is an independent validated write, not a multi-record transaction. Failed Actions pause the runner; outcomes report how many previous Actions completed. No automatic retry, no automatic rollback, no durable replay. Review and reconcile completed writes before enabling again. Stop prevents new Actions from starting; an Action already inside its persistence call may finish. The originating write is never rolled back by an observer.

Consequential Actions are tagged `source: fabric`, `origin: watcher:<chain-id>/<stage-id>`; the runner ignores all such events to prevent self-triggering and cross-Watcher recursion. Other reactive subscriptions still see resulting data. This label is provenance, not a security boundary. No cascading Watchers in this release. Device provenance remains stored using the existing contract; outcome receipts and duplicate-event history are not persisted or synchronised. Closing or reloading loses pending work and session outcomes. A Watcher is unsuitable for mandatory, safety-critical or guaranteed follow-up operations. Put essential associated values in the original recording or a single transaction instead.

### Trusted application API

```js
import {loadSavedChains} from './fabric/weaves/chain.js?v=1.5.0-alpha.4';
import {startWatcherSession, testWatcherChain} from './fabric/weaves/watcher.js?v=1.5.0-alpha.4';
const chain = (await loadSavedChains(client)).find(c => c.id === 'sample-review');
// Explicitly authorised local activation. The same client reads, writes and emits events.
const session = await startWatcherSession({knott: client, chain, onChange: renderOutcome});
// In the application's explicit Stop control:
session.stop();
await session.settled(); // in-flight work has settled; snapshot() is also available
```

`testWatcherChain({knott,chain,recordId})` performs a non-writing simulation. It returns a tested, skipped or failed outcome with a completed/validated Action count. The manual saved-Chain session API rejects Watcher Chains; use the explicit Watcher API or a placed Chain. Session teardown belongs to the caller; do not start a new session on every render. No server execution, time scheduling, multi-device monitoring or automatic activation on sync. The server in 1.4 remains a snapshot replica.

### Fictional Vitals acceptance

Open `/knott/tests/watcher-vitals.html`. This fixture uses an independent alpha.4 dataset and includes observations, a review-entry String, contextual recording and a placed Watcher. The numeric condition (sample value at least 10) is entirely fictional, not a medical threshold. With the Watcher off, record a Single reading of 12: only the observation count increases. Enable the Watcher, record 4: no review entry (skipped). Record 12: one new observation, one review entry (completed). Stop, record 12 again: no further review. Reload: stored records remain but Watcher is disabled and outcomes empty. Enable again: old observations are not replayed. Stop and wait for processing to settle before removing the dedicated fictional dataset. No actual medical data or server required.
