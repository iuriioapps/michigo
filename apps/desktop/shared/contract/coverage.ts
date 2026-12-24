import {
    CoverageOptionsSchema,
    CoverageSchema,
    ProjectCoverageSchema,
    ProjectSchema,
    SourceCoverageSchema,
    SourceGroupSchema,
    SourceSchema
} from '@michigo/core/schemas';
import { z } from 'zod';

import { base } from './base';

export const coverage = {
    ofProject: base.input(ProjectSchema.pick({ id: true })).output(ProjectCoverageSchema),
    ofSource: base.input(SourceSchema.pick({ id: true })).output(CoverageSchema),
    ofGroup: base.input(SourceGroupSchema.pick({ id: true })).output(CoverageSchema),
    /** The Coverage of each Source of a Project. */
    inProject: base
        .input(z.object({ projectId: ProjectSchema.shape.id }))
        .output(z.array(SourceCoverageSchema)),
    /** How a Project counts, and its target. What is left out stays. */
    setOptions: base.input(CoverageOptionsSchema).output(z.void())
};
