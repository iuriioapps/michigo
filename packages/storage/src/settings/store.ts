import type { DatabaseSync } from 'node:sqlite';

import type { SettingsStore } from '@michigo/core';
import { type Settings, ThemeSchema } from '@michigo/core/schemas';
import { z } from 'zod';

// A setting that was never changed, or that cannot be read, gets its default and leaves the others.
const SavedSchema: z.ZodType<Settings> = z.object({ theme: ThemeSchema.catch('system') });

export function createSettingsStore(db: DatabaseSync): SettingsStore {
    const read = db.prepare('SELECT value FROM settings');
    const patch = db.prepare('UPDATE settings SET value = json_patch(value, ?)');

    return {
        async get() {
            return SavedSchema.parse(JSON.parse(String(read.get()?.['value'])));
        },
        async set(changes) {
            patch.run(JSON.stringify(changes));
        }
    };
}
