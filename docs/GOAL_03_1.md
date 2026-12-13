# GOAL 03.1 合流タイミング合わせ実用化準備

対象は yasukawa238/mergenavi-web、統合先は develop/phase1。承認済み基準は `d980f555ddfcbe7f87faf648c3ba96fefabdfb69`。GOAL 04は一時保留し、設計・試験の未承認案を開発ブランチへ保全した。[保全文書](../reports/goal04/spec_review.md)

Aの調査・計画・資料保存に続き、**Bの実装・隔離検証とZIP起動の先行修正**が承認された。C以降の実装、実車使用、本番／Supabase実接続・DB変更、main更新、追加費用、公開は今回の対象外。既存要求・UI・必須47件を維持する。通知を安全確認・走行許可として扱わない。

|工程|対象|状態|
|---|---|---|
|A|コード・残課題の棚卸し、回帰、GOAL 04保全|完了|
|B|地理院地図・航空写真、ZIP起動先行修正|実装・隔離試験済み。実配信・対象実機は未確認|
|C|実GPS・測位品質・端末時刻|今回未着手。実機条件待ち|
|D|分離開発用Supabase・端末間通信|接続先、権限、費用承認待ち|
|E|PC・スマホ専用UI|計画承認待ち|
|F|試験ログ・結果保存|計画・データ管理承認待ち|
|G|異常系・回帰、Gitなし／ZIP起動問題の修正・試験|計画承認待ち|
|H|実機・管理環境で評価|実機・評価条件待ち。実車は禁止継続|
|I|合流モード先行リリース|候補評価と別途利用者承認が必要|

[Aの監査結果](../reports/goal03_1/audit.md) · [B〜I詳細計画](../reports/goal03_1/integration_plan.md) · [試験計画](../reports/goal03_1/test_plan.md) · [承認事項](../reports/goal03_1/approval_required.md)

[Bの試験結果](../reports/goal03_1/b_test_results.md) · [ZIP／Windowsの手順](../reports/goal03_1/zip_fix.md) · [C移行案](../reports/goal03_1/c_plan.md)

## 03.1-R 統合再設計

基準 `abb9d70debee52196d8ecf1efc7d7588d0f6dcba`。従来Cloud版の進化として一本化を承認。Rでは監査・設計／試験の案まで。合成操作版、53件、B・ZIP/BATを維持する。C〜Iは [改訂計画案](../reports/goal03_1/revised_integration_plan.md) をレビュー後に進める。[再利用監査](../reports/goal03_1/reuse_audit.md) · [比較案](../reports/goal03_1/architecture_options.md)
