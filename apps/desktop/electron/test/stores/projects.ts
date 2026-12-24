import type { Project } from '@michigo/core/schemas';
import type { Stores } from '@michigo/storage';

export function createTestProjectStore(): Stores['projects'] {
    const projects: Project[] = [];

    return {
        list: async () => [...projects],
        create: async ({ name }) => {
            const project = {
                id: crypto.randomUUID(),
                name,
                createdAt: Temporal.Now.instant().epochMilliseconds
            };
            projects.push(project);

            return project;
        },
        rename: async ({ id, name }) => {
            const project = projects.find(candidate => candidate.id === id);
            if (project !== undefined) {
                project.name = name;
            }
        },
        delete: async id => {
            projects.splice(0, Infinity, ...projects.filter(project => project.id !== id));
        }
    };
}
