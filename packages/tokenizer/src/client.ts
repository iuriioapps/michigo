import { MichigoError } from '@michigo/core';

import type { FromTokenizer, ToTokenizer } from './messages';
import type { Piece } from './pieces';

/** The part of Electron's `UtilityProcess` that the client uses. */
export interface TokenizerProcess {
    postMessage(message: ToTokenizer): void;
    on(event: 'message', listener: (message: FromTokenizer) => void): unknown;
    on(event: 'exit', listener: (code: number) => void): unknown;
    kill(): unknown;
}

export interface TokenizerClientOptions {
    /** Starts the process that runs `serveTokenizer`. */
    readonly start: () => TokenizerProcess;
    /** Receives each finished log line of the process. */
    readonly onLog: (line: string) => void;
    /** Receives the exit code of a process that ended by itself. */
    readonly onExit: (code: number) => void;
}

export interface TokenizerClient {
    /**
     * The pieces of each text. The first call starts the process. Pass Sentences: main reads the
     * answer to one text in one step.
     */
    tokenize(texts: readonly string[], actionId?: string): Promise<readonly Piece[][]>;
    /** Hands `input` to the `run` of `serveTokenizer` and returns what that returns. */
    run(input: unknown, actionId?: string): Promise<unknown>;
    /** Replaces the Compounds and promoted words, for every call after this one. */
    setUserWords(words: readonly string[]): void;
    /**
     * Ends the process for good. It holds no data that a stop could lose. Replacing the dictionary
     * needs this first, and a new client after: Windows deletes no file that the process maps.
     */
    close(): void;
}

// Main reads an answer in one step, so a long Source comes back in several.
const BATCH_CHARACTERS = 5000;

export function createTokenizerClient(options: TokenizerClientOptions): TokenizerClient {
    const calls = new Map<number, PromiseWithResolvers<unknown>>();
    let userWords: readonly string[] = [];
    let child: TokenizerProcess | undefined;
    let closed = false;
    let nextId = 0;

    function receive(message: FromTokenizer) {
        if (message.kind === 'log') {
            options.onLog(message.line);

            return;
        }
        const call = calls.get(message.id);

        calls.delete(message.id);
        if (message.kind === 'result') {
            call?.resolve(message.value);
        } else {
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the process sends only codes.
            call?.reject(new MichigoError(message.code as `${string}.${string}`));
        }
    }

    function stop() {
        child = undefined;
        for (const call of calls.values()) {
            call.reject(new MichigoError('tokenizer.stopped'));
        }
        calls.clear();
    }

    function post(message: ToTokenizer) {
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a process, not a window.
        child?.postMessage(message);
    }

    function start() {
        const started = options.start();

        started.on('message', receive);
        // The next call starts a new process.
        started.on('exit', code => {
            if (!closed) {
                options.onExit(code);
                stop();
            }
        });

        child = started;
        if (userWords.length > 0) {
            post({ kind: 'userWords', words: userWords });
        }
    }

    async function send(
        request:
            | { readonly kind: 'tokenize'; readonly texts: readonly string[] }
            | { readonly kind: 'run'; readonly input: unknown },
        actionId: string | undefined
    ) {
        if (closed) {
            throw new MichigoError('tokenizer.stopped');
        }
        if (child === undefined) {
            start();
        }
        const call = Promise.withResolvers<unknown>();
        const id = nextId;

        nextId += 1;
        calls.set(id, call);
        post({ ...request, id, actionId });

        return call.promise;
    }

    return {
        async tokenize(texts, actionId) {
            const answers = await Promise.all(
                batches(texts).map(async batch =>
                    send({ kind: 'tokenize', texts: batch }, actionId)
                )
            );

            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the process answers `tokenize` with this.
            return (answers as Piece[][][]).flat();
        },
        run: async (input, actionId) => send({ kind: 'run', input }, actionId),
        setUserWords(words) {
            // A copy, because a restart sends them again.
            userWords = [...words];
            post({ kind: 'userWords', words: userWords });
        },
        close() {
            closed = true;
            child?.kill();
            stop();
        }
    };
}

function batches(texts: readonly string[]): string[][] {
    const all: string[][] = [];
    let size = Infinity;

    for (const text of texts) {
        if (size + text.length > BATCH_CHARACTERS) {
            all.push([]);
            size = 0;
        }
        all.at(-1)?.push(text);
        size += text.length;
    }

    return all;
}
