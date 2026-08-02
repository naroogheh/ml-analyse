from __future__ import annotations

from sklearn.base import BaseEstimator
from sklearn.ensemble import AdaBoostClassifier, AdaBoostRegressor

from ml_service.config import RANDOM_STATE


def classifier(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return (
        "AdaBoost",
        AdaBoostClassifier(n_estimators=100, random_state=RANDOM_STATE),
        "Exponential Loss",
    )


def regressor(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return (
        "AdaBoost",
        AdaBoostRegressor(n_estimators=100, random_state=RANDOM_STATE),
        "Linear Loss",
    )
