<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class CatalogController
{
    public function __invoke(): JsonResponse
    {
        $products = DB::table('products')
            ->select('id', 'slug', 'title')
            ->orderBy('id')
            ->get();

        return response()->json(['products' => $products], headers: [
            'Cache-Control' => 'no-store',
        ]);
    }
}
