# lindera-native-unidic against lindera-native-unidic202512

| Run | Startup ms | RSS after load MB | RSS after all texts MB | Tokens per second |
| --- | --- | --- | --- | --- |
| lindera-native-unidic | 21 | 43 | 356 | 63149 |
| lindera-native-unidic202512 | 16 | 43 | 536 | 34887 |

## Hard cases

| Text | lindera-native-unidic | lindera-native-unidic202512 |
| --- | --- | --- |
| 封魔鉱を採掘する。 | 封[封] 魔[魔] 鉱[鉱] を[を] 採掘[採掘] する[為る] 。[。] | 封[封] 魔[魔] 鉱[鉱] を[を] 採掘[採掘] する[為る] 。[。] |
| すげぇな、お前。 | すげぇ[凄い] な[な] 、[、] お前[御前] 。[。] | すげぇ[凄い] な[な] 、[、] お前[御前] 。[。] |
| あっぶね、死ぬとこだった。 | あっ[あっ] ぶね[船] 、[、] 死ぬ[死ぬ] とこ[所] だっ[だ] た[た] 。[。] | あっ[あっ] ぶね[船] 、[、] 死ぬ[死ぬ] とこ[所] だっ[だ] た[た] 。[。] |
| やべぇ、うるせぇよ。 | や[や] べ[べい] ぇ[ぇ] 、[、] うるせぇ[煩い] よ[よ] 。[。] | やべぇ[やばい] 、[、] うるせぇ[煩い] よ[よ] 。[。] |
| 先に言っとくけど、買っといて。 | 先[先] に[に] 言っ[言う] とく[とく] けど[けれど] 、[、] 買っ[買う] とい[とく] て[て] 。[。] | 先[先] に[に] 言っ[言う] とく[とく] けど[けれど] 、[、] 買っ[買う] とい[とく] て[て] 。[。] |
| 忘れちゃった。見てる。食べなきゃ。 | 忘れ[忘れる] ちゃっ[ちゃう] た[た] 。[。] 見[見る] てる[てる] 。[。] 食べ[食べる] なきゃ[ない] 。[。] | 忘れ[忘れる] ちゃっ[ちゃう] た[た] 。[。] 見[見る] てる[てる] 。[。] 食べ[食べる] なきゃ[ない] 。[。] |
| そうやけど、わからへん。 | そう[そう] や[や] けど[けれど] 、[、] わから[分かる] へん[へん] 。[。] | そう[そう] や[や] けど[けれど] 、[、] わから[分かる] へん[へん] 。[。] |
| ほんまに知らんで。あかんやろ。 | ほんま[本真] に[に] 知ら[知る] ん[ず] で[で] 。[。] あ[あー] かん[彼] やろ[や] 。[。] | ほんま[本真] に[に] 知ら[知る] ん[ず] で[で] 。[。] あか[明く] ん[ず] やろ[や] 。[。] |
| ｽｺﾞｲ ｶﾞﾝﾀﾞﾑ ﾊﾝｶｸ | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] |
| すごい人。凄い人。スゴイ人。 | すごい[凄い] 人[人] 。[。] 凄い[凄い] 人[人] 。[。] スゴイ[凄い] 人[人] 。[。] | すごい[凄い] 人[人] 。[。] 凄い[凄い] 人[人] 。[。] スゴイ[凄い] 人[人] 。[。] |
| 出来る。できる。分かる。わかる。 | 出来る[出来る] 。[。] できる[出来る] 。[。] 分かる[分かる] 。[。] わかる[分かる] 。[。] | 出来る[出来る] 。[。] できる[出来る] 。[。] 分かる[分かる] 。[。] わかる[分かる] 。[。] |
| 綺麗。きれい。キレイ。子供。子ども。 | 綺麗[奇麗] 。[。] きれい[奇麗] 。[。] キレイ[奇麗] 。[。] 子供[子供] 。[。] 子ども[子供] 。[。] | 綺麗[奇麗] 。[。] きれい[奇麗] 。[。] キレイ[奇麗] 。[。] 子供[子供] 。[。] 子ども[子供] 。[。] |

## Per text

| Text | Lines | Unknown content tokens, lindera-native-unidic | Unknown content tokens, lindera-native-unidic202512 | Lines cut differently |
| --- | --- | --- | --- | --- |
| subs-1 | 12245 | 407 (1.2%) | 548 (1.6%) | 760 (6.2%) |
| subs-2 | 3776 | 83 (0.8%) | 144 (1.4%) | 231 (6.1%) |
| subs-3 | 5642 | 30 (0.2%) | 41 (0.3%) | 265 (4.7%) |
| subs-4 | 5659 | 78 (0.5%) | 103 (0.6%) | 253 (4.5%) |
| subs-5 | 6622 | 72 (0.4%) | 63 (0.4%) | 353 (5.3%) |
| subs-6 | 1672 | 117 (2.4%) | 120 (2.5%) | 190 (11.4%) |
| prose | 75 | 0 (0.0%) | 0 (0.0%) | 16 (21.3%) |
| lyrics-classic | 43 | 0 (0.0%) | 0 (0.0%) | 6 (14.0%) |
| wiki-miku | 497 | 763 (6.5%) | 693 (6.2%) | 223 (44.9%) |
| wiki-danmachi | 814 | 752 (2.5%) | 854 (2.8%) | 311 (38.2%) |

## Unknown words that the second run knows

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## Words unknown only in the second run

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## Most frequent segmentation changes

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- ？　 → ？·　 ×292
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- ！　 → ！·　 ×136
- …　 → …·　 ×107
- MIKU → M·I·K·U ×67
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- EXPO → E·X·P·O ×41
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- 2·0·2·0 → 2020 ×27
- 2·0·2·4 → 2024 ×27
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- 2·0·1·4 → 2014 ×17
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- 3·0·0 → 300 ×13
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- 2·0·0 → 200 ×10
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- 2·0·1·0 → 2010 ×10
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- Ｄ·Ｆ → ＤＦ ×9
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- DIVA → D·I·V·A ×9
- 2·0·0·8 → 2008 ×9
- 2·0·0·9 → 2009 ×9
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- 1·0·0 → 100 ×8

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## Grouping key stability

136999 known content tokens have the same span in both runs. The grouping key differs for 5397 of them (3.94%), across 728 distinct words.

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._
