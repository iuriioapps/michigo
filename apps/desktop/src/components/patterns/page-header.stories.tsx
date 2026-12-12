import { Ellipsis, Plus, Type } from 'lucide-react';
import { fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Button } from '../ui/button';
import { CoverageMeter, type CoverageMeterProps } from './coverage-meter';
import { PageHeader } from './page-header';

// The preview draws every story in light and dark, so each landmark appears twice. In the app
// the header sits inside <main>, where it is no banner.
const parameters = {
    a11y: {
        config: {
            rules: [
                { id: 'landmark-unique', enabled: false },
                { id: 'landmark-no-duplicate-banner', enabled: false }
            ]
        }
    }
};

const meta = preview.meta({ component: PageHeader, parameters });

const coverage: CoverageMeterProps = {
    open: false,
    onOpenChange: fn(),
    scope: { kind: 'project', sources: 28, average: false },
    coverage: 87.4,
    knownWords: 3707,
    totalWords: 4812,
    target: 95,
    targetSetOn: 'global',
    wordsLeft: 214,
    onShowGapWords: fn(),
    onChangeTarget: fn()
};

export const ListPage = meta.story({
    args: {
        title: 'Projects',
        description: '3 Projects, 31 Sources',
        actions: (
            <Button variant="primary">
                <Plus aria-hidden />
                New Project
            </Button>
        )
    }
});

export const Project = meta.story({
    args: {
        title: '星降る森の旅人',
        titleLang: 'ja',
        breadcrumb: [
            <a key="projects" href="#projects">
                Projects
            </a>
        ],
        meter: <CoverageMeter {...coverage} />
    }
});

export const Source = meta.story({
    args: {
        title: '旅のメモ 第1巻',
        titleLang: 'ja',
        density: 'reader',
        meta: 'Text',
        breadcrumb: [
            <a key="projects" href="#projects">
                Projects
            </a>,
            <a key="project" href="#project" lang="ja">
                星降る森の旅人
            </a>,
            <span key="group">Ungrouped</span>
        ],
        meter: (
            <CoverageMeter
                {...coverage}
                scope={{ kind: 'source' }}
                coverage={85.9}
                knownWords={563}
                totalWords={655}
                wordsLeft={22}
            />
        ),
        readingOptions: (
            <Button icon={32} aria-label="Reading options" title="Reading options">
                <Type aria-hidden />
            </Button>
        ),
        sourceMenu: (
            <Button icon={32} aria-label="Source menu" title="Source menu" aria-haspopup="menu">
                <Ellipsis aria-hidden />
            </Button>
        )
    }
});

export const Settings = meta.story({ args: { title: 'Settings' } });

/** A narrow window: the meter and the buttons wrap under a long title, which truncates. */
export const NarrowLongTitle = meta.story({
    args: {
        ...Source.input.args,
        title: '旅のメモ 第1巻 星降る森を越えて風の図書館へ向かう長い旅の記録'
    },
    decorators: [Story => <div className="w-150">{Story()}</div>]
});
