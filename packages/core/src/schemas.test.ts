import { describe, expect, it } from 'vitest';

import {
    CreateProjectInputSchema,
    EditWordInputSchema,
    ManifestEntrySchema,
    PROJECT_NAME_MAX_LENGTH,
    ProjectSchema,
    MakeWordInputSchema,
    SettingsSchema,
    kanaOf
} from './schemas';

/**
 * These schemas are the IPC validation boundary. They are pure, so the cheapest
 * honest place to prove they reject bad renderer input is right here, rather
 * than by standing up an Electron process.
 */
describe('CreateProjectInputSchema', () => {
    it('trims surrounding whitespace', () => {
        expect(CreateProjectInputSchema.parse({ name: '  Starfall  ' })).toEqual({
            name: 'Starfall'
        });
    });

    it('rejects a name that is empty or only whitespace', () => {
        expect(CreateProjectInputSchema.safeParse({ name: '' }).success).toBe(false);
        expect(CreateProjectInputSchema.safeParse({ name: '   ' }).success).toBe(false);
    });

    it('takes a name of exactly the limit, counted after trimming', () => {
        const name = 'a'.repeat(PROJECT_NAME_MAX_LENGTH);

        expect(CreateProjectInputSchema.parse({ name: `  ${name}  ` })).toEqual({ name });
    });

    it('rejects a name one character over the limit', () => {
        expect(
            CreateProjectInputSchema.safeParse({ name: 'a'.repeat(PROJECT_NAME_MAX_LENGTH + 1) })
                .success
        ).toBe(false);
    });

    it.each([{ name: 42 }, null, 'Starfall', {}])('rejects %j', input => {
        expect(CreateProjectInputSchema.safeParse(input).success).toBe(false);
    });

    it('drops keys that main assigns, such as id', () => {
        expect(CreateProjectInputSchema.parse({ name: 'Starfall', id: 'x' })).toEqual({
            name: 'Starfall'
        });
    });
});

describe('ProjectSchema', () => {
    const project = { id: '0b6c2d2e-4f1a-4c4e-9d3b-2f6a1e8c9d10', name: 'Starfall' };

    it('takes createdAt as integer epoch milliseconds', () => {
        expect(ProjectSchema.safeParse({ ...project, createdAt: 1_790_294_400_000 }).success).toBe(
            true
        );
    });

    it.each(['2026-09-25T00:00:00Z', 1.5, -1])('rejects a createdAt of %j', createdAt => {
        expect(ProjectSchema.safeParse({ ...project, createdAt }).success).toBe(false);
    });
});

describe('SettingsSchema', () => {
    const { manifestUrl } = SettingsSchema.shape;

    it('takes an https address, or null for the own Manifest', () => {
        expect(manifestUrl.parse('https://example.org/m.json')).toBe('https://example.org/m.json');
        expect(manifestUrl.parse(null)).toBeNull();
    });

    it.each([
        '',
        'garbage',
        'example.org/m.json',
        'https://',
        'http://example.org/m.json',
        'https://me@example.org/m.json',
        'https://me:secret@example.org/m.json'
    ])('refuses the Manifest address %j without throwing', url => {
        expect(manifestUrl.safeParse(url).success).toBe(false);
    });
});

describe('ManifestEntrySchema', () => {
    it('leaves out characters that turn the text direction', () => {
        expect(ManifestEntrySchema.shape.title.parse('\u202Etcid\u200E')).toBe('tcid');
        expect(ManifestEntrySchema.shape.title.safeParse('\u202E').success).toBe(false);
    });
});

describe('MakeWordInputSchema', () => {
    it('leaves out spaces around the text', () => {
        expect(
            MakeWordInputSchema.parse({ kind: 'compound', text: ' 〆 ', reading: ' シメ ' })
        ).toEqual({
            kind: 'compound',
            text: '〆',
            reading: 'シメ'
        });
    });

    it.each(['', ' ', 'abc', '。', 'ア イ', '朝\n夜', '朝\u3000夜', 'あ'.repeat(201)])(
        'refuses %j, which no Source can have as a word',
        text => {
            expect(
                MakeWordInputSchema.safeParse({ kind: 'promoted', text, reading: '' }).success
            ).toBe(false);
        }
    );
});

describe('EditWordInputSchema', () => {
    it.each([
        { id: 0 },
        { id: 1, translation: 'a'.repeat(501) },
        { id: 1, note: 'a'.repeat(5001) },
        { id: 1, reading: 'あ'.repeat(201) },
        { id: 1, partsOfSpeech: ['名詞'] }
    ])('refuses %j', input => {
        expect(EditWordInputSchema.safeParse(input).success).toBe(false);
    });
});

describe('kanaOf', () => {
    it.each([
        ['旅', 'タビ', 'たび'],
        ['リンゴ', 'リンゴ', 'リンゴ'],
        ['凄い', 'スゲー', 'すげー']
    ])('reads %s', (text, reading, kana) => {
        expect(kanaOf({ text, reading })).toBe(kana);
    });
});
