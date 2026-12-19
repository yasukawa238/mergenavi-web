## 2026-12-20 JST PED MONITOR
[画面と試験結果](https://github.com/yasukawa238/mergenavi-web/blob/baefbd322a14e5204634b105a905df4de2eb2f4a/ped/MONITOR.md) 19cba8d。共有レイアウト3解像度、必須53/53、PED15/15。隔離通信通過、PF05外部点検済み・Actions全体は監査待ちfailure。Teams配信と実機は未確認。

## 2026-12-18 JST PED GPS
[検証記録](https://github.com/yasukawa238/mergenavi-web/blob/f3a5f6a25415e6bbe44b1798929c40d93479d585/ped/GPS.md) b2f44b8。実位置は端末表示のみ。隔離Supabaseで両役の合成送信・停止を確認。必須53/53、PED15/15。PF05外部点検済み、監査待ちでActions全体failure。実機・実位置送信未確認。

## 2026-12-18 JST QR参加
[実装・試験](https://github.com/yasukawa238/mergenavi-web/blob/c0e62bf19f433eb269793918ba5d440cde37fa83/ped/QR.md) 880aa25。通常版は同一ブラウザ合成用。隔離Supabaseで2役参加確認。既存53/53、PED14/14。PF05外部点検済み、監査待ちでActions全体failure。実機・実GPS・本番未対応。

## 2026-12-18 JST 端末選択
[検証記録](https://github.com/yasukawa238/mergenavi-web/blob/e97b738ecd979c818272108129b5b991a1a4443a/ped/roles.md)。e5dd10dで3役選択と連続計測の受信切替を確認。必須53/53、PED14/14。一時Supabase実行26はPF05外部点検済み、Actions監査待ちfailure。CAR・PEDは未接続の準備画面。QRと実GPSは未実装。

---

## 2026-12-18 JST PED-03 ブラウザ通信・旧Run除外
[試験記録](https://github.com/yasukawa238/mergenavi-web/blob/fca80126ca00564e4f7dc8d8b16152bd752aefeb/ped/PED03-browser.md)。アプリa3c1bf0、隔離試験6f9542d。Chrome監視画面と合成CAR/PEDで旧2件除外、今回14件記録。必須53/53、PED14/14。PF05自動未実施・外部点検合格、監査待ちでActions全体failure。通常起動は合成限定。実端末参加・認証・実測位は未確認。

---

## 2026-12-18 JST PED-03 SDK通信結合
[試験記録](https://github.com/yasukawa238/mergenavi-web/blob/445e5fed787967b58d5ab971f360853a38e2484c/ped/PED03-integration.md)。アプリa203ae3、試験8c0179c。隔離Supabaseとアプリ通信・計測モジュールの結合5/5。PF01〜04・06 PASS、PF05外部確認合格、監査待ちexit 1でActions全体failure。次は旧Run混入防止・画面結合。実機・本番未実施。

---

## 2026-12-18 JST PED-03 一時Supabase
[試験記録](https://github.com/yasukawa238/mergenavi-web/blob/a203ae3dabf4ae7cc5d3d39955254d01950b4fc4/ped/PED03.md) 専用試験aff9da3。3役の接続権限・送信制限・設定・位置配信を合成検証。PF01〜04・06合格、PF05自動未実施・外部確認合格、Actionsは監査待ち終了コードでfailure。アプリ結合、実機、本番未実施。次は通信結合。

---

# PED 優先開発 2026-12-18 JST
[専用ブランチの調査・工程別進捗・復帰点](https://github.com/yasukawa238/mergenavi-web/blob/939ca120a5410633c8e44b999a722d5b2681f5f5/ped/README.md)。承認履歴68bc84c。PED-00調査完了、PED-01〜08は分離コースの合成版を先行。従来合流作業は一時保留。
[テスト対象 ef03365669b675f97907c8fda3a292ab94e929eb](https://github.com/yasukawa238/mergenavi-web/actions/runs/50171866495) 既存必須53/53、NOT_RUN 1、BLOCKED 5、受信表示各130、セクター2/2、発車9/9、PED 13/13。証跡追加939ca12。RTM判定変更なし。
次はPED-03の役割別認可・実通信の分離検証。現時点で3役はモック、画面は合成データ。実GPS・実地図・QR・iPhone実機・運用閾値・リリース未完。既存本番・DB・main・合流正本・元PC成果の変更なし。以下は旧計画の記録。

---

# GOAL 03.1-R 開発状況

更新日　2026-12-16 JST

## 現在のGOALと進捗

**最新更新** 合成操作版の黄色カウントダウン採用。末尾参照。

[Cloud First正式承認](docs/DECISIONS.md)。既存Cloudの開発コピーをCodex Cloudで分離し、[合成版の起動・回帰手順](CURRENT_TASK.md)を確認。元PCの移行は未完了。GOAL 04は保留。

- Cloud開発コピーのHEADとGitHub develop/phase1 は `0a7697807795c4042b2e9848ae9fbafc0035ab77`。追跡ファイル変更・未プッシュコミットなし。
- docs/shared-status 更新前は `29a11948d63d6ca00c5208ece743d1d0a9b6c619`。[共有履歴](https://github.com/yasukawa238/mergenavi-web/commits/docs/shared-status)参照。
- 共有変更は CURRENT_TASK.md と STATUS.md のみ。Cloud限定の起動・確認補助と生成結果はGitHubに送信しない。main、Pages、DB、契約、公開範囲は変更なし。

## 保存前確認　BLOCKED

- [承認記録 29a1194](https://github.com/yasukawa238/mergenavi-web/blob/29a11948d63d6ca00c5208ece743d1d0a9b6c619/docs/DECISIONS.md) と照合。開発SHA 0a76978 に対する候補は下記の1ファイルのみ。44行とSHA-256が前回記録に一致。秘密情報・認証情報・個別URLなし。既存の配信制限と通信禁止CSPを継承し、外部地図は無効。
- **停止条件不合格**　本人認証はCloud側に依存。待受処理をモックに置換し、環境変数を隔離して確認。設定なし・形式不正の2件は待受前に停止。形式に合う模擬ホスト名のみの1件は、Cloud環境と認証経路が未確認でも待受処理に到達。実際にポートは開いていない。
- 条件未達のため候補は変更・コミット・送信せず、保存後の新規Cloudセッション試験は未実施。既存の起動2件・端末6件を今回の合格には使用しない。全回帰再実行なし。

## 実端末基本動作と起動補助の保存候補

- **利用者確認 6/6 PASS**　ChatGPT経由の本人限定プレビュー（配信SHA 0a76978）でPC表示、スマホ表示、縦横表示、設定操作、シミュレーション、正式版との識別を確認。前回回帰の実機BLOCKEDや実通信の判定は変更しない。
- **差分**　tools/cloud_preview.py 新規44行だけ。既存の合成版配信処理を再利用し、固定作業ディレクトリへの依存を解消。候補ファイルのSHA-256は `5018ff99ad3473d44c5c56709368c84d2e2961f493f363d193ddd8ac19ef7b57`。Cloud内限定、未コミット・未送信。既存プレビューは継続稼働。
- **限定確認**　開発SHA 0a76978 の別コピーで、待受をループバックの一時ポートに差し替え、異なる模擬ホスト名で2回起動。版情報・画面資産・通信禁止CSPを確認。不明・重複Hostは403、本番設定等6経路は404。不正な起動設定3件を拒否。現行ポータルの未認証アクセスは401。別Cloudセッションでの本人認証経由の再現は保存後に確認する。全回帰の再実行なし。
- **公開リスク**　候補に秘密情報、個別URL、実データ、本番接続設定なし。中継ホスト名と許可条件は公開される。全インターフェースで待ち受け、本人認証はCloud側に依存するため、認証のないホストでの利用は禁止。中継仕様変更時は再確認する。

## 本人限定プレビューの403調査

- 環境稼働中。HTTPプレビューの3000番と発行済みURLが一致。利用者の再読込時に、Cloudの起動補助がCodexの中継ホスト名を許可しておらず403を返すことを確認。内部IPを許可するだけでは解消しなかった。
- このCloud環境の起動補助に観測した中継ホストを完全一致で追加し、再起動用のURL形式判定も修正。中継時と同じHostでルート、JS、CSS、版情報が200。本番設定は404、不明なホストは403、外部未認証は401。本人限定の設定と通信制限を維持。アプリ変更・全回帰再実行・本番接続なし。
- PC・スマホでは環境所有者のアカウントで同じワークスペースのチャットを開き、最新のプレビューリンクを同じブラウザの独立タブで開く。専用URLや認証情報は共有しない。修正は現Cloud環境限定で、補助のPublic保存は未承認。

## 前回の試験と証跡（開発SHA 0a76978 限定）

- 2026-12-15 16:19 UTC、Linux x86_64、Node 24.22.3、Chromium 156。既存オフライン必須 **53/53合格**。全59件で FAIL 0、NOT_RUN 1（X03 リモートCI）、BLOCKED 5（X01 分離先、X02 実機、X04 Windows、X05 実地図、X06 対象端末）。RTM全体や実通信の合格を意味しない。
- Cloud内 tests/goal01/results/results.md のSHA-256は `d2352fe6d276ab6dba70267a86093e69063f335f5cc6171985f0fa0fc8cd89ca`。同じディレクトリにTAPを保存。再実行で更新される。
- プレビューは内部HTTP 200、外部未認証401。Chromiumの1440×900と390×844で対象SHA、テーマ切替、スマホ幅の詳細展開を確認。外部通信・WebSocketの観測なし。アプリ本体・本番設定・Git管理情報等6経路は404。CSPの connect-src 'none' により同一オリジンへの検証用fetchも拒否。本番への試験通信なし。
- Actions一時Supabaseは条件付きで可能。構成・SQL資産未整備。ジョブ作成・実行、実サービス接続は未実施。

## 未解決事項・次工程・承認待ち

- **利用者確認済み**　403修正後、ChatGPTから本人限定プレビューを開いて閲覧できた。
- **BLOCKED（利用者指示で保留）**　起動補助の安全側停止対策・保存・別セッション確認は再開指示まで実施しない。
- **BLOCKED（元PC）**　元のブランチ・HEAD、未コミット・未プッシュの有無、保全状態、最新承認と管理文書の差分は未確認。原本には触れず、照合完了まで重複実装を止める。
- **別途承認待ち**　未共有コードのPublic保存、一時Supabaseのジョブ実行、実接続、外部公開、追加費用・新規契約。実装は原本照合後に承認済み範囲で自律実施。独立無料枠と既存セキュリティ所見の解消は未確認。

## 既存試験と証跡

| 対象ローカルSHA | 既存記録の結果 |
|---|---|
| `2e2b0997ac8580049fb9efa6f85a246d143288f9` | [試験別記録](https://github.com/yasukawa238/mergenavi-web/blob/13373051fba89d31b5e55471461ac50a5af9f472/reports/goal03_1/handoff_2e2b099.md) 全59件中、必須53件合格、FAIL 0、NOT_RUN 1、BLOCKED 5。 |
| `e69c97f6852c4a0c10ffb5056ed2a23351de31c1` | [分離判定記録](https://github.com/yasukawa238/mergenavi-web/blob/13373051fba89d31b5e55471461ac50a5af9f472/reports/goal03_1/isolation_audit_20261214.md) オフライン必須53/53合格、NOT_RUN 1、BLOCKED 5。 |

いずれも記載SHAに限定。現在の開発版、実Supabase、実端末間の合格判定には使わない。必須ゲート・安全条件・利用枠最適化は [AGENTS.md](AGENTS.md) に従う。

## 独立作業：補完試験と既存証跡の照合（2026-12-16 JST）

ChatGPTで既存設計・試験計画と[ローカル追加44件の証跡](https://github.com/yasukawa238/mergenavi-web/blob/13373051fba89d31b5e55471461ac50a5af9f472/reports/goal03_1/handoff_2e2b099.md)の試験名を静的照合した。以下の番号は証跡内の通番であり、正式な試験IDではない。網羅性・期待値・実装差分は原本取得後に確認する。R01〜R18の合否・必須区分・RTMは変更しない。

|補完試験|再利用候補（証跡通番）|追加確認・残条件|
|---|---|---|
|R01|22–25,41–44|静的入口の再読込・URL・配下パス、本人限定配信の再現|
|R02|35|レイヤー・帰属・障害・実配信条件|
|R03|14,33–35,39–40|全編集操作、ファイル、セクター再照合|
|R04|7,12–13,36|権限取消・実端末時計・単位|
|R05|5–6,17|実端末の失効と再承認|
|R06|1,19|別タブ・再読込・コピー失敗|
|R07|28、SQL1件|実Auth・所属・RLS・非公開Realtime。分離環境待ち|
|R08|21–25,27–28,31–32|旧役割とRun、設定ロック、片側待ちの網羅|
|R09|2,11–13,28–30|独立時計の不確かさ・実端末間の順序と再接続|
|R10|3,20|永続化・クォータ・再送・実保存権限|
|R11|3,39–40|複数世代の設定・旧データ不変・承認非復元|
|R12|4|全列・時刻・ログ経路化を旧実装と比較|
|R13|8–11,27,30–34|静的入口の旧互換・通過・セクターOFF|
|R14|2,15,26,28–30|実切断・双方独立停止・RLS。分離環境待ち|
|R15|15,26,44|統合後の隔離・ZIP/BAT回帰|
|R16|22–25,41–42|承認済みHMI全項目・縦横・日英・中断|
|R17|該当する物理試験なし|対象実機・通知時刻・Wake Lock。別承認|
|R18|38（名称のみ）|切戻しとデータ保全の証跡。内容未確認|

実行順案：①原本の保全・差分照合、②既存追加試験のソース・期待値・実行対象SHA確認、③不足ケースのみ補完、④統合後の必須回帰、⑤実環境・実端末の別ゲート。起動補助の安全条件未達はBLOCKED継続。元PC不要で進められる設計の照合は今回完了。後続実装・一時Supabase試験の準備実行は別承認待ち。今回は管理情報の追記のみで試験再実行なし。コード、本番、公開設定、費用に変更なし。

次の判断候補：共通アダプター先行方式とR01〜R18の採用方針を一括承認し、原本照合を実装着手の前提とする。独立した一時Supabase試験については、合成スキーマ・認可要件・無料条件・ログ安全性の設計を別承認し、ジョブ実行や実接続はさらに別ゲートとする。

## 最新：詳細承認と独立設計の完了（2026-12-16 JST）

- [承認履歴 70ef527](https://github.com/yasukawa238/mergenavi-web/commit/70ef527cc238f170a1d59f9958c6a74cf022d8ab)：共通アダプター方式③、R01〜R18の採用と既存44件・SQL1件の条件付き再利用、一時Supabase詳細設計、原本照合後の自律開発を承認済み。前節の承認待ち記録を更新する。
- [一時Supabase詳細設計](reports/goal03_1/ephemeral_supabase_design.md)：ランナー内隔離・費用・ログ安全性・合成データ・Auth/RLS/Realtime・12ケース候補・後処理を設計。公式仕様を参照し、Realtime接続中の認可キャッシュと管理schema変更制限を考慮。実装・workflow配置・ジョブ実行は未着手。正式な実運用権限と閾値は保留。
- GitHub APIで公開リポジトリと、develop/phase1 が `0a7697807795c4042b2e9848ae9fbafc0035ab77` と完全一致（ahead/behind 0）を確認。元PCの試験対象 `2e2b0997ac8580049fb9efa6f85a246d143288f9` との差分比較は404のため原本照合できない。元PCの成果が消失したとは判断しない。元PCの保全・照合をBLOCKEDとする。
- 既存試験結果は過去の53/53 PASSを維持（対象SHAは上記）。今回追加実行なし、補完18件・CI内訳候補12件は実行未確認、R07/R14/R17等のBLOCKED維持。RTM・試験期待値・アプリコード変更なし。
- 今回は共有管理文書3件と設計報告1件のみ。起動補助は保留、main・develop/phase1・本番・Pages・公開設定・契約・DB変更なし。追加費用なし。GOAL 04保留。
- 次工程：元PC原本の保全・照合が可能になれば、差分と既存44件の試験ソースを確認し、承認済み境界から重複を避けて実装する。一時試験の実行は別途承認と費用・安全前提の確認が必要。

## 最新：一時Supabase実行前条件の確認（2026-12-16 JST）

- [実行前確認・PF01〜06計画](reports/goal03_1/ephemeral_supabase_preflight.md)を保存。GitHub APIで public、既定main（984eab0）、develop/phase1（0a76978と一致）を再確認。[既存CI run 49111997196](https://github.com/yasukawa238/mergenavi-web/actions/runs/49111997196) は ubuntu-24.04 / success。今回の追加試験結果ではない。
- 新規 workflow_dispatch は既定ブランチへの配置が必要。mainのworkflowディレクトリは404。main無変更のまま新規手動起動する方式はBLOCKED。代替A（独立ブランチ＋承認した固定SHAの専用タグによる起動）を候補推奨、B（別の合成試験専用public repo）も可能。方式変更と合成基盤コード保存・実行は別承認。
- 標準ubuntu-24.04は公式上public無料、4 vCPU/16GB/14GB。CLI v3.6.0の公式releaseと掲載SHA-256を取得、バイナリ照合・コンテナdigest・資源・ネットワーク隔離は未確認。現CloudのPATHにDocker/Podman/CLIなし。導入はしない。
- PF01〜06はアプリコードに依存しないスタック基盤試験候補。CI-S01〜12とR01〜R18は元PC照合まで実装しない。実行前の停止条件、ログ、破棄、費用条件を整理。全て未実行。既存53/53の証跡は対象開発SHAに限定し維持。
- 今回は共有文書3件のみ（実行前確認・CURRENT_TASK・STATUS）。コード・workflow・タグ・別repoなし。main・開発・本番・DB・Pages・契約変更なし。追加費用なし。元PCと起動補助はBLOCKED、GOAL 04保留。

## 最新：PF01〜06 合成試験基盤の実装と保存（2026-12-16 JST）

- [正式承認](docs/DECISIONS.md)を追記（e644a76）。追加費用ゼロ・安全条件を満たす場合に限り専用タグ起動とPF01〜06の自律実装・修正・実行を許可。
- [隔離試験専用ブランチ](https://github.com/yasukawa238/mergenavi-web/tree/ci/ephemeral-supabase-preflight) のHEAD `4e91ee0c4e924265e103634c60c2c0de076b3b3c`。新規treeは合成コードのみ7ファイル。Git API上の親は既公開main SHA 984eab0（独立tree、既存履歴の書換え無し）。全7ファイルを再取得し内容一致、公開画面も確認。mainとdevelop/phase1のSHAは変更前と一致。
- 固定CLI v3.6.0の公式ソースから5イメージの版を選定。ランナー内でdigest/ID照合、閉鎖network namespace専用Docker daemon、RLS・Auth・Realtime合成fixture、失敗時破棄を実装候補として保存。イメージは実行内でdigestを固定する方式で、複数run共通のregistry digest固定は未確認。PF05の公開ログ監査は実行後に別確認するためスクリプトではNOT_RUN。全6件PASSを偽装しない。
- ローカル静的確認：Python構文2ファイル、Node構文1、TOML/YAML解析、完全一致タグ・contents:read・ubuntu-24.04、非GitHub runner拒否（PF01 BLOCKED、後続NOT_RUN）を確認。Supabase/Docker未起動。PF01〜06のランナー実測は未実施、既存53件は再実行せず証跡維持。実装のCLI/config/image互換、隔離、リソース、通信、ログ、後処理は未検証。
- **起動BLOCKED**：指定タグ `ci-ephemeral-supabase-preflight-20261216-01` が存在しないこと、対象SHAのpushによるActions runが0件であることを確認。GitHubコネクタにはタグ作成機能がなくCloudのghは未認証。Pages配信元はAPI非対応、Cloudブラウザでは未ログインのため設定ページ404。条件不明のままタグを作成・Releaseを公開しない。ユーザーのGitHub設定読取とタグを作れる許可済み手段が必要。タグ作成前には配信元・SHA・公開条件・既存workflowの影響を再確認する。
- main・既存開発・本番DB・Pages・契約変更なし。追加費用なし。元PCと起動補助はBLOCKED、GOAL 04保留。アプリ依存試験と実装は元PC照合待ち。

## 最新：クラウド完結の代替起動方式と安全確認（2026-12-16 JST）

- [代替起動方式調査](reports/goal03_1/cloud_launch_alternative.md)保存。GitHub接続は `yasukawa238`、push権限あり、public・default main。main/developは前回SHAから変更なし。既存試験専用branch 4e91ee0を保全。
- Actions全39件：旧回帰18件がdevelop/phase1、Pages配信21件がmain。最新[Pages配信](https://github.com/yasukawa238/mergenavi-web/actions/runs/38877240771)はmain SHA 984eab0、build/deploy/report成功。現在の設定は直接取得できず未確認。候補新規実行ref不存在確認済み。
- 専用実行branchをA（既存タグ専用コード）から作成後、承認済み差分のBへ1回だけfast-forward（force=false、事前SHA照合）する案を推奨。exact ref/before/after/actor/public/非create・delete・force/初回/標準runner等のガード論理モデル16/16期待通り。実workflow/実イベントとは区別する。
- 方式変更の正式承認と現在のPages配信元確認が残る。起動前条件が充足しない限り新規ref更新・実行なし。Cloud connectorのref更新による起動実績は今回未検証、発火しなければ停止。今回は管理文書3件のみ、費用なし、PF01〜06未実行、既存53件は再実行なし。

## GOAL 03.1-R 専用ブランチ実行（2026-12-16 JST）

利用者承認を docs/DECISIONS.md に記録。Pages は提示画像で main / (root)。専用ブランチ ci/ephemeral-supabase-run-20261216-01〜05 を各1回更新。GitHub Actions 起動成功。各候補のPython起動条件模擬試験は22/22。実PFとは別集計。

- [試行1](https://github.com/yasukawa238/mergenavi-web/actions/runs/49697279093) `56e57c66afa5ac65774a234f31986f393a9cc8e4`
- [試行2](https://github.com/yasukawa238/mergenavi-web/actions/runs/49697470715) `49951897f634bced667354789045b876ca21b56a`
- [試行3](https://github.com/yasukawa238/mergenavi-web/actions/runs/49697632030) `c1a52aff87bed47334ecd78c0c59d79df86b23d4`
- [試行4](https://github.com/yasukawa238/mergenavi-web/actions/runs/49697861968) `4497d4064cdc56a14d606daf7d57f8d1bc7af3ec`
- [試行5](https://github.com/yasukawa238/mergenavi-web/actions/runs/49698156712) `b6281597c17f3a53227d0e000900735827c23fcf`

試行1〜4はPF01 FAIL、PF02〜05 NOT_RUN、PF06 FAIL。5イメージ取得後に停止。2で隔離デーモン起動失敗を特定、3でtimeout、4でcgroup/mountを記録。5は一時マウント範囲を限定しcgroupfsを指定。試験期待値と通信遮断条件は維持。

試行5もPF01・06 FAIL、PF02〜05 NOT_RUN。CGROUP_V2 True、devices cgroup、mount、デーモン起動失敗を検出。根因未確定。Supabase startには未到達。通常の破棄確認が成立せず、残存有無は不明。5回上限でBLOCKED。再試行せず、次案は既設Dockerを使い試験コンテナだけを外部接続不可のネットワークに限定する構成の設計・同等性確認。実行前に方式と試行再開を要承認。
main・develop/phase1・専用基点のSHA一致。アプリ変更なし、必須53件再実行なし。本番・元PC・AWS未操作。GOAL04保留。


## 標準Docker再試行（2026-12-16 JST）
- [06](https://github.com/yasukawa238/mergenavi-web/actions/runs/49699771794) `c6782ee457c132bf21cb2eccb599300dba9a747e` 標準Docker前提試験合格（PF集計外）
- [07](https://github.com/yasukawa238/mergenavi-web/actions/runs/49700182907) `962e0f25ad8b40c60a4b4cfe2990b8c88590c3da` DB初期化・破棄確認失敗
- [08](https://github.com/yasukawa238/mergenavi-web/actions/runs/49700381559) `1131eca9aa060aa96d867c1adf6035bdb0a6b4b6` DB初期化・一時領域削除失敗
- [09](https://github.com/yasukawa238/mergenavi-web/actions/runs/49700561880) `b7e45122a06610bd86b4a8137393aa2eb847ec4b` Realtime未確認、破棄成功
- [10](https://github.com/yasukawa238/mergenavi-web/actions/runs/49700892649) `0a6d77c82d762f6e6e1e1ae959e5f9379601534a` Realtime初期化失敗、破棄成功
- [11](https://github.com/yasukawa238/mergenavi-web/actions/runs/49701121985) `5687976179cc11035dc89b3ec002b1eec9d6fc30` PF01〜04・06自動合格、PF05外部監査完了。意図的停止は単体のみ
- [12](https://github.com/yasukawa238/mergenavi-web/actions/runs/49701350621) `c2f4aaa74f3a131368a8462abb6f8dbe4c3ab309` 5サービス意図的停止と再構築を追加

最終12を単独で評価。公開標準ubuntu-24.04、contents read、キャッシュ・artifactなし。各候補の起動模擬22件合格。
- PF01 PASS。固定CLIアーカイブ照合、版確認、5イメージのdigestとIDを記録。CLI startの検証は含まない。
- PF02 PASS。network noneの名前空間でloのみ。IPv4/6の合成宛先、DNS・HTTP・WS・DB用ポートの経路拒否とパケット監視、ループバック正系。ホストの管理通信は対象外。
- PF03 PASS。標準DockerでDB、Auth、REST、Realtime、Kongを同一隔離ネットワークに直接起動。ヘルス確認。
- PF04 PASS。合成2ユーザー、所有者1件・非所有者と匿名0件、private broadcast自己受信。端末間の保証なし。
- PF05 スクリプトNOT_RUN、外部監査PASS。試験出力の許可形式外0行、公開ログの鍵・接続文字列パターン検出0、GitHub tokenはマスク、artifact 0。監査待ち終了コード1のためActionsはfailureのまま。自動ゲート合格とは扱わない。
- PF06 PASS。稼働5サービスの計画例外後に専用コンテナ・ボリューム消滅、待受なしを確認。再構築後の正常終了では隔離用コンテナと一時領域も削除。VM強制終了は未検証。

main・develop/phase1・旧試験基点のSHA維持。本番・元PC・AWS未操作、追加有料資源なし。アプリ変更なし、既存53件再実行なし。元PC照合とCloud起動補助はBLOCKED、GOAL04保留。


## 本体再監査（2026-12-16 JST）
develop/phase1 0a76978、main 984eab0。既存証跡の実装 ac990a0839cc23b7d9950252572cf11d3ac3d625 と試験基準 2e2b0997ac8580049fb9efa6f85a246d143288f9 はGitHub照会でともに422。原本消失を意味しない。追加44件・SQL1件は再判定せず。
開発版app.jsでセッション別Realtime、drive_logs・course_presetsの読書き、watchPositionを確認。PF04は合成テーブルと自己受信であり、R07の所属管理・端末間配送や実際の保存権限には転用不可。
先行候補（未実行）：
- 独立した合成A/Bが同一セッションで送信ID付きデータを双方向に1回受信。自己受信は除外。
- 非所属Cへの配信なし。同時に正規Bの受信成功を必須にして通信断と区別。
- B切断中の送信と復帰後の新規送信を区別し、過去Runのデータを新規扱いしない。再接続だけでは開始承認を復元しない点はアプリ結合時に別検証。
本体・RTM変更なし。静的監査のみ。旧53件再実行なし。

## 合成端末通信（2026-12-16 JST）
[実行13](https://github.com/yasukawa238/mergenavi-web/actions/runs/49713221427) 対象 19494a41785d6c7f35e6cad9c060270227d7ccf4。起動条件22/22。個別の合成Authを持つ独立WebSocket 2本でJOIN、非所属Cの権限拒否DENIED、双方向DUPLEX、B正常切断中のA送信ACKと旧Bに追加受信なしOFFLINE、新規B接続REJOIN、新規ID双方向・旧ID再配送なしFRESHを確認。有限観測、最終送受信後650ms。アプリの古いRun排除機能や長期配送保証は対象外。
PF01〜04・06 PASS、PF05は自動NOT_RUN、外部確認PASS（試験出力の許可形式外0、鍵等の検出0、artifact 0）。監査待ち終了コード1でActionsはfailure。実機・突然の通信断・自動再接続・再承認は未検証。アプリ、既存回帰53件、RTMは変更・再判定なし。main・develop/phase1・旧試験基点のSHA維持。追加有料リソースなし。

## 2026-12-16 JST 異常切断と復旧
[試行14](https://github.com/yasukawa238/mergenavi-web/actions/runs/49725451301) 271c1e5c4b49cbb467097d9649662132899f88c2。旧6項目と追加5項目通過。FAULTS 合成遅延、無受信、欠番、重複、時刻逆転、旧Run。ABRUPT ループバック中継を破棄し非正常切断、模擬出力と予約を消去。LATCH 再参加・旧Run・新規受信・承認単独で再開なし。RECOVER 新鮮な入力、手動リセット、再承認、次の受信で出力復帰。REORDER 欠番後に遅着しても停止保持。500msは試験値。作業環境で0〜1000msの1001条件を追加照合。起動条件22件合格。
PF01〜04、06 PASS。PF05自動NOT_RUN、外部監査PASS（出力形式逸脱0、対象鍵パターン検出0、artifact 0）。Actionsは監査待ちexit 1。既存3ブランチのSHA維持。アプリ、物理通知、実電波断、自動再接続、運用閾値は未検証。既存53件再実行・RTM変更なし。

## 2026-12-16 JST 正本移行の計画策定
[移行案](reports/goal03_1/cloud_source_plan.md)を作成。利用者の①は計画策定。切替・本体実装は未承認。元PCの2 SHAは取得不可。基点0a76978、公開main 984eab0。新規候補 develop/cloud-integration は未作成。原本照合前の先行範囲と公開リポジトリへの保存可否を決定後に着手。管理文書のみ、試験再実行なし。

## 2026-12-16 JST クラウド正本切替と最初の本体統合
承認記録10772a5。main 984eab0、develop/phase1 0a76978 は維持。元PC未照合を継続。Git直接取得時の証明書エラーに対し検証を無効化せずGitHub Actionsのクリーン取得と通信隔離を使用。
- [基点](https://github.com/yasukawa238/mergenavi-web/actions/runs/49746966343) 0a76978 必須53/53。
- [統合後](https://github.com/yasukawa238/mergenavi-web/actions/runs/49747415587) 2dd092d104841ac89ac7739a2527cc07e93f2f16 必須53/53、FAIL 0、NOT_RUN 1、BLOCKED 5。追加receiver.cjsは幅1280/390各35アサーション。作業ブランチの2ファイル差分を確認し正本に早送り反映、先端再取得一致。回帰用ワークフローは専用ciブランチのみ。
- app.jsの通常受信はmain/mergeのみに限定。新しい監視処理はapp.fixture.invalidかつ明示フラグの隔離試験限定。既存quality.mjsを利用。調整側指示、切断時WAIT・ETA消去・予約取消、再承認、旧Run・重複・無受信・欠番・遅着を検証。モニター入力の時計・投影・ETAは合成値。実端末・物理通知・本番・アプリとSupabaseの実結合は未検証。旧追加44件・SQL1件の合格流用なし。GOAL04保留。

## 2026-12-16 JST 合成GPS結合
正本 develop/cloud-integration 6997b410dd3124b7d2e4bcb250115bb24ae1d1f7。app.js、tests/goal01/browser.cjs、receiver.cjsの3件。旧main・develop/phase1維持。
[初回](https://github.com/yasukawa238/mergenavi-web/actions/runs/49752088810)は照合用SHA更新漏れで試験前停止。[再実行](https://github.com/yasukawa238/mergenavi-web/actions/runs/49752237802) は同一候補で必須53/53 PASS、FAIL 0、NOT_RUN 1、BLOCKED 5。幅1280/390各69アサーション（既存35含む）。ネットワーク隔離、模擬GPS、指定経路、信号別時刻。受信ETA 999を無視しWGS84・ENUで投影。10m/sで残100/150mから10/15秒、調整車切替で+5/-5秒、移動後9.5秒。逆向き、停止、精度低下、欠損、遅延、逸脱、鮮度切れでWAITと数値非表示を確認。
試験専用入口のA方式。実GPS、地図編集からの自動取込、速度セクターB/C結合、合流点通過後の運用、距離精度認定、実機は今回の合格対象外。元PC照合とGOAL04保留。

## 2026-12-17 JST プロファイルとETA
正本 30fec591df2681e93578d9460ed01cf6bdd14fdc。[隔離実行](https://github.com/yasukawa238/mergenavi-web/actions/runs/50027062387) 必須53/53、FAIL 0、NOT_RUN 1、BLOCKED 5。1280/390各130アサーション（前回69含む）。app.js と tests/goal01/receiver.cjs のみ。main・従来開発SHA維持。
合成設定で本線10秒、合流残150m・実測10m/s・計画20m/s。A 15秒、B 7.5秒、C 10秒でGAP・指示反転とKEEP確認。減速・停止3秒・加速・上限の例はB/Cとも23秒。未確定停止・実測0・C加速限界超過はWAIT、不成立の上限は設定拒否。折り畳み比較は隔離入口限定。設定は経路ごとの入力で一般向け設定UIと未接続。実機、実車、実運用承認、元PC照合は別管理。

## 2026-12-18 JST セクター設定
正本 5f0bc0c2ff739cba2fc8cf2c3c4ab33f87455e90。merge/index.html、screen.css、workspace.mjs、tests/goal03/sector-form.cjs。車両別の仮登録・検証・適用、地図選択、グラフ目盛、既存方式選択・比較を使用。数値欄km/h、内部m/s、初速36km/h、加減速上限2m/s²は既存の合成条件。
[初回](https://github.com/yasukawa238/mergenavi-web/actions/runs/50104486871) スマホ詳細の展開漏れ。手順を修正し[再試験](https://github.com/yasukawa238/mergenavi-web/actions/runs/50104837790)は必須53/53 PASS、未実施1・BLOCKED 5。既存画面検証各130、フォーム2/2。模式経路タップ、変更・削除、減速停止再加速、不成立拒否、グラフ変化、車両切替、B選択、比較表示、ロック確認。実タイルでの区間選択、iPhone実機、本番入口への設定引渡しは未検証。main・旧開発は変更なし。

## 2026-12-18 JST 発車通知
正本 64fce7ce8b1372a8ce72946f12fad5f8397b737d。[隔離試験](https://github.com/yasukawa238/mergenavi-web/actions/runs/50111247877) 必須53/53 PASS、NOT_RUN 1、BLOCKED 5。既存画面各130項目、セクター2件、発車追加6件全合格。
待機側の発車後の固定加速を速度計画と同じ初区間補間と後続計画に変更。予約時の相手ETA、発車後所要時間、予定時刻を操作画面に表示、予約・取消を記録。通知全OFFで承認不可、期限超過でABORT、切断時の取消を確認。途中停止1秒ありの合成例は所要13.25秒、予定T+2.75秒、実績GAP偏差の絶対値0.21秒未満（試験限定）。200ms合成時計、待機位置は基準点40m手前、予約時点の予測。実車・実端末物理出力・連続再予約・本番は未検証。main・旧開発SHA維持。

## 2026-12-18 JST 視認性改善
利用者確認済みの黄色表示を正本 c800e830fca38c8e72bf4f6e735c4e7a78895cb1 に反映。承認履歴0a005a5。[隔離試験](https://github.com/yasukawa238/mergenavi-web/actions/runs/50121182511) 必須53/53、FAIL 0、NOT_RUN 1、BLOCKED 5。受信画面各130項目、区間編集2/2、発車9/9。幅1280・390で開始待ち、秒数減少、端末別表示、通知済み、完了時非表示を確認。中断時消去も確認。10秒は確認例。実機未検証。main・旧開発SHA維持。

## 2026-12-18 JST 141件再監査
[分類別集計と個別の再判定案](reports/goal03_1/audit_141_c800e83.md)。正本c800e83。実装済み48（合成含む）、部分63、未実装27、未確認3の案。必須53件との直接対応70/141。正式RTM変更、試験再実行なし。
