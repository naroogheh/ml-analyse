from __future__ import annotations

import math
import os
import tempfile
import time
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from flask import Flask, jsonify, request
from sklearn.base import BaseEstimator
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import (
    AdaBoostClassifier,
    AdaBoostRegressor,
    ExtraTreesClassifier,
    ExtraTreesRegressor,
    GradientBoostingClassifier,
    GradientBoostingRegressor,
    RandomForestClassifier,
    RandomForestRegressor,
)
from sklearn.impute import SimpleImputer
from sklearn.linear_model import ElasticNet, LinearRegression, LogisticRegression, Ridge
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
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier, KNeighborsRegressor
from sklearn.pipeline import Pipeline
from sklearn.inspection import permutation_importance
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor
from werkzeug.exceptions import RequestEntityTooLarge

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024

ALLOWED_EXTENSIONS = {".xlsx", ".xls", ".csv"}
MAX_ROWS = 100_000
RANDOM_STATE = 42


@app.get("/health")
def health() -> Any:
    return jsonify({"status": "ok"})


@app.post("/columns")
def columns() -> Any:
    frame = read_uploaded_frame()
    return jsonify({"columns": frame.columns.tolist(), "rows": len(frame)})


@app.post("/data")
def data_page() -> Any:
    frame = read_uploaded_frame()
    try:
        page = max(1, int(request.form.get("page", "1")))
        per_page = int(request.form.get("per_page", "10"))
    except ValueError:
        return error("شماره صفحه یا تعداد ردیف معتبر نیست.", 400)

    if per_page not in {10, 25, 50}:
        return error("تعداد ردیف هر صفحه باید ۱۰، ۲۵ یا ۵۰ باشد.", 400)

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


@app.post("/analyze")
def analyze() -> Any:
    frame = read_uploaded_frame()
    target = request.form.get("target", "").strip()
    if not target or target not in frame.columns:
        return error("ستون هدف در فایل پیدا نشد.", 400)

    frame = frame.dropna(subset=[target]).copy()
    if len(frame) < 10:
        return error("پس از حذف مقادیر خالی ستون هدف، حداقل ۱۰ ردیف داده لازم است.", 400)

    x = frame.drop(columns=[target])
    y = frame[target]
    x = x.dropna(axis=1, how="all")
    if x.shape[1] == 0:
        return error("حداقل یک ستون ویژگی غیرخالی لازم است.", 400)

    problem_type = infer_problem_type(y)
    if problem_type == "classification" and y.nunique(dropna=True) < 2:
        return error("ستون هدف باید حداقل دو کلاس متفاوت داشته باشد.", 400)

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
    models = classification_models(len(x_train)) if problem_type == "classification" else regression_models(len(x_train))
    results: list[dict[str, Any]] = []
    model_errors: list[dict[str, str]] = []

    for model_name, estimator, cost_function in models:
        try:
            result = evaluate_model(
                model_name,
                estimator,
                cost_function,
                preprocessor,
                x_train,
                x_test,
                y_train,
                y_test,
                problem_type,
            )
            results.append(result)
        except Exception as exc:  # One unsuitable model must not cancel the report.
            model_errors.append({"model": model_name, "error": str(exc)})

    if not results:
        return error("هیچ‌یک از مدل‌ها روی این داده قابل اجرا نبودند.", 422)

    if problem_type == "classification":
        best = max(results, key=lambda item: item["f1"])
        ranking_metric = "F1 (بیشتر بهتر)"
    else:
        best = max(results, key=lambda item: item["r2"])
        ranking_metric = "R² (بیشتر بهتر)"

    return jsonify(
        {
            "problem_type": problem_type,
            "target": target,
            "features": x.columns.tolist(),
            "train_rows": len(x_train),
            "test_rows": len(x_test),
            "best_model": best["model"],
            "ranking_metric": ranking_metric,
            "data_overview": data_overview,
            "results": results,
            "model_errors": model_errors,
        }
    )


def read_uploaded_frame() -> pd.DataFrame:
    upload = request.files.get("file")
    if upload is None or not upload.filename:
        raise ApiError("فایل داده دریافت نشد.", 400)

    extension = Path(upload.filename).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise ApiError("فرمت فایل باید XLSX، XLS یا CSV باشد.", 415)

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
        raise ApiError(f"خواندن فایل ممکن نبود: {exc}", 400) from exc
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)

    if frame.empty:
        raise ApiError("فایل فاقد داده است.", 400)
    if len(frame) > MAX_ROWS:
        raise ApiError(f"حداکثر {MAX_ROWS:,} ردیف قابل پردازش است.", 413)

    frame = frame.dropna(axis=1, how="all")
    frame.columns = [str(column).strip() for column in frame.columns]
    if any(not column for column in frame.columns):
        raise ApiError("تمام ستون‌ها باید نام داشته باشند.", 400)
    if len(set(frame.columns)) != len(frame.columns):
        raise ApiError("نام ستون‌ها باید یکتا باشد.", 400)
    if frame.shape[1] < 2:
        raise ApiError("فایل باید حداقل دو ستون داشته باشد.", 400)
    return frame


def read_csv_with_fallback(path: str) -> pd.DataFrame:
    last_error: Exception | None = None
    for encoding in ("utf-8-sig", "utf-8", "cp1256", "latin1"):
        try:
            return pd.read_csv(path, encoding=encoding, sep=None, engine="python")
        except (UnicodeDecodeError, pd.errors.ParserError) as exc:
            last_error = exc
    raise ApiError(f"کدگذاری یا ساختار CSV قابل تشخیص نیست: {last_error}", 400)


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
            labels.append("سایر")
            values.append(int(counts.iloc[14:].sum()))
        target_chart = {
            "kind": "classes",
            "title": "توزیع کلاس‌های ستون هدف",
            "labels": labels,
            "values": values,
        }
    else:
        numeric_y = pd.to_numeric(y, errors="coerce").dropna()
        bin_count = min(12, max(5, int(math.sqrt(len(numeric_y)))))
        values, edges = np.histogram(numeric_y, bins=bin_count)
        labels = [f"{edges[index]:.3g} تا {edges[index + 1]:.3g}" for index in range(len(values))]
        target_chart = {
            "kind": "histogram",
            "title": "توزیع مقادیر ستون هدف",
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
    }


def build_preprocessor(x: pd.DataFrame) -> ColumnTransformer:
    numeric_columns = x.select_dtypes(include=[np.number]).columns.tolist()
    categorical_columns = x.columns.difference(numeric_columns, sort=False).tolist()

    transformers = []
    if numeric_columns:
        numeric_pipeline = Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", StandardScaler()),
            ]
        )
        transformers.append(("numeric", numeric_pipeline, numeric_columns))

    if categorical_columns:
        categorical_pipeline = Pipeline(
            [
                ("imputer", SimpleImputer(strategy="most_frequent")),
                ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
            ]
        )
        transformers.append(("categorical", categorical_pipeline, categorical_columns))

    return ColumnTransformer(transformers=transformers, remainder="drop")


def classification_models(train_size: int) -> list[tuple[str, BaseEstimator, str]]:
    neighbors = max(1, min(7, int(math.sqrt(train_size))))
    return [
        (
            "Logistic Regression",
            LogisticRegression(max_iter=2_000, random_state=RANDOM_STATE),
            "Log Loss (Cross-Entropy)",
        ),
        (
            "Random Forest",
            RandomForestClassifier(n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1),
            "Gini Impurity",
        ),
        (
            "Extra Trees",
            ExtraTreesClassifier(n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1),
            "Gini Impurity",
        ),
        (
            "Gradient Boosting",
            GradientBoostingClassifier(random_state=RANDOM_STATE),
            "Log Loss",
        ),
        (
            "AdaBoost",
            AdaBoostClassifier(n_estimators=100, random_state=RANDOM_STATE),
            "Exponential Loss",
        ),
        (
            "Decision Tree",
            DecisionTreeClassifier(max_depth=12, random_state=RANDOM_STATE),
            "Gini Impurity",
        ),
        (
            "K-Nearest Neighbors",
            KNeighborsClassifier(n_neighbors=neighbors),
            "Distance-based (بدون تابع هزینه آموزشی)",
        ),
        (
            "Support Vector Machine",
            CalibratedClassifierCV(
                SVC(random_state=RANDOM_STATE),
                ensemble=False,
            ),
            "Hinge Loss",
        ),
        (
            "Gaussian Naive Bayes",
            GaussianNB(),
            "Negative Log-Likelihood",
        ),
    ]


def regression_models(train_size: int) -> list[tuple[str, BaseEstimator, str]]:
    neighbors = max(1, min(7, int(math.sqrt(train_size))))
    return [
        ("Linear Regression", LinearRegression(), "Mean Squared Error"),
        ("Ridge Regression", Ridge(alpha=1.0), "MSE + L2 Penalty"),
        (
            "Elastic Net",
            ElasticNet(alpha=0.1, l1_ratio=0.5, max_iter=5_000, random_state=RANDOM_STATE),
            "MSE + L1/L2 Penalty",
        ),
        (
            "Random Forest",
            RandomForestRegressor(n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1),
            "Squared Error",
        ),
        (
            "Extra Trees",
            ExtraTreesRegressor(n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1),
            "Squared Error",
        ),
        (
            "Gradient Boosting",
            GradientBoostingRegressor(random_state=RANDOM_STATE),
            "Squared Error",
        ),
        (
            "AdaBoost",
            AdaBoostRegressor(n_estimators=100, random_state=RANDOM_STATE),
            "Linear Loss",
        ),
        (
            "Decision Tree",
            DecisionTreeRegressor(max_depth=12, random_state=RANDOM_STATE),
            "Squared Error",
        ),
        (
            "K-Nearest Neighbors",
            KNeighborsRegressor(n_neighbors=neighbors),
            "Distance-based (بدون تابع هزینه آموزشی)",
        ),
    ]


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
) -> dict[str, Any]:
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
    return result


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


def rounded(value: float) -> float | None:
    return round(float(value), 6) if np.isfinite(value) else None


def json_safe_value(value: Any) -> Any:
    if pd.isna(value):
        return None
    if isinstance(value, (pd.Timestamp, pd.Timedelta)):
        return str(value)
    if isinstance(value, np.generic):
        return value.item()
    if isinstance(value, (str, int, float, bool)):
        return value
    return str(value)


class ApiError(Exception):
    def __init__(self, message: str, status: int) -> None:
        super().__init__(message)
        self.message = message
        self.status = status


@app.errorhandler(ApiError)
def handle_api_error(exc: ApiError) -> Any:
    return error(exc.message, exc.status)


@app.errorhandler(RequestEntityTooLarge)
def handle_large_file(_: RequestEntityTooLarge) -> Any:
    return error("حجم فایل بیشتر از ۲۰ مگابایت است.", 413)


@app.errorhandler(Exception)
def handle_unexpected_error(exc: Exception) -> Any:
    app.logger.exception("Unexpected error")
    return error(f"خطای داخلی سرویس: {exc}", 500)


def error(message: str, status: int) -> tuple[Any, int]:
    return jsonify({"error": message}), status


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
