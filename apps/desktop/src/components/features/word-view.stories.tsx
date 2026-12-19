import preview from '../../../.storybook/preview';
import { Toaster } from '@/components/ui/toast';
import { projects } from '@/fake/projects';
import { sourcesOf } from '@/fake/sources';
import { wordsIn } from '@/fake/words';

import { WordView } from './word-view';

const ids = projects.flatMap(project => sourcesOf(project.id).map(source => source.id));
const hoshi = sourcesOf('hoshi').map(source => source.id);

// Too wide for light and dark side by side, so each story takes one theme.
const meta = preview.meta({
    component: WordView,
    decorators: [
        Story => <Toaster>{Story()}</Toaster>,
        Story => <div className="flex h-90 flex-col">{Story()}</div>
    ],
    args: {
        view: 'wordBank',
        rows: wordsIn(ids, ids),
        defaultKnown: 'all',
        defaultSort: { id: 'sources', desc: true },
        properties: ['partOfSpeech', 'wordList', 'names', 'kind', 'jlpt', 'frequency'],
        actions: ['markKnown', 'markUnknown', 'addToWordList', 'addToCardQueue', 'delete'],
        className: 'min-h-0 flex-1'
    }
});

export const WordBank = meta.story({ parameters: { themes: 'light' } });

export const ProjectGapWords = meta.story({
    parameters: { themes: 'dark' },
    args: {
        view: 'project',
        rows: wordsIn(hoshi, hoshi),
        defaultKnown: 'unknown',
        defaultSort: { id: 'occurrences', desc: true },
        target: 95,
        properties: ['partOfSpeech', 'wordList', 'names', 'kind', 'jlpt', 'frequency'],
        actions: ['markKnown', 'addToWordList', 'addToCardQueue']
    }
});
