<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;

class PredictRequest extends ApiFormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'job_id' => ['required', 'string'],
            'model' => ['required', 'string'],
            'features' => ['required', 'array', 'min:1'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'job_id.required' => 'Analysis job ID is required.',
            'model.required' => 'Model name is required.',
            'features.required' => 'Feature values are required.',
            'features.array' => 'Feature values must be an object.',
            'features.min' => 'Feature values are required.',
        ];
    }
}
