# Structure content

Model what you know before deciding what a website should look like. In the boardgame example, a game and a play session are different things. Keep them in separate Strings so a game can have many recorded sessions without maintaining a second, manually edited count.

## Authoring level

Settings > Experience controls which specialised authoring actions are offered. Basic retains ordinary content and Field editing, References, record Source and layout controls. Use Advanced for multi-selection, sequential editing, Relation configuration and schema Source. Existing Relations continue to appear in record forms. Switching levels does not discard open edits or alter project data.

## Define the Strings

In Workbench, select a String or use its creation action. The starter already provides these two Strings. Open Fields to inspect and modify their schemas.

| Games (`games`) | Type | Example |
| --- | --- | --- |
| `title` | Text, required | Azul |
| `min_players` | Number | 2 |
| `max_players` | Number | 4 |
| `categories` | List | Abstract, Tile placement |
| `available` | Boolean | Yes |
| `notes` | Text area | Quick to teach. |
| `image` (optional addition) | Image | fabric/media/azul.jpg |
| `playing_time` (optional addition) | Number, minutes | 45 |

| Play history (`plays`) | Type | Example |
| --- | --- | --- |
| `game_id` | Reference to Games | azul |
| `date` | Date | 2026-12-15 |
| `players` | Number, optional | 3 |

The Field label is what people read; the Key is what YAML and HTML bindings use. Keep keys stable once they are referenced by a theme or Weave. Add optional image and playing-time Fields only if you need them. Images are paths, not uploaded binary values in YAML: add the image to Fabric through your editor and Git.

## Edit a Knot

Select Games → Knots, choose a record or New knot, and edit in the inspector. Save draft preserves unfinished input locally. Mark ready validates and stages the approved change for review. Source is available for editing YAML; form saves normalise formatting and may discard comments. The following illustrates an individual entry in the Games YAML list:

```yaml
- id: azul
  title: Azul
  min_players: 2
  max_players: 4
  categories: [Abstract, Tile placement]
  available: true
  notes: Quick to teach.
```

Keep `id` stable when renaming the game. Page slug controls its URL, not its identity. Entry only keeps a record in data but removes its page and preview; it does not hide the data from visitors or API calls. The Play history String need not have pages enabled at all.

## References and relations

A session stores the game's ID. A reference displays its readable label but saves the stable ID. For example:

```yaml
- id: session-001
  game_id: azul
  date: '2026-12-15'
  players: 3
```

Reference conditions can limit eligible targets. A computed Relation can reveal matching records without copying them into the game. Use a relation for the sessions belonging to Azul; the number of plays is derived from the history. Unknown player counts in older sessions should stay unspecified. A reference prevents deletion of its target until the reference is removed or changed.

## Validation and conditional fields

A schema defines types, required values, defaults, bounds and supported references. An expansion might need a Base game reference only when Expansion is checked. Configure Visibility on the reference Field; the stored value is retained when hidden. Visibility and page-field selection are presentation conveniences, not privacy controls.

Use a Number for duration and a numeric player range rather than storing `2–4 players` as text. Numeric Fields enable reliable range and maximum-time filtering later. See [schema and visibility reference](../workbench.md#conditional-field-visibility).

## Organise editing and pages

Choose Table or List in Knots, click headings to sort, and set Columns for the editor. In Fields use Order to arrange form fields. Sorting is a browser preference, not stored record order. Workbench column choices do not decide the public layout. String actions → Page fields selects the standard website detail Fields and, when the theme declares them, named collection and Knot layouts.

For the Games String, keep Title as the primary label, categories and player range as summary Fields, and notes on detail pages. In Play history, use the reference label, date and player count. Save schema or presentation changes just like other drafts.

## Inspect the files

`knott.yaml` registers Strings and their paths. The starter stores schemas in `data/schemas/` and records in `data/strings/`. For example, `data/schemas/games.yaml` describes the Fields and `data/strings/games.yaml` stores the Knots. Keep these paths as declared in the manifest. Git tracks their history, not the browser's unfinished form state. Use Settings → Drafts to download JSON backups of unfinished Knots and restore them later to the same project and repository branch. Save your open form first; review any skipped or conflicting entries. This is separate from the approved-file export.

**Reference:** [Workbench controls and Field types](../workbench.md), [data API](../api.md), [next: configure Weaves](weaves.md).

## Repeated structured content

Some collections need repeated groups rather than a plain text List. For example, a boardgame might store several editions, each with a year, publisher and language. Each item in a Structured list has its own stable ID and typed subfields. An opted-in Markdown note can reference `[[editions.id=first.year]]` without duplicating the year. The recipe book uses the same capability for ingredients, quantities and units. See [Structured lists and internal references](../structured-content.md) for schema, editor and rendering examples.

## Editorial tools in 1.0

Use bulk selection for reviewed changes, Quick Add to create referenced Knots from a form, and readable item identifiers in structured lists. Markdown Source and Inline references are alternate views of the same source; Preview renders the resolved content. Save draft preserves unfinished edits, Mark ready validates and stages them. See [structured content](../structured-content.md) and [Workbench](../workbench.md).
