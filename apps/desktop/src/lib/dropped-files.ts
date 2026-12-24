// The parts of a drop item this reads, so a test can hand over a folder, which it cannot build.
export interface DropItem {
    readonly kind: string;
    getAsFile(): File | null;
    webkitGetAsEntry(): { readonly isDirectory: boolean } | null;
}

/**
 * The files and the folders of a drop, read item by item so a file and its entry
 * stay together; text and links dragged along are left out.
 */
export function droppedFiles(items: Iterable<DropItem>): {
    files: File[];
    folders: File[];
} {
    const files: File[] = [];
    const folders: File[] = [];

    for (const item of items) {
        if (item.kind !== 'file') {
            continue;
        }
        // Before the file, because Chromium empties the item when it hands it over.
        const isFolder = item.webkitGetAsEntry()?.isDirectory === true;
        // Chromium hands over a folder as an empty File, which has a path as well.
        const file = item.getAsFile();

        if (file !== null) {
            (isFolder ? folders : files).push(file);
        }
    }

    return { files, folders };
}
