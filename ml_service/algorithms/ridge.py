from __future__ import annotations

from sklearn.base import BaseEstimator
from sklearn.linear_model import Ridge


def regressor(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return ("Ridge Regression", Ridge(alpha=1.0), "MSE + L2 Penalty")
