import type { BatchPlan } from '@michigo/core/schemas';

const file = (path: string, group?: string, hash = path): BatchPlan['files'][number] => {
    const name = path.split('/').at(-1) ?? path;

    return {
        id: path,
        path,
        title: name.replace(/\.\w+$/, ''),
        ...(group === undefined ? {} : { group }),
        format: name.endsWith('.ass') ? 'ass' : name.endsWith('.lrc') ? 'lrc' : 'srt',
        size: 10,
        hash
    };
};

/** What the stub of main plans for a selection of several files, in tests and screens. */
export const importPlan: BatchPlan = {
    files: [
        file('Season 1/hoshi_s01e01.srt', 'Season 1'),
        file('Season 1/hoshi_s01e05.srt', 'Season 1'),
        file('Season 1/hoshi_s01e06.ass', 'Season 1'),
        file('Season 3/extras/hoshi_s03e00.srt', 'Season 3'),
        ...Array.from({ length: 55 }, (_, i) =>
            file(`Season 3/hoshi_s03e${String(i + 1).padStart(2, '0')}.srt`, 'Season 3')
        ),
        file('Season 3/hoshi_s03e55 (copy).srt', 'Season 3', 'Season 3/hoshi_s03e55.srt'),
        file('ed_hoshizora.lrc')
    ],
    skipped: [
        { path: 'cover.jpg', reason: 'format' },
        { path: 'Season 1/hoshi_s01e04.en.srt', reason: 'noJapanese' },
        { path: 'Season 1/hoshi_s01e07.srt', reason: 'unreadable' },
        { path: 'notes.txt', reason: 'tooLong' },
        { path: 'extras.zip/ed.lrc', reason: 'encrypted' },
        { path: 'Season 2', reason: 'link' }
    ]
};

/** The hashes among them that the Project already holds. */
export const alreadyImported = ['Season 1/hoshi_s01e01.srt'];
