---
paths:
  - 'packages/tokenizer/**'
  - 'scripts/tokenizer/**'
---

# Tokenizer

Decided in `docs/adr/0005-unidic-2025-12-with-the-native-lindera-binding.md`. The rules for code:

- Only `packages/tokenizer` and `scripts/tokenizer`, which builds the dictionary, import `lindera`. The package names the binding as a peer dependency, and the desktop app carries it in `dependencies`.
- Main imports `@michigo/tokenizer`, which loads no native code. Only the tokenizer process imports `@michigo/tokenizer/serve`.
- The learner's words (Compounds and promoted pieces) are matched in `user-words.ts` before Lindera reads the rest. Do not use Lindera's user dictionary: it goes by cost, so two short words beat the longer word that holds both.
- Use the native `lindera` binding. `lindera-wasm` needs a 2 GB heap for this dictionary, and Lindera's filters do nothing in it.
- The tokenizer dictionary downloads on first start into one folder per build in the shared data folder. It is never in the repo, the installer or a bundle.
- `scripts/tokenizer/build.sh` builds the dictionary, and the `Tokenizer release` workflow publishes it. A published release never changes, because installed apps point at its files.
- Pin `lindera` to an exact version, never a range. A bump rebuilds the dictionary and compares lexeme keys in the same PR (`docs/research/lindera-7.md`).
- One constant names the dictionary build: the UniDic version, the Lindera version, the archive SHA-256 and a hash over whole tokens (surface, offsets, unknown flag and every detail field). The app refuses to tokenize with any other build.
- A suite that needs the real dictionary uses `describe.skipIf` when it is missing, so `pnpm test` passes on a fresh clone, and throws instead when `CI` is set.
- Keep the UniDic version fixed within a major version of Michigo. Lexeme keys differ between versions, so a change is a migration.
- The tokenizer utility process opens no database (see "Threads and I/O" in `CLAUDE.md`).
