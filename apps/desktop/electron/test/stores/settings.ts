import { DEFAULT_SETTINGS, type Settings } from '@michigo/core/schemas';
import type { Stores } from '@michigo/storage';

export function createTestSettingsStore(): Stores['settings'] {
    let settings: Settings = DEFAULT_SETTINGS;

    return {
        get: async () => settings,
        set: async changes => {
            settings = { ...settings, ...changes };
        }
    };
}
