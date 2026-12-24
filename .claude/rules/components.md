---
paths:
  - 'apps/desktop/src/components/**'
  - 'apps/desktop/.storybook/**'
  - '**/*.stories.tsx'
---

# Components

Components live in `src/components/ui/`, patterns in `src/components/patterns/`. A component that owns its state or data and that several routes share (a dialog, the Word view) goes in `src/components/features/`. A component that one route uses goes in that route's `-components/`. Storybook groups stories by these folders. The inventory, the build order (U1 to U18) and the accepted artboards are in [#133](https://github.com/iuriioapps/michigo/issues/133). The reasons and sources behind this file are in `docs/research/react-components-and-ui-checks.md`.

## Styling

Styling is hand-written, with no shadcn and no `cva`. Behavior (focus, anchoring, keyboard) comes from Base UI, a headless library. See `docs/adr/0008-base-ui-for-behavior-and-tanstack-for-state-and-tables.md`. A variant is a plain lookup object, keyed as the artboard captions it (`variant=primary size=sm`):

```ts
const variants = { default: '…', primary: '…' } as const;
```

`cn()` is a plain join with no `tailwind-merge`, so two rules follow:

- A variant map sets only the utilities that the base string leaves unset.
- `className` from a caller is for layout only (margin, width, grid placement). Padding and color come from the variant.

There is no `asChild`. A component whose look others borrow exports its class string too, as `button.tsx` exports `buttonClasses()`. A router `<Link>` takes that string directly.

### Units

Sizes are in rem, so the whole UI scales from the root font size. The canvas gives sizes in px; convert them with 1rem = 16 px.

- Text sizes are Tailwind's default steps (`text-xs` 12 px, `text-sm` 14 px, `text-base` 16 px, `text-lg` 18 px and up). Body text is `text-sm`. Never write `text-[13px]`: a canvas size between two steps takes the nearer one, the larger on a tie.
- Spacing and widths use Tailwind's rem scale (`w-75` is 300 px) or a rem value (`grid-cols-[4.5rem_1fr]`). Media queries use rem too: `min-[90rem]:`.
- Letter spacing and a measure that follows its own font are in em: `tracking-[-0.01em]`, `max-w-[34em]`.
- px stays only where a size must not scale: strokes and their patterns (borders, outlines, underlines, focus rings), shadows, radii below 4 px, the macOS title bar inset, and a size that JavaScript computes with: the virtualized table rows, and a width threshold compared with a measured width, which `getBoundingClientRect` gives in px. Tailwind's bare numbers for these are px already: `border-2`, `outline-offset-6`, `underline-offset-7`.

### State

- State is never a variant key. Hover, focus, disabled, open and checked come from the element or from Base UI data attributes: `data-popup-open:bg-…`, `data-checked:…`.
- Every focusable element shows `:focus-visible`. Base UI does not draw focus.
- Motion is a CSS transition on `data-starting-style` and `data-ending-style`, never a keyframe animation, and it stops under `prefers-reduced-motion`.
- Durations are `duration-fast` and `duration-normal`. Tailwind reads them from `--transition-duration-*`, not the canvas's `--duration-*`, so the theme maps one to the other. A class Tailwind cannot resolve is dropped without an error.
- Style from the attributes in the part's `*DataAttributes.d.ts`. Checkbox marks the mixed state with `data-indeterminate`.

## Props

- Type props as `ComponentProps<'element'>` plus the component's own keys, and spread the rest onto that element. React 19 passes `ref` as a prop, so no `forwardRef`.
- A component that Base UI renders through `render={<Button />}` must spread every prop it receives, or the trigger loses its ARIA and handlers.
- A primitive passes both the controlled (`open`, `onOpenChange`) and the uncontrolled (`defaultOpen`) form through. A pattern is controlled only: it draws every state from its props, and the feature owns the state.
- Ids that link elements come from `useId`, unless Base UI Field links them.
- An icon-only control has an `aria-label` from the catalog. An icon next to text is `aria-hidden`.
- Keep the control sizes of the canvas. The smallest target is 24 by 24 px, the WCAG 2.2 AA minimum.

## Stories

Every component and pattern has a `*.stories.tsx` beside it, with one story per state on its artboard. Stories are fixtures, so their text stays out of the catalog, as test text does.

- `pnpm storybook` serves them on port 6006. Configuration is in `.storybook/`, and `.storybook/vite.config.ts` leaves out the Electron and router plugins.
- Each story renders in light and dark side by side. A modal story sets `parameters: { themes: 'light' }` or `'dark'`, one story per theme, because two modals cannot be open at once. So does a focus story: a tab reaches only the first copy, so each theme gets its own story (`...Focused.input` for the dark twin), and the play asserts `toHaveFocus()`.
- `pnpm test` runs every story in Chromium (`vitest.storybook.config.ts`) with axe, contrast included. A serious or critical violation fails it. Run `pnpm setup:browsers` once on a new machine, and again after a Playwright update.
- A play brings the story to its state (open, focused, typed) and waits for it with `settled()` from `src/test/settled.ts`, because axe runs after the play and would read a popup mid-fade. It asserts only what reaching the state needs. Behavior is the renderer test's job, so a play does not check it again.
- A story too heavy to test on every run (thousands of rows), kept for scrolling by hand, has `tags: ['!test']`.
- A play function's `userEvent` from `storybook/test` simulates events. It cannot drive browser behavior such as Escape on a native `<dialog>`. Test that in a renderer test, whose `userEvent` is real, or through Base UI, which handles the key itself.
- Stories use CSF 4: `preview.meta()` and `meta.story()`, with `preview` imported from `.storybook/preview`.
- Docgen is off, because server docgen needs the TypeScript compiler API that TypeScript 7 lacks. Leave it off until Storybook reads props with TypeScript 7.

## Tests

Each check lives in the one place that can see it:

| Layer | Checks |
| --- | --- |
| Story | The look of each state, with axe in both themes |
| Renderer test | Behavior: callbacks, keys, focus, what an action changes |
| `screens` row | Every screen and dialog state, for the catalog check and axe in both themes |
| E2E | What needs the real main process (window guards, a second launch, the menu), and the walk of every screen on the built window |

- Query by role and accessible name. Use `getByText` only for text that has no role.
- Renderer tests (`src/**/*.test.tsx`) run in Chromium with the app's CSS (`vitest.renderer.config.ts`). Tests of `electron/` and `shared/` run in Node (`vitest.config.ts`).
- Drive renderer tests with `userEvent` from `vitest/browser`. It sends real input through Chromium, so a test can click only what a person can click. Not `@testing-library/user-event` or `fireEvent`, which only simulate events.
- A renderer test checks behavior: what a click or a key changes, where focus goes after an action. A story shows the look of each state.
- A screen or screen state adds a row to `screens` in `src/test/screens.tsx`. `src/screens.test.tsx` renders each row once and runs the catalog check, then `findAxeViolations` from `src/test/axe.ts` in light and in dark, contrast included.
- An assertion must be able to fail. Check a closing panel through its callback, not its presence, because it stays in the DOM while it fades out. Wait for a change a frame away (a measured width) with `expect.poll` or `waitFor`. Prefer an accessible attribute (`aria-current`, `aria-sort`) or a computed style over a class name or a router attribute.
- A progress run on an interval runs on `vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })` and `vi.advanceTimersByTime` inside `act`, not on real ticks. Reset with `vi.useRealTimers()` in `afterEach`.
- A check that needs the real main process or window (a second instance, a restart, the packaged menu) goes in `apps/desktop/e2e/`. `pnpm test:e2e` builds the app and drives it with Playwright. It runs axe with contrast on the real window, and writes each screen in light and dark to `e2e/captures/`, which CI uploads as the `screen-captures` artifact. `pnpm --filter @michigo/desktop test:visual` compares the packaged app with its baselines. Both take their screens from `e2e/screens.ts`.

## Lint

The renderer lint rules beyond `correctness` are in the `apps/desktop/src/**` override of `.oxlintrc.json`. The `jsx-a11y` rules check only plain elements such as `<button>`. They cannot see into a Base UI part or a Michigo component, so axe on the rendered output is the check that counts.
