import { type Logger, MichigoError } from '@michigo/core';
import { type Dictionary, Mode, Tokenizer } from 'lindera';

import { TOKENIZER_BUILD, type TokenizerBuild } from './build';
import { openDictionary } from './dictionary';
import type { FromTokenizer, ToTokenizer } from './messages';
import { readPieces } from './pieces';
import { openUserDictionary } from './user-dictionary';

export interface ServeTokenizerOptions {
    /** The folder of the build that this Michigo reads. */
    readonly dictionaryDir: string;
    readonly post: (message: FromTokenizer) => void;
    readonly log: Logger;
    readonly build?: TokenizerBuild;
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
    build = TOKENIZER_BUILD
}: ServeTokenizerOptions): (message: ToTokenizer) => void {
    let dictionary: Dictionary | undefined;
    let userWords: readonly string[] = [];
    let tokenizer: Tokenizer | undefined;

    function open(): Tokenizer {
        const started = performance.now();

        dictionary ??= openDictionary(dictionaryDir, build);
        const opened = new Tokenizer(
            dictionary,
            Mode.normal(),
            openUserDictionary(userWords, dictionary)
        );

        log.info('tokenizer', 'tokenizer.ready', {
            build: build.name,
            userWords: userWords.length,
            durationMs: since(started)
        });

        return opened;
    }

    return message => {
        if (message.kind === 'userWords') {
            userWords = message.words;
            tokenizer = undefined;

            return;
        }
        const { id, actionId, texts } = message;
        const started = performance.now();
        const fields = () => ({ actionId, texts: texts.length, durationMs: since(started) });

        try {
            const opened = (tokenizer ??= open());
            const pieces = texts.map(text => readPieces(text, phrase => opened.tokenize(phrase)));

            log.info('tokenizer', 'tokenizer.call.done', fields());
            post({ kind: 'result', id, pieces });
        } catch (error) {
            const code = error instanceof MichigoError ? error.message : 'tokenizer.failed';

            log.error('tokenizer', 'tokenizer.call.failed', { ...fields(), code }, error);
            post({ kind: 'failed', id, code });
        }
    };
}

const since = (started: number) => Math.round(performance.now() - started);
