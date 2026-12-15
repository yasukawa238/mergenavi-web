# GOAL 03.1-R 一時Supabase 実行前確認（2026-12-16 JST）

対象: [前回詳細設計](ephemeral_supabase_design.md)、開発基準 `0a7697807795c4042b2e9848ae9fbafc0035ab77`、共有開始点 `11a1b6ea46b5a240cf2dbbb231d59c0857f8c28d`。利用者指示は実行に必要な条件の確認と元PCに影響しない準備。コード公開・実行・main・本番操作は未承認のまま。

## 1. 実測前の照合結果

|条件|結果|根拠・残条件|
|---|---|---|
|リポジトリと費用|確認済（条件付き）|GitHub API visibility=public。標準ubuntu-24.04は公式上無料、4 vCPU/16GB RAM/14GB SSD。大規模/有料ランナー、cache、artifact、Packages、外部クラウド契約は使わない。実行時にもpublicを再確認|
|既存CI稼働実績|確認済|[run 49111997196](https://github.com/yasukawa238/mergenavi-web/actions/runs/49111997196) は同じ開発SHA、ubuntu-24.04、push、success。個別workflowもactive。既存オフラインCIの証跡であり今回のSupabase合格ではない|
|開発SHA|確認済|develop/phase1 と 0a76978 は identical、ahead/behind 0|
|本番ブランチ|確認済|default=main、HEAD=984eab05c7afedd698a4991ab5b74d302caab7c3、.github/workflows ディレクトリ取得404。今回変更なし|
|手動起動方式|BLOCKED|workflow_dispatch は既定ブランチにそのworkflowが必要。main無変更と両立しない。代替方式の承認が必要（下記）|
|現Cloud環境|未設置|docker/podman/supabase CLI はPATHにない。導入・起動はしない。元PCにも触れていない|
|CLI固定候補|候補取得済|[Supabase CLI v3.6.0](https://github.com/supabase/cli/releases/tag/v3.6.0) の公式release APIが取得できた。2026-12-10公開、非プレリリース。Linux amd64 tar.gz の掲載SHA-256は cbba6a39960ff3b4ca8c8052c0ae41dd150d15f0fa50fe1d86e29e2e96890327。実バイナリの取得・照合・help・イメージ版固定は未実施|
|ネットワーク、ディスク、起動・破棄|NOT_RUN|ランナー上の実測が必要。Dockerのポート公開・IPv4/IPv6/転送・DNSを検証する|
|個別アカウント設定|未確認|リポジトリはpublicかつ既存CI稼働実績あり。Actions許可ポリシー・依存配布元利用可否・現在の使用状況は読取可能な範囲では確定できない|
|試験資産・スキーマ|BLOCKED|実装済み44件/SQL1件と元PC原本を照合するまでアプリに依存するCI-S01〜12の新規実装をしない|
|試験実行|未承認|公開コード・タグ若しくは専用環境の作成・ジョブ実行に別承認|

CLI v3のローカル既定化・旧コマンド変更を公式変更履歴で確認。v3を候補とするが、CLIの対話確認に依存せず、リモート接続情報が存在しない構成と実行先検証で本番操作を拒否する。実際の起動コマンドは導入後のhelpで確定。固定候補が不適合なら停止して差替え理由を記録する。

## 2. 手動起動の代替案（未承認）

|案|mainへの影響|利点／制約|
|---|---|---|
|A. 同一リポジトリの隔離ブランチ＋試験専用タグ|なし|既存GitHubを継続利用できる。branch pushでは起動せず、承認後の専用タグpushのみで起動。タグは公開される。タグ発行・起動を承認対象とし、既存リリースタグや通常pushとは分離|
|B. 合成試験専用の別publicリポジトリ|なし|既定ブランチにworkflow_dispatchを置ける。明示手動起動。新規repoと公開範囲の承認が必要、管理先が増える|
|C. mainへworkflow_dispatchを追加|あり|既存GitHubのRun workflowを直接利用できるが、main無変更に抵触するため不採用|

**推奨候補 A**（追加リポジトリ不要）。GitHub公式仕様ではpushは既定ブランチ未統合のworkflowも実行可能で、タグのみのfilterはブランチpushで起動しない。候補ブランチ `ci/ephemeral-supabase-preflight` は共有・開発・本番の既存refを変更しない独立履歴を使用。実行ごとの専用タグ（候補prefix `ci-ephemeral-supabase-preflight-`）を1つだけ承認後に固定SHAへ付ける。通常のリリースタグ、GitHub Release、Pages公開は行わない。タグは自動作成/再利用/強制移動しない。タグ作成前に全workflowのトリガー、当該タグの不存在、Pagesソースへの影響なし、承認SHA、public/標準ランナー、公開内容を確認する。既存goal01-regression.ymlはpushの対象ブランチがdevelop/phase1であり、タグpushを対象としていない。新workflowのタグfilter・作成者/起動ref・固定SHA・repo visibilityのguardを審査し、曖昧な場合は実行しない。実行結果はAPIで回収できるが本チャットからタグ発行/直接dispatchできるかは未確認。手動起動を厳密にworkflow_dispatchに限定する場合はBを採用する。

## 3. 元PC不要で先行可能な基盤スモーク試験（候補）

アプリ／旧SQL／元PCコードを参照・複製せず、試験用スタックそのものの成立性のみを確認する。R01〜R18並びにCI-S01〜12の合否判定とは別集計。合成試験用の仮データと非本番のランダム資格情報のみ。承認後に独立した準備コードを作成・レビューし、公開はその合成内容だけに限定する。既存アプリ・既存SQL・既存回帰・開発ブランチ・本番環境は変更しない。

|ID|観測と合否条件（候補）|
|---|---|
|PF01|標準ubuntu-24.04、新規VM、固定SHA、無料条件、権限read、必要ディスク空き、Docker/CLIの版とアーカイブdigest、コンテナイメージdigestを確認。不明なら後続停止|
|PF02|依存物準備は公式配布元限定。ホスト・コンテナ双方でローカル試験用経路に限定し、試験プロセスの外部向けIPv4/IPv6/DNS/HTTP/WS/DBを遮断。外部宛先を本番URLで実験しない。経路の拒否は無害な合成宛先とパケット監視で確認。runnerの管理通信と試験通信を区別|
|PF03|loopback以外へのサービス公開を拒否し、CLIは隔離ディレクトリ内で開始。ローカルPostgres/Auth/Realtimeのヘルス確認・合成接続。必要なスタック以外を起動しない候補。起動失敗・資源不足はFAIL、未着手はNOT_RUN|
|PF04|アプリ非依存の一時テーブルでRLSありの認証主体正系と匿名/非所属の負系を確認、合成Auth/Realtime接続を一度観測。サービスの基盤動作確認に限定し、実際のセッションモデルの保証に流用しない|
|PF05|失敗時でもログにはID/版/SHA/判定だけ。stdout/stderr生出力・環境変数・payload・鍵は共有しない。結果要約に検証可能な欠損を明記。artifact/cache無し|
|PF06|正常・意図した異常の双方でスタック停止、所有する試験用リソースのみ削除。ポート閉鎖・コンテナ/ボリューム消滅を確認。強制中断時は新規VM廃棄に依存する範囲を区別、未確認は合格にしない|

Dockerの既定公開ポートと転送ルールは単純なホストファイアウォールだけでは制御できないため、ユーザー定義ネットワークと試験プロセスのネットワーク制御、Docker転送・loopback bindを合わせて検証する。GitHub runner自体が必要とする制御通信を遮断しない設計。外部向け通信の隔離が実測で成立しなければ、合成データ投入・Auth/Realtime試験へ進めない。

## 4. 工程と承認境界

1. 今回: 既存CI実績、公開/費用条件、固定CLI候補、起動制約、独立スモークの合否案を確認。文書のみ保存。
2. 次回: 利用者が代替起動方式と独立スモークの準備・合成コードPublic保存・条件付き実行を承認した場合に限り、原本照合を待たずにPF01〜06の専用基盤を準備する。安全チェックで不明点があれば停止。タグもしくはジョブ実行は承認の範囲内のみに限定。
3. 元PC照合後: 既存SQL・44件の成果を再利用し、CI-S01〜12/ R01〜R18の不足項目のみ実装。実アプリ結合・正式権限/閾値、実端末、実接続、運用、公開は別管理。

今回 PF01〜06、CI-S01〜12 とも未実行。workflow/タグ/別repo作成なし。main/develop/phase1/本番/DB/Pages/契約変更なし。追加費用ゼロ、既存53件の再実行なし。

## 5. 公式資料

- [GitHub手動実行](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)、[push・dispatchイベント](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)、[workflow構文](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)
- [標準ランナー仕様](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)、[Actions料金](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
- [Supabase CLI v3変更](https://supabase.com/changelog/supabase-cli-v3)、[CI試験例](https://supabase.com/docs/guides/local-development/testing/overview)、[CLI開始手順](https://supabase.com/docs/guides/local-development/cli/getting-started)
- [Docker packet filtering](https://docs.docker.com/engine/network/packet-filtering-firewalls/)、[Docker iptables](https://docs.docker.com/engine/network/firewall-iptables/)
