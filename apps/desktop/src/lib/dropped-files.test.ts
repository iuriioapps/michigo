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
});
