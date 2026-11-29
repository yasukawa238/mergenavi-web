# 開発環境と隔離回帰の手順

対象は `develop/phase1` の現行 v0.6.4 と、比較用に固定した発車予測の履歴。既存アプリにはビルド依存を追加していない。Git、Node.js 22以上、npm、Python 3.10以上、Linux の ChromiumまたはChromeが必要。検証環境は Node.js 24.22.3、Python 3.12、Chromium 156、Linux x86_64。Leaflet 1.9.4（BSD-2-Clause）と Playwright 1.60.0（Apache-2.0）は試験用に固定した。

## 初回と再実行

既存の開発用チェックアウトで実行する。浅いクローンでは以下で必要な履歴を取得する。`git fetch` はGitHubの読み取りのみ。すでに同期済みでオフライン実行する場合は取得を省略できる。

```sh
git fetch origin refs/heads/main refs/heads/develop/phase1 refs/heads/feature/departure-timing-notification
npm --prefix tests/goal01 ci --ignore-scripts --no-audit --no-fund
python3 tests/goal01/run.py
```

Chromium が別の場所にある場合は `CHROMIUM_PATH` に実行ファイルのパスを指定する。Codex環境で npm の標準キャッシュが書き込めない場合は `--cache /tmp/mergenavi-npm` を付ける。試験実行時にパッケージやブラウザを自動ダウンロードする処理はない。
個別調査はルートから `node --test reports/goal00/replay_baseline.cjs` または `node --test tests/goal01/browser.test.cjs`。固定コミットや依存不足を含めた集計と判定には `run.py` を使う。

## 隔離と記録

Playwright は Chromium をオフライン設定で実行し、Service Worker を止める。HTTP(S) は登録済みの GET だけをローカルファイル、テスト専用設定、合成タイルから応答し、他は遮断する。WebSocket はすべて切断し、実接続に進まない。Chromium側でも DNS 解決を無効化し、通信経路をループバックの拒否用プロキシに限定し、QUIC と非プロキシUDPを抑止する。静的サーバーは不要。通常のブラウザで既存 `index.html` を開くと既定の外部接続設定を読み込むため、この手順の代用にしない。

GPS測位・エラー、Clipboard、Wake Lock、通知・音声・振動はブラウザ内の代替実装。地図描画は固定版の実Leaflet、地図画像は合成タイル。Realtime はローカルのタブ間 BroadcastChannel、保存と読込はページごとのメモリを使用する。実SDKの通信仕様、RLS、測位品質、画面ロック、通知の物理出力は別試験。

`tests/goal01/results/` に Markdown、CSV、JSON、HTML、RTM対応CSV、TAP、UIスクリーンショットを生成する。実行ごとに前回結果を消去する。結果は `cases.json` の母集団で集計し、必須ケースにFAIL、NOT_RUN、BLOCKEDがあるかランナー異常時は非ゼロ終了。RTMの要求全体の状態と個別ケースの状態は分離する。実機・外部接続・ホストCIの項目は別分類。

## GitHub Actions

ワークフローは `develop/phase1` 専用で、公開リポジトリと明示された push のみ標準 Linux ランナーで自動実行する。公開リポジトリの標準ランナーは無料。プラン内利用枠・課金設定が確認できない非公開リポジトリでの自動実行は対象外。手動実行は管理者が利用可能なプラン内利用枠・追加費用ゼロを確認した場合のみ許可する。GitHub の `workflow_dispatch` は既定ブランチ上の定義を要する。今回 main に追加していないため、開発ブランチのみの構成では手動起動は保留。タイムアウト5分、読み取り権限、キャッシュ・成果物の課金対象アップロードなし。ジョブは Markdown の要約を出し、詳細4形式はローカルで生成できる。

アカウントの利用枠、リポジトリ公開状態、ホストCI実行結果は GitHub API アクセス拒否のため未確認。手動ディスパッチと課金設定変更は行っていない。運用上の後戻りは開発ブランチで基盤コミットを revert する。DB移行や既存アプリの復旧作業は不要。

[GitHub Actions の課金体系](https://docs.github.com/en/billing/concepts/product-billing/github-actions) · [手動ワークフローの条件](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)

GOAL 02 以降、同じ集計コマンドで共通基盤14件を併せて実行する。単体だけを再現する場合は `node --test tests/goal02/common.test.mjs`、XML入出力のブラウザ試験は `node --test tests/goal02/route-browser.test.cjs`。
