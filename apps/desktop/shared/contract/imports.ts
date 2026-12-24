import {
    ImportStepSchema,
    PlanImportInputSchema,
    PlanImportStepSchema,
    RunImportInputSchema
} from '@michigo/core/schemas';
import { eventIterator } from '@orpc/contract';
import { z } from 'zod';

import { base } from './base';

/** The import of several files, folders and zips. A page plans it, shows the plan and runs it. */
export const imports = {
    /** Reads the selection and says what it would become. The last step is the plan. */
    plan: base.input(PlanImportInputSchema).output(eventIterator(PlanImportStepSchema)),
    /**
     * Saves the chosen files one by one, each on its own, and tells how each one went. It makes a
     * Snapshot first. The end of the call stops it too, but only `cancel` tells how the last file went.
     */
    run: base.input(RunImportInputSchema).output(eventIterator(ImportStepSchema)),
    /** Has a run stop after the file that it reads now. */
    cancel: base.input(RunImportInputSchema.pick({ id: true })).output(z.void())
};
