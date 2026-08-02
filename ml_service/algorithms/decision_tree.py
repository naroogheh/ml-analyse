from __future__ import annotations

from sklearn.base import BaseEstimator
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor

from ml_service.config import RANDOM_STATE


def classifier(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return (
        "Decision Tree",
        DecisionTreeClassifier(max_depth=12, random_state=RANDOM_STATE),
        "Gini Impurity",
    )


def regressor(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return (
        "Decision Tree",
        DecisionTreeRegressor(max_depth=12, random_state=RANDOM_STATE),
        "Squared Error",
    )
