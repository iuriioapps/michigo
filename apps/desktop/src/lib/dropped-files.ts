// The parts of a drop item this reads, so a test can hand over a folder, which it cannot build.
export interface DropItem {
    readonly kind: string;
    getAsFile(): File | null;
    webkitGetAsEntry(): { readonly isDirectory: boolean } | null;
}

/**
 * The files of a drop and how many folders it holds, read item by item so a file and its entry
 * stay together; text and links dragged along are left out.
 */
export function droppedFiles(items: Iterable<DropItem>): {
    files: File[];
    folders: number;
} {
    const files: File[] = [];
    let folders = 0;

    for (const item of items) {
        if (item.kind !== 'file') {
            continue;
        }
        if (item.webkitGetAsEntry()?.isDirectory === true) {
            folders += 1;
        } else {
            const file = item.getAsFile();

            if (file !== null) {
                files.push(file);
            }
        }
    }

    return { files, folders };
}
