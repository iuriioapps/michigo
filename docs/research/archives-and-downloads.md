# Archives, downloads, CSV and test fixtures

This doc picks the libraries and numbers for every archive, download and CSV path in v1: the zip reader for Yomitan dictionaries and dropped Source archives, the zip writer for a Backup, the archive limits, the `tar.zst` reader for the Tokenizer dictionary, the HTTP client and resume rules, the default Manifest URL, one CSV parser, and the subtitle test fixtures. It serves #138, #162, #174, #176, #184, #186, #192, #196, #222, #172 and #173, under the decisions #45, #46, #57, #58, #65, #86, #97 and ADR 0006. Checked on 2026-12-03.

The spike scripts ran in a local scratch folder, written `<scratch>` below, and are not committed. Each result names its method, so it can be run again.

## How the facts were checked

Every "measured" number comes from a script in `<scratch>/archives/spike/`, run inside Electron 45.5.0 as Node (`ELECTRON_RUN_AS_NODE=1`, Node 24.22.3, zstd 1.6.0). Electron main and utility process checks ran in Electron itself. The machine is an Intel Core i9-9880H Mac (x86_64, 16 threads, 32 GB, internal SSD), with the x64 Electron. It is the reference machine of `docs/quality-targets.md`.

| Library | Version | Published | License | Runtime dependencies |
| --- | --- | --- | --- | --- |
| `yauzl` | 3.4.0 | 2026-06-07 | MIT | `pend` |
| `@zip.js/zip.js` | 2.25.1 | 2026-11-29 | BSD-3-Clause | none |
| `yazl` | 3.3.1 | 2024-11-23 | MIT | `buffer-crc32` |
| `tar-stream` | 3.3.0 | 2026-11-23 | MIT | `streamx`, `b4a`, `fast-fifo`, `bare-fs` |
| `tar` (node-tar) | 8.1.0 | 2026-12-02 | BlueOak-1.0.0 | none |
| `csv-parse` | 7.0.3 | 2026-09-25 | MIT | none |
| `papaparse` | 5.7.1 | 2026-11-11 | MIT | none |

`tar` 8.1.1 and 8.1.2 were less than a day old, so the spike used 8.1.0. `fflate` 0.8.3 and `node-stream-zip` 1.17.0 were read but not run (see the zip reader section).

## Zip reading: yauzl with one shared policy

**Use `yauzl` 3.4.0 for every zip that Michigo reads: Yomitan dictionaries (#192), dropped Source archives (#174) and Backup restore (#222).** Open it with `{ lazyEntries: true, autoClose: false, validateEntrySizes: true }` and keep `strictFileNames: false`. Before any entry is inflated, one pure policy function checks the central directory: entry count, names, the encrypted flag, sizes, ratio, overlap and duplicate names. Each wanted entry then streams through `openReadStreamPromise`, and yauzl stops it at the declared uncompressed size.

### Why yauzl

- It reads the central directory from a file descriptor with random access and never scans local headers, as its README states as a design rule. `zipfile.entryCount` comes from the end record, so a count over the limit is refused before one central record is read.
- It validates names itself: `/…`, `C:/…` and `..` segments raise an error. With `strictFileNames: false` it turns `\` into `/` first, for the zips that .NET 4.5 to 4.6.1 wrote with backslashes (README). The `..` check then still applies.
- It refuses to inflate an encrypted entry, and `entry.isEncrypted()` exposes the flag.
- It uses Node streams and `node:zlib`, so inflate runs on the libuv thread pool.
- It reads Zip64 sizes and offsets. The Backup spike below read an entry whose local header starts at 4,723,876,598 bytes.

### Results on crafted zips

The fixtures come from `<scratch>/archives/scripts/make_fixtures.py`. Both libraries ran the same policy (`policy.mjs`), with the ADR 0006 caps and a ratio cap of 200.

| Fixture | What it does | yauzl | zip.js |
| --- | --- | --- | --- |
| `bomb.zip` | 1 GiB of zeros in 1 MB | Refused: entry size, 1 ms | Refused: entry size, 1 ms |
| `bomb-ratio.zip` | 200 MiB of zeros in 0.2 MB, under the size cap | Refused: ratio, 1 ms | Refused: ratio, 1 ms |
| `liar.zip` | Both headers claim 1,000 bytes, data inflates to 1 GiB | Stopped at 16 KiB: "too many bytes in the stream" | Stopped: "Invalid uncompressed size" |
| `overlap.zip` | 50 central records on one 1 GiB bomb | Refused: entry size | Refused: entry size |
| `overlap-random.zip` | 50 records on one honest 8 MB entry (ratio 1) | Refused: overlap | Refused: overlap |
| `name-*.zip` | `../`, `/tmp/`, `a/../../`, `C:/`, backslashes | Library error, whole archive | Library error "Unsafe filename" |
| `name-nul.zip` | NUL byte inside the name | Passed by the library, refused by the policy | Same |
| `encrypted.zip`, `zipcrypto.zip`, `aes.zip` | Flag bit only, real ZipCrypto, real AES-256 | Refused: encrypted | Refused: encrypted |
| `duplicate-names.zip` | `index.json` twice | Refused by the policy | Refused by the policy |
| `zip64-big.zip` | One 4.5 GiB entry | Refused: entry size, 1 ms | Same |
| `zip64-many.zip` | 70,001 entries, Zip64 end record | Read: 2.3 s, +89 MB RSS | Read: 1.0 s, +300 MB RSS |

The overlap check is the one rule that no library gives: the sum of the compressed sizes must not exceed the file size. It catches the Fifield style of bomb even when every entry looks honest.

### Speed on real data

Measured: the whole `JMdict_english.zip` of 2026-12-04 (15.7 MB, 55 entries, 172 MB inflated) streamed to a counting sink, 5 runs each in a fresh process.

| Library | Time          | Longest event-loop block |
| ------- | ------------- | ------------------------ |
| yauzl   | 396 to 404 ms | 3 to 4 ms                |
| zip.js  | 624 to 666 ms | 9 to 11 ms               |

### Candidates that lost

- `@zip.js/zip.js` passed every case and has a Zip64 writer, but it is 1.6 times slower here, its `getEntries` held 300 MB for 70,000 entries, and a file reader in Node needs either `fs.openAsBlob` or a hand-written `Reader` (see the Backup section for why `openAsBlob` fails).
- `fflate` reads a zip from one `Uint8Array` in memory, and its streaming `Unzip` parses local headers instead of the central directory. Its writer emits only the classic end record (`wzf` in `lib/index.cjs`), so it cannot write a Backup over 4 GB.
- `node-stream-zip` reads the central directory and Zip64, but it has no writer, and its 1.16.0 release came after a gap of four years. Not run.
- An own reader on the central directory needs Zip64, CP437 names, data descriptors and the checks above. yauzl is 120 kB with one dependency, so an own reader saves nothing.

### Where the code goes

yauzl imports `node:fs` and `node:zlib`, so the zip code sits in a Node-only entry of `packages/reference` and `packages/source`, and each declares `yauzl` in its own `package.json` (ADR 0007). The shared policy is a few pure functions. `quality-targets.md` forbids library messages in the log, and yauzl puts the entry name into its messages ("invalid relative path: ../evil.json"), so the reader maps them to Michigo codes such as `archive.unsafe-name`.

## Zip writing for Backup: yazl

**Use `yazl` 3.3.1 for the Backup zip.** It is the writer half of yauzl, it switches to Zip64 by itself where a size, an offset or the entry count needs it, and it streams from `addReadStreamLazy` with a known `size`. Store media with `compress: false` (audio is already compressed) and deflate `michigo.db`.

### Results

Measured: a source of `michigo.db` (50 MB of random bytes, deflated), one 4.4 GB file in `media/` (stored) and 2,000 clips of 30 kB (stored), written to one zip in the main thread of Electron as Node.

| Writer             | Time   | Output              | Longest event-loop block |
| ------------------ | ------ | ------------------- | ------------------------ |
| yazl               | 22.6 s | 4,724,121,828 bytes | 53 ms                    |
| zip.js `ZipWriter` | 21.1 s | 4,724,091,858 bytes | 45 ms                    |

Both files pass `7z t`, Python `zipfile.testzip()` (CRC of every entry) and a read back with yauzl and zip.js. The last entry starts past 4 GiB in both, so the Zip64 offsets work. The 45 to 53 ms blocks mean that the writer belongs in a worker, as `CLAUDE.md` already requires for long steps.

### Why not zip.js for this

The writer is as good, but reading a Backup back with zip.js failed. Node's `fs.openAsBlob` returns a Blob whose `size` wraps at 4 GiB: 4,724,121,828 bytes became 429,154,532 in both Node 24.22.1 and Electron 45. zip.js then reports "End of central directory not found". The bug is nodejs/node#52585, closed on 2026-10-22, and Electron 45's Node 24.22.3 still has it. A `Reader` on a `FileHandle` (10 lines) fixes it, but yauzl needs none.

### Restore

A restore writes files, so it is the one place where names become paths. Read with yauzl, accept only the layout of #46 (`michigo.db`, `media/…`, `reference/<id>.db`), extract into a temporary folder inside the data folder, and rename into place after the safety Snapshot. Check the sum of the declared sizes against free space first (`fs.statfs`). The ratio cap does not apply to stored media.

## Archive limits

**Keep the caps that ADR 0006 and #97 already set, and add the four rules they do not name: a ratio cap, an overlap check, a name length and depth cap, and an entry cap for Source zips.** All values are checked on central-directory data before any inflate, and the streamed byte count enforces each declared size.

### The real sizes

| File (2026-12-04 release unless noted) | Zip | Inflated | Entries | Largest entry | Highest entry ratio |
| --- | --- | --- | --- | --- | --- |
| JMdict English | 15.7 MB | 172.0 MB | 55 | 4.3 MB | 17.0 (`term_bank_15.json`) |
| JMnedict | 11.4 MB | 45.4 MB | 69 | 1.0 MB | 5.6 |
| KANJIDIC English | 0.7 MB | 3.1 MB | 4 | 3.0 MB | 4.3 |
| Jiten global list (#65, 2026-11-14) | 8.0 MB | 56.4 MB | 2 | 56.4 MB | about 7 |
| Jitendex (hosted-copies.md) | 37 MB | not measured | not measured | not measured | not measured |

### Proposed numbers

| Limit | Reference data (#192) | Source zip (#174) | Basis |
| --- | --- | --- | --- |
| Bytes per entry, inflated | 256 MB (ADR 0006) | 20 MB (#97) | 4.5 times the Jiten list. 20 MB is about 100 episode subtitles |
| Bytes in total, inflated | 4 GB (ADR 0006) | 1 GB (#97) | 23 times JMdict |
| Entries in the central directory | 100,000 (ADR 0006) | 10,000 (new) | 70,000 entries cost 89 MB of RSS with yauzl |
| Candidate files | none | 2,000 (#97) | Unchanged |
| Ratio per entry, inflated to compressed | 200 (new) | 200 (new) | 12 times the highest real ratio (17). Deflate cannot pass about 1,032, so a bomb entry fails here |
| Overlap | Sum of compressed sizes at most the file size (new) | Same | Catches shared-data bombs |
| Name | At most 512 bytes of UTF-8 and 16 path parts, no NUL, no `.` or `..` part, no root (new) | Same | Yomitan files sit at the root. A season pack is two or three levels deep |

Each limit is checked only for the entries that Michigo reads, except the entry count, the overlap and the names, which cover the whole archive. A name outside the rules refuses the whole archive: #174 asks for a refused traversal entry, and an archive that carries one is hostile. The Reference data reader ignores files that it does not read (#65), so an odd image path in a community dictionary does not matter unless it breaks a name rule.

## Tar plus zstd for the Tokenizer dictionary

**Read the `tar.zst` with `zlib.createZstdDecompress` and `unpackTar` of `modern-tar`, with a filter that refuses everything but files and directories.** Hash the compressed stream and check it against the SHA-256 in the app (ADR 0006) before the unpack starts, so the library only ever sees the archive that Michigo built. Pack it on Linux with `tar --format=ustar --sort=name --owner=0 --group=0 --numeric-owner --mtime=@0`, so the archive has no PAX headers and stays reproducible.

### zstd in Node 24

The Node 24 docs mark every zstd API "Stability: 1 - Experimental", added in v23.8.0 and v22.15.0. Electron 45 ships it (`process.versions.zstd` is 1.6.0), and a call prints no warning. The risk is an API change in a later Node, which reaches Michigo only with an Electron bump that the app moves by hand (`.claude/rules/dependencies.md`).

Measured: a synthetic 1.07 GB build (nine files, low-entropy bytes) packed with `zstd -19 -T0` to 560 MB (4 min 54 s), then decompressed and written into a temporary folder that is renamed at the end. The real build is 1,027 MB and packs to 384 MB (tokenizer-unidic-versions.md), so its read is shorter.

| Path                                    | Time         | Longest event-loop block | Peak RSS     |
| --------------------------------------- | ------------ | ------------------------ | ------------ |
| `zstd -dc` CLI to `/dev/null`           | 2.8 s        | not applicable           | not measured |
| Node zstd stream to a counter           | 5.5 to 6.0 s | 4 to 36 ms               | 84 MB        |
| Node zstd with `chunkSize: 1 MiB`       | 4.9 s        | 4 ms                     | 293 MB       |
| Node zstd plus own ustar reader to disk | 6.1 s        | 5 ms                     | 88 MB        |
| Node zstd plus `tar-stream` to disk     | 6.0 to 8.0 s | 13 to 21 ms              | 115 MB       |
| node-tar `extract({ file })`            | 4.0 to 4.2 s | 10 to 26 ms              | 152 MB       |

SHA-256 over the same stream costs about 1 s per 400 MiB on this machine (420 MiB/s, longest 64 KiB update 0.5 ms), so hashing during the download is cheap.

### Why modern-tar

An own ustar reader came first. With its padding, headers and checksums it grew to 120 lines, and a library does the same job. `modern-tar` 0.8.7 is 116 kB, has no dependencies and no published advisory (2026-12-23).

Measured with the real build of 384 MB on the Node of Electron 45, first with bare readers and then with the finished installer:

| Reader                          | Time         | Longest event-loop block | Peak RSS |
| ------------------------------- | ------------ | ------------------------ | -------- |
| Own ustar reader                | 5.1 s        | 8 to 24 ms               | 144 MB   |
| `modern-tar`                    | 4.2 to 5.1 s | 14 to 17 ms              | 200 MB   |
| `tar` 8.2.0 (node-tar)          | 3.3 s        | 7 to 8 ms                | 212 MB   |
| The installer with `modern-tar` | 4.0 s        | 4 ms                     | 101 MB   |

- With `strict: true` it refuses `..` paths, wrong checksums and a truncated archive. It writes an absolute path and a `c:` path inside the folder, and it reads PAX headers. The hash check before the unpack makes that enough.
- It does not sync its files, so the installer does that before the rename.
- `tar` has 44 published advisories, and it needs `strict: true` to stop at a refused entry.
- `tar-stream` adds packages of its own, among them `bare-fs`.
- `modern-tar` is young (first release in September 2025) and has one maintainer. One function calls it, so a change to another library stays small.

### Install steps

1. Download to `<data>/downloads/<sha256>.partial` (next section).
2. Compare the SHA-256 with the app constant. On a mismatch, delete the file.
3. Stream zstd and `unpackTar` into a temporary folder beside the final one, and sync each file.
4. Rename the folder to its final name, then delete the old build (#162).

## Downloads: Electron net.fetch behind an injected fetch

**`packages/manifest` takes a `fetch` function as an argument. The app passes Electron's `net.fetch`, and the tests pass Node's global `fetch` against a local `node:http` server (#138).** The reason is proxy support: only `net.fetch` follows the system proxy and PAC without code.

### Proxy

Measured with a logging CONNECT proxy on `127.0.0.1`.

| Client | No setting | With a setting |
| --- | --- | --- |
| Node `fetch` (undici) | Direct, ignores `HTTPS_PROXY` | Uses `HTTPS_PROXY` only with `NODE_USE_ENV_PROXY=1`, in run-as-node and in Electron main |
| `net.fetch` in main | System proxy (`resolveProxy` gave `DIRECT` here) | `session.setProxy` with fixed rules or a PAC script: both tunnels went through the proxy |
| `net.fetch` in a utility process | Works (206) | Ignores the session proxy; follows `app.setProxy` |

Node `fetch` never reads the macOS or Windows proxy settings, PAC or WPAD. `net.fetch` uses Chromium's stack, whose default mode is the system configuration. A real system proxy on macOS and Windows was not set up here.

### Redirects and ranges through GitHub

Measured with HEAD and ranged GET on `KANJIDIC_english.zip` of `yomidevs/jmdict-yomitan`.

- `releases/latest/download/…` answers 302 to `releases/download/<tag>/…`, which answers 302 to a signed URL on `release-assets.githubusercontent.com`. The signature is valid for about one hour (`skt` 05:42:26, `se` 06:43:02).
- The asset host sends `accept-ranges: bytes`, `etag: "0x8DF51C9F874A832"`, `last-modified` and `content-length`. `github.com` sends no ETag for the asset.
- Both clients keep `Range` and `If-Match` across both redirects: 206 with `content-range: bytes 100-199/721032`.
- The asset host ignores `If-Range`. A wrong ETag or an old date still gave 206. `If-Match` with a wrong ETag gives 412, as does an old `If-Unmodified-Since`.
- A range past the end gives 416 with `content-range: bytes */721032`.
- `net.fetch` reports `redirected: false` and an empty `url` (a documented limitation), and `redirect: "manual"` throws "Redirect was cancelled". Node `fetch` returns the 302 for `manual`. The downloader must therefore not depend on either field.

### Resume rule

- Only a pinned file resumes. Its partial file has the SHA-256 as its name, and nothing is stored beside it. The first version of this rule kept the ETag for `If-Match`, but the hash check already refuses a file that changed, and an ETag of one host would block a resume from the next one.
- To resume, request the Manifest URL again with `Range: bytes=<n>-`. Accept 206 only when `content-range` starts at `n` and its total equals the Manifest `size`.
- 200: the server ignored the range, so truncate and start over. 416, or a 206 for another part: ask again without a range. A partial file that is already whole goes to the hash check with no request.
- A wrong hash after a resume starts over once, because a crash can leave a bad end in the partial file. A wrong hash of a full download tries the next host.
- Node's `Hash` cannot be saved, so a resume hashes the partial bytes from disk first (about 1 s for 400 MiB here), then continues on the stream.
- Send `cache: 'no-store'`. By default `net.fetch` keeps the file in Chromium's HTTP cache as well, which doubles the disk use, and a retry after a wrong hash gets the same bad bytes from there. Send `accept-encoding: identity` too, or a host may pack the file once more.
- Refuse a 200 whose `content-length` is not the Manifest `size` before the partial file is touched. It is a page of the host or of the network, not the file.
- Before the first byte, check `fs.statfs(dataDir)`: free bytes must cover the rest of the download plus the unpacked size.

`CLAUDE.md` lists `fetch` as async I/O that the main thread may use, and both the hash updates and the zstd callbacks stay under 50 ms. The downloader can therefore run in the main process with `net.fetch`. A move to a utility process later works too, with `app.setProxy` for a learner proxy setting.

## Default Manifest URL

**Keep what #86 decided: the Manifest is a file on `main` served by `raw.githubusercontent.com`, and every data URL inside it names a fixed date tag such as `releases/download/reference-data-2026-12-01/JMdict_english.zip`.** Never use `latest/download` in Michigo's Manifest.

- A pinned `sha256` and `size` belong to one file. `latest/download` resolves to whatever release is newest, so an app on its built-in Manifest copy would get a file whose hash no longer matches. Fixed tags and never-deleted releases (#86) keep every old Manifest valid.
- App releases (`release.yml`, tags `v*`) and data releases share one repository. GitHub marks the newest release "Latest" unless told otherwise, so the data workflow must call `gh release create … --latest=false`. Otherwise a data release takes "Latest" from the app release, which breaks `latest/download` links and any later update feed that reads the latest release.
- Measured: `raw.githubusercontent.com` answers with `cache-control: max-age=300`, an `etag` and `access-control-allow-origin: *`, which suits a daily fetch (#65).
- GitHub's immutable releases lock the assets and the tag after publication. With them on, the workflow must upload to a draft and publish last. This is the owner's choice and costs nothing at run time.

## One CSV parser

**Write an own RFC 4180 reader of about 40 lines that yields `{ line, fields }`, where `line` is the line on which the record starts.** It is pure (no `node:` import), so the CSV export round trip (#184), the CSV import with mapping (#186) and the JLPT list reader (#196) share it. Delimiter detection (comma, tab or semicolon), the `#` comment rule and the header checkbox of #58 sit on top of it in the caller.

Measured on one input with a BOM, CRLF, a `#` line, a quoted field across two lines, doubled quotes, and a stray quote on line 6:

| Parser | Valid input | Line of a record | Stray quote on line 6 |
| --- | --- | --- | --- |
| Own | Correct, BOM removed | Start line (3 for a record on lines 3 and 4) | `csv.quote-in-field` at line 6 |
| `csv-parse` 7.0.3 (`bom`, `comment`, `info`) | Correct | End line (`info.lines` is 5 for that record) | `INVALID_OPENING_QUOTE`, `lines: 7` |
| `papaparse` 5.7.1 | Correct, guesses the delimiter | Row index only | No error at all: 5 rows returned |

`papaparse` accepts broken input silently, which defeats "the CSV reader with line numbers in errors" of #196. `csv-parse` works but reports the line after the error and adds 1.6 MB of package for what 40 lines do. Where the reader lives is a package-boundary question: `core` holds shapes, not logic (ADR 0007), so either the app parses and hands rows to `vocab` and `reference`, or `core` takes this one pure helper. That is for the owner (open points).

## License-clean subtitle fixtures

**Write the fixtures by hand, in the repo, with text that Michigo's authors write or take from public-domain Aozora works (for example 宮沢賢治 or 夏目漱石).** Each fixture reproduces one quirk that source-formats.md found in the 504 real files, so the tests stay as close to real files as the scan was, without one copyrighted line.

- No open-licensed Japanese subtitle set was found. The Blender open movies are CC BY, but Sintel's subtitle list has nine languages and no Japanese, and Tears of Steel has none either.
- Wikimedia Commons timed text is CC BY-SA and would put share-alike text into the repo, for little gain over a hand-written file.

| Format | Quirks each fixture must carry (source-formats.md and #45) |
| --- | --- |
| SRT | UTF-8 BOM, CRLF, `{\an8}`, `（田中）` label alone and before text, `咆哮(ほうこう)` reading, `♪` lines, a repeated block that touches the previous one and one after a gap, a negative time `00:00:00,-564`, a block with no text, one UTF-16LE file |
| WebVTT | BOM, `NOTE`, `STYLE` and `REGION` blocks, cue settings with `vertical:rl`, `<v 田中>`, `<ruby>漢字<rt>かんじ</rt></ruby>`, a timestamp tag, `&amp;` |
| ASS and SSA | Text with commas, `\N`, `Name` field, `Comment:` events, `{\p1}` drawing, `{\k20}漢 | かん` karaoke, a furigana-style event, two events with the same text and start |
| LRC | ID tags, `[00:21.10][00:45.10]` on one line, enhanced `<mm:ss.xx>` word tags, Walaoke `M:` and `F:` |
| Plain text | Aozora header, `｜青梅《おうめ》`, `［＃改ページ］`, the symbol block and the `底本` colophon, in Shift_JIS with CRLF |

The scan script of source-formats.md already measures the real corpus locally. Running it on each new local file set checks that the hand-written quirks still cover what real files hold.

## Sources

| Source | What it settles |
| --- | --- |
| `yauzl` README 3.4.0 (`validateFileName`, `strictFileNames`, "No Streaming Unzip API") | Central-directory reading, name rules, backslash handling |
| `@zip.js/zip.js` 2.25.1 `index.d.ts` | `encrypted`, `checkOverlappingEntry`, `ERR_UNSAFE_FILENAME`, automatic Zip64 |
| `fflate` 0.8.3 `lib/index.cjs` (`wzf`) | Writes the classic end record only |
| `yazl` README 3.3.1 | Automatic Zip64, `addReadStreamLazy` |
| nodejs/node#52585 | `openAsBlob` size and slice past 2 and 4 GiB |
| Node 24 `zlib` docs (nodejs.org/docs/latest-v24.x/api/zlib.html) | zstd is Experimental, added v23.8.0 and v22.15.0 |
| node-tar 8.1.0 README "Security", GitHub security advisories of isaacs/node-tar | Extract behavior, advisory count |
| Electron 45.5.0 `electron.d.ts` (`Net.fetch`, `App.setProxy`, `Session.setProxy`) | Chromium stack, limitations, utility process proxy |
| `gh release create --help` | `--latest=false` |
| docs.github.com, immutable releases | What locks after publication |
| `docs/adr/0006`, #65, #86, #97, #46, #58, #57 | Decided caps, Manifest location, CSV rules, Backup layout |
| `docs/research/reference-data-checks.md`, `dictionary-file-size.md`, `hosted-copies.md`, `tokenizer-unidic-versions.md`, `source-formats.md` | Real sizes, ratios, archive size, quirks |
| `<scratch>/archives/spike/*.mjs`, `<scratch>/archives/scripts/*.py`, `<scratch>/archives/readers-run.txt` | Every measured number in this doc |

## Open points

### Windows and Linux

Nothing here ran on Windows or Linux. #162 must check the folder rename on Windows (an antivirus scan can hold a file open, and the rename then fails with `EPERM` and needs a retry), and #222 must check that Windows Explorer opens a Zip64 Backup.

### A real system proxy

The proxy checks used `session.setProxy` and a PAC script, not the macOS or Windows proxy settings. #138 must check one real system proxy and one PAC URL on each OS.

### The real Tokenizer archive

The table above comes from a synthetic build. The real archive (384 MB, built with the flags above) unpacks in 4.8 s on the reference machine, with `installDictionary` in Electron 45.7. That time includes a sync of each file to the disk. The longest block of the thread is 9 ms and the peak memory is 111 MB.

### Place of the CSV reader

The owner decides whether the shared CSV reader goes to `core` or stays in the app, under ADR 0007 (#186).

### Release settings

The owner decides whether to turn on immutable releases. The `--latest=false` flag is needed in any case (#86).
