# 自動試験と回帰の結果

Node.js 24.22.3、Chromium 156、Linux x86_64 の GOAL 01 隔離環境を使用。既存ケースや期待値は保持した。隔離ブラウザは外部HTTPとWebSocketを拒否し、実接続設定をローカルの合成設定に置き換える。

|対象|結果|証跡|
|---|---|---|
|着手前の既存回帰|15/15 PASS|[単体・履歴試作](baseline-unit.tap) · [隔離結合・UI](baseline-browser.tap)|
|変更後の既存回帰|15/15 PASS|[単体・履歴試作](regression-unit.tap) · [隔離結合・UI](regression-browser.tap)|
|共通基盤単体|13/13 PASS|[D01–D13](common-unit.tap)|
|共通基盤ファイル交換|1/1 PASS|[D14](common-browser.tap)|
|ホストCI|NOT_RUN|実行結果未確認|
|開発用Supabase・実機実車|2 BLOCKED|ライブ・実機証跡は別管理|

ローカル必須ゲートは29/29。実測例は速度14.722222222 m/s、加速度2 m/s²、ETA A=20 s・B=10 s・C=13.333333333 s、時間GAP +2 s。範囲外の経路、曖昧な交差・並行経路、重複や逆順、時計ずれ、鮮度切れ、通信断、取消と手動再承認、運用開始拒否を検証。経路距離に合格閾値を設定していない。既存I01で本番設定の非配信・誤接続拒否を確認し、D14はXML入力から外部通信が発生しないことを確認した。

再実行は `python3 tests/goal01/run.py`。Markdown、CSV、JSON、HTML、RTM対応CSV、TAPと既存画面証跡を `tests/goal01/results/` に生成する。
