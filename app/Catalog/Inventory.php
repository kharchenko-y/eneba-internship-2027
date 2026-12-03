<?php

namespace App\Catalog;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

class Inventory
{
    public static function availableKeys(): Builder
    {
        return DB::table('digital_keys')->whereNull('digital_keys.revoked_at')
            ->whereNotExists(static fn (Builder $assigned) => $assigned
                ->selectRaw('1')->from('order_items')
                ->whereColumn('order_items.digital_key_id', 'digital_keys.id'));
    }

    public static function availableForOfferColumn(): Builder
    {
        return self::availableKeys()->selectRaw('1')->whereColumn('digital_keys.offer_id', 'offers.id');
    }

    public static function offerDetails(): Builder
    {
        return DB::table('offers')
            ->join('products', 'products.id', '=', 'offers.product_id')
            ->join('sellers', 'sellers.id', '=', 'offers.seller_id')
            ->select([
                'offers.id as offer_id', 'offers.price_cents', 'products.slug as product_slug',
                'products.title', 'products.platform', 'products.region', 'products.cover_path',
                'sellers.name as seller',
            ]);
    }
}
