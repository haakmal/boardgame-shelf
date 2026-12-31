# Settings and workspaces

Workbench, Loom, Fabric and Settings share project context. Open Settings from the site menu; the main navigation is reserved for the three authoring workspaces. Switching preserves mounted unfinished editing forms. Local preferences do not create publication changes; project configuration must be saved and published.

| Section group | Responsibility |
| --- | --- |
| Local | Experience, Preferences, Accessibility, Login |
| Website | Appearance, Content, Connections, Regions, Field mappings, Advanced |
| Project | Repository, Publishing, Configuration, Drafts, Updates |

Website sections are populated by the selected theme's contract. Use named Weave and Chain selectors to connect existing configurations. A selector checks declared compatibility; a specific theme may require additional validation at runtime. Use theme value removes an override. Theme selection does not rewrite the authored homepage.

## Local preferences

Experience offers two selectable comparison columns, Basic and Advanced, listing only the included authoring tools with checkmarks. On narrow screens they stack. The preference is saved in this browser for the current project. Workbench hides new multi-selection and sequential editing entry points, Relation creation and schema Source editing in Basic. Existing Relations remain visible and their definitions are preserved. Open inspectors and selection sessions are retained until closed. Loom offers common Weaves in Basic, hides the Chain pane and advanced page-value configuration, and retains all saved Weaves in its picker. Advanced Weaves and existing page-value bindings can be inspected and previewed in Basic without editing their definitions. Named Filter connections remain available. Unfinished Loom sessions retain their controls until saved, discarded or exited. Basic offers Pages and Navigation, all saved components, and read-only existing Page Thread connections. Thread authoring and contextual configuration remain Advanced. Settings hides Connections, Field mappings, Advanced and raw Configuration in Basic; ordinary Appearance, Content, Regions, access, publishing, drafts and updates remain available. Existing pending settings and advanced values are preserved. Switching levels changes only the local preference. Advanced is the fallback if no valid preference exists. The preference never stages a file or changes the project schema, and its reset is independent of appearance and accessibility. See the [Authoring UI contract](authoring-ui.md) for the development rules and review ledger.


The appearance shortcut cycles Automatic, Light and Dark. Preferences includes mode, density and accent. Accessibility provides system/high contrast, inverted appearance, reduced motion, text size and typeface. Restore preference defaults and Restore accessibility defaults are independent. These controls affect the authoring application, not Fabric's visual identity. They do not establish WCAG conformance on their own.

## Loom layouts

Desktop Chains, Weaves and Preview can be shown or hidden independently, with adjustable dividers and remembered widths. On narrow screens the three controls become an exclusive view selector. Opening a Chain's Weave switches to Weaves. Hiding a region does not discard its editor or active execution session. A full reload is not a substitute for saving an unfinished form.

Preview has its own Weave / Chain selector. A changed Chain definition invalidates an obsolete execution session. Mobile Settings uses a grouped dropdown rather than a horizontally scrolling sidebar.

## Access and data

Repository connection authorizes GitHub writes. Local login is only an interface gate. Drafts can be exported and restored for recovery; retain a separate backup before changing browsers or clearing site storage. See [Publishing](publishing.md) for review and conflict handling and [Releases](stable-releases.md) for checked code updates.

## Storage

Storage identifies the active repository authoring workflow and links to the [device application setup](persistence.md). Device applications are initialized explicitly by their entry point, not by changing an authoring preference. Server synchronisation is optional for a device project. Both authoring levels retain access to Storage.

### Core updates

Knott 1.4.1 restores browser installation from 1.4.0. The new updater can also review byte-verified PNG application icons, web manifests and server modules in explicitly permitted core paths. These files are committed, not executed, by the browser. Ordinary text packages still work. Older installations must first reach 1.4.0 using its checked terminal installer. Install 1.4.1 as the next release before attempting a later byte-aware package. Project content, themes, credentials, workflows and storage remain outside core updates. See the [1.4.1 release note](../knott/updates/1.4.1.md).
