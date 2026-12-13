# ZIP-01〜04 起動修正と配布手順

起動時の版表示は、操作版のルートにある .git と Gitが返す同一リポジトリのトップレベルを確認してから、ローカルHEADを「(Git)」付きで表示する。Git未導入・エラー・時間切れ時は例外を吸収する。配布元が宣言した `release-version.json` に40桁のコミット値があればファイル名付きで表示する。これは配布元の申告値で、ZIP内容の独立検証にはならない。取得できなければ `SHA unknown`。親リポジトリは使用しない。

## Windowsで操作する

1. ZIPを展開する。Python 3.10以上が未導入の場合は手動で用意する。
2. 展開先の [start_merge_preview.bat](../../start_merge_preview.bat) をダブルクリックする。空白や日本語を含むパスを想定し、BAT自身の位置を作業ディレクトリとして引用符付きで使用する。
3. コンソールに起動URLが出たら、同じ端末のブラウザで `http://127.0.0.1:8765/` を開く。終了はコンソールで Ctrl+C。ポート使用中などの失敗はエラーを表示する。
4. BATはPythonの有無を検出する。自動インストール、管理者権限の要求、ファイアウォール変更は行わない。Windowsのcmd.exeでの実行は未確認。

## 開発側で配布候補ZIPを作る

承認済みのコミットをチェックアウトして以下を実行する。成果物の公開・第三者への提供は別途承認。既存アプリや本番の接続設定を候補ZIPに含めない。

```sh
git archive --format=zip --output=/tmp/mergenavi-preview.zip HEAD merge common tools/merge_preview.py start_merge_preview.bat
python3 - <<'PY'
import json
import subprocess
from zipfile import ZipFile

sha = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
with ZipFile("/tmp/mergenavi-preview.zip", "a") as archive:
    archive.writestr("release-version.json", json.dumps({"commit": sha}))
PY
```

対象外ディレクトリに展開し、ループバック起動、版表示、停止を確認する。Gitのない環境では起動時に版情報を取得するためのGitは不要。既存47件の開発用回帰にはGit履歴が必要。[試験結果](b_test_results.md)
