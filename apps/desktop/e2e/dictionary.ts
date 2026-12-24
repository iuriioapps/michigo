import { mkdir } from 'node:fs/promises';
import path from 'node:path';

import { TOKENIZER_BUILD } from '@michigo/tokenizer';

/** Makes the app take the dictionary for installed, so it opens on Projects and downloads nothing. */
export async function skipSetup(dataDir: string): Promise<void> {
    await mkdir(path.join(dataDir, 'tokenizer', TOKENIZER_BUILD.name), { recursive: true });
}
