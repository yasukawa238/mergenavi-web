# GOAL 02 共通基盤構築報告

基準 `eff4f939eeefbcd3fd2ac55d3be6e4fbf5db4a4f` と GitHub の develop/phase1 が着手時に一致した。main は `984eab05c7afedd698a4991ab5b74d302caab7c3`、比較ブランチは `2847408d36ac61eadff81337df4e0f00818aa5ce`。着手前の既存15件を実行した。

- 位置・動き・品質・時刻を信号別に管理する共通形式、経路投影・編集・ファイル交換、速度計画、ETA/GAP、および合成品質監視をモジュール化した。
- 既存アプリで使う定速ETAを共通関数へ移し、開始前と同じ隔離UI回帰を実行した。新ランタイムは合成試験でのみ利用し、異常時に無効結果と通知取消を返す。実運用の開始を許可する閾値は設定していない。
- 暫定演算基準を利用者承認済みとして記録した。距離モデルと許容誤差の確定、合流HMI・物理通知への適用、実端末の周期制御は保留。外部機器接続、Supabase接続、DB操作、公開は実施対象外。

|成果物|参照|
|---|---|
|詳細設計・演算仕様|[design.md](design.md)|
|試作比較|[prototype_comparison.md](prototype_comparison.md)|
|距離モデル比較|[distance_comparison.md](distance_comparison.md)|
|自動試験・回帰|[regression_report.md](regression_report.md)|
|要求トレーサビリティ|[rtm_update.md](rtm_update.md)|
|未確定事項|[open_issues.md](open_issues.md)|
|次工程|[goal03_plan.md](goal03_plan.md)|

承認済みの共通基盤と隔離検証を完了した。GOAL 02 全体の運用完了は未確定・BLOCKED 項目の解消と承認に依存する。GOAL 03 の実装は開始していない。
