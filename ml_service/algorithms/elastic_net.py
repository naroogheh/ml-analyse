from __future__ import annotations

from sklearn.base import BaseEstimator
from sklearn.linear_model import ElasticNet

from ml_service.config import RANDOM_STATE


def regressor(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return (
        "Elastic Net",
        ElasticNet(alpha=0.1, l1_ratio=0.5, max_iter=5_000, random_state=RANDOM_STATE),
        "MSE + L1/L2 Penalty",
    )
