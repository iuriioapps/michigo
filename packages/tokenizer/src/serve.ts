import { type Logger, MichigoError } from '@michigo/core';
import { Mode, Tokenizer } from 'lindera';

import { TOKENIZER_BUILD, type TokenizerBuild } from './build';
import { openDictionary } from './dictionary';
import type { FromTokenizer, ToTokenizer } from './messages';
import { type ReadText, readPieces } from './pieces';
import { indexUserWords } from './user-words';

export interface ServeTokenizerOptions {
    /** The folder of the build that this Michigo reads. */
    readonly dictionaryDir: string;
    readonly post: (message: FromTokenizer) => void;
    readonly log: Logger;
    readonly build?: TokenizerBuild;
    /** Work of the app on the pieces. It runs here, so that only its result crosses to main. */
    readonly run?: (input: unknown, readText: ReadText) => unknown;
}

/**
 * The tokenizer process: returns the function that answers each message of `createTokenizerClient`.
 * The dictionary opens on the first call, and again on the next one after a failure, because
 * the learner can install it in between.
 */
export function serveTokenizer({
    dictionaryDir,
    post,
    log,
    build = TOKENIZER_BUILD,
    run = () => undefined
}: ServeTokenizerOptions): (message: ToTokenizer) => void {
    let userWords = indexUserWords([]);
    let tokenizer: Tokenizer | undefined;

    function open(): Tokenizer {
        const started = performance.now();
        const opened = new Tokenizer(openDictionary(dictionaryDir, build), Mode.normal());

        log.info('tokenizer', 'tokenizer.ready', { build: build.name, durationMs: since(started) });

        return opened;
    }

    return message => {
        if (message.kind === 'userWords') {
            userWords = indexUserWords(message.words);

            return;
        }
        const { id, actionId, kind } = message;
        const started = performance.now();
        const fields = () => ({ actionId, call: kind, durationMs: since(started) });

        try {
            const opened = (tokenizer ??= open());
            const readText: ReadText = text =>
                readPieces(text, userWords, part => opened.tokenize(part));
            const value =
                message.kind === 'run'
                    ? run(message.input, readText)
                    : message.texts.map(text => readText(text));

            log.info('tokenizer', 'tokenizer.call.done', fields());
            post({ kind: 'result', id, value });
        } catch (error) {
            const code = error instanceof MichigoError ? error.message : 'tokenizer.failed';

            log.error('tokenizer', 'tokenizer.call.failed', { ...fields(), code }, error);
            post({ kind: 'failed', id, code });
        }
    };
}

const since = (started: number) => Math.round(performance.now() - started);
