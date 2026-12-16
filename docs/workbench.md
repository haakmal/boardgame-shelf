# Workbench

**Knott 04.16 · 0.6.0-rc.5**

Open `/knott/`. Select a **String** first: a collection such as Games or Play history. Switch between **Knots** to edit its records and **Fields** to edit its structure. In Knots, **Columns** controls the Workbench layout. In Fields, **Order** arranges the schema fields. **String actions → Page fields** controls standard website detail pages.

**Workbench** and **Loom** are separate views selected in the header, with visible labels and distinct icons. Workbench uses the data-table symbol; Loom uses connected nodes. The String selector stays within Workbench. Switching views preserves search, list/table selection, the open editor and unfinished form values. The Loom has its own configuration and preview; see [Loom](loom.md).

Select a record to open the right editor; close it for the full-width table. The view control shows the current **Table** or **List** label and matching icon; open it to switch. Table keeps its columns on small screens and scrolls horizontally within the data pane; List wraps the same values into labelled rows. You can also focus the table region and scroll with the arrow keys. Columns uses a separate sliders icon; Order uses a list icon. Question icons open anchored help popups without changing layout. Click outside, click the icon again or press Escape to dismiss.

## Knots and fields

Choose a record or **New knot**. **Save draft** stores unfinished form values or raw YAML in this browser, even with missing required values or invalid YAML. After the first save, further edits are saved locally. Ctrl/Cmd+S saves a Knot draft. **Mark ready** validates the current record and stages the approved change in the existing file review; it does not commit or deploy. Other editors, including Fields and Loom, keep their existing Save action.

The editorial filters appear in Knots when local unfinished or ready records exist. Choose **Drafts** to resume unfinished work, **Ready** for staged changes or **Published** for records with no staged change. A record and its unfinished revision can coexist. An earlier approved revision remains in the publish queue until replaced by another valid approval or explicitly discarded from the queue. **Publish** reviews whole files and commits only selected approved changes. Unfinished edits never enter a file payload, public collection, Thread or Weave.

Drafts are scoped to this project URL, repository, branch and String. Unassigned drafts can be reviewed when connecting a repository. If the record changed since the draft began, approval is blocked; retain the draft and review the current record before reconciling manually. GitHub conflict review still applies at publication. Browser storage is not a backup: clearing site data loses unfinished drafts, and another browser cannot see them. Use **Settings → Drafts** to export unfinished Knots as JSON and restore them to the same project URL, repository and branch. Export each visible scope separately (connected repository or unassigned project). Review the restore counts and entries before confirming: identical drafts are skipped, conflicts and missing Strings are not restored, and local drafts are never overwritten. Save the current form before exporting or restoring. Restored drafts remain unfinished and must pass Mark ready before publication; stale base revisions still block approval. Keep backups private: they contain draft values and raw source but no connection credentials. The existing Repository → Export drafts command exports approved file changes only. Do not clear browser storage to troubleshoot.

IDs identify records and references. New published records receive a readable **Page slug** once; title changes leave it alone. Existing records without a slug use their stable ID. Editing a slug changes the URL; redirects are not generated.

**Entry only**, beside **Page slug**, is available for every knot. It keeps the record in lists, references and weaves, with no page or preview modal. You can still open and edit it in the workbench. The automatic slug control is disabled while Entry only is on; an existing slug is retained. A schema-defined `slug` remains an editable data field.

Switch Entry only off to make the knot eligible for a page again. The string's **Pages** setting must also be enabled, and normal slug validation applies. New entry-only records need no slug. In Source, the setting is `entryOnly: true`; absent or `false` uses the normal page behavior.

Fields describe the values a record can hold:

The Fields table labels its columns **Field**, **Type** and **Key**. Field is the human-readable label; Key is the name stored in YAML. Select the field label or its row to edit it. Headers remain visible when a search has no matches. Like the Knots table, it retains its columns and scrolls horizontally on narrow screens.

| Types | Values |
| --- | --- |
| `text`, `textarea`, `markdown` | Short text, multiline text or basic Markdown |
| `url`, `image` | Safe HTTP(S) URL or project-relative path |
| `number`, `boolean`, `date` | Number, true/false or `YYYY-MM-DD` |
| `list`, `select`, `reference` | Text list, configured option or linked record |

Images store paths; add files to `fabric/media/` through Git. URL fields also accept `mailto:`. Markdown escapes raw HTML.

### Sorting, columns and field order (04.8)

Click any column heading in the Knots or Fields table to sort ascending, descending, then return to stored order. A pair of faint arrows indicates an unsorted heading; a single arrow shows the active direction. Tab to the header button and press Enter or Space for keyboard sorting. Sorts are remembered per project, String and view in this browser; they do not stage drafts or rearrange stored knots. Knots List view uses the same visible-column sort as Table; return to Table to change it. A hidden sort column is inactive until visible again. Text, lists and resolved reference/relation labels use natural, case-insensitive ordering, dates are chronological, numbers numerical, and booleans No before Yes. Empty values are last in both directions; ties retain their original order.

**Columns** stays in Knots and previews the table. The primary label stays first and remains the shared knot label. Automatic columns retain the previous full-width/compact inspector behaviour, using the existing supporting fields when a knot is open. Turn off Automatic columns (or change any column checkbox) for an explicit selection that stays consistent when the inspector opens or closes. Save stages a schema draft. The optional `presentation.columns` array selects Workbench-only supporting columns; omit it to restore automatic layout. An empty array shows only the primary label. This setting does not change `presentation.secondary` (used by Fabric summaries) or `presentation.detail` (page fields).

**Order** appears in Fields. Drag a field row to another position or use the labelled up/down buttons. Reset order restores the order when the panel was opened. Save stages the reordered `fields` array without renaming keys or changing knot values. It applies to all knot forms, Workbench table columns after the primary label, and standard page details and Input forms that use schema order. Explicit page or Input field ordering remains authoritative. Clear an active Fields table sort to inspect the stored order there.

**String actions → Page fields** opens website detail selection without changing the active bench. Standard detail pages show eligible declared fields by default, with the primary label as heading. Choose fields to restrict that display; edit `presentation.detail` in schema source for explicit ordering. Checkbox choices use two columns when space permits. Custom themes may define their own layout. When the active theme declares named layouts, Page fields also offers Collection layout and Knot layout selectors, saved per theme in the String schema. See [Fabric composition](fabric-composition.md).

Structure changes must remain valid for existing records. Removing a field keeps its stored values. Referenced records cannot be deleted until their references change.

## Conditional field visibility

In **Fields**, open the field you want to reveal conditionally, then expand **Visibility** and choose **Add condition**. Select another field in the same String, a comparison, and a value. All conditions must match the knot being edited. Remove all conditions to restore always-visible behaviour. The collapsed heading shows the number of configured conditions.

For a Games collection, set Base game visibility to **Expansion → is → Yes**. This is independent of the Reference field's own Conditions, which can limit the dropdown to core games (Expansion → is not → Yes). A checkbox that is absent from older records is treated as unchecked for visibility conditions.

Visibility updates immediately in the record form as values change. Hidden controls are disabled and omitted from keyboard navigation. Hiding a field preserves stored values and unsaved edits; it does not clear the YAML. A required field is required only when visible, but any retained value must still be valid (including references). Schema saving also checks existing knots against the rule. Conditions cannot reference the field itself, missing fields, page values, or form a circular dependency. They evaluate the actual record values, even if a controlling field is itself hidden.

Visibility is an editing and standard detail-presentation convenience, not an access control: table columns, Source and API data are unaffected. Standard Fabric details respect visibility; to explicitly select page fields use String actions → Page fields or your theme. Input Form weaves respect the same visibility rules; explicitly configured compact Input controls continue to target their selected field.

## Play history

Games describes the collection. Play history records separate events: `game_id` links to a game, `date` records when it was played, and `players` records the player count. Counting these events gives each game's play count; the dates support last-played and neglected-game views. This avoids maintaining a second count manually. The CMS does not require play history for other applications.

Use **New knot** here to record a session, or configure an **Input** weave in Loom for the website. A Form can ask for the game, date and players; a [Played button](weave-recipes.md#played-button) can receive the game from its page and use today's date. Both stage the same browser drafts, visible here before publishing. Number, Text area and Toggle controls edit one existing field when a full form is unnecessary. See [Input controls](loom.md#input-forms).

## Remove a string

Select the string, then choose **String actions → Remove string** and confirm. This unregisters it from the manifest, workbench and generated pages. Its YAML files and any saved file drafts are retained. Review all pending files before committing.

Removal is blocked while another string has a reference field pointing to it, or a saved weave uses it. Remove or change those dependencies first. If it supplied the homepage, the first remaining string becomes the fallback.

Handwritten frontend code can also depend on a string; update that code when removing its source. For example, the board-game example uses Play history to calculate activity.

Restore the manifest entry through Git or a manual edit using the original data/schema paths. Retained files cannot be overwritten by creating the same key again; after deployment this check may occur at Git commit. Restore the original entry instead.

## Status and feedback

**Connected** with a green dot means this session has a GitHub repository connection. **Local** with a red dot means no repository is connected. Saved drafts remain in browser storage. Neither label reports deployment; publishing has its own status.

One notification at the bottom centre stays visible for ten seconds of active countdown time. Hovering over it or focusing a control inside pauses the remaining time. The border shows the countdown; the **×** button dismisses it immediately. Brighter green and red accents mark success/error borders and connection state. The interface otherwise retains its monochrome appearance.

**Appearance**, marked with a gear, separates **Workbench** preferences from the **Website** theme. Workbench offers Automatic/Light/Dark and spacing density; these apply immediately in this browser. The header button shows a sun in light mode and a moon in dark mode; its accessible name describes the switch it will make.

Under Website, choose a **Theme** and use **Preview** to inspect it without saving. **Save** keeps the website choice as a project draft for the normal Publish workflow. **Add theme** registers an existing folder under `fabric/themes/` after checking its required files. See [Choose a theme](fabric.md#choose-a-theme) and [Add a theme](fabric.md#add-a-theme). Changing the website theme does not change Workbench's Mode or Density.

## Project menu

**Getting started** opens a short guide in the project dialog. Use it to explore the example, connect a repository or configure publishing. It can be reopened at any time and does not replace your data or require a setup tour. **Documentation** opens the browser guide; the Markdown reference files remain available in `docs/`.

**Repository** connects GitHub, reviews remote changes and exports/discards drafts. Connections survive refresh in the same tab. Select **Remember on this device**, then connect or **Reconnect**, to keep the credential after closing it. **Disconnect** forgets this project's saved connection and retains drafts. Credentials are separate from YAML, exports and commits.

**Publishing** selects the branch, homepage String and pages; the website theme is selected in **Appearance**. These settings and publish review open in a project dialog, leaving the current workspace and its unfinished form intact. Disabling a string's Pages keeps its list labels as plain text, including in source previews. Save, then review **Publish**; data-only setups use **Commit**. Include only the files you want to publish; unchecked files remain drafts. See [Publishing](publishing.md) for GitHub conflict review.

Publishing and Publish use the cloud upload icon; Commit and Repository use the Git branch. **Open website** opens the site homepage using the external-link icon.

**Check publishing** checks the matching commit's deployment and links to GitHub if status is unavailable. See [Publishing](publishing.md).

## Issue destination

**Report an issue** opens Knott's GitHub issue chooser in a new tab. The current destination is `https://github.com/haakmal/knott`, set by the `repository` value at the top of `knott/project.js`. Change that value when the project moves. Set it to `null` to hide the menu item; an invalid or unsupported URL also hides it.

This setting is independent of the repository connected for editing site content. Connecting a recipe collection or board-game site does not redirect Knott bug reports to that content repository. The link makes no GitHub API request and includes no token, content or browser draft in its URL.

A fork copies the same configured destination. Keep it when reporting problems with Knott itself, or replace it with the fork's repository URL when maintaining that version independently. The destination needs Issues enabled and must be accessible to the person reporting. See [GitHub's fork reference](https://docs.github.com/en/pull-requests/reference/forks) and [repository Issues settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/disabling-issues).

## Brand assets

The Workbench wordmark uses a rounded scribbled knot in place of its **o**, retaining the existing live typography and letter spacing. The same knot supplies the standalone logo mark and favicon. `knott/workbench/styles/brand.css` controls the mark's size and alignment within the original letter space.

Reusable assets live in `knott/brand/`:

- `knot.svg`: the standalone knot on a transparent background.
- `wordmark.svg`: dark lettering for light backgrounds.
- `wordmark-light.svg`: light lettering for dark backgrounds.
- `favicon.svg` and `favicon.ico`: the same knot on a solid dark tile.

Keep the artwork's proportions when scaling it. Public themes can use these assets explicitly; the Workbench does not impose its wordmark on site templates.

## Relational fields (04.4)

Choose **Reference** for a relationship, not Select. Reference string chooses the target collection; Display field controls labels (automatic uses the target's primary field). Optional Conditions restrict new dropdown choices, and Exclude current knot is available when referencing the same String. Saved values remain IDs; changing labels or conditions does not erase existing references. A previously saved value that no longer matches remains selectable as the current value. These options constrain the form's choices, not the stored data format or arbitrary API writes.

For expansions in Games, add an optional reference `base_game` targeting Games, select Title, add Expansion **is not** Yes, and enable Exclude current knot. Entry-only records are still available as data.

Saved field keys are read-only, including saved but unused fields, because themes or external code may depend on them. Change a label instead. A new unsaved field can still be renamed. A deliberate YAML remove/add is not a migration: stored values remain under their old key. The editor rejects simultaneous source removal/addition of populated keys and reports the reason. Back up and review dependencies before any explicit manual migration.

The bottom status bar shows the installed Knott release, independently of your site's package version. Maintainers should update `knott/version.json` and the matching `#knott-version` text in `knott/index.html` for each new release.

## Configuration (04.6)

Open **Settings → Configuration** in the Knott project menu. Select `knott.yaml` or the existing `settings.js` in the active website theme. The editor offers line numbers, monochrome syntax highlighting and saved weave IDs to copy. Save stages the exact source as a browser draft; no JavaScript is executed to validate it. An ECMAScript module parser checks syntax, not runtime correctness. Save or discard unfinished forms before editing the project manifest.

The manifest editor permits configuration edits, not changes to String registrations or managed schema, data and weave paths. Use the existing String controls or an explicit migration for those changes. Editing page routes is validated against existing published knots. Changing the theme checks its required files. Save does not write to disk: export drafts and extract into your checkout, or publish the reviewed drafts to Git. A draft `settings.js` is not imported by the website until those source bytes are deployed or exported to disk. Refresh after applying files. Source conflicts are reviewed through Repository just like data drafts. Changes to configuration can affect publishing, so inspect the diff and build before deployment.

Standard Fabric knot details omit empty values and fields whose visibility rules do not match. Boolean values display Yes or No even when an unchecked checkbox has not been stored explicitly. Workbench tables and raw data are not filtered by these presentation rules. A custom theme that renders its own HTML may choose different rules.

## Relation fields (04.7)

A Relation is a computed inverse of a Reference, not a stored list. In Fields, add a field with type `relation`. Choose the source String, then its reference field pointing to this String. Choose a display field and ordering; optionally add conditions on the source knots. Set Visibility rules on the current knot independently, as for any field. By default the website omits empty relations. Enable per-knot website visibility to offer a checkbox in the knot form, initially on; switching it off hides the rendered list but retains the connection. The related titles in the editor are read-only. To change membership edit the incoming knots' references. Relation lists appear in the standard page renderer (including entry-only related knots, which are shown as text). If Page fields uses an explicit list, include your Relation there. Do not enter a relation value in YAML. Relations cannot be primary labels, condition operands or writable Input fields. The optional `relationVisibility` mapping is presentation metadata, not relation membership.

For expansions in the same String, make `base_game` an ordinary Reference to Games, with visibility `Expansion is Yes`. Add an `expansions` Relation, source Games, reference `base_game`, display Title, condition `Expansion is Yes`, visibility `Expansion is not Yes`, and hide when empty. Enable per-knot website visibility if wanted. Entry-only expansion knots still participate. No Weave or template placement is needed with a compatible renderer. Remove a previously placed duplicate expansion-list weave if desired.


## List suggestions (04.7.1)

When editing a List in a knot form, Knott suggests existing values from the same field in the current String, including saved browser drafts and entry-only knots. Keep one item per line. Click a suggestion or Tab to its button and press Enter to replace the current line, preserving the rest of the list. Suggestions match case-insensitively, prefer prefix matches and exclude values already present on other lines. They are not a controlled vocabulary: you can still type a new value. Existing spellings and values are not automatically merged or rewritten. Suggestions refresh when the form is opened; save a new value and reopen a knot to reuse it elsewhere. Source editing and public Input weave forms retain their existing controls.

### Workbench login (optional project-wide interface gate)

Choose **Knott → Settings → Login**, supply one username and a unique password of at least twelve characters, confirm, and enable. Save stages `knott.yaml`; publish the reviewed draft (or export and apply it to the local project) to activate the same login on every browser. Until the updated manifest is served, the previous published credentials remain active. Sign in opens both Workbench and Loom. Sign out clears this tab’s login and the remembered access marker for this project; no separate accounts or roles are maintained. Remember me is unchecked by default. Reloads in the same tab retain sign-in; opting in remembers the project access marker in this browser across sessions without storing the password. Changing the published verifier invalidates prior access on the next load. Other open tabs may remain unlocked until refreshed or signed out. Use Remember me only on a trusted device. Fabric remains public. Existing 04.9 browser-local locks are no longer used.

This is a client-side interface gate, not authentication or an access-control boundary. The salted PBKDF2 verifier is public in `knott.yaml` and can be attacked offline; client-side code can be bypassed. Never reuse sensitive credentials. GitHub remains the write authorization boundary. Sign out does not disconnect the repository or revoke Direct Push. Disconnect separately to clear stored access tokens. Only use trusted themes and scoped tokens. HTTPS or localhost is required for verification. If you forget the password, edit `knott.yaml` directly in the repository or local checkout to set `workbench.authentication.enabled: false`, then deploy or reload the corrected file. Do not clear browser drafts. Malformed or unavailable published configuration leaves the login screen closed to editing until corrected. To change credentials, sign in and save new credentials, then publish/export again.

### Direct Push from Fabric

Connect the repository under **Knott → Publishing → Repository**, then explicitly enable **Allow direct Push from this website**. The preference is local to this project URL, browser and destination. A tab-only connection must be used in the same tab; a remembered connection is available across tabs. Opting in never grants visitors a token. After an Input saves a draft, the website offers Push when the action can be isolated. The destination is shown before the click. If credentials are absent, the failure is shown and the draft remains. Turn the option off to use Workbench-only publishing again.

A direct Push commits only the exact saved String data file for a single Input action. Existing changes in that file, pending manifest/source schema/reference dependencies, later edits, changed remote dependencies, and Git conflicts require Workbench review. Unrelated drafts are not included. No automatic retry occurs after an uncertain outcome. A successful Git commit does not itself confirm a Pages deployment. The site can check publication status when Actions read access is available. Review in Workbench for recovery and ordinary publishing, or export drafts for local Git.

### Project menu (04.9.2)

Publishing groups the Repository and Publishing sections in one dialog. Settings groups Appearance, Login and Configuration. Switch sections using the tabs; unsaved changes require confirmation before leaving. Sign out appears at the bottom when project login is enabled. The connection indicator still opens Repository directly.

## Compact layout and writing (04.9.3)

On phone and tablet widths (820px or less), Workbench and Loom share a single-line header. The repository dot opens the connection panel; pending Commit/Publish changes are available in the project menu. Workbench uses two rows for String selection, String actions, Columns or Order, view selection, Knots/Fields, Search, New and Help. Search opens a third row on demand; closing it retains the active query, indicated by its highlighted icon. Clear the search input to remove the filter.

On wider screens, use the width icon in the inspector header to switch between the normal width and half the workspace. This preference is local to the project and browser. The mobile inspector occupies the workspace, with a single header row containing the scrollable title, actions menu and Close. The Form/Source segmented switch sits on the left of the persistent bottom rail; Save sits on the right, with unsaved state between them. Fades indicate remaining title content, and the title supports the same keyboard and pointer scrolling as table values.

### List item order

In Fields, open a List field and choose **Item order**: As entered (the default) or Alphabetical. Alphabetical uses a case-insensitive natural sort and preserves spelling. The optional schema property is `order: alphabetical`. Workbench tables and standard Fabric detail rendering display sorted items; saving a knot through Workbench normalises its alphabetical lists. Merely changing the schema or sorting a table does not rewrite records. Leave ordered sequences such as recipe steps as entered. List suggestions are unchanged.

### Markdown fields

Set a field's type to Markdown (not Textarea) to enable the formatting toolbar in Workbench. Select text and choose Bold, Italic, Strikethrough, Bulleted list or Numbered list, or use Ctrl/Cmd+B, Ctrl/Cmd+I, Ctrl/Cmd+Shift+X, Ctrl/Cmd+Shift+8 and Ctrl/Cmd+Shift+7. The selection is retained; an empty selection inserts paired markers. Enter continues an existing list, and Enter on an empty item ends it. Preview uses the same escaped Markdown renderer as Fabric; switch back to Edit to continue writing. The help control lists other supported syntax. Raw HTML remains text. The stored value is still ordinary Markdown, not generated HTML. Plain textareas and the YAML source editor are unchanged. Browser-native undo is used where insertText is supported; the selection replacement fallback may not preserve native undo history on every browser.

### Compact controls (04.9.4)

On mobile, Loom keeps the Weave selector and New weave action on the first row, with Save, Discard, Delete and Help as labelled icon controls on the second row. The configuration and preview scroll separately beneath the fixed toolbar. The String Actions control uses the Lucide line-squiggle and sits next to the Knots/Fields switch. Its label is visible on desktop and hidden at compact widths. The project menu uses a hamburger. The inspector header orders its controls as menu, width, close (left to right); its width button is hidden on mobile.

Toolbar controls are borderless at rest, with neutral hover and selected feedback. Primary creation and save actions use a solid treatment where labelled; standalone secondary controls and inputs can retain their borders. Destructive actions, including close, discard, remove, delete, disconnect and sign out, use a red hover/focus treatment in either appearance. Existing confirmation and unsaved-change guards remain unchanged.

## Theme configuration

Appearance → Website shows appearance controls first, then one optional collapsed Theme configuration section. Content and Connections use descriptive selectors; Field mappings are grouped by source String within that section. A simple theme may have no additional controls. Save stages explicit overrides in the project manifest, not in the legacy JavaScript settings file. See [Theme contracts](theme-contracts.md).

## Collapsible sections

Theme configuration, Field mappings, Regions, Add theme, Visibility and Test locally use a common disclosure section. Its full heading opens and closes the section, without saving or resetting its values. Menus and help popovers remain separate.

### Updates

Settings → Updates checks the public Knott release catalogue independently of the connected content repository. Checking is optional and read-only; a status bar link appears when a newer release is listed. Automatic checking on Workbench open can be disabled. Follow the listed sequence and use the existing local checked installer for now. See [Discovering Knott updates](update-discovery.md) for the release catalogue and maintainer workflow.
