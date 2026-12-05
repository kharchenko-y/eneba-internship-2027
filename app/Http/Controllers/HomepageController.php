<?php

namespace App\Http\Controllers;

use App\Catalog\StorefrontCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class HomepageController
{
    private const TYPES = ['banner', 'platforms', 'featured', 'deals', 'under-10', 'best-sellers'];

    public function layout(): JsonResponse
    {
        $blocks = DB::table('homepage_blocks')->where('enabled', true)
            ->whereIn('type', self::TYPES)->orderBy('position')->orderBy('id')
            ->get(['slug', 'type', 'title'])
            ->map(static fn (object $block): array => [
                'slug' => $block->slug,
                'type' => $block->type,
                'title' => $block->title,
                'source' => route('homepage.'.$block->type, ['block' => $block->slug], absolute: false),
            ]);

        return response()->json(['blocks' => $blocks], headers: ['Cache-Control' => 'no-store']);
    }

    public function banner(string $block): JsonResponse
    {
        $banner = DB::table('homepage_banners')->where('homepage_block_id', $this->blockId($block, 'banner'))
            ->first(['headline', 'description', 'image_path', 'action_label', 'action_path']);
        abort_if($banner === null, 404, 'Banner content not found.');

        return response()->json(['type' => 'banner', 'banner' => $banner], headers: ['Cache-Control' => 'no-store']);
    }

    public function featured(string $block, StorefrontCatalog $catalog): JsonResponse
    {
        $this->blockId($block, 'featured');

        return response()->json(['type' => 'featured', 'products' => $catalog->featured()], headers: ['Cache-Control' => 'no-store']);
    }

    public function deals(string $block, StorefrontCatalog $catalog): JsonResponse
    {
        $this->blockId($block, 'deals');

        return response()->json(['type' => 'deals', 'products' => $catalog->deals()], headers: ['Cache-Control' => 'no-store']);
    }

    public function platforms(string $block, StorefrontCatalog $catalog): JsonResponse
    {
        $this->blockId($block, 'platforms');
        return response()->json(['type' => 'platforms', 'platforms' => $catalog->platformCounts()], headers: ['Cache-Control' => 'no-store']);
    }

    public function underTen(string $block, StorefrontCatalog $catalog): JsonResponse
    {
        $this->blockId($block, 'under-10');
        return response()->json(['type' => 'under-10', 'products' => $catalog->underTen()], headers: ['Cache-Control' => 'no-store']);
    }

    public function bestSellers(string $block, StorefrontCatalog $catalog): JsonResponse
    {
        $this->blockId($block, 'best-sellers');
        return response()->json(['type' => 'best-sellers', 'products' => $catalog->bestSellers()], headers: ['Cache-Control' => 'no-store']);
    }

    private function blockId(string $slug, string $type): int
    {
        $id = DB::table('homepage_blocks')->where(['slug' => $slug, 'type' => $type, 'enabled' => true])->value('id');
        abort_if($id === null, 404, 'Homepage block not found.');

        return $id;
    }
}
