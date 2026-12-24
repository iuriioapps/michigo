# React components and UI checks in Michigo

This note collects current practice for the v1 components and patterns (slices U1 to U18) and for the checks that keep them correct. It backs [Theme, type styles and the component gallery](https://github.com/iuriioapps/michigo/issues/143), the [final component list](https://github.com/iuriioapps/michigo/issues/133#issuecomment-7111439169), ADR 0008 and the "Accessibility" section of `docs/quality-targets.md`. Every claim cites an official doc page, a changelog or the published package.

## Versions

| Package | Version | Notes |
| --- | --- | --- |
| `react`, `react-dom` | 19.3.1 | Installed |
| `@base-ui/react` | 1.9.0, 2026-10-09 | Not installed yet. The package was `@base-ui-components/react` before 1.0. Its `date-fns` peers are optional |
| `tailwindcss` | 4.3.5 | Installed |
| `@vitejs/plugin-react` | 6.3.x | Installed. No Babel since 6.0 |
| `oxlint`, `oxfmt` | 1.96.0 and 0.81.0, 2026-11-30 | Installed. The React and `jsx-a11y` rules are the same as in 1.95 |
| `vitest`, `@vitest/browser-playwright` | 5.1.2 | Vitest installed, the browser provider not yet |
| `axe-core` | 4.14.1, 2026-11-16 | Not installed yet |
| `@testing-library/user-event` | 14.6.14, 2026-12-02 | Not installed yet |
| `storybook`, `@storybook/react-vite`, `@storybook/addon-vitest`, `@storybook/addon-a11y` | 11.0.1, 2026-12-02 | 11.0.2 is younger than pnpm's one-day release age. See [Which Storybook](#which-storybook) |
| `typescript` | 7.0.2 | Installed. The Go compiler, with no classic JS compiler API |

## The component contract on React 19

### Props and refs

React 19 passes `ref` to a function component as an ordinary prop, so new components need no `forwardRef`. The React 19 release post says `forwardRef` "will be deprecated and removed in future versions" ([react.dev/blog/2024/12/05/react-19](https://react.dev/blog/2024/12/05/react-19), "ref as a prop"). A Michigo component types its props as `ComponentProps<'button'>` (or the element it renders) plus its own keys, and spreads the rest onto that element. `ComponentProps` already includes `ref` in React 19, so the spread forwards it. `button.tsx` follows this shape today.

Spreading the rest matters for Base UI. A component used in a Base UI `render` prop "must forward the `ref`, and spread all the received props on its underlying DOM node" ([base-ui.com/react/handbook/composition](https://base-ui.com/react/handbook/composition)). A Michigo `Button` that drops unknown props would lose the `aria-expanded`, `data-popup-open` and handlers that a Menu trigger adds.

### Ids and labels

Use `useId` for every id that links two elements (`aria-labelledby`, `aria-describedby`, `htmlFor`). It is stable across renders and unique per instance ([react.dev/reference/react/useId](https://react.dev/reference/react/useId)). `dialog.tsx` already does this for its heading. Base UI Field links its label, description and error by itself ([base-ui.com/react/overview/accessibility](https://base-ui.com/react/overview/accessibility), "Form controls"), so a Field-based control needs no `useId` of its own.

### Controlled and uncontrolled

Base UI parts accept both forms: `open` with `onOpenChange`, or `defaultOpen` alone. A Michigo pattern is presentational (the [Tables and patterns comment](https://github.com/iuriioapps/michigo/issues/133#issuecomment-7109611437) says each pattern "draws every state from its props"), so patterns take the controlled form and the feature owns the state. A primitive that wraps one Base UI part passes both forms through, because a story or a test often wants the uncontrolled one.

### No asChild, a class string instead

Base UI uses a `render` prop where Radix uses `asChild` ([base-ui.com/react/utils/use-render](https://base-ui.com/react/utils/use-render)). Michigo keeps its own rule from `.claude/rules/renderer.md`: a component whose look others borrow exports its class string (`buttonClasses()`), and a router `<Link>` takes the string. Inside Base UI, the `render` prop takes a Michigo component: `<Menu.Trigger render={<Button variant="ghost" />}>`. The two do not conflict, because `render` composes behavior and the class string composes looks.

`useRender` and `mergeProps` exist for building a component that itself takes a `render` prop ([base-ui.com/react/utils/use-render](https://base-ui.com/react/utils/use-render)). Michigo's own components do not need that in v1. Add `useRender` only when a component must render as another element and a class string cannot do it.

### Variants

ADR 0008 and `renderer.md` already decide this: a variant is a plain lookup object, `cn()` is a plain join, and `className` from a caller is for layout only. The canvas captions every specimen with its keys (`variant=primary size=sm`), so the object keys come straight from the artboard captions. State is never a variant key: hover, focus, disabled, open and checked come from the element or from Base UI data attributes (see [Styling state from data attributes](#styling-state-from-data-attributes)).

### The React Compiler

The React Compiler 1.0 (`babel-plugin-react-compiler` 1.0.0, 2025-10-07) memoizes components and hooks at build time. With `@vitejs/plugin-react` 6 it runs either through `@rolldown/plugin-babel` with `reactCompilerPreset()`, or through `react({ compiler: true })`, which uses `oxc-transform-react` and which the Oxc team calls experimental ([plugin-react README](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md), [oxc.rs/blog/2026-08-18-react-compiler-support](https://oxc.rs/blog/2026-08-18-react-compiler-support)).

Decision: leave the Compiler off for now. Oxlint 1.96 already runs the Compiler's rules natively in its `correctness` category (`react/immutability`, `react/purity`, `react/refs`, `react/set-state-in-render`, `react/static-components`, `react/use-memo`, `react/preserve-manual-memoization`, `react/incompatible-library` and others), so code stays ready for it. The one place where memoization decides a budget is the Data table (U9). Its spike measures 50,000 rows with and without the Compiler and turns it on if the numbers say so.

## Base UI

### Setup

All parts ship in one package, `@base-ui/react`, and bundle no CSS ([base-ui.com/react/overview/quick-start](https://base-ui.com/react/overview/quick-start)). The quick start asks for two global rules:

- `isolation: isolate` on the app root, so popups stack above the page and no `z-index` in the app interferes. In Michigo that is the root element in `main.tsx`.
- `position: relative` on `body`, for iOS Safari backdrops. It does no harm in Electron and keeps the setup as documented.

### Styling state from data attributes

`className` takes a string or a function of the part's state, and each part sets data attributes for its state, such as `data-checked`, `data-highlighted`, `data-pressed`, `data-open` and `data-closed` ([base-ui.com/react/handbook/styling](https://base-ui.com/react/handbook/styling)). The styling page shows Tailwind classes with data-attribute variants, such as `data-highlighted:bg-neutral-950`. Tailwind 4 matches a bare data attribute with the `data-*` variant (`data-popup-open:bg-muted`) ([tailwindcss.com/docs/hover-focus-and-other-states](https://tailwindcss.com/docs/hover-focus-and-other-states#data-attributes)).

Use the data-attribute variants, not the function form of `className`. They keep a variant map as plain strings, and the canvas already styles the open state from `data-popup-open` (the "Open state of a trigger" pick in [#133](https://github.com/iuriioapps/michigo/issues/133#issuecomment-7111439169)). Each part declares its attributes in a `*DataAttributes.d.ts` file in the package, which is the list to style from. In 1.9.0 the Menu, Popover and Select triggers set `data-popup-open` and `data-pressed`, menu items set `data-highlighted`, radio items, Switch and Checkbox set `data-checked` and `data-unchecked`, Checkbox adds `data-indeterminate` for the mixed state, and popups and backdrops set `data-open`, `data-closed`, `data-starting-style` and `data-ending-style`.

### Motion

Base UI sets `data-starting-style` and `data-ending-style` on a popup while it enters and leaves, and waits for a CSS transition to end before it unmounts. The docs prefer transitions over keyframe animations, because "a transition can be smoothly cancelled midway" ([base-ui.com/react/handbook/animation](https://base-ui.com/react/handbook/animation)). The Base UI pages say nothing about reduced motion, so Michigo handles it in the theme: the canvas turns every transition off under `prefers-reduced-motion: reduce` (kit.css, and `docs/quality-targets.md`). Tailwind's `motion-reduce:` variant does it per element, and one global rule in the theme does it for all.

### What Base UI leaves to Michigo

The accessibility page says Base UI handles ARIA and role attributes, pointer and keyboard interaction (following the WAI-ARIA Authoring Practices) and focus management ([base-ui.com/react/overview/accessibility](https://base-ui.com/react/overview/accessibility)). It leaves these to the app:

- A visible focus indicator. The canvas draws a 2 px `border-focus` outline with a 2 px offset (`:focus-visible` in kit.css).
- Color contrast. The canvas tokens aim at 4.5:1 for text and 3:1 for control edges (`border-input`).
- An accessible name for every icon-only control: `aria-label` from the catalog.
- Labels for form controls, which Field gives when it is used.

## Tailwind 4 and the IO tokens

### Tokens

The canvas defines its tokens as CSS variables in kit.css: light values on `:root`, dark values on `[data-theme="dark"]`. Tailwind 4 turns a variable in `@theme` into utilities (`--color-bg-muted` becomes `bg-bg-muted`), and `@theme inline` makes a utility read the variable at runtime instead of copying its value ([tailwindcss.com/docs/theme](https://tailwindcss.com/docs/theme)). Michigo keeps the token values in plain `:root` and `[data-theme="dark"]` rules and maps them in `@theme inline`, as `index.css` does today for the scaffold. That keeps one set of utility names for both themes.

Tailwind 4 reads each kind of utility from its own namespace, and the canvas names do not all match. `--ease-default` gives `ease-default` as named. `--duration-fast` gives nothing: `duration-*` utilities come from `--transition-duration-*`, so the theme maps the canvas's `--duration-fast` and `--duration-normal` to `--transition-duration-fast` and `--transition-duration-normal`. A missing mapping fails silently, because Tailwind skips a class it cannot resolve. Compiling the candidates with the installed Tailwind 4.3.5 confirmed this, and confirmed that every `data-*` and `aria-invalid:` variant in this note produces the expected attribute selector.

### Dark mode

Tailwind's `dark:` variant follows `prefers-color-scheme` unless a custom variant replaces it ([tailwindcss.com/docs/dark-mode](https://tailwindcss.com/docs/dark-mode)). Michigo switches themes through the variables, so components rarely need `dark:`. The tokens use `light-dark()`, which follows the `color-scheme` of the element, so a component needs no variant at all. A `.light` or `.dark` class sets the scheme of one element.

### Platform values

`--titlebar-inset` is 44 px on macOS and 16 px on Windows and Linux (the "Page header padding" pick). The page header is also the window's drag region. Electron's `-webkit-app-region: drag` makes an element ignore clicks, so every button, link and field inside the header needs `-webkit-app-region: no-drag` ([electronjs.org/docs/latest/tutorial/custom-window-interactions](https://www.electronjs.org/docs/latest/tutorial/custom-window-interactions#custom-draggable-regions)).

## Accessibility

### Target

Michigo aims at WCAG 2.2 AA as a best effort, and only the automated checks are enforced (`docs/quality-targets.md`). The rest of this section lists what the automated checks cannot see, so review looks for it.

### Patterns per component

Each inventory component maps to one WAI-ARIA Authoring Practices pattern ([w3.org/WAI/ARIA/apg/patterns](https://www.w3.org/WAI/ARIA/apg/patterns/)). Base UI implements the keyboard model, and Michigo picks the right part.

| Michigo component    | APG pattern                                            | Base UI part |
| -------------------- | ------------------------------------------------------ | ------------ |
| Dialog               | Dialog (Modal)                                         | Dialog       |
| Confirm dialog       | Alert Dialog                                           | Alert Dialog |
| Menu, Split button   | Menu Button                                            | Menu         |
| Select               | Listbox, opened from a button                          | Select       |
| Checkbox             | Checkbox, with the mixed state                         | Checkbox     |
| Radio, Swatch picker | Radio Group                                            | Radio Group  |
| Switch               | Switch                                                 | Switch       |
| Segmented control    | Radio Group in word views                              | Toggle Group |
| Collapsible row      | Disclosure                                             | Collapsible  |
| Tooltip              | Tooltip                                                | Tooltip      |
| Coverage bar         | Meter                                                  | Meter        |
| Progress bar         | Progressbar role                                       | Progress     |
| Tabs, Section nav    | Not the Tabs pattern: links with `aria-current="page"` | None         |
| Table, Data table    | A plain `table`, not Grid                              | None         |

Tabs and Section nav are route links, as the final list decides. The APG Tabs pattern is for panels on one page, and using its roles on navigation links would announce the wrong widget.

### WCAG 2.2 criteria that touch the canvas

- 2.4.11 Focus Not Obscured: the sticky table header, the side panel and the toast region must not hide the focused row. Use `scroll-padding` on the scroll box ([w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum)).
- 2.5.7 Dragging Movements: every drag has a menu item that does the same, as ADR 0008 decides.
- 2.5.8 Target Size (Minimum): 24 by 24 CSS px, or enough space around a smaller target ([w3.org/WAI/WCAG22/Understanding/target-size-minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)). The smallest icon button on the canvas is 24 px, so it passes with no margin. Do not go below it.
- 3.1.2 Language of Parts: Japanese text has `lang="ja"`, which `renderer.md` already requires.

### What axe sees and what it does not

axe-core checks the rendered DOM against its rules and reports each violation with an impact of minor, moderate, serious or critical ([github.com/dequelabs/axe-core](https://github.com/dequelabs/axe-core)). It catches missing names, invalid ARIA, duplicate ids, wrong roles and, in a real browser, low contrast. It cannot judge focus order, a focus that lands in the wrong place after a dialog closes, a keyboard trap or whether a label makes sense. Those are covered by interaction tests (focus after an action) and by review.

## Tests

### Two environments

| Environment | Runs | Good for | Not good for |
| --- | --- | --- | --- |
| happy-dom (first plan, since replaced) | Nothing now | Logic, routing, queries and mutations, text from the catalog, ARIA structure | Layout, positioning, contrast, real focus and pointer events |
| Chromium through Vitest browser mode | Stories and every renderer `*.test.tsx` | Contrast, popup positioning, focus, real events, the look | Fast feedback on logic |

The renderer tests moved to Chromium too (`vitest.renderer.config.ts`), so one engine, the one Electron ships, runs every renderer check. Tests of `electron/`, `shared/` and the packages run in Node.

Vitest browser mode runs tests in a real browser through a provider, here `playwright()` from `@vitest/browser-playwright`, with at least one instance such as `{ browser: 'chromium' }` ([vitest.dev/guide/browser](https://vitest.dev/guide/browser/)). It is "more accurate than simulations like JSDom or HappyDom" ([storybook.js.org/docs/writing-tests/integrations/vitest-addon](https://storybook.js.org/docs/writing-tests/integrations/vitest-addon)).

### axe under happy-dom

axe-core says it has "limited support for JSDOM" and that `color-contrast` does not work there ([axe-core README](https://github.com/dequelabs/axe-core#supported-browsers)). Contrast needs layout and painted colors, which a simulated DOM does not have. That was the reason to keep axe out of happy-dom. Now that the renderer tests run in Chromium, `findAxeViolations` runs the full rule set there, contrast included, as the stories do.

### Queries and events

Query by role and accessible name first, as Testing Library's priority list says ([testing-library.com/docs/queries/about#priority](https://testing-library.com/docs/queries/about#priority)). A role query fails when a control loses its name, so it doubles as an accessibility check. In a simulated DOM, `@testing-library/user-event` beats `fireEvent`, because it fires the full sequence of events a person causes ([testing-library.com/docs/user-event/intro](https://testing-library.com/docs/user-event/intro)). In browser mode, where the renderer tests run, the advice is the other way round: Vitest says to use `userEvent` from `vitest/browser`, which drives the browser through the Chrome DevTools Protocol, and not `@testing-library/user-event`, which only simulates events ([vitest.dev/guide/browser](https://vitest.dev/guide/browser/)). Storybook play functions are different again: their `userEvent` comes from `storybook/test` and is the simulated Testing Library one. A play function therefore cannot press Escape on a native `<dialog>`, because Chromium closes the dialog only on a real key. Such behavior belongs in a renderer test, whose `userEvent` is real, or in Base UI, which handles the key in JavaScript. Storybook 11.0.1 still bundles the simulated `user-event` 14.6 for plays.

### Stories as specs

A story renders one state of one component with fixed props. The [Tables and patterns comment](https://github.com/iuriioapps/michigo/issues/133#issuecomment-7109611437) asks for one per artboard state, so a reviewer compares the story with the artboard and the test runner checks it. A play function adds an interaction (open a menu, press a key) and asserts the result. With `@storybook/addon-vitest`, each story runs as a Vitest test in browser mode, and `@storybook/addon-a11y` runs axe on it. Setting `parameters.a11y.test` to `'error'` makes a violation fail the test in the CLI and CI ([storybook.js.org/docs/writing-tests/accessibility-testing](https://storybook.js.org/docs/writing-tests/accessibility-testing)).

### Which Storybook

Storybook 11.0 came out on 2026-12-01. Michigo uses it. Its migration guide lists Node 22.12, Vite 6.3 and React 18 as minimums, removes the test runner in favor of `addon-vitest`, and makes CSF 4 (`definePreview`, `preview.meta()`, `meta.story()`) the recommended story format ([storybook.js.org/docs/releases/migration-guide](https://storybook.js.org/docs/releases/migration-guide)).

TypeScript 7 limits one feature only. Storybook 11 reads React props on the server through the classic TypeScript compiler API, which TypeScript 7 does not have. `@storybook/react-vite` 11.0.1 still lists `typescript ^7.0.0` as a supported peer. With TypeScript 7 installed it prints a warning and falls back to the Babel docgen, `react-docgen`, which is deprecated and goes away in Storybook 12. The guide's fix installs TypeScript 6 under the `typescript` name and TypeScript 7 under another, which would change what `tsc` means for the whole repo.

Decision: Storybook 11 with CSF 4 and docgen turned off (`features.docgenServer: false`, `typescript.reactDocgen: false`). Docgen only fills the Controls panel and autodocs, which Michigo does not use, because every story sets its props as args. That removes the deprecated path, so Storybook 12 has nothing to take away. Turn server docgen on once Storybook reads props with TypeScript 7.

### Screenshots

Screenshot baselines of the packaged app are their own issue ([#163](https://github.com/iuriioapps/michigo/issues/163)). They catch what nothing else does: a wrong color, spacing or font. Stories do not take screenshots in v1, so one look is checked in one place. `pnpm --filter @michigo/desktop test:visual` compares the app with the baselines, once the first ones are committed. The e2e screen walk also writes each screen in light and dark to `e2e/captures/`, and CI uploads them as the `screen-captures` artifact for a reviewer to look at.

## Lint

### What oxlint runs today

`.oxlintrc.json` turns on the `react`, `jsx-a11y` and `typescript` plugins with `correctness` as errors and `suspicious` as warnings. In oxlint 1.96 that already includes every `jsx-a11y` rule but `anchor-ambiguous-text`, the Rules of Hooks, `exhaustive-deps`, and the React Compiler rules listed in [The React Compiler](#the-react-compiler) (`oxlint --rules`). Oxlint implements the Compiler rules natively, as a subset of `eslint-plugin-react-hooks` 7 ([oxc.rs/docs/guide/usage/linter/plugins](https://oxc.rs/docs/guide/usage/linter/plugins)), so the JS plugin route through `jsPlugins` is not needed.

### Rules to add

The `jsx-a11y` rules check only intrinsic elements such as `<button>`. They cannot see inside `<Menu.Trigger>` or a Michigo component, which is why axe on rendered output carries most of the accessibility checking. The rules below catch real bugs that `correctness` leaves on the table, and each is off by default:

| Rule | Category | Why |
| --- | --- | --- |
| `react/button-has-type` | restriction | A `<button>` without `type` submits its form |
| `react/no-danger` | restriction | `dangerouslySetInnerHTML` in an Electron renderer is an injection risk |
| `react/no-array-index-key` | perf | An index key breaks row state when the word table re-sorts |
| `react/jsx-no-constructed-context-values` | perf | A new object as a context value re-renders every consumer |
| `react/no-deriving-state-in-effects` | perf | State copied in an effect renders twice and goes stale ([react.dev/learn/you-might-not-need-an-effect](https://react.dev/learn/you-might-not-need-an-effect)) |
| `react/checked-requires-onchange-or-readonly` | pedantic | A `checked` input without `onChange` is frozen |

Left out on purpose: the `react_perf` rules (`jsx-no-new-function-as-prop` and the rest), which flag every inline handler and fight the way React code is written; `react/only-export-components`, which conflicts with route files that export `Route`; and `jsx-a11y/anchor-ambiguous-text`, which cannot read text that comes from `t()`.

## Performance

### Budgets that touch components

`docs/quality-targets.md` sets 100 ms or less for visible feedback on a click or a key, 200 ms for filter, sort or search over 50,000 words, and 60 fps scrolling. Components meet them in three ways:

- A control shows its pending state at once from `useMutation`, as `renderer.md` requires, instead of waiting for the main process.
- Typing in a search field updates the field at once and the table later. `useDeferredValue` lets React render the field first and the expensive list after ([react.dev/reference/react/useDeferredValue](https://react.dev/reference/react/useDeferredValue)).
- Long lists render only the visible rows, through TanStack Virtual in the Data table.

### Measuring

Measure in the built app on the reference machine. The React Profiler in React DevTools shows which components rendered and why, and the Chromium Performance panel shows long tasks and frame times. A budget a PR touches is recorded in the PR, as `docs/quality-targets.md` asks.

## Sources

- [react.dev: React 19 release](https://react.dev/blog/2024/12/05/react-19), [useId](https://react.dev/reference/react/useId), [useDeferredValue](https://react.dev/reference/react/useDeferredValue), [You might not need an Effect](https://react.dev/learn/you-might-not-need-an-effect)
- [base-ui.com: quick start](https://base-ui.com/react/overview/quick-start), [styling](https://base-ui.com/react/handbook/styling), [composition](https://base-ui.com/react/handbook/composition), [animation](https://base-ui.com/react/handbook/animation), [useRender](https://base-ui.com/react/utils/use-render), [accessibility](https://base-ui.com/react/overview/accessibility)
- [tailwindcss.com: theme variables](https://tailwindcss.com/docs/theme), [dark mode](https://tailwindcss.com/docs/dark-mode), [states and data attributes](https://tailwindcss.com/docs/hover-focus-and-other-states)
- [W3C: APG patterns](https://www.w3.org/WAI/ARIA/apg/patterns/), [WCAG 2.2 Focus Not Obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum), [Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)
- [axe-core](https://github.com/dequelabs/axe-core)
- [Testing Library: query priority](https://testing-library.com/docs/queries/about#priority), [user-event](https://testing-library.com/docs/user-event/intro)
- [Vitest: browser mode](https://vitest.dev/guide/browser/)
- [Storybook: migration guide](https://storybook.js.org/docs/releases/migration-guide), [Vitest addon](https://storybook.js.org/docs/writing-tests/integrations/vitest-addon), [accessibility testing](https://storybook.js.org/docs/writing-tests/accessibility-testing)
- [Oxc: linter plugins](https://oxc.rs/docs/guide/usage/linter/plugins), [React Compiler support](https://oxc.rs/blog/2026-08-18-react-compiler-support)
- [@vitejs/plugin-react README](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md)
- [Electron: custom draggable regions](https://www.electronjs.org/docs/latest/tutorial/custom-window-interactions#custom-draggable-regions)
