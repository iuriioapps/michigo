# lindera-native-unidic against lindera-native-unidic311

| Run | Startup ms | RSS after load MB | RSS after all texts MB | Tokens per second |
| --- | --- | --- | --- | --- |
| lindera-native-unidic | 21 | 43 | 356 | 63149 |
| lindera-native-unidic311 | 10 | 43 | 500 | 68380 |

## Hard cases

| Text | lindera-native-unidic | lindera-native-unidic311 |
| --- | --- | --- |
| 封魔鉱を採掘する。 | 封[封] 魔[魔] 鉱[鉱] を[を] 採掘[採掘] する[為る] 。[。] | 封[封] 魔[魔] 鉱[鉱] を[を] 採掘[採掘] する[為る] 。[。] |
| すげぇな、お前。 | すげぇ[凄い] な[な] 、[、] お前[御前] 。[。] | すげぇ[凄い] な[な] 、[、] お前[御前] 。[。] |
| あっぶね、死ぬとこだった。 | あっ[あっ] ぶね[船] 、[、] 死ぬ[死ぬ] とこ[所] だっ[だ] た[た] 。[。] | あっ[あっ] ぶ[ぶっ] ね[ね] 、[、] 死ぬ[死ぬ] とこ[所] だっ[だ] た[た] 。[。] |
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

| Text | Lines | Unknown content tokens, lindera-native-unidic | Unknown content tokens, lindera-native-unidic311 | Lines cut differently |
| --- | --- | --- | --- | --- |
| subs-1 | 12245 | 407 (1.2%) | 552 (1.6%) | 362 (3.0%) |
| subs-2 | 3776 | 83 (0.8%) | 138 (1.3%) | 129 (3.4%) |
| subs-3 | 5642 | 30 (0.2%) | 48 (0.3%) | 151 (2.7%) |
| subs-4 | 5659 | 78 (0.5%) | 114 (0.7%) | 153 (2.7%) |
| subs-5 | 6622 | 72 (0.4%) | 91 (0.5%) | 170 (2.6%) |
| subs-6 | 1672 | 117 (2.4%) | 123 (2.6%) | 40 (2.4%) |
| prose | 75 | 0 (0.0%) | 0 (0.0%) | 13 (17.3%) |
| lyrics-classic | 43 | 0 (0.0%) | 0 (0.0%) | 5 (11.6%) |
| wiki-miku | 497 | 763 (6.5%) | 542 (4.6%) | 261 (52.5%) |
| wiki-danmachi | 814 | 752 (2.5%) | 795 (2.6%) | 326 (40.0%) |

## Unknown words that the second run knows

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## Words unknown only in the second run

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

## Most frequent segmentation changes

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- 0·0 → 00 ×103
- L·v → Lv ×91
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- 2·0·2·0 → 2020 ×26
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- N·T → NT ×20
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- 1·0 → 10 ×18
- G·A → GA ×18
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- 5·0 → 50 ×16
- G·T → GT ×16
- 2·0·1·4 → 2014 ×16
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- i·n → in ×13
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- V·e·r → Ver ×12
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- MEIKO → MEI·KO ×10
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- I·S·B·N → ISBN ×10
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- YouTube → You·Tube ×9
- 2·0·1·0 → 2010 ×9
- SNOW → S·NOW ×9
- C·M → CM ×9
- 2·0·2·4 → 2024 ×9
_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._

- C·G → CG ×8
- 2·0·1·7 → 2017 ×8

## Grouping key stability

138179 known content tokens have the same span in both runs. The grouping key differs for 2315 of them (1.68%), across 604 distinct words.

_Examples from the corpus are removed here, because the subtitle, transcript and song texts are copyrighted. The numbers above them are kept._
