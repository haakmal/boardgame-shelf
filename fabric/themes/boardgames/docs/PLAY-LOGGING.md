# Contextual play logging

Boardgame Shelf 01.10.1 · Knott 04.12.3

One Knot in Play history represents one session. A play adds a history entry, not a counter on Games. The same saved Input is used by the shelf/table + shortcut, the chosen game from the picker, and the game detail page. Selecting or drawing a game never writes data. The existing one-click Played recipe remains supported; enabling a player-count prompt is opt-in.

## Check the schema

In Workbench choose Play history → Fields. The starter provides an optional Number field `players`. If missing, create a Number field labelled Players with key `players`, minimum 1, and whole numbers enabled if appropriate. Leave Required off and Default empty to retain older sessions with unknown counts. Do not retrospectively assign counts. Save the schema. Review existing data before imposing a stricter constraint on an existing field.

The theme uses `fields.plays.players` (default `players`). If your existing Number field has another key, merge this role into your existing settings, preserving other roles and settings:

```js
fields: {
  plays: { players: 'party_size' }
}
```

Use the actual field key. The mapped Number field must be distinct from the Game and Date fields and unconditionally visible. The existing Games `minPlayers` and `maxPlayers` roles define known supported counts.

## Option A — explicit Form in Loom (recommended)

Open the saved Played Input in Loom, or create a new Input for testing. Configure:

| Setting | Value |
| --- | --- |
| Type | Input |
| String | Play history |
| Control | Form |
| Action | Add knot |
| Values → Game | Page value, e.g. `gameId` |
| Values → Date | Today |
| Fields | Players only |
| Values → Players | No supplied value |

Set Game and Date values before deselecting those two visible Fields; the supplied values cover their required status. Leave only the Players checkbox selected. The Number input comes from your schema and its label and validation rules. In Preview values, enter a real game ID for `gameId`; enter a count in the form and use Check input. Loom checks ordinary schema validation without writing. Game-specific limits are enforced by Boardgame Shelf at save time, not by the generic Loom preview.

For the starter keys the saved configuration is equivalent to:

```yaml
- id: contextual-played
  name: Record a play
  type: form
  source: plays
  control: form
  mode: create
  fields:
    - players
  values:
    game_id: {context: gameId}
    date: {preset: today}
```

Keep the existing ID when editing. If you created a new Weave instead, copy its actual saved ID from Loom and change only `weaves.played` in `fabric/themes/boardgames/settings.js`. Preserve picker and filters. No second embed is needed.

## Option B — extend your existing Button recipe

Keep Input → Button → Add entry. Add one supplied value: Players → Page value, named `playerCount` (any valid name distinct from the Game binding is allowed). Keep the existing Game and Today bindings. For example:

```yaml
values:
  game_id: {context: gameId}
  date: {preset: today}
  players: {context: playerCount}
```

In Loom Preview values supply a test game ID and count to check the Button. In Boardgame Shelf only, this recipe is adapted at runtime to the same visible one-field Form as option A. The theme does not rewrite your saved configuration or publish a count from a page filter. A generic Button embed on another page still needs its named context supplied by that page. Do not bind Players and Game to the same Page value. Other independent Page values are not supplied by the theme.

## Use and verify

1. Save the Weave and refresh the catalogue in the same browser and project. Publish the saved Weave and any schema changes when ready. If you change settings.js, commit that file as an ordinary Git edit; do not overwrite other settings.
2. Click a game's +, or pick and choose a game, or open its details. The contextual form shows the selected game and Players. No draft is written by opening the action.
3. Enter the actual number of people (not the catalogue's filter value). If the schema has a default it is displayed normally; confirm it or clear it. With an optional Players field you can leave the value blank. The new record uses null for an unspecified form value; older absent counts are retained. Do not enable Required unless the existing history supports it.
4. Select Save draft. Non-positive or fractional counts and counts outside known supported bounds are rejected, with input retained. If only one bound is known it still applies; if neither is known only the positive whole-number rule and schema constraints apply. Inconsistent known bounds require correction or an unspecified count. Validation concerns the new entry, not historical counts. The theme never changes the underlying Games player range.
5. The play count, last-played status, connected history filters and placed counters update using the same draft-aware Knott client. The form stays completed to prevent accidental duplicate submissions. Use New entry to intentionally record another session; the form resets to schema defaults, not the previous session or filter.
6. If Direct Push is enabled, use the ordinary Push action after saving. All existing receipt, credential and conflict protections remain in Knott's Input runtime. A failed push retains the draft. Otherwise publish the draft from Workbench.
7. Open the game's detail page and expand Recent plays. Up to five newest sessions are displayed, with date and recorded player count, or Players not recorded. The original play count includes all sessions, not only these five. The section starts collapsed and retains its open state on history refresh. Older sessions remain in Workbench's Play history String.

## Rollback and troubleshooting

If the theme says Set up Played, verify the mapped Players Number field, the Input's source, Add action, the Game Page value and Today preset. A Form must explicitly select only Players and leave it without a supplied value. A Button with Players as a Page value must use a different name from Game. If the original Button is desired, remove the Players Page value and select Button → Add entry. Retain the actual Game and Today bindings.

Before reverting 01.10.1, restore the previous Button recipe if you changed it to Form or bound Players to a Page value. Remove any new `fields.plays.players` role override from settings.js (older releases reject that role). Keep player-count data already logged. No browser storage clearing or data migration is needed. Publish or export any pending drafts deliberately before changing files in Git.

## Optional headless logging (01.15)

Connect a direct Chain in Settings > Connections > Record play Chain. In Loom, add independent Reference (Games), Number and Date Inputs. Add a saved create-button Input Weave targeting Play history with Page values for Game, Players and Date; alternatively Date may be Today, in which case omit the Date Input. Connect the three values and save/publish. Select the Chain by name. The existing + button and game detail Played area provide the game ID, local date and requested player count. Confirm by selecting Record play. One record is staged locally, never automatically published. Clear the Chain connection to return to the existing Played Weave, including its optional Direct Push behaviour. The longer Filter/Randomiser/Selection Chain belongs under Game picker Chain, not this connection. An incompatible configuration is reported without falling back to a different writer.
