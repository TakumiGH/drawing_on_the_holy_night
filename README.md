# おえかきの夜（シングルモード試作）

星座の空域（IAU境界）に見える6等星までの星だけを使って、お題の星座の題材を線で描くブラウザゲームです。スマホの縦画面向け。サーバー不要の静的サイトなので GitHub Pages でそのまま公開できます。

- `index.html`, `css/`, `js/` … ゲーム本体（ビルド不要、外部サービスなし）
- `data/c/*.json` … 星座ごとの空域・星・IAU推奨星座線・天の川の明るさ
- `data/myths.json` … 88星座の題材・描くヒント・神話（オリジナル文章）
- `tools/build_data.py` … d3-celestial のデータから `data/` を作るスクリプト

## ローカルで動かす

```
python3 -m http.server 8080
```

## データの出典

[d3-celestial](https://github.com/ofrohn/d3-celestial)（BSD-3-Clause、`data/LICENSE-d3-celestial.txt`）
- 星座境界: Davenhall & Leggett (1989), VizieR VI/49
- 恒星: XHIP, VizieR V/137D
- 星座線・星名・天の川: d3-celestial 同梱データ
