from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field
from typing import Any

import pandas as pd
from sklearn.compose import ColumnTransformer


JOB_TTL_SECONDS = 30 * 60


@dataclass
class AnalysisJob:
    problem_type: str
    target: str
    features: list[str]
    train_rows: int
    test_rows: int
    ranking_metric: str
    data_overview: dict[str, Any]
    model_names: list[str]
    x_train: pd.DataFrame
    x_test: pd.DataFrame
    y_train: pd.Series
    y_test: pd.Series
    preprocessor: ColumnTransformer
    feature_schema: list[dict[str, Any]] = field(default_factory=list)
    fitted_models: dict[str, Any] = field(default_factory=dict)
    created_at: float = field(default_factory=time.monotonic)


_jobs: dict[str, AnalysisJob] = {}
_lock = threading.Lock()


def create_job(job: AnalysisJob) -> str:
    cleanup_expired_jobs()
    job_id = uuid.uuid4().hex
    with _lock:
        _jobs[job_id] = job
    return job_id


def get_job(job_id: str) -> AnalysisJob | None:
    cleanup_expired_jobs()
    with _lock:
        return _jobs.get(job_id)


def cleanup_expired_jobs() -> None:
    cutoff = time.monotonic() - JOB_TTL_SECONDS
    with _lock:
        expired = [key for key, job in _jobs.items() if job.created_at < cutoff]
        for key in expired:
            del _jobs[key]
