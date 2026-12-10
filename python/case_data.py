"""Test data helpers for the Python suite."""

from __future__ import annotations

import datetime as dt
import itertools
import random
import time
from typing import Any

_sequence = itertools.count(1)


def unique_record_number(prefix: str = "PY") -> str:
    """A record number that is unique across tests and runs."""
    stamp = format(int(time.time() * 1000), "X")[-8:]
    return f"{prefix}-{stamp}{random.randint(0, 99):02d}{next(_sequence)}"


def iso_date(offset_days: int = 0) -> str:
    """Local calendar date as YYYY-MM-DD, shifted by the given number of days."""
    return (dt.date.today() + dt.timedelta(days=offset_days)).isoformat()


def build_case(**overrides: Any) -> dict[str, Any]:
    """A valid case payload. Pass keyword overrides for the fields a test cares about."""
    return {
        "recordNumber": unique_record_number(),
        "facility": "Lakeside General Hospital",
        "mechanism": "Fall",
        "arrivalDate": iso_date(-1),
        "age": 42,
        "severityScore": 9,
        **overrides,
    }
