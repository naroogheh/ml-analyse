from __future__ import annotations

from sklearn.base import BaseEstimator
from sklearn.naive_bayes import GaussianNB


def classifier(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return (
        "Gaussian Naive Bayes",
        GaussianNB(),
        "Negative Log-Likelihood",
    )
