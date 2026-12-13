"""Execute the offline regression and report the declared case set, including missing results."""

import csv
from collections import Counter
from datetime import datetime, timezone
from html import escape
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
STATUSES = ("PASS", "FAIL", "NOT_RUN", "BLOCKED")
TAP_RESULT = re.compile(r"^(ok|not ok) \d+ - ([A-Z]\d{2})\b(.*)$")


def invoke(command):
    return subprocess.run(command, cwd=ROOT, stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT, text=True, check=False)


def run_group(out, name, path, cases, blocker=None):
    if blocker:
        return {case["id"]: ("BLOCKED", blocker) for case in cases}, False

    execution = invoke(["node", "--test", "--test-reporter=tap", str(path)])
    (out / f"{name}.tap").write_text(execution.stdout, encoding="utf-8")
    observations = {}
    malformed = False
    expected = {case["id"] for case in cases}
    for line in execution.stdout.splitlines():
        match = TAP_RESULT.match(line)
        if match:
            outcome, case_id, description = match.groups()
            if case_id not in expected or case_id in observations:
                malformed = True
                continue
            if re.search(r"# (?:SKIP|TODO)\b", description, re.I):
                observations[case_id] = ("NOT_RUN", f"Skipped or TODO in {name}.tap")
            else:
                observations[case_id] = ("PASS" if outcome == "ok" else "FAIL", f"{name}.tap")
    failures = execution.returncode != 0 or malformed or observations.keys() != expected
    for case in cases:
        observations.setdefault(case["id"], ("NOT_RUN", f"No case outcome in {name}.tap (exit {execution.returncode})"))
    return observations, failures


def table(rows, columns):
    cells = lambda row: "".join(f"<td>{escape(str(row[key]))}</td>" for key in columns)
    return ("<table><thead><tr>" + "".join(f"<th>{escape(key)}</th>" for key in columns)
            + "</tr></thead><tbody>" + "".join(f"<tr>{cells(row)}</tr>" for row in rows)
            + "</tbody></table>")


def write_report(out, cases, requirements, metadata, run_failed):
    counts = {status: sum(case["status"] == status for case in cases) for status in STATUSES}
    required = [case for case in cases if case["required"]]
    required_pass = sum(case["status"] == "PASS" for case in required)
    gate = "PASS" if required_pass == len(required) and not run_failed else "FAIL"
    summary = f"GOAL 01–03 gate {gate} | Required PASS {required_pass}/{len(required)} | " + " | ".join(
        f"{status} {counts[status]}" for status in STATUSES)
    linked = Counter(req for case in cases for req in case["requirements"])
    by_requirement = []
    for row in requirements:
        req = row["要求ID"]
        by_requirement.append({
            "id": req,
            "implementation": row["実装状態"],
            "verification": row["要求の検証状態"],
            "cases": [{"id": case["id"], "status": case["status"]} for case in cases if req in case["requirements"]],
        })
    requirement_counts = dict(Counter(row["verification"] for row in by_requirement))
    implementation_counts = dict(Counter(row["implementation"] for row in by_requirement))
    payload = {**metadata, "summary": summary, "gate": gate, "counts": counts,
               "required": {"pass": required_pass, "total": len(required)},
               "requirement_counts": requirement_counts, "implementation_counts": implementation_counts,
               "cases": cases, "requirements": by_requirement}
    (out / "results.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    case_columns = ("id", "suite", "required", "status", "input", "expected", "evidence", "requirements")
    display = [{**case, "requirements": " ".join(case["requirements"])} for case in cases]
    with (out / "results.csv").open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.DictWriter(handle, fieldnames=case_columns, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(display)
    with (out / "requirements.csv").open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.writer(handle)
        writer.writerow(["id", "implementation", "verification", "cases"])
        for row in by_requirement:
            writer.writerow([row["id"], row["implementation"], row["verification"],
                             " ".join(f"{case['id']}={case['status']}" for case in row["cases"])])

    context = " | ".join(str(value) for value in metadata.values())
    scope = (f"RTM links {len(linked)}/{len(requirements)}. "
             f"Requirement verification remains {requirement_counts}. "
             "Feature-reference, offline fixture and physical observations are separate.")
    md = ["# GOAL 01–03 regression", "", summary, "", context, "", scope, "",
          "| Case | Suite | Required | Status | Evidence | RTM |",
          "|---|---|---|---|---|---|"]
    for row in display:
        md.append("| " + " | ".join(str(row[key]).replace("|", r"\|").replace("\n", " ")
                                    for key in ("id", "suite", "required", "status", "evidence", "requirements")) + " |")
    (out / "results.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    (out / "results.html").write_text(
        '<!doctype html><html lang="en"><meta charset="utf-8"><title>GOAL 01–03 regression</title>'
        '<style>body{font:1rem system-ui;margin:2rem}table{border-collapse:collapse}'
        'td,th{padding:.4rem;border:1px solid #999;text-align:left}</style>'
        f"<h1>GOAL 01–03 regression</h1><p>{escape(summary)}</p><p>{escape(context)}</p>"
        f"<p>{escape(scope)}</p>{table(display, case_columns)}</html>\n", encoding="utf-8")
    print(summary)
    print(out)
    return gate


def main():
    out = HERE / "results"
    out.mkdir(exist_ok=True)
    for name in ("unit.tap", "browser.tap", "goal02-unit.tap", "goal02-browser.tap", "goal03-unit.tap", "goal03-browser.tap", "goal03-zip.tap", "results.json", "results.csv", "requirements.csv", "results.md", "results.html"):
        (out / name).unlink(missing_ok=True)
    shutil.rmtree(out / "screens", ignore_errors=True)
    cases = json.loads((HERE / "cases.json").read_text(encoding="utf-8"))
    goal02 = HERE.parent / "goal02"
    cases.extend(json.loads((goal02 / "cases.json").read_text(encoding="utf-8")))
    goal03 = HERE.parent / "goal03"
    cases.extend(json.loads((goal03 / "cases.json").read_text(encoding="utf-8")))
    with (ROOT / "docs/RTM.csv").open(newline="", encoding="utf-8-sig") as handle:
        requirements = list(csv.DictReader(handle))
    ids = {row["要求ID"] for row in requirements}
    spec_ids = set(re.findall(r"\*\*(REQ-\d{3}-\d{2})\*\*", (ROOT / "docs/REQUIREMENTS.md").read_text(encoding="utf-8")))
    if len(ids) != len(requirements) or len(ids) != 141 or ids != spec_ids:
        raise ValueError("RTM IDs do not match the 141 approved IDs")
    if (len({case["id"] for case in cases}) != len(cases) or
            any(not set(case["requirements"]) <= ids for case in cases) or
            any(row["要求の検証状態"] not in STATUSES for row in requirements)):
        raise ValueError("Invalid regression catalogue or RTM status")

    chromium = os.environ.get("CHROMIUM_PATH") or "/usr/bin/chromium"
    node = shutil.which("node")
    browser_ready = bool(node and shutil.which(chromium) and (HERE / "node_modules/playwright").is_dir()
                         and (HERE / "node_modules/leaflet").is_dir())
    units = [case for case in cases if case["suite"] in ("unit", "feature-reference")]
    browser_cases = [case for case in cases if case["suite"] in ("integration", "ui")]
    missing_commits = any(invoke(["git", "cat-file", "-e", ref + "^{commit}"]).returncode for ref in (
        "3927d785c2b82f03b647f0f08a65f6fa8c0fc451", "984eab05c7afedd698a4991ab5b74d302caab7c3",
        "2847408d36ac61eadff81337df4e0f00818aa5ce"))
    unit_results, unit_failed = run_group(
        out, "unit", ROOT / "reports/goal00/replay_baseline.cjs", units,
        "Node.js or one of the three historical Git objects is unavailable" if not node or missing_commits else None,
    )
    browser_results, browser_failed = run_group(
        out, "browser", HERE / "browser.test.cjs", browser_cases,
        "Chromium, Node.js or locked npm dependencies are unavailable" if not browser_ready else None,
    )
    common_results, common_failed = run_group(
        out, "goal02-unit", goal02 / "common.test.mjs",
        [case for case in cases if case["suite"] == "goal02-unit"],
        "Node.js is unavailable" if not node else None,
    )
    xml_results, xml_failed = run_group(
        out, "goal02-browser", goal02 / "route-browser.test.cjs",
        [case for case in cases if case["suite"] == "goal02-browser"],
        "Chromium, Node.js or locked npm dependencies are unavailable" if not browser_ready else None,
    )
    merge_results, merge_failed = run_group(
        out, "goal03-unit", goal03 / "merge.test.mjs",
        [case for case in cases if case["suite"] == "goal03-unit"],
        "Node.js is unavailable" if not node else None,
    )
    preview_results, preview_failed = run_group(
        out, "goal03-browser", goal03 / "preview.test.cjs",
        [case for case in cases if case["suite"] == "goal03-browser"],
        "Chromium, Node.js or locked npm dependencies are unavailable" if not browser_ready else None,
    )
    zip_results, zip_failed = run_group(
        out, "goal03-zip", goal03 / "zip.test.mjs",
        [case for case in cases if case["suite"] == "goal03-zip"],
        "Node.js is unavailable" if not node else None,
    )
    observations = unit_results | browser_results | common_results | xml_results | merge_results | preview_results | zip_results
    for case in cases:
        if case["id"] in observations:
            status, evidence = observations[case["id"]]
        elif case.get("blocked"):
            status, evidence = "BLOCKED", case["blocked"]
        else:
            status, evidence = "NOT_RUN", case["not_run"]
        for screenshot in sorted((out / "screens").glob(f"{case['id']}*.png")):
            evidence += f"; screens/{screenshot.name}"
        case.update(status=status, evidence=evidence)
    metadata = {
        "executed_at": datetime.now(timezone.utc).isoformat(),
        "head": invoke(["git", "rev-parse", "HEAD"]).stdout.strip(),
        "node": invoke(["node", "--version"]).stdout.strip() if node else "unavailable",
        "browser": invoke([chromium, "--version"]).stdout.strip() if browser_ready else "unavailable",
        "system": platform.system() + " " + platform.machine(),
    }
    return 0 if write_report(out, cases, requirements, metadata, any((unit_failed, browser_failed, common_failed, xml_failed, merge_failed, preview_failed, zip_failed))) == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
