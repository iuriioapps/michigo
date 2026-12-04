# Keyboard shortcuts, drag and drop, and files from the OS

This doc answers how Michigo matches keyboard shortcuts without a hotkeys library, how the reader's ⌘ + and ⌘ − live next to the View menu's page zoom, how rows are dragged in a virtualized table with Pragmatic drag and drop, how a file or folder dropped from the OS reaches the main process as a validated path, what the "one import action" of #97 becomes where the OS dialog cannot pick files and folders together, and how the window size classes are built. It serves #150, #155, #171, #174, #176, #181, #183, #185, #188 and #190, and the decisions #51, #52, #97, #116 and #133 (ADR 0008). Checked on 2026-12-03 against Electron 45.5.0 (Chromium 156), React 19.3.1 and the npm registry.

The spike scripts ran in a local scratch folder, written `<scratch>` below, and are not committed. Each result names its method, so it can be run again.

## A small matcher keyed on event.key, with event.code as the fallback

### Recommendation

Write one pure `matches(event, shortcut)` function and one `useShortcut` hook that adds a `keydown` listener on `document` for the global keys (⌘ K, ⌘ \ and, inside the reader route, ⌘ + and ⌘ −). The single-letter reader keys and the arrow keys do not need the hook: they go in the `onKeyDown` of the reader text element, which gives "only while the reader text has the focus" for free. Esc also stays out of the hook, because the Word detail is a Base UI Dialog with `modal={false}` (#133), and Base UI closes its popups on Esc and returns focus.

The rules of the matcher:

- Use `event.key` when it is one printable ASCII character, lowercased. Otherwise use the US meaning of `event.code` (`KeyK` is `k`, `IntlYen` is `\`). A Dvorak user then presses the key labeled K, and a Russian or kana layout still reaches K by position.
- Return early when `event.isComposing` is true or `event.keyCode` is 229 (IME).
- Ignore `event.repeat` unless the shortcut allows it. Allow it only for the arrow keys and Shift with an arrow. K, L, Q, P, U, N, J and ⌘ ± write a value or start an action, and a held key must not fire them again.
- The command key is `metaKey` on macOS and `ctrlKey` elsewhere. The other one and Alt must be up, which also keeps AltGr (Ctrl plus Alt on Windows) from matching.
- Shift must match exactly for a key without the command key (P and Shift P are different keys). With the command key, Shift is ignored, so ⌘ = and ⌘ ⇧ = both mean ⌘ +.
- Single-letter keys check that the target is not an input, a textarea, a select or contenteditable. A Base UI Popover renders in a portal, but React bubbles its key events through the React tree, so a key typed in a popover field inside the reader still reaches the reader's `onKeyDown`.
- Detect macOS with `navigator.userAgentData.platform === 'macOS'`. TypeScript's DOM types lack `userAgentData`, so declare that one field.

```ts
const usKey: Record<string, string> = { Backslash: '\\', IntlYen: '\\', Equal: '=', Minus: '-' };
function keyOf(e: KeyboardEvent): string {
  if (/^[\x21-\x7e]$/.test(e.key)) return e.key.toLowerCase();
  return /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : (usKey[e.code] ?? e.key);
}

export function matches(e: KeyboardEvent, s: Shortcut, isMac: boolean): boolean {
  if (e.isComposing || e.keyCode === 229) return false;
  if (e.repeat && !s.repeat) return false;
  const mod = isMac ? e.metaKey : e.ctrlKey;
  const other = isMac ? e.ctrlKey : e.metaKey;
  if (mod !== Boolean(s.mod) || other || e.altKey) return false;
  if (!s.mod && e.shiftKey !== Boolean(s.shift)) return false;
  return keyOf(e) === s.key;
}
```

Text size bigger is `{ key: '=', mod: true }` or `{ key: '+', mod: true }`, smaller is `{ key: '-', mod: true }`. Named keys keep their `event.key` name (`ArrowDown`, `Enter`).

### Evidence

Measured in Electron 45.5.0 on macOS: a small app logged the page's `keydown` while `osascript` sent real key presses through System Events (method in "Menu accelerators fire only for keys the page did not handle"). The results:

| Pressed (US layout) | event.key | event.code | shiftKey | metaKey |
| ------------------- | --------- | ---------- | -------- | ------- |
| ⌘ =                 | `=`       | `Equal`    | false    | true    |
| ⌘ ⇧ =               | `=`       | `Equal`    | true     | true    |
| ⌘ −                 | `-`       | `Minus`    | false    | true    |
| ⌘ K                 | `k`       | `KeyK`     | false    | true    |
| Shift P (synthetic) | `P`       | `KeyP`     | true     | false   |

So on macOS with ⌘ held, Chromium reports the unshifted character: ⌘ + arrives as `=` with Shift. On Windows, Ctrl Shift = arrives as `+` (not measured here), so the matcher accepts both. In the same app, `navigator.userAgentData.platform` was `"macOS"` and `navigator.platform` was `"MacIntel"`.

The sketch above passes 18 assertions in `<scratch>/input/keys/shortcut.test.ts` (run with `node`), covering US, Russian (`key` `л`, `code` `KeyK`), Dvorak, IME (`isComposing` and keyCode 229), repeat, ⌘ = with and without Shift, Ctrl on Windows, Ctrl on macOS (no match), AltGr (no match) and the JIS ¥ key as ⌘ \.

The code spec defines `code` as "based only on the key's physical location", so it does not change with the layout, while `key` does. It names `IntlYen` after the ¥ key of the Japanese layout. On a JIS keyboard the key with code `Backslash` is the `]` key, so the matcher never maps `Backslash` when `key` is ASCII. MDN advises `if (event.isComposing || event.keyCode === 229) return;`, because `compositionstart` may fire after the first `keydown` of a composition, and only keyCode 229 marks that event. React documents that events from portals "propagate according to the React tree rather than the DOM tree".

## Menu accelerators fire only for keys the page did not handle

### Recommendation

Keep the View menu's `resetZoom`, `zoomIn` and `zoomOut` roles for page zoom. The reader route mounts `useShortcut` for ⌘ + and ⌘ −, changes the saved Text size (#116) and calls `event.preventDefault()`. That stops the menu's page zoom for that key press. Outside the reader, the same keys zoom the page. A click on "Zoom In" in the menu still zooms the page everywhere, which matches its label. No change to `main.ts`, no new procedure and no `before-input-event` listener.

The screenshot baselines of `docs/quality-targets.md` set 125, 150 and 200% as page zoom from the screenshot script, not with keys (`release-and-workflows.md` has the method). Each `zoomIn` adds 0.5 to the zoom level (factor 1.2 to the power of the level), so the menu cannot reach those exact values anyway.

A key must belong to either the menu or the page. ⌘ K and ⌘ \ have no menu item, so the page owns them. If a later menu item gets an accelerator that the page also handles, the page wins whenever it calls `preventDefault()`.

If a menu item ever has to reach the renderer, use an oRPC event iterator fed from an `EventPublisher`, like `app.errors` in `electron/rpc/app.ts`, as `.claude/rules/ipc.md` says. Nothing in v1 needs one.

### Evidence

Measured in Electron 45.5.0 on macOS with a sandboxed window, a menu with the three zoom roles and a "Probe" item on `CommandOrControl+K`. Real key presses came from `osascript` (System Events `key code`), with timestamps from `Date.now()` in main and `performance.timeOrigin + performance.now()` in the page:

| Key   | Page did nothing                             | Page called preventDefault() |
| ----- | -------------------------------------------- | ---------------------------- |
| ⌘ =   | page keydown first, then zoom level 0.5 to 1 | page keydown, zoom unchanged |
| ⌘ K   | page keydown at t, menu click at t + 3 ms    | page keydown, no menu click  |
| ⌘ ⇧ = | page keydown, zoom level 1 to 1.5            | page keydown, zoom unchanged |
| ⌘ −   | page keydown, zoom level 1.5 to 1            | page keydown, zoom unchanged |

So on macOS the page sees the key first, and `zoomIn` (accelerator `CommandOrControl+Plus`) fires for ⌘ = too. `webContents.sendInputEvent()` reaches the page and `before-input-event`, but never the menu, because the menu path needs the native `NSEvent`. Tests of menu behavior therefore need real key presses.

The Electron source agrees and covers Windows and Linux. `WebContents::HandleKeyboardEvent` receives the keys that the page did not handle and passes them to the platform handler. On macOS, `PlatformHandleKeyboardEvent` sends the event to `[NSApp mainMenu]`. On Windows and Linux, `NativeWindowViews::HandleKeyboardEvent` calls `UnhandledKeyboardEventHandler::HandleKeyboardEvent` with the focus manager, which runs the accelerators. Electron hosts the page in a `views::WebView`, whose `SkipDefaultKeyEventProcessing` says "We'll first give the page a chance to process the key events. If it does not process them, they'll be returned to us and we'll treat them as accelerators then."

`before-input-event` runs in main before the page gets the key, and `preventDefault()` there blocks "the page keydown/keyup events and the menu shortcuts" (Electron docs). It is the wrong tool here: it runs main-process JavaScript on every key press, against the "Threads and I/O" rule that main only validates and passes work on, and main does not know which route is open or which element has the focus.

Measured as a side effect: Chromium keeps the page zoom per origin across restarts. A relaunch of the test app started at the zoom level of the run before.

## Pragmatic drag and drop works with virtual rows, and the menu is the keyboard path

### Recommendation

Use `@atlaskit/pragmatic-drag-and-drop` 4.0.0, `-auto-scroll` 3.2.1, `-hitbox` 3.0.0 and `-live-region` 2.1.0. Leave out `-react-accessibility` 3.2.6: it depends on `@emotion/react`, `@atlaskit/tokens`, `@atlaskit/icon` and `@atlaskit/primitives`, a second styling system that ADR 0008 rules out. The same holds for `-react-drop-indicator` (`@compiled/react`) and `-flourish` (`@atlaskit/motion`).

How a virtualized table uses it:

- Each row registers `draggable` and `dropTargetForElements` in an effect, joined with `combine`, and cleans up on unmount. The row's index goes into `getInitialData` and `getData`.
- One `monitorForElements` at the table level handles `onDrop` and owns the "dragging" state (the dragged id). A row may unmount and mount again during the drag, so state inside the row is lost.
- `autoScrollForElements({ element })` goes on the virtualizer's scroll box, the same element TanStack Virtual reads with `getScrollElement`.
- Source rows use `attachInstruction` from `-hitbox/list-item` with `reorder-before` and `reorder-after`. A group row adds `combine` ("move into this group", Q9 of #52). Settings lists can use `attachClosestEdge`.
- A group row also registers `dropTargetForExternal` with `canDrop: containsFiles` for files from the OS (Q33 of #52). `getFiles({ source })` from `@atlaskit/pragmatic-drag-and-drop/utils/get-files` gives the `File` objects, and the preload turns them into paths (next section).
- After every drop and every menu move, call `announce()` from `-live-region` with the item and its new position, as Atlassian's accessibility guidelines ask.

The WCAG 2.5.7 alternative is the row menu that ADR 0008 and #133 already decide: "Move to" in the Sources table, "Move up" and "Move down" in Settings. Atlassian's guidelines say the same: a button on the draggable item opens a menu of outcomes, focus returns to that trigger, and arrow-key dragging is not recommended. In a virtual list a "Move up" can scroll the row out of view, so the handler calls `scrollToIndex` for the new index before it gives focus back to the row's menu button.

### Evidence

Spike in `<scratch>/input/pdnd`: React 19.3.1, TanStack Virtual 3.14.31 (3.14.32 is less than a day old), Vite 8.4.0, Vitest 5.1.2 in browser mode with `@vitest/browser-playwright` 5.1.2, Playwright 1.65.2 and headless Chromium. A list of 1,000 rows of 40 px in a 400 px scroll box, overscan 2. Two tests, both passing five runs in a row (about 5 s for the file):

| Test | How | Result |
| --- | --- | --- |
| Reorder | `userEvent.dragAndDrop(row0, row3, { targetPosition })` from `vitest/browser` | Order became 1, 2, 3, 0, 4; the live region read "Moved item-0 to position 4" |
| Auto-scroll and unmount | A browser command that holds the mouse near the bottom edge of the scroll box for 1.5 s, then drops on a row in view | The box scrolled 2,443 px, row 0 had unmounted, and `onDrop` still fired with the drop on item 65, a row that mounted during the drag |

So a native drag survives the unmount of its source row, and rows that mount during the drag become drop targets. The element adapter's source says the same: "During a drag operation, a draggable can be: remounted with different functions, removed completely", so it looks up the latest registry entry for each event.

`announce()` writes into one visually hidden `role="status"` element on `document.body`, after a delay of 1,000 ms (`announceDelay`). A test that checks the text must wait longer than Vitest's default 1 s poll timeout. The first runs failed for exactly that reason.

### How to test a drag

- Use Vitest browser mode, not a Storybook play function and not happy-dom. Pragmatic listens to the browser's own `dragstart`, `dragover` and `drop`, and a play function's `userEvent` from `storybook/test` only simulates events.
- A plain reorder needs only `userEvent.dragAndDrop` from `vitest/browser`. Playwright drives it with real mouse events, and Chromium runs a real native drag.
- Auto-scroll needs a custom command in `test.browser.commands`. It gets the Playwright `page` and the test `iframe`, moves the mouse with `page.mouse`, and keeps moving by one pixel every 30 ms, because Chromium sends `dragover` only when the mouse moves under Playwright.

```ts
const dragHold: BrowserCommand<[string, string, number]> = async (
  { page, iframe },
  from,
  to,
  ms
) => {
  const a = (await iframe.locator(from).boundingBox())!;
  const b = (await iframe.locator(to).boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  for (let i = 0, end = Date.now() + ms; Date.now() < end; i++) {
    await page.mouse.move(b.x + b.width / 2 + (i % 2), b.y + b.height - 5);
    await page.waitForTimeout(30);
  }
};
```

## A dropped file or folder reaches main as a path through one preload function

### Recommendation

The preload exposes one function with `contextBridge`, as ADR 0008 and #133 decide:

```ts
contextBridge.exposeInMainWorld('michigo', {
  getPathForFile: (file: File) => webUtils.getPathForFile(file)
});
```

The page turns each dropped `File` into a path and calls one procedure, the same one that the file picker feeds: `sources.planImport` with `{ projectId, groupId?, paths }`. The input schema lives in `@michigo/core/schemas`: `paths` is an array of 1 to 2,000 strings of 1 to 4,096 characters. A path of `""` means the item is not a file on disk and is dropped in the page.

`.claude/rules/ipc.md` says the preload has "no `contextBridge` API". That rule needs one stated exception for this function, because ADR 0008 already decided it. The function grants nothing: it only reads the path of a `File` that the page already holds.

Main then treats every path as untrusted. The checks run where the batch plan walks the files (#174), off the main thread, and a bad item gets a skip reason instead of failing the batch:

- The path is absolute, and `path.normalize(p) === p`.
- On Windows, a UNC path (`\\server\share`) is refused. Calling `lstat` on it would make Windows connect to that server, and the page chose the name.
- `fs.lstat`, not `fs.stat`, decides the kind: a regular file or a directory. A symbolic link is skipped with a reason, at the top level as well as inside a folder, as #97 says ("Symlinks in a folder are not followed"). Nothing else (a socket, a device) is read.
- Only the walk decides what is a candidate (extension, hidden files, `__MACOSX`), so a dropped folder and a dropped file go through the same rules.

There is a residual risk. A compromised page can send any path string, and main cannot prove that the learner dropped it. The extension rules and limits of #97 narrow what main reads, but a `.txt` anywhere on disk is a candidate. The stronger design is a grant: the preload also listens to `drop` itself (measured below) and tells main which paths the learner really dropped, and `planImport` refuses any other path. That needs a second IPC message outside the oRPC contract, so it is an ADR change. Recommended only if the owner wants that boundary in v1.

### Evidence

Measured in Electron 45.5.0 with `sandbox: true` and `contextIsolation: true`. Main dropped a file, a folder and a symbolic link to that folder onto the page with the DevTools protocol (`Input.dispatchDragEvent` with `data.files`, which Chromium handles as a drop from the OS):

| Item | getPathForFile | File.size | DataTransferItem.webkitGetAsEntry().isDirectory |
| --- | --- | --- | --- |
| `a.srt` | the absolute path | 2 | false |
| `folder` | the absolute path of the folder | 96 | true |
| `link-to-folder` | the path of the link, not resolved | 96 | true |
| `new Blob(['x'])` | `""` |  |  |
| `new File(['x'], 'x.txt')` | `""` |  |  |

So `getPathForFile` returns a path for a dropped folder, and it does not resolve symbolic links, which is why main must use `lstat`. Three ways to reach `webUtils` all returned the same paths: a `contextBridge` function called from the page, the page posting the `File` objects to its own window for the preload's `message` listener, and a `drop` listener inside the preload's isolated world. The source of `GetPathForFile` throws a `TypeError` only when the value is not a Blob, and returns `blob.Path()` otherwise, which is empty for a Blob made in JavaScript. The Electron docs say: "In the case where the File object passed in was constructed in JS and is not backed by a file on disk an empty string is returned."

The same `Input.dispatchDragEvent` call is how an end-to-end test of #171 and #176 can drop real files onto the packaged app.

## The mixed picker is macOS only, so Windows and Linux get two menu items

### Recommendation

The one import action of #97 stays one button. What it opens depends on the platform:

| Platform | The button opens | Dialog properties |
| --- | --- | --- |
| macOS | One dialog for files, folders and zips | `openFile`, `openDirectory`, `multiSelections` |
| Windows | A menu: "Choose files…" and "Choose folders…" | `openFile`, `multiSelections`; then `openDirectory`, `multiSelections` |
| Linux | A menu: "Choose files…" and "Choose a folder…" | `openFile`, `multiSelections`; then `openDirectory` |

Drop accepts any mix on every platform. Use no `filters`, so the learner can also pick a `.rar` and get the "unpack it" message of #97. The dialog runs in main from a procedure such as `sources.pickImport({ kind })`, with the app window as its parent, and returns the paths (empty on Cancel). The page then calls the same `sources.planImport` as a drop, so drop and picker share one path into main.

### Evidence

The Electron dialog docs: "On Windows and Linux an open dialog can not be both a file selector and a directory selector, so if you set `properties` to `['openFile', 'openDirectory']` on these platforms, a directory selector will be shown." The source shows why:

- macOS (`file_dialog_mac.mm`): `setCanChooseFiles` follows `openFile`, and `setCanChooseDirectories:YES` is added for `openDirectory`, so `NSOpenPanel` allows both.
- Windows (`file_dialog_win.cc`): `openDirectory` sets `FOS_PICKFOLDERS`, and `multiSelections` sets `FOS_ALLOWMULTISELECT`, so several folders can be picked at once.
- Linux (`file_dialog_linux.cc`): `openDirectory` returns `SELECT_FOLDER` before `multiSelections` is checked, so a folder dialog picks one folder only.

## Window size classes come from CSS, with a 900 by 600 minimum

### Recommendation

- The sidebar (full or a rail of icons) follows the window, so it uses media queries: Tailwind breakpoints set in `@theme`.
- The Word detail (over the content or docked) and the Unknown words column follow the width of the content pane, which changes with the sidebar and the panel. They use container queries on the content pane, with #52's rule written into the condition, for example `@container (min-width: calc(34em + 480px))`. Tailwind 4 has `@container` and `@min-*` variants built in.
- A JS size class (`matchMedia` through `useSyncExternalStore`) only where React must render a different tree or behavior, and only once a slice shows that need. Overlay or docked can be the same non-modal panel with a different position.
- `BrowserWindow`: `minWidth: 900` (the Narrow class, and the size of the screenshot baselines) and `minHeight: 600`. Change the default size from 1100 by 750 to 1280 by 800, the Default class.

Page zoom changes the CSS width: a 900 px window at 200% is 450 CSS px wide. So the narrowest layout must still work below 900 CSS px (one column, everything scrolls), and the 200% screenshots of the quality targets will show it.

### Evidence

Issue #52 says "The canvas draws widths, not breakpoints", and the Word detail "docks when the reading column (34em) and the panel both fit". Both conditions depend on the content pane, not the window, which is what container queries measure. The 600 px height is a proposal: no artboard or decision gives a height.

## Sources

| Source | What it settles |
| --- | --- |
| [W3C UI Events KeyboardEvent code values](https://www.w3.org/TR/uievents-code/) | `code` is the physical key; `IntlYen`, `IntlRo` and `Backslash` |
| [W3C UI Events](https://www.w3.org/TR/uievents/#dom-keyboardevent-repeat) | `repeat` and `isComposing` on `KeyboardEvent` |
| [MDN: keydown event](https://developer.mozilla.org/en-US/docs/Web/API/Element/keydown_event) | Skip IME events with `isComposing` or keyCode 229 |
| [React: createPortal](https://react.dev/reference/react-dom/createPortal) | Portal events bubble through the React tree |
| [Electron: webContents `before-input-event`](https://www.electronjs.org/docs/latest/api/web-contents#event-before-input-event) | It runs before the page and can block the page and the menu |
| [Electron: MenuItem roles](https://www.electronjs.org/docs/latest/api/menu-item#roles) | The zoom roles and their accelerators |
| Electron 45.5.0 source: `shell/browser/api/electron_api_menu_roles.cc` | `zoomin` is `CommandOrControl+Plus` and adds 0.5 to the zoom level |
| Electron 45.5.0 source: `electron_api_web_contents.cc`, `electron_api_web_contents_mac.mm`, `native_window_views.cc`, `inspectable_web_contents_view.cc` | Menu accelerators handle only keys the page did not handle, on every platform |
| [Chromium: `ui/views/controls/webview/webview.cc`](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/ui/views/controls/webview/webview.cc) | The page gets keys before views accelerators |
| [Electron: webUtils](https://www.electronjs.org/docs/latest/api/web-utils) and source `shell/renderer/api/electron_api_web_utils.cc` | `getPathForFile`, the empty string and the TypeError |
| [Electron: dialog](https://www.electronjs.org/docs/latest/api/dialog) and sources `file_dialog_mac.mm`, `file_dialog_win.cc`, `file_dialog_linux.cc` | Files and folders together on macOS only; multiple folders on Windows only |
| [npm: @atlaskit/pragmatic-drag-and-drop](https://www.npmjs.com/package/@atlaskit/pragmatic-drag-and-drop) and its `-auto-scroll`, `-hitbox`, `-live-region`, `-react-accessibility` packages | Versions, dates and dependencies |
| `@atlaskit/pragmatic-drag-and-drop` 4.0.0 source: `adapter/element-adapter.js` | A draggable can unmount or remount during a drag |
| `@atlaskit/pragmatic-drag-and-drop-live-region` 2.1.0 source | One `role="status"` node, 1,000 ms delay |
| [Atlassian: Pragmatic drag and drop accessibility guidelines](https://atlassian.design/components/pragmatic-drag-and-drop/accessibility-guidelines) | Menu of outcomes, focus back to the trigger, announcements, no arrow-key dragging |
| [Vitest: browser mode](https://vitest.dev/guide/browser/) | `userEvent.dragAndDrop` and custom commands with the Playwright page |
| Spike `<scratch>/input/electron` | Measured key order, menu and zoom, platform values, and `getPathForFile` on a file, a folder and a link |
| Spike `<scratch>/input/pdnd` | Measured drag, auto-scroll and unmount in a virtual list, in Vitest browser mode |
| Spike `<scratch>/input/keys` | The matcher sketch and its 18 assertions |
| #52, #97, #116, #133, ADR 0008, `.claude/rules/ipc.md`, `docs/quality-targets.md` | The widths, the import rules, the reader keys, the drop target list and the zoom checks |

## Open points

### JIS keyboard and ⌘ +

On a JIS keyboard, + is Shift with the `;` key. If Chromium on macOS reports `;` with ⌘ held, as it reports `=` for ⌘ ⇧ = on US, the reader misses ⌘ + and the menu zooms the page instead. That is a safe fallback, but it is not the spec. Needs a JIS keyboard. Owner: #188.

### Windows and Linux key order

The source shows that the page gets keys before menu accelerators on Windows and Linux, but only macOS was measured. Check that ⌘ + becomes Ctrl + with the same result, and that AltGr letters do not fire reader keys. Owner: #188.

### Russian and other non-Latin layouts

The fallback to `event.code` is tested against values from the spec, not against a real Russian layout. Owner: #188, with ⌘ \ on JIS for #152.

### Esc with a non-modal Word detail

Base UI should close the non-modal panel on Esc while the focus is in the reader text, not only inside the panel. Not verified here. Owner: #181.

### Linux and Windows drag and drop

Native drag inside the page and file drops from the file manager were measured on macOS only. Wayland drag sessions in Electron need a check on Linux. Owners: #150 for rows, #171 and #176 for files.

### Network paths and the grant

Refusing UNC paths blocks a learner who imports from a network share on Windows. A grant of dropped and picked paths would allow them safely. The owner decides whether v1 needs the grant. Owner: #171.

### Minimum height

600 px is a proposal. The owner confirms it, or the canvas adds a height to the Narrow artboard. Owner: #52.
