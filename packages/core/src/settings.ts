import type { Settings } from './schemas';

/** The app-wide settings. It lives here because no single package owns them. */
export interface SettingsStore {
    get(): Promise<Settings>;
    /** Saves the given settings and leaves the others as they are. */
    set(changes: Partial<Settings>): Promise<void>;
}
