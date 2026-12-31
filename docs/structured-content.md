# Structured lists and internal references

A Structured list groups repeated typed values inside one Knot. A recipe might contain ingredients, each with a name, quantity and unit. A bibliography could contain title, author and year. Ordinary Lists still contain text items and do not change.

## Define the group

Open a String's Fields, create a Structured list, and expand Item Fields. Define the subfields and an optional Item presentation pattern. Use stable, lowercase keys. Subfields may be Text, Text area, Number, Boolean, Date, Select, Reference, URL or Image. Each item can have its own typed value; no nested lists, relations, Markdown or conditional subfields. Defaults and advanced Reference display/filter options can also be set in Source. Example schema fragment:

```yaml
- name: ingredients
  label: Ingredients
  type: structured-list
  required: true
  itemFormat: '{quantity} {unit} {ingredient}'
  fields:
    - name: ingredient
      type: text
      required: true
    - name: quantity
      type: number
      min: 0
    - name: unit
      type: select
      options: [g, ml, cup, tbsp, tsp, pinch]
- name: method
  label: Method
  type: markdown
  internalReferences: true
```

The item format is plain text with `{field_key}` placeholders; it is not executable. In the Structured list editor, Boolean subfields and schema flags such as Required and Whole numbers only appear in a separate **Options** section beneath the value inputs, rather than occupying an input-grid position. An omitted format joins nonempty subfields in order. Empty placeholders disappear and spaces collapse; punctuation and grammar are the author's responsibility. Use decimals for fractional quantities (0.5 for half); the core does not convert units or pluralise them. A Reference subfield stores the target Knot ID and renders its configured display label. Its target String and referenced Knot must exist. Relations can invert top-level References or one-level Structured List item References (since 1.5.0-alpha.2). Additional paths are matched with OR; a child is counted once per owner.

## Edit a Knot

Enter each ingredient's ID when adding it (for example `flour`), or let Knott generate one. ID keys must start with a lowercase letter and use lowercase letters, digits, underscores or hyphens. They are unique within their list, not across the project. Changing the ingredient's label, quantity or order leaves its ID unchanged. Use the same ingredient twice with two different item IDs when needed.

```yaml
id: pancakes
ingredients:
  - id: flour
    ingredient: plain flour
    quantity: 1
    unit: cup
  - id: milk
    ingredient: milk
    quantity: 250
    unit: ml
method: |
  1. Mix [[ingredients.id=flour]].
  2. Add [[ingredients.id=milk]].
```

A required Structured list must contain at least one item. Required subfields must be filled in every item. The editor has explicit add, move and remove controls. Removing a subfield from a schema with existing stored values is rejected; reconcile the records in Source or through the API before changing the schema. No data is silently dropped. Use new fields rather than converting legacy Lists in place unless you have planned the data conversion.

## Reference values inside Markdown

Enable **Internal Field references** in the Markdown Field settings. The editor adds an Insert reference action. Search by Field label, item label, subfield label or stable key, then choose a result. Suggestions use three compact columns—Reference, Source and Part—so the item, its Structured list and the selected subfield remain distinct. Long values truncate within their columns; the full reference syntax remains available as a tooltip. Enter selects the first match; arrow keys move between results. Escape closes the picker without changing the Markdown. You can also type the syntax directly:

| Syntax | Resolves to |
| --- | --- |
| `[[servings]]` | The current Knot's servings Field |
| `[[ingredients]]` | Formatted list items separated by semicolons |
| `[[ingredients.id=flour]]` | The flour item's formatted text |
| `[[ingredients.id=flour.quantity]]` | The flour item's numeric quantity |
| `[[ingredients.id=flour.unit]]` | Its unit |
| `[[ingredients.id=flour.ingredient]]` | Its ingredient name |

The grammar is `[[field]]` or `[[source.id=value.output-field]]`, with the last part optional. Only `id` matching is supported. This is a reference to the current Knot, not a query, not a cross-Knot wiki link, and not arbitrary nested traversal. Markdown and computed Relations cannot be reference targets. A defined but empty optional value renders empty. Unknown Fields, items and subfields are visibly marked in Preview and block saving/publishing opted-in Markdown. Fix references before deleting items. Write `\[[literal]]` or use inline/fenced code to display syntax literally. Markdown Fields without this option retain their existing behaviour. In the Knots table, enabled Markdown with references is displayed as a compact, single-line preview, with resolved values highlighted and unresolved tokens marked. Search also matches resolved text; source and detail editing retain the original syntax. Inline code and escaped references remain literal.

## Fabric and custom interactions

A bound Structured list renders a list of formatted items in a block element. The same reference resolver renders Markdown in static output, source preview and generic detail views:

```html
<article data-knott-knot="current">
  <section data-knott-field="ingredients"></section>
  <section data-knott-field="method"></section>
</article>
```

Use `data-knott-as="text"` for a semicolon-separated summary. The list emits `data-knott-item="ingredients.id=flour"`; internal reference spans emit `data-knott-reference` and `data-knott-target`. A theme can use those markers for highlighting, checklists or local serving adjustments. They are not automatically clickable links: the theme controls presentation and interaction. Import `formatStructuredItem`, `structuredText`, `resolveInternalReference` or `referenceSpecs` from `knott/core/structured-list.js` when authoring custom controllers. Resolved text is escaped before HTML rendering; do not interpret it as markup.

Structured lists support empty/filled conditions. Native Filter controls do not yet filter individual subfields, and native Input Weaves do not provide a repeated-group editor. Use Workbench for group editing; configured structured defaults or API-supplied values still undergo core validation. Native Input forms require any omitted required structured value to have a valid default or supplied value. Read Weaves use scalar result labels. Neither scaling nor shopping-list generation is a generic core operation.

See [Fabric composition](fabric-composition.md) and the [Data API](api.md).
