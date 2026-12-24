import { expect, it } from 'vitest';

import { fold } from './fold';

it.each([
    ['カタカナ', 'かたかな'],
    ['ヴァイオリン', 'ゔぁいおりん'],
    ['ｺｰﾋｰ', 'こーひー'],
    ['ｶﾞｯｺｳ', 'がっこう'],
    ['か゛', 'が'],
    ['は゜', 'ぱ'],
    ['ヽヾ', 'ゝゞ'],
    ['時々', '時々'],
    ['ＡＢＣ１', 'abc1'],
    ['１０〜２０', '10~20'],
    ['１０～２０', '10~20'],
    ['𠮷野', '𠮷野'],
    ['', '']
])('folds %s to %s', (text, folded) => {
    expect(fold(text)).toBe(folded);
    // A key can be folded again.
    expect(fold(folded)).toBe(folded);
});
