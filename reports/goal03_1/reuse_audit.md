# GOAL 03.1-R 再利用監査

対象は main `984eab05c7afedd698a4991ab5b74d302caab7c3` と develop/phase1 の承認済み基準 `abb9d70debee52196d8ecf1efc7d7588d0f6dcba`。リモート参照とローカル基準一致、着手時クリーン。 `git rev-list --left-right --count origin/main...HEAD` は0対43、ファイル差分は159。従来の `app.js` はETA委譲の4行追加・3行削除。従来ルートのHTML/CSS/接続設定は基準間で同一。

- 業務入口は従来のブラウザ静的ページ。モデルの大部分は `common/`、合成入力・新画面・試験状態と記録は `merge/`、Bの地図とZIP起動は隔離サーバーにある。合成操作版を静的Cloudの唯一の入口には転用できない。現在の起動処理は `preview.mjs:pose,ingest,localRuntime` が合成時刻と疑似端末を作る。
- 再利用の中心は旧Leafletの操作、ブラウザ位置購読とWake Lockのライフサイクル、Session URLの利用方法、プリセット・ログ・CSVの利用契約。信頼境界は新設する。Session IDや役割を名乗るペイロードには認可の効力を持たせない。
- 実測・運用の機能差を合成試験結果から埋めない。旧SDK接続、旧テーブル権限、実タイル条件／通信、対象ブラウザ・物理通知は未検証。Bの実タイル保留とZIP/BAT実機未確認も継続。既存モードの挙動と、新モードの品質監視を個別に検証する。
- 今回の回帰は基準コミットでローカル必須53件を実行。件数・環境・区分は [実行集計](r_baseline_results.md) を参照。新規試験の追加・期待値修正は今回の範囲外。

[機能別照合表](feature_comparison.csv) · [既存監査A](audit.md) · [Bの未確認事項](b_open_issues.md) · [要求](../../docs/REQUIREMENTS.md) · [RTM](../../docs/RTM.csv)
