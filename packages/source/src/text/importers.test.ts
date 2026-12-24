import { expect, it } from 'vitest';

import { type Importer, findImporter } from './importers';

const importer = (extension: string, mark: string): Importer => ({
    id: 'text',
    extensions: [extension],
    accepts: text => text.startsWith(mark),
    parse: text => [{ text }]
});
const first = importer('.one', '1');
const second = importer('.two', '2');

it('asks for the extension first, then for the text, and falls back to plain text', () => {
    const find = (text: string, extension: string) =>
        findImporter(text, extension, [first, second]);

    expect(find('1', '.two')).toBe(second);
    expect(find('2', '.pdf')).toBe(second);
    expect(find('1', '')).toBe(first);
    expect(find('あ', '')).toBe(findImporter('', '.txt'));
});
