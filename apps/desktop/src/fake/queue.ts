// shortcut: fixture data, until the Card Queue feature reads Queued cards and card formats from main.

import { sourcesOf } from './sources';
import { fakeWord } from './words';

export type QueueStatus = 'ready' | 'known' | 'inAnki' | 'failed';
export type CardFormat = 'expression' | 'reading';

export interface QueuedCard {
    id: string;
    spelling: string;
    reading: string;
    meaning: string;
    /** The Source the card takes its Sentence from, if any. */
    source?: string;
    sentence?: string;
    status: QueueStatus;
}

const [first, second] = sourcesOf('hoshi');
const cards: [string, QueueStatus, string | undefined, string | undefined][] = [
    ['mahoutsukai', 'ready', first?.title, '旅の魔法使いは、小さな村に着いた。'],
    ['mahou', 'ready', first?.title, '魔法の光が森を照らした。'],
    ['kishi', 'ready', undefined, undefined],
    ['tabi', 'inAnki', second?.title, '長い旅が始まる。'],
    ['tegami', 'failed', undefined, undefined],
    ['mura', 'known', second?.title, '村人たちは静かに頭を下げた。'],
    ['bouken', 'ready', first?.title, '冒険の終わりに雪が降った。'],
    ['nakama', 'inAnki', first?.title, '仲間と一緒に歩いた。'],
    ['kisetsu', 'ready', second?.title, undefined],
    ['wasureru', 'ready', undefined, undefined],
    ['sagasu', 'ready', second?.title, '古い地図を探している。'],
    ['yuki', 'ready', first?.title, '雪を見たい。']
];

export const queuedCards: QueuedCard[] = cards.flatMap(([id, status, source, sentence]) => {
    const word = fakeWord(id);

    return word === undefined
        ? []
        : [
              {
                  id,
                  spelling: word.spelling,
                  reading: word.reading ?? word.spelling,
                  meaning: word.meaning ?? '',
                  source,
                  sentence,
                  status
              }
          ];
});

/** The note fields of each card format, in order, as the learner named them in Anki. */
export const cardFields: Record<CardFormat, string[]> = {
    expression: ['Expression', 'Reading', 'Glossary', 'Sentence', 'Audio', 'Sentence audio'],
    reading: ['Reading', 'Glossary', 'Expression', 'Sentence', 'Audio', 'Sentence audio']
};
