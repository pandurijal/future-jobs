"""Extraction checks. Expected WEF values live in data/wef/expected.json (gitignored)."""

import json
import re
import statistics

import pdfplumber
import pytest

from pipeline import extract_wef as ex

EXPECTED = ex.WEF_DIR / "expected.json"
needs_data = pytest.mark.skipif(
    not EXPECTED.exists() or not all((ex.WEF_DIR / e.filename).exists() for e in ex.EDITIONS),
    reason="WEF PDFs or expected.json not present",
)
# Pages with a separate ranking chart of net growth, drawn independently of the full chart.
RANKING_PAGES = {2025: 19, 2027: 23}


def test_scale_uses_gridlines_not_label_positions():
    gridlines = [100.0, 110.0, 120.0, 130.0, 140.0]
    ticks = [(-50, 101.0), (0, 120.2), (50, 139.0)]
    zero, per_point = ex._scale(gridlines, ticks)
    assert zero == 120.0
    assert per_point == pytest.approx(0.4)


def test_contradicting_chart_values_are_left_empty():
    role = ex.Role(2000, "x", 3.0, 18.0, 11.0, 4.0, None, None, False, 1, "Figure")
    ex.flag_contradictions([role])
    assert role.net_pct is None and "7.0" in role.note


@pytest.fixture(scope="module")
def expected():
    return json.loads(EXPECTED.read_text())


@pytest.fixture(scope="module", params=ex.EDITIONS, ids=lambda e: str(e.year))
def chart(request):
    edition = request.param
    path = ex.WEF_DIR / edition.filename
    roles, unused = ex.extract_chart(path, edition)
    ex.flag_contradictions(roles)
    ex.expand_truncated(path, edition, roles)
    ex.add_printed_values(path, roles)
    return edition, roles, unused


@needs_data
def test_every_bar_and_row_is_accounted_for(chart):
    _, roles, unused = chart
    names = [r.role for r in roles]
    assert unused == 0
    assert all(names)
    assert len(names) == len(set(names))


@needs_data
def test_truncated_names_are_expanded_or_still_marked(chart, expected):
    edition, roles, _ = chart
    # a label shortened in the chart stays marked unless a footnote spells it out
    assert sum(r.name_truncated for r in roles) == expected["truncated_names"].get(str(edition.year), 0)


@needs_data
def test_bars_agree_with_marker(chart):
    _, roles, _ = chart
    bad = [r.role for r in roles if r.net_pct is not None and abs(r.residual_pct) > 0.6]
    assert not bad
    assert sum(r.net_pct is None for r in roles) <= 1


@needs_data
def test_chart_matches_printed_values(chart):
    _, roles, _ = chart
    for r in roles:
        if r.printed_net_pct is not None:
            assert r.net_pct == pytest.approx(r.printed_net_pct, abs=0.6), r.role


@needs_data
def test_known_values(chart, expected):
    edition, roles, _ = chart
    net = {r.role: r.net_pct for r in roles}
    for name, value in expected["role_net"].get(str(edition.year), {}).items():
        assert net[name] == pytest.approx(value, abs=0.6), name
    extremes = expected["extremes"].get(str(edition.year))
    if extremes:
        ranked = sorted((r for r in roles if r.net_pct is not None), key=lambda r: -r.net_pct)
        assert [r.role for r in ranked[:3]] == extremes["top"]
        assert [r.role for r in ranked[-3:]][::-1] == extremes["bottom"]


def ranking_values(path, page_number):
    """Net growth by role name from the fastest growing/declining bar chart."""
    with pdfplumber.open(path) as pdf:
        page = pdf.pages[page_number - 1]
        ticks = [
            (int(w["text"].replace("%", "").replace("–", "-")), (w["x0"] + w["x1"]) / 2, w["top"])
            for w in page.extract_words()
            if re.fullmatch(r"[-–]?\d+%?", w["text"]) and w["top"] < page.height - 80
        ]
        row = statistics.mode(round(t[2]) for t in ticks)
        axis = sorted((v, x) for v, x, top in ticks if round(top) == row)
        per_point = statistics.median((b[1] - a[1]) / (b[0] - a[0]) for a, b in zip(axis, axis[1:]))
        zero_label = dict(axis)[0]
        bars = [r for r in page.rects if 5 < r["height"] < 12 and r["width"] > 3
                and min(abs(r["x0"] - zero_label), abs(r["x1"] - zero_label)) < 3]
        labels = page.crop((0, 0, axis[0][1] - 8, page.height)).extract_text_lines(x_tolerance=1.5)
        values = {}
        for bar in bars:
            y = (bar["top"] + bar["bottom"]) / 2
            name = next((t["text"] for t in labels if abs((t["top"] + t["bottom"]) / 2 - y) < 4), None)
            if name:
                sign = 1 if bar["x0"] >= zero_label - 3 else -1
                values[name.strip().lower()] = sign * bar["width"] / per_point
        return values


@needs_data
def test_chart_matches_ranking_chart(chart):
    edition, roles, _ = chart
    if edition.year not in RANKING_PAGES:
        pytest.skip("this edition has no ranking chart in percent")
    ranking = ranking_values(ex.WEF_DIR / edition.filename, RANKING_PAGES[edition.year])
    pairs = [(r, ranking[r.role.lower()]) for r in roles if r.role.lower() in ranking]
    assert len(pairs) >= 25
    for role, value in pairs:
        assert role.net_pct == pytest.approx(value, abs=1.5), role.role


@needs_data
def test_totals(expected):
    for edition in ex.EDITIONS:
        t = ex.extract_totals(ex.WEF_DIR / edition.filename, edition)
        values = [t["created_millions"], t["displaced_millions"], t["net_millions"]]
        assert values == expected["totals"][str(edition.year)]
        assert values[0] - values[1] == values[2]
