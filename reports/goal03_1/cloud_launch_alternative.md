# GOAL 03.1-R クラウド完結の代替起動方式の調査（2026-12-16 JST）

利用者指示：PCへのインストール不要で隔離試験を起動できる代替手段を検討し、安全条件を確認する。起動方式変更の正式承認・試験実行の開始とは区別する。既存承認のPF01〜06、費用ゼロ、本番無変更、元PC未共有成果不干渉、実装済み7ファイルの保全は維持。

## 1. GitHubの実状態（読取のみ）

- public、既定ブランチmain、接続ユーザー yasukawa238、push権限あり。mainは984eab05c7afedd698a4991ab5b74d302caab7c3、develop/phase1は0a7697807795c4042b2e9848ae9fbafc0035ab77とそれぞれ完全一致。
- 試験専用の既存ブランチ ci/ephemeral-supabase-preflight は4e91ee0c4e924265e103634c60c2c0de076b3b3c（以下A）。このブランチと既存のタグ起動設定は保全する。
- GitHub Actionsの全39件をAPI取得：オフライン回帰18件がdevelop/phase1のpush、Pages 21件がmainのdynamic。他の実行履歴なし。最新[Pages配信 38877240771](https://github.com/yasukawa238/mergenavi-web/actions/runs/38877240771)はmain SHA 984eab0、build/deploy/report-build-statusの全jobがsuccess。これは配信履歴であり現在のSettingsの直接確認ではない。
- 最新[オフラインCI 49111997196](https://github.com/yasukawa238/mergenavi-web/actions/runs/49111997196)も当該ユーザー、develop/phase1のpush、success。既存回帰の証跡。今回のPF合格ではない。
- 候補の新規実行ref `refs/heads/ci/ephemeral-supabase-run-20261216-01` はAPIのmatching-refsで不存在を確認。実行直前にも再確認する。
- Pages設定APIは接続機能の対象外、前回のCloudブラウザは未ログインで404。現在の配信元の直接確認は未完了。公式資料では既に存在するブランチから配信元を指定し、その配信元へのpushで公開する。新規・未存在refを使用し、既存ref及びPages設定は変更しない。履歴上のmain配信と新規refの不存在は低リスクの根拠だが、現在の設定を確認済みとはしない。

## 2. 方式比較

|方式|PCインストール|main変更|追加費用|評価|
|---|---|---|---|---|
|既存タグをGitHub接続で発行|不要|なし|なし候補|接続にタグ作成機能がないのでBLOCKED|
|既存リポジトリでworkflow_dispatch|不要|必要|標準publicランナー無料|新規workflowは既定ブランチ配置が必要。本番無変更条件に抵触|
|新規の一回限りの実行ブランチをfast-forward更新|不要|なし|標準publicランナー無料|推奨。接続のbranch作成・commit/tree作成・update_refを利用可能。実際のイベント発火は未実測|
|独立publicテストリポジトリでworkflow_dispatch|不要|なし|標準publicランナー無料|本番Pagesと完全に別。新規repo作成と公開承認、管理先増加|
|Codespaces・PCのGit/CLI・PAT新規発行|条件による|なし候補|利用枠・権限確認必要|今回不採用。費用未確認や新規認証権限を増やさない|

## 3. 推奨方式：一回限りの新規ブランチ更新

実行方式の変更承認後にのみ下記を行う。既存の試験専用ブランチ、main、develop/phase1、共有ブランチを起動refとしない。

1. 新規実行ブランチ候補の不存在を再確認。既存Aには専用タグpushだけのworkflowがあるため、Aを起点に新規実行ブランチを作る段階では試験が起動しない設計。
2. Aを唯一の親とするコミットBを準備。変更はworkflowの完全一致branch push起動条件、実行スクリプトの対応するrunner gate、README説明のみ。認可・ネットワーク・費用制限・既存試験期待値を緩和しない。全差分/親/ファイルリストを確認し、BのSHAを固定する。Bの自己SHAをB自身に埋め込むことはできないため、開始前にGitHub APIで確認した固定Bへのref更新と、runner内の checkout=GITHUB_SHA=event.after を組み合わせる。
3. 起動条件は exact ref、push、public、repo一致、event.before=A、event.after=GITHUB_SHA、作成/削除/強制更新ではない、実行者yasukawa238、run_attempt=1。runnerはGitHub-hosted標準ubuntu-24.04、contents:readのみ、timeout 20分、同時1。再実行や通常push、別ref、force、private化、他actorのイベントを拒否する。認証トークン/Secrets/外部トンネル/有料runner/Cache/Artifact/Packages追加なし。実際のGitHub接続のイベント実行者が異なる場合は条件を緩めず停止。
4. 現在のPages配信元と配信に無影響なことを確認した後、実行refがAのままであることを読み直す。update_refはforce=false、expected_sha=A、対象Bのfast-forwardのみ、1回実行。新規実行ブランチ以外を指定しない。pushの発火は公式仕様で可能だが、当該connectorのref更新による発火は未検証。runが生じない場合は再pushをせずBLOCKED。Bのworkflowが実行された場合のみPF01〜06を別集計。エラーや無関係な起動はPASSにしない。
5. 起動後にSHA・actor・event・jobラベル・結論・PFログを確認し、Pages配信履歴と既存refの不変も再確認。PF05は公開ログ監査まで判定しない。元PC未照合のため実アプリ・CI-S01〜12/R01〜18は実装しない。

## 4. 安全条件の検証（静的・読取）

イベントガード候補の論理モデルをJSで16ケース試験し、16/16期待通り。許可されたpush1件のみtrue、main/develop/通常タグ/他branch/旧SHA不一致/checkout SHA不一致/branch作成/削除/force/再実行/private/別actor/self-hosted/dispatch/必要値欠落の15件はfalse。実workflowは未変更であり、GitHub実行・PF01〜06合格の意味ではない。新branch、B、更新、run、タグはすべて未作成。実起動時に接続のイベント可否・Pages現在設定・実ログ・隔離を検証する。

既存53件は対象SHAの証跡のみ維持。今回管理文書だけの変更。追加費用0、main、開発、既存試験専用branch、Pages、本番、元PC変更なし。GOAL04・起動補助・元PC照合は保留。

## 5. 資料

- [pushイベント](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#push)（既定branchに未統合のworkflowもpushで実行可能）
- [workflow起動とトークン](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)（GITHUB_TOKENの制約とApp token）
- [push payload](https://docs.github.com/en/webhooks/webhook-events-and-payloads#push)（before/after/created/deleted/forced）
- [GitHub Pagesの配信元](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [GitHub Actions料金](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
