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
        ({"file": (BytesIO(b"hello"), "data.txt")}, 415, "فرمت"),
        (
            {"file": sample_upload("house_prices.csv"), "target": "missing_column"},
            400,
            "ستون هدف",
        ),
    ],
)
def test_invalid_requests_return_clear_errors(client, data, expected_status, message_fragment):
    response = client.post("/analyze", data=data, content_type="multipart/form-data")

    assert response.status_code == expected_status
    assert message_fragment in response.get_json()["error"]
