# GOAL 01–03 regression

GOAL 01–03 gate PASS | Required PASS 53/53 | PASS 53 | FAIL 0 | NOT_RUN 1 | BLOCKED 5

2026-12-13T11:50:26.653685+00:00 | a3043ce2c4f1edd5b2cdbe8fd74e264f1c722747 | v24.22.3 | Chromium 156.0.8078.79 built on Debian GNU/Linux 13 (trixie) | Linux x86_64

RTM links 72/141. Requirement verification remains {'NOT_RUN': 131, 'BLOCKED': 9, 'PASS': 1}. Feature-reference, offline fixture and physical observations are separate.

| Case | Suite | Required | Status | Evidence | RTM |
|---|---|---|---|---|---|
| B01 | unit | True | PASS | unit.tap | REQ-013-06 |
| B02 | unit | True | PASS | unit.tap | REQ-007-01 REQ-011-09 |
| B03 | unit | True | PASS | unit.tap | REQ-007-01 |
| B04 | unit | True | PASS | unit.tap | REQ-007-04 REQ-008-03 REQ-008-04 REQ-008-08 |
| B05 | unit | True | PASS | unit.tap | REQ-011-04 |
| F01 | feature-reference | True | PASS | unit.tap | REQ-006-02 REQ-007-01 |
| F02 | feature-reference | True | PASS | unit.tap | REQ-007-01 |
| F03 | feature-reference | True | PASS | unit.tap | REQ-008-01 |
| I01 | integration | True | PASS | browser.tap | REQ-014-03 |
| I02 | integration | True | PASS | browser.tap | REQ-003-03 REQ-003-06 |
| I03 | integration | True | PASS | browser.tap | REQ-005-01 REQ-012-02 REQ-012-03 REQ-012-04 |
| U01 | ui | True | PASS | browser.tap; screens/U01.png | REQ-003-05 REQ-005-07 REQ-011-02 REQ-011-04 REQ-011-10 |
| U02 | ui | True | PASS | browser.tap; screens/U02.png | REQ-005-01 REQ-005-05 REQ-011-09 |
| U03 | ui | True | PASS | browser.tap | REQ-011-09 |
| U04 | ui | True | PASS | browser.tap; screens/U04.png | REQ-005-01 REQ-005-03 REQ-005-04 |
| X01 | external | False | BLOCKED | Approved isolated project, funding and permissions have not been verified | REQ-003-03 REQ-014-03 |
| X02 | hardware | False | BLOCKED | Devices and field approval unavailable | REQ-010-10 REQ-010-11 REQ-011-10 |
| X03 | external | False | NOT_RUN | Hosted runner limits and billing unverified; remote CI was not dispatched | REQ-013-06 |
| D01 | goal02-unit | True | PASS | goal02-unit.tap | REQ-004-02 REQ-004-06 REQ-007-10 |
| D02 | goal02-unit | True | PASS | goal02-unit.tap | REQ-005-04 REQ-007-07 |
| D03 | goal02-unit | True | PASS | goal02-unit.tap | REQ-007-07 |
| D04 | goal02-unit | True | PASS | goal02-unit.tap | REQ-005-03 REQ-005-04 REQ-005-06 |
| D05 | goal02-unit | True | PASS | goal02-unit.tap | REQ-005-01 REQ-005-02 |
| D06 | goal02-unit | True | PASS | goal02-unit.tap | REQ-006-03 REQ-006-04 REQ-006-05 REQ-006-07 REQ-013-03 |
| D07 | goal02-unit | True | PASS | goal02-unit.tap | REQ-006-05 REQ-006-06 |
| D08 | goal02-unit | True | PASS | goal02-unit.tap | REQ-007-01 REQ-007-02 REQ-007-03 REQ-007-04 REQ-007-09 REQ-013-03 |
| D09 | goal02-unit | True | PASS | goal02-unit.tap | REQ-006-03 REQ-007-05 REQ-007-06 |
| D10 | goal02-unit | True | PASS | goal02-unit.tap | REQ-007-10 REQ-010-04 |
| D11 | goal02-unit | True | PASS | goal02-unit.tap | REQ-004-04 REQ-010-05 REQ-010-06 |
| D12 | goal02-unit | True | PASS | goal02-unit.tap | REQ-003-06 REQ-007-08 REQ-010-01 REQ-010-02 |
| D13 | goal02-unit | True | PASS | goal02-unit.tap | REQ-006-01 REQ-007-07 REQ-010-05 REQ-014-07 |
| D14 | goal02-browser | True | PASS | goal02-browser.tap | REQ-005-01 REQ-005-02 REQ-014-03 |
| M01 | goal03-unit | True | PASS | goal03-unit.tap | REQ-005-04 REQ-013-03 |
| M02 | goal03-unit | True | PASS | goal03-unit.tap | REQ-007-07 |
| M03 | goal03-unit | True | PASS | goal03-unit.tap | REQ-008-02 REQ-008-03 REQ-008-04 REQ-008-05 |
| M04 | goal03-unit | True | PASS | goal03-unit.tap | REQ-007-01 REQ-007-04 REQ-008-01 |
| M05 | goal03-unit | True | PASS | goal03-unit.tap | REQ-007-06 REQ-008-10 |
| M06 | goal03-unit | True | PASS | goal03-unit.tap | REQ-005-08 REQ-008-06 REQ-008-09 REQ-010-05 REQ-010-06 |
| M07 | goal03-browser | True | PASS | goal03-browser.tap; screens/M07-complete.png; screens/M07-desktop.png | REQ-003-05 REQ-008-10 REQ-014-03 |
| M08 | goal03-browser | True | PASS | goal03-browser.tap; screens/M08-abort.png; screens/M08-mobile.png | REQ-003-05 REQ-008-01 REQ-008-09 REQ-010-05 |
| M09 | goal03-unit | True | PASS | goal03-unit.tap | REQ-008-07 REQ-010-05 REQ-010-10 |
| M10 | goal03-unit | True | PASS | goal03-unit.tap | REQ-008-10 REQ-012-01 REQ-012-06 REQ-012-10 |
| M11 | goal03-browser | True | PASS | goal03-browser.tap | REQ-006-01 REQ-007-09 REQ-008-03 REQ-008-08 REQ-014-07 |
| M12 | goal03-browser | True | PASS | goal03-browser.tap | REQ-007-07 REQ-010-04 REQ-010-05 REQ-010-06 REQ-010-07 REQ-011-13 |
| M13 | goal03-browser | True | PASS | goal03-browser.tap; screens/M13-editor.png | REQ-005-01 REQ-005-02 REQ-005-03 REQ-005-06 REQ-006-07 REQ-011-06 REQ-011-07 REQ-011-08 |
| M14 | goal03-browser | True | PASS | goal03-browser.tap | REQ-008-09 REQ-008-10 REQ-011-05 REQ-012-01 REQ-012-06 |
| M15 | goal03-browser | True | PASS | goal03-browser.tap | REQ-008-01 REQ-008-07 REQ-010-10 |
| M16 | goal03-browser | True | PASS | goal03-browser.tap; screens/M16-mobile-abort.png; screens/M16-mobile-driving.png; screens/M16-mobile-wait.png; screens/M16-pc-monitor.png | REQ-003-05 REQ-008-08 REQ-011-02 REQ-011-12 REQ-011-13 |
| M17 | goal03-browser | True | PASS | goal03-browser.tap; screens/M17-mobile-gap.png | REQ-008-08 REQ-011-02 |
| M18 | goal03-browser | True | PASS | goal03-browser.tap; screens/M18-mobile-green-band.png | REQ-008-08 REQ-011-02 |
| T01 | goal03-browser | True | PASS | goal03-browser.tap; screens/T01-map-mobile.png; screens/T01-map-pc.png | REQ-005-01 REQ-005-07 REQ-011-12 |
| T02 | goal03-browser | True | PASS | goal03-browser.tap | REQ-005-07 REQ-011-13 REQ-014-03 |
| Z01 | goal03-zip | True | PASS | goal03-zip.tap | REQ-015-08 |
| Z02 | goal03-zip | True | PASS | goal03-zip.tap | REQ-015-08 |
| Z03 | goal03-zip | True | PASS | goal03-zip.tap | REQ-014-08 REQ-015-08 |
| Z04 | goal03-zip | True | PASS | goal03-zip.tap | REQ-013-06 REQ-014-08 |
| X04 | external | False | BLOCKED | Windows runtime not available | REQ-015-08 |
| X05 | external | False | BLOCKED | Official terms page and live tiles denied by cloud proxy | REQ-005-07 |
| X06 | external | False | BLOCKED | Target OS/device browsers unavailable | REQ-013-07 |
