# WGS84距離・局所ENU候補精度の検証

独立実装の PROJ WGS84 逆解析・topocentric を用い、短距離、長距離、曲線、交差、日付変更線の5合成経路と、40 m station・約10 m横ずれの合成例を検証した。[基準値](reference_distances.json) · [生成手順](reference_distances.py) · [実測TAP](merge-unit.tap)

- 長さの最大絶対差は約 `1.75×10⁻⁹ m`。最大差は約423.4 kmの経路で発生した。全5例で `max(0.01 m, 基準距離×0.001%)` に収まった。
- 独立投影例の station 誤差は約 `9.04×10⁻⁷ m`、逸脱距離の差は約 `3.91×10⁻¹⁴ m`。交差点で方位なしの投影は曖昧、逸脱は無効、照会位置を変えても経路長は不変だった。
- 候補精度は今回の座標例で成立した。実測精度、標高の影響、都市部の測位品質、全用途の投影精度は未評価。正式な許容誤差は利用者承認を待つ。

独立値の再生成は、一時ディレクトリに `pyproj==3.7.2` を導入して `PYTHONPATH=/tmp/mergenavi-proj python3 reports/goal03/reference_distances.py` を実行する。
