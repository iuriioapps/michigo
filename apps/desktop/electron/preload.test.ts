import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RPC_CONNECT, RPC_PORT_MESSAGE } from '../shared/ports';

const postMessage = vi.hoisted(() =>
    vi.fn<(channel: string, message: null, ports: unknown[]) => void>()
);

const exposed = vi.hoisted(
    () => new Map<string, Record<string, (file: { name: string }) => string>>()
);

vi.mock('electron', () => ({
    contextBridge: {
        exposeInMainWorld: (
            name: string,
            api: Record<string, (file: { name: string }) => string>
        ) => {
            exposed.set(name, api);
        }
    },
    ipcRenderer: { postMessage },
    webUtils: { getPathForFile: (file: { name: string }) => `/Texts/${file.name}` }
}));

// The preload's `window`: Node has no MessageEvent with ports, so events carry them by hand.
// Stubbed again before each test, because the config removes stubbed globals after one.
const window = new EventTarget();
vi.stubGlobal('window', window);
await import('./preload');

beforeEach(() => {
    vi.stubGlobal('window', window);
});

function post(fields: { source: unknown; data: unknown; ports: unknown[] }) {
    window.dispatchEvent(Object.assign(new Event('message'), fields));
}

describe('the preload', () => {
    const port = { name: 'port' };

    it("forwards the port of the page's own handshake to main", () => {
        post({ source: window, data: RPC_PORT_MESSAGE, ports: [port] });

        expect(postMessage).toHaveBeenCalledExactlyOnceWith(RPC_CONNECT, null, [port]);
    });

    it('gives the page the path of a file, and nothing else', () => {
        expect([...exposed.keys()]).toEqual(['michigo']);
        const api = exposed.get('michigo');
        expect(Object.keys(api ?? {})).toEqual(['getPathForFile']);
        expect(api?.['getPathForFile']?.({ name: 'a.txt' })).toBe('/Texts/a.txt');
    });

    it.each([
        ['a frame inside the page', { source: {}, data: RPC_PORT_MESSAGE, ports: [port] }],
        ['another message', { source: window, data: 'hello', ports: [port] }],
        ['a handshake without a port', { source: window, data: RPC_PORT_MESSAGE, ports: [] }]
    ])('ignores %s', (_case, fields) => {
        post(fields);

        expect(postMessage).not.toHaveBeenCalled();
    });
});
