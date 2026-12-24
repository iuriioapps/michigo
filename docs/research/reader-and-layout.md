# Reader text, fonts, theme at start and toasts

This note answers seven questions for the reader and the app shell: which Japanese fonts to ship, how Japanese lines break around per-word elements, how to draw the word marks, how a drag or Shift+arrow selection becomes a Compound, when a long Source needs virtualization, how the theme is set before the first paint, and how a Base UI progress toast is announced. It serves #157 (Reader text), #158 and #188 (Reading options), #183 (Make a Compound), #161 (App shell and Theme), #147 and #152 (Toast and Toast region), and #191 (window sizes), and it builds on the decisions in #51, #116 and #133. Facts were checked on 2026-12-03 against Electron 45.5.0, which bundles Chromium 156.0.8078.109.

The spike scripts ran in a local scratch folder, written `<scratch>` below, and are not committed. Each result names its method, so it can be run again.

## Spike setup

The measurements below come from scripts in `<scratch>/reader/spike/` that run in the Electron 45.5.0 binary installed in `apps/desktop`. Each script opens a hidden `BrowserWindow` (1100 by 750, the size `createWindow` uses), loads a local HTML page over `file://` and reads `performance.now()` around the work. The machine is macOS 26.7 on an Intel Core i9 (x86_64), the reference machine. The numbers come from test pages, so each issue measures again in the app.

The text is a public domain novel from Aozora Bunko, kept only in the scratch folder: 2,256 paragraphs, 9,218 Sentences, 318,393 characters and 3,043 distinct characters. A Python script splits it into Lines (paragraphs), Sentences (at 。！？) and approximate tokens (runs of kanji and katakana, hiragana in pairs, punctuation as plain text). This gives 19.7 word tokens and 34.5 characters per Sentence, close to UniDic short units, but it is not the real tokenizer. "Episode" means 400 Lines of one Sentence each (14,293 characters, 1,089 distinct). "Short episode" cuts each of those Lines to 6 tokens (3,896 characters, 603 distinct), which is closer to subtitle cues. Every word token is one element, every Sentence one `span`, every Line one `p`. Medians are of 3 to 5 runs.

## Bundle Noto Serif JP and Noto Sans JP, static weight 400

Ship both Japanese faces from `@fontsource` and stop relying on system fonts for Japanese text: `@fontsource/noto-serif-jp` for Mincho (the default of #116) and `@fontsource/noto-sans-jp` for Gothic, each at weight 400 only. Import only `400.css` of each, not `index.css`. Add another static weight only if the canvas draws Japanese at that weight. This adds about 9.5 MB of woff2 to every build and is the only way the Mincho default looks the same on every OS.

### Sizes from npm

| Package (5.3.1, 2026-10-11)             | woff2 files | Size    | Note                   |
| --------------------------------------- | ----------- | ------- | ---------------------- |
| `@fontsource-variable/noto-serif-jp`    | 124         | 7.47 MB | All weights 200 to 900 |
| `@fontsource-variable/noto-sans-jp`     | 124         | 5.47 MB | All weights 100 to 900 |
| `@fontsource/noto-serif-jp`, weight 400 | 125         | 5.46 MB | 700 adds 5.60 MB       |
| `@fontsource/noto-sans-jp`, weight 400  | 125         | 4.07 MB | 700 adds 4.15 MB       |

Measured with `ls` and `wc -c` on the installed packages. Later correction: of the 125 static files, the CSS names 124. The last one holds the whole Japanese set and is never loaded, so the two static fonts add 6.9 MB to the app and not 9.5 MB. The CSS also names a `.woff` copy of each file, which `apps/desktop/vite.config.ts` drops. The npm tarballs are much larger (84 MB and 100 MB unpacked for the static packages) because they carry every weight in woff and woff2, but Vite copies only the files that the imported CSS names. Of each family's 124 Japanese files, 120 are numbered slices of the Japanese set and 4 are Latin, Latin Extended, Cyrillic and Vietnamese. The fonts are under the SIL Open Font License 1.1 (`metadata.json` and `LICENSE` in the package), which allows bundling. For scale: the local macOS build in `apps/desktop/release` is a 126 MB dmg today.

### Coverage

The `unicode-range` lists of the serif package cover 18,357 code points. Every one of the 3,042 distinct non-ASCII characters of the novel falls inside them (measured by parsing the CSS). So a Source rarely falls back to a system font for a rare kanji.

### System fonts are not the same on every OS

| OS | Gothic | Mincho |
| --- | --- | --- |
| macOS | Hiragino Sans (ヒラギノ角ゴシック) in `/System/Library/Fonts` | Hiragino Mincho ProN (ヒラギノ明朝 ProN) in `/System/Library/Fonts` |
| Windows 11, any display language | Yu Gothic, Yu Gothic UI, MS Gothic | None |
| Windows 11 with the Japanese Supplemental Fonts feature | Meiryo, BIZ UDGothic in addition | Yu Mincho, MS Mincho, BIZ UDMincho |
| Linux | Noto Sans CJK JP if the distro installed it | Noto Serif CJK JP if the distro installed it |

The macOS rows are from this machine (macOS 26.7) and Apple's font lists. The Windows rows are from Microsoft's Windows 11 font list, which puts Yu Mincho and MS Mincho in the "Japanese Supplemental Fonts" Feature on Demand. A learner on an English Windows install who never added the Japanese language would get no Mincho at all, so the default Font of the reader would silently become Gothic. The Linux rows are not verified here.

### Cost of the bundled fonts in the reader

| Case (React 19.3, 400-Line episode)               | Layout | First frame |
| ------------------------------------------------- | ------ | ----------- |
| System Mincho (Hiragino Mincho ProN)              | 43 ms  | 72 ms       |
| Static Noto Serif JP 400, faces not loaded yet    | 109 ms | 217 ms      |
| Variable Noto Serif JP, faces not loaded yet      | 113 ms | 280 ms      |
| Static Noto Serif JP 400, all faces loaded before | 59 ms  | 95 ms       |
| Variable Noto Serif JP, all faces loaded before   | 111 ms | 149 ms      |

Medians of 5 runs, each on a fresh page load in one renderer. "First frame" is from the start of the render to the first `requestAnimationFrame` plus a task. The episode touched 95 of the 124 slice files, and the short episode touched 81. Chromium loads a slice only when the text uses a character in its `unicode-range`, so the first reader open pays for reading and decoding about 80 to 100 small files. Loading all 124 faces of one family with `FontFace.load()` took 138 ms (serif) and 247 ms (sans).

Two findings follow. The variable font costs about twice the layout time of the static one even after its faces are loaded, so the static weight is the better choice for the 300 ms reader budget, as long as the reader uses one weight. And the first open is slower than later ones, so the renderer should load the faces of the chosen Font after the first route paints, for example with `document.fonts.load()` for each face of that family in an idle callback. The fontsource CSS uses `font-display: swap`, so a face that is still loading shows a fallback first.

### Sources for fonts

`npm view` and the installed packages; [Windows 11 font list](https://learn.microsoft.com/en-us/typography/fonts/windows_11_font_list); [Apple: fonts included with macOS Big Sur](https://support.apple.com/HT211240); [CSS Fonts 4: unicode-range](https://www.w3.org/TR/css-fonts-4/#unicode-range-desc).

## Break lines with auto-phrase and strict rules, on inline spans and not buttons

Set this on the element that holds the reader text, which must have `lang="ja"`:

```css
.reader {
  word-break: auto-phrase;
  line-break: strict;
  overflow-wrap: anywhere;
}
```

Render each word as an inline `span` (with `role="button"` and a roving `tabindex`, see the selection section), not as a `<button>`. The canvas lists "Button (word)" as a part of Reader text in #133, and that part must be an inline element.

### What each property does, measured

`word-break: auto-phrase` breaks Japanese at phrase (bunsetsu) boundaries that a BudouX model finds. Chrome shipped it in version 119, it needs `lang="ja"`, and Chrome says the model "may not result in what you intend". In the spike, a 432-character paragraph at 330 px width broke at different points with `auto-phrase` and with `normal`, so it is active in Electron 45.

A phrase longer than the line still breaks: a 34-character katakana run at 200 px width broke inside the run under `auto-phrase`, with no overflow. So `auto-phrase` never makes text overflow.

`line-break: strict` keeps small kana and the long vowel mark off the start of a line. At 200 px, `line-break: normal` started lines with ッ, ン and ー. `strict` moved those breaks one character earlier, with or without `auto-phrase`.

`overflow-wrap: anywhere` is for Latin runs with no break opportunity, such as a URL in a Source. Without it, a 40-character URL overflowed the 200 px box. With it, the URL broke and nothing overflowed.

### Per-word spans do not change the breaks, buttons do

With `auto-phrase`, the same paragraph broke at exactly the same 31 positions as plain text, as one text node, and as Sentence `span`s holding one `span` per token. Inline elements are transparent to line breaking. With one `<button>` per token (reset with `all: unset`), the breaks were identical with `auto-phrase` and with `normal`, and different from plain text. A `<button>` renders as an inline-block even when its `display` is `inline` (the HTML rendering rules for `button`), and an inline-block is one atomic unit in a line. So buttons disable `auto-phrase` and allow a break between any two words. Buttons were also slower: the full novel took 3.9 s of layout with buttons against 2.5 s with spans.

### Sources for line breaking

[Chrome: CSS i18n features, auto-phrase](https://developer.chrome.com/blog/css-i18n-features); [CSS Text 4: word-break and line-break](https://drafts.csswg.org/css-text-4/#word-break-property); [HTML: the button element rendering](https://html.spec.whatwg.org/multipage/rendering.html#button-layout); spike `main.cjs` and `main4.cjs`.

## Draw the marks with text-decoration, with an offset per mark

Draw the three line marks with `text-decoration` and the unknown-word fill with a background. Give each line mark its own `text-underline-offset`, so marks that meet on one word stack instead of overlapping. Turn ink skipping off, so a line stays whole under Latin letters and digits in a word.

```css
.unknown {
  background: var(--mark-unknown);
  border-radius: 3px;
  box-decoration-break: clone;
}
.jlpt {
  text-decoration: underline solid var(--mark-jlpt-n);
  text-decoration-thickness: 2px;
  text-underline-offset: 0.15em;
}
.unrecognized {
  text-decoration: underline dashed var(--mark-unrecognized);
  text-underline-offset: 0.3em;
}
.pattern {
  text-decoration: underline double var(--mark-pattern);
  text-underline-offset: 0.35em;
}
.reader {
  text-decoration-skip-ink: none;
}
```

### How the marks behave, from screenshots

A screenshot in the spike (`<scratch>/reader/marks.png`) shows a 300 px column at 22 px with every mark crossing a line break:

- A double amber underline on a Grammar Pattern wrapper that spans three word spans draws under every fragment, on both lines.
- A dashed underline continues across the break. The dash pattern restarts on each fragment.
- A word with both the unknown fill and the dashed line shows both. With `box-decoration-break: clone`, each fragment of the fill gets its own rounded ends.
- A word inside a Grammar Pattern that also has a JLPT line shows both lines, the JLPT line at 0.15em and the double line at 0.35em under it.

The last point is why the Grammar Pattern mark goes on a wrapper `span` around its words: CSS Text Decoration 4 says an inline box "becomes a decorating box for that decoration, applying the decoration to all its box fragments", and the ancestor's line is drawn at the ancestor's offset, independent of the child's own line.

### Ink skipping and CJK

With `text-decoration-skip-ink: auto` and the line at the baseline, Chromium broke the line around the descenders of "gypsy" but not under kana or kanji (`marks2.png`). That matches the spec, which says a UA "should refrain from" skipping ink "in CJK contexts". With `none`, the line is whole under both. The reader's lines sit below the glyphs anyway, so `none` only matters for Latin letters inside Japanese text, and it keeps a mark visibly one unit.

### Why not box-shadow, background or the Highlight API

An inset `box-shadow` also drew under each fragment in Chromium, but it cannot draw a dashed or double line, and only one shadow per element can carry meaning without stacking rules. A background gradient can draw a line but not a double one, and its position follows the padding box, not the text. The CSS Custom Highlight API would need no extra elements, but `::highlight()` accepts only `color`, `background-color`, `text-decoration` and its longhands and a few others. `text-underline-offset` is not a longhand of `text-decoration`, so two highlights on one word would draw their lines at the same place. The words need elements for clicks and focus in any case.

`text-underline-position: under` places the line below the em box, which CSS Text Decoration 4 suggests for Han text. It was not tried in the spike, because explicit offsets already clear the glyphs. The colors still need 3:1 against each reader background (WCAG 1.4.11, see `docs/research/reader-colors.md`).

### Sources for marks

[CSS Text Decoration 4](https://drafts.csswg.org/css-text-decor-4/); [MDN: box-decoration-break](https://developer.mozilla.org/en-US/docs/Web/CSS/box-decoration-break); Modern Web Guidance `highlight-text-ranges`; spike `main.cjs` and `main3.cjs`.

## Keep the Compound selection in app state, with the native selection as input and for copy

The selected run is app state: a pair of token indexes (anchor and focus) inside one Line, which the Reader text pattern already takes as "the selected range" (#133). The native `Selection` is only the pointer input for a drag and the output for copy. The app snaps it to whole tokens and checks the phrase rule.

### What the native selection does over word elements

The spike dragged with the Chrome DevTools Protocol (`Input.dispatchMouseEvent`) from the middle of token 3 to the middle of token 8 of one Line:

| Words as | After the drag | After Shift+Right |
| --- | --- | --- |
| `span` | A `Range` with 7 characters, starting and ending inside word spans, cut in the middle of a token | One more character |
| `<button>` | No selection (`type` is `None`) | No selection |

So a drag over `<button>` words selects nothing, which is a second reason for spans. Over spans, the native selection works but has character granularity: it starts and ends inside words, and Shift+arrow moves one character, not one word as the reader keys of #51 and #188 ask.

### The flow

- Drag: on `pointerup` (or a debounced `selectionchange`), take `getSelection().getRangeAt(0)`, find the word element that holds each end with `closest('[data-token]')`, and set the token range to whole words. Then call `getSelection().setBaseAndExtent()` on the first and last word, so the painted selection matches the token range.
- Shift-click: extend from the focused word to the clicked word in app state, then mirror it to the native selection the same way.
- Shift+Left and Shift+Right: handled by the `useShortcut` hook while the reader text has focus. Call `preventDefault()` so Chromium does not move the native selection by one character, move the focus index by one word, and mirror the result.
- Copy: because the native selection always mirrors the token range, ⌘C copies the selected Japanese text with no extra code.
- Phrase rule: "inside one phrase, never across a space" (#67, #183) is checked on the token range, with the phrase id that the storage worker sends with each token. A range that crosses a boundary keeps its selection but shows "Make a Compound" disabled with the reason. The `auto-phrase` line breaks use BudouX phrases, which are a different thing, so the reader never uses them for this rule.

### Keyboard semantics for the words

Every word is a `span` with `role="button"` and a roving `tabindex` (0 on the focused word, -1 on the others), so the reader text is one Tab stop and the arrow keys move the focus (#188). A `span` with `role="button"` keeps inline layout, so it keeps the line breaks and the drag selection measured above. Enter opens the Word detail, as a native button would. Base UI has no part for this, so this is the one place where reader keyboard behavior is hand-written, inside the `useShortcut` hook that ADR 0008 allows.

### Sources for selection

[Selection API: setBaseAndExtent](https://w3c.github.io/selection-api/#dom-selection-setbaseandextent); [WAI-ARIA APG: roving tabindex](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/#kbd_roving_tabindex); spike `main.cjs`.

## Start with content-visibility per Line, and virtualize only past about 100,000 elements

Put `content-visibility: auto` with `contain-intrinsic-size` on each Line element from the start. Do not add a virtualizer in #157. An episode is far inside the budget, and a whole novel came close to it only because of the React commit, not because of layout.

```css
.reader-line {
  content-visibility: auto;
  contain-intrinsic-size: auto none auto 3lh;
}
```

### Elements per Line and per Sentence

Each word is one element, each Sentence one, each Line one, so the count is about word tokens plus Sentences plus Lines. Measured on the spike text:

| Shape                                              | Elements per Line | Elements in total |
| -------------------------------------------------- | ----------------- | ----------------- |
| Short episode (400 subtitle-like Lines)            | 7.8               | 3,116             |
| Episode (400 Lines of one Sentence)                | 23                | 9,212             |
| Novel paragraphs (2,256 Lines, 4.1 Sentences each) | 85                | 192,625           |

A Sentence has about 20 word elements plus its own `span` (19.7 word tokens per Sentence). Real UniDic tokens may differ, so #157 counts again with the tokenizer. Lighthouse warns above about 800 and errors above about 1,400 elements in `body`. Those thresholds are for web pages on load and an episode passes them after about 60 Lines, so the 300 ms budget of `docs/quality-targets.md` is the real limit, not the element count.

### Measured render times

| Case | Without content-visibility | With content-visibility |
| --- | --- | --- |
| DOM only, novel, 200 Lines (37,049 elements) | 788 ms | 126 ms |
| DOM only, novel, 1,000 Lines (136,551 elements) | 2,557 ms | 221 ms |
| DOM only, whole novel (192,625 elements) | 4,097 ms | 277 ms |
| React, novel, 200 Lines | 242 ms | 86 ms |
| React, novel, 1,000 Lines | not run | 272 ms (224 ms commit) |
| React, whole novel | 1,418 ms | 320 ms (263 ms commit) |
| React, episode, 400 Lines | 71 ms (system font) | not needed |

"DOM only" builds the elements with `createElement` and used the bundled variable serif font, which is why it is slower than React with the system font. With `content-visibility`, layout dropped to 1 to 12 ms in every case, and what remains is creating the elements: the React commit grows with the element count, about 1.4 ms per 1,000 elements on this machine.

### Threshold

A Source with up to about 100,000 elements (about 60,000 word tokens, a long novel chapter or several thousand subtitle Lines) renders on this machine in about 270 ms with `content-visibility`. #168, which opens a real Source, measures it with real tokenizer output and sets the line. Above it, render the Lines with TanStack Virtual, which ADR 0008 already brings for the word table and which measures rows of different heights. Opening at a given Sentence (#47) then scrolls to an index instead of to an element.

Below the threshold, the reader renders the leading blocks up to about 1,000 tokens first, then the rest as a transition (`useDeferredValue` with an initial value). The transition yields to input, so a key or click during the render gets its answer. On the production Storybook build of the 400 Line story (4,300 words, one theme, median of 7 runs), the longest task dropped from 135 ms to 74 ms, and the first words painted 287 ms after navigation instead of 356 ms. In the development build of the renderer test, the first frame dropped from 526 ms to 72 ms. Virtualization still waits for the threshold, because it removes off-screen Lines from the DOM: screen readers, a long copied range and find in page would miss them.

### Caveats from the guidance

The Modern Web Guidance `defer-rendering-heavy-content` guide says to pair `content-visibility: auto` with `contain-intrinsic-size`, or "the browser [collapses] the element to a 0px height when off-screen". The `auto` keyword remembers the real height once a Line has rendered. The guide also asks to check keyboard reachability across Lines that are off screen, because some assistive technology setups skip such content. The reader's roving focus moves by Line and calls `scrollIntoView` (or `focus()`), which renders the target Line first. An estimate closer to each Line's real height (from its character count) reduces scrollbar jumps; the spike used a fixed `3lh`.

### Sources for virtualization

Modern Web Guidance `defer-rendering-heavy-content`; [Lighthouse: avoid an excessive DOM size](https://developer.chrome.com/docs/lighthouse/performance/dom-size); [CSS Containment 2: content-visibility](https://drafts.csswg.org/css-contain-2/#content-visibility); spike `main.cjs` and `main2.cjs`.

## Set the theme in main with nativeTheme.themeSource before the window shows

Read the saved Theme (Light, Dark or System) in main before the window shows, and set `nativeTheme.themeSource` to `light`, `dark` or `system`. Write the dark tokens under `@media (prefers-color-scheme: dark)` (or with `light-dark()`), not under `[data-theme="dark"]`. The renderer then needs no script before React, and the first frame already has the right colors.

```ts
nativeTheme.themeSource = savedTheme; // 'light' | 'dark' | 'system'
const window = new BrowserWindow({
  show: false,
  backgroundColor: nativeTheme.shouldUseDarkColors ? DARK_BG : LIGHT_BG
});
```

### Why not a script in the page

The usual web fix is an inline script in `<head>` that sets `data-theme` before the body renders. `index.html` has `script-src 'self'`, which blocks inline scripts, and the dev CSP plugin loosens it only under `vite dev`. An external script in `<head>` is allowed, but it has no synchronous source of the saved value: the setting lives in `michigo.db` behind the storage worker (ADR 0002). `ipcRenderer.sendSync` would block the renderer until main answers, which the Electron docs call a last resort, and the preload's only job is the oRPC port. So the value has to reach the page through Chromium itself.

### What themeSource does, measured

The Electron docs say that setting `themeSource` to `dark` makes "the `prefers-color-scheme` CSS query ... match `dark` mode", and that `shouldUseDarkColors` follows it. In the spike, with `themeSource = 'dark'` set before `loadFile`, the first evaluation of `matchMedia('(prefers-color-scheme: dark)')` was `true` and `body` already had the dark background. With `light`, it was `false`. Changing `themeSource` on a loaded page fired the `change` event in the page 14 ms later. So the Theme setting in Settings, General can apply at once through one IPC call that sets `themeSource`, and the System choice follows the OS with no listener in the renderer.

### Rules that go with it

- Put `<meta name="color-scheme" content="light dark">` in `index.html` and `color-scheme: light dark` on `:root`. The Modern Web Guidance `dark-mode` guide says this themes the scrollbars and the canvas color before the CSS loads.
- Keep `show: false` and show on `ready-to-show`, as `createWindow` already does, and set `backgroundColor` from `nativeTheme.shouldUseDarkColors`. Then no frame is ever white in the dark theme.
- Tailwind's default `dark:` variant already follows `prefers-color-scheme`, so the custom `data-theme` variant that `react-components-and-ui-checks.md` proposes is not needed.
- The reader's Colors choice (#116) can use the same mechanism on one element: a fixed scheme (Sepia, Cream, Dark, High contrast) sets `color-scheme: light` or `dark` on the reader element, and the mark tokens written with `light-dark()` pick the matching mark set. Custom sets `color-scheme` from the brightness of its background.

### Startup order

`themeSource` must be set before the first paint, so main needs the saved Theme early. When the storage worker exists, main asks it for the setting and creates the window after the answer, or creates the window hidden and shows it only after both `ready-to-show` and the answer. The second way does not delay loading, but if the theme changes after `ready-to-show`, Chromium repaints once before `show()`. The app takes the first way and waits at most 300 ms. On the reference machine the answer comes about 80 ms after the app starts, and the start stays at 1.0 s of the 2 s budget.

### Sources for the theme

[Electron: nativeTheme](https://www.electronjs.org/docs/latest/api/native-theme); [Electron: ipcRenderer.sendSync](https://www.electronjs.org/docs/latest/api/ipc-renderer#ipcrenderersendsyncchannel-args); [Electron: BrowserWindow backgroundColor and ready-to-show](https://www.electronjs.org/docs/latest/api/browser-window#showing-the-window-gracefully); Modern Web Guidance `dark-mode`; `apps/desktop/index.html`; spike `main.cjs`.

## Keep the progress toast's text fixed, so it is announced once

Show a progress toast with `priority: 'low'` (the default), a title and description that do not change while it runs, and the progress in a Base UI Progress bar fed from the toast's `data`. Change the description once, at the end ("Recount done"), and that change is the one more announcement. Never put the step count ("12 of 300") into the title or description.

```ts
const id = toastManager.add({ type: 'loading', title: t('recount.title'), data: { value: 0 } });
toastManager.update(id, { data: { value: 40 } }); // no announcement
toastManager.update(id, { type: 'success', description: t('recount.done'), timeout: 5000 }); // announced once
```

### What Base UI 1.9.0 renders

From the published source of `@base-ui/react` 1.9.0 (2026-10-09, the newest release on this date):

| Part | Attributes |
| --- | --- |
| `Toast.Viewport` | `role="region"`, `aria-live="polite"`, `aria-atomic="false"`, `aria-relevant="additions text"`, `aria-label="Notifications"`, `tabIndex={-1}` |
| `Toast.Root` | `role="dialog"` (`alertdialog` for `priority: 'high'`), `aria-modal="false"`, `aria-labelledby` the title, `aria-describedby` the description, `tabIndex={0}` |
| High priority copy | While the viewport has no focus, a visually hidden `div` with `role="alert"` and `aria-atomic="true"` per high priority toast, holding its title and description |
| `Toast.Title`, `Toast.Description` | `h2` and `p`, rendered only when they have content |

The docs add: `low` is "announced politely", `high` "urgently", and screen readers "do not announce any extra content rendered inside `<Toast.Root>`" for high priority toasts. F6 moves focus into the viewport. `add` with an existing id, or `update`, changes the toast in place, and `updateKey` increments on each update, which the docs describe for replaying animations only.

### What an update announces

The live region is the viewport, with `aria-relevant="additions text"` and `aria-atomic="false"`. A new toast is an addition, so its text is announced once. An update that changes the text of the title or description is a text change inside the region, so a screen reader announces the changed text again, at polite priority. An update that changes only `data` (or the `aria-valuenow` of a Progress bar) changes no text node, and attribute changes are outside `"additions text"`, so nothing is announced. For a high priority toast, the hidden `role="alert"` copy re-renders its title and description on each update, so every text change is announced assertively. That is why a progress toast stays low priority.

`type: 'loading'` matters too: the store starts no auto-dismiss timer for a `loading` toast (`store.mjs`, the `shouldHaveTimer` check), so the toast stays until the work ends. Setting `type: 'success'` and a `timeout` at the end starts the timer.

### What the app adds

- Pass `aria-label` from the catalog to `Toast.Viewport`. Its default is the English string "Notifications", which ADR 0009 does not allow.
- Render a Progress bar inside `Toast.Root` from `toast.data`, with `aria-valuetext` from the catalog if the visible count matters. The count is then available when the learner moves focus to the toast with F6, but it is not read on every step.
- Each step of a long action stays visible on screen (the CLAUDE.md rule for actions over 1 s) without being spoken.

### Sources for toasts

`@base-ui/react` 1.9.0: `toast/viewport/ToastViewport.mjs`, `toast/root/ToastRoot.mjs`, `toast/store.mjs`, `toast/useToastManager.d.ts`; [Base UI: Toast](https://base-ui.com/react/components/toast); [WAI-ARIA 1.2: aria-relevant](https://www.w3.org/TR/wai-aria-1.2/#aria-relevant).

## Sources

| Source | What it settles |
| --- | --- |
| `npm view` and installed `@fontsource` packages 5.3.1 | File counts, sizes, license and `unicode-range` coverage of Noto Sans JP and Noto Serif JP |
| [Windows 11 font list](https://learn.microsoft.com/en-us/typography/fonts/windows_11_font_list) | Yu Mincho and MS Mincho are only in the Japanese Supplemental Fonts feature |
| [Apple: fonts included with macOS](https://support.apple.com/HT211240) and `/System/Library/Fonts` | Hiragino Sans and Hiragino Mincho ProN ship with macOS |
| [Chrome: CSS i18n features](https://developer.chrome.com/blog/css-i18n-features) | `auto-phrase` since Chrome 119, Japanese only, needs `lang="ja"`, ML based |
| [CSS Text 4](https://drafts.csswg.org/css-text-4/) | `word-break`, `line-break` and `overflow-wrap` values |
| [HTML rendering: button layout](https://html.spec.whatwg.org/multipage/rendering.html#button-layout) | A button lays out as an inline-block |
| [CSS Text Decoration 4](https://drafts.csswg.org/css-text-decor-4/) | Decorating boxes over fragments, no ink skipping in CJK, `under` for Han |
| Modern Web Guidance `defer-rendering-heavy-content`, `highlight-text-ranges`, `dark-mode` | `contain-intrinsic-size` with `content-visibility`, `::highlight()` properties, `color-scheme` meta |
| [Lighthouse: DOM size](https://developer.chrome.com/docs/lighthouse/performance/dom-size) | The 800 and 1,400 element thresholds |
| [Electron: nativeTheme](https://www.electronjs.org/docs/latest/api/native-theme) | `themeSource` drives `prefers-color-scheme` in renderers |
| [Electron: ipcRenderer](https://www.electronjs.org/docs/latest/api/ipc-renderer) | `sendSync` blocks the renderer |
| `@base-ui/react` 1.9.0 source and [Base UI Toast docs](https://base-ui.com/react/components/toast) | The ARIA roles, the live region and update behavior of Toast |
| Spike scripts in `<scratch>/reader/spike/` (`main.cjs` to `main5.cjs`) | Every number marked as measured |

## Open points

### Windows and Linux rendering

Nothing here ran on Windows or Linux. #191 (window sizes) or the first issue that opens the reader on those builds checks that the bundled faces render, that `auto-phrase` and the marks look as on macOS, and which Noto CJK packages common distros install.

### Timings on the reference machine

All timings come from an Intel Core i9 Mac, the reference machine. #157 measured the Reader text story with fixture data. #168, which opens a real Source, measures with the real tokenizer output and sets the virtualization threshold. #161 measures the first reader open with font warming.

### Font weights and ADR 0008

The owner decided on 2026-12-22 to ship both fonts in the static weight 400, and ADR 0008 says so. If the canvas draws Japanese in bold anywhere, that weight is added per family (about 4 to 5.6 MB each).

### Memory of loaded faces

The resident memory of 124 decoded font faces per family was not measured reliably in the spike. #161 checks it against the 1 GB budget.

### Screen reader behavior

The announcement analysis reads the ARIA attributes and the spec. No screen reader ran. Some screen readers coalesce or drop rapid polite updates. #147 checks the progress toast once with VoiceOver, and a learner's report on NVDA or JAWS is a normal bug (`docs/quality-targets.md`).

### Verbosity of word buttons

A `span` with `role="button"` per word makes a screen reader announce "button" for each word in browse mode. Whether the reader text needs a different pattern (for example, role and name only on the focused word) is for #157 to try with VoiceOver.

### Theme read at startup

Measured in #161: about 80 ms from the start of the app, and no slower start.
