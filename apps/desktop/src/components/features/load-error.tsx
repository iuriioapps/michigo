import type { UseQueryResult } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { errorCode } from '@/lib/error-code';

/** Says that a read failed, with its code and a retry. Nothing while the read is fine. */
export function LoadError({
    query
}: {
    query: Pick<UseQueryResult, 'isError' | 'error' | 'isFetching' | 'refetch'>;
}) {
    const { t } = useTranslation();

    return query.isError ? (
        <div role="alert" className="flex items-center gap-4">
            <p className="text-sm text-danger">
                {t('errors.inline', { code: errorCode(query.error) })}
            </p>
            <Button
                aria-disabled={query.isFetching || undefined}
                aria-busy={query.isFetching || undefined}
                onClick={() => {
                    if (!query.isFetching) {
                        void query.refetch();
                    }
                }}
            >
                {t('routes.tryAgain')}
            </Button>
        </div>
    ) : null;
}
