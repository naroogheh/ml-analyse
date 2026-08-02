from __future__ import annotations

from sklearn.base import BaseEstimator
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor

from ml_service.config import RANDOM_STATE


def classifier(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return (
        "Random Forest",
        RandomForestClassifier(n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1),
        "Gini Impurity",
    )


def regressor(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return (
        "Random Forest",
        RandomForestRegressor(n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1),
        "Squared Error",
    )
