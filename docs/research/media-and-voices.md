# Playing local audio and the speech voices

This doc answers how the renderer plays Clips from `media/words/` and sentence audio from `cache/audio/`, how the card preview plays audio with scripts off, how Michigo drives the macOS and Windows voices, how the voices are tested, how the cloud requests are signed and how API keys are stored. It serves #213, #216, #217, #218, #219 and #220, and follows the decisions in #50, #54 and #77. Checked on 2026-12-03.

The spike scripts ran in a local scratch folder, written `<scratch>` below, and are not committed. Each result names its method, so it can be run again.

## How this was checked

Every result marked "measured" ran on one machine: an Intel Core i9-9880H MacBook (x86_64) with macOS 26.7 and the repo's Electron 45.5.0 (x64 build). This is not the Apple M1 reference machine of `docs/quality-targets.md`, so the times are upper bounds that #216 must measure again on the M1. The spikes live in `<scratch>/media/`: `spike/` (an Electron app that registers a scheme and plays audio from a `file://` page), `say/` (timing scripts and a Swift helper) and `sigv4/` (the signing check). Nothing was installed in the repo.

## The renderer plays files through a privileged `michigo-media:` scheme

Recommendation: register one scheme, `michigo-media:`, with `standard`, `secure` and `stream`. Its handler in main serves two hosts, `words` (mapped to `media/words/`) and `sentences` (mapped to `cache/audio/`), answers HTTP Range requests itself with `206`, and returns `404` for anything outside the two folders. Main builds every URL (the play procedure returns it), and the renderer only sets it on an `<audio>` element. Do not pass bytes over IPC into a Blob URL.

```ts
protocol.registerSchemesAsPrivileged([
  { scheme: 'michigo-media', privileges: { standard: true, secure: true, stream: true } }
]);
// After ready: protocol.handle('michigo-media', request => serveMedia(request, roots));
```

### Privileges

`registerSchemesAsPrivileged` can be called only once and only before `ready`, so it goes at the top of `electron/main.ts`. The Electron 45 docs say `stream: true` "configures those elements to correctly expect streaming responses" for `<audio>` and `<video>`. Measured: `<audio>` plays and seeks with only `standard`, `secure` and `stream`. `supportFetchAPI` and `corsEnabled` are not needed, because the page never calls `fetch()` on the scheme. Measured: a `fetch()` from the `file://` page fails with "Cross origin requests are only supported for protocol schemes: chrome, ... http, https" unless `corsEnabled` is set and the handler adds `Access-Control-Allow-Origin`. Leave both off, so the scheme stays reachable from media elements only. Do not set `bypassCSP`.

### Range requests

`net.fetch(pathToFileURL(file))`, the pattern in the Electron docs, is not enough. Measured: it answers `200` with no `Content-Length` and no `Content-Range`, also when the request has `Range: bytes=0-`.

| Handler | 13 s M4A (87 kB), seek to 10 s | 80 s WAV (7.1 MB), seek to 77 s |
| --- | --- | --- |
| `net.fetch` of the `file:` URL, returned as is | Works, because the element buffers the whole small file | `duration` is `Infinity`, no seek |
| `net.fetch`, then wrapped in a new `Response` | `seekable` is `[0, 0]`, the seek fails | Not tried |
| Own handler: `fs.stat`, `createReadStream({ start, end })`, `206` with `Content-Range` | Works (`currentTime` 10.37 after play) | Works (`currentTime` 77.9) |

A word Clip is a few kB and a sentence is under about 250 kB, so `net.fetch` would work today by accident. The own handler is about 20 lines and does not depend on buffering. It parses one `bytes=start-end` range, answers `416` for a range past the end, and sends `Content-Type` from the extension (`audio/mpeg`, `audio/mp4`, `audio/wav`). It uses `fs/promises` and a stream, so it follows the async I/O rule for the main thread.

### Path validation

The handler resolves a path in four steps, all of them in the spike:

1. Map the host to a root (`words` or `sentences`). Any other host is a `404`.
2. `decodeURIComponent` the path (a malformed escape is a `404`), then `path.resolve(root, '.' + decoded)`.
3. Reject when `path.relative(root, file)` is empty, starts with `..` or is absolute. Accept only `.mp3`, `.m4a` and `.wav`.
4. `realpath` the file and the root and check containment again, so a symlink inside the folder cannot point out of it.

Measured: each of these returned `404` and never reached the disk outside the folder: `words/../secret.txt`, `words/..%2F..%2F..%2Fsecret.txt`, `words/%2e%2e/%2e%2e/%2e%2e/secret.txt`, `words/..%5C..%5C..%5Csecret.txt`, `words/%2Fetc%2Fpasswd`, a symlink `words/42/link.m4a` that points to a file outside, `other/secret.txt` and `words/42/%E0%A4%A`. Because the scheme is `standard`, Chromium already normalizes `..` and `%2e%2e` before the handler sees the URL (the log shows `words/secret.txt`). Encoded slashes and backslashes are not normalized, which is why step 3 exists. A Clip name with Japanese text (`猫-ネコ-os-kyoko.m4a`) works when main encodes each path segment with `encodeURIComponent`.

Electron 45 also sets `request.initiatorOrigin` (the docs prefer it to `referrer`). Measured: it is `file://` for the page in production, `http://127.0.0.1:<port>` for an http page like the dev server, and `null` for a sandboxed frame. The handler can log it, but it is not a useful check, because the card preview legitimately sends `null`.

### The CSP change

`apps/desktop/index.html` has no `media-src`, so media falls back to `default-src 'self'`. In production the page is `file://`, and `'self'` then also admits `file:` media. Add `media-src michigo-media:` and nothing else. Measured: with that directive, a `file://` audio URL is blocked with a `securitypolicyviolation` for `media-src`, while the scheme plays. Do not add `blob:` or `'self'`. The dev CSP plugin in `vite.config.ts` needs no change: the scheme works from an http origin too (measured).

```text
default-src 'self'; script-src 'self'; ... media-src michigo-media:; ...
```

### Why not bytes over IPC into a Blob URL

A Blob URL also plays (measured), but it costs more and does less. Main reads and serializes the whole file through oRPC on every play, the renderer must revoke each object URL, the CSP must allow `blob:`, and it cannot stream or seek a large file. It also fails in the card preview: measured, a Blob URL made by the `file://` page does not load in a `sandbox=""` frame ("Not allowed to load local resource: blob:file:///…", `MEDIA_ERR_SRC_NOT_SUPPORTED`). The scheme is one handler that serves the reader, the word table, the preview and the sentence player alike.

### Sources

Electron 45.5.0 `docs/api/protocol.md` (`registerSchemesAsPrivileged`, `handle`, `initiatorOrigin`, the path check in its example) and `docs/api/structures/custom-scheme.md`. The spike in `<scratch>/media/spike/`.

## The card preview uses `sandbox=""` and plays from the same scheme

Recommendation: render the card in `<iframe sandbox="" srcdoc="…">`, with no keyword at all. The audio markers become `<audio controls src="michigo-media://…">` elements, which play from the scheme without any script. Leave out `allow-scripts` and `allow-same-origin`.

### Evidence

HTML says a srcdoc document gets "a clone of" its container document's policy container, so it inherits the app's CSP, including `media-src` and `script-src 'self'` (HTML, "create navigation params from a srcdoc resource" and "determining navigation params policy container"). The `sandbox` attribute without `allow-scripts` sets the "sandboxed scripts browsing context flag" and the "sandboxed automatic features browsing context flag", which "blocks features that trigger automatically, such as automatically playing a video", and both flags are lifted only by `allow-scripts` (HTML, "sandboxing").

Measured in Electron 45, with four srcdoc frames that each hold an `<audio controls autoplay>`, an inline `<script>` and an `<img onerror>`:

| Frame | Origin | Autoplay | `play()` from a DevTools isolated world | Inline script and handler |
| --- | --- | --- | --- | --- |
| `sandbox=""`, scheme URL | `null`, in its own renderer process | No | Plays (`readyState` 4) | Blocked |
| `sandbox="allow-same-origin"`, scheme URL | `file://` | No | Plays | Blocked |
| `sandbox=""`, Blob URL from the page | `null` | No | Fails, error 4 | Blocked |
| No sandbox, scheme URL | `file://` | Yes | Plays | Blocked by the inherited CSP |

So the CSP alone already blocks inline script in the frame. The sandbox still matters: it gives the card an opaque origin (no access to the app's storage or DOM), blocks forms, popups and top navigation, and stops autoplay, which a preview should not do. The `sandbox=""` frame ran out of process: it appeared as its own CDP `iframe` target, not in the page's frame tree, and `WebFrameMain.executeJavaScript` could not reach it. A test of #213 that inspects the frame therefore needs CDP `Target.setAutoAttach`, or a check from the page side (for example, that no request arrives from a probe script).

### Limits

The `play()` test ran through CDP, not a real mouse click on the native controls. A click is a user activation, so it should behave the same, but #220 should press the button once by hand. Anki's own `[sound:…]` buttons need scripts, so #220 replaces the marker with an `<audio controls>` element in the preview only. A relative `src` in a srcdoc frame resolves against the app page (measured: `<img src="x">` became `file:///…/app/x`), so card HTML must use absolute scheme URLs.

## macOS `say` takes 1 to 2 s per file, mostly fixed cost

Recommendation for #216: call `/usr/bin/say` with `spawn` (no shell), pass the text on stdin, name the voice exactly as `say -v '?'` lists it, check that voice against that list before each call, and always pass `--data-format=aac` for an `.m4a` file. Write to a temporary name in the word folder and rename it, so a crash never leaves half a Clip.

```ts
const child = spawn(
  'say',
  ['-v', voice, '-o', tmpFile, '--file-format=m4af', '--data-format=aac', '-f', '-'],
  {
    stdio: ['pipe', 'ignore', 'pipe'],
    signal,
    timeout: 15_000
  }
);
child.stdin.end(spelling, 'utf8');
```

### Measured times

Each `say` call writes one file. Times are wall clock from `spawn` to `close`, run from Electron 45's Node, or with `/usr/bin/time` for the shell rows.

| Voice and text                                  | Times                    |
| ----------------------------------------------- | ------------------------ |
| Kyoko, one word, M4A (猫, 勉強, 食べる, みんな) | 2.34, 2.63, 1.90, 1.84 s |
| Kyoko, a 26 character sentence, M4A             | 1.87 s                   |
| Kyoko, one word, AIFF, 3 runs                   | 1.79, 1.84, 1.84 s       |
| Eddy (Japanese (Japan)), one word, 3 runs       | 1.43, 0.99, 0.98 s       |
| Kyoko, empty text                               | 0.75 s                   |

The sentence takes as long as a word, so the time is startup and voice loading, not synthesis. For comparison, a Swift helper that keeps one `AVSpeechSynthesizer` and calls `write(_:toBufferCallback:)` took 1,163 ms for the first word, then 38 to 45 ms per word and 101 ms for the sentence (measured, `<scratch>/media/say/avs.swift`). A helper is 40 times faster per word after the first, but it is a binary to build, sign and ship. Recommendation: start with `say`. A word is fetched once and then played from its Clip, so the cost is paid once per Spelling. Revisit the helper only if the M1 measurement in #216 or the card series in #220 is too slow. A play that waits on `say` shows the pending state (the 100 ms feedback budget) and, past about 1 s, counts as a long action under "Threads and I/O".

### Voice names and the list

On this machine `say -v '?' | grep ja_JP` lists Kyoko and eight Eloquence voices: Eddy, Flo, Grandma, Grandpa, Reed, Rocko, Sandy and Shelley, each named like `Eddy (Japanese (Japan))`. The name is everything before the locale column, so parse each line with `^(.+?)\s+([a-z]{2,3}_[A-Z0-9]+)\s+#`.

- The short name is ambiguous. Measured: `-v Flo` picks a Flo of another language and writes 0.016 s of silence for 猫. `-v 'Flo (Japanese (Japan))'` speaks it.
- An unknown voice is not an error. Measured: `-v Nope` exits with code 0 and writes a 0.012 s file. Hence the check against the list before each call.
- `say` reports no gender. `AVSpeechSynthesisVoice` does: Kyoko is female and the Eloquence voices are "unspecified" (measured). So the macOS picker shows names only, which #50 allows ("with gender where it is given").

### Passing Japanese text

`spawn` with an argument array never runs a shell, so quotes and `;` in the text are harmless (measured with `'; rm -rf ~ #`). A text that starts with `-` would be read as an option. `say` accepts `--` (measured), but stdin with `-f -` is simpler: it avoids option parsing, and UTF-8 on stdin works (measured: stdin and argument give the same 0.367 s file for 猫). `say` interprets embedded commands in the text: `[[slnc 3000]]猫` produced 3.26 s of audio (measured). A Spelling never contains `[[`, but a sentence from a subtitle can, so the sentence path strips `[[` and `]]`.

### Format and size

Without `--data-format`, `say -o x.m4a` writes linear PCM inside an M4A container (measured with `afinfo`). Pass `--data-format=aac`. The AAC files played in the Electron spike, including seeking. Measured sizes:

| Text                         | M4A (AAC, 22.05 kHz) | AIFF (PCM) |
| ---------------------------- | -------------------- | ---------- |
| 猫, 0.37 s                   | 34.7 kB              | 20.3 kB    |
| 26 character sentence, 4.9 s | 53.9 kB              | 222 kB     |

An AAC word file is 1.9 kB of audio after a 32 kB header (`afinfo`: "audio data file offset: 32768"). So a word Clip is about 35 kB, and a 5 s sentence about 54 kB, which is close to the 50 kB per sentence that #50 assumed. `say` can also write Ogg Opus (`say '--file-format=?'` lists `Oggf` with `opus`), but #50 chose M4A, and AnkiMobile support for Opus was not checked.

### Sources

`man say` and `say '--file-format=?'` on macOS 26.7. Apple, `AVSpeechSynthesizer.write(_:toBufferCallback:)`. Node, `child_process.spawn` (`signal`, `timeout`). The scripts in `<scratch>/media/say/`.

## Windows: PowerShell 5.1 with the WinRT synthesizer, to verify in #216

Recommendation for #216: spawn `powershell.exe` (Windows PowerShell 5.1, which every Windows 10 and 11 has) with `-NoProfile -NonInteractive -EncodedCommand`, and use the WinRT `Windows.Media.SpeechSynthesis.SpeechSynthesizer`, not `System.Speech`. Put the text and the output path into the script as base64 UTF-8 literals. **None of this could be run here, so #216 verifies every point on Windows.**

```ts
const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64');
const script = `$text = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64(text)}'))\n…`;
spawn(
  'powershell.exe',
  [
    '-NoProfile',
    '-NonInteractive',
    '-EncodedCommand',
    Buffer.from(script, 'utf16le').toString('base64')
  ],
  { windowsHide: true, signal, timeout: 30_000 }
);
```

### Which API sees the Japanese voices

Windows lists Ichiro (male), Ayumi and Haruka (female) as standard Japanese voices, and Keita (male) and Nanami (female) as natural voices (Microsoft Support, Appendix A). `System.Speech` in .NET Framework, which PowerShell 5.1 loads, reads only the classic `Speech\Voices` registry key. A .NET issue reports that for ja-JP, `GetInstalledVoices` returns "Microsoft Haruka Desktop" but not "Microsoft Ayumi" or "Microsoft Sayaka" (dotnet/runtime #110120). The fix that also reads `Speech_OneCore\Voices` was merged into the .NET `System.Speech` package in January 2025 (dotnet/runtime #110123), and PowerShell 5.1 does not get it. The WinRT synthesizer reads the OneCore voices: `AllVoices` "gets a collection of all installed speech synthesis engines", and `SynthesizeTextToStreamAsync` returns a stream that #216 writes to a WAV file. Each `VoiceInformation` has `Gender`, `Language` and `DisplayName`, so the picker can show gender. Chromium's own Windows backend also searches both keys (`tts_win.cc`, cited in `docs/research/tts.md`).

### Natural voices

Microsoft documents Keita and Nanami only for Narrator: "Narrator now supports male and female natural voices" (Appendix A). No Microsoft page says SAPI or WinRT can use them. A community adapter's README says Microsoft "hasn't yet allowed third-party apps to use" them. So the Windows picker should not promise Nanami or Keita. The same names exist as Azure neural voices, which the Azure Audio Source covers.

### Passing text safely

- `-EncodedCommand` takes "a base-64-encoded string version of a command" in UTF-16LE (about_PowerShell_exe). Base64 has no quotes, spaces or non-ASCII characters, so nothing in the Spelling can break the command line, and no console code page touches the text.
- The execution policy limits scripts, not a command passed with `-EncodedCommand`, so no `.ps1` file and no `-ExecutionPolicy` flag are needed.
- The command line is limited to 32,767 characters (`CreateProcessW`). A 200 character sentence grows to about 2 kB, far below that.
- Voice names come back on stdout. Set `[Console]::OutputEncoding` to UTF-8 in the script, or print JSON, and check the Japanese display names in #216.

### Alternatives

| Option | Voices | Cost |
| --- | --- | --- |
| PowerShell 5.1 with WinRT | All OneCore voices | Startup per call, not measured. WinRT async calls need an `AsTask` helper in PowerShell 5.1 |
| PowerShell 5.1 with `System.Speech` | Haruka Desktop and classic SAPI voices only | Shortest script |
| Helper exe (.NET 10 with `System.Speech` 10, or C++/WinRT) | All OneCore voices | A binary to build and sign per arch; can stay alive between words |
| Native addon | All | A native build per arch and Electron version |

The startup time of `powershell.exe` was not measured. #216 measures it on Windows and switches to a helper only if one word takes much longer than `say` on macOS.

### Sources

Microsoft Support, "Appendix A: Supported languages and voices". Microsoft Learn, `about_PowerShell_exe` (5.1), `System.Speech.Synthesis.SpeechSynthesizer`, `Windows.Media.SpeechSynthesis.SpeechSynthesizer`, `CreateProcessW`. dotnet/runtime issue #110120 and PR #110123, and `SAPICategories.cs`.

## OS voices are tested with an injected runner and a manual check per OS

Recommendation: `packages/audio` takes a small runner function as an argument, `run(command, args, { input, signal }) => Promise<{ code, stderr }>`, the same way packages take a `Logger`. Unit tests pass a fake and assert the exact arguments: no shell, the full voice name, `-f -` with the text on stdin, `--data-format=aac`, the base64 script on Windows, and the "unknown voice" and "non-zero exit" paths. The app passes the real `spawn` wrapper. Each OS gets a manual check in the PR of #216 (list the voices, play one word, play one sentence), with the measured times.

Do not add a CI job for real voices yet. The runner image READMEs for `macos-15`, `macos-26`, `windows-2022` and `windows-2025` list no speech voices, and the Windows build scripts only disable the Speech scheduled task. Windows Server can add Japanese with `Install-Language ja-JP`, but whether that brings the OneCore voices on a runner, and how long it takes, is unknown. The visual test already runs on the macOS runner (`docs/quality-targets.md`). A one-line step there, `say -v '?' | grep ja_JP`, would show whether a smoke test is possible, and #216 can try it once.

## Polly signs with `node:crypto`; Azure uses the key header

### Polly: sign by hand

Recommendation for #218: sign with `node:crypto`. SigV4 for `POST /v1/speech` is about 20 lines. Measured: a hand-written signer produced the same signature as `@smithy/signature-v4` 5.7.5 for a Polly request with fixed credentials, region `ap-northeast-1`, a fixed date and the body `{"Engine":"neural","OutputFormat":"mp3","Text":"猫","VoiceId":"Kazuha"}` (`<scratch>/media/sigv4/sign.mjs`). Keep that comparison as the unit test, with the expected signature written in the test. `DescribeVoices` is a `GET` with a query string, so the canonical query (sorted, encoded pairs) is the one extra step.

| Option | Version (npm, 2026-12-03) | Packages | On disk | Minified bundle |
| --- | --- | --- | --- | --- |
| `node:crypto` |  | 0 | 0 | 0 |
| `aws4fetch` | 1.0.20, MIT, last release 2024-08-28 | 1 | 84 kB | 7.6 kB |
| `@smithy/signature-v4` | 5.7.5, Apache-2.0 | 4 | 7.1 MB | 143 kB |
| `@aws-sdk/client-polly` | 3.1184.0, Apache-2.0 | 26 | 14.3 MB | 462 kB |

Sizes are measured: `npm install` into an empty folder, `du -sk node_modules`, and an esbuild 0.28.2 bundle (`--bundle --minify --platform=node`) of the main export. `aws4fetch` is small, but it is not an AWS package and has had no release for over two years. The SDK client is 462 kB for one request.

### Azure: the key header works for synthesis

Recommendation for #218: send `Ocp-Apim-Subscription-Key` on both the voice list and `POST https://<region>.tts.speech.microsoft.com/cognitiveservices/v1`, with no token exchange. The REST reference still has the inconsistency that `docs/research/cloud-speech-services.md` found: its authentication table says the key header is supported for text to speech, while the header table for synthesis lists only `Authorization` as required. Two newer statements settle it. The REST quickstart synthesizes with `--header "Ocp-Apim-Subscription-Key: %SPEECH_KEY%"` on the regional `tts.speech.microsoft.com` endpoint. The reference now adds: "If you receive a 401 error when using a Bearer token, use `Ocp-Apim-Subscription-Key` with your resource key instead, which works with all endpoint formats." No real key was used, so #218 confirms it with one request.

## API keys use the async `safeStorage` API behind a small interface

Recommendation for #218: use `safeStorage.encryptStringAsync` and `decryptStringAsync`, not the synchronous calls. **Electron 45 deprecates `isEncryptionAvailable`, `encryptString` and `decryptString`, and they "will be removed in Electron 46"** (`docs/api/safe-storage.md`, PR #53670). The async API is "non-blocking", which also fits the main-thread rule, since the docs warn that on macOS the sync calls "can block the current thread to collect user input".

### Platform behavior

- macOS keeps the key in Keychain. The docs add that the app "should be code signed", because an unsigned build "can cause the Keychain to re-prompt the user for permission on every update". A development build is unsigned, so expect prompts when testing.
- Windows uses DPAPI, which protects the key from other users but "not from other apps running in the same userspace".
- Linux uses the Secret Portal or the Secret Service, and "a fallback provider" when neither exists. For the sync API the docs say a missing secret store means items are "encrypted via hardcoded plaintext password", detected when `getSelectedStorageBackend()` returns `basic_text`. That function is not deprecated, so it drives the warning of #50. Whether it also reports the fallback of the async API was not verified (Linux only).
- `decryptStringAsync` resolves `{ result, shouldReEncrypt }`. When `shouldReEncrypt` is true, encrypt the result again and store it. The docs also name an `isTemporarilyUnavailable` flag, but the Electron 45.5.0 typings (`DecryptStringAsyncReturnValue`) have only `shouldReEncrypt` and `result`.

### Testing "cannot decrypt" without Electron

The code that walks the Audio Sources receives a key store as an argument, not Electron:

```ts
type KeyStore = {
  read(source: CloudSource): Promise<{ key: string } | { missing: true } | { unreadable: true }>;
};
```

The app implements it with `decryptStringAsync` and maps a rejection to `{ unreadable: true }`. Tests pass a fake that returns `unreadable` and assert the behavior #218 requires: that cloud voice turns off, its Settings row says "Enter your key again", no dialog, and the next Audio Source still runs. The real failure shapes (Keychain access denied, an item removed in Keychain Access) are checked by hand on macOS in #218, because this spike did not touch the user's Keychain. The key never enters a log line: the store returns it to the request code only, and the request's error path logs the status code, not the headers.

## Sources

| Source | What it settles |
| --- | --- |
| Electron 45.5.0, `docs/api/protocol.md` and `structures/custom-scheme.md` | Scheme privileges, `stream`, `protocol.handle`, `initiatorOrigin`, the path check pattern |
| Electron 45.5.0, `docs/api/safe-storage.md` and `electron.d.ts` | Sync API deprecated, async API, Linux backends and `basic_text`, code signing on macOS |
| `<scratch>/media/spike/` (measured) | Range handling, seeking, path escapes, CSP `media-src`, srcdoc frames, Blob URLs in sandboxed frames, http origin |
| HTML Standard, "browsing the web" | A srcdoc document clones its container's policy container (CSP) |
| HTML Standard, "sandboxing" | Without `allow-scripts`, scripts and automatic features (autoplay) are blocked |
| `man say`, `say '--file-format=?'` (macOS 26.7) | File and data formats |
| `<scratch>/media/say/` (measured) | `say` times, voice names, stdin, silent fallback, embedded commands, sizes, the helper's times |
| Apple, `AVSpeechSynthesizer.write(_:toBufferCallback:)` | The API the Swift helper uses |
| Microsoft Support, Appendix A: supported languages and voices | Japanese standard and natural voices; natural voices for Narrator |
| Microsoft Learn, `about_PowerShell_exe` (5.1) | `-EncodedCommand`, `-NoProfile`, `-NonInteractive` |
| Microsoft Learn, `System.Speech.Synthesis.SpeechSynthesizer` | Assembly and .NET Framework support |
| Microsoft Learn, `Windows.Media.SpeechSynthesis.SpeechSynthesizer` | `AllVoices`, `SynthesizeTextToStreamAsync` |
| dotnet/runtime #110120, PR #110123, `SAPICategories.cs` | `System.Speech` on .NET Framework misses OneCore voices such as Ayumi |
| NaturalVoiceSAPIAdapter README (community) | Natural voices are not open to third-party apps |
| actions/runner-images READMEs and `Configure-System.ps1` | No speech voices listed for the hosted images |
| Microsoft Learn, `Install-Language` | Japanese can be added to Windows Server 2025 |
| `npm view` and `<scratch>/media/sigv4/` (measured) | Versions, licenses, sizes, hand SigV4 equals `@smithy/signature-v4` |
| Microsoft Learn, Speech REST reference and REST quickstart | The key header for synthesis |

## Open points

| Point | Owner |
| --- | --- |
| `say` times on the M1 reference machine; whether a word under about 1 s is reached without a helper | #216 |
| `powershell.exe` startup time, the WinRT script, Japanese voice names on stdout, and which voices `AllVoices` returns on Windows 10 and 11 with Japanese speech installed | #216 (Windows) |
| Whether Narrator natural voices appear to WinRT on Windows 11 | #216 (Windows) |
| Whether the macOS runner has Japanese voices (`say -v '?'`), so a smoke test can run in CI | #216 |
| One Azure synthesis request with the key header and a real key | #218 |
| `decryptStringAsync` failure shapes on macOS (Keychain denied, item removed) and whether `getSelectedStorageBackend()` reflects the async fallback on Linux | #218 (macOS and Linux) |
| A real mouse click on `<audio controls>` in the sandboxed preview frame | #220 |
| Whether AnkiMobile and AnkiDroid play the M4A files from `say` | #220 |
