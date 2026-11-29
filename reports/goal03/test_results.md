# 自動試験・回帰証跡

GOAL 03着手前の GOAL 01–02 必須29件は全件PASS。変更後は既存29件、追加単体6件、追加隔離ブラウザ2件を実行。[着手前TAP](baseline/) · [追加単体](merge-unit.tap) · [追加ブラウザ](merge-preview.tap)

|範囲|結果|
|---|---|
|今回定義済みのローカルゲート|37/37 PASS|
|ホストCI|NOT_RUN|
|分離開発用Supabase、実機・実車|2 BLOCKED|
|欠落指示に依存する必須試験|母集団未確認|

速度・加速度、ETA/GAPの既存期待値を維持した。距離は候補精度の成立性を個別に観測した。再実行は `python3 tests/goal01/run.py`。TAPと4形式の集計は `tests/goal01/results/` に出力する。UIスクリーンショットは [操作確認](preview.md) を参照。

集計と画面証跡の実装SHAは `a06f62b8aec5e9072a1b832f04ba18292bde6bf2`。証跡の保存コミットは実装コードを変更しない。
