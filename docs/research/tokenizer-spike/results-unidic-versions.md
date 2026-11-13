# lindera-native-unidic against lindera-native-unidic2023

| Run | Startup ms | RSS after load MB | RSS after all texts MB | Tokens per second |
| --- | --- | --- | --- | --- |
| lindera-native-unidic | 18 | 43 | 363 | 77843 |
| lindera-native-unidic2023 | 12 | 42 | 493 | 49939 |

## Hard cases

| Text | lindera-native-unidic | lindera-native-unidic2023 |
| --- | --- | --- |
| 封魔鉱を採掘する。 | 封[封] 魔[魔] 鉱[鉱] を[を] 採掘[採掘] する[為る] 。[。] | 封[封] 魔[魔] 鉱[鉱] を[を] 採掘[採掘] する[為る] 。[。] |
| すげぇな、お前。 | すげぇ[凄い] な[な] 、[、] お前[御前] 。[。] | すげぇ[凄い] な[な] 、[、] お前[御前] 。[。] |
| あっぶね、死ぬとこだった。 | あっ[あっ] ぶね[船] 、[、] 死ぬ[死ぬ] とこ[所] だっ[だ] た[た] 。[。] | あっ[あっ] ぶね[船] 、[、] 死ぬ[死ぬ] とこ[所] だっ[だ] た[た] 。[。] |
| やべぇ、うるせぇよ。 | や[や] べ[べい] ぇ[ぇ] 、[、] うるせぇ[煩い] よ[よ] 。[。] | やべ[やばい] ぇ[ぇ] 、[、] うるせぇ[煩い] よ[よ] 。[。] |
| 先に言っとくけど、買っといて。 | 先[先] に[に] 言っ[言う] とく[とく] けど[けれど] 、[、] 買っ[買う] とい[とく] て[て] 。[。] | 先[先] に[に] 言っ[言う] とく[とく] けど[けれど] 、[、] 買っ[買う] とい[とく] て[て] 。[。] |
| 忘れちゃった。見てる。食べなきゃ。 | 忘れ[忘れる] ちゃっ[ちゃう] た[た] 。[。] 見[見る] てる[てる] 。[。] 食べ[食べる] なきゃ[ない] 。[。] | 忘れ[忘れる] ちゃっ[ちゃう] た[た] 。[。] 見[見る] てる[てる] 。[。] 食べ[食べる] なきゃ[ない] 。[。] |
| そうやけど、わからへん。 | そう[そう] や[や] けど[けれど] 、[、] わから[分かる] へん[へん] 。[。] | そう[そう] や[や] けど[けれど] 、[、] わから[分かる] へん[へん] 。[。] |
| ほんまに知らんで。あかんやろ。 | ほんま[本真] に[に] 知ら[知る] ん[ず] で[で] 。[。] あ[あー] かん[彼] やろ[や] 。[。] | ほんま[本真] に[に] 知ら[知る] ん[ず] で[て] 。[。] あ[あー] かん[彼] やろ[や] 。[。] |
| ｽｺﾞｲ ｶﾞﾝﾀﾞﾑ ﾊﾝｶｸ | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] |
| すごい人。凄い人。スゴイ人。 | すごい[凄い] 人[人] 。[。] 凄い[凄い] 人[人] 。[。] スゴイ[凄い] 人[人] 。[。] | すごい[凄い] 人[人] 。[。] 凄い[凄い] 人[人] 。[。] スゴイ[凄い] 人[人] 。[。] |
| 出来る。できる。分かる。わかる。 | 出来る[出来る] 。[。] できる[出来る] 。[。] 分かる[分かる] 。[。] わかる[分かる] 。[。] | 出来る[出来る] 。[。] できる[出来る] 。[。] 分かる[分かる] 。[。] わかる[分かる] 。[。] |
| 綺麗。きれい。キレイ。子供。子ども。 | 綺麗[奇麗] 。[。] きれい[奇麗] 。[。] キレイ[奇麗] 。[。] 子供[子供] 。[。] 子ども[子供] 。[。] | 綺麗[奇麗] 。[。] きれい[奇麗] 。[。] キレイ[奇麗] 。[。] 子供[子供] 。[。] 子ども[子供] 。[。] |

## Per text

| Text | Lines | Unknown content tokens, lindera-native-unidic | Unknown content tokens, lindera-native-unidic2023 | Lines cut differently |
| --- | --- | --- | --- | --- |
| subs-1 | 10417 | 382 (1.4%) | 219 (0.8%) | 725 (7.0%) |
| subs-2 | 12245 | 407 (1.2%) | 543 (1.6%) | 337 (2.8%) |
| subs-3 | 5642 | 30 (0.2%) | 44 (0.3%) | 141 (2.5%) |
| subs-4 | 6622 | 72 (0.4%) | 70 (0.4%) | 180 (2.7%) |
| subs-5 | 1672 | 117 (2.4%) | 129 (2.7%) | 53 (3.2%) |
| subs-6 | 3235 | 193 (2.1%) | 208 (2.3%) | 122 (3.8%) |
| transcript | 694 | 5 (0.1%) | 9 (0.2%) | 15 (2.2%) |
| lyrics | 65 | 42 (17.6%) | 40 (16.9%) | 4 (6.2%) |
| prose | 75 | 0 (0.0%) | 0 (0.0%) | 14 (18.7%) |
| wiki-miku | 497 | 763 (6.5%) | 791 (6.8%) | 112 (22.5%) |
| wiki-danmachi | 814 | 752 (2.5%) | 937 (3.1%) | 282 (34.6%) |

## Unknown words that the second run knows

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## Words unknown only in the second run

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## Most frequent segmentation changes

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- V·e·r → Ver ×13

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## Grouping key stability

151419 known content tokens have the same span in both runs. The grouping key differs for 3314 of them (2.19%), across 766 distinct words.

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._
