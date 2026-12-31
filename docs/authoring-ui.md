# Authoring UI contract

Knott has one authoring interface, not separate Basic and Advanced applications. Experience is a browser preference; it never changes project data, runtime behaviour, publication, storage, or access control.

## Shared conventions

| Element | Rule |
| --- | --- |
| Workspace structure | Use the same pane heading, section heading and field label hierarchy. Use shared relative typography and spacing tokens. |
| Workspace actions | Group creation, primary save, discard and removal in the established top toolbar. Keep subordinate add/remove actions next to their own list. |
| Buttons | Primary actions use the accent; secondary actions use the shared faint border. Use compact natural-width controls. |
| Labels and icons | Labels are plain text. Use existing icons for actions and meaningful type identifiers; do not add decorative icons to field labels. Icon-only controls require accessible names and tooltips. |
| Toggles | Reuse the shared inset selected state, not a second button style. Expose selected state semantically. |
| Checkboxes | Use the shared checkbox and checkbox-label rules; preserve 16px dimensions and prevent flex shrink. |
| Ordered lists | Use the Chain row pattern: separated entries, consistent type icon/secondary italic type, compact ordering controls and owned connection controls. |
| Pickers | Use grouped native select controls and existing option groups. Preserve stable IDs; category headings are not selectable. Native popup appearance varies by platform. |
| Mobile | One active editing pane; native selectors, aligned controls and at most two toolbar rows where practical. Avoid fixed-height list overlap. |
| Feedback | Short, actionable language. Keep loading icons aligned when progress appears. Do not use colour as the only status indicator. |
| Appearance | Use existing accent, light/dark, contrast, type scale, density and motion preferences. No new visual theme or one-off CSS unless necessary. |
| Accessibility | Preserve focus, accessible names, keyboard operation, unsaved-edit guards and reduced-motion behaviour. |

## Progressive disclosure

`knott/workbench/experience.js` is the central capability registry. Use its named capabilities to decide whether to offer new authoring actions and specialised configuration. Do not duplicate the Basic/Advanced classification in individual controllers. Unknown capability names are programming errors, not a reason to remove existing data.

The preference is stored locally per project URL. A missing or invalid preference defaults to Advanced. Do not infer that a browser without storage is a new project. A future starter/onboarding flow may deliberately choose Basic.

When implementing disclosure:

- Existing advanced objects remain identifiable wherever referenced. Preserve their IDs, values, links and component order. Offer a clear route to Advanced for specialised editing.
- Preserve unexposed properties when saving an otherwise editable record or configuration. Do not build a reduced replacement object that drops hidden keys.
- Keep mounted unfinished forms and drafts intact. Do not reload the document to switch level or discard an edit silently.
- Keep existing page rendering, Weave execution, Chains, relationships, conditions, Threads and publication independent of experience.
- Keep settings needed to operate or recover a project available at both levels, including accessibility, repository/publishing, drafts and updates. Future storage and backup controls remain essential.
- Treat the preference as presentation, never authorization.

## Workbench disclosure policy

Basic keeps Strings, Fields, Knots, References, structured lists, Markdown, record Source, ordinary field ordering and column/page layout controls. New multi-selection and sequential editing are Advanced. An already active selection remains available until explicitly exited; no pending bulk or sequential edit is silently discarded. New Relation definitions and schema Source editing are Advanced; existing Relations remain in the schema list and record forms, with a read-only definition inspector in Basic. Open editor controls are not rebuilt when changing the preference. Reopen the inspector to apply the new visibility. Saving other Fields retains the full schema, including hidden Relation options. These are authoring conventions, not security restrictions.

## Loom disclosure policy

Basic authors Counter, Filtered list, Randomiser, Input and Filter. All existing saved Weaves retain their grouped picker entries, IDs and previews. Aggregate, Reference matcher and existing Weaves with page-value bindings are inspect-only in Basic. Chain authoring and Chain previews, new page-value bindings, custom consumer Thread names and developer embed source are Advanced. Basic Filter producers retain their required Thread name; ordinary consumers can select a known connection or retain an existing name. Copy embed remains available (manual selection fallback if clipboard access fails). A change of level does not write or remount a dirty Weave or Chain; active stage editing must be exited before applying the new level. Basic and Advanced have independent pane layouts, so mobile or desktop Chain preferences are not lost. These are authoring conventions, not access controls.

## Fabric and Settings disclosure policy

Basic offers Pages, Navigation and placement of all saved components, including advanced Weaves and Chains. Thread authoring and new or changed Page context are Advanced. Existing Page Thread names and active placement connections remain visible read-only. Basic refuses Page type/source changes that would clear context. Explicit placement removal is still permitted. An unfinished Fabric session retains its existing controls; clean sessions apply the preference immediately. Settings uses the same capability registry for desktop buttons and native mobile options. Connections, Field mappings, Advanced and raw Configuration are Advanced; operational controls, appearance, content, Regions and accessibility remain available. Existing settings drafts are not rebuilt on a preference change. No runtime policies.

## Cumulative UI review ledger

Update this table during each checkpoint. Record concrete findings rather than marking visual checks passed from source inspection alone. Resolve functional/data-loss defects immediately; group non-blocking visual refinements for the final consolidation.

| Checkpoint | Scope | Verified | Remaining visual review |
| --- | --- | --- | --- |
| 1.3.0-alpha.1 | Registry, Experience preference, Settings | Shared formField, existing navigation icon, native select, same local-settings scope and reset convention. Tests cover persistence, isolation, pending website edits and unchanged publication queue. | Browser inspection of desktop/mobile Settings, large text, keyboard focus, dark/high contrast. |
| 1.3.0-alpha.2 | Workbench | Existing Select toolbar, shared native Type picker and read-only formField controls; Basic hides new selection, Relation creation and schema Source editing. Existing Relation fields, record Source, pending inspectors and active selection sessions are preserved. No new CSS. | Browser review: toolbar spacing after Select hides; Relation inspector, keyboard navigation and long labels, source/form tabs, 320–768px, large text and dark/high contrast. |
| 1.3.0-alpha.3 | Loom | Shared native Type and grouped saved-Weave pickers, existing pane switches, headings, fields and actions. Basic exposes common Weaves, known Thread connections, read-only advanced definitions and Weave previews. Advanced layout state and unfinished sessions retained. No new CSS. | Browser review: hidden Chain switch and preview selector, mobile toolbar alignment, grouped picker, read-only advanced inspector, keyboard focus after switching, 320–768px, large text and dark/high contrast. |
| 1.3.0-alpha.4 | Fabric and Settings | Shared toolbar, section switches, grouped pickers, existing placement checkbox dimensions and read-only fields. Basic retains Pages, Navigation and saved components; advanced context is inspect-only. Native Settings menu and desktop buttons share the same availability. No new CSS. | Browser review: two-section toolbar on mobile, disabled connected checkboxes, read-only Page Thread, grouped Settings menu and keyboard focus, sticky navigation, dark/high contrast and large text. |
| 1.3.0 | Consolidated review | Source-level review of shared toolbar, headings, grouped selectors, checkbox rules and experience transitions. Native radio comparison uses shared tokens, selected text, visible focus and narrow-screen stacking. No general restyling. | Compare all workspaces in both levels at 320, 375, 768 and desktop widths; long names, keyboard navigation, light/dark, large text, high contrast and motion off. |

## Experience comparison

Use two selectable native radio columns, with plain-text headings and included-tool rows with checkmarks derived from the registry. Stack at narrow widths and preserve native keyboard selection. Do not use colour alone. Existing advanced objects remain active.

## Release acceptance

Before consolidation, verify Advanced -> Basic -> Advanced with a project containing advanced components, pending website settings, approved changes and unfinished editorial drafts. Check that switching does not stage a project change. Save permitted edits in Basic and compare hidden properties with their original values. Publish an isolated fixture in both levels and compare the generated output. Test mobile and desktop in a real browser; automated DOM and CSS tests do not establish visual correctness.

## 1.4 development review

| Checkpoint | Changes and source checks | Outstanding visual checks |
| --- | --- | --- |
| 1.4.0-alpha.1 | Experience lists included capabilities only, existing check icon, shorter Basic column, same native radio selection. Shared processing spinner and fill use accent; success/error use semantic tokens. No new control patterns. | Desktop and stacked mobile comparison, long labels, all accents/light/dark/high contrast, stable progress and motion off. |

| 1.4.0-alpha.2 | No production interface or CSS changes. Native browser storage test page uses minimal existing editorial conventions; no new workspace controls. | Run native IndexedDB check on desktop/mobile; prior visual checks remain open. |

| 1.4.0-alpha.3 | Existing Input and Chain controls reused; direct saving has concise device-specific status, no publication controls, and unchanged form layout. No production CSS additions. | Test native recording page, reload, failed storage, focus, light/dark and narrow layouts; verify no publication messaging in device mode. |

| 1.4.0-alpha.4 | Standalone disposable portability page uses existing Input/Aggregate renderer, compact labeled native file control, bordered actions, distinct section headings and concise status. Backup/restore and cache removal are separate actions; restore never overwrites an initialized dataset. No production stylesheet or workspace changes. | Browser export/download, file review, restore focus and failure messaging, 320–768px, light/dark, offline activation/reload and home-screen install. |

| 1.4.0-alpha.5 | Disposable server test uses the existing Input/Aggregate runtime, labeled password control, compact bordered actions and explicit sync status. Local recording and server sync are separate actions; no production UI/CSS changes. | Native two-profile pairing, conflict messaging, offline save/reconnect, token focus, mobile spacing, dark/light; final consolidated storage UI still pending. |

| 1.4.0 | Consolidation: existing Settings navigation and headings; informational Storage section in both levels, no migration toggle. Device entry point reuses Input, Chain and Aggregate renderer. No new stylesheet. | Native visual review, phone installation, backup/restore and protected Vitals deployment remain acceptance checks. |

## 1.5.0-alpha.1 — Contextual Inputs

Advanced Loom create Forms expose Related selection only where a compatible optional Structured list, controlling Reference and inverse Relation exist (or an existing configuration must be reconciled). Use the existing field labels, native selects, compact help and checkbox rows. Initially select None/All. No new workspace or stylesheet. Basic inspects contextual definitions without rewriting them; runtime stays unchanged. The recording interface hides empty groups, preserves unrelated values, labels the group, and resets selection on controlling Reference change. Native browser review of focus, long labels, narrow widths, dark/light, error feedback and the disposable Vitals page remains an acceptance task. See [Contextual Inputs](contextual-inputs.md).

### 1.5.0-alpha.2 — relational operations

Reference field selection reuses native controls; Also match uses existing toggles in Advanced relation editing. Basic retains existing paths read-only. Collection values appears in Chain Action editing, uses existing checkbox and connection-name controls, and connects through existing typed ports. Relational chart notes explain overlapping groups; no new visual vocabulary. Verify long path labels, keyboard navigation, preview and narrow layouts in the browser. The source and DOM checks do not establish visual acceptance.

## 1.5.0-alpha.3 — Event lifecycle

No new production Workbench, Loom or Fabric controls. Existing Basic/Advanced visibility remains unchanged. The disposable Vitals event study reuses existing Input and Aggregate components, with ordinary bordered buttons, text status and a wrapping diagnostic event view. Verify narrow/mobile and dark/light layout, keyboard focus, error recovery, and that the event view clears without deleting observations. The diagnostic shows fictional values only, never a production audit log. Native browser review remains outstanding.

## 1.5.0-alpha.4 — Consequential Chains

Advanced Loom adds Watcher to the existing Add stage menu and stage inspector; reuses the eye icon, native selects, typed connections, existing label and bordered action patterns. Basic retains the existing Chain disclosure policy. Watcher preview is a read-only sample simulation, not the manual Chain's Stage mode. A placed Watcher starts disabled and exposes Enable/Stop, a concise text status and latest outcome rows, including partial failures and discarded pending events. No new stylesheet, workspace or global automation settings. Test long String/Field labels, keyboard and dialog focus, narrow widths, dark/light, activation confirmation and status while processing in a native browser. Controller tests verify authoring, saved conditions, simulation, activation and stop, not visual layout. The Vitals fixture uses isolated fictional observations and review entries.

## 1.5.0-alpha.5 — Standalone application review

Vitals is a separate mobile-first, monochrome application shell with flat native controls, explicit visible labels, narrow-screen navigation, separate Record/History/Trends/Report/Storage surfaces, and text-only record notes. Workbench, Loom and Fabric styling and controls are unchanged. Browser/phone layout, native date/time controls, print pagination and offline installation require local visual acceptance.
