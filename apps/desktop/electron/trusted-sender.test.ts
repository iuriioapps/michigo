import { describe, expect, it } from 'vitest';

import { trustedSender } from './trusted-sender';

const from = (url: string | undefined) => ({ senderFrame: url === undefined ? null : { url } });

describe('trustedSender', () => {
    const packaged = trustedSender(
        'file:///Applications/Michigo.app/Contents/Resources/index.html'
    );
    const dev = trustedSender('http://localhost:5173');
    const windows = trustedSender(
        'file:///C:/Program%20Files/Michigo/resources/app.asar/dist/index.html'
    );

    it.each([
        [
            'the packaged page on a route',
            packaged,
            'file:///Applications/Michigo.app/Contents/Resources/index.html#/projects'
        ],
        ['the dev server, written without its trailing slash', dev, 'http://localhost:5173/'],
        ['the dev server on a route', dev, 'http://localhost:5173/#/settings/about'],
        [
            'the Windows page on a route',
            windows,
            'file:///C:/Program%20Files/Michigo/resources/app.asar/dist/index.html#/projects'
        ]
    ])('trusts %s', (_name, check, url) => {
        expect(check(from(url))).toBe(true);
    });

    it.each([
        ['another file', packaged, 'file:///tmp/index.html'],
        [
            'the same path on another drive',
            windows,
            'file:///D:/Program%20Files/Michigo/resources/app.asar/dist/index.html'
        ],
        [
            'the page with a query',
            packaged,
            'file:///Applications/Michigo.app/Contents/Resources/index.html?x=1'
        ],
        ['another port', dev, 'http://localhost:5174/'],
        ['another host', dev, 'http://127.0.0.1:5173/'],
        ['another path on the dev server', dev, 'http://localhost:5173/evil.html'],
        ['a URL that does not parse', dev, 'not a url'],
        ['no frame', dev, undefined]
    ])('refuses %s', (_name, check, url) => {
        expect(check(from(url))).toBe(false);
    });
});
