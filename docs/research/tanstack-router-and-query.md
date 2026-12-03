# TanStack Router and TanStack Query in the Michigo renderer

This note collects best practices for TanStack Router and TanStack Query in the Michigo renderer. The renderer is an Electron page loaded from `file://` that reaches the main process over one oRPC contract. Every recommendation is tied to a v1 feature from the [v1 tracker](https://github.com/iuriioapps/michigo/issues/226), and every claim cites an official doc page or the installed library source. The sketches assume procedures that do not exist yet (for example `orpc.words.list`). Each one shows a pattern, not a contract decision.

## Versions and source paths

| Package | Installed | Short path used below |
| --- | --- | --- |
| `@tanstack/react-router` | 1.170.46 | `react-router/` = `node_modules/.pnpm/@tanstack+react-router@1.170.46_*/node_modules/@tanstack/react-router/` |
| `@tanstack/router-core` | 1.171.39 | `router-core/` = `node_modules/.pnpm/@tanstack+router-core@1.171.39/node_modules/@tanstack/router-core/` |
| `@tanstack/router-generator` | 1.168.0 | `router-generator/` = `node_modules/.pnpm/@tanstack+router-generator@1.168.0_*/node_modules/@tanstack/router-generator/` |
| `@tanstack/react-query` | 5.108.4 | `react-query/` = `node_modules/.pnpm/@tanstack+react-query@5.108.4_*/node_modules/@tanstack/react-query/` |
| `@tanstack/query-core` | 5.108.4 | `query-core/` = `node_modules/.pnpm/@tanstack+query-core@5.108.4/node_modules/@tanstack/query-core/` |
| `@orpc/tanstack-query` | 1.16.7 | `orpc-query/` = `node_modules/.pnpm/@orpc+tanstack-query@1.16.7_*/node_modules/@orpc/tanstack-query/` |
| `@orpc/client` | 1.16.7 | `orpc-client/` = `node_modules/.pnpm/@orpc+client@1.16.7/node_modules/@orpc/client/` |
| `zod` | 4.6.7 | `zod/` = `node_modules/.pnpm/zod@4.6.7/node_modules/zod/` |

### The oRPC docs are ahead of the installed version

The oRPC site (now at orpc.dev) describes `streamedOptions`, `liveOptions` with `settleOnFirstData`, and a `scoped` defaults option. The installed 1.16.7 exports `experimental_streamedOptions`, `experimental_liveOptions` (with no `settleOnFirstData`) and `experimental_defaults` (`orpc-query/dist/index.mjs` lines 103, 136, 172; `orpc-query/dist/index.d.ts` line 265). **Write code against the installed names.** Rename them when the oRPC 2 upgrade lands as its own step (ADR 0010).

### TanStack Query 5.108 deprecates the loader helpers

`ensureQueryData`, `fetchQuery` and `prefetchQuery` are deprecated in favor of `queryClient.query()` (`query-core/src/queryClient.ts` lines 206, 599, 649, 688). The [QueryClient reference](https://tanstack.com/query/latest/docs/reference/QueryClient) says the same: use `query({ ...options, staleTime: 'static' })` where you used `ensureQueryData`, and `query(options).catch(noop)` where you used `prefetchQuery`. The [Router guide on external data loading](https://tanstack.com/router/latest/docs/framework/react/guide/external-data-loading) already uses `queryClient.query`.

## What the v1 features ask of routing and data

| Need | Features that have it |
| --- | --- |
| Nested layouts with tabs | Project: Sources, Words, Grammar, Lists, Settings (#167, #178, #203, #185, #169). Source: Reader, Words, Grammar (#168, #178, #203). Settings sections (#160) |
| A navigation target in the URL | Global search results page (#190). Reader opened at a Sentence (#189, #190) |
| View state that outlives navigation but not a restart | Word views: Scope, Known value, pills, search text, sort, one state per view (#178, #180, #52) |
| A side panel inside a view | Word detail panel in the reader, word tables, Word Bank and search results, with Up and Down moving the row (#181, #182, #190) |
| Not found | A deleted Project or Source (#170, #175) |
| Wide invalidation | Mark Known (#168, #179), Update from Anki (#210), CSV import (#186), Names and Stopwords (#187), Dictionary import (#192), restore (#221, #222) |
| Long actions with progress and cancel | Batch import (#176), bulk Mark Known (#179), CSV import (#186), Send to Anki (#214), Dictionary build (#192), Backup and restore (#222), first-start download (#162) |
| State that main owns | Reference data downloads and the sidebar status row (#193), Anki status (#209), Tokenizer readiness (#162), Card Queue count (#211) |
| Large lists | Word table over 50,000 words (#154, #178), Sources table of 3,000 Sources (#155, quality targets) |
| Optimistic feedback | K key and Known switch (#168, #181), Reading options keys (#188), Settings switches |

## Summary of recommendations

- Create the `QueryClient` and the router in one factory in `src/router.tsx`, and pass `queryClient` through `createRootRouteWithContext`. Leave `rpc` out of the context.
- Loaders await only the data that decides whether the page exists, with `queryClient.query({ ...opts, staleTime: 'static' })`. The component reads that data with `useSuspenseQuery`. Everything else uses `useQuery`.
- Set `defaultPreload: 'intent'`, `defaultPreloadStaleTime: 0` and a `defaultPendingMs` near the 100 ms feedback budget.
- Query defaults: `networkMode: 'always'`, `staleTime: Infinity`, no refetch on focus or reconnect, `retry: false`. Every write refreshes the queries on screen, so no feature lists the screens it changes.
- The URL holds identity (Project, Source, tab, Settings section) and a few navigation targets. Word view state lives in TanStack Store, as ADR 0008 decides.
- A `MutationCache` callback refreshes every active query except streams after every write. Data that never changes is `staleTime: 'static'` and keyed by its revision.
- A long action is a mutation that loops over the event iterator with its own `AbortController`. Status that main owns is an `experimental_liveOptions` query.
- No `.lazy.tsx` routes and no `autoCodeSplitting`. Window-long streams start outside React.

## Router context and the QueryClient

### Recommendation

Move QueryClient creation into `src/router.tsx` as `createQueryClient()`. Add a `createAppRouter(queryClient, history)` factory that `main.tsx` and `src/test/render.tsx` both call. Type the root with `createRootRouteWithContext<RouterContext>()` and pass `context: { queryClient }`. Render `QueryClientProvider` through the router's `Wrap` option, so one call builds the whole tree. Keep `rpc` and `orpc` as module singletons and leave them out of the context.

### Why

Loaders need the client. The Project layout (#167) must throw `notFound()` for a deleted Project (#170), and that check runs before render. Before this change, `src/test/render.tsx` rebuilt the router by hand. Its copy had no `defaultOnCatch` and repeated the error components, so test and app configs could drift. A shared factory with a required context fails to compile if either side leaves the client out. `rpc` gains nothing from the context: it already reaches every module, and tests swap its link with `setRpcLink`. The router instance lives as long as the window, so the cache still outlives every route.

### Sketch

```tsx
// src/router.tsx
export interface RouterContext {
  queryClient: QueryClient;
}

export function createAppRouter(
  queryClient: QueryClient,
  history: RouterHistory = createHashHistory()
) {
  return createRouter({
    routeTree,
    history,
    context: { queryClient },
    Wrap: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    // defaults: see "Recommended defaults"
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
```

```tsx
// src/routes/__root.tsx
import type { RouterContext } from '../router';

export const Route = createRootRouteWithContext<RouterContext>()({ component: AppShell });
```

### Sources

- [Router context guide](https://tanstack.com/router/latest/docs/framework/react/guide/router-context): `createRootRouteWithContext`, `context: { queryClient }`, a loader that calls `context.queryClient.query`.
- [External data loading](https://tanstack.com/router/latest/docs/framework/react/guide/external-data-loading): the client passed through context, and `Wrap` rendering `QueryClientProvider`.
- `react-router/src/router.ts` lines 58 and 68 (`Wrap`, `InnerWrap`). `react-router/src/RouterProvider.tsx` line 45.

## Loaders and queries

### What a loader awaits

A loader awaits only the data that decides whether the page exists, plus anything its header needs on first paint: the Project of a Project layout, the Source of a Source layout. It reads that data with `queryClient.query({ ...opts, staleTime: 'static' })`. That call returns cached data at once, even when the data is stale, and fetches only on a miss (`query-core/src/queryClient.ts` lines 599 to 640, `isStaleByTime` in `query.ts` line 567). The component then reads the same options with `useSuspenseQuery`. If an invalidation marked the data stale, that hook refetches it in the background.

Data that may "fill in after" is started without waiting, as `void queryClient.query(opts).catch(() => undefined)`, and the component reads it with `useQuery`. This matches the budget "Open a Project of 3,000 Sources: the list in 500 ms or less. Coverage numbers can fill in after" in `docs/quality-targets.md`.

**Use `useSuspenseQuery` only for data the loader awaited.** The router wraps each route's content in `React.Suspense` with the pending component as its fallback (`react-router/src/Match.tsx` lines 154 to 156). A suspense query that the loader did not warm shows the pending screen at once and ignores `pendingMs`.

```tsx
// src/routes/projects.$projectId.tsx
export const Route = createFileRoute('/projects/$projectId')({
  loader: async ({ context: { queryClient }, params: { projectId } }) => {
    const project = await queryClient.query({
      ...orpc.projects.get.queryOptions({ input: { id: projectId } }),
      staleTime: 'static'
    });

    if (project === null) {
      throw notFound();
    }
    // Coverage can fill in after the list, so the loader does not wait for it.
    void queryClient
      .query(orpc.coverage.ofProject.queryOptions({ input: { projectId } }))
      .catch(() => undefined);
  },
  notFoundComponent: ProjectNotFound,
  component: ProjectLayout
});

function ProjectLayout() {
  const { projectId } = Route.useParams();
  const { data: project } = useSuspenseQuery(
    orpc.projects.get.queryOptions({ input: { id: projectId } })
  );
  const coverage = useQuery(orpc.coverage.ofProject.queryOptions({ input: { projectId } }));
  // ...
}
```

### Plain useQuery stays the default

Most reads have no reason to block navigation. Examples are the word table window, the Word detail panel, dictionary entries, Examples and the Card preview. They use `useQuery` with an inline pending state, as `settings.tsx` does. Local IPC answers a window of a few hundred rows in about 2 ms (`.claude/rules/ipc.md`, "Result size"), so the pending state rarely shows long enough to be seen.

### Preloading

Set `defaultPreload: 'intent'` and `defaultPreloadStaleTime: 0`. On hover or focus of a `<Link>` (after `defaultPreloadDelay`, 50 ms), intent preloading runs the target's loader. A loader only warms the Query cache, so a preload costs one cheap IPC call. The sidebar Project entries and the Project cards (#170) gain the most. With `defaultPreloadStaleTime: 0` the router reruns the loader every time and lets Query decide freshness, which is what the docs ask for when an external cache owns the data. The router default is 30 s, which would make the router's own cache fight Query's (`router-core/src/router.ts` line 291).

### Pending UI

The router shows a route's pending component only after `defaultPendingMs` (1,000 ms by default), and then keeps it for at least `defaultPendingMinMs` (500 ms) (`router-core/src/router.ts` lines 1222 to 1224). The quality targets ask for "visible feedback on a click or a key" within 100 ms. A loader that runs longer than that, such as opening a large Source in the reader (budget 300 ms), would show nothing for up to a second. Set `defaultPendingMs: 100` and `defaultPendingMinMs: 200`, and give the router a `defaultPendingComponent` that is a quiet placeholder of the content pane, not a spinner. Measure these values in the reader PR (#168) and adjust them there.

### Sources

- [Data loading guide](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading): pending defaults, `defaultPreloadStaleTime: 0` for external caches, the loader's `abortController`.
- [Preloading guide](https://tanstack.com/router/latest/docs/framework/react/guide/preloading): intent, the delay, `preloadStaleTime`.
- [External data loading](https://tanstack.com/router/latest/docs/framework/react/guide/external-data-loading): `loader: () => queryClient.query({ ...opts, staleTime: 'static' })` with `useSuspenseQuery` in the component.
- [Suspense guide](https://tanstack.com/query/latest/docs/framework/react/guides/suspense): with suspense, `data` is always defined.

## Search params

### What goes in the URL

ADR 0008 rejects "Route search params for view state", because a word view keeps its state when the learner leaves it and nothing may reach the disk. Read narrowly, that leaves these things in the URL:

- Identity, as path segments: the Project, the Source, the tab and the Settings section.
- Navigation targets that another screen hands over: the text of the Global search results page (`/search?q=`, #190) and the Sentence the reader scrolls to (`?sentence=`, #189, #190).

Scope, the Known value, the pills, the search text and the sort stay in TanStack Store, one state per view key (`project:<id>`, `source:<id>`, `bank`), as #178 asks. The selection is component state, because "leaving the view clears it" (#52). A preset such as "Show Gap words" writes the Known value into the target view's Store entry, then navigates.

The ADR's wording ("search params hold only which Project or Source is open") does not cover `q` and `sentence` word for word. See "Open questions".

### Validating with Zod 4

Pass the Zod 4 schema straight to `validateSearch`. The installed router reads any Standard Schema validator through `'~standard'` (`router-core/src/router.ts` lines 2847 to 2858; `router-core/src/validators.ts` lines 3 to 10), and Zod 4 implements Standard Schema. `@tanstack/zod-adapter` is only for Zod 3. The router refuses async validation ("Async validation not supported", line 2851), so keep the schemas synchronous.

Write each field as `.default(x).catch(x)`. Zod 4's `.default()` makes the input type `T | undefined` with `optin: "defaulted"` (`zod/src/v4/core/schemas.ts` lines 4068 to 4069), so a `<Link>` may leave the key out. `.catch()` replaces a malformed value instead of throwing `SearchParamError` into the error screen (same file, line 4332).

```tsx
// src/routes/search.tsx
const searchSchema = z.object({ q: z.string().max(200).default('').catch('') });

export const Route = createFileRoute('/search')({
  validateSearch: searchSchema,
  component: SearchPage
});

function SearchPage() {
  const { q } = Route.useSearch();
  const words = useQuery({
    ...orpc.search.words.queryOptions({ input: q === '' ? skipToken : { text: q } }),
    placeholderData: keepPreviousData
  });
  // ...
}
```

### loaderDeps and search middlewares

When a loader reads a search param, list only that param in `loaderDeps`, never the whole `search` object. The data-loading guide marks `loaderDeps: ({ search }) => search` with "Don't do this". v1 needs no search middleware: nothing must survive navigation in the URL, so `retainSearchParams` has no job. `stripSearchParams` is worth adding only if a default value starts to show up in URLs (`router-core/src/searchMiddleware.ts` line 25).

### Sources

- [Search params guide](https://tanstack.com/router/latest/docs/framework/react/guide/search-params): Zod v4 without the adapter, `.catch()` against errors, middlewares, parent search merged into children.
- [Data loading guide](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading): the `loaderDeps` warning.
- `docs/adr/0008-base-ui-for-behavior-and-tanstack-for-state-and-tables.md`, "The stack" and "Considered options".

## Route structure for v1

### The tree

Keep the flat dot naming that `src/routes/` uses. The root route stays the shell (sidebar plus content pane). Layout routes own the Project and Source headers and tabs.

```text
__root.tsx                                   shell, main error screen, first-start gate
index.tsx                                    /                      Projects (#170)
words.tsx                                    /words                 Word Bank (#182)
lists.tsx                                    /lists                 Word Lists (#185)
lists.$listId.tsx                            /lists/$listId
queue.tsx                                    /queue                 Card Queue (#211)
search.tsx                                   /search?q=             Global search (#190)
settings.tsx                                 /settings              layout with Section nav (#160)
settings.index.tsx                           redirect to general
settings.general.tsx | .anki.tsx | .reference.tsx | .backup.tsx | .about.tsx
projects.$projectId.tsx                      layout: header, rings, tabs; loader + notFound
projects.$projectId.index.tsx                Sources tab (#167, #175)
projects.$projectId.words.tsx                Words (#178)
projects.$projectId.grammar.tsx              Grammar (#203)
projects.$projectId.lists.tsx                Lists (#185)
projects.$projectId.settings.tsx             Project Settings (#169)
projects.$projectId.sources.$sourceId.tsx    layout: Source header and tabs; loader + notFound
projects.$projectId.sources.$sourceId.index.tsx    Reader (#168), ?sentence=
projects.$projectId.sources.$sourceId.words.tsx    Words with Scope fixed (#178)
projects.$projectId.sources.$sourceId.grammar.tsx  Grammar (#203)
```

### Tabs and Settings sections are child routes

A tab names what the page shows, so it goes in a path segment and not in view state. The canvas links into tabs and sections from elsewhere: "Change the target" opens the Project Settings tab, Update from Anki has an entry point in Settings, Anki (#210), and "Show in the Grammar tab" comes from the reader popover (#204). Child routes make those links typed `<Link to>` calls. A Source is nested under its Project, so the Source loader sees the Project. If `source.projectId` differs from the URL after "Move to another Project" (#175), the loader throws `redirect` to the right URL.

### The Word detail panel is not a route

The panel "pushes the table" inside a view (#181), and Up and Down move the table row while focus stays in the panel. A child route would remount the panel on every row change and put view state in the URL against ADR 0008. The open word id lives next to the view's selection state. The panel's data (`words.get`, dictionary lookups, Examples) are plain `useQuery` calls keyed by that id. Prefetch the next and previous rows with `void queryClient.query(...).catch(() => undefined)`, so Up and Down stay within the popup budget of 100 ms.

### First start is a gate in the root

The first-start screen blocks the app until the Tokenizer dictionary is ready (#162). Rendering it from the root component instead of the shell is a smaller change than a pathless layout, which would mean renaming every route file. Add a `_app` pathless layout only if a second chrome-less screen appears.

### Not found

A `get` procedure returns `null` for an id that matches nothing. The layout loader then throws `notFound()`, and the route's `notFoundComponent` draws "Project not found". `params.parse` (`router-core/src/route.ts` lines 198 to 207) checks only the shape of an id. A parse failure becomes a `PathParamError` and the error screen (`router-core/src/router.ts` line 1704), so existence belongs in the loader. When the learner deletes the open Project (#170), the mutation's `onSuccess` navigates to `/` first and invalidates after. The other order refetches a Project that no longer exists.

### Sources

- [Not-found errors guide](https://tanstack.com/router/latest/docs/framework/react/guide/not-found-errors): `throw notFound()` in loaders, `notFoundComponent`, `notFoundMode` (`'fuzzy'` by default, `router-core/src/router.ts` line 1228).
- Issue #52, comments of 2026-11-16 and 2026-11-20: five sidebar entries, Source tabs Reader, Words and Grammar, the panel that pushes the table.

## Query keys and invalidation

### Keys come from the contract

Never write a key by hand. oRPC builds every key as `[path, { input?, type? }]` (`orpc-query/dist/index.mjs` lines 5 to 11). `.queryKey()` adds `type: 'query'`, and `.key()` adds only what you pass. TanStack matches a partial key by array prefix and object subset (`query-core/src/utils.ts`, `partialMatchKey`, line 343), so `orpc.words.key()` matches every query under `words`. That includes live, streamed and infinite ones. Pass `{ type: 'query' }` when a domain also has streams. Otherwise an invalidation cancels and restarts the stream (`cancelRefetch: true` by default, `queryClient.ts` lines 519 to 527).

| Call                                  | Matches                                |
| ------------------------------------- | -------------------------------------- |
| `orpc.words.key()`                    | Every words query of every type        |
| `orpc.words.key({ type: 'query' })`   | Plain words queries only               |
| `orpc.words.list.key({ input })`      | One input of one procedure, every type |
| `orpc.words.list.queryKey({ input })` | Exactly one query, for `setQueryData`  |

### Freshness defaults

Use `staleTime: Infinity`, `refetchOnWindowFocus: false`, `refetchOnReconnect: false` and `networkMode: 'always'`. The data lives in `michigo.db` and changes only through main. Every change either comes from a renderer mutation, which refreshes what is on screen (next section), or from main, which reports it. A refetch on mount or focus would only repeat SQL that can run up to the 200 ms word-table budget. Use `Infinity`, not `'static'`: `refetchQueries`, and so `invalidateQueries`, never refetches a query whose observers are static (`queryClient.ts` lines 519 to 520).

`networkMode: 'always'` is required. The default, `'online'`, pauses every query and mutation while Chromium reports the machine offline (`query-core/src/retryer.ts` lines 96 to 100, `onlineManager.ts` lines 26 to 31). A learner on a plane would see a Word Bank that never loads. Keep `gcTime` at its default of 5 minutes (`query-core/src/removable.ts` line 46).

Two kinds of query are exceptions. Status that changes outside Michigo (Anki open or closed, #209) is a live query or polls with `refetchInterval`. A one-shot check (the update notice on start, #225) needs nothing extra.

### Refresh after every write

With `staleTime: Infinity`, a screen shows old data unless a write refreshes it. A list of screens per change, kept by hand, fails silently when a feature misses one. The change that reaches the most screens is a Known change: Mark Known (#168, #179), Update from Anki (#210), CSV import (#186) and Stopwords (#187). It touches the word windows and counts, Coverage rings and the Coverage column, Gap words, Project cards and reader marks.

So the QueryClient refreshes everything after every write. A `MutationCache` `onSettled` callback calls `invalidateQueries` with no key. Invalidation refetches only active queries and marks the rest stale (`refetchType: 'active'`, `queryClient.ts` lines 495 to 514), so the cost is what is on screen: a handful of local IPC calls. Query awaits the callback (`query-core/src/mutation.ts` line 389), so the mutation stays pending until the screen shows the change, as CLAUDE.md asks. A hook's own `onSuccess`, such as a navigate after Delete Project, runs before it (lines 373 to 396).

Overlapping writes of one procedure refresh once, after the last one. Press K on word A, then on word B: a refetch when A settles could return marks from before B and undo B's optimistic mark until B settles. So the callback skips the refresh while another mutation with the same key is pending. A settling mutation still counts as pending, because Query dispatches `success` after the callbacks (`mutation.ts` line 406). oRPC's `mutationOptions` gives every procedure its own key (`orpc-query/dist/index.mjs` line 234). Writes of different procedures do not wait for each other, so a long import cannot hold back the refresh of a K press.

```ts
const queryClient: QueryClient = new QueryClient({
  mutationCache: new MutationCache({
    onSettled: (_data, _error, _variables, _result, mutation) =>
      mutation.meta?.refresh === false
        ? undefined
        : queryClient.invalidateQueries({ predicate: query => !isStream(query) })
  })
});
```

Three kinds of query stay out of the refresh:

- Live and streamed queries, by the `predicate`: an invalidation would restart the stream.
- Data that never changes once loaded, such as the text of a Source, with `staleTime: 'static'`. `refetchQueries` skips a static query (`queryClient.ts` line 551), so pressing K does not reload a book. Key it by its revision, so a reload of the Source is a new key.
- The queries of a write that opts out with `meta: { refresh: false }`, such as a fast run of Reading options changes.

The refresh covers only writes that go through `useMutation`, so every write does, long actions included. A list of exact keys in `src/lib/invalidate.ts` becomes an optimization, for a screen where a measurement shows the blanket refresh is too slow. The first candidate is the word table under the 200 ms budget.

### Changes that start in main

Some changes start in main: a Daily Snapshot, a finished Dictionary build, the Tokenizer ready, a daily Manifest fetch. Add one event iterator procedure, `app.changes`, that yields a domain name. One consumer, started in `main.tsx` beside `logUncaughtErrors`, maps each name to a key and invalidates it. Prefer invalidating to `setQueryData` for anything SQL derives, because the renderer cannot recompute a count or a Coverage. Use `setQueryData` only when the event carries the complete new value of one exact query, such as a row status during Send to Anki (#214).

```ts
// src/lib/main-changes.ts
const keys = {
  reference: orpc.reference.key({ type: 'query' }),
  snapshots: orpc.snapshots.key({ type: 'query' })
} as const;

export function followMainChanges(queryClient: QueryClient): () => Promise<void> {
  return consumeEventIterator(rpc.app.changes(), {
    onEvent: domain => {
      void queryClient.invalidateQueries({ queryKey: keys[domain] });
    },
    onError: error => {
      rpc.log.write(errorLine('app.changes.failed', error)).catch(() => undefined);
    }
  });
}
```

### Sources

- [oRPC TanStack Query integration](https://orpc.dev/docs/integrations/tanstack-query): `.key()` for partial matching, `.queryKey()` for full matching, serialized inputs.
- [Network mode guide](https://tanstack.com/query/latest/docs/framework/react/guides/network-mode): `'online'` pauses while offline, and `'always'` suits queries that do not use the network.
- [Window focus refetching](https://tanstack.com/query/latest/docs/framework/react/guides/window-focus-refetching): the default listens to `visibilitychange` (`query-core/src/focusManager.ts` line 28), which fires when the window is minimized and restored.
- [Invalidations from mutations](https://tanstack.com/query/latest/docs/framework/react/guides/invalidations-from-mutations).

## Mutations

### Pending state and ignoring a repeat

TanStack does not deduplicate: "all mutations run in parallel, even if you invoke `.mutate()` of the same mutation multiple times" ([Mutations guide](https://tanstack.com/query/latest/docs/framework/react/guides/mutations)). The rule in CLAUDE.md ("ignores a repeat while pending") is therefore ours to enforce. Disable the control and return early while pending. When several controls act on different items (K on one word, then K on the next), scope the pending check to the item with `useMutationState`. One hook's `isPending` reflects only its last call.

```tsx
const setKnownKey = orpc.words.setKnown.mutationKey();

function useKnownPending(wordId: string): boolean {
  const pending = useMutationState<SetKnownInput | undefined>({
    filters: { mutationKey: setKnownKey, status: 'pending' },
    select: mutation => mutation.state.variables as SetKnownInput | undefined
  });

  return pending.some(input => input?.wordId === wordId);
}
```

Also ignore `event.repeat` in the `useShortcut` hook, so holding K down does not queue toggles.

### Optimistic Known

The reader must remove a word's fill "everywhere it occurs, at once" (#168) within the 100 ms feedback budget. Use the cache approach on the one small query that draws the marks. The refresh after the write updates everything else. Keep Known state out of the large Source text payload. Then a Known change never makes main serialize the text again (`.claude/rules/ipc.md`, "Result size") and never makes the renderer compare the whole text structure. The text query (Lines, Sentences, tokens) changes only when the Source loads again (#177), so it is `staleTime: 'static'`. A `knownWords` query per Source holds the word ids that are Known.

```tsx
const setKnown = useMutation(
  orpc.words.setKnown.mutationOptions({
    onMutate: async ({ wordId, known }, { client }) => {
      const key = orpc.sources.knownWords.queryKey({ input: { sourceId } });

      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData(key);

      client.setQueryData(key, ids =>
        known ? [...(ids ?? []), wordId] : ids?.filter(id => id !== wordId)
      );

      return { key, previous };
    },
    onError: (_error, _input, saved, { client }) => {
      if (saved !== undefined) {
        client.setQueryData(saved.key, saved.previous);
      }
    }
    // The refresh after every write brings the marks and counts back in line with main.
  })
);
```

Use the simpler variables approach (draw `mutation.variables` while pending, no rollback) where only one place shows the result, such as the Known switch inside the Word detail panel.

### Serial writes

Give `scope: { id }` to writes whose order matters. Mutations that share a scope id run one after another (`query-core/src/mutationCache.ts` lines 165 to 176). Examples are Reading options changed by ⌘ + and ⌘ − (#188), Settings switches, and drag reorders of Sources and groups (#175). Each press is a new value, not a repeat, so it queues instead of being ignored, and the last value wins in order.

### Sources

- [Optimistic updates guide](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates): the two approaches, `onMutate(variables, context)` with `context.client`.
- `query-core/src/types.ts` lines 1856 to 1944: `MutationFunctionContext` passed to `onMutate`, `onError` and `onSettled`. Line 1986: `scope`.
- [useMutationState reference](https://tanstack.com/query/latest/docs/framework/react/reference/useMutationState).

## Long actions and streams

### Learner actions with progress and cancel

These actions start with a learner's click and commit item by item: batch import (#176), bulk Mark Known (#179), CSV import (#186), Send to Anki (#214), Backup and restore (#222), Delete Project with untouched words (#170), and Export CSV (#184) for large views. Each is a `useMutation` whose `mutationFn` calls `rpc` with its own `AbortController` and loops over the event iterator. oRPC's `mutationOptions` passes no signal (`orpc-query/dist/index.mjs` lines 237 to 253), and TanStack cannot cancel a mutation. The abort reaches the handler's `signal` over the port, and on the client the aborted stream ends with an error (`apps/desktop/electron/rpc/transport.test.ts` line 52; `@orpc/client` message-port peer, `dist/index.mjs` lines 424 to 431). Treat that error as "canceled" when the signal is aborted.

```tsx
export function useImportBatch() {
  const controller = useRef<AbortController>(undefined);
  const [progress, setProgress] = useState<ImportProgress>();

  const run = useMutation({
    mutationKey: orpc.sources.importBatch.mutationKey(),
    mutationFn: async (input: ImportBatchInput) => {
      controller.current = new AbortController();
      const { signal } = controller.current;
      const summary = emptySummary();

      try {
        for await (const event of await rpc.sources.importBatch(input, { signal })) {
          setProgress(event);
          addToSummary(summary, event);
        }
      } catch (error) {
        // An abort ends the stream with an error; the Sources committed before it stay.
        if (!signal.aborted) {
          throw error;
        }
        summary.canceled = true;
      }

      return summary;
    }
    // The refresh after every write updates the Sources table when the run settles.
  });

  return { run, progress, cancel: () => controller.current?.abort() };
}
```

The refresh runs once, when the action settles. A blocking progress dialog hides the views behind it. Invalidate during the stream only when a visible list must change live, and then prefer `setQueryData` for the one row the event names (Send to Anki row statuses, #214). An unblocked run that invalidates per item passes `{ cancelRefetch: false }`. Each refetch then finishes instead of being restarted by the next one.

### Status that main owns

Reference data downloads (#193), the Dictionary build (#192, "the window stays usable"), the first-start download (#162) and the Anki connection (#209) keep running while the learner navigates. Their state belongs in main, and the renderer observes it. Each is an event iterator procedure that first yields the current status, then every change. The renderer reads it with `experimental_liveOptions`. The cache always holds the latest event, written with `setQueryData` per chunk (`orpc-query/dist/index.mjs` lines 21 to 39). When the last component that reads the status unmounts, the stream closes, because oRPC passes the query's signal and TanStack aborts a fetch whose signal was used (`query-core/src/query.ts` lines 636 to 654).

A live query has three traps:

- `isFetching` stays true for as long as the stream is open, so never show a spinner on it.
- The query's promise settles only when the stream ends, so never await a live query in a loader and never read one with `useSuspenseQuery`.
- An unscoped `invalidateQueries` on its domain restarts it. Use `{ type: 'query' }` keys.

### When a stream may back a query

Use a stream as a query only when running it again is harmless, because TanStack reruns a query on invalidation, on remount after garbage collection and in StrictMode. "Load a Source again when its pipeline changed" (#177) and "detection again on open" (#203) fit: the procedure yields progress and does nothing once the Source is current. Use `experimental_liveOptions` for them as well. `experimental_streamedOptions` collects every chunk into an array (lines 41 to 89), and no v1 screen needs that.

### Sources

- [oRPC event iterator](https://orpc.dev/docs/event-iterator): the handler `signal`, ending a stream, `EventPublisher`.
- `orpc-client/dist/index.mjs` lines 36 to 64: `consumeEventIterator` returns a cancel function that calls the iterator's `return()`.
- `.claude/rules/ipc.md`, "Long actions and events".

## Large lists

### One query per window, not an infinite query

The word table (#154, #178) virtualizes up to 50,000 rows, and its scrollbar can jump. `.claude/rules/ipc.md` already asks for a window of rows plus a separate count, `keepPreviousData`, prefetch of the next window, and offsets for scrollbar jumps. An infinite query fits poorly. When an invalidation hits it, "each group is fetched sequentially, starting from the first one" ([Infinite queries guide](https://tanstack.com/query/latest/docs/framework/react/guides/infinite-queries)), so a Mark Known deep in the list would refetch every page above it. A jump to row 40,000 would also need every earlier page. Use one `useQuery` per window, with `useQueries` for the one or two windows the virtualizer's range covers, and one count query.

```tsx
const WINDOW_ROWS = 200;

function wordWindow(query: WordQuery, index: number) {
  return orpc.words.list.queryOptions({
    input: { ...query, offset: index * WINDOW_ROWS, limit: WINDOW_ROWS }
  });
}

const windows = useQueries({
  queries: visibleWindowIndexes.map(index => ({
    ...wordWindow(query, index),
    placeholderData: keepPreviousData
  }))
});
const total = useQuery({
  ...orpc.words.count.queryOptions({ input: query }),
  placeholderData: keepPreviousData
});
```

### Filter changes, select and structural sharing

When the learner changes a pill or the search text, the key changes. `keepPreviousData` keeps the old rows on screen with `isPlaceholderData` true, so the table can dim instead of going empty ([Paginated queries guide](https://tanstack.com/query/latest/docs/framework/react/guides/paginated-queries)). Debounce the view's search field before the query input changes. The selection is a set of ids or "everything matching this query" (ADR 0008), never part of the cached rows. A query change clears it (#52).

Define a `select` at module level or wrap it in `useCallback`, because an inline `select` runs on every render ([Render optimizations](https://tanstack.com/query/latest/docs/framework/react/guides/render-optimizations)). Keep structural sharing on. A window of a few hundred rows costs little to compare (`replaceEqualDeep`, `query-core/src/utils.ts` line 392). Set `structuralSharing: false` on one query only after a measurement shows a cost, the same rule as "When load grows" in `ipc.md`.

## Errors

### Codes, retries and inline errors

A failed call rejects with `ORPCError`, whose `code` is a Michigo code, `BAD_REQUEST` or `INTERNAL_SERVER_ERROR` (`orpc-client/dist/shared/client.de6RakLB.mjs` line 110). Keep `retry: false`. A rejection from a local handler is deterministic, and the query client's own `query()` already defaults to no retry (`queryClient.ts` lines 616 to 619). Do not set `throwOnError` globally. `useQuery` errors render inline, the way `settings.tsx` does. `useSuspenseQuery` throws to the route's error component only while it has no data ([Suspense guide](https://tanstack.com/query/latest/docs/framework/react/guides/suspense)).

### Try again must reset the query too

With `retry: false`, a suspense query that has failed throws again on the next render unless its error boundary was reset (`react-query/src/errorBoundaryUtils.ts` lines 47 to 49). `RouteError` must therefore call `useQueryErrorResetBoundary().reset()` in an effect, and Try again must call `router.invalidate()`, as the Router guide shows. No provider is needed: the hook falls back to a global default (`react-query/src/QueryErrorResetBoundary.tsx` line 70). Keep a separate reset path for the `main.uncaught` screen, which does not come from a route load. The screen shows the code, never the raw message (#164).

```tsx
export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const { reset } = useQueryErrorResetBoundary();

  useEffect(() => {
    reset();
  }, [reset]);

  // ... Try again: void router.invalidate();
}
```

### Logging

Do not log query or mutation errors in the renderer. The `logCalls` middleware in main already logs every failed call with its code and stack (`.claude/rules/ipc.md`, "Handlers and logging"), so a second line would only add noise. `defaultOnCatch` keeps logging render errors, and a long action logs its own done, canceled and failed events in main.

### Sources

- [External data loading](https://tanstack.com/router/latest/docs/framework/react/guide/external-data-loading): `useQueryErrorResetBoundary` in `errorComponent`, retry through `router.invalidate()`.
- [Data loading guide](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading): `router.invalidate()` reloads and resets the error boundary.

## Type safety

### Register, from and strict hooks

`Register` points at the router in `router.tsx`. With the factory, it becomes `ReturnType<typeof createAppRouter>`. Inside a route file, use `Route.useParams()` and `Route.useSearch()`. In a component under `-components/`, use `getRouteApi('/projects/$projectId')`, which gives the same typed hooks without importing the route file ([Code splitting guide](https://tanstack.com/router/latest/docs/framework/react/guide/code-splitting)). Pass `from` to `useNavigate` and to relative links. Without it, only absolute paths are type-checked ([Navigation guide](https://tanstack.com/router/latest/docs/framework/react/guide/navigation)).

### Link for clicks, navigate for side effects

Use `<Link>` for anything the learner clicks, and `useNavigate` only after an action: open a Project after New Project, go to `/` after Delete Project. The navigation guide recommends exactly this split. `<Link>` also gives intent preloading and `data-status="active"`, which the sidebar test relies on.

### linkOptions for nav arrays

Type the sidebar entries, the tab bars and the Settings Section nav with `linkOptions`. It accepts one object or an array and validates each entry against the route tree (`react-router/src/link.tsx` lines 893 to 918).

```ts
const settingsSections = linkOptions([
  { to: '/settings/general' },
  { to: '/settings/anki' },
  { to: '/settings/reference' },
  { to: '/settings/backup' },
  { to: '/settings/about' }
]);
```

### Sources

- [Type utilities guide](https://tanstack.com/router/latest/docs/framework/react/guide/type-utilities): `linkOptions`, `ValidateLinkOptions`, `ValidateLinkOptionsArray`.

## Testing

### What the test harness gets right

`renderRoute` in `src/test/render.tsx` builds a fresh `QueryClient` with `retry: false` and a memory history per test, and it stubs every procedure in place of main. That matches the [Query testing guide](https://tanstack.com/query/latest/docs/framework/react/guides/testing) (one client per test, retries off). The stub's `Streamed` type lets a stub return any async iterator.

### What to change

- Build the router through `createAppRouter(createQueryClient(), createMemoryHistory({ initialEntries: [path] }))`, so tests run the app's defaults, context and `defaultOnCatch`.
- Pass the call options to the stub. `linkTo` dropped the third argument of `ClientLink.call`, so no test could see the `signal`. Forward `options.signal` as a second argument and test cancel paths (#176, #179, #214) with it.
- Test a long action with a stub `async function*` that yields a few events and checks `signal.aborted` between them.
- Return the `queryClient` from `renderRoute`, so a test can assert which keys were invalidated after a mutation.

## Constraints of this app

### No lazy routes

`autoCodeSplitting` stays off (`.claude/rules/renderer.md`). A `.lazy.tsx` file fails the same way even with splitting off: the generator writes `.lazy(() => import('./x.lazy'))` into `routeTree.gen.ts` (`router-generator/dist/esm/generator.js` line 354), and that is a dynamic `import()` under `file://`. Keep every route in one file with `createFileRoute`. This costs nothing, because the bundle is local and loaders stay in the main bundle anyway ([Code splitting guide](https://tanstack.com/router/latest/docs/framework/react/guide/code-splitting)). The same goes for `React.lazy`.

### StrictMode and streams

In development, StrictMode runs every effect's setup and cleanup one extra time ([React StrictMode](https://react.dev/reference/react/StrictMode)). Queries absorb this: the first fetch is aborted through its signal and started again, which costs one extra IPC call in development only. A `consumeEventIterator` call in an effect does the same, but `app.errors` hands out its kept code to the first subscriber and clears it (`apps/desktop/electron/rpc/app.ts`, `subscribe`). The cancel can run after the first subscription has pulled the code, so in development a code that came before the page listened can be lost. This is inferred from the source and not tested.

Start window-long streams (`app.errors`, `app.changes`) once in `main.tsx`, outside React. Have them write to the Query cache or a store, and let components read from there. Streams that belong to one screen go through `experimental_liveOptions`, which handles mount and unmount.

### Devtools

`@tanstack/react-query-devtools` is included only when `NODE_ENV` is `development` ([Query devtools](https://tanstack.com/query/latest/docs/framework/react/devtools)). It is worth adding as a dev dependency when the first missed invalidation or mismatched key needs debugging. `@tanstack/react-router-devtools` is optional: Electron's DevTools and the typed route tree cover most of what it shows ([Router devtools](https://tanstack.com/router/latest/docs/framework/react/devtools)). Both inject inline styles, which the CSP allows (`style-src 'self' 'unsafe-inline'` in `apps/desktop/index.html`).

## Anti-patterns to forbid

- A hand-written query key, or a key built from a string path.
- `invalidateQueries({ queryKey: orpc.<domain>.key() })` on a domain that has a live query. Use `{ type: 'query' }`.
- A long action or any write modeled as a query, including `experimental_streamedOptions`. An invalidation or remount would run it again.
- `useSuspenseQuery` on data the loader did not await, and on live queries.
- Awaiting a live query, or anything slower than the page's own entity, in a loader.
- `staleTime: 'static'` on data that a write can change. The refresh after a write skips it.
- A write through `rpc` outside `useMutation`. The refresh after a write never sees it.
- The default `networkMode: 'online'`.
- View state (Scope, Known value, pills, search, sort, selection) in search params or in the Query cache.
- Known state inside the Source text payload.
- `useInfiniteQuery` for the word table.
- `.lazy.tsx` routes, `React.lazy`, or `autoCodeSplitting`.
- A `consumeEventIterator` in an effect for a stream that lives as long as the window.
- `useNavigate` for a plain click target.
- A mutation that the learner can fire twice while it is pending.
- The deprecated `ensureQueryData`, `fetchQuery` and `prefetchQuery` in new code.

## Recommended defaults

### QueryClient

```ts
export function createQueryClient(): QueryClient {
  const queryClient: QueryClient = new QueryClient({
    // Every write refreshes the active queries, except streams and an opted-out write.
    mutationCache: new MutationCache({
      onSettled: (_data, _error, _variables, _result, mutation) =>
        mutation.meta?.refresh === false
          ? undefined
          : queryClient.invalidateQueries({ predicate: query => !isStream(query) })
    }),
    defaultOptions: {
      queries: {
        // Local IPC: a rejection is a deterministic handler error.
        retry: false,
        // Chromium's offline flag must not pause calls that never touch the network.
        networkMode: 'always',
        // Nothing refetches on its own: the refresh after every write keeps screens current.
        staleTime: Infinity,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false
      },
      mutations: { networkMode: 'always' }
    }
  });

  return queryClient;
}
```

### Router

```tsx
export function createAppRouter(
  queryClient: QueryClient,
  history: RouterHistory = createHashHistory()
) {
  return createRouter({
    routeTree,
    // Hash history: production loads from file://, where pushState paths resolve to nothing.
    history,
    context: { queryClient },
    Wrap: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
    defaultPreload: 'intent',
    // Query owns freshness; the router reruns loaders, which only read the cache.
    defaultPreloadStaleTime: 0,
    // Near the 100 ms feedback budget of docs/quality-targets.md. Measure in the reader PR.
    defaultPendingMs: 100,
    defaultPendingMinMs: 200,
    defaultPendingComponent: RoutePending,
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: RouteNotFound,
    defaultOnCatch: error => {
      rpc.log.write(errorLine('route.error', error)).catch(() => undefined);
    }
  });
}
```

### Feature map

| Feature | Route | Data patterns |
| --- | --- | --- |
| Projects screen (#170) | `/` | `useQuery` list, Coverage fills in after, Delete as mutation (long action with the untouched-words option), navigate then invalidate |
| Projects and Sources (#167, #175) | `projects.$projectId` layout, index tab | Loader awaits the Project, `notFound()`, Sources table query, drag reorder with mutation `scope` |
| Coverage (#169) | Project and Source headers | `useQuery` started from the loader without waiting, refreshed after the write |
| Reader (#168, #177) | `...sources.$sourceId.index`, `?sentence=` | Loader awaits the Source, text query apart from `knownWords`, optimistic Known, live query for "Loading Source" |
| Reading options and keys (#188) | Reader, Settings, General | Settings query, mutation with `scope`, `event.repeat` ignored |
| Words tab and filter pills (#178, #180) | `projects.$projectId.words`, `...sources.$sourceId.words` | View state in TanStack Store, one query per window plus count, `keepPreviousData`, debounced search |
| Select words (#179) | Word views | Selection in component state, bulk action as long action with cancel |
| Word detail panel (#181, #194, #189, #199) | No route | `useQuery` by word id, prefetch adjacent rows, Known pending per word through `useMutationState` |
| Word Bank and Add word (#182) | `/words` | Same as word views without Scope, Add word as mutation |
| Compound (#183) | Reader | Mutation; the Source text gets a new revision key after the reload |
| Word Lists, Names, Stopwords (#185, #187) | `/lists`, `/lists/$listId`, Project Lists tab | List queries, membership mutations |
| CSV export and import (#184, #186) | View bar, Word Bank | Export as long action, import preview as mutation, import run as long action |
| Global search (#190) | `/search?q=` | Zod search schema, `skipToken` for empty text, `keepPreviousData`, panel as in word views |
| Card Queue and preview (#211, #213) | `/queue` | List and count queries, preview query keyed by card and format, sidebar count query |
| Send to Anki (#214) | `/queue` | Long action with Stop, `setQueryData` per row status, refresh on settle |
| Connect and Update from Anki (#209, #210) | Settings, Anki and Word Bank | Live or polled status query, preview and apply as long actions |
| Settings (#160, #169, #201, #225) | `settings.*` child routes | Settings query, switches as mutations with `scope`, update check queried once |
| First start (#162) | Root gate | Live query on download status, gate in the root component |
| Reference data and Dictionary import (#193, #192) | `/settings/reference` | Live status queries, build as long action, `app.changes` invalidates lookups |
| Snapshots, Backup and restore (#221, #222) | `/settings/backup` | List queries invalidated by `app.changes`, create and restore as long actions, reload or reset all queries after a restore |
| Route error screen (#164) | Every route | `RouteError` resets queries and calls `router.invalidate()`, shows the code |
| Narrow and wide windows (#191) | All | No routing or data impact |

## Open questions

### Search text and Sentence in the URL

ADR 0008 says search params hold only which Project or Source is open. Decide whether `/search?q=` and `?sentence=` count as navigation targets, and amend the ADR in one line if they do.

### Where the open word lives

Decide whether the word open in the Word detail panel is component state or part of the view's Store entry, so that it survives leaving the view.

### Sources nested under Projects

Decide whether a Source URL nests under its Project (`/projects/$projectId/sources/$sourceId`) or stands alone (`/sources/$sourceId`).

### Not found from a get procedure

Decide whether a `get` procedure returns `null` for an unknown id or rejects with a not-found code.

### A change stream from main

Decide whether main gets one `app.changes` event iterator for changes that start there.

### After a restore

Decide whether a restore reloads the page or resets every query.

## Not verified

The StrictMode loss of the kept `app.errors` code is inferred from the source and not tested. The sketches that name future procedures were not compiled against a real contract.
