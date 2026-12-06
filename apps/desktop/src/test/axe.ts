import axe from 'axe-core';

const failing = new Set(['serious', 'critical']);

/**
 * Serious and critical axe violations under `root`, one string per element:
 * the rule id and the element's selector. `color-contrast` is off because
 * happy-dom does no layout or painting; the browser stories check contrast.
 */
export async function findAxeViolations(root: Element): Promise<string[]> {
    const { violations } = await axe.run(root, {
        rules: { 'color-contrast': { enabled: false } },
        resultTypes: ['violations']
    });

    return violations
        .filter(violation => failing.has(violation.impact ?? ''))
        .flatMap(violation =>
            violation.nodes.map(node => `${violation.id}: ${node.target.join(' ')}`)
        );
}
