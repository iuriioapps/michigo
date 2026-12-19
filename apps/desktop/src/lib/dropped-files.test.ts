import { describe, expect, it } from 'vitest';

import { droppedFiles } from './dropped-files';

describe('droppedFiles', () => {
    it('keeps the files of a drop and leaves out text dragged along', () => {
        const transfer = new DataTransfer();

        transfer.items.add('https://example.org/episode', 'text/uri-list');
        transfer.items.add(new File(['テキスト'], 'hoshi_s01e07.srt'));
        transfer.items.add('a note', 'text/plain');
        transfer.items.add(new File([], 'empty.srt'));

        const { files, folders } = droppedFiles(transfer.items);

        expect(files.map(file => file.name)).toEqual(['hoshi_s01e07.srt', 'empty.srt']);
        expect(folders).toBe(0);
    });

    it('counts a dropped folder instead of reading it as a file', () => {
        const file = new File(['雪'], 'notes.txt');
        const { files, folders } = droppedFiles([
            // Chromium hands a folder over as an empty File too.
            {
                kind: 'file',
                getAsFile: () => new File([], 'Season 1'),
                webkitGetAsEntry: () => ({ isDirectory: true })
            },
            {
                kind: 'file',
                getAsFile: () => file,
                webkitGetAsEntry: () => ({ isDirectory: false })
            },
            { kind: 'string', getAsFile: () => null, webkitGetAsEntry: () => null }
        ]);

        expect(files).toEqual([file]);
        expect(folders).toBe(1);
    });
});
