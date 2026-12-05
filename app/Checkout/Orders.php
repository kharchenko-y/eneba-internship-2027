<?php

namespace App\Checkout;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class Orders
{
    public function list(int $buyer, int $page): array
    {
        $results = $this->owned($buyer)
            ->select(['orders.id', 'orders.total_cents', 'orders.created_at'])
            ->selectRaw("coalesce((select json_agg(title order by id) from order_items where order_id = orders.id), '[]'::json) as game_titles")
            ->orderByDesc('orders.id')->paginate(10, page: $page);

        return [
            'orders' => $results->getCollection()->map(function (object $row): array {
                $titles = json_decode($row->game_titles, true, flags: JSON_THROW_ON_ERROR);

                return $this->summary($row, count($titles)) + ['titles' => $titles];
            }),
            'pagination' => ['page' => $results->currentPage(), 'last_page' => $results->lastPage()],
        ];
    }

    public function receipt(int $buyer, int $id): ?array
    {
        $order = $this->owned($buyer)->where('id', $id)->first(['id', 'total_cents', 'created_at']);
        if ($order === null) {
            return null;
        }

        $items = DB::table('order_items')->join('digital_keys', 'digital_keys.id', '=', 'order_items.digital_key_id')
            ->where('order_items.order_id', $order->id)->orderBy('order_items.id')
            ->get([
                'order_items.offer_id', 'order_items.product_slug', 'order_items.title', 'order_items.platform',
                'order_items.region', 'order_items.seller', 'order_items.price_cents', 'digital_keys.code as key',
            ]);

        return $this->summary($order, $items->count()) + ['items' => $items];
    }

    private function owned(int $buyer): Builder
    {
        return DB::table('orders')->where('orders.user_id', $buyer);
    }

    private function summary(object $row, int $itemCount): array
    {
        return [
            'id' => $row->id,
            'total_cents' => $row->total_cents,
            'item_count' => $itemCount,
            'created_at' => Carbon::parse($row->created_at)->toISOString(),
        ];
    }
}
