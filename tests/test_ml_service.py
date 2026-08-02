from __future__ import annotations

from io import BytesIO
from pathlib import Path

import pytest

from ml_service import app


SAMPLES_DIR = Path(__file__).resolve().parents[1] / "samples"


@pytest.fixture()
def client():
    app.config.update(TESTING=True)
    with app.test_client() as test_client:
        yield test_client


def sample_upload(filename: str) -> tuple[BytesIO, str]:
    return BytesIO((SAMPLES_DIR / filename).read_bytes()), filename


def test_health_endpoint(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.get_json() == {"status": "ok"}


def test_datasets_lists_sklearn_builtins(client):
    response = client.get("/datasets")
    payload = response.get_json()

    assert response.status_code == 200
    ids = {item["id"] for item in payload["datasets"]}
    assert {"iris", "wine", "breast_cancer", "diabetes", "digits", "california_housing"} <= ids


def test_columns_from_sklearn_dataset(client):
    response = client.post(
        "/columns",
        data={"dataset": "iris"},
        content_type="multipart/form-data",
    )
    payload = response.get_json()

    assert response.status_code == 200, payload
    assert payload["rows"] == 150
    assert payload["columns"][-1] == "target"
    assert "sepal length (cm)" in payload["columns"]


def test_progressive_analysis_from_sklearn_dataset(client):
    start_response = client.post(
        "/analyze/start",
        data={
            "dataset": "iris",
            "target": "target",
            "models": '["Logistic Regression"]',
        },
        content_type="multipart/form-data",
    )
    start = start_response.get_json()
    assert start_response.status_code == 200, start
    assert start["problem_type"] == "classification"
    assert start["job_id"]
    assert start["models"][0]["name"] == "Logistic Regression"

    run_response = client.post(
        "/analyze/run",
        data={"job_id": start["job_id"], "model": "Logistic Regression"},
        content_type="multipart/form-data",
    )
    payload = run_response.get_json()
    assert run_response.status_code == 200, payload
    assert payload["result"]["model"] == "Logistic Regression"
    assert 0 <= payload["result"]["f1"] <= 1


def test_columns_rejects_file_and_dataset_together(client):
    response = client.post(
        "/columns",
        data={
            "dataset": "iris",
            "file": sample_upload("house_prices.csv"),
        },
        content_type="multipart/form-data",
    )
    payload = response.get_json()
    assert response.status_code == 400
    assert "either" in payload["error"].lower()


def test_columns_returns_dataset_metadata(client):
    response = client.post(
        "/columns",
        data={"file": sample_upload("house_prices.csv")},
        content_type="multipart/form-data",
    )

    payload = response.get_json()
    assert response.status_code == 200
    assert payload["rows"] == 48
    assert payload["columns"][-1] == "price_million_toman"
    assert len(payload["columns"]) == 9


def test_data_endpoint_returns_requested_page(client):
    response = client.post(
        "/data",
        data={
            "file": sample_upload("house_prices.csv"),
            "page": "2",
            "per_page": "10",
        },
        content_type="multipart/form-data",
    )

    payload = response.get_json()
    assert response.status_code == 200
    assert payload["page"] == 2
    assert payload["total_pages"] == 5
    assert payload["total_rows"] == 48
    assert payload["start_row"] == 11
    assert len(payload["rows"]) == 10
    assert payload["columns"][-1] == "price_million_toman"


def test_regression_analysis_returns_models_metrics_and_importance(client):
    response = client.post(
        "/analyze",
        data={
            "file": sample_upload("house_prices.csv"),
            "target": "price_million_toman",
        },
        content_type="multipart/form-data",
    )

    payload = response.get_json()
    assert response.status_code == 200, payload
    assert payload["problem_type"] == "regression"
    assert len(payload["results"]) == 9
    assert payload["best_model"] in {result["model"] for result in payload["results"]}
    assert payload["data_overview"]["feature_count"] == 8

    for result in payload["results"]:
        assert {"mae", "mse", "rmse", "r2", "cost_function"} <= result.keys()
        assert result["training_time"] >= 0
        assert 1 <= len(result["feature_importance"]) <= 8
        assert {"feature", "importance", "relative"} <= result["feature_importance"][0].keys()


def test_progressive_regression_runs_models_one_by_one(client):
    start_response = client.post(
        "/analyze/start",
        data={
            "file": sample_upload("house_prices.csv"),
            "target": "price_million_toman",
        },
        content_type="multipart/form-data",
    )
    start = start_response.get_json()
    assert start_response.status_code == 200, start
    assert start["problem_type"] == "regression"
    assert start["job_id"]
    assert len(start["models"]) == 9

    results = []
    for model in start["models"]:
        run_response = client.post(
            "/analyze/run",
            data={"job_id": start["job_id"], "model": model["name"]},
            content_type="multipart/form-data",
        )
        payload = run_response.get_json()
        assert run_response.status_code == 200, payload
        assert "result" in payload
        results.append(payload["result"])

    assert len(results) == 9
    assert all("r2" in result for result in results)


def test_progressive_classification_runs_models_one_by_one(client):
    start_response = client.post(
        "/analyze/start",
        data={
            "file": sample_upload("breast_cancer.csv"),
            "target": "diagnosis",
        },
        content_type="multipart/form-data",
    )
    start = start_response.get_json()
    assert start_response.status_code == 200, start
    assert start["problem_type"] == "classification"
    assert start["data_overview"]["target_chart"]["kind"] == "classes"

    first = start["models"][0]["name"]
    run_response = client.post(
        "/analyze/run",
        data={"job_id": start["job_id"], "model": first},
        content_type="multipart/form-data",
    )
    payload = run_response.get_json()
    assert run_response.status_code == 200, payload
    assert payload["result"]["model"] == first
    assert 0 <= payload["result"]["f1"] <= 1


def test_analyze_run_rejects_unknown_job(client):
    response = client.post(
        "/analyze/run",
        data={"job_id": "missing", "model": "Linear Regression"},
        content_type="multipart/form-data",
    )
    assert response.status_code == 404
    error = response.get_json()["error"].lower()
    assert "expired" in error or "not found" in error


def test_classification_analysis_returns_models_metrics_and_balanced_chart(client):
    response = client.post(
        "/analyze",
        data={
            "file": sample_upload("breast_cancer.csv"),
            "target": "diagnosis",
        },
        content_type="multipart/form-data",
    )

    payload = response.get_json()
    assert response.status_code == 200, payload
    assert payload["problem_type"] == "classification"
    assert len(payload["results"]) == 9
    assert payload["data_overview"]["target_chart"]["kind"] == "classes"
    assert sorted(payload["data_overview"]["target_chart"]["values"]) == [24, 24]

    for result in payload["results"]:
        assert {"accuracy", "precision", "recall", "f1", "log_loss"} <= result.keys()
        assert 0 <= result["accuracy"] <= 1
        assert 0 <= result["f1"] <= 1
        assert result["feature_importance"]


@pytest.mark.parametrize(
    ("data", "expected_status", "message_fragment"),
    [
        ({"file": (BytesIO(b"hello"), "data.txt")}, 415, "format"),
        (
            {"file": sample_upload("house_prices.csv"), "target": "missing_column"},
            400,
            "Target column",
        ),
    ],
)
def test_invalid_requests_return_clear_errors(client, data, expected_status, message_fragment):
    response = client.post("/analyze", data=data, content_type="multipart/form-data")

    assert response.status_code == expected_status
    assert message_fragment in response.get_json()["error"]


def test_models_endpoint_returns_algorithms_for_target(client):
    response = client.post(
        "/models",
        data={
            "file": sample_upload("house_prices.csv"),
            "target": "price_million_toman",
        },
        content_type="multipart/form-data",
    )

    payload = response.get_json()
    assert response.status_code == 200, payload
    assert payload["problem_type"] == "regression"
    assert len(payload["models"]) == 9
    assert payload["models"][0]["name"] == "Linear Regression"


def test_analyze_start_respects_selected_models(client):
    response = client.post(
        "/analyze/start",
        data={
            "file": sample_upload("house_prices.csv"),
            "target": "price_million_toman",
            "models": ["Ridge Regression", "Elastic Net"],
        },
        content_type="multipart/form-data",
    )

    payload = response.get_json()
    assert response.status_code == 200, payload
    assert [model["name"] for model in payload["models"]] == ["Ridge Regression", "Elastic Net"]
    assert payload["feature_schema"]
    assert payload["feature_schema"][0]["name"]


def test_predict_returns_value_for_trained_model(client):
    start_response = client.post(
        "/analyze/start",
        data={
            "file": sample_upload("house_prices.csv"),
            "target": "price_million_toman",
            "models": ["Linear Regression"],
        },
        content_type="multipart/form-data",
    )
    start = start_response.get_json()
    assert start_response.status_code == 200, start

    run_response = client.post(
        "/analyze/run",
        data={"job_id": start["job_id"], "model": "Linear Regression"},
        content_type="multipart/form-data",
    )
    assert run_response.status_code == 200, run_response.get_json()

    features = {
        item["name"]: item["example"]
        for item in start["feature_schema"]
        if item["example"] is not None
    }
    predict_response = client.post(
        "/predict",
        json={
            "job_id": start["job_id"],
            "model": "Linear Regression",
            "features": features,
        },
    )
    payload = predict_response.get_json()
    assert predict_response.status_code == 200, payload
    assert payload["model"] == "Linear Regression"
    assert payload["target"] == "price_million_toman"
    assert isinstance(payload["prediction"], (int, float))
