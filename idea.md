---
title: 拡大するフロントエンド Extend the Frontend
css: ./styles/a1-docs.css
transition: none
lang: ja
scripts:
  - ./styles/bg-noise.mjs
  - ./styles/section-backgrounds/presets.mjs
  - ./styles/section-backgrounds/shaders.mjs
  - ./styles/section-backgrounds/waves.mjs
  - ./styles/section-backgrounds/renderer.mjs
  - ./styles/section-transitions.mjs
  - ./styles/section-backgrounds.mjs
---
<!-- layout: center -->

# 拡大するフロントエンド

Frontend Conference 2026 / Amagi

---
<!-- transition: fade -->
<!-- 間 -->

--- 
<!-- layout: center -->
<!-- transition: fade -->

# フロントエンドとは？

---

## ユーザー ← フロントエンド → アプリ

- ユーザーとデータの間の部分

---

## 例: Next.jsアプリ

- DBからデータを取り出して、DOMを描画する
- ユーザーの操作をデータに変換してサーバーにわたす

本当に？

---

DOMを描画する

-> DOMがrectに分解され、ピクセルに描画されて、ユーザーの脳に届く

今日はこの話をします

--- 

## こんにちは Amagi です

- Web Graphics Engineer
- カナダ バンクーバー在住
- VJとしても活動

TODO: VJの写真貼る

---
## VFX-JS

TODO: VFX-JSの紹介を貼る


---

## InVideo

TODO: 紹介動画を貼る

---
<!-- section: Intro -->

## AI動画生成 + 編集アプリ

- 僕は2021年から開発に参加 (VFX-JS経由でスカウト)
- この5年で、何度かpivot
  - 開発パラダイムもそのたびに変化してきた

---

## サービスの変遷

- 2021-2023: Web動画編集
  - WebGL + React
  - サーバサイドElectron
- 2023-2025: AI動画生成
  - Rust / WebAssembly スタックに移行
  - 基本的なUIはReactで、動画エンジンだけRust
- 2026: AI時代の高度な動画編集
  - 完全なRust GUIアプリ    

---

## 開発パラダイムの変遷

- 2021-2023: 手書き
  - TypeScriptをゴリゴリ書く
- 2023-2025: AI活用が始まる
  - 全社員にCursor/Claude支給
- 2026: Software Factory
  - 数千行のPRは当たり前
  - AIによるレビュー

---

## 一方その頃、ブラウザでは……

- WebSocket (2011年12月)
- WebAudio (2011年)
- WebAssembly (2017年3月)
- OPFS (2020年10月)
- WebCodecs (2021年9月)
- WebGPU (2023年5月 ※GA未達)

Webで出来ることを拡張する機能が続々登場している

---

## 動画編集 = エクストリーム総合格闘技

- コンピューターグラフィックス
- テキスト処理
- 音声処理
- データ同期

この発表では、動画編集アプリの事例を通じて<br>
「普通のWeb」から逸脱する領域のWeb開発を紹介します

---
<!-- layout: center -->
<!-- transition: lens_distortion -->
<!-- section: Ⅰ. Graphics on Wasm -->

### Ⅰ.
# Graphics on Wasm

---

## なぜDOMを捨てたか

- 2026: 本格的な動画編集アプリへpivot
  - タイムライン上に大量の要素、60fpsのプレビュー
  - Web / iOS / Android で同じ見た目・同じ挙動
  - プレビューと書き出しで同じ描画結果
- DOM + React では限界が来た

TODO: 具体的に何がつらかったか1つ

---

## 前例: DOMを使わないWeb GUI

- Figma: C++ → Wasm、WebGL → WebGPU
- Google Docs: canvas描画に移行 (2021)
- Flutter Web: CanvasKit (Skia on Wasm)
- egui, Bevy etc: Rust製GUIをWasmで動かす

我々だけの奇策ではない

---

## InVideoのアーキテクチャ

TODO: 図を描く

- コアはRust (エンジン + UI)
  - Web: Wasm + React shell
  - iOS / Android: Rust FFI + Flutter
- プラットフォームに頼る部分もある
  - 動画デコード: WebCodecs / VideoToolbox / MediaCodec

---

## Graphics Engine

- 〜2025: notan
  - Rust製の軽量クロスプラットフォームゲームエンジン
  - TODO: 何ができなかったか (例: レンダーターゲットの制御, float16, compute)
- 2026: wgpuベースの自前エンジン
  - WebGPU / WebGL2 / Metal / Vulkan を同じコードで

TODO: 移行後の数字 (fps, ロード時間)

---

## パイプライン (仮)

```
Timeline (Rustのstate)
  ↓ 時刻 t を評価
Scene / Layer tree
  ↓
Render graph   ← Video / Text / Color (Ⅱで話す)
  ↓
wgpu ─┬→ canvas  (プレビュー)
      └→ encoder (書き出し)
```

---

## wgpu on Web の現実

- WebGPU非対応環境: WebGL2にfallback
- Wasmのバイナリサイズ、初回ロード
- スレッド: SharedArrayBuffer には COOP/COEP が必須
- Worker + OffscreenCanvas
- Wasm ↔ JS 境界のコスト (VideoFrameの受け渡し)

TODO: 実際にハマったものだけ残す

---

## DOMを捨てて失うもの

- アクセシビリティ
- IME / テキスト入力
- コピペ、スクロール、右クリック
- DevToolsの要素インスペクタ

TODO: どう対処したか (例: 隠しtextareaでIME)

---

## 余談

- OSS (VEDA, VFX-JS) の経験が役に立った
  - パラメーター定義、エフェクト合成など
  - このスライドもVFX-JSで動いている

--- 

# 覚悟を決める

GUIを自前で描く → **ブラウザに頼れない**

ブラウザがやってくれていたことを自前で実装する

- 動画: ストリーミング、seek、デコード
- テキスト: shaping、rasterize
- 色: 色空間、HDR

→ Ⅱで見ていく


---
<!-- layout: center -->
<!-- transition: lens_distortion -->
<!-- section: Ⅱ. DOMの外側 -->

### Ⅱ.
# DOMの外側

---

## Case 1. テキスト描画

- Webブラウザは、テキストを高速に描画してくれる
- 我々はブラウザに頼れない
  - もっと低レベルなデータがほしい
  - 文字のbounding box
  - 文字の形 (glyph) 情報そのもの

---

## Text rendering in InVideo

- JS時代: CanvasKit
  - SkiaをWebAssembly化したライブラリ
- Wasm初期: Slug
  - shaping + rasterizeまで含めた包括的なエンジン
  - ゲームでよく使われるテキストエンジン
  - 多言語対応に難あり
- 2025: 独自エンジンに移行
  - 多言語対応
  - 1文字単位/行単位のシェーダーアニメーション

---
## テキスト描画の流れ

- テキスト内の文字から、フォント内の対応するglyphを探す
- 合字処理etc: 使用するglyphを決定
- shaping: glyphの位置を決定
- rasterize: glyphのカーブ情報でピクセルを塗る

--- 

## 「1文字単位」のアニメーション……？

日本語では "文字" とglyphの単位がほぼ一対一で対応

TODO: glyphsで日本語フォントの画面だす


---

## 他の言語ではそうではない!  

- ヒンディー語: 子音と母音を組み合わせて1つの文字を構成<br>
  例: नमस्ते
- アラビア語、ヘブライ語: 基本的に子音のみ、補助的に母音記号を付ける<br>
  例: العَرَبِيَّة
- 絵文字: ZWJ<br>
  例: ❤️ + 🔥 = ❤️‍🔥
  
etc...

---

## "1文字" とは?

- すべての言語にあてはまる "1文字" という概念は存在しない
  - Codepoint
  - 書記素 (Grapheme Cluster)
  - Glyph Cluster: Shaping時に使われるGlyphの塊


--- 

## 例: ナマステ

<div align="center" style="font-size: 3rem">नमस्ते</div>

- ナマステ
  - Graphemeはこの配置
  - Glyphはこの配置

---

## 「1文字単位」のアニメーション

- Shaping情報を取得し
- Graphemeごとに描画して
- 元の位置に配置してからアニメーションを行う必要がある！

---

## 先行事例

- JSライブラリ (motion.dev, anime.js etc)
  - Graphemeの分割だけして、shaping/描画はブラウザに任せる
- 動画編集ソフト (After Effects etc)
  - 文字は 2D bézier path として描画する
  - 一番柔軟だが重くなる



--- 

## ラスタライズ

glyphの位置がわかったら、次はピクセルを黒く塗る必要がある

- ラスタライズだけでも膨大な研究がある！
  - Slugは特定の条件では未だにSOTA
  - Figma, Rive: 独自エンジン
  - Loop-Blinnアルゴリズム (Microsoftが特許を保持 (2026/04失効))
- 我々はvelloを使用
  - CPU側 2d pathエンジン
  - CPUレンダラのほうが都合がよかった
    - 十分速い
    - アニメーション


---

## 単語ごとのアニメーション

- 文節が空白区切りではない言語では、形態素解析が必要
- Intl.Segmenter: 単語区切りはできるが、文節区切りは不可能
  - `文字は最高` → `文字/は/最高` となってしまう
- 形態素解析ライブラリが必要
  - 日本語: Sudachi
  - 中国語: Jieba


<!-- タイ語も同じ仕組みで対応可能なはずだが、未対応 -->

---

## Text Shaping proposal

![](assets/text-shaping-proposal.webp)

[参考: JSConfにおけるpetamoriken氏の発表](https://speakerdeck.com/petamoriken/canvas-2d-context-next?slide=15)

--- 

## Text shapingがブラウザにやってくる

しかし

- 我々は今すぐリリースしたい！
- クロスプラットフォームで動かしたい

　　→ Rust / WebAssemblyのアプローチが必要

結局、**出来ることを尽くしてハックする姿勢が必要**


---

## テキストは総合格闘技

- 言語や文字体系の差異を学ぶ必要がある
- 必然的に歴史に詳しくなる
- ラスタライズにおいてはコンピューターグラフィックスが必要

---

## Case2. 動画ファイル

Webで動画を再生したいなら `<video>` 要素があるが……

- フレーム単位でseekしたい
- WebCodecsでh264からフレームデータを取り出す
- RGBAで取得できる


---

### 例: video要素でseekする

```js
async function seekToFrame(video, frame, fps) {
  // frame index
  const target = frame / fps;

  // Request seek
  await new Promise((resolve) => {
    video.addEventListener("seeked", () => resolve(), { once: true });
    video.currentTime = target;
  });

  // seeked の時点では、まだ画面に新しいフレームが出ていないことがある！
  const meta = await new Promise((resolve) =>
    video.requestVideoFrameCallback((_now, m) => resolve(m)),
  );

  // WebGLでtextureとして扱うなり、VideoFrameに変換するなり
  ... 
}
```

---

- `<video>` はブラウザが賢くロードしてくれるので、細かい制御ができない
  (例: ストリーミングにおけるchunkの指定)
- HDR対応などが難しい（後述）

→ 自前でロード / decode処理を書くしかない！

---

## Video streaming

- HLSが主流
  - プレイリスト (.m3u8) + 数秒ごとのセグメント (TS / fMP4)
  - 帯域に合わせて画質を切り替える (ABR)
- Webでは hls.js が MSE 経由で `<video>` に流し込む
  - 結局 `<video>` なので、フレーム単位の制御はできない

## 再生と編集は違う

| 再生 | 編集 |
|---|---|
| 頭から順に流す | ランダムにseek |
| 1本だけ | 複数クリップを同時にデコード |
| 多少ずれてもOK | フレーム単位で正確に |
| 画質は帯域しだい | プレビューは軽く、書き出しはフル画質 |

## 自前パイプライン

fetch (Range) → demux → WebCodecs decode → VideoFrame → GPU

- demuxは自前: WebCodecsは「圧縮済みchunk」しか受け取らない
  - mp4box.js / web-demuxer / Rust の crate など
- 必要なセグメントだけ取得して、OPFS にキャッシュ



--- 

## WebCodecs

- 2021年ごろから利用可能
- 



---
<!-- layout: center -->


#### 動画も描画できた！
#### 文字も描画できた！

#### あとはスクリーンに映すだけ！

**……本当に？**

---
<!-- transition: lens_distortion -->


## Frontend 3. 色

- Webでは、色をsRGBで表現する
- これでは不十分！
  - HDR対応
  - etc


---

## sRGB




---

## HDRアセット




---

## ACES



--- 

<!-- layout: center -->
<!-- section: Ⅲ. 拡大するフロントエンド -->

### Ⅲ.
# 拡大するフロントエンド

---

- できることが拡大
- 必要とされるドメイン知識も拡大

---

- AI時代のエンジニア処世術
  - A. ドメイン知識を頑張る
  - B. CSを頑張る
  - 私は前者

---

- DOMの外側
  - ドメイン知識とCSが両方必要になる
  - 必ずしも実装知識が必要というわけではない

--- 

## 欲望の拡大

- できないと思われていたことが、できる時代
- バカげたアイデアも、ひとまず実装してみよう、ができる
  - DoF実装
  - Strudel統合

---

- [思いつきが現実になる世界でこわい - 運河](https://uiuret.hatenablog.com/entry/2026/10/25/080436)

--- 

## 願望力

- **欲望をハイスピードに回す技術** が必要になる
  - 何やるか決める → 調査 → 実験 → 判断 → 実装 → レビュー → 何やるか決める
  - 「最高の判断」©チェンソーマン

---

- 実装にのみ気を取られると、学習/判断のリソースが足りなくなる
  - 散歩しろ
- 設計にはやはり時間がかかる

--- 

## 例: DoF の実装
  - 320万行のPRを作る

---
  
意外な知識が役に立つ

- クリエイティブコーディング
  - InteractiveShaderFormat
  - Strudel
- カメラ
  - 薄レンズモデル
- DTM
  - DAWのUI
  - VST実装

---

- 実例
  - PaperにおけるTidalCycles利用例
  - メガデモ的 ゲーム

これを資本による文化の簒奪と捉えることも可能だが……

--- 

- 今後は、「普通のWeb開発」でも欲望力が必要になるかもしれない
  - ちょっと気を効かせたエディタ
  - 動画



---

## 参考資料

### Text

- State of Text Rendering 2024 https://behdad.org/doc/text2024/
  - Harfbuzz開発者のSurvey記事

### Video

### Color

### その他


---
<!-- layout: center -->

## Fin

TODO: QRコードでも載せる
