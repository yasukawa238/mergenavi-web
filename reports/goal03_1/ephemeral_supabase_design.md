# GOAL 03.1-R 一時Supabase隔離試験 詳細設計（2026-12-16 JST）

設計基準: develop/phase1 `0a7697807795c4042b2e9848ae9fbafc0035ab77`。承認: [DECISIONS](../../docs/DECISIONS.md)。この文書は一時環境の詳細設計成果であり、実行許可、実運用の仕様確定、既存DBの移行指示ではない。R07/R14のサーバー側認可とR09/R10の一部を検証できるようにする。既存必須53件とR01〜R18を維持し、元PCの追加44件・SQL1件を照合後、重複するケースは統合する。

## 1. 構成と隔離

GitHub-hosted標準Linuxランナー1台内にCLI/Dockerで毎回新規スタックを作り、全リクエストの接続先はランナー内loopbackの厳密な許可リストのみ。テストランナーとブラウザA/Bは独立コンテキスト。各ユーザーの認証、ストレージ、時計、購読を共有しない。ブラウザには当該スタックの公開可能な鍵だけを供給。外部地図・CDN・本番の設定ファイルを配信しない。ネットワークは依存関係・イメージの準備段階だけ必要な公式配布元に限定し、試験段階は外部へのHTTP/WS/DB接続を失敗させる。パケット遮断も含め実現性確認後に固定する。既存の隔離ランナーを流用可能なら流用する。

- 別のクラウドプロジェクト作成・branching・クラウド接続・トンネル・サーバー公開不要。Supabaseの管理トークン、リモート接続設定、リモートDB URLを使用しない。`link`、`db push`、リモートresetを禁止。
- GitHub APIで当該リポジトリがpublicであることを確認済み。公式料金上public標準ランナーのcomputeは無料。大規模ランナー禁止。追加ストレージ、キャッシュ、artifact、外部有料サービスを使用しない。契約・設定変更は行わない。実行時にpublic・標準ランナー・費用条件を再確認し不明なら停止。
- 対象は後日承認された固定コミットのみ。workflow_dispatchのみ、pull_request_target/push/scheduleなし。同時実行1（待ち行列・取消を明示）、候補timeout 20分、リトライは原因を確認した場合のみ。実運用閾値とは無関係。GITHUB_TOKENはcontents:read、checkoutの認証保持なし、リポジトリや環境のsecretsを渡さない。外部Actionは審査した完全なSHA、CLI・イメージ・SDKは固定版とlockfile/ダイジェストを確認。公式CLIのhelpと変更履歴を確認してから実装する。
- 一時構成・合成SQL・試験は既存アプリとは別の試験専用ディレクトリを候補とする。元PCの既存試験資産の照合前は本番コード、SQL、workflowの実装・保存をしない。

## 2. 合成データモデル（候補、既存保存契約の置換ではない）

試験データに実GPS、実走行ログ、会社情報を用いない。次の論理構造を必要最小限のfixtureとして設計する。物理名・列・旧形式の変換は原本照合後に決定。

|論理データ|主なキー／属性|認可案|
|---|---|---|
|Session|不透明なID、利用者表示用Session ID|認証済み所属者に限定。表示IDは参加権限ではない|
|Run|Session ID、Run ID、状態、承認世代|責任者の権限を確認した操作のみ状態変更、終了Run書込禁止|
|Membership|Session ID、認証ユーザーID、役割、有効状態|試験fixtureだけが付与。クライアントによる自分の所属・役割変更禁止|
|RunAssignment|Session ID、Run ID、ユーザーID、車両割当|複合外部キーで同一Sessionを保証。自己申告roleに依存しない|
|Record|Run ID、発信主体、連番、時刻、種別、合成payload|認証割当本人だけ追記、重複キー制限、RAW上書き・削除禁止|
|Preset|Session ID、形式版、設定|所属者読取、権限者のみ新規保存、旧データを保持|

fixture: 責任者、車両A、車両B、別Session利用者、所属なし利用者、匿名、停止済みRunを用意する。認証済みでも権限がなければ拒否。匿名Authは無効化候補とし、匿名セッションでの迂回も試験。認可はDBの所属と認証ユーザーIDを根拠とし、ユーザー編集可能メタデータ・画面上のroleを信用しない。公開schemaの全テーブルでRLSを有効化し、role別GRANTとRLSを両方確認。UPDATEが必要ならUSINGとWITH CHECK、SELECTも明示。ビュー・RPC・SECURITY DEFINERで無条件にRLSを回避しない。管理権限はfixture投入プロセス内のみ。

## 3. Realtime/Auth の注意点

privateチャネル必須、サーバー側もpublicチャネルを許可しない設定を検証。topicはSession、Run、発信主体／用途を区別する候補。Broadcast/Presenceの読書き権限を個別試験し、他車や責任者のイベントを偽装できないことを確認。共有topicにおけるpayloadのrole・user IDは発信主体の証明にならない。権限が異なる送信は認証割当とtopicを対応させるか、認可済みDB更新の結果を使う。参加者からの生Broadcastだけで承認・開始・再開を許可してはならない。旧Runを受信しても指示に反映しない。Replayは利用しない候補とし、意図せず過去イベントが届いても拒否。

公式資料ではRealtimeの権限は接続中キャッシュされるため、所属取消時の即時遮断をRLS変更だけで保証しない。リフレッシュ・再購読、失効中の受信、別Runの混入を試験し、アプリ側品質異常ラッチ・認可失効時の停止も独立確認。サーバー側の遮断が証明できない場合は未合格。実運用の許容時間は別途実測・承認。Realtime管理schemaの構造変更（ALTER、独自オブジェクト作成等）は不可、許可されるRLS policyのみ使用。ローカルスタックとホストサービスの版差は残課題。

## 4. 補完試験の内訳案

以下はR07/R14等を具体化した候補であり、期待値の緩和や別の正式必須IDを意味しない。SQLだけでブラウザの接続成功を代用しない。正系の成功を確認してから負系の拒否を確認し、未到達・通信エラーを拒否成功に数えない。

|候補|対応|観測条件|
|---|---|---|
|CI-S01|R07|匿名・未所属のSELECT/INSERT/UPDATE/DELETE、購読・Broadcast/Presenceを拒否。結果なしの操作もDB不変を確認|
|CI-S02|R07|同一Session/Runの正規ユーザー2人がAuth、購読と許可操作に成功|
|CI-S03|R07|別Sessionの読書き・topic購読・送信・track不可。ID推測や大文字化でも権限を獲得しない|
|CI-S04|R07/R09|旧Run、偽Run、他車両の送信・役割偽装・承認偽装を拒否|
|CI-S05|R07|無効なトークン、期限切れ、失効ユーザーの新規接続拒否。匿名Authの迂回なし|
|CI-S06|R07/R14|接続中に所属取消・JWT更新・再購読を順に観測。失効後も受信可能ならサーバー側FAIL/設計見直し|
|CI-S07|R10/R11|許可された合成ログ・プリセットの保存／読取、別所属拒否、RAWと旧版の不変、権限外更新・削除拒否|
|CI-S08|R09/R10|重複・順序逆転・旧イベントは計算と記録を二重適用しない。保存失敗を区別|
|CI-S09|R14|片側切断時、各ブラウザが独立にETA無効・指示停止・予約取消。回復しても手動リセットと責任者再承認なしに再開不可|
|CI-S10|R14/R15|設定なし・鍵不一致・URL引数による外部宛先指定を発信前に拒否。監視で外部送信ゼロ|
|CI-S11|R14|publicチャネル拒否とprivateチャネル正系。通信復旧・購読やり直しでも旧Runを拒否|
|CI-S12|R18|意図的試験失敗・timeout/取消時に後処理。資格情報・fixture・コンテナ・ボリュームを残さない。再runで空の初期状態|

実機間通信・実GPS・物理通知は対象外。APIの合格だけで全R07/R14合格にはせず、構成差・未試験条件を残す。

## 5. 実行の手順と証跡

1. 利用者の実行承認、無料条件、公開ログ安全性、合成スキーマ・権限仕様、固定SHA、セキュリティゲートを確認。一項でも不足なら実行せずBLOCKED。
2. runner内で依存準備、外部接続遮断の前提確認、ローカル専用configとfixtureを生成。CLIバージョン・digest・ローカル接続先を検証して開始。`supabase start` → local DBに試験スキーマ適用 → `supabase test db`（pgTAP）→ SDK/API/WS試験→ブラウザ統合試験。SQLの権限テストは管理roleと試験roleを区別。
3. 標準ログには試験ID、対象SHA、固定版、期待／実測の一致不一致、PASS/FAIL/NOT_RUN/BLOCKEDのみ。トークン、鍵、メール、位置、payload、HTTPヘッダ、環境変数ダンプ、スタックの生ログは出さない。ログ・テスト失敗時も同じ制約。artifact/cacheアップロードなし。
4. 常時実行の後処理とrunner廃棄で停止・破棄。取消・強制失敗時は後処理が保証されない可能性も確認し、runnerの使い捨て性に依存する範囲を区別して記録。停止・削除確認が取れなければPASSにしない。
5. CI-S01〜12は未実行。既存53件は変更しない。実装後は変更内容に応じて必要な既存回帰と補完試験を実行。承認済みの追加証跡を同一SHAの試験として混同しない。RTMの全体合格は要求ごとの条件が満たされた場合のみ更新。

## 6. 確認済み資料・保留事項

2026-12-16 JST に公式の[CI試験例](https://supabase.com/docs/guides/local-development/testing/overview)、[Realtime認可](https://supabase.com/docs/guides/realtime/authorization)、[Realtime schema制約](https://supabase.com/changelog/realtime-schema-locked-down-against-modification)、[Changelog](https://supabase.com/changelog.md)、[GitHub Actions料金](https://docs.github.com/en/billing/concepts/product-billing/github-actions)を参照した。構築時にCLIとイメージの互換バージョン、ネットワーク隔離、fixture投入、認可失効時の保証を実測しなければならない。設計値は実運用値ではない。現時点の実行・workflow配置・本番照会・DB操作はゼロ。起動補助と元PC照合はBLOCKED継続。GOAL 04は保留。
