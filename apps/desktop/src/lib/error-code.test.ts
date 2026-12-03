import { ORPCError } from '@orpc/client';
import { describe, expect, it } from 'vitest';

import { errorCode } from './error-code';

describe('errorCode', () => {
    it('reads the code of a failed call to main', () => {
        expect(errorCode(new ORPCError('anki.closed'))).toBe('anki.closed');
        expect(errorCode(new ORPCError('INTERNAL_SERVER_ERROR'))).toBe('INTERNAL_SERVER_ERROR');
    });

    it('never passes on the message of any other error', () => {
        expect(errorCode(new TypeError("Cannot read properties of 'MyShow.srt'"))).toBe(
            'renderer.uncaught'
        );
        expect(errorCode('a thrown string')).toBe('renderer.uncaught');
    });
});
