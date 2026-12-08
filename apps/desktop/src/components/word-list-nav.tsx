import { Link } from '@tanstack/react-router';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';

import {
    SectionNav,
    SectionNavCount,
    SectionNavLabel,
    sectionNavItemClasses
} from '@/components/ui/section-nav';
import type { FakeList } from '@/fake/lists';
import { textLang } from '@/lib/lang';

export interface WordListGroup {
    id: string;
    heading: string;
    lists: FakeList[];
}

/** A list's name: Names and Stopwords from the catalog, a custom list its own. */
export function useListName(): (list: FakeList) => string {
    const { t } = useTranslation();

    return list => (list.kind === 'custom' ? (list.name ?? '') : t(`lists.builtIn.${list.kind}`));
}

/**
 * The Word Lists grouped by owner, each linking to its list. `to` builds the link, as the global
 * screen and a Project's Lists tab have their own routes.
 */
export function WordListNav({
    groups,
    link
}: {
    groups: readonly WordListGroup[];
    link: (list: FakeList) =>
        | { to: '/lists/$listId'; params: { listId: string } }
        | {
              to: '/projects/$projectId/lists/$listId';
              params: { projectId: string; listId: string };
          };
}) {
    const { t } = useTranslation();
    const name = useListName();

    return (
        <SectionNav
            aria-label={t('lists.nav')}
            className="w-60 flex-none overflow-y-auto border-r border-base pr-4"
        >
            {/* Fragments, so only the first label drops its top space. */}
            {groups.map(group => (
                <Fragment key={group.id}>
                    <SectionNavLabel lang={textLang(group.heading)}>
                        {group.heading}
                    </SectionNavLabel>
                    {group.lists.map(list => (
                        <Link key={list.id} {...link(list)} className={sectionNavItemClasses}>
                            <span lang={textLang(name(list))}>{name(list)}</span>
                            {list.kind === 'custom' ? null : (
                                <span className="text-[13px] font-normal text-muted">
                                    {t('lists.builtInBadge')}
                                </span>
                            )}
                            <SectionNavCount>
                                {t('lists.count', { value: list.wordIds.length })}
                            </SectionNavCount>
                        </Link>
                    ))}
                </Fragment>
            ))}
        </SectionNav>
    );
}
