# データ設計案
RAW/CALC/EVENT/SUMMARYを分離。Session ID、Run ID、移動体ID、取得/送信/受信時刻、入力元、品質、欠損を保持。RAWは変更せず、再演算は別結果。API呼出と物理通知時刻は区別。容量・保存期間・スキーマ・統合方法は未確定。
