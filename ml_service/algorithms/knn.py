from __future__ import annotations

import math

from sklearn.base import BaseEstimator
from sklearn.neighbors import KNeighborsClassifier, KNeighborsRegressor


def _neighbors(train_size: int) -> int:
    return max(1, min(7, int(math.sqrt(train_size))))


def classifier(train_size: int) -> tuple[str, BaseEstimator, str]:
    return (
        "K-Nearest Neighbors",
        KNeighborsClassifier(n_neighbors=_neighbors(train_size)),
        "Distance-based (no training cost function)",
    )


def regressor(train_size: int) -> tuple[str, BaseEstimator, str]:
    return (
        "K-Nearest Neighbors",
        KNeighborsRegressor(n_neighbors=_neighbors(train_size)),
        "Distance-based (no training cost function)",
    )
