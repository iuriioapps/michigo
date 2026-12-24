import {
    AddSourceFileInputSchema,
    CreateSourceInputSchema,
    DeleteSourceInputSchema,
    MoveSourceInputSchema,
    RefreshInputSchema,
    RefreshStepSchema,
    RenameSourceInputSchema,
    SourceSchema,
    SourceTextSchema
} from '@michigo/core/schemas';
import { eventIterator } from '@orpc/contract';
import { z } from 'zod';

import { base } from './base';

export const sources = {
    /** The Sources of a Project, each group in its own order. */
    list: base.input(SourceSchema.pick({ projectId: true })).output(z.array(SourceSchema)),
    /**
     * A Source with its text and the place of each word. The page keeps it until `refresh` names it.
     */
    read: base.input(SourceSchema.pick({ id: true })).output(SourceTextSchema),
    /**
     * Reads the outdated Sources of a Project again, or the one Source if it is outdated. It names each
     * one that is done. The end of the call stops it too, but only `stopRefresh` tells about the last.
     */
    refresh: base.input(RefreshInputSchema).output(eventIterator(RefreshStepSchema)),
    /** Ends a refresh after its current Source. */
    stopRefresh: base.input(z.object({ run: z.uuid() })).output(z.void()),
    /** Reads a pasted text, finds its words and saves it in a Project. */
    create: base.input(CreateSourceInputSchema).output(SourceSchema),
    /** Reads a file of the learner, finds its words and saves it in a Project. */
    addFile: base.input(AddSourceFileInputSchema).output(SourceSchema),
    rename: base.input(RenameSourceInputSchema).output(z.void()),
    /** Changes the group of a Source, or its place there. */
    move: base.input(MoveSourceInputSchema).output(z.void()),
    /** Moves a Source to the end of the Ungrouped ones of another Project. */
    moveToProject: base.input(SourceSchema.pick({ id: true, projectId: true })).output(z.void()),
    /** Deletes a Source for good. */
    delete: base.input(DeleteSourceInputSchema).output(z.void()),
    /** How many untouched words the delete of a Source can take along. */
    untouchedWords: base.input(SourceSchema.pick({ id: true })).output(z.int().nonnegative())
};
