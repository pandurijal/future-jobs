"""Task statements, AI usage and possible moves for every O*NET occupation.

Used by the "Make it about me" page. Writes web/public/data/occupations.json (gitignored).
"""

import csv
import json

from pipeline import esco
from pipeline import map_roles as mr
from pipeline import paths
from pipeline.build_app_data import OUT

DB = paths.DB
AEI = mr.ROOT / "data" / "aei" / "release_2026_06_26" / "data" / "aei_claude_ai_2026-06-26.csv"
BUCKETS = {"collaboration_bucket_automation_pct": "automation",
           "collaboration_bucket_augmentation_pct": "augmentation"}


def key(task):
    return " ".join(task.lower().split()).rstrip(".")


def usage():
    """{task: (automation %, augmentation %, month)}, from the latest month that has the task."""
    seen = {}
    with open(AEI, newline="", encoding="utf-8-sig") as handle:
        for r in csv.DictReader(handle):
            if (r["geo_id"] == "GLOBAL" and r["category_name"] == "onet"
                    and r["hierarchy_level"] == "0" and r["metric_id"] in BUCKETS):
                months = seen.setdefault(key(r["node_name"]), {})
                months.setdefault(r["date_start"][:7], {})[BUCKETS[r["metric_id"]]] = float(r["value"])
    result = {}
    for task, months in seen.items():
        month = max(months)
        values = months[month]
        if len(values) == 2:
            result[task] = (values["automation"], values["augmentation"], month)
    return result


def main():
    roles = {r["id"]: r for r in json.loads((OUT / "roles.json").read_text())}
    role_codes, weak = paths.mapped_codes(mr.read(mr.DERIVED / "mapping_onet.csv"))
    describe = paths.describer(roles)

    importance = {(r["O*NET-SOC Code"], r["Task ID"]): float(r["Data Value"])
                  for r in mr.read(DB / "task_ratings.csv") if r["Scale ID"] == "IM"}
    ai = usage()
    tasks = {}
    for r in mr.read(DB / "task_statements.csv"):
        code = r["O*NET-SOC Code"]
        tasks.setdefault(code, []).append((-importance.get((code, r["Task ID"]), 0), r["Task"]))
    alternates = {}
    for r in mr.read(DB / "job_titles.csv"):
        alternates.setdefault(r["O*NET-SOC Code"], []).append(r["Job Title"])
    in_roles = {}
    for role_id, codes in role_codes.items():
        for code in codes:
            in_roles.setdefault(code, []).append(role_id)

    occupations = []
    for r in mr.read(mr.ONET):
        code = r["O*NET-SOC Code"]
        if code not in tasks:
            continue
        listed = [[text, *ai.get(key(text), ())] for _, text in sorted(tasks[code])]
        occupations.append({
            "code": code,
            "title": r["Title"],
            "about": r["Description"],
            "titles": list(dict.fromkeys(alternates.get(code, []) + esco.titles(code))),
            "tasks": listed,
            "roles": sorted(in_roles.get(code, [])),
            "paths": describe({**role_codes, "__here__": {code}}, "__here__",
                              weak | ({"__here__"} if set(in_roles.get(code, [])) & weak else set())),
        })
    (OUT / "occupations.json").write_text(json.dumps(occupations, separators=(",", ":")))
    statements = sum(len(o["tasks"]) for o in occupations)
    with_ai = sum(len(t) > 1 for o in occupations for t in o["tasks"])
    print(f"{len(occupations)} occupations, {statements} task statements, {with_ai} with AI usage "
          f"({with_ai / statements:.0%}), {sum(bool(o['paths']) for o in occupations)} with a path")


if __name__ == "__main__":
    main()
