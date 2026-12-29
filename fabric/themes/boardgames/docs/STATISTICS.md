# Boardgame Shelf 01.17 — Statistics

Requires Knott 1.2.0 and theme 01.16. Statistics is an optional Composed Page layout, not a new database, analytics application or hardcoded dashboard. Overview and the existing catalogue, game details, play logger, navigation and appearance preferences remain unchanged. The theme contains no fixed metric names, sample data, String IDs or writes. Use actual String and Field names from your project.

## 1. Check your inverse Relation

In Workbench, open Games > Fields. Reuse an existing inverse Relation to Play history if present. Otherwise add a Relation called **Play records**, selecting Play history as its related String and its Game Reference Field as the incoming reference. Leave its fixed conditions empty for lifetime calculations. This is schema configuration, not a new stored play-count field. Save it. The existing play history supplies all values. Avoid deleting or duplicating existing relations. If you have restricted that Relation, coverage will measure the restricted population, not lifetime activity.

## 2. Author the Weaves in Loom

Create or reuse the following Weaves. For all lifetime measures use the full source collection, no Conditions, no selected subset, and no Thread. In particular, do not connect the lifetime Play history counter to the activity Thread just because it has the same String.

| Name | String | Type and calculation | Display |
| --- | --- | --- | --- |
| Games in collection | Games | Counter | Standard |
| Lifetime plays | Play history | Counter | Standard |
| Lifetime collection coverage | Games | Aggregate; Calculate from Play records; With / without related records; Count | Donut |
| Filter play activity | Play history | Filter; Date range (Date), Number (Players) | Standard |
| Sessions (filtered) | Play history | Aggregate; Count; Group by None | Value |
| Distinct games (filtered) | Play history | Aggregate; Distinct count; Measure Game; Group by None | Value |
| Mean players (filtered) | Play history | Aggregate; Mean; Measure Players; Group by None | Value |
| Playing frequency | Play history | Aggregate; Count; Group by Date; Month; Group ascending | Line |
| Most played | Play history | Aggregate; Count; Group by Game; Largest first | Bar |
| Player distribution (optional) | Play history | Aggregate; Count; Group by Players; Group ascending | Bar |

Use Source records for ordinary Aggregates. The Game field is the Reference in Play history, not a title in Games. Save each Weave. Titles above are suggestions; explicitly name lifetime and filtered measures to make their populations clear to visitors. The coverage donut legend reports with/without-related-record counts and percentages; the theme does not calculate a second percentage or change labels. If the monthly series contains fewer than two periods, the core displays a table instead. Missing periods are not zero-filled. Ranking shows all matching groups, not a hardcoded top-N subset. Missing players are excluded from the mean, not treated as zero.

## 3. Connect the Page Thread

Create a saved Thread in Fabric > Threads named **Play activity**, with Play history as its source and no fixed conditions. Save Threads. In Loom, select this Thread in the Filter Weave. No additional filters are required in the activity Aggregates; Fabric connects them on the Page. Do not select the catalogue's Games Thread for this purpose. An optional fixed baseline narrows the eligible sessions even after visitor filters are cleared; omit it for an all-time starting view.

## 4. Compose the Statistics Page

In Fabric > Pages create or edit your existing Statistics Page. Set type Composed, URL path `statistics` (or keep the existing path), Theme layout Statistics, Page Thread Play activity. In Main content add the lifetime measures first, then the Filter, then the activity measures. Set Use Page Thread **off** for all lifetime components and **on** for the Filter and all activity components. If you already have those Weaves on the Page, reuse them instead of adding duplicate placements. The Filter is placed in Main, not in a separate root theme region. Save Page. In Fabric > Navigation reuse the existing Statistics destination or add it once. Save Navigation and publish your approved changes in the normal Knott workflow. If your existing homepage has the 01.16 navigation slot, no HTML edit is required.

The responsive layout follows authored order: adjacent values share a row; line and donut charts may share a row on desktop; rankings, filters and tables take full width. On narrow screens charts stack and values wrap. A Charts / Data switch becomes available once an Aggregate with an alternate table has rendered. Data opens the core's numeric tables, hides corresponding charts and leaves scalar values, filters and other components intact. Returning to Charts restores previous individual table disclosure states where those disclosures still exist. Switching presentation neither changes the filters nor reruns the statistical operation. Tables remain available individually even without the page-level switch. No page-wide switch is added to other layouts. The published Page uses the standard core embed runtime and lightweight theme appearance and presentation code, not the interactive shelf controller.

## 5. Test

1. Visit Statistics after publication. Compare lifetime games/plays and coverage with your Workbench data. A game with no related play must be included in the without-related-records group.
2. Change Date range or Players; filtered sessions, distinct games, mean, frequency and ranking should update together, while all lifetime values stay unchanged. Clear filters; activity returns to its baseline. Try an impossible player count; the grouped results should become empty and the mean should display a dash.
3. Switch to Data before changing a filter. Newly rendered tables should remain open. Return to Charts; the charts reappear and previously opened individual disclosures are restored where still present.
4. Check wide, narrow, light and dark appearances. Inspect long game names, a large ranking and horizontal data-table scrolling. Verify that the existing shelf, picker, record play and navigation are unchanged.
5. To test locally, use reviewed approved files in a disposable project and run `node knott/publish.mjs --base-url http://localhost:8000/`, followed by `node knott/dev.mjs --root dist --port 8000`. The ordinary source development server does not generate authored Page routes. Fabric Preview is a placement preview rather than a fully running published dashboard.

No visitor analytics or telemetry is added. These are statistics derived from the existing published content. If removing the theme upgrade later, first switch any Statistics Page back to Overview and publish, then revert the theme commit.
