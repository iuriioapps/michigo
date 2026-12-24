import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';

import { MichigoError } from '@michigo/core';
import { CoverageSchema, ProjectCoverageSchema, SourceCoverageSchema } from '@michigo/core/schemas';
import type { CoverageStore } from '@michigo/vocab';

import { createSettingsStore } from '../settings/store';

// Hundredths of an occurrence, so a target in percent stays a whole number. JavaScript binds every number
// as a REAL, which would not round the division below.
const MISSING = '(CAST(:target AS INTEGER) * total - 100 * source_counts.known)';

// Both queries learn the unknown words from the most frequent one on. A Gap word is one before which
// the target is not reached yet. Of the words that occur equally often in a Source, `source_unknown`
// says how many there are, and the division how many of them the rest needs, rounded up.
const SOURCES = `
    SELECT sources.id, words, known_words AS knownWords, unrecognized,
        ifnull(100.0 * source_counts.known / total, 0) AS percent,
        ifnull((
            SELECT sum(min(words, (${MISSING} - before + 100 * count - 1) / (100 * count)))
            FROM (
                SELECT count, words, 100 * ifnull(sum(count * words) OVER (
                    ORDER BY count DESC ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
                ), 0) AS before
                FROM source_unknown WHERE source_unknown.source_key = sources.key
            )
            WHERE before < ${MISSING}
        ), 0) AS gapWords
    FROM sources JOIN source_counts ON source_key = key
`;

const GAP_WORDS = (weight: 'count' | 'share', of: 'project' | 'group') => `
    WITH ranked AS (
        SELECT word_id, ifnull(known, 0) AS known, sum(iif(known, 0, ${weight})) OVER (
            ORDER BY count DESC, ${of}_words.id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
        ) AS before
        FROM ${of}_words LEFT JOIN words ON words.id = word_id WHERE ${of}_id = :id
    )
    SELECT count(*) AS words, ifnull(sum(known), 0) AS knownWords,
        count(*) FILTER (WHERE word_id = 0) AS unrecognized,
        count(*) FILTER (WHERE NOT known AND ifnull(before, 0) < :missing) AS gapWords
    FROM ranked
`;

// The sum of the shares is not exact, so a target that is reached to this point is reached.
const DIGITS = 1e9;

type Row = Record<string, SQLOutputValue>;

export function createCoverageStore(db: DatabaseSync): CoverageStore {
    const settings = createSettingsStore(db);
    const findProject = db.prepare(
        'SELECT counting, target FROM projects WHERE id = ? AND NOT deleted'
    );
    const projectOf = db.prepare(`
        SELECT target FROM sources JOIN projects ON projects.id = project_id
        WHERE sources.id = ? AND NOT deleted
    `);
    const source = db.prepare(`${SOURCES} WHERE sources.id = :id`);
    const sourcesOfProject = db.prepare(`${SOURCES} WHERE project_id = :id`);
    const SUMS = `count(total) AS sources, ifnull(sum(total), 0) AS total,
        ifnull(sum(known), 0) AS known, ifnull(sum(1.0 * known / total), 0) AS shares`;
    const countsOfProject = db.prepare(`
        SELECT ${SUMS} FROM sources JOIN source_counts ON source_key = key WHERE project_id = ?
    `);
    // With the groups that have no Source.
    const countsOfGroups = (of: 'project_id' | 'id') =>
        db.prepare(`
        SELECT id, ${SUMS} FROM source_groups
            LEFT JOIN source_places ON group_id = id
            LEFT JOIN source_counts ON source_counts.source_key = source_places.source_key
        WHERE ${of} = ? GROUP BY id
    `);
    const countsOfProjectGroups = countsOfGroups('project_id');
    const countsOfGroup = countsOfGroups('id');
    const projectOfGroup = db.prepare(`
        SELECT counting, target FROM source_groups JOIN projects ON projects.id = project_id
        WHERE source_groups.id = ? AND NOT deleted
    `);
    const gapWords = {
        project: {
            pooled: db.prepare(GAP_WORDS('count', 'project')),
            average: db.prepare(GAP_WORDS('share', 'project'))
        },
        group: {
            pooled: db.prepare(GAP_WORDS('count', 'group')),
            average: db.prepare(GAP_WORDS('share', 'group'))
        }
    };
    const setCounting = db.prepare('UPDATE projects SET counting = ? WHERE id = ?');
    const setTarget = db.prepare('UPDATE projects SET target = ? WHERE id = ?');

    /** The nearest target that is set: on the Project, or for all of Michigo. */
    async function targetOf(project: Row | undefined) {
        const own = project?.['target'];

        return typeof own === 'number'
            ? { target: own, targetSetOn: 'project' }
            : { target: (await settings.get()).coverageTarget, targetSetOn: 'global' };
    }

    /** Of several Sources together. */
    function coverageOf(
        of: 'project' | 'group',
        id: string,
        project: Row | undefined,
        target: number,
        counts: Row | undefined
    ) {
        const isAverage = project?.['counting'] === 'average';
        // Every Source counts as 1 in the average, and as its number of words in the pool.
        const whole = Number(counts?.[isAverage ? 'sources' : 'total']);
        const known = Number(counts?.[isAverage ? 'shares' : 'known']);
        const missing = (target * whole) / 100 - known - 1 / DIGITS;

        return {
            ...gapWords[of][isAverage ? 'average' : 'pooled'].get({ id, missing }),
            percent: Math.round(((100 * known) / (whole || 1)) * DIGITS) / DIGITS
        };
    }

    return {
        async ofProject(id) {
            const project = findProject.get(id);

            if (project === undefined) {
                throw new MichigoError('project.notFound');
            }
            const target = await targetOf(project);
            const counts = countsOfProject.get(id);

            return ProjectCoverageSchema.parse({
                ...coverageOf('project', id, project, target.target, counts),
                ...target,
                sources: counts?.['sources'],
                counting: project['counting']
            });
        },
        async ofSource(id) {
            const project = projectOf.get(id);

            if (project === undefined) {
                throw new MichigoError('source.notFound');
            }
            const target = await targetOf(project);

            return CoverageSchema.parse({
                ...source.get({ id, target: target.target }),
                ...target
            });
        },
        async ofGroup(id) {
            const project = projectOfGroup.get(id);

            if (project === undefined) {
                throw new MichigoError('source.groupGone');
            }
            const target = await targetOf(project);

            return CoverageSchema.parse({
                ...coverageOf('group', id, project, target.target, countsOfGroup.get(id)),
                ...target
            });
        },
        async inProject(id) {
            const project = findProject.get(id);
            const target = await targetOf(project);
            const groups = countsOfProjectGroups.all(id).map(counts => ({
                id: counts['id'],
                ...coverageOf('group', String(counts['id']), project, target.target, counts)
            }));

            return [...sourcesOfProject.all({ id, target: target.target }), ...groups].map(row =>
                SourceCoverageSchema.parse({ ...row, ...target })
            );
        },
        async setOptions({ projectId, counting, target }) {
            if (counting !== undefined) {
                setCounting.run(counting, projectId);
            }
            if (target !== undefined) {
                setTarget.run(target, projectId);
            }
        }
    };
}
