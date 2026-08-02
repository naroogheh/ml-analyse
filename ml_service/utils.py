from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd


def rounded(value: float) -> float | None:
    return round(float(value), 6) if np.isfinite(value) else None


def json_safe_value(value: Any) -> Any:
    if pd.isna(value):
        return None
    if isinstance(value, (pd.Timestamp, pd.Timedelta)):
        return str(value)
    if isinstance(value, np.generic):
        return value.item()
    if isinstance(value, (str, int, float, bool)):
        return value
    return str(value)
