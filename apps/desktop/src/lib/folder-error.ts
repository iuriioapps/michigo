import type { TFunction } from 'i18next';

import { errorCode } from './error-code';

/**
 * The sentence for a failed folder action: the expected `folders.open` has its own, and any
 * other failure shows its code. It offers no retry: a folder that was moved or deleted opens no
 * better the second time, and the button that failed is right there.
 */
export function folderErrorText(t: TFunction, error: unknown): string {
    const code = errorCode(error);

    return code === 'folders.open' ? t('errors.folders.open') : t('errors.inline', { code });
}
