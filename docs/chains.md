# Chains

A Chain composes independent inputs and reusable operations in a temporary execution context. Unlike a Thread, which shares the matching records from one String, a Chain maps named outputs to downstream inputs. The same upstream value may feed multiple stages.

## Author in Loom

Open Chains. Create a Chain, then Add stage → Input, Selection or Saved Weave. A saved Weave is copied into the Chain: its stage configuration can differ from the standalone Weave without modifying the original. Click the stage name to configure its connections and settings, or its Open Weave icon to edit the Weave in the Weaves region. Apply stage changes and Save Chain to stage the definition. Its ID stays stable. Saved definitions are project-owned (`fabric/weaves/chains.yaml` by default).

Use the ordering arrows to change presentation order; connections remain explicit. The editor checks missing and incompatible inputs, String-scoped references and dependency cycles. A later-stage dependency is a warning, not an implicit remapping. Edit or remove obsolete connections before saving.

## Example: choose and record a game

| Stage | Input connection | Output |
| --- | --- | --- |
| Player count (Number input) | User value | value |
| Date (Date input) | User value | value |
| Eligible games (Filtered list) | players from Player count.value | records |
| Draw games (Randomiser) | collection from Eligible games.records | records |
| Choose game (Selection) | collection from Draw games.records | id |
| Record play (create-button Input Action) | game from Choose game.id; players and date from independent inputs | record, id |

Create the Filtered list with minimum players ≤ `players` and maximum players ≥ `players`, supplied as Page values. Enable the connected collection on the Randomiser. Add the Selection for the same Games String. Configure the Action's supplied Values as Page values for the game reference, player count and date, using the actual fields in your Plays String. Save the Chain. A draw quantity may be fixed or connected to a separate Number input.

In Preview, switch between Weave and Chain. Test without saving validates an Action without staging a record. Stage records is an explicit writing session; confirm the Action and inspect Workbench before publishing. Changing an input invalidates its downstream results, including an old selection. Unrelated inputs survive. Resetting a session does not undo already staged changes.

## Present in Fabric

Loom preview is for authors; Standard embedding is a website-facing component without authoring diagnostics. Copy the saved embed from Loom. A root-page example:

```html
<section data-knott-chain="your-chain-id"></section>
<script type="module" src="./fabric/weaves/embed.js?v=1.0.0"></script>
```

Use the actual Chain ID and paths relative to the authored HTML. The theme can style the shared Chain presentation. A writing Action requires a durable draft writer and explicit confirmation. It stages records rather than automatically publishing them.

Headless presentation mounts no authoring or website UI. A theme opens a saved session and supplies context values, executes read stages, makes a selection, and explicitly executes an Action. Read-only is the default. See the [runtime reference](../fabric/weaves/README.md) for the exact API, including `openSavedChainSession`, `setInput`, `run`, `choose`, `execute`, `snapshot`, `reset` and `dispose`. Do not bypass dependencies or assume that every theme supports arbitrary Chain shapes. Boardgame Shelf 01.15 is a companion example of direct play logging and a separate read-only picker.

## Consequential Chains (1.5.0-alpha.4)

Advanced Loom also offers Add Watcher. It is the first stage of a local event-driven Chain, with typed event outputs and fixed conditions. Subsequent deterministic reads and create Actions execute only after a matching new record event while the placed Chain is explicitly enabled. The Loom test simulates an existing sample without saving. No interactive Input/Selection, Randomiser, page Thread, cascading Watcher, scheduling or durable background queue. Manual Chains continue unchanged. See [Record events and Watchers](record-events.md#consequential-chains) for setup, semantics and the device-backed Vitals fixture.
