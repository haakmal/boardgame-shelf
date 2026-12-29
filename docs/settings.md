# Settings and workspaces

Workbench, Loom, Fabric and Settings share project context. Open Settings from the site menu; the main navigation is reserved for the three authoring workspaces. Switching preserves mounted unfinished editing forms. Local preferences do not create publication changes; project configuration must be saved and published.

| Section group | Responsibility |
| --- | --- |
| Local | Preferences, Accessibility, Login |
| Website | Appearance, Content, Connections, Regions, Field mappings, Advanced |
| Project | Repository, Publishing, Configuration, Drafts, Updates |

Website sections are populated by the selected theme's contract. Use named Weave and Chain selectors to connect existing configurations. A selector checks declared compatibility; a specific theme may require additional validation at runtime. Use theme value removes an override. Theme selection does not rewrite the authored homepage.

## Local preferences

The appearance shortcut cycles Automatic, Light and Dark. Preferences includes mode, density and accent. Accessibility provides system/high contrast, inverted appearance, reduced motion, text size and typeface. Restore preference defaults and Restore accessibility defaults are independent. These controls affect the authoring application, not Fabric's visual identity. They do not establish WCAG conformance on their own.

## Loom layouts

Desktop Chains, Weaves and Preview can be shown or hidden independently, with adjustable dividers and remembered widths. On narrow screens the three controls become an exclusive view selector. Opening a Chain's Weave switches to Weaves. Hiding a region does not discard its editor or active execution session. A full reload is not a substitute for saving an unfinished form.

Preview has its own Weave / Chain selector. A changed Chain definition invalidates an obsolete execution session. Mobile Settings uses a grouped dropdown rather than a horizontally scrolling sidebar.

## Access and data

Repository connection authorizes GitHub writes. Local login is only an interface gate. Drafts can be exported and restored for recovery; retain a separate backup before changing browsers or clearing site storage. See [Publishing](publishing.md) for review and conflict handling and [Releases](stable-releases.md) for checked code updates.
