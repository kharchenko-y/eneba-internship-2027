<?php

namespace App\Checkout;

use RuntimeException;

class CheckoutFailure extends RuntimeException
{
    public function __construct(
        public readonly int $status,
        public readonly string $reason,
        string $message,
        public readonly ?int $offerId = null,
        public readonly ?int $priceCents = null,
    ) {
        parent::__construct($message);
    }
}
