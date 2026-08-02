from __future__ import annotations

from sklearn.base import BaseEstimator
from sklearn.ensemble import GradientBoostingClassifier, GradientBoostingRegressor

from ml_service.config import RANDOM_STATE


def classifier(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return (
        "Gradient Boosting",
        GradientBoostingClassifier(random_state=RANDOM_STATE),
        "Log Loss",
    )


def regressor(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return (
        "Gradient Boosting",
        GradientBoostingRegressor(random_state=RANDOM_STATE),
        "Squared Error",
    )
