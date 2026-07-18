# ML Analyzer

یک رابط فارسی PHP برای بارگذاری فایل Excel/CSV و مقایسه خودکار الگوریتم‌های یادگیری ماشین.

## قابلیت‌ها

- پشتیبانی از `xlsx`، `xls` و `csv`
- انتخاب ستون هدف (`y`) در رابط کاربری
- استفاده خودکار از سایر ستون‌ها به‌عنوان ویژگی‌های `X`
- تشخیص خودکار مسئله دسته‌بندی یا رگرسیون
- مدیریت مقادیر خالی و ستون‌های متنی
- تقسیم داده به ۸۰٪ آموزش و ۲۰٪ آزمون
- نمایش تابع هزینه، معیارهای ارزیابی و زمان آموزش هر مدل

مدل‌های دسته‌بندی شامل Logistic Regression، Random Forest، Extra Trees، Gradient Boosting، AdaBoost، Decision Tree، KNN، SVM و Gaussian Naive Bayes هستند. مدل‌های رگرسیون شامل Linear Regression، Ridge، Elastic Net، Random Forest، Extra Trees، Gradient Boosting، AdaBoost، Decision Tree و KNN هستند.

## اجرا با Docker Compose

اگر Docker Desktop نصب است، کل برنامه را با یک فرمان اجرا کنید:

```powershell
docker compose up --build
```

پس از سالم شدن هر دو سرویس، برنامه در آدرس زیر در دسترس است:

```text
http://127.0.0.1:8001
```

پورت پیش‌فرض Docker برابر `8001` است و برای نمونه با `$env:WEB_PORT=8090` قابل تغییر است.

برای توقف و حذف کانتینرها:

```powershell
docker compose down
```

## اجرای تست‌ها در Docker

تست‌های API، تشخیص نوع مسئله، معیارهای مدل‌ها، نمودار داده و اهمیت ویژگی‌ها با دستور زیر اجرا می‌شوند:

```powershell
docker compose --profile test run --rm tests
```

## پیش‌نیازها

- PHP 8.1 یا جدیدتر با افزونه `curl`
- Python 3.11 یا جدیدتر

## نصب و اجرا در Windows

در PowerShell و داخل پوشه پروژه:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python ml_service.py
```

سپس در یک PowerShell دیگر:

```powershell
php -S 127.0.0.1:8000
```

مرورگر را در آدرس زیر باز کنید:

```text
http://127.0.0.1:8000
```

## نکات

- سرویس Python به‌صورت پیش‌فرض روی `127.0.0.1:5000` اجرا می‌شود.
- نشانی سرویس Python با متغیر محیطی `PYTHON_API` قابل تغییر است.
- حداکثر حجم فایل ۲۰ مگابایت و حداکثر تعداد ردیف ۱۰۰٬۰۰۰ است.
- برای داده‌های واقعی، بهتر است تعداد نمونه هر کلاس کافی و داده‌ها تمیز باشند.
