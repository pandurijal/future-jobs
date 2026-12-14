"""Link WEF roles across editions and to O*NET occupations, for human review.

The judgments live in data/mapping/ (gitignored, because they name WEF roles).
Rows marked low confidence are not used until you write "approve" in the
your_decision column. Decisions survive reruns.
"""

import csv
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MAPPING_DIR = ROOT / "data" / "mapping"
DERIVED = ROOT / "data" / "derived"
ONET = ROOT / "data" / "onet" / "db_31_0_csv" / "occupation_data.csv"


def normalise(name):
    """Ignore case, punctuation and plurals when comparing names."""
    words = re.sub(r"[^a-z ]+", " ", name.lower().replace("&", "and")).split()
    return " ".join(
        w[:-3] + "y" if w.endswith("ies") else w[:-1] if w.endswith("s") and not w.endswith("ss") else w
        for w in words
    )


def read(path, delimiter=","):
    with open(path, newline="", encoding="utf-8-sig") as handle:
        return list(csv.DictReader(handle, delimiter=delimiter))


def decisions(path, keys):
    """Earlier manual decisions, so a rerun does not wipe them."""
    if not path.exists():
        return {}
    return {tuple(r[k] for k in keys): r["your_decision"].strip() for r in read(path) if r["your_decision"].strip()}


def status(confidence, decision):
    if decision.lower() in ("approve", "reject"):
        return "approved" if decision.lower() == "approve" else "rejected"
    return "needs_review" if confidence == "low" else "accepted"


def link_editions(roles, links, previous):
    """One row per (role, edition). Only accepted 'same' links join a trend."""
    aliases = {normalise(l["alias"]): l for l in links}
    names = {}
    for r in roles:
        names.setdefault(normalise(r["role"]), {})[r["edition"]] = r["role"]
    rows = []
    for key, by_edition in names.items():
        link = aliases.get(key)
        for edition, name in by_edition.items():
            decision = previous.get((name, edition), "")
            if link is None:
                target, kind, confidence, reason = key, "same", "high", "Same name"
            else:
                target, kind = normalise(link["canonical"]), link["link"]
                confidence, reason = link["confidence"], link["reason"]
            state = status(confidence, decision)
            joined = kind == "same" and state in ("accepted", "approved")
            rows.append({
                "role_id": (target if joined else key).replace(" ", "-"),
                "edition": edition,
                "edition_name": name,
                "linked_to": link["canonical"] if link else "",
                "link": kind,
                "confidence": confidence,
                "reason": reason,
                "status": state,
                "your_decision": decision,
            })
    clashes = {(r["role_id"], r["edition"]) for r in rows
               if sum((o["role_id"], o["edition"]) == (r["role_id"], r["edition"]) for o in rows) > 1}
    if clashes:
        raise ValueError(f"two names from one edition joined into one role: {sorted(clashes)}")
    return sorted(rows, key=lambda r: (r["role_id"], r["edition"]))


def map_onet(edition_rows, codes, occupations, previous):
    """One row per (role, O*NET code)."""
    judged = {normalise(c["role"]): c for c in codes}
    titles = {normalise(title): code for code, title in occupations.items() }
    names = {}
    for r in sorted(edition_rows, key=lambda r: r["edition"]):
        names.setdefault(r["role_id"], []).append(r["edition_name"])
    rows, missing = [], []
    for role_id, seen in sorted(names.items()):
        # Prefer a judgment made for the role the names were joined into.
        keys = [role_id.replace("-", " ")] + [normalise(n) for n in reversed(seen)]
        judgment = next((judged[k] for k in keys if k in judged), None)
        exact = next((titles[k] for k in keys if k in titles), None)
        if judgment:
            picked = [c if "." in c else f"{c}.00" for c in judgment["codes"].split(",")]
            confidence, reason = judgment["confidence"], judgment["reason"]
        elif exact:
            picked, confidence, reason = [exact], "high", "Name matches the O*NET title"
        else:
            missing.append(seen[-1])
            continue
        for code in picked:
            decision = previous.get((role_id, code), "")
            rows.append({
                "role_id": role_id,
                "role_name": seen[-1],
                "onet_code": code,
                "onet_title": occupations[code],  # an unknown code fails here
                "confidence": confidence,
                "reason": reason,
                "status": status(confidence, decision),
                "your_decision": decision,
            })
    return rows, missing


def write(path, rows):
    with open(path, "w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def build():
    roles = read(DERIVED / "wef_roles.csv")
    links = read(MAPPING_DIR / "edition_links.tsv", "\t")
    codes = read(MAPPING_DIR / "onet_codes.tsv", "\t")
    occupations = {r["O*NET-SOC Code"]: r["Title"] for r in read(ONET)}
    editions_path, onet_path = DERIVED / "mapping_editions.csv", DERIVED / "mapping_onet.csv"
    edition_rows = link_editions(roles, links, decisions(editions_path, ("edition_name", "edition")))
    onet_rows, missing = map_onet(edition_rows, codes, occupations, decisions(onet_path, ("role_id", "onet_code")))
    return roles, links, edition_rows, onet_rows, missing


def main():
    if not (DERIVED / "wef_roles.csv").exists():
        sys.exit("Run pipeline/extract_wef.py first.")
    _, _, edition_rows, onet_rows, missing = build()
    write(DERIVED / "mapping_editions.csv", edition_rows)
    write(DERIVED / "mapping_onet.csv", onet_rows)
    by_role = {}
    for r in edition_rows:
        by_role.setdefault(r["role_id"], set()).add(r["edition"])
    print(f"{len(by_role)} roles; in all three editions: {sum(len(v) == 3 for v in by_role.values())}, "
          f"two: {sum(len(v) == 2 for v in by_role.values())}, one: {sum(len(v) == 1 for v in by_role.values())}")
    for label, rows, key in (("edition links", edition_rows, "edition_name"), ("O*NET matches", onet_rows, "role_name")):
        pending = {r[key] for r in rows if r["status"] == "needs_review"}
        print(f"{label}: {len(rows)} rows, {len(pending)} names need review")
    print("no O*NET code:", missing or "none")


if __name__ == "__main__":
    main()
