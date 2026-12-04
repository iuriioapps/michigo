---
paths:
  - 'apps/desktop/src/**'
---

# Renderer

## Routing

TanStack Router, file-based, with three constraints the code cannot explain:

- Hash history, not browser history. Production loads the renderer from a `file://` URL, where pushState paths do not resolve. Set in `src/router.tsx`.
- `src/routeTree.gen.ts` is generated but committed. The plugin runs only under `vite dev` and `vite build`, and CI runs `turbo run typecheck` on its own. It is excluded from lint and format instead of from git.
- **`autoCodeSplitting` stays off.** Splitting emits dynamic `import()` calls, and Chromium treats `file://` as an opaque origin, so they fail once packaged.

A `-` prefix keeps a path out of the route tree: `src/routes/-components/` holds the components that exactly one route uses. `routeFileIgnorePattern` excludes test files, or `settings.test.tsx` would become `/settings/test`.

### Routes and loaders

`createAppRouter` in `src/router.tsx` builds the router with `queryClient` in its context, and `main.tsx` and the test harness both call it. Change a default there, never in one caller.

- A path segment holds what names the page: the Project, the Source, the tab, the Settings section. A tab or a section is a child route, so other screens link to it with a typed `<Link to>`.
- View state (Scope, the Known value, pills, search text, sort, selection) stays out of the URL, as ADR 0008 decides. The Word detail panel is not a route.
- A loader awaits only the data that decides whether the page exists, and throws `notFound()` when it does not. `projects.$projectId.tsx` is the reference. Data that may fill in after starts without waiting: `void queryClient.query(opts).catch(() => undefined)`.
- A loader reads with `queryClient.query({ ...opts, staleTime: 'static' })`. `ensureQueryData`, `fetchQuery` and `prefetchQuery` are deprecated in Query 5.108.
- A search param is validated with a Zod 4 schema passed straight to `validateSearch`, each field written as `.default(x).catch(x)`. `@tanstack/zod-adapter` is for Zod 3 only.
- `<Link>` for anything the learner clicks, `useNavigate` only after an action. A component outside its route file reads params through `getRouteApi`. Nav arrays are typed with `linkOptions`.
- No `.lazy.tsx` route and no `React.lazy`: both emit a dynamic `import()`, which fails under `file://` like code splitting does.

## Data from the main process

Reach main through `orpc` and `rpc` from `src/lib/rpc.ts`. Both are derived from the contract in `shared/contract/`, so a call is typed and its query key comes with it:

```ts
const projects = useQuery(orpc.projects.list.queryOptions());
const create = useMutation(orpc.projects.create.mutationOptions({ onSuccess }));
void queryClient.invalidateQueries({ queryKey: orpc.projects.key() });
```

Use `orpc` inside components and `rpc` for a call outside TanStack Query. A failed call rejects with an `ORPCError` whose `code` is a Michigo code such as `anki.closed`, `BAD_REQUEST` for input that failed the contract, or `INTERNAL_SERVER_ERROR`. Main already logs every failed call, so the renderer does not log query or mutation errors again.

The reasons and sources behind this section are in `docs/research/tanstack-router-and-query.md`.

### Reads

- `useQuery` with an inline pending state is the default. `useSuspenseQuery` reads only data that the route's loader awaited.
- Keys come from `orpc` only, never by hand. An exact invalidation of a domain that also has a stream uses `orpc.<domain>.key({ type: 'query' })`, or it restarts the stream.
- Data that never changes once loaded, such as a Source's text, is `staleTime: 'static'` and keyed by its revision. The refresh after a write skips it.
- `networkMode` stays `'always'`. The default pauses every call while Chromium reports the machine offline.
- A word table asks for one query per window of rows plus a count query, with `placeholderData: keepPreviousData`. Not `useInfiniteQuery`, which refetches every page above a change.

### Writes

- **Every write goes through `useMutation`, and nothing else refreshes a screen.** `createQueryClient` sets `staleTime: Infinity` with no refetch on focus or reconnect. Its `MutationCache` refreshes every active query except streams after each write, and the mutation stays pending until the refresh ends. Overlapping writes of one procedure refresh once, after the last, so a fast run of K presses keeps its optimistic marks. A direct `rpc` write leaves screens with old data.
- A write that changes nothing on screen, or that repeats fast, opts out with `meta: { refresh: false }`. A screen too slow for the blanket refresh gets an exact list of keys in `src/lib/invalidate.ts` instead, after a measurement.
- TanStack runs every `mutate()` call. Disable the control while pending, and check a per-item pending state with `useMutationState` when one hook acts on many items.
- Show a change at once with the cache approach (`onMutate` writes, `onError` rolls back, `onSettled` invalidates) when several places show it. Draw `mutation.variables` when only one place does.
- Writes whose order matters share a mutation `scope: { id }`, so they run one after another.

### Long actions and streams

- A long action is a `useMutation` whose `mutationFn` loops over the event iterator from `rpc` with its own `AbortController`. Cancel aborts it, and an error after the abort means canceled. Never model a write as a query, because an invalidation or a remount runs a query again.
- Status that main owns and that the page only watches (downloads, Anki, the Tokenizer) is an event iterator read with `orpc.<path>.experimental_liveOptions()`. Never await it in a loader, never read it with `useSuspenseQuery`, and ignore its `isFetching`.
- A stream that lives as long as the window starts once in `main.tsx`, outside React, as `followMainErrors` in `src/lib/main-errors.ts` does. An effect that StrictMode runs twice can drop the first event.

### Tests

Tests render with `renderRoute` from `src/test/render.tsx`. It builds the app's own router and QueryClient on a memory history and returns both. Its stub answers every procedure in place of main, and a stub function receives the call's `signal` as its second argument. A new procedure gets a stub entry there.

## Text

Every string the learner sees is a key in `src/locales/en/translation.json`, read with `t()` from `useTranslation()`. The rules and their sources are in `docs/quality-targets.md` ("Language") and `docs/research/i18next-and-temporal.md`.

- After a change to the catalog, run `pnpm --filter @michigo/desktop exec i18next-cli types`. It rewrites `src/i18n/resources.d.ts`, which is generated, committed and excluded from lint and format like `routeTree.gen.ts`. `src/i18n/i18next.d.ts` is ours to edit.
- `pnpm i18n` fails on stale types and on hardcoded text. Its linter misses a string inside an expression (`aria-label={a ? 'x' : 'y'}`) and in an object literal. `src/i18n/untranslated.test.tsx` catches both on screen: it marks every catalog value with `markCatalogText()` and fails on text outside the marks.
- A new screen or screen state adds a case to that test. Each case also runs `findAxeViolations` from `src/test/axe.ts`, which fails on a serious or critical axe violation.
- A count is a plural key with `_one` and `_other` and `{{count, number}}`. Never build a sentence by concatenation.
- A failure shows its code, never its message, through `errorCode()` from `src/lib/error-code.ts`. An `ORPCError` gives its code (a Michigo code, `BAD_REQUEST` or `INTERNAL_SERVER_ERROR`), and any other error gives `renderer.uncaught`, because its message can be oRPC's English or the learner's text.
- A failure the feature expects (`anki.closed`, a failed download) shows its own sentence from an `errors.<code>` key, with a retry, as ADR 0009 says. Any other failure shows `errors.inline` in the page, or the route error screen with `errors.code`.
- An instant on screen is `<InstantTime value={ms} format="date" />` (or `"dateTime"`) from `src/components/instant-time.tsx`. It formats through the catalog's `format.*` keys, which take a `Temporal.Instant`, inside `<time dateTime>`. A sentence around a date is its own key with `{{date, datetime(…)}}`.
- Japanese text has `lang="ja"`. Text the learner typed, which may or may not be Japanese, gets `lang={textLang(text)}` from `src/lib/lang.ts`.
- `src/test/render.tsx` loads the catalog, as `main.tsx` does, and the tests run with `TZ=UTC`.

## UI components

Styling is hand-written, with no shadcn and no `cva`. Behavior (focus, anchoring, keyboard) comes from Base UI, a headless library. See `docs/adr/0008-base-ui-for-behavior-and-tanstack-for-state-and-tables.md`. A variant is a plain lookup object:

```ts
const variants = { default: '…', outline: '…' } as const;
```

`cn()` is a plain join with no `tailwind-merge`, so two rules follow:

- A variant map sets only the utilities that the base string leaves unset.
- `className` from a caller is for layout only (margin, width, grid placement). Padding and color come from the variant.

There is no `asChild`. A component whose look others borrow exports its class string too, as `button.tsx` exports `buttonClasses()`. A router `<Link>` takes that string directly.
