import { ManifestInfoSchema } from '@michigo/core/schemas';

import { base } from './base';

export const manifest = {
    /** The Reference data that the Manifest offers. The address is a setting, `manifestUrl`. */
    get: base.output(ManifestInfoSchema)
};
