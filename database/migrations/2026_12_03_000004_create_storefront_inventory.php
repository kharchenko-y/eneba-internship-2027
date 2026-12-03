<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sellers', function (Blueprint $table): void {
            $table->id();
            $table->string('slug')->unique();
            $table->string('name');
            $table->smallInteger('rating_basis_points');
        });

        Schema::create('offers', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->constrained();
            $table->foreignId('seller_id')->constrained();
            $table->integer('price_cents');
            $table->integer('original_price_cents')->nullable();
            $table->unique(['product_id', 'seller_id']);
            $table->index(['product_id', 'price_cents', 'id']);
        });

        Schema::create('digital_keys', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('offer_id')->constrained();
            $table->string('seed_ref')->nullable()->unique();
            $table->string('code')->unique();
            $table->timestampTz('revoked_at')->nullable();
            $table->unique(['id', 'offer_id']);
            $table->index(['offer_id', 'revoked_at']);
        });

        DB::statement('ALTER TABLE sellers ADD CONSTRAINT sellers_rating_range CHECK (rating_basis_points BETWEEN 0 AND 10000)');
        DB::statement('ALTER TABLE offers ADD CONSTRAINT offers_price_range CHECK (price_cents >= 0 AND (original_price_cents IS NULL OR original_price_cents > price_cents))');
    }

    public function down(): void
    {
        Schema::dropIfExists('digital_keys');
        Schema::dropIfExists('offers');
        Schema::dropIfExists('sellers');
    }
};
