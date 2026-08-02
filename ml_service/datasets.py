from __future__ import annotations

from typing import Any, Callable

import pandas as pd
from sklearn.datasets import (
    fetch_california_housing,
    load_breast_cancer,
    load_diabetes,
    load_digits,
    load_iris,
    load_wine,
)

from ml_service.config import MAX_ROWS
from ml_service.errors import ApiError


def _frame_from_bunch(bunch: Any, *, label_target: bool = True) -> pd.DataFrame:
    frame = bunch.frame.copy()
    target_column = frame.columns[-1]
    if (
        label_target
        and hasattr(bunch, "target_names")
        and bunch.target_names is not None
        and len(bunch.target_names) > 0
    ):
        names = [str(name) for name in bunch.target_names]
        frame[target_column] = frame[target_column].map(lambda value: names[int(value)])
    return frame


def _load_iris() -> pd.DataFrame:
    return _frame_from_bunch(load_iris(as_frame=True))


def _load_wine() -> pd.DataFrame:
    return _frame_from_bunch(load_wine(as_frame=True))


def _load_breast_cancer() -> pd.DataFrame:
    return _frame_from_bunch(load_breast_cancer(as_frame=True))


def _load_digits() -> pd.DataFrame:
    return _frame_from_bunch(load_digits(as_frame=True))


def _load_diabetes() -> pd.DataFrame:
    return _frame_from_bunch(load_diabetes(as_frame=True), label_target=False)


def _load_california_housing() -> pd.DataFrame:
    return _frame_from_bunch(fetch_california_housing(as_frame=True), label_target=False)


SKLEARN_DATASETS: dict[str, dict[str, Any]] = {
    "iris": {
        "id": "iris",
        "name": "Iris",
        "description": "Classic flower species classification",
        "problem_type": "classification",
        "default_target": "target",
        "n_samples": 150,
        "n_features": 4,
        "loader": _load_iris,
    },
    "wine": {
        "id": "wine",
        "name": "Wine",
        "description": "Wine cultivar classification from chemical analysis",
        "problem_type": "classification",
        "default_target": "target",
        "n_samples": 178,
        "n_features": 13,
        "loader": _load_wine,
    },
    "breast_cancer": {
        "id": "breast_cancer",
        "name": "Breast cancer",
        "description": "Binary tumor diagnosis classification",
        "problem_type": "classification",
        "default_target": "target",
        "n_samples": 569,
        "n_features": 30,
        "loader": _load_breast_cancer,
    },
    "digits": {
        "id": "digits",
        "name": "Digits",
        "description": "Handwritten digit classification (0–9)",
        "problem_type": "classification",
        "default_target": "target",
        "n_samples": 1797,
        "n_features": 64,
        "loader": _load_digits,
    },
    "diabetes": {
        "id": "diabetes",
        "name": "Diabetes",
        "description": "Disease progression regression",
        "problem_type": "regression",
        "default_target": "target",
        "n_samples": 442,
        "n_features": 10,
        "loader": _load_diabetes,
    },
    "california_housing": {
        "id": "california_housing",
        "name": "California housing",
        "description": "Median house value regression",
        "problem_type": "regression",
        "default_target": "MedHouseVal",
        "n_samples": 20640,
        "n_features": 8,
        "loader": _load_california_housing,
    },
}


def list_sklearn_datasets() -> list[dict[str, Any]]:
    return [
        {
            "id": item["id"],
            "name": item["name"],
            "description": item["description"],
            "problem_type": item["problem_type"],
            "default_target": item["default_target"],
            "n_samples": item["n_samples"],
            "n_features": item["n_features"],
        }
        for item in SKLEARN_DATASETS.values()
    ]


def load_sklearn_dataset(dataset_id: str) -> pd.DataFrame:
    key = (dataset_id or "").strip().lower()
    item = SKLEARN_DATASETS.get(key)
    if item is None:
        raise ApiError(
            "Unknown built-in dataset. Choose one of: "
            + ", ".join(SKLEARN_DATASETS.keys())
            + ".",
            400,
        )

    loader: Callable[[], pd.DataFrame] = item["loader"]
    try:
        frame = loader()
    except Exception as exc:
        raise ApiError(f"Unable to load built-in dataset: {exc}", 400) from exc

    if frame.empty:
        raise ApiError("The selected dataset contains no data.", 400)
    if len(frame) > MAX_ROWS:
        raise ApiError(f"A maximum of {MAX_ROWS:,} rows can be processed.", 413)

    frame = frame.dropna(axis=1, how="all")
    frame.columns = [str(column).strip() for column in frame.columns]
    if any(not column for column in frame.columns):
        raise ApiError("All columns must have names.", 400)
    if len(set(frame.columns)) != len(frame.columns):
        raise ApiError("Column names must be unique.", 400)
    if frame.shape[1] < 2:
        raise ApiError("The dataset must contain at least two columns.", 400)
    return frame
