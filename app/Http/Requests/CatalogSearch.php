<?php

namespace App\Http\Requests;

use App\Catalog\StorefrontCatalog;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CatalogSearch extends FormRequest
{
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'max:100'],
            'platform' => ['nullable', 'string', Rule::in(StorefrontCatalog::PLATFORMS)],
            'region' => ['nullable', 'string', Rule::in(StorefrontCatalog::REGIONS)],
            'genre' => ['nullable', 'string', Rule::in(StorefrontCatalog::GENRES)],
            'stock' => ['nullable', 'string', Rule::in(StorefrontCatalog::STOCK_FILTERS)],
            'min_price' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'max_price' => ['nullable', 'integer', 'min:0', 'max:1000000', Rule::when($this->filled('min_price'), 'gte:min_price')],
            'sort' => ['nullable', 'string', Rule::in(StorefrontCatalog::SORTS)],
            'page' => ['nullable', 'integer', 'between:1,200'],
            'per_page' => ['nullable', 'integer', 'between:1,48'],
        ];
    }
}
