import { describe, expect, it } from 'vitest';

import { refusalOf } from './refusal';

const file = (name: string, size = 1000) => ({ name, size });

describe('refusalOf', () => {
    it('lets a selection within the limits through', () => {
        expect(refusalOf([file('a.srt'), file('b.zip')])).toBeUndefined();
    });

    it('refuses an archive other than zip first', () => {
        expect(refusalOf([file('a.srt'), file('season.rar', 30_000_000)])).toEqual({
            kind: 'archive',
            file: 'season.rar'
        });
    });

    it('refuses more than 2,000 files, more than 1 GB, and a file over 20 MB', () => {
        expect(refusalOf(Array.from({ length: 2001 }, (_, i) => file(`${i}.srt`)))).toEqual({
            kind: 'tooMany'
        });
        expect(
            refusalOf(Array.from({ length: 60 }, (_, i) => file(`${i}.srt`, 19_000_000)))
        ).toEqual({
            kind: 'tooLarge'
        });
        expect(refusalOf([file('all.zip', 21 * 1024 * 1024)])).toEqual({
            kind: 'fileTooLarge',
            file: 'all.zip'
        });
    });

    it('refuses one empty file but not an empty file among others', () => {
        expect(refusalOf([file('broken.srt', 0)])).toEqual({
            kind: 'unreadable',
            file: 'broken.srt'
        });
        expect(refusalOf([file('broken.srt', 0), file('a.srt')])).toBeUndefined();
    });

    it('leaves a dropped folder to its import', () => {
        expect(refusalOf([], 1)).toBeUndefined();
        expect(refusalOf([file('notes.txt', 0)], 1)).toBeUndefined();
    });
});
