import preview from '../../../.storybook/preview';
import { Meta } from './meta';
import { SectionNav, SectionNavCount, sectionNavItemClasses, SectionNavLabel } from './section-nav';

// The preview draws every story in light and dark, so each nav landmark appears twice.
const parameters = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } };

const meta = preview.meta({ component: SectionNav, parameters });

const settings = ['General', 'Reference data', 'Audio Sources', 'Anki', 'Backup', 'About'];

// Plain anchors with `aria-current`, as a router `<Link>` renders; hover and focus are live.
export const Settings = meta.story({
    render: () => (
        <SectionNav aria-label="Settings" className="w-50">
            {settings.map((section, index) => (
                <a
                    key={section}
                    className={sectionNavItemClasses}
                    href={`#${section}`}
                    aria-current={index === 0 ? 'page' : undefined}
                >
                    <span>{section}</span>
                </a>
            ))}
        </SectionNav>
    )
});

export const LabelsCountsAndMeta = meta.story({
    render: () => (
        <SectionNav aria-label="Word Lists" className="w-60">
            <SectionNavLabel>Global</SectionNavLabel>
            <a className={sectionNavItemClasses} href="#n" aria-current="page">
                <span>Names</span>
                <SectionNavCount>86</SectionNavCount>
            </a>
            <a className={sectionNavItemClasses} href="#s">
                <span>Stopwords</span>
                <SectionNavCount>41</SectionNavCount>
            </a>
            <a className={sectionNavItemClasses} href="#c">
                <span>Cooking</span>
                <SectionNavCount>12</SectionNavCount>
            </a>
            <SectionNavLabel>Projects</SectionNavLabel>
            <a className={sectionNavItemClasses} href="#m">
                <span>Magic-related words</span>
                <Meta lang="ja">星降る森の旅人</Meta>
            </a>
            <a className={sectionNavItemClasses} href="#j">
                <span>Journey words</span>
                <Meta lang="ja">風の図書館</Meta>
            </a>
        </SectionNav>
    )
});

/** A long label truncates instead of pushing the count out. */
export const LongLabel = meta.story({
    render: () => (
        <SectionNav aria-label="Word Lists" className="w-50">
            <a className={sectionNavItemClasses} href="#l" aria-current="page">
                <span>Words from the second season of the travel diary</span>
                <SectionNavCount>1,204</SectionNavCount>
            </a>
        </SectionNav>
    )
});
