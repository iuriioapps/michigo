import type { UseQueryResult } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { errorCode } from '@/lib/error-code';

type Reading = Pick<UseQueryResult, 'isError' | 'error' | 'isFetching' | 'refetch'>;

/**
 * Says that a read failed, with its code and a retry. Nothing while the read is fine. Several reads
 * of one screen share the line, and the retry repeats each one that failed.
 */
export function LoadError({ query }: { query: Reading | readonly Reading[] }) {
    const { t } = useTranslation();
    const failed = [query].flat().filter(({ isError }) => isError);
    const [first] = failed;
    const isFetching = failed.some(one => one.isFetching);

    return first === undefined ? null : (
        <div role="alert" className="flex items-center gap-4">
            <p className="text-sm text-danger">
                {t('errors.inline', { code: errorCode(first.error) })}
            </p>
            <Button
                aria-disabled={isFetching || undefined}
                aria-busy={isFetching || undefined}
                onClick={event => {
                    if (!isFetching) {
                        // The button goes with the message, and the focus must not leave an open dialog.
                        event.currentTarget
                            .closest<HTMLElement>('[role="dialog"], [role="alertdialog"]')
                            ?.focus();
                        for (const { refetch } of failed) {
                            void refetch();
                        }
                    }
                }}
            >
                {t('routes.tryAgain')}
            </Button>
        </div>
    );
}
