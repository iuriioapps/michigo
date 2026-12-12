import { z } from 'zod';

import { base } from './base';

/** A folder path the learner picked, or null when the dialog was canceled. */
const PickedFolderSchema = z.object({ path: z.string().nullable() });

export const folders = {
    /** Where Michigo keeps its data, to show in Settings. */
    data: base.output(z.object({ path: z.string() })),
    /** Opens the data folder in the system's file manager. */
    showData: base.output(z.void()),
    /** Opens the log folder in the system's file manager. */
    showLogs: base.output(z.void()),
    /** Asks for a folder in the system dialog, which can also create one. */
    choose: base.output(PickedFolderSchema)
};
