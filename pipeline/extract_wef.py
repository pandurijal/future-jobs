"""Extract per-role job creation, displacement and net growth from the WEF reports.

The per-role charts print no numbers, so values are computed from the vector shapes
and calibrated against each chart's own gridlines and axis labels. Output goes to
data/derived/, which is gitignored: never commit anything this script produces.

No WEF figure or role name is written into this file.
"""

import csv
import re
import statistics
import sys
import unicodedata
from dataclasses import asdict, dataclass
from pathlib import Path

import pdfplumber
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
WEF_DIR = ROOT / "data" / "wef"
OUT_DIR = ROOT / "data" / "derived"


@dataclass(frozen=True)
class Edition:
    year: int
    filename: str
    chart_page: int  # PDF page, equal to the printed page number
    figure: str
    totals_page: int


EDITIONS = (
    Edition(2023, "WEF_Future_of_Jobs_2023.pdf", 30, "Figure 3.3", 6),
    Edition(2025, "WEF_Future_of_Jobs_Report_2025.pdf", 21, "Figure 2.3", 18),
    Edition(2027, "WEF_Future_of_Jobs_Report_2027.pdf", 24, "Figure 2.2", 27),
)


@dataclass
class Role:
    edition: int
    role: str
    net_pct: float | None  # empty when the chart contradicts itself
    creation_pct: float
    displacement_pct: float
    residual_pct: float  # creation - displacement - net; a measurement check
    printed_net_pct: float | None  # set when the report text states the value
    printed_page: int | None
    name_truncated: bool
    page: int
    figure: str
    method: str = "estimated_from_chart"
    note: str = ""


def _centre(obj):
    return (obj["x0"] + obj["x1"]) / 2, (obj["top"] + obj["bottom"]) / 2


def _gridlines(page):
    """x positions of the value gridlines, split into left and right panels."""
    thin = [o for o in page.lines + page.rects if o["width"] < 1.5 and o["height"] > 400]
    heights = [round(o["height"]) for o in thin]
    common = statistics.mode(heights)
    chosen = [o for o in thin if round(o["height"]) == common]
    xs = sorted({round(o["x0"], 2) for o in chosen})
    middle = page.width / 2
    top = min(o["top"] for o in chosen)
    bottom = max(o["bottom"] for o in chosen)
    return ([x for x in xs if x < middle], [x for x in xs if x >= middle]), top, bottom


def _ticks(words, bottom):
    """Axis labels under the chart as (value, centre x)."""
    ticks = []
    for w in words:
        match = re.fullmatch(r"([+\-–−]?)(\d+)%?", w["text"])
        if match and bottom - 5 <= w["top"] <= bottom + 25:
            sign = -1 if match[1] in ("-", "–", "−") else 1
            ticks.append((sign * int(match[2]), (w["x0"] + w["x1"]) / 2))
    return ticks


def _scale(gridlines, ticks):
    """Return (x of zero, points per percentage point) for one panel."""
    ticks = sorted(ticks, key=lambda t: t[1])
    spacing = statistics.median(b - a for a, b in zip(gridlines, gridlines[1:]))
    label_gap = statistics.median(b[1] - a[1] for a, b in zip(ticks, ticks[1:]))
    label_step = statistics.median(b[0] - a[0] for a, b in zip(ticks, ticks[1:]))
    lines_per_label = round(label_gap / spacing)
    zero_label = next(x for value, x in ticks if value == 0)
    zero = min(gridlines, key=lambda g: abs(g - zero_label))
    return zero, spacing * lines_per_label / label_step


def _markers(page, lo, hi, top, bottom):
    """One centre per net-growth marker (markers are drawn as stacked shapes)."""
    centres = []
    for c in page.curves:
        x, y = _centre(c)
        if 3 < c["width"] < 12 and 3 < c["height"] < 12 and lo <= x <= hi and top <= y <= bottom:
            if not any(abs(y - other[1]) < 3 for other in centres):
                centres.append((x, y))
    return sorted(centres, key=lambda p: p[1])


def _labels(page, x_from, x_to, rows):
    """Assign every text line left of a panel to its nearest row."""
    # Footnote markers are set in smaller type; drop them from names.
    area = page.crop((x_from, 0, x_to, page.height))
    sizes = [c["size"] for c in area.chars if rows[0] - 4 <= c["top"] <= rows[-1]]
    body = statistics.median(sizes)
    area = area.filter(lambda o: o.get("object_type") != "char" or o["size"] > body * 0.8)
    names = [[] for _ in rows]
    for line in area.extract_text_lines(x_tolerance=1.5, return_chars=False):
        y = (line["top"] + line["bottom"]) / 2
        index = min(range(len(rows)), key=lambda i: abs(rows[i] - y))
        if abs(rows[index] - y) < 6:
            names[index].append((line["top"], line["text"].strip()))
    return [" ".join(text for _, text in sorted(parts)) for parts in names]


def _text(page):
    """Running text in reading order (pypdf keeps two-column pages apart)."""
    return " ".join((page.extract_text() or "").split())


def extract_chart(pdf_path, edition):
    with pdfplumber.open(pdf_path) as pdf:
        page = pdf.pages[edition.chart_page - 1]
        words = page.extract_words()
        panels, top, bottom = _gridlines(page)
        ticks = _ticks(words, bottom)
        roles, used_bars = [], set()
        label_from = 0
        for gridlines in panels:
            lo, hi = gridlines[0] - 8, gridlines[-1] + 8
            zero, per_point = _scale(gridlines, [t for t in ticks if lo - 20 <= t[1] <= hi + 20])
            markers = _markers(page, lo, hi, top, bottom)
            names = _labels(page, label_from, lo + 6, [y for _, y in markers])
            label_from = gridlines[-1] + 1
            bars = [
                (i, r) for i, r in enumerate(page.rects)
                if 3 <= r["height"] <= 10 and lo <= r["x0"] and r["x1"] <= hi + 1
                and top <= r["top"] <= bottom
            ]
            for (x, y), name in zip(markers, names):
                creation = displacement = 0.0
                for i, r in bars:
                    if abs(_centre(r)[1] - y) >= 3.5:
                        continue
                    used_bars.add(i)
                    # Creation bars start at zero and go right; displacement bars end at zero.
                    # Very thin bars touch zero at both ends, so the side decides.
                    if _centre(r)[0] > zero and abs(r["x0"] - zero) < 1:
                        creation = r["width"] / per_point
                    elif _centre(r)[0] < zero and abs(r["x1"] - zero) < 1:
                        displacement = r["width"] / per_point
                net = (x - zero) / per_point
                clean = unicodedata.normalize("NFKC", re.sub(r"[*¹²³⁴⁵⁶⁷]+", "", name)).strip()
                roles.append(Role(
                    edition=edition.year,
                    role=clean,
                    net_pct=round(net, 2),
                    creation_pct=round(creation, 2),
                    displacement_pct=round(displacement, 2),
                    residual_pct=round(creation - displacement - net, 2),
                    printed_net_pct=None,
                    printed_page=None,
                    name_truncated=clean.endswith(("...", "…")),
                    page=edition.chart_page,
                    figure=edition.figure,
                ))
        unused = [
            r for i, r in enumerate(page.rects)
            if i not in used_bars and 3 <= r["height"] <= 10 and r["width"] > 0.5
            and top <= r["top"] <= bottom - 10
        ]
    return roles, len(unused)


def flag_contradictions(roles, tolerance=1.0):
    """Blank the net value where the marker and the two bars disagree."""
    for role in roles:
        if abs(role.residual_pct) > tolerance:
            role.note = (
                f"chart contradicts itself: marker shows {role.net_pct}, "
                f"bars give {round(role.net_pct + role.residual_pct, 2)}"
            )
            role.net_pct = None


def expand_truncated(pdf_path, edition, roles):
    """Restore names cut off with '...' when the chart's footnote gives them in full."""
    text = _text(PdfReader(pdf_path).pages[edition.chart_page - 1])
    if "Note" not in text:
        return  # no footnote, so the name stays marked as truncated
    text = text[text.index("Note"):]
    entries = [re.sub(r"^[\s\d¹²³⁴⁵⁶⁷]+|^Note\s*\d?", "", e).strip() for e in re.split(r";|Note", text)]
    for role in roles:
        if not role.name_truncated:
            continue
        prefix = role.role.rstrip(".… ,").lower()
        for entry in entries:
            at = entry.lower().find(prefix)
            if at != -1:
                full = re.split(r" Job growth| Source| World Economic| Future of Jobs|\.", entry[at:])[0].strip()
                role.role, role.name_truncated = unicodedata.normalize("NFKC", full), False
                break


def add_printed_values(pdf_path, roles):
    """Fill printed_net_pct where the text says 'role name (+/-N%)'."""
    for number, page in enumerate(PdfReader(pdf_path).pages[:110], 1):
        text = _text(page).lower()
        if "%)" not in text:
            continue
        for role in roles:
            if role.printed_net_pct is not None or role.net_pct is None or not role.role:
                continue
            pattern = rf"(?<![a-z]){re.escape(role.role.lower())} \(([+\-–−]?)(\d+)%\)"
            match = re.search(pattern, text)
            if not match:
                continue
            value = int(match[2]) * (-1 if match[1] in ("-", "–", "−") else 1)
            # A bracketed share that is nowhere near the chart is another statistic.
            if abs(value - role.net_pct) <= 2:
                role.printed_net_pct, role.printed_page = value, number


def extract_totals(pdf_path, edition):
    """Jobs created, displaced and net, in millions, from the report text."""
    text = _text(PdfReader(pdf_path).pages[edition.totals_page - 1])

    def find(*patterns):
        for pattern in patterns:
            match = re.search(pattern, text, re.I)
            if match:
                return int(match[1])
        raise ValueError(f"{edition.year}: total not found on page {edition.totals_page}")

    created = find(r"job growth of (\d+) million", r"creation of new jobs is estimated to amount to (\d+) million")
    displaced = find(r"decline of (\d+) million", r"displacement of (\d+) million")
    sign, amount = re.search(r"net (growth|decrease) of (\d+) million", text, re.I).groups()
    return {
        "edition": edition.year,
        "created_millions": created,
        "displaced_millions": displaced,
        "net_millions": int(amount) * (-1 if sign.lower() == "decrease" else 1),
        "page": edition.totals_page,
        "method": "printed",
    }


def write_csv(path, rows):
    with open(path, "w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def main():
    missing = [e.filename for e in EDITIONS if not (WEF_DIR / e.filename).exists()]
    if missing:
        sys.exit(f"Put these PDFs in {WEF_DIR}: {', '.join(missing)}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    all_roles, totals = [], []
    for edition in EDITIONS:
        path = WEF_DIR / edition.filename
        roles, unused = extract_chart(path, edition)
        flag_contradictions(roles)
        expand_truncated(path, edition, roles)
        add_printed_values(path, roles)
        totals.append(extract_totals(path, edition))
        all_roles += roles
        print(
            f"{edition.year}: {len(roles)} roles, "
            f"max residual {max(abs(r.residual_pct) for r in roles):.2f}, "
            f"printed values matched {sum(r.printed_net_pct is not None for r in roles)}, "
            f"unnamed {sum(not r.role for r in roles)}, unused bars {unused}, "
            f"flagged {sum(bool(r.note) for r in roles)}"
        )
    write_csv(OUT_DIR / "wef_roles.csv", [asdict(r) for r in all_roles])
    write_csv(OUT_DIR / "wef_totals.csv", totals)


if __name__ == "__main__":
    main()
