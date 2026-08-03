# ML Analyzer

An English Laravel + Python app for turning a dataset into a side-by-side machine learning comparison report — no coding required.

Upload an Excel/CSV file or pick a built-in scikit-learn dataset, choose a target column, compare algorithms, explore charts, then optionally score new rows with trained models.

## Features

### Data sources
- Upload `xlsx`, `xls`, or `csv` (max 20 MB, max 100,000 rows)
- Or use built-in sklearn datasets with no upload: Iris, Wine, Breast cancer, Digits, Diabetes, California housing

### Analysis workflow
1. **Upload / choose data** — file drop zone or sklearn dataset picker
2. **Configure** — pick learning mode, target column (`y`), and algorithms
3. **Results** — progressive per-model training with live progress
4. **Prediction** — optional step to score new feature values on trained models

### Supervised learning
- Auto-detects **classification** vs **regression** from the target column
- All other columns are used as features (`X`)
- Missing values and categorical columns are handled automatically
- 80% train / 20% test split
- Multi-select algorithms (all matching models selected by default)

**Classification:** Logistic Regression, Random Forest, Extra Trees, Gradient Boosting, AdaBoost, Decision Tree, KNN, SVM, Gaussian Naive Bayes

**Regression:** Linear Regression, Ridge, Elastic Net, Random Forest, Extra Trees, Gradient Boosting, AdaBoost, Decision Tree, KNN

### Unsupervised learning
- UI mode is available with a **Coming soon** state
- Clustering / pattern-discovery runs are not enabled yet

### Results & charts
- Data overview stays open by default while models train (tabs do not auto-switch)
- Feature-type donut, target distribution, missing-value chart
- Numeric / categorical feature distributions
- Model score, training time, and top-feature charts
- Per-model metrics, cost function, training time, and feature importance
- Overflow tab menu (`⋯`) when there are many algorithm tabs
- Collapsible panels to reduce vertical scrolling

### Prediction
- Prediction step stays closed until you open it
- Multi-model predict with a comparison table
- Best model is highlighted

## Project structure

```text
ML/
├── web/                 Laravel UI + API proxy
├── ml_service/          Python Flask/Waitress ML API
├── samples/             Sample CSV files for local tests
├── tests/               Python API tests
├── compose.yaml         Docker Compose stack
├── Dockerfile.php
├── Dockerfile.python
└── Dockerfile.test
```

### Key endpoints (Python)

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/health` | Health check |
| `GET` | `/datasets` | List built-in sklearn datasets |
| `POST` | `/columns` | Column metadata (`file` or `dataset`) |
| `POST` | `/models` | Available algorithms for a target |
| `POST` | `/data` | Paginated data preview |
| `POST` | `/analyze/start` | Prepare job + data overview |
| `POST` | `/analyze/run` | Train one model for a job |
| `POST` | `/predict` | Predict with fitted models |

Laravel proxies these under `/api/*` (for example `/api/datasets`, `/api/analyze/start`).

## Run with Docker Compose

Requires Docker Desktop.

```powershell
docker compose up --build
```

When both services are healthy, open:

```text
http://127.0.0.1:8001
```

Default web port is `8001`. Change it with:

```powershell
$env:WEB_PORT=8090
docker compose up --build
```

Live code mounts are configured for `web/` and `ml_service/`, so UI/asset and Python service changes apply without rebuilding in most cases. After Python module changes, recreate the API container if needed:

```powershell
docker compose up -d --force-recreate ml-api
```

Stop:

```powershell
docker compose down
```

## Run tests

Python API tests (columns, sklearn datasets, progressive analyze, metrics, charts, prediction):

```powershell
docker compose --profile test run --rm tests
```

Or locally with the project venv:

```powershell
python -m pytest tests -q
```

## Requirements (local run)

- PHP 8.2+ with Composer
- Python 3.11+
- Node is not required for the current static UI assets

## Install and run on Windows (without Docker)

Start the Python service:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m ml_service
```

In another PowerShell window, start Laravel:

```powershell
cd web
composer install
copy .env.example .env
php artisan key:generate
php artisan serve --host=127.0.0.1 --port=8000
```

Open:

```text
http://127.0.0.1:8000
```

Set `PYTHON_API` in `web/.env` if the Python service is not on `http://127.0.0.1:5000`.

## Configuration notes

- Python service default: `127.0.0.1:5000`
- Override with `PYTHON_API` (Docker Compose already points `web` → `http://ml-api:5000`)
- Max upload size: **20 MB**
- Max rows: **100,000**
- UI language: English (LTR)
- Static assets use cache-busting query params (`?v=filemtime`)

## Sample datasets

Local CSV samples under `samples/` (also useful for tests):

- `house_prices.csv` — regression
- `breast_cancer.csv` — classification

Built-in sklearn datasets are available directly in the UI under **Sklearn datasets**.

## Typical user flow

1. Open the app and choose **Upload file** or **Sklearn datasets**
2. Keep **Supervised** mode, select the target column, trim algorithms if needed
3. Click **Run models and compare results**
4. Explore **Data overview** charts while models finish
5. Open algorithm tabs (or `⋯` for overflow) to compare metrics
6. Optionally click **Open Prediction**, enter feature values, and compare model outputs
