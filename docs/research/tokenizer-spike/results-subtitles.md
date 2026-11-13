# Tokenizer spike: measured output

Node v24.22.1, macOS arm64. Token notation: `surface[lemma ⇒ grouping key]`. The grouping key appears only when it differs from the lemma. A `?` after the surface marks an unknown word.

## Startup, memory and speed

| Candidate | Starts under Node 24 | Startup ms | RSS after load MB | RSS after run MB | Tokens per second |
| --- | --- | --- | --- | --- | --- |
| lindera-unidic | yes | 415 | 663 | 846 | 63466 |
| lindera-sudachidict | yes | 1026 | 1780 | 1924 | 66159 |
| lindera-ipadic | yes | 179 | 229 | 376 | 71264 |
| kuromoji | yes | 503 | 430 | 567 | 108114 |
| sudachi-wasm | yes | 2698 | 448 | 429 | 45066 |

## Hard cases

### Rare compound: 封魔鉱を採掘する。

| Candidate | Tokens |
| --- | --- |
| lindera-unidic | 封[封 ⇒ 封(フウ)] 魔[魔 ⇒ 魔(マ)] 鉱[鉱 ⇒ 鉱(コウ)] を[を ⇒ を(ヲ)] 採掘[採掘 ⇒ 採掘(サイクツ)] する[する ⇒ 為る(スル)] 。[。 ⇒ 。()] |
| lindera-sudachidict | 封[封] 魔[魔] 鉱[鉱] を[を] 採掘[採掘] する[為る] 。[。] |
| lindera-ipadic | 封[封] 魔[魔] 鉱[鉱] を[を] 採掘[採掘] する[する] 。[。] |
| kuromoji | 封[封] 魔[魔] 鉱[鉱] を[を] 採掘[採掘] する[する] 。[。] |
| sudachi-wasm | 封[封] 魔[魔] 鉱[鉱] を[を] 採掘[採掘] する[する ⇒ 為る] 。[。] |

### Colloquial sound change: すげぇな、お前。

| Candidate | Tokens |
| --- | --- |
| lindera-unidic | すげぇ[すごい ⇒ 凄い(スゴイ)] な[な ⇒ な(ナ)] 、[、 ⇒ 、()] お前[お前 ⇒ 御前(オマエ)] 。[。 ⇒ 。()] |
| lindera-sudachidict | すげぇ[凄い] な[な] 、[、] お前[御前] 。[。] |
| lindera-ipadic | すげ[すげる] ぇな?[ぇな] 、[、] お前[お前] 。[。] |
| kuromoji | すげ[すげる] ぇな?[ぇな] 、[、] お前[お前] 。[。] |
| sudachi-wasm | すげぇ[すげぇ ⇒ 凄い] な[な] 、[、] お前[お前 ⇒ 御前] 。[。] |

### Colloquial sound change: あっぶね、死ぬとこだった。

| Candidate | Tokens |
| --- | --- |
| lindera-unidic | あっ[あっ ⇒ あっ(アッ)] ぶね[ふね ⇒ 船(フネ)] 、[、 ⇒ 、()] 死ぬ[死ぬ ⇒ 死ぬ(シヌ)] とこ[とこ ⇒ 所(トコロ)] だっ[だ ⇒ だ(ダ)] た[た ⇒ た(タ)] 。[。 ⇒ 。()] |
| lindera-sudachidict | あっ[あっ] ぶね[船] 、[、] 死ぬ[死ぬ] とこ[とこ] だっ[だ] た[た] 。[。] |
| lindera-ipadic | あっ[あっ] ぶ[ぶる] ね[ね] 、[、] 死ぬ[死ぬ] とこ[とこ] だっ[だ] た[た] 。[。] |
| kuromoji | あっ[あっ] ぶ[ぶる] ね[ね] 、[、] 死ぬ[死ぬ] とこ[とこ] だっ[だ] た[た] 。[。] |
| sudachi-wasm | あっ[あっ] ぶね[ぶね ⇒ 船] 、[、] 死ぬ[死ぬ] とこ[とこ] だっ[だ] た[た] 。[。] |

### Colloquial sound change: やべぇ、うるせぇよ。

| Candidate | Tokens |
| --- | --- |
| lindera-unidic | や[や ⇒ や(ヤ)] べ[べ ⇒ べい(ベイ)] ぇ[ぇ ⇒ ぇ()] 、[、 ⇒ 、()] うるせぇ[うるさい ⇒ 煩い(ウルサイ)] よ[よ ⇒ よ(ヨ)] 。[。 ⇒ 。()] |
| lindera-sudachidict | や[や] べ[べい] ぇ[ぇ] 、[、] うるせぇ[煩い] よ[よ] 。[。] |
| lindera-ipadic | や[や] べ[べ] ぇ?[ぇ] 、[、] うる[うる] せ[せる] ぇよ?[ぇよ] 。[。] |
| kuromoji | や[や] べ[べ] ぇ?[ぇ] 、[、] うる[うる] せ[せる] ぇよ?[ぇよ] 。[。] |
| sudachi-wasm | や[や] べ[べ ⇒ べい] ぇ[ぇ] 、[、] うるせぇ[うるせぇ ⇒ 煩い] よ[よ] 。[。] |

### Contraction とく: 先に言っとくけど、買っといて。

| Candidate | Tokens |
| --- | --- |
| lindera-unidic | 先[先 ⇒ 先(サキ)] に[に ⇒ に(ニ)] 言っ[言う ⇒ 言う(イウ)] とく[とく ⇒ とく(トク)] けど[けど ⇒ けれど(ケレド)] 、[、 ⇒ 、()] 買っ[買う ⇒ 買う(カウ)] とい[とく ⇒ とく(トク)] て[て ⇒ て(テ)] 。[。 ⇒ 。()] |
| lindera-sudachidict | 先[先] に[に] 言っ[言う] とく[とく] けど[けれど] 、[、] 買っ[買う] とい[とく] て[て] 。[。] |
| lindera-ipadic | 先[先] に[に] 言っ[言う] とく[とく] けど[けど] 、[、] 買っ[買う] とい[とく] て[て] 。[。] |
| kuromoji | 先[先] に[に] 言っ[言う] とく[とく] けど[けど] 、[、] 買っ[買う] とい[とく] て[て] 。[。] |
| sudachi-wasm | 先[先] に[に] 言っ[言う] とく[とく] けど[けど ⇒ けれど] 、[、] 買っ[買う] とい[とく] て[て] 。[。] |

### Contraction ちゃう, てる: 忘れちゃった。見てる。食べなきゃ。

| Candidate | Tokens |
| --- | --- |
| lindera-unidic | 忘れ[忘れる ⇒ 忘れる(ワスレル)] ちゃっ[ちゃう ⇒ ちゃう(チャウ)] た[た ⇒ た(タ)] 。[。 ⇒ 。()] 見[見る ⇒ 見る(ミル)] てる[てる ⇒ てる(テル)] 。[。 ⇒ 。()] 食べ[食べる ⇒ 食べる(タベル)] なきゃ[ない ⇒ ない(ナイ)] 。[。 ⇒ 。()] |
| lindera-sudachidict | 忘れ[忘れる] ちゃっ[ちゃう] た[た] 。[。] 見[見る] てる[てる] 。[。] 食べ[食べる] なきゃ[ない] 。[。] |
| lindera-ipadic | 忘れ[忘れる] ちゃっ[ちゃう] た[た] 。[。] 見[見る] てる[てる] 。[。] 食べ[食べる] なきゃ[ない] 。[。] |
| kuromoji | 忘れ[忘れる] ちゃっ[ちゃう] た[た] 。[。] 見[見る] てる[てる] 。[。] 食べ[食べる] なきゃ[ない] 。[。] |
| sudachi-wasm | 忘れ[忘れる] ちゃっ[ちゃう] た[た] 。[。] 見[見る] てる[てる] 。[。] 食べ[食べる] なきゃ[ない] 。[。] |

### Kansai-ben: そうやけど、わからへん。

| Candidate | Tokens |
| --- | --- |
| lindera-unidic | そう[そう ⇒ そう(ソウ)] や[や ⇒ や(ヤ)] けど[けど ⇒ けれど(ケレド)] 、[、 ⇒ 、()] わから[わかる ⇒ 分かる(ワカル)] へん[へん ⇒ へん(ヘン)] 。[。 ⇒ 。()] |
| lindera-sudachidict | そう[そう] や[や] けど[けれど] 、[、] わから[分かる] へん[へん] 。[。] |
| lindera-ipadic | そう[そう] や[や] けど[けど] 、[、] わから[わかる] へん[へん] 。[。] |
| kuromoji | そう[そう] や[や] けど[けど] 、[、] わから[わかる] へん[へん] 。[。] |
| sudachi-wasm | そう[そう] や[や] けど[けど ⇒ けれど] 、[、] わから[わかる ⇒ 分かる] へん[へん] 。[。] |

### Kansai-ben: ほんまに知らんで。あかんやろ。

| Candidate | Tokens |
| --- | --- |
| lindera-unidic | ほんま[ほんま ⇒ 本真(ホンマ)] に[に ⇒ に(ニ)] 知ら[知る ⇒ 知る(シル)] ん[ぬ ⇒ ず(ズ)] で[で ⇒ で(デ)] 。[。 ⇒ 。()] あ[あ ⇒ あー(アー)] かん[かん ⇒ 彼(カ)] やろ[や ⇒ や(ヤ)] 。[。 ⇒ 。()] |
| lindera-sudachidict | ほんま[本真] に[に] 知ら[知る] ん[ず] で[で] 。[。] あ[あー] かん[彼] やろ[や] 。[。] |
| lindera-ipadic | ほんま[ほんま] に[に] 知ら[知る] ん[ん] で[で] 。[。] あかん[あかん] やろ[や] 。[。] |
| kuromoji | ほんま[ほんま] に[に] 知ら[知る] ん[ん] で[で] 。[。] あかん[あかん] やろ[や] 。[。] |
| sudachi-wasm | ほんま[ほんま ⇒ 本真] に[に] 知ら[知る] ん[ぬ ⇒ ず] で[で] 。[。] あか[あく] ん[ぬ ⇒ ず] やろ[や] 。[。] |

### Half-width katakana: ｽｺﾞｲ ｶﾞﾝﾀﾞﾑ ﾊﾝｶｸ

| Candidate | Tokens |
| --- | --- |
| lindera-unidic | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] |
| lindera-sudachidict | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] |
| lindera-ipadic | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] |
| kuromoji | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] |
| sudachi-wasm | ｽｺﾞｲ[スゴイ ⇒ 凄い] ｶﾞﾝﾀﾞﾑ[ガンダム] ﾊﾝｶｸ[ハンカク] |

### Spelling variants: すごい人。凄い人。スゴイ人。

| Candidate | Tokens |
| --- | --- |
| lindera-unidic | すごい[すごい ⇒ 凄い(スゴイ)] 人[人 ⇒ 人(ヒト)] 。[。 ⇒ 。()] 凄い[凄い ⇒ 凄い(スゴイ)] 人[人 ⇒ 人(ヒト)] 。[。 ⇒ 。()] スゴイ[スゴイ ⇒ 凄い(スゴイ)] 人[人 ⇒ 人(ヒト)] 。[。 ⇒ 。()] |
| lindera-sudachidict | すごい[凄い] 人[人] 。[。] 凄い[凄い] 人[人] 。[。] スゴイ[凄い] 人[人] 。[。] |
| lindera-ipadic | すごい[すごい] 人[人] 。[。] 凄い[凄い] 人[人] 。[。] スゴイ?[スゴイ] 人[人] 。[。] |
| kuromoji | すごい[すごい] 人[人] 。[。] 凄い[凄い] 人[人] 。[。] スゴイ?[スゴイ] 人[人] 。[。] |
| sudachi-wasm | すごい[すごい ⇒ 凄い] 人[人] 。[。] 凄い[凄い] 人[人] 。[。] スゴイ[スゴイ ⇒ 凄い] 人[人] 。[。] |

### Spelling variants: 出来る。できる。分かる。わかる。

| Candidate | Tokens |
| --- | --- |
| lindera-unidic | 出来る[出来る ⇒ 出来る(デキル)] 。[。 ⇒ 。()] できる[できる ⇒ 出来る(デキル)] 。[。 ⇒ 。()] 分かる[分かる ⇒ 分かる(ワカル)] 。[。 ⇒ 。()] わかる[わかる ⇒ 分かる(ワカル)] 。[。 ⇒ 。()] |
| lindera-sudachidict | 出来る[出来る] 。[。] できる[出来る] 。[。] 分かる[分かる] 。[。] わかる[分かる] 。[。] |
| lindera-ipadic | 出来る[出来る] 。[。] できる[できる] 。[。] 分かる[分かる] 。[。] わかる[わかる] 。[。] |
| kuromoji | 出来る[出来る] 。[。] できる[できる] 。[。] 分かる[分かる] 。[。] わかる[わかる] 。[。] |
| sudachi-wasm | 出来る[出来る] 。[。] できる[できる ⇒ 出来る] 。[。] 分かる[分かる] 。[。] わかる[わかる ⇒ 分かる] 。[。] |

### Spelling variants: 綺麗。きれい。キレイ。子供。子ども。

| Candidate | Tokens |
| --- | --- |
| lindera-unidic | 綺麗[綺麗 ⇒ 奇麗(キレイ)] 。[。 ⇒ 。()] きれい[きれい ⇒ 奇麗(キレイ)] 。[。 ⇒ 。()] キレイ[キレイ ⇒ 奇麗(キレイ)] 。[。 ⇒ 。()] 子供[子供 ⇒ 子供(コドモ)] 。[。 ⇒ 。()] 子ども[子ども ⇒ 子供(コドモ)] 。[。 ⇒ 。()] |
| lindera-sudachidict | 綺麗[奇麗] 。[。] きれい[奇麗] 。[。] キレイ[奇麗] 。[。] 子供[子供] 。[。] 子ども[子供] 。[。] |
| lindera-ipadic | 綺麗[綺麗] 。[。] きれい[きれい] 。[。] キレイ[キレイ] 。[。] 子供[子供] 。[。] 子ども[子ども] 。[。] |
| kuromoji | 綺麗[綺麗] 。[。] きれい[きれい] 。[。] キレイ[キレイ] 。[。] 子供[子供] 。[。] 子ども[子ども] 。[。] |
| sudachi-wasm | 綺麗[綺麗 ⇒ 奇麗] 。[。] きれい[きれい ⇒ 奇麗] 。[。] キレイ[キレイ ⇒ 奇麗] 。[。] 子供[子供] 。[。] 子ども[子ども ⇒ 子供] 。[。] |

## Offsets

| Candidate | Hard-case offsets slice back to the surface | Output with the engine `unicode_normalize` filter | Surfaces equal the original slice |
| --- | --- | --- | --- |
| lindera-unidic | yes | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] 。[。 ⇒ 。()] ①[① ⇒ 一(イチ)] ㍍[㍍ ⇒ ㍍()] ＡＢＣ[ＡＢＣ ⇒ ＡＢＣ(エービーシー)] | yes |
| lindera-sudachidict | yes | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] 。[。] ①㍍?[①㍍] ＡＢＣ?[ＡＢＣ] | yes |
| lindera-ipadic | yes | ｽｺﾞｲ?[ｽｺﾞｲ] ｶﾞﾝﾀﾞﾑ?[ｶﾞﾝﾀﾞﾑ] ﾊﾝｶｸ?[ﾊﾝｶｸ] 。[。] ①㍍?[①㍍] ＡＢＣ[ＡＢＣ] | yes |
| kuromoji | yes | n/a | n/a |
| sudachi-wasm | yes | n/a | n/a |

Lines in the seven texts where raw offsets did not slice back to the surface (no normalization applied):

| Candidate | Lines with wrong offsets |
| --- | --- |
| lindera-unidic | 0 |
| lindera-sudachidict | 0 |
| lindera-ipadic | 0 |
| kuromoji | 2 |
| sudachi-wasm | 0 |

## NFKC applied in JavaScript before tokenizing

Offsets are mapped back with a per-cluster index table. Unknown counts are content tokens in the first text.

| Candidate | Tokens | Mapped spans point at the original | Subtitle unknowns raw | Subtitle unknowns after NFKC |
| --- | --- | --- | --- | --- |
| lindera-unidic | スゴイ[スゴイ ⇒ 凄い(スゴイ)] ガンダム[ガンダム ⇒ ガンダム(ガンダム)] ハン[ハン ⇒ ハン(ハン)] カク[カク ⇒ カク(カク)] 。[。 ⇒ 。()] A[A ⇒ Ａ(エー)] B[B ⇒ Ｂ(ビー)] C[C ⇒ Ｃ(シー)] 1[1 ⇒ 一(イチ)] 2[2 ⇒ 二(ニ)] 3[3 ⇒ 三(サン)] ![! ⇒ ！()] | yes | 874 | 363 |
| lindera-sudachidict | スゴイ[凄い] ガンダム[ガンダム] ハン[ハン] カク[カク] 。[。] ABC?[ABC] 1[1] 2[2] 3[3] ![!] | yes | 6458 | 199 |
| lindera-ipadic | スゴイ?[スゴイ] ガン[ガン] ダム[ダム] ハン[ハン] カク[カク] 。[。] ABC?[ABC] 123?[123] !?[!] | yes | 1680 | 7393 |
| kuromoji | スゴイ?[スゴイ] ガン[ガン] ダム[ダム] ハン[ハン] カク[カク] 。[。] ABC?[ABC] 123?[123] !?[!] | yes | 1219 | 7397 |
| sudachi-wasm | スゴイ[スゴイ ⇒ 凄い] ガンダム[ガンダム] ハンカク[ハンカク] 。[。] ABC[ABC] 123?[123] ![!] | yes | 565 | 565 |

## User dictionary for 封魔鉱 (Lindera only)

| Candidate | Tokens with a one-line user dictionary |
| --- | --- |
| lindera-unidic | 封魔鉱[封魔鉱] を[を ⇒ を(ヲ)] 採掘[採掘 ⇒ 採掘(サイクツ)] する[する ⇒ 為る(スル)] 。[。 ⇒ 。()] |
| lindera-sudachidict | 封魔鉱[封魔鉱] を[を] 採掘[採掘] する[為る] 。[。] |
| lindera-ipadic | 封魔鉱[封魔鉱] を[を] 採掘[採掘] する[する] 。[。] |

## Sudachi split modes (sudachi-wasm only)

| Text | Mode A | Mode C |
| --- | --- | --- |
| 封魔鉱を採掘する。 | 封 / 魔 / 鉱 / を / 採掘 / する / 。 | 封 / 魔 / 鉱 / を / 採掘 / する / 。 |
| 選挙管理委員会 | 選挙 / 管理 / 委員 / 会 | 選挙 / 管理 / 委員 / 会 |

## Text: subs-1

_This section measured a copyrighted text. Its examples are removed; the counts for it are in the summary tables._

## Text: subs-2

_This section measured a copyrighted text. Its examples are removed; the counts for it are in the summary tables._

## Text: subs-3

_This section measured a copyrighted text. Its examples are removed; the counts for it are in the summary tables._

## Text: subs-4

_This section measured a copyrighted text. Its examples are removed; the counts for it are in the summary tables._

## Text: subs-5

_This section measured a copyrighted text. Its examples are removed; the counts for it are in the summary tables._

## Text: subs-6

_This section measured a copyrighted text. Its examples are removed; the counts for it are in the summary tables._
