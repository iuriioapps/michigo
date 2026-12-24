import type { TokenizerState } from '@michigo/core/schemas';
import type { TokenizerClient } from '@michigo/tokenizer';
import { expect, it, vi } from 'vitest';

import { createStateStream } from './state-stream';
import { warmUp } from './tokenizer';

vi.mock('electron', () => ({ utilityProcess: {} }));

it('opens the dictionary once it is installed, and leaves a failure to the first Source', async () => {
    const setup = createStateStream<TokenizerState>({ state: 'checking' });
    const tokenize = vi
        .fn<TokenizerClient['tokenize']>()
        .mockRejectedValue(new Error('tokenizer.unreadable'));

    const warm = warmUp(setup, { tokenize });
    await new Promise(setImmediate);
    expect(tokenize).not.toHaveBeenCalled();
    setup.set({ state: 'ready' });

    await expect(warm).resolves.toBeUndefined();
    expect(tokenize).toHaveBeenCalledOnce();
});
