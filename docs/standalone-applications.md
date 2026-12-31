# Standalone applications

A standalone Knott application has its own presentation, static definitions and pinned runtime. Its data is stored separately from the Git-based authoring project. It can operate without the authoring environment running. Device-only storage needs no server; a shared installation can use a private HTTPS replica.

## 1. Create an application from Knott

From Settings > Storage, open Device application setup. In a terminal at the root of the Knott checkout, use Node 24 or later and choose a nonexistent sibling directory:

```sh
nvm use
node knott/applications.mjs list
node knott/applications.mjs create vitals ../Vitals
node knott/applications.mjs verify ../Vitals
```

The catalogue currently contains Vitals only. Future applications require a reviewed starter template and entry in the generator. The older `create-device-app.mjs` command remains supported. The generator copies an explicit template and the runtime's literal module/CSS dependency closure, generates an offline shell list and a SHA-256 starter manifest. No existing project records, credentials or repository configuration are copied. It refuses existing destinations and paths inside the authoring checkout. Verification compares files to that local manifest (not a remote signature); intentional edits report differences and extra files are not checked.

## 2. Test locally

```sh
cd ../Vitals
nvm use 24
npm run dev -- --port 8130
```

Open `http://localhost:8130/` (trailing slash). No npm install is required. Use a consistent origin, port and browser profile. The local development server is not a protected deployment. Use the independent Sample dataset or record fictional observations in Empty. Vitals has separate Blood pressure, Heart rate, Weight and Observation Strings; local date/time and units are preserved, and corrections keep stable Knot IDs and provenance. Stored counts use Aggregate Weaves and summaries use Knott's Aggregate calculations. History, Trends and Report share inclusive date filters. Report supports browser printing and PDF output, with pagination controlled by the browser. It contains descriptive recorded information, not clinical assessment. No Watchers are needed for this workflow.

## 3. Choose storage and hosting

For a device-only application, local recording and exports work without a token, SQLite or network synchronisation. To use Vitals across devices, follow the generated `DEPLOYMENT.md` in the independent application directory. It contains the full sequence: Node 24 on the host, private data directory and one installation token, loopback service, private HTTPS gateway, browser authorisation, offline installation and recovery. A new installation needs an independent database, token and trusted origin. Do not use a public GitHub Pages site or public port forwarding for private applications.

Only the Empty dataset synchronises. Sample and separately named recovery datasets remain independent. On the first device, synchronise with the token; on a genuinely unused second device, adopt the server if necessary. Once matched, authorise each browser using the same installation token. Opt in to foreground automatic sync if desired. Independent changes reconcile against verified history; conflicting changes to the same record stop for review. Authorisation expires in 30 days. There is no background sync when closed, no account system and no automatic adoption into a used dataset. Device credentials are scoped to a trusted HTTPS hostname, not a port.

Prepare offline access from Storage, check the shell-ready status, test a network-disabled reload, then install using the browser's available Install / Add to Home Screen option. Only the static shell is cached. Device storage, backups and the SQLite replica are not application-level encrypted. Keep data and exports private, outside Git and the served app. Validate private access, offline recording, two-device sync and independent recovery with fictional data before any production use.

## 4. Inspect application data from Knott

The normal Workbench edits the current Git project, not another application's private records. Open the application itself for live History and corrections. To inspect a copy in Knott, first synchronise the source device if appropriate, then export a backup in its Storage view. Keep the file outside the Knott checkout, on a private disk. From local Knott Settings > Storage > Inspect application backup, select the file and choose a String. The inspector validates the snapshot and displays Knot IDs, stored Fields and provenance in pages of 25. It never restores, uploads, writes IndexedDB, stages Git changes, evaluates a Watcher or connects to the replica. It is available only on localhost; close the page or Clear view when finished. A backup shows the exported local snapshot, not subsequent remote changes.

Terminal alternatives (summary by default; --string intentionally prints private record values):

```sh
node knott/applications.mjs inspect-backup /private/path/backup.json
node knott/applications.mjs inspect-backup /private/path/backup.json --string pressure
```

Restore through the application's Storage controls into a new named recovery copy. Existing destinations and mismatched definitions are rejected. Never delete an existing dataset to force recovery. Independently back up the server while it is stopped, and retain private copies off the host. Persistent browser storage permission and server sync are not substitutes for backups.

## 5. Maintain the application independently

Before app-specific checked updates, export device backups and stop the service for a database copy. Retain the same origin, database, dataset key and installation token. A core authoring update does not require replacing deployed apps; a fresh starter must never overwrite an existing installation. Existing Vitals 01.0-alpha.3 can remain deployed with Knott 1.5.0. Keep application source under independent version control if desired, excluding credentials, exports and databases. Custom UI assets require an updated offline manifest and review.

No remote shell, arbitrary app builder, live cross-origin Workbench connector, GUI deployment or container orchestration is included in 1.5.0. Application creation starts in Knott, but a developer must provide the app template, hosting and deployment approval. The stable 1.5.0 update consolidates the alpha/RC overlays. The 1.4.1 browser updater's reviewed path list does not include the new application starter paths; use the checked terminal overlay for this boundary rather than weakening the updater.

For first installation or updating an existing Knott project, see [Knott 1.5.0](../knott/updates/1.5.0.md).

See [Persistence architecture](persistence.md) and [Record events](record-events.md).
