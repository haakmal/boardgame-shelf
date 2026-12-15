# Decisions

The standing [design charter](principles.md), [terminology](terminology.md) and [capability baseline](capability-baseline.md) govern new releases. [Threads](threads.md) records the optional 04.12 foundation; [Filter Weaves](filter-weaves.md) describes the 04.12.1 contributor type (`filter-controls`) and matching rules. The existing independent Weave behaviour described below remains valid.

## A small system

A string is a collection, a knot is a record, and a field is a typed value. The workbench selects the collection first, then offers Knots and Fields. Presentation belongs to the selected string. These names describe data, not separate applications or decorative themes.

YAML holds records and schemas; Git holds history; browser storage holds drafts. Repository credentials use separate project-scoped tab storage, with device persistence as an explicit choice; they never become managed files. The framework-free core bundles its YAML parser. Four folders separate system, content, site and guides. Removing a string unregisters it while retaining its files; restoring the manifest restores its connection to the CMS.

Editing needs no build. The optional Node development server serves static files; it is not a write backend. The publisher produces real HTML pages, and GitHub Actions runs it after commits. Commit, repository connection and deployment are distinct states. Green Connected and red Local are the explicit colour exceptions; the rest of the workbench stays monochrome. Notifications allow time to read, pause on hover/focus and can be dismissed.

## Boundaries

| Layer | Responsibility |
| --- | --- |
| Data API in `knott/core/` | Return ordinary record copies, validate changes and stage browser drafts |
| Repository adapter and session | Review and commit selected source files; keep credentials outside project data |
| Workbench and Loom | Edit data or weave configuration through those APIs |
| Website and weaves in `fabric/` | Present data and provide application-specific interactions |
| Node publisher | Read source files and generate a separate static site |

The CMS can run without the publisher. A website can use the data API without a supplied theme. The board-game example combines ordinary collections; it adds no special record type to the core. Stable module imports and data/storage formats let a fork update CMS code while retaining its own content and site design.

Schemas select data; editable HTML/CSS themes control layout. Board games are the reference application. Play history is a separate collection of events so counts and last-played dates can be derived. Other applications can use different strings and fields.

## Website themes

Appearance separates immediate Workbench preferences from the website's saved theme choice. Website selection and optional registration live in `knott.yaml` as `fabric.theme` and `fabric.themes`; Homepage String and page routes remain in Publishing. A custom theme is an existing folder registered through Appearance, using the same manifest draft and Git flow as other project settings.

Explicit registration works on static hosts without server directory listings or a separate catalog service. The starter list is used when no registration list exists, and the current custom theme stays selectable. Appearance checks the selected folder's templates and stylesheet before saving; the core setter validates configuration independently of whether those files have been deployed yet.

The theme gallery is a preview. Selection controls website styles, built-in presentation and generated collection/detail templates. Root homepage HTML and its placed weaves remain authored site content. Theme files are trusted code added through the editor or Git; the selector does not upload or install them.

## Editing and interaction

Workbench and Loom are separate views in one shell. The Workbench selects data; the Loom configures its use. Switching preserves unfinished forms. Shared project settings and publish review have their own dialog, independent of either workspace's editor. Getting started uses that dialog for a short, reopenable guide; it is not a mandatory tour and does not replace sample or user data.

Loom offers Randomiser, Filtered list, Counter and Input. Conditions select eligible records; Type controls their use. Switching Type preserves settings and the stable ID. Optional Selection and labels controls expose the selected-record restriction and result field. An absent or empty saved selection means all matches; an unfinished empty choice in the interface blocks saving until records are chosen or All matching knots is restored. Missing selected IDs stay visible for explicit removal. Named embeds resolve the manifest's weave file by stable ID; Save and Publish updates placed components. Legacy inline snippets retain their copied configuration. The theme owns placement and appearance. Custom visitor filters, weighting, navigation and cross-string calculations remain ordinary JavaScript; no page builder is added.

Input reuses String fields and the existing draft writer. Its Form, Button, Number, Text area and Toggle are presentations of the same limited create/update operations. Saved configurations retain `type: form`; an absent control remains a full form. A button can create one entry or adjust one number; the other compact controls edit one compatible field. Fields, references and limits come from the schema. No delete action is exposed.

Creation uses schema defaults and optional fixed values, today's local date or named page values. A page can also supply the ID to update. These are data, not expressions or executable configuration; context is explicit and fixed for a mount. This lets a theme reuse one Played button with different game IDs while keeping board-game rules out of the CMS. The core creates IDs and page metadata. After a successful creation, **New entry** makes a repeat intentional.

Edits compare expected field values inside the existing write queue; numeric adjustments read the latest value and apply a validated step. Unfinished input survives unrelated updates and errors. A preview validates or simulates without writing. On a website, Input uses one explicit draft client shared by the page. Standard read-only embeds continue to use published data; a custom page can opt into a shared draft-aware reader for immediate local counts. A save reaches Workbench in the same browser and project URL, then the existing review and Publish flow. These controls do not collect remote visitors' submissions for the site owner. No account system, server or repository credentials are added to embeds.

A knot need not become a page. Optional `entryOnly: true` metadata keeps it available as data while giving it a plain list label, without a page, modal or sitemap entry. Whole strings can use the existing Pages switch. The shared route helper keeps previews, publishing and custom links consistent; the workbench still edits every knot. These settings do not hide the underlying data.

## Deliberate limits

There is no application server, account system, media pipeline, nested-field builder, automatic merging or untrusted-plugin sandbox. Git writes compare source at one immutable head and use non-forced updates. Users choose which pending files to publish and explicitly resolve differing source in the project dialog. An exact already-applied draft needs no repeat Git write. Browser writes reject detected overlaps; there is no live collaborative editing.

Markdown is limited and raw HTML is escaped. Templates/scripts are trusted code. YAML saves preserve values, not comments or formatting. Stable IDs and optional slugs keep title edits from changing URLs; redirect management is deferred.

Knott's wordmark uses live typography and letter spacing with a rounded scribbled knot in the o's space. The same knot, scaled proportionally, supplies the standalone mark and Workbench favicon. The site remains theme-owned. The Report an issue destination is configured in `knott/project.js`, independently of a content repository connection. Forks inherit that setting and may deliberately change or hide it; the interface does not infer upstream ownership or make repository-discovery requests.

## 04.12.2 — Connected Weaves

Opt-in read consumers use `fromThread` to avoid activating previously dormant Filter `thread` settings. The interface calls both Thread. The standard embed loader owns one published-only registry and optionally connects Fabric collection markup; custom controllers share their own registry. Multiple random results are opt-in; the old one-result return contract remains unchanged. Fields can already be accessed individually from ordinary record objects without a new template language or data endpoint. See [Connected Weaves and Fabric](connected-weaves.md). The design charter is unchanged.

## 04.12.3 — Weave presentation

Presentation is optional and independent of behaviour. Block is the unchanged default, Inline and Compact are CSS-based modes, and headless is a read-only developer integration with explicit result/status callbacks and draw. No new Widget object, hidden Input or arbitrary HTML generation. A placement can override the saved visual mode. Preserve mounted controls on style-only configuration updates. See [Weave presentation](weave-presentation.md).

## 04.13: Optional theme contracts

[Theme contracts](theme-contracts.md) describe settings, Field roles and Thread declarations without executing theme code. Project overrides are per theme, merged into the existing manifest draft. Legacy themes and JavaScript settings remain valid. Declarations are not runtime Thread instances. HTML bindings, layouts and composition are separate future work.

## 04.13.1 — Fabric composition

Author HTML, not a new expression language. Binding scopes are explicit, non-interactive fragments; native templates repeat data into an owned results container. The shared renderer escapes values and validates destinations. Publication expands named partials and renders initial results; the standard embed loader enhances them with the same Thread registry. Named layouts are theme-scoped in String presentation. Configuration categories are hidden behind one contextual panel; presentation settings may remain directly visible. The existing charter is unchanged.

04.13.2: Regions hold ordered saved-Weave IDs, not arbitrary rich content or a new builder. Native disclosure sections share the Workbench spacing tokens. Reference themes expose actual CSS-backed settings.
