export interface TarEntry {
    readonly name: string;
    readonly type?: string;
    readonly data?: Buffer;
    /** A wrong value, to test the check. */
    readonly checksum?: number;
}

/** A ustar archive, as the dictionary build makes it. */
export function tar(entries: readonly TarEntry[]): Buffer {
    const blocks = entries.flatMap(({ name, type = '0', data = Buffer.alloc(0), checksum }) => {
        const header = Buffer.alloc(512);
        header.write(name, 0, 'latin1');
        header.write('0000644\0', 100);
        header.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
        header.write('        ', 148);
        header.write(type, 156);
        header.write('ustar\x0000', 257);
        const sum = checksum ?? header.reduce((total, byte) => total + byte, 0);
        header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);

        return [header, data, Buffer.alloc((512 - (data.length % 512)) % 512)];
    });

    return Buffer.concat([...blocks, Buffer.alloc(1024)]);
}
