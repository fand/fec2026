---
template: ./template.html
title: 拡大するフロントエンド Extend the Frontend
css: ./styles/a1-docs.css
transition: fade
duration: 0.3
lang: ja
meta:
  description: Frontend Conference 2026 / Amagi
  image: ./assets/og.jpg
  url: https://amagi.dev/fec2026/
scripts:
  - ./styles/loader.mjs
  - ./styles/bg-noise.mjs
  - ./styles/section-backgrounds/backdrops.mjs
  - ./styles/section-backgrounds/presets.mjs
  - ./styles/section-backgrounds/shaders.mjs
  - ./styles/section-backgrounds/waves.mjs
  - ./styles/section-backgrounds/stream.mjs
  - ./styles/section-backgrounds/renderer.mjs
  - ./styles/section-transitions.mjs
  - ./styles/section-backgrounds.mjs
  - ./styles/section-label.mjs
  - ./styles/seek-bar.mjs
  - ./styles/title-glass.mjs
  - ./styles/vfx-logo.mjs
  - ./styles/ending/timeline.mjs
  - ./styles/ending/renderer.mjs
  - ./styles/ending.mjs
  - ./styles/loader-ready.mjs
---
<!-- layout: center -->
<!-- theme: light -->

<div class="title-cover">
  <canvas class="title-backdrop" aria-hidden="true"></canvas>
  <div class="title-lockup">
    <h1 class="title-heading" aria-label="拡大するフロントエンド"><span class="title-lead">拡大する</span><span class="title-main">フロントエンド</span></h1>
    <p class="title-english" lang="en">Extend the Frontend</p>
  </div>
  <p class="title-credit" lang="en">Frontend Conference 2026 / Amagi</p>
</div>

---
<!-- transition: title_lens | fade -->
<!-- layout: center -->
<!-- duration: 2.5 | 0.5 -->
<!-- 間 -->

### Ⅰ. Frontend


--- 
<!-- layout: center -->
<!-- transition: fade -->
<!-- duration: 1.0 -->

### フロントエンドとは？

---
<!-- section: Ⅰ. Frontend -->

## ユーザー ← フロントエンド → アプリ

![フロントエンドについてのWikipedia解説](assets/frontend-wikipedia.webp)

[出典: Wikipedia](https://ja.wikipedia.org/wiki/%E3%83%95%E3%83%AD%E3%83%B3%E3%83%88%E3%82%A8%E3%83%B3%E3%83%89)

---

## 例: 一般的なWebアプリ

![Frontend to Backend](assets/intro_1.webp)

- バックエンドからのデータを取り出して、DOMを描画する

<div>
<b style="opacity: 0">もっとフロントに近づいて見よう</b>
</div>
<br/>
<br/>


---
<!-- transition: crossfade -->

## 例: 一般的なWebアプリ

![Frontend to Backend](assets/intro_11.webp)

- バックエンドからのデータを取り出して、DOMを描画する

<div data-step="fade 0.2">
<b>もっとフロントに近づいて見よう</b>
</div>
<br/>
<br/>

---
<!--layout:center-->
<!-- transition: zoom_in 0.3 0.33 -->
<!-- duration: 1.0 -->

![Non-DOM Frontend](assets/intro_2.webp)

#### <span style="opacity:0">DOM以外にも、ユーザーに情報を届ける方法はある</span>
<br/>

---
<!--layout:center-->
<!-- transition: crossfade -->

![Non-DOM Frontend](assets/intro_2_1.webp)

#### DOM以外にも、ユーザーに情報を届ける方法はある
<br/>

---
<!--layout:center-->
<!-- transition: zoom_in 0.32 0.3 -->
<!-- duration: 1.0 -->

![Color of Frontend](assets/intro_3.webp)

<div data-step>

#### 「ピクセルをどう塗るか」までコントロールできるはず
</div>
<br/>

---
<!-- theme: light -->
<!-- transition: fade -->
<!-- duration: 0.3 -->
<!-- layout: center -->

フロントエンドは、DOMだけじゃない

<div data-step="fade 0.3">
今日は <b>「じゃない方」</b> のフロントエンドの話をします
</div>

--- 

<!-- transition: slit_scan -->
<!-- duration: 1 -->
<!-- layout: two-column -->


## こんにちは Amagi です
<span class="cols-2-3" hidden></span>

<img src="assets/amagi.webp" alt="amagi icon" style="height: 44vh" /> 

||| 

<br/>
<br/>

- Web Graphics Engineer
- カナダ バンクーバー在住
- VJとしても活動


---
## VFX-JS

<img class="vfx-logo" src="assets/vfx-js-logo.svg" alt="VFX-JS" style="width: 70%" />
<img class="vfx-logo-print" src="assets/vfx-js-logo-print.webp" alt="" style="width: 70%" />

- HTML要素にWebGLエフェクトをかけるライブラリ
- このスライドもVFX-JSで作っています
- 2020年から開発 → InVideoにスカウト

---
<!-- layout: center -->

<img class="invideo-logo" src="assets/invideo-lockup-white.svg" alt="InVideo logo" />

<img class="invideo-editor" src="assets/invideo_editor.webp" alt="InVideo screenshot" />


---

## InVideo

- AI動画生成 + 編集アプリ
- 筆者は2021年から開発に参加
  - この5年で、何度かpivot
  - 開発パラダイムもそのたびに変化してきた

---
## サービスの変遷

- 2021-2023: Web動画編集
  - WebGL + React / サーバサイドElectron
- 2023-2025: AI動画生成
  - Rust / WebAssembly スタックに移行
  - 基本的なUIはReactで、動画エンジンだけRust
- 2026: AI時代の高度な動画編集
  - 完全なRust GUIアプリ

---
## 開発パラダイムの変遷

- 2021-2023: 手書き
  - TypeScriptでReact + WebGLをゴリゴリ書く
- 2023-2025: AI活用が始まる
  - 全社員にCursor/Claude支給
- 2026: フルAgentic Coding
  - 数千行のPRは当たり前
  - AIによるレビュー

---
## 一方その頃、ブラウザでは……

- WebAudio (2011年)
- WebAssembly (2017年3月)
- WebCodecs (2021年9月)
- WebGPU (2023年5月 ※GA未達)

Webで出来ることはどんどん拡張されている！<br/>
**InVideoではこれらをすべて使っている**


--- 
<!-- layout: center -->

これらの変化によって、動画編集アプリの開発は<br/>
どのように拡大してきたのか？

---
<!-- theme: light -->
<!-- layout: center -->
<!-- transition: graphics_entry | section_fade -->
<!-- background: graphics -->
<!-- section: Ⅱ.ⅰ Graphics -->

### Ⅱ. Beyond the DOM
# ⅰ. Graphics

---
<!-- theme: light -->
## 動画編集アプリに求められる機能

- 動画、画像、音声を同期して再生
- ビデオエフェクト
- テキスト編集
- 3D
- etc...

必要な機能はゲームエンジンと似ている

---
<!-- theme: light -->
## why Rust?

<img class="ferris" src="assets/rustacean-flat-happy.svg" alt="Ferris" />

- Cross-platform
  - 描画エンジンはweb / mobile / nativeで共有したい <- Rustなら可能！
  - eguiの存在
- High performance
- バイナリの扱いやすさ
- Google, Mozilla製のライブラリ群

---
<!-- theme: light -->
## RustでのGraphics

- 当初はnotanを使用
  - 軽量ゲームエンジン、クロスプラットフォーム
  - 描画ライフサイクルの制御、低レベルAPIの使用が難しい
- 2026: wgpuベースの独自エンジンに移行
  - WebGPU / Metal / Vulkan で動かせる
  - 3年の運用で要件はクリアになっている
    - VRTを書き、Claudeで一気に実装

--- 

## 描画の流れ

<img alt="タイムラインのトラック: V1に動画、V2に矩形、V3にテキストのクリップ" src="assets/timeline-tracks.webp" style="height: 20%"/>

<br>
    
1. アセットのロード状況をチェック
2. クリップを描画
3. トラックを合成
4. 出力

---

### 1. アセットの準備

アセットの種類ごとに準備が必要:

- 画像: ロード、デコード、IDT
- 動画: ロード、デコード、シーク、IDT
- テキスト: フォントのロード、レイアウト
- etc...

それぞれ並列にロードし、前処理を行い、描画可能にする必要がある

---

### 2. クリップの描画

<img src="assets/todo-diagrams/clip-rendering.webp" alt="Asset → Transform → Effect: クリップの描画" style="width: 100%; max-height: 30vh; object-fit: contain" />

- 素材をフレーム上に配置: position、scale、rotate
- エフェクト: 色の調整、ぼかし、etc...
  - シェーダーとして実装
  - VFX-JS の経験が役に立った

---

## 参考: 0b5vr氏のセッション

[![0b5vr氏のセッション「Demosceneにおける Web API と圧縮技術」の概要](assets/0b5vr-session.webp)](https://scrapbox.io/0b5vr/Demoscene%E3%81%AB%E3%81%8A%E3%81%91%E3%82%8BWeb_API%E3%81%A8%E5%9C%A7%E7%B8%AE%E6%8A%80%E8%A1%93)

シェーダーについて解説あり

---

### 3. トラックを合成

<img src="assets/todo-diagrams/track-compositing.webp" alt="Track compositing" style="height: 34vh" />

- クリップを重ねて合成 (compositing / blending)
- トラック毎の設定も考慮
  - 不透明度やエフェクト
  - トラック間に依存関係がある場合も

---

### 4. 出力
 
- 動画をcanvasに出力
- export時は、出力バッファをffmpegに投げて、動画に書き出す
- ディスプレイや出力形式に応じて後処理が必要（後述）

---
<!-- theme: light -->
## 通常のWebでは、ブラウザがやってくれる

- DOMのレンダリングに相当する処理
  - 一度描画した結果は再利用される
- 動画は毎フレームこれを行う必要がある！
  - 動画ファイルは常に更新される
  - アニメーションは大前提

---
<!-- theme: light -->
## 覚悟を決める

本格的なGUIアプリ → **ブラウザに頼れない**

- 動画: ストリーミング、デコード
- テキスト: shaping、rasterize
- 色: 色空間、HDR

自分でなんとかする必要がある！

---
<!-- layout: center -->
<!-- transition: video_entry | section_fade -->
<!-- section: Ⅱ.ⅱ Video -->
<!-- background: video -->

### Ⅱ. Beyond the DOM
# ⅱ. Video

---
<!-- transition: fade -->
<!-- duration: 0.5 -->

## Webの動画再生

Webで動画を再生したいなら `<video>` 要素があるが……

- `src` に動画ファイルを指定するだけで再生可能
- WebGL Textureとして使える

これでは不十分？

---
### 例: video要素でseekする

```js
async function seekToFrame(video, frame, fps) {
  // コールバック登録
  const seeked = new Promise((resolve) =>
    video.addEventListener("seeked", resolve, { once: true }),
  );
  const presented = new Promise((resolve) =>
    video.requestVideoFrameCallback((_, m) => resolve(m)),
  );

  const target = frame / fps; // フレームを秒数に変換
  
  video.currentTime = target; // 時刻を設定
  await seeked;

  await presented; // 実際に画面に出るのを待つ

  // 出力を取得
  const frame = new VideoFrame(video);       
}
```

---
## 限界

- `video` では、ロードはブラウザが制御
  - フレーム単位でseekするのが難しい
  - ストリーミングで、ロードする区間を自分で制御したい
- 生データを扱えない

→ 自前でdemux / decode処理を書くしかない！

---

## HLS ストリーミング

<img src="assets/hls.svg" alt="HLS diagram" style="height: 20vh; margin-bottom: 2vh" />

- 動画のストリーミング形式
  - プレイリスト (.m3u8) + 数秒ごとのセグメント (TS / fMP4)
- 同じ素材を複数の画質・形式で持てる
  - 低画質プレビュー / 高画質で書き出し
  - SDR / HDR

---

## 自前パイプライン

<img src="assets/video-pipeline.svg" alt="HLS segment → demux → WebCodecs decode → VideoFrame → GPU" style="width: 100%; max-height: 24vh; object-fit: contain; margin-bottom: 2vh" />

- 再生時刻に近いセグメントを優先して取得
- demux: セグメントからchunkを取り出す
  - TS (H.264): demuxer, fMP4 (AV1): 自前

--- 

## WebCodecs

- ブラウザが持つencoder/decoderを利用できる
- 動画の生のFrameデータを取り出せる
  - ブラウザによる色の変換をスルーできる
  - 生データを取り出して前処理が可能


---
<!-- layout: center -->

#### ブラウザの低レベルAPIのおかげで、<br/>video要素を使わずに動画を処理できる！


---
<!-- layout: center -->
<!-- transition: text_entry | section_fade -->
<!-- background: text -->
<!-- section: Ⅱ.ⅲ Text -->
<!-- theme: light -->

### Ⅱ. Beyond the DOM
# ⅲ. Text

---
<!-- theme: light -->
## テキスト描画

- Webブラウザは、テキストを高速に描画してくれる
- 我々はブラウザに頼れない
  - もっと低レベルなデータがほしい
  - 文字のbounding box
  - 文字の形 (glyph) 情報そのもの

---
<!-- theme: light -->
## Text rendering in InVideo

- JS時代: CanvasKit
  - SkiaをWebAssembly化したライブラリ
- Wasm初期: Slug
  - shaping + rasterizeまで含めた包括的なエンジン
  - ゲームでよく使われる
  - 多言語対応に難あり
- 2025: 独自エンジンに移行
  - 多言語対応
  - 1文字単位/行単位のシェーダーアニメーション

---
<!-- theme: light -->
## テキスト描画の流れ

- テキスト内の文字から、フォント内の対応するglyphを探す
- 合字処理etc: 使用するglyphを決定
- shaping: glyphの位置を決定
- rasterize: glyphのカーブ情報でピクセルを塗る

--- 
<!-- layout: center -->
<!-- transition: crossfade -->
<!-- duration: 0.8 -->

# 「文字」とは？

--- 

## 文字: 文を構成する、分割可能な単位

<img alt="フォントエディタでNoto Sans JPのひらがなグリフ一覧を表示した画面" src="assets/text-units.webp" style="height: 30vh"/>
<br/>

- 日本語や英語は単純な部類
  - "文字" とglyphの単位が　(概ね) 一対一で対応
  - glyphの配置が線形


---

## 他の言語ではそうではない!  

- ヒンディー語、韓国語: 子音と母音を組み合わせて文字を構成
- アラビア語、ヘブライ語: 基本は子音のみ 補助的に母音記号を付ける
- 絵文字: Zero Width Joiner (❤️ + 🔥 = ❤️‍🔥)
  
etc...

--- 

## 例: Hindi

<div class="hindi-diagram">
  <img src="assets/hindi/01-word.svg" alt="Hindi: हिन्दी" />
</div>

- "ヒンディー語" を表す単語だが……

---
<!-- transition: crossfade -->

## 例: Hindi

<div class="hindi-diagram">
  <img src="assets/hindi/02-consonants-vowel.svg" alt="Hindiの子音・母音: h, i, n, d, ii" />
</div>

- 子音の周りに母音が配置される
  - 母音が "a" のときは省略される（アブギダ）
- glyphの並び方すら線形になっていない！

<!--　ハングルはまた事情が異なる-->

---
<!-- transition: crossfade -->

## 例: Hindi

<div class="hindi-diagram">
  <img src="assets/hindi/03-grapheme-clusters.svg" alt="HindiのGrapheme Cluster: हि / न्दी" />
</div>

- Grapheme Clusterで分割すると良さそうだが……


---

## アラビア語

<div class="bayt-diagram">
  <img src="assets/bayt/bayt-contextual-forms.svg" alt="bayt（家）: b・y・tの独立形と、接続して字形が変わるبيت" />
</div>

- 同じ文字でも、前後の接続によってGlyphが変わる
- Grapheme Clusterで分割するだけだと壊れてしまう

---

## アニメーションを考慮した文字描画

- Shaping情報を取得し
- Graphemeごとに描画して
- 元の位置に配置してからアニメーションを行う必要がある！

--- 

## ラスタライズ: ピクセルを塗る

- ラスタライズだけでも膨大な研究がある！
  - Slugは特定の条件では未だにSOTA
  - Figma, Rive: 独自エンジン
  - Loop-Blinnアルゴリズム (Microsoftが特許を保持 (2026/03失効))
- 我々はvelloを使用
  - 十分高速 & パスアニメーションに強い

---

## InVideoの文字アニメーション

<video src="assets/text_demo_multilingual.mp4" autoplay muted loop />

形態素解析も必要

---

## テキストは総合格闘技

- 言語や文字体系の差異を学ぶ必要がある
- 必然的に歴史も学ぶことに

**動画アプリを作るために、時には文化を学ぶ必要がある**

---
<!-- layout: center -->

#### 動画も描画できた！
#### 文字も描画できた！
<br>
    
#### あとはスクリーンに映すだけ！
<br>
    
### **……本当に？**

---
<!-- transition: color_reveal -->
<!-- background: color -->
<!-- layout: center -->
<!-- theme: light -->
<!-- section: Ⅱ.ⅳ Color -->

### Ⅱ. Beyond the DOM
# ⅳ. Color

--- 
<!-- theme: light -->

## Webの色 = sRGB

<img alt="カラーコード #FF8000 を R, G, B の2桁ずつに分けた図" src="assets/rgb.webp" />

- Webでは、色をsRGBで表現する
  - R, G, B を0〜255で表す => 16,777,216通りの色
- 経緯
  - 1996/11: sRGB 提案 (HP, Microsoft)
  - 1996/12: CSS1 で「Web の色 = sRGB」と定義

--- 
<!-- layout: center -->
<!-- transition: fade -->
<!-- duration: 0.5 -->

## 「色」とは？

--- 
<!-- transition: fade -->
<!-- duration: 0.5 -->

## 色: 錐体細胞が知覚する信号の組み合わせ

- 人間の網膜には錐体細胞と桿体細胞がある
- 三種の錐体細胞 (S, M, L) が、それぞれ青、緑、赤を知覚

![網膜上の錐体細胞の図](assets/cone-cells.webp)

[出典: ACESのワークフローが理解できるカラーマネジメントガイド](https://www.borndigital.co.jp/book/9784862466242/)

---
<!-- theme: light -->

## 色域

<div class="color-diagrams">
  <img src="assets/color/cie-rgb-cmf.svg" alt="CIE 1931 RGB 等色関数" />
  <img src="assets/color/cie-xy-3.svg" alt="sRGB, P3, Rec.2020 の色域" />
</div>

- 等色実験 (1928-31) により、R,G,Bの強さが計測できるように
- 1931: CIE xy色度図

<small>参考: [等色関数データ: Wright–Guild / Colour](https://github.com/colour-science/colour/blob/v0.4.6/colour/colorimetry/datasets/cmfs.py)</small>

---
<!-- theme: light -->

## 明るさ

<div class="luminance-diagram">
  <img src="assets/color/luminance/luminance-photos.svg" alt="夜空、月明かりの地面、室内の白い紙、白い雲、太陽の輝度を比較" />
</div>

- 1924: CIE が「目に感じる明るさ」を標準化 
- 1948: カンデラ (cd) が国際単位に
  - 輝度の単位: cd/m² = nit

<!--- sRGB の白 = 80 nits (SDR は 〜100 nits)
- 自然界: 星明かり 0.001 〜 太陽 10億 nits 以上-->

--- 

## sRGBの限界

- 90年代のCRTディスプレイ向けの規格
- 色域: Rec.709
- 明るさ: 白 = 80 nits
  - 最近のディスプレイは 1000 nits 超！
- 精度: 8bit
  - 処理するたびに誤差がたまり、ノイズが出る

---

## HDR (High Dynamic Range)

<div class="hdr-comparison">
  <div class="hdr-column">
    <div class="hdr-label">SDR</div>
    <img class="hdr-photo" src="assets/color/hdr/sdr.webp" alt="同じ露出のHDR写真を100 nitsでクリップしたSDR画像。雲と太陽の周辺が白飛びしている。" />
    <img class="hdr-histogram" src="assets/color/hdr/sdr-histogram.svg" alt="SDRの輝度ヒストグラム。100 nitsに画素が集中し、それ以上の階調がない。" />
  </div>
  <div class="hdr-column">
    <div class="hdr-label">HDR</div>
    <img class="hdr-photo hdr-native" src="assets/color/hdr/hdr.avif" alt="明部の階調を保持したHDR写真。逆光の木、畑、雲と太陽。" />
    <img class="hdr-photo hdr-tonemapped" src="assets/color/hdr/hdr-preview.webp" alt="HDR写真のSDR画面向けトーンマップ表示。雲と太陽の周辺の階調を圧縮して表示。" />
    <img class="hdr-histogram" src="assets/color/hdr/hdr-histogram.svg" alt="HDRの輝度ヒストグラム。100 nitsを超えて約2900 nitsまで階調が分布する。" />
  </div>
</div>

- 従来より広い色域、高い輝度、高いビット精度
- 2010年代から標準化: Rec.2020, Rec.2100...
- 最近のスマートフォンは、HDR表示/撮影に対応している
  - iPhone: HLG (Dolby Vision) で撮影
  - Android: HDR 写真 (Ultra HDR, 14〜)、HDR 動画 (HLG, 13〜)

---

## WebにおけるHDR

- `<img>` `<video>` はHDR表示に対応 (AVIF, HEIF等)
- WebGPU canvas ではHDR colorを表示可能！
- CSS colorでHDR色を指定する方法はまだない
  - `color: color(display-p3 0 1 0)` などは可能
   - 他のHDR color は策定中

---

## HDR / Log撮影

カメラごとにフォーマットが違う！

- メーカーが各々、センサーやブランドのルックに合わせて頑張っている
- S-Log (Sony), Log (ARRI), iPhone HDR, ...

これらを統一的に扱うには？

---

## 参考: ACESワークフロー

<img src="assets/color/aces-workflow.svg" alt="iPhone・Sony・Arriを入力変換し、Engineの共通作業色空間で処理。出力変換を経てSDR・HDR・Exportへ。" style="width: 100%; max-height: 40vh; object-fit: contain" />

- 映画芸術科学アカデミーによる、カラーマネジメントの標準
- 入力、処理、出力の3段階で考える
  - 入力: カメラ/素材による違いを吸収
  - 出力: 画面、媒体によって出力変換

---

## 我々の実装

- 内部処理: Rec.2020 / fp16 でHDR対応
- 入力: 主要カメラのLog形式をサポート
  - 形式ごとにRec.2020への変換を実装
- 出力: SDR, HDR (PQ/HLG) 対応

--- 

## HDR出力

- previewでは、canvasの設定でextendedにしたらHDR表示可能

```ts
const canvas = document.querySelector("canvas");
const context = canvas.getContext("webgpu");

context.configure({
  device,
  format: "rgba16float",
  toneMapping: { mode: "extended" },
});
```

参考: [WebGPU の新機能（Chrome 129）](https://developer.chrome.com/blog/new-in-webgpu-129?hl=ja)

---

#### HDRが表示できた！

![HDR preview](assets/hdr_out.webp)

---
<!-- theme: light -->
<!-- layout: center -->

#### ブラウザは、Webを逸脱するためのAPIを提供している

#### Webで望みを実現するには、Webの外側を学ぶ必要がある

--- 

<!-- layout: center -->
<!-- transition: section3_entry | section_fade -->
<!-- background: section3 -->
<!-- theme: dark -->
<!-- section: Ⅲ. 拡大するフロントエンド -->

### Ⅲ.
# 拡大するフロントエンド

---
<!-- transition: fade -->
## Web開発のニッチ

- ニッチ = Webの可能性の領域の端っこ
- ブラウザの進化 + AIの進化 + 開発者の欲望<br>
  **→Webの領域の拡大**

--- 

## 欲望の拡大

- AIによる開発スピード/規模の拡大
- 富豪的なアイデアも、「試してみよう」ができる
- 無茶な願いをすること自体が技術である

--- 

## 例1: DoF の実装

<video src="assets/bokeh.mp4" autoplay muted loop style="max-height: 24vh"></video>

- カメラのボケを再現するエフェクト
  - 原理的に非常に重い
  - 同じシーンを何十回も描画する必要がある
- Codexに調査、実装、ベンチマークを依頼
  - 競合の調査、手法ごとのpros/consの検討

---

## 410万行のPoC...

![DoF PoC](assets/dof-lab.webp)

- 37方式の実装を比較、ベンチマーク
- ボトルネックは筆者の学習力

---

## 例2: FM-1

![FM-1 のファームウェアを集めた Firmware Hub のページ](assets/fm1-firmware-hub.webp)

---

## 例2: FM-1

- 激安シンセサイザーのファームウェア書き換えが流行っている
- AIにより、アーティストが自分でシンセを開発できる

**ボトルネックは実装力ではなく、願望**

---

## 開発 = 実装 + 理解 + 願望力

- プロダクトを完成させるには、学習と判断が必要
- 開発者は、願望を支えるための認知リソースを提供する

![スライド「君もユーザー体験バリデーターにならないか？」の表紙](assets/ux-validator-slide.webp)

参考: [君もユーザー体験バリデーターにならないか？UI品質を向上させるデザイン批評の技術
](https://speakerdeck.com/ninjinkun/user-experience-validator)

---

## 転用できる領域の拡大

<img class="product-expansion" src="assets/product-expansion.svg" alt="動画・CGを含むプロダクトの領域が拡大し、周囲のVJ・カメラ・DTM・言語などの知識を取り込む図" style="width: 70%; height: 28vh; object-fit: contain" />

- Webの拡大、開発規模の拡大に伴い
  <br>プロダクトができる領域がふえている
- 趣味の知識が、もしかしたらプロダクトに応用できる時代
  - VJ、カメラ、DTM、Duolingoで学んだ言語……

---
<!-- layout: two-column -->

## 転用の事例

PaperにおけるStrudel
![Paper上でStrudelの曲構成とパターンを編集する画面](assets/paper_strudel.webp)  

|||

ゲームにおけるdemoscene技術
![demoscene技術で描かれたゲームの海中シーン](assets/game-demoscene.webp)

---

## 開発者人口の拡大

- 大バイブコーディング時代
- プロダクトの多くは淘汰される
  - しかし、本当に面白いプロダクトは残る
- フロントエンドの領域を拡大する、新しいプロダクト

**あなたが、それを作る**

---
<!-- layout: center -->
<!-- transition: none -->

<div class="ending-cover">
  <div class="ending-message">
    <h1>君が望む<wbr>フロントエンドを<wbr>見せてくれ！</h1>
  </div>
  <div class="ending-credit">
    <a href="https://github.com/fand" target="_blank" rel="noopener"><img src="assets/amagi.webp" alt="Amagi (GitHub: fand)" width="132" height="132"></a>
    <p lang="en">To the next frontend...</p>
  </div>
</div>
