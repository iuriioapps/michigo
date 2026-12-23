import { SettingsSchema } from '@michigo/core/schemas';
import { z } from 'zod';

import { base } from './base';

export const settings = {
    get: base.output(SettingsSchema),
    /** Saves the given settings and applies them at once. */
    set: base.input(SettingsSchema.partial()).output(z.void())
};
