<?php

use App\Http\Controllers\AnalyzerController;
use Illuminate\Support\Facades\Route;

Route::get('/', [AnalyzerController::class, 'index'])->name('analyzer.index');

Route::prefix('api')->group(function (): void {
    Route::get('/datasets', [AnalyzerController::class, 'datasets'])->name('api.datasets');
    Route::post('/columns', [AnalyzerController::class, 'columns'])->name('api.columns');
    Route::post('/data', [AnalyzerController::class, 'data'])->name('api.data');
    Route::post('/models', [AnalyzerController::class, 'models'])->name('api.models');
    Route::post('/analyze', [AnalyzerController::class, 'analyze'])->name('api.analyze');
    Route::post('/analyze/start', [AnalyzerController::class, 'analyzeStart'])->name('api.analyze.start');
    Route::post('/analyze/run', [AnalyzerController::class, 'analyzeRun'])->name('api.analyze.run');
    Route::post('/predict', [AnalyzerController::class, 'predict'])->name('api.predict');
});
