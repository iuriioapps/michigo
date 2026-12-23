import { TokenizerStateSchema } from '@michigo/core/schemas';
import { eventIterator } from '@orpc/contract';
import { z } from 'zod';

import { base } from './base';

export const tokenizer = {
    /** The state of the Tokenizer dictionary now, and each one after it. */
    state: base.output(eventIterator(TokenizerStateSchema)),
    /** Tries again after a failure, and returns at once. */
    retry: base.output(z.void())
};
