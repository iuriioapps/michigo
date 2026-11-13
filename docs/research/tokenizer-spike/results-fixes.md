# Edge-case fixes measured on Lindera WASM with UniDic 2.1.2

Every fix is a pass over the text before the tokenizer or over its tokens after. The dictionary is not changed.

## Unknown content tokens after each fix

Columns add one fix at a time: part of speech only, then the letter-or-digit filter, then half-width katakana normalization, then joined Latin and digit runs. The last column is full NFKC instead of the targeted normalization.

| Text | Lines | Part of speech only | + letter or digit | + half-width katakana | + joined runs | Tokens removed by joining | Full NFKC, no joining |
| --- | --- | --- | --- | --- | --- | --- | --- |
| lyrics-classic | 43 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) | 0 | 0 (0.0%) |
| lyrics | 65 | 69 (25.9%) | 42 (17.6%) | 42 (17.6%) | 42 (17.6%) | 94 | 42 (17.6%) |
| prose | 75 | 8 (0.3%) | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) | 0 | 0 (0.0%) |
| subs-1 | 10417 | 874 (3.1%) | 382 (1.4%) | 382 (1.4%) | 382 (1.4%) | 71 | 362 (1.3%) |
| subs-2 | 12245 | 484 (1.4%) | 407 (1.2%) | 407 (1.2%) | 407 (1.2%) | 146 | 392 (1.2%) |
| subs-3 | 5642 | 208 (1.3%) | 30 (0.2%) | 30 (0.2%) | 30 (0.2%) | 65 | 27 (0.2%) |
| subs-4 | 6622 | 311 (1.7%) | 72 (0.4%) | 72 (0.4%) | 72 (0.4%) | 23 | 59 (0.3%) |
| subs-5 | 1672 | 369 (7.3%) | 117 (2.4%) | 117 (2.4%) | 117 (2.4%) | 11 | 118 (2.4%) |
| subs-6 | 3235 | 654 (6.9%) | 193 (2.1%) | 45 (0.5%) | 45 (0.5%) | 21 | 41 (0.5%) |
| transcript | 694 | 5 (0.1%) | 5 (0.1%) | 5 (0.1%) | 5 (0.1%) | 79 | 5 (0.1%) |
| wiki-danmachi | 814 | 873 (2.9%) | 752 (2.5%) | 752 (2.5%) | 752 (2.6%) | 1178 | 752 (2.5%) |
| wiki-miku | 497 | 1014 (8.5%) | 763 (6.5%) | 763 (6.5%) | 763 (7.2%) | 1458 | 763 (6.5%) |

### What is still unknown after all fixes

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

### Most frequent joined runs

10×127, Lv×91, 12×76, 11×55, 18×51, 20×39, 15×37, 16×36, 30×36, 14×34, 2025×34, 2017×32, 2019×31, 50×30, 13×30, 2023×30, 2024×29, 100×27, 2020×27, 24×26, 17×23, 19×22, 25×22, 2015×22, 27×21, 2016×21, 2018×21, 31×21, NT×20, 2014×19, GA×18, 2011×18, 80×17, 21×17, GT×16, 2026×15, 60×14, 2013×14, 2022×14, in×13

## Joining katakana runs
Joining every run of adjacent katakana tokens changes 1882 of 42021 lines (2352 joins, 654 distinct). Joining only when a piece is unknown or at most two characters long changes 1486 lines (1725 joins, 368 distinct).

### Most frequent joins under the narrow rule

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

### Joins that only the wide rule makes

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## User dictionary at 10,000 entries

| Measure | Value |
| --- | --- |
| Entries (unknown words from the texts, padded with synthetic names) | 348 real + 9652 synthetic |
| Time to compile the CSV into a user dictionary, ms | 66 |
| CSV size, KB | 376 |
| Lines whose segmentation changed | 802 of 42021 |
| Tokens from the user dictionary | 2529 |
| Unknown content tokens before | 2763 |
| Unknown content tokens after | 1057 |

Sample of changed lines (user-dictionary tokens in brackets):

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## Supplementary dictionary for colloquial forms

| Sentence | Without | With |
| --- | --- | --- |
| やべぇ、うるせぇよ。 | や べ ぇ 、 うるせぇ よ 。 | [やべぇ ⇒ やばい] 、 うるせぇ よ 。 |
| あっぶね、死ぬとこだった。 | あっ ぶね 、 死ぬ とこ だっ た 。 | [あっぶね ⇒ 危ない] 、 死ぬ とこ だっ た 。 |
| ほんまに知らんで。あかんやろ。 | ほんま に 知ら ん で 。 あ かん やろ 。 | ほんま に 知ら ん で 。 [あかん ⇒ あかん] やろ 。 |
| こいつ、つえぇな。 | こいつ 、 つえぇ な 。 | こいつ 、 [つえぇ ⇒ 強い] な 。 |
| すげーうめぇ！ | すげー うめ ぇ ！ | [すげー ⇒ 凄い] [うめぇ ⇒ 旨い] ！ |

5 of 42021 lines changed. Entries that fired: あっぶね×3, ヤベ×2.

Every changed line, up to 40, so false hits are visible:

- ヤベッ·！ → [ヤベ]·ッ·！
- あっ·ぶ·ねえ → [あっぶね]·え
- はあ·？　·アリ·は·ヤベ·えっ·て → はあ·？　·アリ·は·[ヤベ]·え·って
- あっ·ぶ·ねぇ → [あっぶね]·ぇ
- あっ·ぶね·。 → [あっぶね]·。

## Spaces inside a line
13080 lines contain a space between two phrases. Tokenizing each phrase separately changes the result in 1973 of them. Removing the spaces changes it in 2297.

Every 20th line where separate phrases differ (whole line, then separate phrases; only the tokens that differ):

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## N-best on ambiguous kana

| Text | Wanted | Top 3 paths | First path right | Right within 3 |
| --- | --- | --- | --- | --- |
| あゆみの のろい ものはない | のろい = 鈍い | のろい⇒呪い / のろい⇒呪い / のろい⇒鈍い | no | yes |
| あゆみののろいものはない | のろい = 鈍い | のろい⇒鈍い / のろい⇒鈍い / のろい⇒呪い | yes | yes |
| もしもし かめよ かめさんよ | かめ = 亀 | かめよ⇒噛む / かめよ⇒噛む / かめ⇒亀 | no | yes |
| あかんやろ | あかん = あかん | (cut differently) / (cut differently) / (cut differently) | no | no |
| はしをわたる | はし = 橋 | はし⇒箸 / はし⇒箸 / はし⇒橋 | no | yes |
| はしでたべる | はし = 箸 | はし⇒箸 / はし⇒箸 / はし⇒橋 | yes | yes |
| あめがふる | あめ = 雨 | あめ⇒飴 / あめ⇒飴 / あめ⇒雨 | no | yes |
| あめをなめる | あめ = 飴 | あめ⇒飴 / あめ⇒飴 / あめ⇒雨 | yes | yes |
| ふくをきる | きる = 着る | きる⇒切る / きる⇒切る / きる⇒着る | no | yes |
| かみをきる | きる = 切る | きる⇒切る / きる⇒切る / きる⇒切る | yes | yes |
| かみをきる | かみ = 髪 | かみ⇒髪 / かみ⇒紙 / かみ⇒嘉美 | yes | yes |
| うちにかえる | かえる = 帰る | かえる⇒返る / かえる⇒変える / かえる⇒孵る | no | no |
| かえるがなく | かえる = 蛙 | かえる⇒蛙 / かえる⇒蛙 / かえる⇒変える | yes | yes |
| おかねがいる | いる = 要る | いる⇒居る / いる⇒居る / いる⇒居る | no | no |
| きょうはあつい | あつい = 暑い | あつい⇒厚い / あつい⇒熱い / あつい⇒暑い | no | yes |
| このほんはあつい | あつい = 厚い | あつい⇒厚い / あつい⇒厚い / あつい⇒熱い | yes | yes |
| はながさく | はな = 花 | (cut differently) / (cut differently) / はな⇒ハナ | no | no |
| はなをかむ | はな = 鼻 | はな⇒端 / はな⇒端 / はな⇒ハナ | no | no |
| にわにはにわにわとりがいる | にわとり = 鶏 | にわ⇒庭 / にわ⇒庭 / にわ⇒庭 | no | no |
| せかいのうちに おまえほど | せかい = 世界 | せかい⇒世界 / せかい⇒世界 / せかい⇒世界 | yes | yes |

First path right: 8 of 20. Right within three paths: 14 of 20.
