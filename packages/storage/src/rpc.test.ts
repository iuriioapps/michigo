import { setImmediate as nextTurn } from 'node:timers/promises';
import { MessageChannel } from 'node:worker_threads';

import { ORPCError, createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/message-port';
import { type RouterClient, os, type } from '@orpc/server';
import { RPCHandler } from '@orpc/server/message-port';
import { describe, expect, it, onTestFinished } from 'vitest';

import { copyWhole } from './rpc';

let done = 0;
const router = {
    echo: os.input(type<unknown>()).handler(({ input }) => input),
    count: os.handler(async function* count({ signal }) {
        for (done = 1; done <= 50; done += 1) {
            if (signal?.aborted) {
                return;
            }
            yield { done, at: new Map([[done, new Date(done)]]) };
            // Without a pause the thread never reads the message that cancels.
            await nextTurn();
        }
    }),
    fail: os.handler(async function* fail() {
        yield 1;
        throw new ORPCError('storage.newer');
    })
};

function setup(): RouterClient<typeof router> {
    const { port1, port2 } = new MessageChannel();
    onTestFinished(() => {
        port1.close();
    });
    new RPCHandler(router, copyWhole).upgrade(port1, { context: {} });
    port1.start();
    port2.start();

    return createORPCClient(new RPCLink({ ...copyWhole, port: port2 }));
}

async function collect<Item>(stream: AsyncIterable<Item>, onItem: (item: Item) => void) {
    for await (const item of stream) {
        onItem(item);
    }
}

describe('copyWhole', () => {
    it.each([
        undefined,
        null,
        0,
        '図書館',
        [],
        new Map([[1, new Set(['猫'])]]),
        { gone: undefined, none: null, rows: [{ at: new Date(5), bytes: new Uint8Array([1, 2]) }] }
    ])('carries %o both ways', async value => {
        await expect(setup().echo(value)).resolves.toStrictEqual(value);
    });

    it('streams values, and a cancel stops the work', async () => {
        const controller = new AbortController();
        const seen: unknown[] = [];

        const ended = collect(
            await setup().count(undefined, { signal: controller.signal }),
            item => {
                seen.push(item);
                if (item.done === 3) {
                    controller.abort();
                }
            }
        );

        await expect(ended).rejects.toBeInstanceOf(Error);
        expect(seen[2]).toStrictEqual({ done: 3, at: new Map([[3, new Date(3)]]) });
        expect(seen).toHaveLength(3);
        // More turns than all the items need.
        for (let turn = 0; turn < 200; turn += 1) {
            await nextTurn();
        }
        expect(done).toBeLessThan(50);
    });

    it('ends a stream with the code of its error', async () => {
        const seen: number[] = [];

        await expect(collect(await setup().fail(), item => seen.push(item))).rejects.toMatchObject({
            code: 'storage.newer'
        });
        expect(seen).toEqual([1]);
    });
});
