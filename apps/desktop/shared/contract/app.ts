import { RuntimeInfoSchema, StartupStateSchema } from '@michigo/core/schemas';
import { eventIterator } from '@orpc/contract';
import { z } from 'zod';

import { base } from './base';

export const app = {
    /** Runtime details plus the domain modules the main process has loaded. */
    info: base.output(RuntimeInfoSchema),
    /**
     * The code, such as `main.uncaught`, of each error the main process did not
     * catch. A code that came while no page listened arrives first.
     */
    errors: base.output(eventIterator(z.string())),
    /** The start-up state now, and each one after it. */
    startup: base.output(eventIterator(StartupStateSchema)),
    /** Tries to open the database again after it failed. */
    retryStartup: base.output(z.void()),
    /** Copies what a bug report needs to the clipboard: versions, the system and the end of the log. */
    copyDiagnostics: base.output(z.void()),
    /** Quits the app, for a start-up problem that leaves nothing to open. */
    quit: base.output(z.void())
};
