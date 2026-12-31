# Vitals 01.0 — private deployment and acceptance

This is a fictional-data deployment checkpoint, not a medical device or a production security certification. The existing interface is intentionally retained except for Storage synchronisation. Use Node 24+, a dedicated unprivileged Linux account, a private HTTPS origin, and access restrictions. No public GitHub Pages, port forwarding, Funnel, public web server, third-party analytics or private data in Git. No accounts or background processing. Opt-in foreground sync and record-level reconciliation are supported. The server is a replica, not the authoritative source of every unsynced local edit.

## Existing installations

The 01.0 reference starter is for fresh installations. A working Vitals 01.0-alpha.3 deployment does not need to be updated for the Knott 1.5.0 release. Never overwrite an existing app with a starter or regenerate its token/database. Export device backups and stop the server before taking a SQLite backup. Use a checked incremental update when one is released. Keep the same origin, port, dataset key, token and database. No migration is required for the existing observation schemas.

To revoke a lost browser, stop the service, back up the private database, and revoke all remembered credentials using the following command (does not touch records or revisions). Other browsers must authorise again. Rotate the master token privately as well if it might have been disclosed. Perform the same revocation before exposing a recovered database: old backups may contain formerly revoked credentials.

```sh
DATA="$HOME/.local/share/vitals-test"
node --input-type=module -e 'import {DatabaseSync} from "node:sqlite"; const db=new DatabaseSync(process.argv[1]); db.exec("DELETE FROM device_credentials"); db.close(); console.log("Remembered devices revoked");' "$DATA/vitals.sqlite"
```

The installation token still grants full access. Keep the private HTTPS/Tailscale gateway restricted to your devices. Credential hashes, records, and backups remain sensitive. No real data until native-browser, offline, access-control and recovery acceptance succeeds.

## 1. Prepare the app and private files

Generate from Knott 1.5.0 with `node knott/applications.mjs create vitals ../Vitals`, or extract the independent starter. Verify the new application from Knott using `node knott/applications.mjs verify ../Vitals`. Never generate over an existing app. Existing browser data lives at its original origin and key; a new folder does not move it, and a new origin does not see it. Export fictional data first if you need it.

Transfer the complete generated application to your private host (e.g. `~/apps/Vitals-alpha6`) using an authenticated transfer such as SSH/SCP; exclude any private backup files, databases and credentials. No npm install is needed. On the host, from the app directory:

```sh
node -v # Node 24 or later
umask 077
mkdir -p "$HOME/.local/share/vitals-test"
chmod 700 "$HOME/.local/share/vitals-test"
DATA="$HOME/.local/share/vitals-test"
# Only create a token if this is a new installation.
if [ ! -e "$DATA/token" ]; then openssl rand -hex 32 > "$DATA/token"; fi
chmod 600 "$DATA/token"
export KNOTT_STORAGE_TOKEN="$(cat "$DATA/token")"
node serve.mjs --db "$DATA/vitals.sqlite" --init-empty --port 8787
```

Keep this terminal running for a loopback smoke test. Do not expose port 8787. In another terminal on that host, use `curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8787/` (200) and `curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8787/api/snapshot` (401). `/serve.mjs`, `/knott/server/storage.mjs`, `/starter-manifest.json`, `/private.sqlite`, and `/.env` must all return 404. `--init-empty` explicitly seeds a new database; it never replaces existing records. To restart omit the seed option. Do not put the token in code, URLs, terminal commands containing the literal token, browser storage or Git. Retrieve it privately into a password manager for device entry. The token is cleared from the input after starting sync.

Alternative initial seed: if you have a fictional Empty backup exported from Vitals alpha.1/2, transfer it privately to the data directory, `chmod 600 "$DATA/initial.backup.json"`, and use `--seed-backup "$DATA/initial.backup.json"` in place of `--init-empty` on a NEW database. The project key, schemas, saved definitions and observation values must match; Sample and recovery copies cannot seed the server. Never overwrite or delete a database to force a pairing.

## 2. Private HTTPS gateway (example: Tailscale Serve)

Use the existing protected HTTPS reverse proxy if available, or Tailscale Serve on a private tailnet. Use an existing suitable host/port or a dedicated origin; do not replace other running proxies. Install and authenticate Tailscale on host and clients if needed; restrict access to your own devices/users via tailnet policy. Enable HTTPS/MagicDNS as required. See https://tailscale.com/docs/features/tailscale-serve and https://tailscale.com/docs/reference/tailscale-cli/serve. Do NOT use Funnel. HTTPS certificate issuance may disclose the hostname publicly, so use a neutral machine name.

On the host inspect `tailscale serve status` first; pick an unused HTTPS port (example 8443). `tailscale serve --bg --https=8443 http://127.0.0.1:8787` configures the private proxy; use sudo if required by your installation. Copy the exact HTTPS origin reported (including non-default port, no trailing slash). Stop the loopback smoke-test server with Ctrl+C, then restart with the exact origin:

```sh
ORIGIN='https://your-machine.your-tailnet.ts.net:8443' # replace this example
node serve.mjs --db "$DATA/vitals.sqlite" --origin "$ORIGIN" --port 8787
```

If using another gateway, route the entire dedicated origin to loopback HTTP, preserve Host and Origin and Authorization, terminate trusted HTTPS, disable access/request-body/Authorization/Cookie logging and caching for the API, and enforce private network access. Do not mount under a URL subpath: the snapshot endpoint is `/api/snapshot`. Do not enable public traffic. The application shell contains no records; the API requires the installation token or remembered browser credential and exact origin/host checks. Protect the entire origin anyway. Verify `tailscale serve status` reports tailnet-only (not Funnel), visit from an authorised client, and confirm unauthorised clients cannot reach it. Check the certificate and unauthenticated API 401 over HTTPS. Use your actual origin consistently, including port. Device installation requires a secure context.

## 3. Pair two devices

Use a new browser origin and Empty dataset only. The original localhost data is separate. On laptop open the protected root URL. Storage > Server synchronisation, enter token, select Synchronise. With both copies empty this reports Paired. If the server already contains data, use Adopt server into unused device only after reviewing the prompt. Save one fictional observation on laptop, then Synchronise (Sent to server). On phone join same private network, open exact same URL in the browser that will install the app, select Empty, enter token and Adopt server into unused device (Received from server). If the browser/installed app has separate storage, pair that instance before recording. Verify History and counts. If adopting fails because a dataset was used, export it and retain it; use a fresh browser profile rather than deleting data. Record on phone, sync, then sync laptop and verify. The installation token is not stored by JS. For subsequent sync, enter the token and select Authorise this device, then optionally enable automatic synchronisation while open. A Secure HttpOnly host-only cookie expires in 30 days, and Revoke this device invalidates its server credential. Manual bearer sync remains available. Last sync status describes the last completed operation; pending local changes are retained. Cookies are scoped to the hostname, NOT the port: use a dedicated trusted hostname with no untrusted HTTPS services on it.

Storage > Prepare offline access; wait for readiness, reload online if needed, then use your browser's Install or Add to Home Screen. Open the installed app, verify the dataset and pair if necessary. Disconnect from network, relaunch, record a fictional entry. Sync should fail safely while offline. Reconnect, sync and verify from laptop. Do not clear site data to update. Service worker caches only the static shell; token, snapshot, backups and observation API responses are never in the cache. IndexedDB itself is not application-level encrypted; device and host disk protection remain necessary.

## 4. Conflict, backup and recovery drill

After both devices match, disable automatic sync on both and independently create one fictional record on each. Sync one, then the other: independent records should merge. Sync the first again and verify both records. Next correct the SAME record differently on both devices before syncing. The second must report a conflict; neither conflicting record is overwritten. Export the second device's local JSON backup and a JSON backup from a device containing the server revision (or make a stopped server SQLite copy as below). Inspect both; there is no automatic choice between conflicting edits or force overwrite. Restore a local JSON backup into a NEW named recovery dataset to compare. Recovery datasets are deliberately not syncable. If reconciliation requires rebuilding the canonical server, retain all originals, manually create a verified canonical backup in a separate test workflow, provision a NEW server database and use fresh unused client profiles/origin; old receipts reject a new identity or backwards revision. Do not delete the original data to resolve a conflict.

Server backup: stop the service cleanly (Ctrl+C or systemd stop). With all server processes stopped, make a private copy, for example `umask 077; cp -p "$DATA/vitals.sqlite" "$DATA/vitals-$(date +%Y%m%d-%H%M%S).sqlite"`. Never copy just a live SQLite file. Store copies encrypted/privately on another device as well. Keep device JSON exports independently, including unsynced edits. Test recovery with a copy of the backup in a separate private directory and a different loopback port, using the same app code and token. Before exposing a restored database, revoke all copied credentials (see below). Start `node serve.mjs --db /absolute/path/to/recovery-copy.sqlite --port 8788` (no seed). On the host visit `http://localhost:8788/` in a fresh browser profile, adopt into unused Empty, compare records and provenance with the backup. Stop and retain the test copy; never replace the active replica. If accessing remotely, use a separate private HTTPS origin; never expose the recovery port directly. A rolled-back replica is not automatically accepted by old paired devices; retain and compare all copies. A portable backup is unencrypted; treat it as sensitive even in test mode.

## 5. After smoke test

For a long-running Linux host, use your existing process supervisor or a user systemd service. Use the absolute `command -v node` path (Node 24), absolute app path, data path and exact origin. Keep a private environment file outside the app: `umask 077; printf 'KNOTT_STORAGE_TOKEN=%s\n' "$(cat "$DATA/token")" > "$DATA/server.env"; chmod 600 "$DATA/server.env"`. Stop the foreground process before starting the service. Example user unit (replace every placeholder; `systemctl --user` must be available):

```ini
[Unit]
Description=Vitals private replica
[Service]
Type=simple
WorkingDirectory=/home/USER/apps/Vitals-alpha6
EnvironmentFile=/home/USER/.local/share/vitals-test/server.env
ExecStart=/ABSOLUTE/PATH/TO/node serve.mjs --db /home/USER/.local/share/vitals-test/vitals.sqlite --origin https://HOST:8443 --port 8787
Restart=on-failure
UMask=0077
NoNewPrivileges=true
[Install]
WantedBy=default.target
```

Save to `~/.config/systemd/user/vitals.service`; run `systemctl --user daemon-reload`, `systemctl --user enable --now vitals.service`, `systemctl --user status vitals.service`. To run across logout/reboot, configure lingering for that user if appropriate (`loginctl enable-linger USER`, administrator permission may be required). Test restart and repeat sync. Stop with `systemctl --user stop vitals.service` before SQLite backup. To disable this example gateway use `tailscale serve --https=8443 off` only after verifying the mapping belongs to Vitals; never reset unrelated mappings. No systemd or live tailnet was available in automated tests; verify this locally. Keep fictional data through alpha acceptance; do not start collecting real medical records until private access, offline workflow, backups and recovery are validated and the separate production dataset is agreed.
