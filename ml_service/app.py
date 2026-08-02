from __future__ import annotations

import json
import math
from typing import Any

from flask import Flask, jsonify, request
from werkzeug.exceptions import RequestEntityTooLarge

from ml_service.analysis import (
    list_models_for_target,
    parse_selected_models,
    predict_with_job,
    prepare_analysis,
    run_all_models,
    run_job_model,
)
from ml_service.data import resolve_frame
from ml_service.datasets import list_sklearn_datasets
from ml_service.errors import ApiError, error
from ml_service.utils import json_safe_value

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024


def selected_models_from_request() -> list[str] | None:
    values = request.form.getlist("models[]") or request.form.getlist("models")
    return parse_selected_models(values)


def features_from_request() -> dict[str, Any]:
    payload = request.get_json(silent=True)
    if isinstance(payload, dict) and isinstance(payload.get("features"), dict):
        return payload["features"]

    raw = request.form.get("features", "").strip()
    if raw:
        try:
            decoded = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise ApiError("Feature values JSON is invalid.", 400) from exc
        if not isinstance(decoded, dict):
            raise ApiError("Feature values must be an object.", 400)
        return decoded

    raise ApiError("Feature values are required.", 400)


@app.get("/health")
def health() -> Any:
    return jsonify({"status": "ok"})


@app.get("/datasets")
def datasets() -> Any:
    return jsonify({"datasets": list_sklearn_datasets()})


@app.post("/columns")
def columns() -> Any:
    frame = resolve_frame()
    return jsonify({"columns": frame.columns.tolist(), "rows": len(frame)})


@app.post("/models")
def models() -> Any:
    frame = resolve_frame()
    target = request.form.get("target", "").strip()
    return jsonify(list_models_for_target(frame, target))


@app.post("/data")
def data_page() -> Any:
    frame = resolve_frame()
    try:
        page = max(1, int(request.form.get("page", "1")))
        per_page = int(request.form.get("per_page", "10"))
    except ValueError:
        return error("Page number or page size is invalid.", 400)

    if per_page not in {10, 25, 50}:
        return error("Rows per page must be 10, 25, or 50.", 400)

    total_rows = len(frame)
    total_pages = max(1, math.ceil(total_rows / per_page))
    page = min(page, total_pages)
    start = (page - 1) * per_page
    page_frame = frame.iloc[start : start + per_page]
    rows = [
        [json_safe_value(value) for value in row]
        for row in page_frame.itertuples(index=False, name=None)
    ]
    return jsonify(
        {
            "columns": frame.columns.tolist(),
            "rows": rows,
            "page": page,
            "per_page": per_page,
            "total_rows": total_rows,
            "total_pages": total_pages,
            "start_row": start + 1,
        }
    )


@app.post("/analyze/start")
def analyze_start() -> Any:
    frame = resolve_frame()
    target = request.form.get("target", "").strip()
    _, payload = prepare_analysis(frame, target, selected_models_from_request())
    return jsonify(payload)


@app.post("/analyze/run")
def analyze_run() -> Any:
    job_id = request.form.get("job_id", "").strip()
    model_name = request.form.get("model", "").strip()
    if not job_id:
        return error("Analysis job ID is required.", 400)
    if not model_name:
        return error("Model name is required.", 400)
    return jsonify(run_job_model(job_id, model_name))


@app.post("/analyze")
def analyze() -> Any:
    frame = resolve_frame()
    target = request.form.get("target", "").strip()
    return jsonify(run_all_models(frame, target, selected_models_from_request()))


@app.post("/predict")
def predict() -> Any:
    payload = request.get_json(silent=True) or {}
    job_id = str(payload.get("job_id") or request.form.get("job_id", "")).strip()
    model_name = str(payload.get("model") or request.form.get("model", "")).strip()
    if not job_id:
        return error("Analysis job ID is required.", 400)
    if not model_name:
        return error("Model name is required.", 400)
    return jsonify(predict_with_job(job_id, model_name, features_from_request()))


@app.errorhandler(ApiError)
def handle_api_error(exc: ApiError) -> Any:
    return error(exc.message, exc.status)


@app.errorhandler(RequestEntityTooLarge)
def handle_large_file(_: RequestEntityTooLarge) -> Any:
    return error("File size exceeds 20 MB.", 413)


@app.errorhandler(Exception)
def handle_unexpected_error(exc: Exception) -> Any:
    app.logger.exception("Unexpected error")
    return error(f"Internal service error: {exc}", 500)
