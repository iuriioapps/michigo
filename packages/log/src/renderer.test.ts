import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import {
    LOG_ERROR_NAME_MAX_LENGTH,
    LOG_STACK_MAX_LENGTH,
    type RendererLogLine,
    RendererLogLineSchema,
    logUncaughtErrors
} from './renderer';

// Node has neither ErrorEvent nor PromiseRejectionEvent, so the events carry the property by hand.
function errorEvent(error: unknown): Event {
    return Object.assign(new Event('error'), { error });
}

describe('logUncaughtErrors', () => {
    const write = vi.fn<(line: RendererLogLine) => Promise<void>>(() => Promise.resolve());
    const target = new EventTarget();
    let stop: (() => void) | undefined;

    afterEach(() => {
        stop?.();
        write.mockClear();
    });

    function install() {
        stop = logUncaughtErrors(target, write);
    }

    it('sends an uncaught error without its message, as a line the main process accepts', () => {
        install();
        const error = new TypeError('MyShow.srt');

        target.dispatchEvent(errorEvent(error));

        const line = write.mock.calls[0]?.[0];
        expect(line).toMatchObject({
            level: 'error',
            scope: 'app',
            event: 'uncaught.error',
            error: { name: 'TypeError' }
        });
        // The stack keeps the name line and the frames, never the message.
        expect(line?.error?.stack).toMatch(/^TypeError\n\s+at /);
        expect(JSON.stringify(line)).not.toContain('MyShow');
        expect(RendererLogLineSchema.safeParse(line).success).toBe(true);
    });

    it('sends an unhandled rejection, and a non-error reason only by its type', () => {
        install();

        target.dispatchEvent(
            Object.assign(new Event('unhandledrejection'), { reason: 'MyShow.srt' })
        );

        expect(write).toHaveBeenCalledWith({
            level: 'error',
            scope: 'app',
            event: 'unhandled.rejection',
            error: { name: 'string' }
        });
    });

    it('cuts a stack, a name and a code that are longer than the main process accepts', () => {
        install();
        const error = Object.assign(new Error('x'), { code: 'E'.repeat(150) });
        error.name = 'N'.repeat(150);
        // Only `at` lines survive, so the frames themselves must pass the limit.
        error.stack = `${error.name}: x\n${'    at frame (file.ts:1:1)\n'.repeat(1_000)}`;

        target.dispatchEvent(errorEvent(error));

        const logged = write.mock.calls[0]?.[0].error;
        expect(logged?.stack).toHaveLength(LOG_STACK_MAX_LENGTH);
        expect(logged?.name).toHaveLength(LOG_ERROR_NAME_MAX_LENGTH);
        expect(logged?.code).toHaveLength(LOG_ERROR_NAME_MAX_LENGTH);
        expect(RendererLogLineSchema.safeParse(write.mock.calls[0]?.[0]).success).toBe(true);
    });

    it('keeps a string code and drops any other', () => {
        install();

        target.dispatchEvent(errorEvent(Object.assign(new Error('x'), { code: 'ENOENT' })));
        target.dispatchEvent(errorEvent(Object.assign(new Error('x'), { code: 2 })));

        expect(write.mock.calls[0]?.[0].error?.code).toBe('ENOENT');
        expect(write.mock.calls[1]?.[0].error).not.toHaveProperty('code');
    });

    it('logs only the name line of an error that has no stack', () => {
        install();
        const error = new Error('MyShow.srt');
        delete error.stack;

        target.dispatchEvent(errorEvent(error));

        expect(write.mock.calls[0]?.[0].error).toEqual({ name: 'Error', stack: 'Error' });
    });

    it('logs an event that carries no error or reason by its type', () => {
        install();

        target.dispatchEvent(new Event('error'));
        target.dispatchEvent(new Event('unhandledrejection'));

        expect(write.mock.calls.map(([line]) => line.error)).toEqual([
            { name: 'undefined' },
            { name: 'undefined' }
        ]);
    });

    it('swallows a write that fails, which has nowhere else to go', async () => {
        const failing = vi.fn<(line: RendererLogLine) => Promise<void>>(() =>
            Promise.reject(new Error('port closed'))
        );
        const off = logUncaughtErrors(target, failing);
        onTestFinished(off);

        target.dispatchEvent(errorEvent(new Error('x')));
        // An unhandled rejection here would fail the run.
        await Promise.resolve();

        expect(failing).toHaveBeenCalledOnce();
    });

    it('stops sending once uninstalled', () => {
        install();
        stop?.();

        target.dispatchEvent(errorEvent(new Error('x')));

        expect(write).not.toHaveBeenCalled();
    });
});

function fields(count: number): Record<string, number> {
    return Object.fromEntries(Array.from({ length: count }, (_, i) => [`k${String(i)}`, i]));
}

describe('RendererLogLineSchema', () => {
    const line = { level: 'info', scope: 'app', event: 'source.import.done' };

    it('accepts a line at every limit', () => {
        expect(
            RendererLogLineSchema.safeParse({
                ...line,
                event: `a${'b'.repeat(99)}`,
                fields: { ...fields(19), ['k'.repeat(64)]: 'v'.repeat(200) },
                error: { name: 'n'.repeat(100), code: 'c'.repeat(100), stack: 's'.repeat(20_000) }
            }).success
        ).toBe(true);
    });

    // log.write takes this from the renderer, so each limit is a trust boundary.
    it.each([
        ['a debug level', { level: 'debug' }],
        ['a name with capitals', { event: 'Source.done' }],
        ['a name with a space', { scope: 'my app' }],
        ['a name that starts with a digit', { event: '1.done' }],
        ['an empty name part', { event: 'source..done' }],
        ['a name over 100 characters', { event: `a${'b'.repeat(100)}` }],
        ['a field key over 64 characters', { fields: { ['k'.repeat(65)]: 1 } }],
        ['a field value over 200 characters', { fields: { k: 'v'.repeat(201) } }],
        ['a field value that is an object', { fields: { k: {} } }],
        ['21 fields', { fields: fields(21) }],
        ['an error name over 100 characters', { error: { name: 'n'.repeat(101) } }],
        ['an error code over 100 characters', { error: { name: 'n', code: 'c'.repeat(101) } }],
        ['a stack over 20,000 characters', { error: { name: 'n', stack: 's'.repeat(20_001) } }]
    ])('refuses %s', (_case, change) => {
        expect(RendererLogLineSchema.safeParse({ ...line, ...change }).success).toBe(false);
    });
});
