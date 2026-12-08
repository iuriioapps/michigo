/**
 * The files of a drop and how many folders it holds, read item by item so a file and its entry
 * stay together; text and links dragged along are left out.
 */
export function droppedFiles(items: Iterable<DataTransferItem>): {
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
