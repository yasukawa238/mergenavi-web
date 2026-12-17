# PED-03 通信結合 2026-12-18 JST
[実行20](https://github.com/yasukawa238/mergenavi-web/actions/runs/50174942004) ｜ [試験コード](https://github.com/yasukawa238/mergenavi-web/blob/8c0179cd90e479a86b7ca400d00bc912ebd75bbf/preflight/app.mjs)
アプリ a203ae3dabf4ae7cc5d3d39955254d01950b4fc4、試験 8c0179cd90e479a86b7ca400d00bc912ebd75bbf。隔離Docker、合成3ユーザー、@supabase/supabase-js 2.57.4。Nodeで実際のroom.mjsとSessionを結合。単一プロセス内の別クライアント。実行19は既存の権限試験が応答待ちで終了、結合未実施。20は試験順と待機時間を変更、判定条件を維持。

|検証|結果|
|---|---|
|JOIN|3役がprivateチャンネルへ接続 PASS|
|CONFIG|MONITORの計測設定と両経路がCAR・PEDの受信値と一致 PASS|
|RESULT|計14測位点、到達2件、PED−CARが+1秒、目標+1秒、偏差絶対値1μs未満、COMPLETE PASS|
|INVALID|精度12mを上限5mで無効化、STOP PASS|
|DISCONNECT|MONITORの全購読解除で通信異常、ready解除、STOP、結果無効 PASS|

1μsは合成計算の比較条件。実測精度を表さない。時刻は合成、時計差入力0。突然の電波断、複数Run間の遅延混入、ブラウザ画面とSDKの配線、実GPS、iPhone・PC間は未判定。次は合成画面からの結合と旧Run排除。実車使用不可。

PF01〜04・06 PASS、PF05自動NOT_RUN。外部確認で出力区分、認証マスク、対象鍵・接続文字列パターン検出0、artifact 0件確認。監査待ちexit 1によりActions全体failure。アプリ変更なし。既存53件は今回再実行なし。
