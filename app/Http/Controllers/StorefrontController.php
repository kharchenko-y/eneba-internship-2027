<?php

namespace App\Http\Controllers;

use App\Catalog\StorefrontCatalog;
use App\Http\Requests\CatalogSearch;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;

class StorefrontController
{
    public function search(CatalogSearch $request, StorefrontCatalog $catalog): JsonResponse
    {
        $page = $catalog->search($request->validated());

        return response()->json([
            'products' => $page->items(),
            'pagination' => [
                'page' => $page->currentPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                'last_page' => $page->lastPage(),
            ],
        ], headers: ['Cache-Control' => 'no-store']);
    }

    public function product(string $slug, Request $request, StorefrontCatalog $catalog): JsonResponse
    {
        $product = $catalog->product($slug);
        abort_if($product === null, 404, 'Product not found.');

        $input = $request->validate(['offer' => ['nullable', 'integer', 'min:1', 'max:9007199254740991']]);
        $requested = isset($input['offer']) ? (int) $input['offer'] : null;
        $offers = $catalog->offers($product->id);
        $available = $offers->where('in_stock', true);
        $chosen = $requested === null ? null : $available->firstWhere('id', $requested);
        $product->languages = json_decode($product->languages ?? '[]', true, flags: JSON_THROW_ON_ERROR);

        return response()->json([
            'product' => $product,
            'offers' => $offers,
            'selection' => [
                'offer_id' => ($chosen ?? $available->first())->id ?? null,
                'requested_offer_unavailable' => $requested !== null && $chosen === null,
            ],
            'related' => $catalog->related($product),
        ], headers: ['Cache-Control' => 'no-store']);
    }

    public function productPage(string $slug): View
    {
        $product = DB::table('products')->where('slug', $slug)->first(['title', 'description', 'cover_path']);
        abort_if($product === null, 404);

        $origin = rtrim(config('app.url'), '/');
        $cover = $product->cover_path;
        $image = is_string($cover) && preg_match('~\A/art/[a-z0-9-]+\.webp\z~', $cover) ? $origin.$cover : null;

        return view('catalog', [
            'pageTitle' => $product->title,
            'preview' => [
                'url' => $origin.'/product/'.rawurlencode($slug),
                'description' => $product->description,
                'image' => $image,
            ],
        ]);
    }

    public function version(): JsonResponse
    {
        $sha = config('deployment.sha');

        return response()->json([
            'sha' => is_string($sha) && preg_match('/\A[a-f0-9]{40}\z/', $sha) ? $sha : null,
        ], headers: ['Cache-Control' => 'no-store']);
    }
}
