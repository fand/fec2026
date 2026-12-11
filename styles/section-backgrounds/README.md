# Section background runtime

- `presets.mjs`: 本体・プレビュー共通の設定。
- `renderer.mjs`: WebGL描画、流体・残像・粒子の状態、GPUリソース。
- `shaders.mjs`: 背景とColor遷移のGLSL。
- `waves.mjs`: 粒子に届く光の波の時計。
- `stream.mjs`: Videoのストリーム背景。XY平面に固定したレクトの束を透視投影し、逆距離発光で描画。サイズは束ごとに変え、同じ束内では統一。
- `backdrops.mjs`: Graphics→Videoで連続補間する背景色。

Graphics lightは統合前の強度・ガラス設定を維持し、追加Vignetteを適用しない。テーマ補間中はVignetteも補間し、Graphics→Videoでは背景色と同じ進行率で0→0.16へ移す。Graphics入口は既存の `section_fade`（0.8秒）のまま。

章間の順方向遷移：Graphics→Videoは `video_entry`（3.7秒）、Video→Textは `text_entry`（3.2秒）、Color→Sec3は `section3_entry`（6.8秒）。戻る場合は明示的な `section_fade`（0.8秒）。Text→Colorは既存の `color_reveal`（1.6秒）を維持。対応する章の組合せだけで動作し、飛び越し・top/noiseには通常の背景fadeを使う。

Graphicsは下のrectから1.3秒で縮小し、Videoが奥から2.4秒で減速接近。背景色は3.7秒全体で補間。Videoは章内でdarkになり、Text入口では1.3秒で奥へ退出、light Textの糸が左から1.9秒でノイズを伴って伸びる。Colorは背景・文字が歪みながら、0.8〜2.1秒でdark Sec3へcrossfadeする。粒子は0.8秒から奥からの接近を始め、1.6秒かけて減速。2.4秒で接近完了後、波（強度3・初速34）を1回発生させ、4.4秒で通常速度へ戻す。強度は遷移中3を維持し、完了・中断後は0.8に戻す。

Text lightの確定値：Glow 0.9、彩度0.35、輝度0.85、背景中央 `#cfcdc4`・周辺 `#808385`。Text共通：Speed 0.4、Intensity 0.4、Glow spread 8、Glow falloff 0.5、Backbuffer blend 0.9、Convergence 0.55、Noise detail 3、Color variation 0.7。細い芯と広い二層Glow、暗い糸ではGlowも弱める。章背景にVignette 0.16（Textは0.05）。Graphics lightとtop/noiseはVignetteの対象外。`title-glass.mjs` と `title_lens` の登録・キャプチャ・生ノイズは独立した既存経路を維持。

章の切替は既存レンダラーの時計・位置を引き継ぎ、移動先の登場時だけsceneを初期化。遷移進行はGlideから受け取り、背景RAFで一度だけ描画。中断・戻る・reduced motion切替時にはカメラやreveal設定を解除。

Graphicsの動きは `SCENE_PRESETS.graphics`：`speed` が全体倍率、`rotationSpeed` がY軸回転の倍率、`verticalSpeed` が縦移動の倍率（どちらも1で従来通り、0で停止、負で逆方向）。基準速度は回転0.055 rad/s、縦移動0.65 unit/sに `speed` を掛ける。`rotationOffset` はY軸回転の開始角度（度、初期45°）。角度・縦位置を別々に積算し、速度変更や同セクション内の移動では位置を維持する。プレビューにも3項目を追加。

Graphicsの配置は参考画像に合わせた横長の散在。`rotationOffset: 45`、`cameraElevation: 25`、`cameraRoll: -41`。`rectAlignX: true` で各rectを中心まわりに補正し、X辺を画面のX軸と平行にする。中心の配置・移動方向・速度は補正前のまま。`false` なら従来の約18°右上がりに戻る。`rectAspect: 3.2` は矩形の縦横比、`rectScale: 2.5` は寸法倍率、`rectSpread: 14` は中心のX/Z方向の散らばり（各軸±14 world units）。各層の中心・サイズは固定乱数。`rotationSpeed: 0` で角度を維持し、縦移動のみ行う。逆距離発光は維持。

Graphics Lightは、Gitに残っていた作業途中のtree `81029b05eb834db7580c1f12419ee3bff0d60b85` の明るいPearl glassを復元。shaderは `5c43346d`、presetは `8944f04e`。青い下地・シアン〜藤色の輪郭・白い半透明面を使う。当時のLight値（intensity .3、glassOpacity 1、glassFrost .37、pearlStrength .85）は `GRAPHICS_LIGHT_PRESET` に保存。後から調整されたDark値（.03 / .4 / .3 / .5）とは独立させ、Darkの見た目を維持する。形・配置・時計は両テーマで共通。プレビューは `../../prototypes/graphics-light/`。

Glideとの接続は `../section-backgrounds.mjs`、前景の遷移は `../section-transitions.mjs`。
本体は `prototypes/` に依存しない。プレビューUIは `../../prototypes/section-backgrounds/` からここのコードをimportする。

Color遷移中はprevの描画状態を保持し、prevとnextを毎フレーム描画する。共通Canvas/contextでprevを描画→GPUコピー→nextを描画→合成。進行通知は状態更新のみで、描画は背景のRAFに集約。背景の分散は無効、文字の分散は有効。
`dispose({ loseContext: false })` でprevのリソースだけを解放し、共有contextとnextを維持する。

Glide buildは相対importの依存を自動収集しないため、各モジュールをMarkdown frontmatterの `scripts:` に列挙する。
プレビューの起動方法・パラメータ詳細は `../../prototypes/section-backgrounds/README.md` を参照。

Videoのプレビューは `../../prototypes/video-streaming/`。`SCENE_PRESETS.video` が確定値：Speed .14、Intensity Dark .05 / Light .04、Bundle spacing 22、Rect size 1.60、Size randomness .35、Rect spacing 1.80、Min / Max rects 6 / 12、Glow spread 3.50、Glow falloff 1.00。
Lightの調整用プレビューは `../../prototypes/video-light/`。`prismLight: true` で青灰の背景と色付きの輪郭を使う。試作のPalette selectはSoft Signal、Blue Slate、Mineral、Signal (original)（初期値）、Prismを選択できる。`streamPalette` に `soft-signal` / `blue-slate` / `mineral` / `signal` / `prism` を指定。Soft Signalは青・青緑・藤色の低彩度な4色にまとめ、白い発光を抑える。定義は `stream.mjs` の `STREAM_PALETTES`。同じ束内は同色で、切り替えても位置・時間・他の調整値は維持。`streamPalette` 未指定の場合は旧 `signalPalette` 設定に従う。`prismGain`（Lightでのコントラスト）、`prismColor`（彩度）、`prismFill`（面の色）で調整。スライド本体も同じ `SCENE_PRESETS.video` を使用。Lightでは青灰背景とSignal配色、Darkでは従来の描画を維持。`lightIntensity` はLight側だけの明るさで、テーマ遷移中は `intensity` と補間する。
`fogDensity` は奥行き方向の霧の濃さ。0で霧なし、1で従来通り、大きいほど遠方のrectを薄くする。両VideoプレビューのFog densityで0〜4を調整できる。カメラ直前でのフェードは独立して維持。
`<!-- background: video -->` から次の背景指定まで継続。共有Canvas・時計・セクション遷移・印刷静止画・reduced motionを既存runtime経由で使用。テーマ補間中も位置と時計を保持する。

Video Lightの `strokeBrightness` は輪郭・発光の強さ（0で非表示、1で従来）、`strokeSoftness` は輪郭のぼけ（0で従来、大きいほど幅を広げてピークを抑える）。スライド・プレビューの確定値はそれぞれ .6 / 1.5。面の濃さは `prismFill` で独立して調整。半透明rectは全lane・bundleを横断して実際のZ座標の奥から手前へ描画する。

Graphicsのinは `graphics_entry | section_fade`（2.5秒 / 戻り0.8秒）。前背景を0.4秒でフェードアウト後、1.3秒で下のrectから順に拡大。rectが出揃ってから文字を0.8秒でフェードインする。`graphicsReveal` は0で非表示、1で通常。outと同じ画面内の中心高さ・staggerを使い、位置・時計・配色を保持する。中断時は1へ戻す。topのtitle_lensは対象外。

タイミングは `../section-transitions.mjs` の `CHAPTER_PARAMS` に集約（秒）。`exit`: 前背景の退場、`enter`: 次背景の登場、`textDelay`: 次背景の登場開始から文字までの待ち、`textFade`: 文字のフェード時間。Graphicsの `backdropFade` は下地のフェード時間。Videoの `entryBrightness` は登場直後のchunksの明るさ倍率（1で通常、初期1.35）、`enter` の間に1へ戻る。完了・中断時とも通常の強度を復元。
総時間は `exit + max(enter, textDelay + textFade)`。起動時にGlideのdurationへ反映するため、paramsを編集してリロードすればよく、slide.mdの時間編集は不要。戻りのフェードは各章の `backFade`（初期.8秒）で指定。top/title_lensは対象外。

Text・Color・Sec3も同じ `CHAPTER_PARAMS` の `text_entry` / `color_reveal` / `section3_entry` で調整する。Textは `enter` が糸の登場時間、`textDelay` がその開始から見出しまでの待ち時間。Sec3は `crossfade: true` により、Colorの歪み開始から `exitFadeDelay`（初期0.8秒）でcrossfadeと粒子接近を同時に開始する。Colorは `exit`（初期2.1秒）で退場を完了。粒子は歪ませず、`enter`（初期1.6秒）で奥から接近する。`waveDelay`（初期1.6秒）は接近開始から波の発火までの待ち時間で、`enter` と独立して調整可能。0なら接近開始と同時に発火。発火時刻は遷移開始から `exitFadeDelay + waveDelay` 秒。`waveHold` が波の初速を保つ時間、`waveSettle` が通常速度へ戻る時間（波の発生基準）。見出しも初期値では接近完了後に表示する。総時間は `max(exit, exitFadeDelay + max(enter, waveDelay + waveHold + waveSettle, textDelay + textFade))` で波の終了も待つ。crossfade中もColorの流体を更新し、完了・中断時に旧レンダラーを解放する。
Colorは暗転せずノイズでcrossfadeする。`exit` 秒後から背景の切り替え、`backgroundFade` 秒で背景のcrossfade、`exit + enter` 秒でノイズ移動完了。文字は `exit + textDelay` 秒後から `textFade` 秒でcrossfade。文字を遅らせても背景の移動時間は維持。初期値は従来の1.6秒・中央0.32秒でcrossfadeと同じ。戻りも同じ演出で `backFade` 秒。

Sec3の明るさは `nearBrightness`（初期10）と `farBrightness`（初期1.2）で前後を独立調整。カメラ奥行き6〜24で滑らかに補間し、24以遠はNearの影響を受けない。両方1なら従来の明るさ。Intensityは全体倍率として維持し、近接フェード・霧・波も維持。プレビューのNear brightness / Far brightnessで調整可能。

Sec3の波は発射時のカメラXZ位置を中心とした円。波幅の初期値は10、発生直後は半径の18%以下に抑え、中心から広く光る円盤にならないようにする。発射点より後ろの半円も計算し、遅い波をカメラが追い越しても欠けない。低い視点では遠近法で弧が横に平たく見える。プレビューのWave speedは0〜60（0.1刻み、0は半径停止）、Wave widthは0.1〜10。Replay waveで現在位置から再発射し、以後は指定周期で続く。
