import { Link, Outlet, createFileRoute, linkOptions, useLocation } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/patterns/page-header';
import { SettingsLayout } from '@/components/patterns/settings-layout';
import { SectionNav, sectionNavItemClasses } from '@/components/ui/section-nav';

export const Route = createFileRoute('/settings')({ component: SettingsPage });

const sections = linkOptions([
    { to: '/settings/general', label: 'general' },
    { to: '/settings/reference', label: 'reference' },
    { to: '/settings/audio', label: 'audio' },
    { to: '/settings/anki', label: 'anki' },
    { to: '/settings/backup', label: 'backup' },
    { to: '/settings/about', label: 'about' }
]);

/** Settings: the Section nav beside the section's groups. */
function SettingsPage() {
    const { t } = useTranslation();
    const pathname = useLocation({ select: location => location.pathname });

    return (
        <div className="flex h-full flex-col">
            <PageHeader title={t('settings.title')} />
            {/* The padding keeps focus rings inside the scroll box, which clips at its edges. */}
            <SettingsLayout
                // Anki puts its card format beside the rest, so it takes the full width.
                width={pathname === '/settings/anki' ? 'full' : 'narrow'}
                className="min-h-0 flex-1 overflow-y-auto px-8 pb-8"
                nav={
                    <SectionNav aria-label={t('settings.sectionsLabel')}>
                        {sections.map(({ label, ...section }) => (
                            <Link key={section.to} {...section} className={sectionNavItemClasses}>
                                <span>{t(`settings.sections.${label}`)}</span>
                            </Link>
                        ))}
                    </SectionNav>
                }
            >
                <Outlet />
            </SettingsLayout>
        </div>
    );
}
