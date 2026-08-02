from __future__ import annotations

from sklearn.base import BaseEstimator
from sklearn.calibration import CalibratedClassifierCV
from sklearn.svm import SVC

from ml_service.config import RANDOM_STATE


def classifier(_train_size: int | None = None) -> tuple[str, BaseEstimator, str]:
    return (
        "Support Vector Machine",
        CalibratedClassifierCV(
            SVC(random_state=RANDOM_STATE),
            ensemble=False,
        ),
        "Hinge Loss",
    )
