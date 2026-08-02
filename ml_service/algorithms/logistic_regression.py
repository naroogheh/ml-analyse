from __future__ import annotations

from sklearn.base import BaseEstimator
from sklearn.linear_model import LogisticRegression

from ml_service.config import RANDOM_STATE


def classifier(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return (
        "Logistic Regression",
        LogisticRegression(max_iter=2_000, random_state=RANDOM_STATE),
        "Log Loss (Cross-Entropy)",
    )
