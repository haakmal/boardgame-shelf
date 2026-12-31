# Contextual Inputs — 1.5.0-alpha.1

A contextual Input is an ordinary create Form with an optional related selection. It adapts to a Reference supplied by the page, a fixed/default value or a form control. The selected records are stored inside the new Knot, not as separate events. There are no automatic writes, new Field types, Watchers, loops or background jobs.

## Configure a relationship

Use a disposable project or a separate local test branch. In Advanced experience, create or reuse:

- Games: `base_game` (Reference to Games), `expansions` (computed Relation from Games through `base_game`, optionally restricted by the existing Expansion and availability Fields). Use actual field keys and existing Relations; do not duplicate them.
- Play history: the existing `game_id` Reference to Games, and an optional Structured list `expansions_used`. Define exactly one item Field `game`, type Reference to Games, Required. The list itself must remain optional, with no nonempty default or field visibility rule. Existing records do not need any edits.

Illustrative schema fragment for Play history:

```yaml
- name: expansions_used
  label: Expansions used
  type: structured-list
  fields:
    - name: game
      label: Expansion
      type: reference
      string: games
      required: true
```

In Loom, select a new Input, Form, Add knot, Play history. Include Game, Date, Players, or supply Game via a named Page value and Date via Today, leaving Players shown. Under Related selection, choose **Expansions used — Game / Expansions** (labels depend on your schemas). Initially select None or All. A blank selection is a valid base-only session. Preview with a game with and without expansions. Selecting a different game resets the choices for that game; the previous choices do not carry across. Save the definition only on the test project. Preview does not write records.

For example:

```yaml
- id: record-contextual-play
  name: Record a play
  type: form
  source: plays
  fields: [players]
  values:
    game_id:
      context: gameId
    date:
      preset: today
  relatedSelection:
    field: expansions_used
    via: game_id
    relation: expansions
    initial: none
```

Use the actual String/Field IDs. For a self-contained test form, include `game_id` in `fields` and remove its supplied value. A Page value only works on a Page or embed supplying it. This checkpoint does not modify Boardgame Shelf's existing custom Played controller; test as a separate Input or an ordinary saved Weave mount. The current play logger and existing statistics still use the top-level Game Reference. Nested Reference inversion and participation counting, plus the theme integration, belong to alpha.2. Do not record extra play events for expansions.

The saved record contains one optional list, e.g. `expansions_used: [{id: item-1, game: azul-extra}]`. The item ID is scoped to its parent list. Explicit empty lists mean none selected for a new session; old absent fields are unknown, not inferred. Workbench can edit these values using its existing structured editor. The native contextual Input is create-only; general repeated-group editing and update-mode contextual Inputs are deferred.

## Validation and storage

Only candidates matching the configured Relation conditions and the item Reference's selection conditions are offered. An invalid/missing Relation or unavailable controlling Reference fails closed. A selection no longer eligible at submission blocks saving; Refresh choices preserves selected unavailable IDs for explicit removal and keeps unrelated input. Revalidation uses the client's effective records immediately before normal record validation and creation. It is not an additional cross-collection transactional predicate for a concurrent change between validation and commit. Normal record/reference checks still apply. An empty related list is explicit; no related Knot is modified. Preview writes nothing. A successful submit creates one Knot through the existing writer: repository drafts or direct device storage. Existing visibility rules still retain hidden scalar values; the contextual selection resets only when its controlling Reference changes. Configuration in Basic is inspect-only; runtime is identical.

## Vitals study

Start the development server and open `/knott/tests/contextual-vitals.html`. The test is not published by normal site publication. It uses a dedicated fictional dataset (`vitals-contextual-alpha1-fixture`) and the existing `openDeviceProject` entry point. Choose Paired reading to reveal a second required numeric Field and two context choices; choose Single reading to hide them. Enter fictional values, save, check the reactive count and last record/provenance, reload, and record another. Use New entry between different measurements. A failed save should retain values and selected context. Remove fictional test dataset only removes that named database; it is not a production data reset. No protected server, real measurements, final Vitals schema or report in this checkpoint. The existing offline portability fixture uses a new explicit shell version with an updated asset closure; no records are cached. Do not clear existing browser storage to refresh assets.

## Participation and collection Actions (alpha.2)

Use a Relation on the participating String to find the saved sessions. Select the ordinary Reference and enable the Structured List item path under Also match. Keep it unfiltered for lifetime counts. For a Chain, edit an explicit create-button Action and enable a compatible Structured List under Collection values; name its connection, then connect a Filtered list or Randomiser records output from the referenced String. Records are mapped to stable local item IDs, duplicates removed, and current eligibility checked before saving one Knot. No implicit Action loop or automatic execution. Preview remains non-writing. The first version supports a list containing exactly one required Reference subfield; arbitrary nested mappings and multi-record mutations remain out of scope.

The separate fictional Vitals study at `/knott/tests/relational-vitals.html` shows total observations and context participation. Its database key differs from alpha.1, so it is not a migration test. Use fictional data only.
