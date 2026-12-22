# Data table

Copied from the [Data table decision](https://github.com/iuriioapps/michigo/issues/133#issuecomment-7110246273) on #133, where it was written as a comment.

This fills in the Data table of the [Tables and patterns](https://github.com/iuriioapps/michigo/issues/133#issuecomment-7109611437) comment. ADR 0008 already names TanStack Table and TanStack Virtual for the shared table, with manual sorting and filtering through IPC and a selection held as ids or "all matching". This comment says what each library does, how rows reach the table and what stays Michigo's own code. ADR 0008 does not change.

## Packages

| Package | Version | Notes |
| --- | --- | --- |
| `@tanstack/react-table` | 9.3.1, published 2026-10-12 | Version 9 started on 2026-08-04, and the last 8.x was 8.21.3 on 2025-04-14. Depends on `@tanstack/table-core` and `@tanstack/react-store`. Features are opt-in through `tableFeatures({...})`, and `table-core` exports each one separately (`columnVisibilityFeature`, `columnSizingFeature`, `rowSortingFeature`, `rowSelectionFeature` and the rest) |
| `@tanstack/react-virtual` | 3.14.28, published 2026-11-22 | Depends on `@tanstack/virtual-core` |

Both go in `devDependencies`, like the rest of the renderer.

## TanStack Table is the column model

Only three features are turned on:

- `columnVisibilityFeature`: the column set of each view, and the reduced set while the side panel is open (Q36 of #52).
- `columnSizingFeature`: fixed column widths, so `table-layout: fixed` keeps columns steady while virtual rows come and go.
- `rowSortingFeature` in manual mode: the sort state and the direction in the header. The sort itself runs in SQLite through IPC.

Filtering, faceting, pagination, grouping, expanding, row selection and the client row models stay off. Filtering, sorting and counts all happen in the storage worker. Version 9 runs on TanStack Store, which ADR 0008 already uses for the view state, so the sort and column state live in the same store as the rest of a view.

## TanStack Virtual renders the visible rows

- `useVirtualizer` on the table's scroll box, with an overscan of about 10 rows.
- Data rows are 45 px, as drawn. The Gap words line and the group rows are items of the same list with fixed sizes of their own. The size comes from the item kind, so nothing is measured.

## Rows arrive in ranges

This part is Michigo's own code, and it carries the budgets.

- For a view query (Scope, Known value, pills, search text, sort), the storage worker returns the total count, one range of rows in the current sort (offset and limit, pages of 100) and the index of the Gap words line.
- The Data table asks for the pages under the visible range plus the overscan, through TanStack Query, keyed by the view query and the page.
- A row that has not arrived yet shows as a placeholder of the same height, so scrolling never waits on IPC.
- A change of sort, pill, search text or Scope starts again at page 0. The 200 ms budget for filter, sort and search covers that first page.
- Sources is the exception. A Project's ordered list of up to 3,000 groups and Sources (ids, titles, formats, counts) arrives in one call, and Coverage arrives in a second query that fills in per row. That fits the budget of 500 ms for the list, with Coverage after.

## Selection

A selection is either a set of ids, or "all matching this query, except these ids". TanStack's row selection records only the rows the table holds, but "Select all 1,061" (#52) must include rows that never loaded. A bulk action sends the selection to the main process as it is, and the storage worker resolves "all matching" itself.

## Markup and accessibility

- A native `<table>` with `table-layout: fixed` and a `<colgroup>` built from the column sizes.
- Two spacer rows, at the top and the bottom, stand in for the rows that are not rendered, so the table stays a real table. The header is sticky.
- `aria-rowcount` holds the total plus the header row, and each row carries its `aria-rowindex`.
- No roving row focus. Row actions are real buttons and links, as the Tables and patterns comment says.

## Considered and rejected

- TanStack Virtual with a hand-written column model. Column visibility, sizing and the sort state are what Michigo would rewrite, and version 9's opt-in features keep the TanStack Table part small.
- AG Grid and MUI X Data Grid. Each brings its own styling and theming system, which ADR 0008 rules out.

## What the slice 9 spike checks

- The version 9 API with React 19.3 and TanStack Store.
- 50,000 rows scrolling at 60 fps on the reference machine, with spacer rows and a sticky header in Chromium.
- The 45 px row with Japanese text at 200% zoom.
- Placeholder rows while pages arrive over IPC.

## Sources

- [npm: @tanstack/react-table](https://registry.npmjs.org/@tanstack/react-table)
- [npm: @tanstack/table-core](https://registry.npmjs.org/@tanstack/table-core) (the feature exports of 9.3.1)
- [npm: @tanstack/react-virtual](https://registry.npmjs.org/@tanstack/react-virtual)

---

_Generated by [Claude Code](https://claude.ai/code)_
