import { describe, expect, it } from 'vitest';

import { refusalOf } from './refusal';

const file = (name: string, size = 10) => ({ name, size });

describe('refusalOf', () => {
    it('lets files, folders and zips through, however large they are', () => {
        expect(refusalOf([file('a.srt'), file('b.zip', 30_000_000)], 1)).toBeUndefined();
        expect(refusalOf([], 1)).toBeUndefined();
    });

    it('names an archive that Michigo cannot open', () => {
        expect(refusalOf([file('a.srt'), file('season.rar')])).toEqual({
            kind: 'archive',
            file: 'season.rar'
        });
    });

    it('counts files and folders against the limit', () => {
        const files = Array.from({ length: 2000 }, (_, i) => file(`${i}.srt`));

        expect(refusalOf(files)).toBeUndefined();
        expect(refusalOf(files, 1)).toEqual({ kind: 'tooMany' });
    });

    it('refuses an empty file only when it is alone', () => {
        expect(refusalOf([file('broken.srt', 0)])).toEqual({
            kind: 'unreadable',
            file: 'broken.srt'
        });
        expect(refusalOf([file('broken.srt', 0), file('a.srt')])).toBeUndefined();
        expect(refusalOf([file('broken.srt', 0)], 1)).toBeUndefined();
    });
});
