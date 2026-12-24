# Storage worker and Japanese search

This doc answers how the storage worker searches and sorts Japanese text without ICU, how it migrates and snapshots `michigo.db`, how it guards the file against a second process, how the worker entries are bundled, and how a reference library is generated for performance checks. It serves the implementation issues #137, #166, #178, #180, #182, #190, #221, #222 and #163, and builds on the decisions in #39, #46, #47, #52 and #117 and ADR 0002. Checked on 2026-12-03.

The spike scripts ran in a local scratch folder, written `<scratch>` below, and are not committed. Each result names its method, so it can be run again.

All measurements ran on an Intel Core i9-9880H Mac (x86_64) inside the installed Electron 45.5.0 (x64): Node 24.22.3, SQLite 3.54.1, ICU 78.2. Scripts ran with `ELECTRON_RUN_AS_NODE=1` and did the database work in a `worker_threads` worker, unless a section says otherwise. Other research agents ran on the same machine at the same time, so each number is a median of 3 to 7 runs and can vary by about 2x between sessions. This is the reference machine of `docs/quality-targets.md`, but the issues still measure their budgets in the app. The scripts are in `<scratch>/storage/`.

## The synthetic library behind the numbers

The generator (`gen.mjs`, seeded PRNG) writes 50,000 words with 60,714 Spellings, a katakana reading each, an English gloss on 90% of words and a learner translation on 5%. 15% of the words are loanwords in katakana with ー and small kana. It also writes 3,000 Sources with 400 Sentences each: 1,200,000 Sentences and 17,978,049 characters. Words in Sentences follow a skewed draw, so some words are common.

The Sentence text is at the high end. #67 counts 5.9 million occurrences on 3,000 Sources (about 2,000 tokens per Source), which suggests about 10 million characters. Scan times scale with rows and bytes, so the real library should be faster than the numbers below.

## Search uses a stored folded key, not a SQL function

Recommendation: the storage worker computes one folded search key per word in JavaScript at write time and stores it in a column. The query folds the search text with the same function and uses `instr(search_key, ?) > 0`. A JavaScript SQL function registered with `db.function()` is too slow for the 200 ms budget.

### The fold function

```js
export function fold(s) {
  const n = s.normalize('NFKC').toLowerCase();
  let out = '';
  for (let i = 0; i < n.length; i++) {
    const c = n.charCodeAt(i);
    // ァ..ヶ and ヽヾ sit 0x60 above their hiragana.
    out +=
      (c >= 0x30a1 && c <= 0x30f6) || c === 0x30fd || c === 0x30fe
        ? String.fromCharCode(c - 0x60)
        : n[i];
  }
  return out;
}
```

NFKC turns full-width Latin and digits into ASCII and half-width katakana into full-width katakana, and it composes a kana with a combining voiced mark. `toLowerCase()` is locale independent. The map then turns katakana into hiragana. The search key joins every Spelling, the reading, the gloss on display and the translation with `\n`, so a match cannot span two fields. The query fold must drop `\n`.

### Measured: word search over 50,000 words

Each query is the count plus one page of 100 rows sorted by the folded reading, as the Data table asks for (`docs/research/data-table.md`).

| Query (folded) | Matches | Stored key: count | Stored key: page | SQL function: count | SQL function: page |
| --- | --- | --- | --- | --- | --- |
| か (also カ) | 2,989 | 10 to 23 ms | 7 to 23 ms | 150 to 168 ms | 14 ms first page, 300 ms last page |
| ｶﾞ (folds to が) | 3,069 | 12 ms | 3 ms | 157 ms | 15 to 334 ms |
| こー | 220 | 11 to 21 ms | 19 to 25 ms | 160 ms | 80 to 307 ms |
| No match | 0 | 9 to 18 ms | 20 ms (see the sort section) | 150 to 178 ms | 300 to 335 ms |

The SQL function variant calls `fold()` on the reading, gloss, translation and every Spelling of each row. That is about 210,000 JavaScript calls per query at about 0.7 µs each, so the count alone takes 150 ms and a page with a sort takes 300 ms. The stored key stays at 10 to 25 ms for each of the two queries. Folding 50,000 readings in JavaScript took 19 ms, so the write side is cheap.

### Edge cases (measured with `edge.mjs`)

| Input | Folded | Note |
| --- | --- | --- |
| ヴァイオリン | ゔぁいおりん | ヴ maps to ゔ (U+3094), so hiragana and katakana input meet |
| コーヒー, こーひー, ｺｰﾋｰ | こーひー | ー (U+30FC) is shared by both scripts and stays. Half-width ｰ becomes ー |
| ｶﾞｯｺｳ | がっこう | Half-width kana plus a half-width voiced mark compose to one character: 5 code units become 4 |
| ッ, つ | っ, つ | Small and large kana stay different, which is correct |
| ヵ, ヶ | ゕ, ゖ | Hiragana forms exist. A learner who types か for ヶ月 does not match: that is a reading, not a fold |
| ヽヾ | ゝゞ | The kana iteration marks fold. 々 (kanji iteration) stays |
| ヷ ヸ ヹ ヺ | unchanged | No hiragana form exists. Typed in hiragana as わ plus U+3099, they do not match |
| ゟ, ヿ | より, こと | NFKC expands the digraphs |
| ゛ (U+309B) | space plus U+3099 | The spacing voiced mark does not compose: か゛ never matches が. Map U+309B and U+309C to U+3099 and U+309A before NFKC if this matters |
| ㍻, ㌔, ① | 平成, きろ, 1 | NFKC expands squared words and circled digits |
| ～ (U+FF5E), 〜 (U+301C) | ~, 〜 | Two different results. Map both to one character if the learner searches for them |
| İstanbul | i̇stanbul | `toLowerCase()` adds U+0307, so the length changes |
| Straße, STRASSE | straße, strasse | No full case folding, which is fine for English glosses |

The fold changes the length of the text in several rows of this table. **A match position in the folded key is not a position in the original text.** Word views do not highlight, so this does not matter there. Anything that highlights a folded match needs an offset map.

### The gloss on display is not in `michigo.db`

The search rule of #52 includes "the gloss on display", but glosses live in the Dictionary files in `reference/` (ADR 0002). Two ways exist:

- Store the folded gloss on display in the word's search key, and rebuild it in the storage worker when a Dictionary is added, replaced or removed. The search stays at the numbers above.
- Search the Dictionary file at query time. A `LIKE` scan over a synthetic JMdict-sized table (527,778 rows, 32 MB) took 155 ms, and `instr(lower(…))` took 476 ms. That is most of the budget before the word query starts, and it matches every gloss of an entry, not only the one on display.

The first way fits the budget. It keeps derived text from a Dictionary in `michigo.db`, which ADR 0002 does not forbid (it forbids a reference), but the owner should confirm it in #180.

## The Sentence scan is near the budget at this scale

Recommendation: text search over Sentences (#47, #190) stays literal, as #47 decided, with no folded column. The query asks for the first page in Source order and stops early. The count is capped, or it arrives in a second query. A trigram index stays the later step that #47 names.

### Measured: 1,200,000 Sentences

| Query | Matches | Full count, `instr` | Full count, `LIKE '%…%'` | First 100 in Source order | Count capped at 1,000 |
| --- | --- | --- | --- | --- | --- |
| か | 325,647 to 358,691 | 240 to 300 ms | 142 to 201 ms | 0.1 ms | 1 ms |
| ガッ | 457 to 1,200 | 266 to 295 ms | 155 to 182 ms | 21 to 24 ms | 210 to 268 ms |
| No match | 0 | 143 to 190 ms | 134 to 177 ms | 140 to 200 ms | 139 to 200 ms |

Other variants, same data:

- A narrow table that holds only the Sentence text scans 15% to 20% faster than the full Sentence row.
- `PRAGMA mmap_size = 1 GB` with a 256 MB cache cut the scans by about 25%.
- The SQL function `fold(text)` took 2.5 to 3.1 s for any query. It is not an option for Sentences.
- One row of text per Source (3,000 rows) found the matching Sources in 9 to 105 ms. Splitting them back into Sentences in JavaScript took 320 to 520 ms for common queries, so this is slower overall.
- An FTS5 trigram table over the text answers a query of 3 or more characters in 0.1 ms. It added 100 MB to a 157 MB file, which every Snapshot would carry.

The 30 ms of #47 came from #39, which scanned 3,000 rows of whole-Source text with 6 million characters. A scan over Sentence rows costs more per row. On real data (about 10 million characters) a full scan should take about 80 to 120 ms. That fits the 200 ms budget, but with little margin. #190 must measure it, and decide how the results page shows a count over 1,000.

If the owner later wants Sentence search to ignore the kana difference, a stored folded column doubles the text (here 54 MB more) and needs the offset map for highlights.

## Sort by a folded reading in code point order

Recommendation: sort text columns by stored keys in SQLite's default `BINARY` order. The reading sort uses `reading_key = fold(reading)` with an index on `(reading_key, id)`. The meaning sort uses `meaning_key = fold(translation ?? gloss)` with an index on `(meaning_key, id)`. A Spelling column sorts by reading, as #52 says ("text by reading"). Do not use `Intl.Collator('ja')` for the table sort.

### What SQLite can do without ICU

SQLite has three built-in collations. `BINARY` compares with `memcmp()`, which for UTF-8 is code point order. `NOCASE` folds only the 26 ASCII letters. `RTRIM` ignores trailing spaces ([SQLite datatypes, section 7](https://www.sqlite.org/datatype3.html#collating_sequences)). `node:sqlite` has no method to register a collation: the `DatabaseSync` prototype in Electron 45 lists `function` and `aggregate`, but nothing for collations (measured with `info.mjs`). So a JavaScript collation cannot run inside `ORDER BY`, and a sort that SQLite can do with an index must use a stored key.

### What code point order gives for folded readings

Hiragana in code point order is close to gojūon order. A small kana sorts just before its large kana (ぁ before あ), and a voiced kana sorts after its plain kana (か, が, き). Two cases differ from a dictionary:

- ー (U+30FC) sorts after every hiragana, so こーひー comes after every other word that starts with こ.
- ゔ (U+3094) sorts after ん.

If the owner wants dictionary order for ー, the sort key can replace ー with the vowel of the kana before it (こーひー becomes こおひい). That is a short change in the key function, not in SQL.

### Measured: why not `Intl.Collator` in JavaScript

Sorting 50,000 readings with `Intl.Collator('ja').compare` took 266 ms, against 86 ms for a code point comparison. The collator sort alone is over the budget, it needs every matching row in JavaScript, and a stored rank would shift each time a word is added.

### Windows of rows: `LIMIT/OFFSET` is enough

| Query | Plan | Time |
| --- | --- | --- |
| No search, page at offset 0 | Index on `(reading_key, id)` | under 0.1 ms |
| No search, page at offset 49,900 | Same index | 0.5 ms |
| No search, keyset from the middle | Same index | 0.1 ms |
| Search, index walk (the planner's choice), common text | Index | 7 ms |
| Search, index walk, rare or no match | Index, every row visited in sort order | 42 to 170 ms |
| Search, `ORDER BY +reading_key, id` | Scan plus temporary B-tree | 20 to 28 ms at any offset |

Keyset paging cannot jump to the position of a dragged scroll bar, and offset paging costs at most 0.5 ms on the index. So the Data table keeps offset pages, as `docs/research/data-table.md` says. With search text, the index walk is a trap: for a rare match SQLite visits every row in sort order. The store writes `ORDER BY +reading_key` (the unary `+` stops SQLite from using the index for the sort) when the query has search text. The default sort by Occurrences aggregates the occurrence table per Scope, and #178 measures it.

## Migrations are TypeScript modules counted by `user_version`

Recommendation: one ordered array of migrations in `packages/storage/src/migrations/`, one TypeScript module each, exporting `{ version, up(db) }`. Most `up` functions run one SQL template string. The array is explicit in `migrations/index.ts`, so no bundler feature (`?raw`, `import.meta.glob`) is involved: Vite bundles the modules into the storage worker entry, and Vitest and `tsc` read them as plain TypeScript. A migration can also run JavaScript, which the search keys need: a change to the fold function is a migration that recomputes every key.

### The runner, in the storage worker before it reports ready

1. Open the file, set `busy_timeout`, `locking_mode = EXCLUSIVE` and `journal_mode = WAL` (see the next sections).
2. Read `PRAGMA user_version`. If it is higher than the last migration, report "newer database" and close without a write (#46, #137).
3. If it is lower and the file is not new, take a Snapshot with `backup()`.
4. For each pending migration: `BEGIN IMMEDIATE`, `up(db)`, `PRAGMA user_version = n`, `COMMIT`. One version per transaction, as #46 says.
5. Report ready.

Measured with `uv.mjs`: `PRAGMA user_version` inside a transaction rolls back with it, so a failed migration leaves the old version. `PRAGMA foreign_keys = off` inside a transaction has no effect, as the SQLite docs say ("This pragma is a no-op within a transaction"). A migration that rebuilds a table must therefore turn foreign keys off before `BEGIN` and run `PRAGMA foreign_key_check` before `COMMIT`. The runner can offer this as a flag on the migration.

`PRAGMA application_id` takes a 32-bit value and works in `node:sqlite` (measured). The first migration can set it, so that a restore can check that a file is a Michigo database before it checks `user_version`.

## Snapshots use `backup()` in the storage worker

Recommendation: take Snapshots with `backup(db, path)` from `node:sqlite` on the storage worker's own connection, with the default `rate` of 100 pages. Do not use `VACUUM INTO` for Snapshots.

### Measured: a 57 MB database

The database is the generator with 130 Sentences per Source (57.5 MB). "Same connection" means the worker wrote one row every 1 ms on the connection that ran the Snapshot. "Second connection" means another worker wrote on its own connection.

| Method | Writers | Time | Worker during the Snapshot | Result |
| --- | --- | --- | --- | --- |
| `backup()`, rate 100 | Same connection | 457 to 565 ms | Event loop free, longest gap 6 to 9 ms. 147 to 171 writes went through | `integrity_check` ok. The writes are in the copy |
| `backup()`, rate 1,000 | Same connection | 393 ms | Longest gap 27 ms | ok |
| `backup()`, rate 2^31 - 1 (one step) | Second connection | 410 to 492 ms | Event loop free. A query on the same connection waits for the step | ok |
| `backup()`, rate 100 or 1,000 | Second connection, one write every 20 ms or 500 ms | Never finished (stopped at 20 s) | 10,841 to 32,575 progress calls | Restarts without end |
| `VACUUM INTO` | Same connection | 726 to 747 ms | Worker blocked for the full time | ok, 0.2% smaller, rollback journal mode |
| `VACUUM INTO` | Second connection, one write every 1 ms | 880 ms | Worker blocked. The other connection wrote 1,123 rows meanwhile | ok |

The backup steps run off the worker's JavaScript thread: the event loop stays free, and only a query on the same connection waits for the current step. With rate 100 one step took a few milliseconds. A write through the same connection updates the copy, and the backup continues. A write through another connection restarts the backup, and the SQLite docs warn that it "may never run to completion" ([backup API](https://www.sqlite.org/backup.html)). The storage worker is the only connection (#117), and the exclusive lock below keeps it so. So `backup()` with rate 100 is safe here and keeps queries responsive.

`VACUUM INTO` gives a smaller file and purges deleted content ([VACUUM](https://www.sqlite.org/lang_vacuum.html)), but it blocks every query for about 0.75 s at 57 MB. #221 says a Snapshot must never delay the first window, and a frozen word table after the window shows is the same problem.

`rate` must be a positive integer: `-1` (all pages in one step, as in the C API) throws `RangeError` in `node:sqlite`. A copy made by `backup()` keeps the WAL flag in its header, so it opens in WAL mode, which is harmless.

## Guard the file with `locking_mode = EXCLUSIVE`

Recommendation: the storage worker sets `PRAGMA locking_mode = EXCLUSIVE` before `PRAGMA journal_mode = WAL`, then runs `BEGIN IMMEDIATE; COMMIT` at once to take the lock. A second process that opens the file gets `SQLITE_BUSY` after its busy timeout and shows the "database in use" dialog of #137. No lock file is needed.

### When two processes can reach one database

The single-instance lock is scoped to the user data directory ([Electron `app` docs](https://www.electronjs.org/docs/latest/api/app#apprequestsingleinstancelockadditionaldata)). `MICHIGO_DATA_DIR` moves the database but not `userData`. No code reads `MICHIGO_DATA_DIR` yet (a grep of the repo finds only `requestSingleInstanceLock` and `getPath('userData')` in `apps/desktop/electron/main.ts`), and #137 adds it. These cases pass the single-instance lock:

- Two instances with different `userData` and the same `MICHIGO_DATA_DIR`. In Electron 45, `--user-data-dir` moves `userData` and the single-instance lock, but not the log folder (measured by another research agent).
- An external tool (the `sqlite3` shell, DB Browser for SQLite) that opens `michigo.db` while Michigo runs.
- A data folder on a shared or network volume that two machines open.

WAL with a busy timeout (#46) lets such a process read and write in turn, but a restore swaps the file under it, and a migration can run while the other process uses the old schema. That is the reason to refuse the second process, not only to wait.

### Measured: two processes (`lock-holder.mjs`, `lock-other.mjs`)

- Process A set `locking_mode = EXCLUSIVE`, `journal_mode = WAL` and ran `BEGIN IMMEDIATE; COMMIT`. Process B opened the file and its first read failed after 1,034 ms (busy timeout 1,000 ms) with `errcode` 5, "database is locked".
- While A held the lock, its own `backup()` (297 ms) and `VACUUM INTO` both worked.
- No `-shm` file existed. In exclusive mode WAL keeps its index in heap memory ([PRAGMA locking_mode](https://www.sqlite.org/pragma.html#pragma_locking_mode)).
- After A closed, B read the file, and the `-wal` file was gone.

The lock is a POSIX lock, so the OS releases it when a process dies, and no stale lock remains after a crash. Measured with `restart.mjs`: after `worker.terminate()` and after a worker died from an uncaught error, a new worker in the same process opened the file and wrote. So the restart rule of #117 works with the exclusive lock.

The cost: the `sqlite3` shell cannot read `michigo.db` while Michigo runs. A developer reads a Snapshot instead. Exclusive mode must be set before WAL mode, because a file that enters WAL in exclusive mode cannot go back to normal locking without leaving WAL ([PRAGMA locking_mode](https://www.sqlite.org/pragma.html#pragma_locking_mode)).

## Bundle each worker as its own entry and load it by path

Recommendation: list every Node entry in the `main.entry` object of `vite-plugin-electron/simple`, and start each one with a path built from the main module's folder, the way `main.ts` already finds `preload.cjs`. Do not use `new Worker(new URL('./x', import.meta.url))`.

```ts
electron({
  main: {
    entry: {
      'main': 'electron/main.ts',
      'storage-worker': 'electron/storage-worker.ts',
      'batch-plan-worker': 'electron/batch-plan-worker.ts',
      'tokenizer': 'electron/tokenizer.ts'
    }
  },
  preload: {/* unchanged */}
});
```

```ts
new Worker(path.join(moduleDir, 'storage-worker.js'), { workerData });
utilityProcess.fork(path.join(moduleDir, 'tokenizer.js'), [], { serviceName: 'tokenizer' });
```

### Evidence from the source of vite-plugin-electron 1.2.0

The installed version is 1.2.0 (published 2026-10-31, the latest). `entry` is typed as Vite's `LibraryOptions['entry']`, so it accepts a string, an array or an object. The plugin builds in library mode with `formats: ['es']` (because `apps/desktop/package.json` has `"type": "module"`), `fileName: () => '[name].js'` and `outDir: 'dist-electron'` (`dist/utils-*.mjs`, `createElectronViteDefaults`). So each key of the object becomes `dist-electron/<key>.js`.

### Measured: a spike build with Vite 8.4.0 and the plugin 1.2.0 (`<scratch>/storage/bundle/`)

The spike has the four entries above and a module that all of them import. `vite build` wrote `main.js`, `storage-worker.js`, `tokenizer.js`, `plan-worker.js` and one shared chunk `shared-<hash>.js`, all ES modules. The app then ran in real Electron 45.5.0 (not as Node), once from the folder and once from an `app.asar` made with `@electron/asar` 4.3.4:

| Started as | From the folder | From `app.asar` |
| --- | --- | --- |
| `new Worker(path.join(moduleDir, 'storage-worker.js'))` with `node:sqlite`, exclusive lock, WAL, FTS5 trigram and `backup()` | Works | Works |
| `utilityProcess.fork(path.join(moduleDir, 'tokenizer.js'))` | Works | Works |
| The shared chunk, imported by each entry | Works | Works |
| `new Worker(new URL('./plan-worker.ts', import.meta.url))` | `Cannot find module '/assets/plan-worker-<hash>.js'` | Same error |

Vite treats `new Worker(new URL(…, import.meta.url))` as a browser Web Worker ([Vite features: Web Workers](https://vite.dev/guide/features#web-workers)). It emitted an IIFE bundle under `/assets/` with an absolute path, replaced `node:worker_threads` with an empty browser stub (so `parentPort` is undefined) and replaced `import.meta.url` with `self.location.href`. That pattern is broken for Node workers in both places.

`electron-builder.yml` already packs `dist-electron/**`, so new entries need no change there. This rechecks node:sqlite in a worker on Electron 45 (the earlier spike on `research/sqlite-worker` used Electron 44). The spike ran without the fuses of `electron-builder.yml`. The CI spike of #117 showed that a worker loads from `app.asar` with those fuses on Electron 44, and #141 checks the packaged app on six builds. The native Lindera binding of the tokenizer process must be unpacked from the asar: that belongs to ADR 0005 and `.claude/rules/tokenizer.md`.

## The reference library generator lives in `storage`

Recommendation: put the generator in `packages/storage/src/fixtures/`, because only `storage` may hold SQL. It runs the real migrations on an empty file, then writes through the same store methods that #166 builds, with synthetic tokens in place of tokenizer output. It never calls the tokenizer.

### Shape

- `seedLibrary(stores, { preset, seed })` with two presets. `reference` makes 3,000 Sources in Projects, 50,000 words, about 400 Sentences per Source and about 2,000 tokens per Source (to match the 5.9 million occurrences of #67). `screenshots` makes a small fixed library for #163.
- A seeded PRNG (for example mulberry32, as in `gen.mjs`) makes every run the same. Timestamps come from a fixed `Temporal.Instant`, so screenshots do not change from day to day.
- Words come from a synthetic lexicon with Spellings, a katakana reading, a gloss and a translation on a few, as described in the first section. Occurrences follow a Zipf-like draw, so Gap words and Coverage look like real data.
- The `screenshots` preset uses short Japanese sentences written for the fixture. Do not copy subtitles or book text (CLAUDE.md, "Public repository").
- Each Source commits in its own transaction, as the real import does. The generated file is not committed. A CI step or a local command makes it and copies it into a folder that `MICHIGO_DATA_DIR` points at.

### How it runs

The packages use extensionless imports and `moduleResolution: "bundler"` (`tsconfig.base.json`), so plain `node` with type stripping cannot run them. Vitest already resolves them. A Vitest file in `packages/storage/src/fixtures/` that writes to a path from an environment variable is the smallest runner. It runs on Node 24.22.1 with SQLite 3.53.4 (measured on this machine), and the file format is the same as in Electron's SQLite 3.54.1. Playwright for #163 then starts the packaged app with `MICHIGO_DATA_DIR` set to a copy of the generated folder.

### Measured in the app's own store

`seedLibrary` in `packages/storage/src/fixtures/library.ts` writes 3,000 Sources, 50,000 words and 6 million occurrences through the store of #166 in 6.5 minutes, as a 387 MB file. Measured on the reference machine on Node 24, with this library on disk:

| Action                                                      | Time                  |
| ----------------------------------------------------------- | --------------------- |
| Save one more Source of 400 Sentences and 2,000 occurrences | 132 ms (median of 60) |
| Occurrences per word over the whole library                 | 256 ms                |
| Known and counted occurrences of each of the 3,000 Sources  | 10 to 21 s            |

**The counts per Source cannot come from the occurrence table when a Project opens.** They need a stored count. A larger `cache_size` changes the save by about 10%, so SQLite keeps its default.

### Measured cost of the spike

`gen.mjs` wrote 50,000 words and 60,714 Spellings in 0.5 to 1.0 s and 1,200,000 Sentences in 3.1 to 4.4 s, one transaction per Source, inside Electron. It did not write occurrences. #39 measured 34 s for 3 million token rows with an FTS index, so the full `reference` preset should take well under a minute. That is acceptable for a file that is built once and cached.

## Sources

| Source | What it settles |
| --- | --- |
| [SQLite datatypes, section 7: collating sequences](https://www.sqlite.org/datatype3.html#collating_sequences) | `BINARY`, `NOCASE` (ASCII only) and `RTRIM` are the only built-in collations |
| [SQLite backup API](https://www.sqlite.org/backup.html) | Writes on the same handle update the copy; other connections restart it, possibly forever |
| [SQLite VACUUM](https://www.sqlite.org/lang_vacuum.html) | `VACUUM INTO` gives a consistent, minimal copy; the backup API uses fewer CPU cycles and runs incrementally |
| [SQLite PRAGMA](https://www.sqlite.org/pragma.html) | `locking_mode` EXCLUSIVE keeps other processes out and avoids shared memory in WAL; `foreign_keys` is a no-op in a transaction; `user_version` |
| [Node 24 `node:sqlite`](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) | `backup()` options (`rate` is a positive integer, default 100), `function()` options, release candidate status |
| [Electron `app` API](https://www.electronjs.org/docs/latest/api/app#apprequestsingleinstancelockadditionaldata) | The single-instance lock is scoped to the user data directory |
| [Vite features: Web Workers](https://vite.dev/guide/features#web-workers) | Vite detects `new Worker(new URL(…))` as a Web Worker |
| `vite-plugin-electron` 1.2.0, `dist/utils-*.mjs` and `README.md` | `entry` accepts an object; library mode with `[name].js` in `dist-electron` |
| `apps/desktop/vite.config.ts`, `electron/main.ts`, `electron-builder.yml` | Current entries, the path pattern for `preload.cjs`, the packed folders and fuses |
| `docs/research/database-fts.md` (#39) | The earlier 30 ms scan and 34 s bulk insert |
| `docs/research/data-table.md` | Offset pages of 100 rows and the counts per view query |
| #46, #47, #52, #117, #137 | WAL and busy timeout, literal Sentence search, the search rule, the worker design, the dialogs |
| Spike scripts in `<scratch>/storage/` | Every number marked as measured |

## Open points

| Point | Who settles it |
| --- | --- |
| Storing the folded gloss on display in `michigo.db`, rebuilt when the Dictionaries change | Owner, in #180 |
| How the Sentence results page shows a count over 1,000, and the full scan time with real text | #190 |
| Whether the reading sort maps ー to the vowel before it | Owner, in #178 |
| The word query timings on the reference machine, with the Occurrences aggregation of a Scope | #178 |
| The worker entries and `utilityProcess` with the fuses of the packaged app on Windows and Linux | #141 |
| The Snapshot time of the real library, and whether rate 100 keeps the word table under 100 ms of feedback | #221 |
| Whether a dev build and a packaged build share `userData` and so the single-instance lock | #137 |
