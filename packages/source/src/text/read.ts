import path from 'node:path';

import { MichigoError } from '@michigo/core';
import type { SourceFormat } from '@michigo/core/schemas';

import { cleanUp } from './cleanup';
import { decode } from './decode';
import { findImporter } from './importers';
import type { Line } from './line';
import { type Sentence, splitSentences } from './sentences';

/** Raise it with every change to what a Source reads as. An older Source is then read again. */
export const PIPELINE_VERSION = 1;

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
 * text, and with `source.noJapanese` when there is nothing in it to learn from.
 */
export function readSource({ content, fileName = '' }: SourceInput): ReadSource {
    const decoded = typeof content === 'string' ? content.replace(/^\uFEFF/u, '') : decode(content);
    const text = decoded.replaceAll(/\r\n?|[\u2028\u2029]/gu, '\n');
    const importer = findImporter(text, path.extname(fileName).toLowerCase());
    const lines = cleanUp(importer.parse(text), importer.id);

    if (!lines.some(line => JAPANESE.test(line.text))) {
        throw new MichigoError('source.noJapanese');
    }

    return {
        pipelineVersion: PIPELINE_VERSION,
        format: importer.id,
        lines: lines.map(line => ({ ...line, sentences: splitSentences(line.text) }))
    };
}
