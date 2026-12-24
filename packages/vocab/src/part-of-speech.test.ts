import { expect, it } from 'vitest';

import { partOfSpeechOf } from './part-of-speech';

it.each([
    ['名詞-普通名詞-形状詞可能', 'noun'],
    ['名詞-固有名詞-人名-姓', 'name'],
    ['名詞', 'noun'],
    ['形状詞-一般', 'naAdjective'],
    ['形容詞-非自立可能', 'adjective'],
    ['動詞-一般', 'verb'],
    ['接尾辞-名詞的-一般', 'affix'],
    ['補助記号-句点', 'other'],
    ['', 'other'],
    // What the learner chose.
    ['prenominal', 'prenominal']
])('reads %s as %s', (value, expected) => {
    expect(partOfSpeechOf(value)).toBe(expected);
});
