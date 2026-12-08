// shortcut: fixture data until the Source and Coverage features read it from main.
// Every title is invented, because the repository is public.

/** How a Source came in; the screens name it through the catalog. */
export type SourceFormat = 'srt' | 'ass' | 'vtt' | 'lrc' | 'txt' | 'pasted';

export interface FakeCounts {
    words: number;
    unknown: number;
    /** Percent of Known Occurrences. */
    coverage: number;
    /** Gap words left to reach the target; 0 once it is reached. */
    gapWords: number;
}

export interface FakeSource extends FakeCounts {
    id: string;
    title: string;
    format: SourceFormat;
    /** Subtitles and lyrics read as numbered Lines, text as prose. */
    layout: 'lines' | 'prose';
    /** Words that occur in no other Source, are not Known and were never touched. */
    orphanWords: number;
}

export interface FakeGroup extends FakeCounts {
    id: string;
    name: string;
    collapsed: boolean;
    sources: FakeSource[];
}

export interface FakeProjectSources {
    groups: FakeGroup[];
    ungrouped: FakeSource[];
}

function source(
    id: string,
    title: string,
    format: SourceFormat,
    [words, unknown, coverage, gapWords]: [number, number, number, number]
): FakeSource {
    const layout = format === 'txt' || format === 'pasted' ? 'prose' : 'lines';

    const orphanWords = Math.round(unknown / 3);

    return { id, title, format, layout, words, unknown, coverage, gapWords, orphanWords };
}

export const projectSources: Record<string, FakeProjectSources> = {
    hoshi: {
        groups: [
            {
                id: 'season-1',
                name: 'Season 1',
                collapsed: false,
                words: 2310,
                unknown: 498,
                coverage: 88.6,
                gapWords: 96,
                sources: [
                    source('s1e01', '第1話 長い旅のあと', 'srt', [642, 88, 91.2, 31]),
                    source('s1e02', '第2話 魔法の花畑', 'srt', [701, 104, 89.5, 40]),
                    source('s1e03', '第3話 古い村の雪', 'ass', [588, 41, 96.3, 0]),
                    source('s1e04', '第4話 森の図書館', 'vtt', [612, 97, 87.8, 37])
                ]
            },
            {
                id: 'season-2',
                name: 'Season 2',
                collapsed: true,
                words: 1644,
                unknown: 455,
                coverage: 85.1,
                gapWords: 108,
                sources: [
                    source('s2e01', '第11話 北の関所', 'srt', [590, 160, 84.9, 41]),
                    source('s2e02', '第12話 静かな湖', 'srt', [544, 141, 86.2, 33]),
                    source('s2e03', '第13話 雨の日の約束', 'srt', [611, 154, 84.4, 34])
                ]
            }
        ],
        ungrouped: [
            source('notes-1', '旅のメモ 第1巻', 'pasted', [655, 92, 85.9, 22]),
            source('op', 'OP 夜明けの道', 'lrc', [96, 27, 74, 19])
        ]
    },
    kaze: {
        groups: [],
        ungrouped: [source('kaze-1', '言葉の国', 'txt', [2140, 163, 96.1, 0])]
    },
    jpop: {
        groups: [],
        ungrouped: [
            source('song-1', '夜明けの歌', 'lrc', [214, 66, 72.3, 35]),
            source('song-2', '海辺の歌', 'lrc', [174, 55, 69.4, 29])
        ]
    }
};

/** Every Source of a Project, in table order. */
export function sourcesOf(projectId: string): FakeSource[] {
    const sources = projectSources[projectId];

    return sources === undefined
        ? []
        : [...sources.groups.flatMap(group => group.sources), ...sources.ungrouped];
}

/** A Source and the group it sits in, or undefined when the Project has no such Source. */
export function fakeSource(
    projectId: string,
    sourceId: string
): { source: FakeSource; group: FakeGroup | undefined } | undefined {
    const sources = projectSources[projectId];

    if (sources === undefined) {
        return undefined;
    }
    for (const group of sources.groups) {
        const found = group.sources.find(candidate => candidate.id === sourceId);

        if (found !== undefined) {
            return { source: found, group };
        }
    }
    const found = sources.ungrouped.find(candidate => candidate.id === sourceId);

    return found === undefined ? undefined : { source: found, group: undefined };
}
