<?php

namespace App\Http\Requests;

use App\Support\UploadedDataFile;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Validation\Validator;

class AnalyzeDataRequest extends ApiFormRequest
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
        $maxKilobytes = (int) (config('ml.max_file_size') / 1024);

        return [
            'file' => ['required_without:dataset', 'nullable', 'file', 'max:'.$maxKilobytes],
            'dataset' => ['required_without:file', 'nullable', 'string', 'max:64'],
            'target' => ['required', 'string'],
            'models' => ['sometimes', 'array'],
            'models.*' => ['string'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'file.required_without' => 'Upload a data file or choose a built-in dataset.',
            'file.file' => 'The data file is invalid.',
            'file.max' => 'File size exceeds 20 MB.',
            'dataset.required_without' => 'Upload a data file or choose a built-in dataset.',
            'target.required' => 'Target column was not selected.',
            'models.array' => 'Selected models list is invalid.',
        ];
    }

    /**
     * @return list<string>|null
     */
    public function selectedModels(): ?array
    {
        $models = $this->input('models');
        if (! is_array($models)) {
            return null;
        }

        $selected = array_values(array_filter(array_map(
            static fn ($value): string => trim((string) $value),
            $models,
        )));

        return $selected === [] ? null : $selected;
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($this->filled('dataset') && $this->hasFile('file')) {
                $validator->errors()->add('dataset', 'Provide either a data file or a built-in dataset, not both.');

                return;
            }

            if ($validator->errors()->isNotEmpty() || ! $this->hasFile('file')) {
                return;
            }

            $file = $this->file('file');
            $extension = strtolower($file->getClientOriginalExtension());

            if (! in_array($extension, config('ml.allowed_extensions'), true)) {
                $validator->errors()->add('file', 'File format is not allowed.');

                return;
            }

            $contentError = UploadedDataFile::validateContent($file);
            if ($contentError !== null) {
                $validator->errors()->add('file', $contentError);
            }
        });
    }
}
