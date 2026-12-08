import type { TFunction } from 'i18next';

import { errorCode } from './error-code';

/**
 * The sentence for a failed folder action: the expected `folders.open` has its own, and any
 * other failure shows its code.
 */
export function folderErrorText(t: TFunction, error: unknown): string {
    const code = errorCode(error);

    return code === 'folders.open' ? t('errors.folders.open') : t('errors.inline', { code });
}
