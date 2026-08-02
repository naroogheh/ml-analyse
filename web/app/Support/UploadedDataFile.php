<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;

class UploadedDataFile
{
    public static function validateContent(UploadedFile $file): ?string
    {
        $path = $file->getRealPath();
        $extension = strtolower($file->getClientOriginalExtension());

        if ($path === false || ! is_file($path) || filesize($path) === 0) {
            return 'The file is empty or unreadable.';
        }

        $handle = fopen($path, 'rb');
        if ($handle === false) {
            return 'Unable to inspect the file contents.';
        }

        $header = fread($handle, 8);
        if ($header === false) {
            fclose($handle);

            return 'Unable to read the file.';
        }

        if ($extension === 'xlsx' && ! str_starts_with($header, "PK\x03\x04")) {
            fclose($handle);

            return 'File contents do not match the XLSX format.';
        }

        if ($extension === 'xls' && ! str_starts_with($header, "\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1")) {
            fclose($handle);

            return 'File contents do not match the XLS format.';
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

            return 'Executable or shell script files are not allowed.';
        }

        rewind($handle);
        $carry = '';
        while (! feof($handle)) {
            $chunk = fread($handle, 8192);
            if ($chunk === false) {
                fclose($handle);

                return 'File security scan could not be completed.';
            }
            if (str_contains($chunk, "\0")) {
                fclose($handle);

                return 'CSV files must not contain binary data.';
            }

            $scan = strtolower($carry.$chunk);
            if (str_contains($scan, '<?')) {
                fclose($handle);

                return 'PHP or web shell content is not allowed in the file.';
            }
            $carry = substr($scan, -8);
        }

        fclose($handle);

        return null;
    }
}
