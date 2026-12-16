# Publish and operate

A website's data and its presentation travel together through Git. The Workbench draft workflow allows reviewing changes before they become commits; local development offers an equivalent export-and-commit path.

## Set up GitHub once

Fork Knott or create a repository from a full release in an empty folder. Enable Actions, set Pages → Build and deployment → Source to GitHub Actions, and run Publish Knott on the configured publishing branch (usually main). Open the resulting Pages URL and append `knott/` to reach Workbench. The build uses the actual project prefix or custom domain.

In Repository, enter the correct fork owner/name, branch and a repository-scoped token with Contents read/write; Actions read is optional for deployment status. Do not put tokens in YAML, HTML or Git commits. A local clone's remote and the Workbench connection should refer to the same repository. See [detailed setup](../getting-started.md#fork-and-publish-a-copy) for commands and GitHub references.

## Save, review and publish

For example, record Azul with three players using Played, then add a note to its Game record. The Played Input stages its existing validated file change. In the Knot editor, Save draft preserves unfinished work, and Mark ready validates and stages the record. Publish opens the file review; inspect the proposed YAML, select files and Publish to GitHub. Keep dependent files together. The commit and deployment are separate events; check the matching deployment before considering the website updated. If data-only Commit is configured, no site publication is triggered.

For local edits, use Repository → Export drafts, review the downloaded files and apply them to your checkout, then use Git. Export alone does not change files. This export covers staged file changes, not unfinished Knot drafts saved in the browser. Use Settings → Drafts for a separate unfinished-draft JSON backup and restore workflow. Pull CMS commits before pushing local changes; never force-push over an unreviewed remote edit.

## Resolve conflicts

If another browser changed the Games file, the remote source may differ from the draft's base. Knott retains the draft and opens Review GitHub changes. Review GitHub source and proposed YAML, choose Use GitHub or edit the proposed source and choose Use edited draft, then Apply resolutions. Review again before publishing. This changes local drafts, not the remote branch. Unrelated changes stay intact. Export first if you want an independent backup.

## Direct Push

Boardgame Shelf can offer Push after a Played Input saves a draft if a repository is connected and Allow direct Push from this website is explicitly enabled. A Push isolates the exact data file for the saved action; it never includes unrelated drafts automatically. Conflicts, dependencies, later edits, absent authorization or uncertain outcomes need Workbench review. A failed Push retains the draft. Selecting a game and filtering never writes a session.

## Login and remembered access

Knott → Settings → Login can configure the optional shared Workbench gate. Set a username and a unique password of at least twelve characters, Save and publish the manifest (or export/apply it locally). Sign in opens Workbench and Loom. This is not server authentication: the public verifier is in `knott.yaml`, and client-side code can be bypassed. Fabric and deployed data remain public. Never reuse a GitHub password or token.

The new **Remember me** option on the login form is unchecked by default. Without it, access lasts in the current tab's session and survives refresh. With it, this browser retains a project-specific access marker across sessions until Sign out, cleared browser storage or a changed published verifier. It stores no password. Only use it on a trusted device. The choice is independent of **Remember on this device** in Repository, which controls the saved GitHub connection. Sign out forgets Workbench access; Disconnect separately forgets the repository credential. Existing open tabs may remain unlocked until refreshed or signed out. Browser storage failures are reported; remembering is not a security guarantee.

If you forget the login password, disable `workbench.authentication.enabled` in the actual project manifest and redeploy/reload, or change the credentials and publish them. Do not clear drafts to recover access. HTTPS or localhost is required to verify the password.

## Test a static build

Export or publish drafts and ensure files on disk are current. From the project root with Node 24:

```sh
npm run check
npm run publish:site -- --base-url http://localhost:8123/
npm run dev -- --dir dist --port 8123
```

The check uses isolated fixture content. The build uses your project's actual files. Open generated collection and detail routes, test filters and picker, record a play in a suitable authorized preview, inspect empty matches and keyboard navigation. Check the site at its actual deployment prefix. Static output and optional compiled JSON are generated artifacts; YAML remains authoritative.

**Reference:** [Publishing and conflicts](../publishing.md), [Workbench login and Direct Push](../workbench.md#workbench-login-optional-project-wide-interface-gate), [checked updates](../updating-knott.md).
