from __future__ import annotations

from sklearn.base import BaseEstimator
from sklearn.linear_model import LinearRegression


def regressor(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return ("Linear Regression", LinearRegression(), "Mean Squared Error")
