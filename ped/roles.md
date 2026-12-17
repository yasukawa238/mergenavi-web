# 端末選択 2026-12-18 JST
対象 e5dd10dd68d5197cf4d3ff22ebc626bdd74d2932。起動時にCAR・PED・MONITORを選択。役割は保存しない。CARとPEDは未接続の準備画面。認証権限を付与せず、測位・送信なし。MONITORは従来の合成計測。通常版の外部通信禁止を維持。計測中は変更不可。試験用クライアント注入時はMONITORに固定。
- [回帰](https://github.com/yasukawa238/mergenavi-web/actions/runs/50178159801) 必須53/53、別枠未実施1・BLOCKED5。PED14/14。幅390・1280で役割、操作分離、計測中ロック、再読込、保存・中止を検証。
- 実行24・25では再購読時に2回目の設定未達、更新停止で無効化。試験用の同一部屋で購読を維持し計測単位に受信先を切替。停止時は受信先を解除。原因の詳細は未確定。
- [実行26](https://github.com/yasukawa238/mergenavi-web/actions/runs/50178176595) 試験 e51feb5eac100087e5f78fbdd1f551b9b3bbbc83。ChromeでMONITOR選択、一時Supabase、合成送信2役。再開始、旧ID2件除外、今回14件保存に合格。PF01〜04・06 PASS、PF05自動NOT_RUN、外部点検で出力区分・マスク確認、対象鍵パターン検出0、artifact 0。監査待ち終了コードでActions全体はfailure。QR・実機・実運用対象外。