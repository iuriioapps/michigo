# Michigo

未知語: Know what you don't know

A desktop application for Japanese language learning.

> **Status: scaffold.** The repository currently contains no domain features. What exists is the full production toolchain — build, lint, typecheck, test, package and release — plus one end-to-end "proof of life" slice that exercises every seam. See [Proof of life](#proof-of-life).

## Prerequisites

- **Node 24** — `nvm use` picks it up from `.nvmrc`. Pinned to match the Node that Electron bundles (24.24.0), so dev, CI and tests run the same runtime as the packaged app. The range is 24.22.1 or later but below 25: earlier versions have known security vulnerabilities, and Electron does not bundle a newer Node yet. `pnpm install` fails outside that range.
- **pnpm 12** — `corepack enable && corepack prepare pnpm@12.23.0 --activate`. Corepack ships with Node 24; it was removed in Node 26, where you need `npm i -g pnpm@12` instead.

```sh
nvm use
corepack enable
pnpm install
```

## Everyday commands

Run every command from the repository root. Turbo runs it in each workspace that has a script of that name, and `lint`, `fmt` and `test` run once over the whole repository.

| Command               | What it does                                               |
| --------------------- | ---------------------------------------------------------- |
| `pnpm dev`            | Runs the Electron app with hot reload                      |
| `pnpm storybook`      | Serves the component stories on port 6006                  |
| `pnpm check`          | Format, lint, catalog, typecheck and test: what CI runs    |
| `pnpm build`          | Builds every workspace                                     |
| `pnpm test:e2e`       | Builds the app and drives it with Playwright               |
| `pnpm package`        | Builds an installer for your OS into `release/`            |
| `pnpm setup:browsers` | Installs the Chromium that the tests use, once per machine |

Run `pnpm fmt` to apply formatting; `pnpm check` only verifies it.

## Development data

`pnpm dev` keeps its data in a `Michigo Dev` folder, apart from the installed app. Every branch shares that folder. A branch that changes the database schema migrates `michigo.db`, and an older branch then refuses to open it, because there is no downgrade. The data stays, and `backups/` in the same folder holds a Snapshot from before each migration.

The first start downloads the Tokenizer dictionary (384 MB) into that folder, and each new folder downloads it again. To keep a branch apart, give it a folder of its own:

```sh
MICHIGO_DATA_DIR=/tmp/michigo-settings pnpm dev
```

Only one development build runs at a time, whichever folder it uses.

The tests that need the real dictionary are skipped without it. To run them, point `MICHIGO_TOKENIZER_DICT` at the folder of the build, which is in `tokenizer/` in the data folder. CI always runs them.

## Layout

```text
apps/
  desktop/   Electron + React + Tailwind, with hand-written UI components
packages/
  core/      shared primitives and zod schemas
  storage/   michigo.db, its migrations, Snapshots and stores
  tokenizer/ Japanese tokenization with the Lindera binding      (scaffold)
  source/    Source formats and their cleanup into Lines         (scaffold)
  grammar/   Grammar Patterns and the labels of inflected forms  (scaffold)
  reference/ Dictionary entries, JLPT levels and Frequency ranks (scaffold)
  pitch/     Pitch accent lookup and its card markup             (scaffold)
  vocab/     vocabulary coverage analysis                        (scaffold)
  anki/      Anki integration                                    (scaffold)
  audio/     Audio Sources and the pipeline that produces a file (scaffold)
  manifest/  Fetch, check and install of the Manifest files      (scaffold)
  log/       JSON Lines log for every process
```

Dependencies run one way only: every package depends on `core`, the desktop app depends on the packages, and `core` depends on none of them. See `CLAUDE.md` for the full rules.

## Proof of life

`describeRuntime()` in `@michigo/core` reports the current process and the modules loaded into it:

```sh
pnpm dev         # renders the data in the app, fetched over IPC
```

This slice deliberately carries no domain logic — it exists to prove the wiring.

## Releasing

Bump the version in `apps/desktop/package.json`, commit, then:

```sh
git tag v1.1.0 && git push --tags
```

A test release takes a prerelease tag of the current version, such as `v1.0.0-test.1`, without a version bump. The workflow builds it as `1.0.0-test.1`, so the name `1.0.0` stays free for the real release.

The release workflow builds macOS (DMG and zip), Windows (NSIS) and Linux (AppImage and deb), each for x64 and arm64, and uploads the ten installers, with a block map beside most of them, to a **draft** GitHub Release for you to review before publishing.

> **Builds are currently unsigned.** macOS will be blocked by Gatekeeper and Windows will warn via SmartScreen. Signing needs an Apple Developer account ($99/yr) for macOS; the env vars are stubbed in `.github/workflows/release.yml`. Auto-update effectively requires signing, so it is deferred too.

## Licence

MIT — see [LICENSE](LICENSE).
