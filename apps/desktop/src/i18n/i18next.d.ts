// Ours to edit: `i18next-cli types` writes this file only when it is missing.
import type Resources from './resources';

declare module 'i18next' {
    interface CustomTypeOptions {
        defaultNS: 'translation';
        // Generated from the JSON with literal values, so a missing `{{variable}}` is a type error too.
        resources: Resources;
    }
}
