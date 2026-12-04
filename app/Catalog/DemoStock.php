<?php

namespace App\Catalog;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class DemoStock
{
    public const INITIAL_BATCH = 'catalog-polish-v1';
    public const KEYS_PER_OFFER = 10;

    public static function validBatch(string $batch): bool
    {
        return preg_match('/\A[a-z0-9][a-z0-9-]{0,39}\z/', $batch) === 1;
    }

    /** @param array<string, int> $offers Demo offer IDs keyed by product and seller slugs. */
    public static function add(string $batch, array $offers): int
    {
        if (! self::validBatch($batch)) {
            throw new InvalidArgumentException('Invalid demo stock batch name.');
        }

        // Concurrent retries acquire unique references in the same order.
        ksort($offers);
        return DB::transaction(function () use ($batch, $offers): int {
            $added = 0;
            foreach ($offers as $reference => $offerId) {
                $keys = [];
                for ($slot = 1; $slot <= self::KEYS_PER_OFFER; $slot++) {
                    $keys[] = [
                        'offer_id' => $offerId,
                        'seed_ref' => "restock:$batch:$reference:$slot",
                        'code' => 'DEMO-'.strtoupper(bin2hex(random_bytes(10))),
                    ];
                }
                $added += DB::table('digital_keys')->insertOrIgnore($keys);
            }

            return $added;
        });
    }

    /** @return array<string, int> */
    public static function initializedOffers(): array
    {
        return DB::table('offers')
            ->join('products', 'products.id', '=', 'offers.product_id')
            ->join('sellers', 'sellers.id', '=', 'offers.seller_id')
            ->whereExists(function (Builder $keys): void {
                $keys->selectRaw('1')->from('digital_keys')
                    ->whereColumn('digital_keys.offer_id', 'offers.id')
                    ->where('seed_ref', 'like', 'restock:'.self::INITIAL_BATCH.':%');
            })
            ->selectRaw("offers.id, concat(products.slug, ':', sellers.slug) as reference")
            ->pluck('id', 'reference')->all();
    }
}
