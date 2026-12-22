import { describe, expect, it } from 'vitest';

import { CreateProjectInputSchema, PROJECT_NAME_MAX_LENGTH, ProjectSchema } from './schemas';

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
