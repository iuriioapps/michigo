// shortcut: fixture data, until the Add Source feature reads the dropped files in main.

export type ImportFormat = 'srt' | 'ass' | 'vtt' | 'lrc' | 'txt';

export interface ImportFile {
    id: string;
    name: string;
    format: ImportFormat;
    /** Unticked at first: the file is in the Project already, or twice in the selection. */
    warning?: 'alreadyImported' | 'sameFile';
    /** The folder under the dropped one, for a drop on a group row. */
    folder?: string;
}

export interface ImportGroup {
    id: string;
    /** A group's name, or undefined for Ungrouped. */
    name?: string;
    /** An existing group is reused; a new one takes the folder's name. */
    status: 'existing' | 'new' | 'ungrouped';
    files: ImportFile[];
    /** Files the preview counts but does not list. */
    more: number;
}

/** What Choose files or a drop on the Import button reads: folders become groups. */
export const importPreview: ImportGroup[] = [
    {
        id: 'season-1',
        name: 'Season 1',
        status: 'existing',
        more: 0,
        files: [
            { id: 'a1', name: 'hoshi_s01e01', format: 'srt', warning: 'alreadyImported' },
            { id: 'a2', name: 'hoshi_s01e05', format: 'srt' },
            { id: 'a3', name: 'hoshi_s01e06', format: 'ass' }
        ]
    },
    {
        id: 'season-3',
        name: 'Season 3',
        status: 'new',
        more: 42,
        files: [
            { id: 'b1', name: 'hoshi_s03e01', format: 'srt' },
            { id: 'b2', name: 'hoshi_s03e01 (copy)', format: 'srt', warning: 'sameFile' }
        ]
    },
    {
        id: 'ungrouped',
        status: 'ungrouped',
        more: 0,
        files: [{ id: 'c1', name: 'ed_hoshizora', format: 'lrc' }]
    }
];

/** What a drop on a group row reads: every file goes to that group. */
export const groupDrop: ImportFile[] = [
    { id: 'd1', name: 'hoshi_s01e07', format: 'srt' },
    { id: 'd2', name: 'hoshi_s01e08', format: 'srt', folder: 'extras' },
    { id: 'd3', name: 'hoshi_s01e09', format: 'srt', folder: 'extras/ova' }
];

export const skippedFiles: { name: string; reason: 'format' | 'empty' }[] = [
    { name: 'cover.jpg', reason: 'format' },
    { name: 'notes.docx', reason: 'format' },
    { name: 'thumbs.db', reason: 'format' },
    { name: 'hoshi_s01e04.mkv', reason: 'format' },
    { name: 'hoshi_s02e00.srt', reason: 'empty' }
];
