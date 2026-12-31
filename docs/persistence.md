# Persistence architecture

Stable Knott 1.4.0. Repository-backed authoring continues unchanged. Standalone device applications explicitly initialize a device project; optional server replication never becomes a prerequisite for recording. There is no central service or account system. The Storage section in Settings describes the current repository authoring mode rather than offering an unsafe migration switch.

## Start a standalone device application

Author the configuration, schemas and saved Weave/Chain definitions in the repository. Supply them as static, non-sensitive application definitions. Keep personal records out of repository files, generated site output and the service worker cache. Use an explicit stable project key and a separate key for fictional demonstration data. Changing the web origin or project key changes the browser storage location. Do not change schemas of an existing device dataset without an explicit migration; 1.4 refuses incompatible definitions.

In an application module served through HTTPS or localhost:

```js
import {openDeviceProject} from './knott/core/device-project.js?v=1.4.0';
import {stringify} from './knott/core/yaml.js';
const project = await openDeviceProject({
  scope: document,
  projectKey: 'example-observations-v1',
  config: {strings:{samples:{label:'Samples', schema:'samples.schema.yaml', data:'samples.yaml'}}},
  schemas: {samples:{fields:[{name:'value',label:'Value',type:'number',required:true}]}},
  definitions: {'fabric/weaves/saved.yaml': stringify([
    {id:'record-sample',name:'Record sample',type:'form',source:'samples',fields:['value']},
    {id:'count-samples',name:'Observations',type:'aggregate',source:'samples',aggregate:{operation:'count'},chart:'value'}
  ])}
});
// Mount matching data-knott-weave sections and data-knott-chain sections in HTML.
// Include fabric/weaves/style.css in the application shell.
// Export: await project.exportBackup() returns JSON text. Download/store it securely.
// Optional same-origin server: await project.synchronise({token});
// Close the project when unmounting: project.close();
```

The entry point mounts saved Weaves and Chains with one device client and shared Thread registry; optional `threadDefinitions` supplies authored Thread baselines. It returns the client for record reads, backup and explicit synchronisation. It does not use the normal repository embed loader. Existing records are never imported implicitly; `records` is an optional explicit first-use seed. Definitions and application assets stay separate from data. Saved Thread definitions remain part of the application configuration and are not automatically included in the backup. Restore uses the existing separate-dataset helper and supplied Weave/Chain definitions. Use the offline-shell helper with an explicit versioned static asset list, an application-local worker and web manifest. The disposable portability and server pages use the same entry point and provide runnable examples. Server provisioning accepts an explicit matching seed snapshot or backup via `--seed`, and uses the same-origin protected API; see the server section below. Keep tokens out of source and storage. No automatic background sync, schema migration, device Workbench editor, or complete app reconstruction is provided.

A full Vitals starter with synthetic data, installation instructions and phone/GP-report acceptance tests is planned for the 1.5 cycle; it is not included in this release. Real medical data should wait until device export/restore and the intended protected deployment have been validated.


## Repository architecture audit (development background)

| Boundary | Existing implementation | Implication |
| --- | --- | --- |
| Read records and schemas | `knott/core/knott.js`: config, schema, get, refresh, relations | Preserve stable String/Knot IDs, typed values, reference resolution, independent copies and cache invalidation. |
| Create/update/remove | Same client: add, update, remove | Validation, field defaults, reference checks, expected-field conflict checks and notifications are already available. Writes stage whole YAML files; they are not durable server commits. |
| Draft persistence | Client snapshots, localStorage, serialized write queue, storage events, acknowledged-source receipts | Do not treat this as an IndexedDB record database. Preserve Git draft and deployment-lag semantics. |
| Fabric inputs and Chain actions | `fabric/weaves/input.js`, `fabric/weaves/chain.js` | Existing add/update calls are a natural record boundary. Input currently checks draft storage availability; success wording and retry behavior need to become mode-aware before direct saving. |
| Aggregates and Threads | `knott/core/aggregate.js`, `knott/core/threads.js`, `fabric/weaves/runtime.js` | Calculations consume records and schemas; subscriptions can trigger recomputation without knowing physical storage. Saved definitions still use readFile. |
| Workbench | `knott/workbench/workbench.js`, `knot-drafts.js`, selection and schema editors | Several ordinary edits, bulk operations and source editors use readFile/stageFile and expected YAML bytes. These are not portable record mutations yet. Do not replace them with individual writes that lose atomicity. |
| Fabric authoring | `fabric-pages.js`, Loom controllers and Settings | Definitions and placements remain project configuration, distinct from application records. |
| Git publication and updates | `core/github.js`, repository-session, publishing, update-installation, publisher | Keep explicit review, commit and checked updates in the repository workflow. Never auto-publish private device or server data. |

## Record adapter v1

`knott/core/record-adapter.js` defines an opt-in record interface. The existing repository bridge delegates to a supplied Knott client, with no additional writes, caching or state. It is exercised against the real client in tests; no production caller has been switched to it yet. `assertRecordAdapter` checks structure, not behavior or security.

| Method | Contract |
| --- | --- |
| config() | Read project definitions; the existing client may perform its legacy draft-path migration on first access. |
| schema(string) | Read the String's schema. |
| get(string, id?) | All records, or one record/null; detached copies. |
| relations(string, options?) | Resolve existing inverse relations. |
| refresh(string) | Refresh the effective record view and notify listeners. |
| add(string, data) | Validate and return created Knot; respect caller-supplied stable ID. |
| update(string, id, patch, {expected}?) | Validate, keep ID, return updated Knot; stale expected fields reject. |
| remove(string, id) | Reject referenced records; return true on success. |
| subscribe(string or '*', callback) | Notify after effective changes; return an unsubscribe function. |
| status() | Synchronous current storage status, including storageAvailable and warnings. Repository also exposes dirtyCount. Direct-mode status semantics will be extended with real implementation. |

Read/write methods are asynchronous except subscribe and status. Failed validation or conflict must not modify the stored record collection. The repository bridge retains existing behavior even when browser storage is unavailable; the caller must check status and must not claim durable saving. The adapter declares kind and writeMode: repository/staged, device/direct, server/direct. A direct adapter must confirm a completed local transaction or server acknowledgement before reporting success; offline queued writes will need an explicit separate receipt state. The device adapter now confirms completed IndexedDB transactions; server acknowledgements remain future work. Runtime code must not infer that staged equals published, or that an offline queue equals server-synced.

The following are explicitly outside the record interface: YAML source editing, multi-file schema/manifest changes, Git staging and publication, project asset reads, application setup, storage migration and credentials. Future checkpoints must define transaction boundaries for multi-record changes, preserve existing project configuration separately, and test compatibility of both authoring and runtime callers. A mode switch is a migration/backup decision, not an appearance setting.

## Roadmap and safeguards

- Alpha.2: device adapter using IndexedDB; project-scoped storage, transaction completion, schema validation, revision/conflict behavior and actual browser tests. Do not silently fall back to memory if persistence fails.
- Alpha.3: opt-in direct recording through existing Fabric Input Weaves and Chain Actions, plus sidecar provenance. Workbench raw YAML, draft and schema editing remain repository-specific. No identity system. Existing repository records need no metadata migration.
- Alpha.4: portable backup/restore, offline application shell and explicit data separation; no private records in generated public files. Test browser storage loss, interrupted transactions and restore validation.
- Alpha.5: optional self-hosted service implementing the same contract, protected by deployment-level access controls, no public unauthenticated API. Define revisions, idempotency, sync conflicts and deletion semantics before wiring. No centrally operated service.
- Stable: consolidate verified paths, documentation and UI review. Device and server options must not be shown as available before implemented. Basic and Advanced remain independent of persistence.

Vitals will use synthetic data until private persistence and export/restore are validated. Knott Lite remains deferred. The stable release does not migrate existing project data or change the repository publication workflow.

## Device record adapter

`knott/core/device-record-adapter.js` exports `openDeviceRecordAdapter({projectKey, config, schemas, records})`. Supply an explicit stable project key, the project manifest and all String schemas. Optional initial records are used only on first initialization; omitting them creates empty Strings. No repository data is imported automatically. The database is origin-scoped and named `knott:device:v1:<projectKey>`. The adapter deliberately refuses a changed schema or manifest until explicit migration exists. Never reuse a project key for a different dataset.

```js
const adapter = await openDeviceRecordAdapter({projectKey: 'demo', config, schemas});
await adapter.add('observations', {id: 'example', value: 42});
const rows = await adapter.get('observations');
adapter.close();
```

The example assumes a compatible observations schema. The stored project snapshot contains configuration, schemas, record arrays and a monotonically increasing revision. Validation occurs outside the IDB transaction; a readwrite transaction compares the current revision and replaces the snapshot atomically, retrying up to five attempts on contention. Expected-field checks prevent stale edits, including after a retry. References and inverse Relations use the existing validators; deletion checks all Strings. Successful writes resolve and notify subscribers only after transaction completion. Validation failure, conflict or transaction abort does not change stored records. No fallback to volatile storage. Changes in other connections are seen on the next read or explicit refresh, not automatically broadcast.

This bounded snapshot approach prioritises consistency for small manually recorded collections. It rewrites the project snapshot on a mutation, is not an indexed query engine, and has not been benchmarked for large collections. Storage is browser-origin-specific and can be cleared or evicted. Do not use it for real personal records until backup/restore and runtime integration are validated. No automatic migration or Git publication integration. Provenance, offline shell and optional sync are separate mechanisms described below.

### Testing

Run `node --test knott/tests/device-record-adapter.test.js knott/tests/record-adapter.test.js`. The device unit tests use an asynchronous transaction model, not native IndexedDB. For a native browser check, start `npm run dev` and open `/knott/tests/device-browser.html` on the same local development server. Click Run browser check. It uses a uniquely named fictional database and deletes it after closing its connections. No production records are touched. Native browser execution remains unverified in the development container.


## Device recording and provenance

Device-backed runtime callers must use the same explicit read/write client. Existing `mountWeave` and `mountWeaves` support direct Input saving through this client; `mountSavedChain` uses the same writer, and `openSavedChainSession` accepts explicit `mode: 'direct'`. Read-only and preview operations never persist. Repository clients still stage and optionally Push through their existing workflow. Direct device inputs say **Save** and **Saved on this device**; they have no Push action or Workbench draft link. A successful transaction notifies mounted Aggregates and Threads through the existing subscription interface. No automatic storage selection or repository import is introduced.

```js
import {openDeviceRecordAdapter} from './knott/core/device-record-adapter.js';
import {createDeviceApplicationClient} from './knott/core/device-application.js';
import {mountWeaves} from './fabric/weaves/runtime.js';
const adapter = await openDeviceRecordAdapter({projectKey, config, schemas});
const client = await createDeviceApplicationClient(adapter, {
  'fabric/weaves/saved.yaml': savedWeaveYAML,
  'fabric/weaves/chains.yaml': savedChainYAML
});
const dispose = await mountWeaves(document, {knott: client, writer: client});
// At teardown: dispose(); adapter.close();
```

The optional definition map accepts only the configured saved Weave file and the managed Chain file, as explicitly supplied text; it does not expose arbitrary repository reads. Use a single client instance for all connected components. The existing normal Git embed loader still uses the repository client. Workbench schema editing and publication remain repository-backed. Device backup, offline shell and sync are available independently; automatic cross-tab refresh is not implemented.

Provenance is a device-side snapshot array separate from record values. It is written in the same revision-checked transaction as the record. `adapter.provenance(string, id)` returns a detached entry or null. New records capture `createdAt`, `updatedAt`, `source`, `origin`, `lastSource`, `lastOrigin`, and `revision` (1 on first mutation). Timestamps use UTC ISO strings from the device clock; they are distinct from user-defined measurement dates. Updates preserve creation provenance and increment revision only for changed values. Existing alpha.2 or seeded records have no creation provenance; first edits retain unknown creation time/origin rather than inventing history. Removal removes the metadata alongside the record. No user identities, tamper-proof audit trail, medical interpretations or schema fields are introduced. Close older alpha tabs before using the stable release.

For explicitly authored device operations, `add(string,data,{provenance:{source:'api',origin:'example'}})` and `update(string,id,patch,{expected,provenance:{source:'import'}})` support sources `fabric`, `workbench`, `import`, `api`. Ordinary direct API calls default to `api`; Input Weaves automatically set `fabric` and their saved ID; Chain Actions set `fabric` and `chainId/stageId`. Workbench and import labels are supported for callers, but their UI entry points have not been wired to device storage. Repository records are unchanged. Provenance is not presently an Aggregate Field.

Run the focused tests with `node --test knott/tests/device-record-adapter.test.js knott/tests/input-weaves.test.js knott/tests/chains.test.js`. Start the development server and open `/knott/tests/device-recording.html` for a manual native IndexedDB recording test. Record fictional numeric samples in the existing Input form and Chain, verify the live count and provenance, reload, then remove the dedicated test database. The test database is separate from all existing data. Native browser execution remains unverified in the container; use synthetic values only until backup/restore and offline operation are validated.

## Device portability and offline shell

The portable format is a versioned JSON document, not a Git update or a database file. `exportDeviceBackup(adapter, {definitions})` reads a single committed snapshot containing project configuration, schemas, all records, snapshot revision and available provenance. Pass the explicit saved Weave and Chain YAML map if the backup must carry those definitions. It does not copy application code, theme assets, authentication credentials from browser sessions, unfinished Workbench drafts, or other browser databases. Any information in the supplied project configuration and records is included: do not put secrets in the manifest. Backups are **unencrypted** and may contain sensitive information. Keep an independent copy in protected storage. The format is limited to 16 MiB of UTF-8 JSON in this checkpoint.

```js
import {exportDeviceBackup, inspectDeviceBackup, restoreDeviceBackup} from './knott/core/device-backup.js';
const text = await exportDeviceBackup(adapter, {definitions});
const review = await inspectDeviceBackup(text);
// Present review.summary to the author and obtain an explicit destination.
const restored = await restoreDeviceBackup({text, projectKey: 'restored-project'});
// Save/use restored.definitions separately when constructing the application client.
const client = await createDeviceApplicationClient(restored.adapter, restored.definitions);
```

Inspection verifies envelope, provenance and supplied saved definitions; it is not a successful restore or a full record validation. Restoration validates the complete dataset with the existing schema, reference, relation and route validators before committing. It preserves record IDs, revisions and origin metadata; absent historical provenance remains absent. It creates a new explicitly identified project, never merges or replaces an existing initialized database (including an empty one). A source project key can be reused only on a browser where that dataset does not already exist. Concurrent restores contend for the same initial transaction; only one can succeed. The returned definition map is not written as files or automatically persisted in the database; the application must retain it alongside its shell or backup. No schema migration, server sync, automatic import, Git publication or native authoring storage selector is included.

### Offline application contract

`knott/core/offline-shell.js` supplies opt-in service worker helpers. A standalone app supplies a version and exact same-origin shell asset URLs, including its start URL, all module imports (including query strings), stylesheets and manifest icons. The worker fetches only these explicit shell assets for installation, without credentials; redirects and unsuccessful responses fail installation. Its cache name includes the complete application scope and release version. It handles only exact GET matches and never runtime-caches records, exports, API responses or arbitrary navigations. Unlisted requests use normal network behavior. Do not add sensitive or dynamic responses to the shell allowlist. A new version is installed separately and activates once existing pages release the old worker; cleanup is limited to that scope. Never share one cache version across different content releases. The worker does not implement automatic background sync, push, an account system or encrypted storage.

Device records are stored in IndexedDB, not Cache Storage. Removing the offline shell does not erase records; removing a browser dataset is a separate operation. Browser storage may still be cleared, evicted, inaccessible after an origin change, or lost with a device. Requesting persistent storage is optional, browser-dependent, and not a substitute for independent backups. Use a secure context (HTTPS or localhost); installation controls and home-screen availability vary by browser. No normal Workbench, Fabric or published theme service worker is registered automatically.

### Native acceptance test

Run `npm run dev` and open `http://localhost:8000/knott/tests/device-offline/` (trailing slash). Use fictional samples only. Save observations; export a backup; select the downloaded JSON and inspect its record/provenance counts; restore the separate test copy and confirm its reopened snapshot matches. A second restore must refuse to overwrite the existing copy. Prepare offline access and wait until the page reports the shell ready. Disconnect in browser developer tools (do not enable bypass service worker), reload normally, save another observation, and reload again to verify it persists. Reconnect; export a new backup. Try Add to Home Screen or Install where available. Cleanup removes only the two named fictional test databases and the scoped worker/cache, through separate actions. Close other copies of the test page first. This page is under knott/tests and is not published by the normal Knott publisher.

The automated tests use a simulated IndexedDB transaction model and Cache Storage/worker event model, plus the actual static JS/CSS dependency graph. Real browser installation, cache activation, offline reload and mobile home-screen installation remain local acceptance checks. Use synthetic data until the end-to-end workflow and backup recovery have been verified.

## Optional server synchronisation

The server is an optional replica of the device's record dataset, not a dependency of recording. `device-sync.js` connects an existing device adapter to a versioned snapshot transport. Existing Input Weaves, Chains, Aggregates and Threads keep reading and writing the device client. This release does not implement a direct server-only record adapter, automatic background synchronisation, per-record merge, or a migration switch. Repository workflows are unchanged.

### Contract and conflicts

The server stores one explicitly initialized project in SQLite (`node:sqlite`, Node 24 recommended). `GET /api/snapshot` returns `{version:1,serverId,revision,snapshot}`. `PUT /api/snapshot` supplies the same envelope with the expected server revision. The service validates the complete snapshot, matching project identity and immutable schemas, then performs an atomic conditional update. Stale revision/identity returns 409. The server revision is independent of the device mutation revision. Both request and response are bounded to 16 MiB; no partial writes. No schema migration or definition-file transfer. The local device stores its sync receipt (server identity, revision, content digest and optional pending push intent) atomically with its state. Receipts are not exported or sent to the server.

- First sync pairs identical data. A nonidentical local copy never silently replaces server records. An explicit adoption is permitted only into an unused, empty device (revision zero). Pair before recording.
- If only the device changed, push the snapshot using server compare-and-swap. Record the push intent locally before sending. An exact matching committed intent on retry acknowledges a lost response, even after further local edits.
- If only the server changed, validate and pull in a local compare-and-swap transaction. A local edit during the request prevents replacement. Notify local Weaves after commit.
- If both changed, stop and retain both datasets. No record-level merge or overwrite override. Export both copies before resolving manually. Changed server identity, backwards server revision or inconsistent content at a previously acknowledged revision also stops sync.
- Failure to reach the service does not affect local saving. Sync is explicit while the application is open. Browser/OS storage loss remains possible; keep independent backups. A disconnected device may have unsynchronised observations. Same-origin tabs do not automatically receive change events.

This whole-project snapshot protocol is intentionally conservative for small personal tools. It is not a high-frequency telemetry or multi-user collaboration system. No medical interpretation, identity or account system. A server is not an independent backup until synced; stop the service before copying its SQLite file to a protected backup location. Restoring an older server database may require a new pairing workflow (not automated here). Backups and DB files are not encrypted by Knott.

### API and protected deployment

`knott/server/storage.mjs` uses built-in Node HTTP and SQLite, binds only `127.0.0.1`, requires a random installation bearer token (`KNOTT_STORAGE_TOKEN`, 32–256 printable non-space characters), rejects unexpected hosts/origins, sends no-store responses and does not expose arbitrary files or CORS. This is installation access protection, not user management. Keep the database outside the repository, on a private filesystem with file mode 0600. Do not place the token in the source, public shell, URL or browser persistent storage. The transport accepts HTTPS or loopback HTTP; tokens are supplied in memory. For a non-demo deployment, the operator may specify `--origin https://private.example` (replace with the exact protected HTTPS origin); a separately configured trusted reverse proxy must preserve the original Host, terminate TLS, enforce access and forward only intended API paths to loopback. The API does not serve an application shell in normal mode. No reverse proxy is installed or tested by this release. Do not expose the demo to a LAN or internet. No cloud infrastructure or hosting fees required for local testing.

### Native acceptance

Start the fictional demonstration with a temporary DB outside the repo:

```bash
export KNOTT_STORAGE_TOKEN="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")"
TEST_DIR=$(mktemp -d)
printf 'Demo token: %s\n' "$KNOTT_STORAGE_TOKEN"
node knott/server/storage.mjs --demo --db "$TEST_DIR/samples.sqlite" --port 8787
```

Copy the displayed fictional-test installation token. Open `http://127.0.0.1:8787/knott/tests/device-server/`. Paste the token; select Synchronise to pair before saving. Record a fictional sample, then Synchronise. Open an independent browser profile or private window (same origin, independent IndexedDB); enter token and explicitly adopt server data into the unused device. Record on one, sync, then sync the other; the count should update. Stop server while page remains open; record and attempt sync (local save succeeds, sync fails). Restart the same DB with same token and sync. For conflict testing, pair both profiles to the same revision, record separately, then sync A followed by B: B must report a conflict without losing either copy. Export local backup before cleanup. Remove this test device in each profile and close tabs. Stop the service, then remove the specific temporary SQLite file and directory when no longer needed. Unset token. No actual health data. Native browser and protected HTTPS deployment remain to be verified separately; Node tests use real HTTP and SQLite, simulated IndexedDB.

## 1.5.0-alpha.1 — Applied contextual recording

See [Contextual Inputs](contextual-inputs.md). The same relationship-aware create Form runs against repository drafts or the direct device writer. A contextual selection is part of the new Knot's data; no consequential write occurs. A dedicated fictional Vitals test page uses the standalone device entry point and a separate test dataset. This does not change the stable snapshot/sync/backup contract, storage schema, service worker policy, or introduce real Vitals records. The test offline shell advances its version because its dependency bytes changed. Vitals deployment and recovery still require native acceptance. The next checkpoints extend nested Reference operations, then the common mutation event lifecycle and authored Watcher stages; background server automation remains deferred.

## 1.5.0-alpha.2

Nested and combined inverse Reference paths share one resolver across repository and device adapters. A collection-valued Chain create Action validates the list against current records before the ordinary single-Knot write. This does not introduce a multi-record transaction or trigger system. Relational Vitals study has an independent fictional database. Existing schemas and persisted observations are not migrated. Event lifecycle and Watchers remain later checkpoints.

## 1.5.0-alpha.3 — Record event lifecycle

The optional `subscribeRecordEvents` interface is now available on repository and device clients. See [Record events](record-events.md) for the envelope, origins, mutation boundaries, exclusions, synthetic Vitals test and delivery limitations. The existing reactive subscription remains separate. No persistent event history or Watcher execution is introduced. Server sync remains snapshot replication only. No data format migration.

## 1.5.0-alpha.4 — Local consequential execution

Watcher Chains run only on explicit activation in a session sharing one event-emitting read/write client. They stage repository drafts or create independent committed device records, with existing provenance for device Actions. No new persisted schema or backup format; Watcher definitions are accepted by device backup validation but session outcomes and queues are not included. No replay when restoring or synchronising, no background processing by the replica. See [Record events and Watchers](record-events.md#consequential-chains). A follow-up failure does not roll back the originating write. Device offline asset dependency closure and shell version advance; keep the explicit static asset list and never cache personal records. Real Vitals deployment remains pending.

## Alpha.5 — Application starter

The standalone Vitals starter is now generated explicitly from an accepted alpha.5 checkout. See [Standalone applications](standalone-applications.md) for the CLI and test procedure. It uses an immutable versioned shell, isolated synthetic/empty datasets, native Aggregate count Weaves, typed observation Strings and custom interaction/report presentation. The core adapter, sync and Watcher contracts are unchanged. Protected deployment and real-device recovery remain alpha.6 work.

## Applied persistence (1.5.0-alpha.6)

The generated Vitals application includes `serve.mjs` and a protected deployment guide. The existing SQLite compare-and-swap protocol is unchanged; only the Empty dataset can pair. The service serves an explicit static asset allowlist and checks Vitals definitions and observation values. The browser retains records locally and syncs on explicit request; neither the token nor API responses are stored in the shell cache. No background processing or conflict merge. Use a dedicated private HTTPS origin and keep the database and backups outside the app directory. Test pairing, offline recording, conflicting edits and separate recovery with fictional data before any real use.

## Synchronisation and device authorisation (1.5.0-alpha.7)

The server retains the snapshot CAS protocol, project key, identity and revision. The device receipt now includes the last agreed full snapshot; receipt metadata is not exported in backups. Three-way reconciliation uses String and stable Knot ID, not timestamps. Independent additions, changes to different records and identical record content merge; differently edited or deleted/edited records and invalid combined relationships stop for review. The server snapshot and records are never silently overwritten on a true conflict. Legacy receipts lack a baseline: a common-record candidate is accepted only if its full canonical digest matches the old receipt; otherwise keep backups for manual review. Uncertain push acknowledgements with a subsequently advanced server also require review. Received changes emit refresh notifications but no mutation events or Watchers. Local CAS still protects edits during network requests.

An optional private-HTTPS browser credential is enrolled using the installation token, stored only as a Secure HttpOnly SameSite=Strict cookie and a keyed digest in SQLite. It expires after 30 days, can be revoked from the browser, and is invalidated by rotating the installation token. The server creates an additive credential table; there is no observation/schema migration. Cookie credentials are hostname-scoped, not port-scoped: use a dedicated trusted hostname with no untrusted HTTPS applications. Manual bearer access remains available. The Vitals foreground opt-in checks on save, reopening, visibility/online changes and approximately every 30 seconds while visible; it never runs a background service or triggers Watchers. A true conflict or auth failure pauses automation. Use independent backups and fictional data until live acceptance.
