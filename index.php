<?php
declare(strict_types=1);
?>
<!doctype html>
<html lang="fa" dir="rtl">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>تحلیل‌گر یادگیری ماشین</title>
    <meta name="description" content="اجرای خودکار الگوریتم‌های یادگیری ماشین روی فایل Excel">
    <link rel="stylesheet" href="assets/app.css">
</head>
<body>
    <a class="skip-link" href="#main">رفتن به محتوای اصلی</a>
    <header class="topbar">
        <div class="brand">
            <span class="brand-mark" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M4 17V7m5 10v-6m5 6V4m5 13V9"/></svg>
            </span>
            <div>
                <strong>ML Analyzer</strong>
                <span>تحلیل خودکار داده</span>
            </div>
        </div>
        <span class="service-status" id="serviceStatus">
            <i aria-hidden="true"></i> آماده دریافت فایل
        </span>
    </header>

    <main id="main" class="container">
        <section class="hero">
            <span class="eyebrow">بدون نیاز به کدنویسی</span>
            <h1>فایل داده را به یک گزارش مقایسه‌ای تبدیل کنید</h1>
            <p>فایل Excel یا CSV را بارگذاری کنید، ستون هدف را انتخاب کنید و نتیجه چند مدل را کنار هم ببینید.</p>
        </section>

        <ol class="steps" aria-label="مراحل تحلیل">
            <li class="active" id="step1"><span>۱</span><div><strong>بارگذاری</strong><small>انتخاب فایل داده</small></div></li>
            <li id="step2"><span>۲</span><div><strong>تنظیم داده</strong><small>تعیین ستون هدف y</small></div></li>
            <li id="step3"><span>۳</span><div><strong>نتایج</strong><small>مقایسه مدل‌ها</small></div></li>
        </ol>

        <section class="panel" id="uploadPanel">
            <div class="panel-heading">
                <div>
                    <span class="section-number">۰۱</span>
                    <h2>فایل داده</h2>
                </div>
                <span class="hint">حداکثر ۲۰ مگابایت</span>
            </div>

            <label class="drop-zone" id="dropZone" for="dataFile">
                <input id="dataFile" type="file" accept=".xlsx,.xls,.csv" required>
                <span class="upload-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24"><path d="M12 16V4m0 0L7 9m5-5 5 5M5 14v5h14v-5"/></svg>
                </span>
                <strong id="dropTitle">فایل را اینجا رها کنید یا انتخاب کنید</strong>
                <small id="dropSubtitle">فرمت‌های XLSX، XLS و CSV</small>
            </label>
            <p class="message" id="uploadMessage" role="alert" aria-live="polite"></p>
        </section>

        <section class="panel hidden" id="configPanel">
            <div class="panel-heading">
                <div>
                    <span class="section-number">۰۲</span>
                    <h2>تنظیم تحلیل</h2>
                </div>
                <span class="file-badge" id="fileBadge"></span>
            </div>
            <div class="config-grid">
                <div class="field">
                    <label for="targetColumn">ستون هدف (y)</label>
                    <select id="targetColumn"></select>
                    <small>تمام ستون‌های دیگر به‌عنوان ویژگی‌های X استفاده می‌شوند.</small>
                </div>
                <div class="dataset-summary" aria-label="خلاصه داده">
                    <div><strong id="rowCount">—</strong><span>تعداد ردیف</span></div>
                    <div><strong id="columnCount">—</strong><span>تعداد ستون</span></div>
                    <div><strong id="featureCount">—</strong><span>ویژگی X</span></div>
                </div>
            </div>
            <button class="primary-button" id="analyzeButton" type="button">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V9m5 10V5m5 14v-7m5 7V3"/></svg>
                <span>اجرای مدل‌ها و مقایسه نتایج</span>
            </button>
            <div class="processing-progress hidden" id="processingProgress" aria-live="polite">
                <div class="progress-meta">
                    <span id="progressStage">در حال آماده‌سازی داده‌ها</span>
                    <strong id="progressPercent">۰٪</strong>
                </div>
                <div
                    class="progress-track"
                    id="progressBar"
                    role="progressbar"
                    aria-label="پیشرفت تقریبی پردازش داده"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-valuenow="0"
                >
                    <i id="progressFill"></i>
                </div>
                <small>درصد آموزش مدل‌ها تقریبی است و پس از دریافت نتیجه به ۱۰۰٪ می‌رسد.</small>
            </div>
            <p class="message" id="analyzeMessage" role="alert" aria-live="polite"></p>
        </section>

        <section class="results hidden" id="resultsPanel">
            <div class="results-header">
                <div>
                    <span class="eyebrow">گزارش نهایی</span>
                    <h2>مقایسه عملکرد الگوریتم‌ها</h2>
                </div>
                <div class="problem-badge">
                    <small>نوع مسئله</small>
                    <strong id="problemType">—</strong>
                </div>
            </div>

            <div class="summary-cards">
                <article><span>بهترین مدل</span><strong id="bestModel">—</strong></article>
                <article><span>داده آموزش</span><strong id="trainRows">—</strong></article>
                <article><span>داده آزمون</span><strong id="testRows">—</strong></article>
                <article><span>معیار رتبه‌بندی</span><strong id="rankingMetric">—</strong></article>
            </div>

            <div class="tabs-card">
                <div class="tabs-nav" id="resultsTabs" role="tablist" aria-label="گزارش داده و الگوریتم‌ها"></div>
                <div class="tabs-content" id="tabPanels"></div>
            </div>
        </section>
    </main>

    <footer>پردازش داده در سرویس محلی Python انجام می‌شود.</footer>
    <script src="assets/app.js"></script>
</body>
</html>
