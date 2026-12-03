<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('orders', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained();
            $table->uuid('request_id');
            $table->char('request_fingerprint', 64);
            $table->integer('total_cents');
            $table->timestampTz('created_at')->useCurrent();
            $table->unique(['user_id', 'request_id']);
            $table->index(['user_id', 'id']);
        });

        Schema::create('order_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('order_id')->constrained();
            $table->foreignId('offer_id')->constrained();
            $table->foreignId('digital_key_id')->unique();
            $table->string('product_slug');
            $table->string('title');
            $table->string('platform', 32)->nullable();
            $table->string('region', 32)->nullable();
            $table->string('seller');
            $table->integer('price_cents');
            $table->unique(['order_id', 'offer_id']);
            $table->foreign(['digital_key_id', 'offer_id'])->references(['id', 'offer_id'])->on('digital_keys');
        });

        DB::statement('ALTER TABLE orders ADD CONSTRAINT orders_total_nonnegative CHECK (total_cents >= 0)');
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_price_nonnegative CHECK (price_cents >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('order_items');
        Schema::dropIfExists('orders');
    }
};
