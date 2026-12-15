# GOAL 03.1-R 開発状況

更新日時　2026-12-15T16:33:35Z

## 現在のGOALと進捗

[Cloud First正式承認](docs/DECISIONS.md)。既存Cloudの開発コピーをCodex Cloudで分離し、[合成版の起動・回帰手順](CURRENT_TASK.md)を確認。元PCの移行は未完了。GOAL 04は保留。

- Cloud開発コピーのHEADとGitHub develop/phase1 は `0a7697807795c4042b2e9848ae9fbafc0035ab77`。追跡ファイル変更・未プッシュコミットなし。
- docs/shared-status 更新前は `023c5132c1b07224d06d9c1f0d29ce882c8b9cc6`。[共有履歴](https://github.com/yasukawa238/mergenavi-web/commits/docs/shared-status)参照。
- 共有変更は STATUS.md のみ。Cloud限定の起動・確認補助と生成結果はGitHubに送信しない。main、Pages、DB、契約、公開範囲は変更なし。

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
- **次工程**　PC・スマホ別の表示と操作は未確認。
- **BLOCKED（元PC）**　元のブランチ・HEAD、未コミット・未プッシュの有無、保全状態、最新承認と管理文書の差分は未確認。原本には触れず、照合完了まで重複実装を止める。
- **別途承認待ち**　未共有成果・起動補助のPublic保存、後続の詳細実装、一時Supabase試験の準備・実行、実接続、外部公開、追加費用・新規契約。独立無料枠と既存セキュリティ所見の解消は未確認。

## 既存試験と証跡

| 対象ローカルSHA | 既存記録の結果 |
|---|---|
| `2e2b0997ac8580049fb9efa6f85a246d143288f9` | [試験別記録](https://github.com/yasukawa238/mergenavi-web/blob/13373051fba89d31b5e55471461ac50a5af9f472/reports/goal03_1/handoff_2e2b099.md) 全59件中、必須53件合格、FAIL 0、NOT_RUN 1、BLOCKED 5。 |
| `e69c97f6852c4a0c10ffb5056ed2a23351de31c1` | [分離判定記録](https://github.com/yasukawa238/mergenavi-web/blob/13373051fba89d31b5e55471461ac50a5af9f472/reports/goal03_1/isolation_audit_20261214.md) オフライン必須53/53合格、NOT_RUN 1、BLOCKED 5。 |

いずれも記載SHAに限定。現在の開発版、実Supabase、実端末間の合格判定には使わない。必須ゲート・安全条件・利用枠最適化は [AGENTS.md](AGENTS.md) に従う。
