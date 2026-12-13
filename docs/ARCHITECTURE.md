# 構成

GOAL 02 は通信や機器から独立した共通基盤。受信側アダプターが信号単位のテレメトリを組み立て、端末内で入力・時刻・経路を監視する。妥当性を確認したデータを使って ETA/GAP を計算する。品質異常は予定通知を取消し、手動リセットと再承認を求める。

|層|実装|
|---|---|
|データとSI単位|common/telemetry.mjs|
|経路・編集・ファイル|common/route.mjs、common/route-io.mjs|
|速度計画とETA|common/profile.mjs、common/eta.mjs|
|端末内の品質監視・調停|common/quality.mjs、common/runtime.mjs|
|既存UI接点|app.js から従来ETAの共通関数を呼ぶ|
|隔離試験|tests/goal02 と GOAL 01 の模擬ブラウザ・集計ランナー|

スマホGPS／PCゲートウェイ／M5Stack、Supabase Realtime、端末内記録・役割別HMIへの実運用接続は後続。各端末が独立してローカル時刻で監視を呼ぶ前提。取得・送信・演算・表示・ログの周期は独立した設定値として渡す。実際の周期制御、端末上の表示停止や物理通知の停止は実運用側で接続・検証する。

GOAL 03の操作確認は `tools/merge_preview.py` と `merge/` のループバック専用構成。GOAL 02 共通モジュールを利用し、既存公開アプリの初期化経路には接続しない。[試験状態仕様](../reports/goal03/state_machine.md)

合流プレビューは試験状態、端末別品質監視、出力、経路・プロファイル編集、記録を独立モジュールに分ける。音・振動はローカルブラウザの通常APIを使い、承認と事前確認を経た合成試験だけを扱う。CSPで外部通信を遮断する。

## GOAL 03.1-R 統合先の設計案

従来Cloudの静的ブラウザ入口を維持し、地図・GPS・Realtime・保存を共通アダプターへ段階的に分離する案。実入力と合成入力は共通演算を利用し、Run単位の出所と状態を分ける。品質監視は各端末で動作し、停止と再承認を強制する。隔離プレビューとZIP/BATは検証・操作確認に留め、CloudユーザーはPython、Git、VS Codeを必要としない。

[構成図と責務](../reports/goal03_1/architecture_options.md) · [データ移行と切戻し](../reports/goal03_1/revised_integration_plan.md)
