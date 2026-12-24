import { writeFile } from 'node:fs/promises';
import { buffer } from 'node:stream/consumers';

import { ZipFile } from 'yazl';

/** Writes a zip with these files, or folders where the name ends with a slash. */
export async function writeZip(
    file: string,
    entries: Readonly<Record<string, string | Uint8Array>>,
    /** Changes the bytes, for what no program writes. */
    damage: (bytes: Buffer) => Uint8Array = bytes => bytes
): Promise<string> {
    const zip = new ZipFile();

    for (const [name, content] of Object.entries(entries)) {
        if (name.endsWith('/')) {
            zip.addEmptyDirectory(name);
        } else {
            zip.addBuffer(Buffer.from(content), name);
        }
    }
    zip.end();
    await writeFile(file, damage(await buffer(zip.outputStream)));

    return file;
}

/** Puts one name in the place of another one of the same length, in both headers. */
export const renamed = (from: string, to: string | Uint8Array) => (bytes: Buffer) => {
    const name = Buffer.from(to);

    if (name.length !== Buffer.byteLength(from)) {
        throw new Error('Not the same length');
    }
    for (let at = bytes.indexOf(from); at !== -1; at = bytes.indexOf(from, at + 1)) {
        name.copy(bytes, at);
    }

    return bytes;
};

/** Where the central directory describes the first file. */
export const centralRecord = (bytes: Buffer) => bytes.indexOf(Buffer.from('504b0102', 'hex'));
