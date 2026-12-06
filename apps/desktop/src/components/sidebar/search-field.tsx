import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { SearchField as SearchInput } from '@/components/ui/search-field';

export interface SearchFieldProps {
    collapsed?: boolean;
    /** Collapsed, the field becomes a button that widens the rail to reveal it. */
    onExpand?: () => void;
}

/**
 * Non-functional for now: there is nothing to search yet. It exists because the
 * sidebar reads wrong without it, and it gives the eventual command palette an
 * obvious place to attach.
 */
export function SearchField({ collapsed = false, onExpand }: SearchFieldProps) {
    const { t } = useTranslation();

    if (collapsed) {
        return (
            <div className="flex justify-center">
                <Button
                    variant="ghost"
                    icon={28}
                    aria-label={t('sidebar.search')}
                    title={t('sidebar.search')}
                    onClick={onExpand}
                >
                    <Search />
                </Button>
            </div>
        );
    }

    return (
        <SearchInput
            type="search"
            placeholder={t('sidebar.search')}
            aria-label={t('sidebar.search')}
            hint={t('sidebar.searchShortcut')}
            surface="side"
            className="mx-3"
        />
    );
}
