import preview from '../../../.storybook/preview';
import { Breadcrumb } from './breadcrumb';

// The preview draws every story in light and dark, so each nav landmark appears twice.
const parameters = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } };

const meta = preview.meta({ component: Breadcrumb, parameters });

export const OneLevel = meta.story({
    render: () => (
        <Breadcrumb aria-label="Breadcrumb">
            <a href="#p">Projects</a>
        </Breadcrumb>
    )
});

// Hover and focus are live.
export const SeveralLevels = meta.story({
    render: () => (
        <Breadcrumb aria-label="Breadcrumb">
            <a href="#p">Projects</a>
            <a href="#f" lang="ja">
                葬送のフリーレン
            </a>
            <span>Ungrouped</span>
        </Breadcrumb>
    )
});
