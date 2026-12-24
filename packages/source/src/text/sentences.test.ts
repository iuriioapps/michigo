import { describe, expect, it } from 'vitest';

import { splitSentences } from './sentences';

describe('splitSentences', () => {
    it.each<[string, string[]]>([
        ['行く。帰る！寝る？起きる', ['行く。', '帰る！', '寝る？', '起きる']],
        ['「行く。」と言った。', ['「行く。」', 'と言った。']],
        ['（何？！）』”はい', ['（何？！）』”', 'はい']],
        ['「え！」？うん', ['「え！」？', 'うん']],
        ['一行目\n二行目。\n\n三行目', ['一行目', '二行目。', '三行目']],
        ['3.5 kmです。 次', ['3.5 kmです。', ' 次']],
        ['何？　はい', ['何？', '　はい']],
        ['……', ['……']],
        ['', []]
    ])('splits %j', (line, sentences) => {
        const split = splitSentences(line);

        expect(split.map(({ text }) => text)).toEqual(sentences);
        for (const { offset, text } of split) {
            expect(line.slice(offset, offset + text.length)).toBe(text);
        }
    });
});
