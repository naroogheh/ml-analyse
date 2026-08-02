from __future__ import annotations

import math
import os
import tempfile
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from flask import request

from ml_service.config import ALLOWED_EXTENSIONS, MAX_ROWS
from ml_service.datasets import load_sklearn_dataset
from ml_service.errors import ApiError
from ml_service.utils import rounded


def resolve_frame() -> pd.DataFrame:
    dataset = (request.form.get("dataset") or "").strip()
    upload = request.files.get("file")
    has_file = upload is not None and bool(upload.filename)

    if dataset and has_file:
        raise ApiError("Provide either a data file or a built-in dataset, not both.", 400)
    if dataset:
        return load_sklearn_dataset(dataset)
    return read_uploaded_frame()


def read_uploaded_frame() -> pd.DataFrame:
    upload = request.files.get("file")
    if upload is None or not upload.filename:
        raise ApiError("No data file was received. Upload a file or choose a built-in dataset.", 400)

    extension = Path(upload.filename).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise ApiError("File format must be XLSX, XLS, or CSV.", 415)

    temp_path = ""
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=extension) as temp_file:
            temp_path = temp_file.name
            upload.save(temp_path)

        if extension == ".csv":
            frame = read_csv_with_fallback(temp_path)
        else:
            frame = pd.read_excel(temp_path)
    except ApiError:
        raise
    except Exception as exc:
        raise ApiError(f"Unable to read the file: {exc}", 400) from exc
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)

    if frame.empty:
        raise ApiError("The file contains no data.", 400)
    if len(frame) > MAX_ROWS:
        raise ApiError(f"A maximum of {MAX_ROWS:,} rows can be processed.", 413)

    frame = frame.dropna(axis=1, how="all")
    frame.columns = [str(column).strip() for column in frame.columns]
    if any(not column for column in frame.columns):
        raise ApiError("All columns must have names.", 400)
    if len(set(frame.columns)) != len(frame.columns):
        raise ApiError("Column names must be unique.", 400)
    if frame.shape[1] < 2:
        raise ApiError("The file must contain at least two columns.", 400)
    return frame


def read_csv_with_fallback(path: str) -> pd.DataFrame:
    last_error: Exception | None = None
    for encoding in ("utf-8-sig", "utf-8", "cp1256", "latin1"):
        try:
            return pd.read_csv(path, encoding=encoding, sep=None, engine="python")
        except (UnicodeDecodeError, pd.errors.ParserError) as exc:
            last_error = exc
    raise ApiError(f"Unable to detect CSV encoding or structure: {last_error}", 400)


def infer_problem_type(y: pd.Series) -> str:
    if (
        isinstance(y.dtype, pd.CategoricalDtype)
        or pd.api.types.is_object_dtype(y)
        or pd.api.types.is_bool_dtype(y)
        or pd.api.types.is_string_dtype(y)
    ):
        return "classification"

    unique_count = y.nunique(dropna=True)
    numeric_class_limit = min(20, max(2, int(len(y) * 0.05)))
    return "classification" if unique_count <= numeric_class_limit else "regression"


def can_stratify(y: pd.Series) -> bool:
    counts = y.value_counts()
    test_size = math.ceil(len(y) * 0.2)
    return bool(counts.min() >= 2 and test_size >= len(counts))


def build_data_overview(frame: pd.DataFrame, target: str, problem_type: str) -> dict[str, Any]:
    y = frame[target]
    feature_frame = frame.drop(columns=[target])
    numeric_count = len(feature_frame.select_dtypes(include=[np.number]).columns)
    categorical_count = feature_frame.shape[1] - numeric_count

    missing = (feature_frame.isna().mean() * 100).sort_values(ascending=False).head(15)
    missing_values = [
        {"feature": str(feature), "percent": rounded(percent) or 0}
        for feature, percent in missing.items()
    ]

    if problem_type == "classification":
        counts = y.astype(str).value_counts()
        top_counts = counts.head(14)
        labels = top_counts.index.tolist()
        values = top_counts.astype(int).tolist()
        if len(counts) > 14:
            labels.append("Other")
            values.append(int(counts.iloc[14:].sum()))
        target_chart = {
            "kind": "classes",
            "title": "Target class distribution",
            "labels": labels,
            "values": values,
        }
    else:
        numeric_y = pd.to_numeric(y, errors="coerce").dropna()
        bin_count = min(12, max(5, int(math.sqrt(len(numeric_y)))))
        values, edges = np.histogram(numeric_y, bins=bin_count)
        labels = [f"{edges[index]:.3g} to {edges[index + 1]:.3g}" for index in range(len(values))]
        target_chart = {
            "kind": "histogram",
            "title": "Target value distribution",
            "labels": labels,
            "values": values.astype(int).tolist(),
        }

    return {
        "rows": len(frame),
        "feature_count": feature_frame.shape[1],
        "numeric_features": numeric_count,
        "categorical_features": categorical_count,
        "missing_values": missing_values,
        "target_chart": target_chart,
        "feature_type_chart": {
            "title": "Feature types",
            "labels": ["Numeric", "Categorical"],
            "values": [numeric_count, categorical_count],
        },
        "numeric_distributions": build_numeric_distributions(feature_frame),
        "categorical_charts": build_categorical_charts(feature_frame),
    }


def build_numeric_distributions(feature_frame: pd.DataFrame, limit: int = 4) -> list[dict[str, Any]]:
    charts: list[dict[str, Any]] = []
    numeric_columns = feature_frame.select_dtypes(include=[np.number]).columns.tolist()
    for column in numeric_columns[:limit]:
        series = feature_frame[column].dropna()
        if len(series) < 5:
            continue
        bin_count = min(10, max(5, int(math.sqrt(len(series)))))
        values, edges = np.histogram(series, bins=bin_count)
        charts.append(
            {
                "title": f"Distribution: {column}",
                "labels": [
                    f"{edges[index]:.3g}–{edges[index + 1]:.3g}"
                    for index in range(len(values))
                ],
                "values": values.astype(int).tolist(),
            }
        )
    return charts


def build_categorical_charts(feature_frame: pd.DataFrame, limit: int = 3) -> list[dict[str, Any]]:
    charts: list[dict[str, Any]] = []
    categorical_columns = feature_frame.select_dtypes(exclude=[np.number]).columns.tolist()
    for column in categorical_columns[:limit]:
        counts = feature_frame[column].astype(str).value_counts().head(8)
        if counts.empty:
            continue
        charts.append(
            {
                "title": f"Top values: {column}",
                "labels": counts.index.tolist(),
                "values": counts.astype(int).tolist(),
            }
        )
    return charts
