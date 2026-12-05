# i18next and Temporal in Michigo

This note collects current practice for the translation setup and for date and time code in Michigo. It backs [Translation setup and `Temporal`](https://github.com/iuriioapps/michigo/issues/136), ADR 0009 and the "Language" and "Dates and times" sections of `docs/quality-targets.md`. Every claim cites an official doc page, a changelog or the published package source.

## Versions and source paths

| Package | Version | Short path used below |
| --- | --- | --- |
| `i18next` | 27.2.10 | `i18next/` = `node_modules/.pnpm/i18next@27.2.10*/node_modules/i18next/` |
| `react-i18next` | 18.0.3 | `react-i18next/` = `node_modules/.pnpm/react-i18next@18.0.3*/node_modules/react-i18next/` |
| `i18next-cli` | 1.96.1 | `i18next-cli/` = `node_modules/.pnpm/i18next-cli@1.96.1*/node_modules/i18next-cli/` |
| `temporal-polyfill` | 1.0.9 | `temporal-polyfill/` = `node_modules/.pnpm/temporal-polyfill@1.0.9/node_modules/temporal-polyfill/` |
| `electron` | 45.5.0 | V8 15.6, with native `Temporal` |
| `typescript` | 7.0.2 | Ships `lib.esnext.temporal.d.ts` in `@typescript/typescript-<platform>/lib/` |

The i18next docs live in the `i18next/i18next-gitbook` repository and are published at i18next.com. The changelogs are `CHANGELOG.md` in `i18next/i18next` and `react-i18next/CHANGELOG.md`.

## What the issue asks for

| Requirement | Where this note answers it |
| --- | --- |
| A typo in a key is a type error | [Typed keys](#typed-keys) |
| No visible string literal outside the catalog | [Checking for hardcoded text](#checking-for-hardcoded-text) |
| Plurals with `_one` and `_other`, numbers with `Intl` | [Plurals and numbers](#plurals-and-numbers) |
| `lang="en"` on the document, `lang="ja"` on Japanese text | [Language attributes](#language-attributes) |
| `Temporal` under Vitest on Node 24 and native in Electron | [Native Temporal and the polyfill](#native-temporal-and-the-polyfill) |
| `createdAt` as epoch milliseconds | [Instants across IPC and storage](#instants-across-ipc-and-storage) |

## i18next 27

### Defaults that changed in 27.0.0

i18next 27.0.0 came out on 2026-11-07 and changed defaults that most setups used to override (i18next `CHANGELOG.md`, "27.0.0").

- `fallbackLng` defaults to `false` instead of `['dev']`. Set it to the source language, `'en'`.
- `returnEmptyString` defaults to `false`, so an empty value falls back like a missing one.
- In the types, `strictInterpolationChecks` defaults to `true`. A string with `{{name}}` needs its options, so `t('greeting')` without `{ name }` does not compile.
- A language code that does not look safe (`isSafeLanguageCode`) is refused unless it is configured. This matters because apps put `i18n.language` into `<html lang>`.

### Synchronous start with bundled resources

When `resources` are passed to `init()`, i18next loads them at once and does not wait for a backend (`i18next/dist/esm/i18next.js`, the `this.options.resources || !this.options.initAsync` branch near line 2080). `useTranslation` suspends only while a namespace is not ready (`react-i18next/dist/es/useTranslation.js`, the `useSuspense && !ready` check near line 146). With every catalog bundled, the hook never suspends, so the app needs no Suspense boundary for text. A static `import en from './locales/en/translation.json'` also satisfies ADR 0009, because the renderer loads from `file://` where a dynamic `import()` fails.

### react-i18next 18

react-i18next 18.0.0 came out with i18next 27 and needs it, plus React 18 or later (`react-i18next/CHANGELOG.md`, "18.0.0"). Two changes matter here:

- The `i18n` from `useTranslation` now forwards to the real instance instead of holding a copy taken at the last language change.
- `Trans` re-renders on a language change by itself. Michigo needs `Trans` only for text with embedded markup, which the scaffold does not have.

## Typed keys

### String keys or the selector API

The i18next TypeScript guide supports both `t('nav.projects')` and the selector form `t($ => $.nav.projects)` (`i18next-gitbook/overview/typescript.md`, opening note). An earlier plan made selectors the default in v26 and deprecated string keys in v27. The guide says both plans were dropped, so string keys stay first-class and selectors stay opt-in. Selectors help with very large namespaces and with go-to-definition. Michigo has one namespace of a few hundred keys at most, so string keys are the simpler choice. They also match the examples in `docs/quality-targets.md`.

### The declaration file

Keys are typed by augmenting `CustomTypeOptions` with the type of the resources (`overview/typescript.md`, "Create a declaration file"). A wrong key then resolves to no overload, which is a type error.

### JSON loses the literal types

Interpolation checks only work when the resources have literal types: "JSON files don't support `as const`" (`overview/typescript.md`, "Not working interpolation values"). With `typeof en` from a JSON import, every value widens to `string`. Keys are still checked, but `strictInterpolationChecks` sees no `{{count}}` and lets `t('sidebar.dictionaries')` compile without `count`. The guide's fix is an interface in a `.d.ts` file generated from the JSON.

`i18next-cli types` writes that file. It emits `resources.d.ts` with literal values, and once it writes an `i18next.d.ts` that imports it (`i18next-cli/dist/esm/types-generator.js`, `runTypesGenerator`). The `i18next.d.ts` file is written only when it does not exist yet, so the project owns it after that. `types --ci` exits non-zero when the generated file is out of date and writes nothing (`i18next-cli/dist/esm/cli.js`, the `types` command options).

### Typing the date format

The built-in formatter types map `datetime` to `Date` (`i18next/typescript/t.d.ts`, `_BuiltInFormatTypeMap`). `interpolationFormatTypeMap` in `CustomTypeOptions` overrides a format's value type by name (`i18next/typescript/options.d.ts`, the `interpolationFormatTypeMap` option). Mapping `datetime` to `Temporal.Instant` makes the catalog accept the type Michigo uses and reject a `Date`.

## Plurals and numbers

### Plural suffixes

i18next picks the suffix from `Intl.PluralRules` in the active language. English uses `_one` and `_other`. Spanish uses the same two, plus `_many` for some large numbers. Since v24 the JSON v4 suffixes are the only format, and v27 removed the `compatibilityJSON` type (i18next `CHANGELOG.md`, "27.0.0", "Removed").

### Built-in formatters

`{{value, number}}`, `currency`, `datetime`, `relativetime` and `list` format with the matching `Intl` constructor in the active language (`i18next-gitbook/translation-function/formatting.md`, "Built-in formats"; `i18next/dist/esm/i18next.js`, the `Formatter` class near line 1500). Options go in the string, as in `{{date, datetime(dateStyle: medium)}}`, or in `formatParams` at the call. `{{count, number}}` in a plural string formats the count and picks the plural form from the same value.

### Why not concatenate

A sentence built from pieces cannot be reordered or inflected by a translator. `i18next-cli lint` reports string concatenation around a translation as a warning by default (`i18next-cli/types/types.d.ts`, `lint.checkConcatenation`).

## Checking for hardcoded text

### Oxlint `react/jsx-no-literals`

Oxlint 1.95 has `react/jsx-no-literals`. A test against a small component gave these results:

| Options | Catches | Misses or overreaches |
| --- | --- | --- |
| None | Bare JSX text | `{'text'}` children and every attribute |
| `noStrings: true, ignoreProps: true` | JSX text and string children | `aria-label`, `title`, `placeholder` and custom text props |
| `noStrings: true, noAttributeStrings: true` | Every attribute string | Also flags `className`, `type` and every other technical attribute |
| `elementOverrides` | Not supported |  |

No combination flags `aria-label="Search"` without also flagging `className="flex"`.

### `i18next-cli lint`

`i18next-cli` is the i18next team's tool that replaces i18next-parser and i18next-resources-for-ts (`i18next-cli/README.md`, "Why i18next-cli?"). Its linter reads the AST with SWC and reports:

- JSX text in content tags, or in every tag, custom components included, with `acceptedTags: 'all'`.
- Hardcoded values of translatable attributes: `alt`, `aria-label`, `aria-description`, `placeholder`, `title`, `label`, `description` and a few more (`i18next-cli/dist/esm/utils/jsx-attributes.js`, `translatableAttributes`). The list can be extended per element or by pattern, such as `'*Label'`.
- `t()` calls whose options miss a variable of the string (`lint.checkInterpolationParams`).
- Concatenation, as above.

Only errors fail the run (`i18next-cli/dist/esm/linter.js`, near line 1087). It covers what Oxlint cannot, so Michigo uses it and not the Oxlint rule, and each problem is reported once.

### What the linter misses

A run over the scaffold before the move to the catalog found 54 strings and missed two kinds:

- A string inside an expression in an attribute, such as `aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}`.
- A string in an object literal that JSX reads later, such as `{ value: 'group', label: 'By group' }` passed as `options`.

v1 adds many option arrays (Menu radio items, Tabs, Toggle Group, filter pills), so the second kind will be common. The linter's plugin API (`lintOnLoad`, `lintOnResult`) gets the source text and the issues, not the syntax tree (`i18next-cli/types/types.d.ts`, `LinterPlugin`), so it cannot be extended to see them.

### Pseudo-locale render scan

Pseudo-localization checks the rendered screen instead of the code. A test replaces every catalog value with a marked copy (`⟦Card queue⟧`), renders the screen, and fails on any visible text or text attribute with letters outside the marks, except data the test put there. It does not depend on how the code builds a string, so it catches both kinds above. It sees only the states a test renders, so each screen state gets a case, next to the axe check that the quality targets ask of every screen test. A planted `label: 'By group'` and a planted ternary `aria-label` both failed the scan while the linter passed.

### The cost

`i18next-cli` brings `@swc/core`, which has a `postinstall` script and needs an `allowBuilds` entry in `pnpm-workspace.yaml`. It runs on Node 22 and later. It also depends on its own copies of `i18next` and `react-i18next`, which only the CLI uses.

## Language attributes

`docs/quality-targets.md` asks for `lang="en"` on the document and `lang="ja"` on every element with Japanese text. Screen readers then use the correct voice, and Chromium uses Japanese glyph shapes instead of Chinese ones.

- `index.html` already sets `lang="en"`. A `languageChanged` listener that writes `document.documentElement.lang` keeps it right when a second language arrives. i18next 27 refuses unsafe language codes, so this write cannot carry markup (i18next `CHANGELOG.md`, "27.0.0").
- Most Japanese text in Michigo is known to be Japanese: Source lines, Spellings and readings. That code sets `lang="ja"` directly.
- Text the learner types, such as a Project name, can be either. A small helper that tests for Hiragana, Katakana or Han (`\p{Script=…}` in a Unicode regular expression) gives `'ja'` or nothing. Han alone could be Chinese, but Michigo is for Japanese, so `ja` is the right guess.

## Temporal

### Status

Temporal reached Stage 4 at the March 2026 TC39 plenary ([Igalia, "Temporal Reaches Stage 4"](https://www.igalia.com/2026/03/13/Temporal-Reaches-Stage-4.html)). It shipped on by default in Chrome 144 and Node 26 ([proposal README](https://github.com/tc39/proposal-temporal#readme)). TypeScript 7.0.2 ships `lib.esnext.temporal.d.ts`.

### Native Temporal and the polyfill

The installed Electron 45.5.0 (V8 15.6) has native `Temporal`. Run with `ELECTRON_RUN_AS_NODE=1`, it printed `typeof Temporal === 'object'`, and `new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(instant)` printed the instant in the local time zone. The main process and the renderer share this V8, so both have it.

Node 24, which runs Vitest, has no `Temporal`. `temporal-polyfill` is the smaller of the two polyfills and passes nearly all of test262 (`temporal-polyfill/README.md`, "Spec Compliance").

- `import 'temporal-polyfill/global'` installs only where `Temporal` is missing (`temporal-polyfill/shim.js`, `install`).
- When it installs, it also replaces `Intl.DateTimeFormat` with one that formats Temporal values, and adds `Date.prototype.toTemporalInstant` (`shim.js`, `installImplementation`). The same formatting code then runs in tests and in Electron.
- With TypeScript 6 or later, the types come from `lib: ["esnext.temporal", "esnext.intl", "esnext.date"]` and not from a package import (`README.md`, "Global TypeScript Types").
- Vitest's default `forks` pool loads the package. The `vmForks` and `vmThreads` pools need Vitest 5 and Node 24.9 (`README.md`, "CommonJS & Test Runners").

Native formatting uses the machine's time zone, so a test that checks date text sets `TZ=UTC` for the test process.

### Instants across IPC and storage

`docs/quality-targets.md` already decides this: an instant is an integer of epoch milliseconds across IPC and in `michigo.db`. The oRPC serializer has no Temporal type, and `Temporal.Instant#toString()` varies its fraction digits, so ISO strings do not sort as text.

- Make one: `Temporal.Now.instant().epochMilliseconds`.
- Read one: `Temporal.Instant.fromEpochMilliseconds(ms)`.
- Validate one: Zod 4 `z.int().nonnegative()`. `z.int()` accepts safe integers only.
- Convert a `Date` from an API (`fs.stat`, AnkiConnect) at once with `Temporal.Instant.fromEpochMilliseconds(date.getTime())`.

### Formatting

Two paths both use `Intl` in the active language:

- `instant.toLocaleString(language, { dateStyle: 'medium' })` in code.
- `{{date, datetime(dateStyle: medium)}}` in the catalog, which calls `Intl.DateTimeFormat#format` with the Temporal value.

The catalog path keeps the words around a date ("Created on …") translatable as one sentence, so Michigo uses it. A `<time dateTime={instant.toString()}>` element around the text keeps the machine-readable value in the DOM.

## Decisions

| Topic | Decision |
| --- | --- |
| Library | `i18next` 27 and `react-i18next` 18, as ADR 0009 decides |
| Catalog | One `src/locales/en/translation.json`, bundled by a static import |
| Keys | String keys, typed by a `resources.d.ts` from `i18next-cli types` |
| Interpolation | `strictInterpolationChecks` on, the v27 default |
| Plurals and numbers | `_one` and `_other` with `{{count, number}}` |
| Dates | `{{date, datetime(...)}}` with `Temporal.Instant`, through `interpolationFormatTypeMap` |
| Hardcoded text | `i18next-cli lint` with `acceptedTags: 'all'`, no Oxlint rule, and a pseudo-locale render scan in tests |
| Generated types | `i18next-cli types --ci` in `pnpm check` |
| Temporal in tests | `temporal-polyfill/global` in the Vitest setup, `TZ=UTC` |
| Temporal in the app | Native in Electron 45, with no polyfill in the bundle |
| Instants | `z.int().nonnegative()` epoch milliseconds |
| Japanese text | `lang="ja"` where text is known to be Japanese, and a script test for text the learner types |
