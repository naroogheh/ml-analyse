const fileInput = document.querySelector("#dataFile");
const dropZone = document.querySelector("#dropZone");
const uploadPanel = document.querySelector("#uploadPanel");
const configPanel = document.querySelector("#configPanel");
const resultsPanel = document.querySelector("#resultsPanel");
const targetColumn = document.querySelector("#targetColumn");
const analyzeButton = document.querySelector("#analyzeButton");
let selectedFile = null;

const faNumber = (value) => new Intl.NumberFormat("fa-IR", {
    maximumFractionDigits: 4
}).format(value);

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

targetColumn.addEventListener("change", () => {
    document.querySelector("#featureCount").textContent = faNumber(Math.max(0, targetColumn.options.length - 1));
});

analyzeButton.addEventListener("click", analyze);

async function inspectFile(file) {
    const message = document.querySelector("#uploadMessage");
    const extension = file.name.split(".").pop().toLowerCase();
    message.textContent = "";

    if (!["xlsx", "xls", "csv"].includes(extension)) {
        message.textContent = "فرمت فایل معتبر نیست. فایل XLSX، XLS یا CSV انتخاب کنید.";
        return;
    }
    if (file.size > 20 * 1024 * 1024) {
        message.textContent = "حجم فایل بیشتر از ۲۰ مگابایت است.";
        return;
    }

    selectedFile = file;
    setBusy(true, "در حال خواندن ستون‌ها...");
    try {
        const data = await postFile("columns");
        targetColumn.replaceChildren(...data.columns.map(column => {
            const option = document.createElement("option");
            option.value = column;
            option.textContent = column;
            return option;
        }));
        document.querySelector("#dropTitle").textContent = file.name;
        document.querySelector("#dropSubtitle").textContent = formatBytes(file.size);
        document.querySelector("#fileBadge").textContent = file.name;
        document.querySelector("#rowCount").textContent = faNumber(data.rows);
        document.querySelector("#columnCount").textContent = faNumber(data.columns.length);
        document.querySelector("#featureCount").textContent = faNumber(Math.max(0, data.columns.length - 1));
        configPanel.classList.remove("hidden");
        document.querySelector("#step2").classList.add("active");
        configPanel.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (error) {
        message.textContent = error.message;
    } finally {
        setBusy(false);
    }
}

async function analyze() {
    if (!selectedFile || !targetColumn.value) return;
    const message = document.querySelector("#analyzeMessage");
    let progress = 2;
    let progressTimer = null;
    message.textContent = "";
    analyzeButton.disabled = true;
    analyzeButton.querySelector("span").textContent = "مدل‌ها در حال آموزش هستند...";
    document.querySelector("#serviceStatus").innerHTML = "<i aria-hidden=\"true\"></i> در حال پردازش";
    setProcessingProgress(progress, "در حال آماده‌سازی فایل");

    try {
        const data = await postFileWithProgress("analyze", targetColumn.value, {
            onUpload: ratio => {
                progress = Math.max(progress, Math.round(5 + ratio * 15));
                setProcessingProgress(progress, "در حال ارسال و خواندن داده‌ها");
            },
            onProcessing: () => {
                progress = Math.max(progress, 22);
                setProcessingProgress(progress, "در حال پیش‌پردازش و آموزش مدل‌ها");
                progressTimer = window.setInterval(() => {
                    const increment = progress < 45 ? 3 : progress < 75 ? 2 : 1;
                    progress = Math.min(92, progress + increment);
                    const stage = progress < 45
                        ? "در حال پاک‌سازی و آماده‌سازی داده‌ها"
                        : progress < 78
                            ? "در حال آموزش الگوریتم‌ها"
                            : "در حال محاسبه معیارها و اهمیت ویژگی‌ها";
                    setProcessingProgress(progress, stage);
                }, 700);
            }
        });
        window.clearInterval(progressTimer);
        setProcessingProgress(100, "پردازش با موفقیت کامل شد");
        renderResults(data);
        resultsPanel.classList.remove("hidden");
        document.querySelector("#step3").classList.add("active");
        resultsPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
        window.clearInterval(progressTimer);
        setProcessingProgress(progress, "پردازش ناموفق بود", true);
        message.textContent = error.message;
    } finally {
        analyzeButton.disabled = false;
        analyzeButton.querySelector("span").textContent = "اجرای مدل‌ها و مقایسه نتایج";
        document.querySelector("#serviceStatus").innerHTML = "<i aria-hidden=\"true\"></i> آماده دریافت فایل";
    }
}

async function postFile(action, target = "", fields = {}) {
    const body = new FormData();
    body.append("file", selectedFile);
    if (target) body.append("target", target);
    Object.entries(fields).forEach(([key, value]) => body.append(key, String(value)));

    const response = await fetch(`api.php?action=${encodeURIComponent(action)}`, {
        method: "POST",
        body
    });
    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error("پاسخ سرویس قابل خواندن نیست.");
    }
    if (!response.ok || data.error) throw new Error(data.error || "خطایی در پردازش رخ داد.");
    return data;
}

function postFileWithProgress(action, target, callbacks = {}) {
    return new Promise((resolve, reject) => {
        const body = new FormData();
        body.append("file", selectedFile);
        body.append("target", target);

        const xhr = new XMLHttpRequest();
        xhr.open("POST", `api.php?action=${encodeURIComponent(action)}`);
        xhr.timeout = 190000;
        xhr.responseType = "json";

        xhr.upload.addEventListener("progress", event => {
            if (event.lengthComputable) callbacks.onUpload?.(event.loaded / event.total);
        });
        xhr.upload.addEventListener("load", () => callbacks.onProcessing?.());
        xhr.addEventListener("load", () => {
            const data = xhr.response;
            if (!data || typeof data !== "object") {
                reject(new Error("پاسخ سرویس قابل خواندن نیست."));
                return;
            }
            if (xhr.status < 200 || xhr.status >= 300 || data.error) {
                reject(new Error(data.error || "خطایی در پردازش رخ داد."));
                return;
            }
            resolve(data);
        });
        xhr.addEventListener("timeout", () => reject(new Error("زمان پردازش بیش از حد مجاز شد.")));
        xhr.addEventListener("error", () => reject(new Error("ارتباط با سرویس پردازش برقرار نشد.")));
        xhr.send(body);
    });
}

function setProcessingProgress(percent, stage, isError = false) {
    const panel = document.querySelector("#processingProgress");
    const normalized = Math.max(0, Math.min(100, Math.round(percent)));
    panel.classList.remove("hidden");
    panel.classList.toggle("is-error", isError);
    document.querySelector("#progressStage").textContent = stage;
    document.querySelector("#progressPercent").textContent = `${faNumber(normalized)}٪`;
    document.querySelector("#progressFill").style.width = `${normalized}%`;
    document.querySelector("#progressBar").setAttribute("aria-valuenow", String(normalized));
}

function renderResults(data) {
    const isClassification = data.problem_type === "classification";
    document.querySelector("#problemType").textContent = isClassification ? "دسته‌بندی" : "رگرسیون";
    document.querySelector("#bestModel").textContent = data.best_model;
    document.querySelector("#trainRows").textContent = faNumber(data.train_rows);
    document.querySelector("#testRows").textContent = faNumber(data.test_rows);
    document.querySelector("#rankingMetric").textContent = data.ranking_metric;

    const tabs = document.querySelector("#resultsTabs");
    const panels = document.querySelector("#tabPanels");
    tabs.replaceChildren();
    panels.replaceChildren();

    addResultTab(tabs, panels, "نمای کلی داده‌ها", createOverviewPanel(data), true);
    data.results.forEach(result => {
        const title = result.model === data.best_model ? `${result.model} — بهترین` : result.model;
        addResultTab(tabs, panels, title, createModelPanel(result, isClassification));
    });
}

function addResultTab(tabList, panelList, title, content, selected = false) {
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
        const count = tabList.children.length;
        let nextIndex = index;
        if (event.key === "Home") nextIndex = 0;
        if (event.key === "End") nextIndex = count - 1;
        if (event.key === "ArrowLeft") nextIndex = (index + 1) % count;
        if (event.key === "ArrowRight") nextIndex = (index - 1 + count) % count;
        selectTab(tabList, panelList, nextIndex);
        tabList.children[nextIndex].focus();
    });

    tabList.append(button);
    panelList.append(panel);
}

function selectTab(tabList, panelList, selectedIndex) {
    [...tabList.children].forEach((tab, index) => {
        const selected = index === selectedIndex;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panelList.children[index].hidden = !selected;
    });
}

function createOverviewPanel(data) {
    const wrapper = document.createElement("div");
    wrapper.className = "overview-panel";
    const overview = data.data_overview;

    const stats = document.createElement("div");
    stats.className = "mini-stats";
    [
        ["تعداد ردیف", overview.rows],
        ["تعداد ویژگی", overview.feature_count],
        ["ویژگی عددی", overview.numeric_features],
        ["ویژگی متنی", overview.categorical_features]
    ].forEach(([label, value]) => stats.append(createStat(label, value)));

    const charts = document.createElement("div");
    charts.className = "charts-grid";
    charts.append(
        createBarChart(
            overview.target_chart.title,
            overview.target_chart.labels,
            overview.target_chart.values,
            "تعداد"
        ),
        createBarChart(
            "درصد مقادیر خالی ویژگی‌ها",
            overview.missing_values.map(item => item.feature),
            overview.missing_values.map(item => item.percent),
            "درصد"
        )
    );

    const comparison = document.createElement("div");
    comparison.className = "comparison-block";
    const heading = document.createElement("h3");
    heading.textContent = "رتبه‌بندی سریع مدل‌ها";
    comparison.append(heading, createComparisonTable(data));
    wrapper.append(stats, charts, createDataSection(data.target), comparison);
    return wrapper;
}

function createDataSection(target) {
    const section = document.createElement("section");
    section.className = "dataset-table-card";
    const header = document.createElement("div");
    header.className = "dataset-table-header";
    const title = document.createElement("div");
    const heading = document.createElement("h3");
    heading.textContent = "جدول داده‌ها";
    const hint = document.createElement("p");
    hint.textContent = "ستون هدف با رنگ متفاوت مشخص شده است.";
    title.append(heading, hint);

    const pageSizeLabel = document.createElement("label");
    pageSizeLabel.textContent = "ردیف در صفحه";
    const pageSize = document.createElement("select");
    pageSize.setAttribute("aria-label", "تعداد ردیف در هر صفحه");
    [10, 25, 50].forEach(value => {
        const option = document.createElement("option");
        option.value = String(value);
        option.textContent = faNumber(value);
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
    loading.textContent = "در حال دریافت داده‌های این صفحه...";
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
    rowNumberHead.textContent = "ردیف";
    headRow.append(rowNumberHead);
    data.columns.forEach(column => {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = column;
        if (column === target) {
            th.className = "target-column";
            th.title = "ستون هدف (y)";
        }
        headRow.append(th);
    });
    head.append(headRow);

    const body = document.createElement("tbody");
    data.rows.forEach((values, rowIndex) => {
        const tr = document.createElement("tr");
        const numberCell = document.createElement("td");
        numberCell.className = "row-number";
        numberCell.textContent = faNumber(data.start_row + rowIndex);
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
    pagination.setAttribute("aria-label", "صفحه‌بندی جدول داده‌ها");
    const previous = createPageButton("صفحه قبل", data.page <= 1, () => {
        loadDataPage(container, target, data.page - 1, data.per_page);
    });
    const status = document.createElement("span");
    status.textContent = `صفحه ${faNumber(data.page)} از ${faNumber(data.total_pages)} — ${faNumber(data.total_rows)} ردیف`;
    const next = createPageButton("صفحه بعد", data.page >= data.total_pages, () => {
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
    strong.textContent = typeof value === "number" ? faNumber(value) : value;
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
        empty.textContent = "داده‌ای برای نمایش وجود ندارد.";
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
        value.textContent = `${faNumber(values[index])}${unit === "درصد" ? "٪" : ""}`;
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
        ? [["model", "الگوریتم"], ["accuracy", "Accuracy"], ["f1", "F1"], ["log_loss", "Log Loss"]]
        : [["model", "الگوریتم"], ["mae", "MAE"], ["rmse", "RMSE"], ["r2", "R²"]];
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
    data.results.forEach(result => {
        const row = document.createElement("tr");
        if (result.model === data.best_model) row.className = "best";
        columns.forEach(([key], index) => {
            const cell = document.createElement("td");
            cell.textContent = typeof result[key] === "number" ? faNumber(result[key]) : (result[key] ?? "—");
            if (index === 0 && result.model === data.best_model) {
                const badge = document.createElement("span");
                badge.className = "best-label";
                badge.textContent = "بهترین";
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
    description.textContent = `تابع هزینه: ${result.cost_function}`;
    title.append(h3, description);
    const time = document.createElement("span");
    time.textContent = `زمان آموزش: ${faNumber(result.training_time)} ثانیه`;
    heading.append(title, time);

    const metricGrid = document.createElement("div");
    metricGrid.className = "metric-grid";
    const metrics = isClassification
        ? [["accuracy", "Accuracy"], ["precision", "Precision"], ["recall", "Recall"], ["f1", "F1"], ["log_loss", "Log Loss"]]
        : [["mae", "MAE"], ["mse", "MSE"], ["rmse", "RMSE"], ["r2", "R²"]];
    metrics.forEach(([key, label]) => metricGrid.append(createStat(label, result[key] ?? "—")));

    const importanceSection = document.createElement("div");
    importanceSection.className = "importance-section";
    const importanceHeading = document.createElement("div");
    const importanceTitle = document.createElement("h3");
    importanceTitle.textContent = "ویژگی‌های مهم";
    const importanceHelp = document.createElement("p");
    importanceHelp.textContent = "براساس Permutation Importance روی داده آزمون؛ عدد بزرگ‌تر یعنی اثر بیشتر بر عملکرد مدل.";
    importanceHeading.append(importanceTitle, importanceHelp);
    importanceSection.append(importanceHeading, createImportanceList(result.feature_importance || []));
    wrapper.append(heading, metricGrid, importanceSection);
    return wrapper;
}

function createImportanceList(items) {
    const list = document.createElement("ol");
    list.className = "importance-list";
    if (!items.length) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "اهمیت ویژگی برای این مدل قابل محاسبه نبود.";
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
        value.textContent = faNumber(item.importance);
        row.append(label, track, value);
        list.append(row);
    });
    return list;
}

function setBusy(busy, text = "") {
    fileInput.disabled = busy;
    if (busy) {
        document.querySelector("#dropTitle").textContent = text;
        document.querySelector("#dropSubtitle").textContent = "لطفاً چند لحظه صبر کنید";
    }
}

function formatBytes(bytes) {
    if (bytes < 1024) return `${faNumber(bytes)} بایت`;
    if (bytes < 1024 ** 2) return `${faNumber(bytes / 1024)} کیلوبایت`;
    return `${faNumber(bytes / 1024 ** 2)} مگابایت`;
}
