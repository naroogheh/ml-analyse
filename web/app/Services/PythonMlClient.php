<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class PythonMlClient
{
    public function datasets(): array
    {
        $baseUrl = config('ml.python_api');

        try {
            $response = Http::timeout((int) config('ml.timeout'))
                ->connectTimeout((int) config('ml.connect_timeout'))
                ->acceptJson()
                ->get($baseUrl.'/datasets');
        } catch (ConnectionException) {
            throw new RuntimeException(
                'Could not connect to the Python service. Make sure ml_service is running.',
                503
            );
        }

        return $this->decode($response);
    }

    public function columns(?UploadedFile $file = null, ?string $dataset = null): array
    {
        return $this->postSource('/columns', $file, $dataset);
    }

    public function data(
        ?UploadedFile $file = null,
        ?string $dataset = null,
        int $page = 1,
        int $perPage = 10,
    ): array {
        return $this->postSource('/data', $file, $dataset, [
            'page' => (string) $page,
            'per_page' => (string) $perPage,
        ]);
    }

    public function analyze(
        ?UploadedFile $file = null,
        ?string $dataset = null,
        string $target = '',
        ?array $models = null,
    ): array {
        return $this->postSource('/analyze', $file, $dataset, $this->analysisFields($target, $models));
    }

    public function models(?UploadedFile $file = null, ?string $dataset = null, string $target = ''): array
    {
        return $this->postSource('/models', $file, $dataset, [
            'target' => $target,
        ]);
    }

    public function analyzeStart(
        ?UploadedFile $file = null,
        ?string $dataset = null,
        string $target = '',
        ?array $models = null,
    ): array {
        return $this->postSource('/analyze/start', $file, $dataset, $this->analysisFields($target, $models));
    }

    /**
     * @param  list<string>|null  $models
     * @return array<string, string>
     */
    private function analysisFields(string $target, ?array $models): array
    {
        $fields = ['target' => $target];
        if ($models !== null) {
            $fields['models'] = json_encode(array_values($models), JSON_UNESCAPED_UNICODE);
        }

        return $fields;
    }

    public function analyzeRun(string $jobId, string $model): array
    {
        return $this->postFields('/analyze/run', [
            'job_id' => $jobId,
            'model' => $model,
        ], (int) config('ml.model_timeout', 90));
    }

    /**
     * @param  array<string, mixed>  $features
     * @return array<string, mixed>
     */
    public function predict(string $jobId, string $model, array $features): array
    {
        $baseUrl = config('ml.python_api');

        try {
            $response = Http::timeout((int) config('ml.timeout'))
                ->connectTimeout((int) config('ml.connect_timeout'))
                ->acceptJson()
                ->asJson()
                ->post($baseUrl.'/predict', [
                    'job_id' => $jobId,
                    'model' => $model,
                    'features' => $features,
                ]);
        } catch (ConnectionException) {
            throw new RuntimeException(
                'Could not connect to the Python service. Make sure ml_service is running.',
                503
            );
        }

        return $this->decode($response);
    }

    /**
     * @param  array<string, string>  $fields
     * @return array<string, mixed>
     */
    private function postSource(
        string $endpoint,
        ?UploadedFile $file,
        ?string $dataset,
        array $fields = [],
    ): array {
        $dataset = is_string($dataset) ? trim($dataset) : '';
        if ($dataset !== '') {
            $fields['dataset'] = $dataset;

            return $this->postFields($endpoint, $fields);
        }

        if ($file === null) {
            throw new RuntimeException('No data file was received. Upload a file or choose a built-in dataset.', 400);
        }

        return $this->post($endpoint, $file, $fields);
    }

    /**
     * @param  array<string, string>  $fields
     * @return array<string, mixed>
     */
    private function post(string $endpoint, UploadedFile $file, array $fields = []): array
    {
        $baseUrl = config('ml.python_api');
        $path = $file->getRealPath();

        if ($path === false) {
            throw new RuntimeException('Unable to read the uploaded file.', 400);
        }

        $contents = file_get_contents($path);
        if ($contents === false) {
            throw new RuntimeException('Unable to read the uploaded file.', 400);
        }

        try {
            $response = Http::timeout((int) config('ml.timeout'))
                ->connectTimeout((int) config('ml.connect_timeout'))
                ->acceptJson()
                ->attach('file', $contents, $file->getClientOriginalName())
                ->post($baseUrl.$endpoint, $fields);
        } catch (ConnectionException) {
            throw new RuntimeException(
                'Could not connect to the Python service. Make sure ml_service is running.',
                503
            );
        }

        return $this->decode($response);
    }

    /**
     * @param  array<string, string>  $fields
     * @return array<string, mixed>
     */
    private function postFields(string $endpoint, array $fields, ?int $timeout = null): array
    {
        $baseUrl = config('ml.python_api');

        try {
            $response = Http::timeout($timeout ?? (int) config('ml.timeout'))
                ->connectTimeout((int) config('ml.connect_timeout'))
                ->asForm()
                ->acceptJson()
                ->post($baseUrl.$endpoint, $fields);
        } catch (ConnectionException) {
            throw new RuntimeException(
                'Could not connect to the Python service. Make sure ml_service is running.',
                503
            );
        }

        return $this->decode($response);
    }

    /**
     * @return array<string, mixed>
     */
    private function decode(Response $response): array
    {
        $decoded = $response->json();

        if (! is_array($decoded)) {
            throw new RuntimeException('Invalid response received from the Python service.', 502);
        }

        if ($response->failed()) {
            $message = is_string($decoded['error'] ?? null)
                ? $decoded['error']
                : 'An error occurred in the Python service.';

            throw new RuntimeException($message, $response->status());
        }

        return $decoded;
    }
}
