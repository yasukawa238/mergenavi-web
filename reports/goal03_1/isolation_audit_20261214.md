# 開発環境の分離判定　2026-12-14

対象はローカル e69c97f6852c4a0c10ffb5056ed2a23351de31c1。REQ-003-03、REQ-014-03、REQ-014-15と開発規則に照らして監査。プロジェクトの管理情報、料金、分離ブランチ、DBの権限メタデータだけを読み取り、アプリの接続方式と照合した。データ行の取得、権限変更、停止、課金操作なし。個別の設定、識別子とセキュリティ所見は非公開。

|候補|判定|
|---|---|
|同一プロジェクトの論理分割|認証と接続先の独立を満たさない。|
|新規無料プロジェクト|現状は無料枠を確保できない。所有者・管理者の組織横断制限あり。|
|分離ブランチ|標準Microで毎時0.01344米ドルから。費用ゼロを満たさない。|
|独立したローカルSupabase|本番に接続せず分離可能。実行環境の無償利用条件と端末間のHTTPS経路は事前確認が必要。構築は未実施。|

今回のオフライン必須回帰53/53合格。必須外はNOT_RUN 1、BLOCKED 5。前回の[試験別記録](handoff_2e2b099.md)と判定が一致。実Supabaseや実端末間の動作保証には含めない。

[無料枠](https://supabase.com/docs/guides/platform/billing-on-supabase) ／ [料金](https://supabase.com/docs/guides/platform/manage-your-usage/branching) ／ [ローカル環境](https://supabase.com/docs/guides/local-development/docker-and-native-runtimes)
