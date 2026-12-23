import { MichigoError } from '@michigo/core';

import type { Token } from './dictionary';
import type { FromTokenizer, ToTokenizer } from './messages';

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
    /** The tokens of each text. The first call starts the process. */
    tokenize(texts: readonly string[], actionId?: string): Promise<readonly Token[][]>;
    /**
     * Ends the process for good. It holds no data that a stop could lose. Replacing the dictionary
     * needs this first, and a new client after: Windows deletes no file that the process maps.
     */
    close(): void;
}

export function createTokenizerClient(options: TokenizerClientOptions): TokenizerClient {
    const calls = new Map<number, PromiseWithResolvers<readonly Token[][]>>();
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
            call?.resolve(message.tokens);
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

    function start(): TokenizerProcess {
        const started = options.start();

        started.on('message', receive);
        // The next call starts a new process.
        started.on('exit', code => {
            if (!closed) {
                options.onExit(code);
                stop();
            }
        });

        return started;
    }

    return {
        async tokenize(texts, actionId) {
            if (closed) {
                throw new MichigoError('tokenizer.stopped');
            }
            child ??= start();
            const call = Promise.withResolvers<readonly Token[][]>();
            const id = nextId;

            nextId += 1;
            calls.set(id, call);
            // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a process, not a window.
            child.postMessage({ id, actionId, texts });

            return call.promise;
        },
        close() {
            closed = true;
            child?.kill();
            stop();
        }
    };
}
