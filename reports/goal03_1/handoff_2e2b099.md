# GOAL 03.1-R 試験証跡（2026-12-14）

このブランチは証跡専用。対象の実装はローカルに保全しており、このブランチには含めていない。

## 今回の必須回帰

2026-12-13T19:39:19.381014+00:00 | 2e2b0997ac8580049fb9efa6f85a246d143288f9 | v24.22.3 | Chrome 159.0.8154.58 | Windows AMD64

必須53/53合格。全59件中 PASS 53、FAIL 0、NOT_RUN 1、BLOCKED 5。前回と全ケースの判定が一致した。外部・実機項目は自動集計上の区分を保持した。個別の実機観察とは別集計。

| ID | 試験群 | 必須 | 判定 | 要求ID |
|---|---|---|---|---|
| B01 | unit | True | PASS | REQ-013-06 |
| B02 | unit | True | PASS | REQ-007-01 REQ-011-09 |
| B03 | unit | True | PASS | REQ-007-01 |
| B04 | unit | True | PASS | REQ-007-04 REQ-008-03 REQ-008-04 REQ-008-08 |
| B05 | unit | True | PASS | REQ-011-04 |
| F01 | feature-reference | True | PASS | REQ-006-02 REQ-007-01 |
| F02 | feature-reference | True | PASS | REQ-007-01 |
| F03 | feature-reference | True | PASS | REQ-008-01 |
| I01 | integration | True | PASS | REQ-014-03 |
| I02 | integration | True | PASS | REQ-003-03 REQ-003-06 |
| I03 | integration | True | PASS | REQ-005-01 REQ-012-02 REQ-012-03 REQ-012-04 |
| U01 | ui | True | PASS | REQ-003-05 REQ-005-07 REQ-011-02 REQ-011-04 REQ-011-10 |
| U02 | ui | True | PASS | REQ-005-01 REQ-005-05 REQ-011-09 |
| U03 | ui | True | PASS | REQ-011-09 |
| U04 | ui | True | PASS | REQ-005-01 REQ-005-03 REQ-005-04 |
| X01 | external | False | BLOCKED | REQ-003-03 REQ-014-03 |
| X02 | hardware | False | BLOCKED | REQ-010-10 REQ-010-11 REQ-011-10 |
| X03 | external | False | NOT_RUN | REQ-013-06 |
| D01 | goal02-unit | True | PASS | REQ-004-02 REQ-004-06 REQ-007-10 |
| D02 | goal02-unit | True | PASS | REQ-005-04 REQ-007-07 |
| D03 | goal02-unit | True | PASS | REQ-007-07 |
| D04 | goal02-unit | True | PASS | REQ-005-03 REQ-005-04 REQ-005-06 |
| D05 | goal02-unit | True | PASS | REQ-005-01 REQ-005-02 |
| D06 | goal02-unit | True | PASS | REQ-006-03 REQ-006-04 REQ-006-05 REQ-006-07 REQ-013-03 |
| D07 | goal02-unit | True | PASS | REQ-006-05 REQ-006-06 |
| D08 | goal02-unit | True | PASS | REQ-007-01 REQ-007-02 REQ-007-03 REQ-007-04 REQ-007-09 REQ-013-03 |
| D09 | goal02-unit | True | PASS | REQ-006-03 REQ-007-05 REQ-007-06 |
| D10 | goal02-unit | True | PASS | REQ-007-10 REQ-010-04 |
| D11 | goal02-unit | True | PASS | REQ-004-04 REQ-010-05 REQ-010-06 |
| D12 | goal02-unit | True | PASS | REQ-003-06 REQ-007-08 REQ-010-01 REQ-010-02 |
| D13 | goal02-unit | True | PASS | REQ-006-01 REQ-007-07 REQ-010-05 REQ-014-07 |
| D14 | goal02-browser | True | PASS | REQ-005-01 REQ-005-02 REQ-014-03 |
| M01 | goal03-unit | True | PASS | REQ-005-04 REQ-013-03 |
| M02 | goal03-unit | True | PASS | REQ-007-07 |
| M03 | goal03-unit | True | PASS | REQ-008-02 REQ-008-03 REQ-008-04 REQ-008-05 |
| M04 | goal03-unit | True | PASS | REQ-007-01 REQ-007-04 REQ-008-01 |
| M05 | goal03-unit | True | PASS | REQ-007-06 REQ-008-10 |
| M06 | goal03-unit | True | PASS | REQ-005-08 REQ-008-06 REQ-008-09 REQ-010-05 REQ-010-06 |
| M07 | goal03-browser | True | PASS | REQ-003-05 REQ-008-10 REQ-014-03 |
| M08 | goal03-browser | True | PASS | REQ-003-05 REQ-008-01 REQ-008-09 REQ-010-05 |
| M09 | goal03-unit | True | PASS | REQ-008-07 REQ-010-05 REQ-010-10 |
| M10 | goal03-unit | True | PASS | REQ-008-10 REQ-012-01 REQ-012-06 REQ-012-10 |
| M11 | goal03-browser | True | PASS | REQ-006-01 REQ-007-09 REQ-008-03 REQ-008-08 REQ-014-07 |
| M12 | goal03-browser | True | PASS | REQ-007-07 REQ-010-04 REQ-010-05 REQ-010-06 REQ-010-07 REQ-011-13 |
| M13 | goal03-browser | True | PASS | REQ-005-01 REQ-005-02 REQ-005-03 REQ-005-06 REQ-006-07 REQ-011-06 REQ-011-07 REQ-011-08 |
| M14 | goal03-browser | True | PASS | REQ-008-09 REQ-008-10 REQ-011-05 REQ-012-01 REQ-012-06 |
| M15 | goal03-browser | True | PASS | REQ-008-01 REQ-008-07 REQ-010-10 |
| M16 | goal03-browser | True | PASS | REQ-003-05 REQ-008-08 REQ-011-02 REQ-011-12 REQ-011-13 |
| M17 | goal03-browser | True | PASS | REQ-008-08 REQ-011-02 |
| M18 | goal03-browser | True | PASS | REQ-008-08 REQ-011-02 |
| T01 | goal03-browser | True | PASS | REQ-005-01 REQ-005-07 REQ-011-12 |
| T02 | goal03-browser | True | PASS | REQ-005-07 REQ-011-13 REQ-014-03 |
| Z01 | goal03-zip | True | PASS | REQ-015-08 |
| Z02 | goal03-zip | True | PASS | REQ-015-08 |
| Z03 | goal03-zip | True | PASS | REQ-014-08 REQ-015-08 |
| Z04 | goal03-zip | True | PASS | REQ-013-06 REQ-014-08 |
| X04 | external | False | BLOCKED | REQ-015-08 |
| X05 | external | False | BLOCKED | REQ-005-07 |
| X06 | external | False | BLOCKED | REQ-013-07 |

## 既存証跡の再利用

実装 ac990a0839cc23b7d9950252572cf11d3ac3d625 から今回の試験基準までの差分は報告書のみ。以下は前回の隔離試験。追加44/44合格（親グループ3を除く）、別途ローカルSQL権限試験1/1合格。今回の再実行には含めていない。通信先と位置入力は模擬。

1. PASS — R06 preserve unrelated parameters and reject an empty session
2. PASS — Close rejects late events and removes channel even if untrack fails
3. PASS — R10/R11 read limits, role filter and save failure
4. PASS — R12 BOM, LF, columns, quotes, non-ASCII, zero and null
5. PASS — R05 release before acquisition, stale release and visible recovery
6. PASS — R05 unsupported and denied
7. PASS — R04 raw zero, missing values, duplicate subscription, clock reversal and late callbacks
8. PASS — ETA follows route length around bends, not straight-line range
9. PASS — Measured A, planned B, combined C and sector override
10. PASS — Stopped or missing signals retain only a valid distance
11. PASS — Invalid inputs clear values and latch until explicit restart
12. PASS — Age includes pre-receipt latency and uses monotonic time
13. PASS — Clock jump, duplicate, out of order and impossible position change
14. PASS — Overlapping route without unique station is rejected
15. PASS — reject non-fixture endpoint before client creation
16. PASS — legacy
17. PASS — wake
18. PASS — position
19. PASS — session
20. PASS — records
21. PASS — wake+position+session+records
22. PASS — legacy desktop
23. PASS — legacy touch
24. PASS — adapter desktop
25. PASS — adapter touch
26. PASS — Unconfigured and arbitrary Supabase refs cannot resolve a destination
27. PASS — Target and role signs, common time and diagnostic-only output
28. PASS — Role spoofing, run/source/session mismatch and changed geometry are rejected
29. PASS — Stale, future, duplicate and missing updates invalidate both sides
30. PASS — Stationary, missing speed and disconnect do not leave a usable GAP
31. PASS — pair-synthetic
32. PASS — pair-gps
33. PASS — live-route
34. PASS — live-route-mobile
35. PASS — live-map
36. PASS — live-position
37. PASS — local-pair
38. PASS — handoff
39. PASS — course
40. PASS — course-touch
41. PASS — pc
42. PASS — mobile
43. PASS — subpath
44. PASS — preview

実Supabase・実スマホ間の通信は未確認。正式要求の検証状況は RTM 141件中 PASS 1、NOT_RUN 131、BLOCKED 9 のまま。
