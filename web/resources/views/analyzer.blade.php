<!doctype html>
<html lang="en" dir="ltr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>ML Analyzer</title>
    <meta name="description" content="Run machine learning algorithms on Excel and CSV files">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/css/select2.min.css">
    <link rel="stylesheet" href="{{ asset('assets/app.css') }}?v={{ filemtime(public_path('assets/app.css')) }}">
</head>
<body class="md-app">
    <a class="skip-link" href="#main">Skip to main content</a>
    <header class="topbar" role="banner">
        <div class="brand">
            <span class="brand-mark" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M4 17V7m5 10v-6m5 6V4m5 13V9"/></svg>
            </span>
            <div>
                <strong>ML Analyzer</strong>
                <span>Material Design</span>
            </div>
        </div>
        <span class="service-status" id="serviceStatus">
            <i aria-hidden="true"></i> Ready for upload
        </span>
    </header>

    <main id="main" class="container">
        <div id="setupIntro">
            <section class="hero">
                <span class="eyebrow">No coding required</span>
                <h1>Turn your dataset into a model comparison report</h1>
                <p>Upload an Excel or CSV file, or pick a sklearn dataset. Run supervised model comparison now — unsupervised workflows are coming soon.</p>
            </section>

            <ol class="howto" aria-label="How to use ML Analyzer">
                <li>
                    <strong>1. Choose data</strong>
                    <span>Upload your file or select a built-in sklearn dataset.</span>
                </li>
                <li>
                    <strong>2. Set the target</strong>
                    <span>Pick the column you want to predict, then keep or trim algorithms.</span>
                </li>
                <li>
                    <strong>3. Compare results</strong>
                    <span>Review charts and metrics, then optionally open Prediction.</span>
                </li>
            </ol>
        </div>

        <ol class="steps steps-four" id="stepsNav" aria-label="Analysis steps">
            <li class="active" id="step1"><span>1</span><div><strong>Upload</strong><small>Choose your data</small></div></li>
            <li id="step2"><span>2</span><div><strong>Configure</strong><small>Target + algorithms</small></div></li>
            <li id="step3"><span>3</span><div><strong>Results</strong><small>Compare &amp; explore</small></div></li>
            <li class="step-prediction" id="step4"><span>4</span><div><strong>Prediction</strong><small>Score new rows</small></div></li>
        </ol>

        <div id="setupWorkspace">
            <section class="panel is-collapsible" id="uploadPanel">
                <div class="panel-heading">
                    <button class="collapse-toggle" type="button" aria-expanded="true" aria-controls="uploadPanelBody">
                        <span class="collapse-title">
                            <span class="section-number">01</span>
                            <h2>Data source</h2>
                        </span>
                        <span class="collapse-chevron" aria-hidden="true"></span>
                    </button>
                    <span class="hint">File or sklearn dataset</span>
                </div>

                <div class="panel-body" id="uploadPanelBody">
                    <p class="guide-tip">
                        <strong>Start here.</strong>
                        Use <em>Upload file</em> for your own Excel/CSV (max 20 MB), or <em>Sklearn datasets</em> to try the app without uploading anything.
                    </p>

                    <div class="source-toggle" role="tablist" aria-label="Data source">
                        <button class="source-option active" type="button" id="sourceFileButton" data-source="file" role="tab" aria-selected="true">
                            Upload file
                        </button>
                        <button class="source-option" type="button" id="sourceDatasetButton" data-source="dataset" role="tab" aria-selected="false">
                            Sklearn datasets
                        </button>
                    </div>

                    <div id="fileSourcePanel">
                        <label class="drop-zone" id="dropZone" for="dataFile">
                            <input id="dataFile" type="file" accept=".xlsx,.xls,.csv">
                            <span class="upload-icon" aria-hidden="true">
                                <svg viewBox="0 0 24 24"><path d="M12 16V4m0 0L7 9m5-5 5 5M5 14v5h14v-5"/></svg>
                            </span>
                            <strong id="dropTitle">Drop a file here or click to browse</strong>
                            <small id="dropSubtitle">XLSX, XLS, and CSV · first row should be column names</small>
                        </label>
                        <p class="guide-tip guide-tip-quiet">
                            Tip: include a target column (the value you want to predict) plus at least one feature column.
                        </p>
                    </div>

                    <div class="dataset-source hidden" id="datasetSourcePanel">
                        <div class="field">
                            <label for="sklearnDataset">Built-in dataset</label>
                            <select id="sklearnDataset">
                                <option value="">Select a dataset</option>
                            </select>
                            <small id="sklearnDatasetHint">No upload needed. Datasets ship with scikit-learn.</small>
                        </div>
                        <p class="guide-tip guide-tip-quiet">
                            Tip: Iris / Wine / Breast cancer are classification; Diabetes / California housing are regression.
                        </p>
                    </div>

                    <p class="message" id="uploadMessage" role="alert" aria-live="polite"></p>
                </div>
            </section>

            <section class="panel is-collapsible hidden" id="configPanel">
                <div class="panel-heading">
                    <button class="collapse-toggle" type="button" aria-expanded="true" aria-controls="configPanelBody">
                        <span class="collapse-title">
                            <span class="section-number">02</span>
                            <h2>Analysis setup</h2>
                        </span>
                        <span class="collapse-chevron" aria-hidden="true"></span>
                    </button>
                    <span class="file-badge" id="fileBadge"></span>
                </div>
                <div class="panel-body" id="configPanelBody">
                    <p class="guide-tip">
                        <strong>What to do next.</strong>
                        Stay on <em>Supervised</em>, choose the target column to predict, review algorithms, then press Run.
                    </p>

                    <div class="learning-mode" role="radiogroup" aria-label="Learning mode">
                        <button
                            class="learning-option active"
                            type="button"
                            id="modeSupervisedButton"
                            data-mode="supervised"
                            role="radio"
                            aria-checked="true"
                        >
                            <strong>Supervised</strong>
                            <small>Classification &amp; regression with a target column</small>
                        </button>
                        <button
                            class="learning-option is-soon"
                            type="button"
                            id="modeUnsupervisedButton"
                            data-mode="unsupervised"
                            role="radio"
                            aria-checked="false"
                        >
                            <span class="soon-badge">Coming soon</span>
                            <strong>Unsupervised</strong>
                            <small>Clustering &amp; pattern discovery without a target</small>
                        </button>
                    </div>

                    <div class="coming-soon-banner hidden" id="unsupervisedSoonBanner" role="status">
                        <strong>Unsupervised mode is coming soon</strong>
                        <p>Clustering and dimensionality-reduction workflows will land here. Switch back to Supervised to run analysis today.</p>
                    </div>

                    <div id="supervisedSetup">
                        <div class="config-grid">
                            <div class="field">
                                <label for="targetColumn">Target column (y)</label>
                                <select id="targetColumn"></select>
                                <small>This is the value the models will try to predict. All other columns become features (X).</small>
                            </div>
                            <div class="dataset-summary" aria-label="Dataset summary">
                                <div><strong id="rowCount">—</strong><span>Rows</span></div>
                                <div><strong id="columnCount">—</strong><span>Columns</span></div>
                                <div><strong id="featureCount">—</strong><span>X features</span></div>
                            </div>
                        </div>
                        <p class="guide-tip guide-tip-quiet">
                            Tip: few unique values in the target usually means classification; many continuous values usually means regression. The app detects this automatically.
                        </p>
                        <div class="field algorithm-field">
                            <label for="algorithmSelect">Algorithms</label>
                            <select id="algorithmSelect" multiple disabled></select>
                            <small>All matching algorithms start selected. Remove any you do not want to train to save time.</small>
                        </div>
                        <button class="primary-button" id="analyzeButton" type="button">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V9m5 10V5m5 14v-7m5 7V3"/></svg>
                            <span>Run models and compare results</span>
                        </button>
                        <p class="guide-tip guide-tip-quiet">
                            After you run, setup panels hide so you can focus on results. Use <em>Edit setup</em> anytime to change the target or algorithms.
                        </p>
                        <p class="message" id="analyzeMessage" role="alert" aria-live="polite"></p>
                    </div>
                </div>
            </section>
        </div>

        <section class="run-summary is-collapsible hidden" id="runSummary" aria-live="polite">
            <div class="run-summary-main panel-heading">
                <button class="collapse-toggle" type="button" aria-expanded="true" aria-controls="runSummaryBody">
                    <span>
                        <span class="eyebrow">Running analysis</span>
                        <strong id="runSummaryTitle">Preparing results</strong>
                        <small id="runSummaryMeta"></small>
                    </span>
                    <span class="collapse-chevron" aria-hidden="true"></span>
                </button>
                <button class="ghost-button" id="editSetupButton" type="button">Edit setup</button>
            </div>
            <div class="panel-body" id="runSummaryBody">
                <p class="guide-tip">
                    <strong>While models train.</strong>
                    Stay on the <em>Data overview</em> tab to explore charts. Algorithm tabs fill in as each model finishes — they will not auto-switch.
                </p>
                <div class="processing-progress hidden" id="processingProgress">
                    <div class="progress-meta">
                        <span id="progressStage">Preparing data</span>
                        <strong id="progressPercent">0%</strong>
                    </div>
                    <div
                        class="progress-track"
                        id="progressBar"
                        role="progressbar"
                        aria-label="Approximate processing progress"
                        aria-valuemin="0"
                        aria-valuemax="100"
                        aria-valuenow="0"
                    >
                        <i id="progressFill"></i>
                    </div>
                    <small>Progress updates as models complete. Larger datasets take longer.</small>
                </div>
                <p class="message" id="runSummaryMessage" role="alert" aria-live="polite"></p>
            </div>
        </section>

        <section class="results is-collapsible hidden" id="resultsPanel">
            <div class="results-header panel-heading">
                <button class="collapse-toggle" type="button" aria-expanded="true" aria-controls="resultsPanelBody">
                    <span>
                        <span class="eyebrow">Final report</span>
                        <h2>Algorithm performance comparison</h2>
                    </span>
                    <span class="collapse-chevron" aria-hidden="true"></span>
                </button>
                <div class="problem-badge">
                    <small>Problem type</small>
                    <strong id="problemType">—</strong>
                </div>
            </div>

            <div class="panel-body" id="resultsPanelBody">
                <p class="guide-tip">
                    <strong>How to read this.</strong>
                    The cards show the top model and split sizes. Open <em>Data overview</em> for charts, then open each algorithm tab for metrics and feature importance.
                </p>
                <div class="summary-cards">
                    <article><span>Best model</span><strong id="bestModel">—</strong></article>
                    <article><span>Training rows</span><strong id="trainRows">—</strong></article>
                    <article><span>Test rows</span><strong id="testRows">—</strong></article>
                    <article><span>Ranking metric</span><strong id="rankingMetric">—</strong></article>
                </div>

                <div class="tabs-card">
                    <div class="tabs-nav" id="resultsTabs" role="tablist" aria-label="Dataset and algorithm report"></div>
                    <div class="tabs-content" id="tabPanels"></div>
                </div>
            </div>
        </section>

        <section class="prediction-gate is-collapsible hidden" id="predictionGate">
            <div class="panel-heading">
                <button class="collapse-toggle" type="button" aria-expanded="true" aria-controls="predictionGateBody">
                    <span>
                        <span class="eyebrow">Step 4</span>
                        <h2>Prediction workspace</h2>
                    </span>
                    <span class="collapse-chevron" aria-hidden="true"></span>
                </button>
            </div>
            <div class="panel-body" id="predictionGateBody">
                <p class="guide-tip">
                    <strong>Optional next step.</strong>
                    After reviewing results, open Prediction to enter feature values and see what each trained model would output.
                </p>
                <button class="predict-button" id="openPredictionButton" type="button">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 5l7 7-7 7"/></svg>
                    <span>Open Prediction</span>
                </button>
            </div>
        </section>

        <section class="prediction-panel is-collapsible hidden" id="predictionPanel">
            <div class="prediction-banner panel-heading">
                <button class="collapse-toggle" type="button" aria-expanded="true" aria-controls="predictionPanelBody">
                    <span>
                        <span class="eyebrow">Step 4</span>
                        <h2>Prediction</h2>
                        <p>Enter feature values and get predictions from one or more trained models.</p>
                    </span>
                    <span class="collapse-chevron" aria-hidden="true"></span>
                </button>
                <div class="prediction-banner-actions">
                    <div class="prediction-badge">
                        <small>Predicting</small>
                        <strong id="predictionTargetLabel">—</strong>
                    </div>
                    <button class="ghost-button" id="closePredictionButton" type="button">Close</button>
                </div>
            </div>

            <div class="panel-body" id="predictionPanelBody">
                <p class="guide-tip">
                    <strong>How prediction works.</strong>
                    1) Keep or trim models · 2) Fill every feature field · 3) Press Predict · Compare outputs in the table (Best is marked).
                </p>
                <div class="prediction-controls">
                    <div class="field">
                        <label for="predictionModel">Models</label>
                        <select id="predictionModel" multiple></select>
                        <small>All trained models are selected by default. Comparing several models helps spot disagreement.</small>
                    </div>
                </div>

                <form id="predictionForm" class="prediction-form" novalidate>
                    <div class="prediction-fields" id="predictionFields"></div>
                    <button class="predict-button" id="predictButton" type="submit">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 5l7 7-7 7"/></svg>
                        <span>Predict</span>
                    </button>
                </form>

                <p class="message" id="predictionMessage" role="alert" aria-live="polite"></p>

                <div class="prediction-result hidden" id="predictionResult">
                    <div class="prediction-result-header">
                        <div>
                            <small>Predictions</small>
                            <h3>Model comparison</h3>
                            <p id="predictionResultSummary">
                                Each row is the predicted target value for the feature inputs you entered.
                            </p>
                        </div>
                        <div class="prediction-result-meta" id="predictionResultMeta"></div>
                    </div>
                    <div class="prediction-input-summary" id="predictionInputSummary"></div>
                    <div class="table-wrap prediction-result-table-wrap">
                        <table class="prediction-result-table" id="predictionResultTable">
                            <thead>
                                <tr>
                                    <th scope="col">Model</th>
                                    <th scope="col">Predicted value</th>
                                    <th scope="col">Confidence</th>
                                    <th scope="col">Notes</th>
                                </tr>
                            </thead>
                            <tbody id="predictionResultList"></tbody>
                        </table>
                    </div>
                    <p class="prediction-result-footnote" id="predictionResultFootnote"></p>
                </div>
            </div>
        </section>
    </main>

    <footer>Data processing runs on the local Python service.</footer>
    <script src="https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/js/select2.min.js"></script>
    <script src="{{ asset('assets/app.js') }}?v={{ filemtime(public_path('assets/app.js')) }}"></script>
</body>
</html>
