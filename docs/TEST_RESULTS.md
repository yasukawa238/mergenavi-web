# 試験結果
現時点では本パッケージ作成のみ。対象アプリの試験未実施。全要求NOT_RUN。実機・実車証跡なし。

## GOAL 01 開発回帰

[検証範囲と結果](../reports/goal01/regression_report.md) と [再実行手順](DEVELOPMENT_SETUP.md) を参照。限定ベースラインと隔離ブラウザの合格は、要求全体、実機、実車の合格と別集計。

GOAL 00 の棚卸しの訂正。v0.6.4 の `deriveSpeed` は app.js:1117 に残るが、現行の `onGeo` は app.js:1120–1125 で raw の速度を使い、欠落時は null を採用する。GOAL 00 の棚卸し表に記載した位置差分フォールバックは現行経路では作動しない。要求分類と GOAL 00 試験の期待値には影響しない。

## GOAL 02 共通基盤

着手前15/15、変更後の必須回帰・共通試験29/29。
[GOAL 02 回帰結果](../reports/goal02/regression_report.md) と [RTM更新](../reports/goal02/rtm_update.md) を参照。

## GOAL 03 合流試験

着手前の既存29件、補足反映後のローカル必須44件がPASS。通知の物理出力、実測精度、実車性能、開発クラウドは別管理。[試験証跡](../reports/goal03/test_results.md)
