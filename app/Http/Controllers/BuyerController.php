<?php

namespace App\Http\Controllers;

use App\Catalog\Inventory;
use App\Checkout\CheckoutFailure;
use App\Checkout\Orders;
use App\Checkout\Purchase;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class BuyerController
{
    public function cart(Request $request): JsonResponse
    {
        $input = $request->validate([
            'offers' => ['sometimes', 'array', 'list', 'max:20'],
            'offers.*' => ['required', 'integer', 'distinct', 'between:1,9007199254740991'],
        ]);
        $items = Inventory::offerDetails()->whereIn('offers.id', $input['offers'] ?? [])
            ->selectRaw('exists ('.Inventory::availableForOfferColumn()->toSql().') as in_stock')
            ->orderBy('offers.id')->get();

        return $this->json(['items' => $items]);
    }

    public function checkout(Request $request, Purchase $purchase, Orders $orders): JsonResponse
    {
        $user = $request->user()->id;
        if ($request->header('X-Buyer-ID') !== (string) $user) {
            return $this->json(['message' => 'The active buyer changed. Confirm your session before retrying.', 'reason' => 'buyer_changed'], 409);
        }

        $input = $request->validate([
            'request_id' => ['required', 'uuid'],
            'simulation' => ['required', 'string', Rule::in(['approve', 'decline'])],
            'items' => ['required', 'array', 'list', 'min:1', 'max:20'],
            'items.*' => ['required', 'array:offer_id,price_cents'],
            'items.*.offer_id' => ['required', 'integer', 'distinct', 'between:1,9007199254740991'],
            'items.*.price_cents' => ['required', 'integer', 'between:0,10000000'],
        ]);
        try {
            $result = $purchase->confirm($user, $input['request_id'], $input['simulation'], $input['items']);
        } catch (CheckoutFailure $failure) {
            return $this->json([
                'message' => $failure->getMessage(),
                'reason' => $failure->reason,
                'offer_id' => $failure->offerId,
                'price_cents' => $failure->priceCents,
            ], $failure->status);
        }

        return $this->json([
            'order' => $orders->receipt($user, $result['order_id']),
            'replayed' => $result['replayed'],
        ], $result['replayed'] ? 200 : 201);
    }

    public function orders(Request $request, Orders $orders): JsonResponse
    {
        $input = $request->validate(['page' => ['sometimes', 'integer', 'between:1,200']]);

        return $this->json($orders->list($request->user()->id, (int) ($input['page'] ?? 1)));
    }

    public function order(string $order, Request $request, Orders $orders): JsonResponse
    {
        $receipt = $orders->receipt($request->user()->id, (int) $order);
        abort_if($receipt === null, 404, 'Order not found.');

        return $this->json(['order' => $receipt]);
    }

    private function json(array $payload, int $status = 200): JsonResponse
    {
        return response()->json($payload, $status, headers: ['Cache-Control' => 'no-store, private']);
    }
}
