import preview from '../../../.storybook/preview';
import { tabClasses, Tabs } from './tabs';

// The preview draws every story in light and dark, so each nav landmark appears twice.
const parameters = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } };

const meta = preview.meta({ component: Tabs, parameters });

// Plain anchors with `aria-current`, as a router `<Link>` renders; hover and focus are live.
export const ProjectTabs = meta.story({
    render: () => (
        <Tabs aria-label="Project">
            <a className={tabClasses} href="#s">
                Sources
            </a>
            <a className={tabClasses} href="#w" aria-current="page">
                Words
            </a>
            <a className={tabClasses} href="#g">
                Grammar
            </a>
            <a className={tabClasses} href="#l">
                Lists
            </a>
            <a className={tabClasses} href="#t">
                Settings
            </a>
        </Tabs>
    )
});

export const SourceTabs = meta.story({
    render: () => (
        <Tabs aria-label="Source">
            <a className={tabClasses} href="#r" aria-current="page">
                Reader
            </a>
            <a className={tabClasses} href="#w">
                Words
            </a>
            <a className={tabClasses} href="#g">
                Grammar
            </a>
        </Tabs>
    )
});

/** A narrow window: the tab row scrolls sideways instead of wrapping. */
export const Narrow = meta.story({
    decorators: [Story => <div className="w-60">{Story()}</div>],
    render: ProjectTabs.input.render
});
