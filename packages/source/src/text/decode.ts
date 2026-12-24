import { MichigoError } from '@michigo/core';

/** The share of damaged characters up to which bytes still count as a text. */
const DAMAGE_LIMIT = 0.02;
const HIRAGANA = /\p{Script=Hiragana}/gu;
const DAMAGED = /\uFFFD/gu;

/**
 * The text of a file in the encodings that Japanese texts use. Fails with `source.unreadable` when
 * the bytes are no text in any of them.
 */
export function decode(bytes: Uint8Array): string {
    const text =
        readMarked(bytes) ?? readStrict('utf-8', bytes) ?? readLegacy(bytes) ?? readDamaged(bytes);

    // No text holds a NUL, and the bytes of a picture or a program do.
    if (text === undefined || text.includes('\0')) {
        throw new MichigoError('source.unreadable');
    }

    return text;
}

/** The byte order mark names the encoding, so a damaged character costs only itself. */
function readMarked(bytes: Uint8Array): string | undefined {
    const [first, second, third] = bytes;

    if (first === 0xef && second === 0xbb && third === 0xbf) {
        return new TextDecoder('utf-8').decode(bytes);
    }
    if (first === 0xff && second === 0xfe) {
        return new TextDecoder('utf-16le').decode(bytes);
    }
    if (first === 0xfe && second === 0xff) {
        return new TextDecoder('utf-16be').decode(bytes);
    }

    return undefined;
}

/**
 * The bytes of EUC-JP are often valid Shift_JIS too, but then they read as half-width katakana. A
 * text with no hiragana is a tie, and whole texts in half-width katakana are the rarer case.
 */
function readLegacy(bytes: Uint8Array): string | undefined {
    const shiftJis = readStrict('shift_jis', bytes);
    const eucJp = readStrict('euc-jp', bytes);

    if (shiftJis === undefined || eucJp === undefined) {
        return shiftJis ?? eucJp;
    }

    return share(eucJp, HIRAGANA) >= share(shiftJis, HIRAGANA) ? eucJp : shiftJis;
}

/** One damaged byte must not cost the whole file. The wrong encoding damages far more than one. */
function readDamaged(bytes: Uint8Array): string | undefined {
    const [best] = ['utf-8', 'shift_jis', 'euc-jp']
        .map(encoding => {
            const text = new TextDecoder(encoding).decode(bytes);

            return { text, damage: share(text, DAMAGED) };
        })
        .toSorted((a, b) => a.damage - b.damage);

    return best !== undefined && best.damage <= DAMAGE_LIMIT ? best.text : undefined;
}

function readStrict(encoding: string, bytes: Uint8Array): string | undefined {
    try {
        return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
        return undefined;
    }
}

const share = (text: string, kind: RegExp) => (text.match(kind)?.length ?? 0) / text.length;
