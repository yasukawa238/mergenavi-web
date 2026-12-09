# GOAL 03.1-A 現行コード・残課題の棚卸し

2026-12-09。作業開始時のローカルHEADとGitHub開発先は承認済みの `d980f555ddfcbe7f87faf648c3ba96fefabdfb69`。公開系の比較対象は main `984eab05c7afedd698a4991ab5b74d302caab7c3` の v0.6.4。公開環境へのアクセスなし。承認済みコードとの差分確認はGitの読み取りで実施。操作版の画面・機能仕様を維持する。[開発ルール](../../AGENTS.md) · [要求](../../docs/REQUIREMENTS.md) · [RTM](../../docs/RTM.csv) · [GOAL 03構築報告](../goal03/construction_report.md)

## 保全と検証

GOAL 04の仕様確認、詳細設計、試験計画、引き継ぎと承認記録を確認し、未承認・一時保留の状態を明記。資料保全コミットは `e4e757f`。今回の監査更新は文書と既存試験の証跡のみ。[GOAL 04資料](../goal04/spec_review.md) · [決定履歴](../../docs/DECISIONS.md)

基準コミットで `python3 tests/goal01/run.py` を実行し、Node.js 24.22.3、Chromium 156、Linux x86_64 で **47必須／47 PASS、FAIL 0**。別枠はホストCI 1件NOT_RUN、開発Supabase・実機実車 2件BLOCKED。現行47件は全件実行し、試験コードや期待値を変更していない。[実行集計とTAP参照](baseline_results.md)

## 従来版とGOAL 03操作版の差分

ルートの `index.html`、`style.css`、`supabase-config.js` は main と同一。ルートの `app.js` は従来ETAを `common/eta.mjs` に委譲する差分がある。新操作版は `merge/index.html` と `tools/merge_preview.py` で別起動し、ループバック限定と `connect-src 'none'` で隔離する。

|領域|従来版の再利用候補|操作版で確認できる基盤|未統合・注意点|
|---|---|---|---|
|地図・航空写真|app.js:11–50 のLeaflet・OSM／Esri／地理院タイル切替|merge/workspace.mjs の合成図、経路編集、目標点と車両表示。common/route.mjs と common/wgs84.mjs|実タイルの利用条件・表示・失敗時挙動。旧CDN依存とCSPを評価。公開CSPの緩和禁止|
|GPSと品質|app.js:1107–1158 のブラウザ位置購読、取得時刻・精度・生の速度、購読停止|common/telemetry.mjs の信号別時刻と欠損表現、common/quality.mjs と runtime.mjs の異常ラッチ・逸脱／曖昧投影|新画面の実GPSアダプター、許可・画面ロック、低速方位欠損。品質承認がsyntheticに限定される現状は保持し、実入力の表示モードと作動許可を分ける|
|Session・Supabase|app.js:425–585 のID生成／URL、Broadcast／Presence、切断表示、経路／設定共有|preview.mjs の明示的Session ID、Run ID、模擬端末別監視。merge/session.mjs の役割／状態|旧コードのトピック命名やペイロード上のroleは認可の証拠にならない。新系に認証・所属権限、Run隔離、再接続時停止、送信順序・重複対応が残る。現行本番設定を流用しない|
|時刻|app.js:1120,1129,1509 の端末取得・送信時刻と簡易経過表示|common/telemetry.mjs と common/quality.mjs の取得／送信／受信時刻、外部から注入する時計差、順序・鮮度ルール|GOAL 03は同一合成時計。時計のずれを推定する機構はない。壁時計とローカル単調時計を分離し、端末間の推定値と不確かさを別に扱う|
|通知・停止|app.js:322–370,1091–1106 のWake Lock、既存指示表示|merge/outputs.mjs の画面／音／振動と事前確認・取消。merge/session.mjs の中断と手動復旧|物理出力・権限・画面ロック時の停止は未確認。切断中でも自端末で先に止める。合成の閾値を実運用に持ち込まない|
|UI|既存の地図操作と端末設定|merge/index.html、preview.mjs、screen.css のPC監視・スマホゲージ、ETA、理由・中断|実端末での切替・認証・状態同期、背景処理、表示負荷と回帰|
|ログ|app.js:680–1075 のCSV、`drive_logs`／`course_presets` の読書き|merge/records.mjs のメモリ内RAW/CALC/EVENT/SUMMARY、Run ID、JSON出力、設定のみlocalStorage|再読込耐性、容量／保持、削除・権限、再送時重複、時刻と欠損の整合。旧表への書込みは未承認|

## 起動不具合 ZIP-01

基準コミットのGitアーカイブを一時ディレクトリにZIP展開し、`python3 tools/merge_preview.py --port 0` を負例として実行した。Gitあり／.gitなしで終了1（`git rev-parse HEAD` が128）、GitをPATHから外すと終了1（`FileNotFoundError`）。いずれも起動URLの出力なし。原因は tools/merge_preview.py:45–46 の無条件SHA取得。別リポジトリ直下への展開で親リポジトリのSHAを誤表示する可能性も回帰対象にする。Aでは未修正。Gで正式修正しIの配布ゲートに加える。[試験計画 ZIP-01〜04](test_plan.md)

旧アプリの実接続挙動、端末・タイルの実測、開発プロジェクトのRLS・契約状態は静的調査からは判断できない。Aでは本番接続、DB操作、環境変更、費用の発生する操作を実施していない。
