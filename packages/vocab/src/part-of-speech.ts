import { type PartOfSpeech, PartOfSpeechSchema } from '@michigo/core/schemas';

/** The classes of UniDic, whose levels are joined with `-`, such as 名詞-固有名詞-人名-姓. */
const CLASSES: Record<string, PartOfSpeech> = {
    名詞: 'noun',
    代名詞: 'pronoun',
    形状詞: 'naAdjective',
    形容詞: 'adjective',
    連体詞: 'prenominal',
    副詞: 'adverb',
    動詞: 'verb',
    接続詞: 'conjunction',
    感動詞: 'interjection',
    助詞: 'particle',
    助動詞: 'auxiliary',
    接頭辞: 'affix',
    接尾辞: 'affix'
};

/** The Part of speech that the learner sees for one that the tokenizer gave, or that the learner chose. */
export function partOfSpeechOf(value: string): PartOfSpeech {
    const chosen = PartOfSpeechSchema.options.find(option => option === value);

    if (chosen !== undefined) {
        return chosen;
    }
    const [first = '', second] = value.split('-');

    return first === '名詞' && second === '固有名詞' ? 'name' : (CLASSES[first] ?? 'other');
}
