# lindera-native-unidic against lindera-native-unidic-csj

| Run | Startup ms | RSS after load MB | RSS after all texts MB | Tokens per second |
| --- | --- | --- | --- | --- |
| lindera-native-unidic | 18 | 43 | 363 | 77843 |
| lindera-native-unidic-csj | 15 | 42 | 499 | 48657 |

## Hard cases

| Text | lindera-native-unidic | lindera-native-unidic-csj |
| --- | --- | --- |
| 封魔鉱を採掘する。 | 封[封] 魔[魔] 鉱[鉱] を[を] 採掘[採掘] する[為る] 。[。] | 封[封] 魔[魔] 鉱[鉱] を[を] 採掘[採掘] する[為る] 。[。] |
| すげぇな、お前。 | すげぇ[凄い] な[な] 、[、] お前[御前] 。[。] | すげぇ[凄い] な[な] 、[、] お前[御前] 。[。] |
| あっぶね、死ぬとこだった。 | あっ[あっ] ぶね[船] 、[、] 死ぬ[死ぬ] とこ[所] だっ[だ] た[た] 。[。] | あっ[あっ] ぶ[ぶっ] ね[ね] 、[、] 死ぬ[死ぬ] とこ[所] だっ[だ] た[た] 。[。] |
| やべぇ、うるせぇよ。 | や[や] べ[べい] ぇ[ぇ] 、[、] うるせぇ[煩い] よ[よ] 。[。] | やべ[やばい] ぇ[ぇ] 、[、] うるせぇ[煩い] よ[よ] 。[。] |
| 先に言っとくけど、買っといて。 | 先[先] に[に] 言っ[言う] とく[とく] けど[けれど] 、[、] 買っ[買う] とい[とく] て[て] 。[。] | 先[先] に[に] 言っ[言う] とく[とく] けど[けれど] 、[、] 買っ[買う] とい[とく] て[て] 。[。] |
| 忘れちゃった。見てる。食べなきゃ。 | 忘れ[忘れる] ちゃっ[ちゃう] た[た] 。[。] 見[見る] てる[てる] 。[。] 食べ[食べる] なきゃ[ない] 。[。] | 忘れ[忘れる] ちゃっ[ちゃう] た[た] 。[。] 見[見る] てる[てる] 。[。] 食べ[食べる] なきゃ[ない] 。[。] |
| そうやけど、わからへん。 | そう[そう] や[や] けど[けれど] 、[、] わから[分かる] へん[へん] 。[。] | そう[そう] や[や] けど[けれど] 、[、] わから[分かる] へん[へん] 。[。] |
| ほんまに知らんで。あかんやろ。 | ほんま[本真] に[に] 知ら[知る] ん[ず] で[で] 。[。] あ[あー] かん[彼] やろ[や] 。[。] | ほんま[本真] に[に] 知ら[知る] ん[ず] で[で] 。[。] あか[明く] ん[ず] やろ[や] 。[。] |
| ｽｺﾞｲ ｶﾞﾝﾀﾞﾑ ﾊﾝｶｸ | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] |
| すごい人。凄い人。スゴイ人。 | すごい[凄い] 人[人] 。[。] 凄い[凄い] 人[人] 。[。] スゴイ[凄い] 人[人] 。[。] | すごい[凄い] 人[人] 。[。] 凄い[凄い] 人[人] 。[。] スゴイ[凄い] 人[人] 。[。] |
| 出来る。できる。分かる。わかる。 | 出来る[出来る] 。[。] できる[出来る] 。[。] 分かる[分かる] 。[。] わかる[分かる] 。[。] | 出来る[出来る] 。[。] できる[出来る] 。[。] 分かる[分かる] 。[。] わかる[分かる] 。[。] |
| 綺麗。きれい。キレイ。子供。子ども。 | 綺麗[奇麗] 。[。] きれい[奇麗] 。[。] キレイ[奇麗] 。[。] 子供[子供] 。[。] 子ども[子供] 。[。] | 綺麗[奇麗] 。[。] きれい[奇麗] 。[。] キレイ[奇麗] 。[。] 子供[子供] 。[。] 子ども[子供] 。[。] |

## Per text

| Text | Lines | Unknown content tokens, lindera-native-unidic | Unknown content tokens, lindera-native-unidic-csj | Lines cut differently |
| --- | --- | --- | --- | --- |
| subs-1 | 10417 | 382 (1.4%) | 221 (0.8%) | 926 (8.9%) |
| subs-2 | 12245 | 407 (1.2%) | 440 (1.3%) | 335 (2.7%) |
| subs-3 | 5642 | 30 (0.2%) | 43 (0.3%) | 193 (3.4%) |
| subs-4 | 6622 | 72 (0.4%) | 64 (0.4%) | 269 (4.1%) |
| subs-5 | 1672 | 117 (2.4%) | 133 (2.8%) | 68 (4.1%) |
| subs-6 | 3235 | 193 (2.1%) | 217 (2.4%) | 184 (5.7%) |
| transcript | 694 | 5 (0.1%) | 4 (0.1%) | 19 (2.7%) |
| lyrics | 65 | 42 (17.6%) | 31 (13.6%) | 9 (13.8%) |
| prose | 75 | 0 (0.0%) | 0 (0.0%) | 10 (13.3%) |
| wiki-miku | 497 | 763 (6.5%) | 525 (4.6%) | 200 (40.2%) |
| wiki-danmachi | 814 | 752 (2.5%) | 919 (3.1%) | 364 (44.7%) |

## Unknown words that the second run knows

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## Words unknown only in the second run

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## Most frequent segmentation changes

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- MIKU → M·I·K·U ×60
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- EXPO → E·X·P·O ×43
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- feat → f·e·a·t ×15

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## Grouping key stability

150861 known content tokens have the same span in both runs. The grouping key differs for 5165 of them (3.42%), across 941 distinct words.

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._
