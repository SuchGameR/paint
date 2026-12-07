# VersePaint (ts-build)

Vue 3 + TypeScript + Vite による完全再実装ブランチです。
最終的に WebGPU 描画コアへの移行を見据えた設計です。

## 開発

```bash
git checkout ts-build
npm install
npm run dev
```

## ビルド（GitHub Pages 用静的ファイル）

```bash
npm run build
```

`dist/` がそのままデプロイ可能な静的出力になります。

## アーキテクチャ

```
src/
  stores/          # Pinia 状態管理
    app.ts         # ツール・色・ワークスペース
    layers.ts      # レイヤーシステム
    history.ts     # Undo / Redo
  engine/          # 描画コア（フレームワーク非依存）
    brush.ts       # ブラシストローク
  components/      # UI
```

- **UI** → Vue 3
- **状態** → Pinia
- **描画エンジン** → 素の TypeScript（後で WebGPU / Rust に置換可能）

## 実装済み

- [x] Vite + Vue 3 + TypeScript + Pinia
- [x] スタート画面
- [x] イラストワークスペース
- [x] 無限キャンバス（カメラ・パン・ズーム）
- [x] マルチレイヤー（追加・削除・表示切替・アクティブ）
- [x] レイヤー合成表示
- [x] ブラシ / ペン / 消しゴム
- [x] 筆圧簡易対応・硬さ・不透明度
- [x] Undo / Redo（Ctrl+Z / Ctrl+Y）
- [x] カラー・スウォッチ

## 次の優先

- [ ] WebGPU レンダリングパス
- [ ] タイルベースキャンバス（巨大キャンバス最適化）
- [ ] 本格ブラシエンジン（テクスチャ・散布）
- [ ] 塗りつぶし・選択ツール
- [ ] ベクターレイヤー
- [ ] プロジェクト保存 / 書き出し
- [ ] モーションモード
