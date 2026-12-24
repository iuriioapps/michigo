import path from 'node:path';

import { MichigoError } from '@michigo/core';
import { SOURCE_TEXT_MAX_LENGTH, type SourceFormat } from '@michigo/core/schemas';

import { cleanUp } from './cleanup';
import { decode } from './decode';
import { findImporter } from './importers';
import type { Line } from './line';
import { type Sentence, splitSentences } from './sentences';

/** Raise it with every change to what a Source reads as. An older Source is then read again. */
export const PIPELINE_VERSION = 4;

const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** What the learner added, unchanged. A Source keeps both, so that it can be read again. */
export interface SourceInput {
    /** The bytes of a file, or pasted text. */
    readonly content: Uint8Array | string;
    /** Missing for pasted text. */
    readonly fileName?: string | undefined;
}

export interface ReadLine extends Line {
    readonly sentences: readonly Sentence[];
}

export interface ReadSource {
    readonly pipelineVersion: number;
    readonly format: SourceFormat;
    readonly lines: readonly ReadLine[];
}

/**
 * The text that Michigo keeps for a Source. Fails with `source.unreadable` when the bytes are no
 * text or hold no block of their format, with `source.noJapanese` when there is nothing in it to learn
 * from, and with `source.tooLong` when the text that is left would hold up every other Source.
 */
export function readSource({ content, fileName = '' }: SourceInput): ReadSource {
    const decoded = typeof content === 'string' ? content.replace(/^\uFEFF/u, '') : decode(content);
    const text = decoded.replaceAll(/\r\n?|[\u2028\u2029]/gu, '\n');
    const importer = findImporter(text, path.extname(fileName).toLowerCase());
    // Each Line costs memory and time before cleanup can tell how much text there is.
    if (text.split('\n', SOURCE_TEXT_MAX_LENGTH + 1).length > SOURCE_TEXT_MAX_LENGTH) {
        throw new MichigoError('source.tooLong');
    }
    const parsed = importer.parse(text);

    if (parsed.length === 0 && text.trim() !== '') {
        throw new MichigoError('source.unreadable');
    }
    const length = parsed.reduce((sum, line) => sum + line.text.length, 0);
    // A line of a song can stand for any number of times.
    if (length > Math.max(text.length, SOURCE_TEXT_MAX_LENGTH)) {
        throw new MichigoError('source.tooLong');
    }
    const lines = cleanUp(parsed, importer.id);

    if (!lines.some(line => JAPANESE.test(line.text))) {
        throw new MichigoError('source.noJapanese');
    }
    if (lines.reduce((sum, line) => sum + line.text.length, 0) > SOURCE_TEXT_MAX_LENGTH) {
        throw new MichigoError('source.tooLong');
    }

    return {
        pipelineVersion: PIPELINE_VERSION,
        format: importer.id,
        lines: lines.map(line => ({ ...line, sentences: splitSentences(line.text) }))
    };
}
