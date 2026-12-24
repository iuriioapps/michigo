---
paths:
  - 'packages/storage/**'
---

# Storage

The storage worker holds the only connection to `michigo.db` (ADR 0002). The measurements and reasons behind these rules are in `docs/research/storage-worker-and-search.md`.

## Search and sort

- Every text column that is searched or sorted has a stored folded key, computed in JavaScript at write time by one `fold()` (`packages/storage/src/fold.ts`): NFKC, lower case, and katakana to hiragana.
- A query folds the search text with the same `fold()` and matches with `instr(key, ?) > 0`. Never fold inside SQL with `db.function()`, which is about ten times slower and misses the 200 ms budget.
- The word search key joins every Spelling, the reading, the gloss on display and the translation with `\n`, so a match cannot span two fields. A query replaces `\n` with a space.
- Sort by the stored keys in SQLite's default `BINARY` order. The rows of a Scope are materialized before the sort, so an index on a key would not help. Do not sort with `Intl.Collator`.
- Sentence search stays literal, as #47 decided, and stops at the first page.
- A change to `fold()` is a migration that recomputes every key.

## Migrations

- **Until v1 is released, the schema is one migration, `001-schema.ts`.** Change it in place. A development database from before the change is deleted, not migrated.
- After the release, a released migration is never edited, and a change is a new one.
- One TypeScript module per migration in `src/migrations/`, exporting `{ version, up(db) }`, listed in order in `src/migrations/index.ts`. No `?raw` or `import.meta.glob`, so Vite, Vitest and `tsc` read them the same way.
- `PRAGMA user_version` counts them. Before it reports ready, the worker refuses a newer database, takes a Snapshot of an older one, and runs each pending migration in its own `BEGIN IMMEDIATE` transaction with its `user_version`.
- `PRAGMA foreign_keys` does nothing inside a transaction. A migration that rebuilds a table turns it off before `BEGIN` and runs `PRAGMA foreign_key_check` before `COMMIT`.

## Snapshots and the file lock

- A Snapshot is `backup()` from `node:sqlite` on the worker's own connection. Not `VACUUM INTO`, which blocks the worker.
- The worker sets `PRAGMA locking_mode = EXCLUSIVE` before `journal_mode = WAL`, then runs `BEGIN IMMEDIATE; COMMIT` to take the lock. A second process gets `SQLITE_BUSY`, which is the "database in use" case. No lock file.

## Calls to the worker

Main calls the stores over oRPC (ADR 0010). A new store method is one method in its interface and one procedure in `src/router.ts`, with `type<…>()` for its input. A method takes one input, because a procedure does.

- `copyWhole` in `src/rpc.ts` keeps a large value cheap. Never replace it with the default serializer, and keep the tests that guard it when oRPC changes.
- One call costs about 0.1 ms, so an action over many items is one call with all of them, never one call per item.
- A Source goes to the worker in parts when it is long: copying 50,000 words blocks main for 27 ms, and the limit is 50 ms.
- A method that streams progress or can be canceled awaits `setImmediate` between items. SQLite blocks the thread, so without that pause the worker never reads the message that cancels.
- A stream fails after its call has returned, so the log and the error codes of `serve.ts` and `client.ts` miss it. The first store method that streams adds both: the worker logs the error and maps it to its code with `mapEventIterator`, as `logCalls` does, and the client turns the `AbortError` of a dead worker into `storage.stopped`.
- Stream progress, never rows. A stream does not wait for its reader, so main holds every item that is not read yet.

## Workers in the bundle

- Each worker is its own entry in the `main.entry` object of `vite-plugin-electron/simple` in `apps/desktop/vite.config.ts`. Main starts it by a path from its own folder, as it finds `preload.cjs`.
- Never `new Worker(new URL('./x', import.meta.url))`: Vite builds that as a browser Web Worker.

## Fixtures

- The reference library generator (3,000 Sources, 50,000 words) lives in `src/fixtures/`. It runs the real migrations and writes through the store methods with synthetic tokens. It never calls the tokenizer.
