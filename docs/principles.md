# Knott design and development charter

Adopted for 04.12, Threads and Weaves. This is the standing contract for subsequent increments, alongside the [terminology](terminology.md), [capability baseline](capability-baseline.md) and historical [decisions](decisions.md). Changes to the charter require an explicit decision, not an incidental implementation change.

## Purpose

Knott is a lightweight, Git-based CMS for constructing data-driven websites through structured content, reusable interactions and composable presentation. Workbench manages information; Loom configures behaviour; Fabric gives it a public form. Knott is neither a mandatory site generator nor a conventional visual page builder.

## Principles

1. **Data first.** Strings and Knots are useful independently of their presentation. Themes do not own or silently restructure content.
2. **Human-readable source.** YAML is authoritative; compiled JSON, indexes and other optimised forms are disposable generated artifacts. Git holds history; local storage holds drafts. Preserve the exact source needed for conflict review.
3. **Native web technologies.** Ordinary HTML, CSS and JavaScript are the foundation. No mandatory frontend framework, database, application server or new runtime dependency. Editing does not require a build.
4. **Progressive complexity.** A simple site remains simple. Advanced features are opt-in, with sensible defaults and no compulsory migration or setup for existing projects.
5. **Composability.** Reuse schemas, conditions, data APIs and Weaves through documented, small interfaces. Prefer declarative HTML for basic composition and JavaScript for advanced themes. Do not add a general-purpose programming language to saved configuration.
6. **User ownership.** Content, configuration and authored source remain inspectable, editable, exportable and Git-owned. Keep credentials separate. A theme is trusted code, not a security sandbox.
7. **Non-destructive development.** Extend, rather than silently replace, established capabilities. Preserve stable IDs, APIs, embeds, schemas, drafts, routes and customised site files. Agree on any deliberate breaking change before implementation.
8. **Editorial restraint.** Keep controls contextual, accessible and predictable. Workbench and Loom use a restrained grayscale, flat, editorial visual language with clear borders and focus, established status-colour exceptions, responsive layouts and Light/Dark/Automatic. Themes retain their own visual identity; do not impose Workbench styling on Fabric. Use familiar operational language and the agreed textile vocabulary, not decorative jargon.
9. **Explicit behaviour.** Filtering, picking and previewing do not write records or imply publication. Inputs validate and write only through the established draft workflow or explicit authenticated publishing path. A filter's player count is not a recorded play's player count. Published data is public even if a record does not have a page; a client-side interface gate is not server authentication.
10. **Performance by design.** Preserve parsed caches, deduplicated reads, selective DOM updates, deferred hidden-workspace rendering, progressive theme loading and optional compiled data. Share work rather than adding a separate request or filter evaluation per consumer. Clean up subscriptions and reject obsolete asynchronous results.

## Release gates

- **Design contract:** agree terminology, user-visible behaviour, data/API boundaries, backward compatibility and exclusions before implementation.
- **Automated verification:** run the entire existing suite and add focused tests; do not weaken tests to accommodate regressions. Check the documented Node 24 environment. Verify dry-run, hash checks, application, idempotence, preservation and rollback behaviour of the incremental installer.
- **Integration verification:** exercise the shared renderer, source previews, existing embeds, project-prefix publishing, compiled-data fallback and the reference Boardgame Shelf theme. Where available, use a real browser for keyboard, mobile and appearance checks and measure meaningful workloads. State any unverified checks.
- **User acceptance:** confirm the real repository and its GitHub Actions Check and Publish jobs, installed version and deployed behaviour. A release tested only against an archive is a candidate, not a verified production baseline. Resolve any reported failure before advancing that installation to the next accepted baseline.

Deliver checked overlays as TAR and ZIP with release notes, precise installation and rollback instructions and Library copies. Do not replace whole customised repositories or clear browser storage to install an update. See [capability baseline](capability-baseline.md) for protected behaviours.

## Current development boundary

Threads and Weaves (04.12 series) precede the broader Fabric/theming cycle. No separate Thread or Widget workspace, cross-String or chained Threads, persistent visitor filter state, visual node editor, drag-and-drop builder, executable user configuration or third-party plugin system in this cycle. New Filter Weaves and connected presentation are later increments, not part of the foundation release.

## Consequential activity (1.5 development)

The agreed extension is that Knott responds to making rather than replacing making. Prefer derived information over redundant stored records, explicit engagement over autonomous execution, and contextual Inputs over unnecessary Chains. Consequential operations are opt-in and must have observable origins and outcomes. Definitions should retain their meaning across storage modes without silently promising execution capabilities unavailable in that environment. Continuous or scheduled activity is not a prerequisite for a useful Knott application. See [Record events](record-events.md) for the current bounded implementation and its exclusions.
