import { EventEmitter } from 'node:events';

/** The header of a call that holds its `actionId`. */
export const ACTION_ID = 'action-id';

class Whole {
    readonly value: unknown;

    constructor(value: unknown) {
        this.value = value;
    }
}

interface Body {
    readonly body?: unknown;
}

// The first message of a stream holds the stream itself, which no thread can copy. The encoding of
// oRPC announces it, and the values that follow are copied whole.
function opensStream(payload: unknown): boolean {
    const { body } = (payload ?? {}) as Body;

    return typeof body === 'object' && body !== null && Symbol.asyncIterator in body;
}

/**
 * Lets the port copy each value natively, on both sides. Without it, oRPC walks every field and
 * writes JSON, which blocks the main thread three times as long for the words of a long Source.
 */
export const copyWhole = {
    experimental_transfer: ([, , payload]: readonly [string, unknown, unknown]) =>
        opensStream(payload) ? undefined : [],
    customJsonSerializers: [
        {
            type: 100,
            condition: (value: unknown) =>
                typeof value === 'object' && value !== null && !(value instanceof Whole),
            serialize: (value: unknown) => new Whole(value),
            deserialize: (copied: Whole) => copied.value
        }
    ]
};

/**
 * A port for oRPC inside the one port of the worker, which also carries the state and the log. One
 * port keeps their order: a call that fails because the database did not open can tell why.
 */
export function createCallPort(post: (data: unknown) => void) {
    const events = new EventEmitter();

    return {
        port: Object.assign(events, { postMessage: post }),
        receive: (data: unknown) => {
            events.emit('message', { data });
        },
        /** Fails every call that has no answer yet. */
        close: () => {
            events.emit('close');
        }
    };
}
