<?php

namespace App\Checkout;

use App\Catalog\Inventory;
use Illuminate\Support\Facades\DB;

class Purchase
{
    public function confirm(int $userId, string $requestId, string $simulation, array $items): array
    {
        $items = array_map(static fn (array $item): array => [
            'offer_id' => (int) $item['offer_id'],
            'price_cents' => (int) $item['price_cents'],
        ], $items);
        usort($items, static fn (array $first, array $second): int => $first['offer_id'] <=> $second['offer_id']);
        $fingerprint = hash('sha256', json_encode([$simulation, $items], JSON_THROW_ON_ERROR));

        return DB::transaction(function () use ($userId, $requestId, $simulation, $items, $fingerprint): array {
            $claim = DB::selectOne(
                'INSERT INTO orders (user_id, request_id, request_fingerprint, total_cents)
                 VALUES (?, ?, ?, 0) ON CONFLICT (user_id, request_id) DO NOTHING RETURNING id',
                [$userId, $requestId, $fingerprint],
            );

            if ($claim === null) {
                $existing = DB::table('orders')->where(['user_id' => $userId, 'request_id' => $requestId])
                    ->first(['id', 'request_fingerprint']);
                if ($existing === null || ! hash_equals($existing->request_fingerprint, $fingerprint)) {
                    throw new CheckoutFailure(409, 'request_conflict', 'This attempt ID was already used for a different purchase.');
                }

                return ['order_id' => $existing->id, 'replayed' => true];
            }

            if ($simulation === 'decline') {
                throw new CheckoutFailure(402, 'payment_declined', 'The simulated payment was declined.');
            }

            $offerIds = array_column($items, 'offer_id');
            $locked = DB::table('offers')->whereIn('id', $offerIds)->orderBy('id')
                ->lockForUpdate()->get(['id', 'price_cents'])->keyBy('id');
            $details = Inventory::offerDetails()->whereIn('offers.id', $offerIds)->get()->keyBy('offer_id');
            $allocations = [];
            $total = 0;

            // These key reads start after the offer locks, so each read sees earlier committed allocations.
            foreach ($items as $item) {
                $offerId = $item['offer_id'];
                $offer = $locked->get($offerId);
                if ($offer === null) {
                    throw new CheckoutFailure(409, 'offer_missing', 'An offer is no longer listed.', $offerId);
                }
                if ($offer->price_cents !== $item['price_cents']) {
                    throw new CheckoutFailure(409, 'price_changed', 'An offer price changed. Review your cart.', $offerId, $offer->price_cents);
                }

                $key = Inventory::availableKeys()->where('digital_keys.offer_id', $offerId)
                    ->orderBy('digital_keys.id')->lockForUpdate()->first(['digital_keys.id']);
                if ($key === null) {
                    throw new CheckoutFailure(409, 'out_of_stock', 'An offer is sold out. Review your cart.', $offerId);
                }

                $detail = $details->get($offerId);
                $allocations[] = [
                    'order_id' => $claim->id,
                    'offer_id' => $offerId,
                    'digital_key_id' => $key->id,
                    'product_slug' => $detail->product_slug,
                    'title' => $detail->title,
                    'platform' => $detail->platform,
                    'region' => $detail->region,
                    'seller' => $detail->seller,
                    'price_cents' => $offer->price_cents,
                ];
                $total += $offer->price_cents;
            }

            DB::table('order_items')->insert($allocations);
            DB::table('orders')->where('id', $claim->id)->update(['total_cents' => $total]);

            return ['order_id' => $claim->id, 'replayed' => false];
        }, attempts: 3);
    }
}
