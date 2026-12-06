import axe from 'axe-core';

const failing = new Set(['serious', 'critical']);

/**
 * Serious and critical axe violations under `root`, one string per element:
 * the rule id and the element's selector. Contrast included, so the app's CSS must be loaded.
 */
export async function findAxeViolations(root: Element): Promise<string[]> {
    const { violations } = await axe.run(root, { resultTypes: ['violations'] });

    return violations
        .filter(violation => failing.has(violation.impact ?? ''))
        .flatMap(violation =>
            violation.nodes.map(node => `${violation.id}: ${node.target.join(' ')}`)
        );
}
