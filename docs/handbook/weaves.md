# Connect interactions

Once the collection is structured, Loom defines what visitors and authors can do with it. Each Weave is reusable, with a stable saved ID. A saved Weave's configuration can be changed without copying its embed again.

## Choose a Weave

| Type | Operation | Example |
| --- | --- | --- |
| Randomiser | Choose matching Knots | Pick three available games |
| Counter | Count matching Knots | Count games matching today's filters |
| Filtered list | Display matching Knots | List cooperative games |
| Filter | Live controls that restrict a Thread | Players, category, available time |
| Input | Explicitly create or update a Knot | Record a play |

Open Loom, create a Weave, choose a String and the appropriate type. Add conditions and select displayed Fields or input targets as required. Preview, Save, then Publish. Preview is not a write, even when testing an Input. Independent read Weaves work with no Thread.

## Share a Thread

Create a Filter named Game filters, with Games as its String and `shelf` as its Thread. Add these controls using the Fields established in the previous chapter:

| Control | Field or Fields | Behaviour |
| --- | --- | --- |
| Value within range | Minimum players, Maximum players | Selected count fits the range |
| Multiple selection | Categories | Any selected category |
| Maximum value | Playing time (optional Number) | Duration fits the budget |

A Thread is a named page-local view of Games. It is created at runtime by the theme or participating Weaves, not by creating a new String. Loom offers known names from saved Weaves and the active theme's declared Threads; custom names are permitted. Use the same name and source throughout. Boardgame Shelf declares `shelf` by default, and its Appearance settings can change that name. A Thread on Play history would be separate.

Several contributors combine with AND; options in one multiple-selection control combine with OR. Blank controls add no restriction. Fixed Filter conditions persist when visitors clear their choices. An empty match stays empty. Visitor filtering does not save data or require another collection read.

## Connect a picker and a count

Create a Randomiser for Games, select Thread `shelf`, set Results per draw to 3, and keep an additional local condition Available is Yes. Create a Counter for Games with the same Thread but without that local condition. Both respond to Game filters; the picker may have fewer eligible records because its local condition affects only its own selection.

For example, four players select Abstract and up to 60 minutes. The catalogue and Counter show every matching game. The picker chooses up to three distinct available ones. Separate draws may repeat; selecting a game does not record a play. The individual Loom preview does not simulate other Weaves on a page.

A saved configuration illustrates the distinction between Filter's `thread` and consumer `fromThread`:

```yaml
- id: game-picker
  name: Game picker
  type: randomiser
  source: games
  fromThread: shelf
  resultCount: 3
  filters:
    - field: available
      operator: eq
      value: true
```

Use your actual saved IDs, not these illustrative IDs, in website embeds. The starter already provides `available-game-picker` and `available-games-count`.

## Record a session

An Input can be a Form, Button, Number, Text area or Toggle. Form and Button can add Knots; compact controls can update selected Fields of an existing Knot when configured for that purpose. Create an Input targeting Play history, action Add knot. A general Form can ask for Game, Date and Players.

For a contextual Played interaction on a game page, configure Game as a Page value `gameId`, Date as Today, and show only Players. The page must actually supply the Game ID; a preview value is not automatically passed to the website. Boardgame Shelf supports this recipe or an existing Button with the optional Players page value `playerCount`. Set player count optional to preserve older sessions. The number of players you filtered by is not necessarily the number who played.

A real submission creates a browser draft after validation. Open Play history in Workbench to review it. A failed write or invalid count must not be treated as success. Direct Push, when explicitly authorized, is covered in the publishing chapter.

## Place and present

Copy a saved embed in Loom. At the project root, include the stylesheet in the head and the loader once after the markup, using the actual saved ID:

```html
<link rel="stylesheet" href="./fabric/weaves/style.css">
<section class="knott-weave"
         data-knott-weave="available-game-picker"
         data-knott-presentation="inline"></section>
<script type="module" src="./fabric/weaves/embed.js"></script>
```

Relative paths depend on the page location. Block, Inline and Compact alter presentation, not behaviour. A placement override does not change the saved Weave. Read-only Randomisers, Counters and Filtered lists can also be mounted headlessly by custom JavaScript. Inputs retain visible validation and explicit actions. Regions offer another way to place saved Weaves without editing the embed markup; see the next chapter.

**Reference:** [Loom](../loom.md), [Filter controls](../filter-weaves.md), [connected Weaves](../connected-weaves.md), [Input recipes](../weave-recipes.md), [presentation and headless API](../weave-presentation.md).

## Compose a Chain

Open Chains in Loom. Add independent Inputs, saved Weaves and Selection stages; explicitly map each downstream input to a compatible output. A copied Weave stage is independent of its original. Use the Preview selector to test without saving or deliberately stage an Action. For the complete game-picker-to-Record-play example, see [Chains](../chains.md).
