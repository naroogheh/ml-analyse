<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Python ML Service
    |--------------------------------------------------------------------------
    |
    | Base URL of the Flask ML service that trains and evaluates models.
    |
    */

    'python_api' => rtrim(env('PYTHON_API', 'http://127.0.0.1:5000'), '/'),

    'max_file_size' => 20 * 1024 * 1024,

    'allowed_extensions' => ['xlsx', 'xls', 'csv'],

    'connect_timeout' => 5,

    'timeout' => 180,

    'model_timeout' => 90,

];
