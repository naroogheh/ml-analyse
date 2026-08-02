from __future__ import annotations

import math
import time
from typing import Any

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator
from sklearn.compose import ColumnTransformer
from sklearn.inspection import permutation_importance
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    log_loss,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
)
from sklearn.pipeline import Pipeline

from ml_service.config import RANDOM_STATE
from ml_service.utils import rounded


def evaluate_model(
    name: str,
    estimator: BaseEstimator,
    cost_function: str,
    preprocessor: ColumnTransformer,
    x_train: pd.DataFrame,
    x_test: pd.DataFrame,
    y_train: pd.Series,
    y_test: pd.Series,
    problem_type: str,
) -> tuple[dict[str, Any], Pipeline]:
    pipeline = Pipeline([("preprocessor", preprocessor), ("model", estimator)])
    started = time.perf_counter()
    pipeline.fit(x_train, y_train)
    training_time = time.perf_counter() - started
    predictions = pipeline.predict(x_test)

    result: dict[str, Any] = {
        "model": name,
        "cost_function": cost_function,
        "training_time": round(training_time, 4),
    }

    if problem_type == "classification":
        result.update(
            {
                "accuracy": rounded(accuracy_score(y_test, predictions)),
                "precision": rounded(precision_score(y_test, predictions, average="weighted", zero_division=0)),
                "recall": rounded(recall_score(y_test, predictions, average="weighted", zero_division=0)),
                "f1": rounded(f1_score(y_test, predictions, average="weighted", zero_division=0)),
                "log_loss": None,
            }
        )
        if hasattr(pipeline, "predict_proba"):
            probabilities = pipeline.predict_proba(x_test)
            classes = pipeline.named_steps["model"].classes_
            result["log_loss"] = rounded(log_loss(y_test, probabilities, labels=classes))
    else:
        mse = mean_squared_error(y_test, predictions)
        result.update(
            {
                "mae": rounded(mean_absolute_error(y_test, predictions)),
                "mse": rounded(mse),
                "rmse": rounded(math.sqrt(mse)),
                "r2": rounded(r2_score(y_test, predictions)),
            }
        )
    result["feature_importance"] = calculate_feature_importance(
        pipeline,
        x_test,
        y_test,
        problem_type,
    )
    return result, pipeline


def calculate_feature_importance(
    pipeline: Pipeline,
    x_test: pd.DataFrame,
    y_test: pd.Series,
    problem_type: str,
) -> list[dict[str, Any]]:
    if len(x_test) > 2_000:
        sampled_x = x_test.sample(n=2_000, random_state=RANDOM_STATE)
        sampled_y = y_test.loc[sampled_x.index]
    else:
        sampled_x = x_test
        sampled_y = y_test

    scoring = "f1_weighted" if problem_type == "classification" else "r2"
    importance = permutation_importance(
        pipeline,
        sampled_x,
        sampled_y,
        scoring=scoring,
        n_repeats=3,
        random_state=RANDOM_STATE,
        n_jobs=-1,
    )
    values = importance.importances_mean
    max_absolute = float(np.max(np.abs(values))) if len(values) else 0
    items = []
    for feature, value in zip(sampled_x.columns, values):
        relative = (abs(float(value)) / max_absolute * 100) if max_absolute else 0
        items.append(
            {
                "feature": str(feature),
                "importance": rounded(value),
                "relative": round(relative, 2),
            }
        )
    return sorted(items, key=lambda item: abs(item["importance"] or 0), reverse=True)[:15]
