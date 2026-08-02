# ML Analyzer

An English Laravel UI for uploading Excel/CSV files or choosing built-in scikit-learn datasets, then automatically comparing machine learning algorithms.

## Features

- Supports `xlsx`, `xls`, and `csv`, or built-in sklearn datasets (no upload required)
- Choose the target column (`y`) in the UI
- Uses all other columns as features (`X`)
- Automatically detects classification vs regression
- Handles missing values and categorical columns
- Splits data into 80% train and 20% test
- Shows cost function, evaluation metrics, and training time for each model

Built-in sklearn datasets include Iris, Wine, Breast cancer, Digits, Diabetes, and California housing.

Classification models include Logistic Regression, Random Forest, Extra Trees, Gradient Boosting, AdaBoost, Decision Tree, KNN, SVM, and Gaussian Naive Bayes. Regression models include Linear Regression, Ridge, Elastic Net, Random Forest, Extra Trees, Gradient Boosting, AdaBoost, Decision Tree, and KNN.

## Project structure

- `web/` — Laravel app (UI and API proxy)
- `ml_service/` — Python service for training and evaluating models

## Run with Docker Compose

If Docker Desktop is installed, start the full stack with:

```powershell
docker compose up --build
```

Once both services are healthy, open:

```text
http://127.0.0.1:8001
```

The default Docker port is `8001`. Change it with `$env:WEB_PORT=8090`.

Stop and remove containers:

```powershell
docker compose down
```

## Run tests in Docker

API, problem-type detection, model metrics, data charts, and feature-importance tests:

```powershell
docker compose --profile test run --rm tests
```

## Requirements

- PHP 8.2+ with Composer
- Python 3.11+

## Install and run on Windows

In PowerShell, from the project root, start the Python service:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m ml_service
```

Then in another PowerShell window, start Laravel:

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

## Notes

- The Python service runs on `127.0.0.1:5000` by default.
- Override the Python service URL with the `PYTHON_API` environment variable.
- Maximum file size is 20 MB and maximum row count is 100,000.
- For real datasets, prefer enough samples per class and clean data.
