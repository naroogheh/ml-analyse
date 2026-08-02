from __future__ import annotations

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


def prepare_analysis(frame: pd.DataFrame, target: str) -> tuple[str, dict[str, Any]]:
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
    models = (
        classification_models(len(x_train))
        if problem_type == "classification"
        else regression_models(len(x_train))
    )
    model_names = [name for name, _, _ in models]
    ranking_metric = "F1 (higher is better)" if problem_type == "classification" else "R² (higher is better)"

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
    )
    job_id = create_job(job)

    return job_id, {
        "job_id": job_id,
        "problem_type": problem_type,
        "target": target,
        "features": job.features,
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
        result = evaluate_model(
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

    return {"result": result}


def run_all_models(frame: pd.DataFrame, target: str) -> dict[str, Any]:
    job_id, start_payload = prepare_analysis(frame, target)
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
