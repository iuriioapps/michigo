import {
    FilterValuesSchema,
    SetKnownInputSchema,
    SourceSchema,
    WordActionSchema,
    WordActionStepSchema,
    WordPageSchema,
    WordQuerySchema,
    WordSchema,
    WordIdSchema,
    WordSelectionSchema,
    WordViewSchema
} from '@michigo/core/schemas';
import { eventIterator } from '@orpc/contract';
import { z } from 'zod';

import { base } from './base';

export const words = {
    get: base.input(WordSchema.pick({ id: true })).output(WordSchema),
    list: base.input(WordQuerySchema).output(WordPageSchema),
    /** The ids of the Known words of a Source. */
    knownIn: base
        .input(z.object({ sourceId: SourceSchema.shape.id }))
        .output(z.array(WordSchema.shape.id)),
    /** Marks words Known or not Known, in every Source. */
    setKnown: base.input(SetKnownInputSchema).output(z.void()),
    filterValues: base.input(WordViewSchema).output(FilterValuesSchema),
    /** The words that an action changes, for the question before it. */
    preview: base.input(WordSelectionSchema).output(z.array(WordIdSchema)),
    change: base.input(WordActionSchema).output(eventIterator(WordActionStepSchema)),
    /** Ends an action that marks words, after its current ones. A delete goes on. */
    stopChange: base.input(WordActionSchema.pick({ run: true })).output(z.void())
};
