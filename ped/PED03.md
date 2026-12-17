# PED-03 役割別通信の隔離検証 2026-12-18 JST
[実行18](https://github.com/yasukawa238/mergenavi-web/actions/runs/50173530689) 専用試験SHA aff9da372245125d3b5945a260efd96c0bacca0c。アプリ基点939ca12。公開標準ランナーの一時Docker内、合成3ユーザー、private broadcast。実サービス・実測位なし。

- PF01〜04、06 PASS。PF05自動NOT_RUN、外部ログ点検PASS。試験出力の区分確認、対象秘密値パターン検出なし、認証ヘッダーとトークンはマスク、artifact 0件。監査待ちexit 1によりActions全体はfailure。中断時と終了時の後片付けを確認。
- PEDACL 他方の位置チャンネルと別室への参加3件を拒否。PEDWRITE 読取専用側から4回送信を試み、購読者への配信なし。PEDCONFIG MONITOR設定を双方で受信。PEDDATA 両者の合成位置をMONITORで受信。
- 試行15はWebSocket前提確認で失敗。16は既存試験後に追加試験未完。初期接続待機と試験間隔を追加。17は診断用出力が完全一致判定に影響。18は余分な出力を削除し再検証。原因が接続頻度だったかは未確定。
- WebSocketプロトコル単体。固定の合成識別子と試験専用RLSのみ。room.mjsの実SDK接続、実アカウント発行、複数Run間の分離、GPS・時刻同期、実機は未検証。既存アプリに変更なし。既存回帰の再集計なし。次はアプリと通信の結合検証。
