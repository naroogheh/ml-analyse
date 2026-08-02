<?php

namespace App\Http\Controllers;

use App\Http\Requests\AnalyzeDataRequest;
use App\Http\Requests\AnalyzeRunRequest;
use App\Http\Requests\InspectDataRequest;
use App\Http\Requests\PredictRequest;
use App\Services\PythonMlClient;
use Illuminate\Http\JsonResponse;
use Illuminate\View\View;
use RuntimeException;
use Throwable;

class AnalyzerController extends Controller
{
    public function __construct(private readonly PythonMlClient $mlClient)
    {
    }

    public function index(): View
    {
        return view('analyzer');
    }

    public function datasets(): JsonResponse
    {
        return $this->proxy(fn () => $this->mlClient->datasets());
    }

    public function columns(InspectDataRequest $request): JsonResponse
    {
        return $this->proxy(fn () => $this->mlClient->columns(
            $request->file('file'),
            $this->datasetId($request),
        ));
    }

    public function data(InspectDataRequest $request): JsonResponse
    {
        return $this->proxy(fn () => $this->mlClient->data(
            $request->file('file'),
            $this->datasetId($request),
            (int) $request->input('page', 1),
            (int) $request->input('per_page', 10),
        ));
    }

    public function analyze(AnalyzeDataRequest $request): JsonResponse
    {
        return $this->proxy(fn () => $this->mlClient->analyze(
            $request->file('file'),
            $this->datasetId($request),
            trim((string) $request->input('target')),
            $request->selectedModels(),
        ));
    }

    public function models(AnalyzeDataRequest $request): JsonResponse
    {
        return $this->proxy(fn () => $this->mlClient->models(
            $request->file('file'),
            $this->datasetId($request),
            trim((string) $request->input('target')),
        ));
    }

    public function analyzeStart(AnalyzeDataRequest $request): JsonResponse
    {
        return $this->proxy(fn () => $this->mlClient->analyzeStart(
            $request->file('file'),
            $this->datasetId($request),
            trim((string) $request->input('target')),
            $request->selectedModels(),
        ));
    }

    public function analyzeRun(AnalyzeRunRequest $request): JsonResponse
    {
        return $this->proxy(fn () => $this->mlClient->analyzeRun(
            trim((string) $request->input('job_id')),
            trim((string) $request->input('model')),
        ));
    }

    public function predict(PredictRequest $request): JsonResponse
    {
        return $this->proxy(fn () => $this->mlClient->predict(
            trim((string) $request->input('job_id')),
            trim((string) $request->input('model')),
            $request->input('features', []),
        ));
    }

    private function datasetId(InspectDataRequest|AnalyzeDataRequest $request): ?string
    {
        $dataset = trim((string) $request->input('dataset', ''));

        return $dataset === '' ? null : $dataset;
    }

    /**
     * @param  callable(): array<string, mixed>  $callback
     */
    private function proxy(callable $callback): JsonResponse
    {
        try {
            return response()->json($callback());
        } catch (RuntimeException $exception) {
            $status = $exception->getCode();
            if ($status < 400 || $status > 599) {
                $status = 500;
            }

            return response()->json(['error' => $exception->getMessage()], $status);
        } catch (Throwable) {
            return response()->json(['error' => 'An internal server error occurred.'], 500);
        }
    }
}
