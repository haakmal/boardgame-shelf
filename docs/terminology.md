# Knott terminology

Use this vocabulary consistently in the interface, documentation and new public APIs. Keep established technical identifiers and stored data keys unchanged. Use singular nouns for one object, plurals for collections of objects. The textile metaphor describes the architecture, not every action in the interface.

| Term | Meaning |
| --- | --- |
| Knott | The complete CMS. The visual wordmark remains knott. |
| String | A structured, named collection of Knots. The source of truth for its content is YAML. |
| Knot | One record within a String, with a stable ID and typed fields. A Knot need not have a page. |
| Field | A typed property of a Knot, defined by its String schema. |
| Workbench | The environment for managing Strings, Knots, Fields and Presentation. |
| Loom | The environment for configuring and previewing Weaves and Chains. |
| Chain | A composition of named stages connected through typed inputs and outputs. |
| Settings | The workspace for local preferences and project configuration. |
| Weave | A saved or inline reusable operation on data; can display results or accept explicit input. |
| Thread | A named, temporary shared view of one String that connects Weaves and Fabric components at runtime. It is derived, not a second data store. |
| Page | An authored destination with a stable ID, route, content or component sources and layout. |
| Fabric | The authoring workspace and public presentation layer: Pages, navigation, saved Threads, themes and placed components. |
| Theme | A reusable visual and structural system for Fabric. |
| Presentation | Existing String-level display settings and, in later releases, ways a Weave can be placed or shown. |

## Thread vocabulary

A Thread has one source String. Multiple Threads may use the same String independently. A contributing Weave adds or clears its own conditions; a consuming Weave or Fabric view uses the matching Knots. A consumer's additional restrictions do not alter its Thread. The name `Thread` replaces the proposed term `Scope`; there is no new `scope` configuration format.

Threads are derived views, not relations, independent collections or write targets. Since 1.1, a saved Thread can persist its fixed definition; visitor filter state remains temporary and Page-local. The Thread's ID is a connection name. 04.12 establishes the foundation API; 04.12.1 adds contributing Filter Weaves. 04.12.2 adds consuming Weaves and declarative Fabric connections. The visible term is Thread; stored `thread` identifies a Filter contribution target and `fromThread` identifies a consuming read Weave, keeping dormant Filter settings inactive.

## Weave vocabulary

| UI label | Meaning | Stored type |
| --- | --- | --- |
| Filtered list | Display matching Knots | `filter` (existing) |
| Counter | Count matching Knots | `counter` (existing) |
| Aggregate | Read-only grouped, numeric or relational calculations, with independent visualisation | `aggregate` (1.2) |
| Randomiser | Choose one or more distinct matching Knots per draw | `randomiser` (existing) |
| Input | Explicitly add or update Knots using existing controls | `form` (existing) |
| Filter | Live controls contributing conditions to a Thread | `filter-controls` (04.12.1) |

Retain Form, Button, Number, Text area and Toggle as Input controls. The distinct Filter type must not reinterpret existing Filtered list configurations. Inline, block, compact and headless describe Weave presentation, not new kinds of stored objects. Widget can be used as an ordinary descriptive word, not a second object or manager. Keep familiar actions such as Search, Filter, Sort, Save, Publish, Commit, Preview and Reset in plain language.

See [design charter](principles.md), [Threads](threads.md) and [capability baseline](capability-baseline.md).

**Weave presentation** — Block, Inline or Compact describes the visual arrangement of the same Weave. Headless describes an explicit developer-owned read integration, not another data entity or saved mode. Retain Weave rather than Widget as the canonical term. See [Weave presentation](weave-presentation.md) and [Aggregate Weaves](aggregate.md).

A **Theme contract** is optional declarative metadata for a theme. A **Field role** maps a presentation purpose to an existing Field; it neither creates nor renames a Field. A **Thread declaration** advertises a name and source, not a persistent runtime Thread. See [Theme contracts](theme-contracts.md).

**Region** — a named theme-defined placement area for ordered saved Weaves. It is not a new content object or persistent Thread.
