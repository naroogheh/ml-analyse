const fileInput = document.querySelector("#dataFile");
const dropZone = document.querySelector("#dropZone");
const fileSourcePanel = document.querySelector("#fileSourcePanel");
const datasetSourcePanel = document.querySelector("#datasetSourcePanel");
const sourceFileButton = document.querySelector("#sourceFileButton");
const sourceDatasetButton = document.querySelector("#sourceDatasetButton");
const sklearnDataset = document.querySelector("#sklearnDataset");
const uploadPanel = document.querySelector("#uploadPanel");
const configPanel = document.querySelector("#configPanel");
const resultsPanel = document.querySelector("#resultsPanel");
const predictionPanel = document.querySelector("#predictionPanel");
const predictionGate = document.querySelector("#predictionGate");
const openPredictionButton = document.querySelector("#openPredictionButton");
const closePredictionButton = document.querySelector("#closePredictionButton");
const predictionForm = document.querySelector("#predictionForm");
const predictionModel = document.querySelector("#predictionModel");
const predictButton = document.querySelector("#predictButton");
const setupWorkspace = document.querySelector("#setupWorkspace");
const setupIntro = document.querySelector("#setupIntro");
const runSummary = document.querySelector("#runSummary");
const editSetupButton = document.querySelector("#editSetupButton");
const targetColumn = document.querySelector("#targetColumn");
const algorithmSelect = document.querySelector("#algorithmSelect");
const analyzeButton = document.querySelector("#analyzeButton");
const modeSupervisedButton = document.querySelector("#modeSupervisedButton");
const modeUnsupervisedButton = document.querySelector("#modeUnsupervisedButton");
const supervisedSetup = document.querySelector("#supervisedSetup");
const unsupervisedSoonBanner = document.querySelector("#unsupervisedSoonBanner");
let selectedFile = null;
let selectedDataset = null;
let selectedDatasetMeta = null;
let dataSourceMode = "file";
let learningMode = "supervised";
let modelsRequestId = 0;
let analysisSession = null;
let predictionReady = false;

const formatNumber = (value) => new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 4
}).format(value);

initAlgorithmSelect();
initDataSourceControls();
initLearningModeControls();
initCollapsiblePanels();
initTabsOverflowControls();
loadSklearnDatasets();

["dragenter", "dragover"].forEach(eventName => {
    dropZone.addEventListener(eventName, event => {
        event.preventDefault();
        dropZone.classList.add("dragover");
    });
});

["dragleave", "drop"].forEach(eventName => {
    dropZone.addEventListener(eventName, event => {
        event.preventDefault();
        dropZone.classList.remove("dragover");
    });
});

dropZone.addEventListener("drop", event => {
    const file = event.dataTransfer.files[0];
    if (file) {
        fileInput.files = event.dataTransfer.files;
        inspectFile(file);
    }
});

fileInput.addEventListener("change", () => {
    if (fileInput.files[0]) inspectFile(fileInput.files[0]);
});

sklearnDataset.addEventListener("change", () => {
    if (sklearnDataset.value) inspectDataset(sklearnDataset.value);
});

targetColumn.addEventListener("change", () => {
    document.querySelector("#featureCount").textContent = formatNumber(Math.max(0, targetColumn.options.length - 1));
    loadAlgorithmsForTarget();
});

analyzeButton.addEventListener("click", analyze);
editSetupButton.addEventListener("click", showSetupWorkspace);
openPredictionButton.addEventListener("click", openPredictionWorkspace);
closePredictionButton.addEventListener("click", closePredictionWorkspace);
predictionForm.addEventListener("submit", submitPrediction);

function initDataSourceControls() {
    sourceFileButton.addEventListener("click", () => switchToFileSource());
    sourceDatasetButton.addEventListener("click", () => switchToDatasetSource());
}

function initLearningModeControls() {
    modeSupervisedButton.addEventListener("click", () => setLearningMode("supervised"));
    modeUnsupervisedButton.addEventListener("click", () => setLearningMode("unsupervised"));
}

function setLearningMode(mode) {
    learningMode = mode;
    const isSupervised = mode === "supervised";
    modeSupervisedButton.classList.toggle("active", isSupervised);
    modeUnsupervisedButton.classList.toggle("active", !isSupervised);
    modeSupervisedButton.setAttribute("aria-checked", String(isSupervised));
    modeUnsupervisedButton.setAttribute("aria-checked", String(!isSupervised));
    supervisedSetup.classList.toggle("hidden", !isSupervised);
    unsupervisedSoonBanner.classList.toggle("hidden", isSupervised);
    document.querySelector("#analyzeMessage").textContent = "";
    syncAnalyzeButtonState();
}

function initCollapsiblePanels(root = document) {
    const sections = [];
    if (root !== document && root.matches?.(".is-collapsible, .nested-collapse")) {
        sections.push(root);
    }
    sections.push(...root.querySelectorAll(".is-collapsible, .nested-collapse"));

    sections.forEach(section => {
        if (section.dataset.collapseReady === "1") return;
        const toggle = section.querySelector(":scope > .panel-heading .collapse-toggle, :scope > .results-header .collapse-toggle, :scope > .run-summary-main .collapse-toggle, :scope > .prediction-banner .collapse-toggle, :scope > .collapse-toggle");
        const body = section.querySelector(":scope > .panel-body");
        if (!toggle || !body) return;
        section.dataset.collapseReady = "1";
        if (!body.id) {
            body.id = `${section.id || "section"}-body-${Math.random().toString(36).slice(2, 8)}`;
        }
        toggle.setAttribute("aria-controls", body.id);
        toggle.addEventListener("click", () => {
            setSectionCollapsed(section, !section.classList.contains("is-collapsed"));
        });
        setSectionCollapsed(section, section.classList.contains("is-collapsed"));
    });
}

function setSectionCollapsed(section, collapsed) {
    if (!section) return;
    section.classList.toggle("is-collapsed", collapsed);
    const toggle = section.querySelector(":scope > .panel-heading .collapse-toggle, :scope > .results-header .collapse-toggle, :scope > .run-summary-main .collapse-toggle, :scope > .prediction-banner .collapse-toggle, :scope > .collapse-toggle");
    if (toggle) toggle.setAttribute("aria-expanded", String(!collapsed));
}

function createCollapsibleBlock(title, contentNodes, { collapsed = false, className = "" } = {}) {
    const section = document.createElement("section");
    section.className = `nested-collapse${className ? ` ${className}` : ""}`;
    if (collapsed) section.classList.add("is-collapsed");

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "collapse-toggle";
    toggle.setAttribute("aria-expanded", String(!collapsed));
    const titleEl = document.createElement("h3");
    titleEl.textContent = title;
    const chevron = document.createElement("span");
    chevron.className = "collapse-chevron";
    chevron.setAttribute("aria-hidden", "true");
    toggle.append(titleEl, chevron);

    const body = document.createElement("div");
    body.className = "panel-body";
    contentNodes.forEach(node => {
        if (node) body.append(node);
    });

    section.append(toggle, body);
    initCollapsiblePanels(section);
    return section;
}

function applySourceModeUi(mode) {
    dataSourceMode = mode;
    const isFile = mode === "file";
    sourceFileButton.classList.toggle("active", isFile);
    sourceDatasetButton.classList.toggle("active", !isFile);
    sourceFileButton.setAttribute("aria-selected", String(isFile));
    sourceDatasetButton.setAttribute("aria-selected", String(!isFile));
    fileSourcePanel.classList.toggle("hidden", !isFile);
    datasetSourcePanel.classList.toggle("hidden", isFile);
}

function switchToFileSource() {
    applySourceModeUi("file");
    document.querySelector("#uploadMessage").textContent = "";
    selectedDataset = null;
    selectedDatasetMeta = null;
    sklearnDataset.value = "";
    if (!selectedFile) {
        configPanel.classList.add("hidden");
        clearAlgorithmSelect();
        return;
    }
    syncAnalyzeButtonState();
}

function switchToDatasetSource() {
    applySourceModeUi("dataset");
    document.querySelector("#uploadMessage").textContent = "";
    selectedFile = null;
    fileInput.value = "";
    document.querySelector("#dropTitle").textContent = "Drop a file here or click to browse";
    document.querySelector("#dropSubtitle").textContent = "XLSX, XLS, and CSV · first row should be column names";
    if (!selectedDataset) {
        configPanel.classList.add("hidden");
        clearAlgorithmSelect();
        return;
    }
    syncAnalyzeButtonState();
}

function hasDataSource() {
    return Boolean(selectedFile || selectedDataset);
}

function currentSourceLabel() {
    if (selectedDatasetMeta?.name) return selectedDatasetMeta.name;
    if (selectedDataset) return selectedDataset;
    if (selectedFile?.name) return selectedFile.name;
    return "Dataset";
}

async function loadSklearnDatasets() {
    const message = document.querySelector("#uploadMessage");
    try {
        const response = await fetch(apiUrl("datasets"), {
            headers: {
                "Accept": "application/json",
                "X-Requested-With": "XMLHttpRequest"
            }
        });
        const data = await response.json();
        if (!response.ok || data.error) {
            throw new Error(data.error || "Unable to load built-in datasets.");
        }
        const datasets = data.datasets || [];
        sklearnDataset.replaceChildren(new Option("Select a dataset", ""));
        datasets.forEach(item => {
            const option = new Option(
                `${item.name} · ${item.problem_type} · ${formatNumber(item.n_samples)} rows`,
                item.id
            );
            option.dataset.meta = JSON.stringify(item);
            sklearnDataset.append(option);
        });
    } catch (error) {
        message.textContent = error.message;
    }
}

function initAlgorithmSelect() {
    $(algorithmSelect).select2({
        width: "100%",
        placeholder: "Select algorithms",
        closeOnSelect: false,
        allowClear: true,
        disabled: true
    });
    $(algorithmSelect).on("change", syncAnalyzeButtonState);
}

function selectedAlgorithms() {
    const values = $(algorithmSelect).val();
    return Array.isArray(values) ? values : [];
}

function syncAnalyzeButtonState() {
    analyzeButton.disabled = learningMode !== "supervised"
        || !hasDataSource()
        || !targetColumn.value
        || selectedAlgorithms().length === 0;
}

function clearAlgorithmSelect() {
    modelsRequestId += 1;
    $(algorithmSelect).empty().val(null).trigger("change");
    $(algorithmSelect).prop("disabled", true);
    syncAnalyzeButtonState();
}

async function loadAlgorithmsForTarget() {
    if (!hasDataSource() || !targetColumn.value) {
        clearAlgorithmSelect();
        return;
    }

    const requestId = ++modelsRequestId;
    const message = document.querySelector("#analyzeMessage");
    message.textContent = "";
    $(algorithmSelect).prop("disabled", true);
    analyzeButton.disabled = true;

    try {
        const data = await postDataSource("models", targetColumn.value);
        if (requestId !== modelsRequestId) return;

        const names = (data.models || []).map(item => item.name);
        $(algorithmSelect).empty();
        names.forEach(name => {
            const option = new Option(name, name, true, true);
            algorithmSelect.append(option);
        });
        $(algorithmSelect).prop("disabled", names.length === 0).trigger("change");
        if (!names.length) {
            message.textContent = "No algorithms are available for this target column.";
        }
    } catch (error) {
        if (requestId !== modelsRequestId) return;
        clearAlgorithmSelect();
        message.textContent = error.message;
    } finally {
        if (requestId === modelsRequestId) syncAnalyzeButtonState();
    }
}

async function inspectFile(file) {
    const message = document.querySelector("#uploadMessage");
    const extension = file.name.split(".").pop().toLowerCase();
    message.textContent = "";

    if (!["xlsx", "xls", "csv"].includes(extension)) {
        message.textContent = "Invalid file format. Choose an XLSX, XLS, or CSV file.";
        return;
    }
    if (file.size > 20 * 1024 * 1024) {
        message.textContent = "File size exceeds 20 MB.";
        return;
    }

    applySourceModeUi("file");
    selectedFile = file;
    selectedDataset = null;
    selectedDatasetMeta = null;
    sklearnDataset.value = "";
    await inspectSource({
        label: file.name,
        subtitle: formatBytes(file.size),
        badge: file.name,
        busyLabel: "Reading columns..."
    });
}

async function inspectDataset(datasetId) {
    const message = document.querySelector("#uploadMessage");
    message.textContent = "";
    const option = [...sklearnDataset.options].find(item => item.value === datasetId);
    let meta = null;
    try {
        meta = option?.dataset.meta ? JSON.parse(option.dataset.meta) : null;
    } catch {
        meta = null;
    }

    applySourceModeUi("dataset");
    selectedFile = null;
    fileInput.value = "";
    selectedDataset = datasetId;
    selectedDatasetMeta = meta;
    await inspectSource({
        label: meta?.name || datasetId,
        subtitle: meta
            ? `${meta.problem_type} · ${formatNumber(meta.n_samples)} rows · ${formatNumber(meta.n_features)} features`
            : "Built-in scikit-learn dataset",
        badge: meta?.name || datasetId,
        busyLabel: "Loading dataset...",
        preferredTarget: meta?.default_target || "target"
    });
}

async function inspectSource({ label, subtitle, badge, busyLabel, preferredTarget = "" }) {
    const message = document.querySelector("#uploadMessage");
    analysisSession = null;
    predictionReady = false;
    clearAlgorithmSelect();
    predictionPanel.classList.add("hidden");
    predictionGate.classList.add("hidden");
    document.querySelector("#step4").classList.remove("active");
    setupWorkspace.classList.remove("hidden");
    setupIntro.classList.remove("hidden");
    runSummary.classList.add("hidden");
    document.querySelector("#main").classList.remove("results-focus");
    setBusy(true, busyLabel);
    try {
        const data = await postDataSource("columns");
        targetColumn.replaceChildren(...data.columns.map(column => {
            const option = document.createElement("option");
            option.value = column;
            option.textContent = column;
            return option;
        }));
        if (preferredTarget && data.columns.includes(preferredTarget)) {
            targetColumn.value = preferredTarget;
        } else if (data.columns.length) {
            targetColumn.value = data.columns[data.columns.length - 1];
        }
        document.querySelector("#dropTitle").textContent = label;
        document.querySelector("#dropSubtitle").textContent = subtitle;
        document.querySelector("#fileBadge").textContent = badge;
        document.querySelector("#sklearnDatasetHint").textContent = subtitle;
        document.querySelector("#rowCount").textContent = formatNumber(data.rows);
        document.querySelector("#columnCount").textContent = formatNumber(data.columns.length);
        document.querySelector("#featureCount").textContent = formatNumber(Math.max(0, data.columns.length - 1));
        configPanel.classList.remove("hidden");
        setLearningMode("supervised");
        setSectionCollapsed(uploadPanel, true);
        setSectionCollapsed(configPanel, false);
        document.querySelector("#step2").classList.add("active");
        configPanel.scrollIntoView({ behavior: "smooth", block: "center" });
        await loadAlgorithmsForTarget();
    } catch (error) {
        message.textContent = error.message;
        if (dataSourceMode === "dataset") {
            selectedDataset = null;
            selectedDatasetMeta = null;
        } else {
            selectedFile = null;
        }
    } finally {
        setBusy(false);
        syncAnalyzeButtonState();
    }
}

async function analyze() {
    if (learningMode !== "supervised") {
        document.querySelector("#analyzeMessage").textContent = "Unsupervised mode is coming soon. Switch back to Supervised to run analysis.";
        return;
    }
    if (!hasDataSource() || !targetColumn.value) return;
    const algorithms = selectedAlgorithms();
    if (!algorithms.length) {
        document.querySelector("#analyzeMessage").textContent = "Select at least one algorithm to run.";
        return;
    }

    const message = document.querySelector("#analyzeMessage");
    const summaryMessage = document.querySelector("#runSummaryMessage");
    message.textContent = "";
    summaryMessage.textContent = "";
    analyzeButton.disabled = true;
    analyzeButton.querySelector("span").textContent = "Training models...";
    document.querySelector("#serviceStatus").innerHTML = "<i aria-hidden=\"true\"></i> Processing";
    enterResultsFocus({
        title: currentSourceLabel(),
        meta: `${algorithms.length} algorithm${algorithms.length === 1 ? "" : "s"} · target: ${targetColumn.value}`
    });
    setProcessingProgress(5, "Preparing data");

    try {
        const start = await postDataSourceWithProgress("analyze/start", targetColumn.value, {
            onUpload: ratio => {
                setProcessingProgress(
                    Math.round(5 + ratio * 10),
                    selectedDataset ? "Loading dataset" : "Uploading and reading data"
                );
            },
            onProcessing: () => setProcessingProgress(15, "Preprocessing data")
        }, { models: algorithms });

        const models = start.models || [];
        if (!models.length) throw new Error("No models were found to run.");

        const state = {
            ...start,
            results: [],
            model_errors: [],
            best_model: "—"
        };
        initResultsShell(state, models);
        resultsPanel.classList.remove("hidden");
        document.querySelector("#step3").classList.add("active");
        resultsPanel.scrollIntoView({ behavior: "smooth", block: "start" });
        await paint();

        for (let index = 0; index < models.length; index += 1) {
            const modelName = models[index].name;
            const percent = Math.round((index / models.length) * 85) + 15;
            setProcessingProgress(
                percent,
                `Training: ${modelName} (${formatNumber(index + 1)} of ${formatNumber(models.length)})`
            );
            markModelTabStatus(modelName, "running");
            await paint();

            const payload = await postForm("analyze/run", {
                job_id: start.job_id,
                model: modelName
            });

            if (payload.error && !payload.result) {
                state.model_errors.push({ model: payload.model || modelName, error: payload.error });
                fillModelTabError(modelName, payload.error);
                await paint();
                continue;
            }

            state.results.push(payload.result);
            fillModelTabResult(state, payload.result);
            updateBestModel(state);
            await paint();
        }

        if (!state.results.length) {
            throw new Error("None of the models could run on this dataset.");
        }

        analysisSession = state;
        preparePredictionWorkspace(state);
        setProcessingProgress(100, "Processing completed successfully");
        document.querySelector("#runSummaryTitle").textContent = "Analysis complete";
        setSectionCollapsed(runSummary, true);
        resultsPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
        setProcessingProgress(0, "Processing failed", true);
        summaryMessage.textContent = error.message;
        message.textContent = error.message;
        analysisSession = null;
        predictionReady = false;
        predictionPanel.classList.add("hidden");
        predictionGate.classList.add("hidden");
        document.querySelector("#step4").classList.remove("active");
    } finally {
        analyzeButton.querySelector("span").textContent = "Run models and compare results";
        document.querySelector("#serviceStatus").innerHTML = "<i aria-hidden=\"true\"></i> Ready for upload";
        syncAnalyzeButtonState();
    }
}

function enterResultsFocus({ title, meta }) {
    setupIntro.classList.add("hidden");
    setupWorkspace.classList.add("hidden");
    runSummary.classList.remove("hidden");
    document.querySelector("#main").classList.add("results-focus");
    document.querySelector("#runSummaryTitle").textContent = title;
    document.querySelector("#runSummaryMeta").textContent = meta;
    document.querySelector("#runSummaryMessage").textContent = "";
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function showSetupWorkspace() {
    setupIntro.classList.remove("hidden");
    setupWorkspace.classList.remove("hidden");
    runSummary.classList.add("hidden");
    document.querySelector("#main").classList.remove("results-focus");
    setSectionCollapsed(uploadPanel, false);
    setSectionCollapsed(configPanel, false);
    configPanel.scrollIntoView({ behavior: "smooth", block: "center" });
}

function preparePredictionWorkspace(state) {
    const schema = state.feature_schema || [];
    const trainedModels = (state.results || []).map(result => result.model);
    predictionReady = Boolean(schema.length && trainedModels.length);
    predictionPanel.classList.add("hidden");
    document.querySelector("#step4").classList.remove("active");

    if (!predictionReady) {
        predictionGate.classList.add("hidden");
        return;
    }

    document.querySelector("#predictionTargetLabel").textContent = state.target;
    document.querySelector("#predictionMessage").textContent = "";
    document.querySelector("#predictionResult").classList.add("hidden");
    document.querySelector("#predictionResultList").replaceChildren();
    document.querySelector("#predictionResultMeta").replaceChildren();
    document.querySelector("#predictionInputSummary").replaceChildren();
    document.querySelector("#predictionResultFootnote").textContent = "";
    document.querySelector("#predictionResultSummary").textContent =
        "Each row is the predicted target value for the feature inputs you entered.";

    if ($(predictionModel).hasClass("select2-hidden-accessible")) {
        $(predictionModel).select2("destroy");
    }

    predictionModel.replaceChildren(...trainedModels.map(name => {
        const option = new Option(
            name === state.best_model ? `${name} (Best)` : name,
            name,
            true,
            true
        );
        return option;
    }));

    $(predictionModel).select2({
        width: "100%",
        placeholder: "Select models",
        closeOnSelect: false,
        allowClear: true
    });

    const fields = document.querySelector("#predictionFields");
    fields.replaceChildren(...schema.map(item => createPredictionField(item)));
    predictionGate.classList.remove("hidden");
}

function openPredictionWorkspace() {
    if (!predictionReady || !analysisSession) return;
    predictionGate.classList.add("hidden");
    predictionPanel.classList.remove("hidden");
    setSectionCollapsed(predictionPanel, false);
    document.querySelector("#step4").classList.add("active");
    predictionPanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function closePredictionWorkspace() {
    predictionPanel.classList.add("hidden");
    document.querySelector("#step4").classList.remove("active");
    if (predictionReady) {
        predictionGate.classList.remove("hidden");
        predictionGate.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
}

function selectedPredictionModels() {
    const values = $(predictionModel).val();
    return Array.isArray(values) ? values : [];
}

function createPredictionField(item) {
    const field = document.createElement("div");
    field.className = "field";
    const label = document.createElement("label");
    const inputId = `prediction-field-${item.name}`;
    label.setAttribute("for", inputId);
    label.textContent = item.name;

    let input;
    if (item.type === "categorical" && Array.isArray(item.choices) && item.choices.length) {
        input = document.createElement("select");
        input.append(...item.choices.map(choice => {
            const option = document.createElement("option");
            option.value = choice;
            option.textContent = choice;
            return option;
        }));
        if (item.example != null) input.value = String(item.example);
    } else {
        input = document.createElement("input");
        input.type = item.type === "numeric" ? "number" : "text";
        input.step = "any";
        if (item.example != null && item.example !== "") {
            input.value = String(item.example);
            input.placeholder = `e.g. ${item.example}`;
        }
    }

    input.id = inputId;
    input.name = item.name;
    input.required = true;
    input.dataset.featureName = item.name;
    input.dataset.featureType = item.type;
    field.append(label, input);
    return field;
}

async function submitPrediction(event) {
    event.preventDefault();
    const message = document.querySelector("#predictionMessage");
    const resultBox = document.querySelector("#predictionResult");
    const resultList = document.querySelector("#predictionResultList");
    message.textContent = "";
    resultBox.classList.add("hidden");
    resultList.replaceChildren();
    document.querySelector("#predictionResultMeta").replaceChildren();
    document.querySelector("#predictionInputSummary").replaceChildren();
    document.querySelector("#predictionResultFootnote").textContent = "";

    if (!analysisSession?.job_id) {
        message.textContent = "Run analysis first to enable predictions.";
        return;
    }

    const models = selectedPredictionModels();
    if (!models.length) {
        message.textContent = "Select at least one model.";
        return;
    }

    const features = {};
    const missing = [];
    [...document.querySelectorAll("#predictionFields [data-feature-name]")].forEach(input => {
        const name = input.dataset.featureName;
        const value = input.value;
        if (value === "" || value == null) {
            missing.push(name);
            return;
        }
        features[name] = input.dataset.featureType === "numeric" ? Number(value) : value;
    });

    if (missing.length) {
        message.textContent = `Fill in all features. Missing: ${missing.join(", ")}`;
        return;
    }

    predictButton.disabled = true;
    predictButton.querySelector("span").textContent = "Predicting...";
    try {
        const payloads = [];
        for (const modelName of models) {
            payloads.push(await postJson("predict", {
                job_id: analysisSession.job_id,
                model: modelName,
                features
            }));
        }
        renderPredictionResults(payloads, analysisSession.best_model);
        resultBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (error) {
        message.textContent = error.message;
    } finally {
        predictButton.disabled = false;
        predictButton.querySelector("span").textContent = "Predict";
    }
}

function renderPredictionResults(payloads, bestModel) {
    const resultList = document.querySelector("#predictionResultList");
    const sample = payloads[0] || {};
    const problemType = sample.problem_type || analysisSession?.problem_type || "unknown";
    const target = sample.target || analysisSession?.target || "target";
    const isClassification = problemType === "classification";
    const features = sample.features || {};

    document.querySelector("#predictionResultSummary").textContent = isClassification
        ? `Predicted class for “${target}” across ${formatNumber(payloads.length)} selected model(s). Compare values and confidence side by side.`
        : `Predicted numeric value for “${target}” across ${formatNumber(payloads.length)} selected model(s). Use the table to compare model outputs.`;

    const meta = document.querySelector("#predictionResultMeta");
    meta.replaceChildren(
        createMetaChip("Target", target),
        createMetaChip("Type", isClassification ? "Classification" : "Regression"),
        createMetaChip("Models", String(payloads.length))
    );

    const inputSummary = document.querySelector("#predictionInputSummary");
    inputSummary.replaceChildren();
    const inputTitle = document.createElement("h4");
    inputTitle.textContent = "Input features used";
    const inputText = document.createElement("p");
    const featureEntries = Object.entries(features);
    inputText.textContent = featureEntries.length
        ? featureEntries.map(([name, value]) => `${name}: ${formatPredictionCell(value)}`).join(" · ")
        : "No feature snapshot was returned with this prediction.";
    inputSummary.append(inputTitle, inputText);

    resultList.replaceChildren(...payloads.map(payload => {
        const row = document.createElement("tr");
        if (payload.model === bestModel) row.className = "is-best";

        const modelCell = document.createElement("td");
        modelCell.append(document.createTextNode(payload.model));
        if (payload.model === bestModel) {
            const badge = document.createElement("span");
            badge.className = "prediction-best-label";
            badge.textContent = "Best";
            modelCell.append(badge);
        }

        const predictionCell = document.createElement("td");
        const predictionValue = document.createElement("div");
        predictionValue.className = "predicted-value";
        predictionValue.textContent = formatPredictionCell(payload.prediction);
        predictionCell.append(predictionValue);

        const confidenceCell = document.createElement("td");
        confidenceCell.className = "confidence-cell";
        confidenceCell.textContent = formatConfidenceCell(payload, isClassification);

        const notesCell = document.createElement("td");
        notesCell.className = "notes-cell";
        notesCell.textContent = buildPredictionNote(payload, bestModel, isClassification);

        row.append(modelCell, predictionCell, confidenceCell, notesCell);
        return row;
    }));

    const uniquePredictions = new Set(payloads.map(item => String(item.prediction)));
    const footnote = document.querySelector("#predictionResultFootnote");
    if (payloads.length === 1) {
        footnote.textContent = "Only one model was scored. Select more models above to compare predictions in this table.";
    } else if (uniquePredictions.size === 1) {
        footnote.textContent = `All selected models agree on the same predicted ${isClassification ? "class" : "value"} for this input.`;
    } else {
        footnote.textContent = `Models disagree on ${formatNumber(uniquePredictions.size)} different predicted ${isClassification ? "classes" : "values"}. Prefer the Best-marked model unless domain knowledge suggests otherwise.`;
    }

    document.querySelector("#predictionResult").classList.remove("hidden");
}

function createMetaChip(label, value) {
    const chip = document.createElement("span");
    chip.textContent = `${label}: ${value}`;
    return chip;
}

function formatPredictionCell(value) {
    if (typeof value === "number") return formatNumber(value);
    if (value == null) return "—";
    return String(value);
}

function formatConfidenceCell(payload, isClassification) {
    if (!isClassification || !payload.probabilities || typeof payload.probabilities !== "object") {
        return isClassification ? "Probability unavailable" : "Not applicable for regression";
    }

    const ranked = Object.entries(payload.probabilities)
        .map(([label, score]) => [label, Number(score)])
        .sort((left, right) => right[1] - left[1]);
    if (!ranked.length) return "Probability unavailable";

    const [topLabel, topScore] = ranked[0];
    const extras = ranked.slice(1, 3)
        .map(([label, score]) => `${label} ${formatNumber(score * 100)}%`)
        .join(", ");
    return extras
        ? `${topLabel}: ${formatNumber(topScore * 100)}% (also ${extras})`
        : `${topLabel}: ${formatNumber(topScore * 100)}%`;
}

function buildPredictionNote(payload, bestModel, isClassification) {
    if (payload.model === bestModel) {
        return isClassification
            ? "Marked Best from the analysis ranking (highest F1)."
            : "Marked Best from the analysis ranking (highest R²).";
    }
    return isClassification
        ? "Trained model score for the submitted feature row."
        : "Numeric estimate for the submitted feature row.";
}

async function postJson(action, payload) {
    const response = await fetch(apiUrl(action), {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-CSRF-TOKEN": csrfToken(),
            "Accept": "application/json",
            "X-Requested-With": "XMLHttpRequest"
        },
        body: JSON.stringify(payload)
    });
    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error("Unable to read the service response.");
    }
    if (!response.ok || data.error) throw new Error(data.error || "An error occurred during processing.");
    return data;
}

function paint() {
    return new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

function csrfToken() {
    return document.querySelector('meta[name="csrf-token"]')?.content || "";
}

function apiUrl(action) {
    return `/api/${action.split("/").map(encodeURIComponent).join("/")}`;
}

async function postDataSource(action, target = "", fields = {}) {
    const body = new FormData();
    if (selectedDataset) {
        body.append("dataset", selectedDataset);
    } else if (selectedFile) {
        body.append("file", selectedFile);
    } else {
        throw new Error("Upload a data file or choose a built-in dataset.");
    }
    if (target) body.append("target", target);
    appendFormFields(body, fields);

    const response = await fetch(apiUrl(action), {
        method: "POST",
        headers: {
            "X-CSRF-TOKEN": csrfToken(),
            "Accept": "application/json",
            "X-Requested-With": "XMLHttpRequest"
        },
        body
    });
    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error("Unable to read the service response.");
    }
    if (!response.ok || data.error) throw new Error(data.error || "An error occurred during processing.");
    return data;
}

function postDataSourceWithProgress(action, target, callbacks = {}, fields = {}) {
    return new Promise((resolve, reject) => {
        const body = new FormData();
        if (selectedDataset) {
            body.append("dataset", selectedDataset);
        } else if (selectedFile) {
            body.append("file", selectedFile);
        } else {
            reject(new Error("Upload a data file or choose a built-in dataset."));
            return;
        }
        body.append("target", target);
        appendFormFields(body, fields);

        const xhr = new XMLHttpRequest();
        xhr.open("POST", apiUrl(action));
        xhr.timeout = 190000;
        xhr.responseType = "json";
        xhr.setRequestHeader("X-CSRF-TOKEN", csrfToken());
        xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
        xhr.setRequestHeader("Accept", "application/json");

        xhr.upload.addEventListener("progress", event => {
            if (event.lengthComputable) callbacks.onUpload?.(event.loaded / event.total);
        });
        xhr.upload.addEventListener("load", () => callbacks.onProcessing?.());
        xhr.addEventListener("load", () => {
            const data = xhr.response;
            if (!data || typeof data !== "object") {
                reject(new Error("Unable to read the service response."));
                return;
            }
            if (xhr.status < 200 || xhr.status >= 300 || data.error) {
                reject(new Error(data.error || "An error occurred during processing."));
                return;
            }
            resolve(data);
        });
        xhr.addEventListener("timeout", () => reject(new Error("Processing timed out.")));
        xhr.addEventListener("error", () => reject(new Error("Could not connect to the processing service.")));
        xhr.send(body);
    });
}

async function postFile(action, target = "", fields = {}) {
    return postDataSource(action, target, fields);
}

function postFileWithProgress(action, target, callbacks = {}, fields = {}) {
    return postDataSourceWithProgress(action, target, callbacks, fields);
}

function appendFormFields(body, fields = {}) {
    Object.entries(fields).forEach(([key, value]) => {
        if (Array.isArray(value)) {
            value.forEach(item => body.append(`${key}[]`, String(item)));
            return;
        }
        body.append(key, String(value));
    });
}

async function postForm(action, fields = {}) {
    const body = new FormData();
    Object.entries(fields).forEach(([key, value]) => body.append(key, String(value)));

    const response = await fetch(apiUrl(action), {
        method: "POST",
        headers: {
            "X-CSRF-TOKEN": csrfToken(),
            "Accept": "application/json",
            "X-Requested-With": "XMLHttpRequest"
        },
        body
    });
    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error("Unable to read the service response.");
    }
    if (!response.ok || (data.error && !data.result && !data.model)) {
        throw new Error(data.error || "An error occurred during processing.");
    }
    return data;
}

function setProcessingProgress(percent, stage, isError = false) {
    const panel = document.querySelector("#processingProgress");
    const normalized = Math.max(0, Math.min(100, Math.round(percent)));
    panel.classList.remove("hidden");
    panel.classList.toggle("is-error", isError);
    document.querySelector("#progressStage").textContent = stage;
    document.querySelector("#progressPercent").textContent = `${formatNumber(normalized)}%`;
    document.querySelector("#progressFill").style.width = `${normalized}%`;
    document.querySelector("#progressBar").setAttribute("aria-valuenow", String(normalized));
}

function initResultsShell(data, models = []) {
    const isClassification = data.problem_type === "classification";
    document.querySelector("#problemType").textContent = isClassification ? "Classification" : "Regression";
    document.querySelector("#bestModel").textContent = "—";
    document.querySelector("#trainRows").textContent = formatNumber(data.train_rows);
    document.querySelector("#testRows").textContent = formatNumber(data.test_rows);
    document.querySelector("#rankingMetric").textContent = data.ranking_metric;

    const tabs = document.querySelector("#resultsTabs");
    const panels = document.querySelector("#tabPanels");
    tabs.replaceChildren();
    panels.replaceChildren();
    closeTabsMoreMenu();
    addResultTab(tabs, panels, "Data overview", createOverviewPanel(data), true);

    models.forEach(model => {
        const panel = createPendingModelPanel(model.name);
        addResultTab(tabs, panels, model.name, panel, false, model.name);
        markModelTabStatus(model.name, "pending");
    });
    layoutResultTabs();
}

function createPendingModelPanel(modelName) {
    const wrapper = document.createElement("div");
    wrapper.className = "model-panel model-panel-pending";
    wrapper.dataset.modelName = modelName;
    const message = document.createElement("p");
    message.className = "empty-state";
    message.textContent = `Waiting to train ${modelName}...`;
    wrapper.append(message);
    return wrapper;
}

function findModelTab(modelName) {
    const tabs = document.querySelector("#resultsTabs");
    return [...tabs.querySelectorAll(".tab-button")].find(tab => tab.dataset.modelName === modelName) || null;
}

function findModelPanel(modelName) {
    const tab = findModelTab(modelName);
    if (!tab) return null;
    return document.getElementById(tab.getAttribute("aria-controls"));
}

function markModelTabStatus(modelName, status) {
    const tab = findModelTab(modelName);
    if (!tab) return;
    tab.classList.remove("is-pending", "is-running", "is-ready", "is-error");
    tab.classList.add(`is-${status}`);
    if (status === "running") {
        const panel = findModelPanel(modelName);
        if (panel) {
            panel.replaceChildren();
            const message = document.createElement("p");
            message.className = "empty-state";
            message.textContent = `Training ${modelName}...`;
            panel.append(message);
        }
    }
    layoutResultTabs();
}

function fillModelTabResult(data, result) {
    const isClassification = data.problem_type === "classification";
    const tab = findModelTab(result.model);
    const panel = findModelPanel(result.model);
    if (!tab || !panel) return;

    panel.replaceChildren(createModelPanel(result, isClassification));
    markModelTabStatus(result.model, "ready");
    refreshComparisonTable(data);
}

function fillModelTabError(modelName, errorMessage) {
    const tab = findModelTab(modelName);
    const panel = findModelPanel(modelName);
    if (!tab || !panel) return;

    const message = document.createElement("p");
    message.className = "empty-state error-state";
    message.textContent = errorMessage || "This model failed.";
    panel.replaceChildren(message);
    markModelTabStatus(modelName, "error");
}

function updateBestModel(data) {
    if (!data.results.length) return;
    const isClassification = data.problem_type === "classification";
    const best = data.results.reduce((current, item) => {
        if (!current) return item;
        return isClassification
            ? (item.f1 > current.f1 ? item : current)
            : (item.r2 > current.r2 ? item : current);
    }, null);
    data.best_model = best.model;
    document.querySelector("#bestModel").textContent = best.model;
    refreshComparisonTable(data);
    refreshBestBadges(data.best_model);
}

function refreshBestBadges(bestModel) {
    const tabs = document.querySelector("#resultsTabs");
    [...tabs.querySelectorAll(".tab-button")].forEach((tab, index) => {
        if (index === 0) return;
        const baseName = tab.dataset.modelName;
        if (!baseName) return;
        tab.textContent = baseName === bestModel ? `${baseName} — Best` : baseName;
    });
    layoutResultTabs();
}

function refreshComparisonTable(data) {
    const container = document.querySelector("#comparisonTable");
    if (!container) return;
    container.replaceChildren(createComparisonTable(data));
    refreshModelAnalysisCharts(data);
}

function addResultTab(tabList, panelList, title, content, selected = false, modelName = null) {
    const index = tabList.children.length;
    const tabId = `result-tab-${index}`;
    const panelId = `result-panel-${index}`;
    const button = document.createElement("button");
    button.type = "button";
    button.id = tabId;
    button.className = "tab-button";
    button.role = "tab";
    button.setAttribute("aria-controls", panelId);
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    button.textContent = title;
    if (modelName) button.dataset.modelName = modelName;

    const panel = document.createElement("section");
    panel.id = panelId;
    panel.className = "tab-panel";
    panel.role = "tabpanel";
    panel.setAttribute("aria-labelledby", tabId);
    panel.hidden = !selected;
    panel.append(content);

    button.addEventListener("click", () => selectTab(tabList, panelList, index));
    button.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const visible = visibleTabButtons(tabList);
        if (!visible.length) return;
        const currentPos = visible.indexOf(button);
        let nextButton = button;
        if (event.key === "Home") nextButton = visible[0];
        if (event.key === "End") nextButton = visible[visible.length - 1];
        if (event.key === "ArrowRight") nextButton = visible[(Math.max(currentPos, 0) + 1) % visible.length];
        if (event.key === "ArrowLeft") {
            nextButton = visible[(Math.max(currentPos, 0) - 1 + visible.length) % visible.length];
        }
        const nextIndex = [...tabList.children].indexOf(nextButton);
        selectTab(tabList, panelList, nextIndex);
        nextButton.focus();
    });

    tabList.append(button);
    panelList.append(panel);
}

function visibleTabButtons(tabList) {
    return [...tabList.querySelectorAll(".tab-button")].filter(tab => !tab.classList.contains("is-overflow-hidden"));
}

function selectTab(tabList, panelList, selectedIndex) {
    [...tabList.children].forEach((tab, index) => {
        const selected = index === selectedIndex;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panelList.children[index].hidden = !selected;
    });
    layoutResultTabs();
    closeTabsMoreMenu();
}

function layoutResultTabs() {
    const tabList = document.querySelector("#resultsTabs");
    const overflow = document.querySelector("#tabsOverflow");
    const moreButton = document.querySelector("#tabsMoreButton");
    const moreMenu = document.querySelector("#tabsMoreMenu");
    if (!tabList || !overflow || !moreButton || !moreMenu) return;

    const tabs = [...tabList.querySelectorAll(".tab-button")];
    if (!tabs.length) {
        overflow.classList.add("hidden");
        moreMenu.replaceChildren();
        return;
    }

    tabs.forEach(tab => tab.classList.remove("is-overflow-hidden"));
    overflow.classList.add("hidden");
    moreMenu.replaceChildren();
    closeTabsMoreMenu();

    const selected = tabs.find(tab => tab.getAttribute("aria-selected") === "true") || tabs[0];
    const gap = 4;
    const moreReserve = 48;
    const available = tabList.clientWidth;
    if (available <= 0) {
        requestAnimationFrame(() => {
            if (document.querySelector("#resultsTabs")?.clientWidth > 0) layoutResultTabs();
        });
        return;
    }

    const widthOf = tab => Math.ceil(tab.getBoundingClientRect().width);
    const visible = [tabs[0]];
    let used = widthOf(tabs[0]);
    const others = tabs.slice(1);
    const selectedOther = selected === tabs[0] ? null : selected;

    if (selectedOther) {
        const selectedWidth = widthOf(selectedOther);
        const roomForSelected = available - moreReserve - selectedWidth - gap;
        for (const tab of others) {
            if (tab === selectedOther) continue;
            const width = widthOf(tab);
            const nextUsed = used + gap + width;
            if (nextUsed <= roomForSelected) {
                visible.push(tab);
                used = nextUsed;
            }
        }
        visible.push(selectedOther);
    } else {
        for (let index = 0; index < others.length; index += 1) {
            const tab = others[index];
            const width = widthOf(tab);
            const nextUsed = used + gap + width;
            const remainingAfter = others.length - index - 1;
            const limit = remainingAfter > 0 ? available - moreReserve : available;
            if (nextUsed <= limit) {
                visible.push(tab);
                used = nextUsed;
            }
        }
    }

    const visibleSet = new Set(visible);
    const hidden = tabs.filter(tab => !visibleSet.has(tab));
    hidden.forEach(tab => tab.classList.add("is-overflow-hidden"));

    if (!hidden.length) {
        overflow.classList.add("hidden");
        moreMenu.replaceChildren();
        return;
    }

    overflow.classList.remove("hidden");
    moreMenu.replaceChildren(...hidden.map(tab => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "tabs-more-item";
        item.role = "menuitem";
        item.setAttribute("aria-selected", tab.getAttribute("aria-selected") || "false");
        ["is-pending", "is-running", "is-ready", "is-error"].forEach(name => {
            if (tab.classList.contains(name)) item.classList.add(name);
        });
        const label = document.createElement("span");
        label.textContent = tab.textContent;
        item.append(label);
        const status = tabStatusLabel(tab);
        if (status) {
            const badge = document.createElement("span");
            badge.className = "tabs-more-status";
            badge.textContent = status;
            item.append(badge);
        }
        item.addEventListener("click", () => {
            const index = tabs.indexOf(tab);
            const panels = document.querySelector("#tabPanels");
            selectTab(tabList, panels, index);
            tab.focus();
        });
        return item;
    }));
}

function tabStatusLabel(tab) {
    if (tab.classList.contains("is-running")) return "Running";
    if (tab.classList.contains("is-pending")) return "Waiting";
    if (tab.classList.contains("is-error")) return "Error";
    if (tab.classList.contains("is-ready")) return "Ready";
    return "";
}

function closeTabsMoreMenu() {
    const moreButton = document.querySelector("#tabsMoreButton");
    const moreMenu = document.querySelector("#tabsMoreMenu");
    if (!moreButton || !moreMenu) return;
    moreMenu.classList.add("hidden");
    moreButton.setAttribute("aria-expanded", "false");
}

function toggleTabsMoreMenu() {
    const moreButton = document.querySelector("#tabsMoreButton");
    const moreMenu = document.querySelector("#tabsMoreMenu");
    if (!moreButton || !moreMenu || moreMenu.children.length === 0) return;
    const open = moreMenu.classList.contains("hidden");
    moreMenu.classList.toggle("hidden", !open);
    moreButton.setAttribute("aria-expanded", String(open));
}

function initTabsOverflowControls() {
    const moreButton = document.querySelector("#tabsMoreButton");
    if (!moreButton || moreButton.dataset.ready === "1") return;
    moreButton.dataset.ready = "1";
    moreButton.addEventListener("click", event => {
        event.stopPropagation();
        toggleTabsMoreMenu();
    });
    document.addEventListener("click", event => {
        const overflow = document.querySelector("#tabsOverflow");
        if (!overflow || overflow.contains(event.target)) return;
        closeTabsMoreMenu();
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") closeTabsMoreMenu();
    });
    window.addEventListener("resize", () => {
        layoutResultTabs();
    });
}

function createOverviewPanel(data) {
    const wrapper = document.createElement("div");
    wrapper.className = "overview-panel";
    const overview = data.data_overview;

    const stats = document.createElement("div");
    stats.className = "mini-stats";
    [
        ["Rows", overview.rows],
        ["Features", overview.feature_count],
        ["Numeric features", overview.numeric_features],
        ["Categorical features", overview.categorical_features]
    ].forEach(([label, value]) => stats.append(createStat(label, value)));

    const dataCharts = document.createElement("div");
    dataCharts.className = "charts-grid charts-grid-3";
    dataCharts.append(
        createFeatureTypeDonut(overview),
        createBarChart(
            overview.target_chart.title,
            overview.target_chart.labels,
            overview.target_chart.values,
            "Count"
        ),
        createBarChart(
            "Missing values by feature (%)",
            overview.missing_values.map(item => item.feature),
            overview.missing_values.map(item => item.percent),
            "Percent"
        )
    );

    const extraCharts = [
        ...(overview.numeric_distributions || []),
        ...(overview.categorical_charts || [])
    ];
    const analysisNodes = [dataCharts];
    if (extraCharts.length) {
        const more = document.createElement("div");
        more.className = "charts-grid";
        extraCharts.forEach(chart => {
            more.append(createBarChart(chart.title, chart.labels, chart.values, "Count"));
        });
        analysisNodes.push(more);
    }

    const modelChartsHost = document.createElement("div");
    modelChartsHost.id = "modelAnalysisCharts";
    modelChartsHost.className = "charts-grid";
    modelChartsHost.append(createModelAnalysisCharts(data));

    const tableHost = document.createElement("div");
    tableHost.id = "comparisonTable";
    tableHost.append(createComparisonTable(data));

    wrapper.append(
        createGuideTip(
            "",
            "Charts show feature types, target distribution, and missing values. Collapse sections you do not need."
        ),
        stats,
        createCollapsibleBlock("Data analysis charts", analysisNodes, { className: "analysis-charts" }),
        createCollapsibleBlock("Model analysis charts", [modelChartsHost], { className: "analysis-charts" }),
        createCollapsibleBlock("Data table", [createDataSection(data.target, { compact: true })], { collapsed: true }),
        createCollapsibleBlock("Quick model ranking", [tableHost], { className: "comparison-block" })
    );
    return wrapper;
}

function createGuideTip(title, text, quiet = false) {
    const tip = document.createElement("p");
    tip.className = quiet ? "guide-tip guide-tip-quiet" : "guide-tip";
    if (title) {
        const strong = document.createElement("strong");
        strong.textContent = title;
        tip.append(strong, document.createTextNode(" " + text));
    } else {
        tip.textContent = text;
    }
    return tip;
}

function createFeatureTypeDonut(overview) {
    const numeric = Number(overview.numeric_features || 0);
    const categorical = Number(overview.categorical_features || 0);
    const total = Math.max(numeric + categorical, 1);
    const numericShare = (numeric / total) * 100;

    const card = document.createElement("article");
    card.className = "donut-card";
    const heading = document.createElement("h3");
    heading.textContent = overview.feature_type_chart?.title || "Feature types";
    const donut = document.createElement("div");
    donut.className = "donut";
    donut.style.setProperty("--donut-a", `${numericShare}%`);
    const legend = document.createElement("div");
    legend.className = "donut-legend";
    legend.innerHTML = `
        <div><span><i class="swatch-numeric"></i>Numeric</span><strong>${formatNumber(numeric)}</strong></div>
        <div><span><i class="swatch-categorical"></i>Categorical</span><strong>${formatNumber(categorical)}</strong></div>
    `;
    card.append(heading, donut, legend);
    return card;
}

function createModelAnalysisCharts(data) {
    const fragment = document.createDocumentFragment();
    const results = data.results || [];
    if (!results.length) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "Model charts will appear as training completes.";
        fragment.append(empty);
        return fragment;
    }

    const isClassification = data.problem_type === "classification";
    const labels = results.map(result => result.model);
    const scoreValues = results.map(result => (
        isClassification ? Number(result.f1 ?? 0) : Number(result.r2 ?? 0)
    ));
    const timeValues = results.map(result => Number(result.training_time ?? 0));

    fragment.append(
        createBarChart(
            isClassification ? "Model F1 scores" : "Model R² scores",
            labels,
            scoreValues,
            isClassification ? "Score" : "Score"
        ),
        createBarChart("Training time (seconds)", labels, timeValues, "Seconds")
    );

    if (isClassification) {
        fragment.append(createBarChart(
            "Model accuracy",
            labels,
            results.map(result => Number(result.accuracy ?? 0)),
            "Score"
        ));
    } else {
        fragment.append(createBarChart(
            "Model MAE (lower is better)",
            labels,
            results.map(result => Number(result.mae ?? 0)),
            "MAE"
        ));
    }

    const best = results.find(result => result.model === data.best_model) || results[0];
    const importance = (best?.feature_importance || []).slice(0, 8);
    if (importance.length) {
        fragment.append(createBarChart(
            `Top features — ${best.model}`,
            importance.map(item => item.feature),
            importance.map(item => Number(item.importance ?? 0)),
            "Importance"
        ));
    }

    return fragment;
}

function refreshModelAnalysisCharts(data) {
    const host = document.querySelector("#modelAnalysisCharts");
    if (!host) return;
    host.replaceChildren(createModelAnalysisCharts(data));
}

function createDataSection(target, { compact = false } = {}) {
    const section = document.createElement("section");
    section.className = "dataset-table-card";
    const header = document.createElement("div");
    header.className = "dataset-table-header";
    const title = document.createElement("div");
    if (!compact) {
        const heading = document.createElement("h3");
        heading.textContent = "Data table";
        title.append(heading);
    }
    const hint = document.createElement("p");
    hint.textContent = "The target column is highlighted.";
    title.append(hint);

    const pageSizeLabel = document.createElement("label");
    pageSizeLabel.textContent = "Rows per page";
    const pageSize = document.createElement("select");
    pageSize.setAttribute("aria-label", "Rows per page");
    [10, 25, 50].forEach(value => {
        const option = document.createElement("option");
        option.value = String(value);
        option.textContent = formatNumber(value);
        pageSize.append(option);
    });
    pageSizeLabel.append(pageSize);
    header.append(title, pageSizeLabel);

    const content = document.createElement("div");
    content.className = "dataset-table-content";
    section.append(header, content);
    pageSize.addEventListener("change", () => loadDataPage(content, target, 1, Number(pageSize.value)));
    loadDataPage(content, target, 1, Number(pageSize.value));
    return section;
}

async function loadDataPage(container, target, page, perPage) {
    const requestId = String(Number(container.dataset.requestId || 0) + 1);
    container.dataset.requestId = requestId;
    container.setAttribute("aria-busy", "true");
    const loading = document.createElement("p");
    loading.className = "empty-state";
    loading.textContent = "Loading this page...";
    container.replaceChildren(loading);

    try {
        const data = await postFile("data", "", { page, per_page: perPage });
        if (container.dataset.requestId !== requestId) return;
        renderDataPage(container, target, data);
    } catch (error) {
        if (container.dataset.requestId !== requestId) return;
        const message = document.createElement("p");
        message.className = "empty-state error-state";
        message.textContent = error.message;
        container.replaceChildren(message);
    } finally {
        if (container.dataset.requestId === requestId) container.removeAttribute("aria-busy");
    }
}

function renderDataPage(container, target, data) {
    const tableWrap = document.createElement("div");
    tableWrap.className = "table-wrap dataset-scroll";
    const table = document.createElement("table");
    table.className = "dataset-table";
    const head = document.createElement("thead");
    const headRow = document.createElement("tr");
    const rowNumberHead = document.createElement("th");
    rowNumberHead.scope = "col";
    rowNumberHead.textContent = "Row";
    headRow.append(rowNumberHead);
    data.columns.forEach(column => {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = column;
        if (column === target) {
            th.className = "target-column";
            th.title = "Target column (y)";
        }
        headRow.append(th);
    });
    head.append(headRow);

    const body = document.createElement("tbody");
    data.rows.forEach((values, rowIndex) => {
        const tr = document.createElement("tr");
        const numberCell = document.createElement("td");
        numberCell.className = "row-number";
        numberCell.textContent = formatNumber(data.start_row + rowIndex);
        tr.append(numberCell);
        values.forEach((value, columnIndex) => {
            const td = document.createElement("td");
            td.textContent = value === null ? "—" : String(value);
            if (data.columns[columnIndex] === target) td.className = "target-column";
            tr.append(td);
        });
        body.append(tr);
    });
    table.append(head, body);
    tableWrap.append(table);

    const pagination = document.createElement("nav");
    pagination.className = "pagination";
    pagination.setAttribute("aria-label", "Data table pagination");
    const previous = createPageButton("Previous", data.page <= 1, () => {
        loadDataPage(container, target, data.page - 1, data.per_page);
    });
    const status = document.createElement("span");
    status.textContent = `Page ${formatNumber(data.page)} of ${formatNumber(data.total_pages)} — ${formatNumber(data.total_rows)} rows`;
    const next = createPageButton("Next", data.page >= data.total_pages, () => {
        loadDataPage(container, target, data.page + 1, data.per_page);
    });
    pagination.append(previous, status, next);
    container.replaceChildren(tableWrap, pagination);
}

function createPageButton(label, disabled, handler) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.disabled = disabled;
    button.addEventListener("click", handler);
    return button;
}

function createStat(label, value) {
    const item = document.createElement("div");
    const strong = document.createElement("strong");
    const span = document.createElement("span");
    strong.textContent = typeof value === "number" ? formatNumber(value) : value;
    span.textContent = label;
    item.append(strong, span);
    return item;
}

function createBarChart(title, labels, values, unit) {
    const card = document.createElement("article");
    card.className = "chart-card";
    const heading = document.createElement("h3");
    heading.textContent = title;
    const chart = document.createElement("div");
    chart.className = "horizontal-chart";
    const maximum = Math.max(...values.map(Number), 0);

    if (!labels.length) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "No data to display.";
        chart.append(empty);
    }

    labels.forEach((label, index) => {
        const row = document.createElement("div");
        row.className = "bar-row";
        const rowLabel = document.createElement("span");
        rowLabel.className = "bar-label";
        rowLabel.textContent = label;
        rowLabel.title = label;
        const track = document.createElement("div");
        track.className = "bar-track";
        const fill = document.createElement("i");
        const width = maximum ? Math.max(1, Number(values[index]) / maximum * 100) : 0;
        fill.style.width = `${width}%`;
        track.append(fill);
        const value = document.createElement("strong");
        value.textContent = `${formatNumber(values[index])}${unit === "Percent" ? "%" : ""}`;
        row.append(rowLabel, track, value);
        chart.append(row);
    });
    card.append(heading, chart);
    return card;
}

function createComparisonTable(data) {
    const wrap = document.createElement("div");
    wrap.className = "table-wrap";
    const table = document.createElement("table");
    const isClassification = data.problem_type === "classification";
    const columns = isClassification
        ? [["model", "Algorithm"], ["accuracy", "Accuracy"], ["f1", "F1"], ["log_loss", "Log Loss"]]
        : [["model", "Algorithm"], ["mae", "MAE"], ["rmse", "RMSE"], ["r2", "R²"]];
    const head = document.createElement("thead");
    const headRow = document.createElement("tr");
    columns.forEach(([, label]) => {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = label;
        headRow.append(th);
    });
    head.append(headRow);
    const body = document.createElement("tbody");
    const results = data.results || [];
    if (!results.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = columns.length;
        cell.className = "empty-state";
        cell.textContent = "Model results will appear here as they complete...";
        row.append(cell);
        body.append(row);
    }
    results.forEach(result => {
        const row = document.createElement("tr");
        if (result.model === data.best_model) row.className = "best";
        columns.forEach(([key], index) => {
            const cell = document.createElement("td");
            cell.textContent = typeof result[key] === "number" ? formatNumber(result[key]) : (result[key] ?? "—");
            if (index === 0 && result.model === data.best_model) {
                const badge = document.createElement("span");
                badge.className = "best-label";
                badge.textContent = "Best";
                cell.append(badge);
            }
            row.append(cell);
        });
        body.append(row);
    });
    table.append(head, body);
    wrap.append(table);
    return wrap;
}

function createModelPanel(result, isClassification) {
    const wrapper = document.createElement("div");
    wrapper.className = "model-panel";
    const heading = document.createElement("div");
    heading.className = "model-heading";
    const title = document.createElement("div");
    const h3 = document.createElement("h3");
    h3.textContent = result.model;
    const description = document.createElement("p");
    description.textContent = `Cost function: ${result.cost_function}`;
    title.append(h3, description);
    const time = document.createElement("span");
    time.textContent = `Training time: ${formatNumber(result.training_time)} s`;
    heading.append(title, time);

    const metricGrid = document.createElement("div");
    metricGrid.className = "metric-grid";
    const metrics = isClassification
        ? [["accuracy", "Accuracy"], ["precision", "Precision"], ["recall", "Recall"], ["f1", "F1"], ["log_loss", "Log Loss"]]
        : [["mae", "MAE"], ["mse", "MSE"], ["rmse", "RMSE"], ["r2", "R²"]];
    metrics.forEach(([key, label]) => metricGrid.append(createStat(label, result[key] ?? "—")));

    const importanceHelp = document.createElement("p");
    importanceHelp.textContent = "Based on permutation importance on the test set; higher values mean stronger impact on model performance.";
    const importanceList = createImportanceList(result.feature_importance || []);

    wrapper.append(
        heading,
        metricGrid,
        createCollapsibleBlock("Important features", [importanceHelp, importanceList], { collapsed: false })
    );
    return wrapper;
}

function createImportanceList(items) {
    const list = document.createElement("ol");
    list.className = "importance-list";
    if (!items.length) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "Feature importance could not be computed for this model.";
        return empty;
    }
    items.forEach(item => {
        const row = document.createElement("li");
        const label = document.createElement("span");
        label.textContent = item.feature;
        label.title = item.feature;
        const track = document.createElement("div");
        track.className = "importance-track";
        const fill = document.createElement("i");
        fill.style.width = `${item.relative}%`;
        track.append(fill);
        const value = document.createElement("strong");
        value.textContent = formatNumber(item.importance);
        row.append(label, track, value);
        list.append(row);
    });
    return list;
}

function setBusy(busy, text = "") {
    fileInput.disabled = busy;
    if (busy) {
        document.querySelector("#dropTitle").textContent = text;
        document.querySelector("#dropSubtitle").textContent = "Please wait a moment";
    }
}

function formatBytes(bytes) {
    if (bytes < 1024) return `${formatNumber(bytes)} B`;
    if (bytes < 1024 ** 2) return `${formatNumber(bytes / 1024)} KB`;
    return `${formatNumber(bytes / 1024 ** 2)} MB`;
}
