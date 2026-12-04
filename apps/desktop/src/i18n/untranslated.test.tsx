import { ORPCError } from '@orpc/client';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { findAxeViolations } from '../test/axe';
import { createApiStub, renderRoute, runtimeInfo } from '../test/render';
import { findUntranslatedText, markCatalogText } from '../test/untranslated';

const names = ['Frieren', '葬送のフリーレン'];
// What the stub puts on screen: names, ids, a name's initial on the rail, runtime info.
const data = [
    ...names,
    ...names.map(name => name.slice(0, 1).toUpperCase()),
    ...names.map((_name, index) => `project-${String(index)}`),
    runtimeInfo.platform,
    ...runtimeInfo.modules.map(module => module.name)
];

function api() {
    return createApiStub({}, names);
}

async function settled(heading: RegExp) {
    return screen.findByRole('heading', { name: heading, level: 1 });
}

function untranslatedOnScreen() {
    return findUntranslatedText(document.body, data);
}

describe('every screen', () => {
    let restore: () => void;

    beforeAll(() => {
        restore = markCatalogText();
    });
    afterAll(() => {
        restore();
    });
    beforeEach(() => {
        localStorage.clear();
    });

    it('finds text that does not come from the catalog', () => {
        render(
            <div>
                <p>⟦From the catalog⟧</p>
                <p>Hardcoded</p>
                <button type="button" aria-label="Close" title="⟦Close⟧" />
                <p>Frieren · 1,234</p>
            </div>
        );

        expect(findUntranslatedText(document.body, [])).toEqual([
            'Hardcoded',
            'Frieren · 1,234',
            'aria-label="Close"'
        ]);
    });

    it('comes from the catalog on the Projects page and in the New project dialog', async () => {
        const user = userEvent.setup();
        renderRoute('/', api());
        await settled(/Projects/);
        await screen.findAllByText(names[0] ?? '');
        expect(untranslatedOnScreen()).toEqual([]);
        expect(await findAxeViolations(document.body)).toEqual([]);

        await user.click(
            within(screen.getByRole('main')).getByRole('button', { name: /New project/ })
        );
        expect(untranslatedOnScreen()).toEqual([]);
        expect(await findAxeViolations(document.body)).toEqual([]);
    });

    it('comes from the catalog with the sidebar collapsed', async () => {
        const user = userEvent.setup();
        renderRoute('/', api());
        await settled(/Projects/);
        await user.click(screen.getByRole('button', { name: /Collapse sidebar/ }));

        await screen.findByRole('button', { name: /Expand sidebar/ });
        expect(untranslatedOnScreen()).toEqual([]);
        expect(await findAxeViolations(document.body)).toEqual([]);
    });

    it.each([
        ['/lists', /Lists/],
        ['/queue', /Card queue/],
        ['/projects/project-0', /Frieren/],
        ['/projects/missing', /Project not found/],
        ['/no-such-page', /Page not found/]
    ])('comes from the catalog on %s', async (path, heading) => {
        renderRoute(path, api());
        await settled(heading);
        expect(untranslatedOnScreen()).toEqual([]);
        expect(await findAxeViolations(document.body)).toEqual([]);
    });

    it('comes from the catalog on Settings', async () => {
        renderRoute('/settings', api());
        await screen.findByText('@michigo/vocab');
        expect(untranslatedOnScreen()).toEqual([]);
        expect(await findAxeViolations(document.body)).toEqual([]);
    });

    it('comes from the catalog when a call fails', async () => {
        renderRoute(
            '/settings',
            createApiStub({
                app: {
                    ...createApiStub().app,
                    info: () => Promise.reject(new ORPCError('INTERNAL_SERVER_ERROR'))
                }
            })
        );
        await screen.findByText(/INTERNAL_SERVER_ERROR/);
        expect(untranslatedOnScreen()).toEqual([]);
        expect(await findAxeViolations(document.body)).toEqual([]);
    });
});
