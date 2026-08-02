from __future__ import annotations

import json
from typing import Any

import pandas as pd
from sklearn.model_selection import train_test_split

from ml_service.algorithms import classification_models, regression_models
from ml_service.config import RANDOM_STATE
from ml_service.data import (
    build_data_overview,
    can_stratify,
    infer_problem_type,
)
from ml_service.errors import ApiError
from ml_service.evaluation import evaluate_model
from ml_service.jobs import AnalysisJob, create_job, get_job
from ml_service.preprocessing import build_preprocessor
from ml_service.utils import json_safe_value, rounded


def model_names_for_problem(problem_type: str, train_size: int = 100) -> list[str]:
    models = (
        classification_models(train_size)
        if problem_type == "classification"
        else regression_models(train_size)
    )
    return [name for name, _, _ in models]


def build_feature_schema(x: pd.DataFrame) -> list[dict[str, Any]]:
    schema: list[dict[str, Any]] = []
    for column in x.columns:
        series = x[column]
        if pd.api.types.is_numeric_dtype(series):
            example = series.dropna()
            schema.append(
                {
                    "name": str(column),
                    "type": "numeric",
                    "example": json_safe_value(example.median()) if not example.empty else None,
                }
            )
            continue

        values = series.dropna().astype(str)
        choices = values.value_counts().head(25).index.tolist()
        schema.append(
            {
                "name": str(column),
                "type": "categorical",
                "choices": choices,
                "example": choices[0] if choices else None,
            }
        )
    return schema


def parse_selected_models(raw_values: list[str] | None) -> list[str] | None:
    if not raw_values:
        return None

    selected: list[str] = []
    for value in raw_values:
        text = str(value).strip()
        if not text:
            continue
        if text.startswith("[") and text.endswith("]"):
            try:
                decoded = json.loads(text)
            except json.JSONDecodeError as exc:
                raise ApiError("Selected models list is invalid.", 400) from exc
            if not isinstance(decoded, list):
                raise ApiError("Selected models list is invalid.", 400)
            selected.extend(str(item).strip() for item in decoded if str(item).strip())
        else:
            selected.append(text)

    return selected or None


def filter_model_names(available: list[str], selected: list[str] | None) -> list[str]:
    if selected is None:
        return available

    available_set = set(available)
    unknown = [name for name in selected if name not in available_set]
    if unknown:
        raise ApiError(f"Unknown model selected: {unknown[0]}", 400)

    filtered = [name for name in available if name in set(selected)]
    if not filtered:
        raise ApiError("Select at least one algorithm to run.", 400)
    return filtered


def list_models_for_target(frame: pd.DataFrame, target: str) -> dict[str, Any]:
    if not target or target not in frame.columns:
        raise ApiError("Target column was not found in the file.", 400)

    cleaned = frame.dropna(subset=[target])
    if len(cleaned) < 10:
        raise ApiError("At least 10 rows are required after removing missing target values.", 400)

    y = cleaned[target]
    problem_type = infer_problem_type(y)
    if problem_type == "classification" and y.nunique(dropna=True) < 2:
        raise ApiError("The target column must contain at least two distinct classes.", 400)

    names = model_names_for_problem(problem_type)
    return {
        "problem_type": problem_type,
        "models": [{"name": name} for name in names],
    }


def prepare_analysis(
    frame: pd.DataFrame,
    target: str,
    selected_models: list[str] | None = None,
) -> tuple[str, dict[str, Any]]:
    if not target or target not in frame.columns:
        raise ApiError("Target column was not found in the file.", 400)

    frame = frame.dropna(subset=[target]).copy()
    if len(frame) < 10:
        raise ApiError("At least 10 rows are required after removing missing target values.", 400)

    x = frame.drop(columns=[target])
    y = frame[target]
    x = x.dropna(axis=1, how="all")
    if x.shape[1] == 0:
        raise ApiError("At least one non-empty feature column is required.", 400)

    problem_type = infer_problem_type(y)
    if problem_type == "classification" and y.nunique(dropna=True) < 2:
        raise ApiError("The target column must contain at least two distinct classes.", 400)

    data_overview = build_data_overview(frame, target, problem_type)
    stratify = y if problem_type == "classification" and can_stratify(y) else None
    x_train, x_test, y_train, y_test = train_test_split(
        x,
        y,
        test_size=0.2,
        random_state=RANDOM_STATE,
        stratify=stratify,
    )

    preprocessor = build_preprocessor(x)
    available_names = model_names_for_problem(problem_type, len(x_train))
    model_names = filter_model_names(available_names, selected_models)
    ranking_metric = "F1 (higher is better)" if problem_type == "classification" else "R² (higher is better)"
    feature_schema = build_feature_schema(x)

    job = AnalysisJob(
        problem_type=problem_type,
        target=target,
        features=x.columns.tolist(),
        train_rows=len(x_train),
        test_rows=len(x_test),
        ranking_metric=ranking_metric,
        data_overview=data_overview,
        model_names=model_names,
        x_train=x_train,
        x_test=x_test,
        y_train=y_train,
        y_test=y_test,
        preprocessor=preprocessor,
        feature_schema=feature_schema,
    )
    job_id = create_job(job)

    return job_id, {
        "job_id": job_id,
        "problem_type": problem_type,
        "target": target,
        "features": job.features,
        "feature_schema": feature_schema,
        "train_rows": job.train_rows,
        "test_rows": job.test_rows,
        "ranking_metric": ranking_metric,
        "data_overview": data_overview,
        "models": [{"name": name} for name in model_names],
    }


def run_job_model(job_id: str, model_name: str) -> dict[str, Any]:
    job = get_job(job_id)
    if job is None:
        raise ApiError("Analysis session expired or was not found. Please start again.", 404)

    model_name = model_name.strip()
    if model_name not in job.model_names:
        raise ApiError("Model name is invalid.", 400)

    models = (
        classification_models(job.train_rows)
        if job.problem_type == "classification"
        else regression_models(job.train_rows)
    )
    match = next(((name, estimator, cost) for name, estimator, cost in models if name == model_name), None)
    if match is None:
        raise ApiError("Model name is invalid.", 400)

    name, estimator, cost_function = match
    try:
        result, pipeline = evaluate_model(
            name,
            estimator,
            cost_function,
            job.preprocessor,
            job.x_train,
            job.x_test,
            job.y_train,
            job.y_test,
            job.problem_type,
        )
    except Exception as exc:
        return {"model": name, "error": str(exc)}

    job.fitted_models[name] = pipeline
    return {"result": result}


def predict_with_job(job_id: str, model_name: str, features: dict[str, Any]) -> dict[str, Any]:
    job = get_job(job_id)
    if job is None:
        raise ApiError("Analysis session expired or was not found. Please start again.", 404)

    model_name = model_name.strip()
    if not model_name:
        raise ApiError("Model name is required.", 400)
    if model_name not in job.fitted_models:
        raise ApiError("Train this model first before making predictions.", 400)

    if not isinstance(features, dict) or not features:
        raise ApiError("Feature values are required.", 400)

    row: dict[str, Any] = {}
    for feature in job.features:
        if feature not in features:
            raise ApiError(f"Missing feature value: {feature}", 400)
        value = features[feature]
        if value is None or (isinstance(value, str) and value.strip() == ""):
            raise ApiError(f"Missing feature value: {feature}", 400)
        row[feature] = value

    frame = pd.DataFrame([row], columns=job.features)
    for item in job.feature_schema:
        name = item["name"]
        if item["type"] == "numeric":
            frame[name] = pd.to_numeric(frame[name], errors="coerce")
            if frame[name].isna().any():
                raise ApiError(f"Feature '{name}' must be numeric.", 400)
        else:
            frame[name] = frame[name].astype(str)

    pipeline = job.fitted_models[model_name]
    try:
        prediction = pipeline.predict(frame)[0]
    except Exception as exc:
        raise ApiError(f"Prediction failed: {exc}", 400) from exc

    payload: dict[str, Any] = {
        "job_id": job_id,
        "model": model_name,
        "target": job.target,
        "problem_type": job.problem_type,
        "prediction": json_safe_value(prediction),
        "features": {key: json_safe_value(value) for key, value in row.items()},
    }

    if hasattr(pipeline, "predict_proba"):
        try:
            probabilities = pipeline.predict_proba(frame)[0]
            classes = pipeline.named_steps["model"].classes_
            payload["probabilities"] = {
                str(label): rounded(float(score))
                for label, score in zip(classes, probabilities)
            }
        except Exception:
            pass

    return payload


def run_all_models(
    frame: pd.DataFrame,
    target: str,
    selected_models: list[str] | None = None,
) -> dict[str, Any]:
    job_id, start_payload = prepare_analysis(frame, target, selected_models)
    results: list[dict[str, Any]] = []
    model_errors: list[dict[str, str]] = []

    for model in start_payload["models"]:
        payload = run_job_model(job_id, model["name"])
        if "error" in payload and "result" not in payload:
            model_errors.append({"model": payload["model"], "error": payload["error"]})
        else:
            results.append(payload["result"])

    if not results:
        raise ApiError("None of the models could run on this dataset.", 422)

    problem_type = start_payload["problem_type"]
    if problem_type == "classification":
        best = max(results, key=lambda item: item["f1"])
    else:
        best = max(results, key=lambda item: item["r2"])

    return {
        "problem_type": problem_type,
        "target": start_payload["target"],
        "features": start_payload["features"],
        "train_rows": start_payload["train_rows"],
        "test_rows": start_payload["test_rows"],
        "best_model": best["model"],
        "ranking_metric": start_payload["ranking_metric"],
        "data_overview": start_payload["data_overview"],
        "results": results,
        "model_errors": model_errors,
    }
