<?php
declare(strict_types=1);

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['xlsx', 'xls', 'csv'];

header('Content-Type: application/json; charset=utf-8');
$pythonApi = rtrim(getenv('PYTHON_API') ?: 'http://127.0.0.1:5000', '/');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(['error' => 'فقط درخواست POST مجاز است.'], 405);
}

$action = $_GET['action'] ?? '';
if (!in_array($action, ['columns', 'analyze'], true)) {
    respond(['error' => 'عملیات درخواستی معتبر نیست.'], 400);
}

if (!isset($_FILES['file']) || !is_uploaded_file($_FILES['file']['tmp_name'])) {
    respond(['error' => 'فایل داده دریافت نشد.'], 400);
}

$file = $_FILES['file'];
if ($file['error'] !== UPLOAD_ERR_OK) {
    respond(['error' => uploadErrorMessage($file['error'])], 400);
}
if ($file['size'] > MAX_FILE_SIZE) {
    respond(['error' => 'حجم فایل بیشتر از ۲۰ مگابایت است.'], 413);
}

$originalName = basename((string) $file['name']);
$extension = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
if (!in_array($extension, ALLOWED_EXTENSIONS, true)) {
    respond(['error' => 'فرمت فایل مجاز نیست.'], 415);
}

if (!function_exists('curl_init')) {
    respond(['error' => 'افزونه cURL در PHP فعال نیست.'], 500);
}

$endpoint = $action === 'columns' ? '/columns' : '/analyze';
$fields = [
    'file' => new CURLFile($file['tmp_name'], mime_content_type($file['tmp_name']) ?: 'application/octet-stream', $originalName),
];

if ($action === 'analyze') {
    $target = trim((string) ($_POST['target'] ?? ''));
    if ($target === '') {
        respond(['error' => 'ستون هدف انتخاب نشده است.'], 400);
    }
    $fields['target'] = $target;
}

$curl = curl_init($pythonApi . $endpoint);
curl_setopt_array($curl, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => $fields,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_TIMEOUT => 180,
    CURLOPT_HTTPHEADER => ['Accept: application/json'],
]);

$body = curl_exec($curl);
$curlError = curl_error($curl);
$status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
curl_close($curl);

if ($body === false || $curlError !== '') {
    respond([
        'error' => 'اتصال به سرویس Python برقرار نشد. مطمئن شوید ml_service.py در حال اجرا است.',
    ], 503);
}

$decoded = json_decode($body, true);
if (!is_array($decoded)) {
    respond(['error' => 'پاسخ نامعتبر از سرویس Python دریافت شد.'], 502);
}

respond($decoded, $status >= 100 ? $status : 200);

function respond(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function uploadErrorMessage(int $code): string
{
    return match ($code) {
        UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'حجم فایل بیشتر از حد مجاز سرور است.',
        UPLOAD_ERR_PARTIAL => 'فایل به‌طور کامل بارگذاری نشد.',
        UPLOAD_ERR_NO_FILE => 'فایلی انتخاب نشده است.',
        default => 'بارگذاری فایل با خطا مواجه شد.',
    };
}
