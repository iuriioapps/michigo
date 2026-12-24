# Lindera 7 and packaging the native binding

This doc answers whether Michigo should move the native Lindera binding from 6.2.0, which the tokenizer spike used, to the newest 7.x, and how the binding and its dictionary get into the packaged app, CI and the test suite. It serves #139, #140, #141, #142, #202 and #205, and the decisions in #64, #71 and #118. Checked on 2026-12-03 against npm, the Lindera repository at tag `v7.3.0`, electron-builder 26.18.0 as installed in the repo, and Electron 45.5.0.

The spike scripts ran in a local scratch folder, written `<scratch>` below, and are not committed. Each result names its method, so it can be run again.

The machine for every measurement here is a Mac with an Intel Core i9 (macOS x86_64, 32 GB of RAM), not Apple Silicon. The installed Electron is the x64 build, and every `lindera` run used the `lindera-darwin-x64` prebuilt package (6.2.0 and 7.3.0), which is the one npm and pnpm install on this host. No arm64 binary ran. Scripts and raw output are in `<scratch>/lindera/`. "Electron 45" means the repo's Electron 45.5.0 binary run with `ELECTRON_RUN_AS_NODE=1` (Node 24.22.3), unless a section says it ran a packaged app.

## Move to Lindera 7 before v1 ships

Move to `lindera` 7.4.2 now, while no Word Bank exists. Pin it exactly. Rebuild UniDic 2025.12 with it. Change the ADR 0005 sentence that says a new Lindera version keeps the lexeme keys: it is false for 6 to 7, as measured below.

The reasons, in order of weight:

- No 6.x release followed 6.2.0: the four releases since are all 7.x, and 6.2.0 dictionaries do not load in 7.x. Staying on 6.2.0 means a forced migration of the Word Bank later, after learners have data.
- 7.x segments closer to MeCab, which is the reference UniDic was trained for. The release notes give measured gains on UD Japanese GSD and Botchan for UniDic.
- 7.x builds UniDic 2025.12 with a peak of 2.4 GB of RAM instead of 13.2 GB (measured, same source). With the compaction step (2.7 GB), the whole pipeline now peaks under 3 GB. The thin margin on the GitHub runner that ADR 0005 names goes away.
- 7.x publishes an official UniDic 2025.12 build (`lindera-unidic-cwj`) with the same 33 fields as Michigo's build, and its tokens are identical to Michigo's 7.3.0 build. Michigo can use it as a cross-check, or as the source of its archive.
- The binding API change is small: `setMode` takes a `Mode` object.

The cost: the token hash of #140 and #141 changes, every token-level number in the earlier research docs is from 6.2.0, and 7.x has had four releases in 12 days, so a pin and a deliberate bump are needed.

## What changed from 6.2.0 to 7.3.0

### Versions and targets

| Version | Published (UTC) | Prebuilt platform packages |
| --- | --- | --- |
| 6.2.0 | 2026-09-26 | darwin-x64, darwin-arm64, linux-x64-gnu, linux-arm64-gnu, win32-x64-msvc, win32-arm64-msvc |
| 7.0.0 | 2026-11-21 | the same six |
| 7.1.0 | 2026-11-28 | the same six |
| 7.2.0 | 2026-11-30 | the same six |
| 7.3.0 | 2026-12-02 12:25 | the same six |

7.3.0 is more than one day old, so it is the version under test. Every version lists the six packages in `optionalDependencies` (`npm view lindera@<v> optionalDependencies`). These are the six targets of #118. No musl package exists, which matches #118 (musl is not supported). All 7.x versions declare `engines.node` as `^20.17.0 || ^22.13.0 || >= 23.5.0`, which Electron 45's Node 24.22.3 satisfies. The packages have no install script, so `allowBuilds` in `pnpm-workspace.yaml` needs no entry for them (#140 says to add one; it is not needed).

### The binding API

The Node.js types (`index.d.ts`) of 6.2.0 and 7.3.0 differ in these places only:

| Change | Effect on Michigo |
| --- | --- |
| `TokenizerBuilder.setMode(mode: Mode)` instead of `setMode(mode: string)`. `Mode.normal()`, `Mode.decompose(penalty)` and `Mode.fromStr(name)` create one | One line in `packages/tokenizer`. A string now throws a type error |
| `JsMode` is gone, and `JsPenalty` is renamed `Penalty` | None, unless code names the types |
| New `setSkipWhitespace(bool)` and `setBreakCharacters(string)` | Optional. They restore the 6.x handling of spaces and `・` |
| New `tokenizeBatch`, `tokenizeBatchAsync` and the N-best and surface variants | Optional. The async one tokenizes on libuv threads, which can keep the utility process responsive to cancel messages |
| New `buildUserDictionaryFor` and `loadUserDictionaryFor`, and `buildDictionary` takes a context-ID frequency file | The user dictionary now rejects context IDs outside the system matrix |
| `Metadata.normalizeDetails` is removed | None. A source `metadata.json` that still has the field loads (a test in `lindera-dictionary` covers this) |
| Integer arguments out of range throw instead of wrapping | None |

The release notes say the API is otherwise unaffected, and that `index.js` and `index.d.ts` were regenerated with no other type changes. Since 7.1.0 the default Node.js build also contains the `japanese_dependency` token filter (bunsetsu dependency analysis, the model is a separate download). The platform package grew from 6.3 MB to 6.9 MB unpacked (`npm view lindera-darwin-arm64@<v> dist.unpackedSize`).

### The dictionary format

**A 6.x dictionary does not load in 7.x, and a 7.x dictionary does not load in 6.x.** 7.0.0 raised the dictionary format version from 2 to 3. Measured in Electron 45:

```text
7.3.0 loading the 6.2.0 UniDic: Dictionary 'unidic' has format version 2, but this build
of Lindera reads format version 3. To fix this, rebuild it with `lindera dictionary build` ...
6.2.0 loading the 7.3.0 UniDic: Failed to deserialize metadata.json file
```

The loader checks only `format_version` (`Metadata::validate_format_version` in `lindera-dictionary/src/dictionary/metadata.rs`). A built `metadata.json` now also records `lindera_version` (for example `"7.3.0"`), but no loader checks it. So any 7.x reads a dictionary built by any other 7.x, until the format changes again. The source comment says the format version goes up on any change to the bytes of a built file.

The build tool must have the same format version as the binding that loads the dictionary. In practice: build with the same `lindera` package that the app ships. Michigo's rule "one constant names the build, the app refuses any other" stays, and Michigo's own hash check enforces it, not Lindera.

Comparing the official prebuilt UniDic 2.1.2 of the two releases: `matrix.mtx`, `dict.words`, `dict.wordsidx` and `unk.bin` are byte-identical. `char_def.bin`, `dict.trie`, `dict.vals` and `dict.valsidx` differ.

### Segmentation changes that reach Japanese text

The 7.0.0 notes list these output changes that apply to UniDic (each with a measured effect in the notes):

- The context carries across `、` and `。` within a line, as in MeCab. Only `\n`, `\t` and the end of input pay the end-of-sentence cost.
- Whitespace is skipped in the lattice by default. Before, a space was an unknown `SPACE` word. `setSkipWhitespace(false)` restores the old behavior.
- Dictionary entries with whitespace are kept, so U+3000 is UniDic's `空白` entry instead of an unknown noun.
- Unknown words can start at any position, as in MeCab.
- Overlapping `char.def` lines: the last line decides, as in MeCab.
- Equal-cost entries resolve to the first CSV row, as in MeCab. The notes say all 3,324 tied UniDic surfaces now match MeCab.
- `・` breaks unknown words by default. `setBreakCharacters("")` restores the old behavior.
- New: UniDic CWJ and CSJ 2025.12 as official dictionaries, and a builder that reads `matrix.def` in blocks.

7.1.0 to 7.3.0 change only the dependency analysis, the CLI and the Rust API. Their notes list no change to segmentation.

## Measured: 6.2.0 against 7.3.0 on the same dictionary

Method: `scripts/tok.cjs` tokenizes the spike's 12 hard cases plus `prose` and `lyrics-classic` (the two public-domain texts from `research/tokenizer-spike`, 130 lines) with each install and each version's own prebuilt dictionary, in Electron 45. `scripts/diff.cjs` and `scripts/share.cjs` compare the outputs line by line. A token is "changed" when no token of the other output has the same span and the same lexeme key (lexeme plus lexeme reading).

| Dictionary | Lines cut differently | Tokens changed | Content tokens changed |
| --- | --- | --- | --- |
| UniDic 2.1.2 | 10 of 130 | 32 of 6,839 (0.47%) | 30 of 3,116 (0.96%) |
| UniDic 2.1.2, 7.3.0 with `setSkipWhitespace(false)` and `setBreakCharacters("")` | 9 of 130 | 25 (0.37%) | 23 (0.74%) |
| IPADIC 2.7.0 | 15 of 130 | not counted | not counted |

Examples on UniDic 2.1.2 (6.2.0 first):

- あかん: あ + かん becomes あか + ん.
- `！　` (a mark and U+3000) becomes two tokens.
- あの as a filler (感動詞) becomes the determiner 彼の (連体詞), which is right in its sentence.
- のろい: 呪い (noun) becomes 鈍い (adjective), which is right in its sentence.
- 王 (common noun) becomes the surname オウ, and うさぎ becomes the given name ウサギ. Both are worse.
- し in 兎追いし becomes the particle し instead of 為る.

So the lexeme key changes for about 1% of content tokens with the same UniDic. Most of the change does not go away with the two compatibility setters, because it comes from the context across punctuation and the whitespace entries. **ADR 0005's statement "A new Lindera version means a rebuild of the same UniDic version and a new download. The lexeme keys stay the same" is false for 6 to 7.** It may hold within 7.x, but nothing guarantees it.

## Update: 7.4.2 gives the same dictionary and the same tokens

Checked on 2026-12-22, before the first dictionary was published. The same compacted source was built with 7.3.0 and with 7.4.2 on macOS x64. All files are byte-identical except `metadata.json`, which names the Lindera version. Each version read the test texts and every 97th word of the lexicon, set into a short sentence, with its own build: 10,711 lines and 50,813 tokens, with no difference in a surface or a detail field.

So v1 starts on 7.4.2, and the measurements of 7.3.0 below hold for it. 7.4.2 also updates dependencies with four security advisories.

## Measured: UniDic 2025.12 built by 6.2.0 and by 7.3.0

No UniDic 2025.12 build from the earlier spike was left on this machine, so it was rebuilt. Method: download `unidic-cwj-202512_full.zip` from NINJAL (SHA-256 `ca02ad51…21b3`, the value pinned in `lindera-unidic-cwj/build.rs`), compact it with the spike's `compact.mjs`, then build the same compacted source with each version and the spike's `metadata-2023.json` (`scripts/build.cjs`, run with Node 24.22.1, peak from `/usr/bin/time -l`).

| Step | 6.2.0 | 7.3.0 |
| --- | --- | --- |
| Compact (Node, same for both) | 254 s, 2.67 GB peak, 24,082 × 21,375 to 20,915 × 17,969 | the same |
| Build | 25 s, 13.2 GB peak | 12 s, 2.4 GB peak |
| Built size on disk | 979 MB | 980 MB |
| Archive (`tar` + `zstd -19`) | 383,773,942 bytes | 500,789,912 bytes, or 383,773,774 bytes with `connection_id_mapping: false` |
| Load in Electron 45, RSS after load | 5 ms, 41 MB | 5 ms, 42 MB |

The 6.2.0 build reproduces the spike's token hash `e3329e359bff0335` from `tokenizer-unidic-versions.md`, so the rebuild matches the earlier one. The 6.2.0 peak of 13.2 GB matches the 13.3 GB measured on the runner.

Token output, 6.2.0 against 7.3.0 with UniDic 2025.12: 3 of 130 lines cut differently, and 28 of 3,118 content tokens (0.90%) change their lexeme key. Examples (6.2.0 first): 路 道(ミチ) becomes 路(ロ), 民 タミ becomes ミン, 他 ホカ becomes タ, 風 フウ becomes カゼ, ほう becomes そう, あの becomes 彼の, のろい 呪い becomes 鈍い, もしもし/かめ/よ becomes もし/もし/かめよ. U+3000 becomes the dictionary's `空白` entry instead of an unknown token. Some are better and some are worse; the sample is too small to say which version is right more often. The release notes report the UniDic gains on UD Japanese GSD and Botchan.

### Michigo's build against Lindera's official build

Lindera 7.3.0 publishes `lindera-unidic-cwj-7.3.0.zip` (744,036,631 bytes, 1.2 GB unpacked). It is built from the same NINJAL archive, uncompacted (its `matrix.mtx` is 1,029,505,506 bytes), with the same 33 fields in the same order. Only two field names differ (`lexeme_class` and `lexicon_id` where Michigo's metadata says `type` and `lid`).

On the test texts, the tokens of Michigo's compacted 7.3.0 build and of the official build are identical in every detail field (`fullHash` `8ac69c48f8d5da88` for both). This also settles, on this sample, the open point of `tokenizer-unidic-versions.md` that compaction changes no token.

| Archive of UniDic 2025.12 for 7.3.0 | Size |
| --- | --- |
| Official zip, as published | 744,036,631 bytes |
| Official build repacked as `tar` + `zstd -19` | 480,276,884 bytes |
| Michigo's compacted build, `connection_id_mapping: true` (the spike's metadata) | 500,789,912 bytes |
| Michigo's compacted build, `connection_id_mapping: false` | 383,773,774 bytes |

In 7.x, `connection_id_mapping: true` makes the builder renumber the context IDs by frequency (`context_id_map.rs`), and the release notes say this tokenizes UniDic CWJ 25.9% faster with the same output. In 6.2.0 the same flag left the matrix compressible to 384 MB. The renumbered matrix compresses worse. With the flag off, 7.3.0 writes a `matrix.mtx` byte-identical to the 6.2.0 one, the archive is 384 MB again, and the tokens are identical (`fullHash` `8ac69c48f8d5da88`). Measured speed in Electron 45 (`scripts/speed.cjs`, best of 5 rounds over the two texts, two runs each): 96,000 to 98,000 tokens per second with the flag on, 96,800 to 97,300 with it off, so no difference shows through the binding, where building the token objects costs more than the lattice. **Set `connection_id_mapping: false` in the build metadata.** It keeps the archive at the 384 MB that #139 expects and loses nothing measurable.

So Michigo has two equal sources for its archive: build it (compacted, 384 MB) or repack Lindera's official build (480 MB). The tokens are the same. Building keeps the download 96 MB smaller and the pipeline already exists; repacking removes the NINJAL download and the compaction from CI. Both pin the result by SHA-256 in the app.

## The token hash in ADR 0006 and #140

The hash changes. Every hash the earlier research recorded is from 6.2.0:

| Dictionary | Binding | Spike token hash (`ci-hash.mjs` shape) |
| --- | --- | --- |
| UniDic 2.1.2 (prebuilt) | 6.2.0 | `a4ef0ab27b9e525e` |
| UniDic 2.1.2 (prebuilt) | 7.3.0 | `8711177eb082929f` |
| IPADIC (prebuilt) | 6.2.0 | `0df09071def65fcd` |
| IPADIC (prebuilt) | 7.3.0 | `44b57dc4886399be` |
| UniDic 2025.12, Michigo's compacted build | 6.2.0 | `e3329e359bff0335` (the value in `tokenizer-unidic-versions.md`, reproduced) |
| UniDic 2025.12, Michigo's compacted build | 7.3.0 | `d5884d81d508c7a6` |
| UniDic 2025.12, Lindera's official `lindera-unidic-cwj` | 7.3.0 | `d5884d81d508c7a6` |

The hash over every detail field (`fullHash` in `tok.cjs`) of UniDic 2025.12 with 7.3.0 is `8ac69c48f8d5da88`, for both builds.

What #140 and #141 need:

- The dictionary SHA-256 that ADR 0006 puts in the app is the hash of the archive built with the pinned `lindera`. It changes with any Lindera bump, because the built files change. One constant holds the UniDic version, the Lindera version and that SHA-256.
- The token hash of #141 belongs to the same triple. Record it next to the constant, and recompute it in the same pull request that bumps Lindera.
- Hash the whole token (surface, byte offsets, unknown flag and every detail field), not only the lexeme key. The spike's hash covered only six mapped fields, so a change in, say, the accent field would not show.
- Every test that asserts a token (the hard cases of #140, the pattern examples of #202 and #205) is pinned to the same triple. A Lindera bump reruns them. A failure there is the signal that lexeme keys moved.

## Packaging the binding with electron-builder

Keep `files: [dist/**, dist-electron/**]`, add `lindera` to `dependencies` of `apps/desktop`, keep `asarUnpack: "**/*.node"`, and keep the fuses. This works as is. Measured with a packaged app, and confirmed in the electron-builder source.

### electron-builder copies production dependencies regardless of `files`

In app-builder-lib 26.18.0, `platformPackager.copyAppFiles` adds `computeNodeModuleFileSets` to the app files. That function walks the production dependency tree from the package manager, not the `files` globs. `getNodeModuleFileMatcher` takes only the exclude patterns (`!…`) of `files` for `node_modules`. So `files: dist/**` does not stop `node_modules/lindera` from being copied, and an exclude such as `!node_modules/**` would.

For pnpm, `pnpmNodeModulesCollector.js` reads `pnpm list --prod --json`, adds each declared optional dependency that exists on disk and logs the others as "platform-specific optional dependencies not bundled". pnpm installs only the host's platform package, so each runner bundles its own.

### The packaged spike

`<scratch>/lindera/pkg` is a pnpm 12.23 workspace with `apps/desktop` that mirrors the repo: Electron 45.5.0, electron-builder 26.18.0, `lindera` 7.3.0 in `dependencies`, `files: [dist/**, dist-electron/**]`, `npmRebuild: false`, `asarUnpack: "**/*.node"` and the repo's five fuse settings. The main process and a utility process each `require("lindera")` from inside `app.asar` and tokenize with IPADIC from an absolute path.

| Check | Result |
| --- | --- |
| `pnpm install` with the isolated `.pnpm` layout | Installs `lindera` and `lindera-darwin-x64` only. The lockfile lists all six platform packages with their `os` and `cpu` |
| `electron-builder --dir` | `app.asar` holds `node_modules/lindera` and `node_modules/lindera-darwin-x64`. Only `lindera.darwin-x64.node` and its `package.json` are in `app.asar.unpacked`. The log names the five other platforms as not bundled |
| Run the packaged app | Main process and utility process tokenize, same token hash. The binding resolves from `app.asar/node_modules/lindera/index.js` |
| Fuses after packaging | `RunAsNode` off, `EnableEmbeddedAsarIntegrityValidation` on, `OnlyLoadAppFromAsar` on. `Info.plist` has `ElectronAsarIntegrity` for `Resources/app.asar` |
| Without `asarUnpack` | Same result. electron-builder's smart unpack (`unpackDetector.js`) unpacks a module dir that holds a `.node` file |
| One byte appended to the unpacked `.node` | The app still starts and tokenizes |

### What asar integrity does not cover

The last row matters. Electron's `archive.cc` returns early for a header entry with `"unpacked": true`, before it reads any integrity data, and `CopyFileOut` hands out the path in `app.asar.unpacked` with no check. So asar integrity covers the header (which lists the unpacked file and its size) but not the content of the `.node` file. `OnlyLoadAppFromAsar` is about where the app code comes from and does not change this. On a signed macOS build the code signature covers the whole bundle, including `app.asar.unpacked`. v1 ships unsigned (#118), so the native binding has the same protection as any other file in the install folder. This is a known limit, not a blocker: it is the same for every Electron app with a native module.

### Notes for #140 and #142

- Keep `lindera` out of the Vite bundle: `rolldownOptions.external` of the main build, and of the utility process entry if Vite builds it separately.
- Pin `"lindera": "7.4.2"` exactly. The napi-rs loader checks the platform package version only when `NAPI_RS_ENFORCE_VERSION_CHECK` is set, so a range could install a mismatched pair silently.
- A cross-build (macOS x64 on an arm64 runner, after August 2027 per #118) needs the x64 package on disk. pnpm installs it with `supportedArchitectures` in `pnpm-workspace.yaml` (`cpu: [current, x64]`). Each runner building its own arch, as #142 plans, needs nothing.

## CI: cache the dictionary by its hash, skip the real-tokenizer tests without it

### The cache

Key the cache on the one constant that names the build, which ends in the SHA-256 of the archive. A new UniDic, a new Lindera or a rebuilt archive changes the key, and nothing else does.

```yaml
- id: dict
  run: echo "key=$(node scripts/tokenizer-dict-key.mjs)" >> "$GITHUB_OUTPUT"
- uses: actions/cache@<pinned sha>
  id: cache
  with:
    path: .cache/tokenizer/${{ steps.dict.outputs.key }}
    key: tokenizer-${{ steps.dict.outputs.key }}
- if: steps.cache.outputs.cache-hit != 'true'
  run: node scripts/fetch-tokenizer-dict.mjs # downloads, checks the SHA-256, unpacks
```

- Do not key on the Manifest file. The Manifest can change for reasons that have nothing to do with the dictionary (a new Reference data entry), and ADR 0006 says the app carries the hash, so the app's constant is the source of truth.
- Cache the unpacked folder, not the archive, so a hit skips the zstd step. The folder is about 1 GB, under the 10 GB per repository that GitHub keeps. GitHub evicts a cache that no run reads for a week, so a quiet week costs one download from the release.
- The dictionary is data, identical on every platform (`tokenizer-unidic-versions.md`). The six jobs of #141 can share one entry with `enableCrossOsArchive: true`, which needs a path that is the same on every runner (a workspace-relative path, not `~`).
- CI does this in `.github/actions/tokenizer-dictionary`: it caches the published archive by its hash, checks the hash on each run and unpacks it.

### Skipping on a fresh clone

`pnpm test` must pass on a fresh clone with no dictionary. Use Vitest's `describe.skipIf` (in the installed Vitest 5.1.2) around every suite that needs the real tokenizer, and make CI refuse to skip:

```ts
// packages/tokenizer/src/test/dictionary.ts
import { existsSync } from 'node:fs';

export const dictionaryDir = process.env.MICHIGO_TOKENIZER_DICT ?? '';
export const hasDictionary = dictionaryDir !== '' && existsSync(`${dictionaryDir}/metadata.json`);
if (process.env.CI && !hasDictionary) throw new Error('CI needs MICHIGO_TOKENIZER_DICT');
```

```ts
describe.skipIf(!hasDictionary)('real tokenizer', () => {
  it('counts すげぇ as 凄い', () => {
    /* ... */
  });
});
```

- A skipped suite shows as skipped in the Vitest report, so a developer sees it.
- The `CI` check turns a missing cache into a failure instead of a green run with no tokenizer tests.
- `packages/grammar` (#202, #205) also tests "through the real tokenizer". ADR 0007 lets a package import only `core`, so either its real-tokenizer tests live in the app, which composes both packages, or `grammar` takes `@michigo/tokenizer` as a test-only `devDependency`. Both use the same `hasDictionary` helper. The choice is open in #202.

## What ADR 0005 must say after the move

Replace these sentences, and keep the rest:

| Now | After |
| --- | --- |
| "A new Lindera version means a rebuild of the same UniDic version and a new download. The lexeme keys stay the same." | "The Lindera version is pinned exactly. A new Lindera version means a rebuild of the same UniDic version and a new download. It can change lexeme keys (Lindera 6 to 7 changed them for about 1% of content tokens), so a bump within v1 needs a measured key comparison and, where keys move, a migration." |
| "It peaks at 13.3 GB of RAM, which fits a standard GitHub runner with 15 GB usable, but with a thin margin." | "It peaks at about 2.7 GB of RAM (the compaction step; the Lindera 7 build itself takes 2.4 GB), which fits any standard GitHub runner." |
| "the tokens are identical on macOS x64, macOS arm64, Linux x64 and Windows x64" | Keep, with "with Lindera 6.2.0" added, until #141 reruns it with 7.4.2 |
| "A script in the repo builds the dictionary: download from NINJAL, compact, build with Lindera, pack." | Keep. The build metadata sets `connection_id_mapping: false`, or Lindera 7 renumbers the context IDs and the archive grows from 384 MB to 501 MB |
| "The native binding is the first entry in `dependencies` of the desktop app and loads from `app.asar.unpacked`." | Keep. Add: "asar integrity does not cover `app.asar.unpacked`; only a code signature does." |

Also update: `.claude/rules/tokenizer.md` (the constant names UniDic version, Lindera version and archive hash), #139 (build with 7.4.2, `connection_id_mapping: false`, the RAM note, the archive stays about 384 MB), #140 (`setMode(Mode.normal())`, no `allowBuilds` entry, record the 7.3.0 hash) and the "Measured with Lindera 6.2.0" lines of the research docs, which stay true as history.

## Sources

| Source | What it settles |
| --- | --- |
| `npm view lindera time`, `npm view lindera@<v> optionalDependencies engines` | Versions, dates, the six platform packages, the Node range |
| [Lindera releases v7.0.0 to v7.3.0](https://github.com/lindera/lindera/releases) | API changes, format version 3, segmentation changes, UniDic CWJ, build memory |
| `lindera-dictionary/src/dictionary/metadata.rs` at tag `v7.3.0` | The loader checks `format_version` only; `lindera_version` is informational |
| `lindera-nodejs/Cargo.toml` and `package.json` at `v7.3.0` | Default features (`mmap` on via `lindera`), the six napi targets |
| `lindera-unidic-cwj/build.rs` and `README.md` at `v7.3.0` | Source URL and SHA-256 of the NINJAL archive, the 1.2 GB size |
| `index.d.ts` of `lindera` 6.2.0 and 7.3.0 | The binding API diff |
| Release assets of `v7.3.0` | `lindera-unidic-cwj-7.3.0.zip`, 744,036,631 bytes, with its SHA-256 |
| app-builder-lib 26.18.0: `platformPackager.js`, `util/appFileCopier.js`, `fileMatcher.js`, `node-module-collector/pnpmNodeModulesCollector.js`, `asar/unpackDetector.js`, `asar/integrity.js` | How node_modules, optional platform packages and `.node` files reach the app |
| Electron v45.5.0: `shell/common/asar/archive.cc`, `docs/tutorial/fuses.md`, `docs/tutorial/asar-integrity.md` | Unpacked files are not integrity-checked; what `onlyLoadAppFromAsar` does |
| [Vitest `describe.skipIf`](https://vitest.dev/api/describe#describe-skipif) | The skip pattern |
| [pnpm `supportedArchitectures`](https://pnpm.io/settings#supportedarchitectures) | Installing another platform's optional package |
| [GitHub Actions cache](https://github.com/actions/cache) | `enableCrossOsArchive`, the 10 GB repository limit, eviction after a week |
| `research/tokenizer-spike` branch | The spike's texts, hard cases, hash shape, `compact.mjs` and metadata |

## Open points

- Windows x64 and arm64, Linux x64 and arm64, and macOS arm64 with 7.4.2: same tokens and a packaged app that loads the binding. Only CI runners can settle this (#141).
- The packaged spike ran on macOS x64 only, unsigned. Windows asar integrity and the NSIS layout need the #141 job.
- Whether lexeme keys stay the same between 7.x minor versions. Nothing promises it. Every bump reruns the key comparison (owner: #140, then each Dependabot bump of `lindera`).
- Whether Michigo builds its own archive (compacted, smaller) or repacks Lindera's official `lindera-unidic-cwj` build. The owner decides in #139.
- The memory budget in `docs/quality-targets.md` with 7.4.2 on the reference machine (#140).
- Where the real-tokenizer tests of `packages/grammar` live, given ADR 0007 (#202).
