<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;

class AnalyzeRunRequest extends ApiFormRequest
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
        ];
    }
}
