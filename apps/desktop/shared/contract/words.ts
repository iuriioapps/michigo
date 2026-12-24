import {
    AddWordsInputSchema,
    EditWordInputSchema,
    FilterValuesSchema,
    MakeWordInputSchema,
    SetKnownInputSchema,
    SourceSchema,
    SplitTextInputSchema,
    TextPartSchema,
    WordActionSchema,
    WordActionStepSchema,
    WordBankCountSchema,
    WordPageSchema,
    WordQuerySchema,
    WordSchema,
    WordExportSchema,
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
    /** How many words the Word Bank has. */
    count: base.output(WordBankCountSchema),
    /** The ids of the Known words of a Source. */
    knownIn: base
        .input(z.object({ sourceId: SourceSchema.shape.id }))
        .output(z.array(WordSchema.shape.id)),
    /** Marks words Known or not Known, in every Source. */
    setKnown: base.input(SetKnownInputSchema).output(z.void()),
    /** Writes in the Personal Dictionary, or corrects the Part of speech. */
    edit: base.input(EditWordInputSchema).output(z.void()),
    make: base.input(MakeWordInputSchema).output(WordIdSchema),
    /** The words of a text, for the learner to choose from. */
    split: base.input(SplitTextInputSchema).output(z.array(TextPartSchema)),
    /** Adds some of those words. Gives how many of them are new in the Word Bank. */
    add: base.input(AddWordsInputSchema).output(z.int().nonnegative()),
    filterValues: base.input(WordViewSchema).output(FilterValuesSchema),
    /** Asks where to save the words of a view as a CSV file, and writes them. Null when the learner cancels. */
    export: base
        .input(WordExportSchema.extend({ name: SourceSchema.shape.title }))
        .output(z.object({ count: z.int().nonnegative() }).nullable()),
    /** The words that an action changes, for the question before it. */
    preview: base.input(WordSelectionSchema).output(z.array(WordIdSchema)),
    change: base.input(WordActionSchema).output(eventIterator(WordActionStepSchema)),
    /** Ends an action that marks words, after its current ones. A delete goes on. */
    stopChange: base.input(WordActionSchema.pick({ run: true })).output(z.void())
};
