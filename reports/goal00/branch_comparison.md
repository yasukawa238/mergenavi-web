# ブランチと試作品

|取得したリモートref|HEAD|ツリー|
|---|---|---|
|main|984eab05c7afedd698a4991ab5b74d302caab7c3|README、HTML、CSS、app.js、接続設定。app.js:3 は 0.6.4|
|develop/phase1|3927d785c2b82f03b647f0f08a65f6fa8c0fc451|main のファイルを保持し、AGENTS、CHANGELOG、docs と tests/fixtures/reports の準備READMEを追加|
|feature/departure-timing-notification|2847408d36ac61eadff81337df4e0f00818aa5ce|main から1コミット。app.js:7 は 0.6.4。departure-prediction.js を追加|

2026-11-29 に `git ls-remote --heads origin`、`git ls-tree -r --name-only <SHA>`、`git log --left-right --oneline <main>...<feature>`、`git diff --stat <main> <feature>`、`git diff --name-status <main> <phase>` で確認。main は双方の分岐元。feature差分は README.md、app.js、departure-prediction.js、index.html、style.css の5件、509行追加・6行削除。

- departure-prediction.js:20–78 に距離・速度点入力と区間ETA、82–134 に速度差分・加速度・ジャークと短期予測、136–151 に発車予定時刻・安定判定がある。
- feature app.js:1665–1910 に手動の待機開始・中断、停車・鮮度・精度・経路・時刻チェック、画面合図。448–501、1124–1151 にセッション・受信・GPSとの接続。画面非表示イベントで待機を終了する。既存HMI全体の停止、通知音・振動、責任者による再承認は確認できない。
- 定数は既存試作値。承認された数値基準として扱わない。プロファイルは距離と速度の点列で、要求のセクター種別一式を満たさない。F01–F03は純粋関数のみ確認。流用・マージ・安全性の判断は保留。
- 3枝の到達可能履歴で `git log --all --format= --name-only` を確認した範囲に、独立した過去のセクター試作・歩行者試作は見当たらない。追加のローカル保管物、別リポジトリ、未提供のrefsは未調査。過去資料の不存在を断定できない。
