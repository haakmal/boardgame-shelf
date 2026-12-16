# Loom

Open `/knott/` and select **Loom** in the header, or open `/knott/?view=loom`. It is a complete workspace beside Workbench. Switching views keeps both unfinished forms in memory. Save before closing the tab or reloading.

For copyable filters, counters, shortlists, visitor controls and a less-played picker, see [Weave recipes](weave-recipes.md). The guide shows which configurations Loom can edit and which interactions use a small custom JavaScript module.

[Input](#input-forms) creates or updates local drafts through a form, button, number entry, text area or toggle. [Weave patterns](weave-patterns.md) explains custom controls and navigation from a String when a page needs more than the built-in components.

## Make a weave

1. Choose **New weave**.
2. Give it a **Name**, choose a **Type**, and select its **String**.
3. Add optional **Conditions**, or choose a **Control** and destination for **Input**.
4. Set the button label where relevant and try the preview. Input previews validate or simulate changes without saving data.
5. **Save** the configuration as a browser draft.

| Type | Output |
| --- | --- |
| Randomiser | A button that picks one or more distinct matching records |
| Filtered list | All matching records |
| Counter | The number of matching records |
| Input | A form or compact control that adds or updates a knot as a browser draft |
| Filter | Interactive controls contributing to a named Thread |
| Reference matcher | Ranked coverage of selected reference IDs |

Type controls the output; Conditions choose which records it uses. New weaves start as Randomisers. For a game picker supporting four players, use Available **is** Yes, Minimum players **is at most** 4, and Maximum players **is at least** 4. The result label inherits the String's primary field. Numeric, date and Boolean conditions keep their types.

The preview uses the same component as the website, with writes disabled. It reads saved local data drafts and the current weave configuration. Save a record in Workbench before testing that record's changes in Loom. Picking a result does not record a play. Input actions check the proposed values or show a simulated result without creating or updating a knot. Preview links open a new tab; eligible clean URLs need a published or locally built site.

Changing Type preserves the name, String, conditions, selected knots, result label and saved ID. Button text is available for Randomisers and applicable Input actions.

## Filter Weaves

Choose **Type → Filter** for a visitor-controlled Thread. Name the Thread, add one or more schema-aware controls, and optionally add fixed conditions. The preview displays the matching count and sample Knots; clearing the controls preserves fixed conditions. This is separate from Filtered list, and no data is written by a Filter. See the [Filter Weaves guide](filter-weaves.md) for setup, field types, examples and current integration boundaries.

## Reference matcher

Choose **Type → Reference matcher** to rank Knots by coverage of a direct reference or Structured list reference subfield. The target String supplies visitor choices. See [Reference matcher Weaves](reference-matcher.md) for the scoring rules and headless theme API.

## Input forms

Input **Form** controls honour the field schema's optional visibility conditions. Conditions evaluate the current knot, including fixed/default/page-supplied values and unsaved form changes. Hidden fields retain previously stored values and edits; untouched hidden fields are not submitted as blank values. A conditional required field may be omitted from a configured form, but saving is refused if the resulting record makes it visible and its required value is missing. Include controlling fields or supply their values when configuring a restricted form. Explicit compact controls (Button, Number, Text area, Toggle) retain their configured behaviour; visibility is not a permission rule.


Choose **Type → Input**, select its String, then choose a **Control**. The saved YAML keeps `type: form`; an omitted `control` means Form. Existing forms and embeds continue to work.

| Control | Use | Saves on the website |
| --- | --- | --- |
| Form | Add or update an entry through selected fields | Save |
| Button | Add an entry with supplied values, or adjust a number | Click |
| Number | Edit one numeric field | Save or Enter |
| Text area | Edit one text, textarea or Markdown field | Save |
| Toggle | Edit one Boolean field | Change |

Loom shows settings for the selected control. Field choices come from the String's schema, including labels, types and limits. A Number or number-adjustment button needs a numeric field; a Toggle needs a Boolean field. A Text area edits text and does not provide rich-text formatting controls.

### Forms and destinations

- **Add knot** creates a new record. Choose fields to show; required values must come from visible inputs, schema defaults or supplied Values. The core creates the ID and any automatic page slug.
- **Update knot** edits selected fields on an existing record. Let the person using the control choose a knot, select one fixed knot in Loom, or take its ID from a named page value. Conditions and selected knots still limit eligible update targets.

Numbers remain numbers, checkboxes store true or false, dates use calendar dates, references select existing knots, and lists use one item per line. An update preserves fields it does not edit, including page metadata. Changing a number through a button applies its Step, normally `1`; use `-1` to decrease it. The value must be numeric or have a declared numeric default, and the field's minimum and maximum still apply.

### Values supplied to new entries

When adding an entry, open **Values**, choose a **Field** and use **Add value**. Its Value source can be a fixed value, **Today** for a date, or a named value provided by the page. Choosing **Schema default** removes that override. Only configured values appear in the section or saved YAML; other fields keep their schema defaults.

A Button has no editable form fields, so defaults and configured values must supply every required value. A Form can show a supplied value for editing or keep it out of the visible fields. Values opens by default for a new-entry Button or a weave that already has configured values.

For example, a Played button can create a Play history entry with Game supplied by the surrounding game page and Date set to Today. One saved weave can serve every game. See [Played button](weave-recipes.md#played-button).

Page values are ordinary data supplied by HTML or JavaScript. They are not expressions, and Knott does not infer an entry from the page URL. Add the named values to the copied section:

```html
<section class="knott-weave" data-knott-weave="played"
  data-knott-context='{"gameId":"azul"}'></section>
```

Keep the stylesheet and module script from Copy embed. A page showing another game supplies that game's ID. For a programmatically rendered component, pass `context` to `mountWeave()` as shown in the [Data API](api.md#weaves). Context is fixed for a mount; dispose and remount when the surrounding entry changes.

### Preview and saving

If a weave needs page values, enter temporary examples in its preview. These examples are not saved in the weave or copied into its embed. Missing preview values do not prevent saving a valid configuration; an actual embedded control needs its named values before it can work.

The preview validates or simulates the action without writing drafts. Save the weave configuration, copy its embed and publish it as usual. On the website, controls save in the current browser. Open **Workbench** on the same origin and project path to review and publish those drafts. Localhost and the hosted site have separate stores.

After creating an entry through a Form or Button, use **New entry** for an intentional repeat. Updates keep typed values on errors. If another edit changes the same field, a stale save stops. **Reload entry** replaces current input with the newer record; copy anything you need first. **Refresh choices**, when available, updates reference and entry choices without discarding typed values.

Input requires persistent browser draft storage. It does not send visitors' changes to the owner, put a token in an embed or make a Git commit. Standard Randomisers, Filtered lists and Counters continue to read published data. To show immediate local counts beside an Input, a custom page can use one shared draft-aware client for both; see [Input controls and related counts](api.md#input-controls-and-related-counts).

See also [Record a play](weave-recipes.md#record-a-play), [Number adjustment buttons](weave-recipes.md#number-adjustment-buttons) and [Compact notes and availability](weave-recipes.md#compact-notes-and-availability).

## Choose knots and labels

Open **Selection and labels** when the weave needs a shortlist or a different result label. Its chevron points right when closed and down when open. Ordinary weaves use **All matching knots** and the String's default label; the optional panel stays out of the way until needed.

For a shortlist, set **Knots → Choose knots** and check the records to include. Search narrows the checklist by label or ID; it does not change the selection or add a search control to the website. Conditions still apply to the selected knots. For example, choosing Azul and Root with Available **is** Yes picks or lists only the available games from that pair.

Choose at least one knot before saving, or return to **All matching knots**. **Clear selection** also returns to all matches. An unfinished empty selection blocks Save and preview rather than quietly widening the results. Existing YAML with absent or empty `selectedIds` continues to mean all matches.

A selected ID whose record is missing stays visible and selected until you remove it. Missing records produce no results; they are not silently replaced by other knots. Saved selections use stable IDs, so renaming a record keeps it selected.

For Randomisers and Filtered lists, **Result label** chooses the field shown for each result. **String default** follows the String's primary field, while an explicit field remains fixed. Counter hides a valid label control and retains its value for a later type change. An invalid saved field is shown so it can be corrected. Changing the displayed label does not change the result's page URL or Entry only behavior.

Try the preview, **Save**, then **Publish**. The placed saved-ID embed follows the selection and label without new HTML. Selection and labels use the existing `selectedIds` and `display` YAML keys; manual configuration remains supported.

## Place it in HTML

After saving, choose **Copy embed**. **View code** reveals the generated HTML and a path setting. The path is relative to the **source HTML file you are editing**. The publisher adjusts the external stylesheet and script paths for generated pages.

| Source file | Controls | Path to site root |
| --- | --- | --- |
| `index.html` at the project root | Main homepage | `./` |
| `fabric/themes/index/index.html` | Index theme preview and published collection pages such as `/games/` | `../../../` |
| `fabric/themes/index/knot.html` | Individual record pages using the Index theme | `../../../` |

The same theme-depth setting applies to Editorial and Table. Changing a theme's HTML does not change the root homepage HTML. Paste the complete generated embed, including its stylesheet and script, where the component should appear.

For the supplied homepage, open the source `index.html` in your editor or GitHub's file editor. Paste the **complete generated embed** after the page heading and immediately before `<!--knott:content-->`. This places it above the collection. The publisher replaces everything between `<!--knott:content-->` and `<!--/knott:content-->`, so custom HTML belongs outside that region. Edit source files; `dist/` is regenerated at each build.

Commit this HTML edit using local Git or GitHub's file editor. It will be a normal repository commit, but it will not appear as a pending change in Knott's review. The current CMS tracks its managed YAML drafts, not files changed by another editor. Copy embed only copies text; it does not change a page or add an HTML draft. Publish the saved weave configuration as well so the embed can find its ID.

Once the section is placed, changes to that weave's type, conditions, name and button text use the normal Loom Save and Publish workflow. The HTML connection stays in place.

The section refers to a saved configuration:

```html
<section class="knott-weave" data-knott-weave="available-game-picker"></section>
```

The generated HTML loads `fabric/weaves/embed.js`. That small external module imports `createKnott` and `mountWeaves` from its own stable file location, reads the manifest's weave file and renders the named configuration. The publisher can adjust its `src` along with the stylesheet's `href`, so an embed works in the source theme preview and generated collection page. It does not contain a token or repository credentials. Several sections can share a page; one stylesheet link and one module loader are sufficient.

Renaming a saved weave or changing its Type keeps its ID. Save and Publish, then reload the website. The existing section reads the new configuration without copying new HTML. Saved configuration must be published before the public loader can find it. Read-only components use published data. Input controls use a separate draft client for their editable records and share Workbench's draft storage.

**Copy embed** becomes available when the form is saved and valid. Clipboard access may be unavailable in some local browser contexts; the code is selected for manual copying instead.

## Appearance and example

The theme owns placement and appearance. The optional `fabric/weaves/style.css` supplies the same flat component used in the preview. Override `.knott-weave`, `.knott-weave-title`, `.knott-weave-selection`, `.knott-weave-status` and `.knott-weave-action` in a theme stylesheet.

Compact Inputs add `.knott-weave-input-button`, `.knott-weave-input-number`, `.knott-weave-input-textarea` or `.knott-weave-input-toggle` to their shared `.knott-weave-form` element. `.knott-weave-value` styles an adjustment's current number and `.knott-weave-toggle` its checkbox label. Keep the ordinary HTML labels, focus and save feedback usable; see [theme hooks](fabric.md#weaves).

The Loom uses plain text for context labels, headings and field labels. Icons mark actions and help controls. The Preview and Conditions hints open below their headings, keeping the heading and help control in place.

Open `/fabric/examples/weaves/` for a small example: the first saved randomiser above its collection list. This example reads files, so local browser drafts must be exported into the project, or committed and pulled, before they appear. Build first if you want clean detail-page links to open locally.

An ordinary record result links to its page. **Entry only** records and Strings with Pages disabled appear as plain text. The weave still receives their data.

## Saving and removing

Save stages the manifest's configured weave YAML, normally `fabric/weaves/saved.yaml`. Publish reviews it alongside other saved files and commits it through the existing workflow. Unsaved form changes are not part of that review. Switching workspaces does not save or discard anything.

Changing to a different saved weave or choosing New asks before discarding an unfinished form. **Discard** reloads its saved draft. **Delete** stages removal of that configuration; after publication, placed embeds for that ID show that it is missing. Remove those sections from your HTML, or restore the configuration. Knott does not scan arbitrary handwritten HTML or JavaScript for references.

If the same weave changed elsewhere, Save leaves your form intact and asks you to reload its saved version. Malformed saved YAML is reported without replacing the file.

Older embeds containing a `data-knott-config` JSON block keep their copied settings. They remain supported; use Copy embed from this Loom to replace one with a saved-ID connection.

Named embeds copied before 03C.2 used an inline script containing relative imports. Those imports could break when a theme template moved to a generated URL. Apply 03C.2, set the source-file path in View code and replace the complete old block with newly copied code. Working embeds in ordinary HTML can remain as they are.

## Page-context conditions (04.4)

For a condition that compares a field to the page, choose **Value source → Page value**, then enter its name. The Preview values area accepts temporary values. They are not saved with the weave. The standard embed loader resolves `knotId` and `stringId` on published record URLs using the configured route and actual record ID (including custom slugs). Explicit `data-knott-context` values override inherited values; custom JavaScript mounts can pass `context: {knotId: record.id, stringId: name}`. A missing named value produces an error, never an unfiltered list. Ordinary source pages have no automatic current knot.

For inverse lists (e.g. owned expansions), make a Filtered list targeting Games. Add Expansion is Yes, Base game is Page value `knotId`, and optionally **Hide when no results**. Place the saved weave in the record template once. Entry-only results appear as unlinked labels. Empty previews remain visible to aid setup; website output hides only genuinely empty results, not errors.

```yaml
filters:
  - field: base_game
    operator: eq
    context: knotId
hideEmpty: true
```

Use either `value` or `context` on a condition, never both. Existing fixed conditions require no changes. Standard read-only embeds continue to use published data; draft-aware custom mounts such as Boardgame Shelf can share the draft client.

### Direct Push for live Input weaves

Input still saves a browser draft first. A connected editor can opt into direct Push in **Knott → Publishing → Repository**. When one saved action can safely be isolated, Push commits its String data file to the displayed repository and branch. It does not publish unrelated drafts. A missing or rejected token, changed remote data or uncertain outcome retains the draft and shows feedback; review complex changes in Workbench. Loom preview never writes or shows an active Push action. The project-wide Workbench interface gate is independent of this GitHub authorization.

## Connected Weaves (04.12.2)

Randomisers, Counters and Filtered lists have an optional **Thread** field; leave it blank for the established independent behaviour. Use the same source String and name as a Filter. Randomisers have **Results per draw**, defaulting to one. Individual Loom previews apply local conditions to the full String; placed Weaves share the page’s Thread. See [Connected Weaves and Fabric](connected-weaves.md). Input remains independent.

## Weave presentation (04.12.3)

Choose Block (default), Inline or Compact in Presentation. Save and publish to update placed embeds; HTML can override a single placement. See [Weave presentation](weave-presentation.md) for CSS hooks and the headless developer API. Existing behaviour and Input feedback are unchanged.

## Discover Threads

The Thread chooser shows compatible declared Threads from the active theme and saved Weaves. Custom names remain possible; declarations do not establish a persistent Thread or guarantee a live page placement. See [Theme contracts](theme-contracts.md).
