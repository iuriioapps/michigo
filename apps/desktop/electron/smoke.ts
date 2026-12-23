import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as setTimeoutAsync } from 'node:timers/promises';

import { MichigoError } from '@michigo/core';
import { TOKENIZER_BUILD, type TokenizerClient } from '@michigo/tokenizer';

// Every kind of piece: words, inflected and spoken forms, a name that UniDic cuts, text that nothing
// knows, and Latin text, digits and symbols, which it drops.
const TEXTS = [
    '新しい魔法使いが、古い図書館で本を読んでいた。',
    '「すげぇ！」とゼーリエが言った。',
    'みんなで2025年の地図を見て、abcと書いた。',
    '餽鱻は食べられなかった　だから帰ろう'
];

/**
 * Tokenizes a fixed text with the installed dictionary, writes `smoke.json` into `dir` and returns the
 * exit code. CI compares the hash of each packaged build. A file, because a Windows program has no
 * reliable output.
 */
export async function runSmoke(
    tokenizer: TokenizerClient,
    dir: string,
    timeoutMs = 30_000
): Promise<0 | 1> {
    const platform = `${process.platform}-${process.arch}`;
    const build = TOKENIZER_BUILD.name;
    let result;

    try {
        const pieces = await Promise.race([
            tokenizer.tokenize(TEXTS),
            // A process that hangs must not hold the CI job until its own limit.
            setTimeoutAsync(timeoutMs).then(() => {
                throw new MichigoError('smoke.timeout');
            })
        ]);
        const hash = createHash('sha256').update(JSON.stringify(pieces)).digest('hex');
        result = { platform, build, hash, pieces: pieces.flat().length };
    } catch (error) {
        const code = error instanceof MichigoError ? error.message : 'smoke.failed';
        result = { platform, build, code };
    }
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'smoke.json'), `${JSON.stringify(result, null, 4)}\n`);

    return 'hash' in result ? 0 : 1;
}
