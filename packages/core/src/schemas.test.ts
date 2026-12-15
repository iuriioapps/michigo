import { describe, expect, it } from 'vitest';

import { CreateProjectInputSchema, ProjectSchema } from './schemas';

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

    it('rejects an over-long name', () => {
        expect(CreateProjectInputSchema.safeParse({ name: 'a'.repeat(201) }).success).toBe(false);
    });

    it('rejects anything that is not an object with a string name', () => {
        expect(CreateProjectInputSchema.safeParse({ name: 42 }).success).toBe(false);
        expect(CreateProjectInputSchema.safeParse(null).success).toBe(false);
    });
});

describe('ProjectSchema', () => {
    const project = { id: '0b6c2d2e-4f1a-4c4e-9d3b-2f6a1e8c9d10', name: 'Starfall' };

    it('takes createdAt as integer epoch milliseconds', () => {
        expect(ProjectSchema.safeParse({ ...project, createdAt: 1_790_294_400_000 }).success).toBe(
            true
        );
    });

    it('rejects an ISO string, a fraction and a negative createdAt', () => {
        for (const createdAt of ['2026-09-25T00:00:00Z', 1.5, -1]) {
            expect(ProjectSchema.safeParse({ ...project, createdAt }).success).toBe(false);
        }
    });
});
