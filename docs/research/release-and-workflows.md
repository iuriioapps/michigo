# Release matrix, end-to-end tests and workflows

This doc answers how the six-runner release builds, how tests drive the real app, how a packaged smoke check and zoomed screenshots work, which token the bot workflows use, how data releases stay apart from app releases, how often the update check runs, how AnkiConnect fixtures are recorded, and where user docs live. It serves #142, #141, #163, #200, #139, #225, #209 and #223, on the decisions in #118, #124, #86 and #48. Checked on 2026-12-03. The spikes ran on an Intel Mac (x86_64), not on Apple Silicon, with electron-builder 26.18.0, Electron 45.5.0 and Playwright 1.65.2. The spike scripts are in `<scratch>/release/e2e/`.

The spike scripts ran in a local scratch folder, written `<scratch>` below, and are not committed. Each result names its method, so it can be run again.

## Short answer

- Use six native runners with an explicit arch flag each. The labels exist and are free for public repos. Two changes since #118: `ubuntu-latest` is now Ubuntu 26.04, and `macos-26-intel` exists beside `macos-15-intel`.
- The two Windows installers get the same file name today and overwrite each other in the draft release. Set `nsis.artifactName` with `${arch}`.
- Linux arm64 needs no `USE_SYSTEM_FPM`: electron-builder 26.18.0 downloads an arm64 fpm. NSIS on `windows-11-arm` runs the x86 `makensis.exe` under emulation.
- Tests launch the built app with `_electron.launch`. The packaged app refuses that launch (the inspect fuse), so packaged tests connect over CDP. Isolate data with `--user-data-dir`. Nothing reads `MICHIGO_DATA_DIR`.
- Screenshot "zoom" should mean page zoom, which reflows the layout. Playwright's `page.screenshot` is wrong under page zoom, so capture through CDP.
- Bot PRs can use `GITHUB_TOKEN` and the new "Approve workflows to run" gate, with no new secret. A GitHub App token is the fallback.
- Tighten the release filter to `v[0-9]+...`, and publish data releases with `--latest=false`, or the update check sees them as the latest release.
- The update check runs on start only (#124 and #225 agree; only the first text of #118 said "once a day").

## Six runners, each building its own arch

Use this matrix in `release.yml` and in the #141 smoke job. Each row builds on its own architecture, because pnpm installs the Lindera prebuilt for the host only. The explicit flag makes a wrong runner fail loudly instead of building the wrong arch.

```yaml
strategy:
  fail-fast: false
  matrix:
    include:
      - { os: macos-latest, arch: arm64 }
      - { os: macos-15-intel, arch: x64 } # or macos-26-intel, see below
      - { os: windows-latest, arch: x64 }
      - { os: windows-11-arm, arch: arm64 }
      - { os: ubuntu-24.04, arch: x64 }
      - { os: ubuntu-24.04-arm, arch: arm64 }
runs-on: ${{ matrix.os }}
continue-on-error: ${{ startsWith(matrix.os, 'ubuntu') }}
steps:
  - run: pnpm --filter @michigo/desktop release --${{ matrix.arch }}
```

### Runner labels as of 2026-12-03

| Label | Image | Arch | Note |
| --- | --- | --- | --- |
| `macos-latest` | macOS 26 | arm64 | Also `macos-26` |
| `macos-15-intel` | macOS 15 | x64 | Retires on 2027-11-29 (announced 2026-12-03) |
| `macos-26-intel` | macOS 26 | x64 | Standard runner, free for public repos |
| `windows-latest` | Windows Server 2025 | x64 |  |
| `windows-11-arm` | Windows 11 | arm64 | Real-time virus protection is on, which slows builds |
| `ubuntu-latest` | Ubuntu 26.04 | x64 | Moved from 24.04 in November 2026 |
| `ubuntu-24.04`, `ubuntu-24.04-arm` | Ubuntu 24.04 | x64, arm64 | `ubuntu-26.04-arm` also exists |

The `macos-13` label is gone. #118 calls `macos-15-intel` "the last Intel image, available until August 2027". That is stale: `macos-26-intel` is listed as a standard runner, and macOS 15 images deprecate on 2027-08-02 and retire on 2027-11-29. The narrowest change is to keep `macos-15-intel` as #118 says and switch to `macos-26-intel` when its retirement nears. The owner decides.

Pin the two Linux runners to one Ubuntu version. `ubuntu-latest` now gives 26.04 while the arm runner #118 names is 24.04, so the two Linux hashes of #141 would come from different systems. The build host does not limit which distributions can run the app: Electron, the Lindera prebuilt and the AppImage runtime are prebuilt binaries.

### The Windows installers collide on one file name

For NSIS, electron-builder adds the arch to the file name only when `buildUniversalInstaller` is false (`NsisTarget.installerFilenamePattern`). The default is true, so both Windows runners upload `Michigo Setup 1.0.0.exe` to the same draft. The GitHub publisher then deletes the first asset and uploads the second (`overwriteArtifact` in `electron-publish`). **The release would hold one Windows installer, not two.** Set the name explicitly; a user-set pattern always expands `${arch}`, also for x64 (`expandArtifactNamePattern`).

```yaml
nsis:
  artifactName: ${productName}-Setup-${version}-${arch}.${ext}
```

DMG, AppImage and deb names already differ by arch (x64 has no suffix, arm64 has `-arm64`). The update files `latest.yml` and `latest-mac.yml` carry no arch on Windows and macOS (`getArchPrefixForUpdateFile`), so the second runner overwrites them too. Nothing reads them until `electron-updater` lands with signing (#123), so that is harmless now.

### Linux arm64 builds deb and AppImage with the bundled tools

The premise that the bundled fpm is x86_64 is out of date. In 26.18.0, `getFpmPath()` picks `fpm-1.17.0-ruby-3.4.3-linux-arm64v8.7z` when `process.arch` is `arm64`. The x86 download was the bug in electron-builder #9413 and #9563, both fixed from 26.3.3 on. `USE_SYSTEM_FPM=true` (and `CUSTOM_FPM_PATH`) still exist as a fallback: install fpm with `gem install fpm` and set the variable. The legacy AppImage toolset that the repo uses (`toolsets.appimage` unset) holds `linux-arm64/mksquashfs` and `runtime-arm64` (measured by listing `appimage-12.0.1.7z`). A trial run on 2026-12-23 built both files on `ubuntu-24.04` and `ubuntu-24.04-arm`. A deb also needs `homepage` in `package.json` and a `maintainer`, or the build stops.

### NSIS builds on windows-11-arm under x86 emulation

The legacy NSIS toolset (`nsis-3.0.4.1.7z`) holds `Bin/makensis.exe`, which is a 32-bit x86 PE file (measured with `file`). Windows 11 on Arm runs x86 programs under emulation, so the build should work, and the installer stub is x86 too. A trial run on 2026-12-23 confirmed it on `windows-11-arm`, with pnpm 12 from `pnpm/action-setup`.

### Sources

GitHub-hosted runners reference, `actions/runner-images` README and announcements #13045, #14748 and #15456, `app-builder-lib` 26.18.0 (`toolsets/linux.js`, `targets/nsis/NsisTarget.js`, `platformPackager.js`, `publish/updateInfoBuilder.js`), `electron-publish` (`gitHubPublisher.js`), electron-builder issues #9413 and #9563, and the spike log of the SQLite worker check (image `ubuntu-26.04` on `ubuntu-latest`).

## End-to-end tests launch the built app, and the packaged app needs CDP

Launch the built app with Playwright's `_electron.launch`, passing the `apps/desktop` folder (not `dist-electron/main.js`) and a fresh `--user-data-dir`. For the packaged app, start the binary with `--remote-debugging-port=0` and use `chromium.connectOverCDP`. Playwright is not a declared dependency of `apps/desktop` today: it is in the store only through the Storybook and Vitest browser packages. A test suite adds it to the package that runs it.

```ts
const app = await electron.launch({
  executablePath: electronPath,
  args: ['apps/desktop', `--user-data-dir=${tmp}`]
});
const window = await app.firstWindow();
```

### What the spikes measured

| Run | Result |
| --- | --- |
| Built app, `args: [apps/desktop]` | First window in 0.67 to 0.73 s, title "Michigo", `lang="en"`, `app.evaluate` works |
| Built app, `args: [dist-electron/main.js]` | Works, but the app name is "Electron" and `app.getVersion()` is 45.5.0, so logs go to a folder named Electron |
| Packaged app, `_electron.launch` | Times out after 30 s. DevTools listens, but the Node inspector never starts |
| Packaged app, `connectOverCDP` | Page in 1.4 to 2.0 s, screenshots work, no access to the main process |

The packaged app sets `enableNodeCliInspectArguments: false`. Playwright always passes `--inspect=0` and waits for the inspector, so the launch hangs (seen with `DEBUG=pw:browser`). No fuse covers `--remote-debugging-port` (`@electron/fuses` 1.8.0 lists eight fuses, none for it), and `devTools: false` in `webPreferences` does not stop CDP. Building took `pnpm --filter @michigo/desktop build` and `electron-builder --dir --publish never -c.directories.output=<scratch>/release/pkg`. Both left `git status` clean.

### The data folder: --user-data-dir, not MICHIGO_DATA_DIR

No code reads `MICHIGO_DATA_DIR` (a grep of `apps` and `packages` finds nothing). Chromium's `--user-data-dir` switch already moves `app.getPath('userData')`: measured in the built app through `app.evaluate`, and in the packaged app by the Chromium files that appeared in the temp folder. The single-instance lock lives in the user data folder, so a test with its own folder also runs while the developer's Michigo is open. One gap: `app.getPath('logs')` does not move. A local test run appends lines to the developer's own Michigo log. On CI the machine is thrown away, so this matters only locally. No new variable is needed.

### Ubuntu CI: xvfb and the AppArmor restriction

Run under `xvfb-run -a`, as the tokenizer and SQLite spikes did on `ubuntu-latest`. Ubuntu 23.10 and later block unprivileged user namespaces through AppArmor, which the Chromium sandbox needs (runner-images #10443 confirms it on the 24.04 runner). Chromium's own doc gives three ways out: set `kernel.apparmor_restrict_unprivileged_userns=0`, add an AppArmor profile with `userns`, or use the SUID helper.

Recommended: in CI only, run `sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0` before the tests. The runner is a throwaway VM, and the app then runs with its sandbox, as it does for a learner who installed the deb. The deb's `after-install` script installs an AppArmor profile for that reason. Playwright's `_electron.launch` adds `--no-sandbox` by itself on Linux unless `chromiumSandbox: true` (`coreBundle.js`), so pass `chromiumSandbox: true` once the sysctl is in place. `--no-sandbox` is acceptable for a quick check, and the spikes used it. The AppImage desktop entry of the legacy toolset adds `--no-sandbox` for learners anyway.

### Sources

Playwright 1.65.2 `types.d.ts` (`Electron` launch options) and `coreBundle.js` (`Electron.launch`), `@electron/fuses` 1.8.0, `app-builder-lib` `templates/linux/after-install.tpl` and `AppImageTarget.js`, Chromium `docs/security/apparmor-userns-restrictions.md`, runner-images #10443, and the workflows `tokenizer-spike.yml` and `sqlite-worker.yml` on the research branches.

## A packaged smoke mode is a switch that takes no input

Add one switch, `--smoke-tokenize`, checked in `main.ts` before the single-instance lock. It tokenizes a fixed text compiled into the bundle, through the real tokenizer utility process, writes `{ hash, tokens }` to `smoke.json` in the user data folder, and exits with 0 or 1. CI passes `--user-data-dir` with the dictionary unpacked where the app keeps it, downloaded from the #139 release, because the installer holds no dictionary.

```ts
if (app.commandLine.hasSwitch('smoke-tokenize')) {
  void app.whenReady().then(runSmoke); // fixed text, result file, app.exit(code)
}
```

Do not gate it on `app.isPackaged`. The gate adds no protection and makes the switch untestable in development. The fuses block Node entry points (`ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS`, `--inspect`) because they run any code under the app's identity, which matters for the Keychain item "Michigo Safe Storage" (#118). This switch runs only Michigo's own code, takes no text, path or URL, and touches only the user data folder that the caller chose. It gives nobody a new capability, so it is not a backdoor. Prefer a switch to an environment variable: the variable passes on to child processes and is easy to leave set. An environment variable does work in a fused app: the tokenizer and SQLite spikes read `TOKENIZER_TEST_OUT` and `SQLITE_WORKER_OUT` from packaged builds on three platforms. Write a file, not stdout. The spikes did the same, because a GUI program on Windows has no reliable stdout.

### Sources

`apps/desktop/electron-builder.yml` (fuses), `electron-test/main.js` and `run.mjs` on `research/tokenizer-spike` and `research/sqlite-worker`, and the comment on Keychain access in #118.

## Screenshot zoom means page zoom, captured through CDP

"Zoom" in #163 and `docs/quality-targets.md` sits under accessibility, so take it as page zoom (View, Zoom In, or `webContents.setZoomFactor`). Page zoom shrinks the CSS viewport and reflows the layout, which is where text overflow shows. The other meaning, OS display scaling (125% on Windows, Retina on macOS), changes only pixel density.

| Method | CSS viewport of a 1100 x 750 window | Matches what users see |
| --- | --- | --- |
| `setZoomFactor(1.25)`, `1.5`, `2` | 880 x 600, 733 x 500, 550 x 375 | Page zoom. Ground truth via `webContents.capturePage()` |
| `--force-device-scale-factor=1.25` | 1100 x 750 at DPR 1.25 | OS scaling. Playwright `scale: 'device'` equals `capturePage()`, 0 pixels differ |
| CDP `Emulation.setDeviceMetricsOverride` 880 x 600 at 1.25, raw `Page.captureScreenshot` | 880 x 600 | Same layout as page zoom, 1,470 of 825,000 pixels differ (0.18%, glyph rasterizing) |
| Playwright `page.screenshot` after `setZoomFactor` |  | Wrong: an 880 x 600 crop of the top left corner |

Measured with `zoom.mjs`, `zoom2.mjs` and `zoom3.mjs`, diffed with pixelmatch at threshold 0.1. Playwright's `_electron.launch` has no `deviceScaleFactor` or `viewport` option, and `page.setViewportSize` over CDP resets the DPR to 1. The View menu's zoomIn role steps through 1.095, 1.2 and 1.315 (measured), so 125%, 150% and 200% are test points, not menu steps.

Recommended for the packaged app: connect over CDP, set the device metrics to the window size divided by the zoom with `deviceScaleFactor` equal to the zoom, capture with raw `Page.captureScreenshot`, and compare with `expect(png).toMatchSnapshot()`. Baseline and test use the same method, so the 0.18% gap to real zoom does not matter. Launch every run with `--force-device-scale-factor=1`, so the DPR of the macOS runner's virtual display cannot change the 100% baseline. If the owner accepts the built app instead of the packaged one for #163, `setZoomFactor` plus `capturePage()` through `app.evaluate` is exact.

### Sources

Electron `webContents.setZoomFactor` and `capturePage`, Chrome DevTools Protocol `Emulation.setDeviceMetricsOverride` and `Page.captureScreenshot`, and Playwright 1.65.2 types.

## Workflow tokens: GITHUB_TOKEN with approval first, a GitHub App second

GitHub's docs say that events triggered by `GITHUB_TOKEN` "will not create a new workflow run", except `workflow_dispatch` and `repository_dispatch`. Since June 2026 there is one more case: a `pull_request` event of type `opened`, `synchronize` or `reopened` from a workflow-created or workflow-updated PR creates runs "in an approval-required state". A user with write access clicks "Approve workflows to run" in the merge box. A plain `push` by `GITHUB_TOKEN` still starts nothing.

| Option | Setup by the owner | Trade-off |
| --- | --- | --- |
| `GITHUB_TOKEN` plus approval | For #200 only: turn on "Allow GitHub Actions to create and approve pull requests" (now off: the API reports `can_approve_pull_request_reviews: false`) | One click per PR. The owner reviews the PR anyway |
| `GITHUB_TOKEN` pushes a branch, the owner opens the PR | Nothing | One click, and the PR is the owner's, so CI runs without approval |
| GitHub App with `actions/create-github-app-token` (v3.4.0) | Create an App with contents and pull requests read and write, install it on the repo, store `APP_ID` as a variable and the private key as a secret | Runs trigger with no approval. Tokens last one hour, nothing expires yearly |
| Fine-grained PAT | Create a PAT with contents and pull requests write and store it as a secret | Runs trigger. It expires, and the commits carry the owner's name. `AUTO_MERGE_TOKEN` already has this scope |

Recommended: `GITHUB_TOKEN` with approval for both workflows. For the "Update screenshots" workflow (#163), the push to the PR branch is a `synchronize` event, so CI runs after one approval. For the monthly Manifest refresh (#200), the owner merges the PR by hand anyway (#86), so the approval costs one click. Use `permissions: contents: write, pull-requests: write` in those jobs only. `main` has no branch protection and the default ruleset is disabled (checked through the API), so no required check blocks a merge today. If the clicks annoy the owner, a GitHub App is the better upgrade than a second PAT.

### Sources

GitHub docs "GITHUB_TOKEN" (section "When GITHUB_TOKEN triggers workflow runs"), the changelog "Bot-created pull requests can run workflows if approved" (2026-06-11), `actions/create-github-app-token` releases, and the comments in `dependabot-approve.yml`.

## Release tags: tighten the filter and keep data releases off "latest"

`release.yml` runs on `push: tags: ['v*']`. In a filter, `*` matches any characters except `/`, so a tag like `vocab-lists-2026-12` would start a full app release. A release created with `GITHUB_TOKEN` starts no workflow, but a tag pushed by the owner, a PAT or an App does. Tighten the filter, using the documented `+` and `[0-9]`:

```yaml
on:
  push:
    tags: ['v[0-9]+.[0-9]+.[0-9]+', 'v[0-9]+.[0-9]+.[0-9]+-*']
```

| Release | Tag | Example |
| --- | --- | --- |
| App | `v<semver>` | `v1.2.0`, test `v1.2.0-test.1` |
| Reference data (#200, decided in #86) | `reference-data-<date>` | `reference-data-2026-12-01` |
| Tokenizer and UniDic Pitch dictionary (#139) | `tokenizer-<build name>` | `tokenizer-unidic-2025.12-1` |

The second hazard is "latest". `GET /releases/latest` returns "the most recent non-prerelease, non-draft release", and `make_latest` "defaults to true for newly published releases". **A data release published after an app release becomes the latest release, and the update check would read its tag.** Create every data release with `gh release create --latest=false`, and let the update check accept only a tag of the form `v<major>.<minor>.<patch>`.

### Sources

`.github/workflows/release.yml`, GitHub docs "Workflow syntax" (filter pattern cheat sheet), GitHub REST docs "Releases" (get the latest release, `make_latest`), and #86.

## The update check runs on start only

Issues #118 and #225 no longer differ. The resolution text of #118 said "On start and once a day". A later note on #118 says "the check runs only on start, not once a day", from #124, which also drops a daily check and a "Check now" button. #225 says "On start only". So the narrowest reading is: one request per launch, only while "Check for updates on start" is on, with no timer and no retry. The toast closes for that run only, and nothing is stored.

Two edge cases follow from measurement. Today `GET /repos/iuriioapps/michigo/releases/latest` returns 404, because the repo has no release (the web URL `/releases/latest` redirects to `/releases`). Treat 404 as "no newer release", not as "Failed to check for updates": only builds made before the first release see it. Unauthenticated calls are limited to 60 an hour per IP, and the 404 counted (`x-ratelimit-remaining` fell from 60 to 58 over two calls). One call per start cannot reach that, but learners behind one shared address can. A 403 or 429 then shows "Failed to check for updates." and no toast, as #124 decides. GitHub requires a `User-Agent` header: send `Michigo/<version>` and nothing that identifies the learner.

### Sources

Issue #118 (resolution and the later note), #124, #225, GitHub REST docs "Rate limits for the REST API" and "Releases", and a `curl` of the endpoint on 2026-12-03.

## AnkiConnect fixtures: record once, replay from node:http

Anki 26.9.4 is installed here, with AnkiConnect (add-on `2055492159`, `min_point_version` 260800) and `apiKey` null. Anki was not started.

Record with a script that the owner runs by hand and that CI never runs. It sends a fixed list of API v1 calls to `http://127.0.0.1:8765/api/v1` (`api.describe`, `collection.get`, `noteTypes.list`, `noteTypes.get`, `decks.list`, `notes.search`, `notes.getMany`, `cards.search`, `cards.getMany`, `notes.validate`) and saves each request and response as JSON under `packages/anki/test/fixtures/`. Use a separate Anki profile with a few synthetic notes. The repo is public, and the fixtures must hold no real collection. Record "no profile" with the profile closed, which gives `collectionUnavailable` (1004).

Replay in Vitest with `node:http` on port 0, started in `beforeAll`. The handler parses the JSON-RPC body, finds the recorded exchange by `method` and `params`, and answers with the recorded `result` or `error` and the request's own `id`. The envelope is `{ "jsonrpc": "2.0", "id", "result" }` or `{ ..., "error": { "code", "message", "data" } }` (`protocol.py`). An unknown call answers 500 and fails the test, so a new call cannot go unrecorded. "Anki closed" needs no fixture: listen on a port, close it, and connect, which gives `ECONNREFUSED`. "Too old" cannot be recorded here: AnkiConnect refuses to load on Anki before 26.08, which looks like "closed", and an old add-on on a newer Anki speaks only the legacy API. Write that fixture by hand from `API_LEGACY.md` and mark it as synthetic. The client takes its base URL as an argument, so the package stays free of Electron.

### Sources

`docs/research/ankiconnect.md`, #48 (live checks and the v1 decision), and the add-on's `protocol.py` and `web.py` (read on disk, not run).

## User docs live in docs/user, and their examples are test fixtures

Put the user docs in `docs/user/` (one page per topic: import schemas, the custom audio URL contract, the Manifest format for community hosts, the data folder, credits). `docs/` already holds the ADRs, research and quality targets, and #223 rules out a wiki. Put one example per import schema in `docs/user/examples/`. In the package that owns each parser, one test reads every example file through the real import path and expects zero errors. That test is the "Done when" of #223 ("Each import schema has an example file that the app imports"), and a schema change that breaks the docs then fails CI. A test that reads a file from `docs/` is a file read, not an import, so the package boundaries of ADR 0007 stay intact.

## Sources

| Source | What it settles |
| --- | --- |
| [runner-images README](https://github.com/actions/runner-images/blob/main/README.md) | Labels and images on 2026-12-03 |
| [GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) | Standard runners for public repos, including `macos-26-intel` and the arm64 labels |
| [runner-images #15456](https://github.com/actions/runner-images/issues/15456), [#13045](https://github.com/actions/runner-images/issues/13045), [#14748](https://github.com/actions/runner-images/issues/14748) | macOS 15 retirement, the Intel label, `ubuntu-latest` on 26.04 |
| [runner-images #10443](https://github.com/actions/runner-images/issues/10443) | Restricted user namespaces on the Ubuntu 24.04 runner |
| `app-builder-lib` 26.18.0 source | arm64 fpm, AppImage tools, NSIS file names, update file names |
| [electron-builder #9413](https://github.com/electron-userland/electron-builder/issues/9413), [#9563](https://github.com/electron-userland/electron-builder/issues/9563) | The x86 fpm bug and its fix from 26.3.3 |
| `electron-builder-binaries` releases `appimage-12.0.1`, `nsis-3.0.4.1` | arm64 AppImage tools exist; `makensis.exe` is x86 |
| [Chromium: AppArmor user namespace restrictions](https://chromium.googlesource.com/chromium/src/+/main/docs/security/apparmor-userns-restrictions.md) | The sysctl, profile and SUID options |
| Playwright 1.65.2 source and types | `--inspect=0` on launch, `--no-sandbox` on Linux, no DPR option |
| `@electron/fuses` 1.8.0 | No fuse covers `--remote-debugging-port` |
| [GitHub docs: GITHUB_TOKEN](https://docs.github.com/en/actions/concepts/security/github_token) | Which events start runs, and the approval-required state |
| [Changelog 2026-06-11](https://github.blog/changelog/2026-06-11-bot-created-pull-requests-can-run-workflows-if-approved/) | Bot-created PRs run workflows after approval |
| [Workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax) | Filter pattern characters |
| [REST: releases](https://docs.github.com/en/rest/releases/releases) and [rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) | "Latest" rules, `make_latest`, 60 calls an hour per IP |
| Spikes in `<scratch>/release/e2e/` | Launch times, the fuse timeout, `--user-data-dir`, zoom pixel diffs |

## Open points

- `windows-11-arm`: the first arm64 token hash. Owned by #141. A trial run on 2026-12-23 built the NSIS installer, installed pnpm 12 and loaded `lindera` 7.4.2 there.
- Whether the AppArmor restriction is on for `ubuntu-24.04`, `ubuntu-24.04-arm` and 26.04 today, and whether the sysctl lets the sandboxed app start. Owned by #141.
- `macos-15-intel` or `macos-26-intel` for the x64 build. The owner decides, on #118 and #141.
- The DPR of the virtual display on `macos-latest`, and whether `--force-device-scale-factor=1` gives stable baselines. Owned by #163.
- Whether #163 accepts the built app for zoom screenshots, or keeps the packaged app with CDP emulation. The owner decides.
- Turning on "Allow GitHub Actions to create and approve pull requests", or choosing a GitHub App. The owner decides, for #200 and #163.
- The 404 case of the update check ("no newer release" against "Failed to check"). The owner decides on #225.
- `--latest=false` on every data release, and the tag scheme above. Owned by #139 and #200.
- The "too old" AnkiConnect fixture is synthetic, because no Anki before 26.08 is here. Owned by #209.
- A local test run writes to the developer's real Michigo log, because `--user-data-dir` does not move the log folder. Owned by the first issue that adds end-to-end tests.
