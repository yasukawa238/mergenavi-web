# 自動試験・回帰証跡

GOAL 03着手前の GOAL 01–02 必須29件は全件PASS。補足反映後は、既存29件、追加単体8件、追加隔離ブラウザ7件を実行。[着手前TAP](baseline/) · [合流単体](merge-unit.tap) · [合流ブラウザ](merge-preview.tap) · [全ケース集計](aggregate_results.md)

|範囲|結果|
|---|---|
|ローカル必須ゲート|44/44 PASS|
|ホストCI|NOT_RUN|
|分離開発用Supabase、実機・実車|2 BLOCKED|

M09〜M15は通知の事前確認と出力失敗、記録の分離、A/B/Cと調整端末限定の表示、異常の投入と再承認、横向き経路編集、連続試験と復元、片側発車予測と独立通知を検証した。既存の速度変換・加速度・ETA/GAPの基準と期待値は維持。追加の実績GAPを0.001 s以内で確認した。距離は候補の成立性を別に評価。実機の物理通知・実測精度・実車性能には適用していない。

再実行は `python3 tests/goal01/run.py`。TAPとMarkdown・CSV・JSON・HTML集計は `tests/goal01/results/` に生成。最新の画面証跡は [操作手順](preview.md) に掲載。

画面と集計の実装SHAは `78e23c98bb51fe92e200af30847c8ccc99cbf6b2`。証跡保存コミットは実装を変更しない。
