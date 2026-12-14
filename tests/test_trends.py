"""Trend labels, checked with made-up values."""

import pytest

from pipeline.build_app_data import label


@pytest.mark.parametrize("values, expected", [
    ([5, 9, 14], "consistently rising"),
    ([-4, -20], "consistently declining"),
    ([5, -5, 8], "mixed"),
    ([5, 9, 40], "mixed"),
    ([0.4, 6], "mixed"),
    ([12], "insufficient data"),
    ([], "insufficient data"),
])
def test_label(values, expected):
    assert label(values)[0] == expected
