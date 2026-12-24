---
paths:
  - '**/package.json'
  - 'pnpm-workspace.yaml'
  - 'apps/desktop/vite.config.ts'
  - '.nvmrc'
  - '.github/dependabot.yml'
---

# Dependencies

## The app puts everything in `devDependencies`

Vite bundles `devDependencies`, and electron-builder copies only `dependencies` into the packaged app. A short `dependencies` keeps the app small and avoids pnpm symlink problems.

The pnpm catalog pins `lindera`. The root `package.json` lists it for `scripts/tokenizer`, which builds the Tokenizer dictionary with it.

`dependencies` is for what cannot be bundled: native modules, or `electron-updater` when it lands. The native Lindera binding is the only entry. The Vite build of the Electron main process does not leave `dependencies` external by itself, so list each entry in `rolldownOptions.external` of the main build in `apps/desktop/vite.config.ts`. Without it, the build fails on the native `.node` file.

## Packages that move together

The four `@orpc/*` packages share one version, which the pnpm catalog holds, and `@orpc/tanstack-query` requires the exact same `@orpc/client`. Dependabot bumps them in one group, and a manual bump changes all four. The same holds for `vitest` and `@vitest/coverage-v8`, which peers on the exact `vitest` version.

## Dependabot

Dependabot opens one PR per update type: all majors in one, all minors and patches in another. A cooldown holds back releases younger than a few days, so a bad publish has time to be pulled.

- The `Dependabot Approve` workflow approves a patch or minor PR and labels it `auto-merge-eligible`. `Dependabot Auto Merge` squash-merges it once CI passes.
- Major PRs get `auto-merge-skipped` and wait for a review by hand.
- Both workflows use `AUTO_MERGE_TOKEN`, a fine-grained PAT for this repo with contents and pull-requests write. Store it as an Actions secret and as a Dependabot secret.
- Lindera is not proposed at all, because a new version needs a new Tokenizer dictionary (`.claude/rules/tokenizer.md`).
- Electron majors are not proposed at all. Bump them by hand (see the Node section below).

## Install scripts

A new dependency with an install script goes in `allowBuilds` in `pnpm-workspace.yaml`. Otherwise pnpm fails the install and says so.

## Node version pinning

Electron 45 bundles Node 24, so `.nvmrc` and `@types/node` are both pinned to 24. The shared packages run inside Electron main, and typing them against a newer Node would let code compile that crashes in the packaged app. Bump both when Electron bumps its bundled Node.

- Node 24.22.1 is the floor, because earlier versions have known security vulnerabilities.
- Node 25 is the ceiling, because Electron does not bundle a newer Node yet.
- `engines` in the root `package.json` sets both (`>=24.22.1 <25`), and `engineStrict` in `pnpm-workspace.yaml` fails the install outside that range.
- Dependabot ignores `@types/node` 25 and later for the same reason. Raise the ceiling there and in `engines` together.
- The root `package.json` lists `@types/node` too. Without it pnpm resolves the root `vitest` peer to the newest `@types/node`, installs a second `vitest`, and tests see an `expect` from the wrong copy.
- The packaged app runs on the Node that Electron bundles, so `electron` only moves forward, to a release with the same or a newer Node.
