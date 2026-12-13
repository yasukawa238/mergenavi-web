# PC／スマホ操作確認

通常の合成モードはリポジトリまたは展開したZIP直下で `python3 tools/merge_preview.py` を実行し、同じ端末の `http://127.0.0.1:8765/` を開く。Windowsは [BAT操作とZIP手順](zip_fix.md) を参照。終了は Ctrl+C。外部公開や実車使用は対象外。

地図ページのみを確認する場合は `python3 tools/merge_preview.py --gsi-map` で起動し、同端末の `/map` を開く。この起動方法では外部タイルは無効。地図モードの隔離試験は `node --test --test-name-pattern='T0[12]' tests/goal03/preview.test.cjs`。T01でPCとスマホ相当の地図・写真、ズーム／移動／タップ、経路編集とセクターを確認した。画像は模擬タイルのため地図背景は空白。T02でタイル障害・不正配信先・切断から中断、ログ出力を確認した。

[PCの証跡](screens/T01-map-pc.png) · [スマホ幅の証跡](screens/T01-map-mobile.png)

公式の条件と環境が確認された後にのみ `python3 tools/merge_preview.py --gsi-map --gsi-tile-access-confirmed` で起動し、同端末の `/map` を開いて外部タイルを有効にする。今回は実タイルを使った確認は保留。
