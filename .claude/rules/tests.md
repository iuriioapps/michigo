---
paths:
  - 'packages/**/*.test.ts'
  - 'apps/desktop/electron/**/*.test.ts'
  - 'apps/desktop/shared/**/*.test.ts'
  - '**/fixtures/**'
  - 'vitest*.ts'
  - '**/vitest*.ts'
---

# Node unit tests

These rules cover the Vitest tests that run in Node: `packages/*` and `apps/desktop/electron`. Renderer tests and stories are in `.claude/rules/components.md`.

## Setup

- Every Node project merges `vitest.node.ts` at the root: the Temporal polyfill, `TZ=UTC`, and `restoreMocks`, `unstubEnvs` and `unstubGlobals`. A new package copies the one-line `vitest.config.ts` of `packages/vocab`.
- The config undoes spies, stubbed env values and stubbed globals after each test, so a test does not restore them by hand. Fake timers are the exception: call `vi.useRealTimers()` in `afterEach`.
- Run one package with `pnpm test --project @michigo/<name>`. The Node projects run on Linux and Windows in CI, and on macOS in the workflow "Mac checks", which runs by hand, so build paths with `path` and `pathToFileURL`, never as POSIX strings.
- Coverage is gated for `packages/*/src/**`: 90 % of lines and 85 % of branches, per file. `pnpm check` runs `pnpm test --coverage`, the same as CI, so a gap fails before the push. Read coverage only from a full run: with `--project` or a path filter, Vitest drops files from the report, and the gate fails or reads 0 %.

## Resources and time

- A temp folder is a `test.extend` fixture that removes itself with `onCleanup`, as in `packages/log/src/log-file.test.ts`. On macOS the temp folder is behind the `/var` symlink, so wrap it in `realpath` when the code compares paths. When the test keeps a file in it open, such as a database, the fixture removes the folder with `onTestFinished`, as `dataDir` in `packages/storage` does. `onCleanup` runs before the hooks of the test that close the file, and Windows then refuses the delete.
- Anything a test opens (a port, a subscription, a watch) closes with `onTestFinished`, so a failing test does not leak it into the next one. A database that one test opens is a `using` declaration instead: `using db = await openDatabase(…)`.
- A test of the app that needs stores gets the real ones on a database in memory, from `createTestStores` in `@michigo/storage/testing`. Do not write a fake store: it would repeat the queries and drift from them. For a failure that is hard to cause, replace that one method in the test.
- Inject the clock (`now`) rather than fake it. A test that fakes timers names its `toFake` list.
- HTTP code takes `fetch` as an argument. Tests run it against a `node:http` server on port 0 (`docs/research/archives-and-downloads.md`).
- A budget from `docs/quality-targets.md` is measured and recorded in the PR, never asserted in a unit test.

## Fixtures

- Fixture files live in a `fixtures/` folder. Git, Oxfmt and `.editorconfig` leave every byte as it is, so a BOM, CRLF, Shift_JIS or UTF-16 file stays exact.
- Write fixture text yourself, with names you make up, or take it from a public-domain work. Copyrighted text (subtitles, lyrics, book passages) stays local and never enters a fixture.
- Large deterministic output, such as a parser's result for a fixture, is a golden file checked with `await expect(result).toMatchFileSnapshot('fixtures/<name>.json')`. Review every `-u` diff. Assert the behavior a test is about explicitly.
- A test at a trust boundary (IPC input, a downloaded file, a dropped archive) gets an `it.each` table of the inputs it must refuse.
