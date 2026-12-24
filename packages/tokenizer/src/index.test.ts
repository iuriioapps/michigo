import { expect, it, vi } from 'vitest';

vi.mock('lindera', () => {
    throw new Error('main must not load the native binding');
});

it('loads no native code in the entry for main', async () => {
    await expect(import('./index')).resolves.toHaveProperty('createTokenizerClient');
    await expect(import('./serve')).rejects.toThrow('mocking a module');
});
