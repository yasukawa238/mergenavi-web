# PED-03 ブラウザ通信・連続計測 2026-12-18 JST

アプリ a3c1bf00d2e6d58714be65f92bc615980c6c4923。試験 6f9542da629dca1875b768f225b319f32fd4344e。開発専用ブランチ。MONITORの開始・中止・再設定・計測・記録をroom.mjsとSessionに接続。試験用クライアント注入時のみ通信。通常起動は外部接続禁止の合成版。Run IDは毎回新規発行。購読解除中は開始不可。前回およびIDなしの受信は集計前に除外。対象外件数とRun IDをJSONに記録。認可は別途RLSが必要。

- [回帰](https://github.com/yasukawa238/mergenavi-web/actions/runs/50175665062) 必須53/53、別枠NOT_RUN 1、BLOCKED 5。PED 14/14、区間2/2、発車9/9。遅延コールバック、ID欠損、更新停止含む。
- [通信](https://github.com/yasukawa238/mergenavi-web/actions/runs/50176530004) 一時Supabase、Chrome監視画面、Node合成CAR/PEDの3クライアント。試験応答だけでCSP接続先を隔離ループバックWebSocketに限定許可。SDK 2.57.4。初回中止→再設定→異なるIDを確認。旧IDの異常データ2件を対象外として表示、計測継続、完了。JSONは新ID・除外2・RAW14・有効かつ正の時刻差。旧Run指定で届く測位の除外を確認。現Run IDに付け替えたデータへの保証なし。
- 試行21・22は画面応答の模擬配信で初回設定未達。23は隔離HTTPサーバーで成功。原因の断定なし。既存SDK結合5項目と役割別権限も合格。PF01〜04・06 PASS、PF05自動NOT_RUN、外部点検で出力区分、トークンマスク、対象秘密パターン検出なし、artifact 0。監査待ちexit 1でActions全体はfailure。
- 実機、実位置・時計、実運用の参加画面・認証、実電波断、本番は未確認。実車運用不可。
