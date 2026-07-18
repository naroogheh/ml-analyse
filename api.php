<?php
declare(strict_types=1);

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['xlsx', 'xls', 'csv'];

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
$pythonApi = rtrim(getenv('PYTHON_API') ?: 'http://127.0.0.1:5000', '/');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(['error' => 'فقط درخواست POST مجاز است.'], 405);
}

$action = $_GET['action'] ?? '';
if (!in_array($action, ['columns', 'data', 'analyze'], true)) {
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
$validationError = validateUploadedContent($file['tmp_name'], $extension);
if ($validationError !== null) {
    respond(['error' => $validationError], 415);
}

if (!function_exists('curl_init')) {
    respond(['error' => 'افزونه cURL در PHP فعال نیست.'], 500);
}

$endpoint = match ($action) {
    'columns' => '/columns',
    'data' => '/data',
    default => '/analyze',
};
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

if ($action === 'data') {
    $page = filter_var($_POST['page'] ?? 1, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $perPage = filter_var($_POST['per_page'] ?? 10, FILTER_VALIDATE_INT);
    if ($page === false || !in_array($perPage, [10, 25, 50], true)) {
        respond(['error' => 'تنظیمات صفحه‌بندی معتبر نیست.'], 400);
    }
    $fields['page'] = (string) $page;
    $fields['per_page'] = (string) $perPage;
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

function validateUploadedContent(string $path, string $extension): ?string
{
    if (!is_file($path) || filesize($path) === 0) {
        return 'فایل خالی یا غیرقابل خواندن است.';
    }

    $handle = fopen($path, 'rb');
    if ($handle === false) {
        return 'بررسی محتوای فایل ممکن نیست.';
    }

    $header = fread($handle, 8);
    if ($header === false) {
        fclose($handle);
        return 'خواندن فایل ممکن نیست.';
    }

    if ($extension === 'xlsx' && !str_starts_with($header, "PK\x03\x04")) {
        fclose($handle);
        return 'محتوای فایل با فرمت XLSX مطابقت ندارد.';
    }

    if ($extension === 'xls' && !str_starts_with($header, "\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1")) {
        fclose($handle);
        return 'محتوای فایل با فرمت XLS مطابقت ندارد.';
    }

    if ($extension !== 'csv') {
        fclose($handle);
        return null;
    }

    $plainHeader = ltrim($header, "\xEF\xBB\xBF");
    if (
        str_starts_with($plainHeader, 'MZ')
        || str_starts_with($plainHeader, "\x7FELF")
        || str_starts_with($plainHeader, '#!')
    ) {
        fclose($handle);
        return 'فایل اجرایی یا Shell Script مجاز نیست.';
    }

    rewind($handle);
    $carry = '';
    while (!feof($handle)) {
        $chunk = fread($handle, 8192);
        if ($chunk === false) {
            fclose($handle);
            return 'بررسی امنیتی فایل کامل نشد.';
        }
        if (str_contains($chunk, "\0")) {
            fclose($handle);
            return 'فایل CSV نباید شامل داده باینری باشد.';
        }

        $scan = strtolower($carry . $chunk);
        if (str_contains($scan, '<?')) {
            fclose($handle);
            return 'محتوای PHP یا Web Shell در فایل مجاز نیست.';
        }
        $carry = substr($scan, -8);
    }

    fclose($handle);
    return null;
}
