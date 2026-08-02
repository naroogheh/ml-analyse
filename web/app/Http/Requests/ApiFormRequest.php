<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

abstract class ApiFormRequest extends FormRequest
{
    protected function failedValidation(Validator $validator): void
    {
        $message = $validator->errors()->first() ?: 'The request is invalid.';

        throw new HttpResponseException(
            response()->json(['error' => $message], 422)
        );
    }
}
